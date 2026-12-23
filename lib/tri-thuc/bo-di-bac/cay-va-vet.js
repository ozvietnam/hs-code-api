// lib/tri-thuc/bo-di-bac/cay-va-vet.js — Cây biểu thuế, trích dẫn nguyên văn, vết đi bậc, câu hỏi từ gói và kiểm neo Chương 98.
'use strict';

const { thongTinNutBieu, chuanMaBieu, chuanMaNut, laConChauBieu, conTrucTiepBieu } = require('../bac-bieu');
const { chu, ghim } = require('../ghim-toa-do');
const { loaiTruRa, tapSoat } = require('../loai-tru');
const { chuanKhop } = require('../thuc-the');
const { duKienChuaNoi } = require('../du-kien-lo');
const { kiemKhungChuong98 } = require('../dinh-tuyen-loai-khac');
const {
  lamSachPhanTram,
  boDauThuong,
  chiChuSo,
  chuanChuong2,
  rutMaNhom4TuId,
  rutChuong2TuId,
} = require('./nen-tang');

/**
 * Lần ngược cây cha thực của data/luat-goc/bieu.jsonl từ nút đích về tới nhóm 4 số.
 * Bảo toàn mọi nút trung gian 5/6/7 số và mọi tầng tiêu đề quốc gia :tdN.
 * @param {string} maHoacId
 * @returns {string[]} danh sách id `bieu:...` từ bậc 4 xuống đích
 */
function chuoiNutTuBac4(maHoacId) {
  const ma = chuanMaNut(maHoacId);
  if (!ma) return [];
  const dichId = `bieu:${ma}`;
  if (chu(dichId) == null) return [];
  const ds = [];
  let cur = dichId;
  let dem = 0;
  while (cur && dem < 16) {
    if (chu(cur) != null) ds.push(cur);
    if (/^bieu:\d{4}$/.test(cur)) break;
    const info = thongTinNutBieu(cur);
    if (!info || !info.cha) break;
    cur = info.cha;
    dem += 1;
  }
  ds.reverse();
  if (!ds.length || !/^bieu:\d{4}$/.test(ds[0])) return [];
  return ds;
}

/** Chuẩn hóa cấp bậc số (4 | 6 | 7 | 8) cho một nút biểu (kể cả :tdN). */
function bacCuaNut(nutId) {
  const ma = chuanMaBieu(nutId);
  if (!ma) return null;
  if (ma.includes(':td')) return 7;
  if (ma.length <= 4) return 4;
  if (ma.length <= 6) return 6;
  if (ma.length === 7) return 7;
  return 8;
}

/** Tạo danh sách trích dẫn nguyên văn hợp lệ cho bước bậc 4 (kèm ít nhất 1 câu loại trừ đã soát nếu nhóm có tapSoat). */
function layTrichBac4(ma4, trichUuTien = []) {
  const id4 = `bieu:${ma4}`;
  const ra = [];
  const daCo = new Set();
  const them = (id, cauTxt) => {
    const k = String(id || '').trim();
    const txt = String(cauTxt ?? '').trim();
    if (!k || !txt || daCo.has(k)) return false;
    const g = ghim(k, txt);
    if (!g.ok) return false;
    daCo.add(k);
    ra.push({ id: k, cau: txt });
    return true;
  };

  if (chu(id4) != null) them(id4, chu(id4));

  const tap = tapSoat(ma4);
  let daCoLoaiTru = false;
  for (const t of Array.isArray(trichUuTien) ? trichUuTien : []) {
    const id = String(t?.id || '').trim();
    const txt = String(t?.cau || '').trim() || (chu(id) || '');
    if (!id || !txt) continue;
    const g = ghim(id, txt);
    if (!g.ok) continue;
    const chamTap = tap.size > 0 && (id.includes('#')
      ? tap.has(id)
      : (g.cau && g.cau.length ? g.cau.some((c) => tap.has(c)) : tap.has(id)));
    if (chamTap) {
      them(id, txt);
      daCoLoaiTru = true;
      break;
    }
  }

  if (tap.size > 0 && !daCoLoaiTru) {
    const uuTien = loaiTruRa(ma4).map((x) => x.id);
    for (const id of [...uuTien, ...tap]) {
      const txt = chu(id);
      if (!txt) continue;
      if (them(id, txt)) {
        daCoLoaiTru = true;
        break;
      }
    }
  }

  return ra;
}

