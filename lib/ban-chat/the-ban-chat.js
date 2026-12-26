// lib/ban-chat/the-ban-chat.js — THẺ BẢN CHẤT hai mặt của một sổ tay nhóm 4 số (ADR-0023 mục 5). Tất định, 0 LLM.
//
// Mặt máy (`dungThe`): với từng nét của thước 5 nét, nhóm dùng trục nào, ở bậc 4 / 6 / 8, căn cứ thuộc lớp nào.
// Mặt người (`veTheNguoiDoc`): chữ thường sinh từ đúng dữ liệu mặt máy, không thêm nhận định.
// Thuần: nhận đối tượng sổ tay và (tuỳ chọn) danh sách thông báo của nhóm; việc đọc tệp nằm ở scripts/ban-chat/sinh-the.mjs.
'use strict';

const { napBangTruc, trucCuaDuKien, CHUA_XEP } = require('./bang-truc');
const { duyetDieuKien } = require('./duyet-dieu-kien');
const { tangCanCu } = require('./tang-can-cu');
const { timNetTrongLoiVan } = require('./net-trong-loi-van');
const { timNetTrongTenDong } = require('./net-trong-ten-dong');
const { boVeCaHai, chiTrongVeCaHai } = require('./ve-ca-hai');
const { chuGiaiApCho } = require('./chu-giai-goi-nhom');

const PHIEN_BAN = 'the-ban-chat@2';
// Ba trạng thái của một nét (L6: chưa kiểm khác không có).
//   CO          máy thấy nhóm dùng nét này: sổ tay có điều kiện trên trục của nét, hoặc tên nhóm tự nêu,
//               hoặc tên phân nhóm, dòng thuế tự nêu (trường trongTenDong, chỉ khi nơi gọi truyền them.tenDong);
//               hoặc mô hình tại chỗ thấy và đã đọc lại (trường trongHaiPhieu, chỉ khi nơi gọi truyền them.haiPhieu);
//               hoặc máy sót mà người soát chỉ ra đúng dòng và cụm từ (trường nguoiSoatThay).
//   CHUA_THAY   máy chưa thấy và chưa ai kiểm. KHÔNG có nghĩa là nhóm không dùng nét này.
//   KHONG_DUNG  người soát đã xác nhận nhóm không dùng nét này, có tên người soát và ngày. Máy không tự kết luận.
const TRANG_THAI_NET = Object.freeze(['CO', 'CHUA_THAY', 'KHONG_DUNG']);
const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;

/** Lời xác nhận "không dùng" chỉ có giá trị khi nêu được người soát và ngày soát. */
// Lời xác nhận "không dùng" là việc của NGƯỜI soát. Tên trông như máy, mô hình hay trợ lý tự động thì không được nhận:
// khi đó nét giữ CHUA_THAY (chưa kiểm), không thành KHONG_DUNG.
const RE_TEN_MAY = /(claude|gpt|gemini|gemma|qwen|llama|deepseek|copilot|cursor|hermes|\bllm\b|\bbot\b|\bagent\b|\bai\b|mô hình|máy)/i;
function docXacNhan(x) {
  if (!x || typeof x !== 'object') return null;
  const nguoiSoat = typeof x.nguoiSoat === 'string' ? x.nguoiSoat.trim().slice(0, 80) : '';
  if (RE_TEN_MAY.test(nguoiSoat)) return null;
  const ngay = typeof x.ngay === 'string' && RE_NGAY.test(x.ngay) ? x.ngay : '';
  // theo: chữ ký đến từ một quyết định chung (ký cả cụm, hoặc một định nghĩa), không phải người soát đọc riêng ô này.
  const theo = typeof x.theo === 'string' && /^(cum:[A-Z]|dinh-nghia:[a-z-]{3,40})$/.test(x.theo) ? x.theo : null;
  return nguoiSoat && ngay ? { nguoiSoat, ngay, ...(theo ? { theo } : {}) } : null;
}
const CAC_BAC = [4, 6, 8];
const gonChu = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
/**
 * Lời "có dùng, máy sót" chỉ có giá trị khi người soát ký tên, trục thuộc đúng nét, và cụm từ chép đúng chữ từ ô trích
 * của mã đó trong sổ tay; với mã 4 số thì chép từ tên nhóm. Sai một điều thì bỏ qua: nét giữ trạng thái cũ.
 */
