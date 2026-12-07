#!/usr/bin/env node
/**
 * scripts/hs-pack/build-hs-pack.mjs
 * Bộ biên dịch một chiều `hs-pack@v2` (Pha 2A):
 *   - Đọc dữ liệu nguồn sự thật duy nhất trên Git (`data/luat-goc`, `data/thuc-the/<ch>.jsonl`, `data/ho-so-ma/doc-mot-lan/<ch>/`),
 *     bỏ qua hoàn toàn tệp vector `.e5.json` nặng.
 *   - Biên dịch ảnh chụp bất biến `hs-pack-<bundleSha>.sqlite` (`node:sqlite` `STRICT` + 2 tầng `FTS5` có dấu / không dấu `đ/Đ -> d`),
 *     giữ nguyên 100 phần 100 chuỗi gốc trước `NFC` trong `van_ban_goc` để `slice(tu, den)` khớp tuyệt đối từng ký tự.
 *   - Chia nhỏ hồ sơ đọc một lần ra các gói nút cha tĩnh `nut-bac/<nut>.json` kẹp cứng trần `<= 8.192` byte (`8 KB`),
 *     tự động phân trang tất định `<nut>__p1.json`, `<nut>__p2.json` kèm `trangTiep` không làm rớt bất kỳ điều kiện nào.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { boDauTiengViet, chuanKhopThucThe, tenTepGocNut } from './reader-hs-pack.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const GOC_MAC_DINH = path.resolve(__dirname, '..', '..');
export const TRAN_GOI_BYTE = 8192;

const BANG_PHAN_CHUONG = [
  ['I', ['01', '02', '03', '04', '05']],
  ['II', ['06', '07', '08', '09', '10', '11', '12', '13', '14']],
  ['III', ['15']],
  ['IV', ['16', '17', '18', '19', '20', '21', '22', '23', '24']],
  ['V', ['25', '26', '27']],
  ['VI', ['28', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38']],
  ['VII', ['39', '40']],
  ['VIII', ['41', '42', '43']],
  ['IX', ['44', '45', '46']],
  ['X', ['47', '48', '49']],
  ['XI', ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '62', '63']],
  ['XII', ['64', '65', '66', '67']],
  ['XIII', ['68', '69', '70']],
  ['XIV', ['71']],
  ['XV', ['72', '73', '74', '75', '76', '78', '79', '80', '81', '82', '83']],
  ['XVI', ['84', '85']],
  ['XVII', ['86', '87', '88', '89']],
  ['XVIII', ['90', '91', '92']],
  ['XIX', ['93']],
  ['XX', ['94', '95', '96']],
  ['XXI', ['97']],
];

const CHUONG_SANG_PHAN = Object.fromEntries(
  BANG_PHAN_CHUONG.flatMap(([phan, ds]) => ds.map((ch) => [ch, phan])),
);

const LOP_KHO_THUC_THE = {
  bieu: 'LUAT',
  chuong: 'LUAT',
  phan: 'LUAT',
  gir: 'LUAT',
  pn: 'HUONG_DAN',
  nhom: 'HUONG_DAN',
  sen: 'HUONG_DAN',
  wco: 'HUONG_DAN',
};

const MANG_TRANG_NUT_BAC = [
  'con',
  'dieuKienTaiNut',
  'dieuKienCon',
  'giaiChong',
  'diemMoHo',
  'canCu',
  'phamVi',
  'loaiTru',
  'dinhNghiaCungPhan',
  'uuTien',
  'trucChinh',
  'canhTranh',
  'tenKhac',
];

function sha256Hex(duLieu) {
  return crypto.createHash('sha256').update(duLieu, 'utf8').digest('hex');
}

function khoCuaId(id) {
  return String(id ?? '').split(':')[0];
}

function nutCuaCauId(id) {
  const s = String(id ?? '');
  const i = s.lastIndexOf('#');
  return i < 0 ? s : s.slice(0, i);
}

function docJsonl(duongDan) {
  if (!fs.existsSync(duongDan)) return [];
  const raw = fs.readFileSync(duongDan, 'utf8');
  const ra = [];
  for (const dong of raw.split('\n')) {
    if (!dong.trim()) continue;
    ra.push(JSON.parse(dong));
  }
  return ra;
}

function layGitSha(gocDir) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: gocDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}

function danhSachChuongMacDinh(gocDir) {
  const dir = path.join(gocDir, 'data', 'ho-so-ma', 'doc-mot-lan');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{2}$/.test(f) && fs.statSync(path.join(dir, f)).isDirectory())
    .sort();
}

function chuanDanhSachChuong(gocDir, chuongInput) {
  if (!chuongInput || (Array.isArray(chuongInput) && chuongInput.length === 0)) {
    return { dsChuong: danhSachChuongMacDinh(gocDir), locTheoChuong: false };
  }
  const mang = Array.isArray(chuongInput) ? chuongInput : String(chuongInput).split(',');
  const dsChuong = [
    ...new Set(
      mang
        .map((x) => String(x).trim())
        .filter(Boolean)
        .map((x) => x.padStart(2, '0')),
    ),
  ].sort();
  if (!dsChuong.length) {
    throw new Error('Danh sách --chuong rỗng hoặc không hợp lệ.');
  }
  return { dsChuong, locTheoChuong: true };
}

/** Kiểm tra một nút trong `luat-goc` có thuộc phạm vi tập chương đã lọc hay không. */
function nutThuocTapChuong(nutId, tapChuong, tapPhan) {
  const s = String(nutId ?? '');
  if (s.startsWith('gir:') || s.startsWith('sen:md:')) return true;
  let m = /^(?:sen:)?phan:([IVX]+)(?::|$)/.exec(s);
  if (m) return tapPhan.has(m[1]);
  m = /^(?:sen:)?chuong:(\d{2})(?::|$)/.exec(s);
  if (m) return tapChuong.has(m[1]);
  m = /^(?:bieu|nhom|pn|wco|sen):(\d{2})\d*(?::|$)/.exec(s);
  if (m) return tapChuong.has(m[1]);
  m = /^tb:[^:]+:(\d{2})\d*$/.exec(s);
  if (m) return tapChuong.has(m[1]);
  return false;
}

