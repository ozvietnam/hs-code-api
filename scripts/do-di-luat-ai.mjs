#!/usr/bin/env node
/**
 * Đo bộ đi luật với mô hình thật (#3228): số lượt AI, số giây, token và tiền cho một món.
 *
 * CÓ GỌI AI THẬT, TỐN TIỀN THẬT, dùng chung hạn mức với khách. Chạy riêng một tiến trình, cùng biến môi trường với máy thật. Không đi qua /api/classify.
 *
 * Dùng: node scripts/do-di-luat-ai.mjs --ca=<tệp.jsonl> --ra=<tệp.json> --tran-luot=<số> --tran-usd=<số> [--lan=1] [--han-giay=600]
 *   tệp ca: mỗi dòng {"id":"K1","tenHang":"…","nhomUngVien":["0101"]}; nhomUngVien bỏ trống thì đi từ gốc. Tệp ca và tệp ra phải nằm NGOÀI repo: repo công khai.
 *   --tran-luot, --tran-usd: bắt buộc cả hai, tính cho cả buổi đo, theo từng LỜI GỌI MẠNG (một lượt của bộ đi luật có thể gồm nhiều lời gọi, vì callLLMJson tự lùi
 *   nhà cung cấp). Mọi lời gọi đi qua một cửa bọc globalThis.fetch. Trước khi mở, cửa giữ chỗ số tiền xấu nhất của lời gọi: mỗi byte gửi đi là một token vào, cộng số
 *   token ra lớn nhất. Nhà cung cấp báo token thì thay bằng số thật; không báo (lỗi, bị huỷ, treo) thì giữ chỗ tới hết buổi. Đã tiêu + đang giữ + lời gọi sắp mở mà vượt
 *   trần thì không mở, và cả buổi dừng: ghi những gì đã có, thoát mã 3. Với gemini-3.5-flash-lite một lời gọi giữ chỗ từ 0,17 tới 0,2 USD: trần thấp hơn thì không
 *   lượt nào chạy được. Hết hạn của món mà còn lời gọi dở thì chờ nó xong, tối đa 3 phút kể từ lúc mở, để biết token thật; thời gian chờ không tính vào số giây của món.
 *   Trước lời gọi đầu tiên, script dò mọi mô hình có thể được gọi; thiếu giá thì báo lỗi ngay. MiniMax-M3 chưa có trong bảng giá, nên phải khai, ví dụ
 *   LLM_PRICE_TABLE='{"minimax/MiniMax-M3":{"vaoUsdMoiTrieu":0.3,"raUsdMoiTrieu":1.2}}' (số trong ví dụ là giá của M2.7, thay bằng giá đang trả;
 *   khoá của gói tháng thì khai 0, số lượt và token vẫn đếm riêng từng mô hình ở tungLoiGoiMang).
 */
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { listConfigured } from '../lib/llm.mjs';

const require = createRequire(import.meta.url);
const { diLuatAi, thamSoVai, hangCua } = require('../lib/tri-thuc/doc-luat-ai.js');
const { callLLMJson } = require('../lib/llm-tier.js');
const { withHangHoa } = require('../lib/llm-privacy.js');
const { giaCua, tinhUsd } = require('../lib/llm-cost.js');
const GOC = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const CUA = 85; // giây: hạn của /api/classify
const RA_TOI_DA = 65536; // lib/gemini.js không gửi giới hạn token ra, nên lấy mức cao nhất của mô hình
const VAI = ['PHIEU', 'DOC', 'SOAT']; const SO_DO = ['luot', 'loiGoiMang', 'giay', 'vao', 'ra', 'usd', 'usdGiuCho'];
const cong = (ds, f) => ds.reduce((n, x) => n + f(x), 0);
const giay = (ms) => Math.round((ms ?? 0) / 100) / 10;
const trungVi = (ds) => { const s = [...ds].sort((a, b) => a - b); const i = s.length >> 1; return s.length & 1 ? s[i] : (s[i - 1] + s[i]) / 2; };

