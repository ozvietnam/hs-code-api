'use strict';
/**
 * lib/tri-thuc/duong-ong-b0-pheu.js — Đường ống tất định nối Bước 0 -> Phễu 7 kênh -> Bảng đấu Gói bậc 4 (ADR-0016).
 *
 * Nguyên tắc thiết kế:
 *   1. Gọi nối tiếp: hieuHangBuoc0 (nhóm 0 + S1b) -> hopNhatUngVien4So (7 kênh + loại trừ đồ thị) -> chia bảng <= 5 nhóm cho goiBac.
 *   2. Khắc phục nút thắt goiBac({ nut: null, ungVien }) chỉ nhận tối đa 5 nhóm: chia ứng viên từ phễu thành nhiều bảng đấu tuần tự,
 *      giúp ứng viên hạng 6..15 không bị cắt im lặng ngoài top 5.
 *   3. Tuân thủ nghiêm L1-L11: hàm thuần tất định (0 LLM, 0 mạng, 0 đọc process.env, 0 ghi tệp), không chạm đường khách api/.
 */
const { hieuHangBuoc0 } = require('./buoc-0-hieu-hang');
const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
const { goiBac } = require('./goi-bac');

const MA_4SO_RE = /^\d{4}$/;

/**
 * Chia danh sách mã nhóm 4 số thành các bảng đấu kích thước tối đa kichThuocBang (mặc định 5).
 * Giữ nguyên thứ tự ưu tiên từ phễu hợp nhất và khử trùng lặp an toàn.
 *
 * @param {Array<string>} dsMa4
 * @param {number} [kichThuocBang=5]
 * @returns {Array<Array<string>>}
 */
function chiaBangDau4So(dsMa4 = [], kichThuocBang = 5) {
  const coBang = Number.isInteger(kichThuocBang) && kichThuocBang > 0
    ? Math.min(kichThuocBang, 5)
    : 5;
  const daThay = new Set();
  const sach = [];

  for (const raw of dsMa4 || []) {
    const ma = String(raw || '').replace(/[.\s]/g, '').trim();
    if (!MA_4SO_RE.test(ma) || daThay.has(ma)) continue;
    daThay.add(ma);
    sach.push(ma);
  }

  const cacBang = [];
  for (let i = 0; i < sach.length; i += coBang) {
    cacBang.push(sach.slice(i, i + coBang));
  }
  return cacBang;
}

/**
 * Chạy đường ống tất định từ mô tả thô qua Bước 0, Phễu 7 kênh đến các Bảng đấu Gói bậc 4.
 *
 * @param {object|string} dauVao
 * @returns {Promise<object>}
 */
async function chayDuongOngB0Pheu(dauVao = {}) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (dauVao && typeof dauVao === 'object' ? { ...dauVao } : {});

  const {
    moTa,
    moTaKhach,
    tenSanTmdt,
    thongSoZh,
    dinhDanhSan,
    thuocTinhXacMinh,
    gioiHanNhom = 15,
    kichThuocBang = 5,
    du = false,
  } = input;

  const dauVaoBuoc0 = {
    moTaKhach: moTaKhach ?? moTa ?? tenSanTmdt ?? '',
    ...(tenSanTmdt !== undefined ? { tenSanTmdt } : {}),
    ...(thongSoZh !== undefined ? { thongSoZh } : {}),
    ...(dinhDanhSan !== undefined ? { dinhDanhSan } : {}),
    ...(thuocTinhXacMinh !== undefined ? { thuocTinhXacMinh } : {}),
    ...(input.evidence !== undefined ? { evidence: input.evidence } : {}),
    ...(input.attributes !== undefined ? { attributes: input.attributes } : {}),
  };

  const buoc0 = hieuHangBuoc0(dauVaoBuoc0);
  if (!buoc0.choPhepTimUngVien || buoc0.tranBacChoPhep === 0) {
    return {
      dungTaiBuoc0: true,
      dungTaiTran2So: false,
      tranBacChoPhep: 0,
      buoc0,
      pheu: null,
      cacBangDauBac4: [],
    };
  }

  const pheu = await hopNhatUngVien4So({
    truyVan: buoc0.cauTruyVanCuaA,
    ketQuaCongB0: buoc0,
    gioiHanNhom,
  });

  // Trần 2 không dừng trước bậc 4 (ADR-0016 trụ cột 1, mục 3: chỉ trần 0 mới chặn): vẫn dựng bảng đấu bậc 4 từ rổ phễu.
  // Trường dungTaiTran2So giữ lại cho khỏi vỡ hình dạng đầu ra, từ nay luôn là false.

  const dsMa4 = (pheu.ungVien4So || []).map((u) => u.ma4);
  const cacBang = chiaBangDau4So(dsMa4, kichThuocBang);
  const cacBangDauBac4 = cacBang.map((nhomTrongBang, idx) => ({
    thuTuBang: idx + 1,
    dsMa4: nhomTrongBang,
    goi: goiBac({
      nut: null,
      q: buoc0.cauTruyVanCuaA,
      ungVien: nhomTrongBang,
      du,
    }),
  }));

  return {
    dungTaiBuoc0: false,
    dungTaiTran2So: false,
    tranBacChoPhep: buoc0.tranBacChoPhep,
    buoc0,
    pheu,
    cacBangDauBac4,
  };
}

module.exports = {
  chayDuongOngB0Pheu,
  chiaBangDau4So,
};
