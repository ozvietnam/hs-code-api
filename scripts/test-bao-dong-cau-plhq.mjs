#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Test cho #3311: cầu plhq-sync tắc thì phải có người biết, và PR đồng bộ phải chạy được cổng bắt buộc.
 *   1. scripts/bao-dong-cau-plhq.mjs — luật quyết định (hàm thuần), thân thẻ, phần vỏ với GitHub giả.
 *   2. Bốn workflow liên quan — khoá cấu hình, và CHẠY THẬT các đoạn `run` bằng bash với `gh`/`npm`/`node` giả.
 * Không mạng, không LLM.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TIEU_DE, NHANH_CAU, HAN_GIO, tomTatLichSu, quyetDinh, locDongFail, dungThan, timThe, chay,
} from './bao-dong-cau-plhq.mjs';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; let fail = 0;
const kiem = (ten, dk, them) => {
  if (dk) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten}${them === undefined ? '' : ` — ${(typeof them === 'string' ? them : JSON.stringify(them)).slice(0, 400)}`}`); }
};

const BAY_GIO = '2026-12-24T12:00:00Z';
const truoc = (gio, giay = 0) => new Date(Date.parse(BAY_GIO) - gio * 3600e3 - giay * 1000).toISOString();
const prMo = (gio, giay) => ({ so: 3179, taoLuc: truoc(gio, giay) });

// ── 1. Luật quyết định ───────────────────────────────────────────────────────────────────────────
const q = (o) => quyetDinh({ ketQua: 'success', lanXanhCuoi: truoc(0), pr: null, bayGio: BAY_GIO, coThe: false, ...o });
kiem('hạn báo động là 24 giờ', HAN_GIO === 24);
kiem('cầu xanh, không PR, chưa có thẻ → khong', q({}).hanhDong === 'khong' && q({}).lyDo.length === 0);
kiem('cầu đỏ, lượt xanh cách 25 giờ → mo (CAU_DO)', q({ ketQua: 'failure', lanXanhCuoi: truoc(25) }).hanhDong === 'mo' && q({ ketQua: 'failure', lanXanhCuoi: truoc(25) }).lyDo.join() === 'CAU_DO');
kiem('cầu đỏ, lượt xanh cách 2 giờ → khong (đỏ lẻ, chưa báo)', q({ ketQua: 'failure', lanXanhCuoi: truoc(2) }).hanhDong === 'khong');
kiem('ranh giới: đỏ đúng 24 giờ → khong', q({ ketQua: 'failure', lanXanhCuoi: truoc(24) }).hanhDong === 'khong');
kiem('ranh giới: đỏ 24 giờ 1 giây → mo', q({ ketQua: 'failure', lanXanhCuoi: truoc(24, 1) }).hanhDong === 'mo');
kiem('cầu đỏ, chưa từng thấy lượt xanh → mo (không im lặng khi thiếu dữ kiện)', q({ ketQua: 'failure', lanXanhCuoi: null }).hanhDong === 'mo');
kiem('lượt này xanh thì giờ xanh cũ không gây báo', q({ ketQua: 'success', lanXanhCuoi: truoc(99) }).hanhDong === 'khong');
kiem('cầu xanh, PR mở 25 giờ → mo (PR_TREO) — kiểu tắc #3179', q({ pr: prMo(25) }).hanhDong === 'mo' && q({ pr: prMo(25) }).lyDo.join() === 'PR_TREO');
kiem('ranh giới: PR mở đúng 24 giờ → khong', q({ pr: prMo(24) }).hanhDong === 'khong');
kiem('ranh giới: PR mở 24 giờ 1 giây → mo', q({ pr: prMo(24, 1) }).hanhDong === 'mo');
kiem('tắc cả hai kiểu → đủ hai lý do', q({ ketQua: 'failure', lanXanhCuoi: truoc(48), pr: prMo(100) }).lyDo.join() === 'CAU_DO,PR_TREO');
kiem('còn tắc, đã có thẻ → cap-nhat, không mở thẻ thứ hai', q({ ketQua: 'failure', lanXanhCuoi: truoc(48), coThe: true }).hanhDong === 'cap-nhat');
kiem('hết một kiểu, còn kiểu kia → vẫn cap-nhat', q({ pr: prMo(30), coThe: true }).hanhDong === 'cap-nhat');
kiem('hết cả hai, đang có thẻ → dong', q({ coThe: true }).hanhDong === 'dong');
kiem('PR mới mở 3 giờ, cầu xanh, đang có thẻ → dong', q({ pr: prMo(3), coThe: true }).hanhDong === 'dong');

// ── 2. Tóm tắt lịch sử lượt chạy ─────────────────────────────────────────────────────────────────
const luot = (id, conclusion, gio) => ({ id, conclusion, status: 'completed', created_at: truoc(gio), html_url: `https://x/runs/${id}` });
{
  const ds = [luot(9, 'failure', 5), luot(8, 'cancelled', 6), luot(7, 'failure', 10), luot(6, 'success', 30), luot(5, 'failure', 40)];
  const a = tomTatLichSu({ luot: ds, idHienTai: 10, ketQuaHienTai: 'failure', bayGio: BAY_GIO });
  kiem('lượt đang chạy tính vào chuỗi đỏ, lượt huỷ không tính cũng không cắt chuỗi', a.soDoLienTiep === 3 && a.ketQua === 'failure', a);
  kiem('chuỗi đỏ dừng ở lượt xanh gần nhất, "đỏ từ" là lượt đỏ đầu của chuỗi', a.lanXanhCuoi === truoc(30) && a.doTu === truoc(10), a);
  const b = tomTatLichSu({ luot: [luot(10, null, 0), ...ds], idHienTai: 10, ketQuaHienTai: 'success', bayGio: BAY_GIO });
  kiem('lượt này xanh → chuỗi đỏ 0, không đếm trùng chính nó trong danh sách', b.ketQua === 'success' && b.soDoLienTiep === 0, b);
  const c = tomTatLichSu({ luot: ds, idHienTai: 10, ketQuaHienTai: 'cancelled', bayGio: BAY_GIO });
  kiem('lượt này bị huỷ → lấy kết quả lượt có kết luận gần nhất', c.ketQua === 'failure' && c.soDoLienTiep === 2, c);
  const d = tomTatLichSu({ luot: [luot(3, 'timed_out', 1), luot(2, 'startup_failure', 2)], bayGio: BAY_GIO });
  kiem('quá giờ / không khởi động được cũng là đỏ', d.ketQua === 'failure' && d.soDoLienTiep === 2 && d.lanXanhCuoi === null, d);
  const e = tomTatLichSu({ luot: [...ds].reverse(), idHienTai: 10, ketQuaHienTai: 'failure', bayGio: BAY_GIO });
  kiem('không phụ thuộc thứ tự API trả về', e.soDoLienTiep === 3 && e.lanXanhCuoi === truoc(30), e);
  kiem('chưa có lượt nào → không kết luận đỏ', tomTatLichSu({ luot: [], bayGio: BAY_GIO }).ketQua === null && q({ ketQua: null, lanXanhCuoi: null }).hanhDong === 'khong');
}