/** Tạo danh sách trích dẫn nguyên văn cho bước bậc > 4 (nếu là nút Loại khác thì đính đủ phamViTru). */
function layTrichBuocDuoi(nutId, trichUuTien = []) {
  const ma = chuanMaNut(nutId);
  if (!ma) return [];
  const id = `bieu:${ma}`;
  const ra = [];
  const daCo = new Set();
  const them = (kId, txt) => {
    const k = String(kId || '').trim();
    const c = String(txt ?? '').trim();
    if (!k || !c || daCo.has(k)) return;
    if (!ghim(k, c).ok) return;
    daCo.add(k);
    ra.push({ id: k, cau: c });
  };

  if (chu(id) != null) them(id, chu(id));
  const info = thongTinNutBieu(id);
  if (info && info.loaiKhac && Array.isArray(info.phamViTru)) {
    for (const sId of info.phamViTru) {
      const c = chu(sId);
      if (c != null) them(sId, c);
    }
  }
  for (const t of Array.isArray(trichUuTien) ? trichUuTien : []) {
    const tId = String(t?.id || '').trim();
    const tCau = String(t?.cau || '').trim();
    if (tId && tCau) them(tId, tCau);
  }
  return ra;
}

/**
 * Dựng vết đầy đủ liền mạch từ bậc 4 xuống nút đích (xuyên cả 5/7 số và :tdN) kèm trích dẫn nguyên văn.
 * @param {string} maDich
 * @param {{ trichUuTien?: Array<{id: string, cau: string}> }} [tuyChon]
 */
function xayVetDayDuTuMa(maDich, tuyChon = {}) {
  const chuoi = chuoiNutTuBac4(maDich);
  if (!chuoi.length) return [];
  const uuTien = Array.isArray(tuyChon.trichUuTien) ? tuyChon.trichUuTien : [];
  return chuoi.map((nutId, idx) => {
    const ma = chuanMaBieu(nutId);
    const bac = bacCuaNut(nutId);
    const trich = idx === 0
      ? layTrichBac4(ma, uuTien)
      : layTrichBuocDuoi(nutId, uuTien.filter((t) => String(t?.id || '').startsWith(nutId)));
    return { bac, chon: nutId, trich };
  });
}

/** Kiểm tra mô tả/dữ kiện có mâu thuẫn trực diện với giả định (giaDinh) của kết luận 1 lượt Cửa A hay không. */
function laMauThuanGiaDinh(giaDinh = [], moTaDayDu = '', duKien = {}) {
  if (!Array.isArray(giaDinh) || !giaDinh.length) return false;
  const gd = boDauThuong(giaDinh.join(' '));
  const mt = boDauThuong(`${moTaDayDu} ${duKien.vatLieu || ''} ${duKien.chatLieu || ''}`);
  if (!mt) return false;
  if (/(plastic|nhua)/.test(gd)) {
    const mtKhangDinh = mt.replace(/\bkhong\s+(?:dung|phai|bang|lam bang|chua)\s+(?:nhua|plastic)\b/g, ' ');
    const laVatLieuKhac = /\b(kim loai|thep khong gi|inox|thep|sat|dong|nhom|go|thuy tinh|gom|su|vai|da that|cao su)\b/.test(mtKhangDinh);
    const coNhua = /\b(plastic|nhua|pvc|abs|pp|pe|pet|acrylic)\b/.test(mtKhangDinh);
    if (laVatLieuKhac && !coNhua) return true;
  }
  if (/(kim loai|thep|sat)/.test(gd) && /\b(bang nhua|bang plastic|bang go|bang thuy tinh)\b/.test(mt)) {
    return true;
  }
  return false;
}

/**
 * Khách còn chưa nói dữ kiện quyết mã của mục từ điển (chất liệu, con số, là bộ phận của máy nào). Còn thiếu thì mã chỉ là gợi ý:
 * không chốt một lượt, để bộ đi bậc hỏi và đi tiếp.
 */
function conThieuDuKienQuyetMa(cauKhach, ketLuan, duKien = {}) {
  const dk = duKien || {};
  const them = [dk.material, dk.vatLieu, dk.chatLieu, dk.congDung, dk.purpose, dk.kichThuoc, dk.thongSo].filter((x) => typeof x === 'string').join(' ; ');
  return duKienChuaNoi(`${cauKhach || ''} ; ${them}`, { ma: ketLuan?.ma, giaDinh: ketLuan?.khachChuaNoi }).length > 0;
}

