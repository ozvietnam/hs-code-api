#!/usr/bin/env node
/**
 * So cờ HS_SO_TAY_GIU_LOAI_TRU lúc TẮT và lúc BẬT trên bộ 13 ca công khai (docs/van-hanh/bo-ca-do-co-giu-loai-tru.md).
 *
 * CÓ GỌI LLM THẬT, dùng chung hạn mức với khách: mặc định 13 ca × 2 trạng thái × 3 lượt = 78 lượt, chạy lần lượt từng lượt.
 *
 * Chạy trong một TIẾN TRÌNH RIÊNG, cùng mã và cùng chuỗi mô hình với máy thật. Không mở cổng, không gọi sang dịch vụ đang phục vụ
 * khách; cờ chỉ đổi trong bộ nhớ của chính tiến trình này. Gọi thẳng hàm xử lý của api/classify.js bằng khoá dịch vụ "cong-oz"
 * (đúng đường khách qua Cổng) kèm debug, nên không đọc và không ghi bộ nhớ đệm hay kho đáp án. HS_HO_SO bị đặt "off": phần đó chạy
 * sau khi đã có mã, không đổi mã; tắt để lượt đo không lẫn vào nhật ký chạy bóng của khách và khỏi tốn thêm lượt LLM.
 *
 * Dùng:
 *   node scripts/do-co-giu-loai-tru.mjs --ra=/tmp/co-giu-loai-tru.jsonl            chạy đủ 78 lượt
 *   node scripts/do-co-giu-loai-tru.mjs --ra=/tmp/co-giu-loai-tru.jsonl --tiep     chạy tiếp, chỉ các lượt chưa có hoặc bị lỗi
 *   node scripts/do-co-giu-loai-tru.mjs --ra=/tmp/co-giu-loai-tru.jsonl --chi-tong-ket   không gọi LLM, chỉ in bảng từ tệp đã có
 *   --ca=<tệp>  --lap=<n, mặc định 3>  --gian=<ms, mặc định 3000>  --chi-ca=BP-01,NG-02
 *
 * Tự dừng (mã thoát 3) khi 5 lượt lỗi liên tiếp, để không đốt hạn mức của khách. Không in khoá, không in biến môi trường.
 */
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
export const TEN_CO = 'HS_SO_TAY_GIU_LOAI_TRU';
export const TRANG_THAI = Object.freeze(['TAT', 'BAT']);
const LOI_LIEN_TIEP_TOI_DA = 5;
const gonChu = (s, n) => { const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const so = (s) => String(s || '').replace(/\D/g, '');
const ngu = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function docCa(tep) {
  return readFileSync(tep, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

/** Thứ tự chạy: hai trạng thái của một ca đi liền nhau, đổi bên nào chạy trước theo lượt, để trôi mô hình không nghiêng về một bên. */
export function lichChay(ca, lap) {
  const ra = [];
  for (let l = 1; l <= lap; l += 1) {
    ca.forEach((c, i) => {
      const haiBen = (l + i) % 2 === 0 ? ['BAT', 'TAT'] : ['TAT', 'BAT'];
      for (const t of haiBen) ra.push({ ca: c, trangThai: t, luot: l });
    });
  }
  return ra;
}
export const khoaLuot = (r) => `${r.maCa}|${r.trangThai}|${r.luot}`;

/** Bọc hai hàm của động cơ để GHI số đo, không đổi đầu ra. Phải gọi trước khi nạp api/classify.js. */
export function gheMay({ gates, dongCo }) {
  const may = { goi: null, cho: null, tho: null };
  const gocKhoi = gates.soTayBlock;
  gates.soTayBlock = (h4, opts) => {
    const chu = gocKhoi(h4, opts);
    // Chỉ lượt dựng gói vòng 2 mới truyền `lines` (engine-loop.js#headingBlock).
    if (may.goi && opts && Array.isArray(opts.lines)) {
      const cu = process.env[TEN_CO];
      process.env[TEN_CO] = cu === 'on' ? 'off' : 'on';
      let kia; try { kia = gocKhoi(h4, opts); } finally { process.env[TEN_CO] = cu; }
      may.goi.push({ nhom: String(h4), kyTu: chu ? chu.length : 0, doiChu: chu !== kia });
    }
    return chu;
  };
  const gocClassify = dongCo.classify;
  dongCo.classify = (...a) => {
    const p = Promise.resolve(gocClassify(...a)).then((kq) => { may.tho = kq; return kq; });
    may.cho = p.catch(() => {});
    return p;
  };
  return may;
}

/** Một lượt: đặt cờ, gọi hàm xử lý, đợi động cơ dừng hẳn (lượt quá giờ vẫn chạy ngầm) rồi mới trả, để lượt sau đổi cờ không lẫn. */
export async function motLuot({ handler, may, khoa, viec }) {
  const { ca, trangThai, luot } = viec;
  process.env[TEN_CO] = trangThai === 'BAT' ? 'on' : 'off';
  may.goi = []; may.tho = null; may.cho = null;
  const t0 = Date.now();
  let http = 200; let than = null; let loi = null;
  const res = { statusCode: 200, setHeader() {}, getHeader() {}, status(m) { http = m; this.statusCode = m; return this; }, json(p) { than = p; return this; }, end() { return this; } };
  const req = { method: 'POST', query: {}, url: '/api/classify', headers: { authorization: `Bearer ${khoa}`, 'content-type': 'application/json' }, socket: {}, body: { tenHang: ca.tenHang, debug: true } };
  try { await handler(req, res); } catch (e) { loi = e; }
  const ms = Date.now() - t0;
  if (may.cho) await may.cho;
  const goi = may.goi; may.goi = null;
  const e = (may.tho && may.tho.engine) || {};
  const moHinh = [...new Set([...(e.providers || []), e.provider].filter(Boolean))];
  const maRa = so(than && than.results && than.results[0] && (than.results[0].hs || than.results[0].hsCode)) || null;
  if (!loi && http !== 200) loi = `HTTP ${http} ${(than && (than.trangThai || than.error)) || ''}`;
  if (!loi && !moHinh.length && !maRa) loi = 'không mô hình nào trả lời';
  const nhomGoi = [...new Set(goi.map((g) => g.nhom))];
  return {
    maCa: ca.maCa, loai: ca.loai, trangThai, luot, nhomDung: ca.maDung, nhanSuyTuLuat: Boolean(ca.nhanSuyTuLuat),
    maRa, dung: loi || !maRa ? null : maRa.startsWith(ca.maDung), status: (than && than.status) || null,
    hoi: ((than && than.nextAction && than.nextAction.questions) || []).slice(0, 2).map((q) => gonChu(q.questionVi || q.question || q.fact, 90)).filter(Boolean),
    nhomTrongGoi: nhomGoi, nhomDungTrongGoi: nhomGoi.includes(ca.maDung), kyTuGoi: goi.reduce((s, g) => s + g.kyTu, 0), coDoiChuGoi: goi.some((g) => g.doiChu),
    moHinh, ms, loi: loi ? gonChu(String(loi.message || loi).split(khoa).join('[AN]'), 120) : null,
  };
}

/** Tổng kết theo mục 4 của tài liệu. Thiếu lượt thì ghi CHUA_DU, không suy ra "không hỏng" (L6). */
export function tongKet(ds, lap = 3) {
  const theoCa = new Map();
  for (const r of ds) { if (!theoCa.has(r.maCa)) theoCa.set(r.maCa, []); theoCa.get(r.maCa).push(r); }
  const ca = [...theoCa.entries()].map(([maCa, rs]) => {
    const ben = Object.fromEntries(TRANG_THAI.map((t) => {
      const x = rs.filter((r) => r.trangThai === t).sort((a, b) => a.luot - b.luot);
      const hop = x.filter((r) => !r.loi);
      return [t, { hopLe: hop.length, loi: x.length - hop.length, dung: hop.filter((r) => r.dung === true).length, saiNhom: hop.filter((r) => r.dung === false).length, khongRaMa: hop.filter((r) => r.dung === null).length,
        nhomRa: x.map((r) => (r.loi ? 'lỗi' : (r.maRa || 'không mã').slice(0, 8))), trongGoi: hop.filter((r) => r.nhomDungTrongGoi).length }];
    }));
    const { TAT, BAT } = ben;
    const daSo = (b) => b.dung * 2 > b.hopLe;
    let ketLuan;
    if (TAT.hopLe < lap || BAT.hopLe < lap) ketLuan = 'CHUA_DU';
    else if (daSo(TAT) && !daSo(BAT)) ketLuan = BAT.saiNhom ? 'HONG' : 'MAT_MA'; // MAT_MA: không sai nhóm, nhưng dừng hỏi hoặc không ra mã; người đọc câu hỏi rồi quyết
    else if (!daSo(TAT) && daSo(BAT)) ketLuan = 'TOT_LEN';
    else ketLuan = 'KHONG_DOI';
    return { maCa, loai: rs[0].loai, nhomDung: rs[0].nhomDung, nhanSuyTuLuat: rs[0].nhanSuyTuLuat, ...ben, coTacDong: rs.some((r) => !r.loi && r.coDoiChuGoi), ketLuan };
  }).sort((a, b) => a.maCa.localeCompare(b.maCa));
  const cua = (dk) => { const x = ca.filter(dk); return x.some((c) => c.ketLuan === 'HONG') ? 'KHONG_DAT' : x.some((c) => c.ketLuan === 'MAT_MA') ? 'CAN_NGUOI_XEM' : x.length && x.every((c) => c.ketLuan !== 'CHUA_DU') ? 'DAT' : 'CHUA_DU'; };
  const moHinh = {};
  for (const r of ds) for (const t of TRANG_THAI) if (!r.loi && r.trangThai === t) { const k = `${t} ${r.moHinh.join('+') || '(không rõ)'}`; moHinh[k] = (moHinh[k] || 0) + 1; }
  return { ca, dieuKien1: cua((c) => c.loai === 'NG'), dieuKien2: cua((c) => c.loai !== 'NG'), moHinh, luot: ds.length, loi: ds.filter((r) => r.loi).length };
}

export function inTongKet(tk) {
  const d = ['| Ca | Nhóm đúng | Tắt (các lượt) | Bật (các lượt) | Nhóm đúng có trong gói, tắt / bật | Cờ có đổi chữ gói | Kết luận |', '|---|---|---|---|---|---|---|'];
  for (const c of tk.ca) d.push(`| ${c.maCa}${c.nhanSuyTuLuat ? ' (nhãn suy từ luật)' : ''} | ${c.nhomDung} | ${c.TAT.nhomRa.join(', ')} | ${c.BAT.nhomRa.join(', ')} | ${c.TAT.trongGoi}/${c.TAT.hopLe} · ${c.BAT.trongGoi}/${c.BAT.hopLe} | ${c.coTacDong ? 'có' : 'không'} | ${c.ketLuan} |`);
  d.push('', `Lượt: ${tk.luot}, trong đó lỗi: ${tk.loi}. Điều kiện 1 (ca NG): ${tk.dieuKien1}. Điều kiện 2 (ca BP và DC): ${tk.dieuKien2}. Điều kiện 3 và 4 không đo ở đây.`);
  d.push(`Mô hình đã trả lời: ${Object.entries(tk.moHinh).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'không có'}`);
  return d.join('\n');
}

async function chinh() {
  const args = process.argv.slice(2);
  const opt = (ten, mac) => { const a = args.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : mac; };
  const goc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const tepRa = opt('ra', '');
  if (!tepRa) { console.error('Thiếu --ra=<tệp.jsonl>.'); return 2; }
  const lap = Math.max(1, Number(opt('lap', '3')) || 3);
  const gian = Math.max(0, Number(opt('gian', '3000')) || 0);
  const docRa = () => (existsSync(tepRa) ? docCa(tepRa) : []);
  if (args.includes('--chi-tong-ket')) { console.log(inTongKet(tongKet(docRa(), lap))); return 0; }

  const khoa = String(process.env.HS_SERVICE_TOKENS || '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('cong-oz:')).map((s) => s.slice(8).trim())[0];
  if (!khoa) { console.error('Không thấy khoá dịch vụ "cong-oz" trong HS_SERVICE_TOKENS của tiến trình này.'); return 2; }
  if (process.env.HS_CLASSIFY_ENGINE !== 'loop' || process.env.HS_SO_TAY !== 'full') { console.error('Cần HS_CLASSIFY_ENGINE=loop và HS_SO_TAY=full như máy thật; khác đi thì cờ không có tác dụng.'); return 2; }
  if (existsSync(tepRa) && !args.includes('--tiep')) { console.error('Tệp --ra đã có. Thêm --tiep để chạy tiếp, hoặc đổi tên tệp.'); return 2; }
  process.env.HS_HO_SO = 'off';
  process.chdir(goc);

  const may = gheMay({ gates: require('../lib/so-tay-gates.js'), dongCo: require('../lib/classify.js') });
  const handler = require('../api/classify.js');
  const chi = opt('chi-ca', '').split(',').filter(Boolean);
  const ca = docCa(opt('ca', path.join(goc, 'scripts/ca-do/co-giu-loai-tru-13.jsonl'))).filter((c) => !chi.length || chi.includes(c.maCa));
  const ds = new Map(docRa().filter((r) => !r.loi).map((r) => [khoaLuot(r), r]));
  writeFileSync(tepRa, [...ds.values()].map((r) => `${JSON.stringify(r)}\n`).join(''));
  const viec = lichChay(ca, lap).filter((v) => !ds.has(`${v.ca.maCa}|${v.trangThai}|${v.luot}`));
  console.log(`# ${new Date().toISOString()} | ${viec.length} lượt cần chạy | đã có ${ds.size}`);
  let lienTiep = 0;
  for (const [i, v] of viec.entries()) {
    if (i && gian) await ngu(gian);
    const r = await motLuot({ handler, may, khoa, viec: v });
    ds.set(khoaLuot(r), r);
    appendFileSync(tepRa, `${JSON.stringify(r)}\n`);
    console.log(`${i + 1}/${viec.length} ${r.maCa} ${r.trangThai} lượt ${r.luot} | ${r.maRa || '-'} | đúng: ${r.dung === null ? '-' : r.dung ? 'có' : 'không'} | ${r.status || '-'} | ${r.moHinh.join('+') || '-'} | ${r.ms} ms${r.loi ? ` | LỖI ${r.loi}` : ''}`);
    lienTiep = r.loi ? lienTiep + 1 : 0;
    if (lienTiep >= LOI_LIEN_TIEP_TOI_DA) { console.error(`Dừng: ${lienTiep} lượt lỗi liên tiếp. Chạy tiếp sau bằng --tiep.`); console.log(inTongKet(tongKet([...ds.values()], lap))); return 3; }
  }
  console.log(inTongKet(tongKet([...ds.values()], lap)));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) chinh().then((m) => process.exit(m), (e) => { console.error(gonChu(e && e.message, 200)); process.exit(1); });
