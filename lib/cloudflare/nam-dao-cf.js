// lib/cloudflare/nam-dao-cf.js — Khung bien dich, doi chung va dieu phoi 5 dao Cloudflare (Chặng CF-1).
// Ban quyen noi bo OZ Viet Nam. Thuan tat dinh: 0 LLM, 0 mang, 0 ghi data/, 0 dung HS_* hay du lieu rieng tu.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { hieuHangBuoc0, napTuDienBuoc0, napTenEnNhom4BieuThue } = require('../tri-thuc/buoc-0-hieu-hang');
const { tachCacDoanEvidenceSach } = require('../tri-thuc/dinh-danh-b0');
const { hopNhatUngVien4So } = require('../tri-thuc/hop-nhat-ung-vien');
const { traCuaTatTuDienChuan, CUM_LOAI_TRU_MAC_DINH } = require('../tri-thuc/tu-dien-chuan-dau-ra');
const { chu } = require('../tri-thuc/ghim-toa-do');
const { searchCandidates } = require('../search-utils');
const { tradeClassifyHints } = require('../trade-classify-hints');
const { matchByText } = require('../confusion-pairs');
const { searchPrecedents } = require('../precedent-search');
const { buildTaxLookup } = require('../tax-lookup');
const { taxData } = require('../data');
const { vatReductionOf } = require('../vat-reduction');
const { mfnTemporaryOf } = require('../thue-tam-thoi');
const { chuanNgayVn } = require('../tri-thuc/hs-pack-v2');
const { phanLoaiVaNapSoBong5Dao } = require('./so-bong-5-dao');
const { dungHoSoChu } = require('../tri-thuc/ho-so-chu');
const { dongGoiHoSoChuCf, dongD1TuGoiHoSo } = require('./ho-so-chu-cf');
const { dongGoiTepNao } = require('./kho-tep-cf');

const KHUON_CF_5_DAO = 'cf-5-dao@v1';
const GOC_MAC_DINH = path.join(__dirname, '..', '..');
const TRAN_GOI_BYTE = 6500;
const TRAN_BYTE_TEP_SQL_MAC_DINH = 60000;
const TRAN_DONG_DOT_MAC_DINH = 90000;
const RE_CJK_CF = /[\u3400-\u9fff\uf900-\ufaff]/;

