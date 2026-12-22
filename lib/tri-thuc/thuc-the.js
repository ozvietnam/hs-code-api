// lib/tri-thuc/thuc-the.js — Móng v2, LỚP THỰC THỂ (ADR-0013 §4): cầu nối từ chữ của khách sang nút luật.
// - Thực thể là CỬA VÀO, không phải phán quyết. Căn cứ luôn là id câu luật (dinhNghia, thuoc.cau) ghim được toạ độ.
// - Tên khác lớp BO_TRO (LLM đề xuất, tầng tên khác theo mã) chỉ mở cửa; kết quả ghi rõ khớp qua lớp nào.
// - Khớp theo CẢ CỤM (NFC, không phân biệt hoa thường, bỏ ngoặc kép), hai chiều, luôn đúng ranh giới chữ:
//   (1) tên/tên khác chứa nguyên câu khách → TRUNG / CHUA_CUM (như cũ);
//   (2) M-87: tên/tên khác (≥ 2 âm tiết hoặc ≥ 6 ký tự) NẰM TRỌN bên trong câu khách → NAM_TRONG_CAU, xếp sau (1).
//   Không tách lẻ từng từ, không đoán. "sơn móng tay nhân tạo" chỉ ra "móng tay nhân tạo" kiểu NAM_TRONG_CAU: tên nằm
//   trong câu KHÔNG có nghĩa hàng là thực thể đó (sơn móng ≠ móng) — kiểu này không bao giờ được dùng để chốt mã.
// Dữ liệu: data/thuc-the/<chương>.jsonl, dựng bằng scripts/tri-thuc/dung-thuc-the.mjs. Không LLM, không mạng, không ghi.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { timCau } = require('./chi-muc');
const { userAskedForChapter98 } = require('../chapter98');
const { danhSachNutBieu } = require('./bac-bieu');
const { chu } = require('./ghim-toa-do');
// M-88: tìm theo NGHĨA dùng CHUNG một thực thể mô hình e5-small (q8) của lib/embed-pool.js.
// Chỉ nạp khi cần (lazy) — không nạp mô hình khi cờ tắt.
const { embedCau } = require('../embed-pool');

