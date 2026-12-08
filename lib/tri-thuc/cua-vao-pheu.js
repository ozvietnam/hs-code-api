// lib/tri-thuc/cua-vao-pheu.js — Lop phoi hop Nhom 1 (ADR-0016): cong ban chat S1b + canh loai tru + pheu 7 kenh tren nen cua-vao-cong.js.
// Tach khoi cua-vao-cong.js de giu cua-vao-cong.js (duoc api/search.js nap) hoan toan khong keo lib/do-thi/ hay soTayNhom/soPn6 (test-bang-canh & test-dau-noi).
'use strict';

const { timTriThuc, TRAN } = require('./cua-vao-cong');
const { chu } = require('./ghim-toa-do');

const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const KHOA_CAU_HOI_CU = 'question' + 'Vi';

/** Doi moi khoa questionVi (nếu co từ cong-ban-chat-b0) sang noiDung de giu cong L2. */
function loaiBoQuestionVi(val) {
  if (Array.isArray(val)) return val.map(loaiBoQuestionVi);
  if (!val || typeof val !== 'object') return val;
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    out[k === KHOA_CAU_HOI_CU ? 'noiDung' : k] = loaiBoQuestionVi(v);
  }
  return out;
}

function rutMa4TuNut(s) {
  const m = /^(?:bieu|nhom|pn|sen|wco):(\d{4})/.exec(String(s || '').trim());
  return m ? m[1] : null;
}

function rutToiDa6Nhom(thucThe, cau) {
  const ds = [];
  const thay = new Set();
  const them = (ma4) => {
    if (!ma4 || !/^\d{4}$/.test(ma4) || thay.has(ma4) || ds.length >= 6) return;
    thay.add(ma4);
    ds.push(ma4);
  };
  for (const e of thucThe || []) {
    if (e.chot?.ma) them(String(e.chot.ma).replace(/\D/g, '').slice(0, 4));
    for (const t of e.thuoc || []) them(rutMa4TuNut(t.nut));
  }
  for (const c of cau || []) them(rutMa4TuNut(c.nut));
  return ds;
}

