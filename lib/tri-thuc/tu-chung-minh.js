// lib/tri-thuc/tu-chung-minh.js — "Mỗi ứng viên tự chứng minh" ở bậc 4 số (ADR-0013 hướng A gặp hướng B, ADR-0016 trụ cột 2).
//
// Tất định, 0 lượt LLM, không gọi mạng. Ba luật:
//   1. Trong rổ có nhóm đưa ra được câu luật GỌI ĐÚNG TÊN HÀNG (thực thể Móng v2) thì nhóm không có bằng chứng bị loại.
//   2. Còn nhiều nhóm thì cho tất cả đi thêm một bước: nhóm nào còn bằng chứng dưới bậc 4 thì giữ, nhóm mất bằng chứng bị loại.
//   3. Hàng là BỘ PHẬN của một máy: tên máy chủ không phải bằng chứng cho hàng. Nơi nhận bộ phận lấy từ chính lời văn
//      Biểu thuế (nút "Bộ phận" trong nhóm máy chủ, hoặc nhóm bộ phận nêu rõ "dùng cho máy thuộc nhóm ...").
//
// Mô-đun này KHÔNG chọn mã và không chốt: nó chỉ thu hẹp danh sách nhóm 4 số trước bảng đấu. Kết quả vẫn phải qua
// bộ đi bậc (luật bộ phận S2, soát loại trừ, kiemVet). Mặc định TẮT: chỉ chạy khi bộ đi bậc nhận opts.tuChungMinh === true.
'use strict';

const { chu } = require('./ghim-toa-do');
const { danhSachNutBieu } = require('./bac-bieu');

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
  const laBoPhan = Boolean(mayChu) || coChuBoPhan;

  let tenChinh = null;
  if (!CJK_RE.test(phanTen)) {
    let s = phanTen.split(/[,(:;]/)[0];
    s = s.split(/\s+(?:của|dùng|cho|bằng|để|làm từ|chứa|có|không|đã|dạng|loại|hiệu|model)\s+/iu)[0];
    s = s.replace(/^(?:bộ phận|linh kiện|phụ tùng)\s*:?\s*/iu, '').trim().toLowerCase();
    if (s.length >= 2) tenChinh = s;
  }
  return { tenChinh, laBoPhan, mayChu };
}

/** Bằng chứng tên -> luật: nhóm 4 số -> nút sâu nhất mà một thực thể khớp TÊN (không tính khớp nghĩa, không tính tên va chạm) trỏ tới. */
async function timBangChung(cauHoi, timTriThuc) {
  const ra = new Map();
  if (!cauHoi || typeof timTriThuc !== 'function') return ra;
  let kq;
  try { kq = await timTriThuc(cauHoi); } catch { return ra; }
  for (const e of (kq && kq.thucThe) || []) {
    if (!e || e.timBang === 'nghia' || e.vaCham) continue;
    for (const t of e.thuoc || []) {
      const ma = soNut(t && t.nut);
      if (!/^\d{4,}$/.test(ma)) continue;
      const m4 = ma.slice(0, 4);
      const cu = ra.get(m4);
      if (!cu || ma.length > cu.ma.length) ra.set(m4, { ma, nut: t.nut, cau: t.cau || t.nut, thucThe: String(e.ten || '').slice(0, 160) });
    }
  }
  return ra;
}

/**
 * Thu hẹp rổ nhóm 4 số bằng tự chứng minh.
 * @param {object} p { ungVien4: string[], tenHang, moTa, truyVanB0, timTriThuc }
 * @returns {Promise<object>} { apDung, banChat, conLai[], biLoai[], bangChung{}, themTuLuatBoPhan[] }
 */
async function chungMinhRo({ ungVien4 = [], tenHang = '', moTa = '', truyVanB0 = '', timTriThuc } = {}) {
  const ro = [...new Set((ungVien4 || []).map((m) => String(m).slice(0, 4)))];
  const banChat = tachBanChat(tenHang, moTa);
  const cauHoi = banChat.tenChinh || String(truyVanB0 || '').trim().toLowerCase();
  const bangChung = {};
  const themTuLuatBoPhan = [];

  const cuaTen = await timBangChung(cauHoi, timTriThuc);
  for (const [m4, b] of cuaTen) bangChung[m4] = { loai: 'TEN_HANG', nut: b.nut, sau: b.ma.length, cau: b.cau, thucThe: b.thucThe };

  if (banChat.laBoPhan && banChat.mayChu) {
    const cuaMayChu = await timBangChung(banChat.mayChu, timTriThuc);
    for (const [nhomMayChu] of cuaMayChu) {
      for (const noi of noiNhanBoPhanCuaMayChu(nhomMayChu)) {
        if (chu(`bieu:${noi.ma4}`) == null) continue;
        if (!bangChung[noi.ma4]) {
          bangChung[noi.ma4] = { loai: 'BO_PHAN_THEO_MAY_CHU', nut: noi.nut, sau: soNut(noi.nut).length, cau: noi.nut, nhomMayChu, trich: noi.trich };
        }
        if (!ro.includes(noi.ma4) && !themTuLuatBoPhan.includes(noi.ma4)) themTuLuatBoPhan.push(noi.ma4);
      }
    }
  }

  const tatCa = [...ro, ...themTuLuatBoPhan];
  const coBC = tatCa.filter((m) => bangChung[m]);
  if (!coBC.length) {
    return { apDung: false, lyDo: 'Không nhóm nào trong rổ có câu luật gọi đúng tên hàng.', banChat, cauHoi, conLai: ro, biLoai: [], bangChung: {}, themTuLuatBoPhan: [] };
  }
  const biLoai = ro.filter((m) => !bangChung[m]).map((m) => ({ ma4: m, buoc: 1, lyDo: 'Không có câu luật nào của nhóm gọi đúng tên hàng.' }));
  let conLai = coBC;
  if (conLai.length > 1) {
    const sau = conLai.filter((m) => bangChung[m].sau > 4);
    if (sau.length >= 1 && sau.length < conLai.length) {
      for (const m of conLai) if (!sau.includes(m)) biLoai.push({ ma4: m, buoc: 2, lyDo: 'Đi thêm một bước dưới bậc 4 thì nhóm không còn câu luật gọi tên hàng.' });
      conLai = sau;
    }
  }
  const bcConLai = Object.fromEntries(conLai.map((m) => [m, bangChung[m]]));
  return { apDung: true, banChat, cauHoi, conLai, biLoai, bangChung: bcConLai, themTuLuatBoPhan: themTuLuatBoPhan.filter((m) => conLai.includes(m)) };
}

function datLai() { _chiMuc = null; }

module.exports = { chungMinhRo, tachBanChat, timBangChung, chiMucBoPhan, noiNhanBoPhanCuaMayChu, rutNhomMayChuNeuRo, datLai };
