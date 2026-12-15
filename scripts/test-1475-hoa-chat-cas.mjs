#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #1475 — Lớp chính sách hóa chất theo mã CAS & nồng độ (HoaChatPolicyEngineV2026):
 * Luật Hóa chất 69/2025/QH15 + NĐ 24/2026/NĐ-CP (1.377 dòng, 4 Phụ lục) + NĐ 26/2026/NĐ-CP + TT 01/2026/TT-BCT.
 *
 * Tất định, ngoại tuyến, 0 lượt LLM, 0 byte 0x25.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const {
  kiemCasMod10,
  trichThanhPhanCas,
  traCuuCas,
  danhGiaChinhSachHoaChat,
  thongTinDanhMucNd24,
} = require('../lib/hoa-chat-nd24');
const { mapTaxLookup, mapTaxRecord } = require('../lib/tax-mapper');
const { buildTaxLookup } = require('../lib/tax-lookup');
const taxHandler = require('../api/tax');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 420));
  }
}

function mkRes() {
  const headers = {};
  return {
    _s: 200,
    _j: null,
    headers,
    setHeader(k, v) { headers[k] = v; },
    getHeader(k) { return headers[k]; },
    removeHeader(k) { delete headers[k]; },
    status(c) { this._s = c; return this; },
    json(p) { this._j = p; return this; },
    end() { return this; },
  };
}

// ── 1. Toàn vẹn dữ liệu data/hoa-chat-nd24-2026.json & kiemCasMod10 ──────────────────────────────
{
  const dataPath = path.join(ROOT, 'data', 'hoa-chat-nd24-2026.json');
  const enginePath = path.join(ROOT, 'lib', 'hoa-chat-nd24.js');
  const dataBuf = fs.readFileSync(dataPath);
  const engineBuf = fs.readFileSync(enginePath);
  const dataJson = JSON.parse(dataBuf.toString('utf8'));
  const info = thongTinDanhMucNd24();

  check('1.1 data/hoa-chat-nd24-2026.json và lib/hoa-chat-nd24.js có 0 byte 0x25 và không BOM',
    dataBuf.filter((b) => b === 0x25).length === 0
      && engineBuf.filter((b) => b === 0x25).length === 0
      && !(dataBuf[0] === 0xef && dataBuf[1] === 0xbb && dataBuf[2] === 0xbf),
    { dataPct: dataBuf.filter((b) => b === 0x25).length, enginePct: engineBuf.filter((b) => b === 0x25).length });

  check('1.2 Danh mục NĐ 24/2026 đủ 1.377 dòng, >= 1.250 CAS duy nhất (1.258), 14 dòng không-CAS, 4 nguồn pháp lý và 10 chất PL XIX TT 01/2026',
    dataJson.version === '2026-12-14'
      && info.tongDong === 1377
      && info.tongCasDuyNhat >= 1250
      && info.tongCasDuyNhat === 1258
      && info.soDongKhongCas === 14
      && dataJson.nguonPhapLy.length === 4
      && dataJson.phuLucXIX_tt01_2026.length === 10,
    info);

  const rowsWithCas = dataJson.danhMuc.filter((r) => typeof r.cas === 'string' && r.cas.trim());
  const mod10Mismatch = rowsWithCas.filter((r) => kiemCasMod10(r.cas) !== r.casMod10Ok);
  const mod10False = rowsWithCas.filter((r) => !r.casMod10Ok).map((r) => r.cas).sort();
  check('1.3 kiemCasMod10 khớp 100 phần trăm cờ casMod10Ok trên toàn bộ 1.363 dòng có CAS (1.360 đúng, 3 lỗi in nguồn Công báo 77)',
    rowsWithCas.length === 1363
      && mod10Mismatch.length === 0
      && JSON.stringify(mod10False) === JSON.stringify(['10037-74-3', '10118-77-6', '7746-08-4']),
    { total: rowsWithCas.length, mod10Mismatch: mod10Mismatch.length, mod10False });

  check('1.4 kiemCasMod10 kiểm chứng chuẩn hóa và từ chối định dạng/checksum sai',
    kiemCasMod10('7429-90-5') === true
      && kiemCasMod10('64742-94-5') === true
      && kiemCasMod10('1330-20-7') === true
      && kiemCasMod10('7429-90-4') === false
      && kiemCasMod10('1-23-4') === false
      && kiemCasMod10('') === false
      && kiemCasMod10(null) === false);

  const al = traCuuCas('7429-90-5');
  const xyl = traCuuCas('1330-20-7');
  const naphtha = traCuuCas('64742-94-5');
  check('1.5 traCuuCas: 7429-90-5 đúng PL II STT 21 (Bột nhôm), 1330-20-7 đúng PL I STT 39 (Xylen), 64742-94-5 không nằm trong NĐ 24',
    al.coTrongNd24 === true
      && al.casMod10Ok === true
      && al.matches.length === 1
      && al.matches[0].phuLuc === 'II'
      && al.matches[0].stt === 21
      && al.matches[0].nhomNghiaVu === 'HOA_CHAT_SXKD_CO_DIEU_KIEN'
      && xyl.coTrongNd24 === true
      && xyl.matches[0].phuLuc === 'I'
      && xyl.matches[0].stt === 39
      && naphtha.coTrongNd24 === false
      && naphtha.casMod10Ok === true,
    { al: al.matches[0], xyl: xyl.matches[0], naphtha });

  const t0 = performance.now();
  for (let i = 0; i < 100; i += 1) traCuuCas('7429-90-5');
  const hotMs = performance.now() - t0;
  check(`1.6 Hiệu năng tra cứu nóng 100 lượt CAS nhanh (${hotMs.toFixed(2)} ms < 50 ms)`, hotMs < 50, { hotMs });
}

