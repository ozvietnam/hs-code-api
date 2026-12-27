/**
 * Hoá chất của NĐ 24/2026/NĐ-CP đọc được từ chính TÊN DÒNG BIỂU: "Metanol (rượu metylic)", "Oxiran (etylen oxit)", "Clorua của coban".
 * Một quy tắc cho cả Phụ lục II và III của bảng data/hoa-chat-nd24-2026.json, không liệt kê mã HS. Khớp cả vế, không khớp một phần chữ: "Clo" không ăn "clorua",
 * vế "loại khác", "dẫn xuất của…" không phải tên chất. Dòng gồm nhiều chất ("Axit nitric; axit sulphonitric") tách từng vế, `du` chỉ đúng khi mọi vế đều thuộc Phụ lục III.
 * Họ chất nghị định in không có số CAS ("Chì và các hợp chất của chì") nhận theo `mauTen` của dòng bảng; chất Biểu gọi tên khác hẳn thì theo `tenKhac`; mã mà tên dòng không gọi ra
 * chất nào ("các chất của các phân nhóm từ 2903.71") thì khai ở `dongBieu` của chính dòng bảng.
 * Khí lạnh và chất làm suy giảm tầng ô-dôn thì văn bản in sẵn mã HS: nối theo mã, bảng `chatKiemSoat` cùng tệp (dongChatKiemSoat).
 */
const { danhMucNd24, hoKhongCasNd24, bangChatKiemSoat, chuanHoaMucDich, thamQuyenPl3, nguongHonHopPl3, CAU_MIEN_THANH_PHAM } = require('./hoa-chat-nd24');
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
const TEN_ANH = { sodium: 'natri', potasium: 'kali', amonium: 'amoni', calcium: 'canxi', magnesium: 'magie', barium: 'bari', strontium: 'stronti', litium: 'liti', cobalt: 'coban', copper: 'dong', iron: 'sat', zinc: 'kem', aluminium: 'nhom', silver: 'bac', lead: 'plumbum', bo: 'boron' };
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

const _nho = new Map(); // tên dòng của một mã không đổi khi máy đang chạy; mỗi lần tra thuế hỏi hai lần
/**
 * @param {string} hs
 * @param {string[]} cay tên dòng Biểu, rồi tên các nhóm cha từ gần đến xa
 * @returns {{chat: object[], kin: boolean, du: boolean, chua: boolean, luuY?: string}} chat: dòng của bảng mà tên khớp; kin: mọi thứ dưới dòng này đều có trong Phụ lục II hoặc III; du: mọi thứ dưới dòng này đều thuộc Phụ lục III; chua: còn tuỳ hàm lượng ("Chứa …", chế phẩm Chương 38)
 */
