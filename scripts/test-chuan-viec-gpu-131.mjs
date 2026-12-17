#!/usr/bin/env node
/**
 * scripts/test-chuan-viec-gpu-131.mjs — Kiem tra chuan mau dang ky viec GPU .131 (#68+, 17/12/2026).
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  xacDinhEndpointGpu,
  thamSoMoHinhGpuChuan,
  taoThanYeuCauGpu,
  kiemPhieuDangKyGpu,
  taoLenhDangKyGpu,
} from './chuan-viec-gpu-131.mjs';

const PHIEU_CHUAN = Object.freeze({
  ten: 'cham-cheo-351-ca-lech-nhom',
  chu: 'hs-code-api',
  thuMuc: '/home/oz/gpu-viec/hs-code-api/cham-cheo-351-ca',
  vao: '/home/oz/gpu-viec/hs-code-api/cham-cheo-351-ca/vao.jsonl',
  ketQua: 'ket-qua.jsonl',
  moHinh: 'gemma4:31b',
  luong: 1,
  uocPhut: 120,
  chiDem: true,
  lenh: 'cd repo && node scripts/viec.mjs --vao="$PWD/vao.jsonl" --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/tu-cham.mjs "$OZ_GPU_KET_QUA"',
  docKetQua: 'Tu lenh hs-code-api doc ~/gpu-viec/hs-code-api/cham-cheo-351-ca/ket-qua.jsonl; dat 50/50 moi mo PR.',
  boThiMat: 'Khong kiem cheo duoc 351 ca chon nham nhom khien nguoi dung tiep tuc nhan nhom sai nganh hang.',
  moTaCeo: 'Kiểm tra lại ba trăm năm mươi mốt ca từng chọn lệch ngành hàng để lọc đúng nhóm trước khi dạy.',
});

await test('1. Phieu chuan 10/10 vuot cong va sinh dung lenh gpu-viec dang-ky', () => {
  const kq = kiemPhieuDangKyGpu(PHIEU_CHUAN);
  assert.equal(kq.dat, true, kq.loi.join('; '));
  assert.equal(kq.canhBao.length, 0);
  const cmd = taoLenhDangKyGpu(PHIEU_CHUAN);
  assert.match(cmd, /^gpu-viec dang-ky /);
  assert.ok(cmd.includes('--vao '));
  assert.ok(cmd.includes('--chi-dem'));
  assert.ok(cmd.includes('--mo-ta-ceo '));
});

await test('2. Bat cac loi that 17/12: thieu --vao, mo-ta-ceo lot ky thuat/card/model/ASCII-pct, bo-thi-mat ne', () => {
  const kqThieuVao = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, vao: '' });
  assert.equal(kqThieuVao.dat, false);
  assert.ok(kqThieuVao.loi.some((x) => x.includes('--vao')));

  for (const cauBad of [
    'Đo G14 với qwen3.5:9b trên card 16g ghi ket-qua.jsonl cho lô một.',
    'Kiểm tra tỷ lệ đạt 80' + String.fromCharCode(37) + ' dữ liệu hỏi đáp hàng hóa xuất nhập khẩu.',
    'Kiem tra mo ta hang hoa khong dau tieng Viet nhung du hai muoi ky tu.',
  ]) {
    const kq = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, moTaCeo: cauBad });
    assert.equal(kq.dat, false, `Phai chan cau: ${cauBad}`);
  }

  const kqBoThiMat = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, boThiMat: 'Không dữ liệu khách hàng' });
  assert.equal(kqBoThiMat.dat, false);
  assert.ok(kqBoThiMat.loi.some((x) => x.includes('--bo-thi-mat')));
});

await test('3. Chan cong tho 11434/11436/1234, thieu OZ_GPU_* va thieu cong tu cham cuoi lenh', () => {
  const kqCongTho = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    lenh: 'OZ_GPU_URL=http://127.0.0.1:11434 node scripts/a.mjs --ket="$OZ_GPU_KET_QUA" && node scripts/tu-cham.mjs',
  });
  assert.equal(kqCongTho.dat, false);
  assert.ok(kqCongTho.loi.some((x) => x.includes('11434')));

  const kqThieuTuCham = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    lenh: 'node scripts/a.mjs --ket="$OZ_GPU_KET_QUA"',
  });
  assert.equal(kqThieuTuCham.dat, false);
  assert.ok(kqThieuTuCham.loi.some((x) => x.includes('tu cham')));

  const kq72gBanNgay = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, chiDem: false });
  assert.equal(kq72gBanNgay.dat, true);
  assert.ok(kq72gBanNgay.canhBao.some((x) => x.includes('--chi-dem')));
});

await test('4. Kiem tep vao.jsonl that tren dia bat buoc co id duy nhat', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-chuan-gpu-'));
  try {
    const vaoHopLe = path.join(tmpDir, 'vao.jsonl');
    fs.writeFileSync(vaoHopLe, '{"id":"a1","ten":"bom"}\n{"id":"a2","ten":"van"}\n');
    assert.equal(kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, vao: vaoHopLe }, { kiemTraTepVao: true }).dat, true);

    const vaoTrung = path.join(tmpDir, 'trung.jsonl');
    fs.writeFileSync(vaoTrung, '{"id":"a1"}\n{"id":"a1"}\n');
    const kqTrung = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, vao: vaoTrung }, { kiemTraTepVao: true });
    assert.equal(kqTrung.dat, false);
    assert.ok(kqTrung.loi.some((x) => x.includes('trung id')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

await test('5. Endpoint va tham so chuan cho gemma4 (>=4096) & qwen3.5 (repeat_penalty=1.1)', () => {
  assert.deepEqual(xacDinhEndpointGpu('http://192.168.1.131:11439'), {
    url: 'http://192.168.1.131:11439/api/chat',
    mode: 'ollama',
  });
  assert.deepEqual(xacDinhEndpointGpu('http://192.168.1.131:11437/v1'), {
    url: 'http://192.168.1.131:11437/v1/chat/completions',
    mode: 'openai',
  });

  const pGemma = thamSoMoHinhGpuChuan('gemma4:31b', { maxTokens: 512 });
  assert.equal(pGemma.max_tokens, 4096);
  assert.equal(pGemma.repeat_penalty, undefined);

  const pQwen = thamSoMoHinhGpuChuan('qwen3.5:9b', { maxTokens: 600 });
  assert.equal(pQwen.max_tokens, 600);
  assert.equal(pQwen.repeat_penalty, 1.1);

  const bodyOllamaQwen = taoThanYeuCauGpu({
    model: 'qwen3.5:9b',
    messages: [{ role: 'user', content: 'hi' }],
    maxTokens: 500,
    mode: 'ollama',
    think: false,
  });
  assert.equal(bodyOllamaQwen.options.repeat_penalty, 1.1);
  assert.equal(bodyOllamaQwen.options.num_predict, 500);
  assert.equal(bodyOllamaQwen.think, false);
});
