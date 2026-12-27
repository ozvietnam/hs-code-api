// lib/plhq-registry.js — tra hiệu lực văn bản trong sổ đăng ký cộng đồng oz-wiki-plhq.
//
// Cột chính sách (`cs`) của biểu thuế dẫn văn bản theo nhiều kiểu viết ("1182/QĐ-BCT-PL2-2021",
// "12/2022/TT-BGTVT PL1", "01/2024/TT-BNNPTNT M9", "2711/QĐ-BKHCN 2022"). Module này rút số hiệu,
// đưa về khoá chung với kho cộng đồng (tools/lib/registry.mjs → khoa()) và trả tình trạng hiệu lực,
// văn bản thay thế, mức xác minh. Không đổi `cs`; chỉ báo.
const fs = require('fs');
const { loadJson } = require('./data-cache');
const { dataReadPath } = require('./data-paths');
const { keywords, meaningful } = require('./vi-tokens');

const WIKI = 'https://github.com/ozvietnam/oz-wiki-plhq/blob/main/registry/van-ban';
// Số hiệu trong chữ: 28/2026/TT-BCT, 08/2015/NĐ-CP, 1182/QĐ-BCT, 10.2022/TT-BTTT, 10.2022.TT.BTTTT, 54/2014/QH13
const RE_SO_HIEU = /\b\d{1,5}(?:[./](?:I_)?\d{4})?[./](?:TT|FT|NĐ|ND|QĐ|QD|NQ|TTLT)[-.][A-ZĐa-z]+|\b\d{1,3}\/\d{4}\/QH\d{2}\b/g;
// Lỗi gõ hay gặp trong biểu thuế → ký hiệu đúng.
const SUA_KY_HIEU = { BHKCN: 'BKHCN', BTTT: 'BTTTT', BBNPTNT: 'BNNPTNT', BNNMT: 'BNNPTNT' };

/**
 * Ô `hetHieuLucTu` của sổ dùng cho hai nghĩa: ngày đầu tiên hết hiệu lực ("từ 01/7/2026") và ngày cuối còn hiệu lực ("đến hết 31/12/2026"). Nghĩa sau nhận ra
 * được vì rơi đúng ngày cuối tháng mà không có văn bản thay thế hay bãi bỏ từ chính ngày đó (văn bản hướng dẫn, sửa đổi ghi cùng ngày không tính). Quy về nghĩa
 * đầu, không thì cả ngày 31/12 máy báo 174/2025/NĐ-CP đã hết hiệu lực. Ngày không đọc được thì giữ nguyên: ném lỗi ở đây là `load()` trả sổ rỗng.
 */
function ngayHetHieuLuc(d) {
  const ngay = d.hetHieuLucTu; const ms = /^\d{4}-\d{2}-\d{2}$/.test(ngay || '') ? Date.parse(ngay) : NaN;
  const sau = Number.isFinite(ms) ? new Date(ms + 86400000).toISOString().slice(0, 10) : '';
  const thay = ['bi_thay_the_boi', 'bi_bai_bo_boi'].flatMap((ten) => (Array.isArray(d.quanHeNguoc?.[ten]) ? d.quanHeNguoc[ten] : []));
  return sau.endsWith('-01') && !thay.some((e) => e?.tu_ngay === ngay) ? sau : ngay;
}

let _so = null;
function load() {
  if (_so) return _so;
  try {
    const raw = JSON.parse(fs.readFileSync(dataReadPath('plhq-registry.json'), 'utf8'));
    for (const d of raw.documents || []) if (d.hetHieuLucTu) d.hetHieuLucTu = ngayHetHieuLuc(d);
    const theoKhoa = new Map();
    // Số hiệu chuẩn trước, cách viết khác (so_hieu_khac — vd lỗi gõ trong biểu thuế) sau, không đè.
    for (const d of raw.documents || []) theoKhoa.set(khoa(d.soHieu), d);
    for (const d of raw.documents || []) for (const s of d.soHieuKhac || []) if (!theoKhoa.has(khoa(s))) theoKhoa.set(khoa(s), d);
    _so = { meta: { registryVersion: raw.registryVersion, syncedAt: raw.syncedAt, total: raw.total, repo: raw.repo }, theoKhoa, documents: raw.documents || [] };
  } catch {
    _so = { meta: null, theoKhoa: new Map(), documents: [] };
  }
  return _so;
}

