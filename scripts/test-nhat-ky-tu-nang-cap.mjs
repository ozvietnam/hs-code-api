#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-nhat-ky-tu-nang-cap.mjs — Kiểm thử tách phiếu tự nâng cấp & chống sửa tay `nhat-ky.md` (#1922):
 *   1. Kiểm trực tiếp kho thật: `docs/tu-nang-cap/phieu/` và `docs/tu-nang-cap/nhat-ky.md` hợp lệ, 0 sửa tay.
 *   2. Ca QT làm tay (trên kho git tạm): hai nhánh A và B, mỗi nhánh thêm 1 phiếu vào `docs/tu-nang-cap/phieu/`;
 *      `git merge` A vào B ra `0` xung đột; phép kiểm xanh cả trước và sau khi chạy `--ghi`.
 *   3. Ca ngược bắt buộc: sửa tay `nhat-ky.md` (thêm dòng, sửa chữ, xoá dấu đầu tệp, hoặc giả mạo cả `vanTayBang`
 *      cho dòng không có phiếu thật trong `phieu/`) đều bị đánh ĐỎ ngay.
 *   4. Ca ngược khuôn phiếu: tên tệp sai mẫu hoặc thiếu trường bắt buộc hoặc gốc quy trình lạ bị đánh ĐỎ ngay.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  GOC,
  THU_MUC_PHIEU_MAC_DINH,
  TEP_NHAT_KY_MAC_DINH,
  sha256Chuoi,
  dinhDangTepPhieu,
  docTatCaPhieu,
  ghiNhatKyTuPhieu,
  kiemNhatKyTuNangCap,
  trichDongDuLieuBangTuNhatKy,
} from './dung-nhat-ky-tu-nang-cap.mjs';
import { kiemPhamVi, trungSoHuu } from './kiem-pham-vi-the.mjs';

let passed = 0;
let failed = 0;

function runCase(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    failed += 1;
  }
}

runCase('kho thật docs/tu-nang-cap/phieu/ và nhat-ky.md hợp lệ, khớp số phiếu và 0 sửa tay', () => {
  const kq = kiemNhatKyTuNangCap({
    thuMucPhieu: THU_MUC_PHIEU_MAC_DINH,
    tepNhatKy: TEP_NHAT_KY_MAC_DINH,
  });
  assert.equal(kq.ok, true, kq.loi.join('; '));
  assert.ok(kq.soPhieuThuMuc >= 17, `Kỳ vọng >= 17 phiếu, nhận ${kq.soPhieuThuMuc}`);
  assert.ok(kq.soDongBang >= 17, `Kỳ vọng >= 17 dòng bảng, nhận ${kq.soDongBang}`);
});

