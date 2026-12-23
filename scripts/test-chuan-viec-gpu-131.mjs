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
  kiemCongTuChamTrongLenh,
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

  const kqTuChamCungFile = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"',
  });
  assert.equal(kqTuChamCungFile.dat, true);

  const kqChamPhanQuyet = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/phan-quyet/doc-phan-quyet-2.mjs --vao="../vao.jsonl" --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/phan-quyet/cham-doc-phan-quyet.mjs --vao="../vao.jsonl" --ket-qua="$OZ_GPU_KET_QUA" --ban=2',
  });
  assert.equal(kqChamPhanQuyet.dat, true, kqChamPhanQuyet.loi.join('; '));

  const kqChongLapHoiThoai = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --cong-gpu-api-chat --chong-lap=1.1 --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"',
  });
  assert.equal(kqChongLapHoiThoai.dat, false);
  assert.ok(kqChongLapHoiThoai.loi.some((x) => x.includes('--chong-lap')));

  const kqThieuBuoc1 = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    ten: '3057-lo-2-1692',
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --cong-gpu-api-chat --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"',
  });
  assert.equal(kqThieuBuoc1.dat, false);
  assert.ok(kqThieuBuoc1.loi.some((x) => x.includes('--buoc=1')));
});

await test('2. Bat cac loi that 17/12: thieu --vao, trung tuong doi ket-qua, mo-ta-ceo lot ky thuat/ASCII-pct, bo-thi-mat ne', () => {
  const kqThieuVao = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, vao: '' });
  assert.equal(kqThieuVao.dat, false);
  assert.ok(kqThieuVao.loi.some((x) => x.includes('--vao')));

  const kqTrungTuongDoi = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    vao: '/home/oz/gpu-viec/hs-code-api/cham-cheo-351-ca/ket-qua.jsonl',
    ketQua: 'ket-qua.jsonl',
  });
  assert.equal(kqTrungTuongDoi.dat, false);
  assert.ok(kqTrungTuongDoi.loi.some((x) => x.includes('trung tep --vao')));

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

await test('3. Chan cong tho (ke ca 0.0.0.0/[::1]), thieu OZ_GPU_* va lot cd repo && khong co cong tu cham cuoi lenh', () => {
  for (const rawUrl of ['http://127.0.0.1:11434', 'http://0.0.0.0:11436', 'http://[::1]:1234']) {
    const kqCongTho = kiemPhieuDangKyGpu({
      ...PHIEU_CHUAN,
      lenh: `OZ_GPU_URL=${rawUrl} node scripts/a.mjs --ket="$OZ_GPU_KET_QUA" && node scripts/tu-cham.mjs`,
    });
    assert.equal(kqCongTho.dat, false, `Phai chan ${rawUrl}`);
  }

  for (const lenhThieuCham of [
    'node scripts/a.mjs --ket="$OZ_GPU_KET_QUA"',
    'cd repo && node scripts/viec.mjs --vao="$PWD/vao.jsonl" --ket-qua-jsonl="$OZ_GPU_KET_QUA"',
    'cd repo && node scripts/viec.mjs --ket-qua-jsonl="$OZ_GPU_KET_QUA" || node scripts/tu-cham.mjs',
  ]) {
    const kqThieu = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, lenh: lenhThieuCham });
    assert.equal(kqThieu.dat, false, `Phai chan lenh khong tu cham: ${lenhThieuCham}`);
  }

  const kq72gBanNgay = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, chiDem: false });
  assert.equal(kq72gBanNgay.dat, true);
  assert.ok(kq72gBanNgay.canhBao.some((x) => x.includes('--chi-dem')));
});

