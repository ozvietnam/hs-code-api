#!/usr/bin/env node
/**
 * scripts/test-hs-pack-v2.mjs
 * Kiểm thử toàn diện bộ biên dịch & đầu đọc `hs-pack@v2` (Pha 2A — OZV-810):
 *   (a) Khớp 100 phần 100 `slice(tu, den)` trên chuỗi gốc trước `NFC` (cả kho thật lẫn ca chuỗi tổ hợp `NFD`).
 *   (b) Hai tầng `FTS5`: tìm có dấu `"động cơ"`, phân biệt `"cơ"` vs `"cỏ"` ở `fts_co_dau`,
 *       và gõ không dấu `"dong co"` tìm ra `"động cơ"` ở `fts_khong_dau` (`đ/Đ -> d`).
 *   (c) Nhóm khổng lồ `8703` (`Chương 87`) chia ra các gói `nut-bac` mà MỌI tệp đều `<= 8.192` byte
 *       kèm phân trang `<nut>__p1.json` (`trangTiep`) và ghép lại không mất bất kỳ điều kiện nào.
 *   (d) Đầu đọc `moHsPack` mở chỉ-đọc (`readOnly: true`, `PRAGMA query_only = ON`, `mmap`) mở lạnh `< 20 ms`
 *       và chặn cứng mọi lệnh `INSERT` / `UPDATE` / `DROP`.
 *   (e) Biên dịch 2 lần cùng đầu vào ở 2 thời điểm khác nhau cho ra cùng `bundle_sha256` tất định.
 *
 * Tuyệt đối chỉ sinh tệp tạm vào `os.tmpdir()` và dọn sạch hoàn toàn sau khi kiểm thử.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { buildHsPack, chiaTrangGoiNut, GOC_MAC_DINH, TRAN_GOI_BYTE } from './hs-pack/build-hs-pack.mjs';
import {
  docTrangNutBac,
  ghepCayNutBac,
  ghepGoiNutBac,
  moHsPack,
} from './hs-pack/reader-hs-pack.mjs';

const require = createRequire(import.meta.url);
const {
  KHUON_PACK,
  tinhBundleSha,
  dongGoiHsPackV2,
  moHsPackV2,
} = require('../lib/tri-thuc/hs-pack-v2.js');
const ghimToaDo = require('../lib/tri-thuc/ghim-toa-do.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_BUILD = path.join(__dirname, 'hs-pack', 'build-hs-pack.mjs');
const CLI_DONG_GOI_V2 = path.join(__dirname, 'dong-goi-hs-pack-v2.mjs');

let passed = 0;
let failed = 0;

function ca(ten, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${ten}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${ten}: ${err?.stack || err?.message || err}`);
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-pack-v2-gate-'));

try {
  const dirRun1 = path.join(tmpRoot, 'run1');
  const dirRun2 = path.join(tmpRoot, 'run2');

  // ── 1. Biên dịch qua CLI trên tập chương tiêu biểu `39,84,87` (có nhóm khổng lồ `8703` và tệp `.e5.json` ở Chương 39) ──
  const tCli0 = performance.now();
  const stdoutCli1 = execFileSync(
    process.execPath,
    [CLI_BUILD, '--ra', dirRun1, '--chuong', '39,84,87', '--built-at', '2026-12-04T00:00:01.000Z', '--json'],
    { cwd: GOC_MAC_DINH, encoding: 'utf8' },
  );
  const cliMs = performance.now() - tCli0;
  const kq1 = JSON.parse(stdoutCli1);

  ca('CLI --chuong 39,84,87 biên dịch thành công hs-pack@v2 với đầy đủ bảng và gói nut-bac', () => {
    assert.equal(kq1.schemaVersion, 'hs-pack@v2');
    assert.deepEqual(kq1.chapters, ['39', '84', '87']);
    assert.match(kq1.bundleSha256, /^[0-9a-f]{64}$/);
    assert.ok(fs.existsSync(kq1.sqlitePath), 'Tệp sqlite đầu ra phải tồn tại');
    assert.ok(kq1.sqliteBytes > 1024 * 1024, 'Ảnh chụp sqlite phải chứa dữ liệu thật');
    assert.ok(kq1.soVanBanGoc > 5000, `soVanBanGoc=${kq1.soVanBanGoc}`);
    assert.ok(kq1.soCauToaDo > 10000, `soCauToaDo=${kq1.soCauToaDo}`);
    assert.ok(kq1.soThucThe > 4000, `soThucThe=${kq1.soThucThe}`);
    assert.ok(kq1.soGoiNutBac > 2000, `soGoiNutBac=${kq1.soGoiNutBac}`);
    assert.ok(kq1.maxNutBacBytes <= TRAN_GOI_BYTE, `maxNutBacBytes=${kq1.maxNutBacBytes} vượt ${TRAN_GOI_BYTE}`);
    assert.ok(cliMs < 15000, `Thời gian chạy CLI (${cliMs.toFixed(1)} ms) quá chậm`);
  });

  // ── 2. Yêu cầu (d): Mở lạnh chỉ-đọc `< 20 ms` + `query_only = ON` chặn mọi `INSERT` / `UPDATE` / `DROP` ──
  let pack = null;
  let coldOpenMs = 0;
  ca('(d1) moHsPack mở lạnh với mmap < 20 ms và đọc đúng meta_pack hs-pack@v2', () => {
    const tOpen0 = performance.now();
    pack = moHsPack(kq1.sqlitePath);
    coldOpenMs = performance.now() - tOpen0;
    assert.ok(coldOpenMs < 20, `Thời gian mở lạnh mmap = ${coldOpenMs.toFixed(3)} ms phải < 20 ms`);

    const meta = pack.layMeta();
    assert.equal(meta.schema_version, 'hs-pack@v2');
    assert.equal(meta.bundle_sha256, kq1.bundleSha256);
    assert.equal(meta.chapters, '39,84,87');
    assert.equal(Number(pack.layPragma('query_only')?.query_only), 1);
    assert.ok(Number(pack.layPragma('mmap_size')?.mmap_size) > 0);
  });

  ca('(d2) chế độ chỉ-đọc (readOnly + query_only = ON) chặn cứng mọi lệnh INSERT, UPDATE, DROP, CREATE', () => {
    for (const sqlNguyHiem of [
      "INSERT INTO meta_pack (k, v) VALUES ('tan_cong', '1')",
      "UPDATE meta_pack SET v = 'bi_sua' WHERE k = 'schema_version'",
      'DELETE FROM meta_pack',
      'DROP TABLE meta_pack',
      'CREATE TABLE bang_la (x INT)',
    ]) {
      assert.throws(
        () => pack.thucThiSql(sqlNguyHiem),
        /readonly|read-only|write/i,
        `Câu lệnh ghi "${sqlNguyHiem}" bắt buộc phải bị chặn`,
      );
    }
    assert.equal(pack.layMeta().schema_version, 'hs-pack@v2');
  });

  // ── 3. Yêu cầu (a): Khớp 100 phần 100 `slice(tu, den)` trên chuỗi gốc trước `NFC` ──
  ca('(a1) toàn bộ 100 phần 100 câu trong cau_toa_do khớp tuyệt đối nguyen_van_goc.slice(tu, den)', () => {
    const dbVerify = new DatabaseSync(kq1.sqlitePath, { open: true, readOnly: true });
    try {
      const rows = dbVerify
        .prepare(
          `SELECT c.cau_id, c.tu, c.den, c.chu_nfc, v.nguyen_van_goc
           FROM cau_toa_do c
           JOIN van_ban_goc v ON v.nut_id = c.nut_id`,
        )
        .all();
      assert.equal(rows.length, kq1.soCauToaDo);
      let lech = 0;
      for (const r of rows) {
        const catGoc = r.nguyen_van_goc.slice(r.tu, r.den);
        if (r.tu < 0 || r.den > r.nguyen_van_goc.length || catGoc.normalize('NFC') !== r.chu_nfc) {
          lech += 1;
        }
      }
      assert.equal(lech, 0, `Có ${lech} câu lệch toạ độ slice(tu, den)`);
    } finally {
      dbVerify.close();
    }

    const mau8703 = pack.layCauGoc('bieu:8703#1');
    assert.ok(mau8703 && mau8703.khopSlice === true);
    assert.match(mau8703.nguyenVan, /chở người/i);
  });

  ca('(a2) ca chuỗi tổ hợp NFD trước NFC: giữ nguyên byte-for-byte nguyen_van_goc để slice(tu, den) không lệch toạ độ', () => {
    const fakeRepo = path.join(tmpRoot, 'nfd-repo');
    fs.mkdirSync(path.join(fakeRepo, 'data', 'luat-goc', 'cau'), { recursive: true });
    fs.mkdirSync(path.join(fakeRepo, 'data', 'luat-goc', 'nghia-canh'), { recursive: true });
    fs.mkdirSync(path.join(fakeRepo, 'data', 'thuc-the'), { recursive: true });
    fs.mkdirSync(path.join(fakeRepo, 'data', 'ho-so-ma', 'doc-mot-lan', '84'), { recursive: true });

    // Chuỗi chứa ký tự NFD tổ hợp ('ô' + dấu nặng rời \u0323, 'ê' + dấu nặng rời \u0323):
    // Độ dài trước NFC dài hơn sau NFC đúng 2 code unit!
    const cau1Nfd = 'Đô\u0323ng cơ điê\u0323n một chiều.';
    const cau2Nfd = 'Công suất không quá 750 W.';
    const fullNfd = `${cau1Nfd} ${cau2Nfd}`;
    assert.equal(fullNfd.length - fullNfd.normalize('NFC').length, 2);

    const tu2 = cau1Nfd.length + 1;
    const den2 = fullNfd.length;
    // Nếu chuẩn hoá NFC trước khi cắt [tu2, den2) thì sẽ bị mất ký tự đầu của câu 2!
    assert.notEqual(fullNfd.normalize('NFC').slice(tu2, den2), cau2Nfd);

    fs.writeFileSync(
      path.join(fakeRepo, 'data', 'luat-goc', 'bieu.jsonl'),
      `${JSON.stringify({ id: 'bieu:8401', cha: 'bieu:84', loai: 'TEN', nguyenVan: fullNfd })}\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(fakeRepo, 'data', 'luat-goc', 'cau', 'bieu.jsonl'),
      [
        JSON.stringify({ id: 'bieu:8401#1', tu: 0, den: cau1Nfd.length }),
        JSON.stringify({ id: 'bieu:8401#2', tu: tu2, den: den2 }),
      ].join('\n') + '\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(fakeRepo, 'data', 'ho-so-ma', 'doc-mot-lan', '84', 'chuong.json'),
      JSON.stringify({ khuon: 'doc-mot-lan-chuong@1', ma: '84', nut: 'chuong:84', phan: 'XVI', ten: 'Chương 84' }),
      'utf8',
    );
    fs.writeFileSync(path.join(fakeRepo, 'data', 'ho-so-ma', 'doc-mot-lan', '84', 'bang-anh-em.jsonl'), '', 'utf8');
    fs.writeFileSync(path.join(fakeRepo, 'data', 'ho-so-ma', 'doc-mot-lan', '84', 'dieu-kien.jsonl'), '', 'utf8');
    fs.writeFileSync(path.join(fakeRepo, 'data', 'ho-so-ma', 'doc-mot-lan', '84', 'diem-mo-ho.jsonl'), '', 'utf8');

    const outNfd = path.join(tmpRoot, 'nfd-out');
    const kqNfd = buildHsPack({ gocDir: fakeRepo, outDir: outNfd, chapters: ['84'] });
    const pNfd = moHsPack(kqNfd.sqlitePath);
    try {
      const c1 = pNfd.layCauGoc('bieu:8401#1');
      const c2 = pNfd.layCauGoc('bieu:8401#2');
      assert.equal(c1.nguyenVan, cau1Nfd, 'Câu 1 phải giữ nguyên chuỗi gốc trước NFC byte-for-byte');
      assert.equal(c2.nguyenVan, cau2Nfd, 'Câu 2 cắt theo tu..den trước NFC phải trúng tuyệt đối 100 phần 100');
      assert.equal(c1.chuNfc, cau1Nfd.normalize('NFC'));
      assert.equal(pNfd.timCauFts('dong co dien').length, 1, 'Gõ không dấu trên câu gốc NFD vẫn phải tìm ra');
    } finally {
      pNfd.dong();
    }
  });

  // ── 4. Yêu cầu (b): Hai tầng `FTS5` có dấu (`"cơ"` vs `"cỏ"`) và không dấu (`"dong co"` -> `"động cơ"`) ──
  ca('(b1) tìm có dấu "động cơ" trên fts_co_dau và gõ không dấu "dong co" dự phòng sang fts_khong_dau ra "động cơ"', () => {
    const kqCoDau = pack.timCauFts('động cơ', { gioiHan: 25 });
    assert.ok(kqCoDau.length >= 10, `Kỳ vọng >= 10 câu chứa "động cơ", nhận ${kqCoDau.length}`);
    assert.ok(kqCoDau.every((r) => r.tangFts === 'fts_co_dau'));
    assert.ok(kqCoDau.some((r) => /động\s+cơ/iu.test(r.chu)));

    const kqKhongDau = pack.timCauFts('dong co', { gioiHan: 25 });
    assert.ok(kqKhongDau.length >= 10, `Kỳ vọng gõ không dấu "dong co" tìm ra >= 10 câu, nhận ${kqKhongDau.length}`);
    assert.ok(kqKhongDau.every((r) => r.tangFts === 'fts_khong_dau'));
    assert.ok(
      kqKhongDau.some((r) => /động\s+cơ/iu.test(r.chu)),
      'Truy vấn không dấu "dong co" bắt buộc phải tìm ra câu gốc tiếng Việt chứa "động cơ" (đ/Đ -> d)',
    );
  });

  ca('(b2) fts_co_dau phân biệt tuyệt đối dấu tiếng Việt giữa "cơ" và "cỏ" (không nhầm lẫn hai chiều)', () => {
    const kqCo = pack.timCauFts('cơ', { gioiHan: 50 });
    const kqCoHoi = pack.timCauFts('cỏ', { gioiHan: 50 });
    assert.ok(kqCo.length > 0, 'Phải có câu chứa từ "cơ" trong Chương 39,84,87');
    assert.ok(kqCoHoi.length > 0, 'Phải có câu chứa từ "cỏ" (vd máy cắt cỏ Chương 84)');

    for (const r of kqCo) {
      assert.equal(r.tangFts, 'fts_co_dau');
      assert.match(r.chu, /(?<![\p{L}\p{N}\p{M}])cơ(?![\p{L}\p{N}\p{M}])/iu, `Câu ${r.cauId} phải thực sự chứa từ "cơ"`);
    }
    for (const r of kqCoHoi) {
      assert.equal(r.tangFts, 'fts_co_dau');
      assert.match(r.chu, /(?<![\p{L}\p{N}\p{M}])cỏ(?![\p{L}\p{N}\p{M}])/iu, `Câu ${r.cauId} phải thực sự chứa từ "cỏ"`);
    }
    // Một câu chỉ có "cỏ" không bao giờ được lọt vào kết quả tìm "cơ"
    const cauChiCoHoi = kqCoHoi.find((r) => !/(?<![\p{L}\p{N}\p{M}])cơ(?![\p{L}\p{N}\p{M}])/iu.test(r.chu));
    assert.ok(cauChiCoHoi, 'Phải tồn tại câu chỉ chứa "cỏ" mà không chứa "cơ" (vd máy cắt cỏ)');
    const kqCoRong = pack.timCauFts('cơ', { gioiHan: 5000 });
    assert.ok(
      !kqCoRong.some((r) => r.cauId === cauChiCoHoi.cauId),
      `Câu chỉ có "cỏ" (${cauChiCoHoi.cauId}) tuyệt đối không được lọt vào kết quả tìm "cơ"`,
    );
  });

  ca('(b3) bảng thuc_the nạp chuẩn từ <ch>.jsonl (bỏ qua 39.e5.json nặng) và timThucThe tìm được cả có dấu / không dấu', () => {
    const ttBom = pack.timThucThe('bơm ly tâm', { gioiHan: 10 });
    assert.ok(ttBom.length > 0, 'timThucThe phải tìm ra thực thể "bơm ly tâm"');
    const ttBomKoDau = pack.timThucThe('bom ly tam', { gioiHan: 10 });
    assert.ok(ttBomKoDau.length > 0, 'timThucThe phải tìm ra thực thể khi gõ không dấu "bom ly tam"');

    // Xác nhận vector 39.e5.json (~13.26 MB) không bị nạp vào SQLite
    const dbCheck = new DatabaseSync(kq1.sqlitePath, { open: true, readOnly: true });
    try {
      const tables = dbCheck
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND substr(name, 1, 7) <> 'sqlite_'")
        .all()
        .map((x) => x.name);
      assert.ok(!tables.some((n) => /e5|vec|_tv_co_dau/i.test(n)), `Không được lọt bảng nhúng/tạm: ${tables.join(',')}`);
    } finally {
      dbCheck.close();
    }
  });

  // ── 5. Yêu cầu (c): MỌI gói `nut-bac` đều `<= 8.192` byte & nhóm khổng lồ `8703` ghép lại không mất điều kiện nào ──
  ca('(c1) kiểm 100 phần 100 tệp JSON trong nut-bac/ đều hợp lệ và <= 8.192 byte', () => {
    const files = fs.readdirSync(kq1.nutBacDir).filter((f) => f.endsWith('.json'));
    assert.equal(files.length, kq1.soGoiNutBac);
    for (const f of files) {
      const p = path.join(kq1.nutBacDir, f);
      const stat = fs.statSync(p);
      assert.ok(stat.size > 0 && stat.size <= TRAN_GOI_BYTE, `Tệp ${f} có kích thước ${stat.size} vượt ${TRAN_GOI_BYTE}`);
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      assert.equal(parsed.khuon, 'hs-pack-nut-bac@v2');
      assert.equal(parsed.tep, f);
    }
  });

  ca('(c2) nhóm khổng lồ 8703 (Chương 87) tự động phân trang __p1, __p2 (trangTiep) và ghép toàn cây bảo toàn 100 phần 100 điều kiện + mã 8 số', () => {
    const trangDau8703 = docTrangNutBac(kq1.nutBacDir, 'bieu:8703');
    assert.ok(trangDau8703, 'Phải có gói gốc bieu_8703.json');
    assert.ok(trangDau8703.tongTrang >= 2, `Gói gốc 8703 lớn phải tách >= 2 trang, nhận tongTrang=${trangDau8703.tongTrang}`);
    assert.equal(trangDau8703.trangTiep, 'bieu_8703__p1.json');

    // Đọc dữ liệu gốc 8703.json trên Git để đối chiếu bảo toàn 1-1
    const goc8703 = JSON.parse(
      fs.readFileSync(path.join(GOC_MAC_DINH, 'data', 'ho-so-ma', 'doc-mot-lan', '87', '8703.json'), 'utf8'),
    );
    const cay8703 = ghepCayNutBac(kq1.nutBacDir, 'bieu:8703');

    assert.equal(cay8703.soNutCha, 134, `Cây 8703 phải có đủ 134 nút cha, nhận ${cay8703.soNutCha}`);
    assert.equal(
      cay8703.conLa.length,
      goc8703.ma8.length,
      `Số nút lá mã 8 số của 8703 (${cay8703.conLa.length}) phải khớp đủ ${goc8703.ma8.length}`,
    );

    const dkTheoIdGhep = new Map(cay8703.dieuKien.map((d) => [d.id, d]));
    assert.equal(
      dkTheoIdGhep.size,
      goc8703.dieuKien.length,
      `Tổng số điều kiện ghép lại của 8703 (${dkTheoIdGhep.size}) phải bằng đúng ${goc8703.dieuKien.length}`,
    );
    for (const dGoc of goc8703.dieuKien) {
      assert.ok(dkTheoIdGhep.has(dGoc.id), `Thiếu điều kiện ${dGoc.id} sau khi chia gói 8703`);
      assert.deepEqual(dkTheoIdGhep.get(dGoc.id), dGoc, `Nội dung điều kiện ${dGoc.id} bị biến đổi sau ghép trang`);
    }

    const mhIdsGhep = new Set(cay8703.diemMoHo.map((m) => m.id));
    for (const mGoc of goc8703.diemMoHo) {
      assert.ok(mhIdsGhep.has(mGoc.id), `Thiếu điểm mơ hồ ${mGoc.id} trong cây 8703`);
    }
  });

  ca('(c3) mục đơn lẻ siêu lớn (> 25 KB) tự động tách mảnh liên trang <= 8.192 byte và ghepGoiNutBac khôi phục lossless', () => {
    const mucSieuLon = {
      id: 'hs:bieu:9999:9001',
      nut: 'bieu:9999',
      loai: 'CANH_TRANH',
      khongCanhTranh: Array.from({ length: 120 }, (_, i) => ({
        stt: i + 1,
        lyDo: `Điều khoản loại trừ chi tiết số ${i + 1} dành cho phương tiện chuyên dùng có cấu tạo đặc biệt`,
      })),
    };
    assert.ok(Buffer.byteLength(JSON.stringify(mucSieuLon), 'utf8') > 15000);

    const goiThu = {
      nut: 'bieu:9999',
      cha: 'chuong:99',
      chuong: '99',
      phan: 'XX',
      loaiNut: 'NHOM_4',
      ten: 'Nhóm thử nghiệm tách mảnh lớn',
      con: [{ nut: 'bieu:99990000', ten: 'Dòng con duy nhất', laLa: true }],
      dieuKienTaiNut: [mucSieuLon],
    };

    const cacTrang = chiaTrangGoiNut(goiThu, TRAN_GOI_BYTE);
    assert.ok(cacTrang.length >= 3);
    const tmpShardDir = path.join(tmpRoot, 'shard-test');
    fs.mkdirSync(tmpShardDir, { recursive: true });
    for (const t of cacTrang) {
      assert.ok(t.soByte <= TRAN_GOI_BYTE, `Trang ${t.tenTep} vượt trần: ${t.soByte}`);
      fs.writeFileSync(path.join(tmpShardDir, t.tenTep), t.noiDung, 'utf8');
    }

    const daGhep = ghepGoiNutBac(tmpShardDir, 'bieu:9999');
    assert.deepEqual(daGhep.dieuKienTaiNut, [mucSieuLon]);
  });

  if (pack) pack.dong();

  // ── 6. Yêu cầu (e): Biên dịch 2 lần cùng đầu vào cho ra CÙNG `bundle_sha256` tất định ──
  ca('(e) biên dịch lần 2 cùng đầu vào (khác built_at) ra chính xác cùng bundle_sha256 và gói nut-bac khớp byte-for-byte', () => {
    const kq2 = buildHsPack({
      gocDir: GOC_MAC_DINH,
      outDir: dirRun2,
      chapters: ['87', '39', '84'], // cố ý đảo thứ tự truyền vào để kiểm cả chuẩn hoá thứ tự chương
      builtAt: '2026-12-04T12:34:56.789Z',
    });

    assert.equal(kq2.bundleSha256, kq1.bundleSha256, 'bundle_sha256 bắt buộc phải tất định 100 phần 100');
    assert.equal(kq2.soGoiNutBac, kq1.soGoiNutBac);

    const p2 = moHsPack(kq2.sqlitePath);
    try {
      assert.equal(p2.layMeta().bundle_sha256, kq1.bundleSha256);
    } finally {
      p2.dong();
    }

    const f1 = fs.readdirSync(kq1.nutBacDir).sort();
    const f2 = fs.readdirSync(kq2.nutBacDir).sort();
    assert.deepEqual(f1, f2);
    for (const ten of ['chuong_87.json', 'bieu_8703.json', 'bieu_8703__p1.json']) {
      assert.equal(
        fs.readFileSync(path.join(kq1.nutBacDir, ten), 'utf8'),
        fs.readFileSync(path.join(kq2.nutBacDir, ten), 'utf8'),
        `Nội dung gói ${ten} phải tất định byte-for-byte giữa 2 lần build`,
      );
    }
  });

  // ── 7. Ha tang D4 hs-pack@v2 (M2d): lib/tri-thuc/hs-pack-v2.js & scripts/dong-goi-hs-pack-v2.mjs ──
  const d4OutDir = path.join(tmpRoot, 'd4-v2');
  const d4CliOut = JSON.parse(
    execFileSync(
      process.execPath,
      [CLI_DONG_GOI_V2, '--ra', d4OutDir, '--chuong', '39,84,85', '--ngay-tao', '2026-12-08T00:00:00.000Z', '--json'],
      { cwd: GOC_MAC_DINH, encoding: 'utf8' },
    ),
  );

  let soKhangDinhD4 = 0;
  const kd = (cond, msg) => {
    soKhangDinhD4 += 1;
    assert.ok(cond, msg);
  };
  const kdEq = (actual, expected, msg) => {
    soKhangDinhD4 += 1;
    assert.equal(actual, expected, msg);
  };

  ca('(D4-1) tinhBundleSha tat dinh theo thu tu da sap xep va doi khi noi dung tep doi', () => {
    const fA = path.join(tmpRoot, 'sha-a.txt');
    const fB = path.join(tmpRoot, 'sha-b.txt');
    fs.writeFileSync(fA, 'noi dung A\n', 'utf8');
    fs.writeFileSync(fB, 'noi dung B\n', 'utf8');
    const s1 = tinhBundleSha([fA, fB]);
    const s2 = tinhBundleSha([fB, fA]);
    kd(/^[0-9a-f]{64}$/.test(s1), 'SHA phai la chuoi hex 64 ky tu');
    kdEq(s1, s2, 'tinhBundleSha khong phu thuoc thu tu mang truyen vao');
    fs.writeFileSync(fB, 'noi dung B sua\n', 'utf8');
    const s3 = tinhBundleSha([fA, fB]);
    kd(s3 !== s1, 'tinhBundleSha phai doi khi tep nguon doi 1 byte');
  });

  ca('(D4-2) CLI dong-goi-hs-pack-v2.mjs sinh dung SQLite va .manifest.json chuan hs-pack@v2', () => {
    kdEq(d4CliOut.khuon, KHUON_PACK, 'Khuon phai la hs-pack@v2');
    kd(/^[0-9a-f]{64}$/.test(d4CliOut.bundleSha), 'bundleSha hop le');
    kd(fs.existsSync(d4CliOut.tepSqliteRa), 'tepSqliteRa phai ton tai');
    kd(fs.existsSync(d4CliOut.tepManifestRa), 'tepManifestRa phai ton tai');
    const mf = JSON.parse(fs.readFileSync(d4CliOut.tepManifestRa, 'utf8'));
    kdEq(mf.khuon, 'hs-pack@v2', 'manifest.khuon');
    kdEq(mf.bundleSha, d4CliOut.bundleSha, 'manifest.bundleSha khop');
    kdEq(mf.ngayTao, '2026-12-08T00:00:00.000Z', 'manifest.ngayTao khop');
    kd(mf.soCauLuat > 10000, `soCauLuat phai > 10000, nhan ${mf.soCauLuat}`);
    kd(mf.soThucThe > 4000, `soThucThe phai > 4000, nhan ${mf.soThucThe}`);
  });

  ca('(D4-3) cau truc bang SQLite gom du meta, cau_luat, thuc_the, chi_muc_ten', () => {
    const dbCheck = new DatabaseSync(d4CliOut.tepSqliteRa, { readOnly: true });
    try {
      const tables = new Set(
        dbCheck
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all()
          .map((r) => r.name),
      );
      for (const tenBang of ['meta', 'cau_luat', 'thuc_the', 'chi_muc_ten']) {
        kd(tables.has(tenBang), `Thieu bang ${tenBang}`);
      }
      const colsThucThe = dbCheck.prepare('PRAGMA table_info(thuc_the)').all().map((c) => c.name);
      for (const cot of ['id', 'chuong', 'chot_ma', 'hieu_luc_tu', 'hieu_luc_den', 'json']) {
        kd(colsThucThe.includes(cot), `Bang thuc_the thieu cot ${cot}`);
      }
    } finally {
      dbCheck.close();
    }
  });

  ca('(D4-4) moHsPackV2 nem LECH_BUNDLE_SHA khi expectedBundleSha sai va mo thanh cong khi khop', () => {
    let errCaught = null;
    try {
      moHsPackV2(d4CliOut.tepSqliteRa, { expectedBundleSha: '0'.repeat(64) });
    } catch (err) {
      errCaught = err;
    }
    kd(errCaught instanceof Error, 'Phai nem Error khi lech bundleSha');
    kdEq(errCaught?.code, 'LECH_BUNDLE_SHA', 'Error.code phai la LECH_BUNDLE_SHA');

    const tMo0 = performance.now();
    const p = moHsPackV2(d4CliOut.tepSqliteRa, { expectedBundleSha: d4CliOut.bundleSha });
    const moMs = performance.now() - tMo0;
    try {
      kd(moMs < 50, `Thoi gian mo moHsPackV2 (${moMs.toFixed(2)} ms) phai nhanh < 50 ms`);
      const tk = p.thongKe();
      kdEq(tk.khuon, 'hs-pack@v2', 'thongKe.khuon');
      kdEq(tk.bundleSha, d4CliOut.bundleSha, 'thongKe.bundleSha');
      kdEq(tk.soCauLuat, d4CliOut.soCauLuat, 'thongKe.soCauLuat');
      kdEq(tk.soThucThe, d4CliOut.soThucThe, 'thongKe.soThucThe');
    } finally {
      p.dong();
      p.dong(); // dong lan 2 khong nem loi
    }
  });

  ca('(D4-5) moHsPackV2 che do chi doc cung (readOnly) chan INSERT/CREATE/UPDATE/DROP', () => {
    const p = moHsPackV2(d4CliOut.tepSqliteRa);
    try {
      for (const sql of [
        "INSERT INTO meta (k, v) VALUES ('hack', '1')",
        'CREATE TABLE bang_la (id TEXT)',
        "UPDATE meta SET v = 'bi_sua' WHERE k = 'bundleSha'",
        'DROP TABLE cau_luat',
      ]) {
        soKhangDinhD4 += 1;
        assert.throws(
          () => p.thucThiSql(sql),
          /readonly|read-only|write/i,
          `Lenh ghi phai bi chan: ${sql}`,
        );
      }
    } finally {
      p.dong();
    }
  });

  ca('(D4-6) docCauLuat khop tung byte >= 120 cau luat & nut voi ghim-toa-do.chu(id)', () => {
    const khoGoc = ghimToaDo.nap(path.join(GOC_MAC_DINH, 'data', 'luat-goc'));
    const dsIdMau = [];
    for (const cid of khoGoc.cau.keys()) {
      if (/^(?:bieu|chuong|nhom|pn|wco):(?:39|84|85)/.test(cid) || /^(?:phan|gir|sen):/.test(cid)) {
        dsIdMau.push(cid);
        if (dsIdMau.length >= 120) break;
      }
    }
    for (const nid of khoGoc.van.keys()) {
      if (/^(?:bieu|chuong|nhom):(?:39|84|85)/.test(nid)) {
        dsIdMau.push(nid);
        if (dsIdMau.length >= 140) break;
      }
    }
    kd(dsIdMau.length >= 120, `Can >= 120 mau doi chieu, chi co ${dsIdMau.length}`);

    const p = moHsPackV2(d4CliOut.tepSqliteRa);
    try {
      const tTra0 = performance.now();
      for (const id of dsIdMau) {
        const tuPack = p.docCauLuat(id);
        const tuGhim = ghimToaDo.chu(id);
        assert.equal(tuPack, tuGhim, `Lech tung byte tai cau/nut ${id}`);
      }
      const traMs = performance.now() - tTra0;
      soKhangDinhD4 += 1;
      kd(traMs < 100, `Tra cuu ${dsIdMau.length} cau luat (${traMs.toFixed(2)} ms) phai < 100 ms`);
      kdEq(p.docCauLuat('id_khong_ton_tai_999'), null, 'Id khong ton tai tra null');
    } finally {
      p.dong();
    }
  });

  ca('(D4-7) timThucTheTheoTen dung chuanKhop tim ten chinh & tenKhac nhanh', () => {
    const p = moHsPackV2(d4CliOut.tepSqliteRa);
    try {
      const t0 = performance.now();
      const kqPuli = p.timThucTheTheoTen('  “Puli”  ');
      const kqLoXo = p.timThucTheTheoTen('  “Lò”   Xo  ');
      const kqBomDien = p.timThucTheTheoTen('  “Bơm” Ly Tâm Điện  ');
      const kqLo = p.timThucTheTheoTen('Nuclear Reactor');
      const kqStepper = p.timThucTheTheoTen('  stepper motor for appliances ');
      const ms = performance.now() - t0;

      kd(kqPuli.some((e) => e.id === 'thi-truong:t84:1168#puli'), 'Phai tim ra thuc the Puli theo ten chinh');
      kd(kqLoXo.some((e) => e.id === 'nhom:8463:ct:6#lò xo'), 'Phai tim ra thuc the lo xo qua chuanKhop');
      kd(kqBomDien.some((e) => e.id.startsWith('bieu:84137042#')), 'Phai tim ra bom ly tam dien qua tenKhac + chuanKhop');
      kd(kqLo.some((e) => e.id.startsWith('bieu:84011000#')), 'Phai tim ra lo phan ung hat nhan qua tenKhac');
      kd(kqStepper.some((e) => e.id.startsWith('bieu:85011021#')), 'Phai tim ra dong co buoc qua tenKhac');
      kd(ms < 50, `Thoi gian timThucTheTheoTen (${ms.toFixed(2)} ms) phai < 50 ms`);
      kdEq(p.timThucTheTheoTen('   ').length, 0, 'Chuoi rong tra mang rong');
    } finally {
      p.dong();
    }
  });

  ca('(D4-8) loc hieu luc qua nua dem gio Viet Nam 2026-12-31 -> 2027-01-01', () => {
    const repoHieuLuc = path.join(tmpRoot, 'repo-hieu-luc');
    fs.mkdirSync(path.join(repoHieuLuc, 'data', 'luat-goc', 'cau'), { recursive: true });
    fs.mkdirSync(path.join(repoHieuLuc, 'data', 'thuc-the'), { recursive: true });

    fs.writeFileSync(
      path.join(repoHieuLuc, 'data', 'luat-goc', 'bieu.jsonl'),
      `${JSON.stringify({ id: 'bieu:8413', cha: 'bieu:84', loai: 'TEN', nguyenVan: 'May bom chat long.' })}\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(repoHieuLuc, 'data', 'luat-goc', 'cau', 'bieu.jsonl'),
      `${JSON.stringify({ id: 'bieu:8413#1', tu: 0, den: 18 })}\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(repoHieuLuc, 'data', 'thuc-the', '84.jsonl'),
      [
        JSON.stringify({
          id: 'test:bom:cu',
          ten: 'Bơm thử nghiệm ranh giới',
          ngon: 'vi',
          nguon: 'bieu:8413',
          dinhNghia: ['bieu:8413#1'],
          thuoc: [],
          tenKhac: [{ ten: 'Bơm ranh giới cũ', ngon: 'vi', lop: 'LUAT' }],
          chot: { ma: '84137010' },
          hieuLuc: { tu: '2026-01-01', den: '2026-12-31' },
        }),
        JSON.stringify({
          id: 'test:bom:moi',
          ten: 'Bơm thử nghiệm ranh giới',
          ngon: 'vi',
          nguon: 'bieu:8413',
          dinhNghia: ['bieu:8413#1'],
          thuoc: [],
          tenKhac: [{ ten: 'Bơm ranh giới mới', ngon: 'vi', lop: 'LUAT' }],
          chot: { ma: '84137099' },
          hieuLuc: { tu: '2027-01-01', den: null },
        }),
        JSON.stringify({
          id: 'test:bom:xuyen',
          ten: 'Bơm thử nghiệm ranh giới',
          ngon: 'vi',
          nguon: 'bieu:8413',
          dinhNghia: ['bieu:8413#1'],
          thuoc: [],
          tenKhac: [],
          chot: null,
          hieuLuc: { tu: '2026-01-01', den: null },
        }),
      ].join('\n') + '\n',
      'utf8',
    );

    const sqHl = path.join(tmpRoot, 'hieu-luc.sqlite');
    const kqHl = dongGoiHsPackV2({ thuMucGoc: repoHieuLuc, tepSqliteRa: sqHl, dsChuong: ['84'] });
    const pHl = moHsPackV2(sqHl, { expectedBundleSha: kqHl.bundleSha });
    try {
      const ids31 = pHl.timThucTheTheoTen('Bơm thử nghiệm ranh giới', { ngayHieuLucVn: '2026-12-31' }).map((e) => e.id).sort();
      const ids01 = pHl.timThucTheTheoTen('Bơm thử nghiệm ranh giới', { ngayHieuLucVn: '2027-01-01' }).map((e) => e.id).sort();
      const idsTruocNuaDemUtc = pHl.timThucTheTheoTen('Bơm thử nghiệm ranh giới', { ngayHieuLucVn: '2026-12-31T16:59:59.000Z' }).map((e) => e.id).sort();
      const idsSauNuaDemUtc = pHl.timThucTheTheoTen('Bơm thử nghiệm ranh giới', { ngayHieuLucVn: '2026-12-31T17:00:00.000Z' }).map((e) => e.id).sort();

      soKhangDinhD4 += 4;
      assert.deepEqual(ids31, ['test:bom:cu', 'test:bom:xuyen']);
      assert.deepEqual(ids01, ['test:bom:moi', 'test:bom:xuyen']);
      assert.deepEqual(idsTruocNuaDemUtc, ['test:bom:cu', 'test:bom:xuyen']);
      assert.deepEqual(idsSauNuaDemUtc, ['test:bom:moi', 'test:bom:xuyen']);
    } finally {
      pHl.dong();
    }
  });

  ca('(D4-9) xac nhan du >= 20 khang dinh D4 va khong co ky tu phan tram trong 3 tep', () => {
    assert.ok(soKhangDinhD4 >= 20, `Chi dat ${soKhangDinhD4} khang dinh (< 20)`);
    const kyTuCam = String.fromCharCode(37);
    for (const rel of [
      'lib/tri-thuc/hs-pack-v2.js',
      'scripts/dong-goi-hs-pack-v2.mjs',
      'scripts/test-hs-pack-v2.mjs',
    ]) {
      const text = fs.readFileSync(path.join(GOC_MAC_DINH, rel), 'utf8');
      assert.equal(text.includes(kyTuCam), false, `Tep ${rel} chua ky tu cam`);
    }
  });
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

ca('dọn sạch thư mục tạm sau khi kiểm thử (không để sót .sqlite hay nut-bac)', () => {
  assert.equal(fs.existsSync(tmpRoot), false);
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