runCase('ca QT làm tay: hai nhánh A và B mỗi nhánh thêm một phiếu -> git merge ra 0 xung đột, kiểm xanh trước và sau --ghi', () => {
  const tmpGit = fs.mkdtempSync(path.join(os.tmpdir(), 'nhat-ky-git-ab-'));
  const git = (...args) => {
    const r = spawnSync('git', args, {
      cwd: tmpGit,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Test',
        GIT_AUTHOR_EMAIL: 'test@example.com',
        GIT_COMMITTER_NAME: 'Test',
        GIT_COMMITTER_EMAIL: 'test@example.com',
      },
    });
    return r;
  };

  try {
    assert.equal(git('init', '-b', 'main').status, 0);
    const phieuDir = path.join(tmpGit, 'docs', 'tu-nang-cap', 'phieu');
    const nhatKyPath = path.join(tmpGit, 'docs', 'tu-nang-cap', 'nhat-ky.md');
    fs.mkdirSync(phieuDir, { recursive: true });

    fs.writeFileSync(
      path.join(phieuDir, '2026-11-28-agy-phieu-goc.md'),
      dinhDangTepPhieu({
        thuTuLichSu: 1,
        ngay: '28/11/2026',
        tho: '`agy`',
        thePr: '`#1922`',
        moHinh: '`gemini-4-hydrogen-tiered-xhigh`',
        loi: 'Phiếu gốc khởi tạo kho thử.',
        luatViPham: 'Luật thử nghiệm',
        gocQuyTrinh: '`skill thiếu`',
        daNangCapGi: 'Khởi tạo thư mục phiếu.',
        lanThuMay: '1',
      }),
      'utf8',
    );
    ghiNhatKyTuPhieu({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    assert.equal(git('add', '-A').status, 0);
    assert.equal(git('commit', '-m', 'init main').status, 0);

    // Đối chứng cách cũ: nếu hai nhánh cùng nối dòng vào cuối nhat-ky.md thì đúng phép thử này ra 1 xung đột
    assert.equal(git('checkout', '-b', 'cu-a', 'main').status, 0);
    fs.appendFileSync(nhatKyPath, '| 29/11/2026 | `agy` | `#2601` | `pro` | Cũ A. | Luật 5 | `skill thiếu` | Cũ A. | 1 |\n');
    assert.equal(git('commit', '-am', 'old append A').status, 0);
    assert.equal(git('checkout', '-b', 'cu-b', 'main').status, 0);
    fs.appendFileSync(nhatKyPath, '| 29/11/2026 | `gpu-agy` | `#2602` | `pro` | Cũ B. | Luật 5 | `skill thiếu` | Cũ B. | 1 |\n');
    assert.equal(git('commit', '-am', 'old append B').status, 0);
    const rMergeCu = git('merge', '--no-edit', 'cu-a');
    assert.notEqual(rMergeCu.status, 0, 'Cách cũ nối cuối nhat-ky.md phải bị xung đột');
    assert.equal(git('diff', '--name-only', '--diff-filter=U').stdout.trim().split(/\r?\n/).filter(Boolean).length, 1);
    assert.equal(git('merge', '--abort').status, 0);
    assert.equal(git('checkout', 'main').status, 0);

    // Nhánh A thêm 1 phiếu (không chạm nhat-ky.md)
    assert.equal(git('checkout', '-b', 'nhanh-a').status, 0);
    fs.writeFileSync(
      path.join(phieuDir, '2026-11-29-agy-phieu-nhanh-a.md'),
      dinhDangTepPhieu({
        ngay: '29/11/2026',
        tho: '`agy`',
        thePr: '`#2601`',
        moHinh: '`gemini-4-hydrogen-tiered-xhigh`',
        loi: 'Lỗi thử nghiệm trên nhánh A.',
        luatViPham: 'Luật 5 (`#1922`)',
        gocQuyTrinh: '`skill thiếu`',
        daNangCapGi: 'Thêm kiểm máy trên nhánh A.',
        lanThuMay: '1',
      }),
      'utf8',
    );
    assert.equal(kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath }).ok, true);
    assert.equal(git('add', '-A').status, 0);
    assert.equal(git('commit', '-m', 'add phieu A').status, 0);

    // Nhánh B tách từ main, thêm 1 phiếu khác (không chạm nhat-ky.md)
    assert.equal(git('checkout', 'main').status, 0);
    assert.equal(git('checkout', '-b', 'nhanh-b').status, 0);
    fs.writeFileSync(
      path.join(phieuDir, '2026-11-29-gpu-agy-phieu-nhanh-b.md'),
      dinhDangTepPhieu({
        ngay: '29/11/2026',
        tho: '`gpu-agy`',
        thePr: '`#2602`',
        moHinh: '`gemini-4-neon-high`',
        loi: 'Lỗi thử nghiệm trên nhánh B.',
        luatViPham: 'Luật 5 (`#1922`)',
        gocQuyTrinh: '`có luật nhưng không chạy kiểm`',
        daNangCapGi: 'Thêm kiểm máy trên nhánh B.',
        lanThuMay: '1',
      }),
      'utf8',
    );
    assert.equal(kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath }).ok, true);
    assert.equal(git('add', '-A').status, 0);
    assert.equal(git('commit', '-m', 'add phieu B').status, 0);

    // Gộp A vào B -> BẮT BUỘC 0 xung đột!
    const rMerge = git('merge', '--no-edit', 'nhanh-a');
    assert.equal(rMerge.status, 0, `Gộp A vào B bị xung đột:\n${rMerge.stdout}\n${rMerge.stderr}`);
    assert.equal(git('diff', '--name-only', '--diff-filter=U').stdout.trim(), '');

    // Kiểm ngay sau gộp (chưa chạy --ghi) vẫn xanh và nhận đủ 3 phiếu
    const kqSauGop = kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    assert.equal(kqSauGop.ok, true, kqSauGop.loi.join('; '));
    assert.equal(kqSauGop.soPhieuThuMuc, 3);

    // Chạy kịch bản dựng lại nhat-ky.md -> lên đủ 3 dòng bảng và kiểm khớp 100%
    ghiNhatKyTuPhieu({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    const kqDayDu = kiemNhatKyTuNangCap({
      thuMucPhieu: phieuDir,
      tepNhatKy: nhatKyPath,
      batBuocKhopHetPhieu: true,
    });
    assert.equal(kqDayDu.ok, true, kqDayDu.loi.join('; '));
    assert.equal(kqDayDu.soDongBang, 3);
  } finally {
    fs.rmSync(tmpGit, { recursive: true, force: true });
  }
});

