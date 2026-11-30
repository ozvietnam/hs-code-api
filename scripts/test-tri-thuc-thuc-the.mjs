// scripts/test-tri-thuc-thuc-the.mjs — Móng v2 bước 4 (ADR-0013): ca tay của LỚP THỰC THỂ Chương 39.
// Kết quả thật ghi ở docs/mong-v2/nhat-ky-khoan-c39.md, mục "Bước 4". Mỗi ca thuận có ca ngược.
// Chạy: node --no-warnings scripts/test-tri-thuc-thuc-the.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const g = require('../lib/tri-thuc/ghim-toa-do.js');
const t = require('../lib/tri-thuc/thuc-the.js');

let dat = 0, truot = 0; const khoangTrong = [];
const ca = (ten, ok, ra) => {
  if (ok) dat++; else { truot++; console.error('TRUOT', ten); }
  if (ra !== undefined) console.log(`  ${ok ? 'dat ' : 'TRUOT'} ${ten}\n        -> ${typeof ra === 'string' ? ra : JSON.stringify(ra)}`);
};
const ds = t.napThucThe(39);
const MONG = 'nhom:3926:ct:16#móng tay nhân tạo';
const mong = ds.find((x) => x.id === MONG);
const tomTat = (r) => r.map((x) => ({ id: x.id, lopKhop: x.lopKhop, khop: x.khop.map((k) => `${k.ten} [${k.lop}${k.laTenChinh ? ', tên chính' : ''}, ${k.kieuKhop}]`), thuoc: x.thuoc.map((y) => `${y.nut}<-${y.cau}${y.dieuKien ? ` (điều kiện: ${y.dieuKien})` : ''}`), dinhNghia: x.dinhNghia }));
const laCauLuat = (id) => /#\d+$/.test(id) && g.chu(id) != null;

ca('nạp được 39.jsonl và có thực thể móng tay', ds.length > 0 && !!mong);

// Ca 1 — chữ của luật
const r1 = t.timThucThe('móng tay nhân tạo');
ca('ca 1: "móng tay nhân tạo" -> đúng 1 thực thể, thuộc bieu:3926, dinhNghia có nhom:3926:ct:16#1',
  r1.length === 1 && r1[0].id === MONG && r1[0].thuoc.some((x) => x.nut === 'bieu:3926') && r1[0].dinhNghia.includes('nhom:3926:ct:16#1') && r1[0].khop[0].laTenChinh && r1[0].khop[0].kieuKhop === 'TRUNG',
  tomTat(r1));
ca('ca 1b: điều kiện "bằng plastic" của 33.04 mục (c) đi vào thuoc bieu:3926, ghim được',
  r1[0]?.thuoc.some((x) => x.nut === 'bieu:3926' && x.cau === 'nhom:3304:ct:12#1' && x.dieuKien === 'bằng plastic' && g.ghim(x.cau, x.dieuKien).ok));

// Ca 2 — tên của WCO (tiếng Anh) về cùng thực thể
const r2 = t.timThucThe('false nails');
ca('ca 2: "false nails" -> cùng thực thể, có wco:392690:13 và nút dưới 392690, khớp lớp HUONG_DAN (không cần Gemma)',
  r2.length === 1 && r2[0].id === MONG && r2[0].dinhNghia.some((id) => id.startsWith('wco:392690:13#')) && r2[0].thuoc.some((x) => x.nut.startsWith('bieu:392690')) && r2[0].lopKhop === 'HUONG_DAN',
  tomTat(r2));
ca('ca 2b: bản ghi WCO 3926.90/13 đã ghép vào thực thể móng tay, không còn bản ghi riêng; lý do ghép có tên trùng',
  !ds.some((x) => x.nguon === 'wco:392690:13') && mong?.ghep?.[0]?.id?.startsWith('wco:392690:13#') && mong.ghep[0].tenTrung.some((x) => x.ten === 'false nails'),
  mong?.ghep);

