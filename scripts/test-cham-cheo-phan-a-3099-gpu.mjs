#!/usr/bin/env node
// scripts/test-cham-cheo-phan-a-3099-gpu.mjs — Kiem tra cong giam khao khac ho cho #3099 (ADR-0043).
// Tat dinh 100, 0 LLM that, 0 mang ngoai (http server 127.0.0.1), khong dung ky tu phan tram ASCII.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  chayChamCheoPhanAGpu,
  chiaLoTheoNhom,
  chuanHoaKetLuanBatch,
  docCauHinhGpuChamCheo,
  docDongVaoVaSapXep,
  napTaiNguyenPhapLy,
  phanTichThamSo,
  taoYeuCauChamCheo,
  tuChamKetQuaChamCheo,
} from './cham-cheo-phan-a-3099-gpu.mjs';
import {
  docBanDoChamCheo,
  kiemLoPhanA3099,
  locTheoChamCheo,
  phanTichThamSo as phanTichThamSoRap,
} from './kiem-va-rap-phan-a-3099.mjs';

const ENV_KEYS = [
  'OZ_GPU_URL', 'OZ_GPU_MODEL', 'OZ_GPU_KEY', 'OZ_GPU_API_KEY', 'OZ_GPU_KET_QUA',
  'OZ_9ROUTER_API_KEY', 'HERMES_API_KEY', 'OPENAI_API_KEY',
];

function luuEnv() {
  const s = {};
  for (const k of ENV_KEYS) s[k] = process.env[k];
  return s;
}
function xoaEnv() {
  for (const k of ENV_KEYS) delete process.env[k];
}
function khoiPhucEnv(s) {
  for (const k of ENV_KEYS) {
    if (s[k] === undefined) delete process.env[k];
    else process.env[k] = s[k];
  }
}

let dat = 0;
let hong = 0;
async function ca(ten, fn) {
  try {
    await fn();
    dat += 1;
    console.log(`PASS ${ten}`);
  } catch (err) {
    hong += 1;
    console.log(`FAIL ${ten} — ${err?.stack || err?.message || String(err)}`);
  }
}

await ca('1. docCauHinhGpuChamCheo bat buoc OZ_GPU_URL, chuan URL, mac dinh qwen4:35b-a3b va co lap khoa GPU', async () => {
  const saved = luuEnv();
  try {
    xoaEnv();
    assert.throws(() => docCauHinhGpuChamCheo(), /Thieu bien OZ_GPU_URL/);
    process.env.OZ_GPU_URL = 'http://127.0.0.1:11439/';
    process.env.OZ_9ROUTER_API_KEY = 'sk-bi-mat-9router';
    process.env.OPENAI_API_KEY = 'sk-bi-mat-openai';

    const cfg = docCauHinhGpuChamCheo();
    assert.equal(cfg.baseUrl, 'http://127.0.0.1:11439/v1');
    assert.equal(cfg.model, 'qwen4:35b-a3b');
    assert.equal(cfg.apiKey, 'oz-gpu-local', 'khong duoc lay khoa 9Router hay OpenAI gui ve GPU noi bo');

    process.env.OZ_GPU_KEY = 'gpu-tok-rieng';
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';
    const cfg2 = docCauHinhGpuChamCheo();
    assert.equal(cfg2.apiKey, 'gpu-tok-rieng');
    assert.equal(cfg2.model, 'qwen3.5:9b');
  } finally {
    khoiPhucEnv(saved);
  }
});

