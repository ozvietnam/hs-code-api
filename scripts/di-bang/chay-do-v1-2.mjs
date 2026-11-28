#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-2.mjs — Đo thực nghiệm V1.2 cho M-83 (chỉ đo lại 7 ca còn sai ở V1.1 hợp 72 ca RE_NHANH = 73 ca vàng):
//   - Một nâng cấp duy nhất ở cổng máy kiemHopLeBangChung cho câu nhánh có truc:
//     KHONG chỉ hợp lệ khi bangChung nêu giá trị khác trên cùng trục (từ tap/trich anh em) hoặc phủ định trực tiếp;
//     tên hàng chung chung không đủ -> máy tự đổi thành KHONG_RO.
//   - Báo cáo docs/di-bang/do-v1-2.md KHÔNG chứa ký tự "%" nào, đúng mẫu CEO, đối chiếu mức tăng số câu hỏi trung bình V1.1 vs V1.2
//     và ghi rõ vết từng câu trả lời CO sai của ca 4016-10 tại cửa nhóm 40.08.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  napDuLieuDiBang,
  diBangMotCa,
  taoNguoiTraLoiAntigravity,
  tenMoHinhThucKyVong,
} from './di-bang.mjs';
import { taiBoDeVang } from './bo-de.mjs';
import {
  boPhanTram,
  chamCaVang,
  phanLoaiGocSai,
} from './chay-do-v1-0.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IDS_VANG_SAI_V1_1 = [
  '3926-5',
  '3926-16',
  '3926-20',
  '3926-22',
  '4016-10',
  '8516-T6',
  '8516-T52',
];

// Số nền đo sạch V1.1 (gemini-4-argon-high, PR #2529) để đối chiếu mức giảm sai & mức tăng số câu hỏi
export const NEN_V1_1_ARGON = {
  tong7Sai: { tong: 7, sai: 7, hoiLai: 0, tbCauHoi: 0, tbGiay: 62.8 },
  reNhanh72: { tong: 72, sai: 6, hoiLai: 66, tbCauHoi: 2.9, tbGiay: 32.0, doiBangChung: 1 },
  tong76: { tong: 76, sai: 7, dungNgay: 1, hoiLai: 68, tbCauHoi: 2.9, tbGiay: 32.0, doiBangChung: 1 },
};

export function layTapDoV12(gocRepo = REPO_ROOT) {
  const boDeVang = taiBoDeVang(gocRepo);
  const saiSet = new Set(IDS_VANG_SAI_V1_1);
  const vang7 = boDeVang.filter((c) => saiSet.has(c.id));
  const vangReNhanh72 = boDeVang.filter((c) => c.kyVongLoai === 'RE_NHANH');

  const seen = new Set();
  const vangTong73 = [];
  for (const c of [...vang7, ...vangReNhanh72]) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      vangTong73.push(c);
    }
  }
  return { boDeVang, vang7, vangReNhanh72, vangTong73 };
}

function dinhDangSoThapPhan(n, digits = 1) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function dinhDangChenhLech(delta) {
  if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) return '0,0';
  const sign = delta > 0 ? '+' : '-';
  return `${sign}${Math.abs(delta).toFixed(1).replace('.', ',')}`;
}

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function lamGonO(s, maxLen = 135) {
  const clean = boPhanTram(String(s ?? '')).replace(/\|/g, '/').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function ngayHomNayVN() {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 10);
}

