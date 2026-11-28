#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-3.mjs — Đo thực nghiệm V1.3 cho M-83 (chỉ đo lại 2 ca còn sai ở V1.2 hợp 72 ca RE_NHANH = 73 ca vàng):
//   - Nâng cấp 1 (V1.3): Áp luật bằng chứng V1.2 cho MỌI điều kiện vế >= 1, kể cả câu cửa nhóm 4 số.
//   - Nâng cấp 2 (V1.3 + M-84b): Điều kiện được M-84b tách thành phanTu: [{cau, trich}] thì đi theo phần tách;
//     CO chỉ hợp lệ khi MỌI phần tử đều CO và mỗi phần tử có bằng chứng nguyên văn riêng.
//   - Báo cáo docs/di-bang/do-v1-3.md KHÔNG chứa ký tự "%" nào, đúng mẫu CEO, đối chiếu số câu hỏi trung bình V1.2 vs V1.3.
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

export const IDS_VANG_SAI_V1_2 = [
  '4016-10',
  '9405-A25',
];

// Số nền đo sạch V1.2 (gemini-4-argon-high, PR #2531) để đối chiếu mức giảm sai & mức tăng số câu hỏi
export const NEN_V1_2_ARGON = {
  tong2Sai: { tong: 2, sai: 2, hoiLai: 0, tbGiay: 21.7 },
  reNhanh72: { tong: 72, sai: 1, hoiLai: 71, tbCauHoi: 5.1, tbGiay: 26.2, doiBangChung: 212 },
  tong73: { tong: 73, sai: 2, hoiLai: 71, tbCauHoi: 5.1, tbGiay: 26.3, doiBangChung: 212 },
};

