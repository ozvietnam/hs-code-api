// lib/tri-thuc/bo-di-bac/bo-chon.js — Bộ chọn bước tất định (0 gọi mạng) và bộ chọn bước gắn mô hình MiniMax/LLM JSON.
'use strict';

const { thongTinNutBieu, chuanMaBieu, chuanMaNut } = require('../bac-bieu');
const { chu } = require('../ghim-toa-do');
const { timDongThamChieuMayChu, phanLoaiMayChuMucX } = require('../may-chu-bo-phan');
const { kiemKhungChuong98, dinhTuyenDuong, LOAI_TUYEN } = require('../dinh-tuyen-loai-khac');
const { boDauThuong, chiChuSo, rutMaNhom4TuId } = require('./nen-tang');
const {
  layTrichBac4,
  layTrichBuocDuoi,
  chuanHoaMayChuChoS2,
  chuanTranGopBacCay,
  nutTuKhoaChonDuoi,
  tapLuaChonCayBieuTaiNut,
  dungCauHoiTuGoi,
  timNhanhDanToi,
} = require('./cay-va-vet');

/**
 * Bộ chọn bước tất định (0 gọi mạng, 0 đoán bừa) — dùng mặc định cho T2, T3 và ca T1 đủ dữ kiện.
 * Bảo đảm chạy lặp nhiều lượt cho kết quả giống nhau từng byte.
 */
