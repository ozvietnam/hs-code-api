import './test-isolate-data.mjs';
// Chọn lô theo ưu tiên (scripts/phan-quyet/chon-lo.mjs) và bảng mẫu trình CEO (scripts/phan-quyet/mau-trinh.mjs).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gomUngVien, docUuTien, chonLo } from './phan-quyet/chon-lo.mjs';
import { chonMau, bangMau } from './phan-quyet/mau-trinh.mjs';

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const VAN = 'The item is a silicone mat used to clean brushes. It is made of silicone rubber and has ridges on the surface for cleaning.';
const LY_DO = 'Classification is determined by General Rules 1 and 6 for the interpretation of the Combined Nomenclature and by the wording of CN codes 3924, 3924 90 and 3924 90 00. The product is a household article of plastics.';
const C = (so, hs6, ngay, o = {}) => ({ so, ngay, loai: 'ny', tieuDe: 't', cacMa: [`${hs6.slice(0, 4)}.${hs6.slice(4)}.0000`], hs6, biThuHoi: false, thuHoiBoi: [], van: VAN, ...o });
const E = (so, hs6, o = {}) => ({ so, hs6, cn: `${hs6}00`, hsBan: 'HS2022', tu: '2023-01-01', moTa: 'A mat made of silicone for cleaning make-up brushes, with ridges on the surface.', lyDo: LY_DO, tuKhoa: [], ...o });
const CROSS = [C('N300001', '392490', '2019-05-01'), C('N300002', '392490', '2022-05-01'), C('N300003', '392490', '2015-01-01'),
  C('N300004', '392490', '2023-01-01', { biThuHoi: true }), C('N300005', '850440', '2021-01-01'), C('N300006', '940360', '2020-01-01')];
const EBTI = [E('DE1', '392490'), E('DE2', '850440', { hsBan: 'HS2012' }), E('DE3', '730890', { lyDo: 'short' }), E('DE4', '730890')];

ca('ứng viên: bỏ bị thu hồi, bỏ cũ hơn tu-ngay; CROSS mới nhất trước rồi EBTI; EBTI lọc HS2017/2022 + lý do dài', () => {
  const theo = gomUngVien({ cross: CROSS, ebti: EBTI });
  can(theo.get('392490').map((d) => d.id).join(',') === 'CROSS:N300002,CROSS:N300001,EBTI:DE1', JSON.stringify(theo.get('392490')));
  can(theo.get('850440').map((d) => d.id).join(',') === 'CROSS:N300005' && theo.get('730890').map((d) => d.id).join(',') === 'EBTI:DE4', 'lọc EBTI');
});
ca('chọn theo vòng: phủ nhiều HS6 trước, đúng thứ tự ưu tiên, dừng ở --so; bỏ qua id đã đọc', () => {
  const theo = gomUngVien({ cross: CROSS, ebti: EBTI, boQua: new Set(['CROSS:N300005']) });
  const lo = chonLo({ uuTien: ['850440', '392490', '730890', '940360'], theo, so: 4, moiHs6: 3 });
  can(lo.map((d) => d.id).join(',') === 'CROSS:N300002,EBTI:DE4,CROSS:N300006,CROSS:N300001', lo.map((d) => d.id).join(','));
  can(lo.every((d) => d.van && d.hs6 && d.nguon && d.so), 'thiếu trường đầu vào doc-phan-quyet');
});
ca('đọc danh sách ưu tiên: {ma:[{hs6}]} hoặc mảng chuỗi; bỏ trùng, bỏ mã sai', () => {
  can(JSON.stringify(docUuTien({ ma: [{ hs6: '854239', bac: 1 }, { hs6: '8542.39' }, { hs6: 'x' }] })) === '["854239"]', 'obj');
  can(JSON.stringify(docUuTien(['392490', '392490', '12'])) === '["392490"]', 'mảng');
});
ca('CLI chon-lo: ghi .jsonl.gz và in số phủ; tham số hỏng thoát 2', () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'chon-lo-'));
  const dC = path.join(tam, 'c'); fs.mkdirSync(dC);
  fs.writeFileSync(path.join(dC, '39.jsonl.gz'), zlib.gzipSync(CROSS.filter((x) => x.hs6.startsWith('39')).map((x) => JSON.stringify(x)).join('\n') + '\n'));
  const ut = path.join(tam, 'ut.json'); fs.writeFileSync(ut, JSON.stringify({ ma: [{ hs6: '392490' }] }));
  const ra = path.join(tam, 'lo.jsonl.gz');
  const r = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/chon-lo.mjs'), `--uu-tien=${ut}`, `--cross=${dC}`, '--so=5', `--ra=${ra}`], { encoding: 'utf8' });
  const dong = zlib.gunzipSync(fs.readFileSync(ra)).toString().trim().split('\n');
  can(r.status === 0 && dong.length === 2 && /"hs6Phu":1/.test(r.stdout), r.stdout + r.stderr);
  const r2 = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/chon-lo.mjs'), `--uu-tien=${ut}`, '--so=0', `--ra=${ra}`], { encoding: 'utf8' });
  can(r2.status === 2, `--so=0 phải thoát 2: ${r2.status}`);
  fs.rmSync(tam, { recursive: true, force: true });
});
const KQ = (id, nguon, hs6, maVN, o = {}) => ({ id, nguon, so: id.split(':')[1], hs6, loiNhac: 'doc-phan-quyet@2', banGhi: {
  tenChungVi: `hàng ${id}`, maVN, duKien: [{ truong: 'x', giaTri: 'tấm silicone', nguyenVan: 'a silicone mat | with ridges' }], thieuDuKien: maVN ? [] : ['chưa rõ công dụng'], nhomDeNham: [], ...o } });
ca('mẫu: chia đều nguồn × có/không mã VN, mỗi chương một bản trước; bỏ dòng lỗi; đúng số lượng', () => {
  const kq = [KQ('CROSS:N1', 'CROSS', '392490', '39249090'), KQ('CROSS:N2', 'CROSS', '392690', '39269099'), KQ('CROSS:N3', 'CROSS', '850440', ''),
    KQ('EBTI:A', 'EBTI', '730890', '73089099'), KQ('EBTI:B', 'EBTI', '940360', ''), { id: 'CROSS:N9', loi: 'x' }];
  const m = chonMau(kq, 4);
  can(m.length === 4 && new Set(m.map((k) => `${k.nguon}|${k.banGhi.maVN ? 1 : 0}`)).size === 4, m.map((k) => k.id).join(','));
  can(new Set(m.map((k) => k.hs6.slice(0, 2))).size === 4, 'trùng chương khi còn chương khác');
  can(chonMau(kq, 50).length === 5, 'lấy hết khi ít hơn yêu cầu');
});
ca('bảng: tiếng Việt, không vỡ cột khi chữ có dấu |, cắt chữ dài, có cột hậu kiểm', () => {
  const md = bangMau([KQ('CROSS:N1', 'CROSS', '392490', '', { hauKiem: { boMaVN: 'thieu-du-kien', traLoiHaCap: 1, nhomBo: 0 } })]);
  const dongDl = md.trim().split('\n')[2];
  can(dongDl.split('|').length === 9 && /bỏ mã \(thieu-du-kien\)/.test(md) && /hạ 1 trả lời/.test(md) && /—/.test(md), md);
});
console.log(`test-chon-lo-mau-trinh: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