export function layTapDoV13(gocRepo = REPO_ROOT) {
  const boDeVang = taiBoDeVang(gocRepo);
  const saiSet = new Set(IDS_VANG_SAI_V1_2);
  const vang2 = boDeVang.filter((c) => saiSet.has(c.id));
  const vangReNhanh72 = boDeVang.filter((c) => c.kyVongLoai === 'RE_NHANH');

  const seen = new Set();
  const vangTong73 = [];
  for (const c of [...vang2, ...vangReNhanh72]) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      vangTong73.push(c);
    }
  }
  return { boDeVang, vang2, vangReNhanh72, vangTong73 };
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
  let tongTachPhanTu = 0;
  let tongThamChieuBoQua = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };
  const gocSai = { du_lieu_bang_sai: 0, nguoi_tra_loi_sai: 0, may_di_bang_sai: 0 };

  for (const x of list) {
    const kq = x.ketQuaChinh || {};
    tongMs += kq.thoiGianMs || 0;
    tongLuot += kq.soLuotGoi || 0;
    tongDoiBangChung += kq.soLanDoiKhongRoDoBangChung || 0;
    tongTachPhanTu += kq.soDieuKienTachPhanTu || 0;
    tongThamChieuBoQua += kq.soCauThamChieuBoQuaHoiMoHinh || 0;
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
    tongTachPhanTu,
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

export function dungBaoCaoV13({
  ketQuaTheoModel,
  tapDo,
  chuongsNap = ['39', '40', '84', '85', '94'],
  nguonLop = 'data/ho-so-ma/lop-di-bang (39,40,84,85,94)',
  soDieuKienCoPhanTuTrongKho = 0,
  ngayDo = ngayHomNayVN(),
}) {
  const modelKeys = Object.keys(ketQuaTheoModel || {});
  const saiSet = new Set(IDS_VANG_SAI_V1_2);
  const out = [];

  out.push('# Báo cáo đo đi bảng V1.3 — Khóa cửa nhóm vế 1 và đánh giá nguyên tử `phanTu` M-84b (Thẻ M-83)');
  out.push('');
  out.push(`- **Ngày đo:** ${ngayDo}`);
  out.push(`- **Phạm vi dữ liệu nạp:** ${chuongsNap.length} chương đã gộp (\`${chuongsNap.join(', ')}\`) từ \`data/ho-so-ma/doc-mot-lan/\` và \`data/ho-so-ma/nguong/\` (chỉ đọc; không sửa \`api/\`, \`lib/\`, \`data/\`).`);
  out.push(`- **Lớp dẫn đường M-84 + M-84b:** \`${nguonLop}\` (số điều kiện có tách phần tử nguyên tử \`phanTu\` nạp vào kho: **${soDieuKienCoPhanTuTrongKho}**).`);
  out.push('- **Hai nâng cấp ở V1.3:** (1) áp luật bằng chứng V1.2 cho **mọi điều kiện vế 1 trở lên kể cả câu cửa nhóm 4 số**; (2) với điều kiện có `phanTu: [{cau, trich}]` từ M-84b, máy tách hỏi từng phần tử nguyên tử và chỉ chấp nhận `CO` khi **mọi** phần tử đều `CO` kèm bằng chứng riêng.');
  out.push('- **Quy tắc đo lại (luật đo):** chỉ đo lại đúng **2 ca còn sai ở V1.2** (`4016-10`, `9405-A25`) hợp **toàn bộ 72 ca `RE_NHANH`** (= **73 ca vàng duy nhất**).');
  out.push('- **Các mô hình thực chạy (xác minh `actualModel`):**');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    out.push(`  - \`${mk}\` -> mô hình thực chạy: **\`${m.actualModel || tenMoHinhThucKyVong(mk)}\`**`);
  }
  out.push('');

  out.push('## 1. Đo lại 2 ca vàng còn sai ở V1.2 (PR `#2531`)');
  out.push('');
  out.push('- **Nền V1.2 (`gemini-4-argon-high`):** **dùng 2 lần thì 2 lần sai** (`4016-10` ở cửa `40.08` và `9405-A25` bị `LOAI_CUA_NHOM` ở cửa `94.05`).');
  const byIdModel = {};
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    byIdModel[mk] = new Map((m.vang || []).map((x) => [x.caVang.id, x]));
    const sub2 = (m.vang || []).filter((x) => saiSet.has(x.caVang?.id));
    const st = thongKeTapVang(sub2);
    out.push(`- **V1.3 \`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca dừng; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; cổng bằng chứng chặn: ${st.tongDoiBangChung} lần; điều kiện tách \`phanTu\` kích hoạt: ${st.tongTachPhanTu} lượt).`);
  }
  out.push('');

  const colsM = modelKeys.map((mk) => `\`${ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk)}\` (V1.3)`);
  out.push(`| Mã ca | Loại | Kỳ vọng | V1.2 Argon | ${colsM.join(' | ')} |`);
  out.push(`|---|---|---|---|${modelKeys.map(() => '---').join('|')}|`);
  for (const ca of tapDo.vang2) {
    const kv = ca.kyVongLoai === 'VE_DONG' ? ca.kyVongMa8 : ca.kyVongLoai;
    const v12Note = ca.id === '4016-10'
      ? 'SAI (CO ghép ở cửa 40.08:8102/:8103)'
      : 'SAI (LOAI_CUA_NHOM ở cửa 94.05)';
    const cells = modelKeys.map((mk) => {
      const it = byIdModel[mk]?.get(ca.id);
      if (!it) return '—';
      const giay = dinhDangSoThapPhan((it.ketQuaChinh?.thoiGianMs || 0) / 1000);
      return lamGonO(`**${it.cham.ketLuan}** — ${tomTatKetQuaCa(it.ketQuaChinh)} (${giay}s; chặn BC: ${it.ketQuaChinh?.soLanDoiKhongRoDoBangChung || 0}; tách PT: ${it.ketQuaChinh?.soDieuKienTachPhanTu || 0})`, 135);
    });
    out.push(`| ${ca.id} | ${ca.kyVongLoai} | ${kv} | ${v12Note} | ${cells.join(' | ')} |`);
  }
  out.push('');

  out.push(`## 2. Phép kiểm âm — Toàn bộ ${tapDo.vangReNhanh72.length} ca \`RE_NHANH\` (đối chiếu V1.2 vs V1.3)`);
  out.push('');
  out.push(`- **Nền V1.2 (\`gemini-4-argon-high\`):** **dùng ${NEN_V1_2_ARGON.reNhanh72.tong} lần thì ${NEN_V1_2_ARGON.reNhanh72.sai} lần sai** (hỏi lại ${NEN_V1_2_ARGON.reNhanh72.hoiLai} lần, trung bình **${dinhDangSoThapPhan(NEN_V1_2_ARGON.reNhanh72.tbCauHoi)} câu**; tốc độ ${dinhDangSoThapPhan(NEN_V1_2_ARGON.reNhanh72.tbGiay)} giây mỗi ca; cổng bằng chứng chặn: **${NEN_V1_2_ARGON.reNhanh72.doiBangChung} lần**).`);
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const subRe = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH');
    const st = thongKeTapVang(subRe);
    const deltaCau = st.tbCauHoi - NEN_V1_2_ARGON.reNhanh72.tbCauHoi;
    out.push(`- **V1.3 \`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần sai** (hỏi lại khách đúng chuẩn ${st.hoiLai} lần, trung bình **${dinhDangSoThapPhan(st.tbCauHoi)} câu** mỗi ca dừng — chênh lệch so với V1.2: **${dinhDangChenhLech(deltaCau)} câu**; dừng mức 0: ${st.mucDung[0]}, mức 4 số: ${st.mucDung[4]}, mức 6 số: ${st.mucDung[6]}; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; cổng bằng chứng chặn: **${st.tongDoiBangChung} lần**; điều kiện tách \`phanTu\` kích hoạt: **${st.tongTachPhanTu} lượt**).`);
  }
  out.push('');

  out.push('| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Chặn BC | Tách `phanTu` |');
  out.push('|---|---|---:|---|---:|---:|---:|---:|');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const nh of ['3926', '4016', '8516', '9405']) {
      const sub = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH' && x.caVang?.nhomVang === nh);
      if (!sub.length) continue;
      const st = thongKeTapVang(sub);
      out.push(`| \`${ten}\` | ${nh.slice(0, 2)}.${nh.slice(2)} | ${st.tong} | ${st.hoiLai} (${dinhDangSoThapPhan(st.tbCauHoi)} câu) | ${st.sai} | ${dinhDangSoThapPhan(st.tbGiay)} | ${st.tongDoiBangChung} | ${st.tongTachPhanTu} |`);
    }
  }
  out.push('');

  out.push(`## 3. Tổng hợp ${tapDo.vangTong73.length} ca vàng đo lại và chi tiết mọi ca còn sai`);
  out.push('');
  const allWrong = [];
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const st = thongKeTapVang(m.vang || []);
    out.push(`- **\`${ten}\` (trên ${st.tong} ca vàng đo lại):** **dùng ${st.tong} lần thì ${st.sai} lần sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình **${dinhDangSoThapPhan(st.tbCauHoi)} câu** mỗi ca; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; gốc sai: dữ liệu = **${st.gocSai.du_lieu_bang_sai}** · người trả lời = **${st.gocSai.nguoi_tra_loi_sai}** · máy = **${st.gocSai.may_di_bang_sai}**).`);
    for (const x of m.vang || []) {
      if (x.cham?.ketLuan === 'SAI') allWrong.push({ ten, ...x });
    }
  }
  out.push('');
  if (allWrong.length === 0) {
    out.push('**Đạt đích sai bằng 0 trên toàn bộ 73 ca vàng đo lại V1.3 (0 ca sai).**');
  } else {
    out.push('| Mô hình | Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do và vết điều kiện |');
    out.push('|---|---|---|---|---|---|---|');
    for (const w of allWrong) {
      const kv = w.caVang.kyVongLoai === 'VE_DONG' ? w.caVang.kyVongMa8 : w.caVang.kyVongLoai;
      const lyDo = `${w.cham.lyDo}; ${w.phanLoaiSai?.lyDoGoc || ''}`;
      out.push(`| \`${w.ten}\` | ${w.caVang.id} | ${w.caVang.nhomVang} | ${kv} | ${lamGonO(tomTatKetQuaCa(w.ketQuaChinh), 60)} | **${w.phanLoaiSai?.gocSai || 'nguoi_tra_loi_sai'}** | ${lamGonO(lyDo, 160)} |`);
    }
  }
  out.push('');

  const md = boPhanTram(out.join('\n'));
  if (md.includes('%')) {
    throw new Error('Vi phạm quy tắc báo cáo: vẫn còn ký tự phần trăm');
  }
  return md;
}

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
  console.log(`Cách dùng: node scripts/di-bang/chay-do-v1-3.mjs [tùy chọn]

Chạy đo thực nghiệm M-83 V1.3 (2 ca còn sai ở V1.2 hợp toàn bộ 72 ca RE_NHANH = 73 ca vàng),
áp luật bằng chứng vế >= 1 cho cả cửa nhóm 4 số và đánh giá phần tử nguyên tử phanTu từ M-84b,
sinh báo cáo docs/di-bang/do-v1-3.md (0 ký tự phần trăm).

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --models <ds>            Danh sách mô hình (mặc định: gemini-4-argon-high)
  --concurrency <N>        Số luồng chạy song song (mặc định: 6)
  --timeout-ms <ms>        Thời gian chờ tối đa mỗi lượt gọi mô hình
  --cache-dir <dir>        Thư mục lưu checkpoint và bộ nhớ đệm câu trả lời V1.3
  --lop-di-bang-dir <dir>  Thư mục lớp dẫn đường M-84 + M-84b (mặc định tự đọc data/ho-so-ma/lop-di-bang)
  --out <path>             Đường dẫn tệp báo cáo Markdown (mặc định: docs/di-bang/do-v1-3.md)
  --limit <N>              Chỉ chạy N ca đầu
  --chi-sinh-bao-cao       Không gọi mô hình; đọc lại checkpoint đã có và sinh báo cáo
`);
}

