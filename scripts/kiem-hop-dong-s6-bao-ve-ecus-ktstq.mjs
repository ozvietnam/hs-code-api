// Cổng máy khế ước S6 (docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md):
//  - Chặng 1 (luôn chạy): kiểm 0 ký tự phần trăm, 0 cờ HS viết hoa lạ, kiểm >= 6 ca mẫu tồn tại trong
//    data/tax.json và data/luat-goc/, kiểm vết qua lib/tri-thuc/kiem-vet.js, gọi trực tiếp buildEcus
//    (lib/describe-ecus.js), buildEvidencePack (lib/evidence-pack.js), vatReductionOf, mfnTemporaryOf.
//  - Chặng 2 (tự bật khi có lib/tri-thuc/goi-bao-ve-to-khai.js): nạp dungGoiBaoVeToKhai và kiểm toàn bộ ca mẫu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import './ghim-xang-dau-2026.mjs';
import { boKiem, co, doc, docJson, GOC } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s6-bao-ve-ecus-ktstq');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TEP_S6 = [
  'docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md',
  'docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json',
  'docs/giao-viec/mui-s6-bao-ve-ecus-ktstq.md',
  'scripts/kiem-hop-dong-s6-bao-ve-ecus-ktstq.mjs',
];

const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCoRaw.co || []).map((c) => c.ten),
  ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {}),
]);

// ── Chặng 1A: Luật sắt nội dung (0 ký tự phần trăm, 0 cờ viết hoa lạ) ───────────────────────────────────
for (const tep of TEP_S6) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  const noiDung = doc(tep);
  kiem(`tệp ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coTimThay = [...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)].map((m) => m[0]);
  const coLa = [...new Set(coTimThay.filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} không chứa cờ viết hoa lạ chưa khai báo`, coLa.length === 0, JSON.stringify(coLa));
}
kiem('tapCoHopLe đọc đúng danh sách cờ thật (chứa HS_ACCESS_LOG)', tapCoHopLe.has('HS_ACCESS_LOG'));

const taiLieuHopDong = doc('docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md');
const phieuGiaoViec = doc('docs/giao-viec/mui-s6-bao-ve-ecus-ktstq.md');
const tepMau = docJson('docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json');
const mau = Array.isArray(tepMau.mau) ? tepMau.mau : [];

kiem('khế ước nêu đúng mô-đun lib/tri-thuc/goi-bao-ve-to-khai.js và hàm dungGoiBaoVeToKhai',
  taiLieuHopDong.includes('lib/tri-thuc/goi-bao-ve-to-khai.js') && taiLieuHopDong.includes('dungGoiBaoVeToKhai'));
kiem('khế ước nêu đủ 3 trạng thái khóa bảo vệ và cờ chữ thường hs_goi_bao_ve_ecus',
  taiLieuHopDong.includes('SAN_SANG_KHAI')
  && taiLieuHopDong.includes('CHUA_DU_CHUNG_CU_CHOT')
  && taiLieuHopDong.includes('THIEU_CHU_TREN_ECUS')
  && taiLieuHopDong.includes('hs_goi_bao_ve_ecus'));
kiem('khế ước liệt kê đủ tài sản bắt buộc tái sử dụng',
  ['lib/describe-ecus.js', 'lib/declaration-validator.js', 'lib/evidence-pack.js', 'lib/legal-basis.js', 'lib/tri-thuc/kiem-vet.js']
    .every((t) => taiLieuHopDong.includes(t)));
kiem('phiếu giao việc đủ Phiếu việc 6 dòng ADR-0036, Khuôn lệnh 6 mục OZV-810 và nhắc danh-sach-test.txt',
  phieuGiaoViec.includes('ADR-0036')
  && phieuGiaoViec.includes('OZV-810')
  && phieuGiaoViec.includes('lib/tri-thuc/goi-bao-ve-to-khai.js')
  && phieuGiaoViec.includes('scripts/danh-sach-test.txt'));

// ── Chặng 1B: Kiểm tra bộ ca mẫu & kho dữ liệu gốc ──────────────────────────────────────────────────────
kiem('tệp mẫu có ít nhất 6 ca chuẩn, mã ca không trùng',
  mau.length >= 6 && new Set(mau.map((m) => m.id)).size === mau.length);
