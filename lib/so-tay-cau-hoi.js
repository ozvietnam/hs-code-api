// lib/so-tay-cau-hoi.js — LÕI TẤT ĐỊNH sinh câu hỏi phân loại từ SỔ TAY THẬT (data/so-tay/<nhóm4số>.json).
//
// Tách NGUYÊN VĂN từ api/so-tay-questions.js (không đổi một phép tính nào) để hai nơi dùng CHUNG một lõi:
//   · POST /api/so-tay-questions (bước "Oz rà soát" của Cổng OZ / ERP) — hợp đồng trả về y như trước;
//   · lib/hoi-theo-so-tay.js (công tắc HS_HOI_THEO_SO_TAY) — dựng lại câu hỏi gửi khách của /api/classify theo sổ.
// KHÔNG gọi LLM, KHÔNG engine-loop, KHÔNG phụ thuộc cờ HS_SO_TAY: chỉ đọc sổ tay tĩnh đã kiểm nguồn + máy chốt dòng
// 8 số (lib/so-tay-gates.js) + danh mục trường khai (lib/declaration-fields.js).

const { loadSoTay, soTayGates, chotDong8, tacDongThueDong8, chatLieuTrong, MATERIALS, khoaCuaFact, danhGiaDong } = require('./so-tay-gates');
const { missingStructured } = require('./declaration-fields');
const { taxData } = require('./data');
const hsTree = require('./hs-tree');
const confusionPairs = require('./confusion-pairs');
const { laTruCuaChuGiai, laDkTenNhom, boMucCaNhom } = require('./mon-bi-tru');

// Nhãn tiếng Việt thân thiện cho từng đại lượng máy (khớp LOAI_GIA_TRI trong lib/so-tay-gates.js).
const FACT_LABELS = {
  duong_kinh: 'Đường kính',
  chieu_rong: 'Chiều rộng',
  chieu_dai: 'Chiều dài',
  chieu_cao: 'Chiều cao',
  be_day: 'Độ dày',
  khoi_luong: 'Khối lượng',
  trong_luong: 'Trọng lượng',
  cong_suat: 'Công suất',
  dien_ap: 'Điện áp',
  dong_dien: 'Dòng điện',
  dung_tich: 'Dung tích',
  ham_luong: 'Hàm lượng',
  ap_suat: 'Áp suất',
};
// Phương án chất liệu lấy từ chính bảng vật liệu máy đọc được (lib/so-tay-gates.js#MATERIALS).
const MATERIAL_OPTIONS = MATERIALS.map(([ten]) => ten);

const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const hasVal = (v) => v != null && String(v).trim() !== '';
const RE_TU_VI_DU_CHUNG = /(?<![\p{L}\p{M}\p{N}])(?:ví\s+dụ|vd|ghi\s+rõ)(?![\p{L}\p{M}\p{N}])/iu;

/**
 * Gọt ngoặc ví dụ chung nằm ở cuối câu hỏi (trước dấu `?` nếu có) theo thời gian tuyến tính O(N)
 * để tránh ReDoS và giữ nguyên chữ viết tắt kết thúc bằng "vd" như `(DVD hoặc CD)` / `(PVD hoặc CVD)`.
 */
function gotNgoacViDuChung(cau) {
  const raw = String(cau || '').trim();
  if (!raw) return '';
  const coHoiCham = raw.endsWith('?');
  const than = (coHoiCham ? raw.slice(0, -1) : raw).trimEnd();
  if (!than.endsWith(')')) return raw;
  const open = than.lastIndexOf('(');
  if (open < 0) return raw;
  const inner = than.slice(open + 1, -1);
  if (inner.includes('(') || inner.includes(')')) return raw;
  if (!RE_TU_VI_DU_CHUNG.test(inner)) return raw;
  const truoc = than.slice(0, open).trimEnd();
  if (!truoc) return raw;
  return coHoiCham ? `${truoc}?` : truoc;
}

/**
 * Lời hỏi cho KHÁCH của một cổng sổ tay. `challenge.questionVi` viết cho mô hình giải trình ở vòng 2 ("nêu đặc điểm (trích
 * nguyên văn hồ sơ)", "nêu bằng chứng") nên giữ nguyên ở đó; khách chỉ bấm Có / Không / Chưa rõ, vì vậy câu ở đây luôn là câu
 * có–không, nói rõ trả lời nào dẫn tới nhóm / dòng nào. Cổng hoặc khuôn câu lạ → trả nguyên câu cũ (không tự chế).
 */
function cauHoiChoKhach(c) {
  const cu = String(c?.questionVi || '');
  const h4 = String(c?.h4 || '').replace(/\D/g, '');
  const nhom = h4.length === 4 ? `nhóm ${h4.slice(0, 2)}.${h4.slice(2)}` : 'nhóm đang xét';
  if (c?.gate === 'SO_TAY_LOAI_TRU') {
    const m = cu.match(/^Hàng có thuộc diện "([\s\S]+)" không\? Nếu có → (nhóm [^;]+); nếu không →/u);
    return m ? `Hàng có phải là "${m[1]}" không? (Có → ${m[2]}; Không → vẫn xét ${nhom}.)` : cu;
  }
  if (c?.gate === 'SO_TAY_NGUONG') {
    const m = cu.match(/^Hồ sơ ghi (.+?) — trái ngưỡng ([<>]=?) (\S+) của/u);
    const CHU = { '<=': 'không quá', '<': 'dưới', '>=': 'từ', '>': 'trên' };
    const ngoai = String(c.reasonVi || '').match(/\(ngoại lệ không giới hạn: (.+)\)\.$/u)?.[1];
    if (!m) return cu;
    return `Thông số hàng là ${m[1]}, trong khi ${nhom} yêu cầu ${CHU[m[2]]} ${m[3]}. ${ngoai ? `Hàng có thuộc trường hợp ngoại lệ "${ngoai}" không?` : 'Hàng có thuộc trường hợp ngoại lệ của nhóm này không?'} (Có → vẫn xét ${nhom}; Không → xét nhóm khác.)`;
  }
  if (c?.gate === 'SO_TAY_BO_PHAN') {
    let m = cu.match(/^Hàng là bộ phận rời hay máy\/hàng hoàn chỉnh\? Nếu là bộ phận → (xét dòng [0-9, ]*[0-9])/u);
    if (m) return `Hàng có phải là bộ phận rời (không phải hàng hoàn chỉnh) không? (Có → ${m[1]}; Không → vẫn xét hàng hoàn chỉnh.)`;
    m = cu.match(/^Hàng là thiết bị hoàn chỉnh hay bộ phận rời\? Nếu hoàn chỉnh → (xét \d+); .* thì giữ (\d+) /u);
    if (m) return `Hàng có phải là thiết bị hoàn chỉnh (không phải bộ phận, phụ tùng rời) không? (Có → ${m[1]}; Không → giữ ${m[2]}.)`;
    return cu;
  }
  return cu;
}

/**
 * Câu hỏi tất định cho mã `code` (4–8 chữ số, ĐÃ chuẩn hoá chỉ còn chữ số).
 * @param {{code: string, productText?: string, facts?: object}} p
 * @returns {{coSoTay: boolean, nhom: string, nguonSoTay?: string, questions: object[]}}
 */
