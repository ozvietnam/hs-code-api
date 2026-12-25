import './test-isolate-data.mjs';
/**
 * scripts/test-hoi-quy-phan-hoi.mjs — Bộ kiểm thử tự động cho bộ hồi quy phản hồi người dùng (#3085).
 *
 * Chỉ kiểm lược đồ, độ phủ thẻ nguồn, sạch riêng tư, 0 byte 0x25, không lỗi thực thi và tính tất định
 * trùng từng byte giữa hai lần chạy liên tiếp. KHÔNG làm đỏ CI vì các ca `CHUA_DAT` vốn chưa sửa
 * theo mục "Không làm trong thẻ này" của #3085.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEST_DATA_DIR } from './test-isolate-data.mjs';
import {
  TEP_MAC_DINH,
  LOAI_LOI_HOP_LE,
  CONG_CU_HOP_LE,
  THE_NGUON_BAT_BUOC,
  docBoCa,
  chayBoHoiQuy,
} from './do-hoi-quy-phan-hoi.mjs';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;
function check(ten, ok, chiTiet) {
  if (ok) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    const msg = chiTiet === undefined ? '' : ` — ${typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet).slice(0, 320)}`;
    console.log(`FAIL ${ten}${msg}`);
  }
}

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// ── 1. Nạp và kiểm lược đồ data/bo-chuan/phan-hoi-nguoi-dung.jsonl ────────────────────────────────────
const caList = docBoCa(TEP_MAC_DINH);
check(`bộ hồi quy nạp được và có ít nhất 50 ca (thực tế ${caList.length})`, Array.isArray(caList) && caList.length >= 50, caList.length);

const tapLoai = new Set(LOAI_LOI_HOP_LE);
const tapCongCu = new Set(CONG_CU_HOP_LE);
const tapTrangThai = new Set(['OPEN', 'CLOSED']);

const loiLuocDo = [];
const idSeen = new Set();
const idTrung = [];
for (const c of caList) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    loiLuocDo.push('mục không phải object');
    continue;
  }
  if (typeof c.id !== 'string' || !/^fb-\d+-[a-z0-9-]+$/.test(c.id)) loiLuocDo.push(`id sai khuôn: ${c.id}`);
  if (idSeen.has(c.id)) idTrung.push(c.id);
  idSeen.add(c.id);
  if (!Number.isInteger(c.theNguon) || c.theNguon <= 0) loiLuocDo.push(`${c.id}: theNguon sai`);
  if (typeof c.muc !== 'string' || !c.muc.trim()) loiLuocDo.push(`${c.id}: thiếu muc`);
  if (!tapTrangThai.has(c.trangThaiThe)) loiLuocDo.push(`${c.id}: trangThaiThe=${c.trangThaiThe}`);
  if (!tapLoai.has(c.loaiLoi)) loiLuocDo.push(`${c.id}: loaiLoi=${c.loaiLoi}`);
  if (!tapCongCu.has(c.congCu)) loiLuocDo.push(`${c.id}: congCu=${c.congCu}`);
  if (typeof c.canLlm !== 'boolean') loiLuocDo.push(`${c.id}: canLlm không phải boolean`);
  if ((c.congCu === 'classify_llm') !== (c.canLlm === true)) {
    loiLuocDo.push(`${c.id}: lệch giữa congCu=${c.congCu} và canLlm=${c.canLlm}`);
  }
  if (typeof c.tomTat !== 'string' || c.tomTat.trim().length < 10) loiLuocDo.push(`${c.id}: tomTat quá ngắn`);
  if (!c.dauVao || typeof c.dauVao !== 'object' || Array.isArray(c.dauVao)) loiLuocDo.push(`${c.id}: thiếu dauVao`);
  if (!c.dieuKienDat || typeof c.dieuKienDat !== 'object' || Array.isArray(c.dieuKienDat) || Object.keys(c.dieuKienDat).length === 0) {
    loiLuocDo.push(`${c.id}: thiếu dieuKienDat`);
  }
}
check('mọi ca đúng lược đồ bắt buộc và nhất quán canLlm/congCu', loiLuocDo.length === 0, loiLuocDo.slice(0, 5));
check('mọi id ca là duy nhất', idTrung.length === 0, idTrung);

// ── 2. Độ phủ đủ 11 thẻ nguồn, 7 loại lỗi, 11 công cụ ───────────────────────────────────────────────
const theCo = new Set(caList.map((c) => c.theNguon));
const theThieu = THE_NGUON_BAT_BUOC.filter((n) => !theCo.has(n));
check('phủ đủ 8 thẻ phản hồi CUS và 3 thẻ ngày 14/12 (11 thẻ)', theThieu.length === 0, theThieu);

const loaiCo = new Set(caList.map((c) => c.loaiLoi));
const loaiThieu = LOAI_LOI_HOP_LE.filter((k) => !loaiCo.has(k));
check('phủ đủ 7 mã loaiLoi chuẩn', loaiThieu.length === 0, loaiThieu);

const congCuCo = new Set(caList.map((c) => c.congCu));
const congCuThieu = CONG_CU_HOP_LE.filter((k) => !congCuCo.has(k));
check('phủ đủ 10 công cụ tất định và classify_llm', congCuThieu.length === 0, congCuThieu);

// ── 3. Sạch riêng tư & 0 byte 0x25 trên toàn bộ tệp của thẻ ─────────────────────────────────────────
const rawJsonl = fs.readFileSync(TEP_MAC_DINH, 'utf8');
const RE_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const RE_MST = /\b\d{10}(?:\d{3})?\b/;
const RE_RIENG_TU = /\b(?:oz-export|oz-gold|co\.,?\s*ltd|tnhh|cổ phần|jsc|gmbh)\b/i;

check('sạch dữ liệu riêng tư: không chứa oz-export, oz-gold hay tên công ty', !RE_RIENG_TU.test(rawJsonl), rawJsonl.match(RE_RIENG_TU)?.[0]);
check('sạch mã lượt nội bộ: không chứa UUID maLuot', !RE_UUID.test(rawJsonl), rawJsonl.match(RE_UUID)?.[0]);
check('sạch MST: không chứa chuỗi 10 hoặc 13 chữ số liên tiếp', !RE_MST.test(rawJsonl), rawJsonl.match(RE_MST)?.[0]);

const tepKiemByte = [
  'data/bo-chuan/phan-hoi-nguoi-dung.jsonl',
  'scripts/do-hoi-quy-phan-hoi.mjs',
  'scripts/test-hoi-quy-phan-hoi.mjs',
  'docs/van-hanh/luat-dong-the-phan-hoi.md',
];
const tepCoByte25 = tepKiemByte.filter((rel) => fs.readFileSync(path.join(GOC, rel)).includes(0x25));
check('0 byte ASCII 0x25 trong toàn bộ 4 tệp dữ liệu, kịch bản và tài liệu', tepCoByte25.length === 0, tepCoByte25);

// ── 4. Chạy bộ hồi quy 2 lần liên tiếp — trùng nhau từng byte & 0 lỗi thực thi ──────────────────────
const r1 = await chayBoHoiQuy();
const r2 = await chayBoHoiQuy();

check('0 lỗi thực thi trên toàn bộ ca tất định (lần 1 và lần 2)', r1.loiThucThi === 0 && r2.loiThucThi === 0, {
  loi1: r1.chiTiet.filter((x) => x.ketQua === 'LOI_THUC_THI'),
  loi2: r2.chiTiet.filter((x) => x.ketQua === 'LOI_THUC_THI'),
});
check(
  `tổng đếm khớp tuyệt đối: dat(${r1.dat}) + chuaDat(${r1.chuaDat}) + canLlm(${r1.canLlm}) === tong(${r1.tong})`,
  r1.dat + r1.chuaDat + r1.canLlm === r1.tong && r1.chayTatDinh === r1.dat + r1.chuaDat && r1.tong === caList.length,
  { dat: r1.dat, chuaDat: r1.chuaDat, canLlm: r1.canLlm, tong: r1.tong },
);

// Bộ này chỉ đếm, không đỏ khi có ca chưa đạt: riêng các ca hội thoại thật đã sửa xong thì khoá lại.
const ca3080 = r1.chiTiet.filter((x) => x.theNguon === 3080 && !x.canLlm);
check('mọi ca tất định của thẻ #3080 đều đạt (gồm hội thoại giày thể thao fb-3080-01 ra 64041190)', ca3080.length >= 4 && ca3080.every((x) => x.ketQua === 'DAT'), ca3080.filter((x) => x.ketQua !== 'DAT'));

const sumLoai = r1.theoLoaiLoi.reduce((s, x) => s + x.tong, 0);
const sumThe = r1.theoTheNguon.reduce((s, x) => s + x.tong, 0);
check('tổng theo bảng loaiLoi và theo bảng theNguon đều khớp tong', sumLoai === r1.tong && sumThe === r1.tong, {
  sumLoai,
  sumThe,
  tong: r1.tong,
});

const hJson1 = sha256(JSON.stringify(r1));
const hJson2 = sha256(JSON.stringify(r2));
const hMd1 = sha256(r1.markdown);
const hMd2 = sha256(r2.markdown);
check('hai lần chạy liên tiếp cho đầu ra JSON trùng nhau từng byte (SHA-256)', hJson1 === hJson2, { hJson1, hJson2 });
check('hai lần chạy liên tiếp cho đầu ra Markdown trùng nhau từng byte (SHA-256)', hMd1 === hMd2, { hMd1, hMd2 });
check('báo cáo Markdown không chứa byte 0x25 và đủ 2 bảng tổng hợp', (
  !Buffer.from(r1.markdown, 'utf8').includes(0x25)
  && r1.markdown.includes('## Bảng 1 — Theo loại lỗi')
  && r1.markdown.includes('## Bảng 2 — Theo thẻ nguồn')
  && r1.markdown.includes('## Danh sách ca chưa đạt')
));

// ── 5. Kiểm tra 0 ghi đĩa vào HS_DATA_DIR ───────────────────────────────────────────────────────────
const tepGhi = fs.readdirSync(TEST_DATA_DIR);
check('chạy bộ đo không ghi tệp access-log.jsonl hay legal-status-miss.jsonl xuống đĩa', tepGhi.length === 0, tepGhi);

// ── 6. Tự kiểm bộ chấm bằng ca tổng hợp (dương tính, âm tính, canLlm, lỗi công cụ) ─────────────────
const kqTongHop = await chayBoHoiQuy({
  caList: [
    {
      id: 'fb-9999-01',
      theNguon: 9999,
      muc: 'tu-kiem-dat',
      trangThaiThe: 'OPEN',
      loaiLoi: 'CHINH_SACH_SAI_MUC',
      congCu: 'tax',
      canLlm: false,
      tomTat: 'Ca tổng hợp dương tính phải đạt',
      dauVao: { hs: '84123100', origin: 'CN' },
      dieuKienDat: { noTextSubstrings: ['26/2025/NĐ-CP'], mfnCanCuConsistent: true },
    },
    {
      id: 'fb-9999-02',
      theNguon: 9999,
      muc: 'tu-kiem-chua-dat',
      trangThaiThe: 'CLOSED',
      loaiLoi: 'CHINH_SACH_SAI_MUC',
      congCu: 'tax',
      canLlm: false,
      tomTat: 'Ca tổng hợp âm tính phải báo chưa đạt khi điều kiện không thỏa',
      dauVao: { hs: '39209931', origin: 'CN' },
      dieuKienDat: { noTextSubstrings: ['39209931'] },
    },
    {
      id: 'fb-9999-03',
      theNguon: 9999,
      muc: 'tu-kiem-llm',
      trangThaiThe: 'OPEN',
      loaiLoi: 'PHAN_LOAI_SAI_HOAC_TREO',
      congCu: 'classify_llm',
      canLlm: true,
      tomTat: 'Ca tổng hợp LLM không chạy trong CI',
      dauVao: { tenHang: 'hàng mẫu' },
      dieuKienDat: { expectedHeading4: '8412' },
    },
    {
      id: 'fb-9999-04',
      theNguon: 9999,
      muc: 'tu-kiem-loi-cong-cu',
      trangThaiThe: 'OPEN',
      loaiLoi: 'TIM_MA_LAC_DE',
      congCu: 'cong_cu_khong_ton_tai',
      canLlm: false,
      tomTat: 'Ca tổng hợp công cụ lạ phải tăng loiThucThi',
      dauVao: {},
      dieuKienDat: { topK: 3 },
    },
    {
      id: 'fb-9999-05',
      theNguon: 9999,
      muc: 'tu-kiem-tien-le-ngoai-chuong',
      trangThaiThe: 'OPEN',
      loaiLoi: 'THIEU_CAP_NHAM_HOAC_TIEN_LE',
      congCu: 'precedents',
      canLlm: false,
      tomTat: 'Ca tổng hợp phải bắt được tiền lệ nằm ngoài đầu mã kỳ vọng',
      dauVao: { hs: '84123100' },
      dieuKienDat: { mustNotFoundOutsidePrefix: '93' },
    },
    {
      id: 'fb-9999-06',
      theNguon: 9999,
      muc: 'tu-kiem-tien-le-dung-chuong',
      trangThaiThe: 'OPEN',
      loaiLoi: 'THIEU_CAP_NHAM_HOAC_TIEN_LE',
      congCu: 'precedents',
      canLlm: false,
      tomTat: 'Ca tổng hợp phải cho DAT khi found true nhưng mọi tiền lệ đúng chương',
      dauVao: { hs: '84123100' },
      dieuKienDat: { mustNotFoundOutsidePrefix: '84' },
    },
  ],
});
check('bộ chấm phân biệt đúng DAT, CHUA_DAT, CAN_LLM_KHONG_CHAY_CI, LOI_THUC_THI và mustNotFoundOutsidePrefix', (
  kqTongHop.dat === 2
  && kqTongHop.chuaDat === 2
  && kqTongHop.canLlm === 1
  && kqTongHop.loiThucThi === 1
  && kqTongHop.chiTiet[0].ketQua === 'DAT'
  && kqTongHop.chiTiet[1].ketQua === 'CHUA_DAT'
  && kqTongHop.chiTiet[2].ketQua === 'CAN_LLM_KHONG_CHAY_CI'
  && kqTongHop.chiTiet[3].ketQua === 'LOI_THUC_THI'
  && kqTongHop.chiTiet[4].ketQua === 'CHUA_DAT'
  && kqTongHop.chiTiet[5].ketQua === 'DAT'
), kqTongHop.chiTiet);

// ── 7. Khóa hồi quy #2956: toàn bộ ca tất định của #2956 (kể cả fb-2956-06 và 2 ca anh em + 1 ca ngược) đều DAT ──
const ca2956TatDinh = r1.chiTiet.filter((x) => x.theNguon === 2956 && x.ketQua !== 'CAN_LLM_KHONG_CHAY_CI');
const ca2956ChuaDat = ca2956TatDinh.filter((x) => x.ketQua !== 'DAT');
const id2956 = new Set(ca2956TatDinh.map((x) => x.id));
check(
  `thẻ #2956 đạt 100 phần trăm ca tất định (${ca2956TatDinh.length - ca2956ChuaDat.length}/${ca2956TatDinh.length}, gồm fb-2956-06 và 2 ca anh em + 1 ca ngược)`,
  ca2956TatDinh.length >= 9
  && ca2956ChuaDat.length === 0
  && ['fb-2956-06', 'fb-2956-08', 'fb-2956-09', 'fb-2956-10'].every((id) => id2956.has(id)),
  ca2956ChuaDat,
);

// ── 8. Kiểm tài liệu luật đóng thẻ docs/van-hanh/luat-dong-the-phan-hoi.md ──────────────────────────
const docLuat = fs.readFileSync(path.join(GOC, 'docs', 'van-hanh', 'luat-dong-the-phan-hoi.md'), 'utf8');
check('tài liệu luật đóng thẻ có đủ 4 trụ cột bắt buộc (#3085)', (
  docLuat.includes('data/bo-chuan/phan-hoi-nguoi-dung.jsonl')
  && docLuat.includes('2 ca anh em')
  && docLuat.includes('.github/ISSUE_TEMPLATE/')
  && docLuat.includes('/api/feedback')
  && docLuat.includes('gui_phan_hoi')
));

console.log(`test-hoi-quy-phan-hoi: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
