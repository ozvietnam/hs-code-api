'use strict';
/**
 * lib/tri-thuc/bong-e-a.js — Chặng Đ1 bước H3 (docs/roadmap.md, #2779):
 * Chạy bóng E → A trên POST /api/classify sau cờ HS_BONG_TRI_THUC_E_A (mặc định off).
 *
 * Luật L1 + L5 + L6 + L7:
 *   - KHÔNG đổi hành vi LLM, KHÔNG thêm lượt LLM, KHÔNG chặn đường trả lời khách (hàng chạy nền setImmediate,
 *     không trả Promise để tránh vô tình await, không đếm vào lib/inflight.js).
 *   - Mỗi dòng số đo ghi vào dataPath('bong-tri-thuc-e-a.jsonl') CHỈ gồm số đếm / mã HS / cờ / enum theo danh sách
 *     trắng (0 nội dung hàng của khách, 0 khoá bí mật / token), luôn có benGoi, boQua và chiPhiLlm.
 *   - Lượt bỏ qua (cache, kho-dap-an, qua-gio, debug-holdout, thieu-ten-vi, qua-tai, dang-tat) vẫn để lại đúng 1 dòng
 *     số đo để mẫu số báo cáo không bị hụt âm thầm.
 */
const fs = require('node:fs');
const path = require('node:path');
const { AsyncResource } = require('node:async_hooks');
const inflight = require('../inflight');
const { dataPath } = require('../data-paths');

const TEP_SHADOW = 'bong-tri-thuc-e-a.jsonl';
const NEN_TOI_DA = 2;
const NEN_HANG_CHO = 50;
const TRAN_GOI_BYTE = 8 * 1024;
const NGAY_BAO_CAO = /^\d{4}-\d{2}-\d{2}$/;
const TEN_BEN_GOI = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const RE_HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const RE_HAN_G = /[\u3400-\u9fff\uf900-\ufaff]/g;
const RE_LATIN_G = /\p{Script=Latin}/gu;

const LY_DO_BO_QUA = Object.freeze([
  'cache',
  'kho-dap-an',
  'qua-gio',
  'debug-holdout',
  'thieu-ten-vi',
  'qua-tai',
  'dang-tat',
]);
const TAP_LY_DO_BO_QUA = new Set(LY_DO_BO_QUA);

const CHI_PHI_KHONG_LLM = Object.freeze({ soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 });

/** Danh sách trắng khoá cho dòng bỏ qua — tuyệt đối không chứa chữ mô tả của khách. */
const KHOA_BO_QUA = Object.freeze([
  'ts', 'endpoint', 'benGoi', 'noiBo', 'boQua', 'cuTopHs', 'cuNhom4', 'chiPhiLlm',
]);

/** Danh sách trắng khoá cho dòng chạy thật — chỉ số đo, mã HS và cờ. */
const KHOA_CHAY = Object.freeze([
  'ts', 'endpoint', 'benGoi', 'noiBo', 'boQua',
  'nguonE', 'coChuHanGoc', 'doDaiCauE',
  'cuStatus', 'cuTopHs', 'cuNhom4', 'supplierNhom4',
  'ok', 'loi', 'ms', 'kichThuoc', 'soThucThe', 'soCau',
  'nhom4ThucThe', 'nhom4TatCa', 'ketLuanMa', 'ketLuanNhom4',
  'coHoiKhach', 'hoiKhachBac', 'coDauHieuLa',
  'khopNhomThucThe', 'khopNhomCuaA', 'khopMa8KetLuan', 'traiNhomKetLuan',
  'chiPhiLlm',
]);

/**
 * Chế độ chạy bóng E → A hiện hành: 'off' | 'shadow'.
 * Kiểm đúng tên khoá viết hoa trong Object.keys(env) để tránh trường hợp process.env không phân biệt hoa/thường trên Windows.
 */
