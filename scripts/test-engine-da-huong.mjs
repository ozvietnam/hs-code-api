// Test động cơ đa hướng (lib/engine-da-huong.js) — LLM giả lập, không mạng, không ghi data/ thật.
// Kiểm: hợp đồng /api/classify giữ nguyên; stevia không chốt 22029950 mà dừng ở 2202.10 với câu hỏi nước tăng lực lấy
// NGUYÊN từ hồ sơ đọc một lần (hs:bieu:22021020:8101); móng tay giả → 39269099 đủ căn cứ (kiem_vet đạt); cờ tắt = đường
// loop không đổi; chạy bóng trả kết quả loop và ghi một dòng so sánh.
import { TEST_DATA_DIR } from './test-isolate-data.mjs';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
delete process.env.HS_CLASSIFY_ENGINE;
delete process.env.HS_DA_HUONG_BONG;
process.env.HS_CLASSIFY_CROSSCHECK = '0';
console.warn = () => {};

const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const llmTier = require('../lib/llm-tier');

let pass = 0; let fail = 0;
const kiem = (ten, ok, chiTiet = '') => { if (ok) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); } };

const tr = (id) => ({ id, cau: String(chu(id) || '') });
/** Gói luật trong lời nhắn người dùng (khối JSON sau dòng "GÓI LUẬT (...):"). */
function docGoi(user) {
  const i = user.indexOf('GÓI LUẬT (');
  if (i < 0) return null;
  const tu = user.indexOf('\n', i) + 1;
  const het = user.indexOf('\n\nLẦN TRƯỚC', tu);
  return JSON.parse(user.slice(tu, het > 0 ? het : undefined));
}
/** Câu loại trừ đầu tiên có chữ trong soatLoaiTru (bậc 4 hoặc lời nhắn xác nhận kết luận). */
function cauLoaiTru(soat) {
  for (const s of soat || []) for (const [id, cau] of Object.entries(s.cau || {})) if (/:cg:\d+:[a-z]|ct:\d+/.test(id) && cau) return { id, cau: String(chu(id) || cau) };
  return null;
}

let kichBan = null; // hàm (system, user, goi) → json
const loiNhan = [];
llmTier.callLLMJson = async (system, user) => {
  loiNhan.push({ system, user });
  return { json: kichBan(system, user, docGoi(user)), provider: 'stub', model: 'stub' };
};

const { classifyDaHuong } = require('../lib/engine-da-huong.js');
const { classify } = require('../lib/classify.js');

const STEVIA = 'Nước uống đóng lon 320ml vị chanh dây, không cồn không ga, có stevia, hương liệu và bổ sung vitamin';

/** LLM giả cho đồ uống: đi 2202 → nhánh `nhanh6` → dòng 8 số `dich8` với bảng đối chiếu `doiChieu8`. */
function kichBanDoUong({ nhanh6, doiChieu6, dich8, doiChieu8 }) {
  return (system, user, goi) => {
    if (system.includes('DANH SÁCH NHÓM 4 SỐ')) return { ungVien: ['2202'] };
    if (!goi) return {};
    if (system.includes('BẬC 4 SỐ')) return { chon: 'bieu:2202', trich: [tr('bieu:2202'), cauLoaiTru(goi.soatLoaiTru)].filter(Boolean), lyDo: 'Nước đã pha chất tạo ngọt, hương liệu.', giaDinh: [], doiChieu: (goi.luaChon || []).filter((l) => l.dieuKien?.length).map((l) => ({ dong: l.id, thoa: l.id === 'bieu:2202' ? 'co' : 'khong', bangChung: 'có stevia, hương liệu' })) };
    if (goi.nut === 'bieu:2202') return { chon: nhanh6, trich: [tr(nhanh6)], doiChieu: doiChieu6, lyDo: 'x', giaDinh: [] };
    const hop = (goi.luaChon || []).find((l) => dich8.startsWith(l.id.slice(5)));
    if (!hop) return { chon: null, dung: { dong: goi.luaChon.map((l) => l.id), diemMoHo: [], thieu: 'không rõ' } };
    const dc = doiChieu8 === 'TU_LOAI' // LLM tự loại mọi dòng anh em có điều kiện bằng một đoạn có trong mô tả
      ? (goi.luaChon || []).filter((l) => l.dieuKien?.length).map((l) => ({ dong: l.id, thoa: l.id === hop.id ? 'co' : 'khong', bangChung: 'không cồn không ga' }))
      : doiChieu8;
    return { chon: hop.id, trich: [tr(hop.id)], doiChieu: dc, lyDo: 'x', giaDinh: [] };
  };
}

const KHOA_HOP_DONG = ['status', 'results', 'nextAction', 'missing', 'missingStructured', 'girRulesApplied', 'dossier', 'queryUnderstanding', 'candidates', 'engine'];