await test('4. Kiem tep vao.jsonl that tren dia: bao loi khi khong ton tai hoac trung/thieu id', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-chuan-gpu-'));
  try {
    const vaoThieu = path.join(tmpDir, 'khong-ton-tai.jsonl');
    const kqThieu = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, vao: vaoThieu }, { kiemTraTepVao: true });
    assert.equal(kqThieu.dat, false);
    assert.ok(kqThieu.loi.some((x) => x.includes('khong tim thay')));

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
  assert.deepEqual(xacDinhEndpointGpu('http://127.0.0.1:11439'), {
    url: 'http://127.0.0.1:11439/api/chat',
    mode: 'ollama',
  });
  assert.deepEqual(xacDinhEndpointGpu('http://127.0.0.1:11437/v1'), {
    url: 'http://127.0.0.1:11437/v1/chat/completions',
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

  const pOpenAiQwen = thamSoMoHinhGpuChuan('qwen3.5:9b', { maxTokens: 400, mode: 'openai' });
  assert.equal(pOpenAiQwen.max_tokens, 400);
  assert.equal(pOpenAiQwen.repeat_penalty, undefined, 'openai /v1/chat/completions bo qua repeat_penalty');

  const bodyOpenAiQwen = taoThanYeuCauGpu({
    model: 'qwen3.5:9b',
    messages: [{ role: 'user', content: 'hi' }],
    maxTokens: 400,
    mode: 'openai',
  });
  assert.equal(bodyOpenAiQwen.repeat_penalty, undefined);

  const bodyChonJsonNgan = taoThanYeuCauGpu({
    model: 'qwen3.5:9b',
    messages: [{ role: 'user', content: 'hi' }],
    maxTokens: 4096,
    mode: 'ollama',
    chonJsonNgan: true,
  });
  assert.equal(bodyChonJsonNgan.options.repeat_penalty, 1.0);
});