/**
 * Kết luận của từ điển có được đứng trước trần bậc của Bước 0 và trước nhóm cạnh tranh của phễu không. Phải đủ bốn điều:
 *   1. câu khách trùng Y TÊN (sau chuanKhop) với chính mục cho kết luận; trùng một phần không tính;
 *   2. vết của mục đó đạt kiemVet (ketLuan.daKiemVet);
 *   3. câu khách và chất liệu đã biết không trái giả định của mục;
 *   4. khách đã nói đủ dữ kiện quyết mã của mục.
 * Điều 2 là cần: "Dây Curoa" trùng y tên mục chốt 3926.90.53, nhưng mã đó chỉ đúng nhờ giả định nhựa PU (dây cao su là 40.10) và vết
 * của mục chưa đạt; ca đó phải theo phễu.
 */
function giuKetLuanTrungTen(cauKhach, ketLuan, duKien = {}) {
  if (!ketLuan || ketLuan.daKiemVet !== true) return false;
  const cau = chuanKhop(cauKhach);
  if (!cau || cau !== chuanKhop(ketLuan.thucThe) || conThieuDuKienQuyetMa(cauKhach, ketLuan, duKien)) return false;
  const dk = duKien || {};
  const chatLieu = [dk.material, dk.vatLieu, dk.chatLieu].filter(Boolean).map((x) => `bằng ${x}`).join(' ; ');
  return ![cau, `${cau} ${chatLieu}`].some((t) => laMauThuanGiaDinh(ketLuan.giaDinh, t));
}

/** Chuẩn hóa đối tượng mayChu cho S2 (may-chu-bo-phan.js). */
function chuanHoaMayChuChoS2(dauVao = {}) {
  const mc = dauVao.mayChu || dauVao.duKien?.mayChu || null;
  if (!mc || typeof mc !== 'object') return null;
  const maSo = chiChuSo(mc.ma8 || mc.phanNhom || mc.maHs || mc.nhom || '');
  return {
    ten: mc.ten || mc.tenHang || '',
    nhom: mc.nhom || (maSo.length >= 4 ? maSo.slice(0, 4) : null),
    phanNhom: mc.phanNhom || (maSo.length >= 6 ? maSo.slice(0, 6) : null),
    ma8: mc.ma8 || (maSo.length >= 8 ? maSo.slice(0, 8) : null),
    duKien: mc.duKien || {},
  };
}

/** Trích các nhóm 4 số ứng viên từ kết quả Cửa A (timTriThuc), đã khử trùng và giữ thứ tự ưu tiên. */
function tachUngVien4TuCuaA(cuaA) {
  const ds = [];
  const them = (id) => {
    const m4 = rutMaNhom4TuId(id);
    if (m4 && !ds.includes(m4)) ds.push(m4);
  };
  if (cuaA?.ketLuan?.ma) them(cuaA.ketLuan.ma);
  if (cuaA?.hoiKhach?.ungVien) cuaA.hoiKhach.ungVien.forEach(them);
  for (const e of cuaA?.thucThe || []) {
    if (e.chot?.ma) them(e.chot.ma);
    for (const t of e.thuoc || []) them(t.nut);
  }
  for (const c of cuaA?.cau || []) them(c.nut || c.id);
  return ds;
}

/** Trích các chương 2 số chạm được từ Cửa A, chuongDuKien và ungVien4 truyền tường minh. */
function tachChuongTuCuaA(cuaA, chuongDuKien = null, ungVien4Truyen = []) {
  const ds = [];
  const them = (v) => {
    const ch = chuanChuong2(v);
    if (ch && !ds.includes(ch)) ds.push(ch);
  };
  if (chuongDuKien) them(chuongDuKien);
  for (const u of Array.isArray(ungVien4Truyen) ? ungVien4Truyen : []) them(rutChuong2TuId(u));
  for (const m4 of tachUngVien4TuCuaA(cuaA)) them(m4.slice(0, 2));
  for (const c of cuaA?.cau || []) {
    const ch = rutChuong2TuId(c.nut || c.id);
    if (ch) them(ch);
  }
  return ds;
}

/** Chuẩn hóa trần N cho tuỳ chọn gộp bậc cây biểu (mặc định 0 = TẮT; chỉ bật khi số nguyên >= 2). */
function chuanTranGopBacCay(raw) {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 2 ? n : 0;
}