// ───────────── Cửa ra mạng ─────────────
const NGU_CANH = new AsyncLocalStorage(); // của một món: { mo, mang, buoi } hay của lượt dò: { do: [] }. Lời gọi ngoài buổi đo thì cửa không đụng tới
let fetchGoc = null;
const loi = (message) => Object.assign(new Error(message), { code: 'CUA_DO_DONG' });
/** Lời gọi này tới nhà cung cấp nào, mô hình nào, nhiều nhất bao nhiêu token ra. Khoá Gemini không nằm trong danh sách miễn phí thì tính là khoá trả phí. */
function nhanDien(url, than) {
  const u = new URL(String(url)); const b = JSON.parse(than);
  if (u.host === 'generativelanguage.googleapis.com') {
    const mienPhi = String(process.env.GEMINI_FREE_KEYS ?? '').split(/[,\s]+/).includes(u.searchParams.get('key')) && u.searchParams.get('key') !== process.env.GEMINI_API_KEY;
    return { provider: mienPhi ? 'gemini-free' : 'gemini', model: /models\/([^:]+):/.exec(u.pathname)[1], ra: b.generationConfig?.maxOutputTokens ?? RA_TOI_DA };
  }
  const p = listConfigured().find((x) => x.baseUrl && String(url).startsWith(x.baseUrl.replace(/\/+$/, ''))); return { provider: p?.provider ?? u.host, model: b.model, ra: b.max_tokens ?? RA_TOI_DA };
}
/** Token nhà cung cấp báo trong câu trả lời; thiếu hay hỏng thì undefined, và tinhUsd trả null. Token suy nghĩ của Gemini tính tiền như token ra. */
function tokenCua(chu) {
  let d; try { d = JSON.parse(chu.split(/data:\s?\[DONE\]/)[0]); } catch { return {}; } const m = d?.usageMetadata; if (!m) return { inputTokens: d?.usage?.prompt_tokens, outputTokens: d?.usage?.completion_tokens };
  const ra = [m.candidatesTokenCount, m.thoughtsTokenCount].filter((x) => x !== undefined); return { inputTokens: m.promptTokenCount, outputTokens: ra.length ? cong(ra, (x) => x) : undefined };
}
async function fetchQuaCua(url, o = {}) {
  const nc = NGU_CANH.getStore(); if (!nc) return fetchGoc(url, o);
  const { provider, model, ra } = nhanDien(url, o.body); if (nc.do) { nc.do.push({ provider, model }); return new Response('{}', { status: 404 }); } // 404: callLLMJson đi tiếp tới mô hình sau
  const { buoi } = nc; if (!nc.mo || nc.han - Date.now() < 1000) throw loi('món đã xong hay còn dưới một giây');
  const gia = giaCua(provider, model); const giuCho = gia && (Buffer.byteLength(o.body) * gia.vaoUsdMoiTrieu + ra * gia.raUsdMoiTrieu) / 1e6; const { usd, usdGiuCho } = tien(buoi.mang);
  buoi.dung ??= !gia ? `chưa có giá của ${provider}/${model}` : buoi.mang.length >= buoi.tranLuot ? `chạm trần ${buoi.tranLuot} lời gọi mạng`
    : usd + usdGiuCho + giuCho > buoi.tranUsd ? `chạm trần ${buoi.tranUsd} USD: đã tiêu ${usd.toFixed(4)}, giữ chỗ ${usdGiuCho.toFixed(4)}, lời gọi sắp mở có thể tốn tới ${giuCho.toFixed(4)}` : null;
  if (buoi.dung) throw loi(buoi.dung);
  const g = { provider, model, giay: null, vao: null, ra: null, usd: null, giuCho }; nc.mang.push(g); buoi.mang.push(g);
  const treo = new AbortController(); const hen = setTimeout(() => treo.abort(), buoi.treoMs); const t0 = Date.now();
  const p = (async () => {
    try {
      const r = await fetchGoc(url, { ...o, signal: AbortSignal.any([treo.signal, ...(o.signal ? [o.signal] : [])]) }); const chu = await r.text();
      const t = tokenCua(chu); g.usd = tinhUsd({ provider, model, ...t }); if (g.usd !== null) { g.vao = t.inputTokens; g.ra = t.outputTokens; }
      return new Response(chu, { status: r.status });
    } finally { clearTimeout(hen); g.giay = giay(Date.now() - t0); }
  })();
  buoi.dangMo.add(p); return p;
}
const tien = (mang) => ({ usd: cong(mang, (g) => g.usd ?? 0), usdGiuCho: cong(mang, (g) => (g.usd === null ? g.giuCho : 0)) });
/** Mọi mô hình một vai có thể gọi tới, theo thứ tự: chạy callLLMJson thật với cửa đóng, không lời gọi nào ra mạng. */
const doMoHinh = async (vai) => { const nc = { do: [] }; await NGU_CANH.run(nc, () => withHangHoa(() => callLLMJson('x', 'x', thamSoVai(vai)))).catch(() => {}); return nc.do; };

