// lib/tri-thuc/di-luat.js — Đi luật từ gốc (#3228; ADR-0004, ADR-0005): MÁY ĐI tất định, NGƯỜI ĐỌC cắm ngoài.
// Ba khâu của lõi: TÌM (bằng chứng đánh số → phiếu đặc tính, mỗi dòng mang nguồn) → HIỂU bản chất hàng (người đọc) →
// ÁP LUẬT (chỉ chữ trong gói bậc). Tệp này không gọi LLM, không ra mạng, không đọc biến môi trường, không dùng tiền lệ,
// chưa nối vào đường khách nào. Người đọc (docGia) là một hàm async bên gọi cắm vào: máy thật là một lượt LLM, test là kịch bản.
// Máy KHÔNG tự chọn Chương, nhóm hay dòng (L3, ADR-0005): máy đưa gói, rồi kiểm từng điều người đọc khai.
// Người đọc không bao giờ phải CHÉP chữ: bằng chứng và luật đều có số / id, người đọc chỉ trả số, máy tự lấy nguyên văn.
// Trả lời phạm luật thì không được tin: làm lại đúng một lần kèm vi phạm, vẫn phạm thì dừng hỏi với ứng viên có trước bước đó.
// Dừng để hỏi đúng câu là kết quả đúng; không bao giờ ra mã trên một bước chưa kiểm được.
//
// PHIẾU ĐẶC TÍNH (danhSoBangChung → người đọc nháp → dungPhieu):
//   Máy đánh số: lời khách thành K1, K2…; mục web thứ i thành W<i>.1, W<i>.2… (tiêu đề rồi từng câu).
//   nhap  = { danhTinh: ['K1'], dong: [{ net, giaTri, chung: ['K2'] | ['W3.1'] }], chuaBiet: [chữ], lech: [{ dong: ['d1', 'd4'], ve }] }
//   Nguồn của dòng do MÁY suy ra, không nhận lời khai: số K → KHACH; số W → WEB_DUNG_MON khi mục web đó nhắc danh tính của
//   chính món hàng lấy từ lời khách (số CAS, hoặc tên / mã hàng ở câu K mà danhTinh chỉ tới), còn lại là WEB_CHUNG.
//
// THANG (gói lấy ở goi-bac.js; gói bậc 2 số ungVienChuong KHÔNG nằm trên đường đi vì chỉ là bản rút của chú giải):
//   GOC     goiBac({ goc: true })                          giữ rộng mọi Chương mà tên có thể bao trùm hàng
//   CHUONG  goiBac({ nut: '<chương>', du: true })          từng Chương còn giữ, một gói một Chương: đọc TRỌN chú giải Phần và Chương,
//                                                          rồi hoặc gạch cả Chương (là quyết định), hoặc giữ rộng các nhóm 4 số của nó
//   NHOM    goiBac({ ungVien: [≤ 5 nhóm], q, du: true })   giữ / gạch nhóm; quá 5 thì chia gói rồi gộp người sống, lặp lại
//   DONG    goiBac({ nut, q, du: true })                   xuống từng cấp tới dòng 8 số (nút chỉ có một dòng con: máy tự xuống)
//   Chương 98 (chuongNgoaiPhan của gói gốc) đứng ngoài thang này: soát sau khi đã có mã ở Chương 01–97, việc của bên gọi.
//
// GIAO THỨC NGƯỜI ĐỌC KHI ĐI — máy gửi một khung, người đọc trả một JSON, cùng một khuôn cho mọi bước:
//   khung  = { buoc, kieu: 'HOI' | 'MO' | 'QUYET', lan: 1 | 2, moTaKhach, phieu: { dong, chuaBiet, lech }, goi, luaChon: [id],
//              duongDi: [id], gachDuoc?, canNeo, canCanCu, motGoi, phaiMot, viPham? }   (lan = 2: làm lại, viPham nêu điều đã phạm)
//   traLoi = { xet: [{ id, quyet: 'GIU' | 'GACH', luat: [id câu luật], phieu: [id dòng phiếu], lyDo }],
//              dung: null | { thieu, cauHoi: [{ hoi, canCu: [id câu luật], goiY: [id dòng phiếu] }], nhanh: [{ neu, thi: [id] }] } }
//   kieu HOI   (BUOC_0): phiếu chưa có dòng nào của chính món hàng; chỉ điền dung.cauHoi.
//   kieu MO    (GOC, CHUONG): chỉ liệt kê id GIỮ, mỗi id kèm ≥ 1 dòng phiếu. Không liệt kê = không xét. Riêng CHUONG: id đầu của
//              luaChon là chính Chương đó (gachDuoc); GACH id ấy là gạch cả Chương, phải có căn cứ như mọi quyết định.
//   kieu QUYET (NHOM, DONG): mọi id trong luaChon phải có phán quyết GIU hoặc GACH.
//
// LUẬT MÁY KIỂM trên mọi trả lời (mã và lời nhắc ở GOI_Y):
//   1. id chọn ∈ luaChon của gói; id luật ∈ gói đã đưa; id dòng phiếu ∈ phiếu.
//   2. QUYẾT ĐỊNH (gạch một Chương, gạch một ứng viên, hoặc giữ lại đúng một) phải có ≥ 1 id luật và ≥ 1 dòng phiếu; mọi dòng
//      phiếu nêu ra phải mang nguồn KHACH hoặc WEB_DUNG_MON. WEB_CHUNG chỉ được THÊM chỗ xét: ở gốc phải có ít nhất một Chương
//      giữ nhờ dòng KHACH / WEB_DUNG_MON, và Chương nào được giữ nhờ dòng như thế thì các nhóm của nó cũng phải có ít nhất một
//      nhóm giữ nhờ dòng như thế. Dòng nằm trong phieu.lech (lời khách và web nói khác nhau) không được đỡ quyết định.
//   3. Điều kiện quyết định chưa biết hoặc đang lệch: người đọc điền dung; máy DỪNG ở bậc đó, trả câu hỏi, ứng viên còn sống
//      và các nhánh. Câu hỏi chỉ hỏi về hàng: không số mã (cụm từ 4 chữ số trở lên mà khách không tự viết), không
//      "nhóm / phân nhóm / chương" kèm số. Từ bậc Chương trở xuống mỗi câu hỏi phải kèm id câu luật đặt ra điều kiện đang thiếu.
//      Điều lấy từ dòng WEB_CHUNG chỉ được đi kèm câu hỏi như một LỰA CHỌN GỢI Ý (goiY → luaChonGoiY), không thành dữ kiện.
//   4. Kết quả có dựa vào dòng WEB_DUNG_MON thì mang dòng giả định "hàng đúng là … theo nguồn <url>".
//   5. Trần lượt đọc (mặc định 14) và hạn chót do bên gọi đưa: hết thì dừng hỏi với những gì còn sống.
// Máy kiểm NGUỒN GỐC của căn cứ, không phán NGHĨA thay người đọc: một dòng KHACH có thật sự đáp điều kiện luật hay không là
// việc của người đọc.
'use strict';
const { goiBac } = require('./goi-bac');

