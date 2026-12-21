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
import { chayDoHoiThoai, congTraLoiLechMoHinh, docCauHinhMoHinh9Router, inBaoCao, phanTichThamSo, taoGoiMoHinhMacDinh, tongHopKetQuaJsonl } from './do-hoi-thoai.mjs';

const ENV_KEYS = [
  'OZ_GPU_URL', 'OZ_GPU_MODEL', 'OZ_GPU_KEY', 'OZ_GPU_API_KEY',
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

await test('6. ADR-0043: OZ_GPU_URL + OZ_GPU_MODEL khong gui khoa that 9Router/OpenAI va 429/503 cho Retry-After', async () => {
  const saved = luuEnv();
  let luot = 0;
  const seen = [];
  const waits = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      luot += 1;
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || '{}') });
      if (luot === 1) {
        res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '7' });
        res.end(JSON.stringify({ error: 'busy' }));
        return;
      }
      if (luot === 2) {
        res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '3' });
        res.end(JSON.stringify({ error: 'loading' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '{"traLoi":[]}' } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';
    process.env.OZ_9ROUTER_BASE_URL = 'http://127.0.0.1:9/v1';
    process.env.OZ_9ROUTER_API_KEY = 'sk-that-cam-gui-sang-gpu';
    process.env.OPENAI_API_KEY = 'sk-openai-cam-gui-sang-gpu';

    const cfg = docCauHinhMoHinh9Router();
    assert.equal(cfg.baseUrl, `http://127.0.0.1:${port}/v1`);
    assert.equal(cfg.apiKey, 'oz-gpu-local', 'dungGpuUrl khong duoc lay khoa 9Router hay OpenAI');

    const tk = {};
    const goi = await taoGoiMoHinhMacDinh('OZ_GPU_MODEL', tk, {
      sleep: async (ms) => { waits.push(ms); },
    });
    const out = await goi([{ role: 'user', content: 'hi' }]);
    assert.equal(out, '{"traLoi":[]}');
    assert.equal(seen.length, 3);
    assert.equal(seen[0].auth, 'Bearer oz-gpu-local');
    assert.equal(seen[0].body.model, 'qwen3.5:9b');
    assert.deepEqual(waits, [7000, 3000]);
    assert.equal(tk.goi, 1);
    assert.equal(tk.thanhCong, 1);
    assert.equal(tk.loi, 0);
    assert.equal(tk.cho429Giay, 10);

    process.env.OZ_GPU_KEY = 'gpu-custom-tok';
    assert.equal(docCauHinhMoHinh9Router().apiKey, 'gpu-custom-tok');
  } finally {
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('7. ADR-0043: --ket-qua-jsonl ghi tung ca, chay tiep bo qua id cu, canh bao TONG MOT PHAN va --tong-tu-jsonl cong du', async () => {
  const saved = luuEnv();
  let calls = 0;
  const srv = http.createServer((req, res) => {
    req.on('data', () => {});
    req.on('end', () => {
      calls += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ traLoi: [] }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3057-jsonl-'));
  const tepJsonl = path.join(tmpDir, 'ket-qua.jsonl');
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';

    const parsed = phanTichThamSo(['--nguoi=MO_HINH:OZ_GPU_MODEL', `--ket-qua-jsonl=${tepJsonl}`, `--tong-tu-jsonl=${tepJsonl}`]);
    assert.equal(parsed.ketQuaJsonl, tepJsonl);
    assert.equal(parsed.tongTuJsonl, tepJsonl);

    const r1 = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'MO_HINH:OZ_GPU_MODEL',
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      gopBacCay: 12,
      buoc: 1,
      gioiHan: 2,
      ketQuaJsonl: tepJsonl,
    });
    assert.equal(r1.dat, true);
    assert.equal(r1.soLieu.ketQuaJsonl.daGhiMoi, 2);
    const callsAfterR1 = calls;
    assert.ok(callsAfterR1 >= 2);

    // Gia lap dong cuoi bi cat do khi ngat ngang giua chung: phai bo qua an toan, khong vo JSON.
    fs.appendFileSync(tepJsonl, '{"id":"bi-cat-ngang"', 'utf8');

    const r2 = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'MO_HINH:OZ_GPU_MODEL',
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      gopBacCay: 12,
      buoc: 1,
      gioiHan: 4,
      ketQuaJsonl: tepJsonl,
    });
    assert.equal(r2.dat, true);
    assert.equal(r2.soLieu.ketQuaJsonl.daXongTruoc, 2);
    assert.equal(r2.soLieu.ketQuaJsonl.boQuaResume, 2);
    assert.equal(r2.soLieu.ketQuaJsonl.daGhiMoi, 2);

    const printed = [];
    const origLog = console.log;
    console.log = (...args) => printed.push(args.join(' '));
    try { inBaoCao(r2); } finally { console.log = origLog; }
    assert.ok(printed.some((l) => l.includes('CANH BAO TONG MOT PHAN')), 'phai in canh bao tong mot phan khi resume');

    const tong = tongHopKetQuaJsonl(tepJsonl);
    assert.equal(tong.tongCa, 4);
    assert.equal(tong.soDongCatDo, 1);
    assert.equal(tong.dat, true);
    assert.equal(
      tong.chotDung + tong.coDieuKienChua + tong.coDieuKienLot + tong.chuyenGia + tong.thuLai + tong.treo,
      4,
    );
    assert.ok(calls > callsAfterR1, 'chay tiep chi goi cho 2 ca moi');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('8. ADR-0043: ca bi loi mo hinh khong bi ghi nham vao ketQuaJsonl va dung khi loi lien tiep >= 5 ca', async () => {
  const saved = luuEnv();
  const srv = http.createServer((req, res) => {
    req.on('data', () => {});
    req.on('end', () => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'gateway_down' }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3057-err-'));
  const tepJsonl = path.join(tmpDir, 'ket-qua.jsonl');
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';

    await assert.rejects(
      () => chayDoHoiThoai({
        bo: 'thu-sach-hai-phan',
        nguoi: 'MO_HINH:OZ_GPU_MODEL',
        dieuPhoi: 'ghep-chuoi',
        nhanDangNhom: true,
        boMaCu: true,
        gopBacCay: 12,
        buoc: 1,
        gioiHan: 10,
        ketQuaJsonl: tepJsonl,
      }),
      /Dừng vì mô hình lỗi liên tiếp 5 ca/,
    );
    const body = fs.existsSync(tepJsonl) ? fs.readFileSync(tepJsonl, 'utf8').trim() : '';
    const nonErrorLines = body ? body.split('\n').filter(Boolean) : [];
    assert.ok(nonErrorLines.length < 5, 'ca bi loi khong duoc ghi nham vao tep ket-qua.jsonl');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('9. tong-tu-jsonl tach chotSai: ca co tra loi lech (khach gia mo hinh) va ca khong lech (loi may); cong van chotSai === 0', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tach-chot-sai-'));
  try {
    const tep = path.join(tmpDir, 'ket-qua.jsonl');
    const dong = [
      { id: 'a', trangThai: 'chotSai', chotSai: 1, traLoiLech: 2 },
      { id: 'b', trangThai: 'chotSai', chotSai: 1, traLoiLech: 0 },
      { id: 'c', trangThai: 'chotDung', chotDung: 1, traLoiLech: 3 },
      { id: 'd', trangThai: 'chotSai', traLoiLech: 1 },
    ];
    fs.writeFileSync(tep, dong.map((x) => JSON.stringify(x)).join('\n') + '\n');
    const tong = tongHopKetQuaJsonl(tep);
    assert.equal(tong.chotSai, 3);
    assert.equal(tong.chotSaiCoTraLoiLech, 2);
    assert.equal(tong.chotSaiKhongLech, 1);
    assert.equal(tong.dat, false, 'cong giu nguyen: con chotSai la truot');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('9b. Chan truoc khi chay --nguoi=MO_HINH thieu --cong-khach-mo-hinh va ho tro --cong-khach-mo-hinh chay truc tiep', async () => {
  const { execFileSync } = await import('node:child_process');
  const { kiemTruocKhiChayMoHinh } = await import('./do-hoi-thoai.mjs');
  const saved = luuEnv();
  let calls = 0;
  const srv = http.createServer((req, res) => {
    calls += 1;
    res.writeHead(500);
    res.end('{}');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    assert.throws(
      () => kiemTruocKhiChayMoHinh(phanTichThamSo(['--nguoi=MO_HINH:qwen3.5:9b', '--bo=thu-sach-hai-phan'])),
      /CHẶN TRƯỚC KHI CHẠY/,
    );
    assert.throws(
      () => kiemTruocKhiChayMoHinh(phanTichThamSo(['--nguoi=MO_HINH:qwen3.5:9b', '--cau-s8'])),
      /CHẶN TRƯỚC KHI CHẠY/,
      '--cau-s8 thieu --cho-nhom-dung khong co tac dung nen van phai bi chan',
    );
    assert.equal(phanTichThamSo(['--nguoi=MO_HINH:qwen3.5:9b', '--cong-khach-mo-hinh']).congKhachMoHinh, true);
    assert.equal(phanTichThamSo(['--nguoi=MO_HINH:qwen3.5:9b', '--cong-chuan']).congChuan, true);
    assert.doesNotThrow(() => kiemTruocKhiChayMoHinh(phanTichThamSo(['--nguoi=MO_HINH:qwen3.5:9b', '--cho-nhom-dung', '--cau-s8'])));
    assert.throws(
      () => phanTichThamSo(['--nguoi=IM_LANG', '--cong-khach-mo-hinh']),
      /chỉ dùng cùng --tong-tu-jsonl/,
    );

    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';
    let exit1ThieuCong = false;
    try {
      execFileSync(process.execPath, ['scripts/do-hoi-thoai.mjs', '--nguoi=MO_HINH:qwen3.5:9b', '--gioi-han=1'], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (e) {
      exit1ThieuCong = e.status === 1 && String(e.stderr || '').includes('CHẶN TRƯỚC KHI CHẠY');
    }
    assert.equal(exit1ThieuCong, true, 'CLI MO_HINH thieu --cong-khach-mo-hinh phai thoat ma 1 ngay truoc khi goi mo hinh');
    assert.equal(calls, 0, 'tuyet doi khong duoc goi HTTP toi mo hinh khi bi chan truoc khi chay');

    const goiChonNhanhDau = async (msgs) => {
      const u = JSON.parse(msgs.find((x) => x.role === 'user').content);
      const q = (u.cauHoi || [])[0];
      const opt = q?.luaChon?.find((o) => o.value !== 'KHONG_RO');
      return JSON.stringify({
        traLoi: q && opt ? [{ khoa: q.khoa, giaTri: opt.value, trich: (u.hoSoThat || '').slice(0, 12) }] : [],
      });
    };

    const kMacDinh = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      buoc: 1,
      gioiHan: 1,
      choNhomDung: true,
      cauS8: true,
      nguoi: 'MO_HINH:mock',
      goiMoHinh: goiChonNhanhDau,
    });
    assert.equal(kMacDinh.soLieu.chotSai, 1);
    assert.equal(kMacDinh.soLieu.chotSaiCoTraLoiLech, 1);
    assert.equal(kMacDinh.soLieu.chotSaiKhongLech, 0);
    assert.equal(kMacDinh.dat, false, 'khong bat --cong-khach-mo-hinh: chotSai=1 lam dat=false');

    const kCongKhach = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      buoc: 1,
      gioiHan: 1,
      choNhomDung: true,
      cauS8: true,
      nguoi: 'MO_HINH:mock',
      congKhachMoHinh: true,
      goiMoHinh: goiChonNhanhDau,
    });
    assert.equal(kCongKhach.soLieu.chotSai, 1);
    assert.equal(kCongKhach.soLieu.chotSaiCoTraLoiLech, 1);
    assert.equal(kCongKhach.soLieu.chotSaiKhongLech, 0);
    assert.equal(kCongKhach.soLieu.cong, 'khach-mo-hinh');
    assert.equal(kCongKhach.dat, true, '--cong-khach-mo-hinh voi chotSaiKhongLech=0 phai dat=true');

    const dongIn = [];
    const origLog = console.log;
    console.log = (...a) => dongIn.push(a.join(' '));
    try { inBaoCao(kCongKhach); } finally { console.log = origLog; }
    assert.ok(dongIn.some((l) => l.includes('chotSaiCoTraLoiLech=1') && l.includes('cong=khach-mo-hinh')));
    assert.ok(dongIn.some((l) => l.startsWith('PASS thuoc-do-hoi-thoai')));

    const kImLang = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      buoc: 1,
      gioiHan: 1,
      nguoi: 'IM_LANG',
      congKhachMoHinh: true,
    });
    assert.equal(kImLang.soLieu.cong, undefined, 'IM_LANG khong duoc ap cong khach-mo-hinh');
  } finally {
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('10. --cong-khach-mo-hinh: cong doc chotSaiKhongLech === 0; mac dinh van chotSai === 0; chi dung kem --tong-tu-jsonl', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cong-khach-mo-hinh-'));
  try {
    const tep = path.join(tmpDir, 'ket-qua.jsonl');
    const chiLech = [
      { id: 'a', trangThai: 'chotSai', chotSai: 1, traLoiLech: 2 },
      { id: 'c', trangThai: 'chotDung', chotDung: 1, traLoiLech: 3 },
    ];
    fs.writeFileSync(tep, chiLech.map((x) => JSON.stringify(x)).join('\n') + '\n');
    const macDinh = tongHopKetQuaJsonl(tep);
    assert.equal(macDinh.cong, 'mac-dinh');
    assert.equal(macDinh.dat, false, 'mac dinh: con chotSai la truot');
    const khach = tongHopKetQuaJsonl(tep, { congKhachMoHinh: true });
    assert.equal(khach.cong, 'khach-mo-hinh');
    assert.equal(khach.chotSaiCoTraLoiLech, 1);
    assert.equal(khach.dat, true, 'chi chot sai do khach tra loi lech: dat cong khach mo hinh');
    fs.appendFileSync(tep, JSON.stringify({ id: 'b', trangThai: 'chotSai', chotSai: 1, traLoiLech: 0 }) + '\n');
    assert.equal(tongHopKetQuaJsonl(tep, { congKhachMoHinh: true }).dat, false, 'may tu chot sai khi khach tra loi dung: truot');
    fs.writeFileSync(tep, JSON.stringify({ id: 'x', trangThai: 'chotSai', chotSai: 1, traLoiLech: 1, treo: 1 }) + '\n');
    assert.equal(tongHopKetQuaJsonl(tep, { congKhachMoHinh: true }).dat, false, 'treo van chan');
    assert.equal(phanTichThamSo([`--tong-tu-jsonl=${tep}`, '--cong-khach-mo-hinh']).congKhachMoHinh, true);
    assert.equal(phanTichThamSo([`--tong-tu-jsonl=${tep}`]).congKhachMoHinh, undefined);
    assert.throws(() => phanTichThamSo(['--cong-khach-mo-hinh']), /chỉ dùng cùng --tong-tu-jsonl/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('12. ADR-0043: do-hoi-thoai giu nguyen mac dinh (khong gay moc 235/531), ghi thamSoGui vao jsonl/--tong-tu-jsonl va ho tro --cong-gpu-api-chat', async () => {
  const saved = luuEnv();
  const seen = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seen.push({ url: req.url, body: JSON.parse(raw || '{}') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url === '/api/chat') {
        res.end(JSON.stringify({ message: { content: JSON.stringify({ traLoi: [] }) } }));
        return;
      }
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ traLoi: [] }) } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-3174-ts-'));
  const tepDefault = path.join(tmpDir, 'default.jsonl');
  const tepApiChat = path.join(tmpDir, 'apichat.jsonl');
  try {
    const { port } = srv.address();
    xoaEnv();
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}`;
    process.env.OZ_GPU_MODEL = 'qwen3.5:9b';

    const tkDef = {};
    const goiDef = await taoGoiMoHinhMacDinh('OZ_GPU_MODEL', tkDef);
    await goiDef([{ role: 'user', content: 'hi' }]);
    assert.equal(seen[0].url, '/v1/chat/completions');
    assert.equal(seen[0].body.max_tokens, 400);
    assert.equal(seen[0].body.repeat_penalty, undefined);
    assert.deepEqual(tkDef.thamSoGui, {
      cheDo: 'openai',
      endpoint: '/v1/chat/completions',
      maxTokens: 400,
      temperature: 0.1,
    });

    await assert.rejects(
      () => taoGoiMoHinhMacDinh('qwen3.5:9b', {}, { repeatPenalty: 1.1 }),
      /cong-gpu-api-chat/,
    );

    const rDef = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'MO_HINH:OZ_GPU_MODEL',
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      gopBacCay: 12,
      buoc: 1,
      gioiHan: 1,
      ketQuaJsonl: tepDefault,
    });
    assert.equal(rDef.soLieu.moHinhGoi.thamSoGui.maxTokens, 400);
    const tongDef = tongHopKetQuaJsonl(tepDefault);
    assert.equal(tongDef.thamSoGui.maxTokens, 400);
    assert.equal(tongDef.thamSoGui.endpoint, '/v1/chat/completions');

    const parsedFlags = phanTichThamSo([
      '--nguoi=MO_HINH:OZ_GPU_MODEL',
      '--cong-gpu-api-chat',
      '--max-tokens-mo-hinh=4096',
      '--chong-lap=1.1',
    ]);
    assert.equal(parsedFlags.congGpuApiChat, true);
    assert.equal(parsedFlags.maxTokensMoHinh, 4096);
    assert.equal(parsedFlags.chongLap, 1.1);

    const rApiChat = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'MO_HINH:OZ_GPU_MODEL',
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      gopBacCay: 12,
      buoc: 1,
      gioiHan: 1,
      ketQuaJsonl: tepApiChat,
      ...parsedFlags,
    });
    const lastSeen = seen[seen.length - 1];
    assert.equal(lastSeen.url, '/api/chat');
    assert.equal(lastSeen.body.options.num_predict, 4096);
    assert.equal(lastSeen.body.options.repeat_penalty, 1.1);
    assert.equal(rApiChat.soLieu.moHinhGoi.thamSoGui.endpoint, '/api/chat');
    assert.equal(rApiChat.soLieu.moHinhGoi.thamSoGui.repeatPenalty, 1.1);

    const tongChat = tongHopKetQuaJsonl(tepApiChat);
    assert.deepEqual(tongChat.thamSoGui, {
      cheDo: 'ollama',
      endpoint: '/api/chat',
      maxTokens: 4096,
      temperature: 0.1,
      repeatPenalty: 1.1,
    });

    // Edge case 1: OZ_GPU_URL co duoi /v1 van phai gui /api/chat khi bat --cong-gpu-api-chat.
    process.env.OZ_GPU_URL = `http://127.0.0.1:${port}/v1`;
    const tkV1Suffix = {};
    const goiV1Suffix = await taoGoiMoHinhMacDinh('qwen3.5:9b', tkV1Suffix, {
      congGpuApiChat: true,
      repeatPenalty: 1.1,
    });
    await goiV1Suffix([{ role: 'user', content: 'hi' }]);
    assert.equal(seen[seen.length - 1].url, '/api/chat');
    assert.equal(seen[seen.length - 1].body.options.repeat_penalty, 1.1);
    assert.equal(tkV1Suffix.thamSoGui.endpoint, '/api/chat');
    assert.equal(tkV1Suffix.thamSoGui.repeatPenalty, 1.1);

    // Edge case 2: --cong-gpu-api-chat thieu OZ_GPU_URL phai bao loi thay vi roi ve /v1/chat/completions.
    xoaEnv();
    process.env.OZ_9ROUTER_BASE_URL = `http://127.0.0.1:${port}/v1`;
    process.env.OZ_9ROUTER_API_KEY = 'sk-test';
    await assert.rejects(
      () => taoGoiMoHinhMacDinh('qwen3.5:9b', {}, { congGpuApiChat: true }),
      /OZ_GPU_URL/,
    );

    // Edge case 3: tep JSONL tron dong cu thieu thamSoGui voi dong moi co thamSoGui -> tronThamSoGui=true.
    const tepTron = path.join(tmpDir, 'tron.jsonl');
    const dongCu = JSON.stringify({ id: 'old-1', trangThai: 'chotDung', chotDung: 1 });
    const dongMoi = fs.readFileSync(tepApiChat, 'utf8').trim().split('\n')[0];
    fs.writeFileSync(tepTron, `${dongCu}\n${dongMoi}\n`, 'utf8');
    const tongTron = tongHopKetQuaJsonl(tepTron);
    assert.equal(tongTron.tronThamSoGui, true);
    assert.equal(tongTron.soDongThieuThamSoGui, 1);
    assert.equal(tongTron.thamSoGui, undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});

await test('11. #278/#3057: cua S8 dem traLoiLech khi MO_HINH chon sai (ca 84149029:2943/TCHQ-TXNK) va ghi dung trangThai/dung8So vao jsonl', async () => {
  const soLieuDon = { traLoiLech: 0 };
  const cauDon = [{
    khoa: 'lopDiBang:bieu:841490:09741e0f',
    luaChon: [
      { value: 'LC_1', labelVi: 'Của quạt', giu: ['84149021', '84149022', '84149029'] },
      { value: 'LC_8', labelVi: 'Của máy bơm hoặc máy nén khác', giu: ['84149090'] },
    ],
  }];
  assert.equal(congTraLoiLechMoHinh(soLieuDon, 'TIEN_TRI', cauDon, { duKien: [{ khoa: cauDon[0].khoa, giaTri: 'LC_8' }] }, { maDung: '84149029' }), 0);
  assert.equal(congTraLoiLechMoHinh(soLieuDon, 'MO_HINH:qwen3.5:9b', cauDon, { duKien: [{ khoa: cauDon[0].khoa, giaTri: 'LC_1' }] }, { maDung: '84149029' }), 0);
  assert.equal(congTraLoiLechMoHinh(soLieuDon, 'MO_HINH:qwen3.5:9b', cauDon, { duKien: [{ khoa: cauDon[0].khoa, giaTri: 'LC_8' }] }, { maDung: '84149029' }), 1);
  assert.equal(soLieuDon.traLoiLech, 1);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 's8-tra-loi-lech-'));
  try {
    const tepLech = path.join(tmpDir, 's8-lech.jsonl');
    const rLech = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      buoc: 1,
      choNhomDung: true,
      cauS8: true,
      chiIds: ['84149029:2943/TCHQ-TXNK'],
      nguoi: 'MO_HINH:mock',
      ketQuaJsonl: tepLech,
      goiMoHinh: async (msgs) => {
        const body = JSON.parse(msgs.find((m) => m.role === 'user').content);
        const traLoi = (body.cauHoi || []).map((c) => ({
          khoa: c.khoa,
          giaTri: c.khoa === 'lopDiBang:bieu:841490:09741e0f' ? 'LC_8' : 'KHONG_RO',
          trich: 'nhập khẩu riêng rẽ',
        }));
        return JSON.stringify({ traLoi });
      },
    });
    assert.equal(rLech.soLieu.chotSai, 1);
    assert.equal(rLech.soLieu.traLoiLech, 1, 'S8 phai ghi nhan 1 traLoiLech khi MO_HINH chon LC_8 thay vi LC_1');
    const dongLech = JSON.parse(fs.readFileSync(tepLech, 'utf8').trim());
    assert.equal(dongLech.id, '84149029:2943/TCHQ-TXNK');
    assert.equal(dongLech.trangThai, 'chotSai');
    assert.equal(dongLech.giuNhomDung, false);
    assert.equal(dongLech.dung8So, false);
    assert.equal(dongLech.traLoiLech, 1);
    const tongLech = tongHopKetQuaJsonl(tepLech, { congKhachMoHinh: true });
    assert.equal(tongLech.chotSaiCoTraLoiLech, 1);
    assert.equal(tongLech.chotSaiKhongLech, 0);
    assert.equal(tongLech.dat, true);

    const tepDung = path.join(tmpDir, 's8-dung.jsonl');
    const traLoiChuan = {
      'lopDiBang:bieu:841490:09741e0f': 'LC_1',
      'lopDiBang:bieu:8414902:56d8916b': 'LC_2',
      'lopDiBang:bieu:8414902:5c4c5178': 'LC_2',
    };
    const rDung = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      buoc: 1,
      choNhomDung: true,
      cauS8: true,
      chiIds: ['84149029:2943/TCHQ-TXNK'],
      nguoi: 'MO_HINH:mock',
      ketQuaJsonl: tepDung,
      goiMoHinh: async (msgs) => {
        const body = JSON.parse(msgs.find((m) => m.role === 'user').content);
        const traLoi = (body.cauHoi || []).map((c) => ({
          khoa: c.khoa,
          giaTri: traLoiChuan[c.khoa] || 'KHONG_RO',
          trich: 'nhập khẩu riêng rẽ',
        }));
        return JSON.stringify({ traLoi });
      },
    });
    assert.equal(rDung.soLieu.chotDung, 1);
    assert.equal(rDung.soLieu.chotSai, 0);
    assert.equal(rDung.soLieu.traLoiLech, 0);
    const dongDung = JSON.parse(fs.readFileSync(tepDung, 'utf8').trim());
    assert.equal(dongDung.trangThai, 'chotDung');
    assert.equal(dongDung.dung8So, true);
    assert.equal(dongDung.giuNhomDung, true);
    assert.equal(dongDung.traLoiLech, 0);
    assert.equal(tongHopKetQuaJsonl(tepDung, { congKhachMoHinh: true }).dat, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('13. ADR-0043: OZ_GPU_URL co cap nhay bao ngoai van goi duoc --cong-gpu-api-chat (/api/chat)', async () => {
  const saved = luuEnv();
  const seen = [];
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seen.push({ url: req.url, body: JSON.parse(raw || '{}') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: { content: JSON.stringify({ traLoi: [] }) } }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { port } = srv.address();
    for (const rawUrl of [`"http://127.0.0.1:${port}"`, `'http://127.0.0.1:${port}/v1/'`]) {
      xoaEnv();
      process.env.OZ_GPU_URL = rawUrl;
      process.env.OZ_GPU_MODEL = 'qwen3.5:9b';
      const tk = {};
      const goi = await taoGoiMoHinhMacDinh('OZ_GPU_MODEL', tk, {
        congGpuApiChat: true,
        repeatPenalty: 1.0,
      });
      const out = await goi([{ role: 'user', content: 'hi' }]);
      assert.equal(out, '{"traLoi":[]}');
      const last = seen[seen.length - 1];
      assert.equal(last.url, '/api/chat');
      assert.equal(last.body.options.repeat_penalty, 1.0);
      assert.equal(tk.thamSoGui.endpoint, '/api/chat');
      assert.equal(tk.thamSoGui.repeatPenalty, 1.0);
    }
  } finally {
    await new Promise((r) => srv.close(r));
    khoiPhucEnv(saved);
  }
});
