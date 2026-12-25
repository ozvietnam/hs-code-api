// lib/ban-chat/bang-truc.js — đọc bảng trục bản chất 5 nét và bảng ánh xạ tên dữ kiện → trục (ADR-0023 mục 3).
// Mô-đun chỉ đọc hai tệp data/ban-chat/*.json; không mạng, không LLM. Chưa nối vào đường khách.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const GOC = path.join(__dirname, '..', '..', 'data', 'ban-chat');
const CHUA_XEP = 'CHUA_XEP';

let _bang = null;
/** Nạp bảng trục và bảng ánh xạ (lần đầu), dựng chỉ mục. */
function napBangTruc() {
  if (_bang) return _bang;
  const bang = JSON.parse(fs.readFileSync(path.join(GOC, 'bang-truc.json'), 'utf8'));
  const anhXa = JSON.parse(fs.readFileSync(path.join(GOC, 'anh-xa-du-kien.json'), 'utf8'));
  const truc = new Map();
  for (const t of bang.truc) truc.set(t.id, { ...t, loai: 'TRUC' });
  for (const t of bang.ngoaiThuoc) truc.set(t.id, { ...t, net: null, loai: 'NGOAI_THUOC' });
  truc.set(CHUA_XEP, { ...bang.chuaXep, net: null, loai: 'CHUA_XEP' });
  _bang = { bang, anhXa, truc, net: new Map(bang.net.map((n) => [n.id, n])) };
  return _bang;
}
/** Bỏ bảng trong RAM (dùng cho test). */
let _xacNhan = null;
let _xacNhanCo = null;
const docKhoaGhiTay = (khoa) => {
  const x = JSON.parse(fs.readFileSync(path.join(GOC, 'ghi-de-tay.json'), 'utf8'))[khoa];
  return x && typeof x === 'object' && !Array.isArray(x) ? x : {};
};
/**
 * Lời người soát xác nhận "nhóm không dùng nét này" (ghi-de-tay.json, khoá xacNhanKhongDung). Máy và AI không ghi vào đây.
 * @returns {Record<string, Record<string, {nguoiSoat:string, ngay:string}>>} khoá ngoài là mã nhóm 4 số, khoá trong là id nét
 */
function napXacNhanKhongDung() {
  if (!_xacNhan) _xacNhan = docKhoaGhiTay('xacNhanKhongDung');
  return _xacNhan;
}
/**
 * Lời người soát nêu "nhóm CÓ dùng nét này, máy sót" (khoá xacNhanCoDung). Máy và AI không ghi vào đây.
 * @returns {Record<string, Record<string, {truc:string, ma:string, trich:string, nguoiSoat:string, ngay:string}>>}
 */
function napXacNhanCoDung() {
  if (!_xacNhanCo) _xacNhanCo = docKhoaGhiTay('xacNhanCoDung');
  return _xacNhanCo;
}

function datLai() { _bang = null; _xacNhan = null; _xacNhanCo = null; }

/**
 * Trục của một tên dữ kiện theo bảng đã ghi.
 * @returns {{truc:string, net:string|null, cach:string, nguonLoai:string}|null} null khi tên chưa khai trong bảng
 */
function trucCuaDuKien(ten) {
  const { anhXa, truc } = napBangTruc();
  const dong = Object.prototype.hasOwnProperty.call(anhXa.anhXa, ten) ? anhXa.anhXa[ten] : null;
  if (!dong) return null;
  const [id, cach, nguonLoai] = dong;
  const t = truc.get(id);
  return { truc: id, net: t ? t.net : null, cach, nguonLoai };
}

/** Ô nét do hai mô hình tại chỗ cùng thấy và đã được đọc lại (data/ban-chat/net-hai-phieu.json). Hỏng tệp thì coi như không có ô nào. */
function napNetHaiPhieu() {
  try {
    const o = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ban-chat', 'net-hai-phieu.json'), 'utf8'));
    return o && o.o && typeof o.o === 'object' ? o.o : {};
  } catch { return {}; }
}

module.exports = { napBangTruc, napNetHaiPhieu, napXacNhanKhongDung, napXacNhanCoDung, datLai, trucCuaDuKien, CHUA_XEP };
