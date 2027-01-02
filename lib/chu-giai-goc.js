// lib/chu-giai-goc.js — M-21 (#1908): Đọc thẳng kho luật gốc đã kiểm (data/luat-goc/*.jsonl + cau/*.jsonl).
//
// Ràng buộc phân lớp (M-23 lop-kho@1, ngoaiLeChuyenTiep: null):
// - Chỉ đọc kho LUAT (phan, chuong, nhom, phan-nhom, sen, bieu, gir, data/hs-sections.json) và chỉ mục câu (cau/*.jsonl).
// - TUYỆT ĐỐI KHÔNG đọc kho BO_TRO / THUC_TE / TIEN_LE (không kho chú giải nhóm cũ, không chu-giai-chuong, không notes.json,
//   không hs-tree, không thong-bao.jsonl, không oz-gold).
// - Phần không mượn chương khác; cấp gạch lấy từ kho bieu.jsonl; không tự ghép khong_bao_gom/bao_gom/loai_tru.
// - Luôn trả kèm cha và câu dẫn (dan) từ kho câu để nhận biết mục nằm dưới câu "không bao gồm:".
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const THU_MUC_MAC_DINH = path.join(__dirname, '..', 'data', 'luat-goc');
const TEP_SECTIONS_MAC_DINH = path.join(__dirname, '..', 'data', 'hs-sections.json');
const KHO_DOC = Object.freeze(['phan', 'chuong', 'nhom', 'phan-nhom', 'sen', 'bieu', 'gir']);
const CHUA_CO_CHU_GIAI_CHUONG = new Set(['50', '53', '98']);

const CACHE_KHO = new Map();

function dinhDangNguon(ng) {
  if (!ng) return null;
  if (typeof ng === 'string') return ng;
  const vb = String(ng.vanBan || '').replace(/\s+/g, ' ').trim();
  const ban = String(ng.ban || '').replace(/\s+/g, ' ').trim();
  return [vb, ban ? `(${ban})` : ''].filter(Boolean).join(' ') || null;
}

function docSectionsMeta(tepSections = TEP_SECTIONS_MAC_DINH) {
  let ds = [];
  try {
    ds = JSON.parse(fs.readFileSync(tepSections, 'utf8')).sections || [];
  } catch {
    ds = [];
  }
  const theoChuong = new Map();
  const theoMa = new Map();
  for (const s of ds) {
    theoMa.set(s.code, s);
    for (const c of s.chapters || []) {
      const k = String(parseInt(c, 10)).padStart(2, '0');
      theoChuong.set(k, s);
    }
  }
  return { ds, theoChuong, theoMa };
}

function docDongJsonl(tep) {
  if (!fs.existsSync(tep)) return [];
  return fs.readFileSync(tep, 'utf8').split('\n').filter((l) => l.trim());
}

/** Các dòng của nhom.jsonl. Tệp nằm trong repo: thiếu thì báo lỗi rõ, không coi như "nhóm không có chú giải". */
function docDongNhom() {
  const ds = docDongJsonl(path.join(THU_MUC_MAC_DINH, 'nhom.jsonl'));
  if (!ds.length) throw new Error('chu-giai-goc: thiếu hoặc rỗng data/luat-goc/nhom.jsonl');
  return ds;
}

function dinhDangDanCuaNut(nutId, cauCuaNut, cauTextById) {
  if (!Array.isArray(cauCuaNut) || cauCuaNut.length === 0) return null;
  for (const c of cauCuaNut) {
    if (c.dan) {
      return {
        id: c.dan,
        cau: cauTextById.get(c.dan) || null,
      };
    }
  }
  return null;
}

function dinhDangNutLuat(nut, cauTheoNut, cauTextById, tang, extra = {}) {
  const dsCau = cauTheoNut.get(nut.id) || [];
  const dan = dinhDangDanCuaNut(nut.id, dsCau, cauTextById);
  return {
    id: nut.id,
    kho: nut._kho,
    tang,
    loai: nut.loai,
    lop: nut.lop,
    nguon: dinhDangNguon(nut.nguon),
    trang: nut.nguon?.trang ?? null,
    cha: nut.cha ?? null,
    so: nut.so ?? null,
    nguyenVan: nut.nguyenVan,
    ...(nut.gach != null ? { gach: nut.gach } : {}),
    ...(nut.cap ? { cap: nut.cap } : {}),
    ...(dan ? { dan } : { dan: null }),
    ...(dsCau.length > 0 ? { cau: dsCau } : {}),
    ...extra,
  };
}