// ── 2. Trích xuất thành phần CAS từ 3 nguồn (ingredients, cas query, text tự do) ────────────────
{
  const pText = trichThanhPhanCas({
    text: 'Aluminium pigment powder = bột nhôm vảy (CAS 7429-90-5) 65\u0025 + mineral spirit (CAS 64742-94-5) 35\u0025',
  });
  check('2.1 trichThanhPhanCas từ text #1475: trích đúng 7429-90-5 (65) và 64742-94-5 (35)',
    pText.length === 2
      && pText[0].cas === '7429-90-5' && pText[0].weightPercent === 65
      && pText[1].cas === '64742-94-5' && pText[1].weightPercent === 35,
    pText);

  const pComma = trichThanhPhanCas({ text: 'Dung dịch chứa CAS 103-79-7: 0,5 phần trăm và 65 wt CAS 7429-90-5' });
  const pNoLeak = trichThanhPhanCas({ text: 'Dung dịch chứa CAS 103-79-7: 0,5 phần trăm và CAS 7429-90-5' });
  check('2.2 trichThanhPhanCas hỗ trợ dấu phẩy thập phân "0,5 phần trăm", dạng đứng trước "65 wt", và không rò hàm lượng sang CAS kế tiếp',
    pComma.length === 2
      && pComma.find((x) => x.cas === '103-79-7')?.weightPercent === 0.5
      && pComma.find((x) => x.cas === '7429-90-5')?.weightPercent === 65
      && pNoLeak.length === 2
      && pNoLeak.find((x) => x.cas === '103-79-7')?.weightPercent === 0.5
      && pNoLeak.find((x) => x.cas === '7429-90-5')?.weightPercent === null,
    { pComma, pNoLeak });

  const pQuery = trichThanhPhanCas({ cas: '7429-90-5:65,64742-94-5:35' });
  const pSemi = trichThanhPhanCas({ cas: '7429-90-5;64742-94-5' });
  check('2.3 trichThanhPhanCas từ chuỗi query dạng "cas:percent,cas:percent" và "cas;cas"',
    pQuery.length === 2 && pQuery[0].weightPercent === 65 && pQuery[1].weightPercent === 35
      && pSemi.length === 2 && pSemi[0].weightPercent === null && pSemi[1].weightPercent === null,
    { pQuery, pSemi });

  const pDedup = trichThanhPhanCas({
    ingredients: [{ cas: '7429-90-5', weightPercent: null, name: 'Bột nhôm' }],
    cas: '7429-90-5:65',
  });
  check('2.4 trichThanhPhanCas khử trùng theo mã CAS và ưu tiên giữ weightPercent hữu hạn',
    pDedup.length === 1 && pDedup[0].cas === '7429-90-5' && pDedup[0].weightPercent === 65 && pDedup[0].name === 'Bột nhôm',
    pDedup);

  const longNoise = 'a '.repeat(20000) + 'CAS 7429-90-5 65\u0025';
  const t0 = performance.now();
  trichThanhPhanCas({ text: longNoise });
  const redosMs = performance.now() - t0;
  check(`2.5 An toàn ReDoS trên văn bản 40.000 ký tự (${redosMs.toFixed(2)} ms < 50 ms)`, redosMs < 50, { redosMs });
}