const BUOC = Object.freeze({ B0: 'BUOC_0', GOC: 'GOC', CHUONG: 'CHUONG', NHOM: 'NHOM', DONG: 'DONG' });
const NGUON_HOP_LE = new Set(['KHACH', 'WEB_DUNG_MON', 'WEB_CHUNG']);
const NGUON_QUYET = new Set(['KHACH', 'WEB_DUNG_MON']);
const TRAN_LUOT_DOC = 14;
const CO_GOI_NHOM = 5; // goiBac nhận tối đa 5 nhóm ứng viên
const TOI_DA_CAU_HOI = 5;
const CUM_DAI_NHAT = 600; // một câu bằng chứng, một câu hỏi: dài hơn thì cắt thành câu kế / không nhận
const TRAN_CAU = 400; // số câu đánh số tối đa cho một nguồn bằng chứng
const NOI_TRICH = ' … '; // nối các câu bằng chứng của một dòng phiếu
const HET_HAN = Symbol('het-han');

const GOI_Y = Object.freeze({
  SAI_KHUON: 'Trả lời phải là một object JSON đúng khuôn { xet: [{ id, quyet: "GIU" | "GACH", luat, phieu, lyDo }], dung }; mỗi id chỉ một phán quyết; đã gạch cả Chương thì không giữ nhóm của Chương đó.',
  DOC_GIA_LOI: 'Lượt đọc bị lỗi, chưa có trả lời.',
  LUA_CHON_NGOAI_GOI: 'Chỉ được chọn id có trong luaChon của bước này.',
  LUAT_NGOAI_GOI: 'Id luật nêu làm căn cứ phải có trong gói luật của bước này. Không nêu luật theo trí nhớ.',
  DONG_PHIEU_KHONG_CO: 'Id dòng phiếu phải có trong phiếu.',
  THIEU_PHAN_QUYET: 'Bước quyết: mọi id trong luaChon phải có phán quyết GIU hoặc GACH.',
  THIEU_CAN_CU_LUAT: 'Gạch một Chương, gạch một ứng viên, hoặc giữ lại đúng một, phải nêu ít nhất một id luật trong gói.',
  THIEU_DONG_PHIEU: 'Điều không có dòng phiếu nào đỡ thì không phải dữ kiện. Nêu id dòng phiếu, hoặc giữ ứng viên và dừng hỏi.',
  NGUON_KHONG_DU_QUYET: 'Dòng WEB_CHUNG là kiến thức chung, chỉ được thêm chỗ xét. Gạch hoặc chốt phải dựa trên dòng KHACH hoặc WEB_DUNG_MON; chưa có thì giữ ứng viên và dừng hỏi.',
  CHI_DUA_WEB_CHUNG: 'Bước giữ rộng này phải có ít nhất một ứng viên giữ nhờ dòng KHACH hoặc WEB_DUNG_MON; dòng WEB_CHUNG chỉ thêm ứng viên, không thay được.',
  DONG_PHIEU_DANG_LECH: 'Dòng phiếu này đang lệch giữa lời khách và web, không được đỡ quyết định. Giữ ứng viên và dừng hỏi.',
  CON_NHIEU_UNG_VIEN: 'Còn hơn một ứng viên thì phải điền dung (điều kiện đang thiếu và câu hỏi cho khách), không được đi tiếp.',
  KHONG_CON_UNG_VIEN: 'Không còn ứng viên nào được giữ. Giữ ứng viên còn có thể đúng, hoặc dừng hỏi.',
  THIEU_CAU_HOI: 'Dừng thì phải có ít nhất một câu hỏi cho khách.',
  QUA_NHIEU_CAU_HOI: `Tối đa ${TOI_DA_CAU_HOI} câu hỏi mỗi lần dừng.`,
  CAU_HOI_RONG: 'Câu hỏi rỗng.',
  CAU_HOI_QUA_DAI: `Câu hỏi dài quá ${CUM_DAI_NHAT} ký tự.`,
  CAU_HOI_CO_SO_MA: 'Câu hỏi và lựa chọn gợi ý chỉ nói về món hàng. Không viết số mã, không viết "nhóm", "phân nhóm", "chương" kèm số: khách không biết biểu thuế.',
  CAU_HOI_THIEU_CAN_CU: 'Từ bậc Chương trở xuống, mỗi câu hỏi phải kèm canCu: id câu luật trong gói đặt ra điều kiện đang thiếu.',
  NHANH_NGOAI_UNG_VIEN: 'Mỗi nhánh cần "neu" và "thi" là id ứng viên đang được giữ ở bước này.',
});

const chuoi = (x) => (typeof x === 'string' ? x.trim() : '');
const dsChuoi = (x) => (Array.isArray(x) ? [...new Set(x.map(chuoi).filter(Boolean))].slice(0, 60) : []);
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };

// ───────────────────────── So chữ: câu bằng chứng và tên riêng ─────────────────────────
const RE_CHU_SO = /[\p{L}\p{N}]/u;
/** Dãy chữ-số của văn bản (bỏ dấu câu, khoảng trắng, hoa thường) và các mốc bắt đầu cụm, để so trọn cụm ở hai đầu. */
function dayChu(vanBan) {
  const s = String(vanBan ?? '').normalize('NFC').toLocaleLowerCase('vi');
  const manh = []; const moc = new Set(); let dai = 0; let ngat = true;
  for (const kyTu of s) {
    if (!RE_CHU_SO.test(kyTu)) { ngat = true; continue; }
    if (ngat) moc.add(dai);
    manh.push(kyTu); dai += kyTu.length; ngat = false;
  }
  return { day: manh.join(''), moc };
}
/** cum có nằm trong nguồn không, khớp trọn cụm ("S-200" không khớp "S-200E"; "dimethyl acetamide" khớp "N,N-dimethylacetamide"). */
function coCum(nguon, cum, itNhat = 2) {
  const k = dayChu(cum).day;
  if (k.length < itNhat || k.length > CUM_DAI_NHAT) return false;
  for (const p of nguon.moc) {
    if (!nguon.day.startsWith(k, p)) continue;
    const cuoi = p + k.length;
    if (cuoi === nguon.day.length || nguon.moc.has(cuoi)) return true;
  }
  return false;
}

const RE_CAS = /(?<![\d-])\d{2,7}-\d{2}-\d(?![\d-])/g;
/** Số CAS đúng chữ số kiểm tra (tổng có trọng số, lấy hàng đơn vị). */
function casHopLe(s) {
  const so = s.replace(/-/g, ''); let tong = 0;
  for (let i = so.length - 2, he = 1; i >= 0; i -= 1, he += 1) tong += he * Number(so[i]);
  return tong - Math.floor(tong / 10) * 10 === Number(so[so.length - 1]);
}
const casTrong = (vanBan) => [...new Set((String(vanBan ?? '').match(RE_CAS) || []).filter(casHopLe))];
const RE_CO_CHU = /\p{L}/u; const RE_CO_SO = /\p{N}/u;
/** Một từ có dáng mã hàng / model: vừa có chữ vừa có số, từ 4 ký tự chữ-số ("SPI-606", "FPR-30."). */
const laMaHang = (tu) => { const t = dayChu(tu).day; return t.length >= 4 && RE_CO_CHU.test(t) && RE_CO_SO.test(t); };