function docCoDung(x, { nhom, idNet, soTay, tenNhom, bangTruc }) {
  const ky = docXacNhan(x);
  if (!ky) return null;
  const truc = bangTruc.get(x.truc);
  const ma = String(x.ma || ''); const trich = gonChu(x.trich);
  if (!truc || truc.net !== idNet || !/^(\d{4}|\d{6}|\d{8})$/.test(ma) || !ma.startsWith(String(nhom)) || trich.length < 2) return null;
  if (ma.length === 4) return gonChu(tenNhom && tenNhom.nguyenVan).includes(trich) ? { truc: x.truc, ma, bac: 4, trich: trich.slice(0, TRAN_VI_DU), ...ky } : null;
  if (trich.length < 4) return null;
  const hang = ma.length === 8 ? soTay && soTay.dong8 : soTay && soTay.tieuChi6;
  const co = Object.values(hang && typeof hang === 'object' ? hang : {}).some((d) => d && String(ma.length === 8 ? d.hs : d.hs6) === ma && gonChu(d.trich).includes(trich));
  return co ? { truc: x.truc, ma, bac: ma.length, trich: trich.slice(0, TRAN_VI_DU), ...ky } : null;
}
const TRAN_VI_DU = 160;
/**
 * Ô mô hình tại chỗ thấy và đã đọc lại: chỉ nhận khi trục thuộc đúng nét và cụm từ có nguyên văn trong tên nhóm (mã 4 số)
 * hoặc tên phân nhóm, dòng thuế mang đúng mã đó. Biểu đổi chữ thì ô tự mất, nét trở về CHUA_THAY.
 * Cụm từ chỉ nằm trong vế "đã hoặc chưa", "có hoặc không" thì không nhận (chiTrongVeCaHai).
 * Có trường chuGiai thì cụm từ phải nằm nguyên văn trong đúng nút luật đó, và nút ấy phải áp cho nhóm này (chuGiaiApCho):
 * chú giải của Chương hoặc Phần chứa nhóm, câu ghi áp cho toàn bộ Danh mục, hoặc câu ở nơi khác gọi đích danh nhóm.
 * Điều kiện vào nhóm nên ma là mã 4 số. Mã dài hơn chỉ nhận khi có trường chu: chữ luật định nghĩa, có thật trong tên dòng đó.
 */
function docHaiPhieu(x, { nhom, idNet, tenNhom, tenDong, chuGiai, bangTruc }) {
  if (!x || typeof x !== 'object') return null;
  const truc = bangTruc.get(x.truc); const ma = String(x.ma || ''); const trich = gonChu(x.trich);
  if (!truc || truc.net !== idNet || !/^\d{4,8}$/.test(ma) || !ma.startsWith(String(nhom)) || trich.length < 2) return null;
  if (x.chuGiai !== undefined) {
    const id = String(x.chuGiai); const chuCg = gonChu(chuGiai && chuGiai[id]);
    if (!chuCg.includes(trich) || chiTrongVeCaHai(chuCg, trich) || !chuGiaiApCho(id, chuCg, nhom)) return null;
    const bac = ma.length === 4 ? 4 : (ma.length <= 6 ? 6 : 8);
    if (bac !== 4) {
      const chu = gonChu(x.chu).toLowerCase(); const co = (c) => gonChu(c).toLowerCase().includes(chu);
      if (chu.length < 4 || !(co(chuCg) || co(chuGiai[id.replace(/:[^:]+$/, '')])) || !(Array.isArray(tenDong) ? tenDong : []).some((d) => d && String(d.ma) === ma && co(d.nguyenVan))) return null;
    }
    return { truc: x.truc, ma, bac, chuGiai: id, trich: trich.slice(0, TRAN_VI_DU) };
  }
  const chu = ma.length === 4 ? [tenNhom && tenNhom.nguyenVan] : (Array.isArray(tenDong) ? tenDong : []).filter((d) => d && String(d.ma) === ma).map((d) => d.nguyenVan);
  if (!chu.some((c) => gonChu(c).includes(trich) && !chiTrongVeCaHai(gonChu(c), trich))) return null;
  return { truc: x.truc, ma, bac: ma.length === 4 ? 4 : (ma.length <= 6 ? 6 : 8), trich: trich.slice(0, TRAN_VI_DU) };
}
// Mốc "thông báo mới" (ADR-0023 mục 7): ngày Danh mục đang áp dụng có hiệu lực — TT 31/2022/TT-BTC.
const MOC_DANH_MUC = '2022-12-01';

