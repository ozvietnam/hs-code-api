'use strict';
/**
 * lib/cloudflare/kho-tep-cf.js — Chính sách nạp trước dữ liệu não cho Cửa Cloudflare và bộ đếm của nó (#3122, ADR-0022).
 *
 * Trên Cửa, não đọc dữ liệu đồng bộ (qua lib/kho-tep.js) nhưng dữ liệu nằm ở D1 của các Đạo, đọc bất đồng bộ. Cách làm: ngay khi
 * phễu 5 Đạo trả nhóm ứng viên (một điểm chờ sẵn có trong lượt), nạp trước mọi tệp "theo khoá" thuộc CHƯƠNG của các ứng viên; tệp
 * "toàn cục" (đọc để quét cả kho, dựng chỉ mục một lần) đi thành bảng dựng sẵn, nạp một lần mỗi isolate.
 *
 * Module này chỉ là chính sách và phép đếm (chạy ở nhà, trong thước đo); không có logic phân loại. Tất định, 0 LLM, 0 mạng,
 * không ghi đĩa.
 */
const fs = require('node:fs');
const path = require('node:path');

// Tệp theo khoá → chương (2 số đầu của khoá). Chỉ đúng các tệp não đọc trong lượt; thư mục chương còn tệp khác (vd
// doc-mot-lan/<cc>/<n4>.json) không thuộc đơn vị nạp. Thứ tự không quan trọng: các mẫu rời nhau.
const MAU_TEP_THEO_CHUONG = Object.freeze([
  /^ho-so-ma\/doc-mot-lan\/(\d{2})\/(?:chuong\.json|dieu-kien\.jsonl|diem-mo-ho\.jsonl)$/,
  /^ho-so-ma\/lop-di-bang\/(\d{2})\/cau-khach\.jsonl$/,
  /^so-tay\/(\d{2})\d{2}\.json$/,
  /^do-thi\/ban-do-4so\/(\d{2})\d{2}\.json$/,
  /^ho-so\/ranh-gioi\/(\d{2})\d{4}\.json$/,
]);

/**
 * Đơn vị nạp trước của một khoá tệp: 'chuong:<cc>'; null khi bên đọc đánh dấu toàn cục (bảng dựng sẵn); 'tep:<rel>' khi tệp đọc
 * theo khoá mà chính sách chưa phủ (không bao giờ được nạp trước, nên hiện ra thành lần thiếu thay vì lẫn vào bảng toàn cục).
 */
function donViCuaTep(rel, { toanCuc = false } = {}) {
  if (toanCuc) return null;
  const s = String(rel || '');
  for (const re of MAU_TEP_THEO_CHUONG) {
    const m = re.exec(s);
    if (m) return `chuong:${m[1]}`;
  }
  return `tep:${s}`;
}

/** Đơn vị cần nạp trước khi phễu trả danh sách nhóm 4 số. */
function donViTuUngVien(dsMa4) {
  const ra = new Set();
  for (const m of Array.isArray(dsMa4) ? dsMa4 : []) {
    const s = String(m || '');
    if (/^\d{4}$/.test(s)) ra.add(`chuong:${s.slice(0, 2)}`);
  }
  return [...ra];
}

/** Các tệp (khoá logic) thuộc một đơn vị chương, liệt kê từ thư mục data/ (để đo byte và để đóng gói). */
function tepCuaDonVi(thuMucData, donVi) {
  const m = /^chuong:(\d{2})$/.exec(String(donVi || ''));
  if (!m) return [];
  const cc = m[1];
  const ra = [];
  const lietKe = (relDir, loc) => {
    let ds = [];
    try { ds = fs.readdirSync(path.join(thuMucData, relDir)); } catch { ds = []; }
    for (const f of ds.sort()) if (loc(f)) ra.push(`${relDir}/${f}`);
  };
  lietKe(`ho-so-ma/doc-mot-lan/${cc}`, () => true);
  lietKe(`ho-so-ma/lop-di-bang/${cc}`, () => true);
  lietKe('so-tay', (f) => new RegExp(`^${cc}\\d{2}\\.json$`).test(f));
  lietKe('do-thi/ban-do-4so', (f) => new RegExp(`^${cc}\\d{2}\\.json$`).test(f));
  lietKe('ho-so/ranh-gioi', (f) => new RegExp(`^${cc}\\d{4}\\.json$`).test(f));
  return ra.filter((rel) => donViCuaTep(rel) === donVi);
}

