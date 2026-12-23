// scripts/test-tri-thuc-thuc-the.mjs — Móng v2 bước 4 (ADR-0013): ca tay của LỚP THỰC THỂ Chương 39.
// Kết quả thật ghi ở docs/mong-v2/nhat-ky-khoan-c39.md, mục "Bước 4". Mỗi ca thuận có ca ngược.
// Chạy: node --no-warnings scripts/test-tri-thuc-thuc-the.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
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

// Thực thể TÊN THỊ TRƯỜNG (từ điển hai mô hình đồng thuận, bước 6c) không phải chữ luật: các ca về thực thể chữ luật
// dưới đây xét trên kết quả đã bỏ chúng; ca riêng của tên thị trường ở cuối tệp.
const luat = (r) => r.filter((x) => !x.id.startsWith('thi-truong:'));
// Ca 1 — chữ của luật
const r1 = luat(t.timThucThe('móng tay nhân tạo'));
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
const r3 = luat(t.timThucThe('móng tay giả'));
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
// M-88 lô 3 (QT 01/12): có Ch.40 thì "bao cao su" ra thêm 4014.10 (bao tránh thai bằng cao su lưu hoá) — đúng luật, tên chung
// của hai chất liệu. Ca này giữ điều cốt lõi trên thực thể chú giải 3926: lớp khớp là lớp luật, tên Gemma không che mất.
const r4h39 = r4h.find((x) => x.id.startsWith('nhom:3926:'));
ca('ca 4h: khi chữ luật đã gọi tên thì lopKhop là lớp luật, tên Gemma trùng hẳn không che mất ("bao cao su"; có cả 3926 và 4014.10)',
  !!r4h39 && r4h39.lopKhop === 'HUONG_DAN' && r4h39.khop[0].laTenChinh && r4h.some((x) => x.id.startsWith('bieu:40141000#')),
  tomTat(r4h).map((x) => ({ id: x.id, lopKhop: x.lopKhop, khop: x.khop })));
const loaiChot = ds.filter((x) => x.chotBiLoai);
ca('ca 4g: chốt MiniMax bị loại (trích không ghim được hoặc lệch cùng mục) thì chot null và ghi lý do',
  loaiChot.every((x) => x.chot === null && x.chotBiLoai.lyDo.length > 0 && (!x.chotBiLoai.lyDo.includes('TRICH_KHONG_GHIM') || x.chotBiLoai.trichHong.length > 0)),
  loaiChot.map((x) => `${x.id}: ${x.chotBiLoai.ma} — ${x.chotBiLoai.lyDo.join('+')}${x.chotBiLoai.trichHong.length ? ' ' + x.chotBiLoai.trichHong.map((h) => `${h.id} ${h.lyDo}`).join(', ') : ''}`));