/**
 * Mở rộng lát cắt lựa chọn xuống bậc sâu nhất trên cây biểu sao cho tổng số lựa chọn chưa vượt trần `tranN` (tới bậc 8 số).
 * Khi không thể gộp xuống sâu hơn (tức bậc con kế tiếp vượt trần N), trả `daGop: false` để giữ nguyên hành vi 1 bậc.
 */
function moRongLatCatCayBieu(nutGoc, luaChonGoc, tranN) {
  const tran = chuanTranGopBacCay(tranN);
  const gocId = chuanMaNut(nutGoc) ? `bieu:${chuanMaNut(nutGoc)}` : null;
  if (tran < 2 || !gocId || !Array.isArray(luaChonGoc) || luaChonGoc.length < 2 || luaChonGoc.length > tran) {
    return { daGop: false, latCat: [] };
  }

  let latCat = luaChonGoc.map((l) => {
    const van = chu(l.id);
    const chuGoc = van != null ? van : String(l.chu || '');
    return {
      id: l.id,
      duongDi: [{ id: l.id, chu: chuGoc }],
    };
  });
  let daMoRong = false;

  for (let buoc = 0; buoc < 8; buoc += 1) {
    let coCon = false;
    const latCatKe = [];
    for (const item of latCat) {
      const dsCon = conTrucTiepBieu(item.id).filter((id) => chu(id) != null);
      if (dsCon.length === 0) {
        latCatKe.push(item);
        continue;
      }
      coCon = true;
      for (const conId of dsCon) {
        latCatKe.push({
          id: conId,
          duongDi: [...item.duongDi, { id: conId, chu: chu(conId) }],
        });
      }
    }
    if (!coCon || latCatKe.length > tran) break;
    latCat = latCatKe;
    daMoRong = true;
  }

  if (!daMoRong) return { daGop: false, latCat: [] };

  // Sau khi đã gộp bậc, nếu nhánh nào là chuỗi một con thì đi thẳng tới cuối chuỗi một con (không làm tăng số lựa chọn).
  latCat = latCat.map((item) => {
    let curId = item.id;
    const duongDi = [...item.duongDi];
    for (let k = 0; k < 8; k += 1) {
      const dsCon = conTrucTiepBieu(curId).filter((id) => chu(id) != null);
      if (dsCon.length !== 1) break;
      const conId = dsCon[0];
      curId = conId;
      duongDi.push({ id: conId, chu: chu(conId) });
    }
    return { id: curId, duongDi };
  });

  return { daGop: true, latCat };
}

/** Nối nguyên văn chữ biểu thuế của đường đi từ dưới nút đang đứng tới nút đích theo thứ tự bậc (bỏ dòng lặp nguyên văn liền kề của nút suyRa). */
function nhanDuongDiNguyenVan(duongDi = []) {
  const ra = [];
  for (const buoc of duongDi) {
    const txt = String(buoc?.chu ?? '').trim();
    if (!txt) continue;
    if (ra.length > 0 && ra[ra.length - 1] === txt) continue;
    ra.push(txt);
  }
  return ra.join(' → ');
}

const GIA_TRI_LOI_THOAT_CAY_BIEU = 'KHONG_MUC_NAO_DUNG';
const NHAN_LOI_THOAT_CAY_BIEU = 'Không mục nào đúng với hàng của tôi';

/** Tách id nút `bieu:...` từ khoá câu hỏi `chon_duoi_bieu_<mã>`; trả null nếu không phải khoá hợp lệ có thật trong biểu. */
function nutTuKhoaChonDuoi(khoa) {
  const s = String(khoa || '').trim();
  if (!s.startsWith('chon_duoi_bieu_')) return null;
  const duoi = s.slice('chon_duoi_bieu_'.length).replace(/_td(\d+)/g, ':td$1');
  const ma = chuanMaNut(duoi);
  if (!ma) return null;
  const id = `bieu:${ma}`;
  return thongTinNutBieu(id) ? id : null;
}