// Ca 3 — chữ của khách
const coGemma = mong?.tenKhac.some((x) => t.chuanKhop(x.ten) === 'móng tay giả' && x.lop === 'BO_TRO' && x.nguon === 'gemma-de-xuat');
const r3 = t.timThucThe('móng tay giả');
if (coGemma) {
  ca('ca 3: "móng tay giả" -> cùng thực thể, NHỜ tên khác BO_TRO do Gemma đề xuất (không phải chữ luật)',
    r3.length === 1 && r3[0].id === MONG && r3[0].lopKhop === 'BO_TRO' && r3[0].khop.every((k) => k.lop === 'BO_TRO'),
    tomTat(r3));
} else {
  khoangTrong.push('ca 3: Gemma chưa đề xuất "móng tay giả" cho thực thể móng tay -> chữ của khách chưa có cầu nối');
  console.log(`  KHOANG TRONG ca 3: "móng tay giả" -> ${JSON.stringify(r3.map((x) => x.id))} (Gemma chưa đề xuất tên này)`);
}

// Ca 4 — chiều ngược
ca('ca 4a: khớp qua BO_TRO không thêm căn cứ: dinhNghia/thuoc y hệt bản ghi, toàn câu luật',
  r3.length > 0 && JSON.stringify(r3[0].dinhNghia) === JSON.stringify(mong.dinhNghia) && JSON.stringify(r3[0].thuoc) === JSON.stringify(mong.thuoc)
  && [...r3[0].dinhNghia, ...r3[0].thuoc.map((x) => x.cau)].every(laCauLuat));
const nguonBoTro = new Set(ds.flatMap((x) => x.tenKhac.filter((y) => y.lop === 'BO_TRO').flatMap((y) => [y.nguon, y.ten])));
const canCu = ds.flatMap((x) => [...x.dinhNghia, ...x.thuoc.map((y) => y.cau)]);
ca('ca 4b: toàn chương, không tên khác BO_TRO nào (tên hay nguồn) nằm trong dinhNghia/thuoc; mọi căn cứ là id câu luật',
  canCu.every((id) => !nguonBoTro.has(id) && laCauLuat(id)), `${canCu.length} căn cứ, ${nguonBoTro.size} tên/nguồn BO_TRO`);
const r4c = t.timThucThe('móng chân giả bằng gỗ lim');
ca('ca 4c: tên bịa "móng chân giả bằng gỗ lim" -> rỗng', r4c.length === 0, r4c.map((x) => x.id));
// M-87: cụm dài hơn tên nay ra thực thể theo chiều ngược, nhưng CHỈ với kiểu NAM_TRONG_CAU (không bao giờ TRUNG/CHUA_CUM).
const r4d = t.timThucThe('sơn móng tay nhân tạo');
ca('ca 4d: cụm dài hơn tên ("sơn móng tay nhân tạo") chỉ khớp ngược kiểu NAM_TRONG_CAU vào "móng tay nhân tạo", không khớp kiểu cũ',
  r4d.length === 1 && r4d[0].id === MONG && r4d[0].kieuKhop === t.NAM_TRONG_CAU && r4d[0].khop.every((k) => k.kieuKhop === t.NAM_TRONG_CAU),
  tomTat(r4d));
const r4e = t.timThucThe('urinary drainage bag');
ca('ca 4e: WCO không có tên trùng thì đứng riêng, không bị ghép vào thực thể chú giải (túi nước tiểu 3926.90/11)',
  r4e.length === 1 && r4e[0].id.startsWith('wco:392690:11#') && r4e[0].thuoc.every((x) => x.theo === 'WCO'), r4e.map((x) => x.id));
const r4f = t.timThucThe('a');
ca('ca 4f: cụm quá ngắn -> rỗng', r4f.length === 0);
const r4h = t.timThucThe('bao cao su');
ca('ca 4h: khi chữ luật đã gọi tên thì lopKhop là lớp luật, tên Gemma trùng hẳn không che mất ("bao cao su")',
  r4h.length === 1 && r4h[0].lopKhop === 'HUONG_DAN' && r4h[0].khop[0].laTenChinh, tomTat(r4h).map((x) => ({ id: x.id, lopKhop: x.lopKhop, khop: x.khop })));
const loaiChot = ds.filter((x) => x.chotBiLoai);
ca('ca 4g: chốt MiniMax bị loại (trích không ghim được hoặc lệch cùng mục) thì chot null và ghi lý do',
  loaiChot.every((x) => x.chot === null && x.chotBiLoai.lyDo.length > 0 && (!x.chotBiLoai.lyDo.includes('TRICH_KHONG_GHIM') || x.chotBiLoai.trichHong.length > 0)),
  loaiChot.map((x) => `${x.id}: ${x.chotBiLoai.ma} — ${x.chotBiLoai.lyDo.join('+')}${x.chotBiLoai.trichHong.length ? ' ' + x.chotBiLoai.trichHong.map((h) => `${h.id} ${h.lyDo}`).join(', ') : ''}`));

