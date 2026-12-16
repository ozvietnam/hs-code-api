// scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs — Sinh bộ dữ liệu huấn luyện tất định cho câu mở Bước 0 hoiMoBuoc0 (#3099).
// Không gọi mạng, không dùng dữ liệu khách hàng thật, chỉ đọc tiền lệ nửa DUC, kiểm lọt 0 với 1.815 ca (kiem-lot-bo-thu-3099.mjs).

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { khongDau, xayChiMucBoThu3099, kiemBanGhiLotBoThu } from './kiem-lot-bo-thu-3099.mjs';
import {
  kiemTraDuongDanRaAnToan,
  docPhienBanDuLieu,
  chonPhanTheoBam,
  sha256Hex,
} from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { hieuHangBuoc0 } = require('../lib/tri-thuc/buoc-0-hieu-hang');
const { KHOA_HOI_MO_BUOC_0, NGUON_HOI_MO_BUOC_0, laMoDauKhongNghia } = require('../lib/tri-thuc/ghep-chuoi');
const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi');

const VAI_TRO_HOP_LE_MO = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE_MO = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'NHAP_THONG_SO_SO', 'TAI_MSDS_CATALOG']);

// Các lời mở đầu ngắn / thiếu ngữ cảnh thường gặp ở Bước 0 để kích hoạt hoiMoBuoc0 tự nhiên
const MO_DAU_THIEU_DU_KIEN = [
  'Hàng hóa nhập khẩu',
  'Mặt hàng mới',
  'Sản phẩm loại khác',
  'Hàng hóa chưa phân loại',
  'Mặt hàng trên chứng từ',
  'Sản phẩm chưa rõ thông số',
];

const KHUON_STUB_THIEU_THONG_TIN = [
  (k, n) => `Mục hàng mã SP-${k} số lượng ${n} đơn vị, chưa rõ đặc tính.`,
  (k, n) => `Ký hiệu tham chiếu M-${k} ghi nhận ${n} khoản, chưa có mô tả chi tiết.`,
  (k, n) => `Số hiệu chứng từ CT-${k} gồm ${n} mục kê khai, chờ bổ sung thông tin.`,
  (k, n) => `Lô đối chiếu ĐC-${k} có ${n} dòng dữ liệu, hiện chưa nêu chủng loại.`,
];

const MO_DAU_CHO_MAU_AM = [
  'Hàng hóa nhập khẩu',
  'Mặt hàng mới',
  'Sản phẩm chưa rõ thông số',
  'Mặt hàng trên chứng từ',
];

function mod(a, b) {
  if (!b || b <= 0) return 0;
  return a - Math.floor(a / b) * b;
}

function chiSoBam(khoa, tran) {
  if (!tran || tran <= 0) return 0;
  return mod(parseInt(sha256Hex(khoa).slice(0, 8), 16), tran);
}

function tapTuCoNghiaDonGian(chuoi) {
  const sach = String(chuoi == null ? '' : chuoi).normalize('NFC').toLowerCase().trim();
  const tokens = sach.match(/[\p{L}\p{N}]+/gu) || [];
  const ra = new Set();
  for (const t of tokens) {
    if (/^\p{L}{2,}$/u.test(t) || /[\u3400-\u9fff\uf900-\ufaff]/.test(t)) ra.add(t);
  }
  return ra;
}

function demTuMoi(dapAn, moDau) {
  const goc = tapTuCoNghiaDonGian(moDau);
  let dem = 0;
  for (const w of tapTuCoNghiaDonGian(dapAn)) {
    if (!goc.has(w)) dem += 1;
  }
  return dem;
}

