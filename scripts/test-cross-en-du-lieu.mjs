import './test-isolate-data.mjs';
// Tự kiểm bộ dữ liệu CROSS công khai data/phan-quyet/cross-en/ (sinh bằng scripts/phan-quyet/cross-loc.mjs, #3186):
// số dòng khớp tong-ket.json theo từng chương, cấu trúc bản ghi, không trùng số, và 0 mẫu lọt thông tin người / bên xin.
// Bộ này là dữ liệu CÔNG KHAI: thêm hay sinh lại tệp mà làm đỏ ca này thì phải sửa bộ lọc, không nới ca.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const THU_MUC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'phan-quyet', 'cross-en');
let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const tongKet = JSON.parse(fs.readFileSync(path.join(THU_MUC, 'tong-ket.json'), 'utf8'));
const tep = fs.readdirSync(THU_MUC).filter((f) => f.endsWith('.jsonl.gz')).sort();
const theoChuong = {}; const banGhi = [];
for (const f of tep) {
  const ch = f.slice(0, -'.jsonl.gz'.length);
  const dong = zlib.gunzipSync(fs.readFileSync(path.join(THU_MUC, f))).toString('utf8').split('\n').filter(Boolean);
  theoChuong[ch] = dong.length;
  for (const l of dong) banGhi.push({ ch, r: JSON.parse(l) });
}

ca('số dòng khớp tong-ket.json: tổng "giu" và từng chương', () => {
  can(banGhi.length === tongKet.giu, `${banGhi.length} dòng, tong-ket.giu=${tongKet.giu}`);
  const a = JSON.stringify(Object.entries(theoChuong).sort());
  const b = JSON.stringify(Object.entries(tongKet.theoChuong).map(([k, v]) => [String(k).padStart(2, '0'), v]).sort());
  can(a === b, 'theoChuong lệch tong-ket.json');
});

ca('cấu trúc: số không trùng, hs6 thuộc đúng tệp chương, có mã phân loại, có văn bản', () => {
  const so = new Set(); const loi = [];
  for (const { ch, r } of banGhi) {
    if (so.has(r.so)) loi.push(`trùng ${r.so}`);
    so.add(r.so);
    if (!/^[A-Z]{1,2}\d{5,6}$/.test(r.so)) loi.push(`số lạ ${r.so}`);
    if (!/^\d{6}$/.test(r.hs6) || r.hs6.slice(0, 2) !== ch) loi.push(`${r.so} hs6=${r.hs6} trong tệp ${ch}`);
    if (!Array.isArray(r.cacMa) || r.cacMa.length === 0 || r.cacMa.some((m) => m.startsWith('99'))) loi.push(`${r.so} cacMa`);
    if (typeof r.van !== 'string' || r.van.length < 200) loi.push(`${r.so} van`);
    if (typeof r.biThuHoi !== 'boolean') loi.push(`${r.so} biThuHoi`);
  }
  can(loi.length === 0, `${loi.length} lỗi, vd ${loi.slice(0, 5).join('; ')}`);
});

