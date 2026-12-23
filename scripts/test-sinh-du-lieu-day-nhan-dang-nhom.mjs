#!/usr/bin/env node
// scripts/test-sinh-du-lieu-day-nhan-dang-nhom.mjs — Kiểm thử tất định sinh dữ liệu G10 và chống lọt bộ thử 1.815 ca (#3099).
// Chỉ ghi vào thư mục tạm ngoài repo rồi dọn sạch. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { napBoThu } from './do-hoi-thoai.mjs';
import { khongDau } from './kiem-lot-bo-thu-3099.mjs';
import {
  LY_DO_TRUOT,
  DOI_CHUNG_BO_THU_THAT,
  kiemLoPhanA3099,
  doGiongChuBieu,
  doPhanBoThuHang,
} from './kiem-va-rap-phan-a-3099.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'test-3099-ds-'));
const DIR_1 = path.join(TMP_ROOT, 'ds-1');
const DIR_2 = path.join(TMP_ROOT, 'ds-2');
const DIR_LEAK = path.join(TMP_ROOT, 'ds-leak');
const FILE_PA_IN = path.join(TMP_ROOT, 'phan-a.jsonl');
const DIR_PA_OUT = path.join(TMP_ROOT, 'phan-a-out');

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}`);
  } else {
    hong += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
  return Boolean(dk);
}

function chayNode(args) {
  try {
    const stdout = execFileSync(process.execPath, args, {
      cwd: GOC,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { exit: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      exit: typeof err.status === 'number' ? err.status : 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || ''),
    };
  }
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function donSach(xoaGoc = true) {
  if (xoaGoc) {
    try { fs.rmSync(TMP_ROOT, { recursive: true, force: true }); } catch { /* bỏ qua */ }
    return;
  }
  for (const d of [DIR_1, DIR_2, DIR_LEAK, FILE_PA_IN, DIR_PA_OUT]) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* bỏ qua */ }
  }
}

try {
  donSach(false);

  // 1. Từ chối --ra trong repo với mã thoát 2
  const rThieu = chayNode(['scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs']);
  kiem('thiếu --ra thoát mã 2', rThieu.exit === 2, `exit=${rThieu.exit}`);

  for (const duongDanCam of ['data/tmp-3099', 'scripts/tmp-3099', '.']) {
    const rCam = chayNode(['scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs', `--ra=${duongDanCam}`]);
    kiem(`từ chối --ra trong repo (${duongDanCam}) với mã 2`, rCam.exit === 2, `exit=${rCam.exit}`);
  }

  // 2. Sinh hai lần độc lập với giới hạn nhỏ (<10s)
  const thamSo = [
    'scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs',
    '--gioi-han-tien-le=25',
    '--gioi-han-bieu=25',
    '--gioi-han-so-tay=25',
    '--json',
  ];
  const r1 = chayNode([...thamSo, `--ra=${DIR_1}`]);
  const r2 = chayNode([...thamSo, `--ra=${DIR_2}`]);
  kiem('chạy sinh dữ liệu lần 1 và 2 đều thoát 0', r1.exit === 0 && r2.exit === 0, `e1=${r1.exit} e2=${r2.exit} ${r1.stderr}`);

  const tepCanKiem = ['all.jsonl', 'train.jsonl', 'val.jsonl', 'holdout.jsonl', 'manifest.json'];
  const khopSha = tepCanKiem.every((f) => sha256File(path.join(DIR_1, f)) === sha256File(path.join(DIR_2, f)));
  kiem('hai lần chạy cho cùng SHA-256 trên toàn bộ JSONL và manifest.json', khopSha);

  // 3. Kiểm cấu trúc manifest, nhãn G10, không rò giữa các phần
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR_1, 'manifest.json'), 'utf8'));
  const rows = fs.readFileSync(path.join(DIR_1, 'all.jsonl'), 'utf8')
    .split('\n')
    .filter((d) => d.trim())
    .map((d) => JSON.parse(d));

  kiem('tập sinh ra có đủ 3 nguồn tien_le, bieu_thue, so_tay',
    manifest.theoNguon.tien_le > 0 && manifest.theoNguon.bieu_thue > 0 && manifest.theoNguon.so_tay > 0,
    JSON.stringify(manifest.theoNguon));
  kiem('có đủ cả hai loại đáp án NHOM_* và KHONG_MO_TA_NAO',
    manifest.theoDapAn.NHOM > 0 && manifest.theoDapAn.KHONG_MO_TA_NAO > 0,
    JSON.stringify(manifest.theoDapAn));
  kiem('tổng trong manifest khớp số dòng all.jsonl và tổng 3 phần',
    manifest.tongViDu === rows.length &&
    manifest.theoPhan.train + manifest.theoPhan.val + manifest.theoPhan.holdout === rows.length);

  const phanTheoMoTa = new Map();
  let cauTrucOk = true;
  let chiTietLoi = '';
  for (const row of rows) {
    if (typeof row.laNhomConLai !== 'boolean') {
      cauTrucOk = false;
      chiTietLoi = `thiếu boolean laNhomConLai ở ${row.id}`;
      break;
    }
    if (!['train', 'val', 'holdout'].includes(row.phan)) {
      cauTrucOk = false;
      chiTietLoi = `phan không hợp lệ ở ${row.id}: ${row.phan}`;
      break;
    }
    const mk = khongDau(row.moTa);
    if (phanTheoMoTa.has(mk) && phanTheoMoTa.get(mk) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò moTa giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoMoTa.set(mk, row.phan);

    if (row.noiDung !== 'Mô tả nào dưới đây đúng với hàng của anh/chị?') {
      cauTrucOk = false;
      chiTietLoi = `sai noiDung ở ${row.id}`;
      break;
    }
    if (!Array.isArray(row.cuaSo) || row.cuaSo.length < 2 || row.cuaSo.length > 5) {
      cauTrucOk = false;
      chiTietLoi = `sai cuaSo ở ${row.id}`;
      break;
    }
    if (!Array.isArray(row.luaChon) || row.luaChon.length !== row.cuaSo.length + 1) {
      cauTrucOk = false;
      chiTietLoi = `sai số luaChon ở ${row.id}`;
      break;
    }
    for (let i = 0; i < row.cuaSo.length; i += 1) {
      const h4 = row.cuaSo[i];
      const lc = row.luaChon[i];
      const tenChuan = String(chu(`bieu:${h4}`) || '').trim();
      if (lc.value !== `NHOM_${h4}` || lc.labelVi !== tenChuan || JSON.stringify(lc.giu) !== JSON.stringify([h4])) {
        cauTrucOk = false;
        chiTietLoi = `sai lựa chọn nhóm ${h4} ở ${row.id}`;
        break;
      }
    }
    if (!cauTrucOk) break;
    const cuoi = row.luaChon[row.luaChon.length - 1];
    if (cuoi.value !== 'KHONG_MO_TA_NAO' || cuoi.labelVi !== 'Không mô tả nào ở trên đúng' || !Array.isArray(cuoi.giu)) {
      cauTrucOk = false;
      chiTietLoi = `sai lựa chọn cuối KHONG_MO_TA_NAO ở ${row.id}`;
      break;
    }
    const mongDoi = row.cuaSo.includes(row.nhomDung) ? `NHOM_${row.nhomDung}` : 'KHONG_MO_TA_NAO';
    if (row.dapAn !== mongDoi) {
      cauTrucOk = false;
      chiTietLoi = `sai dapAn ở ${row.id}: có ${row.dapAn}, đợi ${mongDoi}`;
      break;
    }
  }
  kiem('mọi bản ghi khớp đúng hợp đồng câu hỏi G10 dauDocNhanDangNhom và không rò split', cauTrucOk, chiTietLoi);

  // 4. Kiểm chống lọt bộ thử 1.815 ca phải đạt tongTrung === 0
  const rKiem = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_1}`, '--json']);
  const kqKiem = JSON.parse(rKiem.stdout || '{}');
  kiem('kiem-lot-bo-thu-3099 trả tongBoThu=1815, tongTrung=0, EXIT=0',
    rKiem.exit === 0 && kqKiem.tongBoThu === 1815 && kqKiem.tongTrung === 0,
    `exit=${rKiem.exit} ${rKiem.stdout}`);

  // 5. Gài ca lọt từ thu-sach-hai-phan (cả trùng ID lẫn trùng mô tả không dấu) phải bắt được với EXIT=1
  const { ds: boThu } = napBoThu('thu-sach-hai-phan', 1, 20);
  const boThuSach = boThu.find((c) => (
    !c.ten.includes(String.fromCharCode(37))
    && !/\b\d{2,4}\.\d{2}/.test(c.ten)
    && !/\b\d{6,8}\b/.test(c.ten)
    && !c.ten.includes(c.nhomDung[0])
    && !/\b(?:nhóm|chương|công ty|tnhh|hóa đơn|invoice|mst)\b/i.test(c.ten)
  ));
  fs.mkdirSync(DIR_LEAK, { recursive: true });
  const dongLot = [
    {
      id: `tien_le:${boThu[0].id}`,
      nguon: 'tien_le',
      nguonId: boThu[0].id,
      moTa: 'mô tả bất kỳ không trùng chữ để kiểm tra bắt theo mã ca và số TB',
    },
    {
      id: 'bieu_thue:gia-mao-mo-ta',
      nguon: 'bieu_thue',
      nguonId: 'tax:00000000',
      moTa: khongDau(boThu[1].ten).toUpperCase(),
    },
  ];
  fs.writeFileSync(path.join(DIR_LEAK, 'all.jsonl'), `${dongLot.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  const rLot = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_LEAK}`, '--json']);
  const kqLot = JSON.parse(rLot.stdout || '{}');
  kiem('cổng kiểm bắt được ca cài lọt (cả ID và mô tả chuẩn hoá) với EXIT=1',
    rLot.exit === 1 && kqLot.tongTrung >= 2 && kqLot.soTrungId >= 1 && kqLot.soTrungMoTa >= 1,
    `exit=${rLot.exit} ${rLot.stdout}`);

  // 6. Phần B — kiểm cổng kiemLoPhanA3099, doPhanBoThuHang, rapViDuDayTuPhanA
  const kyTuPhanTram = String.fromCharCode(37);
  const dongPhanA = [
    // Ca dương tính (vi, en, zh, DE_NHAM có trich, và ca slang/nhãn rơi ngoài cửa sổ đầu để kiểm KHONG_MO_TA_NAO)
    {
      id: 'pa-ok-vi-1',
      nhom4: '8516',
      loi: 'Máy sấy tóc ion âm gấp gọn công suất 1800W dùng trong gia đình',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516', 'so-tay:8516'],
    },
    {
      id: 'pa-ok-en-1',
      nhom4: '8516',
      loi: 'Portable cordless electric steam iron for travel clothes',
      ngonNgu: 'en',
      mucChiTiet: 'TIN_RAO',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-ok-zh-1',
      nhom4: '3926',
      loi: '家用加厚塑料收纳盒桌面整理箱',
      ngonNgu: 'zh',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:3926', 'so-tay:3926'],
    },
    {
      id: 'pa-ok-de-nham-1',
      nhom4: '9602',
      loi: 'Vỏ viên nhộng rỗng bằng gelatin chưa làm cứng dùng đóng thuốc nang',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DE_NHAM',
      nguon: ['so-tay:3926', 'bieu:9602'],
      trich: 'Vỏ viên nhộng loại dùng để làm thuốc làm từ gelatin chưa được làm cứng (nhóm 96.02)',
    },
    {
      id: 'pa-ok-ngoai-cua-so',
      nhom4: '3926',
      loi: 'Dụng cụ kẹp giữ gọn dây sạc gắn cạnh bàn làm việc',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DIEN_HINH',
      nguon: ['bieu:3926'],
    },
    // Ca âm tính: THIEU_HOAC_SAI_KHUON (thiếu trich cho DE_NHAM, nhom4 lạ, sai ngonNgu)
    {
      id: 'pa-bad-khuon-1',
      nhom4: '8516',
      loi: 'Bình đun nước siêu tốc inox 1.8 lít',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DE_NHAM',
      nguon: ['so-tay:8516'],
    },
    {
      id: 'pa-bad-khuon-2',
      nhom4: '9999',
      loi: 'Bình đun nước siêu tốc inox 1.8 lít',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    // Ca âm tính: CO_KY_TU_PHAN_TRAM
    {
      id: 'pa-bad-pct-1',
      nhom4: '1806',
      loi: `Bột ca cao pha sẵn hàm lượng bơ ca cao 20${kyTuPhanTram} dùng làm bánh`,
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DIEN_HINH',
      nguon: ['bieu:1806'],
    },
    // Ca âm tính: CO_MA_HS_HOAC_SO_NHOM (chứa nhom4, mã chấm, chuỗi 6..8 số, từ khoá + số, số nhóm trong nguon)
    {
      id: 'pa-bad-hs-nhom4',
      nhom4: '8516',
      loi: 'Máy sấy tóc cầm tay mẫu 8516 công suất lớn',
      ngonNgu: 'vi',
      mucChiTiet: 'TIN_RAO',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-bad-hs-cham',
      nhom4: '8516',
      loi: 'Bàn ủi hơi nước mini chuẩn 85.16 du lịch',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-bad-hs-8so',
      nhom4: '8516',
      loi: 'Ấm đun siêu tốc mã khai 85167990 inox 304',
      ngonNgu: 'vi',
      mucChiTiet: 'TIN_RAO',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-bad-hs-tukhoa',
      nhom4: '8516',
      loi: 'Bếp hồng ngoại gia đình thuộc nhóm 85 thiết bị điện',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-bad-hs-nguon',
      nhom4: '8516',
      loi: 'Thiết bị gia nhiệt không phải nồi hơi công nghiệp 8419 công suất nhỏ',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DE_NHAM',
      nguon: ['chu-giai:8419', 'bieu:8516'],
      trich: 'Loại trừ thiết bị đun nước nóng gia dụng sang nhóm 85.16',
    },
    // Ca âm tính: CO_TEN_DOANH_NGHIEP_HOA_DON
    {
      id: 'pa-bad-dn-1',
      nhom4: '8516',
      loi: 'Máy sấy tóc nhập khẩu bởi Công ty TNHH Thương mại Ánh Dương',
      ngonNgu: 'vi',
      mucChiTiet: 'TIN_RAO',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    {
      id: 'pa-bad-dn-2',
      nhom4: '8516',
      loi: 'Electric kettle supplied by ABC Trading Co., Ltd. invoice no 9981',
      ngonNgu: 'en',
      mucChiTiet: 'TIN_RAO',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    // Ca âm tính: TRUNG_TRONG_LO (trùng chuẩn hoá với pa-ok-vi-1)
    {
      id: 'pa-bad-trung-lo',
      nhom4: '8516',
      loi: 'May say toc ion am gap gon cong suat 1800w dung trong gia dinh',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
    // Ca âm tính: TRUNG_BO_THU_1815 (lấy trực tiếp 1 mô tả sạch trong thu-sach-hai-phan nhưng id mới)
    {
      id: 'pa-bad-trung-bothu',
      nhom4: boThuSach.nhomDung[0],
      loi: boThuSach.ten,
      ngonNgu: 'vi',
      mucChiTiet: 'TEN_CHAT_LIEU_CONG_DUNG',
      loai: 'DIEN_HINH',
      nguon: [`bieu:${boThuSach.nhomDung[0]}`],
    },
    // Ca âm tính: GIONG_CHU_NHOM_BIEU_THUE (chép nguyên văn chữ nhóm 0101 hoặc 1 vế của 8516)
    {
      id: 'pa-bad-giong-bieu-1',
      nhom4: '0101',
      loi: 'Ngựa, lừa, la sống',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:0101'],
    },
    {
      id: 'pa-bad-giong-bieu-2',
      nhom4: '8516',
      loi: 'Bình đun nước nóng tức thời hoặc bình đun nước nóng có dự trữ và thiết bị đun kiểu nhúng, dùng điện',
      ngonNgu: 'vi',
      mucChiTiet: 'TEN',
      loai: 'DIEN_HINH',
      nguon: ['bieu:8516'],
    },
  ];

  fs.writeFileSync(FILE_PA_IN, `${dongPhanA.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

  const kqPa = kiemLoPhanA3099(FILE_PA_IN);
  kiem('kiemLoPhanA3099 lọc đúng 5 dòng đạt và 14 dòng trượt',
    kqPa.tongDong === dongPhanA.length && kqPa.soDat === 5 && kqPa.soTruot === 14,
    `dat=${kqPa.soDat} truot=${kqPa.soTruot} demLyDo=${JSON.stringify(kqPa.demLyDo)}`);

  kiem('đếm đủ tất cả 7 mã lý do trượt trong LY_DO_TRUOT',
    kqPa.demLyDo[LY_DO_TRUOT.THIEU_HOAC_SAI_KHUON] === 2
    && kqPa.demLyDo[LY_DO_TRUOT.CO_KY_TU_PHAN_TRAM] === 1
    && kqPa.demLyDo[LY_DO_TRUOT.CO_MA_HS_HOAC_SO_NHOM] === 5
    && kqPa.demLyDo[LY_DO_TRUOT.CO_TEN_DOANH_NGHIEP_HOA_DON] === 2
    && kqPa.demLyDo[LY_DO_TRUOT.TRUNG_TRONG_LO] === 1
    && kqPa.demLyDo[LY_DO_TRUOT.TRUNG_BO_THU_1815] === 1
    && kqPa.demLyDo[LY_DO_TRUOT.GIONG_CHU_NHOM_BIEU_THUE] === 2,
    JSON.stringify(kqPa.demLyDo));

  const giongThap = doGiongChuBieu('Máy sấy tóc ion âm gấp gọn 1800W', String(chu('bieu:8516') || ''));
  const giongCao = doGiongChuBieu('Ngựa, lừa, la sống', String(chu('bieu:0101') || ''));
  kiem('doGiongChuBieu cho điểm thấp với lời khách và điểm cao khi chép chữ biểu thuế',
    giongThap.diem < 0.70 && giongCao.diem >= 0.70,
    `thap=${giongThap.diem} cao=${giongCao.diem}`);

  const kqThuHang = await doPhanBoThuHang(kqPa.dongDat);
  const tongThuHang = kqThuHang.phanBo.dungDau
    + kqThuHang.phanBo.hang2Den5
    + kqThuHang.phanBo.hang6Den40
    + kqThuHang.phanBo.vangMat;
  kiem('doPhanBoThuHang đếm đủ tổng dòng đạt và giữ đúng số đối chứng bộ thử thật',
    tongThuHang === kqPa.soDat
    && JSON.stringify(kqThuHang.doiChungBoThuThat) === JSON.stringify(DOI_CHUNG_BO_THU_THAT),
    JSON.stringify(kqThuHang.phanBo));

  // Từ chối --xuat-day trong repo với mã 2
  const rPaCam = chayNode(['scripts/kiem-va-rap-phan-a-3099.mjs', `--vao=${FILE_PA_IN}`, '--xuat-day=data/tmp-3099-pa']);
  kiem('kiem-va-rap-phan-a-3099 từ chối --xuat-day trong repo với mã 2', rPaCam.exit === 2, `exit=${rPaCam.exit}`);

  // Chạy CLI end-to-end với --xuat-day ngoài repo
  const rPaCli = chayNode([
    'scripts/kiem-va-rap-phan-a-3099.mjs',
    `--vao=${FILE_PA_IN}`,
    `--xuat-day=${DIR_PA_OUT}`,
    '--json',
  ]);
  const baoCaoPa = JSON.parse(rPaCli.stdout || '{}');
  kiem('CLI kiem-va-rap-phan-a-3099 chạy exit 0 và ráp đủ ví dụ dạy G10 (có cả NHOM_* và KHONG_MO_TA_NAO)',
    rPaCli.exit === 0
    && baoCaoPa.rapG10?.tongViDu === 5
    && baoCaoPa.rapG10?.theoDapAn?.NHOM >= 1
    && baoCaoPa.rapG10?.theoDapAn?.KHONG_MO_TA_NAO >= 1
    && Boolean(baoCaoPa.rapG10?.sha256?.all),
    `exit=${rPaCli.exit} ${rPaCli.stderr} ${JSON.stringify(baoCaoPa.rapG10?.theoDapAn)}`);

  const rKiemPaOut = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_PA_OUT}`, '--json']);
  const kqKiemPaOut = JSON.parse(rKiemPaOut.stdout || '{}');
  kiem('dữ liệu ráp từ Phần A qua cổng kiem-lot-bo-thu-3099 với tongTrung=0',
    rKiemPaOut.exit === 0 && kqKiemPaOut.tongTrung === 0 && kqKiemPaOut.tongViDu === 5,
    rKiemPaOut.stdout);

  // 7. Không có byte 0x25 trong các kịch bản mới và các manifest.json sinh ra
  const tepSoan = [
    path.join(GOC, 'scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs'),
    path.join(GOC, 'scripts/kiem-lot-bo-thu-3099.mjs'),
    path.join(GOC, 'scripts/kiem-va-rap-phan-a-3099.mjs'),
    path.join(GOC, 'scripts/test-sinh-du-lieu-day-nhan-dang-nhom.mjs'),
    path.join(DIR_1, 'manifest.json'),
    path.join(DIR_PA_OUT, 'manifest.json'),
  ];
  const co0x25 = tepSoan.filter((p) => fs.readFileSync(p).includes(0x25));
  kiem('không có byte 0x25 trong các kịch bản mới và manifest.json', co0x25.length === 0, co0x25.join(', '));
} finally {
  donSach();
}

console.log(`${dat}/${dat + hong} passed, ${hong} failed`);
process.exit(hong === 0 ? 0 : 1);
