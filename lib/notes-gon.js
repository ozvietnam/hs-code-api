// lib/notes-gon.js — Dựng bản gọn ?gon=1 cho /api/notes từ lát sổ tay theo mã & nút luật gốc (không cắt giữa câu).
'use strict';

const { loadSoTay } = require('./so-tay-gates');
const { layChuong, layPhan, danhSachBaoGomNhom } = require('./chu-giai-goc');
const { boMucCaNhom } = require('./mon-bi-tru');

const GON_SIZE_CAP = 5800;
const MUC_HOP_LE = Object.freeze([
  'loaiTru',
  'phamVi',
  'dieuKienVao',
  'baoGom',
  'tieuChi6',
  'dong8',
  'chuGiaiChuongPhan',
]);
const MUC_SET = new Set(MUC_HOP_LE);
const RE_CHUONG_PHAN_NGUON = /^(ch\d+\.chuong|phan[^.]+\.phan)$/i;
const RE_LOAI_TRU_CHUONG_PHAN = /không bao gồm|loại trừ|trừ các|không áp dụng/i;

/** Chuẩn hóa tham số ?muc=... thành mảng tên mục hợp lệ hoặc báo lỗi nếu có mục lạ. */
function phanGiaiMucGon(rawMuc) {
  if (rawMuc == null || String(rawMuc).trim() === '') return null;
  const ds = String(rawMuc)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (ds.length === 0) return null;
  const khongHopLe = ds.filter((m) => !MUC_SET.has(m));
  if (khongHopLe.length > 0) {
    return { hopLe: false, khongHopLe };
  }
  return { hopLe: true, ds: [...new Set(ds)] };
}

/** Rút gọn danh sách nguồn thành chuỗi ngắn không cắt giữa mã nguồn. */
function tomTatNguon(nguons, fallback) {
  const uniq = [...new Set((nguons || []).filter(Boolean).map((s) => String(s).trim()))];
  if (uniq.length === 0) return fallback;
  if (uniq.length <= 3) return uniq.join(', ');
  return `${uniq.slice(0, 2).join(', ')} (+${uniq.length - 2})`;
}

function mapSoTayLoaiTru(st) {
  return (st?.loaiTru || []).map((x) => ({
    ...(x?.dieuKien ? { dieuKien: x.dieuKien } : {}),
    ...(x?.sangNhom ? { sangNhom: x.sangNhom } : {}),
    ...(x?.nguon ? { nguon: x.nguon } : {}),
    ...(x?.trich ? { trich: x.trich } : {}),
  }));
}

function mapSoTayPhamVi(st) {
  const pv = st?.phamVi;
  if (!pv || typeof pv !== 'object') return null;
  const out = {
    ...(pv.text ? { text: pv.text } : {}),
    ...(pv.nguon ? { nguon: pv.nguon } : {}),
    ...(pv.trich ? { trich: pv.trich } : {}),
  };
  return Object.keys(out).length ? out : null;
}

function mapSoTayDieuKienVao(st) {
  return (st?.dieuKienVao || []).map((x) => ({
    ...(x?.fact ? { fact: x.fact } : {}),
    ...(x?.op ? { op: x.op } : {}),
    ...(x?.value !== undefined ? { value: x.value } : {}),
    ...(x?.donVi ? { donVi: x.donVi } : {}),
    ...(Array.isArray(x?.ngoaiTru) && x.ngoaiTru.length ? { ngoaiTru: [...x.ngoaiTru] } : {}),
    ...(x?.nguon ? { nguon: x.nguon } : {}),
    ...(x?.trich ? { trich: x.trich } : {}),
  }));
}

function mapSoTayBaoGom(h4) {
  return danhSachBaoGomNhom(h4).map((x) => ({
    ...(x?.so ? { so: x.so } : {}),
    ...(x?.dan ? { dan: x.dan } : {}),
    ...(x?.nguon ? { nguon: x.nguon } : {}),
    ...(x?.trich ? { trich: x.trich } : {}),
  }));
}