/** Tập hợp các lựa chọn hợp lệ tại `nutId` dưới ngưỡng `tranGop` (khớp đúng tập lựa chọn của `dungCauHoiTuGoi`). */
function tapLuaChonCayBieuTaiNut(nutId, tranGop = 0) {
  const ma = chuanMaNut(nutId);
  if (!ma) return new Set();
  const id = `bieu:${ma}`;
  const dsCon = conTrucTiepBieu(id)
    .filter((conId) => chu(conId) != null)
    .map((conId) => ({ id: conId, chu: chu(conId) }));
  if (!dsCon.length) return new Set();
  const tran = chuanTranGopBacCay(tranGop);
  if (tran >= 2) {
    const mr = moRongLatCatCayBieu(id, dsCon, tran);
    if (mr.daGop && mr.latCat.length) return new Set(mr.latCat.map((x) => x.id));
  }
  return new Set(dsCon.map((x) => x.id));
}

/**
 * Dựng câu hỏi có căn cứ từ diemMoHo (hỗ trợ cả string lẫn array từ goi-bac.js), cuaA.hoiKhach (nếu đúng bậc)
 * hoặc từ danh sách lựa chọn cùng cấp của goiBac (hoặc lát cắt nhiều bậc khi `tuyChon.gopBacCay >= 2`).
 * Luật N1 (#3061): khi nút còn >= 2 nhánh con, câu mở moHo_* không được đứng một mình chặn câu cây biểu chon_duoi_*.
 */
function dungCauHoiTuGoi(goi, lyDoThem = '', cuaA = null, tuyChon = {}) {
  const luaChon = Array.isArray(goi?.luaChon) ? goi.luaChon : [];

  // Ưu tiên câu hỏi chuẩn từ Cửa A khi đúng bậc 6 của nhóm mà Cửa A yêu cầu hỏi (vd "Máy cưa xích" dưới bieu:8467)
  if (
    cuaA?.hoiKhach
    && Array.isArray(cuaA.hoiKhach.cauHoi)
    && cuaA.hoiKhach.cauHoi.length > 0
    && goi?.nut
    && (cuaA.hoiKhach.ungVien || []).some((u) => u === goi.nut)
  ) {
    return cuaA.hoiKhach.cauHoi.slice(0, 2).map((cau, i) => ({
      khoa: `cuaA_bac${cuaA.hoiKhach.bac || 6}_${i + 1}`,
      noiDung: lamSachPhanTram(cau),
      luaChon: luaChon.map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
      canCuCau: luaChon.filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
    }));
  }

  // Hỗ trợ cả m.hoiKhach dạng string (goi-bac.js) và dạng mảng
  const moHoHoi = (Array.isArray(goi?.diemMoHo) ? goi.diemMoHo : [])
    .map((m) => {
      if (!m || !/CHƯA ĐỦ DỮ KIỆN/i.test(String(m.ketLuan || ''))) return null;
      const cau = Array.isArray(m.hoiKhach)
        ? String(m.hoiKhach[0] || '').trim()
        : (typeof m.hoiKhach === 'string' ? m.hoiKhach.trim() : '');
      return cau ? { m, cau } : null;
    })
    .filter(Boolean)
    .slice(0, 3);
  const cauMoHo = moHoHoi.map(({ m, cau }, i) => {
    const dsIdLuat = Array.isArray(m.luat)
      ? m.luat
      : (m.luat && typeof m.luat === 'object' ? Object.keys(m.luat) : []);
    return {
      khoa: `moHo_${m.id || i + 1}`,
      noiDung: lamSachPhanTram(cau),
      canCuCau: dsIdLuat.filter((id) => chu(id) != null).slice(0, 3).map((idCau) => ({ idCau })),
    };
  });

  const tranGop = chuanTranGopBacCay(tuyChon?.gopBacCay);
  const moRong = tranGop >= 2 ? moRongLatCatCayBieu(goi?.nut, luaChon, tranGop) : { daGop: false, latCat: [] };

  let cauCayBieu;
  if (moRong.daGop && moRong.latCat.length >= 2) {
    const tenNhanh = moRong.latCat
      .slice(0, 4)
      .map((it) => `${it.id.replace(/^bieu:/, '')} (${String(it.duongDi[it.duongDi.length - 1]?.chu || '').replace(/^[-\s]+/, '').slice(0, 60)})`)
      .join('; ');
    const cau = lyDoThem
      ? `${lyDoThem} Cần bổ sung dữ kiện kỹ thuật để chọn đúng một nhánh dưới ${goi.nut}: ${tenNhanh}?`
      : `Cần bổ sung dữ kiện kỹ thuật (công dụng, vật liệu hoặc thông số) để chọn đúng một nhánh dưới ${goi.nut}: ${tenNhanh}?`;
    const canCuMap = new Map();
    for (const item of moRong.latCat) {
      for (const b of item.duongDi) {
        if (b?.id && chu(b.id) != null && !canCuMap.has(b.id)) {
          canCuMap.set(b.id, { idCau: b.id });
        }
      }
    }
    cauCayBieu = {
      khoa: `chon_duoi_${String(goi.nut).replace(/[^a-zA-Z0-9_]/g, '_')}`,
      noiDung: lamSachPhanTram(cau),
      luaChon: moRong.latCat.map((item) => {
        const ma = chuanMaBieu(item.id);
        return {
          value: item.id,
          labelVi: lamSachPhanTram(nhanDuongDiNguyenVan(item.duongDi) || item.id),
          ...(ma ? { giu: [ma] } : {}),
        };
      }),
      canCuCau: [...canCuMap.values()],
    };
  } else {
    const tenNhanh = luaChon
      .slice(0, 4)
      .map((l) => `${l.id.replace(/^bieu:/, '')} (${String(l.chu || '').replace(/^[-\s]+/, '').slice(0, 60)})`)
      .join('; ');
    const cau = lyDoThem
      ? `${lyDoThem} Cần xác nhận hàng thuộc nhánh nào dưới ${goi?.nut || 'bậc 4'}: ${tenNhanh}?`
      : `Cần bổ sung dữ kiện kỹ thuật (công dụng, vật liệu hoặc thông số) để chọn đúng một nhánh dưới ${goi?.nut || 'bậc 4'}: ${tenNhanh}?`;
    cauCayBieu = {
      khoa: `chon_duoi_${String(goi?.nut || 'bac4').replace(/[^a-zA-Z0-9_]/g, '_')}`,
      noiDung: lamSachPhanTram(cau),
      luaChon: luaChon.map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
      canCuCau: luaChon.filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
    };
  }

  if (tuyChon && tuyChon.loiThoatCayBieu && Array.isArray(cauCayBieu.luaChon) && cauCayBieu.luaChon.length >= 2) {
    cauCayBieu.luaChon.push({
      value: GIA_TRI_LOI_THOAT_CAY_BIEU,
      labelVi: NHAN_LOI_THOAT_CAY_BIEU,
      phuDinhNhanh: true,
      giu: [],
    });
  }

  if (luaChon.length >= 2) {
    return cauMoHo.length ? [cauCayBieu, ...cauMoHo] : [cauCayBieu];
  }
  if (cauMoHo.length) return cauMoHo;
  return [cauCayBieu];
}

