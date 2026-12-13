// lib/cloudflare/so-bong-5-dao.js — Tich san so bong 5 dao Cloudflare ve S5 (thu-nhan-ca-chot) va Ngu dem (ngu-dem).
// Thuan tat dinh, ngoai tuyen: 0 LLM, 0 mang, 0 ghi de ket luan M-82.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');
const { cheThongTin } = require('../tri-thuc/ghim-toa-do');
const { thuNhanCaDaSoat } = require('../tri-thuc/thu-nhan-ca-chot');
const { chayNguDem, kiemBatBienNguDem } = require('../tri-thuc/ngu-dem');

const TEN_TEP_HANG_CHO_BONG = 'hang-cho-bong-5-dao.jsonl';

/**
 * Che PII mo rong cho ban ghi so bong 5 dao: boc cheThongTin (IP noi bo, SDT, email, MST)
 * va che them so to khai hai quan 11-12 chu so.
 */
function cheThongTinBong5Dao(s) {
  return cheThongTin(s).replace(/\b\d{11,12}\b/g, '[DA_CHE_SO_TK]');
}

/**
 * Nap mot lo ca da soat (co maHsChot, canCuCau, vetKiemTra) qua S5 thuNhanCaDaSoat -> chayNguDem
 * va kiem cong bat bien kiemBatBienNguDem (lop: "BO_TRO", nguon: "ngu-dem:...", 0 ghi de M-82).
 */
async function napLoCaDaSoatQuaNguDem(dsCaDaSoat = [], tuyChon = {}) {
  const ds = Array.isArray(dsCaDaSoat) ? dsCaDaSoat : [];
  const daNhan = [];
  const biTuChoi = [];

  for (const ca of ds) {
    const kq = thuNhanCaDaSoat(ca, tuyChon);
    if (kq.vaoHangChoNguDem) daNhan.push(kq);
    else biTuChoi.push({ id: ca?.id ?? null, ...kq });
  }

  const batBienS5 = kiemBatBienNguDem({
    boSung: daNhan.map((x) => x.banBoSungDuKien),
    thuMucLuat: tuyChon.thuMucLuat,
  });
  if (!batBienS5.hopLe || batBienS5.soGhiDeKetLuan !== 0) {
    throw new Error(
      `VI_PHAM_BAT_BIEN_SO_BONG_S5: soGhiDeKetLuan=${batBienS5.soGhiDeKetLuan}; ${(batBienS5.viPham || []).join('; ')}`,
    );
  }

  const ketQuaNguDem = await chayNguDem({
    danhSach: daNhan.map((x) => x.mucHangCho),
    ...tuyChon,
  });

  const batBienNguDem = ketQuaNguDem?.batBien;
  if (!batBienNguDem?.hopLe || batBienNguDem.soGhiDeKetLuan !== 0) {
    throw new Error(
      `VI_PHAM_BAT_BIEN_NGU_DEM_SO_BONG: soGhiDeKetLuan=${batBienNguDem?.soGhiDeKetLuan ?? 'null'}`,
    );
  }

  return {
    daNhan,
    biTuChoi,
    ketQuaNguDem,
    batBien: {
      hopLe: true,
      soGhiDeKetLuan: 0,
      viPham: [],
    },
  };
}

/**
 * Phan loai lo ban ghi so bong 5 dao thanh 2 luong tach biet:
 *  - Ca co chung cu du chuan (maHsChot, canCuCau, vetKiemTra) va khong SAI_LECH_RO:
 *    di qua thuNhanCaDaSoat -> napLoCaDaSoatQuaNguDem (BO_TRO, 0 ghi de ketLuan M-82).
 *  - Ca lech ro (SAI_LECH_RO) hoac thieu/truot chung cu:
 *    che PII qua cheThongTinBong5Dao, ghi vao dataPath('tri-thuc/hang-cho-bong-5-dao.jsonl'),
 *    va dua vao hangChoSoat qua chayNguDem.
 */