function mapSoTayTieuChi6(st, h6) {
  // câu loại trừ của cả nhóm đã có ở loaiTru, không lặp lại theo từng phân nhóm
  const raw = boMucCaNhom(st?.tieuChi6).map((x) => ({
    hs6: x.hs6,
    ...(x.dieuKien ? { dieuKien: x.dieuKien } : {}),
    ...(x.phanConLai ? { phanConLai: true } : {}),
    ...(x.nguon ? { nguon: x.nguon } : {}),
    ...(x.trich ? { trich: x.trich } : {}),
  }));
  if (!h6) return raw;
  return [...raw.filter((x) => x.hs6 === h6), ...raw.filter((x) => x.hs6 !== h6)];
}

function mapSoTayDong8(st, maMucTieu, h6) {
  const tatCa = Array.isArray(st?.dong8) ? st.dong8 : [];
  const locH6 = h6 ? tatCa.filter((x) => String(x?.hs || '').startsWith(h6)) : [];
  const danhSach = h6 && locH6.length > 0 ? locH6 : tatCa;
  const raw = danhSach.map((x) => ({
    hs: x.hs,
    ...(x.dieuKien ? { dieuKien: x.dieuKien } : {}),
    ...(x.loaiKhac ? { loaiKhac: true } : {}),
    ...(x.phanConLai ? { phanConLai: true } : {}),
    ...(x.nguon ? { nguon: x.nguon } : {}),
    ...(x.trich ? { trich: x.trich } : {}),
  }));
  if (maMucTieu && String(maMucTieu).length === 8) {
    return [...raw.filter((x) => x.hs === maMucTieu), ...raw.filter((x) => x.hs !== maMucTieu)];
  }
  return raw;
}

/**
 * Rút các câu chú giải Chương/Phần mà sổ tay trích dẫn (`chNN.chuong` / `phanNN.phan`),
 * tránh lặp lại các câu đã nằm nguyên văn trong các mục ưu tiên đang giữ.
 */
function locCauChuGiaiChuongPhan(st, tapTrichDaCo) {
  const seen = new Set();
  const out = [];
  const nguonLists = [
    st?.phamVi ? [st.phamVi] : [],
    st?.dieuKienVao || [],
    st?.loaiTru || [],
    st?.phanBiet || [],
    st?.tieuChi6 || [],
    st?.dong8 || [],
  ];
  for (const arr of nguonLists) {
    for (const x of arr) {
      if (!x || typeof x.nguon !== 'string' || !RE_CHUONG_PHAN_NGUON.test(x.nguon) || !x.trich) continue;
      if (tapTrichDaCo && tapTrichDaCo.has(x.trich)) continue;
      const khoa = `${x.nguon}::${x.trich}`;
      if (seen.has(khoa)) continue;
      seen.add(khoa);
      out.push({ nguon: x.nguon, trich: x.trich });
    }
  }
  return out;
}

function thuThapTrich(muc) {
  const s = new Set();
  for (const item of muc.loaiTru || []) if (item.trich) s.add(item.trich);
  if (muc.phamVi?.trich) s.add(muc.phamVi.trich);
  for (const item of muc.dieuKienVao || []) if (item.trich) s.add(item.trich);
  for (const item of muc.tieuChi6 || []) if (item.trich) s.add(item.trich);
  for (const item of muc.dong8 || []) if (item.trich) s.add(item.trich);
  return s;
}

function ganCoverageGon(coverageGoc, boMuc, fullUrl) {
  if (!coverageGoc || typeof coverageGoc !== 'object') return undefined;
  if (!Array.isArray(boMuc) || boMuc.length === 0) return coverageGoc;
  const dsLoai = boMuc.map((m) => m.loai).join(', ');
  return {
    ...coverageGoc,
    complete: false,
    gaps: [
      ...(Array.isArray(coverageGoc.gaps) ? coverageGoc.gaps : []),
      {
        id: 'so-tay-section-omitted',
        tang: 'SO_TAY',
        description: `Bản gọn bỏ nguyên mục (${dsLoai}) để giữ trọn câu — gọi ?muc=<ten> hoặc toàn văn: ${fullUrl}.`,
      },
    ],
  };
}

