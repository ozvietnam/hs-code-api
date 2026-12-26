#!/usr/bin/env node
// Đồng bộ sổ đăng ký văn bản và gói tri thức 1.7.0 từ kho cộng đồng oz-wiki-plhq → data/plhq-*.json (bản chụp).
// Kho cộng đồng là nguồn sự thật về HIỆU LỰC văn bản; hs-code-api chỉ đọc, không sửa ngược.
//   node scripts/sync-plhq.mjs                        # tải dist/registry.json + dist/hs-index.json + đối chiếu dist/manifest.json
//   node scripts/sync-plhq.mjs --from <đường dẫn>      # đọc bản cục bộ dist/registry.json (vd clone oz-wiki-plhq)
//   node scripts/sync-plhq.mjs --check                 # chỉ kiểm, không ghi
//   node scripts/sync-plhq.mjs --hs-index-from <tệp>   # đọc dist/hs-index.json cục bộ (bảng mã HS ↔ văn bản)
//   node scripts/sync-plhq.mjs --hs-index-theo-ma-from <tệp> # đọc dist/hs-index-theo-ma.json cục bộ (ánh xạ AHTN cũ → EN2022)
//   node scripts/sync-plhq.mjs --manifest-from <tệp>   # đọc dist/manifest.json (1.7.0+) để kiểm tra SHA-256 + bytes + lớp dữ liệu
//   node scripts/sync-plhq.mjs --with-dieu-khoan       # (opt-in, mặc định TẮT) tải dist/dieu-khoan.json (CHỈ NGUYEN_VAN_NGUON_A)
//   node scripts/sync-plhq.mjs --dieu-khoan-from <tệp> # (opt-in) đọc dist/dieu-khoan.json cục bộ
//   node scripts/sync-plhq.mjs --with-thuc-the         # (opt-in, mặc định TẮT) tải dist/thuc-the.json (thuc-the-plhq@1, đủ 40 mã VNACCS)
//   node scripts/sync-plhq.mjs --thuc-the-from <tệp>   # (opt-in) đọc dist/thuc-the.json cục bộ
//   node scripts/sync-plhq.mjs --with-thu-tuc          # (opt-in, mặc định TẮT) tải dist/thu-tuc.json (thu-tuc@1)
//   node scripts/sync-plhq.mjs --thu-tuc-from <tệp>    # (opt-in) đọc dist/thu-tuc.json cục bộ
//   node scripts/sync-plhq.mjs --with-pvtm             # (opt-in, mặc định TẮT) tải dist/pvtm.json (pvtm@1)
//   node scripts/sync-plhq.mjs --pvtm-from <tệp>       # (opt-in) đọc dist/pvtm.json cục bộ
//   node scripts/sync-plhq.mjs --with-fta              # (opt-in, mặc định TẮT) tải dist/xuat-xu-fta.json (fta-psr@2)
//   node scripts/sync-plhq.mjs --fta-from <tệp>        # (opt-in) đọc dist/xuat-xu-fta.json cục bộ
//   node scripts/sync-plhq.mjs --with-do-thi           # (opt-in, mặc định TẮT) tải dist/do-thi-plhq.json (do-thi-plhq@1)
//   node scripts/sync-plhq.mjs --do-thi-from <tệp>     # (opt-in) đọc dist/do-thi-plhq.json cục bộ
//   node scripts/sync-plhq.mjs --kiem-loai-hinh        # đối chiếu 40 mã loại hình VNACCS (1357/QĐ-TCHQ) với data/customs-types.json
//   node scripts/sync-plhq.mjs --summary <tệp.md>      # ghi tóm tắt thay đổi (cho workflow plhq-sync)
//   node scripts/sync-plhq.mjs --touch-freshness       # cập nhật lastCheckedAt của plhqRegistry nếu đã cũ ≥ 6 ngày
// Không ghi tệp khi chỉ ngày đồng bộ đổi. Mã thoát 0; workflow đọc dòng "CHANGED=" / "LARGE=" trên stdout.
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Tải từ GitHub Releases (bản phát hành mới nhất, kèm SHA256SUMS): kho oz-wiki-plhq ngừng commit dist/ vào main (mục C2 bên kho đó).
const BASE_DIST_URL = 'https://github.com/ozvietnam/oz-wiki-plhq/releases/latest/download';
const URL_MAC_DINH = `${BASE_DIST_URL}/registry.json`;
const URL_HS = `${BASE_DIST_URL}/hs-index.json`;
const URL_HS_THEO_MA = `${BASE_DIST_URL}/hs-index-theo-ma.json`;
const URL_DK = `${BASE_DIST_URL}/dieu-khoan.json`;
const URL_THUC_THE = `${BASE_DIST_URL}/thuc-the.json`;
const URL_THU_TUC = `${BASE_DIST_URL}/thu-tuc.json`;
const URL_PVTM = `${BASE_DIST_URL}/pvtm.json`;
const URL_FTA = `${BASE_DIST_URL}/xuat-xu-fta.json`;
const URL_DO_THI = `${BASE_DIST_URL}/do-thi-plhq.json`;
const URL_MANIFEST = `${BASE_DIST_URL}/manifest.json`;

/** Bảng tệp máy chuẩn trong dist/manifest.json (chuẩn phân lớp lop-kho@1): 13 tệp từ 1.7.0, thêm 4 tệp LUAT ở lược đồ 1.10.0 = 17 tệp. */
export const LOP_DU_LIEU_CHUAN_TEP = Object.freeze({
  'registry.json': 'LUAT',
  'hs-index.json': 'LUAT',
  'hs-index-theo-ma.json': 'LUAT',
  'wiki-index.json': 'BO_TRO',
  'wiki-chunks.json': 'BO_TRO',
  'dieu-khoan.json': 'LUAT',
  'cas-index.json': 'LUAT',
  'chinh-sach-mo-ta.json': 'BO_TRO',
  'xuat-xu-fta.json': 'LUAT',
  'pvtm.json': 'LUAT',
  'thu-tuc.json': 'LUAT',
  'thuc-the.json': 'RUT_TU_LUAT',
  'do-thi-plhq.json': 'RUT_TU_LUAT',
  'bien-gioi-van-chuyen.json': 'LUAT',
  'shtt-bien-gioi.json': 'LUAT',
  'ktstq-aeo.json': 'LUAT',
  'bang-thay-doi.json': 'LUAT',
});

/** Chuẩn tách lớp nội bộ (truong_lan) của các tệp đa tầng trong dist/manifest.json (1.7.0). */
export const TRUONG_LAN_CHUAN_TEP = Object.freeze({
  'hs-index-theo-ma.json': Object.freeze({
    ma: 'LUAT',
    canh_bao_ma: 'KY_THUAT',
    anh_xa_ahtn_cu: 'BO_TRO',
    tien_le_tb_tchq: 'TIEN_LE',
  }),
  'dieu-khoan.json': Object.freeze({
    nguyen_van_nguon_a: 'LUAT',
    tom_tat_nhap: 'BO_TRO',
  }),
  'do-thi-plhq.json': Object.freeze({
    BAC_1_CONG_BO: 'LUAT',
    BAC_2_TAT_DINH: 'RUT_TU_LUAT',
    BAC_3_BO_TRO: 'BO_TRO',
  }),
});

/** Danh mục bất biến 40 mã loại hình tờ khai VNACCS theo Quyết định 1357/QĐ-TCHQ (16 xuất + 24 nhập). */
export const MA_LOAI_HINH_VNACCS_1357 = Object.freeze({
  XUAT_KHAU: Object.freeze([
    'B11', 'B12', 'B13', 'C12', 'C22',
    'E42', 'E52', 'E54', 'E62', 'E82',
    'G21', 'G22', 'G23', 'G24', 'G61', 'H21',
  ]),
  NHAP_KHAU: Object.freeze([
    'A11', 'A12', 'A21', 'A31', 'A41', 'A42', 'A43', 'A44',
    'C11', 'C21',
    'E11', 'E13', 'E15', 'E21', 'E23', 'E31', 'E33', 'E41',
    'G11', 'G12', 'G13', 'G14', 'G51', 'H11',
  ]),
});

const TINH_TRANG = new Set([
  'CON_HIEU_LUC',
  'HET_HIEU_LUC',
  'HET_HIEU_LUC_MOT_PHAN',
  'TAM_NGUNG_HIEU_LUC',
  'CHUA_CO_HIEU_LUC',
  'CHUA_XAC_MINH',
]);
const NGUONG_DOI_TINH_TRANG = 10;
const FRESHNESS = join(ROOT, 'data', 'data-freshness.json');
const CUSTOMS_TYPES_DEFAULT = join(ROOT, 'data', 'customs-types.json');
export const GHI_NGUON_CC_BY = 'Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0)';

function docThamSo(args, co) {
  const idx = args.indexOf(co);
  if (idx < 0) return null;
  const val = args[idx + 1];
  if (!val || val.startsWith('--')) throw new Error(`Thiếu giá trị cho tuỳ chọn ${co}`);
  return val;
}

function kiemMajor1x(tenTep, raw) {
  if (raw?.luoc_do_phien_ban && !String(raw.luoc_do_phien_ban).startsWith('1.')) {
    throw new Error(`${tenTep} luoc_do_phien_ban không tương thích: ${raw.luoc_do_phien_ban}`);
  }
}