/** Tách một chuỗi dài thành các đoạn an toàn theo số ký tự Unicode codepoint. */
function catTheoCodepoint(str, maxCodepoints = 1600) {
  const cps = [...str];
  const manh = [];
  for (let i = 0; i < cps.length; i += maxCodepoints) {
    manh.push(cps.slice(i, i + maxCodepoints).join(''));
  }
  return manh;
}

/**
 * Chia một gói nút cha thành 1 hoặc nhiều tệp JSON (`<tenGoc>.json`, `<tenGoc>__p1.json`, ...)
 * đảm bảo MỌI tệp đều `<= TRAN_GOI_BYTE` (`8.192` byte) và ghép lại qua `ghepGoiNutBac` bảo toàn 100 phần 100 dữ liệu.
 */
export function chiaTrangGoiNut(goiDayDu, tranByte = TRAN_GOI_BYTE) {
  const tenGoc = tenTepGocNut(goiDayDu.nut);
  const tenTepTrang = (chiSoTrang) => (chiSoTrang === 0 ? `${tenGoc}.json` : `${tenGoc}__p${chiSoTrang}.json`);
  const trangTiepGia = `${tenGoc}__p9999.json`;

  const taoKhungTrang = (chiSoTrang) => {
    const laTrangDau = chiSoTrang === 0;
    const khung = {
      khuon: 'hs-pack-nut-bac@v2',
      nut: goiDayDu.nut,
      cha: goiDayDu.cha ?? null,
      chuong: goiDayDu.chuong,
      ...(laTrangDau && goiDayDu.phan ? { phan: goiDayDu.phan } : {}),
      loaiNut: goiDayDu.loaiNut,
      ten: laTrangDau ? goiDayDu.ten : String(goiDayDu.ten ?? '').slice(0, 160),
      ...(laTrangDau && goiDayDu.vanTayGoi ? { vanTayGoi: goiDayDu.vanTayGoi } : {}),
      tep: tenTepTrang(chiSoTrang),
      trang: chiSoTrang,
      tongTrang: 9999,
      trangTiep: trangTiepGia,
    };
    return khung;
  };

  // Thử trường hợp phổ biến nhất: toàn bộ gói vừa gọn 1 trang duy nhất
  const thuMotTrang = {
    khuon: 'hs-pack-nut-bac@v2',
    nut: goiDayDu.nut,
    cha: goiDayDu.cha ?? null,
    chuong: goiDayDu.chuong,
    ...(goiDayDu.phan ? { phan: goiDayDu.phan } : {}),
    loaiNut: goiDayDu.loaiNut,
    ten: goiDayDu.ten,
    ...(goiDayDu.vanTayGoi ? { vanTayGoi: goiDayDu.vanTayGoi } : {}),
    tep: `${tenGoc}.json`,
    trang: 0,
    tongTrang: 1,
    trangTiep: null,
  };
  for (const kenh of MANG_TRANG_NUT_BAC) {
    if (Array.isArray(goiDayDu[kenh]) && goiDayDu[kenh].length > 0) {
      thuMotTrang[kenh] = goiDayDu[kenh];
    }
  }
  const chuoiMotTrang = JSON.stringify(thuMotTrang);
  if (Buffer.byteLength(chuoiMotTrang, 'utf8') <= tranByte) {
    return [{ tenTep: `${tenGoc}.json`, noiDung: chuoiMotTrang, soByte: Buffer.byteLength(chuoiMotTrang, 'utf8') }];
  }

  // Trường hợp gói vượt 8.192 byte -> chuẩn bị danh sách phần tử (tách mảnh nếu có mục đơn lẻ siêu lớn)
  const hangDoiMuc = []; // [{ kenh, giaTri }]
  const khungRongMau = taoKhungTrang(1);
  const tranNoiDungDon = tranByte - Buffer.byteLength(JSON.stringify(khungRongMau), 'utf8') - 96;

  for (const kenh of MANG_TRANG_NUT_BAC) {
    const mang = goiDayDu[kenh];
    if (!Array.isArray(mang) || mang.length === 0) continue;
    for (let idx = 0; idx < mang.length; idx += 1) {
      const muc = mang[idx];
      const jsonMuc = JSON.stringify(muc);
      const mucBytes = Buffer.byteLength(jsonMuc, 'utf8');
      if (mucBytes <= tranNoiDungDon) {
        hangDoiMuc.push({ kenh, giaTri: muc, mucBytes });
      } else {
        const cacDoan = catTheoCodepoint(jsonMuc, 1500);
        for (let p = 0; p < cacDoan.length; p += 1) {
          const manhObj = {
            __manhLon: true,
            kenh,
            chiSo: idx,
            phan: p,
            tongPhan: cacDoan.length,
            chuoi: cacDoan[p],
          };
          hangDoiMuc.push({
            kenh,
            giaTri: manhObj,
            mucBytes: Buffer.byteLength(JSON.stringify(manhObj), 'utf8'),
          });
        }
      }
    }
  }

  const chiPhiKenhMoi = Object.fromEntries(
    MANG_TRANG_NUT_BAC.map((k) => [k, Buffer.byteLength(JSON.stringify(k), 'utf8') + 4]),
  );

  const trang0 = taoKhungTrang(0);
  const cacTrang = [trang0];
  let soByteHienTai = Buffer.byteLength(JSON.stringify(trang0), 'utf8');

  for (const { kenh, giaTri, mucBytes } of hangDoiMuc) {
    const trangHienTai = cacTrang[cacTrang.length - 1];
    const daCoKenh = Array.isArray(trangHienTai[kenh]);
    const tangThem = (daCoKenh ? 1 : chiPhiKenhMoi[kenh]) + mucBytes;

    if (soByteHienTai + tangThem <= tranByte) {
      if (!daCoKenh) trangHienTai[kenh] = [];
      trangHienTai[kenh].push(giaTri);
      soByteHienTai += tangThem;
    } else {
      const trangMoi = taoKhungTrang(cacTrang.length);
      const byteKhungMoi = Buffer.byteLength(JSON.stringify(trangMoi), 'utf8');
      const byteTrangMoi = byteKhungMoi + chiPhiKenhMoi[kenh] + mucBytes;
      if (byteTrangMoi > tranByte) {
        throw new Error(`Phần tử đơn tại ${goiDayDu.nut}.${kenh} vẫn vượt trần ${tranByte} byte sau tách mảnh.`);
      }
      trangMoi[kenh] = [giaTri];
      cacTrang.push(trangMoi);
      soByteHienTai = byteTrangMoi;
    }
  }

  const tongTrang = cacTrang.length;
  const ketQua = [];
  for (let i = 0; i < tongTrang; i += 1) {
    const tr = cacTrang[i];
    tr.tep = tenTepTrang(i);
    tr.trang = i;
    tr.tongTrang = tongTrang;
    tr.trangTiep = i + 1 < tongTrang ? tenTepTrang(i + 1) : null;
    const noiDung = JSON.stringify(tr);
    const soByte = Buffer.byteLength(noiDung, 'utf8');
    if (soByte > tranByte) {
      throw new Error(`Gói ${tr.tep} vượt trần ${tranByte} byte (${soByte} byte).`);
    }
    ketQua.push({ tenTep: tr.tep, noiDung, soByte });
  }
  return ketQua;
}

