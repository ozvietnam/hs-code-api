/**
 * Hoá chất của NĐ 24/2026/NĐ-CP đọc được từ chính TÊN DÒNG BIỂU: "Metanol (rượu metylic)", "Oxiran (etylen oxit)", "Clorua của coban".
 * Một quy tắc cho cả Phụ lục II và III của bảng data/hoa-chat-nd24-2026.json, không liệt kê mã HS. Khớp cả vế, không khớp một phần chữ: "Clo" không ăn "clorua",
 * vế "loại khác", "dẫn xuất của…" không phải tên chất. Dòng gồm nhiều chất ("Axit nitric; axit sulphonitric") tách từng vế, `du` chỉ đúng khi mọi vế đều thuộc Phụ lục III.
 * Họ chất nghị định in không có số CAS ("Chì và các hợp chất của chì") nhận theo `mauTen` của dòng bảng; chất Biểu gọi tên khác hẳn thì theo `tenKhac`; mã mà tên dòng không gọi ra
 * chất nào ("các chất của các phân nhóm từ 2903.71") thì khai ở `dongBieu` của chính dòng bảng.
 */
const { danhMucNd24, hoKhongCasNd24, chuanHoaMucDich, thamQuyenPl3 } = require('./hoa-chat-nd24');
const { trichDanHoaChat } = require('./legal-basis');

const ND24 = '24/2026/NĐ-CP';

