#!/usr/bin/env node
// scripts/tri-thuc/do-kich-thuoc-goi-bac-4.mjs — Đo kích thước và mức mất chữ gói bậc 4:
// So sánh 3 chế độ trên toàn bộ 1.269 nhóm 4 số (cap === 'NHOM' trong data/luat-goc/bieu.jsonl):
//   (a) Trần 8 KB mặc định (HS_GOI_BAC_DU tắt)
//   (b) Nguyên văn đầy đủ (HS_GOI_BAC_DU=1)
//   (c) Mô phỏng phương án đọc 2 bước (Bước 1: chỉ mục tên nhóm + chú giải Phần/Chương; Bước 2: gói đủ <= 3 hoặc <= 5 nhóm)
// Chỉ đọc, hoàn toàn tất định, không gọi LLM, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { goiBac, TRAN } = require('../../lib/tri-thuc/goi-bac');
const { chu, nap } = require('../../lib/tri-thuc/ghim-toa-do');
const { rutDanChieuCau, CHUONG_SANG_PHAN } = require('../../lib/do-thi/dan-chieu');
const LT = require('../../lib/tri-thuc/loai-tru');

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function docJsonl(relPath) {
  const txt = fs.readFileSync(path.join(GOC, relPath), 'utf8');
  const ra = [];
  for (const line of txt.split(/\r?\n/)) {
    if (line.trim()) ra.push(JSON.parse(line));
  }
  return ra;
}

const bieuRows = docJsonl('data/luat-goc/bieu.jsonl');
const nhomRows = bieuRows.filter((r) => r.cap === 'NHOM' && /^bieu:\d{4}$/.test(r.id));
const chuongTen = new Map(
  bieuRows.filter((r) => r.cap === 'CHUONG').map((r) => [r.id.slice(5), r.nguyenVan]),
);
const phanNodes = docJsonl('data/luat-goc/phan.jsonl');
const chuongNodes = docJsonl('data/luat-goc/chuong.jsonl');

const phanTen = new Map(
  phanNodes.filter((r) => r.loai === 'TEN' && /^phan:[IVX]+$/.test(r.id)).map((r) => [r.id.slice(5), r.nguyenVan]),
);

const conChau = (() => {
  let con = null;
  return (id) => {
    if (!con) {
      con = new Map();
      for (const k of nap().van.keys()) {
        if (!/:(cg|cgpn|ct|kq):/.test(k)) continue;
        const c = k.replace(/:[^:]+$/, '');
        if (!con.has(c)) con.set(c, []);
        con.get(c).push(k);
      }
    }
    const ra = [];
    const di = (x) => {
      for (const c of con.get(x) || []) {
        ra.push(c);
        di(c);
      }
    };
    di(id);
    return ra;
  };
})();

function chuLuat(r) {
  const cap = [];
  for (const l of r.luaChon || []) cap.push([l.id, l.chu]);
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) {
    for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
  }
  for (const b of r.phaiDoc || []) {
    for (const m of b.muc || []) {
      if (m.nguyenVan != null) cap.push([m.id, m.nguyenVan]);
      else if (m.cauDau) cap.push([m.id, m.cauDau]);
    }
  }
  for (const [id, v] of Object.entries(r.nguonDieuKien || {})) cap.push([id, v]);
  return cap.filter(([, v]) => typeof v === 'string');
}

function kiemChatLuongGoi(r, ma4) {
  const cap = chuLuat(r);
  const du = new Set(cap.filter(([id, v]) => v === chu(id)).map(([id]) => id));
  const biCatChu = [];
  const dangMuiTen = [];
  const thieuDanChieu = [];
  for (const [id, v] of cap) {
    if (v !== chu(id)) biCatChu.push(id);
    if (/^→\s/.test(v)) dangMuiTen.push(id);
    for (const e of rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh) {
      if (e.dang !== 'chu_giai' || chu(e.den) == null) continue;
      const thieu = [e.den, ...conChau(e.den)].filter((x) => chu(x) != null && !du.has(x));
      if (thieu.length) thieuDanChieu.push({ tu: id, den: e.den, soThieu: thieu.length });
    }
  }
  const thieuChuGiaiRieng = LT.loaiTruNhom(ma4).filter((nut) => !du.has(nut));
  return {
    biCatChu,
    dangMuiTen,
    thieuDanChieu,
    thieuChuGiaiRieng,
    soPhaiDocConLai: Object.values(r.phaiDocConLai || {}).reduce((a, b) => a + b, 0)
      + (r.phaiDoc || []).reduce((a, b) => a + (b.conLai || 0), 0),
    soChuGiaiDichConLai: (r.chuGiaiDichConLai || []).length,
  };
}

