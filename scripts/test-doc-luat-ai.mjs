import './test-isolate-data.mjs';
// scripts/test-doc-luat-ai.mjs — AI cho ba vai của bộ đi luật và script đo (#3228). Không gọi AI thật, không ra mạng: callLLMJson bị thay, riêng ca riêng tư chạy callLLMJson thật với
// fetch giả. Khoá có sẵn trong môi trường bị xoá trước khi nạp mô-đun.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

for (const k of Object.keys(process.env)) if (/_API_KEY$|_KEYS$|^LOOP_|^LLM_|^HS_LLM|^HS_KHACH_MO|^HS_BENCH|^PREMIUM_PROVIDER$/.test(k)) delete process.env[k];
const raMang = []; globalThis.fetch = async (url) => { raMang.push(new URL(String(url)).host); return new Response('{"error":"giả"}', { status: 500 }); };
const require = createRequire(import.meta.url);
const llmTier = require('../lib/llm-tier.js'); const { withPrivateData } = require('../lib/llm-privacy.js'); const { recordUsage, withUsage } = require('../lib/usage-context.js');
const { diLuatAi } = require('../lib/tri-thuc/doc-luat-ai.js'); const { doDiLuat } = await import('./do-di-luat-ai.mjs'); const goiThat = llmTier.callLLMJson;

let dat = 0; let sai = 0;
const ca = async (ten, fn) => { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { sai += 1; console.log(`FAIL ${ten} — ${e.message}`); } finally { llmTier.callLLMJson = goiThat; } };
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
/** Thay callLLMJson; sua(vai, lần thứ mấy của vai ấy) trả câu khác, hay undefined để theo kịch bản. moHinh: tên mô hình của từng vai. */
const giaAi = ({ sua = () => undefined, moHinh = {}, token = [10000, 500] } = {}) => {
  const goi = []; llmTier.callLLMJson = async (system, user, opts) => {
    const vai = vaiCua(opts); goi.push({ vai, user, opts }); const model = moHinh[vai] ?? (vai === 'soat' ? SOAT : DOC); const provider = /^gemini/.test(model) ? 'gemini' : 'minimax';
    const khac = await sua(vai, goi.filter((g) => g.vai === vai).length); recordUsage({ provider, model: `models/${model}`, inputTokens: token[0], outputTokens: token[1] });
    return { json: khac === undefined ? traLoi(vai, user) : khac, provider, model: `models/${model}` };
  }; return goi;
};
const dem = (goi) => goi.map((g) => g.vai).join();

