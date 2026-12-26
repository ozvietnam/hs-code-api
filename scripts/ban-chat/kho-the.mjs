// scripts/ban-chat/kho-the.mjs — đọc tệp cho bộ dựng thẻ bản chất: sổ tay, tên nhóm (kho biểu), thông báo (kho tiền lệ).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { GOC } from "../lib-luat.mjs";

const require = createRequire(import.meta.url);
const { dungThe } = require("../../lib/ban-chat/the-ban-chat.js");
const { napXacNhanKhongDung, napXacNhanCoDung, napNetHaiPhieu } = require("../../lib/ban-chat/bang-truc.js");

const RE_TEP_NHOM = /^\d{4}\.json$/;
const THU_MUC = path.join(GOC, "data", "so-tay");
const docJsonl = (tep) => fs.readFileSync(path.join(GOC, tep), "utf8").split("\n").filter((x) => x.trim()).map((l) => JSON.parse(l));

let _ten = null; let _tb = null; let _dong = null;
// Lời người soát ở data/ban-chat/ghi-de-tay.json: nhóm không dùng nét này, hoặc có dùng mà máy sót.
export const xacNhanKhongDung = () => napXacNhanKhongDung();
export const xacNhanCoDung = () => napXacNhanCoDung();
let _hp = null;
export const netHaiPhieu = () => (_hp || (_hp = napNetHaiPhieu()));
function tenNhom() {
  if (_ten) return _ten;
  _ten = new Map();
  for (const n of docJsonl("data/luat-goc/bieu.jsonl")) {
    const m = /^bieu:(\d{4})$/.exec(n.id);
    if (m && n.loai === "TEN" && n.lop === "LUAT") _ten.set(m[1], { idNut: n.id, nguyenVan: n.nguyenVan });
  }
  return _ten;
}
// Tên phân nhóm (5, 6 số) và dòng thuế (7, 8 số) theo thứ tự trong biểu.
export function tenDong() {
  if (_dong) return _dong;
  _dong = new Map();
  for (const n of docJsonl("data/luat-goc/bieu.jsonl")) {
    const m = /^bieu:(\d{5,8})$/.exec(n.id);
    if (!m || n.loai !== "TEN" || n.lop !== "LUAT") continue;
    const nhom = m[1].slice(0, 4);
    if (!_dong.has(nhom)) _dong.set(nhom, []);
    _dong.get(nhom).push({ ma: m[1], nguyenVan: n.nguyenVan });
  }
  return _dong;
}
let _cg = null;
// Chú giải Chương, chú giải Phần và tên hàng trong biểu (lớp LUAT): id nút trong kho luật → nguyên văn.
function chuGiaiLuat() {
  if (!_cg) _cg = Object.fromEntries(["chuong", "phan", "bieu"].flatMap((t) => docJsonl(`data/luat-goc/${t}.jsonl`)).filter((n) => (n.loai === "CHU_GIAI" || (n.loai === "TEN" && n.id.startsWith("bieu:"))) && n.lop === "LUAT" && n.nguyenVan).map((n) => [n.id, n.nguyenVan]));
  return _cg;
}
function thongBao() {
  if (_tb) return _tb;
  _tb = new Map();
  for (const t of docJsonl("data/luat-goc/thong-bao.jsonl")) {
    const ma = String(t.maLucBanHanh || "").replace(/\D/g, "");
    if (ma.length < 4 || !t.ngay) continue;
    const nhom = ma.slice(0, 4);
    if (!_tb.has(nhom)) _tb.set(nhom, []);
    _tb.get(nhom).push({ so: t.so, ngay: t.ngay, ma });
  }
  return _tb;
}

export const cacNhom = () => fs.readdirSync(THU_MUC).filter((t) => RE_TEP_NHOM.test(t)).sort().map((t) => t.slice(0, 4));

export function dungTheChoNhom(nhom) {
  const tep = path.join(THU_MUC, `${nhom}.json`);
  if (!fs.existsSync(tep)) return null;
  return dungThe(nhom, JSON.parse(fs.readFileSync(tep, "utf8")), { thongBao: thongBao().get(nhom) || [], tenNhom: tenNhom().get(nhom) || null, tenDong: tenDong().get(nhom) || [], xacNhanKhongDung: xacNhanKhongDung()[nhom] || {}, xacNhanCoDung: xacNhanCoDung()[nhom] || {}, haiPhieu: netHaiPhieu()[nhom] || {}, chuGiai: chuGiaiLuat() });
}
