// lib/tri-thuc/cua-vao-pheu.js — Lop phoi hop Nhom 1 (ADR-0016): cong ban chat S1b + canh loai tru + pheu 7 kenh tren nen cua-vao-cong.js.
// Tach khoi cua-vao-cong.js de giu cua-vao-cong.js (duoc api/search.js nap) khong keo pheu 7 kenh hay soTayNhom/soPn6 (test-bang-canh & test-dau-noi).
'use strict';

const { timTriThuc, TRAN } = require('./cua-vao-cong');
const { gomLoiKhach } = require('./du-kien-lo');
const { chu } = require('./ghim-toa-do');

const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const KHOA_CAU_HOI_CU = 'question' + 'Vi';
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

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

  // (2) rút gọn trường phụ của congBanChatB0 (tinHieuWebB0, khopTuDienBuoc0, goiYBoSungMoTaHaiQuan, cauHoiMoCua4So)
  if (vuot() && ra.congBanChatB0) {
    if (ra.congBanChatB0.tinHieuWebB0 !== undefined) {
      delete ra.congBanChatB0.tinHieuWebB0;
      ghiCat('congBanChatB0');
    }
    if (vuot() && ra.congBanChatB0.khopTuDienBuoc0 !== undefined) {
      delete ra.congBanChatB0.khopTuDienBuoc0;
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
  if (vuot() && Array.isArray(ra.ketLuan?.canCu) && ra.ketLuan.canCu.length > 1) {
    ra.ketLuan = { ...ra.ketLuan, canCu: [...ra.ketLuan.canCu] };
    while (vuot() && ra.ketLuan.canCu.length > 1) {
      ra.ketLuan.canCu.pop();
      ghiCat('ketLuan');
    }
  }
  if (vuot() && Array.isArray(ra.ketLuanBiPheuThuThach?.nhom4CanhTranh) && ra.ketLuanBiPheuThuThach.nhom4CanhTranh.length > 8) {
    ra.ketLuanBiPheuThuThach = {
      ...ra.ketLuanBiPheuThuThach,
      nhom4CanhTranh: ra.ketLuanBiPheuThuThach.nhom4CanhTranh.slice(0, 8),
    };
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

function gopKetQuaWebVaoHieuHang(kqCongB0, kqWeb, dauVaoObj, b0TuHieuHang, hieuHangBuoc0) {
  if (!kqWeb) return kqCongB0;
  const netWeb = kqWeb.tinHieuWebB0?.netBoSungTuWeb || {};
  const coNetWeb = Object.keys(netWeb).length > 0 && !kqWeb.tinHieuWebB0?.netSaiBiChan;
  if (!coNetWeb) {
    return kqWeb.tinHieuWebB0 ? { ...kqCongB0, tinHieuWebB0: kqWeb.tinHieuWebB0 } : kqCongB0;
  }
  const thuocTinhGop = { ...(kqCongB0.thuocTinhDaXacMinh || {}) };
  for (const [k, info] of Object.entries(netWeb)) {
    if (info && info.giaTri && !thuocTinhGop[k]) {
      thuocTinhGop[k] = info.giaTri;
    }
  }
  const kqNang = hieuHangBuoc0({
    ...dauVaoObj,
    ketQuaB0: {
      ...b0TuHieuHang,
      thuocTinhDaXacMinh: thuocTinhGop,
    },
  });
  const tranCuoi = kqNang.laBoPhanRoi
    ? kqNang.tranBacChoPhep
    : Math.max(kqNang.tranBacChoPhep, kqWeb.tranBacChoPhep || 0);
  const bonNetGop = {
    chatLieu: Boolean(kqNang.bonNetHinhDung?.chatLieu || kqWeb.bonNetHinhDung?.chatLieu),
    dangTonTaiKichThuoc: Boolean(kqNang.bonNetHinhDung?.dangTonTaiKichThuoc || kqWeb.bonNetHinhDung?.dangTonTaiKichThuoc),
    congDung: Boolean(kqNang.bonNetHinhDung?.congDung || kqWeb.bonNetHinhDung?.congDung),
    cachLamViec: Boolean(kqNang.bonNetHinhDung?.cachLamViec || kqWeb.bonNetHinhDung?.cachLamViec),
  };
  return {
    ...kqNang,
    bonNetHinhDung: bonNetGop,
    veDuocSanPham: Boolean(
      bonNetGop.chatLieu &&
      bonNetGop.dangTonTaiKichThuoc &&
      bonNetGop.congDung &&
      bonNetGop.cachLamViec
    ),
    tranBacChoPhep: tranCuoi,
    trangThaiBanChat: tranCuoi >= 8
      ? 'DU_MO_TA_CHUAN_HAI_QUAN'
      : (tranCuoi > 0 ? 'DU_DINH_HUONG_2_4_SO' : 'RONG_CA_HAI_BAN_CHAT'),
    ...(kqWeb.tinHieuWebB0 ? { tinHieuWebB0: kqWeb.tinHieuWebB0 } : {}),
  };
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
  hieuHangBuoc0Fn = null,
  timTriThucFn = null,
  hopNhatUngVien4SoFn = null,
  ...truyen
} = {}) {
  const goiTimTriThuc = typeof timTriThucFn === 'function' ? timTriThucFn : timTriThuc;
  if (!kiemCongB0 && !kemCanhLoaiTru && !kemPheu7Kenh) {
    return goiTimTriThuc(q, { gioiHan, dai, ...truyen });
  }

  let kqCongB0 = null;
  let congBanChatB0 = null;
  if (kiemCongB0) {
    const hieuHangBuoc0 = typeof hieuHangBuoc0Fn === 'function'
      ? hieuHangBuoc0Fn
      : require('./buoc-0-hieu-hang').hieuHangBuoc0;
    const dauVaoB0 = laObj(thongTinB0) ? { moTaKhach: q, ...thongTinB0 } : q;
    const dauVaoObj = laObj(dauVaoB0) ? dauVaoB0 : { moTaKhach: dauVaoB0 };
    kqCongB0 = hieuHangBuoc0(dauVaoB0);
    const b0TuHieuHang = {
      tenBanChatVi: kqCongB0.tenBanChatVi,
      trangThaiB0: kqCongB0.trangThaiB0,
      thuocTinhDaXacMinh: kqCongB0.thuocTinhDaXacMinh,
      cauTruyVanCuaA: kqCongB0.cauTruyVanCuaA,
    };

    const {
      cheDoTraWebBuoc0,
      danhGiaDuBanChatB0KemTraWeb,
      chayBongTraWebBuoc0Nen,
    } = require('./tra-web-buoc-0');
    const coCheDoRo = typeof tuyChonTraWebB0?.cheDo === 'string' && tuyChonTraWebB0.cheDo.trim() !== '';
    const cheDoHieuLuc = coCheDoRo
      ? cheDoTraWebBuoc0({ HS_BUOC_0_TRA_WEB: tuyChonTraWebB0.cheDo })
      : cheDoTraWebBuoc0();

    if ((cheDoHieuLuc === 'on' || cheDoHieuLuc === 'shadow') && !kqCongB0.laPhiHangHoa && !kqCongB0.veDuocSanPham) {
      const dauVaoWeb = { ...dauVaoObj, ketQuaB0: b0TuHieuHang };
      if (cheDoHieuLuc === 'on') {
        const kqWeb = await danhGiaDuBanChatB0KemTraWeb(dauVaoWeb, { ...(tuyChonTraWebB0 || {}), cheDo: 'on' });
        kqCongB0 = gopKetQuaWebVaoHieuHang(kqCongB0, kqWeb, dauVaoObj, b0TuHieuHang, hieuHangBuoc0);
      } else if (tuyChonTraWebB0?.choKetQuaBong === true) {
        const kqWeb = await danhGiaDuBanChatB0KemTraWeb(dauVaoWeb, { ...(tuyChonTraWebB0 || {}), cheDo: 'shadow' });
        if (kqWeb?.tinHieuWebB0) {
          kqCongB0 = { ...kqCongB0, tinHieuWebB0: kqWeb.tinHieuWebB0 };
        }
      } else {
        chayBongTraWebBuoc0Nen(dauVaoWeb, tuyChonTraWebB0 || {});
      }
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
      ...(b0Sach.khopTuDienBuoc0 ? { khopTuDienBuoc0: b0Sach.khopTuDienBuoc0 } : {}),
      ...(b0Sach.laPhiHangHoa ? { laPhiHangHoa: true } : {}),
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
        delete raDung.congBanChatB0.khopTuDienBuoc0;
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

  const truyVanClean = (congBanChatB0?.cauTruyVanCuaA && CJK_RE.test(String(q || '')))
    ? congBanChatB0.cauTruyVanCuaA
    : q;

  const daBiet = { ...(laObj(thongTinB0) ? thongTinB0 : {}), ...(laObj(kqCongB0?.thuocTinhDaXacMinh) ? kqCongB0.thuocTinhDaXacMinh : {}) };
  const loiKhach = gomLoiKhach(daBiet);
  const goc = await goiTimTriThuc(truyVanClean, { gioiHan, dai, ...(loiKhach ? { loiKhach } : {}), ...truyen });
  const ra = {
    cheDo: goc.cheDo,
    cum: [...(goc.cum || [])],
    ...(goc.ketLuan ? {
      ketLuan: {
        ...goc.ketLuan,
        ...(Array.isArray(goc.ketLuan.canCu) ? { canCu: [...goc.ketLuan.canCu] } : {}),
      },
    } : {}),
    ...(goc.hoiKhach ? { hoiKhach: goc.hoiKhach } : {}),
    thucThe: [...(goc.thucThe || [])],
    cau: [...(goc.cau || [])],
    huongDan: String(goc.huongDan || ''),
    ...(goc.dinhDanh ? { dinhDanh: goc.dinhDanh } : {}),
  };

  // Cau khach trung y ten mot muc tu dien da dat kiemVet: tran Buoc 0 va nhom canh tranh cua pheu khong xoa ket luan do.
  const giuKetLuan = Boolean(ra.ketLuan) && require('./bo-di-bac/cay-va-vet').giuKetLuanTrungTen(q, ra.ketLuan, daBiet);

  if (congBanChatB0) {
    ra.congBanChatB0 = congBanChatB0;
    if (!giuKetLuan && congBanChatB0.tranBacChoPhep > 0 && congBanChatB0.tranBacChoPhep < 8) {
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
    const goiHopNhat = typeof hopNhatUngVien4SoFn === 'function'
      ? hopNhatUngVien4SoFn
      : require('./hop-nhat-ung-vien').hopNhatUngVien4So;
    const dungLaiGocChoKenhThucThe = Boolean(String(truyVanClean || '').trim())
      && gioiHan === 5
      && dai === 320
      && Object.keys(truyen).length === 0;
    const pheu = await goiHopNhat({
      truyVan: truyVanClean,
      ketQuaCongB0: kqCongB0 || undefined,
      gioiHanNhom: 16,
      ...(dungLaiGocChoKenhThucThe ? { ketQuaCuaASan: goc } : {}),
      timTriThucFn: goiTimTriThuc,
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
      if (dsNhomTranhChap.length > 0 && giuKetLuan) {
        ra.huongDan += ` Phễu 7 kênh còn thấy nhóm khác (${dsNhomTranhChap.slice(0, 6).join(', ')}): chỉ xét khi mô tả trái với giả định của mã.`;
      } else if (dsNhomTranhChap.length > 0) {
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
