#!/usr/bin/env node
// scripts/test-lop-di-bang.mjs — M-84 (#2514, ADR-0012):
// Kiểm lớp dẫn đường đi bảng (data/ho-so-ma/lop-di-bang/<ch>/{dich.jsonl, cau-khach.jsonl})
// và đi bảng bằng máy trọn 3 ca thật của ADR-0012 + các ca ngược bảo vệ khuôn/nguồn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kiemLopDiBang, napChiMucLuat } from './ho-so-ma/lop-di-bang.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC_MOT_LAN = path.join(ROOT, 'data/ho-so-ma/doc-mot-lan');
const LOP_DI_BANG = path.join(ROOT, 'data/ho-so-ma/lop-di-bang');
const NGUONG_DIR = path.join(ROOT, 'data/ho-so-ma/nguong');
const CHUONG_5 = ['39', '40', '84', '85', '94'];

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (e) {
    console.error(`FAIL ${name}: ${e.message}`);
    failed += 1;
  }
}

function docJsonl(p) {
  return fs.readFileSync(p, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
}

function napNguong(ch) {
  const byId = new Map();
  const byNut = new Map();
  const p = path.join(NGUONG_DIR, `${ch}.jsonl`);
  if (!fs.existsSync(p)) return { byId, byNut };
  for (const r of docJsonl(p)) {
    if (r.id) byId.set(r.id, r);
    if (r.nut && !byNut.has(r.nut)) byNut.set(r.nut, r);
  }
  return { byId, byNut };
}

/** Đổi số công suất về W để máy tự so ngưỡng tất định trên nguong/85.jsonl. */
function doiVeW(giaTri, donVi) {
  const u = String(donVi || '').trim().toLowerCase();
  if (u === 'kw') return giaTri * 1000;
  if (u === 'mw') return giaTri * 1e6;
  return giaTri;
}

/** Kiểm một ngưỡng số (kieu: SO) với công suất tính bằng W. */
function khopNguongCongSuatW(nguongRec, congSuatW) {
  if (!nguongRec || !nguongRec.nguong) return null;
  const { tu, den, gomTu, gomDen, donVi } = nguongRec.nguong;
  const lo = tu === null || tu === undefined ? -Infinity : doiVeW(tu, donVi);
  const hi = den === null || den === undefined ? Infinity : doiVeW(den, donVi);
  const okLo = gomTu ? congSuatW >= lo : congSuatW > lo;
  const okHi = gomDen ? congSuatW <= hi : congSuatW < hi;
  return okLo && okHi;
}

/** Bộ đi bảng tất định gọn cho kiểm chứng 3 ca ADR-0012 (chỉ dùng bang-anh-em + dieu-kien + nguong + lop-di-bang). */
function napBangChuong(ch) {
  const bae = new Map();
  for (const b of docJsonl(path.join(DOC_MOT_LAN, ch, 'bang-anh-em.jsonl'))) bae.set(b.cha, b);
  const dkById = new Map();
  for (const d of docJsonl(path.join(DOC_MOT_LAN, ch, 'dieu-kien.jsonl'))) {
    if (d.loai === 'DIEU_KIEN') dkById.set(d.id, d);
  }
  const dichRows = docJsonl(path.join(LOP_DI_BANG, ch, 'dich.jsonl'));
  const cauKhach = docJsonl(path.join(LOP_DI_BANG, ch, 'cau-khach.jsonl'));
  const nguong = napNguong(ch);
  return { bae, dkById, dichRows, cauKhach, nguong };
}

/** Đi xuống cây anh em một chương bằng máy dựa trên bộ trả lời dữ kiện (không LLM chọn mã). */
function diBangBangMay(duLieu, nutBatDau, traLoiDuKien) {
  let hienTai = nutBatDau;
  const duongDi = [hienTai];

  while (duLieu.bae.has(hienTai)) {
    const bang = duLieu.bae.get(hienTai);
    const ungVien = [];
    const chuaRo = [];

    for (const ae of bang.anhEm) {
      if (ae.laLoaiKhac) continue;
      const dks = (ae.dieuKienIds || []).map((id) => duLieu.dkById.get(id)).filter(Boolean);
      const dkDuong = dks.filter((d) => !d.phu);
      if (!dkDuong.length) {
        chuaRo.push(ae.nut);
        continue;
      }
      let loai = false;
      let coChuaRo = false;
      for (const dk of dkDuong) {
        let kq;
        if (dk.kieu === 'SO') {
          const ng = duLieu.nguong.byId.get(dk.nguong) || duLieu.nguong.byNut.get(dk.nut);
          kq = traLoiDuKien.congSuatW !== undefined ? khopNguongCongSuatW(ng, traLoiDuKien.congSuatW) : null;
        } else {
          kq = traLoiDuKien.kiemDieuKien(dk, ae.nut);
        }
        if (kq === false) { loai = true; break; }
        if (kq === null || kq === undefined) coChuaRo = true;
      }
      if (!loai) {
        if (coChuaRo) chuaRo.push(ae.nut);
        else ungVien.push(ae.nut);
      }
    }

    if (ungVien.length === 1 && chuaRo.length === 0) {
      hienTai = ungVien[0];
      duongDi.push(hienTai);
      continue;
    }

    // Dừng lại tại nút hiện tại và lấy câu chọn cho khách theo trục từ cau-khach.jsonl
    const cauTaiNut = duLieu.cauKhach.filter((c) => c.nut === hienTai);
    return { dungTai: hienTai, duongDi, cauCanHoi: cauTaiNut };
  }

  return { dungTai: hienTai, duongDi, cauCanHoi: [] };
}

const chiMuc = napChiMucLuat();

// 1. Kiểm toàn vẹn 5 chương (39, 40, 84, 85, 94)
test('kiemLopDiBang PASS 5 chương (39, 40, 84, 85, 94) với 0 lỗi', () => {
  const r = kiemLopDiBang(CHUONG_5, { chiMuc });
  assert.equal(r.ok, true, `Có ${r.loi.length} lỗi: ${r.loi.slice(0, 5).join(' | ')}`);
  const tong = CHUONG_5.reduce((s, ch) => s + r.thongKe[ch].tongVe0, 0);
  assert.equal(tong, 3513, `Tổng điều kiện vế 0 phải là 3513, nhận ${tong}`);
  for (const ch of CHUONG_5) {
    assert.ok(r.thongKe[ch].soCauKhach > 0, `Ch.${ch} phải có câu khách`);
    assert.ok(r.thongKe[ch].THAM_CHIEU > 0, `Ch.${ch} phải có cạnh THAM_CHIEU`);
  }
});

// 2. Ca 1 ADR-0012: Động cơ 3 pha 15 kW -> đi bằng máy tới 8501.52.2, còn đúng 1 câu chọn ở 8501.52.21/.22/.29
test('ADR-0012 Ca 1: Động cơ 3 pha 15 kW đi bằng máy tới bieu:8501522, còn 1 câu chọn (8501.52.21/.22/.29)', () => {
  const d85 = napBangChuong('85');
  const kq = diBangBangMay(d85, 'bieu:8501', {
    congSuatW: 15000,
    kiemDieuKien(dk, nut) {
      const tapTxt = (dk.tap || []).join(' ').toLowerCase();
      // Động cơ điện xoay chiều, đa pha (3 pha), 15 kW — không phải vạn năng, không phải 1 pha, không phải DC, không phải máy phát
      if (nut === 'bieu:85015') return true;
      if (/một chiều|vạn năng|một pha|máy phát|quang điện/.test(tapTxt)) return false;
      if (dk.truc === 'cong_dung_thiet_bi_8501') return null; // Chưa biết lắp vào máy nào -> máy phải dừng hỏi!
      return false;
    },
  });

  assert.deepEqual(kq.duongDi, ['bieu:8501', 'bieu:85015', 'bieu:850152', 'bieu:8501522']);
  assert.equal(kq.dungTai, 'bieu:8501522');
  assert.equal(kq.cauCanHoi.length, 1, `Phải còn đúng 1 câu chọn ở 8501522, nhận ${kq.cauCanHoi.length}`);

  const cau = kq.cauCanHoi[0];
  const nuts = cau.luaChon.map((x) => x.nut);
  assert.deepEqual(nuts, ['bieu:85015221', 'bieu:85015222', 'bieu:85015229']);
  // Nhãn phải kèm tên nhóm đích nguyên văn từ biểu và dòng Loại khác thành "không thuộc các loại trên"
  assert.match(cau.luaChon[0].nhan, /84\.15.*Máy điều hòa không khí/);
  assert.match(cau.luaChon[0].nhan, /85\.09.*Thiết bị cơ điện gia dụng/);
  assert.match(cau.luaChon[1].nhan, /Chương 87.*Xe trừ phương tiện/);
  assert.equal(cau.luaChon[2].nhan, 'không thuộc các loại trên');
});

// 3. Ca 2 ADR-0012: Bóng đèn LED 9W -> đi bằng máy tới 8539.52, còn đúng 1 câu ren xoáy (8539.52.10/.90)
test('ADR-0012 Ca 2: Bóng đèn LED 9W đi bằng máy tới bieu:853952, còn 1 câu ren xoáy (8539.52.10/.90)', () => {
  const d85 = napBangChuong('85');
  const kq = diBangBangMay(d85, 'bieu:8539', {
    kiemDieuKien(dk, nut) {
      if (nut === 'bieu:85395' || nut === 'bieu:853952') return true;
      if (nut === 'bieu:85395210') return null; // Chưa biết có phải đầu đèn ren xoáy không -> dừng hỏi!
      return false;
    },
  });

  assert.deepEqual(kq.duongDi, ['bieu:8539', 'bieu:85395', 'bieu:853952']);
  assert.equal(kq.dungTai, 'bieu:853952');
  assert.equal(kq.cauCanHoi.length, 1, `Phải còn đúng 1 câu ở 853952, nhận ${kq.cauCanHoi.length}`);

  const cau = kq.cauCanHoi[0];
  assert.deepEqual(cau.luaChon.map((x) => x.nut), ['bieu:85395210', 'bieu:85395290']);
  assert.match(cau.luaChon[0].nhan, /ren xoáy/i);
  assert.equal(cau.luaChon[1].nhan, 'không thuộc các loại trên');
});

// 4. Ca 3 ADR-0012: 39.26 có cạnh THAM_CHIEU sang phan:XVI, và Phần XVI có cạnh THAM_CHIEU sang bieu:4016
test('ADR-0012 Ca 3: 39.26 -> THAM_CHIEU phan:XVI -> THAM_CHIEU bieu:4016 đi chéo chương bằng máy', () => {
  const d39 = napBangChuong('39');
  const d84 = napBangChuong('84');
  const d85 = napBangChuong('85');

  // Bước 1: Tại 39.26 tìm cạnh THAM_CHIEU sang phan:XVI (Chú giải 2(s) Chương 39)
  const canh3926SangXVI = d39.dichRows.filter(
    (r) => r.nut === 'bieu:3926' && r.loaiCau === 'THAM_CHIEU' && r.dich.includes('phan:XVI')
  );
  assert.ok(canh3926SangXVI.length >= 1, 'bieu:3926 phải có ít nhất 1 cạnh THAM_CHIEU sang phan:XVI');
  assert.ok(
    canh3926SangXVI.some((r) => r.canCu.nguon === 'chuong:39:cg:2:s#1'),
    'Phải có cạnh từ Chú giải 2(s) Chương 39 (chuong:39:cg:2:s#1)'
  );

  // Bước 2: Từ phan:XVI (các nút thuộc Phần XVI là Chương 84 & 85, căn cứ phan:XVI:cg:1:a#1) tìm cạnh THAM_CHIEU sang bieu:4016
  const canhXVISang4016 = [...d84.dichRows, ...d85.dichRows].filter(
    (r) => r.canCu.nguon === 'phan:XVI:cg:1:a#1' && r.loaiCau === 'THAM_CHIEU' && r.dich.includes('bieu:4016')
  );
  assert.ok(canhXVISang4016.length >= 1, 'Phần XVI (phan:XVI:cg:1:a#1) phải có cạnh THAM_CHIEU sang bieu:4016');
  assert.ok(
    canhXVISang4016.some((r) => r.dich.includes('chuong:39') && r.dich.includes('bieu:4010') && r.dich.includes('bieu:4016')),
    'Cạnh Chú giải 1(a) Phần XVI phải có đủ đích chuong:39, bieu:4010, bieu:4016'
  );
});

// 5. Ca ngược bảo vệ khuôn: chặn nút đích bịa, câu trích lệch, nguồn cấm tb:/wco:, và người soát cấm gpt-oss/gemma
test('CA NGƯỢC: kiemLopDiBang chặn dich không có thật, trich lệch, nguồn cấm, và nguoiSoat gpt-oss/gemma', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-lop-di-bang-'));
  try {
    const tmpCh = path.join(tmpDir, '94');
    fs.mkdirSync(tmpCh, { recursive: true });
    const dichReal = docJsonl(path.join(LOP_DI_BANG, '94/dich.jsonl'));
    const bad = dichReal.map((x) => ({ ...x, canCu: { ...x.canCu } }));
    bad[0].dich = ['bieu:9999']; // nút không có thật
    bad[1].loaiCau = 'THAM_CHIEU';
    bad[1].dich = []; // THAM_CHIEU rỗng dich
    bad[2].cachLay = 'SOAT_MO_HINH';
    bad[2].nguoiSoat = 'gemma4:31b'; // CẤM dùng Gemma làm nguoiSoat
    bad[3].canCu.trich = 'chuỗi tự bịa không có trong luật gốc';
    fs.writeFileSync(path.join(tmpCh, 'dich.jsonl'), bad.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
    fs.copyFileSync(path.join(LOP_DI_BANG, '94/cau-khach.jsonl'), path.join(tmpCh, 'cau-khach.jsonl'));

    const r = kiemLopDiBang(['94'], { chiMuc, lopDiBangDir: tmpDir });
    assert.equal(r.ok, false, 'Phải báo FAIL khi dữ liệu vi phạm');
    assert.ok(r.loi.some((e) => e.includes('bieu:9999')), 'Phải bắt dich không có thật');
    assert.ok(r.loi.some((e) => e.includes('THAM_CHIEU bắt buộc có ít nhất 1 nút dich')), 'Phải bắt THAM_CHIEU rỗng dich');
    assert.ok(r.loi.some((e) => e.includes('CẤM dùng gemma4:31b')), 'Phải bắt nguoiSoat cấm');
    assert.ok(r.loi.some((e) => e.includes('không phải chuỗi con nguyên văn')), 'Phải bắt trich lệch');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`test-lop-di-bang: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