// ── 1. Stevia: LLM nghiêng "Loại khác" 22021090 mà điều kiện nước tăng lực chưa rõ → máy dừng ở 2202.10, hỏi đúng câu hồ sơ ─
kichBan = kichBanDoUong({
  nhanh6: 'bieu:220210', doiChieu6: [{ dong: 'bieu:220210', thoa: 'co', bangChung: 'có stevia, hương liệu' }],
  dich8: '22021090', doiChieu8: [{ dong: 'bieu:22021020', thoa: 'khong', bangChung: 'không phải nước tăng lực' }, { dong: 'bieu:22021030', thoa: 'khong', bangChung: 'không cồn không ga' }],
});
{
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  const hs = o.results.map((r) => r.hs);
  const nguon = (o.nextAction?.questions || []).map((q) => q.nguon);
  kiem('hợp đồng: đủ các khoá của /api/classify', KHOA_HOP_DONG.every((k) => k in o), KHOA_HOP_DONG.filter((k) => !(k in o)).join(','));
  kiem('engine.name = da-huong', o.engine?.name === 'da-huong');
  kiem('stevia: KHÔNG chốt 22029950 / 22021090', !hs.includes('22029950') && o.dossier?.decision !== 'CHOT', JSON.stringify({ status: o.status, hs, d: o.dossier?.decision }));
  kiem('stevia: NEED_FACTS dừng ở 2202.10 (6 số)', o.status === 'NEED_FACTS' && hs[0] === '220210', JSON.stringify({ status: o.status, hs }));
  kiem('stevia: câu hỏi nước tăng lực lấy nguyên từ hồ sơ (hs:bieu:22021020:8101)', nguon.includes('hs:bieu:22021020:8101'), JSON.stringify(nguon));
  const q = (o.nextAction?.questions || []).find((x) => x.nguon === 'hs:bieu:22021020:8101');
  const goc = require('../lib/tri-thuc/ho-so-doc').hoSoChuong('22').dieuKien.get('bieu:22021020').find((d) => d.id === 'hs:bieu:22021020:8101');
  kiem('stevia: chữ câu hỏi trùng nguyên văn cauHoi trong doc-mot-lan', q && goc && q.questionVi === goc.cauHoi);
  kiem('stevia: bằng chứng "khong" không có trong mô tả bị hạ thành chuaRo', JSON.stringify(o.engine.daHuong.doiChieuDung || []).includes('BANG_CHUNG_KHONG_CO_TRONG_MO_TA'));
  kiem('stevia: vết bậc 4 → 6 đã qua kiem_vet', (o.engine.daHuong.vet || []).map((v) => v.chon).join('>') === 'bieu:2202>bieu:220210' && !(o.engine.daHuong.vet || []).some((v) => v.kiemDat === false), JSON.stringify(o.engine.daHuong.vet));
}

// ── 2. Stevia: LLM đi lạc sang 2202.99.50 — hướng A chỉ gặp 2202 qua thành phần "hương liệu" → không được CHỐT ─────────
kichBan = kichBanDoUong({
  nhanh6: 'bieu:22029', doiChieu6: [{ dong: 'bieu:220210', thoa: 'khong', bangChung: 'không cồn không ga' }],
  dich8: '22029950', doiChieu8: 'TU_LOAI',
});
{
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('stevia lạc 22029950: không CHỐT (A chỉ gặp B ở mức câu, không phải thực thể)', o.dossier?.decision !== 'CHOT' && o.engine.daHuong.ketCuc !== 'CHOT', JSON.stringify({ d: o.dossier?.decision, k: o.engine.daHuong.ketCuc, a: o.engine.daHuong.aGapB }));
  kiem('stevia lạc 22029950: đi tới 8 số nhưng chỉ là ĐỀ XUẤT, cần chuyên viên xem lại', o.results[0]?.hs === '22029950' && o.dossier?.decision === 'DE_XUAT' && o.review?.needed === true, JSON.stringify({ st: o.status, hs: o.results.map((r) => r.hs), d: o.dossier?.decision, vet: o.engine.daHuong.vet }));
}

