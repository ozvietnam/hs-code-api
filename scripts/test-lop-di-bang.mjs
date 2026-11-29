#!/usr/bin/env node
// scripts/test-lop-di-bang.mjs — M-84 (#2514, ADR-0012):
// Kiểm lớp dẫn đường đi bảng (data/ho-so-ma/lop-di-bang/<ch>/{dich.jsonl, cau-khach.jsonl})
// và đi bảng bằng máy trọn 3 ca thật của ADR-0012 + các ca ngược bảo vệ khuôn/nguồn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  kiemLopDiBang,
  kiemCauKhachSach,
  kiemCatNhanHopLe,
  kiemChieuCauHoiNguyenTu,
  MAX_DO_DAI_NHAN,
  napChiMucLuat,
} from './ho-so-ma/lop-di-bang.mjs';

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
  // Câu khách sạch (không lộ tên trục dạng mã) và nhãn gọn <= 160 ký tự, giữ số nhóm trong ngoặc
  assert.deepEqual(kiemCauKhachSach(cau.cau, cau.truc), []);
  assert.ok(!/cong[_ ]dung[_ ]thiet[_ ]bi/i.test(cau.cau), `Câu khách không được lộ tên trục: ${cau.cau}`);
  assert.match(cau.luaChon[0].nhan, /Máy điều hòa không khí.*\(84\.15\)/);
  assert.match(cau.luaChon[0].nhan, /\(85\.09\)/);
  assert.equal(cau.luaChon[1].nhan, 'Dùng cho Xe trừ phương tiện chạy trên đường sắt hoặc đường tàu điện (Chương 87)');
  assert.deepEqual(kiemCatNhanHopLe(cau.luaChon[0].nhan, chiMuc), []);
  assert.deepEqual(kiemCatNhanHopLe(cau.luaChon[1].nhan, chiMuc), []);
  assert.ok(cau.luaChon[0].nhan.length <= MAX_DO_DAI_NHAN, `Nhãn quá 160 ký tự: ${cau.luaChon[0].nhan.length}`);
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

// 5. Kiểm máy chất lượng câu khách toàn bộ 5 chương: 0 tên trục dạng mã (cả "_" lẫn dấu cách), mọi nhãn <= 160 ký tự, mọi câu kết thúc bằng "?"
test('Kiểm máy câu khách 5 chương: 0 tên trục dạng mã (cả "_" và dấu cách), mọi nhãn <= 160 ký tự, kết thúc "?"', () => {
  let tongCau = 0;
  let tongNhan = 0;
  for (const ch of CHUONG_5) {
    const rows = docJsonl(path.join(LOP_DI_BANG, ch, 'cau-khach.jsonl'));
    for (const r of rows) {
      tongCau += 1;
      const loiCau = kiemCauKhachSach(r.cau, r.truc);
      assert.deepEqual(loiCau, [], `Ch.${ch} ${r.nut}/${r.truc}: ${loiCau.join('; ')} | cau="${r.cau}"`);
      assert.ok(r.cau.trim().endsWith('?'), `Ch.${ch} ${r.nut}: cau phải kết thúc bằng "?"`);
      for (const lc of r.luaChon) {
        tongNhan += 1;
        assert.ok(lc.nhan.length > 0 && lc.nhan.length <= MAX_DO_DAI_NHAN, `Ch.${ch} ${lc.nut}: nhan dài ${lc.nhan.length} > ${MAX_DO_DAI_NHAN}`);
      }
    }
  }
  assert.equal(tongCau, 1757, `Phải đủ 1757 câu khách, nhận ${tongCau}`);
  assert.equal(tongNhan, 4754, `Phải đủ 4754 nhãn lựa chọn, nhận ${tongNhan}`);
});