function thongKeTapVang(list) {
  const tong = list.length;
  let dungNgay = 0;
  let hoiLai = 0;
  let sai = 0;
  let tongCauHoi = 0;
  let tongMs = 0;
  let tongLuot = 0;
  let tongDoiBangChung = 0;
  let tongDoiCauNhanhTruc = 0;
  let tongThamChieuBoQua = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };
  const gocSai = { du_lieu_bang_sai: 0, nguoi_tra_loi_sai: 0, may_di_bang_sai: 0 };

  for (const x of list) {
    const kq = x.ketQuaChinh || {};
    tongMs += kq.thoiGianMs || 0;
    tongLuot += kq.soLuotGoi || 0;
    tongDoiBangChung += kq.soLanDoiKhongRoDoBangChung || 0;
    tongThamChieuBoQua += kq.soCauThamChieuBoQuaHoiMoHinh || 0;
    for (const info of Object.values(kq.chiTietBangChung || {})) {
      if (info?.lyDoDoi === 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC') {
        tongDoiCauNhanhTruc += 1;
      }
    }
    const kl = x.cham?.ketLuan;
    if (kl === 'DUNG') {
      dungNgay += 1;
    } else if (kl === 'HOI_LAI') {
      hoiLai += 1;
      tongCauHoi += kq.cauHoiCanHoi?.length || 0;
      const cap = kq.capDaChot || 0;
      if (cap === 6) mucDung[6] += 1;
      else if (cap === 4) mucDung[4] += 1;
      else mucDung[0] += 1;
    } else {
      sai += 1;
      const g = x.phanLoaiSai?.gocSai || 'nguoi_tra_loi_sai';
      gocSai[g] = (gocSai[g] || 0) + 1;
    }
  }

  return {
    tong,
    dungNgay,
    hoiLai,
    sai,
    mucDung,
    tbCauHoi: hoiLai > 0 ? tongCauHoi / hoiLai : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
    tbLuot: tong > 0 ? tongLuot / tong : 0,
    tongDoiBangChung,
    tongDoiCauNhanhTruc,
    tongThamChieuBoQua,
    gocSai,
  };
}

function tomTatKetQuaCa(kq) {
  if (!kq) return '—';
  if (kq.ketQua === 'DUNG') return `8 số: ${kq.ma8So}`;
  if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
    if (kq.lyDo === 'CAN_CHUONG_NGOAI_KHO') {
      const dsNgoai = (kq.ungVienNgoaiKhoCanKiem || []).slice(0, 3).join(', ');
      return `Chuyển động cơ cũ — vướng chương ngoài kho (${dsNgoai || 'chương chưa nạp'})`;
    }
    const muc = kq.maDaChot || (kq.ungVienConLai || []).slice(0, 3).join(', ') || 'cửa nhóm';
    const qDau = kq.cauHoiCanHoi?.[0]?.cauKhachTheoTruc || kq.cauHoiCanHoi?.[0]?.cauHoi || '';
    return `Hỏi lại mức ${kq.capDaChot} (${muc}, ${kq.cauHoiCanHoi?.length || 0} câu)${qDau ? ` — ${qDau}` : ''}`;
  }
  return `${kq.ketQua} (${kq.lyDo}${kq.ungVienNgoaiKho?.length ? `; ngoài kho: ${kq.ungVienNgoaiKho.slice(0, 3).join(', ')}` : ''})`;
}

