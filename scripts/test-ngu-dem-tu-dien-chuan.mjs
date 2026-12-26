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
const { thuNhanCaDaSoat, dungCaTuSoCa, chayNguDemChoCaDaSoat } = require(path.join(GOC, 'lib/tri-thuc/thu-nhan-ca-chot.js'));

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
    danhSach: [{ id: 'hist-1', tenHang: 'Đầu nối giảm nhanh bằng nhựa' }],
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
      JSON.stringify({ id: 'cli-hist', tenHang: 'Đầu nối giảm nhanh bằng nhựa' }),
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

// ── Vòng khép: ca đã chốt đúng -> cổng thuNhanCaDaSoat -> đúc thẳng -> gộp kho -> lần sau tra trúng ──
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
const caMongTay = (them = {}) => {
  const canCu = new Map(vetMongTayHopLe.flatMap((b) => b.trich).map((t) => [t.id, t.cau]));
  return {
    id: 'khep-1',
    tenHang: 'Móng tay giả bằng nhựa, dạng miếng dán sẵn keo',
    maHsChot: '39269099',
    canCuCau: [...canCu].map(([idCau, trich]) => ({ idCau, trich })),
    vetKiemTra: { vet: vetMongTayHopLe },
    vaiTroNguoiChot: 'CHUYEN_VIEN_XNK',
    ...them,
  };
};

// Ca 14: ca đã qua cổng thì đúc thẳng dù kho thực thể trống; dữ kiện chỉ có nhờ hỏi thêm phải hỏi lại ở lần sau
{
  const khoTrong = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-khep-trong-'));
  try {
    const tuyChon = { thuMucThucThe: khoTrong, ducTuDienChuan: true, ngay: '2026-12-22', timTriThucFn: async () => ({ thucThe: [], cau: [], ketLuan: null }) };
    const { ketQuaNguDem: kq } = await chayNguDemChoCaDaSoat([caMongTay({
      duKienDayDu: true,
      duKien: [
        { khoa: 'nhanDangNhom:3926|3304', giaTri: 'NHOM_3926', trich: 'Móng tay giả bằng nhựa' },
        { khoa: 'chon_duoi_bieu_3926', giaTri: 'bieu:392690', trich: 'khách chọn trên màn hình' },
        { khoa: 'cachDung', giaTri: 'dùng một lần' },
      ],
    })], tuyChon);
    const x = kq.tuDienChuan.daDuc[0];
    const dk = new Map((x?.mucChuan.dieuKienBatBuoc || []).map((d) => [d.khoa, d.nguonDuKien]));
    const lanSau = traCuaTatTuDienChuan({ moTaKhach: x?.mucChuan.tenHangGoc }, [x?.mucChuan].filter(Boolean));
    const daTraLoi = traCuaTatTuDienChuan({ moTaKhach: x?.mucChuan.tenHangGoc, facts: { chon_duoi_bieu_3926: 'bieu:392690', cachDung: 'dùng một lần' } }, [x?.mucChuan].filter(Boolean));
    ca('P2.14 ca đã qua cổng đúc thẳng khi kho chưa có tên này; dữ kiện từ câu trả lời thành điều kiện và lần sau vẫn hỏi',
      kq.tomTat.soDucTuDienChuan === 1
      && kq.hangCho.length === 0
      && kq.batBien.hopLe === true
      && dk.get('nhomHang4So') === 'MO_TA'
      && dk.get('chon_duoi_bieu_3926') === 'TRA_LOI'
      && dk.get('chon_duoi_bieu_392690') === 'MO_TA'
      && dk.get('cachDung') === 'TRA_LOI'
      && lanSau.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN
      && lanSau.thuocTinhThieu.join() === 'chon_duoi_bieu_3926,cachDung'
      && daTraLoi.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
      && daTraLoi.maHsChot === '39269099',
      `lanSau=${lanSau.trangThai}:${lanSau.thuocTinhThieu} daTraLoi=${daTraLoi.trangThai} dk=${JSON.stringify([...dk])}`);

    // Ca 15: NGUOC — thiếu người chốt, vết hỏng, tên ngắn trùng món khác mã
    const thieuNguoi = await chayNguDemChoCaDaSoat([caMongTay({ vaiTroNguoiChot: null })], tuyChon);
    const vetCut = await chayNguDemChoCaDaSoat([caMongTay({ vetKiemTra: { vet: vetMongTayHopLe.slice(0, 2) } })], tuyChon);
    const mucDuc = thuNhanCaDaSoat(caMongTay({ duKienDayDu: true })).mucDuc;
    const thucTheKhac = (ten, ma) => new Map([['kho:1', { id: 'kho:1', ten, tenKhac: [], chot: { ma } }]]);
    const trungTenNgan = ducUngVienTuDienChuanTuNguDem({ caDaSoat: [{ ...mucDuc, tenNgan: 'Móng tay giả bằng nhựa' }], banDoThucThe: thucTheKhac('móng tay giả bằng nhựa', '33043000') });
    const trungTenDay = ducUngVienTuDienChuanTuNguDem({ caDaSoat: [mucDuc], banDoThucThe: thucTheKhac(mucDuc.tenHang, '33043000') });
    const cungMa = ducUngVienTuDienChuanTuNguDem({ caDaSoat: [{ ...mucDuc, tenNgan: 'Móng tay giả bằng nhựa' }], banDoThucThe: thucTheKhac('móng tay giả bằng nhựa', '39269099') });
    ca('P2.15 NGUOC thiếu người chốt hoặc vết cụt thì không đúc; tên ngắn trùng món khác mã thì không gắn, tên đầy đủ trùng món khác mã thì từ chối',
      thieuNguoi.ketQuaNguDem.tuDienChuan.tuChoi[0]?.lyDoTuChoi[0] === 'THIEU_NGUOI_CHOT'
      && vetCut.daNhan.length === 0 && vetCut.biTuChoi.length === 1
      && trungTenNgan.daDuc.length === 1
      && trungTenNgan.daDuc[0].lyDoBoTenNgan === 'TRUNG_THUC_THE_KHAC:kho:1'
      && trungTenNgan.daDuc[0].mucChuan.cumDinhDanh.every((c) => c.toLowerCase() !== 'móng tay giả bằng nhựa')
      && trungTenDay.daDuc.length === 0 && trungTenDay.tuChoi[0].lyDoTuChoi[0] === 'TRAI_THUC_THE_DA_CO:kho:1'
      && cungMa.daDuc[0]?.tenNgan === 'Móng tay giả bằng nhựa',
      JSON.stringify({ a: thieuNguoi.ketQuaNguDem.tuDienChuan.tuChoi, b: trungTenNgan.daDuc[0]?.lyDoBoTenNgan, c: trungTenDay.tuChoi, d: cungMa.daDuc[0]?.lyDoBoTenNgan }).slice(0, 500));
  } finally {
    fs.rmSync(khoTrong, { recursive: true, force: true });
  }
}

