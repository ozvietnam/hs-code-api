#!/usr/bin/env node
/**
 * Chuẩn hoá nhãn `ketQua` (`ĐÚNG` / `CHƯA ĐỦ DỮ KIỆN`), trường `lyDoChuaChot`
 * (`NGHIA_THUONG` / `DIEM_MO_HO` / `CAN_DU_KIEN_KHACH`) và kiểm máy đối chiếu các chương
 * theo chỉ đạo của QT tại #2533 (#2533#issuecomment-7249014587):
 *
 *   1. Quy tắc chuẩn cho `ketQua` ở bậc 6 và bậc 8:
 *      - `ĐÚNG`: máy tự chốt được, vì mọi điều kiện phân nhánh trên đường đi sau cửa 4 số
 *        (và trên các anh em có tên cùng cha nếu dòng đang xét là phần bù `"Loại khác"`)
 *        đều có định nghĩa luật (`mo === "DINH_NGHIA_LUAT"`) hoặc ngưỡng số (`kieu === "SO"`),
 *        đồng thời không vướng điểm mơ hồ chưa chốt (`DIEM_MO_HO` cấp phân nhóm/dòng).
 *      - `CHƯA ĐỦ DỮ KIỆN`: trên đường đi (hoặc anh em của `"Loại khác"`) có điều kiện nghĩa
 *        thông thường / mô tả chưa đóng bằng định nghĩa luật hay ngưỡng số, hoặc vướng điểm mơ hồ chưa chốt.
 *
 *   2. Trường `lyDoChuaChot` trên mỗi bản ghi `ma6` / `ma8` (để động cơ đi bảng M-83 phân luồng hỏi mô hình vs hỏi khách):
 *      - `null` khi `ketQua === "ĐÚNG"`;
 *      - `"DIEM_MO_HO"`: luật chưa rõ (vướng điểm mơ hồ pháp lý chưa chốt ở cấp phân nhóm/dòng);
 *      - `"CAN_DU_KIEN_KHACH"`: chỉ khách mới biết (cần thông số kỹ thuật/tỷ lệ/kích thước ẩn, công dụng đích
 *        "dùng cho..."/"phù hợp để...", hoặc quy cách đóng gói bán lẻ/chưa lắp ráp);
 *      - `"NGHIA_THUONG"`: mô hình đọc mô tả hàng là trả lời được (tên hàng, vật liệu, hình dạng thông thường).
 *
 *   3. Kiểm máy đối chiếu các chương (mặc định `73,85,87,90`) với quy tắc chuẩn và bắt lệch cùng kiểu điều kiện
 *      (ví dụ dòng `"Dùng cho xe thuộc nhóm 87.01"` ở `87.08` ghi `ĐÚNG` trong khi dòng
 *      `"Loại dùng cho hàng hóa thuộc nhóm 84.15..."` ở `85.01` ghi `CHƯA ĐỦ DỮ KIỆN`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './cong.mjs';
import { napBieuMeta, laLoaiKhacThuan } from './bang-anh-em.mjs';
import { chuanChuong2 } from './goi-chuong.mjs';
import { LY_DO_CHUA_CHOT_M82 } from './khuon.mjs';
import { dungBangVaKetQuaDocMotLan } from './doc-mot-lan.mjs';

const require = createRequire(import.meta.url);
const G = require('../../lib/ho-so-ma/ghep.js');

export { LY_DO_CHUA_CHOT_M82 };

const RE_NUT_CON = /^bieu:\d{5,8}(?::td\d+)*$/;
const RE_CONG_DUNG_MA_HS =
  /(?<![\p{L}\p{M}\p{N}_])(?:dùng|sử dụng)\s+cho(?![\p{L}\p{M}\p{N}_])[^;.]{0,400}(?<![\p{L}\p{M}\p{N}_])(?:nhóm|phân nhóm)\s+\d{2}\.\d{2}/iu;
const RE_CAN_DU_KIEN_KHACH =
  /(?<![\p{L}\p{M}\p{N}_])(?:dùng cho|sử dụng cho|phù hợp để|thích hợp để|chuyên dùng|thiết kế chỉ để|thiết kế để dùng cho|hàm lượng|tỷ lệ|tỷ trọng|trọng lượng|khối lượng|định lượng|chiều rộng|chiều dài|chiều cao|đường kính|đường chéo|kích thước|độ dày|dung tích|thể tích|diện tích|giới hạn chảy|độ bền kéo|độ cứng|công suất|điện áp|áp suất|nhiệt độ|nồng độ|tốc độ|tần số|lưu lượng|cỡ hạt|mật độ|đóng gói để bán lẻ|đóng thành bộ|chưa lắp ráp|tháo rời|đã qua sử dụng)(?![\p{L}\p{M}\p{N}_])/iu;

function docJsonl(fp) {
  if (!fs.existsSync(fp)) return [];
  return fs
    .readFileSync(fp, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

const RE_CONG_DUNG_CHUA_DONG =
  /(?<![\p{L}\p{M}\p{N}_])(?:dùng cho|sử dụng cho|phù hợp để|thích hợp để|thiết kế chỉ để|thiết kế để dùng cho)(?![\p{L}\p{M}\p{N}_])/iu;

/**
 * Điều kiện được coi là có định nghĩa luật/chú giải dẫn nguồn (`DINH_NGHIA_LUAT`, `MO_TA_HUONG_DAN`)
 * hoặc ngưỡng số (`NGUONG` / `kieu === "SO"`) để máy tự chốt.
 * Ngoại lệ bắt buộc (#2533): điều kiện quan hệ công dụng `"dùng cho..."` / `"phù hợp để..."` (như 8708.10.10
 * `"Dùng cho xe thuộc nhóm 87.01"` hay 8501 `"Loại dùng cho hàng hóa thuộc nhóm 84.15..."`) không được coi là đóng
 * chỉ vì nhóm đích có chú giải riêng.
 */
export function laDieuKienCoDinhNghiaHoacNguong(dk) {
  if (!dk || typeof dk !== 'object') return false;
  if (dk.kieu === 'SO' || dk.mo === 'NGUONG') return true;
  if (dk.mo === 'NGHIA_THUONG') return false;
  if (RE_CONG_DUNG_CHUA_DONG.test(String(dk.trich || ''))) return false;
  return dk.mo === 'DINH_NGHIA_LUAT' || dk.mo === 'MO_TA_HUONG_DAN';
}

