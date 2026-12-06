// lib/engine-da-huong.js — Động cơ "đa hướng" cho POST /api/classify (ADR-0013 móng v2, theo trình tự ADR-0004).
//
// Bật: HS_CLASSIFY_ENGINE=da-huong (mặc định TẮT). Chạy bóng: HS_DA_HUONG_BONG=on khi động cơ thật vẫn là loop — đường đa
// hướng chạy song song, KHÔNG chặn trả lời khách, chỉ ghi một dòng so sánh vào data/da-huong-bong.jsonl (dataPath).
//
// Không viết luật mới, chỉ nối lõi đã có trong lib/tri-thuc vào đường ERP/Cổng:
//   A  cua-vao-cong.timTriThuc  — tên → luật (thực thể, câu luật nhắc tên); có ketLuan khi thực thể đã chốt đủ căn cứ.
//   B  goi-bac.goiBac           — gói luật một bậc ≤ 8 KB (bậc 4: nhóm ứng viên + soát loại trừ; bậc dưới: dòng con trực tiếp
//                                 + hồ sơ đọc một lần: điểm mơ hồ, điều kiện từng dòng).
//   C  loai-tru (trong goiBac)  — câu loại trừ của Phần/Chương chứa ứng viên, chú giải đích.
//   kiem-vet.kiemVet            — máy kiểm trích nguyên văn + đường đi liền mạch + bậc 4 có trích câu loại trừ đã soát.
//   ho-so-doc.hoSoChuong        — câu hỏi khách lấy NGUYÊN từ điều kiện / điểm mơ hồ đã đọc một lần (không để LLM bịa câu hỏi).
//   tim-truoc.timTruoc          — ứng viên nhóm cũ (thêm hướng, không bỏ).
//
// LLM chỉ CHỌN trong gói của từng bậc và phải trích id + câu nguyên văn; thiếu dữ kiện ở bậc nào thì DỪNG ở bậc đó.
// Chỉ chốt (dossier.decision = 'CHOT') khi hướng A gặp hướng B (nhóm 4 số B chọn nằm trong nhóm A chỉ tới) và kiem_vet đạt.
// Hợp đồng trả về giữ như động cơ loop: status REVIEW / NEED_FACTS / NEEDS_EXPERT / NO_CANDIDATES, results[], nextAction,
// missing, missingStructured, dossier, queryUnderstanding, candidates, engine{...}. "Chốt" không phải status mới (ERP không
// biết) — nó nằm ở dossier.decision và engine.daHuong.ketCuc.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');

const BUOC_LLM = 'da_huong';
const TRAN_LUOT_LLM = 16; // trần lượt LLM cho một hàng (≤ 5 lượt soát nhóm song song + sửa trích + các bậc 6/8)
const SONG_SONG_MOT_CA = 6; // bậc 4: soát mọi nhóm ứng viên (NHOM_TOI_DA) cùng một lượt cho một hàng
// Trần lượt da_huong đang bay cùng lúc trong cả tiến trình. MiniMax/9Router không công bố trần đồng thời (chỉ có hạn mức
// token 5 giờ / 7 ngày); trần này giữ phần còn lại cho đường khách dùng chung khoá. Đổi bằng HS_DA_HUONG_LLM_SONG_SONG.
// Chế độ nền (ERP chạy lại mã hàng loạt, hạn chót dài): lượt hết 90 s là do mô hình suy luận lâu, không phải nhà cung cấp
// hỏng — không đếm vào ngắt mạch, để ngắt mạch không chặn cả lô (đo 06/12, hạn 300 s: stt 23, 26, 28 hỏng 1,6–5 s vì mạch mở).
const cheDoNen = (opts = {}) => opts.cheDoNen === true || process.env.HS_DA_HUONG_CHE_DO === 'nen';
const tranToanCuc = () => Math.max(1, Number(process.env.HS_DA_HUONG_LLM_SONG_SONG) || 8);
// Mô hình cho lượt LLM của động cơ: minimax (mặc định, qua llm-tier), haiku (Claude Haiku 5.5 qua SDK chính chủ, lib/llm-anthropic.js)
// hoặc gpu-nha (mô hình trên máy GPU nhà qua Ollama /api/chat, lib/llm-gpu-nha.js).
const moHinh = () => { const m = String(process.env.HS_DA_HUONG_MO_HINH ?? '').trim().toLowerCase(); return ['haiku', 'gpu-nha'].includes(m) ? m : 'minimax'; };
const TRAN_BAC = 8;
// Ứng viên bậc 4: đủ danh sách tìm trước (TOP_NHOM = 5 của tim-truoc) + 1 chỗ cho nguồn A. Đo 06/12 trên 50 ca luật-2 (không LLM):
// 3 nhóm đầu tìm trước + trần 5 → 8 ca thiếu nhóm đúng (1, 10, 11, 12, 29, 32, 43, 49; 7 ca nhóm đúng ở hạng 4–5 tìm trước);
// đủ 5 nhóm tìm trước + trần 6 → còn 1 (stt 1, nhóm đúng hạng 19, ngoài mọi trần).
const TT_DAU = 5;
const NHOM_TOI_DA = 6;
const TRAN_VONG_B4 = 3; // vòng soát bậc 4: vòng đầu + tối đa 2 vòng đưa nhóm đích (them / đích LOAI_SANG) vào soát (G2)
const HAN_BONG_MS = 150000;
const TRAN_BONG_SONG_SONG = 2;

const nz = (s) => String(s ?? '').replace(/\D/g, '');
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const maCua = (id) => (/^bieu:(\d{2,10})$/.exec(String(id || '')) || [])[1] || null;
const dinhDang = (ma) => (ma.length > 4 ? `${ma.slice(0, 4)}.${ma.slice(4, 6)}${ma.length > 6 ? `.${ma.slice(6)}` : ''}` : ma);
/** Mã trả ra hợp đồng chỉ có 4 / 6 / 8 số (bên gọi chấm theo các độ dài này): nút 5 hay 7 số thì lùi về cha. */
const maHopDong = (ma) => { const m = nz(ma); if (m.length >= 8) return m.slice(0, 8); if (m.length >= 6) return m.slice(0, 6); return m.slice(0, 4); };

function batDaHuong(opts = {}) { return (opts.engine || process.env.HS_CLASSIFY_ENGINE) === 'da-huong'; }

/** Mô tả hàng đưa LLM: đủ các trường bên gọi gửi, không thêm gì. */
function moTaHang(a = {}) {
  const facts = Array.isArray(a.facts) ? a.facts.map((f) => [f?.labelVi, f?.valueVi].filter(Boolean).join(': ')).filter(Boolean) : [];
  return [
    a.tenHang,
    a.nameZh && `Tên gốc: ${a.nameZh}`,
    a.chatLieu && `Chất liệu: ${a.chatLieu}`,
    a.congDung && `Công dụng: ${a.congDung}`,
    a.chucNang && `Chức năng: ${a.chucNang}`,
    a.specs && `Thông số: ${typeof a.specs === 'string' ? a.specs : JSON.stringify(a.specs)}`,
    facts.length && `Dữ kiện khách đã trả lời: ${facts.join('; ')}`,
  ].filter(Boolean).join('\n').slice(0, 2400);
}

/** Câu đưa vào cửa vào A: tên + các trường mô tả (không nhãn). */
function cauCuaVao(a = {}) {
  return [a.tenHang, a.chatLieu, a.congDung, a.chucNang, typeof a.specs === 'string' ? a.specs : null].filter(Boolean).join(' ').slice(0, 500);
}

// ────────────────────────────── LLM ──────────────────────────────
const HE = `Bạn là người đọc luật phân loại HS Việt Nam (biểu thuế, chú giải, SEN, ý kiến WCO). Đi đúng ADR-0004: Quy tắc 1 chọn nhóm 4 số (soát câu LOẠI TRỪ trước), rồi Quy tắc 6 xuống từng cấp gạch, chỉ so các dòng cùng cấp.
Mỗi lượt bạn nhận MÔ TẢ HÀNG, ĐƯỜNG ĐÃ CHỌN và MỘT GÓI LUẬT của một bậc (luaChon = các dòng/nhóm được chọn ở bậc này). Bạn chỉ làm một trong hai việc:
1) CHỌN đúng một id trong luaChon, căn cứ bằng câu luật NGUYÊN VĂN có trong gói;
2) DỪNG khi luật phân biệt các dòng bằng một dữ kiện mà mô tả không có (không chọn bừa, kể cả "Loại khác": "Loại khác" chỉ đúng khi hàng KHÔNG thỏa điều kiện của mọi dòng anh em).
Được chốt kèm giả định (ghi ở giaDinh) khi gần như luôn một nhánh; giả định trái mô tả thì phải DỪNG.
ĐỐI CHIẾU ĐIỀU KIỆN: với MỖI dòng trong luaChon có "dieuKien", ghi một mục doiChieu: thoa = "co" (mô tả cho thấy hàng thỏa), "khong" (mô tả cho thấy hàng KHÔNG thỏa), "chuaRo" (điều kiện phụ thuộc một dữ kiện — thành phần, chất, thông số, công dụng cụ thể — mà mô tả không nói). bangChung = đoạn chép NGUYÊN VĂN từ MÔ TẢ HÀNG làm căn cứ (tên hàng cũng là mô tả: tên đã cho thấy bản chất hàng khác hẳn loại hàng của dòng thì là "khong"). Dữ kiện quyết định mà mô tả im lặng thì là "chuaRo", KHÔNG được tự suy thành "khong".
Trả DUY NHẤT một khối JSON:
{"chon":"<id trong luaChon>|null","trich":[{"id":"<id câu luật trong gói>","cau":"<đoạn chép NGUYÊN VĂN, không sửa chữ, không thêm dấu>"}],"doiChieu":[{"dong":"<id dòng có dieuKien>","thoa":"co|khong|chuaRo","bangChung":"<chép nguyên văn từ MÔ TẢ HÀNG>|null"}],"lyDo":"<1–2 câu>","giaDinh":[],"dung":null}
Khi DỪNG: "chon":null và "dung":{"dong":["<các id trong luaChon còn phân vân>"],"diemMoHo":["<id dmh:… trong gói nếu có>"],"thieu":"<dữ kiện còn thiếu>"}.
Trích: ít nhất câu của chính dòng chọn (id bieu:…, chép đúng chữ trong luaChon) và câu chú giải/SEN quyết định nếu có. Không bịa id, không trích chữ ngoài gói.
SUY LUẬN NGẮN: đọc luaChon + dieuKien + phanBiet/diemMoHo/nguonDieuKien của gói rồi quyết định ngay; dữ kiện quyết định không có trong mô tả thì DỪNG, không cân nhắc vòng vo.`;

const HE_BAC4 = `
BẬC 4 SỐ: phải trích thêm ít nhất MỘT câu trong soatLoaiTru (câu loại trừ đã soát quanh nhóm chọn) và nói vì sao hàng không rơi vào câu đó.
Nếu nhóm đúng không có trong luaChon mà gói chỉ tới (câu loại trừ "→ nhóm X", chú giải đích), trả "chon":null,"them":["<4 số>"] để máy đưa thêm nhóm đó vào gói.`;


const HE_HAI_BAC = `
CẤP DƯỚI (capDuoi): gói kèm, cho MỖI dòng trong luaChon, các dòng con ở cấp gạch kế tiếp (chỉ cùng một cấp). Nếu bạn CHỌN được dòng ở
bậc này và từ mô tả chọn chắc được luôn một dòng con của nó, trả thêm "chonTiep":"<id dòng con trong capDuoi của dòng đã chọn>",
"trichTiep":[{"id","cau"}] (ít nhất chữ của chính dòng con, chép nguyên văn), "doiChieuTiep":[...] (đối chiếu MỌI dòng con có dieuKien
của dòng đã chọn, cùng luật như doiChieu), "giaDinhTiep":[]. Không chắc ở cấp dưới thì "chonTiep":null — máy sẽ hỏi cấp đó riêng.`;

