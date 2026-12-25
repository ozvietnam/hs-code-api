#!/usr/bin/env node
/**
 * scripts/ban-chat/phieu-xac-nhan-net.mjs — soạn PHIẾU cho người soát xác nhận nét (ADR-0023, hợp đồng S10 mục 5).
 * Tất định, 0 LLM. Máy chỉ soạn phiếu; máy KHÔNG ký thay. Lời xác nhận do người soát tự ghi vào
 * data/ban-chat/ghi-de-tay.json (khoá xacNhanKhongDung), kèm tên và ngày.
 *
 *   node scripts/ban-chat/phieu-xac-nhan-net.mjs 3926                in phiếu một nhóm
 *   node scripts/ban-chat/phieu-xac-nhan-net.mjs --ra-thu-muc=<thư mục> [nhóm ...]   ghi mỗi nhóm một tệp (mặc định 5 nhóm thử)
 *
 * Phiếu chỉ nêu những nét máy CHƯA THẤY trong sổ tay và trong tên nhóm. Với mỗi nét, phiếu chép nguyên văn tên nhóm và tên các
 * phân nhóm, dòng thuế của nhóm để người soát đọc chữ luật rồi chọn: nhóm không dùng nét đó, hay có dùng mà máy sót.
 * Không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GOC } from '../lib-luat.mjs';
import { dungTheChoNhom } from './kho-the.mjs';

const require = createRequire(import.meta.url);
const { napBangTruc } = require('../../lib/ban-chat/bang-truc.js');
const { tachThongBao } = require('../../lib/ban-chat/tach-thong-bao.js');
const { MOC_DANH_MUC } = require('../../lib/ban-chat/luat-dung-thong-bao.js');
const { nuaCuaSo } = require('../../lib/tri-thuc/chia-doi-tb-tchq.js');

export const NHOM_THU = ['3004', '2106', '3926', '8517', '3824'];
const gon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const mang = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v).filter((x) => x && typeof x === 'object') : []));
let _thongBao = null;
const thongBaoTuMoc = () => {
  if (!_thongBao) _thongBao = fs.readFileSync(path.join(GOC, 'data/luat-goc/thong-bao.jsonl'), 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l)).filter((t) => t.ngay && t.ngay >= MOC_DANH_MUC);
  return _thongBao;
};

/** Chữ luật của nhóm để người soát đọc: tên các phân nhóm 6 số và dòng 8 số, nguyên văn ô trich của sổ tay. */
export function chuLuatCuaNhom(soTay) {
  const dong = [];
  const them = (ma, trich, nguon) => { const t = gon(trich); if (t && !dong.some((d) => d.trich === t)) dong.push({ ma: String(ma || ''), trich: t, nguon: nguon || null }); };
  for (const d of mang(soTay.tieuChi6)) them(d.hs6, d.trich, d.nguon);
  for (const d of mang(soTay.dong8)) them(d.hs, d.trich, d.nguon);
  return dong.sort((a, b) => a.ma.localeCompare(b.ma));
}

export function soanPhieu(nhom) {
  const the = dungTheChoNhom(nhom);
  if (!the) return null;
  const { bang } = napBangTruc();
  const soTay = JSON.parse(fs.readFileSync(path.join(GOC, 'data/so-tay', `${nhom}.json`), 'utf8'));
  const chuLuat = chuLuatCuaNhom(soTay);
  // Chỉ đếm trên nửa đúc: thông báo nửa thử để dành cho phép đo, không được dùng làm gợi ý cho việc sửa sổ tay hay thẻ.
  const tb = thongBaoTuMoc().filter((t) => String(t.maLucBanHanh || '').startsWith(nhom) && nuaCuaSo(t.so) !== 'THU');
  const tach = tb.map((t) => tachThongBao(t.nguyenVan, { chuong: nhom.slice(0, 2) }));
  const net = the.netChuaThay.map((id) => {
    const n = bang.net.find((x) => x.id === id);
    return { id, so: n.so, ten: n.ten, cauHoi: n.cauHoi, chuLuat: n.chuLuat || [], soThongBaoCoChu: tach.filter((r) => r.net[id] && r.net[id].coChu).length };
  });
  const daXacNhan = bang.net.filter((n) => the.net[n.id].trangThai === 'KHONG_DUNG').map((n) => ({ id: n.id, so: n.so, ten: n.ten, ...the.net[n.id].xacNhan }));
  const daChiRa = bang.net.filter((n) => the.net[n.id].nguoiSoatThay).map((n) => ({ id: n.id, so: n.so, ten: n.ten, ...the.net[n.id].nguoiSoatThay }));
  return { nhom, tenNhom: the.tenNhom ? the.tenNhom.nguyenVan : null, netCo: the.netDung.filter((id) => !the.net[id].nguoiSoatThay), net, daXacNhan, daChiRa, chuaXep: the.chuaXep, soDieuKien: the.soDieuKien, chuLuat, soThongBao: tb.length };
}

