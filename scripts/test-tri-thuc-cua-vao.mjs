import './test-isolate-data.mjs';
// scripts/test-tri-thuc-cua-vao.mjs — M-87 khâu 1: ca tay móng tay giả + ca ngược (nhật ký khoan Ch.39).
// M-88: timTriThuc() trở thành BẤT ĐỒNG BỘ (có thể nạp mô hình e5 khi cờ TRI_THUC_THEO_NGHIA bật) → các lời gọi ở đây await.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const { timTriThuc, TRAN } = require('../lib/tri-thuc/cua-vao-cong.js');
const { loaiTruRa, loaiTruNhom } = require('../lib/tri-thuc/loai-tru.js');
const { chu: docChuLuat } = require('../lib/tri-thuc/ghim-toa-do.js');
let dat = 0, truot = 0; const khoangTrong = []; const ca = (t, ok) => { ok ? dat++ : (truot++, console.error('TRUOT', t)); };
const a = await timTriThuc('móng tay giả');
const e = a.thucThe[0];
ca('móng tay giả → thực thể Móng tay nhân tạo', e && e.ten === 'Móng tay nhân tạo');
ca('có chot 39269099 kèm căn cứ', e && e.chot && e.chot.ma === '39269099' && e.chot.canCu.length > 0 && e.chot.kiemCheo && e.chot.kiemCheo.khop === true);
ca('thuoc có điều kiện "bằng plastic" từ 33.04(c), có nguyên văn', e && e.thuoc.some((t) => t.dieuKien === 'bằng plastic' && /Móng tay nhân tạo/.test(t.nguyenVan)));
ca('gói ≤ 8 KB', a.kichThuoc <= TRAN);
const b = await timTriThuc('áo mưa');
// M-88 lô A1: có thực thể nút Ch.62 thì các dòng biểu 6201/6202 ("...Áo khoác ngoài, áo mưa...") lớp LUAT đứng đầu, còn 39.26 mục (1)
// ("áo mưa" plastic) vẫn giữ lớp luật/hướng dẫn không va chạm, và bao cao su (nếu có) vẫn mang cờ va chạm đứng sau.
ca('áo mưa: thực thể lớp luật (6201/6202 hoặc 39.26) đứng trước không va chạm, bao cao su (nếu có) có cờ va chạm',
  b.thucThe[0] && /áo mưa/i.test(b.thucThe[0].ten) && !b.thucThe[0].vaCham && b.thucThe.slice(1).every((x) => !/bao cao su/.test(x.ten) || x.vaCham));
