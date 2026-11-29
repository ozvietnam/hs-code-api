#!/usr/bin/env node
// scripts/test-lop-di-bang.mjs — M-84 (#2514, ADR-0012):
// Kiểm lớp dẫn đường đi bảng (data/ho-so-ma/lop-di-bang/<ch>/{dich.jsonl, cau-khach.jsonl})
// và đi bảng bằng máy trọn 3 ca thật của ADR-0012 + các ca ngược bảo vệ khuôn/nguồn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kiemLopDiBang, kiemCauKhachSach, MAX_DO_DAI_NHAN, napChiMucLuat } from './ho-so-ma/lop-di-bang.mjs';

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
  assert.match(cau.luaChon[0].nhan, /Thiết bị cơ điện gia dụng.*\(85\.09\)/);
  assert.match(cau.luaChon[1].nhan, /\(Chương 87\)/);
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
    badCau[3].luaChon[0] = { ...badCau[3].luaChon[0], nhan: 'can_cau' }; // snake_case nhan
    badCau[4] = { ...badCau[3], luaChon: badCau[3].luaChon.map(l => ({ ...l })) };
    badCau[4].luaChon[0].nhan = 'A'.repeat(MAX_DO_DAI_NHAN + 1); // nhãn > 160 ký tự
    fs.writeFileSync(path.join(tmpCh, 'cau-khach.jsonl'), badCau.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');

    const r = kiemLopDiBang(['94'], { chiMuc, lopDiBangDir: tmpDir });
    assert.equal(r.ok, false, 'Phải báo FAIL khi dữ liệu vi phạm');
    assert.ok(r.loi.some((e) => e.includes('bieu:9999')), 'Phải bắt dich không có thật');
    assert.ok(r.loi.some((e) => e.includes('THAM_CHIEU bắt buộc có ít nhất 1 nút dich')), 'Phải bắt THAM_CHIEU rỗng dich');
    assert.ok(r.loi.some((e) => e.includes('CẤM dùng gemma4:31b')), 'Phải bắt nguoiSoat cấm');
    assert.ok(r.loi.some((e) => e.includes('không phải chuỗi con nguyên văn')), 'Phải bắt trich lệch');
    assert.ok(r.loi.some((e) => e.includes('snake_case')), 'Phải bắt tên trục dạng snake_case');
    assert.ok(r.loi.some((e) => e.includes('nhan') && e.includes('snake_case')), 'Phải bắt nhãn lựa chọn dạng snake_case');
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

console.log(`test-lop-di-bang: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