function phanTichThamSo(argv) {
  const args = {
    models: ['gemini-4-argon-high'],
    concurrency: null,
    timeoutMs: null,
    cacheDir: path.join(REPO_ROOT, '.cache-di-bang-v1-3'),
    lopDiBangDir: null,
    out: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-3.md'),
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
  const tapDo = layTapDoV13();
  const vangRun = args.limit && args.limit > 0 ? tapDo.vangTong73.slice(0, args.limit) : tapDo.vangTong73;
  const soPt = duLieu.phanTuTheoId?.size || 0;
  const nguonLop = duLieu.lopDirChinh
    ? `data/ho-so-ma/lop-di-bang (${duLieu.chuongs.join(',')})`
    : `du-phong-chu-luat (${duLieu.chuongs.join(',')})`;
  console.log(`Nạp xong ${duLieu.chuongs.length} chương (${duLieu.nhom4CoTrongKho.size} nhóm 4 số; lớp: ${nguonLop}; điều kiện tách phanTu: ${soPt}). Tập đo V1.3: ${vangRun.length} ca vàng.`);

  const ketQuaTheoModel = {};
  for (const model of args.models) {
    const modelKey = khoaThuMucAnToan(model);
    const expectedActual = tenMoHinhThucKyVong(model);
    const modelDir = path.join(args.cacheDir, modelKey);
    const answerCacheFile = path.join(modelDir, 'answers-v1-3.jsonl');
    const isOpus = /opus/i.test(model);
    const conc = args.concurrency || (isOpus ? 3 : 6);
    const timeoutMs = args.timeoutMs || (isOpus ? 180_000 : 150_000);
    const traLoiFn = args.chiSinhBaoCao
      ? null
      : taoNguoiTraLoiAntigravity({ model, timeoutMs, chunkSize: 100, cacheFile: answerCacheFile });

    const vangResults = [];
    const actualModelsSeen = new Set();

    try {
      console.log(`=== [${model}] Chạy ${vangRun.length} ca vàng V1.3 (conc=${conc}) ===`);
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
        console.log(`[${model}][vang][${idx + 1}/${vangRun.length}] ${ca.id} -> ${cham.ketLuan} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s, luot=${ketQuaChinh.soLuotGoi}, doiBC=${ketQuaChinh.soLanDoiKhongRoDoBangChung}, pt=${ketQuaChinh.soDieuKienTachPhanTu || 0}, cau=${ketQuaChinh.cauHoiCanHoi?.length || 0})`);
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

  const md = dungBaoCaoV13({
    ketQuaTheoModel,
    tapDo,
    chuongsNap: duLieu.chuongs,
    nguonLop,
    soDieuKienCoPhanTuTrongKho: soPt,
    ngayDo: ngayHomNayVN(),
  });
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, md, 'utf8');
  console.log(`ĐÃ GHI BÁO CÁO V1.3: ${args.out} (${md.length} ký tự, số dấu phần trăm = ${(md.match(/%/g) || []).length})`);
  console.log('CHAY_DO_V1_3_DONE');
}
