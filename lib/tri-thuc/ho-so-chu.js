// lib/tri-thuc/ho-so-chu.js — "Hồ sơ chữ" của từng CHƯƠNG và từng NHÓM 4 số: lớp hiểu mô tả theo chương (CEO 13/12/2026).
//
// Vì sao: phễu so tên hàng với từng câu luật nên hay nhảy thẳng xuống một nhóm khi chưa chắc chương. Đo 13/12 trên 1.197 ca thử
// sạch: chương đúng nằm trong 8 chương đầu của phễu ở 1.006 ca, và 105 ca phễu không ra nổi chương đúng. Hồ sơ chữ gom TOÀN BỘ
// chữ luật thuộc một chương (hoặc một nhóm) thành một hồ sơ rồi chấm mô tả với hồ sơ đó, nên một mô tả không có cụm nào khớp
// trọn câu luật vẫn được kéo về đúng chương nhờ nhiều cụm nhỏ cùng chỉ về một chỗ.
//
// Nguồn chữ của hồ sơ, theo thứ tự tin cậy:
//   LUAT      : tên phần tử biểu thuế, chú giải chương, chú giải chi tiết nhóm và phân nhóm (data/luat-goc/);
//   THUC_THE  : tên và tên khác trong kho thực thể (data/thuc-the/);
//   TB_NUA_DUC: mô tả hàng của thông báo phân loại thuộc NỬA DUC (lib/tri-thuc/chia-doi-tb-tchq.js). Nửa THU không bao giờ được
//               nạp; scripts/test-ho-so-chu.mjs soát điều đó.
//
// Cách chấm: BM25 trên cụm 1 và 2 âm tiết. Tất định, 0 LLM, không mạng. Kết quả CHỈ dùng làm lưới giữ (chương và nhóm không
// được bỏ sót), không xếp hạng bảng đọc trước, không quyết mã. Đây là một kênh tìm kiếm trên chữ luật, không phải bảng từ khoá
// sang nhóm (ADR-0005): không có dòng nào do người gán, điểm của một nhóm là tổng đóng góp của chính chữ luật của nhóm đó.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { nuaCuaSo, lyDoBanGhiHong } = require('./chia-doi-tb-tchq');
const { BANG_PHAN_CHUONG } = require('../do-thi/dan-chieu');
const { xoaKhuonMauHanhChinh, boSoDo } = require('./bo-khuon-mau');

const PHAN_SANG_CHUONG = Object.fromEntries(BANG_PHAN_CHUONG);

const GOC = path.join(__dirname, '..', '..', 'data');
const K1 = 1.2;
const B = 0.75;
const HE_CUM = [0, 1, 1.6]; // cụm hai âm tiết khớp có giá trị hơn một âm tiết
const DAI_MO_TA = 700;
const DAI_TB = 400;
// Cụm dài nhất 2 âm tiết. Đo 13/12 trên 1.197 ca: cụm tới 3 âm tiết tốn 176 MB và 9 giây dựng mà giữ ÍT ca hơn (chương đúng
// trong 8 chương đầu 1.153 so với 1.160; nhóm đúng trong 40 nhóm đầu 1.102 so với 1.115); cụm 2 âm tiết tốn khoảng 45 MB, 4 giây.
const SO_TU_CUM = 2;

const RE_TU = /[\p{L}][\p{L}\p{M}]*/gu;
const tachTu = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().match(RE_TU) || [];
function cacCum(s, soTuToiDa = SO_TU_CUM) {
  const w = tachTu(s);
  const ra = [];
  for (let i = 0; i < w.length; i += 1) {
    ra.push(w[i]);
    if (soTuToiDa >= 2 && i + 1 < w.length) ra.push(`${w[i]} ${w[i + 1]}`);
  }
  return ra;
}

