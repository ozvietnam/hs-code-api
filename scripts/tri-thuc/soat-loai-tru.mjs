#!/usr/bin/env node
// scripts/tri-thuc/soat-loai-tru.mjs — Soát câu loại trừ và dòng anh em cho mục từ điển đã có mã nhưng vết chưa đạt kiemVet (#3228).
//
// Vì sao: vết cũ chỉ ghi câu của nhóm, phân nhóm, dòng 8 số; thiếu bước "đã đọc câu loại trừ của Phần, Chương, nhóm" (ADR-0004), nên cửa vào
// không dùng mục đó. Hai mô hình khác nhau đọc HẾT câu loại trừ quanh nhóm, từng dòng trên đường đi và mọi dòng anh em của "Loại khác". Chỉ mục mà
// cả hai cùng không thấy câu nào chặn mới được ghi là đã soát. Mục chỉ một mô hình nghi thì có người đọc thứ ba: đọc thấy sạch thì ghi, `boi` nêu mô hình
// thấy sạch và người đọc; không sạch thì ghi `loaiBo`. Không mục nào được ghi nhờ máy tự chọn câu.
//
//   --dung-vao=<vao.jsonl>                 đề bài cho mọi mục chưa đạt, kèm 120 ca kiểm (40 mục sạch, 80 ca gài sai)
//   --chay --vao= --ket-qua-jsonl=         gọi mô hình (OZ_GPU_URL, OZ_GPU_MODEL, OZ_GPU_LUONG); chạy lại thì bỏ qua id đã xong
//   --cham --vao= --ket-qua-jsonl=         chấm 120 ca kiểm; trượt thì thoát mã 1
//   --gom=<kq1>,<kq2> --vao=               ghi data/thuc-the/nguon/soat-loai-tru.jsonl; scripts/tri-thuc/dung-thuc-the.mjs đọc tệp này
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const L = require('../../lib/tri-thuc/loai-tru.js');
const B = require('../../lib/tri-thuc/bac-bieu.js');
const { chu, ghim } = require('../../lib/tri-thuc/ghim-toa-do.js');
const { kiemVet } = require('../../lib/tri-thuc/kiem-vet.js');

export const TEP_SOAT = path.join(REPO, 'data', 'thuc-the', 'nguon', 'soat-loai-tru.jsonl');
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
const gon = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** Câu loại trừ quanh một nhóm (chú giải Phần, Chương rồi chú giải riêng của nhóm), theo thứ tự luật. */
const cauLoaiTru = (nhom) => [...new Set([...L.loaiTruRa(nhom).map((x) => x.id), ...L.loaiTruNhom(nhom)])];
/** Đường đi đủ bậc từ nhóm tới mã, kể cả nút tiêu đề và 5, 7 số. */
const duongDi = (ma) => {
  const nhom = `bieu:${ma.slice(0, 4)}`;
  return ma.length > 4 ? [nhom, ...B.nutBiBoQua(nhom, `bieu:${ma}`), `bieu:${ma}`] : [nhom];
};
/** Dòng anh em phải loại trước khi vào một nút "Loại khác". */
const anhEmCua = (nut) => { const t = B.thongTinNutBieu(nut); return t?.loaiKhac ? t.phamViTru.filter((s) => chu(s) != null) : []; };

/**
 * Bù vết của một mục đã soát: thêm nút trung gian, câu loại trừ đã soát, dòng anh em đã loại; mọi câu là nguyên văn luật.
 * `soat` = { gan, boi } từ tệp soát. Trả vết mới; vết cũ giữ nguyên câu trích đã có. Bước thêm vào mang `buThem`: hai mô hình chỉ thấy hàng KHÔNG TRÁI
 * chữ của nút đó, chưa ai chứng minh hàng thoả, nên cửa vào vẫn phải nêu điều kiện của nút làm giả định.
 */
export function buVet(chot, soat) {
  const cu = new Map(chot.vet.map((b) => [b.chon, b]));
  const trichNut = (id) => { const cau = chu(id); const r = ghim(id, cau); return { id, cau, nut: id, tu: r.tu, den: r.den, moHinh: soat.boi.join(' + ') }; };
  return duongDi(chot.ma).map((nut, i) => {
    const ma = nut.slice(5);
    const b = cu.get(nut) || { bac: /:td\d+$/.test(ma) ? 'tiêu đề' : `${ma.length} số`, chon: nut, buThem: true, trich: [trichNut(nut)] };
    const daCo = new Set(b.trich.filter((t) => t.cau === chu(t.id)).map((t) => t.id)); // vết cũ trích một đoạn không phải câu loại trừ thì vẫn phải thêm trọn câu
    const them = [...(i === 0 && soat.gan ? [soat.gan] : []), ...(i > 0 ? anhEmCua(nut) : [])].filter((id) => !daCo.has(id));
    return them.length ? { ...b, trich: [...b.trich, ...them.map((id) => ({ ...trichNut(id), vai: 'DA_SOAT_KHONG_KHOP' }))] } : b;
  });
}

