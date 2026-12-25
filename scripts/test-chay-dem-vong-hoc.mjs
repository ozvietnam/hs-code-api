#!/usr/bin/env node
// scripts/test-chay-dem-vong-hoc.mjs — Cổng kiểm chứng lịch chạy đêm khép vòng học (#2988 Mục 4, #3008).
// Dùng fixture rút trực tiếp từ dữ liệu thật vào os.tmpdir(), 0 ghi vào repo thật, 0 LLM, 0 mạng, 0 ký tự phần trăm ASCII, chạy < 5 giây.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayCli } from './tri-thuc/chay-dem-vong-hoc.mjs';

const tBatDau = Date.now();
const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  chayDemVongHoc,
  chayDoSachNoiBo,
  kiemThuMucRaAnToan,
} = require('../lib/tri-thuc/chay-dem-vong-hoc.js');
const { dataPath } = require('../lib/data-paths.js');
const { taoDongSoVong, taoDongSoVongHoiDap, TEN_TEP } = require('../lib/tri-thuc/so-vong.js');

const KY_TU_CAM = String.fromCharCode(37);
const CLI_PATH = path.join(GOC, 'scripts', 'tri-thuc', 'chay-dem-vong-hoc.mjs');
const NGAY_THU = '2026-12-13';

let dat = 0;
let sai = 0;
function kiem(ten, ok, chiTiet = '') {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

function dungFixtureTam(tmpRoot) {
  const dirTt = path.join(tmpRoot, 'thuc-the');
  const dirNguon = path.join(tmpRoot, 'nguon');
  const dirLuat = path.join(tmpRoot, 'luat-goc');
  fs.mkdirSync(dirTt, { recursive: true });
  fs.mkdirSync(dirNguon, { recursive: true });
  fs.mkdirSync(dirLuat, { recursive: true });

  const ds39 = fs.readFileSync(path.join(GOC, 'data/thuc-the/39.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const eMtg = ds39.find((x) => x.id === 'thi-truong:t39:0065#móng tay giả');
  const ds73 = fs.readFileSync(path.join(GOC, 'data/thuc-the/73.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const eOng73 = ds73.find((x) => x.id === 'thi-truong:t73:0262#ống thép vuông (shs) 50×50×2mm hàn erw');
  if (!eMtg || !eOng73) throw new Error('THIEU_THUC_THE_MAU');

  fs.writeFileSync(path.join(dirTt, '39.jsonl'), `${JSON.stringify(eMtg)}\n`, 'utf8');
  fs.writeFileSync(path.join(dirTt, '73.jsonl'), `${JSON.stringify(eOng73)}\n`, 'utf8');

  const ng39 = JSON.parse(fs.readFileSync(path.join(GOC, 'data/thuc-the/nguon/ten-thi-truong-39.json'), 'utf8'));
  const mMtg = ng39.find((x) => x.id === 't39:0065');
  fs.writeFileSync(path.join(dirNguon, 'ten-thi-truong-39.json'), `${JSON.stringify([mMtg])}\n`, 'utf8');

  const canId = new Set();
  for (const tt of [eMtg, eOng73]) {
    for (const v of tt.chot?.vet || []) {
      for (const tr of v.trich || []) {
        if (tr.id) canId.add(String(tr.id).split('#')[0]);
      }
    }
  }
  for (const tepLuat of ['bieu.jsonl', 'nhom.jsonl', 'phan.jsonl', 'chuong.jsonl']) { // vết đã soát trích cả câu loại trừ của Phần, Chương
    const src = path.join(GOC, 'data/luat-goc', tepLuat);
    const keep = [];
    for (const l of fs.readFileSync(src, 'utf8').split(/\r?\n/)) {
      if (!l.trim()) continue;
      const o = JSON.parse(l);
      if (canId.has(o.id)) keep.push(JSON.stringify(o));
    }
    fs.writeFileSync(path.join(dirLuat, tepLuat), keep.join('\n') + (keep.length ? '\n' : ''), 'utf8');
  }
  return { dirTt, dirNguon, dirLuat, eMtg, eOng73 };
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'test-chay-dem-vh-'));
try {
  const { dirTt, dirNguon, dirLuat, eMtg, eOng73 } = dungFixtureTam(tmpRoot);
  const dirRa = path.join(tmpRoot, 'xuat-dem');

  const dongMau = [
    taoDongSoVong({
      duong: '/api/search?che_do=truong_hop',
      moTa: 'móng tay giả',
      dongY: true,
      luc: `${NGAY_THU}T00:30:00.000Z`,
      ketQua: {
        vong: [{ cachDoc: 'A', soNhom: 1 }],
        truongHop: [{ ma4: '3926', soCachDoc: 1 }],
        thongKe: { soCachDoc: 1, soNhomDaThay: 1, soNhomTraVe: 1 },
      },
    }),
    taoDongSoVong({
      duong: '/api/search?che_do=truong_hop',
      moTa: 'móng tay giả liên hệ 0912345678, mail a@b.vn, tờ khai 106123456789',
      dongY: true,
      luc: `${NGAY_THU}T01:00:00.000Z`,
      ketQua: {
        vong: [{ cachDoc: 'A', soNhom: 1 }],
        truongHop: [{ ma4: '3926', soCachDoc: 1 }],
        thongKe: { soCachDoc: 1, soNhomDaThay: 1, soNhomTraVe: 1 },
      },
    }),
    taoDongSoVong({
      duong: '/api/search?che_do=truong_hop',
      moTa: 'mặt hàng xyzqw lạ hoàn toàn',
      dongY: true,
      luc: `${NGAY_THU}T02:00:00.000Z`,
      ketQua: { vong: [{ cachDoc: 'A', soNhom: 0 }], truongHop: [], thongKe: { soCachDoc: 1 } },
    }),
    taoDongSoVong({
      duong: '/api/search?che_do=truong_hop',
      moTa: 'Dầu hạnh nhân bí mật không chia sẻ',
      dongY: false,
      luc: `${NGAY_THU}T03:00:00.000Z`,
      ketQua: { vong: [{ cachDoc: 'A', soNhom: 1 }], truongHop: [{ ma4: '1515', soCachDoc: 1 }] },
    }),
    taoDongSoVongHoiDap({
      kenh: 'classify',
      phanHoi: {
        status: 'NEED_FACTS',
        results: [{ hs: '85011059', hsCode: '85011059' }],
        attrs: { tenHang: 'Động cơ bước mini SĐT 0912345678' },
        nextAction: {
          type: 'ASK_USER',
          questions: [{ factKey: 'cong_suat_dinh_muc_watts', questionVi: 'Công suất định mức bao nhiêu W?' }],
        },
      },
      ketQuaBac: { bacDaChungMinh: 4, maChot: false },
      dongY: true,
      maLuot: 'luot-vh-01',
      luc: `${NGAY_THU}T04:00:00.000Z`,
    }),
  ];

  // Ghi dữ liệu mẫu vào thư mục cô lập của test-isolate-data.mjs (HS_DATA_DIR trong os.tmpdir(), 0 chạm data/ thật)
  fs.mkdirSync(dataPath('tri-thuc'), { recursive: true });
  fs.writeFileSync(dataPath(TEN_TEP), `${dongMau.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  fs.writeFileSync(
    dataPath('feedback.jsonl'),
    [
      JSON.stringify({ maLuot: 'luot-vh-01', correctedHsCode: '85011059' }),
      JSON.stringify({ correctedHsCode: '3926.90.99', input: { nameVi: 'Móc treo nhựa sđt 0987654321' } }),
    ].join('\n') + '\n',
    'utf8',
  );
  fs.writeFileSync(
    dataPath('tri-thuc', 'hang-cho-bong-5-dao.jsonl'),
    `${JSON.stringify({ id: 'cf-3008-1', tenHang: 'Cảm biến áp suất SĐT 0912345678 TK 106123456789', ketQuaDoiChung: 'SAI_LECH_RO', maHsOrigin: '90262040' })}\n`,
    'utf8',
  );

  // T-CD-01: Chạy đầy đủ qua dataPath (HS_DATA_DIR cô lập, gồm cả HOI_DAP_S5 + maLuot + bóng 5 đạo) + đo sạch thật
  const kqXanh = await chayDemVongHoc({
    thuMucRa: dirRa,
    ngay: NGAY_THU,
    gocRepo: GOC,
    thuMucThucThe: dirTt,
    thuMucNguon: dirNguon,
    thuMucLuat: dirLuat,
    mauDoSach: [{ id: 'm1', ten: 'móng tay giả', nhomDung: ['3926'] }],
  });

  const bangLoHong = JSON.parse(fs.readFileSync(kqXanh.tepDaGhi.tepBangLoHong, 'utf8'));
  const goiPr = JSON.parse(fs.readFileSync(kqXanh.tepDaGhi.tepGoiPrNhap, 'utf8'));
  const nhatKy1 = fs.readFileSync(kqXanh.tepDaGhi.tepNhatKy, 'utf8').trim().split('\n');
  const chuoiXuat1 = [
    JSON.stringify({ bangLoHong, goiPr, nhatKy1 }),
    fs.readFileSync(kqXanh.tepDaGhi.tepVaoNguDem, 'utf8'),
    fs.readFileSync(kqXanh.tepDaGhi.tepHangCho, 'utf8'),
  ].join('\n');

  kiem(
    'T-CD-01 luồng đầy đủ + #3007 + đo sạch thật tut=0 xuất bảng lỗ hổng và gói PR nháp BO_TRO',
    kqXanh.trangThai === 'SAN_SANG_PR_NHAP'
      && kqXanh.daXuatGoiPrNhap === true
      && !kqXanh.coCaTut
      && kqXanh.doSach.cheDo === 'bo-thu-sach-noi-bo'
      && kqXanh.doSach.tut === 0
      && kqXanh.doSach.sau?.dungDau === 1
      && kqXanh.batBien.soGhiDeKetLuan === 0
      && kqXanh.thongKeGom.noiTheoMaLuot === 1
      && kqXanh.thongKeGom.tuBong5Dao === 1
      && bangLoHong.topLoaiThieuNhat?.loai === 'KHONG_TEN_KHOP_KHO'
      && bangLoHong.xepHangChuong[0]?.soThieu >= 2
      && Array.isArray(bangLoHong.cauHoiThuongHoi)
      && bangLoHong.cauHoiThuongHoi[0]?.factKey === 'cong_suat_dinh_muc_watts'
      && goiPr.chiDuLieu === true
      && goiPr.khongSuaMa === true
      && goiPr.tuDongGop === false
      && goiPr.boSungBoTro.length === 1
      && goiPr.boSungBoTro[0].thucTheId === eMtg.id
      && Boolean(goiPr.boSungBoTro[0].tenKhacBoSung.canCu)
      && goiPr.boSungBoTro.every((b) => b.lop === 'BO_TRO' && !('chot' in b) && !('ketLuan' in b))
      && nhatKy1.length === 1
      && nhatKy1[0].includes('tut=0')
      && nhatKy1[0].includes(`commit=${kqXanh.commit.slice(0, 9)}`),
    `trangThai=${kqXanh.trangThai}, noiMaLuot=${kqXanh.thongKeGom.noiTheoMaLuot}, tuBong=${kqXanh.thongKeGom.tuBong5Dao}`,
  );

  // T-CD-02: NGUOC — Callback báo tut > 0 -> dừng DUNG_VI_TUT, xoá gói cũ và không xuất gói mới
  const kqTutCb = await chayDemVongHoc({
    danhSachDongSoVong: [dongMau[3]],
    danhSachPhanHoi: [],
    thuMucRa: dirRa,
    ngay: NGAY_THU,
    gocRepo: GOC,
    thuMucThucThe: dirTt,
    thuMucNguon: dirNguon,
    thuMucLuat: dirLuat,
    chayDoSach: async () => ({ ok: false, cheDo: 'mock-tut', soCa: 50, truoc: { coNhomDung: 42 }, sau: { coNhomDung: 40 }, tut: 2 }),
  });
  const nhatKy2 = fs.readFileSync(kqTutCb.tepDaGhi.tepNhatKy, 'utf8').trim().split('\n');
  kiem(
    'T-CD-02 NGUOC callback tut=2 thì DỪNG, xoá goi-pr-nhap cũ và ghi dòng nhật ký thứ 2',
    kqTutCb.trangThai === 'DUNG_VI_TUT'
      && kqTutCb.daXuatGoiPrNhap === false
      && kqTutCb.coCaTut === true
      && !fs.existsSync(path.join(dirRa, 'goi-pr-nhap'))
      && nhatKy2.length === 2
      && nhatKy2[1].includes('tut=2')
      && nhatKy2[1].includes('DUNG_VI_TUT'),
  );

  // T-CD-03: NGUOC THẬT — chayDoSachNoiBo (không mock) phát hiện ca tụt khi tên bổ trợ làm nhóm sai thắng đầu bảng
  const kqDoTutThat = await chayDoSachNoiBo({
    thuMucThucThe: dirTt,
    mauDoSach: [{ id: 'ca-tut-that', ten: 'móng tay giả loại đặc biệt', nhomDung: ['3926'] }],
    boSung: [{
      thucTheId: eOng73.id,
      tenKhacBoSung: { ten: 'móng tay giả loại đặc biệt', ngon: 'vi', lop: 'BO_TRO', nguon: `ngu-dem:${NGAY_THU}` },
    }],
  });
  kiem(
    'T-CD-03 NGUOC THẬT chayDoSachNoiBo bắt trúng ca tụt (tut=1) khi overlay BO_TRO làm lệch nhóm đầu bảng',
    kqDoTutThat.ok === false
      && kqDoTutThat.tut === 1
      && kqDoTutThat.truoc.dungDau === 1
      && kqDoTutThat.sau.dungDau === 0
      && kqDoTutThat.caTut.length === 1,
    `tut=${kqDoTutThat.tut}, truoc=${JSON.stringify(kqDoTutThat.truoc)}, sau=${JSON.stringify(kqDoTutThat.sau)}`,
  );

  // T-CD-04: --dry-run (hàm + chayCli) không tạo tệp ra đĩa
  const dirDry = path.join(tmpRoot, 'khong-duoc-tao');
  const dirSvRong = path.join(tmpRoot, 'sv-rong');
  fs.mkdirSync(dirSvRong, { recursive: true });
  const kqDryHam = await chayDemVongHoc({
    danhSachDongSoVong: [dongMau[3]],
    danhSachPhanHoi: [],
    thuMucRa: dirDry,
    ngay: NGAY_THU,
    gocRepo: GOC,
    thuMucThucThe: dirTt,
    thuMucNguon: dirNguon,
    thuMucLuat: dirLuat,
    chayDoSach: false,
    dryRun: true,
  });
  const kqDryCli = await chayCli([
    '--thu-muc-so-vong', dirSvRong,
    '--thu-muc-thuc-the', dirTt,
    '--thu-muc-nguon', dirNguon,
    '--thu-muc-luat', dirLuat,
    '--ra', dirDry,
    '--ngay', NGAY_THU,
    '--bo-qua-do-sach',
    '--dry-run',
  ], { inKetQua: false });
  kiem(
    'T-CD-04 --dry-run (hàm & chayCli) chạy sạch không ghi thư mục đích',
    kqDryHam.dryRun === true
      && kqDryHam.tepDaGhi === null
      && kqDryCli.kq.dryRun === true
      && kqDryCli.tomTatIn.dryRun === true
      && kqDryCli.kq.tepDaGhi === null
      && !fs.existsSync(dirDry),
  );

  // T-CD-05: NGUOC — Cấm ghi vào data/thuc-the, lib/, gốc kho (hàm lõi + CLI exit 2)
  let chanHam = false;
  try {
    kiemThuMucRaAnToan(path.join(GOC, 'data', 'thuc-the'), GOC);
  } catch (e) {
    chanHam = String(e.message).startsWith('CAM_GHI_THU_MUC_BAO_VE');
  }
  let chanCli = false;
  try {
    execFileSync(process.execPath, [CLI_PATH, '--ra', path.join(GOC, 'data', 'thuc-the'), '--bo-qua-do-sach'], {
      cwd: GOC,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    chanCli = e.status === 2 && String(e.stderr || '').includes('CAM_GHI_THU_MUC_BAO_VE');
  }
  kiem('T-CD-05 NGUOC chặn ghi vào data/thuc-the thật cả hàm lõi lẫn CLI (exit 2)', chanHam && chanCli);

  // T-CD-06: CLI chayCli (tut=0 -> xuất gói, tut=1 -> xoá gói) + tiến trình con đọc qua HS_DATA_DIR
  const dirCliRa = path.join(tmpRoot, 'cli-ra');
  const tepSvMot = path.join(tmpRoot, 'sv-mot-dong.jsonl');
  fs.writeFileSync(tepSvMot, `${JSON.stringify(dongMau[0])}\n`, 'utf8');
  await chayCli([
    '--tep-so-vong', tepSvMot,
    '--tep-phan-hoi', path.join(tmpRoot, 'khong-co-ph.jsonl'),
    '--tep-ca-da-soat', path.join(tmpRoot, 'khong-co-cds.jsonl'),
    '--tep-bong-cf', path.join(tmpRoot, 'khong-co-cf.jsonl'),
    '--thu-muc-thuc-the', dirTt,
    '--thu-muc-nguon', dirNguon,
    '--thu-muc-luat', dirLuat,
    '--ra', dirCliRa,
    '--ngay', NGAY_THU,
    '--gioi-han', '1',
    '--gia-lap-tut', '0',
  ], { inKetQua: false });
  const coGoiLan1 = fs.existsSync(path.join(dirCliRa, 'goi-pr-nhap', 'goi-du-lieu-nhap.json'));

  const tepSvKhong = path.join(tmpRoot, 'sv-khong-chu.jsonl');
  fs.writeFileSync(tepSvKhong, `${JSON.stringify(dongMau[3])}\n`, 'utf8');
  await chayCli([
    '--tep-so-vong', tepSvKhong,
    '--tep-phan-hoi', path.join(tmpRoot, 'khong-co-ph.jsonl'),
    '--tep-ca-da-soat', path.join(tmpRoot, 'khong-co-cds.jsonl'),
    '--tep-bong-cf', path.join(tmpRoot, 'khong-co-cf.jsonl'),
    '--thu-muc-thuc-the', dirTt,
    '--thu-muc-nguon', dirNguon,
    '--thu-muc-luat', dirLuat,
    '--ra', dirCliRa,
    '--ngay', NGAY_THU,
    '--gioi-han', '1',
    '--gia-lap-tut', '1',
  ], { inKetQua: false });
  const logCli = fs.readFileSync(path.join(dirCliRa, 'nhat-ky-vong-hoc.log'), 'utf8').trim().split('\n');

  const dirSvSub = path.join(tmpRoot, 'sv-sub');
  const dirSubRa = path.join(tmpRoot, 'sub-ra');
  fs.mkdirSync(dirSvSub, { recursive: true });
  const dongKhongChu = [
    taoDongSoVong({
      duong: '/api/search?che_do=truong_hop',
      moTa: 'Bí mật riêng không chia sẻ 0912345678',
      dongY: false,
      luc: `${NGAY_THU}T05:00:00.000Z`,
      ketQua: { vong: [{ cachDoc: 'A', soNhom: 1 }], truongHop: [{ ma4: '3926', soCachDoc: 1 }] },
    }),
    taoDongSoVongHoiDap({
      kenh: 'classify',
      phanHoi: {
        status: 'NEED_FACTS',
        results: [{ hs: '85011059', hsCode: '85011059' }],
        attrs: { tenHang: 'Bí mật không chia sẻ' },
        nextAction: { type: 'ASK_USER', questions: [{ factKey: 'cong_suat_dinh_muc_watts', questionVi: 'Công suất?' }] },
      },
      dongY: false,
      luc: `${NGAY_THU}T05:05:00.000Z`,
    }),
  ];
  fs.writeFileSync(path.join(dirSvSub, TEN_TEP), `${dongKhongChu.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  execFileSync(
    process.execPath,
    [
      CLI_PATH,
      '--thu-muc-thuc-the', dirTt,
      '--thu-muc-nguon', dirNguon,
      '--thu-muc-luat', dirLuat,
      '--ra', dirSubRa,
      '--ngay', NGAY_THU,
      '--bo-qua-do-sach',
    ],
    { cwd: GOC, env: { ...process.env, HS_DATA_DIR: dirSvSub }, encoding: 'utf8' },
  );
  const blhSub = JSON.parse(fs.readFileSync(path.join(dirSubRa, 'bang-lo-hong.json'), 'utf8'));
  const subOk = blhSub.thongKe?.soVong === 2
    && blhSub.thongKe?.coChu === 0
    && blhSub.cauHoiThuongHoi?.length === 1
    && fs.existsSync(path.join(dirSubRa, 'nhat-ky-vong-hoc.log'));

  kiem(
    'T-CD-06 chayCli (tut=0 xuất gói, tut=1 xoá gói) + tiến trình con đọc qua HS_DATA_DIR ghi đủ bảng lỗ hổng & nhật ký',
    coGoiLan1 && !fs.existsSync(path.join(dirCliRa, 'goi-pr-nhap')) && logCli.length === 2 && subOk,
  );

  // T-CD-07: Ranh giới L1, 0 rò PII / coChu=false, 0 ký tự phần trăm ASCII, tốc độ < 5 giây
  const tepDuongKhach = [
    ...fs.readdirSync(path.join(GOC, 'api')).map((f) => path.join(GOC, 'api', f)),
    path.join(GOC, 'lib', 'engine-loop.js'),
    path.join(GOC, 'lib', 'classify.js'),
    path.join(GOC, 'server.js'),
  ].filter((p) => p.endsWith('.js') && fs.existsSync(p));
  const coNapKhach = tepDuongKhach.filter((p) => /chay-dem-vong-hoc/.test(fs.readFileSync(p, 'utf8')));
  const srcFiles = [
    path.join(GOC, 'lib', 'tri-thuc', 'chay-dem-vong-hoc.js'),
    CLI_PATH,
    path.join(GOC, 'scripts', 'test-chay-dem-vong-hoc.mjs'),
  ];
  const tepChuaKyTuCam = srcFiles.filter((p) => fs.readFileSync(p, 'utf8').includes(KY_TU_CAM));
  const loRiengTu = ['0912345678', '0987654321', 'a@b.vn', '106123456789', 'hạnh nhân'].filter((t) => chuoiXuat1.includes(t));
  const elapsedMs = Date.now() - tBatDau;

  kiem(
    'T-CD-07 L1 sạch, 0 rò PII/coChu=false, 0 ký tự phần trăm ASCII, chạy < 5000ms',
    coNapKhach.length === 0 && tepChuaKyTuCam.length === 0 && loRiengTu.length === 0 && !chuoiXuat1.includes(KY_TU_CAM) && elapsedMs < 5000,
    `elapsedMs=${elapsedMs}`,
  );
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(`test-chay-dem-vong-hoc: ${dat} passed, ${sai} failed (${Date.now() - tBatDau}ms)`);
process.exit(sai ? 1 : 0);
