// lib/tri-thuc/doc-luat-ai.js — AI cho ba vai của bộ đi luật (#3228): người lập phiếu, người đọc, người soát, đều gọi qua callLLMJson (lib/llm-tier.js).
// Chưa đường khách nào gọi tệp này; bên gọi duy nhất là scripts/do-di-luat-ai.mjs, nơi giữ trần tiền.
// - Người lập phiếu và người đọc dùng mô hình của đường phân loại (LOOP_PROVIDER, LOOP_GEMINI_MODEL, LOOP_MODEL như lib/engine-loop.js). Người soát dùng nhà cung cấp
//   kế tiếp: đường phân loại đi Gemini thì soát đi chuỗi chính (MiniMax trước), và ngược lại.
// - Người soát phải khác HÃNG với mọi lượt đọc và lượt lập phiếu của món. callLLMJson tự lùi nhà cung cấp khi lỗi hay thiếu khoá, nên chỉ biết hãng nào trả lời SAU khi gọi.
//   Cùng hãng, không nhận ra hãng, hay phiếu đưa sẵn (không biết ai lập) thì bỏ lời soát: kết quả là MA_CHO_SOAT và ai.khongSoat ghi vì sao.
//   PREMIUM_PROVIDER=minimax làm cả ba vai đi MiniMax trước, nên khi MiniMax còn sống thì món nào cũng dừng ở MA_CHO_SOAT.
// - Riêng tư: chạy trong withHangHoa(). Dữ liệu tờ khai thật thì bên gọi bọc withPrivateData() bên ngoài; tệp này không đặt containsCustomerData, vì cờ ấy đè lên lớp bọc.
'use strict';
const llmTier = require('../llm-tier'); // gọi qua mô-đun để test thay được callLLMJson
const { withHangHoa } = require('../llm-privacy');
const { chuanModel } = require('../llm-cost');
const DL = require('./di-luat');

const LUOT_MS = 120000; const TOKEN_RA = 10000; // trần một lượt gọi; hạn chót của cả món cắt sớm hơn
const SAN_MS = 1000; // còn dưới một giây thì không mở lượt, như HAN_SAN_MS của llm-tier.js
const loiCo = (code, chiTiet = '') => Object.assign(new Error(`${code}${chiTiet && `: ${chiTiet}`}`), { code });
/** Hãng làm ra mô hình, đọc từ tên: "MiniMax-M3" và "minimax/minimax-m2.7" của nhà trung gian là một. Không nhận ra thì null. */
const hangCua = (model) => /minimax|gemini|gemma|deepseek/.exec(String(model).toLowerCase())?.[0].replace('gemma', 'gemini') ?? null;
/** Tham số callLLMJson của một vai: PHIEU, DOC hay SOAT. */
function thamSoVai(vai) {
  const step = `di_luat_${vai.toLowerCase()}`; const chung = { step, maxTokens: TOKEN_RA, temperature: 0.1, timeoutMs: LUOT_MS, geminiTimeoutMs: LUOT_MS };
  const gemini = process.env.LOOP_PROVIDER === 'gemini'; if (gemini) process.env.LOOP_GEMINI_MODEL ||= 'gemini-3.5-flash'; // cùng mặc định với engine-loop.js
  if ((vai === 'SOAT') !== gemini) return { ...chung, tier: 'premium', ...(gemini ? { geminiModelEnv: 'LOOP_GEMINI_MODEL' } : {}) };
  return process.env[`LLM_STEP_${step.toUpperCase()}`] ? chung : { ...chung, minimax: { model: process.env.LOOP_MODEL || 'MiniMax-M3' } };
}

/**
 * Ba vai cho MỘT món. nhat: mỗi lời gọi callLLMJson một mục { vai: 'PHIEU' | 'DOC' | 'SOAT', buoc, kyTu, ms, moHinh, loi? }; một mục có thể gồm nhiều lời gọi mạng.
 * phieuDuaSan: phiếu do nơi khác lập, không biết hãng nào.
 */