function layCauHoiMoTuB0(moDau) {
  let b0 = null;
  try {
    b0 = hieuHangBuoc0({ moTaKhach: String(moDau || '') });
  } catch {
    return null;
  }
  const ds = Array.isArray(b0?.cauHoiMoCua4So) ? b0.cauHoiMoCua4So : [];
  const c0 = ds.find(
    (c) => c
      && String(c.noiDung || '').trim()
      && phanLoaiCau(c.noiDung) === 'DU_KIEN'
      && Array.isArray(c.canCuCau)
      && c.canCuCau.length > 0
      && VAI_TRO_HOP_LE_MO.has(c.vaiTroNguoiTraLoi)
      && HINH_THUC_HOP_LE_MO.has(c.hinhThucThuThap),
  );
  if (!c0) return null;
  return {
    khoa: KHOA_HOI_MO_BUOC_0,
    nguon: NGUON_HOI_MO_BUOC_0,
    loaiCau: 'DU_KIEN',
    cauMo: true,
    noiDung: String(c0.noiDung).trim(),
    vaiTroNguoiTraLoi: c0.vaiTroNguoiTraLoi,
    hinhThucThuThap: c0.hinhThucThuThap,
    canCuCau: c0.canCuCau.map((x) => (typeof x === 'string' ? x : { ...x })),
    luaChon: [],
  };
}

function catGonRanhGioi(text, maxLen) {
  const s = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cat = s.slice(0, maxLen);
  let diemCat = Math.max(cat.lastIndexOf('; '), cat.lastIndexOf('. '), cat.lastIndexOf(', '));
  if (diemCat < Math.floor(maxLen * 0.45)) diemCat = cat.lastIndexOf(' ');
  const ket = (diemCat >= 15 ? cat.slice(0, diemCat) : cat).replace(/[,;:\-\s]+$/, '').trim();
  return ket;
}

function chonTrichNguyenVan(hoSoThat, moDau) {
  const s = String(hoSoThat || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length < 15) return '';
  const cacMenhDe = s.split(/\s*[;.]\s*/).map((x) => x.replace(/^[-\s]+/, '').trim()).filter((x) => x.length >= 15);
  let ungVien = '';
  for (const md of cacMenhDe) {
    if (s.includes(md) && demTuMoi(md, moDau) >= 2 && !laMoDauKhongNghia(md)) {
      ungVien = md.length > 130 ? catGonRanhGioi(md, 130) : md;
      if (s.includes(ungVien) && ungVien.length >= 12) return ungVien;
    }
  }
  const cat = catGonRanhGioi(s.replace(/^[-\s]+/, ''), 120);
  if (cat.length >= 12 && s.includes(cat) && demTuMoi(cat, moDau) >= 1) return cat;
  return '';
}

function rutDapAnTuHoSo(hoSoThat, moDau) {
  const s = String(hoSoThat || '').normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^[-\s]+/, '').trim();
  if (s.length < 15) return '';
  const dapAn = catGonRanhGioi(s, 200);
  if (dapAn.length < 12 || dapAn === 'KHONG_RO' || laMoDauKhongNghia(dapAn)) return '';
  if (demTuMoi(dapAn, moDau) < 2) return '';
  return dapAn;
}

function hoSoTraLoiDuocCauHoi(noiDungCau, b0Sau) {
  const net = b0Sau?.bonNetHinhDung || {};
  const qLower = String(noiDungCau || '').toLowerCase();
  if (qLower.includes('bộ phận/bo mạch') || qLower.includes('bộ phận/linh kiện')) {
    return !b0Sau?.boPhanThieuMayChu && Boolean(net.congDung || net.cachLamViec);
  }
  if (qLower.includes('chất liệu cấu thành chính') || qLower.includes('làm từ chất liệu chính nào')) {
    return Boolean(net.chatLieu);
  }
  if (qLower.includes('dùng cho công dụng gì') || qLower.includes('mục đích sử dụng chính')) {
    return Boolean(net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham);
  }
  return Boolean(
    net.chatLieu || net.dangTonTaiKichThuoc || net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham || b0Sau?.choPhepTimUngVien,
  );
}

function thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHan = 0) {
  const theoMoTa = new Map();
  for (const [maKhoa, arr] of Object.entries(precedentsRaw || {})) {
    if (!Array.isArray(arr)) continue;
    const maDung = /^\d{8}$/.test(maKhoa) && !maKhoa.startsWith('98') ? maKhoa : null;
    for (const o of arr) {
      if (!o || lyDoBanGhiHong(o)) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (!so || nuaCuaSo(so) !== 'DUC') continue;
      const productName = String(o.productName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (productName.length < 20) continue;
      const canonicalKey = khongDau(productName);
      if (!canonicalKey) continue;
      const nguonId = `tb:${so}`;
      if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: productName }, chiMucBoThu)) continue;
      if (!theoMoTa.has(canonicalKey)) {
        theoMoTa.set(canonicalKey, {
          nguonId,
          productName,
          maDung,
          nhomDung: /^\d{4,8}$/.test(maKhoa) ? maKhoa.slice(0, 4) : null,
          canonicalKey,
        });
      }
    }
  }
  const ds = [...theoMoTa.values()].sort((a, b) => (
    a.nguonId.localeCompare(b.nguonId) || a.canonicalKey.localeCompare(b.canonicalKey)
  ));
  return gioiHan > 0 ? ds.slice(0, gioiHan) : ds;
}

function taoBanGhi({ id, nguon, nguonId, phienBanDuLieu, moTa, moDauKhach, maDung, nhomDung, cauHoi, dapAn, trich, laDapAnAm, phan }) {
  return {
    id,
    nguon,
    nguonId,
    phienBanDuLieu,
    loaiCau: NGUON_HOI_MO_BUOC_0,
    moTa,
    moDauKhach,
    maDung: maDung || null,
    nhomDung: nhomDung || null,
    khoa: cauHoi.khoa,
    cauMo: true,
    noiDung: cauHoi.noiDung,
    vaiTroNguoiTraLoi: cauHoi.vaiTroNguoiTraLoi,
    hinhThucThuThap: cauHoi.hinhThucThuThap,
    canCuCau: cauHoi.canCuCau,
    luaChon: [],
    dapAn,
    trich,
    laDapAnAm,
    phan,
  };
}