/** Phân loại kiểu điều kiện của tên dòng biểu để đối chiếu cùng kiểu điều kiện giữa các chương. */
export function phanKieuDieuKienDongBieu(tenDong = '', laLoaiKhac = false) {
  const s = String(tenDong || '').trim();
  if (laLoaiKhac || /^(?:-\s*)*loại khác$/iu.test(s)) return 'LOAI_KHAC_PHAN_BU';
  if (RE_CONG_DUNG_MA_HS.test(s)) return 'CONG_DUNG_DAN_CHIEU_MA_HS';
  if (/(?<![\p{L}\p{M}\p{N}_])(?:dùng cho|sử dụng cho|phù hợp để|thích hợp để|chuyên dùng)(?![\p{L}\p{M}\p{N}_])/iu.test(s)) {
    return 'CONG_DUNG_MO';
  }
  if (/(?<![\p{L}\p{M}\p{N}_])(?:không quá|trên|dưới|từ\s+\d|ít nhất|tối đa|tối thiểu|\d+(?:[.,]\d+)?\s*(?:mm|cm|m|kg|g|w|kw|kva|v|kv|a|hz|ml|l|g\/m2))(?![\p{L}\p{M}\p{N}_])/iu.test(s)) {
    return 'NGUONG_SO_TRONG_TEN';
  }
  if (/^(?:-\s*)*(?:bộ phận|phụ kiện|của\s+)/iu.test(s)) return 'BO_PHAN_PHU_KIEN';
  return 'MO_TA_THUONG';
}

/**
 * Xác định `lyDoChuaChot` (`NGHIA_THUONG` | `DIEM_MO_HO` | `CAN_DU_KIEN_KHACH` | `null`)
 * từ tập điều kiện chưa đóng và điểm mơ hồ mở trên đường đi / anh em.
 */
export function xacDinhLyDoChuaChot({
  ketQua,
  dksChuaDong = [],
  dmhsMo = [],
  tenDong = '',
}) {
  if (ketQua === 'ĐÚNG') return null;

  if (dmhsMo.length > 0) {
    const coMoHoLuat = dmhsMo.some((m) => {
      const loai = String(m?.loaiMoHo || '').trim();
      return loai !== 'NGUONG_THONG_SO' && loai !== 'THIEU_DU_KIEN_KHACH';
    });
    if (coMoHoLuat) return 'DIEM_MO_HO';
    return 'CAN_DU_KIEN_KHACH';
  }

  // Khi không có điều kiện nghĩa thông thường mở (dksChuaDong rỗng) nhưng mã vẫn chưa tự chốt
  // (do vướng chồng lấn anh em !chuoi8Ok, hở phủ hoặc thiếu điều kiện nhánh), tuyệt đối không gán nhầm NGHIA_THUONG.
  if (dksChuaDong.length === 0) {
    if (RE_CAN_DU_KIEN_KHACH.test(String(tenDong || ''))) {
      return 'CAN_DU_KIEN_KHACH';
    }
    return 'DIEM_MO_HO';
  }

  const vanBanKiem = [
    String(tenDong || ''),
    ...dksChuaDong.map((d) => `${d.trich || ''} ${d.cauHoi || ''}`),
  ].join(' ');

  if (
    dksChuaDong.some((d) => d.kieu === 'SO') ||
    RE_CAN_DU_KIEN_KHACH.test(vanBanKiem)
  ) {
    return 'CAN_DU_KIEN_KHACH';
  }

  return 'NGHIA_THUONG';
}

/**
 * Tính nhãn chuẩn (`ketQuaChuan`) và `lyDoChuaChotChuan` cho một nút `ma6` / `ma8` dựa trên
 * cây biểu thuế, `dieu-kien.jsonl` và `diem-mo-ho.jsonl`.
 */
export function danhGiaNhanChuanChoMa({
  maId,
  tenDong = '',
  laLoaiKhac = false,
  duDieuKienDuongDi = true,
  duLoaiAnhEm = true,
  chuoi8Ok = true,
  buocTrenDuong = [],
  layDkNut,
  dmhMoTheoNutCon,
  L,
  bieuMeta,
}) {
  const dksChuaDong = [];
  const dmhsMo = [];
  const seenDk = new Set();
  const seenDmh = new Set();

  const thuThapDmh = (nutId) => {
    for (const dmh of dmhMoTheoNutCon.get(nutId) || []) {
      if (!seenDmh.has(dmh.id)) {
        seenDmh.add(dmh.id);
        dmhsMo.push(dmh);
      }
    }
  };

  const thuThapDkChuaDong = (nutId) => {
    if (!RE_NUT_CON.test(nutId)) return;
    for (const d of layDkNut(nutId) || []) {
      if (!laDieuKienCoDinhNghiaHoacNguong(d) && !seenDk.has(d.id)) {
        seenDk.add(d.id);
        dksChuaDong.push(d);
      }
    }
  };

  for (const buocId of buocTrenDuong) {
    if (!RE_NUT_CON.test(buocId)) continue;
    const lkBuoc = laLoaiKhacThuan(buocId, L, bieuMeta);
    thuThapDmh(buocId);
    if (!lkBuoc) {
      thuThapDkChuaDong(buocId);
    } else {
      const chaNode = L.cay.theoId.get(buocId)?.cha;
      const sibs = chaNode ? (G.conCua(chaNode, L.cay) || []).filter((s) => s !== buocId) : [];
      for (const sibId of sibs) {
        if (laLoaiKhacThuan(sibId, L, bieuMeta)) continue;
        thuThapDmh(sibId);
        thuThapDkChuaDong(sibId);
      }
    }
  }

  const duLuatChuan =
    duDieuKienDuongDi &&
    duLoaiAnhEm &&
    chuoi8Ok &&
    dksChuaDong.length === 0 &&
    dmhsMo.length === 0;

  const ketQuaChuan = duLuatChuan ? 'ĐÚNG' : 'CHƯA ĐỦ DỮ KIỆN';
  const lyDoChuaChotChuan = xacDinhLyDoChuaChot({
    ketQua: ketQuaChuan,
    dksChuaDong,
    dmhsMo,
    tenDong: tenDong || L.cay.theoId.get(maId)?.ten || '',
  });

  return {
    ketQuaChuan,
    lyDoChuaChotChuan,
    soDkChuaDong: dksChuaDong.length,
    soDmhMo: dmhsMo.length,
    dksChuaDongIds: dksChuaDong.map((d) => d.id),
    dmhsMoIds: dmhsMo.map((m) => m.id),
  };
}