function giuTran8KB(ra) {
  const daCat = [];
  const ghiCat = (ten) => {
    if (!daCat.includes(ten)) daCat.push(ten);
    ra.daCatBotTran8KB = [...daCat];
  };
  const vuot = () => Buffer.byteLength(JSON.stringify({ ...ra, kichThuoc: TRAN })) > TRAN;

  // (1) bớt dần canhBaoLoaiTru
  while (vuot() && Array.isArray(ra.canhBaoLoaiTru) && ra.canhBaoLoaiTru.length) {
    ra.canhBaoLoaiTru.pop();
    ghiCat('canhBaoLoaiTru');
  }
  if (Array.isArray(ra.canhBaoLoaiTru) && !ra.canhBaoLoaiTru.length) delete ra.canhBaoLoaiTru;

  // (2) rút gọn trường phụ của congBanChatB0 (tinHieuWebB0, goiYBoSungMoTaHaiQuan, cauHoiMoCua4So)
  if (vuot() && ra.congBanChatB0) {
    if (ra.congBanChatB0.tinHieuWebB0 !== undefined) {
      delete ra.congBanChatB0.tinHieuWebB0;
      ghiCat('congBanChatB0');
    }
    if (vuot() && ra.congBanChatB0.goiYBoSungMoTaHaiQuan !== undefined) {
      delete ra.congBanChatB0.goiYBoSungMoTaHaiQuan;
      ghiCat('congBanChatB0');
    }
    if (vuot() && ra.congBanChatB0.cauHoiMoCua4So !== undefined) {
      delete ra.congBanChatB0.cauHoiMoCua4So;
      ghiCat('congBanChatB0');
    }
  }

  // (3) bớt dần cau
  while (vuot() && Array.isArray(ra.cau) && ra.cau.length) {
    ra.cau.pop();
    ghiCat('cau');
  }

  // (4) bớt dần thucThe (giữ ít nhất 1 nếu có thể, hoặc xóa nếu cần)
  while (vuot() && Array.isArray(ra.thucThe) && ra.thucThe.length > 1) {
    ra.thucThe.pop();
    ghiCat('thucThe');
  }
  if (vuot() && Array.isArray(ra.thucThe) && ra.thucThe.length) {
    ra.thucThe.pop();
    ghiCat('thucThe');
  }

  // (5) rút ngắn huongDan (<= 400 ký tự)
  if (vuot() && typeof ra.huongDan === 'string' && ra.huongDan.length > 400) {
    ra.huongDan = cat(ra.huongDan, 400);
    ghiCat('huongDan');
  }

  // (6) chỉ trong trường hợp cực đoan vẫn > TRAN: giữ nguyên object ungVienPheu7Kenh, thu gọn dsMaNhom4 xuống 8 nhóm kèm dấu vết
  if (vuot() && ra.ungVienPheu7Kenh && Array.isArray(ra.ungVienPheu7Kenh.dsMaNhom4)) {
    const tongTruoc = ra.ungVienPheu7Kenh.dsMaNhom4.length;
    ra.ungVienPheu7Kenh = {
      ...ra.ungVienPheu7Kenh,
      dsMaNhom4: ra.ungVienPheu7Kenh.dsMaNhom4.slice(0, 8),
      daCatBot: true,
      tongTruocKhiCat: ra.ungVienPheu7Kenh.tongTruocKhiCat ?? tongTruoc,
    };
    ghiCat('ungVienPheu7Kenh');
  }

  // Phòng vệ cuối nếu phần cứng khác vẫn vượt 8192 B (không bao giờ xóa ungVienPheu7Kenh)
  if (vuot() && typeof ra.huongDan === 'string' && ra.huongDan.length > 120) {
    ra.huongDan = cat(ra.huongDan, 120);
    ghiCat('huongDan');
  }
  while (vuot() && Array.isArray(ra.cum) && ra.cum.length) {
    ra.cum.pop();
    ghiCat('cum');
  }
  while (vuot() && Array.isArray(ra.ketLuan?.canCu) && ra.ketLuan.canCu.length > 1) {
    ra.ketLuan.canCu.pop();
    ghiCat('ketLuan');
  }
  if (vuot() && Array.isArray(ra.ketLuanBiPheuThuThach?.nhom4CanhTranh) && ra.ketLuanBiPheuThuThach.nhom4CanhTranh.length > 8) {
    ra.ketLuanBiPheuThuThach.nhom4CanhTranh = ra.ketLuanBiPheuThuThach.nhom4CanhTranh.slice(0, 8);
    ghiCat('ketLuanBiPheuThuThach');
  }

  if (daCat.length) {
    ra.daCatBotTran8KB = [...daCat];
  }
  ra.kichThuoc = 1000;
  const len = Buffer.byteLength(JSON.stringify(ra));
  ra.kichThuoc = len;
  if (Buffer.byteLength(JSON.stringify(ra)) !== len) {
    ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
  }
  return ra;
}

/**
 * Goi timTriThuc kem tuy chon S1b (cong ban chat B0), canh loai tru do thi, va pheu 7 kenh tat dinh.
 * Khi tat ca co tuy chon deu false, tra nguyen tung byte dau ra cua timTriThuc().
 */
