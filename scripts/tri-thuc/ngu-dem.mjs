#!/usr/bin/env node
// scripts/tri-thuc/ngu-dem.mjs — CLI chạy lô ban đêm ("Ngủ đêm", GĐ 4 Móng v2, ADR-0013 §3–4).
// Ngoại tuyến 100 phần trăm, không LLM, không mạng, không ghi đè data/thuc-the/*.jsonl.
// Dùng:
//   node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <tep.jsonl> [--ra <thu-muc>] [--ngay YYYY-MM-DD] [--gioi-han N] [--duc-tu-dien-chuan]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chayNguDem } = require('../../lib/tri-thuc/ngu-dem.js');

const GOC_REPO = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const THU_MUC_BAO_VE = ['api', 'lib', 'data', '.git', 'scripts', 'docs', 'public', 'tests', 'node_modules'];
const CO_GIA_TRI = new Set([
  '--vao',
  '--ra',
  '--ngay',
  '--gioi-han',
  '--thu-muc-thuc-the',
  '--thu-muc-nguon',
  '--thu-muc-luat',
]);
const CO_BAT_TAT = new Set(['--duc-tu-dien-chuan']);
const NGAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const baoLoiThamSo = (thongDiep) => {
  console.error(thongDiep);
  process.exit(2);
};

const chuanHoaSoSanh = (duongDan) => (process.platform === 'win32' ? duongDan.toLowerCase() : duongDan);

const namTrongHoacBang = (dich, gocCam) => {
  const tuongDoi = path.relative(chuanHoaSoSanh(gocCam), chuanHoaSoSanh(dich));
  return tuongDoi === ''
    || (tuongDoi !== '..' && !tuongDoi.startsWith(`..${path.sep}`) && !path.isAbsolute(tuongDoi));
};

const laNgayLichHopLe = (chuoi) => {
  if (!NGAY_RE.test(chuoi)) return false;
  const [nam, thang, ngaySo] = chuoi.split('-').map(Number);
  if (thang < 1 || thang > 12 || ngaySo < 1 || ngaySo > 31) return false;
  const d = new Date(Date.UTC(nam, thang - 1, ngaySo));
  return d.getUTCFullYear() === nam && d.getUTCMonth() === thang - 1 && d.getUTCDate() === ngaySo;
};

const kiemTepTonTai = (duongDan, tenCo) => {
  let st;
  try {
    st = fs.statSync(duongDan);
  } catch {
    baoLoiThamSo(`Lỗi: ${tenCo} trỏ tới tệp không tồn tại (${duongDan})`);
  }
  if (!st.isFile()) {
    baoLoiThamSo(`Lỗi: ${tenCo} phải là tệp thường hợp lệ, không phải thư mục (${duongDan})`);
  }
};

const kiemThuMucTonTai = (duongDan, tenCo) => {
  let st;
  try {
    st = fs.statSync(duongDan);
  } catch {
    baoLoiThamSo(`Lỗi: ${tenCo} trỏ tới thư mục không tồn tại (${duongDan})`);
  }
  if (!st.isDirectory()) {
    baoLoiThamSo(`Lỗi: ${tenCo} phải là thư mục hợp lệ (${duongDan})`);
  }
};

const tonTaiKeCaLienKet = (duongDan) => {
  try {
    fs.lstatSync(duongDan);
    return true;
  } catch {
    return false;
  }
};