// ── 3. Dòng FAIL + thân thẻ ──────────────────────────────────────────────────────────────────────
{
  const log = ['PASS a', 'FAIL tax 84713020 gon=1 {"lenGon":6067}', 'x FAIL giữa dòng', '\u001b[31mFAIL có màu\u001b[0m', '  ✗ kiểu khác', 'FAILURE không phải ca', `FAIL ${'d'.repeat(500)}`, 'FAIL ``` @octocat <!-- '].join('\n');
  const d = locDongFail(log);
  kiem('chỉ lấy dòng mở đầu bằng dấu ca đỏ, bỏ mã màu', d.length === 5 && d[1] === 'FAIL có màu', d);
  kiem('mỗi dòng cắt tối đa 200 ký tự', d.every((x) => x.length <= 200) && d[3].endsWith('…'), d.map((x) => x.length));
  kiem('dòng log không thoát được khối mã', !d.some((x) => x.includes('```')), d[4]);
  const nhieu = locDongFail(Array.from({ length: 25 }, (_, i) => `FAIL ca ${i}`).join('\n'));
  const than = dungThan({ lyDo: ['CAU_DO', 'PR_TREO'], tomTat: { ketQua: 'failure', lanXanhCuoi: truoc(49), doTu: truoc(41), soDoLienTiep: 17 }, pr: prMo(162), dongFail: nhieu, bayGio: BAY_GIO, linkLuot: 'https://x/runs/51481882493', repo: 'o/r' });
  kiem('thân thẻ: đủ hai kiểu tắc, từ bao giờ, số lượt đỏ', than.includes('17 lượt') && than.includes('2026-12-22 11:00 UTC') && than.includes('#3179') && than.includes('2026-12-17 18:00 UTC'), than);
  kiem('thân thẻ: tối đa 10 dòng FAIL, ghi số còn lại', (than.match(/^FAIL ca /gm) || []).length === 10 && than.includes('15 dòng'), than);
  kiem('thân thẻ: có link lượt chạy và việc cần làm', than.includes('https://x/runs/51481882493') && than.includes('Việc cần làm'));
  const chiPr = dungThan({ lyDo: ['PR_TREO'], tomTat: { ketQua: 'success', lanXanhCuoi: truoc(0), doTu: null, soDoLienTiep: 0 }, pr: prMo(162), dongFail: [], bayGio: BAY_GIO, linkLuot: 'https://x/1', repo: 'o/r' });
  kiem('thân thẻ chỉ kiểu PR treo: không nói cầu đỏ', !/Cầu đỏ/.test(chiPr) && chiPr.includes('#3179'), chiPr);
  const khongDong = dungThan({ lyDo: ['CAU_DO'], tomTat: { ketQua: 'failure', lanXanhCuoi: null, doTu: truoc(41), soDoLienTiep: 100 }, pr: null, dongFail: [], bayGio: BAY_GIO, linkLuot: 'https://x/1', repo: 'o/r' });
  kiem('đỏ mà không có dòng FAIL → nói rõ, không để trống', /không thấy dòng/i.test(khongDong) && khongDong.includes('chưa thấy lượt xanh'), khongDong);
  const t0 = Date.now(); locDongFail(`${' '.repeat(40000)}x\n${'FAIL '.repeat(40000)}`);
  kiem('log 40.000 từ lặp < 2 giây', Date.now() - t0 < 2000, Date.now() - t0);
}

