#!/usr/bin/env node
/**
 * Đo bộ đi luật với mô hình thật (#3228): số lượt AI, số giây, token và tiền cho một món.
 *
 * CÓ GỌI AI THẬT, TỐN TIỀN THẬT, dùng chung hạn mức với khách. Chạy riêng một tiến trình, cùng biến môi trường với máy thật. Không đi qua /api/classify.
 *
 * Dùng: node scripts/do-di-luat-ai.mjs --ca=<tệp.jsonl> --ra=<tệp.json> --mo-hinh=<tên,tên> --tran-luot=<số> --tran-usd=<số> [--lan=1] [--han-giay=600]
 *       node scripts/do-di-luat-ai.mjs --phat-lai=<tệp ra của một buổi đo>   đi lại mọi món bằng các câu trả lời đã lưu, 0 lời gọi AI, in kết quả mới cạnh kết quả cũ
 *   tệp ca: mỗi dòng {"id":"K1","tenHang":"…","nhomUngVien":["0101"]}; nhomUngVien bỏ trống thì đi từ gốc. Tệp ca và tệp ra phải nằm NGOÀI repo: repo công khai. Tệp ra có phiếu sau cùng (kể cả câu kiến thức AI thêm), điều cần hỏi và vet;
 *   câu trả lời của mô hình chỉ nằm ở tệp ra, không in ra màn hình.
 *   --mo-hinh: bắt buộc, mọi mô hình có thể được gọi, đúng thứ tự, ví dụ gemini-3.5-flash-lite,MiniMax-M2.7-highspeed,MiniMax-M2.7. Script dò chuỗi thật theo biến môi trường, in ra và ghi vào duKien; khác điều đã khai (quên LOOP_PROVIDER,
 *   LOOP_GEMINI_MODEL) thì dừng trước lời gọi đầu.
 *   Tệp ra được ghi một lần trước lời gọi đầu, rồi sau mỗi lượt: món đang đi dở nằm ở dangDo (phát lại được tới chỗ đó), xong thì sang chay. Giá trị của mọi biến môi trường tên …KEY, …KEYS, …TOKEN, …SECRET được che trước khi ghi.
 *   Mọi lượt của một món đều hỏng ở mạng hay nhà cung cấp thì dừng cả buổi, thoát mã 3; món có hongNgoai không vào tongKet.
 *   Để phát lại: chay[].dauVao là đầu vào của món; tungLuot[] có vai, bước, lần một hay lần hai, khoá của lời nhắc, câu trả lời; tungLoiGoiMang[].tho là nguyên văn điều nhà cung cấp gửi về. Phát lại tìm câu trả lời theo khoá; bản máy đi đã đổi
 *   chữ khung thì lấy câu của cùng vai, cùng bước, cùng chỗ, cùng lần, và đếm ở "khung đổi chữ"; máy hỏi một câu buổi cũ không có thì đếm ở "lượt thiếu": khi ấy kết quả mới chỉ đúng tới chỗ đó. Món buổi cũ hết giờ hay chạm trần cũng vậy.
 *   hong của một lượt (và của một lời gọi mạng) nói vì sao không có câu trả lời dùng được: MANG, NHA_CUNG_CAP (mã lỗi, hay trả về rỗng), QUA_GIO; TRA_LOI là mô hình có trả lời mà không phải JSON. hongNgoai của một món: món không ra mã, và lượt sau cùng
 *   hỏng không do mô hình; loại ấy không tính đúng hay sai. Trả lời đúng JSON mà phạm luật thì ở viPham của vet.
 *   Giàn này chỉ có hai vai PHIEU và DOC, không có người soát: kết quả cao nhất là MA_CHO_SOAT.
 *   --tran-luot, --tran-usd: bắt buộc cả hai, tính cho cả buổi đo, theo từng LỜI GỌI MẠNG (một lượt của bộ đi luật có thể gồm nhiều lời gọi, vì callLLMJson tự lùi
 *   nhà cung cấp). Mọi lời gọi đi qua một cửa bọc globalThis.fetch. Trước khi mở, cửa giữ chỗ số tiền xấu nhất của lời gọi: mỗi byte gửi đi là một token vào, cộng số
 *   token ra lớn nhất. Nhà cung cấp báo token thì thay bằng số thật; không báo (lỗi, bị huỷ, treo) thì giữ chỗ tới hết buổi. Đã tiêu + đang giữ + lời gọi sắp mở mà vượt
 *   trần thì không mở, và cả buổi dừng: ghi những gì đã có, thoát mã 3. Với gemini-3.5-flash-lite một lời gọi giữ chỗ từ 0,17 tới 0,2 USD: trần thấp hơn thì không
 *   lượt nào chạy được. Hết hạn của món mà còn lời gọi dở thì chờ nó xong, tối đa 3 phút kể từ lúc mở, để biết token thật; thời gian chờ không tính vào số giây của món.
 *   Trước lời gọi đầu tiên, script dò mọi mô hình có thể được gọi; thiếu giá thì báo lỗi ngay. MiniMax-M3 (được gọi khi LOOP_PROVIDER không phải gemini) chưa có trong bảng giá, nên phải khai, ví dụ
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
const { diLuatAi, thamSoVai } = require('../lib/tri-thuc/doc-luat-ai.js');
const { callLLMJson } = require('../lib/llm-tier.js');
const { withHangHoa } = require('../lib/llm-privacy.js');
const { giaCua, tinhUsd } = require('../lib/llm-cost.js');
const GOC = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const CUA = 85; // giây: hạn của /api/classify
const RA_TOI_DA = 65536; // lib/gemini.js không gửi giới hạn token ra, nên lấy mức cao nhất của mô hình
const VAI = ['PHIEU', 'DOC']; const SO_DO = ['luot', 'loiGoiMang', 'giay', 'vao', 'ra', 'usd', 'usdGiuCho'];
const cong = (ds, f) => ds.reduce((n, x) => n + f(x), 0);
const giay = (ms) => Math.round((ms ?? 0) / 100) / 10;
const trungVi = (ds) => { const s = [...ds].sort((a, b) => a - b); const i = s.length >> 1; return s.length & 1 ? s[i] : (s[i - 1] + s[i]) / 2; };

// ───────────── Cửa ra mạng ─────────────
const NGU_CANH = new AsyncLocalStorage(); // của một món: { mo, mang, buoi } hay của lượt dò: { do: [] }. Lời gọi ngoài buổi đo thì cửa không đụng tới
let fetchGoc = null;
const loi = (message) => Object.assign(new Error(message), { code: 'CUA_DO_DONG' }); const HONG_NGOAI = ['MANG', 'NHA_CUNG_CAP', 'QUA_GIO'];
/** Che khoá: giá trị của các biến môi trường mang khoá, và khoá nằm trong địa chỉ hay ở Bearer. */
const cheKhoa = (s) => Object.entries(process.env).filter(([k]) => /(?:KEYS?|TOKEN|SECRET)$/i.test(k)).flatMap(([, v]) => v.split(/[,\s]+/)).filter((v) => v.length > 5)
  .reduce((x, v) => x.replaceAll(v, '***'), s).replace(/([?&]key=|Bearer )[^&"\\\s]+/g, '$1***');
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
/** Chữ mô hình trả trong thân câu trả lời 200; thân hỏng, hay nhà cung cấp báo lỗi ngay trong thân, thì rỗng. */
function chuCua(chu) { try { const d = JSON.parse(chu.split(/data:\s?\[DONE\]/)[0]); return (d.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('') ?? d.choices?.[0]?.message?.content ?? '').trim(); } catch { return ''; } }
/** Ghi hong cho từng lượt không có câu trả lời, và cho lời gọi mạng có trả lời mà không dùng được. Lượt chưa mở lời gọi nào (chạm trần, hết giờ) thì hong là KHONG_GOI. */
function ghiHong(luot, mang) {
  luot.forEach((x, i) => {
    const goi = mang.filter((g) => g.luot === i); const dung = x.loi ? null : goi.at(-1); for (const g of goi) if (!g.hong && g !== dung) g.hong = x.loi === 'HET_HAN' ? 'QUA_GIO' : 'TRA_LOI';
    if (x.loi) x.hong = ['TRA_LOI', 'QUA_GIO', 'NHA_CUNG_CAP', 'MANG'].find((h) => goi.some((g) => g.hong === h)) ?? 'KHONG_GOI';
  });
}
async function fetchQuaCua(url, o = {}) {
  const nc = NGU_CANH.getStore(); if (!nc) return fetchGoc(url, o);
  const { provider, model, ra } = nhanDien(url, o.body); if (nc.do) { nc.do.push({ provider, model }); return new Response('{}', { status: 404 }); } // 404: callLLMJson đi tiếp tới mô hình sau
  const { buoi } = nc; if (!nc.mo || nc.han - Date.now() < 1000) throw loi('món đã xong hay còn dưới một giây');
  const gia = giaCua(provider, model); const giuCho = gia && (Buffer.byteLength(o.body) * gia.vaoUsdMoiTrieu + ra * gia.raUsdMoiTrieu) / 1e6; const { usd, usdGiuCho } = tien(buoi.mang);
  buoi.dung ??= !gia ? `chưa có giá của ${provider}/${model}` : buoi.mang.length >= buoi.tranLuot ? `chạm trần ${buoi.tranLuot} lời gọi mạng`
    : usd + usdGiuCho + giuCho > buoi.tranUsd ? `chạm trần ${buoi.tranUsd} USD: đã tiêu ${usd.toFixed(4)}, giữ chỗ ${usdGiuCho.toFixed(4)}, lời gọi sắp mở có thể tốn tới ${giuCho.toFixed(4)}` : null;
  if (buoi.dung) throw loi(buoi.dung);
  const g = { luot: nc.nhat.length - 1, provider, model, giay: null, vao: null, ra: null, usd: null, giuCho }; nc.mang.push(g); buoi.mang.push(g); // luot: số thứ tự ở tungLuot
  const treo = new AbortController(); const hen = setTimeout(() => treo.abort(), buoi.treoMs); const t0 = Date.now();
  const p = (async () => {
    try {
      const r = await fetchGoc(url, { ...o, signal: AbortSignal.any([treo.signal, ...(o.signal ? [o.signal] : [])]) }); const chu = await r.text(); g.trangThai = r.status; if (r.status === 200) g.tho = chu; if (r.status !== 200 || !chuCua(chu)) g.hong = 'NHA_CUNG_CAP'; // chữ của lỗi thì không giữ: có nơi nhắc lại khoá
      const t = tokenCua(chu); g.usd = tinhUsd({ provider, model, ...t }); if (g.usd !== null) { g.vao = t.inputTokens; g.ra = t.outputTokens; }
      return new Response(chu, { status: r.status });
    } catch (e) { g.hong = /Abort|Timeout/.test(e?.name) ? 'QUA_GIO' : 'MANG'; throw e; } finally { clearTimeout(hen); g.giay = giay(Date.now() - t0); }
  })();
  buoi.dangMo.add(p); return p;
}
const tien = (mang) => ({ usd: cong(mang, (g) => g.usd ?? 0), usdGiuCho: cong(mang, (g) => (g.usd === null ? g.giuCho : 0)) });
/** Mọi mô hình một vai có thể gọi tới, theo thứ tự: chạy callLLMJson thật với cửa đóng, không lời gọi nào ra mạng. */
const doMoHinh = async (vai) => { const nc = { do: [] }; await NGU_CANH.run(nc, () => withHangHoa(() => callLLMJson('x', 'x', thamSoVai(vai)))).catch(() => {}); return nc.do; };

/** Chạy mỗi món `lan` lần (hết một vòng mọi món rồi mới sang vòng sau). moHinh: mọi mô hình được phép gọi, theo thứ tự. ghi(baoCao, c) được gọi trước lời gọi đầu (ném lỗi thì không gọi gì), sau mỗi lượt, và sau mỗi lần chạy (c là lần ấy). treoMs: lời gọi mạng quá mức này thì huỷ, giữ nguyên chỗ. */
export async function doDiLuat({ ds, moHinh = [], lan = 1, tranLuot, tranUsd, hanGiay = 600, treoMs = 180000, ghi = () => {} }) {
  if (![tranLuot, tranUsd].every((x) => Number.isFinite(x) && x > 0)) throw new Error('Thiếu trần: phải có cả --tran-luot và --tran-usd, đều là số lớn hơn 0.');
  if (!(hanGiay > 0 && hanGiay <= 86400) || !(Number.isInteger(lan) && lan > 0)) throw new Error('--han-giay phải là số lớn hơn 0, không quá 86400; --lan phải là số nguyên lớn hơn 0.');
  const hong = ds.find((d) => typeof d?.tenHang !== 'string' || !d.tenHang.trim() || !(d.nhomUngVien === undefined || (Array.isArray(d.nhomUngVien) && d.nhomUngVien.every((n) => /^\d{4}$/.test(n))))); if (hong) throw new Error(`Món ${hong?.id}: tenHang phải là chữ, nhomUngVien là mảng mã nhóm 4 số.`);
  if (globalThis.fetch !== fetchQuaCua) { fetchGoc = globalThis.fetch; globalThis.fetch = fetchQuaCua; } // để nguyên tới hết tiến trình: lời gọi còn sót của món đã xong vẫn bị chặn
  const duKien = {}; for (const v of VAI) duKien[v] = await doMoHinh(v); const thieuGia = [...new Set(Object.values(duKien).flat().filter((m) => !giaCua(m.provider, m.model)).map((m) => `${m.provider}/${m.model}`))];
  if (!duKien.DOC.length) throw new Error('Không có nhà cung cấp AI nào gọi được.'); const chuoi = [...new Set(Object.values(duKien).flat().map((m) => m.model))].join();
  if (chuoi !== moHinh.join()) throw new Error(`Mô hình sẽ gọi là ${chuoi}, còn --mo-hinh khai ${moHinh.join() || 'trống'}. Chưa gọi lời nào: xem lại LOOP_PROVIDER, LOOP_GEMINI_MODEL, các khoá; đúng ý thì khai lại --mo-hinh.`);
  if (thieuGia.length) throw new Error(`Chưa có giá của ${thieuGia.join(', ')}. Khai ở LLM_PRICE_TABLE (ví dụ ở đầu tệp).`);
  const buoi = { tranLuot, tranUsd, treoMs, dung: null, mang: [], dangMo: new Set() }; const chay = []; let baoCao;
  const tomTat = (dangDo) => { const xong = chay.filter((c) => !c.cat && !c.hongNgoai); // lần bị trần cắt ngang, hay dừng vì mạng, nhà cung cấp, thì không vào thống kê
    baoCao = { duKien, mon: ds.length, lan, tranLuot, tranUsd, dung: buoi.dung, loiGoiMang: buoi.mang.length, ...tien(buoi.mang), luotKhongRoTien: buoi.mang.filter((g) => g.usd === null).length,
      tongKet: xong.length ? { soLan: xong.length, quaCua85Giay: xong.filter((c) => c.giay > CUA).length, ...Object.fromEntries(SO_DO.map((k) => [k, { trungVi: trungVi(xong.map((c) => c[k])), caoNhat: Math.max(...xong.map((c) => c[k])) }])) } : {}, chay, ...(dangDo ? { dangDo } : {}) }; };
  tomTat(); ghi(baoCao);
  const luu = (dangDo, c) => { tomTat(dangDo); try { ghi(baoCao, c); } catch (e) { buoi.dung ??= `không ghi được tệp ra: ${e.code ?? e.message}`; baoCao.dung = buoi.dung; } }; const inLuot = (ds2) => ds2.map(({ ms, ...x }) => ({ ...x, giay: giay(ms) }));
  for (let l = 1; l <= lan && !buoi.dung; l += 1) for (const { id, tenHang, nhomUngVien, bangChungWeb } of ds) {
    if (buoi.dung) break;
    const t0 = Date.now(); const nc = { mo: true, mang: [], nhat: [], buoi, han: t0 + hanGiay * 1000 }; const dauVao = { moTaKhach: tenHang, nhomUngVien, bangChungWeb }; const sauLuot = () => luu({ id, lan: l, ketQua: 'DANG_DO', conSong: [], canHoi: [], dieuKien: [], dauVao, tungLuot: inLuot(nc.nhat), tungLoiGoiMang: nc.mang }); const kq = await NGU_CANH.run(nc, () => diLuatAi(dauVao, { hanChot: nc.han, nhat: nc.nhat, sauLuot })); const mat = Date.now() - t0;
    nc.mo = false; await Promise.allSettled(buoi.dangMo); buoi.dangMo.clear(); const { luot } = kq.ai; ghiHong(luot, nc.mang); // chờ lời gọi còn dở để biết token thật
    chay.push({ id, lan: l, ketQua: kq.ketQua, ma: kq.ma, maDeXuat: kq.maDeXuat, lyDoDung: kq.lyDoDung, ...(kq.loi ? { loi: kq.loi } : {}), conSong: kq.conSong, ...(buoi.dung ? { cat: true } : {}), hongNgoai: !/^MA/.test(kq.ketQua) && HONG_NGOAI.includes(luot.at(-1)?.hong) ? luot.at(-1).hong : null,
      luot: luot.length, theoVai: Object.fromEntries(VAI.map((v) => [v, luot.filter((x) => x.vai === v).length])), loiGoiMang: nc.mang.length, giay: giay(mat), vao: cong(nc.mang, (g) => g.vao ?? 0), ra: cong(nc.mang, (g) => g.ra ?? 0), ...tien(nc.mang),
      dauVao, tungLuot: inLuot(luot), tungLoiGoiMang: nc.mang, phieu: kq.phieu, canHoi: kq.canHoi, dieuKien: kq.dieuKien, duKienChuaDung: kq.duKienChuaDung, vet: kq.vet }); // vet: từng lượt giữ ai, gạch ai, căn cứ nào do máy gắn, vi phạm nào bị trả lại
    if (luot.length && luot.every((x) => HONG_NGOAI.includes(x.hong) && x.loi !== 'HET_HAN')) buoi.dung ??= `mọi lượt của món ${id} hỏng ở mạng hay nhà cung cấp (${[...new Set(luot.map((x) => x.hong))].join(', ')})`; // HET_HAN là hạn của món, không phải nhà cung cấp
    luu(null, chay.at(-1));
  }
  return baoCao;
}

/** Đi lại mọi món của một buổi đo bằng câu trả lời đã lưu, không lời gọi AI nào. Trả mỗi món một mục { id, lan, cu, moi (kết quả viết gọn), trung, dung (số lượt phát lại), doi (khung đổi chữ), thieu, ketQuaMoi }. */
export async function phatLai(baoCao) {
  const gon = (k) => ({ ketQua: k.ketQua, ma: k.ma, maDeXuat: k.maDeXuat, lyDoDung: k.lyDoDung, conSong: k.conSong, canHoi: k.canHoi.map((c) => `${c.loai} ${c.cauHoi ?? ''}`), dieuKien: k.dieuKien.map((c) => `${c.loai} ${c.canCu.map((l) => l.id)}`) }); const ra = [];
  for (const c of [...baoCao.chay, ...(baoCao.dangDo ? [baoCao.dangDo] : [])]) {
    if (!c.dauVao || c.tungLuot.some((x) => !x.khoa)) throw new Error(`Món ${c.id}: tệp ra này của bản giàn đo cũ, không đủ để phát lại.`);
    const con = [...c.tungLuot]; const dem = { dung: 0, doi: 0, thieu: 0 };
    const goiAi = async (muc) => {
      const dung = con.findIndex((x) => x.khoa === muc.khoa); const i = dung >= 0 ? dung : con.findIndex((x) => ['vai', 'buoc', 'lan', 'nut'].every((k) => x[k] === muc[k])); if (i < 0) { dem.thieu += 1; throw new Error('KHONG_CO_BAN_GHI'); }
      const [x] = con.splice(i, 1); dem.dung += 1; dem.doi += dung < 0; if (x.loi) throw Object.assign(new Error(x.loi), { code: x.loi }); return { json: structuredClone(x.traLoi), model: x.moHinh };
    };
    const kq = await diLuatAi(structuredClone(c.dauVao), { goiAi }); const [cu, moi] = [gon(c), gon(kq)]; ra.push({ id: c.id, lan: c.lan, cu, moi, trung: JSON.stringify(cu) === JSON.stringify(moi), ...dem, ketQuaMoi: kq });
  }
  return ra;
}

async function chinh() {
  const thamSo = Object.fromEntries(process.argv.slice(2).map((a) => /^--([^=]+)=(.*)$/.exec(a)?.slice(1) ?? [a, '']));
  if (thamSo['phat-lai']) {
    const viet = (k) => `${k.ketQua} ${k.ma ?? k.maDeXuat ?? k.lyDoDung ?? ''}${k.dieuKien.length + k.canHoi.length ? ` (${k.canHoi.length} câu hỏi, ${k.dieuKien.length} điều kiện)` : ''}`;
    for (const c of await phatLai(JSON.parse(fs.readFileSync(thamSo['phat-lai'], 'utf8')))) console.log(`${c.id} lần ${c.lan}: cũ ${viet(c.cu)} | mới ${viet(c.moi)} | ${c.trung ? 'TRÙNG' : 'KHÁC'} | phát lại ${c.dung} lượt, ${c.doi} khung đổi chữ, ${c.thieu} lượt thiếu`); return;
  }
  const { ca, ra } = thamSo; if (!ca || !ra) throw new Error('Thiếu --ca hoặc --ra. Cách dùng ở đầu tệp.');
  for (const t of [ca, ra]) if (!path.relative(GOC, path.join(fs.realpathSync(path.dirname(path.resolve(t))), path.basename(t))).startsWith('..')) throw new Error(`${t} nằm trong repo; tên hàng thử không được vào repo công khai.`);
  const ds = fs.readFileSync(ca, 'utf8').split('\n').filter((d) => d.trim()).map((d) => JSON.parse(d)); const so = (k, macDinh) => Number(thamSo[k] ?? macDinh);
  const ghiTep = (b) => { fs.writeFileSync(`${ra}.tam`, cheKhoa(JSON.stringify(b, null, 1))); fs.renameSync(`${ra}.tam`, ra); }; // đổi tên: dừng giữa chừng cũng không để lại tệp cụt
  if (fs.existsSync(ra)) throw new Error(`${ra} đã có. Đặt tên tệp ra khác: buổi đo cũ không được ghi đè.`);
  const kq = await doDiLuat({ ds, moHinh: (thamSo['mo-hinh'] ?? '').split(',').map((x) => x.trim()).filter(Boolean), lan: so('lan', 1), tranLuot: so('tran-luot'), tranUsd: so('tran-usd'), hanGiay: so('han-giay', 600), ghi: (b, c) => {
    ghiTep(b); if (!b.chay.length && !b.dangDo) console.log(`Mô hình sẽ gọi: ${VAI.map((v) => `${v} ${b.duKien[v].map((m) => `${m.provider}/${m.model}`).join(' > ')}`).join('; ')}`); if (!c) return;
    console.log(`${c.id} lần ${c.lan}: ${c.ketQua} ${c.ma ?? c.maDeXuat ?? c.lyDoDung ?? ''}${c.cat ? ' (bị trần cắt ngang)' : ''}${c.hongNgoai ? ` (hỏng không do mô hình: ${c.hongNgoai})` : ''} | ${[...new Set(c.tungLuot.map((x) => x.moHinh).filter(Boolean))].join(', ') || 'không mô hình nào trả lời'} | lượt ${c.luot} (${VAI.map((v) => `${v} ${c.theoVai[v]}`).join(', ')}), ${c.loiGoiMang} lời gọi mạng | ${c.giay} giây | token vào ${c.vao}, ra ${c.ra} | đo được ${c.usd.toFixed(4)} USD, giữ chỗ ${c.usdGiuCho.toFixed(4)}`);
  } });
  console.log(`Tổng: ${kq.chay.length} trên ${kq.mon * kq.lan} lần chạy, ${kq.loiGoiMang} lời gọi mạng. Tiền đo được ${kq.usd.toFixed(4)} USD; giữ chỗ chưa rõ ${kq.usdGiuCho.toFixed(4)} USD của ${kq.luotKhongRoTien} lời gọi không báo token.`);
  const t = kq.tongKet; if (t.soLan) console.log(`Trên ${t.soLan} lần trọn vẹn (trung vị / cao nhất): ${SO_DO.map((k) => `${k} ${t[k].trungVi} / ${t[k].caoNhat}`).join('; ')}. Quá ${CUA} giây: ${t.quaCua85Giay}.`);
  if (kq.dung) { console.log(`DỪNG SỚM: ${kq.dung}.`); process.exitCode = 3; }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) chinh().catch((e) => { console.error(cheKhoa(e.message)); process.exitCode = 2; });