function cauHoiSoTay({ code, productText = '', facts = {} } = {}) {
  const h4 = String(code || '').slice(0, 4);
  const s = loadSoTay(h4);
  if (!s) {
    // Nhóm chưa có sổ tay → bên gọi tự fallback (portal: /api/declaration-fields). KHÔNG ném lỗi.
    return { coSoTay: false, nhom: h4, questions: [] };
  }

  const questions = [];
  const seen = new Set();
  const add = (q) => { if (q && q.key && !seen.has(q.key)) { seen.add(q.key); questions.push(q); } };

  // 1) ĐẶC ĐIỂM QUYẾT ĐỊNH để chốt đuôi 8 số (máy chốt tất định — chotDong8).
  //    Chỉ khi THIEU_SO_LIEU: máy đã đọc hết số/vật liệu có trong productText rồi,
  //    phần CÒN THIẾU mới hỏi (tự lọc fact đã suy ra được từ mô tả).
  if (code.length >= 6) {
    const cd = chotDong8({ hs: code, productText });
    if (cd && cd.ketQua === 'THIEU_SO_LIEU' && Array.isArray(cd.missingFacts)) {
      const coMoTaDong8 = String(productText || '').trim() !== '';
      const nguon = cd.traNguon && cd.traNguon[0] ? cd.traNguon[0] : null;
      for (const mf of cd.missingFacts) {
        if (coMoTaDong8 && mf.khongTatDinh) continue;
        const fact = String(mf.fact || '').trim();
        if (!fact) continue;
        // Tiền thuế treo trên câu trả lời (chênh MFN giữa các dòng 8 số mà đặc điểm này quyết định) — #411.
        const thue = tacDongThueDong8({ hs: code, fact });
        if (fact === 'chat_lieu' || fact === 'vat_lieu') {
          add({ key: 'chat_lieu', questionVi: 'Vật liệu chính của hàng là gì?', type: 'choice', options: MATERIAL_OPTIONS, required: true, loai: 'DONG_BIEU', tacDongThue: thue, nguon: nguon && nguon.nguon, trich: nguon && nguon.trich });
          continue;
        }
        // #OZV-723: fact khoá mới (tu-vung@2, vd `duongKinh`) tra ngược anh-xa-cu về nhãn của khoá cũ —
        // vẫn sinh câu number thân thiện, `key` giữ nguyên fact gốc để truy vết về điều kiện trong sổ tay.
        const label = FACT_LABELS[khoaCuaFact(fact) || fact];
        if (label) {
          add({ key: fact, questionVi: `${label}${mf.donVi ? ` (${mf.donVi})` : ''}?`, type: 'number', unit: mf.donVi || undefined, required: true, loai: 'DONG_BIEU', tacDongThue: thue, nguon: nguon && nguon.nguon, trich: nguon && nguon.trich });
        } else {
          // #2700 H-1: câu hỏi tiếng Việt sạch (bỏ ví dụ chung lạc nhóm tuyến tính O(N)) hoặc nhãn từ vựng, không lộ tên biến camelCase.
          const canThoa = String(mf.canThoa || '').trim();
          const cauGoc = gotNgoacViDuChung(mf.cauHoi);
          let questionVi = '';
          if (cauGoc) {
            const daCo = !canThoa || cauGoc.toLowerCase().includes(canThoa.toLowerCase());
            questionVi = daCo ? cauGoc : `${cauGoc} (điều kiện: ${canThoa})`;
          } else {
            let nhan = '';
            try { nhan = String(require('./tu-vung').layKhoa(fact)?.nhanVi || '').trim(); } catch { nhan = ''; }
            if (!nhan) {
              nhan = fact.includes('_')
                ? fact.replace(/_/g, ' ')
                : fact.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
            }
            questionVi = `Cần xác định ${nhan}${canThoa ? ` (điều kiện: ${canThoa})` : ''} để chốt mã.`;
          }
          add({ key: fact, questionVi, type: 'choice', required: true, askStaff: true, loai: 'DONG_BIEU', tacDongThue: thue, nguon: nguon && nguon.nguon, trich: nguon && nguon.trich });
        }
      }
    }
  }

  // 2) Cổng sổ tay (loại trừ / ngưỡng / bộ phận / dòng "Loại khác") — máy NGHI khi hồ sơ
  //    có dấu hiệu lệch chú giải. Câu dùng ngôn ngữ luật hải quan → để "Oz hỏi" (askStaff).
  const g = soTayGates({ hs: code, productText });
  if (g && Array.isArray(g.challenges)) {
    for (const c of g.challenges) {
      const legal = Array.isArray(c.legal) && c.legal[0] ? c.legal[0] : null;
      add({ key: `gate_${c.gate}${c.target ? `_${c.target}` : ''}`, questionVi: cauHoiChoKhach(c), type: 'choice', options: ['Có', 'Không', 'Chưa rõ'], required: false, askStaff: true, loai: 'CONG', nguon: legal && legal.nguon, trich: legal && legal.trich });
    }
  }

  // 3) Trường khai bắt buộc còn thiếu theo nhóm hàng (TT 39/2018) — câu hỏi VI + ZH.
  //    missingStructured lọc trường đã có trong facts VÀ (#411) đã nêu trong productText: đưa mô tả vào
  //    `specs` — haystacks() của lib/attributes.js gộp specs vào chuỗi dò, nên `patterns`/`detect` của
  //    từng trường (data/chapter-declaration-fields.json, data/attributes.json) + từ điển nhãn tiếng Trung
  //    tự loại câu đã có đáp án ("PN16" → pressureRating, "inox" → material, "25 mm" → dimensions…).
  //    Không có productText → gọi y như cũ. Câu TT39 còn lại khi có mô tả là TUỲ CHỌN (ERP không hỏi khách,
  //    chuyên viên tự xác định) — khi không có mô tả giữ `required` như trước.
  const coMoTa = productText.trim() !== '';
  const hoSo = coMoTa ? { ...facts, specs: [facts.specs, productText].filter(hasVal).join(' • ') } : facts;
  // Vật liệu: máy dò của trường `material` chỉ bắt NHÃN ("chất liệu", "vật liệu"), không bắt TÊN vật liệu
  // ("inox 304", "nhựa PP") → đọc thêm bằng chính bảng vật liệu Việt + Hán mà bước 1 (chotDong8) dùng.
  const daCoVatLieu = coMoTa && chatLieuTrong(productText).length > 0;
  for (const f of missingStructured(code, hoSo)) {
    if (f.key === 'material' && (seen.has('chat_lieu') || daCoVatLieu)) continue; // đã hỏi ở bước 1 / mô tả đã nêu
    add({ key: f.key, questionVi: f.questionVi, questionZh: f.questionZh || undefined, type: 'choice', required: coMoTa ? false : Boolean(f.required), loai: 'TT39' });
  }

  // Không hỏi lại đặc điểm khách đã trả lời trong facts.
  const out = questions.filter((q) => !hasVal(facts[q.key]));

  // Dọn field rỗng cho response gọn + bám đúng CONTRACT.
  const clean = out.map((q) => {
    const o = { key: q.key, questionVi: q.questionVi, type: q.type, required: q.required, loai: q.loai };
    if (q.questionZh) o.questionZh = q.questionZh;
    if (q.unit) o.unit = q.unit;
    if (q.options) o.options = q.options;
    if (hasVal(q.nguon)) o.nguon = q.nguon;
    if (hasVal(q.trich)) o.trich = clip(q.trich, 240);
    if (q.askStaff) o.askStaff = true;
    if (q.tacDongThue) o.tacDongThue = q.tacDongThue; // chỉ câu DONG_BIEU (#411)
    return o;
  });

  return {
    coSoTay: true,
    nhom: h4,
    nguonSoTay: `Sổ tay HS nhóm ${h4}${s.phienBan ? ` (${s.phienBan})` : ''}`,
    questions: clean,
  };
}

// ───────────────────────── #2791 mục 1: lọc câu hệ thống 8 số + kiểm ranh giới phân nhóm 1 dòng 8 số ─────────────────────────
const nzDigits = (s) => String(s || '').replace(/\D/g, '');
const dot4 = (h) => `${h.slice(0, 2)}.${h.slice(2, 4)}`;

function chuanAscii(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ReDoS-safe (neo đầu, không lồng bộ lượng từ): chỉ bắt câu hỏi hệ thống / tra biểu thuế 8 số mà LLM đẩy nhầm cho khách.
const RE_CAU_HOI_HE_THONG_8SO = /^(?:can\s+)?(?:xac nhan\s+)?(?:can\s+)?(?:(?:xac dinh|chon|tra cuu|tra|doi chieu|phan loai|phan|kiem tra)\s+)?(?:(?:dong|ma)\s+bieu thue\s+8 so(?:\s|$)|(?:dong|ma)\s+(?:(?:bieu thue|so hs|hs)\s+)?8 so\s+(?:cu the|chi tiet|theo ahtn|theo bieu thue|trong bieu thue|cua bieu thue|bieu thue|ahtn)\b)/;
const RE_CAU_THUOC_TINH_VAT_LY = /\b(?:bao nhieu|la gi|chat lieu|vat lieu|cong suat|duong kinh|dien ap|ap suat|khoi luong|trong luong|dung tich)\b/;

// ── Điều kiện AI để ngỏ → câu hỏi khách, hoặc null khi không nên hỏi. So bằng chữ CÓ DẤU và nguyên cụm; chưa chắc thì vẫn hỏi. ──
const TRAN_CHU_KHACH = 20000;
const SO_HS = '(?:\\d{2}\\.\\d{2}(?:\\.\\d{2}){0,2}|\\d{4}(?:[.-]?\\d{2}){0,2})(?![\\d.,]*\\d)';
const CHU_NHOM = '(?:phân nhóm|phân loại|nhóm hàng|nhóm hs|nhóm|mã hs|mã hàng|mã)';
// "84.29 - 84.30", "87.02 hoặc 87.03 hay 87.04", "8543-70". "Dòng 2020" là dòng máy, nên chữ "dòng" chỉ tính khi sau nó đủ 6 đến 8 số.
const DAN_NHOM = `(?:(?:các )?${CHU_NHOM} ${SO_HS}|dòng (?:cụ thể |hàng )?(?:\\d{4}\\.\\d{2}(?:\\.\\d{2})?|\\d{6}(?:\\d{2})?)(?!\\d))(?:(?: ?[,–-] ?| hoặc | hay | và | đến | tới )(?:${CHU_NHOM} )?(?:${SO_HS}|\\d{2}(?![\\p{L}\\d]| [\\p{L}])))*`;
const RE_DAN_NHOM = new RegExp(`(?<![\\p{L}])${DAN_NHOM}`, 'giu');
const RE_MA_TRAN = /(?<![\d.,])(?:\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2}\.\d{2}|\d{6}|\d{8})(?![\d.,]*\d|\s*[\p{L}\u0025])/u;
// Chuyện của biểu thuế và quy tắc phân loại: khách không trả lời được.
const RE_CHUYEN_BIEU_THUE = /(?<![\p{L}])(?:phần còn lại|biểu thuế|quy tắc \d|gir|chú giải|residual|dòng (?:chuyên biệt|loại khác|biểu thuế)|(?:thuộc|là) loại (?:khác|cụ thể)|khớp (?:chính xác |đúng )?(?:với )?dòng|tiêu chí phân biệt|không ảnh hưởng (?:đến )?kết luận)(?![\p{L}])/iu;
const RE_LY_DO_XEP_NHOM = new RegExp(`${DAN_NHOM} (?:vì|do|bởi|nên)(?![\\p{L}])`, 'iu');
const PHU = new Set(['không', 'chưa', 'chẳng', 'ko', 'trừ']);
// Đứng trước cụm thì cụm không còn là điều khách nói về chính món hàng: "chống thấm nước", "phụ tùng xe có động cơ", "xe máy hoặc dùng cho ô tô".
const KHONG_PHAI_HANG = new Set([...PHU, 'chống', 'ngăn', 'tránh', 'kháng', 'cách', 'giả', 'hay', 'hoặc', 'cho', 'phụ', 'linh', 'phận']);

