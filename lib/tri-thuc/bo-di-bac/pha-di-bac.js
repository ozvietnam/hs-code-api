// lib/tri-thuc/bo-di-bac/pha-di-bac.js — Pha 5..7 và hàm điều phối diBacPhanLoai (đi bậc 4 -> 6 -> :tdN -> 8, Cửa C, Hướng F, S4, S6).
'use strict';

const { goiBac, coGoiBac2Chuong } = require('../goi-bac');
const { chuanMaChuong } = require('../ho-so-doc');
const { chu, ghim } = require('../ghim-toa-do');
const { kiemVet } = require('../kiem-vet');
const { chuanMaBieu } = require('../bac-bieu');
const { kiemKhungChuong98 } = require('../dinh-tuyen-loai-khac');
const {
  PHIEN_BAN_H4, SO_BUOC_TOI_DA, TRANG_THAI_H4, lamSachPhanTram, chuanHoaCauHoiBuoc0,
} = require('./nen-tang');
const {
  bacCuaNut, layTrichBac4, layTrichBuocDuoi, xayVetDayDuTuMa, dungCauHoiTuGoi, trichCanhBaoDiemMoHo, kiemNeoVaChuong98, chuanTranGopBacCay,
} = require('./cay-va-vet');
const {
  traDoiChieuTienLeCuoi, anhXaHopDongKetQua, goiTrongSoRuiRoS4, goiBaoVeS6,
} = require('./tien-le-va-hop-dong');
const { chayPhaCuaVao } = require('./pha-cua-vao');
const { chayDauBangBac4 } = require('./dau-bang-bac-4');

function dungCauHoiTuGoiBac2(goi2, cuaA) {
  const moHo = (Array.isArray(goi2?.diemMoHoChuong) ? goi2.diemMoHoChuong : [])
    .map((m, i) => {
      const noiDung = String(m?.hoiKhach || m?.van || '').trim();
      if (!noiDung) return null;
      return {
        khoa: `moHo_chuong_${m.id || i + 1}`,
        noiDung: lamSachPhanTram(noiDung),
        canCuCau: Object.keys(m.luat || {}).filter((id) => chu(id) != null).slice(0, 3).map((idCau) => ({ idCau })),
      };
    })
    .filter(Boolean)
    .slice(0, 2);
  if (moHo.length) return moHo;
  const luaChon = Array.isArray(goi2?.luaChon) ? goi2.luaChon : [];
  if (cuaA?.hoiKhach?.cauHoi?.length && Number(cuaA.hoiKhach.bac) <= 2) {
    return cuaA.hoiKhach.cauHoi.slice(0, 2).map((noiDung, i) => ({
      khoa: `cuaA_bac2_${i + 1}`,
      noiDung: lamSachPhanTram(noiDung),
      luaChon: luaChon.map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
      canCuCau: luaChon.filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
    }));
  }
  const tenNhanh = luaChon
    .slice(0, 6)
    .map((l) => `${l.ma || l.id} (${String(l.chu || '').slice(0, 50)})`)
    .join('; ');
  return [{
    khoa: 'chon_chuong_2_so',
    noiDung: lamSachPhanTram(`Cần xác nhận hàng thuộc Chương 2 số nào: ${tenNhanh}?`),
    luaChon: luaChon.map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
    canCuCau: luaChon.filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
  }];
}

/**
 * Thực thi bộ đi bậc H4 đầy đủ: B0 (S1) -> S2 -> Cửa A -> (Bậc 2 nếu bật cờ) -> Bậc 4 -> Bậc 6..8 (:tdN) -> Cửa C (kiemVet + 1 vòng sửa) -> Tiền lệ (F) + S4 + S6.
 * @param {object} dauVao
 * @param {object} [opts]
 */