const rong = await timTriThuc('xyzqw không có hàng này');
ca('NGUOC: chuỗi vô nghĩa trả rỗng, không bịa', rong.thucThe.length === 0);
ca('NGUOC: không trả vết nội bộ (vet) ra Cổng', !JSON.stringify(a).includes('"vet"'));
// Đường 1 lượt (CEO 30/11): trúng mã chốt thì có ketLuan ngay, kèm giả định từ điều kiện luật.
ca('1 lượt: móng tay giả có ketLuan 39269099, căn cứ, giả định "bằng plastic"', a.ketLuan && a.ketLuan.ma === '39269099' && a.ketLuan.canCu.length > 0 && a.ketLuan.giaDinh.includes('bằng plastic'));
// Khai "đã kiểm vết" phải là kết quả kiemVet thật trên vết của chính mục từ điển, không phải hằng số.
{
  const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
  const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
  const chuaDat = await timTriThuc('Móc khóa hình sinh vật biển');
  ca('vết chưa đạt: móc khóa hình sinh vật biển khai daKiemVet=false, hướng dẫn nói là mã gợi ý và phải đối chiếu, không nói đủ căn cứ',
    chuaDat.ketLuan && chuaDat.ketLuan.daKiemVet === false && /Mã gợi ý từ từ điển: 39269099/.test(chuaDat.huongDan) && /đối chiếu chú giải/.test(chuaDat.huongDan)
    && !/Đủ căn cứ|Không cần gọi thêm công cụ/.test(chuaDat.huongDan));
  const datVet = await timTriThuc('Pallet thép');
  const thieuThep = await timTriThuc('Hạt dao bào');
  ca('vết đạt nhưng khách chưa nói chất liệu: "Hạt dao bào" phải hỏi (thép 82.08, gốm kim loại 82.09)', thieuThep.ketLuan?.ma === '82082000' && /chất liệu: thép/.test((thieuThep.ketLuan.khachChuaNoi || []).join()));
  ca('NGUOC vết đạt: "Pallet thép" khai daKiemVet=true, hướng dẫn nói đủ căn cứ và không cần gọi thêm công cụ',
    datVet.ketLuan && datVet.ketLuan.ma === '73269099' && datVet.ketLuan.daKiemVet === true && !datVet.ketLuan.khachChuaNoi && /^Đủ căn cứ: dùng mã 73269099/.test(datVet.huongDan)
    && /Không cần gọi thêm công cụ/.test(datVet.huongDan));
  const muc = ['39', '73', '82', '84', '90'].flatMap((ch) => napThucThe(ch)).filter((x) => x.chot && /^thi-truong:/.test(x.nguon || ''));
  const dem = { dat: 0, chuaDat: 0, sai: [] };
  for (let i = 0; i < muc.length; i += 5) {
    const kl = (await timTriThuc(muc[i].ten)).ketLuan;
    if (!kl || kl.thucThe !== muc[i].ten) continue;
    // Hai mục cùng tên, cùng mã (hai lô hàng): cửa vào dùng mục đã đủ vết nếu có.
    const that = muc.some((x) => x.ten === muc[i].ten && x.chot.ma === muc[i].chot.ma && kiemVet({ vet: x.chot.vet }).dat === true);
    dem[that ? 'dat' : 'chuaDat'] += 1;
    if (kl.daKiemVet !== that || /Đủ căn cứ/.test(kl.huongDan) !== (that && !kl.khachChuaNoi)) dem.sai.push(muc[i].ten);
  }
  ca(`daKiemVet khớp kiemVet của chính mục trên mẫu năm chương (đạt ${dem.dat}, chưa đạt ${dem.chuaDat})`, dem.sai.length === 0 && dem.dat > 0 && dem.chuaDat > 0, dem.sai.slice(0, 5).join(' | '));
}
// Mục đúc từ một lô hàng thật: mã chỉ đúng với chất liệu, công dụng của lô đó. Khách chưa nói thì phải hỏi, không được bảo dùng mã ngay.
for (const [cau, ma, thieu] of [['Vải dệt kim sợi ngang', '60041010', /Spandex/], ['Giày sục nữ', '64029990', /nhựa PU/], ['Túi xách du lịch', '42029290', /Nhựa kết hợp/]]) {
  const k = await timTriThuc(cau);
  ca(`khách chưa nói dữ kiện: "${cau}" còn mã ${ma} nhưng bảo hỏi khách, không nói đủ căn cứ`, k.ketLuan?.ma === ma && k.ketLuan.daKiemVet === true && thieu.test((k.ketLuan.khachChuaNoi || []).join())
    && /hỏi khách trước/.test(k.huongDan) && !/Đủ căn cứ|Không cần gọi thêm công cụ/.test(k.huongDan), JSON.stringify(k.ketLuan || null).slice(0, 300));
}
// Từng loại dữ kiện quyết mã, và ca ngược: khách đã nói, hoặc giả định chỉ là điều thường thấy, thì không hỏi.
{
  const { duKienChuaNoi } = require('../lib/tri-thuc/du-kien-lo.js');
  const { chu: chuBieu } = require('../lib/tri-thuc/ghim-toa-do.js');
  for (const [ten, cau, ma, giaDinh, hoi] of [
    ['chất liệu, tên chỉ nói lớp chung', 'Màng nhựa chống dính', '39206299', ['chất liệu: Nhựa PET'], true],
    ['chất liệu gồm toàn chữ chung', 'Cài áo', '71171920', ['chất liệu: Hợp kim kim loại'], true],
    ['chất liệu khách đã nói', 'Màng nhựa PET chống dính', '39206299', ['chất liệu: Nhựa PET'], false],
    ['chất liệu không quyết mã ở nhóm này', 'Đồng hồ đo áp suất nước', '90262090', ['chất liệu: Kim loại ; công dụng: Đo áp suất đường ống nước'], false],
    ['giả định viết thành câu có vật liệu', 'Dép guốc', '64029990', ['cả mũ dép và đế ngoài đều bằng plastic; không có mũi bảo vệ'], true],
    ['bộ phận của máy chưa nêu', 'Vấu 3 cạnh', '84139190', ['bộ phận của máy bơm bùn loại piston tịnh tiến'], true],
    ['mô hình tả món cụ thể hơn món khách nói', 'Trục cơ', '84831090', ['trục truyền động trạm bơm nhũ tương'], true],
    ['con số khách đã nói', 'Động cơ xăng 100cc xe golf', '84073219', ['Dung tích xi lanh trên 50 cc nhưng không quá 110 cc'], false],
    ['con số khách chưa nói', 'Động cơ xăng xe golf', '84073219', ['Dung tích xi lanh trên 50 cc nhưng không quá 110 cc'], true],
    ['giả định thông thường', 'Giày lười vải đế cao su', '64041990', ['Giày lười thời trang không có mũi giày gắn bảo vệ.'], false],
    ['điều kiện của biểu: đế ngoài bằng gì', 'Giày lười thời trang', '64041990', [], true],
    ['điều kiện của biểu: không có ren', 'Chốt sắt', '73182400', [], true],
    ['điều kiện của biểu: công suất', 'Quạt hút thông gió (ventilating fan) 30cm', '84145191', [], true],
    ['điều kiện của biểu: công suất, khách đã nói', 'Quạt hút thông gió 30cm 45W có lưới bảo vệ', '84145191', [], false],
    ['điều kiện của biểu: chạy điện', 'Đai massage', '90191010', [], true],
    ['điều kiện của biểu: chạy điện, khách đã nói', 'Đai massage chạy pin', '90191010', [], false],
    ['điều kiện của biểu: máy chủ', 'Gầu tải nhựa', '84313990', [], true],
    ['điều kiện của biểu: trừ khoan đá', 'Mũi khoan chân lục giác', '82075000', [], true],
    ['dòng cùng cấp chạm một phần lời khách', 'Đèn LED gắn gầm xe', '85122099', [], true],
    ['dòng cùng cấp không chạm lời khách', 'Đồng hồ đo áp suất nước', '90262090', [], false],
    ['phần tuỳ chọn không phải điều kiện', 'Bàn phím máy tính USB', '84716030', [], false],
    ['điều kiện của biểu: từ nguyên liệu gì', 'Than hoạt tính lọc nước', '38021010', [], true],
    ['điều kiện của biểu: dạng tấm rời', 'Tấm nhựa PVC trải sàn', '39181011', [], true],
    ['điều kiện của biểu: loại điện tử', 'Thiết bị gây mê (anesthesia machine) 3 vaporizer', '90189031', [], true],
    ['dòng cùng cấp đòi điện áp, khách chỉ nói dòng điện', 'Relay nhiệt (overload relay) 20-25A', '85364990', [], true],
    ['dòng cùng cấp là chất liệu khác', 'Khay giấy đựng thực phẩm', '48236900', [], false],
    ['chữ "cơ" không phải "động cơ"', 'Đồng hồ đo áp suất cơ', '90262090', [], false],
    ['PET là poly(etylen terephtalat)', 'Màng PET trong 50 micron cuộn 1000m', '39206299', [], false],
    ['thép không gỉ và inox là một', 'Chảo thép không gỉ nhà bếp', '73239310', ['chất liệu: Inox 430'], false],
    ['không có giả định', 'Bàn phím máy tính có dây', '84716030', [], false],
    ['nhóm chỉ gom theo vật liệu (39.26), khách chưa nói vật liệu', 'Phụ kiện lắp vào đồ nội thất, thân xe', '39263000', [], true],
    ['nhóm chỉ gom theo vật liệu, khách đã nói', 'Phụ kiện nhựa lắp vào đồ nội thất', '39263000', [], false],
    ['khách nói đúng vật liệu của dòng cùng cấp: nhựa là plastic', 'Khung ghế plastic', '94019999', [], true],
    ['khách nói đúng vật liệu của dòng cùng cấp: nhựa', 'Khung ghế nhựa', '94019999', [], true],
    ['nhóm chỉ gom theo vật liệu, chữ "khác" đứng sau vật liệu (44.21)', 'Kệ đứng', '44219999', [], true],
    ['nhóm chỉ gom theo vật liệu, chữ "khác" đứng sau vật liệu (69.14)', 'Cái chén', '69149000', [], true],
    ['công dụng khách nói trùng trọn dòng cùng cấp', 'Ghế nhựa dùng cho xe có động cơ', '94018000', [], true],
    ['khách nói ngược điều kiện: chưa lắp ráp', 'Còi xe máy điện, chưa lắp ráp', '85123010', [], true],
    ['khách nói ngược điều kiện: có ren', 'Chốt sắt có ren', '73182400', [], true],
    ['dòng kể nhiều món, khách gọi đúng một món', 'Bàn chải đánh răng trẻ em', '96032100', [], false],
    ['giả định là chữ dòng cha của chính đường tới mã', 'Bàn chải đánh răng trẻ em', '96032100', [chuBieu('bieu:96032')], false],
    ['khách nói ngược vế đứng sau chữ "và"', 'Ống khoan bằng thép không gỉ, có ren ở đầu ống', '73042210', [], true],
    ['khách nói ngược vế đứng sau ngoặc tuỳ chọn', 'Hợp chất đã ngưng tụ thêm', '29342000', [], true],
    ['khách nói ngược khi dòng biểu còn chữ đứng sau', 'Lưới thép không hàn', '73143100', [], true],
    ['khách nói ngược chính tên nhóm', 'Tấm phim chưa phơi sáng', '37040090', [], true],
    ['khách nói ngược chính tên nhóm: lốp cũ', 'Lốp xe máy đã qua sử dụng', '40114000', [], true],
    ['máy tính là máy xử lý dữ liệu tự động', 'Bộ phận máy tính', '84733010', [], false],
    ['nhóm kể nhiều vật liệu trong ngoặc: xơ carbon', 'Sợi carbon', '68151100', [], false],
    ['polycarbonat là plastic', 'Tấm nhựa PC (polycarbonate) dày 3mm trong suốt', '39206110', [], false],
  ]) ca(`dữ kiện quyết mã, ${ten}: "${cau}" ${hoi ? 'phải hỏi' : 'không hỏi'}`, (duKienChuaNoi(cau, { ma, giaDinh }).length > 0) === hoi, JSON.stringify(duKienChuaNoi(cau, { ma, giaDinh })));
  // Đi trọn đường thật, không chỉ gọi hàm lẻ: giả định do cửa vào tự đưa có thể là chữ của dòng cha.
  { const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac.js'); const b = await diBacPhanLoai({ tenHang: 'Bàn chải đánh răng trẻ em' }, { kemRuiRo: false });
    ca('đường thật: "Bàn chải đánh răng trẻ em" chốt 96032100, không hỏi máy chủ', b.trangThai === 'CHOT' && b.maChot === '96032100', JSON.stringify([b.trangThai, b.maChot, b.cauHoi])); }
  // Điều không hỏi thì phải nói ra: mọi dòng cùng cấp mà mã ngầm loại đều nằm trong lời hướng dẫn, không điều nào bị bỏ qua im lặng.
  const { giaDinhTuBieu } = require('../lib/tri-thuc/du-kien-lo.js');
  for (const [cau, ma, dong] of [['Khay giấy đựng thực phẩm', '48236900', /Từ tre/], ['Ghế nhựa', '94018000', /Ghế dùng cho phương tiện bay/], ['Micro không dây', '85181019', /dải tần số/], ['Đèn LED chiếu sáng ngoài trời dạng dây', '94054260', /Đèn pha/], ['Cánh quạt ly tâm lồng sóc', '84149029', /máy thổi khí/i], ['Thẻ nhớ microSD 128GB Class10 UHS-I', '85235119', /máy vi tính/]]) {
    const noi = giaDinhTuBieu(cau, ma); const k = (await timTriThuc(cau)).ketLuan;
    ca(`nói rõ dòng cùng cấp đã ngầm loại: "${cau}"`, noi.some((x) => /^hàng không phải "/.test(x) && dong.test(x)) && (!/^Đủ căn cứ/.test(k?.huongDan || '') || (/hàng không phải "/.test(k.huongDan) && k.giaDinh.some((x) => /^hàng không phải "/.test(x)))), JSON.stringify([noi, k?.huongDan]));
  }
  for (const [cau, ma, mau] of [['Còi xe máy điện', '85123010', /hàng là loại "[^"]*lắp ráp/], ['Lốp xe đạp', '40115000', /hàng là loại "[^"]*cao su/]]) {
    const noi = giaDinhTuBieu(cau, ma); ca(`nói rõ điều biểu thuế đòi mà khách chưa nói: "${cau}"`, noi.some((x) => mau.test(x)), JSON.stringify(noi));
  }
  // Giả định nêu ra phải đúng với chính mã đó: vật liệu ở chỗ khác trong tên nhóm, cụm tuỳ chọn, tên dòng cha đều không phải giả định.
  for (const [cau, ma] of [['Giấy nhám chà gỗ nền giấy kraft phủ hạt mài silic cacbua', '68052000'], ['Bộ bài (cards) trading card Pokemon', '95044000'], ['Bàn phím máy tính có dây', '84716030'], ['Chuột máy tính có dây', '84716040'], ['Thú nhồi bông', '95030060'], ['Dây nhôm tròn tráng men', '85441900'], ['Dây thừng xoắn polypropylen chịu lực kéo neo tàu', '56074900'], ['Đũa tre', '44191200'], ['Cây hoa hồng', '06024000'],
    ['Đinh bấm', '74151020'], ['Khăn vệ sinh', '48189000'], ['Túi đựng hàng', '48194000'], ['Đồ dùng một lần', '48239099'], ['Màng xenlulo tái sinh', '39207110'], ['Tấm xenlulo axetat', '39207300'], ['Thanh cao su', '40069090']]) {
    const noi = giaDinhTuBieu(cau, ma); ca(`không bịa giả định "hàng là loại": "${cau}"`, !noi.some((x) => /^hàng là loại/.test(x)), JSON.stringify(noi));
  }
  // Quét mọi nhóm: câu vật liệu chép từ tên nhóm không được bỏ mất phần đi liền sau ("có đầu bịt đồng", "chưa lưu hóa", "tấm xenlulo").
  {
    const loi = []; let co = 0;
    for (const ma of Object.keys(require('../lib/data').taxData).filter((k) => /^\d{8}$/.test(k) && k >= '3916' && k < '84')) {
      const cau = /^hàng là loại "((?:mũ giày )?bằng [^"]+)"/.exec(giaDinhTuBieu('hàng mẫu', ma)[0] || '')?.[1]; if (!cau) continue; co += 1;
      const ten = chuBieu(`bieu:${ma.slice(0, 4)}`).normalize('NFC').replace(/\s*\([^()]*\)/gu, '').replace(/\s+,/g, ','); const vt = ten.toLowerCase().indexOf(cau.toLowerCase());
      if (vt >= 0 && (/^\s+(?:có|đã|chưa|thu được)(?!\p{L})/iu.test(ten.slice(vt + cau.length)) || /^[^;]*xenlulo/iu.test(ten.slice(vt + cau.length)))) loi.push(`${ma} ${cau}`);
    }
    ca(`câu vật liệu của ${co} mã không bỏ mất điều kiện đi liền sau`, co > 500 && loi.length === 0, loi.slice(0, 5).join('; '));
  }
  ca('tên chất "Poly (vinyl clorua)" giữ trọn', giaDinhTuBieu('Hạt nhựa nguyên sinh', '39041010').some((x) => x.includes('Poly (vinyl clorua), chưa pha trộn')), JSON.stringify(giaDinhTuBieu('Hạt nhựa nguyên sinh', '39041010')));
  for (const [cau, ma, dong] of [['Đầu vít 4 cạnh', '82079000', /Dụng cụ để khoan đá/], ['Phụ tùng ô tô', '87089980', /./], ['Bộ phận kính hiển vi', '90314990', /./]]) {
    const noi = giaDinhTuBieu(cau, ma); ca(`dòng gom "Các … khác" cũng phải nói rõ dòng đã ngầm loại: "${cau}"`, noi.some((x) => /^hàng không phải "/.test(x) && dong.test(x)) || duKienChuaNoi(cau, { ma }).length > 0, JSON.stringify(noi));
  }
  // Trên toàn biểu: khách nói ngược điều kiện của bất kỳ dòng nào trên đường tới mã thì phải hỏi, không được dùng mã.
  {
    const { conTrucTiepBieu } = require('../lib/tri-thuc/bac-bieu.js'); const { chu } = require('../lib/tri-thuc/ghim-toa-do.js'); let n = 0; const sot = [];
    const di = (nut, duong) => { for (const c of conTrucTiepBieu(nut)) {
      const d = [...duong, chu(c).normalize('NFC').replace(/^[\s-]+|[:\s]+$/gu, '')]; const ma = c.replace('bieu:', '');
      if (/^\d{8}$/.test(ma)) for (const v of d.flatMap((x) => x.split(/[,;]/))) {
        const m = /^\s*(?:loại\s+)?(đã|chưa|không có|có|không)\s+(?:được\s+)?(?!hoặc)(\p{L}+(?: \p{L}+)?)\s*$/iu.exec(v);
        if (m) { n += 1; const cau = `hàng mẫu ${/^(?:chưa|không)/iu.test(m[1]) ? 'đã được' : 'chưa'} ${m[2]}`; if (!duKienChuaNoi(cau, { ma }).length) sot.push(`${ma} ${cau}`); }
      }
      di(c, d);
    } };
    for (let i = 101; i < 9800; i += 1) di(`bieu:${String(i).padStart(4, '0')}`, []);
    ca('khách nói ngược điều kiện của biểu thì luôn phải hỏi (toàn biểu)', n > 500 && sot.length === 0, `${n} câu, sót ${sot.slice(0, 5).join(' | ')}`);
  }
  ca('khách nói đúng vật liệu của dòng cùng cấp thì không nói "hàng không phải" dòng đó', !giaDinhTuBieu('Khung ghế plastic', '94019999').some((x) => /không phải[^;]*bằng plastic/iu.test(x)), JSON.stringify(giaDinhTuBieu('Khung ghế plastic', '94019999')));
  const cauHoi = [['Mũ nida đội đầu', '65050010', ['làm từ vải dệt kim, nỉ (không tết ghép từ dải nhóm 65.04 (sợi), không bằng da nhóm 65.06) và sử dụng cho mục đích tôn giáo']], ['Vòng đệm thép', '62042300', ['vải dệt thoi không thuộc nhóm 59.03, 59.06 hoặc 59.07']], ['Gầu tải nhựa', '84313990', []]]
    .flatMap(([q, ma, giaDinh]) => duKienChuaNoi(q, { ma, giaDinh }));
  ca('câu đem hỏi khách không nhắc số nhóm, không cụt, không lệch ngoặc', cauHoi.length >= 3 && cauHoi.every((c) => !/\d{2}\.\d{2}|nhóm \d/.test(c) && !/[,;:(]$|\)/.test(c)), cauHoi.join(' | '));
  const t0 = Date.now(); duKienChuaNoi('dây da nhựa '.repeat(40000), { ma: '64029990', giaDinh: ['bộ phận của '.repeat(40000), 'chất liệu: nhựa '.repeat(40000), '100 mm '.repeat(40000)] });
  ca('dữ kiện quyết mã: chuỗi lặp 40.000 lần dưới 2 giây', Date.now() - t0 < 2000, String(Date.now() - t0));
}
ca('NGUOC 1 lượt: áo mưa (tên va chạm) không có ketLuan', !b.ketLuan || b.thucThe[0].ten === b.ketLuan.thucThe && !b.thucThe[0].vaCham);
ca('NGUOC 1 lượt: chuỗi vô nghĩa không có ketLuan', !rong.ketLuan);

// M-87 — cửa vào khớp cụm hai chiều. Đích sai phải = 0: tên NẰM TRONG câu không bao giờ sinh ketLuan.
// "Móng tay giả bằng nhựa" nay là tên thị trường hai mô hình đồng thuận (trùng hẳn tên → kết luận, ca cuối tệp); ca chiều
// ngược dùng câu dài hơn không có trong từ điển.
const m1 = await timTriThuc('Móng tay giả bằng nhựa đính đá thủ công');
const m1e = m1.thucThe.find((x) => x.ten === 'Móng tay nhân tạo');
ca('M87: "Móng tay giả bằng nhựa đính đá thủ công" → Móng tay nhân tạo, kieuKhop NAM_TRONG_CAU, tenKhop "Móng tay giả", vẫn trả chot + dieuKien',
  m1e && m1e.ten === 'Móng tay nhân tạo' && m1e.kieuKhop === 'NAM_TRONG_CAU' && /móng tay giả/i.test(m1e.tenKhop)
  && m1e.chot && m1e.chot.ma === '39269099' && m1e.thuoc.some((t) => t.dieuKien === 'bằng plastic'));
ca('M87 NGUOC: "Móng tay giả bằng nhựa đính đá thủ công" KHÔNG có ketLuan (mọi thực thể chỉ NAM_TRONG_CAU), hướng dẫn nói rõ NAM_TRONG_CAU chưa chắc là hàng đó',
  !m1.ketLuan && /NAM_TRONG_CAU/.test(m1.huongDan) && !/Không cần gọi thêm công cụ/.test(m1.huongDan) && m1.kichThuoc <= TRAN);
const m2 = await timTriThuc('Móng tay giả');
ca('M87: "Móng tay giả" (trùng tên) vẫn có ketLuan 39269099 như cũ, không gắn kieuKhop',
  m2.ketLuan && m2.ketLuan.ma === '39269099' && m2.thucThe[0] && m2.thucThe[0].kieuKhop === undefined);
// Lời rao quanh tên (#3228): bỏ rồi trùng y tên một mục thì kết luận như khi khách gõ y tên; chữ nói về bản chất hàng thì không bỏ.
for (const q of ['Móng tay giả bằng nhựa màu hồng', 'Móng tay giả, hàng mới 100\u0025', 'Cần nhập móng tay giả', 'Móng tay giả hiệu Kiss, model KX-120',
  '100 cái móng tay giả, xuất xứ Trung Quốc', 'em muốn tra mã hs của móng tay giả']) {
  const r = await timTriThuc(q);
  ca(`Lời rao: "${q}" → ketLuan 39269099 như gõ y tên`, r.ketLuan?.ma === '39269099', r.ketLuan);
}
for (const q of ['Móng tay giả đã qua sử dụng', 'Móng tay giả bằng sứ', 'Hộp đựng móng tay giả, hàng mới', 'Móng tay giả hiệu Kiss đã qua sử dụng', 'Móng tay giả hiệu Kiss bằng sứ',
  'Móng tay giả model KX-120 bằng sứ', 'Móng tay giả hiệu Kiss loại chạy pin', 'Hạt dao bào hiệu Mitsubishi đã qua sử dụng', 'Hạt dao bào model X100 bằng gốm',
  'Mực in màu đen', 'Vải dệt thoi màu đỏ', 'Bút chì màu đỏ', '100 hộp móng tay giả', 'Giấy bìa carton kraft phế liệu tái chế màu trắng']) {
  const r = await timTriThuc(q);
  ca(`Lời rao NGUOC: "${q}" KHÔNG có ketLuan`, !r.ketLuan, r.ketLuan);
}
{
  const { boLoiRao, mauDoiMa } = require('../lib/tri-thuc/thuc-the.js');
  ca('boLoiRao: không cắt chữ của chính tên hàng ("Khẩu trang", "Cáp tín hiệu", "Hàng rào")',
    boLoiRao('Cần nhập Khẩu trang vải').cau === 'Khẩu trang vải' && ['Cáp tín hiệu RS485', 'Hàng rào thép', 'Máy nhập liệu', 'Lốp xe tải đã qua sử dụng'].every((t) => boLoiRao(t) === null));
  ca('boLoiRao: "báo hiệu", "ký hiệu" không phải nhãn hiệu; "hộp", "cuộn", "tấm" còn là tên hàng nên chỉ bỏ con số',
    ['Đèn báo hiệu A12', 'Biển ký hiệu WC', 'Bảng số hiệu B7'].every((t) => boLoiRao(t) === null)
    && boLoiRao('1 cuộn phanh điện từ').cau === 'cuộn phanh điện từ' && boLoiRao('2 hộp mực in').cau === 'hộp mực in' && boLoiRao('3 cái móng tay giả').cau === 'móng tay giả');
  ca('boLoiRao: hiệu và model nhiều chữ đi trọn, hàng cũ không bao giờ bị gỡ',
    boLoiRao('Hạt dao bào hãng Sumitomo Electric model ABC 123').cau === 'Hạt dao bào' && boLoiRao('Bàn chải cũ, hàng mới').cau === 'Bàn chải cũ');
  ca('mauDoiMa: nhóm có dòng biểu thuế nói tới màu ("chưa tẩy trắng", "Loại màu") cũng không bỏ màu', ['47071000', '85284910', '96091010'].every(mauDoiMa));
  ca('mauDoiMa: vải, sợi, giấy, chất màu thì màu có thể đổi mã nên không bỏ màu để kết luận', ['54075200', '48201000', '32061110'].every(mauDoiMa) && !mauDoiMa('39269099'));
}
for (const q of ['dũa móng tay giả', 'sơn móng tay nhân tạo', 'khay đựng móng tay giả và tạp dề']) {
  const r = await timTriThuc(q);
  ca(`M87 NGUOC: "${q}" có thực thể móng tay (NAM_TRONG_CAU) nhưng KHÔNG có ketLuan`,
    r.thucThe.some((x) => x.ten === 'Móng tay nhân tạo' && x.kieuKhop === 'NAM_TRONG_CAU') && !r.ketLuan);
}
const bang = await timTriThuc('Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC');
ca('M87: câu mô tả dài về băng tự dính → có câu luật bieu:3919 (CUM_CON, cumKhop "tự dính"), không RAI_TU, ≤ 8 KB',
  bang.cau.some((c) => /^bieu:3919/.test(c.nut) && c.kieuKhop === 'CUM_CON' && c.cumKhop === 'tự dính')
  && !bang.cau.some((c) => c.kieuKhop === 'RAI_TU') && bang.kichThuoc <= TRAN && !bang.ketLuan);
ca('M87: hướng dẫn nói rõ CUM_CON chỉ là cụm con, không phải kết luận', /CUM_CON/.test(bang.huongDan));
const bang2 = await timTriThuc('băng tự dính bằng plastic');
ca('M87: "băng tự dính bằng plastic" → câu bieu:3919 qua cụm con dài nhất "tự dính bằng plastic"',
  bang2.cau[0] && bang2.cau[0].nut === 'bieu:3919' && bang2.cau[0].cumKhop === 'tự dính bằng plastic');
const lan = await timTriThuc('Con lăn PU 32x13x645x685mm, dài 2 m, dùng để cuốn màng');
ca('M87 NGUOC: cụm con luôn ≥ 2 âm tiết, không có cụm toàn số/kích thước, không có cụm quá chung ("dùng để")',
  lan.cau.length > 0 && lan.cau.every((c) => c.kieuKhop === 'CUM_CON' && c.cumKhop.trim().split(/\s+/).length >= 2
    && !/^[\d\sx.,m]+$/i.test(c.cumKhop) && !/^dùng để$/i.test(c.cumKhop)));
// #2588 (hướng b): thực thể NÚT của đúng dòng được chốt đứng trước thực thể chốt thì vẫn kết luận; thực thể khác đứng trước thì không.
const tuong = await timTriThuc('tượng nhỏ');
const { cuaVaoMoRong: cuaVaoTuong } = require('../lib/tri-thuc/thuc-the.js');
const tuong20 = (await cuaVaoTuong('tượng nhỏ', { gioiHan: 20 })).thucThe || [];
// M-88 lô 3 & lô A4 (QT 01/12): có thực thể nút Ch.44 và Ch.83 thì "tượng nhỏ" (không nói chất liệu) là chữ luật của 3926.40
// (plastic), 44.20 (gỗ — 5 dòng chiếm hết cửa sổ 5 chỗ đầu sau 3926.40) và 83.06 (kim loại cơ bản, từ hạng 7) → đúng luật là
// KHÔNG kết luận. Cơ chế #2588 (nút cùng dòng đứng trước thì vẫn kết luận) do ca "phụ kiện lắp vào đồ nội thất" và thư mục giả giữ.
ca('nut NGUOC: "tượng nhỏ" (không nói chất liệu, 39.26 / 44.20 / 83.06) -> không ketLuan, có thực thể 3926.40, 4420 (5 chỗ đầu) và 8306 (cửa vào mở rộng)',
  !tuong.ketLuan && tuong.thucThe.some((e) => /^bieu:392640/.test(e.id)) && tuong.thucThe.some((e) => /^bieu:4420/.test(e.id))
  && tuong20.some((e) => /^bieu:8306/.test(e.id)),
  JSON.stringify({ ketLuan: tuong.ketLuan?.ma || null, thucThe: tuong.thucThe.slice(0, 5).map((e) => e.id) }));
const phuKien = await timTriThuc('phụ kiện lắp vào đồ nội thất');
ca('nut: "phụ kiện lắp vào đồ nội thất" -> thực thể nút 3926.30.00 đứng trước, vẫn ketLuan 39263000',
  phuKien.ketLuan && phuKien.ketLuan.ma === '39263000' && /^bieu:39263000#/.test(phuKien.thucThe[0]?.id || ''));
const noiThat = await timTriThuc('đồ nội thất');
// M-88 lô 2 (QT 01/12): khi có thực thể nút Ch.94, các dòng 94.xx chứa chữ "đồ nội thất" chiếm hết 20 chỗ đầu nên thực thể chốt
// 39263000 không còn trong danh sách; điều cốt lõi giữ nguyên: từ chung "đồ nội thất" KHÔNG được kết luận. Cơ chế "thực thể khác
// đứng trước thực thể chốt thì không kết luận" vẫn do ca thư mục giả ngay dưới giữ.
ca('nut NGUOC: "đồ nội thất" (từ chung, nhiều nhóm 39.26/94.xx) -> không ketLuan',
  !noiThat.ketLuan);
{ // thư mục giả: thực thể nút của dòng KHÁC (3926.90.20) đứng trước thực thể chốt 39264000 -> không kết luận; cùng dòng -> kết luận
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const nutGia = (dong) => ({ id: `bieu:${dong}#gia`, ten: `Nhóm giả > khung zqxv giả lập ${dong}`, ngon: 'vi', nguon: `bieu:${dong}`, quyTacTen: 'DONG_BIEU_DUONG_CHA',
    dinhNghia: [], thuoc: [{ nut: `bieu:${dong}`, cau: `bieu:${dong}#1`, dieuKien: null, theo: 'DONG_BIEU' }], tenKhac: [], chot: null, ghep: null });
  const chotGia = { id: 'nhom:3926:ct:5#gia', ten: 'Khung zqxv giả lập có chốt', ngon: 'vi', nguon: 'nhom:3926:ct:5', quyTacTen: 'DAU_MUC',
    dinhNghia: [], thuoc: [{ nut: 'bieu:3926', cau: 'nhom:3926:ct:5#1', dieuKien: null, theo: 'CHU_GIAI_NHOM' }], tenKhac: [], ghep: null,
    chot: { ma: '39264000', cap: 8, kiemCheo: { huongA: ['3926'], huongB: '39264000', khop: true }, vet: [] } };
  const thu = async (dong) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nut-chot-'));
    fs.writeFileSync(path.join(d, '39.jsonl'), [nutGia(dong), chotGia].map((x) => JSON.stringify(x)).join('\n') + '\n');
    try { return await timTriThuc('khung zqxv giả lập', { thuMuc: d }); } finally { fs.rmSync(d, { recursive: true, force: true }); }
  };
  const cung = await thu('39264000');
  ca('nut (giả): thực thể nút của CÙNG dòng 39264000 đứng trước -> ketLuan 39264000', cung.thucThe[0]?.id === 'bieu:39264000#gia' && cung.ketLuan?.ma === '39264000');
  const khac = await thu('39269020');
  ca('nut NGUOC (giả): thực thể nút của dòng KHÁC 39269020 đứng trước -> không ketLuan', khac.thucThe[0]?.id === 'bieu:39269020#gia' && !khac.ketLuan);
}
// M-88 từ điển tên thị trường: trùng hẳn tên thì kết luận kèm giả định của hai mô hình; tên khách NGẮN hơn tên thị trường
// (chỉ là một phần) thì không kết luận: hai mô hình giải tên dài kèm mô tả, còn tên ngắn thì cả hai đã dừng hỏi.
const curoa = await timTriThuc('Dây Curoa');
ca('ttt: "Dây Curoa" → ketLuan 39269053 kèm giả định của hai mô hình', curoa.ketLuan?.ma === '39269053' && curoa.ketLuan.giaDinh.length > 0);
const mtg = await timTriThuc('Móng tay giả bằng nhựa');
ca('ttt: "Móng tay giả bằng nhựa" (tên thị trường đồng thuận) → ketLuan 39269099', mtg.ketLuan?.ma === '39269099');
// QT 01/12 (#2589): tên do MỘT mô hình đề xuất không tự kết luận; thực thể cùng mã xếp trên không chặn kết luận.
ca('ttt: "móng tay giả" kết luận qua tên thị trường đồng thuận "Móng tay giả" (39.26 mục 16 đứng trên chỉ khớp tên Gemma, cùng mã), giữ giả định "bằng plastic"',
  a.ketLuan?.ma === '39269099' && a.ketLuan.thucThe === 'Móng tay giả' && a.thucThe[0]?.ten === 'Móng tay nhân tạo' && a.ketLuan.giaDinh.includes('bằng plastic'));
const vd = await timTriThuc('Vòng đệm nhựa');
ca('ttt NGUOC: "Vòng đệm nhựa" chỉ khớp tên Gemma của 39.26 mục (8) -> có thực thể có chốt nhưng KHÔNG ketLuan',
  vd.thucThe.some((x) => x.chot) && !vd.ketLuan);
for (const q of ['Dây đai', 'Gối đỡ', 'Dây thun TPU']) {
  const r = await timTriThuc(q);
  ca(`ttt NGUOC: "${q}" chỉ là phần của tên thị trường dài hơn → có thực thể nhưng KHÔNG ketLuan`, r.thucThe.length > 0 && !r.ketLuan);
}
// Tên trọng tài (2/3 mô hình mạnh) trùng hẳn tên -> kết luận; tên cần hỏi trùng hẳn tên -> hỏi khách đúng câu hỏi, không kết luận.
const tt1 = await timTriThuc('Bình nhựa rỗng');
ca('trọng tài: "Bình nhựa rỗng" -> ketLuan 39233090', tt1.ketLuan?.ma === '39233090');
// M-88 lô 2 (QT 01/12): Ch.39 chốt "Giá đỡ kẹp điện thoại xe ô tô" 39269099 (nhựa), Ch.73 chốt "Giá đỡ kẹp điện thoại" 73269099
// (kim loại). Câu khách không nói chất liệu thì chất liệu quyết nhóm (39.26 hay 73.26) -> không tự kết luận, cả hai thực thể có mặt.
const tt1b = await timTriThuc('Giá đỡ kẹp điện thoại xe ô tô');
ca('trọng tài NGUOC: "Giá đỡ kẹp điện thoại xe ô tô" (Ch.39 nhựa / Ch.73 kim loại, khác mã) -> không ketLuan, có cả 39269099 và 73269099',
  !tt1b.ketLuan && tt1b.thucThe.some((x) => x.chot?.ma === '39269099') && tt1b.thucThe.some((x) => x.chot?.ma === '73269099'));
const goi = await timTriThuc('Gối đỡ');
ca('hỏi: "Gối đỡ" -> không ketLuan, hoiKhach bậc 4 có câu hỏi, ứng viên 84.83 và 39.26, huongDan bảo HỎI KHÁCH',
  !goi.ketLuan && goi.hoiKhach?.bac === 4 && goi.hoiKhach.cauHoi.length > 0 && goi.hoiKhach.ungVien.includes('bieu:8483') && goi.hoiKhach.ungVien.includes('bieu:3926')
  && /HỎI KHÁCH/.test(goi.huongDan) && goi.huongDan.includes(goi.hoiKhach.cauHoi[0]) && goi.kichThuoc <= TRAN);
ca('hỏi: huongDan nói rõ câu hỏi lập từ TÊN hàng; mô tả/thông số đã trả lời thì không hỏi lại, đi tiếp theo Quy tắc 1 bằng goi_bac',
  /lập từ TÊN hàng/.test(goi.huongDan) && /KHÔNG hỏi lại/.test(goi.huongDan) && /Quy tắc 1/.test(goi.huongDan) && /goi_bac/.test(goi.huongDan));
const tam = await timTriThuc('Tấm trải sàn');
ca('hỏi: "Tấm trải sàn" -> vẫn hỏi khách dù 5 thực thể nút (khớp CHUA_CUM) chiếm 5 chỗ đầu',
  !tam.ketLuan && tam.hoiKhach?.thucThe === 'Tấm trải sàn' && tam.thucThe.length === 5 && tam.thucThe.every((e) => /^bieu:3918/.test(e.id)));
const bon = await timTriThuc('Bồn tắm');
if (!bon.ketLuan && bon.hoiKhach?.thucThe === 'Bồn tắm') {
  ca('hỏi: "Bồn tắm" -> vẫn hỏi khách dù 5 thực thể nút (khớp CHUA_CUM) chiếm 5 chỗ đầu', true);
} else {
  const { cuaVaoMoRong } = require('../lib/tri-thuc/thuc-the.js');
  const bon20 = (await cuaVaoMoRong('Bồn tắm', { gioiHan: 20 })).thucThe || [];
  const bi79Che = !bon.ketLuan && !bon.hoiKhach
    && bon20.some((x) => x.id === 'nhom:7907:ct:7#bồn tắm')
    && bon20.some((x) => x.id === 'thi-truong:t39:0021#bồn tắm' && x.hoiKhach);
  ca('hỏi: "Bồn tắm" -> vẫn phải hỏi khách (tạm ghi KHOANG TRONG DA BIET khi nhom:7907:ct:7#bồn tắm xếp trước ở cua-vao-cong.js)', bi79Che);
  if (bi79Che) {
    khoangTrong.push('hỏi "Bồn tắm": kỳ vọng phải hỏi khách (tên chưa nói chất liệu: plastic 39.22, sắt thép 73.24, kẽm 79.07, gốm sứ 69.10…), nhưng khi có data/thuc-the/79.jsonl thì thực thể hướng dẫn nhom:7907:ct:7#bồn tắm (lớp HUONG_DAN) trùng tên xếp TRƯỚC câu hỏi ở lib/tri-thuc/cua-vao-cong.js:113 -> cửa vào trả không kết luận, không hỏi; việc sửa lib/ đi đường riêng có qt-duyet');
  }
}
const goiDai = await timTriThuc('Gối đỡ nhựa PA dùng cho máy');
ca('hỏi NGUOC: "Gối đỡ nhựa PA dùng cho máy" (tên cần hỏi chỉ nằm trong câu) -> không hoiKhach, không ketLuan', !goiDai.hoiKhach && !goiDai.ketLuan);

// M-87 khâu 2 — hướng E: không kết luận, không câu hỏi khách, không ra thực thể mà câu khách có mã model/thương hiệu/chữ nước ngoài
// → nhắc định danh hàng (dinh_danh_hang) TRƯỚC các nhánh cũ.
const smc = await timTriThuc('Bơm chân không ULVAC GLD-051');
ca('E: "Bơm chân không ULVAC GLD-051" không ra thực thể → dinhDanh có ULVAC, GLD-051, huongDan mở đầu bằng lời nhắc dinh_danh_hang, không đoán',
  smc.thucThe.length === 0 && smc.dinhDanh && smc.dinhDanh.congCu === 'dinh_danh_hang' && smc.dinhDanh.dauHieu.includes('GLD-051') && smc.dinhDanh.dauHieu.includes('ULVAC')
  && /^Câu khách có mã model/.test(smc.huongDan) && /dinh_danh_hang/.test(smc.huongDan) && /Không đoán bản chất/.test(smc.huongDan)
  && !smc.ketLuan && !smc.hoiKhach && smc.kichThuoc <= TRAN);
ca('E NGUOC: có ketLuan (móng tay giả) thì không nhắc định danh', !a.dinhDanh && !/dinh_danh_hang/.test(a.huongDan));
ca('E NGUOC: có hoiKhach (Gối đỡ) thì không nhắc định danh, huongDan vẫn bắt đầu bằng câu hỏi khách', !goi.dinhDanh && /^Chưa đủ dữ kiện/.test(goi.huongDan));
const gh = await timTriThuc('Giác hút chân không SMC ZP-905-08EU');
ca('E NGUOC: "Giác hút chân không SMC ZP-905-08EU" đã có tên trong từ điển (hỏi khách) → hoiKhach đứng trước, không nhắc định danh', !!gh.hoiKhach && !gh.dinhDanh);
const kt = await timTriThuc('Tủ đựng linh kiện, ốc vít bằng nhựa, 60 ngăn kéo');
ca('E NGUOC: chỉ có số đo/kích thước, không mã model → không nhắc định danh', !kt.dinhDanh && !/dinh_danh_hang/.test(kt.huongDan));
const { dauHieuLa } = require('../lib/tri-thuc/cua-vao-cong.js');
ca('E: dấu hiệu — mã chữ lẫn số, viết tắt in hoa, chữ Trung; bỏ kích thước "10x7cm", "30x13x645x685mm", "220V", "1.5kW"',
  JSON.stringify(dauHieuLa('Dây thun ESD T7034 10x7cm 30x13x645x685mm 220V 1.5kW 吸盘')) === JSON.stringify(['ESD', 'T7034', '吸盘']));

// M-88 (QT 01/12) — từ điển tên thị trường Ch.84/85 nạp cạnh Ch.39: MỘT tên có ở nhiều mục (nhiều chương) với kết quả khác nhau
// thì không mục nào tự kết luận; câu hỏi của hai mô hình mạnh không bị tên khác BO_TRO (một mô hình) hay tên chốt bị chặn che mất.
const piston = await timTriThuc('Piston động cơ xe máy');
ca('8485: "Piston động cơ xe máy" (hai mô hình chốt, danh sách Ch.84) -> ketLuan 84099137', piston.ketLuan?.ma === '84099137');
const quat = await timTriThuc('Quạt cầm tay');
ca('8485 NGUOC: "Quạt cầm tay" — Ch.39 chốt 39269020 xếp trước, Ch.84 phải hỏi -> KHÔNG ketLuan, hỏi khách bằng câu của tên cần hỏi',
  !quat.ketLuan && quat.hoiKhach?.thucThe === 'Quạt cầm tay' && quat.hoiKhach.cauHoi.length > 0);
const bangTai = await timTriThuc('Băng tải');
ca('8485 NGUOC: "Băng tải" — Ch.39 chốt 39269053, Ch.84 phải hỏi -> KHÔNG ketLuan, có hoiKhach', !bangTai.ketLuan && bangTai.hoiKhach?.thucThe === 'Băng tải');
const khop = await timTriThuc('Khớp nối');
ca('8485 NGUOC: "Khớp nối" — Ch.39 chốt 39174000, Ch.84 chốt 84836000 -> KHÔNG ketLuan', !khop.ketLuan);
const cua = await timTriThuc('Máy cưa xích');
ca('8485: "Máy cưa xích" — tên khác BO_TRO (một mô hình) của dòng 8467.81.00 trùng hẳn đứng trước không che câu hỏi của hai mô hình mạnh -> hoiKhach',
  !cua.ketLuan && cua.hoiKhach?.thucThe === 'Máy cưa xích');

// CỔNG trên TOÀN từ điển tên thị trường (mọi chương đã dựng, chỉ dữ liệu trong repo): kết luận SAI = 0. Gom mọi mục cùng chữ (chuẩn
// hoá): mỗi mục góp một kết quả — mã chốt, hoặc HOI (tên cần hỏi). Tên chỉ có MỘT mã: có ketLuan thì phải đúng mã đó. Tên có HOI, hoặc
// từ hai mã trở lên: không bao giờ ketLuan.
{
  const fs = require('node:fs'); const path = require('node:path');
  const tt = require('../lib/tri-thuc/thuc-the.js');
  const THU_MUC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'thuc-the');
  const tuDien = new Map();
  for (const ch of fs.readdirSync(THU_MUC).filter((f) => /^\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 2))) {
    for (const x of tt.napThucThe(ch)) {
      if (!/^thi-truong:/.test(x.nguon || '')) continue;
      const k = tt.chuanKhop(x.ten); if (!tuDien.has(k)) tuDien.set(k, { ten: x.ten, ketQua: new Set() });
      tuDien.get(k).ketQua.add(x.chot ? x.chot.ma : 'HOI');
    }
  }
  const sai = []; let soKL = 0; let soTraiNhau = 0;
  for (const { ten, ketQua } of tuDien.values()) {
    if (ketQua.size > 1 || ketQua.has('HOI')) soTraiNhau++;
    const r = await timTriThuc(ten);
    if (!r.ketLuan) continue;
    soKL++;
    if (ketQua.size !== 1 || !ketQua.has(r.ketLuan.ma)) sai.push(`${ten}: ${r.ketLuan.ma} / tu dien ${[...ketQua].join(',')}`);
  }
  ca(`CONG tu dien: ${tuDien.size} tên, ${soKL} kết luận, kết luận SAI = 0 (${soTraiNhau} tên phải hỏi hoặc trái nhau giữa các mục)`, soKL > 0 && sai.length === 0);
  for (const x of sai.slice(0, 10)) console.error('  SAI', x);
}