// ───────────────────────── Đánh số bằng chứng ─────────────────────────
const RE_NGAT_CAU = /(?<=[.!?;。！？；])\s+|[\n\r]+/u; // câu của một trang web
const RE_NGAT_Y = /(?<=[.!?;。！？；])\s+|(?<=\s)[-–—]+(?=\s)|[\n\r()（）]+/u; // ý trong lời khách: thêm gạch nối rời và ngoặc đơn
/** Tách văn bản thành các câu nguyên văn; mảnh dài quá trần thì cắt tiếp ở khoảng trắng; mảnh không đủ 2 chữ-số thì bỏ. */
function tachCau(vanBan, reNgat) {
  const ra = []; let boSot = 0;
  for (const manh of String(vanBan ?? '').split(reNgat)) {
    let s = (manh || '').trim();
    while (s) {
      let vt = s.length <= CUM_DAI_NHAT ? s.length : s.lastIndexOf(' ', CUM_DAI_NHAT);
      if (vt <= 0) vt = CUM_DAI_NHAT;
      const cau = s.slice(0, vt).trim();
      s = s.slice(vt).trim();
      if (dayChu(cau).day.length < 2) continue;
      if (ra.length < TRAN_CAU) ra.push(cau); else boSot += 1;
    }
  }
  return { cau: ra, boSot };
}

/**
 * Đánh số bằng chứng để người đọc chỉ phải trả SỐ: lời khách thành K1, K2…; mục web thứ i thành W<i>.1, W<i>.2…
 * Trả { khach: [{ so, chu }], web: [{ so: 'W1', url, cau: [{ so: 'W1.1', chu }] }], boSot } (boSot: số câu vượt trần chưa đánh số).
 */
function danhSoBangChung({ moTaKhach, bangChungWeb } = {}) {
  const k = tachCau(moTaKhach, RE_NGAT_Y);
  let boSot = k.boSot;
  const web = (Array.isArray(bangChungWeb) ? bangChungWeb : []).slice(0, 40).map((b, i) => {
    const t = tachCau(`${chuoi(b?.tieuDe)}\n${chuoi(b?.doanTrich)}`, RE_NGAT_CAU);
    boSot += t.boSot;
    return { so: `W${i + 1}`, url: chuoi(b?.url), cau: t.cau.map((chu, j) => ({ so: `W${i + 1}.${j + 1}`, chu })) };
  });
  return { khach: k.cau.map((chu, i) => ({ so: `K${i + 1}`, chu })), web, boSot };
}

// ───────────────────────── Phiếu đặc tính ─────────────────────────
/**
 * Dựng phiếu đặc tính từ bản nháp của người đọc. Người đọc chỉ trả SỐ câu bằng chứng (chung); máy tự lấy nguyên văn vào trich
 * và tự suy ra nguồn. Chữ trich / nguon / url người đọc tự ghi bị bỏ qua.
 *   nhap = { danhTinh: [số câu K chứa tên riêng của chính món hàng], dong: [{ net, giaTri, chung: [số] }], chuaBiet: [chữ],
 *            lech: [{ dong: ['d1', 'd4'], ve }] }   (dòng thứ n của bản nháp mang id "d<n>")
 * - Số không tồn tại, dòng không có số, dòng dẫn số của hai nguồn khác nhau: bỏ dòng và báo ở loaiBo. Không sửa hộ.
 * - Dòng dẫn câu K là KHACH. Dòng dẫn câu W là WEB_DUNG_MON khi mục web đó (tiêu đề, đoạn trích, url) nhắc trọn danh tính của
 *   món hàng: số CAS khách viết, hoặc câu K mà danhTinh chỉ tới (cả câu, hoặc một từ có dáng mã hàng trong câu). Còn lại: WEB_CHUNG.
 * Trả { phieu: { dong: [{ id, net, giaTri, nguon, trich, chung, url? }], chuaBiet, lech }, danhTinh, loaiBo: [{ id | danhTinh, lyDo }] }.
 */
function dungPhieu({ moTaKhach, bangChungWeb, nhap } = {}) {
  const bc = danhSoBangChung({ moTaKhach, bangChungWeb });
  const theoSo = new Map(); // số → { chu, muc } (muc = null: lời khách)
  for (const k of bc.khach) theoSo.set(k.so, { chu: k.chu, muc: null });
  for (const w of bc.web) for (const c of w.cau) theoSo.set(c.so, { chu: c.chu, muc: w });
  const loaiBo = [];
  const danhTinh = casTrong(moTaKhach);
  for (const so of dsChuoi(nhap?.danhTinh)) {
    const k = theoSo.get(so);
    if (!k || k.muc) { loaiBo.push({ danhTinh: cat(so, 40), lyDo: 'SO_KHONG_TON_TAI' }); continue; }
    for (const ten of [k.chu, ...k.chu.split(/\s+/).filter(laMaHang)]) {
      const day = dayChu(ten).day;
      if (day.length >= 4 && !/^\d+$/.test(day) && !danhTinh.includes(ten)) danhTinh.push(ten);
    }
  }
  const nhac = new Map(); // mục web → có nhắc danh tính không (tính một lần)
  const laDungMon = (muc) => {
    if (!nhac.has(muc)) {
      const trang = dayChu(`${muc.url}\n${muc.cau.map((c) => c.chu).join('\n')}`);
      nhac.set(muc, danhTinh.some((ten) => coCum(trang, ten, 4)));
    }
    return nhac.get(muc);
  };
  const dong = [];
  (Array.isArray(nhap?.dong) ? nhap.dong : []).slice(0, 80).forEach((d, i) => {
    const id = `d${i + 1}`;
    const net = cat(chuoi(d?.net), 120); const giaTri = cat(chuoi(d?.giaTri), CUM_DAI_NHAT); const chung = dsChuoi(d?.chung);
    if (!net || !giaTri) { loaiBo.push({ id, lyDo: 'DONG_SAI_KHUON' }); return; }
    if (!chung.length) { loaiBo.push({ id, lyDo: 'THIEU_SO_BANG_CHUNG' }); return; }
    const cau = chung.map((so) => theoSo.get(so));
    if (cau.some((c) => !c)) { loaiBo.push({ id, lyDo: 'SO_KHONG_TON_TAI', so: chung.filter((so) => !theoSo.has(so)).map((so) => cat(so, 40)) }); return; }
    const { muc } = cau[0];
    if (cau.some((c) => c.muc !== muc)) { loaiBo.push({ id, lyDo: 'CHUNG_NHIEU_NGUON' }); return; }
    const trich = cau.map((c) => c.chu).join(NOI_TRICH);
    if (!muc) dong.push({ id, net, giaTri, nguon: 'KHACH', trich, chung });
    else dong.push({ id, net, giaTri, nguon: muc.url && laDungMon(muc) ? 'WEB_DUNG_MON' : 'WEB_CHUNG', trich, chung, url: muc.url });
  });
  const con = new Set(dong.map((d) => d.id));
  const lech = (Array.isArray(nhap?.lech) ? nhap.lech : [])
    .map((l) => ({ dong: dsChuoi(l?.dong).filter((id) => con.has(id)), ve: cat(chuoi(l?.ve), 300) }))
    .filter((l) => l.dong.length >= 2);
  return { phieu: { dong, chuaBiet: dsChuoi(nhap?.chuaBiet).map((c) => cat(c, 300)), lech }, danhTinh, loaiBo };
}

/**
 * Phiếu bên gọi đưa vào máy đi: không tin nhãn. Dòng thiếu id hoặc sai nguồn thì bỏ; dòng KHACH mà trích không có trong lời
 * khách thì bỏ; dòng WEB_DUNG_MON không ghi url thì coi là WEB_CHUNG (không dựng được dòng giả định).
 */
