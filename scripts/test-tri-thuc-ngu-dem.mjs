#!/usr/bin/env node
// scripts/test-tri-thuc-ngu-dem.mjs — Bộ kiểm chứng C2 ("Ngủ đêm", GĐ 4 Móng v2, ADR-0013 §3–4).
// Kiểm: ẩn danh hoá đầu vào, khớp đồng thuận A=B & trọng tài -> BO_TRO (không chot/ketLuan),
// lệch ứng viên / hỏi khách / khớp một phần / thiếu toạ độ / chưa khớp -> hàng chờ,
// bất biến 0 ghi đè kết luận người đọc, và chạy CLI ngoại tuyến.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  chayNguDem,
  chuanHoaMucVao,
  kiemBatBienNguDem,
  napBanDoThucThe,
} = require('../lib/tri-thuc/ngu-dem.js');
const { ghim } = require('../lib/tri-thuc/ghim-toa-do.js');

let dat = 0;
let sai = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

// 1. Ẩn danh hoá & che thông tin riêng đầu vào
{
  const muc = chuanHoaMucVao({
    id: 'q-pii',
    tenHang: 'móng tay giả LH 0900000001 test@example.com MST: 0100000001 192.168.0.1',
    goiYChuyenGia: '39269099 email a@b.com',
    khachHang: 'CONG TY BI MAT',
    soToKhai: '105999888777',
  });
  const chuoi = JSON.stringify(muc);
  ca('C2.1 ẩn danh hoá bỏ trường khách/tờ khai và che SĐT/email/MST/IP',
    muc && !('khachHang' in muc) && !('soToKhai' in muc)
    && !/0900000001|test@example|0100000001|192\.168\.0\.1|a@b\.com|BI MAT|105999/.test(chuoi));
}

// 2. Chạy mẻ ngủ đêm hỗn hợp trên dữ liệu thật của repo
const ngayThu = '2026-12-05';
const mau = [
  { id: 'c1', tenHang: 'Móc khóa hình sinh vật biển' }, // A=B -> BO_SUNG (39269099)
  { id: 'c2', tenHang: 'Bình nhựa rỗng' }, // TRONG_TAI -> BO_SUNG (39233090)
  { id: 'c3', tenHang: 'móng tay giả', goiYChuyenGia: '3304' }, // lệch gợi ý -> HANG_CHO (LECH_UNG_VIEN)
  { id: 'c4', tenHang: 'Gối đỡ' }, // hỏi khách -> HANG_CHO (CAN_HOI_KHACH)
  { id: 'c5', tenHang: 'dũa móng tay giả' }, // NAM_TRONG_CAU -> HANG_CHO (KHOP_MOT_PHAN)
  { id: 'c6', tenHang: 'Vòng đệm nhựa' }, // 39269099 (Gemma) vs 39269059 (t39) -> HANG_CHO (LECH_UNG_VIEN)
  { id: 'c7', tenHang: 'Giá đỡ kẹp điện thoại xe ô tô' }, // 39 vs 73 -> HANG_CHO (LECH_UNG_VIEN)
  { id: 'c8', tenHang: 'xyzqw qqqzzz' }, // -> HANG_CHO (CHUA_KHOP)
];

const kq = await chayNguDem({ danhSach: mau, ngay: ngayThu });
ca('C2.2 tổng số đếm nhất quán N = X + Y và 0 ghi đè kết luận',
  kq.tomTat.tongTen === 8
  && kq.tomTat.soChotBoSung === 2
  && kq.tomTat.soVaoHangCho === 6
  && kq.tomTat.soGhiDeKetLuan === 0
  && kq.batBien.hopLe === true,
  `${kq.tomTat.tongTen} tên · ${kq.tomTat.soChotBoSung} chốt · ${kq.tomTat.soVaoHangCho} chờ · ${kq.tomTat.soGhiDeKetLuan} ghi đè`);

const b1 = kq.boSung.find((x) => x.idCauHoi === 'c1');
ca('C2.3 "Móc khóa hình sinh vật biển" (A=B) -> BO_TRO, nguon=ngu-dem:..., không có chot/ketLuan, toạ độ ghim hợp lệ',
  b1 && b1.maThamChieu === '39269099' && b1.dongThuan === 'A=B'
  && b1.tenKhacBoSung.lop === 'BO_TRO' && b1.tenKhacBoSung.nguon === `ngu-dem:${ngayThu}`
  && !('chot' in b1) && !('ketLuan' in b1)
  && b1.toaDoGhim.length > 0 && b1.toaDoGhim.every((t) => ghim(t.id, t.cau).ok));

