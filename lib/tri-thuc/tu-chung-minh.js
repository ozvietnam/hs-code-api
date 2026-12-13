// lib/tri-thuc/tu-chung-minh.js — "Mỗi ứng viên tự chứng minh" ở bậc 4 số (ADR-0013 hướng A gặp hướng B, ADR-0016 trụ cột 2).
//
// Tất định, 0 lượt LLM, không gọi mạng. Mô-đun làm ba việc và CHỈ MỘT việc được phép loại nhóm:
//   1. GHI NHẬN bằng chứng tên -> luật cho từng nhóm trong rổ (thực thể Móng v2, tra đủ, chỉ tính khi tên hàng đứng ở vị trí
//      chính của câu luật). Không loại, không quyết theo bằng chứng này: đo trên 1.255 thông báo phân loại cho thấy tên khai
//      thường không phải bản chất hàng.
//   2. LOẠI nhóm khi vật liệu khách nói rõ trái hẳn vật liệu mà lời văn tên nhóm yêu cầu ("... bằng sắt hoặc thép").
//   3. Hàng nói rõ là BỘ PHẬN của một máy: thêm vào rổ nơi nhận bộ phận theo lời văn Biểu thuế (nút "Bộ phận" trong nhóm
//      máy chủ, hoặc nhóm bộ phận nêu rõ "dùng cho máy thuộc nhóm ..."). Chỉ thêm, không loại.
//
// Mô-đun KHÔNG chọn mã và không chốt. Kết quả vẫn phải qua bộ đi bậc (luật bộ phận S2, soát loại trừ, kiemVet).
// Mặc định TẮT: chỉ chạy khi bộ đi bậc nhận opts.tuChungMinh === true.
'use strict';

const { chu } = require('./ghim-toa-do');
const { danhSachNutBieu } = require('./bac-bieu');
const { cuaVaoMoRong } = require('./thuc-the');

const CJK_RE = /[㐀-鿿豈-﫿]/u;
const RE_TEN_LA_BO_PHAN = /^[-\s]*(?:các\s+)?(?:bộ phận|phụ kiện|linh kiện|phụ tùng)(?![\p{L}])/iu;
const RE_TEN_GOM_BO_PHAN = /(?:và|;|,)\s*(?:các\s+)?bộ phận(?:\s+rời)?\s+(?:của|khác của)/iu;
const RE_CUA_MAY = /^[-\s]*(?:của|dùng cho|cho)\s+/iu;
const RE_MAY = '(?:máy|xe|động cơ|thiết bị|tủ|hệ thống|dây chuyền|lò|bơm|quạt|bộ)';

const soNut = (nut) => String(nut || '').replace(/^bieu:/, '').replace(/:td\d+/g, '');

/** Rút các nhóm 4 số máy chủ mà lời văn nút NÊU RÕ ("thuộc các nhóm từ 84.25 đến 84.30", "nhóm 85.01 hoặc 85.02"). Bỏ phần sau chữ "trừ". */
function rutNhomMayChuNeuRo(vanBan, tonTaiNhom) {
  const sach = String(vanBan || '')
    .replace(/\([^)]*\)/g, (m) => (/trừ/iu.test(m) ? ' ' : m))
    .split(/(?<![\p{L}])trừ(?![\p{L}])/iu)[0];
  const ra = new Set();
  const re = /nhóm\s+(?:từ\s+)?(\d\d\.\d\d(?:\s*(?:,|hoặc|và|đến)\s*(?:nhóm\s+)?\d\d\.\d\d)*)/giu;
  let m;
  while ((m = re.exec(sach))) {
    const cum = m[1];
    const so = [...cum.matchAll(/\d\d\.\d\d/g)].map((x) => x[0].replace('.', ''));
    const dai = /(\d\d\.\d\d)\s*đến\s*(?:nhóm\s+)?(\d\d\.\d\d)/u.exec(cum);
    if (dai) {
      const a = Number(dai[1].replace('.', ''));
      const b = Number(dai[2].replace('.', ''));
      if (b > a && b - a <= 40) for (let x = a; x <= b; x += 1) so.push(String(x).padStart(4, '0'));
    }
    for (const s of so) if (!tonTaiNhom || tonTaiNhom(s)) ra.add(s);
  }
  return [...ra].sort();
}

let _chiMuc = null;

