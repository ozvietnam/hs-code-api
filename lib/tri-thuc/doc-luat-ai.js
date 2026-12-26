// lib/tri-thuc/doc-luat-ai.js — AI cho hai vai của bộ đi luật (#3228): người lập phiếu và người đọc, đều gọi qua callLLMJson (lib/llm-tier.js).
// Chưa đường khách nào gọi tệp này; bên gọi duy nhất là scripts/do-di-luat-ai.mjs, nơi giữ trần tiền.
// - Cả hai vai dùng mô hình của đường phân loại (LOOP_PROVIDER, LOOP_GEMINI_MODEL, LOOP_MODEL như lib/engine-loop.js).
// - Chưa có người soát: buổi đo bằng AI thật 26/12/2026 không lượt soát nào trả lời được trong 85 giây của /api/classify. Bộ đi luật không có người soát thì kết quả cao nhất
//   là MA_CHO_SOAT (chờ xác nhận), không bao giờ là MA.
// - Riêng tư: chạy trong withHangHoa(). Dữ liệu tờ khai thật thì bên gọi bọc withPrivateData() bên ngoài; tệp này không đặt containsCustomerData, vì cờ ấy đè lên lớp bọc.
'use strict';
const llmTier = require('../llm-tier'); // gọi qua mô-đun để test thay được callLLMJson
const { withHangHoa } = require('../llm-privacy');
const { chuanModel } = require('../llm-cost');
const DL = require('./di-luat');

const LUOT_MS = 120000; const TOKEN_RA = 10000; // trần một lượt gọi; hạn chót của cả món cắt sớm hơn
const SAN_MS = 1000; // còn dưới một giây thì không mở lượt, như HAN_SAN_MS của llm-tier.js
const loiCo = (code) => Object.assign(new Error(code), { code });
/** Tham số callLLMJson của một vai: PHIEU hay DOC. */
function thamSoVai(vai) {
  const step = `di_luat_${vai.toLowerCase()}`; const chung = { step, maxTokens: TOKEN_RA, temperature: 0.1, timeoutMs: LUOT_MS, geminiTimeoutMs: LUOT_MS };
  if (process.env.LOOP_PROVIDER === 'gemini') { process.env.LOOP_GEMINI_MODEL ||= 'gemini-3.5-flash'; return { ...chung, tier: 'premium', geminiModelEnv: 'LOOP_GEMINI_MODEL' }; } // cùng mặc định với engine-loop.js
  return process.env[`LLM_STEP_${step.toUpperCase()}`] ? chung : { ...chung, minimax: { model: process.env.LOOP_MODEL || 'MiniMax-M3' } };
}

/** Hai vai cho MỘT món. nhat: mỗi lời gọi callLLMJson một mục { vai: 'PHIEU' | 'DOC', buoc, kyTu, ms, moHinh, traLoi (câu trả lời gốc), loi?, saiKhuon? (các chỗ sai của bản nháp bị trả lại) }; một mục có thể gồm nhiều lời gọi mạng. */
function taoNguoi({ hanChot, nhat }) {
  async function goi(vai, buoc, { system, user }, signal) {
    if (signal?.aborted || !(hanChot - Date.now() >= SAN_MS)) throw loiCo('HET_HAN');
    const muc = { vai, buoc, kyTu: system.length + user.length, ms: null, moHinh: null, loi: 'CHUA_XONG' }; nhat.push(muc);
    const t0 = Date.now(); let hen; const hetHan = new Promise((_, nem) => { const x = () => nem(loiCo('HET_HAN')); signal?.addEventListener('abort', x, { once: true }); hen = setTimeout(x, hanChot - t0); });
    try {
      const r = await Promise.race([llmTier.callLLMJson(system, user, { ...thamSoVai(vai), hanChotMs: hanChot }), hetHan]); muc.moHinh = chuanModel(r.model); muc.traLoi = r.json; delete muc.loi;
      return r.json;
    } catch (e) { muc.loi = String(e?.code ?? e?.message ?? e).slice(0, 160); throw e; } finally { clearTimeout(hen); muc.ms = Date.now() - t0; }
  }
  return {
    /** Nháp phiếu của AI → phiếu đã kiểm. Lỗi hay sai khuôn thì làm lại đúng một lần. Trả { phieu } hoặc { phieu: null, lyDo, loi? }. */
    async lapPhieu({ moTaKhach, bangChungWeb }) {
      let nhac; try { nhac = DL.dungLoiNhacPhieu({ moTaKhach, bangChungWeb }); } catch (e) { if (!e.diLuat) throw e; return { phieu: null, lyDo: e.code }; }
      let sai = ''; let nhapHong = 0; let hong;
      for (let lan = 1; lan <= 2; lan += 1) {
        try {
          const nhap = await goi('PHIEU', DL.BUOC.B0, { ...nhac, user: nhac.user + sai });
          return DL.dungPhieu({ moTaKhach, bangChungWeb, nhap, nhapHong });
        } catch (e) {
          hong = { lyDo: ['PHIEU_SAI_KHUON', 'HET_HAN'].includes(e.code) ? e.code : 'AI_LOI' };
          if (e.code === 'PHIEU_SAI_KHUON') { nhapHong += 1; nhat.at(-1).saiKhuon = hong.loi = e.message; sai = `\n\nBẢN NHÁP TRƯỚC BỊ TRẢ LẠI. Các chỗ sai: ${e.message.replace(/^PHIEU_SAI_KHUON: /, '')}\nTrả lại cả bản nháp, sửa đúng các chỗ ấy.`; }
        }
      }
      return { phieu: null, ...hong };
    },
    docGia: (khung, { signal } = {}) => goi('DOC', khung.buoc, DL.dungLoiNhac(khung), signal),
  };
}

/** Đi luật trọn một món bằng AI. dauVao như diLuat, phieu không bắt buộc (không có thì AI lập). Trả kết quả của diLuat kèm ai: { luot: [xem taoNguoi] }. */
const diLuatAi = (dauVao, { hanChot = Date.now() + 30 * 60 * 1000 - 1000 } = {}) => withHangHoa(async () => {
  const nhat = []; const nguoi = taoNguoi({ hanChot, nhat }); const { phieu, lyDo, loi } = dauVao.phieu ? dauVao : await nguoi.lapPhieu(dauVao);
  const kq = await DL.diLuat({ ...dauVao, phieu }, { docGia: nguoi.docGia, hanChot });
  return { ...kq, ...(lyDo ? { lyDoDung: lyDo } : {}), ...(loi ? { loi } : {}), ai: { luot: nhat } };
});

module.exports = { diLuatAi, thamSoVai };