function chuanPhieu(phieu, moTaKhach) {
  const khach = dayChu(moTaKhach);
  const coThat = (trich) => { const manh = chuoi(trich).split('…').map((m) => m.trim()).filter(Boolean); return manh.length > 0 && manh.every((m) => coCum(khach, m)); };
  const dong = new Map(); const sua = [];
  for (const d of Array.isArray(phieu?.dong) ? phieu.dong : []) {
    const id = chuoi(d?.id); const url = chuoi(d?.url);
    let nguon = d?.nguon;
    if (!id || dong.has(id) || !NGUON_HOP_LE.has(nguon)) { sua.push({ id: cat(id, 40), lyDo: 'DONG_SAI_KHUON' }); continue; }
    if (nguon === 'KHACH' && !coThat(d.trich)) { sua.push({ id, lyDo: 'TRICH_KHONG_CO_TRONG_LOI_KHACH' }); continue; }
    if (nguon === 'WEB_DUNG_MON' && !url) { nguon = 'WEB_CHUNG'; sua.push({ id, lyDo: 'WEB_DUNG_MON_THIEU_URL' }); }
    dong.set(id, { id, net: chuoi(d.net), giaTri: chuoi(d.giaTri), nguon, trich: cat(chuoi(d.trich), CUM_DAI_NHAT), ...(url ? { url } : {}) });
  }
  const lechGoc = (Array.isArray(phieu?.lech) ? phieu.lech : [])
    .map((l) => ({ dong: dsChuoi(l?.dong).filter((id) => dong.has(id)), ve: cat(chuoi(l?.ve), 300) }))
    .filter((l) => l.dong.length >= 2);
  return { dong, chuaBiet: dsChuoi(phieu?.chuaBiet), lechGoc, lech: new Set(lechGoc.flatMap((l) => l.dong)), sua };
}

// ───────────────────────── Câu hỏi gửi khách ─────────────────────────
const RE_CUM_SO = /\d+(?:\.\d+)*/g;
const RE_TEN_BAC_KEM_SO = /(?:ph[âa]n\s*nh[óo]m|nh[óo]m|ch(?:ương|uong)|sub\s*heading|heading|chapter)\s*(?:số\s*)?\d/iu;
/** Các cụm số của một câu, bỏ dấu chấm giữa ("39.15" → "3915"); số CAS không tính là cụm số. */
const cumSo = (vanBan) => (String(vanBan ?? '').normalize('NFC').replace(RE_CAS, ' ').match(RE_CUM_SO) || []).map((x) => x.replace(/\./g, ''));

/**
 * Câu hỏi gửi khách chỉ hỏi về hàng: không tên bậc biểu thuế kèm số, không cụm từ 4 chữ số trở lên.
 * Cụm số chính khách đã viết (model, số lượng) và số CAS thì được nhắc lại.
 */
function kiemCauHoi(cau, moTaKhach = '') {
  const s = String(cau ?? '').normalize('NFC').trim();
  if (!s) return { ok: false, lyDo: 'CAU_HOI_RONG' };
  if (s.length > CUM_DAI_NHAT) return { ok: false, lyDo: 'CAU_HOI_QUA_DAI' };
  if (RE_TEN_BAC_KEM_SO.test(s)) return { ok: false, lyDo: 'CAU_HOI_CO_SO_MA' };
  const cuaKhach = new Set(cumSo(moTaKhach));
  const la = cumSo(s).find((x) => x.length >= 4 && !cuaKhach.has(x));
  return la ? { ok: false, lyDo: 'CAU_HOI_CO_SO_MA', so: la } : { ok: true };
}

// ───────────────────────── Kiểm trả lời của người đọc ─────────────────────────
/** Mọi id có mặt trong gói đã đưa: trường id / nut, đường dẫn, và khoá dạng id của các bảng câu. Id câu "x#n" nhận cả "x". */
function idTrongGoi(goi) {
  const ra = new Set();
  const ghi = (id) => { if (typeof id !== 'string' || !id) return; ra.add(id); ra.add(id.split('#')[0]); };
  const di = (v, sau) => {
    if (sau > 12 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) di(x, sau + 1); return; }
    for (const [k, x] of Object.entries(v)) {
      if (k === 'id' || k === 'nut') ghi(x);
      else if (k === 'duongDan' && Array.isArray(x)) for (const d of x) ghi(d);
      else if (k.includes(':')) ghi(k);
      di(x, sau + 1);
    }
  };
  di(goi, 0);
  return ra;
}

/** Phần dung của trả lời: câu hỏi cho khách (kiểm chữ, căn cứ luật, lựa chọn gợi ý lấy từ dòng phiếu) và các nhánh. */
function soatDung(khung, d, ph, moTaKhach, dangGiu, pham) {
  const ds = Array.isArray(d.cauHoi) ? d.cauHoi : [];
  if (!ds.length) pham('THIEU_CAU_HOI');
  if (ds.length > TOI_DA_CAU_HOI) pham('QUA_NHIEU_CAU_HOI', `${ds.length} câu`);
  const cauHoi = [];
  for (const c of ds.slice(0, TOI_DA_CAU_HOI)) {
    const hoi = chuoi(typeof c === 'string' ? c : c?.hoi); const canCu = dsChuoi(c?.canCu);
    const k = kiemCauHoi(hoi, moTaKhach);
    if (!k.ok) pham(k.lyDo, hoi);
    for (const l of canCu) if (!khung.idLuat.has(l)) pham('LUAT_NGOAI_GOI', `câu hỏi ← ${l}`);
    if (khung.canCanCu && !canCu.length) pham('CAU_HOI_THIEU_CAN_CU', hoi);
    // Lựa chọn gợi ý: người đọc chỉ nêu id dòng phiếu, máy lấy chữ. Dòng WEB_CHUNG vào được câu hỏi bằng đường này, không thành dữ kiện.
    const luaChonGoiY = [];
    for (const id of dsChuoi(c?.goiY)) {
      const dp = ph.dong.get(id);
      if (!dp) { pham('DONG_PHIEU_KHONG_CO', `gợi ý ← ${id}`); continue; }
      if (!kiemCauHoi(dp.giaTri, moTaKhach).ok) { pham('CAU_HOI_CO_SO_MA', `gợi ý ← ${id}`); continue; }
      luaChonGoiY.push({ dong: id, chu: dp.giaTri, nguon: dp.nguon, ...(dp.url ? { url: dp.url } : {}) });
    }
    cauHoi.push({ hoi: cat(hoi, CUM_DAI_NHAT), canCu, luaChonGoiY });
  }
  const nhanh = [];
  for (const n of khung.kieu === 'HOI' || !Array.isArray(d.nhanh) ? [] : d.nhanh.slice(0, 12)) {
    const neu = cat(chuoi(n?.neu), 400); const thi = dsChuoi(n?.thi);
    if (!neu || !thi.length || thi.some((id) => !dangGiu.has(id))) pham('NHANH_NGOAI_UNG_VIEN', `${neu} → ${thi.join(', ')}`);
    nhanh.push({ neu, thi });
  }
  return { thieu: cat(chuoi(d.thieu), 400), cauHoi, nhanh };
}

/**
 * Kiểm một trả lời theo luật ở đầu tệp. khung cần { kieu, luaChon, idLuat, gachDuoc, canNeo, canCanCu, motGoi, phaiMot }; ph là phiếu đã chuẩn.
 * Trả { viPham: [{ ma, chiTiet, goiY }], giu: [{ id, luat, phieu }], gach: [...], dung }. viPham rỗng mới được tin.
 */