const catGon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, TRAN_VI_DU);
const cong = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

/**
 * Dựng mặt máy của thẻ.
 * @param {string} nhom mã nhóm 4 số
 * @param {object} soTay nội dung data/so-tay/<nhóm>.json
 * @param {{thongBao?: Array<{so:string, ngay:string, ma:string}>, tenNhom?: {idNut:string, nguyenVan:string},
 *   xacNhanKhongDung?: Record<string, {nguoiSoat:string, ngay:string}>}} [them]
 *   tenDong: tên phân nhóm và dòng thuế của nhóm [{ma, nguyenVan}] theo kho biểu. Đường khách không truyền nên không đổi.
 *   xacNhanKhongDung: lời người soát xác nhận nét nào nhóm này không dùng (khoá là id của nét).
 *   xacNhanCoDung: lời người soát chỉ ra nét nhóm có dùng mà máy sót, kèm trục, mã và cụm từ trích (docCoDung).
 */
function dungThe(nhom, soTay, them = {}) {
  const { bang, truc: bangTruc } = napBangTruc();
  const theoTruc = new Map();
  const ngoaiThuoc = {};
  const chuaKhai = new Set();
  const lopToanThe = {};
  let soDieuKien = 0; let chuaXep = 0;

  duyetDieuKien(soTay, (dk, nc) => {
    soDieuKien += 1;
    const x = trucCuaDuKien(dk.fact);
    if (!x) { chuaKhai.add(dk.fact); chuaXep += 1; return; }
    if (x.truc === CHUA_XEP) { chuaXep += 1; return; }
    const cc = tangCanCu(nc.nguon, nc.trich);
    cong(lopToanThe, cc.lop);
    if (!x.net) { cong(ngoaiThuoc, x.truc); return; }
    if (!theoTruc.has(x.truc)) theoTruc.set(x.truc, { id: x.truc, soDieuKien: 0, bac: {}, canCu: {}, duKien: new Map(), viDu: null });
    const t = theoTruc.get(x.truc);
    t.soDieuKien += 1;
    if (nc.bac) cong(t.bac, String(nc.bac));
    cong(t.canCu, cc.lop);
    t.duKien.set(dk.fact, (t.duKien.get(dk.fact) || 0) + 1);
    // Ví dụ: ưu tiên câu có căn cứ lớp LUAT, rồi tới câu đầu tiên gặp.
    if (nc.trich && (!t.viDu || (t.viDu.lop !== 'LUAT' && cc.lop === 'LUAT'))) {
      t.viDu = { ma: nc.ma, bac: nc.bac, nguon: nc.nguon, lop: cc.lop, idNut: cc.idNut, trich: catGon(nc.trich) };
    }
  });

  // Lời văn tên nhóm (lớp LUAT) tự nêu nét nào: đó là bản chất ở bậc 4 số, kể cả khi sổ tay không có điều kiện vào nhóm.
  const tenNhom = them.tenNhom && them.tenNhom.nguyenVan ? them.tenNhom : null;
  // vế "đã hoặc chưa", "có hoặc không": luật nhận cả hai trường hợp nên không phải nét phân biệt
  const trongLoiVan = tenNhom ? timNetTrongLoiVan(boVeCaHai(tenNhom.nguyenVan), { chuong: String(nhom).slice(0, 2) }) : [];

  const trongDong = timNetTrongTenDong(nhom, them.tenDong, (t) => (bangTruc.get(t) || {}).net || null);

  const net = {};
  for (const n of bang.net) {
    const cacTruc = [...theoTruc.values()].filter((t) => bangTruc.get(t.id).net === n.id)
      .sort((a, b) => b.soDieuKien - a.soDieuKien || a.id.localeCompare(b.id))
      .map((t) => ({
        id: t.id,
        soDieuKien: t.soDieuKien,
        bac: Object.fromEntries(CAC_BAC.map((b) => [String(b), t.bac[String(b)] || 0])),
        bacSomNhat: CAC_BAC.find((b) => t.bac[String(b)]) || null,
        canCu: Object.fromEntries(Object.entries(t.canCu).sort()),
        duKien: [...t.duKien.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([ten]) => ten),
        viDu: t.viDu,
      }));
    const tong = cacTruc.reduce((s, t) => s + t.soDieuKien, 0);
    const loiVan = trongLoiVan.filter((x) => bangTruc.get(x.truc).net === n.id);
    const coNguonCu = tong > 0 || loiVan.length > 0;
    const nguoiSoatThay = coNguonCu ? null : docCoDung((them.xacNhanCoDung || {})[n.id], { nhom, idNet: n.id, soTay, tenNhom, bangTruc });
    // Tên dòng chỉ lấp ô còn trống: không đổi bậc của nét đã có nguồn, không thay lời người soát đã ký.
    const tenDong = coNguonCu || nguoiSoatThay ? [] : (trongDong[n.id] || []);
    // Nguồn yếu nhất, xét sau cùng. Đường khách không truyền haiPhieu nên không đổi.
    const haiPhieu = coNguonCu || nguoiSoatThay || tenDong.length ? null : docHaiPhieu((them.haiPhieu || {})[n.id], { nhom, idNet: n.id, tenNhom, tenDong: them.tenDong, chuGiai: them.chuGiai, bangTruc });
    const mayThay = coNguonCu || tenDong.length > 0 || Boolean(haiPhieu);
    // Máy thấy thì là CO, kể cả khi có lời xác nhận ngược lại (cổng kiểm báo chỗ mâu thuẫn đó).
    // Có chữ luật chỉ ra thì "có dùng" thắng "không dùng".
    const xacNhan = mayThay || nguoiSoatThay ? null : docXacNhan((them.xacNhanKhongDung || {})[n.id]);
    net[n.id] = {
      trangThai: mayThay || nguoiSoatThay ? 'CO' : (xacNhan ? 'KHONG_DUNG' : 'CHUA_THAY'),
      ...(xacNhan ? { xacNhan } : {}),
      ...(nguoiSoatThay ? { nguoiSoatThay } : {}),
      soDieuKien: tong,
      bacSomNhat: loiVan.length ? 4 : ([...cacTruc.map((t) => t.bacSomNhat), ...tenDong.map((d) => d.bac), haiPhieu && haiPhieu.bac].filter(Boolean).sort((a, b) => a - b)[0] || (nguoiSoatThay ? nguoiSoatThay.bac : null)),
      trongLoiVanNhom: loiVan,
      trongTenDong: tenDong,
      ...(haiPhieu ? { trongHaiPhieu: haiPhieu } : {}),
      truc: cacTruc,
      // Cột chứng từ (ADR-0023 mục 5): chỉ ghi khi có nguồn dẫn. Chưa ai dẫn nguồn cho nhóm này.
      chungTu: { trangThai: 'CHUA_KIEM', danhSach: [] },
    };
  }

  const thongBao = Array.isArray(them.thongBao) ? them.thongBao : null;
  const tienLe = thongBao
    ? {
      trangThai: thongBao.length ? 'CO' : 'KHONG_CO',
      mocDanhMuc: MOC_DANH_MUC,
      tong: thongBao.length,
      tuMoc: thongBao.filter((t) => t.ngay >= MOC_DANH_MUC).length,
      truocMoc: thongBao.filter((t) => t.ngay < MOC_DANH_MUC).length,
      moiNhat: thongBao.map((t) => t.ngay).sort().pop() || null,
    }
    : { trangThai: 'CHUA_KIEM' };

  return {
    phienBan: PHIEN_BAN,
    nhom: String(nhom),
    bangTruc: bang.phienBan,
    soDieuKien,
    tenNhom: tenNhom ? { idNut: tenNhom.idNut, lop: 'LUAT', nguyenVan: tenNhom.nguyenVan } : { trangThai: 'CHUA_KIEM' },
    netDung: bang.net.filter((n) => net[n.id].trangThai === 'CO').sort((a, b) => net[b.id].soDieuKien - net[a.id].soDieuKien || a.so - b.so).map((n) => n.id),
    netChuaThay: bang.net.filter((n) => net[n.id].trangThai === 'CHUA_THAY').map((n) => n.id),
    net,
    ngoaiThuoc: Object.fromEntries(Object.entries(ngoaiThuoc).sort()),
    chuaXep,
    duKienChuaKhai: [...chuaKhai].sort(),
    canCu: Object.fromEntries(Object.entries(lopToanThe).sort()),
    tienLe,
  };
}