const b2 = kq.boSung.find((x) => x.idCauHoi === 'c2');
ca('C2.4 "Bình nhựa rỗng" (TRONG_TAI) -> BO_TRO, dongThuan=TRONG_TAI, maThamChieu=39233090',
  b2 && b2.maThamChieu === '39233090' && b2.dongThuan === 'TRONG_TAI'
  && b2.tenKhacBoSung.lop === 'BO_TRO' && !('chot' in b2) && !('ketLuan' in b2));

const choTheoId = Object.fromEntries(kq.hangCho.map((x) => [x.id, x]));
ca('C2.5 NGUOC: c3 lệch goiYChuyenGia (3304 vs 39269099) -> vào hàng chờ LECH_UNG_VIEN + TRONG_TAI',
  choTheoId.c3?.lyDo === 'LECH_UNG_VIEN' && choTheoId.c3?.huongXuLy === 'TRONG_TAI');
ca('C2.6 NGUOC: c4 "Gối đỡ" -> vào hàng chờ CAN_HOI_KHACH kèm cauHoi',
  choTheoId.c4?.lyDo === 'CAN_HOI_KHACH' && (choTheoId.c4?.chiTiet?.cauHoi || []).length > 0);
ca('C2.7 NGUOC: c5 "dũa móng tay giả" -> vào hàng chờ KHOP_MOT_PHAN; c6 "Vòng đệm nhựa" -> LECH_UNG_VIEN',
  choTheoId.c5?.lyDo === 'KHOP_MOT_PHAN' && choTheoId.c6?.lyDo === 'LECH_UNG_VIEN');
ca('C2.8 NGUOC: c7 lệch 39 vs 73 -> vào hàng chờ LECH_UNG_VIEN',
  choTheoId.c7?.lyDo === 'LECH_UNG_VIEN');
ca('C2.9 NGUOC: c8 tên mới chưa có -> vào hàng chờ CHUA_KHOP + DOC_MOT_LAN',
  choTheoId.c8?.lyDo === 'CHUA_KHOP' && choTheoId.c8?.huongXuLy === 'DOC_MOT_LAN');

// 3. NGUOC: trích không ghim được toạ độ -> phải vào hàng chờ THIEU_TOA_DO, không chốt bổ sung
{
  const fakeTim = async () => ({
    thucThe: [{ id: 'thi-truong:t39:0065#móng tay giả', ten: 'Móng tay giả', chot: { ma: '39269099' } }],
    cau: [],
    ketLuan: {
      ma: '39269099',
      thucThe: 'Móng tay giả',
      canCu: [{ id: 'nhom:3926:ct:16#1', cau: 'câu bịa không có trong luật' }],
      daKiemVet: true,
    },
  });
  const tmpTt = fs.mkdtempSync(path.join(os.tmpdir(), 'ngu-dem-toado-'));
  const ttGoc = napBanDoThucThe().get('thi-truong:t39:0065#móng tay giả');
  const ttHongTrich = {
    ...ttGoc,
    chot: {
      ...ttGoc.chot,
      vet: [{ bac: '4 số', chon: 'bieu:3926', trich: [{ id: 'nhom:3926:ct:16#1', cau: 'câu bịa không có trong luật' }] }],
    },
  };
  fs.writeFileSync(path.join(tmpTt, '39.jsonl'), JSON.stringify(ttHongTrich) + '\n');
  const kqTd = await chayNguDem({
    danhSach: [{ id: 'td1', tenHang: 'móng tay giả' }],
    thuMucThucThe: tmpTt,
    timTriThucFn: fakeTim,
    ngay: ngayThu,
  });
  fs.rmSync(tmpTt, { recursive: true, force: true });
  ca('C2.10 NGUOC: câu trích không ghim được toạ độ -> THIEU_TOA_DO vào hàng chờ, 0 bổ sung',
    kqTd.tomTat.soChotBoSung === 0 && kqTd.hangCho[0]?.lyDo === 'THIEU_TOA_DO');
}