await test('6. Bat --chong-lap co nhay, thieu --chong-lap khi bat --cong-gpu-api-chat, va thu hep MAU_BUOC_TU_CHAM khong nhan nham cham-cheo-*', () => {
  for (const coChongLapHopLe of [
    '--chong-lap=1.0',
    '--chong-lap 1.0',
    '--chong-lap="1.0"',
    "--chong-lap='1.0'",
    '--chong-lap "1.0"',
    "--chong-lap '1.0'",
  ]) {
    const kq = kiemPhieuDangKyGpu({
      ...PHIEU_CHUAN,
      moHinh: 'qwen3.5:9b',
      chiDem: false,
      lenh: `cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --cong-gpu-api-chat ${coChongLapHopLe} --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"`,
    });
    assert.equal(kq.dat, true, `Phai cho qua ${coChongLapHopLe}: ${kq.loi.join('; ')}`);
  }

  for (const coChongLapSai of [
    '--chong-lap=1.1',
    '--chong-lap 1.1',
    '--chong-lap="1.1"',
    "--chong-lap='1.1'",
    '--chong-lap "1.1"',
    "--chong-lap '1.1'",
    '--chong-lap=0',
    '--chong-lap=""',
    '--chong-lap=abc',
  ]) {
    const kq = kiemPhieuDangKyGpu({
      ...PHIEU_CHUAN,
      moHinh: 'qwen3.5:9b',
      chiDem: false,
      lenh: `cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --cong-gpu-api-chat ${coChongLapSai} --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"`,
    });
    assert.equal(kq.dat, false, `Phai chan ${coChongLapSai}`);
    assert.ok(kq.loi.some((x) => x.includes('--chong-lap')), `Thieu bao loi --chong-lap cho ${coChongLapSai}`);
  }

  // Khong bat --cong-gpu-api-chat nhung co --chong-lap co nhay > 1.0 van phai bi chan.
  const kqNgoaiApiChat = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: `cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --chong-lap '1.1' --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"`,
  });
  assert.equal(kqNgoaiApiChat.dat, false);
  assert.ok(kqNgoaiApiChat.loi.some((x) => x.includes('--chong-lap')));

  // Bat --cong-gpu-api-chat nhung thieu --chong-lap du da co --buoc=1 -> bat buoc chan!
  const kqThieuChongLap = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --cong-gpu-api-chat --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA"',
  });
  assert.equal(kqThieuChongLap.dat, false);
  assert.ok(kqThieuChongLap.loi.some((x) => x.includes('--chong-lap')));

  // Ca nguoc MAU_BUOC_TU_CHAM: cham-cheo-* va cham-bat-ky khong phai tu cham -> khong duoc nhan lam cong tu cham.
  for (const scriptKhongTuCham of [
    'node scripts/cham-cheo-phan-a-3099-gpu.mjs "$OZ_GPU_KET_QUA"',
    'node scripts/cham-cheo-ban-do-4so-gemma.mjs',
    'node scripts/cham-bai-gpu.mjs "$OZ_GPU_KET_QUA"',
  ]) {
    const lenh = `cd repo && node scripts/viec.mjs --ket-qua-jsonl="$OZ_GPU_KET_QUA" && ${scriptKhongTuCham}`;
    assert.equal(kiemCongTuChamTrongLenh(lenh), false, `Khong duoc nhan nham: ${scriptKhongTuCham}`);
    const kq = kiemPhieuDangKyGpu({ ...PHIEU_CHUAN, lenh });
    assert.equal(kq.dat, false, `Phieu dung ${scriptKhongTuCham} phai bi chan`);
    assert.ok(kq.loi.some((x) => x.includes('cong tu cham')));
  }

  for (const scriptTuCham of [
    'node scripts/tu-cham.mjs "$OZ_GPU_KET_QUA"',
    'node scripts/phan-quyet/cham-doc-phan-quyet.mjs --vao="../vao.jsonl"',
    'node scripts/cham-diem.mjs "$OZ_GPU_KET_QUA"',
    'node scripts/cham-bo-de-bay.mjs --tra-loi=x.csv',
    'node scripts/bieu-thue/kiem.mjs',
    'python3 scripts/tang-4so/cham.py ca-sai.json "$OZ_GPU_KET_QUA"',
  ]) {
    const lenh = `cd repo && node scripts/viec.mjs --ket-qua-jsonl="$OZ_GPU_KET_QUA" && ${scriptTuCham}`;
    assert.equal(kiemCongTuChamTrongLenh(lenh), true, `Phai nhan cong tu cham: ${scriptTuCham}`);
  }
});

await test('7. Chan --nguoi=MO_HINH o buoc chay chinh khi thieu --cong-khach-mo-hinh (#465/#466)', () => {
  const kqThieu = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --nguoi=MO_HINH:OZ_GPU_MODEL --cong-gpu-api-chat --chong-lap=1.0 --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA" --cong-khach-mo-hinh',
  });
  assert.equal(kqThieu.dat, false);
  assert.ok(kqThieu.loi.some((x) => x.includes('--cong-khach-mo-hinh')));

  const kqDu = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --nguoi=MO_HINH:OZ_GPU_MODEL --cong-gpu-api-chat --cong-khach-mo-hinh --chong-lap=1.0 --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA" --cong-khach-mo-hinh',
  });
  assert.equal(kqDu.dat, true, kqDu.loi.join('; '));

  const kqS8 = kiemPhieuDangKyGpu({
    ...PHIEU_CHUAN,
    moHinh: 'qwen3.5:9b',
    chiDem: false,
    lenh: 'cd repo && node scripts/do-hoi-thoai.mjs --buoc=1 --bo-ma-cu --cho-nhom-dung --cau-s8 --nguoi=MO_HINH:OZ_GPU_MODEL --cong-gpu-api-chat --chong-lap=1.0 --ket-qua-jsonl="$OZ_GPU_KET_QUA" && node scripts/do-hoi-thoai.mjs --tong-tu-jsonl="$OZ_GPU_KET_QUA" --cong-khach-mo-hinh',
  });
  assert.equal(kqS8.dat, true, kqS8.loi.join('; '));
});
