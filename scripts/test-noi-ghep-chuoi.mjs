import './test-isolate-data.mjs';
// Test cho đầu nối bộ ghép chuỗi vào /api/classify (lib/tri-thuc/noi-ghep-chuoi.js, cờ HS_GHEP_CHUOI). Không LLM, không mạng.
// Thứ tự đọc được tiêm cố định (tuyChon.lapCacTruongHop); câu hỏi lấy từ cửa S8 thật.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-noi-ghep-chuoi');
const N = require('../lib/tri-thuc/noi-ghep-chuoi.js');
const { dungCauHoiTuGoi } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet.js');
const { conTrucTiepBieu } = require('../lib/tri-thuc/bac-bieu.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { docTraLoiBoSung, chotDong8TuTraLoi } = require('../lib/doc-tra-loi-bo-sung.js');

const BAT = { HS_GHEP_CHUOI: 'on' };
const THEP = ['7210', '7212', '7208', '7209'];
const SUA = ['0403', '0402'];
// `goi` giữ cách cũ (có hỏi câu nhận diện) để các ca về hỏi lặp, câu dài, câu hai vế vẫn kiểm đúng cơ chế của chúng.
// `goiMacDinh` là đúng thứ khách nhận: kênh khách không hỏi câu nhận diện chép nguyên văn chú giải.
const goi = (tenHang, thuTuDoc = THEP, them = {}) => N.hoiTruocBangGhepChuoi({
  attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang }, env: BAT, tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc }), hoiCauNhanDien: true }, ...them,
});
const goiMacDinh = (tenHang, thuTuDoc = THEP, them = {}) => N.hoiTruocBangGhepChuoi({
  attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang }, env: BAT, tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc }) }, ...them,
});

// ── Cờ và phạm vi kênh ──
kiem('chỉ "on" mới bật; rỗng, off, shadow, 1, true đều là tắt', N.ghepChuoiBat({ HS_GHEP_CHUOI: 'on' }) && N.ghepChuoiBat({ HS_GHEP_CHUOI: ' ON ' }) && [undefined, '', 'off', 'shadow', '1', 'true'].every((v) => !N.ghepChuoiBat({ HS_GHEP_CHUOI: v })) && !N.ghepChuoiBat({}) && !N.ghepChuoiBat(null));
kiem('cờ tắt: trả null (đường cũ không đổi)', (await goi('Thép không hợp kim cán phẳng', THEP, { env: {} })) === null);
kiem('CA NGƯỢC: lượt công khai hoặc khoá dịch vụ khác không bị đụng', (await goi('Thép cán phẳng', THEP, { kenhGoi: null })) === null && (await goi('Thép cán phẳng', THEP, { kenhGoi: 'erp' })) === null);
kiem('CA NGƯỢC: lượt debug và lượt bench không bị đụng', (await goi('Thép cán phẳng', THEP, { debug: true })) === null && (await goi('Thép cán phẳng', THEP, { holdout: true })) === null);
const kenh = (body) => N.thuocKenhChuTuDo({ kenhGoi: 'cong-oz', body });
kiem('CA NGƯỢC: lượt ERP qua Cổng theo đường MẶC ĐỊNH (attributes có evidence và auto) không bị đụng [soát PR #3019]',
  !kenh({ tenHang: 'Thép cán phẳng không hợp kim', attributes: { evidence: 'Tên gốc: 热轧钢板; Thông số: rộng 500mm', auto: '0' } }) && !kenh({ tenHang: 'Thép cán phẳng không hợp kim', thongSo: { evidence: 'rộng 500mm' } }));
kiem('CA NGƯỢC: facts hoặc duKien dạng đối tượng (không phải mảng) cũng không bị đụng', !kenh({ tenHang: 'Thang máy lắp trong tòa nhà', facts: { liftKind: 'passenger' } }) && !kenh({ tenHang: 'Thang máy', duKien: { a: 1 } }));
kiem('CA NGƯỢC: mọi trường dữ kiện có cấu trúc và trường hồ sơ khai báo đều đưa lượt gọi ra ngoài kênh',
  [{ facts: [{ key: 'a', valueVi: 'b' }] }, { duKien: [{}] }, { supplierHs: '7210' }, { nameZh: '钢' }, { tenHangEn: 'steel' }, { tenHangZh: '钢' }, { specs: 'x' }, { technicalSpec: 'x' }, { tier: 'premium' }, { bacEngine: 'premium' }, { auto: true }, { boQuaCache: true }, { dinhDanh: { frame: 1 } },
    { imageTexts: [{ url: 'u', text: 't' }] }, { loaiToKhai: 'A11' }, { manufacturer: 'x' }, { dimensions: '1x2' }, { condition: 'mới' }, { packaging: 'thùng' }, { brand: 'x' }, { model: 'x' }, { thuongHieu: 'x' }, { xuatXu: 'CN' }, { origin: 'CN' }]
    .every((b) => !kenh({ tenHang: 'Thép', ...b })));
kiem('CA NGƯỢC: trường lạ chưa từng khai, miễn có giá trị, cũng đưa lượt gọi ra ngoài kênh (danh sách trắng)', !kenh({ tenHang: 'Thép', truongMoiNamSau: 'x' }) && !kenh({ tenHang: 'Thép', voltage: '220V' }));
kiem('lượt chatbot chỉ có tên hàng, chất liệu, công dụng thuộc kênh; trường khác có mặt nhưng rỗng không làm lệch', kenh({ tenHang: 'Thép' }) && kenh({ tenHang: 'Thép', chatLieu: 'thép', congDung: 'xây dựng' }) && kenh({ tenHang: 'Thép', attributes: {}, facts: [], thongSo: null, specs: '', auto: false }));
kiem('lượt chatbot có kèm thương hiệu hoặc model trong attributes: đứng ngoài kênh (chấp nhận, để không bao giờ gãy ERP)', !kenh({ tenHang: 'Máy khoan', attributes: { Model: 'A1' } }));
kiem('thân yêu cầu rỗng, null hoặc là mảng: ngoài kênh', !kenh(null) && !kenh([]) && !kenh('x'));
{
  const r = await N.hoiTruocBangGhepChuoi({ attrs: { tenHang: 'Thép cán phẳng không hợp kim' }, kenhGoi: 'cong-oz', body: { tenHang: 'Thép cán phẳng không hợp kim', attributes: { evidence: 'rộng 500mm', auto: '0' } }, env: BAT, tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc: THEP }) } });
  kiem('CA NGƯỢC đầu cuối: lượt ERP mặc định với cờ bật trả null, không có NEED_FACTS của ghép chuỗi', r === null);
}

// ── Tách phần bổ sung ──
kiem('tách mô tả gốc và các lần bổ sung theo đúng dạng Cổng nối', JSON.stringify(N.tachBoSung('Thép cuộn | Bổ sung: 500 mm | Bổ sung: có')) === JSON.stringify({ goc: 'Thép cuộn', boSung: ['500 mm', 'có'] }));
kiem('không có phần bổ sung, đầu vào rỗng hoặc hỏng không ném lỗi', N.tachBoSung('Thép').boSung.length === 0 && N.tachBoSung(null).goc === '' && N.tachBoSung(undefined).boSung.length === 0);

