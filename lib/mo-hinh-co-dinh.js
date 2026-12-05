// lib/mo-hinh-co-dinh.js — CỐ ĐỊNH MÔ HÌNH CHO LƯỢT LLM RA QUYẾT ĐỊNH CHỌN MÃ (công tắc HS_MO_HINH_CO_DINH, mặc định TẮT).
//
// VÌ SAO (đo 12/2026, 13 ca chạy hai lượt): chuỗi lib/llm-tier.js tự đổi MiniMax → Gemini trả phí → Gemini miễn phí theo ngắt
// mạch / hết hạn mức, và ngay trong MiniMax tự lùi mẫu (mẫu hồ sơ bước → mẫu mặc định → mẫu dự phòng). Cùng một hàng, hai lượt
// rơi vào hai mô hình khác nhau ⇒ 5/13 ca ra mã khác nhau. Khách không biết mã mình nhận do mô hình nào chọn.
//
// LÀM GÌ: khi bật, MỌI lượt gọi LLM được bên gọi đánh dấu `chonMa: true` (lượt ra quyết định chọn nhóm / phân nhóm / dòng) chỉ đi
// ĐÚNG MỘT kênh và ĐÚNG MỘT mẫu, nhiệt độ 0 (hoặc sàn nhỏ nhất kênh chấp nhận), seed nếu cấu hình. Kênh lỗi / hết hạn mức /
// ngắt mạch / quá giờ ⇒ ném lỗi `MO_HINH_CO_DINH_BAN` có lý do rõ; KHÔNG âm thầm đổi kênh, KHÔNG lùi mẫu, KHÔNG trả mã.
// Bên gọi (động cơ nào cũng vậy) dùng `trangThaiBan(err)` để trả trạng thái bận cho khách.
//
// Dùng chung: module không biết gì về động cơ. Đường mới chỉ cần (1) truyền `chonMa: true` vào llmTier.callLLMJson,
// (2) bắt lỗi bằng `laLoiBan` → `trangThaiBan`. Tắt công tắc ⇒ `chonMa` bị bỏ qua, chuỗi y như cũ.
//
// Cú pháp: HS_MO_HINH_CO_DINH=<kênh>[:<mẫu>]   vd `minimax` hoặc `minimax:MiniMax-M2.7`.
//   - Có <mẫu>: mọi bước chọn mã dùng đúng mẫu đó.
//   - Chỉ <kênh>: mẫu theo hồ sơ bước của bên gọi (opts.minimax / LLM_STEP_<BƯỚC>, chỉ kênh minimax), không có thì mẫu mặc định
//     của kênh (MINIMAX_MODEL…). Mỗi bước vẫn một mẫu cố định — không lùi sang mẫu khác khi lỗi.
// HS_MO_HINH_CO_DINH_NHIET: nhiệt độ (mặc định 0; kênh có sàn thì lấy sàn). HS_MO_HINH_CO_DINH_SEED: số nguyên, chỉ gửi khi đặt.
'use strict';

/** Kênh gọi được qua lib/llm.mjs chat() — Gemini không có ở router này nên không cố định được. */
const KENH_HOP_LE = Object.freeze(['minimax', 'deepseek', 'hermes', 'openrouter']);
// Sàn nhiệt độ theo kênh: tài liệu MiniMax (OpenAI-compatible) ghi temperature thuộc khoảng (0, 1] — 0 bị từ chối.
// TẠM, chưa kiểm bằng lượt gọi thật trên máy dev (không có khoá) — đo xong thì sửa ở đây.
const NHIET_SAN = Object.freeze({ minimax: 0.01 });
const TAT = new Set(['', 'off', '0', 'false', 'no']);

const LY_DO_VI = Object.freeze({
  'het-han-muc': 'hết hạn mức / bị giới hạn tốc độ',
  'loi-thanh-toan': 'lỗi khoá hoặc thanh toán',
  'ngat-mach': 'tạm ngắt sau nhiều lần quá giờ liên tiếp',
  'het-gio': 'quá thời gian chờ',
  'json-hong': 'trả lời không đúng khuôn (JSON hỏng hoặc cụt)',
  'du-lieu-khach': 'không được phép nhận dữ liệu khách',
  'chua-cau-hinh': 'chưa cấu hình',
  'loi-goi': 'lỗi khi gọi',
});

/** Đọc công tắc. null = TẮT (mặc định). */
function cauHinh() {
  const tho = String(process.env.HS_MO_HINH_CO_DINH ?? '').trim();
  if (TAT.has(tho.toLowerCase())) return null;
  const i = tho.indexOf(':');
  const kenh = (i < 0 ? tho : tho.slice(0, i)).trim().toLowerCase();
  const mau = i < 0 ? null : (tho.slice(i + 1).trim() || null);
  const nhietTho = String(process.env.HS_MO_HINH_CO_DINH_NHIET ?? '').trim();
  const nhietEnv = nhietTho === '' ? NaN : Number(nhietTho);
  const nhietYeuCau = Number.isFinite(nhietEnv) && nhietEnv >= 0 ? nhietEnv : 0;
  const seedTho = String(process.env.HS_MO_HINH_CO_DINH_SEED ?? '').trim();
  return {
    kenh,
    mau,
    nhietDo: Math.max(nhietYeuCau, NHIET_SAN[kenh] || 0),
    seed: /^\d+$/.test(seedTho) ? Number(seedTho) : null,
    hopLe: KENH_HOP_LE.includes(kenh),
  };
}