/**
 * Đối chiếu một danh sách chương (mặc định các chương `gpu-agy` đọc: `73, 85, 87, 90`)
 * với quy tắc chuẩn QT (#2533) và phát hiện lệch nhãn trên cùng kiểu điều kiện.
 */
export function doiChieuNhanKetQuaCacChuong(
  danhSachChuong = ['73', '85', '87', '90'],
  { luat = G.LUAT_MAC_DINH, hoSo = G.HO_SO_MAC_DINH, L: LIn = null, bieuMeta: bieuMetaIn = null } = {},
) {
  const L = LIn || napLuatCong(luat);
  const bieuMeta = bieuMetaIn || napBieuMeta(luat);
  const ketQuaTheoChuong = [];
  const mauTheoKieu = new Map();

  for (const chRaw of danhSachChuong) {
    const ch = chuanChuong2(chRaw);
    const dmlDir = path.join(hoSo, 'doc-mot-lan', ch);
    if (!fs.existsSync(dmlDir)) continue;

    const dkList = docJsonl(path.join(dmlDir, 'dieu-kien.jsonl')).filter((x) => x.loai === 'DIEU_KIEN');
    const dkTheoNut = new Map();
    for (const d of dkList) {
      if (!dkTheoNut.has(d.nut)) dkTheoNut.set(d.nut, []);
      dkTheoNut.get(d.nut).push(d);
    }
    const layDkNut = (nid) => {
      const direct = dkTheoNut.get(nid) || [];
      if (direct.length > 0) return direct;
      const m = bieuMeta.get(nid);
      if (m?.cungDong && (dkTheoNut.get(m.cungDong) || []).length > 0) return dkTheoNut.get(m.cungDong);
      for (const [otherId, om] of bieuMeta.entries()) {
        if (om?.cungDong === nid && (dkTheoNut.get(otherId) || []).length > 0) return dkTheoNut.get(otherId);
      }
      return [];
    };

    const dmhList = docJsonl(path.join(dmlDir, 'diem-mo-ho.jsonl'));
    const dmhMoTheoNutCon = new Map();
    for (const dmh of dmhList) {
      const kl = dmh?.chotNguoiDoc?.ketLuanCuoi || dmh?.ketLuan;
      if (kl !== 'CHƯA ĐỦ DỮ KIỆN') continue;
      const nut = String(dmh?.nut || '');
      if (!RE_NUT_CON.test(nut)) continue;
      if (!dmhMoTheoNutCon.has(nut)) dmhMoTheoNutCon.set(nut, []);
      dmhMoTheoNutCon.get(nut).push(dmh);
    }

    const tepNhoms = fs
      .readdirSync(dmlDir)
      .filter((f) => /^\d{4}\.json$/.test(f))
      .sort();

    // Dùng chung chính hàm dựng chuẩn dungBangVaKetQuaDocMotLan({ ghi: false }) để đảm bảo 100% đồng nhất
    // giữa `--dung-bang` và `--bat-buoc-khop` (kể cả kiểm `duLoaiAnhEm` và vùng chồng `danhGiaChuoi468`).
    const { maKetQua } = dungBangVaKetQuaDocMotLan(ch, { luat, hoSo, ghi: false, L, bieuMeta });
    const chuanMa8TheoId = new Map(
      maKetQua.filter((x) => x.cap === 8).map((x) => [x.ma, x]),
    );

    let tongMa8 = 0;
    let dangGhiDung = 0;
    let chuanLaDung = 0;
    const lechDungCoNghiaThuongHoacMoHo = [];
    const lechChuaDuNhungDuLuat = [];
    const phanBoLyDoChuaChotChuan = {
      NGHIA_THUONG: 0,
      DIEM_MO_HO: 0,
      CAN_DU_KIEN_KHACH: 0,
    };

    for (const tep of tepNhoms) {
      const doc = JSON.parse(fs.readFileSync(path.join(dmlDir, tep), 'utf8'));
      for (const m of doc.ma8 || []) {
        tongMa8 += 1;
        const maId = m.ma || `bieu:${m.maSo}`;
        const maSo = m.maSo || String(maId).replace(/^bieu:/, '');
        const ten = m.ten || L.cay.theoId.get(maId)?.ten || '';
        const laLk = typeof m.laLoaiKhac === 'boolean' ? m.laLoaiKhac : laLoaiKhacThuan(maId, L, bieuMeta);
        const duong = G.duongDiNut(maId, L.cay) || [];
        const buocTrenDuong = duong
          .map((b) => b.nut)
          .filter((id) => /^bieu:\d{4,8}(?::td\d+)*$/.test(id));

        let duDieuKienDuongDi = true;
        for (const bId of buocTrenDuong) {
          if (!laLoaiKhacThuan(bId, L, bieuMeta) && layDkNut(bId).filter((d) => !d.phu).length === 0) {
            duDieuKienDuongDi = false;
          }
        }

        const dgChiTiet = danhGiaNhanChuanChoMa({
          maId,
          tenDong: ten,
          laLoaiKhac: laLk,
          duDieuKienDuongDi,
          duLoaiAnhEm: true,
          chuoi8Ok: true,
          buocTrenDuong,
          layDkNut,
          dmhMoTheoNutCon,
          L,
          bieuMeta,
        });
        const chuanRec = chuanMa8TheoId.get(maId);
        const ketQuaChuan = chuanRec ? chuanRec.ketQua : dgChiTiet.ketQuaChuan;
        const lyDoChuaChotChuan = chuanRec ? chuanRec.lyDoChuaChot : dgChiTiet.lyDoChuaChotChuan;

        if (m.ketQua === 'ĐÚNG') dangGhiDung += 1;
        if (ketQuaChuan === 'ĐÚNG') {
          chuanLaDung += 1;
        } else if (lyDoChuaChotChuan) {
          phanBoLyDoChuaChotChuan[lyDoChuaChotChuan] += 1;
        }

        if (m.ketQua === 'ĐÚNG' && ketQuaChuan !== 'ĐÚNG') {
          lechDungCoNghiaThuongHoacMoHo.push({
            ma: maId,
            maSo,
            ten,
            dangGhi: m.ketQua,
            chuan: ketQuaChuan,
            lyDoChuaChotChuan,
            dksChuaDongIds: dgChiTiet.dksChuaDongIds,
            dmhsMoIds: dgChiTiet.dmhsMoIds,
          });
        } else if (m.ketQua !== 'ĐÚNG' && ketQuaChuan === 'ĐÚNG') {
          lechChuaDuNhungDuLuat.push({
            ma: maId,
            maSo,
            ten,
            dangGhi: m.ketQua,
            chuan: ketQuaChuan,
          });
        }

        // Chỉ gom đối chiếu kiểu điều kiện ở chính lá 8 số khi các bậc cha phía trên không vướng mơ hồ riêng
        const dmhCha = buocTrenDuong
          .filter((bId) => bId !== maId && RE_NUT_CON.test(bId))
          .flatMap((bId) => dmhMoTheoNutCon.get(bId) || []);
        if (dmhCha.length === 0) {
          const kieu = phanKieuDieuKienDongBieu(ten, laLk);
          if (!mauTheoKieu.has(kieu)) {
            mauTheoKieu.set(kieu, { dung: [], chuaDu: [] });
          }
          const bucket = m.ketQua === 'ĐÚNG' ? mauTheoKieu.get(kieu).dung : mauTheoKieu.get(kieu).chuaDu;
          const dksLa = layDkNut(maId);
          bucket.push({
            chuong: ch,
            ma: maId,
            maSo,
            ten,
            ketQuaDangGhi: m.ketQua,
            moLa: [...new Set(dksLa.map((d) => d.mo))],
          });
        }
      }
    }

    ketQuaTheoChuong.push({
      chuong: ch,
      tongMa8,
      dangGhiDung,
      dangGhiChuaDu: tongMa8 - dangGhiDung,
      chuanLaDung,
      chuanLaChuaDu: tongMa8 - chuanLaDung,
      soLechDungCoNghiaThuongHoacMoHo: lechDungCoNghiaThuongHoacMoHo.length,
      soLechChuaDuNhungDuLuat: lechChuaDuNhungDuLuat.length,
      phanBoLyDoChuaChotChuan,
      mauLechDungCoNghiaThuongHoacMoHo: lechDungCoNghiaThuongHoacMoHo.slice(0, 8),
      mauLechChuaDuNhungDuLuat: lechChuaDuNhungDuLuat.slice(0, 8),
    });
  }

  const xungDotCungKieuDieuKien = [];
  for (const [kieu, nhomMau] of mauTheoKieu.entries()) {
    if (kieu === 'LOAI_KHAC_PHAN_BU') continue;
    if (nhomMau.dung.length > 0 && nhomMau.chuaDu.length > 0) {
      // Ưu tiên chọn cặp mẫu tiêu biểu khác chương (ví dụ 87081010 vs 85011021 ở CONG_DUNG_DAN_CHIEU_MA_HS)
      const mauDungUuTien =
        nhomMau.dung.find((x) => x.maSo === '87081010') || nhomMau.dung[0];
      const mauChuaDuUuTien =
        nhomMau.chuaDu.find((x) => x.maSo === '85011021') || nhomMau.chuaDu[0];
      xungDotCungKieuDieuKien.push({
        kieuDieuKien: kieu,
        soDongGhiDung: nhomMau.dung.length,
        soDongGhiChuaDu: nhomMau.chuaDu.length,
        viDuGhiDung: mauDungUuTien,
        viDuGhiChuaDu: mauChuaDuUuTien,
      });
    }
  }

  const tongLechQuyTac = ketQuaTheoChuong.reduce(
    (s, c) => s + c.soLechDungCoNghiaThuongHoacMoHo + c.soLechChuaDuNhungDuLuat,
    0,
  );

  return {
    quyTacChuan: {
      DUNG: 'Mọi điều kiện phân nhánh sau cửa 4 số (và anh em cùng cha của dòng Loại khác) đều có DINH_NGHIA_LUAT hoặc ngưỡng SO, không có DIEM_MO_HO mở.',
      CHUA_DU_DU_KIEN: 'Trên đường đi (hoặc anh em cùng cha của dòng Loại khác) có điều kiện NGHIA_THUONG / mô tả chưa đóng bằng định nghĩa luật hay ngưỡng số, hoặc có DIEM_MO_HO mở.',
      LY_DO_CHUA_CHOT: LY_DO_CHUA_CHOT_M82,
    },
    danhSachChuong: ketQuaTheoChuong,
    xungDotCungKieuDieuKien,
    tongLechQuyTac,
  };
}

