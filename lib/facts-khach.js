/**
 * Dữ kiện KHÁCH ĐÃ XÁC NHẬN (#2701 mục 3, ozplugin#692 G-7) — `facts[]` Cổng OZ chuyển xuống `/api/classify`:
 * `[{ key, labelVi?, valueVi, evidence? }]` là câu trả lời của khách / phiếu hồ sơ, có căn cứ (Cổng đã lọc nhãn số lượng,
 * giá — OZV-754).
 *
 * Hành vi CŨ (`main`, cờ tắt): `round1Input` đưa tối đa 20 mục, mỗi `evidence` cắt 80 ký tự, dưới nhãn chung "Dữ kiện đã
 * có bằng chứng (phiếu hồ sơ)" — ngang hàng mọi dữ kiện khác; động cơ vẫn có thể hỏi lại đúng câu khách đã trả lời.
 *
 * Cờ `HS_FACTS_KHACH` (MẶC ĐỊNH TẮT — luật L1: đổi prompt vòng 1 ⇒ đổi quyết định LLM). Chỉ `on|1|true|yes` mới bật:
 *  1. Gói vòng 1 nhận tới TRAN_SO_MUC mục, `evidence` tới TRAN_BANG_CHUNG ký tự, dưới nhãn riêng
 *     `DOSSIER_LABELS.duKienKhach` (khai cùng bảng với verifyQuote nên câu trích AI chép kèm nhãn vẫn kiểm được).
 *  2. Câu hỏi đầu ra (`missing`, `missingFacts`, `nextAction.questions`) bỏ câu cho dữ kiện khách đã trả lời (khớp
 *     theo khoá hoặc nhãn — chuẩn hoá bỏ dấu); trả `factsKhachDaDung[]` (khoá đã dùng) để bên gọi soát.
 * Lỗi bất kỳ ⇒ trả nguyên đầu vào (không bao giờ làm hỏng lượt phân loại).
 */

const { laDuDuKien } = require('./bang-trang-thai-phan-loai.js');
const TRAN_SO_MUC = 30; // = trần api/classify.js đã cắt sẵn (body.facts.slice(0, 30))
const TRAN_BANG_CHUNG = 300;

function batFactsKhach() {
  return /^(on|1|true|yes)$/i.test(String(process.env.HS_FACTS_KHACH || '').trim());
}

const chuan = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

/** Mục dữ kiện khách hợp lệ (có giá trị), giữ thứ tự, tối đa TRAN_SO_MUC. */
function factsHopLe(raw) {
  const ds = Array.isArray(raw?.facts) ? raw.facts : [];
  return ds.filter((f) => f && typeof f === 'object' && String(f.valueVi ?? '').trim()).slice(0, TRAN_SO_MUC);
}

/** Khối "dữ kiện khách" cho gói vòng 1 (chỉ gọi khi cờ bật). */
function khoiVong1(raw, { nhan, goc }) {
  const ds = factsHopLe(raw);
  if (!ds.length) return '';
  return `${nhan}:\n${ds.map((f) => `- ${f.labelVi || f.key}: ${String(f.valueVi).trim()}${f.evidence ? ` [${goc}: ${clip(f.evidence, TRAN_BANG_CHUNG)}]` : ''}`).join('\n')}`;
}

/** Tập khoá + nhãn (đã chuẩn hoá) của dữ kiện khách đã có giá trị. Nhãn < 4 ký tự bỏ (dễ khớp nhầm). */
function daTraLoi(raw) {
  const khoa = new Set();
  const nhan = new Set();
  for (const f of factsHopLe(raw)) {
    const k = chuan(f.key).replace(/ /g, '');
    if (k) khoa.add(k); // khoá chỉ gồm ký tự ngoài [a-z0-9] chuẩn hoá thành rỗng ⇒ bỏ, không cho khớp nhầm khoá rỗng khác
    const l = chuan(f.labelVi);
    if (l.length >= 4) nhan.add(l);
  }
  return { khoa, nhan };
}

/** Một câu hỏi (chuỗi hoặc đối tượng) có trùng dữ kiện khách đã trả lời không. */
function trungCau(q, { khoa, nhan }) {
  if (!q) return false;
  // Chỉ ĐỌC câu có sẵn của lõi (L2) — tệp này không dựng câu hỏi.
  const o = typeof q === 'string' ? {} : q;
  for (const k of [o.factKey, o.key, o.fact, o.attribute]) {
    const kc = chuan(k).replace(/ /g, '');
    if (kc && khoa.has(kc)) return true;
  }
  const chu = ` ${chuan(typeof q === 'string' ? q : (o.questionVi || o.question || o.cauHoi || ''))} `;
  for (const l of nhan) if (chu.includes(` ${l} `)) return true;
  return false;
}

/**
 * Bỏ câu hỏi đã có câu trả lời của khách khỏi đầu ra động cơ (chỉ gọi khi cờ bật). Không đổi mã, trạng thái hay điểm.
 * Không bao giờ làm RỖNG `nextAction.questions` vốn có câu (cùng quy ước `locCauLlmDaTraLoi` của lib/hoi-theo-so-tay.js): nếu mọi
 * câu đều trùng, giữ nguyên danh sách và đánh dấu `daTraLoi: true` trên từng câu dạng đối tượng — để `NEED_FACTS` không
 * bao giờ đi kèm `questions: []` (ERP không có câu nào để hỏi mà vẫn bị chặn). `missing` / `missingFacts` vẫn lọc bình thường.
 */
function locCauHoi(out, raw) {
  try {
    if (!out || typeof out !== 'object') return out;
    const da = daTraLoi(raw);
    if (!da.khoa.size && !da.nhan.size) return out;
    const giu = (ds) => (Array.isArray(ds) ? ds.filter((q) => !trungCau(q, da)) : ds);
    // nextAction.questions là danh sách ERP gửi cho khách: không làm rỗng, đánh dấu thay vì xoá khi mọi câu đều trùng.
    const giuCauHoi = (ds) => {
      const con = giu(ds);
      if (!Array.isArray(ds) || con.length || !ds.length) return con;
      return ds.map((q) => (q && typeof q === 'object' ? { ...q, daTraLoi: true } : q));
    };
    const kq = { ...out };
    if (Array.isArray(out.missing)) kq.missing = giu(out.missing);
    if (Array.isArray(out.missingFacts)) kq.missingFacts = giu(out.missingFacts);
    if (out.nextAction && Array.isArray(out.nextAction.questions)) kq.nextAction = { ...out.nextAction, questions: giuCauHoi(out.nextAction.questions) };
    // Câu còn thiếu đã có khách trả lời hết: tính lại ô "đủ dữ kiện", không để báo thiếu mà không nói được thiếu gì.
    if (kq.nextAction?.duDuKien === false) kq.nextAction = { ...kq.nextAction, duDuKien: laDuDuKien({ missing: kq.missing, top: kq.results?.[0], review: kq.review }) };
    kq.factsKhachDaDung = factsHopLe(raw).map((f) => f.key || f.labelVi).filter(Boolean);
    return kq;
  } catch {
    return out;
  }
}

module.exports = { batFactsKhach, khoiVong1, locCauHoi, daTraLoi, trungCau, TRAN_SO_MUC, TRAN_BANG_CHUNG };
