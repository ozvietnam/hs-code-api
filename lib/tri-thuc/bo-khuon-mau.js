// lib/tri-thuc/bo-khuon-mau.js — Bỏ chữ khuôn mẫu hành chính khỏi câu tìm và hồ sơ TB_NUA_DUC (#3114, Việc 1).
//
// Mặc định KHÔNG tự chạy: chỉ chạy khi người gọi bật tùy chọn boKhuonMau === true (--bo-khuon-mau).
// Đọc danh sách cụm duy nhất từ data/tri-thuc/khuon-mau-hanh-chinh.json (tạo bởi scripts/dung-khuon-mau-hanh-chinh.mjs).
// Dùng quét tuyến tính O(N) theo token để tuân thủ quy tắc 6b (< 2 giây với 40.000 từ lặp).
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const TEP_KHUON_MAU = path.join(__dirname, '..', '..', 'data', 'tri-thuc', 'khuon-mau-hanh-chinh.json');
const RE_TOKEN = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu;
const RE_KHOANG_NOI_CUM = /^[\s,]+$/u;
const RE_CO_CHU = /\p{L}{2,}/u;
const RE_DAU_MUC_TRUOC = /(?:^|[.;:\n\r|])\s*(?:[-+•*]\s*)?(?:\d{1,2}\.\s*)?$/u;
const RE_DAU_PHAN_CACH_NHAN = /^[^\S\r\n]*(?::|–|—|-\s+)[^\S\r\n]*/u;
const RE_DAU_HAI_CHAM_NGAN = /^[^\S\r\n]*:[^\S\r\n]*/u;
const RE_CO_DAU_TACH_BAN_CHAT = /\s[-–—]\s|:\s/;

let BO_NHO = null;

/** Đọc và lập chỉ mục cụm khuôn mẫu theo từ đầu tiên (dài hơn xếp trước). */
function docBangKhuonMau(tep = TEP_KHUON_MAU) {
  if (BO_NHO && tep === TEP_KHUON_MAU) return BO_NHO;
  const duLieu = JSON.parse(fs.readFileSync(tep, 'utf8'));
  const theoTuDau = new Map();
  for (const muc of duLieu.danhSachCum || []) {
    const tu = String(muc.cum || '').normalize('NFC').toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (tu.length < 2) continue;
    const dau = tu[0];
    if (!theoTuDau.has(dau)) theoTuDau.set(dau, []);
    theoTuDau.get(dau).push({
      cum: tu.join(' '),
      tu,
      doDai: tu.length,
      cheDoXoa: muc.cheDoXoa === 'NHAN_TRUONG' ? 'NHAN_TRUONG' : 'MOI_VI_TRI',
    });
  }
  for (const ds of theoTuDau.values()) {
    ds.sort((a, b) => (b.doDai - a.doDai) || (b.cum.length - a.cum.length));
  }
  const ketQua = { duLieu, theoTuDau };
  if (tep === TEP_KHUON_MAU) BO_NHO = ketQua;
  return ketQua;
}

function datLai() {
  BO_NHO = null;
}

function timRanhGioiXoa(vanBan, batDau, ketThuc, laNhanTruong, doDai) {
  const phanSau = vanBan.slice(ketThuc);
  const reSau = laNhanTruong && doDai <= 3 ? RE_DAU_HAI_CHAM_NGAN : RE_DAU_PHAN_CACH_NHAN;
  const khopSau = reSau.exec(phanSau);
  let cuoi = ketThuc;
  let coHaiCham = false;
  if (khopSau) {
    cuoi += khopSau[0].length;
    coHaiCham = khopSau[0].includes(':');
  } else if (laNhanTruong) {
    return null;
  } else {
    const phanSauNhe = /^[^\S\r\n]*[,.;]?[^\S\r\n]*/.exec(phanSau);
    if (phanSauNhe) cuoi += phanSauNhe[0].length;
  }

  let dau = batDau;
  const cuaSoTruoc = vanBan.slice(Math.max(0, batDau - 16), batDau);
  const khopDau = /(?:[-+•*]\s*)?(?:\d{1,2}\.\s*)?(?:[-+•*]\s*)?$/.exec(cuaSoTruoc);
  if (khopDau && khopDau[0]) {
    const truocNua = vanBan.slice(0, batDau - khopDau[0].length);
    if (RE_DAU_MUC_TRUOC.test(`${truocNua} `) || truocNua.trim() === '') {
      dau -= khopDau[0].length;
    }
  }
  return { dau, cuoi, coHaiCham };
}

/**
 * Bỏ chữ khuôn mẫu hành chính khỏi văn bản đầu vào, giữ nguyên phần nội dung hàng hoá.
 * Nếu sau khi bỏ chuỗi không còn đủ chữ có nghĩa (< 2 chữ cái liền), giữ nguyên bản gốc.
 */