// Bước 4b — (a) quy tắc tên thứ hai: món được kể tên sau từ dẫn trong mục mô tả dài
// M-88 lô A1: có thực thể nút Ch.62 thì dòng biểu 6201/6202 ("...Áo khoác ngoài, áo mưa...", lớp LUAT) xếp trước thực thể chú giải
// 39.26 mục (1) giống cơ chế 4b-4; điều cốt lõi giữ nguyên: trong các thực thể không phải nút dòng biểu, 39.26 mục (1) đứng đầu,
// không va chạm, và bao cao su (nếu có) luôn đứng sau cả hai kèm vaCham=true + cảnh báo.
const r6 = t.timThucThe('áo mưa');
const AO_MUA = 'nhom:3926:ct:3#áo mưa';
const CAO_SU = 'nhom:3926:ct:14#bao cao su tránh thai (phòng ngừa)';
const iAoMua = r6.findIndex((x) => x.id === AO_MUA);
const iCaoSu = r6.findIndex((x) => x.id === CAO_SU);
const r6KhongNut = r6.filter((x) => !/^bieu:\d{8}#/.test(x.id));
ca('4b-1: "áo mưa" -> thực thể lớp luật đứng đầu; 39.26 mục (1) đứng đầu nhóm không phải nút; bao cao su (nếu có) đứng sau, vaCham=true, có cảnh báo',
  r6[0] && !r6[0].vaCham && r6KhongNut[0]?.id === AO_MUA && iAoMua >= 0 && r6[iAoMua].lopKhop === 'HUONG_DAN' && !r6[iAoMua].vaCham && r6[iAoMua].dinhNghia.includes('nhom:3926:ct:3#1')
  && (iCaoSu < 0 || (iCaoSu > iAoMua && r6[iCaoSu].vaCham && r6[iCaoSu].canhBao && r6[iCaoSu].khop.every((k) => k.lop === 'BO_TRO' && k.vaCham) && r6[iCaoSu].khop[0].vaChamVoi.includes(AO_MUA))),
  r6.map((x) => ({ id: x.id, lopKhop: x.lopKhop, vaCham: x.vaCham, khop: x.khop.map((k) => `${k.ten} [${k.lop}${k.vaCham ? ', VA_CHAM ' + k.vaChamVoi.slice(0, 3).join(' ') : ''}]`) })));
const lietKe = ds.filter((x) => x.quyTacTen === 'LIET_KE_SAU_TU_DAN');
const tenLk = (n) => lietKe.filter((x) => x.nguon === n).map((x) => x.ten);
ca('4b-2: 39.26 mục (1) kể đủ 5 món sau "ví dụ,"', JSON.stringify(tenLk('nhom:3926:ct:3')) === JSON.stringify(['tạp dề', 'dây lưng', 'yếm trẻ con', 'áo mưa', 'vải lót áo']), tenLk('nhom:3926:ct:3'));
ca('4b-3: 39.26 mục (12) kể 10 món sau "như", giữ nguyên văn cả ngoặc; "và" chỉ tách khi hai vế dài',
  tenLk('nhom:3926:ct:15').length === 10 && tenLk('nhom:3926:ct:15').includes('móc treo') && tenLk('nhom:3926:ct:15').includes('con số và chữ cái')
  && tenLk('nhom:3926:ct:15').includes('chân đệm đặt dưới đồ nội thất'), tenLk('nhom:3926:ct:15'));
// Thực thể NÚT (tên = đường cha nguyên văn của dòng biểu, lớp LUAT) khớp mọi cụm con của dòng: "tay cầm" nằm trong dòng
// 3926.90.20 "...khung và tay cầm kèm theo". Ý của ca giữ nguyên: trong các thực thể KHÔNG phải nút, mục (12) đứng đầu.
const khongNut = (r) => r.filter((x) => !/^bieu:\d{8}#/.test(x.id));
ca('4b-4: tìm theo chữ khách gõ không dấu ngoặc: "mặt kính đồng hồ", "tay cầm" ra mục (12) (đứng đầu các thực thể không phải nút)',
  khongNut(t.timThucThe('mặt kính đồng hồ'))[0]?.nguon === 'nhom:3926:ct:15' && khongNut(t.timThucThe('tay cầm'))[0]?.nguon === 'nhom:3926:ct:15',
  [t.timThucThe('mặt kính đồng hồ')[0]?.id, t.timThucThe('tay cầm')[0]?.id]);
if (t.timThucThe('tay cầm')[0]?.nguon !== 'nhom:3926:ct:15') {
  khoangTrong.push('4b-4: thực thể nút (lớp LUAT, tên là đường cha) xếp TRƯỚC thực thể chú giải khi câu khách là cụm con của dòng biểu ("tay cầm" -> 3926.90.20); xếp hạng nằm ở lib/tri-thuc/thuc-the.js (ngoài PR dữ liệu)');
}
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
  hongTen.length === 0 && ds.every((x) => x.nguon.startsWith('thi-truong:') || (x.duongCha ? x.duongCha.every((n, i) => g.ghim(n, x.ten.split(' > ')[i]).ok) && x.ten.split(' > ').length === x.duongCha.length : g.ghim(x.nguon, x.ten).ok)), hongTen);
const hongChot = ds.filter((x) => x.chot).flatMap((x) => x.chot.vet.flatMap((b) => b.trich.filter((y) => !g.ghim(y.id, y.cau).ok).map((y) => `${x.id}: ${y.id}`)));
ca('ca 5c: mọi câu trích trong chot.vet ghim được', hongChot.length === 0,
  ds.filter((x) => x.chot).map((x) => `${x.id} -> ${x.chot.ma} (CHOT_${x.chot.cap})`));
ca('ca 5d: chot móng tay = 39269099 cấp 8', mong?.chot?.ma === '39269099' && mong.chot.cap === 8);

// M-87 — chiều ngược: tên thực thể NẰM TRONG câu khách
const r7a = luat(t.timThucThe('Móng tay giả bằng nhựa'));
ca('M87-1: "Móng tay giả bằng nhựa" -> Móng tay nhân tạo, kiểu NAM_TRONG_CAU qua tên "móng tay giả", không va chạm',
  r7a.length === 1 && r7a[0].id === MONG && r7a[0].kieuKhop === t.NAM_TRONG_CAU && t.chuanKhop(r7a[0].khop[0].ten) === 'móng tay giả' && !r7a[0].vaCham,
  tomTat(r7a));
const r7b = t.timThucThe('Móng tay giả');
ca('M87-2 NGUOC: "Móng tay giả" (trùng tên) vẫn TRUNG như cũ, không thành NAM_TRONG_CAU',
  r7b[0]?.id === MONG && r7b[0].kieuKhop === 'TRUNG' && !r7b[0].khop.some((k) => k.kieuKhop === t.NAM_TRONG_CAU));
const r7c = luat(t.timThucThe('dũa móng tay giả'));
ca('M87-3 NGUOC: "dũa móng tay giả" chỉ ra móng tay kiểu NAM_TRONG_CAU (là cửa vào, không phải phán quyết)',
  r7c.length === 1 && r7c[0].kieuKhop === t.NAM_TRONG_CAU, tomTat(r7c));
const r7d = luat(t.timThucThe('khay đựng móng tay giả và tạp dề'));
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

// Thực thể NÚT: mỗi dòng 8 số Chương 39 là một thực thể, tên khác lấy từ hồ sơ đọc một lần đã duyệt
const fs = require('node:fs');
const path = require('node:path');
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const docJ = (tep) => fs.readFileSync(path.join(GOC, tep), 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
const dong39 = docJ('data/luat-goc/bieu.jsonl').filter((o) => /^bieu:39\d{6}$/.test(o.id) && o.cap === 'DONG');
const nut = ds.filter((x) => x.duongCha);
const demNut = new Map(); for (const x of nut) demNut.set(x.nguon, (demNut.get(x.nguon) || 0) + 1);
const saiDem = dong39.filter((o) => demNut.get(o.id) !== 1).map((o) => `${o.id}: ${demNut.get(o.id) || 0}`);
ca('nut-1: mỗi dòng 8 số Chương 39 có ĐÚNG một thực thể nút, không thừa thực thể nút nào',
  dong39.length > 0 && saiDem.length === 0 && nut.length === dong39.length, `${dong39.length} dòng, ${nut.length} thực thể nút, lệch ${saiDem.length}`);
const thuocHong = ds.flatMap((x) => x.thuoc.filter((y) => !g.chu(y.cau)).map((y) => `${x.id}: ${y.cau}`));
ca('nut-2: mọi thuoc.cau (mọi thực thể) đọc được bằng chu()', thuocHong.length === 0, thuocHong.slice(0, 5));
ca('nut-3: thực thể nút trỏ chính dòng của nó, câu luật là câu của dòng, không chốt',
  nut.every((x) => x.thuoc.length === 1 && x.thuoc[0].nut === x.nguon && x.thuoc[0].cau.startsWith(`${x.nguon}#`) && x.chot === null));
const loaiKhac = nut.filter((x) => dong39.find((o) => o.id === x.nguon)?.loaiKhac);
ca('nut-4: dòng "Loại khác" không đứng trơ trọi: tên có đường cha từ nhóm 4 số',
  loaiKhac.length > 0 && loaiKhac.every((x) => x.duongCha[0] === `bieu:${x.nguon.slice(5, 9)}` && x.ten.split(' > ').length >= 2 && t.chuanKhop(x.ten) !== 'loại khác'),
  `${loaiKhac.length} dòng Loại khác; ví dụ: ${loaiKhac[0]?.ten}`);
const tk = new Map(docJ('data/ho-so-ma/doc-mot-lan/39/ten-khac.jsonl').filter((o) => o.kiemDuyet === 'DA_DUYET').map((o) => [o.ma, o]));
const tbTen39 = new Map();
for (const o of docJ('data/thuc-the/nguon/ten-tb-tchq-39.jsonl')) {
  if (!o || !o.ma) continue;
  if (!tbTen39.has(o.ma)) tbTen39.set(o.ma, []);
  tbTen39.get(o.ma).push(o);
}
const tenNut = nut.flatMap((x) => x.tenKhac.map((y) => ({ id: x.nguon, ...y })));
ca('nut-5: tên khác của thực thể nút đều từ ten-khac.jsonl đã duyệt hoặc ten-tb-tchq-39.jsonl của đúng dòng; BO_TRO giữ canCu, lớp luật thì nguyên văn tại câu canCu',
  tenNut.length > 0
  && tenNut.some((y) => typeof y.nguon === 'string' && y.nguon.startsWith('tb-tchq:'))
  && tenNut.some((y) => !String(y.nguon || '').startsWith('tb-tchq:'))
  && tenNut.every((y) => {
    if (y.lop === 'BO_TRO' && typeof y.nguon === 'string' && y.nguon.startsWith('tb-tchq:')) {
      return (tbTen39.get(y.id) || []).some((z) => z.ten.normalize('NFC').trim() === y.ten
        && y.nguon === `tb-tchq:${String(z.so?.[0] ?? '')}`
        && (z.canCu?.[0] ?? null) === y.canCu);
    }
    return tk.get(y.id)?.tenKhac.some((z) => z.ten.normalize('NFC').trim() === y.ten
      && (y.lop === 'BO_TRO' ? y.nguon === `ten-khac:${y.id}` && (z.canCu ?? null) === y.canCu : y.nguon === z.canCu && g.ghim(y.nguon, y.ten).ok));
  }),
  `${tenNut.length} tên khác trên ${nut.filter((x) => x.tenKhac.length).length} thực thể nút`);
ca('nut-6: mọi thực thể nút ghi kết quả đọc một lần (ĐÚNG / CHƯA ĐỦ DỮ KIỆN)',
  nut.every((x) => ['ĐÚNG', 'CHƯA ĐỦ DỮ KIỆN'].includes(x.docMotLan?.ketQua)));
const n1 = t.timThucThe('LDPE dạng lỏng hoặc nhão');
ca('nut-7: tên đã duyệt "LDPE dạng lỏng hoặc nhão" mở cửa vào dòng 3901.10.19 (Loại khác), lớp BO_TRO, không chốt',
  n1.some((x) => x.nguon === 'bieu:39011019' && x.lopKhop === 'BO_TRO' && x.chot === null && x.thuoc[0].nut === 'bieu:39011019'), n1.map((x) => x.id));
const n2 = nut.find((x) => x.nguon === 'bieu:39263000');
ca('nut-8 NGUOC: tên đã có ở thực thể CHỐT về cùng dòng (Phụ kiện nội thất nhựa -> 39263000) không lặp ở thực thể nút',
  !!n2 && !n2.tenKhac.some((y) => t.chuanKhop(y.ten) === 'phụ kiện nội thất nhựa')
  && ds.some((x) => x.chot?.ma === '39263000' && x.tenKhac.some((y) => t.chuanKhop(y.ten) === 'phụ kiện nội thất nhựa')));
ca('nut-9 NGUOC: chuỗi vô nghĩa không ra thực thể nút nào', t.timThucThe('zzqx không có thật').length === 0);

// Thực thể TÊN THỊ TRƯỜNG (bước 6c): hai mô hình mạnh giải độc lập ra cùng mã 8 số
// Tên thị trường có chốt nằm ở tệp của chương ĐÍCH (mã 84.83 lấy từ danh sách Ch.39 nằm trong 84.jsonl): xét mọi chương đã dựng.
const CHUONG_DA_DUNG = fs.readdirSync(path.join(GOC, 'data/thuc-the')).filter((f) => /^\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 2)).sort();
const dsTatCa = CHUONG_DA_DUNG.flatMap((ch) => t.napThucThe(ch));
const ttt = dsTatCa.filter((x) => x.quyTacTen === 'TEN_THI_TRUONG_DONG_THUAN');
// Nguồn 6c của MỌI chương (ten-thi-truong[-trong-tai|-can-hoi]-<CH>.json): tên lấy từ danh sách chương này có thể chốt mã chương
// khác (nằm ở tệp chương đích), nên so trên hợp mọi tệp nguồn với hợp mọi chương đã dựng. Chỉ tính mục có mã thuộc chương đã dựng.
const NGUON_DIR = path.join(GOC, 'data/thuc-the/nguon');
const docNguon = (loai) => fs.readdirSync(NGUON_DIR).filter((f) => new RegExp(`^ten-thi-truong${loai}-\\d{2}\\.json$`).test(f)).sort()
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(NGUON_DIR, f), 'utf8')));
const daDung = (o) => CHUONG_DA_DUNG.includes(String(o.ma || '').slice(0, 2));
const nguonTtt = docNguon('').filter(daDung);
ca('ttt-1: mỗi mục từ điển là một thực thể tên thị trường, chốt đúng mã đồng thuận, cấp 8, kiemCheo A/B khớp',
  ttt.length === nguonTtt.length && nguonTtt.every((o) => ttt.some((x) => x.nguon === `thi-truong:${o.id}` && x.chot?.ma === o.ma && x.chot.cap === 8
    && x.chot.kiemCheo.khop === true && x.chot.kiemCheo.A === o.moHinhA && x.chot.kiemCheo.B === o.moHinhB)), `${ttt.length} thực thể`);
