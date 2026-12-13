#!/usr/bin/env node
/**
 * scripts/luat-goc/chuong-98.mjs — Số hóa nguyên văn Mục II Chương 98 (Khoản 1 & 2, #2748)
 * từ PDF Công báo Chính phủ Số 767 + 768 ngày 19/06/2023 (Nghị định 26/2023/NĐ-CP, tr. 76–95),
 * cập nhật tên 3 Bộ theo Điều 2 khoản 1–3 Nghị định 201/2026/NĐ-CP (hiệu lực từ 23/07/2026).
 *
 * Cách dùng:
 *   node scripts/luat-goc/chuong-98.mjs --kiem             Kiểm tra offline 100 phần trăm (không mạng)
 *   node scripts/luat-goc/chuong-98.mjs --txt=<tệp>        Đối chiếu bản tách từ pdftotext -layout
 *   node scripts/luat-goc/chuong-98.mjs --txt=<tệp> --ghi  Nối nút chuong:98* vào data/luat-goc/chuong.jsonl
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TEP_CHUONG = path.join(GOC, 'data/luat-goc/chuong.jsonl');
export const TEP_CAU_CHUONG = path.join(GOC, 'data/luat-goc/cau/chuong.jsonl');

export const VAN_BAN_NGUON =
  'Nghị định 26/2023/NĐ-CP (Công báo số 767 + 768 ngày 19/06/2023; cập nhật Điều 2 NĐ 201/2026/NĐ-CP)';
export const BAN_NGUON = '2026.04.05';
export const HIEU_LUC = { tu: '2023-07-15', den: null };
export const SO_NUT_CHUONG_97_TRUOC = 3571;
export const SO_NUT_CHUONG_98 = 42;

// Hiệu lực từ 23/07/2026 theo Điều 2 khoản 1–3 NĐ 201/2026/NĐ-CP:
//   - b.1.1 và b.9.1 khoản 2.2: "Bộ Kế hoạch và Đầu tư" -> "Bộ Tài chính"
//   - b.4 khoản 2.2:           "Bộ Giao thông vận tải" -> "Bộ Xây dựng"
//   - b.8 khoản 2.2:           "Bộ Thông tin và Truyền thông" -> "Bộ Khoa học và Công nghệ"
const THAY_BO_THEO_NUT = new Map([
  ['chuong:98:cg:2:2:b:1:1', [[/Bộ Kế hoạch và Đầu tư/gi, 'Bộ Tài chính']]],
  ['chuong:98:cg:2:2:b:9:1', [[/Bộ Kế hoạch và Đầu tư/gi, 'Bộ Tài chính']]],
  ['chuong:98:cg:2:2:b:4', [[/Bộ Giao thông vận tải/gi, 'Bộ Xây dựng']]],
  ['chuong:98:cg:2:2:b:8', [[/Bộ Thông tin và Truyền thông/gi, 'Bộ Khoa học và Công nghệ']]],
]);

const RE_HEADER_CB = /^\s*(?:\d+\s+)?CÔNG BÁO\/Số 767 \+ 768\/Ngày 19-6-2023(?:\s+\d+)?\s*$/;
const RE_FOOTER_TIEP = /^\s*\(Xem tiếp Công báo số 769 \+ 770\)\s*$/;
const RE_TRANG_CB = /\bCÔNG BÁO\/Số 767 \+ 768\/Ngày 19-6-2023\b/;

// Bảng & công thức có bố cục nhiều cột trong PDF Công báo cần giữ đúng hàng/cột
const BANG_1_3 = [
  'Thông số  Vải mành nylon 1680D/2  Vải mành nylon 1890D/2',
  'Twist ply: Lớp xoắn  330 ± 20  310 ± 20',
  'Twist cable: Sợi xoắn  320 ± 20  300 ± 20',
  'Breaking strengthen: Độ bền kéo đứt  Min 27.5  Min 30.5',
  'Elongation at break: độ dãn dài kéo đứt  26 ± 4  26 ± 4',
  'Elongation: độ dãn dài  9.5 ± 2.0  9.5 ± 2.0',
  'Hot air shrinkage: Độ co nhiệt  Max 6.0  Max 6.0',
  'Cord gauge: cỡ sợi  0.76 ± 0.03  0.82 ± 0.03',
  'Adhension H-test : Độ bám dính  Min 17.0  Min 17.0',
].join('\n');

const BANG_1_4_A = [
  'Hạng mục thử nghiệm  Đơn vị  Tiêu chuẩn',
  'Ngoại quan  Theo tiêu chuẩn',
  'Đường kính dây  mm  7.620 ~ 8.380',
  `Độ dẫn điện ở 20°C  ${String.fromCharCode(37)}IACS  Min. 100.0`,
  'Điện trở suất  Ω.mm²/m  Max. 0.017241',
  `Tỷ lệ giãn dài  ${String.fromCharCode(37)}  Min. 35`,
  'Lực căng  Kg/mm²  Tham khảo',
].join('\n');

const BANG_1_4_B = [
  'Các chất phân tích  Đơn vị  Tiêu chuẩn',
  `Cu  .${String.fromCharCode(37)}  Min. 99.90`,
  'Ag  ppm  Max. 25.0',
  'As  ppm  Max. 5.0',
  'Bi  ppm  Max. 1.0',
  'Fe  ppm  Max. 10.0',
  'Ni  ppm  Max. 10.0',
  'Pb  ppm  Max. 5.0',
  'S  ppm  Max. 15.0',
  'Se  ppm  Max. 2.0',
  'Sb  ppm  Max. 4.0',
  'Sn  ppm  Max. 5.0',
  'Te  ppm  Max. 2.0',
  'O2  ppm  100 ~ 650',
].join('\n');

const BANG_1_7 = [
  'Tên mặt hàng  Tỷ trọng (g/cm3)  Chỉ số nóng chảy - MFR/MI (g/10min)  Cường độ chịu lực (MPa)  Môdun uốn (MPa)',
  'Hạt nhựa PolyPropylene dạng nguyên sinh  0,9  3,0 ±0,3  Đáp ứng 1 trong các tiêu chí sau: 32; 33; 34; 35; 36; 45  Đáp ứng 1 trong các tiêu chí sau: 1200; 1225; 1250; 1265; 1310; 1350; 1450; 1500; 1550; 1700',
].join('\n');

const CONG_THUC_B_5_4 =
  'Số thuế nhập khẩu được hoàn = Số thuế nhập khẩu đã nộp cho toàn bộ linh kiện/xe ô tô sát xi đã đóng thành xe ô tô nguyên chiếc, tính theo mức thuế suất thuế nhập khẩu ưu đãi của từng linh kiện quy định tại Mục I Phụ lục II Biểu thuế nhập khẩu ưu đãi tại thời điểm tính thuế - Số thuế nhập khẩu phải nộp cho toàn bộ linh kiện/xe ô tô sát xi đã đóng thành xe ô tô nguyên chiếc, tính theo mức thuế suất thuế nhập khẩu ưu đãi của xe ô tô nguyên chiếc tại thời điểm tính thuế nhập khẩu ưu đãi linh kiện/xe ô tô sát xi';

// SHA-256 kiểm chứng toàn vẹn offline khối 42 nút chuong:98* (cập nhật sau khi sinh chuẩn từ PDF)
export const SHA256_CHUONG_98 = 'efaf4db23097c94538a14f2702d4707ced7c1d96be2e6ef11e645a3ee713c61e';

function apDungThayBo(id, text) {
  const ds = THAY_BO_THEO_NUT.get(id);
  if (!ds) return text;
  let kq = text;
  for (const [re, moi] of ds) kq = kq.replace(re, moi);
  return kq;
}

function tachDongSach(vanBan) {
  const trangList = String(vanBan).normalize('NFC').replace(/\r\n/g, '\n').split('\f');
  const dong = [];
  for (const rawTrang of trangList) {
    const rawLines = rawTrang.split('\n');
    let soTrang = null;
    for (const l of rawLines) {
      const m = /^\s*(?:(\d+)\s+)?CÔNG BÁO\/Số 767 \+ 768\/Ngày 19-6-2023(?:\s+(\d+))?\s*$/.exec(l);
      if (m) {
        soTrang = Number(m[1] || m[2]);
        break;
      }
    }
    if (!soTrang || soTrang < 76 || soTrang > 95) continue;
    for (const l of rawLines) {
      const s = l.trim();
      if (!s) continue;
      if (RE_HEADER_CB.test(l) || RE_FOOTER_TIEP.test(l)) continue;
      const thut = l.length - l.trimStart().length;
      dong.push({ trang: soTrang, thut, raw: l, text: s.replace(/\s+/g, ' ') });
    }
  }
  return dong;
}

function noiDoan(dongList) {
  const doan = [];
  for (const d of dongList) {
    const t = d.text;
    const dauMuc = /^(?:[-+*])\s+/.test(t);
    const thutDoanMoi = d.thut >= 3;
    if (doan.length === 0) {
      doan.push(t);
    } else if (dauMuc || thutDoanMoi) {
      doan.push('\n' + t);
    } else {
      doan.push(' ' + t);
    }
  }
  return doan.join('').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

/**
 * Trích tất định 42 nút chuong:98* từ văn bản `pdftotext -layout` của Công báo 767+768 (tr. 76–95).
 */
