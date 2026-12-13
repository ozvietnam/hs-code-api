#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-2994-thuc-the-khop-nguon.mjs — Cổng vĩnh viễn cho #2994 và #2995 Hạng mục 4:
 *   1. data/notes.json đủ 94 khóa chương, chép nguyên văn Ch.52 và Ch.98 từ luật gốc, không bịa 50/53/77/81.
 *   2. scripts/tri-thuc/duc-ten-tb-tchq.mjs có CHUONG_HOAN rỗng, --kiem thoát 0, đủ 6 tệp ten-tb-tchq-{23,39,71,85,87,96}.jsonl không rỗng.
 *   3. Dựng lại toàn bộ 97/97 chương thực thể qua --thu-muc-ra <tmpDir> --khong-e5 khớp từng byte với data/thuc-the/<ch>.jsonl,
 *      và tuyệt đối không chạm vào data/thuc-the/39.e5.json của kho.
 *   4. data/thuc-the/39.e5.json khớp 1-1 ngoại tuyến với data/thuc-the/39.jsonl (tập ID, mảng ten, chiều 384 số hữu hạn).
 * Tất định, không mạng, không gọi LLM, không ghi đè tệp kho.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHUONG_HOAN } from './tri-thuc/duc-ten-tb-tchq.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { layChuong } = require('../lib/chu-giai-goc.js');

let dat = 0;
let truot = 0;
function ca(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    dat += 1;
    console.log(`PASS ${ten}`);
  } else {
    truot += 1;
    const msg = chiTiet ? ` — ${(typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet)).slice(0, 400)}` : '';
    console.log(`FAIL ${ten}${msg}`);
  }
}

function sha256File(tep) {
  return crypto.createHash('sha256').update(fs.readFileSync(tep)).digest('hex');
}

function chayConAsync(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: GOC, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { err += c; });
    child.on('error', (e) => resolve({ status: -1, stdout: out, stderr: `${err}\n${e.message}` }));
    child.on('close', (code) => resolve({ status: code ?? -1, stdout: out, stderr: err }));
  });
}

// ── Nhóm 1: data/notes.json (#2995 Hạng mục 4) ─────────────────────────────────────────────────
{
  const notes = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'notes.json'), 'utf8'));
  const khoa = Object.keys(notes);
  ca('notes.json: có đúng 94 khóa chương', khoa.length === 94, `thực tế=${khoa.length}`);

  const c52 = layChuong('52');
  ca(
    'notes.json["52"]: khớp nguyên văn layChuong("52").legal',
    Boolean(c52 && c52.legal && notes['52'] === c52.legal),
    { co52: '52' in notes, lenNotes: notes['52']?.length, lenLuat: c52?.legal?.length },
  );

  const c98 = layChuong('98');
  ca(
    'notes.json["98"]: khớp nguyên văn layChuong("98").legal',
    Boolean(c98 && c98.legal && notes['98'] === c98.legal),
    { co98: '98' in notes, lenNotes: notes['98']?.length, lenLuat: c98?.legal?.length },
  );

  const chuongKhongCo = ['50', '53', '77', '81'];
  const biBia = chuongKhongCo.filter((k) => k in notes);
  ca(
    'notes.json: giữ vắng mặt 4 chương không có chú giải chương (50, 53, 77, 81)',
    biBia.length === 0,
    biBia,
  );
}

// ── Nhóm 2: duc-ten-tb-tchq.mjs (#2994) ────────────────────────────────────────────────────────
{
  ca(
    'duc-ten-tb-tchq: CHUONG_HOAN rỗng (0 chương hoãn)',
    Array.isArray(CHUONG_HOAN) && CHUONG_HOAN.length === 0,
    CHUONG_HOAN,
  );

  const rKiem = spawnSync(process.execPath, [path.join(GOC, 'scripts', 'tri-thuc', 'duc-ten-tb-tchq.mjs'), '--kiem'], {
    cwd: GOC,
    encoding: 'utf8',
  });
  ca(
    'duc-ten-tb-tchq --kiem trả EXIT=0',
    rKiem.status === 0,
    { status: rKiem.status, out: (rKiem.stdout + rKiem.stderr).trim().slice(0, 300) },
  );

  const sauChuong = ['23', '39', '71', '85', '87', '96'];
  const nguonDir = path.join(GOC, 'data', 'thuc-the', 'nguon');
  const thieuHoacRong = [];
  for (const ch of sauChuong) {
    const p = path.join(nguonDir, `ten-tb-tchq-${ch}.jsonl`);
    if (!fs.existsSync(p)) {
      thieuHoacRong.push(`${ch}: thiếu tệp`);
      continue;
    }
    const dong = fs.readFileSync(p, 'utf8').split('\n').filter((l) => l.trim());
    if (dong.length === 0) {
      thieuHoacRong.push(`${ch}: rỗng`);
      continue;
    }
    for (const l of dong) {
      try {
        const o = JSON.parse(l);
        if (!o || typeof o.ma !== 'string' || typeof o.ten !== 'string') {
          thieuHoacRong.push(`${ch}: bản ghi thiếu ma/ten`);
          break;
        }
      } catch {
        thieuHoacRong.push(`${ch}: dòng JSON hỏng`);
        break;
      }
    }
  }
  ca(
    'duc-ten-tb-tchq: đủ 6 tệp ten-tb-tchq-{23,39,71,85,87,96}.jsonl hợp lệ và không rỗng',
    thieuHoacRong.length === 0,
    thieuHoacRong,
  );
}