/** Khoá so khớp — giống khoa() của oz-wiki-plhq + sửa lỗi gõ + bỏ năm/I_ thừa trước loại văn bản. */
function khoa(soHieu) {
  let s = String(soHieu || '').normalize('NFC').toUpperCase().replace(/Đ/g, 'D').replace(/\s+/g, '').replace(/[.,;:]$/, '');
  s = s.replace(/^(\d+)\.(\d{4})[./]/, '$1/$2/').replace(/[./](TT|FT|ND|QD|NQ|TTLT)[.-]/, '/$1-').replace(/\/I_(\d{4})\//, '/$1/').replace(/\/FT-/, '/TT-');
  // QĐ của bộ: "1182/2021/QD-BCT" → "1182/QD-BCT" (số hiệu chuẩn không mang năm)
  s = s.replace(/^(\d+)\/\d{4}\/QD-(?!TTG)/, '$1/QD-');
  s = s.replace(/-([A-Z]+)$/, (m, k) => `-${SUA_KY_HIEU[k] || k}`);
  return s;
}

/** Rút các số hiệu (đã chuẩn hoá, không trùng) trong một đoạn chữ chính sách. */
function trichSoHieu(text) {
  const seen = new Map();
  for (const m of String(text || '').match(RE_SO_HIEU) || []) {
    const k = khoa(m);
    if (!seen.has(k)) seen.set(k, m);
  }
  return [...seen.entries()].map(([k, raw]) => ({ khoa: k, raw }));
}

function saoChepQuanHeNguoc(ng) {
  const out = {};
  for (const [k, ds] of Object.entries(ng || {})) {
    if (Array.isArray(ds)) out[k] = ds.map((e) => ({ ...e }));
  }
  return out;
}

function rutCanhThayBai(d) {
  const ng = d.quanHeNguoc || {};
  if (Array.isArray(ng.bi_thay_the_boi) || Array.isArray(ng.bi_bai_bo_boi)) {
    return [
      ...(ng.bi_thay_the_boi || []).map((e) => ({ ...e, quan_he: e.quan_he || 'thay_the' })),
      ...(ng.bi_bai_bo_boi || []).map((e) => ({ ...e, quan_he: e.quan_he || 'bai_bo' })),
    ].filter((e) => e && e.tu);
  }
  return [
    ...(d.biThayTheBoi || []).map((tu) => ({ tu, quan_he: 'thay_the' })),
    ...(d.biBaiBoBoi || []).map((tu) => ({ tu, quan_he: 'bai_bo' })),
  ].filter((e) => e && e.tu);
}

const RE_TOAN_BO = /^toàn\s+bộ(?![\p{L}\p{M}\p{N}_])/iu;

function laCanhMotPhan(edge) {
  const pv = String(edge.pham_vi || '').trim();
  if (!pv) return false;
  return !RE_TOAN_BO.test(pv);
}

function tomTat(d) {
  const ng = d.quanHeNguoc || {};
  const ds = (ten) => (ng[ten] || []).map((e) => e.tu);
  return {
    soHieu: d.soHieu,
    ten: d.ten,
    coQuan: d.coQuan || null,
    hieuLucTu: d.hieuLucTu || null,
    hetHieuLucTu: d.hetHieuLucTu ?? null,
    tinhTrang: d.tinhTrang,
    biThayTheBoi: ds('bi_thay_the_boi'),
    biBaiBoBoi: ds('bi_bai_bo_boi'),
    biSuaDoiBoi: ds('bi_sua_doi_boi'),
    biTamNgungBoi: ds('bi_tam_ngung_boi'),
    quanHeNguoc: saoChepQuanHeNguoc(ng),
    hieuLucDaDoiChieu: typeof d.hieuLucDaDoiChieu === 'boolean' ? d.hieuLucDaDoiChieu : d.xacMinh?.hieuLucDaDoiChieu === true,
    xacMinh: typeof d.xacMinh === 'string' ? d.xacMinh : (d.xacMinh?.muc || 'CHUA_XAC_MINH'),
    url: d.url !== undefined ? d.url : (d.slug ? `${WIKI}/${d.slug}.yaml` : null),
  };
}

/**
 * Đánh giá tình trạng hiệu lực thực tế của văn bản tại mốc ngày `asOf` (`YYYY-MM-DD`, phục vụ KTSTQ 5 năm
 * và bảo vệ văn bản tiền nhiệm khi văn bản thay thế đang TAM_NGUNG_HIEU_LUC hoặc CHUA_CO_HIEU_LUC).
 */
function evaluateStatusAt(soHieuOrDoc, { asOf = todayVN(), _visited = new Set() } = {}) {
  if (!soHieuOrDoc) return null;
  const { theoKhoa } = load();
  let d = null;
  if (typeof soHieuOrDoc === 'string') {
    d = theoKhoa.get(khoa(soHieuOrDoc)) || null;
    if (!d) {
      const raw = trichSoHieu(soHieuOrDoc)[0]?.raw;
      if (raw) d = theoKhoa.get(khoa(raw)) || null;
    }
    if (!d) return null;
  } else if (typeof soHieuOrDoc === 'object') {
    d = soHieuOrDoc;
  } else {
    return null;
  }

  const hieuLucTu = d.hieuLucTu || null;
  const hetHieuLucTu = d.hetHieuLucTu || null;
  const tinhTrangGoc = d.tinhTrang || 'CHUA_XAC_MINH';
  const k = d.soHieu ? khoa(d.soHieu) : '';

  if (hieuLucTu && asOf < hieuLucTu) {
    return {
      soHieu: d.soHieu || null,
      asOf,
      tinhTrangGoc,
      tinhTrang: 'CHUA_CO_HIEU_LUC',
      hieuLucTu,
      hetHieuLucTu,
      active: false,
      protectedPredecessor: false,
      protectionRelation: null,
      effectiveReplacementFrom: null,
      replacements: [],
    };
  }

  if (k && _visited.has(k)) {
    let fallback = tinhTrangGoc;
    if (tinhTrangGoc === 'CHUA_CO_HIEU_LUC' && hieuLucTu && asOf >= hieuLucTu) {
      fallback = hetHieuLucTu && asOf >= hetHieuLucTu ? 'HET_HIEU_LUC' : 'CON_HIEU_LUC';
    } else if (tinhTrangGoc === 'HET_HIEU_LUC' && hetHieuLucTu && asOf < hetHieuLucTu) {
      fallback = 'CON_HIEU_LUC';
    } else if (tinhTrangGoc === 'CON_HIEU_LUC' && hetHieuLucTu && asOf >= hetHieuLucTu) {
      fallback = 'HET_HIEU_LUC';
    }
    return {
      soHieu: d.soHieu || null,
      asOf,
      tinhTrangGoc,
      tinhTrang: fallback,
      hieuLucTu,
      hetHieuLucTu,
      active: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(fallback),
      protectedPredecessor: false,
      protectionRelation: null,
      effectiveReplacementFrom: null,
      replacements: [],
    };
  }

  const nextVisited = new Set(_visited);
  if (k) nextVisited.add(k);
  const replacements = rutCanhThayBai(d).map((e) => {
    const targetDoc = theoKhoa.get(khoa(e.tu)) || null;
    const targetEval = targetDoc ? evaluateStatusAt(targetDoc, { asOf, _visited: nextVisited }) : null;
    const targetTinhTrang = targetEval ? targetEval.tinhTrang : null;
    const tuNgay = e.tu_ngay || targetDoc?.hieuLucTu || null;
    const suspended = targetTinhTrang === 'TAM_NGUNG_HIEU_LUC';
    const upcoming = Boolean((e.tu_ngay && asOf < e.tu_ngay) || targetTinhTrang === 'CHUA_CO_HIEU_LUC');
    return {
      code: targetDoc?.soHieu || e.tu,
      ten: targetDoc?.ten || null,
      quanHe: e.quan_he || 'thay_the',
      phamVi: e.pham_vi || null,
      partial: laCanhMotPhan(e),
      tuNgay,
      tinhTrang: targetTinhTrang,
      suspended,
      upcoming,
    };
  });

  const fullReplacements = replacements.filter((r) => !r.partial);
  const activeFullReps = fullReplacements.filter((r) => !r.suspended && !r.upcoming);
  const pendingFullReps = fullReplacements.filter((r) => r.suspended || r.upcoming);
  const allFullPendingOrSuspended = fullReplacements.length > 0 && activeFullReps.length === 0;
  const beforeHetHieuLuc = Boolean(hetHieuLucTu && asOf < hetHieuLucTu);

  let tinhTrang = tinhTrangGoc;
  let protectedPredecessor = false;
  let protectionRelation = null;

  if (tinhTrangGoc === 'TAM_NGUNG_HIEU_LUC') {
    tinhTrang = 'TAM_NGUNG_HIEU_LUC';
  } else if (tinhTrangGoc === 'CHUA_CO_HIEU_LUC') {
    if (hieuLucTu && asOf >= hieuLucTu) {
      if (allFullPendingOrSuspended) {
        tinhTrang = 'CON_HIEU_LUC';
        protectedPredecessor = true;
        protectionRelation = pendingFullReps.some((r) => r.suspended) ? 'REPLACEMENT_SUSPENDED' : 'UPCOMING';
      } else if ((hetHieuLucTu && asOf >= hetHieuLucTu) || (!beforeHetHieuLuc && activeFullReps.length > 0)) {
        tinhTrang = 'HET_HIEU_LUC';
      } else {
        tinhTrang = 'CON_HIEU_LUC';
      }
    } else {
      tinhTrang = 'CHUA_CO_HIEU_LUC';
    }
  } else if (tinhTrangGoc === 'HET_HIEU_LUC') {
    if (beforeHetHieuLuc || allFullPendingOrSuspended) {
      tinhTrang = 'CON_HIEU_LUC';
      protectedPredecessor = true;
      protectionRelation = pendingFullReps.some((r) => r.suspended) ? 'REPLACEMENT_SUSPENDED' : 'UPCOMING';
    } else {
      tinhTrang = 'HET_HIEU_LUC';
    }
  } else if (tinhTrangGoc === 'CON_HIEU_LUC') {
    if (allFullPendingOrSuspended) {
      tinhTrang = 'CON_HIEU_LUC';
      protectedPredecessor = true;
      protectionRelation = pendingFullReps.some((r) => r.suspended) ? 'REPLACEMENT_SUSPENDED' : 'UPCOMING';
    } else if ((hetHieuLucTu && asOf >= hetHieuLucTu) || (!beforeHetHieuLuc && activeFullReps.length > 0)) {
      tinhTrang = 'HET_HIEU_LUC';
    } else {
      tinhTrang = 'CON_HIEU_LUC';
    }
  } else if (tinhTrangGoc === 'HET_HIEU_LUC_MOT_PHAN') {
    if (allFullPendingOrSuspended) {
      protectedPredecessor = true;
      protectionRelation = pendingFullReps.some((r) => r.suspended) ? 'REPLACEMENT_SUSPENDED' : 'UPCOMING';
    }
    tinhTrang = 'HET_HIEU_LUC_MOT_PHAN';
  }

  let effectiveReplacementFrom = hetHieuLucTu || null;
  if (protectedPredecessor) {
    const upcomingDates = pendingFullReps.filter((r) => r.upcoming).map((r) => r.tuNgay).filter(Boolean).sort();
    effectiveReplacementFrom = upcomingDates[0] || hetHieuLucTu || null;
  } else if (activeFullReps.length > 0) {
    const activeDates = activeFullReps.map((r) => r.tuNgay).filter(Boolean).sort();
    effectiveReplacementFrom = hetHieuLucTu || activeDates[0] || null;
  }

  return {
    soHieu: d.soHieu || null,
    asOf,
    tinhTrangGoc,
    tinhTrang,
    hieuLucTu,
    hetHieuLucTu,
    active: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(tinhTrang),
    protectedPredecessor,
    protectionRelation,
    effectiveReplacementFrom,
    replacements,
  };
}

/**
 * registryReview(csText, { asOf }) → null | {
 *   citations: [{ cited, found, ...tomTat }],
 *   counts: { total, found, notFound, expired, unverified },
 *   registryVersion, syncedAt
 * }
 */
function registryReview(csText, { asOf } = {}) {
  const { meta, theoKhoa } = load();
  if (!meta) return null;
  const cites = trichSoHieu(csText);
  if (!cites.length) return null;
  const ngay = asOf || todayVN();
  const citations = cites.map(({ khoa: k, raw }) => {
    const d = theoKhoa.get(k);
    if (!d) return { cited: raw, found: false };
    const dg = evaluateStatusAt(d, { asOf: ngay });
    const base = tomTat(d);
    return {
      cited: raw,
      found: true,
      ...base,
      tinhTrang: dg ? dg.tinhTrang : base.tinhTrang,
      ...(dg && dg.tinhTrang !== base.tinhTrang ? { tinhTrangGoc: base.tinhTrang } : {}),
    };
  });
  const found = citations.filter((c) => c.found);
  return {
    citations,
    counts: {
      total: citations.length,
      found: found.length,
      notFound: citations.length - found.length,
      expired: found.filter((c) => c.tinhTrang === 'HET_HIEU_LUC').length,
      unverified: found.filter((c) => !c.hieuLucDaDoiChieu).length,
    },
    ...(asOf ? { asOf: ngay } : {}),
    registryVersion: meta.registryVersion,
    syncedAt: meta.syncedAt,
  };
}

function lookup(soHieu, { asOf } = {}) {
  // Số hiệu có thể kèm hậu tố phụ lục / năm ("1182/QĐ-BCT-PL2-2021") — rút số hiệu khi khoá trực tiếp không khớp.
  const { theoKhoa } = load();
  let d = theoKhoa.get(khoa(soHieu));
  if (!d) {
    const raw = trichSoHieu(soHieu)[0]?.raw;
    if (raw) d = theoKhoa.get(khoa(raw));
  }
  if (!d) return null;
  const ngay = asOf || todayVN();
  const base = tomTat(d);
  const dg = evaluateStatusAt(d, { asOf: ngay });
  return {
    ...base,
    tinhTrang: dg ? dg.tinhTrang : base.tinhTrang,
    ...(dg && dg.tinhTrang !== base.tinhTrang ? { tinhTrangGoc: base.tinhTrang } : {}),
    ...(asOf ? { asOf: ngay } : {}),
  };
}

// 25 viết tắt thường gặp khi khách tìm theo tên (vd "thuế GTGT", "ATTP") ↔ dạng đầy đủ trên sổ
// (đồng bộ với oz-wiki-plhq). Không mở rộng thì TB-TCHQ ghi đúng chữ viết tắt
// chiếm hết top-N hoặc văn bản nguồn chính bị trượt hoàn toàn.
const VIET_TAT_TEN = {
  gtgt: 'gia tri gia tang',
  ktcn: 'kiem tra chuyen nganh',
  attp: 'an toan thuc pham',
  cbpg: 'chong ban pha gia',
  pvtm: 'phong ve thuong mai',
  co: 'xuat xu hang hoa',
  xnk: 'xuat nhap khau',
  hq: 'hai quan',
  ttdb: 'tieu thu dac biet',
  bvmt: 'bao ve moi truong',
  tntx: 'tam nhap tai xuat',
  dncx: 'doanh nghiep che xuat',
  qlrr: 'quan ly rui ro',
  kstq: 'kiem tra sau thong quan',
  gcn: 'giay chung nhan',
  qcvn: 'quy chuan ky thuat quoc gia',
  tcvn: 'tieu chuan quoc gia',
  vbhn: 'van ban hop nhat',
  vphc: 'vi pham hanh chinh',
  mfn: 'thue suat uu dai',
  acfta: 'asean trung quoc',
  evfta: 'viet nam lien minh chau au',
  rcep: 'doi tac kinh te toan dien khu vuc',
  kd: 'kiem dich',
  ktcl: 'kiem tra chat luong',
};

// Cùng độ khớp: văn bản còn áp dụng (CON_HIEU_LUC và HET_HIEU_LUC_MOT_PHAN) đứng cùng nhóm đầu,
// sau đó ưu tiên văn bản quy phạm chuyên biệt / luật gốc trước văn bản tổng hợp đa sắc thuế và thông báo TB-TCHQ.
const NHOM_HIEU_LUC = {
  CON_HIEU_LUC: 3,
  HET_HIEU_LUC_MOT_PHAN: 3,
  CHUA_CO_HIEU_LUC: 1,
  TAM_NGUNG_HIEU_LUC: 0,
  CHUA_XAC_MINH: 0,
  HET_HIEU_LUC: -1,
};

const UU_TIEN_LOAI = {
  LUAT: 100,
  NGHI_QUYET: 90,
  NGHI_DINH: 80,
  THONG_TU: 70,
  THONG_TU_LIEN_TICH: 68,
  VAN_BAN_HOP_NHAT: 65,
  QUYET_DINH: 50,
  DIEU_UOC: 45,
  TIEU_CHUAN: 40,
  CONG_VAN: 20,
  THONG_BAO: 10,
};

function foldTimTen(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function tapSacThue(chuoiFold) {
  const kq = new Set();
  const ds = [
    ['gtgt', /\bthue\s+(?:gia tri gia tang|gtgt)\b/],
    ['ttdb', /\bthue\s+(?:tieu thu dac biet|ttdb)\b/],
    ['bvmt', /\bthue\s+(?:bao ve moi truong|bvmt)\b/],
    ['xnk', /\bthue\s+(?:xuat khau|nhap khau|xnk)\b/],
    ['tndn', /\bthue\s+(?:thu nhap doanh nghiep|tndn)\b/],
    ['tncn', /\bthue\s+(?:thu nhap ca nhan|tncn)\b/],
  ];
  for (const [nhan, re] of ds) if (re.test(chuoiFold)) kq.add(nhan);
  return kq;
}

function laVanBanDaChuDe(tenCoDauPhay, soSacThueTruyVan) {
  if (/(?:,\s*|\s+va\s+)luat\s+[a-z]/.test(tenCoDauPhay)) return true;
  return tapSacThue(tenCoDauPhay).size > Math.max(1, soSacThueTruyVan);
}

function hayCoTokenTen(hay, token) {
  if (hay.includes(token)) return true;
  const moRong = VIET_TAT_TEN[token];
  return Boolean(moRong && hay.includes(moRong));
}

function searchByTen(query, limit = 10, { asOf } = {}) {
  const q = foldTimTen(query).trim();
  if (q.length < 3) return [];
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (!tokens.length) return [];
  const qTruyVan = tokens.join(' ');
  const qMoRong = tokens.map((t) => VIET_TAT_TEN[t] || t).join(' ');
  const soSacThueQ = tapSacThue(qMoRong).size;
  const ngay = asOf || todayVN();
  const results = [];
  for (const d of load().documents || []) {
    // Chuẩn hoá dấu câu thành khoảng trắng để cụm nhiều từ (vd "tạm nhập, tái xuất") khớp được moRong.
    const tenFold = foldTimTen(d.ten);
    const tenCoDauPhay = tenFold.replace(/[^a-z0-9,]+/g, ' ').trim();
    const tenSach = tenFold.replace(/[^a-z0-9]+/g, ' ').trim();
    const hay = `${tenSach} ${foldTimTen(d.soHieu).replace(/[^a-z0-9]+/g, ' ').trim()}`.trim();
    const matched = tokens.filter((t) => hayCoTokenTen(hay, t)).length;
    if (matched >= Math.ceil(tokens.length * 0.5)) {
      const base = tomTat(d);
      const dg = evaluateStatusAt(d, { asOf: ngay });
      const tinhTrangHieuLuc = dg ? dg.tinhTrang : base.tinhTrang;
      const uuTienLoai = UU_TIEN_LOAI[d.loai] || 0;
      const laLuatGoc = (
        tenSach === qTruyVan
        || tenSach === qMoRong
        || tenSach === `luat ${qTruyVan}`
        || tenSach === `luat ${qMoRong}`
        || tenSach === `bo luat ${qTruyVan}`
        || tenSach === `bo luat ${qMoRong}`
      ) ? 1 : 0;
      results.push({
        ...base,
        tinhTrang: tinhTrangHieuLuc,
        ...(dg && tinhTrangHieuLuc !== base.tinhTrang ? { tinhTrangGoc: base.tinhTrang } : {}),
        ...(asOf ? { asOf: ngay } : {}),
        doKhop: Math.round((matched / tokens.length) * 100),
        _nhomHieuLuc: NHOM_HIEU_LUC[tinhTrangHieuLuc] ?? 0,
        _nhomQuyPham: uuTienLoai >= 40 ? 1 : 0,
        _laLuatGoc: laLuatGoc,
        _chuyenBiet: laVanBanDaChuDe(tenCoDauPhay, soSacThueQ) ? 0 : 1,
        _uuTienLoai: uuTienLoai,
        _conNguyen: tinhTrangHieuLuc === 'CON_HIEU_LUC' ? 1 : 0,
      });
    }
  }
  results.sort((a, b) => (
    b.doKhop - a.doKhop
    || b._nhomHieuLuc - a._nhomHieuLuc
    || b._nhomQuyPham - a._nhomQuyPham
    || b._laLuatGoc - a._laLuatGoc
    || b._chuyenBiet - a._chuyenBiet
    || b._uuTienLoai - a._uuTienLoai
    || b._conNguyen - a._conNguyen
  ));
  return results.slice(0, limit).map(({ _nhomHieuLuc, _nhomQuyPham, _laLuatGoc, _chuyenBiet, _uuTienLoai, _conNguyen, ...rest }) => rest);
}

// Trạng thái trong thư viện riêng (data/legal-docs.json) → các tình trạng của sổ cộng đồng được coi là khớp.
const TUONG_THICH = {
  ACTIVE: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'],
  AMENDED: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'],
  EXPIRED: ['HET_HIEU_LUC', 'TAM_NGUNG_HIEU_LUC'],
  REPLACED: ['HET_HIEU_LUC'],
};

/**
 * Tình trạng theo sổ cộng đồng của một văn bản trong thư viện riêng, kèm cờ lệch.
 * statusConflict = true khi sổ cộng đồng ĐÃ ghi tình trạng (không phải CHUA_XAC_MINH) mà khác thư viện.
 * Không tự sửa thư viện: lệch là việc cần người đối chiếu nguồn A.
 */
function docRegistry(code, libraryStatus) {
  const r = lookup(code);
  if (!r) return null;
  const ok = TUONG_THICH[libraryStatus];
  const statusConflict = Boolean(ok) && r.tinhTrang !== 'CHUA_XAC_MINH' && !ok.includes(r.tinhTrang);
  return { ...r, statusConflict };
}

/** Các văn bản thư viện riêng lệch tình trạng với sổ cộng đồng. docs: [{ code, status, titleVi }]. */
function libraryConflicts(docs) {
  const out = [];
  for (const d of docs || []) {
    const r = docRegistry(d.code, d.status);
    if (r?.statusConflict) out.push({ code: d.code, libraryStatus: d.status, registry: r });
  }
  return out;
}

function registryMeta() {
  return load().meta;
}

// ── Lớp mã HS ↔ văn bản (data/plhq-hs-index.json ← dist/hs-index.json của kho; docs/luoc-do-danh-muc-hs.md) ──
const WIKI_RAW = 'https://github.com/ozvietnam/oz-wiki-plhq/blob/main';
let _hs = null;
function loadHs() {
  if (_hs) return _hs;
  try {
    const raw = JSON.parse(fs.readFileSync(dataReadPath('plhq-hs-index.json'), 'utf8'));
    // Bảng mã chép ngày hết của văn bản mà không kèm quan hệ thay thế: lấy ngày đã quy của sổ (ngayHetHieuLuc), sổ không có văn bản đó thì tự quy.
    // Thiếu bước này, trọn ngày cuối hiệu lực các dòng cấm nhập, giấy phép của văn bản rời khỏi kết quả tra thuế trong khi sổ vẫn báo còn hiệu lực.
    const so = load().theoKhoa;
    for (const d of raw.documents || []) { const hetTheoSo = so.get(khoa(d.soHieu))?.hetHieuLucTu; if (hetTheoSo) d.hetHieuLucTu = hetTheoSo; else if (d.hetHieuLucTu) d.hetHieuLucTu = ngayHetHieuLuc(d); }
    // Chỉ mục theo tiền tố 4/6/8 số → các dòng bảng.
    const theoMa = new Map();
    // Dòng KHÔNG có mã (hs: null — văn bản dẫn chiếu / mô tả mặt hàng, vd 24/2026/TT-BYT "Sản phẩm,
    // hàng hóa là thiết bị y tế") trước đây bị bỏ → mất hẳn. CEO 08/10/2026: hàng có chính sách mà
    // chỉ dò được theo TÊN thì phải gắn cờ "NV kiểm". Gom vào chỉ mục tên theo từ khoá.
    const theoTen = { entries: [], byToken: new Map() };
    const anhXa = raw.anhXaAhtnCu?.mapping && typeof raw.anhXaAhtnCu.mapping === 'object' ? raw.anhXaAhtnCu.mapping : null;
    let taxData = null;
    if (anhXa) {
      try { taxData = loadJson(dataReadPath('tax.json')); } catch { taxData = null; }
    }
    // Văn bản ĐÃ có bảng mã HS trong chỉ mục (ít nhất một dòng có mã) — khoá chuẩn số hiệu.
    const bangMa = new Map(); // khoá → { daDoiChieu: bảng đã đối chiếu bản gốc (table.verified === true)?, dong: các dòng có mã }
    for (const d of raw.documents || []) {
      for (const r of d.rows || []) {
        if (!r.hs) {
          if (!r.moTa || !meaningful(r.moTa)) continue; // "Sản phẩm" trơn → không khớp được gì
          const e = {
            soHieu: d.soHieu, ten: d.ten, moTa: r.moTa, loaiTacDong: r.loaiTacDong, dieuKien: r.dieuKien || null,
            nhanh: r.nhom || null, phuLuc: r.phuLuc || null, danChieu: r.danChieu || null, tinhTrang: d.tinhTrang,
            hieuLucTu: d.hieuLucTu, hetHieuLucTu: d.hetHieuLucTu, active: dangApDung(d, todayVN()),
          };
          const idx = theoTen.entries.push(e) - 1;
          for (const k of keywords(r.moTa)) {
            if (!theoTen.byToken.has(k)) theoTen.byToken.set(k, []);
            theoTen.byToken.get(k).push(idx);
          }
          continue;
        }
        if (!theoMa.has(r.hs)) theoMa.set(r.hs, []);
        theoMa.get(r.hs).push({ d, r });
        // Mã bảng là mã AHTN cũ không còn trong biểu EN2022 hiện hành: nối qua anh_xa_ahtn_cu (BO_TRO).
        // Tạm bỏ qua loai === 'don_le' (20 dòng, vd 35101090 -> 35069900 gây nhầm 09/2024/TT-BYT) cho tới khi oz-wiki-plhq soát lại.
        if (anhXa && taxData && !taxData[r.hs] && anhXa[r.hs]) {
          const m = anhXa[r.hs];
          if (m.loai === 'tach_en2022_6s' && r.hs.endsWith('00') && /^\d{6}$/.test(m.hsMoi || '')) {
            if (!theoMa.has(m.hsMoi)) theoMa.set(m.hsMoi, []);
            theoMa.get(m.hsMoi).push({ d, r, anhXaCu: { tu: r.hs, moi: m.hsMoi, loai: m.loai, thamKhao: false } });
          } else if (m.loai !== 'don_le' && /^\d{8}$/.test(m.hsMoi || '')) {
            if (!theoMa.has(m.hsMoi)) theoMa.set(m.hsMoi, []);
            theoMa.get(m.hsMoi).push({ d, r, anhXaCu: { tu: r.hs, moi: m.hsMoi, loai: m.loai, thamKhao: true } });
          }
        }
        const bang = bangMa.get(khoa(d.soHieu)) || { daDoiChieu: false, dong: [] };
        bang.daDoiChieu ||= d.table?.verified === true;
        bang.dong.push(r);
        bangMa.set(khoa(d.soHieu), bang);
      }
    }
    _hs = { meta: { registryVersion: raw.registryVersion, syncedAt: raw.syncedAt, documents: (raw.documents || []).length }, theoMa, theoTen, bangMa };
  } catch {
    _hs = { meta: null, theoMa: new Map(), theoTen: { entries: [], byToken: new Map() }, bangMa: new Map() };
  }
  return _hs;
}

/**
 * coBangMa(soHieu, { daDoiChieu }) → true khi chỉ mục danh mục (plhq-hs-index) đã có bảng mã HS của văn bản này (ít nhất một
 * dòng có mã); `daDoiChieu: true` ⇒ bảng còn phải được đối chiếu bản gốc (table.verified === true). Dùng để biết "mã không
 * có trong bảng của văn bản X" là thông tin thật hay chỉ vì bảng X chưa nạp / chưa soát đủ (#2776).
 */
function coBangMa(soHieu, { daDoiChieu = false } = {}) {
  const bang = bangCua(soHieu);
  return Boolean(bang) && (!daDoiChieu || bang.daDoiChieu);
}
/** Bảng mã của văn bản: { daDoiChieu, dong: [{ hs, moTa, loaiTacDong, … }] }; sổ chưa có bảng thì undefined. */
function bangCua(soHieu) { return loadHs().bangMa.get(khoa(soHieu)); }

/**
 * nameListings() → { entries: [{ soHieu, ten, moTa, loaiTacDong, dieuKien, nhanh, active, … }], byToken: Map<từ khoá, [idx]> }
 * Dòng bảng không có mã HS — chỉ khớp được theo tên gọi (lib/policy-name-match.js). Không có mã nên
 * KHÔNG lọc được theo chương; người khớp phải tự cân nhắc.
 */
function nameListings() {
  return loadHs().theoTen;
}

/** Mọi dòng bảng trúng một mã 8 số, theo tiền tố 8, 6, 4 số. */
const dongCuaMa = (hs) => [8, 6, 4].flatMap((n) => loadHs().theoMa.get(hs.slice(0, n)) || []);

const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/** Văn bản đang áp dụng tại ngày asOf (theo sổ cộng đồng). */
function dangApDung(d, asOf) {
  if (d.hetHieuLucTu && d.hetHieuLucTu <= asOf) return false;
  if (['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(d.tinhTrang)) return !d.hieuLucTu || d.hieuLucTu <= asOf;
  if (d.tinhTrang === 'CHUA_CO_HIEU_LUC') return Boolean(d.hieuLucTu && d.hieuLucTu <= asOf);
  return false; // HET_HIEU_LUC, TAM_NGUNG_HIEU_LUC, CHUA_XAC_MINH → không khẳng định đang áp dụng
}

const RE_THU_HEP = /(?<!\p{L})(?:trừ|không|stt|số thứ tự)(?!\p{L})/iu;
const RE_BO_TRON = /^toàn\s+bộ(?=$|\s*\(|\s+(?:danh\s+mục|văn\s+bản|thông\s+tư|nghị\s+định|nghị\s+quyết|quyết\s+định|luật)(?!\p{L}))/iu;
/** Sổ ghi bỏ trọn văn bản: không nêu phạm vi, hoặc "toàn bộ", "toàn bộ Thông tư…". "toàn bộ Phụ lục I" chỉ là một phần. */
const laBoTron = (phamVi) => !phamVi || (RE_BO_TRON.test(String(phamVi).trim()) && !RE_THU_HEP.test(phamVi));

/**
 * Các phần sổ ghi đã bị bỏ, tách theo từng vế của `pham_vi`. Chữ "trừ", "không", "STT" ở bất cứ đâu trong câu, kể cả trong ngoặc, là thu hẹp phạm vi nên không dám tách:
 * coi như chưa bỏ phần nào. Sau đó ngoặc chỉ được bỏ qua khi là tên danh mục hoặc câu chuyển tiếp.
 */
function phanDaBo(phamVi) {
  const cau = String(phamVi || '').normalize('NFC').toLowerCase();
  if (RE_THU_HEP.test(cau)) return [];
  const s = cau.replace(/\s*\((?:danh mục|[^()]*chuyển tiếp)[^()]*\)/gu, '');
  return s.includes('(') ? [] : s.split(/[,;]|\svà\s/u).map((x) => x.trim().replace(/^toàn\s+bộ\s+/u, ''));
}

const LA_MA = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx'.split(' ');
/** "Phụ lục II", "PL2", "Phụ lục 02" là 2; "PL1.III" là 1 (mục III của phụ lục 1). Đuôi chữ ("Ia"), "PL1/PL2" hay "Phụ lục I phần B" thì không đọc được: NaN. */
const soPhuLuc = (s) => { const m = /^(?:phụ lục|pl)\s*(?:số\s*)?(\d+|[ivx]+)(?=[.)-]|$)/iu.exec(s); return m ? LA_MA.indexOf(m[1].toLowerCase()) + 1 || Number(m[1]) : NaN; };
/**
 * Chữ ở cột cs dẫn một phụ lục mà sổ ghi đã bị bỏ trọn, trong khi văn bản còn hiệu lực một phần: { boi, phan, daXacNhan }. Còn ngày chuyển tiếp ghi trong phạm vi thì chưa bỏ.
 * Mơ hồ thì null, dòng để nguyên: dẫn hai văn bản, phạm vi chỉ một phần phụ lục ("tại", "thuộc", "một số", "mẫu", "mục", "STT"), hai văn bản cùng ghi là đã bỏ phụ lục ấy.
 */
function phuLucDaBo(text, { asOf = todayVN() } = {}) {
  const [dan, hai] = trichSoHieu(text); if (!dan || hai) return null;
  const so = soPhuLuc(text.slice(text.indexOf(dan.raw) + dan.raw.length).replace(/^[\s–-]+/u, ''));
  const bo = (evaluateStatusAt(dan.khoa, { asOf })?.replacements || []).flatMap((r) => {
    const cau = phanDaBo(r.phamVi); const phan = cau.find((p) => !/[.-]/u.test(p) && soPhuLuc(p) === so); // phạm vi ghi "Phụ lục III.1" là bỏ một phần, không phải cả Phụ lục III
    if (!phan || r.upcoming || r.tinhTrang !== 'CON_HIEU_LUC' || cau.some((p) => /(?:tại|thuộc|một số|mẫu|mục)\s/u.test(p))) return [];
    const [, ngay, thang, nam] = /chuyển tiếp đến (?:hết )?(?:ngày )?(\d\d)[-/](\d\d)[-/](\d{4})/u.exec(r.phamVi) || [];
    return /chuyển tiếp/u.test(r.phamVi) && !(asOf > `${nam}-${thang}-${ngay}`) ? [] : [{ boi: [r.code], phan: `Phụ lục ${phan.split(' ').pop().toUpperCase()}`, daXacNhan: true }];
  });
  return bo.length === 1 ? bo[0] : null;
}

/**
 * Văn bản đã hết hiệu lực mà sổ chưa có BẢNG MÃ của văn bản đứng ra thay thế hay bãi bỏ (#3229): bỏ dòng ở đây là bỏ vì sổ thiếu, không phải vì hàng hết bị quản.
 * Trả { ngay } (null khi sổ không ghi ngày hết); thêm { boi, quanHe, phan } khi sổ có ghi văn bản thay, { cho: true } khi văn bản thay hiện không có hiệu lực.
 * Trả null khi chưa hết hạn hoặc đã có bảng mã thay. `phuLuc` của dòng bảng: tính cả văn bản chỉ bỏ một phần, nếu phần đó nêu trọn phụ lục này
 * ("Mục II Phụ lục I" không phải trọn "Phụ lục I"). `hs` + `loaiTacDong` của dòng bảng: bảng mới phải có chính mã đó, cùng loại, không thì trả { …, thieuMa: true }.
 */
function hetHanChuaThay(soHieuOrDoc, { phuLuc = null, asOf = todayVN(), hs = null, loaiTacDong = null } = {}) {
  const dg = evaluateStatusAt(soHieuOrDoc, { asOf });
  if (!dg || ['TAM_NGUNG_HIEU_LUC', 'CHUA_XAC_MINH'].includes(dg.tinhTrangGoc)) return null;
  if (dg.hetHieuLucTu ? dg.hetHieuLucTu > asOf : dg.tinhTrangGoc !== 'HET_HIEU_LUC') return null;
  const ten = String(phuLuc || '').normalize('NFC').trim().toLowerCase();
  const thay = dg.replacements.filter((r) => laBoTron(r.phamVi) || (ten && phanDaBo(r.phamVi).includes(ten)));
  const dangSong = thay.filter((r) => !r.upcoming && !r.suspended);
  const coBang = dangSong.filter((r) => coBangMa(r.code));
  if (coBang.some((r) => !hs || dongCuaMa(hs).some(({ d, r: o }) => khoa(d.soHieu) === khoa(r.code) && o.loaiTacDong === loaiTacDong))) return null;
  const r = coBang[0] || dangSong[0] || thay[0];
  return { ngay: dg.hetHieuLucTu, ...(r ? { boi: r.code, quanHe: r.quanHe, phan: laBoTron(r.phamVi) ? null : String(phuLuc).trim(), ...(coBang.length ? { thieuMa: true } : dangSong.length ? {} : { cho: true }) } : {}) };
}

/**
 * hsListings(hs8, { asOf }) → [{ soHieu, ten, tinhTrang, active, hetHanChuaThay?, match:{level, code}, moTa, moTaMau[], tenHang[], soDong, phuLuc, nhom, loaiTacDong,
 *   mucRuiRo, dieuKien, trang, effectiveFrom, effectiveTo, hieuLucDaDoiChieu, table:{source, verified}, url }]
 * Khớp theo tiền tố: dòng 8 số khớp đúng mã; dòng 4/6 số khớp mọi mã bên dưới (phải đọc dieuKien).
 * Văn bản chưa xác minh / hết hiệu lực vẫn trả về nhưng active=false — để thấy lịch sử, không để kết luận. Riêng dòng có `hetHanChuaThay` (sổ
 * chưa có bảng mã của văn bản thay) thì lib/policy-levels.js còn giữ nghĩa vụ và dặn kiểm lại.
 */
function hsListings(hs, { asOf = todayVN() } = {}) {
  const code = String(hs || '').replace(/\D/g, '');
  if (code.length !== 8) return [];
  const { theoMa } = loadHs();
  const out = [];
  const nativeExact = new Set(
    (theoMa.get(code) || [])
      .filter((x) => !x.anhXaCu)
      .map((x) => `${khoa(x.d.soHieu)}|${x.r.loaiTacDong}`),
  );
  // Một phụ lục có thể liệt kê hàng trăm mặt hàng cùng một mã (vd 09/2024/TT-BYT: 808 loại thuốc
  // đều 3004.90.99) → gộp các dòng giống nhau về nghĩa vụ thành MỘT mục, đếm soDong, giữ ≤ 3 mô tả mẫu.
  const groups = new Map();
  for (const len of [8, 6, 4]) {
    for (const { d, r, anhXaCu } of theoMa.get(code.slice(0, len)) || []) {
      if (anhXaCu && nativeExact.has(`${khoa(d.soHieu)}|${r.loaiTacDong}`)) continue;
      const mappedLen = anhXaCu ? 8 : len;
      const mappedCode = anhXaCu ? (anhXaCu.thamKhao ? anhXaCu.moi : code) : r.hs;
      const key = [d.soHieu, mappedLen, mappedCode, r.phuLuc, r.loaiTacDong, r.mucRuiRo, r.dieuKien].join('\u0001');
      const g = groups.get(key);
      if (g) {
        g.soDong += 1;
        if (r.moTa && !g.tenHang.includes(r.moTa)) g.tenHang.push(r.moTa);
        g.moTaMau = g.tenHang.slice(0, 3);
        continue;
      }
      const active = dangApDung(d, asOf);
      const han = active ? null : hetHanChuaThay(load().theoKhoa.get(khoa(d.soHieu)) || d, { phuLuc: r.phuLuc, asOf, hs: code, loaiTacDong: r.loaiTacDong });
      const item = {
        soHieu: d.soHieu,
        ten: d.ten,
        coQuan: d.coQuan || null,
        tinhTrang: d.tinhTrang,
        active,
        ...(han ? { hetHanChuaThay: han } : {}),
        ...(anhXaCu ? { anhXaTuMaCu: anhXaCu.tu, ...(anhXaCu.thamKhao ? { anhXaThamKhao: true } : {}) } : {}),
        match: {
          level: `HS${mappedLen}`,
          code: mappedCode,
          ...(anhXaCu ? { viaLegacyHs: anhXaCu.tu, anhXaLoai: anhXaCu.loai } : {}),
        },
        moTa: r.moTa,
        moTaMau: r.moTa ? [r.moTa] : [],
        tenHang: r.moTa ? [r.moTa] : [], // mọi chữ hàng khác nhau của mục, để câu ra kể đủ hoặc đếm đúng
        soDong: 1,
        phuLuc: r.phuLuc,
        nhom: r.nhom,
        loaiTacDong: r.loaiTacDong,
        mucRuiRo: r.mucRuiRo,
        // 17/2023/TT-BNNPTNT: vế "tự Thông tư không đặt thêm giấy phép mới" đứng trước nghĩa vụ CITES, đọc riêng thì hiểu ngược; đưa ra phần nghĩa vụ.
        dieuKien: r.dieuKien && r.dieuKien.replace(/tự Thông tư không đặt thêm giấy phép mới\s*—\s*/u, ''),
        trang: r.trang,
        effectiveFrom: d.hieuLucTu,
        effectiveTo: d.hetHieuLucTu,
        hieuLucDaDoiChieu: d.hieuLucDaDoiChieu,
        table: { source: d.table?.source || null, verified: d.table?.verified === true },
        url: d.table?.file ? `${WIKI_RAW}/${d.table.file}` : null,
      };
      groups.set(key, item);
      out.push(item);
    }
  }
  return out;
}

function hsIndexMeta() {
  return loadHs().meta;
}

/** Toàn bộ văn bản của bản chụp (cho /api/dataset?resource=hieu_luc_sap_doi). */
function allDocuments() { return load().documents.slice(); }

const danhGiaHieuLuc = evaluateStatusAt;
const tinhTrangTaiNgay = (soHieuOrDoc, opts) => evaluateStatusAt(soHieuOrDoc, opts)?.tinhTrang || null;

module.exports = {
  allDocuments,
  VIET_TAT_TEN,
  evaluateStatusAt,
  danhGiaHieuLuc,
  tinhTrangTaiNgay,
  searchByTen, registryReview, lookup, registryMeta, trichSoHieu, khoa, docRegistry, libraryConflicts, hetHanChuaThay, hsListings, nameListings, hsIndexMeta, coBangMa, bangCua, phuLucDaBo };
