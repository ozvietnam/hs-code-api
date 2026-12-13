#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Test không mạng cho cổng CI `lan-duyet` (ADR-0020 bước 2, Issue #3014):
 *   - .github/lan-duyet/lan-duyet-ci.mjs
 *   - .github/workflows/lan-duyet.yml
 *   - .github/pull_request_template.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { boKiem, co, doc, GOC } from './lib-luat.mjs';
import { phanLan } from './lan-duyet.mjs';
import {
  NGU_CANH,
  MARKER_BAO_CAO,
  goChuThichHtml,
  kiemPhieuLan2,
  coDuyetLan2,
  quyetLanDuyet,
  taoNhanGhiChu,
} from '../.github/lan-duyet/lan-duyet-ci.mjs';

const { kiem, xong } = boKiem('test-cong-lan-duyet');
const SHA_1 = 'a'.repeat(40);
const SHA_2 = 'b'.repeat(40);

const PHIEU_DU_6_DONG = [
  '## Phiếu làn 2',
  '',
  '<!-- hướng dẫn bị bỏ qua -->',
  '- **Mục tiêu:** Hoàn thiện cổng CI làn 2 theo ADR-0020 để không gộp nhầm cửa một chiều.',
  '- **Đổi gì:** Thêm workflow lan-duyet chạy kiểm tra thụ động trên main và gắn trạng thái lên PR.',
  '- **Bằng chứng:** Chạy node scripts/test-cong-lan-duyet.mjs đạt toàn bộ ca thuận, ngược và chịu tải.',
  '- **Sai thì sao:** Chắn nhầm PR thường hoặc bỏ lọt PR làn 2 khi thiếu phiếu / thiếu duyệt.',
  '- **Quay lại:** Tắt bắt buộc trạng thái lan-duyet hoặc hoàn nguyên PR trong dưới 5 phút.',
  '- **Ai theo dõi:** Quản trị mac-agy và gd-hs-code-api theo dõi 14 ngày đầu.',
  '',
  '## Test',
  'xanh',
].join('\n');

const PHIEU_3_DONG = [
  '## Phiếu làn 2',
  '- Mục tiêu: A',
  '- Đổi gì: B',
  '- Bằng chứng: C',
  '-',
  '- [ ]',
  '## Test',
].join('\n');

// ── 1. kiểm tra mục Phiếu làn 2 ─────────────────────────────────────────────────────────────────────────────────
kiem('thiếu mục Phiếu làn 2 -> không hợp lệ', !kiemPhieuLan2('## Vì sao\nSửa nhẹ').hopLe);
kiem('Phiếu làn 2 chỉ ghi "không áp dụng" (hoa thường/dấu chấm) -> không hợp lệ',
  !kiemPhieuLan2('## Phiếu làn 2\nKhông áp dụng.').hopLe
  && !kiemPhieuLan2('## Phiếu làn 2\n- không áp dụng').hopLe);
kiem('Phiếu làn 2 chỉ có 3 dòng thực (kèm gạch nối/checkbox trống) -> không hợp lệ',
  !kiemPhieuLan2(PHIEU_3_DONG).hopLe && kiemPhieuLan2(PHIEU_3_DONG).soDong === 3);
kiem('Phiếu làn 2 nằm trong chú thích HTML -> không hợp lệ',
  !kiemPhieuLan2(`<!--\n${PHIEU_DU_6_DONG}\n-->`).hopLe);
kiem('Phiếu làn 2 đủ 6 dòng thực (tiêu đề ## hoặc ###, có ### phụ bên trong) -> hợp lệ',
  kiemPhieuLan2(PHIEU_DU_6_DONG).hopLe
  && kiemPhieuLan2(PHIEU_DU_6_DONG).soDong === 6
  && kiemPhieuLan2(PHIEU_DU_6_DONG.replace('## Phiếu làn 2', '### Phiếu làn 2\n### Chi tiết')).hopLe);
kiem('mẫu PR mặc định (.github/pull_request_template.md) để nguyên không hợp lệ cho làn 2',
  co('.github/pull_request_template.md')
  && /## Phiếu làn 2/.test(doc('.github/pull_request_template.md'))
  && !kiemPhieuLan2(doc('.github/pull_request_template.md')).hopLe);

// ── 2. kiểm tra bình luận GD-DUYET-LAN-2 ───────────────────────────────────────────────────────────────────────
kiem('GD-DUYET-LAN-2 đúng SHA (kèm ghi chú sau SHA) -> true',
  coDuyetLan2({ sha: SHA_1, binhLuan: ['Nhận xét chung', `GD-DUYET-LAN-2 ${SHA_1} — đạt mục tiêu`] }));
