import fs from 'fs';
import path from 'path';

/**
 * Việc 17: bộ sửa khuôn cho kết quả "đọc một lần" do Studio ghi
 */

const args = {};
process.argv.slice(2).forEach((val, index, array) => {
  if (val.startsWith('--')) {
    const key = val.slice(2);
    const nextVal = array[index + 1];
    if (nextVal && !nextVal.startsWith('--')) {
      args[key] = nextVal;
    }
  }
});

const dir = args.dir;
const nguongFile = args.nguong;

if (!dir || !nguongFile) {
  process.exit(1);
}

// Load NGUONGs
const nguongs = [];
try {
  const nguongLines = fs.readFileSync(nguongFile, 'utf8').split('\n');
  for (const line of nguongLines) {
    if (!line.trim()) continue;
    const obj = JSON.parse(line);
    if (obj.loai === 'NGUONG') {
      nguongs.push(obj);
    }
  }
} catch (e) {
  process.exit(1);
}

const counts = {
  soDaSua: 0,
  soKhongSua: 0,
  moNghiaThuong: 0,
  nguongThanhDinhNghia: 0,
  coKhongTruc: 0,
  boTuPhanBien: 0,
  doiTenNguoiDoc: 0
};

function findNguongId(nut) {
  if (!nut) return [];

  // 1. Lấy các NGUONG có nut trùng với nut của object
  const direct = nguongs.filter(n => n.nut === nut);
  if (direct.length > 0) return direct.map(n => n.id);

  // 2. Nếu không có cái nào, nút là bieu: kèm mã 8 chữ số tận cùng bằng 00, thì thử nút bỏ hai chữ số cuối
  if (typeof nut === 'string' && nut.startsWith('bieu:') && nut.length === 13 && nut.endsWith('00')) {
    const shortNut = nut.slice(0, -2);
    const short = nguongs.filter(n => n.nut === shortNut);
    if (short.length > 0) return short.map(n => n.id);
  }

  return [];
}

function applyLaws(obj) {
  if (obj === null || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      obj[i] = applyLaws(obj[i]);
    }
    return obj;
  }

  // Law 1 & 2: soDaSua / soKhongSua
  if (obj.loai === 'DIEU_KIEN' && (obj.kieu === 'SO' || obj.phepSo !== undefined || obj.giaTri !== undefined || obj.donVi !== undefined || obj.mo === 'NGUONG')) {
    const ids = findNguongId(obj.nut);
    if (ids.length === 1) {
      obj.nguong = ids[0];
      obj.kieu = 'SO';
      obj.mo = 'NGUONG';
      delete obj.truc;
      delete obj.phepSo;
      delete obj.giaTri;
      delete obj.donVi;
      delete obj.moNguon;
      delete obj.moNguonVanTay;
      delete obj.tap;
      delete obj.daTri;
      counts.soDaSua++;
    } else {
      counts.soKhongSua++;
    }
  }

  // Law 3: moNghiaThuong
  if (obj.loai === 'DIEU_KIEN' && (obj.mo === 'CHU_NGHIA_THONG_THUONG' || obj.mo === 'NGHIA_THONG_THUONG')) {
    obj.mo = 'NGHIA_THUONG';
    counts.moNghiaThuong++;
  }

  // Law 4: nguongThanhDinhNghia
  if (obj.loai === 'DIEU_KIEN' && obj.mo === 'NGUONG' && obj.kieu !== 'SO' && obj.moNguon !== undefined) {
    obj.mo = 'DINH_NGHIA_LUAT';
    counts.nguongThanhDinhNghia++;
  }

  // Law 5: coKhongTruc
  if (obj.loai === 'DIEU_KIEN' && obj.kieu === 'CO_KHONG' && obj.truc !== undefined) {
    delete obj.truc;
    counts.coKhongTruc++;
  }

  // Law 6: boTuPhanBien
  if (obj.nguoiDoc !== undefined && (obj.phanBien !== undefined || obj.nguoiPhanBien !== undefined || obj.soVongPhanBien !== undefined)) {
    const npb = obj.nguoiPhanBien;
    if (npb === undefined || npb === null || npb === '' || (typeof npb === 'string' && npb.includes('neon'))) {
      delete obj.phanBien;
      delete obj.nguoiPhanBien;
      delete obj.dongYPhanBien;
      delete obj.soVongPhanBien;
      counts.boTuPhanBien++;
    }
  }

  // Law 7: doiTenNguoiDoc
  if (obj.nguoiDoc === 'gemini-4-neon' || obj.nguoiDoc === 'gemini-4-neon-max') {
    obj.nguoiDoc = 'gemini-4-neon-high';
    counts.doiTenNguoiDoc++;
  }

  // Recurse into children
  for (const key in obj) {
    if (typeof obj[key] === 'object') {
      obj[key] = applyLaws(obj[key]);
    }
  }

  return obj;
}

// Process files in directory
const files = fs.readdirSync(dir);
for (const file of files) {
  const filePath = path.join(dir, file);
  if (file.endsWith('.json')) {
    const contentStr = fs.readFileSync(filePath, 'utf8');
    if (!contentStr.trim()) continue;
    let content = JSON.parse(contentStr);
    content = applyLaws(content);
    fs.writeFileSync(filePath, JSON.stringify(content, null, 2) + '\n');
  } else if (file.endsWith('.jsonl')) {
    const lines = fs.readFileSync(filePath, 'utf8').split('\n');
    const newLines = [];
    for (const line of lines) {
      if (!line.trim()) {
        newLines.push(line);
        continue;
      }
      let obj = JSON.parse(line);
      obj = applyLaws(obj);
      newLines.push(JSON.stringify(obj));
    }
    fs.writeFileSync(filePath, newLines.join('\n') + (newLines.length > 0 && newLines[newLines.length - 1] !== '' ? '\n' : ''));
  }
}

process.stdout.write(JSON.stringify(counts) + '\n');
process.exit(0);
