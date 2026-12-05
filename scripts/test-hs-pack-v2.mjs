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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_BUILD = path.join(__dirname, 'hs-pack', 'build-hs-pack.mjs');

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
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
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
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

ca('dọn sạch thư mục tạm sau khi kiểm thử (không để sót .sqlite hay nut-bac)', () => {
  assert.equal(fs.existsSync(tmpRoot), false);
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