async function taiHoacDocTep({ fromPath, url, batBuoc = false }) {
  if (fromPath) {
    const rawText = readFileSync(fromPath, 'utf8');
    return { raw: JSON.parse(rawText), rawText, source: fromPath };
  }
  const res = await fetch(url);
  if (res.status === 404 && !batBuoc) return { raw: null, rawText: null, source: url, notFound: true };
  if (!res.ok) throw new Error(`HTTP ${res.status} khi tải ${url}`);
  const rawText = await res.text();
  return { raw: JSON.parse(rawText), rawText, source: url };
}

/**
 * Đối chiếu dist/manifest.json (lược đồ 1.7.0, chuẩn lớp dữ liệu lop-kho@1, đủ các tệp dist/*.json trong LOP_DU_LIEU_CHUAN_TEP):
 * kiểm major `1.x`, chuẩn lớp dữ liệu, truong_lan và SHA-256 + byte length của từng tệp đã tải.
 */
export function kiemTraManifest(manifest, rawTextByFile = {}) {
  if (!manifest || typeof manifest !== 'object' || !manifest.tep || typeof manifest.tep !== 'object' || Array.isArray(manifest.tep)) {
    throw new Error('manifest.json không hợp lệ hoặc thiếu tep{}');
  }
  const ver = manifest.luoc_do_phien_ban;
  if (ver && !String(ver).startsWith('1.')) {
    throw new Error(`manifest.json luoc_do_phien_ban không tương thích: ${ver}`);
  }
  if (manifest.chuan_lop_du_lieu && manifest.chuan_lop_du_lieu !== 'lop-kho@1') {
    throw new Error(`manifest.json chuan_lop_du_lieu lệch: nhận ${manifest.chuan_lop_du_lieu}, kỳ vọng lop-kho@1`);
  }

  const danhSachTepManifest = Object.keys(manifest.tep);
  if (manifest.tong_tep !== undefined) {
    if (typeof manifest.tong_tep !== 'number' || manifest.tong_tep !== danhSachTepManifest.length) {
      throw new Error(`manifest.json tong_tep (${manifest.tong_tep}) lệch số mục tep{} (${danhSachTepManifest.length})`);
    }
    const soTepChuan = Object.keys(LOP_DU_LIEU_CHUAN_TEP).length;
    if (manifest.tong_tep !== soTepChuan) {
      throw new Error(`manifest.json tong_tep phải bằng ${soTepChuan} (nhận ${manifest.tong_tep})`);
    }
    for (const tenChuan of Object.keys(LOP_DU_LIEU_CHUAN_TEP)) {
      if (!manifest.tep[tenChuan]) {
        throw new Error(`manifest.json (${soTepChuan} tệp) thiếu mục bắt buộc: ${tenChuan}`);
      }
    }
  }

  for (const [tenTep, entry] of Object.entries(manifest.tep)) {
    const expectedLop = LOP_DU_LIEU_CHUAN_TEP[tenTep];
    if (!expectedLop) {
      throw new Error(`manifest.json chứa tệp ngoài danh mục ${Object.keys(LOP_DU_LIEU_CHUAN_TEP).length} tệp chuẩn: ${tenTep}`);
    }
    if (!entry || typeof entry !== 'object') {
      throw new Error(`manifest.json tep["${tenTep}"] không hợp lệ`);
    }
    if (!entry.lop_du_lieu || entry.lop_du_lieu !== expectedLop) {
      throw new Error(`manifest.json tep["${tenTep}"].lop_du_lieu lệch: nhận ${entry.lop_du_lieu}, kỳ vọng ${expectedLop}`);
    }
    if (typeof entry.bytes !== 'number' || !Number.isInteger(entry.bytes) || entry.bytes < 0) {
      throw new Error(`manifest.json tep["${tenTep}"].bytes không hợp lệ: ${entry.bytes}`);
    }
    if (typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      throw new Error(`manifest.json tep["${tenTep}"].sha256 không hợp lệ`);
    }

    const chuanTruongLan = TRUONG_LAN_CHUAN_TEP[tenTep];
    if (chuanTruongLan) {
      if (manifest.tong_tep !== undefined && (!entry.truong_lan || typeof entry.truong_lan !== 'object')) {
        throw new Error(`manifest.json tep["${tenTep}"] thiếu truong_lan`);
      }
      if (entry.truong_lan) {
        for (const [truong, lopKyVong] of Object.entries(chuanTruongLan)) {
          const lopThucTe = entry.truong_lan[truong];
          if (lopThucTe !== undefined && lopThucTe !== lopKyVong) {
            throw new Error(`manifest.json ${tenTep}.truong_lan.${truong} phải là ${lopKyVong} (nhận ${lopThucTe})`);
          }
          if (manifest.tong_tep !== undefined && lopThucTe === undefined) {
            throw new Error(`manifest.json ${tenTep}.truong_lan thiếu trường ${truong}`);
          }
        }
      }
    }
  }

  const daKiem = [];
  for (const [tenTep, rawText] of Object.entries(rawTextByFile || {})) {
    if (rawText == null) continue;
    const entry = manifest.tep[tenTep];
    if (!entry) throw new Error(`manifest.json thiếu mục ${tenTep}`);
    const buf = Buffer.isBuffer(rawText) ? rawText : Buffer.from(String(rawText), 'utf8');
    if (buf.length !== entry.bytes) {
      throw new Error(`${tenTep} lệch kích thước byte: thực tế ${buf.length}, manifest ${entry.bytes}`);
    }
    const actualSha = createHash('sha256').update(buf).digest('hex');
    if (actualSha !== entry.sha256) {
      throw new Error(`${tenTep} lệch SHA-256: thực tế ${actualSha}, manifest ${entry.sha256}`);
    }
    let parsed = null;
    try {
      parsed = JSON.parse(buf.toString('utf8'));
    } catch {
      throw new Error(`${tenTep} không phải JSON hợp lệ`);
    }
    if (parsed?.lop_du_lieu && parsed.lop_du_lieu !== entry.lop_du_lieu) {
      throw new Error(`${tenTep} lop_du_lieu nội tại (${parsed.lop_du_lieu}) lệch manifest (${entry.lop_du_lieu})`);
    }
    daKiem.push(tenTep);
  }

  return {
    schemaVersion: ver || null,
    chuanLopDuLieu: manifest.chuan_lop_du_lieu || null,
    tongTep: danhSachTepManifest.length,
    daKiem,
  };
}

/** Giữ đúng các trường hs-code-api dùng — bản chụp nhỏ, ổn định (tương thích 1.6.0 & 1.7.0). */
export function rutGon(raw) {
  if (!raw || !Array.isArray(raw.van_ban)) throw new Error('registry.json không có van_ban[]');
  kiemMajor1x('registry.json', raw);
  const loi = [];
  const docs = raw.van_ban.map((d) => {
    if (!d.so_hieu || !TINH_TRANG.has(d.tinh_trang)) loi.push(d.so_hieu || '(thiếu số hiệu)');
    return {
      id: d.id || (d.slug ? `vb:${d.slug}` : null),
      van: d.van || null,
      soHieu: d.so_hieu,
      soHieuKhac: Array.isArray(d.so_hieu_khac) ? d.so_hieu_khac : [],
      ten: d.ten,
      loai: d.loai,
      coQuan: d.co_quan,
      ngayBanHanh: d.ngay_ban_hanh || null,
      hieuLucTu: d.hieu_luc_tu || null,
      hetHieuLucTu: d.het_hieu_luc_tu || null,
      tinhTrang: d.tinh_trang,
      nhanh: d.nhanh || [],
      quanHeNguoc: d.quan_he_nguoc || {},
      nguonA: (d.nguon || []).map((n) => n.url).filter(Boolean).slice(0, 3),
      bacNguon: d.bac_nguon_cao_nhat || null,
      xacMinh: {
        muc: d.xac_minh?.muc || 'CHUA_XAC_MINH',
        hieuLucDaDoiChieu: d.xac_minh?.hieu_luc_da_doi_chieu === true,
        ngay: d.xac_minh?.ngay || null,
        chan: d.xac_minh?.chan
          ? {
              ma: d.xac_minh.chan.ma || null,
              viecTiep: d.xac_minh.chan.viec_tiep || null,
              ngay: d.xac_minh.chan.ngay || null,
            }
          : null,
      },
      slug: d.slug,
    };
  });
  if (loi.length) throw new Error(`văn bản thiếu số hiệu/tình trạng hợp lệ: ${loi.slice(0, 5).join(', ')}`);
  return docs;
}

/** So bản chụp cũ với bản mới — bỏ qua syncedAt/source. */
export function soSanh(cu, moi) {
  const theoSo = (ds) => new Map((ds || []).map((d) => [d.soHieu, d]));
  const a = theoSo(cu?.documents);
  const b = theoSo(moi.documents);
  const them = [...b.keys()].filter((k) => !a.has(k));
  const bot = [...a.keys()].filter((k) => !b.has(k));
  const doiTinhTrang = [...b.keys()].filter((k) => a.has(k) && a.get(k).tinhTrang !== b.get(k).tinhTrang)
    .map((k) => ({ soHieu: k, tu: a.get(k).tinhTrang, thanh: b.get(k).tinhTrang }));
  const doiKhac = [...b.keys()].filter((k) => a.has(k) && JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k))).length;
  return { them, bot, doiTinhTrang, doiKhac, coDoi: them.length + bot.length + doiKhac > 0 || cu?.registryVersion !== moi.registryVersion };
}