const GOC = path.join(__dirname, '..', '..', 'data', 'thuc-the');
const CACHE = new Map();
const CACHE_DANH_SACH = new Map();
const CACHE_E5 = new Map();
const LOP_KHO = { bieu: 'LUAT', chuong: 'LUAT', phan: 'LUAT', gir: 'LUAT', pn: 'HUONG_DAN', nhom: 'HUONG_DAN', sen: 'HUONG_DAN', wco: 'HUONG_DAN' };
const THU_LOP = { LUAT: 0, HUONG_DAN: 1, BO_TRO: 2 };
const lopKho = (id) => LOP_KHO[String(id).split(':')[0]] || 'HUONG_DAN';
const chuanKhop = (s) => String(s ?? '').normalize('NFC').replace(/[“”„‟"«»]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
// Lời rao quanh tên hàng (#3228): lời nhờ tra, số lượng, tình trạng mới, hiệu, model, xuất xứ, màu. Không nói gì về bản chất hàng, nhưng để
// nguyên thì "Bàn chải đánh răng, hàng mới" không trùng mục "Bàn chải đánh răng". "Đã qua sử dụng" KHÔNG phải lời rao (đổi mã và chính sách) nên không bao giờ gỡ.
const RE_RAO_DAU = [
  /^(?:(?:em|anh|chị|mình|tôi|shop|công\s+ty)\s+)?(?:(?:cần|muốn|định|đang|xin|cho)\s+)*(?:nhập\s+khẩu(?!\s+(?:trang|phần|độ))|nhập|mua|đặt|tìm|tra|hỏi)\s+/iu,
  /^(?:mã\s+hs(?:\s+code)?|hs\s*code|thuế(?:\s+nhập\s+khẩu)?)\s*(?:của|cho|:)?\s+/iu,
  /^(?:tên\s+hàng|mặt\s+hàng|sản\s+phẩm|lô\s+hàng|hàng)\s*:\s*/iu,
  /^\d[\d.,]{0,9}\s*(?:cái|chiếc|đôi|pcs)\s+/iu,
  /^\d[\d.,]{0,9}\s+(?=(?:thùng|kiện|hộp|cuộn|tấm|bộ)\s)/iu, // các chữ này còn là tên hàng ("Hộp mực in", "Cuộn phanh điện từ"): chỉ bỏ con số
];
const RE_RAO_CUOI = [
  /[\s,;.(–-]+(?:hàng\s+)?mới(?:\s+100\s{0,2}(?:\u0025|phần\s+trăm))?\s*[).]?$/iu,
  /[\s,;.(–-]+(?:hàng\s+)?chưa\s+qua\s+sử\s+dụng\s*[).]?$/iu,
  /[\s,;.(–-]+(?:xuất\s+xứ|sản\s+xuất\s+tại|made\s+in|nsx|nhập\s+từ|từ)\s*:?\s+(?:trung\s+quốc|china|việt\s+nam|hàn\s+quốc|korea|nhật\s+bản|japan|thái\s+lan|đài\s+loan)\s*[).]?$/iu,
  // Giá trị của hiệu, model chỉ là chữ Latinh không dấu viết hoa hoặc số: chữ tiếng Việt đứng sau ("bằng gốm", "đã qua sử dụng") là lời tả hàng, không gỡ.
  /[\s,;(–-]+(?:[Nn]hãn\s+hiệu|[Tt]hương\s+hiệu|(?<!(?:tín|báo|ký|kí|số|huy|phù|dấu|mã|ám)\s)[Hh]iệu|[Hh]ãng)\s*:?\s+[A-Z0-9][A-Za-z0-9&.\/-]{0,30}(?:\s+[A-Z0-9][A-Za-z0-9&.\/-]{0,30}){0,3}\s*\)?$/u,
  /[\s,;(–-]+(?:[Mm]odel|MODEL|[Mm]ã\s+(?:hàng|sp|SP|sản\s+phẩm)|[Pp]art\s+[Nn]o\.?|[Pp]\/[Nn])\s*:?\s*(?=[A-Za-z0-9.\/ -]{0,40}\d)[A-Za-z0-9][A-Za-z0-9.\/-]{0,30}(?:\s+[A-Z0-9][A-Za-z0-9.\/-]{0,30}){0,2}\s*\)?$/u,
  /[\s,;(–-]+(?:số\s+lượng|sl)\s*:?\s*\d[\d.,]{0,9}\s*\p{L}{0,8}\)?$/iu,
  /[\s,;.(–-]+(?:giá\s+rẻ|giá\s+sỉ|chính\s+hãng|có\s+sẵn|về\s+việt\s+nam)\s*[).]?$/iu,
];
const RE_MAU_CUOI = /[\s,;(–-]+màu\s+(?:sắc\s+)?(?:trắng|đen|đỏ|xanh|vàng|xám|ghi|nâu|hồng|tím|cam|kem|be|bạc)(?:\s+(?:đen|đỏ|xanh|dương|lá|nhạt|đậm|sáng|tối|sữa|than))?\s*[).]?$/iu;
const DAI_TEN_CO_RAO = 300;
const RE_HANG_CU = /(?<!\p{L})(?:đã\s+qua\s+sử\s+dụng|cũ|phế\s+liệu|second\s*hand|used)(?!\p{L})/iu;
let _nhomCoDongTheoMau = null;
/** Màu có thể đổi dòng thuế: chất màu, giấy, sợi và vải (đã nhuộm / chưa tẩy trắng), và mọi nhóm có dòng biểu thuế nói tới màu ("chưa tẩy trắng", "Loại màu"). */
function mauDoiMa(ma) {
  const m = String(ma || '');
  if (/^(?:32|48|5\d|60)/.test(m)) return true;
  if (!_nhomCoDongTheoMau) {
    const re = /(?<!\p{L})(?:màu|trắng|đen|nhuộm|trong\s+suốt)(?!\p{L})/iu;
    _nhomCoDongTheoMau = new Set(danhSachNutBieu().filter((n) => re.test(chu(n) || '')).map((n) => n.slice(5, 9)));
  }
  return _nhomCoDongTheoMau.has(m.slice(0, 4));
}
/**
 * Bỏ lời rao quanh tên hàng. Trả { cau, boMau } hoặc null khi không có gì để bỏ. Chỉ gỡ ở hai đầu câu, không đụng chữ ở giữa.
 */
function boLoiRao(cum) {
  let s = String(cum ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || s.length > DAI_TEN_CO_RAO) return null;
  const goc = s; let boMau = false;
  for (let lan = 0; lan < 8; lan += 1) {
    const truoc = s;
    for (const re of RE_RAO_DAU) s = s.replace(re, '');
    for (const re of RE_RAO_CUOI) s = s.replace(re, '');
    if (RE_MAU_CUOI.test(s)) { s = s.replace(RE_MAU_CUOI, ''); boMau = true; }
    s = s.trim();
    if (s === truoc) break;
  }
  if (RE_HANG_CU.test(goc) && !RE_HANG_CU.test(s)) return null; // hàng cũ đổi mã và chính sách: chốt chặn cuối, không bao giờ gỡ mất
  return s && s !== goc && s.length >= 2 ? { cau: s, boMau } : null;
}
const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function dongBang(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) dongBang(v); } return o; }