const HE_NHOM = `Bạn là người đọc luật phân loại HS Việt Nam. BẬC 4 SỐ — SOÁT MỘT NHÓM (Quy tắc 1, ADR-0004): gói chỉ có MỘT nhóm trong luaChon. Xét hàng trong MÔ TẢ HÀNG có thuộc nhóm này không, SAU KHI soát các câu LOẠI TRỪ trong soatLoaiTru (chú giải phần/chương) và phanBiet của gói.
Trả "ket" là một trong:
- "giu": lời nhóm bao được hàng và hàng không rơi vào câu loại trừ nào. Trích câu của chính nhóm (id bieu:…) và ít nhất MỘT câu trong soatLoaiTru đã soát.
- "loai": một câu luật trong gói loại hàng khỏi nhóm (câu loại trừ, chú giải), hoặc lời nhóm rõ ràng không bao hàng. Trích đúng câu luật quyết định. Câu loại trừ chỉ tới nhóm khác thì ghi "them":["<4 số>"].
- "chuaRo": thuộc hay không còn phụ thuộc một dữ kiện mà mô tả không nói; ghi dữ kiện đó vào "thieu". Không đoán.
Trích: id phải có trong gói, "cau" chép NGUYÊN VĂN chữ của id đó, không sửa chữ. Dòng trong luaChon có "dieuKien" thì ghi doiChieu: {"dong":"<id>","thoa":"co|khong|chuaRo","bangChung":"<chép nguyên văn từ MÔ TẢ HÀNG>|null"}; dữ kiện quyết định mà mô tả im lặng là "chuaRo".
SUY LUẬN NGẮN: đọc gói rồi quyết định ngay, không cân nhắc vòng vo.
Trả DUY NHẤT một khối JSON: {"ket":"giu|loai|chuaRo","trich":[{"id":"…","cau":"…"}],"doiChieu":[],"lyDo":"<1–2 câu>","giaDinh":[],"them":[],"thieu":null}`;

const HE_NHOM_TIEP = `
CẤP DƯỚI (capDuoi): gói kèm các dòng con ở cấp gạch kế tiếp của nhóm. Nếu "ket":"giu" và từ mô tả chọn chắc được luôn một dòng con, trả thêm "chonTiep":"<id dòng con>","trichTiep":[{"id","cau"}] (ít nhất chữ của chính dòng con, chép nguyên văn), "doiChieuTiep":[...] (đối chiếu MỌI dòng con có dieuKien, cùng luật như doiChieu), "giaDinhTiep":[]. Không chắc ở cấp dưới thì "chonTiep":null — máy sẽ hỏi cấp đó riêng.`;

const HE_SIET = `Bạn là người đọc luật phân loại HS Việt Nam. BẬC 4 SỐ — LƯỢT SIẾT (Quy tắc 1, ADR-0004). Máy đã soát RIÊNG từng nhóm (mỗi lượt chỉ thấy một nhóm): có nhóm GIỮ và có nhóm CHƯA RÕ. Gói này đặt các nhóm đó CẠNH NHAU (luaChon, soatLoaiTru, phanBiet của cả gói) kèm KẾT QUẢ SOÁT RIÊNG trước đó của từng nhóm.
Việc của bạn CHỈ là xét lại từng nhóm trong danh sách "xetLai" (các nhóm chưa rõ), mỗi nhóm trả đúng một mục:
- "loai": một câu luật NGUYÊN VĂN trong gói này (câu loại trừ, chú giải, phanBiet, lời nhóm) cho thấy hàng trong MÔ TẢ HÀNG không thuộc nhóm đó. Trích id có trong gói và chép nguyên văn chữ của id đó. Không loại bằng suy đoán, bằng "nhóm kia hợp hơn", hay bằng câu ngoài gói.
- "chuaRo": thuộc hay không vẫn phụ thuộc một dữ kiện về HÀNG mà MÔ TẢ HÀNG không nói; ghi dữ kiện đó vào "thieu". "thieu" phải là dữ kiện về hàng (thành phần, công dụng, dạng, thông số…), KHÔNG được là "gói thiếu nhóm X" hay "chưa so với nhóm X" (các nhóm đã nằm cạnh nhau trong gói này), và KHÔNG được hỏi điều mô tả đã nói.
Không xét lại nhóm giữ, không chọn nhóm. SUY LUẬN NGẮN: đọc gói rồi quyết định ngay.
Trả DUY NHẤT một khối JSON: {"xetLai":[{"nhom":"<4 số>","ket":"loai|chuaRo","trich":[{"id":"…","cau":"…"}],"thieu":"<dữ kiện về hàng>|null","lyDo":"<1 câu>"}]}`;

const HE_XAC_NHAN = `Bạn là người đọc luật phân loại HS Việt Nam. Máy đã có KẾT LUẬN cho tên hàng (đi đủ 4 → 6 → 8 số, câu trích đã ghim) kèm GIẢ ĐỊNH. Việc của bạn là soát lại hai điều với MÔ TẢ HÀNG:
1) mô tả có nói rõ điều TRÁI giả định không (ví dụ giả định "bằng plastic" mà mô tả nói bằng kim loại);
2) hàng có rơi vào câu LOẠI TRỪ nào trong soatLoaiTru của nhóm không (Quy tắc 1).
Trả DUY NHẤT JSON {"dongY":true|false,"trichLoaiTru":[{"id":"<id câu trong soatLoaiTru>","cau":"<chép NGUYÊN VĂN>"}],"traiGiaDinh":["<giả định bị mô tả nói trái>"],"lyDo":"<1–2 câu>"}. dongY=true chỉ khi không trái giả định và không rơi vào câu loại trừ nào; luôn trích ít nhất một câu loại trừ đã soát.`;

let dangBay = 0;
const hangCho = [];
async function xinCho() {
  while (dangBay >= tranToanCuc()) await new Promise((r) => hangCho.push(r));
  dangBay += 1;
}
function traCho() {
  dangBay -= 1;
  const r = hangCho.shift();
  if (r) r();
}

async function goiLLM(ctx, he, nguoi) {
  const tCho = Date.now();
  await xinCho();
  ctx.choMs = (ctx.choMs || 0) + (Date.now() - tCho);
  try { return await goiLLMTrong(ctx, he, nguoi); } finally { traCho(); }
}

async function goiLLMTrong(ctx, he, nguoi) {
  if (ctx.luotLLM >= TRAN_LUOT_LLM) { const e = new Error('DA_HUONG_HET_LUOT'); e.code = 'DA_HUONG_HET_LUOT'; throw e; }
  const conMs = ctx.hanChot - Date.now();
  if (conMs < 4000) { const e = new Error('ENGINE_TIMEOUT'); e.code = 'ENGINE_TIMEOUT'; throw e; }
  ctx.luotLLM += 1;
  const t0 = Date.now();
  const llmTier = require('./llm-tier.js');
  // Lượt bị cắt ngắn theo hạn chót CỦA CA (còn < 90 s) mà hết giờ là do ca hết giờ, không phải nhà cung cấp hỏng: không đếm vào ngắt mạch.
  // Trần MỘT lượt: đường API giữ 90 s (ngân sách ca 85 s nên thực tế ≤ 85 s); chế độ nền lấy phần ngân sách ca còn lại —
  // trần 90 s cố định làm lượt chết giữa chừng dù ca còn hạn (đo 06/12, qwen think on, hạn 300 s: 11/56 lượt chết đúng 90 s).
  const goi = () => {
    const con = ctx.hanChot - Date.now();
    const tran = ctx.nen ? Math.max(1000, con) : Math.min(90000, Math.max(1000, con));
    if (moHinh() === 'haiku') {
      return require('./llm-anthropic.js').callAnthropicJson(he, nguoi, {
        maxTokens: 12000, timeoutMs: tran, hanChotMs: ctx.hanChot, nhan: BUOC_LLM,
      });
    }
    if (moHinh() === 'gpu-nha') {
      return require('./llm-gpu-nha.js').callGpuNhaJson(he, nguoi, {
        maxTokens: 12000, timeoutMs: tran, hanChotMs: ctx.hanChot, nhan: BUOC_LLM,
      });
    }
    return llmTier.callLLMJson(he, nguoi, {
      step: BUOC_LLM, temperature: 0, maxTokens: 12000, timeoutMs: tran, hanChotMs: ctx.hanChot, tier: ctx.tier,
      ...(con < 90000 || ctx.nen ? { khongDemNgatMach: true } : {}),
    });
  };
  let r;
  try { r = await goi(); } catch (e) {
    // Lỗi thoáng qua của nhà cung cấp (trả rỗng, JSON cụt, hết giờ một lượt): thử lại MỘT lần nếu còn ≥ 20 s.
    if (!/empty response|JSON|timeout|ECONNRESET|socket|50\d/i.test(String(e?.message || '')) || ctx.hanChot - Date.now() < 20000) throw e;
    ctx.thuLai = (ctx.thuLai || 0) + 1;
    r = await goi();
  }
  ctx.llm.push({ ms: Date.now() - t0, provider: r?.provider || null, model: r?.model || null, ...(r?.usage ? { usage: r.usage, usd: r.usd } : {}) });
  return r?.json && typeof r.json === 'object' ? r.json : {};
}

// ────────────────────────────── câu hỏi khách: lấy từ dữ liệu, không bịa ──────────────────────────────
function timDiemMoHo(id) {
  const m = /^dmh:(\d{2})/.exec(String(id || ''));
  if (!m) return null;
  const { hoSoChuong } = require('./tri-thuc/ho-so-doc');
  for (const ds of hoSoChuong(m[1]).moHo.values()) for (const x of ds) if (x.id === id) return x;
  return null;
}

/**
 * Câu hỏi cho bậc DỪNG: (1) điểm mơ hồ LLM nêu (cauHoiKhach của người đọc), (2) điều kiện của các dòng còn phân vân
 * (dieu-kien.jsonl, cauHoi), (3) câu hỏi tên thị trường của cửa vào A (bậc 4), (4) cuối cùng mới là câu liệt kê dòng luật.
 */
function cauHoiTuDuLieu({ dong = [], diemMoHo = [], hoiKhachA = null, bac4 = false }) {
  const { chu } = require('./tri-thuc/ghim-toa-do');
  const { hoSoChuong } = require('./tri-thuc/ho-so-doc');
  const ra = [];
  const them = (q) => { if (q.questionVi && !ra.some((x) => x.questionVi === q.questionVi)) ra.push(q); };
  for (const id of diemMoHo) {
    const x = timDiemMoHo(id);
    if (!x) continue;
    const hoi = x.chotNguoiDoc?.cauHoiKhach || x.phanBien?.cauHoiKhach || x.cauHoi;
    them({ attribute: null, questionVi: clip(hoi, 600), nguon: x.id, nguonLoai: 'DIEM_MO_HO', canCuLa: 'CAU_LUAT', canCu: [...new Set((x.canCuNguoiDoc || []).map((c) => c.idCau).filter(Boolean))].slice(0, 6) });
  }
  for (const id of dong) {
    const ma = maCua(id);
    if (!ma) continue;
    const ds = (hoSoChuong(ma.slice(0, 2)).dieuKien.get(id) || []).slice().sort((p, q) => (p.phu ? 1 : 0) - (q.phu ? 1 : 0));
    for (const d of ds.slice(0, 2)) them({ attribute: null, questionVi: clip(d.cauHoi, 400), nguon: d.id, nguonLoai: 'DIEU_KIEN', canCuLa: 'CAU_LUAT', dong: id, canCu: [d.nguon, ...[].concat(d.moNguon || [])].filter(Boolean).slice(0, 4) });
  }
  if (!ra.length && bac4 && hoiKhachA?.cauHoi?.length) {
    // Câu do mô hình (Gemini) soạn từ TÊN THỊ TRƯỜNG (TEN_THI_TRUONG_CAN_HOI): căn cứ chỉ là dòng biểu ứng viên mà câu chỉ tới, KHÔNG
    // phải câu luật nêu dữ kiện được hỏi (soát dữ liệu: thẻ agy). Gắn nguồn để bên dùng bỏ được cả lớp câu này.
    for (const q of hoiKhachA.cauHoi) them({ attribute: null, questionVi: clip(q, 400), nguon: `tu-dien:${hoiKhachA.thucThe}`, nguonLoai: 'TEN_THI_TRUONG', canCuLa: 'DONG_BIEU_UNG_VIEN', canCu: hoiKhachA.ungVien || [] });
  }
  if (!ra.length && dong.length) {
    them({
      attribute: null,
      questionVi: `Hàng thuộc dòng nào sau đây (theo đúng chữ biểu thuế): ${dong.map((id) => `${dinhDang(maCua(id) || '')} "${clip(String(chu(id) || '').replace(/^[\s-]+/, ''), 140)}"`).join('; ')}?`,
      nguon: 'LUA_CHON', nguonLoai: 'LUA_CHON', canCuLa: 'DONG_BIEU', canCu: dong,
    });
  }
  return ra.slice(0, 4);
}