const TEN_LOP = {
  LUAT: 'lời văn Danh mục, biểu thuế và chú giải pháp lý',
  HUONG_DAN: 'tài liệu tra cứu (chú giải chi tiết HS, SEN, ý kiến WCO)',
  LUAT_CU: 'câu trích không còn thấy trong bản 2022',
  AI_GIAI_THICH: 'lời giải thích do AI viết, không phải căn cứ',
  VAN_BAN_CHUYEN_NGANH: 'văn bản chuyên ngành',
  KHONG_RO: 'chưa rõ nguồn',
};

const CHU_CHUA_THAY = 'Máy chưa thấy, chưa kiểm';
function chuTrangThai(x) {
  if (x.trangThai === 'CO') {
    if (!x.nguoiSoatThay) return 'Có';
    const { nguoiSoat, ngay, theo } = x.nguoiSoatThay;
    return theo ? `Có (theo định nghĩa ${nguoiSoat} chốt ngày ${ngay})` : `Có (người soát ${nguoiSoat} chỉ ra ngày ${ngay})`;
  }
  if (x.trangThai === 'KHONG_DUNG') return `Không dùng (người soát ${x.xacNhan.nguoiSoat} xác nhận ngày ${x.xacNhan.ngay}${x.xacNhan.theo ? `, ký theo cụm ${x.xacNhan.theo.slice(4)}` : ''})`;
  return CHU_CHUA_THAY;
}

