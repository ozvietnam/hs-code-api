import './test-isolate-data.mjs';
// Test cho đầu nối bộ ghép chuỗi vào /api/classify (lib/tri-thuc/noi-ghep-chuoi.js, cờ HS_GHEP_CHUOI). Không LLM, không mạng.
// Thứ tự đọc được tiêm cố định (tuyChon.lapCacTruongHop); câu hỏi lấy từ cửa S8 thật.
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-noi-ghep-chuoi');
const N = require('../lib/tri-thuc/noi-ghep-chuoi.js');

const BAT = { HS_GHEP_CHUOI: 'on' };
const THEP = ['7210', '7212', '7208', '7209'];
const SUA = ['0403', '0402'];
const goi = (tenHang, thuTuDoc = THEP, them = {}) => N.hoiTruocBangGhepChuoi({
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
// ── Bốn lỗi lộ ra khi thử trên chatbot thật ngày 14/12/2026 ──
{
  // (1) Hỏi lặp: "máy khoan cầm tay" — một lần trả lời "có" là đủ, không bị hỏi ba lần cùng một ý.
  const KHOAN = ['8467', '8465', '8459', '8464', '8205'];
  const k1 = await goi('Máy khoan cầm tay', KHOAN);
  const cauK1 = k1.than.nextAction.questions[0].questionVi;
  const giong = (a, b) => { const A = new Set(a.toLowerCase().split(/\s+/)); const B = new Set(b.toLowerCase().split(/\s+/)); return [...A].filter((x) => B.has(x)).length / new Set([...A, ...B]).size; };
  let ten = 'Máy khoan cầm tay'; const daHoi = [cauK1]; let r = k1;
  for (let i = 0; i < 6 && r.hoiNgay; i += 1) { ten = `${ten} | Bổ sung: có`; r = await goi(ten, KHOAN); if (r.hoiNgay) daHoi.push(r.than.nextAction.questions[0].questionVi); }
  kiem('máy khoan cầm tay, khách luôn trả lời "có": không có hai câu nào gần như trùng chữ nhau trong cả cuộc hỏi', daHoi.every((a, i) => daHoi.slice(0, i).every((b) => giong(a, b) < 0.8)), JSON.stringify(daHoi).slice(0, 400));
  kiem('máy khoan cầm tay: MỘT câu ở chặng nhóm là đủ loại ba nhóm có cùng mô tả trong chú giải, rồi tới lượt động cơ; 84.67 còn sống',
    daHoi.length === 1 && r.hoiNgay === false && r.khoi.nhomConLai.join() === '8467,8205' && ['8465', '8459', '8464'].every((m) => r.khoi.nhomDaLoai.some((x) => x.ma === m)), `${daHoi.length} câu, còn ${r.khoi.nhomConLai.join()}`);

  // (2) Câu dài hơn chỗ kênh hiển thị được: không hỏi, có ghi lý do.
  const DEN = ['8539', '9405', '8541', '8509', '8513'];
  const d1 = await goi('Bóng đèn LED', DEN);
  const moiCau = [];
  let rd = d1; let tenD = 'Bóng đèn LED';
  for (let i = 0; i < 6 && rd.hoiNgay; i += 1) { moiCau.push(rd.than.nextAction.questions[0].questionVi); tenD = `${tenD} | Bổ sung: không rõ lắm`; rd = await goi(tenD, DEN); }
  kiem('không câu nào gửi khách dài quá trần của kênh', N.DAI_CAU_KENH === 160 && [...daHoi, ...moiCau].every((c) => c.length <= N.DAI_CAU_KENH));
  kiem('câu quá dài được ghi là bị bỏ kèm lý do, không biến mất im lặng', (d1.khoi.cauBoQua || []).some((x) => x.lyDo === 'QUA_DAI_CHO_KENH'), JSON.stringify(d1.khoi.cauBoQua || []).slice(0, 200));
  kiem('bóng đèn LED: không còn câu chọn giữa hai vế với lựa chọn Có / Không', moiCau.every((c) => !/\) hay nguồn sáng/.test(c)), JSON.stringify(moiCau).slice(0, 300));

  // (3) Động cơ không hỏi lại câu khách đã được hỏi.
  const than = { status: 'NEED_FACTS', nextAction: { type: 'ASK_USER', questions: [
    { questionVi: 'Hàng có phải là "Đèn LED dải" không? (phải → nhóm 94.05, không thuộc nhóm 85.39)' }, { questionVi: 'Hàng có phải là "Loại đầu đèn ren xoáy" không?' }] } };
  const loc = N.boCauDaHoi(than, ['Hàng có phải là "Đèn LED dải" không?']);
  kiem('câu của động cơ trùng câu đã hỏi ở chặng ghép chuỗi bị bỏ; câu khác giữ nguyên; không sửa đầu vào', loc.nextAction.questions.length === 1 && loc.nextAction.questions[0].questionVi.includes('ren xoáy') && than.nextAction.questions.length === 2 && loc.status === 'NEED_FACTS');
  kiem('CA NGƯỢC: nếu bỏ xong không còn câu nào thì giữ nguyên như động cơ trả', N.boCauDaHoi({ nextAction: { questions: [{ questionVi: 'Hàng có phải là "Đèn LED dải" không? (…)' }] } }, ['Hàng có phải là "Đèn LED dải" không?']).nextAction.questions.length === 1);
  kiem('CA NGƯỢC: không có câu đã hỏi, thân không có câu hỏi, hoặc chữ đã hỏi quá ngắn thì không đổi gì', N.boCauDaHoi(than, []) === than && N.boCauDaHoi(than, null) === than && N.boCauDaHoi({ results: [] }, ['Hàng có phải là "Đèn LED dải" không?']).results.length === 0 && N.boCauDaHoi(than, ['Hàng']) === than && N.boCauDaHoi(null, ['abc']) === null);
  const xong2 = await goi('Thép không hợp kim cán phẳng | Bổ sung: a b | Bổ sung: c d | Bổ sung: e f | Bổ sung: g h | Bổ sung: i k');
  kiem('khi tới lượt động cơ: đầu nối trao chữ đầy đủ của các câu đã hỏi để lọc câu trùng', xong2.hoiNgay === false && Array.isArray(xong2.cauDaHoi) && xong2.cauDaHoi.length >= 1 && xong2.cauDaHoi.every((c) => c.length > 12 && c.endsWith('?')), JSON.stringify(xong2.cauDaHoi || null).slice(0, 200));

  // (4) Câu trả lời trần không vào chữ tìm nhóm; chữ bổ sung có nội dung riêng thì vào.
  const thay = [];
  const pheu = { lapCacTruongHop: async (chu) => { thay.push(String(chu)); return { thuTuDoc: THEP }; } };
  const tran = await goi('Thép không hợp kim cán phẳng | Bổ sung: khoảng 500 mm', THEP, { tuyChon: pheu });
  kiem('câu trả lời trần ("khoảng 500 mm") được đọc thành dữ kiện và không lọt vào chữ phễu đọc', thay.length >= 2 && thay.every((c) => !/500/.test(c)) && tran.khoi.nhomDaLoai.length > 0, JSON.stringify(thay).slice(0, 200));
  thay.length = 0;
  const pheuSua = { lapCacTruongHop: async (chu) => { thay.push(String(chu)); return { thuTuDoc: SUA }; } };
  const coA = await goi('Viên sữa | Bổ sung: có ạ', SUA, { tuyChon: pheuSua });
  kiem('trả lời "có ạ" cũng không lọt vào chữ phễu đọc, dữ kiện vẫn đứng được', thay.length >= 2 && thay.every((c) => !/có ạ/.test(c)) && coA.khoi.nhomDaLoai.length === 1, JSON.stringify(thay).slice(0, 200));
  thay.length = 0;
  const dai = await goi('Thép không hợp kim cán phẳng | Bổ sung: 500 mm, loại cuộn dày 2 ly dùng làm mái tôn lợp nhà xưởng', THEP, { tuyChon: pheu });
  kiem('CA NGƯỢC: chữ bổ sung có nội dung riêng vẫn vào chữ phễu đọc', thay.some((c) => /mái tôn/.test(c)), JSON.stringify(dai.khoi.nhomDaLoai.map((x) => x.ma)));
  thay.length = 0;
  await goi('Thép không hợp kim cán phẳng | Bổ sung: hàng này của Hòa Phát', THEP, { tuyChon: pheu });
  kiem('CA NGƯỢC: chữ bổ sung không đọc ra câu trả lời vẫn vào chữ phễu đọc', thay.some((c) => /Hòa Phát/.test(c)));
}

xong();