const RE_CO_HAN = /\p{Script=Han}/u;
// Tên riêng ngay trước chữ "nhãn hiệu" không tả hàng: "LCC VN品牌" bỏ cả cụm khi cả cụm là tên riêng viết hoa, "phim cách nhiệt 3M品牌" chỉ bỏ "3M".
const RE_TEN_HANG_TRUOC_NHAN = /(?:(?<![\p{Script=Latin}\p{N} -])(?:[A-Z0-9][A-Za-z0-9-]*\s+){1,2}|(?<![\p{Script=Latin}\p{N}-]))[A-Z0-9][A-Za-z0-9-]*\s*(?=品?牌)/gu;
const RE_CO_DAU_VIET = /(?=\p{Script=Latin})[^a-z]/iu;
/**
 * Câu đem chấm với hồ sơ chữ: bỏ số đo khỏi mô tả. Hồ sơ là chữ luật tiếng Việt và Anh nên chữ Hán không khớp được gì:
 *   - Bước 0 đã hiểu tên tiếng Trung thì chấm bằng câu tiếng Việt của Bước 0;
 *   - tên tiếng Việt kèm chú thích chữ Hán ("Thép không gỉ 304 (进口)") thì chấm phần tiếng Việt;
 *   - còn lại bỏ mã hiệu có chữ số rồi chỉ giữ từ Latinh: từ ba chữ ("LED"), từ ghép gạch nối ("USB-C", "X-ray"), hai chữ có chữ sau viết hoa ("IC", "PE", "pH").
 *     Mảnh vụn ("cm", "R" của "7R") kéo ra nhóm vô nghĩa.
 */
function cauChamHoSo(moTa, cauBuoc0 = '') {
  const s = String(moTa == null ? '' : moTa);
  if (!RE_CO_HAN.test(s)) { const sach = boSoDo(s); return tachTu(sach).length ? sach : s; }
  const b0 = String(cauBuoc0 || '');
  if (b0 && !RE_CO_HAN.test(b0) && !s.toLowerCase().startsWith(b0.toLowerCase())) return b0;
  const boHan = (x) => boSoDo(x.replace(/\p{Script=Han}+/gu, ' '));
  let con = boHan(s.replace(RE_TEN_HANG_TRUOC_NHAN, ' '));
  if (!tachTu(con).length && !RE_CO_HAN.test(s.replace(/品?牌/g, ''))) con = boHan(s); // "PVC牌": cả câu chỉ có chữ đó thì giữ
  if (RE_CO_DAU_VIET.test(con)) return con;
  return (con.replace(/[\p{L}\p{N}-]+/gu, (t) => (/\p{N}/u.test(t) ? ' ' : t)).match(/(?<!\p{L})(?:\p{L}+(?:-\p{L}+)+|\p{L}{3,}|[A-Za-z][A-Z])(?!\p{L})/gu) || []).join(' ');
}