// 4. Cổng bất biến máy kiemBatBienNguDem phải bắt được cố tình ghi chot / ketLuan / sửa thực thể gốc
{
  const bbCam = kiemBatBienNguDem({
    boSung: [{
      idCauHoi: 'bad1',
      tenKhacBoSung: { ten: 'x', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05' },
      chot: { ma: '39269099' },
      toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: '(13) Móng tay nhân tạo.' }],
    }],
  });
  ca('C2.11 NGUOC bất biến: phát hiện bản ghi bổ sung mang chot bị chặn (soGhiDeKetLuan > 0)',
    !bbCam.hopLe && bbCam.soGhiDeKetLuan >= 1);

  const truoc = new Map([['e1', JSON.stringify({ chot: { ma: '39269099' }, docMotLan: null, dinhNghia: [], thuoc: [], tenLuatHuongDan: [] })]]);
  const sau = new Map([['e1', { id: 'e1', chot: { ma: '84836000' }, docMotLan: null, dinhNghia: [], thuoc: [], tenKhac: [] }]]);
  const bbSuaGoc = kiemBatBienNguDem({ boSung: [], snapTruoc: truoc, banDoThucTheSau: sau });
  ca('C2.12 NGUOC bất biến: phát hiện thực thể gốc bị sửa chot (soGhiDeKetLuan = 1)',
    !bbSuaGoc.hopLe && bbSuaGoc.soGhiDeKetLuan === 1);
}

// 5. CLI scripts/tri-thuc/ngu-dem.mjs chạy ngoại tuyến và xuất đủ tệp
{
  const tmpCli = fs.mkdtempSync(path.join(os.tmpdir(), 'ngu-dem-cli-'));
  const tepVao = path.join(tmpCli, 'vao.jsonl');
  const dirRa = path.join(tmpCli, 'ra');
  fs.writeFileSync(tepVao, [
    JSON.stringify({ id: 'cli1', tenHang: 'móng tay giả' }),
    JSON.stringify({ id: 'cli2', tenHang: 'mặt hàng lạ chưa có 123' }),
  ].join('\n') + '\n');
  const out = execFileSync(process.execPath, [
    '--no-warnings',
    path.join(REPO, 'scripts', 'tri-thuc', 'ngu-dem.mjs'),
    '--vao', tepVao,
    '--ra', dirRa,
    '--ngay', ngayThu,
  ], {
    cwd: REPO,
    env: { ...process.env, GEMINI_API_KEY: '', GOOGLE_API_KEY: '' },
    encoding: 'utf8',
  });
  const boSung = fs.readFileSync(path.join(dirRa, 'bo-sung-ngu-dem.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const hangCho = fs.readFileSync(path.join(dirRa, 'hang-cho-ngu-dem.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const tomTat = JSON.parse(fs.readFileSync(path.join(dirRa, 'tom-tat-ngu-dem.json'), 'utf8'));
  fs.rmSync(tmpCli, { recursive: true, force: true });
  ca('C2.13 CLI ngu-dem.mjs chạy ngoại tuyến xuất đúng bo-sung, hang-cho, tom-tat và dòng 4 số',
    boSung.length === 1 && hangCho.length === 1 && tomTat.soGhiDeKetLuan === 0
    && /2 tên · 1 chốt bổ sung · 1 vào hàng chờ · 0 tên ghi đè kết luận của người đọc/.test(out));
}

// 6. Ranh giới L1: đường khách trực tuyến không nạp ngu-dem
{
  const tepKiem = [
    ...fs.readdirSync(path.join(REPO, 'api')).map((f) => path.join(REPO, 'api', f)),
    path.join(REPO, 'lib', 'engine-loop.js'),
    path.join(REPO, 'lib', 'classify.js'),
    path.join(REPO, 'server.js'),
  ].filter((p) => p.endsWith('.js') && fs.existsSync(p));
  const coNap = tepKiem.filter((p) => /ngu-dem/.test(fs.readFileSync(p, 'utf8')));
  ca('C2.14 ranh giới L1: đường khách trực tuyến (api/, engine-loop, classify, server) không nạp ngu-dem',
    coNap.length === 0, coNap.join(', '));
}

console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