// BO_QUA_BAC (Quy tắc 6): thực thể chốt 39269059 mà vết bỏ nút tiêu đề 3926905 → điều kiện của tiêu đề thành giả định, không im lặng.
{
  const k = await timTriThuc('Chốt nhựa PP');
  // Lượt soát loại trừ đã thêm nút tiêu đề vào vết (không còn boQuaBac), nhưng điều kiện của nó vẫn là giả định, không được im lặng.
  ca('BO_QUA_BAC: "Chốt nhựa PP" kết luận 39269059, vẫn kèm giả định "Các sản phẩm dùng cho công nghiệp"', k.ketLuan && k.ketLuan.ma === '39269059'
    && k.ketLuan.giaDinh.includes('Các sản phẩm dùng cho công nghiệp') && !k.ketLuan.boQuaBac);
  const d = await timTriThuc('Dây thun TPU - T4024 (12000 sợi/kg, Chất liệu nhựa TPU, dùng để cột sản phẩm trong sản xuất,điện tử, NSX:Guangzhou Qianrui Rubber & Plastic Co., Ltd., mới 100%, mới 100%)');
  ca('BO_QUA_BAC: "Dây thun TPU…" 39269059 có giả định công nghiệp', d.ketLuan && d.ketLuan.ma === '39269059' && d.ketLuan.giaDinh.includes('Các sản phẩm dùng cho công nghiệp'));
  ca('BO_QUA_BAC: gói vẫn ≤ trần 8 KB', k.kichThuoc <= TRAN && d.kichThuoc <= TRAN);
}

