#!/usr/bin/env node
/**
 * So HS_BUOC_0_DIEU_TRA lúc tắt và lúc bật trên một tệp tên hàng (docs/viec/yeu-cau-2026-12-24-do-dieu-tra-buoc-0.md).
 *
 * CÓ GỌI AI THẬT VÀ RA MẠNG THẬT, dùng chung hạn mức với khách. Chạy trong một tiến trình riêng, cùng mã, cùng biến môi trường với máy thật:
 * công tắc chỉ đổi trong bộ nhớ của tiến trình này. Gọi thẳng hàm xử lý của api/classify.js bằng khoá dịch vụ "cong-oz", thân yêu cầu y như khách
 * gõ một tên hàng qua Cổng (có ghép chuỗi hỏi trước); bộ nhớ đệm, kho đáp án, hồ sơ và các luồng chạy bóng bị tắt trong tiến trình này.
 *
 * Dùng: node scripts/do-dieu-tra-buoc-0.mjs --ca=<tệp.jsonl> --ra=<tệp.jsonl> [--gian=3000]
 *   tệp ca: mỗi dòng {"maCa":"K1","tenHang":"…","nhomDung":"8421"}; nhomDung bỏ trống được. Nhiều nhất 14 dòng.
 * Tự dừng (mã thoát 3) khi AI chết hay máy tìm chết: 3 lượt lỗi liên tiếp, tính riêng từng bên tắt, bật. Cũng dừng khi bật mà Bước 0 không được chạy vì
 * lượt riêng tư. Tên mà ghép chuỗi hỏi khách ngay hay từ điển trả lời luôn thì ghi "không chạy Bước 0". Không in khoá, không in biến môi trường.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const CO = 'HS_BUOC_0_DIEU_TRA'; const TRAN_CA = 14;
/** Những phần đổi đường đi của lượt đo so với khách gọi lần đầu, hoặc tốn thêm AI mà không đổi mã. */
export const TAT_KHI_DO = Object.freeze({ HS_CLASSIFY_CACHE: 'false', HS_KHO_DAP_AN: 'off', HS_HO_SO: 'off', HS_BONG_TRI_THUC_E_A: 'off', HS_BONG_PHEU_7_KENH: 'off' });

const docCa = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
/** Lượt tắt và lượt bật của một tên đi liền nhau, đổi bên chạy trước theo từng tên, để mô hình trôi không nghiêng về một bên. */
const lichChay = (ds) => ds.flatMap((ca, i) => (i & 1 ? [true, false] : [false, true]).map((bat) => ({ ca, bat })));

/** Ghi lại kết quả đủ của động cơ (câu trả lời cho khách đã bỏ số đo). Phải gọi trước khi nạp api/classify.js. */
export const gheDongCo = () => {
  const dongCo = require('../lib/classify.js'); const goc = dongCo.classify; const may = { cho: null, tho: null };
  dongCo.classify = (...a) => { const p = Promise.resolve(goc(...a)).then((kq) => { may.tho = kq; return kq; }); may.cho = p.catch(() => {}); return p; };
  return may;
};

/** Một lượt qua cửa /api/classify; ghi mã, câu hỏi lại, số đo Bước 0, và nguyên văn các câu đã gửi ra máy tìm (để người đọc soát riêng tư). */
export async function motLuot({ handler, may: dongCo, khoa, ca, bat }) {
  dongCo.tho = null; dongCo.cho = null; process.env[CO] = bat ? 'on' : 'off'; const cauTim = [];
  const may = require('../lib/tim-web.js'); const goc = may.timWeb; may.timWeb = (cau, o) => { cauTim.push(cau); return goc(cau, o); };
  let http = 200; let than = null; let loi = null; const t0 = Date.now();
  const res = { setHeader() {}, getHeader() {}, status(m) { http = m; return this; }, json(p) { than = p; return this; }, end() { return this; } };
  try { await handler({ method: 'POST', query: {}, url: '/api/classify', headers: { authorization: `Bearer ${khoa}` }, socket: {}, body: { tenHang: ca.tenHang } }, res); } catch (e) { loi = String(e?.message ?? e).split(khoa).join('[AN]').slice(0, 160); }
  const ms = Date.now() - t0; if (dongCo.cho) await dongCo.cho; may.timWeb = goc; // lượt quá giờ vẫn chạy ngầm: đợi dừng hẳn rồi mới đổi công tắc
  if (!loi && http !== 200) loi = `HTTP ${http} ${than?.trangThai ?? than?.error ?? ''}`.trim();
  const ma = than?.results?.[0]?.hs ?? null; const { engine } = dongCo.tho ?? {}; const { nguon = [], ...soDo } = engine?.traWeb ?? { trangThai: 'KHONG_CHAY', lyDo: engine ? 'DONG_CO_KHONG_CAN_HOI_AI' : 'GHEP_CHUOI_HOI_TRUOC' };
  if (!loi && engine?.error) loi = `AI: ${engine.error}`; if (!loi && bat && ['AI_LOI', 'MAY_TIM_LOI', 'LOI_NOI'].includes(soDo.trangThai)) loi = `Bước 0: ${soDo.trangThai}`; // động cơ vẫn trả HTTP 200 khi AI chết
  return { maCa: ca.maCa, bat, ma, dungNhom: ca.nhomDung && ma ? ma.replace(/\D/g, '').startsWith(ca.nhomDung) : null, status: than?.status ?? null, hoi: (than?.nextAction?.questions ?? []).slice(0, 3).map((q) => q.questionVi ?? q.question ?? q.fact),
    lyDo: than?.results?.[0]?.reason ?? null, cauTim: bat ? cauTim : [], traWeb: bat ? { ...soDo, nguon } : null, soLuotAi: than?.usage?.length ?? null, ms, loi };
}