/** Một chỉ mục BM25 nhỏ: tài liệu là chương hoặc nhóm. */
function taoChiMuc(tuDien = new Map()) { // tuDien: cụm -> số hiệu, dùng chung được cho nhiều chỉ mục
  const ma = []; // chỉ số -> mã tài liệu
  const viTri = new Map(); // mã -> chỉ số
  const dai = []; // chỉ số -> độ dài (đã nhân hệ số)
  let o = new Map(); // số hiệu cụm * SO_TL_TOI_DA + chỉ số tài liệu -> ô trong hai mảng dưới
  let oKhoa = [];
  let oTanSuat = [];
  function themCau(maTaiLieu, { so, soTu }, he = 1) {
    let i = viTri.get(maTaiLieu);
    if (i === undefined) {
      i = ma.length;
      if (i >= SO_TL_TOI_DA) throw new Error(`Chỉ mục quá ${SO_TL_TOI_DA} tài liệu`);
      ma.push(maTaiLieu); viTri.set(maTaiLieu, i); dai.push(0);
    }
    for (let k = 0; k < so.length; k += 1) {
      const khoa = so[k] * SO_TL_TOI_DA + i;
      const cho = o.get(khoa);
      if (cho === undefined) { o.set(khoa, oKhoa.length); oKhoa.push(khoa); oTanSuat.push(he); } else oTanSuat[cho] += he;
    }
    dai[i] += soTu * he;
  }
  const them = (maTaiLieu, chu, he = 1) => { if (maTaiLieu && chu) themCau(maTaiLieu, soHoaCau(chu, tuDien), he); };
  // Sau khi nạp xong, gói thành mảng liền: cụm thứ k chiếm các ô dau[k] .. dau[k + 1] của mảng tài liệu và mảng tần suất.
  let goi = null;
  let soCum = 0;
  function dongBang() {
    if (goi) return;
    const tong = oKhoa.length;
    const dau = new Uint32Array(tuDien.size + 1);
    for (let k = 0; k < tong; k += 1) dau[Math.floor(oKhoa[k] / SO_TL_TOI_DA) + 1] += 1;
    for (let c = 1; c < dau.length; c += 1) { if (dau[c]) soCum += 1; dau[c] += dau[c - 1]; }
    const cho = dau.slice();
    const taiLieu = new Uint16Array(tong);
    const tanSuat = new Float32Array(tong);
    const thuTu = []; // số hiệu cụm theo thứ tự gặp lần đầu trong chỉ mục này
    for (let k = 0; k < tong; k += 1) {
      const c = Math.floor(oKhoa[k] / SO_TL_TOI_DA);
      if (cho[c] === dau[c]) thuTu.push(c);
      taiLieu[cho[c]] = oKhoa[k] % SO_TL_TOI_DA; tanSuat[cho[c]] = oTanSuat[k]; cho[c] += 1;
    }
    goi = { taiLieu, tanSuat, dau, thuTu: Uint32Array.from(thuTu), daiTb: dai.reduce((a, b) => a + b, 0) / (ma.length || 1) };
    o = null; oKhoa = null; oTanSuat = null;
  }
  function cham(moTa, soTraVe = 20) {
    dongBang();
    const N = ma.length;
    if (!N) return [];
    const { taiLieu, tanSuat, dau: dauCum, daiTb } = goi;
    const diem = new Float64Array(N);
    for (const c of new Set(cacCum(String(moTa == null ? '' : moTa).slice(0, DAI_MO_TA)))) {
      const so = tuDien.get(c);
      if (so === undefined || so + 1 >= dauCum.length) continue;
      const dau = dauCum[so];
      const soTl = dauCum[so + 1] - dau;
      if (!soTl) continue;
      const idf = Math.log(1 + (N - soTl + 0.5) / (soTl + 0.5));
      const he = HE_CUM[c.split(' ').length] || 1;
      for (let k = dau; k < dau + soTl; k += 1) { const i = taiLieu[k]; const f = tanSuat[k]; diem[i] += idf * he * (f * (K1 + 1)) / (f + K1 * (1 - B + B * (dai[i] / daiTb))); }
    }
    const xep = [];
    for (let i = 0; i < N; i += 1) if (diem[i] > 0) xep.push([ma[i], diem[i]]);
    xep.sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1));
    return xep.slice(0, soTraVe).map(([m, d]) => ({ ma: m, diem: Math.round(d * 100) / 100 }));
  }
  /** Xuất chỉ mục đã đóng băng để đóng gói ngoài tiến trình (#3122): cụm → [tài liệu, tần suất, …] giữ đúng thứ tự cộng điểm. */
  function xuat() {
    dongBang();
    const ten = [...tuDien.keys()];
    const cum = new Map();
    for (const c of goi.thuTu) {
      const ds = [];
      for (let k = goi.dau[c]; k < goi.dau[c + 1]; k += 1) ds.push(goi.taiLieu[k], goi.tanSuat[k]);
      cum.set(ten[c], ds);
    }
    return { ma: [...ma], dai: [...dai], daiTb: goi.daiTb, cum };
  }
  return { them, themCau, cham, dongBang, xuat, soTaiLieu: () => ma.length, soCum: () => { dongBang(); return soCum; } };
}

const SO_TL_TOI_DA = 4096; // mỗi chỉ mục không quá 4096 tài liệu (đang có 96 chương, 1.228 nhóm)
/** Số hiệu của mọi cụm trong một câu, cấp số mới cho cụm chưa gặp. Một câu vào cả hồ sơ chương lẫn hồ sơ nhóm nên chỉ tách từ một lần. */
function soHoaCau(chu, tuDien) {
  const cum = cacCum(chu);
  const so = new Array(cum.length);
  for (let i = 0; i < cum.length; i += 1) {
    let id = tuDien.get(cum[i]);
    if (id === undefined) { id = tuDien.size; tuDien.set(cum[i], id); }
    so[i] = id;
  }
  return { so, soTu: SO_TU_CUM >= 2 ? (cum.length + 1) >> 1 : cum.length }; // n từ cho n + (n - 1) cụm
}

const HE_NEN_CHUONG = 0.5; // phần nền của điểm chương khi xếp nhóm theo chương (xem chamNhomTheoChuong)
const docJsonl = (tep) => (fs.existsSync(tep) ? fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean).map((d) => { try { return JSON.parse(d); } catch { return null; } }).filter(Boolean) : []);
const nhomCuaId = (id) => { const m = /^(?:bieu|nhom|pn):(\d{4})/.exec(String(id)); return m ? m[1] : null; };
const hopLe = (n4) => /^\d{4}$/.test(n4) && !n4.startsWith('98') && !n4.startsWith('77');

