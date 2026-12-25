const { requireAuthUnlessPublic } = require('../lib/public-access');
const { laKhach, locDauRaKhach, gonTienLe, gonCapDeNham, gonGoiBac, gonNhuCau } = require('../lib/dau-ra-khach');
const { setCors, handleOptions } = require('../lib/cors');
const { taxData, precedentsData, conflictsData, normalizeHs } = require('../lib/data');
const confusionPairs = require('../lib/confusion-pairs');
const { buildAdminOverview } = require('../lib/admin-overview');
const { getDocByCode, listDocs } = require('../lib/legal-docs');
const { legalDocsInfo } = require('../lib/data-freshness');
const { searchPrecedents, findBySoHieu, tienLeTheoNguoiGoi, NGUONG_KHOP_TIEN_LE } = require('../lib/precedent-search');
const { timTienLeBiThayTheoMa } = require('../lib/tien-le-thay-the');
const { banQuyen } = require('../lib/wco-op');
const { searchOzByHs, searchOzByKeyword } = require('../lib/oz-precedent-search');
const { listMinistries, getMinistriesByChapter } = require('../lib/ministries');
const { detectMaterials, listTaxonomySummary } = require('../lib/material-taxonomy');
const { buildChaptersIndex } = require('../lib/chapters-index');
const { kgStatsPayload } = require('../lib/kg-stats');
const { readAuditLog } = require('../lib/admin-update');
const { buildKpiDashboard } = require('../lib/ml-log');
const { getProducts, isLoaiKhac, getStatsSummary } = require('../lib/loai-khac-products');
const { getAccuracyStats } = require('../lib/learned-corrections');
const { readErrorLog } = require('../lib/error-monitor');
const { getProcedureByCode, listProcedures, getProceduresForHs, danhGiaMayMocQuaSuDung } = require('../lib/policy-procedures');
const { detectRepeatedPatterns } = require('../lib/feedback-store');
const { listPromptVersions } = require('../lib/prompt-version');
const { searchWatchlist, watchlistStats, checkTrademarkRisk } = require('../lib/trademark-watch');
const { declarationFields, chapterDeclarationFields } = require('../lib/declaration-fields');
const { dictionary: zhSpecDictionary } = require('../lib/zh-specs');
const { regimeSummary } = require('../lib/policy-regime');
const plhq = require('../lib/plhq-registry');
const { aggregateDemand } = require('../lib/demand-signals');
const { buildEvidencePack, validateEvidenceInput } = require('../lib/evidence-pack');
const { serviceCaller, hasAuthorizationHeader } = require('../lib/auth');
const { publicCacheHeaderDenNuaDemVN, ngayVN } = require('../lib/cache-ttl-vn');
const { tongHopNgay, homNayVn } = require('../lib/public-llm-meter');
const fs = require('fs');
const path = require('path');

/**
 * #2824 (2a): Khi tra /api/precedents?hs=<8 số> không có tiền lệ trực tiếp, tìm tiền lệ tham khảo
 * của các mã 8 số anh em có CÙNG nút cha trực tiếp (tiêu đề quốc gia 7 số, tầng không mã, hoặc phân
 * nhóm 6 số — không mở rộng lên nhóm 4 số hay nhóm một gạch quá rộng). Không trộn vào `items` gốc.
 */
const GIOI_HAN_TIEN_LE_ANH_EM = 10;
function timTienLeAnhEmCungTieuDe(hsCode) {
  if (!/^\d{8}$/.test(hsCode) || !taxData[hsCode]) return null;
  const T = require('../lib/hs-tree');
  const parentId = T.chaTang(hsCode);
  if (!parentId) return null;
  const parent = T.nodeOf(parentId);
  if (!parent) return null;
  // Chỉ gom cùng tiêu đề mẹ hẹp (tiêu đề quốc gia 7 số, tầng không mã, hoặc phân nhóm 6 số).
  if (parent.cap !== 'TIEU_DE_QG' && parent.cap !== 'TANG_KHONG_MA' && parent.cap !== 6) return null;
  const anhEm = T.conTang(parentId)
    .filter((id) => id !== hsCode && /^\d{8}$/.test(id) && Boolean(taxData[id]))
    .sort();
  const danhSachMaAnhEm = [];
  const tatCa = [];
  for (const ma of anhEm) {
    const ds = precedentsData[ma];
    if (!Array.isArray(ds) || ds.length === 0) continue;
    danhSachMaAnhEm.push(ma);
    for (const it of ds) {
      tatCa.push({ ...it, tuMa: ma });
    }
  }
  if (tatCa.length === 0) return null;
  const moTa = parent.tenVi || parent.tenEn || T.labelOf(parent);
  return {
    tieuDeMe: {
      ma: parent.id,
      moTa,
    },
    danhSachMaAnhEm,
    soLuong: tatCa.length,
    items: tatCa.slice(0, GIOI_HAN_TIEN_LE_ANH_EM),
    ...(tatCa.length > GIOI_HAN_TIEN_LE_ANH_EM ? { conLai: tatCa.length - GIOI_HAN_TIEN_LE_ANH_EM } : {}),
    ghiChu: 'Tiền lệ tham khảo của mã 8 số anh em cùng tiêu đề mẹ — KHÔNG phải tiền lệ trực tiếp của mã đang tra; cần đối chiếu điều kiện tách giữa các dòng anh em (dòng điện, công suất, loại khác).',
  };
}

/**
 * #2794 Mục 3: Mở rộng đồng nghĩa chuyên ngành mô đun định vị / xuất xung / chuyển động / mở rộng PLC
 * và khử nhiễu hậu tố pháp nhân Anh quốc "Plc" cùng cầu nối quốc tế lệch chương cho GET /api/precedents?q=.
 * Chỉ chạy ở tầng endpoint api/dataset.js, không chạm lib/precedent-search.js (đường khách L1).
 * Mọi kết quả nâng từ biến thể mở rộng đều chiết khấu dưới ngưỡng NGUONG_KHOP_TIEN_LE (tối đa 0.54).
 */
const CUM_DONG_NGHIA_MO_DUN_PLC = [
  'positioning module',
  'motion module',
  'motion control module',
  'pulse output',
  'pulse output module',
  'high speed counter',
  'mo dun dinh vi',
  'modul dinh vi',
  'module dinh vi',
  'mo dun xuat xung',
  'modul xuat xung',
  'module xuat xung',
  'mo dun chuyen dong',
  'modul chuyen dong',
  'module chuyen dong',
  'mo dun dieu khien vi tri',
  'mo dun mo rong plc',
  'modul mo rong plc',
  'module mo rong plc',
];
const BIEN_THE_PLC_CO_BAN = 'programmable logic controller thiết bị điều khiển lập trình';
const BIEN_THE_MODULE_DIEU_KHIEN = 'module điều khiển tín hiệu bảng mạch điện tử điều khiển';
const RE_PHAP_NHAN_PLC = /\b(?:plc|public\s+limited\s+company)\b/i;
const RE_NOI_DUNG_DIEU_KHIEN_PLC = /(?:programmable\s+logic|dieu\s+khien\s+lap\s+trinh|controller)/i;
const CHUONG_DIEN_CO_DIEU_KHIEN = new Set(['84', '85', '90']);