function napKho(thuMuc = THU_MUC_MAC_DINH) {
  const dir = path.resolve(thuMuc || THU_MUC_MAC_DINH);
  if (CACHE_KHO.has(dir)) return CACHE_KHO.get(dir);

  const theoId = new Map();
  const phanNodes = new Map();
  const chuongNodes = new Map();
  const nhomNodes = new Map();
  const pnTheoNhom = new Map();
  const pnTheoMa = new Map();
  const senTheoMa = new Map();
  const senTheoChuong = new Map();
  const senTheoPhan = new Map();
  const bieuTheoId = new Map();
  const bieuCon = new Map();
  const cauTextById = new Map();
  const cauRawTheoNut = new Map();

  const pushMap = (map, k, v) => {
    let arr = map.get(k);
    if (!arr) { arr = []; map.set(k, arr); }
    arr.push(v);
  };

  for (const khoTen of KHO_DOC) {
    const lines = docDongJsonl(path.join(dir, `${khoTen}.jsonl`));
    for (const l of lines) {
      let n;
      try { n = JSON.parse(l); } catch { continue; }
      if (!n || !n.id) continue;
      if (n.lop === 'TIEN_LE' || String(n.id).startsWith('tb:')) continue;
      n._kho = khoTen;
      theoId.set(n.id, n);

      if (khoTen === 'phan') {
        const m = /^phan:([IVXL]+):/.exec(n.id);
        if (m) pushMap(phanNodes, m[1], n);
      } else if (khoTen === 'chuong') {
        const m = /^chuong:(\d{2}):/.exec(n.id);
        if (m) pushMap(chuongNodes, m[1], n);
      } else if (khoTen === 'nhom') {
        const m = /^nhom:(\d{4}):/.exec(n.id);
        if (m) pushMap(nhomNodes, m[1], n);
      } else if (khoTen === 'phan-nhom') {
        const dsMa = Array.isArray(n.apChung) && n.apChung.length
          ? n.apChung.map((x) => String(x).replace(/\D/g, ''))
          : [(/^pn:(\d{6}):/.exec(n.id)?.[1] || '')].filter(Boolean);
        for (const pn6 of dsMa) {
          pushMap(pnTheoMa, pn6, n);
          if (pn6.length >= 4) pushMap(pnTheoNhom, pn6.slice(0, 4), n);
        }
      } else if (khoTen === 'sen') {
        let m = /^sen:(\d{4,8}):/.exec(n.id);
        if (m) {
          pushMap(senTheoMa, m[1], n);
        } else if ((m = /^sen:chuong:(\d{2}):/.exec(n.id))) {
          pushMap(senTheoChuong, m[1], n);
        } else if ((m = /^sen:phan:([IVXL]+):/.exec(n.id))) {
          pushMap(senTheoPhan, m[1], n);
        }
      } else if (khoTen === 'bieu') {
        bieuTheoId.set(n.id, n);
        if (n.cha) pushMap(bieuCon, n.cha, n);
      }
    }

    // Nạp kho câu (từ data/luat-goc/cau/<kho>.jsonl)
    const cauLines = docDongJsonl(path.join(dir, 'cau', `${khoTen}.jsonl`));
    for (const l of cauLines) {
      let c;
      try { c = JSON.parse(l); } catch { continue; }
      if (!c || !c.id) continue;
      const hash = c.id.lastIndexOf('#');
      if (hash <= 0) continue;
      const nutId = c.id.slice(0, hash);
      const nut = theoId.get(nutId);
      if (!nut || typeof nut.nguyenVan !== 'string') continue;
      const text = nut.nguyenVan.slice(c.tu, c.den).replace(/\s+/g, ' ').trim();
      cauTextById.set(c.id, text);
      pushMap(cauRawTheoNut, nutId, {
        id: c.id,
        tu: c.tu,
        den: c.den,
        text,
        dan: c.dan || null,
      });
    }
  }

  // Gắn danCau sau khi đã đọc đủ cauTextById của kho
  const cauTheoNut = new Map();
  for (const [nutId, ds] of cauRawTheoNut) {
    cauTheoNut.set(nutId, ds.map((c) => ({
      ...c,
      danCau: c.dan ? (cauTextById.get(c.dan) || null) : null,
    })));
  }

  const sections = docSectionsMeta();
  const data = {
    dir,
    sections,
    theoId,
    phanNodes,
    chuongNodes,
    nhomNodes,
    pnTheoNhom,
    pnTheoMa,
    senTheoMa,
    senTheoChuong,
    senTheoPhan,
    bieuTheoId,
    bieuCon,
    cauTextById,
    cauTheoNut,
  };
  CACHE_KHO.set(dir, data);
  return data;
}

function docNutTheoId(id, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const nut = kho.theoId.get(String(id || '').trim());
  if (!nut) return null;
  return dinhDangNutLuat(nut, kho.cauTheoNut, kho.cauTextById, nut._kho.toUpperCase());
}

function chuanChuong2(ch) {
  const s = String(ch || '').replace(/\D/g, '');
  if (!s) return null;
  const n = parseInt(s, 10);
  if (!Number.isFinite(n) || n < 1 || n > 99) return null;
  return String(n).padStart(2, '0');
}

function phanChoChuong(chapterNum, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const c2 = chuanChuong2(chapterNum);
  return c2 ? (kho.sections.theoChuong.get(c2) || null) : null;
}

/**
 * Lấy chú giải Phần từ phan.jsonl (KHÔNG mượn chương khác).
 */
