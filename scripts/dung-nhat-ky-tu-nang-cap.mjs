#!/usr/bin/env node
/**
 * scripts/dung-nhat-ky-tu-nang-cap.mjs — Quản lý phiếu tự nâng cấp tách rời & tự dựng bảng `docs/tu-nang-cap/nhat-ky.md` (#1922):
 *
 * Mục tiêu chống xung đột gộp nhánh (merge conflict):
 * - Mỗi phiếu lỗi lưu thành một tệp độc lập tại `docs/tu-nang-cap/phieu/<YYYY-MM-DD>-<thợ>-<tên-ngắn>.md`.
 * - Trong các PR công việc song song, thợ CHỈ thêm tệp phiếu mới vào `docs/tu-nang-cap/phieu/`, KHÔNG sửa tay
 *   hay tự ghi đè `docs/tu-nang-cap/nhat-ky.md` để hai nhánh A và B cùng mở luôn gộp với `0` xung đột.
 * - `docs/tu-nang-cap/nhat-ky.md` do kịch bản này dựng từ thư mục `phieu/` (`--ghi`) kèm dấu kiểm toàn vẹn `sha256`;
 *   bất kỳ thao tác sửa tay nào lên `nhat-ky.md` đều bị `--kiem` / `test-nhat-ky-tu-nang-cap.mjs` đánh đỏ ngay.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const THU_MUC_PHIEU_MAC_DINH = path.join(GOC, 'docs', 'tu-nang-cap', 'phieu');
export const TEP_NHAT_KY_MAC_DINH = path.join(GOC, 'docs', 'tu-nang-cap', 'nhat-ky.md');

export const RE_TEN_TEP_PHIEU = /^(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)-([a-z0-9][a-z0-9-]*)\.md$/;

export const GOC_QUY_TRINH_CHUAN = [
  '`skill thiếu`',
  '`skill mơ hồ`',
  '`có luật nhưng không chạy kiểm`',
  '`mô hình không đủ sức`',
  '`dữ liệu vào sai`',
];

const CAC_TRUONG_BAT_BUOC = [
  ['ngay', 'Ngày'],
  ['tho', 'Thợ'],
  ['thePr', 'Thẻ / PR'],
  ['moHinh', 'Mô hình đang chạy'],
  ['loi', 'Lỗi (1 câu)'],
  ['luatViPham', 'Luật vi phạm'],
  ['gocQuyTrinh', 'Gốc quy trình'],
  ['daNangCapGi', 'Đã nâng cấp gì'],
  ['lanThuMay', 'Lần thứ mấy'],
];

const RE_DAU_TU_SINH = /^<!-- DO-MAY-DUNG-TU-PHIEU: khong-sua-tay \| soPhieu=(\d+) \| vanTayBang=([0-9a-f]{64}) -->$/;

export function sha256Chuoi(s) {
  return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
}

/**
 * Tách một dòng bảng Markdown `| c1 | c2 | ... | c9 |` thành mảng 9 ô (giữ nguyên ký tự `\|` thoát nếu có).
 */
