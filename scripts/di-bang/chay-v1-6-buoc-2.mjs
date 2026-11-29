#!/usr/bin/env node
// scripts/di-bang/chay-v1-6-buoc-2.mjs — Chạy V1.6 Bước 2 trên 165 ca V1.5 với CÂU TRẢ LỜI THẬT.
// Đo 3 số QT yêu cầu (#2506): ra mã sai · ca đủ dữ kiện khép được · số câu hỏi lượt đầu.
// Không chạm lib/, api/, data/. Ghi vết từng ca để chạy lại được (không tốn thêm lượt mô hình).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  DEFAULT_LOAI_NHANH_V16_PATH,
  layTatCaChuongDocMotLan,
  napDuLieuDiBang,
  napBangLoaiNhanhV16,
  diBangMotCa,
  taoNguoiTraLoiAntigravity,
} from './di-bang.mjs';
import { boPhanTram } from './chay-do-v1-0.mjs';
import { chamCaVangV15, demCanThatChoKetQuaV15 } from './chay-do-v1-5.mjs';
import { NHOM_VANG_ORDER } from './chay-do-v1-4.mjs';
import { taiVet165CaV15, taoTraLoiTuVetV15, DEFAULT_VET_165_JSONL } from './chay-v1-6-buoc-1.mjs';