// ────────────────────────────── kiểm vết từng bước ──────────────────────────────
function chuanTrich(ds) {
  return (Array.isArray(ds) ? ds : []).map((t) => ({ id: String(t?.id || '').trim(), cau: String(t?.cau ?? '') })).filter((t) => t.id && t.cau.trim()).slice(0, 8);
}

/** Kiểm vết cả đường tới bước cuối; trả lỗi CỦA bước cuối (trích hỏng, đường đi, thiếu câu loại trừ). */
function kiemBuocCuoi(vet) {
  const { kiemVet } = require('./tri-thuc/kiem-vet');
  const kv = kiemVet({ vet });
  if (kv.loi) return { dat: false, loi: kv.loi, kv };
  const b = kv.vet[kv.vet.length - 1];
  const hong = (b.trich || []).filter((t) => !t.ok);
  const loi = [];
  if (!b.duongDi?.ok) loi.push({ kieu: b.duongDi?.lyDo, ...(b.duongDi?.nutBoQua ? { nutBoQua: b.duongDi.nutBoQua } : {}) });
  if (b.soatLoaiTru && !b.soatLoaiTru.ok) loi.push({ kieu: 'THIEU_TRICH_LOAI_TRU', vd: b.soatLoaiTru.vd });
  for (const t of hong) loi.push({ kieu: t.kieu || t.lyDo, id: t.id, ...(t.nguyenVan ? { nguyenVan: t.nguyenVan } : {}) });
  const coTrich = (vet[vet.length - 1]?.trich || []).length > 0; // kv có thể bớt mục đạt khi quá 8 KB: đếm trên đầu vào
  return { dat: loi.length === 0 && coTrich, loi, kv, buoc: b };
}

function loiKiemChoLLM(k) {
  const { GOI_Y } = require('./tri-thuc/kiem-vet');
  const { chu } = require('./tri-thuc/ghim-toa-do');
  const kieu = [...new Set(k.loi.map((l) => l.kieu).filter(Boolean))];
  const chuLuat = {};
  for (const l of k.loi) if (l.id && !(l.id in chuLuat) && chu(l.id) != null) chuLuat[l.id] = clip(chu(l.id), 400);
  if (!(k.buoc?.trich || []).length) kieu.push('TRICH_RONG');
  return JSON.stringify({ loi: k.loi, goiY: Object.fromEntries(kieu.map((x) => [x, GOI_Y[x] || x])), chuLuat });
}

// ────────────────────────────── một bậc: LLM chọn trong gói ──────────────────────────────
function duongDaChonChu(vet) {
  const { chu } = require('./tri-thuc/ghim-toa-do');
  if (!vet.length) return '(chưa có — đây là bậc 4 số)';
  return vet.map((b) => `${b.chon} «${clip(chu(b.chon), 160)}»`).join(' → ');
}