function thongKeSo(mang) {
  if (!mang.length) return { n: 0, min: 0, p50: 0, p90: 0, p99: 0, max: 0, tong: 0, trungBinh: 0 };
  const s = [...mang].sort((a, b) => a - b);
  const pv = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const tong = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    min: s[0],
    p50: pv(0.5),
    p90: pv(0.9),
    p99: pv(0.99),
    max: s[s.length - 1],
    tong,
    trungBinh: Math.round(tong / s.length),
  };
}

function phanBoKhoang(mang) {
  return {
    den8KB: mang.filter((x) => x <= 8192).length,
    tu8Den12KB: mang.filter((x) => x > 8192 && x <= 12288).length,
    tu12Den16KB: mang.filter((x) => x > 12288 && x <= 16384).length,
    tren16KB: mang.filter((x) => x > 16384).length,
  };
}

function doKhoiGoi(r) {
  const b = (k) => Buffer.byteLength(JSON.stringify(r[k] ?? null));
  return {
    luaChon: b('luaChon'),
    soatLoaiTru: b('soatLoaiTru'),
    chuGiaiDich: b('chuGiaiDich'),
    chuGiaiDanChieu: b('chuGiaiDanChieu'),
    phanBiet: b('phanBiet'),
    phaiDoc: b('phaiDoc'),
  };
}

function chayCheDoDon(batDu) {
  if (batDu) process.env.HS_GOI_BAC_DU = '1';
  else delete process.env.HS_GOI_BAC_DU;

  const co = [];
  const chiTiet = [];
  let nhomBiCat = 0;
  let choBiCat = 0;
  let nhomDangMuiTen = 0;
  let choDangMuiTen = 0;
  let nhomThieuDanChieu = 0;
  let choThieuDanChieu = 0;
  let nhomThieuChuGiaiRieng = 0;
  let doanThieuChuGiaiRieng = 0;
  let nhomConPhaiDoc = 0;
  let nhomConChuGiaiDich = 0;
  let loi = 0;

  for (const row of nhomRows) {
    const ma4 = row.id.slice(5);
    const r = goiBac({ ungVien: [ma4] });
    if (r.loi) {
      loi += 1;
      continue;
    }
    co.push(r.kichThuoc);
    const k = kiemChatLuongGoi(r, ma4);
    if (k.biCatChu.length) {
      nhomBiCat += 1;
      choBiCat += k.biCatChu.length;
    }
    if (k.dangMuiTen.length) {
      nhomDangMuiTen += 1;
      choDangMuiTen += k.dangMuiTen.length;
    }
    if (k.thieuDanChieu.length) {
      nhomThieuDanChieu += 1;
      choThieuDanChieu += k.thieuDanChieu.length;
    }
    if (k.thieuChuGiaiRieng.length) {
      nhomThieuChuGiaiRieng += 1;
      doanThieuChuGiaiRieng += k.thieuChuGiaiRieng.length;
    }
    if (k.soPhaiDocConLai > 0) nhomConPhaiDoc += 1;
    if (k.soChuGiaiDichConLai > 0) nhomConChuGiaiDich += 1;
    chiTiet.push({
      ma4,
      ten: row.nguyenVan,
      kichThuoc: r.kichThuoc,
      khoi: doKhoiGoi(r),
      thieu: k,
    });
  }

  const top5 = [...chiTiet]
    .sort((a, b) => b.kichThuoc - a.kichThuoc || a.ma4.localeCompare(b.ma4))
    .slice(0, 5);

  return {
    tongNhom: nhomRows.length,
    loi,
    thongKeByte: thongKeSo(co),
    phanBo: phanBoKhoang(co),
    matMat: {
      nhomBiCat,
      choBiCat,
      nhomDangMuiTen,
      choDangMuiTen,
      nhomThieuDanChieu,
      choThieuDanChieu,
      nhomThieuChuGiaiRieng,
      doanThieuChuGiaiRieng,
      nhomConPhaiDoc,
      nhomConChuGiaiDich,
    },
    top5,
  };
}

