// lib/tri-thuc/noi-s5-hoi-dap.js — Dau noi S5 phan vai cau hoi & tach bacDaChungMinh sau co HS_HOI_DAP_PHAN_VAI.
// Khong goi LLM, khong mang, khong dot bien dau vao; mac dinh TATT (off = tra nguyen tham chieu dau vao).
'use strict';

const { ganVaiTroCauHoi, tinhBacDaChungMinh } = require('./phan-vai-cau-hoi');
const { ghiDongBongS5 } = require('./bao-cao-bong-s5-hoi-dap');
const { coBat: coBatSoVong, ghiSoVongHoiDap } = require('./so-vong');

function taoBoDemTrong() {
  return {
    tongLuot: 0,
    luotCoCauHoi: 0,
    tongCauHoi: 0,
    soCaChanBaoSai6So: 0,
    loiBoQua: 0,
    theoVaiTro: {
      KHACH_MUA: 0,
      NHA_CUNG_CAP: 0,
      CHUYEN_VIEN_XNK: 0,
    },
    theoHinhThuc: {
      CHON_1_CHAM: 0,
      CHUP_TEM_NHAN: 0,
      TAI_MSDS_CATALOG: 0,
      NHAP_THONG_SO_SO: 0,
    },
    theoBacDaChungMinh: {
      null: 0,
      2: 0,
      4: 0,
      6: 0,
      8: 0,
    },
    theoKenh: {
      classify: 0,
      suggest: 0,
      khac: 0,
    },
  };
}

let _boDemBong = taoBoDemTrong();

function cheDoHoiDapPhanVai(env = process.env) {
  const raw = String(env?.['HS_HOI_DAP_PHAN_VAI'] || 'off').trim().toLowerCase();
  if (raw === 'on' || raw === 'shadow') return raw;
  return 'off';
}

function datLaiBoDemBongS5() {
  _boDemBong = taoBoDemTrong();
}

function boDemBongS5() {
  return {
    ..._boDemBong,
    theoVaiTro: { ..._boDemBong.theoVaiTro },
    theoHinhThuc: { ..._boDemBong.theoHinhThuc },
    theoBacDaChungMinh: { ..._boDemBong.theoBacDaChungMinh },
    theoKenh: { ..._boDemBong.theoKenh },
  };
}

function chuanHoaResults(phanHoi) {
  if (Array.isArray(phanHoi?.results)) return phanHoi.results;
  if (Array.isArray(phanHoi?.suggestions)) {
    return phanHoi.suggestions.map((s) => {
      const ma = String(s?.hsCode || s?.hs || '').replace(/\D/g, '');
      const hsLevel = s?.hsLevel != null ? Number(s.hsLevel) : (ma.length || null);
      return {
        hs: ma || s?.hsCode || s?.hs || null,
        hsLevel,
        duKien: s?.duKien ?? null,
      };
    });
  }
  return [];
}

function chuanHoaNguCanhS5(phanHoi) {
  return {
    status: phanHoi?.status || null,
    results: chuanHoaResults(phanHoi),
    nextAction: phanHoi?.nextAction || null,
    review: phanHoi?.review || null,
    degraded: phanHoi?.degraded === true,
    crossCheck: phanHoi?.crossCheck || null,
    engine: phanHoi?.engine || null,
    llmError: phanHoi?.llmError || null,
    vetDaKiem: phanHoi?.vetDaKiem || phanHoi?.vetKiemTra || null,
  };
}

function laPhanHoiPhanLoaiHopLe(phanHoi) {
  if (!phanHoi || typeof phanHoi !== 'object' || Array.isArray(phanHoi)) return false;
  if (phanHoi.error || phanHoi.trangThai === 'QUA_GIO') return false;
  return Boolean(
    'status' in phanHoi
    || 'results' in phanHoi
    || 'suggestions' in phanHoi
    || 'nextAction' in phanHoi
  );
}

function coNguyCoBaoSai6So(nguCanh, ketQuaBac) {
  const dauTien = Array.isArray(nguCanh?.results) ? nguCanh.results[0] : null;
  if (!dauTien) return false;
  const soChuSo = String(dauTien.hs || '').replace(/\D/g, '').length;
  const doDai = Number(dauTien.hsLevel || soChuSo || 0);
  if (doDai < 6) return false;
  return ketQuaBac.bacDaChungMinh == null || ketQuaBac.bacDaChungMinh < 6;
}