const kiemThuMucRaAnToan = (duongDan) => {
  const tuyetDoi = path.resolve(duongDan);
  let cur = tuyetDoi;
  const duoi = [];
  while (!tonTaiKeCaLienKet(cur)) {
    const cha = path.dirname(cur);
    if (cha === cur) break;
    duoi.unshift(path.basename(cur));
    cur = cha;
  }
  let st;
  try {
    st = fs.statSync(cur);
  } catch {
    baoLoiThamSo(`Lỗi: --ra hoặc tổ tiên là liên kết hỏng hoặc không truy cập được (${duongDan})`);
  }
  if (!st.isDirectory()) {
    if (duoi.length === 0) {
      baoLoiThamSo(`Lỗi: --ra trỏ tới tệp thường đã tồn tại, phải là thư mục (${duongDan})`);
    }
    baoLoiThamSo(`Lỗi: thành phần cha của --ra là tệp thường, không thể tạo thư mục con (${duongDan})`);
  }
  let gocThuc;
  try {
    gocThuc = fs.realpathSync(cur);
  } catch {
    baoLoiThamSo(`Lỗi: không phân giải được đường dẫn thực của --ra (${duongDan})`);
  }
  const dichThuc = path.join(gocThuc, ...duoi);
  if (chuanHoaSoSanh(dichThuc) === chuanHoaSoSanh(GOC_REPO)) {
    baoLoiThamSo(`Lỗi: --ra không được ghi trực tiếp vào thư mục gốc của kho (${duongDan})`);
  }
  for (const ten of THU_MUC_BAO_VE) {
    const gocCam = path.join(GOC_REPO, ten);
    const dsCam = [gocCam];
    try {
      if (fs.existsSync(gocCam)) dsCam.push(fs.realpathSync(gocCam));
    } catch {
      // Giữ gocCam logic nếu không phân giải được realpath.
    }
    if (dsCam.some((cam) => namTrongHoacBang(dichThuc, cam))) {
      baoLoiThamSo(`Lỗi: --ra không được ghi vào thư mục nguồn hoặc dữ liệu được bảo vệ của kho (${ten}/)`);
    }
  }
  return dichThuc;
};

const argv = process.argv.slice(2);
const daTruyen = new Map();

for (let i = 0; i < argv.length; i += 1) {
  const tok = argv[i];
  if (!tok.startsWith('--')) {
    baoLoiThamSo(`Lỗi: đối số không hợp lệ: ${tok}`);
  }
  const eqIdx = tok.indexOf('=');
  if (eqIdx >= 0) {
    const ten = tok.slice(0, eqIdx);
    const giaTri = tok.slice(eqIdx + 1).trim();
    if (CO_BAT_TAT.has(ten)) {
      baoLoiThamSo(`Lỗi: cờ bật/tắt ${ten} không nhận giá trị gán (=)`);
    }
    if (!CO_GIA_TRI.has(ten)) {
      baoLoiThamSo(`Lỗi: cờ không được hỗ trợ: ${ten}`);
    }
    if (daTruyen.has(ten)) {
      baoLoiThamSo(`Lỗi: cờ bị truyền lặp: ${ten}`);
    }
    if (!giaTri) {
      baoLoiThamSo(`Lỗi: ${ten} phải có giá trị khác rỗng`);
    }
    daTruyen.set(ten, giaTri);
  } else if (CO_BAT_TAT.has(tok)) {
    if (daTruyen.has(tok)) {
      baoLoiThamSo(`Lỗi: cờ bị truyền lặp: ${tok}`);
    }
    daTruyen.set(tok, true);
  } else if (CO_GIA_TRI.has(tok)) {
    if (daTruyen.has(tok)) {
      baoLoiThamSo(`Lỗi: cờ bị truyền lặp: ${tok}`);
    }
    const ke = argv[i + 1];
    if (ke === undefined || ke.startsWith('--') || !ke.trim()) {
      baoLoiThamSo(`Lỗi: ${tok} thiếu giá trị hợp lệ`);
    }
    daTruyen.set(tok, ke.trim());
    i += 1;
  } else {
    baoLoiThamSo(`Lỗi: cờ không được hỗ trợ: ${tok}`);
  }
}

if (!daTruyen.has('--vao')) {
  baoLoiThamSo('Thiếu --vao <tep.jsonl> (mỗi dòng: {id, tenHang, goiYChuyenGia?})');
}
const tepVao = daTruyen.get('--vao');
kiemTepTonTai(tepVao, '--vao');

const thuMucRa = daTruyen.has('--ra') ? kiemThuMucRaAnToan(daTruyen.get('--ra')) : null;

const ngay = daTruyen.has('--ngay') ? daTruyen.get('--ngay') : new Date().toISOString().slice(0, 10);
if (!laNgayLichHopLe(ngay)) {
  baoLoiThamSo(`Lỗi: --ngay phải là ngày lịch hợp lệ định dạng YYYY-MM-DD (${ngay})`);
}