/** Ánh xạ mã AHTN cũ → EN2022 (BO_TRO) trích từ dist/hs-index-theo-ma.json. */
export function rutGonAnhXaAhtnCu(raw) {
  if (!raw || typeof raw !== 'object') return null;
  kiemMajor1x('hs-index-theo-ma.json', raw);
  const ax = raw.anh_xa_ahtn_cu;
  if (!ax || typeof ax !== 'object' || !ax.mapping || typeof ax.mapping !== 'object' || Array.isArray(ax.mapping)) {
    return null;
  }
  if (ax.lop_du_lieu && ax.lop_du_lieu !== 'BO_TRO') {
    throw new Error(`hs-index-theo-ma.json anh_xa_ahtn_cu.lop_du_lieu lệch: nhận ${ax.lop_du_lieu}, kỳ vọng BO_TRO`);
  }
  const mapping = {};
  for (const [cu, v] of Object.entries(ax.mapping)) {
    if (/^\d{8}$/.test(cu) && v && /^\d{4,8}$/.test(v.hs_moi || '')) {
      mapping[cu] = { hsMoi: v.hs_moi, loai: v.loai || null };
    }
  }
  return {
    lopDuLieu: ax.lop_du_lieu || 'BO_TRO',
    phienBanCu: ax.phien_ban_cu || null,
    phienBanMoi: ax.phien_ban_moi || null,
    tongDuocAnhXa: Object.keys(mapping).length,
    mapping,
  };
}

/** Bảng mã HS ↔ văn bản: giữ trường hs-code-api dùng, camelCase (tương thích 1.6.0 & 1.7.0). */
export function rutGonHsIndex(raw) {
  if (!raw || !Array.isArray(raw.van_ban)) throw new Error('hs-index.json không có van_ban[]');
  kiemMajor1x('hs-index.json', raw);
  return raw.van_ban.map((v) => ({
    soHieu: v.so_hieu,
    ten: v.ten,
    tinhTrang: v.tinh_trang,
    hieuLucTu: v.hieu_luc_tu || null,
    hetHieuLucTu: v.het_hieu_luc_tu || null,
    hieuLucDaDoiChieu: v.hieu_luc_da_doi_chieu === true,
    table: {
      file: v.bang?.tep || null,
      source: v.bang?.nguon || null,
      extractedBy: v.bang?.trich_boi || null,
      date: v.bang?.ngay || null,
      verified: v.bang?.da_doi_chieu === true,
      phienBanAhtn: v.bang?.phien_ban_ahtn || null,
    },
    slug: v.slug,
    rows: (v.dong || []).map((d) => ({
      nutBieu: d.nut_bieu || (d.ma_hs ? `bieu:${d.ma_hs}` : null),
      van: d.van || null,
      hs: d.ma_hs || null,
      moTa: d.mo_ta,
      nhom: d.nhom || null,
      phuLuc: d.phu_luc || null,
      loaiTacDong: d.loai_tac_dong,
      mucRuiRo: d.muc_rui_ro || null,
      dieuKien: d.dieu_kien || null,
      danChieu: d.dan_chieu || null,
      trang: d.trang ? Number(d.trang) : null,
    })),
  }));
}

/**
 * Rút gọn dist/dieu-khoan.json (luoc_do_phien_ban: '1.5.0' → '1.7.0'):
 * CHỈ trích xuất tầng NGUYEN_VAN_NGUON_A; tuyệt đối KHÔNG trộn TOM_TAT_NHAP thành căn cứ pháp lý.
 */
export function rutGonDieuKhoan(raw) {
  if (!raw || !Array.isArray(raw.nguyen_van_nguon_a)) {
    throw new Error('dieu-khoan.json không có nguyen_van_nguon_a[]');
  }
  kiemMajor1x('dieu-khoan.json', raw);
  return raw.nguyen_van_nguon_a
    .filter((d) => d && d.tang_tin_cay === 'NGUYEN_VAN_NGUON_A')
    .map((d) => ({
      soHieu: d.so_hieu,
      slug: d.slug,
      ten: d.ten,
      tinhTrang: d.tinh_trang || null,
      hieuLucTu: d.hieu_luc_tu || null,
      hetHieuLucTu: d.het_hieu_luc_tu || null,
      hieuLucDaDoiChieu: d.hieu_luc_da_doi_chieu === true,
      nguonA: d.nguon_a || null,
      tangTinCay: 'NGUYEN_VAN_NGUON_A',
      dieuKhoan: (Array.isArray(d.dieu_khoan) ? d.dieu_khoan : []).map((k) => ({
        id: k.id || null,
        van: k.van || null,
        dieu: k.dieu,
        khoan: k.khoan ?? null,
        diem: k.diem ?? null,
        noiDung: k.noi_dung,
        trangPdf: k.trang_pdf ?? null,
        sha256Pdf: k.sha256_pdf || null,
        trangThaiDieu: k.trang_thai_dieu || 'NGUYEN_BAN',
        lichSuTacDong: Array.isArray(k.lich_su_tac_dong) ? k.lich_su_tac_dong : [],
      })),
    }));
}

/**
 * Kiểm chặt 40 thực thể LOAI_HINH_HAI_QUAN (16 XUAT_KHAU + 24 NHAP_KHAU theo Quyết định 1357/QĐ-TCHQ)
 * từ dist/thuc-the.json (hoặc mảng thực thể đã chuẩn hoá).
 */