// ── 3. Ca thật #1475: 32129011 (bột nhôm vảy 65 phần trăm + mineral spirit 35 phần trăm) ────────
{
  const desc1475 = 'Aluminium pigment powder = bột nhôm vảy (CAS 7429-90-5) 65\u0025 + mineral spirit (CAS 64742-94-5) 35\u0025';

  // Nhánh 1: <= 5 phần trăm
  const bLow = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    ingredients: [
      { cas: '7429-90-5', weightPercent: 5 },
      { cas: '64742-94-5', weightPercent: 95 },
    ],
  });
  check('3.1 Ca #1475 (<= 5 phần trăm): Trục A miễn NSW (điểm đ khoản 7 Điều 6), Trục B KHONG_THUOC_HON_HOP_HOA_CHAT_CO_DIEU_KIEN (INFO)',
    bLow.trackA_khaiBaoNsw.batBuoc === false
      && bLow.trackA_khaiBaoNsw.maKetLuan === 'MIEN_TRU_KHAI_BAO_NSW'
      && /điểm đ khoản 7 Điều 6/.test(bLow.trackA_khaiBaoNsw.canCu)
      && bLow.trackB_danhMucNd24.maKetLuan === 'KHONG_THUOC_HON_HOP_HOA_CHAT_CO_DIEU_KIEN'
      && bLow.trackB_danhMucNd24.muc === 'INFO'
      && bLow.trackB_danhMucNd24.customsBlocking === false
      && bLow.casTrung.some((x) => x.cas === '7429-90-5')
      && bLow.casKhongTrongNd24.some((x) => x.cas === '64742-94-5'),
    { a: bLow.trackA_khaiBaoNsw, b: bLow.trackB_danhMucNd24 });

  // Nhánh 2: 65 phần trăm + KINH_DOANH
  const bKd = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    text: desc1475,
    importPurpose: 'KINH_DOANH',
  });
  check('3.2 Ca #1475 (65 phần trăm + KINH_DOANH): BLOCKING, YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT, dẫn Điều 10 khoản 2, 4',
    bKd.trackA_khaiBaoNsw.batBuoc === false
      && bKd.trackB_danhMucNd24.maKetLuan === 'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT'
      && bKd.trackB_danhMucNd24.muc === 'BLOCKING'
      && bKd.trackB_danhMucNd24.customsBlocking === true
      && /Điều 10 khoản 2, khoản 4/.test(bKd.trackB_danhMucNd24.canCu)
      && Boolean(bKd.trackB_danhMucNd24.ranhGioiThanhPhamVi),
    bKd.trackB_danhMucNd24);

  // Nhánh 3: 65 phần trăm + TU_SU_DUNG
  const bTsd = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    text: desc1475,
    importPurpose: 'TU_SU_DUNG',
  });
  check('3.3 Ca #1475 (65 phần trăm + TU_SU_DUNG): NOTICE, CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN, không chặn HQ',
    bTsd.trackA_khaiBaoNsw.batBuoc === false
      && bTsd.trackB_danhMucNd24.maKetLuan === 'CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN'
      && bTsd.trackB_danhMucNd24.muc === 'NOTICE'
      && bTsd.trackB_danhMucNd24.customsBlocking === false
      && /Điều 10 khoản 3/.test(bTsd.trackB_danhMucNd24.canCu),
    bTsd.trackB_danhMucNd24);

  // Nhánh 4: 65 phần trăm + không rõ mục đích (UNKNOWN)
  const bUnk = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    text: desc1475,
  });
  check('3.4 Ca #1475 (65 phần trăm + UNKNOWN): NOTICE, đủ 2 nhánh KINH_DOANH vs TU_SU_DUNG và ranh giới Điều 21 khoản 6 điểm c',
    bUnk.trackB_danhMucNd24.maKetLuan === 'CAN_XAC_DINH_MUC_DICH_NHAP_KHAU_HOA_CHAT_CO_DIEU_KIEN'
      && bUnk.trackB_danhMucNd24.muc === 'NOTICE'
      && bUnk.trackB_danhMucNd24.customsBlocking === false
      && Array.isArray(bUnk.trackB_danhMucNd24.nhanhXuLy)
      && bUnk.trackB_danhMucNd24.nhanhXuLy.length === 2
      && bUnk.trackB_danhMucNd24.nhanhXuLy.some((n) => n.importPurpose === 'KINH_DOANH' && n.customsBlocking === true)
      && bUnk.trackB_danhMucNd24.nhanhXuLy.some((n) => n.importPurpose === 'TU_SU_DUNG' && n.customsBlocking === false)
      && /Điều 21 khoản 6 điểm c/.test(bUnk.trackB_danhMucNd24.ranhGioiThanhPhamVi || ''),
    bUnk.trackB_danhMucNd24);

  // Nhánh 5: 65 phần trăm + SON_MUC_IN_THANH_PHAM -> miễn trừ Điều 21 khoản 6 điểm c
  const bExempt = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    text: desc1475,
    importPurpose: 'KINH_DOANH',
    productCategory: 'SON_MUC_IN_THANH_PHAM',
  });
  check('3.5 Ca #1475 (65 phần trăm + SON_MUC_IN_THANH_PHAM): INFO, MIEN_TRU_THANH_PHAM_DIEU_21_K6 theo Điều 21 khoản 6 điểm c',
    bExempt.trackB_danhMucNd24.maKetLuan === 'MIEN_TRU_THANH_PHAM_DIEU_21_K6'
      && bExempt.trackB_danhMucNd24.muc === 'INFO'
      && bExempt.trackB_danhMucNd24.customsBlocking === false
      && /Điều 21 khoản 6 điểm c/.test(bExempt.trackB_danhMucNd24.canCu),
    bExempt.trackB_danhMucNd24);

  // Tích hợp end-to-end qua buildTaxLookup bằng mô tả text có CAS
  const rLookupKd = buildTaxLookup('32129011', { name: desc1475, importPurpose: 'KINH_DOANH' });
  check('3.6 buildTaxLookup("32129011", { name: desc1475, importPurpose: "KINH_DOANH" }): tự trích CAS -> BLOCKING, không trỏ hsListings rỗng',
    rLookupKd.policyLevel === 'BLOCKING'
      && rLookupKd.hasActionablePolicy === true
      && rLookupKd.hasPolicyWarning === true
      && rLookupKd.policyStatus === 'NOT_RECORDED'
      && rLookupKd.policyCheckStatus === 'DA_CO_CHINH_SACH_BAT_BUOC'
      && !String(rLookupKd.policyNoteVi || '').includes('hsListings')
      && rLookupKd.nghiaVuHoaChat?.trackA_khaiBaoNsw?.batBuoc === false
      && rLookupKd.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan === 'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT',
    {
      level: rLookupKd.policyLevel,
      checkStatus: rLookupKd.policyCheckStatus,
      note: rLookupKd.policyNoteVi,
      chem: rLookupKd.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan,
    });
}

