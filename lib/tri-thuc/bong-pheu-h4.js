'use strict';
/**
 * lib/tri-thuc/bong-pheu-h4.js — Chạy bóng Phễu 7 kênh + Bộ đi bậc H4 trên POST /api/classify và POST /api/suggest sau cờ HS_BONG_PHEU_7_KENH (mặc định off).
 *
 * Luật L1 + L5 + L6 + L7:
 *   - KHÔNG đổi hành vi LLM, KHÔNG thêm lượt LLM (0 lượt LLM), KHÔNG chặn đường trả lời khách (hàng chạy nền setImmediate,
 *     không trả Promise để tránh vô tình await, không đếm vào lib/inflight.js).
 *   - Mỗi dòng số đo ghi vào dataPath('bong-pheu-7-kenh.jsonl') CHỈ gồm số đếm / mã HS / cờ / enum theo danh sách trắng
 *     (0 tên hàng khách, 0 chữ Hán, 0 khoá bí mật / token), luôn có benGoi, boQua và chiPhiLlm.
 */
const fs = require('node:fs');
const path = require('node:path');
const { AsyncResource } = require('node:async_hooks');
const inflight = require('../inflight');
const { dataPath } = require('../data-paths');
const {
  NEN_TOI_DA,
  NEN_HANG_CHO,
  LY_DO_BO_QUA,
  TAP_LY_DO_BO_QUA,
  CHI_PHI_KHONG_LLM,
  KHOA_BO_QUA,
  chuanBenGoi,
  chuanMaSo,
  maLoi,
  rutCauTruyVanEA,
} = require('./bong-e-a');
const {
  TEP_SHADOW,
  NGAY_BAO_CAO,
  TRAN_GOI_BYTE,
  tongHopBongPheu7Kenh,
  baoCaoBongPheu7Kenh,
} = require('./bao-cao-bong-pheu-h4');

/** Danh sách trắng khoá cho dòng chạy thật — chỉ số đo, mã HS, cờ và enum an toàn. */
const KHOA_CHAY = Object.freeze([
  'ts', 'endpoint', 'benGoi', 'noiBo', 'boQua',
  'nguonE', 'coChuHanGoc', 'doDaiCauE',
  'cuStatus', 'cuTopHs', 'cuNhom4', 'supplierNhom4',
  'ok', 'loi', 'ms',
  'pheuKichThuoc', 'daCatBotTran8KB',
  'tranBacB0', 'trangThaiBanChatB0',
  'soNhomPheu', 'pheuNhom4', 'khopNhomPheu',
  'ketLuanBiPheuThuThach', 'pheuKetLuanMa',
  'h4TrangThai', 'h4LyDoDung', 'h4MaChot', 'h4Nhom4', 'h4BacDaChungMinh',
  'h4KiemVetDat', 'h4SoBuocVet', 'h4CanFallback',
  'khopNhomH4', 'chot8KhopMaCu', 'traiNhomH4',
  'bcNetThuNam', 'bcDoiChieu', 'bcTbLech', 'bcTbBatSoat', 'bcTbCanhBao',
  'bcCuTbLech', 'bcCuTbBatSoat', 'bcCuTbCanhBao',
  'chiPhiLlm',
]);

/**
 * Số đo bản chất hàng hoá (ADR-0023) cho một lượt bóng, CHỈ số đếm và đúng/sai:
 *   bcNetThuNam   câu của khách có cụm chữ về quy trình sản xuất, mức độ chế biến hay không
 *   bcDoiChieu    lượt này có tới bước đối chiếu thông báo ở cuối đường đi bậc hay không
 *   bcTbLech      số thông báo cùng tên hàng mà khác mã
 *   bcTbBatSoat   trong đó bao nhiêu sẽ ở mức "dừng chờ người soát" nếu bật luật dừng theo độ mới của thông báo
 *   bcTbCanhBao   bao nhiêu chỉ ở mức cảnh báo
 * null nghĩa là CHƯA đo được (L6), khác với 0 là đã đo và không có.
 */