export function kiemVaTrichLoaiHinhVnaccs(rawOrEntities) {
  const ds = Array.isArray(rawOrEntities)
    ? rawOrEntities
    : (Array.isArray(rawOrEntities?.thuc_the) ? rawOrEntities.thuc_the : rawOrEntities?.entities);
  if (!Array.isArray(ds)) {
    throw new Error('thuc-the.json thiếu mảng thuc_the[] để kiểm tra 40 mã loại hình VNACCS');
  }

  const loaiHinh = ds.filter((e) => e && e.nhom === 'LOAI_HINH_HAI_QUAN');
  const tapXuatChuan = new Set(MA_LOAI_HINH_VNACCS_1357.XUAT_KHAU);
  const tapNhapChuan = new Set(MA_LOAI_HINH_VNACCS_1357.NHAP_KHAU);
  const daGap = new Map();

  for (const e of loaiHinh) {
    const ma = String(e.ma || '').trim().toUpperCase();
    if (!ma) throw new Error('LOAI_HINH_HAI_QUAN có thực thể thiếu mã');
    if (daGap.has(ma)) throw new Error(`LOAI_HINH_HAI_QUAN trùng mã ${ma}`);

    const lop = e.lop_du_lieu || e.lopDuLieu;
    if (lop !== 'LUAT') {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} phải có lop_du_lieu = LUAT (nhận ${lop})`);
    }
    const idKyVong = `lh:${ma.toLowerCase()}`;
    if (e.id !== idKyVong) {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} có id không chuẩn: nhận ${e.id}, kỳ vọng ${idKyVong}`);
    }
    const tt = e.thuoc_tinh || e.thuocTinh || {};
    const chieu = tt.chieu;
    if (chieu !== 'NHAP_KHAU' && chieu !== 'XUAT_KHAU') {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} thiếu chiều NHAP_KHAU/XUAT_KHAU hợp lệ (nhận ${chieu})`);
    }
    if (!tt.nhom_nghiep_vu && !tt.nhomNghiepVu) {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} thiếu nhom_nghiep_vu`);
    }
    const canCu = e.van_ban_can_cu || e.vanBanCanCu || [];
    if (!Array.isArray(canCu) || !canCu.includes('1357/QĐ-TCHQ')) {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} thiếu căn cứ 1357/QĐ-TCHQ`);
    }
    const tenGoc = String(e.ten || '').trim();
    const tenChuan = tenGoc.replace(new RegExp(`^${ma}\\s*[—–-]\\s*`), '').trim();
    if (!tenChuan) {
      throw new Error(`LOAI_HINH_HAI_QUAN ${ma} thiếu tên loại hình tiếng Việt`);
    }

    daGap.set(ma, {
      id: e.id,
      ma,
      ten: tenGoc,
      tenChuan,
      chieu,
      direction: chieu === 'NHAP_KHAU' ? 'NK' : 'XK',
      khaiKetHop: Boolean(tt.khai_ket_hop ?? tt.khaiKetHop),
      nhomNghiepVu: tt.nhom_nghiep_vu || tt.nhomNghiepVu,
      ghiChuChinhSach: tt.ghi_chu_chinh_sach || tt.ghiChuChinhSach || '',
      vanBanCanCu: canCu,
      van: e.van || null,
    });
  }

  const thieuXuat = MA_LOAI_HINH_VNACCS_1357.XUAT_KHAU.filter((m) => !daGap.has(m));
  const thieuNhap = MA_LOAI_HINH_VNACCS_1357.NHAP_KHAU.filter((m) => !daGap.has(m));
  const maLa = [...daGap.keys()].filter((m) => !tapXuatChuan.has(m) && !tapNhapChuan.has(m));
  const saiChieu = [...daGap.values()].filter((x) => (
    (tapXuatChuan.has(x.ma) && x.chieu !== 'XUAT_KHAU')
    || (tapNhapChuan.has(x.ma) && x.chieu !== 'NHAP_KHAU')
  ));

  if (thieuXuat.length || thieuNhap.length || maLa.length || saiChieu.length) {
    const chiTiet = [
      thieuXuat.length ? `thiếu mã xuất (${thieuXuat.join(', ')})` : null,
      thieuNhap.length ? `thiếu mã nhập (${thieuNhap.join(', ')})` : null,
      maLa.length ? `mã ngoài 1357/QĐ-TCHQ (${maLa.join(', ')})` : null,
      saiChieu.length ? `sai chiều (${saiChieu.map((x) => `${x.ma}:${x.chieu}`).join(', ')})` : null,
    ].filter(Boolean).join('; ');
    throw new Error(`LOAI_HINH_HAI_QUAN không khớp chuẩn 40 mã VNACCS (16 xuất + 24 nhập): ${chiTiet}`);
  }

  return [...daGap.values()];
}

/**
 * Đối chiếu chuẩn 40 mã loại hình tờ khai VNACCS (1357/QĐ-TCHQ: 16 xuất + 24 nhập)
 * giữa dist/thuc-the.json và data/customs-types.json.
 */
export function kiemLoaiHinhVnaccs(thucTheRaw, customsTypesJson, { nemLoi = false } = {}) {
  const dsChuan = kiemVaTrichLoaiHinhVnaccs(thucTheRaw);
  if (!customsTypesJson || typeof customsTypesJson !== 'object' || !customsTypesJson.types || typeof customsTypesJson.types !== 'object') {
    throw new Error('customs-types.json không hợp lệ hoặc thiếu types{}');
  }

  const tapMaVnaccs = new Set(dsChuan.map((x) => x.ma));
  const thieuMa = [];
  const lechChieu = [];
  const lechSieuDuLieu = [];

  for (const chuan of dsChuan) {
    const row = customsTypesJson.types[chuan.ma];
    if (!row) {
      thieuMa.push(chuan.ma);
      continue;
    }
    if (row.direction !== chuan.direction || (row.chieuPlhq && row.chieuPlhq !== chuan.chieu)) {
      lechChieu.push({
        ma: chuan.ma,
        thucTe: row.direction || null,
        chieuPlhq: row.chieuPlhq || null,
        kyVong: chuan.direction,
        chieuKyVong: chuan.chieu,
      });
    }
    const vanDe = [];
    if (row.vnaccs1357 !== true) vanDe.push('vnaccs1357!=true');
    if (row.idPlhq !== chuan.id) vanDe.push(`idPlhq=${row.idPlhq || 'null'}`);
    if (row.chieuPlhq !== chuan.chieu) vanDe.push(`chieuPlhq=${row.chieuPlhq || 'null'}`);
    if (row.nhomNghiepVu !== chuan.nhomNghiepVu) vanDe.push(`nhomNghiepVu=${row.nhomNghiepVu || 'null'}`);
    if (typeof row.khaiKetHop !== 'boolean' || row.khaiKetHop !== chuan.khaiKetHop) vanDe.push('khaiKetHop');
    if (row.nameVi !== chuan.tenChuan) vanDe.push(`nameVi="${row.nameVi || ''}"`);
    if (!row.policyNoteVi) vanDe.push('thiếu policyNoteVi');
    if (!Array.isArray(row.legalBasis) || !row.legalBasis.includes('1357/QĐ-TCHQ')) vanDe.push('thiếu legalBasis 1357/QĐ-TCHQ');
    if (vanDe.length) {
      lechSieuDuLieu.push({ ma: chuan.ma, vanDe });
    }
  }

  const maNgoai1357GanNhanSai = [];
  const maTuongThichNguoc = [];
  for (const [code, row] of Object.entries(customsTypesJson.types)) {
    if (tapMaVnaccs.has(code)) continue;
    if (row?.vnaccs1357 === true) maNgoai1357GanNhanSai.push(code);
    else maTuongThichNguoc.push(code);
  }

  const maCoLoi = new Set([
    ...thieuMa,
    ...lechChieu.map((x) => x.ma),
    ...lechSieuDuLieu.map((x) => x.ma),
  ]);
  const ok = maCoLoi.size === 0 && maNgoai1357GanNhanSai.length === 0;

  if (!ok && nemLoi) {
    const tomTat = [
      thieuMa.length ? `thiếu mã [${thieuMa.join(', ')}]` : null,
      lechChieu.length ? `lệch chiều [${lechChieu.map((x) => `${x.ma}:${x.thucTe}->${x.kyVong}`).join(', ')}]` : null,
      lechSieuDuLieu.length ? `lệch siêu dữ liệu [${lechSieuDuLieu.map((x) => `${x.ma}(${x.vanDe.join(',')})`).join('; ')}]` : null,
      maNgoai1357GanNhanSai.length ? `mã ngoài 1357 gắn vnaccs1357=true [${maNgoai1357GanNhanSai.join(', ')}]` : null,
    ].filter(Boolean).join(' | ');
    throw new Error(`Đối chiếu customs-types.json với 40 mã VNACCS (1357/QĐ-TCHQ) thất bại: ${tomTat}`);
  }

  return {
    ok,
    tongVnaccs: dsChuan.length,
    soXuatKhau: MA_LOAI_HINH_VNACCS_1357.XUAT_KHAU.length,
    soNhapKhau: MA_LOAI_HINH_VNACCS_1357.NHAP_KHAU.length,
    daKhop: dsChuan.length - maCoLoi.size,
    thieuMa,
    lechChieu,
    lechSieuDuLieu,
    maNgoai1357GanNhanSai,
    maTuongThichNguoc,
  };
}

/**
 * Rút gọn và kiểm khuôn dist/thuc-the.json (thuc-the-plhq@1, lop_du_lieu: RUT_TU_LUAT):
 * bắt buộc đủ 40 thực thể LOAI_HINH_HAI_QUAN (16 xuất + 24 nhập).
 */
export function rutGonThucThe(raw) {
  if (!raw || !Array.isArray(raw.thuc_the)) {
    throw new Error('thuc-the.json không có thuc_the[]');
  }
  kiemMajor1x('thuc-the.json', raw);
  if (raw.chuan_thuc_the !== 'thuc-the-plhq@1') {
    throw new Error(`thuc-the.json chuan_thuc_the lệch: nhận ${raw.chuan_thuc_the}, kỳ vọng thuc-the-plhq@1`);
  }
  if (raw.lop_du_lieu && raw.lop_du_lieu !== 'RUT_TU_LUAT') {
    throw new Error(`thuc-the.json lop_du_lieu lệch: nhận ${raw.lop_du_lieu}, kỳ vọng RUT_TU_LUAT`);
  }
  kiemVaTrichLoaiHinhVnaccs(raw);

  const HOP_LE_LOP_THUC_THE = new Set(['LUAT', 'RUT_TU_LUAT']);
  const entities = raw.thuc_the.map((e, idx) => {
    if (!e || !e.id || !e.nhom || !e.ma || !e.ten) {
      throw new Error(`thuc-the.json phần tử #${idx} thiếu id/nhom/ma/ten`);
    }
    if (!HOP_LE_LOP_THUC_THE.has(e.lop_du_lieu)) {
      throw new Error(`thuc-the.json thực thể ${e.id} có lop_du_lieu không hợp lệ: ${e.lop_du_lieu}`);
    }
    return {
      id: e.id,
      nhom: e.nhom,
      lopDuLieu: e.lop_du_lieu,
      ma: e.ma,
      ten: e.ten,
      tuKhoaDongNghia: Array.isArray(e.tu_khoa_dong_nghia) ? e.tu_khoa_dong_nghia : [],
      vanBanCanCu: Array.isArray(e.van_ban_can_cu) ? e.van_ban_can_cu : [],
      diemNeoDieuKhoan: (Array.isArray(e.diem_neo_dieu_khoan) ? e.diem_neo_dieu_khoan : []).map((n) => ({
        idDieu: n.id_dieu || null,
        soHieu: n.so_hieu || null,
        viTri: Array.isArray(n.vi_tri) ? n.vi_tri : null,
        khopNguyenVan: n.khop_nguyen_van || null,
        vanTay: n.van_tay || null,
      })),
      thuocTinh: e.thuoc_tinh || {},
      van: e.van || null,
    };
  });

  return {
    chuanThucThe: raw.chuan_thuc_the,
    thongKe: raw.thong_ke || null,
    entities,
  };
}