function layPhan(chapterNum, { thuMuc = THU_MUC_MAC_DINH, full = false } = {}) {
  const kho = napKho(thuMuc);
  const sec = phanChoChuong(chapterNum, { thuMuc: kho.dir });
  if (!sec) return null;
  const ds = kho.phanNodes.get(sec.code) || [];
  const phapLy = ds.filter((n) => n.lop === 'LUAT' && n.loai !== 'KHAI_QUAT');
  const khongPhapLy = ds.filter((n) => n.loai === 'KHAI_QUAT' || n.lop !== 'LUAT');

  const legalText = phapLy.map((n) => n.nguyenVan).join('\n').trim();
  const overviewText = khongPhapLy.map((n) => n.nguyenVan).join('\n').trim();
  const nutChon = full ? ds : phapLy;

  return {
    section: sec,
    coChuGiai: ds.length > 0,
    coPhapLy: phapLy.length > 0,
    legal: legalText,
    overview: overviewText,
    hasOverview: overviewText.length > 0,
    nutLuat: nutChon.map((n) => dinhDangNutLuat(n, kho.cauTheoNut, kho.cauTextById, 'SECTION')),
  };
}

/**
 * Lấy chú giải Chương từ chuong.jsonl (phần pháp lý cg/cgbs/cgpn trước, KHAI_QUAT tách riêng).
 */
function layChuong(chapterNum, { thuMuc = THU_MUC_MAC_DINH, full = false } = {}) {
  const kho = napKho(thuMuc);
  const c2 = chuanChuong2(chapterNum);
  if (!c2) return null;
  const bieuChuong = kho.bieuTheoId.get(`bieu:${c2}`) || null;
  const ds = kho.chuongNodes.get(c2) || [];
  if (!bieuChuong && ds.length === 0) return null;

  const cg = ds.filter((n) => n.loai !== 'KHAI_QUAT' && n.loai !== 'CHU_GIAI_PHAN_NHOM');
  const cgpn = ds.filter((n) => n.loai === 'CHU_GIAI_PHAN_NHOM');
  const kq = ds.filter((n) => n.loai === 'KHAI_QUAT');

  const phapLyNodes = [...cg, ...cgpn];
  const doanPhapLy = [];
  if (cg.length > 0) doanPhapLy.push(cg.map((n) => n.nguyenVan).join('\n'));
  if (cgpn.length > 0) {
    doanPhapLy.push(`Chú giải phân nhóm\n${cgpn.map((n) => n.nguyenVan).join('\n')}`);
  }
  const legalText = doanPhapLy.join('\n\n').trim();
  const overviewText = kq.map((n) => n.nguyenVan).join('\n').trim();
  const nutChon = full ? [...phapLyNodes, ...kq] : phapLyNodes;

  return {
    chapter: c2,
    chapterInt: String(parseInt(c2, 10)),
    tenChuong: bieuChuong ? bieuChuong.nguyenVan : `Chương ${parseInt(c2, 10)}`,
    coChuGiai: phapLyNodes.length > 0 || kq.length > 0,
    coPhapLy: phapLyNodes.length > 0,
    coCgpn: cgpn.length > 0,
    legal: legalText,
    overview: overviewText,
    hasOverview: overviewText.length > 0,
    nutLuat: [
      ...(bieuChuong ? [dinhDangNutLuat(bieuChuong, kho.cauTheoNut, kho.cauTextById, 'CHAPTER')] : []),
      ...nutChon.map((n) => dinhDangNutLuat(n, kho.cauTheoNut, kho.cauTextById, 'CHAPTER')),
    ],
  };
}

/**
 * Lấy chú giải chi tiết Nhóm 4 số từ nhom.jsonl + tên từ bieu.jsonl (không ghép trường phụ trợ cũ).
 */
function layNhom(headingCode, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const h4 = String(headingCode || '').replace(/\D/g, '').slice(0, 4).padStart(4, '0');
  if (h4.length !== 4) return null;
  const bieuNhom = kho.bieuTheoId.get(`bieu:${h4}`) || null;
  const ds = kho.nhomNodes.get(h4) || [];
  if (!bieuNhom && ds.length === 0) return null;

  const tenNhom = bieuNhom ? bieuNhom.nguyenVan : `Nhóm ${h4.slice(0, 2)}.${h4.slice(2)}`;
  const vanBan = ds.map((n) => n.nguyenVan).join('\n\n').trim();
  return {
    heading: h4,
    tenNhom,
    bieuNhom,
    coChuGiai: ds.length > 0,
    vanBan: vanBan || (bieuNhom ? bieuNhom.nguyenVan : null),
    coChinhBanGoc: ds.length > 0,
    nutLuat: [
      ...(bieuNhom ? [dinhDangNutLuat(bieuNhom, kho.cauTheoNut, kho.cauTextById, 'HEADING')] : []),
      ...ds.map((n) => dinhDangNutLuat(n, kho.cauTheoNut, kho.cauTextById, 'HEADING')),
    ],
  };
}

let VAN_BAN_NHOM = null;
/**
 * Trọn chữ của nhóm 4 số trong bản in Chú giải chi tiết HS 2022, nguyên văn, mỗi đoạn in cách nhau một dòng trống: chú giải nhóm (nhom.jsonl) rồi khối
 * "Chú giải phân nhóm" in ngay sau (phan-nhom.jsonl; đoạn áp chung nhiều phân nhóm lấy một lần, ở phân nhóm nêu đầu). Nhóm không có chú giải (Chương 98) ⇒ ''.
 * Đây là chỗ DUY NHẤT máy kiểm trích dẫn, gói căn cứ và máy tìm lấy chữ chú giải nhóm; lời nhắc AI cần thấy bậc cha con thì dùng chuGiaiNhom.
 */