function cheDoBongTriThucEA(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BONG_TRI_THUC_E_A')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BONG_TRI_THUC_E_A || 'off').trim().toLowerCase()
    : String(env.HS_BONG_TRI_THUC_E_A || 'off').trim().toLowerCase();
  return v === 'shadow' ? 'shadow' : 'off';
}

function tenKhoaDichVu() {
  return new Set(
    String(process.env.HS_SERVICE_TOKENS || '')
      .split(',')
      .map((s) => {
        const i = s.indexOf(':');
        return i > 0 ? s.slice(0, i).trim().toLowerCase() : '';
      })
      .filter(Boolean),
  );
}

/** Chuẩn hoá bên gọi cho dòng số đo (không bao giờ ghi token hay chuỗi lạ của khách). */
function chuanBenGoi(quyen) {
  const ten = quyen && typeof quyen.caller === 'string' ? quyen.caller.trim().toLowerCase() : '';
  if (!ten) return 'cong-khai';
  return TEN_BEN_GOI.test(ten) && tenKhoaDichVu().has(ten) ? ten : 'khac';
}

function chuanMaSo(v, soChuSo) {
  const s = String(v == null ? '' : v).replace(/\D/g, '');
  if (!s || s.length < soChuSo) return null;
  return s.slice(0, soChuSo);
}

function maLoi(e) {
  return String((e && (e.code || e.message)) || 'loi')
    .replace(/[^A-Z0-9_]/gi, '_')
    .slice(0, 40) || 'loi';
}

/**
 * Rút câu truy vấn tiếng Việt từ bước hiểu hàng (E) đã có trong phản hồi động cơ để đưa vào Cửa A (timTriThuc).
 * Không viết bước dịch mới. Nếu đầu ra vòng 1 vẫn trống hoặc thuần chữ Hán → trả boQua = 'thieu-ten-vi' (Luật L6/L7).
 */
function rutCauTruyVanEA(attrs = {}, ketQua = {}) {
  const coChuHanGoc = RE_HAN.test(`${attrs?.tenHang || ''} ${attrs?.nameZh || ''}`);
  const qu = ketQua && typeof ketQua === 'object' ? ketQua.queryUnderstanding : null;
  let nguonE = 'goc_vi';
  let raw = '';
  if (qu && qu.applied !== false) {
    raw = qu?.productFactsVi?.tenHangVi || qu?.searchTextVi || '';
    nguonE = 'vong1_qu';
  }
  if (!String(raw || '').trim()) {
    raw = attrs?.tenHang || '';
    nguonE = 'goc_vi';
  }
  const q = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!q) return { ok: false, lyDoBoQua: 'thieu-ten-vi', coChuHanGoc };
  const soLatin = (q.match(RE_LATIN_G) || []).length;
  const soHan = (q.match(RE_HAN_G) || []).length;
  if (soLatin < 2 || soHan > soLatin) {
    return { ok: false, lyDoBoQua: 'thieu-ten-vi', coChuHanGoc };
  }
  return { ok: true, cauTruyVan: q, nguonE, coChuHanGoc, doDaiCauE: q.length };
}

function layNhom4(v) {
  const s = String(v || '').trim();
  const m = /^(?:bieu|nhom|pn|sen|wco|en):(\d{4})/.exec(s);
  if (m) return m[1];
  if (s.includes(':') && !/^\d{4}(?:[.\s]?\d{2}(?:[.\s]?\d{2})?)?(?::td\d+)+$/.test(s)) return null;
  const tran = /^(\d{4})(?:[.\s]?\d{2}(?:[.\s]?\d{2})?)?(?::td\d+)*$/.exec(s);
  return tran ? tran[1] : null;
}