// Bước 4b — (a) quy tắc tên thứ hai: món được kể tên sau từ dẫn trong mục mô tả dài
const r6 = t.timThucThe('áo mưa');
const AO_MUA = 'nhom:3926:ct:3#áo mưa';
const CAO_SU = 'nhom:3926:ct:14#bao cao su tránh thai (phòng ngừa)';
const iCaoSu = r6.findIndex((x) => x.id === CAO_SU);
ca('4b-1: "áo mưa" -> thực thể áo mưa (tên luật, 39.26 mục (1)) đứng ĐẦU; bao cao su (nếu có) đứng sau, vaCham=true, có cảnh báo',
  r6[0]?.id === AO_MUA && r6[0].lopKhop === 'HUONG_DAN' && !r6[0].vaCham && r6[0].dinhNghia.includes('nhom:3926:ct:3#1')
  && (iCaoSu < 0 || (iCaoSu > 0 && r6[iCaoSu].vaCham && r6[iCaoSu].canhBao && r6[iCaoSu].khop.every((k) => k.lop === 'BO_TRO' && k.vaCham) && r6[iCaoSu].khop[0].vaChamVoi.includes(AO_MUA))),
  r6.map((x) => ({ id: x.id, lopKhop: x.lopKhop, vaCham: x.vaCham, khop: x.khop.map((k) => `${k.ten} [${k.lop}${k.vaCham ? ', VA_CHAM ' + k.vaChamVoi.slice(0, 3).join(' ') : ''}]`) })));
const lietKe = ds.filter((x) => x.quyTacTen === 'LIET_KE_SAU_TU_DAN');
const tenLk = (n) => lietKe.filter((x) => x.nguon === n).map((x) => x.ten);
ca('4b-2: 39.26 mục (1) kể đủ 5 món sau "ví dụ,"', JSON.stringify(tenLk('nhom:3926:ct:3')) === JSON.stringify(['tạp dề', 'dây lưng', 'yếm trẻ con', 'áo mưa', 'vải lót áo']), tenLk('nhom:3926:ct:3'));
ca('4b-3: 39.26 mục (12) kể 10 món sau "như", giữ nguyên văn cả ngoặc; "và" chỉ tách khi hai vế dài',
  tenLk('nhom:3926:ct:15').length === 10 && tenLk('nhom:3926:ct:15').includes('móc treo') && tenLk('nhom:3926:ct:15').includes('con số và chữ cái')
  && tenLk('nhom:3926:ct:15').includes('chân đệm đặt dưới đồ nội thất'), tenLk('nhom:3926:ct:15'));
ca('4b-4: tìm theo chữ khách gõ không dấu ngoặc: "mặt kính đồng hồ", "tay cầm" ra mục (12)',
  t.timThucThe('mặt kính đồng hồ')[0]?.nguon === 'nhom:3926:ct:15' && t.timThucThe('tay cầm')[0]?.nguon === 'nhom:3926:ct:15',
  [t.timThucThe('mặt kính đồng hồ')[0]?.id, t.timThucThe('tay cầm')[0]?.id]);
ca('4b-5 NGUOC: "được sử dụng như X, như Y" là công dụng (39.10 mục (1)), không thành tên hàng',
  t.timThucThe('các sản phẩm điện môi').length === 0 && !lietKe.some((x) => x.nguon === 'nhom:3910:ct:3'));
ca('4b-6: mọi tên của quy tắc hai nguyên văn trong câu mục, thuộc đúng nhóm', lietKe.length > 0 && lietKe.every((x) => g.ghim(x.nguon, x.ten).ok && x.thuoc[0].nut === 'bieu:' + x.nguon.split(':')[1]), `${lietKe.length} thực thể`);

// Bước 4b — (b) va chạm tên khác BO_TRO
const vaCham = ds.flatMap((x) => x.tenKhac.filter((y) => y.vaCham).map((y) => ({ id: x.id, ...y })));
ca('4b-7: va chạm chỉ gắn trên BO_TRO và luôn kèm id va chạm; "áo mưa", "rubber" của bao cao su bị gắn',
  vaCham.every((y) => y.lop === 'BO_TRO' && y.vaChamVoi.length > 0) && ['áo mưa', 'rubber'].every((n) => vaCham.some((y) => y.id === CAO_SU && t.chuanKhop(y.ten) === n)),
  `${vaCham.length} tên BO_TRO va chạm`);
