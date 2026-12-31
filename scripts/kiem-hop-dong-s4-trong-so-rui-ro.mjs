#!/usr/bin/env node
// Cổng máy giữ khế ước Đơn vị S4 (docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md).
// Không mạng, không DB, không LLM. Chặng 1 chạy ngay trên khế ước + tài sản thật;
// Chặng 2 tự bật khi có mô-đun đích lib/tri-thuc/trong-so-rui-ro.js.
import { createRequire } from 'node:module';
import path from 'node:path';
import './ghim-xang-dau-2026.mjs';
import { GOC, co, doc, docJson, boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s4-trong-so-rui-ro');

const TEP_KHONG_CHUA_PHAN_TRAM = [
  'docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md',
  'docs/hop-dong/mau/s4-trong-so-rui-ro.json',
  'docs/giao-viec/mui-s4-trong-so-rui-ro.md',
  'scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs',
];

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_VIET_HOA = new RegExp(`\\bH${'S_'}[A-Z0-9_]+\\b`, 'g');

const bangCo = docJson('data/luat/bang-co.json');
const coDaKhai = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

// ── Chặng 1A: Luật sắt nội dung trên cả 4 tệp ─────────────────────────────────────────────────────────────────────
for (const tep of TEP_KHONG_CHUA_PHAN_TRAM) {
  const tonTai = co(tep);
  kiem(`tồn tại tệp hợp đồng ${tep}`, tonTai);
  if (!tonTai) continue;
  const noiDung = doc(tep);
  kiem(`không chứa ký tự phần trăm trong ${tep}`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(RE_CO_VIET_HOA)].map((m) => m[0]))].filter(
    (ten) => !coDaKhai.has(ten),
  );
  kiem(
    `không dùng tên cờ viết hoa chưa khai trong ${tep}`,
    coLa.length === 0,
    coLa.join(', '),
  );
}

// ── Chặng 1B: Kiểm cấu trúc tài liệu khế ước & phiếu giao việc ─────────────────────────────────────────────────────
const docHopDong = doc('docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md');
const mucBatBuocHopDong = [
  'lib/tri-thuc/trong-so-rui-ro.js',
  'tinhTrongSoRuiRo',
  'hs_trong_so_rui_ro_thue',
  'ftaChoXuatXu',
  'acftaForOrigin',
  'buildTaxLookup',
  'tinHieuDanhMuc',
  'tienLeNguoc',
  'registryReview',
  'QD_2079_BAC_C',
  'CHUA_KIEM',
  'KHONG_CO',
  'L3',
  'L6',
  '7a',
  'Q3',
];
for (const khoa of mucBatBuocHopDong) {
  kiem(`khế ước S4 có đủ mục/hàm "${khoa}"`, docHopDong.includes(khoa));
}

const docGiaoViec = doc('docs/giao-viec/mui-s4-trong-so-rui-ro.md');
const mucBatBuocGiaoViec = [
  'ADR-0036',
  'OZV-810',
  '(a) Mốc',
  '(b) ADR',
  '(c) Kho đã có',
  '(d) Cổng của mốc',
  '(e) Một ca thật đi trọn',
  '(f) Việc dừng lại',
  '1. MỤC TIÊU',
  '2. Ô ĐẤT ĐƯỢC CHẠM',
  '3. ĐÃ BIẾT',
  '4. ĐẦU NỐI RÚT-CẮM',
  '5. HỢP ĐỒNG "XONG KHI NÀO"',
  '6. TRẦN & BÀN GIAO',
  'lib/tri-thuc/trong-so-rui-ro.js',
  'scripts/danh-sach-test.txt',
];
for (const khoa of mucBatBuocGiaoViec) {
  kiem(`phiếu giao việc S4 có đủ "${khoa}"`, docGiaoViec.includes(khoa));
}