kiem('tệp mẫu có đủ s6-01 đến s6-06',
  ['s6-01', 's6-02', 's6-03', 's6-04', 's6-05', 's6-06'].every((id) => mau.some((m) => m.id === id)));

const taxData = docJson('data/tax.json');
const bieuLines = fs.readFileSync(path.join(GOC, 'data/luat-goc/bieu.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const bieuIds = new Set(bieuLines.map((r) => r.id));

const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { STATUS_MAP } = require('../lib/legal-basis.js');
const { buildEcus } = require('../lib/describe-ecus.js');
const { buildEvidencePack } = require('../lib/evidence-pack.js');
const { vatReductionOf } = require('../lib/vat-reduction.js');
const { mfnTemporaryOf } = require('../lib/thue-tam-thoi.js');

for (const m of mau) {
  const d = m.dauVao || {};
  const k = m.kyVong || {};
  kiem(`mẫu ${m.id}: mã ${d.maHs} tồn tại trong data/tax.json`, Boolean(taxData[d.maHs]));
  kiem(`mẫu ${m.id}: nút bieu:${d.maHs} tồn tại trong data/luat-goc/bieu.jsonl`, bieuIds.has(`bieu:${d.maHs}`));
  if (d.mayChuBatBuoc?.maHs) {
    kiem(`mẫu ${m.id}: máy chủ ${d.mayChuBatBuoc.maHs} tồn tại trong data/tax.json và bieu.jsonl`,
      Boolean(taxData[d.mayChuBatBuoc.maHs]) && bieuIds.has(`bieu:${d.mayChuBatBuoc.maHs}`));
  }
  kiem(`mẫu ${m.id}: STATUS_MAP khớp kyVong.trangThaiPhapLy`,
    STATUS_MAP[d.statusPhanLoai] === k.trangThaiPhapLy);
  for (const c of d.chuoiIdCau || []) {
    const goc = chu(c.idCau);
    kiem(`mẫu ${m.id}: idCau ${c.idCau} khớp nguyên văn data/luat-goc`, goc === c.nguyenVan);
  }
  if (d.kiemVetDat === true) {
    const kv = kiemVet({ vet: d.vet || [] });
    kiem(`mẫu ${m.id}: kiemVet thật đạt (dat=true, sai=0)`, kv.dat === true && kv.sai === 0, JSON.stringify(kv.goiY || {}));
  }
}

// ── Chặng 1C: Gọi trực tiếp buildEcus, buildEvidencePack, vatReductionOf, mfnTemporaryOf ────────────────
for (const m of mau) {
  const d = m.dauVao;
  const ecus = buildEcus(d.maHs, d.attrs);
  kiem(`mẫu ${m.id}: buildEcus chạy thật ra <= 200 ký tự và khớp moTa200KyTu`,
    typeof ecus.description === 'string' && ecus.description.length > 0 && ecus.description.length <= 200 && ecus.description === d.moTa200KyTu,
    `len=${ecus.description?.length}`);
}

const s601 = mau.find((m) => m.id === 's6-01');
const s602 = mau.find((m) => m.id === 's6-02');
const ecus01 = buildEcus(s601.dauVao.maHs, s601.dauVao.attrs);
const ecus02 = buildEcus(s602.dauVao.maHs, s602.dauVao.attrs);
kiem('buildEcus(84137042) giữ đủ hoạt động bằng điện và 100 mm trong <= 200 ký tự',
  ecus01.description.includes('hoạt động bằng điện') && ecus01.description.includes('100 mm') && ecus01.description.length <= 200);
kiem('buildEcus(85015229) thật sự cắt mất công suất 15 kW và 3 pha khi vượt 200 ký tự',
  !ecus02.description.includes('15 kW') && !ecus02.description.includes('3 pha') && ecus02.description.length <= 200);

for (const hs of ['84137042', '85015229', '84818099', '27073000', '84313120']) {
  const ep = buildEvidencePack({ maHs: [hs], moTa: `Kiểm chứng kết nối gói căn cứ cho mã ${hs}` });
  const item = ep.goiCanCu?.[0];
  kiem(`buildEvidencePack(${hs}) chạy 0 lỗi và không dùng LLM`,
    ep.khongDungLlm === true && item?.coTrongBieu === true && item?.viTri?.trangThai === 'CO_DU_LIEU' && item?.thue?.trangThai === 'CO_DU_LIEU');
}

const vatTruoc = vatReductionOf(taxData['27073000'], new Date('2026-12-31T10:00:00+07:00'));
const vatSau = vatReductionOf(taxData['27073000'], new Date('2027-01-01T10:00:00+07:00'));
const mfnTruoc = mfnTemporaryOf('27073000', { baseRate: taxData['27073000'].mfn, now: new Date('2026-12-31T10:00:00+07:00') });
const mfnSau = mfnTemporaryOf('27073000', { baseRate: taxData['27073000'].mfn, now: new Date('2027-01-01T10:00:00+07:00') });
kiem('mốc 2026-12-31 vs 2027-01-01: VAT tự lật 8 sang 10 theo 174/2025/NĐ-CP',
  vatTruoc?.rate === '8' && vatTruoc?.eligible === true && vatSau?.rate === '10' && vatSau?.eligible === false);
kiem('mốc 2026-12-31 vs 2027-01-01: MFN tạm thời tự lật 0 sang HET_HAN theo 43/2026/NQ-CP',
  mfnTruoc?.mfnTemporary?.rate === '0' && mfnSau?.mfnTemporaryNote?.status === 'HET_HAN');

// ── Chặng 2 (tự bật khi có lib/tri-thuc/goi-bao-ve-to-khai.js) ────────────────────────────────────────
const duongDanModule = 'lib/tri-thuc/goi-bao-ve-to-khai.js';
if (co(duongDanModule)) {
  const { dungGoiBaoVeToKhai } = require(`../${duongDanModule}`);
  kiem('Chặng 2: module xuất hàm dungGoiBaoVeToKhai', typeof dungGoiBaoVeToKhai === 'function');
  for (const m of mau) {
    const kq = dungGoiBaoVeToKhai(m.dauVao);
    const k = m.kyVong;
    kiem(`Chặng 2 [${m.id}]: trangThaiBaoVe = ${k.trangThaiBaoVe}`, kq?.trangThaiBaoVe === k.trangThaiBaoVe);
    kiem(`Chặng 2 [${m.id}]: trangThaiPhapLy = ${k.trangThaiPhapLy}`, kq?.trangThaiPhapLy === k.trangThaiPhapLy);
    kiem(`Chặng 2 [${m.id}]: khongDungLlm = true và doDaiMoTa <= 200`,
      kq?.khongDungLlm === true && typeof kq?.moTa200KyTu === 'string' && kq.moTa200KyTu.length <= 200);
    kiem(`Chặng 2 [${m.id}]: hoSoKtstq neo ngayDangKyToKhai và có sha256`,
      kq?.hoSoKtstq?.ngayDangKyToKhai === m.dauVao.ngayDangKyToKhai && /^[0-9a-f]{64}$/.test(String(kq?.hoSoKtstq?.maBamNoiDung || '')));
    if (Array.isArray(k.dieuKienBiRoi)) {
      const thuc = [...(kq?.dieuKienBiRoi || [])].sort();
      const chuan = [...k.dieuKienBiRoi].sort();
      kiem(`Chặng 2 [${m.id}]: dieuKienBiRoi khớp kỳ vọng`, JSON.stringify(thuc) === JSON.stringify(chuan), JSON.stringify({ thuc, chuan }));
    }
    if (k.thueTaiNgayKhai?.vatApDung) {
      kiem(`Chặng 2 [${m.id}]: vatApDung = ${k.thueTaiNgayKhai.vatApDung}`,
        String(kq?.hoSoKtstq?.thueTaiNgayKhai?.vatApDung || '') === String(k.thueTaiNgayKhai.vatApDung));
    }
    if (m.id === 's6-06') {
      const ds = JSON.stringify(kq?.hoSoKtstq?.hoSoLuu5Nam || []);
      kiem('Chặng 2 [s6-06]: hoSoLuu5Nam có chứng từ chứng minh máy chủ 8428.10.31', ds.includes('8428.10.31'));
    }
  }
} else {
  console.log('INFO Chặng 2 chưa bật vì chưa có lib/tri-thuc/goi-bao-ve-to-khai.js (PR khế ước).');
}

xong();