const bieuMa = new Set(docJ('data/luat-goc/bieu.jsonl').filter((o) => o.cap === 'DONG').map((o) => o.id));
ca('ttt-2: chốt là dòng 8 số có trong biểu; mọi thuoc.cau và trích vết đọc được bằng chu() và ghim được',
  ttt.every((x) => bieuMa.has(`bieu:${x.chot.ma}`) && x.thuoc.every((y) => g.chu(y.cau) != null)
    && x.chot.vet.every((b) => b.trich.every((y) => g.chu(y.id) != null && g.ghim(y.id, y.cau).ok))));
const BAC_HOP_LE = new Set(['4 số', '5 số', '6 số', '7 số', '8 số', 'tiêu đề']);
ca('ttt-3: vết đi từ 4 → (5/6/7/tiêu đề) → 8 liên tiếp, mỗi bậc là tiền tố của mã chốt',
  ttt.every((x) => {
    const v = x.chot.vet;
    if (v.length < 3 || v[0].bac !== '4 số' || v[v.length - 1].bac !== '8 số') return false;
    if (!v.some((b) => b.bac === '6 số')) return false;
    let prev = '';
    return v.every((b) => {
      if (!BAC_HOP_LE.has(b.bac)) return false;
      const c = b.chon.slice(5).split(':')[0];
      const ok = x.chot.ma.startsWith(c) && c.length >= prev.length;
      prev = c;
      return ok;
    });
  }));