/**
 * Dựng phản hồi ?gon=1 dạng lát sổ tay của mã/nhóm theo thứ tự ưu tiên giữ lại 1 → 6:
 *   1. loaiTru (không bao giờ bỏ, giữ nguyên văn trọn câu)
 *   2. phamVi + dieuKienVao
 *   3. tieuChi6 (ưu tiên hs6 của mã, giữ cả phân nhóm anh em)
 *   4. dong8 (chính dòng và dòng anh em cùng phân nhóm)
 *   5. chuGiaiChuongPhan (chỉ các câu Chương/Phần mà sổ tay trích)
 *   6. baoGom (danh sách mục "Nhóm này bao gồm / gồm..." nguyên văn từ nhom.jsonl, mục minh hoạ)
 * Nếu vượt trần `sizeCap`, bỏ nguyên mục theo `thuTuBo` (chuGiaiChuongPhan → dong8 → ...) và ghi vào `boMuc`.
 * `baoGom` là mục minh hoạ: chỉ chèn khi còn chỗ sau khi các mục khác đã giữ đủ như trước; không vừa thì để một
 * dòng chỉ đường `{ loai: 'baoGom', cachLay }` ở cuối `boMuc` (dòng này không tính vào trần, không đổi `coverage`).
 */
function taoLatSoTayGon({
  maMucTieu,
  st,
  capDoKhoa = null,
  mucLoc = null,
  fullUrl,
  urlMucBase,
  coverageGoc = null,
  sizeCap = GON_SIZE_CAP,
  layBaoGom = mapSoTayBaoGom,
} = {}) {
  const h4 = String(maMucTieu || st?.nhom || '').slice(0, 4);
  const h6 = String(maMucTieu || '').length >= 6 ? String(maMucTieu).slice(0, 6) : null;

  const duLieu = {
    loaiTru: mapSoTayLoaiTru(st),
    phamVi: mapSoTayPhamVi(st),
    dieuKienVao: mapSoTayDieuKienVao(st),
    baoGom: layBaoGom(h4),
    tieuChi6: mapSoTayTieuChi6(st, h6),
    dong8: mapSoTayDong8(st, maMucTieu, h6),
  };

  if (Array.isArray(mucLoc) && mucLoc.length > 0) {
    const chon = new Set(mucLoc);
    duLieu.chuGiaiChuongPhan = chon.has('chuGiaiChuongPhan') ? locCauChuGiaiChuongPhan(st, null) : [];
    const out = {
      found: true,
      hsCode: maMucTieu,
      nhom: h4,
      gon: true,
      muc: mucLoc,
      ...(chon.has('loaiTru') ? { loaiTru: duLieu.loaiTru } : {}),
      ...(chon.has('phamVi') ? { phamVi: duLieu.phamVi } : {}),
      ...(chon.has('dieuKienVao') ? { dieuKienVao: duLieu.dieuKienVao } : {}),
      ...(chon.has('baoGom') ? { baoGom: duLieu.baoGom } : {}),
      ...(chon.has('tieuChi6') ? { tieuChi6: duLieu.tieuChi6 } : {}),
      ...(chon.has('dong8') ? { dong8: duLieu.dong8 } : {}),
      ...(chon.has('chuGiaiChuongPhan') ? { chuGiaiChuongPhan: duLieu.chuGiaiChuongPhan } : {}),
      dayDu: fullUrl,
      source: `Sổ tay chú giải HS 2022, nhóm ${h4.slice(0, 2)}.${h4.slice(2)}`,
    };
    return out;
  }

  const coData = (k) => (k === 'phamVi' ? Boolean(duLieu.phamVi) : Array.isArray(duLieu[k]) && duLieu[k].length > 0);
  const layNguon = (k) => {
    if (k === 'phamVi') return [duLieu.phamVi?.nguon];
    if (k === 'chuGiaiChuongPhan') return (duLieu.chuGiaiChuongPhan || []).map((x) => x.nguon);
    return (duLieu[k] || []).map((x) => x.nguon);
  };

  // Mức lọc theo capDo (nếu có): nhom chỉ giữ tầng nhóm; phan_nhom bỏ phamVi/dieuKienVao/baoGom/chuGiaiChuongPhan nhưng vẫn giữ loaiTru.
  let choPhep = new Set(['loaiTru', 'phamVi', 'dieuKienVao', 'baoGom', 'tieuChi6', 'dong8', 'chuGiaiChuongPhan']);
  if (capDoKhoa === 'nhom') {
    choPhep = new Set(['loaiTru', 'phamVi', 'dieuKienVao', 'baoGom']);
  } else if (capDoKhoa === 'phan_nhom') {
    choPhep = new Set(['loaiTru', 'tieuChi6', 'dong8']);
  } else if (capDoKhoa === 'nhom_va_phan_nhom' || capDoKhoa === 'nhom_phannhom') {
    choPhep = new Set(['loaiTru', 'phamVi', 'dieuKienVao', 'baoGom', 'tieuChi6', 'dong8']);
  }

  // baoGom là mục minh hoạ (#3355): không bao giờ chiếm chỗ của mục khác. Dựng đúng bản gọn như trước (không baoGom),
  // rồi mới thử chèn baoGom vào; không vừa trần thì chỉ thêm một dòng chỉ đường ngắn {loai, cachLay} (không tính vào trần).
  const coBaoGom = choPhep.has('baoGom');
  choPhep.delete('baoGom');
  const tapGiu = new Set([...choPhep]);
  const thuTuBo = ['chuGiaiChuongPhan', 'dong8', 'tieuChi6', 'dieuKienVao', 'phamVi'].filter((k) => choPhep.has(k));

  const locBaoGom = (tap) => {
    const trichTrungCoBan = new Set([
      ...(tap.has('phamVi') && duLieu.phamVi?.trich ? [duLieu.phamVi.trich] : []),
      ...(tap.has('dieuKienVao') ? duLieu.dieuKienVao.map((x) => x.trich).filter(Boolean) : []),
    ]);
    return duLieu.baoGom.filter((x) => x.trich && !trichTrungCoBan.has(x.trich));
  };

  const dungPayload = (tap, cheDoBaoGom = null) => {
    const baoGomLoc = cheDoBaoGom ? locBaoGom(tap) : [];
    const trichDaCo = thuThapTrich({
      loaiTru: duLieu.loaiTru,
      phamVi: tap.has('phamVi') ? duLieu.phamVi : null,
      dieuKienVao: tap.has('dieuKienVao') ? duLieu.dieuKienVao : [],
      tieuChi6: tap.has('tieuChi6') ? duLieu.tieuChi6 : [],
      dong8: tap.has('dong8') ? duLieu.dong8 : [],
    });
    duLieu.chuGiaiChuongPhan = locCauChuGiaiChuongPhan(st, trichDaCo);

    const boMuc = [];
    for (const k of ['phamVi', 'dieuKienVao', 'tieuChi6', 'dong8', 'chuGiaiChuongPhan']) {
      if (choPhep.has(k) && coData(k) && !tap.has(k)) {
        boMuc.push({
          loai: k,
          nguon: tomTatNguon(layNguon(k), `nhom${h4}.nhom`),
          cachLay: `${urlMucBase}&gon=1&muc=${k}`,
        });
      }
    }

    // coverage chỉ phản ánh các mục luật; dòng chỉ đường baoGom nằm riêng ở cuối boMuc.
    const cov = ganCoverageGon(coverageGoc, boMuc, fullUrl);
    const chiDuongBaoGom = cheDoBaoGom === 'chiDuong' && baoGomLoc.length > 0;
    if (chiDuongBaoGom) boMuc.push({ loai: 'baoGom', cachLay: `${urlMucBase}&gon=1&muc=baoGom` });
    return {
      found: true,
      hsCode: maMucTieu,
      ...(capDoKhoa ? { capDo: capDoKhoa } : {}),
      nhom: h4,
      gon: true,
      loaiTru: duLieu.loaiTru,
      ...(tap.has('phamVi') && duLieu.phamVi ? { phamVi: duLieu.phamVi } : {}),
      ...(tap.has('dieuKienVao') && duLieu.dieuKienVao.length > 0 ? { dieuKienVao: duLieu.dieuKienVao } : {}),
      ...(cheDoBaoGom === 'noiTuyen' && baoGomLoc.length > 0 ? { baoGom: baoGomLoc } : {}),
      ...(tap.has('tieuChi6') && duLieu.tieuChi6.length > 0 ? { tieuChi6: duLieu.tieuChi6 } : {}),
      ...(tap.has('dong8') && duLieu.dong8.length > 0 ? { dong8: duLieu.dong8 } : {}),
      ...(tap.has('chuGiaiChuongPhan') && duLieu.chuGiaiChuongPhan.length > 0
        ? { chuGiaiChuongPhan: duLieu.chuGiaiChuongPhan }
        : {}),
      ...(boMuc.length > 0 ? { boMuc } : {}),
      ...(cov ? { coverage: cov } : {}),
      dayDu: fullUrl,
      source: `Sổ tay chú giải HS 2022, nhóm ${h4.slice(0, 2)}.${h4.slice(2)}`,
    };
  };

  let res = dungPayload(tapGiu);
  for (const muc of thuTuBo) {
    if (JSON.stringify(res).length <= sizeCap) break;
    tapGiu.delete(muc);
    res = dungPayload(tapGiu);
  }
  if (coBaoGom && locBaoGom(tapGiu).length > 0) {
    const coBg = dungPayload(tapGiu, 'noiTuyen');
    res = JSON.stringify(coBg).length <= sizeCap ? coBg : dungPayload(tapGiu, 'chiDuong');
  }
  return res;
}