/** Nạp thực thể của một chương (mảng bản ghi, đóng băng). Chương chưa dựng thì trả []. */
function napThucThe(chuong, { thuMuc = GOC } = {}) {
  const ch = String(chuong).padStart(2, '0'); const khoa = `${thuMuc}|${ch}`;
  if (CACHE.has(khoa)) return CACHE.get(khoa);
  const tep = path.join(thuMuc, `${ch}.jsonl`);
  const ds = [];
  if (fs.existsSync(tep)) for (const d of fs.readFileSync(tep, 'utf8').split('\n')) { if (d) ds.push(JSON.parse(d)); }
  for (const tt of ds) {
    const ten = [{ ten: tt.ten, ngon: tt.ngon, lop: tt.lopTen || lopKho(tt.nguon), nguon: tt.nguon, laTenChinh: true }, ...tt.tenKhac.map((x) => ({ ...x, laTenChinh: false }))]
      .map((x) => {
        const k = chuanKhop(x.ten);
        return { ...x, k, dai: [...k].length, duDai: duDaiNguoc(k) };
      });
    Object.defineProperty(tt, '_ten', { value: ten, enumerable: false });
    dongBang(tt);
  }
  CACHE.set(khoa, ds);
  return ds;
}

function cacChuong(thuMuc) {
  return fs.existsSync(thuMuc) ? fs.readdirSync(thuMuc).filter((f) => /^\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 2)).sort() : [];
}

const RE_TU = /[\p{L}\p{N}\p{M}]+/gu;
const tachTu = (s) => s.match(RE_TU) || [];

function taoChiMucKho(ds) {
  const chiMucXuoi = new Map();
  const luuNguoc = [];
  for (let idx = 0; idx < ds.length; idx += 1) {
    const ten = ds[idx]._ten;
    for (let j = 0; j < ten.length; j += 1) {
      const x = ten[j];
      const toks = tachTu(x.k);
      for (let m = 0; m < toks.length; m += 1) {
        const t = toks[m];
        let arr = chiMucXuoi.get(t);
        if (!arr) { arr = []; chiMucXuoi.set(t, arr); }
        if (arr[arr.length - 1] !== idx) arr.push(idx);
      }
      if (x.duDai) luuNguoc.push({ idx, toks });
    }
  }
  const chiMucNguoc = new Map();
  const khongTuNguoc = [];
  for (let i = 0; i < luuNguoc.length; i += 1) {
    const { idx, toks } = luuNguoc[i];
    if (!toks.length) {
      if (khongTuNguoc[khongTuNguoc.length - 1] !== idx) khongTuNguoc.push(idx);
      continue;
    }
    let tuNeo = toks[0];
    let minLen = chiMucXuoi.get(tuNeo).length;
    for (let m = 1; m < toks.length; m += 1) {
      const t = toks[m];
      const len = chiMucXuoi.get(t).length;
      if (len < minLen) { minLen = len; tuNeo = t; }
    }
    let arr = chiMucNguoc.get(tuNeo);
    if (!arr) { arr = []; chiMucNguoc.set(tuNeo, arr); }
    if (arr[arr.length - 1] !== idx) arr.push(idx);
  }
  return { ds, chiMucXuoi, chiMucNguoc, khongTuNguoc };
}

function napDanhSachThuMuc(thuMuc) {
  let goi = CACHE_DANH_SACH.get(thuMuc);
  if (!goi) {
    const chs = cacChuong(thuMuc);
    const thuong = [];
    const ch98 = [];
    for (const ch of chs) {
      const muc = napThucThe(ch, { thuMuc });
      const dich = ch === '98' ? ch98 : thuong;
      for (const tt of muc) dich.push(tt);
    }
    goi = { thuong: taoChiMucKho(thuong), ch98: taoChiMucKho(ch98) };
    CACHE_DANH_SACH.set(thuMuc, goi);
  }
  return goi;
}

