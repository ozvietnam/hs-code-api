import './test-isolate-data.mjs';
// Hậu kiểm tất định bản 2 (scripts/phan-quyet/hau-kiem.mjs): hạ trả lời không dẫn dữ kiện, bỏ maVN ngoài dòng / mâu thuẫn L6,
// bỏ nhóm dễ nhầm không căn cứ, che mã HS trong chữ mô tả. Chấm lại bằng cham2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hauKiem } from './phan-quyet/hau-kiem.mjs';
import { cham2, coMaHs, xoaMaHs } from './phan-quyet/cham-doc-phan-quyet.mjs';

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const VAN = 'The flatirons are compact, corded electric steam irons used to smooth wrinkles from garments. They feature an 80 ± 5 mL water tank and a 1,000-watt heating system.';
const GOC_B = () => ({
  tenChungEn: 'electric steam iron', tenChungVi: 'bàn là điện hơi nước', chatLieuChinhVi: ['plastic'],
  duKien: [
    { truong: 'chucNang', giaTri: 'là phẳng quần áo', nguyenVan: 'used to smooth wrinkles from garments' },
    { truong: 'cauTao', giaTri: 'bình nước 80 mL', nguyenVan: 'an 80 ± 5 mL water tank' },
  ],
  thanhPhan: [], thanhPhanDacTrung: '', lyDoNguyenVan: [], gir: [],
  traLoi: [{ ma: '85164010', cauHoi: 'nồi hơi công nghiệp?', traLoi: 'khong', duKien: [2] }],
  maVN: '85164090', thieuDuKien: [],
  nhomDeNham: [{ cauLuatId: 'nhom:8516:ct:30#2', viSao: 'cùng nhóm' }],
  cau: { dongVN: ['85164010', '85164090'], cauLuat: [{ id: 'nhom:8516:ct:30#2', nhom: '8516', khac: false }, { id: 'nhom:9506:ct:17#1', nhom: '9506', khac: true }] },
});
const VAO = [{ id: 'CROSS:T1', van: VAN }];

