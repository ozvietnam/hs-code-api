// lib/tri-thuc/doc-luat-ai.js — AI cho ba vai của bộ đi luật (#3228): người lập phiếu, người đọc, người soát, đều gọi qua callLLMJson (lib/llm-tier.js).
// Chưa đường khách nào gọi tệp này; bên gọi duy nhất là scripts/do-di-luat-ai.mjs.
// - Người lập phiếu và người đọc dùng mô hình của đường phân loại (LOOP_PROVIDER, LOOP_GEMINI_MODEL, LOOP_MODEL như lib/engine-loop.js). Người soát dùng nhà cung cấp
//   kế tiếp: đường phân loại đi Gemini thì soát đi chuỗi chính (MiniMax trước), và ngược lại.
// - callLLMJson tự lùi sang nhà cung cấp khác khi lỗi, nên chỉ biết mô hình nào trả lời SAU khi gọi. Người soát mà trùng mô hình với bất kỳ lượt đọc nào của món thì lời soát
//   bị bỏ, kết quả như không có người soát (MA_CHO_SOAT) và ai.soatTrungMoHinh ghi tên mô hình ấy.
// - Riêng tư: chạy trong withHangHoa(). Dữ liệu tờ khai thật thì bên gọi bọc withPrivateData() bên ngoài; tệp này không đặt containsCustomerData, vì cờ ấy đè lên lớp bọc.
'use strict';
const llmTier = require('../llm-tier'); // gọi qua mô-đun để test thay được callLLMJson
const { withHangHoa } = require('../llm-privacy');
const { withUsage, recordUsage } = require('../usage-context');
const { chuanModel } = require('../llm-cost');
const DL = require('./di-luat');

const LUOT_MS = 120000; const TOKEN_RA = 10000; // trần một lượt gọi; hạn chót của cả món cắt sớm hơn
const loiCo = (code, chiTiet = '') => Object.assign(new Error(`${code}${chiTiet && `: ${chiTiet}`}`), { code });
/** Tham số chọn nhà cung cấp của một vai. */
function chonMoHinh(laSoat, step) {
  const gemini = process.env.LOOP_PROVIDER === 'gemini'; if (gemini) process.env.LOOP_GEMINI_MODEL ||= 'gemini-3.5-flash'; // cùng mặc định với engine-loop.js
  if (laSoat !== gemini) return { tier: 'premium', ...(gemini ? { geminiModelEnv: 'LOOP_GEMINI_MODEL' } : {}) };
  return process.env[`LLM_STEP_${step.toUpperCase()}`] ? {} : { minimax: { model: process.env.LOOP_MODEL || 'MiniMax-M3' } };
}

/**
 * Ba vai cho MỘT món. truocLuot(nhat) được gọi trước mỗi lời gọi AI, ném lỗi thì lời gọi ấy không diễn ra (bên gọi giữ trần). nhat: mỗi lời gọi một mục
 * { vai: 'PHIEU' | 'DOC' | 'SOAT', buoc, kyTu, ms, moHinh, usage: [{ provider, model, inputTokens, outputTokens }], loi? }; usage có nhiều mục khi callLLMJson phải lùi nhà cung cấp.
 */