function moPhongHaiBuoc() {
  // Bước 1: xây các mức chỉ mục ngắn để khoanh ứng viên trước khi kéo nguyên văn
  const chiMucToanBieu = nhomRows.map((r) => ({ id: r.id, ten: r.nguyenVan }));
  const coToanBieu = Buffer.byteLength(JSON.stringify(chiMucToanBieu));

  // Chỉ mục theo Chương (tên chương + danh sách nhóm 4 số trong chương + chú giải Phần/Chương dạng ngắn hoặc đầy đủ)
  const nhomTheoChuong = new Map();
  for (const r of nhomRows) {
    const ch = r.id.slice(5, 7);
    if (!nhomTheoChuong.has(ch)) nhomTheoChuong.set(ch, []);
    nhomTheoChuong.get(ch).push({ id: r.id, ten: r.nguyenVan });
  }
  const cgChuongTheoMa = new Map();
  for (const n of chuongNodes) {
    const m = /^chuong:(\d{2}):cg(?::|$)/.exec(n.id);
    if (m) {
      if (!cgChuongTheoMa.has(m[1])) cgChuongTheoMa.set(m[1], []);
      cgChuongTheoMa.get(m[1]).push({ id: n.id, chu: n.nguyenVan });
    }
  }
  const cgPhanTheoMa = new Map();
  for (const n of phanNodes) {
    const m = /^phan:([IVX]+):cg(?::|$)/.exec(n.id);
    if (m) {
      if (!cgPhanTheoMa.has(m[1])) cgPhanTheoMa.set(m[1], []);
      cgPhanTheoMa.get(m[1]).push({ id: n.id, chu: n.nguyenVan });
    }
  }

  const coBuoc1ChiTenNhom = [];
  const coBuoc1KemChuGiai = [];
  for (const [ch, ds] of [...nhomTheoChuong.entries()].sort()) {
    const phan = CHUONG_SANG_PHAN[ch] || null;
    const goiTen = {
      chuong: ch,
      tenChuong: chuongTen.get(ch) || '',
      phan,
      tenPhan: phan ? (phanTen.get(phan) || '') : '',
      nhom: ds,
    };
    coBuoc1ChiTenNhom.push(Buffer.byteLength(JSON.stringify(goiTen)));
    const goiKemCg = {
      ...goiTen,
      chuGiaiChuong: cgChuongTheoMa.get(ch) || [],
      chuGiaiPhan: phan ? (cgPhanTheoMa.get(phan) || []) : [],
    };
    coBuoc1KemChuGiai.push(Buffer.byteLength(JSON.stringify(goiKemCg)));
  }

  // Chỉ mục ngắn K=10 ứng viên từ Cửa A (chỉ id + tên nhóm)
  const mau10 = nhomRows.slice(0, 10).map((r) => ({ id: r.id, ten: r.nguyenVan }));
  const coBuoc1Top10 = Buffer.byteLength(JSON.stringify(mau10));
  const coBuoc1Top5 = Buffer.byteLength(JSON.stringify(mau10.slice(0, 5)));

  // Bước 2: kéo gói đủ HS_GOI_BAC_DU=1 cho cụm <= 3 và <= 5 nhóm ứng viên
  process.env.HS_GOI_BAC_DU = '1';

  // (i) Cụm cùng Chương: mỗi chương có >= 3 nhóm lấy tối đa 2 cụm 3 nhóm; >= 5 nhóm lấy cụm 5 nhóm đầu chương
  const cungChuongK3 = [];
  const cungChuongK5 = [];
  for (const [, ds] of [...nhomTheoChuong.entries()].sort()) {
    const maList = ds.map((x) => x.id.slice(5));
    for (let i = 0; i + 3 <= maList.length; i += 3) {
      const r = goiBac({ ungVien: maList.slice(i, i + 3) });
      if (!r.loi) cungChuongK3.push(r.kichThuoc);
    }
    for (let i = 0; i + 5 <= maList.length; i += 5) {
      const r = goiBac({ ungVien: maList.slice(i, i + 5) });
      if (!r.loi) cungChuongK5.push(r.kichThuoc);
    }
  }

  // (ii) Cụm liên Chương / liên Phần dựa theo đích nhóm 4 số có thật trong loaiTruRa (kịch bản xấu nhất về kích thước)
  const lienChuongK3 = [];
  const lienChuongK5 = [];
  const tatCaMa = new Set(nhomRows.map((r) => r.id.slice(5)));
  for (const row of nhomRows) {
    const m = row.id.slice(5);
    const ch = m.slice(0, 2);
    const dichNhom = [];
    for (const x of LT.loaiTruRa(m)) {
      for (const d of x.den) {
        const mm = /^bieu:(\d{4})$/.exec(d);
        if (mm && mm[1].slice(0, 2) !== ch && tatCaMa.has(mm[1]) && !dichNhom.includes(mm[1])) {
          dichNhom.push(mm[1]);
        }
      }
    }
    if (dichNhom.length >= 2) {
      const r3 = goiBac({ ungVien: [m, ...dichNhom.slice(0, 2)] });
      if (!r3.loi) lienChuongK3.push(r3.kichThuoc);
    }
    if (dichNhom.length >= 4) {
      const r5 = goiBac({ ungVien: [m, ...dichNhom.slice(0, 4)] });
      if (!r5.loi) lienChuongK5.push(r5.kichThuoc);
    }
  }

  return {
    buoc1: {
      chiMucToanBieu1269Bytes: coToanBieu,
      chiMucTheoChuong97ChiTen: thongKeSo(coBuoc1ChiTenNhom),
      chiMucTheoChuong97KemChuGiai: thongKeSo(coBuoc1KemChuGiai),
      chiMucTop5CuaA: coBuoc1Top5,
      chiMucTop10CuaA: coBuoc1Top10,
    },
    buoc2: {
      cungChuongK3: { thongKeByte: thongKeSo(cungChuongK3), phanBo: phanBoKhoang(cungChuongK3) },
      cungChuongK5: { thongKeByte: thongKeSo(cungChuongK5), phanBo: phanBoKhoang(cungChuongK5) },
      lienChuongK3: { thongKeByte: thongKeSo(lienChuongK3), phanBo: phanBoKhoang(lienChuongK3) },
      lienChuongK5: { thongKeByte: thongKeSo(lienChuongK5), phanBo: phanBoKhoang(lienChuongK5) },
    },
  };
}