let gioiHan = Infinity;
if (daTruyen.has('--gioi-han')) {
  const gioiHanRaw = daTruyen.get('--gioi-han');
  if (!/^[1-9]\d*$/.test(gioiHanRaw) || !Number.isSafeInteger(Number(gioiHanRaw))) {
    baoLoiThamSo('Lỗi: --gioi-han phải là số nguyên dương');
  }
  gioiHan = Number(gioiHanRaw);
}

const thuMucThucThe = daTruyen.has('--thu-muc-thuc-the') ? daTruyen.get('--thu-muc-thuc-the') : undefined;
if (thuMucThucThe !== undefined) kiemThuMucTonTai(thuMucThucThe, '--thu-muc-thuc-the');

const thuMucNguon = daTruyen.has('--thu-muc-nguon') ? daTruyen.get('--thu-muc-nguon') : undefined;
if (thuMucNguon !== undefined) kiemThuMucTonTai(thuMucNguon, '--thu-muc-nguon');

const thuMucLuat = daTruyen.has('--thu-muc-luat') ? daTruyen.get('--thu-muc-luat') : undefined;
if (thuMucLuat !== undefined) kiemThuMucTonTai(thuMucLuat, '--thu-muc-luat');

const ducTuDienChuan = daTruyen.has('--duc-tu-dien-chuan');

const kq = await chayNguDem({
  tepVao,
  ngay,
  gioiHan,
  thuMucThucThe,
  thuMucNguon,
  thuMucLuat,
  ducTuDienChuan,
});

let tepRa = null;
if (thuMucRa) {
  fs.mkdirSync(thuMucRa, { recursive: true });
  const tepBoSung = path.join(thuMucRa, 'bo-sung-ngu-dem.jsonl');
  const tepHangCho = path.join(thuMucRa, 'hang-cho-ngu-dem.jsonl');
  const tepTomTat = path.join(thuMucRa, 'tom-tat-ngu-dem.json');
  fs.writeFileSync(tepBoSung, kq.boSung.map((x) => JSON.stringify(x)).join('\n') + (kq.boSung.length ? '\n' : ''), 'utf8');
  fs.writeFileSync(tepHangCho, kq.hangCho.map((x) => JSON.stringify(x)).join('\n') + (kq.hangCho.length ? '\n' : ''), 'utf8');
  fs.writeFileSync(tepTomTat, JSON.stringify(kq.tomTat, null, 2) + '\n', 'utf8');
  tepRa = { tepBoSung, tepHangCho, tepTomTat };

  if (ducTuDienChuan && kq.tuDienChuan) {
    const tepTuDienChuan = path.join(thuMucRa, 'tu-dien-chuan-ngu-dem.jsonl');
    const tepTuChoiTuDienChuan = path.join(thuMucRa, 'tu-choi-tu-dien-chuan.jsonl');
    const dsMucChuan = (kq.tuDienChuan.daDuc || []).map((x) => x.mucChuan).filter(Boolean);
    const dsTuChoi = kq.tuDienChuan.tuChoi || [];
    fs.writeFileSync(tepTuDienChuan, dsMucChuan.map((x) => JSON.stringify(x)).join('\n') + (dsMucChuan.length ? '\n' : ''), 'utf8');
    fs.writeFileSync(tepTuChoiTuDienChuan, dsTuChoi.map((x) => JSON.stringify(x)).join('\n') + (dsTuChoi.length ? '\n' : ''), 'utf8');
    tepRa.tepTuDienChuan = tepTuDienChuan;
    tepRa.tepTuChoiTuDienChuan = tepTuChoiTuDienChuan;
  }
}

const { tongTen, soChotBoSung, soVaoHangCho, soGhiDeKetLuan } = kq.tomTat;
console.log(JSON.stringify({ tomTat: kq.tomTat, batBien: kq.batBien, tepRa }, null, 2));
const phanTuDienChuan = ducTuDienChuan && kq.tuDienChuan
  ? ` · ${kq.tomTat.soDucTuDienChuan} đúc từ điển chuẩn · ${kq.tomTat.soTuChoiTuDienChuan} từ chối đúc`
  : '';
console.log(`Ngủ đêm: ${tongTen} tên · ${soChotBoSung} chốt bổ sung · ${soVaoHangCho} vào hàng chờ · ${soGhiDeKetLuan} tên ghi đè kết luận của người đọc${phanTuDienChuan}`);
