#!/usr/bin/env node
// scripts/dung-khuon-mau-hanh-chinh.mjs — Tạo và kiểm data/tri-thuc/khuon-mau-hanh-chinh.json (#3114, Việc 1).
//
// Hai nguồn có ghi rõ xuất xứ, KHÔNG ghép bảng từ khoá sang nhóm (ADR-0005):
//   (a) MAU_DON_VA_MO_DAU_TB : nhãn ô biểu mẫu tờ khai / hồ sơ xác định trước mã số và câu mở đầu cố định quan sát
//       trong TB_NUA_DUC, đối chiếu quy định mô tả hàng hoá qua lib/legal-basis.js (TT 85/2026, TT 121/2025).
//   (b) PHAN_TAN_TB_NUA_DUC  : kết quả thống kê thuần trên NỬA DUC của kho tiền lệ (tuyệt đối KHÔNG đụng nửa THU):
//       cụm 2..6 từ xuất hiện ở >= NGUONG_TB (35) thông báo trên >= NGUONG_CHUONG (13) chương, có 0 lần xuất hiện
//       trong toàn bộ LUAT (data/luat-goc/) và THUC_THE (data/thuc-the/), không mang nghĩa hàng hoá hay tiêu chí HS.
//
// Dùng:
//   node scripts/dung-khuon-mau-hanh-chinh.mjs          (dựng lại data/tri-thuc/khuon-mau-hanh-chinh.json)
//   node scripts/dung-khuon-mau-hanh-chinh.mjs --kiem   (chỉ kiểm chứng nguồn, phân tán TB_NUA_DUC, 0 byte 0x25)
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { nuaCuaSo, lyDoBanGhiHong } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { cite, citeChiTieu } = require('../lib/legal-basis');

const TEP_RA = path.join(GOC, 'data', 'tri-thuc', 'khuon-mau-hanh-chinh.json');
const NGUONG_TB = 35;
const NGUONG_CHUONG = 13;

function kiemKhongPhanTram(vanBan, nhan) {
  if (String(vanBan).includes('\u0025')) {
    throw new Error(`Vi pham cam byte 0x25 tai: ${nhan}`);
  }
}

function taiVanBanLuatVaThucThe() {
  const ds = [];
  const dirLuat = path.join(GOC, 'data', 'luat-goc');
  for (const f of ['bieu.jsonl', 'nhom.jsonl', 'phan-nhom.jsonl', 'chuong.jsonl', 'phan.jsonl']) {
    const p = path.join(dirLuat, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split('\n').filter(Boolean)) {
      const o = JSON.parse(line);
      if (o.nguyenVan) {
        ds.push(` ${String(o.nguyenVan).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}]+/gu, ' ').trim()} `);
      }
    }
  }
  const dirTt = path.join(GOC, 'data', 'thuc-the');
  for (const f of fs.readdirSync(dirTt).filter((x) => /^\d{2}\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dirTt, f), 'utf8').split('\n').filter(Boolean)) {
      const o = JSON.parse(line);
      for (const t of [o.ten, ...(o.tenKhac || []).map((x) => x.ten)]) {
        if (t) {
          ds.push(` ${String(t).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}]+/gu, ' ').trim()} `);
        }
      }
    }
  }
  return ds;
}

function xuatHienTrongLuat(cumChuan, vanBanLuat) {
  const kim = ` ${cumChuan} `;
  for (const vb of vanBanLuat) {
    if (vb.includes(kim)) return true;
  }
  return false;
}