/** Chạy mỗi món `lan` lần (hết một vòng mọi món rồi mới sang vòng sau). ghi(baoCao) được gọi sau mỗi lần. treoMs: lời gọi mạng quá mức này thì huỷ, giữ nguyên chỗ. */
export async function doDiLuat({ ds, lan = 1, tranLuot, tranUsd, hanGiay = 600, treoMs = 180000, ghi = () => {} }) {
  if (![tranLuot, tranUsd].every((x) => Number.isFinite(x) && x > 0)) throw new Error('Thiếu trần: phải có cả --tran-luot và --tran-usd, đều là số lớn hơn 0.');
  if (!(hanGiay > 0 && hanGiay <= 86400) || !(Number.isInteger(lan) && lan > 0)) throw new Error('--han-giay phải là số lớn hơn 0, không quá 86400; --lan phải là số nguyên lớn hơn 0.');
  const hong = ds.find((d) => typeof d?.tenHang !== 'string' || !d.tenHang.trim() || !(d.nhomUngVien === undefined || (Array.isArray(d.nhomUngVien) && d.nhomUngVien.every((n) => /^\d{4}$/.test(n))))); if (hong) throw new Error(`Món ${hong?.id}: tenHang phải là chữ, nhomUngVien là mảng mã nhóm 4 số.`);
  if (globalThis.fetch !== fetchQuaCua) { fetchGoc = globalThis.fetch; globalThis.fetch = fetchQuaCua; } // để nguyên tới hết tiến trình: lời gọi còn sót của món đã xong vẫn bị chặn
  const duKien = {}; for (const v of VAI) duKien[v] = await doMoHinh(v); const thieuGia = [...new Set(Object.values(duKien).flat().filter((m) => !giaCua(m.provider, m.model)).map((m) => `${m.provider}/${m.model}`))];
  if (!duKien.DOC.length) throw new Error('Không có nhà cung cấp AI nào gọi được.'); if (thieuGia.length) throw new Error(`Chưa có giá của ${thieuGia.join(', ')}. Khai ở LLM_PRICE_TABLE (ví dụ ở đầu tệp).`);
  const [phieu, doc, soat] = VAI.map((v) => duKien[v][0].model); const canhBao = [phieu, doc].some((m) => hangCua(m) === hangCua(soat)) ? `người lập phiếu (${phieu}), người đọc (${doc}), người soát (${soat}): soát không khác hãng, nên không món nào ra được MA` : null;
  if (canhBao) console.warn(`CẢNH BÁO: ${canhBao}.`);
  const buoi = { tranLuot, tranUsd, treoMs, dung: null, mang: [], dangMo: new Set() }; const chay = []; let baoCao;
  const tomTat = () => { const xong = chay.filter((c) => !c.cat); // lần bị trần cắt ngang thì không vào thống kê
    baoCao = { mon: ds.length, lan, tranLuot, tranUsd, canhBao, dung: buoi.dung, loiGoiMang: buoi.mang.length, ...tien(buoi.mang), luotKhongRoTien: buoi.mang.filter((g) => g.usd === null).length,
      tongKet: xong.length ? { soLan: xong.length, quaCua85Giay: xong.filter((c) => c.giay > CUA).length, ...Object.fromEntries(SO_DO.map((k) => [k, { trungVi: trungVi(xong.map((c) => c[k])), caoNhat: Math.max(...xong.map((c) => c[k])) }])) } : {}, chay }; };
  tomTat();
  for (let l = 1; l <= lan && !buoi.dung; l += 1) for (const { id, tenHang, nhomUngVien, bangChungWeb } of ds) {
    if (buoi.dung) break;
    const t0 = Date.now(); const nc = { mo: true, mang: [], buoi, han: t0 + hanGiay * 1000 }; const kq = await NGU_CANH.run(nc, () => diLuatAi({ moTaKhach: tenHang, nhomUngVien, bangChungWeb }, { hanChot: nc.han })); const mat = Date.now() - t0;
    nc.mo = false; await Promise.allSettled(buoi.dangMo); buoi.dangMo.clear(); const { luot, khongSoat } = kq.ai; // chờ lời gọi còn dở để biết token thật
    chay.push({ id, lan: l, ketQua: kq.ketQua, ma: kq.ma, maDeXuat: kq.maDeXuat, lyDoDung: kq.lyDoDung, conSong: kq.conSong, khongSoat, ...(buoi.dung ? { cat: true } : {}),
      luot: luot.length, theoVai: Object.fromEntries(VAI.map((v) => [v, luot.filter((x) => x.vai === v).length])), loiGoiMang: nc.mang.length, giay: giay(mat), vao: cong(nc.mang, (g) => g.vao ?? 0), ra: cong(nc.mang, (g) => g.ra ?? 0), ...tien(nc.mang),
      tungLuot: luot.map(({ ms, ...x }) => ({ ...x, giay: giay(ms) })), tungLoiGoiMang: nc.mang });
    tomTat(); ghi(baoCao);
  }
  return baoCao;
}