/**
 * Phương án dự phòng khi nhóm chưa có sổ tay (`chuaCoSoTay: true`):
 * trả nguyên chú giải nhóm (KHÔNG cắt chữ), bỏ nguyên tầng Chương/Phần/SEN vào `boMuc` nếu vượt trần.
 */
function taoPhanHoiChuaCoSoTay({
  payloadGoc,
  maMucTieu,
  chapNum,
  headingFullUrl,
  chapterFullUrl,
  fullUrl,
  sizeCap = GON_SIZE_CAP,
} = {}) {
  const coBan = {
    ...payloadGoc,
    gon: true,
    chuaCoSoTay: true,
    nutLuat: [],
    nutLuatAn: true,
    nutLuatDayDu: fullUrl,
    dayDu: fullUrl,
    chain: Array.isArray(payloadGoc?.chain) ? payloadGoc.chain.map((e) => ({ ...e })) : [],
  };

  if (JSON.stringify(coBan).length <= sizeCap) return coBan;

  const boMuc = [];
  const chapCode = chapNum || (maMucTieu ? String(parseInt(String(maMucTieu).slice(0, 2), 10)) : '');
  const tryFit = (cur) => JSON.stringify(cur).length <= sizeCap;

  // 1. Bỏ nguyên sen trước
  if (!tryFit(coBan) && coBan.sen) {
    boMuc.push({ loai: 'sen', nguon: `sen.${maMucTieu}`, cachLay: fullUrl });
    delete coBan.sen;
  }

  // 2. Bỏ nguyên tầng SECTION trong chain
  if (!tryFit(coBan) && Array.isArray(coBan.chain)) {
    const idx = coBan.chain.findIndex((e) => e.level === 'SECTION' && e.noteVi);
    if (idx !== -1) {
      boMuc.push({ loai: 'chuGiaiPhan', nguon: `phan:${coBan.chain[idx].code}`, cachLay: fullUrl });
      coBan.chain.splice(idx, 1);
    }
  }

  // 3. Bỏ nguyên toàn văn CHAPTER (giữ nguyên HEADING / SUBHEADING / NATIONAL không cắt!)
  if (!tryFit(coBan)) {
    let coChuong = false;
    if (typeof coBan.content === 'string' && coBan.content.length > 0) {
      delete coBan.content;
      coChuong = true;
    }
    if (Array.isArray(coBan.chain)) {
      const chIdx = coBan.chain.findIndex((e) => e.level === 'CHAPTER');
      if (chIdx !== -1) {
        coBan.chain.splice(chIdx, 1);
        coChuong = true;
      }
    }
    if (coChuong) {
      boMuc.push({ loai: 'chuGiaiChuong', nguon: `chuong:${chapCode}`, cachLay: chapterFullUrl || fullUrl });
    }
  }

  if (boMuc.length > 0) {
    coBan.boMuc = boMuc;
    if (coBan.coverage) {
      coBan.coverage = ganCoverageGon(coBan.coverage, boMuc, headingFullUrl || fullUrl);
    }
  }
  return coBan;
}

