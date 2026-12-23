#!/usr/bin/env node
/**
 * Thước đo đơn vị S11 (ADR-0023 mục "Thử trước khi cuốn chiếu"). Tất định, 0 LLM. In số đo, không ghi tệp.
 *
 *   node scripts/ban-chat/do-thong-bao.mjs                 5 nhóm thử: 3004 2106 3926 8517 3824
 *   node scripts/ban-chat/do-thong-bao.mjs 0303 7208       các nhóm chỉ định
 *
 * Phần A — tách thông báo ban hành từ mốc 01/12/2022 theo nét (kho data/luat-goc/thong-bao.jsonl).
 * Phần B — chạy luật dừng (bật công tắc trong tiến trình đo) trên kho tiền lệ thật data/precedents.json: lấy mô tả của từng
 *          thông báo mới làm "hàng của khách" với mã của chính nó, xem kho có thông báo khác trùng mô tả mà khác mã không.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { GOC } from '../lib-luat.mjs';
import { dungTheChoNhom } from './kho-the.mjs';

const require = createRequire(import.meta.url);
const { tachThongBao } = require('../../lib/ban-chat/tach-thong-bao.js');
const { trucNhomDung, MOC_DANH_MUC } = require('../../lib/ban-chat/luat-dung-thong-bao.js');
const { napBangTruc } = require('../../lib/ban-chat/bang-truc.js');
const { nuaCuaSo } = require('../../lib/tri-thuc/chia-doi-tb-tchq.js');
const TL = require('../../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');

const NHOM_THU = ['3004', '2106', '3926', '8517', '3824'];
const nhomDo = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x));
const cacNhom = nhomDo.length ? nhomDo : NHOM_THU;
const { bang } = napBangTruc();
const CAC_NET = bang.net.map((n) => n.id);
const docJsonl = (tep) => fs.readFileSync(path.join(GOC, tep), 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));

// ---------- Phần A ----------
const thongBao = docJsonl('data/luat-goc/thong-bao.jsonl').filter((t) => t.ngay && t.ngay >= MOC_DANH_MUC);
console.log(`## A. Tách thông báo theo nét (thông báo ban hành từ ${MOC_DANH_MUC}; kho luật gốc có ${thongBao.length} bản)`);
console.log('');
console.log('| Nhóm | Thông báo | Nửa đúc / nửa thử | Có chia mục | Nét nhóm dùng | Đủ chữ cho mọi nét nhóm dùng | Đủ giá trị tất định cho mọi trục nhóm dùng | Mã kết luận có dòng trong sổ tay |');
console.log('|---|---|---|---|---|---|---|---|');
const tong = { tb: 0, muc: 0, duNet: 0, duTruc: 0, coDong: 0 };
const theoNet = Object.fromEntries(CAC_NET.map((n) => [n, { can: 0, co: 0 }]));
for (const nhom of cacNhom) {
  const the = dungTheChoNhom(nhom);
  if (!the) { console.log(`| ${nhom} | chưa có sổ tay | | | | | | |`); continue; }
  const soTay = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'so-tay', `${nhom}.json`), 'utf8'));
  const maTrongSoTay = new Set((soTay.dong8 || []).map((d) => String(d.hs || '')));
  const netDung = CAC_NET.filter((n) => the.net[n].trangThai === 'CO');
  const trucDung = trucNhomDung(the);
  const ds = thongBao.filter((t) => String(t.maLucBanHanh || '').startsWith(nhom));
  let duc = 0; let thu = 0; let muc = 0; let duNet = 0; let duTruc = 0; let coDong = 0;
  for (const t of ds) {
    if (nuaCuaSo(t.so) === 'THU') thu += 1; else duc += 1;
    const r = tachThongBao(t.nguyenVan, { chuong: nhom.slice(0, 2) });
    if (r.coNhanMuc) muc += 1;
    for (const n of netDung) { theoNet[n].can += 1; if (r.net[n].coChu) theoNet[n].co += 1; }
    if (netDung.every((n) => r.net[n].coChu)) duNet += 1;
    if (trucDung.length && trucDung.every((id) => { const o = r.net[id.split('.')[0]].truc[id]; return o && (o.cum.length || o.so.length); })) duTruc += 1;
    if (maTrongSoTay.has(String(t.maLucBanHanh))) coDong += 1;
  }
  tong.tb += ds.length; tong.muc += muc; tong.duNet += duNet; tong.duTruc += duTruc; tong.coDong += coDong;
  console.log(`| ${nhom} | ${ds.length} | ${duc} / ${thu} | ${muc} | ${netDung.length} (${netDung.join(', ')}) | ${duNet} | ${duTruc} | ${coDong} |`);
}
console.log(`| **Cộng** | ${tong.tb} | | ${tong.muc} | | ${tong.duNet} | ${tong.duTruc} | ${tong.coDong} |`);
console.log('');
console.log('Theo từng nét (mẫu số: số thông báo thuộc nhóm có dùng nét đó):');
for (const n of CAC_NET) console.log(`- ${bang.net.find((x) => x.id === n).ten}: ${theoNet[n].co} / ${theoNet[n].can} thông báo có chữ`);
console.log('');
console.log('Khớp hay lệch sổ tay: CHƯA ĐO. Muốn biết phải gán từng điều kiện của sổ tay theo chữ thông báo (hai phiếu đọc, ADR-0007 mục 5).');

// ---------- Phần B ----------
process.env.HS_THE_BAN_CHAT = 'tb-moi-bat-soat';
const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'precedents.json'), 'utf8'));
const muc = [];
for (const [k, arr] of Object.entries(kho)) {
  if (!Array.isArray(arr)) continue;
  for (const it of arr) {
    const ma = String(it.hsCode || it.hs || k).replace(/\D/g, '');
    if (typeof it.issuedDate === 'string' && it.issuedDate >= MOC_DANH_MUC && it.productName && ma.length === 8) muc.push({ ma, ten: it.productName });
  }
}
const dem = (ds) => {
  const r = { xet: ds.length, coLech: 0, batSoat: 0, canhBao: 0, lechBiThay: 0, lechMoiCung: 0, lechMoiChuaRo: 0, lechMoiKhac: 0, lechCu: 0, lechKhongNgay: 0, khopBiThay: 0 };
  for (const x of ds) {
    const kq = TL.traDoiChieuTienLeCuoi(x.ma, { tenHang: x.ten });
    if (!kq.theoDoMoi) continue;
    r.coLech += 1;
    if (kq.theoDoMoi.mucCaoNhat === 'BAT_SOAT_TB_MOI') r.batSoat += 1; else r.canhBao += 1;
    if (kq.theoDoMoi.khopDaBiThay.length) r.khopBiThay += 1;
    for (const d of kq.theoDoMoi.danhSach) {
      if (d.thayBoi) r.lechBiThay += 1;
      else if (d.doMoi === 'CU') r.lechCu += 1; else if (d.doMoi === 'KHONG_RO_NGAY') r.lechKhongNgay += 1;
      else if (d.matHang === 'CUNG') r.lechMoiCung += 1; else if (d.matHang === 'KHAC') r.lechMoiKhac += 1; else r.lechMoiChuaRo += 1;
    }
  }
  return r;
};
console.log('');
console.log(`## B. Luật dừng chạy trên kho tiền lệ thật (thông báo ban hành từ ${MOC_DANH_MUC}, mã 8 số: ${muc.length} mục)`);
console.log('');
console.log('| Phạm vi | Mục xét | Có thông báo khác trùng mô tả, khác mã | Mức bắt soát (mới, cùng mặt hàng) | Mức cảnh báo | Thông báo lệch: đã bị thay thế / mới cùng / mới chưa rõ / mới khác / trước mốc / không rõ ngày | Mã đang khớp một thông báo đã bị thay thế |');
console.log('|---|---|---|---|---|---|---|');
const dong = (ten, r) => console.log(`| ${ten} | ${r.xet} | ${r.coLech} | ${r.batSoat} | ${r.canhBao} | ${r.lechBiThay} / ${r.lechMoiCung} / ${r.lechMoiChuaRo} / ${r.lechMoiKhac} / ${r.lechCu} / ${r.lechKhongNgay} | ${r.khopBiThay} |`);
for (const nhom of cacNhom) dong(nhom, dem(muc.filter((x) => x.ma.startsWith(nhom))));
dong('Toàn kho', dem(muc));
