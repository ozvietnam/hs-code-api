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
  JQ_BINH_LUAN,
  QUYEN_DUYET_LAN_2,
  layUserType,
  laBinhLuanDuQuyenDuyet,
  timBinhLuanBaoCaoCu,
  goChuThichHtml,
  kiemPhieuLan2,
  coDuyetLan2,
  quyetLanDuyet,
  taoNhanGhiChu,
  docMergeBaseSha,
  xuLyPr,
} from '../.github/lan-duyet/lan-duyet-ci.mjs';

const { kiem, xong } = boKiem('test-cong-lan-duyet');
const SHA_1 = 'a'.repeat(40);
const SHA_2 = 'b'.repeat(40);
const bl = (body, extra = {}) => ({ body, author_association: 'OWNER', userType: 'User', ...extra });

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

// ── 2. kiểm tra bình luận GD-DUYET-LAN-2 và phân quyền fail-closed ────────────────────────────────────────────────
kiem('GD-DUYET-LAN-2 đúng SHA (OWNER/User, kèm ghi chú sau SHA) -> true',
  coDuyetLan2({ sha: SHA_1, binhLuan: [bl('Nhận xét chung'), bl(`GD-DUYET-LAN-2 ${SHA_1} — đạt mục tiêu`)] }));
kiem('GD-DUYET-LAN-2 đúng SHA có khoảng trắng cuối dòng -> true',
  coDuyetLan2({ sha: SHA_1, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}   \r\n`)] }));
kiem('CA NGƯỢC: GD-DUYET-LAN-2 sai SHA / commit cũ -> false',
  !coDuyetLan2({ sha: SHA_2, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] }));
kiem('CA NGƯỢC: GD-DUYET-LAN-2 bị thụt lề, trích dẫn >, hoặc SHA thừa ký tự -> false',
  !coDuyetLan2({ sha: SHA_1, binhLuan: [bl(`> GD-DUYET-LAN-2 ${SHA_1}`), bl(`  GD-DUYET-LAN-2 ${SHA_1}`), bl(`GD-DUYET-LAN-2 ${SHA_1}f`)] }));
kiem('CA NGƯỢC: sha rỗng hoặc sai định dạng -> false',
  !coDuyetLan2({ sha: 'khong-hop-le', binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] }));

// ── 2b. kiểm tra bảo mật author_association, userType Bot và MARKER_BAO_CAO ─────────────────────────────────────
kiem('QUYEN_DUYET_LAN_2 chỉ gồm OWNER, MEMBER, COLLABORATOR và layUserType hỗ trợ cả userType lẫn user.type',
  QUYEN_DUYET_LAN_2.size === 3
  && QUYEN_DUYET_LAN_2.has('OWNER') && QUYEN_DUYET_LAN_2.has('MEMBER') && QUYEN_DUYET_LAN_2.has('COLLABORATOR')
  && layUserType({ userType: 'Bot' }) === 'Bot'
  && layUserType({ user: { type: 'Bot' } }) === 'Bot'
  && layUserType('chuoi-tran') === ''
  && layUserType(null) === '');

for (const assoc of ['OWNER', 'MEMBER', 'COLLABORATOR']) {
  const c = bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: assoc, userType: 'User' });
  const kqHopLe = quyetLanDuyet({ sha: SHA_1, tep: ['routes.json'], thanPr: PHIEU_DU_6_DONG, binhLuan: [c] });
  kiem(`CA THUẬN (${assoc}/User): coDuyetLan2 === true và quyetLanDuyet trả success`,
    laBinhLuanDuQuyenDuyet(c) === true
    && coDuyetLan2({ sha: SHA_1, binhLuan: [c] }) === true
    && kqHopLe.state === 'success' && kqHopLe.lan === 2);
}

for (const [nhan, mau] of [
  ['author_association=NONE', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: 'NONE' })],
  ['author_association=CONTRIBUTOR', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: 'CONTRIBUTOR' })],
  ['author_association=FIRST_TIME_CONTRIBUTOR', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: 'FIRST_TIME_CONTRIBUTOR' })],
  ['author_association=MANNEQUIN', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: 'MANNEQUIN' })],
  ['author_association rỗng', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { author_association: '' })],
  ['thiếu author_association', { body: `GD-DUYET-LAN-2 ${SHA_1}`, userType: 'User' }],
  ['chuỗi trần fail-closed', `GD-DUYET-LAN-2 ${SHA_1}`],
  ['null fail-closed', null],
  ['userType=Bot', bl(`GD-DUYET-LAN-2 ${SHA_1}`, { userType: 'Bot' })],
  ['user.type=Bot', { body: `GD-DUYET-LAN-2 ${SHA_1}`, author_association: 'OWNER', user: { type: 'Bot' } }],
  ['thân chứa MARKER_BAO_CAO', bl(`${MARKER_BAO_CAO}\nGD-DUYET-LAN-2 ${SHA_1}`, { author_association: 'OWNER', userType: 'User' })],
]) {
  const kqTuChoi = quyetLanDuyet({ sha: SHA_1, tep: ['routes.json'], thanPr: PHIEU_DU_6_DONG, binhLuan: [mau] });
  kiem(`CA NGƯỢC BẢO MẬT (${nhan}): coDuyetLan2 === false và quyetLanDuyet Làn 2 trả failure`,
    laBinhLuanDuQuyenDuyet(mau) === false
    && coDuyetLan2({ sha: SHA_1, binhLuan: [mau] }) === false
    && kqTuChoi.state === 'failure' && kqTuChoi.thieu === 'GD_DUYET_LAN_2');
}

{
  const blGiaNone = { id: 101, body: `${MARKER_BAO_CAO}\nNội dung giả mạo`, author_association: 'NONE', userType: 'User' };
  const blGiaOwner = { id: 102, body: `${MARKER_BAO_CAO}\nUser thường tự dán`, author_association: 'OWNER', userType: 'User' };
  const blBotNested = { id: 103, body: `${MARKER_BAO_CAO}\nBáo cáo bot (nested)`, author_association: 'NONE', user: { type: 'Bot' } };
  const blBotFlat = { id: 104, body: `${MARKER_BAO_CAO}\nBáo cáo bot (flat)`, author_association: 'NONE', userType: 'Bot' };
  kiem('timBinhLuanBaoCaoCu bỏ qua bình luận User chứa MARKER_BAO_CAO, chỉ trả Bot',
    timBinhLuanBaoCaoCu([blGiaNone, blGiaOwner]) === undefined
    && timBinhLuanBaoCaoCu([blGiaNone, blGiaOwner, blBotNested])?.id === 103
    && timBinhLuanBaoCaoCu([blGiaNone, blBotFlat])?.id === 104);
}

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
  const thieuPhieu = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: '## Vì sao\nchỉnh nhẹ', binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  const khongApDung = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: '## Phiếu làn 2\nkhông áp dụng', binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  const itDong = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_3_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  const thieuDuyet = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [] });
  const saiSha = quyetLanDuyet({ sha: SHA_2, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  const du = quyetLanDuyet({ sha: SHA_1, tep: tepL2, thanPr: PHIEU_DU_6_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });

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

kiem('tep === null -> failure', quyetLanDuyet({ sha: SHA_1, tep: null, thanPr: PHIEU_DU_6_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] }).state === 'failure');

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
  const batSanXanh = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A')), bangCoSau: bang(co1('A', { macDinhBat: true })), thanPr: PHIEU_DU_6_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  kiem('chạm bảng cờ: bật sẵn cờ doiQuyetDinhLLM -> Làn 2 (thiếu duyệt đỏ, đủ duyệt xanh)',
    batSanDo.state === 'failure' && batSanDo.lan === 2 && batSanXanh.state === 'success' && batSanXanh.lan === 2);

  const goCoDo = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A'), co1('B')), bangCoSau: bang(co1('A')), thanPr: '', binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
  const goCoXanh = quyetLanDuyet({ sha: SHA_1, tep: B, bangCoTruoc: bang(co1('A'), co1('B')), bangCoSau: bang(co1('A')), thanPr: PHIEU_DU_6_DONG, binhLuan: [bl(`GD-DUYET-LAN-2 ${SHA_1}`)] });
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
  kiem('workflow lan-duyet.yml cấp đúng quyền tối thiểu (pull-requests: write, giữ contents: read)',
    /^\s*contents:\s*read\s*$/m.test(yml)
    && /^\s*pull-requests:\s*write\s*$/m.test(yml)
    && /^\s*issues:\s*write\s*$/m.test(yml)
    && /^\s*statuses:\s*write\s*$/m.test(yml)
    && !/^\s*pull-requests:\s*read\s*$/m.test(yml)
    && !/^\s*contents:\s*write\s*$/m.test(yml));
}

// ── 5b. Kiểm thử offline toàn bộ xuLyPr với ghFn giả lập ──────────────────────────────────────────────────────────
{
  function taoGhGiaLap({ tepPr, binhLuanApi }) {
    const cuocGoi = [];
    const ghFn = (args, input) => {
      cuocGoi.push({ args, input });
      if (args[0] === 'api' && args[1] === 'repos/ozvietnam/hs-code-api/pulls/3999') {
        return JSON.stringify({ state: 'open', base: 'main', sha: SHA_1, soTep: tepPr.length, body: PHIEU_DU_6_DONG });
      }
      if (args[0] === 'api' && args[1] === '--paginate' && args[2] === 'repos/ozvietnam/hs-code-api/pulls/3999/files?per_page=100') {
        return tepPr.map((t) => JSON.stringify([t, null])).join('\n');
      }
      if (args[0] === 'api' && args[1] === '--paginate' && args[2] === 'repos/ozvietnam/hs-code-api/issues/3999/comments?per_page=100') {
        return binhLuanApi.map((c) => JSON.stringify(c)).join('\n');
      }
      return '';
    };
    return { ghFn, cuocGoi };
  }

  // Kịch bản 1: người ngoài (NONE/User) giả mạo MARKER_BAO_CAO và GD-DUYET-LAN-2
  {
    const { ghFn, cuocGoi } = taoGhGiaLap({
      tepPr: ['routes.json'],
      binhLuanApi: [
        { id: 701, body: `${MARKER_BAO_CAO}\nBáo cáo giả`, author_association: 'NONE', userLogin: 'ke-ngoai', userType: 'User' },
        { id: 702, body: `GD-DUYET-LAN-2 ${SHA_1}`, author_association: 'NONE', userLogin: 'ke-ngoai', userType: 'User' },
      ],
    });
    const kq = xuLyPr('ozvietnam/hs-code-api', 3999, { ghFn, docBangCoMainFn: () => undefined });
    const goiComments = cuocGoi.find((g) => g.args[2] === 'repos/ozvietnam/hs-code-api/issues/3999/comments?per_page=100');
    const goiPatch = cuocGoi.filter((g) => g.args.includes('PATCH'));
    const goiPostComment = cuocGoi.filter((g) => g.args.includes('POST') && g.args.includes('repos/ozvietnam/hs-code-api/issues/3999/comments'));
    const goiStatus = cuocGoi.find((g) => g.args.includes(`repos/ozvietnam/hs-code-api/statuses/${SHA_1}`));

    kiem('xuLyPr kịch bản 1 (tấn công giả mạo NONE/User): failure, gọi đúng JQ_BINH_LUAN, KHÔNG PATCH bình luận ngoài, POST bình luận mới',
      kq?.state === 'failure'
      && kq?.thieu === 'GD_DUYET_LAN_2'
      && Boolean(goiComments && goiComments.args[4] === `.[] | ${JQ_BINH_LUAN} | @json`)
      && goiPatch.length === 0
      && goiPostComment.length === 1 && JSON.parse(goiPostComment[0].input).body.includes(MARKER_BAO_CAO)
      && Boolean(goiStatus && goiStatus.args.includes('state=failure')));
  }

  // Kịch bản 2: có bình luận User giả MARKER_BAO_CAO + 1 báo cáo cũ của Bot + OWNER/User duyệt hợp lệ
  {
    const { ghFn, cuocGoi } = taoGhGiaLap({
      tepPr: ['routes.json'],
      binhLuanApi: [
        { id: 801, body: `${MARKER_BAO_CAO}\nUser dán trộm marker`, author_association: 'NONE', userLogin: 'ke-ngoai', userType: 'User' },
        { id: 802, body: `${MARKER_BAO_CAO}\nBáo cáo cũ ĐỎ`, author_association: 'NONE', userLogin: 'github-actions[bot]', userType: 'Bot' },
        { id: 803, body: `GD-DUYET-LAN-2 ${SHA_1}`, author_association: 'OWNER', userLogin: 'thang-gd', userType: 'User' },
      ],
    });
    const kq = xuLyPr('ozvietnam/hs-code-api', 3999, { ghFn, docBangCoMainFn: () => undefined });
    const goiPatch = cuocGoi.filter((g) => g.args.includes('PATCH'));
    const goiPostComment = cuocGoi.filter((g) => g.args.includes('POST') && g.args.includes('repos/ozvietnam/hs-code-api/issues/3999/comments'));
    const goiStatus = cuocGoi.find((g) => g.args.includes(`repos/ozvietnam/hs-code-api/statuses/${SHA_1}`));

    kiem('xuLyPr kịch bản 2 (báo cáo cũ của Bot + OWNER duyệt): success, chỉ PATCH đúng id Bot (802), ghi status success',
      kq?.state === 'success'
      && goiPatch.length === 1 && goiPatch[0].args.includes('repos/ozvietnam/hs-code-api/issues/comments/802')
      && goiPostComment.length === 0
      && Boolean(goiStatus && goiStatus.args.includes('state=success')));
  }

  // Kịch bản 3-6: So bang-co.json theo merge-base thật của PR (tránh báo đỏ oan khi main vừa gộp cờ khác)
  {
    const SHA_BASE = '0'.repeat(40);
    const enc = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
    const co1 = (ten, o = {}) => ({ ten, macDinhBat: false, doiQuyetDinhLLM: true, ...o });
    const taoGhBangCo = ({ mergeBaseOut = SHA_BASE, bangBase, bangHead, compareThrows = false }) => (args) => {
      if (args[0] === 'api' && args[1] === 'repos/ozvietnam/hs-code-api/pulls/4001') {
        return JSON.stringify({ state: 'open', base: 'main', sha: SHA_1, soTep: 1, body: '## Phiếu làn 2\nkhông áp dụng' });
      }
      if (args[0] === 'api' && args[1] === '--paginate' && args[2] === 'repos/ozvietnam/hs-code-api/pulls/4001/files?per_page=100') {
        return JSON.stringify(['data/luat/bang-co.json', null]);
      }
      if (args[0] === 'api' && args[1] === '--paginate' && args[2] === 'repos/ozvietnam/hs-code-api/issues/4001/comments?per_page=100') {
        return '';
      }
      if (args[0] === 'api' && args[1] === `repos/ozvietnam/hs-code-api/compare/main...${SHA_1}?per_page=1`) {
        if (compareThrows) throw new Error('compare unavailable');
        return `${mergeBaseOut}\n`;
      }
      if (args[0] === 'api' && args[1] === `repos/ozvietnam/hs-code-api/contents/data/luat/bang-co.json?ref=${SHA_BASE}`) {
        return enc(bangBase);
      }
      if (args[0] === 'api' && args[1] === `repos/ozvietnam/hs-code-api/contents/data/luat/bang-co.json?ref=${SHA_1}`) {
        return enc(bangHead);
      }
      return '';
    };

    const k3 = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: taoGhBangCo({
        bangBase: { co: [co1('CO_CU')] },
        bangHead: { co: [co1('CO_CU'), co1('CO_MOI_TAT')] },
      }),
    });
    kiem('xuLyPr kịch bản 3 (main có cờ mới khác sau merge-base, PR chỉ thêm cờ TẮT): Làn 1 success không báo GO_CO',
      k3?.state === 'success' && k3?.lan === 1);

    const k4 = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: taoGhBangCo({
        bangBase: { co: [co1('CO_CU'), co1('CO_BI_GO')] },
        bangHead: { co: [co1('CO_CU')] },
      }),
    });
    kiem('xuLyPr kịch bản 4 (PR tự gỡ cờ doiQuyetDinhLLM có ở merge-base): Làn 2 failure GO_CO_DOI_QUYET_DINH_LLM',
      k4?.state === 'failure' && k4?.lan === 2 && k4?.lyDo?.some((l) => l.luat === 'GO_CO_DOI_QUYET_DINH_LLM' && l.co === 'CO_BI_GO'));

    const k5 = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: taoGhBangCo({
        bangBase: { co: [co1('CO_CU')] },
        bangHead: { co: [co1('CO_CU'), co1('CO_BAT_SAN', { macDinhBat: true })] },
      }),
    });
    kiem('xuLyPr kịch bản 5 (PR bật sẵn cờ mới so với merge-base): Làn 2 failure BAT_SAN_CO_DOI_QUYET_DINH_LLM',
      k5?.state === 'failure' && k5?.lan === 2 && k5?.lyDo?.some((l) => l.luat === 'BAT_SAN_CO_DOI_QUYET_DINH_LLM' && l.co === 'CO_BAT_SAN'));

    const k6a = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: taoGhBangCo({ compareThrows: true, bangBase: { co: [] }, bangHead: { co: [] } }),
    });
    const k6b = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: taoGhBangCo({ mergeBaseOut: 'khong-hop-le', bangBase: { co: [] }, bangHead: { co: [] } }),
    });
    const k6c = xuLyPr('ozvietnam/hs-code-api', 4001, {
      ghFn: (args) => (args[1] === `repos/ozvietnam/hs-code-api/contents/data/luat/bang-co.json?ref=${SHA_BASE}`
        ? 'khong-phai-json-base64'
        : taoGhBangCo({ bangBase: { co: [] }, bangHead: { co: [] } })(args)),
    });
    kiem('xuLyPr kịch bản 6 (compare lỗi, merge-base SHA sai hoặc đọc bang-co tại merge-base lỗi -> fail-closed chuaSoBangCo)',
      k6a?.state === 'failure' && k6a?.chuaSoBangCo === true
      && k6b?.state === 'failure' && k6b?.chuaSoBangCo === true
      && k6c?.state === 'failure' && k6c?.chuaSoBangCo === true
      && docMergeBaseSha('ozvietnam/hs-code-api', 'other', SHA_1, () => SHA_BASE) === undefined);
  }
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
  const d = coDuyetLan2({ sha: SHA_1, binhLuan: [bl(blNhieuPrefix), bl(blNhieuDong)] });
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