const gd = nguonTtt.filter((o) => (o.giaDinh || []).length);
ca('ttt-4: mỗi giả định là một mục thuoc GIA_DINH_DONG_THUAN, giữ nguyên chữ, trỏ dòng được chốt',
  gd.length > 0 && gd.every((o) => { const x = ttt.find((y) => y.nguon === `thi-truong:${o.id}`); const ds2 = x.thuoc.filter((y) => y.theo === 'GIA_DINH_DONG_THUAN');
    return o.giaDinh.filter((s) => String(s).trim()).every((s) => ds2.some((y) => y.dieuKien === String(s).normalize('NFC').trim())) && ds2.every((y) => y.nut === `bieu:${x.chot.ma}`); }),
  `${gd.length} mục có giả định`);
ca('ttt-5: tên thị trường là lớp BO_TRO (không phải chữ luật), mã ngoài chương ghi chuongDich',
  ttt.every((x) => x.lopTen === 'BO_TRO' && x.chuongDich === x.chot.ma.slice(0, 2)) && ttt.some((x) => x.chuongDich !== '39'));
const dc = t.timThucThe('Dây Curoa');
ca('ttt-6: "Dây Curoa" khớp TRÙNG tên thị trường, lớp BO_TRO, chốt 39269053', dc.some((x) => x.nguon === 'thi-truong:t39:0000' && x.kieuKhop === 'TRUNG' && x.lopKhop === 'BO_TRO' && x.chot?.ma === '39269053'), dc.map((x) => x.id));