/**
 * Dựng hai chỉ mục (chương, nhóm) từ các nguồn. Tham số chỉ để test thay nguồn; chạy thật thì để trống.
 *   nguon: tập con của ['LUAT', 'THUC_THE', 'TB_NUA_DUC']
 */
function dungHoSoChu({ thuMucData = GOC, nguon = ['LUAT', 'THUC_THE', 'TB_NUA_DUC'], khoThongBao = null, boKhuonMau = false } = {}) {
  const sachChu = (s) => (boKhuonMau ? xoaKhuonMauHanhChinh(s) : s);
  const tuDien = new Map();
  const chuong = taoChiMuc(tuDien);
  const nhom = taoChiMuc(tuDien);
  const dem = { LUAT: 0, THUC_THE: 0, TB_NUA_DUC: 0, tbBoViNuaThu: 0 };
  const them = (n4, chu, he) => {
    if (!hopLe(n4)) return false;
    if (chu) { const cau = soHoaCau(chu, tuDien); nhom.themCau(n4, cau, he); chuong.themCau(n4.slice(0, 2), cau, he); }
    return true;
  };
  if (nguon.includes('LUAT')) {
    const luat = path.join(thuMucData, 'luat-goc');
    for (const [tep, he] of [['bieu.jsonl', 3], ['nhom.jsonl', 1], ['phan-nhom.jsonl', 1]]) {
      for (const o of docJsonl(path.join(luat, tep))) if (them(nhomCuaId(o.id), o.nguyenVan, he)) dem.LUAT += 1;
    }
    for (const o of docJsonl(path.join(luat, 'chuong.jsonl'))) { // chú giải chương: chỉ vào hồ sơ chương
      const m = /^chuong:(\d{2})/.exec(String(o.id));
      if (m && m[1] !== '98' && m[1] !== '77') { chuong.them(m[1], o.nguyenVan, 1); dem.LUAT += 1; }
    }
    for (const o of docJsonl(path.join(luat, 'phan.jsonl'))) { // chú giải phần: chia đều trọng số về các chương của phần (trừ 77, 98)
      const m = /^phan:([IVX]+)(?::|$)/.exec(String(o.id));
      if (!m) continue;
      const dsCh = (PHAN_SANG_CHUONG[m[1]] || []).filter((c) => c !== '98' && c !== '77');
      if (!dsCh.length) continue;
      const hePhan = 1 / dsCh.length;
      for (const ch of dsCh) chuong.them(ch, o.nguyenVan, hePhan);
      dem.LUAT += 1;
    }
  }
  if (nguon.includes('THUC_THE')) {
    const tt = path.join(thuMucData, 'thuc-the');
    const tep = fs.existsSync(tt) ? fs.readdirSync(tt).filter((f) => /^\d{2}\.jsonl$/.test(f)).sort() : [];
    for (const f of tep) {
      for (const o of docJsonl(path.join(tt, f))) {
        // Mục để hỏi khách còn vài nhóm ứng viên: tên là chữ tìm của MỌI nhóm đó, chỉ ghi vào nhóm đầu thì tìm không ra nhóm còn lại (#3228).
        const dsNhom = [...new Set((o.thuoc || []).map((t) => String((t && t.nut) || '').replace(/\D/g, '').slice(0, 4)))];
        // Thực thể nút: tên chính là đường cha của biểu thuế (đã có ở nguồn LUAT), chỉ lấy tên khác.
        const ten = [...(o.quyTacTen === 'DONG_BIEU_DUONG_CHA' ? [] : [o.ten]), ...(o.tenKhac || []).map((x) => x.ten)];
        for (const n4 of dsNhom) for (const t of ten) if (them(n4, t, 2)) dem.THUC_THE += 1;
      }
    }
  }
  if (nguon.includes('TB_NUA_DUC')) {
    let kho = khoThongBao;
    if (!kho) { try { kho = JSON.parse(fs.readFileSync(path.join(thuMucData, 'precedents.json'), 'utf8')); } catch { kho = {}; } }
    for (const khoa of Object.keys(kho).sort()) {
      if (!/^\d{4,8}$/.test(khoa)) continue;
      for (const o of (Array.isArray(kho[khoa]) ? kho[khoa] : [])) {
        if (nuaCuaSo(o && o.tbTchqNumber) !== 'DUC') { dem.tbBoViNuaThu += 1; continue; } // nửa THU và bản ghi không số: không nạp
        if (lyDoBanGhiHong(o)) continue;
        const tenTb = sachChu(String(o.productName));
        if (them(khoa.slice(0, 4), tenTb.slice(0, DAI_TB), 2)) dem.TB_NUA_DUC += 1;
      }
    }
  }
  const thongKeCum = { soCumChuong: chuong.soCum(), soCumNhom: nhom.soCum() }; // đếm xong là chỉ mục đã đóng băng
  return {
    nguon: [...nguon],
    boKhuonMau: Boolean(boKhuonMau),
    thongKe: { ...dem, soChuong: chuong.soTaiLieu(), soNhom: nhom.soTaiLieu(), ...thongKeCum },
    xuatChiMuc: () => ({ chuong: chuong.xuat(), nhom: nhom.xuat() }),
    chamChuong: (moTa, soTraVe = 12) => chuong.cham(sachChu(moTa), soTraVe).map((x) => ({ ma2: x.ma, diem: x.diem })),
    chamNhom: (moTa, soTraVe = 40) => nhom.cham(sachChu(moTa), soTraVe).map((x) => ({ ma4: x.ma, diem: x.diem })),
    // Chương trước, nhóm sau (dạng mềm): điểm một nhóm = điểm nhóm x (HE_NEN_CHUONG + điểm chương của nhóm đó), hai điểm đều đã
    // chia cho điểm cao nhất. Chương đọc ra càng gần mô tả thì nhóm của chương đó càng được đẩy lên; nhóm của chương xa vẫn còn
    // chỗ đứng nhờ phần nền nên không bị loại cứng. Đo 13/12 trên 2.393 ca thử sạch (nhóm đúng trong 40 nhóm đầu): xếp phẳng
    // theo điểm nhóm 2.243 ca, có tính điểm chương 2.274 ca; xếp cứng "hết chương này mới tới chương kia" kém hơn cả hai.
    chamNhomTheoChuong: (moTa, soTraVe = 60) => {
      const moTaSach = sachChu(moTa);
      const dn = nhom.cham(moTaSach, 5000);
      if (!dn.length) return [];
      const dc = chuong.cham(moTaSach, 200);
      const caoN = dn[0].diem || 1;
      const caoC = (dc[0] && dc[0].diem) || 1;
      const diemC = new Map(dc.map((x) => [x.ma, x.diem / caoC]));
      return dn.map((x) => ({ ma4: x.ma, diem: (x.diem / caoN) * (HE_NEN_CHUONG + (diemC.get(x.ma.slice(0, 2)) || 0)) }))
        .sort((a, b) => (b.diem - a.diem) || (a.ma4 < b.ma4 ? -1 : 1)).slice(0, soTraVe);
    },
  };
}