/** Rút gọn và kiểm khuôn dist/thu-tuc.json (thu-tuc@1, lop_du_lieu: LUAT). */
export function rutGonThuTuc(raw) {
  if (!raw || !Array.isArray(raw.thu_tuc)) {
    throw new Error('thu-tuc.json không có thu_tuc[]');
  }
  kiemMajor1x('thu-tuc.json', raw);
  if (raw.chuan_thu_tuc !== 'thu-tuc@1') {
    throw new Error(`thu-tuc.json chuan_thu_tuc lệch: nhận ${raw.chuan_thu_tuc}, kỳ vọng thu-tuc@1`);
  }
  if (raw.lop_du_lieu && raw.lop_du_lieu !== 'LUAT') {
    throw new Error(`thu-tuc.json lop_du_lieu lệch: nhận ${raw.lop_du_lieu}, kỳ vọng LUAT`);
  }
  return raw.thu_tuc.map((t, idx) => {
    if (!t || !t.id || !t.ma_thu_tuc || !t.ten_thu_tuc) {
      throw new Error(`thu-tuc.json phần tử #${idx} thiếu id/ma_thu_tuc/ten_thu_tuc`);
    }
    return {
      id: t.id,
      van: t.van || null,
      maThuTuc: t.ma_thu_tuc,
      tenThuTuc: t.ten_thu_tuc,
      boQuanLy: t.bo_quan_ly || null,
      coQuanThucHien: t.co_quan_thuc_hien || null,
      loaiNghiaVu: t.loai_nghia_vu || null,
      thoiDiemKiemTra: t.thoi_diem_kiem_tra || null,
      congNsw: t.cong_nsw
        ? {
            coTrenNsw: t.cong_nsw.co_tren_nsw === true,
            maTthc: t.cong_nsw.ma_tthc || null,
            ghiChu: t.cong_nsw.ghi_chu || null,
          }
        : null,
      hieuLucTu: t.hieu_luc_tu || null,
      hetHieuLucTu: t.het_hieu_luc_tu || null,
      vanBanChuDao: Array.isArray(t.van_ban_chu_dao) ? t.van_ban_chu_dao : [],
      hoSoBatBuoc: Array.isArray(t.ho_so_bat_buoc) ? t.ho_so_bat_buoc : [],
      thoiHanGiaiQuyet: t.thoi_han_giai_quyet || null,
      truongHopMienGiam: Array.isArray(t.truong_hop_mien_giam) ? t.truong_hop_mien_giam : [],
      danhMucApDung: Array.isArray(t.danh_muc_ap_dung) ? t.danh_muc_ap_dung : [],
      soHieuDanhMuc: Array.isArray(t.so_hieu_danh_muc) ? t.so_hieu_danh_muc : [],
      maChuongHsGoiY: Array.isArray(t.ma_chuong_hs_goi_y) ? t.ma_chuong_hs_goi_y : [],
    };
  });
}

/** Rút gọn và kiểm khuôn dist/pvtm.json (pvtm@1, lop_du_lieu: LUAT). */
export function rutGonPvtm(raw) {
  if (!raw || !Array.isArray(raw.vu_viec)) {
    throw new Error('pvtm.json không có vu_viec[]');
  }
  kiemMajor1x('pvtm.json', raw);
  if (raw.chuan_pvtm !== 'pvtm@1') {
    throw new Error(`pvtm.json chuan_pvtm lệch: nhận ${raw.chuan_pvtm}, kỳ vọng pvtm@1`);
  }
  if (raw.lop_du_lieu && raw.lop_du_lieu !== 'LUAT') {
    throw new Error(`pvtm.json lop_du_lieu lệch: nhận ${raw.lop_du_lieu}, kỳ vọng LUAT`);
  }
  return raw.vu_viec.map((v, idx) => {
    if (!v || !v.id || !v.ma_vu_viec || !v.loai_bien_phap || !v.trang_thai) {
      throw new Error(`pvtm.json phần tử #${idx} thiếu id/ma_vu_viec/loai_bien_phap/trang_thai`);
    }
    return {
      id: v.id,
      van: v.van || null,
      maVuViec: v.ma_vu_viec,
      loaiBienPhap: v.loai_bien_phap,
      tenMatHang: v.ten_mat_hang || null,
      trangThai: v.trang_thai,
      xuatXuBiAp: Array.isArray(v.xuat_xu_bi_ap) ? v.xuat_xu_bi_ap : [],
      maHs: Array.isArray(v.ma_hs) ? v.ma_hs : [],
      nutBieu: Array.isArray(v.nut_bieu) ? v.nut_bieu : [],
      daiThueSuatPhanTram: v.dai_thue_suat_phan_tram || null,
      hieuLucTu: v.hieu_luc_tu || null,
      hetHieuLucTu: v.het_hieu_luc_tu || null,
      mienTruCoBan: v.mien_tru_co_ban === true,
      chuoiQuyetDinh: Array.isArray(v.chuoi_quyet_dinh) ? v.chuoi_quyet_dinh : [],
      ghiChuPhapLy: v.ghi_chu_phap_ly || null,
    };
  });
}

/** Rút gọn và kiểm khuôn dist/xuat-xu-fta.json (fta-psr@2, lop_du_lieu: LUAT). */
export function rutGonXuatXuFta(raw) {
  if (!raw || !Array.isArray(raw.hiep_dinh) || !Array.isArray(raw.quy_tac_tham_dinh_co) || !raw.psr_theo_ma || typeof raw.psr_theo_ma !== 'object' || Array.isArray(raw.psr_theo_ma)) {
    throw new Error('xuat-xu-fta.json thiếu hiep_dinh[], quy_tac_tham_dinh_co[] hoặc psr_theo_ma{}');
  }
  kiemMajor1x('xuat-xu-fta.json', raw);
  if (raw.chuan_fta !== 'fta-psr@2') {
    throw new Error(`xuat-xu-fta.json chuan_fta lệch: nhận ${raw.chuan_fta}, kỳ vọng fta-psr@2`);
  }
  if (raw.lop_du_lieu && raw.lop_du_lieu !== 'LUAT') {
    throw new Error(`xuat-xu-fta.json lop_du_lieu lệch: nhận ${raw.lop_du_lieu}, kỳ vọng LUAT`);
  }

  const hiepDinh = raw.hiep_dinh.map((h, idx) => {
    if (!h || !h.id || !h.ma_fta || !h.ten_hiep_dinh) {
      throw new Error(`xuat-xu-fta.json hiep_dinh[${idx}] thiếu id/ma_fta/ten_hiep_dinh`);
    }
    return {
      id: h.id,
      van: h.van || null,
      maFta: h.ma_fta,
      tenHiepDinh: h.ten_hiep_dinh,
      doiTac: Array.isArray(h.doi_tac) ? h.doi_tac : [],
      mauCo: Array.isArray(h.mau_co) ? h.mau_co : [],
      tuChungNhan: h.tu_chung_nhan === true,
      deMinimisMacDinh: h.de_minimis_mac_dinh ?? null,
      hieuLucTu: h.hieu_luc_tu || null,
      ghiChuPhapLy: h.ghi_chu_phap_ly || null,
      vanBan: Array.isArray(h.van_ban) ? h.van_ban : [],
    };
  });

  const quyTacThamDinhCo = raw.quy_tac_tham_dinh_co.map((q, idx) => {
    if (!q || !q.id || !q.ma_quy_tac || !q.ten_quy_tac) {
      throw new Error(`xuat-xu-fta.json quy_tac_tham_dinh_co[${idx}] thiếu id/ma_quy_tac/ten_quy_tac`);
    }
    return {
      id: q.id,
      van: q.van || null,
      maQuyTac: q.ma_quy_tac,
      tenQuyTac: q.ten_quy_tac,
      tuKhoa: Array.isArray(q.tu_khoa) ? q.tu_khoa : [],
      dieuKhoanApDung: Array.isArray(q.dieu_khoan_ap_dung) ? q.dieu_khoan_ap_dung : [],
    };
  });

  let tongDongPsr = 0;
  for (const [khoaMa, ds] of Object.entries(raw.psr_theo_ma)) {
    if (!Array.isArray(ds)) throw new Error(`xuat-xu-fta.json psr_theo_ma["${khoaMa}"] không phải mảng`);
    tongDongPsr += ds.length;
  }

  return {
    chuanFta: raw.chuan_fta,
    vanBanKhungChung: Array.isArray(raw.van_ban_khung_chung) ? raw.van_ban_khung_chung : [],
    hiepDinh,
    quyTacThamDinhCo,
    psrTheoMa: raw.psr_theo_ma,
    tongDongPsr,
  };
}

/** Rút gọn và kiểm khuôn dist/do-thi-plhq.json (do-thi-plhq@1, lop_du_lieu: RUT_TU_LUAT, 3 bậc ADR-0002). */
export function rutGonDoThiPlhq(raw) {
  if (!raw || !Array.isArray(raw.dinh) || !Array.isArray(raw.canh)) {
    throw new Error('do-thi-plhq.json thiếu dinh[] hoặc canh[]');
  }
  kiemMajor1x('do-thi-plhq.json', raw);
  if (raw.chuan_do_thi !== 'do-thi-plhq@1') {
    throw new Error(`do-thi-plhq.json chuan_do_thi lệch: nhận ${raw.chuan_do_thi}, kỳ vọng do-thi-plhq@1`);
  }
  if (raw.lop_du_lieu && raw.lop_du_lieu !== 'RUT_TU_LUAT') {
    throw new Error(`do-thi-plhq.json lop_du_lieu lệch: nhận ${raw.lop_du_lieu}, kỳ vọng RUT_TU_LUAT`);
  }
  const chuanBac = TRUONG_LAN_CHUAN_TEP['do-thi-plhq.json'];
  if (raw.lop_du_lieu_theo_bac) {
    for (const [bac, lopKyVong] of Object.entries(chuanBac)) {
      if (raw.lop_du_lieu_theo_bac[bac] !== lopKyVong) {
        throw new Error(`do-thi-plhq.json lop_du_lieu_theo_bac.${bac} phải là ${lopKyVong}`);
      }
    }
  }

  const dinh = raw.dinh.map((d, idx) => {
    if (!d || !d.id || !d.loai_dinh) {
      throw new Error(`do-thi-plhq.json dinh[${idx}] thiếu id/loai_dinh`);
    }
    return d;
  });

  const canh = raw.canh.map((c, idx) => {
    if (!c || !c.id || !c.tu || !c.den || !c.loai_canh) {
      throw new Error(`do-thi-plhq.json canh[${idx}] thiếu id/tu/den/loai_canh`);
    }
    const lopKyVong = chuanBac[c.bac_chung_cu];
    if (!lopKyVong) {
      throw new Error(`do-thi-plhq.json canh ${c.id} có bac_chung_cu không hợp lệ: ${c.bac_chung_cu}`);
    }
    if (c.lop_du_lieu && c.lop_du_lieu !== lopKyVong) {
      throw new Error(`do-thi-plhq.json canh ${c.id} lệch lop_du_lieu (${c.lop_du_lieu} != ${lopKyVong})`);
    }
    return c;
  });

  return {
    chuanDoThi: raw.chuan_do_thi,
    lopDuLieuTheoBac: raw.lop_du_lieu_theo_bac || { ...chuanBac },
    thongKe: raw.thong_ke || null,
    dinh,
    canh,
  };
}