async function chinh() {
  const opt = (ten) => process.argv.slice(2).find((x) => x.startsWith(`--${ten}=`))?.slice(ten.length + 3); const dung = (chu) => { console.error(chu); return 2; };
  const [tepCa, tepRa] = [opt('ca'), opt('ra')]; if (!tepCa || !tepRa) return dung('Thiếu --ca=<tệp.jsonl> hoặc --ra=<tệp.jsonl>.'); if (fs.existsSync(tepRa)) return dung('Tệp --ra đã có, đổi tên khác.');
  const ds = docCa(tepCa); if (!ds.length || ds.length > TRAN_CA) return dung(`Tệp ca phải có từ 1 tới ${TRAN_CA} dòng.`);
  const khoa = String(process.env.HS_SERVICE_TOKENS || '').split(',').map((s) => s.trim()).find((s) => s.startsWith('cong-oz:'))?.slice(8); if (!khoa) return dung('Không thấy khoá dịch vụ "cong-oz" trong HS_SERVICE_TOKENS của tiến trình này.');
  if (process.env.HS_CLASSIFY_ENGINE !== 'loop') return dung('Cần HS_CLASSIFY_ENGINE=loop như máy thật.');
  Object.assign(process.env, TAT_KHI_DO); const may = gheDongCo(); const handler = require('../api/classify.js'); const loiLien = { true: 0, false: 0 }; const ra = [];
  for (const { ca, bat } of lichChay(ds)) {
    const r = await motLuot({ handler, may, khoa, ca, bat }); ra.push(r); fs.appendFileSync(tepRa, `${JSON.stringify(r)}\n`);
    console.log(`${r.maCa} ${r.bat ? 'bật' : 'tắt'}: ${r.loi ?? r.ma ?? 'không mã'} · ${r.status ?? ''} · ${r.ms} ms${!r.bat ? '' : r.traWeb.trangThai === 'KHONG_CHAY' ? ` · không chạy Bước 0 (${r.traWeb.lyDo})` : ` · Bước 0: ${r.traWeb.trangThai}, ${r.traWeb.soTrang ?? 0} trang`}`);
    if (r.traWeb?.trangThai === 'BO_QUA_RIENG_TU') return dung('Bật mà Bước 0 bị bỏ qua: máy này chưa mở HS_KHACH_MO_CHUOI_AI cho khoá dịch vụ. Dừng, chưa đo được gì.');
    loiLien[r.bat] = r.loi ? loiLien[r.bat] + 1 : 0; if (loiLien.true + loiLien.false >= 3) { console.error(`AI hay máy tìm đang lỗi (${r.loi}), dừng: số đo tới đây không dùng để so.`); return 3; }
    await new Promise((x) => { setTimeout(x, Number(opt('gian') ?? 3000)); });
  }
  for (const bat of [false, true]) { const x = ra.filter((r) => r.bat === bat); console.log(`${bat ? 'Bật' : 'Tắt'}: đúng nhóm ${x.filter((r) => r.dungNhom).length}/${x.filter((r) => r.dungNhom !== null).length} · lỗi ${x.filter((r) => r.loi).length} · lâu nhất ${Math.max(...x.map((r) => r.ms))} ms`); }
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) chinh().then((ma) => process.exit(ma), (e) => { console.error(String(e?.message ?? e)); process.exit(1); });
