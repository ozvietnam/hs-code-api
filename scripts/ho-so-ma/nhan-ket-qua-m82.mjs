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

function main() {
  const args = process.argv.slice(2);
  let chuongCsv = '73,85,87,90';
  let batBuocKhop = false;
  let luat = G.LUAT_MAC_DINH;
  let hoSo = G.HO_SO_MAC_DINH;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--chuong' && args[i + 1]) chuongCsv = args[++i];
    else if (args[i] === '--bat-buoc-khop') batBuocKhop = true;
    else if (args[i] === '--luat' && args[i + 1]) luat = path.resolve(args[++i]);
    else if (args[i] === '--ho-so' && args[i + 1]) hoSo = path.resolve(args[++i]);
  }

  const ds = chuongCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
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