/**
 * Thu thập mọi điểm mơ hồ (diemMoHo) trên các gói đã đi qua thành cảnh báo ranh giới kèm căn cứ nguyên văn (N1, #3061).
 * @param {Array<object>} [dsGoi=[]]
 */
function trichCanhBaoDiemMoHo(dsGoi = []) {
  if (!Array.isArray(dsGoi) || !dsGoi.length) return [];
  const ra = [];
  const daCo = new Set();
  for (const goi of dsGoi) {
    if (!goi || typeof goi !== 'object' || goi.loi) continue;
    const dsMoHo = Array.isArray(goi.diemMoHo) ? goi.diemMoHo : [];
    for (const m of dsMoHo) {
      if (!m || typeof m !== 'object') continue;
      const khoaTrung = `${goi.nut || ''}::${m.id || m.van || ''}`;
      if (daCo.has(khoaTrung)) continue;
      daCo.add(khoaTrung);

      const dsIdLuat = Array.isArray(m.luat)
        ? m.luat
        : (m.luat && typeof m.luat === 'object' ? Object.keys(m.luat) : []);
      const daId = new Set();
      const canCuCau = [];
      for (const rawId of dsIdLuat) {
        const idCau = String(rawId || '').trim();
        if (!idCau || daId.has(idCau)) continue;
        const nguyenVan = chu(idCau);
        if (nguyenVan == null) continue;
        daId.add(idCau);
        canCuCau.push({ idCau, nguyenVan });
      }
      if (!canCuCau.length && goi.nut && chu(goi.nut) != null) {
        canCuCau.push({ idCau: goi.nut, nguyenVan: chu(goi.nut) });
      }

      const hoi = Array.isArray(m.hoiKhach)
        ? String(m.hoiKhach[0] || '').trim()
        : (typeof m.hoiKhach === 'string' ? m.hoiKhach.trim() : '');

      ra.push({
        id: String(m.id || `moHo_${ra.length + 1}`),
        nut: goi.nut || null,
        van: lamSachPhanTram(String(m.van || '')),
        ketLuan: m.ketLuan ? lamSachPhanTram(String(m.ketLuan)) : null,
        ...(hoi ? { hoiKhach: lamSachPhanTram(hoi) } : {}),
        canCuCau,
      });
    }
  }
  return ra;
}