/**
 * Thu gọn phản hồi chỉ hỏi Chương hoặc Phần (không có `hs`/`heading`, hoặc `capDo=chuong|phan`)
 * bằng cách giữ nguyên các nút luật hoàn chỉnh (ưu tiên điều khoản loại trừ), không cắt giữa câu.
 */
function taoChuongPhanGon({
  payloadGoc,
  chapNum,
  capDoKhoa = null,
  levelFilter = null,
  fullUrl,
  sizeCap = GON_SIZE_CAP,
  layChuongFn = layChuong,
  layPhanFn = layPhan,
} = {}) {
  const coBan = {
    ...payloadGoc,
    gon: true,
    nutLuat: [],
    nutLuatAn: true,
    nutLuatDayDu: fullUrl,
    dayDu: fullUrl,
    ...(Array.isArray(payloadGoc?.chain) ? { chain: payloadGoc.chain.map((e) => ({ ...e })) } : {}),
  };

  if (JSON.stringify(coBan).length <= sizeCap) return coBan;

  const lvlUpper = levelFilter ? String(levelFilter).trim().toUpperCase() : null;
  const tang = (capDoKhoa === 'phan' || lvlUpper === 'SECTION') ? 'SECTION' : 'CHAPTER';
  const khoNode = tang === 'SECTION' ? layPhanFn(chapNum) : layChuongFn(chapNum);
  const rawNodes = (khoNode?.nutLuat || []).filter((n) => n && n.tang === tang && n.nguyenVan);

  // Tách nút loại trừ (cùng nút cha dẫn nếu có) ưu tiên hàng đầu, giữ thứ tự văn bản gốc.
  const idxUuTien = [];
  const idxKhac = [];
  const idDaChon = new Set();

  rawNodes.forEach((n, idx) => {
    const laLoaiTru = RE_LOAI_TRU_CHUONG_PHAN.test(n.nguyenVan)
      || (n.dan && RE_LOAI_TRU_CHUONG_PHAN.test(String(n.dan.cau || '')));
    if (laLoaiTru) {
      idxUuTien.push(idx);
      idDaChon.add(idx);
    } else {
      idxKhac.push(idx);
    }
  });

  const chonTheoThuTu = (danhSachIdx) => {
    const sorted = [...danhSachIdx].sort((a, b) => a - b);
    return sorted.map((i) => rawNodes[i].nguyenVan).join('\n');
  };

  const ganNoiDungChonLoc = (vanBan, boPhan, boChuong) => {
    const res = {
      ...coBan,
      ...(Array.isArray(coBan.chain) ? { chain: coBan.chain.map((e) => ({ ...e })) } : {}),
    };
    if (tang === 'CHAPTER' && 'content' in res) {
      res.content = vanBan;
    }
    if (Array.isArray(res.chain)) {
      if (boPhan) {
        const sIdx = res.chain.findIndex((e) => e.level === 'SECTION');
        if (sIdx !== -1) res.chain.splice(sIdx, 1);
      }
      const tIdx = res.chain.findIndex((e) => e.level === tang);
      if (tIdx !== -1) {
        if (tang === 'CHAPTER' && res.chain[tIdx].noteVi === null) {
          // noteVi đã nằm ở content
        } else {
          res.chain[tIdx].noteVi = vanBan;
        }
      }
    }
    const boMuc = [];
    if (boPhan) boMuc.push({ loai: 'chuGiaiPhan', nguon: `phan:${chapNum}`, cachLay: fullUrl });
    if (boChuong || vanBan !== (khoNode?.legal || '')) {
      boMuc.push({ loai: tang === 'SECTION' ? 'chuGiaiPhanDayDu' : 'chuGiaiChuongDayDu', nguon: `${tang === 'SECTION' ? 'phan' : 'chuong'}:${chapNum}`, cachLay: fullUrl });
    }
    if (boMuc.length > 0) {
      res.boMuc = boMuc;
      if (res.coverage) res.coverage = ganCoverageGon(res.coverage, boMuc, fullUrl);
    }
    return res;
  };

  const boPhanNeuCan = tang === 'CHAPTER' && Array.isArray(coBan.chain) && coBan.chain.some((e) => e.level === 'SECTION');
  if (rawNodes.length === 0) {
    const curTarget = Array.isArray(coBan.chain) ? coBan.chain.find((e) => e.level === tang) : null;
    const giuVanBan = typeof payloadGoc?.content === 'string' && tang === 'CHAPTER'
      ? payloadGoc.content
      : (curTarget?.noteVi || '');
    return ganNoiDungChonLoc(giuVanBan, boPhanNeuCan, false);
  }
  let ketQua = null;
  const daGiu = [];

  for (const idx of [...idxUuTien, ...idxKhac]) {
    const thu = [...daGiu, idx];
    const vanBan = chonTheoThuTu(thu);
    const ungVien = ganNoiDungChonLoc(vanBan, boPhanNeuCan, true);
    if (JSON.stringify(ungVien).length <= sizeCap || daGiu.length === 0) {
      daGiu.push(idx);
      ketQua = ungVien;
    } else if (!idDaChon.has(idx)) {
      break;
    }
  }

  return ketQua || ganNoiDungChonLoc(chonTheoThuTu(idxUuTien.slice(0, 1)), boPhanNeuCan, true);
}