// Xếp theo NHÓM trước: 0 = tên lấy từ chữ luật (LUAT), 1 = HUONG_DAN (chú giải, WCO), 2 = BO_TRO sạch,
// 3 = BO_TRO có vaCham (tên do máy/LLM đề xuất mà chữ luật dùng cho hàng khác, xem dung-thuc-the.mjs bước 7b).
// Trong nhóm: tên chính trước, khớp trọn tên trước. lopKhop = lớp của khớp mạnh nhất. "bao cao su" khớp cả tên chính
// (chứa cụm) lẫn tên Gemma (trùng hẳn) thì lopKhop vẫn là HUONG_DAN, vì chữ luật đã gọi tên.
const nhomKhop = (x) => (x.lop === 'BO_TRO' ? (x.vaCham ? 3 : 2) : (THU_LOP[x.lop] ?? 1));
const hangKhop = (x) => 100 * nhomKhop(x) + (x.laTenChinh ? 0 : 10) + (x.kieuKhop === 'TRUNG' ? 0 : 1);
const CANH_BAO_VA_CHAM = 'CHI_KHOP_TEN_KHAC_VA_CHAM: thực thể này chỉ khớp qua tên khác do máy/LLM đề xuất, mà chữ luật dùng cụm này cho hàng khác (xem khop[].vaChamVoi). Đọc câu luật trước, không lấy làm cửa vào chính.';