/** Chuẩn hóa nhánh con trực tiếp trong goi.luaChon dẫn tới mã mục tiêu (trùng khớp hoặc là tổ tiên thực trên cây biểu). */
function timNhanhDanToi(luaChon, maMucTieu) {
  const ma = chuanMaNut(maMucTieu);
  if (!ma) return null;
  const dichId = `bieu:${ma}`;
  for (const l of luaChon || []) {
    if (l.id === dichId) return l.id;
  }
  for (const l of luaChon || []) {
    if (laConChauBieu(l.id, dichId)) return l.id;
  }
  return null;
}

/**
 * Bộ kiểm an toàn khóa neo bậc (T2/T3) và hàng rào Chương 98 trên toàn bộ vết (chống LLM / SUA_VET lách rào).
 */
function kiemNeoVaChuong98(vetKiem = [], { ungVien4 = [], nhom4DauVao = null, phanNhom6DauVao = null, hoiChuong98 = false, query = '' } = {}) {
  if (!Array.isArray(vetKiem) || vetKiem.length === 0) return { ok: true };
  for (const buoc of vetKiem) {
    const ma = chuanMaBieu(buoc?.chon);
    if (!ma) return { ok: false, lyDo: `Nút vết không hợp lệ (${buoc?.chon || 'trống'}).` };
    const maSo = ma.replace(/:td\d+/g, '');
    const loc98 = kiemKhungChuong98([maSo], { query, hoiChuong98 });
    if (loc98.removed > 0) {
      return { ok: false, lyDo: `Vi phạm hàng rào Chương 98 tại nút ${buoc.chon} khi khách không yêu cầu Chương 98.` };
    }
  }
  const nhomDau = rutMaNhom4TuId(vetKiem[0]?.chon);
  if (!nhomDau) return { ok: false, lyDo: 'Bước đầu của vết không phải nhóm 4 số.' };
  if (nhom4DauVao && nhomDau !== nhom4DauVao.slice(0, 4)) {
    return { ok: false, lyDo: `Vết lệch neo nhóm 4 số (${nhomDau} khác ${nhom4DauVao.slice(0, 4)}).` };
  }
  if (ungVien4.length > 0 && !ungVien4.includes(nhomDau)) {
    return { ok: false, lyDo: `Nhóm 4 số ${nhomDau} nằm ngoài tập ứng viên hợp lệ (${ungVien4.join(', ')}).` };
  }
  if (phanNhom6DauVao) {
    const pn6 = phanNhom6DauVao.slice(0, 6);
    const diQuaPn6 = vetKiem.some((b) => {
      const m = chuanMaBieu(b?.chon) || '';
      return m === phanNhom6DauVao || m.replace(/:td\d+/g, '').startsWith(pn6);
    });
    if (!diQuaPn6) {
      return { ok: false, lyDo: `Vết lệch neo phân nhóm 6 số ${phanNhom6DauVao}.` };
    }
  }
  return { ok: true };
}

module.exports = {
  chuoiNutTuBac4,
  bacCuaNut,
  layTrichBac4,
  layTrichBuocDuoi,
  xayVetDayDuTuMa,
  laMauThuanGiaDinh,
  giuKetLuanTrungTen,
  conThieuDuKienQuyetMa,
  chuanHoaMayChuChoS2,
  tachUngVien4TuCuaA,
  tachChuongTuCuaA,
  chuanTranGopBacCay,
  moRongLatCatCayBieu,
  nhanDuongDiNguyenVan,
  nutTuKhoaChonDuoi,
  tapLuaChonCayBieuTaiNut,
  GIA_TRI_LOI_THOAT_CAY_BIEU,
  NHAN_LOI_THOAT_CAY_BIEU,
  dungCauHoiTuGoi,
  trichCanhBaoDiemMoHo,
  timNhanhDanToi,
  kiemNeoVaChuong98,
};