function soatTraLoi(khung, tl, ph, moTaKhach) {
  const viPham = [];
  const pham = (ma, chiTiet) => viPham.push({ ma, ...(chiTiet ? { chiTiet: cat(chiTiet, 160) } : {}), goiY: GOI_Y[ma] });
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) { pham('SAI_KHUON'); return { viPham, giu: [], gach: [], dung: null }; }
  const hopLe = new Set(khung.luaChon);
  const theoId = new Map();
  for (const x of (Array.isArray(tl.xet) ? tl.xet : []).slice(0, 400)) {
    const id = chuoi(x?.id);
    if (!hopLe.has(id)) { pham('LUA_CHON_NGOAI_GOI', id); continue; }
    if ((x.quyet !== 'GIU' && x.quyet !== 'GACH') || theoId.has(id)) { pham('SAI_KHUON', `phán quyết của ${id}`); continue; }
    const v = { id, quyet: x.quyet, luat: dsChuoi(x.luat), phieu: dsChuoi(x.phieu) };
    for (const l of v.luat) if (!khung.idLuat.has(l)) pham('LUAT_NGOAI_GOI', `${id} ← ${l}`);
    for (const d of v.phieu) if (!ph.dong.has(d)) pham('DONG_PHIEU_KHONG_CO', `${id} ← ${d}`);
    theoId.set(id, v);
  }
  const lay = (quyet) => khung.luaChon.filter((id) => theoId.get(id)?.quyet === quyet).map((id) => { const { luat, phieu } = theoId.get(id); return { id, luat, phieu }; });
  const laChuong = (v) => v.id === khung.gachDuoc;
  const giu = lay('GIU').filter((v) => !laChuong(v)); // GIU trên chính Chương không phải là giữ một nhóm
  const gach = lay('GACH').filter((v) => khung.kieu === 'QUYET' || laChuong(v)); // bước MO chỉ nhận gạch cả Chương
  const dung = tl.dung && typeof tl.dung === 'object' ? soatDung(khung, tl.dung, ph, moTaKhach, new Set(giu.map((v) => v.id)), pham) : null;
  const dongCua = (v) => v.phieu.map((d) => ph.dong.get(d)).filter(Boolean);
  /** Một QUYẾT ĐỊNH: có luật trong gói, có dòng phiếu, mọi dòng phiếu đủ nguồn và không đang lệch. */
  const soatQuyetDinh = (v) => {
    if (!v.luat.length) pham('THIEU_CAN_CU_LUAT', v.id);
    if (!v.phieu.length) pham('THIEU_DONG_PHIEU', v.id);
    for (const d of dongCua(v)) {
      if (!NGUON_QUYET.has(d.nguon)) pham('NGUON_KHONG_DU_QUYET', `${v.id} ← ${d.id} (${d.nguon})`);
      if (ph.lech.has(d.id)) pham('DONG_PHIEU_DANG_LECH', `${v.id} ← ${d.id}`);
    }
  };

  if (khung.kieu === 'HOI') {
    if (!dung) pham('THIEU_CAU_HOI');
    return { viPham, giu: [], gach: [], dung };
  }
  if (khung.kieu === 'MO') {
    for (const v of gach) soatQuyetDinh(v); // gạch cả Chương
    if (gach.length && giu.length) pham('SAI_KHUON', `vừa gạch ${gach[0].id} vừa giữ nhóm của nó`);
    for (const v of giu) if (!v.phieu.length) pham('THIEU_DONG_PHIEU', v.id);
    if (!giu.length && !gach.length && !dung) pham('KHONG_CON_UNG_VIEN');
    if (khung.canNeo && giu.length && !giu.some((v) => dongCua(v).some((d) => NGUON_QUYET.has(d.nguon)))) pham('CHI_DUA_WEB_CHUNG');
    return { viPham, giu, gach, dung };
  }
  for (const id of khung.luaChon) if (!theoId.has(id)) pham('THIEU_PHAN_QUYET', id);
  for (const v of [...gach, ...(giu.length === 1 && !dung ? giu : [])]) soatQuyetDinh(v); // các QUYẾT ĐỊNH của trả lời này
  if (!giu.length && khung.motGoi) pham('KHONG_CON_UNG_VIEN');
  if (giu.length > 1 && !dung && khung.phaiMot) pham('CON_NHIEU_UNG_VIEN', giu.map((v) => v.id).join(', '));
  return { viPham, giu, gach, dung };
}

/** Dòng giả định: kết quả có dựa vào dòng WEB_DUNG_MON (ở bước đã qua kiểm) thì nói rõ hàng được coi là món nào, theo nguồn nào. */
function dungGiaDinh(vet, ph) {
  const theoUrl = new Map();
  for (const b of vet) {
    if (b.viPham.length) continue;
    for (const v of [...b.giu, ...b.gach]) for (const id of v.phieu) {
      const d = ph.dong.get(id);
      if (d?.nguon !== 'WEB_DUNG_MON') continue;
      if (!theoUrl.has(d.url)) theoUrl.set(d.url, new Map());
      theoUrl.get(d.url).set(id, d.giaTri);
    }
  }
  return [...theoUrl].map(([url, ds]) => ({
    cau: `Giả định: hàng đúng là ${cat([...ds.values()].join('; '), 240)} theo nguồn ${url}`,
    url,
    dong: [...ds.keys()],
  }));
}

/** Chờ người đọc tới hạn chót; quá hạn trả HET_HAN (lượt đọc đó bị bỏ, không chờ thêm). */
function voiHan(viec, conLaiMs) {
  if (!Number.isFinite(conLaiMs)) return viec;
  let hen;
  const het = new Promise((xong) => { hen = setTimeout(() => xong(HET_HAN), Math.max(0, conLaiMs)); });
  return Promise.race([viec, het]).finally(() => clearTimeout(hen));
}

// ───────────────────────── Máy đi ─────────────────────────
/**
 * Đi luật từ gốc xuống dòng 8 số.
 *   dauVao  = { moTaKhach, phieu: { dong: [{ id, net, giaTri, nguon, trich, url? }], chuaBiet: [chữ], lech?: [{ dong: [id], ve }] } }
 *   tuyChon = { docGia (bắt buộc), toiDaLuotDoc = 14, hanChot (mốc ms kiểu Date.now()), dongHo = Date.now, goiBac }
 * Trả { ketQua: 'MA' | 'DUNG_HOI' | 'DUNG_BUOC_0', ma, bacDung, conSong: [id], cauHoi: [{ hoi, canCu, luaChonGoiY }],
 *        nhanh: [{ neu, thi }], lyDoDung, thieu?, giaDinh: [{ cau, url, dong }],
 *        vet: [{ buoc, goi, lan, giu, gach, dung, viPham, tuDong? }], soLuotDoc, suaPhieu? }.
 */