// ── 4. Trục A Chương 28/29 (Điều 6 NĐ 26/2026/NĐ-CP) ────────────────────────────────────────────
{
  const ch28Normal = danhGiaChinhSachHoaChat({ hsCode: '28070090', netMassKg: 25 });
  check('4.1 Chương 28 (>= 10 kg): batBuoc=true, KHAI_BAO_HOA_CHAT_NHAP_KHAU_NSW (Điều 6 khoản 1)',
    ch28Normal.trackA_khaiBaoNsw.batBuoc === true
      && ch28Normal.trackA_khaiBaoNsw.maKetLuan === 'KHAI_BAO_HOA_CHAT_NHAP_KHAU_NSW'
      && /Điều 6 khoản 1/.test(ch28Normal.trackA_khaiBaoNsw.canCu),
    ch28Normal.trackA_khaiBaoNsw);

  const ch29Lt10 = danhGiaChinhSachHoaChat({ hsCode: '29051100', netMassKg: 9.5 });
  check('4.2 Chương 29 (< 10 kg): batBuoc=false, MIEN_TRU_DUOI_10KG (Điều 6 khoản 7 điểm c)',
    ch29Lt10.trackA_khaiBaoNsw.batBuoc === false
      && ch29Lt10.trackA_khaiBaoNsw.maKetLuan === 'MIEN_TRU_DUOI_10KG'
      && /khoản 7 điểm c/.test(ch29Lt10.trackA_khaiBaoNsw.canCu),
    ch29Lt10.trackA_khaiBaoNsw);

  const ch29NewTest = danhGiaChinhSachHoaChat({ hsCode: '29051100', isNewChemicalForTesting: true, netMassKg: 0.5 });
  check('4.3 Chương 29 (< 1 kg hóa chất mới thử nghiệm): batBuoc=false, MIEN_TRU_HOA_CHAT_MOI_DUOI_1KG (Điều 6 khoản 7 điểm d)',
    ch29NewTest.trackA_khaiBaoNsw.batBuoc === false
      && ch29NewTest.trackA_khaiBaoNsw.maKetLuan === 'MIEN_TRU_HOA_CHAT_MOI_DUOI_1KG'
      && /khoản 7 điểm d/.test(ch29NewTest.trackA_khaiBaoNsw.canCu),
    ch29NewTest.trackA_khaiBaoNsw);

  const ch29Pl3 = danhGiaChinhSachHoaChat({
    hsCode: '29143100',
    netMassKg: 100,
    ingredients: [{ cas: '103-79-7', weightPercent: 50 }],
    isMixture: false,
  });
  check('4.4 Chương 29 có PL III KSĐB: Trục A miễn khai báo khi đã có GP NK KSĐB (Điều 6 khoản 7 điểm a)',
    ch29Pl3.trackB_danhMucNd24.maKetLuan === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB'
      && ch29Pl3.trackA_khaiBaoNsw.batBuoc === false
      && ch29Pl3.trackA_khaiBaoNsw.maKetLuan === 'MIEN_TRU_DA_CO_GP_NK_KSDB'
      && /khoản 7 điểm a/.test(ch29Pl3.trackA_khaiBaoNsw.canCu),
    { a: ch29Pl3.trackA_khaiBaoNsw, b: ch29Pl3.trackB_danhMucNd24 });
}

