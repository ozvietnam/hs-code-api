// #2517 + #2695: dữ kiện khách gửi qua Cổng OZ bị rơi; cờ BYT lạ ở 94054290. Tất định, LLM giả, không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'test-2517-token';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
delete process.env.HS_CLASSIFY_ENGINE; // động cơ cũ một lượt — đủ để soi prompt và attrs
delete process.env.HS_THONG_SO_VAO_HO_SO;
delete process.env.HS_NHAN_THIET_BI_Y_TE;

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };
const thu = (f) => { try { return f(); } catch (e) { return { loi: String(e.message).slice(0, 120) }; } };

const prompts = [];
const llmTier = require('../lib/llm-tier');
llmTier.callLLMJson = async (system, user) => {
  prompts.push(user);
  if (system.includes('DỮ KIỆN HÀNG HÓA')) return { json: { tenHangVi: 'động cơ điện xoay chiều ba pha', banChat: 'động cơ điện' }, provider: 'stub', model: 'stub' };
  if (system.includes('mã HS 4 số')) return { json: { headings: ['8501'] }, provider: 'stub', model: 'stub' };
  return { json: { results: [{ hs: '85015229', confidence: 80, reason: 'stub', gir: null }], missing: [] }, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const handler = require('../api/classify.js');
async function goi(body) {
  const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-token' }, body }, res);
  return res._j || {};
}

// ── Ca 1 (#2517): thongSo đối tượng (Cổng: thongSo → attributes) ─────────────────────────────────────────────
const TEN = 'Động cơ điện 3 pha không đồng bộ rotor lồng sóc';
const ATTR = { congSuat: '15 kW', dienAp: '380V', tanSo: '50Hz' };
const r0 = await goi({ tenHang: TEN, attributes: ATTR });
check('ca 1 (L1): cờ TẮT ⇒ KHÔNG có attrs.thongSoKhach (cổng tất định, lọc câu hỏi, grounding như main)', r0.attrs && !('thongSoKhach' in r0.attrs), r0.attrs);
check('ca 1 (L1): cờ TẮT ⇒ prompt LLM KHÔNG đổi (không có "15 kW")', prompts.length > 0 && !prompts.some((p) => p.includes('15 kW')), prompts.map((p) => p.slice(0, 80)));
prompts.length = 0;
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
const r1 = await goi({ tenHang: TEN, attributes: ATTR });
check('ca 1: cờ BẬT ⇒ attrs.thongSoKhach dựng từ thongSo đối tượng', /Công suất: 15 kW/.test(r1.attrs?.thongSoKhach || '') && /Điện áp: 380V/.test(r1.attrs?.thongSoKhach || ''), r1.attrs);
check('ca 1 (L1): cờ BẬT ⇒ prompt LLM có thông số khách', prompts.some((p) => p.includes('Công suất: 15 kW')), prompts.map((p) => p.slice(0, 80)));
delete process.env.HS_THONG_SO_VAO_HO_SO;

const { round1Input } = require('../lib/engine-loop.js');
const raw1 = { tenHang: TEN, thongSoKhach: 'Công suất: 15 kW; Điện áp: 380V; Tần số: 50Hz' };
check('ca 1: round1Input không tự đọc thongSoKhach (vào prompt chỉ qua specs khi cờ bật)', !round1Input(raw1).includes('15 kW'));

// Cổng chốt dòng đọc chữ mô tả hàng (productText của động cơ = tenHang + specs + thongSoKhach…)
const { chotDong8 } = require('../lib/so-tay-gates.js');
const textMain = [TEN].join('\n'); // main: thông số đối tượng không vào productText
const textMoi = [TEN, raw1.thongSoKhach].join('\n');
const cdMain = chotDong8({ hs: '85015229', productText: textMain });
const cdMoi = chotDong8({ hs: '85015229', productText: textMoi });
check('ca 1 (đối chứng): thiếu thongSoKhach ⇒ cổng đòi lại "congSuat" (lỗi hỏi lại khách)', (cdMain.missingFacts || []).some((m) => m.fact === 'congSuat'), cdMain);
check('ca 1: có thongSoKhach ⇒ cổng KHÔNG hỏi lại công suất', !(cdMoi.missingFacts || []).some((m) => m.fact === 'congSuat'), cdMoi);

const { thongSoKhach, cumKyThuatBiRoi } = thu(() => require('../lib/thong-so-khach.js'));
check('thongSoKhach: khoá tiếng Việt {"Công suất":"2.2W"}', thongSoKhach && thongSoKhach({ attributes: { 'Công suất': '2.2W' } }) === 'Công suất: 2.2W');
check('thongSoKhach: không có thông số ⇒ null (không đổi hành vi)', thongSoKhach && thongSoKhach({ tenHang: 'x', chatLieu: 'thép' }) === null);
check('thongSoKhach: bỏ trường chuẩn (tenHang, specs, facts…) khỏi chuỗi', thongSoKhach && !/tenHang|specs/.test(thongSoKhach({ attributes: { tenHang: 'x', specs: 'y', congSuat: '1 kW' } }) || ''));
check('thongSoKhach: {giaTri, donVi} → "15 kW"', thongSoKhach && thongSoKhach({ thongSo: { congSuat: { giaTri: 15, donVi: 'kW' } } }) === 'Công suất: 15 kW');
// ERP gói câu trả lời khách vào thongSo.evidence (→ attributes.evidence) từ 29/10 — phải tới động cơ.
const EVI = 'Hàng là đoạn cắt vòng đàn hồi, không phải sợi liên tục; đường kính mặt cắt 1,2 mm; dùng cột sản phẩm.';
const rEvi0 = await goi({ tenHang: 'Dây thun TPU – T4024', attributes: { evidence: EVI } });
check('evidence (L1): cờ TẮT ⇒ không có attrs.thongSoKhach (như main)', rEvi0.attrs && !('thongSoKhach' in rEvi0.attrs), rEvi0.attrs);
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
const rEvi = await goi({ tenHang: 'Dây thun TPU – T4024', attributes: { evidence: EVI } });
delete process.env.HS_THONG_SO_VAO_HO_SO;
check('evidence: cờ BẬT ⇒ attrs.thongSoKhach có "Khách trả lời: …"', (rEvi.attrs?.thongSoKhach || '').includes(`Khách trả lời: ${EVI}`), rEvi.attrs?.thongSoKhach);
check('evidence dài (> 400 ký tự) vẫn giữ (cắt ở 1200)', (thongSoKhach && thongSoKhach({ attributes: { evidence: 'x'.repeat(900) } }) || '').length > 900);
const rNone = await goi({ tenHang: 'Bóng đèn LED 9W đui E27' });
check('ca ngược: không gửi thông số ⇒ không có attrs.thongSoKhach', rNone.attrs && !('thongSoKhach' in rNone.attrs), rNone.attrs);

// ── Ca 2 (#2695): tên chuẩn vòng 1 bỏ "2.2w" ──────────────────────────────────────────────────────────────────
check('ca 2: cụm "2.2w" bị rơi khỏi tên chuẩn được nhận ra', cumKyThuatBiRoi && JSON.stringify(cumKyThuatBiRoi('phân loại hs code động cơ điện 1 chiều 24 v, 2.2w', 'Động cơ điện một chiều 24V')) === JSON.stringify(['2.2w']));
check('ca 2 ngược: "24 v" còn trong tên chuẩn (24V) ⇒ không nối thừa', cumKyThuatBiRoi && !cumKyThuatBiRoi('động cơ 24 v', 'Động cơ 24V').length);

// ── Ca 3 (#2517): cờ BYT 19/2024/TT-BYT ở 94054290 ────────────────────────────────────────────────────────────
const { mapTaxLookup } = require('../lib/tax-mapper.js');
const dongLH = (hs, o = {}) => (mapTaxLookup(hs, o).policyLines || []).filter((l) => /lưu hành/.test(l.text));
process.env.HS_NHAN_THIET_BI_Y_TE = 'off';
const den0 = dongLH('94054290', { productNameVi: 'Bóng đèn LED 9W đui E27' });
check('ca 3 (L1 quay lui): cờ HS_NHAN_THIET_BI_Y_TE=off ⇒ bóng LED 94054290 giữ BLOCKING', den0.some((l) => l.level === 'BLOCKING') && !den0.some((l) => /nếu hàng là thiết bị y tế/.test(l.text)), den0);
delete process.env.HS_NHAN_THIET_BI_Y_TE;
const den = dongLH('94054290', { productNameVi: 'Bóng đèn LED 9W đui E27' });
check('ca 3: bóng LED 94054290 — 19/2024/TT-BYT KHÔNG còn BLOCKING', den.length && den.every((l) => l.level !== 'BLOCKING'), den);
check('ca 3: dòng nói rõ "nếu hàng là thiết bị y tế" + mô tả bảng', den.some((l) => /nếu hàng là thiết bị y tế/.test(l.text) && /y học/.test(l.text)), den.map((l) => l.text));
check('ca 3: bóng LED 94054290 — requiresLicense không bật vì 19/2024', mapTaxLookup('94054290', { productNameVi: 'Bóng đèn LED 9W đui E27' }).warnings?.requiresLicense !== true);
check('ca 3 ngược: "Đèn mổ phẫu thuật" 94054290 vẫn BLOCKING', dongLH('94054290', { productNameVi: 'Đèn mổ phẫu thuật LED' }).some((l) => l.level === 'BLOCKING'));
check('ca 3 ngược: băng y tế 30059010 (dòng biểu đã là hàng y tế) vẫn BLOCKING', dongLH('30059010').some((l) => l.level === 'BLOCKING'));
check('ca 3 ngược: khẩu trang y tế 63079090 vẫn BLOCKING', dongLH('63079090', { productNameVi: 'Khẩu trang y tế 3 lớp' }).some((l) => l.level === 'BLOCKING'));
// Soát A3 #2709: dòng tên riêng là hàng y tế đích danh ⇒ không bao giờ hạ, kể cả tên hàng trung tính
const TRUNG_TINH = { productNameVi: 'Sản phẩm thương mại thông thường' };
for (const [hs, ten] of [['94051110', 'Đèn cho phòng mổ'], ['30064010', 'Xi măng hàn răng'], ['37011000', 'Phim X quang'], ['30065000', 'Bộ sơ cứu'], ['61151010', 'Vớ giãn tĩnh mạch'], ['87139000', 'Xe người tàn tật (Loại khác dưới 87.13)']]) {
  check(`ca 3 ngược (A3): ${hs} ${ten} vẫn BLOCKING khi cờ bật`, dongLH(hs, TRUNG_TINH).some((l) => l.level === 'BLOCKING'), dongLH(hs, TRUNG_TINH));
}
check('ca 3 (A3): dòng chung "Loại khác" 94054290 vẫn hạ NOTICE với tên trung tính', dongLH('94054290', TRUNG_TINH).every((l) => l.level !== 'BLOCKING'));
delete process.env.HS_NHAN_THIET_BI_Y_TE;

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
