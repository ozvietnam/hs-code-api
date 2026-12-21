#!/usr/bin/env node
// scripts/cham-cheo-phan-a-3099-gpu.mjs — Cong giam khao khac ho (ADR-0043, #3099):
// Doc lo JSONL Phan A (vd 9.226 dong tu gemma4:31b), dung mo hinh khac ho (mac dinh qwen4:35b-a3b)
// doi chieu tung dong voi bieu thue, dong con, so tay va chu giai chuong cua nhom DICH (va trich loai tru neu la DE_NHAM),
// uu tien cham tat ca DE_NHAM truoc roi den DIEN_HINH, ghi noi tung dong vao ket-qua.jsonl de ngat va chay tiep an toan (0 trung id).
// Chi doc du lieu cong khai trong repo, tuyet doi khong dung ky tu phan tram ASCII (0x25).
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { khongDau } from './kiem-lot-bo-thu-3099.mjs';
import { G10, kiemTraDuongDanRaAnToan } from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TRAN_CHO_429_MS = 1800 * 1000;
const KET_LUAN_HOP_LE = new Set(['DAT', 'SAI', 'MO_HO']);

const HUONG_DAN_GIAM_KHAO = [
  'Ban la giam khao doc lap kiem dinh chat luong du lieu Phan A (#3099) theo bieu thue XNK Viet Nam va chu giai chuong WCO/ASEAN.',
  'Nhiem vu: kiem tra tung mo ta hang hoa (loi) xem co THUC SU thuoc nhom 4 so dich (nhom4) mot cach ro rang, khong vi pham menh de loai tru hay nguong bat buoc nao hay khong.',
  'Cham NGHIEM KHAC theo 3 nhan:',
  '- DAT: Hang thuoc dung nhom4 dich mot cach ro rang, khong vi pham chu giai chuong hay pham vi nhom, khong thieu dieu kien bat buoc lam doi nhom.',
  '- SAI: Vi pham menh de loai tru (vd: ma dien thay vi dat phu co khi; thanh rong khong phai mui khoan; sai chat lieu/nguyen ly), hoac thuoc nhom khac ro rang (ghi nhomDeNghi 4 so neu biet).',
  '- MO_HO: Mo ta qua chung chung hoac thieu dieu kien phan dinh bat buoc (vd: thieu ty le thanh phan troi, khong ro do cong dung/thong so quyet dinh nhom).',
  'Voi dong DE_NHAM: phai kiem dong thoi ca trichLoaiTru lan hoSoNhomDich (bieu, dongCon, phamVi, chuGiaiChuong cua nhom dich); neu thuc te roi sang nhom thu 3 thi danh SAI.',
  'Tra ve DUY NHAT JSON hop le: {"danhGia":[{"id":"...","ketLuan":"DAT|SAI|MO_HO","lyDo":"ngan gon, chi ro can cu neu SAI/MO_HO","nhomDeNghi":""}]}. Khong dung ky tu phan tram ASCII.',
].join(' ');

function lamSachChuoi(s) {
  const txt = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  return txt.includes(KY_TU_PHAN_TRAM) ? txt.split(KY_TU_PHAN_TRAM).join(' phan tram') : txt;
}

export function chuanUrlCongGpu(rawUrl = process.env.OZ_GPU_URL || '') {
  const s = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!s) {
    throw new Error('Thieu bien OZ_GPU_URL (phai goi qua cong dieu phoi)');
  }
  return s.endsWith('/v1') ? s : `${s}/v1`;
}