/**
 * Bảng "bộ phận theo từng bậc": mọi nút của Biểu thuế mà chính lời văn nói nó là nơi nhận bộ phận.
 * Mỗi mục: { nut, ma, nhom4, kieu, mayChuNeuRo[], trich } — `trich` là nguyên văn tên nút.
 *   kieu TEN_LA_BO_PHAN   : tên nút là "Bộ phận ..." / "Phụ kiện ..." (ở mọi bậc 4, 5, 6, 7, 8 số);
 *   kieu TEN_GOM_BO_PHAN  : tên nhóm gồm cả hàng lẫn bộ phận ("Xích và các bộ phận của xích");
 *   kieu CUA_MAY_NEU_RO   : nút con của một nút bộ phận, ghi "Của máy thuộc nhóm ...".
 */
function chiMucBoPhan() {
  if (_chiMuc) return _chiMuc;
  // Chương 98 là chương ưu đãi riêng của Việt Nam, có hàng rào riêng trong bộ đi bậc: không đưa vào bảng bộ phận.
  const ids = danhSachNutBieu().filter((id) => /^bieu:\d{4}/.test(id) && !id.startsWith('bieu:98'));
  const coNhom = new Set(ids.filter((id) => /^bieu:\d{4}$/.test(id)).map((id) => id.slice(5)));
  const tonTai = (m4) => coNhom.has(m4);
  const muc = [];
  const nutBoPhan = new Set();
  for (const id of ids) {
    const vb = chu(id);
    if (typeof vb !== 'string' || !vb) continue;
    const ma = soNut(id);
    let kieu = null;
    if (RE_TEN_LA_BO_PHAN.test(vb)) kieu = 'TEN_LA_BO_PHAN';
    else if (ma.length === 4 && RE_TEN_GOM_BO_PHAN.test(vb)) kieu = 'TEN_GOM_BO_PHAN';
    if (!kieu) continue;
    nutBoPhan.add(id);
    muc.push({ nut: id, ma, nhom4: ma.slice(0, 4), kieu, mayChuNeuRo: rutNhomMayChuNeuRo(vb, tonTai), trich: vb });
  }
  // Nút con "Của máy thuộc nhóm ..." nằm dưới một nhóm bộ phận.
  const nhomLaBoPhan = new Set(muc.filter((x) => x.ma.length === 4 && x.kieu === 'TEN_LA_BO_PHAN').map((x) => x.ma));
  for (const id of ids) {
    if (nutBoPhan.has(id)) continue;
    const ma = soNut(id);
    if (ma.length <= 4 || !nhomLaBoPhan.has(ma.slice(0, 4))) continue;
    const vb = chu(id);
    if (typeof vb !== 'string' || !RE_CUA_MAY.test(vb)) continue;
    let mayChu = rutNhomMayChuNeuRo(vb, tonTai);
    // Nhóm bộ phận đã tự nêu máy chủ (8409 chỉ cho động cơ 84.07, 84.08) thì dòng con "dùng cho máy thuộc nhóm 84.29"
    // chỉ là chia nhỏ bên trong, không mở thêm máy chủ mới.
    const mayChuCuaNhom = (muc.find((x) => x.ma === ma.slice(0, 4)) || {}).mayChuNeuRo || [];
    if (mayChuCuaNhom.length) mayChu = mayChu.filter((m) => mayChuCuaNhom.includes(m));
    if (!mayChu.length) continue;
    muc.push({ nut: id, ma, nhom4: ma.slice(0, 4), kieu: 'CUA_MAY_NEU_RO', mayChuNeuRo: mayChu, trich: vb });
  }
  const theoNhom4 = new Map();
  const choMayChu = new Map();
  for (const x of muc) {
    if (!theoNhom4.has(x.nhom4)) theoNhom4.set(x.nhom4, []);
    theoNhom4.get(x.nhom4).push(x);
    for (const m of x.mayChuNeuRo) {
      if (m === x.nhom4) continue;
      if (!choMayChu.has(m)) choMayChu.set(m, []);
      choMayChu.get(m).push(x);
    }
  }
  _chiMuc = { muc, theoNhom4, choMayChu };
  return _chiMuc;
}