/** Mặt người đọc: chữ thường (Markdown), sinh từ mặt máy. */
function veTheNguoiDoc(the) {
  const { bang, truc: bangTruc } = napBangTruc();
  const dong = [];
  dong.push(`# Thẻ bản chất nhóm ${the.nhom.slice(0, 2)}.${the.nhom.slice(2)}`);
  dong.push('');
  if (the.tenNhom.nguyenVan) { dong.push(`Tên nhóm (${the.tenNhom.idNut}): \"${the.tenNhom.nguyenVan}\"`); dong.push(''); }
  dong.push(`Sổ tay có ${the.soDieuKien} điều kiện mang tên dữ kiện. Trong đó ${the.ngoaiThuoc['ten.loaiHang'] || 0} điều kiện hỏi thẳng tên loại hàng, ` +
    `${the.ngoaiThuoc['ngoai.viTriTrongDanhMuc'] || 0} là mệnh đề về vị trí trong Danh mục, ${the.chuaXep} chưa xếp được về trục nào.`);
  dong.push('');
  dong.push('| Nét | Nhóm có dùng để phân biệt? | Bậc sớm nhất máy thấy | Tên nhóm tự nêu (cụm máy nhận ra) | Trục trong sổ tay (số điều kiện) | Chứng từ chứng minh |');
  dong.push('|---|---|---|---|---|---|');
  for (const n of bang.net) {
    const x = the.net[n.id];
    const cacTruc = x.nguoiSoatThay
      ? `${bangTruc.get(x.nguoiSoatThay.truc).ten} (${x.nguoiSoatThay.ma}: "${x.nguoiSoatThay.trich}")`
      : (x.truc.map((t) => `${bangTruc.get(t.id).ten} (${t.soDieuKien})`).join('; ')
        || x.trongTenDong.map((d) => `${bangTruc.get(d.truc).ten} (tên dòng ${d.ma}: "${d.trich.replace(/\|/g, '/')}")`).join('; ')
        || (x.trongHaiPhieu ? `${bangTruc.get(x.trongHaiPhieu.truc).ten} (${x.trongHaiPhieu.chuGiai ? `chú giải ${x.trongHaiPhieu.chuGiai}` : `mô hình đọc, mã ${x.trongHaiPhieu.ma}`}: "${x.trongHaiPhieu.trich.replace(/\|/g, '/')}")` : ''));
    const loiVan = x.trongLoiVanNhom.map((v) => v.cum.join(', ')).join('; ');
    dong.push(`| ${n.so}. ${n.ten} | ${chuTrangThai(x)} | ${x.bacSomNhat ? `${x.bacSomNhat} số` : ''} | ${loiVan} | ${cacTruc} | ${x.chungTu.trangThai === 'CHUA_KIEM' ? 'Chưa kiểm' : x.chungTu.danhSach.join('; ')} |`);
  }
  if (the.netChuaThay.length || the.chuaXep) {
    dong.push('');
    dong.push(`"${CHU_CHUA_THAY}" nghĩa là máy không nhận ra nét đó trong sổ tay, trong tên nhóm và tên dòng thuế; chưa ai kiểm, nên không được đọc thành "nhóm không dùng nét này". ` +
      'Cột bậc sớm nhất cũng chỉ là bậc sớm nhất máy nhận ra.' + (the.chuaXep ? ` Thẻ còn ${the.chuaXep} điều kiện chưa xếp được về trục nào.` : ''));
  }
  for (const n of bang.net) {
    const x = the.net[n.id];
    if (!x.truc.length) continue;
    dong.push('');
    dong.push(`## ${n.so}. ${n.ten}`);
    dong.push('');
    dong.push(`Câu hỏi: ${n.cauHoi} Chữ luật: ${n.chuLuat.join(', ')}.`);
    for (const t of x.truc) {
      const bac = CAC_BAC.filter((b) => t.bac[String(b)]).map((b) => `bậc ${b} số: ${t.bac[String(b)]}`).join(', ');
      const canCu = Object.entries(t.canCu).map(([lop, so]) => `${so} từ ${TEN_LOP[lop] || lop}`).join('; ');
      dong.push('');
      dong.push(`- **${bangTruc.get(t.id).ten}** — ${t.soDieuKien} điều kiện (${bac}). Căn cứ: ${canCu}.`);
      if (t.viDu) dong.push(`  - Ví dụ, mã ${t.viDu.ma || the.nhom} (${t.viDu.nguon}): "${t.viDu.trich}"`);
    }
  }
  dong.push('');
  dong.push('## Tiền lệ (thông báo kết quả phân loại)');
  dong.push('');
  if (the.tienLe.trangThai === 'CHUA_KIEM') dong.push('Chưa kiểm.');
  else if (the.tienLe.trangThai === 'KHONG_CO') dong.push('Kho không có thông báo nào cho nhóm này.');
  else {
    dong.push(`Kho có ${the.tienLe.tong} thông báo cho nhóm này: ${the.tienLe.tuMoc} bản ban hành từ ${the.tienLe.mocDanhMuc} (theo Danh mục đang áp dụng), ` +
      `${the.tienLe.truocMoc} bản trước đó. Bản mới nhất: ${the.tienLe.moiNhat}. Thông báo là văn bản cá biệt, chỉ để tham khảo.`);
  }
  dong.push('');
  return dong.join('\n');
}