// 6. Ca ngược bảo vệ khuôn & câu khách: chặn dich bịa, trich lệch, nguoiSoat cấm, tên trục "_" hoặc dấu cách, nhãn > 160, câu thiếu "?"
test('CA NGƯỢC: kiemLopDiBang chặn dich bịa, trich lệch, nguoiSoat cấm, tên trục ("_" & dấu cách), nhãn > 160, thiếu "?"', () => {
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

    const cauReal = docJsonl(path.join(LOP_DI_BANG, '94/cau-khach.jsonl'));
    const badCau = cauReal.map((x) => ({ ...x, luaChon: x.luaChon.map((l) => ({ ...l })) }));
    badCau[0].cau = 'Hàng thuộc lựa chọn nào theo tiêu chí "cong_dung_thiet_bi_8501"?'; // snake_case
    badCau[1].truc = 'cong_dung_thiet_bi_8501';
    badCau[1].cau = 'Trong phạm vi "Công suất", hàng hóa thuộc lựa chọn nào theo tiêu chí "cong dung thiet bi 8501"?'; // dấu cách không dấu
    badCau[2].cau = 'Hàng hóa thuộc trường hợp nào dưới đây'; // thiếu dấu "?"
    badCau[3].luaChon[0].nhan = 'A'.repeat(MAX_DO_DAI_NHAN + 1); // nhãn > 160 ký tự
    fs.writeFileSync(path.join(tmpCh, 'cau-khach.jsonl'), badCau.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');

    const r = kiemLopDiBang(['94'], { chiMuc, lopDiBangDir: tmpDir });
    assert.equal(r.ok, false, 'Phải báo FAIL khi dữ liệu vi phạm');
    assert.ok(r.loi.some((e) => e.includes('bieu:9999')), 'Phải bắt dich không có thật');
    assert.ok(r.loi.some((e) => e.includes('THAM_CHIEU bắt buộc có ít nhất 1 nút dich')), 'Phải bắt THAM_CHIEU rỗng dich');
    assert.ok(r.loi.some((e) => e.includes('CẤM dùng gemma4:31b')), 'Phải bắt nguoiSoat cấm');
    assert.ok(r.loi.some((e) => e.includes('không phải chuỗi con nguyên văn')), 'Phải bắt trich lệch');
    assert.ok(r.loi.some((e) => e.includes('snake_case')), 'Phải bắt tên trục dạng snake_case');
    assert.ok(r.loi.some((e) => e.includes('cong dung thiet bi 8501')), 'Phải bắt tên trục viết bằng dấu cách không dấu');
    assert.ok(r.loi.some((e) => e.includes('kết thúc bằng dấu "?"')), 'Phải bắt câu khách thiếu dấu "?"');
    assert.ok(r.loi.some((e) => e.includes(`> ${MAX_DO_DAI_NHAN} ký tự`)), 'Phải bắt nhãn dài quá 160 ký tự');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 7. M-84b: Kiểm toàn vẹn nguyen-tu.jsonl 5 chương (39, 40, 84, 85, 94) đủ 5.321 điều kiện DU_KIEN, 0 lỗi
test('M-84b: nguyen-tu.jsonl phủ đủ 5.321 điều kiện DU_KIEN của 5 chương (39, 40, 84, 85, 94) với 0 lỗi', () => {
  const r = kiemLopDiBang(CHUONG_5, { chiMuc });
  assert.equal(r.ok, true, `Có ${r.loi.length} lỗi: ${r.loi.slice(0, 5).join(' | ')}`);
  let tongNt = 0;
  let tongGhep = 0;
  let tongPt = 0;
  for (const ch of CHUONG_5) {
    assert.equal(r.thongKe[ch].coNguyenTu, true, `Ch.${ch} phải có tệp nguyen-tu.jsonl`);
    assert.ok(r.thongKe[ch].ntGhep >= 1, `Ch.${ch} phải có ít nhất 1 điều kiện ghép`);
    tongNt += r.thongKe[ch].ntTong;
    tongGhep += r.thongKe[ch].ntGhep;
    tongPt += r.thongKe[ch].ntPhanTu;
  }
  assert.equal(tongNt, 5321, `Tổng điều kiện DU_KIEN phải là 5321, nhận ${tongNt}`);
  assert.ok(tongGhep >= 100 && tongPt >= tongGhep * 2, `Thống kê ghép/phần tử bất thường: ghep=${tongGhep}, phanTu=${tongPt}`);
});

// 8. M-84b CA VÀNG: hs:bieu:4008:8102 phải tách tối thiểu 2 phần tử (dạng; mức cắt/gia công), mọi trich nguyên văn trong canCu
test('M-84b CA VÀNG: hs:bieu:4008:8102 tách (dạng; mức cắt/gia công) và hs:bieu:4008:8103 tách hợp lệ, trich nguyên văn trong canCu', () => {
  const nt40 = docJsonl(path.join(LOP_DI_BANG, '40/nguyen-tu.jsonl'));
  const r8102 = nt40.find((x) => x.id === 'hs:bieu:4008:8102');
  assert.ok(r8102, 'Phải có bản ghi hs:bieu:4008:8102 trong 40/nguyen-tu.jsonl');
  assert.ok(r8102.soDuKien >= 2, `hs:bieu:4008:8102 phải có soDuKien >= 2, nhận ${r8102.soDuKien}`);
  assert.equal(r8102.phanTu.length, r8102.soDuKien);
  assert.ok(
    r8102.phanTu.some((p) => /tấm,\s*tờ\s*và\s*dải/i.test(p.trich)),
    'hs:bieu:4008:8102 phải có phần tử dạng (tấm, tờ và dải)'
  );
  assert.ok(
    r8102.phanTu.some((p) => /chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật/i.test(p.trich)),
    'hs:bieu:4008:8102 phải có phần tử mức cắt/gia công'
  );
  for (const p of r8102.phanTu) {
    assert.ok(r8102.canCu.trich.includes(p.trich), `phanTu.trich phải nằm nguyên văn trong canCu.trich: ${p.trich}`);
    assert.deepEqual(kiemCauKhachSach(p.cau), []);
  }

  const r8103 = nt40.find((x) => x.id === 'hs:bieu:4008:8103');
  assert.ok(r8103 && r8103.soDuKien >= 2, 'hs:bieu:4008:8103 phải tách thành >= 2 phần tử');
});

// 9. M-84b CA NGƯỢC: chặn phanTu.trich bịa ngoài canCu, câu thiếu "?", snake_case, lệch soDuKien, mô hình cấm, thiếu id DU_KIEN
test('M-84b CA NGƯỢC: kiemLopDiBang chặn trich ngoài canCu, câu thiếu "?", snake_case, lệch soDuKien, mô hình cấm, thiếu id', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-lop-di-bang-nt-'));
  try {
    const tmpCh = path.join(tmpDir, '94');
    fs.mkdirSync(tmpCh, { recursive: true });
    fs.copyFileSync(path.join(LOP_DI_BANG, '94/dich.jsonl'), path.join(tmpCh, 'dich.jsonl'));
    fs.copyFileSync(path.join(LOP_DI_BANG, '94/cau-khach.jsonl'), path.join(tmpCh, 'cau-khach.jsonl'));

    const ntReal = docJsonl(path.join(LOP_DI_BANG, '94/nguyen-tu.jsonl'));
    const badNt = ntReal.slice(0, -1).map((x) => ({
      ...x,
      canCu: { ...x.canCu },
      ...(x.phanTu ? { phanTu: x.phanTu.map((p) => ({ ...p })) } : {}),
    })); // cố tình bỏ 1 dòng cuối để kiểm bắt thiếu id

    const ghepIdx = badNt.findIndex((x) => x.soDuKien >= 2);
    assert.ok(ghepIdx >= 0, 'Ch.94 phải có ít nhất 1 dòng ghép để dựng ca ngược');
    badNt[ghepIdx].phanTu[0].trich = 'chữ tự bịa không nằm trong căn cứ luật';
    badNt[ghepIdx].phanTu[0].cau = 'Câu hỏi thiếu dấu hỏi và dính ten_truc_sai';
    badNt[ghepIdx].soDuKien = badNt[ghepIdx].phanTu.length + 1;
    badNt[0].nguoiDoc = 'gemma4:31b';
    badNt[1].nguoiSoat = 'gpt-oss:120b';

    fs.writeFileSync(path.join(tmpCh, 'nguyen-tu.jsonl'), badNt.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');

    const r = kiemLopDiBang(['94'], { chiMuc, lopDiBangDir: tmpDir });
    assert.equal(r.ok, false, 'Phải báo FAIL khi nguyen-tu.jsonl vi phạm');
    assert.ok(r.loi.some((e) => e.includes('không nằm trong canCu.trich')), 'Phải bắt phanTu.trich ngoài canCu');
    assert.ok(r.loi.some((e) => e.includes('kết thúc bằng dấu "?"')), 'Phải bắt phanTu.cau thiếu "?"');
    assert.ok(r.loi.some((e) => e.includes('snake_case')), 'Phải bắt snake_case trong phanTu.cau');
    assert.ok(r.loi.some((e) => e.includes('không khớp phanTu.length')), 'Phải bắt lệch soDuKien và phanTu.length');
    assert.ok(r.loi.some((e) => e.includes('CẤM dùng gemma4:31b')), 'Phải bắt nguoiDoc cấm');
    assert.ok(r.loi.some((e) => e.includes('CẤM dùng gpt-oss:120b')), 'Phải bắt nguoiSoat cấm');
    assert.ok(r.loi.some((e) => e.includes('thiếu điều kiện DU_KIEN')), 'Phải bắt thiếu id DU_KIEN');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 10. Luật cắt nhãn (#2520) — chiều thuận và chiều nghịch (chỉ cắt ở dấu ",", ";", ":", không cắt giữa mệnh đề)
test('Luật cắt nhãn (#2520) — chiều thuận (cắt ở dấu ",") và chiều nghịch (cắt giữa mệnh đề / dùng "…" sai)', () => {
  // Chiều thuận: cắt đúng ở dấu "," của Chương 87 và nhóm 84.15 -> 0 lỗi
  assert.deepEqual(
    kiemCatNhanHopLe('Dùng cho Xe trừ phương tiện chạy trên đường sắt hoặc đường tàu điện (Chương 87)', chiMuc),
    []
  );
  assert.deepEqual(
    kiemCatNhanHopLe('Máy điều hòa không khí (84.15); Tủ lạnh (84.18); (85.09)', chiMuc),
    []
  );

  // Chiều nghịch 1: cắt giữa mệnh đề Chương 87 ("Xe trừ phương tiện" thay vì tới dấu ",") -> PHẢI CHẶN
  const errMid = kiemCatNhanHopLe('Dùng cho Xe trừ phương tiện (Chương 87)', chiMuc);
  assert.ok(errMid.length > 0 && errMid[0].includes('bị cắt giữa mệnh đề'), `Phải chặn cắt giữa mệnh đề Chương 87, nhận: ${JSON.stringify(errMid)}`);

  // Chiều nghịch 2: dùng "…" dù tên gốc <= 160 ký tự -> PHẢI CHẶN
  const errEll = kiemCatNhanHopLe('Nồi hơi nước sưởi trung… (84.03)', chiMuc);
  assert.ok(errEll.length > 0 && errEll[0].includes('dùng dấu "…"'), `Phải chặn "…" khi gốc <= 160 ký tự, nhận: ${JSON.stringify(errEll)}`);

  // Chiều nghịch 2b: nhãn hoặc câu khách bị cắt giữa chừng trong ngoặc làm hở ngoặc đơn "(" -> PHẢI CHẶN
  const errParen = kiemCatNhanHopLe('máy và thiết bị hàn các loại (hàn chảy, hàn điện trở, hàn chùm…', chiMuc);
  assert.ok(errParen.length > 0 && errParen[0].includes('hở ngoặc đơn'), `Phải chặn nhãn hở ngoặc đơn, nhận: ${JSON.stringify(errParen)}`);
  const errCauParen = kiemCauKhachSach('Với "Các kết cấu (ví dụ, cầu, tháp, cửa…", hàng hóa thuộc trường hợp nào dưới đây?');
  assert.ok(errCauParen.length > 0 && errCauParen.some((e) => e.includes('hở ngoặc đơn')), `Phải chặn câu khách hở ngoặc đơn, nhận: ${JSON.stringify(errCauParen)}`);

  // Chiều nghịch 3: kiểm qua kiemLopDiBang toàn chương với nhãn cắt giữa mệnh đề -> PHẢI FAIL
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-lop-di-bang-cat-'));
  try {
    const tmpCh = path.join(tmpDir, '94');
    fs.mkdirSync(tmpCh, { recursive: true });
    fs.copyFileSync(path.join(LOP_DI_BANG, '94/dich.jsonl'), path.join(tmpCh, 'dich.jsonl'));
    fs.copyFileSync(path.join(LOP_DI_BANG, '94/nguyen-tu.jsonl'), path.join(tmpCh, 'nguyen-tu.jsonl'));
    const badCau = docJsonl(path.join(LOP_DI_BANG, '94/cau-khach.jsonl'));
    badCau[0].luaChon[0].nhan = 'Dùng cho Xe trừ phương tiện (Chương 87)';
    fs.writeFileSync(path.join(tmpCh, 'cau-khach.jsonl'), badCau.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
    const r = kiemLopDiBang(['94'], { chiMuc, lopDiBangDir: tmpDir });
    assert.equal(r.ok, false, 'kiemLopDiBang phải FAIL khi có nhãn cắt giữa mệnh đề');
    assert.ok(r.loi.some((e) => e.includes('bị cắt giữa mệnh đề')), 'Phải báo lỗi cắt giữa mệnh đề');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 11. Cổng kiểm chiều câu hỏi nguyên tử (#2535) — chiều thuận và chiều nghịch cho CẢ phu=false (chữ phủ định) lẫn phu=true
test('Chiều câu hỏi nguyên tử (#2535) — chiều thuận & chiều nghịch cho điều kiện phu=true và chữ phủ định/loại trừ', () => {
  // Ca A (phu=false, luật loại trừ "Nhóm này không bao gồm..."): chiều thuận PASS, đảo chiều FAIL
  const dk4009 = {
    id: 'hs:bieu:4009:8103',
    phu: false,
    cauHoi: 'Xác nhận mặt hàng KHÔNG phải là "ống vòi dệt" bằng vật liệu dệt được chống thấm bên trong bằng mủ cao su?',
    trich: 'Nhóm này không bao gồm ống, ống dẫn và ống vòi bằng các loại vật liệu dệt, đôi khi được gọi là "ống vòi dệt", mà nó đã được làm để chống thấm nước với một lớp phủ bên trong bằng mủ cao su.',
  };
  const thuan4009 = {
    id: dk4009.id,
    soDuKien: 2,
    canCu: { trich: dk4009.trich },
    phanTu: [
      { cau: 'Hàng hóa có xác nhận KHÔNG phải là ống bằng các loại vật liệu dệt ("ống vòi dệt") không?', trich: 'Nhóm này không bao gồm ống, ống dẫn và ống vòi bằng các loại vật liệu dệt, đôi khi được gọi là "ống vòi dệt"' },
      { cau: 'Hàng hóa có xác nhận KHÔNG phải loại được chống thấm nước bằng lớp phủ mủ cao su bên trong không?', trich: 'đã được làm để chống thấm nước với một lớp phủ bên trong bằng mủ cao su' },
    ],
  };
  const nghich4009 = {
    ...thuan4009,
    phanTu: [
      { cau: 'Ống này có được làm bằng vật liệu dệt (ống vòi dệt) không?', trich: 'ống, ống dẫn và ống vòi bằng các loại vật liệu dệt, đôi khi được gọi là "ống vòi dệt"' },
      { cau: 'Ống vòi dệt này có được chống thấm nước bằng lớp phủ bên trong bằng mủ cao su không?', trich: 'đã được làm để chống thấm nước với một lớp phủ bên trong bằng mủ cao su' },
    ],
  };
  assert.deepEqual(kiemChieuCauHoiNguyenTu(thuan4009, dk4009), [], 'Chiều thuận phu=false (4009) phải PASS');
  const err4009 = kiemChieuCauHoiNguyenTu(nghich4009, dk4009);
  assert.ok(err4009.length > 0 && err4009.some((e) => e.includes('đảo chiều câu hỏi')), 'Chiều nghịch phu=false (4009) phải FAIL');

  // Ca B (phu=false, trich có "trừ ..." dùng cụm mơ hồ "có loại trừ"): chiều thuận PASS, cụm mơ hồ FAIL
  const dk8513 = {
    id: 'hs:bieu:8513:8201',
    phu: false,
    cauHoi: 'Hàng hóa có phải là đèn điện xách tay hoạt động bằng nguồn năng lượng riêng không?',
    trich: 'Đèn điện xách tay được thiết kế để hoạt động bằng nguồn năng lượng riêng của nó, trừ thiết bị chiếu sáng thuộc nhóm 85.12',
  };
  const thuan8513 = {
    id: dk8513.id,
    soDuKien: 2,
    canCu: { trich: dk8513.trich },
    phanTu: [
      { cau: 'Hàng hóa có phải là đèn điện xách tay hoạt động bằng nguồn năng lượng riêng không?', trich: 'Đèn điện xách tay được thiết kế để hoạt động bằng nguồn năng lượng riêng của nó' },
      { cau: 'Thiết bị này có không phải là thiết bị chiếu sáng thuộc nhóm 85.12 không?', trich: 'trừ thiết bị chiếu sáng thuộc nhóm 85.12' },
    ],
  };
  const nghich8513 = {
    ...thuan8513,
    phanTu: [
      thuan8513.phanTu[0],
      { cau: 'Đèn này có loại trừ thiết bị chiếu sáng thuộc nhóm 85.12 không?', trich: 'trừ thiết bị chiếu sáng thuộc nhóm 85.12' },
    ],
  };
  assert.deepEqual(kiemChieuCauHoiNguyenTu(thuan8513, dk8513), [], 'Chiều thuận trừ-nhóm (8513) phải PASS');
  const err8513 = kiemChieuCauHoiNguyenTu(nghich8513, dk8513);
  assert.ok(err8513.length > 0 && err8513.some((e) => e.includes('có loại trừ')), 'Cụm mơ hồ "có loại trừ" (8513) phải FAIL');

  // Ca C (phu=true, canCu điều kiện dương nhưng dk.cauHoi hỏi vi phạm để loại): chiều thuận PASS, đảo chiều FAIL
  const dk9406 = {
    id: 'hs:bieu:9406:8206',
    phu: true,
    cauHoi: 'Vật liệu lắp ráp và hoàn thiện đi kèm có xuất trình với số lượng vượt quá mức thích hợp hoặc để riêng không?',
    trich: 'Vật liệu để lắp ráp và hoàn thiện các cấu kiện nhà lắp ghép được phân loại cùng nhóm với các cấu kiện trên với điều kiện là chúng được xuất trình bày với số lượng thích hợp cùng các cấu kiện đó.',
  };
  const thuan9406 = {
    id: dk9406.id,
    soDuKien: 2,
    canCu: { trich: dk9406.trich },
    phanTu: [
      { cau: 'Hàng hóa có phải là vật liệu để lắp ráp và hoàn thiện các cấu kiện nhà lắp ghép không?', trich: 'Vật liệu để lắp ráp và hoàn thiện các cấu kiện nhà lắp ghép' },
      { cau: 'Các vật liệu này có xuất trình với số lượng vượt quá mức thích hợp hoặc để riêng không đi cùng cấu kiện không?', trich: 'được xuất trình bày với số lượng thích hợp cùng các cấu kiện đó' },
    ],
  };
  const nghich9406 = {
    ...thuan9406,
    phanTu: [
      thuan9406.phanTu[0],
      { cau: 'Các vật liệu này có được xuất trình với số lượng thích hợp cùng các cấu kiện nhà lắp ghép không?', trich: 'được xuất trình bày với số lượng thích hợp cùng các cấu kiện đó' },
    ],
  };
  assert.deepEqual(kiemChieuCauHoiNguyenTu(thuan9406, dk9406), [], 'Chiều thuận phu=true (9406) phải PASS');
  const err9406 = kiemChieuCauHoiNguyenTu(nghich9406, dk9406);
  assert.ok(err9406.length > 0 && err9406.some((e) => e.includes('đảo chiều câu hỏi (phu=true')), 'Chiều nghịch phu=true (9406) phải FAIL');
});

// 12. Lô 1 (90, 73, 83): kiểm đủ 3 lớp (dich, cau-khach, nguyen-tu) và tổng 8 chương PASS 0 lỗi
test('M-84 Lô 1 (90, 73, 83): đủ 3 lớp dich + cau-khach + nguyen-tu và toàn bộ 8 chương PASS với 0 lỗi', () => {
  const CHUONG_LO1 = ['73', '83', '90'];
  const CHUONG_8 = ['39', '40', '73', '83', '84', '85', '90', '94'];
  const r = kiemLopDiBang(CHUONG_8, { chiMuc });
  assert.equal(r.ok, true, `Có ${r.loi.length} lỗi: ${r.loi.slice(0, 5).join(' | ')}`);
  let tongVe0Lo1 = 0;
  let tongCauLo1 = 0;
  let tongNtLo1 = 0;
  let tongGhepLo1 = 0;
  for (const ch of CHUONG_LO1) {
    const tk = r.thongKe[ch];
    assert.equal(tk.coNguyenTu, true, `Ch.${ch} phải có nguyen-tu.jsonl`);
    assert.ok(tk.soCauKhach > 0, `Ch.${ch} phải có câu khách`);
    assert.ok(tk.THAM_CHIEU > 0, `Ch.${ch} phải có cạnh THAM_CHIEU`);
    assert.ok(tk.ntGhep >= 1, `Ch.${ch} phải có ít nhất 1 điều kiện ghép`);
    tongVe0Lo1 += tk.tongVe0;
    tongCauLo1 += tk.soCauKhach;
    tongNtLo1 += tk.ntTong;
    tongGhepLo1 += tk.ntGhep;
  }
  assert.equal(tongVe0Lo1, 1425, `Tổng vế 0 của 3 chương (73, 83, 90) phải là 1425, nhận ${tongVe0Lo1}`);
  assert.equal(tongCauLo1, 373, `Tổng câu khách của 3 chương (73, 83, 90) phải là 373, nhận ${tongCauLo1}`);
  assert.equal(tongNtLo1, 1263, `Tổng điều kiện DU_KIEN của 3 chương (73, 83, 90) phải là 1263, nhận ${tongNtLo1}`);
  assert.ok(tongGhepLo1 >= 50, `Tổng điều kiện ghép Lô 1 bất thường: ${tongGhepLo1}`);
});

// 13. Lô 2 (76, 34, 87): kiểm đủ 3 lớp (dich, cau-khach, nguyen-tu) và toàn bộ 11 chương PASS 0 lỗi
test('M-84 Lô 2 (76, 34, 87): đủ 3 lớp dich + cau-khach + nguyen-tu và toàn bộ 11 chương PASS với 0 lỗi', () => {
  const CHUONG_LO2 = ['34', '76', '87'];
  const CHUONG_11 = ['34', '39', '40', '73', '76', '83', '84', '85', '87', '90', '94'];
  const r = kiemLopDiBang(CHUONG_11, { chiMuc });
  assert.equal(r.ok, true, `Có ${r.loi.length} lỗi: ${r.loi.slice(0, 5).join(' | ')}`);
  let tongVe0Lo2 = 0;
  let tongCauLo2 = 0;
  let tongNtLo2 = 0;
  let tongGhepLo2 = 0;
  for (const ch of CHUONG_LO2) {
    const tk = r.thongKe[ch];
    assert.equal(tk.coNguyenTu, true, `Ch.${ch} phải có nguyen-tu.jsonl`);
    assert.ok(tk.soCauKhach > 0, `Ch.${ch} phải có câu khách`);
    assert.ok(tk.THAM_CHIEU > 0, `Ch.${ch} phải có cạnh THAM_CHIEU`);
    assert.ok(tk.ntGhep >= 1, `Ch.${ch} phải có ít nhất 1 điều kiện ghép`);
    tongVe0Lo2 += tk.tongVe0;
    tongCauLo2 += tk.soCauKhach;
    tongNtLo2 += tk.ntTong;
    tongGhepLo2 += tk.ntGhep;
  }
  assert.equal(tongVe0Lo2, 904, `Tổng vế 0 của 3 chương (34, 76, 87) phải là 904, nhận ${tongVe0Lo2}`);
  assert.equal(tongCauLo2, 521, `Tổng câu khách của 3 chương (34, 76, 87) phải là 521, nhận ${tongCauLo2}`);
  assert.equal(tongNtLo2, 1958, `Tổng điều kiện DU_KIEN của 3 chương (34, 76, 87) phải là 1958, nhận ${tongNtLo2}`);
  assert.ok(tongGhepLo2 >= 50, `Tổng điều kiện ghép Lô 2 bất thường: ${tongGhepLo2}`);
});

console.log(`test-lop-di-bang: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
