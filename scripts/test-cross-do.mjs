import './test-isolate-data.mjs';
// Công cụ dò số CROSS: chia khối, thứ tự mới nhất trước, gọn bản ghi (bỏ url tạm), chạy lại bỏ qua khối đã xong. Không gọi mạng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { phanTichDay, chiaKhoi, soPhanQuyet, gonPhanQuyet, chay } from './phan-quyet/cross-do.mjs';

let dat = 0; let truot = 0;
async function ca(ten, fn) { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

await ca('phân tích dãy và chia khối 1000 số, mới nhất trước', () => {
  const d = phanTichDay('N370000-N000001');
  can(d.tienTo === 'N' && d.so === 6 && d.buoc === -1, JSON.stringify(d));
  const k = chiaKhoi(d);
  can(k.length === 371 && k[0].ten === 'N370' && k[0].so.length === 1 && k[1].ten === 'N369' && k[1].so[0] === 369999, `${k.length} ${k[0].ten} ${k[1].so[0]}`);
  can(k.at(-1).ten === 'N000' && k.at(-1).so.at(-1) === 1, k.at(-1).ten);
  can(soPhanQuyet(d, 5) === 'N000005', soPhanQuyet(d, 5));
});
await ca('ca ngược: dãy lệch tiền tố hoặc lệch số chữ số bị từ chối', () => {
  let loi = 0;
  for (const s of ['N10-H01', 'N100-N1', 'abc']) { try { phanTichDay(s); } catch { loi += 1; } }
  can(loi === 3, `${loi}`);
});
await ca('gọn bản ghi: bỏ url tạm và trường rỗng', () => {
  const g = gonPhanQuyet({ rulingNumber: 'N1', subject: 'x', url: 'https://s3/tam?sig=1', tariffs: [], text: '', relatedRulings: null, id: 7 });
  can(g && g.rulingNumber === 'N1' && g.subject === 'x' && !('url' in g) && !('tariffs' in g) && !('id' in g), JSON.stringify(g));
  can(gonPhanQuyet({ subject: 'khong so' }) === null, 'thiếu số phải null');
});
await ca('chạy giả: ghi phán quyết thấy, đếm 404, chạy lại bỏ qua khối đã xong', async () => {
  const ra = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-'));
  const daGoi = [];
  const goiFn = async (so) => { daGoi.push(so); return /[05]$/.test(so) ? { trang: 200, j: { rulingNumber: so, subject: `hang ${so}`, url: 'tam' } } : { trang: 404 }; };
  const tt = await chay({ ra, day: 'N002010-N001990', luong: 2, nghiMs: 0, goiFn, ghiLog: () => {} });
  can(Object.keys(tt.xong).join(',') === 'N002,N001', Object.keys(tt.xong).join(','));
  can(tt.tong.thay === 5 && tt.tong.khong === 16 && tt.tong.loi === 0, JSON.stringify(tt.tong));
  const n2 = fs.readFileSync(path.join(ra, 'tho', 'N002.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  can(n2.length === 3 && n2.every((x) => !('url' in x)), JSON.stringify(n2));
  const truoc = daGoi.length;
  await chay({ ra, day: 'N002010-N001990', luong: 2, nghiMs: 0, goiFn, ghiLog: () => {} });
  can(daGoi.length === truoc, 'chạy lại không được gọi thêm');
  fs.rmSync(ra, { recursive: true, force: true });
});
await ca('dừng khi một khối lỗi quá nhiều, không đánh dấu khối đó xong', async () => {
  const ra = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-'));
  const tt = await chay({ ra, day: 'N000020-N000001', luong: 1, nghiMs: 0, goiFn: async () => ({ trang: 503 }), ghiLog: () => {} });
  can(!tt.xong.N000, JSON.stringify(tt));
  fs.rmSync(ra, { recursive: true, force: true });
});
await ca('giới hạn số khối', async () => {
  const ra = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-'));
  const tt = await chay({ ra, day: 'N003000-N000001', luong: 1, nghiMs: 0, gioiHanKhoi: 1, goiFn: async () => ({ trang: 404 }), ghiLog: () => {} });
  can(Object.keys(tt.xong).length === 1 && tt.xong.N003, JSON.stringify(Object.keys(tt.xong)));
  fs.rmSync(ra, { recursive: true, force: true });
});
console.log(`test-cross-do: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