async function phanLoaiVaNapSoBong5Dao(dsBanGhi = [], tuyChon = {}) {
  const ds = Array.isArray(dsBanGhi) ? dsBanGhi : [];
  const ngay = tuyChon.ngay || new Date().toISOString().slice(0, 10);
  const tepHangCho = tuyChon.tepHangCho || dataPath('tri-thuc', TEN_TEP_HANG_CHO_BONG);

  const dsUngVienCoChungCu = [];
  const hangChoBong = [];

  for (let idx = 0; idx < ds.length; idx += 1) {
    const r = ds[idx];
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id || `bong-${idx + 1}`).trim();
    const tenGoc = String(r.tenHang ?? r.moTaHang ?? r.tenTruyVan ?? r.ten ?? '')
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim();
    const tenHang = cheThongTinBong5Dao(tenGoc);

    const coDuChungCu = Boolean(
      r.ketQuaDoiChung !== 'SAI_LECH_RO'
      && r.maHsChot
      && Array.isArray(r.canCuCau) && r.canCuCau.length > 0
      && r.vetKiemTra,
    );

    if (coDuChungCu) {
      const caChuan = {
        id,
        tenHang,
        maHsChot: r.maHsChot,
        canCuCau: r.canCuCau,
        vetKiemTra: r.vetKiemTra,
        ...(r.vaiTroNguoiChot ? { vaiTroNguoiChot: r.vaiTroNguoiChot } : {}),
      };
      const thuS5 = thuNhanCaDaSoat(caChuan, tuyChon);
      if (thuS5.vaoHangChoNguDem) {
        dsUngVienCoChungCu.push(caChuan);
        continue;
      }
      hangChoBong.push({
        id,
        tenHang,
        ...(r.pathname ? { pathname: String(r.pathname) } : {}),
        ...(r.banDuLieu ? { banDuLieu: String(r.banDuLieu) } : {}),
        ketQuaDoiChung: r.ketQuaDoiChung || 'CHUA_CO_DAP_AN_ORIGIN',
        lyDoHangCho: 'THIEU_HOAC_SAI_CHUNG_CU',
        lyDoTuChoi: thuS5.lyDoTuChoi,
        ...(r.maHsOrigin ? { maHsOrigin: String(r.maHsOrigin).replace(/\D/g, '') } : {}),
        ...(r.ma4Origin ? { ma4Origin: String(r.ma4Origin).replace(/\D/g, '').slice(0, 4) } : {}),
        ...(Array.isArray(r.top5) ? { top5: r.top5.slice(0, 5) } : {}),
        ngay,
      });
      continue;
    }

    const lyDoHangCho = r.ketQuaDoiChung === 'SAI_LECH_RO'
      ? 'SAI_LECH_RO'
      : 'THIEU_CHUNG_CU_KIEM_VET';
    hangChoBong.push({
      id,
      tenHang,
      ...(r.pathname ? { pathname: String(r.pathname) } : {}),
      ...(r.banDuLieu ? { banDuLieu: String(r.banDuLieu) } : {}),
      ketQuaDoiChung: r.ketQuaDoiChung || 'CHUA_CO_DAP_AN_ORIGIN',
      lyDoHangCho,
      ...(r.maHsOrigin ? { maHsOrigin: String(r.maHsOrigin).replace(/\D/g, '') } : {}),
      ...(r.ma4Origin ? { ma4Origin: String(r.ma4Origin).replace(/\D/g, '').slice(0, 4) } : {}),
      ...(Array.isArray(r.top5) ? { top5: r.top5.slice(0, 5) } : {}),
      ngay,
    });
  }

  const loNguDem = await napLoCaDaSoatQuaNguDem(dsUngVienCoChungCu, tuyChon);

  let tepDaGhi = null;
  if (hangChoBong.length > 0 && tuyChon.ghiTep !== false) {
    fs.mkdirSync(path.dirname(tepHangCho), { recursive: true });
    const lines = hangChoBong.map((x) => JSON.stringify(x)).join('\n') + '\n';
    if (tuyChon.cheDoGhi === 'overwrite') fs.writeFileSync(tepHangCho, lines, 'utf8');
    else fs.appendFileSync(tepHangCho, lines, 'utf8');
    tepDaGhi = tepHangCho;
  }

  let hangChoSoat = [];
  if (hangChoBong.length > 0 && tuyChon.chayNguDemHangCho !== false) {
    const dsCho = hangChoBong
      .filter((x) => x.tenHang.length >= 2)
      .map((x) => ({
        id: x.id,
        tenHang: x.tenHang,
        ...(x.maHsOrigin ? { goiYChuyenGia: x.maHsOrigin } : {}),
      }));
    if (dsCho.length > 0) {
      const kqCho = await chayNguDem({
        danhSach: dsCho,
        ...tuyChon,
      });
      hangChoSoat = kqCho.hangCho || [];
    }
  }

  return {
    tomTat: {
      tongBanGhi: ds.length,
      soChoVaoNguDem: loNguDem.daNhan.length,
      soHangChoBong: hangChoBong.length,
      soChotBoSungNguDem: loNguDem.ketQuaNguDem.boSung.length,
      soHangChoSoat: hangChoSoat.length,
      soGhiDeKetLuan: 0,
    },
    choVaoNguDem: loNguDem.daNhan,
    ketQuaNguDem: loNguDem.ketQuaNguDem,
    batBien: loNguDem.batBien,
    hangChoBong,
    hangChoSoat,
    tepHangCho: tepDaGhi,
  };
}

module.exports = {
  cheThongTinBong5Dao,
  napLoCaDaSoatQuaNguDem,
  phanLoaiVaNapSoBong5Dao,
};