// ── 4. Phần vỏ, GitHub giả ───────────────────────────────────────────────────────────────────────
const BOT = { login: 'github-actions[bot]', type: 'Bot' };
{
  const ds = [
    { number: 1, title: TIEU_DE, user: { login: 'nguoi-la', type: 'User' } },
    { number: 2, title: `${TIEU_DE} (khác)`, user: BOT },
    { number: 3, title: TIEU_DE, user: BOT, pull_request: {} },
    { number: 4, title: TIEU_DE, user: BOT },
  ];
  kiem('chỉ nhận thẻ đúng tiêu đề, do bot mở, không phải PR', timThe(ds)?.number === 4, timThe(ds));
  kiem('không có thẻ → null', timThe([]) === null);
}
function ghGia({ luot: l = [], pr = [], the = [], hong } = {}) {
  const goi = []; const ghi = [];
  const f = async (method, duong, than) => {
    goi.push(`${method} ${duong}`);
    if (hong && duong.includes(hong)) throw new Error('GitHub 502');
    if (method !== 'GET') { ghi.push({ method, duong, than }); return { number: 77, html_url: 'https://x/issues/77' }; }
    if (duong.includes('/workflows/plhq-sync.yml/runs')) return { workflow_runs: duong.includes('status=success') ? l.filter((x) => x.conclusion === 'success').slice(0, 1) : l };
    if (duong.includes('/pulls?')) return pr;
    if (duong.includes('/issues?')) return the;
    throw new Error(`đường lạ ${duong}`);
  };
  return { f, goi, ghi };
}
const im = () => {};
const chayGia = (g, them = {}) => chay({ goi: g.f, repo: 'o/r', ketQuaJob: 'failure', idLuot: 10, ref: 'refs/heads/main', bayGio: BAY_GIO, log: 'FAIL ca x', in: im, ...them });
{
  const g = ghGia({ luot: [luot(9, 'failure', 20), luot(8, 'success', 26)] });
  const kq = await chayGia(g);
  kiem('vỏ: đỏ quá hạn, chưa có thẻ → POST đúng một thẻ', kq.hanhDong === 'mo' && g.ghi.length === 1 && g.ghi[0].method === 'POST' && g.ghi[0].duong === 'repos/o/r/issues' && g.ghi[0].than.title === TIEU_DE && g.ghi[0].than.body.includes('FAIL ca x'), g.ghi);
  kiem('vỏ: hỏi PR của đúng nhánh cầu, lịch sử của đúng nhánh main', g.goi.some((x) => x.includes('/pulls?') && x.includes(`head=o:${NHANH_CAU}`)) && g.goi.some((x) => x.includes('/runs?') && x.includes('branch=main')), g.goi);
  const g2 = ghGia({ luot: [luot(9, 'failure', 20), luot(8, 'success', 26)], the: [{ number: 5, title: TIEU_DE, user: BOT }] });
  await chayGia(g2);
  kiem('vỏ: đã có thẻ → chỉ PATCH thân thẻ đó', g2.ghi.length === 1 && g2.ghi[0].method === 'PATCH' && g2.ghi[0].duong === 'repos/o/r/issues/5' && g2.ghi[0].than.state === undefined, g2.ghi);
  const g3 = ghGia({ luot: [luot(9, 'failure', 20)], the: [{ number: 5, title: TIEU_DE, user: BOT }] });
  await chayGia(g3, { ketQuaJob: 'success' });
  kiem('vỏ: hết tắc → bình luận rồi đóng thẻ', g3.ghi.length === 2 && g3.ghi[0].duong.endsWith('/issues/5/comments') && g3.ghi[1].than.state === 'closed', g3.ghi);
  const g4 = ghGia({ luot: [luot(9, 'success', 5)], pr: [{ number: 3179, created_at: truoc(162) }] });
  const kq4 = await chayGia(g4, { ketQuaJob: 'success' });
  kiem('vỏ: cầu xanh nhưng PR treo 162 giờ → mở thẻ, không chép dòng log', kq4.hanhDong === 'mo' && !g4.ghi[0].than.body.includes('FAIL ca x'), g4.ghi);
  const g5 = ghGia({ luot: [luot(9, 'failure', 20), luot(8, 'success', 26)] });
  const kq5 = await chayGia(g5, { kho: true });
  kiem('vỏ chạy khô: ra quyết định mo mà không ghi gì', kq5.hanhDong === 'mo' && g5.ghi.length === 0);
  const g6 = ghGia({ luot: [luot(9, 'failure', 99)] });
  const kq6 = await chayGia(g6, { ref: 'refs/heads/thu' });
  kiem('vỏ: chạy tay từ nhánh khác main → không đụng thẻ', kq6.hanhDong === 'khong' && g6.ghi.length === 0);
  const muoi = Array.from({ length: 100 }, (_, i) => luot(200 - i, 'failure', i + 1));
  const g7 = ghGia({ luot: muoi });
  await chayGia(g7, { idLuot: 999 });
  kiem('vỏ: 100 lượt gần nhất không có lượt xanh → hỏi riêng lượt xanh cuối', g7.goi.some((x) => x.includes('status=success')), g7.goi);
  let nem = false; try { await chayGia(ghGia({ hong: '/issues?' })); } catch { nem = true; }
  kiem('vỏ: GitHub lỗi khi tìm thẻ → ném lỗi, không mở thẻ mù', nem);
}