let HO_SO = null;
let HO_SO_BO_KHUON_MAU = null;
/**
 * Nguồn hồ sơ chữ ngoài (#3122, ADR-0022): khi cắm, `hoSoChu()` (không bỏ khuôn mẫu) trả đối tượng này thay cho chỉ mục dựng từ
 * toàn kho, vd chỉ mục đã đóng gói cho Đạo 2 Cloudflare. Đối tượng phải có `chamChuong`, `chamNhom`, `chamNhomTheoChuong` cùng chữ ký.
 * Mặc định KHÔNG cắm: như cũ. Đường khách không cắm.
 */
let NGUON_HO_SO = null;
function datNguonHoSoChu(doiTuong) {
  NGUON_HO_SO = doiTuong && typeof doiTuong.chamNhom === 'function' ? doiTuong : null;
}
/** Hồ sơ chữ dùng chung của tiến trình (dựng một lần ở lượt gọi đầu). */
function hoSoChu(opts = {}) {
  if (NGUON_HO_SO && !(opts && opts.boKhuonMau)) return NGUON_HO_SO;
  if (opts && opts.boKhuonMau) {
    if (!HO_SO_BO_KHUON_MAU) HO_SO_BO_KHUON_MAU = dungHoSoChu({ boKhuonMau: true });
    return HO_SO_BO_KHUON_MAU;
  }
  if (!HO_SO) HO_SO = dungHoSoChu();
  return HO_SO;
}
function datLai() { HO_SO = null; HO_SO_BO_KHUON_MAU = null; }

module.exports = { dungHoSoChu, hoSoChu, datLai, datNguonHoSoChu, cauChamHoSo, cacCum, taoChiMuc, K1, B, HE_CUM, DAI_MO_TA, HE_NEN_CHUONG };