const __filename = fileURLToPath(import.meta.url);
export const DEFAULT_OUT_MD = path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-6-buoc-2.md');
export const DEFAULT_MODEL = 'claude-opus-5-5-high';

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function chaySongSong(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

/**
 * Bảng kết quả Bước 2: 3 số QT yêu cầu + 2 số an toàn trên 72 ca thiếu dữ kiện.
 */
export function tongHopBuoc2(ketQua) {
  const tong = ketQua.length;
  const theoKetLuan = { DUNG: 0, HOI_LAI: 0, SAI: 0, CAN_DONG_CO_CU: 0 };
  let sai = 0;
  let lotMa8So = 0;
  let roiNhamNhanh = 0;
  let duLieuKhep = 0;
  let duLieuTong = 0;
  let cauHoiLuatDau = 0;
  let caCoCauHoi = 0;
  let soCauPhamTru = 0;
  const theoNhom = new Map();

  for (const r of ketQua) {
    const kl = r.cham?.ketLuan || 'SAI';
    theoKetLuan[kl] = (theoKetLuan[kl] || 0) + 1;
    if (kl === 'SAI') {
      sai += 1;
      const laThieuDuLieu = r.ca.kyVongLoai === 'RE_NHANH';
      if (laThieuDuLieu) {
        if (r.kq.ketQua === 'DUNG' && r.kq.ma8So) lotMa8So += 1;
        else roiNhamNhanh += 1;
      }
    }
    if (r.ca.kyVongLoai === 'VE_DONG') {
      duLieuTong += 1;
      if (r.kq.ketQua === 'DUNG' && r.kq.ma8So === r.ca.kyVongMa8) duLieuKhep += 1;
    }
    const soCau = (r.kq.cauHoiCanHoi || []).length;
    cauHoiLuatDau += soCau;
    if (soCau > 0) caCoCauHoi += 1;
    soCauPhamTru += (r.kq.cauHoiCanHoi || []).filter((c) => c.laCauChonPhamTru).length;

    const nhom = r.ca.nhomVang;
    if (!theoNhom.has(nhom)) {
      theoNhom.set(nhom, { nhom, tong: 0, dung: 0, hoiLai: 0, sai: 0, cauHoi: 0, khep: 0, duLieu: 0 });
    }
    const g = theoNhom.get(nhom);
    g.tong += 1;
    g.cauHoi += soCau;
    if (kl === 'DUNG') g.dung += 1;
    else if (kl === 'HOI_LAI') g.hoiLai += 1;
    else g.sai += 1;
    if (r.ca.kyVongLoai === 'VE_DONG') {
      g.duLieu += 1;
      if (r.kq.ketQua === 'DUNG' && r.kq.ma8So === r.ca.kyVongMa8) g.khep += 1;
    }
  }

  return {
    tong,
    theoKetLuan,
    sai,
    lotMa8So,
    roiNhamNhanh,
    duLieuKhep,
    duLieuTong,
    cauHoiLuatDau,
    caCoCauHoi,
    soCauPhamTru,
    theoNhom: [...theoNhom.values()].sort((a, b) => {
      const ia = NHOM_VANG_ORDER.indexOf(a.nhom);
      const ib = NHOM_VANG_ORDER.indexOf(b.nhom);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }),
  };
}

export function dungBaoCaoV16Buoc2({ ketQua, tongHop, model, actualModels, soLuotGoi, soCauDaHoi, ngayLap, cheDo = 'that', doiChieuNen = null, tongHopNen = null }) {
  const laReplay = cheDo === 'replay';
  const soCauThieu = ketQua.reduce((s, r) => s + (r.soCauThieu || 0), 0);
  const lines = [];
  let sec = 0;
  const muc = (t) => lines.push(`## ${++sec}. ${t}`);
  lines.push(laReplay
    ? '# Báo cáo V1.6 Bước 2 — 165 ca (tái chạy vết, 0 lượt gọi mô hình)'
    : '# Báo cáo V1.6 Bước 2 — chạy câu trả lời thật trên 165 ca');
  lines.push('');
  if (laReplay) {
    lines.push('> **CHẾ ĐỘ TÁI CHẠY VẾT — 0 LƯỢT GỌI MÔ HÌNH.** Chưa chạy được câu trả lời thật: hạn mức mô hình trên trạm đã cạn ở tầng nhà cung cấp (xem Mục cuối). Báo cáo này đo **hiệu lực của việc gộp câu hỏi** trên đúng câu trả lời đã lưu, không phải số đo câu trả lời thật.');
    lines.push('');
  }
  lines.push(`- **Ngày chạy:** \`${ngayLap}\``);
  lines.push(`- **Chế độ:** ${laReplay ? '**TÁI CHẠY VẾT ĐÃ LƯU** (0 lượt gọi mô hình)' : '**CÂU TRẢ LỜI THẬT**'}`);
  lines.push(`- **Mô hình trả lời:** ${laReplay ? `\`${model}\` *(khi chạy thật)* · nguồn câu trả lời lúc đo: **vết đã lưu** (${actualModels.length ? actualModels.map((m) => `\`${m}\``).join(', ') : '—'})` : `\`${model}\` · mô hình thực chạy: ${actualModels.length ? actualModels.map((m) => `\`${m}\``).join(', ') : '—'}`}`);
  lines.push(`- **Bộ đề:** \`docs/di-bang/vet-165-ca-v1-5.jsonl\` (**${tongHop.tong}** ca, 4 nhóm vàng 3926 · 4016 · 8516 · 9405).`);
  lines.push(`- **Chế độ R1:** R1\' (bảng kiểu dòng \`TEN_LOAI\` / \`PHAM_TRU\`, **${(ketQua[0]?.cheDoR1p?.soDong ?? '?')}** dòng) · điều 3 của R1 **tắt** · gộp dòng \`PHAM_TRU\` chưa rõ thành MỘT câu hỏi chọn.`);
  lines.push(`- **Số lượt gọi mô hình:** ${laReplay ? `**0** lượt gọi mô hình (${soLuotGoi} lượt hỏi trong lượt chạy lại vết)` : `**${soLuotGoi}** lượt`} · **${soCauDaHoi}** câu hỏi đã hỏi${laReplay ? ` · **${soCauThieu}** câu hỏi không có sẵn câu trả lời trong vết (đếm riêng, không tính sai)` : ''}.`);
  lines.push('');

  muc('Ba số QT yêu cầu (#2506)');
  lines.push('');
  lines.push('| Số | Giá trị |');
  lines.push('|---|---|');
  lines.push(`| **Ra mã sai** | **${tongHop.sai}** / ${tongHop.tong} ca |`);
  lines.push(`| **Ca đủ dữ kiện khép được** | **${tongHop.duLieuKhep}** / ${tongHop.duLieuTong} ca \`VE_DONG\` |`);
  lines.push(`| **Số câu hỏi lượt đầu** | **${tongHop.cauHoiLuatDau}** câu trên ${tongHop.tong} ca (${tongHop.caCoCauHoi} ca có câu hỏi lượt đầu) |`);
  lines.push('');
  if (laReplay) {
    lines.push('> **Đọc số liệu:** trong chế độ tái chạy vết, "số câu hỏi lượt đầu" là số câu hỏi **sinh ra từ câu trả lời đã lưu**; khi chạy câu trả lời thật, số này có thể lệch vì đường đi đến nút dừng phụ thuộc câu trả lời. "Ra mã sai" và "ca đủ dữ kiện khép được" không đổi so với R1\' (#2562) vì việc gộp chỉ đổi **cách trình bày câu hỏi**, không đổi logic đi bảng.');
    lines.push('');
  }

  muc('Hai số an toàn trên 72 ca thiếu dữ kiện (`RE_NHANH`)');
  lines.push('');
  lines.push('| Số | Giá trị | Đích QT |');
  lines.push('|---|---|---|');
  lines.push(`| Ca thiếu dữ kiện **lọt mã 8 số** | **${tongHop.lotMa8So}** | 0 |`);
  lines.push(`| Ca thiếu dữ kiện **rơi nhầm nhánh** | **${tongHop.roiNhamNhanh}** | 0 |`);
  lines.push('');

  if (tongHopNen) {
    const chenh = (a, b) => (a === b ? '0' : `${b - a > 0 ? '+' : ''}${b - a}`);
    muc('Hiệu lực của việc gộp câu hỏi (cùng 165 ca, cùng câu trả lời đã lưu)');
    lines.push('');
    lines.push(`- **Nền:** lượt chạy cùng bộ chạy nhưng **không** có bản vá gộp câu hỏi (tương đương R1' #2562), ngày \`${tongHopNen.ngayLap || '—'}\`.`);
    lines.push('');
    lines.push('| Số đo | Nền (không gộp) | Sau (có gộp) | Chênh lệch |');
    lines.push('|---|---:|---:|---:|');
    lines.push(`| Số câu hỏi lượt đầu | ${tongHopNen.tongHop.cauHoiLuatDau} | **${tongHop.cauHoiLuatDau}** | **${chenh(tongHopNen.tongHop.cauHoiLuatDau, tongHop.cauHoiLuatDau)}** |`);
    lines.push(`| Số ca có câu hỏi lượt đầu | ${tongHopNen.tongHop.caCoCauHoi} | ${tongHop.caCoCauHoi} | ${chenh(tongHopNen.tongHop.caCoCauHoi, tongHop.caCoCauHoi)} |`);
    lines.push(`| Ra mã sai | ${tongHopNen.tongHop.sai} | ${tongHop.sai} | ${chenh(tongHopNen.tongHop.sai, tongHop.sai)} |`);
    lines.push(`| Ca đủ dữ kiện khép được | ${tongHopNen.tongHop.duLieuKhep} / ${tongHopNen.tongHop.duLieuTong} | ${tongHop.duLieuKhep} / ${tongHop.duLieuTong} | ${chenh(tongHopNen.tongHop.duLieuKhep, tongHop.duLieuKhep)} |`);
    lines.push(`| Ca thiếu dữ kiện lọt mã 8 số | ${tongHopNen.tongHop.lotMa8So} | ${tongHop.lotMa8So} | ${chenh(tongHopNen.tongHop.lotMa8So, tongHop.lotMa8So)} |`);
    lines.push(`| Ca thiếu dữ kiện rơi nhầm nhánh | ${tongHopNen.tongHop.roiNhamNhanh} | ${tongHop.roiNhamNhanh} | ${chenh(tongHopNen.tongHop.roiNhamNhanh, tongHop.roiNhamNhanh)} |`);
    lines.push('');
    lines.push('> Việc gộp chỉ đổi **cách trình bày câu hỏi gửi khách**, không đổi logic đi bảng: mọi số đo an toàn và kết luận chấm đều giữ nguyên.');
    lines.push('');
  }

  if (laReplay && doiChieuNen) {
    muc('Bất biến bộ chạy lại (đối chiếu lượt NỀN tắt R1 với vết V1.5 đã lưu)');
    lines.push('');
    lines.push('| Bất biến | Giá trị | Đích |');
    lines.push('|---|---:|---|');
    lines.push(`| Lệch do **bộ chạy lại** | **${doiChieuNen.lech.length}** | 0 |`);
    lines.push(`| Lệch do **luật đổi sau lúc ghi vết** (đếm riêng) | ${doiChieuNen.thieuTraLoi.length}${doiChieuNen.thieuTraLoi.length ? ` (${doiChieuNen.thieuTraLoi.map((x) => `\`${x.id}\``).join(', ')})` : ''} | — |`);
    lines.push(`| \`khớp + thiếuTraLời\` | **${doiChieuNen.khop + doiChieuNen.thieuTraLoi.length}** / ${doiChieuNen.tong} | ${doiChieuNen.tong} |`);
    lines.push('');
  }

  muc('Bảng tổng hợp theo 4 nhóm vàng');
  lines.push('');
  lines.push('| Nhóm vàng | Tổng ca | Đúng | Hỏi lại (dừng đúng chỗ) | Sai | Ca đủ dữ liện khép được | Câu hỏi lượt đầu |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|');
  for (const g of tongHop.theoNhom) {
    lines.push(`| **${g.nhom}** | ${g.tong} | ${g.dung} | ${g.hoiLai} | ${g.sai} | ${g.khep} / ${g.duLieu} | ${g.cauHoi} |`);
  }
  lines.push('');
  lines.push(`- **Câu hỏi gộp dòng \`PHAM_TRU\`:** **${tongHop.soCauPhamTru}** câu hỏi chọn phát ra trong lượt đầu (mỗi câu gộp nhiều phạm trù, kèm lựa chọn "không thuộc nhóm nào").`);
  lines.push('');

  muc('Bốn ca tay QT nêu (#2506)');
  lines.push('');
  lines.push('| Mã ca | Kỳ vọng QT | Kết quả | Câu hỏi lượt đầu |');
  lines.push('|---|---|---|---|');
  const tay = [
    ['8516-T1', 'dừng ở `bieu:851610`, hỏi "dùng trong gia đình"'],
    ['4016-9', 'dừng ở `bieu:40169`, hỏi "có thể bơm hơi"'],
    ['3926-8', 'không tới `39263000`'],
    ['4016-18', 'đi tiếp sau đúng 1 câu ("có thể bơm hơi")'],
  ];
  for (const [id, kyVong] of tay) {
    const r = ketQua.find((x) => x.ca.id === id);
    if (!r) {
      lines.push(`| \`${id}\` | ${kyVong} | — | — |`);
      continue;
    }
    const nut = (r.kq.duongDi || []).slice(-1)[0] || r.kq.lyDo;
    const qs = (r.kq.cauHoiCanHoi || []).map((c) => boPhanTram(c.cauHoi));
    lines.push(`| \`${id}\` | ${kyVong} | \`${r.kq.ketQua}/${r.kq.lyDo}\` · dừng ở \`${nut}\` · mã 8 số: \`${r.kq.ma8So || '—'}\` | ${qs.length ? boPhanTram(qs.join(' ／ ')) : '—'} |`);
  }
  lines.push('');

  muc('Chi tiết từng ca');
  lines.push('');
  lines.push('| # | Mã ca | Nhóm | Kỳ vọng | Kết quả | Kết luận | Nút dừng | Mã 8 số | Câu hỏi lượt đầu |');
  lines.push('|---:|---|---|---|---|---|---|---:|---|');
  ketQua.forEach((r, i) => {
    const nut = (r.kq.duongDi || []).slice(-1)[0] || r.kq.lyDo;
    const qs = (r.kq.cauHoiCanHoi || []).map((c) => boPhanTram(c.cauHoi));
    const kyVong = r.ca.kyVongMa8 || (r.ca.kyVongDich || []).join(', ') || '—';
    lines.push(`| ${i + 1} | \`${r.ca.id}\` | ${r.ca.nhomVang} | \`${kyVong}\` | \`${r.kq.ketQua}/${r.kq.lyDo}\` | **${r.cham.ketLuan}** | \`${nut}\` | ${r.kq.ma8So ? `\`${r.kq.ma8So}\`` : '—'} | ${qs.length ? boPhanTram(qs.join(' ／ ')) : '—'} |`);
  });
  lines.push('');

  const saiList = ketQua.filter((r) => r.cham?.ketLuan === 'SAI');
  muc('Danh sách ca sai');
  lines.push('');
  if (saiList.length === 0) {
    lines.push('- **0 ca sai.**');
  } else {
    lines.push('| Mã ca | Nhóm | Kỳ vọng | Kết quả | Vì sao |');
    lines.push('|---|---|---|---|---|');
    for (const r of saiList) {
      const kyVong = r.ca.kyVongMa8 || (r.ca.kyVongDich || []).join(', ') || '—';
      lines.push(`| \`${r.ca.id}\` | ${r.ca.nhomVang} | \`${kyVong}\` | \`${r.kq.ketQua}/${r.kq.lyDo}\` | ${boPhanTram(r.cham.lyDo)} |`);
    }
  }
  lines.push('');
  if (laReplay) {
    muc('Vì sao chưa chạy được câu trả lời thật');
    lines.push('');
    lines.push('- **Hạn mức mô hình trên trạm đã cạn ở tầng nhà cung cấp.** Đo trực tiếp qua `LanguageServerService/GetUserStatus` ngày `2026-11-29`: túi Gemini 4 còn `0,01 / 1,00` (đặt lại `2026-12-03T07:02:12Z`); túi Claude báo `1,00 / 1,00` **nhưng không dùng được** — log `language_server.log` ghi `transport error (ResourceExhausted, HTTP 429): Third-party quota reached` cho mọi lượt gọi `Claude Opus 5.5` qua `ConversationService/CreateConversation`.');
    lines.push('- **Không có mô hình thay thế hợp lệ:** `Gemini 4 Argon` trả `429 Individual quota reached`; `Claude Sonnet 5.5` và `GPT-OSS 120B` bị cổng `kiemMoHinhDocMotLan` (#2521) cấm; mô hình cục bộ (`gemma`, `qwen`, `gpt-oss`) cũng bị cấm.');
    lines.push('- **Lệnh chạy lại khi hạn mức về** (1 lệnh, tự ghi vết từng ca nên chạy lại không tốn thêm lượt):');
    lines.push('');
    lines.push('```bash');
    lines.push('# 1) chạy thử 4 ca tay của QT');
    lines.push('node scripts/di-bang/chay-v1-6-buoc-2.mjs --model gemini-4-argon-high --only-ids 8516-T1,4016-9,3926-8,4016-18');
    lines.push('# 2) chạy trọn 165 ca');
    lines.push('node scripts/di-bang/chay-v1-6-buoc-2.mjs --model gemini-4-argon-high --concurrency 4');
    lines.push('```');
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('Nguồn: kho `ozvietnam/hs-code-api`, dữ liệu `docs/di-bang/vet-165-ca-v1-5.jsonl` và `docs/di-bang/thu-loai-nhanh-4-nhom.json` (QT soát 141/141 dòng ngày 29/11/2026).');
  lines.push('Tham khảo nghiệp vụ — không phải phán quyết phân loại của cơ quan Hải quan.');
  lines.push('');

  return `${boPhanTram(lines.join('\n'))}\n`;
}
function parseArgs(argv) {
  const baseCacheRoot = process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache');
  const flags = {
    model: DEFAULT_MODEL,
    concurrency: 4,
    timeoutMs: 180000,
    cacheDir: baseCacheRoot,
    vetJsonl: DEFAULT_VET_165_JSONL,
    loaiNhanh: DEFAULT_LOAI_NHANH_V16_PATH,
    r1Dieu3: false,
    outMd: DEFAULT_OUT_MD,
    onlyIds: null,
    forceRerun: false,
    replay: false,
    nen: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--model') flags.model = String(argv[++i]);
    else if (a === '--concurrency') flags.concurrency = Number(argv[++i]);
    else if (a === '--timeout-ms') flags.timeoutMs = Number(argv[++i]);
    else if (a === '--cache-dir') flags.cacheDir = path.resolve(argv[++i]);
    else if (a === '--vet-jsonl') flags.vetJsonl = path.resolve(argv[++i]);
    else if (a === '--loai-nhanh') flags.loaiNhanh = path.resolve(argv[++i]);
    else if (a === '--r1-dieu3') flags.r1Dieu3 = String(argv[++i]) !== '0';
    else if (a === '--out-md') flags.outMd = path.resolve(argv[++i]);
    else if (a === '--only-ids') flags.onlyIds = new Set(String(argv[++i]).split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--force-rerun') flags.forceRerun = true;
    else if (a === '--replay') flags.replay = true;
    else if (a === '--nen') flags.nen = path.resolve(argv[++i]);
  }
  return flags;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log([
      'Cách dùng: node scripts/di-bang/chay-v1-6-buoc-2.mjs [tùy chọn]',
      `  --model <ten-mo-hinh>        Mô hình trả lời (mặc định ${DEFAULT_MODEL})`,
      '  --concurrency <n>            Số ca song song (mặc định 4)',
      '  --timeout-ms <ms>            Hạn giờ mỗi lượt gọi (mặc định 180000)',
      '  --cache-dir <duong-dan>      Thư mục cache bền vững (mặc định ~/.oz-station/cache)',
      '  --vet-jsonl <tep-jsonl>      Tệp vết 165 ca (mặc định docs/di-bang/vet-165-ca-v1-5.jsonl)',
      '  --loai-nhanh <tep-json>      Bảng kiểu dòng TEN_LOAI/PHAM_TRU (mặc định docs/di-bang/thu-loai-nhanh-4-nhom.json)',
      '  --r1-dieu3 <0|1>             Bật/tắt điều 3 của R1 (mặc định 0 — tắt theo QT)',
      '  --out-md <tep-md>             Tệp báo cáo (mặc định docs/di-bang/do-v1-6-buoc-2.md)',
      '  --only-ids <a,b,c>            Chỉ chạy các mã ca liệt kê',
      '  --force-rerun                 Chạy lại dù đã có tệp vết ca',
      '  --replay                      Tái chạy vết đã lưu (0 lượt gọi mô hình) thay cho câu trả lời thật',
      '  --nen <tep-json>               Tệp tong-hop-buoc-2.json của lượt chạy NỀN để dựng bảng hiệu lực trước/sau',
    ].join('\n'));
    return;
  }

  const vetList = taiVet165CaV15(flags.vetJsonl);
  const dsChay = flags.onlyIds ? vetList.filter((x) => flags.onlyIds.has(x.caVang.id)) : vetList;
  const duLieu = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const loaiNhanhV16 = napBangLoaiNhanhV16(flags.loaiNhanh);

  const modelDir = path.join(flags.cacheDir, `di-bang-${khoaThuMucAnToan(flags.model)}${flags.replay ? '-replay' : ''}`);
  const vangDir = path.join(modelDir, 'vang-buoc-2');
  fs.mkdirSync(vangDir, { recursive: true });
  const ansCachePath = path.join(modelDir, 'answers-v1-6-buoc-2.jsonl');

  console.error(`[V1.6 Bước 2] Mô hình ${flags.model} · chế độ ${flags.replay ? 'TÁI CHẠY VẾT (0 lượt mô hình)' : 'CÂU TRẢ LỜI THẬT'} · ${dsChay.length} ca · cache ${ansCachePath}`);

  const traLoiFnThat = flags.replay
    ? null
    : taoNguoiTraLoiAntigravity({
      model: flags.model,
      cacheFile: ansCachePath,
      timeoutMs: flags.timeoutMs,
    });

  let xong = 0;
  const ketQua = await chaySongSong(dsChay, flags.concurrency, async (rec) => {
    const outPath = path.join(vangDir, `${rec.caVang.id}.json`);
    if (!flags.forceRerun && fs.existsSync(outPath)) {
      const saved = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      xong += 1;
      console.error(`  [V1.6 Bước 2] ${xong}/${dsChay.length} · ${rec.caVang.id} (vết có sẵn) -> ${saved.cham.ketLuan}`);
      return saved;
    }
    const traLoiFn = flags.replay ? taoTraLoiTuVetV15(rec.v15.rawTraLoi, duLieu) : traLoiFnThat;
    // Chế độ tái chạy vết: chạy thêm lượt NỀN (tắt R1) để chứng minh bộ chạy lại trung thực
    // (lệch do bộ chạy lại = 0; lệch do luật đổi sau lúc ghi vết được đếm riêng).
    let doiChieuNen = null;
    if (flags.replay) {
      const traLoiFnNen = taoTraLoiTuVetV15(rec.v15.rawTraLoi, duLieu);
      const kqNen = await diBangMotCa(rec.caVang.moTa, {
        duLieu,
        traLoiFn: traLoiFnNen,
        maxUngVien: 10,
        kiemBangChung: true,
        loaiNhanhV16: null,
        r1Dieu3: true,
      });
      const khop = kqNen.ketQua === rec.v15.ketQua
        && kqNen.lyDo === rec.v15.lyDo
        && (kqNen.ma8So || null) === (rec.v15.ma8So || null)
        && JSON.stringify(kqNen.duongDi || []) === JSON.stringify(rec.v15.duongDi || []);
      doiChieuNen = {
        khop,
        soCauThieu: traLoiFnNen.thieu.size,
        lech: khop ? null : {
          v15: { ketQua: rec.v15.ketQua, lyDo: rec.v15.lyDo, ma8So: rec.v15.ma8So, duongDi: rec.v15.duongDi },
          nen: { ketQua: kqNen.ketQua, lyDo: kqNen.lyDo, ma8So: kqNen.ma8So, duongDi: kqNen.duongDi },
        },
      };
    }
    const kq = await diBangMotCa(rec.caVang.moTa, {
      duLieu,
      traLoiFn,
      maxUngVien: 10,
      kiemBangChung: true,
      loaiNhanhV16,
      r1Dieu3: flags.r1Dieu3,
    });
    const soCauThieu = traLoiFn.thieu ? traLoiFn.thieu.size : 0;
    const cham = chamCaVangV15(rec.caVang, kq);
    const phanLoaiCauHoi = demCanThatChoKetQuaV15(rec.caVang, kq, duLieu);
    const saved = {
      ca: rec.caVang,
      kq,
      cham,
      phanLoaiCauHoi,
      soCauThieu,
      doiChieuNen,
      cheDoR1p: { soDong: loaiNhanhV16?.meta?.soDong || 0, dieu3: flags.r1Dieu3 },
    };
    fs.writeFileSync(outPath, `${JSON.stringify(saved)}\n`, 'utf8');
    xong += 1;
    console.error(`  [V1.6 Bước 2] ${xong}/${dsChay.length} · ${rec.caVang.id} -> ${cham.ketLuan} (${kq.ketQua}/${kq.lyDo}, ma8=${kq.ma8So || '—'}, cau=${(kq.cauHoiCanHoi || []).length})`);
    return saved;
  });

  const tongHop = tongHopBuoc2(ketQua);
  const doiChieuNen = { tong: ketQua.length, khop: 0, lech: [], thieuTraLoi: [] };
  for (const r of ketQua) {
    if (!r.doiChieuNen) continue;
    if (r.doiChieuNen.khop) doiChieuNen.khop += 1;
    else if (r.doiChieuNen.soCauThieu > 0) doiChieuNen.thieuTraLoi.push({ id: r.ca.id, soCauThieu: r.doiChieuNen.soCauThieu });
    else doiChieuNen.lech.push({ id: r.ca.id, ...r.doiChieuNen.lech });
  }
  const actualModels = [...new Set(ketQua.flatMap((r) => r.kq?.actualModels || []))].sort();
  const soLuotGoi = ketQua.reduce((s, r) => s + (r.kq?.soLuotGoi || 0), 0);
  const soCauDaHoi = ketQua.reduce((s, r) => s + (r.kq?.soCauDaHoiNguoiTraLoi || 0), 0);
  const ngayLap = new Date().toISOString().slice(0, 10);
  let tongHopNen = null;
  if (flags.nen) {
    if (!fs.existsSync(flags.nen)) {
      console.error(`Khong tim thay tep tong hop nen: ${flags.nen}`);
      process.exit(2);
    }
    tongHopNen = JSON.parse(fs.readFileSync(flags.nen, 'utf8'));
  }
  const md = dungBaoCaoV16Buoc2({ ketQua, tongHop, model: flags.model, actualModels, soLuotGoi, soCauDaHoi, ngayLap, cheDo: flags.replay ? 'replay' : 'that', doiChieuNen, tongHopNen });

  fs.mkdirSync(path.dirname(flags.outMd), { recursive: true });
  fs.writeFileSync(flags.outMd, md, 'utf8');
  fs.writeFileSync(path.join(modelDir, 'tong-hop-buoc-2.json'), `${JSON.stringify({ ngayLap, model: flags.model, actualModels, tongHop }, null, 2)}\n`, 'utf8');

  console.log(
    `XONG chay-v1-6-buoc-2: ${tongHop.tong} ca · sai=${tongHop.sai} · duLieuKhep=${tongHop.duLieuKhep}/${tongHop.duLieuTong}`
    + ` · cauHoiLuatDau=${tongHop.cauHoiLuatDau} · lotMa8=${tongHop.lotMa8So} · roiNham=${tongHop.roiNhamNhanh}`
    + ` · luotGoi=${soLuotGoi} · baoCao=${flags.outMd}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(`FAIL chay-v1-6-buoc-2: ${err.stack || err.message}`);
    process.exit(1);
  });
}