// ── Chặng 1C: Kiểm chứng ca mẫu thật với data/tax.json & các mô-đun thật ──────────────────────────────────────────
const mauJson = docJson('docs/hop-dong/mau/s4-trong-so-rui-ro.json');
const dsMau = Array.isArray(mauJson.mau) ? mauJson.mau : [];
kiem('bộ mẫu S4 có từ 6 ca trở lên', dsMau.length >= 6, `hiện có ${dsMau.length}`);
kiem(
  'mã id các ca mẫu S4 không trùng nhau',
  new Set(dsMau.map((m) => m.id)).size === dsMau.length,
);

const taxData = docJson('data/tax.json');
const { ftaChoXuatXu } = require(path.join(GOC, 'lib/fta.js'));
const { acftaForOrigin } = require(path.join(GOC, 'lib/acfta.js'));
const { tinHieuDanhMuc, trangThaiDanhMuc, NHAN: NHAN_QD2079 } = require(path.join(GOC, 'lib/rui-ro-phan-loai.js'));
const { tienLeNguoc } = require(path.join(GOC, 'lib/kiem-truoc-chot.js'));
const { mfnTemporaryOf } = require(path.join(GOC, 'lib/thue-tam-thoi.js'));
const { vatReductionOf } = require(path.join(GOC, 'lib/vat-reduction.js'));

for (const m of dsMau) {
  const maCanKiem = [m.dauVao?.maChinh, ...(m.dauVao?.danhSachUngVien || [])].filter(Boolean);
  const thieuTrongTax = [...new Set(maCanKiem)].filter((hs) => !taxData[hs]);
  kiem(
    `ca ${m.id}: mọi mã HS 8 số tồn tại trong data/tax.json`,
    maCanKiem.length > 0 && thieuTrongTax.length === 0,
    thieuTrongTax.join(', '),
  );
}

// Kiểm chứng s4-01: 39076100 với CN -> ACFTA eligible === false, RCEP C eligible === true (rate 0)
const fta3907 = ftaChoXuatXu('39076100', 'CN');
const acfta3907 = fta3907?.ftaList?.find((x) => x.fta === 'acfta');
const rcep3907 = fta3907?.ftaList?.find((x) => x.fta === 'rcepC');
const acftaHelper3907 = acftaForOrigin(taxData['39076100']?.acfta, 'CN', taxData['39076100']?.mfn);
kiem('39076100/CN: ftaChoXuatXu cho acfta.eligible === false', acfta3907?.eligible === false);
kiem('39076100/CN: acftaForOrigin cho eligible === false', acftaHelper3907?.eligible === false);
kiem('39076100/CN: ftaChoXuatXu cho rcepC.eligible === true và rate === 0', rcep3907?.eligible === true && rcep3907?.rate === 0);

// Kiểm chứng s4-07: 54023310 với CN -> ACFTA eligible === false, RCEP C eligible === true, cs có CBPG 2652/QĐ-BCT
const fta5402 = ftaChoXuatXu('54023310', 'CN');
const acfta5402 = fta5402?.ftaList?.find((x) => x.fta === 'acfta');
const rcep5402 = fta5402?.ftaList?.find((x) => x.fta === 'rcepC');
kiem('54023310/CN: ftaChoXuatXu cho acfta.eligible === false và rcepC.eligible === true',
  acfta5402?.eligible === false && rcep5402?.eligible === true && rcep5402?.rate === 0);
kiem('54023310: cột cs có quyết định CBPG 2652/QĐ-BCT',
  String(taxData['54023310']?.cs || '').includes('2652/QĐ-BCT'));

// Kiểm chứng s4-02: 85369012 (MFN 0) vs 85369094 (MFN 25) + tienLeNguoc trả ra 85369012
const fta853612 = ftaChoXuatXu('85369012', 'CN');
const fta853694 = ftaChoXuatXu('85369094', 'CN');
kiem(
  '85369012 vs 85369094: chênh lệch MFN thật bằng 25 điểm thuế (>= 5)',
  fta853612?.mfn === 0 && fta853694?.mfn === 25 && (fta853694.mfn - fta853612.mfn) === 25,
);
const mau02 = dsMau.find((m) => m.id === 's4-02');
const kqTienLe02 = tienLeNguoc(
  mau02.dauVao.maChinh,
  mau02.dauVao.danhSachUngVien,
  mau02.dauVao.thongTinHang,
);
kiem(
  's4-02: tienLeNguoc phát hiện mã đối trọng 85369012',
  Array.isArray(kqTienLe02) && kqTienLe02.some((x) => x.hs === '85369012' && x.tb?.length > 0),
);