/** Tên hàng của một nhóm 4 số, gọn đủ để hỏi khách ("máy ủi đất lưỡi thẳng"). */
function tenNhomGon(so) {
  let ten = '';
  try { ten = String(require('./hs-tree').nodeOf(so.replace(/\D/g, '').slice(0, 4))?.tenVi || ''); } catch { ten = ''; }
  ten = ten.normalize('NFC').replace(/^\(?\d{2}\.?\d{2}\.?\s*(?:[-–]\s*)?/u, '').split(/\s*[;(:]|, (?:kể cả|trừ|có hoặc|đã hoặc|bao gồm)/u)[0]
    .split(/,? (?:(?:thuộc|của|trong|ở) )?(?:các )?(?:phân )?nhóm (?:từ )?(?:đến )?\d|,? (?:đã nêu |ghi )?(?:tại|trong) Chú giải/u)[0].replace(/[\s,.]+$/u, '');
  if (!ten || new RegExp(SO_HS, 'u').test(ten)) return '';
  return ten.length <= 90 ? ten[0].toLowerCase() + ten.slice(1) : `${ten[0].toLowerCase()}${ten.slice(1, 91).replace(/[\s,]+\S*$/u, '')}…`;
}

/** Bỏ số nhóm khỏi câu (ADR-0012): "máy thuộc nhóm 84.29" thành tên hàng của nhóm; các chỗ khác chỉ bỏ phần dẫn số. Trả cả việc có chèn tên hay không. */
function boSoNhom(cau) {
  let coTen = false;
  const gon = cau
    .replace(new RegExp(`\\s*\\([^()]*${DAN_NHOM}[^()]*\\)`, 'giu'), '')
    .replace(new RegExp(`^(?:hàng (?:hóa )?|sản phẩm )?(?:thuộc )?${DAN_NHOM}: ?`, 'iu'), '')
    .replace(new RegExp(`(?<!^)(?<![\\p{L}])(?:máy|thiết bị|xe|hàng hóa|hàng|phương tiện)(?: khác)? thuộc (${DAN_NHOM})`, 'giu'), (_, so) => {
      const ten = [...new Set((so.match(new RegExp(SO_HS, 'gu')) || []).map(tenNhomGon).filter(Boolean))];
      coTen = coTen || ten.length > 0;
      return ten.length ? ten.join(' hoặc ') : 'máy đó';
    })
    .replace(new RegExp(`(?:(?<![\\p{L}])(?:của|trong|theo) )?(?:(?<![\\p{L}])thuộc )?(?<![\\p{L}])${DAN_NHOM}`, 'giu'), ' ')
    .replace(/ {2,}/g, ' ').replace(/ ([,.;?])/g, '$1').replace(/^[ ,.;:–-]+/, '').replace(/[ ,;:–-]+([.?]?)$/, '$1').trim();
  return { gon, coTen };
}

const chuCua = (s) => (s.match(/\p{L}+|\d+(?:[.,]\d+)*/gu) || []).filter((w) => w !== 'của' && w !== 'là');
const tachVe = (s) => String(s || '').slice(0, TRAN_CHU_KHACH).normalize('NFC').toLowerCase().split(/[,;:!?()“”"\n]|\.(?!\d)|\s(?:và|nhưng)\s/u).map(chuCua).filter((v) => v.length);
const viTriCum = (ve, cum) => ve.findIndex((_, i) => cum.every((w, k) => ve[i + k] === w));

/** Mọi vế của điều kiện nằm NGUYÊN CỤM trong văn bản (kể cả chữ "có", "dùng cho"), không có chữ làm đổi nghĩa đứng trước cụm trong cùng vế, không bị hỏi lại ("… hay chưa"). */
function coNguyenCum(dieuKien, vanBan, laCauHoi = false) {
  const boDau = (v) => {
    const c = v.slice(v.findIndex((w) => !['hàng', 'sản', 'phẩm', 'mặt'].includes(w)));
    return c[0] === 'dùng' && c[1] === 'để' && c.length >= 6 ? c.slice(2) : c; // khách ghi thẳng công dụng, không kèm chữ "dùng để"
  };
  const can = tachVe(dieuKien).map(boDau);
  const trong = tachVe(vanBan);
  return can.length > 0 && can.every((cum) => cum.length >= 2 && trong.some((ve) => {
    const i = viTriCum(ve, cum);
    if (i < 0 || ve.slice(0, i).some((w) => KHONG_PHAI_HANG.has(w))) return false;
    const sau = ve.slice(i + cum.length);
    return laCauHoi ? !sau.some((w) => w === 'hay' || w === 'hoặc') : !sau.some((w) => ['hay', 'hoặc', 'không', 'chưa'].includes(w));
  }));
}

/** "Dung tích 500 ml", "Công suất không quá 37,5 W": một câu đã hỏi đúng đại lượng đó là bao nhiêu. */
function daHoiDaiLuong(dieuKien, hoi) {
  const m = /^(?:hàng |sản phẩm )?(?:có )?(\p{L}+(?: \p{L}+){1,5}?) (?:(?:không quá|không vượt quá|tối đa|tối thiểu|từ|trên|dưới|lớn hơn|nhỏ hơn|khoảng) )?\d[\d.,]* ?\p{L}{0,4}[.²³]?$/iu.exec(String(dieuKien || '').normalize('NFC').trim());
  if (!m) return false;
  const cum = chuCua(m[1].toLowerCase());
  return cum.length >= 2 && tachVe(hoi).some((ve) => { const i = viTriCum(ve, cum); return i >= 0 && ve.slice(i + cum.length, i + cum.length + 4).join(' ').includes('bao nhiêu'); });
}

/**
 * Điều kiện AI ghi "chưa rõ" → câu đem hỏi khách, hoặc null khi:
 *   1. chỉ là chuyện của biểu thuế, của quy tắc (dữ kiện thật đứng cạnh số nhóm thì giữ lại, bỏ số nhóm);
 *   2. khách đã nói nguyên cụm đó. Có loại này vì cổng chống bịa hạ "đã đạt" xuống "chưa rõ" khi câu trích không khớp từng chữ;
 *   3. một câu đã hỏi chứa nguyên cụm đó, hoặc hỏi đúng đại lượng đó là bao nhiêu.
 */
function cauHoiTuDieuKien(dieuKien, loiKhach, cauDaHoi = []) {
  const goc = String(dieuKien || '').normalize('NFC').slice(0, 2000).replace(/\s+/g, ' ').trim();
  if (!goc || RE_LY_DO_XEP_NHOM.test(goc)) return null;
  const { gon: cau, coTen } = goc.search(RE_DAN_NHOM) >= 0 ? boSoNhom(goc) : { gon: goc, coTen: false };
  if (RE_CHUYEN_BIEU_THUE.test(cau) || RE_MA_TRAN.test(cau) || cau.search(RE_DAN_NHOM) >= 0) return null;
  if (cau !== goc && !coTen && chuCua(cau.toLowerCase()).filter((w) => !['hàng', 'sản', 'phẩm', 'thuộc', 'dùng', 'cho', 'loại', 'máy', 'đó'].includes(w)).length < 2) return null;
  if (coNguyenCum(cau, loiKhach)) return null;
  return cauDaHoi.some((hoi) => coNguyenCum(cau, hoi, true) || daHoiDaiLuong(cau, hoi)) ? null : cau;
}

// Hình thức của chữ nhắc chuyện xếp mã. Số chỉ tính là mã khi đầu số có trong biểu và không kèm đơn vị; bốn số liền chỉ tính khi đứng sau chữ "thuộc",
// vì "vòng bi 6205" cũng trùng một nhóm có thật.
const RE_NHAC_XEP_MA = /(?<!\p{L})(?:chương(?! trình)|nhóm|(?:dòng|mã)(?: (?:hàng|biểu thuế))? [468] (?:chữ )?số|chú giải|biểu thuế|tiền lệ)(?!\p{L})/iu;
const RE_NHAC_DANH_MUC = /(?<!\p{L})(?:[Pp]hần [IVX]+|HS|(?<=[Mm]ã )hs|GIR|(?:TB-)?TCHQ)(?![\p{L}\d])/u;
const RE_SO_NHU_MA = /(?<![\d.,\p{L}-])(?:\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2}(?:\.\d{2}){0,2}|\d{6}(?:\d{2})?|(?<=thuộc )\d{4})(?![\d.,]*\d)(?=\s*(?:$|[^\p{L}\d\s\u0025]|(?:hay|hoặc|và|đến|tới)(?!\p{L})))/giu;

/** Chữ có nhắc Chương, Phần, nhóm, dòng 8 số, chú giải, biểu thuế hay số mã không. Khách trả lời dữ kiện, không trả lời mã (ADR-0012). */
function laChuyenXepMa(chu) {
  const s = String(chu || '').normalize('NFC').slice(0, 2000);
  return RE_NHAC_XEP_MA.test(s) || RE_NHAC_DANH_MUC.test(s) || laCauHoiHeThong8So(s)
    || (s.match(RE_SO_NHU_MA) || []).some((m) => chiMucBieu().pn6TheoH4.has(nzDigits(m).slice(0, 4))) || (s.match(/(?<!\d)\d{8}(?!\d)/g) || []).some((m) => taxData[m]);
}

const KHONG_MANG_NGHIA = new Set(['hàng', 'sản', 'phẩm', 'cần', 'xác', 'định', 'nhận', 'làm', 'rõ', 'chưa', 'không', 'có', 'gì', 'nào', 'thêm', 'này', 'đó']);
/** Điều AI nêu ở lượt CHƯA RA MÃ → câu gửi khách, hoặc null: nhắc chuyện xếp mã, khách đã nói nguyên cụm, hoặc còn dưới hai từ mang nghĩa. */
function cauKhiChuaCoMa(chu, loiKhach) {
  const cau = String(chu || '').replace(/\s+/g, ' ').trim(); // gửi nguyên câu: gọt cụm giữa câu thì phần còn lại hỏng nghĩa
  if (laChuyenXepMa(cau) || !cauHoiTuDieuKien(cau, loiKhach)) return null;
  return chuCua(cau.toLowerCase()).filter((w) => !KHONG_MANG_NGHIA.has(w)).length >= 2 ? cau : null;
}

/**
 * Nhận diện câu hỏi mang tính hệ thống / tra biểu thuế 8 số mà LLM đẩy nhầm cho khách (#2791 mục 1).
 * Luôn trả false cho câu thuộc tính vật lý có đuôi giải thích "(để chốt dòng 8 số — sổ tay yêu cầu...)",
 * câu CHON_DONG_8 ("Hàng thuộc dòng nào của phân nhóm...") và mọi câu thông số / chất liệu / công dụng hàng thật.
 */
function laCauHoiHeThong8So(text) {
  const raw = String(text || '');
  if (!raw.trim()) return false;
  // Cắt chiều dài hợp lý trước khi chuẩn hoá để luôn tuyến tính với chuỗi cực dài.
  const t = chuanAscii(raw.length > 2000 ? raw.slice(0, 2000) : raw);
  if (!t || !/\b8 so\b/.test(t)) return false;
  if (
    t.includes('hang thuoc dong nao')
    || t.includes('so tay yeu cau')
    || t.includes('de chot dong 8 so')
    || t.includes('de chot ma')
    || t.includes('bieu thue phan dong')
  ) {
    return false;
  }
  const idxDe = t.indexOf(' de ');
  if (idxDe > 0) {
    const truocDe = t.slice(0, idxDe).trim();
    if (truocDe && truocDe !== 'can') return false;
  }
  if (RE_CAU_THUOC_TINH_VAT_LY.test(t)) return false;
  return RE_CAU_HOI_HE_THONG_8SO.test(t);
}

// Nhận diện tiêu đề phần còn lại (tương đương lib/do-thi/phan-con-lai.js nhưng thuần nội bộ để không kéo lib/do-thi vào api/so-tay-questions).
const boChuThich = (t) => String(t || '').replace(/ ?\((?:\*|SEN|\d{1,2})\)/gi, ''); // dấu trỏ chú thích của bản in: "(1)", "(*)", "(SEN)"; mọi phép so chữ ô, chữ câu cũng bỏ nó
const gotTenBieu = (t) => boChuThich(t).replace(/^[-\s]+/, '').trimEnd().replace(/[:：]$/, '').trimEnd().replace(/\.$/, '').trimEnd();
const RE_LOAI_KHAC_DAU = /^lo[aạ]i kh[aá]c(\s|,|$)/iu;
const RE_PHAY_KHAC_DAU = /^(?:giày,\s*dép|dụng\s+cụ,\s*thiết\s+bị(?:\s+và\s+máy)?)\s+khác(?=\s|,|;|$)/iu;
const RE_KHAC_NOI_BO_TD = /^(.+?)\s(?:và|hoặc)\s+các\s+[^,;()]+\skhác$/iu;

function laPhanConLaiTieuDe(ten) {
  const t = gotTenBieu(ten).normalize('NFC');
  if (!t) return false;
  const loaiKhac = RE_LOAI_KHAC_DAU.test(t);
  const dauPhayKhac = RE_PHAY_KHAC_DAU.test(t);
  const dau = t.split(/[,(;]/)[0].trim();
  if (!loaiKhac && !dauPhayKhac && !/(^|\s)kh[aá]c$/iu.test(dau)) return false;
  if (!loaiKhac && !dauPhayKhac) {
    const m = RE_KHAC_NOI_BO_TD.exec(dau);
    if (m && !/(^|\s)kh[aá]c$/iu.test(m[1].trim())) return false;
  }
  return true;
}

let _chiMucBieuCache = null;
function chiMucBieu() {
  if (_chiMucBieuCache) return _chiMucBieuCache;
  const dong8TheoPn6 = new Map();
  const pn6TheoH4 = new Map();
  const codes = Object.keys(taxData).filter((k) => /^\d{8}$/.test(k)).sort();
  for (const c of codes) {
    const pn6 = c.slice(0, 6);
    const h4 = c.slice(0, 4);
    if (!dong8TheoPn6.has(pn6)) dong8TheoPn6.set(pn6, []);
    dong8TheoPn6.get(pn6).push(c);
    if (!pn6TheoH4.has(h4)) pn6TheoH4.set(h4, new Set());
    pn6TheoH4.get(h4).add(pn6);
  }
  const pn6ArrTheoH4 = new Map();
  for (const [h4, set] of pn6TheoH4) pn6ArrTheoH4.set(h4, [...set].sort());
  _chiMucBieuCache = { dong8TheoPn6, pn6TheoH4: pn6ArrTheoH4 };
  return _chiMucBieuCache;
}

const RE_PHU_DINH_KHOA = /(?:^| )(?:khong phai|khong thuoc|khong dung|khong la|khong bao gom|khong ke|khong co|khong chua|khong kem|khong tich hop|ngoai tru|tru)(?: \S+){0,6} $/;

function coCumTrongFold(qFold, cum) {
  const k = confusionPairs.fold(cum);
  if (k.length < 2) return false;
  const pad = ` ${qFold} `;
  const kim = ` ${k} `;
  for (let i = pad.indexOf(kim); i >= 0; i = pad.indexOf(kim, i + 1)) {
    const truoc = pad.slice(Math.max(0, i - 64), i + 1);
    if (!RE_PHU_DINH_KHOA.test(truoc)) return true;
  }
  return false;
}

// Bảng mở rộng song ngữ Việt–Anh chuẩn cho các tiêu chí phân nhóm phổ biến.
const DONG_NGHIA_TU_KHOA = {
  'khi nen': ['khi nen', 'xi lanh khi', 'xy lanh khi', 'xilanh khi', 'pneumatic', 'air cylinder', 'air motor', 'compressed air'],
  'thuy luc': ['thuy luc', 'dau thuy luc', 'hydraulic', 'oil cylinder'],
  'tinh tien': ['tinh tien', 'tuyen tinh', 'hanh trinh', 'linear', 'xi lanh', 'xy lanh', 'xilanh', 'cylinder'],
  'xi lanh': ['xi lanh', 'xy lanh', 'xilanh', 'tinh tien', 'tuyen tinh', 'hanh trinh', 'linear', 'cylinder'],
  'phan luc': ['phan luc', 'reaction engine'],
  quay: ['quay', 'xoay', 'rotary', 'oscillating'],
};

const TU_CHUNG_KHONG_PHAN_BIET = new Set([
  'dong co', 'mo to', 'thiet bi', 'may', 'may moc', 'bo phan', 'phu kien', 'san pham', 'hang hoa', 'dung cu', 'do dung',
  'loai khac', 'khac', 'loai', 'dang', 'cac loai',
]);

const TU_RONG_TIEU_DE = new Set([
  'cua', 'cho', 'va', 'hoac', 'hay', 'cac', 'nhung', 'loai', 'khac', 'dung', 'trong', 'bang', 'co', 'khong', 'da', 'chua',
  'duoc', 'tu', 'voi', 'tren', 'duoi', 'ke', 'ca', 'tru', 'thuoc', 'nhom', 'phan', 'nhu', 'nay', 'khi', 'la', 'o', 'theo',
  'mot', 'hai', 'ba', 'hang', 'san', 'pham', 'thiet', 'bi', 'may', 'bo', 'phan', 'tuong', 'tu', 'qua', 'den', 'de', 'lam',
]);

// Từ khoá tích hợp / chức năng kéo sang nhóm declaredHs của cụm 8412 ↔ 8481/8479/8501 (vd MT-049).
const CUM_KEO_NHOM_KHI_NEN = [
  'tich hop van', 'kem van', 'valve island', 'cum van', 'van dien tu', 'solenoid valve',
  'directional valve', 'van dieu khien', 'dien dong', 'actuator dien', 'electric cylinder', 'electric actuator',
];

const CUM_QUAY_DOI_LAP = ['quay', 'xoay', 'rotary'];
const CUM_TINH_TIEN_DUONG = ['xi lanh', 'xy lanh', 'xilanh', 'tinh tien', 'tuyen tinh', 'hanh trinh', 'linear', 'cylinder'];

function moRongTuKhoa(ds) {
  const ra = new Set();
  for (const raw of ds || []) {
    const f = confusionPairs.fold(raw);
    if (f.length < 2) continue;
    ra.add(f);
    if (DONG_NGHIA_TU_KHOA[f]) {
      for (const x of DONG_NGHIA_TU_KHOA[f]) ra.add(x);
    }
  }
  return [...ra];
}

// ───────────────────────── câu "hàng thuộc loại nào" ─────────────────────────
// MỘT khuôn cho câu chọn phân nhóm và câu chọn dòng: khách chọn giữa các con của ĐÚNG MỘT nút trên cây biểu, đọc trọn chữ
// biểu của từng con. Số mã không nằm trong chữ hỏi (ADR-0012: khách trả lời dữ kiện, không chọn mã); mã nằm ở `ungVienPhanBiet`.
const NHAN_CON_LAI = 'Loại khác (không thuộc các loại trên)';
// Danh sách bị cắt bớt thì "loại khác" gồm cả các dòng có tên chưa nêu: không được đọc là đã loại hết dòng có tên.
const NHAN_CHUA_NEU = 'Loại khác, chưa nêu ở trên';
const TRAN_LUA_CHON = 8;
/** Chữ biểu quá 250 ký tự thì dừng ở dấu phẩy hoặc chấm phẩy gần nhất, không cắt giữa cụm. */
const catVe = (t) => (t.length <= 250 ? t : `${t.slice(0, Math.max(t.lastIndexOf(',', 250), t.lastIndexOf(';', 250), 60))}…`);
/** Nhãn một lựa chọn đúng như gửi cho khách; bộ đọc câu trả lời (lib/doc-tra-loi-bo-sung.js) so với chính nhãn này. */
const nhanLuaChon = (ten) => catVe(gotTenBieu(ten));
const laDuoi = (id) => { const n = hsTree.nodeOf(id); return n?.children?.length ? n.children.flatMap(laDuoi) : [nzDigits(n?.id)]; };

/**
 * Con của một nút đúng như biểu in: theo lớp tầng của cây (conTang), nên tiêu đề không mã số ("Van đường ống nước" ở 8481.80) cũng là một con. Đọc `children`
 * thì mất các tiêu đề đó, vì `children` chia theo chữ số. Nhóm chữ số mà biểu không đặt tên (Chương 98) thì thay bằng con của chính nó.
 */
function conCoTen(id) {
  return hsTree.conTang(hsTree.nodeOf(id)?.id).flatMap((c) => {
    const n = hsTree.nodeOf(c);
    const ten = gotTenBieu(n?.tenVi || n?.tenLuat || n?.tenEn);
    return ten ? [{ id: c, ten, la: laDuoi(c) }] : conCoTen(c);
  });
}

/** Vế nói tiếp vế trước ("các bộ phận của chúng", "bột từ các sản phẩm trên", "trừ …"): đứng một mình thì không ai hiểu. */
const RE_VE_NOI_TIEP = /^trừ |(?<!\p{L})(?:chúng|(?<!(?:chương|nhóm) )này|(?<!(?:nào|trong) )đó|(?<!vật liệu )trên(?=$|[,.]| (?:và|hoặc)(?!\p{L})))(?!\p{L})/iu;
/** Tên một nhóm gộp nhiều món cách nhau bằng dấu chấm phẩy → từng món. Vế nói tiếp thì ở liền món trước nó. */
const tachMon = (ten) => { const ra = []; for (const v of gotTenBieu(ten).split(/;\s*/)) if (ra.length && RE_VE_NOI_TIEP.test(v)) ra[ra.length - 1] += `; ${v}`; else ra.push(v.slice(0, 1).toUpperCase() + v.slice(1)); return ra; };

/**
 * Câu chọn giữa các loại hàng `ds` ([{ ten: chữ biểu, la: các mã của nó }]). Trùng chữ thì gộp làm một. Loại chứa mã đang phân vân (`uuTien`) đứng trước, còn lại
 * theo thứ tự đã cho, "Loại khác" trần đứng cuối, tối đa TRAN_LUA_CHON. `trong`: tên nút chứa chúng. `tach`: mỗi món của một tên gộp là một ô, khi vừa số ô.
 * Trả thêm `con` ([{ nhan, la }]): ô nào là loại nào. Dưới hai ô thì trả null.
 */
function cauChonGiua(ds, { trong = '', uuTien = [], tach = false } = {}) {
  const mon = tach ? ds.flatMap((c) => tachMon(c.ten).map((ten) => ({ ...c, ten }))) : [];
  const theoChu = new Map();
  for (const c of mon.length && mon.length <= TRAN_LUA_CHON ? mon : ds) {
    const ten = gotTenBieu(c.ten); const khoa = ten.toLowerCase();
    if (!theoChu.has(khoa)) theoChu.set(khoa, { nhan: khoa === 'loại khác' ? NHAN_CON_LAI : catVe(ten), la: [] });
    theoChu.get(khoa).la.push(...c.la);
  }
  if (theoChu.size < 2) return null;
  const xa = (c) => !c.la.some((h) => uuTien.some((m) => h.startsWith(m)));
  const coTen = [...theoChu.values()].filter((c) => c.nhan !== NHAN_CON_LAI).sort((x, y) => xa(x) - xa(y));
  const conLai = [...theoChu.values()].filter((c) => c.nhan === NHAN_CON_LAI);
  const con = coTen.length + conLai.length <= TRAN_LUA_CHON ? [...coTen, ...conLai]
    : [...coTen.slice(0, TRAN_LUA_CHON - 1), { nhan: NHAN_CHUA_NEU, la: [...coTen.slice(TRAN_LUA_CHON - 1), ...conLai].flatMap((c) => c.la) }];
  const nhan = con.map((c) => c.nhan); const tenNut = gotTenBieu(trong);
  return { questionVi: `${tenNut && !laPhanConLaiTieuDe(tenNut) ? `Trong "${clip(tenNut, 120)}", hàng` : 'Hàng'} thuộc loại nào? ${nhan.join('; ')}.`, options: [...nhan, 'Chưa rõ'], con };
}

/**
 * Câu có / không về một tên hàng, và về một loại hàng duy nhất còn lại theo chữ biểu. null khi khách đáp "Không" có thể là đáp nhầm: tên là phần còn lại
 * của nhóm khác ("Loại khác", "Các sản phẩm khác bằng sắt hoặc thép"), hoặc dài quá một câu nên phải cắt bớt loại hàng.
 */
const cauCoKhong = (ten, tran = 140) => `Hàng có phải là "${clip(ten, tran)}" không?`;
const RE_TEN_CON_LAI = /^(?:(?!(?<!\p{L})(?:và|hoặc)(?!\p{L}))[^,;(])*(?<!\p{L})khác(?!\p{L})/iu; // "khác" ở ngay tên hàng đầu tiên; "bơ và các chất béo khác" thì không
const cauNhanMot = (ten) => { const t = gotTenBieu(ten); return laPhanConLaiTieuDe(ten) || RE_TEN_CON_LAI.test(t.replace(/ ?\([^()]*\)/g, '')) || t.length > 390 ? null : cauCoKhong(t, 390); };

/** Câu chọn giữa các con của nút `id`. `chi`: chỉ giữ con chứa một trong các mã này. */
function cauChonCon(id, { chi = null, uuTien = [] } = {}) {
  const ds = conCoTen(id).map((c) => ({ ...c, la: chi ? c.la.filter((h) => chi.some((m) => h.startsWith(m))) : c.la })).filter((c) => c.la.length);
  const nut = hsTree.nodeOf(id);
  const cau = cauChonGiua(ds, { uuTien, trong: nzDigits(id).length > 4 ? nut?.tenVi || nut?.tenLuat : '' });
  if (!cau) return null;
  const la = cau.con.flatMap((c) => c.la);
  return { nut: nzDigits(id), questionVi: cau.questionVi, options: cau.options, ungVienPhanBiet: nzDigits(id).length >= 6 ? la : [...new Set(la.map((h) => h.slice(0, 6)))] };
}

/**
 * Các mã 8 số hợp với ô `nhan` của câu chọn ở nút `id`. Ô khách đã thấy (`daNeu`) là con của chính nút đó. Không biết khách đã thấy gì, hoặc câu có / không về
 * một dòng, thì kể cả dòng sâu hơn trùng tên (khách không thấy dòng cha). "Loại khác" là mọi dòng dưới nút trừ các dòng có tên đã nêu (máy không nhớ đã nêu
 * gì thì là mọi dòng có tên). Chữ không phải một ô: rỗng.
 */
function maCuaLuaChon(id, nhan, daNeu = null) {
  const gon = (t) => catVe(boChuThich(t)).normalize('NFC').toLowerCase(); // ô gửi từ trước khi bỏ dấu chú thích vẫn đọc được
  const chung = (t) => /^loại khác(?:$| \(không thuộc|, chưa nêu|, cùng dãy)/iu.test(t);
  const con = conCoTen(id); const trung = con.filter((c) => gon(c.ten) === gon(nhan));
  const daThay = (ten) => Boolean(daNeu?.some((o) => gon(o) === gon(ten)));
  if (!chung(nhan)) return trung.length && daThay(nhan) ? trung.flatMap((c) => c.la) : con.flatMap((c) => (trung.includes(c) ? c.la : maCuaLuaChon(c.id, nhan)));
  const daNoi = (ten) => (daNeu ? daThay(ten) : !/, (?:chưa nêu|cùng dãy)/iu.test(nhan)); // "cùng dãy với …": ô của câu đã gửi trước đây
  return con.filter((c) => chung(c.ten) || !daNoi(c.ten)).flatMap((c) => c.la);
}

/**
 * Câu chọn phân nhóm của nhóm `h4`: đi xuống nút chứa mã đứng đầu `dau` chừng nào quá nửa số mã đang phân vân `khac` còn nằm
 * trong đó (không có `dau` thì mọi mã `khac`), để khách không phải chọn lại điều đã rõ.
 */
function cauChonPhanNhom(h4, { dau = null, khac = [], chi = null } = {}) {
  let id = h4; const doi = [...new Set(khac)].filter((m) => m !== dau);
  for (;;) {
    const con = conCoTen(id);
    const co = (c, m) => c.la.some((h) => h.startsWith(m));
    const sau = con.find((c) => nzDigits(c.id).length < 6 && (dau ? co(c, dau) && doi.filter((m) => co(c, m)).length * 2 > doi.length : doi.length > 1 && doi.every((m) => co(c, m))));
    if (!sau) return cauChonCon(id, { chi, uuTien: [dau, ...doi].filter(Boolean) });
    id = sau.id;
  }
}

/** Câu do lõi dựng → một phần tử của `nextAction.questions`. Mọi nơi gửi câu đi qua đây, để không nơi nào làm rơi trường. */
function cauGui(q) {
  const phanNhom = q.phanNhom || (q.pn6 ? [q.pn6, ...(q.pn6Khac || [])] : []);
  const co = (ten, v) => (v && (!Array.isArray(v) || v.length) ? { [ten]: v } : {});
  return {
    attribute: null, questionVi: q.questionVi, whereToFind: q.whereToFind, canCu: q.canCu, nguon: q.nguon, trich: clip(q.trich, 400), loai: q.loai, khoa: q.khoa || q.fact || q.key,
    ...co('questionZh', q.questionZh), ...co('unit', q.unit), ...co('options', q.options), ...co('ungVienPhanBiet', q.ungVienPhanBiet), ...co('phanNhom', phanNhom),
    ...co('canCuThem', q.canCuThem), ...co('phanNhomKhopMoTa', q.phanNhomKhopMoTa), ...co('llmCungHoi', q.llmCungHoi), ...co('khoaGop', q.khoaGop),
    ...co('doiNhom', q.doiNhom), // nhóm đối của câu phân biệt nhóm: lib/hop-dong-cau-hoi.js dựng ungVienPhanBiet từ đây
  };
}

function cumPhanBietTuTieuDe(ten, tenNhomFold) {
  const f = confusionPairs.fold(String(ten || '').replace(/\([^)]*\)/g, ' '));
  const tu = f.split(' ').filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !TU_RONG_TIEU_DE.has(w));
  const ra = new Set();
  for (let i = 0; i + 1 < tu.length; i += 1) {
    const c2 = `${tu[i]} ${tu[i + 1]}`;
    if (!TU_CHUNG_KHONG_PHAN_BIET.has(c2) && !` ${tenNhomFold} `.includes(` ${c2} `)) ra.add(c2);
  }
  if (!ra.size) {
    for (const w of tu) {
      if (w.length >= 3 && !TU_CHUNG_KHONG_PHAN_BIET.has(w) && !` ${tenNhomFold} `.includes(` ${w} `)) ra.add(w);
    }
  }
  // Bổ sung cụm trong ngoặc đơn (vd "(xi lanh)").
  for (const m of String(ten || '').matchAll(/\(([^()]{2,40})\)/g)) {
    const inNgoac = confusionPairs.fold(m[1]);
    if (inNgoac.length >= 3 && !TU_CHUNG_KHONG_PHAN_BIET.has(inNgoac) && !` ${tenNhomFold} `.includes(` ${inNgoac} `)) {
      ra.add(inNgoac);
    }
  }
  return [...ra];
}

function dungCauHoiCapDeNham(entry, h4, doiNhom) {
  const dsNhom = doiNhom.length ? doiNhom : [...new Set([...(entry._declared || []), ...(entry._correct || [])].map((p) => p.slice(0, 4)).filter((h) => h.length === 4 && h !== h4))];
  const nhanDoi = dsNhom.map(dot4).join(' / ') || 'nhóm liên quan';
  const nguon = `tieuDe.${[h4, ...dsNhom].join('|')}|${entry.id}`;
  const trich = clip([entry.legalBasisVi, entry.essenceTestVi].filter(Boolean).join(' — ') || entry.warningVi || entry.nameVi, 360);
  const tieuChi = entry.essenceTestVi ? ` Tiêu chí: ${clip(entry.essenceTestVi, 200)}` : '';
  return {
    key: `cap_de_nham_${entry.id}_${h4}`,
    loai: 'PHAN_BIET_NHOM',
    attribute: null,
    questionVi: clip(`Hàng có thuộc hoặc tích hợp bộ phận/chức năng của nhóm ${nhanDoi} (ngoài phạm vi đơn thuần của nhóm ${dot4(h4)}) không?${tieuChi}`, 420),
    whereToFind: 'Catalogue / datasheet kỹ thuật: cấu tạo, chất liệu, thông số và chức năng chính của hàng.',
    options: ['Có', 'Không', 'Chưa rõ'],
    canCu: 'bieu-thue',
    nguon,
    trich,
    doiNhom: dsNhom,
  };
}

/** Câu phân nhóm khi một dòng 8 số đơn độc còn vướng anh em (`lienQuan`). `tieuChi`: chữ tiêu chí dùng làm lời trích. */
function dungCauHoiPhanNhomMotDong(h4, pn6, lienQuan, tieuChi = '') {
  const cau = cauChonPhanNhom(h4, { dau: pn6, khac: lienQuan });
  if (!cau) return null;
  return {
    key: `phan_nhom_${cau.nut}`,
    loai: 'PHAN_NHOM_6',
    ...cau,
    whereToFind: 'Catalogue / thông số kỹ thuật của nhà sản xuất: cấu tạo, chất liệu, thông số và nguyên lý hoạt động của hàng.',
    canCu: 'bieu-thue',
    nguon: cau.ungVienPhanBiet.map((p) => `tieuDe.${p}`).join('|'),
    trich: clip(tieuChi || cau.options.slice(0, -1).join(' | '), 360),
  };
}

/** Trạng thái một mục tieuChi6 trên chữ khách. laBoPhan đọc bằng cùng hàm với bước 6 số (danh từ chính của tên hàng), không theo chữ nhắc tới. */
function trangThaiMuc6(c, d8, productText) {
  if (c.fact !== 'laBoPhan') return danhGiaDong({ hs: d8, dieuKienSo: [c] }, productText)?.trangThai;
  const r = require('./tu-vung').docLaBoPhan(productText);
  return require('./dieu-kien-so').danhGiaTrenMap(c, new Map(r.trangThai === 'DA_CO' ? [['laBoPhan', { giaTri: r.giaTri }]] : [])).trangThai;
}
/**
 * Kiểm tra ranh giới an toàn trước khi chốt một phân nhóm 6 số có ĐÚNG MỘT dòng 8 số (#2791 mục 1).
 * Ba lớp bắt buộc:
 *   (i) Chặn phân nhóm phần còn lại ("Loại khác", "Thiết bị khác", nút cha 5 số "Loại khác"...) trong nhóm có >= 2 phân nhóm;
 *   (ii) Kiểm từ điển cặp dễ nhầm (lib/confusion-pairs.js): rơi vào declaredHs, từ khóa tích hợp/kéo sang nhóm khác, hoặc >= 2 phân nhóm trong correctHs mà chưa rõ trục phân định;
 *   (iii) Kiểm tiêu chí 6 số (tieuChi6 / xuong6 nếu truyền vào) & xác nhận dương tính từng tầng tiêu đề, không chứa từ khóa đối lập của phân nhóm anh em.
 * @param {{ hs: string, productText?: string, xuong6?: Function|null }} params
 * @returns {{ duDuKien: boolean, d8?: string, pn6?: string, lyDo?: string, cauHoi?: object|null }}
 */
function kiemRanhGioiMotDong8({ hs, productText = '', xuong6 = null } = {}) {
  const ma = nzDigits(hs);
  if (ma.length < 6) return { duDuKien: false, lyDo: 'KHONG_DU_6_SO', cauHoi: null };
  const pn6 = ma.slice(0, 6);
  const h4 = ma.slice(0, 4);
  const cm = chiMucBieu();
  const dsDong8 = cm.dong8TheoPn6.get(pn6) || [];
  if (!dsDong8.length) return { duDuKien: false, lyDo: 'KHONG_CO_DONG_8', cauHoi: null };
  if (dsDong8.length !== 1) return { duDuKien: false, lyDo: 'NHIEU_HON_MOT_DONG_8', cauHoi: null };
  const d8 = dsDong8[0];
  if (ma.length === 8 && ma !== d8) return { duDuKien: false, lyDo: 'MA_8_KHONG_KHOP', cauHoi: null };

  const dsPn6 = cm.pn6TheoH4.get(h4) || [];
  const s = loadSoTay(h4);
  const nD8 = hsTree.nodeOf(d8);
  const nPn6 = hsTree.nodeOf(pn6);
  const chaId = hsTree.chaTang(pn6);
  const nCha5 = chaId && /^\d{5}$/.test(String(chaId)) ? hsTree.nodeOf(chaId) : null;

  // (i) Chặn phân nhóm phần còn lại ("Loại khác") trong nhóm 4 số có >= 2 phân nhóm 6 số.
  if (dsPn6.length >= 2) {
    const phanConLaiSoTay = Boolean(s?.tieuChi6?.some((x) => x && nzDigits(x.hs6) === pn6 && x.phanConLai === true));
    const laPhanConLai = Boolean(
      nD8?.loaiKhac === true
      || laPhanConLaiTieuDe(nD8?.tenVi)
      || nPn6?.loaiKhac === true
      || laPhanConLaiTieuDe(nPn6?.tenVi)
      || (nCha5 && nCha5.cap === 'NHOM_MOT_GACH' && laPhanConLaiTieuDe(nCha5.tenVi))
      || phanConLaiSoTay,
    );
    if (laPhanConLai) return { duDuKien: false, lyDo: 'PHAN_NHOM_PHAN_CON_LAI', cauHoi: null };
  }

  const qFold = confusionPairs.fold(productText);
  if (!qFold) return { duDuKien: false, lyDo: 'THIEU_MO_TA', cauHoi: null };

  // (ii) Kiểm lib/confusion-pairs.js (matchByText + matchByHs).
  const richness = (e) => (e.origin === 'grok-mt' ? 100 : 0) + (e.rules || []).length * 3 + (e.sourceRefs || []).length * 5 + (e.essenceTestVi ? 2 : 0);
  const textHits = confusionPairs.matchByText(productText).sort((a, b) => richness(b.entry) - richness(a.entry));
  const hsHits = confusionPairs.matchByHs(d8, { minPrefix: 4 }).sort((a, b) => richness(b.entry) - richness(a.entry));

  // (ii-a1) Mục khớp productText mà d8 rơi vào declaredHs (không nằm trong correctHs).
  for (const th of textHits) {
    const e = th.entry;
    const inDeclared = (e._declared || []).some((p) => d8.startsWith(p));
    const inCorrect = (e._correct || []).some((p) => d8.startsWith(p));
    if (inDeclared && !inCorrect) {
      const doiNhom = [...new Set((e._correct || []).map((p) => p.slice(0, 4)).filter((h) => h.length === 4 && h !== h4))];
      return { duDuKien: false, lyDo: 'CANH_BAO_CAP_DE_NHAM', cauHoi: dungCauHoiCapDeNham(e, h4, doiNhom) };
    }
  }

  // Các mục cặp dễ nhầm có d8 trong correctHs (ưu tiên mục khớp text trước, rồi matchByHs side=correct).
  const d8CorrectMap = new Map();
  for (const th of textHits) {
    if ((th.entry._correct || []).some((p) => d8.startsWith(p))) d8CorrectMap.set(th.entry.id, th.entry);
  }
  for (const hh of hsHits) {
    if (hh.side === 'correct' && !d8CorrectMap.has(hh.entry.id) && (hh.entry._correct || []).some((p) => d8.startsWith(p))) {
      d8CorrectMap.set(hh.entry.id, hh.entry);
    }
  }
  const d8CorrectEntries = [...d8CorrectMap.values()].sort((a, b) => richness(b) - richness(a));

  // (ii-a2) Từ khóa tích hợp / chức năng kéo sang nhóm declaredHs của mục khớp.
  for (const e of d8CorrectEntries) {
    const declaredH4 = [...new Set((e._declared || []).map((p) => p.slice(0, 4)).filter((h) => h.length === 4 && h !== h4))];
    if (!declaredH4.length) continue;
    const coHitNhomDeclared = textHits.some((th) => th.entry.id !== e.id
      && (th.entry._correct || []).some((p) => declaredH4.includes(p.slice(0, 4)))
      && !(th.entry._correct || []).some((p) => p.startsWith(h4)));
    const cumRuleKeo = [];
    for (const r of e.rules || []) {
      const rHs = nzDigits(r?.hs);
      const sangNhomKhac = (rHs.length >= 4 && rHs.slice(0, 4) !== h4)
        || (!rHs && Array.isArray(r?.hsOptions) && r.hsOptions.some((x) => nzDigits(x).slice(0, 4) !== h4))
        || (!rHs && /tích hợp|valve island|kèm van|note 3/i.test(String(r?.ifVi || '')));
      if (!sangNhomKhac) continue;
      for (const m of String(r?.ifVi || '').matchAll(/\(([^()]{6,48})\)/g)) {
        const f = confusionPairs.fold(m[1]);
        if (f.length >= 6) cumRuleKeo.push(f);
      }
    }
    const danhSachKeo = [...new Set([
      ...(declaredH4.some((h) => ['8481', '8479', '8501'].includes(h)) && h4 === '8412' ? CUM_KEO_NHOM_KHI_NEN : []),
      ...cumRuleKeo,
    ])];
    const coCumKeo = danhSachKeo.some((k) => coCumTrongFold(qFold, k));
    if (coHitNhomDeclared || coCumKeo) {
      return { duDuKien: false, lyDo: 'CANH_BAO_CAP_DE_NHAM', cauHoi: dungCauHoiCapDeNham(e, h4, declaredH4) };
    }
  }

  // (ii-b) Mục có >= 2 phân nhóm trong correctHs cùng nhóm h4 (vd MT-049: 8412.31 tịnh tiến vs 8412.39 quay/loại khác).
  const tenD8Fold = confusionPairs.fold(nD8?.tenVi || '');
  const laTinhTienPn6 = tenD8Fold.includes('tinh tien') || tenD8Fold.includes('xi lanh');
  for (const e of d8CorrectEntries) {
    const correctPn6 = [...new Set((e._correct || []).map((p) => p.slice(0, 6)).filter((p) => p.length === 6 && p.startsWith(h4)))];
    if (correctPn6.length < 2 || !correctPn6.includes(pn6)) continue;
    const siblingPn6 = correctPn6.filter((p) => p !== pn6);
    const sibKws = new Set();
    if (laTinhTienPn6) for (const k of CUM_QUAY_DOI_LAP) sibKws.add(k);
    for (const r of e.rules || []) {
      const r6 = nzDigits(r?.hs).slice(0, 6);
      if (r6 && siblingPn6.includes(r6)) {
        const rf = confusionPairs.fold(r.ifVi || '');
        for (const k of CUM_QUAY_DOI_LAP) if (rf.includes(k)) sibKws.add(k);
      }
    }
    const coTuAnhEm = [...sibKws].some((k) => coCumTrongFold(qFold, k));
    const pn6PosKws = new Set(laTinhTienPn6 ? CUM_TINH_TIEN_DUONG : []);
    if (s && Array.isArray(s.tieuChi6)) {
      const nguonCha5 = nCha5 ? `tieuDe.${nCha5.id}` : '';
      for (const c of s.tieuChi6) {
        if (nzDigits(c?.hs6) !== pn6 || c.phanConLai || c.chieu === 'PHAI_KHONG' || c.op === 'KHONG') continue;
        if (nguonCha5 && c.nguon === nguonCha5) continue;
        for (const k of moRongTuKhoa(c.tuKhoa || [])) pn6PosKws.add(k);
      }
    }
    if (!pn6PosKws.size) {
      const tenH4Fold = confusionPairs.fold(hsTree.nodeOf(h4)?.tenVi || '');
      for (const k of cumPhanBietTuTieuDe(nD8?.tenVi || nPn6?.tenVi || '', tenH4Fold)) pn6PosKws.add(k);
    }
    const coDuongTinh = pn6PosKws.size > 0 && [...pn6PosKws].some((k) => coCumTrongFold(qFold, k));
    if (coTuAnhEm || !coDuongTinh) {
      return {
        duDuKien: false,
        lyDo: 'CHUA_RO_PHAN_NHOM_CAP_DE_NHAM',
        cauHoi: dungCauHoiPhanNhomMotDong(h4, pn6, [...correctPn6], [e.essenceTestVi, e.legalBasisVi].filter(Boolean).join(' — ')),
      };
    }
  }

  // (iii) Kiểm tieuChi6 (xuong6 nếu bên gọi truyền vào + đánh giá tất định) & đối chiếu tiêu đề dương tính của từng tầng.
  if (s && Array.isArray(s.tieuChi6) && s.tieuChi6.length) {
    if (typeof xuong6 === 'function') {
      try {
        const x6 = xuong6(h4, productText, loadSoTay);
        if ((x6?.biTru || []).length || (x6?.loai || []).some((o) => nzDigits(o?.hs6) === pn6)) {
          return { duDuKien: false, lyDo: 'TIEU_CHI_6_LOAI_CUNG', cauHoi: null };
        }
      } catch { /* bỏ qua lỗi phụ của xuong6, vẫn chạy kiểm tất định bên dưới */ }
    }
    const mucPn6 = s.tieuChi6.filter((c) => c && nzDigits(c.hs6) === pn6 && !c.phanConLai);
    if (mucPn6.length) {
      // 1. Kiểm loại cứng (phủ định / dieuKienTru / điều kiện số-logic trái cứng).
      const rieng = typeof xuong6 === 'function' ? new Set(boMucCaNhom(s.tieuChi6)) : null; // câu loại trừ của cả nhóm: xuong6 ở trên đã xét (biTru)
      for (const c of mucPn6) {
        if (rieng && !rieng.has(c) && laTruCuaChuGiai(c)) continue;
        if (c.chieu === 'PHAI_KHONG' || c.op === 'KHONG') {
          if (Array.isArray(c.tuKhoa) && c.tuKhoa.some((k) => coCumTrongFold(qFold, k))) {
            return { duDuKien: false, lyDo: 'TIEU_CHI_6_LOAI_CUNG', cauHoi: null };
          }
        }
        if (Array.isArray(c.dieuKienTru) && c.dieuKienTru.some((k) => coCumTrongFold(qFold, k))) {
          return { duDuKien: false, lyDo: 'TIEU_CHI_6_LOAI_CUNG', cauHoi: null };
        }
        if (c.fact && c.op && !['TEN_LOAI', 'CONG_DUNG'].includes(c.op)) {
          try {
            if (trangThaiMuc6(c, d8, productText) === 'TRAI') {
              return { duDuKien: false, lyDo: 'TIEU_CHI_6_LOAI_CUNG', cauHoi: null };
            }
          } catch { /* bỏ qua khóa lạ */ }
        }
      }

      // 2. Kiểm từ khóa đối lập của phân nhóm anh em có tên cùng nhóm.
      const tuCuaMinh = new Set();
      for (const c of mucPn6) {
        if (c.chieu === 'PHAI_KHONG' || c.op === 'KHONG') continue;
        for (const k of moRongTuKhoa(c.tuKhoa || [])) tuCuaMinh.add(k);
      }
      const anhEmDoiLap = [];
      const theoSib = new Map();
      for (const c of s.tieuChi6) {
        const sib = nzDigits(c?.hs6);
        if (!sib || sib === pn6 || c.phanConLai || c.chieu === 'PHAI_KHONG' || c.op === 'KHONG') continue;
        if (!theoSib.has(sib)) theoSib.set(sib, []);
        theoSib.get(sib).push(c);
      }
      for (const [sib, dsMuc] of theoSib) {
        const kwsSib = [];
        for (const c of dsMuc) {
          for (const k of moRongTuKhoa(c.tuKhoa || [])) {
            if (!tuCuaMinh.has(k) && !TU_CHUNG_KHONG_PHAN_BIET.has(k)) kwsSib.push(k);
          }
        }
        if (kwsSib.some((k) => coCumTrongFold(qFold, k))) anhEmDoiLap.push(sib);
      }
      if (laTinhTienPn6 && CUM_QUAY_DOI_LAP.some((k) => coCumTrongFold(qFold, k))) {
        const pnQuay = dsPn6.find((p) => p !== pn6 && p.slice(0, 5) === pn6.slice(0, 5)) || dsPn6.find((p) => p !== pn6);
        if (pnQuay && !anhEmDoiLap.includes(pnQuay)) anhEmDoiLap.push(pnQuay);
      }
      if (anhEmDoiLap.length) {
        return {
          duDuKien: false,
          lyDo: 'MAU_THUAN_TIEU_CHI_PHAN_NHOM',
          cauHoi: dungCauHoiPhanNhomMotDong(h4, pn6, anhEmDoiLap),
        };
      }

      // 3. Kiểm xác nhận dương tính cho TỪNG tầng tiêu đề của pn6.
      const thieuMuc = [];
      const daKhopTuKhoa = new Set();
      for (const c of mucPn6) {
        if (c.chieu === 'PHAI_KHONG' || c.op === 'KHONG') continue;
        if (laDkTenNhom(c)) continue; // điều kiện của cả nhóm (vật liệu gia công): khách không nói thì bỏ qua; nói trái đã bị chặn ở bước 1
        if (Array.isArray(c.tuKhoa) && c.tuKhoa.length) {
          const moRong = moRongTuKhoa(c.tuKhoa);
          const khop = moRong.some((k) => coCumTrongFold(qFold, k));
          if (khop) {
            for (const k of c.tuKhoa) daKhopTuKhoa.add(confusionPairs.fold(k));
          } else {
            thieuMuc.push(c);
          }
        } else if (c.chuaSoHoa) {
          const tenH4Fold = confusionPairs.fold(hsTree.nodeOf(h4)?.tenVi || '');
          const cum = cumPhanBietTuTieuDe(c.trich || '', tenH4Fold);
          if (!cum.length || !cum.some((k) => coCumTrongFold(qFold, k))) thieuMuc.push(c);
        } else if (c.fact && c.op) {
          let tt = 'CHUA_BIET';
          try { tt = trangThaiMuc6(c, d8, productText) || 'CHUA_BIET'; } catch { tt = 'CHUA_BIET'; }
          if (tt !== 'THOA') thieuMuc.push(c);
        }
      }
      if (thieuMuc.length) {
        // Tìm các phân nhóm anh em có tên gần nhất (ưu tiên anh em chia sẻ tầng đã khớp như 8412.21 thủy lực vs 8412.31 khí nén).
        const cungTangKhop = [];
        const anhEmCoTen = [];
        for (const [sib, dsMuc] of theoSib) {
          const nSib = hsTree.nodeOf(sib);
          if (nSib?.loaiKhac || laPhanConLaiTieuDe(nSib?.tenVi)) continue;
          anhEmCoTen.push(sib);
          const sibRawKws = dsMuc.flatMap((m) => (m.tuKhoa || []).map((k) => confusionPairs.fold(k)));
          if (daKhopTuKhoa.size && sibRawKws.some((k) => daKhopTuKhoa.has(k))) cungTangKhop.push(sib);
        }
        const lienQuan = cungTangKhop.length ? cungTangKhop : anhEmCoTen;
        return {
          duDuKien: false,
          lyDo: 'THIEU_TIEU_CHI_PHAN_NHOM',
          cauHoi: dungCauHoiPhanNhomMotDong(h4, pn6, lienQuan),
        };
      }
      return { duDuKien: true, d8, pn6 };
    }
  }

  // Nhóm chưa có tieuChi6: chỉ đạt khi pn6 là phân nhóm duy nhất của h4, HOẶC productText khớp dương tính tiêu đề pn6/d8
  // (và không khớp tiêu đề riêng của phân nhóm anh em có tên khác).
  if (dsPn6.length === 1) return { duDuKien: true, d8, pn6 };

  const tenH4Fold = confusionPairs.fold(hsTree.nodeOf(h4)?.tenVi || '');
  const cumPn6 = moRongTuKhoa(cumPhanBietTuTieuDe(nD8?.tenVi || nPn6?.tenVi || '', tenH4Fold));
  const cumCha5 = (nCha5 && nCha5.cap === 'NHOM_MOT_GACH' && nCha5.tenVi)
    ? moRongTuKhoa(cumPhanBietTuTieuDe(nCha5.tenVi, tenH4Fold))
    : [];

  const khopPn6 = cumPn6.length > 0 && cumPn6.some((k) => coCumTrongFold(qFold, k));
  const khopCha5 = !cumCha5.length || cumCha5.some((k) => coCumTrongFold(qFold, k));
  const tapCumMinh = new Set([...cumPn6, ...cumCha5]);

  const anhEmKhop = [];
  for (const sib of dsPn6) {
    if (sib === pn6) continue;
    const nSib = hsTree.nodeOf(sib);
    if (!nSib || nSib.loaiKhac || laPhanConLaiTieuDe(nSib.tenVi)) continue;
    const cumSib = moRongTuKhoa(cumPhanBietTuTieuDe(nSib.tenVi || '', tenH4Fold)).filter((k) => !tapCumMinh.has(k));
    if (cumSib.some((k) => coCumTrongFold(qFold, k))) anhEmKhop.push(sib);
  }

  if (!khopPn6 || !khopCha5 || anhEmKhop.length) {
    const anhEmCoTen = dsPn6.filter((p) => {
      if (p === pn6) return false;
      const n = hsTree.nodeOf(p);
      return Boolean(n && !n.loaiKhac && !laPhanConLaiTieuDe(n.tenVi));
    });
    const lienQuan = anhEmKhop.length ? anhEmKhop : anhEmCoTen;
    return {
      duDuKien: false,
      lyDo: anhEmKhop.length ? 'MAU_THUAN_TIEU_CHI_PHAN_NHOM' : 'THIEU_TIEU_CHI_PHAN_NHOM',
      cauHoi: dungCauHoiPhanNhomMotDong(h4, pn6, lienQuan),
    };
  }

  return { duDuKien: true, d8, pn6 };
}

module.exports = { cauHoiChoKhach, cauHoiSoTay, gotNgoacViDuChung, FACT_LABELS, MATERIAL_OPTIONS, laCauHoiHeThong8So, cauHoiTuDieuKien, laChuyenXepMa, cauKhiChuaCoMa, kiemRanhGioiMotDong8, cauChonCon, cauChonGiua, cauCoKhong, cauNhanMot, cauChonPhanNhom, cauGui, nhanLuaChon, laDuoi, maCuaLuaChon, boChuThich, NHAN_CON_LAI };