// ── Đọc câu trả lời trong chữ khách ──
const cauRong = { khoa: 'truc:CHIEU_RONG', luaChon: [{ value: 'DUOI_600', labelVi: 'Dưới 600 mm' }, { value: 'TU_600', labelVi: 'Từ 600 mm trở lên' }] };
const cauCoKhong = { khoa: 'k', luaChon: [{ value: 'CO', labelVi: 'Có' }, { value: 'KHONG', labelVi: 'Không' }] };
const cauTrangThai = { khoa: 'truc:PHU_MA', luaChon: [{ value: 'CHUA_PHU_MA', labelVi: 'Chưa phủ, mạ hoặc tráng' }, { value: 'DA_PHU_MA', labelVi: 'Đã phủ, mạ hoặc tráng' }] };
kiem('số kèm đơn vị: 500 mm, 50 cm, 0,5 m đều là dưới 600; 1,2 m là từ 600', ['rộng 500 mm', '50cm', 'khoảng 0,5 m'].every((t) => N.docTraLoi(cauRong, t)?.giaTri === 'DUOI_600') && N.docTraLoi(cauRong, 'khổ 1,2 m')?.giaTri === 'TU_600');
kiem('đúng ngưỡng 600 mm là "từ 600"', N.docTraLoi(cauRong, '600 mm')?.giaTri === 'TU_600');
kiem('lời trích là đúng chữ số khách gõ', N.docTraLoi(cauRong, 'rộng 500 mm')?.trich === '500 mm');
kiem('CA NGƯỢC: hai số trong một câu là mơ hồ, không đọc', N.docTraLoi(cauRong, 'dày 2 mm rộng 500 mm') === null);
kiem('CA NGƯỢC: số không kèm đơn vị không được đọc', N.docTraLoi(cauRong, 'khoảng 500') === null);
kiem('khớp nguyên nhãn lựa chọn', N.docTraLoi(cauRong, 'dưới 600 mm nhé')?.giaTri === 'DUOI_600' && N.docTraLoi(cauTrangThai, 'hàng đã phủ, mạ hoặc tráng rồi')?.giaTri === 'DA_PHU_MA');
kiem('câu có / không: đọc theo từ mở đầu', ['có', 'Có ạ', 'đúng rồi', 'phải'].every((t) => N.docTraLoi(cauCoKhong, t)?.giaTri === 'CO') && ['không', 'Không phải', 'ko', 'chưa'].every((t) => N.docTraLoi(cauCoKhong, t)?.giaTri === 'KHONG'));
kiem('CA NGƯỢC: "không có" là không, không bị đọc thành có', N.docTraLoi(cauCoKhong, 'không có')?.giaTri === 'KHONG');
kiem('CA NGƯỢC: chữ không mở đầu bằng có / không thì không đoán', N.docTraLoi(cauCoKhong, 'em nghĩ là có thể') === null && N.docTraLoi(cauCoKhong, 'cotton') === null);
kiem('CA NGƯỢC: có / không không được dùng cho câu trạng thái hay câu khoảng số', N.docTraLoi(cauTrangThai, 'có') === null && N.docTraLoi(cauRong, 'có') === null);
kiem('đầu vào rỗng hoặc câu hỏng không ném lỗi', N.docTraLoi(null, 'có') === null && N.docTraLoi(cauCoKhong, '') === null && N.docTraLoi({ luaChon: [{}] }, 'x') === null);
{
  // Nhãn là nguyên văn dòng biểu thuế: có nhãn 2 ký tự ("Dê"), có nhãn trên 700 ký tự (42.02), có nhãn nằm lọt trong nhãn anh em.
  const cauBieu = (cha) => dungCauHoiTuGoi({ nut: cha, luaChon: conTrucTiepBieu(cha).filter((x) => chu(x) != null).map((x) => ({ id: x, chu: chu(x) })) })[0];
  const cau4So = (ds) => dungCauHoiTuGoi({ nut: null, luaChon: ds.map((x) => ({ id: `bieu:${x}`, chu: chu(`bieu:${x}`) })) })[0];
  const nhanCua = (c, v) => c.luaChon.find((o) => o.value === v).labelVi;
  const khoaHoa = (c, giaTri) => N.duKienTuTraLoiCoKhoa(c, N.docTraLoiCoKhoa([{ factKey: c.khoa, giaTri, chu: 'khách chọn dòng này' }]).get(c.khoa)).giaTri;
  const dsCha = [];
  for (let c = 1; c <= 97; c += 1) for (let n = 1; n <= 99; n += 1) dsCha.push(`bieu:${String(c).padStart(2, '0')}${String(n).padStart(2, '0')}`);
  let soLc = 0; const truot = []; const nhamNhanCu = [];
  while (dsCha.length) {
    const cha = dsCha.pop();
    if (chu(cha) == null) continue;
    const con = conTrucTiepBieu(cha).filter((x) => chu(x) != null);
    dsCha.push(...con);
    if (con.length < 2) continue;
    const c = cauBieu(cha);
    for (const o of c.luaChon) {
      soLc += 1;
      if (N.docTraLoi(c, o.labelVi)?.giaTri !== o.value || khoaHoa(c, o.labelVi) !== o.value || khoaHoa(c, o.labelVi.slice(0, 300)) !== o.value) truot.push(o.value);
      const cu = khoaHoa(c, chu(o.value).slice(0, 90)); // nhãn đời cũ: còn gạch đầu dòng, cắt ở 90 ký tự
      if (cu !== o.value && cu !== 'KHONG_RO') nhamNhanCu.push(`${o.value} thành ${cu}`);
    }
  }
  kiem('khách gửi lại đúng nhãn của mọi nhánh biểu thuế (chữ tự do, có khoá, có khoá bị cắt ở 300 ký tự) đều đọc ra đúng nhánh đó', soLc > 15000 && truot.length === 0, `${truot.length} trượt trên ${soLc}: ${truot.slice(0, 5)}`);
  kiem('CA NGƯỢC: bên gọi gửi lại nhãn đời cũ (gạch đầu dòng, cắt 90 ký tự) thì đúng nhánh hoặc không rõ, không nhảy sang nhánh anh em', nhamNhanCu.length === 0, nhamNhanCu.slice(0, 5).join('; '));
  const noiTrongCau = ['bieu:0101', 'bieu:2601', 'bieu:960860', 'bieu:9608', 'bieu:2835'].flatMap((cha) => { const c = cauBieu(cha); return c.luaChon.filter((o) => N.docTraLoi(c, `Dạ hàng này là ${o.labelVi.toLowerCase()} ạ`)?.giaTri !== o.value).map((o) => o.value); });
  kiem('khách nói tên nhánh trong câu có chữ đệm thì đọc được, kể cả nhãn 2 ký tự và nhãn chứa nhãn anh em', noiTrongCau.length === 0, noiTrongCau.join());
  const c4 = cau4So(['4202', '8535', '8536']);
  kiem('nhãn nhóm 4 số trên 300 ký tự (42.02) gửi lại có khoá vẫn khớp', nhanCua(c4, 'bieu:4202').length > 300 && khoaHoa(c4, nhanCua(c4, 'bieu:4202')) === 'bieu:4202');
  kiem('CA NGƯỢC: nhãn bị cắt tới mức khớp hai nhánh (85.35 và 85.36 trùng 90 ký tự đầu) thì không đoán', khoaHoa(c4, nhanCua(c4, 'bieu:8535').slice(0, 90)) === 'KHONG_RO');
  const doc = (c, t) => N.docTraLoi(c, t)?.giaTri ?? null;
  const cVan = { khoa: 'chon_duoi_v', luaChon: [{ value: 'A', labelVi: 'Phosphat' }, { value: 'B', labelVi: 'Van giảm áp' }] };
  const cDang = { khoa: 'chon_duoi_d', luaChon: [{ value: 'A', labelVi: 'Dạng cuộn' }, { value: 'B', labelVi: 'Dạng tấm' }] };
  const doanMo = ['polyphosphat', 'không phải van giảm áp', 'không phải là loại van giảm áp', 'chưa phải van giảm áp', 'ngoài van giảm áp', 'không có van giảm áp', 'khác với van giảm áp', 'van giảm áp thì không phải',
    'van giảm áp?', 'chắc là van giảm áp', 'có khi là van giảm áp', 'van giảm áp, không phải phosphat'].filter((t) => doc(cVan, t) !== null)
    .concat(['dạng cuộn hoặc gì đó', 'dạng cuộn hay dạng tấm', 'dạng cuộn/tấm'].filter((t) => doc(cDang, t) !== null));
  kiem('CA NGƯỢC: câu chọn nhánh mà lời khách còn chữ khác (phủ định, phân vân, so sánh) thì không đoán', doanMo.length === 0, doanMo.join('; '));
  const phuDinhNhanh = [];
  for (const cha of ['bieu:9608', 'bieu:9606', 'bieu:8542', 'bieu:8471', 'bieu:2601', 'bieu:2710']) { const c = cauBieu(cha); for (const o of c.luaChon) if (doc(c, `không phải là loại ${o.labelVi}`) !== null) phuDinhNhanh.push(o.value); }
  kiem('CA NGƯỢC: phủ định một nhãn dài không được đọc thành nhãn ngắn nằm bên trong nó', phuDinhNhanh.length === 0, phuDinhNhanh.join());
  kiem('khách đáp gọn thì vẫn đọc', doc(cVan, 'là van giảm áp') === 'B' && doc(cVan, 'Dạ, loại van giảm áp nhé anh') === 'B' && doc(cDang, 'hàng dạng cuộn ạ') === 'A');
}
{
  const t0 = Date.now();
  for (const chu of ['có '.repeat(40000), '500 mm '.repeat(40000), 'dưới 600 mm '.repeat(40000), ' '.repeat(200000)]) { N.docTraLoi(cauRong, chu); N.docTraLoi(cauCoKhong, chu); N.tachBoSung(`${chu} | Bổ sung: ${chu}`); }
  kiem('chữ 40.000 từ lặp: dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

// ── Một cuộc hội thoại qua đầu nối ──
const l1 = await goi('Thép không hợp kim cán phẳng');
kiem('lượt đầu: trả ngay NEED_FACTS, đúng một câu, không có kết quả mã', l1 && l1.hoiNgay === true && l1.than.status === 'NEED_FACTS' && l1.than.nextAction.type === 'ASK_USER' && l1.than.nextAction.questions.length === N.SO_CAU_MOI_LUOT && l1.than.results.length === 0);
const q1 = l1.than.nextAction.questions[0];
kiem('câu đầu là câu chiều rộng; chữ câu hỏi mang nhãn các lựa chọn; có căn cứ và khoá', q1.factKey === 'truc:CHIEU_RONG' && q1.questionVi.includes('Dưới 600 mm') && q1.options.length === 2 && q1.trich.length > 0 && q1.khoa === q1.factKey);
kiem('khối ghepChuoi ghi nhóm đã xét', l1.than.ghepChuoi.nhomDaXet.join() === THEP.join() && l1.than.ghepChuoi.loiRa === 'DUNG_HOI');

const l2 = await goi('Thép không hợp kim cán phẳng | Bổ sung: từ 600 mm trở lên');
kiem('khách trả lời "từ 600 mm trở lên": 72.12 bị loại kèm lời trích tên nhóm, máy hỏi câu khác', l2.hoiNgay === true && l2.than.ghepChuoi.nhomDaLoai.some((b) => b.ma === '7212' && b.trich.length > 0 && b.duKien.join() === 'truc:CHIEU_RONG') && l2.than.nextAction.questions[0].factKey !== 'truc:CHIEU_RONG');
const l2b = await goi('Thép không hợp kim cán phẳng | Bổ sung: tôi chưa đo được');
kiem('khách trả lời không đọc được: không loại nhóm nào và KHÔNG hỏi lại câu đó', l2b.than.ghepChuoi.nhomDaLoai.length === 0 && (l2b.hoiNgay === false || l2b.than.nextAction.questions[0].factKey !== 'truc:CHIEU_RONG'));
kiem('cùng đầu vào cho cùng đầu ra (không trạng thái)', JSON.stringify(await goi('Thép không hợp kim cán phẳng | Bổ sung: từ 600 mm trở lên')) === JSON.stringify(l2));

const l3 = await goi('Thép không hợp kim cán phẳng | Bổ sung: 500 mm');
kiem('khách trả lời "500 mm": chỉ còn 72.12, ba nhóm kia bị loại; bộ ghép chuỗi không tự chốt', l3.khoi.nhomDaLoai.map((b) => b.ma).sort().join() === '7208,7209,7210' && l3.khoi.loiRa !== 'CHOT');

{
  const a = await goi('Viên sữa', SUA);
  kiem('câu có / không của sổ tay được hỏi', a.hoiNgay === true && a.than.nextAction.questions[0].options.join() === 'Có,Không');
  const b = await goi('Viên sữa | Bổ sung: có ạ', SUA);
  const loai = (b.khoi || b.than.ghepChuoi).nhomDaLoai.map((x) => x.ma);
  kiem('trả lời "có ạ": một trong hai nhóm bị loại kèm căn cứ', loai.length === 1 && SUA.includes(loai[0]));
}
{
  const r = await goi('xyz', []);
  kiem('không có ứng viên: không hỏi ngay, để động cơ chạy; khối ghi rõ chặng', r.hoiNgay === false && r.khoi.chang === 'BO_DI_BAC_TU_DAU');
  const loi = await N.hoiTruocBangGhepChuoi({ attrs: { tenHang: 'Thép cán phẳng' }, kenhGoi: 'cong-oz', body: {}, env: BAT, tuyChon: { lapCacTruongHop: async () => { throw new Error('phễu hỏng'); } } });
  kiem('lỗi trong đầu nối: không ném ra ngoài, để động cơ chạy, có ghi lỗi hoặc ghi chặng', loi && loi.hoiNgay === false && Boolean(loi.khoi.loi || loi.khoi.loiBac4) && String(loi.khoi.loi || loi.khoi.loiBac4).includes('phễu hỏng'));
  const khongTuyChon = await N.hoiTruocBangGhepChuoi({ attrs: { tenHang: 'xy' }, kenhGoi: 'cong-oz', body: {}, env: BAT, tuyChon: null });
  kiem('tuỳ chọn rỗng không làm hỏng đầu nối', khongTuyChon && typeof khongTuyChon.hoiNgay === 'boolean');
  kiem('tên hàng quá ngắn: bỏ qua', (await goi('a')) === null || (await goi('a')).hoiNgay === false);
}
{
  // Trần lượt: sau bốn lần bổ sung có câu trả lời, máy thôi hỏi dù còn câu.
  const r = await goi('Thép không hợp kim cán phẳng | Bổ sung: a b | Bổ sung: c d | Bổ sung: e f | Bổ sung: g h | Bổ sung: i k');
  kiem('không hỏi quá số câu đang có; hết câu hoặc hết lượt thì để động cơ chạy', r.hoiNgay === false);
  kiem('khi để động cơ chạy: tên hàng cho động cơ ghi từng cặp câu hỏi và câu trả lời, không để câu trả lời cộc lốc', typeof r.tenHangChoDongCo === 'string' && r.tenHangChoDongCo.startsWith('Thép không hợp kim cán phẳng | Hỏi: ') && r.tenHangChoDongCo.includes('Trả lời: a b') && r.tenHangChoDongCo.length <= 1200);
  kiem('lượt đầu chưa có bổ sung: không đổi tên hàng của động cơ', (await goi('Động cơ và sách', ['8501', '4901'])).tenHangChoDongCo === undefined);
}
// ── Câu trục chỉ nói về các nhóm từ hạng 3 trở xuống của thứ tự đọc thì không hỏi (ca thật 24/12/2026) ──
{
  const lyDoCua = (r, khoa) => ((r.khoi || r.than.ghepChuoi).cauBoQua || []).find((x) => x.khoa === khoa)?.lyDo;
  const khoaHoi = (r) => (r.hoiNgay ? r.than.nextAction.questions[0].factKey : null);
  const kq = [];
  for (const [ten, tt, khoa] of [
    ['Automotive car seat heater', ['8708', '8511', '0304', '0302', '8539'], 'truc:BAO_QUAN'],
    ['Vải dệt thoi từ bông', ['5208', '5209', '5407', '5512', '5516'], 'truc:FILAMENT_HAY_STAPLE'],
    ['Ống thép hàn mạ kẽm', ['7306', '7305', '7210', '7212', '7217'], 'truc:CHIEU_RONG'],
  ]) { const r = await goiMacDinh(ten, tt); kq.push([ten, r.hoiNgay, lyDoCua(r, khoa), r.khoi.nhomConLai.join() === tt.join()]); }
  kiem('ghế sưởi ô tô, vải bông, ống thép: hai nhóm đứng đầu đều nằm ngoài câu trục (chọn ô, khoảng số) thì không hỏi, động cơ chạy ngay, đủ nhóm, có ghi lý do',
    kq.every(([, hoi, lyDo, du]) => hoi === false && lyDo === 'CAU_NGOAI_HAI_NHOM_DAU' && du), JSON.stringify(kq));
  const BONG = ['5210', '5203', '5202', '5201', '5206'];
  const b1 = await goiMacDinh('bông xơ', BONG);
  const b2 = await goiMacDinh('bông xơ | Bổ sung: Chưa chải thô hoặc chải kỹ', BONG);
  kiem('CA NGƯỢC: bông xơ, nhóm đứng đầu 52.10 là nhóm sai và nằm ngoài câu nhưng 52.03 đứng nhì nằm trong: vẫn hỏi "chải thô chưa", đáp xong thì chốt 5201.00.00',
    khoaHoi(b1) === 'truc:CHAI_XO' && b2.hoiNgay === false && b2.khoi.loiRa === 'CHOT' && b2.khoi.nhomConLai.join() === '52010000', JSON.stringify([khoaHoi(b1), b2.khoi]).slice(0, 300));
  kiem('CA NGƯỢC: thịt trâu, nhóm đứng đầu 01.02 (trâu sống) nằm ngoài câu, 02.01 đứng nhì nằm trong: vẫn hỏi tươi hay đông lạnh', khoaHoi(await goiMacDinh('thịt trâu Ấn Độ', ['0102', '0201', '0202', '4301', '4101'])) === 'truc:BAO_QUAN');
  // Thép: câu cán nóng / cán nguội chỉ tách 72.08 với 72.09 (hạng 3 và 4) nên chờ. 72.12 rồi 72.10 bị loại thì hai nhóm đó lên đầu và câu được hỏi.
  const T = 'Thép không hợp kim cán phẳng';
  const t1 = await goiMacDinh(T);
  const t2 = await goiMacDinh(`${T} | Bổ sung: từ 600 mm trở lên | Bổ sung: chưa phủ, mạ hoặc tráng`);
  kiem('câu bị hoãn chứ không mất: các nhóm đứng trước bị loại thì câu đó được đưa lên hỏi',
    khoaHoi(t1) === 'truc:CHIEU_RONG' && lyDoCua(t1, 'truc:CACH_CAN') === 'CAU_NGOAI_HAI_NHOM_DAU' && t2.than.ghepChuoi.nhomConLai.join() === '7208,7209' && khoaHoi(t2) === 'truc:CACH_CAN', JSON.stringify([t1.than.ghepChuoi.cauBoQua, t2.khoi]).slice(0, 300));
  kiem('CA NGƯỢC: bảng quyết định không thuộc luật này (sạc đèn pin 85.04: câu "lưu trữ hay chỉ biến đổi" loại được 85.07 đứng trước)',
    khoaHoi(await goiMacDinh('Sạc đèn pin', ['8513', '8509', '8507', '8504', '8506'])) === 'bangQuyetDinh:CF-storage-vs-converter:energyFunction');
}

// ── Ô lối ra: ca thật 24/12/2026, túi nhựa (39.23) bị hỏi nhựa là hạt hay là màng, không ô nào đúng ──
{
  const TUI = ['3923', '3919', '3907', '3920', '3924'];
  const TEN = 'Túi màng nhựa đựng thực phẩm, in chữ';
  const NHAN = 'Không phải loại nào ở trên';
  const thay = [];
  const hoi = (tenHang, traLoiGhepChuoi, thuTuDoc = TUI) => N.hoiTruocBangGhepChuoi({ attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang, ...(traLoiGhepChuoi ? { traLoiGhepChuoi } : {}) }, env: BAT, tuyChon: { lapCacTruongHop: async (c) => { thay.push(String(c)); return { thuTuDoc }; } } });
  const q = (await hoi(TEN)).than.nextAction.questions[0];
  kiem('túi nhựa: câu gửi khách có ô lối ra trong chữ câu hỏi và trong options', q.factKey === 'truc:DANG_NHUA_CH39' && q.options.at(-1) === NHAN && q.questionVi.endsWith(`/ ${NHAN})`), q.questionVi);
  const sau = [await hoi(`${TEN} | Bổ sung: ${NHAN}`), await hoi(`${TEN} | Bổ sung: dạ ${NHAN.toLowerCase()} ạ`), await hoi(TEN, [{ factKey: q.factKey, giaTri: NHAN, chu: 'là cái túi' }])];
  kiem('khách chọn ô lối ra (bằng nhãn, bằng câu nói, bằng khoá): đủ năm nhóm còn sống, không hỏi lại câu đó, tới lượt động cơ, được ghi là đã trả lời chứ không phải không rõ',
    sau.every((r) => r.hoiNgay === false && r.khoi.nhomConLai.join() === TUI.join() && r.khoi.nhomDaLoai.length === 0 && r.khoi.lyDo === 'KHONG_CON_CAU_HOI' && r.tenHangChoDongCo.includes('Trả lời: ')), JSON.stringify(sau.map((r) => [r.hoiNgay, r.khoi.nhomConLai, r.khoi.lyDo])));
  const chonMang = await hoi(`${TEN} | Bổ sung: Thanh, ống, phụ kiện ống, tấm, màng, dải`);
  kiem('CA NGƯỢC: khách chọn một ô thật thì chữ gửi động cơ vẫn là nguyên lời khách', chonMang.tenHangChoDongCo.endsWith('Trả lời: Thanh, ống, phụ kiện ống, tấm, màng, dải'));
  kiem('chữ của ô lối ra không lọt vào chữ mà phễu tìm nhóm đọc', thay.length >= 4 && thay.every((c) => c === TEN), JSON.stringify([...new Set(thay)]));
  const khongRo = await hoi(`${TEN} | Bổ sung: không rõ`);
  kiem('khách không rõ: bảng trả lời có điều kiện chỉ có các ô dẫn tới mã, không có dòng "không phải loại nào thì là mã …"', khongRo.khoi.dapAnDieuKien.length === 3 && khongRo.khoi.dapAnDieuKien.every((n) => n.neu[0].giaTri !== '__KHAC__'), JSON.stringify(khongRo.khoi.dapAnDieuKien).slice(0, 300));
  const cauCan = { khoa: 'truc:CACH_CAN', nguon: 'SOI_TRUC', luaChon: [{ value: 'CAN_NONG', labelVi: 'Cán nóng' }, { value: 'CAN_NGUOI', labelVi: 'Cán nguội (ép nguội)' }, { value: '__KHAC__', labelVi: NHAN }] };
  kiem('bộ đọc lời mở đầu không tự chọn ô lối ra thay khách; CA NGƯỢC: có ô lối ra vẫn đọc được "cán nóng"',
    N.docDuKienMoDau(cauCan, 'thép tấm, không phải loại nào ở trên') === null && N.docDuKienMoDau(cauCan, 'thép tấm cán nóng')?.giaTri === 'CAN_NONG');
  const baO = await hoi('Khay cắm dao', null, ['3902', '3915', '3920', '3926']);
  kiem('câu dạng nhựa ba ô (147 ký tự) thêm ô lối ra vẫn được hỏi, không rơi vì quá trần 160', baO.hoiNgay === true && baO.than.nextAction.questions[0].options.length === 4 && baO.than.nextAction.questions[0].questionVi.length > N.DAI_CAU_KENH);
  // Động cơ đọc nguyên lời khách. Ghi lại tên các ô khách đã gạt thì bộ đọc câu trả lời hiểu ngược thành "khách xác nhận" ô đó.
  const CHUOI = ['0803', '5305', '0304', '0305', '5311'];
  const chuoi = await hoi(`chuối | Bổ sung: ${NHAN}, chuối sấy khô`, null, CHUOI);
  const docNguoc = chotDong8TuTraLoi({ pn6: '080310', productText: chuoi.tenHangChoDongCo, traLoiDong: docTraLoiBoSung({ tenHang: chuoi.tenHangChoDongCo, top6: '080310' }).traLoiDong });
  kiem('khách gạt cả "Đông lạnh" lẫn "Tươi": máy không được chốt dòng 8 số nào của hai ô đó', (await hoi('chuối', null, CHUOI)).than.nextAction.questions[0].options.join() === ['Đông lạnh', 'Tươi hoặc ướp lạnh', NHAN].join() && chuoi.tenHangChoDongCo.endsWith(`Trả lời: ${NHAN}, chuối sấy khô`) && !docNguoc, JSON.stringify([chuoi.tenHangChoDongCo, docNguoc && docNguoc.hs]));
}

// ── Kênh khách không hỏi câu nhận diện (thử chatbot thật trưa 14/12/2026: 9 cuộc hỏi) ──
{
  const ck = (noiDung, luaChon = [{ value: 'CO' }, { value: 'KHONG' }]) => N.laCauNhanDien({ noiDung, luaChon });
  kiem('câu nhận diện: hỏi hàng LÀ một thứ khác, lựa chọn Có / Không',
    ['Hàng có phải là "Máy tính (calculator), máy kế toán, máy tính tiền" không?', 'Hàng là bộ điện thoại?', 'Hàng hoá có phải là bột đồng hoặc vảy đồng?', 'Hàng này là đá quý và bán quý không?', 'Sản phẩm là cát chứa feldspathic?', 'Là đệm hoặc đệm ghế loại dài được trình bày riêng?', 'Chỉ là bộ phận chuyển mạch đơn giản (vd hai chuyển mạch và một đầu nối), không phải bảng/tủ tổ hợp?'].every((c) => ck(c)));
  kiem('CA NGƯỢC: câu về đặc điểm của hàng không phải câu nhận diện',
    ['Chiều rộng của hàng là bao nhiêu mm?', 'Nguồn sáng LED có chứa thêm các phần tử nhằm mục đích cung cấp nguồn điện?', 'Hàng này có được trộn với nước vôi để dùng trong y học không?', 'Sữa hoặc kem đã được làm đông, lên men hoặc axit hoá?', 'Hàng có đầu đèn ren xoáy không?'].every((c) => !ck(c)));
  kiem('CA NGƯỢC: câu chọn giữa hai nhãn (không phải Có / Không) không bị coi là câu nhận diện', !ck('Là bóng đèn hay bộ đèn hoàn chỉnh?', [{ value: 'BONG' }, { value: 'BO_DEN' }]) && !ck('Hàng là bộ điện thoại?', []));
  const t0 = Date.now();
  for (const tu of ['hàng ', 'là ', 'có phải ', 'sản phẩm này ', 'chỉ ']) N.laCauNhanDien({ noiDung: tu.repeat(40000), luaChon: [{ value: 'CO' }, { value: 'KHONG' }] });
  kiem('khuôn câu nhận diện: 40.000 từ lặp chạy dưới 2 giây (quy tắc 6b)', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);

  const KHOAN = ['8467', '8465', '8459', '8464', '8205'];
  const PHIM = ['8471', '8470', '8443', '8472', '9209'];
  const kh = await goiMacDinh('Máy khoan cầm tay', KHOAN);
  kiem('máy khoan cầm tay: khách không bị hỏi câu nhận diện nào, tới lượt động cơ; câu bị bỏ có ghi lý do',
    kh.hoiNgay === false && (kh.khoi.cauBoQua || []).some((x) => x.lyDo === 'CAU_NHAN_DIEN_DE_DONG_CO') && kh.khoi.nhomConLai.includes('8467'), JSON.stringify(kh.khoi).slice(0, 300));
  const ph = await goiMacDinh('Bàn phím máy tính có dây', PHIM);
  kiem('bàn phím máy tính: không còn câu "có phải máy tính tiền không"; nhóm 84.71 vẫn còn sống', ph.hoiNgay === false && ph.khoi.nhomConLai.includes('8471'), JSON.stringify(ph.khoi).slice(0, 300));
  kiem('CA NGƯỢC: cách cũ (hoiCauNhanDien) thì hai mặt hàng trên vẫn bị hỏi câu nhận diện', (await goi('Máy khoan cầm tay', KHOAN)).hoiNgay === true && /máy tính tiền/.test((await goi('Bàn phím máy tính có dây', PHIM)).than.nextAction.questions[0].questionVi));
  const th = await goiMacDinh('Thép không hợp kim cán phẳng', THEP);
  kiem('CA NGƯỢC: thép cán phẳng vẫn được hỏi câu thông số (chiều rộng), giống cách cũ', th.hoiNgay === true && th.than.nextAction.questions[0].questionVi === (await goi('Thép không hợp kim cán phẳng', THEP)).than.nextAction.questions[0].questionVi && /Chiều rộng/.test(th.than.nextAction.questions[0].questionVi));
  const su = await goiMacDinh('Sữa chua uống', SUA);
  // Từ 14/12/2026 câu sổ tay có gốc là câu loại trừ của chú giải là câu MỘT CHIỀU ("Không" không loại nhóm nào, cửa S8 gắn motChieu).
  // Kênh khách không hỏi loại câu đó: phần lớn chỉ tốn một lượt của khách. "Đã lên men chưa" thuộc loại này.
  kiem('câu một chiều của sổ tay ("đã lên men chưa") không hỏi ở kênh khách, có ghi lý do', su.hoiNgay === false && (su.khoi.cauBoQua || []).some((x) => x.lyDo === 'CAU_MOT_CHIEU') && su.khoi.nhomConLai.includes('0403'), JSON.stringify(su.khoi).slice(0, 300));
  kiem('CA NGƯỢC: cách cũ (hoiCauNhanDien) thì câu đó vẫn hỏi', (await goi('Sữa chua uống', SUA)).hoiNgay === true && /lên men/.test((await goi('Sữa chua uống', SUA)).than.nextAction.questions[0].questionVi));
  // Câu Có / Không mà "Có" chỉ giữ một nhóm không đứng đầu thứ tự đọc: hỏi hàng có phải thật ra là thứ của nhóm khác.
  const cau2 = (giuCo, giuKhong) => ({ noiDung: 'Hòm, vali hoặc túi xách tay?', luaChon: [{ value: 'CO', giu: giuCo }, { value: 'KHONG', giu: giuKhong }] });
  kiem('câu mà "Có" chỉ giữ một nhóm KHÔNG đứng đầu: là câu hỏi sang nhóm khác', N.laCauHoiSangNhomKhac(cau2(['4202'], ['3926']), ['3926', '4202', '8517']));
  kiem('CA NGƯỢC: "Có" giữ nhóm đứng đầu, "Có" giữ từ hai nhóm, câu nhiều lựa chọn, hoặc không biết thứ hạng: không phải',
    !N.laCauHoiSangNhomKhac(cau2(['3926'], ['4202']), ['3926', '4202']) && !N.laCauHoiSangNhomKhac(cau2(['4202', '8517'], ['3926']), ['3926', '4202', '8517'])
    && !N.laCauHoiSangNhomKhac({ noiDung: 'Hàng được cán nóng hay cán nguội?', luaChon: [{ value: 'CAN_NONG', giu: ['7208'] }, { value: 'CAN_NGUOI', giu: ['7209'] }] }, ['7210', '7208', '7209'])
    && !N.laCauHoiSangNhomKhac(cau2(['4202'], ['3926']), []) && !N.laCauHoiSangNhomKhac(cau2(['4202'], ['3926']), undefined));
  const SUA2 = ['0401', '0403'];
  const tuoi = await goiMacDinh('Sữa tươi tiệt trùng', SUA2);
  const chua = await goiMacDinh('Sữa chua uống', SUA);
  kiem('cùng câu "đã lên men chưa": nhóm sữa tươi đứng đầu thì lý do vẫn là câu hỏi sang nhóm khác; nhóm sữa lên men đứng đầu thì lý do là câu một chiều',
    chua.hoiNgay === false && (chua.khoi.cauBoQua || []).some((x) => x.lyDo === 'CAU_MOT_CHIEU') && tuoi.hoiNgay === false && (tuoi.khoi.cauBoQua || []).some((x) => x.lyDo === 'CAU_HOI_SANG_NHOM_KHAC'), JSON.stringify(chua.khoi).slice(0, 300));
  kiem('CA NGƯỢC: cách cũ thì sữa tươi vẫn bị hỏi câu đó', (await goi('Sữa tươi tiệt trùng', SUA2)).hoiNgay === true);
  // Đi hết cuộc hỏi ở chế độ mặc định: không lượt nào khách nhận câu nhận diện.
  const moi = [];
  for (const [ten0, tt] of [['Máy khoan cầm tay', KHOAN], ['Bàn phím máy tính có dây', PHIM], ['Bóng đèn LED', ['8539', '9405', '8541', '8509', '8513']], ['Ghế văn phòng xoay', ['9401', '9404', '8304', '9403', '9406']]]) {
    let ten = ten0; let r = await goiMacDinh(ten, tt);
    for (let i = 0; i < 6 && r.hoiNgay; i += 1) { moi.push(r.than.nextAction.questions[0]); ten = `${ten} | Bổ sung: không`; r = await goiMacDinh(ten, tt); }
  }
  kiem('bốn mặt hàng, khách luôn trả lời "không": không câu nào gửi khách là câu nhận diện', moi.every((q) => !N.KHUON_CAU_NHAN_DIEN.test(q.questionVi)), JSON.stringify(moi.map((q) => q.questionVi)).slice(0, 400));
}

// ── Bốn lỗi lộ ra khi thử trên chatbot thật ngày 14/12/2026 ──
{
  // (1) Hỏi lặp: "máy khoan cầm tay" — một lần trả lời "có" là đủ, không bị hỏi ba lần cùng một ý.
  const KHOAN = ['8467', '8465', '8459', '8464', '8205'];
  // Trần 160 ký tự (trần của Lễ tân tới sáng 14/12/2026) để giữ nguyên kịch bản đã gặp trên chatbot thật.
  const goi160 = (ten, thuTuDoc) => goi(ten, thuTuDoc, { tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc }), daiCauKenh: 160, hoiCauNhanDien: true } });
  const k1 = await goi160('Máy khoan cầm tay', KHOAN);
  const cauK1 = k1.than.nextAction.questions[0].questionVi;
  const giong = (a, b) => { const A = new Set(a.toLowerCase().split(/\s+/)); const B = new Set(b.toLowerCase().split(/\s+/)); return [...A].filter((x) => B.has(x)).length / new Set([...A, ...B]).size; };
  let ten = 'Máy khoan cầm tay'; const daHoi = [cauK1]; let r = k1;
  for (let i = 0; i < 6 && r.hoiNgay; i += 1) { ten = `${ten} | Bổ sung: có`; r = await goi160(ten, KHOAN); if (r.hoiNgay) daHoi.push(r.than.nextAction.questions[0].questionVi); }
  kiem('máy khoan cầm tay, khách luôn trả lời "có": không có hai câu nào gần như trùng chữ nhau trong cả cuộc hỏi', daHoi.every((a, i) => daHoi.slice(0, i).every((b) => giong(a, b) < 0.8)), JSON.stringify(daHoi).slice(0, 400));
  kiem('máy khoan cầm tay: MỘT câu ở chặng nhóm là đủ loại ba nhóm có cùng mô tả trong chú giải, rồi tới lượt động cơ; 84.67 còn sống',
    daHoi.length === 1 && r.hoiNgay === false && r.khoi.nhomConLai.join() === '8467,8205' && ['8465', '8459', '8464'].every((m) => r.khoi.nhomDaLoai.some((x) => x.ma === m)), `${daHoi.length} câu, còn ${r.khoi.nhomConLai.join()}`);

  // (2) Câu dài hơn chỗ kênh hiển thị được: không hỏi, có ghi lý do.
  const DEN = ['8539', '9405', '8541', '8509', '8513'];
  const d1 = await goi160('Bóng đèn LED', DEN);
  const moiCau = [];
  let rd = d1; let tenD = 'Bóng đèn LED';
  for (let i = 0; i < 6 && rd.hoiNgay; i += 1) { moiCau.push(rd.than.nextAction.questions[0].questionVi); tenD = `${tenD} | Bổ sung: không rõ lắm`; rd = await goi160(tenD, DEN); }
  kiem('không câu nào gửi khách dài quá trần của kênh (thử với trần 160)', [...daHoi, ...moiCau].every((c) => c.length <= 160));
  const goi480 = (ten, thuTuDoc) => goi(ten, thuTuDoc, { tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc }), daiCauKenh: 480, hoiCauNhanDien: true } });
  kiem('trần mặc định của chặng ghép chuỗi là 160 ký tự (trần độ dễ đọc, không đi theo trần hiển thị 480 của Lễ tân)', N.DAI_CAU_KENH === 160 && (await goi('Bóng đèn LED', DEN)).than.nextAction.questions[0].questionVi.length <= 160);
  kiem('mặc định: câu đầu của máy khoan và của bóng đèn LED đều không quá 160 ký tự', (await goi('Máy khoan cầm tay', KHOAN)).than.nextAction.questions[0].questionVi.length <= 160 && d1.than.nextAction.questions[0].questionVi === (await goi('Bóng đèn LED', DEN)).than.nextAction.questions[0].questionVi);
  kiem('CA NGƯỢC: nới trần lên 480 thì câu 181 ký tự của máy khoan được hỏi (đúng lỗi đã gặp trên chatbot thật trưa 14/12)', (await goi480('Máy khoan cầm tay', KHOAN)).than.nextAction.questions[0].questionVi.length > 160 && cauK1.length <= 160);
  kiem('câu quá dài được ghi là bị bỏ kèm lý do, không biến mất im lặng', (d1.khoi.cauBoQua || []).some((x) => x.lyDo === 'QUA_DAI_CHO_KENH'), JSON.stringify(d1.khoi.cauBoQua || []).slice(0, 200));
  kiem('bóng đèn LED: không còn câu chọn giữa hai vế với lựa chọn Có / Không', moiCau.every((c) => !/\) hay nguồn sáng/.test(c)), JSON.stringify(moiCau).slice(0, 300));

  // (3) Động cơ không hỏi lại câu khách đã được hỏi.
  const than = { status: 'NEED_FACTS', nextAction: { type: 'ASK_USER', questions: [
    { questionVi: 'Hàng có phải là "Đèn LED dải" không? (phải → nhóm 94.05, không thuộc nhóm 85.39)' }, { questionVi: 'Hàng có phải là "Loại đầu đèn ren xoáy" không?' }] } };
  const motCau = (cau, dap = 'chịu') => ({ cau: [{ cau }], dap }); // lượt chỉ gửi một câu, khách có đáp
  const loc = N.boCauDaHoi(than, [motCau('Hàng có phải là "Đèn LED dải" không?')]);
  kiem('câu của động cơ trùng câu đã hỏi ở chặng ghép chuỗi bị bỏ; câu khác giữ nguyên; không sửa đầu vào', loc.nextAction.questions.length === 1 && loc.nextAction.questions[0].questionVi.includes('ren xoáy') && than.nextAction.questions.length === 2 && loc.status === 'NEED_FACTS');
  const HOI = 'Hàng có phải là "Đèn LED dải" không?';
  const hetCau = (missing) => N.boCauDaHoi({ status: 'NEED_FACTS', results: [{ hs: '853952', hsLevel: 6 }], missing, review: { needed: false, reasons: [] }, nextAction: { type: 'ASK_USER', questions: [{ questionVi: `${HOI} (…)` }] } }, [motCau(HOI), motCau('Chưa chốt được: mã bị cổng chặn')]);
  const het = hetCau([HOI, 'Công suất?']);
  kiem('bỏ xong không còn câu nào: không hỏi vòng, kết quả chờ người xem lại, mã và missing giữ nguyên', het.status === 'REVIEW' && het.trangThaiPhanLoai === 'CAN_XAC_NHAN' && het.nextAction.type === 'USER_CONFIRM' && het.nextAction.duDuKien === false && !het.nextAction.questions && het.review.needed === true && het.review.reasons.length === 1 && het.results[0].hs === '853952' && het.missing.length === 2, JSON.stringify(het));
  const chan = hetCau([HOI, 'Chưa chốt được: mã bị cổng chặn']);
  kiem('CA NGƯỢC: mã đang bị cổng chặn thì sang chuyên gia, không mời khách xác nhận mã đó', chan.status === 'NEEDS_EXPERT' && chan.trangThaiPhanLoai === 'CAN_CHUYEN_GIA' && chan.nextAction.type === 'HUMAN_REVIEW' && chan.nextAction.reasonCode === 'GATE_BLOCKED' && chan.nextAction.reasonVi.includes('cổng chặn') && chan.missing.length === 2, JSON.stringify(chan));
  kiem('câu khách đáp theo khoá cũng không hỏi lại', N.boCauDaHoi({ status: 'NEED_FACTS', results: [], nextAction: { questions: [{ questionVi: 'Hàng có phải là "Củ cải" không?', factKey: 'laDong:07061020' }, { questionVi: 'Kích thước của hàng là gì?' }] } }, [], [{ key: 'laDong:07061020' }]).nextAction.questions.length === 1);
  const kt = 'Kích thước của hàng là gì?'; const oDap = (f) => N.boCauDaHoi({ status: 'NEED_FACTS', results: [], missing: [kt, 'Công suất?'], nextAction: { questions: [{ questionVi: kt, factKey: 'kichThuoc' }, { questionVi: 'Công suất?' }] } }, [], [f]);
  kiem('ô khách đáp chỉ kèm chữ câu hỏi (ERP): cũng là đã đáp, và câu ấy không còn thiếu', [{ key: 'khachTuKhai1', labelVi: kt }, { key: 'hoSo:kichThuoc' }].every((f) => { const k = oDap(f); return k.nextAction.questions.map((q) => q.questionVi).join() === 'Công suất?' && k.missing.join() === 'Công suất?'; }));
  const [vao, ra] = ['Điện áp vào của tủ là bao nhiêu V?', 'Điện áp ra của tủ là bao nhiêu V?']; const haiAp = (f) => N.boCauDaHoi({ status: 'NEED_FACTS', results: [], nextAction: { questions: [vao, ra].map((questionVi) => ({ questionVi, factKey: 'dienAp', factKeyNguon: 'llm' })) } }, [], [f]).nextAction.questions?.map((q) => q.questionVi).join();
  kiem('hai câu AI khác nhau chung một khoá đoán: đáp câu nào thôi câu ấy; ô điền sẵn không phải câu nào thì vẫn hỏi cả hai', haiAp({ key: 'hoSo:dienAp', labelVi: vao }) === ra && haiAp({ key: 'dienAp', labelVi: ra }) === vao && haiAp({ key: 'hoSo:dienAp', labelVi: 'Điện áp' }) === [vao, ra].join());
  const keoTheo = N.boCauDaHoi({ status: 'NEED_FACTS', results: [], nextAction: { questions: [vao, ra].map((questionVi) => ({ questionVi, factKey: 'dienAp', factKeyNguon: 'llm' })) } }, [], [{ key: 'dienAp', labelVi: vao }, { key: 'dienAp' }]).nextAction.questions?.map((q) => q.questionVi).join();
  kiem('Cổng gửi ô có chữ câu hỏi, kèm `traLoiGhepChuoi` chỉ có khoá đoán ấy: câu kia vẫn hỏi', keoTheo === ra, keoTheo);
  kiem('CA NGƯỢC: ô khác khoá khác chữ, ô không khoá không nhãn thì không bỏ câu nào', [{ key: 'khachTuKhai1', labelVi: 'Kích thước' }, { key: '', labelVi: '' }, {}].every((f) => oDap(f).nextAction.questions.length === 2 && oDap(f).missing.length === 2));
  kiem('CA NGƯỢC: không có câu đã hỏi, thân không có câu hỏi, hoặc chữ đã hỏi quá ngắn thì không đổi gì', N.boCauDaHoi(than, []) === than && N.boCauDaHoi(than, null) === than && N.boCauDaHoi({ results: [] }, [motCau(HOI)]).results.length === 0 && N.boCauDaHoi(than, [motCau('Hàng')]) === than && N.boCauDaHoi(null, [motCau('abc')]) === null);
  // Câu đang ở đâu trong cuộc hỏi (#3080): đã đáp thì thôi, chưa rõ thì hỏi thêm một lần, không câu nào quá hai lần.
  const HAI = [{ cau: HOI, options: ['Có', 'Không'] }, { cau: 'Dạng bảo quản của hàng là gì?', options: ['Tươi', 'Đông lạnh'] }];
  const [c1, c2] = HAI.map((q) => ({ questionVi: q.cau }));
  const tt = (...luot) => [c1, c2].map((c) => N.trangThaiCau(c, luot.map(([cau, dap]) => ({ cau, dap })))).join();
  kiem('gửi hai câu, lời đáp khớp nhãn của một câu: câu đó thôi, câu kia hỏi lại đúng một lần', tt([HAI, 'Đông lạnh ạ']) === 'HOI_LAI,DA_DAP' && tt([HAI, 'vâng ạ']) === 'DA_DAP,HOI_LAI' && tt([HAI, 'Đông lạnh ạ'], [HAI, 'chịu']) === 'HET_LUOT,DA_DAP');
  kiem('gửi một câu có lựa chọn mà lời đáp không khớp ("để em hỏi lại") thì hỏi lại; câu không có lựa chọn thì có đáp là xong', tt([[HAI[0]], 'để em hỏi lại']) === 'HOI_LAI,MOI' && tt([[HAI[0]], 'không phải ạ']) === 'DA_DAP,MOI' && N.trangThaiCau(c1, [motCau(HOI)]) === 'DA_DAP');
  kiem('lượt không còn nhớ, hoặc không gửi câu nào, thì không tính', tt([[], 'a'], [null, 'b'], [undefined, 'c']) === 'MOI,MOI');
  const hoiLai = N.boCauDaHoi({ status: 'NEED_FACTS', nextAction: { questions: [c1] } }, [{ cau: [HAI[0]], dap: 'để em hỏi lại' }]).nextAction.questions[0].questionVi;
  kiem('câu hỏi lại có lời dẫn, và vẫn được nhận ra là cùng một câu ở lượt sau', hoiLai === `Em chưa rõ ý này: ${HOI}` && N.trangThaiCau(c1, [{ cau: [HAI[0]], dap: 'x' }, { cau: [{ ...HAI[0], cau: hoiLai }], dap: 'y' }]) === 'HET_LUOT');
  const doi = N.boCauDaHoi({ status: 'NEED_FACTS', nextAction: { questions: [c1, c2, { ...c1 }] } }, []);
  kiem('hai dòng biểu thuế trùng tên: câu y hệt chỉ ra khách một lần trong một lượt', doi.status === 'NEED_FACTS' && doi.nextAction.questions.map((q) => q.questionVi).join() === [c1, c2].map((q) => q.questionVi).join());
  kiem('câu ngắn dưới 12 chữ cũng được đếm khi trùng nguyên câu', N.trangThaiCau({ questionVi: 'Công suất?' }, [motCau('Công suất?')]) === 'DA_DAP' && N.trangThaiCau({ questionVi: 'Công suất?' }, [motCau('Công suất định mức?')]) === 'MOI');
  const xong2 = await goi('Thép không hợp kim cán phẳng | Bổ sung: a b | Bổ sung: c d | Bổ sung: e f | Bổ sung: g h | Bổ sung: i k');
  kiem('khi tới lượt động cơ: đầu nối trao chữ đầy đủ của các câu đã hỏi để lọc câu trùng', xong2.hoiNgay === false && Array.isArray(xong2.cauDaHoi) && xong2.cauDaHoi.length >= 1 && xong2.cauDaHoi.every((c) => c.length > 12 && c.endsWith('?')), JSON.stringify(xong2.cauDaHoi || null).slice(0, 200));

  // (4) Câu trả lời trần không vào chữ tìm nhóm; chữ bổ sung có nội dung riêng thì vào.
  const thay = [];
  const pheu = { lapCacTruongHop: async (chu) => { thay.push(String(chu)); return { thuTuDoc: THEP }; } };
  const tran = await goi('Thép không hợp kim cán phẳng | Bổ sung: khoảng 500 mm', THEP, { tuyChon: pheu });
  kiem('câu trả lời trần ("khoảng 500 mm") được đọc thành dữ kiện và không lọt vào chữ phễu đọc', thay.length >= 2 && thay.every((c) => !/500/.test(c)) && tran.khoi.nhomDaLoai.length > 0, JSON.stringify(thay).slice(0, 200));
  thay.length = 0;
  const pheuSua = { lapCacTruongHop: async (chu) => { thay.push(String(chu)); return { thuTuDoc: SUA }; }, hoiCauNhanDien: true }; // cách cũ: câu sữa vẫn được hỏi, để kiểm cơ chế đọc câu trả lời trần
  const coA = await goi('Viên sữa | Bổ sung: có ạ', SUA, { tuyChon: pheuSua });
  kiem('trả lời "có ạ" cũng không lọt vào chữ phễu đọc, dữ kiện vẫn đứng được', thay.length >= 2 && thay.every((c) => !/có ạ/.test(c)) && coA.khoi.nhomDaLoai.length === 1, JSON.stringify(thay).slice(0, 200));
  thay.length = 0;
  const dai = await goi('Thép không hợp kim cán phẳng | Bổ sung: 500 mm, loại cuộn dày 2 ly dùng làm mái tôn lợp nhà xưởng', THEP, { tuyChon: pheu });
  kiem('CA NGƯỢC: chữ bổ sung có nội dung riêng vẫn vào chữ phễu đọc', thay.some((c) => /mái tôn/.test(c)), JSON.stringify(dai.khoi.nhomDaLoai.map((x) => x.ma)));
  thay.length = 0;
  await goi('Thép không hợp kim cán phẳng | Bổ sung: hàng này của Hòa Phát', THEP, { tuyChon: pheu });
  kiem('CA NGƯỢC: chữ bổ sung không đọc ra câu trả lời vẫn vào chữ phễu đọc', thay.some((c) => /Hòa Phát/.test(c)));
}