ca('4b-8 NGUOC: "móng tay giả" không va chạm (luật không dùng cụm này ở đâu khác), vẫn ra móng tay, không cảnh báo',
  r3[0]?.id === MONG && !r3[0].vaCham && !r3[0].khop.some((k) => k.vaCham));

// Bước 4b — (c) tên tiếng Anh của biểu được ghim; (d) lệch cùng mục
const tuong = ds.find((x) => x.id === 'nhom:3926:ct:5#tượng nhỏ và các đồ trang trí khác');
ca('4b-9: chốt tượng nhỏ 39264000 nay nhận được, trích en: ghim vào tên tiếng Anh của biểu (LUAT_EN)',
  tuong?.chot?.ma === '39264000' && tuong.chot.vet.some((b) => b.trich.some((y) => y.id.startsWith('en:') && y.lop === 'LUAT_EN')), tuong?.chot?.ma ?? tuong?.chotBiLoai);
const lech = ds.filter((x) => x.lechCungMuc);
ca('4b-10: cùng mục (11) mà MiniMax chốt hai mã 8 số khác nhau -> cả hai bên chot null, có lechCungMuc',
  lech.length >= 2 && lech.every((x) => x.chot === null && x.chotBiLoai.lyDo.includes('LECH_CUNG_MUC'))
  && lech.some((x) => x.id === CAO_SU) && lech.some((x) => x.id === 'nhom:3926:ct:14#vòng tránh thai'),
  lech.map((x) => `${x.id} (${x.chotBiLoai.ma}) lệch với ${x.lechCungMuc.join(', ')}`));

// Ca 5 — mọi căn cứ ghim được toạ độ
const hongGhim = canCu.filter((id) => !g.ghim(id, g.chu(id)).ok);
ca('ca 5: mọi id trong dinhNghia và thuoc.cau qua ghim(id, chu(id))', hongGhim.length === 0, `${canCu.length} id, hỏng ${hongGhim.length}`);
const hongTen = ds.flatMap((x) => x.tenKhac.filter((y) => y.lop !== 'BO_TRO' && !g.ghim(y.nguon, y.ten).ok).map((y) => `${x.id}: ${y.ten}`));
ca('ca 5b: tên chính và tên khác lớp LUAT/HUONG_DAN nguyên văn tại nguồn',
  hongTen.length === 0 && ds.every((x) => g.ghim(x.nguon, x.ten).ok), hongTen);
const hongChot = ds.filter((x) => x.chot).flatMap((x) => x.chot.vet.flatMap((b) => b.trich.filter((y) => !g.ghim(y.id, y.cau).ok).map((y) => `${x.id}: ${y.id}`)));
ca('ca 5c: mọi câu trích trong chot.vet ghim được', hongChot.length === 0,
  ds.filter((x) => x.chot).map((x) => `${x.id} -> ${x.chot.ma} (CHOT_${x.chot.cap})`));
ca('ca 5d: chot móng tay = 39269099 cấp 8', mong?.chot?.ma === '39269099' && mong.chot.cap === 8);

// M-87 — chiều ngược: tên thực thể NẰM TRONG câu khách
const r7a = t.timThucThe('Móng tay giả bằng nhựa');
ca('M87-1: "Móng tay giả bằng nhựa" -> Móng tay nhân tạo, kiểu NAM_TRONG_CAU qua tên "móng tay giả", không va chạm',
  r7a.length === 1 && r7a[0].id === MONG && r7a[0].kieuKhop === t.NAM_TRONG_CAU && t.chuanKhop(r7a[0].khop[0].ten) === 'móng tay giả' && !r7a[0].vaCham,
  tomTat(r7a));
const r7b = t.timThucThe('Móng tay giả');
ca('M87-2 NGUOC: "Móng tay giả" (trùng tên) vẫn TRUNG như cũ, không thành NAM_TRONG_CAU',
  r7b[0]?.id === MONG && r7b[0].kieuKhop === 'TRUNG' && !r7b[0].khop.some((k) => k.kieuKhop === t.NAM_TRONG_CAU));
