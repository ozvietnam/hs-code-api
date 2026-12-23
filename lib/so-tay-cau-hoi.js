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
 * có–không và không nêu số nhóm, số mã (ADR-0012); mã nằm ở `ungVienPhanBiet`. Cổng hoặc khuôn câu lạ → trả nguyên câu cũ (không tự chế).
 */
// Câu của cổng do máy dựng từ chữ biểu và một con số: ngắn. Chặn độ dài để mọi phép khớp bên dưới tuyến tính với chuỗi bất kỳ.
const TRAN_CAU_CONG = 2000;
function cauHoiChoKhach(c) {
  const cu = String(c?.questionVi || '').slice(0, TRAN_CAU_CONG);
  if (c?.gate === 'SO_TAY_LOAI_TRU') {
    const m = cu.match(/^Hàng có thuộc diện "([\s\S]+)" không\? Nếu có → /u);
    if (m) {
      // Cổng cắt chữ sổ tay còn 120 ký tự trước khi tới đây: tìm lại bản ghi để làm sạch TRỌN câu rồi mới cắt (cắt trước thì còn mẩu "thuộc nhóm 90.…").
      const s = loadSoTay(String(c.h4 || ''));
      const banGhi = (Array.isArray(s?.loaiTru) ? s.loaiTru : []).find((x) => x && x.dieuKien && clip(x.dieuKien, 120) === m[1]);
      const kq = banGhi ? chuBanGhiSoTay(s, banGhi, 'dieuKien', 120) : lamSachCoKiem(m[1], { dich: [c.h4, ...maTrong(cu.slice(m[0].length).split(';')[0])], khung: 120, nhom: c.h4 });
      return `Hàng có phải là "${clip(kq.chu, 120)}" không?`;
    }
  }
  if (c?.gate === 'SO_TAY_NGUONG') {
    const m = cu.match(/^Hồ sơ ghi (.+?) — trái ngưỡng ([<>]=?) (\S+) của/u);
    const CHU = { '<=': 'không quá', '<': 'dưới', '>=': 'từ', '>': 'trên' };
    const ngoai = String(c.reasonVi || '').slice(0, TRAN_CAU_CONG).match(/\(ngoại lệ không giới hạn: (.+)\)\.$/u)?.[1];
    if (m) return `Thông số hàng là ${m[1]}, trong khi loại hàng này phải ${CHU[m[2]]} ${m[3]}. ${ngoai ? `Hàng có thuộc trường hợp ngoại lệ "${ngoai}" không?` : 'Hàng có thuộc trường hợp ngoại lệ nào không?'}`;
    // "Hàng là <tên> có thông số <số đo> (<= ngưỡng) phải xét phân nhóm …": dò bằng vị trí, không dùng ba bộ lượng từ lồng nhau.
    const i1 = cu.startsWith('Hàng là ') ? cu.indexOf(' có thông số ', 9) : -1;
    const i2 = i1 > 0 ? cu.slice(i1 + 14).search(/ \([<>]=? /u) : -1;
    if (i2 >= 0 && cu.indexOf(') phải xét phân nhóm ', i1 + 14 + i2) > 0) return `Hàng có đúng là ${cu.slice(8, i1 + 14 + i2)} không?`;
  }
  if (c?.gate === 'SO_TAY_BO_PHAN') {
    if (/^Hàng là bộ phận rời hay máy\/hàng hoàn chỉnh\?/u.test(cu)) return 'Hàng có phải là bộ phận rời (không phải hàng hoàn chỉnh) không?';
    if (/^Hàng là thiết bị hoàn chỉnh hay bộ phận rời\?/u.test(cu)) return 'Hàng có phải là thiết bị hoàn chỉnh (không phải bộ phận, phụ tùng rời) không?';
  }
  if (c?.gate === 'SO_TAY_DONG8') {
    const m = cu.match(/^Hàng có phải "([\s\S]+)" \(dòng (\d+)\) không\?/u);
    if (m) {
      const tenDay = String(taxData[m[2]]?.vn || '').replace(/^[-\s–]+/, '');
      return `Hàng có phải là "${clip(lamSachCoKiem(clip(tenDay, 80) === m[1] ? tenDay : m[1], { dich: [], khung: 80 }).chu, 80)}" không?`;
    }
  }
  return cu;
}
/** Câu của cổng loại trừ như trước đây, có nêu nhóm đích: chỉ dùng khi câu không nêu nhóm trùng chữ với câu của một cổng khác đích. */
function cauCongKieuCu(c) {
  const cu = String(c?.questionVi || '').slice(0, TRAN_CAU_CONG);
  const h4 = String(c?.h4 || '').replace(/\D/g, '');
  const m = c?.gate === 'SO_TAY_LOAI_TRU' ? cu.match(/^Hàng có thuộc diện "([\s\S]+)" không\? Nếu có → (nhóm [^;]+); nếu không →/u) : null;
  return m ? `Hàng có phải là "${m[1]}" không? (Có → ${m[2]}; Không → vẫn xét ${h4.length === 4 ? `nhóm ${h4.slice(0, 2)}.${h4.slice(2)}` : 'nhóm đang xét'}.)` : cauHoiChoKhach(c);
}
/**
 * Câu hỏi khách của các cổng trong CÙNG một lượt (bất biến d): hai cổng khác đích mà câu không nêu nhóm trùng chữ nhau thì khách
 * không phân biệt được, nên các câu đó quay về câu kiểu cũ `kieuCu(c)`.
 */
function cauHoiCacCong(ds, kieuCu = cauCongKieuCu) {
  const cau = (ds || []).map(cauHoiChoKhach);
  const theo = new Map();
  cau.forEach((q, i) => { const k = chuanTrung(q); if (!theo.has(k)) theo.set(k, []); theo.get(k).push(i); });
  for (const nhom of theo.values()) {
    if (nhom.length > 1 && new Set(nhom.map((i) => `${ds[i]?.gate}|${ds[i]?.target}`)).size > 1) for (const i of nhom) cau[i] = kieuCu(ds[i]);
  }
  return cau;
}
/** Các mã mà câu trả lời phân định: mã đang xét và mã đích ghi trong câu của cổng ("8501.10" là phân nhóm 850110, không phải nhóm 01.10). */
const maCuaCong = (c, code) => [...new Set([String(code || ''), ...(String(c.questionVi || '').slice(0, TRAN_CAU_CONG).replace(/"[^"]*"/gu, '').match(/(?<![\d.])(?:\d{8}|\d{6}|\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2})(?![\d.])/gu) || []).map((x) => x.replace(/\./g, '')).filter((x) => coTrongBieu(x.slice(0, 4)))])].filter((x) => /^\d{4,8}$/.test(x));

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
    const cauCong = cauHoiCacCong(g.challenges);
    for (const [i, c] of g.challenges.entries()) {
      const legal = Array.isArray(c.legal) && c.legal[0] ? c.legal[0] : null;
      add({ key: `gate_${c.gate}${c.target ? `_${c.target}` : ''}`, questionVi: cauCong[i], type: 'choice', options: ['Có', 'Không', 'Chưa rõ'], ungVienPhanBiet: maCuaCong(c, code), required: false, askStaff: true, loai: 'CONG', nguon: legal && legal.nguon, trich: legal && legal.trich });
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
    if (q.ungVienPhanBiet?.length) o.ungVienPhanBiet = q.ungVienPhanBiet;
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

// ───────────────────────── Làm sạch chữ trước khi hỏi khách (ADR-0012), có máy kiểm ─────────────────────────
// Khách chỉ biết món hàng, không biết số nhóm, số chú giải. MỘT hàm cho mọi kênh: sửa TẠI CHỖ từng dẫn chiếu của biểu thuế
// (số nhóm, phân nhóm, chương, phần, chú giải, dấu chú thích), rồi máy kiểm bất biến trên chính cặp (gốc, sạch):
//   a. chỉ dấu vết dẫn chiếu và từ nối dẫn tới nó được biến mất; mọi chữ khác của câu gốc còn đủ, đúng thứ tự;
//   b. câu sạch không còn dẫn chiếu nào;
//   c. không vế nào kết thúc bằng từ chức năng mà ở câu gốc sau từ đó còn nội dung;
//   d. hai câu khác đích không trùng chữ sau khi làm sạch (kiểm ở mức sổ tay và ở mức một lượt trả lời);
//   e. câu đã bỏ dẫn chiếu không được chỉ còn lặp lại tên của chính nhóm, chương đang xét (hàng nào của nhóm cũng trả lời Có).
// Không qua kiểm thì trả nguyên chữ gốc như trước đây (xấu nhưng đúng nghĩa); cổng máy trong scripts/test-cau-hoi-cho-khach.mjs đếm số câu đó.
const TU_CHUNG = new Set('hàng hoá hóa mặt sản phẩm vật dụng cụ thiết bị đồ các những khác và hoặc có phải không món này được thuộc'.split(' '));
const soTuGoiTen = (chu) => new Set(chuCua(chu.toLowerCase()).filter((w) => !TU_CHUNG.has(w))).size;
/** Dấu chú thích của biểu thuế "(SEN)", "(*)", "(1)": khách không biết là gì. "(1) … (2) …" là đánh số các ý thì giữ; "Phần (I)(B)(4)" là số của điều khoản, không phải dấu chú thích. */
function boDauChuThich(chu) {
  const s = String(chu || '').replace(/\s?\((?:SEN|\*{1,3})\)/giu, '');
  const i1 = s.indexOf('(1)');
  return i1 < 0 || s.indexOf('(2)', i1) > i1 ? s : s.replace(/(?<=[\p{L})])(?<!\((?:[A-Z]|[IVX]{2,4})\))\s?\(1\)/gu, '');
}

// ── Tìm dẫn chiếu ──
const MA_CAU = '(?:\\d{2}\\.\\d{2}(?:\\.\\d{2}){0,2}|\\d{4}\\.\\d{2}(?:\\.\\d{2})?|\\d{6}(?:\\d{2})?)';
const HET_MA = '(?!\\d|[.,]\\d)';
const NOI_MA = '(?: ?[,/–-] ?| hoặc | hay | và | đến | tới )';
const TU_MA = '(?:phân nhóm|nhóm|mã hs|mã hàng|mã|dòng|heading)';
const RE_DAN_CHIEU = new RegExp([
  `(?<chuGiai>(?:các )?chú giải(?: (?:phân nhóm|loại trừ|bổ sung|chi tiết|tổng quát))*(?: \\d+)?(?: ?\\([a-zđ\\d]+\\))*(?:,? (?:của |thuộc |tại )?(?:(?:phân )?nhóm (?:này|${MA_CAU})|(?:chương|phần) (?:này|\\d{1,2}|[ivx]+)(?![\\p{L}\\d])))?)`,
  `(?<nhom>(?:các )?${TU_MA} ?(?:từ )?(?:${MA_CAU}|\\d{4})${HET_MA}(?:${NOI_MA}(?:(?:các )?${TU_MA} ?)?(?:${MA_CAU}|\\d{4})${HET_MA})*)`,
  `(?<chuong>(?:các )?(?:chương|phần) (?:\\d{1,2}|[ivx]+)(?![\\p{L}\\d])(?:(?:, | hoặc | và | đến )(?:chương |phần )?(?:\\d{1,2}|[ivx]+)(?![\\p{L}\\d.]))*)`,
  `(?<tran>${MA_CAU}${HET_MA}(?:${NOI_MA}${MA_CAU}${HET_MA})*)`,
].map((x) => `(?<![\\p{L}\\d.,])${x}`).join('|'), 'giu');
// Số đo đứng sau thì con số là thông số của hàng, không phải mã ("12.50 mm").
const RE_DON_VI_SAU = /^ ?(?:mm|cm|dm|m|km|kg|g|mg|tấn|w|kw|kva|v|kv|a|ma|l|lít|ml|cc|\u0025|°|độ|decitex|tex|micron|μm|µm|psi|mpa|kpa|bar|hz|khz|mhz|inch|lần|giờ|phút|giây|usd|đồng|m2|m3|m²|m³|vòng)(?![\p{L}])/iu;
// Dẫn tới mục của chú giải chi tiết, quy tắc phân loại: không có tên hàng nào để thay, câu chứa chúng giữ nguyên bản gốc.
const RE_DAN_KHONG_TEN = /(?<![\p{L}])(?:mục|phần|đoạn|điểm|khoản)\s*\([A-Za-zĐđ\d]+\)|(?<![\p{L}])quy tắc\s*\d|(?<![\p{L}])GIR(?![\p{L}])/iu;
const coTrongBieu = (ma) => { try { return Boolean(hsTree.nodeOf(ma)); } catch { return false; } };

/** Mọi dẫn chiếu trong `chu`: [{i, j, loai: chuGiai|nhom|chuong|tran, ma: [mã hoặc 'P:XI'], khoang}]. Chữ thường "phần xi" (xi măng), "2 phần 3" không phải dẫn chiếu. */
function timDanChieu(chu) {
  const ds = [];
  for (const m of chu.matchAll(RE_DAN_CHIEU)) {
    const ca = m[0]; const i = m.index; const j = i + ca.length; const g = m.groups;
    if (g.chuGiai != null) { ds.push({ i, j, loai: 'chuGiai', ma: [], khoang: false }); continue; }
    if (g.chuong != null) {
      const la = /^(?:các )?phần/iu.test(ca);
      const so = [...ca.matchAll(/(?<![\p{L}\d])(\d{1,2}|[IVXivx]+)(?![\p{L}\d])/gu)].map((x) => x[1]);
      if (so.some((x) => /^[ivx]+$/iu.test(x) && !/^[IVX]+$/u.test(x))) continue; // số La Mã phải viết hoa
      if (la && so.some((x) => /^\d/.test(x)) && !/^(?:[Cc]ác )?(?:Phần|PHẦN)/u.test(ca)) continue; // "2 phần 3" là phân số
      const ma = so.map((x) => (/^\d/.test(x) ? (la ? null : x.padStart(2, '0')) : (la ? `P:${x}` : null)));
      ds.push({ i, j, loai: 'chuong', ma, khoang: / đến /iu.test(ca) });
      continue;
    }
    const ma = (ca.match(new RegExp(`${MA_CAU}|\\d{4}`, 'gu')) || []).map((x) => x.replace(/\D/g, ''));
    if (g.nhom != null) {
      if (/^(?:các )?dòng/iu.test(ca) && ma.some((x) => x.length < 6)) continue; // "dòng 2020" là dòng máy
    } else if (!ma.every((x) => coTrongBieu(x.slice(0, 4))) || RE_DON_VI_SAU.test(chu.slice(j, j + 12))) continue; // số trần: phải là mã có trong biểu, không kèm đơn vị đo
    ds.push({ i, j, loai: g.nhom != null ? 'nhom' : 'tran', ma, khoang: /(?: đến | tới | từ |\d ?[–-] ?\d)/iu.test(ca) });
  }
  return ds;
}

// ── Sửa tại chỗ ──
// Lời dẫn chỉ nói hàng ĐƯỢC XẾP vào đâu: bỏ được cùng dẫn chiếu khi nó là lời ghi nguồn đứng cuối vế.
const RE_LOI_DAN = /(?<![\p{L}])(?:(?:(?:sẽ|vẫn|cũng|đều|đã|thường|có thể) )*(?:được )?(?:phân loại|xếp loại|xếp|phân|chuyển|đưa|dẫn)(?: riêng)? (?:vào|trong|sang|ở|tại|theo|về)|(?:(?:vẫn|cũng|đều) )?thuộc(?: về)?|của|trong|theo|tại|ở|xem|→) ?$/iu;
const RE_HET_VE = /^\s*(?:$|[),;:…?—]|\.(?!\d)|không\s*\?\s*$|["”](?:\s|$))/u;
// Từ chức năng: đứng cuối vế thì vế cụt. Một danh sách dùng cho cả phần sửa (không xoá dẫn chiếu đứng sau chúng) và máy kiểm (bất biến c).
const TU_CHUC_NANG = new Set('không chưa chẳng trừ ngoài hoặc hay và với cùng tại ở từ đến tới vào sang thuộc theo của trong như là cho bằng bởi do vì nếu khi mà nhưng thì nêu ghi xếp xem gồm được bị các những để về ra vẫn'.split(' '));
// Cụm hai chữ cần một bổ ngữ đứng sau: động từ dẫn ("mô tả trong …") và danh từ chỉ quy phạm ("các yêu cầu của …", "phạm vi của …").
const CUM_CHUC_NANG = new Set(['mô tả', 'quy định', 'định nghĩa', 'đề cập', 'nhắc đến', 'phân loại', 'đáp ứng', 'bao gồm', 'kể cả', 'ví dụ', 'lần lượt', 'chi tiết', 'thỏa mãn', 'thoả mãn', 'phù hợp', 'tương ứng', 'yêu cầu', 'điều kiện', 'tiêu chí', 'tiêu chuẩn', 'khái niệm', 'phạm vi', 'nội dung', 'điều khoản', 'danh mục', 'ý nghĩa', 'các loại', 'những loại', 'mọi loại', 'một loại', 'trừ loại', 'là loại', 'xếp loại']);
// Từ ghép là tên vật, tên chất: âm tiết cuối trùng một từ chức năng nhưng cả cụm là nội dung ("kim loại" đã không còn tính vì "loại" chỉ tính trong cụm).
const CUM_NOI_DUNG = new Set(['điện từ', 'da thuộc', 'chân không', 'hàng không', 'kèm theo', 'thăng bằng', 'cân bằng', 'nhiễm từ', 'băng từ', 'đĩa từ', 'thẻ từ', 'xe máy']);
// Danh từ chung: đứng một mình thì chưa nói là hàng gì ("các mặt hàng thuộc nhóm 95.03", "bộ phận của máy thuộc nhóm 84.71"); dẫn chiếu theo sau chính là phần xác định nó.
const DANH_CHUNG = new Set(['hàng', 'máy', 'xe']);
const CUM_DANH_CHUNG = new Set(['mặt hàng', 'hàng hoá', 'hàng hóa', 'sản phẩm', 'chế phẩm', 'thiết bị', 'máy móc', 'dụng cụ', 'phương tiện', 'vật liệu', 'nguyên liệu', 'đồ dùng', 'vật phẩm', 'đồ vật', 'bộ phận', 'phụ tùng', 'phụ kiện', 'linh kiện']);
const tuCuoi = (chu) => (String(chu).toLowerCase().match(/\p{L}[\p{L}\p{M}]*|\d+(?:[.,]\d+)*/gu) || []).slice(-3);
/**
 * Các từ cuối của một vế (tối đa ba) có cần một bổ ngữ đứng sau không: từ chức năng, động từ dẫn, danh từ chỉ quy phạm, danh từ chung
 * (kể cả khi kèm chữ "khác": "các sản phẩm khác thuộc nhóm …"). Vế rỗng cũng tính là cần. Dùng chung cho phần sửa và máy kiểm.
 */
function canBoNgu(ds) {
  const t = ds.length > 1 && ds[ds.length - 1] === 'khác' ? ds.slice(0, -1) : ds;
  const tu = t[t.length - 1]; const truoc = t.length > 1 ? t[t.length - 2] : '';
  if (!tu) return true;
  const cum = `${truoc} ${tu}`;
  if (CUM_CHUC_NANG.has(cum) || CUM_DANH_CHUNG.has(cum)) return true;
  if (CUM_NOI_DUNG.has(cum)) return false;
  return TU_CHUC_NANG.has(tu) || DANH_CHUNG.has(tu) || (tu === 'loại' && !truoc);
}
const ketBangChucNang = (chu) => canBoNgu(tuCuoi(chu));
const cungNhanh = (a, b) => a.startsWith(b) || b.startsWith(a);

/**
 * Tên ngắn của một mã để thay vào câu, hoặc '' khi không có tên đáng tin. Tiêu đề nhiều vế ngăn bằng ";": lấy vế có chung chữ với câu
 * (30.02 với "vi sinh nuôi cấy" là vế vắc xin, không phải "máu người"; vế đứng sau phải chung ít nhất hai chữ); không vế nào chung chữ với câu thì chỉ nhóm một vế, chương, phần mới
 * có tên (38.24 không phải lúc nào cũng là "chất gắn đã điều chế dùng cho khuôn đúc"). Tên bị cắt bớt thì kết bằng "…".
 */
function tenThayMa(ma, tuCau) {
  let nut = null; try { nut = hsTree.nodeOf(ma); } catch { nut = null; }
  const day = String(nut?.tenVi || '').normalize('NFC').replace(/^\(?\d{2}\.?\d{2}\.?\s*(?:[-–]\s*)?/u, '');
  if (!day || /^[-\s]*loại khác\s*$/iu.test(day)) return '';
  const chung = (v) => new Set(chuCua(v.toLowerCase()).filter((w) => tuCau.has(w))).size;
  const ve = day.split(/\s*;\s*/u).filter(Boolean);
  let chon = ve[0]; let diem = chung(ve[0]); let veSau = false;
  for (const v of ve.slice(1)) { const d = chung(v); if (d > diem && !conDanChieu(v)) { diem = d; chon = v; veSau = true; } }
  if (ve.length > 1 && diem === 0 && String(ma).replace(/\D/g, '').length === 4 && !String(ma).startsWith('P:')) return '';
  // Vế đứng sau chỉ chung với câu đúng một chữ ("Cảm biến quang" với 85.36 "…; đầu nối dùng cho sợi quang…") thì chưa đủ để nói câu nói về vế đó.
  if (veSau && diem < 2) return '';
  // Bỏ phần trong ngoặc và phần "kể cả …", "trừ …" của vế đã chọn; tên dừng trước dẫn chiếu sang nhóm khác.
  const goc = boDauChuThich(chon).replace(/\s*\([^()]*\)/gu, '');
  const truocDan = goc.split(/\s*[(:]|, (?:kể cả|trừ|có hoặc|đã hoặc|bao gồm)/u)[0];
  let ten = truocDan.split(/,? (?:(?:thuộc|của|trong|ở) )?(?:các )?(?:phân )?nhóm (?:từ )?(?:đến )?\d|,? (?:đã nêu |ghi )?(?:tại|trong) Chú giải/u)[0];
  // Tên bị cắt ở một dẫn chiếu nằm trong vế loại trừ ("Chất đồng vị trừ các đồng vị thuộc nhóm 28.44"): bỏ luôn vế loại trừ dở dang đó.
  if (ten.length < truocDan.length) ten = ten.replace(/,? (?:ngoại trừ|trừ|không kể|ngoài) [^,;]*$/u, '');
  ten = ten.replace(/[\s,.]+$/u, '');
  if (!ten || conDanChieu(ten) || ketBangChucNang(ten)) return '';
  const gon = ten.length <= 90 ? ten : ten.slice(0, 91).replace(/[\s,]+\S*$/u, '');
  return `${gon[0].toLowerCase()}${gon.slice(1)}${gon.length < ten.length ? '…' : ''}`;
}
const TRAN_TEN_THAY = 3;
// "nhóm 84.14" gọi bằng tên nhóm; "phân nhóm 2905.44" gọi bằng tên của chính phân nhóm đó; chương, phần gọi bằng tên chương, phần.
const maDeGoi = (d, m) => (d.loai === 'chuong' || m.length > 4 ? m : m.slice(0, 4));
/** Chữ thay cho một dẫn chiếu, hoặc null khi không gọi được bằng tên (chú giải, khoảng "từ … đến …", quá nhiều mã, mã không có tên). */
function chuThayDan(d, tenCua) {
  if (d.loai === 'chuGiai' || d.khoang || !d.ma.length || d.ma.length > TRAN_TEN_THAY || d.ma.some((m) => !m)) return null;
  const ten = [...new Set(d.ma.map((m) => tenCua(maDeGoi(d, m))))];
  return ten.every(Boolean) ? ten.map((t) => `‘${t}’`).join(', ') : null;
}
const gonDau = (t) => t.replace(/\(\s+/gu, '(').replace(/\s+\)/gu, ')').replace(/\(\s*[,;:]\s*/gu, '(').replace(/\s*[,;:]\s*\)/gu, ')').replace(/ ?\(\s*\)/gu, '').replace(/ ?\(\s*…\s*\)?\s*$/u, '…').replace(/[,;:]\s*…/gu, '…')
  .replace(/ {2,}/g, ' ').replace(/ ([,.;:?])/g, '$1').replace(/,(?:\s*[,;])+/g, ',').replace(/;(?:\s*[,;])+/g, ';').replace(/^[ ,.;:–-]+/, '').replace(/[ ,;:–-]+([.?]?)$/, '$1').trim();

/**
 * Chữ đã sửa, hoặc null khi có dẫn chiếu không sửa được. `dich`: các mã mà câu này dẫn tới (nhóm đích của bản ghi sổ tay); dẫn chiếu
 * tới đúng các mã đó đứng cuối vế là lời ghi nguồn, bỏ được. null: không rõ đích, coi mọi lời ghi nguồn cuối vế là bỏ được.
 */
function suaDanChieu(goc, dich, uuTienTen) {
  let t = boDauChuThich(goc);
  if (RE_DAN_KHONG_TEN.test(t)) return null;
  // Ngoặc chỉ chứa dẫn chiếu ("(nhóm 42.06)", "(xem nhóm 85.39, 85.40)", "(→85.22)") là lời ghi nguồn: bỏ cả ngoặc.
  // Ngoặc còn chữ khác (vế loại trừ, điều kiện) không bao giờ bị bỏ cả ngoặc: dẫn chiếu trong đó được sửa như ngoài ngoặc.
  t = t.replace(/ ?\(([^()]*)\)/gu, (ca, trong) => {
    const dan = timDanChieu(trong); if (!dan.length) return ca;
    let du = trong; for (let k = dan.length - 1; k >= 0; k -= 1) du = du.slice(0, dan[k].i) + du.slice(dan[k].j);
    return /[\p{L}\d]/u.test(du.replace(/(?<![\p{L}])(?:xem|ví dụ|tức là|tức|như|thuộc|của|trong|theo|tại|ở|vào|sang|và|hoặc|hay|các)(?![\p{L}])/giu, '')) ? ca : '';
  });
  const ds = timDanChieu(t);
  // Tên hàng của từng mã: chọn theo chữ của chính câu này, tính một lần cho cả câu.
  const tuCau = new Set(chuCua(t.toLowerCase()).filter((w) => w.length >= 2 && !TU_CHUNG.has(w) && !TU_CHUC_NANG.has(w)));
  const nhoTen = new Map();
  const tenCua = (ma) => { if (!nhoTen.has(ma)) nhoTen.set(ma, tenThayMa(ma, tuCau)); return nhoTen.get(ma); };
  const chuThuong = t.toLowerCase();
  // Lời dẫn đứng sát trước từng dẫn chiếu, và chỗ kết thúc của chữ đứng trước nó. Chuỗi dẫn chiếu liền nhau ("… theo Chú giải 7 Chương 90
  // thuộc nhóm 90.32") dùng chung chữ đứng trước cả chuỗi. Tính một lượt từ trái sang trên cửa sổ ngắn, để câu dài bao nhiêu cũng tuyến tính.
  const CUA_SO = 80;
  const vao = ds.map((d) => { const loi = RE_LOI_DAN.exec(t.slice(Math.max(0, d.i - CUA_SO), d.i))?.[0] || ''; return { loi, tu: d.i - loi.length }; });
  const hetTruoc = [];
  ds.forEach((d, k) => { hetTruoc[k] = k > 0 && /^[\s,;/]*$/u.test(t.slice(ds[k - 1].j, vao[k].tu)) ? hetTruoc[k - 1] : vao[k].tu; });
  const chuTruoc = ds.map((d, k) => t.slice(Math.max(0, hetTruoc[k] - CUA_SO), hetTruoc[k]));
  let daXoa = false;
  for (let k = ds.length - 1; k >= 0; k -= 1) {
    const d = ds[k]; const trai = t.slice(0, d.i); const phai = t.slice(d.j);
    const loiDan = vao[k].loi; const truoc = chuTruoc[k];
    const trongDich = d.loai === 'chuGiai' || dich == null || (d.ma.length > 0 && d.ma.every((m) => m && dich.some((x) => cungNhanh(String(x), m))));
    // Lời dẫn có trợ từ ("được phân loại vào", "sẽ thuộc", "vẫn xếp vào") là vị ngữ của vế: chỉ bỏ được khi bỏ trọn vế đó (lời dẫn đứng
    // ngay đầu vế); bỏ giữa vế thì chủ ngữ trơ lại ("Khi đã nấu, những loại da như vậy được phân loại vào nhóm 16.02").
    const laViNgu = /(?<![\p{L}])(?:sẽ|vẫn|cũng|đều|đã|thường|có thể|được) /iu.test(loiDan);
    const xoaDuoc = Boolean(loiDan) && RE_HET_VE.test(phai) && !ketBangChucNang(truoc) && trongDich && (!laViNgu || /[,;]\s*$/u.test(truoc));
    const thay = chuThayDan(d, tenCua);
    // Lượt hai (bỏ hết thì câu còn quá ít chữ để nhận ra món, "Dầu thuộc nhóm 15.09"): lời ghi nguồn cũng thay bằng tên, trừ khi tên đó
    // đã nằm sẵn trong câu ("Thuốc thuộc nhóm 30.03"). Không có tên đáng tin thì không sửa được câu này.
    if (xoaDuoc && uuTienTen && thay == null && d.loai !== 'chuGiai') return null;
    const tenMoi = uuTienTen && thay && d.ma.some((m) => !chuThuong.includes(tenCua(maDeGoi(d, m)).replace(/…$/u, '')));
    if (xoaDuoc && !tenMoi) {
      if (d.loai !== 'chuGiai') daXoa = true;
      t = trai.slice(0, trai.length - loiDan.length).replace(/\s+$/u, '') + phai;
      continue;
    }
    if (thay == null) return null;
    t = trai + thay + phai;
  }
  return { chu: gonDau(t), daXoa };
}

// ── Máy kiểm bất biến: chỉ đọc cặp (gốc, sạch), không dùng lại bước nào của phần sửa ──
const KHUON_DAN_CHIEU = [
  /(?<![\p{L}])(?:phân nhóm|nhóm|mã hs|mã hàng|heading)\s*\d/iu, /(?<![\p{L}])mã\s*\d{4}/iu, /(?<![\p{L}])dòng\s*(?:\d{4}\.\d{2}|\d{6})/iu,
  /(?<![\p{L}])chương\s+\d/iu, /(?<![\p{L}])(?:[Cc]hương|CHƯƠNG|[Pp]hần|PHẦN)\s+[IVX]+(?![\p{L}\d])/u, /(?<![\p{L}])(?:Phần|PHẦN)\s+\d/u,
  /(?<![\p{L}])chú giải(?![\p{L}])/iu, /(?<![\p{L}])quy tắc\s*\d/iu, /(?<![\p{L}])(?:mục|phần|đoạn|điểm|khoản)\s*\([A-Za-zĐđ\d]+\)/iu,
  /\((?:SEN|\*+)\)/iu, /→\s*\d/u,
];
/** Câu còn dẫn chiếu của biểu thuế không (bất biến b). Số trần "NN.NN" chỉ tính khi là nhóm có trong biểu và không kèm đơn vị đo. */
function conDanChieu(chu) {
  const s = String(chu || '');
  if (KHUON_DAN_CHIEU.some((k) => k.test(s))) return true;
  const i1 = s.indexOf('(1)');
  if (i1 > 0 && s.indexOf('(2)', i1) < 0 && /(?<=[\p{L})])(?<!\((?:[A-Z]|[IVX]{2,4})\))\s?\(1\)/u.test(s)) return true;
  for (const m of s.matchAll(/(?<![\d.,\p{L}])(\d{2})\.?(\d{2})(?:\.\d{2}){0,2}(?!\d|[.,]\d)/gu)) {
    if (m[0].includes('.') && coTrongBieu(m[1] + m[2]) && !RE_DON_VI_SAU.test(s.slice(m.index + m[0].length, m.index + m[0].length + 12))) return true;
  }
  return false;
}
const RE_TU_KIEM = /\uE000+|\p{L}[\p{L}\p{M}]*|\d+(?:[.,]\d+)*|\*/gu;
const RE_NGAT_VE = /[,;:()?!…—]|\.(?!\d)|\s[-–]\s/u;
/** Các từ của câu kèm việc từ đó có đứng cuối một vế không. Tên hàng chèn vào câu sạch (‘…’ không có trong câu gốc) tính là MỘT từ nội dung. */
function tachTuVe(chu, goc = null) {
  // Che tên hàng bằng ký tự riêng. Dò cặp ‘ ’ bằng indexOf (không dùng regex "‘[^’]*’": chuỗi toàn dấu ‘ làm nó chạy bậc hai).
  let che = chu;
  if (goc != null && chu.includes('‘')) {
    che = '';
    for (let i = 0; ;) {
      const a = chu.indexOf('‘', i); const b = a < 0 ? -1 : chu.indexOf('’', a + 1);
      if (b < 0) { che += chu.slice(i); break; }
      const m = chu.slice(a, b + 1);
      che += chu.slice(i, a) + (goc.includes(m) ? m : '\uE000'.repeat(m.length)); i = b + 1;
    }
  }
  const ds = [...che.matchAll(RE_TU_KIEM)].map((m) => ({ tho: chu.slice(m.index, m.index + m[0].length), w: m[0].toLowerCase(), i: m.index, j: m.index + m[0].length, ten: m[0][0] === '\uE000' }));
  ds.forEach((t, k) => { t.hetVe = k === ds.length - 1 || RE_NGAT_VE.test(che.slice(t.j, ds[k + 1].i)); });
  return ds;
}
// Chữ được phép biến mất CÙNG một dẫn chiếu: tên loại dẫn chiếu và lời dẫn tới nó. Từ phủ định, loại trừ ("không", "trừ", "ngoài") không bao giờ nằm trong số này.
const TU_BO_DUOC = new Set('nhóm phân chương phần chú giải mục các heading mã hs dòng này của thuộc về trong theo tại ở vào sang xem vẫn cũng đều đã sẽ thường có thể được loại xếp chuyển đưa dẫn riêng hoặc hay và đến tới từ sen tổng quát bổ sung chi tiết ví dụ'.split(' '));
const TU_NOI_MA = new Set(['hoặc', 'hay', 'và', 'đến', 'tới', 'từ', 'các']);
const TRO_TU_VI_NGU = new Set(['sẽ', 'vẫn', 'cũng', 'đều', 'đã', 'thường', 'được']);
const RE_MA_KIEM = /^(?:\d{2}\.\d{2}(?:\.\d{2}){0,2}|\d{4}\.\d{2}(?:\.\d{2})?|\d{6}|\d{8})$/u;
/** Một đoạn chữ gốc liền nhau bị bỏ có đúng là dẫn chiếu kèm lời dẫn không (bất biến a). */
function doanLaDanChieu(doan, goc, sau2 = goc.lastIndexOf('(2)')) {
  let coLoi = false; let truoc = ''; let truocTho = '';
  for (const t of doan) {
    if (/^\d/.test(t.w)) {
      const dauChuThich = t.w === '1' && goc[t.i - 1] === '(' && goc[t.j] === ')' && sau2 < t.j; // "(1) … (2) …" là đánh số các ý, không phải dấu chú thích
      const sauTen = ['nhóm', 'chương', 'giải', 'mục', 'dòng', 'mã', 'heading', 'hs', 'số'].includes(truoc) || (truoc === 'phần' && /^(?:Phần|PHẦN)$/u.test(truocTho));
      if (!(RE_MA_KIEM.test(t.w) || dauChuThich || sauTen)) return false;
      coLoi = true; truoc = 'số'; continue;
    }
    if (/^[IVX]+$/u.test(t.tho) && ['chương', 'phần', 'số'].includes(truoc)) { coLoi = true; truoc = 'số'; continue; }
    if (t.w === 'sen' || t.w === '*') { if (goc[t.i - 1] !== '(') return false; coLoi = true; continue; }
    if (/^[a-zđ]$/u.test(t.w) && truoc === 'số' && goc[t.i - 1] === '(') continue; // nhãn "1(b)" của chú giải
    if (!TU_BO_DUOC.has(t.w)) return false;
    if (!TU_NOI_MA.has(t.w)) { truoc = t.w; truocTho = t.tho; }
  }
  const cuoi = doan[doan.length - 1];
  if (['hoặc', 'hay', 'và', 'đến', 'tới'].includes(doan[0].w)) return false;
  return coLoi && (/^\d/.test(cuoi.w) || /^[IVX]+$/u.test(cuoi.tho) || ['sen', '*', 'này', 'giải'].includes(cuoi.w) || /^[a-zđ]$/u.test(cuoi.w));
}
const TRAN_DOAN_BO = 48; // một dẫn chiếu kèm lời dẫn không dài quá chừng này từ
const TRAN_NHANH_KHOP = 6;
const coTheBo = (t) => /^\d/.test(t.w) || TU_BO_DUOC.has(t.w) || /^[IVX]+$/u.test(t.tho) || /^[a-zđ]$/u.test(t.w) || t.w === '*';
/** Kiểm bất biến a, b, c trên cặp (gốc, sạch). Trả null khi đạt, hoặc mã lỗi 'a:mat-chu' | 'a:them-chu' | 'b' | 'c:mat-vi-ngu' | 'c:bo-giua-ve' | 'c:ve-cut' | 'c:dau-cau'. */
function kiemBatBien(gocVao, sachVao) {
  // Chặn độ dài như lamSachCoKiem: phép ghép từng từ bên dưới tốn theo số từ nhân cửa sổ, chuỗi dài bất thường không được làm treo máy.
  const goc = String(gocVao || '').slice(0, TRAN_CHU_KHACH); const sach = String(sachVao || '').slice(0, TRAN_CHU_KHACH);
  if (conDanChieu(sach)) return 'b';
  const G = tachTuVe(goc); const S0 = tachTuVe(sach, goc); const S = S0.map((t, k) => ({ ...t, k })).filter((t) => !t.ten);
  // a. Ghép lần lượt từng từ của câu sạch vào câu gốc; mọi đoạn gốc bị nhảy qua phải là dẫn chiếu kèm lời dẫn. Một từ có thể khớp nhiều
  //    chỗ ("hoặc" trong "(nhóm 69.03 hoặc 69.09), hoặc bằng thuỷ tinh"), nên giữ vài nhánh khớp cùng lúc thay vì lấy chỗ đầu tiên.
  const sau2 = goc.lastIndexOf('(2)'); // tính một lần cho cả câu
  const duocBo = (a, b) => a >= b || doanLaDanChieu(G.slice(a, b), goc, sau2);
  const vet = []; let nhanh = new Map([[-1, -1]]);
  for (const t of S) {
    const moi = new Map();
    for (const jt of nhanh.keys()) {
      for (let j = jt + 1; j < G.length && j - jt - 1 <= TRAN_DOAN_BO && moi.size < TRAN_NHANH_KHOP; j += 1) {
        if (G[j].w === t.w && !moi.has(j) && duocBo(jt + 1, j)) moi.set(j, jt);
        if (!coTheBo(G[j])) break; // từ này không thể thuộc một dẫn chiếu: không nhảy qua được
      }
    }
    if (!moi.size) return G.some((g) => g.w === t.w) ? 'a:mat-chu' : 'a:them-chu';
    vet.push(moi); nhanh = moi;
  }
  let j = [...nhanh.keys()].find((x) => G.length - x - 1 <= TRAN_DOAN_BO && duocBo(x + 1, G.length));
  if (j === undefined) return 'a:mat-chu';
  const cap = new Array(S.length);
  for (let k = S.length - 1; k >= 0; k -= 1) { cap[k] = j; j = vet[k].get(j); }
  // c. Đoạn bị bỏ mở đầu bằng trợ từ ("được phân loại vào nhóm 16.02", "sẽ thuộc nhóm …") là vị ngữ của vế: chỉ bỏ được khi nó đứng đầu vế,
  //    bỏ giữa vế thì chủ ngữ trơ lại ("Khi đã nấu, những loại da như vậy").
  //    Dẫn chiếu bị BỎ (chỗ đó trong câu sạch không có tên hàng thay vào) phải là lời ghi nguồn đứng cuối vế hoặc cuối ngoặc; đứng giữa vế thì nó
  //    đang xác định món hàng ("Vải thuộc nhóm 59.03 dùng làm lót"), bỏ đi là đổi nghĩa.
  const hetVeSau = (x) => x >= G.length - 1 || G[x].hetVe || (x === G.length - 2 && G[x + 1].w === 'không') || /["”]/u.test(goc.slice(G[x].j, G[x + 1].i));
  for (let k = 0; k <= S.length; k += 1) {
    const a = k === 0 ? 0 : cap[k - 1] + 1; const b = k === S.length ? G.length : cap[k];
    if (a >= b) continue;
    if (a > 0 && TRO_TU_VI_NGU.has(G[a].w) && !G[a - 1].hetVe) return 'c:mat-vi-ngu';
    let coTen = false; for (let x = k === 0 ? 0 : S[k - 1].k + 1; x < (k === S.length ? S0.length : S[k].k); x += 1) if (S0[x].ten) coTen = true;
    if (!coTen && !hetVeSau(b - 1)) return 'c:bo-giua-ve';
  }
  // c. Vế của câu sạch kết thúc bằng từ cần bổ ngữ, mà ở câu gốc sau từ đó còn chữ (đã bị bỏ): vế cụt.
  for (let k = 0; k < S.length; k += 1) {
    if (!S[k].hetVe || G[cap[k]].hetVe) continue;
    const cuoi = []; for (let x = S[k].k; x >= 0 && cuoi.length < 3 && !S0[x].ten; x -= 1) cuoi.unshift(S0[x].w);
    if (canBoNgu(cuoi)) return 'c:ve-cut';
  }
  const HONG = /\(\s*\)|"\s*"|‘\s*’|[,;]\s*[,;]|\(\s*[,;]|[,;]\s*\)/u;
  if (HONG.test(sach) && !HONG.test(goc)) return 'c:dau-cau';
  return null;
}

// ── Bất biến e ──
const _tuTenNhom = new Map();
/** Các chữ trong phần khẳng định của tên một nhóm hoặc chương (bỏ ngoặc và vế "trừ …", "không kể …"). */
function tuTenNhom(ma) {
  if (!_tuTenNhom.has(ma)) {
    let ten = ''; try { ten = String(hsTree.nodeOf(ma)?.tenVi || ''); } catch { ten = ''; }
    const khangDinh = boDauChuThich(ten).normalize('NFC').toLowerCase().replace(/\([^()]*\)/gu, ' ').replace(/(?<![\p{L}])(?:ngoại trừ|trừ|không kể)(?![\p{L}])[^;]*/gu, ' ');
    _tuTenNhom.set(ma, new Set(chuCua(khangDinh)));
  }
  return _tuTenNhom.get(ma);
}
/**
 * Câu chỉ còn lặp lại tên của chính nhóm `nhom` hoặc chương của nó: "quần áo và hàng may mặc phụ trợ thuộc các nhóm 39.26, 40.15, 42.03 hoặc
 * 68.12" trong sổ tay nhóm 62.04 mà bỏ dẫn chiếu thì còn đúng tên Chương 62. Chữ phủ định, chữ chỉ trạng thái ("đã", "chưa", "không") tính là chữ phân biệt.
 */
function chiLapTenNhom(chu, nhom) {
  const h4 = String(nhom || '').replace(/\D/g, '').slice(0, 4);
  if (h4.length !== 4) return false;
  const tu = chuCua(String(chu).toLowerCase().replace(/\s*không\s*\?\s*$/u, '')).filter((w) => w.length >= 2 && (w === 'không' || !TU_CHUNG.has(w)));
  const nhomTu = tuTenNhom(h4); const chuongTu = tuTenNhom(h4.slice(0, 2));
  return tu.length > 0 && tu.every((w) => nhomTu.has(w) || chuongTu.has(w));
}
/** Câu sạch dài hơn câu gốc (tên hàng thay cho số) mà không vừa khung `khung` ký tự của kênh gọi. */
const quaKhung = (sach, goc, khung) => Boolean(khung) && sach.length > khung && sach.length > goc.length;
/**
 * Chữ sổ tay hoặc chữ biểu → chữ đem hỏi khách, đã qua máy kiểm. Trả { chu, doi, giuGoc, lyDo }:
 *   doi     — chữ có được sửa;
 *   giuGoc  — câu còn dẫn chiếu nhưng không sửa được cho đúng nghĩa nên giữ nguyên bản gốc (lyDo: 'khong-ten' | 'a:…' | 'b' | 'c:…' | 'e:lap-ten-nhom' | 'khung').
 * Chữ còn lại quá ít để nhận ra món ("Xi măng của nhóm 32.14"), hoặc chỉ còn lặp lại tên của nhóm đang xét `nhom` (bất biến e), thì thay số
 * bằng tên hàng của nhóm được dẫn thay vì bỏ.
 * `khung`: số ký tự mà kênh gọi sẽ cắt. Tên hàng thay cho số làm câu dài ra; câu sạch dài hơn câu gốc mà không vừa khung thì giữ bản gốc,
 * để việc làm sạch không đẩy chữ của câu (vế loại trừ đứng sau) ra ngoài khung.
 */
function lamSachCoKiem(chu, { dich = null, khung = 0, nhom = null } = {}) {
  const goc = String(chu || '').normalize('NFC').slice(0, TRAN_CHU_KHACH).replace(/\s+/gu, ' ').trim();
  if (!goc || !conDanChieu(goc)) return { chu: goc, doi: false, giuGoc: false };
  const dichMa = dich == null ? null : dich.map((x) => String(x || '').replace(/\D/g, '')).filter((x) => x.length >= 2);
  let kq = suaDanChieu(goc, dichMa, false);
  if (kq && kq.daXoa && (soTuGoiTen(kq.chu) < 6 || chiLapTenNhom(kq.chu, nhom))) kq = suaDanChieu(goc, dichMa, true);
  if (!kq) return { chu: goc, doi: false, giuGoc: true, lyDo: 'khong-ten' };
  const loi = kiemBatBien(goc, kq.chu) || (kq.daXoa && chiLapTenNhom(kq.chu, nhom) ? 'e:lap-ten-nhom' : null) || (quaKhung(kq.chu, goc, khung) ? 'khung' : null);
  return loi ? { chu: goc, doi: false, giuGoc: true, lyDo: loi } : { chu: kq.chu, doi: kq.chu !== goc, giuGoc: false };
}
/** Chữ đem hỏi khách của một đoạn chữ bất kỳ (xem lamSachCoKiem). */
const chuKhach = (chu, tuy) => lamSachCoKiem(chu, tuy).chu;

// ── Bất biến d ──
const chuanTrung = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}‘’]+/gu, ' ').trim();
const maTrong = (v) => [...new Set((String(Array.isArray(v) ? v.join(' ') : v || '').match(/\d{2}\.?\d{2}(?:\.?\d{2}){0,2}/g) || []).map((x) => x.replace(/\D/g, '')))];
const _bangSoTay = new WeakMap();
/**
 * Chữ hỏi khách của MỌI bản ghi phanBiet / loaiTru trong một sổ tay, tính một lần. Hai bản ghi khác đích mà sau khi làm sạch trùng chữ
 * ("Sơn chống hà cho vỏ tàu thuộc nhóm 32.08" / "… 32.09") thì các bản đã sửa quay về chữ gốc.
 */
function bangSoTay(s) {
  if (!s || typeof s !== 'object') return null;
  if (_bangSoTay.has(s)) return _bangSoTay.get(s);
  const h4 = String(s.nhom || '').replace(/\D/g, '');
  const muc = [
    ...(Array.isArray(s.phanBiet) ? s.phanBiet : []).filter((x) => x && x.hoi).map((x) => ({ x, truong: 'hoi', dich: [h4, ...maTrong(x.neuCo), ...maTrong(x.neuKhong)], ky: `${maTrong(x.neuCo)}>${maTrong(x.neuKhong)}` })),
    ...(Array.isArray(s.loaiTru) ? s.loaiTru : []).filter((x) => x && x.dieuKien).map((x) => ({ x, truong: 'dieuKien', dich: [h4, ...maTrong(x.sangNhom)], ky: String(maTrong(x.sangNhom)) })),
  ];
  const theo = new Map();
  for (const m of muc) {
    Object.assign(m, lamSachCoKiem(m.x[m.truong], { dich: m.dich, nhom: h4 }));
    m.goc = String(m.x[m.truong]).normalize('NFC').slice(0, TRAN_CHU_KHACH).replace(/\s+/gu, ' ').trim();
    const k = `${m.truong}|${chuanTrung(m.chu)}`;
    if (!theo.has(k)) theo.set(k, []);
    theo.get(k).push(m);
  }
  for (const nhom of theo.values()) {
    if (new Set(nhom.map((m) => m.ky)).size < 2 || new Set(nhom.map((m) => chuanTrung(m.goc))).size < 2) continue; // cùng đích, hoặc vốn trùng nhau từ chữ gốc
    for (const m of nhom) if (m.doi) Object.assign(m, { chu: m.goc, doi: false, giuGoc: true, lyDo: 'd:trung-khac-dich' });
  }
  const bang = new Map(muc.map((m) => [m.x, m]));
  _bangSoTay.set(s, bang);
  return bang;
}
/** Chữ hỏi khách của một bản ghi sổ tay (`truong`: 'hoi' của phanBiet, 'dieuKien' của loaiTru; `khung`: xem lamSachCoKiem). Trả cùng khuôn với lamSachCoKiem. */
function chuBanGhiSoTay(s, x, truong, khung = 0) {
  const m = bangSoTay(s)?.get(x);
  if (!m) return lamSachCoKiem(x?.[truong], { khung });
  return m.doi && quaKhung(m.chu, m.goc, khung) ? { chu: m.goc, doi: false, giuGoc: true, lyDo: 'khung' } : m;
}
/**
 * Bất biến d ở mức một lượt trả lời (câu của hai sổ tay khác nhau đứng chung: 39.16 ↔ 54.02). Mỗi phần tử có `questionVi` (đã sạch)
 * và `cauGoc` (câu dựng từ chữ gốc). Các câu trùng chữ mà chữ gốc khác nhau thì quay về chữ gốc. Sửa tại chỗ, trả chính mảng đó.
 */
function giuKhacDich(ds) {
  const theo = new Map();
  for (const q of ds) { if (!q) continue; const k = chuanTrung(q.questionVi); if (!theo.has(k)) theo.set(k, []); theo.get(k).push(q); }
  for (const nhom of theo.values()) {
    // Các câu vốn trùng nhau từ chữ gốc thì không phải do làm sạch: giữ chữ sạch.
    if (nhom.length < 2 || new Set(nhom.map((q) => chuanTrung(q.cauGoc || q.questionVi))).size < 2) continue;
    for (const q of nhom) if (q.cauGoc) q.questionVi = q.cauGoc;
  }
  return ds;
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
const gotTenBieu = (t) => boDauChuThich(String(t || '')).replace(/^[-\s]+/, '').replace(/\s*[:：]\s*$/, '').replace(/\.\s*$/, '').trim();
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
/** Nhãn "Loại khác" do máy tự sinh (không phải tên một dòng thật của biểu như "Loại khác, đông lạnh"). */
const laNhanLoaiKhacMay = (o) => o === NHAN_CON_LAI || o === NHAN_CHUA_NEU || /^Loại khác, cùng dãy với "/u.test(String(o || ''));
const TRAN_LUA_CHON = 8;
/** Chữ biểu quá 250 ký tự thì dừng ở dấu phẩy hoặc chấm phẩy gần nhất, không cắt giữa cụm. */
const catVe = (t) => (t.length <= 250 ? t : `${t.slice(0, Math.max(t.lastIndexOf(',', 250), t.lastIndexOf(';', 250), 60))}…`);
const laDuoi = (id) => { const n = hsTree.nodeOf(id); return n?.children?.length ? n.children.flatMap(laDuoi) : [nzDigits(n?.id)]; };

/** Con có tên của một nút; tầng không tên thì thay bằng con của chính nó, "Loại khác" của tầng đó gọi theo dòng đứng đầu dãy. */
function conCoTen(id) {
  return (hsTree.nodeOf(id)?.children || []).flatMap((c) => {
    const n = hsTree.nodeOf(c);
    if (!n?.tenVi && n?.children?.length) {
      const day = conCoTen(c);
      return day.map((x) => (/^loại khác$/iu.test(x.ten) && day[0] !== x ? { ...x, ten: `Loại khác, cùng dãy với "${clip(day[0].ten, 80)}"` } : x));
    }
    const ten = gotTenBieu(n?.tenVi || n?.tenEn);
    return ten ? [{ id: c, ten, la: laDuoi(c) }] : [];
  });
}

/**
 * Câu chọn giữa các con của nút `id`. `chi`: chỉ giữ con chứa một trong các mã này. Con trùng chữ gộp làm một. Con chứa mã đang
 * phân vân (`uuTien`) đứng trước, còn lại theo thứ tự biểu, "Loại khác" trần đứng cuối, tối đa TRAN_LUA_CHON. Dưới hai lựa chọn
 * thì trả null.
 */
function cauChonCon(id, { chi = null, uuTien = [] } = {}) {
  const theoChu = new Map();
  for (const c of conCoTen(id)) {
    const la = chi ? c.la.filter((h) => chi.some((m) => h.startsWith(m))) : c.la;
    if (!la.length) continue;
    const khoa = c.ten.toLowerCase();
    if (!theoChu.has(khoa)) theoChu.set(khoa, { nhan: khoa === 'loại khác' ? NHAN_CON_LAI : catVe(c.ten), la: [] });
    theoChu.get(khoa).la.push(...la);
  }
  if (theoChu.size < 2) return null;
  const xa = (c) => !c.la.some((h) => uuTien.some((m) => h.startsWith(m)));
  const coTen = [...theoChu.values()].filter((c) => c.nhan !== NHAN_CON_LAI).sort((x, y) => xa(x) - xa(y));
  const conLai = [...theoChu.values()].filter((c) => c.nhan === NHAN_CON_LAI);
  const con = coTen.length + conLai.length <= TRAN_LUA_CHON ? [...coTen, ...conLai]
    : [...coTen.slice(0, TRAN_LUA_CHON - 1), { nhan: NHAN_CHUA_NEU, la: [...coTen.slice(TRAN_LUA_CHON - 1), ...conLai].flatMap((c) => c.la) }];
  const nhan = con.map((c) => c.nhan);
  const la = con.flatMap((c) => c.la);
  const nut = hsTree.nodeOf(id);
  const tenNut = nzDigits(id).length > 4 ? gotTenBieu(nut?.tenVi) : '';
  return {
    nut: nzDigits(id),
    questionVi: `${tenNut && !laPhanConLaiTieuDe(tenNut) ? `Trong "${clip(tenNut, 120)}", hàng` : 'Hàng'} thuộc loại nào? ${nhan.join('; ')}.`,
    options: [...nhan, 'Chưa rõ'],
    ungVienPhanBiet: nzDigits(id).length >= 6 ? la : [...new Set(la.map((h) => h.slice(0, 6)))],
  };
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

module.exports = { cauHoiChoKhach, cauHoiCacCong, cauHoiSoTay, gotNgoacViDuChung, FACT_LABELS, MATERIAL_OPTIONS, laCauHoiHeThong8So, cauHoiTuDieuKien, kiemRanhGioiMotDong8, cauChonCon, cauChonPhanNhom, cauGui, chuKhach, lamSachCoKiem, kiemBatBien, conDanChieu, chuBanGhiSoTay, giuKhacDich, boDauChuThich, laNhanLoaiKhacMay, NHAN_CON_LAI };