async function chonBuocTatDinh(goi, nguCanh = {}) {
  const dauVao = nguCanh.dauVao || {};
  const duKien = dauVao.duKien || {};
  const moTaTongHop = `${dauVao.tenHang || ''} ${dauVao.moTa || ''}`.trim();
  const moTaNorm = boDauThuong(moTaTongHop);
  const luaChon = Array.isArray(goi?.luaChon) ? goi.luaChon : [];

  if (goi?.la === true || luaChon.length === 0) {
    return { quyetDinh: 'KET_THUC', lyDo: 'Đã tới nút lá.' };
  }

  // 1. Bậc 4 (Quy tắc 1)
  if (goi.bac === '4 số') {
    const loc98 = kiemKhungChuong98(
      luaChon.map((l) => l.id.replace(/^bieu:/, '')),
      { query: moTaTongHop, hoiChuong98: dauVao.hoiChuong98 === true },
    );
    const hopLe = loc98.items.map((x) => `bieu:${x.hs.slice(0, 4)}`);
    const dsChon = luaChon.filter((l) => hopLe.includes(l.id));
    if (!dsChon.length) {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, 'Không còn nhóm 4 số hợp lệ ngoài hàng rào Chương 98.'),
        thieu: ['xac_nhan_nhom_4_so'],
        lyDo: 'Mọi ứng viên đều thuộc Chương 98 khi khách không yêu cầu Chương 98.',
      };
    }

    const nhomCoDinh = chuanMaNut(nguCanh.nhom4CoDinh || duKien.nhom4 || '');
    if (nhomCoDinh && nhomCoDinh.length === 4) {
      const id = `bieu:${nhomCoDinh}`;
      if (dsChon.some((l) => l.id === id)) {
        return {
          quyetDinh: 'CHON',
          chon: id,
          trich: layTrichBac4(nhomCoDinh, nguCanh.trichUuTienBac4),
          lyDo: `Chọn nhóm 4 số ${nhomCoDinh} theo dữ kiện đầu vào và đã soát câu loại trừ.`,
        };
      }
    }

    const hoiCuaABac4 = nguCanh.cuaA?.hoiKhach && Number(nguCanh.cuaA.hoiKhach.bac) <= 4;
    if (dsChon.length === 1 && !hoiCuaABac4) {
      const ma4 = dsChon[0].id.replace(/^bieu:/, '');
      return {
        quyetDinh: 'CHON',
        chon: dsChon[0].id,
        trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
        lyDo: `Chỉ có duy nhất một nhóm ứng viên hợp lệ (${ma4}) sau khi soát loại trừ.`,
      };
    }

    // Cửa A có hoiKhach ở bậc >= 6 chỉ trỏ duy nhất một nhóm 4 số (vd "Máy cưa xích" -> bieu:8467, hỏi bậc 6)
    const hoiCuaABac6 = nguCanh.cuaA?.hoiKhach && Number(nguCanh.cuaA.hoiKhach.bac) >= 6;
    if (hoiCuaABac6) {
      const dsNhomHoi = [...new Set((nguCanh.cuaA.hoiKhach.ungVien || [])
        .map(rutMaNhom4TuId)
        .filter((m4) => m4 && dsChon.some((l) => l.id === `bieu:${m4}`)))];
      if (dsNhomHoi.length === 1) {
        const ma4 = dsNhomHoi[0];
        return {
          quyetDinh: 'CHON',
          chon: `bieu:${ma4}`,
          trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
          lyDo: `Cửa A đã khoanh duy nhất nhóm ${ma4} và yêu cầu hỏi tiếp ở bậc ${nguCanh.cuaA.hoiKhach.bac}.`,
        };
      }
    }

    const dsNhomThucTheToanCuc = [...new Set((nguCanh.cuaA?.thucThe || [])
      .filter((e) => e.timBang !== 'nghia' && !e.vaCham)
      .flatMap((e) => (e.thuoc || []).map((t) => rutMaNhom4TuId(t.nut)))
      .filter(Boolean))];
    const dsNhomThucThe = dsNhomThucTheToanCuc
      .filter((m4) => dsChon.some((l) => l.id === `bieu:${m4}`));
    if (dsNhomThucTheToanCuc.length === 1 && dsNhomThucThe.length === 1 && !hoiCuaABac4) {
      const ma4 = dsNhomThucThe[0];
      return {
        quyetDinh: 'CHON',
        chon: `bieu:${ma4}`,
        trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
        lyDo: `Các thực thể khớp luật hội tụ vào duy nhất nhóm ${ma4}.`,
      };
    }

    return {
      quyetDinh: 'DUNG_HOI',
      cauHoi: nguCanh.cuaA?.hoiKhach?.cauHoi?.length
        ? nguCanh.cuaA.hoiKhach.cauHoi.map((c, i) => ({
            khoa: `cuaA_bac4_${i + 1}`,
            noiDung: c,
            canCuCau: dsChon.map((l) => ({ idCau: l.id })),
          }))
        : dungCauHoiTuGoi(goi, 'Còn nhiều nhóm 4 số cạnh tranh, cần dữ kiện phân biệt theo Quy tắc 1.'),
      thieu: nguCanh.cuaA?.hoiKhach?.thieu || ['phan_biet_nhom_4_so'],
      lyDo: 'Nhiều nhóm 4 số ứng viên chưa đủ căn cứ loại trừ tất định.',
    };
  }

  // 2. Bậc > 4 (4 -> 6 -> :tdN -> 8)
  // 2a. Chuỗi một con đi thẳng không hỏi (pha-di-bac lặp bước này để nối đủ mọi nút trung gian vào vết).
  if (luaChon.length === 1) {
    return {
      quyetDinh: 'CHON',
      chon: luaChon[0].id,
      trich: layTrichBuocDuoi(luaChon[0].id),
      lyDo: `Nút ${goi.nut} chỉ có một nhánh con duy nhất.`,
    };
  }

  const tranGopBac = chuanTranGopBacCay(nguCanh.gopBacCay);
  const tuyChonGop = {
    ...(tranGopBac >= 2 ? { gopBacCay: tranGopBac } : {}),
    ...(nguCanh.loiThoatCayBieu ? { loiThoatCayBieu: true } : {}),
  };

  // 2b. Nếu dữ kiện có chỉ định tường minh đường chọn hợp lệ (duKien.chon_duoi_bieu_*, duKien.chonNut hoặc mảng duKien.chonCacNut).
  // Bỏ qua mọi lựa chọn lạ không có nút thật trong biểu hoặc không thuộc tập lựa chọn đã phát sinh.
  const dsChonTuCauCayBieu = [];
  for (const [k, v] of Object.entries(duKien)) {
    const nutHoi = nutTuKhoaChonDuoi(k);
    if (!nutHoi) continue;
    const maVal = chuanMaBieu(v);
    if (!maVal) continue;
    const idVal = `bieu:${maVal}`;
    if (!thongTinNutBieu(idVal)) continue;
    const hopLeTaiNut = nutHoi === goi.nut || (Array.isArray(nguCanh.vetHienTai) && nguCanh.vetHienTai.some((b) => b?.chon === nutHoi));
    if (!hopLeTaiNut) continue;
    if (!tapLuaChonCayBieuTaiNut(nutHoi, tranGopBac).has(idVal)) continue;
    dsChonTuCauCayBieu.push(idVal);
  }
  const dsChonTuongMinh = [
    ...dsChonTuCauCayBieu,
    ...(Array.isArray(duKien.chonCacNut) ? duKien.chonCacNut : []),
    ...(duKien.chonNut ? [duKien.chonNut] : []),
  ];
  for (const nutMucTieu of dsChonTuongMinh) {
    const maMucTieu = chuanMaNut(nutMucTieu);
    if (!maMucTieu || !thongTinNutBieu(`bieu:${maMucTieu}`)) continue;
    const nhanh = timNhanhDanToi(luaChon, maMucTieu);
    if (nhanh) {
      return {
        quyetDinh: 'CHON',
        chon: nhanh,
        trich: layTrichBuocDuoi(nhanh),
        lyDo: `Khớp lựa chọn tường minh từ dữ kiện đã xác minh (${nhanh}).`,
      };
    }
  }

  const nhom4 = rutMaNhom4TuId(goi.nut);
  const maNutHienTai = chuanMaBieu(goi.nut) || '';

  // 2c. Cắm S2 (máy chủ — bộ phận "của hàng hóa thuộc phân nhóm X")
  const dongThamChieu = timDongThamChieuMayChu(maNutHienTai.replace(/:td\d+/g, ''));
  if (dongThamChieu.length > 0) {
    const mayChuS2 = chuanHoaMayChuChoS2(dauVao);
    const maMayChuSo = chiChuSo(mayChuS2?.ma8 || mayChuS2?.phanNhom || mayChuS2?.nhom || '');
    const dongPhuHop = maMayChuSo
      ? dongThamChieu.filter((d) => d.maMayChuDich.some((x) => x.startsWith(maMayChuSo) || maMayChuSo.startsWith(x)))
      : [];

    if (mayChuS2 && (mayChuS2.ma8 || mayChuS2.phanNhom || mayChuS2.nhom || mayChuS2.ten)) {
      const kqMayChu = phanLoaiMayChuMucX(mayChuS2, dongPhuHop.length ? dongPhuHop : dongThamChieu, {
        ...dauVao,
        mayChu: mayChuS2,
        duKienBoSung: duKien,
      });
      // Đọc đúng trường maBoPhan8 từ lib/tri-thuc/may-chu-bo-phan.js#phanLoaiMayChuMucX
      const maBoPhan8 = kqMayChu?.maBoPhan8 || null;
      if (maBoPhan8) {
        const nhanh = timNhanhDanToi(luaChon, maBoPhan8);
        if (nhanh) {
          return {
            quyetDinh: 'CHON',
            chon: nhanh,
            trich: layTrichBuocDuoi(nhanh),
            lyDo: `Phân loại đệ quy máy chủ (S2) xác định máy chủ ${kqMayChu.maMayChuMucX || maMayChuSo} dẫn tới ${maBoPhan8}.`,
          };
        }
      }
      if (dongPhuHop.length > 0) {
        const tapNhanh = [...new Set(dongPhuHop.map((d) => timNhanhDanToi(luaChon, d.ma8)).filter(Boolean))];
        if (tapNhanh.length === 1) {
          return {
            quyetDinh: 'CHON',
            chon: tapNhanh[0],
            trich: layTrichBuocDuoi(tapNhanh[0]),
            lyDo: `Dòng tham chiếu máy chủ (${maMayChuSo}) hội tụ duy nhất vào nhánh ${tapNhanh[0]}.`,
          };
        }
      }
      // Trả thẳng câu hỏi đệ quy của S2 ngay cả khi dongPhuHop rỗng (vd mayChu chỉ có { ten: 'Vận thăng' })
      if (kqMayChu && kqMayChu.trangThai === 'DUNG_HOI' && kqMayChu.cauHoi) {
        return {
          quyetDinh: 'DUNG_HOI',
          cauHoi: [{
            khoa: kqMayChu.cauHoi.khoa || 'mayChuMucX',
            noiDung: kqMayChu.cauHoi.noiDung,
            luaChon: kqMayChu.cauHoi.luaChon,
            canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
          }],
          thieu: [kqMayChu.cauHoi.khoa || 'ma_may_chu_muc_x'],
          lyDo: 'Cần xác định phân nhóm/mã máy chủ trước khi chọn dòng bộ phận phụ thuộc.',
        };
      }
    } else if (
      luaChon.some((l) => /cua hang hoa thuoc (?:phan nhom|nhom)/i.test(boDauThuong(l.chu || '')))
      && /(bo phan|con lan|linh kien|phu tung|chuyen dung cho)/.test(moTaNorm)
    ) {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: [{
          khoa: 'mayChu',
          noiDung: `Bộ phận này dùng chuyên cho máy chủ thuộc phân nhóm/mã HS nào để chọn đúng nhánh dưới ${goi.nut}?`,
          canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
        }],
        thieu: ['thong_tin_may_chu_muc_x'],
        lyDo: 'Có nhánh tham chiếu máy chủ nhưng thiếu dữ kiện xác định máy chủ.',
      };
    }
  }

  // 2d. Cắm S3 (định tuyến Loại khác & tiêu đề quốc gia :tdN cho nhóm 8481, 8414 bộ phận quạt)
  const la8481ChuyenSau = nhom4 === '8481'
    && (goi.nut === 'bieu:8481' || maNutHienTai.startsWith('848120') || maNutHienTai.startsWith('848180'));
  const la8414BoPhanQuat = nhom4 === '8414'
    && (goi.nut === 'bieu:8414' || maNutHienTai.startsWith('841490'))
    && (duKien.laBoPhanQuat === true || /(?:canh quat|bo canh quat|bo phan.*quat)/.test(moTaNorm));

  if (la8481ChuyenSau || la8414BoPhanQuat) {
    const kqS3 = dinhTuyenDuong({
      nutBatDau: la8414BoPhanQuat ? '' : goi.nut,
      idNguon: la8414BoPhanQuat ? 'nhom:8414:ct:14' : goi.nut,
      moTa: moTaTongHop,
      duKien,
      hoiChuong98: dauVao.hoiChuong98 === true,
    });
    if (kqS3 && (kqS3.loaiTuyen === LOAI_TUYEN.VE_DONG_CO_TEN || kqS3.loaiTuyen === LOAI_TUYEN.VE_LOAI_KHAC) && kqS3.maDich) {
      const nhanh = timNhanhDanToi(luaChon, kqS3.maDich);
      if (nhanh) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh,
          trich: layTrichBuocDuoi(nhanh),
          lyDo: `Định tuyến S3 (${kqS3.loaiTuyen}) dẫn xuyên bậc tới ${kqS3.maDich}.`,
        };
      }
    }
    if (goi.nut === 'bieu:8481') {
      const khongPhai848120 = duKien.truyenDongThuyLucKhiNen === false
        || (/(dong mo (?:duong )?ong nuoc|luu chat thong thuong|voi nuoc|cap nuoc)/.test(moTaNorm)
          && !/truyen dong (?:dau )?(?:thuy luc|khi nen)/.test(moTaNorm));
      const laVanChuyenBiet = /(van giam ap|van mot chieu|van kiem tra|van an toan|van xa ap|bo phan cua van)/.test(moTaNorm);
      if (khongPhai848120 && !laVanChuyenBiet) {
        const nhanh80 = luaChon.find((l) => l.id === 'bieu:848180');
        if (nhanh80) {
          return {
            quyetDinh: 'CHON',
            chon: nhanh80.id,
            trich: layTrichBuocDuoi(nhanh80.id),
            lyDo: 'Đã loại trừ 8481.20 (không phải truyền động thủy lực/khí nén) và các phân nhóm 8481.10/30/40/90 -> vào bieu:848180.',
          };
        }
      }
    }
    if (goi.nut === 'bieu:8414' && la8414BoPhanQuat) {
      const nhanh90 = luaChon.find((l) => l.id === 'bieu:841490');
      if (nhanh90) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh90.id,
          trich: layTrichBuocDuoi(nhanh90.id),
          lyDo: 'Bộ phận của quạt thuộc nhóm 84.14 -> bieu:841490.',
        };
      }
    }
    if (kqS3 && kqS3.loaiTuyen === LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN) {
      const cauS3 = (kqS3.dieuKienPhanTach || []).join(' ');
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, cauS3, nguCanh.cuaA, tuyChonGop),
        thieu: kqS3.duKienConThieu || ['bo_sung_du_kien_s3'],
        lyDo: cauS3 || 'S3 yêu cầu bổ sung dữ kiện phân tách nhánh trước khi đi tiếp.',
      };
    }
  }

  // 2e. Quy tắc 6 chung (nhóm 84.67, 39.26, ...): đối chiếu nhánh cụ thể trước "Loại khác"
  if (goi.nut === 'bieu:8467') {
    const laKhiNen = duKien.loaiDongCo === 'khi_nen' || /khi nen/.test(moTaNorm);
    const laDien = duKien.loaiDongCo === 'dien' || /(dong co dien|chay dien|pin sac|dung dien)/.test(moTaNorm);
    const laXang = duKien.loaiDongCo === 'xang' || duKien.loaiDongCo === 'dot_trong' || /(chay xang|dong co dot trong|khong dung dien)/.test(moTaNorm);
    const dem = [laKhiNen, laDien, laXang].filter(Boolean).length;
    if (dem === 1) {
      const dich = laKhiNen ? 'bieu:84671' : laDien ? 'bieu:84672' : 'bieu:84678';
      const nhanh = luaChon.find((l) => l.id === dich);
      if (nhanh) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh.id,
          trich: layTrichBuocDuoi(nhanh.id),
          lyDo: `Xác định loại động cơ của dụng cụ cầm tay 84.67 -> ${nhanh.id}.`,
        };
      }
    }
  }

  const nhanhLoaiKhac = luaChon.filter((l) => thongTinNutBieu(l.id)?.loaiKhac === true);
  if (duKien.loaiTruTatCaAnhEm === true && nhanhLoaiKhac.length === 1) {
    const lk = nhanhLoaiKhac[0];
    return {
      quyetDinh: 'CHON',
      chon: lk.id,
      trich: layTrichBuocDuoi(lk.id),
      lyDo: `Dữ kiện đã xác nhận loại trừ toàn bộ các dòng anh em cụ thể -> vào ${lk.id} kèm trích đầy đủ phamViTru.`,
    };
  }

  // Không đủ căn cứ tất định -> DỪNG HỎI đúng bậc (ưu tiên câu hỏi Cửa A / diemMoHo; hoặc câu gộp bậc khi bật gopBacCay)
  return {
    quyetDinh: 'DUNG_HOI',
    cauHoi: dungCauHoiTuGoi(goi, '', nguCanh.cuaA, tuyChonGop),
    thieu: [`du_kien_phan_nhanh_duoi_${maNutHienTai}`],
    lyDo: `Thiếu dữ kiện để phân biệt các dòng cùng cấp dưới ${goi.nut}.`,
  };
}