// ── Nhóm 3: 97/97 chương thực thể dựng lại khớp từng byte + không đụng 39.e5.json ──────────────
{
  const thucTheDir = path.join(GOC, 'data', 'thuc-the');
  const tepE5Kho = path.join(thucTheDir, '39.e5.json');
  const statE5Truoc = fs.statSync(tepE5Kho);
  const shaE5Truoc = sha256File(tepE5Kho);

  const dsChuong = fs.readdirSync(thucTheDir)
    .filter((f) => /^\d{2}\.jsonl$/.test(f))
    .map((f) => f.slice(0, 2))
    .sort();
  ca('kho thực thể có đúng 97 tệp chương (01..76 và 78..98)', dsChuong.length === 97 && !dsChuong.includes('77'), `thực tế=${dsChuong.length}`);

  const dungScript = path.join(GOC, 'scripts', 'tri-thuc', 'dung-thuc-the.mjs');

  // Ca ngược CLI: truyền --thu-muc-ra thiếu đường dẫn phải thoát khác 0
  const rThieuDir1 = spawnSync(process.execPath, [dungScript, '--chuong', '01', '--khong-e5', '--thu-muc-ra'], {
    cwd: GOC,
    encoding: 'utf8',
  });
  const rThieuDir2 = spawnSync(process.execPath, [dungScript, '--chuong', '01', '--thu-muc-ra=', '--khong-e5'], {
    cwd: GOC,
    encoding: 'utf8',
  });
  ca(
    'dung-thuc-the: --thu-muc-ra thiếu đường dẫn thoát mã lỗi khác 0',
    rThieuDir1.status !== 0 && rThieuDir2.status !== 0,
    { s1: rThieuDir1.status, s2: rThieuDir2.status },
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-2994-thuc-the-'));
  try {
    const concurrency = Math.max(1, Math.min(6, os.cpus().length));
    let viTri = 0;
    const loiChay = [];
    const lechByte = [];

    async function worker() {
      while (viTri < dsChuong.length) {
        const ch = dsChuong[viTri];
        viTri += 1;
        // Xen kẽ hai dạng cờ --thu-muc-ra <dir> và --thu-muc-ra=<dir> để khóa cả hai nhánh phân tích
        const args = (Number(ch) & 1) === 0
          ? [dungScript, '--chuong', ch, '--khong-e5', `--thu-muc-ra=${tmpDir}`]
          : [dungScript, '--chuong', ch, '--khong-e5', '--thu-muc-ra', tmpDir];
        const kq = await chayConAsync(args);
        if (kq.status !== 0) {
          loiChay.push(`${ch}: exit=${kq.status} ${(kq.stderr || kq.stdout).trim().slice(0, 120)}`);
          continue;
        }
        const tepMoi = path.join(tmpDir, `${ch}.jsonl`);
        const tepKho = path.join(thucTheDir, `${ch}.jsonl`);
        if (!fs.existsSync(tepMoi)) {
          loiChay.push(`${ch}: không tạo tệp ${tepMoi}`);
          continue;
        }
        const bufMoi = fs.readFileSync(tepMoi);
        const bufKho = fs.readFileSync(tepKho);
        if (!bufKho.equals(bufMoi)) {
          lechByte.push(`${ch} (kho=${bufKho.length}B, moi=${bufMoi.length}B)`);
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    ca(
      `97/97 chương dựng qua --thu-muc-ra --khong-e5 thoát 0 (song song ${concurrency} luồng)`,
      loiChay.length === 0,
      loiChay.slice(0, 5),
    );
    ca(
      '97/97 chương khớp từng byte (Buffer.equals) với data/thuc-the/<ch>.jsonl',
      loiChay.length === 0 && lechByte.length === 0,
      lechByte.slice(0, 10),
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const statE5Sau = fs.statSync(tepE5Kho);
  const shaE5Sau = sha256File(tepE5Kho);
  ca(
    'data/thuc-the/39.e5.json giữ nguyên sha256 và mtime sau khi chạy --thu-muc-ra --khong-e5',
    shaE5Sau === shaE5Truoc && statE5Sau.mtimeMs === statE5Truoc.mtimeMs,
    { shaKhac: shaE5Sau !== shaE5Truoc, mtimeTruoc: statE5Truoc.mtimeMs, mtimeSau: statE5Sau.mtimeMs },
  );
}

// ── Nhóm 4: data/thuc-the/39.e5.json khớp 1-1 ngoại tuyến với data/thuc-the/39.jsonl ──────────
{
  const tep39 = path.join(GOC, 'data', 'thuc-the', '39.jsonl');
  const tepE5 = path.join(GOC, 'data', 'thuc-the', '39.e5.json');

  let idx = null;
  let loiJson = null;
  try {
    idx = JSON.parse(fs.readFileSync(tepE5, 'utf8'));
  } catch (e) {
    loiJson = e.message;
  }
  ca(
    '39.e5.json: JSON hợp lệ, khoa thuc-the-e5@1, chieu 384, chuong 39',
    Boolean(idx && !loiJson && idx.khoa === 'thuc-the-e5@1' && idx.chieu === 384 && idx.chuong === '39' && idx.the && typeof idx.the === 'object'),
    loiJson || (idx && { khoa: idx.khoa, chieu: idx.chieu, chuong: idx.chuong }),
  );

  const ds39 = fs.readFileSync(tep39, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

  // Dựng đúng tập tên kỳ vọng theo logic của scripts/tri-thuc/dung-chi-muc-e5.mjs
  const kyVong = new Map();
  for (const r of ds39) {
    const dsTen = [];
    for (const s of [r.ten, ...(r.tenKhac || []).map((x) => x.ten)]) {
      if (typeof s === 'string' && s.trim()) dsTen.push(s.trim());
    }
    if (dsTen.length > 0) kyVong.set(r.id, dsTen);
  }

  const the = idx?.the || {};
  const idE5 = Object.keys(the).sort();
  const idKyVong = [...kyVong.keys()].sort();
  const tapE5 = new Set(idE5);
  const tapKyVong = new Set(idKyVong);
  const thieuTrongE5 = idKyVong.filter((id) => !tapE5.has(id));
  const thuaTrongE5 = idE5.filter((id) => !tapKyVong.has(id));

  ca(
    `39.e5.json: khớp 1-1 tập ID thực thể với 39.jsonl (${idKyVong.length} ID, 0 thiếu, 0 thừa)`,
    idE5.length === idKyVong.length && thieuTrongE5.length === 0 && thuaTrongE5.length === 0,
    { idE5: idE5.length, idKyVong: idKyVong.length, thieu: thieuTrongE5.slice(0, 5), thua: thuaTrongE5.slice(0, 5) },
  );

  const loiTen = [];
  const loiVec = [];
  let tongVec = 0;
  for (const id of idKyVong) {
    const muc = the[id];
    const tenKv = kyVong.get(id);
    if (!muc || !Array.isArray(muc.ten) || !Array.isArray(muc.vec)) {
      loiTen.push(`${id}: thiếu mảng ten/vec`);
      continue;
    }
    if (muc.ten.length !== tenKv.length || muc.ten.some((t, i) => t !== tenKv[i])) {
      loiTen.push(`${id}: mảng ten lệch (e5=${muc.ten.length}, jsonl=${tenKv.length})`);
    }
    if (muc.vec.length !== muc.ten.length) {
      loiVec.push(`${id}: vec.length (${muc.vec.length}) khác ten.length (${muc.ten.length})`);
      continue;
    }
    for (let i = 0; i < muc.vec.length; i += 1) {
      const v = muc.vec[i];
      tongVec += 1;
      if (!Array.isArray(v) || v.length !== 384 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
        loiVec.push(`${id}[${i}]: vector sai chiều hoặc có giá trị không hữu hạn`);
        break;
      }
    }
  }

  ca(
    `39.e5.json: mảng ten khớp từng phần tử với 39.jsonl (${idKyVong.length} thực thể)`,
    loiTen.length === 0,
    loiTen.slice(0, 5),
  );
  ca(
    `39.e5.json: đủ ${tongVec} vector 384 chiều số hữu hạn, khớp vec.length === ten.length`,
    tongVec > 0 && loiVec.length === 0,
    loiVec.slice(0, 5),
  );
}

console.log(`\n${dat}/${dat + truot} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