await ca('A1 đi trọn một món: AI lập phiếu, đọc, một mô hình khác soát, ra mã; mỗi lượt ghi vai, mô hình, token; bên gọi đang đếm token thì vẫn đếm được', async () => {
  const goi = giaAi(); const { result: kq, usage } = await withUsage(() => diLuatAi(MON));
  can(kq.ketQua === 'MA' && kq.ma === MA && kq.phamVi.tu === 'UNG_VIEN', `${kq.ketQua} ${kq.ma} ${kq.lyDoDung}`);
  can(goi[0].vai === 'phieu' && goi.at(-1).vai === 'soat' && kq.ai.luot.length === goi.length && kq.ai.luot.length === kq.soLuotDoc + 1 && usage.length === goi.length, dem(goi));
  can(kq.ai.luot.every((l) => !l.loi && l.moHinh === (l.vai === 'SOAT' ? SOAT : DOC) && l.usage[0].inputTokens === 10000 && l.ms >= 0 && l.kyTu > 1000) && kq.ai.soatTrungMoHinh === null, kq.ai.luot);
  can(goi.every((g) => g.opts.hanChotMs > Date.now() && g.opts.timeoutMs > 0 && !('containsCustomerData' in g.opts)), 'hạn chót xuống tới từng lời gọi; không đặt cờ đè lên lớp bọc riêng tư');
});
await ca('A2 phiếu sai khuôn thì làm lại đúng một lần, kèm chỗ sai; sai nữa thì dừng, không đi luật', async () => {
  const hong = { dong: [{ loai: 'loại lạ', chung: ['K9'] }] };
  let goi = giaAi({ sua: (vai, n) => (vai === 'phieu' && n === 1 ? hong : undefined) }); let kq = await diLuatAi(MON);
  can(kq.ma === MA && dem(goi).startsWith('phieu,phieu,doc') && /BỊ TRẢ LẠI.*loại lạ/s.test(goi[1].user) && kq.vet[0].buoc === 'BUOC_0', dem(goi));
  goi = giaAi({ sua: (vai) => (vai === 'phieu' ? hong : undefined) }); kq = await diLuatAi(MON); can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'PHIEU_SAI_KHUON' && dem(goi) === 'phieu,phieu', `${kq.lyDoDung} ${dem(goi)}`);
});
await ca('A3 người soát trùng mô hình với người đọc (kể cả khi chỉ một lượt đọc bị lùi sang mô hình ấy, kể cả bản highspeed) thì coi như không có người soát, và nói ra', async () => {
  for (const [ten, tuy] of [['trùng hẳn', { moHinh: { soat: DOC } }], ['phiếu lùi sang mô hình của người soát', { moHinh: { phieu: `${SOAT}-highspeed` } }]]) {
    const goi = giaAi(tuy); const kq = await diLuatAi(MON);
    can(kq.ketQua === 'MA_CHO_SOAT' && kq.ma === null && kq.maDeXuat === MA && kq.ai.soatTrungMoHinh === (tuy.moHinh.soat ?? SOAT) && dem(goi).split(',').filter((v) => v === 'soat').length === 1 && goi.at(-1).vai === 'soat', `${ten}: ${kq.ketQua} ${dem(goi)}`);
  }
});
await ca('A4 người đọc theo mô hình của đường phân loại, người soát theo nhà cung cấp kế tiếp', async () => {
  const xem = async () => { const goi = giaAi(); await diLuatAi(MON); const o = (v) => { const { tier, geminiModelEnv, minimax } = goi.find((g) => g.vai === v).opts; return [tier, geminiModelEnv, minimax?.model].join(); }; return ['phieu', 'doc', 'soat'].map(o).join(' | '); };
  const minimax = await xem(); process.env.LOOP_PROVIDER = 'gemini'; process.env.LOOP_GEMINI_MODEL = DOC; const gemini = await xem(); delete process.env.LOOP_PROVIDER; delete process.env.LOOP_GEMINI_MODEL;
  can(minimax === ',,MiniMax-M3 | ,,MiniMax-M3 | premium,,' && gemini === 'premium,LOOP_GEMINI_MODEL, | premium,LOOP_GEMINI_MODEL, | ,,MiniMax-M3', `${minimax} / ${gemini}`);
});
await ca('A5 quá giờ ở vai nào cũng dừng đúng hạn với DUNG_LOI, không gọi thêm lượt nào', async () => {
  for (const treo of ['phieu', 'doc', 'soat']) {
    const goi = giaAi({ sua: (vai) => (vai === treo ? new Promise(() => {}) : undefined) }); const t0 = Date.now(); const kq = await diLuatAi(MON, { hanChot: t0 + 1500 });
    can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'HET_HAN' && Date.now() - t0 < 4000 && goi.at(-1).vai === treo && goi.filter((g) => g.vai === treo).length === 1 && kq.ai.luot.at(-1).loi === 'HET_HAN', `${treo}: ${kq.ketQua} ${kq.lyDoDung} ${dem(goi)} ${Date.now() - t0}`);
  }
});
await ca('A6 lớp bọc riêng tư còn nguyên: withPrivateData, hay công tắc mở chuỗi chưa bật, thì không chạm nhà cung cấp ngoài danh sách; mở chuỗi mà bên gọi vẫn bọc withPrivateData thì vẫn kín', async () => {
  Object.assign(process.env, { MINIMAX_API_KEY: 'x', DEEPSEEK_API_KEY: 'x', HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1', OPENROUTER_API_KEY: 'x', GEMINI_API_KEY: 'x', GEMINI_FREE_KEYS: 'x' });
  const cho = async (fn) => { raMang.length = 0; llmTier._internal.ngatMach.clear(); llmTier._internal.windowReset(); const kq = await fn(); can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'AI_LOI' && kq.ai.luot.length === 2 && raMang.length > 0, `${kq.lyDoDung} ${raMang}`); return [...new Set(raMang)].sort().join(); };
  const kin = 'api.minimax.io,generativelanguage.googleapis.com'; const tat = await cho(() => diLuatAi(MON)); process.env.HS_KHACH_MO_CHUOI_AI = 'on'; const boc = await cho(() => withPrivateData(() => diLuatAi(MON))); const mo = await cho(() => diLuatAi(MON)); delete process.env.HS_KHACH_MO_CHUOI_AI;
  can(tat === kin && boc === kin && /deepseek/.test(mo), `${tat} | ${boc} | ${mo}`);
});
await ca('B1 script đo: thiếu một trong hai trần thì không gọi lượt nào; chạm trần lượt, trần tiền, hay gặp mô hình chưa có giá thì dừng ngay và giữ số đã đo', async () => {
  const ds = [{ id: 'a', tenHang: MON.moTaKhach, nhomUngVien: ['6109'] }, { id: 'b', tenHang: 'Áo phông nữ dệt kim từ bông', nhomUngVien: ['6109'] }]; let goi = giaAi();
  for (const tran of [{ tranLuot: 9 }, { tranUsd: 1 }, { tranLuot: Infinity, tranUsd: 1 }]) { let loi = null; try { await doDiLuat({ ds, ...tran }); } catch (e) { loi = e; } can(/Thiếu trần/.test(loi?.message) && !goi.length, `${JSON.stringify(tran)} ${loi}`); }
  const du = await doDiLuat({ ds, lan: 2, tranLuot: 1000, tranUsd: 100 }); const moiLan = goi.length / 4; // 10.000 token vào, 500 ra: lượt đọc 0,00425 USD, lượt soát 0,0036
  can(du.chay.map((c) => `${c.id}${c.lan}`).join() === 'a1,b1,a2,b2' && du.dung === null && du.luot === goi.length && du.chay.every((c) => c.luot === moiLan && c.vao === moiLan * 10000 && c.theoVai.SOAT === 1 && c.ma === MA) && Math.abs(du.usd - 4 * ((moiLan - 1) * 0.00425 + 0.0036)) < 1e-9 && du.tongKet.soLan === 4 && du.tongKet.luot.trungVi === moiLan && du.tongKet.quaCua85Giay === 0, JSON.stringify([du.usd, moiLan, du.tongKet]));
  const khi = async (tran, tuy) => { goi = giaAi(tuy); const daGhi = []; const kq = await doDiLuat({ ds, lan: 2, tranLuot: 1000, tranUsd: 100, ...tran, ghi: (b) => daGhi.push(b.chay.length) }); return { kq, so: goi.length, daGhi }; };
  const luot = await khi({ tranLuot: moiLan + 2 }); can(luot.so === moiLan + 2 && /trần .* lượt/.test(luot.kq.dung) && luot.kq.chay.length === 2 && luot.kq.chay[1].cat && luot.kq.tongKet.soLan === 1 && luot.daGhi.join() === '1,2', `${luot.so} ${luot.kq.dung}`);
  const usd = await khi({ tranUsd: 0.01 }); can(usd.so === 2 && usd.kq.chay.length === 1 && usd.kq.usd < 0.01 && /USD/.test(usd.kq.dung), `lượt thứ ba sẽ vượt trần nên không gọi: ${usd.so} ${usd.kq.usd}`);
  const la = await khi({}, { moHinh: { phieu: 'mau-la' } }); can(la.so === 1 && /không tính được tiền .*mau-la/.test(la.kq.dung), `${la.so} ${la.kq.dung}`);
  const chuaDem = await khi({}, { token: [undefined, undefined] }); can(chuaDem.so === 1 && /không tính được tiền/.test(chuaDem.kq.dung), chuaDem.kq.dung);
});
await ca('B2 script đo không nhận tệp món hay tệp ra nằm trong repo, và cần đủ hai trần ở dòng lệnh', async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'do-di-luat-')); const ngoai = path.join(tam, 'ca.jsonl'); fs.writeFileSync(ngoai, '{"id":"a","tenHang":"x"}\n'); const tep = fileURLToPath(new URL('./do-di-luat-ai.mjs', import.meta.url)); const trong = path.join(path.dirname(tep), 'x.json');
  const chay = (...a) => { const r = spawnSync(process.execPath, [tep, ...a], { encoding: 'utf8', env: { PATH: process.env.PATH } }); return `${r.status} ${r.stderr}`; };
  const kq = [chay(`--ca=${trong}`, `--ra=${path.join(tam, 'r.json')}`), chay(`--ca=${ngoai}`, `--ra=${trong}`), chay(`--ca=${ngoai}`, `--ra=${path.join(tam, 'r.json')}`, '--tran-luot=5')]; fs.rmSync(tam, { recursive: true });
  can(/^2 .*trong repo/.test(kq[0]) && /^2 .*trong repo/.test(kq[1]) && /^2 Thiếu trần/.test(kq[2]) && !fs.existsSync(trong), kq);
});
console.log(`${dat} passed, ${sai} failed`); process.exit(sai ? 1 : 0);