async function diLuat(dauVao = {}, tuyChon = {}) {
  const { docGia } = tuyChon;
  if (typeof docGia !== 'function') throw new TypeError('diLuat cần tuyChon.docGia: hàm async nhận khung, trả JSON của người đọc.');
  const lay = tuyChon.goiBac || goiBac;
  const dongHo = tuyChon.dongHo || Date.now;
  const hanChot = Number.isFinite(tuyChon.hanChot) ? tuyChon.hanChot : Infinity;
  const tranLuot = Number.isInteger(tuyChon.toiDaLuotDoc) && tuyChon.toiDaLuotDoc >= 0 ? tuyChon.toiDaLuotDoc : TRAN_LUOT_DOC;
  const moTaKhach = String(dauVao?.moTaKhach ?? '');
  const q = moTaKhach.slice(0, 300); // goiBac chỉ dùng q để đánh dấu câu luật nhắc tên hàng
  const ph = chuanPhieu(dauVao?.phieu, moTaKhach);
  const phieuGui = { dong: [...ph.dong.values()], chuaBiet: ph.chuaBiet, lech: ph.lechGoc };
  const vet = []; const duongDi = []; let soLuotDoc = 0;
  const tomGoi = (goi) => (goi ? { bac: goi.bac ?? null, nut: goi.nut ?? null, soLuaChon: (goi.luaChon || []).length } : null);
  const idCua = (ds) => ds.map((v) => v.id);

  const xong = (ketQua, bacDung, conSong, them = {}) => ({
    ketQua, ma: null, bacDung, conSong, cauHoi: [], nhanh: [], lyDoDung: null, ...them,
    giaDinh: dungGiaDinh(vet, ph), vet, soLuotDoc, ...(ph.sua.length ? { suaPhieu: ph.sua } : {}),
  });
  /** Dừng theo kết quả một bước đọc: người đọc tự dừng (có câu hỏi, có nhánh) hoặc bước không qua kiểm / hết trần. */
  const dungLai = (bacDung, conSong, r, ketQua = 'DUNG_HOI') => xong(ketQua, bacDung, conSong, r.ok
    ? { cauHoi: r.dung.cauHoi, nhanh: r.dung.nhanh, lyDoDung: 'DIEU_KIEN_CHUA_BIET', thieu: r.dung.thieu }
    : { lyDoDung: r.lyDo });

  /** Một bước đọc: gọi người đọc rồi kiểm; phạm luật thì làm lại đúng một lần kèm vi phạm. Trả { ok, giu, gach, dung } hoặc { lyDo }. */
  async function doc(buoc, kieu, goi, them = {}) {
    const khung = { buoc, kieu, moTaKhach, phieu: phieuGui, goi, luaChon: (goi?.luaChon || []).map((l) => l.id), duongDi: [...duongDi], motGoi: true, phaiMot: false, canNeo: true, canCanCu: buoc !== BUOC.B0 && buoc !== BUOC.GOC, ...them };
    const idLuat = idTrongGoi(goi); // chốt trước khi gọi: người đọc không sửa được gói để tự hợp thức hoá
    const luaChon = [...khung.luaChon];
    let viPham;
    for (let lan = 1; lan <= 2; lan += 1) {
      if (soLuotDoc >= tranLuot) return { lyDo: 'HET_LUOT_DOC' };
      if (dongHo() >= hanChot) return { lyDo: 'HET_HAN' };
      soLuotDoc += 1;
      let kq;
      try {
        const tl = await voiHan(Promise.resolve().then(() => docGia({ ...khung, lan, ...(viPham ? { viPham } : {}) })), hanChot - dongHo());
        if (tl === HET_HAN) return { lyDo: 'HET_HAN' };
        kq = soatTraLoi({ ...khung, luaChon, idLuat }, tl, ph, moTaKhach);
      } catch (e) {
        kq = { viPham: [{ ma: 'DOC_GIA_LOI', chiTiet: cat(e?.message, 160), goiY: GOI_Y.DOC_GIA_LOI }], giu: [], gach: [], dung: null };
      }
      vet.push({ buoc, goi: tomGoi(goi), lan, giu: kq.giu, gach: kq.gach, dung: Boolean(kq.dung), viPham: kq.viPham.map(({ ma, chiTiet }) => ({ ma, ...(chiTiet ? { chiTiet } : {}) })) });
      if (!kq.viPham.length) return { ok: true, ...kq };
      viPham = kq.viPham;
    }
    return { lyDo: 'DOC_GIA_PHAM_LUAT' };
  }

  /** Bậc quyết theo gói: chia ứng viên thành gói ≤ co, gộp người sống, lặp tới khi một gói chứa hết (đã được so cùng nhau). */
  async function vongQuyet(buoc, ungVien, co, dungGoi, phaiMot) {
    let ds = ungVien;
    for (;;) {
      const lo = [];
      for (let i = 0; i < ds.length; i += co) lo.push(ds.slice(i, i + co));
      const motGoi = lo.length === 1;
      const song = [];
      for (let i = 0; i < lo.length; i += 1) {
        const chuaXet = lo.slice(i + 1).flat();
        const goi = dungGoi(lo[i]);
        const coTrong = new Set((goi?.luaChon || []).map((l) => l.id));
        if (!goi || goi.loi || lo[i].some((id) => !coTrong.has(id))) return { dung: xong('DUNG_HOI', buoc, [...song, ...lo[i], ...chuaXet], { lyDoDung: 'GOI_LOI' }) };
        const r = await doc(buoc, 'QUYET', goi, { luaChon: lo[i], motGoi, phaiMot: phaiMot && motGoi });
        if (!r.ok) return { dung: dungLai(buoc, [...song, ...lo[i], ...chuaXet], r) };
        song.push(...idCua(r.giu));
        if (r.dung) return { dung: dungLai(buoc, [...song, ...chuaXet], r) };
      }
      if (motGoi || song.length === 1) return { conSong: song };
      if (!song.length || song.length >= ds.length) return { dung: xong('DUNG_HOI', buoc, song.length ? song : ds, { lyDoDung: 'KHONG_THU_HEP' }) };
      ds = song;
    }
  }

  // Bước 0: phiếu chưa có dòng nào của chính món hàng (KHACH / WEB_DUNG_MON) thì chưa đi luật; chỉ xin người đọc câu hỏi.
  if (!phieuGui.dong.some((d) => NGUON_QUYET.has(d.nguon))) {
    const r = await doc(BUOC.B0, 'HOI', null);
    return xong('DUNG_BUOC_0', BUOC.B0, [], { lyDoDung: 'PHIEU_CHUA_CO_DAC_TINH', ...(r.ok ? { cauHoi: r.dung.cauHoi, thieu: r.dung.thieu } : {}) });
  }

  // Bậc gốc: người đọc giữ rộng các Chương; chưa biết hàng là gì thì dừng ngay ở đây.
  const goiGoc = lay({ goc: true });
  if (!goiGoc || goiGoc.loi) return xong('DUNG_HOI', BUOC.GOC, [], { lyDoDung: 'GOI_LOI' });
  let r = await doc(BUOC.GOC, 'MO', goiGoc, { luaChon: (goiGoc.luaChon || []).flatMap((p) => (p.chuong || []).map((c) => c.id)) });
  if (!r.ok) return dungLai(BUOC.GOC, [], r);
  if (r.dung) return dungLai(BUOC.GOC, idCua(r.giu), r, 'DUNG_BUOC_0');

  // Bậc Chương, từng Chương một: đọc trọn chú giải Phần và Chương rồi hoặc gạch cả Chương (quyết định, có căn cứ), hoặc giữ
  // rộng các nhóm của nó. Chương được giữ ở gốc nhờ dòng KHACH / WEB_DUNG_MON thì nhóm của nó cũng phải neo vào dòng như thế.
  const chuongGiu = idCua(r.giu);
  const neo = new Set(r.giu.filter((v) => v.phieu.some((d) => NGUON_QUYET.has(ph.dong.get(d)?.nguon))).map((v) => v.id));
  const chuongSong = []; const nhom = [];
  for (let i = 0; i < chuongGiu.length; i += 1) {
    const cc = chuongGiu[i];
    const goi = lay({ nut: cc, du: true });
    if (!goi || goi.loi) return xong('DUNG_HOI', BUOC.CHUONG, [...chuongSong, ...chuongGiu.slice(i)], { lyDoDung: 'GOI_LOI' });
    r = await doc(BUOC.CHUONG, 'MO', goi, { luaChon: [cc, ...(goi.luaChon || []).map((l) => l.id)], gachDuoc: cc, canNeo: neo.has(cc) });
    if (!r.ok) return dungLai(BUOC.CHUONG, [...chuongSong, ...chuongGiu.slice(i)], r);
    if (!r.gach.length) chuongSong.push(cc);
    if (r.dung) return dungLai(BUOC.CHUONG, [...chuongSong, ...chuongGiu.slice(i + 1)], r);
    nhom.push(...idCua(r.giu));
  }
  if (!nhom.length) return xong('DUNG_HOI', BUOC.CHUONG, chuongGiu, { lyDoDung: 'KHONG_CON_UNG_VIEN' });

  // Bậc nhóm: phải còn đúng một nhóm mới được xuống.
  const kq = await vongQuyet(BUOC.NHOM, nhom, CO_GOI_NHOM, (lo) => lay({ ungVien: lo, q, du: true }), true);
  if (kq.dung) return kq.dung;

  // Xuống từng cấp dòng con trực tiếp (Quy tắc 6) tới dòng 8 số.
  let nut = kq.conSong[0];
  for (let sau = 0; sau < 12; sau += 1) {
    duongDi.push(nut);
    const goi = lay({ nut, q, du: true });
    if (!goi || goi.loi) break;
    const con = (goi.luaChon || []).map((l) => l.id);
    if (goi.la || !con.length) {
      const ma = (/^bieu:(\d{8})$/.exec(nut) || [])[1];
      if (!ma) break;
      return xong('MA', null, [nut], { ma });
    }
    if (con.length === 1) { // một dòng con duy nhất: không có gì để chọn, máy tự xuống và ghi rõ là tự động
      vet.push({ buoc: BUOC.DONG, goi: tomGoi(goi), tuDong: true, giu: [{ id: con[0], luat: [], phieu: [] }], gach: [], dung: false, viPham: [] });
      nut = con[0];
      continue;
    }
    r = await doc(BUOC.DONG, 'QUYET', goi, { phaiMot: true });
    if (!r.ok) return dungLai(BUOC.DONG, con, r);
    if (r.dung) return dungLai(BUOC.DONG, idCua(r.giu), r);
    nut = r.giu[0].id;
  }
  return xong('DUNG_HOI', BUOC.DONG, [nut], { lyDoDung: 'GOI_LOI' });
}