async function chinh() {
  const thamSo = Object.fromEntries(process.argv.slice(2).map((a) => /^--([^=]+)=(.*)$/.exec(a)?.slice(1) ?? [a, '']));
  const { ca, ra } = thamSo; if (!ca || !ra) throw new Error('Thiếu --ca hoặc --ra. Cách dùng ở đầu tệp.');
  for (const t of [ca, ra]) if (!path.relative(GOC, path.join(fs.realpathSync(path.dirname(path.resolve(t))), path.basename(t))).startsWith('..')) throw new Error(`${t} nằm trong repo; tên hàng thử không được vào repo công khai.`);
  const ds = fs.readFileSync(ca, 'utf8').split('\n').filter((d) => d.trim()).map((d) => JSON.parse(d)); const so = (k, macDinh) => Number(thamSo[k] ?? macDinh);
  const kq = await doDiLuat({ ds, lan: so('lan', 1), tranLuot: so('tran-luot'), tranUsd: so('tran-usd'), hanGiay: so('han-giay', 600), ghi: (b) => {
    fs.writeFileSync(ra, JSON.stringify(b, null, 1)); const c = b.chay.at(-1);
    console.log(`${c.id} lần ${c.lan}: ${c.ketQua} ${c.ma ?? c.maDeXuat ?? c.lyDoDung ?? ''}${c.cat ? ' (bị trần cắt ngang)' : ''} | lượt ${c.luot} (${VAI.map((v) => `${v} ${c.theoVai[v]}`).join(', ')}), ${c.loiGoiMang} lời gọi mạng | ${c.giay} giây | token vào ${c.vao}, ra ${c.ra} | đo được ${c.usd.toFixed(4)} USD, giữ chỗ ${c.usdGiuCho.toFixed(4)}${c.khongSoat ? ` | không có người soát: ${c.khongSoat}` : ''}`);
  } });
  console.log(`Tổng: ${kq.chay.length} trên ${kq.mon * kq.lan} lần chạy, ${kq.loiGoiMang} lời gọi mạng. Tiền đo được ${kq.usd.toFixed(4)} USD; giữ chỗ chưa rõ ${kq.usdGiuCho.toFixed(4)} USD của ${kq.luotKhongRoTien} lời gọi không báo token.`);
  const t = kq.tongKet; if (t.soLan) console.log(`Trên ${t.soLan} lần trọn vẹn (trung vị / cao nhất): ${SO_DO.map((k) => `${k} ${t[k].trungVi} / ${t[k].caoNhat}`).join('; ')}. Quá ${CUA} giây: ${t.quaCua85Giay}.`);
  if (kq.dung) { console.log(`DỪNG SỚM: ${kq.dung}.`); process.exitCode = 3; }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) chinh().catch((e) => { console.error(e.message); process.exitCode = 2; });
