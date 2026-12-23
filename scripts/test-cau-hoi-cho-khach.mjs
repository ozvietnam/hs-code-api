#!/usr/bin/env node
import './test-isolate-data.mjs';
// Câu hỏi cổng sổ tay gửi KHÁCH phải trả lời được bằng Có / Không; câu cho mô hình giải trình (challenge.questionVi) giữ nguyên.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { cauHoiChoKhach, cauHoiSoTay, chuKhach } = require('../lib/so-tay-cau-hoi.js');
const { soTayGates } = require('../lib/so-tay-gates.js');

let pass = 0; let fail = 0;
const ca = (ten, dung, them = '') => { if (dung) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten} ${JSON.stringify(them).slice(0, 500)}`); } };
const NOI_BO = /trích nguyên văn|nêu đặc điểm|nêu bằng chứng|hồ sơ ghi|chọn nhóm khác/iu;

const ch = (gate, questionVi, them = {}) => ({ gate, h4: '9031', questionVi, reasonVi: '', ...them });
const LT = (x) => cauHoiChoKhach(ch('SO_TAY_LOAI_TRU', `Hàng có thuộc diện "${x}" không? Nếu có → nhóm 90.32; nếu không → nêu đặc điểm (trích nguyên văn hồ sơ) cho thấy hàng KHÔNG thuộc diện loại trừ này.`));
ca('loại trừ: câu có–không, không nêu nhóm', LT('Cảm biến để điều khiển tự động') === 'Hàng có phải là "Cảm biến để điều khiển tự động" không?', LT('Cảm biến để điều khiển tự động'));
ca('loại trừ: chữ sổ tay dẫn chú giải, nhóm thì bỏ phần dẫn', LT('Cảm biến quang để điều chỉnh hoặc kiểm soát tự động theo Chú giải 7 Chương 90 thuộc nhóm 90.32') === 'Hàng có phải là "Cảm biến quang để điều chỉnh hoặc kiểm soát tự động" không?', LT('Cảm biến quang để điều chỉnh hoặc kiểm soát tự động theo Chú giải 7 Chương 90 thuộc nhóm 90.32'));
ca('ngưỡng: nói ngoại lệ bằng chữ',
  cauHoiChoKhach(ch('SO_TAY_NGUONG', 'Hồ sơ ghi 5, 7 kg — trái ngưỡng <= 3 của nhóm 90.31. Hàng có thuộc ngoại lệ không? Nếu không → chọn nhóm khác.', { reasonVi: 'Điều kiện vào nhóm 90.31: khoi_luong <= 3 kg, hồ sơ ghi 5 kg (ngoại lệ không giới hạn: loại A; loại B).' }))
    === 'Thông số hàng là 5, 7 kg, trong khi loại hàng này phải không quá 3. Hàng có thuộc trường hợp ngoại lệ "loại A; loại B" không?');
ca('ngưỡng giữa hai phân nhóm: hỏi đúng tên hàng và thông số',
  cauHoiChoKhach(ch('SO_TAY_NGUONG', 'Hàng là động cơ một chiều có thông số 500 W (<= 750 W) phải xét phân nhóm 8501.31 (850131), không xếp vào 8501.32? (Có → xét 850131; Không → nêu căn cứ vượt ngưỡng 750 W hoặc thuộc vế khác.)'))
    === 'Hàng có đúng là động cơ một chiều có thông số 500 W không?');
ca('bộ phận: hai chiều đều thành câu có–không, không nêu mã',
  cauHoiChoKhach(ch('SO_TAY_BO_PHAN', 'Hàng là bộ phận rời hay máy/hàng hoàn chỉnh? Nếu là bộ phận → xét dòng 84819021, 84819022 (hoặc nhóm riêng của bộ phận đó theo quy tắc bộ phận).')) === 'Hàng có phải là bộ phận rời (không phải hàng hoàn chỉnh) không?'
  && cauHoiChoKhach(ch('SO_TAY_BO_PHAN', 'Hàng là thiết bị hoàn chỉnh hay bộ phận rời? Nếu hoàn chỉnh → xét 84811011; nếu đúng là phụ tùng/vỏ/thân van rời thì giữ 84819029 và nêu bằng chứng.')) === 'Hàng có phải là thiết bị hoàn chỉnh (không phải bộ phận, phụ tùng rời) không?');
ca('dòng có tên: không nêu số dòng, không giảng về dòng "Loại khác"',
  cauHoiChoKhach(ch('SO_TAY_DONG8', 'Hàng có phải "Bột meslin" (dòng 11010020) không? Dòng "Loại khác" chỉ dùng khi hàng không thoả dòng cụ thể nào.')) === 'Hàng có phải là "Bột meslin" không?');
// Chữ sổ tay → chữ hỏi khách: bỏ dẫn số; chữ còn lại quá ít hoặc câu gãy thì gọi bằng tên hàng của nhóm.
for (const [vao, mau] of [['Máy điện ảnh phóng to thu nhỏ thuộc nhóm 90.10?', /^Máy điện ảnh phóng to thu nhỏ\?$/], ['Xi măng của nhóm 32.14', /^Xi măng, loại như ‘[^’]*(?:ma tít|matít|gắn kính)/iu], ['Các mặt hàng thuộc Chương 64', /^Các mặt hàng như ‘giày/iu],
  ['Hỗn hợp của sản phẩm nhóm 40.01 với nhóm 40.02', /‘cao su tự nhiên[^’]*’ với/iu], ['Tấm, phiến, màng, lá, dải bằng plastic tự dính thuộc nhóm 39.18 hoặc 39.19', /tự dính$/u], ['Hàng có phải là vải dùng để rây sàng bột mì chuyển sang nhóm 59.11 không?', /bột mì không\?$/u],
  ['Hàng là phần vỏ quả, vỏ hạt của cacao?', /^Hàng là phần vỏ quả, vỏ hạt của cacao\?$/], ['Động cơ công suất 20.000 W, loại thông dụng', /^Động cơ công suất 20\.000 W, loại thông dụng$/]]) ca(`chữ hỏi khách: "${vao}"`, mau.test(chuKhach(vao)), chuKhach(vao));
{
  const SO = /(?<![\p{L}\d.])(?:nhóm|phân nhóm|chương|phần|chú giải)\s+(?:\d|[IVX]+(?![\p{L}]))/u; let tong = 0; let truoc = 0; const con = [];
  for (const f of fs.readdirSync('data/so-tay').filter((x) => /^\d{4}\.json$/.test(x))) { const s = JSON.parse(fs.readFileSync(`data/so-tay/${f}`, 'utf8')); for (const t of [...(s.loaiTru || []).map((x) => x.dieuKien), ...(s.phanBiet || []).map((x) => x.hoi)].filter(Boolean)) { tong += 1; if (SO.test(t)) truoc += 1; if (SO.test(chuKhach(t))) con.push(`${f}: ${chuKhach(t).slice(0, 160)}`); } }
  ca(`quét ${tong} câu sổ tay: ${truoc} câu dẫn số nhóm, chú giải, sau khi lược còn ${con.length}`, truoc > 1500 && con.length <= 20, con.slice(0, 5));
  const t0 = Date.now(); for (const x of ['thuộc nhóm 84.15, ', '(nhóm 84.15 ', 'Chú giải 1 ', 'của nhóm 40.01 với ']) chuKhach(x.repeat(40000)); ca('chuỗi lặp 40.000 lần dưới 2 giây mỗi mẫu', Date.now() - t0 < 8000, Date.now() - t0);
}
{
  // Dấu chú thích của biểu thuế không ra khách: "Súp lơ (1) và súp lơ xanh", "Để nhân giống (SEN), trừ gà chọi". Trước đây 298 lựa chọn và 1.097 tên dòng còn dính.
  const T = require('../lib/hs-tree.js'); const { cauChonCon } = require('../lib/so-tay-cau-hoi.js'); const RE = /\((?:SEN|\*+|\d)\)/iu; const dinh = []; let lua = 0;
  const di = (id) => { const n = T.nodeOf(id); if (!n) return; if (/^\d{4,7}$/.test(String(id)) && n.children?.length > 1) for (const o of cauChonCon(id)?.options || []) { lua += 1; if (RE.test(o)) dinh.push(o); } (n.children || []).forEach(di); };
  for (let c = 1; c <= 97; c += 1) di(String(c).padStart(2, '0'));
  for (const ma of T.tree().codes) { const o = chuKhach(`Hàng có phải là "${String(T.nodeOf(ma)?.tenVi || '').replace(/^[-\s–]+/, '')}" không?`); if (RE.test(o)) dinh.push(o); }
  ca(`dấu chú thích của biểu thuế không ra khách (${lua} lựa chọn, ${T.tree().codes.length} tên dòng)`, lua > 15000 && !dinh.length, dinh.slice(0, 5));
  ca('đánh số các ý "(1) … (2) …" và chú giải "1(b)" thì giữ', /\(1\) dao, \(2\) kéo/.test(chuKhach('Bộ gồm (1) dao, (2) kéo')));
  ca('số của điều khoản "Phần (I)(B)(4)", "đoạn (A) (2)" thì giữ; dấu chú thích sau tên thì bỏ', /Phần \(I\)\(B\)\(4\)/.test(chuKhach('Sợi tả ở Phần (I)(B)(4) hay sợi thường?')) && /đoạn \(A\) \(2\)/.test(chuKhach('Vải tả ở đoạn (A) (2) hay vải thường?')) && !/\(1\)/.test(chuKhach('Súp lơ (SEN) (1) hay bông cải?')));
}
ca('CA NGƯỢC: cổng lạ hoặc khuôn câu lạ → giữ nguyên câu cũ',
  cauHoiChoKhach(ch('CONG_LA', 'Câu lạ?')) === 'Câu lạ?' && cauHoiChoKhach(ch('SO_TAY_LOAI_TRU', 'Khuôn khác?')) === 'Khuôn khác?');

// Quét thật: mọi dòng loại trừ có nhóm đích trong data/so-tay, dựng đúng câu mà cổng dựng, không câu nào lọt chữ nội bộ.
let soCau = 0; const lot = []; const giuCu = [];
for (const f of fs.readdirSync('data/so-tay').filter((x) => /^\d{4}\.json$/.test(x))) {
  const h4 = f.slice(0, 4);
  const s = JSON.parse(fs.readFileSync(`data/so-tay/${f}`, 'utf8'));
  const nhomDich = [...new Set((s.loaiTru || []).flatMap((it) => String(it.sangNhom).split(/[|,;\s]+/).map((c) => c.replace(/\D/g, '').slice(0, 4))).filter((c) => c.length === 4 && c !== h4))];
  if (!nhomDich.length) continue;
  const r = soTayGates({ hs: `${h4}00`, productText: 'hàng', pool: nhomDich.map((c) => ({ h4: c, from: 'test' })) }, { loaiTruRequire: 'pool', dong8: false });
  for (const c of r.challenges || []) {
    if (c.gate !== 'SO_TAY_LOAI_TRU') continue;
    soCau += 1;
    const q = cauHoiChoKhach(c);
    if (/trích nguyên văn hồ sơ|nêu bằng chứng|KHÔNG thuộc diện loại trừ/u.test(q)) lot.push(`${h4}: ${q.slice(0, 160)}`);
    if (q === c.questionVi) giuCu.push(`${h4}: ${q.slice(0, 160)}`);
  }
}
ca(`mọi câu loại trừ của sổ tay thật (${soCau} câu) đổi được sang câu khách trả lời được`, soCau > 1000 && !lot.length && !giuCu.length, { soCau, lot: lot.slice(0, 3), giuCu: giuCu.slice(0, 3) });

// Đầu-cuối: câu ra khách của ca cảm biến quang không còn chữ nội bộ; câu cho mô hình vẫn y như cũ.
const text = 'cảm biến quang e3sct11, điện áp 26v, nhận biết vật';
const noiBo = soTayGates({ hs: '90314990', productText: text }).challenges.filter((c) => c.gate === 'SO_TAY_LOAI_TRU');
const khach = cauHoiSoTay({ code: '90314990', productText: text, facts: {} }).questions.filter((q) => q.loai === 'CONG');
ca('ca cảm biến quang: có câu loại trừ ra khách và không câu nào mang chữ nội bộ', noiBo.length > 0 && khach.length > 0 && !khach.some((q) => NOI_BO.test(q.questionVi)), khach.map((q) => q.questionVi));
ca('câu cho mô hình giải trình giữ nguyên (không đổi prompt vòng 2)', noiBo.every((c) => /trích nguyên văn hồ sơ/u.test(c.questionVi)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