function ghiDemBong(kenh, nguCanh, ketQuaBac, cauHoiDaGan) {
  _boDemBong.tongLuot += 1;
  const khoaKenh = kenh === 'classify' || kenh === 'suggest' ? kenh : 'khac';
  _boDemBong.theoKenh[khoaKenh] += 1;
  const khoaBac = ketQuaBac.bacDaChungMinh == null ? 'null' : String(ketQuaBac.bacDaChungMinh);
  _boDemBong.theoBacDaChungMinh[khoaBac] = (_boDemBong.theoBacDaChungMinh[khoaBac] || 0) + 1;
  const chanBaoSai6So = coNguyCoBaoSai6So(nguCanh, ketQuaBac);
  if (chanBaoSai6So) {
    _boDemBong.soCaChanBaoSai6So += 1;
  }
  const theoVaiTroLuot = { KHACH_MUA: 0, NHA_CUNG_CAP: 0, CHUYEN_VIEN_XNK: 0 };
  const theoHinhThucLuot = { CHON_1_CHAM: 0, CHUP_TEM_NHAN: 0, TAI_MSDS_CATALOG: 0, NHAP_THONG_SO_SO: 0 };

  let soCauHoi = 0;
  if (Array.isArray(cauHoiDaGan) && cauHoiDaGan.length > 0) {
    soCauHoi = cauHoiDaGan.length;
    _boDemBong.luotCoCauHoi += 1;
    _boDemBong.tongCauHoi += cauHoiDaGan.length;
    for (const q of cauHoiDaGan) {
      if (q?.vaiTroNguoiTraLoi in _boDemBong.theoVaiTro) {
        _boDemBong.theoVaiTro[q.vaiTroNguoiTraLoi] += 1;
        theoVaiTroLuot[q.vaiTroNguoiTraLoi] += 1;
      }
      if (q?.hinhThucThuThap in _boDemBong.theoHinhThuc) {
        _boDemBong.theoHinhThuc[q.hinhThucThuThap] += 1;
        theoHinhThucLuot[q.hinhThucThuThap] += 1;
      }
    }
  }

  return {
    kenh: khoaKenh,
    status: nguCanh?.status || null,
    soCauHoi,
    chanBaoSai6So,
    bacDaChungMinh: ketQuaBac.bacDaChungMinh,
    maChot: ketQuaBac.maChot === true,
    theoVaiTro: theoVaiTroLuot,
    theoHinhThuc: theoHinhThucLuot,
    coLoi: false,
  };
}

/**
 * Gan truong S5 (vaiTroNguoiTraLoi, hinhThucThuThap, canCuCau, bacDaChungMinh, hienThiBatBuoc, maChot)
 * sau co HS_HOI_DAP_PHAN_VAI.
 *   - off:    tra nguyen tham chieu phanHoi
 *   - shadow: tinh toan + ghi dem an danh trong RAM va jsonl (fail-open), tra nguyen tham chieu phanHoi
 *   - on:     tra ban sao phanHoi da gan day du truong S5 (khong dot bien object goc)
 */
function ganHoiDapPhanVai(phanHoi, tuyChon = {}) {
  const opt = tuyChon && typeof tuyChon === 'object' ? tuyChon : {};
  const cheDo = cheDoHoiDapPhanVai(opt.env);
  const batSoVong = coBatSoVong(opt.env);
  if (cheDo === 'off' && !batSoVong) return phanHoi;
  if (!laPhanHoiPhanLoaiHopLe(phanHoi)) return phanHoi;

  try {
    const nguCanh = chuanHoaNguCanhS5(phanHoi);
    const ketQuaBac = tinhBacDaChungMinh(nguCanh);
    const dsCauGoc = Array.isArray(phanHoi?.nextAction?.questions) ? phanHoi.nextAction.questions : null;
    const cauHoiDaGan = dsCauGoc ? dsCauGoc.map((q) => ganVaiTroCauHoi(q, nguCanh)) : null;

    if (batSoVong && opt.khongGhiTep !== true) {
      ghiSoVongHoiDap({
        duong: opt.duong || (opt.kenh === 'suggest' ? '/api/suggest' : '/api/classify'),
        kenh: opt.kenh,
        phanHoi,
        cauHoiDaGan,
        ketQuaBac,
        moTa: opt.moTa,
        daTraLoi: opt.daTraLoi,
        env: opt.env,
        tepSoVong: opt.tepSoVong,
      });
    }

    if (cheDo === 'off') return phanHoi;

    if (cheDo === 'shadow') {
      const dong = ghiDemBong(opt.kenh, nguCanh, ketQuaBac, cauHoiDaGan);
      if (opt.khongGhiTep !== true) {
        ghiDongBongS5(dong, { tepShadow: opt.tepShadow || null });
      }
      return phanHoi;
    }

    const banSao = {
      ...phanHoi,
      bacDaChungMinh: ketQuaBac.bacDaChungMinh,
      hienThiBatBuoc: ketQuaBac.hienThiBatBuoc,
      maChot: ketQuaBac.maChot,
      ...(phanHoi.trangThaiPhapLy ? {} : { trangThaiPhapLy: ketQuaBac.trangThaiPhapLy }),
    };

    if (cauHoiDaGan) {
      banSao.nextAction = {
        ...phanHoi.nextAction,
        questions: cauHoiDaGan,
      };
    }

    return banSao;
  } catch {
    if (cheDo === 'shadow') {
      _boDemBong.loiBoQua += 1;
      if (opt.khongGhiTep !== true) {
        ghiDongBongS5({ kenh: opt.kenh, status: phanHoi?.status || null, coLoi: true }, { tepShadow: opt.tepShadow || null });
      }
    }
    return phanHoi;
  }
}

module.exports = {
  cheDoHoiDapPhanVai,
  ganHoiDapPhanVai,
  boDemBongS5,
  datLaiBoDemBongS5,
  chuanHoaNguCanhS5,
};
