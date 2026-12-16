// lib/tri-thuc/bac-chuong-luat.js — Hạng mục 2 (#2995/#2996): kéo đích loại trừ, bác chương và cảnh báo/định nghĩa pháp lý cấp Chương 2 số.
//
// Thuần tất định, 0 lượt LLM, 0 gọi mạng, 0 ghi đĩa, tuân thủ ADR-0005 (100 phần trăm trích từ kho luật gốc & doc-mot-lan;
// không có bảng từ khoá sang nhóm viết tay).
// Bổ trợ không trùng K_LOAI_TRU_DO_THI (lib/tri-thuc/hop-nhat-ung-vien.js) và lib/tri-thuc/loai-tru.js:
//   - K_LOAI_TRU_DO_THI chỉ xét đích bieu:XXXX từ hạt giống phễu; mô-đun này đọc cạnh :cg: LOAI_SANG cấp Phần/Chương
//     (kể cả đích chuong:XX và phan:X) trên chuongGiu để kéo đích vào lưới giữ (không bao giờ xoá nhóm cũ);
//   - Đưa chương vào chuongBiBac khi mệnh đề loại trừ toàn chương vô điều kiện khớp trực tiếp tên chính của hàng và không
//     còn nhóm nào của chương trong lưới;
//   - Sinh canhBaoChuong có trích toạ độ nguyên văn cho mệnh đề loại trừ có điều kiện và định nghĩa pháp lý cấp chương.
'use strict';

const path = require('node:path');
const { napNghiaCanh } = require('../so-vet/kiem');
const { BANG_PHAN_CHUONG } = require('../do-thi/dan-chieu');
const { chu } = require('./ghim-toa-do');
const { cauDan, idGon } = require('./loai-tru');
const { thongTinNutBieu } = require('./bac-bieu');
const khoTep = require('../kho-tep');

const GOC = path.join(__dirname, '..', '..', 'data');
const GOC_LUAT = path.join(GOC, 'luat-goc');
const DOC_MOT_LAN = path.join(GOC, 'ho-so-ma', 'doc-mot-lan');
const PHAN_SANG_CHUONG = Object.fromEntries(BANG_PHAN_CHUONG);

const RE_CG_GOC = /^(chuong:\d{2}|phan:[IVX]+):cg(?::|$)/;
const RE_DIEU_KIEN = /(?<![\p{L}])(?:trừ|ngoại trừ|trừ khi|nếu|khi|trường hợp|nhưng|tuy nhiên|phụ trợ|đơn thuần|hàm lượng|không quá|không dưới|trở lên|đóng gói|thích hợp|chuyên dùng|dùng cho|dùng để|dùng làm|chứa|có tỷ lệ|đã chế biến|được chế biến|bảo quản|ngâm tẩm|tráng|phủ|in hoa văn|quy trình|chiết xuất|phân loại)(?![\p{L}])|\d+\s{0,2}(?:mm|cm|m|g|kg|ml|l)\b/iu;
const RE_LOAI_TOAN_CHUONG = /(?:chương|phần) này không bao gồm|không xếp vào (?:chương|phần) này/iu;
const RE_PHU_DINH_TRUOC = /(?<![\p{L}])(?:không|chưa|trừ|phi|không phải)\s{1,3}$/iu;
const RE_PHU_DINH_TEN_CHINH = /(?<![\p{L}])(?:và|kèm|bộ|hỗn hợp|pha|từ hai)(?![\p{L}])/iu;
const RE_SAU_BO_PHAN = /(?<![\p{L}])(?:dùng cho|gồm|chứa|trừ|không)\s/iu;
const RE_CHU_SO_NHOM_CHUONG = /\(\s{0,2}(?:xem\s+|ví dụ[^)]{0,80}|nhóm|chương|phần|thuộc|mục|kể cả|trừ)[^)]{0,120}\)/giu;
const RE_THUOC_NHOM_CUOI = /(?<![\p{L}])(?:thuộc|của)\s+(?:các\s+)?(?:nhóm|chương|phần)\b[^;.]*$/iu;
const RE_DAU_MUC = /^\s*(?:\([a-z0-9]{1,3}\)|[0-9]{1,2}\.)\s*/iu;
const RE_CAU_DAN_LOAI = /^(?:chương|phần) này không bao gồm\s*/iu;
const RE_TIEN_TO_CHUNG = /^(?:các\s+)?(?:loại\s+|mặt hàng\s+|sản phẩm\s+)/iu;

