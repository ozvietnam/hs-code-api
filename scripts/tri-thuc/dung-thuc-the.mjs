#!/usr/bin/env node
// scripts/tri-thuc/dung-thuc-the.mjs — Móng v2 bước 4 (ADR-0013 §4): dựng LỚP THỰC THỂ cho một chương. Tất định, không gọi LLM, không mạng.
//
// Thực thể = món hàng mà chữ luật gọi đích danh. Thực thể là CỬA VÀO, không phải phán quyết:
//   - tên chính (ten) lấy NGUYÊN VĂN từ chú giải chi tiết (mục "(n) ...") hoặc ý kiến WCO (mệnh đề đầu);
//   - căn cứ (dinhNghia, thuoc.cau) chỉ là id câu luật trong data/luat-goc/cau, ghim được toạ độ;
//   - tên khác do LLM đề xuất (Gemma) hoặc tầng tên khác theo mã mang nhãn BO_TRO, không bao giờ vào căn cứ;
//   - chot chỉ nhận khi kết quả MiniMax là CHOT_* và MỌI câu trích trong vết ghim được (ghim-toa-do).
//
// Dùng:
//   node scripts/tri-thuc/dung-thuc-the.mjs [--chuong 39] [--lam-moi-tu ~/tu-dien] [--luc 2026-11-30T00:00:00Z] [--khong-e5] [--thu-muc-nguon <thư mục>] [--thu-muc-ra <thư mục>]
//     --lam-moi-tu: chép phần của chương từ ~/tu-dien/{ten-khac-gpu,ket-qua}.jsonl (dây chuyền .131) vào
//                   data/thuc-the/nguon/<ch>.*.jsonl rồi mới dựng. Không có cờ này thì dựng từ bản chụp trong repo.
//     --thu-muc-nguon: đọc nguồn ten-thi-truong-*.json, ten-tb-tchq-*.jsonl… từ thư mục chỉ định (mặc định data/thuc-the/nguon).
//     --thu-muc-ra: ghi <ch>.jsonl và <ch>.e5.json ra thư mục chỉ định, không đụng tệp kho.
// Ra: data/thuc-the/<ch>.jsonl (mỗi dòng một thực thể) + tóm tắt số đếm ra stdout. Cổng kiểm hỏng thì thoát mã 1.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dungChiMucE5 } from './dung-chi-muc-e5.mjs';
import { buVet, TEP_SOAT } from './soat-loai-tru.mjs';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const g = require(path.join(REPO, 'lib', 'tri-thuc', 'ghim-toa-do.js'));
const cm = require(path.join(REPO, 'lib', 'tri-thuc', 'chi-muc.js'));

const thamSo = (ten, mac) => { const i = process.argv.indexOf(ten); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : mac; };
function docThuMucRa(argv) {
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--thu-muc-ra') {
      const giaTri = argv[i + 1];
      if (!giaTri || giaTri.startsWith('--')) {
        console.error('LOI_THAM_SO: thieu duong dan cho --thu-muc-ra');
        process.exit(1);
      }
      return giaTri;
    }
    if (a.startsWith('--thu-muc-ra=')) {
      const giaTri = a.slice('--thu-muc-ra='.length);
      if (!giaTri) {
        console.error('LOI_THAM_SO: thieu duong dan cho --thu-muc-ra=');
        process.exit(1);
      }
      return giaTri;
    }
  }
  return null;
}
const CHUONG = String(thamSo('--chuong', '39')).padStart(2, '0');
const LAM_MOI = thamSo('--lam-moi-tu', null);
// --khong-e5: không dựng chỉ mục vector e5 (Ch.84/85: chỉ mục ~10 MB/chương không lưu vào git khi cờ tìm nghĩa đang tắt).
const KHONG_E5 = process.argv.includes('--khong-e5');
const LUC_EP = thamSo('--luc', null);
const THU_MUC_RA = docThuMucRa(process.argv);

const LUAT = path.join(REPO, 'data', 'luat-goc');
const KHO_THUC_THE_DIR = path.join(REPO, 'data', 'thuc-the');
// --thu-muc-nguon: đọc nguồn từ thư mục khác (bộ kiểm dựng kho nhỏ trong thư mục tạm). Mặc định là nguồn của kho.
const NGUON_DIR = path.resolve(thamSo('--thu-muc-nguon', path.join(KHO_THUC_THE_DIR, 'nguon')));
const RA_DIR = THU_MUC_RA ? path.resolve(THU_MUC_RA) : KHO_THUC_THE_DIR;
const TEP_GPU = path.join(NGUON_DIR, `${CHUONG}.ten-khac-gpu.jsonl`);
const TEP_KQ = path.join(NGUON_DIR, `${CHUONG}.ket-qua.jsonl`);
const TEP_TEN_KHAC = path.join(REPO, 'data', 'ho-so-ma', 'doc-mot-lan', CHUONG, 'ten-khac.jsonl');
// #2987: tên bổ trợ đúc từ thông báo phân loại nửa DUC (scripts/tri-thuc/duc-ten-tb-tchq.mjs). Không có tệp thì không gắn gì.
const TEP_TEN_TB = path.join(NGUON_DIR, `ten-tb-tchq-${CHUONG}.jsonl`);
const TEP_RA = path.join(RA_DIR, `${CHUONG}.jsonl`);

// ---------- tiện ích ----------
function docJsonl(tep) {
  if (!fs.existsSync(tep)) return [];
  const ra = [];
  for (const d of fs.readFileSync(tep, 'utf8').split('\n')) { if (!d) continue; try { ra.push(JSON.parse(d)); } catch { /* bỏ dòng hỏng */ } }
  return ra;
}
// Giống hệt chuan() của ~/tu-dien/di.py: id thực thể = <nút>#<chuan(tên)[:40]>, để nối được với ket-qua/ten-khac-gpu.
const chuan = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
// Chuẩn để SO TÊN (ghép WCO↔VN, khử trùng tên khác): như chuan() và bỏ ngoặc kép.
const chuanKhop = (s) => chuan(String(s ?? '').replace(/[“”„‟"«»]/g, ' '));
const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const thoatLinh = (s) => String(s).trim().split(/\s+/).map(thoat).join('\\s+');
const soTu = (s) => (String(s).match(/\p{L}+/gu) || []).length;
const LOP_KHO = { bieu: 'LUAT', chuong: 'LUAT', phan: 'LUAT', gir: 'LUAT', pn: 'HUONG_DAN', nhom: 'HUONG_DAN', sen: 'HUONG_DAN', wco: 'HUONG_DAN' };
const lopKho = (id) => LOP_KHO[String(id).split(':')[0]] || 'HUONG_DAN';
const THU_LOP = { LUAT: 0, HUONG_DAN: 1, BO_TRO: 2 };
function ngonCua(s) { // nhãn ngôn ngữ cho tên khác lấy từ tầng tên khác theo mã (tầng đó không ghi ngôn ngữ)
  if (/[㐀-鿿]/u.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(s)) return 'vi';
  return 'en';
}
const luocLuc = (s) => (s && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s.replace(' ', 'T') + 'Z' : s || null);

// ---------- 0. bản chụp đầu vào từ dây chuyền .131 (tuỳ chọn) ----------
const chuongCuaId = (id) => { const m = /^(?:nhom|wco):(\d{2})/.exec(String(id)); return m ? m[1] : null; };
function lamMoi(dir) {
  const gpu = new Map(); const kq = new Map();
  for (const o of docJsonl(path.join(dir, 'ten-khac-gpu.jsonl'))) if (o.id && chuongCuaId(o.id) === CHUONG && o.hopKhuon === true) gpu.set(o.id, o); // dòng sau đè dòng trước
  for (const o of docJsonl(path.join(dir, 'ket-qua.jsonl'))) if (o.id && chuongCuaId(o.id) === CHUONG && o.ketQua !== 'LOI_GOI') kq.set(o.id, o);
  fs.mkdirSync(NGUON_DIR, { recursive: true });
  const ghi = (tep, m) => fs.writeFileSync(tep, [...m.keys()].sort().map((k) => JSON.stringify(m.get(k)) + '\n').join(''));
  ghi(TEP_GPU, gpu); ghi(TEP_KQ, kq);
  return { tenKhacGpu: gpu.size, ketQua: kq.size };
}
const banChup = LAM_MOI ? lamMoi(LAM_MOI.replace(/^~(?=\/)/, process.env.HOME || '~')) : null;

// ---------- 1. nạp luật ----------
const K = g.nap(); // van: nút -> nguyên văn (NFC); cau: id câu -> {nut, tu, den}; cauTheoNut
const BIEU = new Map(docJsonl(path.join(LUAT, 'bieu.jsonl')).map((o) => [o.id, o]));
const TAX_98 = CHUONG === '98' && fs.existsSync(path.join(REPO, 'data', 'tax.json'))
  ? JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'tax.json'), 'utf8'))
  : null;
const CON_DAN = new Map(); // id câu -> các câu "dẫn" từ nó (mục con liệt kê sau "chẳng hạn như:"), theo bảng M-31
for (const tep of ['nhom.jsonl', 'wco.jsonl']) {
  for (const o of docJsonl(path.join(LUAT, 'cau', tep))) {
    if (!o.dan) continue;
    if (!CON_DAN.has(o.dan)) CON_DAN.set(o.dan, []);
    CON_DAN.get(o.dan).push(o.id);
  }
}
const cauCuaNut = (nut) => [...(K.cauTheoNut.get(nut) || [])].sort((a, b) => K.cau.get(a).tu - K.cau.get(b).tu);
function keoCon(ids) {
  const ra = [...ids]; const da = new Set(ids);
  for (let i = 0; i < ra.length; i++) for (const c of CON_DAN.get(ra[i]) || []) if (!da.has(c)) { da.add(c); ra.push(c); }
  return ra;
}
const loi = [];