// ── 5. Phụ lục III, ưu tiên PL III > PL II, Phụ lục IV, Phụ lục I và Phụ lục XIX TT 01/2026 ─────
{
  const pl3Over1 = danhGiaChinhSachHoaChat({
    hsCode: '38249940',
    ingredients: [{ cas: '103-79-7', weightPercent: 2 }, { cas: '64742-94-5', weightPercent: 98 }],
  });
  check('5.1 PL III nhóm 1 (103-79-7 P2P, 2 phần trăm > 1): BLOCKING, YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB (Điều 14, Cục Hóa chất)',
    pl3Over1.trackB_danhMucNd24.maKetLuan === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB'
      && pl3Over1.trackB_danhMucNd24.muc === 'BLOCKING'
      && pl3Over1.trackB_danhMucNd24.customsBlocking === true
      && /Điều 14/.test(pl3Over1.trackB_danhMucNd24.canCu)
      && /Cục Hóa chất/.test(pl3Over1.trackB_danhMucNd24.thamQuyenCapPhep || ''),
    pl3Over1.trackB_danhMucNd24);

  const pl3Under01 = danhGiaChinhSachHoaChat({
    hsCode: '38249940',
    ingredients: [{ cas: '103-79-7', weightPercent: 0.05 }, { cas: '64742-94-5', weightPercent: 99.95 }],
  });
  check('5.2 PL III nồng độ vết 0,05 phần trăm (< 0,1): INFO, MIEN_TRU_NONG_DO_DUOI_0_1_PHAN_TRAM (Điều 21 khoản 1)',
    pl3Under01.trackB_danhMucNd24.maKetLuan === 'MIEN_TRU_NONG_DO_DUOI_0_1_PHAN_TRAM'
      && pl3Under01.trackB_danhMucNd24.muc === 'INFO'
      && pl3Under01.trackB_danhMucNd24.customsBlocking === false
      && /Điều 21 khoản 1/.test(pl3Under01.trackB_danhMucNd24.canCu),
    pl3Under01.trackB_danhMucNd24);

  const pl3Unknown = danhGiaChinhSachHoaChat({
    hsCode: '38249940',
    cas: '103-79-7;64742-94-5',
  });
  check('5.3 PL III hỗn hợp chưa rõ hàm lượng: NOTICE, CAN_XAC_MINH_HAM_LUONG_PL3',
    pl3Unknown.trackB_danhMucNd24.maKetLuan === 'CAN_XAC_MINH_HAM_LUONG_PL3'
      && pl3Unknown.trackB_danhMucNd24.muc === 'NOTICE',
    pl3Unknown.trackB_danhMucNd24);

  const pl3Nhom2Low = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '64-19-7', weightPercent: 3 }, { cas: '64742-94-5', weightPercent: 97 }],
  });
  const pl3Nhom2High = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '64-19-7', weightPercent: 10 }, { cas: '64742-94-5', weightPercent: 90 }],
  });
  check('5.4 PL III nhóm 2 tiền chất (64-19-7 Acetic acid, ngưỡng > 5): 3 phần trăm -> INFO dưới ngưỡng; 10 phần trăm -> BLOCKING (UBND cấp tỉnh)',
    pl3Nhom2Low.trackB_danhMucNd24.maKetLuan === 'KHONG_THUOC_HON_HOP_HOA_CHAT_KSDB'
      && pl3Nhom2Low.trackB_danhMucNd24.muc === 'INFO'
      && pl3Nhom2High.trackB_danhMucNd24.maKetLuan === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB'
      && pl3Nhom2High.trackB_danhMucNd24.muc === 'BLOCKING'
      && /UBND cấp tỉnh/.test(pl3Nhom2High.trackB_danhMucNd24.thamQuyenCapPhep || ''),
    { low: pl3Nhom2Low.trackB_danhMucNd24.maKetLuan, high: pl3Nhom2High.trackB_danhMucNd24 });

  const pl3BeatsPl2 = danhGiaChinhSachHoaChat({
    hsCode: '32129011',
    importPurpose: 'TU_SU_DUNG',
    ingredients: [
      { cas: '7429-90-5', weightPercent: 60 },
      { cas: '103-79-7', weightPercent: 2 },
    ],
  });
  check('5.5 Ưu tiên PL III > PL II: hỗn hợp chứa cả PL II (60) và PL III (2) áp chế độ PL III BLOCKING',
    pl3BeatsPl2.trackB_danhMucNd24.maKetLuan === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB'
      && pl3BeatsPl2.trackB_danhMucNd24.muc === 'BLOCKING',
    pl3BeatsPl2.trackB_danhMucNd24);

  const pl4AndPl1 = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '106-99-0', weightPercent: 2 }, { cas: '64742-94-5', weightPercent: 98 }],
  });
  check('5.6 PL IV (nguongKg tồn trữ sự cố) và PL I gắn vào phuLucThamChieu + luuYBoSung + dòng CAS_ND24_PL4_SU_CO',
    pl4AndPl1.phuLucThamChieu.some((p) => p.phuLuc === 'IV' && p.nguongKg === '10.000')
      && pl4AndPl1.phuLucThamChieu.some((p) => p.phuLuc === 'I')
      && pl4AndPl1.policyLines.some((l) => l.rule === 'CAS_ND24_PL4_SU_CO'),
    { refs: pl4AndPl1.phuLucThamChieu, rules: pl4AndPl1.policyLines.map((l) => l.rule) });

  const pl19 = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '108-88-3', weightPercent: 3 }, { cas: '64742-94-5', weightPercent: 97 }],
  });
  check('5.7 Phụ lục XIX TT 01/2026 (108-88-3 Toluene): gắn cảnh báo công bố thông tin Điều 29 NĐ 26/2026',
    pl19.phuLucThamChieu.some((p) => p.phuLuc === 'XIX_TT01_2026' && p.cas === '108-88-3')
      && pl19.policyLines.some((l) => l.rule === 'CAS_TT01_PL19_CONG_BO' && l.level === 'NOTICE'),
    { refs: pl19.phuLucThamChieu, rules: pl19.policyLines.map((l) => [l.rule, l.level]) });

  const pl1Only = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '1330-20-7', weightPercent: 50 }],
  });
  const notInNd24 = danhGiaChinhSachHoaChat({
    hsCode: '38140000',
    ingredients: [{ cas: '64742-94-5', weightPercent: 100 }],
  });
  check('5.8 Xylen (chỉ PL I) -> CHI_THUOC_PHU_LUC_THAM_CHIEU_ND24; Solvent naphtha (ngoài NĐ 24) -> KHONG_NAM_TRONG_DANH_MUC_ND24',
    pl1Only.trackB_danhMucNd24.maKetLuan === 'CHI_THUOC_PHU_LUC_THAM_CHIEU_ND24'
      && pl1Only.trackB_danhMucNd24.muc === 'INFO'
      && notInNd24.trackB_danhMucNd24.maKetLuan === 'KHONG_NAM_TRONG_DANH_MUC_ND24'
      && notInNd24.trackB_danhMucNd24.muc === 'INFO',
    { pl1: pl1Only.trackB_danhMucNd24.maKetLuan, none: notInNd24.trackB_danhMucNd24.maKetLuan });
}