const trungVi = (ds) => {
  if (!ds.length) return 0;
  const x = [...ds].sort((a, b) => a - b);
  const g = Math.floor(x.length / 2);
  return (x.length & 1) ? x[g] : (x[g - 1] + x[g]) / 2;
};
const mb = (b) => Math.round((b / 1e6) * 10) / 10;

/**
 * Bộ đếm độ phủ nạp trước cho thước đo. Mô hình: một isolate ấm chạy lần lượt mọi ca (đơn vị đã nạp giữ lại giữa các lượt và các
 * ca, như bộ nhớ đệm module ở nhà). Mỗi lần đọc theo khoá mà đơn vị chưa nạp là một lần THIẾU: trên Cửa lượt đó cần thêm một vòng
 * nạp. Byte "mỗi ca" là tổng byte các đơn vị phễu của ca đó kéo về, tức chi phí của một isolate lạnh.
 */
function taoBoDemNapTruoc({ thuMucData }) {
  const daNap = new Set();
  let daNapCa = new Set();
  const byteDonVi = new Map();
  const byteMoiCa = [];
  const toanCuc = new Map();
  const thieuTheoLoai = {};
  const luotCoThieu = new Set();
  let soLuot = 0;
  let soCa = 0;
  let soDocTheoKhoa = 0;
  let soPhu = 0;
  let soThieu = 0;
  let soDocToanCuc = 0;
  let byteDocTheoKhoa = 0;

  const kichThuoc = (u) => {
    if (!byteDonVi.has(u)) {
      let n = 0;
      for (const rel of tepCuaDonVi(thuMucData, u)) {
        try { n += fs.statSync(path.join(thuMucData, rel)).size; } catch { /* tệp biến mất giữa chừng: bỏ */ }
      }
      byteDonVi.set(u, n);
    }
    return byteDonVi.get(u);
  };
  const chotCa = () => {
    if (!soCa) return;
    let n = 0;
    for (const u of daNapCa) n += kichThuoc(u);
    byteMoiCa.push(n);
  };

  return {
    batDauCa() {
      chotCa();
      soCa += 1;
      daNapCa = new Set();
    },
    batDauLuot() {
      soLuot += 1;
    },
    napTheoUngVien(dsMa4) {
      for (const u of donViTuUngVien(dsMa4)) {
        daNap.add(u);
        daNapCa.add(u);
      }
    },
    theoDoi({ rel, kieu, byte, toanCuc: laToanCuc }) {
      if (kieu !== 'doc' && kieu !== 'thieu') return;
      const u = donViCuaTep(rel, { toanCuc: laToanCuc });
      if (!u) {
        soDocToanCuc += 1;
        if (!toanCuc.has(rel)) toanCuc.set(rel, byte || 0);
        return;
      }
      soDocTheoKhoa += 1;
      byteDocTheoKhoa += byte || 0;
      if (daNap.has(u)) {
        soPhu += 1;
        return;
      }
      soThieu += 1;
      const loai = String(rel).split('/').slice(0, String(rel).startsWith('ho-so') ? 2 : 1).join('/');
      thieuTheoLoai[loai] = (thieuTheoLoai[loai] || 0) + 1;
      luotCoThieu.add(soLuot);
      daNap.add(u);
      daNapCa.add(u);
    },
    thongKe() {
      const moiCa = [...byteMoiCa];
      if (soCa) {
        let n = 0;
        for (const u of daNapCa) n += kichThuoc(u);
        moiCa.push(n);
      }
      let byteNap = 0;
      for (const u of daNap) byteNap += kichThuoc(u);
      let byteToanCuc = 0;
      for (const b of toanCuc.values()) byteToanCuc += b;
      return {
        soCa,
        soLuot,
        soLuotThieu: luotCoThieu.size,
        soDocTheoKhoa,
        soPhu,
        soThieu,
        thieuTheoLoai,
        soDonViNap: daNap.size,
        mbDonViNap: mb(byteNap),
        mbDocTheoKhoa: mb(byteDocTheoKhoa),
        mbMoiCaTrungVi: mb(trungVi(moiCa)),
        mbMoiCaLonNhat: mb(moiCa.length ? Math.max(...moiCa) : 0),
        soDocToanCuc,
        soTepToanCuc: toanCuc.size,
        mbToanCuc: mb(byteToanCuc),
      };
    },
  };
}

module.exports = { MAU_TEP_THEO_CHUONG, donViCuaTep, donViTuUngVien, tepCuaDonVi, taoBoDemNapTruoc };