// ── 5. Cấu hình workflow ─────────────────────────────────────────────────────────────────────────
const docWf = (t) => fs.readFileSync(path.join(GOC, '.github/workflows', t), 'utf8');
const cau = docWf('plhq-sync.yml'); const testAll = docWf('test-all.yml'); const bench = docWf('accuracy-regression.yml'); const phamVi = docWf('pham-vi-the.yml');
/** Mọi đoạn `run` (một dòng hoặc khối `|`), đã bỏ thụt lề. */
function cacRun(yml) {
  const d = yml.split('\n'); const ra = [];
  for (let i = 0; i < d.length; i += 1) {
    const m = /^(\s*(?:- )?)run:\s?(.*)$/.exec(d[i]); if (!m) continue;
    if (!/^[|>]/.test(m[2])) { ra.push(m[2]); continue; }
    const goc = m[1].length; const khoi = [];
    for (i += 1; i < d.length && (d[i].trim() === '' || /^\s*/.exec(d[i])[0].length > goc); i += 1) khoi.push(d[i]);
    i -= 1;
    const le = Math.min(...khoi.filter((x) => x.trim()).map((x) => /^\s*/.exec(x)[0].length));
    ra.push(khoi.map((x) => x.slice(le)).join('\n'));
  }
  return ra;
}
/** Văn bản của bước mang tên `ten`. */
const buoc = (yml, ten) => { const i = yml.indexOf(`- name: ${ten}`); if (i < 0) return ''; const s = yml.slice(i); const k = s.slice(1).search(/\n {6}- |\n {2}\S/); return k < 0 ? s : s.slice(0, k + 1); };
const runCua = (yml, ten) => cacRun(buoc(yml, ten))[0] || '';
const khoiJob = (yml, ten) => { const m = new RegExp(`\\n  ${ten}:\\n([\\s\\S]*?)(?=\\n  \\S|$)`).exec(yml); return m ? m[1] : ''; };

