#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-do-hoi-thoai-mo-hinh.mjs — Kiem tra #3057:
 *   --nguoi=MO_HINH:<ten> phai gui dung ten model toi 9Router/OpenAI (khong bo qua model
 *   hoac im lang roi ve KHONG_RO khi thieu cau hinh), kem thong ke moHinhGoi.
 *   Tat dinh 100, 0 LLM that, 0 mang ngoai (dung http server cuc bo 127.0.0.1).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { chayDoHoiThoai, docCauHinhMoHinh9Router, taoGoiMoHinhMacDinh } from './do-hoi-thoai.mjs';

const ENV_KEYS = [
  'OZ_9ROUTER_BASE_URL', 'OZ_9ROUTER_API_KEY', 'OZ_9ROUTER_ENV_FILE',
  'HERMES_BASE_URL', 'HERMES_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_API_KEY',
];

function luuEnv() {
  const saved = {};
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  return saved;
}
function xoaEnv() {
  for (const k of ENV_KEYS) delete process.env[k];
}
function khoiPhucEnv(saved) {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
}

await test('1. Thieu cau hinh khi truyen MO_HINH:<ten> phai bao loi ro ngay tu dau', async () => {
  const saved = luuEnv();
  try {
    xoaEnv();
    process.env.OZ_9ROUTER_ENV_FILE = path.join(os.tmpdir(), `khong-ton-tai-${Date.now()}.env`);
    await assert.rejects(
      () => taoGoiMoHinhMacDinh('oz-nhe'),
      /Thiếu cấu hình 9Router\/OpenAI.*oz-nhe/,
    );
  } finally {
    khoiPhucEnv(saved);
  }
});

await test('2. docCauHinhMoHinh9Router doc duoc OZ_9ROUTER_ENV_FILE khi chua export env', async () => {
  const saved = luuEnv();
  const tmpEnv = path.join(os.tmpdir(), `oz-9r-test-${Date.now()}.env`);
  try {
    xoaEnv();
    fs.writeFileSync(tmpEnv, 'OZ_9ROUTER_BASE_URL=http://127.0.0.1:45678/v1/\nOZ_9ROUTER_API_KEY="tok-test-123"\n');
    process.env.OZ_9ROUTER_ENV_FILE = tmpEnv;
    const cfg = docCauHinhMoHinh9Router();
    assert.equal(cfg.baseUrl, 'http://127.0.0.1:45678/v1');
    assert.equal(cfg.apiKey, 'tok-test-123');
  } finally {
    fs.rmSync(tmpEnv, { force: true });
    khoiPhucEnv(saved);
  }
});

await test('3. taoGoiMoHinhMacDinh gui dung model, tach data:[DONE], va dem loi HTTP 500', async () => {
  const saved = luuEnv();
  const seen = [];
  let mode = 'ok';
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || '{}') });
      if (mode === 'err') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'boom' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(`${JSON.stringify({ choices: [{ message: { content: '{"traLoi":[]}' } }] })}\ndata: [DONE]\n`);
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_9ROUTER_BASE_URL = `http://127.0.0.1:${port}/v1`;
    process.env.OZ_9ROUTER_API_KEY = 'secret-mock';

    const tk = {};
    const goi = await taoGoiMoHinhMacDinh('oz-nhe', tk);
    const out = await goi([{ role: 'system', content: 'sys' }, { role: 'user', content: 'usr' }]);
    assert.equal(out, '{"traLoi":[]}');
    assert.equal(seen[0].url, '/v1/chat/completions');
    assert.equal(seen[0].auth, 'Bearer secret-mock');
    assert.equal(seen[0].body.model, 'oz-nhe');
    assert.equal(tk.goi, 1);
    assert.equal(tk.thanhCong, 1);
    assert.equal(tk.loi, 0);

    mode = 'err';
    await assert.rejects(() => goi([{ role: 'user', content: 'u' }]), /HTTP 500/);
    assert.equal(tk.goi, 2);
    assert.equal(tk.thanhCong, 1);
    assert.equal(tk.loi, 1);
    assert.match(tk.loiDauTien, /HTTP 500/);
  } finally {
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('4. chayDoHoiThoai voi MO_HINH:oz-nhe gui model=oz-nhe va ghi moHinhGoi vao soLieu', async () => {
  const saved = luuEnv();
  const models = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      models.push(body.model);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ traLoi: [] }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_9ROUTER_BASE_URL = `http://127.0.0.1:${port}/v1`;
    process.env.OZ_9ROUTER_API_KEY = 'secret-mock';
    const kq = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'MO_HINH:oz-nhe',
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      gopBacCay: 12,
      buoc: 1,
      gioiHan: 1,
    });
    assert.equal(kq.dat, true);
    assert.ok(kq.soLieu.moHinhGoi, 'phai co moHinhGoi trong soLieu');
    assert.equal(kq.soLieu.moHinhGoi.tenMoHinh, 'oz-nhe');
    assert.ok(kq.soLieu.moHinhGoi.goi >= 1, 'phai goi it nhat 1 luot');
    assert.equal(kq.soLieu.moHinhGoi.thanhCong, kq.soLieu.moHinhGoi.goi);
    assert.equal(kq.soLieu.moHinhGoi.loi, 0);
    assert.ok(models.length >= 1 && models.every((m) => m === 'oz-nhe'));
  } finally {
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('5. docCauHinhMoHinh9Router chon theo cap cung nguon, khong tron HERMES_BASE_URL voi OPENAI_API_KEY', async () => {
  const saved = luuEnv();
  try {
    xoaEnv();
    process.env.OZ_9ROUTER_ENV_FILE = path.join(os.tmpdir(), `khong-ton-tai-${Date.now()}.env`);
    process.env.HERMES_BASE_URL = 'http://hermes.invalid/v1';
    process.env.OPENAI_API_KEY = 'sk-openai-bi-mat';

    const cfg = docCauHinhMoHinh9Router();
    assert.equal(cfg.baseUrl, '');
    assert.equal(cfg.apiKey, '');
    await assert.rejects(() => taoGoiMoHinhMacDinh('oz-nhe'), /Thiếu cấu hình 9Router\/OpenAI/);

    process.env.OPENAI_BASE_URL = 'https://api.openai.invalid/v1/';
    const cfg2 = docCauHinhMoHinh9Router();
    assert.equal(cfg2.baseUrl, 'https://api.openai.invalid/v1');
    assert.equal(cfg2.apiKey, 'sk-openai-bi-mat');
  } finally {
    khoiPhucEnv(saved);
  }
});