const CUM_BAN_CHAT_ZH_S1 = Object.freeze([
  ['常闭型电磁阀', { vi: 'van điện từ thường đóng', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['常开型电磁阀', { vi: 'van điện từ thường mở', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['气动电磁阀', { vi: 'van điện từ khí nén', cuaA: 'van điện từ khí nén', nhom: 'VAN_DIEN_TU' }],
  ['气动调压阀', { vi: 'van điều áp khí nén', cuaA: 'van điều áp khí nén', nhom: 'VAN_DIEU_AP' }],
  ['螺杆空压机', { vi: 'máy nén khí trục vít', cuaA: 'máy nén khí trục vít', nhom: 'MAY_NEN_KHI' }],
  ['螺杆空气压缩机', { vi: 'máy nén khí trục vít', cuaA: 'máy nén khí trục vít', nhom: 'MAY_NEN_KHI' }],
  ['空气压缩机', { vi: 'máy nén khí', cuaA: 'máy nén khí', nhom: 'MAY_NEN_KHI' }],
  ['空气过滤器', { vi: 'bộ lọc khí', cuaA: 'bộ lọc khí', nhom: 'LOC_KHI' }],
  ['交流电机', { vi: 'động cơ điện xoay chiều', cuaA: 'động cơ điện xoay chiều', nhom: 'DONG_CO' }],
  ['直流电机', { vi: 'động cơ điện một chiều', cuaA: 'động cơ điện một chiều', nhom: 'DONG_CO' }],
  ['步进电机', { vi: 'động cơ bước', cuaA: 'động cơ bước', nhom: 'DONG_CO' }],
  ['伺服电机', { vi: 'động cơ servo', cuaA: 'động cơ servo', nhom: 'DONG_CO' }],
  ['电磁阀', { vi: 'van điện từ', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['调压阀', { vi: 'van điều áp', cuaA: 'van điều áp', nhom: 'VAN_DIEU_AP' }],
  ['减压阀', { vi: 'van giảm áp', cuaA: 'van giảm áp', nhom: 'VAN_DIEU_AP' }],
  ['球阀', { vi: 'van bi', cuaA: 'van bi', nhom: 'VAN' }],
  ['截止阀', { vi: 'van chặn', cuaA: 'van chặn', nhom: 'VAN' }],
  ['止回阀', { vi: 'van một chiều', cuaA: 'van một chiều', nhom: 'VAN' }],
  ['离心泵', { vi: 'máy bơm ly tâm', cuaA: 'máy bơm ly tâm', nhom: 'MAY_BOM' }],
  ['水泵', { vi: 'máy bơm nước', cuaA: 'máy bơm nước', nhom: 'MAY_BOM' }],
  ['空压机', { vi: 'máy nén khí', cuaA: 'máy nén khí', nhom: 'MAY_NEN_KHI' }],
  ['气缸', { vi: 'xi lanh khí nén', cuaA: 'xi lanh khí nén', nhom: 'XI_LANH' }],
  ['变频器', { vi: 'biến tần', cuaA: 'biến tần', nhom: 'BIEN_TAN' }],
  ['传感器', { vi: 'cảm biến', cuaA: 'cảm biến', nhom: 'CAM_BIEN' }],
  ['继电器', { vi: 'rơ le', cuaA: 'rơ le', nhom: 'RO_LE' }],
  ['断路器', { vi: 'aptomat', cuaA: 'aptomat', nhom: 'APTOMAT' }],
  ['电机', { vi: 'động cơ điện', cuaA: 'động cơ điện', nhom: 'DONG_CO' }],
]);

/**
 * 5 dao doc lap (A giao B = rong) phia sau Cua Tong oz-hs-cua (10 tai khoan chia 5 cap du phong).
 */
const SO_DO_5_DAO_CF = Object.freeze({
  dao_1_buoc0: Object.freeze({
    id: 'dao_1_buoc0',
    ten: 'Dao 1: Buoc 0, Cua tat tu dien chuan & Tra web',
    taiKhoan: Object.freeze(['tk1', 'tk2']),
    duong: Object.freeze(['/buoc0', '/cua-tat']),
    duLieuChinh: Object.freeze(['tu-dien-chuan', 'buoc-0/tu-dien', 'K_THUONG_MAI', 'K_DE_NHAM', 'oz-b0-tra']),
  }),
  dao_2_chi_muc: Object.freeze({
    id: 'dao_2_chi_muc',
    ten: 'Dao 2: Chi muc Bieu thue, Thuc the & Tien le',
    taiKhoan: Object.freeze(['tk3', 'tk4']),
    duong: Object.freeze(['/chi-muc']),
    duLieuChinh: Object.freeze(['K_BIEU_THUE', 'K_THUC_THE', 'K_TIEN_LE']),
  }),
  dao_3_do_thi: Object.freeze({
    id: 'dao_3_do_thi',
    ten: 'Dao 3: Cau luat khu lap & Do thi loai tru',
    taiKhoan: Object.freeze(['tk5', 'tk6']),
    duong: Object.freeze(['/do-thi']),
    duLieuChinh: Object.freeze(['K_CAU_LUAT', 'K_LOAI_TRU_DO_THI', 'K_LIEN_TUONG']),
  }),
  dao_4_goi_bac: Object.freeze({
    id: 'dao_4_goi_bac',
    ten: 'Dao 4: Goi luat nguyen van <= 6.5 KB',
    taiKhoan: Object.freeze(['tk7', 'tk8']),
    duong: Object.freeze(['/goi', '/goi-nhom']),
    duLieuChinh: Object.freeze(['luat-goc', 'cau_luat_6.5kb']),
  }),
  dao_5_thue_chinh_sach: Object.freeze({
    id: 'dao_5_thue_chinh_sach',
    ten: 'Dao 5: Thue, Chinh sach & Moc hieu luc',
    taiKhoan: Object.freeze(['tk9', 'tk10']),
    duong: Object.freeze(['/thue']),
    duLieuChinh: Object.freeze(['tax.json', 'vat-reduction', 'policyByHs']),
  }),
});

/**
 * Bang phan tuyen chuan cho toan bo 16 tep trong api/.
 */
const BANG_DINH_TUYEN_16_API_CF = Object.freeze([
  Object.freeze({ tep: 'api/tax.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Tra thue theo ma 8 so + vatReduction + mfnTemporary' }),
  Object.freeze({ tep: 'api/notes.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Chu giai chuong/nhom nguyen van' }),
  Object.freeze({ tep: 'api/kg_chapter.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Tom tat tri thuc theo chuong' }),
  Object.freeze({ tep: 'api/customs-types.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Ma loai hinh XNK tinh' }),
  Object.freeze({ tep: 'api/destination-facts.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Du kien thi truong dich tinh' }),
  Object.freeze({ tep: 'api/so-tay-questions.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Cau hoi tat dinh theo nhom' }),
  Object.freeze({ tep: 'api/dataset.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: '23 tai nguyen tinh; demand va nhanh kin ve .120' }),
  Object.freeze({ tep: 'api/health.js', tang: 'CF_TRUC_TIEP', dao: ['dao_1_buoc0'], ghiChu: 'Kiem song cua Cua Tong va 5 dao' }),
  Object.freeze({ tep: 'api/search.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_2_chi_muc', 'dao_3_do_thi'], ghiChu: 'Tim ung vien qua chi muc nguoc phi-CPU' }),
  Object.freeze({ tep: 'api/classify.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0', 'dao_2_chi_muc', 'dao_3_do_thi', 'dao_4_goi_bac'], ghiChu: 'Cong khai hang hoa; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/describe.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_4_goi_bac', 'dao_5_thue_chinh_sach'], ghiChu: 'Sinh mo ta hang hoa cong khai; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/suggest.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0', 'dao_2_chi_muc', 'dao_3_do_thi', 'dao_4_goi_bac', 'dao_5_thue_chinh_sach'], ghiChu: 'Luong cong khai hang hoa; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/identify.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0'], ghiChu: 'Buoc 0 va tra web oz-b0-tra cong khai; ho so noi bo ve .120' }),
  Object.freeze({ tep: 'api/ho-so-ma.js', tang: 'NOI_BO_120_RIENG_TU', dao: ['dao_4_goi_bac'], ghiChu: 'Duong doc goi bac cong khai len Dao 4; quyen noi bo giu o .120' }),
  Object.freeze({ tep: 'api/feedback.js', tang: 'NOI_BO_120_RIENG_TU', dao: [], ghiChu: 'Ghi phan hoi va so S5 chi giu tai .120' }),
  Object.freeze({ tep: 'api/tariff.js', tang: 'NOI_BO_120_RIENG_TU', dao: [], ghiChu: 'Cap nhat bieu thue quan tri tai .120 va goi xoa dem' }),
]);

const TRONG_SO_5_DAO = Object.freeze({
  K_THUONG_MAI: 30,
  K_THUC_THE: 26,
  K_DE_NHAM: 24,
  K_BIEU_THUE: 22,
  K_TIEN_LE: 18,
  K_CAU_LUAT: 16,
  K_LOAI_TRU_DO_THI: 16,
  K_LIEN_TUONG: 14,
});

const TU_DUNG_CHI_MUC = new Set([
  'bằng', 'dùng', 'cho', 'trong', 'để', 'của', 'và', 'hoặc', 'các', 'loại',
  'những', 'có', 'không', 'với', 'từ', 'đến', 'trên', 'dưới', 'làm', 'khi',
  'như', 'một', 'công', 'suất', 'kích', 'thước', 'nhóm', 'chương', 'phần',
  'khác', 'gắn', 'sản', 'phẩm', 'thiết', 'bị', 'thường',
  'bang', 'dung', 'de', 'cua', 'va', 'hoac', 'cac', 'loai',
  'nhung', 'co', 'khong', 'voi', 'tu', 'den', 'tren', 'duoi', 'lam', 'khi',
  'nhu', 'mot', 'cong', 'suat', 'kich', 'thuoc', 'nhom', 'chuong', 'phan',
  'khac', 'gan', 'san', 'pham', 'thiet', 'bi', 'thuong',
  'none', 'null', 'for', 'and', 'with', 'the', 'other', 'of', 'in', 'to', 'from', 'not',
]);

const RE_RANH_GIOI_MENH_DE = /[,;|/\n()[\]{}]+|\s[-–—]\s/u;
const RE_TOKEN_CHI_MUC = /[\p{L}\p{N}\u3400-\u9fff]+/gu;
const RE_KICH_THUOC_DON_VI_CM = /^\d+(?:[.,x×*]\d+)*(?:mm|cm|dm|m|km|mg|g|kg|t|ml|l|w|kw|mw|v|kv|vac|vdc|a|ma|mah|hz|khz|mhz|ghz|bar|mpa|kpa|psi|rpm|pcs|inch|in|ft)$/iu;
const RE_PHAN_TRAM_SO_CM = /^\d+(?:[.,]\d+)*x\d+(?:[.,]\d+)*$/iu;

function coDauTiengVietCm(s) {
  const t = String(s ?? '');
  return /[\u0300-\u036f]/.test(t.normalize('NFD')) || /[đĐ]/.test(t);
}

function laTokenRacChiMuc(tok) {
  if (!tok || tok.length < 2) return true;
  if (TU_DUNG_CHI_MUC.has(tok)) return true;
  if (RE_KICH_THUOC_DON_VI_CM.test(tok) || RE_PHAN_TRAM_SO_CM.test(tok)) return true;
  return false;
}

function boDauTiengViet(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'));
}

function chuanLatin(s) {
  return boDauTiengViet(String(s ?? '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function chonKhoaNeoCum(cum) {
  const goc = String(cum ?? '').normalize('NFC').trim();
  if (!goc) return null;
  if (RE_CJK_CF.test(goc)) {
    const hanSach = goc.replace(/\s+/g, '');
    const m = /[\u3400-\u9fff\uf900-\ufaff]+/.exec(hanSach);
    if (!m) return null;
    const seg = m[0];
    return seg.length >= 2 ? `zh:${seg.slice(0, 2)}` : `zh:${seg}`;
  }
  const latin = chuanLatin(goc);
  if (!latin) return null;
  const tokens = latin.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  let totNhat = tokens[0];
  for (const t of tokens) {
    if (t.length > totNhat.length) totNhat = t;
  }
  return `la:${totNhat}`;
}

function rutTapKhoaNeoTuVanBan(vanBan) {
  const goc = String(vanBan ?? '').normalize('NFC').trim();
  const tap = new Set();
  if (!goc) return [];
  const latin = chuanLatin(goc);
  if (latin) {
    for (const tk of latin.split(/\s+/).filter(Boolean)) {
      tap.add(`la:${tk}`);
    }
  }
  if (RE_CJK_CF.test(goc)) {
    const hanSach = goc.replace(/\s+/g, '');
    for (let i = 0; i < hanSach.length; i += 1) {
      if (!RE_CJK_CF.test(hanSach[i])) continue;
      tap.add(`zh:${hanSach[i]}`);
      if (i + 1 < hanSach.length && RE_CJK_CF.test(hanSach[i + 1])) {
        tap.add(`zh:${hanSach.slice(i, i + 2)}`);
      }
    }
  }
  return [...tap];
}

/**
 * `locBanGhi` (tuỳ chọn, chỉ dùng khi ĐO): ({ loai, banGhi }) => false để bỏ một bản ghi có nguồn thông báo phân loại
 * khỏi gói (loai: 'thuong-mai' | 'de-nham' | 'tien-le' | 'thong-bao'). Thước đo hội thoại dùng để bỏ nửa THU của bộ thử,
 * như chế độ nua-duc ở nhà. Mặc định không lọc: gói chạy thật giữ đủ mọi thông báo.
 */
function xayDuLieuDao1({ thuMucGoc = GOC_MAC_DINH, dsTuDienChuan = [], taxMap = null, locBanGhi = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const td = napTuDienBuoc0(path.join(goc, 'data', 'buoc-0', 'tu-dien'));
  const tradeDoc = docJsonAnToan(path.join(goc, 'data', 'trade-synonyms.json'), {});
  const confDoc = docJsonAnToan(path.join(goc, 'data', 'confusion-pairs.json'), {});
  const bangThue = taxMap || docJsonAnToan(path.join(goc, 'data', 'tax.json'), {});
  const tatCaMa8 = Object.keys(bangThue || {}).filter((k) => /^\d{8}$/.test(k));

  const mucTra = [];

  for (let i = 0; i < (dsTuDienChuan || []).length; i += 1) {
    const m = dsTuDienChuan[i];
    if (!m || !m.maHsChot) continue;
    const khoaChuan = String(m.khoaChuan || m.tenHangGoc || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    const cumKhop = [...new Set([m.khoaChuan, m.tenHangGoc, m.tenBanChatVi, ...(m.cumDinhDanh || [])].map((x) => String(x || '').normalize('NFC').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 2))];
    if (!cumKhop.length) continue;
    const laBoPhan = Boolean(m.laBoPhan);
    const loaiTruRieng = Array.isArray(m.cumLoaiTru) ? m.cumLoaiTru.filter(Boolean) : [];
    const cumLoaiTru = laBoPhan
      ? [...new Set(loaiTruRieng)]
      : [...new Set([...CUM_LOAI_TRU_MAC_DINH, ...loaiTruRieng])];
    mucTra.push({
      id: `ct:${m.id || `tdc-${i}`}`,
      nguon: 'cua_tat',
      duLieu: {
        maHs: String(m.maHsChot),
        khoaChuan: khoaChuan || cumKhop[0],
        laBoPhan,
        cumKhop,
        cumLoaiTru,
        dieuKienBatBuoc: Array.isArray(m.dieuKienBatBuoc) ? m.dieuKienBatBuoc : [],
      },
    });
  }

  for (const m of td?.muc || []) {
    if (!m || !m.id || !Array.isArray(m.cumGoc) || !m.cumGoc.length) continue;
    mucTra.push({
      id: `b0:${m.id}`,
      nguon: 'buoc0_tu_dien',
      duLieu: {
        idGoc: m.id,
        mien: m.mien || null,
        nhom4DoiChieu: Array.isArray(m.nhom4DoiChieu) ? m.nhom4DoiChieu : [],
        cumKhop: m.cumGoc.filter(Boolean),
        cumLoaiTru: Array.isArray(m.cumLoaiTru) ? m.cumLoaiTru.filter(Boolean) : [],
        cauTruyVanCuaA: m.cauTruyVanCuaA || null,
        tenBanChatVi: m.tenBanChatVi || null,
        nhomChucNang: m.nhomChucNang || null,
      },
    });
  }

  for (let i = 0; i < CUM_BAN_CHAT_ZH_S1.length; i += 1) {
    const [zh, info] = CUM_BAN_CHAT_ZH_S1[i];
    mucTra.push({
      id: `zh1:${String(i).padStart(2, '0')}`,
      nguon: 'cum_zh_s1',
      duLieu: {
        cumKhop: [zh],
        cumLoaiTru: [],
        cauTruyVanCuaA: info.cuaA,
        tenBanChatVi: info.vi,
        nhomChucNang: info.nhom,
      },
    });
  }

  for (const e of tradeDoc?.entries || []) {
    if (!e || !e.id || !Array.isArray(e.terms) || !e.terms.length) continue;
    if (typeof locBanGhi === 'function' && !locBanGhi({ loai: 'thuong-mai', banGhi: e })) continue;
    const dsMa4 = new Set();
    for (const c of e.candidates || []) {
      const hs = String(c?.hs || c?.hsCode || '').replace(/\D/g, '');
      if (hs.length < 4) continue;
      if (hs.length === 8) {
        if (tatCaMa8.length > 0 && !bangThue[hs]) continue;
      } else if (tatCaMa8.length > 0 && !tatCaMa8.some((k) => k.startsWith(hs))) {
        continue;
      }
      dsMa4.add(hs.slice(0, 4));
    }
    if (!dsMa4.size) continue;
    mucTra.push({
      id: `tm:${e.id}`,
      nguon: 'thuong_mai',
      duLieu: {
        idGoc: e.id,
        cumKhop: e.terms.filter(Boolean),
        cumLoaiTru: Array.isArray(e.excludeIfAny) ? e.excludeIfAny.filter(Boolean) : [],
        dsMa4: [...dsMa4],
      },
    });
  }

  for (const e of confDoc?.entries || []) {
    if (!e || !e.id || !Array.isArray(e.aliases) || !e.aliases.length) continue;
    if (typeof locBanGhi === 'function' && !locBanGhi({ loai: 'de-nham', banGhi: e })) continue;
    const aliases = e.aliases.filter((a) => chuanLatin(a).length >= 3);
    if (!aliases.length) continue;
    const dsMa4 = new Set();
    for (const hs of [...(e.correctHs || []), ...(e.declaredHs || [])]) {
      const ma4 = rutMa4TuHs(hs);
      if (ma4) dsMa4.add(ma4);
    }
    if (!dsMa4.size) continue;
    mucTra.push({
      id: `dn:${e.id}`,
      nguon: 'de_nham',
      duLieu: {
        idGoc: e.id,
        cumKhop: aliases,
        cumLoaiTru: [],
        dsMa4: [...dsMa4],
      },
    });
  }

  mucTra.sort((a, b) => a.id.localeCompare(b.id));

  const neoMap = new Map();
  for (const muc of mucTra) {
    for (const cum of muc.duLieu.cumKhop || []) {
      const khoa = chonKhoaNeoCum(cum);
      if (!khoa) continue;
      if (!neoMap.has(khoa)) neoMap.set(khoa, new Set());
      neoMap.get(khoa).add(muc.id);
    }
  }

  const neoCumRows = [...neoMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([khoa, tap]) => ({ loai: 'neo_cum', khoa, mucIds: [...tap].sort() }));

  const numericTermContext = Array.isArray(tradeDoc?.numericTermContext) ? tradeDoc.numericTermContext.filter(Boolean) : [];
  return { mucTra, neoCumRows, numericTermContext };
}

function tachTuChiMuc(s, { choPhepCum3 = false, themKhongDau = false } = {}) {
  const goc = String(s ?? '').normalize('NFC').trim();
  if (!goc) return [];
  const out = [];
  const seen = new Set();
  const them = (t) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };

  const coDauGoc = coDauTiengVietCm(goc);
  const laChuTrungGoc = RE_CJK_CF.test(goc);
  const batKhongDau = themKhongDau || (!coDauGoc && !laChuTrungGoc);

  for (const manhRaw of goc.split(RE_RANH_GIOI_MENH_DE)) {
    const manh = manhRaw.normalize('NFC').toLowerCase().trim();
    if (!manh) continue;
    const raw = (manh.match(RE_TOKEN_CHI_MUC) || []).filter((t) => !laTokenRacChiMuc(t));
    if (!raw.length) continue;

    const latinSeq = [];
    const xaCumLatin = () => {
      for (let i = 0; i < latinSeq.length; i += 1) {
        const u = latinSeq[i];
        them(u);
        if (i + 1 < latinSeq.length) {
          const bg = `${u} ${latinSeq[i + 1]}`;
          them(bg);
          if (batKhongDau) {
            const bg0 = boDauTiengViet(bg);
            if (!themKhongDau || bg0 !== bg) them(`kd:${bg0}`);
          }
        }
        if (choPhepCum3 && i < 6 && i + 2 < latinSeq.length) {
          them(`${u} ${latinSeq[i + 1]} ${latinSeq[i + 2]}`);
        }
      }
      latinSeq.length = 0;
    };

    for (const tu of raw) {
      if (RE_CJK_CF.test(tu)) {
        xaCumLatin();
        them(tu);
        for (let j = 0; j < tu.length - 1; j += 1) them(tu.slice(j, j + 2));
      } else {
        latinSeq.push(tu);
      }
    }
    xaCumLatin();
  }
  return out;
}

function chuanDsChuong(dsChuong) {
  if (!Array.isArray(dsChuong) || dsChuong.length === 0) return null;
  const tap = new Set();
  for (const c of dsChuong) {
    const ch = String(c ?? '').trim().padStart(2, '0');
    if (/^\d{2}$/.test(ch)) tap.add(ch);
  }
  return tap.size ? tap : null;
}

function rutMa4TuId(id) {
  const m = /^(?:bieu|nhom|pn|sen|wco):(\d{4,8})(?::|$)/.exec(String(id || '').trim());
  return m ? m[1].slice(0, 4) : null;
}

function rutMa4TuHs(hs) {
  const d = String(hs ?? '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(0, 4) : null;
}

function docJsonAnToan(tep, macDinh = null) {
  try {
    if (!fs.existsSync(tep)) return macDinh;
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } catch {
    return macDinh;
  }
}

function docJsonl(tep, xuLy) {
  if (!fs.existsSync(tep)) return;
  const raw = fs.readFileSync(tep, 'utf8');
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      xuLy(JSON.parse(line));
    } catch {
      // bo qua dong hong cu phap
    }
  }
}

function tinhSha256(s) {
  return createHash('sha256').update(String(s ?? ''), 'utf8').digest('hex');
}

/**
 * Ham chon ban sao (2 tai khoan trong cung 1 Dao) bang bam tat dinh.
 */
function chonBanSaoTheoBam(capTaiKhoan, khoaBam) {
  const ds = Array.isArray(capTaiKhoan) ? capTaiKhoan.filter(Boolean) : [];
  if (!ds.length) return null;
  const hex = tinhSha256(khoaBam).slice(0, 8);
  const n = Number.parseInt(hex, 16);
  const idx = n - Math.floor(n / ds.length) * ds.length;
  return ds[idx];
}

function ghiMucChiMuc(khoaMap, khoa, ma4, kenh, trongSo) {
  if (!khoa || !/^\d{4}$/.test(ma4 || '') || ma4.startsWith('98')) return;
  if (!khoaMap.has(khoa)) khoaMap.set(khoa, new Map());
  const kenhKey = `${ma4}\u0000${kenh}`;
  const m = khoaMap.get(khoa);
  const cu = m.get(kenhKey) || 0;
  if (trongSo > cu) m.set(kenhKey, trongSo);
}

function tinhIdfVaCatDanhSach({ khoaMap, tranMoiKhoa = 48, kenhCoDinh = null } = {}) {
  const tapTatCaMa4 = new Set();
  const doRongNhom = new Map();
  for (const m of khoaMap.values()) {
    for (const k of m.keys()) {
      const ma4 = k.split('\u0000')[0];
      tapTatCaMa4.add(ma4);
      doRongNhom.set(ma4, (doRongNhom.get(ma4) || 0) + 1);
    }
  }
  const tongNhom = Math.max(1, tapTatCaMa4.size);

  const outMap = new Map();
  for (const [khoa, m] of khoaMap.entries()) {
    const ma4DuyNhat = new Set();
    for (const k of m.keys()) ma4DuyNhat.add(k.split('\u0000')[0]);
    const df = ma4DuyNhat.size || 1;
    const laTuDonPhoBien = !khoa.includes(' ') && !khoa.startsWith('kd:') && tongNhom >= 200 && df > Math.floor(tongNhom * 0.22);
    const idf = laTuDonPhoBien
      ? 1
      : Math.max(2, Math.round(10 * Math.log(1 + (tongNhom + 1) / (df + 0.5))));

    const arr = [...m.entries()]
      .map(([k, wCoSo]) => {
        const [ma4, kenh] = k.split('\u0000');
        return {
          ma4,
          kenh: kenhCoDinh || kenh,
          w: Math.round(wCoSo * idf),
          rong: doRongNhom.get(ma4) || 0,
        };
      })
      .sort((a, b) => (b.w - a.w) || (a.rong - b.rong) || a.ma4.localeCompare(b.ma4) || a.kenh.localeCompare(b.kenh))
      .slice(0, tranMoiKhoa)
      .map(({ ma4, kenh, w }) => ({ ma4, kenh, w }));
    outMap.set(khoa, arr);
  }
  return outMap;
}

function trongSoToken(tk, w1, w2, w3 = null) {
  if (tk.startsWith('kd:')) return Math.max(w1, Math.round(w2 * 0.8));
  const soKhoang = (tk.match(/ /g) || []).length;
  if (soKhoang >= 2 && w3 !== null) return w3;
  if (soKhoang >= 1) return w2;
  return w1;
}

/**
 * Xay chi muc nguoc cho Dao 2 (K_BIEU_THUE, K_THUC_THE, K_TIEN_LE) tu dung nguon goc.
 */
function xayChiMucNguocDao2({ thuMucGoc = GOC_MAC_DINH, dsChuong = null, locBanGhi = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);
  const khoaMap = new Map();
  let soBanGhi = 0;

  // 1. K_BIEU_THUE tu ten-nut.json (4/6 so) + data/tax.json + data/synonyms.json
  const tenNut = docJsonAnToan(path.join(goc, 'data', 'bieu-thue', '2026.04.05', 'ten-nut.json'), {});
  for (const [nguonTen, heSo] of [[tenNut?.tenMa, 1], [tenNut?.ten, 0.85]]) {
    for (const [ma, info] of Object.entries(nguonTen || {})) {
      if (!/^\d{4,6}$/.test(ma)) continue;
      const ma4 = ma.slice(0, 4);
      if (chuongSet && !chuongSet.has(ma4.slice(0, 2))) continue;
      const text = `${info?.tenVi || ''} ${info?.tenEn || ''}`;
      for (const tk of tachTuChiMuc(text, { choPhepCum3: true, themKhongDau: true })) {
        const w = Math.round(trongSoToken(tk, 4, 10, 14) * heSo);
        ghiMucChiMuc(khoaMap, tk, ma4, 'K_BIEU_THUE', w);
      }
      soBanGhi += 1;
    }
  }

  const tax = docJsonAnToan(path.join(goc, 'data', 'tax.json'), {});
  for (const [hs, row] of Object.entries(tax || {})) {
    const ma4 = rutMa4TuHs(hs);
    if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
    const text = `${row?.vn || ''} ${row?.en || ''}`;
    for (const tk of tachTuChiMuc(text, { themKhongDau: true })) {
      ghiMucChiMuc(khoaMap, tk, ma4, 'K_BIEU_THUE', trongSoToken(tk, 2, 6));
    }
    soBanGhi += 1;
  }

  const syn = docJsonAnToan(path.join(goc, 'data', 'synonyms.json'), {});
  for (const [khoaMa, ds] of Object.entries(syn?.muc || {})) {
    if (!Array.isArray(ds)) continue;
    for (const m of ds) {
      const ma4 = rutMa4TuHs(m?.nguon?.ma || khoaMa || m?.hs || m?.ma || m?.code);
      if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
      const text = `${m?.en || ''} ${m?.vi || ''} ${m?.tuKhoa || ''} ${m?.ten || ''}`;
      for (const tk of tachTuChiMuc(text)) {
        ghiMucChiMuc(khoaMap, tk, ma4, 'K_BIEU_THUE', trongSoToken(tk, 3, 7));
      }
      soBanGhi += 1;
    }
  }

  // 2. K_THUC_THE tu data/thuc-the/<cc>.jsonl (uu tien ten chinh & lop LUAT/HUONG_DAN, bo qua vaCham)
  const ttDir = path.join(goc, 'data', 'thuc-the');
  if (fs.existsSync(ttDir)) {
    for (const f of fs.readdirSync(ttDir).sort()) {
      const mCh = /^(\d{2})\.jsonl$/.exec(f);
      if (!mCh) continue;
      if (chuongSet && !chuongSet.has(mCh[1])) continue;
      docJsonl(path.join(ttDir, f), (tt) => {
        if (!tt || !tt.id) return;
        const dsMa4 = new Set();
        if (tt.chot?.ma) {
          const c4 = rutMa4TuHs(tt.chot.ma);
          if (c4) dsMa4.add(c4);
        }
        for (const t of tt.thuoc || []) {
          const n4 = rutMa4TuId(t?.nut);
          if (n4) dsMa4.add(n4);
        }
        if (!dsMa4.size) return;

        if (tt.ten) {
          for (const tk of tachTuChiMuc(tt.ten, { choPhepCum3: true, themKhongDau: true })) {
            const w = trongSoToken(tk, 4, 11, 16);
            for (const ma4 of dsMa4) ghiMucChiMuc(khoaMap, tk, ma4, 'K_THUC_THE', w);
          }
        }
        for (const x of Array.isArray(tt.tenKhac) ? tt.tenKhac : []) {
          if (!x?.ten || x.vaCham) continue;
          const laChuan = x.lop && x.lop !== 'BO_TRO';
          for (const tk of tachTuChiMuc(x.ten, { choPhepCum3: laChuan })) {
            const w = laChuan ? trongSoToken(tk, 3, 9, 13) : trongSoToken(tk, 2, 6);
            for (const ma4 of dsMa4) ghiMucChiMuc(khoaMap, tk, ma4, 'K_THUC_THE', w);
          }
        }
        soBanGhi += 1;
      });
    }
  }

  // 3. K_TIEN_LE tu data/precedents.json + data/luat-goc/thong-bao.jsonl
  const prec = docJsonAnToan(path.join(goc, 'data', 'precedents.json'), {});
  for (const [k, ds] of Object.entries(prec || {})) {
    const ma4Default = rutMa4TuHs(k);
    if (!Array.isArray(ds)) continue;
    for (const item of ds) {
      const ma4 = rutMa4TuHs(item?.finalHsCode || item?.hsCode || ma4Default);
      if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
      if (typeof locBanGhi === 'function' && !locBanGhi({ loai: 'tien-le', banGhi: item })) continue;
      for (const tk of tachTuChiMuc(item?.productName || '')) {
        ghiMucChiMuc(khoaMap, tk, ma4, 'K_TIEN_LE', trongSoToken(tk, 1, 5));
      }
      soBanGhi += 1;
    }
  }
  docJsonl(path.join(goc, 'data', 'luat-goc', 'thong-bao.jsonl'), (tb) => {
    if (!tb || tb.conTrongBieu === false) return;
    if (typeof locBanGhi === 'function' && !locBanGhi({ loai: 'thong-bao', banGhi: tb })) return;
    const ma4 = rutMa4TuHs(tb.maLucBanHanh);
    if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) return;
    for (const tk of tachTuChiMuc(tb.nguyenVan || '')) {
      ghiMucChiMuc(khoaMap, tk, ma4, 'K_TIEN_LE', trongSoToken(tk, 1, 5));
    }
    soBanGhi += 1;
  });

  // Nhan IDF va cat <= 48 ma4 diem cao nhat moi khoa
  const mucTheoKhoa = tinhIdfVaCatDanhSach({ khoaMap, tranMoiKhoa: 48 });
  return { mucTheoKhoa, soKhoa: mucTheoKhoa.size, soBanGhi };
}

/**
 * Truy van Dao 2 tren chi muc nguoc: tach top 15 moi kenh kem hang noi kenh.
 */
function truyVanDao2TuChiMuc(chiMuc, dsTruyVan) {
  const queries = Array.isArray(dsTruyVan) ? dsTruyVan : [dsTruyVan];
  const mucTheoKhoa = chiMuc?.mucTheoKhoa;
  if (!(mucTheoKhoa instanceof Map)) return [];

  const diemTheoKenh = new Map();
  for (const rawQ of queries) {
    const tokens = tachTuChiMuc(rawQ, { choPhepCum3: true });
    for (const tk of tokens) {
      const ds = mucTheoKhoa.get(tk);
      if (!ds) continue;
      for (const hit of ds) {
        if (!diemTheoKenh.has(hit.kenh)) diemTheoKenh.set(hit.kenh, new Map());
        const m = diemTheoKenh.get(hit.kenh);
        m.set(hit.ma4, (m.get(hit.ma4) || 0) + hit.w);
      }
    }
  }

  const out = [];
  for (const [kenh, m] of diemTheoKenh.entries()) {
    const topKenh = [...m.entries()]
      .map(([ma4, diem]) => ({ ma4, kenh, diem }))
      .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
      .slice(0, 15);
    for (let idx = 0; idx < topKenh.length; idx += 1) {
      out.push({ ...topKenh[idx], hang: idx + 1 });
    }
  }
  return out;
}

/**
 * Xay du lieu Dao 3: cau luat da khu lap (chi giu id co dau #) + canh loai sang.
 */
function xayDuLieuDao3({ thuMucGoc = GOC_MAC_DINH, dsChuong = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);
  const luatDir = path.join(goc, 'data', 'luat-goc');
  const van = new Map();

  if (fs.existsSync(luatDir)) {
    for (const f of fs.readdirSync(luatDir).sort()) {
      if (!f.endsWith('.jsonl') || f === 'thong-bao.jsonl') continue;
      docJsonl(path.join(luatDir, f), (o) => {
        if (!o || !o.id || typeof o.nguyenVan !== 'string') return;
        const mCh = /^(?:bieu|chuong|nhom|pn|wco):(\d{2})/.exec(o.id);
        if (chuongSet && mCh && !chuongSet.has(mCh[1])) return;
        van.set(o.id, o.nguyenVan.normalize('NFC'));
      });
    }
  }

  const cauLuat = [];
  const chiMucCau = new Map();
  const cauDir = path.join(luatDir, 'cau');
  if (fs.existsSync(cauDir)) {
    for (const f of fs.readdirSync(cauDir).sort()) {
      if (!f.endsWith('.jsonl') || f === 'thong-bao.jsonl') continue;
      docJsonl(path.join(cauDir, f), (o) => {
        const id = String(o?.id || '');
        const idx = id.lastIndexOf('#');
        if (idx < 0) return; // Bat buoc co # de khu lap dong nut goc
        const nut = id.slice(0, idx);
        const v = van.get(nut);
        if (v == null || typeof o.tu !== 'number' || typeof o.den !== 'number') return;
        const text = v.slice(o.tu, o.den);
        const ma4 = rutMa4TuId(nut);
        cauLuat.push({ id, nut, ma4, chu: text, tu: o.tu, den: o.den });
        if (ma4) {
          const heSoNut = nut.startsWith('bieu:') ? 2 : 1;
          for (const tk of tachTuChiMuc(text)) {
            ghiMucChiMuc(chiMucCau, tk, ma4, 'K_CAU_LUAT', trongSoToken(tk, 1, 4) * heSoNut);
          }
        }
      });
    }
  }

  const canhLoaiSang = [];
  const chiMucLoaiSang = new Map();
  const nghiaDir = path.join(luatDir, 'nghia-canh');
  if (fs.existsSync(nghiaDir)) {
    for (const f of fs.readdirSync(nghiaDir).sort()) {
      if (!f.endsWith('.jsonl')) continue;
      docJsonl(path.join(nghiaDir, f), (e) => {
        if (!e || e.trangThai !== 'KHOP' || e.loai !== 'LOAI_SANG') return;
        const dichMa4 = rutMa4TuId(e.den);
        const gocMa4 = rutMa4TuId(e.tu);
        if (!dichMa4) return;
        if (chuongSet && !chuongSet.has(dichMa4.slice(0, 2)) && (!gocMa4 || !chuongSet.has(gocMa4.slice(0, 2)))) {
          return;
        }
        const dieuKien = String(e.dieuKien || '').normalize('NFC');
        canhLoaiSang.push({
          tu: e.tu,
          gocMa4,
          dichMa4,
          dieuKien,
        });
        const capKey = `${gocMa4 || ''}\u0000${dichMa4}`;
        for (const tk of tachTuChiMuc(dieuKien)) {
          if (!chiMucLoaiSang.has(tk)) chiMucLoaiSang.set(tk, new Map());
          const m = chiMucLoaiSang.get(tk);
          m.set(capKey, (m.get(capKey) || 0) + (tk.includes(' ') ? 3 : 1));
        }
      });
    }
  }

  const mucCauTheoKhoa = tinhIdfVaCatDanhSach({ khoaMap: chiMucCau, tranMoiKhoa: 36, kenhCoDinh: 'K_CAU_LUAT' });

  const tatCaKhoaDoThi = new Set([...mucCauTheoKhoa.keys(), ...chiMucLoaiSang.keys()]);
  const chiMucDoThiRows = [...tatCaKhoaDoThi]
    .sort((a, b) => a.localeCompare(b))
    .map((khoa) => {
      const dsCau = (mucCauTheoKhoa.get(khoa) || []).map((x) => [x.ma4, x.w]);
      const mLs = chiMucLoaiSang.get(khoa);
      const dsLs = mLs
        ? [...mLs.entries()]
            .map(([k, w]) => {
              const [gocMa4, dichMa4] = k.split('\u0000');
              return [gocMa4, dichMa4, w];
            })
            .sort((a, b) => (b[2] - a[2]) || a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))
        : [];
      return { loai: 'chi_muc_do_thi', khoa, cau: dsCau, loaiSang: dsLs };
    });

  return { van, cauLuat, mucCauTheoKhoa, canhLoaiSang, chiMucDoThiRows };
}

function truyVanDao3TuChiMuc(dao3, dsTruyVan) {
  const queries = Array.isArray(dsTruyVan) ? dsTruyVan : [dsTruyVan];
  const muc = dao3?.mucCauTheoKhoa;
  if (!(muc instanceof Map)) return { dsCau: [], dsLoaiTru: [] };

  const diemCau = new Map();
  const tapTu = new Set();
  for (const q of queries) {
    for (const tk of tachTuChiMuc(q)) {
      tapTu.add(tk);
      for (const hit of muc.get(tk) || []) {
        diemCau.set(hit.ma4, (diemCau.get(hit.ma4) || 0) + hit.w);
      }
    }
  }

  const dsCau = [...diemCau.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_CAU_LUAT', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
    .slice(0, 15)
    .map((x, idx) => ({ ...x, hang: idx + 1 }));

  const hatGiong = new Set(dsCau.slice(0, 8).map((x) => x.ma4));
  const tongCapLs = new Map();
  const nguongLs = tapTu.size >= 3 ? 3 : 1;
  for (const e of dao3.canhLoaiSang || []) {
    if (e.gocMa4 && !hatGiong.has(e.gocMa4)) continue;
    let trung = 0;
    for (const tk of tachTuChiMuc(e.dieuKien)) {
      if (tapTu.has(tk)) trung += tk.includes(' ') ? 3 : 1;
    }
    if (trung > 0) {
      const capKey = `${e.gocMa4 || ''}\u0000${e.dichMa4}`;
      tongCapLs.set(capKey, (tongCapLs.get(capKey) || 0) + trung);
    }
  }
  const loaiTruDiem = new Map();
  for (const [capKey, w] of tongCapLs.entries()) {
    if (w < nguongLs) continue;
    const dichMa4 = capKey.split('\u0000')[1];
    loaiTruDiem.set(dichMa4, (loaiTruDiem.get(dichMa4) || 0) + w);
  }
  const dsLoaiTru = [...loaiTruDiem.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_LOAI_TRU_DO_THI', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4))
    .slice(0, 6)
    .map((x, idx) => ({ ...x, hang: idx + 1 }));

  return { dsCau, dsLoaiTru };
}

/**
 * Xay goi chu luat nguyen van cho Dao 4 (moi manh <= TRAN_GOI_BYTE = 6.500 byte).
 */
/**
 * Gói Đạo 4: chữ nút luật nguyên văn (khớp `ghim-toa-do.chu(nut)`), cộng hai loại dòng phụ (#3122) để `chu(id)` trả lời đủ trên
 * Cloudflare mà không đổi lược đồ D1: `en:<mã>` là tên tiếng Anh chính thức (khớp `chu('en:<mã>')`), `cau:<nut>` là JSON
 * [[hậuTốCâu, tu, den], …] toạ độ các câu của nút đó (chữ câu = chữ nút cắt theo toạ độ, khớp `chu('<nut>#<k>')`).
 */
function xayGoiLuatDao4({ van, cauLuat, tenEn = null }) {
  const cauTheoNut = new Map();
  for (const c of cauLuat || []) {
    if (typeof c.tu !== 'number' || typeof c.den !== 'number') continue;
    const k = String(c.id).slice(String(c.nut).length + 1);
    if (!cauTheoNut.has(c.nut)) cauTheoNut.set(c.nut, []);
    cauTheoNut.get(c.nut).push([k, c.tu, c.den]);
  }
  const nutList = [
    ...(van instanceof Map ? van.entries() : []),
    ...(tenEn instanceof Map ? [...tenEn.entries()].map(([ma, ten]) => [`en:${ma}`, ten]) : []),
    ...[...cauTheoNut.entries()].map(([nut, ds]) => [`cau:${nut}`, JSON.stringify(ds)]),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  const goiRows = [];
  const goiTheoKhoa = new Map();

  for (const [nut, text] of nutList) {
    const manh = [];
    let cur = '';
    for (const ch of text) {
      const next = cur + ch;
      if (Buffer.byteLength(next, 'utf8') > TRAN_GOI_BYTE && cur.length > 0) {
        manh.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur.length > 0 || manh.length === 0) manh.push(cur);
    for (let i = 0; i < manh.length; i += 1) {
      const row = { khoa: nut, phan: i, soPhan: manh.length, noiDung: manh[i] };
      goiRows.push(row);
    }
    goiTheoKhoa.set(nut, manh);
  }

  const cauNhom = new Map();
  for (const c of cauLuat || []) {
    if (!c.ma4) continue;
    if (!cauNhom.has(c.ma4)) cauNhom.set(c.ma4, []);
    cauNhom.get(c.ma4).push([c.id, c.nut]);
  }
  const goiNhomRows = [...cauNhom.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([n4, ds]) => ({ n4, soCau: ds.length, lienQuan: ds.slice(0, 64) }));

  return { goiRows, goiNhomRows, goiTheoKhoa };
}

function taoDanhSachTruyVan5Dao(tenSach, cauTruyVanCuaA, cauTruyVanPhu = null) {
  const ds = [];
  const them = (s) => {
    const clean = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !ds.includes(clean)) ds.push(clean);
  };
  them(tenSach);
  them(cauTruyVanCuaA);
  them(cauTruyVanPhu);
  const manhDau = String(tenSach ?? '').split(/\s*[/|;\n]+\s*/)[0];
  if (manhDau) them(manhDau);
  return ds;
}

/**
 * Hop nhat ro ung vien tu 3 dao dau tien bang thu hang nghich dao (dong bo ADR-0016).
 */
function hopNhatRo5Dao({ roDao1 = [], roDao2 = [], roDao3 = [], gioiHanNhom = 18 } = {}) {
  const hoSo = new Map();
  const ghi = (arr) => {
    for (let idx = 0; idx < (arr || []).length; idx += 1) {
      const item = arr[idx];
      const ma4 = item?.ma4;
      const kenh = item?.kenh;
      if (!/^\d{4}$/.test(ma4 || '') || ma4.startsWith('98')) continue;
      const hang = Number.isFinite(item?.hang) && item.hang >= 1 ? item.hang : (idx + 1);
      if (!hoSo.has(ma4)) {
        hoSo.set(ma4, {
          ma4,
          kenhTimThay: [],
          hangTheoKenh: new Map(),
          hangTotNhat: hang,
          coHatGiongChinh: false,
        });
      }
      const m = hoSo.get(ma4);
      if (kenh) {
        const cu = m.hangTheoKenh.get(kenh);
        if (cu == null || hang < cu) m.hangTheoKenh.set(kenh, hang);
        if (!m.kenhTimThay.includes(kenh)) m.kenhTimThay.push(kenh);
        if ((kenh === 'K_THUONG_MAI' || kenh === 'K_THUC_THE') && hang <= 3) m.coHatGiongChinh = true;
        if (kenh === 'K_DE_NHAM' && hang <= 2) m.coHatGiongChinh = true;
      }
      if (hang < m.hangTotNhat) m.hangTotNhat = hang;
    }
  };

  ghi(roDao1);
  ghi(roDao2);
  ghi(roDao3);

  const tran = Number.isFinite(Number(gioiHanNhom)) && Number(gioiHanNhom) > 0 ? Math.floor(Number(gioiHanNhom)) : 18;
  return [...hoSo.values()]
    .map((m) => {
      let diemKenh = 0;
      for (const [kenh, hang] of m.hangTheoKenh.entries()) {
        diemKenh += (TRONG_SO_5_DAO[kenh] || 12) / (hang + 0.5);
      }
      const chiLoaiTru = m.kenhTimThay.length === 1 && m.kenhTimThay[0] === 'K_LOAI_TRU_DO_THI';
      const daDang = chiLoaiTru ? 2 : m.kenhTimThay.length * 14;
      const thuHang = chiLoaiTru ? 2 : 18 / (m.hangTotNhat + 0.5);
      const hatGiong = m.coHatGiongChinh ? 12 : 0;
      const tongDiem = Math.round((diemKenh + daDang + thuHang + hatGiong) * 100) / 100;
      return {
        ma4: m.ma4,
        kenhTimThay: m.kenhTimThay,
        hangTotNhat: m.hangTotNhat,
        tongDiem,
      };
    })
    .sort((a, b) => (b.tongDiem - a.tongDiem) || (a.hangTotNhat - b.hangTotNhat) || a.ma4.localeCompare(b.ma4))
    .slice(0, tran);
}

const TRUONG_THUE_DAO_5 = Object.freeze([
  'found', 'hsCode', 'nameVi', 'nameEn', 'moTaEn', 'unitVi', 'dvtEn', 'phienBan',
  'taxNkTt', 'taxNkPreferential', 'taxAcfta', 'taxVat', 'taxTtdb', 'taxXk', 'taxBvmt',
  'tariffQuota', 'mfnTemporary', 'mfnTemporaryNote', 'vatReduction', 'acfta', 'fta',
  'canCu', 'canCuChiTiet', 'policyByHs', 'policyLevel', 'policyStatus', 'policyNoteVi',
  'hasPolicyWarning', 'hasActionablePolicy', 'policyLines', 'vanBanQuanLy',
  'policyProcedures', 'warnings', 'nghiaVuChat', 'tariff', 'breadcrumb',
]);

const MOC_CHUYEN_GIAO_2027_MS = Date.parse('2026-12-31T17:00:00.000Z');
const ACFTA_PARTY_CODES = ['BN', 'KH', 'ID', 'LA', 'MY', 'MM', 'PH', 'SG', 'TH', 'VN', 'CN'];
const KY_TU_PHAN_TRAM_CF = String.fromCharCode(37);

function phanTichPhanDoanAcfta(text) {
  const m = String(text).trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:\(\s*-\s*([A-Z,\s]+)\))?$/);
  if (!m) return null;
  const rate = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(rate)) return null;
  const excludedCountries = m[2]
    ? m[2].split(',').map((c) => c.trim()).filter(Boolean)
    : [];
  return { rate, excludedCountries };
}

function phanTichAcftaDao5(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (text === '*') {
    return { raw: text, available: false, rate: null, excludedCountries: [], segments: [], needsReview: false };
  }
  const parts = text.split('/');
  const segments = parts.map(phanTichPhanDoanAcfta);
  if (segments.some((s) => s === null)) {
    return { raw: text, available: null, rate: null, excludedCountries: [], segments: [], needsReview: true };
  }
  const excludedCountries = [...new Set(segments.flatMap((s) => s.excludedCountries))];
  const sameRate = segments.every((s) => s.rate === segments[0].rate);
  const sameExcl = segments.every(
    (s) => s.excludedCountries.join(',') === segments[0].excludedCountries.join(','),
  );
  const single = segments.length === 1 || (sameRate && sameExcl);
  return {
    raw: text,
    available: true,
    rate: single ? segments[0].rate : null,
    excludedCountries,
    segments,
    needsReview: !single,
  };
}

function ganCanhBaoCaoHonMfn(result, mfn) {
  const raw = String(mfn ?? '').trim();
  if (mfn === null || raw === '' || !/^\d+(?:[.,]\d+)?$/.test(raw)) return result;
  const m = Number(raw.replace(',', '.'));
  if (!Number.isFinite(m)) return result;
  if (result.rate !== null && result.rate > m) {
    return {
      ...result,
      higherThanMfn: true,
      noteVi: `ACFTA ${result.rate}${KY_TU_PHAN_TRAM_CF} CAO HƠN MFN ${m}${KY_TU_PHAN_TRAM_CF} — nên khai MFN, không dùng C/O mẫu E.`,
    };
  }
  return result;
}

function tinhAcftaChoXuatXuDao5(raw, origin = 'CN', mfn = null) {
  const code = String(origin || '').trim().toUpperCase();
  const parsed = phanTichAcftaDao5(raw);
  if (!parsed) return null;

  if (!ACFTA_PARTY_CODES.includes(code)) {
    return { origin: code, eligible: false, rate: null, noteVi: `${code} không phải thành viên ACFTA — áp MFN hoặc FTA khác.` };
  }
  if (parsed.available === false) {
    return { origin: code, eligible: false, rate: null, noteVi: 'Dòng hàng không có ưu đãi ACFTA ("*") — áp MFN.' };
  }
  if (parsed.needsReview) {
    const allExcluded = parsed.segments.length > 0
      && parsed.segments.every((s) => s.excludedCountries.includes(code));
    const noneExcluded = parsed.segments.every((s) => !s.excludedCountries.includes(code));
    const rates = new Set(parsed.segments.map((s) => s.rate));
    if (noneExcluded && rates.size === 1) {
      return ganCanhBaoCaoHonMfn({
        origin: code,
        eligible: true,
        rate: parsed.segments[0].rate,
        noteVi: `ACFTA ${parsed.segments[0].rate}${KY_TU_PHAN_TRAM_CF} khi có C/O mẫu E hợp lệ.`,
      }, mfn);
    }
    if (allExcluded) {
      return { origin: code, eligible: false, rate: null, noteVi: `${code} bị loại trừ khỏi ưu đãi ACFTA ở mọi dòng con — áp MFN.` };
    }
    return {
      origin: code,
      eligible: null,
      rate: null,
      noteVi: `Biểu gốc có nhiều mức ACFTA cho mã này ("${parsed.raw}") — tra dòng 10 số trong Nghị định biểu thuế ACFTA trước khi khai.`,
    };
  }
  if (parsed.excludedCountries.includes(code)) {
    return {
      origin: code,
      eligible: false,
      rate: null,
      noteVi: `Hàng xuất xứ ${code} KHÔNG được hưởng mức ACFTA ${parsed.rate}${KY_TU_PHAN_TRAM_CF} ("${parsed.raw}") — áp MFN.`,
    };
  }
  return ganCanhBaoCaoHonMfn({
    origin: code,
    eligible: true,
    rate: parsed.rate,
    noteVi: `ACFTA ${parsed.rate}${KY_TU_PHAN_TRAM_CF} khi có C/O mẫu E hợp lệ.`,
  }, mfn);
}

/**
 * Chieu dong thue Dao 5 theo moc thoi gian va xuat xu (thuan JS, khop dao-worker.mjs).
 */
function chieuThueDao5TheoThoiDiem(banGhi, { nowMs = Date.now(), origin = null } = {}) {
  if (!banGhi || typeof banGhi !== 'object') return banGhi;
  const kq = { ...banGhi };
  const ms = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const effOrigin = origin ? String(origin).trim().toUpperCase() : null;

  if (ms >= MOC_CHUYEN_GIAO_2027_MS) {
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === true) {
      kq.vatRate = '10';
      kq.vatReduced = false;
      kq.vatReduction = {
        ...kq.vatReduction,
        rate: '10',
        alternateRate: kq.vatReduction.rate ?? kq.vatReduction.alternateRate ?? '8',
        reduced: false,
        eligible: false,
        severity: 'warning',
        noteVi: `Chính sách giảm GTGT theo 174/2025/NĐ-CP đã hết hạn ngày 31/12/2026; áp 10${KY_TU_PHAN_TRAM_CF}.`,
      };
    }
    // Dòng biểu nhiều mức (reduced null): chỉ mức 8 hết hạn, các mức còn lại giữ nguyên; rate là mức cao nhất, hoặc null khi có "*".
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === null) {
      const conLai = String(kq.taxVat ?? '').split('/').filter((x) => x !== '8');
      if (kq.vatReduction.rate === null) kq.vatRate = conLai.join('/');
      kq.vatReduction = {
        ...kq.vatReduction,
        severity: 'warning',
        noteVi: `Còn các mức ${conLai.map((x) => (x === '*' ? 'không chịu thuế' : `${x}${KY_TU_PHAN_TRAM_CF}`)).join(', ')}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: mức giảm 8${KY_TU_PHAN_TRAM_CF} theo 174/2025/NĐ-CP đã hết hạn ngày 31/12/2026.`,
      };
    }
    // Dòng biểu nhiều mức (reduced null): chỉ mức 8 hết hạn, các mức còn lại giữ nguyên; rate là mức cao nhất, hoặc null khi có "*".
    if (kq.vatReduction && kq.vatReduction.validUntil === '2026-12-31' && kq.vatReduction.reduced === null) {
      const conLai = String(kq.taxVat ?? '').split('/').filter((x) => x !== '8');
      if (kq.vatReduction.rate === null) kq.vatRate = conLai.join('/');
      kq.vatReduction = {
        ...kq.vatReduction,
        severity: 'warning',
        noteVi: `Còn các mức ${conLai.map((x) => (x === '*' ? 'không chịu thuế' : `${x}${KY_TU_PHAN_TRAM_CF}`)).join(', ')}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: mức giảm 8${KY_TU_PHAN_TRAM_CF} theo 174/2025/NĐ-CP đã hết hạn ngày 2026-12-31.`,
      };
    }
    if (kq.mfnTemporary && kq.mfnTemporary.validUntil === '2026-12-31') {
      delete kq.mfnTemporary;
      kq.mfnTemporaryNote = {
        status: 'HET_HAN',
        validUntil: '2026-12-31',
        baseRate: banGhi.taxNkPreferential ?? null,
        rate: null,
        lastPeriodTo: '2026-12-31',
      };
    }
  }

  if (effOrigin && effOrigin !== 'CN') {
    const rawAcfta = kq.taxAcfta ?? kq.acfta?.raw;
    if (rawAcfta !== undefined && rawAcfta !== null && String(rawAcfta).trim() !== '') {
      const parsed = phanTichAcftaDao5(rawAcfta);
      const forOrigin = tinhAcftaChoXuatXuDao5(rawAcfta, effOrigin, kq.taxNkPreferential ?? null);
      if (parsed && forOrigin) {
        kq.acfta = {
          ...(kq.acfta || parsed),
          forOrigin,
          ...(forOrigin.eligible ? { mauCO: 'E' } : {}),
        };
        if (!forOrigin.eligible && kq.acfta.mauCO && parsed.available === false) {
          delete kq.acfta.mauCO;
        }
      }
    }
  }

  return kq;
}

function dongGoiDongThueDao5(kq, { rawRow, mocThoiGian, ngayVn }) {
  const row = {};
  for (const truong of TRUONG_THUE_DAO_5) {
    if (kq[truong] !== undefined) row[truong] = kq[truong];
  }

  const vatTheoNgay = vatReductionOf(rawRow, mocThoiGian);
  if (vatTheoNgay) {
    row.vatReduction = vatTheoNgay;
  }

  const mfnTamTheoNgay = mfnTemporaryOf(kq.hsCode, {
    baseRate: rawRow?.mfn || null,
    now: mocThoiGian,
  });
  if (mfnTamTheoNgay?.mfnTemporary) {
    row.mfnTemporary = mfnTamTheoNgay.mfnTemporary;
    delete row.mfnTemporaryNote;
  } else if (mfnTamTheoNgay?.mfnTemporaryNote) {
    delete row.mfnTemporary;
    row.mfnTemporaryNote = mfnTamTheoNgay.mfnTemporaryNote;
  }

  if (row.acfta && typeof row.acfta === 'object' && row.acfta.nam !== undefined) {
    row.acfta = { ...row.acfta, nam: Number(ngayVn.slice(0, 4)) };
  }

  const soDongChinhSach = Array.isArray(kq.policyLines)
    ? kq.policyLines.length
    : (kq.policyByHs ? 1 : 0);

  row.hsCode = kq.hsCode;
  row.taxNkPreferential = kq.taxNkPreferential ?? null;
  row.vatRate = vatTheoNgay?.rate ?? kq.vatReduction?.rate ?? kq.taxVat ?? null;
  row.vatReduced = Boolean(vatTheoNgay ? vatTheoNgay.reduced : kq.vatReduction?.reduced);
  row.policyCount = soDongChinhSach;

  // Bao ve tran < 45.000 byte/dong cho SQL D1 (tranByteMoiTep = 60.000)
  const TRAN_DONG_DAO_5_BYTE = 44000;
  if (Buffer.byteLength(JSON.stringify(row), 'utf8') > TRAN_DONG_DAO_5_BYTE) {
    if (row.warnings && typeof row.warnings === 'object') {
      const w = { ...row.warnings };
      delete w.rawTextBeforeGate;
      delete w.rawSummaryBeforeGate;
      delete w.rawText;
      row.warnings = w;
    }
    if (Buffer.byteLength(JSON.stringify(row), 'utf8') > TRAN_DONG_DAO_5_BYTE && row.breadcrumb && typeof row.breadcrumb === 'object') {
      const b = { ...row.breadcrumb };
      delete b.scopeVi;
      delete b.excludesVi;
      row.breadcrumb = b;
    }
    if (Buffer.byteLength(JSON.stringify(row), 'utf8') > TRAN_DONG_DAO_5_BYTE && row.warnings?.legalCitations) {
      row.warnings = { ...row.warnings, legalCitations: row.warnings.legalCitations.slice(0, 8) };
    }
    if (Buffer.byteLength(JSON.stringify(row), 'utf8') > TRAN_DONG_DAO_5_BYTE && Array.isArray(row.policyProcedures)) {
      row.policyProcedures = row.policyProcedures.slice(0, 3);
    }
  }

  return row;
}

/**
 * Dong goi du lieu cho ca 5 dao Cloudflare tu kho goc va tinh bundleSha tat dinh.
 */
function dongGoi5DaoCloudflare({
  thuMucGoc = GOC_MAC_DINH,
  thuMucRa,
  dsChuong = null,
  ngayThamChieu = null,
  dsTuDienChuan = [],
  locBanGhi = null,
  hoSoChu = null,
  tepNao = null,
} = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);
  // Hồ sơ chữ (#3122) là chỉ mục BM25 của cả biểu nên chỉ đóng vào gói toàn biểu; gói cắt theo chương thì mặc định bỏ.
  const coHoSoChu = hoSoChu === null || hoSoChu === undefined ? !chuongSet : Boolean(hoSoChu);
  // Tệp não (#3122, lib/cloudflare/kho-tep-cf.js): dữ liệu tám module não đọc trong lượt, cho Cửa nạp từ Đạo 4. Như hồ sơ chữ:
  // mặc định chỉ đóng vào gói toàn biểu.
  const coTepNao = tepNao === null || tepNao === undefined ? !chuongSet : Boolean(tepNao);

  // Nap tu dien Buoc 0 va tenEn
  napTuDienBuoc0(path.join(goc, 'data', 'buoc-0', 'tu-dien'));
  napTenEnNhom4BieuThue();

  // Nap taxMap + Dao 1 + Dao 2 + Dao 3 + Dao 4
  const taxMap = docJsonAnToan(path.join(goc, 'data', 'tax.json'), {});
  const dao1 = xayDuLieuDao1({ thuMucGoc: goc, dsTuDienChuan, taxMap, locBanGhi });
  const dao2 = xayChiMucNguocDao2({ thuMucGoc: goc, dsChuong, locBanGhi });
  const dao3 = xayDuLieuDao3({ thuMucGoc: goc, dsChuong });
  const tenEn = new Map();
  for (const nut of dao3.van.keys()) {
    const m = /^bieu:(\d{4,8})$/.exec(nut);
    if (!m) continue;
    const ten = chu(`en:${m[1]}`);
    if (typeof ten === 'string' && ten) tenEn.set(m[1], ten);
  }
  const dao4 = xayGoiLuatDao4({ van: dao3.van, cauLuat: dao3.cauLuat, tenEn });

  // Dao 5: Tax lookup tren tap ma dai dien thuoc dsChuong (hoac toan bieu)
  const dsMaTax = Object.keys(taxMap || {})
    .filter((ma) => !chuongSet || chuongSet.has(ma.slice(0, 2)))
    .sort();
  const ngayVn = chuanNgayVn(ngayThamChieu || '2026-12-09');
  const mocThoiGian = new Date(`${ngayVn}T12:00:00+07:00`);
  const dao5Rows = [];
  for (const ma of dsMaTax) {
    const kq = buildTaxLookup(ma, { origin: 'CN' });
    if (kq && kq.found) {
      dao5Rows.push(dongGoiDongThueDao5(kq, { rawRow: taxMap[ma], mocThoiGian, ngayVn }));
    }
  }

  // Dao 1 rows: muc thong ke + cau hinh + toan bo tu dien Buoc 0 / Cua tat / Thuong mai / De nham cho D1
  const dao1Rows = [
    { loai: 'chuong', giaTri: chuongSet ? [...chuongSet].sort() : ['ALL'] },
    { loai: 'apiRoutes', soTepApi: BANG_DINH_TUYEN_16_API_CF.length },
    { loai: 'cau_hinh', khoa: 'numericTermContext', giaTri: dao1.numericTermContext || [] },
    ...dao1.mucTra.map((m) => ({ loai: 'muc_tra', ...m })),
    ...dao1.neoCumRows,
  ];

  const dao2Rows = [...dao2.mucTheoKhoa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([khoa, muc]) => ({ khoa, muc }));

  // Đạo 2 phần hồ sơ chữ: túi BM25 chương và nhóm (lib/cloudflare/ho-so-chu-cf.js), cùng bảng d2_chi_muc với khoá tiền tố 'hs:'.
  // Nguồn của hồ sơ chỉ gồm chữ luật, kho thực thể và nửa DUC thông báo phân loại (nửa THU không bao giờ được nạp).
  const goiHoSo = coHoSoChu ? dongGoiHoSoChuCf(dungHoSoChu({ thuMucData: path.join(goc, 'data') }).xuatChiMuc()) : null;
  const dao2HoSoRows = goiHoSo ? dongD1TuGoiHoSo(goiHoSo) : [];

  const dao3Rows = [
    ...dao3.cauLuat.map((c) => ({ loai: 'cau', id: c.id, nut: c.nut, ma4: c.ma4 })),
    ...dao3.canhLoaiSang.map((e) => ({ loai: 'loai_sang', tu: e.tu, gocMa4: e.gocMa4, dichMa4: e.dichMa4, dieuKien: e.dieuKien })),
    ...dao3.chiMucDoThiRows,
  ];

  const dinhDangJsonl = (arr) => arr.map((x) => JSON.stringify(x)).join('\n') + (arr.length ? '\n' : '');
  const buf1 = dinhDangJsonl(dao1Rows);
  const buf2 = dinhDangJsonl(dao2Rows);
  const buf3 = dinhDangJsonl(dao3Rows);
  const buf4 = dinhDangJsonl(dao4.goiRows);
  const buf4Nhom = dinhDangJsonl(dao4.goiNhomRows);
  const buf5 = dinhDangJsonl(dao5Rows);
  const buf2HoSo = dinhDangJsonl(dao2HoSoRows);
  const goiTepNao = coTepNao ? dongGoiTepNao(path.join(goc, 'data')) : null;
  const buf4TepNao = goiTepNao ? dinhDangJsonl(goiTepNao.dong) : '';

  // Gói không có hồ sơ chữ giữ nguyên bundleSha như trước khi thêm phần này.
  const bundleSha = tinhSha256([
    buf1, buf2, buf3, buf4, buf4Nhom, buf5, ...(buf2HoSo ? [buf2HoSo] : []), ...(buf4TepNao ? [`tep-nao\n${buf4TepNao}`] : []),
  ].join('\n----\n'));
  const manifest = {
    khuon: KHUON_CF_5_DAO,
    bundleSha,
    ngayVn,
    dsChuong: chuongSet ? [...chuongSet].sort() : null,
    soDong: {
      dao_1_buoc0: dao1Rows.length,
      dao_2_chi_muc: dao2Rows.length,
      dao_2_ho_so_tui: dao2HoSoRows.length,
      dao_3_do_thi: dao3Rows.length,
      dao_4_goi_bac: dao4.goiRows.length,
      dao_4_goi_nhom: dao4.goiNhomRows.length,
      dao_4_tep_nao: goiTepNao ? goiTepNao.dong.length : 0,
      dao_5_thue_chinh_sach: dao5Rows.length,
    },
  };

  if (thuMucRa) {
    const dir = path.resolve(thuMucRa);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'dao-1-buoc0.jsonl'), buf1, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-2-chi-muc.jsonl'), buf2, 'utf8');
    const tepTepNao = path.join(dir, 'dao-4-tep-nao.jsonl');
    if (buf4TepNao) fs.writeFileSync(tepTepNao, buf4TepNao, 'utf8');
    else if (fs.existsSync(tepTepNao)) fs.unlinkSync(tepTepNao);
    const tepHoSo = path.join(dir, 'dao-2-ho-so-tui.jsonl');
    if (buf2HoSo) fs.writeFileSync(tepHoSo, buf2HoSo, 'utf8');
    else if (fs.existsSync(tepHoSo)) fs.unlinkSync(tepHoSo);
    fs.writeFileSync(path.join(dir, 'dao-3-do-thi.jsonl'), buf3, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-4-goi-bac.jsonl'), buf4, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-4-goi-nhom.jsonl'), buf4Nhom, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-5-thue.jsonl'), buf5, 'utf8');
    fs.writeFileSync(path.join(dir, 'manifest-5-dao.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  return {
    manifest,
    boNho: { dao1, dao2, dao3, dao4, dao5Map: new Map(dao5Rows.map((r) => [r.hsCode, r])), dao2HoSo: goiHoSo, dao4TepNao: goiTepNao },
  };
}

async function goiDaoCoDuPhong({ dao, tenKhoaBam, thucThiBanSao, taiLieu }) {
  const cap = dao?.taiKhoan || [];
  const chinh = chonBanSaoTheoBam(cap, tenKhoaBam);
  const duPhong = cap.find((t) => t !== chinh) || null;
  const danhSach = duPhong ? [chinh, duPhong] : [chinh];
  let chuyenBan = 0;

  for (let i = 0; i < danhSach.length; i += 1) {
    const tk = danhSach[i];
    if (!tk) continue;
    try {
      const kq = await thucThiBanSao(dao.id, tk, taiLieu);
      return { ok: true, dao: dao.id, taiKhoan: tk, chuyenBan, kq };
    } catch (err) {
      if (i + 1 < danhSach.length) {
        chuyenBan += 1;
      } else {
        return { ok: false, dao: dao.id, taiKhoan: tk, chuyenBan, loi: err?.message || 'loi-dao' };
      }
    }
  }
  return { ok: false, dao: dao.id, taiKhoan: null, chuyenBan, loi: 'khong-co-tai-khoan' };
}

const laObjCf = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const RE_PHAN_TRAM_EV_CF = new RegExp('\\u0025', 'g');
const MAX_EV_DEPTH_LOCAL_CF = 3;
const MAX_EV_ITEMS_LOCAL_CF = 40;
const MAX_EV_CHARS_LOCAL_CF = 2000;
const KHOA_SIEU_DU_LIEU_LOCAL_CF = new Set([
  'url', 'href', 'link', 'source', 'sourceurl', 'source_url',
  'verified', 'confidence', 'score', 'id', 'maluot', 'ma_luot',
  'timestamp', 'createdat', 'created_at', 'updatedat', 'updated_at',
  'origin', 'xuatxu', 'xuat_xu', 'hs', 'hscode', 'hs_code', 'mahs', 'ma_hs',
  'evidence', 'nguon',
]);
const KHOA_ENTRY_VAL_LOCAL_CF = ['valueVi', 'value', 'text', 'quote', 'trich', 'fact'];
const KHOA_ENTRY_ALL_LOCAL_CF = new Set(['key', 'label', 'attribute', 'valuevi', 'value', 'text', 'quote', 'trich', 'fact']);
const RE_LOAI_SIEU_DU_LIEU_LOCAL_CF = /^(?:web|ocr|pdf|image|img|photo|api|manual|user|customer|catalog|text|note|fact|evidence|spec|link|url|site|file|doc|document|sheet|erp|system|auto)$/i;
const CHAT_LIEU_NHANH_CJK_LOCAL_CF = [
  ['热塑性聚氨酯', 'nhựa tpu'],
  ['聚氨酯', 'nhựa pu'],
  ['不锈钢', 'thép không gỉ'],
  ['铝合金', 'hợp kim nhôm'],
  ['硅胶', 'silicone'],
  ['丁腈橡胶', 'cao su nbr'],
];
const RE_MENH_DE_MAY_CHU_LOCAL_CF = /(?:dùng\s+cho|lắp\s+cho|phụ\s+tùng\s+(?:cho|của)|linh\s+kiện\s+(?:cho|của)|sử\s+dụng\s+cho|\b(?:used\s+|suitable\s+|compatible\s+)?for\s+(?:[\p{L}\p{N}-]+\s+){0,3}(?:machines?|valves?|pumps?|motors?|cars?|trucks?|compressors?|engines?)\b)(?:[^,.;\n]|\.(?=\d)){0,80}/giu;
const RE_THONG_SO_PHI_MODEL_LOCAL_CF = /\b(?:AC|DC)?\s*\d+(?:[.,]\d+)?\s*(?:V|kV|W|kW|A|mA|Hz|kHz|mm|cm|dm|m|L|ml|kg|g|bar|MPa|psi)\b|\b(?:DN|PN)\s*\d+\b/iu;
const RE_RONG_KHACH_LOCAL_CF = /(?:^|[\s,;])(?:phụ\s*kiện|linh\s*kiện|hàng\s*mẫu|hàng\s*hóa|vật\s*tư|tiêu\s*hao|phụ\s*tùng|sản\s*phẩm|thiết\s*bị|bộ\s*phận|dụng\s*cụ|máy\s*móc|loại\s*khác|mẫu\s*a\d+|spare\s*parts?|spares?|parts?|accessor(?:y|ies)|samples?|items?|goods|products?|(?:配件|耗材|样品|零件|附件|散件|物料|货物|产品|设备)+)(?=$|[\s,;])/giu;
const RE_CHI_LA_NHAN_MODEL_LOCAL_CF = /\b(?:model|mã\s*hàng|mã\s*sp|type|sku|p\/n)\s*[:#=-]?\s*[A-Za-z0-9._\-]+/giu;
const RE_CHAT_LIEU_EV_LOCAL_CF = /(?<![\p{L}\p{N}])(?:nhựa|plastic|tpu|pu|pvc|pp|pe|hdpe|ldpe|abs|pc|pom|ptfe|teflon|pmma|acrylic|pet|pa66?|nylon|eva|peek|silicone|epoxy|composite|cao\s*su|rubber|nbr|epdm|fkm|viton|latex|thép(?:\s*không\s*gỉ)?|inox(?:\s*\d+)?|sus\s*\d+|gang|sắt|đồng(?:\s*thau|\s*đỏ)?|nhôm|hợp\s*kim|kẽm|kim\s*loại|thủy\s*tinh|gốm(?:\s*sứ)?|sứ|gỗ|giấy|carton|vải|cotton|polyester|da\s*(?:thật|nhân\s*tạo|tổng\s*hợp)|hóa\s*chất|dung\s*dịch|axit|steel|stainless|aluminum|aluminium|brass|copper|alloy|glass|wood|paper|fabric)(?![\p{L}\p{N}])/iu;
const RE_BAN_CHAT_EV_LOCAL_CF = /(?<![\p{L}\p{N}])(?:dùng\s*để|cột|buộc|bọc|ốp|lưng|điện\s*thoại|bơm|van|động\s*cơ|máy|cảm\s*biến|biến\s*tần|rơ\s*le|aptomat|xi\s*lanh|lọc|gioăng|phớt|vòng\s*đệm|tấm|phiến|màng|cuộn|ống|dây|cáp|sợi|hộp|túi|khay|khung|nắp|vỏ|bo\s*mạch|pcb|bu\s*lông|ốc|vít|lò\s*xo|bánh\s*răng|vòng\s*bi|làm\s*kín|chống\s*trượt|cách\s*điện|cách\s*nhiệt|truyền\s*động|đóng\s*gói|tẩy\s*rửa|đánh\s*bóng|chiếu\s*sáng|ly\s*tâm|trục\s*vít|một\s*chiều|xoay\s*chiều|khí\s*nén|thủy\s*lực|điện\s*từ|quang\s*điện|servo|bước|piston|pump|valve|motor|sensor|filter|gasket|seal|case|cover|band|sheet|film|pipe|tube|cable|wire)(?![\p{L}\p{N}])/iu;

function lamSachPhanTramLocalCf(v) {
  return String(v ?? '')
    .normalize('NFC')
    .replace(RE_PHAN_TRAM_EV_CF, ' phần trăm')
    .replace(/\s+/g, ' ')
    .trim();
}

function dichNhanhChatLieuCjkLocalCf(s) {
  let kq = String(s ?? '');
  if (!kq || !RE_CJK_CF.test(kq)) return kq;
  for (const [zh, vi] of CHAT_LIEU_NHANH_CJK_LOCAL_CF) {
    if (kq.includes(zh)) kq = kq.split(zh).join(` ${vi} `);
  }
  return kq
    .replace(/(?<![\p{L}\p{N}])(tpu|pu|nbr)(?:\s+\1)+(?![\p{L}\p{N}])/giu, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
}

function dinhDangSoCoIchLocalCf(khoa, num) {
  const k = String(khoa ?? '').trim();
  if (!k || typeof num !== 'number' || !Number.isFinite(num)) return '';
  if (/^power_?w$/i.test(k)) return `${num}W`;
  if (/^power_?kw$/i.test(k)) return `${num}kW`;
  if (/^voltage_?v$/i.test(k)) return `${num}V`;
  if (/^(?:weight|khoiLuong)_?kg$/i.test(k)) return `${num}kg`;
  if (/^(?:length|width|height|diameter|thickness)_?mm$/i.test(k)) return `${num}mm`;
  return `${k} ${num}`;
}

function rutThuocTinhDonViLocalCf(vanBan) {
  const out = {};
  const s = String(vanBan ?? '');
  if (!s || !/\d/.test(s)) return out;
  const mPower = /(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(kw|w)(?![\p{L}\p{N}])/iu.exec(s);
  if (mPower) {
    const num = Number(mPower[1].replace(',', '.'));
    if (Number.isFinite(num)) out.powerW = mPower[2].toLowerCase() === 'kw' ? num * 1000 : num;
  }
  const mVolt = /(?<![\p{L}\p{N}])(?:dc|ac)?\s*(\d+(?:[.,]\d+)?)\s*(kv|v|vac|vdc)(?![\p{L}\p{N}])/iu.exec(s);
  if (mVolt) {
    const num = Number(mVolt[1].replace(',', '.'));
    if (Number.isFinite(num)) out.voltageV = mVolt[2].toLowerCase() === 'kv' ? num * 1000 : num;
  }
  const mPipe = /(?<![\p{L}\p{N}/])(?:(?:ren|phi)\s+(G?\d{1,2}\/\d{1,2}(?:\s*(?:inch|mm))?)|(DN\s*\d{1,4}|G\d{1,2}\/\d{1,2}(?:\s*(?:inch|mm))?|\d{1,2}\/\d{1,2}\s*(?:inch|mm)))(?!\/\d)(?![\p{L}\p{N}])/iu.exec(s);
  if (mPipe) out.pipeDiameter = (mPipe[1] || mPipe[2]).trim();
  return out;
}

function laChuoiRongNghiaLocalCf(s) {
  if (RE_THONG_SO_PHI_MODEL_LOCAL_CF.test(String(s ?? ''))) return false;
  const conLai = String(s ?? '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(RE_CHI_LA_NHAN_MODEL_LOCAL_CF, ' ')
    .replace(RE_RONG_KHACH_LOCAL_CF, ' ')
    .replace(/(?:^|[\s,;])(?:hàng|đơn(?:\s*hàng)?|mã\s*đơn)(?=$|[\s,;])/giu, ' ')
    .replace(/\bOZ-\d{4}-\d+\b/gi, ' ')
    .replace(/(?<![A-Za-z0-9._-])(?=[A-Za-z0-9._-]*\d)(?=[A-Za-z0-9._-]*[A-Za-z])[A-Za-z0-9._-]{2,}(?![A-Za-z0-9._-])/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !conLai || conLai.length <= 2 || /^\d+(?:\s+\d+)*$/.test(conLai);
}

function catGonRanhGioiTuLocalCf(s, maxLen = 60) {
  const sach = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!sach) return '';
  if (sach.length <= maxLen) return sach;
  const veDau = sach.split(/[;|\n]+/)[0].trim();
  if (veDau.length >= 4 && veDau.length <= maxLen) return veDau;
  const khuc = sach.slice(0, maxLen + 1);
  const idx = khuc.lastIndexOf(' ');
  const kq = idx >= 6 ? khuc.slice(0, idx).trim() : sach.slice(0, maxLen).trim();
  return kq.replace(/[,;:|/-]+$/, '').trim();
}

function catMenhDeMayChuLocalCf(vanBan) {
  return String(vanBan ?? '')
    .replace(RE_MENH_DE_MAY_CHU_LOCAL_CF, ' ')
    .replace(/\s*[,;]\s*[,;]+\s*/g, '; ')
    .replace(/^[\s,;.|/:-]+|[\s,;.|/:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function daDayEvidenceLocalCf(state) {
  return state.chuoi.length >= MAX_EV_ITEMS_LOCAL_CF
    || state.tongDoDai + (state.chuoi.length > 0 ? 2 : 0) >= MAX_EV_CHARS_LOCAL_CF;
}

function themChuoiEvidenceLocalCf(state, rawStr) {
  if (daDayEvidenceLocalCf(state) || typeof rawStr !== 'string') return;
  if (/[\r\n]/.test(rawStr)) {
    for (const dong of rawStr.split(/\r?\n+/)) {
      if (daDayEvidenceLocalCf(state)) break;
      themChuoiEvidenceLocalCf(state, dong);
    }
    return;
  }
  let rawTrim = rawStr.trim();
  if (!rawTrim || /^https?:\/\/\S+$/i.test(rawTrim)) return;
  if (/https?:\/\/\S+/i.test(rawTrim)) {
    rawTrim = rawTrim.replace(/https?:\/\/\S+/gi, ' ').trim();
    if (!rawTrim) return;
  }
  const sach = dichNhanhChatLieuCjkLocalCf(lamSachPhanTramLocalCf(rawTrim));
  if (!sach || /^(?:true|false|null|undefined)$/i.test(sach) || /^[+-]?\d+(?:[.,]\d+)?$/.test(sach) || /^https?:\/\/\S+$/i.test(sach)) return;
  if (state.daThay.has(sach)) return;
  const sep = state.chuoi.length > 0 ? 2 : 0;
  const conLai = MAX_EV_CHARS_LOCAL_CF - state.tongDoDai - sep;
  if (conLai <= 0) return;
  const muc = sach.length > conLai ? sach.slice(0, conLai).trim() : sach;
  if (!muc || state.daThay.has(muc)) return;
  state.daThay.add(sach);
  state.daThay.add(muc);
  state.chuoi.push(muc);
  state.tongDoDai += sep + muc.length;
}

function thuThapManhEvidenceLocalCf(node, state, depth = 0, tuyChon = {}) {
  if (daDayEvidenceLocalCf(state) || node == null || typeof node === 'boolean' || typeof node === 'number') return;
  if (typeof node === 'string') {
    themChuoiEvidenceLocalCf(state, node);
    return;
  }
  if (depth >= MAX_EV_DEPTH_LOCAL_CF) return;
  if (Array.isArray(node)) {
    if (state.daDuyet.has(node)) return;
    state.daDuyet.add(node);
    for (let i = 0; i < node.length; i += 1) {
      if (daDayEvidenceLocalCf(state)) break;
      thuThapManhEvidenceLocalCf(node[i], state, depth + 1, tuyChon);
    }
    return;
  }
  if (!laObjCf(node)) return;
  if (state.daDuyet.has(node)) return;
  state.daDuyet.add(node);

  const khoaRaw = [node.key, node.attribute, node.label].find((x) => typeof x === 'string' && x.trim()) || null;
  const khoaLower = khoaRaw ? khoaRaw.trim().toLowerCase() : '';
  const boQuaEntry = Boolean(khoaLower && KHOA_SIEU_DU_LIEU_LOCAL_CF.has(khoaLower));

  if (!boQuaEntry) {
    for (const ek of KHOA_ENTRY_VAL_LOCAL_CF) {
      if (daDayEvidenceLocalCf(state)) break;
      if (!Object.prototype.hasOwnProperty.call(node, ek)) continue;
      const evVal = node[ek];
      if (evVal == null || typeof evVal === 'boolean') continue;
      if (typeof evVal === 'string') {
        const trimmed = evVal.trim();
        if (!trimmed) continue;
        if (khoaLower === 'type' && RE_LOAI_SIEU_DU_LIEU_LOCAL_CF.test(trimmed)) continue;
        themChuoiEvidenceLocalCf(state, trimmed);
      } else if (typeof evVal === 'number' && Number.isFinite(evVal) && khoaRaw) {
        const fmt = dinhDangSoCoIchLocalCf(khoaRaw, evVal);
        if (fmt) themChuoiEvidenceLocalCf(state, fmt);
      } else if (Array.isArray(evVal) || laObjCf(evVal)) {
        thuThapManhEvidenceLocalCf(evVal, state, depth + 1, tuyChon);
      }
    }
  }

  for (const k of Object.keys(node)) {
    if (daDayEvidenceLocalCf(state)) break;
    const kLower = k.toLowerCase();
    if (KHOA_SIEU_DU_LIEU_LOCAL_CF.has(kLower) || KHOA_ENTRY_ALL_LOCAL_CF.has(kLower)) continue;
    const v = node[k];
    if (v == null || typeof v === 'boolean') continue;
    if (kLower === 'type' && typeof v === 'string' && RE_LOAI_SIEU_DU_LIEU_LOCAL_CF.test(v.trim())) continue;
    if (typeof v === 'string') {
      themChuoiEvidenceLocalCf(state, v);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      if (tuyChon.choPhepSoTheoKhoa) {
        const fmt = dinhDangSoCoIchLocalCf(k, v);
        if (fmt) themChuoiEvidenceLocalCf(state, fmt);
      }
    } else if (Array.isArray(v) || laObjCf(v)) {
      thuThapManhEvidenceLocalCf(v, state, depth + 1, tuyChon);
    }
  }
}

function trichChuoiEvidenceLocalCf(raw) {
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  thuThapManhEvidenceLocalCf(raw, state, 0);
  return state.chuoi;
}

function gopVanBanEvidenceLocalCf(payload) {
  if (!laObjCf(payload)) return '';
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  if (payload.evidence !== undefined) {
    thuThapManhEvidenceLocalCf(payload.evidence, state, 0);
  }
  if (laObjCf(payload.attributes)) {
    if (payload.attributes.evidence !== undefined) {
      thuThapManhEvidenceLocalCf(payload.attributes.evidence, state, 0);
    }
    for (const k of Object.keys(payload.attributes)) {
      if (daDayEvidenceLocalCf(state)) break;
      const kLower = k.toLowerCase();
      if (KHOA_SIEU_DU_LIEU_LOCAL_CF.has(kLower)) continue;
      const v = payload.attributes[k];
      if (v == null || typeof v === 'boolean') continue;
      if (kLower === 'type' && typeof v === 'string' && RE_LOAI_SIEU_DU_LIEU_LOCAL_CF.test(v.trim())) continue;
      if (typeof v === 'string') {
        themChuoiEvidenceLocalCf(state, v);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        const fmt = dinhDangSoCoIchLocalCf(k, v);
        if (fmt) themChuoiEvidenceLocalCf(state, fmt);
      } else if (Array.isArray(v) || laObjCf(v)) {
        thuThapManhEvidenceLocalCf(v, state, 1, { choPhepSoTheoKhoa: true });
      }
    }
  }
  if (laObjCf(payload.thuocTinh) && payload.thuocTinh.evidence !== undefined) {
    thuThapManhEvidenceLocalCf(payload.thuocTinh.evidence, state, 0);
  }
  if (Array.isArray(payload.facts)) {
    thuThapManhEvidenceLocalCf(payload.facts, state, 0, { choPhepSoTheoKhoa: true });
  }
  return state.chuoi.join('; ');
}

function rutThuocTinhPhangAttributesLocalCf(attributes) {
  const out = Object.create(null);
  if (!laObjCf(attributes)) return out;
  for (const [k, v] of Object.entries(attributes)) {
    if (KHOA_SIEU_DU_LIEU_LOCAL_CF.has(k.toLowerCase())) continue;
    if (typeof v === 'string' && v.trim() !== '') out[k] = lamSachPhanTramLocalCf(v);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function rutThuocTinhFactsLocalCf(facts) {
  if (laObjCf(facts)) {
    const outObj = Object.create(null);
    for (const [k, v] of Object.entries(facts)) outObj[k] = v;
    return outObj;
  }
  if (!Array.isArray(facts)) return Object.create(null);
  const state = { chuoi: [], daThay: new Set(), daDuyet: new WeakSet(), tongDoDai: 0 };
  thuThapManhEvidenceLocalCf(facts, state, 0, { choPhepSoTheoKhoa: true });
  const vanBanSach = state.chuoi.length ? catMenhDeMayChuLocalCf(state.chuoi.join('; ')) : '';
  const out = Object.assign(Object.create(null), vanBanSach ? rutThuocTinhDonViLocalCf(vanBanSach) : {});
  const gioiHan = Math.min(facts.length, MAX_EV_ITEMS_LOCAL_CF);
  for (let i = 0; i < gioiHan; i += 1) {
    const item = facts[i];
    if (!laObjCf(item)) continue;
    const k = [item.key, item.attribute, item.label].find((x) => typeof x === 'string' && x.trim());
    if (k) {
      const kTrim = k.trim();
      if (!KHOA_SIEU_DU_LIEU_LOCAL_CF.has(kTrim.toLowerCase())) {
        const val = [item.valueVi, item.value, item.text, item.quote, item.fact].find((x) => (
          (typeof x === 'string' && x.trim() !== '') || (typeof x === 'number' && Number.isFinite(x))
        ));
        if (val !== undefined) {
          out[kTrim] = typeof val === 'string' ? lamSachPhanTramLocalCf(val) : val;
        }
      }
      continue;
    }
    for (const [fk, fv] of Object.entries(item)) {
      const fkLower = fk.toLowerCase();
      if (KHOA_SIEU_DU_LIEU_LOCAL_CF.has(fkLower) || KHOA_ENTRY_ALL_LOCAL_CF.has(fkLower)) continue;
      if (typeof fv === 'number' && Number.isFinite(fv)) out[fk] = fv;
      else if (typeof fv === 'string' && fv.trim() !== '') out[fk] = lamSachPhanTramLocalCf(fv);
    }
  }
  return out;
}

function chuanHoaAnToanKhoaDemLocalCf(node, { depth = 0, maxDepth = 6, maxItems = 40, seen = new WeakSet() } = {}) {
  if (node === null || typeof node !== 'object') {
    if (typeof node === 'string' && node.length > 2000) return node.slice(0, 2000);
    if (typeof node === 'bigint') return String(node);
    return node;
  }
  if (seen.has(node)) return '[CIRCULAR]';
  if (depth >= maxDepth) return Array.isArray(node) ? '[MAX_DEPTH_ARR]' : '[MAX_DEPTH_OBJ]';
  seen.add(node);
  if (Array.isArray(node)) {
    const n = Math.min(node.length, maxItems);
    const out = [];
    for (let i = 0; i < n; i += 1) {
      out.push(chuanHoaAnToanKhoaDemLocalCf(node[i], { depth: depth + 1, maxDepth, maxItems, seen }));
    }
    if (node.length > maxItems) out.push(`[TRUNCATED:${node.length}]`);
    seen.delete(node);
    return out;
  }
  const keys = Object.keys(node);
  const n = Math.min(keys.length, maxItems);
  const out = {};
  for (let i = 0; i < n; i += 1) {
    const k = keys[i];
    out[k] = chuanHoaAnToanKhoaDemLocalCf(node[k], { depth: depth + 1, maxDepth, maxItems, seen });
  }
  if (keys.length > maxItems) out.__truncatedKeys = keys.length;
  seen.delete(node);
  return out;
}

function tuanTuHoaAnToanKhoaDemLocalCf(val) {
  return JSON.stringify(chuanHoaAnToanKhoaDemLocalCf(val));
}

function taoCauTruyVanPhuLocalCf(evidenceSach, { tenSach, cauTruyVanCuaA } = {}) {
  if (!evidenceSach) return null;
  const tenLower = String(tenSach ?? '').trim().toLowerCase();
  const cuaALower = String(cauTruyVanCuaA ?? '').trim().toLowerCase();
  const uuTien = [];
  const phu = [];
  for (const m of tachCacDoanEvidenceSach(evidenceSach)) {
    const sach = String(m ?? '')
      .normalize('NFC')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, ' ')
      .replace(RE_CHI_LA_NHAN_MODEL_LOCAL_CF, ' ')
      .replace(/\bOZ-\d{4}-\d+\b/gi, ' ')
      .replace(/[()[\]{}]+/g, ' ')
      .replace(/^\s*[:;,.|-]+\s*|\s*[:;,.|-]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/(?<![\p{L}\p{N}])([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+)?)(?:\s+\1)+(?![\p{L}\p{N}])/giu, '$1');
    if (!sach || sach.length < 3 || laChuoiRongNghiaLocalCf(sach)) continue;
    const coCl = RE_CHAT_LIEU_EV_LOCAL_CF.test(sach);
    const coBc = RE_BAN_CHAT_EV_LOCAL_CF.test(sach);
    if (!coCl && !coBc) continue;
    if (coCl) uuTien.push(sach);
    else phu.push(sach);
  }
  const gom = [...uuTien, ...phu];
  if (!gom.length) return null;
  const chon = [];
  for (const item of gom) {
    if (chon.some((x) => x === item || x.includes(item))) continue;
    let thay = false;
    for (let i = 0; i < chon.length; i += 1) {
      if (item.includes(chon[i])) {
        chon[i] = item;
        thay = true;
        break;
      }
    }
    if (!thay) chon.push(item);
  }
  const kq = catGonRanhGioiTuLocalCf(chon.join(' ').replace(/\s+/g, ' ').trim(), 60);
  if (!kq || kq.length < 3 || laChuoiRongNghiaLocalCf(kq)) return null;
  if (kq === tenLower || (cuaALower && kq === cuaALower)) return null;
  return kq;
}

/**
 * Bo dieu phoi 5 dao (khong phu thuoc fs, chay duoc ca Node lan Cloudflare Worker).
 */
async function dieuPhoiCua5Dao({
  ten,
  maHs = null,
  k = 3,
  thuocTinh = null,
  attributes = null,
  evidence = null,
  facts = null,
  thuocTinhDaXacMinh = null,
  origin = null,
  xuatXu = null,
  nowMs = null,
  bundleSha = KHUON_CF_5_DAO,
  boQuaDem = false,
  boDem = null,
  goiDao,
} = {}) {
  const tenSach = String(ten ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (tenSach.length < 2) {
    return { ok: false, trangThai: 'THIEU_MO_TA', ungVien4So: [] };
  }
  if (typeof goiDao !== 'function') {
    throw new TypeError('goiDao phai la ham async (daoId, taiKhoan, payload)');
  }

  const effOrigin = (origin || xuatXu) ? String(origin || xuatXu).trim().toUpperCase() : null;
  const effNowMs = (nowMs !== null && nowMs !== undefined && Number.isFinite(Number(nowMs)))
    ? Number(nowMs)
    : null;
  const thuocTinhVao = laObjCf(thuocTinh) ? thuocTinh : null;
  const attributesVao = laObjCf(attributes) ? attributes : null;
  const evidenceVao = (evidence !== null && evidence !== undefined) ? evidence : null;
  const factsVao = (laObjCf(facts) || Array.isArray(facts)) ? facts : null;
  const xacMinhVao = laObjCf(thuocTinhDaXacMinh) ? thuocTinhDaXacMinh : null;
  const dauVetTt = (thuocTinhVao || attributesVao || evidenceVao !== null || factsVao || xacMinhVao)
    ? tuanTuHoaAnToanKhoaDemLocalCf({
        t: thuocTinhVao,
        f: factsVao,
        x: xacMinhVao,
        ...(attributesVao ? { a: attributesVao } : {}),
        ...(evidenceVao !== null ? { e: evidenceVao } : {}),
      })
    : '';
  const dauVetThue = (effOrigin || effNowMs !== null)
    ? `:${effOrigin || 'CN'}:${effNowMs ?? ''}`
    : '';
  const khoaDem = `${bundleSha}:${boDauTiengViet(tenSach).toLowerCase()}:${maHs || ''}:${k}:${dauVetTt}${dauVetThue}`;
  if (!boQuaDem && boDem && typeof boDem.get === 'function') {
    const hit = await boDem.get(khoaDem);
    if (hit) {
      return { ...hit, tuDem: true, khoaDem };
    }
  }

  const vet = [];
  const ghiVet = (r) => {
    vet.push({ dao: r.dao, taiKhoan: r.taiKhoan, chuyenBan: r.chuyenBan, ok: r.ok });
  };

  // Buoc 1: Dao 1 (Buoc 0 + Cua tat)
  const r1 = await goiDaoCoDuPhong({
    dao: SO_DO_5_DAO_CF.dao_1_buoc0,
    tenKhoaBam: `${bundleSha}:d1:${tenSach}`,
    thucThiBanSao: goiDao,
    taiLieu: {
      ten: tenSach,
      ...(thuocTinhVao ? { thuocTinh: thuocTinhVao } : {}),
      ...(attributesVao ? { attributes: attributesVao } : {}),
      ...(evidenceVao !== null ? { evidence: evidenceVao } : {}),
      ...(factsVao ? { facts: factsVao } : {}),
      ...(xacMinhVao ? { thuocTinhDaXacMinh: xacMinhVao } : {}),
    },
  });
  ghiVet(r1);
  if (r1.ok && r1.kq?.cuaTatTrung && r1.kq?.maHs) {
    const kqCuaTat = {
      ok: true,
      trangThai: 'TRUNG_CUA_TAT',
      maHs: r1.kq.maHs,
      ungVien4So: [{ ma4: String(r1.kq.maHs).slice(0, 4), kenhTimThay: ['CUA_TAT_TDC'] }],
      goiLuat: [],
      thue: null,
      tuDem: false,
      vet,
    };
    if (boDem && typeof boDem.set === 'function') await boDem.set(khoaDem, kqCuaTat);
    return kqCuaTat;
  }

  const dsTruyVan = taoDanhSachTruyVan5Dao(
    tenSach,
    r1.ok ? r1.kq?.cauTruyVanCuaA : null,
    r1.ok ? r1.kq?.cauTruyVanPhu : null,
  );
  const roDao1 = r1.ok ? (r1.kq?.ungVien || []) : [];

  // Buoc 2: Tung song song Dao 2 (Chi muc) va Dao 3 (Do thi + Cau luat)
  const [r2, r3] = await Promise.all([
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_2_chi_muc,
      tenKhoaBam: `${bundleSha}:d2:${tenSach}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsTruyVan },
    }),
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_3_do_thi,
      tenKhoaBam: `${bundleSha}:d3:${tenSach}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsTruyVan },
    }),
  ]);
  ghiVet(r2);
  ghiVet(r3);

  const ungVien4So = hopNhatRo5Dao({
    roDao1,
    roDao2: r2.ok ? (r2.kq?.ungVien || []) : [],
    roDao3: r3.ok ? (r3.kq?.ungVien || []) : [],
    gioiHanNhom: 18,
  });

  // Buoc 3: Tung song song Dao 4 (Goi luat nguyen van cho top k nhom) & Dao 5 (Thue theo ma)
  const topNhom4 = ungVien4So.slice(0, Math.max(1, Math.min(5, Number(k) || 3))).map((x) => x.ma4);
  const dsGoiSau = [
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_4_goi_bac,
      tenKhoaBam: `${bundleSha}:d4:${topNhom4.join(',')}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsNhom4: topNhom4 },
    }),
  ];
  if (maHs) {
    dsGoiSau.push(
      goiDaoCoDuPhong({
        dao: SO_DO_5_DAO_CF.dao_5_thue_chinh_sach,
        tenKhoaBam: `${bundleSha}:d5:${maHs}`,
        thucThiBanSao: goiDao,
        taiLieu: {
          maHs,
          ...(effOrigin ? { origin: effOrigin } : {}),
          ...(effNowMs !== null ? { nowMs: effNowMs } : {}),
        },
      }),
    );
  }
  const [r4, r5] = await Promise.all(dsGoiSau);
  ghiVet(r4);
  if (r5) ghiVet(r5);

  const coLoiDao = vet.some((v) => !v.ok);
  const hongTimKiem = (!r2.ok && !r3.ok) || (!r1.ok && !r2.ok && !r3.ok);
  if (hongTimKiem || !r4?.ok || (r5 && !r5.ok)) {
    return {
      ok: false,
      trangThai: 'LOI_DAO_UPSTREAM',
      buoc0: r1.ok ? r1.kq : null,
      ungVien4So,
      goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
      thue: r5?.ok ? (r5.kq?.thue || null) : null,
      tuDem: false,
      khoaDem,
      vet,
    };
  }

  const kqCuoi = {
    ok: true,
    trangThai: 'DU_5_DAO',
    buoc0: r1.ok ? r1.kq : null,
    ungVien4So,
    goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
    thue: r5?.ok ? (r5.kq?.thue || null) : null,
    tuDem: false,
    khoaDem,
    vet,
  };
  if (!coLoiDao && boDem && typeof boDem.set === 'function') await boDem.set(khoaDem, kqCuoi);
  return kqCuoi;
}

function thoatChuoiSql(v) {
  return `'${String(v ?? '').replace(/\u0000/g, '').replace(/'/g, "''")}'`;
}

const SCHEMA_D1_5_DAO_SQL = [
  'CREATE TABLE IF NOT EXISTS meta_pack (khoa TEXT PRIMARY KEY, gia_tri TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d1_muc_tra (id TEXT PRIMARY KEY, nguon TEXT NOT NULL, du_lieu_json TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d1_neo_cum (khoa TEXT PRIMARY KEY, muc_ids_json TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d2_chi_muc (khoa TEXT PRIMARY KEY, muc_json TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d3_chi_muc (khoa TEXT PRIMARY KEY, cau_json TEXT NOT NULL, loai_sang_json TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d4_goi (khoa TEXT NOT NULL, phan INTEGER NOT NULL, so_phan INTEGER NOT NULL, noi_dung TEXT NOT NULL, PRIMARY KEY (khoa, phan));',
  'CREATE TABLE IF NOT EXISTS d4_goi_nhom (n4 TEXT PRIMARY KEY, so_cau INTEGER NOT NULL, lien_quan_json TEXT NOT NULL);',
  'CREATE TABLE IF NOT EXISTS d5_thue (hs_code TEXT PRIMARY KEY, du_lieu_json TEXT NOT NULL);',
].join('\n') + '\n';

const SCHEMA_D1_SO_BONG_SQL = [
  'CREATE TABLE IF NOT EXISTS so_bong_5_dao (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  thoi_diem TEXT NOT NULL,',
  '  pathname TEXT NOT NULL,',
  '  ban_du_lieu TEXT NOT NULL,',
  '  ket_qua_doi_chung TEXT NOT NULL,',
  '  ma_hs_origin TEXT,',
  '  ban_ghi_json TEXT NOT NULL',
  ');',
].join('\n') + '\n';

function ghiLenhSqlChiaLo({
  thuMucDao,
  dsMucGhi,
  tranByteMoiTep,
  tranDongMoiDot,
}) {
  const tranByteLenh = Math.min(24000, tranByteMoiTep);
  const soDongMoiLenhToiDa = 100;
  let soDot = 0;
  let dongTrongDot = 0;
  let thuMucDotHienTai = null;
  let soTepTrongDot = 0;
  let noiDungTep = '';
  let tongDong = 0;
  let tongTep = 0;
  let maxByteTep = 0;
  const dsTep = [];

  const moDotMoi = () => {
    soDot += 1;
    dongTrongDot = 0;
    soTepTrongDot = 0;
    noiDungTep = '';
    thuMucDotHienTai = path.join(thuMucDao, `dot-${soDot}`);
    fs.mkdirSync(thuMucDotHienTai, { recursive: true });
  };

  const xaTepHienTai = () => {
    if (!noiDungTep) return;
    const byteThuc = Buffer.byteLength(noiDungTep, 'utf8');
    if (byteThuc > tranByteMoiTep) {
      throw new Error(`Tep SQL vuot tran ${tranByteMoiTep} byte: ${byteThuc}`);
    }
    soTepTrongDot += 1;
    tongTep += 1;
    if (byteThuc > maxByteTep) maxByteTep = byteThuc;
    const tenTep = `${String(soTepTrongDot).padStart(4, '0')}.sql`;
    const duongDanTep = path.join(thuMucDotHienTai, tenTep);
    fs.writeFileSync(duongDanTep, noiDungTep, 'utf8');
    dsTep.push(path.relative(thuMucDao, duongDanTep));
    noiDungTep = '';
  };

  const napLenhVaoTep = (lenhSql, soDongLenh) => {
    if (!thuMucDotHienTai || (dongTrongDot + soDongLenh > tranDongMoiDot && dongTrongDot > 0)) {
      xaTepHienTai();
      moDotMoi();
    }
    const sauKhiThem = `${noiDungTep}${lenhSql}`;
    if (Buffer.byteLength(sauKhiThem, 'utf8') > tranByteMoiTep) {
      xaTepHienTai();
      if (Buffer.byteLength(lenhSql, 'utf8') > tranByteMoiTep) {
        throw new Error(`Lenh SQL don le vuot tran ${tranByteMoiTep} byte`);
      }
      noiDungTep = lenhSql;
    } else {
      noiDungTep = sauKhiThem;
    }
    dongTrongDot += soDongLenh;
    tongDong += soDongLenh;
  };

  let idx = 0;
  while (idx < dsMucGhi.length) {
    const bang = dsMucGhi[idx].bang;
    const cols = dsMucGhi[idx].cols;
    const tienTo = `INSERT OR REPLACE INTO ${bang} (${cols}) VALUES\n`;
    const hauTo = ';\n';
    const lo = [];
    let lenhByte = Buffer.byteLength(tienTo + hauTo, 'utf8');

    while (idx < dsMucGhi.length && dsMucGhi[idx].bang === bang && lo.length < Math.min(soDongMoiLenhToiDa, tranDongMoiDot)) {
      const tupleStr = dsMucGhi[idx].tuple;
      const themStr = (lo.length ? ',\n' : '') + tupleStr;
      const themByte = Buffer.byteLength(themStr, 'utf8');
      if (lenhByte + themByte > tranByteLenh) {
        if (lo.length === 0) {
          if (lenhByte + Buffer.byteLength(tupleStr, 'utf8') <= tranByteMoiTep) {
            lo.push(tupleStr);
            lenhByte += Buffer.byteLength(tupleStr, 'utf8');
            idx += 1;
            break;
          }
          throw new Error(`Dong SQL don le cho bang ${bang} vuot tran ${tranByteMoiTep} byte (${lenhByte + Buffer.byteLength(tupleStr, 'utf8')})`);
        }
        break;
      }
      lo.push(tupleStr);
      lenhByte += themByte;
      idx += 1;
    }

    const lenhSql = `${tienTo}${lo.join(',\n')}${hauTo}`;
    napLenhVaoTep(lenhSql, lo.length);
  }

  xaTepHienTai();
  return { soDot, tongDong, tongTep, maxByteTep, dsTep };
}

/**
 * Xuat bo tep SQL nap Cloudflare D1 chia lo <= 60 KB/tep va <= 90.000 dong/dot.
 */
function xuatSqlD1Cho5Dao({
  thuMucGoi,
  thuMucSqlRa,
  tranByteMoiTep = TRAN_BYTE_TEP_SQL_MAC_DINH,
  tranDongMoiDot = TRAN_DONG_DOT_MAC_DINH,
} = {}) {
  const goiDir = path.resolve(String(thuMucGoi || ''));
  const sqlDir = path.resolve(String(thuMucSqlRa || ''));
  const tranByte = Number(tranByteMoiTep);
  const tranDong = Number(tranDongMoiDot);

  if (!Number.isFinite(tranByte) || tranByte < 4096) {
    throw new Error(`tranByteMoiTep khong hop le (${tranByteMoiTep}), toi thieu 4096`);
  }
  if (!Number.isFinite(tranDong) || tranDong < 1) {
    throw new Error(`tranDongMoiDot khong hop le (${tranDongMoiDot}), toi thieu 1`);
  }

  const manifestPath = path.join(goiDir, 'manifest-5-dao.json');
  const manifest = docJsonAnToan(manifestPath, null);
  if (!manifest || !manifest.bundleSha) {
    throw new Error(`Khong doc duoc manifest-5-dao.json tai ${manifestPath}`);
  }

  fs.mkdirSync(sqlDir, { recursive: true });
  fs.writeFileSync(path.join(sqlDir, 'schema-d1.sql'), SCHEMA_D1_5_DAO_SQL, 'utf8');

  const metaRows = (daoId) => [
    { bang: 'meta_pack', cols: 'khoa, gia_tri', tuple: `(${thoatChuoiSql('bundleSha')}, ${thoatChuoiSql(manifest.bundleSha)})` },
    { bang: 'meta_pack', cols: 'khoa, gia_tri', tuple: `(${thoatChuoiSql('khuon')}, ${thoatChuoiSql(manifest.khuon || KHUON_CF_5_DAO)})` },
    { bang: 'meta_pack', cols: 'khoa, gia_tri', tuple: `(${thoatChuoiSql('ngayVn')}, ${thoatChuoiSql(manifest.ngayVn || '')})` },
    { bang: 'meta_pack', cols: 'khoa, gia_tri', tuple: `(${thoatChuoiSql('daoId')}, ${thoatChuoiSql(daoId)})` },
  ];

  // Dao 1
  const d1Tuples = [...metaRows('dao_1_buoc0')];
  docJsonl(path.join(goiDir, 'dao-1-buoc0.jsonl'), (r) => {
    if (r?.loai === 'cau_hinh' && r.khoa) {
      d1Tuples.push({
        bang: 'meta_pack',
        cols: 'khoa, gia_tri',
        tuple: `(${thoatChuoiSql(r.khoa)}, ${thoatChuoiSql(JSON.stringify(r.giaTri ?? null))})`,
      });
    } else if (r?.loai === 'muc_tra' && r.id) {
      d1Tuples.push({
        bang: 'd1_muc_tra',
        cols: 'id, nguon, du_lieu_json',
        tuple: `(${thoatChuoiSql(r.id)}, ${thoatChuoiSql(r.nguon || '')}, ${thoatChuoiSql(JSON.stringify(r.duLieu || {}))})`,
      });
    } else if (r?.loai === 'neo_cum' && r.khoa) {
      d1Tuples.push({
        bang: 'd1_neo_cum',
        cols: 'khoa, muc_ids_json',
        tuple: `(${thoatChuoiSql(r.khoa)}, ${thoatChuoiSql(JSON.stringify(r.mucIds || []))})`,
      });
    }
  });

  // Dao 2
  const d2Tuples = [...metaRows('dao_2_chi_muc')];
  docJsonl(path.join(goiDir, 'dao-2-chi-muc.jsonl'), (r) => {
    if (!r?.khoa) return;
    const nen = (r.muc || []).map((x) => [x.ma4, x.kenh, x.w]);
    d2Tuples.push({
      bang: 'd2_chi_muc',
      cols: 'khoa, muc_json',
      tuple: `(${thoatChuoiSql(r.khoa)}, ${thoatChuoiSql(JSON.stringify(nen))})`,
    });
  });
  // Đạo 2 phần hồ sơ chữ (#3122): mỗi túi một dòng d2_chi_muc, khoá 'hs:…', muc_json là túi nguyên văn.
  docJsonl(path.join(goiDir, 'dao-2-ho-so-tui.jsonl'), (r) => {
    if (!r?.khoa || !String(r.khoa).startsWith('hs:') || typeof r.noiDung !== 'string') return;
    d2Tuples.push({
      bang: 'd2_chi_muc',
      cols: 'khoa, muc_json',
      tuple: `(${thoatChuoiSql(r.khoa)}, ${thoatChuoiSql(r.noiDung)})`,
    });
  });

  // Dao 3 (chi nap dong chi_muc_do_thi da tinh san)
  const d3Tuples = [...metaRows('dao_3_do_thi')];
  docJsonl(path.join(goiDir, 'dao-3-do-thi.jsonl'), (r) => {
    if (r?.loai !== 'chi_muc_do_thi' || !r.khoa) return;
    d3Tuples.push({
      bang: 'd3_chi_muc',
      cols: 'khoa, cau_json, loai_sang_json',
      tuple: `(${thoatChuoiSql(r.khoa)}, ${thoatChuoiSql(JSON.stringify(r.cau || []))}, ${thoatChuoiSql(JSON.stringify(r.loaiSang || []))})`,
    });
  });

  // Dao 4
  const d4Tuples = [...metaRows('dao_4_goi_bac')];
  docJsonl(path.join(goiDir, 'dao-4-goi-bac.jsonl'), (r) => {
    if (!r?.khoa) return;
    d4Tuples.push({
      bang: 'd4_goi',
      cols: 'khoa, phan, so_phan, noi_dung',
      tuple: `(${thoatChuoiSql(r.khoa)}, ${Number(r.phan) || 0}, ${Number(r.soPhan) || 1}, ${thoatChuoiSql(r.noiDung || '')})`,
    });
  });
  // Đạo 4 phần tệp não (#3122): cùng bảng d4_goi, khoá 'tep:<rel>' và 'tep:@muc-luc', chia mảnh như gói chữ luật.
  docJsonl(path.join(goiDir, 'dao-4-tep-nao.jsonl'), (r) => {
    if (!r?.khoa || !String(r.khoa).startsWith('tep:') || typeof r.noiDung !== 'string') return;
    d4Tuples.push({
      bang: 'd4_goi',
      cols: 'khoa, phan, so_phan, noi_dung',
      tuple: `(${thoatChuoiSql(r.khoa)}, ${Number(r.phan) || 0}, ${Number(r.soPhan) || 1}, ${thoatChuoiSql(r.noiDung)})`,
    });
  });
  docJsonl(path.join(goiDir, 'dao-4-goi-nhom.jsonl'), (r) => {
    if (!r?.n4) return;
    d4Tuples.push({
      bang: 'd4_goi_nhom',
      cols: 'n4, so_cau, lien_quan_json',
      tuple: `(${thoatChuoiSql(r.n4)}, ${Number(r.soCau) || 0}, ${thoatChuoiSql(JSON.stringify(r.lienQuan || []))})`,
    });
  });

  // Dao 5
  const d5Tuples = [...metaRows('dao_5_thue_chinh_sach')];
  docJsonl(path.join(goiDir, 'dao-5-thue.jsonl'), (r) => {
    if (!r?.hsCode) return;
    d5Tuples.push({
      bang: 'd5_thue',
      cols: 'hs_code, du_lieu_json',
      tuple: `(${thoatChuoiSql(r.hsCode)}, ${thoatChuoiSql(JSON.stringify(r))})`,
    });
  });

  const duLieuTheoDao = {
    dao_1_buoc0: d1Tuples,
    dao_2_chi_muc: d2Tuples,
    dao_3_do_thi: d3Tuples,
    dao_4_goi_bac: d4Tuples,
    dao_5_thue_chinh_sach: d5Tuples,
  };

  const thongKeDao = {};
  for (const [daoId, def] of Object.entries(SO_DO_5_DAO_CF)) {
    const thuMucDao = path.join(sqlDir, daoId);
    fs.mkdirSync(thuMucDao, { recursive: true });
    const kq = ghiLenhSqlChiaLo({
      thuMucDao,
      dsMucGhi: duLieuTheoDao[daoId] || [],
      tranByteMoiTep: tranByte,
      tranDongMoiDot: tranDong,
    });
    thongKeDao[daoId] = {
      taiKhoan: def.taiKhoan,
      ...kq,
    };
  }

  const keHoach = {
    khuon: manifest.khuon || KHUON_CF_5_DAO,
    bundleSha: manifest.bundleSha,
    ngayVn: manifest.ngayVn || '',
    tranByteMoiTep: tranByte,
    tranDongMoiDot: tranDong,
    schemaFile: 'schema-d1.sql',
    dao: thongKeDao,
  };
  fs.writeFileSync(path.join(sqlDir, 'ke-hoach-nap-d1.json'), `${JSON.stringify(keHoach, null, 2)}\n`, 'utf8');
  return keHoach;
}

/**
 * Tao bo thuc thi cuc bo cho dieuPhoiCua5Dao dung du lieu da dong goi trong boNho.
 */
function taoBoThucThi5DaoCucBo({ boNho, thuMucGoc = GOC_MAC_DINH, dsTuDienChuan = [], nowMs: defaultNowMs = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  napTuDienBuoc0(path.join(goc, 'data', 'buoc-0', 'tu-dien'));
  napTenEnNhom4BieuThue();

  return async function goiDaoCucBo(daoId, _tk, payload) {
    if (daoId === 'dao_1_buoc0') {
      const q = payload.ten;
      const evidenceText = gopVanBanEvidenceLocalCf(payload);
      const coEvidence = evidenceText.length > 0;
      const evidenceSach = coEvidence ? catMenhDeMayChuLocalCf(evidenceText) : '';
      const laTenRong = laChuoiRongNghiaLocalCf(q);

      if (dsTuDienChuan.length) {
        const thuocTinhCuaTat = Object.assign(
          Object.create(null),
          evidenceSach ? rutThuocTinhDonViLocalCf(evidenceSach) : {},
          rutThuocTinhDonViLocalCf(q),
          rutThuocTinhPhangAttributesLocalCf(payload.attributes),
          laObjCf(payload.thuocTinh) ? payload.thuocTinh : {},
          rutThuocTinhFactsLocalCf(payload.facts)
        );
        const tat = traCuaTatTuDienChuan({
          moTaKhach: q,
          thuocTinh: thuocTinhCuaTat,
          facts: laObjCf(payload.facts) ? payload.facts : undefined,
          thuocTinhDaXacMinh: payload.thuocTinhDaXacMinh,
        }, dsTuDienChuan);
        const maChot = tat?.maHsChot || tat?.ketQua?.maHs;
        if (tat?.trangThai === 'TRUNG_TU_DIEN_CHUAN' && maChot) {
          return { cuaTatTrung: true, maHs: maChot, ungVien: [] };
        }
      }
      const b0 = hieuHangBuoc0({
        tenHang: q,
        ...(payload.thuocTinh ? { thuocTinh: payload.thuocTinh } : {}),
        ...(payload.attributes ? { attributes: payload.attributes } : {}),
        ...(payload.evidence !== undefined ? { evidence: payload.evidence } : {}),
        ...(payload.facts ? { facts: payload.facts } : {}),
        ...(payload.thuocTinhDaXacMinh ? { thuocTinhDaXacMinh: payload.thuocTinhDaXacMinh } : {}),
      });

      const laChiThongSoLocalCf = (s) => {
        if (!s) return true;
        const bo = String(s)
          .replace(/\b(?:dc|ac)?\s*\d+(?:[.,]\d+)?\s*(?:v|vac|vdc|kv|w|kw|mw|hz|khz|a|ma|bar|mpa|kpa|psi|rpm|mm|cm|dm|m|kg|g|ml|l|ip\d+)\b/giu, ' ')
          .replace(/\b(?:dn|pn)\s*\d+\b/giu, ' ')
          .replace(/\b\d+(?:[.,]\d+)?\s*(?:sợi|cái|chiếc|miếng|tờ|tấm|viên|hạt|cuộn)\s*\/\s*(?:kg|g|gam|tấn|lít|lit|hộp|thùng|bao|túi|bộ|cuộn)\b/giu, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return !bo || laChuoiRongNghiaLocalCf(bo);
      };

      let cauTruyVanCuaA = b0?.cauTruyVanCuaA || null;
      if (laTenRong && (!cauTruyVanCuaA || laChiThongSoLocalCf(cauTruyVanCuaA))) {
        cauTruyVanCuaA = null;
        if (evidenceSach) {
          const doanEvSach = tachCacDoanEvidenceSach(evidenceSach);
          let rawCuu = null;
          for (const doan of doanEvSach) {
            if (laChiThongSoLocalCf(doan)) continue;
            const b0Ev = hieuHangBuoc0({ moTaKhach: '', attributes: { evidence: [doan] } });
            const cuaA = b0Ev?.cauTruyVanCuaA || null;
            if (cuaA && !laChiThongSoLocalCf(cuaA)) {
              rawCuu = cuaA;
              break;
            }
          }
          if (rawCuu) {
            const gon = catGonRanhGioiTuLocalCf(rawCuu, 60);
            if (gon && gon.length >= 3 && !laChuoiRongNghiaLocalCf(gon)) cauTruyVanCuaA = gon;
          }
        }
      }

      let cauTruyVanPhu = null;
      if (evidenceSach && (!laTenRong || cauTruyVanCuaA)) {
        cauTruyVanPhu = taoCauTruyVanPhuLocalCf(evidenceSach, { tenSach: q, cauTruyVanCuaA });
      }

      const uv = [];
      const daCoUv = new Set();
      const themUv = (ma4, kenh, diem) => {
        if (!ma4) return;
        const k = `${ma4}:${kenh}`;
        if (!daCoUv.has(k)) {
          daCoUv.add(k);
          uv.push({ ma4, kenh, diem });
        }
      };

      const hints = tradeClassifyHints(q) || {};
      for (const c of hints.preferCodes || []) {
        themUv(rutMa4TuHs(c?.hs), 'K_THUONG_MAI', 5);
      }
      for (const h of hints.preferHeadings || []) {
        themUv(rutMa4TuHs(h), 'K_THUONG_MAI', 5);
      }
      for (const hit of matchByText(q) || []) {
        const e = hit?.entry || {};
        for (const ma of [...(e._correct || e.correctHs || []), ...(e._declared || e.declaredHs || [])]) {
          themUv(rutMa4TuHs(ma), 'K_DE_NHAM', 4);
        }
      }

      if (evidenceSach) {
        const hintsEv = tradeClassifyHints(evidenceSach) || {};
        for (const c of hintsEv.preferCodes || []) {
          themUv(rutMa4TuHs(c?.hs), 'K_THUONG_MAI', laTenRong ? 5 : 4);
        }
        for (const h of hintsEv.preferHeadings || []) {
          themUv(rutMa4TuHs(h), 'K_THUONG_MAI', laTenRong ? 5 : 4);
        }
        for (const hit of matchByText(evidenceSach) || []) {
          const e = hit?.entry || {};
          for (const ma of [...(e._correct || e.correctHs || []), ...(e._declared || e.declaredHs || [])]) {
            themUv(rutMa4TuHs(ma), 'K_DE_NHAM', laTenRong ? 4 : 3);
          }
        }
      }

      return {
        cuaTatTrung: false,
        cauTruyVanCuaA,
        ...(cauTruyVanPhu ? { cauTruyVanPhu } : {}),
        buoc0: b0,
        ungVien: uv,
      };
    }
    if (daoId === 'dao_2_chi_muc') {
      const uv = truyVanDao2TuChiMuc(boNho.dao2, payload.dsTruyVan);
      return { ungVien: uv };
    }
    if (daoId === 'dao_3_do_thi') {
      const r = truyVanDao3TuChiMuc(boNho.dao3, payload.dsTruyVan);
      return { ungVien: [...r.dsCau, ...r.dsLoaiTru] };
    }
    if (daoId === 'dao_4_goi_bac') {
      const goiLuat = [];
      const dsKhoa = [];
      if (Array.isArray(payload?.khoa)) dsKhoa.push(...payload.khoa);
      else if (typeof payload?.khoa === 'string' && payload.khoa) dsKhoa.push(payload.khoa);
      for (const n4 of payload?.dsNhom4 || []) {
        if (n4) dsKhoa.push(`bieu:${n4}`);
      }
      for (const k of [...new Set(dsKhoa)]) {
        const manh = boNho.dao4.goiTheoKhoa.get(k);
        if (manh) goiLuat.push({ khoa: k, noiDung: manh.join('') });
      }
      return { goiLuat };
    }
    if (daoId === 'dao_5_thue_chinh_sach') {
      const maSach = String(payload?.maHs || '').replace(/\D/g, '');
      const rawNow = payload?.nowMs ?? defaultNowMs;
      const nowMs = (rawNow !== null && rawNow !== undefined && Number.isFinite(Number(rawNow)))
        ? Number(rawNow)
        : Date.now();
      const effOrigin = String(payload?.origin || payload?.xuatXu || 'CN').trim().toUpperCase() || 'CN';
      const exact = boNho.dao5Map.get(maSach)
        || (maSach.length === 6 ? boNho.dao5Map.get(`${maSach}00`) : null)
        || null;
      if (exact) {
        return { thue: chieuThueDao5TheoThoiDiem(exact, { nowMs, origin: effOrigin }) };
      }
      if (maSach.length === 6) {
        const keys = [...boNho.dao5Map.keys()]
          .filter((k) => k.startsWith(maSach))
          .sort((a, b) => a.localeCompare(b));
        if (keys.length > 0) {
          const relatedHsCodes = keys.map((k) =>
            chieuThueDao5TheoThoiDiem(boNho.dao5Map.get(k), { nowMs, origin: effOrigin }));
          return {
            thue: {
              found: false,
              isSubheading: true,
              subheading: maSach,
              origin: effOrigin,
              totalSubcodes: relatedHsCodes.length,
              relatedHsCodes,
            },
          };
        }
      }
      return { thue: null };
    }
    throw new Error(`Dao khong hop le: ${daoId}`);
  };
}

/**
 * Cong doi chung tu dong giua 5 Dao Cloudflare va kho goc o nha.
 */
async function kiemDoiChung5DaoVoiNha({
  thuMucGoc = GOC_MAC_DINH,
  dsChuong = ['39', '73', '84', '85'],
  caKiem = [
    { ten: 'ốp lưng điện thoại bằng nhựa TPU', kyVongNhom4: '3926' },
    { ten: 'động cơ điện một chiều 24V 35W', kyVongNhom4: '8501' },
    { ten: 'máy bơm nước ly tâm', kyVongNhom4: '8413' },
  ],
  danhSachMaThue = ['39269099', '85011049'],
} = {}) {
  const goc = path.resolve(thuMucGoc);
  const { manifest, boNho } = dongGoi5DaoCloudflare({ thuMucGoc: goc, dsChuong, ngayThamChieu: '2026-12-09' });

  // 1. Khong con dong bieu: khong dau # trong dao 3
  const coCauThieuThang = boNho.dao3.cauLuat.some((c) => !String(c.id).includes('#'));

  // 2. Goi luat Dao 4 ghep lai khop 100 tren 100 voi ghim-toa-do.chu()
  let soKiemChu = 0;
  let soLechChu = 0;
  for (const [khoa, manh] of boNho.dao4.goiTheoKhoa.entries()) {
    if (!/^bieu:\d{4}$/.test(khoa)) continue;
    const ghep = manh.join('');
    const gocChu = chu(khoa, path.join(goc, 'data', 'luat-goc'));
    if (gocChu !== null) {
      soKiemChu += 1;
      if (ghep !== gocChu) soLechChu += 1;
    }
  }

  // 3. Doi chung ro ung vien qua bo dieu phoi 5 dao
  const goiDao = taoBoThucThi5DaoCucBo({ boNho, thuMucGoc: goc });
  const ketQuaCa = [];
  for (const c of caKiem) {
    const kq = await dieuPhoiCua5Dao({ ten: c.ten, bundleSha: manifest.bundleSha, goiDao });
    const ro = (kq.ungVien4So || []).map((x) => x.ma4);
    const trung = ro.includes(c.kyVongNhom4);
    ketQuaCa.push({ ten: c.ten, kyVongNhom4: c.kyVongNhom4, dat: trung, top5: ro.slice(0, 5) });
  }

  // 4. Doi chung thue va vach da 31/12/2026 vs 01/01/2027 (+07:00)
  const dTruoc = new Date('2026-12-31T16:59:59Z');
  const dSau = new Date('2026-12-31T17:00:00Z');
  const kqThue = [];
  for (const ma of danhSachMaThue) {
    const row = taxData?.[ma];
    const truocLook = buildTaxLookup(ma, { origin: 'CN' });
    const vatTruoc = vatReductionOf(row, dTruoc);
    const vatSau = vatReductionOf(row, dSau);
    const trongPack = boNho.dao5Map.get(ma);
    const khop = Boolean(trongPack && truocLook?.found && trongPack.vatRate === (vatTruoc?.rate ?? truocLook.taxVat));
    kqThue.push({ ma, khop, vatTruoc2027: vatTruoc?.rate ?? null, vatTu2027: vatSau?.rate ?? null });
  }

  // 5. Kiem searchCandidates va searchPrecedents san sang cho tham chieu nha
  const kiemThamChieu = {
    searchAvailable: typeof searchCandidates === 'function',
    precedentAvailable: typeof searchPrecedents === 'function',
  };

  const dat = !coCauThieuThang
    && soKiemChu > 0
    && soLechChu === 0
    && ketQuaCa.every((x) => x.dat)
    && kqThue.every((x) => x.khop);

  return {
    dat,
    manifest,
    coCauThieuThang,
    soKiemChu,
    soLechChu,
    ketQuaCa,
    kqThue,
    kiemThamChieu,
  };
}

/**
 * Doi chung song song giua 7 kenh o nha (hopNhatUngVien4So) va 5 Dao Cloudflare tren bo chuan 4 so (Chang CF-3).
 */
async function doiChungSongSongBoChuan5Dao({
  thuMucGoc = GOC_MAC_DINH,
  dsTepBoChuan = ['data/bo-chuan/4so-v1.jsonl', 'data/bo-chuan/4so-v2.jsonl'],
  gioiHanCa = 0,
  nguongToiThieu = 185,
  goiTraTuyChon = null,
} = {}) {
  const goc = path.resolve(thuMucGoc);
  const caList = [];
  for (const rel of dsTepBoChuan || []) {
    const abs = path.isAbsolute(rel) ? rel : path.join(goc, rel);
    docJsonl(abs, (r) => {
      if (r && typeof r.moTa === 'string' && Array.isArray(r.nhom) && r.nhom.length > 0) {
        caList.push(r);
      }
    });
  }
  const tapChay = gioiHanCa > 0 ? caList.slice(0, Math.floor(gioiHanCa)) : caList;
  let bundleSha = null;
  let goiDaoMacDinh = null;

  if (typeof goiTraTuyChon !== 'function') {
    const pack = dongGoi5DaoCloudflare({ thuMucGoc: goc, ngayThamChieu: '2026-12-09' });
    bundleSha = pack.manifest.bundleSha;
    goiDaoMacDinh = taoBoThucThi5DaoCucBo({ boNho: pack.boNho, thuMucGoc: goc });
  }

  let trungNha = 0;
  let trungCf = 0;
  let trungTop1Cf = 0;
  let trungTop5Cf = 0;
  let nhaCoCfThieu = 0;
  let cfCoNhaThieu = 0;
  const mauThieu = [];

  for (const r of tapChay) {
    const kyVong = r.nhom;
    const b0 = hieuHangBuoc0(r.moTa);
    const nha = await hopNhatUngVien4So({ truyVan: r.moTa, ketQuaCongB0: b0, gioiHanNhom: 18 });
    const maNha = new Set((nha?.ungVien4So || []).map((x) => x.ma4));

    const cfKq = typeof goiTraTuyChon === 'function'
      ? await goiTraTuyChon(r.moTa, r)
      : await dieuPhoiCua5Dao({ ten: r.moTa, bundleSha, goiDao: goiDaoMacDinh });
    const maCfList = (cfKq?.ungVien4So || []).map((x) => x.ma4);
    const maCf = new Set(maCfList);

    const hitNha = kyVong.some((k) => maNha.has(k));
    const hitCf = kyVong.some((k) => maCf.has(k));
    if (hitNha) trungNha += 1;
    if (hitCf) {
      trungCf += 1;
      if (kyVong.includes(maCfList[0])) trungTop1Cf += 1;
      if (kyVong.some((k) => maCfList.slice(0, 5).includes(k))) trungTop5Cf += 1;
    }
    if (hitNha && !hitCf) {
      nhaCoCfThieu += 1;
      if (mauThieu.length < 20) {
        mauThieu.push({
          ca: r.ca ?? null,
          kyVong,
          moTa: String(r.moTa).slice(0, 80),
          top5Cf: maCfList.slice(0, 5),
        });
      }
    }
    if (!hitNha && hitCf) cfCoNhaThieu += 1;
  }

  const tongCa = tapChay.length;
  const nguongThuc = Math.min(Number(nguongToiThieu) || 0, tongCa);
  return {
    dat: tongCa > 0 && trungCf >= nguongThuc,
    tongCa,
    trungNha,
    trungCf,
    trungTop1Cf,
    trungTop5Cf,
    nhaCoCfThieu,
    cfCoNhaThieu,
    nguongToiThieu: nguongThuc,
    mauThieu,
  };
}

const CHE_DO_CHUYEN_TAI_HOP_LE = Object.freeze(['TAT', 'CHI_TRUC_TIEP', 'BONG_5_DAO', 'BAT_CONG_KHAI']);

const DUONG_RIENG_TU_TUYET_DOI = new Set([
  '/admin',
  '/api/admin',
  '/api/feedback',
  '/api/tariff',
  '/api/versions',
  '/api/version',
  '/api/version/diff',
  '/api/version-diff',
  '/api/ho-so-ma',
  '/api/ho-so',
  '/api/declaration-check',
  '/api/declaration-sheet',
  '/api/dispute-draft',
  '/api/oz-precedents',
  '/api/errors',
  '/api/demand',
  '/api/match',
  '/api/trademark',
  '/api/confusion-pairs',
  '/api/evidence-pack',
  '/api/kiem-vet',
  '/api/goi-bac',
  '/api/extract-specs',
]);

const DUONG_CF_TRUC_TIEP = new Set([
  '/api/tax',
  '/api/notes',
  '/api/kg_chapter',
  '/api/customs-types',
  '/api/customs-types/recommend',
  '/api/destination-facts',
  '/api/so-tay-questions',
  '/api/gir',
  '/api/health',
  '/api/dataset',
  '/api/conflicts',
  '/api/precedents',
  '/api/legal-docs',
  '/api/tree',
  '/api/wco-opinions',
  '/api/chapters',
  '/api/materials',
  '/api/ministries',
  '/api/policy-procedures',
  '/api/data-quality',
  '/openapi.json',
  '/community-data.json',
  '/llms.txt',
  '/api-guide.json',
  '/robots.txt',
  '/sitemap.xml',
]);

// Allowlist 23 tai nguyen /api/dataset mo cong khai trong lib/public-access.js (KHONG gom 'demand').
const RESOURCE_DATASET_CONG_KHAI = new Set([
  'kg_stats',
  'chapters',
  'conflicts',
  'precedents',
  'hieu_luc_sap_doi',
  'hs_tree',
  'wco_opinions',
  'materials',
  'material_taxonomy',
  'ministries',
  'legal_docs',
  'legal_doc',
  'policy_procedures',
  'products',
  'accuracy',
  'data_quality',
  'declaration_fields',
  'chapter_declaration_fields',
  'attribute_synonyms',
  'ktcn_regime',
  'legal_status',
  'rui_ro_phan_loai',
  'gir',
]);

function chuanCheDoChuyenTai(raw) {
  const s = String(raw || '').trim().toUpperCase();
  return CHE_DO_CHUYEN_TAI_HOP_LE.includes(s) ? s : 'TAT';
}

function docHeaderKhongHoaThuong(headers, tenHeader) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(tenHeader) || '').trim();
  }
  const target = tenHeader.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (String(k).toLowerCase() === target) {
      return String(v || '').trim();
    }
  }
  return '';
}

function tinhCacheControlDenNuaDemVn(nowMs = Date.now(), maxAgeGiay = 86400, swrGiay = 3600) {
  const t = Number(nowMs);
  const vnMs = (Number.isFinite(t) ? t : Date.now()) + 7 * 3600 * 1000;
  const ngayMs = 86400000;
  const trongNgayMs = vnMs - Math.floor(vnMs / ngayMs) * ngayMs;
  const conLaiGiay = Math.floor((ngayMs - trongNgayMs) / 1000);
  if (conLaiGiay <= 1) return 'no-store';
  const age = Math.max(1, Math.min(Math.floor(Number(maxAgeGiay) || 86400), conLaiGiay - 1));
  const conDu = Math.max(0, conLaiGiay - 1 - age);
  const swr = Math.max(0, Math.min(Math.floor(Number(swrGiay) || 0), conDu));
  return swr > 0
    ? `public, max-age=${age}, stale-while-revalidate=${swr}`
    : `public, max-age=${age}`;
}

/**
 * Bo phan tuyen bien cong khai + tuong bao mat cung ve .120 (Chang CF-4).
 */
function phanTuyenBien5Dao({
  method = 'GET',
  pathname = '/',
  search = '',
  headers = {},
  cheDoChuyenTai = 'TAT',
  batTimKiemBien = false,
  nowMs = Date.now(),
} = {}) {
  const methodUpper = String(method || 'GET').trim().toUpperCase();
  const rawPath = String(pathname || '/').trim() || '/';
  const cleanPath = rawPath.length > 1 ? (rawPath.replace(/\/+$/, '') || '/') : '/';
  const rawSearch = String(search || '').startsWith('?') ? String(search || '').slice(1) : String(search || '');
  const params = new URLSearchParams(rawSearch);
  const cheDo = chuanCheDoChuyenTai(cheDoChuyenTai);

  const authHeader = docHeaderKhongHoaThuong(headers, 'authorization');
  const cookieHeader = docHeaderKhongHoaThuong(headers, 'cookie');
  const apiKeyHeader = docHeaderKhongHoaThuong(headers, 'x-api-key');
  const noiBoHeader = docHeaderKhongHoaThuong(headers, 'x-oz-noi-bo');
  if (authHeader || cookieHeader || apiKeyHeader || noiBoHeader) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'co-xac-thuc-hoac-noi-bo',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (methodUpper === 'OPTIONS') {
    const acrh = docHeaderKhongHoaThuong(headers, 'access-control-request-headers').toLowerCase();
    if (acrh.includes('authorization') || acrh.includes('x-api-key') || acrh.includes('x-oz-noi-bo')) {
      return {
        tang: 'NOI_BO_120_RIENG_TU',
        cheDo,
        hanhDong: 'DI_THANG_120_KHONG_DEM',
        lyDo: 'preflight-co-xac-thuc',
        cacheControl: 'private, no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
  }

  if (!['GET', 'HEAD', 'POST', 'OPTIONS'].includes(methodUpper)) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'phuong-thuc-ghi',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  const mode = (params.get('mode') || '').trim();
  const resource = (params.get('resource') || '').trim();
  const laDuongRiengTu = DUONG_RIENG_TU_TUYET_DOI.has(cleanPath)
    || cleanPath.startsWith('/admin/')
    || cleanPath.startsWith('/api/admin/')
    || cleanPath.startsWith('/api/mkt/')
    || (cleanPath === '/api/search' && mode === 'match')
    || (cleanPath === '/api/classify' && ['check', 'extract_specs'].includes(mode))
    || (cleanPath === '/api/describe' && ['sheet', 'ho_so', 'dispute', 'sourcing'].includes(mode))
    || (cleanPath === '/api/dataset' && Boolean(resource) && !RESOURCE_DATASET_CONG_KHAI.has(resource));

  if (laDuongRiengTu) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'duong-noi-bo-hoac-to-khai',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  const laTepTrucTiep = DUONG_CF_TRUC_TIEP.has(cleanPath)
    || cleanPath.startsWith('/api/legal-docs/')
    || cleanPath.startsWith('/api/customs-types/')
    || cleanPath.startsWith('/api/policy-procedures/');
  const laDuongTrucTiep = (laTepTrucTiep && ['GET', 'HEAD', 'OPTIONS'].includes(methodUpper))
    || (cleanPath === '/api/so-tay-questions' && methodUpper === 'POST');

  const laDuong5Dao = ((cleanPath === '/api/v2/cf-tra' || cleanPath === '/api/search') && ['GET', 'HEAD', 'OPTIONS'].includes(methodUpper))
    || (['/api/suggest', '/api/classify', '/api/describe', '/api/identify'].includes(cleanPath) && (methodUpper === 'POST' || methodUpper === 'OPTIONS'));

  const tang = laDuongTrucTiep
    ? 'CF_TRUC_TIEP'
    : (laDuong5Dao ? 'CF_5_DAO_SONG_SONG' : 'CHUA_PHAN_TUYEN');

  if (cheDo === 'TAT') {
    return {
      tang,
      cheDo,
      hanhDong: 'CHUYEN_TIEP_120',
      lyDo: 'che-do-tat',
      cacheControl: null,
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (methodUpper === 'OPTIONS') {
    return {
      tang,
      cheDo,
      hanhDong: 'OPTIONS_CONG_KHAI',
      lyDo: 'preflight-cong-khai',
      cacheControl: 'no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (laDuongTrucTiep) {
    const coTenHoacCongDung = Boolean((params.get('name') || '').trim() || (params.get('purpose') || '').trim());
    const laLegalStatusCoSoHieu = cleanPath === '/api/dataset'
      && resource === 'legal_status'
      && Boolean((params.get('so') || params.get('ten') || params.get('code') || params.get('so_hieu') || '').trim());
    const laProductsStats = cleanPath === '/api/dataset'
      && resource === 'products'
      && Boolean((params.get('stats') || '').trim());
    const laDatasetThieuResource = cleanPath === '/api/dataset' && !resource;
    const laKhongDemBien = (cleanPath === '/api/tax' && coTenHoacCongDung)
      || cleanPath === '/api/health'
      || cleanPath === '/api/so-tay-questions'
      || (cleanPath === '/api/dataset' && (
        resource === 'kg_stats'
        || laLegalStatusCoSoHieu
        || laProductsStats
        || laDatasetThieuResource
      ));
    if (laKhongDemBien) {
      return {
        tang: 'CF_TRUC_TIEP',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'nhanh-dong-khong-dem',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }

    let cacheTag = 'hs-public-data';
    if (cleanPath === '/api/tax') {
      const ma4 = String(params.get('hs') || '').replace(/\D/g, '').slice(0, 4);
      cacheTag = ma4.length === 4 ? `hs-public-data, hs-tax, hs-tax-${ma4}` : 'hs-public-data, hs-tax';
    }
    return {
      tang: 'CF_TRUC_TIEP',
      cheDo,
      hanhDong: 'BIEN_DEM_CONG_KHAI',
      lyDo: 'duong-doc-cong-khai',
      cacheControl: tinhCacheControlDenNuaDemVn(nowMs, 86400, 3600),
      cacheTag,
      choPhepDemBien: true,
    };
  }

  if (laDuong5Dao) {
    if (cleanPath === '/api/identify') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'identify-doi-xac-thuc',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (cheDo === 'CHI_TRUC_TIEP') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'chi-mo-truc-tiep',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (cheDo === 'BONG_5_DAO') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO',
        lyDo: 'chay-bong-5-dao',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    const cheDoSearch = (params.get('che_do') || '').trim();
    const laPhucVu5Dao = (cleanPath === '/api/v2/cf-tra')
      || (cleanPath === '/api/search' && (cheDoSearch === 'cf_5_dao' || (Boolean(batTimKiemBien) && !['luat', 'tri_thuc'].includes(cheDoSearch))));
    if (laPhucVu5Dao) {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'PHUC_VU_5_DAO_CO_DU_PHONG_120',
        lyDo: 'phuc-vu-5-dao-d1',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (methodUpper === 'POST') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'TIEN_LOC_5_DAO_ROI_CHUYEN_120',
        lyDo: 'tien-loc-5-dao',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    return {
      tang: 'CF_5_DAO_SONG_SONG',
      cheDo,
      hanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO',
      lyDo: 'search-thuong-kem-bong',
      cacheControl: 'no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  return {
    tang: 'CHUA_PHAN_TUYEN',
    cheDo,
    hanhDong: 'CHUYEN_TIEP_120',
    lyDo: 'mac-dinh-origin',
    cacheControl: null,
    cacheTag: null,
    choPhepDemBien: false,
  };
}

/**
 * Kiem tra bao phu 16/16 tep api/*.js trong BANG_DINH_TUYEN_16_API_CF.
 */
function kiemPhu16ApiCf({ thuMucGoc = GOC_MAC_DINH } = {}) {
  const goc = path.resolve(thuMucGoc);
  const tepApiThucTe = fs.readdirSync(path.join(goc, 'api'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => `api/${f}`)
    .sort();
  const tepTrongBang = BANG_DINH_TUYEN_16_API_CF.map((r) => r.tep).sort();
  const thieu = tepApiThucTe.filter((t) => !tepTrongBang.includes(t));
  const du = tepTrongBang.filter((t) => !tepApiThucTe.includes(t));
  return {
    dat: thieu.length === 0 && du.length === 0,
    soTepThucTe: tepApiThucTe.length,
    soTepTrongBang: tepTrongBang.length,
    thieu,
    du,
    tepApiThucTe,
  };
}

/**
 * Nguồn chữ luật từ gói Đạo 4 (#3122), đồng bộ, cho `lib/tri-thuc/ghim-toa-do.js#datNguonChu`: id câu `<nut>#<k>` lấy chữ nút cắt
 * theo dòng `cau:<nut>`; `en:<mã>` lấy dòng tên tiếng Anh; còn lại lấy chữ nút. Không có trong gói thì trả null.
 */
function taoNguonChuTuGoiDao4(dao4) {
  const ghep = (khoa) => { const m = dao4.goiTheoKhoa.get(khoa); return m ? m.join('') : null; };
  const cauNho = new Map();
  return function nguonChu(id) {
    const s = String(id ?? '');
    const i = s.lastIndexOf('#');
    if (i > 0 && !s.startsWith('en:')) {
      const nut = s.slice(0, i);
      let ds = cauNho.get(nut);
      if (ds === undefined) {
        const j = ghep(`cau:${nut}`);
        ds = j ? new Map(JSON.parse(j).map(([k, tu, den]) => [k, [tu, den]])) : null;
        cauNho.set(nut, ds);
      }
      const toaDo = ds && ds.get(s.slice(i + 1));
      if (!toaDo) return null;
      const v = ghep(nut);
      return v == null ? null : v.slice(toaDo[0], toaDo[1]);
    }
    return ghep(s);
  };
}

/**
 * Nguồn phễu 5 Đạo chạy cục bộ (#3122): đóng gói một lần từ `thuMucGoc`, trả hàm nguồn cho
 * `lib/tri-thuc/hop-nhat-ung-vien.js#datNguonPheuNgoai`. Mỗi lượt gọi `dieuPhoiCua5Dao` (Đạo 1 → Đạo 2 + Đạo 3 song song) đúng như
 * Cửa Tổng, trả mã 4 số theo thứ tự hợp nhất. `locBanGhi` chuyển thẳng cho bộ đóng gói (chỉ dùng khi đo). Ghi số lượt và lượt rỗng
 * vào `thongKe` để thước đo in ra.
 */
function taoNguonPheu5DaoCucBo({ thuMucGoc = GOC_MAC_DINH, ngayThamChieu = '2026-12-09', locBanGhi = null, dsChuong = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const pack = dongGoi5DaoCloudflare({ thuMucGoc: goc, ngayThamChieu, locBanGhi, dsChuong });
  const goiDao = taoBoThucThi5DaoCucBo({ boNho: pack.boNho, thuMucGoc: goc });
  const thongKe = { soLuot: 0, soLuotRong: 0 };
  const nho = new Map();
  async function nguon({ truyVan } = {}) {
    const q = String(truyVan || '').normalize('NFC').trim();
    thongKe.soLuot += 1;
    if (!nho.has(q)) {
      const kq = await dieuPhoiCua5Dao({ ten: q, bundleSha: pack.manifest.bundleSha, goiDao, k: 3 });
      nho.set(q, (kq?.ungVien4So || []).map((x) => String(x?.ma4 || '')).filter((m) => /^\d{4}$/.test(m)));
    }
    const ds = nho.get(q);
    if (!ds.length) thongKe.soLuotRong += 1;
    return ds;
  }
  return { nguon, nguonChu: taoNguonChuTuGoiDao4(pack.boNho.dao4), thongKe, bundleSha: pack.manifest.bundleSha };
}

module.exports = {
  KHUON_CF_5_DAO,
  TRAN_GOI_BYTE,
  TRAN_BYTE_TEP_SQL_MAC_DINH,
  TRAN_DONG_DOT_MAC_DINH,
  SCHEMA_D1_5_DAO_SQL,
  SCHEMA_D1_SO_BONG_SQL,
  SO_DO_5_DAO_CF,
  BANG_DINH_TUYEN_16_API_CF,
  CHE_DO_CHUYEN_TAI_HOP_LE,
  boDauTiengViet,
  tachTuChiMuc,
  taoDanhSachTruyVan5Dao,
  trichChuoiEvidenceCf: trichChuoiEvidenceLocalCf,
  gopVanBanEvidenceCf: gopVanBanEvidenceLocalCf,
  laChuoiRongNghiaCf: laChuoiRongNghiaLocalCf,
  chonKhoaNeoCum,
  rutTapKhoaNeoTuVanBan,
  chonBanSaoTheoBam,
  chuanCheDoChuyenTai,
  tinhCacheControlDenNuaDemVn,
  phanTuyenBien5Dao,
  kiemPhu16ApiCf,
  xayDuLieuDao1,
  xayChiMucNguocDao2,
  truyVanDao2TuChiMuc,
  xayDuLieuDao3,
  truyVanDao3TuChiMuc,
  xayGoiLuatDao4,
  hopNhatRo5Dao,
  dongGoi5DaoCloudflare,
  chieuThueDao5TheoThoiDiem,
  phanLoaiVaNapSoBong5Dao,
  xuatSqlD1Cho5Dao,
  dieuPhoiCua5Dao,
  taoBoThucThi5DaoCucBo,
  taoNguonPheu5DaoCucBo,
  taoNguonChuTuGoiDao4,
  kiemDoiChung5DaoVoiNha,
  doiChungSongSongBoChuan5Dao,
};