function vanBanNhom(h4) {
  if (!VAN_BAN_NHOM) {
    const doan = new Map();
    for (const l of docDongNhom()) {
      const n = JSON.parse(l); const h = n.id.slice(5, 9);
      if (doan.has(h)) doan.get(h).push(n.nguyenVan); else doan.set(h, [n.nguyenVan]);
    }
    const daCo = new Set();
    for (const l of docDongJsonl(path.join(THU_MUC_MAC_DINH, 'phan-nhom.jsonl'))) {
      const n = JSON.parse(l); const ma = n.id.slice(3, 9); const h = ma.slice(0, 4);
      if (n.apChung && n.apChung[0] !== ma) continue;
      if (!daCo.has(h)) { daCo.add(h); doan.get(h).push('Chú giải phân nhóm'); }
      doan.get(h).push(n.nguyenVan);
    }
    VAN_BAN_NHOM = new Map([...doan].map(([h, ds]) => [h, ds.join('\n\n')]));
  }
  return VAN_BAN_NHOM.get(h4) || '';
}

/**
 * Phụ lục in trong Chú giải chi tiết HS 2022 mà kho luật gốc chưa có (docs/mong/the/M-14-nhom.md, mục "Số đếm"). `dan`: các nút trong kho nhắc người đọc
 * tới phụ lục đó. Nạp phụ lục nào vào kho thì xoá mục đó; scripts/test-chu-giai-goc.mjs đỏ khi danh sách này lệch với chữ trong kho.
 * Chỉ khai phụ lục có CHỮ. Phụ lục hình cấu trúc hoá học của Chương 29 (nút `chuong:29:kq:118`: dấu "*" sau công thức) là hình, kho cũng chưa có, nhưng không khai ở
 * đây: `dayDu` nghĩa là đủ chữ chú giải, không tính hình và công thức.
 */
const PHU_LUC_CHUA_CO = Object.freeze([
  { ten: 'danh mục steroit dùng làm hormon', trang: [595, 625], dan: ['nhom:2937:ct:62'] },
  {
    ten: 'danh mục chất gây nghiện, hướng thần, tiền chất',
    trang: [642, 682],
    dan: ['nhom:1211:ct:147', 'nhom:1301:ct:24', 'nhom:1302:ct:32', 'nhom:2905:ct:36', 'nhom:2914:ct:41', 'nhom:2916:ct:24', 'nhom:2921:ct:46', 'nhom:2922:ct:66', 'nhom:2924:ct:25', 'nhom:2924:ct:28', 'nhom:2925:ct:7', 'nhom:2926:ct:21', 'nhom:2932:ct:47', 'nhom:2932:ct:48', 'nhom:2932:ct:50', 'nhom:2932:ct:52', 'nhom:2932:ct:55', 'nhom:2933:ct:85', 'nhom:2934:ct:32', 'nhom:2939:ct:39', 'nhom:2939:ct:40', 'nhom:2939:ct:41', 'nhom:2939:ct:82'],
  },
  { ten: 'danh mục tinh dầu', trang: [759, 761], dan: ['nhom:3301:ct:20'] },
  { ten: 'tên gọi gỗ nhiệt đới', trang: [1014, 1049], dan: ['chuong:44:kq:16'] },
  { ten: 'danh mục đá quý, đá bán quý', trang: [1482, 1487], dan: ['nhom:7103:ct:9'] },
]);
/** Phụ lục mà chữ của một nhóm (4 số) hoặc chương (2 số) nhắc tới nhưng kho chưa có. */
const phuLucThieu = (ma) => PHU_LUC_CHUA_CO.filter((p) => p.dan.some((id) => id.split(':')[1] === ma));
/** Kho có đủ CHỮ chú giải chi tiết của nhóm 4 số không: có chữ, và không phụ lục chữ nào được nhắc tới mà kho còn thiếu. Hình và công thức không tính. */
const chuGiaiNhomDayDu = (h4) => Boolean(vanBanNhom(h4)) && !phuLucThieu(h4).length;

let BIEU_THEO_NHOM = null;
/**
 * Mọi dòng biểu của nhóm 4 số (tên nhóm, tiêu đề không mã, phân nhóm 6 số, dòng 8 số), đúng thứ tự in, chữ nguyên văn đã bỏ gạch đầu dòng (bậc nằm ở `gach`).
 * Phân nhóm và dòng 8 số cùng nằm trên một dòng in thì giữ dòng 8 số. Chỉ đọc bieu.jsonl, không nạp cả kho luật. Nhóm không có trong kho ⇒ [].
 * @returns {{ma: string|null, gach: number, chu: string}[]}
 */