/** Tách JSON an toàn từ phản hồi chuỗi hoặc đối tượng của mô hình LLM. */
function phanTichJsonLlm(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const khoi = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  const chuoi = khoi ? khoi[1].trim() : s;
  try {
    return JSON.parse(chuoi);
  } catch {
    const i1 = chuoi.indexOf('{');
    const i2 = chuoi.lastIndexOf('}');
    if (i1 >= 0 && i2 > i1) {
      try { return JSON.parse(chuoi.slice(i1, i2 + 1)); } catch { return null; }
    }
    return null;
  }
}

/**
 * Tạo bộ chọn bước gắn mô hình MiniMax 3.1 Flash (hoặc mọi bộ gọi LLM JSON được tiêm qua goiLlmJson).
 * Không sửa lib/llm.mjs; tách biệt hoàn toàn lớp gọi mô hình khỏi lõi đi bậc.
 * @param {(tinNhan: Array<{role: string, content: string}>, opts?: object) => Promise<string|object>} goiLlmJson
 * @param {{ moHinh?: string, nhietDo?: number }} [tuyChon]
 */
function taoBoChonMiniMax(goiLlmJson, tuyChon = {}) {
  if (typeof goiLlmJson !== 'function') {
    throw new TypeError('taoBoChonMiniMax yêu cầu tham số goiLlmJson là một hàm.');
  }
  const moHinh = tuyChon.moHinh || 'minimax-m2.5';
  const nhietDo = tuyChon.nhietDo ?? 0;

  return async function chonBuocMiniMax(goi, nguCanh = {}) {
    const heThong = [
      'Bạn là chuyên gia phân loại mã HS Việt Nam theo 6 Quy tắc chung (ADR-0004).',
      'Chỉ trả về duy nhất một đối tượng JSON hợp lệ, không thêm chữ ngoài JSON.',
      'Tại mỗi bậc, chỉ được chọn một id nằm trong luaChon, trích NGUYÊN VĂN chữ luật kèm id (không diễn giải lại).',
      'Bậc 4 phải trích kèm ít nhất một câu loại trừ đã soát; chọn dòng Loại khác phải trích nguyên văn đủ mọi dòng anh em trong phamViTru.',
      'Nếu thiếu dữ kiện để phân biệt các dòng cùng cấp, trả quyetDinh="DUNG_HOI" kèm cauHoi[] có căn cứ, tuyệt đối không đoán bừa.',
    ].join(' ');

    const payloadNguoiDung = nguCanh.cheDo === 'SUA_VET'
      ? {
          nhiemVu: 'SUA_VET',
          moTaHang: `${nguCanh.dauVao?.tenHang || ''} ${nguCanh.dauVao?.moTa || ''}`.trim(),
          vetHienTai: nguCanh.vetHienTai,
          loiKiemVet: {
            goiY: nguCanh.ketQuaKiemVet?.goiY,
            chuLuat: nguCanh.ketQuaKiemVet?.chuLuat,
            vet: nguCanh.ketQuaKiemVet?.vet,
          },
          yeuCau: 'Trả JSON { "vet": [...] } đã sửa đúng các nút trung gian hoặc câu trích nguyên văn từ chuLuat, không bịa chữ.',
        }
      : {
          nhiemVu: 'CHON_BUOC',
          moTaHang: `${nguCanh.dauVao?.tenHang || ''} ${nguCanh.dauVao?.moTa || ''}`.trim(),
          duKien: nguCanh.dauVao?.duKien || {},
          goiBac: goi,
          yeuCau: 'Trả JSON { "quyetDinh": "CHON"|"DUNG_HOI", "chon"?: "bieu:...", "trich"?: [{"id","cau"}], "cauHoi"?: [...], "thieu"?: [...], "lyDo"?: "..." }.',
        };

    const raw = await goiLlmJson(
      [
        { role: 'system', content: heThong },
        { role: 'user', content: JSON.stringify(payloadNguoiDung) },
      ],
      { moHinh, nhietDo, json: true },
    );
    const parsed = phanTichJsonLlm(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, 'Mô hình không trả về JSON hợp lệ ở bậc này.'),
        thieu: ['phan_hoi_llm_khong_hop_le'],
        lyDo: 'Phản hồi LLM không phân tích được JSON.',
      };
    }
    return parsed;
  };
}

module.exports = {
  chonBuocTatDinh,
  phanTichJsonLlm,
  taoBoChonMiniMax,
};