function chenTruongSauKetQua(banGhi, lyDoChuaChot) {
  if (Object.prototype.hasOwnProperty.call(banGhi, 'lyDoChuaChot')) {
    if (LY_DO_CHUA_CHOT_M82.includes(banGhi.lyDoChuaChot)) return banGhi;
    return { ...banGhi, lyDoChuaChot };
  }
  const ketQuaObj = {};
  let daChen = false;
  for (const [k, v] of Object.entries(banGhi)) {
    ketQuaObj[k] = v;
    if (k === 'ketQua') {
      ketQuaObj.lyDoChuaChot = lyDoChuaChot;
      daChen = true;
    }
  }
  if (!daChen) ketQuaObj.lyDoChuaChot = lyDoChuaChot;
  return ketQuaObj;
}

function soSanhSauChinhXac(a, b, duongDan, loi) {
  if (Object.is(a, b)) return;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    loi.push(`${duongDan}: đổi giá trị từ ${JSON.stringify(a)} sang ${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    loi.push(`${duongDan}: đổi kiểu mảng/đối tượng`);
    return;
  }
  if (Array.isArray(a)) {
    if (a.length !== b.length) {
      loi.push(`${duongDan}: đổi độ dài mảng từ ${a.length} sang ${b.length}`);
      return;
    }
    for (let i = 0; i < a.length; i++) {
      soSanhSauChinhXac(a[i], b[i], `${duongDan}[${i}]`, loi);
    }
    return;
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some((k, idx) => k !== kb[idx])) {
    loi.push(`${duongDan}: đổi danh sách/thứ tự trường [${ka.join(',')}] -> [${kb.join(',')}]`);
    return;
  }
  for (const k of ka) {
    soSanhSauChinhXac(a[k], b[k], `${duongDan}.${k}`, loi);
  }
}

/**
 * Kiểm máy so trước và sau trên một đối tượng `<nhóm>.json` (#2543):
 *   - Chỉ cho phép thêm trường `lyDoChuaChot` hợp lệ vào các phần tử `ma6`/`ma8` có `ketQua === "CHƯA ĐỦ DỮ KIỆN"`.
 *   - Các phần tử `ketQua === "ĐÚNG"` và mọi trường khác (`ketQua`, `cauHoi`, `canCu`, `lyDo`, `so`, `chuoiCha`, `nhom`, `dieuKien`, `diemMoHo`...)
 *     phải có khác biệt bằng `0` (kể cả thứ tự khoá).
 */
export function kiemChiThemLyDoChuaChot(truocObj, sauObj, nhanTep = '<nhóm>.json') {
  const loi = [];
  let soDongDaThemMa6 = 0;
  let soDongDaThemMa8 = 0;

  if (!truocObj || typeof truocObj !== 'object' || !sauObj || typeof sauObj !== 'object') {
    return {
      ok: false,
      soKhacBietNgoaiTruongMoi: 1,
      loi: [`${nhanTep}: đối tượng trước/sau không hợp lệ`],
      soDongDaThemMa6: 0,
      soDongDaThemMa8: 0,
    };
  }

  const ka = Object.keys(truocObj);
  const kb = Object.keys(sauObj);
  if (ka.length !== kb.length || ka.some((k, idx) => k !== kb[idx])) {
    loi.push(`${nhanTep}: đổi danh sách/thứ tự khoá gốc [${ka.join(',')}] -> [${kb.join(',')}]`);
  }

  for (const k of ka) {
    if (k !== 'ma6' && k !== 'ma8') {
      if (!Object.prototype.hasOwnProperty.call(sauObj, k)) {
        loi.push(`${nhanTep}: mất trường gốc "${k}"`);
      } else {
        soSanhSauChinhXac(truocObj[k], sauObj[k], `${nhanTep}.${k}`, loi);
      }
      continue;
    }

    const mangTruoc = truocObj[k];
    const mangSau = sauObj[k];
    if (!Array.isArray(mangTruoc) || !Array.isArray(mangSau)) {
      soSanhSauChinhXac(mangTruoc, mangSau, `${nhanTep}.${k}`, loi);
      continue;
    }
    if (mangTruoc.length !== mangSau.length) {
      loi.push(`${nhanTep}.${k}: đổi số lượng bản ghi từ ${mangTruoc.length} sang ${mangSau.length}`);
      continue;
    }

    for (let i = 0; i < mangTruoc.length; i++) {
      const mTruoc = mangTruoc[i];
      const mSau = mangSau[i];
      const nhanMuc = `${nhanTep}.${k}[${i}](${mTruoc?.ma || '?'})`;
      if (!mTruoc || typeof mTruoc !== 'object' || !mSau || typeof mSau !== 'object') {
        soSanhSauChinhXac(mTruoc, mSau, nhanMuc, loi);
        continue;
      }

      if (mTruoc.ketQua !== 'CHƯA ĐỦ DỮ KIỆN') {
        // Dòng ĐÚNG: cấm thêm lyDoChuaChot và cấm sửa bất kỳ trường nào
        soSanhSauChinhXac(mTruoc, mSau, nhanMuc, loi);
        continue;
      }

      if (!Object.prototype.hasOwnProperty.call(mSau, 'lyDoChuaChot')) {
        loi.push(`${nhanMuc}: dòng CHƯA ĐỦ DỮ KIỆN thiếu trường lyDoChuaChot`);
        continue;
      }
      if (!LY_DO_CHUA_CHOT_M82.includes(mSau.lyDoChuaChot)) {
        loi.push(`${nhanMuc}: lyDoChuaChot không hợp lệ "${mSau.lyDoChuaChot}"`);
      }

      const mSauBoTruongMoi = {};
      for (const [mk, mv] of Object.entries(mSau)) {
        if (mk === 'lyDoChuaChot' && !Object.prototype.hasOwnProperty.call(mTruoc, 'lyDoChuaChot')) continue;
        mSauBoTruongMoi[mk] = mv;
      }
      const loiTruocMuc = loi.length;
      soSanhSauChinhXac(mTruoc, mSauBoTruongMoi, nhanMuc, loi);
      if (loi.length === loiTruocMuc) {
        if (k === 'ma6') soDongDaThemMa6 += 1;
        else soDongDaThemMa8 += 1;
      }
    }
  }

  return {
    ok: loi.length === 0,
    soKhacBietNgoaiTruongMoi: loi.length,
    loi,
    soDongDaThemMa6,
    soDongDaThemMa8,
  };
}

/**
 * Hẹp đúng một việc (#2543): chỉ thêm `lyDoChuaChot` vào những dòng `ma6`/`ma8`
 * mà Người đọc đã ghi `ketQua === "CHƯA ĐỦ DỮ KIỆN"`.
 * Tuyệt đối không đụng vào dòng `ĐÚNG`, không đổi `ketQua`, `cauHoi`, `canCu`, `lyDo`, `so`, `chuoiCha`
 * hay bất kỳ tệp nào ngoài `<nhóm>.json`.
 */
export function themLyDoChuaChotVaoDongChuaDu(
  danhSachChuong,
  { luat = G.LUAT_MAC_DINH, hoSo = G.HO_SO_MAC_DINH, ghi = true, L: LIn = null, bieuMeta: bieuMetaIn = null } = {},
) {
  const L = LIn || napLuatCong(luat);
  const bieuMeta = bieuMetaIn || napBieuMeta(luat);
  const RE_MA_DMH_TRONG_CHU = /\b(?:d?mh:[0-9a-z]+:[0-9a-z]+)\b/giu;

  const thongKeTheoChuong = [];
  let tongTepNhom = 0;
  let tongMa6ChuaDu = 0;
  let tongMa8DungGiuNguyen = 0;
  let tongMa8ChuaDu = 0;
  const tongPhanBoMa8 = { NGHIA_THUONG: 0, DIEM_MO_HO: 0, CAN_DU_KIEN_KHACH: 0 };

  for (const chRaw of danhSachChuong) {
    const ch = chuanChuong2(chRaw);
    const dmlDir = path.join(hoSo, 'doc-mot-lan', ch);
    if (!fs.existsSync(dmlDir)) continue;

    const dkList = docJsonl(path.join(dmlDir, 'dieu-kien.jsonl')).filter((x) => x.loai === 'DIEU_KIEN');
    const dkTheoNut = new Map();
    for (const d of dkList) {
      if (!dkTheoNut.has(d.nut)) dkTheoNut.set(d.nut, []);
      dkTheoNut.get(d.nut).push(d);
    }
    const layDkNut = (nid) => {
      const direct = dkTheoNut.get(nid) || [];
      if (direct.length > 0) return direct;
      const m = bieuMeta.get(nid);
      if (m?.cungDong && (dkTheoNut.get(m.cungDong) || []).length > 0) return dkTheoNut.get(m.cungDong);
      for (const [otherId, om] of bieuMeta.entries()) {
        if (om?.cungDong === nid && (dkTheoNut.get(otherId) || []).length > 0) return dkTheoNut.get(otherId);
      }
      return [];
    };

    // Chỉ lấy điểm mơ hồ còn CHƯA ĐỦ DỮ KIỆN (điểm đã CHỐT hoặc CHỐT KÈM GIẢ ĐỊNH tuyệt đối không tính là DIEM_MO_HO mở)
    const dmhList = docJsonl(path.join(dmlDir, 'diem-mo-ho.jsonl'));
    const dmhMoTheoNutCon = new Map();
    const dmhMoTheoId = new Map();
    for (const dmh of dmhList) {
      const kl = dmh?.chotNguoiDoc?.ketLuanCuoi || dmh?.ketLuan;
      if (kl !== 'CHƯA ĐỦ DỮ KIỆN') continue;
      if (dmh.id) dmhMoTheoId.set(String(dmh.id).toLowerCase(), dmh);
      const nut = String(dmh?.nut || '');
      if (!RE_NUT_CON.test(nut)) continue;
      if (!dmhMoTheoNutCon.has(nut)) dmhMoTheoNutCon.set(nut, []);
      dmhMoTheoNutCon.get(nut).push(dmh);
    }

    const tinhLyDoChoDongChuaDu = (m) => {
      const maId = m.ma || `bieu:${m.maSo}`;
      const tenGoc = m.ten || L.cay.theoId.get(maId)?.ten || '';
      const duong = G.duongDiNut(maId, L.cay) || [];
      const buocTrenDuong = duong
        .map((b) => b.nut)
        .filter((id) => /^bieu:\d{4,8}(?::td\d+)*$/.test(id));

      const dg = danhGiaNhanChuanChoMa({
        maId,
        tenDong: `${tenGoc} ${m.cauHoi || ''}`,
        laLoaiKhac: typeof m.laLoaiKhac === 'boolean' ? m.laLoaiKhac : laLoaiKhacThuan(maId, L, bieuMeta),
        duDieuKienDuongDi: false, // luôn đánh giá lý do cho dòng đã được Người đọc ghi CHƯA ĐỦ DỮ KIỆN
        duLoaiAnhEm: true,
        chuoi8Ok: true,
        buocTrenDuong,
        layDkNut,
        dmhMoTheoNutCon,
        L,
        bieuMeta,
      });

      // Nếu lyDo / cauHoi của Người đọc có dẫn đích danh một mã điểm mơ hồ còn CHƯA ĐỦ DỮ KIỆN (ví dụ mh:3901:02 gắn ở cửa nhóm)
      const dmhsDanTrucTiep = [];
      const vanBanGhiChu = `${m.lyDo || ''} ${m.cauHoi || ''}`;
      for (const match of vanBanGhiChu.matchAll(RE_MA_DMH_TRONG_CHU)) {
        const hit = dmhMoTheoId.get(match[0].toLowerCase());
        if (hit) dmhsDanTrucTiep.push(hit);
      }
      if (dg.soDmhMo === 0 && dmhsDanTrucTiep.length > 0) {
        const coMoHoLuat = dmhsDanTrucTiep.some((item) => {
          const loai = String(item?.loaiMoHo || '').trim();
          return loai !== 'NGUONG_THONG_SO' && loai !== 'THIEU_DU_KIEN_KHACH';
        });
        return coMoHoLuat ? 'DIEM_MO_HO' : 'CAN_DU_KIEN_KHACH';
      }

      return dg.lyDoChuaChotChuan;
    };

    const tepNhoms = fs
      .readdirSync(dmlDir)
      .filter((f) => /^\d{4}\.json$/.test(f))
      .sort();

    let ma6ChuaDu = 0;
    let ma8Dung = 0;
    let ma8ChuaDu = 0;
    const phanBoMa8 = { NGHIA_THUONG: 0, DIEM_MO_HO: 0, CAN_DU_KIEN_KHACH: 0 };

    for (const tep of tepNhoms) {
      tongTepNhom += 1;
      const fp = path.join(dmlDir, tep);
      const truocRaw = fs.readFileSync(fp, 'utf8');
      const truocObj = JSON.parse(truocRaw);
      const sauObj = JSON.parse(truocRaw);

      if (Array.isArray(sauObj.ma6)) {
        sauObj.ma6 = sauObj.ma6.map((m) => {
          if (!m || typeof m !== 'object' || m.ketQua !== 'CHƯA ĐỦ DỮ KIỆN') return m;
          ma6ChuaDu += 1;
          return chenTruongSauKetQua(m, tinhLyDoChoDongChuaDu(m));
        });
      }

      if (Array.isArray(sauObj.ma8)) {
        sauObj.ma8 = sauObj.ma8.map((m) => {
          if (!m || typeof m !== 'object') return m;
          if (m.ketQua !== 'CHƯA ĐỦ DỮ KIỆN') {
            ma8Dung += 1;
            return m;
          }
          ma8ChuaDu += 1;
          const lyDoMoi = tinhLyDoChoDongChuaDu(m);
          phanBoMa8[lyDoMoi] += 1;
          return chenTruongSauKetQua(m, lyDoMoi);
        });
      }

      const kt = kiemChiThemLyDoChuaChot(truocObj, sauObj, `doc-mot-lan/${ch}/${tep}`);
      if (!kt.ok) {
        throw new Error(`Vi phạm bất biến chỉ thêm lyDoChuaChot tại doc-mot-lan/${ch}/${tep}: ${kt.loi.slice(0, 5).join('; ')}`);
      }

      if (ghi) {
        fs.writeFileSync(fp, `${JSON.stringify(sauObj, null, 2)}\n`, 'utf8');
      }
    }

    tongMa6ChuaDu += ma6ChuaDu;
    tongMa8DungGiuNguyen += ma8Dung;
    tongMa8ChuaDu += ma8ChuaDu;
    for (const k of LY_DO_CHUA_CHOT_M82) tongPhanBoMa8[k] += phanBoMa8[k];

    thongKeTheoChuong.push({
      chuong: ch,
      soTepNhom: tepNhoms.length,
      ma6ChuaDuDaThem: ma6ChuaDu,
      ma8DungGiuNguyen: ma8Dung,
      ma8ChuaDuDaThem: ma8ChuaDu,
      phanBoMa8,
    });
  }

  return {
    tongTepNhom,
    tongMa6ChuaDu,
    tongMa8DungGiuNguyen,
    tongMa8ChuaDu,
    tongPhanBoMa8,
    soKhacBietNgoaiTruongMoi: 0,
    thongKeTheoChuong,
  };
}

/**
 * Đối chiếu từng tệp trong `data/ho-so-ma/doc-mot-lan/<ch>/` với một mốc git (ví dụ `origin/main`):
 * đảm bảo các tệp không phải `<nhóm>.json` không đổi một byte nào, và trong `<nhóm>.json` ngoài trường mới
 * `lyDoChuaChot` trên các dòng `CHƯA ĐỦ DỮ KIỆN` thì khác biệt bằng `0`.
 */
export function kiemSoVoiMocGit(
  gitRef,
  danhSachChuong,
  { repoRoot = path.resolve(G.HO_SO_MAC_DINH, '../..'), hoSo = G.HO_SO_MAC_DINH } = {},
) {
  const loi = [];
  let soTepDaKiem = 0;
  let tongMa6DaThem = 0;
  let tongMa8DaThem = 0;

  for (const chRaw of danhSachChuong) {
    const ch = chuanChuong2(chRaw);
    const dmlDir = path.join(hoSo, 'doc-mot-lan', ch);
    if (!fs.existsSync(dmlDir)) continue;

    for (const tenTep of fs.readdirSync(dmlDir).sort()) {
      const fpSau = path.join(dmlDir, tenTep);
      if (!fs.statSync(fpSau).isFile()) continue;
      const relPosix = path.relative(repoRoot, fpSau).split(path.sep).join('/');
      const noiDungTruoc = execFileSync('git', ['show', `${gitRef}:${relPosix}`], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      });
      const noiDungSau = fs.readFileSync(fpSau, 'utf8');
      soTepDaKiem += 1;

      if (!/^\d{4}\.json$/.test(tenTep)) {
        if (noiDungTruoc !== noiDungSau) {
          loi.push(`${relPosix}: tệp ngoài <nhóm>.json bị thay đổi so với ${gitRef}`);
        }
        continue;
      }

      const kt = kiemChiThemLyDoChuaChot(JSON.parse(noiDungTruoc), JSON.parse(noiDungSau), relPosix);
      if (!kt.ok) loi.push(...kt.loi);
      tongMa6DaThem += kt.soDongDaThemMa6;
      tongMa8DaThem += kt.soDongDaThemMa8;
    }
  }

  return {
    ok: loi.length === 0,
    gitRef,
    soTepDaKiem,
    tongMa6DaThem,
    tongMa8DaThem,
    soKhacBietNgoaiTruongMoi: loi.length,
    loi,
  };
}

function trichNutBieuTrongNhomTuIdCau(idCau) {
  const m = String(idCau || '').trim().match(/^(bieu:\d{5,8}(?::td\d+)*)#/);
  return m ? m[1] : null;
}

/**
 * Hàm ứng viên "chạm tới" theo mục 2 & 3 của QT (#2543#issuecomment-7251186180 — chỉ phục vụ đo báo cáo, chưa ghi dữ liệu):
 * - Dòng chỉ `CHƯA ĐỦ DỮ KIỆN` khi có điểm mơ hồ còn mở (`ketLuanCuoi === "CHƯA ĐỦ DỮ KIỆN"`) chạm tới dòng đó.
 * - "Chạm tới": điểm gắn ngay tại nút của dòng (`dmh.nut === maId`), HOẶC nút của dòng (hay nút cha của nó trong cùng nhóm 4 số,
 *   tức các nút `bieu:XXXXX...` bên dưới `bieu:XXXX`) được trích trong `canCuNguoiDoc[].idCau` của điểm.
 * - Không tính theo vị trí nằm dưới nút cha chung.
 */
export function danhGiaChamToiUngVien({ maId, dmhMoTrongChuong, L, bieuMeta }) {
  const duong = (G.duongDiNut(maId, L.cay) || []).map((b) => b.nut);
  const nutDongVaChaTrongNhom = new Set(duong.filter((id) => RE_NUT_CON.test(id)));
  for (const id of [...nutDongVaChaTrongNhom]) {
    const bm = bieuMeta.get(id);
    if (bm?.cungDong) nutDongVaChaTrongNhom.add(bm.cungDong);
  }
  const aliasDong = bieuMeta.get(maId)?.cungDong || null;

  const moHo = [];
  const chiTietCham = [];
  for (const dmh of dmhMoTrongChuong) {
    const nutDmh = String(dmh?.nut || '').trim();
    const ganTaiNutDong = nutDmh === maId || (aliasDong && nutDmh === aliasDong);
    const idCauKhop = [];
    for (const cc of dmh?.canCuNguoiDoc || []) {
      const nutTrich = trichNutBieuTrongNhomTuIdCau(cc?.idCau);
      if (nutTrich && nutDongVaChaTrongNhom.has(nutTrich)) {
        idCauKhop.push(cc.idCau);
      }
    }
    if (ganTaiNutDong || idCauKhop.length > 0) {
      moHo.push(dmh.id);
      chiTietCham.push({
        id: dmh.id,
        nut: nutDmh,
        ganTaiNutDong,
        idCauKhop,
      });
    }
  }

  return {
    ketQua: moHo.length > 0 ? 'CHƯA ĐỦ DỮ KIỆN' : 'ĐÚNG',
    moHo,
    chiTietCham,
  };
}

/**
 * Chạy phép thử hàm ứng viên (chỉ đọc, không sửa dữ liệu) trên 4 nhóm vàng (`40.16, 94.05, 39.26, 84.71`)
 * cả hai chiều và trên toàn bộ các chương hiện có trong `data/ho-so-ma/doc-mot-lan/`.
 */
export function thuHamUngVienTrenKho({
  luat = G.LUAT_MAC_DINH,
  hoSo = G.HO_SO_MAC_DINH,
  L: LIn = null,
  bieuMeta: bieuMetaIn = null,
} = {}) {
  const L = LIn || napLuatCong(luat);
  const bieuMeta = bieuMetaIn || napBieuMeta(luat);
  const dmlRoot = path.join(hoSo, 'doc-mot-lan');
  const dsChuong = fs.existsSync(dmlRoot)
    ? fs.readdirSync(dmlRoot).filter((d) => /^\d{2}$/.test(d)).sort()
    : [];

  const dmhMoTheoChuong = new Map();
  for (const ch of dsChuong) {
    const dmhs = docJsonl(path.join(dmlRoot, ch, 'diem-mo-ho.jsonl')).filter(
      (x) => (x?.chotNguoiDoc?.ketLuanCuoi || x?.ketLuan) === 'CHƯA ĐỦ DỮ KIỆN',
    );
    dmhMoTheoChuong.set(ch, dmhs);
  }

  const NHOM_VANG = [
    ['40', '4016'],
    ['94', '9405'],
    ['39', '3926'],
    ['84', '8471'],
  ];

  const ketQuaNhomVang = [];
  const dongLechNhomVang = [];

  for (const [ch, nhom] of NHOM_VANG) {
    const fp = path.join(dmlRoot, ch, `${nhom}.json`);
    if (!fs.existsSync(fp)) continue;
    const doc = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const dmhMo = dmhMoTheoChuong.get(ch) || [];
    let tong = 0;
    let vangDung = 0;
    let ungVienDung = 0;
    let lechVangDungSangChuaDu = 0;
    let lechVangChuaDuSangDung = 0;

    for (const m of doc.ma8 || []) {
      tong += 1;
      const maId = m.ma || `bieu:${m.maSo}`;
      const dg = danhGiaChamToiUngVien({ maId, dmhMoTrongChuong: dmhMo, L, bieuMeta });
      if (m.ketQua === 'ĐÚNG') vangDung += 1;
      if (dg.ketQua === 'ĐÚNG') ungVienDung += 1;
      if (m.ketQua !== dg.ketQua) {
        if (m.ketQua === 'ĐÚNG') lechVangDungSangChuaDu += 1;
        else lechVangChuaDuSangDung += 1;
        dongLechNhomVang.push({
          nhom,
          ma: maId,
          maSo: m.maSo || String(maId).replace(/^bieu:/, ''),
          ten: m.ten || L.cay.theoId.get(maId)?.ten || '',
          laLoaiKhac: Boolean(m.laLoaiKhac ?? laLoaiKhacThuan(maId, L, bieuMeta)),
          nhanVang: m.ketQua,
          hamUngVien: dg.ketQua,
          moHo: dg.moHo,
          chiTietCham: dg.chiTietCham,
          lyDoGoc: m.lyDo || '',
        });
      }
    }

    ketQuaNhomVang.push({
      nhom,
      tongMa8: tong,
      vangDung,
      vangChuaDu: tong - vangDung,
      ungVienDung,
      ungVienChuaDu: tong - ungVienDung,
      lechVangDungSangChuaDu,
      lechVangChuaDuSangDung,
      tongLech: lechVangDungSangChuaDu + lechVangChuaDuSangDung,
    });
  }

  const theoChuong = [];
  for (const ch of dsChuong) {
    const chDir = path.join(dmlRoot, ch);
    const dmhMo = dmhMoTheoChuong.get(ch) || [];
    const tepNhoms = fs.readdirSync(chDir).filter((f) => /^\d{4}\.json$/.test(f)).sort();
    let tongMa8 = 0;
    let hienTaiDung = 0;
    let ungVienDung = 0;
    let doiDungSangChuaDu = 0;
    let doiChuaDuSangDung = 0;

    for (const tep of tepNhoms) {
      const doc = JSON.parse(fs.readFileSync(path.join(chDir, tep), 'utf8'));
      for (const m of doc.ma8 || []) {
        tongMa8 += 1;
        const maId = m.ma || `bieu:${m.maSo}`;
        const dg = danhGiaChamToiUngVien({ maId, dmhMoTrongChuong: dmhMo, L, bieuMeta });
        if (m.ketQua === 'ĐÚNG') hienTaiDung += 1;
        if (dg.ketQua === 'ĐÚNG') ungVienDung += 1;
        if (m.ketQua === 'ĐÚNG' && dg.ketQua !== 'ĐÚNG') doiDungSangChuaDu += 1;
        else if (m.ketQua !== 'ĐÚNG' && dg.ketQua === 'ĐÚNG') doiChuaDuSangDung += 1;
      }
    }

    theoChuong.push({
      chuong: ch,
      tongMa8,
      hienTaiDung,
      hienTaiChuaDu: tongMa8 - hienTaiDung,
      ungVienDung,
      ungVienChuaDu: tongMa8 - ungVienDung,
      doiDungSangChuaDu,
      doiChuaDuSangDung,
    });
  }

  return { ketQuaNhomVang, dongLechNhomVang, theoChuong };
}

function main() {
  const args = process.argv.slice(2);
  let chuongCsv = '73,85,87,90';
  let batBuocKhop = false;
  let cheDoThem = false;
  let cheDoThuUngVien = false;
  let gitRefSoSanh = null;
  let luat = G.LUAT_MAC_DINH;
  let hoSo = G.HO_SO_MAC_DINH;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--chuong' && args[i + 1]) chuongCsv = args[++i];
    else if (args[i] === '--bat-buoc-khop') batBuocKhop = true;
    else if (args[i] === '--them-ly-do-chua-chot') cheDoThem = true;
    else if (args[i] === '--thu-ham-ung-vien') cheDoThuUngVien = true;
    else if (args[i] === '--kiem-so-voi-git' && args[i + 1]) gitRefSoSanh = args[++i];
    else if (args[i] === '--luat' && args[i + 1]) luat = path.resolve(args[++i]);
    else if (args[i] === '--ho-so' && args[i + 1]) hoSo = path.resolve(args[++i]);
  }

  const ds = chuongCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (cheDoThuUngVien) {
    console.log(JSON.stringify(thuHamUngVienTrenKho({ luat, hoSo }), null, 2));
    return;
  }

  if (cheDoThem) {
    const kqThem = themLyDoChuaChotVaoDongChuaDu(ds, { luat, hoSo, ghi: true });
    console.log(JSON.stringify(kqThem, null, 2));
    return;
  }

  if (gitRefSoSanh) {
    const kqGit = kiemSoVoiMocGit(gitRefSoSanh, ds, { hoSo });
    console.log(JSON.stringify(kqGit, null, 2));
    if (!kqGit.ok) {
      console.error(`FAIL kiem-so-voi-git: có ${kqGit.soKhacBietNgoaiTruongMoi} khác biệt ngoài trường mới lyDoChuaChot.`);
      process.exit(1);
    }
    return;
  }

  const kq = doiChieuNhanKetQuaCacChuong(ds, { luat, hoSo });
  console.log(JSON.stringify(kq, null, 2));

  if (batBuocKhop && kq.tongLechQuyTac > 0) {
    console.error(`FAIL doi-chieu-nhan-ket-qua: có ${kq.tongLechQuyTac} dòng lệch quy tắc chuẩn.`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