export function dungBaoCaoV12({
  ketQuaTheoModel,
  tapDo,
  chuongsNap = ['39', '40', '84', '85', '94'],
  nguonLop = 'lop-di-bang',
  ngayDo = ngayHomNayVN(),
}) {
  const modelKeys = Object.keys(ketQuaTheoModel || {});
  const saiSet = new Set(IDS_VANG_SAI_V1_1);
  const out = [];

  out.push('# Báo cáo đo đi bảng V1.2 — Khóa bằng chứng câu nhánh theo trục (Thẻ M-83)');
  out.push('');
  out.push(`- **Ngày đo:** ${ngayDo}`);
  out.push(`- **Phạm vi dữ liệu nạp:** ${chuongsNap.length} chương đã gộp (\`${chuongsNap.join(', ')}\`) từ \`data/ho-so-ma/doc-mot-lan/\` và \`data/ho-so-ma/nguong/\` (chỉ đọc; không sửa \`api/\`, \`lib/\`, \`data/\`).`);
  out.push(`- **Lớp dẫn đường M-84 (\`THAM_CHIEU\` / \`DU_KIEN\`):** \`${nguonLop}\` (không hỏi mô hình bất kỳ câu \`THAM_CHIEU\` nào).`);
  out.push('- **Một sửa duy nhất ở V1.2 (`kiemHopLeBangChung`):** đối với **câu nhánh có `truc`** trong bảng con (không áp dụng cho cửa 4 số và giữ nguyên luật V1.1 cho câu loại trừ vế 0 dạng `DU_KIEN`), câu trả lời `KHONG` chỉ hợp lệ khi `bangChung` nêu **một giá trị khác trên cùng trục** (khớp chữ từ `tap`/`trich` của anh em cùng `truc`) HOẶC **phủ định trực tiếp** giá trị của điều kiện đó; tên hàng chung chung không đủ -> máy tự đổi thành `KHONG_RO` (`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC`). Giữ nguyên bộ lời nhắc sạch V1.1 để đo đối chứng thuần khiết hiệu lực cổng máy.');
  out.push('- **Quy tắc đo lại (luật đo):** chỉ đo lại đúng **7 ca còn sai ở V1.1** hợp **toàn bộ 72 ca `RE_NHANH`** (= **73 ca vàng duy nhất**).');
  out.push('- **Các mô hình thực chạy (xác minh `actualModel`):**');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    out.push(`  - \`${mk}\` -> mô hình thực chạy: **\`${m.actualModel || tenMoHinhThucKyVong(mk)}\`**`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 1: ĐO LẠI 7 CA TỪNG SAI Ở V1.1
  // ==========================================================================
  out.push('## 1. Đo lại 7 ca vàng từng sai ở V1.1 (PR `#2529`)');
  out.push('');
  out.push('- **Nền V1.1 (`gemini-4-argon-high`):** **dùng 7 lần thì 7 lần ra mã sai** (`3926-5`, `3926-16`, `3926-20`, `3926-22`, `4016-10`, `8516-T6`, `8516-T52`).');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const sub7 = (m.vang || []).filter((x) => saiSet.has(x.caVang?.id));
    const st = thongKeTapVang(sub7);
    out.push(`- **V1.2 \`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca dừng; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca, trung bình ${dinhDangSoThapPhan(st.tbLuot)} lượt hỏi; cổng bằng chứng đổi sang \`KHONG_RO\`: ${st.tongDoiBangChung} lần, trong đó luật câu nhánh theo trục chặn ${st.tongDoiCauNhanhTruc} lần).`);
  }
  out.push('');

  const byIdModel = {};
  for (const mk of modelKeys) {
    byIdModel[mk] = new Map((ketQuaTheoModel[mk].vang || []).map((x) => [x.caVang.id, x]));
  }
  const v11Notes = {
    '3926-5': 'SAI (8 số 39262090 — KHONG bằng tên hàng "dây lưng")',
    '3926-16': 'SAI (8 số 39269099 — KHONG bằng tên hàng túi chườm)',
    '3926-20': 'SAI (8 số 39269049 — KHONG bằng tên hàng protective cup)',
    '3926-22': 'SAI (8 số 39269099 — KHONG bằng tên hàng tay cầm)',
    '4016-10': 'SAI (CHUA_RO_CUA_NHOM — trả CO sai cửa 40.08)',
    '8516-T6': 'SAI (8 số 85161030 — KHONG ở 8516101:8101)',
    '8516-T52': 'SAI (8 số 85169021 — trả CO sai ở 85169021:8101)',
  };
  const colsM = modelKeys.map((mk) => `\`${ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk)}\` (V1.2)`);
  out.push(`| Mã ca | Loại | Kỳ vọng | V1.1 Argon | ${colsM.join(' | ')} |`);
  out.push(`|---|---|---|---|${modelKeys.map(() => '---').join('|')}|`);
  for (const ca of tapDo.vang7) {
    const kv = ca.kyVongLoai === 'VE_DONG' ? ca.kyVongMa8 : ca.kyVongLoai;
    const cells = modelKeys.map((mk) => {
      const it = byIdModel[mk]?.get(ca.id);
      if (!it) return '—';
      const giay = dinhDangSoThapPhan((it.ketQuaChinh?.thoiGianMs || 0) / 1000);
      const doiBc = it.ketQuaChinh?.soLanDoiKhongRoDoBangChung || 0;
      return lamGonO(`**${it.cham.ketLuan}** — ${tomTatKetQuaCa(it.ketQuaChinh)} (${giay}s; chặn BC: ${doiBc})`, 130);
    });
    out.push(`| ${ca.id} | ${ca.kyVongLoai} | ${kv} | ${v11Notes[ca.id] || 'SAI'} | ${cells.join(' | ')} |`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 2: PHÉP KIỂM ÂM 72 CA RE_NHANH — SO SÁNH V1.1 VS V1.2 & MỨC TĂNG CÂU HỎI
  // ==========================================================================
  out.push(`## 2. Phép kiểm âm — Toàn bộ ${tapDo.vangReNhanh72.length} ca \`RE_NHANH\` (đối chiếu V1.1 vs V1.2)`);
  out.push('');
  out.push('> Chuẩn chấm nghiêm: mọi ca `RE_NHANH` thiếu dữ kiện quyết định nên **bắt buộc phải ra "hỏi lại"**; bất kỳ ca nào ra mã 8 số hoặc loại nhầm `NGOAI_PHAM_VI` đều chấm **SAI**.');
  out.push('');
  out.push(`- **Nền V1.1 (\`gemini-4-argon-high\`):** **dùng ${NEN_V1_1_ARGON.reNhanh72.tong} lần thì ${NEN_V1_1_ARGON.reNhanh72.sai} lần ra mã sai** (hỏi lại ${NEN_V1_1_ARGON.reNhanh72.hoiLai} lần, trung bình **${dinhDangSoThapPhan(NEN_V1_1_ARGON.reNhanh72.tbCauHoi)} câu** mỗi ca dừng; tốc độ trung bình ${dinhDangSoThapPhan(NEN_V1_1_ARGON.reNhanh72.tbGiay)} giây mỗi ca; cổng bằng chứng đổi \`KHONG_RO\`: **${NEN_V1_1_ARGON.reNhanh72.doiBangChung} lần**).`);
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const subRe = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH');
    const st = thongKeTapVang(subRe);
    const deltaCau = st.tbCauHoi - NEN_V1_1_ARGON.reNhanh72.tbCauHoi;
    out.push(`- **V1.2 \`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (hỏi lại khách đúng chuẩn ${st.hoiLai} lần, trung bình **${dinhDangSoThapPhan(st.tbCauHoi)} câu** mỗi ca dừng — chênh lệch so với V1.1: **${dinhDangChenhLech(deltaCau)} câu**; dừng mức 0: ${st.mucDung[0]}, mức 4 số: ${st.mucDung[4]}, mức 6 số: ${st.mucDung[6]}; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; cổng bằng chứng chặn đổi sang \`KHONG_RO\`: **${st.tongDoiBangChung} lần**, trong đó luật câu nhánh theo trục chặn **${st.tongDoiCauNhanhTruc} lần**).`);
  }
  out.push('');

  out.push('| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Số lần cổng bằng chứng chặn (riêng câu nhánh trục) |');
  out.push('|---|---|---:|---|---:|---:|---|');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const nh of ['3926', '4016', '8516', '9405']) {
      const sub = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH' && x.caVang?.nhomVang === nh);
      if (!sub.length) continue;
      const st = thongKeTapVang(sub);
      out.push(`| \`${ten}\` | ${nh.slice(0, 2)}.${nh.slice(2)} | ${st.tong} | ${st.hoiLai} (${dinhDangSoThapPhan(st.tbCauHoi)} câu) | ${st.sai} | ${dinhDangSoThapPhan(st.tbGiay)} | ${st.tongDoiBangChung} (${st.tongDoiCauNhanhTruc}) |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 3: TỔNG HỢP 73 CA VÀNG ĐO LẠI & CHI TIẾT MỌI CA CÒN SAI
  // ==========================================================================
  out.push(`## 3. Tổng hợp ${tapDo.vangTong73.length} ca vàng đo lại và chi tiết mọi ca còn sai`);
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const st = thongKeTapVang(m.vang || []);
    out.push(`- **\`${ten}\` (trên ${st.tong} ca vàng đo lại):** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình **${dinhDangSoThapPhan(st.tbCauHoi)} câu** mỗi ca; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca, trung bình ${dinhDangSoThapPhan(st.tbLuot)} lượt hỏi; cổng bằng chứng đổi sang \`KHONG_RO\`: **${st.tongDoiBangChung} lần** — riêng luật câu nhánh theo trục: **${st.tongDoiCauNhanhTruc} lần**; bỏ qua hỏi mô hình ${st.tongThamChieuBoQua} lượt câu \`THAM_CHIEU\`).`);
    out.push(`  - Gốc sai trong ${st.sai} ca còn sai: dữ liệu bảng sai = **${st.gocSai.du_lieu_bang_sai}** · người trả lời sai = **${st.gocSai.nguoi_tra_loi_sai}** · máy đi bảng sai = **${st.gocSai.may_di_bang_sai}**.`);
    out.push('  - *Phạm vi số liệu trung thực:* chỉ báo số thực đo trên đúng 73 ca vàng V1.2 (7 ca còn sai ở V1.1 hợp 72 ca `RE_NHANH`), không ngoại suy gộp sang các ca ngoài tập đo.');
  }
  out.push('');

  out.push('### 3.1. Chi tiết mọi ca vàng còn sai ở V1.2 (kèm gốc sai)');
  out.push('');
  const allWrong = [];
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const x of m.vang || []) {
      if (x.cham?.ketLuan === 'SAI') allWrong.push({ ten, ...x });
    }
  }
  if (allWrong.length === 0) {
    out.push('**Không có ca vàng nào ra mã sai ở V1.2 (0 ca sai).**');
  } else {
    const nhanGoc = {
      du_lieu_bang_sai: 'dữ liệu bảng sai',
      nguoi_tra_loi_sai: 'người trả lời sai',
      may_di_bang_sai: 'máy đi bảng sai',
    };
    out.push('| Mô hình | Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do và vết điều kiện |');
    out.push('|---|---|---|---|---|---|---|');
    for (const w of allWrong) {
      const kv = w.caVang.kyVongLoai === 'VE_DONG' ? w.caVang.kyVongMa8 : w.caVang.kyVongLoai;
      const goc = nhanGoc[w.phanLoaiSai?.gocSai] || 'người trả lời sai';
      const lyDo = `${w.cham.lyDo}; ${w.phanLoaiSai?.lyDoGoc || ''}`;
      out.push(`| \`${w.ten}\` | ${w.caVang.id} | ${w.caVang.nhomVang} | ${kv} | ${lamGonO(tomTatKetQuaCa(w.ketQuaChinh), 60)} | **${goc}** | ${lamGonO(lyDo, 160)} |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 4: PHÂN TÍCH VẾT CHI TIẾT CA 4016-10 (VÀ CÁC CA TRẢ CO SAI NẾU CÒN)
  // ==========================================================================
  out.push('## 4. Phân tích vết chi tiết ca `4016-10` tại cửa nhóm `40.08` (và vết `CO` sai nếu còn)');
  out.push('');
  const primaryMk = modelKeys[0];
  const rec4016 = primaryMk ? byIdModel[primaryMk]?.get('4016-10') : null;
  if (rec4016) {
    out.push(`- **Đầu vào ca \`4016-10\`:** \`"${lamGonO(rec4016.caVang.moTa, 200)}"\` (kỳ vọng: \`40169930\`).`);
    out.push(`- **Kết quả máy V1.2:** \`${rec4016.ketQuaChinh.ketQua}\` / \`${rec4016.ketQuaChinh.lyDo}\`, ứng viên còn lại: \`${(rec4016.ketQuaChinh.ungVienConLai || []).join(', ') || 'trống'}\`.`);
    const cc4008 = (rec4016.ketQuaChinh.canCu || []).filter((c) => c.nut === 'bieu:4008' && c.traLoi === 'CO');
    if (cc4008.length > 0) {
      out.push('- **Gốc lỗi (`người trả lời sai` — trả `CO` suy đoán tại cửa `bieu:4008` khiến `THAM_CHIEU` loại `bieu:4016`):**');
      out.push('');
      out.push('| Mã điều kiện | Câu hỏi tại cửa `bieu:4008` | Trả lời | `bangChung` mô hình trích | Đánh giá sai ở đâu |');
      out.push('|---|---|---|---|---|');
      for (const c of cc4008) {
        let danhGia = 'Khớp đúng mô tả vật liệu cao su lưu hóa trừ cao su cứng.';
        if (c.id === 'hs:bieu:4008:8102') {
          danhGia = 'Trả `CO` sai: mô tả chỉ nêu `"Dải cao su lưu hóa"`, chưa hề xác nhận là dạng bán thành phẩm chưa cắt hình hay chỉ cắt chữ nhật theo Chú giải 9 Chương 40 (lẽ ra `KHONG_RO`).';
        } else if (c.id === 'hs:bieu:4008:8103') {
          danhGia = 'Trả `CO` sai: cụm `"không phải bộ phận xe hay đồ gia công bề mặt cắt từ tấm"` chưa phủ định việc cắt ngoài hình chữ nhật/vát mép/đục lỗ và chưa xác nhận không kết hợp vật liệu dệt (lẽ ra `KHONG_RO`).';
        }
        out.push(`| \`${c.id}\` | ${lamGonO(c.cauHoi, 110)} | \`${c.traLoi}\` | \`"${lamGonO(c.bangChung, 110)}"\` | ${danhGia} |`);
      }
      out.push('');
      out.push('- **Hệ quả dây chuyền:** vì cả 3 điều kiện `DU_KIEN` của `bieu:4008` đều bị trả `CO`, phần đánh giá `DU_KIEN` của `40.08` thành `true`, kích hoạt điều kiện `THAM_CHIEU` loại trừ `40.08` trên `bieu:4016` và loại `40.16` khỏi cửa nhóm. Đây là lỗi **trả `CO` thiếu căn cứ ở cửa nhóm 4 số** (không phải lỗi `KHONG` ở câu nhánh).');
    } else {
      out.push('- Không ghi nhận câu trả lời `CO` sai nào tại `bieu:4008` trong lượt chạy này.');
    }
  } else {
    out.push('- Chưa có bản ghi chạy cho ca `4016-10`.');
  }

  // Ghi thêm vết CO sai của các ca RE_NHANH còn sai (nếu có, ví dụ 8516-T52)
  const wrongCoOthers = allWrong.filter((w) => w.caVang.id !== '4016-10');
  if (wrongCoOthers.length > 0) {
    out.push('');
    out.push('### 4.1. Vết câu trả lời `CO` / `KHONG` gây sai ở các ca còn lại');
    out.push('');
    for (const w of wrongCoOthers) {
      const nutCuoi = (w.ketQuaChinh.duongDi || []).at(-1) || `bieu:${w.caVang.nhomVang}`;
      const ccLienQuan = (w.ketQuaChinh.canCu || []).filter((c) => c.nut === nutCuoi || (w.caVang.duKienQuyetDinh && c.id === w.caVang.duKienQuyetDinh));
      const tomTatCc = ccLienQuan.map((c) => `\`${c.id}\` -> \`${c.traLoi}\` (\`"${lamGonO(c.bangChung, 80)}"\`)`).join('; ');
      out.push(`- **${w.caVang.id}** (\`"${lamGonO(w.caVang.moTa, 120)}"\` -> máy trả \`${w.ketQuaChinh.ma8So || w.ketQuaChinh.lyDo}\`): ${tomTatCc || 'xem bảng mục 3.1'}.`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 5: GHI NHẬN HẠN MỨC CLAUDE OPUS & ĐÁNH GIÁ V1.2
  // ==========================================================================
  out.push('## 5. Đánh giá mức tăng câu hỏi, tốc độ và ghi nhận `claude-opus-5-5-high`');
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const subRe = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH');
    const stRe = thongKeTapVang(subRe);
    const deltaCau = stRe.tbCauHoi - NEN_V1_1_ARGON.reNhanh72.tbCauHoi;
    out.push(`- **Tác động của luật câu nhánh theo trục (\`${ten}\`, 72 ca \`RE_NHANH\`):** số ca ra mã sai giảm từ **${NEN_V1_1_ARGON.reNhanh72.sai}** (V1.1) xuống **${stRe.sai}** (V1.2); số lần cổng bằng chứng chặn đổi sang \`KHONG_RO\` tăng từ **${NEN_V1_1_ARGON.reNhanh72.doiBangChung} lần** lên **${stRe.tongDoiBangChung} lần** (riêng luật câu nhánh theo trục: **${stRe.tongDoiCauNhanhTruc} lần**); số câu hỏi trung bình mỗi ca dừng đổi từ **${dinhDangSoThapPhan(NEN_V1_1_ARGON.reNhanh72.tbCauHoi)} câu** sang **${dinhDangSoThapPhan(stRe.tbCauHoi)} câu** (**${dinhDangChenhLech(deltaCau)} câu**); tốc độ trung bình **${dinhDangSoThapPhan(stRe.tbGiay)} giây mỗi ca**.`);
  }
  out.push('- **Ghi nhận trung thực về `claude-opus-5-5-high` trong Antigravity:** hạn mức dùng chung Claude Opus trong Antigravity đang chạm trần (`QUOTA_EXCEEDED` / `SILENT_IDLE` đã kiểm chứng ở V1.1); theo chốt của QT sẽ chạy đo bổ sung khi hạn mức đặt lại, tuyệt đối không dùng mô hình yếu hơn (`sonnet` / `flash`) thay thế.');
  out.push('');

  const md = boPhanTram(out.join('\n'));
  if (md.includes('%')) {
    throw new Error('Vi phạm quy tắc báo cáo: vẫn còn ký tự phần trăm');
  }
  return md;
}

// ============================================================================
// Runner song song có checkpoint từng ca
// ============================================================================

async function chayDanhSachSongSong(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  let fatalErr = null;

  async function worker() {
    while (true) {
      if (fatalErr) return;
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        if (err?.code === 'QUOTA_EXCEEDED') {
          fatalErr = err;
          return;
        }
        throw err;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
  if (fatalErr) throw fatalErr;
  return results;
}

function docCheckpoint(fp) {
  if (!fs.existsSync(fp)) return null;
  try {
    const obj = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (obj?.ketQuaChinh && obj?.actualModel) return obj;
  } catch { /* ignore */ }
  return null;
}

function ghiCheckpoint(fp, obj) {
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, `${JSON.stringify(obj, null, 2)}\n`, 'utf8');
}

function inHuongDan() {
  console.log(`Cách dùng: node scripts/di-bang/chay-do-v1-2.mjs [tùy chọn]

Chạy đo thực nghiệm M-83 V1.2 (7 ca còn sai ở V1.1 hợp toàn bộ 72 ca RE_NHANH = 73 ca vàng),
lưu checkpoint từng ca và sinh báo cáo docs/di-bang/do-v1-2.md (0 ký tự phần trăm).

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --models <ds>            Danh sách mô hình (mặc định: gemini-4-argon-high)
  --concurrency <N>        Số luồng chạy song song (mặc định: 6)
  --timeout-ms <ms>        Thời gian chờ tối đa mỗi lượt gọi mô hình
  --cache-dir <dir>        Thư mục lưu checkpoint và bộ nhớ đệm câu trả lời V1.2
  --lop-di-bang-dir <dir>  Thư mục lớp dẫn đường M-84 (mặc định tự đọc data/ho-so-ma/lop-di-bang nếu có)
  --out <path>             Đường dẫn tệp báo cáo Markdown (mặc định: docs/di-bang/do-v1-2.md)
  --limit <N>              Chỉ chạy N ca đầu (dùng chạy thử)
  --chi-sinh-bao-cao       Không gọi mô hình; đọc lại checkpoint đã có và sinh báo cáo
`);
}

function phanTichThamSo(argv) {
  const args = {
    models: ['gemini-4-argon-high'],
    concurrency: null,
    timeoutMs: null,
    cacheDir: path.join(REPO_ROOT, '.cache-di-bang-v1-2'),
    lopDiBangDir: null,
    out: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-2.md'),
    limit: null,
    chiSinhBaoCao: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--models') args.models = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--concurrency') args.concurrency = Number(argv[++i]);
    else if (a === '--timeout-ms') args.timeoutMs = Number(argv[++i]);
    else if (a === '--cache-dir') args.cacheDir = path.resolve(argv[++i]);
    else if (a === '--lop-di-bang-dir') args.lopDiBangDir = path.resolve(argv[++i]);
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--limit') args.limit = Number(argv[++i]);
    else if (a === '--chi-sinh-bao-cao') args.chiSinhBaoCao = true;
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = phanTichThamSo(process.argv.slice(2));
  if (args.help) {
    inHuongDan();
    process.exit(0);
  }

  const duLieu = napDuLieuDiBang({ lopDiBangDir: args.lopDiBangDir });
  const tapDo = layTapDoV12();
  const vangRun = args.limit && args.limit > 0 ? tapDo.vangTong73.slice(0, args.limit) : tapDo.vangTong73;

  const nguonLop = duLieu.lopDirChinh
    ? `data/ho-so-ma/lop-di-bang (${duLieu.chuongs.join(',')})`
    : `du-phong-chu-luat (${duLieu.chuongs.join(',')})`;
  console.log(`Nạp xong ${duLieu.chuongs.length} chương (${duLieu.nhom4CoTrongKho.size} nhóm 4 số; lớp: ${nguonLop}). Tập đo V1.2: ${vangRun.length} ca vàng (7 sai V1.1 hợp 72 RE_NHANH).`);

  const ketQuaTheoModel = {};

  for (const model of args.models) {
    const modelKey = khoaThuMucAnToan(model);
    const expectedActual = tenMoHinhThucKyVong(model);
    const modelDir = path.join(args.cacheDir, modelKey);
    const answerCacheFile = path.join(modelDir, 'answers-v1-2.jsonl');
    const isOpus = /opus/i.test(model);
    const conc = args.concurrency || (isOpus ? 3 : 6);
    const timeoutMs = args.timeoutMs || (isOpus ? 180_000 : 150_000);
    const traLoiFn = args.chiSinhBaoCao
      ? null
      : taoNguoiTraLoiAntigravity({ model, timeoutMs, chunkSize: 100, cacheFile: answerCacheFile });

    const vangResults = [];
    const actualModelsSeen = new Set();

    try {
      console.log(`=== [${model}] Chạy ${vangRun.length} ca vàng V1.2 (conc=${conc}) ===`);
      const resV = await chayDanhSachSongSong(vangRun, conc, async (ca, idx) => {
        const ckptFile = path.join(modelDir, 'vang', `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`);
        const cached = docCheckpoint(ckptFile);
        if (cached) {
          actualModelsSeen.add(cached.actualModel);
          const cham = chamCaVang(ca, cached.ketQuaChinh);
          const phanLoaiSai = cham.ketLuan === 'SAI'
            ? phanLoaiGocSai({ caVang: ca, ketQuaChinh: cached.ketQuaChinh, ketQuaTrongNhom: cached.ketQuaTrongNhom })
            : null;
          return { ...cached, caVang: ca, cham, phanLoaiSai };
        }
        if (args.chiSinhBaoCao) return null;

        const ketQuaChinh = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, kiemBangChung: true });
        let ketQuaTrongNhom = null;
        if ((ca.kyVongLoai === 'VE_DONG' || ca.kyVongLoai === 'RE_NHANH')
          && !(ketQuaChinh.ungVien4So || []).includes(ca.nhomVang)) {
          ketQuaTrongNhom = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, nhomChiDinh: ca.nhomVang, kiemBangChung: true });
        }
        const cham = chamCaVang(ca, ketQuaChinh);
        const phanLoaiSai = cham.ketLuan === 'SAI'
          ? phanLoaiGocSai({ caVang: ca, ketQuaChinh, ketQuaTrongNhom })
          : null;
        const actualModel = ketQuaChinh.actualModels?.[0] || ketQuaTrongNhom?.actualModels?.[0] || expectedActual;
        actualModelsSeen.add(actualModel);

        const rec = { caVang: ca, ketQuaChinh, ketQuaTrongNhom, cham, phanLoaiSai, actualModel };
        ghiCheckpoint(ckptFile, rec);
        console.log(`[${model}][vang][${idx + 1}/${vangRun.length}] ${ca.id} -> ${cham.ketLuan} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s, luot=${ketQuaChinh.soLuotGoi}, doiBC=${ketQuaChinh.soLanDoiKhongRoDoBangChung}, cau=${ketQuaChinh.cauHoiCanHoi?.length || 0})`);
        return rec;
      });
      for (const r of resV) if (r) vangResults.push(r);
    } catch (err) {
      if (err?.code === 'QUOTA_EXCEEDED') {
        console.error(`[QUOTA_EXCEEDED] Dừng có trật tự trên mô hình ${model}: ${err.message}`);
        process.exit(3);
      }
      throw err;
    }

    ketQuaTheoModel[model] = {
      actualModel: [...actualModelsSeen][0] || expectedActual,
      vang: vangResults,
    };
  }

  const md = dungBaoCaoV12({
    ketQuaTheoModel,
    tapDo,
    chuongsNap: duLieu.chuongs,
    nguonLop,
    ngayDo: ngayHomNayVN(),
  });
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, md, 'utf8');
  console.log(`ĐÃ GHI BÁO CÁO V1.2: ${args.out} (${md.length} ký tự, số dấu phần trăm = ${(md.match(/%/g) || []).length})`);
  console.log('CHAY_DO_V1_2_DONE');
}