function chatTheoTenDong(hs, cay) {
  const khoa = `${hs}|${cay.join('|')}`; let k = _nho.get(khoa);
  if (!k) { k = Object.freeze(tinhChatTheoTenDong(hs, cay)); if (_nho.size < 20000) _nho.set(khoa, k); }
  return k;
}
function tinhChatTheoTenDong(hs, cay) {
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

/** Hoá chất, bột màu và chế phẩm có thể là hợp chất của các họ ấy; sơn, mực in, thuốc bảo vệ thực vật thành phẩm được miễn (Điều 21 khoản 6 26/2026/NĐ-CP). */
const XET_HO = /^(?:2[89]|320[67]|321[12]|38(?!08))/;
const SO_CAS = /\d{2,7}-\d{2}-\d|\b(?:so )?cas\b(?: (?:no|so)\b)?\.?/g;
/** Chữ và dấu câu đứng quanh tên chất, đổi thành ký hiệu: v lượng vết hay kết quả đo, m ngưỡng, t chỉ tiêu, k phủ định, l "hợp chất", g dấu phẩy và ngoặc, e hết câu, b hết ô của bảng (xuống dòng, tab, gạch đứng), p phần trăm. */
const MOC = [
  [/\((i{1,3}|iv|vi?)\)/g, ' $1 '], [/\((?:(?:as|(?:tinh )?theo) )?[a-z]{1,2}(?:\d[a-z\d]*)?\)/g, ' '], [/(\d)\.(?=\d)/g, '$1,'],
  [/(?<![\d,])\d{1,3}(?:,\d+)?\s*(?:pp[mb]\b|mg\s*\/\s*k?g\b)|\b0,\d+\s*(?:\u0025|phan tram)|\b(?:am tinh|khong phat hien|negative|not detected|pass(?:ed)?|dat|n\.?d)\b/g, ' zvz '], // "1000 ppm", "1000 mg/l" là dung dịch chuẩn, không phải tạp chất
  [/\b(?:duoi|toi da|khong qua|max|less than|not more than|nmt|limit)\b|[<≤]/g, ' zmz '], [/\b(?:ham luong|content|tap chat|kim loai nang|heavy metals?|impurit[a-z]*|residues?)\b/g, ' ztz '], [/\u0025|\bphan tram\b/g, ' zpz '],
  [/\b(?:khong|khu|loai bo|hap phu|hap thu|xac dinh|phan tich|thuoc thu|thay the|free|without|kit|test)\b/g, ' zkz '], [/\b(?:muoi|hop chat|dan xuat|phuc(?: chat)?|hop kim|hon hong|compounds?|salts?|alloys?|amalgams?)\b/g, ' zlz '],
  [/;/g, ' zgz zez '], [/[|\n\t]/g, ' zbz '], [/\.(?=\s|$)/g, ' zez '], [/[()]|,(?!\d)|(?<!\d),/g, ' zgz '],
];
/** Tên trần của nguyên tố hay gốc: chưa nói là hợp chất nào. "Asenat", "dicromat", "axit cromic" thì đã đủ. */
const TRAN = '(?:plumbum|lead|arsen(?:ic)?|mercuri?|tui ngan|crom(?:ium)? vi|cr ?(?:6|vi)|xianua|cromat)'; const laTran = (w) => new RegExp(`^${TRAN}$`).test(w);
const NHIEU_AM = /[aeiou][^aeiou]+[aeiou]/; // chữ hoá học có từ hai âm tiết ("nitrat", "etil"), chữ Việt thì một ("chất", "của")
const CHI_SO = '(?: z[mtb]z)* (?:z[vk]z|[1-4]?\\d(?:,\\d+)?(?= z[^p]z| $))'; // chỉ tiêu ghi liền sau tên: "chì ≤ 5 ppm", "Lead | 2", "asen: âm tính"
const laGocMuoi = (w) => NHIEU_AM.test(w) && (laGoc(w) || /il$/.test(w)); const laKim = (w) => KIM_LOAI.has(TEN_ANH[w] || w) || /^(?:vang|gold|hidro)$/.test(w);

/** Họ chất in không có số CAS mà tên gọi ra. */
const hoTheoTen = (ten, cas) => { const chu = ` ${cacChu(ten).join(' ')} `; return danhMucNd24().find((r) => r.mauKhach && !(r.ngoaiTruCas || []).includes(cas) && laHo(r, chu)); };

/**
 * Xét từng lần khách nhắc tên một họ chất, ở ô tên hàng hay ô thành phần như nhau; không đoán đoạn nào là tên hàng. `chan`: đủ để đòi giấy phép; `xem`: chuyên viên kiểm; `con`: phần đầu câu đã bỏ chỉ tiêu tạp chất.
 * Hợp chất đủ tên ("chì nitrat", "natri asenit") là hàng, sau dấu phẩy hay ngoặc thì chuyên viên kiểm; chỉ hạ khi chính nó mang lượng vết mà câu còn chất khác.
 * Tên trần ("chì", "asen") là tạp chất hoặc công dụng, tự nó không đòi giấy phép; kèm con số chỉ tiêu hay sau chữ phủ định thì bỏ.
 */
function docHo(s, cas) {
  const cau = ` ${cacChu(MOC.reduce((x, [mau, thay]) => x.replace(mau, thay), boDau(s).slice(0, 4000).replace(SO_CAS, ' '))).join(' ')} `;
  const coChu = (v) => /(?:^| )(?!z.z)[a-z]{2}/.test(v); const dau = cau.split(' zgz ').find(coChu) || ''; const hetDau = cau.indexOf(dau) + dau.length;
  const kq = { chan: null, xem: null, con: dau.replace(new RegExp(` ${TRAN}(?=(?: zlz)?${CHI_SO})`, 'g'), ' ').split(/ z[pt]z /).find(coChu) || '' };
  for (const r of danhMucNd24().filter((x) => x.mauKhach && !(x.ngoaiTruCas || []).includes(cas))) {
    const chu = r.mauTru ? cau.replace(new RegExp(r.mauTru, 'g'), (x) => x.replace(/[a-z]/g, '-')) : cau;
    for (const m of chu.matchAll(new RegExp(`(?:${r.mauKhach})[a-z]*`, 'g'))) {
      const ten = m[0]; const truoc = cau.slice(0, m.index).replace(/ (?:cua|of) $/, ' '); let sau = cau.slice(m.index + ten.length); const [t1, t2 = ''] = truoc.trim().split(' ').reverse(); const trongCau = truoc.split(/ z[eb]z /).pop();
      const [ke, goc] = sau.match(/^(?: (?:i{1,3}|iv|vi?|\d+|[a-z]*basic|bazo))* ([a-z]+)/) || ['', '']; const coGoc = laGocMuoi(goc); if (coGoc || goc === 'zlz') sau = sau.slice(ke.length);
      const vet = /^(?: z[mt]z)* z[vk]z /.test(sau); const chiSo = new RegExp(`^${CHI_SO}`).test(sau);
      // Gốc muối đứng trước đã thuộc chất khác: "kẽm oxit chì 5 ppm", "zinc sulphate heptahydrate: lead"; tiếng Anh không gọi "nitrate lead", chỉ gọi "tetraethyl lead".
      const nguoc = /^(?:lead|mercuri)$/.test(ten) && !/il$/.test(t1) && cau.slice(m.index - 4, m.index) !== ' of '; const chiem = laKim(t2) || [vet, nguoc, NHIEU_AM.test(t2)].filter(Boolean).length > 1;
      const hopChat = !laTran(ten) || coGoc || (laGocMuoi(t1) && !chiem) || (/^arsen/.test(ten) && (goc === 'axit' || (t1 === 'axit' && !(vet && NHIEU_AM.test(t2)))))
        || (/xianua|cromat/.test(ten) && (laKim(t1) || laKim(goc) || (!vet && NHIEU_AM.test(t1) && !laGocMuoi(t1))))
        || (!(chiSo && truoc.split(' ').some((w) => NHIEU_AM.test(w))) && (goc === 'zlz' || / (?:zlz|co|chua|contain) $/.test(truoc) || /^ (?:vo|hu) co /.test(sau))) || (!chiSo && / zlz (?!z)[a-z]+ $/.test(truoc)); // "axit citric. Hợp chất của chì: âm tính" thì như tên trần
      if (hopChat && !truoc.split(/ z[geb]z /).pop().includes('zkz')) kq[m.index < hetDau && !(vet && `${truoc.replace(/\S+ $/, '')}${sau}`.split(' ').some((w) => w === 'axit' || laGocMuoi(w))) ? 'chan' : 'xem'] ||= r;
      else if (!hopChat && !chiSo && !/z[kt]z/.test(trongCau) && !/ (?:zvz|teo|as) $/.test(truoc)) kq.xem ||= r;
    }
  }
  return kq;
}

const BO_NNMT = 'Bộ Nông nghiệp và Môi trường';
const CHO_IN = { 'III.2': ['Phụ lục III.2', '01/2022/TT-BTNMT'], 'III.3': ['Phụ lục III.3', '01/2022/TT-BTNMT'], DM01: ['Danh mục số 01 Phụ lục VI', '06/2022/NĐ-CP'] };
const TRU = {
  PHONG_THI_NGHIEM: ', trừ khi dùng trong phòng thí nghiệm và phân tích',
  HANG_KHONG: ', trừ chất tái chế phục vụ phòng cháy, chữa cháy hàng không',
  TAP_CHAT_VET: ', trừ tạp chất vết không thể loại bỏ và thuộc đối tượng miễn trừ theo Nghị định thư Montreal',
};
const dan = (...ids) => { const ds = ids.map(trichDanHoaChat); return `${ds.map((c) => `Điều ${c.dieu} khoản ${c.khoan}`).join(', ')} ${ds[0].vanBan}`; };
/**
 * Dòng của bảng `chatKiemSoat` in đúng mã này (8 số, hoặc 6 số khi văn bản chỉ in 6 số): cấm nhập, nhập theo hạn ngạch, hoặc giấy phép của Bộ Nông nghiệp và Môi trường.
 * Hạn ngạch là điều kiện để thông quan (Điều 26 khoản 5 06/2022/NĐ-CP) nên bật cờ như giấy phép; câu vẫn gọi đúng tên là hạn ngạch. Dòng `xem` thì chuyên viên kiểm.
 * Câu gói trong 200 ký tự (chỗ in ngắn cắt ở đó): nghĩa vụ, điều kiện, ngoại lệ; chi tiết còn lại ở lời giải thích. Sổ oz-wiki-plhq đã có dòng đúng mã của chính văn bản ấy (`soCoBang`) thì bảng tự nhường.
 */
function dongChatKiemSoat(hs, soCoBang = null) {
  const { dong, nguon } = bangChatKiemSoat();
  return dong.filter((r) => hs.startsWith(r.ma.replace(/\./g, '')) && !soCoBang?.has(CHO_IN[r.cho][1])).map((r) => {
    const [viTri, vanBanIn] = CHO_IN[r.cho]; const cam = r.nghiaVu === 'CAM'; const neu = r.xem ? ` nếu hàng là ${r.ten}` : '';
    const [cauVi, canCu, luat] = r.cam ? [`Cấm nhập khẩu ${r.cam}; còn lại, ${r.ten} phải có hạn ngạch của năm do ${BO_NNMT} phân bổ`, dan('nd06-22.5', 'nd06-26.5'), 'nd06-26.5']
      : cam ? [`Cấm nhập khẩu${neu || ` ${r.ten}`}${TRU[r.mien] || ''}${neu ? '' : '; dòng khác chỉ cho hàng ngoại lệ'}`, dan('nd06-22.5'), 'nd06-22.5']
        : r.nghiaVu === 'GIAY_PHEP' ? [`Phải có giấy phép nhập khẩu của ${BO_NNMT}${neu || ` cho ${r.ten}`}, chỉ để khử trùng, kiểm dịch`, dan('nd06-22.4', 'nd06-29.1'), 'nd06-29.1']
          : [`Phải có hạn ngạch nhập khẩu của năm do ${BO_NNMT} phân bổ để thông quan${neu || `: ${r.ten}`}`, `${dan('nd06-26.5')}, ${viTri} ${vanBanIn}`, 'nd06-26.5'];
    const { tham_chieu, trich } = trichDanHoaChat(luat);
    const ghiChu = [
      r.maIn && `Danh mục in chất này ở mã ${r.maIn}. ${trichDanHoaChat('nd06-dm01').trich}`,
      (cam || r.cam) && `${BO_NNMT} quản lý; Thủ tướng Chính phủ có thể cho phép nhập vì quốc phòng, an ninh, phòng, chống dịch bệnh. Hàng tái chế, tạp chất vết phải có văn bản xác nhận của tổ chức giám định.`,
      r.nghiaVu === 'HAN_NGACH' && `Phải đăng ký sử dụng chất được kiểm soát với ${BO_NNMT} trước (${dan('nd06-24.1')}) và ghi rõ từng chất trên tờ khai (${dan('tt01-16.2')}).`,
      r.thietBi && `Tổ chức nhập khẩu thiết bị chứa chất được kiểm soát, kể cả HFC, phải đăng ký, báo cáo với ${BO_NNMT} (điểm c ${dan('nd06-24.1')}); đây không phải điều kiện thông quan.`,
    ].filter(Boolean).join(' ');
    return { source: 'name', soHieu: '06/2022/NĐ-CP', coQuan: 'BNNMT', matchedIn: 'maHs', ruleId: 'chat-kiem-soat', loaiTacDong: cam ? 'CAM_NHAP_KHAU' : 'GIAY_PHEP', ...(r.nghiaVu === 'HAN_NGACH' ? { loaiGiay: 'Hạn ngạch nhập khẩu chất được kiểm soát' } : {}),
      level: r.xem ? 'REVIEW' : 'BLOCKING', canCu, nguon: `mã ${r.ma}, ${viTri} ${vanBanIn}`, ten: nguon.find((x) => x.soHieu === vanBanIn).ten, cauVi, ghiChu, trich: `${tham_chieu}: "${trich}"`,
      lyDo: r.khongIn || r.maIn ? 'Văn bản không in mã này, tên nhóm Biểu hoặc cách phân loại đưa chất được kiểm soát vào đây' : r.xem ? 'Văn bản in mã này, nhưng dòng Biểu rộng hơn hàng ghi trong danh mục' : 'Văn bản in mã này trong danh mục' };
  });
}

/**
 * Nghĩa vụ của chất áp cho mã, cùng dạng với matchPolicyByName để đi chung một đường in, bật cờ.
 * `thanhPhan`: thành phần chỉ có tên, không có số CAS (thanhPhanChiCoTen), chỉ để gọi chuyên viên; ghi hàm lượng chưa tới mức phải xin phép thì bỏ.
 * `mucDaCo`: mục của Phụ lục III đã có giấy phép theo văn bản khác nên không nói lại (A: tiền chất 28/2026/NĐ-CP; B: hoá chất Bảng 33/2024/NĐ-CP).
 * Phụ lục III: nhập để bán hay để dùng đều phải có giấy phép (Điều 14 khoản 2) → chặn khi mọi thứ dưới dòng đều thuộc diện, hoặc khách ghi đúng chất thuộc diện; còn lại chuyên viên kiểm.
 * Phụ lục II: chỉ nhập để kinh doanh mới phải có giấy chứng nhận (Điều 10 khoản 2, 3, 4) → chuyên viên kiểm; khai nhập để kinh doanh thì chặn.
 * `casNoiThay`: số CAS khách ghi đã nói thay phần 24/2026/NĐ-CP; chất được kiểm soát (dongChatKiemSoat) là nghĩa vụ khác nên vẫn nói.
 */
function matchHoaChatTheoTenDong({ hs, cay, tenHang = null, thanhPhan = [], importPurpose = null, mucDaCo = '', casNoiThay = false, soCoBang = null } = {}) {
  const kq = dongChatKiemSoat(hs, soCoBang); if (casNoiThay) return kq;
  const { chat, kin, du, luuY, ...dong } = chatTheoTenDong(hs, cay); const laKimLoai = LA_KIM_LOAI.test(hs);
  // Khách ghi "Chì nitrat" ở dòng "Loại khác": chặn như dòng gọi đúng tên; chưa đủ chắc thì chuyên viên kiểm (docHo).
  // Ô thành phần chỉ có tên hay là tờ chỉ tiêu dán vào: tối đa chuyên viên kiểm, tự nó không đòi giấy phép.
  const xetHo = !du && XET_HO.test(hs); const d = xetHo && tenHang ? docHo(tenHang) : {}; const hoGhi = d.chan || null;
  const hoThem = hoGhi || d.xem || (xetHo && thanhPhan.map((x) => { const t = docHo(x.ten); const r = t.chan || t.xem; return r && (x.hamLuong == null || nguongHonHopPl3(r).vuot(x.hamLuong)) ? r : null; }).find(Boolean)) || null;
  const chua = dong.chua || Boolean(hoThem && !/^2/.test(hs));
  const kimLoai = laKimLoai ? '. Biểu xếp đây là kim loại chưa gia công hoặc bột, cần xác nhận hàng thuộc diện quản lý hoá chất' : '';
  const rieng = chua || laKimLoai ? '' : `; ${luuY || 'chất khác trong dòng thì xét riêng'}`;
  const chung = { source: 'name', soHieu: ND24, coQuan: 'BCT', matchedIn: 'tariffNameVi' };
  const pl3 = [...new Set([...chat.filter((r) => r.phuLuc === 'III'), ...(hoThem ? [hoThem] : [])])].filter((r) => !mucDaCo.includes(r.muc));
  const khachGhi = du || chua || laKimLoai || !tenHang ? [] : pl3.filter((r) => r === hoGhi || (!(xetHo && r.mauKhach) && khachGoiTen(tenHang, r)));
  if (pl3.length) {
    const ds = khachGhi.length ? khachGhi : pl3; const chan = du || khachGhi.length > 0;
    const nhom = [...new Set(ds.map((r) => r.nhom))].sort(); const muc = nhom.includes('1') ? 1 : 5;
    const [can, mien, luat] = ['14.2', '21.2-6', 'luat-12.3-4'].map(trichDanHoaChat);
    // Nghĩa vụ đứng trước tên chất: có dòng gồm chục chất, chỗ in ngắn chỉ lấy đoạn đầu.
    // Mục A nhóm 1 ghi ở đầu mục: gồm cả muối, ester, đồng phân, muối của đồng phân.
    const la = `${tenChat(ds)}${ds.some((r) => r.muc === 'A' && r.nhom === '1') ? ', gồm cả muối, este, đồng phân' : ''}: hoá chất cần kiểm soát đặc biệt (${choDan(ds)})`; const phai = 'phải có Giấy phép nhập khẩu, là điều kiện để thông quan, nhập để bán hay tự dùng đều vậy';
    const cap = `Giấy cấp cho từng hoá đơn, hạn 06 tháng, nơi cấp: ${thamQuyenPl3(nhom)}. Miễn khi chất này ${chua ? '' : `dưới ${muc} phần trăm khối lượng của hỗn hợp, hoặc `}nằm trong ${CAU_MIEN_THANH_PHAM}`;
    kq.push({ ...chung, ruleId: 'nd24-phu-luc-3', loaiTacDong: 'GIAY_PHEP', loaiGiay: 'Giấy phép nhập khẩu hoá chất cần kiểm soát đặc biệt', level: chan ? 'BLOCKING' : 'REVIEW', canCu: `${can.tham_chieu}, ${mien.tham_chieu}; ${luat.tham_chieu}`, nguon: choDan(ds), ten: can.trich,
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

/** Tên đã nói rõ là chất ngoài các họ: muối, oxit đủ kim loại và gốc ("Natri clorua"), hoặc đúng tên chất của dòng Biểu ("Axit citric"). */
function tenNgoaiHo(ten, dong) {
  const chuan = (s) => cacChu(s).map((w) => TEN_ANH[w] || boSoLuong(w)).filter((w) => w.length > 1); const t = chuan(ten);
  if (new RegExp(hoKhongCasNd24().gocTen).test(t.join(' '))) return false;
  if (t.some((w, i) => i && ((KIM_LOAI.has(t[i - 1]) && laGoc(w)) || (laGoc(t[i - 1]) && KIM_LOAI.has(w))))) return true;
  return tachVe(lamSach(dong)).filter((v) => !BO_QUA.test(v) && !TEN_CHUNG.test(v) && !PHAI_SINH.test(v)).flatMap(tenGoi).map(chuan)
    .some((c) => c.join('').length > 4 && !c.every((w) => laGoc(w)) && !/\bhop chat\b/.test(c.join(' ')) && c.every((w) => t.includes(w)));
}

/**
 * Nghị định in chì, asen, thuỷ ngân, crom VI, xyanua… theo họ, không có số CAS, nên số CAS của chì nitrat tra không ra. Đối chiếu bằng tên: tên của chính số CAS ấy ở phụ lục khác, tên khách ghi, rồi tên dòng Biểu.
 * `tim` nhận các thành phần khách ghi, trả họ của từng số CAS và các số CAS chưa rõ (chỉ có số, tên không nói ra chất) để chuyên viên kiểm.
 */
function doiChieuHoChat({ hs, cay, tenHang = null }) {
  const cacHo = danhMucNd24().filter((r) => r.tenHo); const { casNgoaiHo = {} } = hoKhongCasNd24();
  const ten = [...new Set([...cacHo].sort((a, b) => a.nhom - b.nhom || b.stt - a.stt).map((r) => r.tenHo))];
  const roTen = (s) => { const d = docHo(s); return !d.chan && !d.xem && tenNgoaiHo(d.con, cay[0]); };
  const tim = (ds) => {
    const theoCas = new Map(); const la = []; if (!ds.length || !XET_HO.test(hs)) return { theoCas, chuaRo: [] };
    for (const x of ds) {
      if (casNgoaiHo[x.cas] || x.matches.some((r) => r.phuLuc === 'III')) continue;
      const ho = x.matches.flatMap(tenGhi).map((s) => hoTheoTen(s, x.cas)).find(Boolean) || docHo(x.name, x.cas).chan; // tên ở ô thành phần đọc như tên hàng
      if (ho) theoCas.set(x.cas, ho); else if (!x.matches.length && !(x.name && roTen(x.name))) la.push(x);
    }
    const dong = chatTheoTenDong(hs, cay);
    const ho = docHo(tenHang).chan || (dong.du && dong.chat.find((r) => r.tenHo));
    // Chương 28, 29 là chính chất ấy, có thêm tạp chất, dung môi; chế phẩm nhiều thành phần lạ thì không biết số CAS nào thuộc họ.
    if (la.length && ho && (/^2/.test(hs) || la.length === 1)) theoCas.set(la.reduce((a, b) => ((b.weightPercent ?? -1) > (a.weightPercent ?? -1) ? b : a)).cas, ho);
    else if (!dong.du) return { theoCas, chuaRo: la.filter((x) => x.name || !roTen(tenHang)).map((x) => x.cas) };
    return { theoCas, chuaRo: [] };
  };
  return { cau: `Phụ lục III ghi ${ten.join(', ')} theo họ chất, không ghi số CAS, nên phải đối chiếu tên: thuộc một họ ấy thì phải có Giấy phép nhập khẩu.`, tim };
}

const HOA_CHAT_BANG = /Hóa chất Bảng 2|33\/2024\/NĐ-CP/u;
const NUOC = /^(?:nuoc|water)(?: (?:cat|tinh khiet|khu ion|khu khoang))?$|^(?:deionized|distilled|purified) water$/;

/** Chữ khách ghi có gọi ra một chất Phụ lục III: đúng tên ở bảng, hoặc tên một họ. Dò cả câu, thà nhận thừa: nơi dùng chỉ là để KHÔNG miễn. */
function goiChatPl3(chu) {
  const b = bang(); b.tenPl3 ||= [...new Set(b.ds.filter((r) => r.phuLuc === 'III').flatMap((r) => [...tenGhi(r), r.tenIn || '', ...cachGoi(r)]).map((t) => cacChu(t).join(' ')).filter((t) => t.length > 2))];
  const hang = ` ${cacChu(chu).join(' ')} `;
  return b.tenPl3.some((t) => hang.includes(` ${t} `)) || b.ds.some((r) => r.mauKhach && laHo(r, hang));
}

/**
 * Dòng của bảng mà nghị định ghi "Ngoại trừ" đúng chất khách nhập (108-01-0, 100-37-8 ở STT 33), xét theo phân nhóm của chính dòng ấy (`ngoaiTruHs`: 2922.19), không theo số Bảng: "Hóa chất Bảng 2" ở 28121900 nói về asen triclorua.
 * Chỉ khi mọi thành phần không phải nước đều có số CAS được ngoại trừ, và không chữ nào khách ghi gọi ra chất khác của Phụ lục III hay nói là hỗn hợp chưa kê đủ.
 */
function dongNgoaiTru({ hs, chu, ingredients, hoaChatEval }) {
  const ds = (hoaChatEval?.casDaTra || []).filter((x) => !hoKhongCasNd24().casNgoaiHo?.[x.cas]); if (!ds.length) return null;
  const r = danhMucNd24().find((x) => (x.ngoaiTruHs || []).some((p) => String(hs).startsWith(p)) && ds.every((c) => x.ngoaiTruCas.includes(c.cas))); if (!r) return null;
  let tp = ingredients || []; if (typeof tp === 'string') { try { tp = JSON.parse(tp); } catch { return null; } } if (!Array.isArray(tp)) return null;
  const chuTp = tp.map((x) => (typeof x === 'string' ? x : Object.values(x || {}).filter((v) => typeof v === 'string').join(' ')));
  if (chuTp.some((x) => !/\d{2,7}-\d{2}-\d/.test(x) && !NUOC.test(boDau(x).trim()))) return null;
  const het = [chu, ...chuTp].filter(Boolean).join(' ; ');
  return /\b(?:hon hop|mixture|blend|pha tron)\b/.test(boDau(het)) || goiChatPl3(het) ? null : r;
}

/**
 * Dòng "Hóa chất Bảng 2" ở cột chính sách, dòng 33/2024/NĐ-CP ở sổ nói về các chất khác của mã, không áp cho chất được ngoại trừ (`r` của dongNgoaiTru). Dòng khai báo hoá chất và dòng của văn bản khác (nguyên liệu làm
 * thuốc) giữ nguyên; còn dòng chặn ấy thì mã vẫn chặn.
 * @returns {{policy: object, boGiayPhep: boolean}} boGiayPhep: không còn dòng nào đỡ cho cờ giấy phép
 */
function boDongHoaChatBang(policy, r) {
  if (!r) return { policy, boGiayPhep: false };
  const policyLines = policy.policyLines.map((l) => {
    if (!HOA_CHAT_BANG.test(l.text)) return l;
    const { reviewByName, ...conLai } = l;
    return { ...conLai, level: 'INFO', text: `${l.text}. Không áp cho số CAS ${r.ngoaiTruCas.join(', ')}: nghị định in ở phần "Ngoại trừ" (Phụ lục III, nhóm ${r.nhom}, STT ${r.stt}, ${ND24})` };
  });
  if (policyLines.some((l) => l.level === 'BLOCKING' && l.rule !== 'CHEMICAL_DECLARATION')) return { policy: { ...policy, policyLines }, boGiayPhep: false };
  return { policy: { ...policy, policyLines, policyLevel: 'NOTICE', reviewByName: policyLines.some((l) => l.reviewByName) }, boGiayPhep: true };
}

module.exports = { chatTheoTenDong, matchHoaChatTheoTenDong, doiChieuHoChat, dongNgoaiTru, boDongHoaChatBang, HOA_CHAT_BANG };