// ── Câu trả lời có khoá (`traLoiGhepChuoi`), theo đề xuất của Cổng ngày 14/12/2026 ──
{
  const goiK = (tenHang, traLoiGhepChuoi, thuTuDoc = THEP) => N.hoiTruocBangGhepChuoi({ attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang, traLoiGhepChuoi }, env: BAT, tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc }) } });
  const TEN = 'Thép không hợp kim cán phẳng';
  const dau = await goi(TEN);
  const q1 = dau.than.nextAction.questions[0];
  kiem('lượt đầu: câu hỏi mang factKey và options để bên gọi gửi lại câu trả lời có khoá', q1.factKey === q1.khoa && q1.options.length >= 2 && q1.factKeyNguon === 'ghep-chuoi');
  kiem('trường traLoiGhepChuoi nằm trong danh sách trắng: lượt gọi ở lại kênh chữ tự do', N.TRUONG_DUOC_PHEP.has('traLoiGhepChuoi') && N.thuocKenhChuTuDo({ kenhGoi: 'cong-oz', body: { tenHang: TEN, traLoiGhepChuoi: [{ factKey: q1.factKey, giaTri: q1.options[0], chu: 'x y' }] } }));
  kiem('CA NGƯỢC: thêm trường lạ bên cạnh traLoiGhepChuoi thì lượt gọi vẫn rời kênh (ERP không bị đụng)', !N.thuocKenhChuTuDo({ kenhGoi: 'cong-oz', body: { tenHang: TEN, traLoiGhepChuoi: [{ factKey: 'a', giaTri: 'b' }], attributes: { evidence: 'x', auto: '0' } } }));

  // Cùng một câu trả lời, gửi bằng khoá và gửi bằng chữ, phải cho cùng kết quả.
  const bangChu = await goi(`${TEN} | Bổ sung: ${q1.options[0]}`);
  const bangKhoa = await goiK(TEN, [{ factKey: q1.factKey, giaTri: q1.options[0], chu: q1.options[0] }]);
  const cot = (r) => JSON.stringify({ h: r.hoiNgay, con: r.khoi.nhomConLai, loai: r.khoi.nhomDaLoai.map((x) => x.ma), cau: r.hoiNgay ? r.than.nextAction.questions[0].khoa : null });
  kiem('trả lời bằng khoá cho cùng kết quả với trả lời bằng chữ: cùng nhóm bị loại, cùng câu kế tiếp', cot(bangKhoa) === cot(bangChu) && bangKhoa.khoi.nhomDaLoai.length > 0, `${cot(bangKhoa)} | ${cot(bangChu)}`);
  kiem('số lượt đã dùng đếm cả lượt trả lời bằng khoá', bangKhoa.khoi.soLuotDaDung === 1);

  // Lời khách diễn đạt khác nhãn: mô hình của bên gọi chọn nhãn, lời khách làm bằng chứng.
  const dienDat = await goiK(TEN, [{ factKey: q1.factKey, giaTri: q1.options[0], chu: 'loại khổ hẹp anh ạ' }]);
  kiem('lời khách không trùng nhãn: vẫn dùng được vì có nguyên văn lời khách làm bằng chứng', dienDat.khoi.nhomDaLoai.length === bangKhoa.khoi.nhomDaLoai.length && dienDat.khoi.nhomDaLoai.length > 0);

  // Luật S7: người trả lời là mô hình của bên gọi thì dữ kiện phải có lời khách. Thiếu `chu` là "không rõ".
  const thieuChu = await goiK(TEN, [{ factKey: q1.factKey, giaTri: q1.options[0] }]);
  kiem('CA NGƯỢC: câu trả lời có khoá mà thiếu lời khách thì không loại nhóm nào, và câu đó không bị hỏi lại', thieuChu.khoi.nhomDaLoai.length === 0 && (!thieuChu.hoiNgay || thieuChu.than.nextAction.questions[0].khoa !== q1.khoa));
  const nhanLa = await goiK(TEN, [{ factKey: q1.factKey, giaTri: 'một nhãn không có trong lựa chọn', chu: 'tôi nghĩ là loại khác' }]);
  kiem('CA NGƯỢC: giá trị không phải một lựa chọn của câu thì ghi "không rõ", không loại nhóm nào', nhanLa.khoi.nhomDaLoai.length === 0);
  const khongRo = await goiK(TEN, [{ factKey: q1.factKey, giaTri: 'không rõ', chu: 'tôi chưa đo' }]);
  kiem('trả lời "không rõ" bằng khoá: không loại nhóm nào, câu đó không bị hỏi lại', khongRo.khoi.nhomDaLoai.length === 0 && (!khongRo.hoiNgay || khongRo.than.nextAction.questions[0].khoa !== q1.khoa));

  // Cổng gửi cả hai cách cho cùng một lượt: không tính hai lần.
  const caHai = await goiK(`${TEN} | Bổ sung: ${q1.options[0]}`, [{ factKey: q1.factKey, giaTri: q1.options[0], chu: q1.options[0] }]);
  kiem('gửi cả khoá lẫn chữ cho cùng một lượt: chỉ tính một lượt, câu kế tiếp không bị ghi "không rõ" oan', cot(caHai) === cot(bangKhoa) && caHai.khoi.soLuotDaDung === 1, cot(caHai));

  // Hai lượt: lượt một bằng khoá, lượt hai bằng chữ.
  if (bangKhoa.hoiNgay) {
    const q2 = bangKhoa.than.nextAction.questions[0];
    const lan2Chu = await goiK(`${TEN} | Bổ sung: ${q2.options[0]}`, [{ factKey: q1.factKey, giaTri: q1.options[0], chu: q1.options[0] }]);
    const lan2Khoa = await goiK(TEN, [{ factKey: q1.factKey, giaTri: q1.options[0], chu: q1.options[0] }, { factKey: q2.factKey, giaTri: q2.options[0], chu: q2.options[0] }]);
    kiem('hai lượt: khoá rồi chữ cho cùng kết quả với khoá rồi khoá', cot(lan2Chu) === cot(lan2Khoa) && lan2Khoa.khoi.soLuotDaDung === 2, `${cot(lan2Chu)} | ${cot(lan2Khoa)}`);
    const dao = await goiK(TEN, [{ factKey: q2.factKey, giaTri: q2.options[0], chu: q2.options[0] }, { factKey: q1.factKey, giaTri: q1.options[0], chu: q1.options[0] }]);
    kiem('thứ tự các mục trong mảng không đổi kết quả (khớp theo khoá, không theo vị trí)', cot(dao) === cot(lan2Khoa));
  }

  // Khoá lạ: không loại nhóm, nhưng lời khách vẫn tới động cơ và khoá được ghi lại.
  const la = await goiK(TEN, [{ factKey: 'khoa-khong-co', giaTri: 'Có', chu: 'hàng mạ kẽm nhúng nóng' }]);
  kiem('khoá không khớp câu nào: không loại nhóm, ghi lại khoá', la.khoi.nhomDaLoai.length === 0 && JSON.stringify(la.khoi.traLoiKhongKhop) === '["khoa-khong-co"]');
  const het = await goiK('Động cơ và sách', [{ factKey: 'khoa-khong-co', giaTri: 'Có', chu: 'hàng mạ kẽm nhúng nóng' }], ['8501', '4901']);
  kiem('khoá không khớp, tới lượt động cơ: lời khách có trong tên hàng gửi động cơ', het.hoiNgay === false && String(het.tenHangChoDongCo).includes('hàng mạ kẽm nhúng nóng'));

  // Dạng sai và giới hạn.
  kiem('trường sai dạng hoặc mục sai dạng: bỏ qua, không ném lỗi', N.docTraLoiCoKhoa(null).size === 0 && N.docTraLoiCoKhoa({ a: 1 }).size === 0 && N.docTraLoiCoKhoa([null, 1, 'x', { factKey: 1, giaTri: 'a' }, { factKey: 'a' }, { factKey: ' ', giaTri: 'b' }, { factKey: 'ok', giaTri: 'Có', chu: 5 }]).size === 1);
  kiem('quá 10 mục chỉ nhận 10 mục đầu; khoá và giá trị bị cắt ở trần', N.docTraLoiCoKhoa(Array.from({ length: 30 }, (_, i) => ({ factKey: `k${i}`, giaTri: 'Có' }))).size === 10 && [...N.docTraLoiCoKhoa([{ factKey: 'k'.repeat(500), giaTri: 'g'.repeat(5000) }]).entries()].every(([k, v]) => k.length === 120 && v.giaTri.length === 1200));
  const saiDang = await goiK(TEN, { factKey: q1.factKey, giaTri: q1.options[0] });
  kiem('traLoiGhepChuoi không phải mảng: đầu nối chạy như không có trường này', saiDang.hoiNgay === true && saiDang.than.nextAction.questions[0].khoa === q1.khoa);
  {
    const t0 = Date.now();
    N.docTraLoiCoKhoa([{ factKey: 'k', giaTri: 'có '.repeat(40000), chu: 'không rõ '.repeat(40000) }]);
    N.duKienTuTraLoiCoKhoa({ khoa: 'k', luaChon: [{ value: 'CO', labelVi: 'Có' }, { value: 'KHONG', labelVi: 'Không' }] }, { giaTri: 'có '.repeat(40000), chu: 'không rõ '.repeat(40000) });
    kiem('chữ 40.000 từ lặp trong câu trả lời có khoá: dưới 2 giây', Date.now() - t0 < 2000);
  }
}

