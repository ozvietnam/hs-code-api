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
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && Array.isArray(ra.canhBaoLoaiTru) && ra.canhBaoLoaiTru.length) {
    ra.canhBaoLoaiTru.pop();
  }
  if (Array.isArray(ra.canhBaoLoaiTru) && !ra.canhBaoLoaiTru.length) delete ra.canhBaoLoaiTru;
  if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.ungVienPheu7Kenh) delete ra.ungVienPheu7Kenh;
  if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.congBanChatB0) {
    delete ra.congBanChatB0.goiYBoSungMoTaHaiQuan;
    delete ra.congBanChatB0.tinHieuWebB0;
    if (Buffer.byteLength(JSON.stringify(ra)) > TRAN) {
      ra.congBanChatB0 = {
        trangThaiBanChat: ra.congBanChatB0.trangThaiBanChat,
        tranBacChoPhep: ra.congBanChatB0.tranBacChoPhep,
        choPhepTimUngVien: ra.congBanChatB0.choPhepTimUngVien,
        veDuocSanPham: ra.congBanChatB0.veDuocSanPham,
        bonNetHinhDung: ra.congBanChatB0.bonNetHinhDung,
        ...(ra.congBanChatB0.cauTruyVanCuaA != null ? { cauTruyVanCuaA: ra.congBanChatB0.cauTruyVanCuaA } : {}),
      };
    }
  }
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && Array.isArray(ra.cau) && ra.cau.length) ra.cau.pop();
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && Array.isArray(ra.thucThe) && ra.thucThe.length > 1) ra.thucThe.pop();
  if (Buffer.byteLength(JSON.stringify(ra)) > TRAN) {
    if (!ra.ketLuan && Array.isArray(ra.thucThe) && ra.thucThe.length) ra.thucThe.pop();
    if (Buffer.byteLength(JSON.stringify(ra)) > TRAN && typeof ra.huongDan === 'string' && ra.huongDan.length > 400) {
      ra.huongDan = cat(ra.huongDan, 400);
    }
  }
  ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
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
    const { cheDoTraWebBuoc0, danhGiaDuBanChatB0KemTraWeb } = require('./tra-web-buoc-0');
    const dungTraWeb = Boolean(tuyChonTraWebB0 && (tuyChonTraWebB0.cheDo ? tuyChonTraWebB0.cheDo !== 'off' : true))
      || cheDoTraWebBuoc0() !== 'off';
    kqCongB0 = dungTraWeb
      ? await danhGiaDuBanChatB0KemTraWeb(dauVaoB0, tuyChonTraWebB0 || {})
      : danhGiaDuBanChatB0(dauVaoB0);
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

  if (kemPheu7Kenh && !ra.ketLuan) {
    const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
    const pheu = await hopNhatUngVien4So({
      truyVan: q,
      ketQuaCongB0: kqCongB0 || undefined,
      gioiHanNhom: 16,
    });
    ra.ungVienPheu7Kenh = {
      dsMaNhom4: (pheu?.ungVien4So || []).map((x) => x.ma4),
      soNhom4UngVien: pheu?.thongKe?.tongNhom || 0,
      soNhomMoRongDoThi: pheu?.thongKe?.soDichLoaiTru || 0,
    };
  }

  return giuTran8KB(ra);
}

module.exports = { timTriThucKemCongVaPheu, TRAN };