ca('bản ghi sạch: không đổi gì ngoài nhóm dễ nhầm cùng nhóm (không phải "nhóm khác")', () => {
  const b = hauKiem(GOC_B());
  can(b.maVN === '85164090' && b.traLoi[0].traLoi === 'khong' && b.hauKiem.traLoiHaCap === 0 && b.hauKiem.boMaVN === '' && b.hauKiem.maHsChe === 0, JSON.stringify(b.hauKiem));
  can(b.nhomDeNham.length === 0 && b.hauKiem.nhomBo === 1, 'nhóm cùng 8516 không phải căn cứ nhóm khác');
});
ca('trả lời co/khong không dẫn dữ kiện hợp lệ ⇒ chua-ro', () => {
  const g = GOC_B(); g.traLoi = [{ ma: 'a', traLoi: 'co', duKien: [] }, { ma: 'b', traLoi: 'khong', duKien: [9] }, { ma: 'c', traLoi: 'co', duKien: [1] }, { ma: 'd', traLoi: 'chua-ro', duKien: [] }];
  const b = hauKiem(g);
  can(b.traLoi.map((t) => t.traLoi).join(',') === 'chua-ro,chua-ro,co,chua-ro' && b.hauKiem.traLoiHaCap === 2, JSON.stringify(b.traLoi));
});
ca('maVN ngoài các dòng cho sẵn ⇒ bỏ, ghi lý do vào thieuDuKien', () => {
  const g = GOC_B(); g.maVN = '85169090';
  const b = hauKiem(g);
  can(b.maVN === '' && b.hauKiem.boMaVN === 'ngoai-dong' && /85169090/.test(b.thieuDuKien.join(' ')), JSON.stringify(b));
});
ca('mâu thuẫn L6 (có maVN mà vẫn thiếu dữ kiện) ⇒ bỏ maVN, giữ thieuDuKien, hết canSoat', () => {
  const g = GOC_B(); g.thieuDuKien = ['chưa rõ dung tích']; g.canSoat = 'maVN-va-thieuDuKien';
  const b = hauKiem(g);
  can(b.maVN === '' && b.hauKiem.boMaVN === 'thieu-du-kien' && b.thieuDuKien.length === 1 && !('canSoat' in b), JSON.stringify(b));
});
ca('nhóm dễ nhầm: giữ id thuộc câu luật nhóm khác, bỏ id bịa', () => {
  const g = GOC_B(); g.nhomDeNham = [{ cauLuatId: 'nhom:9506:ct:17#1', viSao: 'x' }, { cauLuatId: 'nhom:9999:ct:1#1', viSao: 'bịa' }];
  const b = hauKiem(g);
  can(b.nhomDeNham.length === 1 && b.nhomDeNham[0].cauLuatId === 'nhom:9506:ct:17#1' && b.hauKiem.nhomBo === 1, JSON.stringify(b.nhomDeNham));
});
ca('che mã HS trong chữ mô tả; giữ đơn vị đo; giữ nguyên câu nguyenVan', () => {
  const g = GOC_B();
  g.tenChungVi = 'bàn là thuộc nhóm 8516'; g.duKien[0].giaTri = 'dùng cho xe thuộc nhóm 87.11, mã 3924.90.5650'; g.duKien[1].giaTri = 'bình 80 mL, ống 8516.40 mm, công suất 1.000 W';
  g.thanhPhan = [{ ten: 'vỏ', vatLieu: 'nhựa heading 3926', nguyenVan: 'plastic housing of heading 3926' }];
  const b = hauKiem(g);
  const moTa = [b.tenChungEn, b.tenChungVi, ...b.duKien.map((x) => x.giaTri), ...b.thanhPhan.map((x) => `${x.ten} ${x.vatLieu}`)].join(' ');
  can(!coMaHs(moTa) && b.hauKiem.maHsChe === 3, `${b.hauKiem.maHsChe} ${moTa}`);
  can(b.duKien[1].giaTri.includes('8516.40 mm') && b.thanhPhan[0].nguyenVan === 'plastic housing of heading 3926', 'mất đơn vị đo hoặc đổi nguyên văn');
});
ca('số CAS hoá chất ("2649467-58-1") không bị coi là mã HS, không bị che (ca CROSS N364523); mã HS liền 8 số vẫn che', () => {
  for (const s of ['Số CAS 2649467-58-1', 'CAS No. 1310-73-2 và 7732-18-5', 'CAS 9004-34-6']) {
    can(!coMaHs(s) && xoaMaHs(s) === s, `${s} -> ${xoaMaHs(s)}`);
  }
  can(coMaHs('mã 85169090') && xoaMaHs('mã 85169090') === 'mã [mã HS]', xoaMaHs('mã 85169090'));
  const g = GOC_B(); g.duKien[0].giaTri = 'hoạt chất có Số CAS 2649467-58-1, độ tinh khiết 99';
  const b = hauKiem(g); can(b.duKien[0].giaTri === g.duKien[0].giaTri && b.hauKiem.maHsChe === 0, JSON.stringify(b.duKien[0]));
});
ca('không sửa bản ghi gốc (trả bản sao)', () => {
  const g = GOC_B(); g.maVN = '99999999'; const truoc = JSON.stringify(g);
  hauKiem(g); can(JSON.stringify(g) === truoc, 'bản gốc bị sửa');
});
ca('chấm lại bằng cham2: bản ghi lỗi trượt, sau hậu kiểm đạt các cổng mâu thuẫn / mã VN / nhóm / lộ', () => {
  const g = GOC_B(); g.maVN = '85169090'; g.traLoi[0].duKien = []; g.tenChungVi = 'bàn là nhóm 8516';
  g.nhomDeNham = [{ cauLuatId: 'bia', viSao: '' }];
  const truoc = cham2(VAO, [{ id: 'CROSS:T1', banGhi: g }]);
  const sau = cham2(VAO, [{ id: 'CROSS:T1', banGhi: hauKiem(g) }]);
  can(!truoc.dat.maVNHopLe && !truoc.dat.nhomCoCanCu && !truoc.dat.khongLo, JSON.stringify(truoc.dat));
  can(sau.dat.khongMauThuan && sau.dat.nhomCoCanCu && sau.dat.khongLo && sau.coMaVN === 0, JSON.stringify(sau));
});
ca('ReDoS: che mã trên 40.000 từ lặp dưới 2 giây', () => {
  for (const s of ['nhóm '.repeat(40000), '1234.'.repeat(40000), '1'.repeat(40000), 'heading 39 '.repeat(40000)]) {
    const t0 = Date.now(); xoaMaHs(s); can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
  }
});
ca('CLI: chạy trên tệp kết quả, bỏ qua dòng lỗi; tệp ra trùng tệp vào thì thoát 2', () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'hk-'));
  const vao = path.join(tam, 'kq.jsonl'); const ra = path.join(tam, 'kq-hk.jsonl');
  const g = GOC_B(); g.maVN = '85169090';
  fs.writeFileSync(vao, [{ id: 'CROSS:T1', loiNhac: 'doc-phan-quyet@2', banGhi: g }, { id: 'CROSS:T2', loi: 'B:khong-boc-duoc-json' }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const r = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/hau-kiem.mjs'), `--vao=${vao}`, `--ra=${ra}`], { encoding: 'utf8' });
  const dong = fs.readFileSync(ra, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  can(r.status === 0 && dong.length === 2 && dong[0].banGhi.maVN === '' && dong[1].loi && /boMaVNNgoaiDong":1/.test(r.stdout), r.stdout + r.stderr);
  const r2 = spawnSync(process.execPath, [path.join(GOC, 'phan-quyet/hau-kiem.mjs'), `--vao=${vao}`, `--ra=${vao}`], { encoding: 'utf8' });
  can(r2.status === 2, `mã ${r2.status}`);
  fs.rmSync(tam, { recursive: true, force: true });
});
console.log(`test-hau-kiem-doc-phan-quyet: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