const MA_BANG = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|PR|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY';
const MAU_LOT = {
  thuDienTu: /[A-Za-z0-9._+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/,
  danhXungTen: /\b(?:Mr|Ms|Mrs|Miss)\.?\s+[A-Z][a-z]/,
  dienThoai: /\(?(?<!\d)\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/,
  canBoTen: /\b(?:NIS|Import Specialist)\s+[A-Z][a-z]/,
  benXinTho: /\bbehalf of (?:your client,? )?(?!\[)[A-Z][a-z]|\bclient\.\s+[A-Z][^.;,]{1,80},\s*you\s+request/,
  khachCuaTho: /\byour client,? (?!\[)[A-Z][a-z]/,
  // Vòng 7: chỉ bỏ ĐÚNG cụm tên, nên "on behalf of the importer" (lập luận) còn lại là đúng; lọt = sau mốc còn tên viết hoa chưa che.
  cauBenXin: /\b[Bb]ehalf\s+(?:of|on)\s+(?:(?:your|their|its)\s+clients?,?\s+)?(?!\[|U\.S\.|CBP\b|Customs\b|the\b)[A-Z][a-z]|\b(?:submitted|filed|amended|initiated)\s+(?:on\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4},?\s+)?by\s+(?!you\b|the\b|U\.S\.|CBP\b|Customs\b|\[|(?:Section|President|Presidential|Public|Pub|Executive|Congress|Protestant|Importer|Requestor|Petitioner|Applicant|Legal|Note|Chapter|Government|Office|Department|Commission|Court|Federal|State|Act)\b)[A-Z][a-z]|\bsubmitted\s+by\b[^;]{0,120}?\bcustoms\s+broker\b/, // chỉ xét 2.500 ký tự đầu (phần mở thư)
  counselFor: /\b[Cc]ounsel\s+for\s+(?!\[|the\b|[Pp]rotestant|[Ii]mporter|[Rr]equestor|[Pp]etitioner|[Pp]laintiff|[Aa]pplicant)[A-Z]/, // vòng 8
  yeuCauNgoac: /[A-Za-z][\w&'’.-]*\s*\(\s*[“"](?:Requestor|Protestant)[”"]/,
  tenTruocThuTuc: /^(?:R[Ee]:\s*)?(?!R[Ee]:|Request\b|Internal\b|Application\b)[A-Z][^;:]{0,80}?:?\s(?:Request for Internal Advice|Internal Advice Request)\b/m, // xét tiêu đề + dòng RE
  ccCuoi: /(?<![\d,.]\s?)\b(?:Cc|CC):\s+[A-Z]|\bSincerely,\s+[A-Z]/, // "1,500 cc: Other" (dung tích) không tính // khối chữ ký / gửi kèm cuối thư HQ
  hangLuat: /\b(?:LLP|L\.L\.P\.|PLLC)(?=[\s,.;)]|$)|,\s*P\.[CA]\.(?=[\s,.;)]|$)|\b[Ll]aw\s+[Oo]ffices?\s+of\s+(?!\[)[A-Z]|\blaw\s+firm\s+of\s+(?!\[)[A-Z]/,
  esqDear: /\bEsq\.?:|\bDear:?\s*\[tên\]/,
  attnTen: /\bATTN:?\s+(?!\[)[A-Z][a-z]/,
  duoiBenXin: /\[bên xin\][.,]?\s+(?:[A-Z][\w&'’./-]*,?\s+){1,6}(?:[A-Z]{2}|[A-Z][a-z]+),\s*you\s+request|\[bên xin\]\s+located\s+(?:on|in|at)\s+[A-Z][^.;]{0,60}\.\s+The\b/,
  tenTruocChucCanBo: /\b[A-Z][a-z'’-]+\s+[A-Z]\.\s+[A-Z][a-z'’-]+,\s+(?:(?:Supervisory|Senior|National|Acting)\s+)*Import Specialist/,
};
// Có dấu phẩy trước mã bang ("Melville, NY 11747"); không bắt số model "MT 10026" (N004780).
const TEN_BANG = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|Puerto Rico';
// mac-agy soát #3200: bang viết đủ + ZIP ("Novato, California 94949-5883", H047256) cũng là địa chỉ.
const RE_ZIP = new RegExp(`,\\s*(?:${MA_BANG}|${TEN_BANG})\\.?,? \\d{5}(?:-\\d{4})?\\b`);

ca('0 mẫu lọt: thư điện tử, danh xưng + tên, điện thoại, tên cán bộ, tên bên xin sau "behalf of" / "your client"', () => {
  const dem = {}; const vd = {};
  for (const { r } of banGhi) {
    for (const [k, re] of Object.entries(MAU_LOT)) {
      if (re.test(k === 'cauBenXin' ? r.van.slice(0, 2500) : k === 'tenTruocThuTuc' ? `${r.tieuDe}\n${r.van}` : r.van)) { dem[k] = (dem[k] || 0) + 1; (vd[k] ||= []).length < 3 && vd[k].push(r.so); }
    }
  }
  can(Object.keys(dem).length === 0, `lọt ${JSON.stringify(dem)} vd ${JSON.stringify(vd)}`);
});

ca('0 địa chỉ Mỹ (mã bang + ZIP) trong 600 ký tự đầu văn bản', () => {
  const lot = banGhi.filter(({ r }) => { const m = RE_ZIP.exec(r.van.slice(0, 640)); return m && m.index < 600; }).map(({ r }) => r.so); // cắt 640 để không bắt nhầm số phán quyết bị cụt "NY 81004|4"
  can(lot.length === 0, `${lot.length} bản ghi, vd ${lot.slice(0, 5).join(', ')}`);
});

// Tiêu đề không được mang khối người nhận: danh xưng (kể cả dính liền "ChinaMr."), tên đã che, "Dear", "In your letter", địa chỉ.
const MAU_TIEU_DE = {
  danhXung: /(?:Mr|Ms|Mrs|Miss)\.\s+[A-Z]/,
  thuMo: /\bDear\b|In your (?:letter|request)/,
  tenCuoi: /\[(?:tên|bên xin)\]\s*$|[a-z]RE\s+The tariff/,
  khoiCongTy: /\b(?:LLC|LLP|Co\.,?\s*Ltd|Ltd|LTD)\b|ATTN\b|(?<=[a-z])Attn(?![a-z])|\bRoom\s+\d|\bBuilding\s+[A-Z]\d/, // "Pets International LTD" (H046775), "setsATTN" (H179479)
  diaChi: new RegExp(`(?:,\\s*|(?<=[a-z]))(?:${MA_BANG})\\.?,?\\s+\\d{5}\\b|D\\.\\s?C\\.,?\\s+\\d{5}\\b`),
};
ca('tiêu đề: 0 khối người nhận (danh xưng, tên đã che, Dear / In your letter, địa chỉ mã bang + ZIP)', () => {
  const dem = {}; const vd = {};
  for (const { r } of banGhi) {
    if (typeof r.tieuDe !== 'string') { dem.kieu = (dem.kieu || 0) + 1; continue; }
    for (const [k, re] of Object.entries(MAU_TIEU_DE)) {
      if (re.test(r.tieuDe)) { dem[k] = (dem[k] || 0) + 1; (vd[k] ||= []).length < 3 && vd[k].push(r.so); }
    }
  }
  can(Object.keys(dem).length === 0, `lọt ${JSON.stringify(dem)} vd ${JSON.stringify(vd)}`);
});

ca('ReDoS: các mẫu kiểm trên 40.000 từ lặp dưới 2 giây', () => {
  for (const s of ['behalf of '.repeat(40000), 'your client, '.repeat(40000), '123 456 '.repeat(40000), 'Mr. '.repeat(40000)]) {
    const t0 = Date.now();
    for (const re of [...Object.values(MAU_LOT), ...Object.values(MAU_TIEU_DE), RE_ZIP]) re.test(s);
    can(Date.now() - t0 < 2000, `chậm ${Date.now() - t0}ms`);
  }
});

console.log(`test-cross-en-du-lieu: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
