#!/usr/bin/env node
/**
 * Đo bộ đi luật với mô hình thật (#3228): số lượt AI, số giây, token và tiền cho một món.
 *
 * CÓ GỌI AI THẬT, TỐN TIỀN THẬT, dùng chung hạn mức với khách. Chạy riêng một tiến trình, cùng biến môi trường với máy thật. Không đi qua /api/classify.
 *
 * Dùng: node scripts/do-di-luat-ai.mjs --ca=<tệp.jsonl> --ra=<tệp.json> --tran-luot=<số> --tran-usd=<số> [--lan=1] [--han-giay=600]
 *   tệp ca: mỗi dòng {"id":"K1","tenHang":"…","nhomUngVien":["0101"]}; nhomUngVien bỏ trống thì đi từ gốc. Tệp ca và tệp ra phải nằm NGOÀI repo: repo công khai.
 *   --tran-luot, --tran-usd: bắt buộc cả hai, tính cho cả buổi đo. Chạm trần thì không gọi thêm lượt nào, ghi những gì đã có rồi thoát mã 3. Trần tiền chừa sẵn chỗ
 *   cho một lượt đắt bằng lượt đắt nhất đã gặp. Gặp mô hình chưa có giá hay lượt không báo token thì cũng dừng: khai giá ở LLM_PRICE_TABLE (lib/llm-cost.js).
 *   MiniMax-M3 (mô hình mặc định của đường phân loại) chưa có trong bảng giá, nên đo với nó thì phải khai trước, ví dụ
 *   LLM_PRICE_TABLE='{"minimax/MiniMax-M3":{"vaoUsdMoiTrieu":0.3,"raUsdMoiTrieu":1.2}}' (số trong ví dụ là giá của M2.7, thay bằng giá đang trả).
 *   Lượt lỗi hay hết giờ mà nhà cung cấp không báo token thì tiền của nó không đếm được; số lượt ấy in riêng.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { diLuatAi } = require('../lib/tri-thuc/doc-luat-ai.js');
const { tinhUsd } = require('../lib/llm-cost.js');
const GOC = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const CUA = 85; // giây: hạn của /api/classify
const VAI = ['PHIEU', 'DOC', 'SOAT']; const SO_DO = ['luot', 'giay', 'vao', 'ra', 'usd'];
const cong = (ds, f) => ds.reduce((n, x) => n + f(x), 0);
const giay = (ms) => Math.round((ms ?? 0) / 100) / 10;
/** Tiền một lời gọi AI; null khi có phần không tính được. */
const usdCua = (l) => { const ds = l.usage.map(tinhUsd); return ds.includes(null) ? null : cong(ds, (x) => x); };
const trungVi = (ds) => { const s = [...ds].sort((a, b) => a - b); const i = s.length >> 1; return s.length & 1 ? s[i] : (s[i - 1] + s[i]) / 2; };