const macDinh8KB = chayCheDoDon(false);
const nguyenVanDu = chayCheDoDon(true);
const haiBuoc = moPhongHaiBuoc();

const ketQua = {
  ngayDo: new Date().toISOString().slice(0, 10),
  tranMacDinhByte: TRAN,
  tongNhom4So: nhomRows.length,
  cheDoA_8KB: macDinh8KB,
  cheDoB_nguyenVan: nguyenVanDu,
  cheDoC_haiBuoc: haiBuoc,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(ketQua, null, 2));
  process.exit(0);
}

const fmt = (n) => Number(n).toLocaleString('vi-VN');
console.log(`=== ĐO KÍCH THƯỚC GÓI BẬC 4 TRÊN TOÀN BỘ ${fmt(nhomRows.length)} NHÓM 4 SỐ ===`);
console.log('\n1. So sánh Chế độ (a) Trần 8 KB mặc định vs Chế độ (b) Nguyên văn (HS_GOI_BAC_DU=1), 1 nhóm/lượt:');
for (const [nhan, x] of [
  ['(a) Trần 8 KB mặc định', macDinh8KB],
  ['(b) Nguyên văn (HS_GOI_BAC_DU=1)', nguyenVanDu],
]) {
  const t = x.thongKeByte;
  const p = x.phanBo;
  const m = x.matMat;
  console.log(`\n  [${nhan}] (${fmt(t.n)} nhóm hợp lệ, lỗi ${x.loi})`);
  console.log(`    Kích thước (byte): min ${fmt(t.min)} | trung vị (p50) ${fmt(t.p50)} | trung bình ${fmt(t.trungBinh)} | p90 ${fmt(t.p90)} | p99 ${fmt(t.p99)} | max ${fmt(t.max)} | tổng ${fmt(t.tong)}`);
  console.log(`    Phân bố ngưỡng: <= 8 KB: ${fmt(p.den8KB)} | 8-12 KB: ${fmt(p.tu8Den12KB)} | 12-16 KB: ${fmt(p.tu12Den16KB)} | > 16 KB: ${fmt(p.tren16KB)}`);
  console.log(`    Mức mất mát chữ luật:`);
  console.log(`      - Nhóm bị cắt chữ / khác nguyên văn: ${fmt(m.nhomBiCat)} nhóm (${fmt(m.choBiCat)} chỗ), gồm dạng mũi tên: ${fmt(m.nhomDangMuiTen)} nhóm (${fmt(m.choDangMuiTen)} chỗ)`);
  console.log(`      - Nhóm thiếu chú giải được dẫn chiếu: ${fmt(m.nhomThieuDanChieu)} nhóm (${fmt(m.choThieuDanChieu)} chỗ)`);
  console.log(`      - Nhóm thiếu chú giải chi tiết riêng loại trừ: ${fmt(m.nhomThieuChuGiaiRieng)} nhóm (${fmt(m.doanThieuChuGiaiRieng)} đoạn)`);
  console.log(`      - Nhóm còn mục phaiDocConLai: ${fmt(m.nhomConPhaiDoc)} nhóm | còn chuGiaiDichConLai: ${fmt(m.nhomConChuGiaiDich)} nhóm`);
}