export function vePhieu(p) {
  const d = [];
  const ma = `${p.nhom.slice(0, 2)}.${p.nhom.slice(2)}`;
  d.push(`# Phiếu xác nhận nét, nhóm ${ma}`);
  d.push('');
  d.push('> Phiếu do máy soạn, tất định, không qua mô hình ngôn ngữ. Máy không ký thay. Người soát đọc chữ luật ở mục 2 rồi tự ghi lời xác nhận.');
  d.push('');
  d.push(`Tên nhóm (nguyên văn Danh mục): "${p.tenNhom || 'chưa có trong kho luật gốc'}"`);
  d.push('');
  d.push(`Sổ tay nhóm này có ${p.soDieuKien} điều kiện mang tên dữ kiện; ${p.chuaXep} điều kiện máy chưa xếp được về trục nào. Máy đã thấy nhóm dùng nét: ${p.netCo.join(', ') || 'chưa nét nào'}.`);
  d.push('');
  d.push('## 1. Nét cần người soát xác nhận');
  d.push('');
  if (p.net.length === 0) { d.push(p.daXacNhan.length ? 'Không còn nét nào: nét máy chưa thấy đã được người soát xác nhận hết.' : 'Không còn nét nào: máy đã thấy đủ năm nét.'); d.push(''); }
  for (const n of p.net) {
    d.push(`### Nét ${n.so}. ${n.ten} (\`${n.id}\`)`);
    d.push('');
    d.push(`Câu hỏi của nét: ${n.cauHoi} Chữ luật tương ứng: ${n.chuLuat.join(', ') || 'xem bảng trục'}.`);
    d.push('');
    d.push(`Gợi ý, không phải kết luận: trong ${p.soThongBao} thông báo kết quả phân loại của nhóm ban hành từ ${MOC_DANH_MUC} thuộc nửa dùng để đúc, có ${n.soThongBaoCoChu} bản có chữ thuộc nét này. Thông báo có nêu không có nghĩa là lời văn nhóm dùng nét này để phân biệt.`);
    d.push('');
    d.push('Người soát chọn một:');
    d.push('');
    d.push(`- [ ] Nhóm ${ma} KHÔNG dùng nét này để phân biệt hàng ở bậc nào (4, 6, 8 số). Ghi vào \`xacNhanKhongDung\` theo mẫu ở mục 3.`);
    d.push('- [ ] Nhóm CÓ dùng nét này, máy sót. Ghi rõ dòng nào ở mục 2 và cụm từ nào vào khoá `xacNhanCoDung`. Không ghi vào `xacNhanKhongDung`.');
    d.push('- [ ] Chưa đủ căn cứ để kết luận. Để nguyên, thẻ giữ "Máy chưa thấy, chưa kiểm".');
    d.push('');
  }
  if (p.daXacNhan.length || p.daChiRa.length) {
    d.push('### Đã xác nhận');
    d.push('');
    for (const n of p.daXacNhan) d.push(`- [x] Nét ${n.so}. ${n.ten} (\`${n.id}\`): nhóm ${ma} KHÔNG dùng nét này để phân biệt hàng. Người soát ${n.nguoiSoat} xác nhận ngày ${n.ngay}.`);
    for (const n of p.daChiRa) d.push(`- [x] Nét ${n.so}. ${n.ten} (\`${n.id}\`): nhóm ${ma} CÓ dùng nét này, máy sót: dòng ${n.ma}, cụm "${n.trich}". Người soát ${n.nguoiSoat} xác nhận ngày ${n.ngay}.`);
    d.push('');
  }
  d.push('## 2. Chữ luật của nhóm để đối chiếu');
  d.push('');
  d.push('Nguyên văn ô trích của sổ tay cho từng phân nhóm và dòng thuế (nguồn ghi trong ngoặc).');
  d.push('');
  for (const x of p.chuLuat) d.push(`- \`${x.ma}\` ${x.trich}${x.nguon ? ` (${x.nguon})` : ''}`);
  d.push('');
  if (p.net.length === 0) return d.join('\n').trimEnd() + '\n';
  d.push('## 3. Mẫu ghi lời xác nhận');
  d.push('');
  d.push('Chỉ người soát ghi. Thêm vào khoá `xacNhanKhongDung` của `data/ban-chat/ghi-de-tay.json`, giữ lại các nét đã chọn "KHÔNG dùng":');
  d.push('');
  d.push('```json');
  const mau = {}; for (const n of p.net) mau[n.id] = { nguoiSoat: '<tên người soát>', ngay: '<năm-tháng-ngày>' };
  d.push(JSON.stringify({ [p.nhom]: mau }, null, 2));
  d.push('```');
  d.push('');
  d.push('Sau khi ghi, chạy `node scripts/kiem-hop-dong-s10-the-ban-chat.mjs` và `node scripts/ban-chat/xem-the.mjs ' + p.nhom + '` để xem thẻ đã đổi. Nét nào máy đã thấy "Có" thì lời xác nhận "không dùng" bị bỏ qua.');
  return d.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const thuMuc = (process.argv.find((x) => x.startsWith('--ra-thu-muc=')) || '').slice('--ra-thu-muc='.length);
  const nhom = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x));
  const ds = nhom.length ? nhom : NHOM_THU;
  for (const n of ds) {
    const p = soanPhieu(n);
    if (!p) { console.error(`nhóm ${n}: chưa có sổ tay`); process.exitCode = 1; continue; }
    if (thuMuc) { fs.mkdirSync(thuMuc, { recursive: true }); fs.writeFileSync(path.join(thuMuc, `${n}.md`), vePhieu(p)); console.log(`${n}: ${p.net.length} nét cần xác nhận, ${p.chuLuat.length} dòng chữ luật`); } else process.stdout.write(vePhieu(p));
  }
}