function taoNguoi({ hanChot, truocLuot, nhat = [] }) {
  const daDoc = new Set(); const traLoi = []; let trung = null;
  async function goi(vai, buoc, { system, user }, signal) {
    if (signal?.aborted || Date.now() >= hanChot) throw loiCo('HET_HAN');
    truocLuot?.(nhat);
    const step = `di_luat_${vai.toLowerCase()}`; const muc = { vai, buoc, kyTu: system.length + user.length, ms: null, moHinh: null, usage: [], loi: 'CHUA_XONG' }; nhat.push(muc);
    const t0 = Date.now(); let hen; const hetHan = new Promise((_, nem) => { const x = () => nem(loiCo('HET_HAN')); signal?.addEventListener('abort', x, { once: true }); hen = setTimeout(x, hanChot - t0); });
    const ai = withUsage(() => llmTier.callLLMJson(system, user, { step, maxTokens: TOKEN_RA, temperature: 0.1, timeoutMs: LUOT_MS, geminiTimeoutMs: LUOT_MS, hanChotMs: hanChot, ...chonMoHinh(vai === 'SOAT', step) }))
      .then(({ result, usage }) => { muc.usage = usage; return result; }, (e) => { muc.usage = e?.usage ?? []; throw e; });
    try {
      const r = await Promise.race([ai, hetHan]); muc.moHinh = chuanModel(r.model).replace(/-highspeed$/, ''); delete muc.loi;
      return r;
    } catch (e) { muc.loi = String(e?.code ?? e?.message ?? e).slice(0, 160); throw e; } finally { clearTimeout(hen); muc.ms = Date.now() - t0; muc.usage.forEach(recordUsage); } // bên gọi cũng đang đếm token thì vẫn đếm được
  }
  const doc = async (vai, buoc, nhac, signal) => { const r = await goi(vai, buoc, nhac, signal); daDoc.add(nhat.at(-1).moHinh); return r.json; };
  return {
    /** Nháp phiếu của AI → phiếu đã kiểm. Lỗi hay sai khuôn thì làm lại đúng một lần. Trả { phieu } hoặc { phieu: null, lyDo }. */
    async lapPhieu({ moTaKhach, bangChungWeb }) {
      let nhac; try { nhac = DL.dungLoiNhacPhieu({ moTaKhach, bangChungWeb }); } catch (e) { if (!e.diLuat) throw e; return { phieu: null, lyDo: e.code }; }
      let sai = ''; let nhapHong = 0; let lyDo;
      for (let lan = 1; lan <= 2; lan += 1) {
        try {
          const nhap = await doc('PHIEU', DL.BUOC.B0, { ...nhac, user: nhac.user + sai });
          return DL.dungPhieu({ moTaKhach, bangChungWeb, nhap, nhapHong });
        } catch (e) {
          lyDo = ['PHIEU_SAI_KHUON', 'HET_HAN'].includes(e.code) ? e.code : 'AI_LOI';
          if (e.code === 'PHIEU_SAI_KHUON') { nhapHong += 1; sai = `\n\nBẢN NHÁP TRƯỚC BỊ TRẢ LẠI. Các chỗ sai: ${e.message.replace(/^PHIEU_SAI_KHUON: /, '')}\nTrả lại cả bản nháp, sửa đúng các chỗ ấy.`; }
        }
      }
      return { phieu: null, lyDo };
    },
    docGia: (khung, { signal } = {}) => { const p = doc('DOC', khung.buoc, DL.dungLoiNhac(khung), signal); traLoi.push(p); return p; },
    async soatGia(khung, { signal } = {}) {
      if (trung) throw loiCo('SOAT_TRUNG_MO_HINH', trung);
      const r = await goi('SOAT', khung.buoc, DL.dungLoiNhac(khung), signal); const { moHinh } = nhat.at(-1);
      if (daDoc.has(moHinh)) { trung = moHinh; throw loiCo('SOAT_TRUNG_MO_HINH', trung); }
      return r.json;
    },
    /** Người đọc phát lại đúng các câu đã trả lời, không gọi AI. */
    phatLai: () => { let i = 0; return () => traLoi[i++]; },
    trung: () => trung,
  };
}

/** Đi luật trọn một món bằng AI. dauVao như diLuat, phieu không bắt buộc (không có thì AI lập). Trả kết quả của diLuat kèm ai: { luot: [xem taoNguoi], soatTrungMoHinh }. */
const diLuatAi = (dauVao, { hanChot = Date.now() + 30 * 60 * 1000 - 1000, truocLuot } = {}) => withHangHoa(async () => {
  const nhat = []; const nguoi = taoNguoi({ hanChot, truocLuot, nhat });
  const { phieu, lyDo } = dauVao.phieu ? dauVao : await nguoi.lapPhieu(dauVao); const vao = { ...dauVao, phieu };
  let kq = await DL.diLuat(vao, { docGia: nguoi.docGia, soatGia: nguoi.soatGia, hanChot });
  if (nguoi.trung()) kq = await DL.diLuat(vao, { docGia: nguoi.phatLai(), hanChot }); // coi như không có người soát
  return { ...kq, ...(lyDo ? { lyDoDung: lyDo } : {}), ai: { luot: nhat, soatTrungMoHinh: nguoi.trung() } };
});

module.exports = { diLuatAi, taoNguoi };