for (const [t, y] of [['test-all.yml', testAll], ['accuracy-regression.yml', bench], ['pham-vi-the.yml', phamVi]]) kiem(`${t}: gọi được bằng workflow_dispatch`, /^ {2}workflow_dispatch:/m.test(y));
kiem('pham-vi-the.yml: dispatch bắt buộc có so_pr', /workflow_dispatch:\s*\n\s*inputs:\s*\n\s*so_pr:[\s\S]{0,200}?required: true/.test(phamVi));
kiem('pham-vi-the.yml: chỉ checkout main, không giữ khoá, không chạy mã PR', /ref: main\n/.test(phamVi) && /persist-credentials: false/.test(phamVi) && (phamVi.match(/actions\/checkout@/g) || []).length === 1);
const quyenCau = /\npermissions:\n((?: {2}.*\n)+)/.exec(cau)?.[1] || '';
kiem('plhq-sync.yml: đủ quyền kích workflow và ghi thẻ', /actions: write/.test(quyenCau) && /issues: write/.test(quyenCau) && /contents: write/.test(quyenCau) && /pull-requests: write/.test(quyenCau), quyenCau);
const bBao = buoc(cau, 'Báo động khi cầu tắc');
kiem('bước báo động: if always(), lỗi của nó không đổi kết quả job, là bước cuối', /if: always\(\)/.test(bBao) && /continue-on-error: true/.test(bBao) && cau.trimEnd().endsWith(bBao.trimEnd()) && bBao.includes('scripts/bao-dong-cau-plhq.mjs'), bBao);
kiem('bước báo động nhận kết quả job qua env', /KET_QUA_JOB: \$\{\{ job\.status \}\}/.test(bBao));
kiem('plhq-sync.yml: không bật auto-merge, không gộp vượt cổng', !/--auto\b|--admin\b/.test(cau));
kiem('plhq-sync.yml: chỉ thử gộp đúng commit vừa đẩy, trước khi kích cổng', (cau.match(/gh pr merge/g) || []).length === 1 && /gh pr merge "\$NUM" .*--match-head-commit "\$\(git rev-parse HEAD\)"/.test(cau) && cau.indexOf('gh pr merge') < cau.indexOf('gh workflow run'));
for (const [t, y] of [['plhq-sync.yml', cau], ['pham-vi-the.yml', phamVi], ['accuracy-regression.yml', bench], ['test-all.yml', testAll]]) {
  const xau = cacRun(y).flatMap((r) => r.match(/\$\{\{[^}]*\}\}/g) || []).filter((x) => !/^\$\{\{ matrix\.shard \}\}$/.test(x));
  kiem(`${t}: đoạn run không nội suy \${{ }} từ bên ngoài`, cacRun(y).length > 0 && xau.length === 0, xau);
}
for (const [t, y, job, nguCanh] of [['test-all.yml', testAll, 'bao-test', 'test'], ['accuracy-regression.yml', bench, 'bao-bench', 'bench'], ['pham-vi-the.yml', phamVi, 'bao-pham-vi', 'pham-vi']]) {
  const k = khoiJob(y, job);
  kiem(`${t}: job ${job} chỉ chạy khi dispatch trên nhánh cầu, kể cả khi job chính đỏ`, k.includes("github.event_name == 'workflow_dispatch'") && k.includes(`github.ref == 'refs/heads/${NHANH_CAU}'`) && /if: \$\{\{ always\(\) &&/.test(k) && k.includes(`needs: [${nguCanh}]`), k);
  kiem(`${t}: quyền ghi trạng thái chỉ nằm ở job ${job}, job đó không checkout`, /permissions:\n\s+statuses: write/.test(k) && !k.includes('checkout') && (y.match(/statuses: write/g) || []).length === 1);
}

// ── 6. Chạy thật các đoạn run với lệnh giả ───────────────────────────────────────────────────────
const TAM = fs.mkdtempSync(path.join(os.tmpdir(), 'cau-plhq-'));
process.on('exit', () => fs.rmSync(TAM, { recursive: true, force: true }));
let dem = 0;
/** Chạy như runner: bash -e. `gia` = { tenLenh: thân bash }. Trả { ma, goi: dòng lệnh đã gọi, ra }. */
function bash(doan, gia, env = {}) {
  const thu = path.join(TAM, String(dem += 1)); const bin = path.join(thu, 'bin'); fs.mkdirSync(bin, { recursive: true });
  const ghi = path.join(thu, 'goi.txt'); fs.writeFileSync(ghi, ''); fs.writeFileSync(path.join(thu, 'output'), '');
  for (const [ten, than] of Object.entries(gia)) fs.writeFileSync(path.join(bin, ten), `#!/bin/bash\nprintf '%s' "${ten}" >> "$GHI"; for a in "$@"; do printf ' [%s]' "$a" >> "$GHI"; done; echo >> "$GHI"\n${than}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(thu, 'doan.sh'), doan);
  const r = spawnSync('bash', ['-e', path.join(thu, 'doan.sh')], { cwd: thu, encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, HOME: thu, GHI: ghi, RUNNER_TEMP: thu, GITHUB_OUTPUT: path.join(thu, 'output'), ...env } });
  return { ma: r.status, goi: fs.readFileSync(ghi, 'utf8').trim().split('\n').filter(Boolean), ra: r.stdout + r.stderr, thu };
}
{
  const doan = runCua(cau, 'Toàn bộ test');
  const r = bash(doan, { npm: 'if [ "$1" = test ]; then echo "FAIL ca hỏng"; exit 1; fi' });
  kiem('bước test: npm test đỏ thì bước vẫn đỏ dù qua tee, và log giữ được dòng FAIL', r.ma !== 0 && fs.readFileSync(path.join(r.thu, 'npm-test.log'), 'utf8').includes('FAIL ca hỏng'), r);
  kiem('bước test: npm ci hỏng thì đỏ, không chạy tiếp test', (() => { const x = bash(doan, { npm: '[ "$1" = ci ] && exit 1; exit 0' }); return x.ma !== 0 && !x.goi.some((g) => g.includes('[test]')); })());
  kiem('bước test: xanh thì xanh', bash(doan, { npm: 'exit 0' }).ma === 0);
}
{
  const doan = runCua(cau, 'Kích cổng bắt buộc cho PR đồng bộ');
  const r = bash(doan, { gh: 'exit 0' }, { SO_PR: '3179' });
  kiem('kích cổng: đủ ba workflow, đúng nhánh, pham-vi kèm số PR', r.ma === 0 && r.goi.length === 3 && ['test-all.yml', 'accuracy-regression.yml', 'pham-vi-the.yml'].every((t) => r.goi.some((g) => g.includes(`[${t}] [--ref] [${NHANH_CAU}]`))) && r.goi.some((g) => g.includes('[pham-vi-the.yml]') && g.includes('[so_pr=3179]')), r);
  const h = bash(doan, { gh: '[ "$3" = test-all.yml ] && exit 1; exit 0' }, { SO_PR: '3179' });
  kiem('kích cổng: một lệnh hỏng thì vẫn kích các cổng còn lại rồi mới báo đỏ', h.ma !== 0 && h.goi.length === 3, h);
  kiem('kích cổng chỉ chạy khi có PR vừa đẩy', /if: steps\.pr\.outputs\.so_pr != ''/.test(buoc(cau, 'Kích cổng bắt buộc cho PR đồng bộ')));
}
{
  const doan = runCua(phamVi, 'Kiểm phạm vi');
  const SHA = 'a'.repeat(40);
  const gh = (pr) => `case "$*" in *"/files"*) echo lib/a.js;; *) cat <<'JSON'\n${JSON.stringify(pr)}\nJSON\n;; esac`;
  const prDung = { title: 'x $(touch hong) `touch hong` [M-01]', state: 'open', head: { sha: SHA, ref: NHANH_CAU, repo: { full_name: 'o/r' } } };
  const env = { SU_KIEN: 'workflow_dispatch', KHO: 'o/r', SO: '3179', TIEU_DE: '', NHANH: '', GITHUB_SHA: SHA };
  const r = bash(doan, { gh: gh(prDung), node: 'cat > nhan.txt' }, env);
  const goiNode = r.goi.find((g) => g.startsWith('node ')) || '';
  kiem('pham-vi dispatch: lấy tiêu đề + nhánh qua API, đưa danh sách tệp vào bộ kiểm', r.ma === 0 && goiNode.includes(`[${prDung.title}] [${NHANH_CAU}]`) && fs.readFileSync(path.join(r.thu, 'nhan.txt'), 'utf8').includes('lib/a.js'), r);
  kiem('pham-vi dispatch: tiêu đề PR không bao giờ được chạy như lệnh', !fs.existsSync(path.join(r.thu, 'hong')));
  for (const so of ['', 'abc', '1;id', '../1', '0', '12 3']) { const x = bash(doan, { gh: gh(prDung), node: 'exit 0' }, { ...env, SO: so }); kiem(`pham-vi dispatch: so_pr «${so}» bị từ chối trước khi gọi API`, x.ma !== 0 && x.goi.length === 0, x); }
  const lech = bash(doan, { gh: gh({ ...prDung, head: { ...prDung.head, sha: 'b'.repeat(40) } }), node: 'exit 0' }, env);
  kiem('pham-vi dispatch: số PR không ứng với commit đang chạy → đỏ (không mượn PR khác lấy dấu xanh)', lech.ma !== 0 && !lech.goi.some((g) => g.startsWith('node ')), lech);
  const pr = bash(doan, { gh: 'echo lib/a.js', node: 'exit 0' }, { ...env, SU_KIEN: 'pull_request_target', TIEU_DE: 'fix: y', NHANH: 'fix/y' });
  kiem('pham-vi theo PR: hành vi cũ, chỉ gọi API lấy tệp', pr.ma === 0 && pr.goi.length === 2 && pr.goi.some((g) => g.includes('[fix: y] [fix/y]')), pr);
  kiem('pham-vi: bộ kiểm đỏ thì bước đỏ', bash(doan, { gh: 'echo lib/a.js', node: 'exit 1' }, { ...env, SU_KIEN: 'pull_request_target' }).ma !== 0);
  kiem('pham-vi: API lỗi khi lấy tệp thì đỏ', bash(doan, { gh: 'exit 1', node: 'exit 0' }, { ...env, SU_KIEN: 'pull_request_target' }).ma !== 0);
}
for (const [t, y, job, nguCanh] of [['test-all.yml', testAll, 'bao-test', 'test'], ['accuracy-regression.yml', bench, 'bao-bench', 'bench'], ['pham-vi-the.yml', phamVi, 'bao-pham-vi', 'pham-vi']]) {
  const doan = cacRun(khoiJob(y, job))[0] || 'exit 9';
  const env = { KHO: 'o/r', GITHUB_SHA: 'c'.repeat(40), LUOT: 'https://x/runs/1' };
  const xanh = bash(doan, { gh: 'exit 0' }, { ...env, KET_QUA: 'success' });
  kiem(`${job}: xanh → trạng thái ${nguCanh}=success đúng commit`, xanh.ma === 0 && xanh.goi.length === 1 && xanh.goi[0].includes(`[repos/o/r/statuses/${env.GITHUB_SHA}]`) && xanh.goi[0].includes('[state=success]') && xanh.goi[0].includes(`[context=${nguCanh}]`), xanh);
  for (const kq of ['failure', 'cancelled', 'skipped', '']) { const x = bash(doan, { gh: 'exit 0' }, { ...env, KET_QUA: kq }); kiem(`${t} ${job}: «${kq}» không bao giờ thành success`, x.goi.length === 1 && x.goi[0].includes('[state=failure]'), x); }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