/** Chạy mỗi món `lan` lần (hết một vòng mọi món rồi mới sang vòng sau). ghi(baoCao) được gọi sau mỗi lần. */
export async function doDiLuat({ ds, lan = 1, tranLuot, tranUsd, hanGiay = 600, ghi = () => {} }) {
  if (![tranLuot, tranUsd].every((x) => Number.isFinite(x) && x > 0)) throw new Error('Thiếu trần: phải có cả --tran-luot và --tran-usd, đều là số lớn hơn 0.');
  const baoCao = { mon: ds.length, lan, tranLuot, tranUsd, dung: null, luot: 0, usd: 0, luotKhongRoTien: 0, tongKet: {}, chay: [] };
  let truoc = { luot: 0, usd: 0 }; let datNhat = 0; // của các lần chạy đã xong; lượt đắt nhất
  const dem = (nhat) => {
    const la = nhat.find((l) => usdCua(l) === null); if (la) baoCao.dung ??= `không tính được tiền của ${la.usage.map((u) => `${u.provider}/${u.model}`).join(', ')}`;
    datNhat = Math.max(datNhat, ...nhat.map((l) => usdCua(l) ?? 0));
    baoCao.luot = truoc.luot + nhat.length; baoCao.usd = truoc.usd + cong(nhat, (l) => usdCua(l) ?? 0);
  };
  const truocLuot = (nhat) => {
    dem(nhat);
    if (baoCao.luot >= tranLuot) baoCao.dung ??= `chạm trần ${tranLuot} lượt`; else if (baoCao.usd + datNhat > tranUsd || baoCao.usd >= tranUsd) baoCao.dung ??= `chạm trần ${tranUsd} USD`;
    if (baoCao.dung) throw Object.assign(new Error(baoCao.dung), { code: 'CHAM_TRAN' });
  };
  for (let l = 1; l <= lan && !baoCao.dung; l += 1) for (const { id, tenHang, nhomUngVien, bangChungWeb } of ds) {
    if (baoCao.dung) break;
    const t0 = Date.now(); const kq = await diLuatAi({ moTaKhach: tenHang, nhomUngVien, bangChungWeb }, { hanChot: t0 + hanGiay * 1000, truocLuot }); const { luot: nhat, soatTrungMoHinh } = kq.ai;
    dem(nhat); truoc = { luot: baoCao.luot, usd: baoCao.usd }; baoCao.luotKhongRoTien += nhat.filter((x) => !x.usage.length).length;
    const token = (k) => cong(nhat.flatMap((x) => x.usage), (u) => Math.max(0, u[k]));
    baoCao.chay.push({ id, lan: l, ketQua: kq.ketQua, ma: kq.ma, maDeXuat: kq.maDeXuat, lyDoDung: kq.lyDoDung, conSong: kq.conSong, soatTrungMoHinh, ...(baoCao.dung ? { cat: true } : {}),
      luot: nhat.length, theoVai: Object.fromEntries(VAI.map((v) => [v, nhat.filter((x) => x.vai === v).length])), giay: giay(Date.now() - t0), vao: token('inputTokens'), ra: token('outputTokens'), usd: cong(nhat, (x) => usdCua(x) ?? 0),
      tungLuot: nhat.map(({ ms, usage, ...x }) => ({ ...x, giay: giay(ms), usage })) });
    const xong = baoCao.chay.filter((c) => !c.cat); // lần bị trần cắt ngang thì không vào thống kê
    if (xong.length) baoCao.tongKet = { soLan: xong.length, quaCua85Giay: xong.filter((c) => c.giay > CUA).length, ...Object.fromEntries(SO_DO.map((k) => [k, { trungVi: trungVi(xong.map((c) => c[k])), caoNhat: Math.max(...xong.map((c) => c[k])) }])) };
    ghi(baoCao);
  }
  return baoCao;
}

async function chinh() {
  const thamSo = Object.fromEntries(process.argv.slice(2).map((a) => /^--([^=]+)=(.*)$/.exec(a)?.slice(1) ?? [a, '']));
  const { ca, ra } = thamSo; if (!ca || !ra) throw new Error('Thiếu --ca hoặc --ra. Cách dùng ở đầu tệp.');
  for (const t of [ca, ra]) if (!path.relative(GOC, path.join(fs.realpathSync(path.dirname(path.resolve(t))), path.basename(t))).startsWith('..')) throw new Error(`${t} nằm trong repo; tên hàng thử không được vào repo công khai.`);
  const ds = fs.readFileSync(ca, 'utf8').split('\n').filter((d) => d.trim()).map((d) => JSON.parse(d));
  const kq = await doDiLuat({ ds, lan: Number(thamSo.lan || 1), tranLuot: Number(thamSo['tran-luot']), tranUsd: Number(thamSo['tran-usd']), hanGiay: Number(thamSo['han-giay'] || 600), ghi: (b) => {
    fs.writeFileSync(ra, JSON.stringify(b, null, 1)); const c = b.chay.at(-1);
    console.log(`${c.id} lần ${c.lan}: ${c.ketQua} ${c.ma ?? c.maDeXuat ?? c.lyDoDung ?? ''}${c.cat ? ' (bị trần cắt ngang)' : ''} | lượt ${c.luot} (${VAI.map((v) => `${v} ${c.theoVai[v]}`).join(', ')}) | ${c.giay} giây | token vào ${c.vao}, ra ${c.ra} | ${c.usd.toFixed(4)} USD${c.soatTrungMoHinh ? ` | không có người soát: trùng mô hình ${c.soatTrungMoHinh}` : ''}`);
  } });
  console.log(`Tổng: ${kq.chay.length} trên ${kq.mon * kq.lan} lần chạy, ${kq.luot} lượt AI, ${kq.usd.toFixed(4)} USD${kq.luotKhongRoTien ? `, ${kq.luotKhongRoTien} lượt không báo token` : ''}.`);
  const t = kq.tongKet; if (t.soLan) console.log(`Trên ${t.soLan} lần trọn vẹn (trung vị / cao nhất): ${SO_DO.map((k) => `${k} ${t[k].trungVi} / ${t[k].caoNhat}`).join('; ')}. Quá ${CUA} giây: ${t.quaCua85Giay}.`);
  if (kq.dung) { console.log(`DỪNG SỚM: ${kq.dung}.`); process.exitCode = 3; }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) chinh().catch((e) => { console.error(e.message); process.exitCode = 2; });