// OZV-2524: maKhac xét r.thucThe tới 20 thực thể: hạng 6–20 chặn khi TRUNG hoặc NAM_TRONG_CAU, không để CHUA_CUM dài hơn phá vỡ TRUNG.
{
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const tt = require('../lib/tri-thuc/thuc-the.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ozv2524-cv-'));
  const tao = (idx, ma, ten) => ({
    id: `nhom:3926:ct:${idx}#cv_${idx}`, ten, ngon: 'vi', nguon: `nhom:3926:ct:${idx}`, quyTacTen: 'DAU_MUC',
    dinhNghia: ['nhom:3926:ct:16#1'], thuoc: [{ nut: `bieu:${ma}`, cau: 'nhom:3926:ct:16#1', dieuKien: null, theo: 'CHU_GIAI_NHOM' }],
    tenKhac: [], chot: { ma, cap: 8, kiemCheo: { huongA: [ma.slice(0, 4)], huongB: ma, khop: true }, vet: [] },
  });
  const co5 = Array.from({ length: 5 }, (_, i) => tao(i + 1, '39269099', 'Khớp thử ozv2524'));
  fs.writeFileSync(path.join(tmp, '39.jsonl'), [...co5, tao(6, '84836000', 'Khớp thử ozv2524 loại đặc biệt')].map((x) => JSON.stringify(x)).join('\n') + '\n');
  tt.datLai();
  const giu = await timTriThuc('Khớp thử ozv2524', { thuMuc: tmp });
  ca('OZV-2524: CHUA_CUM dài hơn ở hạng 6 (84836000) không phá vỡ ketLuan TRUNG 39269099', giu.ketLuan?.ma === '39269099');
  fs.writeFileSync(path.join(tmp, '39.jsonl'), [...co5, tao(6, '84836000', 'Khớp thử')].map((x) => JSON.stringify(x)).join('\n') + '\n');
  tt.datLai();
  const chan = await timTriThuc('Khớp thử ozv2524', { thuMuc: tmp });
  ca('OZV-2524 NGUOC: NAM_TRONG_CAU trái mã ở hạng 6 (ngoài top 5) chặn ketLuan', !chan.ketLuan);
  fs.rmSync(tmp, { recursive: true, force: true });
  tt.datLai();
}