function dongBieuNhom(h4) {
  if (!BIEU_THEO_NHOM) {
    const theoNhom = new Map();
    for (const l of docDongJsonl(path.join(THU_MUC_MAC_DINH, 'bieu.jsonl'))) {
      const n = JSON.parse(l); const h = /^bieu:(\d{4})/.exec(n.id)?.[1];
      if (!h) continue;
      if (!theoNhom.has(h)) theoNhom.set(h, new Map());
      const dong = theoNhom.get(h);
      if (n.cap === 'DONG' || !dong.has(n.nguon.dong)) dong.set(n.nguon.dong, { ma: ['NHOM', 'PHAN_NHOM', 'DONG'].includes(n.cap) ? n.id.slice(5) : null, gach: n.gach || 0, chu: n.nguyenVan.replace(/^(?:-\s*)+/, '').trim() });
    }
    BIEU_THEO_NHOM = theoNhom;
  }
  return [...(BIEU_THEO_NHOM.get(h4)?.values() || [])];
}

let BAO_GOM_THEO_NHOM = null;
const B_SAU_VI = '(?=$|[\\s.,;:!?()[\\]"\'…\\-–—\\/])';
const RE_DUOI_NGOAI_TRU_COLON = /(?:,\s*|\s+)(?:ngoại\s+trừ|trừ(?:\s+(?:những|các)(?:\s+(?:mặt\s+hàng|loại|sản\s+phẩm|bộ\s+phận|trường\s+hợp))?(?:\s+(?:sau(?:\s+đây)?|dưới\s+đây))?)?(?:,\s*thuộc\s+nhóm[^:]*)?)\s*:\s*$/iu;
const RE_VE_CUOI_BAO_GOM = new RegExp(`(?:^|(?:,|;|\\.\\s+)\\s*)(?:(?:Do\\s+đó|Vì\\s+vậy),?\\s*)?(?:nhóm(?:\\s+này)?|phần(?:\\s+này)?)(?:\\s+(?:cũng|đặc\\s+biệt))?\\s+(?:bao\\s+gồm|gồm(?:\\s+có)?)${B_SAU_VI}[^:]*:\\s*$`, 'iu');
const RE_KHONG_GOM_CUOI = new RegExp(`(?:không|chẳng)\\s+(?:bao\\s+)?gồm${B_SAU_VI}[^:]*:\\s*$`, 'iu');
const RE_GOC_LT_CLAUSE = new RegExp(
  `(?:^|(?<=[\\s.,;:!?()]))(?:nhóm\\s+này|phần\\s+này|mục\\s+này|phân\\s+nhóm\\s+này|thiết\\s+bị\\s+này|chúng)?(?:\\s+(?:tuy\\s+nhiên|nhưng|cũng|còn|thì|thực\\s+tế))*\\s*(?:không|chẳng)\\s+(?:bao\\s+)?gồm${B_SAU_VI}`
  + `|(?:^|(?:[.,;:!?()]|\\s)+)(?:nhóm\\s+này|phần\\s+này)(?:\\s+(?:tuy\\s+nhiên|nhưng|cũng|còn|thực\\s+tế))*\\s*(?:loại\\s+trừ|ngoại\\s+trừ)${B_SAU_VI}`
  + `|^(?:Ngoại\\s+trừ|Loại\\s+trừ)${B_SAU_VI}`
  + `|(?:Các\\s+[^.;:]*\\b(?:bị|được)\\s+loại\\s+trừ|Những\\s+[^.;:]*\\bđược\\s+loại\\s+trừ|cụ\\s+thể,\\s*các\\s+máy\\s+sau\\s+bị\\s+loại\\s+trừ|trường\\s+hợp\\s+loại\\s+trừ\\s+gồm)[^:]*:\\s*$`,
  'iu',
);
const RE_DAN_DON_GIAN_BAO_GOM = new RegExp(`^(?:Mặt\\s+khác,?\\s*|Ngoài\\s+ra,?\\s*)?(?:Nhóm\\s+này(?:\\s+cũng|\\s+đặc\\s+biệt)?\\s+(?:bao\\s+gồm|gồm(?:\\s+có)?)|Bao\\s+gồm|Chúng\\s+(?:bao\\s+gồm|gồm(?:\\s+có)?))\\s*:?\\s*$`, 'iu');
const RE_CAU_TAO_NOI_BO_BAO_GOM = /(?:chủ\s+yếu\s+)?(?:bao\s+gồm|gồm(?:\s+có)?)\s+các\s+(?:thành\s+phần|bộ\s+phận\s+chính)|(?:bao\s+gồm|gồm(?:\s+có)?)\s+(?:những|các)\s+thành\s+phần\s+khác\s+nhau|đáp\s+ứng(?:\s+được)?\s+(?:cả\s+|đủ\s+)?(?:hai|các)\s+(?:điều\s+kiện|chỉ\s+tiêu)/iu;
const RE_GOM_ROOT = new RegExp(`(?:(?:^|(?<=[\\s.,;:!?()]))bao\\s+gồm${B_SAU_VI}|^(?:Mặt\\s+khác,?\\s*|Ngoài\\s+ra,?\\s*)?(?:Nhóm|Phần)\\s+này(?:\\s+(?:cũng|đặc\\s+biệt))?\\s+gồm(?:\\s+có)?${B_SAU_VI})`, 'iu');
const RE_MUC_LOAI_TRU_NO_SO = new RegExp(`(?:(?:nhóm|phần)\\s+này(?:\\s+(?:tuy\\s+nhiên|nhưng|cũng|còn))*\\s*(?:loại\\s+trừ|không\\s+(?:bao\\s+)?gồm)${B_SAU_VI}|(?:được|bị)\\s+loại\\s+trừ${B_SAU_VI}|không\\s+(?:thuộc|nằm\\s+trong)\\s+nhóm\\s+này${B_SAU_VI}|được\\s+xếp\\s+vào\\s+(?:những\\s+|các\\s+)?nhóm\\s+(?:thích\\s+hợp|khác|\\d{2}\\.\\d{2})${B_SAU_VI})`, 'iu');

