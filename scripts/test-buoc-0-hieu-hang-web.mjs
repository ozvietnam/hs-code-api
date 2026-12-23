import './test-isolate-data.mjs';
// Bước 0 hiểu hàng bằng tra web thật (HS_BUOC_0_TRA_WEB=on): hai nguồn tìm, bỏ kết quả lạc đề, bằng chứng tới cả hai vòng của
// động cơ, tìm lại góc khác khi tên khách gõ không ra gì. Không mạng, không AI thật.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const W = require('../lib/dinh-danh-tim-web.js');
const mm = require('../lib/tim-web-minimax.js');
const nha = require('../lib/tim-web.js');
const { withPrivateData } = require('../lib/llm-privacy.js');
const tier = require('../lib/llm-tier.js');

let dat = 0;
const ca = async (ten, f) => { await f(); dat += 1; console.log('ĐẠT', ten); };
const goiMm = []; const goiNha = [];
let traMm = () => []; let traNha = () => [];
mm.timWebMiniMax = async (c) => { goiMm.push(c); return traMm(c); };
nha.timWeb = async (c) => { goiNha.push(c); return traNha(c); };
const kq = (tieuDe, doanTrich, url = `https://hang-${Math.abs(tieuDe.length * 7 + doanTrich.length)}.example.com/a`) => ({ tieuDe, doanTrich, url });
const dat0 = () => { goiMm.length = 0; goiNha.length = 0; };

await ca('cờ tắt hoặc chạy ngầm: không tìm gì cho động cơ phân loại', async () => {
  for (const v of [undefined, 'off', 'shadow']) {
    if (v === undefined) delete process.env.HS_BUOC_0_TRA_WEB; else process.env.HS_BUOC_0_TRA_WEB = v;
    assert.equal(await W.hieuHangTuWeb({ tenHang: 'Octenisan Wash Mitts' }), null);
  }
  assert.equal(goiMm.length + goiNha.length, 0);
});

await ca('cờ tắt: định danh vẫn chỉ hỏi máy tìm nội bộ, giữ nguyên kết quả', async () => {
  process.env.HS_BUOC_0_TRA_WEB = 'off'; dat0();
  traNha = () => [kq('Trang phim mới hay', 'Xem phim trực tuyến miễn phí')];
  const r = await W.timBangChungWeb({ tenHang: 'Polystyrene lumps' });
  assert.equal(r.ketQua.length, 1);
  assert.deepEqual([goiMm.length, goiNha.length], [0, 1]);
});

process.env.HS_BUOC_0_TRA_WEB = 'on';
await ca('cờ bật: hỏi cả hai nguồn, MiniMax đứng trước, bỏ kết quả lạc đề', async () => {
  dat0();
  traMm = () => [kq('octenisan wash mitts', 'Ready-to-use mitts with octenidine for skin cleansing', 'https://www.schuelke.com/a')];
  traNha = () => [kq('Sự kiện nóng hôm nay', 'Tổng hợp các sự kiện đáng quan tâm nhất'), kq('Wash mitts octenisan 8 pcs', 'Body wash mitts for patients', 'https://shop.example.org/b')];
  const r = await W.hieuHangTuWeb({ tenHang: 'Octenisan Wash Mitts' });
  assert.deepEqual([goiMm.length, goiNha.length], [1, 1]);
  assert.deepEqual(r.ketQua.map((k) => k.url), ['https://www.schuelke.com/a', 'https://shop.example.org/b']);
});

await ca('mọi kết quả đều lạc đề thì coi như web không có gì', async () => {
  traMm = () => null; traNha = () => [kq('789bet nhà cái uy tín', 'Cá cược thể thao casino tài xỉu')];
  assert.equal(await W.hieuHangTuWeb({ tenHang: 'Polystyrene lumps' }), null);
});

await ca('trang tiền lệ Hải quan bị bỏ, số mã HS bị xoá khỏi đoạn trích (ADR-0004)', async () => {
  traNha = () => [];
  traMm = () => [
    kq('Thông báo 2762/TB-TCHQ kết quả phân loại Octenisan Wash Mitts', 'mã số 3808.94.90 Octenisan Wash Mitts', 'https://thuvienphapluat.vn/x'),
    kq('Octenisan Wash Mitts', 'Wash mitts, HS code: 3401.19, impregnated with octenidine', 'https://www.schuelke.com/a'),
  ];
  const r = await W.hieuHangTuWeb({ tenHang: 'Octenisan Wash Mitts' });
  assert.equal(r.ketQua.length, 1);
  assert.ok(!/3401|3808/.test(JSON.stringify(r)), JSON.stringify(r));
  assert.ok(/octenidine/.test(r.ketQua[0].doanTrich));
});

await ca('lượt mang tờ khai của khách: không đưa gì lên web', async () => {
  dat0();
  assert.equal(await withPrivateData(() => W.hieuHangTuWeb({ tenHang: 'Octenisan Wash Mitts' })), null);
  assert.equal(goiMm.length + goiNha.length, 0);
});

await ca('tên tiếng Trung đi trước, tên tiếng Việt là câu tìm thứ hai', async () => {
  dat0(); traMm = () => [];
  await W.hieuHangTuWeb({ nameZh: '不锈钢电热水壶', tenHang: 'Ấm đun nước siêu tốc inox' });
  assert.deepEqual(goiMm, ['不锈钢电热水壶', 'Ấm đun nước siêu tốc inox']);
});