/**
 * ADR-0023 mục 2: một nét chỉ được hỏi tại bậc mà sổ tay của nhóm có điều kiện dùng tới nó,
 * hoặc ở bậc 4 khi chính tên nhóm nêu nét đó.
 * Trả false nghĩa là MÁY CHƯA THẤY sổ tay hay tên nhóm dùng nét đó ở bậc này (nét ở trạng thái CHUA_THAY cũng ra false).
 * Đó không phải kết luận "chữ luật không dùng nét này": bộ cụm nhận nét trong tên nhóm còn sót.
 * @param {object} the thẻ bản chất của nhóm
 * @param {string} idNet id nét trong bảng trục, ví dụ 'cheBien'
 * @param {4|6|8} bac
 */
function netDuocHoiTaiBac(the, idNet, bac) {
  const n = the && the.net && the.net[idNet];
  if (!n || !Array.isArray(n.truc)) return false;
  // Tên nhóm 4 số tự nêu nét đó (ví dụ "Cá, đông lạnh") cũng là chữ luật dùng tới nó ở bậc 4.
  if (Number(bac) === 4 && Array.isArray(n.trongLoiVanNhom) && n.trongLoiVanNhom.length > 0) return true;
  if (n.nguoiSoatThay && n.nguoiSoatThay.bac === Number(bac)) return true;
  if (Array.isArray(n.trongTenDong) && n.trongTenDong.some((d) => d.bac === Number(bac))) return true;
  if (n.trongHaiPhieu && n.trongHaiPhieu.bac === Number(bac)) return true;
  return n.truc.some((t) => t.bac && t.bac[String(bac)] > 0);
}

module.exports = { netDuocHoiTaiBac, PHIEN_BAN, MOC_DANH_MUC, TRANG_THAI_NET, CHU_CHUA_THAY, dungThe, veTheNguoiDoc };