function laNutLoaiTruBaoGom(text) {
  const t = String(text || '').trim();
  if (/:\s*$/.test(t) && RE_DUOI_NGOAI_TRU_COLON.test(t)) return true;
  if (!RE_GOC_LT_CLAUSE.test(t)) return false;
  return !(/:\s*$/.test(t) && RE_VE_CUOI_BAO_GOM.test(t) && !RE_KHONG_GOM_CUOI.test(t) && !RE_DUOI_NGOAI_TRU_COLON.test(t));
}

function trichBaoGomTuDongNhom(lines) {
  const theoNhom = new Map();
  for (const l of lines) {
    let n;
    try { n = JSON.parse(l); } catch { continue; }
    const m = /^nhom:(\d{4}):/.exec(n?.id || '');
    if (!m) continue;
    const list = theoNhom.get(m[1]) || [];
    if (!theoNhom.has(m[1])) theoNhom.set(m[1], list);
    list.push(n);
  }
  const ketQua = new Map();
  for (const [h4, nodes] of theoNhom) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const coCon = new Set(nodes.map((n) => n.cha).filter(Boolean));
    const coChaLoaiTru = (node) => {
      for (let cur = node?.cha ? byId.get(node.cha) : null; cur; cur = cur.cha ? byId.get(cur.cha) : null) {
        if (laNutLoaiTruBaoGom(cur.nguyenVan)) return true;
      }
      return false;
    };
    const laGocDanhSach = (node) => {
      if (!node || coChaLoaiTru(node) || laNutLoaiTruBaoGom(node.nguyenVan)) return false;
      const txt = String(node.nguyenVan || '').trim();
      return RE_GOM_ROOT.test(txt) && /:\s*$/.test(txt) && !RE_CAU_TAO_NOI_BO_BAO_GOM.test(txt);
    };
    const out = [];
    for (const n of nodes) {
      const t = String(n.nguyenVan || '').trim();
      if (!t || coChaLoaiTru(n)) continue;
      // Bỏ nút tiêu đề con không đánh số dẫn vào danh sách (vd nhom:8421:ct:59), đoạn loại trừ đứng lẻ, và tiêu đề con mở nhánh loại trừ.
      if (!n.so && coCon.has(n.id) && /:\s*$/.test(t)) continue;
      if (!n.so && (RE_MUC_LOAI_TRU_NO_SO.test(t) || laNutLoaiTruBaoGom(t))) continue;
      if (n.so && /:\s*$/.test(t) && laNutLoaiTruBaoGom(t)) continue;
      const cha = n.cha ? byId.get(n.cha) : null;
      let trongDanhSach = false;
      for (let cur = cha; cur; cur = cur.cha ? byId.get(cur.cha) : null) {
        if (laGocDanhSach(cur)) { trongDanhSach = true; break; }
      }
      if ((cha && laGocDanhSach(cha)) || (trongDanhSach && n.so)) {
        const chaTxt = String(cha?.nguyenVan || '').trim();
        const dan = cha && !RE_DAN_DON_GIAN_BAO_GOM.test(chaTxt) && chaTxt.length <= 280 ? chaTxt : null;
        out.push({ nguon: n.id, ...(n.so ? { so: n.so } : {}), ...(dan ? { dan } : {}), trich: t });
      }
    }
    if (out.length > 0) ketQua.set(h4, out);
  }
  return ketQua;
}

/**
 * Rút danh sách mục "Nhóm này bao gồm..." nguyên văn từ nhom.jsonl kèm `nguon` (bỏ toàn bộ nhánh loại trừ, #3355 Phần A).
 * @returns {{nguon: string, so?: string, dan?: string, trich: string}[]}
 */
function danhSachBaoGomNhom(h4, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const ma4 = String(h4 || '').replace(/\D/g, '').slice(0, 4);
  if (ma4.length !== 4) return [];
  if (path.resolve(thuMuc || THU_MUC_MAC_DINH) !== path.resolve(THU_MUC_MAC_DINH)) {
    const customMap = trichBaoGomTuDongNhom(docDongJsonl(path.join(thuMuc, 'nhom.jsonl')));
    return customMap.get(ma4) || [];
  }
  if (!BAO_GOM_THEO_NHOM) BAO_GOM_THEO_NHOM = trichBaoGomTuDongNhom(docDongNhom());
  return BAO_GOM_THEO_NHOM.get(ma4) || [];
}

