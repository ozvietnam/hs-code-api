#!/usr/bin/env node
// scripts/di-bang/phan-tich-cau-hoi-v1-3.mjs — Phân tích toàn bộ 758 câu hỏi trong 73 vết V1.3 (0 lượt gọi mô hình).
// Gán đúng 1 loại trong 6 nhãn QT giao (#2506#issuecomment-7249635643):
//   CAN_THAT | UNG_VIEN_SAI | LOAI_TRU_XA | DA_CO_TRONG_MO_TA | TACH_PHAN_TU | KHAC
// Xuất báo cáo docs/di-bang/phan-tich-cau-hoi-v1-3.md (0 ký tự phần trăm).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

export const CAC_NHAN_LOAI = [
  'CAN_THAT',
  'UNG_VIEN_SAI',
  'LOAI_TRU_XA',
  'DA_CO_TRONG_MO_TA',
  'TACH_PHAN_TU',
  'KHAC',
];

export const NHOM_VANG_ORDER = ['3926', '4016', '8516', '9405'];

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    if (!t.startsWith('--')) continue;
    const eq = t.indexOf('=');
    if (eq >= 0) {
      flags[t.slice(2, eq)] = t.slice(eq + 1);
    } else {
      const k = t.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[k] = next;
        i += 1;
      } else {
        flags[k] = true;
      }
    }
  }
  return flags;
}

function boPhanTram(s) {
  return String(s ?? '').replace(/%/g, ' phần trăm');
}