/**
 * Điểm vào chính dựng phản hồi ?gon=1 cho api/notes.js.
 * Tự chọn lát sổ tay (nếu có mã 4-8 số và tồn tại sổ tay), fallback `chuaCoSoTay: true`,
 * hoặc chọn nút luật hoàn chỉnh ở mức Chương/Phần — không bao giờ cắt giữa câu.
 */
function taoPhanHoiNotesGon({
  payloadGoc,
  maMucTieu = null,
  chapNum = null,
  capDoKhoa = null,
  levelFilter = null,
  mucLoc = null,
  fullUrl,
  urlMucBase,
  headingFullUrl,
  chapterFullUrl,
  coverageGoc = null,
  sizeCap = GON_SIZE_CAP,
  taiSoTay = loadSoTay,
} = {}) {
  const lvlUpper = levelFilter ? String(levelFilter).trim().toUpperCase() : null;
  const maDigits = String(maMucTieu || '').replace(/\D/g, '');
  const chiHoiChuongPhan = capDoKhoa === 'chuong' || capDoKhoa === 'phan'
    || lvlUpper === 'CHAPTER' || lvlUpper === 'SECTION'
    || maDigits.length < 4;

  if (!chiHoiChuongPhan) {
    const h4 = maDigits.slice(0, 4);
    const capDoHieuLuc = capDoKhoa
      || (lvlUpper === 'HEADING' ? 'nhom' : lvlUpper === 'SUBHEADING' ? 'phan_nhom' : null);
    const st = taiSoTay(h4);
    if (st && st.nhom === h4) {
      return taoLatSoTayGon({
        maMucTieu,
        st,
        capDoKhoa: capDoHieuLuc,
        mucLoc,
        fullUrl,
        urlMucBase,
        coverageGoc: coverageGoc || payloadGoc?.coverage || null,
        sizeCap,
      });
    }
    return taoPhanHoiChuaCoSoTay({
      payloadGoc,
      maMucTieu,
      chapNum,
      headingFullUrl,
      chapterFullUrl,
      fullUrl,
      sizeCap,
    });
  }

  return taoChuongPhanGon({
    payloadGoc,
    chapNum,
    capDoKhoa,
    levelFilter: lvlUpper,
    fullUrl,
    sizeCap,
  });
}

module.exports = {
  GON_SIZE_CAP,
  MUC_HOP_LE,
  phanGiaiMucGon,
  taoLatSoTayGon,
  taoPhanHoiChuaCoSoTay,
  taoChuongPhanGon,
  taoPhanHoiNotesGon,
};