let CHU_GIAI_THEO_NHOM = null;
/** Trọn chú giải chi tiết của nhóm 4 số, nguyên văn, đúng thứ tự, mỗi bậc cha con thụt một dấu cách. Chỉ đọc nhom.jsonl. Nhóm không có chú giải (Chương 98) ⇒ ''. */
function chuGiaiNhom(h4) {
  if (!CHU_GIAI_THEO_NHOM) {
    const theoNhom = {}; const bac = {};
    for (const l of docDongNhom()) {
      const n = JSON.parse(l);
      bac[n.id] = n.cha ? bac[n.cha] + 1 : 0;
      (theoNhom[n.id.slice(5, 9)] ||= []).push(n.nguyenVan.replace(/^/gm, ' '.repeat(bac[n.id])));
    }
    CHU_GIAI_THEO_NHOM = theoNhom; // đọc xong mới gán: đọc hỏng giữa chừng thì lần sau đọc lại, không trả rỗng
  }
  return (CHU_GIAI_THEO_NHOM[h4] || []).join('\n');
}

/**
 * Lấy Phân nhóm 6 số từ bieu.jsonl (lấy cấp gạch từ kho bieu) + phan-nhom.jsonl + chuong cgpn.
 */
function layPhanNhom(pn6OrHs, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const d = String(pn6OrHs || '').replace(/\D/g, '');
  if (d.length < 6) return null;
  const pn6 = d.slice(0, 6);
  const c2 = pn6.slice(0, 2);

  // Tìm nút biểu phân nhóm 6 số hoặc dòng cha cấp gạch từ bieu.jsonl
  let bieuPn = kho.bieuTheoId.get(`bieu:${pn6}`) || null;
  if (!bieuPn) {
    // Một số phân nhóm trong biểu có 5 chữ số (vd 7616.9 -> bieu:76169) hoặc chỉ có ở dòng 8 số
    for (let len = d.length; len >= 5 && !bieuPn; len -= 1) {
      bieuPn = kho.bieuTheoId.get(`bieu:${d.slice(0, len)}`) || null;
    }
  }
  const dsCgpnPn = kho.pnTheoMa.get(pn6) || [];
  const dsCgpnChuong = (kho.chuongNodes.get(c2) || []).filter((n) => n.loai === 'CHU_GIAI_PHAN_NHOM');
  const nutList = [];
  if (bieuPn) nutList.push(bieuPn);
  for (const n of dsCgpnPn) nutList.push(n);
  if (dsCgpnPn.length === 0 && !bieuPn && dsCgpnChuong.length === 0) return null;

  const phanVan = [
    ...(bieuPn ? [bieuPn.nguyenVan] : []),
    ...dsCgpnPn.map((n) => n.nguyenVan),
  ].filter(Boolean).join('\n\n').trim();

  return {
    pn6,
    bieuPn,
    ten: bieuPn ? bieuPn.nguyenVan : `Phân nhóm ${pn6.slice(0, 4)}.${pn6.slice(4)}`,
    gach: bieuPn?.gach ?? null,
    vanBan: phanVan || null,
    nutLuat: nutList.map((n) => dinhDangNutLuat(n, kho.cauTheoNut, kho.cauTextById, 'SUBHEADING')),
  };
}

/**
 * Lấy dòng biểu 8 số từ bieu.jsonl (lấy cấp gạch từ kho bieu) và các nút SEN tương ứng từ sen.jsonl.
 */