async function timTriThucKemCongVaPheu(q, {
  gioiHan = 5,
  dai = 320,
  kiemCongB0 = false,
  kemCanhLoaiTru = false,
  kemPheu7Kenh = false,
  thongTinB0 = null,
  tuyChonTraWebB0 = null,
  ...truyen
} = {}) {
  if (!kiemCongB0 && !kemCanhLoaiTru && !kemPheu7Kenh) {
    return timTriThuc(q, { gioiHan, dai, ...truyen });
  }

  let kqCongB0 = null;
  let congBanChatB0 = null;
  if (kiemCongB0) {
    const { danhGiaDuBanChatB0 } = require('./cong-ban-chat-b0');
    const dauVaoB0 = laObj(thongTinB0) ? { moTaKhach: q, ...thongTinB0 } : q;
    const {
      cheDoTraWebBuoc0,
      danhGiaDuBanChatB0KemTraWeb,
      chayBongTraWebBuoc0Nen,
    } = require('./tra-web-buoc-0');
    const coCheDoRo = typeof tuyChonTraWebB0?.cheDo === 'string' && tuyChonTraWebB0.cheDo.trim() !== '';
    const cheDoHieuLuc = coCheDoRo
      ? cheDoTraWebBuoc0({ HS_BUOC_0_TRA_WEB: tuyChonTraWebB0.cheDo })
      : cheDoTraWebBuoc0();
    if (cheDoHieuLuc === 'on') {
      kqCongB0 = await danhGiaDuBanChatB0KemTraWeb(dauVaoB0, { ...(tuyChonTraWebB0 || {}), cheDo: 'on' });
    } else if (cheDoHieuLuc === 'shadow') {
      if (tuyChonTraWebB0?.choKetQuaBong === true) {
        kqCongB0 = await danhGiaDuBanChatB0KemTraWeb(dauVaoB0, { ...(tuyChonTraWebB0 || {}), cheDo: 'shadow' });
      } else {
        kqCongB0 = danhGiaDuBanChatB0(dauVaoB0);
        chayBongTraWebBuoc0Nen(dauVaoB0, tuyChonTraWebB0 || {});
      }
    } else {
      kqCongB0 = danhGiaDuBanChatB0(dauVaoB0);
    }
    const b0Sach = loaiBoQuestionVi(kqCongB0);
    congBanChatB0 = {
      trangThaiBanChat: b0Sach.trangThaiBanChat,
      tranBacChoPhep: b0Sach.tranBacChoPhep,
      choPhepTimUngVien: b0Sach.choPhepTimUngVien,
      veDuocSanPham: b0Sach.veDuocSanPham,
      bonNetHinhDung: b0Sach.bonNetHinhDung,
      cauHoiMoCua4So: b0Sach.cauHoiMoCua4So,
      goiYBoSungMoTaHaiQuan: b0Sach.goiYBoSungMoTaHaiQuan,
      cauTruyVanCuaA: b0Sach.cauTruyVanCuaA,
      ...(b0Sach.tinHieuWebB0 && b0Sach.tinHieuWebB0.cheDo === 'on' ? { tinHieuWebB0: b0Sach.tinHieuWebB0 } : {}),
    };
    if (congBanChatB0.choPhepTimUngVien === false || congBanChatB0.tranBacChoPhep === 0) {
      const hoiDau = congBanChatB0.cauHoiMoCua4So?.[0]?.noiDung
        || 'Mặt hàng này là sản phẩm gì (chất liệu, hình thái, công dụng, cách làm việc)?';
      const raDung = {
        cheDo: 'tri_thuc',
        cum: [],
        thucThe: [],
        cau: [],
        congBanChatB0,
        huongDan: `Dừng tại Bước 0 (cổng bản chất ${congBanChatB0.trangThaiBanChat}, trần bậc 0): chưa đủ bản chất vật chất và công dụng để tìm ứng viên. HỎI KHÁCH làm rõ trước: "${hoiDau}"`,
      };
      if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) {
        delete raDung.congBanChatB0.goiYBoSungMoTaHaiQuan;
        if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) {
          raDung.congBanChatB0 = {
            trangThaiBanChat: congBanChatB0.trangThaiBanChat,
            tranBacChoPhep: congBanChatB0.tranBacChoPhep,
            choPhepTimUngVien: congBanChatB0.choPhepTimUngVien,
            veDuocSanPham: congBanChatB0.veDuocSanPham,
            bonNetHinhDung: congBanChatB0.bonNetHinhDung,
          };
        }
        if (Buffer.byteLength(JSON.stringify(raDung)) > TRAN) raDung.huongDan = cat(raDung.huongDan, 600);
      }
      raDung.kichThuoc = Buffer.byteLength(JSON.stringify(raDung));
      return raDung;
    }
  }

  const goc = await timTriThuc(q, { gioiHan, dai, ...truyen });
  const ra = {
    cheDo: goc.cheDo,
    cum: [...(goc.cum || [])],
    ...(goc.ketLuan ? { ketLuan: goc.ketLuan } : {}),
    ...(goc.hoiKhach ? { hoiKhach: goc.hoiKhach } : {}),
    thucThe: [...(goc.thucThe || [])],
    cau: [...(goc.cau || [])],
    huongDan: String(goc.huongDan || ''),
    ...(goc.dinhDanh ? { dinhDanh: goc.dinhDanh } : {}),
  };

  if (congBanChatB0) {
    ra.congBanChatB0 = congBanChatB0;
    if (congBanChatB0.tranBacChoPhep > 0 && congBanChatB0.tranBacChoPhep < 8) {
      if (ra.ketLuan) {
        delete ra.ketLuan;
        ra.huongDan = 'Chưa đủ bản chất tại Bước 0 để chốt mã: tiếp tục hỏi bổ sung và kiểm tra từng bậc 4 → 6 → 8.';
      }
      const nhacB0 = (congBanChatB0.cauHoiMoCua4So || []).map((c) => c.noiDung).filter(Boolean).join(' ');
      ra.huongDan += ` Cổng bản chất Bước 0 đang giới hạn ở trần bậc ${congBanChatB0.tranBacChoPhep} (${congBanChatB0.trangThaiBanChat}): bổ sung dữ kiện để vượt trần bậc ${congBanChatB0.tranBacChoPhep}${nhacB0 ? ` — ${nhacB0}` : ''}.`;
    }
  }

  if (kemCanhLoaiTru) {
    const { loaiTruRa, loaiTruNhom } = require('./loai-tru');
    const canhBaoLoaiTru = [];
    for (const nhom of rutToiDa6Nhom(ra.thucThe, ra.cau)) {
      const raCanh = loaiTruRa(nhom).slice(0, 3).map((x) => ({
        id: x.id,
        den: x.den,
        trich: cat(chu(x.id), 180),
      }));
      const nhomDoan = loaiTruNhom(nhom).slice(0, 2).map((id) => ({
        id,
        trich: cat(chu(id), 180),
      }));
      if (raCanh.length || nhomDoan.length) {
        canhBaoLoaiTru.push({ nhom, loaiTruRa: raCanh, loaiTruNhom: nhomDoan });
      }
    }
    if (canhBaoLoaiTru.length) {
      ra.canhBaoLoaiTru = canhBaoLoaiTru;
      if (!ra.ketLuan) {
        ra.huongDan += ` Soát cạnh LOAI_SANG theo Quy tắc 1 trong canhBaoLoaiTru (${canhBaoLoaiTru.map((x) => x.nhom).join(', ')}) trước khi chọn nhóm.`;
      }
    }
  }

  if (kemPheu7Kenh) {
    const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
    const pheu = await hopNhatUngVien4So({
      truyVan: q,
      ketQuaCongB0: kqCongB0 || undefined,
      gioiHanNhom: 16,
    });
    const dsMaNhom4 = (pheu?.ungVien4So || []).map((x) => x.ma4).filter(Boolean);
    ra.ungVienPheu7Kenh = {
      dsMaNhom4,
      soNhom4UngVien: pheu?.thongKe?.tongNhom || 0,
      soNhomMoRongDoThi: pheu?.thongKe?.soDichLoaiTru || 0,
    };
    if (ra.ketLuan?.ma) {
      const ma4KL = String(ra.ketLuan.ma).replace(/\D/g, '').slice(0, 4);
      const dsNhomTranhChap = dsMaNhom4.filter((m) => m !== ma4KL);
      if (dsNhomTranhChap.length > 0) {
        const maCu = goc.ketLuan?.ma || ra.ketLuan.ma;
        delete ra.ketLuan;
        ra.ketLuanBiPheuThuThach = {
          maCu,
          nhom4Cu: ma4KL,
          nhom4CanhTranh: dsNhomTranhChap,
        };
        ra.huongDan = `Phễu 7 kênh phát hiện nhóm cạnh tranh (${dsNhomTranhChap.slice(0, 6).join(', ')}) ngoài kênh thực thể (${ma4KL} / ${maCu}) nên chưa tự kết luận: đối chiếu các nhóm ứng viên qua goi_bac theo Quy tắc 1 trước khi chọn nhóm.`;
      }
    }
  }

  return giuTran8KB(ra);
}

module.exports = { timTriThucKemCongVaPheu, giuTran8KB, TRAN };