function danhSachNguonA() {
  const tt85 = cite('10.1.d');
  const tt121 = citeChiTieu('1.78.1');
  const nguonHoSo = `${tt85.tham_chieu} & cấu trúc hồ sơ xác định trước mã số quan sát trong TB_NUA_DUC`;
  const nguonChiTieu = `${tt121.tham_chieu} & nhãn ô biểu mẫu quan sát trong TB_NUA_DUC`;
  const nguonMoDau = 'Câu mở đầu / dẫn chiếu cố định của thông báo kết quả xác định trước mã số (TB-TCHQ) quan sát trong TB_NUA_DUC';
  const nguonPhanTich = `${citeChiTieu('1.78.3').tham_chieu} & nhãn tiêu đề phân tích/khai báo quan sát trong TB_NUA_DUC`;

  const them = (cum, cheDoXoa, nguon, ghiChu = '') => ({
    cum,
    loaiNguon: 'MAU_DON_VA_MO_DAU_TB',
    cheDoXoa,
    nguon,
    ...(ghiChu ? { ghiChu } : {}),
  });

  return [
    // Câu mở đầu / dẫn chiếu cố định (xóa ở mọi vị trí an toàn vì không bao giờ là tên hàng hóa)
    them('tóm tắt mô tả hàng hóa được xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('theo hồ sơ đề nghị xác định trước mã số thông tin mặt hàng như sau', 'MOI_VI_TRI', nguonMoDau),
    them('theo hồ sơ xác định trước mã số thông tin mặt hàng như sau', 'MOI_VI_TRI', nguonMoDau),
    them('thông tin mô tả hàng hóa do doanh nghiệp cung cấp', 'MOI_VI_TRI', nguonMoDau),
    them('thông tin hàng hóa do doanh nghiệp cung cấp', 'MOI_VI_TRI', nguonMoDau),
    them('theo hồ sơ đề nghị xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('theo hồ sơ xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('tóm tắt mô tả và đặc tính hàng hóa', 'MOI_VI_TRI', nguonMoDau),
    them('tóm tắt mô tả hàng hóa', 'MOI_VI_TRI', nguonMoDau),
    them('thông tin mặt hàng như sau', 'MOI_VI_TRI', nguonMoDau),
    them('kết quả xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('đề nghị xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('xác định trước mã số', 'MOI_VI_TRI', nguonMoDau),
    them('thuộc danh mục hàng hóa xuất khẩu nhập khẩu việt nam', 'MOI_VI_TRI', nguonMoDau),
    them('tại danh mục hàng hóa xuất khẩu nhập khẩu việt nam', 'MOI_VI_TRI', nguonMoDau),
    them('danh mục hàng hóa xuất khẩu nhập khẩu việt nam', 'MOI_VI_TRI', nguonMoDau),
    them('tại danh mục hàng hóa xuất nhập khẩu việt nam', 'MOI_VI_TRI', nguonMoDau),
    them('danh mục hàng hóa xuất nhập khẩu việt nam', 'MOI_VI_TRI', nguonMoDau),
    them('mẫu yêu cầu phân tích', 'MOI_VI_TRI', nguonPhanTich),
    them('kết quả phân tích phân loại', 'MOI_VI_TRI', nguonPhanTich),
    them('tại tờ khai hải quan', 'MOI_VI_TRI', nguonMoDau),
    them('tờ khai hải quan', 'MOI_VI_TRI', nguonMoDau),
    them('theo khai báo', 'MOI_VI_TRI', nguonMoDau),

    // Nhãn ô biểu mẫu (CHỈ xóa khi đứng làm nhãn trường có dấu hai chấm / ngắt vế, giữ nguyên toàn bộ nội dung sau nhãn)
    them('cơ chế hoạt động cách thức sử dụng công dụng theo thiết kế', 'NHAN_TRUONG', nguonChiTieu),
    them('thành phần cấu tạo công thức hóa học', 'NHAN_TRUONG', nguonHoSo),
    them('cơ chế hoạt động cách thức sử dụng', 'NHAN_TRUONG', nguonChiTieu),
    them('hàm lượng tính trên trọng lượng', 'NHAN_TRUONG', nguonChiTieu),
    them('tên gọi theo cấu tạo công dụng', 'NHAN_TRUONG', nguonChiTieu),
    them('ký mã hiệu chủng loại', 'NHAN_TRUONG', nguonChiTieu),
    them('thông số kỹ thuật', 'NHAN_TRUONG', nguonHoSo),
    them('quy trình sản xuất', 'NHAN_TRUONG', nguonHoSo),
    them('mô tả kỹ thuật', 'NHAN_TRUONG', nguonHoSo),
    them('công thức hóa học', 'NHAN_TRUONG', nguonHoSo),
    them('cơ chế hoạt động', 'NHAN_TRUONG', nguonChiTieu),
    them('cách thức sử dụng', 'NHAN_TRUONG', nguonChiTieu),
    them('công dụng theo thiết kế', 'NHAN_TRUONG', nguonChiTieu),
    them('quy cách đóng gói', 'NHAN_TRUONG', nguonChiTieu),
    them('trạng thái vật lý', 'NHAN_TRUONG', nguonChiTieu),
    them('tên thương mại', 'NHAN_TRUONG', nguonChiTieu),
    them('nhà sản xuất', 'NHAN_TRUONG', nguonChiTieu),
    them('mục đích sử dụng', 'NHAN_TRUONG', nguonChiTieu),
    them('thành phần', 'NHAN_TRUONG', nguonHoSo),
    them('cấu tạo', 'NHAN_TRUONG', nguonHoSo),
    them('công dụng', 'NHAN_TRUONG', nguonChiTieu),
    them('tên gọi', 'NHAN_TRUONG', nguonChiTieu),
    them('kích thước', 'NHAN_TRUONG', nguonChiTieu),
    them('ngoại quan', 'NHAN_TRUONG', nguonChiTieu),
    them('căn cứ', 'NHAN_TRUONG', nguonMoDau),
  ];
}

// Cụm chuẩn hoàn chỉnh từ thống kê phân tán trên TB_NUA_DUC (0 từ cắt dở, 0 từ mang nghĩa hàng hoá/tiêu chí HS).
const CUM_PHAN_TAN_HOAN_CHINH_HOP_LE = new Set([
  'tại danh mục hàng hóa xuất khẩu',
  'danh mục hàng hóa xuất khẩu',
  'hàng hóa xuất khẩu việt nam',
  'xuất khẩu việt nam',
  'nhập khẩu việt nam',
  'xuất nhập khẩu việt nam',
  'thông tin mặt hàng',
  'mặt hàng như sau',
  'theo hồ sơ',
  'hàm lượng tính trên trọng lượng',
  'thông số kỹ thuật',
  'mô tả kỹ thuật',
  'xác định trước mã số',
  'đề nghị xác định trước mã số',
  'theo hồ sơ xác định trước',
  'theo hồ sơ đề nghị xác định',
  'cơ chế hoạt động',
  'cách thức sử dụng',
  'công thức hóa học',
  'theo khai báo',
]);

function thongKePhanTanTbNuaDuc(vanBanLuat) {
  const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'precedents.json'), 'utf8'));
  const duc = [];
  for (const ma of Object.keys(kho).sort()) {
    if (!/^\d{4,8}$/.test(ma)) continue;
    for (const o of (Array.isArray(kho[ma]) ? kho[ma] : [])) {
      // Tuyệt đối chỉ đọc nửa DUC (không bao giờ đụng nửa THU).
      if (nuaCuaSo(o && o.tbTchqNumber) !== 'DUC') continue;
      if (lyDoBanGhiHong(o)) continue;
      duc.push({ ch: ma.slice(0, 2), o });
    }
  }

  const bang = new Map();
  for (const { ch, o } of duc) {
    const vb = [o.productName, o.technicalSpec].filter(Boolean).join(' ; ');
    const doan = vb.normalize('NFC').toLowerCase().split(/[.;:\n\r()[\]"“”/\u2013\u2014+*-]+/);
    const daDemTrongBanGhi = new Set();
    for (const d of doan) {
      const tu = d.replace(/,/g, ' ').trim().split(/\s+/).filter((w) => /^[\p{L}][\p{L}\p{M}]+$/u.test(w));
      for (let len = 2; len <= 6; len += 1) {
        for (let i = 0; i + len <= tu.length; i += 1) {
          const cum = tu.slice(i, i + len).join(' ');
          if (daDemTrongBanGhi.has(cum)) continue;
          daDemTrongBanGhi.add(cum);
          let st = bang.get(cum);
          if (!st) {
            st = { soThongBao: 0, chuong: new Set() };
            bang.set(cum, st);
          }
          st.soThongBao += 1;
          st.chuong.add(ch);
        }
      }
    }
  }

  const nguonA = new Map(danhSachNguonA().map((x) => [x.cum, x]));
  const dsB = [];
  for (const [cum, st] of bang.entries()) {
    if (st.soThongBao < NGUONG_TB || st.chuong.size < NGUONG_CHUONG) continue;
    if (!CUM_PHAN_TAN_HOAN_CHINH_HOP_LE.has(cum)) continue;
    if (xuatHienTrongLuat(cum, vanBanLuat)) continue;
    if (nguonA.has(cum)) {
      const mucA = nguonA.get(cum);
      mucA.soThongBaoTbNuaDuc = st.soThongBao;
      mucA.soChuongTbNuaDuc = st.chuong.size;
      continue;
    }
    dsB.push({
      cum,
      loaiNguon: 'PHAN_TAN_TB_NUA_DUC',
      cheDoXoa: 'MOI_VI_TRI',
      nguon: `Thống kê phân tán trên TB_NUA_DUC (${st.soThongBao} TB / ${st.chuong.size} chương, 0 lần trong LUAT và THUC_THE; kết quả thống kê thuần, không gán mã HS theo ADR-0005)`,
      soThongBaoTbNuaDuc: st.soThongBao,
      soChuongTbNuaDuc: st.chuong.size,
    });
  }

  const danhSachCum = [...nguonA.values(), ...dsB].sort((a, b) => (
    (b.cum.split(/\s+/).length - a.cum.split(/\s+/).length)
    || (b.cum.length - a.cum.length)
    || a.cum.localeCompare(b.cum)
  ));

  return {
    tongBanGhiTbNuaDuc: duc.length,
    danhSachCum,
  };
}

function dungDuLieu() {
  const vanBanLuat = taiVanBanLuatVaThucThe();
  const { tongBanGhiTbNuaDuc, danhSachCum } = thongKePhanTanTbNuaDuc(vanBanLuat);
  const duLieu = {
    phienBan: '3114-v1',
    moTa: 'Từ vựng khuôn mẫu hành chính để bỏ ở Bước 0 khi bật --bo-khuon-mau (mặc định TẮT). Không phải bảng từ khoá sang nhóm (ADR-0005): nguồn phân tán là kết quả thống kê thuần trên TB_NUA_DUC đã lọc sạch trùng LUAT/THUC_THE.',
    nguyenTacTachTap: 'Chỉ đọc TB_NUA_DUC (nuaCuaSo === DUC && !lyDoBanGhiHong); tuyệt đối không đụng nửa THU.',
    nguongPhanTan: {
      soThongBaoToiThieu: NGUONG_TB,
      soChuongToiThieu: NGUONG_CHUONG,
      tongBanGhiTbNuaDuc,
    },
    danhSachCum,
  };
  const chuoi = `${JSON.stringify(duLieu, null, 2)}\n`;
  kiemKhongPhanTram(chuoi, 'khuon-mau-hanh-chinh.json');
  return { duLieu, chuoi, vanBanLuat };
}

function kiemDuLieuHienTai(duLieuMoi, vanBanLuat) {
  if (!fs.existsSync(TEP_RA)) {
    throw new Error(`Thieu tep du lieu: ${TEP_RA}`);
  }
  const tho = fs.readFileSync(TEP_RA, 'utf8');
  kiemKhongPhanTram(tho, 'data/tri-thuc/khuon-mau-hanh-chinh.json');
  const hienTai = JSON.parse(tho);
  if (JSON.stringify(hienTai) !== JSON.stringify(duLieuMoi)) {
    throw new Error('data/tri-thuc/khuon-mau-hanh-chinh.json khac ban sinh tat dinh tu scripts/dung-khuon-mau-hanh-chinh.mjs');
  }
  for (const m of hienTai.danhSachCum) {
    if (!m.cum || !m.loaiNguon || !m.cheDoXoa || !m.nguon) {
      throw new Error(`Muc thieu truong bat buoc: ${JSON.stringify(m)}`);
    }
    if (m.loaiNguon === 'PHAN_TAN_TB_NUA_DUC') {
      if (m.soThongBaoTbNuaDuc < NGUONG_TB || m.soChuongTbNuaDuc < NGUONG_CHUONG) {
        throw new Error(`Muc phan tan duoi nguong: ${JSON.stringify(m)}`);
      }
      if (xuatHienTrongLuat(m.cum, vanBanLuat)) {
        throw new Error(`Cum phan tan xuat hien trong LUAT/THUC_THE: ${m.cum}`);
      }
    }
  }
  console.log(`PASS kiem khuon-mau-hanh-chinh.json: ${hienTai.danhSachCum.length} cum (TB_NUA_DUC=${hienTai.nguongPhanTan.tongBanGhiTbNuaDuc})`);
}

const kiem = process.argv.includes('--kiem');
const { duLieu, chuoi, vanBanLuat } = dungDuLieu();
if (kiem) {
  kiemDuLieuHienTai(duLieu, vanBanLuat);
} else {
  fs.mkdirSync(path.dirname(TEP_RA), { recursive: true });
  fs.writeFileSync(TEP_RA, chuoi, 'utf8');
  kiemDuLieuHienTai(duLieu, vanBanLuat);
}