// M-87 chiều ngược: tên ngắn quá (1 âm tiết dưới 6 ký tự: "iud", "dummy") dễ trùng tình cờ trong câu mô tả → không dùng chiều này.
const NAM_TRONG_CAU = 'NAM_TRONG_CAU';
const duDaiNguoc = (k) => k.split(' ').length >= 2 || [...k].length >= 6;
const reCum = (k) => new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${thoat(k)}(?![\\p{L}\\p{N}\\p{M}])`, 'u');
// Chiều ngược dùng indexOf + xét MỘT ký tự hai bên (cùng ranh giới chữ với reCum), không dựng một regex \p{…} cho mỗi tên:
// dựng/chạy ~300 regex Unicode mỗi câu hỏi tốn hàng trăm ms.
const CHU = /^[\p{L}\p{N}\p{M}]$/u;
const kyTuTruoc = (s, i) => { if (i <= 0) return ''; const c = s.charCodeAt(i - 1); return (c >= 0xdc00 && c <= 0xdfff && i >= 2) ? s.slice(i - 2, i) : s[i - 1]; };
const kyTuSau = (s, j) => (j >= s.length ? '' : String.fromCodePoint(s.codePointAt(j)));
function namTron(k, q) {
  for (let i = q.indexOf(k); i >= 0; i = q.indexOf(k, i + 1)) {
    if (!CHU.test(kyTuTruoc(q, i)) && !CHU.test(kyTuSau(q, i + k.length))) return true;
  }
  return false;
}
const laTrongCau = (x) => (x.kieuKhop === NAM_TRONG_CAU ? 1 : 0);
// Trong một thực thể: kiểu cũ trước (như cũ); trong kiểu NAM_TRONG_CAU: tên va chạm sau cùng, rồi tên khớp DÀI hơn trước.
const soKhop = (a, b) => (laTrongCau(a.ra) - laTrongCau(b.ra))
  || (laTrongCau(a.ra) ? ((nhomKhop(a.ra) === 3) - (nhomKhop(b.ra) === 3)) || (b.dai - a.dai) : 0)
  || (hangKhop(a.ra) - hangKhop(b.ra));

const RE_CHUONG_98_TEST = /\b(?:ch[uư][oơ]ng|chapter)\s*98\b/iu;
const RE_NHOM_MA_98_TEST = /(?:nh[oó]m|ph[aâ]n\s*nh[oó]m|m[aã]|hs(?:\s*code)?)\s*98(?:\.\d{2}(?:\.\d{2}){0,2}|\d{2,6})(?![\p{L}\p{N}])/iu;
// Số trần 98xx / 98.xx chỉ coi là hỏi Chương 98 khi CẢ câu là mã HS 98 (tránh bắt nhầm 9800 kg, 9850 W, 98.50%).
const RE_SO_TRAN_98_TEST = /^98(?:\.\d{2}(?:\.\d{2}){0,2}|\d{2,6})$/u;

/** Câu hỏi có chủ động nhắc đích danh Chương 98 / nhóm 98xx / mã 98xxxx không. */
function hoiChuong98(cum) {
  const s = String(cum ?? '').normalize('NFC').trim();
  if (!s) return false;
  return userAskedForChapter98(s)
    || RE_CHUONG_98_TEST.test(s)
    || RE_NHOM_MA_98_TEST.test(s)
    || RE_SO_TRAN_98_TEST.test(s);
}

function tachHoi98(cum) {
  const s = String(cum ?? '').normalize('NFC').trim();
  const ma = [];
  const themMa = (raw) => {
    const d = String(raw || '').replace(/\./g, '');
    if (/^98\d{2,6}$/.test(d) && !ma.includes(d)) ma.push(d);
  };
  let conLai = s
    .replace(/(?:nh[oó]m|ph[aâ]n\s*nh[oó]m|m[aã]|hs(?:\s*code)?)\s*(98(?:\.\d{2}(?:\.\d{2}){0,2}|\d{2,6}))(?![\p{L}\p{N}])/giu, (_, m) => { themMa(m); return ' '; });
  if (RE_SO_TRAN_98_TEST.test(s)) {
    themMa(s);
    conLai = ' ';
  }
  conLai = conLai
    .replace(/\b(?:ch[uư][oơ]ng|chapter)\s*98\b/giu, ' ')
    .replace(/^(?:98)(?=\s|$)/u, ' ')
    .replace(/ưu đãi riêng/giu, ' ');
  conLai = chuanKhop(conLai).replace(/^[,.;:\-/]+|[,.;:\-/]+$/g, '').trim();
  return { ma, qConLai: conLai };
}

const laThucThe98 = (tt) => /^bieu:98/.test(String(tt?.nguon || '')) || /^98/.test(String(tt?.chot?.ma || ''));

/**
 * timThucThe(cum): thực thể có tên chính hoặc tên khác chứa nguyên cụm, HOẶC (M-87) có tên nằm trọn trong cụm.
 * Trả [{id, ten, ngon, nguon, khop:[{ten, lop, nguon, ngon, laTenChinh, kieuKhop:'TRUNG'|'CHUA_CUM'|'NAM_TRONG_CAU', vaCham?, vaChamVoi?}],
 *        kieuKhop (= khop[0].kieuKhop), lopKhop, vaCham, canhBao?, thuoc, dinhNghia, chot}],
 * thứ tự: thực thể khớp kiểu cũ (TRUNG/CHUA_CUM) trước, theo nhóm như cũ: tên luật → BO_TRO sạch → BO_TRO va chạm
 * (vaCham=true, canhBao), trong nhóm khớp trọn tên trước. Sau đó thực thể CHỈ khớp NAM_TRONG_CAU: va chạm sau cùng,
 * tên khớp dài hơn trước, rồi theo nhóm.
 * Mặc định lọc bỏ thực thể Chương 98 trừ khi câu hỏi hỏi đích danh Chương 98 hoặc caller truyền `{ chuong: 98 }`.
 */
function timThucThe(cum, { chuong, thuMuc = GOC } = {}) {
  const q = chuanKhop(cum);
  if (q.length < 2) return [];
  const chuongEp = chuong != null ? String(chuong).padStart(2, '0') : null;
  const hoi98 = hoiChuong98(cum);
  const choPhep98 = chuongEp === '98' || (chuongEp == null && hoi98);
  const { ma: ma98, qConLai } = choPhep98 ? tachHoi98(cum) : { ma: [], qConLai: '' };
  const qTim = (choPhep98 && qConLai.length >= 2) ? qConLai : q;
  const re = reCum(qTim);
  const dungChiMuc = chuongEp == null && !(choPhep98 && qConLai.length < 2);
  let ds;
  if (chuongEp != null) {
    ds = napThucThe(chuongEp, { thuMuc });
  } else {
    const kho = hoi98 ? napDanhSachThuMuc(thuMuc).ch98 : napDanhSachThuMuc(thuMuc).thuong;
    if (!dungChiMuc) {
      ds = kho.ds;
    } else {
      const qToks = [...new Set(tachTu(qTim))];
      if (!qToks.length) {
        ds = kho.ds;
      } else {
        const candSet = new Set();
        let dsMin = null;
        for (let i = 0; i < qToks.length; i += 1) {
          const arr = kho.chiMucXuoi.get(qToks[i]);
          if (!arr) { dsMin = null; break; }
          if (!dsMin || arr.length < dsMin.length) dsMin = arr;
        }
        if (dsMin) {
          for (let i = 0; i < dsMin.length; i += 1) candSet.add(dsMin[i]);
        }
        for (let i = 0; i < qToks.length; i += 1) {
          const arr = kho.chiMucNguoc.get(qToks[i]);
          if (arr) for (let j = 0; j < arr.length; j += 1) candSet.add(arr[j]);
        }
        for (let i = 0; i < kho.khongTuNguoc.length; i += 1) candSet.add(kho.khongTuNguoc[i]);
        const chiSo = [...candSet].sort((a, b) => a - b);
        ds = chiSo.map((i) => kho.ds[i]);
      }
    }
  }
  const ra = [];
  const daiCua = new Map();
  for (const tt of ds) {
    if (!choPhep98 && laThucThe98(tt)) continue;
    const khopMa = ma98.length > 0 && ma98.some((m) => String(tt.nguon || '').startsWith(`bieu:${m}`));
    if (choPhep98 && ma98.length > 0 && !khopMa) continue;
    const khop = [];
    if (choPhep98 && qConLai.length < 2 && (khopMa || (ma98.length === 0 && hoi98 && laThucThe98(tt)))) {
      const kieuKhop = ma98.some((m) => tt.nguon === `bieu:${m}`) ? 'TRUNG' : 'CHUA_CUM';
      khop.push({ dai: [...tt.ten].length, ra: { ten: tt.ten, lop: tt.lopTen || lopKho(tt.nguon), nguon: tt.nguon, ngon: tt.ngon, laTenChinh: true, kieuKhop } });
    } else {
      for (const x of tt._ten) {
        let kieuKhop = null;
        if (x.k.length >= qTim.length && x.k.includes(qTim) && re.test(x.k)) kieuKhop = x.k === qTim ? 'TRUNG' : 'CHUA_CUM';
        else if (x.duDai && x.k.length < qTim.length && namTron(x.k, qTim)) kieuKhop = NAM_TRONG_CAU;
        if (!kieuKhop) continue;
        khop.push({ dai: x.dai, ra: { ten: x.ten, lop: x.lop, nguon: x.nguon, ngon: x.ngon, laTenChinh: x.laTenChinh, kieuKhop, ...(x.vaCham ? { vaCham: true, vaChamVoi: x.vaChamVoi } : {}) } });
      }
    }
    if (!khop.length) continue;
    khop.sort(soKhop);
    const k0 = khop[0].ra;
    const vaCham = nhomKhop(k0) === 3;
    const e = { id: tt.id, ten: tt.ten, ngon: tt.ngon, nguon: tt.nguon, khop: khop.map((x) => x.ra), kieuKhop: k0.kieuKhop, lopKhop: k0.lop, vaCham, ...(vaCham ? { canhBao: CANH_BAO_VA_CHAM } : {}), thuoc: tt.thuoc, dinhNghia: tt.dinhNghia, chot: tt.chot, ...(tt.hoiKhach ? { hoiKhach: tt.hoiKhach } : {}), ...(tt.maTuongUng ? { maTuongUng: tt.maTuongUng } : {}) };
    daiCua.set(e, khop[0].dai);
    ra.push(e);
  }
  const coTrung = (r) => (r.khop.some((k) => k.kieuKhop === 'TRUNG') ? 0 : 1);
  const chiTrongCau = (r) => (r.kieuKhop === NAM_TRONG_CAU ? 1 : 0);
  return ra.sort((a, b) => (chiTrongCau(a) - chiTrongCau(b))
    || (chiTrongCau(a) ? (a.vaCham - b.vaCham) || (daiCua.get(b) - daiCua.get(a)) : 0)
    || (nhomKhop(a.khop[0]) - nhomKhop(b.khop[0])) || (coTrung(a) - coTrung(b)) || (a.id < b.id ? -1 : 1));
}

/**
 * cuaVao(cum): hướng A = hạt giống từ thực thể (timThucThe) HỢP với câu luật nhắc cụm (chi-muc.timCau).
 * Trả { cum, thucThe, cau, hatGiong:[{id, loai:'cau'|'nut', lop, tu:['THUC_THE'|'FTS'], thucThe:[id]}] }.
 */
function cuaVao(cum, { chuong, thuMuc = GOC, gioiHan = 20 } = {}) {
  const thucThe = timThucThe(cum, { chuong, thuMuc });
  // M-87: cửa vào bật bước cụm con — câu khách là câu mô tả dài, cả câu hiếm khi nằm nguyên trong câu luật.
  const cau = timCau(cum, { gioiHan, cumCon: true });
  const hat = new Map();
  const them = (id, loai, lop, tu, ttId) => {
    if (!hat.has(id)) hat.set(id, { id, loai, lop, tu: [], thucThe: [] });
    const h = hat.get(id);
    if (!h.tu.includes(tu)) h.tu.push(tu);
    if (ttId && !h.thucThe.includes(ttId)) h.thucThe.push(ttId);
  };
  for (const tt of thucThe) {
    for (const id of tt.dinhNghia) them(id, 'cau', lopKho(id), 'THUC_THE', tt.id);
    for (const t of tt.thuoc) { them(t.cau, 'cau', lopKho(t.cau), 'THUC_THE', tt.id); them(t.nut, 'nut', 'LUAT', 'THUC_THE', tt.id); }
  }
  for (const c of cau) them(c.id, 'cau', c.lop, 'FTS', null);
  return { cum, thucThe, cau, hatGiong: [...hat.values()] };
}

function datLai() { CACHE.clear(); CACHE_DANH_SACH.clear(); CACHE_E5.clear(); }

// ================= M-88: cửa vào theo NGHĨA (cờ TRI_THUC_THEO_NGHIA, mặc định TẮT) =================

/** Nạp chỉ mục vector e5 của một chương (data/thuc-the/<ch>.e5.json). Thiếu/lỗi → null. */
function napChiMucE5(chuong, { thuMuc = GOC } = {}) {
  const ch = String(chuong).padStart(2, '0');
  const khoa = `${thuMuc}|${ch}`;
  if (CACHE_E5.has(khoa)) return CACHE_E5.get(khoa);
  let idx = null;
  try {
    const tep = path.join(thuMuc, `${ch}.e5.json`);
    if (fs.existsSync(tep)) {
      const o = JSON.parse(fs.readFileSync(tep, 'utf8'));
      if (o && o.the && typeof o.the === 'object') idx = o;
    }
  } catch { idx = null; }
  CACHE_E5.set(khoa, idx);
  return idx;
}

/** Điểm cao nhất của một thực thể: max cosine giữa vector truy vấn và các vec của nó (vec đã chuẩn hoá ⇒ dot = cosine). */
function diemCaoNhat(vec, phan) {
  if (!vec || !phan || !Array.isArray(phan.vec)) return null;
  let tot = -2;
  for (const v of phan.vec) {
    if (!Array.isArray(v) || v.length !== vec.length) continue;
    let s = 0;
    for (let i = 0; i < vec.length; i += 1) s += vec[i] * v[i];
    if (s > tot) tot = s;
  }
  return tot <= -2 ? null : tot;
}

/**
 * timThucTheoNghia(cum): thực thể tìm theo NGHĨA.
 * Câu hỏi mang tiền tố "query: " (dùng chung singleton e5-small q8 của lib/embed-pool.js — không nạp bản thứ hai).
 * Mỗi thực thể lấy điểm CAO NHẤT trong các chuỗi của nó (tên chính + tên khác); giữ top `gioiHan`.
 * Trả [{id, ten, diem, timBang:'nghia', chuong}] — `chuong` là chương của thực thể (để tra đúng tệp .jsonl khi có nhiều chương).
 * Thiếu chỉ mục / lỗi mô hình → trả [] (cửa vào khớp chữ như cũ).
 */
async function timThucTheoNghia(cum, { chuong, thuMuc = GOC, gioiHan = 5, vec: vecCho, embedder } = {}) {
  const hoi98 = hoiChuong98(cum);
  const chs = (chuong != null ? [String(chuong).padStart(2, '0')] : cacChuong(thuMuc).filter((ch) => (hoi98 ? ch === '98' : ch !== '98')));
  const idxs = chs.map((ch) => ({ ch, idx: napChiMucE5(ch, { thuMuc }) })).filter((x) => x.idx);
  if (!idxs.length) return [];
  let vec = Array.isArray(vecCho) ? vecCho : null;
  if (!vec) { try { vec = await embedCau(String(cum ?? '').trim().slice(0, 600), { embedder }); } catch { vec = null; } }
  if (!Array.isArray(vec) || !vec.length) return [];
  const ra = [];
  for (const { ch, idx } of idxs) {
    for (const [id, phan] of Object.entries(idx.the || {})) {
      const d = diemCaoNhat(vec, phan);
      if (d === null) continue;
      ra.push({ id, ten: (Array.isArray(phan.ten) && phan.ten[0]) || '', diem: d, timBang: 'nghia', chuong: ch });
    }
  }
  ra.sort((a, b) => (b.diem - a.diem) || (a.id < b.id ? -1 : 1));
  return ra.slice(0, gioiHan);
}

/** Cờ TRI_THUC_THEO_NGHIA: mặc định TẮT (chỉ "on" mới bật).
 *  Tên trong đề bài M-88 là TRI_THUC_THEO_NGHIA; bảng cờ của repo (data/luat/bang-co.json) và cổng
 *  scripts/test-bang-co.mjs chỉ theo dõi tên HS_* nên tên khai trong bảng là HS_TRI_THUC_THEO_NGHIA —
 *  cả hai tên đều bật được, và bảng cờ khai đúng đoạn đọc cả hai (chungCu.doan). */
const batTimNghia = () => process.env.HS_TRI_THUC_THEO_NGHIA === 'on' || process.env.TRI_THUC_THEO_NGHIA === 'on';

/**
 * cuaVaoMoRong(cum): cửa vào đã mở rộng.
 * - Khớp CHỮ trước (cuaVao). CỜ TẮT → trả y hệt cuaVao, không thêm trường nào (byte-for-byte).
 * - Cờ BẬT và khớp chữ ra ÍT HƠN `nguongChu` (3) thực thể → bổ sung bằng TÌM NGHĨA.
 * - Mỗi thực thể trả về ghi rõ `timBang: 'chu' | 'nghia'` và `diem` (null nếu thực thể không có trong chỉ mục).
 * LUẬT CỨNG (M-88): thực thể tìm bằng NGHĨA chỉ là CỬA VÀO — không bao giờ được dùng để chốt mã.
 */
async function cuaVaoMoRong(cum, { chuong, thuMuc = GOC, gioiHan = 20, nguongChu = 3, nguongNghia = 5, batNghia = null, timNghia = null, embedder } = {}) {
  const r = cuaVao(String(cum || '').normalize('NFC').trim(), { chuong, thuMuc, gioiHan });
  const bat = batNghia === null ? batTimNghia() : !!batNghia;
  if (!bat) return r;
  const hoi98 = hoiChuong98(cum);
  const chs = (chuong != null ? [String(chuong).padStart(2, '0')] : cacChuong(thuMuc).filter((ch) => (hoi98 ? ch === '98' : ch !== '98')));
  const idxs = chs.map((ch) => ({ ch, idx: napChiMucE5(ch, { thuMuc }) })).filter((x) => x.idx);
  // Nhúng câu hỏi MỘT lần: dùng lại cho điểm của thực thể khớp chữ VÀ cho tìm nghĩa.
  let vec = null;
  if (idxs.length) { try { vec = await embedCau(String(cum || '').trim().slice(0, 600), { embedder }); } catch { vec = null; } }
  const diemCua = (id) => {
    if (!vec) return null;
    let tot = null;
    for (const x of idxs) {
      const d = diemCaoNhat(vec, x.idx.the?.[id]);
      if (d !== null && (tot === null || d > tot)) tot = d;
    }
    return tot;
  };
  const thucThe = (r.thucThe || []).map((e) => ({ ...e, timBang: 'chu', diem: diemCua(e.id) }));
  const daCo = new Set(thucThe.map((e) => e.id));
  if (thucThe.length < nguongChu) {
    // Lỗi mô hình / thiếu chỉ mục → KHÔNG thêm gì, cửa vào khớp chữ như cũ.
    let nghia = [];
    try { nghia = await (timNghia || timThucTheoNghia)(cum, { chuong, thuMuc, gioiHan: nguongNghia, vec, embedder }); }
    catch { nghia = []; }
    for (const g of nghia) {
      if (chuong == null && !hoi98 && (g.chuong === '98' || /^bieu:98/.test(String(g.id || '')) || /^nut-98:/.test(String(g.id || '')) || laThucThe98(g))) continue;
      if (daCo.has(g.id)) continue;
      daCo.add(g.id);
      // Tra thực thể ở TỆP CỦA CHÍNH NÓ (thực thể nghĩa có thể thuộc chương khác) — không lấy "chương đầu tiên".
      const tt = napThucThe(g.chuong || chs[0] || chuong, { thuMuc }).find((x) => x.id === g.id);
      if (chuong == null && !hoi98 && laThucThe98(tt)) continue;
      thucThe.push({
        id: g.id, ten: g.ten || tt?.ten || '', ngon: tt?.ngon || 'en', nguon: tt?.nguon || null,
        khop: [], lopKhop: 'HUONG_DAN', vaCham: false, thuoc: tt?.thuoc || [], dinhNghia: tt?.dinhNghia || [],
        chot: tt?.chot || null, timBang: 'nghia', diem: g.diem ?? null,
      });
    }
  }
  return { ...r, thucThe };
}

module.exports = {
  napThucThe, timThucThe, cuaVao, datLai, chuanKhop, boLoiRao, mauDoiMa, NAM_TRONG_CAU,
  napChiMucE5, timThucTheoNghia, cuaVaoMoRong, batTimNghia, hoiChuong98,
};