runCase('ca ngược (#1922): sửa tay nhat-ky.md (thêm dòng, sửa chữ hoặc giả mạo vanTayBang) đều bị đánh đỏ ngay', () => {
  const tmpNeg = fs.mkdtempSync(path.join(os.tmpdir(), 'nhat-ky-neg-'));
  try {
    const phieuDir = path.join(tmpNeg, 'phieu');
    const nhatKyPath = path.join(tmpNeg, 'nhat-ky.md');
    fs.mkdirSync(phieuDir, { recursive: true });
    for (const f of fs.readdirSync(THU_MUC_PHIEU_MAC_DINH)) {
      fs.copyFileSync(path.join(THU_MUC_PHIEU_MAC_DINH, f), path.join(phieuDir, f));
    }
    ghiNhatKyTuPhieu({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    const banChuan = fs.readFileSync(nhatKyPath, 'utf8');

    // 1. Sửa tay nối thêm 1 dòng vào cuối nhat-ky.md -> ĐỎ
    fs.writeFileSync(
      nhatKyPath,
      `${banChuan}| 29/11/2026 | \`agy\` | \`#9999\` | \`pro\` | Dòng sửa tay. | Luật 5 | \`skill thiếu\` | Sửa tay. | 1 |\n`,
      'utf8',
    );
    const kqThemTay = kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    assert.equal(kqThemTay.ok, false);
    assert.ok(kqThemTay.loi.some((l) => l.includes('sửa tay') || l.includes('soPhieu')));

    // 2. Sửa tay 1 chữ trong phần thân nhat-ky.md -> ĐỎ
    fs.writeFileSync(nhatKyPath, banChuan.replace('Quy trình 4 bước', 'Quy trình 5 bước'), 'utf8');
    const kqSuaChu = kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    assert.equal(kqSuaChu.ok, false);

    // 3. Kể cả cố tình tính lại vanTayBang sau khi chèn dòng không có tệp trong phieu/ -> VẪN ĐỎ
    const nl = banChuan.indexOf('\n');
    const thanGia = `${banChuan.slice(nl + 1)}| 29/11/2026 | \`agy\` | \`#9999\` | \`pro\` | Giả mạo. | Luật 5 | \`skill thiếu\` | Giả mạo. | 1 |\n`;
    const soDongGia = trichDongDuLieuBangTuNhatKy(thanGia).length;
    const dauGia = `<!-- DO-MAY-DUNG-TU-PHIEU: khong-sua-tay | soPhieu=${soDongGia} | vanTayBang=${sha256Chuoi(thanGia)} -->`;
    fs.writeFileSync(nhatKyPath, `${dauGia}\n${thanGia}`, 'utf8');
    const kqGiaMao = kiemNhatKyTuNangCap({ thuMucPhieu: phieuDir, tepNhatKy: nhatKyPath });
    assert.equal(kqGiaMao.ok, false);
    assert.ok(kqGiaMao.loi.some((l) => l.includes('không khớp bất kỳ tệp phiếu nào')));

    // 4. CLI thoát khác 0 khi nhat-ky.md bị sửa tay
    const rCli = spawnSync(
      process.execPath,
      [path.join(GOC, 'scripts', 'dung-nhat-ky-tu-nang-cap.mjs'), '--kiem', '--thu-muc-phieu', phieuDir, '--tep-nhat-ky', nhatKyPath],
      { encoding: 'utf8' },
    );
    assert.notEqual(rCli.status, 0);
  } finally {
    fs.rmSync(tmpNeg, { recursive: true, force: true });
  }
});

runCase('ca ngược khuôn tệp phiếu: sai tên tệp, thiếu trường hoặc gốc quy trình lạ bị đánh đỏ', () => {
  const tmpBad = fs.mkdtempSync(path.join(os.tmpdir(), 'nhat-ky-bad-phieu-'));
  try {
    fs.writeFileSync(path.join(tmpBad, 'sai_ten.md'), '# Phiếu\n- **Ngày:** 29/11/2026\n', 'utf8');
    fs.writeFileSync(
      path.join(tmpBad, '2026-11-29-agy-goc-la.md'),
      dinhDangTepPhieu({
        ngay: '29/11/2026',
        tho: '`agy`',
        thePr: '`#1`',
        moHinh: '`gemini-4-argon-high`',
        loi: 'Lỗi.',
        luatViPham: 'Luật.',
        gocQuyTrinh: '`gốc tự bịa`',
        daNangCapGi: 'Nâng cấp.',
        lanThuMay: '1',
      }),
      'utf8',
    );
    const { loi } = docTatCaPhieu(tmpBad);
    assert.ok(loi.some((e) => e.includes('sai_ten.md')));
    assert.ok(loi.some((e) => e.includes('Gốc quy trình')));
  } finally {
    fs.rmSync(tmpBad, { recursive: true, force: true });
  }
});

runCase('cổng phạm vi phan-cong.json (#2556): PR [M-83] đụng nhat-ky.md bị đánh đỏ, chỉ thêm tệp phieu/*.md thì xanh', () => {
  const pc = JSON.parse(fs.readFileSync(path.join(GOC, 'docs', 'mong', 'phan-cong.json'), 'utf8'));
  assert.deepEqual(trungSoHuu(pc), []);

  const kqDoNhatKy = kiemPhamVi({
    tieuDe: '[M-83] Đi bảng V1.5',
    nhanh: '5060-agy/m-83-di-bang-v1-5',
    tep: ['docs/tu-nang-cap/nhat-ky.md'],
    phanCong: pc,
  });
  assert.equal(kqDoNhatKy.ok, false, 'PR [M-83] đụng nhat-ky.md bắt buộc bị cổng pham-vi chặn đỏ');
  assert.deepEqual(kqDoNhatKy.ngoai, ['docs/tu-nang-cap/nhat-ky.md']);

  const kqDoScript = kiemPhamVi({
    tieuDe: '[M-83] Đi bảng V1.5',
    nhanh: '5060-agy/m-83-di-bang-v1-5',
    tep: ['scripts/dung-nhat-ky-tu-nang-cap.mjs'],
    phanCong: pc,
  });
  assert.equal(kqDoScript.ok, false);

  const kqXanhPhieu = kiemPhamVi({
    tieuDe: '[M-83] Đi bảng V1.5',
    nhanh: '5060-agy/m-83-di-bang-v1-5',
    tep: ['docs/tu-nang-cap/phieu/2026-11-29-5060-agy-test.md', 'docs/tu-nang-cap/nang-luc-doi.md'],
    phanCong: pc,
  });
  assert.equal(kqXanhPhieu.ok, true);

  const kqXanhM01 = kiemPhamVi({
    tieuDe: '[M-01] Dựng bảng nhat-ky.md Chủ nhật',
    nhanh: 'mong/m-01-nhat-ky',
    tep: ['docs/tu-nang-cap/nhat-ky.md', 'scripts/dung-nhat-ky-tu-nang-cap.mjs'],
    phanCong: pc,
  });
  assert.equal(kqXanhM01.ok, true);
});

console.log(`\ntest-nhat-ky-tu-nang-cap: ${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