function xoaKhuonMauHanhChinh(vanBan, opts = {}) {
  const goc = String(vanBan == null ? '' : vanBan).normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!goc) return '';
  const { theoTuDau } = opts.bang || docBangKhuonMau();

  const tokens = [];
  RE_TOKEN.lastIndex = 0;
  let m;
  while ((m = RE_TOKEN.exec(goc)) !== null) {
    tokens.push({
      tu: m[0].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  if (tokens.length < 2) return goc;

  const vungXoa = [];
  let i = 0;
  while (i < tokens.length) {
    const ungVien = theoTuDau.get(tokens[i].tu);
    if (!ungVien) {
      i += 1;
      continue;
    }
    let khop = null;
    for (const c of ungVien) {
      if (i + c.doDai > tokens.length) continue;
      let ok = true;
      for (let k = 1; k < c.doDai; k += 1) {
        if (tokens[i + k].tu !== c.tu[k]) {
          ok = false;
          break;
        }
        const khoangGiua = goc.slice(tokens[i + k - 1].end, tokens[i + k].start);
        if (!RE_KHOANG_NOI_CUM.test(khoangGiua)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const ranh = timRanhGioiXoa(goc, tokens[i].start, tokens[i + c.doDai - 1].end, c.cheDoXoa === 'NHAN_TRUONG', c.doDai);
      if (!ranh) continue;
      khop = { ranh, buocNhay: c.doDai };
      break;
    }
    if (khop) {
      vungXoa.push(khop.ranh);
      i += khop.buocNhay;
    } else {
      i += 1;
    }
  }

  if (!vungXoa.length) return goc;

  const vungGop = [];
  for (const r of vungXoa) {
    const cuoiGop = vungGop.length ? vungGop[vungGop.length - 1] : null;
    if (cuoiGop && r.dau <= cuoiGop.cuoi && /^[^\S\r\n]*(?:[-+•*]\s*)?(?:\d{1,2}\.\s*)?$/.test(goc.slice(cuoiGop.cuoi, r.dau))) {
      cuoiGop.cuoi = Math.max(cuoiGop.cuoi, r.cuoi);
      cuoiGop.coHaiCham = cuoiGop.coHaiCham || r.coHaiCham;
    } else {
      vungGop.push({ ...r });
    }
  }

  let ketQua = '';
  let conTro = 0;
  for (const { dau, cuoi, coHaiCham } of vungGop) {
    if (dau > conTro) ketQua += goc.slice(conTro, dau);
    else if (dau < conTro && ketQua.length) {
      const lech = conTro - dau;
      if (lech <= ketQua.length) ketQua = ketQua.slice(0, ketQua.length - lech);
    }
    if (cuoi > conTro) conTro = cuoi;
    if (coHaiCham && conTro < goc.length && /\.\s*$/.test(ketQua) && !RE_CO_DAU_TACH_BAN_CHAT.test(ketQua)) {
      ketQua = `${ketQua.replace(/\.\s*$/, '')} - `;
    } else if (ketQua && !/[\s.;:(\-/]$/.test(ketQua)) {
      ketQua += ' ';
    }
  }
  if (conTro < goc.length) ketQua += goc.slice(conTro);

  const sach = ketQua
    .replace(/\s*([,;:.])\s*(?:[,;:.]\s*)+/g, '$1 ')
    .replace(/^[\s,.;:–—-]+|[\s,;–—-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!RE_CO_CHU.test(sach)) return goc;
  return sach;
}

// Số đo trong tên hàng. Các bộ chấm chữ bỏ chữ số nên "30 x 40 cm" còn lại đúng chữ "cm", mà "cm" gặp nhiều nhất ở chú giải các nhóm
// giấy (4801, 4802, 4813): "thớt gỗ 30 x 40 cm" bị kéo khỏi 4419 (#3228). Số đo không nói hàng là gì; điều kiện theo số đo xét ở bậc sau.
const SO = '\\d[\\d.,]*';
// Không có "in" (đụng "Cà phê 3 in 1"), "k", "c", "f", "n" ("TV 4K", "Áo ngực 36C"), "MHz", "GHz" (chữ luật của 8517, 8525), "inch" (hay đi với phân số "1/2 inch").
const DON_VI = '(?:mm|cm|dm|km|m|kg|mg|g|gr|gsm|oz|lb|ml|cc|l|lít|lit|w|kw|v|kv|vdc|vac|a|ma|mah|ah|wh|kwh|hz|khz|hp|va|kva|kn|nm|pa|kpa|mpa|bar|psi|rpm|db|lm)[²³23]?(?:/\\p{L}{1,6}[²³23]?)?(?![\\p{L}\\p{M}\\p{N}])';
const RE_SO_DO = new RegExp(`(?<![\\p{L}\\p{N}.,/])[φø]?${SO}(?:(?:\\s*[x×*]\\s*${SO})+(?:\\s*${DON_VI})?|\\s*${DON_VI})(?:\\s*[x×*/]\\s*${SO}\\s*${DON_VI})*`, 'giu');
/** Bỏ số đo (kích thước, cân nặng, điện áp…) khỏi câu tìm. Con số không kèm đơn vị thì giữ. */
function boSoDo(vanBan) {
  return String(vanBan == null ? '' : vanBan).replace(RE_SO_DO, ' ').replace(/\s+/g, ' ').trim();
}

module.exports = {
  docBangKhuonMau,
  xoaKhuonMauHanhChinh,
  boSoDo,
  datLai,
  TEP_KHUON_MAU,
};