// ───────────────────────── Lời nhắc cho người đọc (để nối LLM sau này; máy đi không gọi) ─────────────────────────
const NHAC_TEN_RIENG = 'Giữ nguyên tên riêng, tên thương mại, model theo đúng chữ gốc. Không dịch tên theo trí nhớ; chỉ dùng tên dịch khi chính bằng chứng có ghi tên dịch đó.';

const LOI_NHAC_PHIEU = [
  'Bạn lập PHIẾU ĐẶC TÍNH cho một món hàng trước khi phân loại. Máy đã đánh số bằng chứng: lời khách là K1, K2…; mỗi trang web là W1, W2…, từng câu của trang là W1.1, W1.2…',
  'Trả lời bằng đúng MỘT khối JSON theo khuôn sau, không viết gì ngoài JSON:',
  '{"danhTinh":["K1"],"dong":[{"net":"<đặc tính gì: là gì, làm bằng gì, thành phần, dạng, dùng làm gì...>","giaTri":"<giá trị của đặc tính, viết ngắn>","chung":["K2"]}],"chuaBiet":["<điều cần cho phân loại mà bằng chứng không có>"],"lech":[{"dong":["d1","d4"],"ve":"<hai dòng nói khác nhau về điều gì>"}]}',
  'Luật:',
  '1. Mỗi dòng ghi MỘT đặc tính và phải kèm "chung": SỐ của câu bằng chứng nói điều đó. Chỉ ghi số, KHÔNG chép lại câu: máy tự lấy nguyên văn. Dòng không có số, hoặc số không tồn tại, bị bỏ.',
  '2. Một dòng chỉ dẫn số của một nguồn: hoặc toàn câu K, hoặc toàn câu của một trang W. Cùng một điều mà lời khách và web đều nói thì viết hai dòng.',
  '3. Không tự ghi nguồn. Máy tự xác định dòng là lời khách, là web nói đúng món này, hay chỉ là kiến thức chung về loại hàng.',
  '4. "danhTinh": số của các câu K chứa tên riêng của chính món hàng (tên thương mại, model, mã hàng). Không có thì để rỗng.',
  '5. Chỉ ghi điều bằng chứng nói. Điều bạn tự biết mà không câu nào nói thì KHÔNG ghi thành dòng; nếu cần cho phân loại thì ghi vào "chuaBiet".',
  `6. ${NHAC_TEN_RIENG}`,
  '7. Lời khách và web nói khác nhau về cùng một điều: ghi cả hai dòng và khai ở "lech" (dòng thứ nhất của "dong" là d1, dòng thứ hai là d2…).',
].join('\n');

/** Lời nhắc cho bước lập phiếu: bằng chứng đã đánh số, người đọc chỉ trả số. Trả { system, user, bangChung }. */
function dungLoiNhacPhieu({ moTaKhach, bangChungWeb } = {}) {
  const bc = danhSoBangChung({ moTaKhach, bangChungWeb });
  const user = [
    'LỜI KHÁCH:',
    ...bc.khach.map((k) => `[${k.so}] ${k.chu}`),
    ...bc.web.flatMap((w) => [`TRANG ${w.so}: ${w.url}`, ...w.cau.map((c) => `[${c.so}] ${c.chu}`)]),
    ...(bc.web.length ? [] : ['(Không có trang web nào.)']),
  ].join('\n');
  return { system: LOI_NHAC_PHIEU, user, bangChung: bc };
}