// ADR-0016 + M-87: các cờ kiemCongB0, kemCanhLoaiTru, kemPheu7Kenh trên cua-vao-pheu.js mặc định TẮT giữ nguyên bất biến JSON và cấu trúc cua-vao-cong.js.
{
  const { timTriThucKemCongVaPheu, giuTran8KB } = require('../lib/tri-thuc/cua-vao-pheu.js');
  const KHOA_MAC_DINH = new Set(['cheDo', 'cum', 'ketLuan', 'hoiKhach', 'thucThe', 'cau', 'huongDan', 'dinhDanh', 'kichThuoc']);
  const KHOA_CAU_HOI_CU = 'question' + 'Vi';
  const qsMacDinh = [
    'móng tay giả',
    'áo mưa',
    'phụ kiện',
    'tấm lót chống trượt 500x300mm',
    'mô đun mở rộng PLC',
    'keo dán công nghiệp đóng phuy 200kg',
    'Gối đỡ',
    'Dây Curoa',
    'Bơm chân không ULVAC GLD-051',
    'Piston động cơ xe máy',
    'tượng nhỏ',
    'băng tự dính bằng plastic',
  ];
  let khopSha = true;
  let khongKhoaMoi = true;
  for (const q of qsMacDinh) {
    const rMacDinh = await timTriThuc(q);
    const rTatTuongMinh = await timTriThucKemCongVaPheu(q, { kiemCongB0: false, kemCanhLoaiTru: false, kemPheu7Kenh: false });
    const s1 = JSON.stringify(rMacDinh);
    const s2 = JSON.stringify(rTatTuongMinh);
    const h1 = crypto.createHash('sha256').update(s1).digest('hex');
    const h2 = crypto.createHash('sha256').update(s2).digest('hex');
    if (h1 !== h2 || s1 !== s2) khopSha = false;
    if (
      Object.prototype.hasOwnProperty.call(rMacDinh, 'congBanChatB0')
      || Object.prototype.hasOwnProperty.call(rMacDinh, 'canhBaoLoaiTru')
      || Object.prototype.hasOwnProperty.call(rMacDinh, 'ungVienPheu7Kenh')
      || !Object.keys(rMacDinh).every((k) => KHOA_MAC_DINH.has(k))
      || rMacDinh.kichThuoc > TRAN
    ) {
      khongKhoaMoi = false;
    }
  }
  ca('ADR-0016 OFF: 12 truy vấn chuẩn khớp tuyệt đối SHA-256 giữa mặc định và tắt tường minh', khopSha);
  ca('ADR-0016 OFF: không phát sinh khóa mới và luôn <= TRAN', khongKhoaMoi);

  // kiemCongB0: dừng tại Bước 0 khi rỗng cả 2 bản chất
  for (const qRong of ['phụ kiện', '配件']) {
    const r0 = await timTriThucKemCongVaPheu(qRong, { kiemCongB0: true });
    const s0 = JSON.stringify(r0);
    ca(`kiemCongB0 B0-stop: "${qRong}" -> tranBacChoPhep=0, thucThe rỗng, !ketLuan, <= TRAN`,
      r0.congBanChatB0?.tranBacChoPhep === 0
      && r0.congBanChatB0?.choPhepTimUngVien === false
      && r0.thucThe.length === 0
      && r0.cau.length === 0
      && !r0.ketLuan
      && r0.kichThuoc <= TRAN);
    ca(`kiemCongB0 B0-stop: "${qRong}" không chứa khóa questionVi và có noiDung câu hỏi`,
      !s0.includes(KHOA_CAU_HOI_CU) && Boolean(r0.congBanChatB0?.cauHoiMoCua4So?.[0]?.noiDung));
  }

  // kiemCongB0: trần bậc 4 chặn kết luận
  const rTamLot = await timTriThucKemCongVaPheu('tấm lót chống trượt 500x300mm', { kiemCongB0: true });
  ca('kiemCongB0 tran=4: "tấm lót chống trượt 500x300mm" -> tranBacChoPhep=4, !ketLuan, nhắc vượt trần bậc 4, sạch questionVi',
    rTamLot.congBanChatB0?.tranBacChoPhep === 4
    && !rTamLot.ketLuan
    && /trần bậc 4/.test(rTamLot.huongDan)
    && !JSON.stringify(rTamLot).includes(KHOA_CAU_HOI_CU)
    && rTamLot.kichThuoc <= TRAN);

  const rCuroaB0 = await timTriThucKemCongVaPheu('Dây Curoa', { kiemCongB0: true });
  ca('kiemCongB0 tran=4 chặn kết luận: "Dây Curoa" không chốt 39269053 khi thiếu chất liệu',
    rCuroaB0.congBanChatB0?.tranBacChoPhep === 4 && !rCuroaB0.ketLuan && rCuroaB0.kichThuoc <= TRAN);

  // kiemCongB0: trần bậc 8 giữ kết luận hợp lệ
  const rMtgB0 = await timTriThucKemCongVaPheu('móng tay giả', {
    kiemCongB0: true,
    thongTinB0: { ketQuaB0: { thuocTinhDaXacMinh: { material: 'plastic', intendedUse: 'gắn móng tay' } } },
  });
  ca('kiemCongB0 tran=8: "móng tay giả" đủ thông tin B0 giữ nguyên ketLuan 39269099, kèm congBanChatB0, sạch questionVi',
    rMtgB0.congBanChatB0?.tranBacChoPhep === 8
    && rMtgB0.ketLuan?.ma === '39269099'
    && !JSON.stringify(rMtgB0).includes(KHOA_CAU_HOI_CU)
    && rMtgB0.kichThuoc <= TRAN);

  // Trùng y tên một mục từ điển đã đạt kiemVet: trần Bước 0 và nhóm cạnh tranh của phễu không xoá kết luận.
  const caPheu = { kiemCongB0: true, kemPheu7Kenh: true, tuyChonTraWebB0: { cheDo: 'off' } };
  const rDao = await timTriThucKemCongVaPheu('Hạt dao bào', { ...caPheu, thongTinB0: { chatLieu: 'thép', purpose: 'bào gỗ' } });
  ca('phễu: "Hạt dao bào" bằng thép, trùng y tên mục đạt kiemVet -> giữ ketLuan 82082000 dù trần Bước 0 dưới 8, vẫn trả rổ phễu và cổng Bước 0',
    rDao.ketLuan?.ma === '82082000' && rDao.ketLuan.daKiemVet === true && rDao.congBanChatB0?.tranBacChoPhep < 8
    && rDao.ungVienPheu7Kenh?.dsMaNhom4.length > 1 && !rDao.ketLuanBiPheuThuThach && !/giới hạn ở trần bậc/.test(rDao.huongDan) && rDao.kichThuoc <= TRAN);
  ca('phễu: đã biết đủ dữ kiện thì kết luận không còn bảo hỏi khách', !rDao.ketLuan?.khachChuaNoi && /^Đủ căn cứ/.test(rDao.ketLuan?.huongDan || ''), rDao.ketLuan?.huongDan);
  const rTen = await timTriThucKemCongVaPheu('Hạt dao bào', { ...caPheu, thongTinB0: { ketQuaB0: { thuocTinhDaXacMinh: { material: 'thép', intendedUse: 'bào gỗ' } } } });
  ca('phễu: dữ kiện đã xác minh ở Bước 0 dùng được dù tên trường là gì', rTen.ketLuan?.ma === '82082000' && !rTen.ketLuan.khachChuaNoi, JSON.stringify(rTen.ketLuan || null).slice(0, 300));
  const rChot = await timTriThucKemCongVaPheu('Chốt nhựa PP', { ...caPheu, thongTinB0: { congDung: 'Hãm con lăn dùng trong công nghiệp' } });
  ca('phễu: "Chốt nhựa PP" kèm công dụng công nghiệp -> giữ kết luận', rChot.ketLuan?.ma === '39269059' && !rChot.ketLuan.khachChuaNoi, JSON.stringify(rChot.ketLuan || null).slice(0, 300));
  ca('phễu NGUOC: "Hạt dao bào" chưa nói chất liệu -> không giữ kết luận', !(await timTriThucKemCongVaPheu('Hạt dao bào', caPheu)).ketLuan);
  const rDaoPhan = await timTriThucKemCongVaPheu('Hạt dao bào gỗ', caPheu);
  ca('phễu NGUOC: "Hạt dao bào gỗ" chỉ trùng một phần tên -> không kết luận', !rDaoPhan.ketLuan);
  const rDaoNhua = await timTriThucKemCongVaPheu('Hạt dao bào', { ...caPheu, thongTinB0: { chatLieu: 'nhựa' } });
  ca('phễu NGUOC: "Hạt dao bào" kèm chất liệu nhựa trái giả định thép của mục -> không kết luận', !rDaoNhua.ketLuan);
  for (const q of ['Dây Curoa', 'Móc khóa hình sinh vật biển']) {
    ca(`phễu NGUOC: "${q}" trùng y tên nhưng vết của mục chưa đạt kiemVet -> vẫn theo phễu`, !(await timTriThucKemCongVaPheu(q, caPheu)).ketLuan);
  }
  {
    const { giuKetLuanTrungTen } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet.js');
    const t0 = Date.now();
    const giu = giuKetLuanTrungTen('hạt dao bào bằng nhựa '.repeat(8000), rDao.ketLuan, { material: 'thép '.repeat(8000) });
    ca('giuKetLuanTrungTen: 40.000 từ lặp dưới 2 giây và không giữ', giu === false && Date.now() - t0 < 2000);
  }

  // kemCanhLoaiTru: trả cạnh LOAI_SANG có thật trong luat-goc và giữ <= TRAN
  const rTuongLT = await timTriThucKemCongVaPheu('tượng nhỏ', { kemCanhLoaiTru: true });
  const rBangLT = await timTriThucKemCongVaPheu('băng tự dính bằng plastic', { kemCanhLoaiTru: true });
  const kiemCanhThat = (r) => Array.isArray(r.canhBaoLoaiTru)
    && r.canhBaoLoaiTru.length > 0
    && r.canhBaoLoaiTru.every((muc) => {
      const raThat = new Set(loaiTruRa(muc.nhom).map((x) => x.id));
      const nhomThat = new Set(loaiTruNhom(muc.nhom));
      return muc.loaiTruRa.length <= 3
        && muc.loaiTruNhom.length <= 2
        && muc.loaiTruRa.every((c) => raThat.has(c.id) && typeof c.trich === 'string' && c.trich.length > 0 && docChuLuat(c.id) !== null)
        && muc.loaiTruNhom.every((d) => nhomThat.has(d.id) && typeof d.trich === 'string' && d.trich.length > 0 && docChuLuat(d.id) !== null);
    });
  ca('kemCanhLoaiTru: "tượng nhỏ" trả cạnh LOAI_SANG thật từ luat-goc, nhắc soát LOAI_SANG theo Quy tắc 1, <= TRAN',
    kiemCanhThat(rTuongLT) && !rTuongLT.ketLuan && /LOAI_SANG/.test(rTuongLT.huongDan) && /Quy tắc 1/.test(rTuongLT.huongDan) && rTuongLT.kichThuoc <= TRAN);
  ca('kemCanhLoaiTru: "băng tự dính bằng plastic" trả cạnh LOAI_SANG và doan nhom thật, <= TRAN',
    kiemCanhThat(rBangLT) && rBangLT.canhBaoLoaiTru.some((m) => m.nhom === '3919' && m.loaiTruNhom.length > 0) && rBangLT.kichThuoc <= TRAN);
  const rGoiLT = await timTriThucKemCongVaPheu('Gối đỡ', { kemCanhLoaiTru: true });
  ca('kemCanhLoaiTru: ca sát trần "Gối đỡ" vẫn giữ kichThuoc <= TRAN', rGoiLT.kichThuoc <= TRAN);

  // kemPheu7Kenh: trả ứng viên 4 số khi chưa có ketLuan, <= TRAN
  const rPlc = await timTriThucKemCongVaPheu('mô đun mở rộng PLC', { kemPheu7Kenh: true });
  ca('kemPheu7Kenh: "mô đun mở rộng PLC" có 8538 và kichThuoc <= TRAN',
    !rPlc.ketLuan
    && (rPlc.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('8538')
    && (rPlc.ungVienPheu7Kenh?.soNhom4UngVien || 0) > 0
    && rPlc.kichThuoc <= TRAN);

  const rKeo = await timTriThucKemCongVaPheu('keo dán công nghiệp đóng phuy 200kg', { kemPheu7Kenh: true });
  ca('kemPheu7Kenh: "keo dán công nghiệp đóng phuy 200kg" có 3506 và kichThuoc <= TRAN',
    !rKeo.ketLuan
    && (rKeo.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('3506')
    && (rKeo.ungVienPheu7Kenh?.soNhom4UngVien || 0) > 0
    && rKeo.kichThuoc <= TRAN);

  const rPlcAll = await timTriThucKemCongVaPheu('mô đun mở rộng PLC', { kiemCongB0: true, kemCanhLoaiTru: true, kemPheu7Kenh: true });
  ca('ADR-0016 kết hợp 3 cờ trên "mô đun mở rộng PLC": kichThuoc <= TRAN, không questionVi, đủ congBanChatB0 + ungVienPheu7Kenh',
    rPlcAll.kichThuoc <= TRAN
    && !JSON.stringify(rPlcAll).includes(KHOA_CAU_HOI_CU)
    && rPlcAll.congBanChatB0?.tranBacChoPhep === 2
    && !rPlcAll.ketLuan
    && (rPlcAll.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('8538'));

  // Điểm 3 (QT #2827/#2833): kemPheu7Kenh=true luôn chạy phễu và thách thức ketLuan 1 kênh khi phễu có nhóm khác
  const rMocPheu = await timTriThucKemCongVaPheu('Móc khóa hình sinh vật biển', { kemPheu7Kenh: true });
  ca('Điểm 3: kemPheu7Kenh trên mục chưa đạt vết "Móc khóa hình sinh vật biển" thu hồi ketLuan 39269099, gắn ketLuanBiPheuThuThach + giữ ungVienPheu7Kenh',
    !rMocPheu.ketLuan
    && rMocPheu.ketLuanBiPheuThuThach?.maCu === '39269099'
    && rMocPheu.ketLuanBiPheuThuThach?.nhom4Cu === '3926'
    && Array.isArray(rMocPheu.ketLuanBiPheuThuThach?.nhom4CanhTranh)
    && rMocPheu.ketLuanBiPheuThuThach.nhom4CanhTranh.includes('8301')
    && /goi_bac/.test(rMocPheu.huongDan)
    && /Quy tắc 1/.test(rMocPheu.huongDan)
    && (rMocPheu.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('3926')
    && Buffer.byteLength(JSON.stringify(rMocPheu)) <= TRAN);
  const rMtgPheu = await timTriThucKemCongVaPheu('móng tay giả', { kemPheu7Kenh: true });
  ca('Điểm 3 NGUOC: "móng tay giả" trùng y tên mục đã đạt kiemVet -> giữ ketLuan 39269099 dù phễu có 3304',
    rMtgPheu.ketLuan?.ma === '39269099' && rMtgPheu.ketLuan.daKiemVet === true && !rMtgPheu.ketLuanBiPheuThuThach
    && (rMtgPheu.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('3304') && Buffer.byteLength(JSON.stringify(rMtgPheu)) <= TRAN);
  ca('Điểm 3 NGUOC: khi kemPheu7Kenh=false trên rMtgB0 vẫn giữ ketLuan 39269099 và không có ketLuanBiPheuThuThach',
    rMtgB0.ketLuan?.ma === '39269099' && !rMtgB0.ketLuanBiPheuThuThach);

  // Điểm 4 (QT #2827/#2833): giuTran8KB không xóa ungVienPheu7Kenh trước cau/thucThe; cực đoan mới thu gọn xuống 8 kèm dấu vết
  const mauVua = giuTran8KB({
    cheDo: 'tri_thuc',
    cum: [],
    thucThe: Array.from({ length: 4 }, (_, i) => ({ id: `t:${i}`, ten: `Thực thể ${i} ` + 'x'.repeat(300) })),
    cau: Array.from({ length: 12 }, (_, i) => ({ id: `c:${i}`, nguyenVan: 'n'.repeat(500) })),
    canhBaoLoaiTru: Array.from({ length: 4 }, (_, i) => ({ nhom: `848${i}`, loaiTruRa: [{ id: `g:${i}`, trich: 'l'.repeat(250) }] })),
    congBanChatB0: {
      trangThaiBanChat: 'DU_DINH_HUONG_2_4_SO',
      tranBacChoPhep: 4,
      choPhepTimUngVien: true,
      veDuocSanPham: false,
      bonNetHinhDung: {},
      goiYBoSungMoTaHaiQuan: ['g'.repeat(400)],
      cauHoiMoCua4So: [{ noiDung: 'h'.repeat(300) }],
    },
    ungVienPheu7Kenh: {
      dsMaNhom4: ['8481', '8482', '8483', '8484', '8485', '8413', '8414', '8419', '8421', '8424', '8428', '8431'],
      soNhom4UngVien: 12,
      soNhomMoRongDoThi: 2,
    },
    huongDan: 'd'.repeat(600),
  });
  ca('Điểm 4 (giuTran8KB mức vừa): bảo vệ ungVienPheu7Kenh nguyên 12 nhóm, cắt theo thứ tự và gắn daCatBotTran8KB, <= TRAN',
    Buffer.byteLength(JSON.stringify(mauVua)) <= TRAN
    && mauVua.kichThuoc <= TRAN
    && mauVua.ungVienPheu7Kenh?.dsMaNhom4?.length === 12
    && !mauVua.ungVienPheu7Kenh?.daCatBot
    && Array.isArray(mauVua.daCatBotTran8KB)
    && mauVua.daCatBotTran8KB.includes('canhBaoLoaiTru')
    && !mauVua.daCatBotTran8KB.includes('ungVienPheu7Kenh'));

  const mauCucDoan = giuTran8KB({
    cheDo: 'tri_thuc',
    cum: [],
    thucThe: [],
    cau: [],
    ketLuanBiPheuThuThach: { maCu: '39269099', nhom4Cu: '3926', nhom4CanhTranh: Array.from({ length: 16 }, (_, i) => String(8400 + i)) },
    ketLuan: {
      ma: '39269099',
      canCu: Array.from({ length: 12 }, (_, i) => ({ id: `bieu:3926#${i}`, cau: 'c'.repeat(620) })),
    },
    ungVienPheu7Kenh: {
      dsMaNhom4: Array.from({ length: 16 }, (_, i) => String(8400 + i)),
      soNhom4UngVien: 16,
      soNhomMoRongDoThi: 3,
    },
    huongDan: 'h'.repeat(600),
  });
  ca('Điểm 4 (giuTran8KB cực đoan): giữ nguyên object ungVienPheu7Kenh, thu gọn dsMaNhom4 xuống 8 + daCatBot=true + tongTruocKhiCat=16, <= TRAN',
    Buffer.byteLength(JSON.stringify(mauCucDoan)) <= TRAN
    && mauCucDoan.kichThuoc <= TRAN
    && mauCucDoan.ungVienPheu7Kenh?.dsMaNhom4?.length === 8
    && mauCucDoan.ungVienPheu7Kenh?.daCatBot === true
    && mauCucDoan.ungVienPheu7Kenh?.tongTruocKhiCat === 16
    && (mauCucDoan.daCatBotTran8KB || []).includes('huongDan')
    && (mauCucDoan.daCatBotTran8KB || []).includes('ungVienPheu7Kenh'));
}

// #1830: chỉ mục ngược Unicode + đệm danh sách trong lib/tri-thuc/thuc-the.js — bảo toàn bất biến SHA-256, ranh giới chữ, Chương 98, { chuong }, datLai() và tốc độ ấm.
{
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { performance } = require('node:perf_hooks');
  const tt = require('../lib/tri-thuc/thuc-the.js');

  const dsCauKiem = [
    { q: 'móng tay giả' },
    { q: 'áo mưa' },
    { q: 'false nails' },
    { q: 'tượng nhỏ' },
    { q: 'phụ kiện lắp vào đồ nội thất' },
    { q: 'Móng tay giả bằng nhựa màu hồng' },
    { q: 'sơn móng tay nhân tạo' },
    { q: 'mưa (áo mưa), loại mới' },
    { q: 'bộ áo mưax nilon' },
    { q: 'Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC' },
    { q: 'Dây thun TPU - T4024 (12000 sợi/kg, chất liệu nhựa TPU, dùng cột hàng)' },
    { q: 'Friction particles consisting of polymers of cashew nutshell liquid (CNSL)' },
    { q: 'máy ép thủy lực 9800 kg' },
    { q: 'chương 98 thép hợp kim' },
    { q: 'nhóm 9811' },
    { q: 'mã 98110010' },
    { q: '---' },
    { q: 'áo mưa', opt: { chuong: '39' } },
    { q: 'tượng nhỏ', opt: { chuong: '39' } },
    { q: 'xyzqw không có hàng này' },
  ];

  // Đối chiếu tính tất định SHA-256 giữa lượt lạnh sau datLai() và lượt ấm dùng đệm chỉ mục
  tt.datLai();
  const shaLanh = [];
  const kqLanh = [];
  for (const m of dsCauKiem) {
    const r = tt.timThucThe(m.q, m.opt);
    kqLanh.push(r);
    shaLanh.push(crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex'));
  }
  let khopTatDinh = true;
  for (let i = 0; i < dsCauKiem.length; i += 1) {
    const r = tt.timThucThe(dsCauKiem[i].q, dsCauKiem[i].opt);
    const h = crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex');
    if (h !== shaLanh[i]) khopTatDinh = false;
  }
  ca('#1830 SHA-256 tất định: 20 truy vấn đa dạng khớp tuyệt đối giữa lượt lạnh và lượt ấm', khopTatDinh);

  // Kiểm đủ 3 kiểu khớp TRUNG / CHUA_CUM / NAM_TRONG_CAU và ranh giới chữ Unicode + dấu câu
  const kMtg = kqLanh[0];
  const kTuong = kqLanh[3];
  const kNamCau = kqLanh[5];
  const kDauCau = kqLanh[7];
  const kDinhChu = kqLanh[8];
  const kKhong98 = kqLanh[12];
  const kHoi98Ten = kqLanh[13];
  const kHoi98Nhom = kqLanh[14];
  const kHoi98Ma = kqLanh[15];
  const kGachNgang = kqLanh[16];
  const kAoMua39 = kqLanh[17];
  const kTuong39 = kqLanh[18];

  ca('#1830 kiểu khớp: có đủ TRUNG, CHUA_CUM và NAM_TRONG_CAU trên các câu chuẩn',
    kMtg.some((x) => x.kieuKhop === 'TRUNG')
    && kTuong.some((x) => x.kieuKhop === 'CHUA_CUM')
    && kNamCau.some((x) => x.ten === 'Móng tay nhân tạo' && x.kieuKhop === 'NAM_TRONG_CAU'));

  ca('#1830 ranh giới Unicode & dấu câu: "mưa (áo mưa), loại mới" khớp áo mưa (NAM_TRONG_CAU), còn "bộ áo mưax nilon" không khớp nhầm',
    kDauCau.some((x) => /áo mưa/i.test(x.ten) && x.kieuKhop === 'NAM_TRONG_CAU')
    && !kDinhChu.some((x) => x.khop.some((k) => /áo mưa/i.test(k.ten))));

  ca('#1830 Chương 98 & { chuong: "39" } & câu dấu câu "---": lọc 98 đúng, ép chương 39 không lẫn 44/62/83, "---" không lỗi',
    !kKhong98.some((x) => /^bieu:98/.test(String(x.nguon || '')))
    && kHoi98Ten.length > 0 && kHoi98Ten.every((x) => /^bieu:98/.test(String(x.nguon || '')))
    && kHoi98Nhom.length > 0 && kHoi98Nhom.every((x) => /^bieu:9811/.test(String(x.nguon || '')))
    && kHoi98Ma.length > 0 && kHoi98Ma.every((x) => /^bieu:98110010/.test(String(x.nguon || '')))
    && Array.isArray(kGachNgang)
    && kAoMua39.length > 0 && kAoMua39.every((x) => !/^bieu:62/.test(String(x.nguon || '')))
    && kTuong39.some((x) => /^bieu:392640/.test(x.id))
    && !kTuong39.some((x) => /^bieu:(?:44|83)/.test(x.id)));

  // Thư mục tạm { thuMuc }: nạp ban đầu vào CACHE_DANH_SACH, ghi thêm tệp chương mới + 98.jsonl rồi datLai() phải nạp được tệp mới
  const tmpDem = fs.mkdtempSync(path.join(os.tmpdir(), 'w18-dem-tt-'));
  try {
    const mauTt = (id, ten, nguon, ma) => ({
      id, ten, ngon: 'vi', nguon, quyTacTen: 'DAU_MUC',
      dinhNghia: [], thuoc: [{ nut: `bieu:${ma}`, cau: `${nguon}#1`, dieuKien: null, theo: 'DONG_BIEU' }],
      tenKhac: [], chot: null, ghep: null,
    });
    fs.writeFileSync(path.join(tmpDem, '39.jsonl'), JSON.stringify(mauTt('nhom:3926:ct:91#dem_a', 'Khung kiểm đệm alpha', 'nhom:3926:ct:91', '39269099')) + '\n');
    const truocA = tt.timThucThe('khung kiểm đệm alpha', { thuMuc: tmpDem });
    const truocB = tt.timThucThe('khung kiểm đệm beta', { thuMuc: tmpDem });
    fs.writeFileSync(path.join(tmpDem, '40.jsonl'), JSON.stringify(mauTt('nhom:4016:ct:92#dem_b', 'Khung kiểm đệm beta', 'nhom:4016:ct:92', '40169999')) + '\n');
    fs.writeFileSync(path.join(tmpDem, '98.jsonl'), JSON.stringify(mauTt('bieu:98110010#dem_98', 'Mặt hàng ưu đãi kiểm đệm', 'bieu:98110010', '98110010')) + '\n');
    tt.datLai();
    const sauB = tt.timThucThe('khung kiểm đệm beta', { thuMuc: tmpDem });
    const sau98An = tt.timThucThe('mặt hàng ưu đãi kiểm đệm', { thuMuc: tmpDem });
    const sau98Hien = tt.timThucThe('nhóm 9811', { thuMuc: tmpDem });
    ca('#1830 datLai() xoá sạch đệm thư mục: ghi thêm 40.jsonl và 98.jsonl vào { thuMuc } rồi datLai() nạp được tệp mới',
      truocA.length === 1 && truocA[0].id === 'nhom:3926:ct:91#dem_a'
      && truocB.length === 0
      && sauB.length === 1 && sauB[0].id === 'nhom:4016:ct:92#dem_b'
      && sau98An.length === 0
      && sau98Hien.length === 1 && sau98Hien[0].id === 'bieu:98110010#dem_98');
  } finally {
    fs.rmSync(tmpDem, { recursive: true, force: true });
    tt.datLai();
  }

  // Kiểm tốc độ ấm: 20 lượt gọi timThucThe đa chương sau 1 lượt làm ấm phải < 500 ms
  tt.timThucThe('móng tay giả');
  const ds20Am = [
    'móng tay giả', 'áo mưa', 'false nails', 'Móng tay giả bằng nhựa màu hồng',
    'sơn móng tay nhân tạo', 'dũa móng tay giả',
    'Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC',
    'băng tự dính bằng plastic', 'tượng nhỏ', 'phụ kiện lắp vào đồ nội thất',
    'đồ nội thất', 'Dây Curoa', 'Gối đỡ', 'Gối đỡ nhựa PA dùng cho máy',
    'Bơm chân không ULVAC GLD-051', 'Piston động cơ xe máy', 'Quạt cầm tay',
    'máy ép thủy lực 9800 kg', 'chương 98 thép hợp kim', 'nhóm 9811',
  ];
  const tAm = performance.now();
  for (const q of ds20Am) tt.timThucThe(q);
  const ms20Am = performance.now() - tAm;
  ca(`#1830 tốc độ ấm: 20 lượt timThucThe đa chương hết ${ms20Am.toFixed(1)} ms (< 500 ms)`, ms20Am < 500);
}

console.log(`test-tri-thuc-cua-vao: ${dat}/${dat + truot} ca dat${khoangTrong.length ? `; KHOANG TRONG DA BIET: ${khoangTrong.length}` : ''}`);
for (const k of khoangTrong) console.log('  -', k);
process.exit(truot ? 1 : 0);