function taoNguoi({ hanChot, nhat = [], phieuDuaSan = false }) {
  const traLoi = [];
  async function goi(vai, buoc, { system, user }, signal) {
    if (signal?.aborted || !(hanChot - Date.now() >= SAN_MS)) throw loiCo('HET_HAN');
    const muc = { vai, buoc, kyTu: system.length + user.length, ms: null, moHinh: null, loi: 'CHUA_XONG' }; nhat.push(muc);
    const t0 = Date.now(); let hen; const hetHan = new Promise((_, nem) => { const x = () => nem(loiCo('HET_HAN')); signal?.addEventListener('abort', x, { once: true }); hen = setTimeout(x, hanChot - t0); });
    try {
      const r = await Promise.race([llmTier.callLLMJson(system, user, { ...thamSoVai(vai), hanChotMs: hanChot }), hetHan]); muc.moHinh = chuanModel(r.model); delete muc.loi;
      return r.json;
    } catch (e) { muc.loi = String(e?.code ?? e?.message ?? e).slice(0, 160); throw e; } finally { clearTimeout(hen); muc.ms = Date.now() - t0; }
  }
  /** Vì sao lời soát không được tính; null khi mọi lượt soát đã xong đều khác hãng với mọi lượt đọc và lượt lập phiếu. */
  const khongSoat = () => {
    if (phieuDuaSan) return 'PHIEU_KHONG_RO_NGUOI_LAP';
    const [soat, doc] = [true, false].map((s) => nhat.filter((l) => l.moHinh && (l.vai === 'SOAT') === s)); const hangDoc = new Set(doc.map((l) => hangCua(l.moHinh)));
    const hong = soat.find((l) => hangDoc.has(null) || !hangCua(l.moHinh) || hangDoc.has(hangCua(l.moHinh))); return hong ? `KHONG_KHAC_HANG: ${hong.moHinh}` : null;
  };
  return {
    /** Nháp phiếu của AI → phiếu đã kiểm. Lỗi hay sai khuôn thì làm lại đúng một lần. Trả { phieu } hoặc { phieu: null, lyDo }. */
    async lapPhieu({ moTaKhach, bangChungWeb }) {
      let nhac; try { nhac = DL.dungLoiNhacPhieu({ moTaKhach, bangChungWeb }); } catch (e) { if (!e.diLuat) throw e; return { phieu: null, lyDo: e.code }; }
      let sai = ''; let nhapHong = 0; let lyDo;
      for (let lan = 1; lan <= 2; lan += 1) {
        try {
          const nhap = await goi('PHIEU', DL.BUOC.B0, { ...nhac, user: nhac.user + sai });
          return DL.dungPhieu({ moTaKhach, bangChungWeb, nhap, nhapHong });
        } catch (e) {
          lyDo = ['PHIEU_SAI_KHUON', 'HET_HAN'].includes(e.code) ? e.code : 'AI_LOI';
          if (e.code === 'PHIEU_SAI_KHUON') { nhapHong += 1; sai = `\n\nBẢN NHÁP TRƯỚC BỊ TRẢ LẠI. Các chỗ sai: ${e.message.replace(/^PHIEU_SAI_KHUON: /, '')}\nTrả lại cả bản nháp, sửa đúng các chỗ ấy.`; }
        }
      }
      return { phieu: null, lyDo };
    },
    docGia: (khung, { signal } = {}) => { const p = goi('DOC', khung.buoc, DL.dungLoiNhac(khung), signal); traLoi.push(p); return p; },
    async soatGia(khung, { signal } = {}) {
      const kiem = () => { if (khongSoat()) throw loiCo('KHONG_SOAT', khongSoat()); }; kiem();
      const tl = await goi('SOAT', khung.buoc, DL.dungLoiNhac(khung), signal); kiem(); return tl;
    },
    /** Người đọc phát lại đúng các câu đã trả lời, không gọi AI. */
    phatLai: () => { let i = 0; return () => traLoi[i++]; },
    khongSoat,
  };
}

/** Đi luật trọn một món bằng AI. dauVao như diLuat, phieu không bắt buộc (không có thì AI lập). Trả kết quả của diLuat kèm ai: { luot: [xem taoNguoi], khongSoat }. */
const diLuatAi = (dauVao, { hanChot = Date.now() + 30 * 60 * 1000 - 1000 } = {}) => withHangHoa(async () => {
  const nhat = []; const nguoi = taoNguoi({ hanChot, nhat, phieuDuaSan: Boolean(dauVao.phieu) });
  const { phieu, lyDo } = dauVao.phieu ? dauVao : await nguoi.lapPhieu(dauVao); const vao = { ...dauVao, phieu };
  let kq = await DL.diLuat(vao, { docGia: nguoi.docGia, soatGia: nguoi.soatGia, hanChot });
  if (nguoi.khongSoat()) kq = await DL.diLuat(vao, { docGia: nguoi.phatLai(), hanChot }); // coi như không có người soát
  return { ...kq, ...(lyDo ? { lyDoDung: lyDo } : {}), ai: { luot: nhat, khongSoat: nguoi.khongSoat() } };
});

module.exports = { diLuatAi, taoNguoi, thamSoVai, hangCua };