/**
 * Nơi nhận bộ phận của máy thuộc nhóm `nhomMayChu`, theo lời văn Biểu thuế:
 *   (a) chính nhóm máy chủ, khi trong nhóm đó có nút "Bộ phận" hoặc tên nhóm gồm cả bộ phận;
 *   (b) nhóm khác có nút bộ phận nêu rõ dùng cho máy thuộc nhóm này.
 * Trả mảng { ma4, nut (nút sâu nhất nêu căn cứ), kieu, trich }.
 */
function noiNhanBoPhanCuaMayChu(nhomMayChu) {
  const m4 = String(nhomMayChu || '').slice(0, 4);
  const cm = chiMucBoPhan();
  const ra = new Map();
  const dat = (ma4, x) => {
    const cu = ra.get(ma4);
    if (!cu || x.ma.length > soNut(cu.nut).length) ra.set(ma4, { ma4, nut: x.nut, kieu: x.kieu, trich: x.trich });
  };
  for (const x of cm.theoNhom4.get(m4) || []) if (x.kieu !== 'CUA_MAY_NEU_RO') dat(m4, x);
  for (const x of cm.choMayChu.get(m4) || []) dat(x.nhom4, x);
  return [...ra.values()];
}

/**
 * Tách bản chất hàng từ mô tả: tên hàng chính, có phải bộ phận không, máy chủ là gì.
 * Hiểu khuôn ERP ba ô "Tên / Chất liệu / Công dụng". Mô tả có chữ Hán thì không tự tách tên (để Bước 0 lo).
 */