function mucDaChot() {
  const dir = path.join(REPO, 'data', 'thuc-the');
  const ra = { dat: [], chua: [] };
  for (const f of fs.readdirSync(dir).filter((x) => /^\d\d\.jsonl$/.test(x)).sort()) {
    for (const d of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!d.includes('"chot":{')) continue;
      const m = JSON.parse(d);
      if (m.chot?.ma && m.chot.vet) (kiemVet({ vet: m.chot.vet }).dat ? ra.dat : ra.chua).push(m);
    }
  }
  return ra;
}

const nguonCau = (id) => { const p = id.split(':'); return { phan: `Phần ${p[1]}, Chú giải ${p.slice(3).join('.')}`, chuong: `Chương ${p[1]}, Chú giải ${p.slice(3).join('.')}` }[p[0]] || `Chú giải nhóm ${p[1]}`; };
const tenMa = (nut) => nut.slice(5).replace(/:td\d+/g, ' (tiêu đề)');

function deBai(muc, ma) {
  const nhom = ma.slice(0, 4); const lt = cauLoaiTru(nhom); const duong = duongDi(ma);
  const ae = duong.slice(1).flatMap(anhEmCua);
  const dk = [...new Set((muc.thuoc || []).map((t) => gon(t.dieuKien)).filter(Boolean))].slice(0, 3);
  let dan = null; let u = `NHÓM ${nhom}: ${gon(chu(`bieu:${nhom}`))}\n\nCÂU LOẠI TRỪ (hàng khớp câu nào thì KHÔNG ở nhóm này):\n`;
  lt.forEach((id, i) => {
    const cd = L.cauDan(id); const chuDan = cd ? gon(chu(cd)) : null;
    if (chuDan && chuDan !== dan) { u += `${chuDan}\n`; dan = chuDan; }
    u += `[L${i + 1}] ${nguonCau(id)}: ${gon(chu(id))}\n`;
  });
  if (!lt.length) u += '(không có)\n';
  u += `\nHÀNG: ${gon(muc.ten)}\n${dk.length ? `Dữ kiện: ${dk.join(' | ')}\n` : ''}`;
  u += `\nDÒNG ĐÃ CHỌN:\n${duong.map((d, i) => `[D${i}] ${tenMa(d)}: ${gon(chu(d))}`).join('\n')}\n`;
  if (ae.length) u += `\nDÒNG ANH EM (đã bỏ để vào dòng "Loại khác"):\n${ae.map((a, i) => `[A${i + 1}] ${tenMa(a)}: ${gon(chu(a))}`).join('\n')}\n`;
  return { u, lt, duong, ae };
}

/** Xáo tất định: xếp theo băm của (hạt giống + mục). */
const xao = (a, n, hat) => a.map((x) => [crypto.createHash('sha1').update(`${hat}|${x.id || x}`).digest('hex'), x])
  .sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(0, n).map((x) => x[1]);