const TU_DUNG = new Set([
  'của', 'và', 'hoặc', 'các', 'loại', 'những', 'có', 'không', 'với', 'từ', 'đến',
  'trên', 'dưới', 'làm', 'khi', 'như', 'một', 'hai', 'thuộc', 'nhóm', 'chương',
  'phần', 'khác', 'bằng', 'trong', 'cho', 'để', 'này', 'đó', 'được', 'bị', 'theo',
  'mọi', 'tất', 'cả', 'sản', 'phẩm', 'hàng', 'hóa', 'hoá', 'vật', 'liệu', 'chất',
  'mặt', 'tương', 'tự', 'kể', 'thành', 'dạng',
]);

const CUM_CHUNG = new Set([
  'hàng hóa', 'hàng hoá', 'sản phẩm', 'sản phẩm khác', 'các sản phẩm khác',
  'mặt hàng khác', 'các loại khác', 'vật liệu khác', 'vật liệu thực vật khác',
  'chế phẩm khác', 'bộ phận khác', 'dược phẩm', 'thực phẩm', 'hỗn hợp',
]);

const THUAT_NGU_CHUNG = new Set([
  'sản phẩm', 'hàng hóa', 'hàng hoá', 'vật liệu', 'phân loại', 'bộ phận',
  'hỗn hợp', 'nguyên liệu', 'chất', 'loại khác', 'chế phẩm', 'thành phẩm',
]);

let CHI_MUC = null;

function chuanChu(s) {
  return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
}

function tachTuCoNghia(s) {
  return chuanChu(s)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !TU_DUNG.has(t));
}

function coCumRanhGioi(vanBanThuong, cumThuong) {
  if (!vanBanThuong || !cumThuong) return -1;
  let vt = 0;
  while (vt <= vanBanThuong.length - cumThuong.length) {
    const i = vanBanThuong.indexOf(cumThuong, vt);
    if (i < 0) return -1;
    const truoc = i === 0 ? '' : vanBanThuong[i - 1];
    const sau = i + cumThuong.length >= vanBanThuong.length ? '' : vanBanThuong[i + cumThuong.length];
    const okTruoc = !truoc || !/[\p{L}\p{N}]/u.test(truoc);
    const okSau = !sau || !/[\p{L}\p{N}]/u.test(sau);
    if (okTruoc && okSau) {
      const doanTruoc = vanBanThuong.slice(Math.max(0, i - 16), i);
      if (!RE_PHU_DINH_TRUOC.test(doanTruoc)) return i;
    }
    vt = i + 1;
  }
  return -1;
}

