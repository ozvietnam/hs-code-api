#!/usr/bin/env node
/**
 * scripts/test-ngu-dem-tu-dien-chuan.mjs — Kiểm chứng vòng P2:
 * Khép vòng Ngủ đêm (ngu-dem.js) -> Đúc Từ điển chuẩn cuối chuỗi (tu-dien-chuan-dau-ra.js)
 * qua cổng kiểm vết sống (kiemVet) và đối chiếu ngược cửa tắt đầu chuỗi.
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

// Nạp tu-dien-chuan-dau-ra trước ngu-dem để kiểm tra không lỗi vòng lặp require.
const {
  TRANG_THAI_TRA,
  traCuaTatTuDienChuan,
} = require(path.join(GOC, 'lib/tri-thuc/tu-dien-chuan-dau-ra.js'));
const {
  chayNguDem,
  ducUngVienTuDienChuanTuNguDem,
} = require(path.join(GOC, 'lib/tri-thuc/ngu-dem.js'));
const { chu } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const { thongTinNutBieu } = require(path.join(GOC, 'lib/tri-thuc/bac-bieu.js'));

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const trichAnhEm = (id) => (thongTinNutBieu(id)?.phamViTru || []).map((sId) => ({ id: sId, cau: chu(sId) }));

let dat = 0;
let sai = 0;
function ca(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

const vetMongTayHopLe = [
  {
    bac: '4 số',
    chon: 'bieu:3926',
    trich: [
      { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' },
      { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
      { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
    ],
  },
  { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEm('bieu:392690')] },
  { bac: '7 số', chon: 'bieu:3926909', trich: [...trichAnhEm('bieu:3926909')] },
  {
    bac: '8 số',
    chon: 'bieu:39269099',
    trich: [
      { id: 'bieu:39269099', cau: 'Loại khác' },
      { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
      ...trichAnhEm('bieu:39269099'),
    ],
  },
];

// Ca 1: Không lỗi vòng lặp require khi nạp ngu-dem trước tu-dien-chuan-dau-ra
{
  const out = execFileSync(process.execPath, [
    '-e',
    "const nd = require('./lib/tri-thuc/ngu-dem.js'); const td = require('./lib/tri-thuc/tu-dien-chuan-dau-ra.js'); console.log(typeof nd.ducUngVienTuDienChuanTuNguDem, typeof td.ducMucTuDienChuan);",
  ], { cwd: GOC, encoding: 'utf8' }).trim();
  ca('P2.1 không vòng lặp require hai chiều ở cả 2 thứ tự nạp',
    out === 'function function', out);
}

// Ca 2: Giữ tương thích ngược khi ducTuDienChuan=false (mặc định)
{
  const kqMacDinh = await chayNguDem({
    danhSach: [{ id: 'compat-1', tenHang: 'móng tay giả' }],
    ngay: '2026-12-05',
  });
  ca('P2.2 giữ nguyên cấu trúc trả về khi không bật ducTuDienChuan',
    kqMacDinh.tomTat.soChotBoSung === 1
    && !('tuDienChuan' in kqMacDinh)
    && !('soDucTuDienChuan' in kqMacDinh.tomTat)
    && !('soTuChoiTuDienChuan' in kqMacDinh.tomTat));
}

// Ca 3: Vòng khép chuẩn với thực thể có vết đủ kiemVet sống -> đúc đúng ngày & qua cửa tắt + chặn bẫy
{
  const tmpTt = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-nd-tdc-'));
  try {
    const ttChuan = {
      id: 'thi-truong:test:39269099#mong-tay-gia',
      ten: 'Móng tay nhân tạo bằng plastic',
      tenKhac: [],
      chot: {
        ma: '39269099',
        kiemCheo: { khop: true, A: 'm', B: 'm' },
        vet: vetMongTayHopLe,
      },
    };
    fs.writeFileSync(path.join(tmpTt, '39.jsonl'), JSON.stringify(ttChuan) + '\n', 'utf8');

    const fakeTim = async () => ({
      thucThe: [{ id: ttChuan.id, ten: ttChuan.ten, chot: ttChuan.chot }],
      cau: [],
      ketLuan: {
        ma: '39269099',
        thucThe: ttChuan.ten,
        canCu: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
        daKiemVet: true,
      },
    });

    const ngayKiem = '2026-12-05';
    const kq = await chayNguDem({
      danhSach: [{ id: 'hop-le-1', tenHang: 'Móng tay giả bằng nhựa' }],
      thuMucThucThe: tmpTt,
      timTriThucFn: fakeTim,
      ngay: ngayKiem,
      ducTuDienChuan: true,
    });

    const muc = kq.tuDienChuan?.daDuc?.[0]?.mucChuan;
    ca('P2.3 Ngủ đêm với vết đủ ADR-0004 đúc thành công 1 mục chuẩn, đúng ngayDuc và 0 ghi đè thực thể gốc',
      kq.tomTat.soChotBoSung === 1
      && kq.tomTat.soDucTuDienChuan === 1
      && kq.tomTat.soTuChoiTuDienChuan === 0
      && kq.batBien.hopLe === true
      && kq.batBien.soGhiDeKetLuan === 0
      && muc?.maHsChot === '39269099'
      && muc?.ngayDuc === ngayKiem
      && kq.tuDienChuan.daDuc[0].ketQuaCuaTat === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN);

    // Ca 4: Cửa tắt đầu chuỗi khớp mô tả chuẩn và trả kiemVetDat=true
    const kqCuaTat = muc ? traCuaTatTuDienChuan('Móng tay giả bằng nhựa', [muc]) : null;
    ca('P2.4 cửa tắt traCuaTatTuDienChuan trả TRUNG_TU_DIEN_CHUAN và kiemVetDat=true',
      kqCuaTat?.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
      && kqCuaTat?.kiemVetDat === true
      && kqCuaTat?.boQuaChuoiTimKiemPhanBien === true);

    // Ca 5: NGUOC — Cụm loại trừ phụ kiện/dụng cụ đi kèm phải bị chặn tại cửa tắt
    const kqChanPhuKien = muc ? traCuaTatTuDienChuan('Dũa móng tay giả bằng nhựa', [muc]) : null;
    ca('P2.5 NGUOC cụm loại trừ ("Dũa móng tay giả bằng nhựa") bị chặn BI_CHAN_LOAI_TRU',
      kqChanPhuKien?.trangThai === TRANG_THAI_TRA.BI_CHAN_LOAI_TRU
      && kqChanPhuKien?.boQuaChuoiTimKiemPhanBien === false,
      kqChanPhuKien?.trangThai);

    // Ca 6: NGUOC — Sai lệch vân tay luật (mã biểu thuế đổi/xóa) -> HET_HIEU_LUC_LUAT
    const taxGia = { '99999999': { ma: '99999999' } };
    const kqHetHieuLuc = muc ? traCuaTatTuDienChuan('Móng tay giả bằng nhựa', [muc], { taxMap: taxGia }) : null;
    ca('P2.6 NGUOC lệch vân tay luật sống bị chặn HET_HIEU_LUC_LUAT',
      kqHetHieuLuc?.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT
      && kqHetHieuLuc?.boQuaChuoiTimKiemPhanBien === false,
      kqHetHieuLuc?.trangThai);

    // Ca 7: NGUOC — Điều kiện bắt buộc thiếu thuộc tính -> dừng hỏi; thuộc tính sai -> từ chối đúc
    const kqDieuKien = ducUngVienTuDienChuanTuNguDem({
      boSung: [{
        idCauHoi: 'dk-1',
        thucTheId: ttChuan.id,
        tenGocThucThe: ttChuan.ten,
        tenKhacBoSung: { ten: 'Móng tay giả bằng nhựa', ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05', canCu: 'nhom:3926:ct:16#1' },
        maThamChieu: '39269099',
        dongThuan: 'A=B',
        toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
        dieuKienBatBuoc: [{ khoa: 'chatLieu', toanTu: 'eq', giaTri: 'plastic', cauHoiVi: 'Hàng bằng plastic hay vật liệu khác?' }],
      }],
      banDoThucThe: new Map([[ttChuan.id, ttChuan]]),
      ngay: ngayKiem,
    });
    const mucDk = kqDieuKien.daDuc[0]?.mucChuan;
    const traThieuDk = mucDk ? traCuaTatTuDienChuan('Móng tay giả bằng nhựa', [mucDk]) : null;
    const kqLechDk = ducUngVienTuDienChuanTuNguDem({
      boSung: [{
        idCauHoi: 'dk-lech',
        thucTheId: ttChuan.id,
        tenGocThucThe: ttChuan.ten,
        tenKhacBoSung: { ten: 'Móng tay giả bằng nhựa', ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05', canCu: 'nhom:3926:ct:16#1' },
        maThamChieu: '39269099',
        dongThuan: 'A=B',
        toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
        dieuKienBatBuoc: [{ khoa: 'chatLieu', toanTu: 'eq', giaTri: 'plastic', cauHoiVi: 'Hàng bằng plastic?' }],
        thuocTinhDaXacMinh: { chatLieu: 'paper' },
      }],
      banDoThucThe: new Map([[ttChuan.id, ttChuan]]),
      ngay: ngayKiem,
    });
    ca('P2.7 NGUOC mục có điều kiện bắt buộc -> hỏi ngay khi thiếu, từ chối đúc khi lệch thuộc tính',
      kqDieuKien.daDuc.length === 1
      && kqDieuKien.daDuc[0].ketQuaCuaTat === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN
      && traThieuDk?.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN
      && traThieuDk?.boQuaChuoiTimKiemPhanBien === false
      && kqLechDk.daDuc.length === 0
      && kqLechDk.tuChoi[0]?.lyDoTuChoi.includes('ROUND_TRIP_CUA_TAT_THAT_BAI:LECH_DIEU_KIEN'));

    // Ca 8: Che sạch PII trong cumDinhDanh & tôn trọng cờ chặng 3 khi gọi trực tiếp ducUngVienTuDienChuanTuNguDem
    const kqPii = ducUngVienTuDienChuanTuNguDem({
      boSung: [{
        idCauHoi: 'pii-direct',
        thucTheId: ttChuan.id,
        tenGocThucThe: ttChuan.ten,
        tenKhacBoSung: { ten: 'Móng tay giả bằng nhựa 0900000001 test@example.com', ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05', canCu: 'nhom:3926:ct:16#1' },
        cumDinhDanh: ['Móng tay giả bằng nhựa 0912345678'],
        maThamChieu: '39269099',
        dongThuan: 'A=B',
        toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
      }],
      banDoThucThe: new Map([[ttChuan.id, ttChuan]]),
      ngay: ngayKiem,
    });
    const chuoiPii = JSON.stringify(kqPii.daDuc[0]?.mucChuan?.cumDinhDanh || []);
    const kqTranhChap = ducUngVienTuDienChuanTuNguDem({
      boSung: [{
        idCauHoi: 'tranh-chap-direct',
        thucTheId: ttChuan.id,
        tenGocThucThe: ttChuan.ten,
        tenKhacBoSung: { ten: 'Móng tay giả bằng nhựa', ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05', canCu: 'nhom:3926:ct:16#1' },
        maThamChieu: '39269099',
        dongThuan: 'A=B',
        toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
        conTranhChapChuaGiai: true,
        daDoiChieuDoiThu: false,
        cauHoiConThieu: ['cần hỏi thêm'],
      }],
      banDoThucThe: new Map([[ttChuan.id, ttChuan]]),
      ngay: ngayKiem,
    });
    ca('P2.8 che PII trong cumDinhDanh và giữ chốt chặn chặng 3 khi gọi trực tiếp',
      kqPii.daDuc.length === 1
      && !/0900000001|0912345678|test@example\.com/.test(chuoiPii)
      && kqTranhChap.daDuc.length === 0
      && kqTranhChap.tuChoi[0]?.lyDoTuChoi.includes('CHUA_QUA_CHANG_SO_SANH_DOI_THU')
      && kqTranhChap.tuChoi[0]?.lyDoTuChoi.includes('CON_TRANH_CHAP_CHUA_GIAI')
      && kqTranhChap.tuChoi[0]?.lyDoTuChoi.includes('CON_CAU_HOI_TREO'));
  } finally {
    fs.rmSync(tmpTt, { recursive: true, force: true });
  }
}

// Ca 9: Chạy thật 100 phần trăm không mock trên kho data/thuc-the/ thật (vết đạt vs vết lịch sử thiếu bậc)
{
  const ngayThuc = '2026-12-05';
  const kqThatDat = await chayNguDem({
    danhSach: [{ id: 'real-ok', tenHang: 'Thịt bò nửa con ướp lạnh' }],
    ngay: ngayThuc,
    ducTuDienChuan: true,
  });
  const kqLichSu = await chayNguDem({
    danhSach: [{ id: 'hist-1', tenHang: 'móng tay giả' }],
    ngay: ngayThuc,
    ducTuDienChuan: true,
  });
  ca('P2.9 chạy thật không mock: 02011000 đủ vết ADR-0004 đúc chuẩn thành công; vết lịch sử thiếu bậc bị KIEM_VET_KHONG_DAT',
    kqThatDat.tomTat.soDucTuDienChuan === 1
    && kqThatDat.tuDienChuan?.daDuc?.[0]?.mucChuan?.maHsChot === '02011000'
    && kqThatDat.tuDienChuan?.daDuc?.[0]?.mucChuan?.ngayDuc === ngayThuc
    && kqLichSu.tomTat.soChotBoSung === 1
    && kqLichSu.tomTat.soDucTuDienChuan === 0
    && kqLichSu.tomTat.soTuChoiTuDienChuan === 1
    && (kqLichSu.tuDienChuan?.tuChoi?.[0]?.lyDoTuChoi || []).includes('KIEM_VET_KHONG_DAT'));
}

// Ca 10: NGUOC — Thiếu vết hoặc chưa đủ đồng thuận chuẩn -> từ chối sạch
{
  const kqTuChoi = ducUngVienTuDienChuanTuNguDem({
    boSung: [
      {
        idCauHoi: 'bad-dong-thuan',
        thucTheId: 'e1',
        maThamChieu: '39269099',
        dongThuan: 'DON_PHUONG',
        tenKhacBoSung: { ten: 'Móng tay giả', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05' },
      },
      {
        idCauHoi: 'bad-missing-vet',
        thucTheId: 'e2',
        maThamChieu: '39269099',
        dongThuan: 'A=B',
        tenKhacBoSung: { ten: 'Móng tay giả', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-05' },
        toaDoGhim: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }],
      },
    ],
    banDoThucThe: new Map([
      ['e2', { id: 'e2', ten: 'Móng tay giả', chot: { ma: '39269099', vet: [] } }],
    ]),
  });
  ca('P2.10 NGUOC từ chối đơn phương và từ chối thực thể rỗng vết',
    kqTuChoi.daDuc.length === 0
    && kqTuChoi.tuChoi[0]?.lyDoTuChoi.includes('CHUA_DU_DONG_THUAN_CHUAN')
    && kqTuChoi.tuChoi[1]?.lyDoTuChoi.includes('THIEU_VET_KIEM_TRA'));
}

// Ca 11: Bất biến sạch mã & ranh giới L1
{
  const srcNguDem = fs.readFileSync(path.join(GOC, 'lib/tri-thuc/ngu-dem.js'), 'utf8');
  const srcCli = fs.readFileSync(path.join(GOC, 'scripts/tri-thuc/ngu-dem.mjs'), 'utf8');
  const srcTest = fs.readFileSync(__filename, 'utf8');
  ca('P2.11 bất biến 0 mạng, 0 biến môi trường, 0 LLM, 0 ký tự phần trăm ASCII (cả lib và CLI)',
    !/fetch\(|process\.env|callLlm|goiLlm/i.test(srcNguDem)
    && !/fetch\(|process\.env|callLlm|goiLlm/i.test(srcCli)
    && !srcNguDem.includes(KY_TU_PHAN_TRAM)
    && !srcCli.includes(KY_TU_PHAN_TRAM)
    && !srcTest.includes(KY_TU_PHAN_TRAM));
}

// Ca 12: CLI scripts/tri-thuc/ngu-dem.mjs với --duc-tu-dien-chuan xuất tệp JSONL nạp thẳng vào cửa tắt + kiểm tham số sai
{
  const tmpCli = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-cli-tdc-'));
  const cliPath = path.join(GOC, 'scripts', 'tri-thuc', 'ngu-dem.mjs');
  const tepVao = path.join(tmpCli, 'vao.jsonl');
  const dirRaOn = path.join(tmpCli, 'ra-on');
  const dirRaOff = path.join(tmpCli, 'ra-off');
  const envSach = { ...process.env, GEMINI_API_KEY: '', GOOGLE_API_KEY: '' };
  try {
    fs.writeFileSync(tepVao, [
      JSON.stringify({ id: 'cli-ok', tenHang: 'Thịt bò nửa con ướp lạnh', sdt: '0912345678' }),
      JSON.stringify({ id: 'cli-hist', tenHang: 'móng tay giả' }),
      JSON.stringify({ id: 'cli-unk', tenHang: 'mặt hàng hoàn toàn lạ chưa có 999' }),
    ].join('\n') + '\n', 'utf8');

    const rOn = spawnSync(process.execPath, [
      '--no-warnings',
      cliPath,
      `--vao=${tepVao}`,
      `--ra=${dirRaOn}`,
      '--ngay=2026-12-05',
      '--duc-tu-dien-chuan',
    ], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });

    const tepTdc = path.join(dirRaOn, 'tu-dien-chuan-ngu-dem.jsonl');
    const tepTuChoi = path.join(dirRaOn, 'tu-choi-tu-dien-chuan.jsonl');
    const rawTdc = fs.existsSync(tepTdc) ? fs.readFileSync(tepTdc, 'utf8') : '';
    const rawTuChoi = fs.existsSync(tepTuChoi) ? fs.readFileSync(tepTuChoi, 'utf8') : '';
    const dsMucTuDia = rawTdc.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const dsTuChoi = rawTuChoi.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const kqCuaTatDia = dsMucTuDia.length > 0
      ? traCuaTatTuDienChuan({ moTaKhach: 'Thịt bò nửa con ướp lạnh' }, dsMucTuDia)
      : null;

    const rOff = spawnSync(process.execPath, [
      '--no-warnings',
      cliPath,
      '--vao', tepVao,
      '--ra', dirRaOff,
      '--ngay', '2026-12-05',
    ], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });

    const rNgaySai = spawnSync(process.execPath, ['--no-warnings', cliPath, '--vao', tepVao, '--ngay', '05-12-2026'], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });
    const rGioiHanSai = spawnSync(process.execPath, ['--no-warnings', cliPath, '--vao', tepVao, '--gioi-han=0'], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });
    const rThieuVao = spawnSync(process.execPath, ['--no-warnings', cliPath, '--vao', '--ra', dirRaOff], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });
    const rRongRa = spawnSync(process.execPath, ['--no-warnings', cliPath, '--vao', tepVao, '--ra='], { cwd: GOC, env: envSach, encoding: 'utf8', input: '' });

    ca('P2.12 CLI --duc-tu-dien-chuan xuất tu-dien-chuan-ngu-dem.jsonl nạp thẳng cửa tắt (02011000), ghi tu-choi, 0 PII, giữ tương thích off và chặn tham số sai (exit 2)',
      rOn.status === 0
      && !rOn.stdout.includes(KY_TU_PHAN_TRAM)
      && rOn.stdout.includes('1 đúc từ điển chuẩn · 1 từ chối đúc')
      && !rawTdc.includes('0912345678')
      && !rawTuChoi.includes('0912345678')
      && dsMucTuDia.length === 1
      && dsMucTuDia[0]?.maHsChot === '02011000'
      && kqCuaTatDia?.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
      && kqCuaTatDia?.maHsChot === '02011000'
      && kqCuaTatDia?.kiemVetDat === true
      && dsTuChoi.length === 1
      && dsTuChoi[0]?.idCauHoi === 'cli-hist'
      && (dsTuChoi[0]?.lyDoTuChoi || []).includes('KIEM_VET_KHONG_DAT')
      && rOff.status === 0
      && !fs.existsSync(path.join(dirRaOff, 'tu-dien-chuan-ngu-dem.jsonl'))
      && !fs.existsSync(path.join(dirRaOff, 'tu-choi-tu-dien-chuan.jsonl'))
      && rNgaySai.status === 2
      && rGioiHanSai.status === 2
      && rThieuVao.status === 2
      && rRongRa.status === 2,
      `on=${rOn.status} muc=${dsMucTuDia.length} ct=${kqCuaTatDia?.trangThai}/${kqCuaTatDia?.maHsChot} tc=${dsTuChoi.length} off=${rOff.status} errs=${rNgaySai.status}/${rGioiHanSai.status}/${rThieuVao.status}/${rRongRa.status}`);
  } finally {
    fs.rmSync(tmpCli, { recursive: true, force: true });
  }
}

// Ca 13: NGUOC — Hợp đồng tham số chặt, kiểm đường dẫn/ngày lịch và rào bảo vệ --ra cho CLI ngu-dem.mjs
{
  const tmpGuard = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-cli-guard-'));
  const cliPath = path.join(GOC, 'scripts', 'tri-thuc', 'ngu-dem.mjs');
  const tepVao = path.join(tmpGuard, 'vao.jsonl');
  const dirTtHopLe = path.join(tmpGuard, 'tt-hop-le');
  const dirRaNhuan = path.join(tmpGuard, 'ra-nhuan');
  const linkData = path.join(tmpGuard, 'link-data');
  const envSach = { ...process.env, GEMINI_API_KEY: '', GOOGLE_API_KEY: '' };
  const chayCli = (args) => spawnSync(process.execPath, ['--no-warnings', cliPath, ...args], {
    cwd: GOC,
    env: envSach,
    encoding: 'utf8',
    input: '',
  });
  let taoLinkDuoc = false;
  try {
    fs.writeFileSync(tepVao, JSON.stringify({ id: 'g1', tenHang: 'Thịt bò nửa con ướp lạnh' }) + '\n', 'utf8');
    fs.mkdirSync(dirTtHopLe, { recursive: true });
    try {
      fs.symlinkSync(path.join(GOC, 'data'), linkData, process.platform === 'win32' ? 'junction' : 'dir');
      taoLinkDuoc = true;
    } catch {
      taoLinkDuoc = false;
    }

    const dirCamData = path.join(GOC, 'data', '_p2_cam_ghi_test');
    const dirCamDataDotDot = path.join(GOC, 'data', '..p2_cam_ghi_test');
    const dirCamLib = path.join(GOC, 'lib', '_p2_cam_ghi_test');
    const dirCamLibDotDot = path.join(GOC, 'lib', '..p2_cam_ghi_test');
    const dirCamApi = path.join(GOC, 'api', '_p2_cam_ghi_test');
    const dirCamGit = path.join(GOC, '.git', '_p2_cam_ghi_test');
    const dirCamLink = path.join(linkData, '_p2_cam_ghi_link_test');
    const dirCamLinkDotDot = path.join(linkData, '..p2_cam_ghi_link_test');

    const danhSachCaChan = [
      ['co-go-nham', ['--vao', tepVao, '--duc-tu-dien-chua']],
      ['co-bool-gan-true', ['--vao', tepVao, '--duc-tu-dien-chuan=true']],
      ['co-bool-gan-false', ['--vao', tepVao, '--duc-tu-dien-chuan=false']],
      ['co-la', ['--vao', tepVao, '--co-la']],
      ['co-la-eq', ['--vao', tepVao, '--co-la=1']],
      ['doi-so-thua', ['--vao', tepVao, 'extra_arg']],
      ['co-lap-ngay', ['--vao', tepVao, '--ngay', '2026-12-05', '--ngay', '2026-12-06']],
      ['thieu-thu-muc-thuc-the', ['--vao', tepVao, '--thu-muc-thuc-the']],
      ['rong-thu-muc-thuc-the', ['--vao', tepVao, '--thu-muc-thuc-the=']],
      ['thieu-thu-muc-nguon', ['--vao', tepVao, '--thu-muc-nguon', '--duc-tu-dien-chuan']],
      ['trang-thu-muc-luat', ['--vao', tepVao, '--thu-muc-luat=   ']],
      ['vao-khong-ton-tai', ['--vao', path.join(tmpGuard, 'khong-co.jsonl')]],
      ['vao-la-thu-muc', ['--vao', tmpGuard]],
      ['ra-la-tep-thuong', ['--vao', tepVao, '--ra', tepVao]],
      ['ra-cha-la-tep-thuong', ['--vao', tepVao, '--ra', path.join(tepVao, 'con')]],
      ['tt-khong-ton-tai', ['--vao', tepVao, '--thu-muc-thuc-the', path.join(tmpGuard, 'khong-co-dir')]],
      ['nguon-la-tep-thuong', ['--vao', tepVao, '--thu-muc-nguon', tepVao]],
      ['luat-khong-ton-tai', ['--vao', tepVao, '--thu-muc-luat', path.join(tmpGuard, 'khong-co-luat')]],
      ['ngay-gia-2026-02-31', ['--vao', tepVao, '--ngay', '2026-02-31']],
      ['ngay-gia-2025-02-29', ['--vao', tepVao, '--ngay', '2025-02-29']],
      ['ngay-gia-2026-04-31', ['--vao', tepVao, '--ngay', '2026-04-31']],
      ['ra-cam-data', ['--vao', tepVao, '--ra', dirCamData]],
      ['ra-cam-data-dotdot', ['--vao', tepVao, '--ra', dirCamDataDotDot]],
      ['ra-cam-lib', ['--vao', tepVao, '--ra', dirCamLib]],
      ['ra-cam-lib-dotdot', ['--vao', tepVao, '--ra', dirCamLibDotDot]],
      ['ra-cam-api', ['--vao', tepVao, '--ra', dirCamApi]],
      ['ra-cam-git', ['--vao', tepVao, '--ra', dirCamGit]],
      ['ra-cam-goc-repo', ['--vao', tepVao, '--ra', GOC]],
    ];
    if (taoLinkDuoc) {
      danhSachCaChan.push(['ra-cam-link-data', ['--vao', tepVao, '--ra', dirCamLink]]);
      danhSachCaChan.push(['ra-cam-link-data-dotdot', ['--vao', tepVao, '--ra', dirCamLinkDotDot]]);
    }

    const caLoi = [];
    for (const [nhan, args] of danhSachCaChan) {
      const r = chayCli(args);
      if (r.status !== 2 || !String(r.stderr || '').trim()) {
        caLoi.push(`${nhan}:status=${r.status}`);
      }
    }

    const rNhuanHopLe = chayCli([
      '--vao', tepVao,
      '--ra', dirRaNhuan,
      '--ngay', '2024-02-29',
      '--gioi-han', '1',
      '--thu-muc-thuc-the', dirTtHopLe,
    ]);

    const khongTaoThuMucCam = !fs.existsSync(dirCamData)
      && !fs.existsSync(dirCamDataDotDot)
      && !fs.existsSync(dirCamLib)
      && !fs.existsSync(dirCamLibDotDot)
      && !fs.existsSync(dirCamApi)
      && !fs.existsSync(dirCamGit)
      && !fs.existsSync(path.join(GOC, 'data', '_p2_cam_ghi_link_test'))
      && !fs.existsSync(path.join(GOC, 'data', '..p2_cam_ghi_link_test'));

    ca('P2.13 NGUOC CLI chặn cờ lạ/đối số thừa, thiếu --thu-muc-*, đường dẫn/ngày lịch sai và --ra đụng api/lib/data/.git (exit 2), chấp nhận ngày nhuận 2024-02-29',
      caLoi.length === 0
      && khongTaoThuMucCam
      && rNhuanHopLe.status === 0
      && fs.existsSync(path.join(dirRaNhuan, 'tom-tat-ngu-dem.json')),
      `chan=${danhSachCaChan.length - caLoi.length}/${danhSachCaChan.length} link=${taoLinkDuoc} nhuan=${rNhuanHopLe.status}${caLoi.length ? ' loi=' + caLoi.join(',') : ''}`);
  } finally {
    if (taoLinkDuoc && fs.existsSync(linkData)) {
      try {
        fs.unlinkSync(linkData);
      } catch {
        try { fs.rmdirSync(linkData); } catch { /* bỏ qua */ }
      }
    }
    fs.rmSync(tmpGuard, { recursive: true, force: true });
  }
}

console.log(`test-ngu-dem-tu-dien-chuan: ${dat} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