// "chì" bỏ dấu ra "chi" (chỉ, chi tiết) nên đổi trước.
const boDau = (s) => String(s || '').normalize('NFC').replace(/(?<!\p{L})chì(?!\p{L})/giu, 'plumbum').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Biểu và nghị định viết một chất nhiều cách: etyl / ethyl, clorua / chloride, sulphat / sulfate / sunfat, xyclo / cyclo, xeton / keton.
const CACH_VIET = [
  [/['’′‘"“”.]/g, ''], [/\bn,\s+n\b/g, 'n,n'], [/(\d),\s*(?=\d)/g, '$1,'], [/fluor/g, 'flor'], [/photph|phosph/g, 'fosf'], [/ph/g, 'f'], [/th/g, 't'], [/y/g, 'i'],
  [/\bacid\b/g, 'axit'], [/sunf|sulph/g, 'sulf'], [/ch(?=[lr])/g, 'c'], [/c(?=[ei])/g, 'x'], [/\bcarb(?=on|ua)/g, 'cacb'], [/keton/g, 'xeton'],
  [/clor(?:o|(?=[bfmtnv]))/g, 'clo'], [/floro/g, 'flo'], [/brom(?!o|ua|it)/g, 'bromo'], [/([a-z])\1/g, '$1'], [/([b-df-hj-np-tv-z])es?\b/g, '$1'], [/([lnr])s\b/g, '$1'],
  [/(clor|flor|brom|iod|sulf|xian|fosf)o?id\b/g, '$1ua'], [/id\b/g, 'it'], [/eter\b/g, 'et'], [/for?ma[nl]dehit/g, 'fomaldehit'], [/andehit/g, 'aldehit'],
  [/ortofta/g, 'fta'], [/hipoclorua/g, 'hipoclorit'], [/hidrit\b/g, 'hidrua'], [/\basen/g, 'arsen'], [/\bfosforus\b/g, 'fosfo'], [/\bhidrogen\b/g, 'hidro'], [/\bsulfur\b/g, 'luu huin'], [/huinh/g, 'huin'],
  [/\bruou ([a-z]+)ic\b/g, 'alcohol $1'], [/\bruou\b/g, 'alcohol'], [/\b([a-z]+an)-1-ol\b/g, 'n-$1ol'], [/\b1-([a-z]+anol)\b/g, 'n-$1'], [/\bzircon\b/g, 'zirconi'], [/\bmono(?!xit)(?=[a-z]{4})/g, ''], [/\b(?:di)?fosfo pentaoxit/g, 'fosfo pentoxit'],
];
const vietDeu = (s) => CACH_VIET.reduce((x, [tu, sang]) => x.replace(tu, sang), boDau(s));
const cacChu = (s) => (vietDeu(s).match(/[a-z0-9,]+/g) || []).map((x) => x.replace(/^,|,$/g, '')).filter(Boolean);
/** Hai khoá so: chữ viết liền ("Etyl benzen" = "Etylbenzen") và chữ xếp lại ("Anhydrit maleic" = "Maleic anhydrit"). */
const khoaTen = (s) => { const t = cacChu(s); return [t.join('').replace(/([a-z])\1/g, '$1'), [...t].sort().join(' ')].filter((k) => k.replace(/[^a-z]/g, '').length > 2); };
// Bỏ chữ chỉ vị trí ở đầu tên: "o-Xylen" thành "Xylen", "4,6-Dinitro-o-cresol" thành "Dinitro-o-cresol".
const boViTri = (s) => s.replace(/^(?:[\d,]+|sec|tert|[omnp])\s*-\s*(?=\p{L}{3})/iu, '');

const NGOAC_CUOI = /\s\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/u;
/** Tên ngoài ngoặc trước, tên gọi khác trong ngoặc sau. */
function tenGoi(s) {
  const kq = [s.trim()];
  for (let m = kq[0].match(NGOAC_CUOI); m; m = kq[0].match(NGOAC_CUOI)) kq.splice(0, 1, kq[0].slice(0, m.index).trim(), ...(/-$/.test(m[1]) ? [] : m[1].split(/[;,]\s+/)));
  return kq.filter((x) => /\p{L}{3}/u.test(x) && !/^(?:khan|dạng|hỗn hợp|trắng|vàng|đỏ|bao gồm|kể cả)(?=$|\s)/iu.test(x));
}

// Muối, oxit, hydroxit vô cơ (Chương 28): kim loại × gốc. Biểu viết "Clorua của coban", "Hydroxit và oxit liti", nghị định viết "Coban diclorua", "Liti hydroxit".
const KIM_LOAI = new Set('natri kali amoni canxi magie bari stronti liti niken coban vanadi dong sat kem nhom crom plumbum cadimi boron titan mangan bac thiec cesium tali zirconi beri'.split(' '));
const TEN_ANH = { sodium: 'natri', potasium: 'kali', amonium: 'amoni', calcium: 'canxi', magnesium: 'magie', barium: 'bari', strontium: 'stronti', litium: 'liti', cobalt: 'coban', copper: 'dong', iron: 'sat', zinc: 'kem', aluminium: 'nhom', silver: 'bac', bo: 'boron' };
const laGoc = (w) => /^[a-z]{2,}(?:it|at|ua)$/.test(w) && w !== 'axit' && !KIM_LOAI.has(w);
const boSoLuong = (w) => w.replace(/^(?:mono|di|tri|tetra|pent)a?(?=oxit|xit|clorua|boron)/, '').replace(/^xit$/, 'oxit');
/** Các cặp [kim loại, gốc] mà tên gọi; gốc đứng một mình ("Nitrit") thì kim loại là null; null khi tên có chữ khác. */
function capMuoi(ten) {
  const ve = tachVe(ten.replace(/\((?:I|II|III|IV|V|VI)\)/g, '')).filter((v) => !BO_QUA.test(v)).map((v) => cacChu(tenGoi(v).pop() || '').map((w) => TEN_ANH[w] || boSoLuong(w)).filter((w) => !/^(?:cua|khac|loai|tuong|fam)$/.test(w)));
  const k = ve.map((v) => v.filter((w) => KIM_LOAI.has(w))); const g = ve.map((v) => v.filter(laGoc));
  if (!ve.length || ve.some((v, i) => k[i].length + g[i].length !== v.length || k[i].length > 1 || g[i].length > 1) || !g.flat().length) return null;
  if (!k.flat().length) return g.flat().map((x) => [null, x]);
  if (ve.every((v, i) => k[i].length && g[i].length)) return ve.map((v, i) => [k[i][0], g[i][0]]);
  return [...new Set(k.flat())].flatMap((a) => [...new Set(g.flat())].map((b) => [a, b]));
}

const tachVe = (s) => {
  const giu = [];
  const x = s.replace(/\s\([^()]*(?:\([^()]*\)[^()]*)*\)/gu, (m) => ` \u0001${giu.push(m.trim()) - 1}\u0002`);
  return x.split(/;\s*|,\s+|\s+(?:và|hoặc)\s+/u).map((v) => v.replace(/\u0001(\d+)\u0002/g, (_, i) => giu[i]).trim()).filter(Boolean);
};
const LOAI_KHAC = /^(?:loại )?khác(?=$|,)/iu;
const TEN_CHUNG = /^(?:(?:loại )?khác(?=$|,)|loại (?:dùng|sử dụng|thương phẩm)|được |dạng |có |chứa (?:từ|hàm)|đã |chưa |không )/iu;
const BO_QUA = /^(?:được|đã|chưa|có|không|ở|dạng|loại|kể cả|tính|thương phẩm|khác|bột$)(?=$|\s)/iu; // vế nói dạng, cỡ, công dụng của chính chất đứng trước
const PHAI_SINH = /^(?:(?:các )?(?:muối|este|đồng phân|dẫn xuất)(?=$|\s).*)$/iu;
// Mục A nhóm 1 (tiền chất IVB) gồm cả "muối, ester, đồng phân, muối của đồng phân"; ngoài ra chỉ dòng tự ghi "và (các) muối".
const gomMuoi = (r) => Boolean(r.mauTen) || (r.muc === 'A' && r.nhom === '1') || /và (?:các )?muối/.test(r.tenVi);
const lamSach = (s) => String(s || '').replace(/^[-\s–]+/, '').replace(/\s*\((?:SEN|ISO|INN)[^()]*\)(,?)/giu, '$1 ').replace(/ (?=[),;])/g, '').replace(/[.:]\s*$/, '').trim();

const tenGhi = (r) => [r.tenVi, r.tenEnIupac, ...(r.tenKhac || [])].filter(Boolean);
/** Mọi cách gọi của một dòng bảng: tên, tên trong ngoặc, tên khác. */
const cachGoi = (r) => tenGhi(r).flatMap((x) => x.replace(/ (?:và (?:các )?(?:dạng|muối|đồng phân)|and its salts)(?= ).*$/u, '').replace(/ và đồng phân$/u, '').split(/[;:]\s+/)).flatMap(tenGoi);

let _bang = null;
function bang() {
  const ds = danhMucNd24(); if (_bang?.ds === ds) return _bang;
  const theoTen = new Map(); const theoTenRong = new Map(); const muoi = []; const este = []; const ho = []; const dongBieu = new Map();
  const ghi = (m, k, r) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(r); };
  for (const r of ds.filter((x) => x.phuLuc === 'II' || x.phuLuc === 'III')) {
    const goc = tenGhi(r);
    if (r.mauTen) ho.push([new RegExp(r.mauTen), r]);
    for (const [hs, muc] of Object.entries(r.dongBieu || {})) { if (!dongBieu.has(hs)) dongBieu.set(hs, []); dongBieu.get(hs).push([r, muc]); }
    for (const t of cachGoi(r)) {
      for (const k of khoaTen(t)) ghi(theoTen, k, r);
      if (boViTri(t) !== t) for (const k of khoaTen(boViTri(t))) ghi(theoTenRong, k, r);
    }
    const chuVi = cacChu(r.tenVi); if (chuVi.length < 4 && !/\d/.test(r.tenVi) && /il$/.test(chuVi[chuVi.length - 2]) && /at$/.test(chuVi[chuVi.length - 1])) este.push([chuVi[chuVi.length - 1], r]);
    for (const t of goc) { const c = capMuoi(t.replace(/\s\((?![IV]+\)).*$/u, '')); if (c?.length === 1 && c[0][0]) muoi.push([...c[0], r, cacChu(t).some((w) => boSoLuong(w) !== w)]); }
  }
  _bang = { ds, theoTen, theoTenRong, muoi, este, ho, dongBieu };
  return _bang;
}

