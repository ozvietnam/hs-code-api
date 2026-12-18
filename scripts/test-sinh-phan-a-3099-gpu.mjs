#!/usr/bin/env node
/**
 * scripts/test-sinh-phan-a-3099-gpu.mjs — Kiem thu sinh-phan-a-3099-gpu.mjs (#3099 Lo 3 ADR-0043).
 * Tat dinh 100, 0 LLM that, 0 du lieu rieng tu, 0 ky tu phan tram ASCII.
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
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
  napTaiNguyenCongKhai,
  phanTichThamSo,
  taoTaiLieuCongKhaiNhom,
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
    const p = phanTichThamSo(['--vao', tepVao, '--ra', tepRa, '--lo=b2', '--tu-cham', '--min-pass-rate=0.95']);
    assert.equal(p.maxTokens, 4096);
    assert.equal(p.lo, 'b2');
    assert.equal(p.tuCham, true);
    assert.equal(p.minPassRate, 0.95);

    const kq = await chaySinhPhanAGpu({ ra: tepRa, vao: tepVao, gioiHan: 1, lo: 'b2', tuCham: true, minPassRate: 0.95, goiLlm: giaLlm });
    assert.ok(seenMaxTokens.every((n) => n >= 4096));
    assert.equal(kq.tuCham.dat, true);
    assert.equal(docTrangThaiResume(tepRa).nhomDaXong.has('0101'), true);
    assert.match(fs.readFileSync(tepRa, 'utf8'), /"id":"gpu3099b2:0101:01"/);

    // Chay thieu so nhom muc tieu (1/2 = 0.5 < 0.95) thi --tu-cham phai danh truot va dat process.exitCode=1.
    const chamThieu = tuChamLoPhanA(tepRa, 2, { minPassRate: 0.95 });
    assert.equal(chamThieu.dat, false);
    assert.equal(chamThieu.tyLeNhom, 0.5);
  } finally {
    process.exitCode = 0;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