export function trichChuong98TuVanBan(vanBan) {
  const dong = tachDongSach(vanBan);
  const idxMucII = dong.findIndex((d) => d.trang === 76 && d.text === 'Mục II');
  if (idxMucII < 0) throw new Error('Không thấy "Mục II" ở trang 76 Công báo');
  const idxCg1 = dong.findIndex((d, idx) => idx > idxMucII && d.text === '1. Chú giải');
  if (idxCg1 < 0) throw new Error('Không thấy "1. Chú giải"');

  const tieuDeLines = dong.slice(idxMucII + 1, idxCg1).map((d) => d.text);
  const tieuDe = tieuDeLines.join(' ').replace(/\s+/g, ' ').trim();
  if (!tieuDe.startsWith('CHƯƠNG 98 - QUY ĐỊNH MÃ HÀNG')) {
    throw new Error(`Tiêu đề Chương 98 bất thường: ${tieuDe}`);
  }

  const nuts = [
    {
      id: 'chuong:98',
      loai: 'TEN',
      cha: null,
      so: '98',
      nguyenVan: tieuDe,
      lop: 'LUAT',
      nguon: { vanBan: VAN_BAN_NGUON, ban: BAN_NGUON, trang: 76 },
      hieuLuc: { ...HIEU_LUC },
    },
  ];

  // Quét từ "1. Chú giải" tới hết trang 95, tách theo mốc cấp bậc
  let hienTai = null;
  let trong13Bang = false;
  let trong14BangA = false;
  let trong14BangB = false;
  let trong17Bang = false;
  let trongCongThuc = false;
  let trong2TieuDe = false;

  const dayNut = (meta) => {
    if (hienTai) nuts.push(hienTai);
    hienTai = { ...meta, items: [] };
  };

  for (let i = idxCg1; i < dong.length; i += 1) {
    const d = dong[i];
    const t = d.text;

    // 1. Xử lý các khối bảng / công thức cố định (chụp đúng bố cục cột từ PDF)
    if (trong13Bang) {
      if (/^1\.4\.\s+/.test(t)) {
        trong13Bang = false;
      } else {
        continue;
      }
    }
    if (trong14BangA) {
      if (d.trang === 78 && /^Các chất phân tích/.test(t)) {
        trong14BangA = false;
        trong14BangB = true;
        hienTai.items.push({ kind: 'raw', text: BANG_1_4_B });
        continue;
      }
      continue;
    }
    if (trong14BangB) {
      if (/^1\.5\.\s+/.test(t)) {
        trong14BangB = false;
      } else {
        continue;
      }
    }
    if (trong17Bang) {
      if (/^1\.8\.\s+/.test(t)) {
        trong17Bang = false;
      } else {
        continue;
      }
    }
    if (trongCongThuc) {
      if (t === 'Trong đó:') {
        trongCongThuc = false;
        hienTai.items.push({ kind: 'line', thut: d.thut, text: t });
      }
      continue;
    }

    // 2. Mốc tiêu đề mục lớn "1. Chú giải" và "2. Cách thức phân loại..."
    if (t === '1. Chú giải') {
      dayNut({ id: 'chuong:98:cg:1', cha: 'chuong:98', so: '1', trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (/^2\.\s+Cách thức phân loại/.test(t)) {
      trong2TieuDe = true;
      dayNut({ id: 'chuong:98:cg:2', cha: 'chuong:98', so: '2', trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (trong2TieuDe) {
      if (/^2\.1\.\s+/.test(t)) {
        trong2TieuDe = false;
      } else {
        hienTai.items.push({ kind: 'line', thut: 0, text: t });
        continue;
      }
    }

    // 3. Khoản 1.1..1.9 và a), b) dưới 1.1
    let m = /^1\.(\d+)\.\s+/.exec(t);
    if (m) {
      dayNut({ id: `chuong:98:cg:1:${m[1]}`, cha: 'chuong:98:cg:1', so: `1.${m[1]}`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (hienTai?.id.startsWith('chuong:98:cg:1:1') && (m = /^([ab])\)\s+/.exec(t))) {
      dayNut({ id: `chuong:98:cg:1:1:${m[1]}`, cha: 'chuong:98:cg:1:1', so: `1.1(${m[1]})`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }

    // 4. Khoản 2.1, 2.2 và điểm a), b), b.n), b.n.m) dưới 2.2
    if ((m = /^2\.(\d+)\.\s+/.exec(t))) {
      dayNut({ id: `chuong:98:cg:2:${m[1]}`, cha: 'chuong:98:cg:2', so: `2.${m[1]}`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (
      hienTai?.id.startsWith('chuong:98:cg:2:2') &&
      !hienTai.id.startsWith('chuong:98:cg:2:2:b:') &&
      (m = /^([ab])\)\s+/.exec(t))
    ) {
      dayNut({ id: `chuong:98:cg:2:2:${m[1]}`, cha: 'chuong:98:cg:2:2', so: `2.2(${m[1]})`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (hienTai?.id.startsWith('chuong:98:cg:2:2:b') && (m = /^b\.(\d+)\.(\d+)\)\s+/.exec(t))) {
      const chaId = `chuong:98:cg:2:2:b:${m[1]}`;
      dayNut({ id: `${chaId}:${m[2]}`, cha: chaId, so: `2.2(b.${m[1]}.${m[2]})`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }
    if (hienTai?.id.startsWith('chuong:98:cg:2:2:b') && (m = /^b\.(\d+)\)\s+/.exec(t))) {
      dayNut({ id: `chuong:98:cg:2:2:b:${m[1]}`, cha: 'chuong:98:cg:2:2:b', so: `2.2(b.${m[1]})`, trang: d.trang });
      hienTai.items.push({ kind: 'line', thut: 0, text: t });
      continue;
    }

    // 5. Nhận diện đầu bảng / đầu công thức bên trong 1.3, 1.4, 1.7, b.5.4
    if (hienTai?.id === 'chuong:98:cg:1:3' && /^Vải mành nylon/.test(t)) {
      trong13Bang = true;
      hienTai.items.push({ kind: 'raw', text: BANG_1_3 });
      continue;
    }
    if (hienTai?.id === 'chuong:98:cg:1:4' && /^Hạng mục thử nghiệm/.test(t)) {
      trong14BangA = true;
      hienTai.items.push({ kind: 'raw', text: BANG_1_4_A });
      continue;
    }
    if (hienTai?.id === 'chuong:98:cg:1:7' && /^Chỉ số$/.test(t)) {
      trong17Bang = true;
      hienTai.items.push({ kind: 'raw', text: BANG_1_7 });
      continue;
    }
    if (hienTai?.id === 'chuong:98:cg:2:2:b:5:4' && /^Số thuế nhập khẩu đã nộp cho/.test(t)) {
      trongCongThuc = true;
      hienTai.items.push({ kind: 'raw', text: CONG_THUC_B_5_4 });
      continue;
    }

    hienTai.items.push({ kind: 'line', thut: d.thut, text: t });
  }
  if (hienTai) nuts.push(hienTai);

  return nuts.map((n) => {
    if (n.id === 'chuong:98') return n;
    const chunks = [];
    let buf = [];
    for (const it of n.items) {
      if (it.kind === 'raw') {
        if (buf.length) {
          chunks.push(noiDoan(buf));
          buf = [];
        }
        chunks.push(it.text);
      } else {
        buf.push(it);
      }
    }
    if (buf.length) chunks.push(noiDoan(buf));
    const nguyenVan = apDungThayBo(n.id, chunks.join('\n').trim());
    return {
      id: n.id,
      loai: 'CHU_GIAI',
      cha: n.cha,
      so: n.so,
      nguyenVan,
      lop: 'LUAT',
      nguon: { vanBan: VAN_BAN_NGUON, ban: BAN_NGUON, trang: n.trang },
      hieuLuc: { ...HIEU_LUC },
    };
  });
}

export function kiemTraOffline({ tepChuong = TEP_CHUONG, tepCau = TEP_CAU_CHUONG } = {}) {
  const loi = [];
  const dongChuong = fs.readFileSync(tepChuong, 'utf8').split('\n').filter(Boolean);
  const truoc = dongChuong.slice(0, SO_NUT_CHUONG_97_TRUOC);
  const sau = dongChuong.slice(SO_NUT_CHUONG_97_TRUOC);

  if (truoc.length !== SO_NUT_CHUONG_97_TRUOC) {
    loi.push(`Số dòng Ch.01–97 lệch: ${truoc.length} !== ${SO_NUT_CHUONG_97_TRUOC}`);
  }
  if (truoc.some((l) => JSON.parse(l).id?.startsWith('chuong:98'))) {
    loi.push('Phát hiện nút chuong:98 nằm lẫn trong 3.571 dòng đầu Ch.01–97');
  }
  if (sau.length !== SO_NUT_CHUONG_98) {
    loi.push(`Số dòng chuong:98* là ${sau.length}, kỳ vọng ${SO_NUT_CHUONG_98}`);
  }

  const nut98 = sau.map((l) => JSON.parse(l));
  const ids = new Set();
  for (const n of nut98) {
    if (!n.id?.startsWith('chuong:98')) loi.push(`Nút sai tiền tố: ${n.id}`);
    if (ids.has(n.id)) loi.push(`Trùng id: ${n.id}`);
    ids.add(n.id);
    if (n.id === 'chuong:98') {
      if (n.cha !== null || n.loai !== 'TEN' || n.so !== '98') {
        loi.push(`Nút gốc chuong:98 sai siêu dữ liệu: ${JSON.stringify(n)}`);
      }
    } else {
      if (!n.cha || !n.id.startsWith(`${n.cha}:`)) {
        loi.push(`Vi phạm quy tắc cha tiền tố: ${n.id} có cha=${n.cha}`);
      }
      if (!ids.has(n.cha)) loi.push(`Cha chưa xuất hiện trước con: ${n.id} -> ${n.cha}`);
      if (n.loai !== 'CHU_GIAI') loi.push(`Nút ${n.id} phải có loai=CHU_GIAI`);
    }
    if (n.lop !== 'LUAT') loi.push(`Nút ${n.id} phải có lop=LUAT`);
    if (n.nguon?.vanBan !== VAN_BAN_NGUON || n.nguon?.ban !== BAN_NGUON) {
      loi.push(`Nút ${n.id} sai nguồn: ${JSON.stringify(n.nguon)}`);
    }
    if (!Number.isInteger(n.nguon?.trang) || n.nguon.trang < 76 || n.nguon.trang > 95) {
      loi.push(`Nút ${n.id} sai số trang in (76..95): ${n.nguon?.trang}`);
    }
    if (n.hieuLuc?.tu !== '2023-07-15' || n.hieuLuc?.den !== null) {
      loi.push(`Nút ${n.id} sai hieuLuc: ${JSON.stringify(n.hieuLuc)}`);
    }
    if (RE_TRANG_CB.test(n.nguyenVan) || /Xem tiếp Công báo/.test(n.nguyenVan)) {
      loi.push(`Nút ${n.id} còn sót đầu/chân trang Công báo`);
    }
  }

  // Kiểm tra 3 phép thay tên Bộ theo Điều 2 NĐ 201/2026/NĐ-CP
  const theoId = new Map(nut98.map((n) => [n.id, n]));
  for (const idBtc of ['chuong:98:cg:2:2:b:1:1', 'chuong:98:cg:2:2:b:9:1']) {
    const v = theoId.get(idBtc)?.nguyenVan || '';
    if (!v.includes('Bộ Tài chính') || /Bộ Kế hoạch và Đầu tư/i.test(v)) {
      loi.push(`${idBtc} chưa cập nhật Bộ Kế hoạch và Đầu tư -> Bộ Tài chính`);
    }
  }
  const vB4 = theoId.get('chuong:98:cg:2:2:b:4')?.nguyenVan || '';
  if (!vB4.includes('Bộ Xây dựng') || /Bộ Giao thông vận tải/i.test(vB4)) {
    loi.push('chuong:98:cg:2:2:b:4 chưa cập nhật Bộ Giao thông vận tải -> Bộ Xây dựng');
  }
  const vB8 = theoId.get('chuong:98:cg:2:2:b:8')?.nguyenVan || '';
  if (!vB8.includes('Bộ Khoa học và Công nghệ') || /Bộ Thông tin và Truyền thông/i.test(vB8)) {
    loi.push('chuong:98:cg:2:2:b:8 chưa cập nhật Bộ Thông tin và Truyền thông -> Bộ Khoa học và Công nghệ');
  }

  const shaThuc = crypto.createHash('sha256').update(sau.join('\n')).digest('hex');
  if (SHA256_CHUONG_98 && shaThuc !== SHA256_CHUONG_98) {
    loi.push(`SHA-256 khối chuong:98* sai lệch: ${shaThuc} !== ${SHA256_CHUONG_98}`);
  }

  // Kiểm tra phủ kín câu trong data/luat-goc/cau/chuong.jsonl
  if (!fs.existsSync(tepCau)) {
    loi.push(`Thiếu tệp câu: ${tepCau}`);
  } else {
    const cauTheoNut = new Map();
    for (const l of fs.readFileSync(tepCau, 'utf8').split('\n').filter(Boolean)) {
      const c = JSON.parse(l);
      const pos = c.id.lastIndexOf('#');
      if (pos <= 0) continue;
      const nutId = c.id.slice(0, pos);
      if (!nutId.startsWith('chuong:98')) continue;
      if (!cauTheoNut.has(nutId)) cauTheoNut.set(nutId, []);
      cauTheoNut.get(nutId).push(c);
    }
    for (const n of nut98) {
      const ds = cauTheoNut.get(n.id);
      if (!ds || ds.length === 0) {
        loi.push(`Thiếu câu cho nút ${n.id}`);
        continue;
      }
      let p = 0;
      for (const c of ds) {
        if (c.tu !== p) loi.push(`Câu ${c.id} hở/chồng tại ${p} (tu=${c.tu})`);
        p = c.den;
      }
      if (p !== n.nguyenVan.length) loi.push(`Nút ${n.id} thiếu đuôi câu (${p} !== ${n.nguyenVan.length})`);
    }
  }

  return { ok: loi.length === 0, soNut98: nut98.length, sha256: shaThuc, loi };
}

function main() {
  const args = process.argv.slice(2);
  const argTxt = args.find((a) => a.startsWith('--txt='));
  const coGhi = args.includes('--ghi');

  if (argTxt) {
    const tepTxt = argTxt.slice('--txt='.length);
    const vanBan = fs.readFileSync(tepTxt, 'utf8');
    const nut98 = trichChuong98TuVanBan(vanBan);
    const dong98 = nut98.map((n) => JSON.stringify(n));
    const sha = crypto.createHash('sha256').update(dong98.join('\n')).digest('hex');
    console.log(`Trích từ ${tepTxt}: ${nut98.length} nút chuong:98*, sha256=${sha}`);
    if (coGhi) {
      const hienCo = fs.readFileSync(TEP_CHUONG, 'utf8').split('\n').filter(Boolean);
      const giu = hienCo.slice(0, SO_NUT_CHUONG_97_TRUOC);
      if (giu.length !== SO_NUT_CHUONG_97_TRUOC || giu.some((l) => JSON.parse(l).id?.startsWith('chuong:98'))) {
        console.error('FAIL: 3.571 dòng đầu của data/luat-goc/chuong.jsonl không hợp lệ');
        process.exit(1);
      }
      fs.writeFileSync(TEP_CHUONG, `${[...giu, ...dong98].join('\n')}\n`, 'utf8');
      console.log(`Đã ghi ${giu.length} + ${dong98.length} = ${giu.length + dong98.length} nút vào ${TEP_CHUONG}`);
    }
    return;
  }

  const kq = kiemTraOffline();
  if (kq.ok) {
    console.log(`PASS chuong-98: ${kq.soNut98} nút, sha256=${kq.sha256}`);
  } else {
    console.error(`FAIL chuong-98: ${kq.loi.length} lỗi`);
    for (const x of kq.loi.slice(0, 20)) console.error(`  ✗ ${x}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