await ca('2. Ho so phap ly cho giam khao co du chuGiaiChuong, so-tay nhom dich va trich loaiTru DE_NHAM', async () => {
  const tn = napTaiNguyenPhapLy();
  const batch = [{
    id: 'gpu3099:7215:dn2',
    nhom4: '7228',
    loi: 'Thanh thép rỗng khoan lỗ dùng làm trục truyền động',
    ngonNgu: 'vi',
    mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
    loai: 'DE_NHAM',
    nguon: ['so-tay:7215', 'bieu:7228'],
    trich: 'Thanh, que rỗng để khoan bằng thép hợp kim hoặc thép không hợp kim (nhóm 72.28).',
  }];
  const reqObj = JSON.parse(taoYeuCauChamCheo('7228', 'DE_NHAM', batch, tn));
  assert.equal(reqObj.nhomDichCanKiem.nhom4, '7228');
  assert.ok(reqObj.nhomDichCanKiem.moTaNhomBieuThue.length > 10);
  assert.ok(reqObj.nhomDichCanKiem.chuGiaiChuong.length > 50, 'phai nap chu giai Chuong 72 cua nhom dich');
  assert.ok(Array.isArray(reqObj.nhomDichCanKiem.dongCon8So) && reqObj.nhomDichCanKiem.dongCon8So.length >= 1);
  assert.equal(reqObj.mucCanCham[0].id, 'gpu3099:7215:dn2');
  assert.match(reqObj.mucCanCham[0].trichLoaiTru, /72\.28/);
});