function chuanHoaTruyVanTienLe(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function phanTichMoRongTruyVanPlc(searchText) {
  const norm = chuanHoaTruyVanTienLe(searchText);
  const padded = ` ${norm} `;
  const cumKhop = CUM_DONG_NGHIA_MO_DUN_PLC.filter((cum) => padded.includes(` ${cum} `));
  const coTokenPlc = padded.includes(' plc ');
  if (cumKhop.length === 0 && !coTokenPlc) {
    return {
      kichHoat: false,
      coTokenPlc: false,
      bienThe: [],
      tuDongNghiaMoRong: [],
    };
  }
  const bienTheSet = new Set();
  const tuMoRongSet = new Set();
  if (cumKhop.length > 0) {
    bienTheSet.add(BIEN_THE_PLC_CO_BAN);
    bienTheSet.add(BIEN_THE_MODULE_DIEU_KHIEN);
    tuMoRongSet.add(BIEN_THE_PLC_CO_BAN);
    tuMoRongSet.add(BIEN_THE_MODULE_DIEU_KHIEN);
  }
  if (coTokenPlc) {
    const thayPlc = String(searchText || '').replace(/\bplc\b/gi, BIEN_THE_PLC_CO_BAN).trim();
    if (thayPlc && chuanHoaTruyVanTienLe(thayPlc) !== norm) {
      bienTheSet.add(thayPlc);
    }
    bienTheSet.add(BIEN_THE_PLC_CO_BAN);
    tuMoRongSet.add(BIEN_THE_PLC_CO_BAN);
  }
  return {
    kichHoat: true,
    coTokenPlc,
    bienThe: [...bienTheSet],
    tuDongNghiaMoRong: [...tuMoRongSet],
  };
}

function laNhieuPhapNhanPlc(hit) {
  const hs = String(hit?.finalHsCode || hit?.precedent?.finalHsCode || '').replace(/\D/g, '');
  if (CHUONG_DIEN_CO_DIEU_KHIEN.has(hs.slice(0, 2))) return false;
  const p = hit?.precedent || {};
  const raw = [p.productName, p.productNameRaw, p.technicalSpec].filter(Boolean).join(' ');
  if (!RE_PHAP_NHAN_PLC.test(raw)) return false;
  const norm = chuanHoaTruyVanTienLe(raw);
  if (RE_NOI_DUNG_DIEU_KHIEN_PLC.test(norm)) return false;
  return true;
}

function khoaTienLeDuyNhat(m) {
  const id = m?.precedent?.precedentId;
  if (id && id !== 'tb-unknown') return String(id);
  const hs = String(m?.finalHsCode || '');
  const tb = String(m?.precedent?.tbTchqNumber || '');
  const ten = String(m?.precedent?.productNameRaw || m?.precedent?.productName || '');
  return `${hs}|${tb}|${ten}`;
}

// #2912 Mục 3: ở tầng endpoint tra cứu /api/precedents?q=, chặn cầu nối quốc tế
// bị kéo chéo sang Chương HS khác khi đã có tiền lệ khớp trực tiếp (hoặc caller
// truyền ?hs=) định hướng Chương, nhưng vẫn giữ nếu confusedWith trích đích danh
// nhóm 4 số đang khớp trực tiếp. Không đụng lib/precedent-search.js (L1).
function locCauNoiQuocTeLechChuong(hits, { hs = null } = {}) {
  const list = Array.isArray(hits) ? hits : [];
  if (list.length === 0) return list;
  const chuongTrucTiep = new Set();
  const nhomTrucTiep = new Set();
  const hsCaller = String(hs || '').replace(/\D/g, '');
  if (hsCaller.length >= 2) chuongTrucTiep.add(hsCaller.slice(0, 2));
  if (hsCaller.length >= 4) nhomTrucTiep.add(hsCaller.slice(0, 4));
  for (const m of list) {
    if (m?._bridgeBoosted || m?.viConfusedWith) continue;
    const digits = String(m?.finalHsCode || m?.precedent?.finalHsCode || '').replace(/\D/g, '');
    if (digits.length >= 2) chuongTrucTiep.add(digits.slice(0, 2));
    if (digits.length >= 4) nhomTrucTiep.add(digits.slice(0, 4));
  }
  if (chuongTrucTiep.size === 0) return list;
  return list.filter((m) => {
    if (!m?._bridgeBoosted && !m?.viConfusedWith) return true;
    const digits = String(m?.finalHsCode || m?.precedent?.finalHsCode || '').replace(/\D/g, '');
    const ch = digits.slice(0, 2);
    if (chuongTrucTiep.has(ch)) return true;
    const cw = Array.isArray(m?.precedent?.confusedWith) ? m.precedent.confusedWith : [];
    return cw.some((c) => nhomTrucTiep.has(String(c || '').replace(/\D/g, '').slice(0, 4)));
  });
}

function timTienLeTheoMoTaMoRong(searchText, { hs = null } = {}) {
  const moRong = phanTichMoRongTruyVanPlc(searchText);
  if (!moRong.kichHoat) {
    const rawMatches = searchPrecedents(searchText, { topK: 15, minSimilarity: NGUONG_KHOP_TIEN_LE, maHs: hs });
    const matches = locCauNoiQuocTeLechChuong(rawMatches, { hs }).slice(0, 5);
    const ganKetQua = matches.length
      ? []
      : locCauNoiQuocTeLechChuong(
          searchPrecedents(searchText, { topK: 10, minSimilarity: 0, maHs: hs }),
          { hs },
        ).slice(0, 3);
    return {
      matches,
      ganKetQua,
      tuDongNghiaMoRong: [],
    };
  }

  const locNhieuGoc = (m) => {
    if (moRong.coTokenPlc && laNhieuPhapNhanPlc(m)) return false;
    const ch = String(m?.finalHsCode || '').replace(/\D/g, '').slice(0, 2);
    if ((m._bridgeBoosted || m.viConfusedWith) && !CHUONG_DIEN_CO_DIEU_KHIEN.has(ch)) return false;
    return true;
  };
  const locNhieuBienThe = (m) => {
    if (m._bridgeBoosted || m.viConfusedWith) return false;
    if (moRong.coTokenPlc && laNhieuPhapNhanPlc(m)) return false;
    return true;
  };

  // Nếu truy vấn gốc đã đạt ngưỡng >= 0.55 (sau lọc nhiễu), giữ nguyên matches gốc và không mở rộng biến thể.
  const gocMatches = searchPrecedents(searchText, { topK: 5, minSimilarity: NGUONG_KHOP_TIEN_LE, maHs: hs })
    .filter(locNhieuGoc);
  if (gocMatches.length > 0) {
    return {
      matches: gocMatches,
      ganKetQua: [],
      tuDongNghiaMoRong: [],
    };
  }

  const gop = new Map();
  const tranMoRong = Number((NGUONG_KHOP_TIEN_LE - 0.01).toFixed(4));

  const gocAll = searchPrecedents(searchText, { topK: 20, minSimilarity: 0, maHs: hs })
    .filter(locNhieuGoc);
  for (const m of gocAll) {
    const key = khoaTienLeDuyNhat(m);
    const prev = gop.get(key);
    if (!prev || m.similarity > prev.sim) {
      gop.set(key, {
        hit: m,
        sim: m.similarity,
        rawSim: m.similarity,
        tuGoc: true,
      });
    }
  }

  for (const bienThe of moRong.bienThe) {
    const kqBienThe = searchPrecedents(bienThe, { topK: 15, minSimilarity: 0, maHs: hs })
      .filter(locNhieuBienThe);
    for (const m of kqBienThe) {
      const simMoRong = Math.min(tranMoRong, Number((m.similarity * 0.90).toFixed(4)));
      const key = khoaTienLeDuyNhat(m);
      const prev = gop.get(key);
      if (!prev) {
        gop.set(key, {
          hit: { ...m, similarity: simMoRong },
          sim: simMoRong,
          rawSim: m.similarity,
          tuGoc: false,
        });
      } else if (simMoRong > prev.sim || (simMoRong === prev.sim && !prev.tuGoc && m.similarity > prev.rawSim)) {
        gop.set(key, {
          hit: { ...m, similarity: simMoRong },
          sim: simMoRong,
          rawSim: Math.max(prev.rawSim, m.similarity),
          tuGoc: false,
        });
      }
    }
  }

  const tatCa = [...gop.values()].sort((a, b) => {
    if (b.sim !== a.sim) return b.sim - a.sim;
    if (b.rawSim !== a.rawSim) return b.rawSim - a.rawSim;
    const uA = a.hit.uuTienNhom ? 1 : 0;
    const uB = b.hit.uuTienNhom ? 1 : 0;
    return uB - uA;
  });

  const ganKetQua = tatCa.slice(0, 3).map((x) => x.hit);

  return {
    matches: [],
    ganKetQua,
    tuDongNghiaMoRong: moRong.tuDongNghiaMoRong,
  };
}

const RE_MO_TA_CAT_KHUC = /^-\s*(?:Thành phần|Cơ chế|Công dụng)/iu;

function chuanSoTb(v) {
  return String(v || '').trim().replace(/\s+/g, '').toUpperCase();
}

function diemBanGhiTienLe(it) {
  const ten = String(it?.productName || '').trim();
  let diem = 0;
  if (ten && !RE_MO_TA_CAT_KHUC.test(ten)) diem += 1000;
  if (it?.girRule) diem += 100;
  if (it?.issuedDate) diem += 10;
  diem += Math.min(9, Math.floor((ten.length + String(it?.technicalSpec || '').length) / 200));
  return diem;
}

function namBanHanhTienLe(it) {
  const m = String(it?.issuedDate || '').trim().match(/^(\d{4})/);
  if (m) return m[1];
  const y = Number(it?.year);
  return Number.isInteger(y) && y >= 1990 && y <= 2100 ? String(y) : '';
}

/**
 * #2791 Mục 3c: Khử trùng bản ghi tiền lệ có cùng số hiệu `tbTchqNumber` và cùng năm ban hành
 * (`issuedDate` / `year`) khi trả qua endpoint `/api/precedents`, vì số hiệu TB-TCHQ đánh lại mỗi năm
 * (ví dụ `38249999` có hai văn bản `1981/TB-TCHQ` khác nhau năm 2019 và 2020). Ưu tiên giữ bản ghi
 * có mô tả đầy đủ hơn (tránh giữ đoạn cắt khúc `- Thành phần...`) mà không biến đổi kho gốc.
 */
function khuTrungTienLeTheoSoHieu(list, { theoTuMa = false } = {}) {
  const arr = Array.isArray(list) ? list : [];
  if (arr.length <= 1) return arr;
  const viTriTheoKhoa = new Map();
  const viTriKhongNam = new Map();
  const viTriMacDinhTheoBase = new Map();
  const kq = [];
  const capNhat = (cu, it, diemMoi) => {
    if (diemMoi > cu.diem) {
      kq[cu.idx] = it;
      cu.diem = diemMoi;
    }
  };
  for (const it of arr) {
    const tbNorm = chuanSoTb(it?.tbTchqNumber);
    if (!tbNorm) {
      kq.push(it);
      continue;
    }
    const baseKey = theoTuMa ? `${String(it?.tuMa || '').replace(/\D/g, '')}|${tbNorm}` : tbNorm;
    const nam = namBanHanhTienLe(it);
    const diemMoi = diemBanGhiTienLe(it);
    if (nam) {
      const key = `${baseKey}|${nam}`;
      if (viTriTheoKhoa.has(key)) {
        capNhat(viTriTheoKhoa.get(key), it, diemMoi);
      } else if (viTriKhongNam.has(baseKey)) {
        const cu = viTriKhongNam.get(baseKey);
        viTriKhongNam.delete(baseKey);
        viTriTheoKhoa.set(key, cu);
        capNhat(cu, it, diemMoi);
      } else {
        const entry = { idx: kq.length, diem: diemMoi };
        viTriTheoKhoa.set(key, entry);
        if (!viTriMacDinhTheoBase.has(baseKey)) viTriMacDinhTheoBase.set(baseKey, entry);
        kq.push(it);
      }
    } else if (viTriMacDinhTheoBase.has(baseKey)) {
      capNhat(viTriMacDinhTheoBase.get(baseKey), it, diemMoi);
    } else {
      const entry = { idx: kq.length, diem: diemMoi };
      viTriKhongNam.set(baseKey, entry);
      viTriMacDinhTheoBase.set(baseKey, entry);
      kq.push(it);
    }
  }
  return kq;
}

/**
 * #2794 Mục 3: Cảnh báo phân tán tiền lệ khác mã 8 số trong cùng phân nhóm 6 số.
 */
function tomTatMaTienLe8So(hs8) {
  const ds = khuTrungTienLeTheoSoHieu(Array.isArray(precedentsData[hs8]) ? precedentsData[hs8] : []);
  return {
    hsCode: hs8,
    tenVi: taxData[hs8]?.vn || null,
    soLuong: ds.length,
    mauSoHieu: [...new Set(ds.map((x) => x.tbTchqNumber).filter(Boolean))].slice(0, 5),
  };
}

function tongHopTienLeKhacMaCungPhanNhom(hs6, excludeHs8 = null) {
  const prefix6 = String(hs6 || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(prefix6)) return null;
  const ma8List = Object.keys(precedentsData)
    .filter((k) => /^\d{8}$/.test(k) && k.startsWith(prefix6) && Array.isArray(precedentsData[k]) && precedentsData[k].length > 0)
    .sort();
  if (excludeHs8 != null) {
    const maDangTra = String(excludeHs8).replace(/\D/g, '');
    const danhSachMaKhac = ma8List.filter((k) => k !== maDangTra);
    if (danhSachMaKhac.length === 0) return null;
    return {
      phanNhom6: prefix6,
      maDangTra,
      soMaKhac: danhSachMaKhac.length,
      danhSachMaKhac: danhSachMaKhac.map(tomTatMaTienLe8So),
      canhBaoVi: `Trong cùng phân nhóm 6 số ${prefix6} còn có tiền lệ ở mã 8 số khác (${danhSachMaKhac.join(', ')}) — cần đối chiếu mô tả cấu tạo, chức năng thực tế trước khi chốt mã.`,
    };
  }
  if (ma8List.length < 2) return null;
  return {
    phanNhom6: prefix6,
    soMa8CoTienLe: ma8List.length,
    danhSachMa: ma8List.map(tomTatMaTienLe8So),
    canhBaoVi: `Trong cùng phân nhóm 6 số ${prefix6} có tiền lệ ở ${ma8List.length} mã 8 số khác nhau (${ma8List.join(', ')}) — cần đối chiếu mô tả cấu tạo, chức năng thực tế trước khi chốt mã.`,
  };
}

function tongHopPhanNhomCoKhacMaTuDanhSach(list) {
  const seen6 = new Set();
  const phanNhomCoKhacMa = [];
  for (const item of Array.isArray(list) ? list : []) {
    const digits = String(item?.finalHsCode || item?.precedent?.finalHsCode || '').replace(/\D/g, '');
    if (digits.length < 6) continue;
    const hs6 = digits.slice(0, 6);
    if (seen6.has(hs6)) continue;
    seen6.add(hs6);
    const info = tongHopTienLeKhacMaCungPhanNhom(hs6, null);
    if (info) phanNhomCoKhacMa.push(info);
  }
  return phanNhomCoKhacMa;
}

/** Multi-route handler consolidating several logical endpoints into one function
 * (fewer cold starts, tidy repo — not a plan constraint).
 * Entry: `GET /api/dataset` with `resource` query (set via rewrites from legacy URLs).
 */
/**
 * Ghi số hiệu tra KHÔNG thấy trong sổ cộng đồng (found:false) vào JSONL — bot đêm gom sinh issue.
 * Không gọi GitHub trong request path (tránh tăng độ trễ + lộ token); chỉ append 1 dòng JSON.
 */
function ghiMissSoHieu(danhSach) {
  try {
    const fs_ = require('fs');
    const { dataPath } = require('../lib/data-paths');
    // dataPath(): tôn trọng HS_DATA_DIR — prod ghi vào volume /data (bền qua deploy),
    // không phải /app/data trong ảnh (bị thay mỗi lần deploy).
    const line = JSON.stringify({ ts: new Date().toISOString(), soHieu: danhSach }) + '\n';
    fs_.appendFileSync(dataPath('legal-status-miss.jsonl'), line);
  } catch { /* không bao giờ làm hỏng request vì ghi log */ }
}

module.exports = async function handler(req, res) {
  setCors(res, req);
  if (handleOptions(req, res)) return;

  const resourceGoc = String(req.query.resource || '').trim();
  // Bí danh gạch nối → tên chuẩn (chuẩn hoá TRƯỚC kiểm quyền để quyền và định tuyến luôn khớp).
  const resource = resourceGoc === 'rui-ro-phan-loai' ? 'rui_ro_phan_loai' : resourceGoc;
  // Allowlist tường minh trong lib/public-access.js — resource mới mặc định KÍN.
  if (requireAuthUnlessPublic(req, res, { endpoint: 'dataset', resource })) return;
  locDauRaKhach(req, res, { precedents: gonTienLe, confusion_pairs: gonCapDeNham, goi_bac: gonGoiBac, demand: gonNhuCau }[resource]);
  const choKhach = laKhach(req); // lời viết cho người trong nhà và cho khách khác nhau ở vài chỗ: nơi sinh câu chọn theo cờ này
  const coAuth = hasAuthorizationHeader(req);
  const datCacheCongKhai = (cc) => {
    if (!coAuth) res.setHeader('Cache-Control', cc);
  };
  // Gói căn cứ soát/giải trình (#337): CHỈ POST, KÍN (khoá dịch vụ / HS_API_TOKEN), không gọi LLM.
  // Không nằm trong allowlist lib/public-access.js → requireAuthUnlessPublic ở trên đã đòi Bearer.
  if (resource === 'evidence_pack') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed', hint: 'POST /api/evidence-pack { maHs: string[1..2], moTa, thongSo? }' });
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['Body không phải JSON hợp lệ.'] }); }
    }
    const v = validateEvidenceInput(body);
    if (!v.ok) return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: v.loi });
    try {
      const pack = buildEvidencePack(v.data, { choKhach });
      const caller = serviceCaller(req);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ...pack, ...(caller ? { usage: [] } : {}) });
    } catch (e) {
      return res.status(500).json({ error: 'evidence pack failed', detail: e.message });
    }
  }

  // Móng v2 khâu 3 (M-87, ADR-0011): máy kiểm vết của LLM — câu trích có nguyên văn không, đường đi 4→6→8 có liền mạch không.
  // CHỈ POST, KÍN (không nằm trong allowlist lib/public-access.js), không gọi LLM, không đổi đường khách hiện có.
  if (resource === 'kiem_vet') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed', hint: 'POST /api/kiem-vet { trich?: [{id,cau}], vet?: [{bac?,chon,trich?}] }' });
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['Body không phải JSON hợp lệ.'] }); }
    }
    try {
      const kq = require('../lib/tri-thuc/kiem-vet').kiemVet(body || {});
      if (kq.loi) return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: kq.loi });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(kq);
    } catch (e) {
      return res.status(503).json({ error: 'KIEM_VET_LOI', message: String((e && e.message) || e).slice(0, 200) });
    }
  }

  // Móng v2 khâu 2 (M-87, ADR-0004): gói luật cho MỘT bậc, ghép từ phaiDoc (M-34) + goiPhanBiet + khâu 1. Bậc gốc (?goc=1) và
  // bậc Chương (?chuong=<2 số>) đưa trọn theo kho luật (không trần cỡ); trần 8 KB chỉ áp lên phần tuỳ chọn của bậc 4 số trở xuống.
  // CHỈ GET, KÍN (không nằm trong allowlist lib/public-access.js), không gọi LLM, không đổi đường khách hiện có.
  if (resource === 'goi_bac') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed', hint: 'GET /api/goi-bac?goc=1 (mọi Chương và nguyên văn Quy tắc tổng quát) → ?chuong=38&du=1 (trọn chú giải Phần, Chương và mọi nhóm của Chương; thêm &huongDan=1 để kèm lớp hướng dẫn) → ?ungVien=3401,3808&q=<mô tả>&du=1 (tối đa 5 nhóm) → ?nut=<mã 4–8 số>&du=1' });
    const saiDauVao = (cau) => res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: [cau] });
    const nutQ = String(req.query.nut || '').trim();
    const ungVien = String(req.query.ungVien || '').split(',').map((x) => x.trim()).filter(Boolean);
    // goc là bộ chọn: giá trị lạ thì báo sai, không lặng lẽ bỏ qua rồi chạy bộ chọn khác gửi kèm.
    const gocRaw = req.query.goc !== undefined ? String(req.query.goc).trim() : '';
    if (gocRaw !== '' && !/^(1|on|true|0|off|false)$/i.test(gocRaw)) return saiDauVao('Tham số goc chỉ nhận 1/on/true hoặc 0/off/false.');
    const gocQ = /^(1|on|true)$/i.test(gocRaw);
    const chuongQ = String(req.query.chuong ?? '').trim();
    const qQ = String(req.query.q || '').slice(0, 300);
    const duRaw = req.query.du !== undefined ? String(req.query.du).trim() : '';
    let duQ;
    if (duRaw !== '') {
      if (/^(1|on|true)$/i.test(duRaw)) duQ = true;
      else if (/^(0|off|false)$/i.test(duRaw)) duQ = false;
      else return saiDauVao('Tham số du chỉ nhận 1/on/true hoặc 0/off/false.');
    }
    // Lớp hướng dẫn (chú giải tổng quát) của bậc Chương: chỉ kèm khi gọi rõ ?huongDan=1. Tham số này chỉ được xét khi có ?chuong=;
    // lời gọi khác (nut, ungVien, goc) không đọc nó, nên một giá trị lạ không làm đổi kết quả của lời gọi cũ.
    const huongDanRaw = chuongQ && req.query.huongDan !== undefined ? String(req.query.huongDan).trim() : '';
    let kemHuongDan = false;
    if (huongDanRaw !== '') {
      if (/^(1|on|true)$/i.test(huongDanRaw)) kemHuongDan = true;
      else if (!/^(0|off|false)$/i.test(huongDanRaw)) return saiDauVao('Tham số huongDan chỉ nhận 1/on/true hoặc 0/off/false.');
    }
    if (!nutQ && !ungVien.length && !gocQ && !chuongQ) return saiDauVao('Cần ?goc=1, ?chuong=<chương 2 số>, ?ungVien=<nhóm 4 số, cách nhau dấu phẩy> hoặc ?nut=<mã HS 4–8 số hoặc nút bieu:…>.');
    // Bậc gốc và bậc Chương không đi chung với bộ chọn khác (kể cả đi chung với nhau): gọi lẫn thì báo sai, không tự chọn hộ.
    if ((gocQ || chuongQ) && (nutQ || ungVien.length || (gocQ && chuongQ))) return saiDauVao('Mỗi lần gọi chỉ dùng MỘT bộ chọn: goc, chuong, ungVien hoặc nut.');
    // Thông điệp 503 của một lỗi bị ném không chép lời lỗi gốc (lời lỗi của hệ thống mang đường dẫn máy chủ, lời lỗi JSON mang chữ của
    // tệp): chỉ ghép từ phần an toàn là một câu cố định, mã lỗi (e.code, không có thì e.name) và tên tệp trần của e.path nếu có.
    const thongDiepLoiNem = (e) => {
      const ma = [e && e.code, e && e.name].find((x) => typeof x === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(x)) || 'Error';
      // Chỉ nêu tên khi phần cuối của e.path là tên một tệp dữ liệu (đuôi .json, .jsonl, .gz); tên thư mục thì bỏ.
      const cuoi = e && typeof e.path === 'string' && e.path ? path.win32.basename(e.path) : '';
      const tep = /^[\w.-]{1,80}\.(?:jsonl?|gz)$/i.test(cuoi) ? cuoi : '';
      return `Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi ${ma}${tep ? `, tệp ${tep}` : ''}).`;
    };
    try {
      const kq = require('../lib/tri-thuc/goi-bac').goiBac({ nut: nutQ || undefined, ungVien, ...(chuongQ ? { chuong: chuongQ } : {}), ...(gocQ ? { goc: true } : {}), q: qQ || undefined, ...(duQ !== undefined ? { du: duQ } : {}), ...(kemHuongDan ? { kemHuongDan: true } : {}) });
      // Lỗi của kho (đọc không được, thiếu tệp, thiếu chữ) không phải lỗi đầu vào: trả 503 như mọi lỗi đọc khác. Câu lỗi kho do
      // lib/tri-thuc/goi-bac.js tự soạn (tên tệp trần, id nút, số đếm), không mang lời lỗi gốc hay đường dẫn của máy chủ.
      if (kq.loi && kq.loiKho) return res.status(503).json({ error: 'GOI_BAC_LOI', message: kq.loi.join(' ').slice(0, 200) });
      if (kq.loi) return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: kq.loi });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(kq);
    } catch (e) {
      // Lời lỗi gốc không ra phản hồi, nên ghi vào nhật ký máy chủ (cùng khuôn dòng 'handler error' của server.js) để người vận hành còn dò được.
      console.error(new Date().toISOString(), 'goi-bac error', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
      return res.status(503).json({ error: 'GOI_BAC_LOI', message: thongDiepLoiNem(e).slice(0, 200) });
    }
  }

  // GET cho mọi resource; POST chỉ mở cho screening batch nhãn hiệu (số lượng lớn).
  const isTrademarkBatch = req.method === 'POST' && resource === 'trademark';
  if (req.method !== 'GET' && !isTrademarkBatch) {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!resource) {
    return res.status(400).json({
      error: 'Missing resource',
      hint: 'Use legacy URLs such as /api/kg_stats — they rewrite here.',
    });
  }

  try {
    if (resource === 'kg_stats') {
      res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'private, max-age=3600');
      res?.removeHeader?.('Cache-Tag');
      return res.status(200).json(kgStatsPayload());
    }

    if (resource === 'chapters') {
      datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 3600));
      const chapters = buildChaptersIndex();
      return res.status(200).json({ total: chapters.length, chapters });
    }

    if (resource === 'admin_audit') {
      const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
      const entries = readAuditLog({ hsCode: req.query.hs || req.query.hsCode, limit });
      return res.status(200).json({ total: entries.length, entries });
    }

    if (resource === 'conflicts') {
      const { hs } = req.query;
      if (!hs) {
        return res.status(400).json({
          error: 'hs parameter required',
          example: '/api/conflicts?hs=19011020',
        });
      }
      const hsCode = normalizeHs(hs);
      const payload = conflictsData[hsCode];
      if (!payload) {
        return res.status(404).json({
          found: false,
          hsCode,
          message: `No conflict data for ${hsCode}`,
        });
      }
      return res.status(200).json({
        found: true,
        hsCode,
        ...payload,
      });
    }

    if (resource === 'precedents') {
      const { hs, q, description } = req.query;
      // #443 — tra THẲNG theo số hiệu văn bản ("3609" / "3609/TB-TCHQ"): khách/broker
      // thường CÓ SẴN số TB trong tay, cần đường xác minh/trích dẫn không qua chấm điểm
      // mô tả (đường mô tả có ngưỡng 0,55 nên bản ghi đúng vẫn bị nuốt khi câu chữ lệch).
      const soHieu = String(req.query.maTb || req.query.soHieu || '').trim();
      if (soHieu) {
        const items = tienLeTheoNguoiGoi(findBySoHieu(soHieu), choKhach);
        if (!items.length) {
          return res.status(200).json({ found: false, soHieu, total: 0, items: [] });
        }
        return res.status(200).json({ found: true, soHieu, total: items.length, items });
      }
      const searchText = String(q || description || '').trim();
      // Cổng chỉ gửi được mã và mô tả hàng: ô mô tả ghi đúng một số hiệu thông báo thì tra thẳng, trả cùng hình với đường mô tả.
      if (/^(?:tb|cv)?\s*\d{1,6}\/(?:\d{4}\/)?[a-zđ]+(?:-[a-zđ]+)*$/iu.test(searchText)) {
        const matches = tienLeTheoNguoiGoi(findBySoHieu(searchText.split('/')[0]), choKhach).map((m) => ({ ...m, similarity: 1 })); // hợp đồng: mục nào ở `matches` cũng có điểm khớp
        if (matches.length) return res.status(200).json({ found: true, query: searchText, traTheo: 'soHieu', total: matches.length, matches });
      }
      if (searchText.length >= 3) {
        // Ngưỡng #359: dưới ngưỡng KHÔNG trả match — trả found:false kèm lý do, để người
        // đọc hiểu "không có tiền lệ đủ gần" chứ không phải "hệ thống lỗi". Trước đây
        // top-k trả về bất kể độ liên quan (0,15) nên 20/10 người khai thấy found:true
        // với tiền lệ điều khiển từ xa bảng giá điện tử cho một nắp tủ điện.
        // hs (nếu có) chỉ ưu tiên nhóm 4 số, KHÔNG lọc bỏ tiền lệ nhóm khác.
        // #2794 Mục 3: mở rộng đồng nghĩa chuyên ngành PLC & khử nhiễu pháp nhân "Plc",
        // giữ nguyên kết quả gốc cho mọi truy vấn không thuộc nhóm đồng nghĩa PLC.
        const { matches: khop, ganKetQua: canKe, tuDongNghiaMoRong } = timTienLeTheoMoTaMoRong(searchText, { hs });
        const [matches, ganKetQuaRaw] = [khop, canKe].map((ds) => tienLeTheoNguoiGoi(ds, choKhach));
        const coWco = matches.some((m) => m.loaiNguon === 'WCO_OP');
        const wcoBanQuyen = coWco ? banQuyen(choKhach) : null;
        if (!matches.length) {
          // #443 — đừng nuốt kết quả cận kề: trả kèm ganKetQua[] (top-3 ĐƯỚI ngưỡng,
          // kèm similarity + cờ biChanTran) để người/LLM tầng trên tự quyết. Ca 22/10
          // ("bộ truyền động điện cho van bướm") bản ghi ĐÚNG 3609/TB-TCHQ đứng top-1
          // ganKetQua với sim 0,381 — trước đây bị nuốt mất hoàn toàn.
          const ganKetQua = ganKetQuaRaw.map((m) => ({
            similarity: m.similarity,
            duoiNguong: true,
            ...(m.biChanTran ? { biChanTran: true } : {}),
            ...m,
          }));
          const phanNhomCoKhacMa = tongHopPhanNhomCoKhacMaTuDanhSach(ganKetQua);
          return res.status(200).json({
            found: false,
            query: searchText,
            total: 0,
            matches: [],
            nguong: NGUONG_KHOP_TIEN_LE,
            lyDo: `không có tiền lệ đủ gần (mọi tiền lệ khớp dưới ngưỡng similarity ${NGUONG_KHOP_TIEN_LE})`,
            ...(tuDongNghiaMoRong.length ? { tuDongNghiaMoRong } : {}),
            ...(ganKetQua.length ? {
              ganKetQua,
              ghiChu: 'ganKetQua là kết quả CẬN KỀ dưới ngưỡng (kèm similarity; biChanTran = điểm bị chặn trần 0,45 vì câu hỏi không trùng tên tiền lệ) — người/LLM đọc tự quyết định, KHÔNG tự coi là tiền lệ.',
            } : {}),
            ...(phanNhomCoKhacMa.length ? {
              coTienLeKhacMaCungPhanNhom: true,
              tienLeKhacMaCungPhanNhom: phanNhomCoKhacMa,
            } : {}),
          });
        }
        const phanNhomCoKhacMa = tongHopPhanNhomCoKhacMaTuDanhSach(matches);
        return res.status(200).json({
          found: true,
          query: searchText,
          total: matches.length,
          matches,
          nguong: NGUONG_KHOP_TIEN_LE,
          ...(coWco ? { banQuyen: wcoBanQuyen } : {}),
          ...(phanNhomCoKhacMa.length ? {
            coTienLeKhacMaCungPhanNhom: true,
            tienLeKhacMaCungPhanNhom: phanNhomCoKhacMa,
          } : {}),
        });
      }
      if (!hs) {
        return res.status(400).json({
          error: 'hs or q (description) parameter required',
          examples: ['/api/precedents?hs=03046200', '/api/precedents?q=máy bơm Pentax'],
        });
      }
      // #538: normalizeHs pad cứng 8 số cho taxData — tiền lệ lại có key nhóm 4/6 số (17+24 key)
      // nên query tiền tố bị pad thành mã không tồn tại (8526 → "No precedents for 85260000"
      // dù nhánh 8526 giữ 6 tiền lệ; 170191 còn pad trùng nhầm key khác). Xử lý TẠI CHỖ theo
      // tiền tố, không đụng normalizeHs dùng chung. found:false trả 200 (thống nhất đường q=;
      // gateway đọc body qua trangThaiHopLe nên 404 cũ cũng chỉ là found:false).
      const hsRaw = String(hs).replace(/\D/g, '');
      const giuBanTho = /^(1|true)$/i.test(String(req.query?.raw || '').trim());
      const khoiThayThe = (maTra) => {
        const dsThay = timTienLeBiThayTheoMa(maTra);
        if (!dsThay.length) return {};
        const tienLeBiThayThe = dsThay.map((m) => ({
          soHieuCu: m.cu.soHieu,
          ngayCu: m.cu.ngay,
          maCu: m.cu.ma,
          soHieuMoi: m.moi.soHieu,
          ngayMoi: m.moi.ngay,
          maMoi: m.moi.ma,
          canCu: m.canCu,
        }));
        const coTraiChieu = tienLeBiThayThe.some((x) => Boolean(x.maMoi) && x.maMoi !== x.maCu);
        const moTa = tienLeBiThayThe
          .map((x) => {
            const cuLabel = `${x.soHieuCu}${x.ngayCu ? ` (${x.ngayCu})` : ''}`;
            const moiLabel = `${x.soHieuMoi}${x.ngayMoi ? ` (${x.ngayMoi})` : ''}`;
            if (x.maMoi && x.maMoi !== x.maCu) {
              return `${cuLabel} tại mã ${x.maCu} đã bị thay thế bởi ${moiLabel} sang mã ${x.maMoi}`;
            }
            if (x.maMoi && x.maMoi === x.maCu) {
              return `${cuLabel} đã bị sửa đổi, thay thế bởi ${moiLabel} (giữ nguyên mã ${x.maMoi})`;
            }
            return `${cuLabel} đã bị thay thế bởi ${moiLabel}`;
          })
          .join('; ');
        return {
          tienLeBiThayThe,
          ...(coTraiChieu ? { coTienLeTraiChieu: true } : {}),
          canhBaoThayTheVi: `Cảnh báo tiền lệ đã bị Hải quan sửa đổi/thay thế: ${moTa}. Không dùng văn bản cũ làm căn cứ ủng hộ.`,
        };
      };
      if (hsRaw.length === 4 || hsRaw.length === 6) {
        const matchedKeys = Object.keys(precedentsData).filter((k) => k.startsWith(hsRaw)).sort();
        const khacMa6 = hsRaw.length === 6 ? tongHopTienLeKhacMaCungPhanNhom(hsRaw, null) : null;
        const thayThePfx = khoiThayThe(hsRaw);
        if (matchedKeys.length === 0) {
          return res.status(200).json({
            found: false,
            hsCode: hsRaw,
            prefix: true,
            message: `No precedents under ${hsRaw}`,
            ...(hsRaw.length === 6 ? { coTienLeKhacMaCungPhanNhom: false } : {}),
            ...thayThePfx,
          });
        }
        const itemsRaw = matchedKeys.flatMap((k) => precedentsData[k].map((it) => ({ ...it, tuMa: k })));
        const items = giuBanTho ? itemsRaw : khuTrungTienLeTheoSoHieu(itemsRaw, { theoTuMa: true });
        return res.status(200).json({
          found: true,
          hsCode: hsRaw,
          prefix: true,
          matchedKeys,
          total: items.length,
          items,
          ...(hsRaw.length === 6 ? {
            coTienLeKhacMaCungPhanNhom: Boolean(khacMa6),
            ...(khacMa6 ? { tienLeKhacMaCungPhanNhom: khacMa6 } : {}),
          } : {}),
          ...thayThePfx,
        });
      }
      const hsCode = normalizeHs(hs);
      const itemsRaw8 = precedentsData[hsCode] || [];
      const items = giuBanTho ? itemsRaw8 : khuTrungTienLeTheoSoHieu(itemsRaw8);
      const laMa8So = hsRaw.length === 8;
      const khacMa8 = laMa8So ? tongHopTienLeKhacMaCungPhanNhom(hsCode.slice(0, 6), hsCode) : null;
      const thayThe8 = laMa8So ? khoiThayThe(hsCode) : {};
      if (items.length === 0) {
        const tienLeAnhEm = laMa8So ? timTienLeAnhEmCungTieuDe(hsCode) : null;
        return res.status(200).json({
          found: false,
          hsCode: hsRaw || hsCode,
          items: [],
          message: `No precedents for ${hsCode}`,
          ...(tienLeAnhEm ? { tienLeAnhEmCungTieuDe: tienLeAnhEm } : {}),
          ...(laMa8So ? {
            coTienLeKhacMaCungPhanNhom: Boolean(khacMa8),
            ...(khacMa8 ? { tienLeKhacMaCungPhanNhom: khacMa8 } : {}),
          } : {}),
          ...thayThe8,
        });
      }
      return res.status(200).json({
        found: true,
        hsCode,
        total: items.length,
        items,
        ...(laMa8So ? {
          coTienLeKhacMaCungPhanNhom: Boolean(khacMa8),
          ...(khacMa8 ? { tienLeKhacMaCungPhanNhom: khacMa8 } : {}),
        } : {}),
        ...thayThe8,
      });
    }

    if (resource === 'confusion_pairs') {
      // Từ điển mâu thuẫn HS (CEO + Grok). KÍN cho tới khi các mục được duyệt (verified).
      const { hs, q, id } = req.query;
      if (id) {
        const entry = confusionPairs.getEntry(id);
        return entry ? res.status(200).json({ found: true, entry }) : res.status(404).json({ found: false, id });
      }
      const text = String(q || '').trim();
      if (text.length >= 3) {
        const hits = confusionPairs.lookupByText(text);
        const alerts = hs ? confusionPairs.confusionAlertsFor(text, [hs]) : [];
        return res.status(200).json({ found: hits.length > 0, query: text, total: hits.length, entries: hits, ...(hs ? { alerts } : {}) });
      }
      if (hs) {
        const hits = confusionPairs.lookupByHs(hs);
        return res.status(200).json({ found: hits.length > 0, hsCode: String(hs), total: hits.length, entries: hits });
      }
      return res.status(200).json({ ...confusionPairs.stats(), entries: confusionPairs.listEntries() });
    }

    if (resource === 'admin_overview') {
      return res.status(200).json(buildAdminOverview());
    }

    if (resource === 'oz_precedents') {
      const { hs, q, description } = req.query;
      if (hs) {
        const result = await searchOzByHs(hs, { limit: req.query.limit });
        return res.status(200).json({
          found: result.items.length > 0,
          hsCode: result.hsCode,
          distinctProducts: result.distinctProducts,
          totalDeclarations: result.totalDeclarations,
          items: result.items,
        });
      }
      const searchText = String(q || description || '').trim();
      if (searchText.length < 3) {
        return res.status(400).json({
          error: 'hs or q (description, min 3 chars) parameter required',
          examples: ['/api/oz-precedents?hs=85171300', '/api/oz-precedents?q=điện thoại iPhone'],
        });
      }
      // FREE keyword search (no Gemini) trên gold sạch
      const result = await searchOzByKeyword(searchText, { limit: 10 });
      return res.status(200).json({
        found: result.total > 0,
        query: result.query,
        total: result.total,
        matches: result.items,
      });
    }

    if (resource === 'materials' || resource === 'material_taxonomy') {
      const { q } = req.query;
      if (q && String(q).trim().length >= 2) {
        const materials = detectMaterials(String(q));
        return res.status(200).json({ query: q, total: materials.length, materials });
      }
      const families = listTaxonomySummary();
      return res.status(200).json({
        families,
        totalEntries: families.reduce((n, f) => n + f.count, 0),
      });
    }

    // Danh mục trường cần khai theo nhóm hàng (kế hoạch OZSource H6) — dữ liệu tĩnh, công khai.
    if (resource === 'declaration_fields') {
      const code = String(req.query.hs || req.query.heading || '').replace(/\D/g, '');
      if (code.length < 4) {
        return res.status(400).json({ error: 'Thiếu hoặc sai ?hs — cần mã 4, 6 hoặc 8 số, vd ?hs=8413' });
      }
      const spec = declarationFields(code);
      if (!spec) return res.status(404).json({ error: `Chưa có danh mục trường cho ${code}`, hs: code });
      return res.status(200).json(spec);
    }

    // Danh mục trường khai theo CHƯƠNG 2 số (khuôn chung khi chưa có nhóm 4 số) — dữ liệu tĩnh, công khai.
    // data/chapter-declaration-fields.json đã có; đây là cửa đọc theo chương (?chapter=84 hoặc ?hs=8481…).
    if (resource === 'chapter_declaration_fields') {
      const ch = String(req.query.chapter || req.query.hs || '').replace(/\D/g, '');
      if (ch.length < 2) {
        return res.status(400).json({ error: 'Thiếu hoặc sai ?chapter — cần số chương 2 chữ số, vd ?chapter=84' });
      }
      const ch2 = String(parseInt(ch.slice(0, 2), 10)).padStart(2, '0');
      const spec = chapterDeclarationFields(ch);
      if (!spec) return res.status(404).json({ error: `Chưa có danh mục trường cho chương ${ch2}`, chapter: ch2 });
      return res.status(200).json(spec);
    }

    // Từ điển nhãn thông số tiếng Trung → khóa chuẩn (kế hoạch OZSource H2) — dữ liệu mở.
    if (resource === 'attribute_synonyms') {
      const dict = zhSpecDictionary();
      return res.status(200).json({
        version: dict.version,
        updated: dict.updated,
        license: dict.license,
        total: Object.keys(dict.keys || {}).length,
        keys: dict.keys,
      });
    }

    // Nhu cầu bổ sung tri thức từ hàng thật (phiếu hồ sơ khai báo) — gom, không số lượng.
    if (resource === 'demand') {
      const days = Math.min(365, Math.max(7, parseInt(req.query.days, 10) || 90));
      return res.status(200).json(aggregateDemand({ days }));
    }

    // Ý kiến phân loại WCO (Compendium 2022) — CÔNG KHAI từ 11/10/2026 (CEO Oz tuyên bố đã trả phí bản quyền, cho dùng công khai).
    // Chỉ trả ý kiến đã qua cổng mã/thứ tự (lib/wco-op.js#byHs): lý do là ĐỘ CHÍNH XÁC chứ không phải bản quyền.
    //   ?hs=8528|852852|85285200        → danh sách con trỏ (hs6, thứ tự, năm, độ tin cậy) + đường dẫn xem toàn văn
    //   ?hs=852852&n=6                  → toàn văn OCR tiếng Anh + bản dịch tiếng Việt (không chính thức) + nguồn + tuyên bố bản quyền
    //   ?hs=...&chiTiet=1               → như danh sách nhưng kèm toàn văn (tối đa 20 ý kiến)
    // Cây quan hệ HS theo chữ số (#236): vị trí, cha, anh em, con, phạm vi "Loại khác", nguồn gắn vào nút. Công khai, tĩnh.
    if (resource === 'hs_tree') {
      const T = require('../lib/hs-tree');
      const rt = require('../lib/so-tay-runtime');
      const hs = String(req.query.hs || '').replace(/\D/g, '');
      if (![2, 4, 5, 6, 7, 8].includes(hs.length)) {
        return res.status(400).json({ error: 'Thiếu hoặc sai ?hs — cần mã 2, 4, 6 hoặc 8 số (5/7 số = nút trung gian)', example: '/api/tree?hs=85044090' });
      }
      const n = T.nodeOf(hs);
      if (!n) return res.status(404).json({ found: false, hs, message: 'Mã không có trong biểu thuế / cây' });
      const { laThamSoGon, mapTreePayloadGon } = require('../lib/tax-mapper');
      const chonThamSo = (a, b) => (a != null && String(a).trim() !== '' ? a : b);
      const compact = laThamSoGon(req.query.compact, req.query.gon);
      const cha = n.parent ? T.nodeOf(n.parent) : null;
      const lk = n.cap === 8 && n.loaiKhac ? rt.loaiKhac(n.id) : null;
      if (compact) {
        return res.status(200).json(mapTreePayloadGon({
          node: n,
          parent: cha,
          ancestors: T.ancestorsOf(n.id),
          siblings: T.siblingsOf(n.id),
          children: n.children.map((id) => T.nodeOf(id)).filter(Boolean),
          loaiKhac: lk,
          labelOf: T.labelOf,
          taxData,
        }));
      }
      const S = require('../lib/hs-tree-sources');
      const nut = (x) => ({ id: x.id, cap: x.cap, ten: T.labelOf(x), tenVi: x.tenVi || null, tenEn: x.tenEn || null, suyRa: Boolean(x.suyRa), ...(x.tenNguon ? { tenNguon: x.tenNguon, tenNguonLoai: 'NGUYEN_VAN' } : {}), ...(x.cap === 8 ? { loaiKhac: Boolean(x.loaiKhac), gach: x.gach } : {}) });
      const con = n.children.slice(0, 200).map((id) => nut(T.nodeOf(id)));
      const src = S.sourcesOf(n.id);
      const rawPhaiDoc = String(chonThamSo(req.query.phaiDoc, req.query.kemPhaiDoc) ?? '').trim();
      const anPhaiDoc = /^(0|false|off|none|khong)$/i.test(rawPhaiDoc);
      const tomTatPhaiDoc = /^(tom_tat|tom-tat|summary)$/i.test(rawPhaiDoc);
      const coPhaiDoc = n.cap >= 4 || n.id.length >= 4;
      const phaiDocDayDu = `/api/tree?hs=${n.id}`;
      let phaiDocKhoi = {};
      if (coPhaiDoc) {
        if (anPhaiDoc) {
          phaiDocKhoi = { phaiDoc: null, phaiDocAn: true, phaiDocDayDu };
        } else if (tomTatPhaiDoc) {
          const pd = (() => { try { return require('../lib/do-thi/phai-doc').phaiDoc(n.id); } catch { return null; } })();
          const demMucBuoc = (b) => (Number.isFinite(b?.tong) ? b.tong : (Array.isArray(b?.muc) ? b.muc.reduce((acc, m) => acc + (Array.isArray(m?.gom) ? m.gom.length : 1), 0) : 0));
          const buocTomTat = pd && Array.isArray(pd.trinhTu) ? pd.trinhTu.map((b) => ({ buoc: b.buoc, soMuc: demMucBuoc(b) })) : [];
          phaiDocKhoi = pd
            ? {
                phaiDoc: {
                  id: pd.id,
                  cap: n.cap,
                  cheDo: 'TOM_TAT_CHI_MUC',
                  soBuoc: buocTomTat.length,
                  tongMuc: buocTomTat.reduce((s, b) => s + b.soMuc, 0),
                  buoc: buocTomTat,
                  phaiDocDayDu,
                },
                phaiDocTomTat: true,
                phaiDocDayDu,
              }
            : { phaiDoc: null, phaiDocTomTat: true, phaiDocDayDu };
        } else {
          phaiDocKhoi = { phaiDoc: (() => { try { return require('../lib/do-thi/phai-doc').phaiDoc(n.id, { choKhach }); } catch { return null; } })() }; // ADR-0005: luật nối tới nút này, phải đọc
        }
      }
      return res.status(200).json({
        found: true, hs: n.id,
        nut: nut(n),
        duongDan: T.ancestorsOf(n.id).map(nut),
        cha: cha ? nut(cha) : null,
        anhEm: T.siblingsOf(n.id).slice(0, 100).map(nut),
        con, ...(n.children.length > 200 ? { conConLai: n.children.length - 200 } : {}),
        ...(lk ? { loaiKhac: lk } : {}),
        ...phaiDocKhoi,
        nguon: src ? src.nguon : {},
        ghiChu: 'Cấu trúc suy từ chữ số của mã (2 chương, 4 nhóm, 5–6 phân nhóm WCO, 7 tiêu đề quốc gia, 8 dòng). Nút suyRa=true là tiêu đề bị lược khi nhập biểu thuế: cấu trúc chắc; tên có thì lấy nguyên văn biểu thuế Tổng cục (tenNguon), không có thì để null — không bịa. Phạm vi \"Loại khác\" đi theo dòng gạch của biểu (kể cả tiêu đề không mã). Nhãn nguồn: NGUYEN_VAN / DA_KIEM / AI_CHUA_KIEM.',
      });
    }

    // M-34 (#1915): tra cứu trình tự phải đọc theo ADR-0004 từ kho luật gốc (chỉ nhận id nút hoặc mã HS, không nhận mô tả hàng).
    if (resource === 'phai_doc') {
      const { phaiDoc } = require('../lib/do-thi/phai-doc');
      const q = String(req.query.id || req.query.hs || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Thiếu ?id hoặc ?hs (ví dụ ?id=bieu:7616 hoặc ?hs=761610)' });
      }
      const dayDu = String(req.query.dayDu || '') === '1';
      const kq = phaiDoc(q, { dayDu, choKhach });
      if (!kq) {
        return res.status(404).json({ found: false, query: q, message: `Không tìm thấy nút luật hợp lệ trong ${choKhach ? 'kho luật gốc' : 'data/luat-goc'}` });
      }
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).json({ found: true, ...kq });
    }

    if (resource === 'wco_opinions') {
      const wco = require('../lib/wco-op');
      const hs = String(req.query.hs || '').replace(/\D/g, '');
      if (![4, 6, 8].includes(hs.length)) {
        return res.status(400).json({ error: 'Thiếu hoặc sai ?hs — cần mã 4, 6 hoặc 8 số', example: '/api/wco-opinions?hs=852852' });
      }
      if (!wco.available()) {
        return res.status(404).json({ error: 'Kho ý kiến phân loại WCO chưa nạp trên máy chủ này', hs });
      }
      const key = hs.length === 8 ? hs.slice(0, 6) : hs;
      const list = wco.byHs(key);
      const ghiChu = `Danh sách có thể chưa đủ: ý kiến chưa đối chiếu được mã/số thứ tự in bị loại${choKhach ? '' : ' (đang chờ OCR lại)'}. Không có kết quả KHÔNG có nghĩa là mã này không có ý kiến.`;
      if (req.query.n !== undefined && req.query.n !== '') {
        if (key.length !== 6) return res.status(400).json({ error: 'Khi có ?n cần mã 6 số (hs6) để xác định ý kiến', example: '/api/wco-opinions?hs=852852&n=6' });
        const n = parseInt(req.query.n, 10);
        const o = list.find((x) => x.ord === n);
        if (!o) return res.status(404).json({ error: `Không có ý kiến ${key}/${req.query.n} đã qua cổng kiểm`, hs: key, n, ghiChu });
        return res.status(200).json(wco.view(o, { choKhach }));
      }
      const full = req.query.chiTiet === '1';
      return res.status(200).json({
        hs: key, total: list.length, daySuDu: !wco.incomplete(), ghiChu, banQuyen: wco.banQuyen(choKhach),
        items: list.slice(0, full ? 20 : 100).map((o) => (full ? wco.view(o, { choKhach }) : { hs: o.hs, thuTuTrongMa: o.ord, namThongQua: o.adoption || null, doTinCay: wco.doTinCay(o), xemToanVan: `/api/wco-opinions?hs=${o.hs}&n=${o.ord}` })),
        ...(full && list.length > 20 ? { conLai: list.length - 20 } : {}),
      });
    }

    // Danh mục rủi ro phân loại QĐ 2079 (công khai từ 30/10/2026) — TÍN HIỆU, không phải căn cứ pháp lý.
    if (resource === 'rui_ro_phan_loai') {
      const rr = require('../lib/rui-ro-phan-loai');
      const hs = String(req.query.hs || '').replace(/[\s.]/g, '');
      if (!/^[0-9]{4,10}$/.test(hs)) {
        return res.status(400).json({ error: 'Thiếu hoặc sai ?hs — cần mã 4–10 chữ số', example: '/api/rui-ro-phan-loai?hs=39231090' });
      }
      const [items, st] = await Promise.all([rr.tinHieuDanhMuc(hs), rr.trangThaiDanhMuc()]);
      const trangThai = items.length ? 'CO_TIN_HIEU' : (st.trangThai === 'CO_DU_LIEU' ? 'KHONG_CO_TIN_HIEU' : 'CHUA_CO_DU_LIEU');
      return res.status(200).json({
        hs,
        trangThai,
        vanBan: 'QĐ 2079/QĐ-TCHQ — Danh mục rủi ro về phân loại hàng hóa',
        phienBanMa: 'AHTN 2017',
        nhan: rr.NHAN,
        ghiChu: rr.GHI_CHU,
        ...(trangThai === 'CHUA_CO_DU_LIEU' ? { ghiChuDuLieu: 'Máy chủ chưa nạp danh mục — không có kết quả KHÔNG có nghĩa là mã này không nằm trong danh mục.' } : {}),
        total: items.length,
        items,
      });
    }

    // Khung kiểm tra chuyên ngành 2026 (NĐ 37/2026, danh mục mới từng bộ, căn cứ cũ bị thay) — tĩnh, công khai.
    if (resource === 'ktcn_regime') {
      return res.status(200).json(regimeSummary());
    }

    // Nguyên văn 6 Quy tắc tổng quát (Phụ lục II TT 31/2022/TT-BTC) từ kho luật gốc data/luat-goc/gir.jsonl (#2776 V11).
    if (resource === 'gir') {
      const rule = String(req.query.rule || req.query.q || req.query.id || '').trim() || null;
      const expRaw = req.query.explanatory !== undefined ? req.query.explanatory : req.query.chuGiai;
      let includeExplanatory = true;
      if (expRaw !== undefined && String(expRaw).trim() !== '') {
        const expStr = String(expRaw).trim();
        if (/^(1|true|on)$/i.test(expStr)) includeExplanatory = true;
        else if (/^(0|false|off)$/i.test(expStr)) includeExplanatory = false;
        else {
          res.setHeader('Cache-Control', 'no-store');
          res?.removeHeader?.('Cache-Tag');
          return res.status(400).json({
            error: 'DAU_VAO_SAI',
            message: 'Tham số explanatory chỉ nhận 1/true/on hoặc 0/false/off.',
          });
        }
      }
      const kq = require('../lib/gir').traNguyenVanGir({ rule, includeExplanatory });
      if (!kq.hopLe) {
        res.setHeader('Cache-Control', 'no-store');
        res?.removeHeader?.('Cache-Tag');
        return res.status(400).json({ error: 'DAU_VAO_SAI', message: kq.loi });
      }
      datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 3600));
      return res.status(200).json(kq);
    }

    if (resource === 'ministries') {
      const { chapter } = req.query;
      if (chapter) {
        const ch = String(parseInt(chapter, 10)).padStart(2, '0');
        const items = getMinistriesByChapter(ch);
        return res.status(200).json({ chapter: ch, total: items.length, items });
      }
      const items = listMinistries();
      return res.status(200).json({ total: items.length, items });
    }

    if (resource === 'legal_docs') {
      const { chapter, status, issuer } = req.query;
      // Mỗi văn bản kèm tình trạng theo sổ cộng đồng oz-wiki-plhq + cờ lệch với thư viện này.
      const items = listDocs({ chapter, status, issuer }).map((d) => ({ ...d, registry: plhq.docRegistry(d.code, d.status) }));
      return res.status(200).json({
        total: items.length,
        chapter: chapter || 'all',
        freshness: legalDocsInfo(),
        registryConflicts: items.filter((d) => d.registry?.statusConflict).length,
        items,
      });
    }

    if (resource === 'legal_doc') {
      const code = String(req.query.code || '').trim();
      if (!code) {
        return res.status(400).json({ error: 'code query required', example: '/api/legal-docs/08-2023-TT-BCT' });
      }
      const doc = getDocByCode(code);
      if (!doc) {
        return res.status(404).json({ found: false, code, message: 'Legal document not in catalog' });
      }
      return res.status(200).json({
        found: true, ...doc, freshness: legalDocsInfo(), registry: plhq.docRegistry(doc.code, doc.status),
      });
    }

    // Cầu nối sổ đăng ký cộng đồng oz-wiki-plhq: tra hiệu lực theo số hiệu (?so=A,B — tối đa 50).
    // Không có ?so → thông tin bản chụp + các văn bản thư viện riêng đang lệch tình trạng với sổ.
    if (resource === 'legal_status') {
      const meta = plhq.registryMeta();
      if (!meta) return res.status(503).json({ error: 'Chưa có bản chụp sổ cộng đồng (data/plhq-registry.json)' });
      const so = String(req.query.so || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 50);
      const tenQuery = String(req.query.ten || '').trim();
      if (tenQuery && tenQuery.length >= 3) {
        const ketQua = plhq.searchByTen(tenQuery, 10);
        return res.status(200).json({ registry: meta, query: tenQuery, total: ketQua.length, items: ketQua, timTheo: 'ten' });
      }

      if (so.length) {
        const items = so.map((q) => { const r = plhq.lookup(q); return r ? { query: q, found: true, ...r } : { query: q, found: false }; });
        // Ghi miss để bot đêm gom sinh issue nạp văn bản còn thiếu (thiết kế #224/#209).
        // Có miss → cấm lưu đệm biên để không nuốt dòng ghi vào legal-status-miss.jsonl.
        const misses = items.filter((x) => !x.found).map((x) => x.query);
        if (misses.length) {
          ghiMissSoHieu(misses);
          res.setHeader('Cache-Control', 'no-store');
          res?.removeHeader?.('Cache-Tag');
        }
        return res.status(200).json({ registry: meta, total: items.length, items });
      }
      const conflicts = plhq.libraryConflicts(listDocs());
      return res.status(200).json({
        registry: meta,
        libraryConflicts: conflicts,
        noteVi: 'libraryConflicts: văn bản trong thư viện /api/legal-docs ghi tình trạng khác sổ cộng đồng. Cần đối chiếu nguồn A trước khi sửa bên nào.',
      });
    }

    // Mốc đổi hiệu lực sắp tới (?ngay=YYYY-MM-DD, ?so_ngay=90) — trả VB lên hiệu lực MỚI,
    // hết hiệu lực, hoặc tạm ngưng trong cửa sổ ngày. Công cụ "canh" cho cả hệ thống:
    // TT 142/2026 (16-11-2026), NQ 43/2026 (31-12-2026), TT 154/2026 + Luật 11/2026 (2027).
    if (resource === 'hieu_luc_sap_doi') {
      const meta = plhq.registryMeta();
      if (!meta) return res.status(503).json({ error: 'Chưa có bản chụp sổ cộng đồng (data/plhq-registry.json)' });
      const tu = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.tu || '')) ? req.query.tu : ngayVN();
      const soNgay = Math.min(Math.max(Number(req.query.so_ngay) || 90, 1), 3650);
      const denD = new Date(tu); denD.setDate(denD.getDate() + soNgay);
      const den = denD.toISOString().slice(0, 10);
      const items = (plhq.allDocuments ? plhq.allDocuments() : []).flatMap((d) => {
        const out = [];
        if (d.hieuLucTu && d.tinhTrang === 'CHUA_CO_HIEU_LUC' && d.hieuLucTu >= tu && d.hieuLucTu <= den) {
          out.push({ soHieu: d.soHieu, ten: d.ten, tinhTrang: d.tinhTrang, suKien: 'LEN_HIEU_LUC', ngay: d.hieuLucTu, hieuLucTu: d.hieuLucTu, biThayTheBoi: d.biThayTheBoi || null });
        }
        if (d.hetHieuLucTu && d.tinhTrang === 'CON_HIEU_LUC' && d.hetHieuLucTu >= tu && d.hetHieuLucTu <= den) {
          out.push({ soHieu: d.soHieu, ten: d.ten, tinhTrang: d.tinhTrang, suKien: 'HET_HIEU_LUC', ngay: d.hetHieuLucTu, hetHieuLucTu: d.hetHieuLucTu, biThayTheBoi: d.biThayTheBoi || null });
        }
        return out;
      }).sort((a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : String(a.soHieu).localeCompare(String(b.soHieu))));
      return res.status(200).json({ registry: meta, tu, den, soNgay, total: items.length, items });
    }

    // GET /api/admin/llm-cost?ngay=YYYY-MM-DD (L0j, #547): chi phí LLM lượt công khai theo ngày giờ VN.
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'llm_cost') {
      const ngay = String(req.query.ngay || '').trim() || homNayVn();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay) || Number.isNaN(Date.parse(`${ngay}T00:00:00Z`))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['ngay phải dạng YYYY-MM-DD (giờ Việt Nam).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(tongHopNgay(ngay));
    }

    // GET /api/admin/ho-so-shadow?tu=YYYY-MM-DD&den=YYYY-MM-DD&benGoi=cong-oz,erp (L1-5f): tổng hợp số đo chạy bóng hồ sơ phân loại
    // (chỉ số). `benGoi` (tuỳ chọn, CSV tên bên gọi đã chuẩn hoá) lọc trước khi tổng hợp — để xem riêng lượt khách thật.
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'ho_so_shadow') {
      const { baoCaoShadow, NGAY_BAO_CAO: NGAY } = require('../lib/ho-so/api');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY.test(tu)) || (den && !NGAY.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const benGoi = String(req.query.benGoi || '').trim() || null;
      if (benGoi && !/^[a-z0-9_,-]{1,200}$/.test(benGoi)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['benGoi phải là danh sách tên bên gọi cách nhau dấu phẩy (chữ thường, số, gạch).'] });
      }
      return res.status(200).json(baoCaoShadow({ tu, den, ...(benGoi ? { benGoi } : {}) }));
    }

    // H3 (#2779): tổng hợp chạy bóng E → A trên /api/classify từ bong-tri-thuc-e-a.jsonl (chỉ số đo, không nội dung khách).
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'bong_tri_thuc_e_a') {
      const { baoCaoBongEA, NGAY_BAO_CAO: NGAY_EA } = require('../lib/tri-thuc/bong-e-a');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY_EA.test(tu)) || (den && !NGAY_EA.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const benGoi = String(req.query.benGoi || '').trim() || null;
      if (benGoi && !/^[a-z0-9_,-]{1,200}$/.test(benGoi)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['benGoi phải là danh sách tên bên gọi cách nhau dấu phẩy (chữ thường, số, gạch).'] });
      }
      return res.status(200).json(baoCaoBongEA({ tu, den, ...(benGoi ? { benGoi } : {}) }));
    }

    // OZV-2779 / #1830 P1a: tổng hợp chạy bóng Phễu 7 kênh + Bộ đi bậc H4 trên /api/classify và /api/suggest từ bong-pheu-7-kenh.jsonl (chỉ số đo, không nội dung khách).
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'bong_pheu_7_kenh') {
      const { baoCaoBongPheu7Kenh, NGAY_BAO_CAO: NGAY_PHEU } = require('../lib/tri-thuc/bao-cao-bong-pheu-h4');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY_PHEU.test(tu)) || (den && !NGAY_PHEU.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const benGoi = String(req.query.benGoi || '').trim() || null;
      if (benGoi && !/^[a-z0-9_,-]{1,200}$/.test(benGoi)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['benGoi phải là danh sách tên bên gọi cách nhau dấu phẩy (chữ thường, số, gạch).'] });
      }
      const endpointRaw = String(req.query.endpoint || '').trim();
      let endpoint = null;
      if (endpointRaw) {
        const TAP_ENDPOINT_HOP_LE = new Set(['classify', 'suggest', 'suggest_batch']);
        const dsEp = endpointRaw.toLowerCase().split(',').map((s) => s.trim());
        if (endpointRaw.length > 100 || !dsEp.length || dsEp.some((e) => !TAP_ENDPOINT_HOP_LE.has(e))) {
          return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['endpoint phải là danh sách thuộc classify, suggest, suggest_batch (cách nhau dấu phẩy).'] });
        }
        endpoint = [...new Set(dsEp)].join(',');
      }
      return res.status(200).json(baoCaoBongPheu7Kenh({
        tu,
        den,
        ...(benGoi ? { benGoi } : {}),
        ...(endpoint ? { endpoint } : {}),
      }));
    }

    // #1830 P1a: tổng hợp chạy bóng tra web Bước 0 (HS_BUOC_0_TRA_WEB) từ bong-buoc-0-tra-web.jsonl (chỉ số đo ẩn danh).
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'bong_buoc_0_tra_web') {
      const { baoCaoBongTraWebBuoc0, NGAY_BAO_CAO: NGAY_TRA_WEB } = require('../lib/tri-thuc/bao-cao-bong-tra-web-b0');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY_TRA_WEB.test(tu)) || (den && !NGAY_TRA_WEB.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const kenh = String(req.query.kenh || '').trim() || null;
      if (kenh && !/^[a-z0-9_,-]{1,100}$/.test(kenh)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['kenh phải là danh sách kênh cách nhau dấu phẩy (searxng, minimax, glm, khong_kenh).'] });
      }
      return res.status(200).json(baoCaoBongTraWebBuoc0({ tu, den, ...(kenh ? { kenh } : {}) }));
    }

    // #1830 P1b (S5): tổng hợp chạy bóng hỏi-đáp phân vai & bacDaChungMinh (HS_HOI_DAP_PHAN_VAI) từ bong-s5-hoi-dap.jsonl (chỉ số đo ẩn danh).
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'bong_s5_hoi_dap') {
      const { baoCaoBongS5HoiDap, NGAY_BAO_CAO: NGAY_S5 } = require('../lib/tri-thuc/bao-cao-bong-s5-hoi-dap');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY_S5.test(tu)) || (den && !NGAY_S5.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const kenh = String(req.query.kenh || '').trim() || null;
      if (kenh && !/^[a-z0-9_,-]{1,60}$/.test(kenh)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['kenh phải là danh sách kênh cách nhau dấu phẩy (classify, suggest, khac).'] });
      }
      return res.status(200).json(baoCaoBongS5HoiDap({ tu, den, ...(kenh ? { kenh } : {}) }));
    }

    // #1830 P1a: cửa quản trị hợp nhất xét mốc chạy bóng 3 luồng P1a (H3 + H4 + Bước 0 tra web) cho mốc 2026-12-14.
    // KÍN — không nằm trong allowlist lib/public-access.js (requireAuthUnlessPublic ở đầu handler đã đòi Bearer).
    if (resource === 'xet_moc_bong_p1a') {
      const {
        xetMocBongP1aCucBo,
        chuanHoaEndpointH4,
        NGAY_BAO_CAO: NGAY_XET_P1A,
      } = require('../lib/tri-thuc/xet-moc-bong-p1a');
      const tu = String(req.query.tu || '').trim() || null;
      const den = String(req.query.den || '').trim() || null;
      if ((tu && !NGAY_XET_P1A.test(tu)) || (den && !NGAY_XET_P1A.test(den))) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['tu/den phải dạng YYYY-MM-DD (ngày UTC).'] });
      }
      res.setHeader('Cache-Control', 'no-store');
      const benGoi = String(req.query.benGoi || '').trim() || null;
      if (benGoi && !/^[a-z0-9_,-]{1,200}$/.test(benGoi)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['benGoi phải là danh sách tên bên gọi cách nhau dấu phẩy (chữ thường, số, gạch).'] });
      }
      const kenhRaw = req.query.kenhB0 !== undefined ? req.query.kenhB0 : req.query.kenh;
      const kenhB0 = String(kenhRaw || '').trim() || null;
      if (kenhB0 && !/^[a-z0-9_,-]{1,100}$/.test(kenhB0)) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['kenhB0 phải là danh sách kênh cách nhau dấu phẩy (searxng, minimax, glm, khong_kenh).'] });
      }
      const coEp = req.query.endpointH4 !== undefined || req.query.endpoint !== undefined;
      const epRaw = req.query.endpointH4 !== undefined ? req.query.endpointH4 : req.query.endpoint;
      const ep = coEp ? chuanHoaEndpointH4(epRaw) : { hopLe: true, endpoint: null };
      if (!ep.hopLe) {
        return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['endpointH4 phải là danh sách thuộc classify, suggest, suggest_batch (cách nhau dấu phẩy).'] });
      }
      return res.status(200).json(xetMocBongP1aCucBo({
        tu,
        den,
        ...(benGoi ? { benGoi } : {}),
        ...(ep.endpoint ? { endpointH4: ep.endpoint } : {}),
        ...(kenhB0 ? { kenhB0 } : {}),
      }));
    }

    if (resource === 'kpi') {
      const kpi = buildKpiDashboard();
      return res.status(200).json(kpi);
    }

    if (resource === 'accuracy') {
      return res.status(200).json(getAccuracyStats());
    }

    if (resource === 'data_quality') {
      const reportPath = path.join(process.cwd(), 'data', 'data-quality-report.json');
      if (!fs.existsSync(reportPath)) {
        return res.status(404).json({ error: 'Chưa có report — chạy npm run data:quality-report rồi commit' });
      }
      const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      // ?category=missingVat → chỉ trả 1 nhóm finding
      const category = req.query.category;
      if (category) {
        const f = report.findings?.[category];
        if (!f) return res.status(404).json({ error: 'Unknown category', available: Object.keys(report.findings || {}) });
        return res.status(200).json({ generatedAt: report.generatedAt, category, ...f });
      }
      datCacheCongKhai(publicCacheHeaderDenNuaDemVN(3600, 0));
      return res.status(200).json(report);
    }

    if (resource === 'error_log') {
      const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
      const entries = readErrorLog(limit);
      return res.status(200).json({ total: entries.length, entries });
    }

    if (resource === 'policy_procedures') {
      const { code, hs } = req.query;
      const rawCondition = req.query.condition ?? req.query.tinhTrang;
      const { laThamSoGon, mapPolicyProceduresPayloadGon } = require('../lib/tax-mapper');
      const gon = laThamSoGon(req.query.compact, req.query.gon);
      const traLoiThuTuc = (payload, fullUrl) => res.status(200).json(
        gon ? mapPolicyProceduresPayloadGon(payload, { fullUrl }) : payload,
      );
      // ?code=attp → 1 procedure detail
      if (code) {
        const proc = getProcedureByCode(String(code));
        if (!proc) return res.status(404).json({ found: false, code });
        datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 0));
        return traLoiThuTuc({ found: true, ...proc }, `/api/policy-procedures/${encodeURIComponent(String(code))}`);
      }
      // ?hs=10011100 → procedures applicable to this HS code (kèm ?condition=used|new cho Chương 84/85 theo QĐ 18/2019/QĐ-TTg)
      if (hs) {
        const hsClean = String(hs).replace(/\D/g, '').slice(0, 8);
        let procedures = getProceduresForHs(hs);
        const evalUsed = danhGiaMayMocQuaSuDung(hsClean, rawCondition);
        const hasCondition = rawCondition !== undefined && String(rawCondition).trim() !== '';
        const condQuery = hasCondition ? `&condition=${encodeURIComponent(String(rawCondition).trim())}` : '';
        const fullUrl = `/api/policy-procedures?hs=${hsClean}${condQuery}`;
        datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 0));
        if (!evalUsed.inScope) {
          if (!hasCondition) {
            return traLoiThuTuc({ hsCode: hsClean, total: procedures.length, procedures }, fullUrl);
          }
          return traLoiThuTuc({
            hsCode: hsClean,
            condition: evalUsed.condition,
            applicable: false,
            usedMachineryPolicy: evalUsed,
            total: procedures.length,
            procedures,
          }, fullUrl);
        }
        if (evalUsed.condition === 'new') {
          procedures = procedures.filter((p) => p.code !== 'may-moc-da-qua-su-dung');
          return traLoiThuTuc({
            hsCode: hsClean,
            condition: 'new',
            applicable: false,
            usedMachineryPolicy: evalUsed,
            total: procedures.length,
            procedures,
          }, fullUrl);
        }
        if (evalUsed.condition === 'used') {
          if (!procedures.some((p) => p.code === 'may-moc-da-qua-su-dung')) {
            procedures = [...procedures, { ...evalUsed.procedure, matchedRaw: 'QĐ 18/2019/QĐ-TTg (đã qua sử dụng)' }];
          }
          return traLoiThuTuc({
            hsCode: hsClean,
            condition: 'used',
            applicable: true,
            legalBasis: evalUsed.legalBasis,
            usedMachineryPolicy: evalUsed,
            total: procedures.length,
            procedures,
          }, fullUrl);
        }
        if (!procedures.some((p) => p.code === 'may-moc-da-qua-su-dung')) {
          procedures = [...procedures, { ...evalUsed.procedure, conditional: true, matchedRaw: 'QĐ 18/2019/QĐ-TTg (tùy tình trạng mới hoặc đã qua sử dụng)' }];
        }
        return traLoiThuTuc({
          hsCode: hsClean,
          condition: null,
          conditional: true,
          askConditionVi: evalUsed.askConditionVi,
          conditionOptions: evalUsed.conditionOptions,
          legalBasis: evalUsed.legalBasis,
          usedMachineryPolicy: evalUsed,
          total: procedures.length,
          procedures,
        }, fullUrl);
      }
      // No params → list all procedure types
      const all = listProcedures();
      datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 0));
      return traLoiThuTuc({ total: all.length, procedures: all }, '/api/policy-procedures');
    }

    if (resource === 'products') {
      const { hs, limit: limitQ } = req.query;
      const limit = Math.min(Math.max(parseInt(limitQ, 10) || 8, 1), 20);

      // Summary mode: ?stats=1 → quy mô kho (không cần hs)
      if (String(req.query.stats || '') === '1' && !hs) {
        res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'private, max-age=3600');
        res?.removeHeader?.('Cache-Tag');
        return res.status(200).json(getStatsSummary());
      }

      // Product corpus is static between deploys (nhưng nếu có Authorization vẫn giữ private, no-store; khuyết danh kẹp nửa đêm VN)
      datCacheCongKhai(publicCacheHeaderDenNuaDemVN(86400, 3600));

      // Batch mode: ?hs=39269099,84833090
      const hsCodes = String(hs || '').split(',').map(s => s.trim().replace(/\D/g, '')).filter(s => s.length === 8);
      if (hsCodes.length === 0) {
        return res.status(400).json({
          error: 'hs parameter required (8-digit code or comma-separated list)',
          examples: ['/api/products?hs=39269099', '/api/products?hs=39269099,84833090', '/api/products?stats=1'],
        });
      }

      // products = tên hàng thật từ tờ khai; rỗng nghĩa là chưa có, không phải mã không có hàng.
      const results = hsCodes.map((hsCode) => {
        const products = getProducts(hsCode, limit);
        return { found: products.length > 0, hsCode, isLoaiKhac: isLoaiKhac(hsCode), total: products.length, products };
      });
      if (results.length === 1) return res.status(200).json(results[0]);
      return res.status(200).json({ total: results.length, results });
    }

    if (resource === 'prompt_versions') {
      return res.status(200).json(listPromptVersions());
    }

    if (resource === 'admin_suggestions') {
      const minCount = Math.max(parseInt(req.query.minCount, 10) || 3, 1);
      const patterns = detectRepeatedPatterns(minCount);
      return res.status(200).json({
        total: patterns.length,
        minCount,
        note: 'Patterns with ≥minCount director overrides within feedback. Approve bulk via POST /api/feedback/bulk-approve.',
        patterns,
      });
    }

    if (resource === 'trademark') {
      // ── Batch screening (số lượng lớn): POST { items: [{id?,brand?,text?,hs?,origin?}, ...] } ──
      // Trả gọn cho ERP screen hàng loạt: mỗi item 1 cờ rủi ro va chạm nhãn hiệu, không kèm giải trình.
      if (req.method === 'POST') {
        let body = req.body;
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body);
          } catch {
            return res.status(400).json({ error: 'Invalid JSON body' });
          }
        }
        const items = Array.isArray(body?.items) ? body.items : null;
        if (!items) {
          return res.status(400).json({
            error: 'Body phải có items[] — vd { "items": [{ "brand": "ABB", "hs": "85371019", "origin": "China" }] }',
          });
        }
        const MAX = 1000;
        if (items.length > MAX) {
          return res.status(400).json({ error: `Tối đa ${MAX} item/lần (gửi ${items.length}).` });
        }
        const byLevel = {};
        const results = items.map((it, i) => {
          const brand = String(it?.brand || it?.q || '').trim();
          const text = String(it?.text || it?.productName || it?.ten || '').trim();
          const hs = it?.hs || it?.hsCode;
          const origin = it?.origin || it?.xuatXu;
          const r = checkTrademarkRisk({ brand, text, hsCode: hs, origin });
          const top = r.matched ? r.matches[0] : null;
          const level = r.matched ? r.riskLevel : 'NONE';
          byLevel[level] = (byLevel[level] || 0) + 1;
          return {
            id: it?.id ?? i,
            brand: brand || null,
            hs: hs || null,
            origin: origin || null,
            matched: r.matched,
            riskLevel: level,
            mark: top?.mark || null,
            owner: top?.owner || null,
            customsRecorded: top?.customsRecorded ?? false,
            classMatch: top?.classMatch ?? null,
            cnExportLevel: top?.cnExportRisk?.level || null,
            verified: top?.verified ?? false,
            status: top?.status || null,
            regNo: top?.regNo || null,
          };
        });
        const flagged = results.filter((x) => x.matched).length;
        return res.status(200).json({
          total: results.length,
          flagged,
          byLevel,
          results,
          coverageNote:
            'Chỉ phát hiện nhãn CÓ trong watchlist (' +
            watchlistStats().total +
            ' nhãn). "matched:false" KHÔNG chắc là sạch — phụ thuộc độ phủ watchlist.',
          disclaimer: 'Tư vấn tham khảo, không phải phán quyết hải quan.',
        });
      }

      const q = String(req.query.q || req.query.brand || '').trim();
      const hsCode = req.query.hs || req.query.hsCode;
      const origin = req.query.origin || req.query.xuatXu;
      if (String(req.query.stats || '') === '1' && !q) {
        return res.status(200).json(watchlistStats());
      }
      if (q.length < 2) {
        return res.status(400).json({
          error: 'q (nhãn hiệu, tối thiểu 2 ký tự) required',
          examples: [
            '/api/trademark?q=vpower',
            '/api/trademark?q=honda&hs=84073100',
            '/api/trademark?q=honda&origin=CN&risk=1',
            '/api/trademark?stats=1',
          ],
        });
      }
      // risk=1: trả luôn object cảnh báo (dùng khi đã biết hsCode + origin)
      if (String(req.query.risk || '') === '1') {
        return res.status(200).json(checkTrademarkRisk({ brand: q, hsCode, origin }));
      }
      const matches = searchWatchlist(q, { hsCode, origin });
      return res.status(200).json({
        found: matches.length > 0,
        query: q,
        total: matches.length,
        matches,
        disclaimer: 'Tư vấn tham khảo, không phải phán quyết hải quan.',
      });
    }

    return res.status(404).json({ error: 'Unknown resource', resource });
  } catch (e) {
    return res.status(500).json({ error: 'dataset handler failed', detail: e.message });
  }
};