kiem('GD-DUYET-LAN-2 đúng SHA có khoảng trắng cuối dòng -> true',
  coDuyetLan2({ sha: SHA_1, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}   \r\n`] }));
kiem('CA NGƯỢC: GD-DUYET-LAN-2 sai SHA / commit cũ -> false',
  !coDuyetLan2({ sha: SHA_2, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] }));
kiem('CA NGƯỢC: GD-DUYET-LAN-2 bị thụt lề, trích dẫn >, hoặc SHA thừa ký tự -> false',
  !coDuyetLan2({ sha: SHA_1, binhLuan: [`> GD-DUYET-LAN-2 ${SHA_1}`, `  GD-DUYET-LAN-2 ${SHA_1}`, `GD-DUYET-LAN-2 ${SHA_1}f`] }));
kiem('CA NGƯỢC: sha rỗng hoặc sai định dạng -> false',
  !coDuyetLan2({ sha: 'khong-hop-le', binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] }));

// ── 3. quyetLanDuyet cho cả 3 làn và các ca biên ─────────────────────────────────────────────────────────────────
{
  const kq0 = quyetLanDuyet({ sha: SHA_1, tep: ['docs/activeContext.md'], thanPr: '', binhLuan: [] });
  kiem('Làn 0 (docs/activeContext.md) -> success', kq0.state === 'success' && kq0.lan === 0);
}
{
  const kq1Thuong = quyetLanDuyet({ sha: SHA_1, tep: ['scripts/something.mjs'], thanPr: '', binhLuan: [] });
  const kq1Khoa = quyetLanDuyet({ sha: SHA_1, tep: ['lib/tri-thuc/x.js'], thanPr: '', binhLuan: [] });
  kiem('Làn 1 (scripts/something.mjs, lib/tri-thuc/x.js) -> success',
    kq1Thuong.state === 'success' && kq1Thuong.lan === 1
    && kq1Khoa.state === 'success' && kq1Khoa.lan === 1 && kq1Khoa.vungKhoa === true);
}
for (const tepL2 of [['routes.json'], ['.github/workflows/lan-duyet.yml'], ['lib/public-access.js']]) {
  const thieuPhieu = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: '## Vì sao\nchỉnh nhẹ', binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  const khongApDung = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: '## Phiếu làn 2\nkhông áp dụng', binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  const itDong = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_3_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  const thieuDuyet = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [] });
  const saiSha = quyetLanDuyet({ sha: SHA_2, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  const du = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });

  kiem(`Làn 2 (${tepL2[0]}): thiếu phiếu / không áp dụng / 3 dòng -> failure`,
    thieuPhieu.state === 'failure' && thieuPhieu.thieu === 'PHIEU_LAN_2'
    && khongApDung.state === 'failure' && khongApDung.thieu === 'PHIEU_LAN_2'
    && itDong.state === 'failure' && itDong.thieu === 'PHIEU_LAN_2');
  kiem(`Làn 2 (${tepL2[0]}): đủ phiếu nhưng thiếu hoặc sai SHA GD-DUYET-LAN-2 -> failure`,
    thieuDuyet.state === 'failure' && thieuDuyet.thieu === 'GD_DUYET_LAN_2'
    && saiSha.state === 'failure' && saiSha.thieu === 'GD_DUYET_LAN_2');
  kiem(`Làn 2 (${tepL2[0]}): đủ phiếu + GD-DUYET-LAN-2 đúng SHA -> success`,
    du.state === 'success' && du.lan === 2);
}

kiem('tep === null -> failure', quyetLanDuyet({ sha: SHA_1, tep: null, thanPr: PHIEU_DU_6_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] }).state === 'failure');

// ── 4. Bảng cờ data/luat/bang-co.json ────────────────────────────────────────────────────────────────────────────
{
  const B = ['data/luat/bang-co.json'];
  const co1 = (ten, o = {}) => ({ ten, macDinhBat: false, doiQuyetDinhLLM: true, ...o });
  const bang = (...c) => ({ co: c });

  const thieuHaiBan = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A')), bangCoSau: undefined, thanPr: '', binhLuan: [] });
  kiem('chạm bảng cờ nhưng thiếu 1 bản -> failure kèm lý do chuaSoBangCo',
    thieuHaiBan.state === 'failure' && thieuHaiBan.chuaSoBangCo === true && /bang-co\.json/.test(thieuHaiBan.description));

  const themCoTat = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A'), co1('B')), thanPr: '', binhLuan: [] });
  kiem('chạm bảng cờ: thêm cờ mặc định tắt -> Làn 1 success', themCoTat.state === 'success' && themCoTat.lan === 1);

  const batSanDo = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A', { macDinhBat: true })), thanPr: PHIEU_DU_6_DONG, binhLuan: [] });
  const batSanXanh = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A', { macDinhBat: true })), thanPr: PHIEU_DU_6_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  kiem('chạm bảng cờ: bật sẵn cờ doiQuyetDinhLLM -> Làn 2 (thiếu duyệt đỏ, đủ duyệt xanh)',
    batSanDo.state === 'failure' && batSanDo.lan === 2 && batSanXanh.state === 'success' && batSanXanh.lan === 2);

  const goCoDo = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A'), co1('B')), bangCoSau: bang(co1('A')), thanPr: '', binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  const goCoXanh = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A'), co1('B')), bangCoSau: bang(co1('A')), thanPr: PHIEU_DU_6_DONG, binhLuan: [`GD-DUYET-LAN-2 ${SHA_1}`] });
  kiem('chạm bảng cờ: gỡ cờ doiQuyetDinhLLM -> Làn 2 (thiếu phiếu đỏ, đủ phiếu + duyệt xanh)',
    goCoDo.state === 'failure' && goCoDo.lan === 2 && goCoXanh.state === 'success' && goCoXanh.lan === 2);
}

// ── 5. Ghi chú báo cáo + giới hạn độ dài + cấu hình workflow an toàn ───────────────────────────────────────────
{
  const r = phanLan({ tep: ['routes.json'] });
  const kq = quyetLanDuyet({ sha: SHA_1, tep: ['routes.json'], thanPr: PHIEU_DU_6_DONG, binhLuan: [] });
  const ghiChu = taoNhanGhiChu(r, kq, SHA_1);
  kiem('NGU_CANH === lan-duyet, description <= 138 và taoNhanGhiChu đủ marker + lý do',
    NGU_CANH === 'lan-duyet' && kq.description.length <= 138 && ghiChu.includes(MARKER_BAO_CAO) && ghiChu.includes('MO_DUONG_VAO'));
}

{
  const yml = doc('.github/workflows/lan-duyet.yml');
  kiem('workflow lan-duyet.yml chỉ checkout main, không chạy mã PR',
    /ref:\s*main/.test(yml)
    && (yml.match(/actions\/checkout@/g) || []).length === 1
    && !/head\.(sha|ref)|github\.head_ref|comment\.body|pull_request\.(title|body)/.test(yml)
    && yml.includes('node .github/lan-duyet/lan-duyet-ci.mjs'));
}

// ── 6. Chịu tải chống ReDoS (< 2 giây) ───────────────────────────────────────────────────────────────────────────
{
  const t0 = Date.now();
  const thanChuaDong = '## Phiếu làn 2\n' + '<!-- '.repeat(40000);
  const thanNhieuComment40k = '## Phiếu làn 2\n' + '<!-- a -->'.repeat(40000) + '\n- 1\n- 2\n- 3\n- 4\n- 5\n';
  const thanNhieuComment15k = '## Phiếu làn 2\n' + '<!-- a -->'.repeat(15000) + '\n- 1\n- 2\n- 3\n- 4\n- 5\n';
  const thanNhieuTieuDe = '## Phiếu làn 2\n'.repeat(40000);
  const blNhieuPrefix = 'GD-DUYET-LAN-2 '.repeat(40000);
  const blNhieuDong = 'GD-DUYET-LAN-2 khong-phai-sha\n'.repeat(40000);

  const a = kiemPhieuLan2(thanChuaDong);
  const b40k = kiemPhieuLan2(thanNhieuComment40k);
  const b15k = kiemPhieuLan2(thanNhieuComment15k);
  const c = kiemPhieuLan2(thanNhieuTieuDe);
  const d = coDuyetLan2({ sha: SHA_1, binhLuan: [blNhieuPrefix, blNhieuDong] });
  const ms = Date.now() - t0;

  kiem('chịu tải ReDoS (40.000 lần lặp <!--, <!-- a -->, ## Phiếu làn 2, GD-DUYET-LAN-2 ): dưới 2 giây',
    ms < 2000 && a.hopLe === false && b40k.hopLe === false && b15k.hopLe === true && c.hopLe === false && d === false,
    `${ms} ms`);
  void goChuThichHtml;
}

// ── 7. Không chứa ký tự phần trăm ASCII (0x25) trong các tệp cổng ────────────────────────────────────────────────
{
  const kyTuPhanTram = String.fromCharCode(0x25);
  const tepKiem = [
    '.github/lan-duyet/lan-duyet-ci.mjs',
    '.github/workflows/lan-duyet.yml',
    '.github/pull_request_template.md',
    'scripts/test-cong-lan-duyet.mjs',
    'scripts/danh-sach-test.txt',
  ];
  const viPham = tepKiem.filter((t) => fs.readFileSync(path.join(GOC, t), 'utf8').includes(kyTuPhanTram));
  kiem('0 ký tự phần trăm ASCII (0x25) trong tất cả 5 tệp cổng', viPham.length === 0, viPham.join(', '));
}

xong();