function rutCumDoiTuong(vanBan, { choPhepTachPhay = false } = {}) {
  let s = chuanChu(vanBan)
    .replace(RE_DAU_MUC, '')
    .replace(RE_CAU_DAN_LOAI, '')
    .replace(RE_CHU_SO_NHOM_CHUONG, ' ')
    .replace(RE_THUOC_NHOM_CUOI, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return [];
  const boTach = choPhepTachPhay ? /[;,.]|\s+hoặc\s+/iu : /[;]|\s+hoặc\s+/iu;
  const ra = [];
  const da = new Set();
  for (const phan of s.split(boTach)) {
    let p = phan
      .replace(RE_THUOC_NHOM_CUOI, '')
      .replace(/^[,.\s-]+|[,.\s;:-]+$/g, '')
      .replace(RE_TIEN_TO_CHUNG, '')
      .trim()
      .toLowerCase();
    if (p.length < 6 || CUM_CHUNG.has(p)) continue;
    const tu = tachTuCoNghia(p);
    if (tu.length < 2) continue;
    if (!da.has(p)) {
      da.add(p);
      ra.push({ cum: p, tu });
    }
  }
  return ra;
}

function lamSachThuatNgu(raw) {
  let s = chuanChu(raw)
    .replace(/\([^)]{0,100}\)/g, ' ')
    .replace(/^(?:phạm vi|khái niệm|định nghĩa|thuật ngữ|sản phẩm)\s+/iu, '')
    .replace(/['"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (s.length < 4 || THUAT_NGU_CHUNG.has(s)) return null;
  const tu = s.split(/\s+/).filter(Boolean);
  if (tu.length > 6 || (tu.length === 1 && s.length < 5)) return null;
  return s;
}

function danhSachChuongTuGoc(goc) {
  const mCh = /^chuong:(\d{2})$/.exec(goc);
  if (mCh) return (mCh[1] === '77' || mCh[1] === '98') ? [] : [mCh[1]];
  const mPh = /^phan:([IVX]+)$/.exec(goc);
  if (mPh) return (PHAN_SANG_CHUONG[mPh[1]] || []).filter((c) => c !== '77' && c !== '98');
  return [];
}

function chiMucLuatChuong() {
  if (CHI_MUC) return CHI_MUC;
  const theoGocNut = new Map();
  for (const e of napNghiaCanh(GOC_LUAT).canh) {
    if (e.trangThai !== 'KHOP' || e.loai !== 'LOAI_SANG') continue;
    const mGoc = RE_CG_GOC.exec(String(e.tu || ''));
    if (!mGoc) continue;
    const goc = mGoc[1];
    const nut = idGon(e.tu);
    const khoa = `${goc}\u0000${nut}`;
    let muc = theoGocNut.get(khoa);
    if (!muc) {
      muc = { goc, nut, tu: e.tu, denSet: new Set(), dkList: [] };
      theoGocNut.set(khoa, muc);
    }
    if (e.den) muc.denSet.add(String(e.den));
    if (e.dieuKien && !muc.dkList.includes(e.dieuKien)) muc.dkList.push(e.dieuKien);
  }

  const loaiSangTheoChuong = new Map();
  const nutDaCoTheoChuong = new Map();
  const themMenhDe = (ma2, md) => {
    if (!loaiSangTheoChuong.has(ma2)) loaiSangTheoChuong.set(ma2, []);
    if (!nutDaCoTheoChuong.has(ma2)) nutDaCoTheoChuong.set(ma2, new Set());
    if (nutDaCoTheoChuong.get(ma2).has(md.idCau)) return;
    nutDaCoTheoChuong.get(ma2).add(md.idCau);
    loaiSangTheoChuong.get(ma2).push(md);
  };

  for (const muc of theoGocNut.values()) {
    const dsChuongGoc = danhSachChuongTuGoc(muc.goc);
    if (!dsChuongGoc.length) continue;
    const vanBan = chuanChu(chu(muc.nut) || chu(muc.tu) || '');
    if (!vanBan) continue;
    const cauDanId = cauDan(muc.tu);
    const vanBanDan = cauDanId ? chuanChu(chu(cauDanId) || '') : '';
    const hopChu = `${vanBanDan} ${vanBan}`.trim();
    const coDieuKien = RE_DIEU_KIEN.test(vanBan);
    const laLoaiTruToanChuong = RE_LOAI_TOAN_CHUONG.test(hopChu) && !coDieuKien;

    for (const ma2 of dsChuongGoc) {
      const dichNhom = [];
      const dichChuong = [];
      for (const den of muc.denSet) {
        const mBieu = /^bieu:(\d{4})/.exec(den);
        if (mBieu) {
          const m4 = mBieu[1];
          if (m4.slice(0, 2) !== ma2 && !m4.startsWith('77') && thongTinNutBieu(m4) && !dichNhom.includes(m4)) {
            dichNhom.push(m4);
          }
          continue;
        }
        const mCh = /^chuong:(\d{2})$/.exec(den);
        if (mCh) {
          const c2 = mCh[1];
          if (c2 !== ma2 && c2 !== '77' && !dichChuong.includes(c2)) dichChuong.push(c2);
          continue;
        }
        const mPh = /^phan:([IVX]+)$/.exec(den);
        if (mPh) {
          for (const c2 of PHAN_SANG_CHUONG[mPh[1]] || []) {
            if (c2 !== ma2 && c2 !== '77' && !dichChuong.includes(c2)) dichChuong.push(c2);
          }
        }
      }
      if (!dichNhom.length && !dichChuong.length) continue;
      const cumBac = laLoaiTruToanChuong ? rutCumDoiTuong(vanBan, { choPhepTachPhay: false }) : [];
      const cumKhop = rutCumDoiTuong(vanBan, { choPhepTachPhay: true });
      if (!cumBac.length && !cumKhop.length) continue;
      themMenhDe(ma2, {
        ma2,
        idCau: muc.nut,
        vanBan,
        coDieuKien,
        laLoaiTruToanChuong,
        dichNhom,
        dichChuong,
        cumBac,
        cumKhop,
      });
    }
  }

  const dinhNghiaTheoChuong = new Map();
  const toanCuc = { toanCuc: true }; // quét mọi chương một lần để dựng bảng định nghĩa: trên Cloudflare là bảng dựng sẵn
  if (khoTep.coTep('ho-so-ma/doc-mot-lan', DOC_MOT_LAN, toanCuc)) {
    for (const ma2 of khoTep.lietKe('ho-so-ma/doc-mot-lan', DOC_MOT_LAN, toanCuc).filter((f) => /^\d{2}$/.test(f) && f !== '77').sort()) {
      const tep = path.join(DOC_MOT_LAN, ma2, 'chuong.json');
      const rel = `ho-so-ma/doc-mot-lan/${ma2}/chuong.json`;
      if (!khoTep.coTep(rel, tep, toanCuc)) continue;
      let j = null;
      try { j = JSON.parse(khoTep.docTep(rel, tep, toanCuc)); } catch { j = null; }
      if (!j) continue;
      const dsDn = [];
      const daDn = new Set();
      for (const d of j.dinhNghia || []) {
        const cc = Array.isArray(d.canCu) ? d.canCu.find((c) => c && c.idCau && /:(?:cg|cgpn):/.test(c.idCau) && c.trich) : null;
        if (!cc) continue;
        const thuatNgu = lamSachThuatNgu(d.thuatNgu);
        if (!thuatNgu || daDn.has(thuatNgu)) continue;
        daDn.add(thuatNgu);
        dsDn.push({
          ma2,
          thuatNgu,
          cau: cc.idCau,
          trich: chuanChu(cc.trich),
        });
      }
      if (dsDn.length) dinhNghiaTheoChuong.set(ma2, dsDn);

      for (const lt of j.loaiTru || []) {
        if (!lt || !lt.dich) continue;
        const cc = Array.isArray(lt.canCu) ? lt.canCu.find((c) => c && c.idCau && /:(?:cg|cgpn):/.test(c.idCau) && c.trich) : null;
        if (!cc) continue;
        const dichNhom = [];
        const dichChuong = [];
        const mBieu = /^(?:bieu|nhom):(\d{4})/.exec(String(lt.dich));
        const mCh = /^chuong:(\d{2})$/.exec(String(lt.dich));
        if (mBieu && mBieu[1].slice(0, 2) !== ma2 && !mBieu[1].startsWith('77') && thongTinNutBieu(mBieu[1])) {
          dichNhom.push(mBieu[1]);
        } else if (mCh && mCh[1] !== ma2 && mCh[1] !== '77') {
          dichChuong.push(mCh[1]);
        }
        if (!dichNhom.length && !dichChuong.length) continue;
        const vanBan = chuanChu(cc.trich);
        const cumKhop = rutCumDoiTuong(lt.moTa || vanBan, { choPhepTachPhay: true });
        if (!cumKhop.length) continue;
        themMenhDe(ma2, {
          ma2,
          idCau: idGon(cc.idCau),
          vanBan,
          coDieuKien: true,
          laLoaiTruToanChuong: false,
          dichNhom,
          dichChuong,
          cumBac: [],
          cumKhop,
        });
      }
    }
  }

  CHI_MUC = { loaiSangTheoChuong, dinhNghiaTheoChuong };
  return CHI_MUC;
}

function khopCumTrongMoTa(cumObj, moTaThuong, tapTuMoTa) {
  if (coCumRanhGioi(moTaThuong, cumObj.cum) >= 0) return true;
  if (cumObj.tu.length < 4) return false;
  let dem = 0;
  for (const t of cumObj.tu) {
    if (!tapTuMoTa.has(t)) continue;
    const vt = moTaThuong.indexOf(t);
    if (vt > 0 && RE_PHU_DINH_TRUOC.test(moTaThuong.slice(Math.max(0, vt - 16), vt))) return false;
    dem += 1;
  }
  return dem >= 3 && (dem * 4 >= cumObj.tu.length * 3);
}

/**
 * Soi mệnh đề loại trừ và định nghĩa pháp lý cấp Chương 2 số.
 * Tất định, không gọi LLM, không sửa nhóm đã có trong lưới.
 */
function soiLuatChuong({
  moTa = '',
  banChat = {},
  chuongGiu = [],
  luoiNhom = [],
  thuTuDoc = [],
  choPhepChuong98 = false,
  hoSo = null,
} = {}) {
  const T = chuanChu(moTa).slice(0, 2000).toLowerCase();
  if (T.length < 3) return { chuongThem: [], nhomThem: [], chuongBiBac: [], canhBaoChuong: [] };

  const cm = chiMucLuatChuong();
  const tapTuMoTa = new Set(tachTuCoNghia(T));
  const tenChinh = chuanChu(banChat && banChat.tenChinh).toLowerCase();
  const laBoPhan = Boolean(banChat && banChat.laBoPhan);

  const chuongDaCo = new Set((chuongGiu || []).map((c) => (typeof c === 'string' ? c : c && c.ma2)).filter(Boolean));
  const nhomDaCo = new Set(luoiNhom || []);
  const chuongCoNhom = new Set([...nhomDaCo].map((m) => m.slice(0, 2)));

  const chuongThem = [];
  const chuongThemSet = new Set();
  const nhomThem = [];
  const nhomThemSet = new Set();
  const chuongBiBac = [];

  const MAX_CHUONG_THEM = 4;
  const MAX_NHOM_THEM = 8;
  const MAX_CANH_BAO = 4;

  const danhSachChuongXet = (chuongGiu || [])
    .slice(0, 10)
    .map((c) => (typeof c === 'string' ? c : c && c.ma2))
    .filter((ma2) => ma2 && (choPhepChuong98 || ma2 !== '98'));

  let bangHoSoNhom = null;
  const layNhomHoSoTheoChuong = (ma2) => {
    if (!hoSo || typeof hoSo.chamNhom !== 'function') return [];
    if (!bangHoSoNhom) {
      bangHoSoNhom = new Map();
      for (const x of hoSo.chamNhom(T, 200) || []) {
        const c = x.ma4.slice(0, 2);
        if (!bangHoSoNhom.has(c)) bangHoSoNhom.set(c, []);
        bangHoSoNhom.get(c).push(x.ma4);
      }
    }
    return (bangHoSoNhom.get(ma2) || []).slice(0, 2);
  };

  for (const ma2 of danhSachChuongXet) {
    const dsMd = cm.loaiSangTheoChuong.get(ma2) || [];
    for (const md of dsMd) {
      const dsDichNhom = md.dichNhom.filter((m4) => choPhepChuong98 || !m4.startsWith('98'));
      const dsDichChuong = md.dichChuong.filter((c2) => choPhepChuong98 || c2 !== '98');
      if (!dsDichNhom.length && !dsDichChuong.length) continue;

      let daKhop = false;
      for (const cumObj of md.cumKhop) {
        if (khopCumTrongMoTa(cumObj, T, tapTuMoTa)) { daKhop = true; break; }
      }
      if (!daKhop) continue;

      for (const m4 of dsDichNhom.slice(0, 3)) {
        if (nhomThem.length >= MAX_NHOM_THEM) break;
        if (!nhomDaCo.has(m4) && !nhomThemSet.has(m4)) {
          nhomThemSet.add(m4);
          nhomThem.push({ ma4: m4, cau: md.idCau, tuChuong: ma2 });
        }
      }
      for (const c2 of dsDichChuong) {
        if (chuongThem.length < MAX_CHUONG_THEM && !chuongDaCo.has(c2) && !chuongThemSet.has(c2)) {
          chuongThemSet.add(c2);
          chuongThem.push({ ma2: c2, cau: md.idCau, tuChuong: ma2 });
        }
        if (!dsDichNhom.length && nhomThem.length < MAX_NHOM_THEM) {
          for (const m4 of layNhomHoSoTheoChuong(c2)) {
            if (nhomThem.length >= MAX_NHOM_THEM) break;
            if (!nhomDaCo.has(m4) && !nhomThemSet.has(m4)) {
              nhomThemSet.add(m4);
              nhomThem.push({ ma4: m4, cau: md.idCau, tuChuong: ma2 });
            }
          }
        }
      }

      if (md.laLoaiTruToanChuong && !chuongCoNhom.has(ma2) && !laBoPhan && tenChinh && !RE_PHU_DINH_TEN_CHINH.test(tenChinh)) {
        const dichCoTrongLuoi = dsDichNhom.some((m4) => nhomDaCo.has(m4) || nhomThemSet.has(m4))
          || dsDichChuong.some((c2) => chuongDaCo.has(c2) || chuongThemSet.has(c2) || chuongCoNhom.has(c2));
        if (dichCoTrongLuoi && !chuongBiBac.some((x) => x.ma2 === ma2)) {
          const khopBac = md.cumBac.some((c) => {
            const vt = coCumRanhGioi(tenChinh, c.cum);
            if (vt < 0) return false;
            if (vt > 0 && RE_SAU_BO_PHAN.test(tenChinh.slice(Math.max(0, vt - 12), vt))) return false;
            return tenChinh.length <= c.cum.length + 24;
          });
          if (khopBac) {
            const dich = dsDichNhom[0] ? `bieu:${dsDichNhom[0]}` : `chuong:${dsDichChuong[0]}`;
            chuongBiBac.push({ ma2, lyDo: 'LOAI_TRU_CHU_GIAI', cau: md.idCau, dich });
          }
        }
      }
    }
  }

  const canhBaoChuong = canhBaoLuatChuong({
    moTa: T,
    chuongGiu,
    thuTuDoc,
    choPhepChuong98,
  });

  return { chuongThem, nhomThem, chuongBiBac, canhBaoChuong };
}

/**
 * Sinh cảnh báo/câu hỏi cấp chương (loại trừ có điều kiện và định nghĩa pháp lý) trên tối đa 5 chương đầu.
 * Không dùng khoá questionVi (tuân thủ L2).
 */
function canhBaoLuatChuong({
  moTa = '',
  chuongGiu = [],
  thuTuDoc = [],
  choPhepChuong98 = false,
} = {}) {
  const T = chuanChu(moTa).slice(0, 2000).toLowerCase();
  if (T.length < 3) return [];

  const cm = chiMucLuatChuong();
  const tapTuMoTa = new Set(tachTuCoNghia(T));
  const MAX_CANH_BAO = 4;
  const canhBaoChuong = [];
  const canhBaoSet = new Set();

  const chuongCanhBaoUuTien = [];
  for (const m4 of (thuTuDoc || []).slice(0, 5)) {
    const c2 = String(m4 || '').slice(0, 2);
    if (c2 && (choPhepChuong98 || c2 !== '98') && !chuongCanhBaoUuTien.includes(c2)) chuongCanhBaoUuTien.push(c2);
  }
  for (const c of (chuongGiu || []).slice(0, 10)) {
    if (chuongCanhBaoUuTien.length >= 5) break;
    const c2 = typeof c === 'string' ? c : c && c.ma2;
    if (c2 && (choPhepChuong98 || c2 !== '98') && !chuongCanhBaoUuTien.includes(c2)) chuongCanhBaoUuTien.push(c2);
  }

  const themCanhBao = (muc) => {
    if (canhBaoChuong.length >= MAX_CANH_BAO) return;
    const khoa = `${muc.chuong}\u0000${muc.cau}`;
    if (canhBaoSet.has(khoa)) return;
    canhBaoSet.add(khoa);
    canhBaoChuong.push(muc);
  };

  for (const ma2 of chuongCanhBaoUuTien) {
    if (canhBaoChuong.length >= MAX_CANH_BAO) break;
    for (const md of cm.loaiSangTheoChuong.get(ma2) || []) {
      if (canhBaoChuong.length >= MAX_CANH_BAO) break;
      if (!md.coDieuKien) continue;
      if (!md.cumKhop.some((c) => khopCumTrongMoTa(c, T, tapTuMoTa))) continue;
      const dsDichNhom = md.dichNhom.filter((m4) => choPhepChuong98 || !m4.startsWith('98'));
      const dsDichChuong = md.dichChuong.filter((c2) => choPhepChuong98 || c2 !== '98');
      const dich = dsDichNhom[0] ? `bieu:${dsDichNhom[0]}` : (dsDichChuong[0] ? `chuong:${dsDichChuong[0]}` : null);
      if (!dich) continue;
      themCanhBao({
        loai: 'LOAI_TRU_CO_DIEU_KIEN',
        chuong: ma2,
        dich,
        cau: md.idCau,
        trich: md.vanBan.slice(0, 140),
        cauHoi: `Kiểm tra điều kiện loại trừ Chương ${ma2} sang ${dich} (${md.idCau}).`,
      });
    }
    for (const dn of cm.dinhNghiaTheoChuong.get(ma2) || []) {
      if (canhBaoChuong.length >= MAX_CANH_BAO) break;
      if (coCumRanhGioi(T, dn.thuatNgu) < 0) continue;
      themCanhBao({
        loai: 'DINH_NGHIA_PHAP_LY',
        chuong: ma2,
        thuatNgu: dn.thuatNgu,
        cau: dn.cau,
        trich: dn.trich.slice(0, 140),
        cauHoi: `Đối chiếu định nghĩa pháp lý "${dn.thuatNgu}" của Chương ${ma2} (${dn.cau}).`,
      });
    }
  }

  return canhBaoChuong;
}

function datLai() { CHI_MUC = null; }

module.exports = {
  chiMucLuatChuong,
  soiLuatChuong,
  canhBaoLuatChuong,
  rutCumDoiTuong,
  lamSachThuatNgu,
  datLai,
};