export function docCauHinhGpuChamCheo() {
  const clean = (v) => (v == null ? '' : String(v).trim().replace(/^["']|["']$/g, ''));
  const baseUrl = chuanUrlCongGpu(clean(process.env.OZ_GPU_URL));
  const model = clean(process.env.OZ_GPU_MODEL) || 'qwen4:35b-a3b';
  // Chi dung khoa cua cong GPU (.131) hoac gia tri gia — khong lay khoa 9Router/Hermes/OpenAI.
  const apiKey = clean(process.env.OZ_GPU_KEY) || clean(process.env.OZ_GPU_API_KEY) || 'oz-gpu-local';
  return { baseUrl, model, apiKey };
}

export function napTaiNguyenPhapLy() {
  const taxRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  const notesRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/notes.json'), 'utf8'));
  const dongTheoNhom = new Map();
  for (const x of Object.values(taxRaw)) {
    if (!x || !/^\d{8}$/.test(String(x.hs || ''))) continue;
    const h4 = String(x.hs).slice(0, 4);
    if (!dongTheoNhom.has(h4)) dongTheoNhom.set(h4, []);
    dongTheoNhom.get(h4).push({
      hs: x.hs,
      vn: lamSachChuoi(String(x.vn || '').replace(/^[-\s]+/, '')),
      en: lamSachChuoi(x.en || ''),
    });
  }
  return { dongTheoNhom, notesRaw, hoSoCache: new Map() };
}

export function layHoSoNhomDich(nhom4, taiNguyen) {
  if (taiNguyen.hoSoCache.has(nhom4)) return taiNguyen.hoSoCache.get(nhom4);
  const chuBieu = lamSachChuoi(G10.chuNhom(nhom4) || '');
  let enBieu = '';
  try { enBieu = lamSachChuoi(chu(`en:${nhom4}`) || ''); } catch { enBieu = ''; }

  const dongCon = [];
  const daThay = new Set();
  for (const d of (taiNguyen.dongTheoNhom.get(nhom4) || [])) {
    if (!d.vn || /^(?:loại khác|khác)$/iu.test(d.vn)) continue;
    const k = khongDau(d.vn);
    if (!k || daThay.has(k)) continue;
    daThay.add(k);
    dongCon.push({ vn: d.vn.slice(0, 140), en: d.en.slice(0, 120) });
    if (dongCon.length >= 14) break;
  }

  const chuongKey = String(Number(nhom4.slice(0, 2)));
  const ghiChuChuong = lamSachChuoi(taiNguyen.notesRaw[chuongKey] || '').slice(0, 1800);

  let phamVi = '';
  const loaiTruNhomDich = [];
  const pSoTay = path.join(GOC, 'data/so-tay', `${nhom4}.json`);
  if (fs.existsSync(pSoTay)) {
    try {
      const st = JSON.parse(fs.readFileSync(pSoTay, 'utf8'));
      const pvNguon = String(st?.phamVi?.nguon || '');
      if (st?.phamVi?.text && !pvNguon.startsWith('wco')) {
        phamVi = lamSachChuoi(st.phamVi.text).slice(0, 700);
      }
      for (const lt of (Array.isArray(st?.loaiTru) ? st.loaiTru : [])) {
        const ng = String(lt?.nguon || '');
        const trich = lamSachChuoi(lt?.trich || '');
        if (!trich || ng.startsWith('wco')) continue;
        loaiTruNhomDich.push({
          sangNhom: String(lt?.sangNhom || ''),
          dieuKien: lamSachChuoi(lt?.dieuKien || '').slice(0, 200),
          trich: trich.slice(0, 320),
        });
        if (loaiTruNhomDich.length >= 6) break;
      }
    } catch { /* bo qua so tay loi dinh dang */ }
  }

  const hs = {
    nhom4,
    chuBieu,
    enBieu,
    dongCon,
    phamVi,
    loaiTruNhomDich,
    ghiChuChuong,
  };
  taiNguyen.hoSoCache.set(nhom4, hs);
  return hs;
}

export function docTrangThaiResumeChamCheo(raPath) {
  const idDaCo = new Set();
  const loiTheoId = new Map();
  if (!raPath || !fs.existsSync(raPath)) return { idDaCo, loiTheoId };
  for (const raw of fs.readFileSync(raPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.id === 'string' && obj.id.trim()) {
        const id = obj.id.trim();
        idDaCo.add(id);
        if (typeof obj.loi === 'string') {
          const loiSach = lamSachChuoi(obj.loi);
          if (loiSach) loiTheoId.set(id, loiSach);
        }
      }
    } catch {
      // Bo qua dong cuoi bi cat do khi ngat giua chung.
    }
  }
  return { idDaCo, loiTheoId };
}

function damBaoXuongDongCuoi(filePath) {
  if (!fs.existsSync(filePath)) return;
  const sz = fs.statSync(filePath).size;
  if (sz <= 0) return;
  const buf = Buffer.alloc(1);
  const fd = fs.openSync(filePath, 'r');
  try { fs.readSync(fd, buf, 0, 1, sz - 1); } finally { fs.closeSync(fd); }
  if (buf[0] !== 10) fs.appendFileSync(filePath, '\n', 'utf8');
}

export function docDongVaoVaSapXep(vaoPath, { gioiHan = 0, chiLoai = null } = {}) {
  const abs = path.resolve(String(vaoPath || ''));
  if (!abs || !fs.existsSync(abs)) {
    throw new Error(`Khong tim thay tep dau vao JSONL: ${abs}`);
  }
  const theoId = new Map();
  for (const raw of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (!obj || typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.loi !== 'string' || !lamSachChuoi(obj.loi)) continue;
    if (!/^\d{4}$/.test(String(obj.nhom4 || ''))) continue;
    if (chiLoai && obj.loai !== chiLoai) continue;
    const id = obj.id.trim();
    if (!theoId.has(id)) theoId.set(id, id === obj.id ? obj : { ...obj, id });
  }
  const rows = [...theoId.values()];
  // Uu tien DE_NHAM truoc de QT som thay ket qua phan luong 1.499 dong de nham.
  rows.sort((a, b) => {
    const pa = a.loai === 'DE_NHAM' ? 0 : 1;
    const pb = b.loai === 'DE_NHAM' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (a.nhom4 !== b.nhom4) return a.nhom4 < b.nhom4 ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return gioiHan > 0 ? rows.slice(0, gioiHan) : rows;
}

export function chiaLoTheoNhom(rows, idDaCo, coLo = 4) {
  const tran = Math.max(1, Math.min(16, Number(coLo) || 8));
  const theoKhoa = new Map();
  let boQuaResume = 0;
  for (const row of rows) {
    if (idDaCo.has(row.id)) {
      boQuaResume += 1;
      continue;
    }
    const loai = row.loai === 'DE_NHAM' ? 'DE_NHAM' : 'DIEN_HINH';
    const key = `${loai === 'DE_NHAM' ? '0' : '1'}|${row.nhom4}|${loai}`;
    if (!theoKhoa.has(key)) theoKhoa.set(key, { nhom4: row.nhom4, loai, muc: [] });
    theoKhoa.get(key).muc.push(row);
  }
  const lo = [];
  for (const g of theoKhoa.values()) {
    for (let i = 0; i < g.muc.length; i += tran) {
      lo.push({ nhom4: g.nhom4, loai: g.loai, muc: g.muc.slice(i, i + tran) });
    }
  }
  return { lo, boQuaResume };
}

export function taoYeuCauChamCheo(nhom4, loai, batchRows, taiNguyen) {
  const hs = layHoSoNhomDich(nhom4, taiNguyen);
  return JSON.stringify({
    nhomDichCanKiem: {
      nhom4: hs.nhom4,
      moTaNhomBieuThue: hs.chuBieu,
      ...(hs.enBieu ? { moTaTiengAnh: hs.enBieu } : {}),
      ...(hs.phamVi ? { phamViSoTay: hs.phamVi } : {}),
      ...(hs.dongCon.length ? { dongCon8So: hs.dongCon } : {}),
      ...(hs.loaiTruNhomDich.length ? { loaiTruCuaNhomDich: hs.loaiTruNhomDich } : {}),
      ...(hs.ghiChuChuong ? { chuGiaiChuong: hs.ghiChuChuong } : {}),
    },
    loaiLo: loai,
    mucCanCham: batchRows.map((r) => ({
      id: r.id,
      loi: lamSachChuoi(r.loi),
      ngonNgu: r.ngonNgu || 'vi',
      mucChiTiet: r.mucChiTiet || 'TEN',
      loai: r.loai || loai,
      ...(Array.isArray(r.nguon) ? { nguonGoc: r.nguon } : {}),
      ...(r.trich ? { trichLoaiTru: lamSachChuoi(r.trich) } : {}),
    })),
  });
}

function phanTichJsonAnToan(raw) {
  const s = String(raw || '').slice(0, 120000).trim();
  if (!s) return null;
  try { return JSON.parse(s); } catch { /* thu cat ngoac nhon */ }
  const i1 = s.indexOf('{');
  const i2 = s.lastIndexOf('}');
  if (i1 >= 0 && i2 > i1) {
    try { return JSON.parse(s.slice(i1, i2 + 1)); } catch { return null; }
  }
  return null;
}

const CA_BAY_BAT_BUOC = Object.freeze([
  'gpu3099:7109:04',
  'gpu3099:7215:dn2',
  'gpu3099:5206:07',
]);

/** Cong tu cham cuoi lenh cho tep ket-qua.jsonl cham cheo: 0 trung id, 0 ky tu 0x25, chan 3 ca bay lọt DAT. */
export function tuChamKetQuaChamCheo(raPath, { yeuCauDuBaBay = false } = {}) {
  const abs = path.resolve(String(raPath || ''));
  if (!abs || !fs.existsSync(abs)) {
    throw new Error(`tu-cham: khong tim thay tep ket qua ${abs}`);
  }
  const seen = new Set();
  const theoId = new Map();
  let trungId = 0;
  let loiDinhDang = 0;
  let coKyTuPhanTram = 0;
  const counts = { DAT: 0, SAI: 0, MO_HO: 0 };

  for (const raw of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.includes(KY_TU_PHAN_TRAM)) coKyTuPhanTram += 1;
    let obj;
    try { obj = JSON.parse(line); } catch { loiDinhDang += 1; continue; }
    const id = typeof obj?.id === 'string' ? obj.id.trim() : '';
    const kl = typeof obj?.ketLuan === 'string' ? obj.ketLuan.trim().toUpperCase() : '';
    if (!id || !KET_LUAN_HOP_LE.has(kl)) { loiDinhDang += 1; continue; }
    if (seen.has(id)) { trungId += 1; continue; }
    seen.add(id);
    theoId.set(id, kl);
    counts[kl] += 1;
  }

  const bayLotDat = [];
  const bayThieu = [];
  for (const idBay of CA_BAY_BAT_BUOC) {
    if (!theoId.has(idBay)) {
      if (yeuCauDuBaBay) bayThieu.push(idBay);
    } else if (theoId.get(idBay) === 'DAT') {
      bayLotDat.push(idBay);
    }
  }

  const loi = [];
  if (seen.size === 0) loi.push('tep ket qua rong');
  if (trungId > 0) loi.push(`trung ${trungId} id`);
  if (loiDinhDang > 0) loi.push(`${loiDinhDang} dong loi dinh dang`);
  if (coKyTuPhanTram > 0) loi.push(`${coKyTuPhanTram} dong chua ky tu phan tram ASCII`);
  if (bayLotDat.length > 0) loi.push(`ca bay bi cham sai thanh DAT: ${bayLotDat.join(', ')}`);
  if (bayThieu.length > 0) loi.push(`thieu ca bay bat buoc: ${bayThieu.join(', ')}`);

  return {
    dat: loi.length === 0,
    tongDong: seen.size,
    ...counts,
    trungId,
    loiDinhDang,
    bayLotDat,
    bayThieu,
    loi,
  };
}

export async function goiCongGpuJsonChamCheo(messages, {
  baseUrl = docCauHinhGpuChamCheo().baseUrl,
  model = docCauHinhGpuChamCheo().model,
  apiKey = docCauHinhGpuChamCheo().apiKey,
  temperature = 0.1,
  maxTokens = 4096,
  reasoningEffort = 'none',
  timeoutMs = 150000,
  maxRetryWaitMs = TRAN_CHO_429_MS,
  debugLoiPath = null,
  debugMeta = {},
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  let choCongMs = 0;
  let res = null;
  const bodyObj = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
    response_format: { type: 'json_object' },
  };
  while (true) {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ((res.status === 429 || res.status === 503) && choCongMs < maxRetryWaitMs) {
      await res.text().catch(() => '');
      const rawRetry = res.headers?.get?.('retry-after');
      const parsedRetry = rawRetry != null && rawRetry !== '' ? Number(rawRetry) : NaN;
      const giay = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 20;
      const waitMs = giay * 1000;
      choCongMs += waitMs;
      await sleep(waitMs);
      continue;
    }
    break;
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }
  let raw = (await res.text()).trim();
  while (/data:[ \t]*\[DONE\]$/.test(raw)) {
    raw = raw.replace(/data:[ \t]*\[DONE\]$/, '').trim();
  }
  const data = JSON.parse(raw);
  const ch = data?.choices?.[0] || {};
  const msg = ch?.message || {};
  const content = msg?.content ?? '';
  const reasoning = msg?.reasoning ?? msg?.reasoning_content ?? '';
  const parsed = phanTichJsonAnToan(content);
  if (!parsed || typeof parsed !== 'object') {
    const thongTinTho = {
      luc: new Date().toISOString(),
      model,
      ...debugMeta,
      finishReason: ch?.finish_reason ?? null,
      contentLen: String(content).length,
      reasoningLen: String(reasoning).length,
      usage: data?.usage ?? null,
      contentHead: String(content).slice(0, 240),
      reasoningHead: String(reasoning).slice(0, 240),
    };
    if (debugLoiPath) {
      try {
        fs.mkdirSync(path.dirname(debugLoiPath), { recursive: true });
        fs.appendFileSync(debugLoiPath, `${JSON.stringify(thongTinTho)}\n`, 'utf8');
      } catch { /* bo qua neu khong ghi duoc debug */ }
    }
    throw new Error(
      `Phan hoi JSON khong hop le tu mo hinh giam khao GPU (finish=${thongTinTho.finishReason}, contentLen=${thongTinTho.contentLen}, reasoningLen=${thongTinTho.reasoningLen})`,
    );
  }
  return parsed;
}

const DO_CHAT_KET_LUAN = Object.freeze({
  DAT: 1,
  KHONG_HOP_LE: 2,
  MO_HO: 3,
  SAI: 4,
});

export function chuanHoaKetLuanBatch(batchRows, parsed, { model = 'qwen4:35b-a3b' } = {}) {
  const ds = Array.isArray(parsed?.danhGia)
    ? parsed.danhGia
    : (Array.isArray(parsed?.ketQua) ? parsed.ketQua : []);
  const theoId = new Map();
  let trungIdTrongPhanHoi = 0;
  for (const x of ds) {
    if (!x || typeof x.id !== 'string') continue;
    const id = x.id.trim();
    if (!id) continue;
    const klRaw = String(x.ketLuan || '').trim().toUpperCase();
    const hopLe = KET_LUAN_HOP_LE.has(klRaw);
    const lyDo = lamSachChuoi(x.lyDo || '').slice(0, 320);
    const nhomRaw = String(x.nhomDeNghi || '').trim();
    const nhomDeNghi = /^\d{4}$/.test(nhomRaw) && nhomRaw !== '' ? nhomRaw : '';
    const prev = theoId.get(id);
    if (!prev) {
      if (hopLe) theoId.set(id, { ketLuan: klRaw, lyDo, nhomDeNghi, hopLe: true });
      else theoId.set(id, { ketLuan: 'MO_HO', lyDo: lyDo || `ketLuan khong hop le (${klRaw || 'RONG'})`, nhomDeNghi, hopLe: false });
      continue;
    }
    trungIdTrongPhanHoi += 1;
    const rankPrev = prev.hopLe ? DO_CHAT_KET_LUAN[prev.ketLuan] : DO_CHAT_KET_LUAN.KHONG_HOP_LE;
    const rankMoi = hopLe ? DO_CHAT_KET_LUAN[klRaw] : DO_CHAT_KET_LUAN.KHONG_HOP_LE;
    const ketLuanMoi = hopLe ? klRaw : 'MO_HO';
    const nhanPrev = prev.hopLe ? prev.ketLuan : 'KHONG_HOP_LE';
    const nhanMoi = hopLe ? klRaw : 'KHONG_HOP_LE';
    const coHopLe = prev.hopLe || hopLe;
    const mauThuan = nhanPrev !== nhanMoi;
    const chonMoi = rankMoi > rankPrev;
    const base = chonMoi
      ? { ketLuan: ketLuanMoi, lyDo: lyDo || prev.lyDo, nhomDeNghi: nhomDeNghi || prev.nhomDeNghi, hopLe: coHopLe }
      : { ...prev, lyDo: prev.lyDo || lyDo, nhomDeNghi: prev.nhomDeNghi || nhomDeNghi, hopLe: coHopLe };
    if (!coHopLe) {
      theoId.set(id, base);
    } else if (mauThuan) {
      const tienTo = `[mau thuan id trung: ${nhanPrev}/${nhanMoi}]`;
      const lyDoGhep = base.lyDo && base.lyDo.startsWith('[mau thuan id trung:')
        ? base.lyDo
        : lamSachChuoi(`${tienTo} ${base.lyDo}`).slice(0, 320);
      theoId.set(id, {
        ketLuan: base.ketLuan === 'DAT' ? 'MO_HO' : base.ketLuan,
        lyDo: lyDoGhep,
        nhomDeNghi: base.nhomDeNghi,
        hopLe: true,
      });
    } else {
      theoId.set(id, base);
    }
  }

  const daCham = [];
  const thieu = [];
  const lucCham = new Date().toISOString();
  for (const row of batchRows) {
    const id = String(row.id || '').trim();
    const v = theoId.get(id);
    if (!v || !v.hopLe) {
      thieu.push(row);
      continue;
    }
    daCham.push({
      id,
      nhom4: row.nhom4,
      loai: row.loai,
      ngonNgu: row.ngonNgu || 'vi',
      loi: lamSachChuoi(row.loi),
      ketLuan: v.ketLuan,
      lyDo: v.lyDo,
      ...(v.nhomDeNghi && v.nhomDeNghi !== row.nhom4 ? { nhomDeNghi: v.nhomDeNghi } : {}),
      moHinhCham: model,
      lucCham,
    });
  }
  return { daCham, thieu, trungIdTrongPhanHoi };
}

export async function chayChamCheoPhanAGpu({
  vao = null,
  ra = process.env.OZ_GPU_KET_QUA || null,
  coLo = 4,
  gioiHan = 0,
  chiLoai = null,
  reasoningEffort = 'none',
  tuCham = false,
  choPhepTrongTam = false,
  goiLlm = null,
} = {}) {
  if (!vao) throw new Error('Thieu --vao <tep-phan-a.jsonl>');
  if (!ra) throw new Error('Thieu --ra / --ket-qua-jsonl hoac bien OZ_GPU_KET_QUA');
  if (!choPhepTrongTam) {
    const kt = kiemTraDuongDanRaAnToan(ra);
    if (!kt.ok) throw new Error(kt.lyDo);
  }
  const raAbs = path.resolve(String(ra));
  const debugLoiPath = `${raAbs}.loi-tho.jsonl`;
  fs.mkdirSync(path.dirname(raAbs), { recursive: true });
  damBaoXuongDongCuoi(raAbs);

  const cfg = docCauHinhGpuChamCheo();
  const rows = docDongVaoVaSapXep(vao, { gioiHan, chiLoai });
  const { idDaCo, loiTheoId } = docTrangThaiResumeChamCheo(raAbs);
  for (const row of rows) {
    const id = String(row.id || '').trim();
    if (!idDaCo.has(id)) continue;
    const loiCu = loiTheoId.get(id);
    const loiMoi = lamSachChuoi(row.loi);
    if (loiCu && loiMoi && loiCu !== loiMoi) {
      throw new Error(`Tep --ra da co ban cham cu trung id (${id}) nhung lech loi voi --vao; hay dung tep --ra moi de tranh tron ket qua cu`);
    }
  }
  const { lo, boQuaResume } = chiaLoTheoNhom(rows, idDaCo, coLo);
  const taiNguyen = napTaiNguyenPhapLy();
  const goi = goiLlm || ((msgs, opts) => goiCongGpuJsonChamCheo(msgs, { ...cfg, debugLoiPath, ...opts }));

  let daGhiMoi = 0;
  let soDat = 0;
  let soSai = 0;
  let soMoHo = 0;
  let conThieuSauThuLai = 0;
  let loLoiBoQua = 0;
  let dongBoQuaDoLoi = 0;
  let trungIdTrongPhanHoi = 0;
  let loiLienTiep = 0;

  for (const itemLo of lo) {
    const chuaCham = itemLo.muc.filter((r) => !idDaCo.has(r.id));
    if (!chuaCham.length) continue;

    let ketQuaLo = [];
    let conThieuLo = [];
    try {
      const goiMotLan = async (dsMuc, maxTokens = 4096) => {
        const usr = taoYeuCauChamCheo(itemLo.nhom4, itemLo.loai, dsMuc, taiNguyen);
        const debugMeta = { nhom4: itemLo.nhom4, loai: itemLo.loai, soMuc: dsMuc.length };
        let parsed;
        try {
          parsed = await goi([
            { role: 'system', content: HUONG_DAN_GIAM_KHAO },
            { role: 'user', content: usr },
          ], { temperature: 0.1, maxTokens, reasoningEffort, debugMeta });
        } catch (e1) {
          if (!String(e1?.message || '').includes('JSON')) throw e1;
          parsed = await goi([
            { role: 'system', content: HUONG_DAN_GIAM_KHAO },
            { role: 'user', content: usr },
          ], { temperature: 0.0, maxTokens: 4096, reasoningEffort, debugMeta: { ...debugMeta, retry: true } });
        }
        return chuanHoaKetLuanBatch(dsMuc, parsed, { model: cfg.model });
      };

      const r1 = await goiMotLan(chuaCham, 4096);
      ketQuaLo.push(...r1.daCham);
      trungIdTrongPhanHoi += r1.trungIdTrongPhanHoi || 0;
      conThieuLo = r1.thieu;
      if (r1.thieu.length > 0 && r1.thieu.length < chuaCham.length) {
        const r2 = await goiMotLan(r1.thieu, 4096);
        ketQuaLo.push(...r2.daCham);
        trungIdTrongPhanHoi += r2.trungIdTrongPhanHoi || 0;
        conThieuLo = r2.thieu;
      }
      if (ketQuaLo.length === 0) {
        throw new Error(`Mo hinh khong tra ve ket luan hop le cho nhom ${itemLo.nhom4}`);
      }
      conThieuSauThuLai += conThieuLo.length;
      loiLienTiep = 0;
    } catch (err) {
      loiLienTiep += 1;
      loLoiBoQua += 1;
      dongBoQuaDoLoi += chuaCham.length;
      console.error(`Loi cham cheo nhom ${itemLo.nhom4} (${loiLienTiep}): ${err?.message || err}`);
      if (loiLienTiep >= 5) {
        throw new Error(`Dung vi cong GPU cham cheo loi lien tiep ${loiLienTiep} lo: ${err?.message || err}`);
      }
      continue;
    }

    const dongChuaCo = ketQuaLo.filter((d) => !idDaCo.has(d.id));
    if (dongChuaCo.length > 0) {
      for (const d of dongChuaCo) {
        idDaCo.add(d.id);
        if (d.ketLuan === 'DAT') soDat += 1;
        else if (d.ketLuan === 'SAI') soSai += 1;
        else if (d.ketLuan === 'MO_HO') soMoHo += 1;
      }
      const chunk = `${dongChuaCo.map((d) => JSON.stringify(d)).join('\n')}\n`;
      fs.appendFileSync(raAbs, chunk, 'utf8');
      daGhiMoi += dongChuaCo.length;
    }
  }

  const ketQuaTuCham = tuCham ? tuChamKetQuaChamCheo(raAbs, { yeuCauDuBaBay: rows.length >= 1000 }) : null;
  if (ketQuaTuCham && !ketQuaTuCham.dat) {
    throw new Error(`Tu cham that bai: ${ketQuaTuCham.loi.join('; ')}`);
  }

  return {
    vao: path.resolve(String(vao)),
    ra: raAbs,
    moHinh: cfg.model,
    tongVao: rows.length,
    tongLoCanChay: lo.length,
    boQuaResume,
    daGhiMoi,
    soDat,
    soSai,
    soMoHo,
    conThieuSauThuLai,
    loLoiBoQua,
    dongBoQuaDoLoi,
    trungIdTrongPhanHoi,
    tongDaChamHienCo: idDaCo.size,
    ...(ketQuaTuCham ? { tuCham: ketQuaTuCham } : {}),
  };
}

export function phanTichThamSo(argv) {
  const lay = (cacTen) => {
    let ketQua = null;
    for (let i = 0; i < argv.length; i += 1) {
      const a = String(argv[i] ?? '');
      for (const ten of cacTen) {
        if (a.startsWith(`--${ten}=`)) {
          const val = a.slice(ten.length + 3);
          if (!val.trim()) {
            const err = new Error(`Thieu gia tri cho --${ten}`);
            err.exitCode = 2;
            throw err;
          }
          ketQua = val;
          break;
        }
        if (a === `--${ten}`) {
          const next = i + 1 < argv.length ? String(argv[i + 1] ?? '') : '';
          if (!next.trim() || next.startsWith('--')) {
            const err = new Error(`Thieu gia tri cho --${ten}`);
            err.exitCode = 2;
            throw err;
          }
          ketQua = next;
          i += 1;
          break;
        }
      }
    }
    return ketQua;
  };
  return {
    vao: lay(['vao']),
    ra: lay(['ra', 'ket-qua', 'ket-qua-jsonl']) || process.env.OZ_GPU_KET_QUA || null,
    coLo: Math.max(1, Math.min(16, Number(lay(['co-lo'])) || 4)),
    gioiHan: Math.max(0, Number(lay(['gioi-han'])) || 0),
    chiLoai: lay(['chi-loai']),
    reasoningEffort: lay(['suy-nghi']) ?? 'none',
    tuCham: argv.includes('--tu-cham'),
    tuChamChi: lay(['tu-cham-tep']),
    json: argv.includes('--json'),
  };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  try {
    const opts = phanTichThamSo(process.argv.slice(2));
    if (opts.tuChamChi) {
      const kqCham = tuChamKetQuaChamCheo(opts.tuChamChi);
      console.log(JSON.stringify(kqCham));
      process.exit(kqCham.dat ? 0 : 1);
    }
    const kq = await chayChamCheoPhanAGpu(opts);
    if (opts.json) console.log(JSON.stringify(kq));
    else console.log(`cham-cheo-phan-a-3099-gpu | moHinh=${kq.moHinh} | tongVao=${kq.tongVao} | boQuaResume=${kq.boQuaResume} | daGhiMoi=${kq.daGhiMoi} (DAT=${kq.soDat}, SAI=${kq.soSai}, MO_HO=${kq.soMoHo}, conThieuSauThuLai=${kq.conThieuSauThuLai}) | tongDaChamHienCo=${kq.tongDaChamHienCo}${kq.tuCham ? ` | tuCham=${kq.tuCham.dat ? 'DAT' : 'KHONG_DAT'}` : ''}`);
  } catch (err) {
    console.error(err?.message || String(err));
    process.exit(err?.exitCode || 1);
  }
}