export async function main(args = process.argv.slice(2)) {
  const from = docThamSo(args, '--from');
  const checkOnly = args.includes('--check');
  const hsFrom = docThamSo(args, '--hs-index-from');
  const hsTheoMaFrom = docThamSo(args, '--hs-index-theo-ma-from');
  const manifestFrom = docThamSo(args, '--manifest-from');
  const withDieuKhoan = args.includes('--with-dieu-khoan');
  const dkFrom = docThamSo(args, '--dieu-khoan-from');
  const withThucThe = args.includes('--with-thuc-the');
  const thucTheFrom = docThamSo(args, '--thuc-the-from');
  const withThuTuc = args.includes('--with-thu-tuc');
  const thuTucFrom = docThamSo(args, '--thu-tuc-from');
  const withPvtm = args.includes('--with-pvtm');
  const pvtmFrom = docThamSo(args, '--pvtm-from');
  const withFta = args.includes('--with-fta');
  const ftaFrom = docThamSo(args, '--fta-from');
  const withDoThi = args.includes('--with-do-thi');
  const doThiFrom = docThamSo(args, '--do-thi-from');
  const kiemLoaiHinhFlag = args.includes('--kiem-loai-hinh');
  const customsTypesFrom = docThamSo(args, '--customs-types-from');
  const outDir = docThamSo(args, '--out-dir') || join(ROOT, 'data');
  const summaryFile = docThamSo(args, '--summary');
  const touchFreshness = args.includes('--touch-freshness');

  const OUT = join(outDir, 'plhq-registry.json');
  const OUT_HS = join(outDir, 'plhq-hs-index.json');
  const OUT_DK = join(outDir, 'plhq-dieu-khoan.json');
  const OUT_THUC_THE = join(outDir, 'plhq-thuc-the.json');
  const OUT_THU_TUC = join(outDir, 'plhq-thu-tuc.json');
  const OUT_PVTM = join(outDir, 'plhq-pvtm.json');
  const OUT_FTA = join(outDir, 'plhq-xuat-xu-fta.json');
  const OUT_DO_THI = join(outDir, 'plhq-do-thi.json');

  const { raw, rawText, source } = await taiHoacDocTep({ fromPath: from, url: URL_MAC_DINH, batBuoc: true });
  const rawTexts = { 'registry.json': rawText };
  const docs = rutGon(raw);
  const syncedAt = new Date().toISOString().slice(0, 10);
  const out = {
    _comment: `Bản chụp sổ đăng ký văn bản của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs. lib/plhq-registry.js đọc tệp này. ${GHI_NGUON_CC_BY}.`,
    attribution: GHI_NGUON_CC_BY,
    source,
    repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
    license: raw.giay_phep || 'CC BY 4.0',
    schemaVersion: raw.luoc_do_phien_ban || null,
    lopDuLieu: raw.lop_du_lieu || 'LUAT',
    registryVersion: raw.phien_ban || null,
    syncedAt,
    total: docs.length,
    documents: docs,
  };
  console.log(`${docs.length} văn bản · phiên bản ${out.registryVersion} · lược đồ ${out.schemaVersion || '?'} · ${docs.filter((d) => d.xacMinh.hieuLucDaDoiChieu).length} đã đối chiếu hiệu lực`);

  const cu = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  const ss = soSanh(cu, out);
  const lon = ss.bot.length > 0 || ss.doiTinhTrang.length > NGUONG_DOI_TINH_TRANG;
  console.log(`Thay đổi: +${ss.them.length} −${ss.bot.length} văn bản · ${ss.doiTinhTrang.length} đổi tình trạng · ${ss.doiKhac} văn bản sửa`);

  let hsDoi = false;
  let coLoi = false;
  const hangDoiGhi = [];

  try {
    if (hsFrom || !from) {
      const { raw: hsRaw, rawText: hsText, notFound } = await taiHoacDocTep({ fromPath: hsFrom, url: URL_HS });
      if (notFound) console.log('Kho chưa có dist/hs-index.json — bỏ qua bảng mã HS.');
      else if (hsRaw) {
        rawTexts['hs-index.json'] = hsText;
        const docsHs = rutGonHsIndex(hsRaw);
        let anhXaAhtnCu = null;
        if (hsTheoMaFrom || !from) {
          const { raw: theoMaRaw, rawText: theoMaText, notFound: theoMaNotFound } = await taiHoacDocTep({
            fromPath: hsTheoMaFrom,
            url: URL_HS_THEO_MA,
          });
          if (theoMaNotFound) console.log('Kho chưa có dist/hs-index-theo-ma.json — bỏ qua ánh xạ AHTN cũ.');
          else if (theoMaRaw) {
            rawTexts['hs-index-theo-ma.json'] = theoMaText;
            anhXaAhtnCu = rutGonAnhXaAhtnCu(theoMaRaw);
          }
        }
        const cuHs = existsSync(OUT_HS) ? JSON.parse(readFileSync(OUT_HS, 'utf8')) : null;
        const anhXaDoi = JSON.stringify(cuHs?.anhXaAhtnCu || null) !== JSON.stringify(anhXaAhtnCu || null);
        hsDoi = JSON.stringify(cuHs?.documents || null) !== JSON.stringify(docsHs) || anhXaDoi;
        const soDong = docsHs.reduce((n, d) => n + d.rows.length, 0);
        const ghiChuAx = anhXaAhtnCu ? ` · ${anhXaAhtnCu.tongDuocAnhXa} ánh xạ AHTN cũ` : '';
        console.log(`Bảng mã HS: ${docsHs.length} văn bản · ${soDong} dòng${ghiChuAx}${hsDoi ? ' (có đổi)' : ''}`);
        if (!checkOnly && hsDoi) {
          hangDoiGhi.push({
            path: OUT_HS,
            payload: {
              _comment: `Bản chụp bảng mã HS ↔ văn bản của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs. lib/plhq-registry.js đọc tệp này. ${GHI_NGUON_CC_BY}.`,
              attribution: GHI_NGUON_CC_BY,
              source: hsFrom || URL_HS,
              repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
              schema: 'docs/luoc-do-danh-muc-hs.md',
              schemaVersion: hsRaw.luoc_do_phien_ban || null,
              lopDuLieu: hsRaw.lop_du_lieu || 'LUAT',
              registryVersion: hsRaw.phien_ban || null,
              syncedAt,
              documents: docsHs,
              ...(anhXaAhtnCu ? { anhXaAhtnCu } : {}),
            },
          });
        }
      }
    }
  } catch (e) {
    console.error(`Bảng mã HS: ${e.message}`);
    process.exitCode = 1;
    coLoi = true;
  }

  // Tuỳ chọn opt-in điều khoản nguồn A — mặc định TẮT để workflow plhq-sync hằng ngày không đổi.
  let dkDoi = false;
  if (withDieuKhoan || dkFrom) {
    try {
      const { raw: dkRaw, rawText: dkText, notFound } = await taiHoacDocTep({ fromPath: dkFrom, url: URL_DK });
      if (notFound) console.log('Kho chưa có dist/dieu-khoan.json — bỏ qua điều khoản.');
      else if (dkRaw) {
        rawTexts['dieu-khoan.json'] = dkText;
        const docsDk = rutGonDieuKhoan(dkRaw);
        const cuDk = existsSync(OUT_DK) ? JSON.parse(readFileSync(OUT_DK, 'utf8')) : null;
        dkDoi = JSON.stringify(cuDk?.documents || null) !== JSON.stringify(docsDk);
        const soDieu = docsDk.reduce((n, d) => n + d.dieuKhoan.length, 0);
        console.log(`Điều khoản nguồn A: ${docsDk.length} văn bản · ${soDieu} điều khoản${dkDoi ? ' (có đổi)' : ''}`);
        if (!checkOnly && dkDoi) {
          hangDoiGhi.push({
            path: OUT_DK,
            payload: {
              _comment: `Bản chụp điều khoản NGUYEN_VAN_NGUON_A của kho cộng đồng oz-wiki-plhq (KHÔNG trộn TOM_TAT_NHAP). KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-dieu-khoan. ${GHI_NGUON_CC_BY}.`,
              attribution: GHI_NGUON_CC_BY,
              source: dkFrom || URL_DK,
              repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
              license: dkRaw.giay_phep || 'CC BY 4.0',
              schemaVersion: dkRaw.luoc_do_phien_ban || '1.5.0',
              lopDuLieu: dkRaw.lop_du_lieu || 'LUAT',
              registryVersion: dkRaw.phien_ban || null,
              syncedAt,
              total: docsDk.length,
              documents: docsDk,
            },
          });
        }
      }
    } catch (e) {
      console.error(`Điều khoản nguồn A: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Tuỳ chọn opt-in thực thể pháp lý (thuc-the-plhq@1) và/hoặc đối chiếu 40 mã loại hình VNACCS (1357/QĐ-TCHQ).
  let thucTheDoi = false;
  let thucTheRawDaTai = null;
  const muonDongBoThucThe = withThucThe || Boolean(thucTheFrom);
  if (muonDongBoThucThe || kiemLoaiHinhFlag) {
    try {
      const { raw: ttRaw, rawText: ttText } = await taiHoacDocTep({
        fromPath: thucTheFrom,
        url: URL_THUC_THE,
        batBuoc: true,
      });
      rawTexts['thuc-the.json'] = ttText;
      thucTheRawDaTai = ttRaw;
      const ttRut = rutGonThucThe(ttRaw);
      if (muonDongBoThucThe) {
        const cuTt = existsSync(OUT_THUC_THE) ? JSON.parse(readFileSync(OUT_THUC_THE, 'utf8')) : null;
        thucTheDoi = JSON.stringify(cuTt?.entities || null) !== JSON.stringify(ttRut.entities);
        console.log(`Thực thể PLHQ (${ttRut.chuanThucThe}): ${ttRut.entities.length} thực thể · đủ 40 mã VNACCS (16 xuất + 24 nhập)${thucTheDoi ? ' (có đổi)' : ''}`);
        if (!checkOnly && thucTheDoi) {
          hangDoiGhi.push({
            path: OUT_THUC_THE,
            payload: {
              _comment: `Bản chụp thực thể pháp lý (thuc-the-plhq@1, đủ 40 mã loại hình VNACCS 1357/QĐ-TCHQ) của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-thuc-the. ${GHI_NGUON_CC_BY}.`,
              attribution: GHI_NGUON_CC_BY,
              source: thucTheFrom || URL_THUC_THE,
              repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
              license: ttRaw.giay_phep || 'CC BY 4.0',
              schemaVersion: ttRaw.luoc_do_phien_ban || '1.7.0',
              chuanThucThe: ttRut.chuanThucThe,
              lopDuLieu: ttRaw.lop_du_lieu || 'RUT_TU_LUAT',
              registryVersion: ttRaw.phien_ban || null,
              syncedAt,
              thongKe: ttRut.thongKe,
              total: ttRut.entities.length,
              entities: ttRut.entities,
            },
          });
        }
      }
      if (kiemLoaiHinhFlag && thucTheRawDaTai) {
        const ctPath = customsTypesFrom || CUSTOMS_TYPES_DEFAULT;
        const ctJson = JSON.parse(readFileSync(ctPath, 'utf8'));
        const kqLh = kiemLoaiHinhVnaccs(thucTheRawDaTai, ctJson, { nemLoi: true });
        console.log(`Đối chiếu VNACCS 1357/QĐ-TCHQ: khớp ${kqLh.daKhop}/${kqLh.tongVnaccs} mã (${kqLh.soXuatKhau} xuất + ${kqLh.soNhapKhau} nhập) · giữ ${kqLh.maTuongThichNguoc.length} mã tương thích ngược`);
      }
    } catch (e) {
      console.error(`Thực thể / VNACCS: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Tuỳ chọn opt-in thủ tục chuyên ngành (thu-tuc@1).
  let thuTucDoi = false;
  if (withThuTuc || thuTucFrom) {
    try {
      const { raw: thuRaw, rawText: thuText } = await taiHoacDocTep({
        fromPath: thuTucFrom,
        url: URL_THU_TUC,
        batBuoc: true,
      });
      rawTexts['thu-tuc.json'] = thuText;
      const dsThuTuc = rutGonThuTuc(thuRaw);
      const cuThu = existsSync(OUT_THU_TUC) ? JSON.parse(readFileSync(OUT_THU_TUC, 'utf8')) : null;
      thuTucDoi = JSON.stringify(cuThu?.procedures || null) !== JSON.stringify(dsThuTuc);
      console.log(`Thủ tục chuyên ngành (thu-tuc@1): ${dsThuTuc.length} thủ tục${thuTucDoi ? ' (có đổi)' : ''}`);
      if (!checkOnly && thuTucDoi) {
        hangDoiGhi.push({
          path: OUT_THU_TUC,
          payload: {
            _comment: `Bản chụp thủ tục chuyên ngành (thu-tuc@1) của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-thu-tuc. ${GHI_NGUON_CC_BY}.`,
            attribution: GHI_NGUON_CC_BY,
            source: thuTucFrom || URL_THU_TUC,
            repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
            license: thuRaw.giay_phep || 'CC BY 4.0',
            schemaVersion: thuRaw.luoc_do_phien_ban || '1.7.0',
            chuanThuTuc: thuRaw.chuan_thu_tuc,
            lopDuLieu: thuRaw.lop_du_lieu || 'LUAT',
            registryVersion: thuRaw.phien_ban || null,
            syncedAt,
            total: dsThuTuc.length,
            procedures: dsThuTuc,
          },
        });
      }
    } catch (e) {
      console.error(`Thủ tục chuyên ngành: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Tuỳ chọn opt-in phòng vệ thương mại (pvtm@1).
  let pvtmDoi = false;
  if (withPvtm || pvtmFrom) {
    try {
      const { raw: pvRaw, rawText: pvText } = await taiHoacDocTep({
        fromPath: pvtmFrom,
        url: URL_PVTM,
        batBuoc: true,
      });
      rawTexts['pvtm.json'] = pvText;
      const dsPvtm = rutGonPvtm(pvRaw);
      const cuPv = existsSync(OUT_PVTM) ? JSON.parse(readFileSync(OUT_PVTM, 'utf8')) : null;
      pvtmDoi = JSON.stringify(cuPv?.cases || null) !== JSON.stringify(dsPvtm);
      console.log(`Phòng vệ thương mại (pvtm@1): ${dsPvtm.length} vụ việc${pvtmDoi ? ' (có đổi)' : ''}`);
      if (!checkOnly && pvtmDoi) {
        hangDoiGhi.push({
          path: OUT_PVTM,
          payload: {
            _comment: `Bản chụp sổ phòng vệ thương mại (pvtm@1) của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-pvtm. ${GHI_NGUON_CC_BY}.`,
            attribution: GHI_NGUON_CC_BY,
            source: pvtmFrom || URL_PVTM,
            repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
            license: pvRaw.giay_phep || 'CC BY 4.0',
            schemaVersion: pvRaw.luoc_do_phien_ban || '1.7.0',
            chuanPvtm: pvRaw.chuan_pvtm,
            lopDuLieu: pvRaw.lop_du_lieu || 'LUAT',
            registryVersion: pvRaw.phien_ban || null,
            syncedAt,
            total: dsPvtm.length,
            cases: dsPvtm,
          },
        });
      }
    } catch (e) {
      console.error(`Phòng vệ thương mại: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Tuỳ chọn opt-in xuất xứ hàng hoá & bảng PSR FTA (fta-psr@2).
  let ftaDoi = false;
  if (withFta || ftaFrom) {
    try {
      const { raw: ftaRaw, rawText: ftaText } = await taiHoacDocTep({
        fromPath: ftaFrom,
        url: URL_FTA,
        batBuoc: true,
      });
      rawTexts['xuat-xu-fta.json'] = ftaText;
      const ftaRut = rutGonXuatXuFta(ftaRaw);
      const cuFta = existsSync(OUT_FTA) ? JSON.parse(readFileSync(OUT_FTA, 'utf8')) : null;
      ftaDoi = JSON.stringify(cuFta ? {
        vanBanKhungChung: cuFta.vanBanKhungChung,
        hiepDinh: cuFta.hiepDinh,
        quyTacThamDinhCo: cuFta.quyTacThamDinhCo,
        psrTheoMa: cuFta.psrTheoMa,
      } : null) !== JSON.stringify({
        vanBanKhungChung: ftaRut.vanBanKhungChung,
        hiepDinh: ftaRut.hiepDinh,
        quyTacThamDinhCo: ftaRut.quyTacThamDinhCo,
        psrTheoMa: ftaRut.psrTheoMa,
      });
      console.log(`Xuất xứ FTA (${ftaRut.chuanFta}): ${ftaRut.hiepDinh.length} hiệp định · ${ftaRut.quyTacThamDinhCo.length} quy tắc C/O · ${ftaRut.tongDongPsr} dòng PSR${ftaDoi ? ' (có đổi)' : ''}`);
      if (!checkOnly && ftaDoi) {
        hangDoiGhi.push({
          path: OUT_FTA,
          payload: {
            _comment: `Bản chụp xuất xứ hàng hoá & bảng PSR FTA (fta-psr@2) của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-fta. ${GHI_NGUON_CC_BY}.`,
            attribution: GHI_NGUON_CC_BY,
            source: ftaFrom || URL_FTA,
            repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
            license: ftaRaw.giay_phep || 'CC BY 4.0',
            schemaVersion: ftaRaw.luoc_do_phien_ban || '1.7.0',
            chuanFta: ftaRut.chuanFta,
            lopDuLieu: ftaRaw.lop_du_lieu || 'LUAT',
            registryVersion: ftaRaw.phien_ban || null,
            syncedAt,
            totalAgreements: ftaRut.hiepDinh.length,
            totalCoRules: ftaRut.quyTacThamDinhCo.length,
            totalPsrRows: ftaRut.tongDongPsr,
            vanBanKhungChung: ftaRut.vanBanKhungChung,
            hiepDinh: ftaRut.hiepDinh,
            quyTacThamDinhCo: ftaRut.quyTacThamDinhCo,
            psrTheoMa: ftaRut.psrTheoMa,
          },
        });
      }
    } catch (e) {
      console.error(`Xuất xứ FTA: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Tuỳ chọn opt-in đồ thị pháp luật hải quan lưỡng thời gian (do-thi-plhq@1).
  let doThiDoi = false;
  if (withDoThi || doThiFrom) {
    try {
      const { raw: dtRaw, rawText: dtText } = await taiHoacDocTep({
        fromPath: doThiFrom,
        url: URL_DO_THI,
        batBuoc: true,
      });
      rawTexts['do-thi-plhq.json'] = dtText;
      const dtRut = rutGonDoThiPlhq(dtRaw);
      const cuDt = existsSync(OUT_DO_THI) ? JSON.parse(readFileSync(OUT_DO_THI, 'utf8')) : null;
      doThiDoi = JSON.stringify(cuDt ? { dinh: cuDt.dinh, canh: cuDt.canh } : null) !== JSON.stringify({ dinh: dtRut.dinh, canh: dtRut.canh });
      console.log(`Đồ thị PLHQ (${dtRut.chuanDoThi}): ${dtRut.dinh.length} đỉnh · ${dtRut.canh.length} cạnh${doThiDoi ? ' (có đổi)' : ''}`);
      if (!checkOnly && doThiDoi) {
        hangDoiGhi.push({
          path: OUT_DO_THI,
          payload: {
            _comment: `Bản chụp đồ thị thuộc tính PLHQ (do-thi-plhq@1, phân tầng ADR-0002) của kho cộng đồng oz-wiki-plhq. KHÔNG sửa tay — chạy node scripts/sync-plhq.mjs --with-do-thi. ${GHI_NGUON_CC_BY}.`,
            attribution: GHI_NGUON_CC_BY,
            source: doThiFrom || URL_DO_THI,
            repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
            license: dtRaw.giay_phep || 'CC BY 4.0',
            schemaVersion: dtRaw.luoc_do_phien_ban || '1.7.0',
            chuanDoThi: dtRut.chuanDoThi,
            lopDuLieu: dtRaw.lop_du_lieu || 'RUT_TU_LUAT',
            lopDuLieuTheoBac: dtRut.lopDuLieuTheoBac,
            registryVersion: dtRaw.phien_ban || null,
            syncedAt,
            thongKe: dtRut.thongKe,
            totalVertices: dtRut.dinh.length,
            totalEdges: dtRut.canh.length,
            dinh: dtRut.dinh,
            canh: dtRut.canh,
          },
        });
      }
    } catch (e) {
      console.error(`Đồ thị PLHQ: ${e.message}`);
      process.exitCode = 1;
      coLoi = true;
    }
  }

  // Kiểm tra dist/manifest.json (SHA-256 + bytes + chuẩn lop-kho@1 trên đủ 13 tệp) TRƯỚC khi ghi bất kỳ tệp chụp nào.
  let manifestLoi = false;
  if (manifestFrom || !from) {
    try {
      const { raw: manifestRaw, notFound } = await taiHoacDocTep({ fromPath: manifestFrom, url: URL_MANIFEST });
      if (notFound) console.log('Kho chưa có dist/manifest.json — bỏ qua đối chiếu SHA-256.');
      else if (manifestRaw) {
        const kq = kiemTraManifest(manifestRaw, rawTexts);
        console.log(`Manifest ${kq.schemaVersion || '?'} (${kq.chuanLopDuLieu || '?'}, ${kq.tongTep} tệp): khớp SHA-256 + bytes cho ${kq.daKiem.join(', ')}`);
      }
    } catch (e) {
      console.error(`Manifest: ${e.message}`);
      process.exitCode = 1;
      manifestLoi = true;
    }
  }

  const coBatKyDoi = ss.coDoi || hsDoi || dkDoi || thucTheDoi || thuTucDoi || pvtmDoi || ftaDoi || doThiDoi;
  const choPhepBaoDoi = !manifestLoi && !coLoi;
  console.log(`CHANGED=${choPhepBaoDoi ? coBatKyDoi : false}`);
  console.log(`LARGE=${lon}`);

  if (summaryFile) {
    const dongTomTat = [
      `Đồng bộ sổ đăng ký văn bản từ [oz-wiki-plhq](${out.repo}) — phiên bản ${out.registryVersion}, ${docs.length} văn bản (${GHI_NGUON_CC_BY}).`,
      '',
      `- Văn bản mới: ${ss.them.join(', ') || 'không'}`,
      `- Văn bản bị bớt: ${ss.bot.join(', ') || 'không'}`,
      `- Đổi tình trạng (${ss.doiTinhTrang.length}): ${ss.doiTinhTrang.map((x) => `${x.soHieu} ${x.tu} → ${x.thanh}`).join('; ') || 'không'}`,
      `- Văn bản sửa trường khác: ${ss.doiKhac}`,
      `- Bảng mã HS ↔ văn bản: ${hsDoi ? 'có cập nhật' : 'không đổi'}`,
    ];
    if (withDieuKhoan || dkFrom) dongTomTat.push(`- Điều khoản nguồn A: ${dkDoi ? 'có cập nhật' : 'không đổi'}`);
    if (muonDongBoThucThe) dongTomTat.push(`- Thực thể PLHQ (thuc-the-plhq@1): ${thucTheDoi ? 'có cập nhật' : 'không đổi'}`);
    if (withThuTuc || thuTucFrom) dongTomTat.push(`- Thủ tục chuyên ngành (thu-tuc@1): ${thuTucDoi ? 'có cập nhật' : 'không đổi'}`);
    if (withPvtm || pvtmFrom) dongTomTat.push(`- Phòng vệ thương mại (pvtm@1): ${pvtmDoi ? 'có cập nhật' : 'không đổi'}`);
    if (withFta || ftaFrom) dongTomTat.push(`- Xuất xứ FTA (fta-psr@2): ${ftaDoi ? 'có cập nhật' : 'không đổi'}`);
    if (withDoThi || doThiFrom) dongTomTat.push(`- Đồ thị PLHQ (do-thi-plhq@1): ${doThiDoi ? 'có cập nhật' : 'không đổi'}`);
    dongTomTat.push(lon ? `\n**Thay đổi lớn** (bớt văn bản hoặc trên ${NGUONG_DOI_TINH_TRANG} văn bản đổi tình trạng) — cần người duyệt.` : '');
    writeFileSync(summaryFile, dongTomTat.join('\n') + '\n');
  }

  if (manifestLoi || coLoi) {
    console.error('Dừng ghi bản chụp do kiểm tra dữ liệu/manifest thất bại.');
    console.log('TOUCHED=false');
    return;
  }

  if (!checkOnly) {
    mkdirSync(outDir, { recursive: true });
    for (const muc of hangDoiGhi) {
      writeFileSync(muc.path, JSON.stringify(muc.payload, null, 1) + '\n');
      const nhan = muc.path.startsWith(`${ROOT}/`) ? muc.path.slice(ROOT.length + 1) : muc.path;
      console.log(`Đã ghi ${nhan}`);
    }
    if (ss.coDoi) {
      writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
      const nhan = OUT.startsWith(`${ROOT}/`) ? OUT.slice(ROOT.length + 1) : OUT;
      console.log(`Đã ghi ${nhan}`);
    } else if (hangDoiGhi.length === 0) {
      console.log('Không đổi so với bản chụp hiện có — không ghi.');
    }
  } else if (!coBatKyDoi) {
    console.log('Không đổi so với bản chụp hiện có — không ghi.');
  }

  // Lần đồng bộ này là một lần đối chiếu thật với nguồn (tải từ kho cộng đồng) → được phép ghi ngày kiểm.
  // Chỉ ghi khi đã cũ ≥ 6 ngày để không sinh commit mỗi ngày.
  let touched = false;
  if (touchFreshness && !checkOnly) {
    const fr = JSON.parse(readFileSync(FRESHNESS, 'utf8'));
    const src = fr.sources?.plhqRegistry;
    const homNay = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    if (src && (!src.lastCheckedAt || (Date.parse(homNay) - Date.parse(src.lastCheckedAt)) / 864e5 >= 6)) {
      src.lastCheckedAt = homNay;
      src.checkedBy = 'scripts/sync-plhq.mjs (workflow plhq-sync)';
      writeFileSync(FRESHNESS, JSON.stringify(fr, null, 2) + '\n');
      touched = true;
    }
  }
  console.log(`TOUCHED=${touched}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