// ---------- 2. thực thể từ chú giải chi tiết: mục "(n) Tên; Tên; ..." ----------
// Quy tắc tách giữ đúng di.py (để id nối được), sửa một chỗ: không cắt ở dấu chấm nằm giữa hai chữ số ("nhóm 39.14").
const RE_MUC = /^\((\d+)\)\s*([^\n]+)/u;
const RE_CAT = /:|\.(?!\d)|(?<!\d)\./u;
const RE_CAT_DIPY = /[.:]/u;
const boCanh = (s) => s.replace(/^[ ;,]+|[ ;,]+$/g, '');
const RE_HOAC = /\(\s*hoặc\s+["“”]?([^"“”()]+?)["“”]?\s*\)/gu;

// Quy tắc tên THỨ HAI (bước 4b): mục "(n)" mà đầu mục là đoạn mô tả dài -> lấy các món được KỂ TÊN sau từ dẫn
// ("ví dụ,", "chẳng hạn như", "kể cả", "bao gồm", "cụ thể như", "như") nằm trong CÂU ĐẦU của mục, ngoài ngoặc, tới dấu "." đầu tiên.
// Lọc bỏ các ngữ cảnh không phải tên hàng của nhóm (vật liệu/thành phần, so sánh "giống/tương tự/bóng như",
// đối tượng bị đo/thử/cân chỉnh, công trình/ứng dụng, mệnh đề/hư từ), gọt dấu ":" hai đầu.
const RE_TU_DAN = /(?<!\p{L})(ví dụ(?:\s+như\s*[,:]?|\s*[,:])|thí dụ(?:\s+như\s*[,:]?|\s*[,:])|chẳng hạn như\s*[,:]?|kể cả|bao gồm\s*[,:]?|cụ thể như\s*[,:]?|như)(?!\p{L})/giu;
const RE_SO_SANH_NHU = /(?:sử dụng|dùng|được|làm|coi|giống|cũng|tương tự|biết|biết đến|gọi|miêu tả|mô tả|hoạt động|thiết kế|xem|trình bày|đóng gói|bán lẻ|gần|hầu|chỉ|điều chế|sản xuất|tạo ra|chế biến|thu hồi|phân loại|thương mại|chủ yếu|gắn|kết nối|xây dựng|bóng|sáng bóng|kiểu|,)\s*$/iu;
const RE_SAU_NHU_LOAI = /^\s*(?:vậy|thế|thể|sau|trên|đã|đây|trong|khi|với|một\b|sự\b|mong muốn\b|định nghĩa\b)(?![\p{L}\p{N}])/iu;
const RE_TRUOC_KHONG_PHAI_HANG = /(?:^|[\s,(;])(?:các\s+|những\s+|một\s+số\s+|nhiều\s+|một\s+)?(?:thành phần(?:\s+khác)?|nguyên liệu(?:\s+thô)?|vật liệu(?:\s+khác|\s+tạo\s+[\p{L}\s]{1,20})?|chất liệu|phụ gia(?:\s+[\p{L}-]+){0,3}|chất kết dính|chất mang|chất pha loãng|chất làm đặc|chất ổn định|chất tạo màu|chất tạo màng|chất thay thế(?:\s+[\p{L}-]+){0,4}|chất màu(?:\s+[\p{L}-]+){0,4}|tác nhân(?:\s+[\p{L}-]+){0,3}|dung môi(?:\s+hữu cơ)?|loại khí|các loại khí|chất khí|chất lỏng(?:\s+thích hợp)?|chất dinh dưỡng(?:\s+["“”\p{L}-]+){0,3}|chất(?:\s+khác|\s+không phải(?:\s+là)?\s+[\p{L}\s]{1,25})?|nguyên tố(?:\s+[\p{L}-]+){0,2}|tham số(?:\s+tổng hợp)?|phương pháp(?:\s+vật lý)?(?:\s+nhất định)?|quá trình(?:\s+[\p{L}-]+){0,3}|quy trình(?:\s+[\p{L}-]+){0,3}|công trình|ứng dụng|mục đích(?:\s+[\p{L}-]+){0,3}|cách(?:\s+khác)?|thao tác|bước|công đoạn|hàng hoá(?:\s+[\p{L}-]+){0,3}|sản phẩm dễ vỡ|bộ phận cơ khí|sản phẩm phụ|hỗn hợp|chỉ định)\s*$/iu;
const RE_HANH_DONG_TAC_DONG = /(?:để\s+(?:đo|thử|cân chỉnh|kiểm tra|chuyên chở|chở|lưu trữ|cất giữ|bảo quản|cố định|tạo hương|làm nền|truyền)|đối với|chuyên chở|chở|dùng trong|sử dụng trong|trong môi trường|trong quá trình|trên cơ sở|làm từ|phủ|tráng|nhồi|tẩm|chứa|bao gồm|gồm|có chứa)\s+[^.;:]{0,70}$/iu;
const RE_MANH_LOAI_DAU = /^(?:được|bị|sẽ|đã|đang|có thể|không thể|phải|nên|cần|xảy ra|làm cho|tạo ra|thu được|sản xuất|chế tạo|sử dụng|dùng|lắp|gắn|đặt|nằm|lấy ra|cung cấp|vẽ|chưa được|chưa|gồm|bao gồm|chứa|có chứa|có|không có|không phải|trừ|ngoại trừ|kể cả|ví dụ|chẳng hạn|thí dụ|như|cũng như|giống như|tương tự|là|tức là|mà|vì|do|bởi|bằng|qua|với|theo|nhờ|từ|trong|ngoài|trên|dưới|giữa|sau|trước|khi|nếu|tuy nhiên|nhưng|mặc dù|dù là|cùng|đồng thời|thường|đôi khi|chủ yếu|đặc biệt|nhất là|hoặc|và|vậy|thế|chúng|nó|ở|tại|cho|để|đến|tới|về|vào|ra|lên|xuống|nhiều|một số|một lượng|dựa trên|dựa vào|loại được|các loại khác|loại khác|khác|cách sử dụng|hội hè|v\.?v\.?|vv)(?![\p{L}\p{N}])/iu;
const RE_MANH_CHUA_LOAI = /\b(?:(?:nhóm|chương|phân nhóm|mục|chú giải)\s+(?:\d+|này|đó|tổng quát|khác)|được mô tả|nêu trên|nêu ở|dưới đây|để sử dụng|để làm|bằng cách|khi sử dụng|thích hợp để|có thể nhận biết|cung cấp cho|được tạo ra|gắn cán|kim loại cơ bản|giống như vậy)\b/iu;
const RE_CAT_DUOI_DANH_SACH = /^(?:thường được sử dụng|trong nhiều ứng dụng|chúng có thể|các tay cầm và lưỡi|lưỡi của những|chúng có hoặc không|bao gồm các sản phẩm|nguyên tố phân bón|chất không phải|nhóm này)\b|\b(?:có thể được làm|có thể gắn cán)\b/iu;
function ngoacCanBang(s) {
  let d = 0;
  for (const ch of s) {
    if (ch === '(') d++;
    else if (ch === ')') { d--; if (d < 0) return false; }
  }
  return d === 0;
}
function doSau(van) { const s = new Array(van.length + 1); let d = 0; for (let i = 0; i < van.length; i++) { s[i] = d; if (van[i] === '(') d++; else if (van[i] === ')') d = Math.max(0, d - 1); } s[van.length] = d; return s; }
function tachLietKe(nut, van) {
  const cau0 = cauCuaNut(nut)[0]; if (!cau0) return [];
  const { tu: c0, den: c1 } = K.cau.get(cau0);
  const sau = doSau(van);
  let bd = -1;
  for (const m of van.slice(c0, c1).matchAll(RE_TU_DAN)) {
    const i = c0 + m.index; if (sau[i]) continue;
    const rawTruoc = van.slice(c0, i);
    const truocSach = rawTruoc.replace(/\([^()]*\)/g, ' ').replace(/[\s,;:]+$/u, '');
    const sauMatch = van.slice(i + m[0].length);
    if (/^như$/iu.test(m[1])) {
      if (RE_SO_SANH_NHU.test(rawTruoc)) continue;
      if (RE_SAU_NHU_LOAI.test(sauMatch)) continue;
    }
    if (RE_TRUOC_KHONG_PHAI_HANG.test(truocSach)) continue;
    const menhDeTruoc = truocSach.split(/[;]/).pop();
    if (/^(?:bao gồm|kể cả)$/iu.test(m[1].trim()) && /^\s*(?:một|hai|ba|nhiều|chủ yếu|các thành phần|các bước|sản phẩm phụ|những sản phẩm phụ)/iu.test(sauMatch)) continue;
    if (!/^(?:ví dụ|thí dụ|chẳng hạn)/iu.test(m[1]) && RE_HANH_DONG_TAC_DONG.test(menhDeTruoc) && !/\b(?:sản phẩm khác|hàng may mặc|đồ phụ trợ|bộ phận của|đồ dùng|mặt hàng|dụng cụ|thiết bị|đồ vật)\b/iu.test(menhDeTruoc)) continue;
    if (/^(?:ví dụ|thí dụ)/iu.test(m[1]) && /(?:cân chỉnh các bộ phận|thay thế|sử dụng|dùng|để đo|đối với|truyền chuyển động|phương pháp|quá trình|ứng dụng|chứa các phụ gia)\s*[^.;]*$/iu.test(menhDeTruoc)
      && !/\b(?:hàng may mặc|đồ phụ trợ may mặc|sản phẩm|bộ đồ|đồ dùng|dụng cụ|vũ khí|đạn|muối|hợp chất|chế phẩm|chất|chiết xuất|cây|đồ trang trí|mặt hàng|phụ kiện|túi|thiết bị|máy)\b[^.;]{0,30}$/iu.test(menhDeTruoc)) continue;

    let offset = i + m[0].length;
    if (/^như$/iu.test(m[1])) {
      const laM = /^\s*là(?![\p{L}\p{N}])\s*:?\s*/iu.exec(van.slice(offset));
      if (laM) offset += laM[0].length;
    }
    bd = offset;
    break;
  }
  if (bd < 0) return [];
  let kt = van.length;
  for (let i = bd; i < van.length; i++) if (van[i] === '.' && !sau[i] && !(/\d/.test(van[i - 1] || '') && /\d/.test(van[i + 1] || ''))) { kt = i; break; }
  const doan = []; let a = bd;
  for (let i = bd; i <= kt; i++) {
    const c = van[i];
    if (i === kt || (!sau[i] && (c === ';' || (c === ',' && !(/\d/.test(van[i - 1] || '') && /\d/.test(van[i + 1] || '')))))) { doan.push([a, i]); a = i + 1; }
  }
  const ra = [];
  const them = (x, y) => {
    while (x < y && /[\s;,:]/u.test(van[x])) x++;
    const dau = /^(?:và|hoặc)\s+/u.exec(van.slice(x, y)); if (dau) x += dau[0].length;
    while (x < y && /[\s;,:]/u.test(van[x])) x++;
    while (y > x && /[\s;,:]/u.test(van[y - 1])) y--;
    if (y > x + 2 && /\s+v$/iu.test(van.slice(x, y))) y -= 2;
    while (y > x && /[\s;,:…]/u.test(van[y - 1])) y--;
    const ten = van.slice(x, y);
    if (ten.length < 3 || ten.length > 90 || soTu(ten) < 1) return;
    if (!ngoacCanBang(ten)) return;
    if (RE_MANH_LOAI_DAU.test(ten) || RE_MANH_CHUA_LOAI.test(ten)) return;
    if (/^\d+(?:\s+(?:hoặc|và|đến)\s+\d+)?$/iu.test(ten)) return;
    if (/^["“”]|["“”]$/.test(ten) && (ten.match(/["“”]/g) || []).length % 2 === 1) return;
    ra.push({ ten, tu: x, den: y });
  };
  for (const [x, y] of doan) {
    const manh = van.slice(x, y).trim().replace(/^(?:hoặc|và)\s+/iu, '');
    if (RE_CAT_DUOI_DANH_SACH.test(manh)) break;
    const vaO = []; for (const m of van.slice(x, y).matchAll(/\s+và\s+/gu)) if (!sau[x + m.index]) vaO.push([x + m.index, x + m.index + m[0].length]);
    const ve = []; let p = x; for (const [u, v] of vaO) { ve.push([p, u]); p = v; } ve.push([p, y]);
    if (vaO.length && ve.every(([u, v]) => soTu(van.slice(u, v)) >= 3)) for (const [u, v] of ve) them(u, v); else them(x, y);
  }
  return ra;
}

const vn = []; const mucBoQua = []; const idDiPy = new Set(); let soMuc = 0;
for (const [nut, van] of K.van) {
  const m = /^nhom:(\d{4}):ct:(\d+)$/.exec(nut);
  if (!m || m[1].slice(0, 2) !== CHUONG) continue;
  const mm = RE_MUC.exec(van);
  if (!mm) continue;
  soMuc++;
  for (const p of mm[2].split(RE_CAT_DIPY)[0].split(';').map(boCanh)) if (p.length >= 3 && p.length <= 90) idDiPy.add(`${nut}#${chuan(p).slice(0, 40)}`);
  const dau = (() => { const c = RE_CAT.exec(mm[2]); return c ? mm[2].slice(0, c.index) : mm[2]; })();
  const manh = dau.split(';').map(boCanh).filter(Boolean);
  const dung = manh.filter((p) => p.length >= 3 && p.length <= 90);
  const heading = m[1];
  if (!dung.length) {
    const lk = tachLietKe(nut, van);
    if (!lk.length) { mucBoQua.push({ nut, lyDo: manh.length ? 'TEN_DAI_HON_90_KHONG_CO_LIET_KE' : 'KHONG_TACH_DUOC_TEN', dau: dau.slice(0, 90) }); continue; }
    const dinhNghia = keoCon(cauCuaNut(nut)); // cả đoạn mục: câu đầu là loại hàng và điều kiện (ví dụ "sản xuất bằng cách may hoặc hàn kín các tấm plastic")
    lk.forEach(({ ten, tu, den }, thu) => {
      if (!g.ghim(nut, ten).ok) { loi.push(`ten liet ke khong ghim duoc ${nut} ${ten}`); return; }
      const cauTen = cauCuaNut(nut).filter((c) => K.cau.get(c).tu < den && K.cau.get(c).den > tu);
      vn.push({
        id: `${nut}#${chuan(ten).slice(0, 40)}`, ten, ngon: 'vi', nguon: nut, quyTacTen: 'LIET_KE_SAU_TU_DAN',
        dinhNghia, thuoc: [{ nut: `bieu:${heading}`, cau: cauTen[0], dieuKien: null, theo: 'CHU_GIAI_NHOM' }],
        tenKhac: [], chot: null,
        _heading: heading, _khoa: [heading, +m[2], 100 + thu],
      });
    });
    continue;
  }
  dung.forEach((ph, thu) => {
    const r = g.ghim(nut, ph);
    if (!r.ok) { loi.push(`ten khong ghim duoc ${nut} ${ph}`); return; }
    const cauTen = r.cau;
    const dinhNghia = keoCon(manh.length === 1 ? cauCuaNut(nut) : cauTen);
    const tenKhac = [];
    for (const a of ph.matchAll(RE_HOAC)) tenKhac.push({ ten: a[1].trim(), ngon: 'vi', lop: lopKho(nut), nguon: cauTen[0] });
    vn.push({
      id: `${nut}#${chuan(ph).slice(0, 40)}`, ten: ph, ngon: 'vi', nguon: nut, quyTacTen: 'DAU_MUC',
      dinhNghia, thuoc: [{ nut: `bieu:${heading}`, cau: cauTen[0], dieuKien: null, theo: 'CHU_GIAI_NHOM' }],
      tenKhac, chot: null,
      _heading: heading, _khoa: [heading, +m[2], thu],
    });
  });
}

// ---------- 3. thực thể từ ý kiến WCO: mệnh đề đầu (tiếng Anh) + "also known as “X”" ----------
const RE_AKA = /(?:also known as|commonly known as|commonly referred to as|commonly called)\s+[“"‘']\s*([^”"’'“]{2,60}?)\s*[”"’'“]/giu;
const RE_CAU_PHU = /^\s*(?:adoption\b|application of girs|_?see also)/iu;
function tenWco(id, van) {
  const so = id.split(':')[2];
  const m = new RegExp(`^[^\\n]{0,8}?(?<!\\d)${so}\\.\\s+`, 'u').exec(van);
  const bd = m ? m[0].length : Math.max(0, van.search(/[\p{L}“"]/u));
  let sau = 0;
  for (let i = bd; i < van.length; i++) {
    const c = van[i]; const ke = van[i + 1];
    if (c === '(') { sau++; continue; }
    if (c === ')') { sau = Math.max(0, sau - 1); continue; }
    if (c === '\n') return van.slice(bd, i).trim();
    if (sau) continue;
    const cat = c === ';' || c === ':' || (c === ',' && !/\d/.test(ke || '')) || (c === '.' && (ke === undefined || /\s/.test(ke)));
    if (cat) { const ung = van.slice(bd, i).trim(); if (soTu(ung) >= 2) return ung; }
  }
  return van.slice(bd).trim();
}
const wco = [];
for (const [nut, van] of K.van) {
  const m = /^wco:(\d{6}):(\d+)$/.exec(nut);
  if (!m || m[1].slice(0, 2) !== CHUONG) continue;
  const ten = tenWco(nut, van);
  const r = g.ghim(nut, ten);
  if (!ten || !r.ok) { loi.push(`ten WCO khong ghim duoc ${nut} ${ten}`); continue; }
  const dinhNghia = cauCuaNut(nut).filter((c) => { const t = g.chu(c) || ''; return soTu(t) >= 2 && !RE_CAU_PHU.test(t); });
  const tenKhac = [];
  for (const a of van.matchAll(RE_AKA)) {
    const ra = g.ghim(nut, a[1]);
    if (ra.ok) tenKhac.push({ ten: a[1], ngon: 'en', lop: lopKho(nut), nguon: ra.cau[0] });
  }
  if (!BIEU.has(`bieu:${m[1]}`)) { loi.push(`WCO tro toi phan nhom khong co trong bieu: ${nut}`); continue; }
  wco.push({
    id: `${nut}#${chuan(ten).slice(0, 40)}`, ten, ngon: 'en', nguon: nut, quyTacTen: 'WCO_MENH_DE_DAU',
    dinhNghia, thuoc: [{ nut: `bieu:${m[1]}`, cau: r.cau[0], dieuKien: null, theo: 'WCO' }],
    tenKhac, chot: null,
    _heading: m[1].slice(0, 4), _khoa: [m[1].slice(0, 4), 1e6 + Number(m[1].slice(4)) * 1000 + Number(m[2]), 0],
  });
}

// ---------- 4. tên khác do Gemma (máy GPU nhà) đề xuất: BO_TRO, chỉ làm cửa vào ----------
const GPU = new Map(docJsonl(TEP_GPU).filter((o) => o.hopKhuon === true).map((o) => [o.id, o]));
function themTen(tt, x) { // khử trùng theo (tên chuẩn, lớp): giữ cùng một tên ở hai lớp để thấy hai nguồn độc lập
  const k = chuanKhop(x.ten);
  if (!k || (k === chuanKhop(tt.ten))) return false;
  if (tt.tenKhac.some((y) => chuanKhop(y.ten) === k && y.lop === x.lop)) return false;
  tt.tenKhac.push(x); return true;
}
for (const tt of vn) {
  const o = GPU.get(tt.id); if (!o || !o.tenKhac) continue;
  for (const ngon of ['vi', 'en', 'zh']) for (const t of o.tenKhac[ngon] || []) themTen(tt, { ten: String(t).normalize('NFC').trim(), ngon, lop: 'BO_TRO', nguon: 'gemma-de-xuat' });
}

// ---------- 5. ghép WCO ↔ chú giải: chỉ khi cùng nhóm 4 số VÀ có một tên trùng hẳn (không phân biệt hoa thường) ----------
const tapTen = (tt) => new Set([tt.ten, ...tt.tenKhac.map((x) => x.ten)].map(chuanKhop));
const cap = [];
for (const v of vn) {
  const tv = tapTen(v);
  for (const w of wco) {
    if (w._heading !== v._heading) continue;
    const trung = [...tapTen(w)].filter((k) => tv.has(k));
    if (trung.length) cap.push({ v, w, trung });
  }
}
const demV = new Map(); const demW = new Map();
for (const c of cap) { demV.set(c.v.id, (demV.get(c.v.id) || 0) + 1); demW.set(c.w.id, (demW.get(c.w.id) || 0) + 1); }
const daGhep = new Set(); const ghepMoHo = [];
for (const c of cap) {
  if (demV.get(c.v.id) !== 1 || demW.get(c.w.id) !== 1) { ghepMoHo.push({ vn: c.v.id, wco: c.w.id, trung: c.trung }); continue; } // mơ hồ: không đoán
  const { v, w } = c;
  themTen(v, { ten: w.ten, ngon: 'en', lop: lopKho(w.nguon), nguon: w.thuoc[0].cau });
  for (const x of w.tenKhac) themTen(v, x);
  for (const id of w.dinhNghia) if (!v.dinhNghia.includes(id)) v.dinhNghia.push(id);
  v.thuoc.push(...w.thuoc);
  const nguonTrung = c.trung.map((k) => ({ ten: k, nguon: [...new Set([...v.tenKhac, ...w.tenKhac].filter((x) => chuanKhop(x.ten) === k).map((x) => x.nguon))] }));
  v.ghep = [{ id: w.id, nguon: w.nguon, theo: 'CUNG_NHOM_TRUNG_TEN', tenTrung: nguonTrung }];
  daGhep.add(w.id);
}

// ---------- 6. chốt mã: chỉ nhận CHOT_* có MỌI câu trích ghim được ----------
const KQ = new Map(docJsonl(TEP_KQ).map((o) => [o.id, o]));
const TK = new Map(docJsonl(TEP_TEN_KHAC).filter((o) => o.kiemDuyet === 'DA_DUYET').map((o) => [o.ma, o]));
const chotBiLoai = []; let bacKhongTrich = 0;
const ungVien = [];
for (const tt of vn) {
  const o = KQ.get(tt.id);
  if (!o || !String(o.ketQua).startsWith('CHOT')) continue;
  const capSo = Number(String(o.ketQua).split('_')[1]);
  const vet = []; const hong = [];
  for (const b of o.vet || []) {
    const trich = [];
    for (const t of b.trich || []) {
      const r = g.ghim(t.id, t.cau); // id "en:<mã>" ghim vào tên tiếng Anh chính thức của biểu (LUAT_EN)
      if (r.ok) trich.push({ id: t.id, cau: t.cau, nut: r.nut, tu: r.tu, den: r.den, ...(r.lop ? { lop: r.lop } : {}) });
      else hong.push({ id: t.id, lyDo: r.lyDo, cau: String(t.cau ?? '').slice(0, 80) });
    }
    if (!trich.length && !(b.trich || []).length) bacKhongTrich++;
    vet.push({ bac: b.bac, chon: b.chon, trich });
  }
  if (!BIEU.has(`bieu:${o.ma}`)) hong.push({ id: `bieu:${o.ma}`, lyDo: 'MA_KHONG_CO_TRONG_BIEU' });
  if (String(o.ma).length !== capSo) hong.push({ id: `bieu:${o.ma}`, lyDo: 'CAP_KHONG_KHOP_DO_DAI_MA' });
  ungVien.push({ tt, o, capSo, hong, chot: { ma: o.ma, cap: capSo, moHinh: o.moHinh ?? null, kiemCheo: o.kiemCheo ?? null, vet, luc: luocLuc(o.luc) } });
}
// Kiểm chéo cùng nguồn (bước 4b): các thực thể tách từ CÙNG một mục "(n)" mà MiniMax chốt ra mã 8 số KHÁC nhau
// thì không chốt ai cả, chờ mô hình mạnh soát (xét cả ứng viên bị loại vì trích: lệch vẫn là lệch).
const lechCap = [];
for (let i = 0; i < ungVien.length; i++) for (let j = i + 1; j < ungVien.length; j++) {
  const a = ungVien[i]; const b = ungVien[j];
  if (a.tt.nguon !== b.tt.nguon || a.capSo !== 8 || b.capSo !== 8 || a.o.ma === b.o.ma) continue;
  (a.lech ||= []).push(b.tt.id); (b.lech ||= []).push(a.tt.id);
  lechCap.push([`${a.tt.id} -> ${a.o.ma}`, `${b.tt.id} -> ${b.o.ma}`]);
}
for (const u of ungVien) {
  const { tt, o } = u;
  const lyDo = [...(u.hong.length ? ['TRICH_KHONG_GHIM'] : []), ...(u.lech ? ['LECH_CUNG_MUC'] : [])];
  if (lyDo.length) {
    tt.chotBiLoai = { ketQua: o.ketQua, ma: o.ma, moHinh: o.moHinh ?? null, lyDo, trichHong: u.hong, ...(u.lech && !u.hong.length ? { ungVien: u.chot } : {}) };
    if (u.lech) tt.lechCungMuc = u.lech;
    chotBiLoai.push({ id: tt.id, ketQua: o.ketQua, ma: o.ma, lyDo, trichHong: u.hong, ...(u.lech ? { lechCungMuc: u.lech } : {}) });
    continue;
  }
  tt.chot = u.chot;

  // Tầng tên khác theo mã (doc-mot-lan): chỉ gắn khi mã đã chốt là DÒNG CÓ TÊN (không phải "Loại khác"),
  // vì tên của dòng "Loại khác" là tên của cả rổ, không phải tên của thực thể. Nhãn BO_TRO, giữ canCu.
  const dong = BIEU.get(`bieu:${o.ma}`);
  const chuDong = String(dong?.nguyenVan || '').replace(/^[\s-]+/u, '');
  const tk = TK.get(`bieu:${o.ma}`);
  if (tk && !/^(loại khác|other)\b/iu.test(chuDong)) {
    for (const x of tk.tenKhac || []) themTen(tt, { ten: String(x.ten).normalize('NFC').trim(), ngon: ngonCua(x.ten), lop: 'BO_TRO', nguon: `ten-khac:bieu:${o.ma}`, canCu: x.canCu ?? null });
  }
}

// ---------- 6b. thực thể NÚT: mỗi dòng 8 số của chương là một thực thể (hồ sơ đọc một lần, ADR-0013 §4) ----------
// Mỗi dòng 8 số của biểu đã có câu luật (bieu:<mã>#1) nên được làm thực thể, kể cả dòng "Loại khác".
//   - ten = đường cha NGUYÊN VĂN từ nhóm 4 số tới dòng, mỗi đoạn là chữ của một nút biểu (bỏ gạch đầu dòng và ":" cuối),
//     nối bằng " > " (dấu không phải chữ nên không khớp cụm xuyên hai đoạn). "Loại khác" không bao giờ đứng trơ trọi.
//     duongCha ghi các nút làm nên tên; cổng 9 ghim lại từng đoạn.
//   - thuoc trỏ chính dòng đó, câu luật là câu của dòng; dinhNghia = canCu của hồ sơ đọc một lần (<CH>NN.json, ma8[].canCu,
//     chỉ câu luật ghim được), thiếu thì là các câu của đường cha.
//   - tenKhac lấy từ ten-khac.jsonl đã duyệt (cùng tệp bước 6 dùng): tên nằm NGUYÊN VĂN trong câu canCu của nó thì mang lớp
//     của kho câu đó, nguon = câu (như tên "hoặc"/"also known as"); còn lại BO_TRO, nguon "ten-khac:<mã>", giữ canCu.
//     Tên đã có ở thực thể CHỐT về đúng dòng này (bước 6 gắn) thì không lặp: tên đó đã dẫn tới dòng qua thực thể có chốt,
//     lặp ở thực thể nút chỉ làm thực thể nút (không chốt) đứng trước và che kết luận của thực thể chốt.
//   - KHÔNG đặt chot: khuôn chot (bước 6) đòi kết quả CHOT_* có kiemCheo hai hướng (huongA/huongB); hồ sơ đọc một lần chỉ ghi
//     ĐÚNG / CHƯA ĐỦ DỮ KIỆN của một lượt đọc từ trên xuống, không có hướng thứ hai. Kết quả đó giữ ở docMotLan.ketQua.
const DIR_DML = path.dirname(TEP_TEN_KHAC);
const DML = new Map(); // mã dòng -> bản ghi ma8 của hồ sơ đọc một lần
if (fs.existsSync(DIR_DML)) {
  for (const f of fs.readdirSync(DIR_DML).filter((x) => new RegExp(`^${CHUONG}\\d{2}\\.json$`).test(x)).sort()) {
    let o; try { o = JSON.parse(fs.readFileSync(path.join(DIR_DML, f), 'utf8')); } catch { loi.push(`doc-mot-lan hong ${f}`); continue; }
    for (const m of o.ma8 || []) if (m && m.ma) DML.set(m.ma, { ...m, _tep: f });
  }
}
const doanTen = (nut) => String(K.van.get(nut) ?? BIEU.get(nut)?.nguyenVan ?? '').normalize('NFC').replace(/^[\s\-–]+/u, '').replace(/[\s:]+$/u, '').trim();
const RE_DONG = new RegExp(`^bieu:${CHUONG}\\d{6}$`);
const tenCuaChot = new Map(); // mã dòng -> tên (chuẩn) của các thực thể đã chốt về dòng đó
for (const tt of vn) if (tt.chot && tt.chot.cap === 8) {
  const k = `bieu:${tt.chot.ma}`; if (!tenCuaChot.has(k)) tenCuaChot.set(k, new Set());
  for (const x of [{ ten: tt.ten }, ...tt.tenKhac]) tenCuaChot.get(k).add(chuanKhop(x.ten));
}
const nutBieu = [];
// Tên bổ trợ từ thông báo phân loại (#2987): mã dòng -> các tên. Thông báo đã kết luận mặt hàng thuộc đúng dòng này nên tên
// được gắn vào thực thể nút của dòng (kể cả dòng "Loại khác"), lớp BO_TRO, nguon "tb-tchq:<số>", canCu là nút tb: nếu có.
// Không đặt chot, không thêm thuoc, không đụng dinhNghia: tên chỉ là cửa vào, va chạm với chữ luật do bước 7b gắn cờ.
const TB_TEN = new Map();
for (const o of docJsonl(TEP_TEN_TB)) { if (!o || !o.ma || !o.ten) continue; if (!TB_TEN.has(o.ma)) TB_TEN.set(o.ma, []); TB_TEN.get(o.ma).push(o); }
const demNut = { dong: 0, coDocMotLan: 0, dinhNghiaTuDocMotLan: 0, canCuBoQua: 0, tenKhac: 0, tenKhacNguyenVan: 0, tenKhacTrungThucTheChot: 0, docMotLanDung: 0, coMaTuongUng: 0, tenTbTchq: 0 };
function maTuongUngCua(id, dong) {
  const tuBieu = Array.isArray(dong.maTuongUng)
    ? dong.maTuongUng.map((x) => String(x || '').trim()).filter((x) => /^\d{4,8}$/.test(x) && !x.startsWith('98') && (x.length !== 8 || BIEU.has(`bieu:${x}`)))
    : [];
  if (tuBieu.length) return [...new Set(tuBieu)];
  if (CHUONG === '98' && TAX_98) {
    const t = TAX_98[id.slice(5)];
    const ma = String(t?.ma_tuong_ung || '').trim();
    if (
      t
      && String(t.vn ?? '').normalize('NFC').trim() === String(dong.nguyenVan ?? '').normalize('NFC').trim()
      && /^\d{4,8}$/.test(ma) && !ma.startsWith('98') && BIEU.has(`bieu:${ma}`)
    ) {
      return [ma];
    }
  }
  return null;
}
for (const [id, dong] of BIEU) {
  if (!RE_DONG.test(id) || dong.cap !== 'DONG') continue;
  demNut.dong++;
  const duong = []; for (let x = dong; x; x = BIEU.get(x.cha)) { duong.unshift(x.id); if (/^bieu:\d{4}$/.test(x.id)) break; }
  if (!/^bieu:\d{4}$/.test(duong[0])) { loi.push(`dong ${id} khong lan duoc toi nhom 4 so`); continue; }
  const doan = duong.map(doanTen);
  if (doan.some((s) => !s)) { loi.push(`dong ${id} co doan ten rong`); continue; }
  const cauDong = cauCuaNut(id);
  if (!cauDong.length) { loi.push(`dong ${id} khong co cau luat`); continue; }
  const m = DML.get(id);
  if (m) demNut.coDocMotLan++;
  const tuDml = [];
  for (const c of (m && m.canCu) || []) {
    if (K.cau.has(c.idCau) && g.ghim(c.idCau, c.trich).ok) { if (!tuDml.includes(c.idCau)) tuDml.push(c.idCau); } else demNut.canCuBoQua++;
  }
  if (tuDml.length) demNut.dinhNghiaTuDocMotLan++;
  const maTuongUng = CHUONG === '98' ? maTuongUngCua(id, dong) : null;
  if (maTuongUng) demNut.coMaTuongUng++;
  const tt = {
    id: `${id}#${chuan(doan[doan.length - 1]).slice(0, 40)}`, ten: doan.join(' > '), ngon: 'vi', nguon: id, quyTacTen: 'DONG_BIEU_DUONG_CHA',
    dinhNghia: tuDml.length ? tuDml : duong.flatMap(cauCuaNut),
    thuoc: [{ nut: id, cau: cauDong[0], dieuKien: null, theo: 'DONG_BIEU' }],
    tenKhac: [], chot: null, duongCha: duong,
    ...(maTuongUng ? { maTuongUng } : {}),
    docMotLan: m ? { ketQua: m.ketQua, tep: path.relative(REPO, path.join(DIR_DML, m._tep)).split(path.sep).join('/') } : null,
    _heading: id.slice(5, 9), _khoa: [id.slice(5, 9), 2e6 + Number(id.slice(9)), 0],
  };
  if (m && m.ketQua === 'ĐÚNG') demNut.docMotLanDung++;
  const daChot = tenCuaChot.get(id) || new Set();
  for (const x of (TK.get(id)?.tenKhac) || []) {
    const ten = String(x.ten ?? '').normalize('NFC').trim(); if (!ten) continue;
    if (daChot.has(chuanKhop(ten))) { demNut.tenKhacTrungThucTheChot++; continue; }
    const nguyenVan = Boolean(x.canCu && K.cau.has(x.canCu) && g.ghim(x.canCu, ten).ok);
    const ok = nguyenVan
      ? themTen(tt, { ten, ngon: ngonCua(ten), lop: lopKho(x.canCu), nguon: x.canCu })
      : themTen(tt, { ten, ngon: ngonCua(ten), lop: 'BO_TRO', nguon: `ten-khac:${id}`, canCu: x.canCu ?? null });
    if (ok) { demNut.tenKhac++; if (nguyenVan) demNut.tenKhacNguyenVan++; }
  }
  for (const x of TB_TEN.get(id) || []) {
    const ten = String(x.ten ?? '').normalize('NFC').trim(); if (!ten) continue;
    if (daChot.has(chuanKhop(ten))) continue;
    const so = Array.isArray(x.so) && x.so.length ? String(x.so[0]) : '';
    const canCu = Array.isArray(x.canCu) && x.canCu.length ? String(x.canCu[0]) : null;
    if (themTen(tt, { ten, ngon: ngonCua(ten), lop: 'BO_TRO', nguon: `tb-tchq:${so}`, canCu })) demNut.tenTbTchq++;
  }
  nutBieu.push(tt);
}

// ---------- 6c. thực thể TÊN THỊ TRƯỜNG: hai mô hình mạnh giải độc lập ra cùng mã 8 số (từ điển đồng thuận) ----------
// Nguồn: data/thuc-the/nguon/ten-thi-truong-<CH>.json (bản chụp ~/khoan-39/tu-dien-39.json, bỏ trường toKhai vì repo công khai).
//   Ch.84/85 (M-88, QT 01/12): 6 tệp nguồn là bản chụp ~/khoan-8485/nguon-6c do xuat_tu_dien.py xuất (không có mã tờ khai);
//   mục đồng thuận có "cach": "DONG_THUAN_TRONG_TAI_XAC_NHAN" (hai mô hình cùng chốt, khác tờ khai 4 số, trọng tài xác nhận mã đồng
//   thuận) giữ cach trong chot.kiemCheo để người soát và LLM thấy mã đã qua mô hình thứ ba;
//   mục "cach": "TB_TCHQ_XAC_NHAN" do scripts/tri-thuc/chay-dem-vong-hoc.mjs --ghi-thuc-the thêm: A là chuỗi đi bậc (Bước 0, phễu,
//   4 -> 6 -> 8, kiemVet), B là thông báo phân loại công khai kết luận cùng mã;
//   trọng tài xuất thêm đợt nào thì chép lại 6 tệp rồi dựng lại --chuong 84 và --chuong 85. Tên cần hỏi DUNG_HOI mà vet rỗng
//   (hai mô hình cùng hỏi nhưng lệch nhóm ngay bậc 4) bị bỏ qua có lý do DUNG_HOI_KHONG_CO_VET: không có nút chung để ghim câu hỏi.
// Mỗi mục là một thực thể quyTacTen TEN_THI_TRUONG_DONG_THUAN:
//   - ten = tên thị trường (lopTen BO_TRO: chữ của thị trường, không phải chữ luật; nguon "thi-truong:<id>").
//   - thuoc = các nút trên vết (bậc 4, 6, 8), câu luật là câu GHIM ĐƯỢC của chuỗi trích (vetA trước, vetB sau); trích không
//     ghim được ở bậc nào thì bậc đó dùng câu của chính nút được chọn và ghi trichGoc. Mỗi giả định (giaDinh) thêm một mục
//     thuoc trỏ dòng 8 số với dieuKien = giả định nguyên chữ, theo GIA_DINH_DONG_THUAN: đó là GIẢ ĐỊNH về hàng do hai mô hình
//     ghi, không phải câu luật — cổng 9 không đòi nó nguyên văn trong câu, cửa vào đưa nó thành ketLuan.giaDinh.
//   - chot = {ma, cap 8, vet: trích đã ghim (ghi rõ mô hình A/B), kiemCheo {A, B, khop: true, miniMax}}: hai hướng là hai
//     mô hình giải độc lập trên hai repo, cùng ra một mã 8 số.
//   - Mã ngoài chương (84.83, 84.84, 84.13, 84.31) vẫn nằm trong tệp của chương nguồn tên, có chuongDich ghi chương đích.
const QT_TTT = 'TEN_THI_TRUONG_DONG_THUAN';
const RE_MA_DAU = /^\s*(?:\d{4,10}|\d{2}\.\d{2}(?:\.\d{2}){0,2})\s+(?=\S)/u;
const chuanTrang = (s) => String(s ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();
const VAN_PHANG = [...K.van.entries()].map(([id, v]) => [id, chuanTrang(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const nhomNut = (id, h4, ch) => {
  if (id.startsWith(`bieu:${h4}`)) return 0;
  if (new RegExp(`^(?:nhom|sen|pn|wco|tb):${h4}`).test(id)) return 1;
  if (id.startsWith(`chuong:${ch}:`)) return 2;
  if (/^(?:phan|gir):/.test(id)) return 3;
  return 4;
};
const cacheTimNut = new Map();
function timNutChua(manh, h4) { // các nút có chứa nguyên văn mảnh trích (chỉ nới khoảng trắng), xếp: cùng nhóm, chương, phần/GIR, còn lại
  const q = chuanTrang(manh).replace(/[\s.…;:,]+$/u, '');
  const khoa = `${h4}|${q}`;
  if (cacheTimNut.has(khoa)) return cacheTimNut.get(khoa);
  const ra = q.length < 3 ? [] : VAN_PHANG.filter(([, v]) => v.includes(q)).map(([id]) => id)
    .sort((a, b) => (nhomNut(a, h4, h4.slice(0, 2)) - nhomNut(b, h4, h4.slice(0, 2))) || (a < b ? -1 : 1));
  cacheTimNut.set(khoa, ra);
  return ra;
}
function ghimManh(manh, uuTien, h4, nutGoiY = null) { // trả kết quả ghim đầu tiên: nút ưu tiên (đường biểu của dòng), gợi ý RE_MA_DAU rồi tìm khắp kho
  for (const id of uuTien) { const r = g.ghim(id, manh); if (r.ok && r.cau.length) return r; }
  if (nutGoiY && BIEU.has(nutGoiY)) { const r = g.ghim(nutGoiY, manh); if (r.ok && r.cau.length) return r; }
  for (const id of timNutChua(manh, h4)) { const r = g.ghim(id, manh); if (r.ok && r.cau.length) return r; }
  return null;
}
const RE_NUT_GOI_Y = /^\[(bieu:\d{4,10}(?::td\d+)*)\]\s+(?=\S)/u;
function ghimTrich(chuoi, uuTien, h4) { // một chuỗi trích -> {ghim: [kết quả], hong: [mảnh không ghim]}
  const ghimDuoc = []; const hong = [];
  for (const dongGoc of String(chuoi ?? '').normalize('NFC').split(/\n+/u).map((x) => x.trim()).filter(Boolean)) {
    const mNut = RE_NUT_GOI_Y.exec(dongGoc);
    const nutGoiY = mNut ? mNut[1] : null;
    const dong = mNut ? dongGoc.slice(mNut[0].length).trim() : dongGoc;
    const thu = [dong, dong.replace(RE_MA_DAU, '')].filter((x, i, a) => x && a.indexOf(x) === i);
    let r = null;
    for (const x of thu) { r = ghimManh(x, uuTien, h4, nutGoiY); if (r) break; }
    if (r) { ghimDuoc.push(r); continue; }
    // trích có dấu lược "..." / "…": ghim từng đoạn đủ dài
    const doanLuoc = thu[thu.length - 1].split(/\s*(?:\.\.\.|…)\s*/u).filter((x) => x.length >= 15);
    if (doanLuoc.length > 1) {
      const rs = doanLuoc.map((x) => ghimManh(x, uuTien, h4));
      if (rs.every(Boolean)) { ghimDuoc.push(...rs); continue; }
    }
    hong.push(dong);
  }
  return { ghimDuoc, hong };
}
function ghimTrichCoId(ds) { // [{id, cau}] -> cùng khuôn trả về với ghimTrich
  const ghimDuoc = []; const hong = [];
  for (const t of ds) { const r = g.ghim(t.id, t.cau); if (r.ok) ghimDuoc.push(r); else hong.push(`[${t.id}] ${t.cau}`); }
  return { ghimDuoc, hong };
}
// 6c mở rộng (phủ trọn 635 tên của chương):
//   - TEN_THI_TRUONG_TRONG_TAI (ten-thi-truong-trong-tai-<CH>.json): hai mô hình lệch, mô hình thứ ba (giấu nhãn) tự đi bảng lại
//     và trùng một bên -> 2/3 mô hình mạnh khớp. Nạp như tên đồng thuận; kiemCheo {A: bên thắng, B: trọng tài, cach TRONG_TAI}.
//   - TEN_THI_TRUONG_CAN_HOI (ten-thi-truong-can-hoi-<CH>.json): đáp án đúng là HỎI KHÁCH. KHÔNG chốt. HOI_BAC_4: thuoc là các
//     nhóm ứng viên, câu luật ghim từ chuỗi trích của ứng viên; DUNG_HOI: thuoc là các nút trên vết tới bậc đã chắc.
//     hoiKhach {bac (bậc phải hỏi), cauHoi, thieu, moHinh, cach} để cửa vào bảo LLM hỏi khách đúng câu đó.
const QT_TRONG_TAI = 'TEN_THI_TRUONG_TRONG_TAI';
const QT_CAN_HOI = 'TEN_THI_TRUONG_CAN_HOI';
const QT_CO_CHOT = new Set([QT_TTT, QT_TRONG_TAI]);
const QT_THI_TRUONG = new Set([QT_TTT, QT_TRONG_TAI, QT_CAN_HOI]);
const THEO_GIA_DINH = new Set(['GIA_DINH_DONG_THUAN', 'GIA_DINH_TRONG_TAI', 'GIA_DINH_MO_TA']);
const TEP_CAN_HOI = path.join(NGUON_DIR, `ten-thi-truong-can-hoi-${CHUONG}.json`);
const docNguon = (tep) => (fs.existsSync(tep) ? JSON.parse(fs.readFileSync(tep, 'utf8')) : []);
const duongToiNhom = (nut) => { const d = []; for (let x = BIEU.get(nut); x; x = BIEU.get(x.cha)) { d.unshift(x.id); if (/^bieu:\d{4}$/.test(x.id)) break; } return d; };
const thiTruong = [];
const demTtt = { muc: 0, thucThe: 0, trichGhim: 0, trichHong: 0, bacDungCauDong: 0, giaDinh: 0, ngoaiChuong: 0, boQua: [], theoQuyTac: {} };
// Ghim một bậc: các chuỗi trích (mỗi mô hình một chuỗi) vào câu luật; không ghim được thì dùng câu của chính nút được chọn.
function ghimBac(chon, cacTrich, duong, h4) {
  const uuTien = [chon, ...duong.filter((n) => n !== chon)];
  const trich = []; const trichGoc = []; const daCo = new Map();
  let coToaDo = false;
  for (const [moHinh, chuoi] of cacTrich) {
    // Mục đúc từ chuỗi đi bậc (cach TB_TCHQ_XAC_NHAN) gửi trích kèm id câu luật: ghim thẳng vào id đó, không dò lại.
    if (Array.isArray(chuoi)) coToaDo = true;
    const { ghimDuoc, hong } = Array.isArray(chuoi) ? ghimTrichCoId(chuoi) : ghimTrich(chuoi, uuTien, h4);
    for (const r of ghimDuoc) {
      const k = `${r.nut}|${r.tu}|${r.den}`;
      if (daCo.has(k)) { daCo.get(k).moHinh = 'AB'; continue; }
      const t = { id: r.nut, cau: r.nguyenVan, nut: r.nut, tu: r.tu, den: r.den, moHinh, _cau: r.cau };
      daCo.set(k, t); trich.push(t);
    }
    for (const x of hong) trichGoc.push({ moHinh, trich: x });
    demTtt.trichGhim += ghimDuoc.length; demTtt.trichHong += hong.length;
  }
  const cauNut = cauCuaNut(chon)[0];
  if (!trich.length) demTtt.bacDungCauDong++;
  // Trích có id gồm cả câu loại trừ và dòng anh em đã loại: chúng là bằng chứng của vết, không phải định nghĩa của món hàng.
  const cauCanCu = [...new Set(trich.flatMap((t) => t._cau))].filter((c) => !coToaDo || K.cau.get(c)?.nut === chon);
  if (!trich.length && cauNut) cauCanCu.push(cauNut);
  return { trich: trich.map(({ _cau, ...t }) => t), trichGoc, cauThuoc: trich.length ? trich[0]._cau[0] : cauNut, cauCanCu };
}
function themDinhNghia(ds, ids) { for (const c of ids) if (!ds.includes(c)) ds.push(c); }
function dungTenChot(o, thu, qt) {
  demTtt.muc++;
  const ma = String(o.ma || ''); const dong = `bieu:${ma}`;
  if (!/^\d{8}$/.test(ma) || BIEU.get(dong)?.cap !== 'DONG') { demTtt.boQua.push({ id: o.id, lyDo: 'MA_KHONG_LA_DONG_8_SO_TRONG_BIEU', ma }); return; }
  const ten = String(o.ten ?? '').normalize('NFC').trim();
  if (!ten) { demTtt.boQua.push({ id: o.id, lyDo: 'TEN_RONG' }); return; }
  const h4 = ma.slice(0, 4);
  const duong = duongToiNhom(dong);
  const vet = []; const thuoc = []; const dinhNghia = [];
  const dungDuongDayDu = duong.length > 3 && duong.every((nut) => {
    const c = nut.slice(5);
    return (o.vetA || []).some((v) => String(v.chon) === c) && (o.vetB || []).some((v) => String(v.chon) === c);
  });
  if (dungDuongDayDu) {
    for (const chon of duong) {
      const c = chon.slice(5);
      const a = (o.vetA || []).find((v) => String(v.chon) === c);
      const b = (o.vetB || []).find((v) => String(v.chon) === c);
      if (!a || !b || !BIEU.has(chon) || !ma.startsWith(c.split(':')[0])) { demTtt.boQua.push({ id: o.id, lyDo: 'VET_HAI_MO_HINH_KHONG_CUNG_NUT', ma }); return; }
      const nhanBac = /:td\d+$/.test(c) ? 'tiêu đề' : `${c.length} số`;
      const kq = ghimBac(chon, [['A', a.trich], ['B', b.trich]], duong, h4);
      themDinhNghia(dinhNghia, kq.cauCanCu);
      thuoc.push({ nut: chon, cau: kq.cauThuoc, dieuKien: null, theo: 'TEN_THI_TRUONG', ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
      vet.push({ bac: nhanBac, chon, trich: kq.trich, ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
    }
  } else {
    for (const bac of [4, 6, 8]) {
      const a = (o.vetA || []).find((v) => Number(v.bac) === bac); const b = (o.vetB || []).find((v) => Number(v.bac) === bac);
      const chon = `bieu:${(a || b)?.chon ?? ''}`;
      if (!a || !b || a.chon !== b.chon || !BIEU.has(chon) || !ma.startsWith(String(a.chon))) { demTtt.boQua.push({ id: o.id, lyDo: 'VET_HAI_MO_HINH_KHONG_CUNG_NUT', ma }); return; }
      const kq = ghimBac(chon, [['A', a.trich], ['B', b.trich]], duong, h4);
      themDinhNghia(dinhNghia, kq.cauCanCu);
      thuoc.push({ nut: chon, cau: kq.cauThuoc, dieuKien: null, theo: 'TEN_THI_TRUONG', ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
      vet.push({ bac: `${bac} số`, chon, trich: kq.trich, ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
    }
  }
  const cauDong = cauCuaNut(dong)[0];
  const theoGd = qt === QT_TRONG_TAI ? 'GIA_DINH_TRONG_TAI' : 'GIA_DINH_DONG_THUAN';
  const daCoGd = new Set();
  for (const gd of o.giaDinh || []) {
    const x = String(gd ?? '').normalize('NFC').trim(); if (!x) continue;
    daCoGd.add(x);
    thuoc.push({ nut: dong, cau: cauDong, dieuKien: x, theo: theoGd }); demTtt.giaDinh++;
  }
  // Điều kiện bóc từ `moTa` ngoài `ten` (quy ước gói Studio soat-chot, #1830): đưa vào thuoc theo GIA_DINH_MO_TA, bỏ trùng với giaDinh.
  const dsDkMoTa = Array.isArray(o.dieuKienTuMoTa)
    ? o.dieuKienTuMoTa
    : (typeof o.dieuKienTuMoTa === 'string' ? [o.dieuKienTuMoTa] : []);
  for (const rawDk of dsDkMoTa) {
    if (typeof rawDk !== 'string') continue;
    const dk = rawDk.normalize('NFC').trim();
    if (!dk || daCoGd.has(dk)) continue;
    daCoGd.add(dk);
    thuoc.push({ nut: dong, cau: `${dong}#1`, dieuKien: dk, theo: 'GIA_DINH_MO_TA' }); demTtt.giaDinh++;
  }
  if (!ma.startsWith(CHUONG)) demTtt.ngoaiChuong++;
  const kiemCheo = qt === QT_TRONG_TAI
    ? { A: o.moHinhA ?? null, B: o.moHinhB ?? null, khop: true, cach: 'TRONG_TAI', miniMax: o.miniMaxKhop === true }
    : { A: o.moHinhA ?? null, B: o.moHinhB ?? null, khop: true, miniMax: o.miniMaxKhop === true, ...(o.cach ? { cach: o.cach } : {}) };
  thiTruong.push({
    id: `thi-truong:${o.id}#${chuan(ten).slice(0, 40)}`, ten, ngon: ngonCua(ten), nguon: `thi-truong:${o.id}`, quyTacTen: qt, lopTen: 'BO_TRO',
    dinhNghia, thuoc, tenKhac: [],
    chot: { ma, cap: 8, moHinh: `${o.moHinhA} + ${o.moHinhB}`, kiemCheo, vet, luc: null },
    chuongDich: ma.slice(0, 2),
    _hieuLucNut: dong, _heading: h4, _khoa: [h4, (qt === QT_TRONG_TAI ? 4e6 : 3e6) + thu, 0],
  });
}
function dungTenCanHoi(o, thu) {
  demTtt.muc++;
  const ten = String(o.ten ?? '').normalize('NFC').trim();
  if (!ten) { demTtt.boQua.push({ id: o.id, lyDo: 'TEN_RONG' }); return; }
  const thuoc = []; const dinhNghia = []; let bac = null;
  if (o.ketQua === 'HOI_BAC_4') {
    bac = 4;
    for (const u of o.ungVien4 || []) {
      const chon = `bieu:${u.nhom}`;
      if (!/^\d{4}$/.test(String(u.nhom)) || !BIEU.has(chon)) { demTtt.boQua.push({ id: o.id, lyDo: 'UNG_VIEN_KHONG_CO_TRONG_BIEU', nhom: u.nhom }); continue; }
      const kq = ghimBac(chon, [['A', u.trich]], [chon], String(u.nhom));
      themDinhNghia(dinhNghia, kq.cauCanCu);
      thuoc.push({ nut: chon, cau: kq.cauThuoc, dieuKien: null, theo: 'UNG_VIEN_HOI', ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
    }
  } else if (o.ketQua === 'DUNG_HOI') {
    const vetHoi = [...(o.vet || [])].sort((x, y) => Number(x.bac) - Number(y.bac));
    const sau = vetHoi[vetHoi.length - 1];
    if (!sau) { demTtt.boQua.push({ id: o.id, lyDo: 'DUNG_HOI_KHONG_CO_VET' }); return; }
    bac = Math.min(8, Number(sau.bac) + 2);
    const duong = duongToiNhom(`bieu:${sau.chon}`);
    for (const v of vetHoi) {
      const chon = `bieu:${v.chon}`;
      if (!BIEU.has(chon) || !String(sau.chon).startsWith(String(v.chon))) { demTtt.boQua.push({ id: o.id, lyDo: 'VET_HOI_KHONG_LIEN', chon: v.chon }); return; }
      const kq = ghimBac(chon, [['A', v.trich]], duong, String(v.chon).slice(0, 4));
      themDinhNghia(dinhNghia, kq.cauCanCu);
      thuoc.push({ nut: chon, cau: kq.cauThuoc, dieuKien: null, theo: 'VET_HOI', ...(kq.trichGoc.length ? { trichGoc: kq.trichGoc } : {}) });
    }
  } else { demTtt.boQua.push({ id: o.id, lyDo: 'KET_QUA_LA', ketQua: o.ketQua }); return; }
  if (!thuoc.length) { demTtt.boQua.push({ id: o.id, lyDo: 'KHONG_CO_UNG_VIEN' }); return; }
  const sach = (ds) => (ds || []).map((x) => String(x ?? '').normalize('NFC').trim()).filter(Boolean);
  const h4 = thuoc[0].nut.slice(5, 9);
  thiTruong.push({
    id: `thi-truong:${o.id}#${chuan(ten).slice(0, 40)}`, ten, ngon: ngonCua(ten), nguon: `thi-truong:${o.id}`, quyTacTen: QT_CAN_HOI, lopTen: 'BO_TRO',
    dinhNghia, thuoc, tenKhac: [], chot: null,
    hoiKhach: {
      bac, ketQua: o.ketQua, cauHoi: sach(o.cauHoi), thieu: sach(o.thieu), moHinh: o.moHinh ?? null, cach: o.cach ?? null,
      ...(Array.isArray(o.canCuCau) && o.canCuCau.length > 0 ? { canCuCau: o.canCuCau } : {}),
    },
    _heading: h4, _khoa: [h4, 5e6 + thu, 0],
  });
}
// Tên thị trường CÓ CHỐT nằm ở tệp của CHƯƠNG ĐÍCH (hai số đầu của mã chốt), dù danh sách tên thuộc chương khác: tên lấy từ
// danh sách Ch.39 mà hai mô hình chốt 84.83 thì nằm trong 84.jsonl. Tên cần hỏi không có mã: ở lại chương của tệp nguồn.
const RE_NGUON_TT = /^ten-thi-truong(-trong-tai|-can-hoi)?-(\d{2})\.json$/;
const tepTenThiTruong = fs.existsSync(NGUON_DIR) ? fs.readdirSync(NGUON_DIR).filter((f) => RE_NGUON_TT.test(f)).sort() : [];
for (const [loai, qt] of [['', QT_TTT], ['-trong-tai', QT_TRONG_TAI]]) {
  for (const f of tepTenThiTruong.filter((x) => (RE_NGUON_TT.exec(x)[1] || '') === loai)) {
    for (const [thu, o] of docNguon(path.join(NGUON_DIR, f)).entries()) if (String(o.ma || '').slice(0, 2) === CHUONG) dungTenChot(o, thu, qt);
  }
}
for (const [thu, o] of docNguon(TEP_CAN_HOI).entries()) dungTenCanHoi(o, thu);
demTtt.thucThe = thiTruong.length;
for (const t of thiTruong) demTtt.theoQuyTac[t.quyTacTen] = (demTtt.theoQuyTac[t.quyTacTen] || 0) + 1;

// ---------- 7. dẫn chiếu có điều kiện: "<tên> (<điều kiện>, nhóm XX.XX" ở chú giải nhóm khác ----------
// Ví dụ 33.04 mục (c): "Móng tay nhân tạo (bằng plastic, nhóm 39.26;" -> thuoc {bieu:3926, dieuKien "bằng plastic"}.
let soDanChieu = 0;
for (const tt of vn) {
  const re = new RegExp(thoatLinh(tt.ten) + String.raw`\s*\(([^()]*?)\s*,?\s*(?:thuộc\s+)?nhóm\s+(\d{2})\.(\d{2})`, 'iu');
  for (const h of cm.timCau(tt.ten, { gioiHan: 50 })) {
    if (h.kieuKhop !== 'CUM' || h.kho === 'wco' || h.nut === tt.nguon) continue;
    const m = re.exec(g.chu(h.id) || '');
    if (!m) continue;
    const nut = `bieu:${m[2]}${m[3]}`;
    const dk = m[1].trim() || null;
    if (!BIEU.has(nut) || (dk && !g.ghim(h.id, dk).ok)) continue;
    if (tt.thuoc.some((t) => t.nut === nut && t.cau === h.id)) continue;
    tt.thuoc.push({ nut, cau: h.id, dieuKien: dk, theo: 'DAN_CHIEU' });
    soDanChieu++;
  }
}

// ---------- 7b. va chạm của tên khác BO_TRO (bước 4b) ----------
// Tên BO_TRO bị gắn vaCham khi: (1) nó trùng tên lấy từ chữ luật (tên chính, tên khác LUAT/HUONG_DAN) của thực thể KHÁC;
// hoặc (2) chi-muc.timCau() thấy nguyên cụm đó trong câu luật KHÔNG thuộc các nút của thực thể này.
// Ví dụ "áo mưa" (Gemma đề xuất cho bao cao su) trùng tên luật của 39.26 mục (1) và câu biểu 62.01… -> vaCham.
const tatCa = [...vn, ...wco.filter((w) => !daGhep.has(w.id)), ...nutBieu, ...thiTruong]
  .sort((a, b) => { for (let i = 0; i < 3; i++) { const x = a._khoa[i]; const y = b._khoa[i]; if (x !== y) return x < y ? -1 : 1; } return 0; });
const tenLuat = new Map();
// Tên thị trường (6c) không phải chữ luật: không vào bảng tên luật.
for (const tt of tatCa) for (const x of [...(QT_THI_TRUONG.has(tt.quyTacTen) ? [] : [{ ten: tt.ten }]), ...tt.tenKhac.filter((y) => y.lop !== 'BO_TRO')]) {
  const k = chuanKhop(x.ten); if (!tenLuat.has(k)) tenLuat.set(k, new Set()); tenLuat.get(k).add(tt.id);
}
function nutCua(tt) { // các nút "của" thực thể: nguồn, nút của câu căn cứ, nút thuoc, đường chốt, và tổ tiên biểu của chúng
  const s = new Set([tt.nguon]);
  for (const c of [...tt.dinhNghia, ...tt.thuoc.map((t) => t.cau)]) { const n = K.cau.get(c)?.nut; if (n) s.add(n); }
  for (const t of tt.thuoc) s.add(t.nut);
  if (tt.chot) { s.add(`bieu:${tt.chot.ma}`); for (const b of tt.chot.vet) if (b.chon) s.add(b.chon); }
  for (const n of [...s]) { let x = BIEU.get(n); while (x && x.cha && !s.has(x.cha)) { s.add(x.cha); x = BIEU.get(x.cha); } }
  return s;
}
const cacheTim = new Map();
const timCum = (ten) => { if (!cacheTim.has(ten)) cacheTim.set(ten, cm.timCau(ten, { gioiHan: 50 }).filter((h) => h.kieuKhop === 'CUM')); return cacheTim.get(ten); };
let soVaCham = 0; const ttVaCham = new Set();
for (const tt of tatCa) {
  const cua = nutCua(tt);
  for (const x of tt.tenKhac) {
    if (x.lop !== 'BO_TRO') continue;
    const ttKhac = [...(tenLuat.get(chuanKhop(x.ten)) || [])].filter((id) => id !== tt.id).sort();
    const cauKhac = timCum(x.ten).filter((h) => !cua.has(h.nut)).map((h) => h.id);
    if (!ttKhac.length && !cauKhac.length) continue;
    x.vaCham = true;
    x.vaChamVoi = [...ttKhac, ...cauKhac.slice(0, 10)];
    if (cauKhac.length > 10) x.soCauVaCham = cauKhac.length;
    soVaCham++; ttVaCham.add(tt.id);
  }
}
// Tên thị trường (6c) xét va chạm theo đúng hai điều trên (trùng tên luật của thực thể khác; cụm có trong câu luật ngoài
// các nút của nó). Bộ nạp chỉ đọc vaCham ở tên khác nên đây là thông tin cho người soát và LLM đọc tệp, ghi ở vaChamTen.
let soVaChamTtt = 0;
for (const tt of thiTruong) {
  const cua = nutCua(tt);
  const ttKhac = [...(tenLuat.get(chuanKhop(tt.ten)) || [])].filter((id) => id !== tt.id).sort();
  const cauKhac = timCum(tt.ten).filter((h) => !cua.has(h.nut)).map((h) => h.id);
  if (!ttKhac.length && !cauKhac.length) continue;
  tt.vaChamTen = { vaChamVoi: [...ttKhac, ...cauKhac.slice(0, 10)], ...(cauKhac.length > 10 ? { soCauVaCham: cauKhac.length } : {}) };
  soVaChamTtt++;
}

// ---------- 8. hiệu lực, dấu nạp, sắp xếp, ghi ----------
const lucCacNguon = [...GPU.values(), ...KQ.values()].map((o) => luocLuc(o.luc)).filter(Boolean).sort();
const LUC = LUC_EP || lucCacNguon[lucCacNguon.length - 1] || null;
// Mục hai mô hình đã đọc hết câu loại trừ và dòng anh em, không thấy câu nào chặn (scripts/tri-thuc/soat-loai-tru.mjs): bù vết cho đủ bậc.
// Dòng có `loaiBo` là mục người đọc lại đã bác: giữ trong tệp nguồn để lần gom sau không nhận lại.
// Bác một mục thì chuyển nó khỏi ten-thi-truong[-trong-tai]-<CH>.json sang ten-thi-truong-can-hoi-<CH>.json kèm câu hỏi dữ kiện, để bước 6c dựng thành
// mục hỏi khách không chốt; để lại chỗ cũ thì mã đã bác vẫn ra tới khách (test-soat-loai-tru.mjs giữ điều này).
const SOAT = new Map(fs.existsSync(TEP_SOAT) ? fs.readFileSync(TEP_SOAT, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d)).filter((x) => !x.loaiBo).map((x) => [x.id, x]) : []);
const chotDaSoat = (tt) => {
  const s = tt.chot && SOAT.get(tt.id);
  return s && s.ma === tt.chot.ma ? { ...tt.chot, vet: buVet(tt.chot, s), soat: { soCau: s.soCau, soAnhEm: s.soAnhEm, boi: s.boi } } : tt.chot;
};
const banGhi = tatCa.map((tt) => {
  const nutDung = new Set([tt.nguon, ...tt.thuoc.map((t) => t.nut), ...[...tt.dinhNghia, ...tt.thuoc.map((t) => t.cau)].map((c) => K.cau.get(c)?.nut)].filter(Boolean));
  const nguonSha = crypto.createHash('sha256').update(JSON.stringify([...nutDung].sort().map((n) => [n, K.van.get(n) ?? null]))).digest('hex').slice(0, 16);
  const hl = BIEU.get(tt._hieuLucNut || tt.thuoc[0].nut)?.hieuLuc || {};
  const r = {
    id: tt.id, ten: tt.ten, ngon: tt.ngon, nguon: tt.nguon, quyTacTen: tt.quyTacTen,
    dinhNghia: tt.dinhNghia, thuoc: tt.thuoc, tenKhac: tt.tenKhac,
    chot: chotDaSoat(tt),
  };
  if (tt.chotBiLoai) r.chotBiLoai = tt.chotBiLoai;
  if (tt.lechCungMuc) r.lechCungMuc = tt.lechCungMuc;
  if (tt.duongCha) { r.duongCha = tt.duongCha; r.docMotLan = tt.docMotLan; }
  if (tt.maTuongUng) r.maTuongUng = tt.maTuongUng;
  if (QT_THI_TRUONG.has(tt.quyTacTen)) {
    r.lopTen = tt.lopTen; if (tt.chuongDich !== undefined) r.chuongDich = tt.chuongDich;
    if (tt.hoiKhach) r.hoiKhach = tt.hoiKhach; if (tt.vaChamTen) r.vaChamTen = tt.vaChamTen;
  }
  r.ghep = tt.ghep || null;
  r.hieuLuc = { tu: hl.tu ?? null, den: hl.den ?? null };
  r.nap = { luc: LUC, nguonSha };
  return r;
});

// ---------- 9. cổng máy: hỏng là không ghi ----------
const ids = new Set();
for (const r of banGhi) {
  if (ids.has(r.id)) loi.push(`trung id ${r.id}`); ids.add(r.id);
  for (const c of [...r.dinhNghia, ...r.thuoc.map((t) => t.cau)]) {
    if (!K.cau.has(c)) { loi.push(`${r.id}: can cu khong phai cau luat: ${c}`); continue; }
    if (!g.ghim(c, g.chu(c)).ok) loi.push(`${r.id}: cau khong ghim duoc ${c}`);
  }
  for (const t of r.thuoc) {
    if (!BIEU.has(t.nut)) loi.push(`${r.id}: nut thuoc khong co trong bieu ${t.nut}`);
    if (THEO_GIA_DINH.has(t.theo)) { if (!QT_CO_CHOT.has(r.quyTacTen) || !String(t.dieuKien || '').trim()) loi.push(`${r.id}: gia dinh sai cho`); }
    else if (t.dieuKien && !g.ghim(t.cau, t.dieuKien).ok) loi.push(`${r.id}: dieu kien khong nguyen van ${t.cau}`);
  }
  for (const x of r.tenKhac) {
    if (!['LUAT', 'HUONG_DAN', 'BO_TRO'].includes(x.lop)) loi.push(`${r.id}: lop la ${x.lop}`);
    if (x.lop !== 'BO_TRO' && !g.ghim(x.nguon, x.ten).ok) loi.push(`${r.id}: ten khac ${x.lop} khong nguyen van: ${x.ten}`);
    if (x.lop === 'BO_TRO' && K.cau.has(x.nguon)) loi.push(`${r.id}: ten khac BO_TRO lai tro vao cau luat: ${x.ten}`);
  }
  if (r.chot) for (const b of r.chot.vet) for (const t of b.trich) if (!g.ghim(t.id, t.cau).ok) loi.push(`${r.id}: trich chot khong ghim ${t.id}`);
  if (r.lechCungMuc && r.chot) loi.push(`${r.id}: lech cung muc ma van chot`);
  for (const x of r.tenKhac) if (x.vaCham && x.lop !== 'BO_TRO') loi.push(`${r.id}: vaCham tren ten lop ${x.lop}`);
  if (r.duongCha) { // thực thể nút (bước 6b): tên là đường cha nguyên văn, thuộc đúng dòng của nó, không chốt
    const doan = r.duongCha.map(doanTen);
    if (r.ten !== doan.join(' > ')) loi.push(`${r.id}: ten khong phai duong cha nguyen van`);
    r.duongCha.forEach((n, i) => { if (!g.ghim(n, doan[i]).ok) loi.push(`${r.id}: doan ten khong ghim duoc ${n}`); });
    if (r.duongCha[r.duongCha.length - 1] !== r.nguon || r.thuoc[0]?.nut !== r.nguon) loi.push(`${r.id}: thuc the nut khong tro chinh dong cua no`);
    if (r.chot) loi.push(`${r.id}: thuc the nut khong duoc chot`);
  }
  if (r.maTuongUng !== undefined) {
    if (!Array.isArray(r.maTuongUng) || !r.maTuongUng.length) loi.push(`${r.id}: maTuongUng rong`);
    else for (const m of r.maTuongUng) {
      if (!/^\d{4,8}$/.test(m) || m.startsWith('98') || !BIEU.has(`bieu:${m}`)) loi.push(`${r.id}: maTuongUng khong hop le: ${m}`);
    }
  }
  if (r.quyTacTen === QT_CAN_HOI) { // tên cần hỏi khách (6c): không chốt, có câu hỏi, mọi ứng viên là nút biểu, câu đọc được
    if (r.chot) loi.push(`${r.id}: ten can hoi khong duoc chot`);
    if (!r.hoiKhach || ![4, 6, 8].includes(r.hoiKhach.bac) || !r.hoiKhach.cauHoi.length) loi.push(`${r.id}: hoiKhach thieu bac/cauHoi`);
    for (const t of r.thuoc) { if (!BIEU.has(t.nut)) loi.push(`${r.id}: ung vien khong co trong bieu ${t.nut}`); if (g.chu(t.cau) == null) loi.push(`${r.id}: thuoc.cau khong doc duoc ${t.cau}`); }
  }
  if (QT_CO_CHOT.has(r.quyTacTen)) { // tên thị trường có chốt (6c): chốt là dòng 8 số có trong biểu, hai mô hình khớp, mọi câu đọc được
    if (!r.chot || BIEU.get(`bieu:${r.chot.ma}`)?.cap !== 'DONG' || r.chot.cap !== 8) loi.push(`${r.id}: chot khong phai dong 8 so trong bieu`);
    if (r.chot?.kiemCheo?.khop !== true || !r.chot.kiemCheo.A || !r.chot.kiemCheo.B) loi.push(`${r.id}: kiem cheo hai mo hinh khong khop`);
    for (const t of r.thuoc) if (g.chu(t.cau) == null) loi.push(`${r.id}: thuoc.cau khong doc duoc ${t.cau}`);
    for (const b of r.chot?.vet || []) for (const t of b.trich) if (g.chu(t.id) == null) loi.push(`${r.id}: trich chot khong doc duoc ${t.id}`);
    if (r.chot && !r.thuoc.some((t) => t.nut === `bieu:${r.chot.ma}`)) loi.push(`${r.id}: thuoc thieu dong chot`);
  }
}
{ // mỗi dòng 8 số của chương có ĐÚNG một thực thể nút
  const dem = new Map();
  for (const r of banGhi) if (r.duongCha) dem.set(r.nguon, (dem.get(r.nguon) || 0) + 1);
  for (const [id, d] of BIEU) if (RE_DONG.test(id) && d.cap === 'DONG' && dem.get(id) !== 1) loi.push(`dong ${id} co ${dem.get(id) || 0} thuc the nut`);
}
if (loi.length) { console.error('CONG HONG — khong ghi', TEP_RA); for (const l of loi) console.error(' -', l); process.exit(1); }

fs.mkdirSync(RA_DIR, { recursive: true });
fs.writeFileSync(TEP_RA, banGhi.map((r) => JSON.stringify(r) + '\n').join(''));

// ---------- 9b. chỉ mục vector e5 cho lớp thực thể (M-88) ----------
// Dùng chung mô-đun với script dựng riêng (scripts/tri-thuc/dung-chi-muc-e5.mjs): chỉ mục vector của
// `ten` + `tenKhac`, tiền tố "passage: ", mean pooling, normalize — Xenova/multilingual-e5-small dtype q8
// (lib/embed-pool.js). Tất định. Mô hình không nạp được → bỏ qua chỉ mục, .jsonl vẫn ghi bình thường.
const tepE5 = path.join(RA_DIR, `${CHUONG}.e5.json`);
let e5;
if (KHONG_E5) {
  const cu = fs.existsSync(tepE5); if (cu) fs.unlinkSync(tepE5); // chỉ mục cũ trong RA_DIR không còn khớp tệp thực thể vừa dựng
  e5 = { ghi: false, lyDo: 'BO_QUA_THEO_CO_KHONG_E5', ...(cu ? { daXoaChiMucCu: true } : {}) };
} else e5 = await dungChiMucE5(banGhi, CHUONG, { tepRa: tepE5 });

// ---------- 10. tóm tắt ----------
const demLop = {}; const demNguon = {};
for (const r of banGhi) for (const x of r.tenKhac) {
  demLop[x.lop] = (demLop[x.lop] || 0) + 1;
  const n = x.lop === 'BO_TRO' ? x.nguon.replace(/^ten-khac:.*/, 'ten-khac (doc-mot-lan)') : x.nguon.split(':')[0];
  demNguon[n] = (demNguon[n] || 0) + 1;
}
const chot = { 8: 0, 6: 0, 4: 0 };
for (const r of banGhi) if (r.chot) chot[r.chot.cap] = (chot[r.chot.cap] || 0) + 1;
const idMoi = new Set(vn.map((v) => v.id));
const tomTat = {
  chuong: CHUONG, tep: path.relative(REPO, TEP_RA).split(path.sep).join('/'), banChup,
  thucThe: banGhi.length, tuChuGiai: vn.length, theoQuyTac: banGhi.reduce((d, r) => ({ ...d, [r.quyTacTen]: (d[r.quyTacTen] || 0) + 1 }), {}),
  tuWcoRieng: banGhi.length - vn.length - nutBieu.length - thiTruong.length, ghepVnWco: daGhep.size, ghepMoHo,
  mucChuGiai: soMuc, mucCoThucThe: new Set(vn.map((v) => v.nguon)).size, mucBoQua,
  chot, coKetQuaMiniMax: [...KQ.keys()].filter((k) => idMoi.has(k)).length, chotBiLoai, lechCungMuc: lechCap, bacKhongTrich,
  vaCham: { tenKhacBoTro: soVaCham, thucThe: ttVaCham.size },
  tenKhac: { theoLop: demLop, theoNguon: demNguon, gemmaPhuThucThe: vn.filter((v) => GPU.has(v.id)).length },
  danChieuCoDieuKien: soDanChieu,
  tenThiTruong: { ...demTtt, vaChamTen: soVaChamTtt },
  thucTheNut: { ...demNut, thucThe: nutBieu.length, loaiKhac: nutBieu.filter((t) => BIEU.get(t.nguon)?.loaiKhac).length, coTenKhac: nutBieu.filter((t) => t.tenKhac.length).length, vaCham: nutBieu.filter((t) => ttVaCham.has(t.id)).length, chot: 0 },
  dongBoDiPy: { thieu: [...idDiPy].filter((i) => !idMoi.has(i)), du: vn.filter((v) => v.quyTacTen === 'DAU_MUC' && !idDiPy.has(v.id)).map((v) => v.id) },
  napLuc: LUC,
  chiMucE5: e5,
};
console.log(JSON.stringify(tomTat, null, 1));