export function tachDongBangMarkdown(dong) {
  const s = String(dong || '').trim();
  if (!s.startsWith('|') || !s.endsWith('|')) return null;
  const ruot = s.slice(1, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < ruot.length; i += 1) {
    if (ruot[i] === '\\' && i + 1 < ruot.length && ruot[i + 1] === '|') {
      cur += '\\|';
      i += 1;
    } else if (ruot[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ruot[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function thoatO(val) {
  return String(val ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/(?<!\\)\|/g, '\\|')
    .trim();
}

export function dinhDangDongBangTuPhieu(p) {
  const o = [
    thoatO(p.ngay),
    thoatO(p.tho),
    thoatO(p.thePr),
    thoatO(p.moHinh),
    thoatO(p.loi),
    thoatO(p.luatViPham),
    thoatO(p.gocQuyTrinh),
    thoatO(p.daNangCapGi),
    thoatO(p.lanThuMay),
  ];
  return `| ${o.join(' | ')} |`;
}

export function dinhDangTepPhieu(p) {
  const dong = ['# Phiếu Tự Nâng Cấp', ''];
  if (p.thuTuLichSu !== undefined && p.thuTuLichSu !== null) {
    dong.push(`- **Thứ tự lịch sử:** ${p.thuTuLichSu}`);
  }
  for (const [khoa, nhan] of CAC_TRUONG_BAT_BUOC) {
    dong.push(`- **${nhan}:** ${String(p[khoa] ?? '').trim()}`);
  }
  return `${dong.join('\n')}\n`;
}

export function docMotTepPhieu(duongDanTep) {
  const tenTep = path.basename(duongDanTep);
  const loi = [];
  const mTen = tenTep.match(RE_TEN_TEP_PHIEU);
  if (!mTen) {
    loi.push(`${tenTep}: tên tệp sai mẫu <YYYY-MM-DD>-<thợ>-<tên-ngắn>.md`);
  }

  const noiDung = fs.readFileSync(duongDanTep, 'utf8');
  const mapNhanSangKhoa = new Map(CAC_TRUONG_BAT_BUOC.map(([k, nhan]) => [nhan, k]));
  mapNhanSangKhoa.set('Thứ tự lịch sử', 'thuTuLichSu');

  const ketQua = {
    tenTep,
    ngayIsoTuTen: mTen ? mTen[1] : '9999-99-99',
    thuTuLichSu: null,
  };

  for (const rawLine of noiDung.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^-\s+\*\*(.+?):\*\*\s*(.*)$/);
    if (!m) {
      loi.push(`${tenTep}: dòng không đúng khuôn "- **Trường:** giá trị": "${line.slice(0, 80)}"`);
      continue;
    }
    const [, nhan, giaTri] = m;
    const khoa = mapNhanSangKhoa.get(nhan.trim());
    if (!khoa) {
      loi.push(`${tenTep}: trường lạ "${nhan}"`);
      continue;
    }
    if (khoa === 'thuTuLichSu') {
      const n = Number(giaTri.trim());
      if (!Number.isInteger(n) || n < 1) {
        loi.push(`${tenTep}: Thứ tự lịch sử phải là số nguyên dương (nhận "${giaTri}")`);
      } else {
        ketQua.thuTuLichSu = n;
      }
    } else {
      ketQua[khoa] = giaTri.trim();
    }
  }

  for (const [khoa, nhan] of CAC_TRUONG_BAT_BUOC) {
    if (!ketQua[khoa] || !String(ketQua[khoa]).trim()) {
      loi.push(`${tenTep}: thiếu hoặc rỗng trường "${nhan}"`);
    }
  }

  if (ketQua.lanThuMay && !/^\d+$/.test(String(ketQua.lanThuMay).trim())) {
    loi.push(`${tenTep}: "Lần thứ mấy" phải là số nguyên dương (nhận "${ketQua.lanThuMay}")`);
  }

  // Các phiếu mới (không mang Thứ tự lịch sử) bắt buộc dùng đúng 1 trong 5 gốc quy trình chuẩn
  if (ketQua.thuTuLichSu === null && ketQua.gocQuyTrinh) {
    const goc = ketQua.gocQuyTrinh.trim();
    const gocBinhThuong = goc.startsWith('`') && goc.endsWith('`') ? goc : `\`${goc}\``;
    if (!GOC_QUY_TRINH_CHUAN.includes(gocBinhThuong)) {
      loi.push(`${tenTep}: "Gốc quy trình" mới phải thuộc ${GOC_QUY_TRINH_CHUAN.join(' | ')} (nhận "${goc}")`);
    }
  }

  return { phieu: ketQua, loi };
}

export function sapXepDanhSachPhieu(dsPhieu) {
  return [...dsPhieu].sort((a, b) => {
    const aLs = a.thuTuLichSu !== null;
    const bLs = b.thuTuLichSu !== null;
    if (aLs && bLs) return a.thuTuLichSu - b.thuTuLichSu;
    if (aLs !== bLs) return aLs ? -1 : 1;
    if (a.ngayIsoTuTen !== b.ngayIsoTuTen) return a.ngayIsoTuTen.localeCompare(b.ngayIsoTuTen);
    return a.tenTep.localeCompare(b.tenTep);
  });
}

export function docTatCaPhieu(thuMucPhieu = THU_MUC_PHIEU_MAC_DINH) {
  if (!fs.existsSync(thuMucPhieu)) {
    return { dsPhieu: [], loi: [`Không tìm thấy thư mục phiếu: ${thuMucPhieu}`] };
  }
  const tenTeps = fs
    .readdirSync(thuMucPhieu)
    .filter((f) => !f.startsWith('.') && f !== 'README.md')
    .sort();

  const ds = [];
  const loi = [];
  const seenThuTu = new Set();

  for (const f of tenTeps) {
    const full = path.join(thuMucPhieu, f);
    if (!fs.statSync(full).isFile()) continue;
    const { phieu, loi: loiTep } = docMotTepPhieu(full);
    loi.push(...loiTep);
    if (phieu.thuTuLichSu !== null) {
      if (seenThuTu.has(phieu.thuTuLichSu)) {
        loi.push(`${f}: trùng Thứ tự lịch sử ${phieu.thuTuLichSu}`);
      }
      seenThuTu.add(phieu.thuTuLichSu);
    }
    ds.push(phieu);
  }

  return { dsPhieu: sapXepDanhSachPhieu(ds), loi };
}

export function dungThanNhatKy(dsPhieuDaSapXep) {
  const phanDau = [
    '# Nhật Ký Tự Nâng Cấp Đội `agy` (`agy` · `gpu-agy` · `5060-agy`)',
    '',
    '> **TỆP DO KỊCH BẢN TỰ DỰNG — TUYỆT ĐỐI KHÔNG SỬA TAY.**',
    '> Mọi phiếu lỗi mới ghi thành tệp riêng tại `docs/tu-nang-cap/phieu/<YYYY-MM-DD>-<thợ>-<tên-ngắn>.md` (không sửa `nhat-ky.md` trên nhánh PR công việc để chống xung đột khi nhiều PR cùng mở). Bảng dưới đây được dựng tự động bằng `node scripts/dung-nhat-ky-tu-nang-cap.mjs --ghi`.',
    '> **Căn cứ:** Chỉ thị CEO ngày 29/11/2026 tại [`#1922 (comment)`](https://github.com/ozvietnam/hs-code-api/issues/1922#issuecomment-7244006266) & quy định tách phiếu chống xung đột [`#1922 (comment)`](https://github.com/ozvietnam/hs-code-api/issues/1922#issuecomment-7251629868).',
    '> Đội `agy` (`agy`, `gpu-agy`, `5060-agy`) là đội kỹ thuật duy nhất phụ trách kho `ozvietnam/hs-code-api`. Mục tiêu bắt buộc: **không lặp lại bất kỳ lỗi nào đã bị bắt (số lỗi lặp lại cùng loại = 0)**.',
    '',
    '---',
    '',
    '## 1. Quy trình 4 bước bắt buộc mỗi lần bị bắt lỗi',
    '',
    'Mọi trường hợp bị bắt lỗi — gồm: (a) PR bị gắn nhãn `tra-tho`, (b) CI đỏ, (c) `soat-khac` CHẶN, (d) QT chỉ ra chỗ sai (kể cả ghi chú không chặn), hoặc (e) thợ tự phát hiện sai sau khi đã nộp — đều phải đi đủ **4 bước theo đúng thứ tự**:',
    '',
    '1. **Bước 1 — Tạo tệp phiếu lỗi riêng trong `docs/tu-nang-cap/phieu/<YYYY-MM-DD>-<thợ>-<tên-ngắn>.md`** trước khi sửa dữ liệu/mã (tuyệt đối **không sửa tay `docs/tu-nang-cap/nhat-ky.md`** và không chạm `nhat-ky.md` trên nhánh PR song song), ghi đủ 9 trường bắt buộc, trong đó trường **Gốc quy trình** chỉ chọn đúng gốc thật:',
    '   - `skill thiếu`',
    '   - `skill mơ hồ`',
    '   - `có luật nhưng không chạy kiểm`',
    '   - `mô hình không đủ sức`',
    '   - `dữ liệu vào sai`',
    '2. **Bước 2 — Nâng cấp trước, sửa sau:**',
    '   - Sửa `.agents/skills/<skill>/SKILL.md` (và đồng bộ plugin `oz-orchestrator` qua `node scripts/quan-ly-skill.mjs --dong-bo`) hoặc thêm bước kiểm máy (`--kiem`, `scripts/test-*.mjs`) để chặn lỗi đó **trước khi nộp**.',
    '   - **Luật thép lần 2:** Lỗi lặp lại **lần thứ hai** cùng loại thì **bắt buộc thành kiểm máy** (chỉ thêm chữ vào `SKILL.md` là không đủ).',
    '3. **Bước 3 — PR sửa bắt buộc mang theo phần nâng cấp:**',
    '   - Mọi PR sửa lỗi phải chứa đồng thời: (a) diff `SKILL.md` hoặc diff kiểm máy, và (b) tệp phiếu lỗi mới `docs/tu-nang-cap/phieu/<YYYY-MM-DD>-<thợ>-<tên-ngắn>.md` (trong `docs/mong/phan-cong.json`, mục `chung` chỉ mở `docs/tu-nang-cap/phieu/**` và `docs/tu-nang-cap/nang-luc-doi.md`; còn `docs/tu-nang-cap/nhat-ky.md` thuộc thẻ `M-01`, mọi PR thẻ `[M-xx]` đụng `nhat-ky.md` đều bị cổng `pham-vi` chặn đỏ). PR sửa thiếu phần nâng cấp sẽ bị trả lại.',
    '4. **Bước 4 — Tư lệnh phát nâng cấp cho toàn đội & Tổng kết Chủ nhật:**',
    '   - Thợ bắt buộc đọc lại `SKILL.md` liên quan trên `origin/main` trước khi nhận mỗi thẻ mới.',
    '   - Nâng cấp áp dụng chung cho mọi thẻ: Tư lệnh đăng thông báo **1 dòng** trên `#1922`.',
    '   - Bảng `docs/tu-nang-cap/nhat-ky.md` chỉ dựng lại bằng `node scripts/dung-nhat-ky-tu-nang-cap.mjs --ghi` trong dịp tổng kết Chủ nhật (không chạy `--ghi` trên các PR công việc thường ngày).',
    '   - **Tổng kết mỗi Chủ nhật trên `#1922`** theo từng thợ (`agy`, `gpu-agy`, `5060-agy`):',
    '     - Số PR đã nộp;',
    '     - Số lần bị trả;',
    '     - **Số lỗi lặp lại cùng loại (đích: 0)**;',
    '     - Các nâng cấp đã làm.',
    '     - *(Tuyệt đối không dùng số đo dạng tỉ lệ trên một trăm trong báo cáo).*',
    '',
    '---',
    '',
    '## 2. Bảng Phiếu Lỗi & Nâng Cấp Đã Thực Hiện',
    '',
    '| Ngày | Thợ | Thẻ / PR | Mô hình đang chạy | Lỗi (1 câu) | Luật vi phạm | Gốc quy trình | Đã nâng cấp gì | Lần thứ mấy |',
    '|---|---|---|---|---|---|---|---|---|',
    ...dsPhieuDaSapXep.map(dinhDangDongBangTuPhieu),
    '',
  ];
  return phanDau.join('\n');
}

export function dungNoiDungNhatKyDayDu(dsPhieuDaSapXep) {
  const than = dungThanNhatKy(dsPhieuDaSapXep);
  const vt = sha256Chuoi(than);
  const dau = `<!-- DO-MAY-DUNG-TU-PHIEU: khong-sua-tay | soPhieu=${dsPhieuDaSapXep.length} | vanTayBang=${vt} -->`;
  return `${dau}\n${than}`;
}

export function ghiNhatKyTuPhieu({
  thuMucPhieu = THU_MUC_PHIEU_MAC_DINH,
  tepNhatKy = TEP_NHAT_KY_MAC_DINH,
} = {}) {
  const { dsPhieu, loi } = docTatCaPhieu(thuMucPhieu);
  if (loi.length > 0) {
    throw new Error(`Không thể dựng nhat-ky.md do phiếu lỗi sai khuôn:\n- ${loi.join('\n- ')}`);
  }
  const noiDung = dungNoiDungNhatKyDayDu(dsPhieu);
  fs.mkdirSync(path.dirname(tepNhatKy), { recursive: true });
  fs.writeFileSync(tepNhatKy, noiDung, 'utf8');
  return { soPhieu: dsPhieu.length, tepNhatKy };
}

export function trichDongDuLieuBangTuNhatKy(noiDungNhatKy) {
  const dong = String(noiDungNhatKy || '').split(/\r?\n/);
  const kq = [];
  let trongBang = false;
  for (const raw of dong) {
    const s = raw.trim();
    if (s.startsWith('| Ngày | Thợ |')) {
      trongBang = true;
      continue;
    }
    if (trongBang) {
      if (s.startsWith('|---|')) continue;
      if (s.startsWith('|')) kq.push(s);
      else if (s.length > 0) break;
    }
  }
  return kq;
}

/**
 * Kiểm toàn vẹn thư mục `phieu/` và tệp `nhat-ky.md`:
 * - Mọi tệp trong `phieu/` đúng tên, đủ 9 trường hợp lệ;
 * - Tệp `nhat-ky.md` có dấu máy sinh hợp lệ, khớp `vanTayBang` (chặn mọi sửa tay dù chỉ 1 ký tự),
 *   và mọi dòng đang có trong `nhat-ky.md` đều xuất phát nguyên vẹn từ các tệp thật trong `phieu/`
 *   (cho phép nhánh PR thêm tệp mới vào `phieu/` mà chưa chạy `--ghi` để hai nhánh song song A & B gộp `0` xung đột).
 * - Nếu truyền `batBuocKhopHetPhieu = true`, yêu cầu `soPhieu` trong `nhat-ky.md` bằng đúng tổng số tệp trong `phieu/`.
 */
export function kiemNhatKyTuNangCap({
  thuMucPhieu = THU_MUC_PHIEU_MAC_DINH,
  tepNhatKy = TEP_NHAT_KY_MAC_DINH,
  batBuocKhopHetPhieu = false,
} = {}) {
  const loi = [];
  const { dsPhieu, loi: loiPhieu } = docTatCaPhieu(thuMucPhieu);
  loi.push(...loiPhieu);

  if (dsPhieu.length === 0) {
    loi.push('Thư mục docs/tu-nang-cap/phieu/ không có phiếu nào');
  }

  if (!fs.existsSync(tepNhatKy)) {
    loi.push(`Thiếu tệp ${tepNhatKy}`);
    return { ok: false, soPhieuThuMuc: dsPhieu.length, soDongBang: 0, loi };
  }

  const rawNhatKy = fs.readFileSync(tepNhatKy, 'utf8');
  const nlIdx = rawNhatKy.indexOf('\n');
  const dongDau = nlIdx >= 0 ? rawNhatKy.slice(0, nlIdx).replace(/\r$/, '') : rawNhatKy;
  const phanThan = nlIdx >= 0 ? rawNhatKy.slice(nlIdx + 1) : '';

  const mDau = dongDau.match(RE_DAU_TU_SINH);
  if (!mDau) {
    loi.push('nhat-ky.md thiếu hoặc bị sửa mất dòng dấu máy sinh <!-- DO-MAY-DUNG-TU-PHIEU: ... --> ở đầu tệp');
    return { ok: false, soPhieuThuMuc: dsPhieu.length, soDongBang: 0, loi };
  }

  const soPhieuGhiDau = Number(mDau[1]);
  const vanTayGhiDau = mDau[2];
  const vanTayThucTe = sha256Chuoi(phanThan);
  if (vanTayThucTe !== vanTayGhiDau) {
    loi.push('nhat-ky.md đã bị sửa tay (vanTayBang không khớp nội dung tệp); chỉ được dựng bằng node scripts/dung-nhat-ky-tu-nang-cap.mjs --ghi');
  }

  const dongBangTrenDia = trichDongDuLieuBangTuNhatKy(phanThan);
  if (dongBangTrenDia.length !== soPhieuGhiDau) {
    loi.push(`nhat-ky.md ghi soPhieu=${soPhieuGhiDau} nhưng bảng có ${dongBangTrenDia.length} dòng`);
  }

  // Đối chiếu từng dòng trong nhat-ky.md phải khớp nguyên vẹn một phiếu thật trong thư mục phieu/ (chống giả mạo cả vanTayBang)
  const phieuTheoDong = new Map();
  for (const p of dsPhieu) {
    const d = dinhDangDongBangTuPhieu(p);
    if (!phieuTheoDong.has(d)) phieuTheoDong.set(d, []);
    phieuTheoDong.get(d).push(p);
  }

  const phieuDaDung = [];
  const usedNames = new Set();
  for (let i = 0; i < dongBangTrenDia.length; i += 1) {
    const d = dongBangTrenDia[i];
    const cands = (phieuTheoDong.get(d) || []).filter((p) => !usedNames.has(p.tenTep));
    if (cands.length === 0) {
      loi.push(`nhat-ky.md dòng bảng thứ ${i + 1} không khớp bất kỳ tệp phiếu nào trong docs/tu-nang-cap/phieu/ (dấu hiệu sửa tay nhat-ky.md hoặc sửa phiếu cũ chưa dựng lại)`);
    } else {
      usedNames.add(cands[0].tenTep);
      phieuDaDung.push(cands[0]);
    }
  }

  if (phieuDaDung.length === dongBangTrenDia.length && loi.length === 0) {
    const dungLaiChuan = dungNoiDungNhatKyDayDu(sapXepDanhSachPhieu(phieuDaDung));
    if (dungLaiChuan !== rawNhatKy) {
      loi.push('nhat-ky.md lệch khuôn hoặc thứ tự chuẩn của kịch bản dựng');
    }
  }

  if (batBuocKhopHetPhieu && dongBangTrenDia.length !== dsPhieu.length) {
    loi.push(`nhat-ky.md mới có ${dongBangTrenDia.length}/${dsPhieu.length} phiếu — hãy chạy node scripts/dung-nhat-ky-tu-nang-cap.mjs --ghi`);
  }

  // Kiểm thử dựng giả lập toàn bộ dsPhieu trong bộ nhớ để chắc chắn mọi phiếu mới thêm đều lên bảng sạch
  const bangToanBo = trichDongDuLieuBangTuNhatKy(dungThanNhatKy(dsPhieu));
  if (bangToanBo.length !== dsPhieu.length) {
    loi.push('Lỗi dựng thử bảng toàn bộ phiếu trong bộ nhớ');
  }

  return {
    ok: loi.length === 0,
    soPhieuThuMuc: dsPhieu.length,
    soDongBang: dongBangTrenDia.length,
    loi,
  };
}

const SLUG_LICH_SU_THEO_MAU = [
  { match: 'gpt-oss:120b', file: '2026-11-28-gpu-agy-chan-gpt-oss-phan-bien.md' },
  { match: 'scratch/', file: '2026-11-28-agy-day-nhanh-nhap-dinh-ky.md' },
  { match: 'Claude Code', file: '2026-11-28-gpu-agy-chi-dung-opus-google-ultra.md' },
  { match: '39.26', file: '2026-11-28-agy-gpu-agy-luat-3-v2-va-luat-4.md' },
  { match: 'đã sửa', file: '2026-11-28-agy-gpu-agy-kiem-head-sha-truoc-bao-sua.md' },
  { match: '#2519', file: '2026-11-29-agy-them-truong-ly-do-chuong-83.md' },
  { match: '#2521', file: '2026-11-29-agy-kiem-mo-hinh-doc-mot-lan-2521.md' },
  { match: '#2512', file: '2026-11-29-agy-kiem-van-tay-goi-toan-kho.md' },
  { match: '#2520', file: '2026-11-29-gpu-agy-lam-sach-cau-khach-m84.md' },
  { match: 'antigravity-ong-1-m82', file: '2026-11-29-gpu-agy-chuan-nguoi-doc-8708.md' },
  { match: 'Chương 48, kiểm nội bộ', file: '2026-11-29-agy-boc-json-va-ly-do-chuong-48.md' },
  { match: '7236731239', file: '2026-11-29-agy-cong-kiem-van-ban-bao-cao.md' },
  { match: '#2525', file: '2026-11-29-5060-agy-cong-bang-chung-di-bang-v1-1.md' },
  { match: '#2529', file: '2026-11-29-qt-luat-bang-chung-cau-nhanh-v1-2.md' },
  { match: 'V1.3', file: '2026-11-29-5060-agy-sua-phan-tu-m84b-di-bang-v1-3.md' },
  { match: '#2532', file: '2026-11-29-qt-dinh-nghia-ket-qua-va-ly-do-chua-chot.md' },
  { match: '#2541', file: '2026-11-29-5060-agy-loc-tac-gia-canh-viec-2541.md' },
  { match: '#2535', file: '2026-11-29-gpu-agy-chieu-phan-tu-va-cat-nhan-m84b.md' },
  { match: 'mh:4016:07', file: '2026-11-29-agy-dong-bo-diem-mo-ho-chuong-40.md' },
  { match: 'V1.3 → V1.4', file: '2026-11-29-qt-luat-bang-chung-cua-4so-v1-4.md' },
  { match: 'V1.4 → V1.5', file: '2026-11-29-qt-nhan-dien-duong-bang-anh-em-v1-5.md' },
];

function chuanSlug(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function chuyenBangCuSangThuMucPhieu({
  tepNhatKy = TEP_NHAT_KY_MAC_DINH,
  thuMucPhieu = THU_MUC_PHIEU_MAC_DINH,
} = {}) {
  const raw = fs.readFileSync(tepNhatKy, 'utf8');
  const dongBang = trichDongDuLieuBangTuNhatKy(raw);
  fs.mkdirSync(thuMucPhieu, { recursive: true });

  const daTao = [];
  const usedFiles = new Set();
  for (let i = 0; i < dongBang.length; i += 1) {
    const cells = tachDongBangMarkdown(dongBang[i]);
    if (!cells || cells.length !== 9) {
      throw new Error(`Dòng bảng thứ ${i + 1} không đúng 9 cột: ${dongBang[i]}`);
    }
    const [ngay, tho, thePr, moHinh, loi, luatViPham, gocQuyTrinh, daNangCapGi, lanThuMay] = cells;
    let ngayIso = '2026-11-29';
    const mNgay = ngay.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mNgay) {
      ngayIso = `${mNgay[3]}-${mNgay[2].padStart(2, '0')}-${mNgay[1].padStart(2, '0')}`;
    }
    const mau = SLUG_LICH_SU_THEO_MAU.find(
      (m) => dongBang[i].includes(m.match) && !usedFiles.has(m.file),
    );
    let tenTep = mau
      ? mau.file
      : `${ngayIso}-${chuanSlug(tho) || 'tho'}-${chuanSlug(thePr).slice(0, 28) || `phieu-${i + 1}`}.md`;
    if (usedFiles.has(tenTep)) {
      tenTep = tenTep.replace(/\.md$/, `-${i + 1}.md`);
    }
    usedFiles.add(tenTep);

    const noiDungPhieu = dinhDangTepPhieu({
      thuTuLichSu: i + 1,
      ngay,
      tho,
      thePr,
      moHinh,
      loi,
      luatViPham,
      gocQuyTrinh,
      daNangCapGi,
      lanThuMay,
    });
    fs.writeFileSync(path.join(thuMucPhieu, tenTep), noiDungPhieu, 'utf8');
    daTao.push(tenTep);
  }
  return { soPhieuDaTach: daTao.length, tepDaTao: daTao };
}

function main() {
  const args = process.argv.slice(2);
  let cheDo = 'kiem';
  let batBuocKhopHetPhieu = false;
  let thuMucPhieu = THU_MUC_PHIEU_MAC_DINH;
  let tepNhatKy = TEP_NHAT_KY_MAC_DINH;

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--ghi') cheDo = 'ghi';
    else if (args[i] === '--kiem') cheDo = 'kiem';
    else if (args[i] === '--chuyen-tu-bang-cu') cheDo = 'chuyen';
    else if (args[i] === '--khop-het-phieu') batBuocKhopHetPhieu = true;
    else if (args[i] === '--thu-muc-phieu' && args[i + 1]) thuMucPhieu = path.resolve(args[++i]);
    else if (args[i] === '--tep-nhat-ky' && args[i + 1]) tepNhatKy = path.resolve(args[++i]);
  }

  if (cheDo === 'chuyen') {
    const r = chuyenBangCuSangThuMucPhieu({ tepNhatKy, thuMucPhieu });
    console.log(`OK chuyen-tu-bang-cu: đã tách ${r.soPhieuDaTach} phiếu vào ${thuMucPhieu}`);
    return;
  }

  if (cheDo === 'ghi') {
    const r = ghiNhatKyTuPhieu({ thuMucPhieu, tepNhatKy });
    console.log(`OK dung-nhat-ky: đã dựng ${r.tepNhatKy} từ ${r.soPhieu} phiếu.`);
    return;
  }

  const kq = kiemNhatKyTuNangCap({ thuMucPhieu, tepNhatKy, batBuocKhopHetPhieu });
  if (!kq.ok) {
    console.error(`FAIL kiem-nhat-ky-tu-nang-cap:\n- ${kq.loi.join('\n- ')}`);
    process.exit(1);
  }
  console.log(
    `PASS kiem-nhat-ky-tu-nang-cap: phieu=${kq.soPhieuThuMuc}, dongBang=${kq.soDongBang}, 0 sửa tay.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