await ca('phép nhận đúng món: chữ dính nhau, chữ Hán, chữ thường gặp', () => {
  const co = (c, t) => W.noiVeMon(c, { tieuDe: t, doanTrich: '' });
  assert.ok(co('DIMETHYL ACETAMIDE', 'N,N-Dimethylacetamide'));
  assert.ok(co('电水壶不锈钢', '304不锈钢电热水壶 1.7L'));
  assert.ok(co('Bình tích áp', 'Binh tich ap la gi'));
  assert.ok(!co('MKH 3311', 'The Rules 2026 TV series'));
  assert.ok(!co('Hàng loại mới', 'Hàng loại mới về'), 'câu chỉ có chữ đệm không nhận dạng được món nào');
});

await ca('làm sạch tên trước khi tìm: bỏ số chứng từ, không nuốt chữ của tên hàng', () => {
  const giu = ['Polystyrene lumps', 'Vải polyester dệt thoi', 'Colostrum Powder 7015i', 'Frozen pork softbone', 'Invar plate 36', 'Magia 200 keo dán'];
  for (const t of giu) assert.equal(W.locTenHang(t), t);
  const bo = { 'Vải polyester PO 88123': 'Vải polyester', 'P/O: A12-99 bu lông': 'bu lông', 'Bép hàn invoice INV-2024/001': 'Bép hàn', 'Găng tay hoá đơn số HD123, SL: 200 cái': 'Găng tay', 'Tờ khai 10654 dây điện': 'dây điện', 'hợp đồng số 12/2026 máy cắt': 'máy cắt', 'Máy khoan giá: 1.200.000 đ': 'Máy khoan' };
  for (const [t, mong] of Object.entries(bo)) assert.equal(W.locTenHang(t), mong);
});

await ca('chịu tải: 40.000 từ dưới 2 giây', () => {
  for (const dai of ['bép hàn '.repeat(20000), '水壶'.repeat(40000), 'a-1 '.repeat(40000)]) {
    const t = Date.now(); W.noiVeMon(dai, { tieuDe: dai, doanTrich: dai }); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
  }
});

// ── Động cơ phân loại với AI giả: bằng chứng phải tới cả hai vòng ──
Object.assign(process.env, { HS_CLASSIFY_ENGINE: 'loop', HS_SO_TAY: 'full', HS_TIM_TRUOC: 'on', HS_TIM_TRUOC_NAP: '0', HS_ACCESS_LOG: '0' });
let goiAi = [];
tier.callLLMJson = async (sys, user) => {
  goiAi.push({ sys, user });
  return {
    provider: 'stub', model: 'stub',
    json: goiAi.length === 1
      ? { product: { nameVi: 'găng tẩm dung dịch lau người', nameEn: 'antiseptic wash mitts', nameZh: '', purpose: 'lau người', mechanism: 'không áp dụng', material: '', form: 'hoàn chỉnh', evidence: {} }, hypotheses: [{ chapter: '38', heading4: '3808', subheading6: '380894', why: 'diệt khuẩn', confidence: 60 }], verify: { searchVi: [], notesChapters: [], codes8: ['38089490'], micQuery: null, unknowns: [] } }
      : { decision: 'DE_XUAT', hs: '38089490', confidence: 60, reason: 'theo web', gir: 'GIR 1', basis: [], conditions: [], alternatives: [], questions: [] },
  };
};
const { classifyLoop } = require('../lib/engine-loop.js');
const coWeb = (g) => g.user.includes(W.RAO_MO) && g.sys.includes('BẰNG CHỨNG TRA WEB');

await ca('động cơ, cờ bật: cả hai vòng AI đều nhận bằng chứng và lời dặn', async () => {
  goiAi = []; traMm = () => [kq('octenisan wash mitts', 'mitts with octenidine antiseptic', 'https://www.schuelke.com/a')];
  const r = await classifyLoop({ tenHang: 'Octenisan Wash Mitts' }, { mic: false });
  assert.ok(goiAi.length >= 2, `số lượt ${goiAi.length}`);
  assert.ok(goiAi.every(coWeb));
  assert.deepEqual(r.engine.traWeb.nguon, ['https://www.schuelke.com/a']);
});

await ca('động cơ: tên khách gõ không ra gì thì tìm lại bằng tên tiếng Anh vòng 1 đọc ra, vòng 2 nhận được', async () => {
  goiAi = []; dat0(); traMm = (c) => (/antiseptic/.test(c) ? [kq('Antiseptic wash mitts', 'antiseptic mitts for bed bath', 'https://www.example.com/a')] : []);
  await classifyLoop({ tenHang: 'OWM-911861' }, { mic: false });
  assert.deepEqual(goiMm.slice(0, 2), ['OWM-911861', 'antiseptic wash mitts']);
  assert.ok(!coWeb(goiAi[0]) && coWeb(goiAi[1]));
});

await ca('động cơ, cờ tắt: lời gọi AI không có gì của web', async () => {
  process.env.HS_BUOC_0_TRA_WEB = 'off'; goiAi = []; dat0();
  const r = await classifyLoop({ tenHang: 'Octenisan Wash Mitts' }, { mic: false });
  assert.ok(goiAi.every((g) => !g.user.includes(W.RAO_MO) && !g.sys.includes('BẰNG CHỨNG TRA WEB')));
  assert.equal(r.engine.traWeb, undefined);
  assert.equal(goiMm.length, 0);
});

console.log(`${dat} passed, 0 failed`);
