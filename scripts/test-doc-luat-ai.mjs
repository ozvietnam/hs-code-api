import './test-isolate-data.mjs';
// scripts/test-doc-luat-ai.mjs — AI cho ba vai của bộ đi luật và script đo (#3228). Không gọi AI thật, không ra mạng: ca A1 tới A5 thay callLLMJson, ca A6 và B chạy callLLMJson thật
// với fetch giả. Khoá có sẵn trong môi trường bị xoá trước khi nạp mô-đun.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

for (const k of Object.keys(process.env)) if (/_API_KEY$|_KEYS$|^LOOP_|^LLM_|^HS_LLM|^HS_KHACH_MO|^HS_BENCH|^PREMIUM_PROVIDER$/.test(k)) delete process.env[k];
const HONG = async () => ({ status: 500 }); let xuLy = HONG; const raMang = []; // mỗi lời gọi mạng: { host, vai, luc, xong }
globalThis.fetch = async (url, o) => {
  const u = new URL(String(url)); const b = JSON.parse(o.body); const g = /^generative/.test(u.host); const user = g ? b.contents[0].parts[0].text : b.messages[1].content;
  const m = { host: u.host, vai: user.includes('CÁC MỤC CẦN SOÁT:') ? 'soat' : /^LUA CHON /m.test(user) ? 'doc' : 'phieu', user, luc: Date.now(), xong: false }; raMang.push(m);
  const huy = new Promise((_, nem) => { o.signal?.addEventListener('abort', () => nem(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
  const { status = 200, chu, token: [vao, ra] = [10000, 500] } = await Promise.race([xuLy(m, raMang.length), huy]); m.xong = true; if (status !== 200) return new Response('{"error":"giả"}', { status }); const text = chu ?? JSON.stringify(traLoi(m.vai, user));
  return new Response(JSON.stringify(g ? { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: vao, candidatesTokenCount: ra, thoughtsTokenCount: 0 } } : { choices: [{ message: { content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: vao, completion_tokens: ra } }));
};
const require = createRequire(import.meta.url);
const llmTier = require('../lib/llm-tier.js'); const { withPrivateData } = require('../lib/llm-privacy.js'); const { dungPhieu } = require('../lib/tri-thuc/di-luat.js'); 
const { diLuatAi } = require('../lib/tri-thuc/doc-luat-ai.js'); const { doDiLuat } = await import('./do-di-luat-ai.mjs'); const goiThat = llmTier.callLLMJson;

let xanh = 0; let sai = 0; console.warn = () => {};
const ca = async (ten, fn) => { try { await fn(); xanh += 1; console.log(`PASS ${ten}`); } catch (e) { sai += 1; console.log(`FAIL ${ten} — ${e.message}`); } finally { llmTier.callLLMJson = goiThat; xuLy = HONG; } };
const can = (dk, msg) => { if (!dk) throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)); };
const MON = { moTaKhach: 'Áo phông nam dệt kim từ bông', nhomUngVien: ['6109'] }; const MA = '61091010';
const NHAP = { dong: [{ loai: 'ten.loaiHang', chung: ['K1'] }], chuaBiet: [], dungMon: [], lech: [] };
const DOC = 'gemini-3.5-flash-lite'; const SOAT = 'MiniMax-M2.7';
const vaiCua = (opts) => opts.step.split('_').at(-1); // phieu, doc, soat
/** Người trả lời giả: lập phiếu một dòng, đi thẳng tới MA, người soát nhận hết. */
const traLoi = (vai, user) => {
  if (vai === 'phieu') return NHAP;
  if (vai === 'soat') return { xet: [...user.split('CÁC MỤC CẦN SOÁT:')[1].matchAll(/^\{"id":"([^"]+)"/gm)].map((m) => ({ id: m[1], quyet: 'DUNG' })) };
  const ds = JSON.parse(/^LUA CHON .*?: (\[.*\])$/m.exec(user)[1]); const giu = ds.find((id) => `bieu:${MA}`.startsWith(id));
  return { xet: ds.map((id) => (id === giu ? { id, quyet: 'GIU', luat: [id], phieu: ['d1'] } : { id, quyet: 'GACH', luat: [id, giu], phieu: ['d1'] })), dung: null };
};
/** Thay callLLMJson; sua(vai, lần thứ mấy của vai ấy, user) trả câu khác, hay undefined để theo kịch bản. moHinh: tên mô hình của từng vai, hay hàm của số lần. */
const giaAi = ({ sua = () => undefined, moHinh = {} } = {}) => {
  const goi = []; llmTier.callLLMJson = async (system, user, opts) => {
    const vai = vaiCua(opts); goi.push({ vai, user, opts }); const lan = goi.filter((g) => g.vai === vai).length; const m = moHinh[vai] ?? (vai === 'soat' ? SOAT : DOC);
    const khac = await sua(vai, lan, user); return { json: khac === undefined ? traLoi(vai, user) : khac, model: `models/${typeof m === 'function' ? m(lan) : m}` };
  }; return goi;
};
/** Đặt lại môi trường của chuỗi AI; xoá ngắt mạch, khoá nghỉ và sổ lời gọi mạng. */
const dat = (env) => { for (const k of Object.keys(process.env)) if (/_API_KEY$|_KEYS$|^LOOP_|^LLM_|^HERMES_|^HS_KHACH_MO|^PREMIUM_PROVIDER$/.test(k)) delete process.env[k]; Object.assign(process.env, env); };
const sach = () => { raMang.length = 0; llmTier._internal.ngatMach.clear(); llmTier._internal.windowReset(); llmTier._internal.cooldown.clear(); };
const dem = (goi) => goi.map((g) => g.vai).join();

await ca('A1 đi trọn một món: AI lập phiếu, đọc, một hãng khác soát, ra mã; mỗi lượt ghi vai, mô hình, số giây', async () => {
  const goi = giaAi(); const kq = await diLuatAi(MON);
  can(kq.ketQua === 'MA' && kq.ma === MA && kq.phamVi.tu === 'UNG_VIEN', `${kq.ketQua} ${kq.ma} ${kq.lyDoDung}`);
  can(goi[0].vai === 'phieu' && goi.at(-1).vai === 'soat' && kq.ai.luot.length === goi.length && kq.ai.luot.length === kq.soLuotDoc + 1, dem(goi));
  can(kq.ai.luot.every((l) => !l.loi && l.moHinh === (l.vai === 'SOAT' ? SOAT : DOC) && l.ms >= 0 && l.kyTu > 1000) && kq.ai.khongSoat === null, kq.ai.luot);
  can(goi.every((g) => g.opts.hanChotMs > Date.now() && g.opts.timeoutMs > 0 && !('containsCustomerData' in g.opts)), 'hạn chót xuống tới từng lời gọi; không đặt cờ đè lên lớp bọc riêng tư');
});
await ca('A2 phiếu sai khuôn thì làm lại đúng một lần, kèm chỗ sai; sai nữa thì dừng, không đi luật', async () => {
  const hong = { dong: [{ loai: 'loại lạ', chung: ['K9'] }] };
  let goi = giaAi({ sua: (vai, n) => (vai === 'phieu' && n === 1 ? hong : undefined) }); let kq = await diLuatAi(MON);
  can(kq.ma === MA && dem(goi).startsWith('phieu,phieu,doc') && /BỊ TRẢ LẠI.*loại lạ/s.test(goi[1].user) && kq.vet[0].buoc === 'BUOC_0', dem(goi));
  goi = giaAi({ sua: (vai) => (vai === 'phieu' ? hong : undefined) }); kq = await diLuatAi(MON); can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'PHIEU_SAI_KHUON' && dem(goi) === 'phieu,phieu', `${kq.lyDoDung} ${dem(goi)}`);
});
await ca('A3 người soát không khác hãng với mọi lượt đọc và lượt lập phiếu thì coi như không có người soát, và nói ra', async () => {
  const soatLai = (vai, n, user) => { if (vai !== 'soat' || n > 1) return undefined; const r = traLoi(vai, user); Object.assign(r.xet.find((x) => x.id === 'DANH_SACH'), { quyet: 'THIEU_UNG_VIEN', ds: ['bieu:6110'] }); return r; };
  for (const [ten, moHinh, soLuotSoat = 1, sua] of [['cùng mô hình', { soat: DOC }], ['cùng hãng, khác mô hình', { phieu: 'MiniMax-M3', doc: 'MiniMax-M3' }], ['chỉ lượt lập phiếu cùng hãng', { phieu: `${SOAT}-highspeed` }],
    ['nhà trung gian viết tên khác', { doc: SOAT, soat: 'minimax/minimax-m2.7' }], ['Gemma và Gemini là một hãng', { soat: 'google/gemma-3-27b-it' }], ['không nhận ra hãng người soát', { soat: 'mo-hinh-la' }], ['không nhận ra hãng người đọc', { doc: 'mo-hinh-la' }],
    ['lượt soát trước đã qua, rồi lượt đọc sau lùi sang hãng ấy', { doc: (n) => (n > 3 ? SOAT : DOC), soat: (n) => (n > 1 ? 'deepseek-chat' : SOAT) }, 1, soatLai]]) {
    const goi = giaAi({ moHinh, sua }); const kq = await diLuatAi(MON); const soat = goi.filter((g) => g.vai === 'soat').length;
    can(kq.ketQua === 'MA_CHO_SOAT' && kq.ma === null && kq.maDeXuat === MA && /^KHONG_KHAC_HANG: /.test(kq.ai.khongSoat) && soat === soLuotSoat, `${ten}: ${kq.ketQua} ${kq.lyDoDung} ${kq.ai.khongSoat} ${dem(goi)}`);
  }
  const duoc = giaAi({ moHinh: { soat: (n) => (n > 1 ? 'deepseek-chat' : SOAT) }, sua: soatLai }); const kq = await diLuatAi(MON); can(kq.ma === MA && kq.ai.khongSoat === null && duoc.filter((g) => g.vai === 'soat').length === 2, `hai hãng khác nhau cùng soát thì được: ${kq.ketQua} ${dem(duoc)}`);
  const san = dungPhieu({ moTaKhach: MON.moTaKhach, nhap: NHAP }).phieu; const goi = giaAi(); const k = await diLuatAi({ ...MON, phieu: san }); can(k.ketQua === 'MA_CHO_SOAT' && k.ai.khongSoat === 'PHIEU_KHONG_RO_NGUOI_LAP' && !/phieu|soat/.test(dem(goi)), `phiếu đưa sẵn: ${k.ketQua} ${dem(goi)}`);
});
await ca('A4 người đọc theo mô hình của đường phân loại, người soát theo nhà cung cấp kế tiếp', async () => {
  const xem = async () => { const goi = giaAi(); await diLuatAi(MON); const o = (v) => { const { tier, geminiModelEnv, minimax } = goi.find((g) => g.vai === v).opts; return [tier, geminiModelEnv, minimax?.model].join(); }; return ['phieu', 'doc', 'soat'].map(o).join(' | '); };
  const minimax = await xem(); process.env.LOOP_PROVIDER = 'gemini'; process.env.LOOP_GEMINI_MODEL = DOC; const gemini = await xem(); delete process.env.LOOP_PROVIDER; delete process.env.LOOP_GEMINI_MODEL;
  can(minimax === ',,MiniMax-M3 | ,,MiniMax-M3 | premium,,' && gemini === 'premium,LOOP_GEMINI_MODEL, | premium,LOOP_GEMINI_MODEL, | ,,MiniMax-M3', `${minimax} / ${gemini}`);
});
await ca('A5 quá giờ ở vai nào cũng dừng đúng hạn với DUNG_LOI, không gọi thêm lượt nào; còn dưới một giây thì không mở lượt', async () => {
  for (const treo of ['phieu', 'doc', 'soat']) {
    const goi = giaAi({ sua: (vai) => (vai === treo ? new Promise(() => {}) : undefined) }); const t0 = Date.now(); const kq = await diLuatAi(MON, { hanChot: t0 + 2500 });
    can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'HET_HAN' && Date.now() - t0 < 5000 && goi.at(-1).vai === treo && goi.filter((g) => g.vai === treo).length === 1 && kq.ai.luot.at(-1).loi === 'HET_HAN', `${treo}: ${kq.ketQua} ${kq.lyDoDung} ${dem(goi)} ${Date.now() - t0}`);
  }
  for (const con of [0, 300, 900]) { const goi = giaAi(); const kq = await diLuatAi(MON, { hanChot: Date.now() + con }); can(kq.lyDoDung === 'HET_HAN' && !goi.length, `còn ${con} ms: ${kq.lyDoDung} ${dem(goi)}`); }
});
await ca('A6 lớp bọc riêng tư còn nguyên: withPrivateData, hay công tắc mở chuỗi chưa bật, thì không chạm nhà cung cấp ngoài danh sách; mở chuỗi mà bên gọi vẫn bọc withPrivateData thì vẫn kín', async () => {
  dat({ MINIMAX_API_KEY: 'x', DEEPSEEK_API_KEY: 'x', HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1', OPENROUTER_API_KEY: 'x', GEMINI_API_KEY: 'x', GEMINI_FREE_KEYS: 'x' });
  const cho = async (fn) => { sach(); const kq = await fn(); can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'AI_LOI' && kq.ai.luot.length === 2 && raMang.length > 0, `${kq.lyDoDung} ${raMang.length}`); return [...new Set(raMang.map((m) => m.host))].sort().join(); };
  const kin = 'api.minimax.io,generativelanguage.googleapis.com'; const tat = await cho(() => diLuatAi(MON)); process.env.HS_KHACH_MO_CHUOI_AI = 'on'; const boc = await cho(() => withPrivateData(() => diLuatAi(MON))); const mo = await cho(() => diLuatAi(MON));
  can(tat === kin && boc === kin && /deepseek/.test(mo), `${tat} | ${boc} | ${mo}`);
});

// Script đo: người đọc Gemini (0,30 và 2,50 USD một triệu token), người soát MiniMax-M3 (0,30 và 1,20). Lượt đọc 10.000 token vào, 500 ra: 0,00425 USD; lượt soát 0,0036.
const GIA = '{"minimax/MiniMax-M3":{"vaoUsdMoiTrieu":0.3,"raUsdMoiTrieu":1.2}}'; const E = { MINIMAX_API_KEY: 'x', GEMINI_API_KEY: 'x', LOOP_PROVIDER: 'gemini', LOOP_GEMINI_MODEL: DOC, LLM_PRICE_TABLE: GIA };
const DS = [{ id: 'a', tenHang: MON.moTaKhach, nhomUngVien: ['6109'] }, { id: 'b', tenHang: 'Áo phông nữ dệt kim từ bông', nhomUngVien: ['6109'] }]; const TRAN = { tranLuot: 1000, tranUsd: 100 }; const nghi = (ms) => new Promise((r) => { setTimeout(r, ms); });
const do1 = async (tuy, xl = async () => ({}), env = {}) => { dat({ ...E, ...env }); sach(); xuLy = xl; const kq = await doDiLuat({ ds: DS, ...TRAN, ...tuy }); const luc = raMang.length; await nghi(60); can(raMang.length === luc && luc === kq.loiGoiMang, `sau khi buổi đo xong không lời gọi nào ra nữa, và lời gọi nào cũng được đếm: ${luc} ${raMang.length} ${kq.loiGoiMang}`); return kq; };
const gan = (a, b) => Math.abs(a - b) < 1e-9; const laGemini = (m) => /^generative/.test(m.host);
await ca('B1 script đo: thiếu trần, tham số sai, món sai kiểu, thiếu giá của mô hình có thể gọi tới, không có khoá nào: báo lỗi trước lời gọi đầu tiên', async () => {
  for (const [mong, tuy, env] of [[/Thiếu trần/, { tranUsd: undefined }], [/Thiếu trần/, { tranLuot: undefined }], [/Thiếu trần/, { tranLuot: Infinity }], [/--han-giay/, { hanGiay: NaN }], [/--han-giay/, { hanGiay: 90000 }], [/--lan/, { lan: 1.5 }], [/Món c/, { ds: [...DS, { id: 'c', tenHang: 'x', nhomUngVien: '6109' }] }], [/Món c/, { ds: [{ id: 'c' }] }],
    [/Chưa có giá của minimax\/MiniMax-M3\./, {}, { LLM_PRICE_TABLE: '' }], [/Chưa có giá của hermes\/deepseek-chat\./, {}, { HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1', HS_KHACH_MO_CHUOI_AI: 'on' }], [/Không có nhà cung cấp/, {}, { MINIMAX_API_KEY: '', GEMINI_API_KEY: '' }]]) {
    let loi = null; try { await do1(tuy, undefined, env); } catch (e) { loi = e; } can(mong.test(loi?.message) && !raMang.length, `${mong}: ${loi} ${raMang.length}`);
  }
});
await ca('B2 script đo: số lượt, lời gọi mạng, token, tiền của từng món và trung vị; nói trước khi người soát không khác hãng', async () => {
  const kq = await do1({ lan: 2 }); const n = raMang.length / 4;
  can(kq.chay.map((c) => `${c.id}${c.lan}`).join() === 'a1,b1,a2,b2' && kq.dung === null && kq.canhBao === null && kq.chay.every((c) => c.luot === n && c.loiGoiMang === n && c.vao === n * 10000 && c.ra === n * 500 && c.theoVai.SOAT === 1 && c.ma === MA && gan(c.usd, (n - 1) * 0.00425 + 0.0036) && c.usdGiuCho === 0), JSON.stringify(kq).slice(0, 600));
  can(gan(kq.usd, 4 * ((n - 1) * 0.00425 + 0.0036)) && kq.tongKet.soLan === 4 && kq.tongKet.luot.trungVi === n && kq.tongKet.quaCua85Giay === 0 && kq.luotKhongRoTien === 0, JSON.stringify(kq.tongKet));
  const kin = await do1({ ds: [DS[0]] }, undefined, { HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1' }); can(kin.chay[0].ma === MA, 'nhà cung cấp mà lớp riêng tư không cho gọi thì không đòi khai giá');
  const cung = await do1({}, undefined, { PREMIUM_PROVIDER: 'minimax' }); can(/không món nào ra được MA/.test(cung.canhBao) && cung.chay.every((c) => c.ketQua === 'MA_CHO_SOAT'), `PREMIUM_PROVIDER=minimax: ${cung.canhBao} ${cung.chay.map((c) => c.ketQua)}`);
});
await ca('B3 trần cứng theo lời gọi mạng: chạm trần thì không lời gọi nào ra nữa, tiền thật không bao giờ quá trần', async () => {
  const n = 5; const luot = await do1({ lan: 2, tranLuot: n + 2 }); can(raMang.length === n + 2 && /trần 7 lời gọi/.test(luot.dung) && luot.chay.length === 2 && luot.chay[1].cat && luot.tongKet.soLan === 1, `${raMang.length} ${luot.dung} ${luot.chay.length}`);
  const mot = await do1({ tranLuot: 1 }, async () => ({ chu: 'không phải json' })); can(raMang.length === 1 && mot.chay.length === 1 && mot.chay[0].cat, `mọi câu trả lời hỏng, trần một lời gọi: ${raMang.length} ${mot.dung}`);
  const thap = await do1({ tranUsd: 0.05 }); can(!raMang.length && thap.usd === 0 && /trần 0.05 USD/.test(thap.dung), `trần thấp hơn một lời gọi Gemini, dù lời gọi MiniMax để lùi vẫn vừa: ${raMang.length} ${thap.dung}`);
  const usd = await do1({ lan: 50, tranUsd: 0.4 }, async (m) => ({ token: [60000, laGemini(m) ? 40000 : 9000] })); can(/trần 0.4 USD/.test(usd.dung) && usd.usd <= 0.4 && usd.usd > 0.2 && usd.chay.length === 1, `${usd.usd} ${usd.dung}`);
});
await ca('B4 tiền không mất dấu: token tới sau hạn của món vẫn được cộng; lỗi, treo, không báo token thì giữ chỗ tới hết buổi; món hết hạn thì callLLMJson không mở thêm được lời gọi nào', async () => {
  const cham = await do1({ hanGiay: 1.2 }, async () => { await nghi(3000); return { token: [50000, 60000] }; }); can(cham.chay.every((c) => c.ketQua === 'DUNG_LOI' && c.loiGoiMang === 1 && c.giay < 2.5) && gan(cham.usd, 2 * (0.015 + 0.15)) && cham.usdGiuCho === 0 && raMang.every((m) => laGemini(m) && m.xong), `trả lời muộn: ${JSON.stringify(cham.chay.map((c) => [c.ketQua, c.loiGoiMang, c.usd, c.giay]))}`);
  const giu = 65536 * 2.5e-6; const treo = await do1({ hanGiay: 1.2, treoMs: 1500, tranUsd: 0.3 }, () => new Promise(() => {})); can(raMang.length === 1 && treo.usd === 0 && treo.usdGiuCho > giu && treo.usdGiuCho < giu + 0.02 && treo.luotKhongRoTien === 1 && /giữ chỗ 0\.1/.test(treo.dung), `treo: ${raMang.length} ${treo.usdGiuCho} ${treo.dung}`);
  for (const [ten, x] of [['lỗi 500', { status: 500 }], ['không báo token', { token: [undefined, undefined] }], ['token âm', { token: [-5, 10] }]]) { const kq = await do1({ ds: [DS[0]] }, async (m, i) => (i === 1 ? x : {})); can(kq.luotKhongRoTien === 1 && kq.usdGiuCho > giu && kq.chay[0].tungLoiGoiMang[0].usd === null && kq.usd > 0, `${ten}: ${kq.luotKhongRoTien} ${kq.usdGiuCho}`); }
});
await ca('B5 dòng lệnh: không nhận tệp món hay tệp ra nằm trong repo, và cần đủ hai trần', async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'do-di-luat-')); const ngoai = path.join(tam, 'ca.jsonl'); fs.writeFileSync(ngoai, '{"id":"a","tenHang":"x"}\n'); const tep = fileURLToPath(new URL('./do-di-luat-ai.mjs', import.meta.url)); const trong = path.join(path.dirname(tep), 'x.json');
  const chay = (...a) => { const r = spawnSync(process.execPath, [tep, ...a], { encoding: 'utf8', env: { PATH: process.env.PATH } }); return `${r.status} ${r.stderr}`; };
  const kq = [chay(`--ca=${trong}`, `--ra=${path.join(tam, 'r.json')}`), chay(`--ca=${ngoai}`, `--ra=${trong}`), chay(`--ca=${ngoai}`, `--ra=${path.join(tam, 'r.json')}`, '--tran-luot=5')]; fs.rmSync(tam, { recursive: true });
  can(/^2 .*trong repo/.test(kq[0]) && /^2 .*trong repo/.test(kq[1]) && /^2 Thiếu trần/.test(kq[2]) && !fs.existsSync(trong), kq);
});
console.log(`${xanh} passed, ${sai} failed`); process.exit(sai ? 1 : 0);