// ── 6. Ca không truyền CAS trên 32129011 (Ch.32) và mã chế phẩm Chương 38 cột cs trống ──────────
{
  for (const hs of ['32129011', '38140000', '38101000']) {
    const r = buildTaxLookup(hs);
    const msdsLine = (r.policyLines || []).find((l) => l.rule === 'CAS_CAN_XAC_MINH_MSDS');
    check(`6.x ${hs} không truyền CAS: nghiaVuHoaChat != null (MIEN_TRU_KHAI_BAO_NSW + CAN_XAC_MINH_MSDS_CAS) + NOTICE CAS_CAN_XAC_MINH_MSDS`,
      r.nghiaVuHoaChat !== null
        && r.nghiaVuHoaChat.trackA_khaiBaoNsw?.maKetLuan === 'MIEN_TRU_KHAI_BAO_NSW'
        && r.nghiaVuHoaChat.trackA_khaiBaoNsw?.batBuoc === false
        && r.nghiaVuHoaChat.trackB_danhMucNd24?.maKetLuan === 'CAN_XAC_MINH_MSDS_CAS'
        && (r.nghiaVuHoaChat.canCuHienHanh || []).includes('69/2025/QH15')
        && (r.nghiaVuHoaChat.canCuHienHanh || []).includes('24/2026/NĐ-CP')
        && (r.nghiaVuHoaChat.canCuHienHanh || []).includes('26/2026/NĐ-CP')
        && Boolean(msdsLine)
        && msdsLine.level === 'NOTICE'
        && msdsLine.source === 'cas-nd24-2026'
        && r.policyLevel === 'NOTICE'
        && r.policyCheckStatus === 'CO_LUU_Y_DIEU_KIEN'
        && r.policyStatus === 'NOT_RECORDED',
      {
        hs,
        level: r.policyLevel,
        checkStatus: r.policyCheckStatus,
        a: r.nghiaVuHoaChat?.trackA_khaiBaoNsw?.maKetLuan,
        b: r.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan,
        msdsLine,
      });
  }
}