// Kiểm chứng s4-03 & s4-04: dữ liệu chính sách trong data/tax.json
kiem(
  '84433940: cột cs chứa 22/2018/TT-BTTTT',
  String(taxData['84433940']?.cs || '').includes('22/2018/TT-BTTTT'),
);
const fta1001 = ftaChoXuatXu('10019911', 'CN');
kiem(
  '10019911/CN: MFN bằng 0, ACFTA bị loại trừ -CN và cs có 01/2024/TT-BNNPTNT',
  fta1001?.mfn === 0
    && fta1001?.ftaList?.find((x) => x.fta === 'acfta')?.eligible === false
    && String(taxData['10019911']?.cs || '').includes('01/2024/TT-BNNPTNT'),
);

// Kiểm chứng s4-05: tinHieuDanhMuc & trangThaiDanhMuc chạy không lỗi + kiểm luật L6 & 7a trong mẫu
let qdTrangThai = null;
let qdTinHieu = null;
let qdKhongLoi = true;
try {
  qdTrangThai = await trangThaiDanhMuc();
  qdTinHieu = await tinHieuDanhMuc('85369094');
} catch {
  qdKhongLoi = false;
}
kiem('tinHieuDanhMuc và trangThaiDanhMuc chạy không văng lỗi', qdKhongLoi && Array.isArray(qdTinHieu) && Boolean(qdTrangThai?.trangThai));
const mau05 = dsMau.find((m) => m.id === 's4-05');
kiem(
  's4-05: giữ đúng phân tách CHUA_KIEM vs KHONG_CO (L6) và cấm QD_2079_BAC_C vào canCuPhapLy (7a)',
  mau05?.kyVong?.kichBanA?.lop4TrangThai === 'CHUA_KIEM'
    && mau05?.kyVong?.kichBanA?.camGiaTri === 'KHONG_CO'
    && mau05?.kyVong?.kichBanB?.qd2079TrongTinHieuRuiRo === true
    && mau05?.kyVong?.kichBanB?.qd2079TrongCanCuPhapLy === false
    && mau05?.kyVong?.kichBanB?.qd2079TrongGirRules === false
    && NHAN_QD2079 === 'QD_2079_BAC_C',
);

// Kiểm chứng s4-06: chuyển tiếp hiệu lực 2026-12-31 -> 2027-01-01 trên 27073000
const ngayTruoc = new Date('2026-12-31T10:00:00+07:00');
const ngaySau = new Date('2027-01-01T10:00:00+07:00');
const mfnTruoc = mfnTemporaryOf('27073000', { baseRate: taxData['27073000']?.mfn, now: ngayTruoc });
const mfnSau = mfnTemporaryOf('27073000', { baseRate: taxData['27073000']?.mfn, now: ngaySau });
const vatTruoc = vatReductionOf(taxData['27073000'], ngayTruoc);
const vatSau = vatReductionOf(taxData['27073000'], ngaySau);
kiem(
  's4-06 (27073000): 2026-12-31 còn hưởng MFN tạm 0 và VAT 8; sang 2027-01-01 hết hạn về MFN 3 và VAT 10',
  mfnTruoc?.mfnTemporary?.rate === '0'
    && mfnSau?.mfnTemporaryNote?.status === 'HET_HAN'
    && vatTruoc?.rate === '8'
    && vatSau?.rate === '10',
);