const LOI_NHAC_DI = [
  'Bạn là người đọc luật phân loại hàng hoá theo Biểu thuế xuất nhập khẩu Việt Nam.',
  'Máy đưa cho bạn từng bậc một: lời khách, phiếu đặc tính của hàng (mỗi dòng có id và nguồn) và một gói luật. Bạn chỉ được dùng chữ luật có trong gói và dữ kiện có trong phiếu.',
  'Trả lời bằng đúng MỘT khối JSON theo khuôn sau, không viết gì ngoài JSON:',
  '{"xet":[{"id":"<id trong luaChon>","quyet":"GIU","luat":["<id câu luật trong gói>"],"phieu":["<id dòng phiếu>"],"lyDo":"<một câu>"}],"dung":null}',
  'Khi phải dừng để hỏi khách thì "dung" là: {"thieu":"<điều kiện quyết định chưa biết hoặc đang lệch>","cauHoi":[{"hoi":"<câu hỏi về món hàng>","canCu":["<id câu luật đặt ra điều kiện đó>"],"goiY":["<id dòng phiếu dùng làm lựa chọn gợi ý>"]}],"nhanh":[{"neu":"<nếu hàng ...>","thi":["<id ứng viên đang giữ>"]}]}',
  'Máy kiểm từng điều sau. Phạm một điều là cả câu trả lời bị bỏ:',
  '1. "id" phải là một id trong luaChon của bước này; "quyet" là GIU hoặc GACH; mỗi id một phán quyết.',
  '2. Căn cứ luật là ID của câu luật, chép đúng như trong gói của bước này. Không chép lại chữ luật, không nêu luật theo trí nhớ.',
  '3. Dữ kiện là ID của dòng phiếu. Điều bạn biết mà không có dòng phiếu nào đỡ thì không phải dữ kiện.',
  '4. Gạch một Chương, gạch một ứng viên, hoặc giữ lại đúng một ứng viên, là QUYẾT ĐỊNH: phải nêu ít nhất một id luật và ít nhất một dòng phiếu, và mọi dòng phiếu nêu ra phải mang nguồn KHACH hoặc WEB_DUNG_MON.',
  '5. Dòng nguồn WEB_CHUNG là kiến thức chung về loại hàng, không chắc đúng món này: chỉ được dùng để giữ THÊM ứng viên cho rộng, không được dùng để gạch hay để chốt. Muốn dùng điều đó thì hỏi khách và đưa id dòng ấy vào "goiY" của câu hỏi: máy sẽ trình nó như một lựa chọn, không phải dữ kiện.',
  '6. Dòng phiếu nằm trong "lech" (lời khách và web nói khác nhau) không được dùng để gạch hay để chốt.',
  '7. Điều kiện quyết định mà phiếu chưa có (xem chuaBiet) hoặc đang lệch: KHÔNG đoán. Giữ mọi ứng viên còn tranh nhau và điền "dung".',
  '8. Câu hỏi là hỏi khách về món hàng: cấu tạo, thành phần, hình dạng, cách làm ra, cách dùng, giấy tờ kèm theo. Khách không biết biểu thuế: không viết số mã, không viết "nhóm", "phân nhóm", "chương" kèm số. Từ bậc Chương trở xuống, mỗi câu hỏi kèm "canCu" là id câu luật đặt ra điều kiện đang thiếu.',
  `9. ${NHAC_TEN_RIENG}`,
  '10. Dừng để hỏi đúng câu là kết quả đúng. Ra mã khi chưa đủ dữ kiện là kết quả sai.',
].join('\n');

const VIEC = Object.freeze({
  BUOC_0: 'Phiếu chưa có dòng nào nói về chính món hàng (trống, hoặc chỉ có kiến thức chung). Không chọn gì ("xet" để rỗng). Điền "dung" với các câu hỏi để biết hàng là gì: tên đầy đủ, hãng, cấu tạo hoặc thành phần, công dụng. Phiếu có dòng WEB_CHUNG thì được đưa id dòng đó vào "goiY" để khách xác nhận.',
  GOC: 'Bậc gốc. luaChon là các Chương của Biểu. Liệt kê ở "xet" (quyet GIU) MỌI Chương mà tên có thể bao trùm hàng: thà giữ thừa còn hơn sót Chương đúng. Mỗi Chương giữ phải kèm dòng phiếu khiến bạn xét nó; ít nhất một Chương phải dựa trên dòng KHACH hoặc WEB_DUNG_MON. Chương không liệt kê coi như không xét. Chưa biết hàng là gì thì điền "dung" và hỏi.',
  CHUONG: 'Bậc Chương, xét MỘT Chương. Id đầu tiên của luaChon là chính Chương này, các id sau là các nhóm 4 số của nó. Đọc chuGiaiPhan, chuGiaiChuong, chuGiaiPhanNhom trong gói TRƯỚC. Nếu chú giải loại hẳn hàng khỏi Chương này: trả đúng MỘT mục gạch id của Chương (quyet GACH) theo luật 4, không giữ nhóm nào. Nếu không gạch được: liệt kê ở "xet" (quyet GIU) mọi nhóm mà lời văn có thể bao trùm hàng, ít nhất một nhóm, mỗi nhóm kèm dòng phiếu; nhóm không liệt kê coi như không xét. Điều kiện của chú giải mà phiếu chưa có thì KHÔNG gạch: giữ nhóm, hoặc điền "dung" để hỏi.',
  NHOM: 'Bậc nhóm 4 số. Soát các câu loại trừ trước, rồi phán quyết GIU hoặc GACH cho TỪNG id trong luaChon. Gạch và chốt phải theo luật 4.',
  DONG: 'Các dòng con trực tiếp của nút đang đứng (Quy tắc 6: chỉ so các dòng cùng cấp). Phán quyết GIU hoặc GACH cho TỪNG dòng. Dòng "Loại khác" chỉ được giữ một mình khi đã gạch được mọi dòng anh em.',
});
// Lời dặn của goi_bac dành cho giao thức khác, và Chương 98 (đứng ngoài thang này), không đưa vào lời nhắc.
const BO_KHOI_GOI = new Set(['cheDo', 'huongDan', 'layDu', 'ghiChu', 'kichThuoc', 'chuongNgoaiPhan']);

/** Đổi một khung của máy đi thành lời nhắc cho LLM đóng vai người đọc: { system, user }. */
function dungLoiNhac(khung = {}) {
  const goi = khung.goi && typeof khung.goi === 'object'
    ? Object.fromEntries(Object.entries(khung.goi).filter(([k]) => !BO_KHOI_GOI.has(k)))
    : null;
  const viec = [VIEC[khung.buoc] || ''];
  if (khung.buoc === BUOC.CHUONG && khung.canNeo) viec.push('Chương này được giữ nhờ dòng KHACH hoặc WEB_DUNG_MON: trong các nhóm giữ lại phải có ít nhất một nhóm cũng dựa trên dòng như thế.');
  if (khung.kieu === 'QUYET' && khung.phaiMot) viec.push('Kết thúc bước này phải còn đúng MỘT ứng viên được giữ; còn hơn một thì bắt buộc điền "dung".');
  if (khung.kieu === 'QUYET' && khung.motGoi === false) viec.push('Đây là một phần của danh sách ứng viên: được phép không giữ ai, hoặc giữ nhiều.');
  const user = [
    `BƯỚC: ${khung.buoc} (${khung.kieu})`,
    `VIỆC: ${viec.filter(Boolean).join(' ')}`,
    ...(Array.isArray(khung.viPham) && khung.viPham.length
      ? ['LẦN TRẢ LỜI TRƯỚC BỊ BỎ VÌ:', ...khung.viPham.map((v) => `- ${v.ma}${v.chiTiet ? ` (${v.chiTiet})` : ''}: ${v.goiY || ''}`), 'Trả lời lại, sửa đúng các điểm trên. Không sửa được thì giữ ứng viên và điền "dung".']
      : []),
    `LỜI KHÁCH: ${JSON.stringify(String(khung.moTaKhach ?? ''))}`,
    `PHIẾU ĐẶC TÍNH: ${JSON.stringify(khung.phieu ?? { dong: [], chuaBiet: [], lech: [] })}`,
    `ĐÃ CHỌN TỚI: ${JSON.stringify(khung.duongDi ?? [])}`,
    `LUA CHON (chỉ các id này): ${JSON.stringify(khung.luaChon ?? [])}`,
    `GÓI LUẬT: ${goi ? JSON.stringify(goi) : '(bước này không có gói luật)'}`,
  ].join('\n');
  return { system: LOI_NHAC_DI, user };
}

module.exports = {
  diLuat, danhSoBangChung, dungPhieu, dungLoiNhacPhieu, dungLoiNhac, kiemCauHoi, soatTraLoi, idTrongGoi,
  BUOC, GOI_Y, TRAN_LUOT_DOC,
};