console.log('\n2. Top 5 nhóm lớn nhất ở chế độ nguyên văn (HS_GOI_BAC_DU=1):');
for (const x of nguyenVanDu.top5) {
  console.log(`  - ${x.ma4} (${fmt(x.kichThuoc)} B): "${x.ten}"`);
  console.log(`    Thành phần (B): luaChon=${fmt(x.khoi.luaChon)}, soatLoaiTru=${fmt(x.khoi.soatLoaiTru)}, chuGiaiDich=${fmt(x.khoi.chuGiaiDich)}, chuGiaiDanChieu=${fmt(x.khoi.chuGiaiDanChieu)}, phaiDoc=${fmt(x.khoi.phaiDoc)}`);
}

console.log('\n3. Mô phỏng Chế độ (c) Phương án đọc 2 bước:');
const b1 = haiBuoc.buoc1;
console.log(`  Bước 1 (chỉ mục khoanh ứng viên):`);
console.log(`    - Toàn bộ 1.269 tên nhóm 4 số: ${fmt(b1.chiMucToanBieu1269Bytes)} B (~239 KB — không đưa trọn 1 lượt)`);
console.log(`    - Chỉ mục theo Chương (97 chương, tên chương + tên nhóm trong chương): min ${fmt(b1.chiMucTheoChuong97ChiTen.min)} | p50 ${fmt(b1.chiMucTheoChuong97ChiTen.p50)} | p90 ${fmt(b1.chiMucTheoChuong97ChiTen.p90)} | max ${fmt(b1.chiMucTheoChuong97ChiTen.max)} B`);
console.log(`    - Chỉ mục theo Chương kèm đủ chú giải Phần/Chương: min ${fmt(b1.chiMucTheoChuong97KemChuGiai.min)} | p50 ${fmt(b1.chiMucTheoChuong97KemChuGiai.p50)} | p90 ${fmt(b1.chiMucTheoChuong97KemChuGiai.p90)} | max ${fmt(b1.chiMucTheoChuong97KemChuGiai.max)} B`);
console.log(`    - Chỉ mục rút gọn từ Cửa A: 5 nhóm = ${fmt(b1.chiMucTop5CuaA)} B | 10 nhóm = ${fmt(b1.chiMucTop10CuaA)} B`);

console.log(`  Bước 2 (kéo gói đủ HS_GOI_BAC_DU=1 cho K nhóm ứng viên):`);
for (const [nhan, obj] of [
  ['Cùng Chương K <= 3 (chia cụm 3 nhóm trong từng chương)', haiBuoc.buoc2.cungChuongK3],
  ['Cùng Chương K <= 5 (chia cụm 5 nhóm trong từng chương)', haiBuoc.buoc2.cungChuongK5],
  ['Liên Chương K = 3 (nhóm gốc + 2 nhóm đích loại trừ khác chương)', haiBuoc.buoc2.lienChuongK3],
  ['Liên Chương K = 5 (nhóm gốc + 4 nhóm đích loại trừ khác chương)', haiBuoc.buoc2.lienChuongK5],
]) {
  const t = obj.thongKeByte;
  const p = obj.phanBo;
  console.log(`    [${nhan}] (${fmt(t.n)} tổ hợp)`);
  console.log(`      Byte Bước 2: min ${fmt(t.min)} | p50 ${fmt(t.p50)} | p90 ${fmt(t.p90)} | p99 ${fmt(t.p99)} | max ${fmt(t.max)} B`);
  console.log(`      Phân bố Bước 2: <=8KB: ${fmt(p.den8KB)} | 8-12KB: ${fmt(p.tu8Den12KB)} | 12-16KB: ${fmt(p.tu12Den16KB)} | >16KB: ${fmt(p.tren16KB)}`);
  console.log(`      Ước lượng tổng 2 bước (Bước 1 chỉ mục theo Chương p50=${fmt(b1.chiMucTheoChuong97ChiTen.p50)} B + Bước 2 p50=${fmt(t.p50)} B): ~${fmt(b1.chiMucTheoChuong97ChiTen.p50 + t.p50)} B (nếu Bước 1 từ Cửa A top 10: ~${fmt(b1.chiMucTop10CuaA + t.p50)} B)`);
}