// ── 7. Đối chứng âm tính: cơ khí Ch.84 (84742011) & Ch.73 (73079910) không truyền CAS ───────────
{
  for (const hs of ['84742011', '73079910']) {
    const r = buildTaxLookup(hs);
    const casLines = (r.policyLines || []).filter((l) => l.source === 'cas-nd24-2026');
    check(`7.x Âm tính ${hs} không truyền CAS: nghiaVuHoaChat === null và 0 dòng cas-nd24-2026`,
      r.nghiaVuHoaChat === null && casLines.length === 0,
      { hs, nghiaVuHoaChat: r.nghiaVuHoaChat, casLines });
  }
}

// ── 8. Kiểm api/tax.js HTTP handler trực tiếp (Cache-Control, CAS query, gon=1, alias VI) ───────
{
  const rKd = mkRes();
  taxHandler({
    method: 'GET',
    url: '/api/tax',
    headers: {},
    query: { hs: '32129011', cas: '7429-90-5:65,64742-94-5:35', importPurpose: 'KINH_DOANH' },
  }, rKd);
  check('8.1 GET /api/tax?hs=32129011&cas=7429-90-5:65,64742-94-5:35&importPurpose=KINH_DOANH -> 200, no-store, BLOCKING, Track A batBuoc=false',
    rKd._s === 200
      && rKd.headers['Cache-Control'] === 'no-store'
      && rKd.headers['Cache-Tag'] === undefined
      && rKd._j?.policyLevel === 'BLOCKING'
      && rKd._j?.hasActionablePolicy === true
      && rKd._j?.hasPolicyWarning === true
      && rKd._j?.nghiaVuHoaChat?.trackA_khaiBaoNsw?.batBuoc === false
      && rKd._j?.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan === 'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT',
    { status: rKd._s, headers: rKd.headers, level: rKd._j?.policyLevel, chem: rKd._j?.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan });

  const rGon = mkRes();
  taxHandler({
    method: 'GET',
    url: '/api/tax',
    headers: {},
    query: { hs: '32129011', gon: '1', cas: '7429-90-5:65' },
  }, rGon);
  check('8.2 GET /api/tax?hs=32129011&gon=1&cas=7429-90-5:65 -> 200, no-store, gon=true, giữ nghiaVuHoaChat gọn + legalDocs khử trùng',
    rGon._s === 200
      && rGon.headers['Cache-Control'] === 'no-store'
      && rGon._j?.gon === true
      && Boolean(rGon._j?.nghiaVuHoaChat)
      && rGon._j.nghiaVuHoaChat.trackA_khaiBaoNsw?.batBuoc === false
      && rGon._j.nghiaVuHoaChat.trackB_danhMucNd24?.maKetLuan === 'CAN_XAC_DINH_MUC_DICH_NHAP_KHAU_HOA_CHAT_CO_DIEU_KIEN'
      && Array.isArray(rGon._j.nghiaVuHoaChat.trackB_danhMucNd24?.nhanhXuLy)
      && rGon._j.nghiaVuHoaChat.trackB_danhMucNd24.nhanhXuLy.length === 2
      && rGon._j.nghiaVuHoaChat.casDaTra?.length === 1
      && (rGon._j.legalDocs || []).some((d) => d.code === '24/2026/NĐ-CP')
      && (rGon._j.legalDocs || []).some((d) => d.code === '26/2026/NĐ-CP'),
    { status: rGon._s, gon: rGon._j?.gon, chem: rGon._j?.nghiaVuHoaChat, docs: (rGon._j?.legalDocs || []).map((d) => d.code) });

  const rAliasVi = mkRes();
  taxHandler({
    method: 'GET',
    url: '/api/tax',
    headers: {},
    query: { hs: '32129011', cas: '7429-90-5:65', mucDichNhap: 'TU_SU_DUNG' },
  }, rAliasVi);
  check('8.3 Alias tiếng Việt mucDichNhap=TU_SU_DUNG hoạt động đúng qua HTTP handler + no-store',
    rAliasVi._s === 200
      && rAliasVi.headers['Cache-Control'] === 'no-store'
      && rAliasVi._j?.policyLevel === 'NOTICE'
      && rAliasVi._j?.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan === 'CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN',
    { status: rAliasVi._s, headers: rAliasVi.headers, level: rAliasVi._j?.policyLevel, b: rAliasVi._j?.nghiaVuHoaChat?.trackB_danhMucNd24?.maKetLuan });

  const rMassAlias = mkRes();
  taxHandler({
    method: 'GET',
    url: '/api/tax',
    headers: {},
    query: { hs: '28070090', khoiLuongKg: '5' },
  }, rMassAlias);
  check('8.4 Alias tiếng Việt khoiLuongKg=5 trên Ch.28 -> MIEN_TRU_DUOI_10KG + no-store',
    rMassAlias._s === 200
      && rMassAlias.headers['Cache-Control'] === 'no-store'
      && rMassAlias._j?.nghiaVuHoaChat?.trackA_khaiBaoNsw?.maKetLuan === 'MIEN_TRU_DUOI_10KG',
    { status: rMassAlias._s, headers: rMassAlias.headers, a: rMassAlias._j?.nghiaVuHoaChat?.trackA_khaiBaoNsw });

  const rPub = mkRes();
  taxHandler({
    method: 'GET',
    url: '/api/tax',
    headers: {},
    query: { hs: '32129011' },
  }, rPub);
  check('8.5 Ca ngược đệm CDN: GET /api/tax?hs=32129011 không tham số động vẫn giữ public Cache-Control và Cache-Tag hs-tax-3212',
    rPub._s === 200
      && /public/.test(rPub.headers['Cache-Control'] || '')
      && /hs-tax-3212/.test(rPub.headers['Cache-Tag'] || ''),
    { status: rPub._s, headers: rPub.headers });

  const rMapDirect = mapTaxRecord({ hs: '32129011', vn: 'Bột nhão nhôm', cs: '' }, { cas: '7429-90-5:65', importPurpose: 'KINH_DOANH' });
  check('8.6 mapTaxRecord trực tiếp với cas + importPurpose trả BLOCKING nhất quán với mapTaxLookup',
    rMapDirect.policyLevel === 'BLOCKING'
      && rMapDirect.hasActionablePolicy === true
      && mapTaxLookup('32129011', { cas: '7429-90-5:65', importPurpose: 'KINH_DOANH' }).policyLevel === 'BLOCKING',
    { direct: rMapDirect.policyLevel });
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