/** Lượt này phải đi kênh cố định? (công tắc bật VÀ bên gọi đánh dấu chonMa). */
function apDung(opts) {
  return Boolean(opts && opts.chonMa === true) && cauHinh() != null;
}

/** Hồ sơ mẫu của bên gọi: { model, extraBody } hoặc chuỗi "Mẫu[:off|:low…]" (cùng cú pháp LLM_STEP_<BƯỚC>). */
function hoSoMau(minimax) {
  if (!minimax) return null;
  if (typeof minimax === 'object') return minimax.model ? { model: String(minimax.model), extraBody: minimax.extraBody } : null;
  const [model, mode] = String(minimax).split(':').map((s) => s.trim());
  if (!model) return null;
  let extraBody;
  if (mode === 'off') extraBody = { thinking: { type: 'disabled' } };
  else if (['low', 'medium', 'high', 'xhigh', 'max'].includes(mode)) extraBody = { reasoning_effort: mode };
  return { model, extraBody };
}

/** Phân loại lỗi gốc của kênh thành lý do ngắn (không chứa khoá). */
function phanLoaiLoi(e) {
  const msg = String(e?.message || e || '');
  if (e?.code === 'NO_PRIVATE_LLM') return 'du-lieu-khach';
  if (/ngắt mạch/i.test(msg)) return 'ngat-mach';
  if ([401, 402, 403].includes(Number(e?.status)) || /HTTP (?:401|402|403)\b|insufficient balance|API key not valid|invalid api key/i.test(msg)) return 'loi-thanh-toan';
  if (Number(e?.status) === 429 || /\b429\b|rate.?limit|quota|RESOURCE_EXHAUSTED|Token Plan/i.test(msg)) return 'het-han-muc';
  if (/time-?out|timed out|aborted|AbortError|hết giờ|hạn chót/i.test(msg) || ['TimeoutError', 'AbortError'].includes(e?.name)) return 'het-gio';
  if (/parseable JSON|JSON|finish_reason=length/i.test(msg)) return 'json-hong';
  if (/no key|no baseUrl|chưa cấu hình|not configured/i.test(msg)) return 'chua-cau-hinh';
  return 'loi-goi';
}

/** Lỗi "kênh cố định bận" — bên gọi trả trạng thái bận, không trả mã. */
function loiBan({ kenh, mau = null, lyDo = 'loi-goi', chiTiet = '' } = {}) {
  const ten = `${kenh || '?'}${mau ? `/${mau}` : ''}`;
  const ld = LY_DO_VI[lyDo] ? lyDo : 'loi-goi';
  const err = new Error(`MO_HINH_CO_DINH_BAN: kênh cố định ${ten} ${LY_DO_VI[ld]} — không đổi sang kênh khác (HS_MO_HINH_CO_DINH)${chiTiet ? ` [${String(chiTiet).replace(/\s+/g, ' ').slice(0, 200)}]` : ''}`);
  err.code = 'MO_HINH_CO_DINH_BAN';
  err.kenh = kenh || null;
  err.mau = mau;
  err.lyDo = ld;
  err.reasonVi = `Kênh AI cố định (${ten}) đang ${LY_DO_VI[ld]}. Hệ thống không tự đổi sang mô hình khác để giữ kết quả nhất quán giữa các lần gọi — gọi lại sau ít phút.`;
  return err;
}

function laLoiBan(e) {
  return e?.code === 'MO_HINH_CO_DINH_BAN';
}

/** Gói lỗi bất kỳ của lượt chọn mã thành lỗi bận (giữ nguyên nếu đã là lỗi bận). */
function goiLoi(e, { kenh, mau } = {}) {
  if (laLoiBan(e)) return e;
  return loiBan({ kenh, mau, lyDo: phanLoaiLoi(e), chiTiet: e?.message || e });
}

/**
 * Trạng thái trả khách khi kênh cố định bận: cùng khuôn {status, nextAction} của lib/classify-guards.js#classifyStatus
 * (ERP đọc status trước). NEEDS_EXPERT + RETRY, mã lý do riêng để đo; không có mã HS nào.
 */
function trangThaiBan(e, headings = []) {
  return {
    status: 'NEEDS_EXPERT',
    nextAction: {
      type: 'RETRY',
      reasonCode: 'MO_HINH_CO_DINH_BAN',
      reasonVi: e?.reasonVi || LY_DO_VI['loi-goi'],
      kenh: e?.kenh || null,
      mau: e?.mau || null,
      lyDo: e?.lyDo || null,
      optionsHeadings: headings,
    },
  };
}

module.exports = { KENH_HOP_LE, NHIET_SAN, LY_DO_VI, cauHinh, apDung, hoSoMau, phanLoaiLoi, loiBan, laLoiBan, goiLoi, trangThaiBan };