export function sinhDuLieuCauMoBuoc0(tuyChon = {}) {
  const kqRa = kiemTraDuongDanRaAnToan(tuyChon.ra || '');
  if (!kqRa.ok) throw new Error(kqRa.lyDo || 'Duong dan --ra khong hop le');
  const outDir = kqRa.absOut;

  const gioiHanTienLe = Number.isFinite(tuyChon.gioiHanTienLe) ? Math.max(0, Math.floor(tuyChon.gioiHanTienLe)) : 0;
  const soMauAm = Number.isFinite(tuyChon.soMauAm) ? Math.max(0, Math.floor(tuyChon.soMauAm)) : 450;

  const precedentsRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const phienBanDuLieu = docPhienBanDuLieu();
  const chiMucBoThu = xayChiMucBoThu3099();
  const dsTienLe = thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHanTienLe);

  const banGhi = [];
  const phanTheoMoTa = new Map();
  for (const uv of dsTienLe) phanTheoMoTa.set(uv.canonicalKey, chonPhanTheoBam(uv.canonicalKey));
  const tapSplitKeyDung = new Set(phanTheoMoTa.keys());
  const tapNoiDungCau = new Set();

  for (const uv of dsTienLe) {
    const phan = phanTheoMoTa.get(uv.canonicalKey);
    const hashBase = sha256Hex(`${uv.nguonId}|${uv.canonicalKey}`).slice(0, 16);

    // 1. Trường hợp tách đôi tự nhiên (truoc - sau hoặc truoc: sau) giống thu-sach-hai-phan
    const mSplit = /\s[-–—]\s|:\s+/.exec(uv.productName);
    if (mSplit) {
      const truoc = uv.productName.slice(0, mSplit.index).trim();
      const sau = uv.productName.slice(mSplit.index + mSplit[0].length).trim();
      const sauKey = khongDau(sau);
      if (truoc.length >= 3 && sau.length >= 18 && sauKey && (!phanTheoMoTa.has(sauKey) || phanTheoMoTa.get(sauKey) === phan)) {
        const cauTach = layCauHoiMoTuB0(truoc);
        if (cauTach) {
          const b0Sau = hieuHangBuoc0({ moTaKhach: sau });
          if (hoSoTraLoiDuocCauHoi(cauTach.noiDung, b0Sau)) {
            const trich = chonTrichNguyenVan(sau, truoc);
            const dapAn = rutDapAnTuHoSo(sau, truoc);
            if (trich && dapAn && !kiemBanGhiLotBoThu({ id: `${uv.nguonId}:m0`, nguonId: uv.nguonId, moTa: sau }, chiMucBoThu)) {
              phanTheoMoTa.set(sauKey, phan);
              tapSplitKeyDung.add(sauKey);
              tapNoiDungCau.add(cauTach.noiDung);
              banGhi.push(taoBanGhi({
                id: `tien_le_tach:${hashBase}:m0`,
                nguon: 'tien_le_tach',
                nguonId: uv.nguonId,
                phienBanDuLieu,
                moTa: sau,
                moDauKhach: truoc,
                maDung: uv.maDung,
                nhomDung: uv.nhomDung,
                cauHoi: cauTach,
                dapAn,
                trich,
                laDapAnAm: false,
                phan,
              }));
            }
          }
        }
      }
    }

    // 2. Trường hợp lời mở đầu ngắn/mơ hồ (phương án B & câu mở đầy đủ hồ sơ tiền lệ nửa DUC)
    const moDauMo = MO_DAU_THIEU_DU_KIEN[chiSoBam(`${uv.canonicalKey}:mo`, MO_DAU_THIEU_DU_KIEN.length)];
    const cauDayDu = layCauHoiMoTuB0(moDauMo);
    const b0Full = hieuHangBuoc0({ moTaKhach: uv.productName });
    if (cauDayDu && hoSoTraLoiDuocCauHoi(cauDayDu.noiDung, b0Full)) {
      const trich = chonTrichNguyenVan(uv.productName, moDauMo);
      const dapAn = rutDapAnTuHoSo(uv.productName, moDauMo);
      if (trich && dapAn) {
        tapNoiDungCau.add(cauDayDu.noiDung);
        banGhi.push(taoBanGhi({
          id: `tien_le_day_du:${hashBase}:m1`,
          nguon: 'tien_le_day_du',
          nguonId: uv.nguonId,
          phienBanDuLieu,
          moTa: uv.productName,
          moDauKhach: moDauMo,
          maDung: uv.maDung,
          nhomDung: uv.nhomDung,
          cauHoi: cauDayDu,
          dapAn,
          trich,
          laDapAnAm: false,
          phan,
        }));
      }
    }
  }

  // 3. Mẫu âm KHONG_RO (chỉ khi hoSoThat thực sự không có thông tin mặt hàng, chất liệu, công dụng)
  let demAm = 0;
  let thuIndex = 0;
  while (demAm < soMauAm && thuIndex < soMauAm * 6) {
    thuIndex += 1;
    const maSo = String(1000 + thuIndex).padStart(4, '0');
    const soLuong = String(2 + mod(thuIndex * 7, 48));
    const khuonFn = KHUON_STUB_THIEU_THONG_TIN[mod(thuIndex, KHUON_STUB_THIEU_THONG_TIN.length)];
    const hoSoAm = khuonFn(maSo, soLuong);
    const keyAm = khongDau(hoSoAm);
    if (!keyAm || tapSplitKeyDung.has(keyAm)) continue;
    if (kiemBanGhiLotBoThu({ id: `stub:${maSo}`, nguonId: `stub:${maSo}`, moTa: hoSoAm }, chiMucBoThu)) continue;

    const b0Am = hieuHangBuoc0({ moTaKhach: hoSoAm });
    const netAm = b0Am?.bonNetHinhDung || {};
    if (b0Am?.veDuocSanPham || netAm.chatLieu || netAm.dangTonTaiKichThuoc || netAm.congDung || netAm.cachLamViec) {
      continue;
    }

    const moDauAm = MO_DAU_CHO_MAU_AM[mod(thuIndex, MO_DAU_CHO_MAU_AM.length)];
    const cauAm = layCauHoiMoTuB0(moDauAm);
    if (!cauAm) continue;

    tapSplitKeyDung.add(keyAm);
    tapNoiDungCau.add(cauAm.noiDung);
    const phan = chonPhanTheoBam(keyAm);
    const hashAm = sha256Hex(`stub:${maSo}:${keyAm}`).slice(0, 16);
    banGhi.push(taoBanGhi({
      id: `mau_am_thieu_thong_tin:${hashAm}:am`,
      nguon: 'mau_am_thieu_thong_tin',
      nguonId: `stub:${maSo}`,
      phienBanDuLieu,
      moTa: hoSoAm,
      moDauKhach: moDauAm,
      maDung: null,
      nhomDung: null,
      cauHoi: cauAm,
      dapAn: 'KHONG_RO',
      trich: '',
      laDapAnAm: true,
      phan,
    }));
    demAm += 1;
  }

  banGhi.sort((a, b) => a.id.localeCompare(b.id));

  const theoPhan = { train: [], val: [], holdout: [] };
  const theoNguon = { tien_le_tach: 0, tien_le_day_du: 0, mau_am_thieu_thong_tin: 0 };
  const theoDapAn = { CO_MO_TA: 0, KHONG_RO: 0 };

  for (const r of banGhi) {
    theoPhan[r.phan].push(r);
    theoNguon[r.nguon] = (theoNguon[r.nguon] || 0) + 1;
    if (r.laDapAnAm) theoDapAn.KHONG_RO += 1;
    else theoDapAn.CO_MO_TA += 1;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const ghiJsonl = (tenTep, ds) => {
    const duongDan = path.join(outDir, tenTep);
    const noiDung = ds.map((x) => JSON.stringify(x)).join('\n') + (ds.length ? '\n' : '');
    fs.writeFileSync(duongDan, noiDung, 'utf8');
    return sha256Hex(noiDung);
  };

  const shaAll = ghiJsonl('all.jsonl', banGhi);
  const shaTrain = ghiJsonl('train.jsonl', theoPhan.train);
  const shaVal = ghiJsonl('val.jsonl', theoPhan.val);
  const shaHoldout = ghiJsonl('holdout.jsonl', theoPhan.holdout);

  const manifest = {
    phienBanKichBan: 'sinh-du-lieu-day-cau-mo-buoc-0@1',
    phienBanDuLieu,
    cauHinh: {
      gioiHanTienLe,
      soMauAm,
    },
    ungVienTienLeDuc: dsTienLe.length,
    tongViDu: banGhi.length,
    soMauCauHoiMoKhacNhau: tapNoiDungCau.size,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNguon,
    theoDapAn,
    sha256: {
      all: shaAll,
      train: shaTrain,
      val: shaVal,
      holdout: shaHoldout,
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { outDir, manifest };
}

function docThamSoCli(argv) {
  const kq = {
    ra: '',
    gioiHanTienLe: 0,
    soMauAm: 450,
    json: false,
  };
  for (const a of argv) {
    if (a.startsWith('--ra=')) kq.ra = a.slice('--ra='.length);
    else if (a.startsWith('--gioi-han-tien-le=')) kq.gioiHanTienLe = Number(a.slice('--gioi-han-tien-le='.length));
    else if (a.startsWith('--so-mau-am=')) kq.soMauAm = Number(a.slice('--so-mau-am='.length));
    else if (a === '--json') kq.json = true;
  }
  return kq;
}

function main() {
  const t0 = Date.now();
  const thamSo = docThamSoCli(process.argv.slice(2));
  try {
    const kq = sinhDuLieuCauMoBuoc0(thamSo);
    const out = {
      outDir: kq.outDir,
      elapsedMs: Date.now() - t0,
      manifest: kq.manifest,
    };
    if (thamSo.json) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        `sinh-du-lieu-day-cau-mo-buoc-0: out=${kq.outDir} tongViDu=${kq.manifest.tongViDu} `
        + `coMoTa=${kq.manifest.theoDapAn.CO_MO_TA} khongRo=${kq.manifest.theoDapAn.KHONG_RO} `
        + `train=${kq.manifest.theoPhan.train} val=${kq.manifest.theoPhan.val} `
        + `holdout=${kq.manifest.theoPhan.holdout} (${out.elapsedMs}ms)`,
      );
    }
  } catch (err) {
    console.error(`LOI: ${err && err.message ? err.message : String(err)}`);
    process.exit(2);
  }
}

const laDiemVaoChinh = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (laDiemVaoChinh) {
  main();
}