const r7c = t.timThucThe('dũa móng tay giả');
ca('M87-3 NGUOC: "dũa móng tay giả" chỉ ra móng tay kiểu NAM_TRONG_CAU (là cửa vào, không phải phán quyết)',
  r7c.length === 1 && r7c[0].kieuKhop === t.NAM_TRONG_CAU, tomTat(r7c));
const r7d = t.timThucThe('khay đựng móng tay giả và tạp dề');
ca('M87-4: hai tên nằm trong câu -> tên khớp DÀI hơn đứng trước ("móng tay giả" trước "tạp dề")',
  r7d.length === 2 && r7d[0].id === MONG && r7d[1].id === 'nhom:3926:ct:3#tạp dề' && r7d.every((x) => x.kieuKhop === t.NAM_TRONG_CAU),
  r7d.map((x) => `${x.id} [${x.khop[0].ten}]`));
const r7e = t.timThucThe('Friction particles consisting of polymers of cashew nutshell liquid (CNSL)');
ca('M87-5: khớp kiểu cũ (TRUNG) đứng TRƯỚC khớp NAM_TRONG_CAU trong cùng kết quả',
  r7e.length >= 2 && r7e[0].kieuKhop === 'TRUNG' && r7e.slice(1).every((x) => x.kieuKhop === t.NAM_TRONG_CAU),
  r7e.map((x) => `${x.id} [${x.kieuKhop}]`));
const r7f = t.timThucThe('áo mưa nilon dùng một lần');
const iCs = r7f.findIndex((x) => x.id === CAO_SU);
ca('M87-6: va chạm BO_TRO giữ nguyên trong chiều ngược: áo mưa (tên luật) đứng đầu; bao cao su (nếu có) sau, vaCham + canhBao',
  r7f[0]?.id === AO_MUA && !r7f[0].vaCham && (iCs < 0 || (iCs > 0 && r7f[iCs].vaCham && r7f[iCs].canhBao)),
  r7f.map((x) => `${x.id} [${x.kieuKhop}${x.vaCham ? ', VA_CHAM' : ''}]`));
ca('M87-7 NGUOC: tên quá ngắn (1 âm tiết dưới 6 ký tự: "iud", "binky") không khớp ngược',
  t.timThucThe('dụng cụ đặt iud cho bác sĩ').length === 0 && t.timThucThe('đồ chơi binky cho bé').length === 0);
ca('M87-8 NGUOC: ranh giới chữ — tên không khớp vào giữa một chữ dài hơn ("áo mưax")', !t.timThucThe('bộ áo mưax nilon').some((x) => x.id === AO_MUA));

// cửa vào hướng A = thực thể ∪ câu luật (FTS5). M-87: FTS cả cụm rỗng → cụm con (CUM_CON), không còn rỗng.
const c1 = t.cuaVao('móng tay giả');
ca('cửa vào "móng tay giả": FTS cả cụm rỗng, câu luật chỉ từ cụm con 2 âm tiết (CUM_CON, có 33.04(c)); hạt giống từ thực thể vẫn có 39.26(13), 33.04(c), WCO 3926.90/13',
  c1.cau.length > 0 && c1.cau.every((x) => x.kieuKhop === 'CUM_CON' && ['móng tay', 'tay giả'].includes(t.chuanKhop(x.cumKhop)))
  && c1.cau.some((x) => x.id === 'nhom:3304:ct:12#1' || x.nut === 'bieu:3304')
  && ['nhom:3926:ct:16#1', 'nhom:3304:ct:12#1', 'wco:392690:13#1', 'bieu:3926', 'bieu:392690'].every((id) => c1.hatGiong.some((h) => h.id === id)),
  c1.hatGiong.map((h) => `${h.id} [${h.tu.join('+')}]`));
const c2 = t.cuaVao('móng tay nhân tạo');
ca('cửa vào "móng tay nhân tạo": hạt giống 33.04(c) có cả hai nguồn THUC_THE và FTS',
  c2.hatGiong.some((h) => h.id === 'nhom:3304:ct:12#1' && h.tu.includes('THUC_THE') && h.tu.includes('FTS')),
  c2.hatGiong.map((h) => `${h.id} [${h.tu.join('+')}]`));

console.log(`test-tri-thuc-thuc-the: ${dat}/${dat + truot} ca dat${khoangTrong.length ? `; KHOANG TRONG DA BIET: ${khoangTrong.length}` : ''}`);
for (const k of khoangTrong) console.log('  -', k);
process.exit(truot ? 1 : 0);