// Ca 16: đi TRỌN VÒNG bằng chuỗi thật trên thông báo công khai 3927/TB-TCHQ (nửa được đúc), kho tạm chưa có món này
{
  const { chayCli, gopMucDucVaoThucThe, napMucDucVaoKhoRieng, soThongBaoCongKhai } = await import('./tri-thuc/chay-dem-vong-hoc.mjs');
  const { moSoCa, nhanTraLoi } = require(path.join(GOC, 'lib/tri-thuc/hoi-thoai.js'));
  const { chayMotLuotGhepChuoi } = require(path.join(GOC, 'lib/tri-thuc/ghep-chuoi.js'));
  const { timTriThuc } = require(path.join(GOC, 'lib/tri-thuc/cua-vao-cong.js'));
  const { nuaCuaSo } = require(path.join(GOC, 'lib/tri-thuc/chia-doi-tb-tchq.js'));
  const goc = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-khep-tron-'));
  try {
    const TEN = 'Dụng cụ dập tạo lỗ tròn bên trong của sản phẩm bánh răng';
    const LOI = `${TEN}, được lấp trong máy công cụ (máy dập nguội), dùng để tạo ra sản phẩm bánh răng bằng thép`;
    // Người đọc thông báo: chỉ trả lời câu nào có đoạn nguyên văn trong lời thông báo, còn lại nói không rõ.
    const doc = { NHOM_8207: 'máy công cụ (máy dập nguội)', 'bieu:820730': 'Dụng cụ dập tạo lỗ tròn' };
    let soCa = moSoCa({ maLuot: 'tron-vong', kenh: 'CONG_MCP', nguoiTraLoi: 'LLM_CUA_KHACH', loiKhach: LOI });
    let kq = null;
    for (let i = 0; i < 8; i += 1) {
      kq = await chayMotLuotGhepChuoi(soCa, { boKenh: ['K_TIEN_LE'], nhanDangNhom: true, hoiMoBuoc0: true });
      if (kq.loiRa?.loai !== 'DUNG_HOI') break;
      soCa = nhanTraLoi(kq.soCa, {
        loiKhach: '(đọc thông báo)',
        duKien: (kq.loiRa.cauHoi || []).map((c) => {
          const chon = (c.luaChon || []).find((o) => doc[o.value]);
          return chon
            ? { khoa: c.khoa, giaTri: chon.value, bangChung: { loai: 'LOI_KHACH', trich: doc[chon.value] } }
            : { khoa: c.khoa, giaTri: 'KHONG_RO', bangChung: {} };
        }),
      });
    }
    const caSoat = dungCaTuSoCa(kq.soCa, { maHsChot: '82073000', vaiTroNguoiChot: 'THONG_BAO_PHAN_LOAI', nguon: 'tb-tchq:3927/TB-TCHQ', id: 'tron-vong', tenNgan: TEN });
    const caSaiMa = dungCaTuSoCa(kq.soCa, { maHsChot: '82079000', vaiTroNguoiChot: 'THONG_BAO_PHAN_LOAI' });

    const dirTt = path.join(goc, 'thuc-the');
    const dirNguon = path.join(dirTt, 'nguon');
    fs.mkdirSync(dirNguon, { recursive: true });
    for (const f of fs.readdirSync(path.join(GOC, 'data/thuc-the/nguon')).filter((x) => /82/.test(x))) fs.copyFileSync(path.join(GOC, 'data/thuc-the/nguon', f), path.join(dirNguon, f));
    const tepNguon = path.join(dirNguon, 'ten-thi-truong-82.json');
    const tep82 = path.join(dirTt, '82.jsonl');
    const chuaCo = (e) => (e.cach || e.chot?.kiemCheo?.cach) !== 'TB_TCHQ_XAC_NHAN';
    fs.writeFileSync(tepNguon, `${JSON.stringify(JSON.parse(fs.readFileSync(tepNguon, 'utf8')).filter(chuaCo), null, 1)}\n`, 'utf8');
    fs.writeFileSync(tep82, docJsonl(path.join(GOC, 'data/thuc-the/82.jsonl')).filter(chuaCo).map((e) => `${JSON.stringify(e)}\n`).join(''), 'utf8');
    const soDongTruoc = docJsonl(tep82).length;
    const truoc = await timTriThuc(TEN, { thuMuc: dirTt });

    const tepCa = path.join(goc, 'ca.jsonl');
    fs.writeFileSync(tepCa, `${JSON.stringify(caSoat)}\n`, 'utf8');
    const lenh = (them) => chayCli(['--thu-muc-so-vong', path.join(goc, 'rong'), '--tep-ca-da-soat', tepCa, '--thu-muc-thuc-the', dirTt, '--thu-muc-nguon', dirNguon,
      '--duc-tu-dien-chuan', '--bo-qua-do-sach', '--ra', path.join(goc, 'ra'), ...them], { inKetQua: false });
    const khoiDau = fs.readFileSync(tep82, 'utf8');
    const kho = await lenh([]);
    const khongDoi = fs.readFileSync(tep82, 'utf8') === khoiDau;
    const ghi = await lenh(['--ghi-thuc-the']);
    const sauGhi = [tep82, tepNguon].map((f) => fs.readFileSync(f, 'utf8'));
    const lai = await lenh(['--ghi-thuc-the']);
    const sauLai = [tep82, tepNguon].map((f) => fs.readFileSync(f, 'utf8'));
    const sau = await timTriThuc(TEN, { thuMuc: dirTt });
    const mucDuc = ghi.kq.tuDienChuan.daDuc[0];
    const traGoc = traCuaTatTuDienChuan({ moTaKhach: LOI }, [mucDuc?.mucChuan].filter(Boolean));
    const traNgan = traCuaTatTuDienChuan({ moTaKhach: TEN }, [mucDuc?.mucChuan].filter(Boolean));

    ca('P2.16 trọn vòng trên 3927/TB-TCHQ: chuỗi tự tới 82073000 -> qua cổng -> đúc -> gộp kho -> tra lại trúng; chạy khô không ghi, chạy lại không sinh trùng',
      caSoat?.maHsChot === '82073000' && caSaiMa === null
      && !truoc.ketLuan
      && kho.tomTatIn.gopThucThe.seGhi.length === 1 && khongDoi
      && ghi.tomTatIn.gopThucThe.chuongDungLai.join() === '82'
      && docJsonl(tep82).length === soDongTruoc + 1
      && lai.tomTatIn.gopThucThe.seGhi.length === 0 && lai.tomTatIn.gopThucThe.daCo.length === 1
      && sauGhi.every((x, i) => x === sauLai[i])
      && sau.ketLuan?.ma === '82073000' && sau.ketLuan.daKiemVet === true
      && sau.ketLuan.giaDinh.includes('máy công cụ (máy dập nguội)')
      && traGoc.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
      && traNgan.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN,
      `truoc=${truoc.ketLuan?.ma || 'chua co'} sau=${sau.ketLuan?.ma} goc=${traGoc.trangThai} ngan=${traNgan.trangThai} gop=${JSON.stringify(ghi.tomTatIn.gopThucThe).slice(0, 300)}`);

    // Ca 17: NGUOC — ca khách không ra data/thuc-the, nửa đo không đúc, thông báo khác mã cùng tên thì không ghi
    const soNuaDo = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => `${n}/TB-TCHQ`).find((so) => nuaCuaSo(so) === 'THU');
    const rieng = [{ ...mucDuc, nguon: 'phan-hoi:fb-1' }];
    const daNap = [];
    const nap = async (dauVao, dapAn) => { daNap.push({ dauVao, dapAn }); return { ok: true }; };
    const gopRieng = gopMucDucVaoThucThe(rieng, { thuMucThucThe: dirTt });
    const gopNuaDo = gopMucDucVaoThucThe([{ ...mucDuc, nguon: `tb-tchq:${soNuaDo}` }], { thuMucThucThe: dirTt });
    const tepTb = path.join(goc, 'thong-bao.json');
    fs.writeFileSync(tepTb, JSON.stringify({ 82074000: [{ tbTchqNumber: '3927/TB-TCHQ', productName: TEN, outcome: '82074000', technicalSpec: 'Dụng cụ dập' }] }), 'utf8');
    fs.writeFileSync(tep82, khoiDau, 'utf8');
    fs.writeFileSync(tepNguon, '[]\n', 'utf8');
    require(path.join(GOC, 'lib/tri-thuc/thuc-the.js')).datLai();
    const gopTrai = gopMucDucVaoThucThe([mucDuc], { thuMucThucThe: dirTt, tepThongBao: tepTb });
    const napKho = await napMucDucVaoKhoRieng(rieng, { nap });
    const napGhi = await napMucDucVaoKhoRieng(rieng, { ghi: true, nap });
    const napCongKhai = await napMucDucVaoKhoRieng([mucDuc], { ghi: true, nap });
    ca('P2.17 NGUOC ca của khách không vào data/thuc-the mà chỉ vào kho riêng khi có cờ; thông báo nửa đo không đúc; thông báo khác gọi cùng tên ra mã khác thì bỏ',
      gopRieng.seGhi.length === 0 && gopRieng.boQua.length === 0
      && soThongBaoCongKhai(`tb-tchq:${soNuaDo}`) === null && gopNuaDo.seGhi.length === 0
      && gopTrai.seGhi.length === 0 && /^THONG_BAO_KHAC_MA:3927\/TB-TCHQ->82074000$/.test(gopTrai.boQua[0]?.lyDo || '')
      && napKho.seNap === 1 && napKho.daNap === 0
      && napGhi.daNap === 1 && daNap.length === 1 && daNap[0].dapAn.results[0].hs === '82073000'
      && napCongKhai.seNap === 0,
      JSON.stringify({ gopRieng, gopNuaDo, gopTrai, napKho, napGhi }).slice(0, 600));
  } finally {
    fs.rmSync(goc, { recursive: true, force: true });
  }
}

console.log(`test-ngu-dem-tu-dien-chuan: ${dat} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