/** Chỉ các chương mà hàng là chính hoá chất đó; ở chương khác tên chất chỉ là vật liệu ("cầu chì"). 38.08 là thuốc bảo vệ thực vật, được miễn (Điều 21 khoản 6 26/2026/NĐ-CP). */
const LA_HOA_CHAT = /^(?:25|27|28|29|38(?!08)|98)/;
const CHE_PHAM = /^3[28]/; // chế phẩm: chất thuộc diện hay không còn tuỳ hàm lượng
const LA_KIM_LOAI = /^(?:7[2-9]|8[01])/;

/**
 * @param {string} hs
 * @param {string[]} cay tên dòng Biểu, rồi tên các nhóm cha từ gần đến xa
 * @returns {{chat: object[], kin: boolean, du: boolean, chua: boolean, luuY?: string}} chat: dòng của bảng mà tên khớp; kin: mọi thứ dưới dòng này đều có trong Phụ lục II hoặc III; du: mọi thứ dưới dòng này đều thuộc Phụ lục III; chua: còn tuỳ hàm lượng ("Chứa …", chế phẩm Chương 38)
 */
function chatTheoTenDong(hs, cay) {
  const khai = bang().dongBieu.get(hs) || []; const ten = theoTenDong(hs, cay);
  if (!khai.length) return ten;
  const chat = [...new Set([...ten.chat, ...khai.map(([r]) => r)])]; const du = khai.some(([, muc]) => muc === 'DU');
  return { chat, kin: du, du, chua: !du && CHE_PHAM.test(hs), luuY: khai.map(([, muc]) => muc.split(': ')[1]).filter(Boolean).join('; ') };
}
function theoTenDong(hs, cay) {
  const kimLoai = LA_KIM_LOAI.test(hs); if (!kimLoai && !LA_HOA_CHAT.test(hs)) return RONG;
  const kq = theoTen(hs, cay, kimLoai);
  // Dòng con nằm trọn trong nhóm cha: nhóm cha đều thuộc Phụ lục III ("Các hợp chất … của thủy ngân") thì dòng con cũng vậy, kể cả "Loại khác".
  if (!kq.du && !kimLoai) for (let i = 1; i < cay.length; i += 1) { const cha = theoTen(hs, cay.slice(i), false); if (cha.du) return cha; }
  return kq;
}
const RONG = Object.freeze({ chat: [], kin: false, du: false, chua: false });