/**
 * Sinh toàn bộ gói nút cha `nut-bac/` cho một chương từ `data/ho-so-ma/doc-mot-lan/<ch>/` và cây `bieu.jsonl`.
 */
function sinhNutBacChoChuong({ gocDir, ch, bieuTheoId, conBieuTheoCha }) {
  const dirCh = path.join(gocDir, 'data', 'ho-so-ma', 'doc-mot-lan', ch);
  if (!fs.existsSync(dirCh)) return { cacTep: [], canhBoSung: [] };

  const chuongJson = JSON.parse(fs.readFileSync(path.join(dirCh, 'chuong.json'), 'utf8'));
  const tepNhom4 = fs
    .readdirSync(dirCh)
    .filter((f) => /^\d{4}\.json$/.test(f))
    .sort();

  const nhomJsonTheoNut = new Map();
  const ma8Meta = new Map();
  const ma6Meta = new Map();
  for (const f of tepNhom4) {
    const g = JSON.parse(fs.readFileSync(path.join(dirCh, f), 'utf8'));
    const nut4 = g.nhom?.nut || `bieu:${f.slice(0, 4)}`;
    nhomJsonTheoNut.set(nut4, g);
    for (const m6 of g.ma6 || []) if (m6?.ma) ma6Meta.set(m6.ma, m6);
    for (const m8 of g.ma8 || []) if (m8?.ma) ma8Meta.set(m8.ma, m8);
  }

  const bangAnhEm = docJsonl(path.join(dirCh, 'bang-anh-em.jsonl'));
  const anhEmMetaTheoNut = new Map();
  for (const bae of bangAnhEm) {
    for (const ae of bae.anhEm || []) {
      if (ae?.nut && !anhEmMetaTheoNut.has(ae.nut)) {
        anhEmMetaTheoNut.set(ae.nut, {
          laLoaiKhac: !!ae.laLoaiKhac,
          dieuKienIds: ae.dieuKienIds || [],
          ...(ae.cauHoiToiThieu ? { cauHoiToiThieu: ae.cauHoiToiThieu } : {}),
        });
      }
    }
  }

  const tenKhacTheoNut = new Map();
  for (const tk of docJsonl(path.join(dirCh, 'ten-khac.jsonl'))) {
    if (!tk?.ma) continue;
    if (!tenKhacTheoNut.has(tk.ma)) tenKhacTheoNut.set(tk.ma, []);
    tenKhacTheoNut.get(tk.ma).push(tk);
  }

  // Hợp nhất không trùng lặp toàn bộ điều kiện / giải chồng / cạnh tranh của chương
  const mapDieuKien = new Map();
  for (const d of docJsonl(path.join(dirCh, 'dieu-kien.jsonl'))) {
    if (d?.id) mapDieuKien.set(d.id, d);
  }
  for (const g of nhomJsonTheoNut.values()) {
    for (const d of g.dieuKien || []) {
      if (d?.id && !mapDieuKien.has(d.id)) mapDieuKien.set(d.id, d);
    }
  }
  for (const bae of bangAnhEm) {
    for (const gc of bae.giaiChong || []) {
      if (gc?.id && !mapDieuKien.has(gc.id)) {
        mapDieuKien.set(gc.id, { ...gc, nut: gc.nut || bae.cha, loai: 'GIAI_CHONG' });
      }
    }
  }

  // Hợp nhất không trùng lặp toàn bộ điểm mơ hồ của chương
  const mapDiemMoHo = new Map();
  for (const m of docJsonl(path.join(dirCh, 'diem-mo-ho.jsonl'))) {
    if (m?.id) mapDiemMoHo.set(m.id, m);
  }
  for (const m of chuongJson.diemMoHo || []) {
    if (m?.id && !mapDiemMoHo.has(m.id)) mapDiemMoHo.set(m.id, m);
  }
  for (const g of nhomJsonTheoNut.values()) {
    for (const m of g.diemMoHo || []) {
      if (m?.id && !mapDiemMoHo.has(m.id)) mapDiemMoHo.set(m.id, m);
    }
  }

  // Xác định toàn bộ tập nút cha trong chương: `chuong:<ch>` + mọi nhóm 4 số + mọi nút biểu có con
  const nutGocChuong = `chuong:${ch}`;
  const dsNhom4Id = [...new Set([...(conBieuTheoCha.get(nutGocChuong) || []), ...nhomJsonTheoNut.keys()])].sort();

  const tapNutCha = new Set([nutGocChuong]);
  const thuTuNutCha = [nutGocChuong];

  function duyetCayNhom(nutId) {
    const conIds = conBieuTheoCha.get(nutId) || [];
    if (conIds.length > 0 || /^bieu:\d{4}$/.test(nutId)) {
      if (!tapNutCha.has(nutId)) {
        tapNutCha.add(nutId);
        thuTuNutCha.push(nutId);
      }
    }
    for (const cid of conIds) duyetCayNhom(cid);
  }
  for (const n4 of dsNhom4Id) duyetCayNhom(n4);

  function timChaTrongChuong(nutId) {
    if (nutId === nutGocChuong) return null;
    if (bieuTheoId.has(nutId)) {
      const chaThuc = bieuTheoId.get(nutId).cha;
      const chaChuan = chaThuc === `bieu:${ch}` ? nutGocChuong : chaThuc;
      if (chaChuan && tapNutCha.has(chaChuan)) return chaChuan;
    }
    const m = /^bieu:(\d+)/.exec(String(nutId || ''));
    if (m) {
      let so = m[1];
      while (so.length > 4) {
        so = so.slice(0, -1);
        const ungVien = `bieu:${so}`;
        if (tapNutCha.has(ungVien)) return ungVien;
      }
      const n4 = `bieu:${m[1].slice(0, 4)}`;
      if (tapNutCha.has(n4) && nutId !== n4) return n4;
    }
    return nutGocChuong;
  }

  // Khởi tạo khung dữ liệu cho từng nút cha
  const goiTheoNutCha = new Map();
  for (const nutCha of thuTuNutCha) {
    if (nutCha === nutGocChuong) {
      const conChuong = dsNhom4Id.map((n4) => ({
        nut: n4,
        ten: nhomJsonTheoNut.get(n4)?.nhom?.ten || bieuTheoId.get(n4)?.nguyenVan || '',
        laLa: (conBieuTheoCha.get(n4) || []).length === 0,
      }));
      goiTheoNutCha.set(nutCha, {
        nut: nutGocChuong,
        cha: chuongJson.phan ? `phan:${chuongJson.phan}` : null,
        chuong: ch,
        phan: chuongJson.phan || CHUONG_SANG_PHAN[ch] || null,
        loaiNut: 'CHUONG',
        ten: chuongJson.ten || bieuTheoId.get(`bieu:${ch}`)?.nguyenVan || '',
        vanTayGoi: chuongJson.vanTayGoi || null,
        con: conChuong,
        dieuKienTaiNut: [],
        dieuKienCon: [],
        giaiChong: [],
        diemMoHo: [],
        canCu: chuongJson.canCu || [],
        phamVi: chuongJson.phamVi || [],
        loaiTru: chuongJson.loaiTru || [],
        dinhNghiaCungPhan: chuongJson.dinhNghia || [],
        uuTien: chuongJson.uuTien || [],
        trucChinh: chuongJson.trucChinh || [],
        canhTranh: chuongJson.canhTranh || [],
        tenKhac: tenKhacTheoNut.get(nutGocChuong) || [],
      });
    } else {
      const laNhom4 = /^bieu:\d{4}$/.test(nutCha);
      const nhomObj = laNhom4 ? nhomJsonTheoNut.get(nutCha)?.nhom : null;
      const conIds = conBieuTheoCha.get(nutCha) || [];
      const conList = conIds.map((cid) => {
        const laLa = (conBieuTheoCha.get(cid) || []).length === 0;
        const m8 = ma8Meta.get(cid);
        const m6 = ma6Meta.get(cid);
        const ae = anhEmMetaTheoNut.get(cid);
        return {
          nut: cid,
          ten: m8?.ten || m6?.ten || bieuTheoId.get(cid)?.nguyenVan || '',
          laLa,
          laLoaiKhac: Boolean(m8?.laLoaiKhac ?? m6?.laLoaiKhac ?? ae?.laLoaiKhac),
          ...(m8?.ketQua || m6?.ketQua ? { ketQua: m8?.ketQua || m6?.ketQua } : {}),
          ...(m8?.cauHoi || m6?.cauHoi ? { cauHoi: m8?.cauHoi || m6?.cauHoi } : {}),
          ...(m8?.dieuKienIds || m6?.dieuKienIds || ae?.dieuKienIds
            ? { dieuKienIds: m8?.dieuKienIds || m6?.dieuKienIds || ae?.dieuKienIds }
            : {}),
        };
      });

      goiTheoNutCha.set(nutCha, {
        nut: nutCha,
        cha: timChaTrongChuong(nutCha),
        chuong: ch,
        phan: CHUONG_SANG_PHAN[ch] || null,
        loaiNut: laNhom4 ? 'NHOM_4' : nutCha.includes(':td') ? 'TIEU_DE' : 'PHAN_NHOM',
        ten: nhomObj?.ten || bieuTheoId.get(nutCha)?.nguyenVan || '',
        vanTayGoi: nhomObj?.vanTayGoi || null,
        con: conList,
        dieuKienTaiNut: [],
        dieuKienCon: [],
        giaiChong: [],
        diemMoHo: [],
        canCu: nhomObj?.canCu || [],
        tenKhac: [
          ...(tenKhacTheoNut.get(nutCha) || []),
          ...conIds.filter((cid) => (conBieuTheoCha.get(cid) || []).length === 0).flatMap((cid) => tenKhacTheoNut.get(cid) || []),
        ],
      });
    }
  }

  // Phân bổ 100 phần 100 điều kiện / giải chồng / cạnh tranh vào đúng nút cha (không trùng, không sót)
  for (const d of mapDieuKien.values()) {
    const nut = d.nut;
    if (d.loai === 'GIAI_CHONG') {
      const dich = tapNutCha.has(nut) ? nut : timChaTrongChuong(nut);
      goiTheoNutCha.get(dich).giaiChong.push(d);
    } else if (nut === nutGocChuong || /^bieu:\d{4}$/.test(String(nut || ''))) {
      const dich = tapNutCha.has(nut) ? nut : nutGocChuong;
      goiTheoNutCha.get(dich).dieuKienTaiNut.push(d);
    } else {
      const dich = timChaTrongChuong(nut);
      goiTheoNutCha.get(dich).dieuKienCon.push(d);
    }
  }

  // Phân bổ 100 phần 100 điểm mơ hồ vào đúng nút cha
  for (const m of mapDiemMoHo.values()) {
    const dich = tapNutCha.has(m.nut) ? m.nut : timChaTrongChuong(m.nut);
    goiTheoNutCha.get(dich).diemMoHo.push(m);
  }

  // Trích cạnh định nghĩa cùng Phần từ `chuong.json.dinhNghia` cho bảng `canh_luat`
  const canhBoSung = [];
  for (const dn of chuongJson.dinhNghia || []) {
    for (const cc of dn.canCu || []) {
      if (!cc?.idCau) continue;
      const denNut = nutCuaCauId(cc.idCau);
      if (denNut && denNut !== nutGocChuong) {
        canhBoSung.push({
          tu_id: nutGocChuong,
          loai: 'DINH_NGHIA_CUNG_PHAN',
          den_id: denNut,
          cau_bang_chung: cc.idCau,
          hieu_luc_tu: null,
          hieu_luc_den: null,
        });
      }
    }
  }

  // Chia trang <= 8.192 byte cho từng nút cha theo đúng thứ tự tất định
  const cacTep = [];
  for (const nutCha of thuTuNutCha) {
    const goi = goiTheoNutCha.get(nutCha);
    const trangs = chiaTrangGoiNut(goi, TRAN_GOI_BYTE);
    for (const t of trangs) cacTep.push(t);
  }

  return { cacTep, canhBoSung };
}