function lamGonO(s, maxLen = 140) {
  const clean = boPhanTram(String(s ?? ''))
    .replace(/\|/g, '/')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function dinhDangSoThapPhan(n, digits = 2) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function napDieuKienMap(gocRepo, chuongs = ['39', '40', '84', '85', '94']) {
  const dkMap = new Map();
  for (const ch of chuongs) {
    const fp = path.join(gocRepo, 'data', 'ho-so-ma', 'doc-mot-lan', ch, 'dieu-kien.jsonl');
    if (!fs.existsSync(fp)) continue;
    const lines = fs.readFileSync(fp, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      const r = JSON.parse(line);
      if (r?.id) dkMap.set(r.id, r);
    }
  }
  return dkMap;
}

/**
 * Đếm số trục dữ kiện quyết định tối thiểu mà bảng vàng ghi là thiếu cho từng ca trong 73 ca V1.3.
 * Đây là mức sàn lý tưởng (số câu CAN_THAT tối thiểu một máy tốt phải hỏi), đối chiếu theo đúng chuẩn
 * ca QT làm tay ("Bóng đèn LED 9W" = 1 câu CAN_THAT).
 */
export function demCanThatBangVangChoCa(caVang) {
  if (!caVang) return { soCau: 0, cacTruc: [] };
  if (caVang.kyVongLoai === 'VE_DONG') {
    return { soCau: 0, cacTruc: [] };
  }
  const id = String(caVang.id || '');
  const dq = String(caVang.duKienQuyetDinh || '').trim();

  // Ánh xạ chính xác từng ca theo cột "Dữ kiện quyết định" trong M-81-vang-{3926,4016,8516,9405}.md
  const bangTay = {
    // 39.26 (15 ca RE_NHANH)
    '3926-3': ['có dùng chống hóa chất/phóng xạ/cháy không'],
    '3926-4': ['có dùng chống hóa chất/phóng xạ/cháy không'],
    '3926-5': ['là hàng may mặc hay đồ phụ trợ may mặc', 'có dùng chống hóa chất/phóng xạ/cháy không'],
    '3926-6': ['có trình bày kèm áo mưa không', 'có dùng chống hóa chất/phóng xạ/cháy không'],
    '3926-8': ['chân đệm có phải phụ kiện lắp vào đồ nội thất không'],
    '3926-10': ['có phải đồ dùng văn phòng/trường học không', 'bảo vệ ở 3926.90.4 có gồm bảo vệ đồ vật không'],
    '3926-11': ['thiết bị/dụng cụ an toàn và bảo vệ có gồm vật che chắn bảo vệ hàng hóa không'],
    '3926-12': ['có phải đồ dùng văn phòng/trường học không', 'có phải đồ trang trí không'],
    '3926-13': ['có phải sản phẩm dùng cho công nghiệp không'],
    '3926-15': ['có phải sản phẩm dùng cho công nghiệp không'],
    '3926-16': ['có phải sản phẩm vệ sinh/y tế không'],
    '3926-17': ['có phải sản phẩm dùng cho công nghiệp không'],
    '3926-18': ['có phải sản phẩm vệ sinh/y tế/phẫu thuật không'],
    '3926-20': ['có phải đồ phụ trợ may mặc không', 'có phải dụng cụ bảo vệ không'],
    '3926-21': ['hạt rời có thuộc chuỗi hạt không'],
    '3926-22': ['có phải sản phẩm dùng cho công nghiệp không'],
    // 40.16 (12 ca RE_NHANH + 1 ca VE_DONG 4016-10 = 0)
    '4016-1': ['có phải lót đệm cho đồ may mặc không', 'có phải tấm ghép lát nền/ốp tường không'],
    '4016-2': ['cao su xốp hay không xốp'],
    '4016-4': ['có phải đầu tẩy gắn bút chì hay tẩy rời', 'cao su xốp hay không xốp'],
    '4016-5': ['dùng cho mục đích kỹ thuật / máy móc hay không', 'cao su xốp hay không xốp'],
    '4016-9': ['có thể bơm hơi có gồm bơm nước không'],
    '4016-11': ['có phải sản phẩm dùng cho mục đích kỹ thuật không'],
    '4016-17': ['khối bàn đạp là bộ phận hay phụ kiện theo SEN'],
    '4016-19': ['dùng cho loại xe thuộc nhóm nào của Chương 87'],
    '4016-20': ['có phải phụ kiện dùng cho xe Chương 87 không', 'có cấu tạo nhiều lớp vải theo Chú giải 4 Chương 59 không'],
    '4016-21': ['có dùng cho mục đích kỹ thuật không'],
    '4016-22': ['tấm lót để đồ trên bàn có phải khăn trải bàn không'],
    '4016-25a': ['cốt làm lốp bơm căng hơi nóng có tính là sản phẩm có thể bơm hơi không'],
    // 85.16 (16 ca RE_NHANH — mã điều kiện nguyên văn trong M-81-vang-8516.md)
    '8516-T1': ['hs:bieu:85161011:8101 (có phải bộ phân phối nước uống hay máy đun nước loại khác)'],
    '8516-T2': ['hs:bieu:85161011:8101 (có phải bộ phân phối nước uống hay máy đun nước loại khác)'],
    '8516-T3': ['hs:bieu:8516101:8101 (tức thời/dự trữ)', 'hs:bieu:85161030:8101 (kiểu nhúng)'],
    '8516-T4': ['hs:bieu:8516101:8101 (tức thời/dự trữ)', 'hs:bieu:85161030:8101 (kiểu nhúng)'],
    '8516-T6': ['hs:bieu:8516101:8101 (phân tách tức thời/dự trữ với kiểu nhúng)'],
    '8516-T7': ['hs:bieu:8516101:8101 (tức thời/dự trữ)', 'hs:bieu:85161030:8101 (kiểu nhúng)'],
    '8516-T17': ['hs:bieu:851621:8101 (loại giữ nhiệt hay không giữ nhiệt)'],
    '8516-T18': ['hs:bieu:851621:8101 (loại giữ nhiệt hay không giữ nhiệt)'],
    '8516-T24': ['hs:bieu:85164010:8101 (có thiết kế dùng hơi nước cấp từ nồi hơi công nghiệp không)'],
    '8516-T26b': ['hs:bieu:85164010:8102 (ống hơi cấp từ hệ thống nồi hơi công nghiệp hay nguồn khác)'],
    '8516-T29': ['hs:bieu:85166010:8101 (có phải nồi nấu cơm không)'],
    '8516-T49': ['hs:bieu:85168010:8101 (dùng cho lò luyện/công nghiệp)', 'hs:bieu:85168010:8102 (dùng cho máy in chữ)', 'hs:bieu:85168030:8101 (dùng cho dụng cụ gia dụng)'],
    '8516-T50': ['hs:bieu:85168010:8101 (dùng cho lò luyện/công nghiệp)', 'hs:bieu:85168010:8102 (dùng cho máy in chữ)', 'hs:bieu:85168030:8101 (dùng cho dụng cụ gia dụng)'],
    '8516-T52': ['hs:bieu:85169021:8101 (loại tấm đun điện gắn kín / bộ phận chuyên dùng nồi cơm)'],
    '8516-T53': ['hs:bieu:85168010:8101 (dùng cho lò luyện/công nghiệp)', 'hs:bieu:85168010:8102 (dùng cho máy in chữ)', 'hs:bieu:85168030:8101 (dùng cho dụng cụ gia dụng)'],
    '8516-T54': ['hs:bieu:85168010:8101 (dùng cho lò luyện/công nghiệp)', 'hs:bieu:85168010:8102 (dùng cho máy in chữ)', 'hs:bieu:85168030:8101 (dùng cho dụng cụ gia dụng)'],
    // 94.05 (28 ca RE_NHANH)
    '9405-A1': ['chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'đèn phòng mổ/đèn rọi/huỳnh quang'],
    '9405-A2': ['chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'đèn phòng mổ/đèn rọi/huỳnh quang'],
    '9405-A3': ['chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'có phải đèn phòng mổ không'],
    '9405-A4': ['kiểu đèn (trần/tường, bàn/cây hay khác)', 'chạy điện hay không', 'chỉ dùng nguồn sáng LED không'],
    '9405-A5': ['chạy điện hay không', 'chạy năng lượng quang điện không', 'chỉ dùng nguồn sáng LED không'],
    '9405-A6': ['lắp tường/trần không', 'chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không'],
    '9405-A7': ['chạy điện hay không', 'chạy năng lượng quang điện không', 'chỉ dùng nguồn sáng LED không'],
    '9405-A8': ['chạy điện hay không', 'chạy năng lượng quang điện không', 'chỉ dùng nguồn sáng LED không'],
    '9405-A9': ['có phải bộ đèn dùng cho cây Nô-en không', 'chỉ dùng nguồn sáng LED không', 'chạy điện hay không'],
    '9405-A10': ['chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không', 'vật liệu kim loại cơ bản không'],
    '9405-A11': ['chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không', 'vật liệu kim loại cơ bản không'],
    '9405-A12': ['chạy điện hay không', 'vật liệu kim loại cơ bản không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không', 'nhiên liệu'],
    '9405-A13': ['chạy điện hay không', 'nguồn năng lượng riêng (ranh giới 85.13)', 'đốt bằng dầu không'],
    '9405-A14': ['chạy điện hay không', 'nguồn năng lượng riêng (ranh giới 85.13)', 'đốt bằng dầu không'],
    '9405-A15': ['chạy điện hay không', 'nguồn năng lượng riêng (ranh giới 85.13)', 'đốt bằng dầu không'],
    '9405-A17': ['kiểu lắp đặt', 'chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không'],
    '9405-A18': ['kiểu lắp đặt', 'chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'chạy năng lượng quang điện không'],
    '9405-A19': ['chỉ dùng nguồn sáng LED không', 'có phải biển báo giao thông và đường bộ không'],
    '9405-A20': ['chỉ dùng nguồn sáng LED không'],
    '9405-A21': ['vật liệu bộ phận (thủy tinh/plastic/khác)', 'loại đèn chủ'],
    '9405-A22': ['vật liệu bộ phận', 'hình cầu hay không', 'loại đèn chủ'],
    '9405-A23': ['dùng cho đèn phòng mổ hay đèn rọi/đèn pha không'],
    '9405-A24': ['trụ thủy tinh có phải thông phong đèn không'],
    '9405-A25': ['loại đèn chủ (đèn dầu 9405.50.11/.19 hay đèn pha/rọi hay loại khác)'],
    '9405-A26': ['loại đèn chủ (đèn dầu 9405.50.11/.19 hay đèn pha/rọi)'],
    '9405-A27': ['vật liệu bộ phận (thủy tinh/plastic/khác)'],
    '9405-A28': ['loại đèn chủ (có phải đèn dầu không)'],
    '9405-A29': ['kiểu đèn', 'chạy điện hay không', 'chỉ dùng nguồn sáng LED không', 'đèn phòng mổ không'],
  };

  if (bangTay[id]) {
    return { soCau: bangTay[id].length, cacTruc: bangTay[id] };
  }
  const parts = dq.split(/[;,]/).map((x) => x.trim()).filter(Boolean);
  return { soCau: Math.max(1, parts.length), cacTruc: parts };
}

/**
 * Phân loại 1 câu hỏi trong vết V1.3 vào ĐÚNG 1 trong 6 nhãn QT:
 *   CAN_THAT | UNG_VIEN_SAI | LOAI_TRU_XA | DA_CO_TRONG_MO_TA | TACH_PHAN_TU | KHAC
 */
export function phanLoaiCauHoiTrongVet(vet, dkMap) {
  const ca = vet.caVang;
  const kq = vet.ketQuaChinh || {};
  const nh4 = String(ca.nhomVang || '');
  const tlMap = kq.chiTietTraLoi || {};
  const bcMap = kq.chiTietBangChung || {};
  const qs = kq.cauHoiCanHoi || [];

  // Kiểm tra chính nhóm vàng (nh4) đã có ít nhất 1 vế ve >= 1 trả lời CO hay chưa
  let nhomDungDaCoVeCo = false;
  for (const [k, v] of Object.entries(tlMap)) {
    if (v === 'CO' && k.startsWith(`hs:bieu:${nh4}:`)) {
      const dk = dkMap.get(k.replace(/#pt\d+$/, ''));
      if (dk && Number(dk.ve) >= 1) {
        nhomDungDaCoVeCo = true;
        break;
      }
    }
  }

  // Các đích 4 số hợp lệ bảng vàng chấp nhận (ví dụ 85.13 cho 9405-A13, 9405-A14)
  const dich4HopLe = new Set(
    (ca.kyVongDich || [])
      .map((d) => String(d).replace(/\./g, '').match(/^(\d{4})/)?.[1])
      .filter(Boolean),
  );

  // Ghi nhận các phần tử #pt đã gặp theo từng baseId trong cùng ca để nhận diện phần tử sinh thêm
  const seenPtByBase = new Map();
  // Kiểm tra trong cùng baseId có phần tử nào đã trả lời KHONG ở traLoiGoc không
  const baseHasRawKhong = new Set();
  for (const [k, info] of Object.entries(bcMap)) {
    if (/#pt\d+$/.test(k) && info?.traLoiGoc === 'KHONG') {
      baseHasRawKhong.add(k.replace(/#pt\d+$/, ''));
    }
  }

  const ketQua = [];
  for (const q of qs) {
    const qid = String(q.id || '');
    const isNgoaiKho = q.loai === 'CAN_CHUONG_NGOAI_KHO' || qid.startsWith('ngoai_kho:');
    const rawId = qid.replace(/^ngoai_kho:/, '');
    const baseId = rawId.replace(/#pt\d+$/, '');
    const hasPt = /#pt\d+$/.test(rawId);
    const dk = dkMap.get(baseId) || null;
    const mMa = /^hs:bieu:(\d{4,8}):/.exec(baseId);
    const qMa = mMa ? mMa[1] : '';
    const qNhom4 = qMa.slice(0, 4);
    const sameNhom4 = qNhom4 === nh4;
    const isExcl = isNgoaiKho || Boolean(dk?.phu);
    const bc = bcMap[qid] || null;
    const tl = tlMap[qid] || null;
    const biDoiBc = Boolean(bc?.biDoiKhongRo);
    const tlGoc = bc?.traLoiGoc || tl || null;

    let nhan = 'KHAC';
    let chiTiet = '';
    let nhomPhu = '';

    // 1. CAN_THAT — khớp đúng dữ kiện quyết định bảng vàng ghi là thiếu
    const isCanThat =
      (ca.id === '8516-T24' && baseId === 'hs:bieu:85164010:8101')
      || (ca.id === '3926-20' && baseId === 'hs:bieu:392620:8102')
      || ((ca.id === '9405-A13' || ca.id === '9405-A14') && baseId === 'hs:bieu:8513:8201');

    if (isCanThat) {
      nhan = 'CAN_THAT';
      nhomPhu = sameNhom4 ? 'TRUC_68_BANG_VANG' : 'RANH_GIOI_4SO_BANG_VANG';
      chiTiet = sameNhom4
        ? `Khớp đúng dữ kiện quyết định bảng vàng ghi thiếu (${ca.duKienQuyetDinh})`
        : `Khớp đúng ranh giới 4 số bảng vàng ghi thiếu (85.13 nguồn năng lượng riêng trong ${ca.id})`;
    } else if (hasPt) {
      const idxInBase = seenPtByBase.get(baseId) || 0;
      seenPtByBase.set(baseId, idxInBase + 1);
      // 2. TACH_PHAN_TU — phần tử nguyên tử sinh thêm câu (từ phần tử thứ 2 của cùng 1 điều kiện cha,
      //    HOẶC điều kiện loại trừ ve=0 bị tách thành phần tử như 4008:8103/8104, 4007:8103 dù vế ghép cũ không cần tách hỏi nhiều câu)
      if (idxInBase >= 1 || (dk && Number(dk.ve) === 0)) {
        nhan = 'TACH_PHAN_TU';
        nhomPhu = idxInBase >= 1 ? 'PHAN_TU_SINH_THEM' : 'PHAN_TU_VE0_LOAI_TRU';
        chiTiet = idxInBase >= 1
          ? `Phần tử tách thứ ${idxInBase + 1} của cùng điều kiện ghép ${baseId} (nhân thêm câu hỏi cho cùng 1 điều kiện)`
          : `Điều kiện loại trừ vế 0 (${baseId}) bị tách nguyên tử thành nhiều phần tử hỏi rời`;
      } else if (!sameNhom4 && !dich4HopLe.has(qNhom4)) {
        nhan = 'UNG_VIEN_SAI';
        nhomPhu = biDoiBc ? 'UV_SAI_PT_DAU_BI_DOI_BC' : 'UV_SAI_PT_DAU_KHONG_RO';
        chiTiet = `Phần tử đầu của nhóm ứng viên sai ${qNhom4} chưa loại được ở cửa 4 số (${biDoiBc ? `mô hình trả ${tlGoc}, bị đổi KHONG_RO` : `mô hình trả ${tlGoc || 'KHONG_RO'}`})`;
      } else {
        nhan = 'KHAC';
        nhomPhu = 'PT_KHAC';
        chiTiet = `Phần tử nguyên tử của ${baseId}`;
      }
    } else if (!sameNhom4 && !dich4HopLe.has(qNhom4)) {
      // 3. UNG_VIEN_SAI — câu thuộc nhóm 4 số ứng viên sai chưa loại được ở cửa 4 số
      nhan = 'UNG_VIEN_SAI';
      if (isNgoaiKho) {
        nhomPhu = 'UV_SAI_NGOAI_KHO';
        chiTiet = `Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai ${qNhom4}`;
      } else if (biDoiBc) {
        nhomPhu = 'UV_SAI_FLIP_KHONG';
        chiTiet = `Câu của nhóm ứng viên sai ${qNhom4}: mô hình đã trả ${tlGoc} nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO`;
      } else {
        nhomPhu = 'UV_SAI_RAW_KHONG_RO';
        chiTiet = `Câu của nhóm ứng viên sai ${qNhom4}: mô hình trả ${tlGoc || 'KHONG_RO'} nên chưa loại được nhóm ${qNhom4}`;
      }
    } else if (sameNhom4 && isExcl) {
      // 4. LOAI_TRU_XA vs KHAC trên chính nhóm đúng
      if (ca.id === '3926-10' && rawId === 'hs:bieu:3926:8121') {
        nhan = 'KHAC';
        nhomPhu = 'NGOAI_KHO_RANH_GIOI_GAN';
        chiTiet = 'Loại trừ sang nhóm 42.02 (chương chưa nạp) có ranh giới gần với "bìa bọc cặp hồ sơ bằng plastic"';
      } else {
        nhan = 'LOAI_TRU_XA';
        nhomPhu = isNgoaiKho ? 'LOAI_TRU_XA_NGOAI_KHO' : 'LOAI_TRU_XA_VE0';
        chiTiet = `Điều kiện loại trừ (${rawId}) sang nhóm/chương không liên quan bản chất hàng trong mô tả`;
      }
    } else if (sameNhom4 && ca.id === '4016-21' && baseId === 'hs:bieu:4016:8101') {
      nhan = 'KHAC';
      nhomPhu = 'CUA_NHOM_THIEU_TY_LE_CAU_TAO';
      chiTiet = 'Mô tả "búa có đầu bằng cao su" không nêu thân búa nên cửa nhóm 40.16 hỏi lại có làm toàn bộ từ cao su không';
    } else if (sameNhom4 && qMa.length === 4 && nhomDungDaCoVeCo) {
      // 6a. KHAC — vế OR thừa ở cửa nhóm đúng đã thoả ít nhất 1 vế CO (CO OR KHONG_RO === CO)
      nhan = 'KHAC';
      nhomPhu = 'VE_OR_THUA_NHOM_DUNG_DA_CO';
      chiTiet = `Nhóm đúng ${nh4} đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (${baseId})`;
    } else if (sameNhom4 && (biDoiBc || (ca.id === '8516-T4' && baseId === 'hs:bieu:8516:8101'))) {
      // 5. DA_CO_TRONG_MO_TA — mô tả đã nêu dữ kiện/bản chất hàng, mô hình trả lời đúng hoặc bị đổi KHONG_RO do bằng chứng chữ
      nhan = 'DA_CO_TRONG_MO_TA';
      nhomPhu = biDoiBc ? 'DA_CO_BI_DOI_BANG_CHUNG' : 'DA_CO_CAU_MENU_NHIEU_VE';
      chiTiet = biDoiBc
        ? `Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả ${tlGoc} đúng nhưng cổng bằng chứng không khớp chữ nên đổi thành KHONG_RO`
        : 'Mô tả đã ghi "Nồi đun nước nóng bằng điện cực dùng điện" nhưng câu hỏi menu nhiều vế 8516:8101 vẫn trả KHONG_RO';
    } else {
      // Các ca còn lại ở cửa chính nhóm đúng chưa đạt CO do trích ngắn thiếu từ khóa cửa nhóm (9405-A20, 9405-A25)
      nhan = 'KHAC';
      nhomPhu = 'TRICH_NGAN_THIEU_CUA_NHOM';
      chiTiet = `Trích ngắn bảng vàng của ${ca.id} thiếu chữ xác định cửa nhóm ${nh4} (chưa đạt CO ở bất kỳ vế nào)`;
    }

    ketQua.push({
      caId: ca.id,
      nhomVang: nh4,
      moTa: ca.moTa,
      qid,
      baseId,
      qNhom4,
      sameNhom4,
      hasPt,
      isNgoaiKho,
      biDoiBc,
      tlGoc,
      cauHoi: q.cauKhachTheoTruc || q.cauHoi || '',
      nhan,
      nhomPhu,
      chiTiet,
    });
  }

  return ketQua;
}

function demTheoNhomVaNhan(allRows) {
  const tongTheoNhan = Object.fromEntries(CAC_NHAN_LOAI.map((k) => [k, 0]));
  const theoNhom = {};
  for (const nh of NHOM_VANG_ORDER) {
    theoNhom[nh] = {
      soCa: 0,
      tongCau: 0,
      nhan: Object.fromEntries(CAC_NHAN_LOAI.map((k) => [k, 0])),
    };
  }
  const theoNhomPhu = {};
  const caSeenByNhom = Object.fromEntries(NHOM_VANG_ORDER.map((nh) => [nh, new Set()]));

  for (const r of allRows) {
    tongTheoNhan[r.nhan] += 1;
    theoNhom[r.nhomVang].tongCau += 1;
    theoNhom[r.nhomVang].nhan[r.nhan] += 1;
    caSeenByNhom[r.nhomVang].add(r.caId);
    const kp = `${r.nhan}::${r.nhomPhu}`;
    theoNhomPhu[kp] = (theoNhomPhu[kp] || 0) + 1;
  }
  for (const nh of NHOM_VANG_ORDER) {
    theoNhom[nh].soCa = caSeenByNhom[nh].size;
  }
  return { tongTheoNhan, theoNhom, theoNhomPhu };
}

function chon3VetTieuBieu(vets, rowsByCa, nhan) {
  // Ưu tiên chọn 3 ca đa dạng nhóm vàng và có nhiều câu thuộc nhãn đó nhất
  const candidates = [];
  for (const v of vets) {
    const rs = rowsByCa.get(v.caVang.id) || [];
    const cnt = rs.filter((r) => r.nhan === nhan).length;
    if (cnt > 0) {
      candidates.push({ vet: v, rows: rs, cnt, nhom: v.caVang.nhomVang });
    }
  }
  candidates.sort((a, b) => b.cnt - a.cnt || a.vet.caVang.id.localeCompare(b.vet.caVang.id));
  const picked = [];
  const usedNhoms = new Set();
  for (const c of candidates) {
    if (picked.length >= 3) break;
    if (!usedNhoms.has(c.nhom)) {
      picked.push(c);
      usedNhoms.add(c.nhom);
    }
  }
  for (const c of candidates) {
    if (picked.length >= 3) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}

export function taoBaoCaoPhanTichV13({ vangDir, gocRepo = REPO_ROOT }) {
  const dkMap = napDieuKienMap(gocRepo);
  const files = fs.readdirSync(vangDir).filter((f) => f.endsWith('.json')).sort();
  const vets = files.map((f) => JSON.parse(fs.readFileSync(path.join(vangDir, f), 'utf8')));

  const allRows = [];
  const rowsByCa = new Map();
  let tongCanThatBangVang = 0;
  const canThatBangVangTheoNhom = Object.fromEntries(NHOM_VANG_ORDER.map((nh) => [nh, { soCa: 0, tongCanThat: 0, caDungCap0: 0 }]));

  for (const v of vets) {
    const rows = phanLoaiCauHoiTrongVet(v, dkMap);
    allRows.push(...rows);
    rowsByCa.set(v.caVang.id, rows);

    const nh = v.caVang.nhomVang;
    const ct = demCanThatBangVangChoCa(v.caVang);
    tongCanThatBangVang += ct.soCau;
    canThatBangVangTheoNhom[nh].soCa += 1;
    canThatBangVangTheoNhom[nh].tongCanThat += ct.soCau;
    if ((v.ketQuaChinh?.capDaChot || 0) === 0) {
      canThatBangVangTheoNhom[nh].caDungCap0 += 1;
    }
  }

  const tongCauGoc = vets.reduce((acc, v) => acc + (v.ketQuaChinh?.cauHoiCanHoi?.length || 0), 0);
  if (allRows.length !== tongCauGoc) {
    throw new Error(`Lệch tổng câu hỏi: đã gán ${allRows.length} khác tổng vết ${tongCauGoc}`);
  }

  const { tongTheoNhan, theoNhom, theoNhomPhu } = demTheoNhomVaNhan(allRows);
  const sum6 = CAC_NHAN_LOAI.reduce((acc, k) => acc + tongTheoNhan[k], 0);
  if (sum6 !== allRows.length) {
    throw new Error(`Tổng 6 nhãn (${sum6}) không khớp tổng câu hỏi (${allRows.length})`);
  }

  // Đọc điều kiện 8539.52.10 trong kho luật để dẫn nguyên văn ca đối chiếu tay của QT ("Bóng đèn LED 9W")
  const dk85395210 = [...dkMap.values()].filter((d) => String(d.nut || '').startsWith('bieu:853952'));

  const out = [];
  out.push('# Phân tích câu hỏi của 73 vết V1.3 (`docs/di-bang/phan-tich-cau-hoi-v1-3.md`)');
  out.push('');
  out.push('- **Nguồn dữ liệu (0 lượt gọi thêm mô hình):** toàn bộ **73 vết JSON** đã đo sạch của V1.3 (`gemini-4-argon-high`, PR `#2539` @ `7fb81695c` trên dữ liệu M-84b `#2535` @ `7c0679645`).');
  out.push(`- **Tổng số câu hỏi V1.3 định hỏi khách ở lượt đầu:** **${allRows.length} câu** trên **${vets.length} ca** (trung bình **${dinhDangSoThapPhan(allRows.length / vets.length, 1)} câu** mỗi ca). Mọi câu hỏi đều được gán đúng 1 loại duy nhất; kiểm tổng 6 loại = **${sum6} / ${tongCauGoc} câu** (khớp tuyệt đối).`);
  out.push('- **Ghi chú quy tắc gán nhãn ưu tiên (từ gốc nguyên nhân):** `CAN_THAT` -> `TACH_PHAN_TU` (phần tử thứ 2 trở đi của cùng 1 điều kiện cha hoặc phần tử của điều kiện loại trừ vế 0 bị tách rời) -> `UNG_VIEN_SAI` (câu thuộc nhóm 4 số ứng viên không đúng, chưa loại được ở cửa 4 số) -> `LOAI_TRU_XA` (câu loại trừ trên chính nhóm đúng nhưng bản chất hàng rõ ràng không liên quan) -> `DA_CO_TRONG_MO_TA` (câu trên nhánh hợp lệ mà mô tả đã nêu dữ kiện nhưng bị cổng bằng chứng đổi sang `KHONG_RO`) -> `KHAC` (nêu rõ từng nhóm nguyên nhân bên dưới).');
  out.push('');

  out.push('## 1. Bảng đếm theo 6 loại và theo từng nhóm vàng');
  out.push('');
  out.push('| Nhóm vàng | Số ca | Tổng câu V1.3 (TB) | `CAN_THAT` | `UNG_VIEN_SAI` | `LOAI_TRU_XA` | `DA_CO_TRONG_MO_TA` | `TACH_PHAN_TU` | `KHAC` |');
  out.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const nh of NHOM_VANG_ORDER) {
    const g = theoNhom[nh];
    const tb = dinhDangSoThapPhan(g.tongCau / Math.max(1, g.soCa), 1);
    out.push(`| ${nh.slice(0, 2)}.${nh.slice(2)} | ${g.soCa} | ${g.tongCau} (${tb}) | ${g.nhan.CAN_THAT} | ${g.nhan.UNG_VIEN_SAI} | ${g.nhan.LOAI_TRU_XA} | ${g.nhan.DA_CO_TRONG_MO_TA} | ${g.nhan.TACH_PHAN_TU} | ${g.nhan.KHAC} |`);
  }
  out.push(`| **Tổng 4 nhóm** | **${vets.length}** | **${allRows.length} (${dinhDangSoThapPhan(allRows.length / vets.length, 1)})** | **${tongTheoNhan.CAN_THAT}** | **${tongTheoNhan.UNG_VIEN_SAI}** | **${tongTheoNhan.LOAI_TRU_XA}** | **${tongTheoNhan.DA_CO_TRONG_MO_TA}** | **${tongTheoNhan.TACH_PHAN_TU}** | **${tongTheoNhan.KHAC}** |`);
  out.push('');

  out.push('### Phân rã chi tiết bên trong các loại lớn (để thấy đúng đòn bẩy sửa V1.4)');
  out.push('');
  out.push('| Loại chính | Nhóm nguyên nhân con | Số câu | Giải thích gốc kỹ thuật |');
  out.push('|---|---|---:|---|');
  const moTaPhu = {
    'UNG_VIEN_SAI::UV_SAI_FLIP_KHONG': 'Mô hình đã trả `KHONG` ở cửa 4 số ứng viên sai, nhưng khoá bằng chứng vế 1 trở lên đổi thành `KHONG_RO` khiến nhóm sai không bị loại',
    'UNG_VIEN_SAI::UV_SAI_RAW_KHONG_RO': 'Mô hình trả `KHONG_RO` ở cửa 4 số ứng viên sai (thường do câu hỏi phụ thuộc vế trước hoặc điều kiện dài không chắc chắn)',
    'UNG_VIEN_SAI::UV_SAI_PT_DAU_BI_DOI_BC': 'Phần tử `#pt0` đầu tiên của điều kiện ghép thuộc nhóm ứng viên sai: mô hình đã trả `KHONG` nhưng bị đổi `KHONG_RO`',
    'UNG_VIEN_SAI::UV_SAI_PT_DAU_KHONG_RO': 'Phần tử `#pt0` đầu tiên của điều kiện ghép thuộc nhóm ứng viên sai: mô hình trả `KHONG_RO`',
    'UNG_VIEN_SAI::UV_SAI_NGOAI_KHO': 'Câu loại trừ sang chương chưa nạp đi kèm theo nhóm ứng viên sai (vì nhóm sai chưa bị loại nên kéo theo câu loại trừ của nó)',
    'TACH_PHAN_TU::PHAN_TU_SINH_THEM': 'Phần tử `#pt1`, `#pt2` sinh thêm từ cùng một điều kiện ghép đã có câu hỏi ở `#pt0` (1 điều kiện biến thành 2 đến 3 câu hỏi)',
    'TACH_PHAN_TU::PHAN_TU_VE0_LOAI_TRU': 'Điều kiện loại trừ vế 0 (ví dụ `4008:8103`, `4008:8104`, `4007:8103`) bị tách nguyên tử thành nhiều phần tử rời ở cửa nhóm',
    'KHAC::VE_OR_THUA_NHOM_DUNG_DA_CO': '**Vế OR thừa ở cửa nhóm đúng đã thoả `CO`:** nhóm đúng (`94.05`, `39.26`) đã có 1 vế cửa nhóm đạt `CO`, nhưng máy vẫn gom các vế OR `KHONG_RO` còn lại vào danh sách hỏi khách (`CO OR KHONG_RO = CO`)',
    'KHAC::TRICH_NGAN_THIEU_CUA_NHOM': 'Trích ngắn bảng vàng thiếu chữ xác định cửa nhóm đúng (`9405-A20` thiếu chữ "chiếu sáng", `9405-A25` thiếu chữ "đèn")',
    'KHAC::NGOAI_KHO_RANH_GIOI_GAN': 'Loại trừ sang chương chưa nạp có ranh giới thật (`3926-10` "bìa bọc cặp hồ sơ" đối chiếu `42.02`)',
    'KHAC::CUA_NHOM_THIEU_TY_LE_CAU_TAO': 'Câu cửa nhóm `4016:8101` hỏi "làm toàn bộ từ cao su" cho ca `4016-21` ("búa có đầu bằng cao su")',
    'DA_CO_TRONG_MO_TA::DA_CO_BI_DOI_BANG_CHUNG': 'Trên nhánh đúng, mô tả đã nêu rõ vật liệu hoặc bản chất hàng (`Chụp đèn bằng vật liệu dệt`, `túi chườm đá`, `miếng bảo hộ thân thể`, `biển quảng cáo`), mô hình trả `KHONG` đúng nhưng bằng chứng không khớp chữ nên đổi thành `KHONG_RO`',
    'DA_CO_TRONG_MO_TA::DA_CO_CAU_MENU_NHIEU_VE': 'Ca `8516-T4` ("Nồi đun nước nóng bằng điện cực dùng điện") bị hỏi lại câu menu gộp nhiều vế `8516:8101`',
    'LOAI_TRU_XA::LOAI_TRU_XA_NGOAI_KHO': 'Câu loại trừ sang chương chưa nạp trên chính nhóm đúng nhưng bản chất hàng hoàn toàn khác (vít nhựa hỏi loại trừ vít sắt, nồi điện hỏi loại trừ nồi không điện, áo mưa nhựa hỏi loại trừ áo dệt)',
    'CAN_THAT::TRUC_68_BANG_VANG': 'Đúng câu hỏi phân tầng 6 số / 8 số mà bảng vàng ghi là thiếu (`8516-T24`, `3926-20`)',
    'CAN_THAT::RANH_GIOI_4SO_BANG_VANG': 'Đúng câu hỏi ranh giới nhóm 4 số bảng vàng ghi là thiếu (`9405-A13`, `9405-A14` ranh giới `85.13`)',
  };
  for (const [kp, cnt] of Object.entries(theoNhomPhu).sort((a, b) => b[1] - a[1])) {
    const [loai, phu] = kp.split('::');
    out.push(`| \`${loai}\` | \`${phu}\` | ${cnt} | ${moTaPhu[kp] || phu} |`);
  }
  out.push('');

  out.push('## 2. Số câu `CAN_THAT` trung bình mỗi ca (sàn tối thiểu một máy tốt phải hỏi)');
  out.push('');
  out.push('- Cần phân biệt rành mạch hai con số khi đọc kết quả V1.3:');
  out.push(`  1. **Sàn lý tưởng theo bảng vàng (số câu \`CAN_THAT\` tối thiểu một máy tốt phải hỏi trên 73 ca):** tổng **${tongCanThatBangVang} câu** trên **${vets.length} ca**, trung bình **${dinhDangSoThapPhan(tongCanThatBangVang / vets.length, 2)} câu mỗi ca** (ca \`VE_DONG\` như \`4016-10\` cần **0 câu**; các ca \`RE_NHANH\` cần từ **1 đến 5 câu** tuỳ số trục dữ kiện bảng vàng ghi thiếu).`);
  out.push(`  2. **Số câu \`CAN_THAT\` mà máy V1.3 thực sự hỏi trúng ở lượt đầu:** chỉ có **${tongTheoNhan.CAN_THAT} câu** trong tổng **${allRows.length} câu** (trung bình **${dinhDangSoThapPhan(tongTheoNhan.CAN_THAT / vets.length, 2)} câu mỗi ca**). Nguyên nhân trực tiếp: **${Object.values(canThatBangVangTheoNhom).reduce((a, b) => a + b.caDungCap0, 0)} trên ${vets.length} ca** (68 ca \`RE_NHANH\` cộng ca \`4016-10\`) dừng ngay ở cửa nhóm 4 số (\`capDaChot = 0\`) do không loại được nhóm ứng viên sai, nên máy chưa đi xuống được tầng 6 số và 8 số nơi chứa câu \`CAN_THAT\`.`);
  out.push('');
  out.push('| Nhóm vàng | Số ca | Số ca dừng ở mức 0 (chưa vào nhóm) | Tổng câu `CAN_THAT` theo bảng vàng (TB mỗi ca) | Số câu `CAN_THAT` V1.3 thực sự hỏi trúng lượt đầu |');
  out.push('|---|---:|---:|---:|---:|');
  for (const nh of NHOM_VANG_ORDER) {
    const c = canThatBangVangTheoNhom[nh];
    const g = theoNhom[nh];
    out.push(`| ${nh.slice(0, 2)}.${nh.slice(2)} | ${c.soCa} | ${c.caDungCap0} | ${c.tongCanThat} (${dinhDangSoThapPhan(c.tongCanThat / Math.max(1, c.soCa), 2)}) | ${g.nhan.CAN_THAT} |`);
  }
  out.push(`| **Tổng** | **${vets.length}** | **${Object.values(canThatBangVangTheoNhom).reduce((a, b) => a + b.caDungCap0, 0)}** | **${tongCanThatBangVang} (${dinhDangSoThapPhan(tongCanThatBangVang / vets.length, 2)})** | **${tongTheoNhan.CAN_THAT}** |`);
  out.push('');

  out.push('### Đối chiếu ca chuẩn QT đã làm tay: `"Bóng đèn LED 9W"`');
  out.push('');
  out.push('- **Mô tả hàng:** `"Bóng đèn LED 9W"` (nhóm `85.39`, phân nhóm `8539.52` — bóng đèn đi-ốt phát quang LED).');
  out.push('- **Cách đếm `CAN_THAT` theo chuẩn QT:** mô tả đã xác định đủ cửa nhóm `85.39` (bóng đèn), phân nhóm `8539.52` (bóng đèn LED, không phải mô-đun LED `8539.51`). Từ `8539.52` xuống 8 số chỉ còn đúng 1 trục phân dòng: có đầu đèn ren xoáy (`8539.52.10`) hay loại khác (`8539.52.90`). Do đó số câu `CAN_THAT` tối thiểu đúng bằng **1 câu**.');
  if (dk85395210.length > 0) {
    out.push(`- **Điều kiện đối chiếu trong kho \`doc-mot-lan/85/dieu-kien.jsonl\`:** ${dk85395210.slice(0, 4).map((d) => `\`${d.id}\` ("${lamGonO(d.trich, 85)}")`).join('; ')}.`);
  }
  out.push('- Áp cùng thước đo đó lên 73 ca V1.3: những ca như `8516-T24` (*"Bàn là điện dùng trong gia đình hoặc tiệm may"*) cũng chỉ có đúng **1** câu `CAN_THAT` (`hs:bieu:85164010:8101`), và máy V1.3 khi qua được cửa nhóm đã hỏi đúng 1 câu duy nhất đó.');
  out.push('');

  out.push('## 3. Ba vết đầy đủ cho mỗi loại lớn');
  out.push('');
  const loaiLon = ['UNG_VIEN_SAI', 'TACH_PHAN_TU', 'KHAC', 'DA_CO_TRONG_MO_TA', 'LOAI_TRU_XA', 'CAN_THAT'];
  for (const loai of loaiLon) {
    const picked = chon3VetTieuBieu(vets, rowsByCa, loai);
    out.push(`### 3.${loaiLon.indexOf(loai) + 1}. Loại \`${loai}\` (tổng ${tongTheoNhan[loai]} câu trên 73 vết — trình bày ${picked.length} vết tiêu biểu)`);
    out.push('');
    for (const item of picked) {
      const v = item.vet;
      const ca = v.caVang;
      const kq = v.ketQuaChinh || {};
      const ctBv = demCanThatBangVangChoCa(ca);
      out.push(`#### Vết \`${ca.id}\` — Nhóm vàng ${ca.nhomVang.slice(0, 2)}.${ca.nhomVang.slice(2)} (${item.cnt} câu \`${loai}\` trên tổng ${item.rows.length} câu hỏi)`);
      out.push('');
      out.push(`- **Mô tả hàng:** ${lamGonO(ca.moTa, 240)}`);
      out.push(`- **Kỳ vọng bảng vàng:** \`${ca.kyVongLoai}\` · Đích: ${(ca.kyVongDich || []).join(', ') || 'theo nhánh'} · Dữ kiện quyết định bảng vàng: ${lamGonO(ca.duKienQuyetDinh || 'không thiếu', 220)} (sàn \`CAN_THAT\` bảng vàng: **${ctBv.soCau} câu**)`);
      out.push(`- **Kết quả V1.3:** \`${kq.ketQua}\` · lý do \`${kq.lyDo}\` · mức chốt \`${kq.capDaChot}\` (\`${kq.maDaChot || 'chưa chốt'}\`) · ứng viên 4 số: \`[${(kq.ungVien4So || []).join(', ')}]\` · còn lại: \`[${(kq.ungVienConLai || []).join(', ')}]\``);
      out.push('');
      out.push('| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |');
      out.push('|---:|---|---|---|---|---|');
      item.rows.forEach((r, idx) => {
        const bcTxt = r.isNgoaiKho
          ? 'ngoai_kho'
          : `${r.tlGoc || 'KHONG_RO'}${r.biDoiBc ? ' -> KHONG_RO (đổi BC)' : ''}`;
        out.push(`| ${idx + 1} | \`${r.qid}\` | ${bcTxt} | ${lamGonO(r.cauHoi, 110)} | \`${r.nhan}\` | ${lamGonO(r.chiTiet, 105)} |`);
      });
      out.push('');
    }
  }

  out.push('## 4. Tóm tắt số đếm phục vụ QT giao thiết kế V1.4 (chưa sửa luật ở đợt này)');
  out.push('');
  out.push(`1. **Nguồn phình số câu lớn nhất — \`UNG_VIEN_SAI\` (${tongTheoNhan.UNG_VIEN_SAI} trên ${allRows.length} câu):** xảy ra vì khoá bằng chứng cửa 4 số đổi câu trả lời \`KHONG\` của mô hình thành \`KHONG_RO\` trên các nhóm ứng viên sai (\`${theoNhomPhu['UNG_VIEN_SAI::UV_SAI_FLIP_KHONG'] || 0}\` câu đơn + \`${theoNhomPhu['UNG_VIEN_SAI::UV_SAI_PT_DAU_BI_DOI_BC'] || 0}\` câu phần tử đầu), giữ lại nhiều nhóm sai và làm **${Object.values(canThatBangVangTheoNhom).reduce((a, b) => a + b.caDungCap0, 0)} trên ${vets.length} ca** (68 ca \`RE_NHANH\` cộng ca \`4016-10\`) dừng ngay ở mức 0.`);
  out.push(`2. **Nguồn lớn thứ hai — \`TACH_PHAN_TU\` (${tongTheoNhan.TACH_PHAN_TU} trên ${allRows.length} câu):** tách phần tử nguyên tử nhân một điều kiện ghép thành 2 đến 3 câu hỏi rời (\`${theoNhomPhu['TACH_PHAN_TU::PHAN_TU_SINH_THEM'] || 0}\` câu phần tử thứ 2 trở đi) và tách rời cả điều kiện loại trừ vế 0 (\`${theoNhomPhu['TACH_PHAN_TU::PHAN_TU_VE0_LOAI_TRU'] || 0}\` câu).`);
  out.push(`3. **Nguồn lớn thứ ba — \`KHAC\` (${tongTheoNhan.KHAC} trên ${allRows.length} câu, trong đó \`${theoNhomPhu['KHAC::VE_OR_THUA_NHOM_DUNG_DA_CO'] || 0}\` câu là vế OR thừa):** ngay trên chính nhóm đúng đã có một vế cửa nhóm trả lời \`CO\` (\`94.05\`, \`39.26\`), máy vẫn gom hỏi toàn bộ các vế OR \`KHONG_RO\` còn lại dù phép tuyển \`CO OR KHONG_RO\` đã chắc chắn đúng.`);
  out.push(`4. **Nguồn thứ tư và thứ năm — \`DA_CO_TRONG_MO_TA\` (${tongTheoNhan.DA_CO_TRONG_MO_TA} câu) và \`LOAI_TRU_XA\` (${tongTheoNhan.LOAI_TRU_XA} câu):** xuất hiện khi máy đã vào trong nhóm đúng (ví dụ \`3926-16\`, \`3926-20\`, \`9405-A28\`) hoặc khi điều kiện loại trừ sang chương chưa nạp bắn ra dù bản chất vật liệu/công dụng đã khác hẳn.`);
  out.push(`5. **Mốc đích tham chiếu:** sàn \`CAN_THAT\` theo bảng vàng trên 73 ca là **${dinhDangSoThapPhan(tongCanThatBangVang / vets.length, 2)} câu mỗi ca**, tiệm cận đích tạm của CEO (không quá 3 câu và 0 ca sai).`);
  out.push('');

  const markdown = boPhanTram(out.join('\n'));
  return {
    markdown,
    tongCau: allRows.length,
    soCa: vets.length,
    tongTheoNhan,
    theoNhom,
    theoNhomPhu,
    tongCanThatBangVang,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const flags = parseArgs(process.argv.slice(2));
  const defaultVangDir = path.join(
    process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache'),
    'di-bang-v1-3',
    'gemini-4-argon-high',
    'vang',
  );
  const vangDir = path.resolve(String(flags['vang-dir'] || defaultVangDir));
  const outPath = path.resolve(String(flags.out || path.join(REPO_ROOT, 'docs', 'di-bang', 'phan-tich-cau-hoi-v1-3.md')));

  const res = taoBaoCaoPhanTichV13({ vangDir, gocRepo: REPO_ROOT });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, res.markdown, 'utf8');
  console.log(JSON.stringify({
    outPath,
    soCa: res.soCa,
    tongCau: res.tongCau,
    tongTheoNhan: res.tongTheoNhan,
    tongCanThatBangVang: res.tongCanThatBangVang,
    tbCanThatBangVang: Number((res.tongCanThatBangVang / res.soCa).toFixed(2)),
    tbCanThatV13: Number((res.tongTheoNhan.CAN_THAT / res.soCa).toFixed(2)),
  }, null, 2));
}
