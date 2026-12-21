#!/usr/bin/env node
/**
 * scripts/test-sinh-phan-a-3099-gpu.mjs — Kiem thu sinh-phan-a-3099-gpu.mjs (#3099 Lo 3 ADR-0043).
 * Tat dinh 100, 0 LLM that, 0 du lieu rieng tu, 0 ky tu phan tram ASCII.
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  NHOM_795_DOT_2,
  chaySinhPhanAGpu,
  chuanUrlCongGpu,
  docTrangThaiResume,
  goiCongGpuJson,
  lamSachLoiKhach,
  napTaiNguyenCongKhai,
  phanTichThamSo,
  taoTaiLieuCongKhaiNhom,
  taoYeuCauNhom,
  tuChamLoPhanA,
} from './sinh-phan-a-3099-gpu.mjs';
import { kiemLoPhanA3099 } from './kiem-va-rap-phan-a-3099.mjs';
import { G10 } from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

await test('1. Danh sach NHOM_795_DOT_2 du 795 nhom hop le, khong ch.77/98', () => {
  assert.equal(NHOM_795_DOT_2.length, 795);
  assert.equal(new Set(NHOM_795_DOT_2).size, 795);
  for (const h4 of NHOM_795_DOT_2) {
    assert.match(h4, /^\d{4}$/);
    assert.ok(!h4.startsWith('77') && !h4.startsWith('98'), `khong duoc chua ${h4}`);
    assert.ok(G10.chuNhom(h4), `thieu chu bieu cho ${h4}`);
  }
});

await test('2. taoTaiLieuCongKhaiNhom chi nap nguon cong khai va loc WCO khoi loaiTru', () => {
  const tn = napTaiNguyenCongKhai();
  const tl8516 = taoTaiLieuCongKhaiNhom('8516', tn);
  assert.ok(tl8516);
  assert.equal(tl8516.nhom4, '8516');
  assert.ok(tl8516.chuBieu.length > 10);
  assert.ok(tl8516.dongCon.length > 0);
  assert.ok(tl8516.loaiTruHopLe.length > 0);
  for (const lt of tl8516.loaiTruHopLe) {
    assert.notEqual(lt.sangNhom, '8516');
    assert.ok(G10.chuNhom(lt.sangNhom));
    assert.ok(lt.trich.length >= 8);
  }
});

await test('3. goiCongGpuJson chuan hoa URL va cho 429/503 theo Retry-After khong mat du lieu', async () => {
  assert.equal(chuanUrlCongGpu('http://127.0.0.1:11439'), 'http://127.0.0.1:11439/v1');
  assert.equal(chuanUrlCongGpu('http://127.0.0.1:11439/v1/'), 'http://127.0.0.1:11439/v1');

  let luot = 0;
  const waits = [];
  const models = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      luot += 1;
      models.push(JSON.parse(raw || '{}').model);
      if (luot === 1) {
        res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '5' });
        res.end('{"error":"busy"}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ dienHinh: [], deNham: [] }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    const out = await goiCongGpuJson([{ role: 'user', content: 'test' }], {
      baseUrl: chuanUrlCongGpu(`http://127.0.0.1:${port}`),
      model: 'gemma4:31b',
      sleep: async (ms) => { waits.push(ms); },
    });
    assert.deepEqual(waits, [5000]);
    assert.deepEqual(models, ['gemma4:31b', 'gemma4:31b']);
    assert.ok(Array.isArray(out.dienHinh));
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

await test('4. chaySinhPhanAGpu tao dong dat kiemLoPhanA3099, ghi tung nhom va resume 0 trung lap', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-gpu-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ket-qua.jsonl');
  fs.writeFileSync(tepVao, '{"nhom4":"0101"}\n{"nhom4":"8516"}\n', 'utf8');

  const goiNhomSeen = [];
  const mauLoi = {
    '0101': {
      dienHinh: [
        { slot: 1, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua dua thuan chung nhap khau tu Uc' },
        { slot: 2, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Lua giong truong thanh khoe manh' },
        { slot: 3, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Con la keo tho cho khu du lich sinh thai' },
        { slot: 4, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua pony lùn nuoi lam canh tai trang trai' },
        { slot: 5, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua thien chuyen dung tap cuoi ngoai troi' },
        { slot: 6, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua non giong Arab dung cho cau lac bo the thao' },
        { slot: 7, ngonNgu: 'en', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Live thoroughbred riding mare for equestrian training club' },
        { slot: 8, ngonNgu: 'en', mucChiTiet: 'TIN_RAO', loi: 'Healthy miniature pony stallion ready for farm adoption' },
        { slot: 9, ngonNgu: 'zh', mucChiTiet: 'TIN_RAO', loi: '纯种阿拉伯乘用公马 活体直供马术俱乐部' },
        { slot: 10, ngonNgu: 'zh', mucChiTiet: 'TIN_RAO', loi: '温顺设特兰矮脚马 宠物农场观赏活马现货' },
      ],
      deNham: [],
    },
    '8516': {
      dienHinh: [
        { slot: 1, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Binh tam nuoc nong truc tiep co bom tro luc' },
        { slot: 2, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ban ui hoi nuoc cam tay gia dinh' },
        { slot: 3, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'May say toc ion am cong suat lon' },
        { slot: 4, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Bep hong ngoai don mat kinh chiu nhiet nau lau' },
        { slot: 5, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Am sieu toc than inox hai lop giu nhiet dun nuoc' },
        { slot: 6, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Lo vi song co nuong dung tich nho ham thuc an' },
        { slot: 7, ngonNgu: 'en', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Electric hair curling iron with ceramic barrel for home styling' },
        { slot: 8, ngonNgu: 'en', mucChiTiet: 'TIN_RAO', loi: 'Portable induction cooktop stainless coil fast boil kitchen stove' },
        { slot: 9, ngonNgu: 'zh', mucChiTiet: 'TIN_RAO', loi: '家用电热水壶 304不锈钢防烫自动断电烧水壶' },
        { slot: 10, ngonNgu: 'zh', mucChiTiet: 'TIN_RAO', loi: '家用电吹风 大风力速干护发恒温吹风机' },
      ],
      deNham: [
        { chiSoLoaiTru: 0, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Thanh gia nhiet ngam co dinh trong bon hoa chat nha may det' },
      ],
    },
  };
  const giaLlm = async (msgs) => {
    const reqObj = JSON.parse(msgs[1].content);
    goiNhomSeen.push(reqObj.nhomGoc);
    return mauLoi[reqObj.nhomGoc];
  };

  try {
    const p = phanTichThamSo(['--vao', tepVao, '--ra', tepRa, '--gioi-han=1', '--json']);
    assert.equal(p.gioiHan, 1);

    const kq1 = await chaySinhPhanAGpu({ ra: tepRa, vao: tepVao, gioiHan: 1, goiLlm: giaLlm });
    assert.equal(kq1.nhomMoiXong, 1);
    assert.equal(kq1.daGhiDong, 10);
    assert.deepEqual(goiNhomSeen, ['0101']);

    // Gia lap dong cuoi bi cat do khi mat dien: lan sau van phai ghi tiep sach se.
    fs.appendFileSync(tepRa, '{"id":"gpu3099:9999:cat-do"', 'utf8');

    const kq2 = await chaySinhPhanAGpu({ ra: tepRa, vao: tepVao, gioiHan: 2, goiLlm: giaLlm });
    assert.equal(kq2.boQuaResume, 1);
    assert.equal(kq2.nhomMoiXong, 1);
    assert.equal(kq2.daGhiDong, 11);
    assert.deepEqual(goiNhomSeen, ['0101', '8516']);

    const cleanFile = path.join(tmpDir, 'ket-qua-sach.jsonl');
    const cleanLines = fs.readFileSync(tepRa, 'utf8')
      .split(/\r?\n/)
      .filter((s) => s.trim() && !s.startsWith('{"id":"gpu3099:9999:cat-do"'));
    fs.writeFileSync(cleanFile, `${cleanLines.join('\n')}\n`, 'utf8');
    assert.equal(cleanLines.length, 21);

    const st = docTrangThaiResume(cleanFile);
    assert.equal(st.nhomDaXong.size, 2);
    assert.equal(st.idDaCo.size, 21);

    const kiem = kiemLoPhanA3099(cleanFile);
    assert.equal(kiem.tongDong, 21);
    assert.equal(kiem.soDat, 21, `truot: ${JSON.stringify(kiem.dongTruot)}`);
    assert.equal(kiem.soTruot, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('5. Tu choi ghi ket qua vao ben trong kho git neu chua cho phep va 0 byte 0x25', async () => {
  for (const rel of ['scripts/sinh-phan-a-3099-gpu.mjs', 'scripts/test-sinh-phan-a-3099-gpu.mjs']) {
    const s = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.equal(s.includes(String.fromCharCode(37)), false, `${rel} khong duoc chua ky tu 0x25`);
  }
  await assert.rejects(
    () => chaySinhPhanAGpu({ ra: 'data/tam-khong-duoc-ghi.jsonl', gioiHan: 1 }),
    /bên trong|repo/,
  );
});

await test('6. ADR-0043 #68+: maxTokens mac dinh >= 4096, --lo=b2 tranh trung id va --tu-cham chan lo thieu/truot', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-68plus-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ket-qua.jsonl');
  fs.writeFileSync(tepVao, '{"nhom4":"0101"}\n{"nhom4":"8516"}\n', 'utf8');
  const seenMaxTokens = [];
  const giaLlm = async (_msgs, opts) => {
    seenMaxTokens.push(opts?.maxTokens);
    return {
      dienHinh: [
        { slot: 1, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua dua nhap khau dong vat song thuoc trang trai' },
        { slot: 2, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua giong truong thanh phuc vu huan luyen' },
        { slot: 3, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'La keo tho van chuyen trong trang trai mien nui' },
        { slot: 4, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua pony lun nuoi canh khu du lich sinh thai' },
        { slot: 5, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua thien tap cuoi cau lac bo the thao ngoai troi' },
        { slot: 6, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua non giong Arab nuoi sinh san tai trang trai' },
      ],
      deNham: [],
    };
  };
  try {
    const p = phanTichThamSo(['--vao', tepVao, '--ra', tepRa, '--lo=B2', '--tu-cham', '--min-pass-rate=0.95', '--max-tokens=8192']);
    assert.equal(p.maxTokens, 8192);
    assert.equal(p.lo, 'b2');
    assert.equal(p.tuCham, true);
    assert.equal(p.minPassRate, 0.95);
    assert.equal(phanTichThamSo(['--min-pass-rate=0']).minPassRate, 0);

    // Chen 1 dong nhom ngoai muc tieu (9999) de dam bao tuChamLoPhanA chi tinh nhom trong danh sach muc tieu.
    fs.writeFileSync(tepRa, '{"id":"gpu3099:9999:01","nhom4":"9999","loi":"Ngoai muc tieu 9999"}\n', 'utf8');

    const kq = await chaySinhPhanAGpu({ ra: tepRa, vao: tepVao, gioiHan: 1, lo: 'B2', tuCham: true, minPassRate: 0.95, goiLlm: giaLlm });
    assert.ok(seenMaxTokens.every((n) => n >= 4096));
    assert.equal(kq.tuCham.dat, true);
    assert.equal(kq.tuCham.soNhomXong, 1);
    assert.equal(docTrangThaiResume(tepRa).nhomDaXong.has('0101'), true);
    assert.match(fs.readFileSync(tepRa, 'utf8'), /"id":"gpu3099b2:0101:01"/);

    // Chay thieu so nhom muc tieu (1/2 = 0.5 < 0.95) thi --tu-cham phai danh truot ca theo mang nhom lan theo so luong.
    const chamThieu = tuChamLoPhanA(tepRa, ['0101', '8516'], { minPassRate: 0.95 });
    assert.equal(chamThieu.dat, false);
    assert.equal(chamThieu.tyLeNhom, 0.5);
    assert.equal(tuChamLoPhanA(path.join(tmpDir, 'chua-ton-tai.jsonl'), 2, { minPassRate: 0.9 }).dat, false);

    // Goi truc tiep chaySinhPhanAGpu bi thieu nhom (1/2) phai dat process.exitCode = 1.
    const kqThieu = await chaySinhPhanAGpu({ ra: tepRa, vao: tepVao, gioiHan: 2, lo: 'b2', tuCham: true, minPassRate: 0.95, goiLlm: async () => { throw new Error('gia lap loi mang'); } });
    assert.equal(kqThieu.tuCham.dat, false);
    assert.equal(process.exitCode, 1);
  } finally {
    process.exitCode = 0;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

async function chayCli(args, envExtra = {}) {
  return new Promise((resolve) => {
    const child = spawn('node', ['scripts/sinh-phan-a-3099-gpu.mjs', ...args], {
      env: { ...process.env, ...envExtra },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('exit', (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
}

await test('7. CLI xu ly SIGTERM tuc thi (ca khi dang fetch hoac cho 429) va TU_CHAM_TRUOT tra dung exit code', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cli-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  fs.writeFileSync(tepVao, '{"id":"0101","nhom4":"0101"}\n{"id":"8516","nhom4":"8516"}\n', 'utf8');

  try {
    // 7a. SIGTERM + --tu-cham khi tep --ra chua ton tai -> thoat sach ma 143, khong vo ENOENT exit 1.
    let daNhanFetch;
    const choFetch = new Promise((r) => { daNhanFetch = r; });
    const srvHang = http.createServer((_req, _res) => { daNhanFetch(); });
    await new Promise((r) => srvHang.listen(0, '127.0.0.1', r));
    const raA = path.join(tmpDir, 'fresh-a.jsonl');
    let childA;
    const kqA = await (async () => {
      const exitP = new Promise((resolve) => {
        childA = spawn('node', ['scripts/sinh-phan-a-3099-gpu.mjs', '--vao', tepVao, '--ra', raA, '--tu-cham'], {
          env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${srvHang.address().port}` },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stderr = '';
        childA.stderr.on('data', (d) => { stderr += d; });
        childA.on('exit', (code, signal) => resolve({ code, signal, stderr }));
      });
      await choFetch;
      childA.kill('SIGTERM');
      return exitP;
    })();
    srvHang.closeAllConnections?.();
    srvHang.close();
    assert.equal(kqA.code, 143, `stderr=${kqA.stderr}`);
    assert.equal(fs.existsSync(raA), false);

    // 7b. SIGTERM giua luc ngu 429 Retry-After: 30 -> huy ngay (< 3s) voi ma 143.
    let daGui429;
    const cho429 = new Promise((r) => { daGui429 = r; });
    const srv429 = http.createServer((_req, res) => {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '30' });
      res.end('{"error":"busy"}');
      daGui429();
    });
    await new Promise((r) => srv429.listen(0, '127.0.0.1', r));
    const raB = path.join(tmpDir, 'fresh-b.jsonl');
    const t0 = Date.now();
    let childB;
    const kqB = await (async () => {
      const exitP = new Promise((resolve) => {
        childB = spawn('node', ['scripts/sinh-phan-a-3099-gpu.mjs', '--vao', tepVao, '--ra', raB, '--tu-cham'], {
          env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${srv429.address().port}` },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        childB.on('exit', (code, signal) => resolve({ code, signal }));
      });
      await cho429;
      await new Promise((r) => setTimeout(r, 80));
      childB.kill('SIGTERM');
      return exitP;
    })();
    const elapsedB = Date.now() - t0;
    srv429.closeAllConnections?.();
    srv429.close();
    assert.equal(kqB.code, 143);
    assert.ok(elapsedB < 3000, `Cho 429 khong huy tuc thi khi SIGTERM (${elapsedB}ms)`);

    // 7c. 1/2 nhom loi HTTP 500 voi --tu-cham -> in TU_CHAM_TRUOT va thoat ma 1.
    let idxReq = 0;
    const mau0101 = {
      dienHinh: [
        { ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua dua nhap khau dong vat song thuoc trang trai' },
        { ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua giong truong thanh phuc vu huan luyen' },
        { ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'La keo tho van chuyen trong trang trai mien nui' },
        { ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua pony lun nuoi canh khu du lich sinh thai' },
        { ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua thien tap cuoi cau lac bo the thao ngoai troi' },
        { ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua non giong Arab nuoi sinh san tai trang trai' },
      ],
      deNham: [],
    };
    const srvTruot = http.createServer((_req, res) => {
      idxReq += 1;
      if (idxReq === 1) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(mau0101) } }] }));
      } else {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end('{"error":"fail8516"}');
      }
    });
    await new Promise((r) => srvTruot.listen(0, '127.0.0.1', r));
    const raC = path.join(tmpDir, 'truot-c.jsonl');
    const kqC = await chayCli(['--vao', tepVao, '--ra', raC, '--tu-cham', '--min-pass-rate=0.9'], {
      OZ_GPU_URL: `http://127.0.0.1:${srvTruot.address().port}`,
    });
    srvTruot.closeAllConnections?.();
    srvTruot.close();
    assert.equal(kqC.code, 1);
    assert.match(kqC.stderr, /TU_CHAM_TRUOT/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('8. taoYeuCauNhom va chaySinhPhanAGpu bat buoc gui chuGiaiChuong khong rong khi nguonCo co chuong:', async () => {
  const tn = napTaiNguyenCongKhai();
  let soCoChuong = 0;
  for (const nhom4 of NHOM_795_DOT_2.slice(0, 50)) {
    const tl = taoTaiLieuCongKhaiNhom(nhom4, tn);
    assert.ok(tl);
    if (tl.nguonCo.some((ng) => ng.startsWith('chuong:'))) {
      soCoChuong += 1;
      assert.equal(typeof tl.ghiChuChuong, 'string');
      assert.ok(tl.ghiChuChuong.length > 0, `${nhom4} thieu ghiChuChuong`);
      const req = JSON.parse(taoYeuCauNhom(tl));
      assert.equal(typeof req.chuGiaiChuong, 'string', `${nhom4} thieu chuGiaiChuong trong payload`);
      assert.ok(req.chuGiaiChuong.length > 0, `${nhom4} chuGiaiChuong rong trong payload`);
      assert.equal(req.chuGiaiChuong, tl.ghiChuChuong);
    }
  }
  assert.ok(soCoChuong >= 40, `ky vong nhieu nhom co chuong:, thu duoc ${soCoChuong}`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-chugiai-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ket-qua.jsonl');
  fs.writeFileSync(tepVao, '{"nhom4":"0101"}\n', 'utf8');
  const tl0101 = taoTaiLieuCongKhaiNhom('0101', tn);
  assert.ok(tl0101.nguonCo.includes('chuong:01'));

  const seenPayloads = [];
  try {
    await chaySinhPhanAGpu({
      ra: tepRa,
      vao: tepVao,
      gioiHan: 1,
      goiLlm: async (msgs) => {
        seenPayloads.push(JSON.parse(msgs[1].content));
        return {
          dienHinh: [
            { slot: 1, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua dua nhap khau dong vat song thuoc trang trai' },
            { slot: 2, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'Ngua giong truong thanh phuc vu huan luyen' },
            { slot: 3, ngonNgu: 'vi', mucChiTiet: 'TEN', loi: 'La keo tho van chuyen trong trang trai mien nui' },
            { slot: 4, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua pony lun nuoi canh khu du lich sinh thai' },
            { slot: 5, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua thien tap cuoi cau lac bo the thao ngoai troi' },
            { slot: 6, ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loi: 'Ngua non giong Arab nuoi sinh san tai trang trai' },
          ],
          deNham: [],
        };
      },
    });
    assert.equal(seenPayloads.length, 1);
    assert.equal(seenPayloads[0].chuGiaiChuong, tl0101.ghiChuChuong);
    assert.ok(seenPayloads[0].chuGiaiChuong.length > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('9. goiCongGpuJson kep moi lan cho Retry-After: 86400 khong vuot tran maxRetryWaitMs', async () => {
  const waitsA = [];
  const srvA = http.createServer((_req, res) => {
    res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '86400' });
    res.end('{"error":"busy"}');
  });
  await new Promise((r) => srvA.listen(0, '127.0.0.1', r));
  try {
    await assert.rejects(
      () => goiCongGpuJson([{ role: 'user', content: 'test' }], {
        baseUrl: chuanUrlCongGpu(`http://127.0.0.1:${srvA.address().port}`),
        sleep: async (ms) => { waitsA.push(ms); },
      }),
      /HTTP 429/,
    );
    assert.deepEqual(waitsA, [1800000]);
  } finally {
    await new Promise((r) => srvA.close(r));
  }

  let luotB = 0;
  const waitsB = [];
  const srvB = http.createServer((_req, res) => {
    luotB += 1;
    if (luotB === 1) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '5' });
      res.end('{"error":"busy-1"}');
      return;
    }
    if (luotB === 2) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '86400' });
      res.end('{"error":"busy-2"}');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ dienHinh: [], deNham: [] }) } }] }));
  });
  await new Promise((r) => srvB.listen(0, '127.0.0.1', r));
  try {
    const outB = await goiCongGpuJson([{ role: 'user', content: 'test' }], {
      baseUrl: chuanUrlCongGpu(`http://127.0.0.1:${srvB.address().port}`),
      maxRetryWaitMs: 10000,
      sleep: async (ms) => { waitsB.push(ms); },
    });
    assert.deepEqual(waitsB, [5000, 5000]);
    assert.equal(waitsB.reduce((a, b) => a + b, 0), 10000);
    assert.ok(Array.isArray(outB.dienHinh));
  } finally {
    await new Promise((r) => srvB.close(r));
  }
});

await test('10. lamSachLoiKhach cat hai dau tuyen tinh O(N), giu nghia va chay nhanh tren 80000 khoang trang', () => {
  assert.equal(lamSachLoiKhach('  --  \u2022 "  May bom nuoc  " \u2022 --  '), 'May bom nuoc');
  assert.equal(lamSachLoiKhach('--- \u2022   \'\' '), '');
  assert.equal(lamSachLoiKhach(`  "50${String.fromCharCode(37)} cotton"  `), '50 phan tram cotton');
  assert.equal(lamSachLoiKhach('Van bi - inox 304'), 'Van bi - inox 304');

  const t0 = Date.now();
  assert.equal(lamSachLoiKhach(' '.repeat(80000)), '');
  assert.equal(lamSachLoiKhach('- '.repeat(40000)), '');
  assert.equal(lamSachLoiKhach(`a${' '.repeat(80000)}b`), 'a b');
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 500, `lamSachLoiKhach qua cham: ${elapsed}ms`);
});
