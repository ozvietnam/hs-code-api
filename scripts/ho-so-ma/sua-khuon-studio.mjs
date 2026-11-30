import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const dirArg = args.find(a => a.startsWith('--dir='));
const dir = dirArg ? dirArg.split('=')[1] : (args[args.indexOf('--dir') + 1]);
const nguongArg = args.find(a => a.startsWith('--nguong='));
const nguongPath = nguongArg ? nguongArg.split('=')[1] : (args[args.indexOf('--nguong') + 1]);

if (!dir || !nguongPath) {
  console.error('Usage: node sua-khuon-studio.mjs --dir <dir> --nguong <file>');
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

const thresholdsMap = new Map();
try {
  const nguongContent = fs.readFileSync(nguongPath, 'utf8');
  const nguongLines = nguongContent.split(/\r?\n/).filter(Boolean);
  for (const line of nguongLines) {
    try {
      const obj = JSON.parse(line.trim());
      if (obj.loai === 'NGUONG') {
        if (!thresholdsMap.has(obj.nut)) {
          thresholdsMap.set(obj.nut, []);
        }
        thresholdsMap.get(obj.nut).push(obj.id);
      }
    } catch (e) {}
  }
} catch (e) {}

function findNguongId(nut) {
  if (!nut) return null;
  let matches = thresholdsMap.get(nut) || [];
  if (matches.length === 0 && nut.startsWith('bieu:') && nut.length === 13 && nut.endsWith('00')) {
    const shortened = nut.slice(0, -2);
    matches = thresholdsMap.get(shortened) || [];
  }
  return matches.length === 1 ? matches[0] : null;
}

function processObject(obj) {
  if (typeof obj !== 'object' || obj === null) return obj;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      obj[i] = processObject(obj[i]);
    }
    return obj;
  }

  // 1. soDaSua / soKhongSua
  if (obj.loai === 'DIEU_KIEN' && (obj.kieu === 'SO' || 'phepSo' in obj || 'giaTri' in obj || 'donVi' in obj || obj.mo === 'NGUONG')) {
    const id = findNguongId(obj.nut);
    if (id) {
      obj.nguong = id;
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

  // 2. moNghiaThuong
  if (obj.loai === 'DIEU_KIEN' && (obj.mo === 'CHU_NGHIA_THONG_THUONG' || obj.mo === 'NGHIA_THONG_THUONG')) {
    obj.mo = 'NGHIA_THUONG';
    counts.moNghiaThuong++;
  }

  // 3. nguongThanhDinhNghia
  if (obj.loai === 'DIEU_KIEN' && obj.mo === 'NGUONG' && obj.kieu !== 'SO' && 'moNguon' in obj) {
    obj.mo = 'DINH_NGHIA_LUAT';
    counts.nguongThanhDinhNghia++;
  }

  // 4. coKhongTruc
  if (obj.loai === 'DIEU_KIEN' && obj.kieu === 'CO_KHONG' && 'truc' in obj) {
    delete obj.truc;
    counts.coKhongTruc++;
  }

  // 5. boTuPhanBien
  const phanBienKeys = ['phanBien', 'nguoiPhanBien', 'dongYPhanBien', 'soVongPhanBien'];
  const hasPhanBien = phanBienKeys.some(k => k in obj);
  if (hasPhanBien) {
    const npb = obj.nguoiPhanBien;
    if (!npb || (typeof npb === 'string' && npb.includes('neon'))) {
      phanBienKeys.forEach(k => delete obj[k]);
      counts.boTuPhanBien++;
    }
  }

  // 6. doiTenNguoiDoc
  if (obj.nguoiDoc === 'gemini-4-neon' || obj.nguoiDoc === 'gemini-4-neon-max') {
    obj.nguoiDoc = 'gemini-4-neon-high';
    counts.doiTenNguoiDoc++;
  }

  // Recurse
  for (const key in obj) {
    obj[key] = processObject(obj[key]);
  }

  return obj;
}

function walkDir(currentDir) {
  const files = fs.readdirSync(currentDir);
  for (const file of files) {
    const fullPath = path.join(currentDir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      walkDir(fullPath);
    } else if (file.endsWith('.json') || file.endsWith('.jsonl')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (file.endsWith('.json')) {
        try {
          const obj = JSON.parse(content);
          const processed = processObject(obj);
          fs.writeFileSync(fullPath, JSON.stringify(processed, null, 2) + '\n');
        } catch (e) {}
      } else {
        const lines = content.split(/\r?\n/).filter(Boolean);
        const processedLines = lines.map(line => {
          try {
            const obj = JSON.parse(line.trim());
            return JSON.stringify(processObject(obj));
          } catch (e) {
            return line;
          }
        });
        fs.writeFileSync(fullPath, processedLines.join('\n') + '\n');
      }
    }
  }
}

walkDir(dir);
process.stdout.write(JSON.stringify(counts) + '\n');
process.exit(0);