function layDongBieuVaSen(hsCode, { thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const code = String(hsCode || '').replace(/\D/g, '');
  if (code.length < 4) return { bieu: null, sen: [] };

  const bieu = code.length === 8 ? (kho.bieuTheoId.get(`bieu:${code}`) || null) : null;
  const c2 = code.slice(0, 2);
  const h4 = code.slice(0, 4);
  const pn6 = code.length >= 6 ? code.slice(0, 6) : null;
  const sec = kho.sections.theoChuong.get(c2) || null;

  const senSet = new Set();
  const dsSen = [];
  const themSen = (arr) => {
    for (const s of arr || []) {
      if (senSet.has(s.id)) continue;
      senSet.add(s.id);
      dsSen.push(s);
    }
  };
  if (code.length === 8) themSen(kho.senTheoMa.get(code));
  if (pn6) themSen(kho.senTheoMa.get(pn6));
  themSen(kho.senTheoMa.get(h4));
  themSen(kho.senTheoChuong.get(c2));
  if (sec) themSen(kho.senTheoPhan.get(sec.code));

  return {
    bieu: bieu ? dinhDangNutLuat(bieu, kho.cauTheoNut, kho.cauTextById, 'NATIONAL') : null,
    sen: dsSen.map((s) => dinhDangNutLuat(s, kho.cauTheoNut, kho.cauTextById, 'SEN')),
  };
}

/**
 * Trả toàn bộ mảng `nutLuat[]` thuần kho luật gốc cho /api/notes (mọi nút có id, lop, nguon, trang, cha, dan).
 */
function nutLuatCho({ chapter, heading, hs, level = null, full = false, thuMuc = THU_MUC_MAC_DINH } = {}) {
  const kho = napKho(thuMuc);
  const hsDigits = hs ? String(hs).replace(/\D/g, '') : '';
  const headingDigits = heading ? String(heading).replace(/\D/g, '') : '';
  const ma = hsDigits || headingDigits || '';
  const c2 = chapter ? chuanChuong2(chapter) : (ma.length >= 2 ? chuanChuong2(ma.slice(0, 2)) : null);
  const h4 = ma.length >= 4 ? ma.slice(0, 4) : null;
  const wantLevel = level && level !== 'all' ? String(level).toUpperCase() : null;

  const ra = [];
  const daCo = new Set();
  const pushNut = (item) => {
    if (!item || daCo.has(item.id)) return;
    daCo.add(item.id);
    ra.push(item);
  };

  if (c2 && (!wantLevel || wantLevel === 'SECTION')) {
    const p = layPhan(c2, { thuMuc: kho.dir, full });
    if (p) p.nutLuat.forEach(pushNut);
  }
  if (c2 && (!wantLevel || wantLevel === 'CHAPTER')) {
    const ch = layChuong(c2, { thuMuc: kho.dir, full });
    if (ch) ch.nutLuat.forEach(pushNut);
  }
  if (h4 && (!wantLevel || wantLevel === 'HEADING')) {
    const nh = layNhom(h4, { thuMuc: kho.dir });
    if (nh) nh.nutLuat.forEach(pushNut);
  }
  if (ma.length >= 6 && (!wantLevel || wantLevel === 'SUBHEADING')) {
    const pn = layPhanNhom(ma, { thuMuc: kho.dir });
    if (pn) pn.nutLuat.forEach(pushNut);
  }
  if (ma.length >= 4 && (!wantLevel || wantLevel === 'NATIONAL' || wantLevel === 'SEN')) {
    const { bieu, sen } = layDongBieuVaSen(ma, { thuMuc: kho.dir });
    if (bieu && (!wantLevel || wantLevel === 'NATIONAL')) pushNut(bieu);
    if (!wantLevel || wantLevel === 'SEN') sen.forEach(pushNut);
  }
  return ra;
}

/**
 * Kiểm tra độ phủ hoàn toàn trên kho luật gốc cho một mã HS 4-8 số.
 */
function kiemDoPhuKhoGoc(hs, { thuMuc = THU_MUC_MAC_DINH, choKhach = false } = {}) {
  const kho = napKho(thuMuc);
  const code = String(hs || '').replace(/\D/g, '');
  const c2 = code.length >= 2 ? code.slice(0, 2) : null;
  const h4 = code.length >= 4 ? code.slice(0, 4) : null;
  const gaps = [];

  const sec = c2 ? phanChoChuong(c2, { thuMuc: kho.dir }) : null;
  let phan = null;
  if (sec) {
    const p = layPhan(c2, { thuMuc: kho.dir, full: true });
    phan = p && p.coChuGiai
      ? { code: sec.code, coChuGiai: true }
      : {
        code: sec.code,
        coChuGiai: false,
        ghiChu: `Biểu gốc HS 2022 không có chú giải cho Phần ${sec.code} — căn cứ Chú giải Chương ${parseInt(c2, 10)} và Chú giải nhóm.`,
      };
  }

  if (c2) {
    const ch = layChuong(c2, { thuMuc: kho.dir, full: true });
    if ((!ch || !ch.coChuGiai) && !CHUA_CO_CHU_GIAI_CHUONG.has(c2)) {
      gaps.push({
        id: 'chapter-note-missing',
        tang: 'CHUONG',
        description: `Chưa có chú giải Chương ${c2} trong kho luật gốc${choKhach ? '' : ' (chuong.jsonl)'}.`,
      });
    }
  }

  if (h4 && c2 !== '98') {
    const nh = layNhom(h4, { thuMuc: kho.dir });
    if (!nh || !nh.coChinhBanGoc) {
      gaps.push({
        id: 'heading-note-missing',
        tang: 'NHOM',
        description: `Chưa có chú giải chi tiết nhóm ${h4} trong kho luật gốc${choKhach ? '' : ' (nhom.jsonl)'}.`,
      });
    }
  }

  const chapterInt = c2 ? String(parseInt(c2, 10)) : '';
  return {
    complete: gaps.length === 0,
    chapter: chapterInt,
    heading: h4,
    phan,
    gaps,
    caveats: [...new Set([h4, c2].flatMap((ma) => (ma ? phuLucThieu(ma) : [])))].map((p) => `Kho chưa có phụ lục: ${p.ten} (trang in ${p.trang.join('–')}).`),
  };
}

function normalizeHs(hs) {
  return String(hs || '').replace(/\./g, '').trim().padEnd(8, '0').slice(0, 8);
}

function datLai() {
  CACHE_KHO.clear();
  BAO_GOM_THEO_NHOM = null;
}

module.exports = {
  THU_MUC_MAC_DINH,
  normalizeHs,
  napKho,
  docNutTheoId,
  phanChoChuong,
  layPhan,
  layChuong,
  layNhom,
  dongBieuNhom,
  chuGiaiNhom,
  danhSachBaoGomNhom,
  layPhanNhom,
  layDongBieuVaSen,
  nutLuatCho,
  kiemDoPhuKhoGoc,
  datLai,
  vanBanNhom,
  PHU_LUC_CHUA_CO,
  chuGiaiNhomDayDu,
};