/** Tách danh sách nhóm 4 số từ kết quả timTriThuc (tách riêng thực thể và toàn Cửa A gồm câu luật). */
function tachNhom4TuTriThuc(tt = {}) {
  const setThucThe = new Set();
  const them = (set, v, max) => {
    const h4 = layNhom4(v);
    if (h4 && set.size < max) set.add(h4);
  };
  if (tt.ketLuan?.ma) them(setThucThe, tt.ketLuan.ma, 10);
  for (const u of tt.hoiKhach?.ungVien || []) them(setThucThe, u, 10);
  for (const e of tt.thucThe || []) {
    if (e?.chot?.ma) them(setThucThe, e.chot.ma, 10);
    for (const t of e?.thuoc || []) them(setThucThe, t?.nut, 10);
  }
  const setTatCa = new Set(setThucThe);
  for (const c of tt.cau || []) them(setTatCa, c?.nut, 15);
  return {
    nhom4ThucThe: [...setThucThe],
    nhom4TatCa: [...setTatCa],
  };
}

function ghiDongShadow(duLieu, tapKhoa) {
  try {
    const sach = {};
    for (const k of tapKhoa) {
      if (Object.prototype.hasOwnProperty.call(duLieu, k)) sach[k] = duLieu[k];
    }
    const tep = dataPath(TEP_SHADOW);
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    fs.appendFileSync(tep, `${JSON.stringify(sach)}\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

// ── Nguồn ngoài tiêm được (chỉ cho kiểm thử tự động) ──────────────────────────────────────────────────────────
const _deps = {};
function _datDeps(d = {}) {
  for (const k of Object.keys(_deps)) delete _deps[k];
  Object.assign(_deps, d);
}
function layTimTriThuc() {
  if (typeof _deps.timTriThuc === 'function') return _deps.timTriThuc;
  return require('./cua-vao-cong').timTriThuc;
}

// ── Hàng chạy nền không chặn đường trả lời (Luật L5) ─────────────────────────────────────────────────────────
let _nenDangChay = 0;
const _nenCho = [];
let _nenRanh = [];

function _nenBaoRanh() {
  if (_nenDangChay > 0 || _nenCho.length > 0) return;
  const ds = _nenRanh;
  _nenRanh = [];
  for (const r of ds) {
    try { r(); } catch { /* không để lọt */ }
  }
}

function _ghiBoQuaNoiBo(quyen, lyDo, maHsCu) {
  const cuTopHs = chuanMaSo(maHsCu, 8);
  const cuNhom4 = chuanMaSo(maHsCu, 4);
  return ghiDongShadow({
    ts: new Date().toISOString(),
    endpoint: 'classify',
    benGoi: chuanBenGoi(quyen),
    noiBo: Boolean(quyen && quyen.noiBo),
    boQua: TAP_LY_DO_BO_QUA.has(lyDo) ? lyDo : 'khac',
    cuTopHs,
    cuNhom4,
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
  }, KHOA_BO_QUA);
}

function _nenChayTiep() {
  while (_nenDangChay < NEN_TOI_DA && _nenCho.length) {
    const m = _nenCho.shift();
    if (inflight.laDangXa()) {
      _ghiBoQuaNoiBo(m.quyen, 'dang-tat', m.maHsCu);
      continue;
    }
    _nenDangChay += 1;
    setImmediate(() => {
      let p;
      try { p = Promise.resolve(m.viec()); } catch (e) { p = Promise.reject(e); }
      p.catch(() => { /* lỗi nền không bao giờ lọt ra unhandledRejection */ }).then(() => {
        _nenDangChay -= 1;
        _nenChayTiep();
        _nenBaoRanh();
      });
    });
  }
  _nenBaoRanh();
}

function chayNen(quyen, maHsCu, viec) {
  try {
    if (inflight.laDangXa()) {
      _ghiBoQuaNoiBo(quyen, 'dang-tat', maHsCu);
      return false;
    }
    if (_nenDangChay + _nenCho.length >= NEN_TOI_DA + NEN_HANG_CHO) {
      _ghiBoQuaNoiBo(quyen, 'qua-tai', maHsCu);
      return false;
    }
    _nenCho.push({ quyen, maHsCu, viec: AsyncResource.bind(viec) });
    _nenChayTiep();
    return true;
  } catch {
    return false;
  }
}

/** Test / script: chờ hàng chạy nền xả xong (không dùng trên đường trả lời khách). */
function choNenXong() {
  if (_nenDangChay === 0 && _nenCho.length === 0) return Promise.resolve();
  return new Promise((r) => { _nenRanh.push(r); });
}

function trangThaiNen() {
  return { dangChay: _nenDangChay, cho: _nenCho.length, toiDa: NEN_TOI_DA, hangCho: NEN_HANG_CHO };
}

/** Ghi một dòng bỏ qua khi cờ đang ở chế độ shadow (Luật L5: mọi lượt bỏ qua đều để lại dấu). */
function ghiBoQuaBongEA(quyen, lyDo, maHsCu = null) {
  if (cheDoBongTriThucEA() !== 'shadow') return false;
  return _ghiBoQuaNoiBo(quyen, lyDo, maHsCu);
}

/**
 * Xếp lượt chạy bóng E → A vào hàng chạy nền rồi trả về NGAY (boolean, KHÔNG trả Promise).
 * Cờ tắt (mặc định) ⇒ thoát ngay dòng đầu, 0 thao tác ổ đĩa / dữ liệu, không đụng attrs hay ketQua.
 */
function xepBongTriThucEA(attrs, ketQua, quyen = {}) {
  if (cheDoBongTriThucEA() !== 'shadow') return false;
  const topHsRaw = ketQua?.results?.[0]?.hs || null;
  const cuTopHs = chuanMaSo(topHsRaw, 8);
  const cuNhom4 = chuanMaSo(topHsRaw, 4);
  const cuStatus = typeof ketQua?.status === 'string' ? ketQua.status.slice(0, 32) : null;
  const supplierNhom4 = chuanMaSo(attrs?.supplierHs?.code || attrs?.supplierHs, 4);
  const rut = rutCauTruyVanEA(attrs, ketQua);
  if (!rut.ok) {
    _ghiBoQuaNoiBo(quyen, rut.lyDoBoQua, topHsRaw);
    return false;
  }
  const benGoi = chuanBenGoi(quyen);
  const noiBo = Boolean(quyen && quyen.noiBo);

  return chayNen(quyen, topHsRaw, async () => {
    const t0 = Date.now();
    try {
      const tt = await layTimTriThuc()(rut.cauTruyVan);
      const ms = Date.now() - t0;
      const { nhom4ThucThe, nhom4TatCa } = tachNhom4TuTriThuc(tt);
      const ketLuanMa = chuanMaSo(tt?.ketLuan?.ma, 8);
      const ketLuanNhom4 = chuanMaSo(tt?.ketLuan?.ma, 4);
      const khopNhomThucThe = cuNhom4 && nhom4ThucThe.length ? nhom4ThucThe.includes(cuNhom4) : null;
      const khopNhomCuaA = cuNhom4 && nhom4TatCa.length ? nhom4TatCa.includes(cuNhom4) : null;
      const khopMa8KetLuan = cuTopHs && ketLuanMa ? ketLuanMa === cuTopHs : null;
      const traiNhomKetLuan = cuNhom4 && ketLuanNhom4 ? ketLuanNhom4 !== cuNhom4 : null;
      ghiDongShadow({
        ts: new Date().toISOString(),
        endpoint: 'classify',
        benGoi,
        noiBo,
        boQua: null,
        nguonE: rut.nguonE,
        coChuHanGoc: rut.coChuHanGoc,
        doDaiCauE: rut.doDaiCauE,
        cuStatus,
        cuTopHs,
        cuNhom4,
        supplierNhom4,
        ok: true,
        loi: null,
        ms,
        kichThuoc: Number.isFinite(tt?.kichThuoc) ? tt.kichThuoc : null,
        soThucThe: Array.isArray(tt?.thucThe) ? tt.thucThe.length : 0,
        soCau: Array.isArray(tt?.cau) ? tt.cau.length : 0,
        nhom4ThucThe,
        nhom4TatCa,
        ketLuanMa,
        ketLuanNhom4,
        coHoiKhach: Boolean(tt?.hoiKhach),
        hoiKhachBac: tt?.hoiKhach?.bac ?? null,
        coDauHieuLa: Boolean(tt?.dinhDanh?.dauHieu?.length),
        khopNhomThucThe,
        khopNhomCuaA,
        khopMa8KetLuan,
        traiNhomKetLuan,
        chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
      }, KHOA_CHAY);
    } catch (e) {
      ghiDongShadow({
        ts: new Date().toISOString(),
        endpoint: 'classify',
        benGoi,
        noiBo,
        boQua: null,
        nguonE: rut.nguonE,
        coChuHanGoc: rut.coChuHanGoc,
        doDaiCauE: rut.doDaiCauE,
        cuStatus,
        cuTopHs,
        cuNhom4,
        supplierNhom4,
        ok: false,
        loi: maLoi(e),
        ms: Date.now() - t0,
        kichThuoc: null,
        soThucThe: 0,
        soCau: 0,
        nhom4ThucThe: [],
        nhom4TatCa: [],
        ketLuanMa: null,
        ketLuanNhom4: null,
        coHoiKhach: false,
        hoiKhachBac: null,
        coDauHieuLa: false,
        khopNhomThucThe: null,
        khopNhomCuaA: null,
        khopMa8KetLuan: null,
        traiNhomKetLuan: null,
        chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
      }, KHOA_CHAY);
    }
  });
}

function phanVi(mang, p) {
  if (!mang.length) return null;
  const s = [...mang].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/** Tổng hợp mảng dòng số đo bong-tri-thuc-e-a.jsonl theo Luật L6/L7 (tách mẫu số rõ ràng, không dùng ký tự phần trăm). */
function tongHopBongEA(dsDong = [], { tu = null, den = null, benGoi = null, daCoDuLieu = true } = {}) {
  const tapBenGoi = benGoi
    ? new Set(String(benGoi).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;
  const loc = (dsDong || []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const ngay = typeof r.ts === 'string' ? r.ts.slice(0, 10) : '';
    if (tu && (!ngay || ngay < tu)) return false;
    if (den && (!ngay || ngay > den)) return false;
    if (tapBenGoi && !tapBenGoi.has(String(r.benGoi || '').toLowerCase())) return false;
    return true;
  });

  const boQua = {};
  const theoBenGoi = {};
  const dsMs = [];
  let msMax = null;
  let soLuotChay = 0;
  let soLuotLoi = 0;
  let coChuHanGoc = 0;
  let coThucThe = 0;
  let rongThucThe = 0;
  let coKetLuan = 0;
  let coHoiKhach = 0;
  let coDauHieuLa = 0;
  let vuot8Kb = 0;
  let mauSoCoMaCu = 0;
  let khopNhomThucThe = 0;
  let khopNhomCuaA = 0;
  let ketLuanCungMa8 = 0;
  let ketLuanCungNhom4 = 0;
  let ketLuanTraiNhom4 = 0;
  const mauTraiNhom = [];

  for (const r of loc) {
    const bg = String(r.benGoi || 'khac');
    theoBenGoi[bg] = (theoBenGoi[bg] || 0) + 1;
    if (r.boQua) {
      boQua[r.boQua] = (boQua[r.boQua] || 0) + 1;
      continue;
    }
    if (r.ok === false) {
      soLuotLoi += 1;
      continue;
    }
    soLuotChay += 1;
    if (r.coChuHanGoc) coChuHanGoc += 1;
    if (Number.isFinite(r.ms)) {
      dsMs.push(r.ms);
      if (msMax === null || r.ms > msMax) msMax = r.ms;
    }
    if (Number.isFinite(r.kichThuoc) && r.kichThuoc > TRAN_GOI_BYTE) vuot8Kb += 1;
    if ((r.soThucThe || 0) > 0) coThucThe += 1;
    else rongThucThe += 1;
    if (r.ketLuanMa) coKetLuan += 1;
    if (r.coHoiKhach) coHoiKhach += 1;
    if (r.coDauHieuLa) coDauHieuLa += 1;
    if (r.cuNhom4) {
      mauSoCoMaCu += 1;
      if (r.khopNhomThucThe === true) khopNhomThucThe += 1;
      if (r.khopNhomCuaA === true) khopNhomCuaA += 1;
      if (r.ketLuanNhom4) {
        if (r.ketLuanNhom4 === r.cuNhom4) ketLuanCungNhom4 += 1;
        else {
          ketLuanTraiNhom4 += 1;
          if (mauTraiNhom.length < 20) {
            mauTraiNhom.push({
              ts: r.ts || null,
              benGoi: bg,
              cuTopHs: r.cuTopHs || null,
              ketLuanMa: r.ketLuanMa || null,
            });
          }
        }
      }
      if (r.khopMa8KetLuan === true) ketLuanCungMa8 += 1;
    }
  }

  return {
    daCoDuLieu,
    trangThaiCo: cheDoBongTriThucEA(),
    boLoc: { tu: tu || null, den: den || null, benGoi: benGoi || null },
    soDong: loc.length,
    soLuotChay,
    soLuotLoi,
    boQua,
    theoBenGoi,
    coChuHanGoc,
    cuaA: {
      coThucThe,
      rongThucThe,
      coKetLuan,
      coHoiKhach,
      coDauHieuLa,
      vuot8Kb,
    },
    doiChieuDongCoCu: {
      mauSoCoMaCu,
      khopNhomThucThe,
      khopNhomCuaA,
      ketLuanCungMa8,
      ketLuanCungNhom4,
      ketLuanTraiNhom4,
      mauTraiNhom,
    },
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
    ms: {
      trungVi: phanVi(dsMs, 0.5),
      p95: phanVi(dsMs, 0.95),
      lonNhat: msMax,
    },
  };
}

/** Đọc tệp số đo hiện có trên đĩa và trả báo cáo tổng hợp cho GET /api/admin/bong-tri-thuc-e-a. */
function baoCaoBongEA({ tu = null, den = null, benGoi = null } = {}) {
  const tep = dataPath(TEP_SHADOW);
  if (!fs.existsSync(tep)) {
    return tongHopBongEA([], { tu, den, benGoi, daCoDuLieu: false });
  }
  const dong = [];
  try {
    const raw = fs.readFileSync(tep, 'utf8');
    for (const line of raw.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      try { dong.push(JSON.parse(s)); } catch { /* bỏ dòng lỗi cấu trúc */ }
    }
  } catch {
    return tongHopBongEA([], { tu, den, benGoi, daCoDuLieu: false });
  }
  return tongHopBongEA(dong, { tu, den, benGoi, daCoDuLieu: true });
}

/**
 * Đánh giá ngoại tuyến lô mẫu có nhãn đối chứng qua cùng ống dẫn E → A (rutCauTruyVanEA → timTriThuc).
 * Dùng cho kiểm chứng H3 ("đếm số dòng Cửa A có nhóm đúng; kết luận sai = 0").
 */
async function danhGiaLoEA(danhSachMau = []) {
  const tim = layTimTriThuc();
  let soChay = 0;
  let soBoQua = 0;
  let coNhomDungThucThe = 0;
  let coNhomDungCuaA = 0;
  let rongThucThe = 0;
  let soKetLuan = 0;
  let soKetLuanDungMa8 = 0;
  let soKetLuanDungNhom4 = 0;
  let soKetLuanSai = 0;
  let vuot8Kb = 0;
  const chiTiet = [];

  for (const m of danhSachMau) {
    const dsMa = Array.isArray(m.maDoiChung) ? m.maDoiChung : [m.maDoiChung];
    const maChuan = dsMa.map((x) => String(x == null ? '' : x).replace(/\D/g, '')).filter((x) => x.length >= 4);
    const nhomDoiChung = [...new Set(maChuan.map((x) => x.slice(0, 4)).filter((x) => x.length === 4))];
    const attrs = { tenHang: m.tenHang || m.nameZh || '', nameZh: m.nameZh || null };
    const ketQua = m.queryUnderstanding ? { queryUnderstanding: m.queryUnderstanding } : {};
    const rut = rutCauTruyVanEA(attrs, ketQua);
    if (!rut.ok) {
      soBoQua += 1;
      chiTiet.push({ stt: m.stt ?? null, boQua: rut.lyDoBoQua, nhomDoiChung });
      continue;
    }
    soChay += 1;
    const tt = await tim(rut.cauTruyVan);
    const { nhom4ThucThe, nhom4TatCa } = tachNhom4TuTriThuc(tt);
    const kichThuoc = Number.isFinite(tt?.kichThuoc) ? tt.kichThuoc : 0;
    if (kichThuoc > TRAN_GOI_BYTE) vuot8Kb += 1;
    const soThucThe = (tt?.thucThe || []).length;
    if (soThucThe === 0) rongThucThe += 1;
    const dungThucThe = nhomDoiChung.some((h4) => nhom4ThucThe.includes(h4));
    const dungCuaA = nhomDoiChung.some((h4) => nhom4TatCa.includes(h4));
    if (dungThucThe) coNhomDungThucThe += 1;
    if (dungCuaA) coNhomDungCuaA += 1;

    const ketLuanMa = chuanMaSo(tt?.ketLuan?.ma, 8);
    const ketLuanNhom4 = chuanMaSo(tt?.ketLuan?.ma, 4);
    let ketLuanTrangThai = null;
    if (ketLuanMa) {
      soKetLuan += 1;
      const dungMa8 = maChuan.some((x) => x.length === 8 && x === ketLuanMa);
      const dungPn6 = maChuan.some((x) => x.length === 6 && ketLuanMa.startsWith(x));
      const dungNhom4Chi4 = maChuan.some((x) => x.length === 4 && x === ketLuanNhom4);
      if (dungMa8) {
        soKetLuanDungMa8 += 1;
        soKetLuanDungNhom4 += 1;
        ketLuanTrangThai = 'DUNG_MA8';
      } else if (dungPn6) {
        soKetLuanDungNhom4 += 1;
        ketLuanTrangThai = 'DUNG_PN6';
      } else if (dungNhom4Chi4) {
        soKetLuanDungNhom4 += 1;
        ketLuanTrangThai = 'DUNG_NHOM4';
      } else {
        soKetLuanSai += 1;
        ketLuanTrangThai = 'SAI';
      }
    }
    chiTiet.push({
      stt: m.stt ?? null,
      nguonE: rut.nguonE,
      coChuHanGoc: rut.coChuHanGoc,
      nhomDoiChung,
      soThucThe,
      soCau: (tt?.cau || []).length,
      kichThuoc,
      dungThucThe,
      dungCuaA,
      ketLuanMa,
      ketLuanTrangThai,
      coHoiKhach: Boolean(tt?.hoiKhach),
    });
  }

  return {
    tong: danhSachMau.length,
    soChay,
    soBoQua,
    coNhomDungThucThe,
    coNhomDungCuaA,
    rongThucThe,
    soKetLuan,
    soKetLuanDungMa8,
    soKetLuanDungNhom4,
    soKetLuanSai,
    vuot8Kb,
    chiTiet,
  };
}

module.exports = {
  TEP_SHADOW,
  NEN_TOI_DA,
  NEN_HANG_CHO,
  TRAN_GOI_BYTE,
  NGAY_BAO_CAO,
  LY_DO_BO_QUA,
  TAP_LY_DO_BO_QUA,
  CHI_PHI_KHONG_LLM,
  KHOA_BO_QUA,
  KHOA_CHAY,
  cheDoBongTriThucEA,
  chuanBenGoi,
  chuanMaSo,
  maLoi,
  rutCauTruyVanEA,
  tachNhom4TuTriThuc,
  ghiBoQuaBongEA,
  xepBongTriThucEA,
  tongHopBongEA,
  baoCaoBongEA,
  danhGiaLoEA,
  choNenXong,
  trangThaiNen,
  _datDeps,
};