async function diBacPhanLoai(dauVao = {}, opts = {}) {
  const cuaVao = await chayPhaCuaVao(dauVao, opts);
  if (cuaVao.ketQuaSom) return cuaVao.ketQuaSom;
  const {
    tenHang, moTa, goiDu, maxSuaVet, chonBuoc, laBoChonTuyBien, s5, phanVai,
    dungPheu7Kenh, dauBangBac4, gopBacCay, phanNhom6DauVao, nhom4DauVao, cheDoBac, truyVan,
    ketQuaCongB0, pheu, duKienNoiBo, ketQuaS2, nhom4TuS2, dauVaoBuoc, cuaA, loc98Dau, ketQuaTuChungMinh,
    batCg2, laBoPhanCg2, mayChuCg2,
  } = cuaVao.ctx;
  const tranGopBac = chuanTranGopBacCay(gopBacCay);
  let ungVien4 = cuaVao.ctx.ungVien4;

  // 5. Đi từng bậc (tùy chọn Bậc 2 khi HS_GOI_BAC_2_CHUONG bật) -> 4 -> 6 -> :tdN -> 8 qua goiBac + chonBuoc
  const vet = [];
  const nhatKyGoi = [];
  const dsGoiDaQua = [];
  const ghiGoiDaQua = (g) => {
    if (g && typeof g === 'object' && !g.loi && !dsGoiDaQua.includes(g)) dsGoiDaQua.push(g);
  };
  let dungHoi = null;
  let loiHeThong = null;
  let goiCuoi = null;
  let nutHienTai = null;

  const canBoChuong = opts.goiBac2Chuong !== false && coGoiBac2Chuong();
  const ungVienChuong = [...new Set(
    (ungVien4 || []).map((m) => String(m || '').slice(0, 2)).filter((cc) => /^\d{2}$/.test(cc)),
  )];
  if (canBoChuong && cheDoBac !== 'T3' && !nhom4DauVao && !nhom4TuS2 && ungVienChuong.length >= 2) {
    const goi2 = goiBac({ ungVienChuong, q: truyVan, du: goiDu });
    if (!goi2.loi) {
      goiCuoi = goi2;
      ghiGoiDaQua(goi2);
      const chon2 = await chonBuoc(goi2, {
        buoc: 0,
        bac: 2,
        dauVao: dauVaoBuoc,
        cuaA,
        vetHienTai: vet,
      });
      let ccChon = null;
      if (chon2 && chon2.quyetDinh === 'CHON') {
        if (chon2.chonChuong) {
          ccChon = chuanMaChuong(chon2.chonChuong);
        } else if (typeof chon2.chon === 'string' && (/^chuong:\d{1,2}$/.test(chon2.chon.trim()) || /^\d{1,2}$/.test(chon2.chon.trim()))) {
          ccChon = chuanMaChuong(chon2.chon.trim());
        }
      }
      const laRoiMacDinhBoChonCu = !laBoChonTuyBien
        && chon2?.quyetDinh === 'DUNG_HOI'
        && chon2?.thieu?.[0] === 'du_kien_phan_nhanh_duoi_';

      if (ccChon && ungVienChuong.includes(ccChon)) {
        const idCh = `chuong:${ccChon}`;
        const trichHopLe = (Array.isArray(chon2.trich) ? chon2.trich : [])
          .filter((t) => t && t.id && t.cau && ghim(t.id, t.cau).ok)
          .map((t) => ({ id: String(t.id).trim(), cau: String(t.cau) }));
        const trich2 = trichHopLe.length
          ? trichHopLe
          : (chu(idCh) != null ? [{ id: idCh, cau: chu(idCh) }] : []);
        vet.push({ bac: 2, chon: idCh, trich: trich2 });
        nhatKyGoi.push({
          buoc: 0,
          bac: '2 số',
          nut: null,
          kichThuoc: goi2.kichThuoc,
          soLuaChon: (goi2.luaChon || []).length,
          quyetDinh: 'CHON',
          chon: idCh,
        });
        const ungVienLoc = ungVien4.filter((m) => String(m).slice(0, 2) === ccChon);
        if (ungVienLoc.length > 0) ungVien4 = ungVienLoc;
      } else if (chon2 && chon2.quyetDinh === 'DUNG_HOI' && !laRoiMacDinhBoChonCu && (Array.isArray(chon2.cauHoi) || chon2.quyetDinh === 'DUNG_HOI')) {
        nhatKyGoi.push({
          buoc: 0,
          bac: '2 số',
          nut: null,
          kichThuoc: goi2.kichThuoc,
          soLuaChon: (goi2.luaChon || []).length,
          quyetDinh: 'DUNG_HOI',
          chon: null,
        });
        dungHoi = {
          cauHoi: phanVai(
            Array.isArray(chon2.cauHoi) && chon2.cauHoi.length
              ? chon2.cauHoi
              : dungCauHoiTuGoiBac2(goi2, cuaA),
          ),
          thieu: Array.isArray(chon2.thieu) && chon2.thieu.length ? chon2.thieu : ['xac_nhan_chuong_2_so'],
          lyDo: chon2.lyDo || 'Dừng hỏi ở bậc 2 số.',
        };
      } else {
        nhatKyGoi.push({
          buoc: 0,
          bac: '2 số',
          nut: null,
          kichThuoc: goi2.kichThuoc,
          soLuaChon: (goi2.luaChon || []).length,
          quyetDinh: 'BO_QUA',
          chon: null,
        });
      }
    }
  }

  if (!dungHoi && !loiHeThong) {
    if (cheDoBac === 'T3') {
    const vetTienTo = xayVetDayDuTuMa(phanNhom6DauVao);
    if (!vetTienTo.length) {
      loiHeThong = `Phân nhóm đầu vào bieu:${phanNhom6DauVao} không tồn tại trong Biểu thuế.`;
    } else {
      for (const b of vetTienTo) vet.push(b);
      nutHienTai = `bieu:${phanNhom6DauVao}`;
    }
  } else if ((dungPheu7Kenh || dauBangBac4) && ungVien4.length > 5) {
    ({ dungHoi, loiHeThong, goiCuoi, nutHienTai } = await chayDauBangBac4({
      ungVien4, truyVan, goiDu, chonBuoc, dauVao, dauVaoBuoc, tenHang, moTa,
      cuaA, nhom4DauVao, nhom4TuS2, laBoChonTuyBien, phanVai, vet, nhatKyGoi,
    }));
    ghiGoiDaQua(goiCuoi);
  } else {
    const goi4 = goiBac({
      ungVien: ungVien4,
      q: truyVan,
      du: goiDu,
      ...(batCg2 && laBoPhanCg2 ? { laBoPhan: true } : {}),
    });
    if (goi4.loi) {
      loiHeThong = `goiBac bậc 4 lỗi: ${goi4.loi.join('; ')}`;
    } else {
      goiCuoi = goi4;
      ghiGoiDaQua(goi4);
      const chon4 = await chonBuoc(goi4, {
        buoc: 1,
        bac: 4,
        dauVao: dauVaoBuoc,
        cuaA,
        nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
        vetHienTai: vet,
      });
      nhatKyGoi.push({
        buoc: 1,
        bac: '4 số',
        nut: null,
        kichThuoc: goi4.kichThuoc,
        soLuaChon: (goi4.luaChon || []).length,
        quyetDinh: chon4?.quyetDinh || 'DUNG_HOI',
        chon: chon4?.chon || null,
      });

      if (!chon4 || chon4.quyetDinh !== 'CHON' || !chon4.chon) {
        dungHoi = {
          cauHoi: phanVai(chon4?.cauHoi || dungCauHoiTuGoi(goi4, '', cuaA)),
          thieu: chon4?.thieu || ['xac_nhan_nhom_4_so'],
          lyDo: chon4?.lyDo || 'Dừng hỏi ở bậc 4 số.',
        };
      } else {
        // Kiểm neo bậc 4 & hàng rào Chương 98 ngay khi bộ chọn trả lựa chọn
        const kiem4 = kiemNeoVaChuong98([{ chon: chon4.chon }], {
          ungVien4,
          nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
          hoiChuong98: dauVao.hoiChuong98 === true,
          query: `${tenHang} ${moTa}`.trim(),
        });
        if (!kiem4.ok) {
          loiHeThong = kiem4.lyDo;
        } else {
          const trich4 = Array.isArray(chon4.trich) && chon4.trich.length
            ? chon4.trich
            : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(chon4.chon)));
          vet.push({ bac: 4, chon: chon4.chon, trich: trich4 });
          nutHienTai = chon4.chon;
        }
      }
    }
  }
  }

  // Trần bậc 4 của cổng bản chất S1b: bắt buộc dừng ở bậc 4, giữ nguyên vết bậc 4 đã chọn, không đi sâu 6 -> 8
  // Trần 2 đi cùng nhánh này: đã qua bảng đấu bậc 4 thì dừng ở bậc 4, không đi sâu hơn.
  if (
    dungPheu7Kenh
    && !dungHoi
    && !loiHeThong
    && nutHienTai
    && ketQuaCongB0
    && (ketQuaCongB0.tranBacChoPhep === 4 || ketQuaCongB0.tranBacChoPhep === 2)
  ) {
    const goi4Con = goiBac({ nut: nutHienTai, q: truyVan, du: goiDu });
    if (goi4Con.loi) {
      loiHeThong = `goiBac(${nutHienTai}) lỗi: ${goi4Con.loi.join('; ')}`;
    } else {
      goiCuoi = goi4Con;
      ghiGoiDaQua(goi4Con);
      const cauHoiNhanhCon = !goi4Con.la && Array.isArray(goi4Con.luaChon) && goi4Con.luaChon.length
        ? dungCauHoiTuGoi(goi4Con, '', cuaA)
        : [];
      const cauHoiB0 = chuanHoaCauHoiBuoc0(ketQuaCongB0);
      const daNoiDung = new Set();
      const dsCauKetHop = [];
      for (const c of [...cauHoiNhanhCon, ...cauHoiB0]) {
        const txt = String(c?.noiDung || '').trim();
        if (!txt || daNoiDung.has(txt)) continue;
        daNoiDung.add(txt);
        dsCauKetHop.push(c);
      }
      dungHoi = {
        cauHoi: phanVai(dsCauKetHop),
        thieu: ['vuot_tran_bac_4_buoc_0'],
        lyDo: 'DUNG_TRAN_4_SO_BUOC_0',
      };
    }
  }

  // Vòng lặp đi sâu dưới bậc 4 (4 -> 6 -> :tdN -> 8)
  let demBuoc = 0;
  while (!dungHoi && !loiHeThong && nutHienTai && demBuoc < SO_BUOC_TOI_DA) {
    demBuoc += 1;
    const goi = goiBac({ nut: nutHienTai, q: truyVan, du: goiDu });
    if (goi.loi) {
      // Lỗi nút không tồn tại -> hạ cấp CHUA_DU_CAN_CU / NEEDS_EXPERT (tuyệt đối không trả NEED_FACTS rỗng câu hỏi)
      loiHeThong = `goiBac(${nutHienTai}) lỗi: ${goi.loi.join('; ')}`;
      break;
    }
    goiCuoi = goi;
    ghiGoiDaQua(goi);
    if (goi.la === true || !goi.luaChon || goi.luaChon.length === 0) {
      nhatKyGoi.push({
        buoc: nhatKyGoi.length + 1,
        bac: goi.bac,
        nut: goi.nut,
        kichThuoc: goi.kichThuoc,
        soLuaChon: 0,
        quyetDinh: 'NUT_LA',
        chon: nutHienTai,
      });
      break;
    }

    const tuyChonCauCay = {
      ...(tranGopBac >= 2 ? { gopBacCay: tranGopBac } : {}),
      ...(opts.loiThoatCayBieu ? { loiThoatCayBieu: true } : {}),
    };
    const qBuoc = await chonBuoc(goi, {
      buoc: nhatKyGoi.length + 1,
      bac: bacCuaNut(nutHienTai),
      nutHienTai,
      dauVao: dauVaoBuoc,
      cuaA,
      vetHienTai: vet,
      ...tuyChonCauCay,
    });
    nhatKyGoi.push({
      buoc: nhatKyGoi.length + 1,
      bac: goi.bac,
      nut: goi.nut,
      kichThuoc: goi.kichThuoc,
      soLuaChon: goi.luaChon.length,
      quyetDinh: qBuoc?.quyetDinh || 'DUNG_HOI',
      chon: qBuoc?.chon || null,
    });

    if (!qBuoc || qBuoc.quyetDinh === 'KET_THUC') break;
    if (qBuoc.quyetDinh !== 'CHON' || !qBuoc.chon) {
      const dsCau = phanVai(qBuoc?.cauHoi || dungCauHoiTuGoi(goi, '', cuaA, tuyChonCauCay));
      let ungVienConSong = null;
      if (tranGopBac >= 2 && Array.isArray(dsCau)) {
        const qCay = dsCau.find((c) => {
          if (!c || !String(c.khoa || '').startsWith('chon_duoi_bieu_') || !Array.isArray(c.luaChon)) return false;
          const nh = c.luaChon.filter((o) => !(o && o.phuDinhNhanh === true));
          return nh.length >= 2 && nh.every((o) => Array.isArray(o?.giu) && o.giu.length);
        });
        if (qCay) {
          ungVienConSong = qCay.luaChon
            .filter((o) => !(o && o.phuDinhNhanh === true))
            .map((o) => chuanMaBieu(o.value))
            .filter(Boolean);
        }
      }
      dungHoi = {
        cauHoi: dsCau,
        thieu: qBuoc?.thieu || [`du_kien_duoi_${chuanMaBieu(nutHienTai)}`],
        lyDo: qBuoc?.lyDo || `Dừng hỏi dưới nút ${nutHienTai}.`,
        ...(ungVienConSong && ungVienConSong.length ? { ungVienConSong } : {}),
      };
      break;
    }

    const chonTiep = qBuoc.chon;
    const maTiep = chuanMaBieu(chonTiep);
    if (!maTiep || kiemKhungChuong98([maTiep.replace(/:td\d+/g, '')], { query: `${tenHang} ${moTa}`.trim(), hoiChuong98: dauVao.hoiChuong98 === true }).removed > 0) {
      loiHeThong = `Lựa chọn ${chonTiep} vi phạm hàng rào Chương 98 hoặc không phải nút biểu hợp lệ.`;
      break;
    }
    const trichBuoc = Array.isArray(qBuoc.trich) && qBuoc.trich.length
      ? qBuoc.trich
      : (laBoChonTuyBien ? [] : layTrichBuocDuoi(chonTiep));
    vet.push({ bac: bacCuaNut(chonTiep), chon: chonTiep, trich: trichBuoc });
    nutHienTai = chonTiep;
  }

  // 6. Cổng Cửa C (kiemVet) + tối đa 1 vòng sửa vết (có kiểm chặt neo bậc & Chương 98 trên vết đã sửa!)
  const tuyChonVetCg2 = (batCg2 && laBoPhanCg2)
    ? { laBoPhan: true, ...(mayChuCg2 ? { mayChu: mayChuCg2 } : {}) }
    : {};
  const vetBac2 = vet.filter((v) => v.bac === 2);
  let vetBieu = vet.filter((v) => v.bac !== 2);
  let vetCuoi = vet;
  let kv = vetBieu.length > 0 ? kiemVet({ vet: vetBieu, ...tuyChonVetCg2 }) : null;
  let soLanSuaVet = 0;

  while (!loiHeThong && kv && kv.dat !== true && soLanSuaVet < maxSuaVet && laBoChonTuyBien) {
    soLanSuaVet += 1;
    const phanHoiSua = await chonBuoc(goiCuoi, {
      cheDo: 'SUA_VET',
      lanSua: soLanSuaVet,
      dauVao: dauVaoBuoc,
      cuaA,
      vetHienTai: vetBieu,
      ketQuaKiemVet: kv,
    });
    if (phanHoiSua && Array.isArray(phanHoiSua.vet) && phanHoiSua.vet.length > 0) {
      const vetBieuSua = phanHoiSua.vet.filter((v) => v?.bac !== 2);
      const kiemSua = kiemNeoVaChuong98(vetBieuSua, {
        ungVien4,
        nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
        phanNhom6DauVao: phanNhom6DauVao || null,
        hoiChuong98: dauVao.hoiChuong98 === true,
        query: `${tenHang} ${moTa}`.trim(),
      });
      if (!kiemSua.ok) {
        loiHeThong = kiemSua.lyDo;
        break;
      }
      vetBieu = vetBieuSua;
      vetCuoi = [...vetBac2, ...vetBieu];
      kv = vetBieu.length > 0 ? kiemVet({ vet: vetBieu, ...tuyChonVetCg2 }) : null;
    } else {
      break;
    }
  }

  // Kiểm chốt neo bậc & hàng rào Chương 98 trên vetBieu trước khi kết luận
  if (!loiHeThong && vetBieu.length > 0) {
    const kiemChot = kiemNeoVaChuong98(vetBieu, {
      ungVien4,
      nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
      phanNhom6DauVao: phanNhom6DauVao || null,
      hoiChuong98: dauVao.hoiChuong98 === true,
      query: `${tenHang} ${moTa}`.trim(),
    });
    if (!kiemChot.ok) loiHeThong = kiemChot.lyDo;
  }

  // 7. Kết luận trạng thái, bậc đã chứng minh, đối chiếu tiền lệ (F), rủi ro (S4), gói bảo vệ (S6)
  ghiGoiDaQua(goiCuoi);
  const canhBaoRanhGioi = trichCanhBaoDiemMoHo(dsGoiDaQua);
  const nutCuoi = vetBieu.length ? vetBieu[vetBieu.length - 1].chon : null;
  const maCuoi = chuanMaBieu(nutCuoi);
  const daToiLa8 = Boolean(maCuoi && /^\d{8}$/.test(maCuoi));

  if (dungHoi && !loiHeThong) {
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      maChot: null,
      vet: vetBieu,
      ketQuaKiemVet: kv,
      cauHoi: dungHoi.cauHoi,
      lyDoDung: dungHoi.lyDo,
      s5,
    });
    return lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      lyDoDung: dungHoi.lyDo,
      canFallbackDongCoCu: false,
      daChot: false,
      maChot: null,
      nutHienTai,
      bacDaChungMinh: hopDong.bacDaChungMinh,
      cauHoi: dungHoi.cauHoi,
      thieu: dungHoi.thieu,
      ...(canhBaoRanhGioi.length ? { canhBaoRanhGioi } : {}),
      ...(dungHoi.ungVienConSong ? { ungVienConSong: dungHoi.ungVienConSong } : {}),
      ...(ketQuaCongB0 ? { ketQuaCongB0 } : {}),
      ...(pheu ? { ketQuaPheu: pheu } : {}),
      vet: vetCuoi,
      kiemVet: kv,
      soLanSuaVet,
      hangRaoChuong98: loc98Dau,
      ...(ketQuaTuChungMinh ? { ketQuaTuChungMinh } : {}),
      nhatKyGoi,
      hopDongKetQua: hopDong,
    });
  }

  if (loiHeThong || !daToiLa8 || !kv || kv.dat !== true) {
    const lyDo = loiHeThong
      || (!daToiLa8
        ? `Chưa đi tới mã lá 8 số (đang dừng ở ${nutCuoi || 'trống'}).`
        : `Không đạt cổng kiểm vết Cửa C (${Object.keys(kv.goiY || {}).join(', ') || 'sai trích dẫn'}).`);
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      maChot: null,
      vet: loiHeThong ? [] : vetBieu,
      ketQuaKiemVet: loiHeThong ? null : kv,
      reviewNeeded: true,
      reviewReasons: [lyDo],
      lyDoDung: lyDo,
      s5,
    });
    return lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      lyDoDung: lyDo,
      canFallbackDongCoCu: false,
      daChot: false,
      maChot: null,
      maDeXuatChuaDatVet: !loiHeThong && daToiLa8 ? maCuoi : null,
      bacDaChungMinh: hopDong.bacDaChungMinh,
      cauHoi: [],
      ...(canhBaoRanhGioi.length ? { canhBaoRanhGioi } : {}),
      vet: vetCuoi,
      kiemVet: kv,
      soLanSuaVet,
      hangRaoChuong98: loc98Dau,
      ...(ketQuaTuChungMinh ? { ketQuaTuChungMinh } : {}),
      nhatKyGoi,
      hopDongKetQua: hopDong,
    });
  }

  // Đạt trọn vẹn 8 số + kiemVet.dat === true -> Hướng F tiền lệ + S4 (trước hopDong để hạ REVIEW khi rủi ro cao) + S6 (sau hopDong)
  const doiChieuTienLe = traDoiChieuTienLeCuoi(maCuoi, dauVao, opts);
  let reviewNeeded = doiChieuTienLe.reviewNeeded === true;
  const reviewReasons = doiChieuTienLe.canhBao ? [doiChieuTienLe.canhBao] : [];

  const ruiRoHaiQuan = opts.kemRuiRo !== false
    ? await goiTrongSoRuiRoS4(maCuoi, { dauVao, duKien: duKienNoiBo, goiCuoi, tuyChonS4: opts.tuyChonS4 })
    : null;
  if (ruiRoHaiQuan?.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT') {
    reviewNeeded = true;
    reviewReasons.push(ruiRoHaiQuan.loiKhuyenNghiepVu || 'Ma trận rủi ro S4 yêu cầu soát lại, không tự chốt.');
  }

  const hopDong = anhXaHopDongKetQua({
    trangThai: TRANG_THAI_H4.CHOT,
    maChot: maCuoi,
    vet: vetBieu,
    ketQuaKiemVet: kv,
    reviewNeeded,
    reviewReasons,
    giaDinh: [],
    s5,
  });

  const goiBaoVe = opts.kemGoiBaoVe === true
    ? goiBaoVeS6(maCuoi, { dauVao, duKien: duKienNoiBo, hopDong, kv, vet: vetCuoi, reviewNeeded: hopDong.review.needed })
    : null;

  return lamSachPhanTram({
    phienBan: PHIEN_BAN_H4,
    cheDoBac,
    nguonQuyetDinh: laBoChonTuyBien ? 'BO_DI_BAC_LLM_DA_KIEM_VET' : 'BO_DI_BAC_TAT_DINH_DA_KIEM_VET',
    trangThai: TRANG_THAI_H4.CHOT,
    canFallbackDongCoCu: false,
    daChot: hopDong.daChot,
    maChot: maCuoi,
    bacDaChungMinh: hopDong.bacDaChungMinh,
    giaDinh: [],
    cauHoi: [],
    ...(canhBaoRanhGioi.length ? { canhBaoRanhGioi } : {}),
    vet: vetCuoi,
    kiemVet: kv,
    soLanSuaVet,
    doiChieuTienLe,
    ruiRoHaiQuan,
    goiBaoVe,
    ...(ketQuaS2 ? { ketQuaS2 } : {}),
    hangRaoChuong98: loc98Dau,
    ...(ketQuaTuChungMinh ? { ketQuaTuChungMinh } : {}),
    nhatKyGoi,
    hopDongKetQua: hopDong,
  });
}

module.exports = { diBacPhanLoai };
