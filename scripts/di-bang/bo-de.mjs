#!/usr/bin/env node
// scripts/di-bang/bo-de.mjs — Bộ đề đo V1.0 cho M-83:
// 1. 181 ca vàng từ 4 nhóm 39.26 (37), 40.16 (38), 85.16 (65), 94.05 (41) — sạch 100% mã HS trong mô tả.
// 2. Câu hỏi thật của khách từ docs/so-tay-tra-sai/nguon-thuc-te/{39,40,85,94}.md — không giá, không số lượng, không tờ khai.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const G = require('../../lib/ho-so-ma/ghep.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Loại bỏ mọi mã HS / tên chương / nhóm / phần / id câu luật khỏi mô tả hàng
 * để người trả lời không bị rò đáp án, vẫn giữ nguyên thông số kỹ thuật và vật liệu/công dụng.
 */
export function lamSachMoTaKhongMaHs(raw) {
  let s = String(raw || '');
  // Thay mã nhóm xe Chương 87 bằng tên gọi thường trước khi xóa mã HS
  s = s
    .replace(/\b87\.02,\s*87\.03,\s*87\.04\s*(?:hoặc|và)\s*87\.05\b/gi, 'xe ô tô chở người, xe tải và xe chuyên dùng')
    .replace(/\b87\.02,\s*87\.03\s*(?:hoặc|và)\s*87\.04\b/gi, 'xe ô tô chở khách, xe con và xe tải')
    .replace(/\b87\.01\s*(?:đến|[-–])\s*87\.05\b/gi, 'xe ô tô có động cơ')
    .replace(/\bnhóm\s+87\.03\b/gi, 'xe ô tô con chở người')
    .replace(/\bxe\s+87\.03\b/gi, 'xe ô tô con chở người')
    .replace(/\b87\.03\b/g, 'xe ô tô con chở người')
    .replace(/\bnhóm\s+87\.05\b/gi, 'xe ô tô chuyên dùng như xe cần cẩu, xe cứu hỏa')
    .replace(/\bxe\s+87\.05\b/gi, 'xe ô tô chuyên dùng như xe cần cẩu, xe cứu hỏa')
    .replace(/\b87\.05\b/g, 'xe ô tô chuyên dùng như xe cần cẩu, xe cứu hỏa')
    .replace(/\bnhóm\s+39\.14\b/gi, 'polyme trao đổi ion')
    .replace(/\bpolyme thuộc nhóm\s+39\.14\b/gi, 'polyme trao đổi ion');

  // Xóa id câu luật và trích dẫn kiểu (nhom:9405:ct:4#1), (ct:30#1), (chuong:...)
  s = s.replace(/\(\s*(?:`?(?:nhom|sen|bieu|chuong|phan|pn|ct|gir):[^)]+`?)\s*\)/gi, ' ');
  s = s.replace(/\b(?:nhom|sen|bieu|chuong|phan|pn|gir):[0-9a-zA-Z:_#-]+/gi, ' ');

  // Xóa cụm ngoặc đơn chỉ chứa dẫn chiếu nhóm / phân nhóm / chương / phần
  s = s.replace(/\(\s*(?:thuộc\s+|xem\s+|ví dụ\s+)?(?:các\s+)?(?:nhóm|phân nhóm|chương|phần)[^)]*\)/gi, ' ');

  // Xóa cụm "thuộc nhóm XX.XX ...", "thuộc Chương XX", "vào nhóm XX.XX", "ở Chương XX"
  s = s.replace(/\b(?:được\s+phân\s+loại\s+vào|được\s+xếp\s+vào|xếp\s+vào|thuộc|vào|của|ở)\s+(?:các\s+)?(?:nhóm|phân nhóm)\s+\d{2}\.\d{2}(?:\.\d{2}(?:\.\d{2})?)?(?:\s*(?:,|hoặc|và|\/|[-–])\s*\d{2}\.\d{2}(?:\.\d{2})?)*(?:\s*\([^)]*\))?/gi, ' ');
  s = s.replace(/\b(?:được\s+phân\s+loại\s+vào|được\s+xếp\s+vào|xếp\s+vào|thuộc|vào|của|ở)\s+(?:các\s+)?(?:nhóm|phân nhóm)\s+\d{4,8}\b/gi, ' ');
  s = s.replace(/\b(?:được\s+phân\s+loại\s+vào|được\s+xếp\s+vào|xếp\s+vào|thuộc|vào|của|ở)\s+(?:Chương|Ch\.)\s*\d{1,2}\b/gi, ' ');
  s = s.replace(/\b(?:Chương|Ch\.)\s*\d{1,2}\b/gi, ' ');
  s = s.replace(/\bPhần\s+[IVXLC]+\b/g, ' ');
  s = s.replace(/\b(?:nhóm|phân nhóm)\s+\d{2}(?:\.\d{2})+(?:\s*(?:,|hoặc|và|\/|[-–])\s*\d{2}(?:\.\d{2})+)*\b/gi, ' ');
  s = s.replace(/\b(?:nhóm|phân nhóm)\s+\d{4,8}\b/gi, ' ');

  // Xóa mã HS đứng lẻ kiểu 85.16, 9405.42.40, 3926, 4016, 8516, 9405
  s = s.replace(/\b\d{2}\.\d{2}(?:\.\d{2}(?:\.\d{2})?)?\b/g, ' ');
  s = s.replace(/\b\d{4}\.\d{2}(?:\.\d{2})?\b/g, ' ');
  s = s.replace(/\b(?:3926|4016|8516|9405|3924|3925|3923|4008|4014|4017|4202|5910|6306|8403|8419|8420|8451|8484|8512|8513|8514|8539|8543|8545|9006|9018|9404|9503|9505|9602|9615)\d{0,4}\b/g, ' ');

  // Xóa số hiệu liệt kê đầu câu kiểu (1), (a), (ij), (g) và dấu ngoặc kép thừa ngoài cùng
  s = s.replace(/^\s*["“”'`]+|["“”'`]+\s*$/g, '');
  s = s.replace(/^\s*\((?:\d+|[a-z]{1,2})\)\s*/i, '');
  // Xóa ngoặc đơn rỗng sót lại sau khi xóa mã
  s = s.replace(/\(\s*[,;:\-–\s]*\)/g, ' ');
  s = s.replace(/\s+([,.;:!?])/g, '$1');
  s = s.replace(/\s{2,}/g, ' ').replace(/^[,;:\-–\s]+|[,;:\s]+$/g, '').trim();
  return s;
}

function docCauGocMap(gocRepo) {
  const cauMap = new Map();
  const cauDir = path.join(gocRepo, 'data', 'luat-goc', 'cau');
  if (!fs.existsSync(cauDir)) return cauMap;
  for (const f of fs.readdirSync(cauDir)) {
    if (!f.endsWith('.jsonl')) continue;
    const rows = G.docJsonl(path.join(cauDir, f));
    for (const r of rows) {
      if (r?.id && typeof r.chu === 'string') cauMap.set(r.id, r.chu);
    }
  }
  return cauMap;
}

function tachCotBangMarkdown(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
  if (cells.every((c) => /^:?-+:?$/.test(c))) return null;
  return cells;
}

function trichMa8TuChuoi(s) {
  const m = /\b(\d{4})\.?(\d{2})\.?(\d{2})\b/.exec(String(s || ''));
  return m ? `${m[1]}${m[2]}${m[3]}` : null;
}

function trichTatCaDich(s) {
  const out = [];
  const seen = new Set();
  for (const m of String(s || '').matchAll(/\b(\d{4}\.\d{2}\.\d{2}|\d{8}|\d{2}\.\d{2}|Chương\s+\d{1,2}|Phần\s+[IVXLC]+)\b/gi)) {
    const v = m[1].replace(/\s+/g, ' ');
    if (!seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}

// ============================================================================
// 1. Nhóm 39.26 (37 ca = 29 định tuyến + 8 loại ra)
// ============================================================================
function taiCaVang3926(gocRepo) {
  const md = fs.readFileSync(path.join(gocRepo, 'docs', 'mong', 'the', 'M-81-vang-3926.md'), 'utf8');
  const lines = md.split(/\r?\n/);
  const idxStart = lines.findIndex((l) => /^## \(e\) Ca thử/.test(l));
  const idxEnd = lines.findIndex((l, i) => i > idxStart && /^## \(f\)/.test(l));
  const sec = lines.slice(idxStart, idxEnd);

  const caList = [];
  let inExclusion = false;
  let exclIdx = 0;

  for (const line of sec) {
    if (/^\*\*Ca loại ra ngoài nhóm/.test(line.trim())) {
      inExclusion = true;
      continue;
    }
    const cols = tachCotBangMarkdown(line);
    if (!cols) continue;

    if (!inExclusion) {
      if (cols[0] === '#' || !/^\d+$/.test(cols[0])) continue;
      const soCa = cols[0];
      const trichGoc = cols[1].replace(/^["“]|["”]$/g, '');
      const nguonCau = cols[2].replace(/`/g, '').trim();
      const ganDk = cols[3];
      const ketQuaRaw = cols[4];
      const duKienQuyetDinh = cols[5];

      const isReNhanh = /RE_NHANH/.test(ketQuaRaw);
      const ma8 = isReNhanh ? null : trichMa8TuChuoi(ketQuaRaw);
      let moTaTho = trichGoc;

      // Giữ giả định tường minh cho ca chốt kèm giả định của bảng 3926
      const giaDinh = /\((?:chốt kèm )?giả định:?\s*([^)]+)\)/i.exec(ketQuaRaw);
      if (giaDinh && !isReNhanh) {
        moTaTho = `${moTaTho} (${giaDinh[1].trim()})`;
      }
      // Ca 27, 28, 2 trích gốc SEN rất ngắn -> ghép ngữ cảnh vật liệu/công dụng có ngay ở cột 4
      if (soCa === '27') moTaTho = `${moTaTho}, dùng để chứa ngũ cốc`;
      if (soCa === '28') moTaTho = `Vỏ viên nhộng loại làm thuốc làm từ gelatin đã làm cứng và hypromellose`;
      if (soCa === '2') moTaTho = `Miếng đệm vai hoặc miếng bảo vệ vai bằng plastic (shoulder pads or shields)`;
      if (soCa === '14') moTaTho = `${moTaTho}, bằng plastic (không bằng vật liệu dệt), trình bày riêng không kèm máy móc`;
      if (soCa === '23') moTaTho = `Móng tay nhân tạo bằng plastic, không phải đồ vệ sinh y tế hay dụng cụ bảo hộ công nghiệp`;

      const daCoNhua = /plastic|nhựa|silicon|pvc|polyme|gelatin/i.test(moTaTho);
      if (!daCoNhua) moTaTho = `${moTaTho}, bằng plastic (nhựa)`;

      caList.push({
        id: `3926-${soCa}`,
        nhomVang: '3926',
        nguonCau,
        trichGoc,
        moTa: lamSachMoTaKhongMaHs(moTaTho),
        kyVongLoai: isReNhanh ? 'RE_NHANH' : 'VE_DONG',
        kyVongMa8: ma8,
        kyVongDich: isReNhanh ? trichTatCaDich(ketQuaRaw) : (ma8 ? [ma8] : []),
        duKienQuyetDinh: duKienQuyetDinh === '—' ? ganDk : duKienQuyetDinh,
      });
    } else {
      if (cols[0] === 'Trích nguyên văn') continue;
      exclIdx += 1;
      const trichGoc = cols[0].replace(/^["“]|["”]$/g, '');
      const nguonCau = cols[1].replace(/`/g, '').trim();
      const dichRaw = cols[2];

      let moTaTho = trichGoc;
      if (exclIdx === 1) moTaTho = 'Dây đai băng truyền bằng plastic đi kèm theo các máy móc và thiết bị mà chúng được thiết kế';
      else if (exclIdx === 4) moTaTho = 'Vỏ viên nhộng làm thuốc được làm từ gelatin chưa được làm cứng';
      else if (exclIdx === 5) moTaTho = 'Đồ chơi trẻ em bằng plastic';
      else if (exclIdx === 6) moTaTho = 'Hộp hoặc valy đựng đồ nghề bằng plastic có tạo hình đặc biệt bên trong để đựng đồ nghề chuyên dụng';
      else if (exclIdx === 8) moTaTho = 'Sản phẩm bằng plastic đã in hoa văn, ký tự hoặc biểu tượng tranh ảnh mà không chỉ đơn thuần là phụ trợ cho công dụng chính của sản phẩm đó';
      else if (!/plastic|nhựa|gelatin|dệt/i.test(moTaTho)) moTaTho = `${moTaTho} bằng plastic`;

      caList.push({
        id: `3926-X${exclIdx}`,
        nhomVang: '3926',
        nguonCau,
        trichGoc,
        moTa: lamSachMoTaKhongMaHs(moTaTho),
        kyVongLoai: 'NGOAI_PHAM_VI',
        kyVongMa8: null,
        kyVongDich: trichTatCaDich(dichRaw),
        duKienQuyetDinh: dichRaw,
      });
    }
  }
  return caList;
}

// ============================================================================
// 2. Nhóm 40.16 (38 ca = 30 trong nhóm + 8 ngoài nhóm — đọc từ khối JSONL + bảng)
// ============================================================================
function taiCaVang4016(gocRepo) {
  const md = fs.readFileSync(path.join(gocRepo, 'docs', 'mong', 'the', 'M-81-vang-4016.md'), 'utf8');
  const lines = md.split(/\r?\n/);

  // Đọc bảng markdown dòng 309-354 để lấy ghi chú & kết quả đối chiếu
  const idxTableStart = lines.findIndex((l) => /^## \(e\) Ca thử/.test(l));
  const idxJsonlStart = lines.findIndex((l, i) => i > idxTableStart && /^```jsonl/.test(l.trim()));
  const idxJsonlEnd = lines.findIndex((l, i) => i > idxJsonlStart && /^```$/.test(l.trim()));

  const tableInfo = new Map();
  let lastTrich = '';
  for (const line of lines.slice(idxTableStart, idxJsonlStart)) {
    const cols = tachCotBangMarkdown(line);
    if (!cols || cols[0] === '#' || !/^\d+[ab]?$/.test(cols[0])) continue;
    const key = cols[0];
    let tr = cols[1].replace(/^["“]|["”]$/g, '');
    if (/^idem/i.test(tr)) tr = `${lastTrich} ${tr.slice(4).trim()}`.trim();
    else lastTrich = tr;
    tableInfo.set(key, {
      trichTable: tr,
      ketQua: cols[3] || '',
      duKien: cols[4] || cols[3] || '',
    });
  }

  // Giả định tường minh trên các ca chốt (VE_DONG) trong bảng 40.16 — KHÔNG gán dữ kiện thiếu cho ca RE_NHANH!
  const boSungTheoCa = {
    '1': 'Các mặt hàng bằng cao su lưu hóa xốp (không phải cao su cứng)',
    '2': 'Thảm trong nhà tắm bằng cao su lưu hóa (không phải cao su cứng), chưa rõ cao su xốp hay đặc',
    '3': 'Thảm trong nhà tắm bằng cao su lưu hóa không xốp (không phải cao su cứng), một tấm nguyên chiếc',
    '4': 'Tẩy bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '4b': 'Tẩy bằng cao su lưu hóa không xốp (không phải cao su cứng), không phải đầu tẩy gắn bút chì',
    '5': 'Miếng đệm, vòng đệm và miếng chèn khác bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '6': 'Đệm chống va cho tàu thuyền hoặc ụ tàu bằng cao su lưu hóa không xốp (không phải cao su cứng), có thể bơm phồng được',
    '7': 'Đệm chống va cho tàu thuyền hoặc ụ tàu bằng cao su lưu hóa xốp (không phải cao su cứng)',
    '8': 'Đệm, gối và nệm bơm hơi bằng cao su lưu hóa không xốp (không phải cao su cứng), không phải hàng vệ sinh y tế hay đồ cắm trại',
    '9': 'Đệm nước (water-mattresses) bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '10': 'Dải cao su lưu hóa không xốp (không phải cao su cứng), không phải bộ phận xe hay đồ gia công bề mặt cắt từ tấm',
    '11': 'Túi đựng thuốc lá bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '12': 'Túi đựng thuốc lá bằng cao su lưu hóa không xốp (không phải cao su cứng), không dùng cho mục đích kỹ thuật, không phải khăn trải bàn',
    '13': 'Vòng đệm cho lọ bằng cao su lưu hóa không xốp (không phải cao su cứng), không dùng cách điện tụ điện và không dùng cho xe cộ',
    '14': 'Rôto máy bơm và khuôn đúc bằng cao su lưu hóa không xốp (không phải cao su cứng), dùng cho máy móc thiết bị kỹ thuật',
    '15': 'Vòi nước, đầu vòi, van bằng cao su lưu hóa không xốp (không phải cao su cứng), dùng cho mục đích kỹ thuật',
    '16': 'Tấm chắn bùn bằng cao su lưu hóa không xốp (không phải cao su cứng) dùng cho xe đạp không gắn động cơ',
    '17': 'Khối bàn đạp bằng cao su lưu hóa không xốp (không phải cao su cứng) dùng cho xe đạp không gắn động cơ',
    '18': 'Bọc bàn đạp bằng cao su lưu hóa không xốp (không phải cao su cứng) dùng cho xe mô tô',
    '19': 'Cao su đặt trên khung gầm xe bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '20': 'Các miếng vá săm hình chữ nhật với mép bị cắt xiên bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '21': 'Búa có đầu bằng cao su lưu hóa không xốp (không phải cao su cứng)',
    '22': 'Tấm lót để đồ trên bàn bằng cao su lưu hóa không xốp (không phải cao su cứng), không dùng cho mục đích kỹ thuật',
    '23': 'Chân đế cao su cho chân đồ nội thất và các mặt hàng khác sử dụng trong gia đình bằng cao su lưu hóa không xốp (không phải cao su cứng), không dùng cho mục đích kỹ thuật',
    '24': 'Vòng cao su lưu hóa không xốp (không phải cao su cứng) cỡ nhỏ dùng để cách điện cho các chân tụ điện lắp trên tấm mạch in',
    '25': 'Cốt làm lốp (curing bladder) bằng cao su lưu hóa không xốp (không phải cao su cứng) đặt trong khuôn lốp dùng cho mục đích kỹ thuật, không phải sản phẩm bơm hơi sinh hoạt',
    '25a': 'Cốt làm lốp bằng cao su lưu hóa không xốp (không phải cao su cứng), đặt bên trong khuôn lốp và được bơm căng bằng nước hoặc hơi nóng dưới áp suất cao',
    '26': 'Phụ kiện bằng cao su lưu hóa không xốp (không phải cao su cứng) chỉ hỗ trợ thêm cho hoạt động của xe đạp không gắn động cơ, không phải tấm chắn bùn',
    '27': 'Viền cao su lưu hóa không xốp (không phải cao su cứng) quanh kính cửa dùng cho xe ô tô con chở người',
    '28': 'Viền cao su lưu hóa không xốp (không phải cao su cứng) quanh kính cửa dùng cho xe ô tô chuyên dùng như xe cần cẩu, xe cứu hỏa',
    '29': 'Đệm, gối và các loại nệm bằng cao su xốp',
    '30': 'Xuồng và bè cao su lưu hóa',
    '31': 'Dụng cụ cầm giữ chân không (vòng kẹp hút) bằng kim loại cơ bản gắn cao su',
    '32': 'Mũ tắm bằng cao su lưu hóa',
    '33': 'Sản phẩm bằng cao su cứng (ebonit)',
    '34': 'Thảm hình chữ nhật (kể cả hình vuông) cắt từ tấm hoặc tờ cao su lưu hóa và không được gia công thêm hơn mức gia công bề mặt',
    '35': 'Đồ dùng vệ sinh hoặc y tế (như túi chườm nóng, túi đá) hoặc nệm hơi cắm trại bằng vật liệu dệt tráng cao su',
    '36': 'Bộ các chủng loại đệm và gioăng bằng cao su kết hợp vật liệu khác nhau được đóng trong các túi hoặc bao tương tự',
  };

  const caList = [];
  for (const line of lines.slice(idxJsonlStart + 1, idxJsonlEnd)) {
    const t = line.trim();
    if (!t) continue;
    const obj = JSON.parse(t);
    const key = String(obj.ca);
    const tb = tableInfo.get(key);
    const isNgoai = Boolean(obj.ngoaiPhamVi) || obj.dich === 'NGOAI_PHAM_VI';
    const ma8 = (!isNgoai && typeof obj.dich === 'string' && obj.dich.startsWith('bieu:'))
      ? obj.dich.slice(5)
      : null;
    const kyVongLoai = isNgoai ? 'NGOAI_PHAM_VI' : (ma8 ? 'VE_DONG' : 'RE_NHANH');
    const moTaTho = boSungTheoCa[key] || tb?.trichTable || obj.trich;

    caList.push({
      id: `4016-${key}`,
      nhomVang: '4016',
      nguonCau: obj.nguon || '',
      trichGoc: obj.trich || '',
      moTa: lamSachMoTaKhongMaHs(moTaTho),
      kyVongLoai,
      kyVongMa8: ma8,
      kyVongDich: ma8 ? [ma8] : trichTatCaDich(tb?.ketQua || obj.ghiChu || ''),
      duKienQuyetDinh: obj.ghiChu || tb?.duKien || '',
    });
  }
  return caList;
}

// ============================================================================
// 3. Nhóm 85.16 (65 ca = 55 định tuyến T1..T54 gồm T26a/T26b + 10 loại ra X1..X9, T55)
// ============================================================================
function taiCaVang8516(gocRepo, cauMap) {
  const md = fs.readFileSync(path.join(gocRepo, 'docs', 'mong', 'the', 'M-81-vang-8516.md'), 'utf8');
  const lines = md.split(/\r?\n/);

  // Mô tả rõ ràng, sạch mã HS cho các ca bị gộp hoặc cần phân biệt cặp trong bảng e1/e2
  const moTaRieng8516 = {
    T1: 'Thiết bị điện đun nước nóng tức thời, làm nóng nước ngay khi nước chảy qua',
    T2: 'Thiết bị điện đun nước nóng có dự trữ, bình cách nhiệt có bộ phận làm nóng nhúng bên trong',
    T3: 'Hệ thống kép làm nóng nước bằng điện hoặc nối với hệ thống đun nhiên liệu',
    T4: 'Nồi đun nước nóng bằng điện cực dùng điện',
    T5: 'Thiết bị điện đun nước kiểu nhúng cầm tay không gắn cố định, dùng nhúng trực tiếp trong thùng, nồi, ly',
    T6: 'Thiết bị điện đun nóng kiểu nhúng gắn cố định trong thùng chứa, thiết kế chỉ để đun nước hoặc dùng trong gia đình',
    T7: 'Thiết bị điện để đun nước',
    T8: 'Bình thủy điện dùng trong gia đình để cấp nước uống nóng và nước thường từ bình chứa, cấp nước bằng trọng lực qua 02 van cơ khí, không có bơm',
    T9: 'Thiết bị điện sưởi không gian loại giữ nhiệt: gia nhiệt cho gạch hoặc chất lỏng và giải phóng nhiệt dần khi cần',
    T10: 'Quạt sưởi điện hoặc máy sưởi bức xạ điện dùng sưởi không gian, không phải loại giữ nhiệt',
    T11: 'Thiết bị sưởi bức xạ điện kiểu dầu tuần hoàn rồi bức xạ nhiệt ra ngoài, không phải loại tích trữ nhiệt để giải phóng khi cần',
    T12: 'Máy sưởi điện đối lưu dùng làm nóng không gian, không phải loại giữ nhiệt',
    T13: 'Tấm làm nóng bằng điện gắn trần hoặc gắn tường dùng bức xạ hồng ngoại sưởi không gian, không phải loại giữ nhiệt',
    T14: 'Thiết bị làm nóng không gian bằng điện dùng cho ô tô, xe lửa hoặc phương tiện bay, không phải loại giữ nhiệt',
    T15: 'Thiết bị làm nóng đường hoặc làm nóng đất bằng điện, không phải loại giữ nhiệt',
    T16: 'Thiết bị làm nóng động cơ bằng điện đặt dưới gầm xe, không phải loại giữ nhiệt',
    T17: 'Thiết bị điện làm nóng không gian có gắn quạt gió',
    T18: 'Lò sưởi điện',
    T19: 'Máy sấy khô tóc dùng điện, kể cả loại chụp đầu',
    T20: 'Thiết bị điện cuộn tóc, uốn tóc cố định (không phải máy sấy khô tóc)',
    T21: 'Thiết bị điện làm nóng kiểu kẹp uốn tóc (không phải máy sấy khô tóc)',
    T22: 'Máy làm khô tay dùng điện',
    T23: 'Kẹp uốn tóc, cuộn uốn tóc chạy bằng điện (không phải máy sấy khô tóc)',
    T24: 'Bàn là điện dùng trong gia đình hoặc tiệm may',
    T25: 'Bàn là điện không dây gồm miếng sắt bàn là và giá đặt có nối điện, không nối ống hơi từ nồi hơi công nghiệp',
    T26a: 'Bàn là hơi nước dùng điện có gắn bình chứa nước liền trên thân, không nối ống hơi từ hệ thống nồi hơi công nghiệp',
    T26b: 'Bàn là hơi nước dùng điện được thiết kế để nối với ống cấp hơi nước từ bên ngoài',
    T27: 'Lò vi sóng dùng điện trong gia đình',
    T28: 'Lò nướng điện, đĩa nấu điện, vòng đun sôi điện, vỉ quay và vỉ nướng điện dùng trong gia đình, không phải nồi nấu cơm',
    T29: 'Nồi nấu dùng điện trong gia đình',
    T30: 'Máy pha chè hoặc pha cà phê bằng điện dùng trong gia đình, kể cả bình pha cà phê điện',
    T31: 'Lò nướng bánh mì bằng điện dùng trong gia đình, kể cả loại nướng khoai tây',
    T32: 'Ấm đun nước bằng điện dùng trong gia đình',
    T33: 'Chảo điện, nồi hơi điện hoặc bình ủ làm nóng sữa và súp dùng trong gia đình (không phải lò nướng, nồi nấu cơm, máy pha cà phê hay ấm)',
    T34: 'Máy làm bánh crep bằng điện dùng trong gia đình',
    T35: 'Máy làm bánh quế (waffle) bằng điện dùng trong gia đình',
    T36: 'Thiết bị điện sấy đĩa và hâm nóng thức ăn dùng trong gia đình',
    T37: 'Chảo rán và chảo chiên ngập dầu bằng điện dùng trong gia đình',
    T38: 'Máy rang cà phê bằng điện dùng trong gia đình',
    T39: 'Bình hâm sữa / chai gia nhiệt bằng điện dùng trong gia đình',
    T40: 'Máy làm sữa chua và pho mát bằng điện dùng trong gia đình',
    T41: 'Thiết bị điện khử trùng bình sữa / đồ dùng trước bảo quản dùng trong gia đình',
    T42: 'Máy làm bắp rang bơ bằng điện dùng trong gia đình',
    T43: 'Máy sấy khô mặt bằng điện dùng trong gia đình',
    T44: 'Máy xông hơi mặt bằng điện dùng trong gia đình',
    T45: 'Giá treo làm nóng khăn bằng điện dùng trong gia đình',
    T46: 'Thiết bị điện làm nóng giường (không phải chăn sưởi hay đệm giường) dùng trong gia đình',
    T47: 'Thiết bị điện làm nóng nước hoa, xông hương hoặc khuếch tán thuốc diệt côn trùng dùng trong gia đình',
    T48: 'Nồi hơi rửa không cơ khí bằng điện dùng trong gia đình',
    T49: 'Điện trở đốt nóng bằng điện dạng thỏi, thanh, tấm hoặc đoạn dây xoắn (không bằng cacbon, chưa lắp với bộ phận khác)',
    T50: 'Dây điện trở đốt nóng bằng điện đã gắn trên đế hoặc lõi cách điện (không bằng cacbon)',
    T51: 'Tấm đế kim loại dùng cho bàn là điện, có điện trở đốt nóng đã lắp ghép sẵn với bộ phận khác của bàn là',
    T52: 'Tấm đun điện (bộ phận làm nóng) dùng cho nồi cơm điện gia dụng',
    T53: 'Điện trở đốt nóng bằng điện là bộ phận của máy (không bằng cacbon)',
    T54: 'Điện trở đốt nóng bằng điện có vỏ bọc cách điện gồm dây hợp kim quấn quanh lõi sợi thủy tinh (không bằng cacbon)',
    X1: 'Chăn sưởi điện, đệm giường sưởi điện, quần áo hoặc giày dép làm ấm bằng điện',
    X2: 'Điện trở đốt nóng bằng điện làm từ cacbon',
    X3: 'Lò vi sóng công nghiệp hoặc lò nướng vi sóng chuyên dụng cho nhà hàng, không dùng trong gia đình',
    X4: 'Nồi đun nước nóng cho hệ thống sưởi trung tâm dùng điện',
    X5: 'Thiết bị đun nóng kiểu nhúng gắn cố định trong thùng công nghiệp, không phải chỉ để đun nước và không dùng trong gia đình',
    X6: 'Thiết bị điện gạt nước và chống sương mù, làm tan tuyết lắp trên kính chắn gió của xe ô tô',
    X7: 'Máy cán là, máy là quần áo hoặc máy ép là công nghiệp dùng trong tiệm giặt là',
    X8: 'Đồ nội thất (như bàn, tủ, ghế) có gắn thiết bị nhiệt điện',
    X9: 'Máy pha cà phê công nghiệp tại quầy hàng hoặc chảo rán điện cửa hàng không thường dùng trong gia đình',
    T55: 'Cuộn dây hợp kim làm điện trở chưa gắn với bộ phận nào, chưa cắt theo chiều dài và chưa xoắn định hình',
  };

  // Đích pháp lý ngoài nhóm 85.16 theo bảng e2 của M-81-vang-8516.md (để chấm đúng khi máy rẽ thẳng sang nhóm đích cùng 4 chương, vd 85.45/85.14/85.12/Ch.94)
  const dichNgoai8516 = {
    X2: ['85.45'],
    X3: ['85.14'],
    X4: ['84.03'],
    X5: ['84.19'],
    X6: ['85.12'],
    X7: ['84.20', '84.51'],
    X8: ['Chương 94'],
    X9: ['84.19'],
  };

  const idxC = lines.findIndex((l) => /^## Phụ lục C\./.test(l));
  const idxJsonlStart = lines.findIndex((l, i) => i > idxC && /^```jsonl/.test(l.trim()));
  const idxJsonlEnd = lines.findIndex((l, i) => i > idxJsonlStart && /^```$/.test(l.trim()));

  const caList = [];
  for (const line of lines.slice(idxJsonlStart + 1, idxJsonlEnd)) {
    const t = line.trim();
    if (!t) continue;
    const obj = JSON.parse(t);
    const ma = String(obj.ma);
    const idCau = String(obj.trich || '');
    const trichGoc = cauMap.get(idCau) || idCau;
    const isNgoai = Boolean(obj.ngoaiPhamVi) || obj.dich === 'NGOAI_PHAM_VI';
    const ma8 = (!isNgoai && typeof obj.dich === 'string' && obj.dich.startsWith('bieu:'))
      ? obj.dich.slice(5)
      : null;
    const kyVongLoai = isNgoai ? 'NGOAI_PHAM_VI' : (ma8 ? 'VE_DONG' : 'RE_NHANH');
    const moTaTho = moTaRieng8516[ma] || trichGoc;

    caList.push({
      id: `8516-${ma}`,
      nhomVang: '8516',
      nguonCau: idCau,
      trichGoc,
      moTa: lamSachMoTaKhongMaHs(moTaTho),
      kyVongLoai,
      kyVongMa8: ma8,
      kyVongDich: ma8 ? [ma8] : (dichNgoai8516[ma] || []),
      duKienQuyetDinh: Array.isArray(obj.duKien) ? obj.duKien.join(', ') : '',
    });
  }
  return caList;
}

// ============================================================================
// 4. Nhóm 94.05 (41 ca = 29 định tuyến A1..A29 + 12 loại ra N1..N12)
// ============================================================================
function taiCaVang9405(gocRepo) {
  const md = fs.readFileSync(path.join(gocRepo, 'docs', 'mong', 'the', 'M-81-vang-9405.md'), 'utf8');
  const lines = md.split(/\r?\n/);
  const idxStart = lines.findIndex((l) => /^### e1\./.test(l));
  const idxEnd = lines.findIndex((l, i) => i > idxStart && /^### e2\./.test(l));

  const caList = [];
  for (const line of lines.slice(idxStart, idxEnd)) {
    const cols = tachCotBangMarkdown(line);
    if (!cols || cols[0] === '#' || !/^[AN]\d+$/.test(cols[0])) continue;
    const ma = cols[0];
    const viDuRaw = cols[1];
    const ketLuanRaw = cols[2].replace(/\*/g, '').trim();
    const dichRaw = cols[3];
    const duKienRaw = cols[4];

    const mCau = /\(`([^`]+)`\)/.exec(viDuRaw);
    const nguonCau = mCau ? mCau[1] : '';
    let moTaTho = viDuRaw.replace(/\(`[^`]+`\)/g, '').trim();
    if (ma === 'A28') moTaTho = 'Chụp đèn bằng vật liệu dệt';
    if (ma === 'A29') moTaTho = 'Đèn chiếu sáng không xác định rõ ràng là dùng trong y tế hoặc phẫu thuật';
    if (ma === 'N12') moTaTho = 'Đèn pha ô tô dạng khối kín (đèn chùm hàn kín - sealed beam lamp unit)';

    let kyVongLoai = 'RE_NHANH';
    let ma8 = null;
    if (/NGOAI_PHAM_VI/.test(ketLuanRaw)) {
      kyVongLoai = 'NGOAI_PHAM_VI';
    } else if (/VE_DONG/.test(ketLuanRaw)) {
      kyVongLoai = 'VE_DONG';
      ma8 = trichMa8TuChuoi(ketLuanRaw) || trichMa8TuChuoi(dichRaw);
    }

    caList.push({
      id: `9405-${ma}`,
      nhomVang: '9405',
      nguonCau,
      trichGoc: viDuRaw,
      moTa: lamSachMoTaKhongMaHs(moTaTho),
      kyVongLoai,
      kyVongMa8: ma8,
      kyVongDich: ma8 ? [ma8] : trichTatCaDich(dichRaw),
      duKienQuyetDinh: duKienRaw,
    });
  }
  return caList;
}

export function taiBoDeVang(gocRepo = REPO_ROOT) {
  const cauMap = docCauGocMap(gocRepo);
  return [
    ...taiCaVang3926(gocRepo),
    ...taiCaVang4016(gocRepo),
    ...taiCaVang8516(gocRepo, cauMap),
    ...taiCaVang9405(gocRepo),
  ];
}

// ============================================================================
// 5. Bộ đề 2 — Câu hỏi thật của khách (docs/so-tay-tra-sai/nguon-thuc-te/{39,40,85,94}.md)
// ============================================================================

function tachMoTaTuDongKhach(textAfterColon) {
  const s = String(textAfterColon || '').trim();
  if (!s) return [];
  const ketQua = [];

  // Ưu tiên lấy chuỗi trong ngoặc kép "..." hoặc backtick `...`
  const mQuoted = [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean);
  if (mQuoted.length > 0) {
    // Bỏ phần ghi chú nếu chỉ trích 1 biến thể lặp? Giữ tất cả biến thể đặt trong dấu ngoặc kép (khử trùng ở tầng trên)
    for (const q of mQuoted) {
      if (q.length >= 3 && !/^chưa rõ$/i.test(q)) ketQua.push(q);
    }
    return ketQua;
  }

  const mBacktick = [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean);
  if (mBacktick.length > 0) {
    for (const q of mBacktick) {
      if (q.length >= 3 && !/^(?:phan_loai|bao_loi|gui_phan_hoi|\d{2,4}(?:\.\d{2}){1,2}|\d{4,8})/.test(q)) {
        ketQua.push(q);
      }
    }
    if (ketQua.length > 0) return ketQua;
  }

  // Fallback: bỏ phần thống kê trong ngoặc đơn cuối dòng
  const cleaned = s.replace(/\s*\(\d+\s*lượt[^)]*\)\.?$/i, '').trim();
  if (cleaned.length >= 3) ketQua.push(cleaned);
  return ketQua;
}

function trichMaHsTuChuoiHeCu(s) {
  const out = [];
  const seen = new Set();
  for (const m of String(s || '').matchAll(/\b(\d{8}|\d{6}|\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2})\b/g)) {
    const clean = m[1].replace(/\./g, '');
    if ((clean.length === 4 || clean.length === 6 || clean.length === 8) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function taiBoDeKhachThat(gocRepo = REPO_ROOT) {
  const dir = path.join(gocRepo, 'docs', 'so-tay-tra-sai', 'nguon-thuc-te');
  const chuongs = ['39', '40', '85', '94'];
  const rawEntries = [];

  for (const ch of chuongs) {
    const fp = path.join(dir, `${ch}.md`);
    if (!fs.existsSync(fp)) continue;
    const lines = fs.readFileSync(fp, 'utf8').split(/\r?\n/);

    // Tách theo mục ### Ca XX.YY-NN — ...
    const blocks = [];
    let cur = null;
    for (const line of lines) {
      const mH = /^###\s+Ca\s+([0-9.]+-\d+)\s*[—–-]\s*(.+)$/.exec(line.trim());
      if (mH) {
        if (cur) blocks.push(cur);
        cur = { maCa: mH[1], tieuDe: mH[2].trim(), lines: [] };
      } else if (cur) {
        if (/^##\s+/.test(line.trim())) {
          blocks.push(cur);
          cur = null;
        } else {
          cur.lines.push(line);
        }
      }
    }
    if (cur) blocks.push(cur);

    for (const b of blocks) {
      const nhomTaiLieu = b.maCa.split('-')[0].replace(/\./g, '').slice(0, 4);
      const moTaList = [];
      let maHeCuLines = [];
      let coBaoLoiLines = [];
      let maDungLines = [];
      let mode = null;

      for (const line of b.lines) {
        const trimmed = line.trim();
        if (/^-\s+\*\*Cách khách tả hàng/.test(trimmed)) {
          mode = 'MOTA';
          const after = trimmed.replace(/^-\s+\*\*Cách khách tả hàng[^:]*:\*\*\s*/, '');
          for (const q of tachMoTaTuDongKhach(after)) moTaList.push(q);
          continue;
        }
        if (/^-\s+\*\*Mã hệ trả/.test(trimmed)) {
          mode = 'HECU';
          const after = trimmed.replace(/^-\s+\*\*Mã hệ trả[^:]*:\*\*\s*/, '');
          if (after) maHeCuLines.push(after);
          continue;
        }
        if (/^-\s+\*\*Có báo lỗi/.test(trimmed)) {
          mode = 'BAOLOI';
          const after = trimmed.replace(/^-\s+\*\*Có báo lỗi[^:]*:\*\*\s*/, '');
          if (after) coBaoLoiLines.push(after);
          continue;
        }
        if (/^-\s+\*\*Mã đúng/.test(trimmed)) {
          mode = 'MADUNG';
          const after = trimmed.replace(/^-\s+\*\*Mã đúng[^:]*:\*\*\s*/, '');
          if (after) maDungLines.push(after);
          continue;
        }
        if (/^-\s+\*\*/.test(trimmed)) {
          mode = null;
          continue;
        }

        if (mode === 'MOTA' && trimmed) {
          const mItem = /^(?:\d+\.|-)\s+(.+)$/.exec(trimmed);
          if (mItem) {
            const sub = tachMoTaTuDongKhach(mItem[1]);
            for (const q of sub) moTaList.push(q);
          }
        } else if (mode === 'HECU' && trimmed) {
          maHeCuLines.push(trimmed);
        } else if (mode === 'BAOLOI' && trimmed) {
          coBaoLoiLines.push(trimmed);
        } else if (mode === 'MADUNG' && trimmed) {
          maDungLines.push(trimmed);
        }
      }

      const maHeCu = maHeCuLines.join(' ').trim();
      const maHeCuCacMa = trichMaHsTuChuoiHeCu(maHeCu);
      const coBaoLoi = coBaoLoiLines.join(' ').trim();
      const maDungThamKhao = maDungLines.join(' ').trim();

      moTaList.forEach((moTa, idx) => {
        const cleanMoTa = moTa.replace(/\s+/g, ' ').trim();
        if (!cleanMoTa) return;
        rawEntries.push({
          id: moTaList.length > 1 ? `KH-${ch}-${b.maCa}#${idx + 1}` : `KH-${ch}-${b.maCa}`,
          chuongGoc: ch,
          chuongLienQuan: [ch],
          nhomTaiLieu,
          maCa: b.maCa,
          moTa: cleanMoTa,
          maHeCu,
          maHeCuCacMa,
          maDungThamKhao,
          coBaoLoi,
        });
      });
    }
  }

  // Khử trùng lặp theo mô tả chuẩn hóa, gom chuongLienQuan
  const byNorm = new Map();
  const deduped = [];
  for (const e of rawEntries) {
    const key = e.moTa.toLowerCase().replace(/\s+/g, ' ').trim();
    if (byNorm.has(key)) {
      const ex = byNorm.get(key);
      if (!ex.chuongLienQuan.includes(e.chuongGoc)) ex.chuongLienQuan.push(e.chuongGoc);
    } else {
      byNorm.set(key, e);
      deduped.push(e);
    }
  }
  return deduped;
}
