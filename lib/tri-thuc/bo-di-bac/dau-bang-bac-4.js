// lib/tri-thuc/bo-di-bac/dau-bang-bac-4.js — Đấu bảng bậc 4 (vòng loại + chung kết) khi có > 5 nhóm ứng viên từ phễu/cửa vào.
'use strict';

const { goiBac } = require('../goi-bac');
const { chuanMaBieu } = require('../bac-bieu');
const { chu } = require('../ghim-toa-do');
const { lamSachPhanTram, rutMaNhom4TuId, chiaBangDauBac4 } = require('./nen-tang');
const { layTrichBac4, dungCauHoiTuGoi, kiemNeoVaChuong98 } = require('./cay-va-vet');

async function chayDauBangBac4({
  ungVien4,
  truyVan,
  goiDu,
  chonBuoc,
  dauVao,
  dauVaoBuoc,
  tenHang,
  moTa,
  cuaA,
  nhom4DauVao,
  nhom4TuS2,
  laBoChonTuyBien,
  phanVai,
  vet,
  nhatKyGoi,
}) {
  let dungHoi = null;
  let loiHeThong = null;
  let goiCuoi = null;
  let nutHienTai = null;

  const cacBang = chiaBangDauBac4(ungVien4, 5);
  const dsThangBang = [];
  const dsDungHoiBang = [];

  for (let idxBang = 0; idxBang < cacBang.length; idxBang += 1) {
    const bang = cacBang[idxBang];
    const goiBang = goiBac({ ungVien: bang, q: truyVan, du: goiDu });
    if (goiBang.loi) {
      loiHeThong = `goiBac bậc 4 bảng ${idxBang + 1} lỗi: ${goiBang.loi.join('; ')}`;
      break;
    }
    goiCuoi = goiBang;
    const chonBang = await chonBuoc(goiBang, {
      buoc: nhatKyGoi.length + 1,
      bac: 4,
      vongBang: idxBang + 1,
      tongBang: cacBang.length,
      vongDauBang: 'VONG_LOAI',
      dauVao: dauVaoBuoc,
      cuaA,
      nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
      vetHienTai: vet,
    });
    nhatKyGoi.push({
      buoc: nhatKyGoi.length + 1,
      bac: '4 số',
      vongBang: idxBang + 1,
      tongBang: cacBang.length,
      nut: null,
      kichThuoc: goiBang.kichThuoc,
      soLuaChon: (goiBang.luaChon || []).length,
      quyetDinh: chonBang?.quyetDinh || 'DUNG_HOI',
      chon: chonBang?.chon || null,
    });
    if (chonBang && chonBang.quyetDinh === 'CHON' && chonBang.chon) {
      const kiemBang = kiemNeoVaChuong98([{ chon: chonBang.chon }], {
        ungVien4: bang,
        nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
        hoiChuong98: dauVao.hoiChuong98 === true,
        query: `${tenHang} ${moTa}`.trim(),
      });
      if (!kiemBang.ok) {
        loiHeThong = kiemBang.lyDo;
        break;
      }
      dsThangBang.push({
        chon: chonBang.chon,
        ma4: rutMaNhom4TuId(chonBang.chon),
        trich: chonBang.trich,
      });
    } else {
      dsDungHoiBang.push({
        bang,
        goiBang,
        chonBang: chonBang || {},
      });
    }
  }

  if (!loiHeThong) {
    const dsNhatBang = [...new Set(dsThangBang.map((w) => w.ma4).filter(Boolean))];
    if (dsDungHoiBang.length > 0) {
      const cacNhomBangKet = [...new Set(dsDungHoiBang
        .flatMap((x) => x.bang)
        .filter((m4) => m4 && !dsNhatBang.includes(m4)))];
      const ungVienConSong = [...new Set([...dsNhatBang, ...cacNhomBangKet])];
      const tranLuaChonBac4 = Math.max(6, dsNhatBang.length + 4);
      const taoMucLuaChonBac4 = (ma4) => {
        const id = `bieu:${ma4}`;
        return {
          value: id,
          labelVi: String(chu(id) || ma4).slice(0, 90),
        };
      };
      const luaChonNhatBang = dsNhatBang.map(taoMucLuaChonBac4);
      const luaChonBac4DayDu = ungVienConSong
        .slice(0, tranLuaChonBac4)
        .map(taoMucLuaChonBac4);

      const dsCauGom = [];
      const daNoiDung = new Set();
      for (const item of dsDungHoiBang) {
        const rawCau = Array.isArray(item.chonBang?.cauHoi) && item.chonBang.cauHoi.length
          ? item.chonBang.cauHoi
          : dungCauHoiTuGoi(
              item.goiBang || goiCuoi,
              `Còn các nhóm ứng viên chưa loại trừ được (${item.bang.join(', ')}).`,
              cuaA,
            );
        for (const c of rawCau) {
          const txt = String(c?.noiDung || c?.cauHoi || c || '').trim();
          if (!txt || daNoiDung.has(txt)) continue;
          daNoiDung.add(txt);
          dsCauGom.push(c);
        }
      }

      const laCauDuPhongChonDuoi = (c) => Boolean(
        c && typeof c === 'object' && String(c.khoa || '').startsWith('chon_duoi_'),
      );
      const dsCauChuyenBiet = dsCauGom.filter((c) => !laCauDuPhongChonDuoi(c));
      const dsCauDuPhong = dsCauGom.filter(laCauDuPhongChonDuoi);

      const taoCauHopNhatBac4 = () => {
        const tenNhanh = ungVienConSong
          .slice(0, Math.max(4, dsNhatBang.length + 2))
          .map((ma4) => {
            const id = `bieu:${ma4}`;
            const ten = String(chu(id) || '').replace(/^[-\s]+/, '').slice(0, 60);
            return ten ? `${ma4} (${ten})` : ma4;
          })
          .join('; ');
        const noiDung = dsNhatBang.length > 0 && cacNhomBangKet.length > 0
          ? `Các nhóm đã thắng bảng (${dsNhatBang.join(', ')}) cùng các nhóm còn sống ở bảng chưa loại trừ được (${cacNhomBangKet.join(', ')}). Cần xác nhận hàng thuộc nhóm 4 số nào: ${tenNhanh}?`
          : `Còn nhiều nhóm 4 số còn sống qua các bảng đấu loại (${ungVienConSong.join(', ')}). Cần xác nhận hàng thuộc nhóm 4 số nào: ${tenNhanh}?`;
        const canCuCau = ungVienConSong
          .slice(0, tranLuaChonBac4)
          .map((ma4) => `bieu:${ma4}`)
          .filter((id) => chu(id) != null)
          .map((idCau) => ({ idCau }));
        return {
          khoa: 'chon_duoi_bac4_hop_nhat',
          noiDung: lamSachPhanTram(noiDung),
          luaChon: luaChonBac4DayDu,
          canCuCau,
        };
      };

      const cauHoiCuoi = [...dsCauChuyenBiet];
      if (dsCauDuPhong.length > 0 || cauHoiCuoi.length === 0) {
        cauHoiCuoi.push(taoCauHopNhatBac4());
      }

      if (cauHoiCuoi.length > 0 && dsNhatBang.length > 0) {
        const cau0 = typeof cauHoiCuoi[0] === 'string'
          ? { khoa: 'duKien_1', noiDung: cauHoiCuoi[0] }
          : { ...cauHoiCuoi[0] };
        const luaHienTai = Array.isArray(cau0.luaChon) ? cau0.luaChon : [];
        const nguonGhep = luaHienTai.length > 0
          ? [...luaChonNhatBang, ...luaHienTai]
          : luaChonBac4DayDu;
        const daValue = new Set();
        const luaHopNhat = [];
        for (const opt of nguonGhep) {
          const key = String(opt?.value ?? opt?.labelVi ?? opt ?? '').trim();
          if (!key || daValue.has(key)) continue;
          daValue.add(key);
          luaHopNhat.push(opt);
        }
        const tranCau0 = Math.max(tranLuaChonBac4, luaHienTai.length);
        cau0.luaChon = luaHopNhat.slice(0, tranCau0);
        cauHoiCuoi[0] = cau0;
      }

      const dsThieu = [...new Set(dsDungHoiBang.flatMap((x) => (Array.isArray(x.chonBang?.thieu) ? x.chonBang.thieu : [])).filter(Boolean))];
      dungHoi = {
        cauHoi: phanVai(cauHoiCuoi),
        thieu: dsThieu.length ? dsThieu : ['xac_nhan_nhom_4_so'],
        lyDo: 'DUNG_HOI_DAU_BANG_BAC_4',
        ungVienConSong,
      };
    } else if (dsNhatBang.length >= 2) {
      const goiCk = goiBac({ ungVien: dsNhatBang, q: truyVan, du: goiDu });
      if (goiCk.loi) {
        loiHeThong = `goiBac vòng chung kết bậc 4 lỗi: ${goiCk.loi.join('; ')}`;
      } else {
        goiCuoi = goiCk;
        const chonCk = await chonBuoc(goiCk, {
          buoc: nhatKyGoi.length + 1,
          bac: 4,
          vongBang: 'CHUNG_KET',
          tongBang: cacBang.length,
          vongDauBang: 'CHUNG_KET',
          dauVao: dauVaoBuoc,
          cuaA,
          nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
          vetHienTai: vet,
        });
        nhatKyGoi.push({
          buoc: nhatKyGoi.length + 1,
          bac: '4 số',
          vongBang: 'CHUNG_KET',
          tongBang: cacBang.length,
          nut: null,
          kichThuoc: goiCk.kichThuoc,
          soLuaChon: (goiCk.luaChon || []).length,
          quyetDinh: chonCk?.quyetDinh || 'DUNG_HOI',
          chon: chonCk?.chon || null,
        });
        if (!chonCk || chonCk.quyetDinh !== 'CHON' || !chonCk.chon) {
          dungHoi = {
            cauHoi: phanVai(chonCk?.cauHoi || dungCauHoiTuGoi(goiCk, '', cuaA)),
            thieu: chonCk?.thieu || ['xac_nhan_nhom_4_so'],
            lyDo: chonCk?.lyDo || 'Dừng hỏi ở vòng chung kết bậc 4 số.',
          };
        } else {
          const kiemCk = kiemNeoVaChuong98([{ chon: chonCk.chon }], {
            ungVien4: dsNhatBang,
            nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
            hoiChuong98: dauVao.hoiChuong98 === true,
            query: `${tenHang} ${moTa}`.trim(),
          });
          if (!kiemCk.ok) {
            loiHeThong = kiemCk.lyDo;
          } else {
            const trich4 = Array.isArray(chonCk.trich) && chonCk.trich.length
              ? chonCk.trich
              : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(chonCk.chon)));
            vet.push({ bac: 4, chon: chonCk.chon, trich: trich4 });
            nutHienTai = chonCk.chon;
          }
        }
      }
    } else if (dsNhatBang.length === 1) {
      const thang = dsThangBang[0];
      const trich4 = Array.isArray(thang.trich) && thang.trich.length
        ? thang.trich
        : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(thang.chon)));
      vet.push({ bac: 4, chon: thang.chon, trich: trich4 });
      nutHienTai = thang.chon;
    } else {
      dungHoi = {
        cauHoi: phanVai(dungCauHoiTuGoi(goiCuoi, 'Còn nhiều nhóm 4 số cạnh tranh qua các bảng đấu loại.', cuaA)),
        thieu: ['xac_nhan_nhom_4_so'],
        lyDo: 'DUNG_HOI_DAU_BANG_BAC_4',
      };
    }
  }

  return { dungHoi, loiHeThong, goiCuoi, nutHienTai };
}

module.exports = { chayDauBangBac4 };