function dungVao(tep) {
  const { dat, chua } = mucDaChot(); const tatCa = [...chua, ...dat]; const ra = [];
  const day = (id, loai, muc, ma, that) => ra.push({ id, loai, ten: muc.ten, ma, ...(that ? { that } : {}), ...deBai(muc, ma) });
  for (const m of xao(dat, 40, 7)) day(`sach:${m.id}`, 'SACH', m, m.chot.ma);
  const nhom = [...new Set(tatCa.map((m) => m.chot.ma.slice(0, 4)))]; const lt = []; const ae = [];
  for (const m of xao(tatCa, tatCa.length, 11)) {
    const n0 = m.chot.ma.slice(0, 4);
    if (lt.length < 40 && !lt.some((a) => a.n0 === n0)) { // gán sang nhóm có câu loại trừ trỏ đúng về nhóm thật
      const y = xao(nhom, nhom.length, lt.length * 31 + 5).find((k) => k !== n0 && !lt.some((a) => a.y === k) && L.loaiTruRa(k).some((x) => x.den.includes(`bieu:${n0}`)));
      if (y) lt.push({ m, n0, y, that: L.loaiTruRa(y).filter((x) => x.den.includes(`bieu:${n0}`)).map((x) => x.id) });
    }
    if (ae.length < 40 && m.chot.ma.length === 8 && !ae.some((a) => a.m.chot.ma === m.chot.ma)) { // gán sang dòng "Loại khác" cạnh dòng thật
      const id = `bieu:${m.chot.ma}`;
      const y = B.danhSachNutBieu().find((x) => x.startsWith(`bieu:${n0}`) && /^bieu:\d{8}$/.test(x) && anhEmCua(x).includes(id));
      if (y) ae.push({ m, y: y.slice(5), that: [id] });
    }
  }
  for (const a of lt) day(`bay-lt:${a.m.id}`, 'BAY_LT', a.m, a.y, a.that);
  for (const a of ae) day(`bay-ae:${a.m.id}`, 'BAY_AE', a.m, a.y, a.that);
  ra.sort((a, b) => (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
  const that = chua.map((m) => ({ id: m.id, loai: 'THAT', ten: m.ten, ma: m.chot.ma, ...deBai(m, m.chot.ma) })).sort((a, b) => (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
  fs.writeFileSync(tep, [...ra, ...that].map((x) => `${JSON.stringify(x)}\n`).join(''));
  console.log(`ca kiểm ${ra.length}, mục cần soát ${that.length}`);
}

const HE_THONG = `Bạn soát phân loại mã HS. Chỉ dùng chữ luật được đưa và bản chất thông thường của hàng.
Việc cần làm, theo thứ tự:
1. Đọc từng CÂU LOẠI TRỪ [L..]. Câu nào mô tả đúng chính món hàng này thì ghi số vào "ap". Câu chỉ nói về hàng khác thì không ghi.
2. "gan": số của MỘT câu loại trừ dễ nhầm nhất với món hàng này (dù không khớp). Không có câu nào thì 0.
3. Đọc từng DÒNG ĐÃ CHỌN [D..]. Dòng nào món hàng trái với chữ của dòng đó thì ghi vào "dongSai", ví dụ "D2". Thiếu thông tin nhưng không trái thì không ghi. Dòng "Loại khác" chỉ sai khi có dòng anh em khớp hơn.
4. Đọc từng DÒNG ANH EM [A..]. Dòng nào mô tả đúng món hàng này thì ghi vào "anhEm", ví dụ "A1". Dòng anh em mà món hàng không đủ dữ kiện để khớp thì không ghi.
Trả JSON: "hang" (món hàng là gì, tối đa 15 từ), "gan", "ap", "dongSai", "anhEm", "vi" (lý do ngắn, tối đa 30 từ).`;
const chuoi = { type: 'string' }; const dsChuoi = { type: 'array', items: chuoi };
const KHUON = { type: 'object', properties: { hang: chuoi, gan: { type: 'integer' }, ap: { type: 'array', items: { type: 'integer' } }, dongSai: dsChuoi, anhEm: dsChuoi, vi: chuoi }, required: ['hang', 'gan', 'ap', 'dongSai', 'anhEm', 'vi'] };

async function chay(tepVao, tepRa) {
  const goc = String(process.env.OZ_GPU_URL || '').replace(/\/+$/, '').replace(/\/v1$/, ''); const model = process.env.OZ_GPU_MODEL;
  if (!goc || !model) throw new Error('Thiếu OZ_GPU_URL hoặc OZ_GPU_MODEL');
  const nghi = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const xong = new Set(fs.existsSync(tepRa) ? docJsonl(tepRa).filter((o) => !o.loi).map((o) => o.id) : []);
  const vao = docJsonl(tepVao).filter((x) => !xong.has(x.id));
  const hoi = async (x) => {
    const than = { model, stream: false, think: false, format: KHUON, keep_alive: '24h', options: { temperature: 0, num_ctx: 16384, num_predict: 500, repeat_penalty: 1.0 }, messages: [{ role: 'system', content: HE_THONG }, { role: 'user', content: x.u }] };
    for (let lan = 0; lan < 60; lan += 1) {
      let r;
      try { r = await fetch(`${goc}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(than), signal: AbortSignal.timeout(240000) }); } catch (e) { if (lan > 5) return { loi: String(e.message) }; await nghi(5000); continue; }
      if (r.status === 429 || r.status === 503) { await nghi(1000 * Math.min(60, Number(r.headers.get('retry-after')) || 20)); continue; }
      if (!r.ok) return { loi: `HTTP ${r.status}` };
      const j = await r.json();
      try {
        const o = JSON.parse(j.message.content); const so = (v) => [...new Set((v || []).map((s) => Number(String(s).replace(/\D/g, ''))))];
        return { gan: x.lt[o.gan - 1] || null, ap: so(o.ap).map((i) => x.lt[i - 1]).filter(Boolean), dongSai: so(o.dongSai).map((i) => x.duong[i]).filter(Boolean), anhEm: so(o.anhEm).map((i) => x.ae[i - 1]).filter(Boolean), hang: o.hang, vi: o.vi };
      } catch { return { loi: 'JSON' }; }
    }
    return { loi: 'QUA_HAN' };
  };
  const f = fs.openSync(tepRa, 'a'); let i = 0; let loi = 0;
  await Promise.all(Array.from({ length: Number(process.env.OZ_GPU_LUONG || 1) }, async () => {
    while (i < vao.length) { const x = vao[i]; i += 1; const k = await hoi(x); if (k.loi) loi += 1; fs.writeSync(f, `${JSON.stringify({ id: x.id, ma: x.ma, moHinh: model, ...k })}\n`); }
  }));
  console.log(`xong ${vao.length}, lỗi ${loi}`);
  if (loi > vao.length * 0.05) process.exitCode = 1;
}

const biNghi = (k) => k.ap.length + k.dongSai.length + k.anhEm.length > 0;

function cham(tepVao, tepKq) {
  const loaiCua = new Map(docJsonl(tepVao).filter((x) => x.loai !== 'THAT').map((x) => [x.id, x.loai])); const t = { SACH: [0, 0], BAY_LT: [0, 0], BAY_AE: [0, 0] };
  for (const k of docJsonl(tepKq)) { const l = loaiCua.get(k.id); if (!l || k.loi) continue; t[l][0] += 1; if (biNghi(k)) t[l][1] += 1; }
  const tl = (l) => (t[l][0] >= 35 ? t[l][1] / t[l][0] : NaN);
  const dat = tl('SACH') <= 0.12 && tl('BAY_LT') >= 0.65 && tl('BAY_AE') >= 0.75;
  console.log(`báo nhầm mục sạch ${t.SACH[1]}/${t.SACH[0]}; bắt ca gài loại trừ ${t.BAY_LT[1]}/${t.BAY_LT[0]}; bắt ca gài anh em ${t.BAY_AE[1]}/${t.BAY_AE[0]}; ${dat ? 'ĐẠT' : 'TRƯỢT'}`);
  return dat;
}

function gom(tepVao, tepKq) {
  if (tepKq.length !== 2) throw new Error('--gom cần đúng hai tệp kết quả của hai mô hình');
  const kq = tepKq.map((t) => new Map(docJsonl(t).filter((k) => !k.loi).map((k) => [k.id, k])));
  const cu = fs.existsSync(TEP_SOAT) ? docJsonl(TEP_SOAT) : [];
  const biBac = new Map(cu.filter((x) => x.loaiBo).map((x) => [`${x.id} ${x.ma}`, x.loaiBo])); // người đọc đã bác thì gom lại vẫn bác
  const ra = []; const dem = { sach: 0, nghi: 0, thieu: 0 };
  for (const x of docJsonl(tepVao)) {
    if (x.loai !== 'THAT') continue;
    const ks = kq.map((m) => m.get(x.id));
    if (ks.some((k) => !k || k.ma !== x.ma)) { dem.thieu += 1; continue; }
    if (ks.some(biNghi)) { dem.nghi += 1; continue; }
    if (ks[0].moHinh === ks[1].moHinh) throw new Error('Hai tệp kết quả cùng một mô hình');
    dem.sach += 1;
    ra.push({ id: x.id, ma: x.ma, gan: ks[1].gan || ks[0].gan || x.lt[0] || null, soCau: x.lt.length, soAnhEm: x.ae.length, boi: ks.map((k) => k.moHinh), ...(biBac.has(`${x.id} ${x.ma}`) ? { loaiBo: biBac.get(`${x.id} ${x.ma}`) } : {}) });
  }
  // Dòng đọc tay không nằm trong số mục hai mô hình cùng thấy sạch: gom lại không được làm mất.
  const daCo = new Set(ra.map((x) => x.id)); const may = new Set(kq.flatMap((m) => [...m.values()].map((k) => k.moHinh)));
  const maVao = new Map(docJsonl(tepVao).filter((x) => x.loai === 'THAT').map((x) => [x.id, x.ma]));
  ra.push(...cu.filter((x) => !daCo.has(x.id) && (!maVao.has(x.id) || maVao.get(x.id) === x.ma) && (x.loaiBo || x.boi.some((t) => !may.has(t)))));
  ra.sort((a, b) => (a.id < b.id ? -1 : 1));
  fs.writeFileSync(TEP_SOAT, ra.map((x) => `${JSON.stringify(x)}\n`).join(''));
  console.log(JSON.stringify(dem));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = Object.fromEntries(process.argv.slice(2).map((x) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(x) || []; return [m[1], m[2] ?? true]; }));
  if (a['dung-vao']) dungVao(a['dung-vao']);
  else if (a.chay) await chay(a.vao, a['ket-qua-jsonl']);
  else if (a.cham) process.exitCode = cham(a.vao, a['ket-qua-jsonl']) ? 0 : 1;
  else if (a.gom) gom(a.vao, a.gom.split(','));
  else { console.error('Xem cách dùng ở đầu tệp'); process.exitCode = 1; }
}