/**
 * Biên dịch ảnh chụp `hs-pack@v2` (`hs-pack-<bundleSha>.sqlite` + `nut-bac/*.json`).
 * @param {{
 *   gocDir?: string,
 *   outDir: string,
 *   chapters?: string[] | string | null,
 *   gitSha?: string,
 *   builtAt?: string,
 * }} thamSo
 */
export function buildHsPack({
  gocDir = GOC_MAC_DINH,
  outDir,
  chapters = null,
  gitSha = null,
  builtAt = null,
} = {}) {
  if (!outDir) throw new Error('Cần truyền outDir cho buildHsPack.');
  const goc = path.resolve(gocDir);
  const dich = path.resolve(outDir);
  const nutBacDir = path.join(dich, 'nut-bac');
  fs.mkdirSync(nutBacDir, { recursive: true });

  const t0 = performance.now();
  const { dsChuong, locTheoChuong } = chuanDanhSachChuong(goc, chapters);
  const tapChuong = new Set(dsChuong);
  const tapPhan = new Set(dsChuong.map((c) => CHUONG_SANG_PHAN[c]).filter(Boolean));

  // ── 1. Đọc văn bản gốc (`data/luat-goc/*.jsonl`) — GIỮ NGUYÊN VĂN TRƯỚC NFC ──
  const dirLuatGoc = path.join(goc, 'data', 'luat-goc');
  const tepLuatGoc = fs
    .readdirSync(dirLuatGoc)
    .filter((f) => f.endsWith('.jsonl'))
    .sort();

  const vanBanGocMap = new Map(); // nut_id -> { nut_id, kho, nguyen_van_goc, sha256_goc, cha }
  const bieuTheoId = new Map();
  const conBieuTheoCha = new Map();

  for (const tenTep of tepLuatGoc) {
    for (const o of docJsonl(path.join(dirLuatGoc, tenTep))) {
      if (!o?.id || typeof o.nguyenVan !== 'string') continue;
      if (tenTep === 'bieu.jsonl') {
        bieuTheoId.set(o.id, o);
        const mCh = /^bieu:(\d{2})$/.exec(o.cha || '');
        const chaChuan = mCh ? `chuong:${mCh[1]}` : o.cha;
        if (chaChuan) {
          if (!conBieuTheoCha.has(chaChuan)) conBieuTheoCha.set(chaChuan, []);
          conBieuTheoCha.get(chaChuan).push(o.id);
        }
      }
      if (locTheoChuong && !nutThuocTapChuong(o.id, tapChuong, tapPhan)) continue;
      vanBanGocMap.set(o.id, {
        nut_id: o.id,
        kho: khoCuaId(o.id),
        nguyen_van_goc: o.nguyenVan, // BẤT BIẾN: nguyên gốc trước NFC!
        sha256_goc: sha256Hex(o.nguyenVan),
        cha: o.cha || null,
      });
    }
  }
  const dsVanBanGoc = [...vanBanGocMap.values()].sort((a, b) => (a.nut_id < b.nut_id ? -1 : a.nut_id > b.nut_id ? 1 : 0));

  // ── 2. Đọc bảng toạ độ câu (`data/luat-goc/cau/*.jsonl`) và kiểm khớp slice(tu, den) ngay lúc build ──
  const dirCau = path.join(dirLuatGoc, 'cau');
  const tepCau = fs
    .readdirSync(dirCau)
    .filter((f) => f.endsWith('.jsonl'))
    .sort();

  const dsCauToaDo = [];
  for (const tenTep of tepCau) {
    for (const o of docJsonl(path.join(dirCau, tenTep))) {
      if (!o?.id || !Number.isInteger(o.tu) || !Number.isInteger(o.den)) continue;
      const nutId = nutCuaCauId(o.id);
      const vb = vanBanGocMap.get(nutId);
      if (!vb) continue;
      if (o.tu < 0 || o.den < o.tu || o.den > vb.nguyen_van_goc.length) {
        throw new Error(`Toạ độ câu lỗi lúc build tại ${o.id}: [${o.tu}, ${o.den}) ngoài độ dài ${vb.nguyen_van_goc.length}`);
      }
      const trichGoc = vb.nguyen_van_goc.slice(o.tu, o.den);
      const chuNfc = trichGoc.normalize('NFC');
      const chuKhongDau = boDauTiengViet(chuNfc);
      dsCauToaDo.push({
        cau_id: o.id,
        nut_id: nutId,
        kho: vb.kho,
        tu: o.tu,
        den: o.den,
        chu_nfc: chuNfc,
        chu_khong_dau: chuKhongDau,
      });
    }
  }
  dsCauToaDo.sort((a, b) => (a.cau_id < b.cau_id ? -1 : a.cau_id > b.cau_id ? 1 : 0));

  // ── 3. Đọc thực thể (`data/thuc-the/<ch>.jsonl`, BỎ QUA `.e5.json` nặng!) ──
  const dirThucThe = path.join(goc, 'data', 'thuc-the');
  const dsThucThe = [];
  for (const ch of dsChuong) {
    const tepTt = path.join(dirThucThe, `${ch}.jsonl`);
    if (!fs.existsSync(tepTt)) continue;
    for (const o of docJsonl(tepTt)) {
      if (!o?.id || typeof o.ten !== 'string') continue;
      const lopTen = o.lopTen || LOP_KHO_THUC_THE[khoCuaId(o.nguon)] || 'HUONG_DAN';
      dsThucThe.push({
        id: o.id,
        chuong: ch,
        ten: o.ten.normalize('NFC'),
        ngon: String(o.ngon || 'vi'),
        nguon: o.nguon ?? null,
        lop_ten: lopTen,
        ten_khac_json: JSON.stringify(o.tenKhac || []),
        thuoc_json: JSON.stringify(o.thuoc || []),
        dinh_nghia_json: JSON.stringify(o.dinhNghia || []),
        chot_json: o.chot != null ? JSON.stringify(o.chot) : null,
        hoi_khach_json: o.hoiKhach != null ? JSON.stringify(o.hoiKhach) : null,
        _tenKhacArr: o.tenKhac || [],
      });
    }
  }
  dsThucThe.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // ── 4. Sinh bộ gói nút cha tĩnh `nut-bac/<nut>.json` (`<= 8.192` byte) + gom cạnh định nghĩa ──
  const tatCaTepNutBac = [];
  const canhTuDocMotLan = [];
  for (const ch of dsChuong) {
    const { cacTep, canhBoSung } = sinhNutBacChoChuong({
      gocDir: goc,
      ch,
      bieuTheoId,
      conBieuTheoCha,
    });
    for (const t of cacTep) tatCaTepNutBac.push(t);
    for (const c of canhBoSung) canhTuDocMotLan.push(c);
  }
  tatCaTepNutBac.sort((a, b) => (a.tenTep < b.tenTep ? -1 : a.tenTep > b.tenTep ? 1 : 0));

  // Ghi các gói `nut-bac/*.json` ra đĩa
  let maxNutBacBytes = 0;
  for (const t of tatCaTepNutBac) {
    if (t.soByte > TRAN_GOI_BYTE) {
      throw new Error(`Vi phạm trần 8.192 byte tại ${t.tenTep}: ${t.soByte} byte`);
    }
    if (t.soByte > maxNutBacBytes) maxNutBacBytes = t.soByte;
    fs.writeFileSync(path.join(nutBacDir, t.tenTep), t.noiDung, 'utf8');
  }

  // ── 5. Đọc và hợp nhất bảng `canh_luat` (`nghia-canh/*.jsonl` + `CHA_CON` + `DINH_NGHIA_CUNG_PHAN`) ──
  const mapCanh = new Map();
  const themCanh = (c) => {
    const khoa = `${c.tu_id}\0${c.loai}\0${c.den_id}\0${c.cau_bang_chung ?? ''}`;
    if (!mapCanh.has(khoa)) mapCanh.set(khoa, c);
  };

  for (const vb of dsVanBanGoc) {
    if (vb.cha && vanBanGocMap.has(vb.cha)) {
      themCanh({
        tu_id: vb.cha,
        loai: 'CHA_CON',
        den_id: vb.nut_id,
        cau_bang_chung: null,
        hieu_luc_tu: null,
        hieu_luc_den: null,
      });
    }
  }

  const dirNghiaCanh = path.join(dirLuatGoc, 'nghia-canh');
  if (fs.existsSync(dirNghiaCanh)) {
    for (const f of fs.readdirSync(dirNghiaCanh).filter((x) => x.endsWith('.jsonl')).sort()) {
      for (const e of docJsonl(path.join(dirNghiaCanh, f))) {
        if (e?.trangThai !== 'KHOP' || !e.tu || !e.den || !e.loai) continue;
        const tuNut = nutCuaCauId(e.tu);
        if (locTheoChuong && !vanBanGocMap.has(tuNut) && !vanBanGocMap.has(e.den)) continue;
        themCanh({
          tu_id: tuNut,
          loai: e.loai,
          den_id: e.den,
          cau_bang_chung: e.tu,
          hieu_luc_tu: null,
          hieu_luc_den: null,
        });
      }
    }
  }

  for (const c of canhTuDocMotLan) themCanh(c);
  const dsCanhLuat = [...mapCanh.values()].sort((a, b) =>
    a.tu_id.localeCompare(b.tu_id) ||
    a.loai.localeCompare(b.loai) ||
    a.den_id.localeCompare(b.den_id) ||
    String(a.cau_bang_chung || '').localeCompare(String(b.cau_bang_chung || '')),
  );

  // ── 6. Tính `bundle_sha256` tất định 100 phần 100 từ nội dung dữ liệu (độc lập thời gian chạy) ──
  const hasher = crypto.createHash('sha256');
  hasher.update(`schema=hs-pack@v2\nchapters=${dsChuong.join(',')}\n`, 'utf8');
  for (const v of dsVanBanGoc) {
    hasher.update(`V|${v.nut_id}|${v.kho}|${v.sha256_goc}\n`, 'utf8');
  }
  for (const c of dsCauToaDo) {
    hasher.update(`C|${c.cau_id}|${c.nut_id}|${c.tu}|${c.den}|${sha256Hex(c.chu_nfc)}|${sha256Hex(c.chu_khong_dau)}\n`, 'utf8');
  }
  for (const e of dsCanhLuat) {
    hasher.update(`E|${e.tu_id}|${e.loai}|${e.den_id}|${e.cau_bang_chung ?? ''}\n`, 'utf8');
  }
  for (const t of dsThucThe) {
    hasher.update(
      `T|${t.id}|${t.chuong}|${sha256Hex(t.ten)}|${sha256Hex(t.ten_khac_json)}|${sha256Hex(t.thuoc_json)}|${sha256Hex(t.dinh_nghia_json)}\n`,
      'utf8',
    );
  }
  for (const nb of tatCaTepNutBac) {
    hasher.update(`N|${nb.tenTep}|${nb.soByte}|${sha256Hex(nb.noiDung)}\n`, 'utf8');
  }
  const bundleSha256 = hasher.digest('hex');

  // ── 7. Khởi tạo và nạp ảnh chụp SQLite (`hs-pack-<bundleSha>.sqlite`) ──
  const gitShaFinal = gitSha || layGitSha(goc);
  const builtAtFinal = builtAt || new Date().toISOString();
  const sqliteFileName = `hs-pack-${bundleSha256}.sqlite`;
  const sqlitePath = path.join(dich, sqliteFileName);
  const tmpSqlitePath = path.join(dich, `.tmp-${process.pid}-${Date.now()}-${bundleSha256.slice(0, 12)}.sqlite`);
  if (fs.existsSync(tmpSqlitePath)) fs.rmSync(tmpSqlitePath, { force: true });

  const db = new DatabaseSync(tmpSqlitePath);
  db.exec(`
    PRAGMA page_size = 4096;
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;
    PRAGMA temp_store = MEMORY;
    PRAGMA locking_mode = EXCLUSIVE;

    CREATE TABLE meta_pack (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    ) STRICT;

    CREATE TABLE van_ban_goc (
      nut_id TEXT PRIMARY KEY,
      kho TEXT NOT NULL,
      nguyen_van_goc TEXT NOT NULL,
      sha256_goc TEXT NOT NULL
    ) STRICT;

    CREATE TABLE cau_toa_do (
      cau_id TEXT PRIMARY KEY,
      nut_id TEXT NOT NULL,
      kho TEXT NOT NULL,
      tu INTEGER NOT NULL,
      den INTEGER NOT NULL,
      chu_nfc TEXT NOT NULL,
      chu_khong_dau TEXT NOT NULL
    ) STRICT;
    CREATE INDEX idx_cau_nut ON cau_toa_do(nut_id);

    CREATE VIRTUAL TABLE fts_co_dau USING fts5(
      cau_id UNINDEXED, nut_id UNINDEXED, kho UNINDEXED, chu_nfc,
      tokenize='unicode61 remove_diacritics 0'
    );

    CREATE VIRTUAL TABLE fts_khong_dau USING fts5(
      cau_id UNINDEXED, nut_id UNINDEXED, kho UNINDEXED, chu_khong_dau,
      tokenize='unicode61 remove_diacritics 2'
    );

    CREATE TABLE tu_vung_co_dau (
      tu TEXT PRIMARY KEY,
      so_cau INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE canh_luat (
      tu_id TEXT NOT NULL,
      loai TEXT NOT NULL,
      den_id TEXT NOT NULL,
      cau_bang_chung TEXT,
      hieu_luc_tu TEXT,
      hieu_luc_den TEXT
    ) STRICT;
    CREATE INDEX idx_canh_tu ON canh_luat(tu_id, loai);

    CREATE TABLE thuc_the (
      id TEXT PRIMARY KEY,
      chuong TEXT NOT NULL,
      ten TEXT NOT NULL,
      ngon TEXT NOT NULL,
      nguon TEXT,
      lop_ten TEXT NOT NULL,
      ten_khac_json TEXT NOT NULL,
      thuoc_json TEXT NOT NULL,
      dinh_nghia_json TEXT NOT NULL,
      chot_json TEXT,
      hoi_khach_json TEXT
    ) STRICT;
    CREATE INDEX idx_thuc_the_chuong ON thuc_the(chuong);

    CREATE VIRTUAL TABLE fts_thuc_the USING fts5(
      thuc_the_id UNINDEXED, chuong UNINDEXED, ten_khong_dau,
      tokenize='unicode61 remove_diacritics 2'
    );
  `);

  db.exec('BEGIN');

  const insVb = db.prepare('INSERT INTO van_ban_goc (nut_id, kho, nguyen_van_goc, sha256_goc) VALUES (?, ?, ?, ?)');
  for (const v of dsVanBanGoc) {
    insVb.run(v.nut_id, v.kho, v.nguyen_van_goc, v.sha256_goc);
  }

  const insCau = db.prepare(
    'INSERT INTO cau_toa_do (cau_id, nut_id, kho, tu, den, chu_nfc, chu_khong_dau) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insFtsCo = db.prepare('INSERT INTO fts_co_dau (cau_id, nut_id, kho, chu_nfc) VALUES (?, ?, ?, ?)');
  const insFtsKo = db.prepare('INSERT INTO fts_khong_dau (cau_id, nut_id, kho, chu_khong_dau) VALUES (?, ?, ?, ?)');
  let soCauFts = 0;
  for (const c of dsCauToaDo) {
    insCau.run(c.cau_id, c.nut_id, c.kho, c.tu, c.den, c.chu_nfc, c.chu_khong_dau);
    if (c.kho !== 'tb') {
      insFtsCo.run(c.cau_id, c.nut_id, c.kho, c.chu_nfc);
      insFtsKo.run(c.cau_id, c.nut_id, c.kho, c.chu_khong_dau);
      soCauFts += 1;
    }
  }

  // Trích xuất từ vựng tĩnh từ chính `fts_co_dau` lúc build rồi xoá bảng ảo `fts5vocab`
  db.exec(`
    CREATE VIRTUAL TABLE _tv_co_dau USING fts5vocab(fts_co_dau, 'row');
    INSERT INTO tu_vung_co_dau (tu, so_cau) SELECT term, doc FROM _tv_co_dau ORDER BY term ASC;
    DROP TABLE _tv_co_dau;
  `);

  const insCanh = db.prepare(
    'INSERT INTO canh_luat (tu_id, loai, den_id, cau_bang_chung, hieu_luc_tu, hieu_luc_den) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const e of dsCanhLuat) {
    insCanh.run(e.tu_id, e.loai, e.den_id, e.cau_bang_chung, e.hieu_luc_tu, e.hieu_luc_den);
  }

  const insTt = db.prepare(
    `INSERT INTO thuc_the (
      id, chuong, ten, ngon, nguon, lop_ten, ten_khac_json, thuoc_json, dinh_nghia_json, chot_json, hoi_khach_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insFtsTt = db.prepare('INSERT INTO fts_thuc_the (thuc_the_id, chuong, ten_khong_dau) VALUES (?, ?, ?)');
  for (const t of dsThucThe) {
    insTt.run(
      t.id,
      t.chuong,
      t.ten,
      t.ngon,
      t.nguon,
      t.lop_ten,
      t.ten_khac_json,
      t.thuoc_json,
      t.dinh_nghia_json,
      t.chot_json,
      t.hoi_khach_json,
    );
    const moiTen = [t.ten, ...t._tenKhacArr.map((x) => x?.ten).filter(Boolean)];
    const gopKhongDau = moiTen.map((s) => boDauTiengViet(chuanKhopThucThe(s))).join(' | ');
    insFtsTt.run(t.id, t.chuong, gopKhongDau);
  }

  const metaEntries = [
    ['schema_version', 'hs-pack@v2'],
    ['git_sha', gitShaFinal],
    ['built_at', builtAtFinal],
    ['bundle_sha256', bundleSha256],
    ['chapters', dsChuong.join(',')],
    ['so_van_ban_goc', String(dsVanBanGoc.length)],
    ['so_cau_toa_do', String(dsCauToaDo.length)],
    ['so_cau_fts', String(soCauFts)],
    ['so_canh_luat', String(dsCanhLuat.length)],
    ['so_thuc_the', String(dsThucThe.length)],
    ['so_goi_nut_bac', String(tatCaTepNutBac.length)],
  ];
  const insMeta = db.prepare('INSERT INTO meta_pack (k, v) VALUES (?, ?)');
  for (const [k, v] of metaEntries) insMeta.run(k, v);

  db.exec('COMMIT');

  // Nén tối ưu các phân đoạn FTS5 và thu gọn ảnh chụp chỉ-đọc trước khi đóng
  db.exec(`
    INSERT INTO fts_co_dau(fts_co_dau) VALUES ('optimize');
    INSERT INTO fts_khong_dau(fts_khong_dau) VALUES ('optimize');
    INSERT INTO fts_thuc_the(fts_thuc_the) VALUES ('optimize');
    PRAGMA locking_mode = NORMAL;
    PRAGMA journal_mode = DELETE;
    VACUUM;
  `);
  db.close();

  if (fs.existsSync(sqlitePath)) fs.rmSync(sqlitePath, { force: true });
  fs.renameSync(tmpSqlitePath, sqlitePath);

  const sqliteBytes = fs.statSync(sqlitePath).size;
  const elapsedMs = Number((performance.now() - t0).toFixed(2));

  return {
    schemaVersion: 'hs-pack@v2',
    bundleSha256,
    gitSha: gitShaFinal,
    builtAt: builtAtFinal,
    chapters: dsChuong,
    sqlitePath,
    sqliteBytes,
    nutBacDir,
    soVanBanGoc: dsVanBanGoc.length,
    soCauToaDo: dsCauToaDo.length,
    soCauFts,
    soCanhLuat: dsCanhLuat.length,
    soThucThe: dsThucThe.length,
    soGoiNutBac: tatCaTepNutBac.length,
    maxNutBacBytes,
    elapsedMs,
  };
}

function phanTichThamSoCli(argv) {
  const args = argv.slice(2);
  let outDir = null;
  let chapters = null;
  let gocDir = GOC_MAC_DINH;
  let gitSha = null;
  let builtAt = null;
  let jsonOut = false;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') {
      jsonOut = true;
    } else if (a === '--chuong' && args[i + 1]) {
      chapters = args[++i];
    } else if (a.startsWith('--chuong=')) {
      chapters = a.slice('--chuong='.length);
    } else if ((a === '--ra' || a === '--out-dir') && args[i + 1]) {
      outDir = args[++i];
    } else if (a.startsWith('--ra=')) {
      outDir = a.slice('--ra='.length);
    } else if (a.startsWith('--out-dir=')) {
      outDir = a.slice('--out-dir='.length);
    } else if (a === '--goc' && args[i + 1]) {
      gocDir = args[++i];
    } else if (a.startsWith('--goc=')) {
      gocDir = a.slice('--goc='.length);
    } else if (a === '--git-sha' && args[i + 1]) {
      gitSha = args[++i];
    } else if (a.startsWith('--git-sha=')) {
      gitSha = a.slice('--git-sha='.length);
    } else if (a === '--built-at' && args[i + 1]) {
      builtAt = args[++i];
    } else if (a.startsWith('--built-at=')) {
      builtAt = a.slice('--built-at='.length);
    } else if (a === '--help' || a === '-h') {
      console.log(
        'Dùng: node scripts/hs-pack/build-hs-pack.mjs --ra <thư-mục-đích> [--chuong 39,84,87] [--goc <repo>] [--json]',
      );
      process.exit(0);
    } else {
      throw new Error(`Tham số CLI không nhận diện được: ${a}`);
    }
  }

  if (!outDir) {
    throw new Error('Thiếu tham số bắt buộc --ra <thư-mục-đích> (không tự ghi vào kho Git).');
  }

  return { gocDir, outDir, chapters, gitSha, builtAt, jsonOut };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const opts = phanTichThamSoCli(process.argv);
  const kq = buildHsPack(opts);
  if (opts.jsonOut) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    const mb = (kq.sqliteBytes / (1024 * 1024)).toFixed(2);
    console.log(
      `[hs-pack@v2] Đã biên dịch ${kq.chapters.length} chương trong ${kq.elapsedMs} ms -> ${kq.sqlitePath} (${mb} MB, ${kq.soCauToaDo} câu, ${kq.soThucThe} thực thể, ${kq.soGoiNutBac} gói nut-bac <= ${kq.maxNutBacBytes} byte)`,
    );
  }
}