// Tên thị trường qua TRỌNG TÀI (2/3 mô hình mạnh khớp) và tên CẦN HỎI KHÁCH: phủ trọn các tên của chương
const nguonTT = docNguon('-trong-tai').filter(daDung);
// Tên cần hỏi nằm ở chương của tệp nguồn. DUNG_HOI mà vet rỗng (hai mô hình cùng hỏi nhưng lệch nhóm ngay bậc 4, không có nút
// chung để ghim câu hỏi) thì bộ dựng bỏ qua có ghi lý do (DUNG_HOI_KHONG_CO_VET): không có thực thể, cũng không có kết luận.
const nguonHoiTatCa = docNguon('-can-hoi').filter((o) => CHUONG_DA_DUNG.includes(String(o.id).slice(1, 3)));
const nguonHoi = nguonHoiTatCa.filter((o) => !(o.ketQua === 'DUNG_HOI' && !(o.vet || []).length));
const tTT = dsTatCa.filter((x) => x.quyTacTen === 'TEN_THI_TRUONG_TRONG_TAI');
const tHoi = dsTatCa.filter((x) => x.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI');
ca('ttt-7: mỗi tên trọng tài là một thực thể chốt đúng mã, kiemCheo {A bên thắng, B trọng tài, khop, cach TRONG_TAI}, vết đủ 4 → 6 → 8 ghim được',
  tTT.length === nguonTT.length && nguonTT.every((o) => tTT.some((x) => x.nguon === `thi-truong:${o.id}` && x.chot?.ma === o.ma && x.chot.cap === 8
    && x.chot.kiemCheo.cach === 'TRONG_TAI' && x.chot.kiemCheo.khop === true && x.chot.kiemCheo.A === o.moHinhA && x.chot.kiemCheo.B === o.moHinhB
    && x.chot.vet.map((b) => b.bac).filter((b) => /^[468] số$/.test(b)).join() === '4 số,6 số,8 số' && x.chot.vet.every((b) => b.trich.every((y) => g.ghim(y.id, y.cau).ok)))), `${tTT.length} thực thể`);
ca('ttt-8: mỗi tên cần hỏi là một thực thể KHÔNG chốt, hoiKhach giữ nguyên câu hỏi và thiếu, bậc hỏi 4 (HOI_BAC_4) hoặc sau bậc đã chắc (DUNG_HOI)',
  tHoi.length === nguonHoi.length && nguonHoi.every((o) => tHoi.some((x) => x.nguon === `thi-truong:${o.id}` && x.chot === null
    && x.hoiKhach.ketQua === o.ketQua && x.hoiKhach.cauHoi.join('\n') === o.cauHoi.map((s) => String(s).normalize('NFC').trim()).join('\n')
    && (o.ketQua === 'HOI_BAC_4' ? x.hoiKhach.bac === 4 : x.hoiKhach.bac === Math.min(8, Math.max(...o.vet.map((v) => v.bac)) + 2)))), `${tHoi.length} thực thể`);
ca('ttt-9: ứng viên của tên cần hỏi là nút biểu (nhóm 4 số với HOI_BAC_4), câu luật đọc được bằng chu()',
  tHoi.every((x) => x.thuoc.length > 0 && x.thuoc.every((y) => bieuMa.has(y.nut) || /^bieu:\d{4,7}$/.test(y.nut)) && x.thuoc.every((y) => g.chu(y.cau) != null))
  && tHoi.filter((x) => x.hoiKhach.ketQua === 'HOI_BAC_4').every((x) => x.thuoc.every((y) => /^bieu:\d{4}$/.test(y.nut) && y.theo === 'UNG_VIEN_HOI')));
const idTen = dsTatCa.filter((x) => x.nguon.startsWith('thi-truong:')).map((x) => x.nguon);
ca('ttt-10: ba nguồn tên thị trường không trùng id, mỗi id đúng một thực thể', new Set(idTen).size === idTen.length && idTen.length === nguonTtt.length + nguonTT.length + nguonHoi.length,
  `${idTen.length} tên`);
const boQuaHoi = nguonHoiTatCa.filter((o) => !nguonHoi.includes(o));
ca('ttt-10b NGUOC: tên cần hỏi DUNG_HOI không có vet chung thì không thành thực thể (không bịa nút để hỏi)',
  boQuaHoi.every((o) => !idTen.includes(`thi-truong:${o.id}`)), `${boQuaHoi.length} mục bỏ qua`);

// Mọi chương đã dựng: tên có chốt nằm đúng tệp chương đích; mỗi dòng 8 số có đúng một thực thể nút (chương có hồ sơ đọc một lần)
const saiTep = CHUONG_DA_DUNG.flatMap((ch) => t.napThucThe(ch).filter((x) => x.nguon.startsWith('thi-truong:') && x.chot && x.chot.ma.slice(0, 2) !== ch).map((x) => `${ch}: ${x.id}`));
ca('ttt-11: tên thị trường có chốt nằm ở tệp của chương đích (không còn mã ngoài chương trong 39.jsonl)', saiTep.length === 0
  && t.napThucThe(39).every((x) => !x.chot || !x.nguon.startsWith('thi-truong:') || x.chot.ma.startsWith('39')), saiTep.slice(0, 5));
const bieuDong = docJ('data/luat-goc/bieu.jsonl').filter((o) => o.cap === 'DONG');
for (const ch of CHUONG_DA_DUNG.filter((c) => fs.existsSync(path.join(GOC, 'data/ho-so-ma/doc-mot-lan', c, 'ten-khac.jsonl')))) {
  const dongCh = bieuDong.filter((o) => o.id.startsWith(`bieu:${ch}`) && o.id.length === 13);
  const dem = new Map(); for (const x of t.napThucThe(ch)) if (x.duongCha) dem.set(x.nguon, (dem.get(x.nguon) || 0) + 1);
  const lech = dongCh.filter((o) => dem.get(o.id) !== 1);
  const cauHong = t.napThucThe(ch).flatMap((x) => x.thuoc.filter((y) => !g.chu(y.cau) || !g.ghim(y.cau, g.chu(y.cau)).ok).map((y) => `${x.id}: ${y.cau}`));
  ca(`nut-${ch}: Ch.${ch} mỗi dòng 8 số có đúng một thực thể nút, không thừa; mọi thuoc.cau đọc được và ghim được`,
    dongCh.length > 0 && lech.length === 0 && dem.size === dongCh.length && cauHong.length === 0, `${dongCh.length} dòng, lệch ${lech.length}, câu hỏng ${cauHong.length}`);
}

// Đường dẫn trong *.jsonl luôn dùng `/` bất kể máy dựng trên Windows hay Linux
const duongDanSai = CHUONG_DA_DUNG.flatMap((ch) =>
  docJ(`data/thuc-the/${ch}.jsonl`).flatMap((x) =>
    [x.docMotLan?.tep, x.tep]
      .filter((p) => typeof p === 'string' && p.includes('\\'))
      .map((p) => `${ch}/${x.id}: ${p}`)
  )
);
ca('duong-dan: mọi docMotLan.tep và tep trong data/thuc-the/*.jsonl dùng / (không chứa \\)',
  duongDanSai.length === 0, `${CHUONG_DA_DUNG.length} chương, lỗi ${duongDanSai.length}${duongDanSai.length ? ': ' + duongDanSai.slice(0, 3).join('; ') : ''}`);

// Chương 98 (M-88): 457 dòng thực thể + liên kết maTuongUng tất định + khoá chặn rò sang tra cứu thường
{
  const ds98 = t.napThucThe(98);
  const bieuAll = new Map(docJ('data/luat-goc/bieu.jsonl').map((o) => [o.id, o]));
  const thieuMa98 = [...bieuAll.values()].filter((o) => o.id.startsWith('bieu:98') && o.cap === 'DONG_THIEU_MA');
  const dong98 = [...bieuAll.values()].filter((o) => o.id.startsWith('bieu:98') && o.cap === 'DONG');
  ca('ch98-1: 98.jsonl phủ đủ 457/457 nút DONG, bỏ qua 4 DONG_THIEU_MA (khongMa: true), 0 chốt',
    dong98.length === 457 && ds98.length === 457 && thieuMa98.length === 4 && thieuMa98.every((o) => o.khongMa && !ds98.some((x) => x.nguon === o.id))
    && ds98.every((x) => x.chot === null), `${ds98.length} thực thể, ${thieuMa98.length} DONG_THIEU_MA`);

  const tuyBanChat = ['98190000', '98200000', '98221000', '98222000', '98223000', '98224000', '98225000', '98229000'];
  const coTuongUng = ds98.filter((x) => Array.isArray(x.maTuongUng) && x.maTuongUng.length > 0);
  const tu9811a = ds98.find((x) => x.nguon === 'bieu:98110010');
  const tu9811b = ds98.find((x) => x.nguon === 'bieu:98110090');
  const biaBanChat = tuyBanChat.filter((m) => { const x = ds98.find((y) => y.nguon === `bieu:${m}`); return !x || x.maTuongUng != null || x.chot !== null; });
  ca('ch98-2: liên kết maTuongUng tất định (447 bieu + 2 dòng 98110010/98110090 → 7228/7229 = 449), 0 bịa mã gốc trên 8 dòng "Tùy theo bản chất..."',
    coTuongUng.length === 449
    && coTuongUng.every((x) => x.maTuongUng.every((m) => /^\d{4,8}$/.test(m) && !m.startsWith('98') && bieuAll.has(`bieu:${m}`)))
    && JSON.stringify(tu9811a?.maTuongUng) === JSON.stringify(['7228'])
    && JSON.stringify(tu9811b?.maTuongUng) === JSON.stringify(['7229'])
    && biaBanChat.length === 0,
    `coTuongUng=${coTuongUng.length}, 9811=${JSON.stringify([tu9811a?.maTuongUng, tu9811b?.maTuongUng])}, biaBanChat=${biaBanChat.length}`);

  const la98 = (r) => r.filter((x) => /^bieu:98/.test(x.nguon || '') || /^nut-98:/.test(x.id || '') || /^98/.test(x.chot?.ma || ''));
  const cauThuong = [
    'mặt hàng thép cuộn', 'bột nhôm', 'thép hợp kim', 'Tôm hùm Na Uy', 'vải 98% cotton', 'xe tải 1998',
    'thép hợp kim 9800 kg', 'thép hợp kim công suất 9850 W', 'thép hợp kim độ tinh khiết 98.50%',
    'máy ép thủy lực 9800 kg', 'máy bơm 9850 W', 'bột nhôm 9800 kg', 'vải cotton 98.50%', 'nhôm 9800',
  ];
  const roThuong = cauThuong.filter((q) => la98(t.timThucThe(q)).length > 0);
  ca('ch98-3 NGUOC: câu thường hoặc chứa thông số 9800 kg / 9850 W / 98.50% → 0 thực thể Chương 98 lọt ra và giữ nguyên khớp thường',
    roThuong.length === 0
    && t.timThucThe('bột nhôm').some((x) => /^bieu:7603/.test(x.nguon))
    && t.timThucThe('máy ép thủy lực').some((x) => /^bieu:84/.test(x.nguon || ''))
    && t.timThucThe('máy ép thủy lực 9800 kg').some((x) => /^thi-truong:t84:/.test(x.nguon || ''))
    && t.timThucThe('thép hợp kim').some((x) => /^bieu:72/.test(x.nguon))
    && t.timThucThe('bột từ của sắt 9800 kg').some((x) => /^thi-truong:t72:/.test(x.nguon || '')),
    `roThuong=${JSON.stringify(roThuong)}`);

  // Chặn rò cả qua cuaVaoMoRong khi cờ TRI_THUC_THEO_NGHIA bật và tìm nghĩa giả trả thực thể 98
  const timNghiaGia98 = async () => [
    { id: 'nut-98:bieu:98229000', ten: 'Bột nhôm khác hàm lượng Al>85%', diem: 0.99, timBang: 'nghia', chuong: '98' },
    { id: 'bieu:98110010', ten: 'Thép hợp kim', diem: 0.95, timBang: 'nghia' },
  ];
  const cauMoRong = ['máy bơm 9850 W', 'bột nhôm 9800 kg', 'vải cotton 98.50%', 'nhôm 9800'];
  const moRongLo98 = [];
  await Promise.all(cauMoRong.map(async (q) => {
    const rm = await t.cuaVaoMoRong(q, { batNghia: true, timNghia: timNghiaGia98, embedder: async () => [1, 0] });
    if (la98(rm.thucThe || []).length > 0) moRongLo98.push(q);
  }));
  ca('ch98-3b NGUOC cuaVaoMoRong: cờ bật với timNghia giả trả 98 vẫn chặn 0 thực thể 98 trên câu mang thông số',
    moRongLo98.length === 0, `moRongLo98=${JSON.stringify(moRongLo98)}`);

  const r98a = t.timThucThe('chương 98 thép hợp kim');
  const r98b = t.timThucThe('9811');
  const r98c = t.timThucThe('nhóm 9811');
  const r98d = t.timThucThe('mã 98110010');
  const r98e = t.timThucThe('chương 98 bột nhôm');
  ca('ch98-4: hỏi đích danh Chương 98 / "chương 98 thép hợp kim" / "9811" → trả đúng thực thể Chương 98',
    r98a.some((x) => x.nguon === 'bieu:98110010') && r98a.every((x) => /^bieu:98/.test(x.nguon))
    && r98b.length === 2 && r98b.some((x) => x.nguon === 'bieu:98110010') && r98b.some((x) => x.nguon === 'bieu:98110090')
    && r98c.length === 2 && r98d.length === 1 && r98d[0].nguon === 'bieu:98110010' && r98d[0].kieuKhop === 'TRUNG'
    && r98e.length === 1 && r98e[0].nguon === 'bieu:98229000' && r98e[0].maTuongUng === undefined,
    JSON.stringify({ a: r98a.map((x) => x.nguon), b: r98b.map((x) => x.nguon), d: r98d.map((x) => x.nguon), e: r98e.map((x) => x.nguon) }));
}

console.log(`test-tri-thuc-thuc-the: ${dat}/${dat + truot} ca dat${khoangTrong.length ? `; KHOANG TRONG DA BIET: ${khoangTrong.length}` : ''}`);
for (const k of khoangTrong) console.log('  -', k);
process.exit(truot ? 1 : 0);