/**
 * Cùng phép đối chiếu, nhưng so với mã 8 số mà động cơ ĐANG CHẠY đã trả khách (cuTopHs). Lý do: trên máy thật phần lớn lượt
 * bộ đi bậc dừng hỏi ngay ở cửa nhóm 4 số, nên không tới bước đối chiếu và ba ô bcTb* trống. Ba ô bcCu* vì vậy cho biết
 * luật dừng sẽ gặp bao nhiêu lượt trên lưu lượng thật; chúng KHÔNG nói bộ đi bậc đúng hay sai. null là chưa đo được.
 */
function doBanChatMaCu(vao, maCu) {
  const ra = { bcCuTbLech: null, bcCuTbBatSoat: null, bcCuTbCanhBao: null };
  if (!maCu || String(maCu).length !== 8) return ra;
  try {
    // eslint-disable-next-line global-require
    const { traDoiChieuTienLeCuoi, demLuatDungTbMoi } = require('./bo-di-bac/tien-le-va-hop-dong');
    const dc = traDoiChieuTienLeCuoi(maCu, vao, { doBanChatBong: true });
    if (dc.daDoiChieu !== true) return ra;
    if (dc.khop !== false) return { bcCuTbLech: 0, bcCuTbBatSoat: 0, bcCuTbCanhBao: 0 };
    const dem = dc.banChatBong || demLuatDungTbMoi(dc);
    return { bcCuTbLech: dem.soLech, bcCuTbBatSoat: dem.soBatSoat, bcCuTbCanhBao: dem.soCanhBao };
  } catch { return ra; }
}

function doBanChatBong(cau, h4, nhom4) {
  const ra = { bcNetThuNam: null, bcDoiChieu: null, bcTbLech: null, bcTbBatSoat: null, bcTbCanhBao: null };
  try {
    // eslint-disable-next-line global-require
    const { ghiNhanNetThuNam } = require('./cong-ban-chat-b0');
    ra.bcNetThuNam = ghiNhanNetThuNam(String(cau || ''), nhom4 ? String(nhom4).slice(0, 2) : null).coChu === true;
  } catch { /* để null: chưa đo được */ }
  const dc = h4 && typeof h4 === 'object' ? h4.doiChieuTienLe : null;
  if (!dc || typeof dc !== 'object') return ra;
  ra.bcDoiChieu = dc.daDoiChieu === true;
  if (!ra.bcDoiChieu) return ra;
  const soNguyen = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  let dem = dc.banChatBong && typeof dc.banChatBong === 'object' ? dc.banChatBong : null;
  if (!dem && dc.theoDoMoi) {
    // Công tắc luật dừng đang bật thật: kết quả đã xếp mức sẵn, chỉ việc đếm.
    // eslint-disable-next-line global-require
    try { dem = require('./bo-di-bac/tien-le-va-hop-dong').demLuatDungTbMoi(dc); } catch { dem = null; }
  }
  if (dem) {
    ra.bcTbLech = soNguyen(dem.soLech); ra.bcTbBatSoat = soNguyen(dem.soBatSoat); ra.bcTbCanhBao = soNguyen(dem.soCanhBao);
  } else if (dc.khop !== false) {
    ra.bcTbLech = 0; ra.bcTbBatSoat = 0; ra.bcTbCanhBao = 0;
  } else {
    ra.bcTbLech = Array.isArray(dc.tienLeKhac) ? dc.tienLeKhac.length : null;
  }
  return ra;
}

/**
 * Chế độ chạy bóng Phễu 7 kênh + H4 hiện hành: 'off' | 'shadow'.
 * Kiểm đúng tên khoá viết hoa trong Object.keys(env) để tránh trường hợp process.env không phân biệt hoa/thường trên Windows.
 */