// ── 3. Móng tay giả: kết luận thực thể + soát loại trừ → 39269099 đủ căn cứ, CHỐT ──────────────────────────────────────
kichBan = (system, user) => {
  if (system.includes('KẾT LUẬN')) {
    const m = /soatLoaiTru \(nhóm \d{4}\): (.*)$/s.exec(user);
    const lt = cauLoaiTru(m ? JSON.parse(m[1]) : []);
    return { dongY: true, trichLoaiTru: lt ? [lt] : [], traiGiaDinh: [], lyDo: 'Không rơi vào câu loại trừ.' };
  }
  return {};
};
{
  const o = await classifyDaHuong({ tenHang: 'Móng tay giả bằng nhựa' }, {});
  kiem('móng tay giả: REVIEW 39269099', o.status === 'REVIEW' && o.results[0]?.hs === '39269099', JSON.stringify({ status: o.status, hs: o.results.map((r) => r.hs), loi: o.engine?.daHuong?.ketLuanA }));
  kiem('móng tay giả: dossier.decision = CHOT, kiem_vet đạt', o.dossier?.decision === 'CHOT' && o.engine.daHuong.kiemVet?.dat === true, JSON.stringify(o.engine.daHuong.kiemVet));
  kiem('móng tay giả: căn cứ là câu luật nguyên văn có id', o.results[0].basis.length > 0 && o.results[0].basis.every((b) => b.ref && b.evidence));
  kiem('móng tay giả: giả định của kết luận được ghi ra', o.results[0].conditions.some((c) => c.status === 'GIA_DINH'));
  kiem('móng tay giả: vết đi đủ 4 → 6 → 7 → 8 số', (o.engine.daHuong.vet || []).map((v) => v.chon.length).join(',') === '9,11,12,13', JSON.stringify(o.engine.daHuong.vet));
  kiem('móng tay giả: một lượt LLM', o.engine.daHuong.luotLLM === 1);
}

// ── 4. Cờ tắt: classify() không chạm đa hướng; HS_CLASSIFY_ENGINE=loop vẫn gọi đúng classifyLoop ─────────────────────────
{
  const loop = require('../lib/engine-loop.js');
  const dh = require('../lib/engine-da-huong.js');
  const gocLoop = loop.classifyLoop; const gocDh = dh.classifyDaHuong;
  let goiDh = 0;
  loop.classifyLoop = async () => ({ status: 'REVIEW', results: [{ hs: '11111111' }], engine: { name: 'loop' } });
  dh.classifyDaHuong = async () => { goiDh += 1; return { status: 'NEED_FACTS', results: [], engine: { name: 'da-huong' } }; };
  process.env.HS_CLASSIFY_ENGINE = 'loop';
  const o = await classify({ tenHang: 'hàng thử' }, {});
  kiem('cờ tắt (loop, không bóng): trả đúng kết quả loop', o.engine?.name === 'loop' && o.results[0].hs === '11111111');
  kiem('cờ tắt: động cơ đa hướng không được gọi', goiDh === 0);
  process.env.HS_CLASSIFY_ENGINE = 'da-huong';
  const o2 = await classify({ tenHang: 'hàng thử' }, {});
  kiem('HS_CLASSIFY_ENGINE=da-huong: chuyển sang động cơ đa hướng', o2.engine?.name === 'da-huong' && goiDh === 1);
  loop.classifyLoop = gocLoop; dh.classifyDaHuong = gocDh;
}

// ── 5. Chạy bóng: khách nhận kết quả loop; một dòng so sánh được ghi, tên đã băm ─────────────────────────────────────────
{
  const loop = require('../lib/engine-loop.js');
  const gocLoop = loop.classifyLoop;
  loop.classifyLoop = async () => ({ status: 'REVIEW', results: [{ hs: '39269099' }], dossier: { decision: 'DE_XUAT' }, engine: { name: 'loop' } });
  process.env.HS_CLASSIFY_ENGINE = 'loop';
  process.env.HS_DA_HUONG_BONG = 'on';
  const o = await classify({ tenHang: 'Móng tay giả bằng nhựa' }, {});
  kiem('bóng: khách nhận kết quả loop', o.engine?.name === 'loop' && o.results[0].hs === '39269099');
  const tep = path.join(TEST_DATA_DIR, require('../lib/engine-da-huong.js').TEP_BONG);
  for (let i = 0; i < 100 && !fs.existsSync(tep); i += 1) await new Promise((r) => setTimeout(r, 50));
  const dong = fs.existsSync(tep) ? fs.readFileSync(tep, 'utf8').trim().split('\n').map((x) => JSON.parse(x)) : [];
  kiem('bóng: ghi một dòng so sánh', dong.length === 1, String(dong.length));
  kiem('bóng: dòng có tên băm, mã hai bên, vết', dong[0] && /^[0-9a-f]{12}$/.test(dong[0].tenBam) && dong[0].loop?.hs?.[0] === '39269099' && dong[0].daHuong?.hs?.[0] === '39269099' && dong[0].khop?.hs === true && Array.isArray(dong[0].daHuong?.vet), JSON.stringify(dong[0]));
  kiem('bóng: lượt bóng không tính vào usage của khách (ngữ cảnh riêng)', dong[0] && typeof dong[0].daHuong?.token === 'number');
  loop.classifyLoop = gocLoop;
  delete process.env.HS_DA_HUONG_BONG; delete process.env.HS_CLASSIFY_ENGINE;
}

console.log(`test-engine-da-huong: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