// ── Đọc dữ kiện từ lời mở đầu / chữ khách đã có trước khi hỏi (#3072) ──
{
  const cauDay = { khoa: 'truc:CHIEU_DAY', nguon: 'SOI_TRUC', luaChon: [{ value: 'DUOI_3', labelVi: 'Dưới 3 mm' }, { value: 'TU_3', labelVi: 'Từ 3 mm trở lên' }] };
  const cauDkNgoai = { khoa: 'truc:DUONG_KINH_NGOAI', nguon: 'SOI_TRUC', luaChon: [{ value: 'KHONG_QUA_406,4', labelVi: 'Không quá 406,4 mm' }, { value: 'TREN_406,4', labelVi: 'Trên 406,4 mm' }] };
  const cauCachCan = { khoa: 'truc:CACH_CAN', nguon: 'SOI_TRUC', luaChon: [{ value: 'CAN_NONG', labelVi: 'Cán nóng' }, { value: 'CAN_NGUOI', labelVi: 'Cán nguội (ép nguội)' }] };

  // 1. Ca thật 14/12/2026: "thép cuộn cán phẳng không hợp kim, chưa phủ mạ, cán nóng, rộng 1200 mm".
  const CA_THAT = 'thép cuộn cán phẳng không hợp kim, chưa phủ mạ, cán nóng, rộng 1200 mm';
  const rThep = await goiMacDinh(CA_THAT, THEP);
  const daDocThep = (rThep.khoi.duKienTuMoDau || []).map((d) => d.khoa);
  kiem('ca thật (mặc định, 7210/7212/7208/7209): đọc truc:CHIEU_RONG và truc:CACH_CAN từ lời mở đầu, không hỏi lại chiều rộng hay cách cán',
    daDocThep.includes('truc:CHIEU_RONG')
    && (rThep.hoiNgay === false || rThep.than.nextAction.questions.every((q) => !['truc:CHIEU_RONG', 'truc:CACH_CAN'].includes(q.factKey)))
    && rThep.khoi.nhomDaLoai.some((b) => b.ma === '7212' && b.duKien.includes('truc:CHIEU_RONG'))
    && (rThep.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CHIEU_RONG' && d.giaTri === 'TU_600' && d.trich === 'rộng 1200 mm'),
    JSON.stringify(rThep.khoi));

  const rCanNong = await goiMacDinh(CA_THAT, ['7208', '7209', '7212']);
  kiem('ca thật (mặc định, 7208/7209/7212): đọc cả chiều rộng lẫn cách cán, không còn câu chiều rộng và không còn câu cách cán',
    (rCanNong.hoiNgay === false || rCanNong.than.nextAction.questions.every((q) => !['truc:CHIEU_RONG', 'truc:CACH_CAN'].includes(q.factKey)))
    && (rCanNong.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CHIEU_RONG' && d.giaTri === 'TU_600')
    && (rCanNong.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CACH_CAN' && d.giaTri === 'CAN_NONG' && d.trich === 'cán nóng'),
    JSON.stringify(rCanNong.khoi));

  const rPheu = await N.hoiTruocBangGhepChuoi({ attrs: { tenHang: CA_THAT }, kenhGoi: 'cong-oz', body: { tenHang: CA_THAT }, env: BAT });
  kiem('ca thật (phễu thật): sau sửa không còn hỏi câu chiều rộng và không còn hỏi câu cách cán',
    (rPheu.hoiNgay === false || rPheu.than.nextAction.questions.every((q) => !['truc:CHIEU_RONG', 'truc:CACH_CAN'].includes(q.factKey)))
    && (rPheu.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CHIEU_RONG' && d.giaTri === 'TU_600' && d.trich === 'rộng 1200 mm'),
    JSON.stringify(rPheu.khoi));

  // 2. Các dạng số theo trục chuẩn và nguồn chữ khách (chatLieu, congDung).
  const cauRongTruc = { ...cauRong, nguon: 'SOI_TRUC' };
  kiem('đọc "chiều rộng 1.200mm", "dày 2,5 mm", "đường kính ngoài 60 mm" đúng giá trị và nguyên văn trích',
    N.docDuKienMoDau(cauRongTruc, 'Thép cuộn chiều rộng 1.200mm')?.giaTri === 'TU_600'
    && N.docDuKienMoDau(cauRongTruc, 'Thép cuộn chiều rộng 1.200mm')?.trich === 'chiều rộng 1.200mm'
    && N.docDuKienMoDau(cauDay, 'Tấm inox dày 2,5 mm')?.giaTri === 'DUOI_3'
    && N.docDuKienMoDau(cauDay, 'Tấm inox dày 2,5 mm')?.trich === 'dày 2,5 mm'
    && N.docDuKienMoDau(cauDkNgoai, 'Ống thép đường kính ngoài 60 mm')?.giaTri === 'KHONG_QUA_406,4'
    && N.docDuKienMoDau(cauDkNgoai, 'Ống thép đường kính ngoài 60 mm')?.trich === 'đường kính ngoài 60 mm');
  kiem('đọc được nhãn "cán nóng" khi không có nhãn anh em',
    N.docDuKienMoDau(cauCachCan, 'Thép cuộn cán nóng')?.giaTri === 'CAN_NONG'
    && N.docDuKienMoDau(cauCachCan, 'Thép cuộn cán nóng')?.trich === 'cán nóng');
  const rCongDung = await N.hoiTruocBangGhepChuoi({
    attrs: { tenHang: 'Thép cuộn không hợp kim', chatLieu: 'thép, cán nóng', congDung: 'xây dựng, rộng 1200 mm' },
    kenhGoi: 'cong-oz',
    body: { tenHang: 'Thép cuộn không hợp kim', chatLieu: 'thép, cán nóng', congDung: 'xây dựng, rộng 1200 mm' },
    env: BAT,
    tuyChon: { lapCacTruongHop: async () => ({ thuTuDoc: ['7208', '7209', '7212'] }) },
  });
  kiem('đọc được thông số và nhãn từ chatLieu / congDung trước khi hỏi',
    (rCongDung.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CHIEU_RONG' && d.giaTri === 'TU_600')
    && (rCongDung.khoi.duKienTuMoDau || []).some((d) => d.khoa === 'truc:CACH_CAN' && d.giaTri === 'CAN_NONG'));

  // 3. Ca ngược bắt buộc: không đọc bừa, vẫn hỏi như cũ.
  const rHaiSo = await goiMacDinh('Thép cuộn rộng 500 mm và rộng 1200 mm', THEP);
  kiem('CA NGƯỢC: hai số cho cùng một trục thì không đọc, vẫn hỏi câu chiều rộng',
    N.docDuKienMoDau(cauRongTruc, 'Thép cuộn rộng 500 mm và rộng 1200 mm') === null
    && N.docDuKienMoDau(cauRongTruc, 'Thép cuộn rộng 500 mm và 1200 mm') === null
    && rHaiSo.hoiNgay === true && rHaiSo.than.nextAction.questions[0].factKey === 'truc:CHIEU_RONG');

  const rSoTran = await goiMacDinh('Thép cuộn cán phẳng không hợp kim 1200 mm', THEP);
  kiem('CA NGƯỢC: số không kèm từ chỉ trục thì không đọc, vẫn hỏi câu chiều rộng',
    N.docDuKienMoDau(cauRongTruc, 'Thép cuộn cán phẳng không hợp kim 1200 mm') === null
    && rSoTran.hoiNgay === true && rSoTran.than.nextAction.questions[0].factKey === 'truc:CHIEU_RONG');

  kiem('CA NGƯỢC: bộ kích thước nhân (0,33x68 mm), số mơ hồ (1.219 mm), toán tử gián tiếp (dưới/khoảng), câu không phải SOI_TRUC đều không đọc',
    N.docDuKienMoDau(cauRongTruc, 'Thép cuộn rộng 1200 mm, kích thước 0,33x68 mm') === null
    && N.docDuKienMoDau(cauRongTruc, 'Thép cuộn chiều rộng 1.219 mm') === null
    && N.docDuKienMoDau(cauRongTruc, 'Thép cuộn rộng dưới 600 mm') === null
    && N.docDuKienMoDau(cauRong, 'Thép cuộn rộng 1200 mm') === null
    && N.docDuKienMoDau({ khoa: 'truc:CHUA_CO_TRUC', nguon: 'SOI_TRUC', luaChon: cauRongTruc.luaChon }, 'chưa có trục 1200 mm') === null);

  const rCoKhong = await goi('Viên sữa có đường, không phụ gia', SUA);
  kiem('CA NGƯỢC: không đọc câu Có / Không từ chữ "có" / "không" trong lời mở đầu',
    N.docDuKienMoDau(cauCoKhong, 'Viên sữa có đường, không phụ gia') === null
    && rCoKhong.hoiNgay === true && rCoKhong.than.nextAction.questions[0].options.join() === 'Có,Không');

  kiem('CA NGƯỢC: hai nhãn cùng câu hoặc phủ định ("cán nóng hoặc cán nguội", "không phải cán nóng") thì không đọc',
    N.docDuKienMoDau(cauCachCan, 'Thép cuộn cán nóng hoặc cán nguội') === null
    && N.docDuKienMoDau(cauCachCan, 'Thép cuộn không phải cán nóng') === null);

  // 4. Quy tắc 6b: chữ khách 40.000 từ lặp dưới 2 giây.
  {
    const t0 = Date.now();
    for (const chu of ['rộng 1200 mm '.repeat(40000), 'cán nóng '.repeat(40000), 'chiều rộng '.repeat(40000), ' '.repeat(200000)]) {
      N.docDuKienMoDau(cauRongTruc, chu);
      N.docDuKienMoDau(cauCachCan, chu);
    }
    kiem('quy tắc 6b (#3072): docDuKienMoDau với 40.000 từ lặp dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
  }
}

// ── Bảng rẽ nhánh gửi ra ngoài chỉ có nhánh nói được điều kiện (máy thật 23/12/2026: túi nhựa trả năm dòng "chưa có câu hỏi phân biệt mã này…", có cả nhóm kính 70.07) ──
{
  const { mapClassifyPayloadGon } = require('../lib/tax-mapper.js');
  const r = await goiMacDinh('Túi màng nhựa đa lớp hút chân không', ['3919', '3920', '7007', '3923', '3926']);
  const gon = mapClassifyPayloadGon({ status: 'REVIEW', results: [{ hs: '39232119' }], ghepChuoi: r.khoi });
  kiem('nhánh chưa có câu phân biệt không ra ngoài; nhóm vẫn có ở nhomConLai, còn gợi ý hỏi chuyên gia', r.hoiNgay === false && r.khoi.loiRa === 'CO_DIEU_KIEN' && r.khoi.dapAnDieuKien.length === 0 && r.khoi.nhomConLai.includes('3923') && r.khoi.goiYTiepTheo && !JSON.stringify(gon).includes('chưa có câu hỏi phân biệt'), JSON.stringify(r.khoi).slice(0, 400));
}

// ── Câu hỏi đầu trên phễu thật, mẫu tên cố định: sửa hồ sơ chữ, phễu, cặp dễ nhầm hay từ điển đều đi qua cửa này (#3332, #3351: khách bị hỏi thừa ở những
// tên mà PR không nhắc tới). Kết quả đã ghi ở tests/fixtures/cau-hoi-dau-ghep-chuoi.json; cố ý đổi thì chạy lại tệp này với --ghi-lai-cau-hoi-dau.
{
  const TEP = new URL('../tests/fixtures/cau-hoi-dau-ghep-chuoi.json', import.meta.url);
  const mau = JSON.parse(fs.readFileSync(TEP, 'utf8')); const nay = {};
  for (const tenHang of Object.keys(mau.cauHoiDau)) {
    const r = await N.hoiTruocBangGhepChuoi({ attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang }, env: BAT });
    nay[tenHang] = r.khoi.loi ? `LỖI: ${r.khoi.loi}` : r.hoiNgay ? r.than.nextAction.questions[0].questionVi : null;
  }
  const doi = Object.keys(nay).filter((t) => nay[t] !== mau.cauHoiDau[t]);
  if (process.argv.includes('--ghi-lai-cau-hoi-dau')) {
    fs.writeFileSync(TEP, `${JSON.stringify({ ...mau, cauHoiDau: nay }, null, 1)}\n`);
    console.log(`Đã ghi lại ${doi.length} tên: ${doi.join(', ') || 'không đổi'}`); mau.cauHoiDau = nay; doi.length = 0;
  }
  const soHoi = Object.values(mau.cauHoiDau).filter(Boolean).length;
  kiem(`${Object.keys(nay).length} tên cố định: câu hỏi đầu trước động cơ đúng như đã ghi`, doi.length === 0, doi.map((t) => `${t}: ${mau.cauHoiDau[t] || 'không hỏi'} => ${nay[t] || 'không hỏi'}`).join(' | '));
  kiem('mẫu có cả tên bị hỏi lẫn tên đi thẳng vào động cơ, không tên nào ghi lỗi', soHoi >= 10 && Object.keys(nay).length - soHoi >= 30 && !Object.values(mau.cauHoiDau).some((q) => /^LỖI/.test(q || '')));
}

xong();