function cheDoBongPheu7Kenh(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BONG_PHEU_7_KENH')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase()
    : String(env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase();
  return v === 'shadow' ? 'shadow' : 'off';
}

const TAP_ENDPOINT = new Set(['classify', 'suggest', 'suggest_batch']);

function chuanEndpoint(v) {
  const s = String(v || '').trim().toLowerCase();
  return TAP_ENDPOINT.has(s) ? s : 'classify';
}

function chuanMaEnum(v) {
  const s = String(v || '').trim();
  return /^[A-Z0-9_]{1,40}$/.test(s) ? s : null;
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

// ── Nguồn ngoài tiêm được + lazy require (khi HS_BONG_PHEU_7_KENH=off không nạp cua-vao-pheu/bo-di-bac lúc khởi động) ──
const _deps = {};
function _datDeps(d = {}) {
  for (const k of Object.keys(_deps)) delete _deps[k];
  Object.assign(_deps, d);
}
function _layTimTriThucKemCongVaPheu() {
  if (typeof _deps.timTriThucKemCongVaPheu === 'function') return _deps.timTriThucKemCongVaPheu;
  return require('./cua-vao-pheu').timTriThucKemCongVaPheu;
}
function _layDiBacPhanLoai() {
  if (typeof _deps.diBacPhanLoai === 'function') return _deps.diBacPhanLoai;
  return require('./bo-di-bac').diBacPhanLoai;
}

/**
 * Bộ nhớ đệm theo từng lượt chạy bóng (huỷ ngay khi lượt kết thúc, không chia sẻ xuyên request):
 * khử việc chạy trùng 2 lần toàn bộ Phễu 7 kênh và nhiều lần gọi timTriThuc cho cùng 1 câu truy vấn
 * giữa timTriThucKemCongVaPheu và diBacPhanLoai, bảo toàn tuyệt đối đầu ra từng trường.
 */
function taoBoDemLuotBong({
  timTriThucGoc = null,
  hopNhatGoc = null,
} = {}) {
  const goiTimTriThucGoc = typeof timTriThucGoc === 'function'
    ? timTriThucGoc
    : require('./cua-vao-cong').timTriThuc;
  const goiHopNhatGoc = typeof hopNhatGoc === 'function'
    ? hopNhatGoc
    : require('./hop-nhat-ung-vien').hopNhatUngVien4So;

  const demTim = new Map();
  const demPheu = new Map();
  const thongKe = {
    soLanGoiTimTriThuc: 0,
    soLanTrungDemTimTriThuc: 0,
    soLanGoiHopNhat: 0,
    soLanTrungDemHopNhat: 0,
  };

  const timTriThucTheoLuot = (truyVanCon, tc = {}) => {
    const tuyChon = tc && typeof tc === 'object' ? tc : {};
    const khoaPhu = Object.keys(tuyChon).filter((k) => k !== 'gioiHan' && k !== 'dai');
    if (khoaPhu.length > 0) {
      thongKe.soLanGoiTimTriThuc += 1;
      return goiTimTriThucGoc(truyVanCon, tuyChon);
    }
    const gioiHan = tuyChon.gioiHan ?? 5;
    const dai = tuyChon.dai ?? 320;
    const qKhoa = String(truyVanCon ?? '').normalize('NFC').trim();
    const khoa = `${qKhoa}\u0000${gioiHan}\u0000${dai}`;
    if (demTim.has(khoa)) {
      thongKe.soLanTrungDemTimTriThuc += 1;
      return demTim.get(khoa);
    }
    thongKe.soLanGoiTimTriThuc += 1;
    const p = Promise.resolve(goiTimTriThucGoc(truyVanCon, tuyChon));
    demTim.set(khoa, p);
    return p;
  };

  const hopNhatTheoLuot = async ({
    truyVan = '',
    ketQuaCongB0 = undefined,
    gioiHanNhom = 18,
    ketQuaCuaASan = null,
    timTriThucFn = null,
  } = {}) => {
    const dungTaiBuoc0 = Boolean(
      ketQuaCongB0
      && (ketQuaCongB0.tranBacChoPhep === 0 || ketQuaCongB0.choPhepTimUngVien === false),
    );
    const qNorm = String(truyVan || ketQuaCongB0?.cauTruyVanCuaA || '').normalize('NFC').trim();
    const cauA = String(ketQuaCongB0?.cauTruyVanCuaA || '').normalize('NFC').trim();
    const tran = Number.isFinite(Number(gioiHanNhom)) && Number(gioiHanNhom) > 0
      ? Math.floor(Number(gioiHanNhom))
      : 18;
    const tranGoc = Math.max(18, tran);
    const khoa = JSON.stringify([dungTaiBuoc0, qNorm, cauA]);
    let kqGoc;
    if (demPheu.has(khoa) && demPheu.get(khoa).tranGoc >= tran) {
      thongKe.soLanTrungDemHopNhat += 1;
      kqGoc = await demPheu.get(khoa).promise;
    } else {
      thongKe.soLanGoiHopNhat += 1;
      const promise = Promise.resolve(goiHopNhatGoc({
        truyVan,
        ketQuaCongB0,
        gioiHanNhom: tranGoc,
        ketQuaCuaASan,
        timTriThucFn: typeof timTriThucFn === 'function' ? timTriThucFn : timTriThucTheoLuot,
      }));
      demPheu.set(khoa, { tranGoc, promise });
      kqGoc = await promise;
    }
    if (!kqGoc || kqGoc.dungTaiBuoc0 || !Array.isArray(kqGoc.ungVien4So)) return kqGoc;
    const cat = kqGoc.ungVien4So.slice(0, tran);
    return {
      ...kqGoc,
      ungVien4So: cat,
      thongKe: {
        ...(kqGoc.thongKe || {}),
        tongNhom: cat.length,
      },
    };
  };

  return {
    timTriThucTheoLuot,
    hopNhatTheoLuot,
    thongKe,
  };
}

// ── Làm ấm nền chỉ kích hoạt khi HS_BONG_PHEU_7_KENH=shadow (mặc định off: 0 nạp, 0 đọc đĩa) ─────────────────
let _daLamAm = false;
let _msLamAm = 0;
let _loiLamAm = null;
let _dangLamAm = null;

async function lamAmBongPheuH4({ buoc = false } = {}) {
  if (!buoc && cheDoBongPheu7Kenh() !== 'shadow') {
    return { daLamAm: false, cheDo: 'off', ms: 0 };
  }
  if (_daLamAm) {
    return { daLamAm: true, cheDo: cheDoBongPheu7Kenh(), ms: _msLamAm };
  }
  if (_dangLamAm) return _dangLamAm;

  _dangLamAm = (async () => {
    const t0 = Date.now();
    try {
      const { timTriThucKemCongVaPheu } = require('./cua-vao-pheu');
      const { lamNongPheu7Kenh } = require('./hop-nhat-ung-vien');
      const { diBacPhanLoai, lamNongBoDiBac } = require('./bo-di-bac');
      if (typeof lamNongBoDiBac === 'function') lamNongBoDiBac();
      if (typeof lamNongPheu7Kenh === 'function') await lamNongPheu7Kenh();
      const cauMau = 'vỏ ốp lưng điện thoại bằng nhựa TPU';
      const boDemMau = taoBoDemLuotBong();
      await timTriThucKemCongVaPheu(cauMau, {
        kiemCongB0: true,
        kemCanhLoaiTru: true,
        kemPheu7Kenh: true,
        thongTinB0: { tenHang: cauMau },
        tuyChonTraWebB0: { cheDo: 'off' },
        timTriThucFn: boDemMau.timTriThucTheoLuot,
        hopNhatUngVien4SoFn: boDemMau.hopNhatTheoLuot,
      });
      await diBacPhanLoai(
        { tenHang: cauMau },
        {
          dungPheu7Kenh: true,
          dauBangBac4: true,
          kemRuiRo: false,
          kemGoiBaoVe: false,
          timTriThuc: boDemMau.timTriThucTheoLuot,
          hopNhatUngVien4So: boDemMau.hopNhatTheoLuot,
        },
      );
      _msLamAm = Date.now() - t0;
      _daLamAm = true;
      _loiLamAm = null;
      return { daLamAm: true, cheDo: cheDoBongPheu7Kenh(), ms: _msLamAm };
    } catch (e) {
      _msLamAm = Date.now() - t0;
      _loiLamAm = maLoi(e);
      return { daLamAm: false, cheDo: cheDoBongPheu7Kenh(), ms: _msLamAm, loi: _loiLamAm };
    } finally {
      _dangLamAm = null;
    }
  })();

  return _dangLamAm;
}

function trangThaiLamAmBongPheuH4() {
  return {
    daLamAm: _daLamAm,
    dangLamAm: Boolean(_dangLamAm),
    ms: _msLamAm,
    loi: _loiLamAm,
  };
}

function _datLaiLamAm() {
  _daLamAm = false;
  _msLamAm = 0;
  _loiLamAm = null;
  _dangLamAm = null;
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
    endpoint: chuanEndpoint(quyen && quyen.endpoint),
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
function ghiBoQuaBongPheuH4(quyen, lyDo, maHsCu = null) {
  if (cheDoBongPheu7Kenh() !== 'shadow') return false;
  return _ghiBoQuaNoiBo(quyen, lyDo, maHsCu);
}

/**
 * Xếp lượt chạy bóng Phễu 7 kênh + Bộ đi bậc H4 vào hàng chạy nền rồi trả về NGAY (boolean, KHÔNG trả Promise).
 * Cờ tắt (mặc định) ⇒ thoát ngay dòng đầu, 0 thao tác ổ đĩa / dữ liệu, không đụng attrs hay ketQua.
 */
function xepBongPheuH4(attrs, ketQua, quyen = {}) {
  if (cheDoBongPheu7Kenh() !== 'shadow') return false;
  const endpoint = chuanEndpoint(quyen && quyen.endpoint);
  const topHsRaw = ketQua?.results?.[0]?.hs || ketQua?.suggestions?.[0]?.hsCode || ketQua?.suggestions?.[0]?.hs || null;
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
  const q = rut.cauTruyVan;
  const chatLieu = attrs?.chatLieu;
  const congDung = attrs?.congDung;

  return chayNen(quyen, topHsRaw, async () => {
    const t0 = Date.now();
    try {
      const dungThat = typeof _deps.timTriThucKemCongVaPheu !== 'function'
        && typeof _deps.diBacPhanLoai !== 'function';
      const boDem = dungThat ? taoBoDemLuotBong() : null;
      const pheu = await _layTimTriThucKemCongVaPheu()(q, {
        kiemCongB0: true,
        kemCanhLoaiTru: true,
        kemPheu7Kenh: true,
        thongTinB0: { tenHang: q, chatLieu, congDung },
        ...(boDem ? {
          timTriThucFn: boDem.timTriThucTheoLuot,
          hopNhatUngVien4SoFn: boDem.hopNhatTheoLuot,
        } : {}),
      });
      const h4 = await _layDiBacPhanLoai()(
        { tenHang: q, chatLieu, congDung },
        {
          dungPheu7Kenh: true,
          dauBangBac4: true,
          kemRuiRo: false,
          kemGoiBaoVe: false,
          // Xin thêm số đếm của luật dừng theo độ mới của thông báo (ADR-0023). Chỉ lượt bóng truyền tuỳ chọn này.
          doBanChatBong: true,
          ...(boDem ? {
            timTriThuc: boDem.timTriThucTheoLuot,
            hopNhatUngVien4So: boDem.hopNhatTheoLuot,
          } : {}),
        },
      );
      const ms = Date.now() - t0;

      const dsPheu = Array.isArray(pheu?.ungVienPheu7Kenh?.dsMaNhom4)
        ? pheu.ungVienPheu7Kenh.dsMaNhom4
            .map((m) => chuanMaSo(m, 4))
            .filter(Boolean)
            .slice(0, 16)
        : [];
      const daCatBotTran8KB = Array.isArray(pheu?.daCatBotTran8KB)
        ? pheu.daCatBotTran8KB.filter((x) => /^[a-zA-Z0-9_]{1,32}$/.test(String(x)))
        : [];
      const tranBacB0 = Number.isInteger(pheu?.congBanChatB0?.tranBacChoPhep)
        ? pheu.congBanChatB0.tranBacChoPhep
        : (Number.isInteger(h4?.ketQuaCongB0?.tranBacChoPhep) ? h4.ketQuaCongB0.tranBacChoPhep : null);
      const trangThaiBanChatB0 = chuanMaEnum(
        pheu?.congBanChatB0?.trangThaiBanChat || h4?.ketQuaCongB0?.trangThaiBanChat,
      );
      const h4TrangThai = chuanMaEnum(h4?.trangThai) || null;
      const h4LyDoDung = chuanMaEnum(h4?.lyDoDung) || (h4?.lyDoDung ? 'KHAC' : null);
      const h4MaChot = chuanMaSo(h4?.maChot, 8);
      const h4Nhom4 = chuanMaSo(h4?.maChot || h4?.nutHienTai || h4?.vet?.[0]?.chon, 4);
      const khopNhomPheu = cuNhom4 && dsPheu.length ? dsPheu.includes(cuNhom4) : null;
      const khopNhomH4 = cuNhom4 && h4Nhom4 ? h4Nhom4 === cuNhom4 : null;
      const chot8KhopMaCu = cuTopHs && h4MaChot ? h4MaChot === cuTopHs : null;
      const traiNhomH4 = cuNhom4 && h4Nhom4 ? h4Nhom4 !== cuNhom4 : null;

      ghiDongShadow({
        ts: new Date().toISOString(),
        endpoint,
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
        pheuKichThuoc: Number.isFinite(pheu?.kichThuoc) ? pheu.kichThuoc : null,
        daCatBotTran8KB,
        tranBacB0,
        trangThaiBanChatB0,
        soNhomPheu: Number.isFinite(pheu?.ungVienPheu7Kenh?.soNhom4UngVien)
          ? pheu.ungVienPheu7Kenh.soNhom4UngVien
          : dsPheu.length,
        pheuNhom4: dsPheu,
        khopNhomPheu,
        ketLuanBiPheuThuThach: Boolean(pheu?.ketLuanBiPheuThuThach),
        pheuKetLuanMa: chuanMaSo(pheu?.ketLuan?.ma, 8),
        h4TrangThai,
        h4LyDoDung,
        h4MaChot,
        h4Nhom4,
        h4BacDaChungMinh: h4?.bacDaChungMinh ?? null,
        h4KiemVetDat: h4?.kiemVet ? Boolean(h4.kiemVet.dat) : null,
        h4SoBuocVet: Array.isArray(h4?.vet) ? h4.vet.length : 0,
        h4CanFallback: Boolean(h4?.canFallbackDongCoCu),
        khopNhomH4,
        chot8KhopMaCu,
        traiNhomH4,
        ...doBanChatBong(q, h4, h4Nhom4),
        ...doBanChatMaCu({ tenHang: q }, cuTopHs),
        chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
      }, KHOA_CHAY);
    } catch (e) {
      ghiDongShadow({
        ts: new Date().toISOString(),
        endpoint,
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
        pheuKichThuoc: null,
        daCatBotTran8KB: [],
        tranBacB0: null,
        trangThaiBanChatB0: null,
        soNhomPheu: 0,
        pheuNhom4: [],
        khopNhomPheu: null,
        ketLuanBiPheuThuThach: false,
        pheuKetLuanMa: null,
        h4TrangThai: null,
        h4LyDoDung: null,
        h4MaChot: null,
        h4Nhom4: null,
        h4BacDaChungMinh: null,
        h4KiemVetDat: null,
        h4SoBuocVet: 0,
        h4CanFallback: false,
        khopNhomH4: null,
        chot8KhopMaCu: null,
        traiNhomH4: null,
        chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
      }, KHOA_CHAY);
    }
  });
}

// Tự làm ấm nền khi tiến trình khởi động sẵn với HS_BONG_PHEU_7_KENH=shadow (vd container .120).
// Khi cờ mặc định off: hoàn toàn không đặt timer, không nạp mô-đun phụ, 0 tác động.
if (cheDoBongPheu7Kenh() === 'shadow') {
  const _henLamAm = setTimeout(() => {
    if (cheDoBongPheu7Kenh() === 'shadow' && Object.keys(_deps).length === 0 && !inflight.laDangXa()) {
      lamAmBongPheuH4().catch(() => {});
    }
  }, 0);
  if (typeof _henLamAm.unref === 'function') _henLamAm.unref();
}

module.exports = {
  TEP_SHADOW,
  NEN_TOI_DA,
  NEN_HANG_CHO,
  TRAN_GOI_BYTE,
  NGAY_BAO_CAO,
  LY_DO_BO_QUA,
  KHOA_BO_QUA,
  KHOA_CHAY,
  cheDoBongPheu7Kenh,
  chuanEndpoint,
  ghiBoQuaBongPheuH4,
  xepBongPheuH4,
  taoBoDemLuotBong,
  lamAmBongPheuH4,
  trangThaiLamAmBongPheuH4,
  tongHopBongPheu7Kenh,
  baoCaoBongPheu7Kenh,
  choNenXong,
  trangThaiNen,
  _datDeps,
  _datLaiLamAm,
};