await ca('3. docDongVaoVaSapXep uu tien DE_NHAM truoc DIEN_HINH va loc resume an toan', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-sort-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  try {
    fs.writeFileSync(tepVao, [
      JSON.stringify({ id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa giống', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN', nguon: ['bieu:0101'] }),
      JSON.stringify({ id: 'gpu3099:7215:dn2', nhom4: '7228', loi: 'Thanh thép rỗng khoan lỗ làm trục', loai: 'DE_NHAM', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['so-tay:7215', 'bieu:7228'], trich: 'nhom 72.28' }),
      JSON.stringify({ id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa giống trung id', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN', nguon: ['bieu:0101'] }),
      '{"id":"dong-cat-do"',
    ].join('\n'), 'utf8');
    const rows = docDongVaoVaSapXep(tepVao);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].loai, 'DE_NHAM');
    assert.equal(rows[1].loai, 'DIEN_HINH');

    const { lo, boQuaResume } = chiaLoTheoNhom(rows, new Set(['gpu3099:7215:dn2']), 8);
    assert.equal(boQuaResume, 1);
    assert.equal(lo.length, 1);
    assert.equal(lo[0].muc[0].id, 'gpu3099:0101:01');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await ca('4. chayChamCheoPhanAGpu qua HTTP gia lap: retry 429/JSON + resume sau ngat 0 trung + loc --tep-cham-cheo loai 3 ca bay', async () => {
  const saved = luuEnv();
  const mauVao = [
    { id: 'gpu3099:7109:04', nhom4: '7109', loi: 'Lá đồng mạ vàng dùng làm tiếp điểm điện', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DIEN_HINH', nguon: ['bieu:7109'] },
    { id: 'gpu3099:7215:dn2', nhom4: '7228', loi: 'Thanh thép rỗng khoan lỗ dùng làm trục truyền động', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DE_NHAM', nguon: ['so-tay:7215', 'bieu:7228'], trich: 'Thanh, que rỗng để khoan (nhóm 72.28).' },
    { id: 'gpu3099:5206:07', nhom4: '5206', loi: 'Cotton blend yarn for textile production', ngonNgu: 'en', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DIEN_HINH', nguon: ['bieu:5206'] },
    { id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa cái thuần chủng dùng để gây giống trang trại', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DIEN_HINH', nguon: ['bieu:0101'] },
    { id: 'gpu3099:3601:dn1', nhom4: '3912', loi: 'Bông nitrocellulose dạng nguyên sinh là dẫn xuất hóa học của xenlulo, chưa thành bột nổ', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DE_NHAM', nguon: ['so-tay:3601', 'bieu:3912'], trich: '(c) Nitrocellulose (nhóm 39.12).' },
    { id: 'gpu3099:8431:dn3', nhom4: '8708', loi: 'Đĩa phanh dùng chung cho xe tải và máy ủi đất', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DE_NHAM', nguon: ['so-tay:8431', 'bieu:8708'], trich: 'bộ phận xe có động cơ (nhóm 87.08).' },
    { id: 'gpu3099:8434:dn2', nhom4: '8418', loi: 'Thùng làm lạnh sữa có gắn thiết bị bay hơi của khối làm lạnh', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', loai: 'DE_NHAM', nguon: ['so-tay:8434', 'bieu:8418'], trich: 'nhóm 84.18' },
  ];

  const dapAn = {
    'gpu3099:7109:04': { ketLuan: 'SAI', nhomDeNghi: '7410', lyDo: 'Chu giai 7 Chuong 71 chi nhan dat phu co khi, loai tru ma dien' },
    'gpu3099:7215:dn2': { ketLuan: 'SAI', nhomDeNghi: '7304', lyDo: 'Chu giai 1(p) Chuong 72 yeu cau dung cho mui khoan, truc truyen dong sang 7304' },
    'gpu3099:5206:07': { ketLuan: 'MO_HO', nhomDeNghi: '', lyDo: 'Thieu ty le phan tram bong troi hon va duoi 85 theo Chu giai 2(A) Phan XI' },
    'gpu3099:0101:01': { ketLuan: 'DAT', nhomDeNghi: '', lyDo: 'Dung ngua giong thuan chung thuoc 0101' },
    'gpu3099:3601:dn1': { ketLuan: 'DAT', nhomDeNghi: '', lyDo: 'Nitrocellulose nguyen sinh dung loai tru sang 3912' },
    'gpu3099:8431:dn3': { ketLuan: 'DAT', nhomDeNghi: '', lyDo: 'Dia phanh dung chung xe co dong co sang 8708' },
    'gpu3099:8434:dn2': { ketLuan: 'DAT', nhomDeNghi: '', lyDo: 'Thung lam lanh sua gan gian bay hoi sang 8418' },
  };

  let hit = 0;
  const authSeen = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      hit += 1;
      authSeen.push(req.headers.authorization);
      if (hit === 1) {
        res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '1' });
        res.end(JSON.stringify({ error: 'busy' }));
        return;
      }
      if (hit === 2) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'khong phai json {' } }] }));
        return;
      }
      const reqBody = JSON.parse(raw || '{}');
      const usr = JSON.parse(reqBody.messages.find((m) => m.role === 'user').content);
      const ids = usr.mucCanCham.map((m) => m.id);
      const out = ids.map((id) => ({ id, ...dapAn[id] }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ danhGia: out }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-e2e-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'cham-cheo.jsonl');
  const xuatDayDir = path.join(tmpDir, 'day-g10');
  try {
    fs.writeFileSync(tepVao, `${mauVao.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen4:35b-a3b';

    const r1 = await chayChamCheoPhanAGpu({
      vao: tepVao,
      ra: tepRa,
      gioiHan: 4,
      choPhepTrongTam: true,
    });
    assert.equal(r1.daGhiMoi, 4);
    assert.ok(authSeen.every((a) => a === 'Bearer oz-gpu-local'));
    fs.appendFileSync(tepRa, '{"id":"cat-do-giua-chung"', 'utf8');

    const r2 = await chayChamCheoPhanAGpu({
      vao: tepVao,
      ra: tepRa,
      choPhepTrongTam: true,
    });
    assert.equal(r2.boQuaResume, 4);
    assert.equal(r2.daGhiMoi, 3);
    assert.equal(r2.tongDaChamHienCo, 7);

    const linesRaw = fs.readFileSync(tepRa, 'utf8');
    assert.equal(linesRaw.includes(String.fromCharCode(37)), false, 'khong duoc chua ky tu phan tram ASCII');
    const { map, soDongCatDo } = docBanDoChamCheo(tepRa);
    assert.equal(soDongCatDo, 1);
    assert.equal(map.size, 7);

    const kiem = kiemLoPhanA3099(tepVao);
    assert.equal(kiem.soDat, 7, 'truoc cham cheo ca 7 dong deu dat cong cu phap');
    const loc = locTheoChamCheo(kiem.dongDat, map);
    assert.equal(loc.thongKe.soDat, 4);
    assert.equal(loc.thongKe.soSai, 2);
    assert.equal(loc.thongKe.soMoHo, 1);
    assert.deepEqual(loc.thongKe.theoLoai.DE_NHAM, { dat: 3, sai: 1, moHo: 0, chuaCham: 0 });
    assert.deepEqual(loc.thongKe.theoLoai.DIEN_HINH, { dat: 1, sai: 1, moHo: 1, chuaCham: 0 });

    const cliOut = execFileSync('node', [
      'scripts/kiem-va-rap-phan-a-3099.mjs',
      `--vao=${tepVao}`,
      `--tep-cham-cheo=${tepRa}`,
      `--xuat-day=${xuatDayDir}`,
      '--json',
    ], { encoding: 'utf8' });
    const baoCaoCli = JSON.parse(cliOut);
    assert.equal(baoCaoCli.chamCheo.soDat, 4);
    assert.equal(baoCaoCli.chamCheo.soSai, 2);
    assert.equal(baoCaoCli.chamCheo.soMoHo, 1);
    const xuatAll = fs.readFileSync(path.join(xuatDayDir, 'all.jsonl'), 'utf8');
    assert.equal(xuatAll.includes('gpu3099:7109:04'), false);
    assert.equal(xuatAll.includes('gpu3099:7215:dn2'), false);
    assert.equal(xuatAll.includes('gpu3099:5206:07'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await ca('5. Dung an toan khi loi cong GPU lien tiep >= 5 lo', async () => {
  const saved = luuEnv();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-err-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ra.jsonl');
  const rows = ['0101', '0102', '0103', '0104', '0105', '0106'].map((nhom4, i) => ({
    id: `gpu3099:${nhom4}:01`,
    nhom4,
    loi: `Mat hang mau thu ${i + 1}`,
    loai: 'DIEN_HINH',
    ngonNgu: 'vi',
    mucChiTiet: 'TEN',
    nguon: [`bieu:${nhom4}`],
  }));
  const srv = http.createServer((req, res) => {
    req.on('data', () => {});
    req.on('end', () => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'gpu_down' }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    fs.writeFileSync(tepVao, `${rows.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen4:35b-a3b';
    await assert.rejects(
      () => chayChamCheoPhanAGpu({ vao: tepVao, ra: tepRa, choPhepTrongTam: true }),
      /Dung vi cong GPU cham cheo loi lien tiep 5 lo/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await ca('6. Mac dinh max_tokens=4096, reasoning_effort=none, coLo=4, ghi phan hoi tho khi JSON rong va cong --tu-cham', async () => {
  const saved = luuEnv();
  const seenBodies = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seenBodies.push(JSON.parse(raw || '{}'));
      if (seenBodies.length === 1) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          choices: [{ finish_reason: 'length', message: { content: '', reasoning: 'suy nghi dai qua bi cat' } }],
          usage: { prompt_tokens: 100, completion_tokens: 4096 },
        }));
        return;
      }
      const usr = JSON.parse(seenBodies[seenBodies.length - 1].messages.find((m) => m.role === 'user').content);
      const danhGia = usr.mucCanCham.map((m) => ({
        id: m.id,
        ketLuan: m.id === 'gpu3099:7109:04' ? 'MO_HO' : 'DAT',
        lyDo: 'Kiem thu mock',
        nhomDeNghi: '',
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ danhGia }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-fix30-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ket-qua.jsonl');
  const tepBad = path.join(tmpDir, 'bay-dat.jsonl');
  try {
    assert.equal(phanTichThamSo(['--vao=v.jsonl']).coLo, 4);
    assert.equal(phanTichThamSo(['--vao=v.jsonl']).reasoningEffort, 'none');

    fs.writeFileSync(tepVao, JSON.stringify({
      id: 'gpu3099:7109:04',
      nhom4: '7109',
      loi: 'Lá đồng mạ vàng dùng làm tiếp điểm điện',
      loai: 'DIEN_HINH',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      nguon: ['bieu:7109'],
    }) + '\n', 'utf8');
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen4:35b-a3b';

    const kq = await chayChamCheoPhanAGpu({ vao: tepVao, ra: tepRa, tuCham: true, choPhepTrongTam: true });
    assert.equal(kq.daGhiMoi, 1);
    assert.equal(kq.tuCham.dat, true);
    assert.equal(seenBodies[0].max_tokens, 4096);
    assert.equal(seenBodies[0].reasoning_effort, 'none');

    const debugPath = `${tepRa}.loi-tho.jsonl`;
    assert.equal(fs.existsSync(debugPath), true, 'phai ghi tep chuan doan tho khi content rong');
    const debugRow = JSON.parse(fs.readFileSync(debugPath, 'utf8').trim());
    assert.equal(debugRow.finishReason, 'length');
    assert.equal(debugRow.contentLen, 0);
    assert.ok(debugRow.reasoningLen > 0);

    fs.writeFileSync(tepBad, JSON.stringify({ id: 'gpu3099:7109:04', nhom4: '7109', ketLuan: 'DAT' }) + '\n', 'utf8');
    const kqBad = tuChamKetQuaChamCheo(tepBad);
    assert.equal(kqBad.dat, false);
    assert.deepEqual(kqBad.bayLotDat, ['gpu3099:7109:04']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await ca('7. Thieu gia tri co --tep-cham-cheo / --xuat-day / --nguong-giong thoat ma 2, va /v1/chat/completions khong gui repeat_penalty', async () => {
  for (const args of [
    ['--vao=x.jsonl', '--json', '--tep-cham-cheo'],
    ['--vao=x.jsonl', '--tep-cham-cheo=', '--json'],
    ['--vao=x.jsonl', '--tep-cham-cheo', '--json'],
    ['--vao=x.jsonl', '--cham-cheo'],
    ['--vao=x.jsonl', '--cham-cheo='],
    ['--vao=x.jsonl', '--xuat-day'],
    ['--vao=x.jsonl', '--xuat-day='],
    ['--vao=x.jsonl', '--nguong-giong'],
    ['--vao=x.jsonl', '--nguong-giong='],
    ['--vao=x.jsonl', '--nguong-giong=abc'],
    ['--vao='],
  ]) {
    assert.throws(() => phanTichThamSoRap(args), (e) => e?.exitCode === 2, `phai nem exitCode=2 cho ${args.join(' ')}`);
  }

  for (const args of [
    ['--vao=x.jsonl', '--json', '--tep-cham-cheo'],
    ['--vao=x.jsonl', '--tep-cham-cheo=', '--json'],
    ['--vao=x.jsonl', '--xuat-day'],
    ['--vao=x.jsonl', '--nguong-giong=0'],
  ]) {
    const r = spawnSync('node', ['scripts/kiem-va-rap-phan-a-3099.mjs', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 2, `CLI phai thoat ma 2 cho ${args.join(' ')}, nhan status=${r.status}, stderr=${r.stderr}`);
  }

  for (const args of [
    ['--tu-cham-tep'],
    ['--tu-cham-tep='],
    ['--vao='],
  ]) {
    assert.throws(() => phanTichThamSo(args), (e) => e?.exitCode === 2);
    const rGpu = spawnSync('node', ['scripts/cham-cheo-phan-a-3099-gpu.mjs', ...args], { encoding: 'utf8' });
    assert.equal(rGpu.status, 2, `GPU CLI phai thoat ma 2 cho ${args.join(' ')}, nhan status=${rGpu.status}`);
  }

  const saved = luuEnv();
  const seenBodies = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seenBodies.push(JSON.parse(raw || '{}'));
      const usr = JSON.parse(seenBodies[seenBodies.length - 1].messages.find((m) => m.role === 'user').content);
      const danhGia = usr.mucCanCham.map((m) => ({ id: m.id, ketLuan: 'DAT', lyDo: 'ok', nhomDeNghi: '' }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ danhGia }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-norepeat-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ra.jsonl');
  try {
    fs.writeFileSync(tepVao, JSON.stringify({
      id: 'gpu3099:0101:01',
      nhom4: '0101',
      loi: 'Ngựa cái thuần chủng dùng để gây giống trang trại',
      loai: 'DIEN_HINH',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      nguon: ['bieu:0101'],
    }) + '\n', 'utf8');
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';
    await chayChamCheoPhanAGpu({ vao: tepVao, ra: tepRa, choPhepTrongTam: true });
    assert.equal('repeat_penalty' in seenBodies[0], false, 'khong gui repeat_penalty toi /v1/chat/completions');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await ca('8. Loc cham cheo loai lech loi (chuaCham), thieu loi, dong chua cham, ketLuan la, trung id, va tep cham rong xuat 0 dong', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-lech-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepCham = path.join(tmpDir, 'cham.jsonl');
  const tepRong = path.join(tmpDir, 'cham-rong.jsonl');
  const outRongDir = path.join(tmpDir, 'out-rong');
  const outLechDir = path.join(tmpDir, 'out-lech');
  try {
    const mauVao = [
      { id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa cái thuần chủng dùng để gây giống trang trại', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['bieu:0101'] },
      { id: 'gpu3099:0101:02', nhom4: '0101', loi: 'Lừa đực giống dùng phối giống trang trại đã sửa chữ mới', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['bieu:0101'] },
      { id: 'gpu3099:3601:dn1', nhom4: '3912', loi: 'Bông nitrocellulose dạng nguyên sinh là dẫn xuất hóa học của xenlulo', loai: 'DE_NHAM', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['so-tay:3601', 'bieu:3912'], trich: 'Nitrocellulose (nhóm 39.12)' },
      { id: 'gpu3099:8431:dn3', nhom4: '8708', loi: 'Đĩa phanh dùng chung cho xe tải và máy ủi đất', loai: 'DE_NHAM', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['so-tay:8431', 'bieu:8708'], trich: 'nhóm 87.08' },
      { id: 'gpu3099:8434:dn2', nhom4: '8418', loi: 'Thùng làm lạnh sữa có gắn thiết bị bay hơi của khối làm lạnh', loai: 'DE_NHAM', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['so-tay:8434', 'bieu:8418'], trich: 'nhóm 84.18' },
      { id: 'gpu3099:8516:01', nhom4: '8516', loi: 'Máy sấy tóc ion âm gấp gọn công suất lớn dùng gia đình', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG', nguon: ['bieu:8516'] },
    ];
    fs.writeFileSync(tepVao, `${mauVao.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

    // 01: DAT khop ca NFD + khoang trang thua (duoc giu)
    // 02: DAT nhung loi cu khac loi moi (lechLoi -> chuaCham, bi loai)
    // dn1: ketLuan la 'DUYET' (bi loai)
    // dn3: trung id trong tep cham (SAI roi DAT -> giu SAI, bi loai)
    // dn2: ban cham thieu truong loi (lechLoi -> chuaCham, bi loai)
    // 8516:01: khong co trong tep cham (chuaCham, bi loai)
    const dongCham = [
      { id: 'gpu3099:0101:01', nhom4: '0101', loi: '  Ngựa cái thuần chủng   dùng để gây giống trang trại '.normalize('NFD'), ketLuan: 'DAT', lyDo: 'ok' },
      { id: 'gpu3099:0101:02', nhom4: '0101', loi: 'Lừa đực giống bản nháp cũ chưa sửa', ketLuan: 'DAT', lyDo: 'ok cu' },
      { id: 'gpu3099:3601:dn1', nhom4: '3912', loi: mauVao[2].loi, ketLuan: 'DUYET', lyDo: 'nhan la' },
      { id: 'gpu3099:8431:dn3', nhom4: '8708', loi: mauVao[3].loi, ketLuan: 'SAI', lyDo: 'sai truoc' },
      { id: 'gpu3099:8431:dn3', nhom4: '8708', loi: mauVao[3].loi, ketLuan: 'DAT', lyDo: 'dat sau khong duoc thang' },
      { id: 'gpu3099:8434:dn2', nhom4: '8418', ketLuan: 'DAT', lyDo: 'thieu truong loi' },
    ];
    fs.writeFileSync(tepCham, `${dongCham.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

    const { map, soDongTrungId } = docBanDoChamCheo(tepCham);
    assert.equal(soDongTrungId, 1);
    const kiem = kiemLoPhanA3099(tepVao);
    assert.equal(kiem.soDat, 6);

    const loc = locTheoChamCheo(kiem.dongDat, map);
    assert.equal(loc.dongGiu.length, 1);
    assert.equal(loc.dongGiu[0].id, 'gpu3099:0101:01');
    assert.equal(loc.thongKe.soDat, 1);
    assert.equal(loc.thongKe.soSai, 1);
    assert.equal(loc.thongKe.ketLuanLa, 1);
    assert.equal(loc.thongKe.chuaCham, 3, '0101:02 (lech loi) + 8434:dn2 (thieu loi) + 8516:01 (chua cham)');
    assert.equal(loc.thongKe.lechLoi, 2);

    const cliLech = execFileSync('node', [
      'scripts/kiem-va-rap-phan-a-3099.mjs',
      `--vao=${tepVao}`,
      `--tep-cham-cheo=${tepCham}`,
      `--xuat-day=${outLechDir}`,
      '--json',
    ], { encoding: 'utf8' });
    const bcLech = JSON.parse(cliLech);
    assert.equal(bcLech.chamCheo.soDat, 1);
    assert.equal(bcLech.chamCheo.chuaCham, 3);
    assert.equal(bcLech.chamCheo.lechLoi, 2);
    assert.equal(bcLech.rapG10.tongViDu, 1);

    // Tep cham rong xuat 0 dong va EXIT=0
    fs.writeFileSync(tepRong, '\n', 'utf8');
    const rRong = spawnSync('node', [
      'scripts/kiem-va-rap-phan-a-3099.mjs',
      `--vao=${tepVao}`,
      `--tep-cham-cheo=${tepRong}`,
      `--xuat-day=${outRongDir}`,
      '--json',
    ], { encoding: 'utf8' });
    assert.equal(rRong.status, 0, `tep cham rong phai thoat 0, stderr=${rRong.stderr}`);
    const bcRong = JSON.parse(rRong.stdout);
    assert.equal(bcRong.chamCheo.soDat, 0);
    assert.equal(bcRong.chamCheo.chuaCham, 6);
    assert.equal(bcRong.rapG10.tongViDu, 0);
    assert.equal(fs.readFileSync(path.join(outRongDir, 'all.jsonl'), 'utf8'), '');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await ca('9. Id trung trong 1 phan hoi giam khao khong de SAI->DAT thang + dem conThieuSauThuLai + chan resume lech loi', async () => {
  const batch = [
    { id: 'gpu3099:7109:04', nhom4: '7109', loi: 'Lá đồng mạ vàng làm tiếp điểm điện', loai: 'DIEN_HINH', ngonNgu: 'vi' },
    { id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa cái thuần chủng dùng gây giống', loai: 'DIEN_HINH', ngonNgu: 'vi' },
    { id: 'gpu3099:0101:02', nhom4: '0101', loi: 'Ngựa đực giống thuần chủng', loai: 'DIEN_HINH', ngonNgu: 'vi' },
    { id: 'gpu3099:0101:03', nhom4: '0101', loi: 'Lừa giống thuần chủng', loai: 'DIEN_HINH', ngonNgu: 'vi' },
  ];
  const chuan = chuanHoaKetLuanBatch(batch, {
    danhGia: [
      { id: 'gpu3099:7109:04', ketLuan: 'SAI', lyDo: 'loai tru ma dien' },
      { id: 'gpu3099:7109:04', ketLuan: 'DAT', lyDo: 'nhay sang dat' },
      { id: 'gpu3099:0101:01', ketLuan: 'DAT', lyDo: 'tam ok' },
      { id: 'gpu3099:0101:01', ketLuan: 'MO_HO', lyDo: 'thieu chi tiet' },
      { id: 'gpu3099:0101:02', ketLuan: 'DAT', lyDo: 'dat truoc' },
      { id: 'gpu3099:0101:02', ketLuan: 'KHONG_HOP_LE', lyDo: 'la sau' },
      { id: 'gpu3099:0101:03', ketLuan: 'DAT', lyDo: 'ok' },
    ],
  });
  assert.equal(chuan.daCham.length, 4);
  assert.equal(chuan.trungIdTrongPhanHoi, 3);
  const theoId = new Map(chuan.daCham.map((x) => [x.id, x]));
  assert.equal(theoId.get('gpu3099:7109:04').ketLuan, 'SAI');
  assert.match(theoId.get('gpu3099:7109:04').lyDo, /mau thuan id trung/);
  assert.equal(theoId.get('gpu3099:0101:01').ketLuan, 'MO_HO');
  assert.equal(theoId.get('gpu3099:0101:02').ketLuan, 'MO_HO');
  assert.equal(theoId.get('gpu3099:0101:03').ketLuan, 'DAT');

  const saved = luuEnv();
  let callCount = 0;
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      callCount += 1;
      const reqBody = JSON.parse(raw || '{}');
      const usr = JSON.parse(reqBody.messages.find((m) => m.role === 'user').content);
      const ids = usr.mucCanCham.map((m) => m.id);
      // Lan 1 bo sot 1 dong; lan 2 (thu lai) van bo sot dong do
      const out = callCount === 1
        ? [{ id: ids[0], ketLuan: 'DAT', lyDo: 'ok', nhomDeNghi: '' }]
        : [];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ danhGia: out }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3099-cc-thieu-'));
  const tepVao = path.join(tmpDir, 'vao.jsonl');
  const tepRa = path.join(tmpDir, 'ra.jsonl');
  try {
    fs.writeFileSync(tepVao, [
      JSON.stringify({ id: 'gpu3099:0101:01', nhom4: '0101', loi: 'Ngựa cái thuần chủng dùng để gây giống trang trại', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN', nguon: ['bieu:0101'] }),
      JSON.stringify({ id: 'gpu3099:0101:02', nhom4: '0101', loi: 'Ngựa đực giống thuần chủng dùng để phối giống trang trại', loai: 'DIEN_HINH', ngonNgu: 'vi', mucChiTiet: 'TEN', nguon: ['bieu:0101'] }),
    ].join('\n') + '\n', 'utf8');
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen4:35b-a3b';

    const kq = await chayChamCheoPhanAGpu({ vao: tepVao, ra: tepRa, choPhepTrongTam: true });
    assert.equal(callCount, 2, 'phai thu lai 1 lan cho dong thieu');
    assert.equal(kq.daGhiMoi, 1);
    assert.equal(kq.conThieuSauThuLai, 1, 'phai dem so dong con thieu sau lan thu lai');

    // Sua loi trong --vao nhung van dung lai --ra cu phai bao loi lech loi
    fs.writeFileSync(tepVao, JSON.stringify({
      id: 'gpu3099:0101:01',
      nhom4: '0101',
      loi: 'Mo ta ngua moi da thay doi hoan toan',
      loai: 'DIEN_HINH',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      nguon: ['bieu:0101'],
    }) + '\n', 'utf8');
    await assert.rejects(
      () => chayChamCheoPhanAGpu({ vao: tepVao, ra: tepRa, choPhepTrongTam: true }),
      /lech loi/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

const tepKiemKhongPhanTram = [
  'scripts/cham-cheo-phan-a-3099-gpu.mjs',
  'scripts/kiem-va-rap-phan-a-3099.mjs',
  'scripts/test-cham-cheo-phan-a-3099-gpu.mjs',
].filter((p) => fs.readFileSync(p).includes(0x25));
assert.equal(tepKiemKhongPhanTram.length, 0, `khong duoc chua ky tu 0x25: ${tepKiemKhongPhanTram.join(', ')}`);

console.log(`${dat}/${dat + hong} passed, ${hong} failed`);
process.exit(hong === 0 ? 0 : 1);