// ── Chặng 2: Tự bật kiểm chứng toàn bộ ca mẫu khi có lib/tri-thuc/trong-so-rui-ro.js ───────────────────────────────
const TEP_MO_DUN = 'lib/tri-thuc/trong-so-rui-ro.js';
if (co(TEP_MO_DUN)) {
  const { tinhTrongSoRuiRo } = require(path.join(GOC, TEP_MO_DUN));
  kiem('mô-đun S4 xuất hàm tinhTrongSoRuiRo', typeof tinhTrongSoRuiRo === 'function');

  for (const m of dsMau) {
    if (m.id === 's4-05') {
      const kqA = await tinhTrongSoRuiRo({
        ...m.dauVao,
        tuyChon: {
          trangThaiDanhMucFn: async () => ({ trangThai: 'CHUA_CO_DU_LIEU', soCapTepTinh: 0, postgres: false }),
          tinHieuDanhMucFn: async () => [],
        },
      });
      kiem('Chặng 2 s4-05A: khi chưa nạp nguồn thì lop4Qd2079.trangThai === CHUA_KIEM', kqA?.lop4Qd2079?.trangThai === 'CHUA_KIEM');
      const dsTinHieuB = m.dauVao.haiKichBanKiem.kichBanB_coTinHieuQd2079.tinHieuDanhMuc;
      const kqB = await tinhTrongSoRuiRo({
        ...m.dauVao,
        tuyChon: {
          trangThaiDanhMucFn: async () => ({ trangThai: 'CO_DU_LIEU', soCapTepTinh: 1, postgres: false }),
          tinHieuDanhMucFn: async () => dsTinHieuB,
        },
      });
      const jsonCanCu = JSON.stringify(kqB?.canCuPhapLy || {});
      kiem(
        'Chặng 2 s4-05B: QD_2079_BAC_C nằm trong lop4Qd2079.tinHieuRuiRo và KHÔNG lọt vào canCuPhapLy',
        kqB?.lop4Qd2079?.trangThai === 'CO_TIN_HIEU'
          && kqB?.lop4Qd2079?.tinHieuRuiRo?.some((t) => t.nhan === NHAN_QD2079)
          && !jsonCanCu.includes(NHAN_QD2079),
      );
      continue;
    }

    if (m.id === 's4-06') {
      const kqTruoc = await tinhTrongSoRuiRo({ ...m.dauVao, ngayKhai: '2026-12-31' });
      const kqSau = await tinhTrongSoRuiRo({ ...m.dauVao, ngayKhai: '2027-01-01' });
      kiem(
        'Chặng 2 s4-06: nhận diện chuyển tiếp hiệu lực 2026-12-31 sang 2027-01-01',
        kqTruoc?.maChinhGiuNguyen === '27073000'
          && kqSau?.maChinhGiuNguyen === '27073000'
          && (kqTruoc?.coRuiRo || []).includes('CHUYEN_TIEP_HIEU_LUC_THUE')
          && (kqSau?.coRuiRo || []).includes('CHUYEN_TIEP_HIEU_LUC_THUE'),
      );
      continue;
    }

    const kq = await tinhTrongSoRuiRo(m.dauVao);
    kiem(`Chặng 2 ${m.id}: giữ nguyên maChinh (${m.dauVao.maChinh})`, kq?.maChinhGiuNguyen === m.dauVao.maChinh);
    if (m.kyVong?.mucRuiRo) {
      kiem(`Chặng 2 ${m.id}: đúng mucRuiRo === ${m.kyVong.mucRuiRo}`, kq?.mucRuiRo === m.kyVong.mucRuiRo);
    }
    for (const coBatBuoc of m.kyVong?.coRuiRoBatBuoc || []) {
      kiem(`Chặng 2 ${m.id}: có cờ ${coBatBuoc}`, (kq?.coRuiRo || []).includes(coBatBuoc));
    }
    for (const coCam of m.kyVong?.coRuiRoCam || []) {
      kiem(`Chặng 2 ${m.id}: không có cờ ${coCam}`, !(kq?.coRuiRo || []).includes(coCam));
    }
  }
} else {
  console.log('NOTE Chặng 2 bỏ qua (chưa có lib/tri-thuc/trong-so-rui-ro.js — đúng trạng thái PR khế ước)');
}

xong();