function theoTen(hs, cay, kimLoai) {
  const b = bang(); const ten0 = lamSach(cay[0]); const laKhac = LOAI_KHAC.test(ten0);
  const ds = cay.map(lamSach).filter((x) => x && !TEN_CHUNG.test(x));
  if (!ds.length) return RONG;
  let ten = ds[0].replace(/,?\s*(?:trừ|không kể)\s[^;]*/iu, '').replace(/(\p{L}+ )mono-, di- hoặc tri(\p{L}+)/u, '$1$2, $1di$2, $1tri$2');
  if (kimLoai && !/chưa gia công|tinh luyện|bột/iu.test(`${ten0}; ${ten}`)) return RONG;
  if (/^của /iu.test(ten)) ten = `${(ds.find((x) => !/^của /iu.test(x)) || '').replace(/,\s.*$/u, '').replace(/\s*(?:loại )?khác$/iu, '')} ${ten}`;
  if (/^(?:từ )?poly\s?\(/iu.test(ten)) return RONG;
  const chua = CHE_PHAM.test(hs) || /^chứa /iu.test(ten);
  ten = ten.replace(/^(?:chứa|từ) /iu, '').replace(/ vô cơ hoặc hữu cơ(?= )/iu, '');
  const hoCua = (v) => { const c = cacChu(v).join(' '); return /^98/.test(hs) ? [] : b.ho.filter(([re]) => re.test(c)).map(([, r]) => r); }; // Chương 98 có "cầu chì"
  const cap = /^28/.test(hs) && !tachVe(ten).some((v) => hoCua(v).length) ? capMuoi(ten) : null;
  let du = !chua && !kimLoai; let chac = true; // chac: tên khớp đúng, không phải tên cả nhóm; dòng "Loại khác" chỉ nhận khi chắc
  const ve = (cap || []).map(([k, g]) => {
    const m = b.muoi.filter(([kk, gg]) => gg === g && (!k || kk === k));
    if (!k || (m.some(([, , , ghiSo]) => ghiSo) && !cacChu(ten).some((w) => boSoLuong(w) !== w))) { du = false; chac = false; } // "Nitrit" là cả nhóm muối; "Oxit bo" rộng hơn "Diboron trioxit"
    return m.map(([, , r]) => r);
  });
  for (const v of cap ? [] : tachVe(ten)) {
    if (BO_QUA.test(v)) continue;
    const muoiCua = v.match(/^(?:các )?(?:muối|este)(?: khác)? của (?!nó|chúng)(.+)$/iu);
    if (PHAI_SINH.test(v) && !muoiCua) { chac = false; if (!ve.flat().length || !ve.flat().every(gomMuoi) || /dẫn xuất/iu.test(v)) du = false; continue; }
    const gocEste = (vietDeu(v).match(/^(?:cac )?este? cua axit ([a-z]+)ic$/) || [])[1]; // "Este của axit acrylic": etyl acrylat, butyl acrylat…
    const goi = tenGoi((muoiCua ? muoiCua[1] : v).replace(/^hỗn hợp (?:các )?đồng phân của /iu, '').replace(/\s(?:các loại|chứa|dạng|ở dạng|thương phẩm|khác|chưa gia công|tinh luyện)(?=\s|$).*$/iu, ''));
    const tim = (m, f) => [...new Set(goi.map(f).flatMap(khoaTen).flatMap((k) => [...(m.get(k) || [])]))];
    const ho = [v, ...goi].map(hoCua).find((x) => x.length) || [];
    let r = tim(b.theoTen, (x) => x); if (ho.length && !r.some((x) => x.phuLuc === 'III')) r = ho;
    if (!r.length) r = tim(b.theoTen, boViTri).filter((x) => !/^[\d,]+\s?-/.test(x.tenVi)); // "4,6-Dinitro-o-cresol" thuộc "Dinitro-o-cresol"
    if (!r.length) { r = tim(b.theoTenRong, (x) => x); chac = false; if (r.length) du = false; } // "Xylen" rộng hơn "o-Xylen"
    if (/[a-z]{3}(?:[^s]es|[ln]s)$/.test(goi[0] || '') && !ho.length) { du = false; chac = false; } // số nhiều tiếng Anh là tên cả nhóm
    if (muoiCua) r = r.filter(gomMuoi);
    if (!r.length && gocEste) { r = b.este.filter(([g]) => g === `${gocEste}at`).map(([, x]) => x); du = false; chac = false; }
    ve.push(r);
  }
  const theo = ve.map((r) => r.filter((x) => x.phuLuc === 'III' || !r.some((y) => y.phuLuc === 'III' && y.cas === x.cas))); // chất ở cả hai phụ lục thì theo Phụ lục III
  const chat = [...new Set(theo.flat())].filter((r) => !/\(khan\)/.test(r.tenVi) || /khan/iu.test(ten0));
  if (!chat.length || (laKhac && (!chac || theo.some((r) => !r.length)))) return RONG;
  const kin = du && theo.every((r) => r.length); // mọi thứ dưới dòng đều có trong bảng
  return { chat, kin, du: kin && theo.flat().every((r) => r.phuLuc === 'III'), chua };
}

/** Tên chất kèm số CAS; tên có nhiều số CAS (hỗn hợp đồng phân, muối) thì chỉ ghi tên. */
function tenChat(chat) {
  const ten = (r) => `${r.tenIn || r.tenVi}${r.tenKhac ? `, tức ${r.tenKhac[0]}` : ''}`;
  return [...new Set(chat.map(ten))].map((t) => { const cas = chat.filter((r) => ten(r) === t).map((r) => r.cas); return cas.length === 1 && cas[0] ? `${t} (CAS ${cas[0]})` : t; }).join('; ');
}
/** "Phụ lục III, nhóm 1, STT 108, 24/2026/NĐ-CP": STT đánh lại từ 1 ở mỗi nhóm nên phải kèm nhóm. */
function choDan(chat) {
  const nhom = [...new Set(chat.map((r) => r.nhom))].map((n) => [n, [...new Set(chat.filter((r) => r.nhom === n).map((r) => r.stt))]]);
  return `Phụ lục ${chat[0].phuLuc}, ${nhom.map(([n, stt]) => `${n ? `nhóm ${n}, ` : ''}STT ${stt.join(', ')}`).join('; ')}, ${ND24}`;
}

/** Chữ đã chuẩn hoá có gọi tên họ chất r; chữ trùng âm ("than chì") bỏ trước. */
const laHo = (r, chu) => new RegExp(r.mauKhach).test(r.mauTru ? chu.replace(new RegExp(r.mauTru, 'g'), ' ') : chu);

/** Khách ghi chính chất đó ("Phenol 99 phần trăm"), không phải muối hay dẫn xuất của nó ("natri phenolat", "hydrazin sulphat"). */
function khachGoiTen(tenHang, r) {
  const hang = ` ${cacChu(tenHang).filter((w) => !/^[\d,]+$/.test(w)).join(' ')} `;
  if (r.mauKhach) return laHo(r, hang);
  if (r.mauTen) return new RegExp(r.mauTen.replace(/\^/g, ' ').replace(/\$/g, ' ')).test(hang);
  const ten = cachGoi(r).map((t) => cacChu(t).join(' ')).filter((t) => t.length > 2).flatMap((t) => [t, t.replace(/ /g, '')]).find((t) => hang.includes(` ${t} `));
  return Boolean(ten) && !/ (?:muoi|salt|dan xuat|[a-z]{3,}(?:at|it|ua)) /.test(hang.replace(` ${ten} `, '  ').replace(/ (?:hidrat|axit)(?= )/g, ''));
}

/**
 * Nghĩa vụ của chất áp cho mã, cùng dạng với matchPolicyByName để đi chung một đường in, bật cờ.
 * Phụ lục III: nhập để bán hay để dùng đều phải có giấy phép (Điều 14 khoản 2) → chặn khi mọi thứ dưới dòng đều thuộc diện, hoặc khách ghi đúng chất thuộc diện; còn lại chuyên viên kiểm.
 * Phụ lục II: chỉ nhập để kinh doanh mới phải có giấy chứng nhận (Điều 10 khoản 2, 3, 4) → chuyên viên kiểm; khai nhập để kinh doanh thì chặn.
 */
function matchHoaChatTheoTenDong({ hs, cay, tenHang = null, importPurpose = null, daCoGiayPhep = false } = {}) {
  const { chat, kin, du, chua, luuY } = chatTheoTenDong(hs, cay); const laKimLoai = LA_KIM_LOAI.test(hs);
  const kimLoai = laKimLoai ? '. Biểu xếp đây là kim loại chưa gia công hoặc bột, cần xác nhận hàng thuộc diện quản lý hoá chất' : '';
  const rieng = chua || laKimLoai ? '' : `; ${luuY || 'chất khác trong dòng thì xét riêng'}`;
  const chung = { source: 'name', soHieu: ND24, coQuan: 'BCT', matchedIn: 'tariffNameVi' };
  const kq = [];
  const pl3 = daCoGiayPhep ? [] : chat.filter((r) => r.phuLuc === 'III');
  const khachGhi = du || chua || laKimLoai || !tenHang ? [] : pl3.filter((r) => khachGoiTen(tenHang, r));
  if (pl3.length) {
    const ds = khachGhi.length ? khachGhi : pl3; const chan = du || khachGhi.length > 0;
    const nhom = [...new Set(ds.map((r) => r.nhom))].sort(); const muc = nhom.includes('1') ? 1 : 5;
    const [can, mien, luat] = ['14.2', '21.2-6', 'luat-12.3-4'].map(trichDanHoaChat);
    // Nghĩa vụ đứng trước tên chất: có dòng gồm chục chất, chỗ in ngắn chỉ lấy đoạn đầu.
    const la = `${tenChat(ds)}: hoá chất cần kiểm soát đặc biệt (${choDan(ds)})`; const phai = 'phải có Giấy phép nhập khẩu, là điều kiện để thông quan, nhập để bán hay tự dùng đều vậy';
    const cap = `Giấy cấp cho từng hoá đơn, hạn 06 tháng, nơi cấp: ${thamQuyenPl3(nhom)}. Miễn khi chất này ${chua ? '' : `dưới ${muc} phần trăm khối lượng của hỗn hợp, hoặc `}nằm trong thành phẩm như dược phẩm, mỹ phẩm, sơn, mực in, keo dán và chất tẩy rửa gia dụng, thuốc bảo vệ thực vật, pin, ắc quy`;
    kq.push({ ...chung, ruleId: 'nd24-phu-luc-3', loaiTacDong: 'GIAY_PHEP', level: chan ? 'BLOCKING' : 'REVIEW', canCu: `${can.tham_chieu}, ${mien.tham_chieu}; ${luat.tham_chieu}`, nguon: choDan(ds), ten: can.trich,
      cauVi: `${chan ? 'P' : `${chua ? `Hàng có từ ${muc} phần trăm khối lượng trở lên` : 'Hàng là'} chất nêu sau đây thì p`}${phai.slice(1)} — ${la}${chan ? '' : rieng}. ${cap}${chan ? '' : kimLoai}` });
  }
  const pl2 = chat.filter((r) => r.phuLuc === 'II' && (!khachGhi.length || khachGoiTen(tenHang, r)));
  if (pl2.length) {
    const can = trichDanHoaChat('10.2-4');
    // Giấy chứng nhận đủ điều kiện kinh doanh không phải giấy phép nhập khẩu nên không bật cờ giấy phép (loaiTacDong KHAC).
    kq.push({ ...chung, ruleId: 'nd24-phu-luc-2', loaiTacDong: 'KHAC', rule: 'CHEMICAL_CONDITIONAL', level: chuanHoaMucDich(importPurpose) === 'KINH_DOANH' && !laKimLoai && (kin || (tenHang && !chua && pl2.some((r) => khachGoiTen(tenHang, r)))) ? 'BLOCKING' : 'REVIEW', canCu: can.tham_chieu, nguon: choDan(pl2), ten: can.trich,
      cauVi: `Nhập để kinh doanh thì phải nộp Giấy chứng nhận đủ điều kiện kinh doanh kèm hồ sơ hải quan; nhập để tự dùng thì không cần giấy chứng nhận, chỉ phải công bố mục đích sử dụng — ${tenChat(pl2)}: hoá chất kinh doanh có điều kiện${chua ? ' khi trên 5 phần trăm khối lượng' : ''} (${choDan(pl2)})${kin ? '' : rieng}${kimLoai}` });
  }
  return kq;
}

/** Hoá chất, bột màu và chế phẩm có thể là hợp chất của các họ ấy; sơn, mực in, thuốc bảo vệ thực vật thành phẩm được miễn (Điều 21 khoản 6 26/2026/NĐ-CP). */
const XET_HO = /^(?:2[89]|320[67]|321[12]|38(?!08))/;
const KHONG_CHAC = /\b(?:khong|khu|loai bo|hap phu|hap thu|xac dinh|phan tich|thuoc thu|thay the|free|without|kit|test)\b/; // "không chứa chì", "thuốc thử asen", "lead-free"
const SO_CAS = /\d{2,7}-\d{2}-\d|\b(?:so )?cas\b(?: (?:no|so)\b)?\.?/g;
const CHI_TIEU = /\b(?:ham luong|tap chat|kim loai nang|heavy metals?|impurit[a-z]*|duoi|toi da|khong qua|max)\b.*|[<≤].*/;
/** Đoạn nêu tên của câu khách ghi, đã bỏ dấu: phần sau dấu phẩy, ngoặc, con số hàm lượng và chỉ tiêu tạp chất không phải tên hàng ("Axit citric, asen dưới 1 ppm"). */
const doanTen = (s) => boDau(s).replace(SO_CAS, ' ').replace(/\((i{1,3}|iv|vi?)\)/g, ' $1 ').split(/[;()]|,(?!\d)|(?<!\d),|\d+(?:[.,]\d+)?\s*(?:\u0025|phan tram|ppm)/).map((v) => v.replace(CHI_TIEU, '')).find((v) => /[a-z]{2}/.test(v)) || '';

/** Tên đã nói rõ là chất ngoài các họ: muối, oxit đủ kim loại và gốc ("Natri clorua"), hoặc đúng tên chất của dòng Biểu ("Axit citric"). */
function tenNgoaiHo(ten, dong) {
  const chuan = (s) => cacChu(s).map((w) => TEN_ANH[w] || boSoLuong(w)).filter((w) => w.length > 1); const t = chuan(ten);
  if (new RegExp(hoKhongCasNd24().gocTen).test(t.join(' '))) return false;
  if (t.some((w, i) => i && ((KIM_LOAI.has(t[i - 1]) && laGoc(w)) || (laGoc(t[i - 1]) && KIM_LOAI.has(w))))) return true;
  return tachVe(lamSach(dong)).filter((v) => !BO_QUA.test(v) && !TEN_CHUNG.test(v) && !PHAI_SINH.test(v)).flatMap(tenGoi).map(chuan)
    .some((c) => c.join('').length > 4 && !c.every((w) => laGoc(w)) && !/\bhop chat\b/.test(c.join(' ')) && c.every((w) => t.includes(w)));
}

let _ngoaiTruCache = null;
function bangNgoaiTruTuKho() {
  const ds = danhMucNd24();
  if (_ngoaiTruCache?.ds === ds) return _ngoaiTruCache;
  const theoCas = new Map();
  const sttTheoCas = new Map();
  for (const r of ds) {
    if (r.phuLuc !== 'III' || !Array.isArray(r.ngoaiTruCas) || !r.ngoaiTruCas.length) continue;
    const soBang = r.muc === 'B' ? '2' : null;
    const sttKey = r.nhom && r.stt ? `${r.nhom}.${r.stt}` : null;
    for (const c of r.ngoaiTruCas) {
      if (soBang) {
        if (!theoCas.has(c)) theoCas.set(c, new Set());
        theoCas.get(c).add(soBang);
      }
      if (sttKey) {
        if (!sttTheoCas.has(c)) sttTheoCas.set(c, new Set());
        sttTheoCas.get(c).add(sttKey);
      }
    }
  }
  _ngoaiTruCache = { ds, theoCas, sttTheoCas };
  return _ngoaiTruCache;
}

/**
 * Khi khách ghi số CAS đã đối chiếu (không vướng Phụ lục III hay thành phần lạ cần hỏi thêm), trả các Bảng 33/2024
 * áp dụng cho mã HS này và số CAS mà toàn bộ thành phần không phải nước đều nằm trong danh mục ngoại trừ (`108-01-0`, `100-37-8`, `944-22-9`).
 */
function bangNgoaiTruTheoCas(hoaChatEval, { listings = [], rawCs = '', dongChat = null } = {}) {
  const ma = String(hoaChatEval?.trackB_danhMucNd24?.maKetLuan || '');
  if (!hoaChatEval?.coCasDauVao) return null;
  if (ma === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB' || hoaChatEval?.trackB_danhMucNd24?.phuLucApDung === 'III') return null;
  if (/^CAN_XAC_MINH_HAM_LUONG_PL3/.test(ma) || ma === 'CAN_DOI_CHIEU_HO_CHAT_PL3') return null;
  const casDaTra = Array.isArray(hoaChatEval.casDaTra) ? hoaChatEval.casDaTra : [];
  if (casDaTra.some((x) => Array.isArray(x.phuLuc) && x.phuLuc.includes('III'))) return null;
  const nonWater = casDaTra.filter((x) => x.cas && x.cas !== '7732-18-5');
  if (!nonWater.length) return null;

  const { theoCas: khoBang, sttTheoCas } = bangNgoaiTruTuKho();
  const theoCas = new Map([...khoBang.entries()].map(([k, v]) => [k, new Set(v)]));
  const bangTrenMa = new Set();
  if (/(?:33\/2024|26\/2026)/.test(String(rawCs || ''))) {
    for (const m of String(rawCs || '').matchAll(/Hóa\s*chất\s*Bảng\s*([123])\b/giu)) bangTrenMa.add(m[1]);
  }
  for (const l of Array.isArray(listings) ? listings : []) {
    if (!l || l.active === false || !/33\/2024/.test(String(l.soHieu || ''))) continue;
    const mBang = String(l.nhom || '').match(/Hóa\s*chất\s*Bảng\s*([123])/iu);
    if (mBang) bangTrenMa.add(mBang[1]);
    const mExcl = String(l.dieuKien || '').match(/ngoại\s+trừ\s*:?\s*(.+)$/iu);
    if (!mBang || !mExcl) continue;
    for (const mCas of mExcl[1].matchAll(/\b(\d{2,7}-\d{2}-\d)\b/g)) {
      if (!theoCas.has(mCas[1])) theoCas.set(mCas[1], new Set());
      theoCas.get(mCas[1]).add(mBang[1]);
    }
  }

  const giaoBang = nonWater.reduce((acc, x) => {
    const bs = theoCas.get(x.cas);
    if (!bs) return new Set();
    return acc === null ? new Set(bs) : new Set([...acc].filter((b) => bs.has(b)));
  }, null);
  const bangApDung = new Set([...(giaoBang || [])].filter((b) => bangTrenMa.has(b)));
  const pl3TrongDong = (dongChat?.chat || []).filter((r) => r.phuLuc === 'III');
  const loaiTruDongBieu = pl3TrongDong.length > 0 && pl3TrongDong.every((r) => {
    const key = `${r.nhom}.${r.stt}`;
    return nonWater.every((x) => sttTheoCas.get(x.cas)?.has(key));
  });
  if (!bangApDung.size && !loaiTruDongBieu) return null;
  return { bangSo: bangApDung, cas: nonWater.map((x) => x.cas), loaiTruDongBieu };
}

/**
 * Nghị định in chì, asen, thuỷ ngân, crom VI, xyanua… theo họ, không có số CAS, nên số CAS của chì nitrat tra không ra. Đối chiếu bằng tên: tên của chính số CAS ấy ở phụ lục khác, tên khách ghi, rồi tên dòng Biểu.
 * `tim` nhận các thành phần khách ghi, trả họ của từng số CAS và các số CAS chưa rõ (chỉ có số, tên không nói ra chất) để chuyên viên kiểm.
 */
function doiChieuHoChat({ hs, cay, tenHang = null }) {
  const cacHo = danhMucNd24().filter((r) => r.tenHo); const { casNgoaiHo = {} } = hoKhongCasNd24();
  const ten = [...new Set([...cacHo].sort((a, b) => a.nhom - b.nhom || b.stt - a.stt).map((r) => r.tenHo))];
  const hoCua = (s, cas) => { const chu = ` ${cacChu(s).join(' ')} `; return cacHo.find((r) => r.mauKhach && !(r.ngoaiTruCas || []).includes(cas) && laHo(r, chu)); };
  const tenGhiDau = doanTen(tenHang);
  const tim = (ds) => {
    const theoCas = new Map(); const la = []; if (!ds.length || !XET_HO.test(hs)) return { theoCas, chuaRo: [] };
    for (const x of ds) {
      if (casNgoaiHo[x.cas] || x.matches.some((r) => r.phuLuc === 'III')) continue;
      const tenTp = doanTen(x.name);
      const ho = [...x.matches.flatMap(tenGhi), KHONG_CHAC.test(tenTp) ? '' : tenTp].map((s) => hoCua(s, x.cas)).find(Boolean);
      if (ho) theoCas.set(x.cas, ho); else if (!x.matches.length) la.push(x);
    }
    const dong = chatTheoTenDong(hs, cay);
    const ho = (!KHONG_CHAC.test(tenGhiDau) && hoCua(tenGhiDau)) || (dong.du && dong.chat.find((r) => r.tenHo));
    // Chương 28, 29 là chính chất ấy, có thêm tạp chất, dung môi; chế phẩm nhiều thành phần lạ thì không biết số CAS nào thuộc họ.
    const activeDs = ds.filter((x) => !casNgoaiHo[x.cas]);
    const tenTpDuyNhat = !tenGhiDau && activeDs.length === 1 ? doanTen(activeDs[0].name) : '';
    const tenKiem = tenGhiDau || (KHONG_CHAC.test(tenTpDuyNhat) ? '' : tenTpDuyNhat);
    const chinh = la.length ? la.reduce((a, b) => ((b.weightPercent ?? -1) > (a.weightPercent ?? -1) ? b : a)) : null;
    if (chinh && ho && (/^2/.test(hs) || la.length === 1)) {
      if (!(ho.ngoaiTruCas || []).includes(chinh.cas)) theoCas.set(chinh.cas, ho);
    } else if (la.length && !dong.du && !tenNgoaiHo(tenKiem, cay[0])) return { theoCas, chuaRo: la.map((x) => x.cas) };
    return { theoCas, chuaRo: [] };
  };
  return { cau: `Phụ lục III ghi ${ten.join(', ')} theo họ chất, không ghi số CAS, nên phải đối chiếu tên: thuộc một họ ấy thì phải có Giấy phép nhập khẩu.`, tim };
}

module.exports = { chatTheoTenDong, matchHoaChatTheoTenDong, doiChieuHoChat, bangNgoaiTruTheoCas };
