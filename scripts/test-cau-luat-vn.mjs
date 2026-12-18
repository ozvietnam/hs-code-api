import './test-isolate-data.mjs';
// Bước cầu sang luật Việt Nam (scripts/phan-quyet/cau-luat-vn.mjs) trên 3 ca mũi khoan (docs/mui-khoan/phan-quyet-my.md).
import { cauSangLuatVN, dongVietNam } from './phan-quyet/cau-luat-vn.mjs';

let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

ca('ca 1 bàn là 851640: hai dòng VN, dòng 10 có câu điều kiện nồi hơi công nghiệp', () => {
  const d = dongVietNam('851640').filter((x) => x.ma);
  can(d.map((x) => x.ma).join(',') === '85164010,85164090', JSON.stringify(d.map((x) => x.ma)));
  can(/nồi hơi công nghiệp/.test(d[0].dieuKien.join(' ')), JSON.stringify(d[0].dieuKien));
});
ca('ca 2 miếng bảo vệ đầu gối 401699: đi xuống tiêu đề không mã, có 40169999; câu luật nhóm khác (95.06) gắn khac', () => {
  const kq = cauSangLuatVN({ hs6: '401699', ten: 'bảo vệ đầu gối' });
  can(kq.dongVN.some((x) => x.ma === '40169999') && kq.dongVN.some((x) => x.tieuDe === '4016999'), 'thiếu dòng / tiêu đề');
  const c9506 = kq.cauLuat.find((c) => c.nhom === '9506');
  can(c9506 && c9506.khac === true, JSON.stringify(kq.cauLuat.map((c) => [c.id, c.nhom, c.khac])));
});
ca('ca 3 tấm rửa cọ 392490: có dòng Loại khác 39249090', () => {
  can(dongVietNam('392490').some((x) => x.ma === '39249090'), 'thiếu 39249090');
});
ca('ca ngược: HS6 không có trong biểu trả rỗng, không ném', () => {
  const kq = cauSangLuatVN({ hs6: '999999', ten: '' });
  can(kq.dongVN.length === 0 && kq.cauLuat.length === 0, JSON.stringify(kq));
});
console.log(`test-cau-luat-vn: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