const chuanChu = (s) => String(s ?? '').normalize('NFC').toLocaleLowerCase('vi').replace(/[\s"“”]+/g, ' ').replace(/[\s.…;,]+$/u, '').trim();

/**
 * Cổng đối chiếu điều kiện (ADR-0004: "Loại khác" chỉ đúng khi hàng không thỏa điều kiện mọi dòng anh em; thiếu dữ kiện thì
 * DỪNG ở bậc đó). Máy KHÔNG xét nghĩa — chỉ kiểm hai điều LLM khai: (1) bằng chứng "co"/"khong" là đoạn có NGUYÊN VĂN trong
 * mô tả hàng (không có thì hạ thành "chuaRo"); (2) lựa chọn khớp bảng đối chiếu. Ở bậc 4 (Quy tắc 1, CEO 24/11 chốt kèm giả
 * định) dòng "chuaRo" được ghi thành giả định; ở bậc 6/8 thì dừng hỏi bằng điều kiện của dòng đó trong hồ sơ đọc một lần.
 */
function congDoiChieu(ctx, goi, tl, { bac4 }) {
  const coDK = (goi.luaChon || []).filter((l) => Array.isArray(l.dieuKien) && l.dieuKien.length);
  if (!coDK.length) return { bang: [], dung: null, giaDinh: [] };
  const moTa = chuanChu(ctx.moTa);
  const theoDong = new Map();
  for (const d of tl.doiChieu) {
    let id = String(d?.dong || '').trim();
    if (/^\d{4,8}$/.test(id)) id = `bieu:${id}`;
    if (id && !theoDong.has(id)) theoDong.set(id, d);
  }
  const bang = coDK.map((l) => {
    const d = theoDong.get(l.id) || {};
    let thoa = ['co', 'khong', 'chuaRo'].includes(d.thoa) ? d.thoa : 'chuaRo';
    const bc = d.bangChung ? clip(d.bangChung, 300) : '';
    const bcChuan = chuanChu(bc);
    const bcOk = bcChuan.length >= 2 && moTa.includes(bcChuan);
    const ra = { dong: l.id, thoa };
    if (bc) ra.bangChung = bc;
    if (thoa !== 'chuaRo' && !bcOk) { ra.thoa = 'chuaRo'; ra.haCap = bc ? 'BANG_CHUNG_KHONG_CO_TRONG_MO_TA' : 'THIEU_BANG_CHUNG'; thoa = 'chuaRo'; }
    if (!theoDong.has(l.id)) ra.haCap = 'KHONG_DOI_CHIEU';
    return ra;
  });
  const cuaChon = bang.find((b) => b.dong === tl.chon);
  const anhEm = bang.filter((b) => b.dong !== tl.chon);
  let thieu = null; let dong = [];
  if (cuaChon && cuaChon.thoa !== 'co') {
    thieu = `Dòng ${tl.chon} có điều kiện mà mô tả chưa cho thấy hàng thỏa.`;
    dong = [tl.chon, ...anhEm.filter((b) => b.thoa !== 'khong').map((b) => b.dong)];
  } else if (!cuaChon) {
    const co = anhEm.filter((b) => b.thoa === 'co');
    const chua = anhEm.filter((b) => b.thoa === 'chuaRo');
    if (co.length) { thieu = 'Mô tả cho thấy hàng thỏa điều kiện của dòng anh em, không phải dòng đã chọn.'; dong = [...co.map((b) => b.dong), tl.chon]; } else if (chua.length && !bac4) { thieu = `Chưa đủ dữ kiện để loại các dòng anh em có điều kiện (${chua.map((b) => b.dong).join(', ')}) trước khi chọn dòng còn lại.`; dong = [...chua.map((b) => b.dong), tl.chon]; }
  }
  const giaDinh = bac4 && !thieu && !cuaChon
    ? anhEm.filter((b) => b.thoa === 'chuaRo').map((b) => `Hàng không thỏa điều kiện của ${b.dong} (mô tả chưa nói, chốt nhóm kèm giả định)`) : [];
  return { bang, dung: thieu ? { dong: [...new Set(dong)], diemMoHo: [], thieu } : null, giaDinh };
}

/**
 * Gói đưa LLM: bỏ các mục chỉ là danh sách id chưa kèm chữ (phaiDoc: cauDau rỗng) và lời hướng dẫn công cụ — LLM không đọc
 * được id trơn, chỉ làm nó suy luận vòng vo (đo 05/12: MiniMax tiêu hết 8.000 token suy luận ở bậc 8 số rồi trả rỗng).
 * Mọi câu luật có chữ (luaChon, dieuKien, soatLoaiTru, phanBiet, diemMoHo, nguonDieuKien, chuGiaiDich) giữ nguyên.
 */
function goiChoLLM(goi) {
  const { phaiDoc, huongDan, kichThuoc, layDu, ...gon } = goi || {};
  const coChu = (phaiDoc || []).map((b) => ({ ...b, muc: (b.muc || []).filter((m) => m.nguyenVan || (m.cauDau && String(m.cauDau).trim())) })).filter((b) => b.muc.length);
  return coChu.length ? { ...gon, phaiDoc: coChu } : gon;
}

/** Dòng con cấp kế của từng dòng trong luaChon (gọn: id, chu, dieuKien) để LLM chọn luôn hai cấp trong một lượt; quá TRAN_CAP_DUOI ký tự thì bỏ. */
const TRAN_CAP_DUOI = 7000;
function capDuoiCua(goi, q) {
  const { goiBac } = require('./tri-thuc/goi-bac');
  const ra = {};
  for (const l of goi.luaChon || []) {
    if (!/^bieu:\d+$/.test(l.id)) continue;
    let gc = null;
    try { gc = goiBac({ nut: l.id, q }); } catch { gc = null; }
    if (!gc || gc.loi || gc.la || !(gc.luaChon || []).length) continue;
    ra[l.id] = gc.luaChon.map((c) => ({ id: c.id, chu: c.chu, ...(Array.isArray(c.dieuKien) && c.dieuKien.length ? { dieuKien: c.dieuKien } : {}) }));
  }
  return Object.keys(ra).length && JSON.stringify(ra).length <= TRAN_CAP_DUOI ? ra : null;
}

/**
 * Bước kế đã được LLM chọn sẵn trong lượt trước (chonTiep): soát bằng đúng các cổng máy của một bậc (id trong gói cấp đó,
 * đối chiếu điều kiện, kiem_vet) mà không gọi LLM. Trả dạng kết quả của hoiMotBac, hoặc null nếu trích sai (khi đó hỏi cấp riêng).
 */
function soatTiep(ctx, goi, tiep) {
  const ids = new Set((goi.luaChon || []).map((l) => l.id));
  if (!tiep?.chon || !ids.has(tiep.chon)) return null;
  const tl = { chon: tiep.chon, trich: tiep.trich, lyDo: 'Chọn cùng lượt với cấp trên.', giaDinh: tiep.giaDinh || [], dung: null, them: [], doiChieu: tiep.doiChieu || [] };
  const cong = congDoiChieu(ctx, goi, tl, { bac4: false });
  tl.doiChieu = cong.bang;
  tl.giaDinh = [...tl.giaDinh, ...cong.giaDinh];
  if (cong.dung) return { ...tl, chon: null, chonNghieng: tl.chon, dung: cong.dung, kiem: null, chanBoiDoiChieu: true, gopLuot: true };
  const kiem = kiemBuocCuoi([...ctx.vet, { bac: `${maCua(tl.chon).length} số`, chon: tl.chon, trich: tl.trich }]);
  return kiem.dat ? { ...tl, kiem, gopLuot: true } : null;
}

/**
 * Hỏi LLM một bậc trên gói goiBac. Trả { chon, trich, lyDo, giaDinh, dung, them, kiem } — kiem là kết quả kiem_vet của bước
 * này (đã sửa trích tối đa một lần nếu máy báo sai).
 */
async function hoiMotBac(ctx, goi, { bac4 = false, goiYA = null }) {
  const ids = new Set((goi.luaChon || []).map((l) => l.id));
  // Bậc 4 đã nặng (≤ 5 nhóm + soát loại trừ): không kèm cấp dưới, gói gấp đôi làm MiniMax suy luận quá 85 s (đo 06/12).
  const capDuoi = bac4 ? null : capDuoiCua(goi, ctx.cuaVao);
  const nguoiGoc = [
    `MÔ TẢ HÀNG:\n${ctx.moTa}`,
    `ĐƯỜNG ĐÃ CHỌN: ${duongDaChonChu(ctx.vet)}`,
    ctx.giaDinh.length ? `GIẢ ĐỊNH ĐÃ GHI: ${ctx.giaDinh.join('; ')}` : null,
    goiYA ? `GỢI Ý CỬA VÀO (tên → luật, chỉ để đọc, không phải căn cứ): ${goiYA}` : null,
    `GÓI LUẬT (${goi.bac}):\n${JSON.stringify(goiChoLLM(goi))}`,
    capDuoi ? `CẤP DƯỚI (capDuoi):\n${JSON.stringify(capDuoi)}` : null,
  ].filter(Boolean).join('\n\n');
  const he = (bac4 ? HE + HE_BAC4 : HE) + (capDuoi ? HE_HAI_BAC : '');
  let nguoi = nguoiGoc;
  let tl = null;
  let kiem = null;
  for (let lan = 0; lan < 2; lan += 1) {
    const j = await goiLLM(ctx, he, nguoi);
    tl = {
      chon: j.chon ? String(j.chon).trim() : null,
      trich: chuanTrich(j.trich),
      lyDo: clip(j.lyDo, 400),
      giaDinh: (Array.isArray(j.giaDinh) ? j.giaDinh : []).map((g) => clip(g, 200)).filter(Boolean).slice(0, 4),
      dung: j.dung && typeof j.dung === 'object' ? {
        dong: (Array.isArray(j.dung.dong) ? j.dung.dong : []).map(String).filter((x) => ids.has(x)),
        diemMoHo: (Array.isArray(j.dung.diemMoHo) ? j.dung.diemMoHo : []).map(String).filter((x) => /^dmh:/.test(x)),
        thieu: clip(j.dung.thieu, 300),
      } : null,
      them: bac4 ? (Array.isArray(j.them) ? j.them : []).map(nz).filter((x) => x.length === 4) : [],
      doiChieu: Array.isArray(j.doiChieu) ? j.doiChieu : [],
      tiep: null,
    };
    if (capDuoi) tl.tiep = docTiep(j);
    if (tl.chon && /^\d{4,8}$/.test(tl.chon)) tl.chon = `bieu:${tl.chon}`;
    if (!tl.chon) return { ...tl, kiem: null };
    if (!ids.has(tl.chon)) {
      if (lan === 0) { nguoi = `${nguoiGoc}\n\nLẦN TRƯỚC bạn chọn "${tl.chon}" — không có trong luaChon. Chọn đúng một id trong luaChon hoặc DỪNG.`; continue; }
      return { ...tl, chon: null, dung: { dong: [...ids], diemMoHo: [], thieu: 'LLM chọn id ngoài gói' }, kiem: null, loiChon: true };
    }
    const cong = congDoiChieu(ctx, goi, tl, { bac4 });
    tl.doiChieu = cong.bang;
    tl.giaDinh = [...tl.giaDinh, ...cong.giaDinh];
    if (cong.dung) return { ...tl, chon: null, chonNghieng: tl.chon, dung: cong.dung, kiem: null, chanBoiDoiChieu: true };
    kiem = kiemBuocCuoi([...ctx.vet, { bac: `${maCua(tl.chon).length} số`, chon: tl.chon, trich: tl.trich }]);
    if (kiem.dat || lan === 1) break;
    ctx.suaTrich += 1;
    nguoi = `${nguoiGoc}\n\nLẦN TRƯỚC bạn trả: ${JSON.stringify({ chon: tl.chon, trich: tl.trich })}\nMÁY KIỂM VẾT BÁO SAI (sửa đúng các mục này, giữ lựa chọn nếu vẫn đúng; trích phải chép nguyên văn từ chuLuat/gói): ${loiKiemChoLLM(kiem)}`;
  }
  return { ...tl, kiem };
}


/** Phần chonTiep chung cho hoiMotBac và soatMotNhom. */
function docTiep(j) {
  if (!j?.chonTiep) return null;
  let ct = String(j.chonTiep).trim();
  if (/^\d{4,8}$/.test(ct)) ct = `bieu:${ct}`;
  return { chon: ct, trich: chuanTrich(j.trichTiep), doiChieu: Array.isArray(j.doiChieuTiep) ? j.doiChieuTiep : [],
    giaDinh: (Array.isArray(j.giaDinhTiep) ? j.giaDinhTiep : []).map((g) => clip(g, 200)).filter(Boolean).slice(0, 4) };
}

/**
 * Bậc 4, hướng C (ADR-0013): soát MỘT nhóm trong một lượt riêng — giữ / loại (kèm id câu luật) / chưa rõ. Máy kiểm:
 * "giu" qua đúng cổng của bậc 4 cũ (đối chiếu điều kiện + kiem_vet, sửa trích tối đa một lần); "loai" chỉ tính khi câu
 * căn cứ có id trong gói và chép nguyên văn, không thì hạ thành "chuaRo" (không được loại suông).
 */
async function soatMotNhom(ctx, nhom, goiYA) {
  const { goiBac } = require('./tri-thuc/goi-bac');
  const { chu } = require('./tri-thuc/ghim-toa-do');
  const t0 = Date.now();
  const id = `bieu:${nhom}`;
  const g = goiBac({ ungVien: [nhom], q: ctx.cuaVao });
  if (g.loi || !(g.luaChon || []).length) return { nhom, ket: 'chuaRo', haCap: 'GOI_RONG', loi: g.loi || null, ms: 0 };
  ctx.goiLon = Math.max(ctx.goiLon || 0, g.kichThuoc || 0);
  const capDuoi = capDuoiCua(g, ctx.cuaVao);
  const goiStr = JSON.stringify(goiChoLLM(g));
  const nguoiGoc = [
    `MÔ TẢ HÀNG:\n${ctx.moTa}`,
    ctx.giaDinh.length ? `GIẢ ĐỊNH ĐÃ GHI: ${ctx.giaDinh.join('; ')}` : null,
    goiYA ? `GỢI Ý CỬA VÀO (tên → luật, chỉ để đọc, không phải căn cứ): ${goiYA}` : null,
    `GÓI LUẬT (${g.bac}, nhóm ${nhom}):\n${goiStr}`,
    capDuoi ? `CẤP DƯỚI (capDuoi):\n${JSON.stringify(capDuoi)}` : null,
  ].filter(Boolean).join('\n\n');
  const he = HE_NHOM + (capDuoi ? HE_NHOM_TIEP : '');
  let nguoi = nguoiGoc;
  for (let lan = 0; lan < 2; lan += 1) {
    const j = await goiLLM(ctx, he, nguoi);
    const ket = ['giu', 'loai', 'chuaRo'].includes(j.ket) ? j.ket : 'chuaRo';
    const trich = chuanTrich(j.trich);
    const x = {
      nhom, ket, trich,
      lyDo: clip(j.lyDo, 400),
      giaDinh: (Array.isArray(j.giaDinh) ? j.giaDinh : []).map((v) => clip(v, 200)).filter(Boolean).slice(0, 4),
      them: (Array.isArray(j.them) ? j.them : []).map(nz).filter((m) => m.length === 4 && m !== nhom),
      thieu: j.thieu ? clip(j.thieu, 300) : null,
      doiChieu: Array.isArray(j.doiChieu) ? j.doiChieu : [],
    };
    const ms = () => Date.now() - t0;
    if (ket === 'chuaRo') return { ...x, ms: ms() };
    if (ket === 'loai') {
      const c = canCuLoai(trich, goiStr, nhom);
      if (c?.canCu) return { ...x, canCu: c.canCu.id, dich: dichNhomCua(c.canCu.id, nhom), ms: ms() };
      return { ...x, ket: 'chuaRo', haCap: c?.haCap || 'CAN_CU_LOAI_KHONG_HOP_LE', ms: ms() };
    }
    const cong = congDoiChieu(ctx, g, { chon: id, trich, doiChieu: x.doiChieu }, { bac4: true });
    if (cong.dung) return { ...x, ket: 'chuaRo', doiChieu: cong.bang, thieu: cong.dung.thieu, haCap: 'DOI_CHIEU', ms: ms() };
    const kiem = kiemBuocCuoi([...ctx.vet, { bac: '4 số', chon: id, trich }]);
    if (kiem.dat) return { ...x, doiChieu: cong.bang, giaDinh: [...x.giaDinh, ...cong.giaDinh], kiem, tiep: capDuoi ? docTiep(j) : null, ms: ms() };
    if (lan === 1) return { ...x, ket: 'chuaRo', haCap: 'KIEM_VET_SAI', ms: ms() };
    ctx.suaTrich += 1;
    nguoi = `${nguoiGoc}\n\nLẦN TRƯỚC bạn trả: ${JSON.stringify({ ket, trich })}\nMÁY KIỂM VẾT BÁO SAI (sửa đúng các mục này, giữ kết luận nếu vẫn đúng; trích phải chép nguyên văn từ chuLuat/gói): ${loiKiemChoLLM(kiem)}`;
  }
  return { nhom, ket: 'chuaRo', haCap: 'KHONG_RO', ms: Date.now() - t0 };
}

/**
 * Cổng căn cứ "loai" (chung cho lượt soát riêng và lượt siết). Một câu trích phải:
 *   (1) có id trong gói, có chữ trong kho, chép nguyên văn (≥ 8 ký tự) — như cũ;
 *   (2) G1: thuộc LỚP LOẠI TRỪ của chính nhóm bị loại — gốc một cạnh LOAI_SANG KHOP xuất phát từ Phần/Chương/chú giải nhóm đó
 *       (lib/tri-thuc/loai-tru.js › cauLoaiTruRa), hoặc chính lời nhóm (bieu:NNNN). Câu mô tả phạm vi ("Nhóm này gồm…"), câu kéo
 *       vào đích, câu của nhóm khác không phải căn cứ loại.
 * Trả { canCu } khi đạt; { haCap } khi có câu chép đúng mà không câu nào thuộc lớp loại trừ; null khi không câu nào chép đúng.
 * Đo 06/12 (Haiku h29/r2/r3/s25/f8): 59/576 lượt loại cũ dựa vào câu ngoài lớp loại trừ, 1 lượt trong đó loại oan nhóm đúng.
 */
function canCuLoai(trich, goiStr, nhom) {
  const { chu } = require('./tri-thuc/ghim-toa-do');
  const dung = (trich || []).filter((t) => goiStr.includes(JSON.stringify(t.id)) && chu(t.id) != null
    && chuanChu(t.cau).length >= 8 && chuanChu(chu(t.id)).includes(chuanChu(t.cau)));
  if (!dung.length) return null;
  const lop = require('./tri-thuc/loai-tru').cauLoaiTruRa(nhom);
  const canCu = dung.find((t) => t.id === `bieu:${nhom}` || lop.has(t.id));
  return canCu ? { canCu } : { haCap: 'CAN_CU_KHONG_PHAI_LOAI_TRU' };
}

/** Nhóm 4 số mà câu căn cứ loại trỏ tới (đích LOAI_SANG trong dữ liệu, chỉ đích là dòng biểu). */
function dichNhomCua(id, nhom) {
  return [...new Set(require('./tri-thuc/loai-tru').dichLoaiTru(id).map((d) => (/^bieu:(\d{4})/.exec(d) || [])[1]).filter((m) => m && m !== nhom))];
}

/**
 * Lượt siết bậc 4 (ADR-0004, Quy tắc 1): sau vòng soát riêng, nếu có nhóm giữ và nhóm chưa rõ thì MỘT lượt đặt chúng cạnh nhau
 * (gói nhiều ứng viên của goiBac, đúng đường "so riêng các nhóm giữ") kèm kết quả soát riêng trước đó. Mỗi nhóm chưa rõ chỉ ra
 * "loai" khi câu căn cứ qua cùng cổng canCuLoai; không thì vẫn chưa rõ (dữ kiện thiếu mới nếu có) — luật chốt bậc 4 vẫn dừng hỏi.
 * Đo 06/12 (Haiku 29 ca): ≥ 5 ca một nhóm giữ + một nhóm chưa rõ chỉ vì lượt soát riêng không thấy nhóm kia (stt 14, 19, 28, 32, 38).
 * Nhóm Chương 98 không đem siết (chưa số hoá chú giải Chương 98 về quan hệ với Chương 1–97): giữ nguyên chưa rõ.
 */
async function sietBac4(ctx, giu, chua, goiYA, daSoat = new Set()) {
  const { goiBac } = require('./tri-thuc/goi-bac');
  const t0 = Date.now();
  const xet = chua.filter((c) => !String(c.nhom).startsWith('98') && c.haCap !== 'DICH_CHUA_SOAT');
  if (!xet.length) return { goi: false, ket: [] };
  const ds = [...giu.map((x) => x.nhom), ...xet.map((x) => x.nhom)];
  const g = goiBac({ ungVien: ds, q: ctx.cuaVao });
  if (g.loi || !(g.luaChon || []).length) return { goi: false, loi: g.loi || 'GOI_RONG', ket: [] };
  ctx.goiLon = Math.max(ctx.goiLon || 0, g.kichThuoc || 0);
  const goiStr = JSON.stringify(goiChoLLM(g));
  const truoc = [...giu, ...xet].map((x) => ({
    nhom: x.nhom, ket: x.ket, ...(x.haCap ? { haCap: x.haCap } : {}), lyDo: x.lyDo || null,
    trich: (x.trich || []).slice(0, 4), thieu: x.thieu || null,
  }));
  const nguoi = [
    `MÔ TẢ HÀNG:\n${ctx.moTa}`,
    ctx.giaDinh.length ? `GIẢ ĐỊNH ĐÃ GHI: ${ctx.giaDinh.join('; ')}` : null,
    goiYA ? `GỢI Ý CỬA VÀO (tên → luật, chỉ để đọc, không phải căn cứ): ${goiYA}` : null,
    `KẾT QUẢ SOÁT RIÊNG TRƯỚC: ${JSON.stringify(truoc)}`,
    `XÉT LẠI (xetLai): ${xet.map((x) => x.nhom).join(', ')}`,
    `GÓI LUẬT (${g.bac}, nhóm ${ds.join(', ')}):\n${goiStr}`,
  ].filter(Boolean).join('\n\n');
  const j = await goiLLM(ctx, HE_SIET, nguoi);
  const tl = Array.isArray(j.xetLai) ? j.xetLai : [];
  const ket = xet.map((c) => {
    const m = tl.find((y) => nz(y?.nhom).slice(0, 4) === c.nhom);
    const thieu = m?.thieu ? clip(m.thieu, 300) : null;
    const lyDo = m?.lyDo ? clip(m.lyDo, 300) : null;
    if (!m || m.ket !== 'loai') return { nhom: c.nhom, ket: 'chuaRo', ...(thieu ? { thieu } : {}), ...(lyDo ? { lyDo } : {}), ...(m ? {} : { haCap: 'SIET_KHONG_TRA' }) };
    const cc = canCuLoai(chuanTrich(m.trich), goiStr, c.nhom);
    if (!cc?.canCu) return { nhom: c.nhom, ket: 'chuaRo', haCap: cc?.haCap || 'CAN_CU_LOAI_KHONG_HOP_LE', ...(lyDo ? { lyDo } : {}) };
    // G2 cho lượt siết: câu loại trỏ tới nhóm chưa soát → không loại được ở lượt này (không mở thêm vòng soát sau lượt siết).
    const chuaSoat = dichNhomCua(cc.canCu.id, c.nhom).filter((d) => !daSoat.has(d) && require('./tri-thuc/ghim-toa-do').chu(`bieu:${d}`) != null);
    if (chuaSoat.length) return { nhom: c.nhom, ket: 'chuaRo', haCap: 'DICH_CHUA_SOAT', thieu: null, ...(lyDo ? { lyDo } : {}), dichChuaSoat: chuaSoat };
    return { nhom: c.nhom, ket: 'loai', canCu: cc.canCu.id, ...(lyDo ? { lyDo } : {}) };
  });
  return { goi: true, ds, ket, ms: Date.now() - t0 };
}

/** Soát song song mọi nhóm ứng viên (≤ SONG_SONG_MOT_CA một lúc; trần toàn cục ở goiLLM). Lỗi một nhóm không làm hỏng nhóm khác. */
async function soatTungNhom(ctx, ungVien, goiYA) {
  const ra = [];
  for (let i = 0; i < ungVien.length; i += SONG_SONG_MOT_CA) {
    const lo = ungVien.slice(i, i + SONG_SONG_MOT_CA);
    ra.push(...await Promise.all(lo.map((m) => soatMotNhom(ctx, m, goiYA).catch((e) => ({ nhom: m, ket: 'loi', code: e?.code || null, loi: clip(e?.message || e, 200) })))));
  }
  return ra;
}

// ────────────────────────────── hướng A ──────────────────────────────
function nhomTuA(tri) {
  const ra = new Map(); // nhóm 4 số → { loai: THUC_THE | CAU | CUM_CON, nguon: [...] }
  const hang = { THUC_THE: 3, CAU: 2, CUM_CON: 1 };
  // dongBieu: nhóm được nêu bằng chính lời DÒNG BIỂU (bieu:…) — Quy tắc 1 đọc lời nhóm/dòng biểu trước chú giải, SEN.
  const ghi = (ma, loai, nguon, dongBieu = false) => {
    const m4 = nz(ma).slice(0, 4);
    if (m4.length !== 4) return;
    const cu = ra.get(m4);
    if (!cu) ra.set(m4, { loai, nguon: [nguon], dongBieu });
    else { if (hang[loai] > hang[cu.loai]) cu.loai = loai; if (dongBieu) cu.dongBieu = true; if (cu.nguon.length < 3 && !cu.nguon.includes(nguon)) cu.nguon.push(nguon); }
  };
  for (const t of tri || []) {
    if (!t) continue;
    if (t.ketLuan) ghi(t.ketLuan.ma, 'THUC_THE', `kết luận: ${t.ketLuan.thucThe}`);
    for (const e of t.thucThe || []) {
      // Tên thực thể chỉ NẰM TRONG câu mô tả (vd thành phần "hương liệu" trong mô tả đồ uống) không phải tên hàng: hướng A yếu.
      const loai = e.timBang === 'nghia' ? 'CUM_CON' : (e.kieuKhop === 'NAM_TRONG_CAU' ? 'CAU' : 'THUC_THE');
      for (const x of e.thuoc || []) if (/^bieu:\d{4}/.test(x.nut)) ghi(maCua(x.nut) || nz(x.nut), loai, `thực thể "${clip(e.ten, 60)}"`);
      if (e.chot?.ma) ghi(e.chot.ma, loai, `thực thể "${clip(e.ten, 60)}" (chốt ${e.chot.ma})`);
    }
    for (const c of t.cau || []) {
      const m = /^(?:bieu|nhom|sen|wco|phan-nhom):(\d{4,8})/.exec(String(c.nut || c.id || ''));
      if (!m) continue;
      ghi(m[1], c.kieuKhop === 'CUM_CON' ? 'CUM_CON' : 'CAU', `câu ${c.id}${c.cumKhop ? ` ("${clip(c.cumKhop, 30)}")` : ''}`, /^bieu:/.test(String(c.id || '')));
    }
  }
  return ra;
}

function goiYTuA(tri, nhom) {
  const dong = [];
  for (const t of tri || []) {
    for (const e of (t?.thucThe || []).slice(0, 4)) {
      const nut = [...new Set((e.thuoc || []).map((x) => x.nut))].filter((x) => nhom.some((m) => String(x).startsWith(`bieu:${m}`)));
      if (!nut.length) continue;
      const dk = [...new Set((e.thuoc || []).map((x) => x.dieuKien).filter(Boolean))];
      dong.push(`"${clip(e.ten, 80)}" → ${nut.join(', ')}${dk.length ? ` (điều kiện: ${dk.join('; ')})` : ''}${e.kieuKhop ? ` [${e.kieuKhop}: chỉ là tên nằm trong mô tả]` : ''}`);
    }
    if (t?.hoiKhach) dong.push(`Từ điển tên hàng ghi: tên "${t.hoiKhach.thucThe}" cần hỏi ở bậc ${t.hoiKhach.bac}: ${t.hoiKhach.cauHoi.join(' ')}`);
  }
  return dong.length ? [...new Set(dong)].slice(0, 6).join(' | ') : null;
}

// ────────────────────────────── đường kết luận của A (đường 1 lượt) ──────────────────────────────
async function xacNhanKetLuan(ctx, kl) {
  const { goiBac } = require('./tri-thuc/goi-bac');
  const { chu } = require('./tri-thuc/ghim-toa-do');
  const m4 = kl.ma.slice(0, 4);
  const g4 = goiBac({ ungVien: [m4], q: ctx.cuaVao });
  const soat = g4.soatLoaiTru || [];
  const nguoiGoc = [
    `MÔ TẢ HÀNG:\n${ctx.moTa}`,
    `KẾT LUẬN CỦA MÁY: mã ${kl.ma} (thực thể "${kl.thucThe}")\nCăn cứ: ${JSON.stringify(kl.canCu)}\nGiả định: ${JSON.stringify(kl.giaDinh || [])}`,
    `soatLoaiTru (nhóm ${m4}): ${JSON.stringify(soat)}`,
  ].join('\n\n');
  // vết = canCu của kết luận, theo bậc; nút trung gian bị bỏ qua (boQuaBac) thêm bước với chính chữ nút đó (giả định đã ghi).
  const theoBac = new Map();
  for (const c of kl.canCu || []) { if (!theoBac.has(c.bac)) theoBac.set(c.bac, []); theoBac.get(c.bac).push({ id: c.id, cau: c.cau }); }
  const vetGoc = [];
  for (const [bac, ds] of theoBac) {
    const chon = (ds.find((x) => /^bieu:\d+$/.test(x.id)) || {}).id;
    if (!chon) continue;
    vetGoc.push({ bac, chon, trich: ds });
  }
  vetGoc.sort((p, q) => maCua(p.chon).length - maCua(q.chon).length);
  for (const nut of kl.boQuaBac || []) {
    const i = vetGoc.findIndex((x) => maCua(x.chon).length > maCua(nut).length);
    if (i >= 0) vetGoc.splice(i, 0, { bac: `${maCua(nut).length} số`, chon: nut, trich: [{ id: nut, cau: String(chu(nut) || '') }], giaDinh: true });
  }
  const { kiemVet, kiemTrich, GOI_Y } = require('./tri-thuc/kiem-vet');
  let nguoi = nguoiGoc; let j = {}; let vet = vetGoc; let kv = null;
  for (let lan = 0; lan < 2; lan += 1) {
    j = await goiLLM(ctx, HE_XAC_NHAN, nguoi);
    const trichLT = chuanTrich(j.trichLoaiTru);
    vet = vetGoc.map((x, i) => (i === 0 ? { ...x, trich: [...x.trich, ...trichLT] } : x));
    kv = kiemVet({ vet: vet.map(({ bac, chon, trich }) => ({ bac, chon, trich })) });
    if (kv.dat || j.dongY !== true || lan === 1) break;
    // Chỉ trả lại phần LLM tự viết (câu loại trừ); căn cứ của kết luận là dữ liệu đã ghim, không bắt LLM sửa.
    const hong = trichLT.map(kiemTrich).filter((t) => !t.ok);
    const thieuSoat = (kv.vet || []).some((x) => x.soatLoaiTru && !x.soatLoaiTru.ok);
    if (!hong.length && !thieuSoat) break;
    ctx.suaTrich += 1;
    const chuLuat = Object.fromEntries(hong.filter((t) => chu(t.id) != null).map((t) => [t.id, clip(chu(t.id), 400)]));
    nguoi = `${nguoiGoc}\n\nLẦN TRƯỚC bạn trả trichLoaiTru: ${JSON.stringify(trichLT)}\nMÁY KIỂM BÁO SAI: ${JSON.stringify({ hong, thieuSoat, goiY: Object.fromEntries([...new Set([...hong.map((t) => t.kieu), ...(thieuSoat ? ['THIEU_TRICH_LOAI_TRU'] : [])])].map((k) => [k, GOI_Y[k] || k])), chuLuat })}\nTrích lại câu loại trừ NGUYÊN VĂN (id có trong soatLoaiTru).`;
  }
  return { dongY: j.dongY === true, traiGiaDinh: (Array.isArray(j.traiGiaDinh) ? j.traiGiaDinh : []).map((x) => clip(x, 200)), lyDo: clip(j.lyDo, 400), vet, kv };
}

/**
 * Danh sách nhóm 4 số đem so ở bậc 4, đã xếp thứ tự (ADR-0004 bậc 1). Không LLM, không bảng từ khoá → nhóm (ADR-0005):
 * chỉ xếp theo NGUỒN và HẠNG mà mỗi nguồn đã trả.
 *   1. kết luận A (nếu có), thực thể A đứng đầu (tên hàng khớp tên luật);
 *   2. TT_DAU (= 5, cả danh sách tìm trước tự trả) nhóm đầu của tìm trước (tiền lệ / biểu / tờ khai). Đo 05/12 chỉ lấy 3 nhóm
 *      (21/23 ca); đo 06/12 trên 50 ca: 7 ca nhóm đúng ở hạng 4–5 tìm trước bị câu / cụm con A chen trước rồi rơi khỏi trần;
 *   3. các thực thể A còn lại; câu A nêu bằng lời dòng biểu; câu A khác; cụm con A nêu bằng lời dòng biểu;
 *   4. phần còn lại của tìm trước, rồi cụm con A còn lại.
 * Trước đây (f38fef80a) một lượt LLM tỉa danh sách > 5 nhóm xuống còn 1–3 nhóm và bỏ mất nhóm đúng đang đứng hạng 1–3 của tìm
 * trước (luật-2 stt 5, 20, 47). Lượt đó bỏ: LLM chỉ chọn trong gói luật bậc 4 (có soát loại trừ), và vẫn được xin "them" nhóm.
 */
function dsNhomUngVien(nhomA, nhomTT, kl) {
  const dsNhom = [];
  const themNhom = (nhom, nguon) => { const c = dsNhom.find((x) => x.nhom === nhom); if (c) { if (!c.nguon.includes(nguon)) c.nguon.push(nguon); } else dsNhom.push({ nhom, nguon: [nguon] }); };
  const a = [...nhomA.entries()];
  const loc = (loai, dongBieu) => a.filter(([, v]) => v.loai === loai && (dongBieu == null || !!v.dongBieu === dongBieu));
  const thucThe = loc('THUC_THE');
  const tt = 'tìm trước (tiền lệ / biểu / tờ khai)';
  if (kl) themNhom(kl.ma.slice(0, 4), `kết luận A ${kl.ma}`);
  for (const [nhom, v] of thucThe.slice(0, 1)) themNhom(nhom, v.nguon[0]);
  for (const nhom of nhomTT.slice(0, TT_DAU)) themNhom(nhom, tt);
  for (const [nhom, v] of [...thucThe.slice(1), ...loc('CAU', true), ...loc('CAU', false), ...loc('CUM_CON', true)]) themNhom(nhom, v.nguon[0]);
  for (const nhom of nhomTT.slice(TT_DAU)) themNhom(nhom, tt);
  for (const [nhom, v] of loc('CUM_CON', false)) themNhom(nhom, v.nguon[0]);
  return dsNhom;
}

// ────────────────────────────── chọn nhóm ứng viên ──────────────────────────────
/** NHOM_TOI_DA nhóm đầu (có lời biểu) của dsNhomUngVien — không gọi LLM. */
function chonUngVien(dsNhom) {
  const { chu } = require('./tri-thuc/ghim-toa-do');
  return dsNhom.filter((x) => chu(`bieu:${x.nhom}`) != null).slice(0, NHOM_TOI_DA).map((x) => x.nhom);
}

// ────────────────────────────── động cơ ──────────────────────────────
async function classifyDaHuong(rawAttrs, opts = {}) {
  const t0 = Date.now();
  const { timTriThuc } = require('./tri-thuc/cua-vao-cong');
  const { goiBac } = require('./tri-thuc/goi-bac');
  const { prepareClassifyInput } = require('./classify-guards.js');
  const hanChot = Math.min(Number(opts.hanChotMs) > 0 ? Number(opts.hanChotMs) : Infinity, t0 + (Number(process.env.CLASSIFY_BUDGET_MS) || 85000));
  const prep = await prepareClassifyInput(rawAttrs || {});
  const attrs = prep.attrs || rawAttrs || {};
  const ctx = {
    tier: opts.tier, nen: cheDoNen(opts), hanChot, luotLLM: 0, suaTrich: 0, llm: [], vet: [], giaDinh: [],
    moTa: moTaHang(attrs), cuaVao: cauCuaVao(attrs),
  };
  const phases = {};
  const daHuong = { huong: [], ketCuc: null, aGapB: null, nhomA: [], nhomTimTruoc: [], ungVien: [], dungBac: null, cauHoiNguon: [] };
  const xong = (o) => dongGoi(o, { attrs, prep, ctx, daHuong, phases, t0, opts });
  try {
    // ── A: tên → luật ─────────────────────────────────────────────
    let t = Date.now();
    const tri = [await timTriThuc(ctx.cuaVao)];
    const ten = String(attrs.tenHang || '').trim();
    if (ten && ten !== ctx.cuaVao && !tri[0].ketLuan) tri.push(await timTriThuc(ten));
    phases.cuaVaoMs = Date.now() - t;
    daHuong.huong.push('A');
    const kl = tri.find((x) => x?.ketLuan)?.ketLuan || null;

    if (kl) {
      // Đường 1 lượt: kết luận của A, LLM soát giả định + câu loại trừ; kiem_vet cả vết.
      t = Date.now();
      const xn = await xacNhanKetLuan(ctx, kl);
      phases.xacNhanMs = Date.now() - t;
      daHuong.ketLuanA = { ma: kl.ma, thucThe: kl.thucThe, dongY: xn.dongY, traiGiaDinh: xn.traiGiaDinh, kiemVet: { dat: xn.kv.dat, sai: xn.kv.sai, goiY: xn.kv.goiY ? Object.keys(xn.kv.goiY) : [] } };
      if (xn.dongY && xn.kv.dat) {
        ctx.vet = xn.vet;
        ctx.giaDinh = [...(kl.giaDinh || [])];
        daHuong.huong.push('kiem_vet');
        daHuong.aGapB = 'KET_LUAN_A';
        return xong({ loai: 'MA', ma: kl.ma, quyetDinh: 'CHOT', lyDo: `Đủ căn cứ theo kết luận thực thể "${kl.thucThe}"; ${xn.lyDo}`, kv: xn.kv });
      }
    }

    // ── nhóm ứng viên: A ∪ tìm trước cũ ───────────────────────────
    const nhomA = nhomTuA(tri);
    daHuong.nhomA = [...nhomA.entries()].map(([nhom, v]) => ({ nhom, loai: v.loai }));
    t = Date.now();
    let tt = null;
    try { tt = await require('./tim-truoc.js').timTruoc(attrs); } catch { tt = null; }
    phases.timTruocMs = Date.now() - t;
    const nhomTT = (tt?.tomTat?.nhom || []).filter((x) => /^\d{4}$/.test(x));
    daHuong.nhomTimTruoc = nhomTT;
    const dsNhom = dsNhomUngVien(nhomA, nhomTT, kl);
    if (!dsNhom.length) return xong({ loai: 'KHONG_UNG_VIEN' });

    // ── B: bậc 4 ───────────────────────────────────────────────────
    t = Date.now();
    const ungVien = chonUngVien(dsNhom);
    daHuong.ungVien = ungVien;
    const goiYA = goiYTuA(tri, ungVien);
    const hoiKhachA = tri.find((x) => x?.hoiKhach)?.hoiKhach || null;
    // Hướng C (ADR-0013): mỗi nhóm một lượt soát loại trừ, chạy song song. Một nhóm giữ → nhóm đó; ≥ 2 nhóm giữ → một lượt so
    // riêng các nhóm giữ; 0 nhóm giữ → đưa nhóm luật chỉ tới (them) vào soát, hết thì DỪNG HỎI. Lựa chọn bậc 4 (từ đường nào cũng
    // vậy) chỉ đứng khi không còn nhóm ứng viên nào chưa rõ — xem LUẬT CHỐT BẬC 4 sau vòng lặp.
    const { chu } = require('./tri-thuc/ghim-toa-do');
    let b4 = null;
    daHuong.bac4Nhom = [];
    // Kết quả soát gom qua MỌI vòng (nhóm → kết quả). G2 (đo 06/12, s25 stt 41): nhóm mà câu loại trừ đã qua cổng trỏ tới (them
    // của mô hình + đích LOAI_SANG trong dữ liệu) phải vào soát trước khi bậc 4 được quyết định — kể cả khi đã có nhóm giữ.
    // Hết trần vòng mà còn đích chưa soát → đích đó là nhóm chưa rõ (DICH_CHUA_SOAT) → luật chốt dừng hỏi.
    const daSoat = new Map();
    let canSoat = ungVien;
    let dichCon = [];
    for (let vong = 0; vong < TRAN_VONG_B4; vong += 1) {
      const kq = await soatTungNhom(ctx, canSoat, goiYA);
      daHuong.bac4Nhom.push(...kq.map((x) => ({ vong, nhom: x.nhom, ket: x.ket, ms: x.ms, ...(x.canCu ? { canCu: x.canCu } : {}), ...(x.haCap ? { haCap: x.haCap } : {}), ...(x.them?.length ? { them: x.them } : {}), ...(x.dich?.length ? { dich: x.dich } : {}), ...(x.loi ? { loi: x.loi } : {}), ...(x.tiep ? { coTiep: true } : {}) })));
      const loi = kq.filter((x) => x.ket === 'loi');
      // Nhóm chưa đọc xong (hết giờ/lỗi) KHÔNG được đem so cùng nhóm đã qua soát, và không được bỏ qua: bậc 4 chưa soát xong
      // là quá giờ, không phải một lựa chọn (đo 06/12, hạn 300 s: stt 2, 6 — nhóm đúng chưa đọc xong, lượt so chọn nhầm nhóm giữ).
      if (loi.length) { const e = new Error(`Bậc 4 chưa soát xong ${loi.length}/${kq.length} nhóm: ${loi[0].loi || ''}`); e.code = loi[0].code || 'ENGINE_TIMEOUT'; throw e; }
      for (const x of kq) daSoat.set(x.nhom, x);
      dichCon = [...new Set([...daSoat.values()].flatMap((x) => [...(x.them || []), ...(x.ket === 'loai' ? (x.dich || []) : [])]))]
        .filter((m) => !daSoat.has(m) && chu(`bieu:${m}`) != null);
      if (!dichCon.length || vong === TRAN_VONG_B4 - 1) break;
      canSoat = dichCon.slice(0, NHOM_TOI_DA);
      daHuong.ungVien = [...daHuong.ungVien, ...canSoat];
    }
    const tatCa = [...daSoat.values()];
    const giu = tatCa.filter((x) => x.ket === 'giu');
    const chuaTatCa = tatCa.filter((x) => x.ket === 'chuaRo');
    if (dichCon.length) {
      daHuong.dichChuaSoat = dichCon;
      for (const m of dichCon) chuaTatCa.push({ nhom: m, ket: 'chuaRo', haCap: 'DICH_CHUA_SOAT', thieu: null, lyDo: 'Câu loại trừ trỏ tới nhóm này nhưng chưa soát (hết trần vòng).' });
    }
    // Lượt siết: nhóm giữ + nhóm chưa rõ đặt cạnh nhau một lượt. Lượt lỗi/hết giờ → nhóm chưa rõ giữ nguyên chưa rõ (luật chốt dừng hỏi).
    if (giu.length && chuaTatCa.length) {
      let s;
      try { s = await sietBac4(ctx, giu, chuaTatCa, goiYA, new Set(daSoat.keys())); } catch (e) { s = { goi: true, ket: [], loi: clip(e?.message || e, 200), code: e?.code || null }; }
      daHuong.siet = { ...(s.ds ? { nhom: s.ds } : {}), ket: s.ket.map((r) => ({ nhom: r.nhom, ket: r.ket, ...(r.canCu ? { canCu: r.canCu } : {}), ...(r.haCap ? { haCap: r.haCap } : {}), ...(r.thieu ? { thieu: r.thieu } : {}), ...(r.dichChuaSoat ? { dichChuaSoat: r.dichChuaSoat } : {}) })), ...(s.ms != null ? { ms: s.ms } : {}), ...(s.loi ? { loi: s.loi } : {}), ...(s.code ? { code: s.code } : {}) };
      for (const r of s.ket) {
        const i = chuaTatCa.findIndex((c) => c.nhom === r.nhom);
        if (i < 0) continue;
        if (r.ket === 'loai') { chuaTatCa.splice(i, 1); continue; }
        if (r.thieu) chuaTatCa[i] = { ...chuaTatCa[i], thieu: r.thieu }; // haCap của lượt soát riêng giữ nguyên; chi tiết siết ở daHuong.siet
      }
    }
    if (giu.length === 1) {
      const x = giu[0];
      b4 = { chon: `bieu:${x.nhom}`, trich: x.trich, lyDo: x.lyDo, doiChieu: x.doiChieu, kiem: x.kiem, tiep: x.tiep || null, dung: null, giaDinh: [...x.giaDinh] };
      daHuong.bac4Cach = 'MOT_NHOM_GIU';
    } else if (giu.length >= 2) {
      const so = giu.map((x) => x.nhom);
      const g = goiBac({ ungVien: so, q: ctx.cuaVao });
      if (g.loi) return xong({ loai: 'KHONG_UNG_VIEN', loi: g.loi });
      ctx.goiLon = Math.max(ctx.goiLon || 0, g.kichThuoc || 0);
      b4 = await hoiMotBac(ctx, g, { bac4: true, goiYA });
      const x = giu.find((y) => `bieu:${y.nhom}` === b4.chon);
      b4.tiep = b4.chon && x?.tiep ? x.tiep : null;
      daHuong.bac4Cach = 'SO_NHOM_GIU';
    } else {
      const hoi = chuaTatCa.length ? chuaTatCa : tatCa;
      b4 = {
        chon: null, trich: [], giaDinh: [], doiChieu: [], kiem: null, lyDo: hoi.map((x) => `${x.nhom}: ${x.ket}${x.lyDo ? ` (${x.lyDo})` : ''}`).join('; '),
        dung: { dong: hoi.map((x) => `bieu:${x.nhom}`), diemMoHo: [], thieu: chuaTatCa.length ? (chuaTatCa.map((c) => c.thieu).filter(Boolean).join('; ') || 'Thiếu dữ kiện để xác định nhóm.') : 'Mọi nhóm ứng viên đều bị câu luật loại; cần mô tả rõ hơn để tìm nhóm khác.' },
      };
      daHuong.bac4Cach = chuaTatCa.length ? 'KHONG_NHOM_GIU_CHUA_RO' : 'MOI_NHOM_BI_LOAI';
    }
    // LUẬT CHỐT BẬC 4 (ADR-0004), một chỗ cho mọi đường: chỉ chọn nhóm khi MỌI ứng viên khác đã bị loại bằng câu luật nguyên văn
    // qua cổng máy. Còn nhóm chưa rõ (thiếu dữ kiện, kiểm vết sai hai lần, căn cứ loại không hợp lệ, cổng đối chiếu) → DỪNG HỎI ở
    // bậc 4, nêu tên nhóm chưa rõ + dữ kiện thiếu; chonNghieng = nhóm lẽ ra được chọn. Đo 06/12, Haiku 8 ca: stt 4, 20.
    if (b4?.chon && chuaTatCa.length) {
      const nghieng = b4.chon;
      b4 = {
        chon: null, chonNghieng: nghieng, trich: [], giaDinh: [], doiChieu: [], kiem: null,
        lyDo: [`${maCua(nghieng)}: chọn qua ${daHuong.bac4Cach}${b4.lyDo ? ` (${clip(b4.lyDo, 300)})` : ''}`, ...chuaTatCa.map((c) => `${c.nhom}: chuaRo${c.haCap ? ` [${c.haCap}]` : ''}${c.lyDo ? ` (${c.lyDo})` : ''}`)].join('; '),
        dung: {
          dong: [nghieng, ...chuaTatCa.map((c) => `bieu:${c.nhom}`)], diemMoHo: [],
          thieu: `Chưa loại được nhóm ${chuaTatCa.map((c) => c.nhom).join(', ')} bằng câu luật: ${chuaTatCa.map((c) => `${c.nhom}: ${c.thieu || (c.haCap ? `chưa qua cổng máy (${c.haCap})` : 'mô tả chưa đủ để loại')}`).join('; ')}`,
        },
      };
      daHuong.bac4Duong = daHuong.bac4Cach;
      daHuong.bac4Cach = 'CON_CHUA_RO';
      daHuong.nhomChuaRo = chuaTatCa.map((c) => ({ nhom: c.nhom, ...(c.haCap ? { haCap: c.haCap } : {}), ...(c.thieu ? { thieu: c.thieu } : {}) }));
    }
    phases.bac4Ms = Date.now() - t;
    daHuong.huong.push('B', 'C');
    if (!b4.chon) {
      daHuong.dungBac = 4;
      if (b4.chonNghieng) daHuong.chonNghieng = b4.chonNghieng;
      if (b4.doiChieu?.length) daHuong.doiChieuDung = b4.doiChieu;
      const dong = b4.dung?.dong?.length ? b4.dung.dong : ungVien.map((m) => `bieu:${m}`);
      const qs = cauHoiTuDuLieu({ dong, diemMoHo: b4.dung?.diemMoHo || [], hoiKhachA, bac4: true });
      return xong({ loai: 'DUNG', bac: 4, dong, cauHoi: qs, thieu: b4.dung?.thieu, lyDo: b4.lyDo });
    }
    ctx.vet.push({ bac: '4 số', chon: b4.chon, trich: b4.trich, kiem: b4.kiem?.dat === true, doiChieu: b4.doiChieu });
    ctx.giaDinh.push(...b4.giaDinh);
    const m4 = maCua(b4.chon);
    const a = nhomA.get(m4);
    daHuong.aGapB = a ? a.loai : null;

    // ── B: Quy tắc 6, từng cấp gạch ───────────────────────────────
    // Lượt trước có thể đã chọn sẵn cấp kế (chonTiep): soát bằng cổng máy của cấp đó, không gọi LLM thêm.
    let nut = b4.chon;
    let tiep = b4.tiep ? { nut: b4.chon, ...b4.tiep } : null;
    daHuong.gopLuot = 0;
    for (let bac = 0; bac < TRAN_BAC; bac += 1) {
      const g = goiBac({ nut, q: ctx.cuaVao });
      if (g.loi) return xong({ loai: 'LOI', loi: g.loi });
      ctx.goiLon = Math.max(ctx.goiLon || 0, g.kichThuoc || 0);
      if (g.la || !(g.luaChon || []).length) break;
      let b = null;
      if (tiep && tiep.nut === nut && g.luaChon.length > 1) { b = soatTiep(ctx, g, tiep); if (b) daHuong.gopLuot += 1; }
      tiep = null;
      if (b) {
        // đã có từ lượt trước
      } else if (g.luaChon.length === 1) {
        // Một dòng con duy nhất: không có gì để chọn; vẫn ghi vết bằng chính chữ dòng đó.
        const id = g.luaChon[0].id;
        b = { chon: id, trich: [{ id, cau: String(g.luaChon[0].chu || '') }], lyDo: 'Dòng con duy nhất.', giaDinh: [], dung: null, kiem: kiemBuocCuoi([...ctx.vet, { bac: `${maCua(id).length} số`, chon: id, trich: [{ id, cau: String(g.luaChon[0].chu || '') }] }]) };
      } else {
        b = await hoiMotBac(ctx, g, {});
      }
      if (!b.chon) {
        daHuong.dungBac = maCua(nut).length;
        if (b.chonNghieng) daHuong.chonNghieng = b.chonNghieng;
        if (b.doiChieu?.length) daHuong.doiChieuDung = b.doiChieu;
        const dong = b.dung?.dong?.length ? b.dung.dong : g.luaChon.map((l) => l.id);
        const qs = cauHoiTuDuLieu({ dong, diemMoHo: b.dung?.diemMoHo || [] });
        return xong({ loai: 'DUNG', bac: maCua(nut).length, ma: maCua(nut), dong, cauHoi: qs, thieu: b.dung?.thieu, lyDo: b.lyDo });
      }
      ctx.vet.push({ bac: `${maCua(b.chon).length} số`, chon: b.chon, trich: b.trich, kiem: b.kiem?.dat === true, doiChieu: b.doiChieu, ...(b.gopLuot ? { gopLuot: true } : {}) });
      ctx.giaDinh.push(...b.giaDinh);
      if (b.tiep) tiep = { nut: b.chon, ...b.tiep };
      nut = b.chon;
    }
    const maCuoi = maCua(nut);
    const { kiemVet } = require('./tri-thuc/kiem-vet');
    const kv = kiemVet({ vet: ctx.vet.map(({ bac, chon, trich }) => ({ bac, chon, trich })) });
    daHuong.huong.push('kiem_vet');
    const du8 = maCuoi.length === 8;
    // Chốt chỉ khi A gặp B ở mức thực thể (tên hàng → luật chỉ đúng nhóm này); A chỉ là câu luật nhắc chữ thì là đề xuất.
    const chot = du8 && kv.dat && daHuong.aGapB === 'THUC_THE';
    return xong({ loai: 'MA', ma: maCuoi, quyetDinh: chot ? 'CHOT' : 'DE_XUAT', lyDo: ctx.vet.length ? `Đi bậc ${ctx.vet.map((x) => maCua(x.chon)).join(' → ')}.` : '', kv });
  } catch (e) {
    const code = e?.code === 'ENGINE_TIMEOUT' || /timeout|quá giờ|hết hạn|ENGINE_TIMEOUT/i.test(String(e?.message || '')) ? 'ENGINE_TIMEOUT' : (e?.code || 'LLM_LOI');
    return xong({ loai: 'LOI_LLM', code, loi: clip(e?.message || e, 200) });
  }
}

// ────────────────────────────── đóng gói theo hợp đồng /api/classify ──────────────────────────────
function basisTuVet(vet) {
  const ra = [];
  for (const b of vet) for (const t of b.trich || []) {
    ra.push({ stream: 'LUAT', claim: `Bậc ${b.bac}: ${b.chon}${b.giaDinh ? ' (giả định)' : ''}`, evidence: clip(t.cau, 300), ref: t.id, verified: b.kiem !== false });
  }
  return ra.slice(0, 24);
}

function girTuVet(vet) {
  const { GIR_RULES, BASIS } = require('./gir.js');
  const dt = (k, reasonVi, ids) => (GIR_RULES[k] ? {
    rule: GIR_RULES[k].id, ruleKey: k, titleVi: GIR_RULES[k].titleVi, textVi: GIR_RULES[k].textVi, basis: BASIS.LLM_ASSERTED, confidence: 'low',
    reasonVi, evidence: { trich: ids }, source: 'lib/engine-da-huong.js (câu trích đã qua kiem_vet)',
  } : null);
  const b4 = vet.filter((b) => maCua(b.chon).length === 4);
  const bd = vet.filter((b) => maCua(b.chon).length > 4);
  return [
    b4.length ? dt('1', 'Chọn nhóm 4 số theo lời văn nhóm và chú giải Phần/Chương, đã soát câu loại trừ (Quy tắc 1).', b4.flatMap((b) => (b.trich || []).map((t) => t.id))) : null,
    bd.length ? dt('6', 'Xuống từng cấp gạch, chỉ so các dòng cùng cấp (Quy tắc 6).', bd.flatMap((b) => (b.trich || []).map((t) => t.id))) : null,
  ].filter(Boolean);
}

function dongGoi(kq, { attrs, prep, ctx, daHuong, phases, t0, opts }) {
  const { classifyStatus } = require('./classify-guards.js');
  const { DISCLAIMER_VI } = require('./gir.js');
  const { chu } = require('./tri-thuc/ghim-toa-do');
  daHuong.vet = ctx.vet.map((b) => ({ bac: b.bac, chon: b.chon, trich: (b.trich || []).map((t) => t.id), ...(b.giaDinh ? { giaDinh: true } : {}), ...(b.kiem === false ? { kiemDat: false } : {}), ...(b.doiChieu?.length ? { doiChieu: b.doiChieu.map((d) => `${d.dong}:${d.thoa}${d.haCap ? `(${d.haCap})` : ''}`) } : {}) }));
  daHuong.giaDinh = ctx.giaDinh;
  daHuong.luotLLM = ctx.luotLLM;
  daHuong.suaTrich = ctx.suaTrich;
  daHuong.goiLonNhat = ctx.goiLon || 0;
  daHuong.llmMs = ctx.llm.map((l) => l.ms);
  daHuong.choMs = ctx.choMs || 0;
  const engine = {
    name: 'da-huong', providers: [...new Set(ctx.llm.map((l) => l.provider).filter(Boolean))], provider: ctx.llm.length ? ctx.llm[ctx.llm.length - 1].provider : null,
    model: ctx.llm.length ? ctx.llm[ctx.llm.length - 1].model : null, tier: opts.tier === 'premium' ? 'premium' : 'standard', ms: Date.now() - t0,
    phases: { ...phases, llmMs: ctx.llm.reduce((s, l) => s + l.ms, 0) }, daHuong,
  };
  const product = { nameVi: attrs.tenHang || null, material: attrs.chatLieu || null, purpose: attrs.congDung || null };
  const queryUnderstanding = { applied: !!prep?.understood?.applied, searchTextVi: attrs.tenHang || null, productFactsVi: { tenHangVi: attrs.tenHang || null, banChat: attrs.congDung || null, chatLieu: attrs.chatLieu || null, congDung: attrs.congDung || null } };
  const headings = [...new Set([...(daHuong.ungVien || []), ...(daHuong.nhomTimTruoc || [])])];
  const chung = {
    antiPatternWarnings: [], girDisclaimer: DISCLAIMER_VI, confusionWarning: null, resolver: { status: 'SKIP' }, decisionAdvisory: null,
    queryUnderstanding, candidates: { headings, precedentCodes: [] }, rankingSignals: [], engine,
  };
  const base = (o) => {
    const out = { ...o, ...chung };
    try { out.canCuPhapLy = require('./legal-basis').canCuPhapLy({ status: out.status, topHs: out.results?.[0]?.hs || null, description: [product.nameVi, product.material, product.purpose].filter(Boolean).join(' '), precedentCount: 0, girDeterminations: (out.girRulesApplied || []).length }); } catch { /* tầng phụ */ }
    return out;
  };

  if (kq.loai === 'LOI_LLM') {
    daHuong.ketCuc = 'LOI';
    daHuong.loi = kq.loi;
    const st = classifyStatus({ headings, engineFailed: kq.code === 'ENGINE_TIMEOUT' ? 'ENGINE_TIMEOUT' : 'LLM_REJECTED' });
    const coMa = ctx.vet.length ? [{ hs: maHopDong(maCua(ctx.vet[ctx.vet.length - 1].chon)), confidence: 30, reason: 'Đường đa hướng dừng giữa chừng (AI bận/lỗi) — mã của bậc cuối đã đi được.', gir: null, basis: basisTuVet(ctx.vet) }] : [];
    return base({ ...st, results: coMa, missing: [require('./classify-guards.js').missingQuaGio(opts.kenhGoi)], missingStructured: [], girRulesApplied: girTuVet(ctx.vet), ecus: null, explanatoryNote: null, review: { needed: true, reasons: [`Động cơ đa hướng lỗi: ${kq.code}`] }, dossier: { product, decision: null, conditions: [], alternatives: [], declarationOptions: [] } });
  }
  if (kq.loai === 'KHONG_UNG_VIEN' || kq.loai === 'LOI') {
    daHuong.ketCuc = 'KHONG_UNG_VIEN';
    const st = classifyStatus({ headings: [] });
    return base({ ...st, results: [], missing: ['Mô tả rõ hơn: tên hàng thông dụng, chất liệu, công dụng/chức năng, thông số chính.'], missingStructured: [], girRulesApplied: [], ecus: null, explanatoryNote: null, review: { needed: false, reasons: [] }, dossier: { product, decision: null, conditions: [], alternatives: [], declarationOptions: [] } });
  }
  if (kq.loai === 'DUNG') {
    daHuong.ketCuc = `DUNG_${kq.bac}`;
    daHuong.cauHoiNguon = kq.cauHoi.map((q) => q.nguon);
    const results = kq.ma
      ? [{ hs: maHopDong(kq.ma), confidence: 60, reason: `Dừng ở ${dinhDang(maHopDong(kq.ma))}: ${kq.thieu || 'luật phân biệt các dòng con bằng dữ kiện mô tả chưa có'}.`, gir: null, basis: basisTuVet(ctx.vet), conditions: kq.cauHoi.map((q) => ({ fact: q.questionVi, status: 'UNKNOWN', evidence: '', nguon: q.nguon })) }]
      : kq.dong.map((id, i) => ({ hs: maCua(id), confidence: 50 - i, reason: `Nhóm ứng viên "${clip(chu(id), 120)}" — chưa đủ dữ kiện để chọn nhóm (Quy tắc 1).`, gir: null, basis: [] }));
    const questions = kq.cauHoi.map(({ attribute, questionVi, nguon, nguonLoai, canCuLa, canCu, dong }) => ({ attribute, questionVi, nguon, nguonLoai, canCuLa, canCu, ...(dong ? { dong } : {}) }));
    return base({
      status: 'NEED_FACTS',
      nextAction: { type: 'ASK_USER', questions, howToAnswerVi: 'Bổ sung dữ kiện (ảnh tem/nhãn, thông số, thành phần) rồi gọi lại /api/classify.' },
      results, missing: questions.map((q) => q.questionVi), missingStructured: [], girRulesApplied: girTuVet(ctx.vet), ecus: null, explanatoryNote: null,
      review: { needed: false, reasons: [] },
      dossier: { product, decision: 'HOI', conditions: results[0]?.conditions || [], alternatives: kq.dong.map((id) => ({ hs: maCua(id), why: clip(chu(id), 160) })), declarationOptions: [], dungBac: kq.bac },
    });
  }
  // MA
  const hs = maHopDong(kq.ma);
  const chot = kq.quyetDinh === 'CHOT';
  daHuong.ketCuc = chot ? 'CHOT' : (hs.length === 8 ? 'DE_XUAT' : `DUNG_${hs.length}`);
  daHuong.kiemVet = kq.kv ? { dat: kq.kv.dat, sai: kq.kv.sai, goiY: kq.kv.goiY ? Object.keys(kq.kv.goiY) : [] } : null;
  const top = {
    hs, confidence: chot ? 90 : 72, reason: clip(`${kq.lyDo}${ctx.giaDinh.length ? ` Giả định: ${ctx.giaDinh.join('; ')}.` : ''}`, 600), gir: girTuVet(ctx.vet).map((g) => g.ruleKey).join(', ') || null,
    basis: basisTuVet(ctx.vet), conditions: ctx.giaDinh.map((g) => ({ fact: g, status: 'GIA_DINH', evidence: '' })),
  };
  const review = chot ? { needed: false, reasons: [] } : { needed: true, reasons: [
    daHuong.aGapB !== 'THUC_THE' ? `Hướng A (tên → luật) ${daHuong.aGapB ? `chỉ gặp nhóm đã chọn ở mức ${daHuong.aGapB}` : 'không chỉ tới nhóm đã chọn'} — chuyên viên đối chiếu.` : null,
    kq.kv && !kq.kv.dat ? `Máy kiểm vết còn ${kq.kv.sai} mục sai (${Object.keys(kq.kv.goiY || {}).join(', ')}).` : null,
    hs.length < 8 ? 'Chưa xuống tới dòng 8 số.' : null,
  ].filter(Boolean) };
  const attrsEcus = { ...attrs };
  let ecus = null; let explanatoryNote = null; let missingStructured = [];
  try { if (hs.length === 8) ecus = require('./describe-ecus.js').buildEcus(hs, attrsEcus); } catch { ecus = null; }
  try { if (hs.length === 8) explanatoryNote = require('./explanatory-notes-index.js').getNoteSummaryForHs(hs); } catch { explanatoryNote = null; }
  try { missingStructured = require('./declaration-fields.js').missingStructured(hs, attrsEcus) || []; } catch { missingStructured = []; }
  const results = [top];
  const dossier = { product, decision: chot ? 'CHOT' : 'DE_XUAT', conditions: top.conditions, alternatives: [], declarationOptions: [] };
  try {
    dossier.declarationOptions = require('./declaration-options.js').buildDeclarationOptions({
      top, results, dossier, review, materialTexts: [attrs.chatLieu, attrs.specs], partTexts: [attrs.tenHang, attrs.nameZh, attrs.congDung],
    });
  } catch { dossier.declarationOptions = []; }
  const st = hs.length < 8
    ? { status: 'NEED_FACTS', nextAction: { type: 'ASK_USER', questions: [], howToAnswerVi: 'Bổ sung dữ kiện rồi gọi lại /api/classify.' } }
    : { status: 'REVIEW', nextAction: { type: 'USER_CONFIRM', optionsHs: [hs] } };
  return base({ ...st, results, missing: [], missingStructured, girRulesApplied: girTuVet(ctx.vet), ecus, explanatoryNote, review, dossier });
}

// ────────────────────────────── chạy bóng (HS_DA_HUONG_BONG=on, động cơ thật vẫn là loop) ──────────────────────────────
let _dangBong = 0;
const TEP_BONG = 'da-huong-bong.jsonl';

function tomTatKetQua(o) {
  if (!o || typeof o !== 'object') return null;
  return {
    status: o.status || null, hs: (o.results || []).slice(0, 3).map((r) => r.hs), decision: o.dossier?.decision || null,
    cauHoi: (o.nextAction?.questions || []).length,
  };
}

function ghiBong(dong) {
  try {
    const { dataPath } = require('./data-paths');
    fs.appendFileSync(dataPath(TEP_BONG), `${JSON.stringify(dong)}\n`);
  } catch { /* ổ chỉ đọc: bỏ, không làm hỏng lượt khách */ }
}

/**
 * Chạy động cơ loop cho khách như cũ; song song chạy đa hướng trong ngữ cảnh usage RIÊNG (không tính phí vào lượt khách),
 * không chờ nó. Xong cả hai thì ghi một dòng so sánh. Tối đa TRAN_BONG_SONG_SONG lượt bóng cùng lúc; quá thì ghi boQua.
 */
async function chayBong(rawAttrs, opts, chayLoop) {
  const ten = String(rawAttrs?.tenHang || '');
  const nhan = { ts: new Date().toISOString(), tenBam: crypto.createHash('sha256').update(ten).digest('hex').slice(0, 12), tenNgan: clip(ten, 40) };
  if (_dangBong >= TRAN_BONG_SONG_SONG) {
    ghiBong({ ...nhan, boQua: 'DANG_CHAY_DU' });
    return chayLoop();
  }
  _dangBong += 1;
  const t0 = Date.now();
  const { withUsage } = require('./usage-context');
  const pBong = withUsage(() => classifyDaHuong(rawAttrs, { tier: opts.tier, kenhGoi: opts.kenhGoi, hanChotMs: t0 + HAN_BONG_MS }))
    .then((x) => ({ out: x.result, usage: x.usage, ms: Date.now() - t0 }), (e) => ({ loi: clip(e?.message || e, 200), ms: Date.now() - t0 }));
  let out;
  try { out = await chayLoop(); } catch (e) { pBong.finally(() => { _dangBong -= 1; }).catch(() => {}); throw e; }
  pBong.then((b) => {
    const dh = b.out?.engine?.daHuong || {};
    const a = tomTatKetQua(out); const m = tomTatKetQua(b.out);
    const h1 = a?.hs?.[0] || ''; const h2 = m?.hs?.[0] || '';
    ghiBong({
      ...nhan, loop: a, daHuong: m ? { ...m, ketCuc: dh.ketCuc || null, aGapB: dh.aGapB ?? null, vet: (dh.vet || []).map((v) => v.chon), cauHoiNguon: dh.cauHoiNguon || [], luotLLM: dh.luotLLM || 0, token: (b.usage || []).reduce((s, u) => s + Math.max(0, u.inputTokens) + Math.max(0, u.outputTokens), 0), ms: b.ms } : null,
      ...(b.loi ? { loi: b.loi } : {}),
      khop: { hs: !!h1 && h1 === h2, sau: !!h1 && h1.slice(0, 6) === h2.slice(0, 6), bon: !!h1 && h1.slice(0, 4) === h2.slice(0, 4), status: a?.status === m?.status },
    });
  }).catch(() => {}).finally(() => { _dangBong -= 1; });
  return out;
}

module.exports = {
  classifyDaHuong, chayBong, batDaHuong, cauHoiTuDuLieu, nhomTuA, dsNhomUngVien, chonUngVien, cauCuaVao, maHopDong, moTaHang, TEP_BONG,
  _dangBong: () => _dangBong,
};