function tachBanChat(tenHang, moTa = '') {
  const goc = `${tenHang || ''} ${moTa || ''}`.trim();
  const o = String(tenHang || '').split(' / ');
  const baO = o.length === 3;
  const phanTen = baO ? o[0] : goc;
  const phanCongDung = baO && !/^none$/iu.test(o[2].trim()) ? o[2].trim() : '';

  let mayChu = null;
  const reSau = new RegExp(`(?:^|[\\s,(])(?:của|dùng cho|dùng trên|lắp cho|lắp trên|lắp vào|cho)\\s+(${RE_MAY}(?![\\p{L}])[^,;()/.:]{0,60})`, 'iu');
  const m1 = reSau.exec(phanTen);
  if (m1) mayChu = m1[1];
  if (!mayChu && phanCongDung) {
    const m2 = new RegExp(`(?:bộ phận|linh kiện|phụ tùng|phụ kiện)\\s+(?:của|cho|dùng cho)?\\s*(${RE_MAY}(?![\\p{L}])[^,;()/.:]{0,60})`, 'iu').exec(phanCongDung)
      || reSau.exec(` ${phanCongDung}`);
    if (m2) mayChu = m2[1];
    else if (new RegExp(`^${RE_MAY}(?![\\p{L}])`, 'iu').test(phanCongDung) && phanCongDung.split(/\s+/).length <= 6) mayChu = phanCongDung;
  }
  if (mayChu) mayChu = mayChu.trim().toLowerCase();
  const coChuBoPhan = /(?<![\p{L}])(?:bộ phận|linh kiện|phụ tùng)(?![\p{L}])/iu.test(`${phanTen} ${phanCongDung}`);
  // "X dùng cho máy Y" chưa chắc là bộ phận (dầu bôi trơn cho động cơ, dung dịch xử lý khí thải): chỉ coi là bộ phận khi
  // mô tả có chữ "bộ phận / linh kiện / phụ tùng".
  const laBoPhan = coChuBoPhan;

  let tenChinh = null;
  if (!CJK_RE.test(phanTen)) {
    let s = phanTen.split(/[,(:;]/)[0];
    s = s.split(/\s+(?:của|dùng|cho|bằng|để|làm từ|chứa|có|không|đã|dạng|loại|hiệu|model)\s+/iu)[0];
    s = s.replace(/^(?:bộ phận|linh kiện|phụ tùng)\s*:?\s*/iu, '').trim().toLowerCase();
    if (s.length >= 2) tenChinh = s;
  }
  return { tenChinh, laBoPhan, mayChu };
}

// ---------------------------------------------------------------------------------------------------------------
// Bằng chứng tên -> luật. Tra ĐỦ kho thực thể (không qua gói 8 KB của Cửa A: gói đó cắt bớt thực thể, làm "chỉ một nhóm
// có bằng chứng" thành giả). Chỉ tính khi tên hàng đứng ở VỊ TRÍ CHÍNH của tên thực thể / câu luật:
//   MANH : tên thực thể trùng hẳn tên hàng;
//   DAU  : tên thực thể là phần đầu của tên hàng ("kéo cắt" trong "kéo cắt tỉa lông mũi"), hoặc tên hàng mở đầu một mục
//          liệt kê của câu luật mà trước nó trong cùng vế không có chữ phụ thuộc ("dùng cho", "của", "bằng", "trừ"...).
// Không tính: tên thực thể nằm ở đuôi tên hàng ("bộ điều khiển" trong "vỏ khung bộ điều khiển", "xe máy điện" trong
// "bộ chống trộm xe máy điện"), tên hàng nằm sau "dùng cho" trong câu luật (đồng hồ đeo tay ở nhóm 83.08), khớp nghĩa, va chạm.
const GIOI_HAN_TRA = 400;
const RE_PHU_THUOC = /(?<![\p{L}])(?:dùng cho|dùng để|dùng trong|dùng với|dùng làm|sử dụng cho|của|cho|trừ|không bao gồm|không kể|thuộc|bằng|để|chứa|có|với|từ)(?![\p{L}])/iu;
const chuanSo = (x) => String(x || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Xếp hạng một lần khớp của thực thể với tên hàng: { hang: 'MANH'|'DAU', doan } hoặc null. `doan` = thứ tự đoạn (0 = cấp nhóm) khi tên là đường cha "A > B > C". */
function hangKhop(k, cauHoi) {
  if (!k || k.vaCham) return null;
  const q = chuanSo(cauHoi);
  const n = chuanSo(k.ten);
  if (!q || !n) return null;
  if (k.kieuKhop === 'TRUNG') return { hang: 'MANH', doan: null };
  if (k.kieuKhop === 'NAM_TRONG_CAU') {
    return (q === n || q.startsWith(`${n} `)) ? { hang: 'DAU', doan: null } : null;
  }
  if (k.kieuKhop === 'CHUA_CUM') {
    const cacDoan = n.split(' > ');
    for (let i = 0; i < cacDoan.length; i += 1) {
      const doan = cacDoan[i].replace(/^[-\s]+/, '');
      let tu = 0;
      for (;;) {
        const vt = doan.indexOf(q, tu);
        if (vt < 0) break;
        tu = vt + 1;
        // Tên hàng phải là TRỌN một mục của câu luật. Sau chỗ khớp còn chữ bổ nghĩa ("thùng rác CÓ NẮP", "tấm nhựa PVC
        // TRẢI SÀN", "bán thành phẩm CỦA thép không gỉ") thì đó là một loại hẹp hơn: hàng chưa chắc là loại đó.
        const duoi = doan.slice(vt + q.length);
        if (!/^\s*(?:$|[,;)]|(?:và|hoặc)(?![\p{L}]))/iu.test(duoi)) continue;
        const ve = doan.slice(0, vt).split(';').pop();
        const dungDauMuc = ve.trim() === '' || /[,(]\s*$/.test(ve) || /(?<![\p{L}])(?:và|hoặc)\s+$/iu.test(ve);
        if (dungDauMuc && !RE_PHU_THUOC.test(ve)) return { hang: 'DAU', doan: cacDoan.length > 1 ? i : null };
      }
    }
  }
  return null;
}

/**
 * Tra đủ kho thực thể cho một tên hàng. Trả { du, theoNhom: Map(nhóm 4 số -> { hang, sau, nut, cau, thucThe }) }.
 * `du` = false khi kết quả chạm trần tra (không dám nói "chỉ có nhóm này").
 */
async function timBangChung(cauHoi, timThucThe) {
  const ra = new Map();
  if (!cauHoi || typeof timThucThe !== 'function') return { du: false, theoNhom: ra };
  let kq;
  try { kq = await timThucThe(cauHoi, { gioiHan: GIOI_HAN_TRA }); } catch { return { du: false, theoNhom: ra }; }
  const ds = (kq && kq.thucThe) || [];
  for (const e of ds) {
    if (!e || e.timBang === 'nghia') continue;
    let tot = null;
    for (const k of e.khop || []) {
      const h = hangKhop(k, cauHoi);
      if (h && (!tot || (h.hang === 'MANH' && tot.hang !== 'MANH'))) tot = h;
    }
    if (!tot) continue;
    for (const t of e.thuoc || []) {
      const ma = soNut(t && t.nut);
      if (!/^\d{4,}$/.test(ma)) continue;
      const m4 = ma.slice(0, 4);
      // Tên là đường cha của dòng biểu và chữ khớp nằm ở đoạn cấp nhóm: bằng chứng chỉ sâu tới bậc 4, dù nút là dòng 8 số.
      const sau = tot.doan === 0 ? 4 : (tot.doan != null && tot.doan === 1 && ma.length > 6 ? 6 : ma.length);
      const cu = ra.get(m4);
      const hon = !cu || (tot.hang === 'MANH' && cu.hang !== 'MANH') || (tot.hang === cu.hang && sau > cu.sau);
      if (hon) ra.set(m4, { hang: tot.hang, sau, nut: t.nut, cau: t.cau || t.nut, thucThe: String(e.ten || '').slice(0, 160) });
    }
  }
  return { du: ds.length < GIOI_HAN_TRA, theoNhom: ra };
}

// ---------------------------------------------------------------------------------------------------------------
// Phản chứng vật liệu. Nhóm mà lời văn tên nhóm nêu vật liệu ở MỌI vế ("... bằng sắt hoặc thép; ... bằng sắt hoặc thép")
// thì hàng có vật liệu khác hẳn không thể tự chứng minh vào nhóm đó. Chỉ dùng khi khách NÓI RÕ vật liệu và vật liệu
// không thuộc loại dễ nhầm họ (silicone, sợi thủy tinh, composite, hàng mạ / bọc / phủ).
const HO_VAT_LIEU = {
  SAT_THEP: ['sắt', 'thép', 'gang', 'inox'],
  DONG: ['đồng'],
  NHOM: ['nhôm'],
  KEM: ['kẽm'], NIKEN: ['niken'], THIEC: ['thiếc'], TITAN: ['titan'],
  KIM_LOAI: ['kim loại', 'hợp kim'],
  NHUA: ['nhựa', 'plastic', 'plastics', 'pvc', 'abs', 'pet', 'pom', 'pp', 'pe', 'pu', 'tpu', 'eva', 'acrylic', 'nylon'],
  CAO_SU: ['cao su'],
  GO: ['gỗ'],
  GIAY: ['giấy', 'bìa', 'carton'],
  THUY_TINH: ['thủy tinh', 'thuỷ tinh', 'pha lê'],
  GOM_SU: ['gốm', 'sứ'],
  DET: ['vải', 'vật liệu dệt', 'bông', 'cotton', 'polyester', 'len', 'lụa'],
};
const HO_KIM = ['SAT_THEP', 'DONG', 'NHOM', 'KEM', 'NIKEN', 'THIEC', 'TITAN'];
const RE_HO = Object.fromEntries(Object.entries(HO_VAT_LIEU).map(([h, ds]) => [h, new RegExp(`(?<![\\p{L}\\p{N}])(?:${ds.map((x) => x.replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'iu')]));
const RE_VAT_LIEU_DE_NHAM = /silicon|sợi thủy tinh|sợi thuỷ tinh|composite|compozit|mạ|bọc|phủ|tráng|giả|tổng hợp|nhân tạo|tái sinh/iu;

function hoVatLieuTrong(vanBan) {
  const s = chuanSo(vanBan);
  const ra = new Set();
  for (const [h, re] of Object.entries(RE_HO)) if (re.test(s)) ra.add(h);
  if (ra.has('KIM_LOAI')) for (const k of HO_KIM) ra.add(k);
  return ra;
}

const RE_THANH_PHAN_CAN_DOC = /(?<![\p{L}])(?:đi từ|thành phần|hàm lượng|chiết xuất|hỗn hợp|kết hợp)(?![\p{L}])|poly[\p{L}]{3,}|siloxan/iu;

/**
 * Vật liệu khách NÓI RÕ: ô chất liệu của khuôn ERP, hoặc sau "bằng / làm từ / làm bằng / chất liệu / vật liệu".
 * Trả rỗng (không dám kết luận) khi: vật liệu thuộc loại dễ nhầm họ; hoặc mô tả còn nêu thành phần / chất cấu tạo ở chỗ khác
 * ("đi từ polydimethylsiloxane") cần người đọc. Họ vật liệu nhắc ở bất kỳ đâu trong mô tả đều được cộng vào (hàng nhiều vật
 * liệu thì không bác).
 */
function vatLieuNoiRo(tenHang, moTa = '') {
  const o = String(tenHang || '').split(' / ');
  const baO = o.length === 3;
  const doan = [];
  if (baO && !/^none$/iu.test(o[1].trim())) doan.push(o[1]);
  const vb = baO ? `${o[0]} ; ${moTa || ''}` : `${tenHang || ''} ${moTa || ''}`;
  const re = /(?:^|[\s,(;])(?:bằng|làm từ|làm bằng|chất liệu|vật liệu)\s*:?\s+([^,;()/.]{2,45})/giu;
  let m;
  while ((m = re.exec(vb))) doan.push(m[1].split(/\s+(?:dùng|để|cho|có|với|loại)\s+/u)[0]);
  if (!doan.length) return new Set();
  const toanVan = `${tenHang || ''} ${moTa || ''}`;
  if (RE_THANH_PHAN_CAN_DOC.test(baO ? `${o[0]} ${o[1]} ${moTa || ''}` : toanVan)) return new Set();
  const ho = new Set();
  for (const d of doan) {
    if (RE_VAT_LIEU_DE_NHAM.test(d)) return new Set();
    for (const h of hoVatLieuTrong(d)) ho.add(h);
  }
  if (!ho.size) return ho;
  for (const h of hoVatLieuTrong(baO ? `${o[0]} ${o[1]}` : toanVan)) ho.add(h);
  return ho;
}

let _vatLieuNhom = null;
/** Nhóm 4 số -> { ho[] theo từng vế, trich } khi MỌI vế của tên nhóm đều nêu vật liệu sau chữ "bằng". */
function vatLieuTheoTenNhom() {
  if (_vatLieuNhom) return _vatLieuNhom;
  _vatLieuNhom = new Map();
  for (const id of danhSachNutBieu()) {
    if (!/^bieu:\d{4}$/.test(id) || id.startsWith('bieu:98')) continue;
    const vb = chu(id);
    if (typeof vb !== 'string') continue;
    const cacVe = vb.replace(/\([^)]*\)/g, ' ').split(';').map((x) => x.trim()).filter(Boolean);
    const ho = cacVe.map((v) => {
      // Phần sau chữ "trừ" là hàng bị loại ra, không phải vật liệu của nhóm; "vật liệu bất kỳ / khác" là không ràng buộc.
      const chinh = v.split(/(?<![\p{L}])trừ(?![\p{L}])/iu)[0];
      if (/vật liệu\s+(?:bất kỳ|khác|bất kì)|mọi vật liệu/iu.test(chinh)) return null;
      // Vật liệu chỉ lấy ở ngay sau chữ "bằng", tới dấu phẩy kế tiếp. Một chỗ "bằng ..." không quy được về họ vật liệu
      // ("bằng graphit hoặc carbon khác", "hoạt động bằng điện") thì coi như tên nhóm không ràng buộc vật liệu.
      const cacCho = [...chinh.matchAll(/(?<![\p{L}])bằng\s+([^,]+)/giu)].map((m) => m[1]);
      if (!cacCho.length) return null;
      const gop = new Set();
      for (const cho of cacCho) {
        const h = hoVatLieuTrong(cho);
        if (!h.size) return null;
        for (const x of h) gop.add(x);
      }
      return gop;
    });
    if (ho.length && ho.every((h) => h && h.size)) _vatLieuNhom.set(id.slice(5), { ho, trich: vb });
  }
  return _vatLieuNhom;
}

/** Vật liệu của hàng có trái với vật liệu tên nhóm yêu cầu không. Trả { trich } khi trái ở mọi vế, ngược lại null. */
function traiVatLieu(ma4, hoHang) {
  if (!hoHang || !hoHang.size) return null;
  const b = vatLieuTheoTenNhom().get(String(ma4));
  if (!b) return null;
  const moRong = new Set(hoHang);
  if (moRong.has('KIM_LOAI')) for (const k of HO_KIM) moRong.add(k);
  return b.ho.every((f) => ![...moRong].some((h) => f.has(h))) ? { trich: b.trich } : null;
}

/**
 * Thu hẹp rổ nhóm 4 số bằng tự chứng minh.
 * @param {object} p { ungVien4: string[], tenHang, moTa, truyVanB0, timThucThe }
 * @returns {Promise<object>} { apDung, banChat, conLai[], biLoai[], bangChung{}, themTuLuatBoPhan[] }
 */
async function chungMinhRo({ ungVien4 = [], tenHang = '', moTa = '', truyVanB0 = '', timThucThe } = {}) {
  const tra = typeof timThucThe === 'function' ? timThucThe : cuaVaoMoRong;
  const ro = [...new Set((ungVien4 || []).map((m) => String(m).slice(0, 4)))];
  const banChat = tachBanChat(tenHang, moTa);
  const cauHoi = banChat.tenChinh || String(truyVanB0 || '').trim().toLowerCase();
  const bangChung = {};
  const themTuLuatBoPhan = [];
  const khongApDung = (lyDo) => ({ apDung: false, lyDo, banChat, cauHoi, conLai: ro, biLoai: [], bangChung: {}, themTuLuatBoPhan: [] });

  const cuaTen = await timBangChung(cauHoi, tra);
  if (!cuaTen.du) return khongApDung('Tra kho thực thể chưa đủ (chạm trần tra): không dám loại nhóm nào.');
  for (const [m4, b] of cuaTen.theoNhom) bangChung[m4] = { loai: 'TEN_HANG', hang: b.hang, nut: b.nut, sau: b.sau, cau: b.cau, thucThe: b.thucThe };

  if (banChat.laBoPhan && banChat.mayChu) {
    const cuaMayChu = await timBangChung(banChat.mayChu, tra);
    for (const [nhomMayChu] of cuaMayChu.theoNhom) {
      for (const noi of noiNhanBoPhanCuaMayChu(nhomMayChu)) {
        if (chu(`bieu:${noi.ma4}`) == null) continue;
        if (!bangChung[noi.ma4]) {
          bangChung[noi.ma4] = { loai: 'BO_PHAN_THEO_MAY_CHU', hang: 'DAU', nut: noi.nut, sau: soNut(noi.nut).length, cau: noi.nut, nhomMayChu, trich: noi.trich };
        }
        if (!ro.includes(noi.ma4) && !themTuLuatBoPhan.includes(noi.ma4)) themTuLuatBoPhan.push(noi.ma4);
      }
    }
  }

  // CHÍNH SÁCH (đo 13/12/2026 trên 1.255 thông báo phân loại độc lập + 250 ca chuẩn):
  //   - Loại nhóm vì "không có câu luật gọi tên hàng" hay quyết theo "chỉ một nhóm có bằng chứng" là KHÔNG an toàn
  //     (163 ca áp dụng thì 95 ca sai: tên khai thường không phải bản chất hàng). Vì vậy bằng chứng theo tên CHỈ ĐỂ GHI NHẬN.
  //   - Chỉ loại khi vật liệu khách nói rõ trái hẳn vật liệu mà lời văn tên nhóm yêu cầu (0 ca loại nhầm trên cả 1.505 ca).
  const biLoai = [];
  const hoHang = vatLieuNoiRo(tenHang, moTa);
  for (const m of ro) {
    const trai = traiVatLieu(m, hoHang);
    if (trai) biLoai.push({ ma4: m, buoc: 0, lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${m}`, trich: trai.trich });
  }
  const daLoai = new Set(biLoai.map((x) => x.ma4));
  const conLai = ro.filter((m) => !daLoai.has(m));
  for (const m of themTuLuatBoPhan) if (!conLai.includes(m) && !traiVatLieu(m, hoHang)) conLai.push(m);
  if (!conLai.length) return khongApDung('Mọi nhóm trong rổ đều trái vật liệu: không loại nhóm nào, để bộ đi bậc hỏi lại.');
  const coBangChung = conLai.filter((m) => bangChung[m]);
  return {
    apDung: biLoai.length > 0 || themTuLuatBoPhan.some((m) => conLai.includes(m)),
    banChat,
    cauHoi,
    vatLieuHang: [...hoHang],
    conLai,
    biLoai,
    coBangChung,
    bangChung: Object.fromEntries(coBangChung.map((m) => [m, bangChung[m]])),
    themTuLuatBoPhan: themTuLuatBoPhan.filter((m) => conLai.includes(m)),
  };
}

function datLai() { _chiMuc = null; _vatLieuNhom = null; }

module.exports = {
  chungMinhRo, tachBanChat, timBangChung, hangKhop, chiMucBoPhan, noiNhanBoPhanCuaMayChu, rutNhomMayChuNeuRo,
  vatLieuNoiRo, traiVatLieu, datLai,
};
