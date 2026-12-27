import './test-isolate-data.mjs';
// scripts/test-doc-luat-ai.mjs — AI cho hai vai của bộ đi luật và script đo (#3228). Không gọi AI thật, không ra mạng: ca A1 tới A5 thay callLLMJson, ca A6 và B (trừ phần phát lại ở B6) chạy callLLMJson thật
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
  const m = { host: u.host, vai: /^LUA CHON /m.test(user) ? 'doc' : 'phieu', user, luc: Date.now(), xong: false }; raMang.push(m);
  const huy = new Promise((_, nem) => { o.signal?.addEventListener('abort', () => nem(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
  const { status = 200, chu, rong, nem, token: [vao, ra] = [10000, 500] } = await Promise.race([xuLy(m, raMang.length), huy]); m.xong = true; if (nem) throw new TypeError('fetch failed'); if (rong) return new Response('{"base_resp":{"status_code":1008}}'); if (status !== 200) return new Response('{"error":"giả"}', { status }); const text = chu ?? JSON.stringify(traLoi(m.vai, user));
  return new Response(JSON.stringify(g ? { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: vao, candidatesTokenCount: ra, thoughtsTokenCount: 0 } } : { choices: [{ message: { content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: vao, completion_tokens: ra } }));
};
const require = createRequire(import.meta.url);
const llmTier = require('../lib/llm-tier.js'); const { withPrivateData } = require('../lib/llm-privacy.js'); const { dungPhieu } = require('../lib/tri-thuc/di-luat.js'); 
const { diLuatAi } = require('../lib/tri-thuc/doc-luat-ai.js'); const { doDiLuat, phatLai } = await import('./do-di-luat-ai.mjs'); const goiThat = llmTier.callLLMJson;

let xanh = 0; let sai = 0; console.warn = () => {};
const ca = async (ten, fn) => { try { await fn(); xanh += 1; console.log(`PASS ${ten}`); } catch (e) { sai += 1; console.log(`FAIL ${ten} — ${e.message}`); } finally { llmTier.callLLMJson = goiThat; xuLy = HONG; } };
const can = (dk, msg) => { if (!dk) throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)); };
const MON = { moTaKhach: 'Áo phông nam dệt kim từ bông', nhomUngVien: ['6109'] }; const MA = '61091010';
const NHAP = { dong: [{ loai: 'ten.loaiHang', chung: ['K1'] }], chuaBiet: [], dungMon: [], lech: [] };
const DOC = 'gemini-3.5-flash-lite';
const vaiCua = (opts) => opts.step.split('_').at(-1); // phieu, doc
/** Người trả lời giả: lập phiếu một dòng, đi thẳng tới MA. */
const traLoi = (vai, user) => {
  if (vai === 'phieu') return NHAP;
  const ds = JSON.parse(/^LUA CHON .*?: (\[.*\])$/m.exec(user)[1]); const giu = ds.find((id) => `bieu:${MA}`.startsWith(id));
  return { xet: ds.map((id) => (id === giu ? { id, quyet: 'GIU', luat: [id], phieu: ['d1'] } : { id, quyet: 'GACH', luat: [id, giu], phieu: ['d1'] })), dung: null };
};
/** Thay callLLMJson; sua(vai, lần thứ mấy của vai ấy, user) trả câu khác, hay undefined để theo kịch bản. */
const giaAi = ({ sua = () => undefined } = {}) => {
  const goi = []; llmTier.callLLMJson = async (system, user, opts) => {
    const vai = vaiCua(opts); goi.push({ vai, user, opts }); const lan = goi.filter((g) => g.vai === vai).length;
    const khac = await sua(vai, lan, user); return { json: khac === undefined ? traLoi(vai, user) : khac, model: `models/${DOC}` };
  }; return goi;
};
/** Đặt lại môi trường của chuỗi AI; xoá ngắt mạch, khoá nghỉ và sổ lời gọi mạng. */
const dat = (env) => { for (const k of Object.keys(process.env)) if (/_API_KEY$|_KEYS$|^LOOP_|^LLM_|^HERMES_|^HS_KHACH_MO|^PREMIUM_PROVIDER$/.test(k)) delete process.env[k]; Object.assign(process.env, env); };
const sach = () => { raMang.length = 0; llmTier._internal.ngatMach.clear(); llmTier._internal.windowReset(); llmTier._internal.cooldown.clear(); };
const dem = (goi) => goi.map((g) => g.vai).join();

await ca('A1 đi trọn một món: AI lập phiếu, đọc; chưa có người soát nên kết quả là đề xuất chờ soát; mỗi lượt ghi vai, mô hình, số giây; phiếu đưa sẵn thì không lập', async () => {
  const goi = giaAi(); const kq = await diLuatAi(MON);
  can(kq.ketQua === 'MA_CHO_SOAT' && kq.ma === null && kq.maDeXuat === MA && kq.phamVi.tu === 'UNG_VIEN', `${kq.ketQua} ${kq.maDeXuat} ${kq.lyDoDung}`);
  can(goi[0].vai === 'phieu' && goi.slice(1).every((g) => g.vai === 'doc') && kq.ai.luot.length === goi.length && kq.ai.luot.length === kq.soLuotDoc + 1, dem(goi));
  can(kq.ai.luot.every((l) => !l.loi && l.moHinh === DOC && l.ms >= 0 && l.kyTu > 1000), kq.ai.luot);
  can(goi.every((g) => g.opts.hanChotMs > Date.now() && g.opts.timeoutMs > 0 && !('containsCustomerData' in g.opts)), 'hạn chót xuống tới từng lời gọi; không đặt cờ đè lên lớp bọc riêng tư');
  const san = dungPhieu({ moTaKhach: MON.moTaKhach, nhap: NHAP }).phieu; const goi2 = giaAi(); const k = await diLuatAi({ ...MON, phieu: san }); can(k.maDeXuat === MA && !/phieu/.test(dem(goi2)), `phiếu đưa sẵn: ${k.ketQua} ${dem(goi2)}`);
});
await ca('A2 phiếu sai khuôn thì làm lại đúng một lần, kèm chỗ sai; sai nữa thì dừng, không đi luật', async () => {
  const hong = { dong: [{ loai: 'loại lạ', chung: ['K9'] }] };
  let goi = giaAi({ sua: (vai, n) => (vai === 'phieu' && n === 1 ? hong : undefined) }); let kq = await diLuatAi(MON);
  can(kq.maDeXuat === MA && dem(goi).startsWith('phieu,phieu,doc') && /BỊ TRẢ LẠI.*loại lạ/s.test(goi[1].user) && kq.vet[0].buoc === 'BUOC_0' && /loại lạ/.test(kq.ai.luot[0].saiKhuon) && !kq.ai.luot[1].saiKhuon && !kq.loi, dem(goi));
  goi = giaAi({ sua: (vai) => (vai === 'phieu' ? hong : undefined) }); kq = await diLuatAi(MON); can(kq.ketQua === 'DUNG_LOI' && kq.lyDoDung === 'PHIEU_SAI_KHUON' && /loại lạ/.test(kq.loi) && dem(goi) === 'phieu,phieu', `${kq.lyDoDung} ${dem(goi)}`);
});
await ca('A3 người đọc chỉ chọn và nêu dữ kiện, không trích câu luật nào: vẫn tới mã; bỏ dòng phiếu thì bị trả lại', async () => {
  const chi = (phieu) => (vai, n, user) => { if (vai !== 'doc') return undefined; const r = traLoi(vai, user); for (const x of r.xet) Object.assign(x, { luat: ['nhom:6109:ct:1'], phieu }); return r; };
  giaAi({ sua: chi(['d1']) }); const kq = await diLuatAi(MON); can(kq.maDeXuat === MA && kq.vet.every((b) => !b.viPham.length), `${kq.ketQua} ${kq.lyDoDung}`);
  // điều định hỏi mà AI tự trả lời được bằng kiến thức phổ cập: thêm một lượt đọc, câu ấy đi theo kết quả để khách xác nhận; câu trả lời gốc nào cũng được ghi lại
  const goi2 = giaAi({ sua: (vai, n, user) => (vai === 'doc' && !user.includes('KIEN_THUC","chung"') && n === 1 ? { ...chi(['d1'])(vai, n, user), dung: { can: [{ loai: 'dang.cauTao', canCu: [], biet: { theo: ['K1'], chu: 'Áo phông là áo mặc ngoài phần trên cơ thể, không cổ, không cài khuy.' } }] } } : chi(['d1', 'd2'])(vai, n, user)) });
  const biet = await diLuatAi(MON); can(biet.maDeXuat === MA && biet.ma === null && biet.canXacNhan[0].trang === 'T1' && biet.phieu.dong[1].nguon === 'KIEN_THUC' && goi2[2].user.includes('VỪA THÊM TỪ "biet"') && biet.ai.luot[1].traLoi.dung.can[0].biet && biet.ai.luot[0].traLoi.dong.length === 1, `${biet.ketQua} ${biet.lyDoDung} ${JSON.stringify(biet.canXacNhan)}`);
  const goi = giaAi({ sua: chi([]) }); const thieu = await diLuatAi(MON); can(thieu.maDeXuat === null && thieu.lyDoDung === 'DOC_GIA_PHAM_LUAT' && dem(goi) === 'phieu,doc,doc', `${thieu.lyDoDung} ${dem(goi)}`);
});
await ca('A4 cả hai vai theo mô hình của đường phân loại', async () => {
  const xem = async () => { const goi = giaAi(); await diLuatAi(MON); const o = (v) => { const { tier, geminiModelEnv, minimax } = goi.find((g) => g.vai === v).opts; return [tier, geminiModelEnv, minimax?.model].join(); }; return ['phieu', 'doc'].map(o).join(' | '); };
  const minimax = await xem(); process.env.LOOP_PROVIDER = 'gemini'; process.env.LOOP_GEMINI_MODEL = DOC; const gemini = await xem(); delete process.env.LOOP_PROVIDER; delete process.env.LOOP_GEMINI_MODEL;
  can(minimax === ',,MiniMax-M3 | ,,MiniMax-M3' && gemini === 'premium,LOOP_GEMINI_MODEL, | premium,LOOP_GEMINI_MODEL,', `${minimax} / ${gemini}`);
});
await ca('A5 quá giờ ở vai nào cũng dừng đúng hạn với DUNG_LOI, không gọi thêm lượt nào; còn dưới một giây thì không mở lượt', async () => {
  for (const treo of ['phieu', 'doc']) {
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

// Script đo: Gemini (0,30 và 2,50 USD một triệu token), MiniMax-M3 để lùi (0,30 và 1,20). Lượt Gemini 10.000 token vào, 500 ra: 0,00425 USD.
const GIA = '{"minimax/MiniMax-M3":{"vaoUsdMoiTrieu":0.3,"raUsdMoiTrieu":1.2}}'; const E = { MINIMAX_API_KEY: 'x', GEMINI_API_KEY: 'x', LOOP_PROVIDER: 'gemini', LOOP_GEMINI_MODEL: DOC, LLM_PRICE_TABLE: GIA };
const CHUOI = [DOC, 'MiniMax-M2.7-highspeed', 'MiniMax-M2.7'];
const DS = [{ id: 'a', tenHang: MON.moTaKhach, nhomUngVien: ['6109'] }, { id: 'b', tenHang: 'Áo phông nữ dệt kim từ bông', nhomUngVien: ['6109'] }]; const TRAN = { tranLuot: 1000, tranUsd: 100 }; const nghi = (ms) => new Promise((r) => { setTimeout(r, ms); });
const do1 = async (tuy, xl = async () => ({}), env = {}) => { dat({ ...E, ...env }); sach(); xuLy = xl; const kq = await doDiLuat({ ds: DS, moHinh: CHUOI, ...TRAN, ...tuy }); const luc = raMang.length; await nghi(60); can(raMang.length === luc && luc === kq.loiGoiMang, `sau khi buổi đo xong không lời gọi nào ra nữa, và lời gọi nào cũng được đếm: ${luc} ${raMang.length} ${kq.loiGoiMang}`); return kq; };
const gan = (a, b) => Math.abs(a - b) < 1e-9; const laGemini = (m) => /^generative/.test(m.host);
await ca('B1 script đo: thiếu trần, tham số sai, món sai kiểu, thiếu giá của mô hình có thể gọi tới, không có khoá nào: báo lỗi trước lời gọi đầu tiên', async () => {
  for (const [mong, tuy, env] of [[/Thiếu trần/, { tranUsd: undefined }], [/Thiếu trần/, { tranLuot: undefined }], [/Thiếu trần/, { tranLuot: Infinity }], [/--han-giay/, { hanGiay: NaN }], [/--han-giay/, { hanGiay: 90000 }], [/--lan/, { lan: 1.5 }], [/Món c/, { ds: [...DS, { id: 'c', tenHang: 'x', nhomUngVien: '6109' }] }], [/Món c/, { ds: [{ id: 'c' }] }],
    [/Chưa có giá của minimax\/MiniMax-M3\./, { moHinh: ['MiniMax-M3', ...CHUOI.slice(1), 'gemini-2.5-flash'] }, { LLM_PRICE_TABLE: '', LOOP_PROVIDER: '' }], [/Chưa có giá của hermes\/deepseek-chat\./, { moHinh: [...CHUOI, 'deepseek-chat'] }, { HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1', HS_KHACH_MO_CHUOI_AI: 'on' }], [/Mô hình sẽ gọi là MiniMax-M3,.*còn --mo-hinh khai gemini-3\.5-flash-lite,/, {}, { LOOP_PROVIDER: '' }], [/còn --mo-hinh khai trống/, { moHinh: undefined }], [/Không có nhà cung cấp/, {}, { MINIMAX_API_KEY: '', GEMINI_API_KEY: '' }]]) {
    let loi = null; try { await do1(tuy, undefined, env); } catch (e) { loi = e; } can(mong.test(loi?.message) && !raMang.length, `${mong}: ${loi} ${raMang.length}`);
  }
});
await ca('B2 script đo: số lượt, lời gọi mạng, token, tiền của từng món và trung vị; tệp ra có vết từng lượt và chữ của lỗi', async () => {
  const kq = await do1({ lan: 2 }); const n = raMang.length / 4;
  can(kq.chay.map((c) => `${c.id}${c.lan}`).join() === 'a1,b1,a2,b2' && kq.dung === null && kq.chay.every((c) => c.luot === n && c.loiGoiMang === n && c.vao === n * 10000 && c.ra === n * 500 && c.theoVai.PHIEU === 1 && c.theoVai.DOC === n - 1 && c.maDeXuat === MA && gan(c.usd, n * 0.00425) && c.usdGiuCho === 0 && c.vet.some((b) => b.buoc === 'NHOM' && b.giu.length) && c.phieu.dong.length === 1 && c.canHoi.length === 0 && c.dieuKien.length === 0 && c.duKienChuaDung.length === 0 && c.tungLuot.every((l) => l.traLoi) && !('loi' in c)), JSON.stringify(kq).slice(0, 600));
  can(gan(kq.usd, 4 * n * 0.00425) && kq.tongKet.soLan === 4 && kq.tongKet.luot.trungVi === n && kq.tongKet.quaCua85Giay === 0 && kq.luotKhongRoTien === 0, JSON.stringify(kq.tongKet));
  const kin = await do1({ ds: [DS[0]] }, undefined, { HERMES_API_KEY: 'x', HERMES_BASE_URL: 'http://hermes.invalid/v1' }); can(kin.chay[0].maDeXuat === MA, 'nhà cung cấp mà lớp riêng tư không cho gọi thì không đòi khai giá');
  const pham = await do1({ ds: [DS[0]] }, async (m) => (m.vai === 'doc' ? { chu: '{"xet":[{"id":"bieu:6109","quyet":"GIU","luat":["nhom:6109:ct:1"],"phieu":["d9"]}],"dung":null}' } : { chu: '{"dong":[{"loai":"lạ","chung":["K1"]}]}' }));
  can(pham.chay[0].lyDoDung === 'PHIEU_SAI_KHUON' && /dong\[0\]\.loai/.test(pham.chay[0].loi) && /loai/.test(pham.chay[0].tungLuot[0].saiKhuon), JSON.stringify(pham.chay[0]).slice(0, 400));
  const kem = await do1({ ds: [DS[0]] }, async (m) => (m.vai === 'doc' && /BƯỚC: NHOM/.test(m.user) ? { chu: '{"xet":[{"id":"bieu:6109","quyet":"GIU","luat":[],"phieu":["d1"]}],"dung":{"can":[{"loai":"dang.dongGoi","canCu":[]}]}}' } : {})); can(kem.chay[0].maDeXuat === MA && kem.chay[0].dieuKien.map((x) => x.loai).join() === 'dang.dongGoi', JSON.stringify(kem.chay[0]).slice(0, 400));
  const phamDoc = await do1({ ds: [DS[0]] }, async (m) => (m.vai === 'doc' ? { chu: '{"xet":[{"id":"bieu:6109","quyet":"GIU","luat":["nhom:6109:ct:1"],"phieu":["d9"]}],"dung":null}' } : {})); const v = phamDoc.chay[0].vet.at(-1);
  can(v.viPham[0].ma === 'DONG_PHIEU_KHONG_CO' && /d9/.test(v.viPham[0].chiTiet) && v.giu[0].id === 'bieu:6109', JSON.stringify(v));
});
await ca('B3 trần cứng theo lời gọi mạng: chạm trần thì không lời gọi nào ra nữa, tiền thật không bao giờ quá trần', async () => {
  const n = 4; const luot = await do1({ lan: 2, tranLuot: n + 2 }); can(raMang.length === n + 2 && /trần 6 lời gọi/.test(luot.dung) && luot.chay.length === 2 && luot.chay[1].cat && luot.tongKet.soLan === 1, `${raMang.length} ${luot.dung} ${luot.chay.length}`);
  const mot = await do1({ tranLuot: 1 }, async () => ({ chu: 'không phải json' })); can(raMang.length === 1 && mot.chay.length === 1 && mot.chay[0].cat, `mọi câu trả lời hỏng, trần một lời gọi: ${raMang.length} ${mot.dung}`);
  const thap = await do1({ tranUsd: 0.05 }); can(!raMang.length && thap.usd === 0 && /trần 0.05 USD/.test(thap.dung), `trần thấp hơn một lời gọi Gemini, dù lời gọi MiniMax để lùi vẫn vừa: ${raMang.length} ${thap.dung}`);
  const usd = await do1({ lan: 50, tranUsd: 0.4 }, async (m) => ({ token: [60000, laGemini(m) ? 40000 : 9000] })); can(/trần 0.4 USD/.test(usd.dung) && usd.usd <= 0.4 && usd.usd > 0.2 && usd.chay.length === 1, `${usd.usd} ${usd.dung}`);
});
await ca('B4 tiền không mất dấu: token tới sau hạn của món vẫn được cộng; lỗi, treo, không báo token thì giữ chỗ tới hết buổi; món hết hạn thì callLLMJson không mở thêm được lời gọi nào', async () => {
  const cham = await do1({ hanGiay: 1.2 }, async () => { await nghi(3000); return { token: [50000, 60000] }; }); can(cham.chay.every((c) => c.ketQua === 'DUNG_LOI' && c.loiGoiMang === 1 && c.giay < 2.5) && gan(cham.usd, 2 * (0.015 + 0.15)) && cham.usdGiuCho === 0 && raMang.every((m) => laGemini(m) && m.xong), `trả lời muộn: ${JSON.stringify(cham.chay.map((c) => [c.ketQua, c.loiGoiMang, c.usd, c.giay]))}`);
  const giu = 65536 * 2.5e-6; const treo = await do1({ hanGiay: 1.2, treoMs: 1500, tranUsd: 0.3 }, () => new Promise(() => {})); can(raMang.length === 1 && treo.usd === 0 && treo.usdGiuCho > giu && treo.usdGiuCho < giu + 0.02 && treo.luotKhongRoTien === 1 && /giữ chỗ 0\.1/.test(treo.dung), `treo: ${raMang.length} ${treo.usdGiuCho} ${treo.dung}`);
  for (const [ten, x] of [['lỗi 500', { status: 500 }], ['không báo token', { token: [undefined, undefined] }], ['token âm', { token: [-5, 10] }]]) { const kq = await do1({ ds: [DS[0]] }, async (m, i) => (i === 1 ? x : {})); can(kq.luotKhongRoTien === 1 && kq.usdGiuCho > giu && kq.chay[0].tungLoiGoiMang[0].usd === null && kq.usd > 0, `${ten}: ${kq.luotKhongRoTien} ${kq.usdGiuCho}`); }
});
await ca('B6 lưu nguyên văn từng lượt và phát lại được, 0 lời gọi AI: kết quả trùng; khung đổi chữ hay thiếu câu trả lời thì đếm và nói ra; tệp của bản cũ thì báo lỗi', async () => {
  const lech = async (m, i) => (i === 2 ? { chu: '{"xet":[],"la":1}' } : m.vai === 'doc' && /BƯỚC: DONG/.test(m.user) && !/LẦN TRẢ LỜI TRƯỚC/.test(m.user) && m.user.includes('Áo phông nữ') ? { chu: 'chưa rõ' } : {}); // món a: một câu sai khuôn; món b: một lượt không ra JSON, lượt làm lại thì được
  const kq = JSON.parse(JSON.stringify(await do1({}, lech))); const n = raMang.length; const [a, b] = kq.chay;
  can(a.maDeXuat === MA && b.maDeXuat === MA && a.dauVao.moTaKhach === MON.moTaKhach && kq.chay.every((c) => c.tungLuot.every((x) => ['PHIEU', 'DOC'].includes(x.vai) && [1, 2].includes(x.lan) && x.khoa.length === 24) && new Set(c.tungLuot.map((x) => x.khoa)).size === c.tungLuot.length && c.vet.every((v) => v.buoc !== 'SOAT')), `chỉ hai vai, không lượt soát nào: ${JSON.stringify([a.tungLuot, a.vet]).slice(0, 500)}`);
  can(a.tungLuot[1].traLoi.la === 1 && JSON.parse(a.tungLoiGoiMang[1].tho).candidates[0].content.parts[0].text === '{"xet":[],"la":1}' && a.tungLuot[2].lan === 2 && !a.tungLuot.some((x) => x.hong), JSON.stringify(a.tungLuot).slice(0, 500));
  const lai = await phatLai(kq); can(raMang.length === n && lai.length === 2 && lai.every((x) => x.trung && !x.doi && !x.thieu && x.moi.maDeXuat === MA) && lai[0].dung === a.tungLuot.length && JSON.stringify(lai[0].ketQuaMoi.vet) === JSON.stringify(a.vet), JSON.stringify(lai.map(({ ketQuaMoi, ...x }) => x)));
  const doi = structuredClone(kq); for (const x of doi.chay[0].tungLuot) x.khoa = 'x'; const d = (await phatLai(doi))[0]; can(d.trung && d.doi === a.tungLuot.length && !d.thieu, `khung đổi chữ thì theo chỗ: ${d.doi} ${d.moi.ketQua}`);
  const cut = structuredClone(kq); cut.chay[0].tungLuot.pop(); const t = (await phatLai(cut))[0]; can(!t.trung && t.thieu > 0 && t.moi.maDeXuat === null, `thiếu câu trả lời: ${t.thieu} ${t.moi.ketQua}`);
  let loi = null; try { await phatLai({ chay: [{ ...a, dauVao: undefined }] }); } catch (e) { loi = e; } can(/bản giàn đo cũ/.test(loi?.message), String(loi)); can(raMang.length === n, 'phát lại không ra mạng');
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'phat-lai-')); const tep = path.join(tam, 'ra.json'); fs.writeFileSync(tep, JSON.stringify(kq)); const x = spawnSync(process.execPath, [fileURLToPath(new URL('./do-di-luat-ai.mjs', import.meta.url)), `--phat-lai=${tep}`], { encoding: 'utf8', env: { PATH: process.env.PATH } }); fs.rmSync(tam, { recursive: true });
  can(x.status === 0 && x.stdout.split('\n').filter((h) => /^[ab] lần 1: cũ MA_CHO_SOAT 61091010.* \| mới MA_CHO_SOAT 61091010.* \| TRÙNG \| /.test(h)).length === 2 && !/xet|traLoi/.test(x.stdout), `${x.status} ${x.stdout} ${x.stderr}`.slice(0, 600));
});
await ca('B7 lượt hỏng vì mạng, nhà cung cấp hay quá giờ tách khỏi câu trả lời hỏng', async () => {
  const xem = async (x, tuy = {}) => { const c = (await do1({ ds: [DS[0]], ...tuy }, async (m) => (m.vai === 'doc' ? (typeof x === 'function' ? x() : x) : {}))).chay[0]; return `${c.ketQua} ${c.tungLuot.filter((l) => l.hong).map((l) => l.hong)} ${c.hongNgoai} ${[...new Set(c.tungLoiGoiMang.map((g) => g.hong).filter(Boolean))]}`; };
  for (const [mong, x, tuy] of [['DUNG_LOI NHA_CUNG_CAP,NHA_CUNG_CAP NHA_CUNG_CAP NHA_CUNG_CAP', { status: 500 }], ['DUNG_LOI NHA_CUNG_CAP,NHA_CUNG_CAP NHA_CUNG_CAP NHA_CUNG_CAP', { rong: true }], ['DUNG_LOI MANG,MANG MANG MANG', { nem: true }], ['DUNG_LOI TRA_LOI,TRA_LOI null TRA_LOI', { chu: 'chưa rõ' }], ['DUNG_LOI QUA_GIO QUA_GIO QUA_GIO', () => new Promise(() => {}), { hanGiay: 1.5, treoMs: 2000 }]]) { const co = await xem(x, tuy); can(co === mong, `${mong} ≠ ${co}`); }
  const haiHong = (await do1({ ds: [{ ...DS[0], nhomUngVien: ['6105', '6109'] }] }, async (m) => (m.vai !== 'doc' ? {} : /^TÀI LIỆU BƯỚC HAI:/m.test(m.user) ? { status: 500 } : { chu: JSON.stringify({ xet: ['bieu:6105', 'bieu:6109'].map((id) => ({ id, quyet: 'GIU', phieu: ['d1'] })), dung: { can: [{ loai: 'dienGiaiLuat', canCu: ['chuong:61:cg:4'] }] } }) }))).chay[0]; can(haiHong.ketQua === 'DUNG_HOI' && haiHong.hongNgoai === 'NHA_CUNG_CAP', `bước hai hỏng ở nhà cung cấp thì câu hỏi ấy không phải của mô hình: ${haiHong.ketQua} ${haiHong.lyDoDung} ${haiHong.hongNgoai}`);
  const mot = (await do1({ ds: [DS[0]] }, async (m, i) => (i === 2 ? { status: 503 } : {}))).chay[0]; can(mot.maDeXuat === MA && mot.hongNgoai === null && mot.tungLoiGoiMang[1].hong === 'NHA_CUNG_CAP' && !mot.tungLoiGoiMang[1].tho, JSON.stringify(mot.tungLoiGoiMang.map((g) => g.hong)));
});
await ca('B8 buổi đo chỉ có một lần: tệp ra được ghi trước lời gọi đầu rồi sau mỗi lượt, dừng giữa món vẫn phát lại được tới chỗ ấy; không ghi được, hay cả món hỏng ở nhà cung cấp, thì dừng cả buổi', async () => {
  const so = []; let giua; const ghi = (b, c) => { so.push(`${raMang.length}/${b.dangDo?.tungLuot.length ?? '-'}/${b.chay.length}${c ? ` ${c.id}` : ''}`); if (b.dangDo?.tungLuot.length === 3) giua = JSON.parse(JSON.stringify(b)); };
  const kq = await do1({ ghi }); const n = kq.chay[0].luot; const dong = (co, k) => [...Array.from({ length: n }, (_, i) => `${k * n + i + 1}/${i + 1}/${k}`), `${(k + 1) * n}/-/${k + 1} ${co}`]; can(so.join() === ['0/-/0', ...dong('a', 0), ...dong('b', 1)].join(), so.join());
  can(kq.duKien.DOC.map((m) => m.model).join() === CHUOI.join() && !('dangDo' in kq) && giua.dangDo.tungLuot[2].traLoi && giua.dangDo.tungLoiGoiMang[2].tho, JSON.stringify(kq.duKien)); const lai = (await phatLai(giua)).at(-1); can(lai.cu.ketQua === 'DANG_DO' && lai.dung === 3 && lai.thieu > 0 && lai.moi.maDeXuat === null, JSON.stringify([lai.cu, lai.moi, lai.dung, lai.thieu]));
  const day = await do1({ ghi: (b) => { if (b.dangDo?.tungLuot.length === 2) throw Object.assign(new Error('x'), { code: 'ENOSPC' }); } }); can(raMang.length === 2 && /không ghi được tệp ra: ENOSPC/.test(day.dung) && day.chay.length === 1, `${raMang.length} ${day.dung}`);
  for (const [x, mong] of [[{ status: 500 }, 'NHA_CUNG_CAP'], [{ nem: true }, 'MANG']]) { const hong = await do1({ lan: 2 }, async () => x); can(hong.chay.length === 1 && hong.chay[0].hongNgoai === mong && !hong.chay[0].cat && hong.dung === `mọi lượt của món a hỏng ở mạng hay nhà cung cấp (${mong})` && !hong.tongKet.soLan, JSON.stringify([hong.dung, hong.tongKet, hong.chay.map((c) => c.hongNgoai)])); }
  const mot = await do1({}, async (m, i) => (m.vai === 'doc' && i < 8 ? { status: 500 } : {})); can(mot.chay.length === 2 && mot.chay[0].hongNgoai === 'NHA_CUNG_CAP' && mot.dung === null && mot.tongKet.soLan === 1, `một món hỏng nửa chừng thì đi tiếp, và không vào thống kê: ${JSON.stringify([mot.dung, mot.tongKet.soLan, mot.chay.map((c) => c.hongNgoai)])}`);
});
await ca('B9 dòng lệnh: khoá không vào tệp ra, màn hình; tệp ra đã có thì không ghi đè; mô hình khai khác thì không lời gọi nào ra', async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'do-di-luat-')); const o = (t) => path.join(tam, t); const KHOA = 'khoa-bi-mat-123456'; fs.writeFileSync(o('ca.jsonl'), '{"id":"a","tenHang":"x"}\n'); fs.mkdirSync(o('thu-muc'));
  fs.writeFileSync(o('mang.mjs'), `import fs from 'node:fs'; globalThis.fetch = async (url) => { fs.appendFileSync(${JSON.stringify(o('dem'))}, '1'); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'lỗi ở ' + url }] } }] })); };`);
  const chay = (ra, moHinh) => { fs.rmSync(o('dem'), { force: true }); const r = spawnSync(process.execPath, ['--import', o('mang.mjs'), fileURLToPath(new URL('./do-di-luat-ai.mjs', import.meta.url)), `--ca=${o('ca.jsonl')}`, `--ra=${o(ra)}`, `--mo-hinh=${moHinh}`, '--tran-luot=9', '--tran-usd=9'], { encoding: 'utf8', env: { PATH: process.env.PATH, GEMINI_API_KEY: KHOA, LOOP_PROVIDER: 'gemini', LOOP_GEMINI_MODEL: DOC } }); return { ma: r.status, chu: r.stdout + r.stderr, goi: fs.existsSync(o('dem')) ? fs.readFileSync(o('dem'), 'utf8').length : 0 }; };
  const dung = chay('r.json', DOC); const tep = fs.readFileSync(o('r.json'), 'utf8'); const lai = chay('r.json', DOC); const thuMuc = chay('thu-muc', DOC); const khac = chay('k.json', 'gemini-3.5-flash'); const conKhac = fs.existsSync(o('k.json')); const conTam = fs.readdirSync(tam).filter((t) => t.endsWith('.tam')); fs.rmSync(tam, { recursive: true });
  can(dung.goi === 2 && dung.chu.includes(`Mô hình sẽ gọi: PHIEU gemini/${DOC}; DOC gemini/${DOC}`) && !(tep + dung.chu).includes(KHOA) && /key=\*\*\*/.test(tep) && JSON.parse(tep).chay.length === 1, `${dung.ma} ${dung.goi} ${dung.chu} ${tep.slice(0, 400)}`);
  can([lai, thuMuc].every((r) => r.ma === 2 && !r.goi && /đã có/.test(r.chu)) && khac.ma === 2 && !khac.goi && /Mô hình sẽ gọi là/.test(khac.chu) && !conKhac && !conTam.length, JSON.stringify([lai, thuMuc, khac, conKhac, conTam]));
});
await ca('B5 dòng lệnh: không nhận tệp món hay tệp ra nằm trong repo, và cần đủ hai trần', async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'do-di-luat-')); const ngoai = path.join(tam, 'ca.jsonl'); fs.writeFileSync(ngoai, '{"id":"a","tenHang":"x"}\n'); const tep = fileURLToPath(new URL('./do-di-luat-ai.mjs', import.meta.url)); const trong = path.join(path.dirname(tep), 'x.json');
  const chay = (...a) => { const r = spawnSync(process.execPath, [tep, ...a], { encoding: 'utf8', env: { PATH: process.env.PATH } }); return `${r.status} ${r.stderr}`; };
  const kq = [chay(`--ca=${trong}`, `--ra=${path.join(tam, 'r.json')}`), chay(`--ca=${ngoai}`, `--ra=${trong}`), chay(`--ca=${ngoai}`, `--ra=${path.join(tam, 'r.json')}`, '--tran-luot=5')]; fs.rmSync(tam, { recursive: true });
  can(/^2 .*trong repo/.test(kq[0]) && /^2 .*trong repo/.test(kq[1]) && /^2 Thiếu trần/.test(kq[2]) && !fs.existsSync(trong), kq);
});
console.log(`${xanh} passed, ${sai} failed`); process.exit(sai ? 1 : 0);
