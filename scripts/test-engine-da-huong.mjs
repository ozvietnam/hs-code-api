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
  const het = Math.min(...['\n\nLẦN TRƯỚC', '\n\nCẤP DƯỚI'].map((d) => user.indexOf(d, tu)).filter((x) => x > 0), user.length);
  return JSON.parse(user.slice(tu, het));
}
/** Câu loại trừ đầu tiên có chữ trong soatLoaiTru (bậc 4 hoặc lời nhắn xác nhận kết luận). */
function cauLoaiTru(soat, nhom = null) {
  for (const s of (soat || []).filter((x) => !nhom || !Array.isArray(x.nhom) || x.nhom.includes(nhom))) for (const [id, cau] of Object.entries(s.cau || {})) if (/:cg:\d+:[a-z]|ct:\d+/.test(id) && cau) return { id, cau: String(chu(id) || cau) };
  return null;
}

let kichBan = null; // hàm (system, user, goi) → json
const loiNhan = [];
let treMs = 0; let dangBay = 0; let bayMax = 0; // đo số lượt đang bay cùng lúc (trần mỗi hàng / toàn cục)
llmTier.callLLMJson = async (system, user) => {
  loiNhan.push({ system, user });
  dangBay += 1; bayMax = Math.max(bayMax, dangBay);
  try {
    if (treMs) await new Promise((r) => setTimeout(r, treMs));
    return { json: kichBan(system, user, docGoi(user)), provider: 'stub', model: 'stub' };
  } finally { dangBay -= 1; }
};
const laSoatNhom = (system) => system.includes('SOÁT MỘT NHÓM');
const laSoBac4 = (system) => system.includes('phải trích thêm ít nhất MỘT câu trong soatLoaiTru');

const { classifyDaHuong } = require('../lib/engine-da-huong.js');
const { classify } = require('../lib/classify.js');

const STEVIA = 'Nước uống đóng lon 320ml vị chanh dây, không cồn không ga, có stevia, hương liệu và bổ sung vitamin';

/** LLM giả cho đồ uống: đi 2202 → nhánh `nhanh6` → dòng 8 số `dich8` với bảng đối chiếu `doiChieu8`. */
function kichBanDoUong({ nhanh6, doiChieu6, dich8, doiChieu8 }) {
  return (system, user, goi) => {
    if (!goi) return {};
    if (laSoatNhom(system)) {
      const n = goi.luaChon[0].id;
      if (n !== 'bieu:2202') return { ket: 'loai', trich: [tr(n)], lyDo: 'Lời nhóm không bao nước uống pha sẵn.' };
      return { ket: 'giu', trich: [tr('bieu:2202'), cauLoaiTru(goi.soatLoaiTru, 'bieu:2202')].filter(Boolean), lyDo: 'Nước đã pha chất tạo ngọt, hương liệu.', giaDinh: [], doiChieu: (goi.luaChon || []).filter((l) => l.dieuKien?.length).map((l) => ({ dong: l.id, thoa: 'co', bangChung: 'có stevia, hương liệu' })) };
    }
    if (system.includes('BẬC 4 SỐ')) return { chon: 'bieu:2202', trich: [tr('bieu:2202'), cauLoaiTru(goi.soatLoaiTru, 'bieu:2202')].filter(Boolean), lyDo: 'Nước đã pha chất tạo ngọt, hương liệu.', giaDinh: [], doiChieu: (goi.luaChon || []).filter((l) => l.dieuKien?.length).map((l) => ({ dong: l.id, thoa: l.id === 'bieu:2202' ? 'co' : 'khong', bangChung: 'có stevia, hương liệu' })) };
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

// ── 2b. Như ca 2 nhưng LLM chọn luôn cấp kế (chonTiep trong capDuoi): máy soát cấp đó bằng cổng của chính nó, ít lượt hơn ─────
function capDuoiTrong(user) {
  const i = user.indexOf('CẤP DƯỚI (capDuoi):\n');
  if (i < 0) return null;
  const tu = i + 'CẤP DƯỚI (capDuoi):\n'.length;
  const het = user.indexOf('\n\nLẦN TRƯỚC', tu);
  try { return JSON.parse(user.slice(tu, het > 0 ? het : undefined)); } catch { return null; }
}
const gopHaiCap = (goc, dich8) => (system, user, goi) => {
  const j = goc(system, user, goi);
  const cd = capDuoiTrong(user);
  const chon = j?.chon || (j?.ket === 'giu' ? goi?.luaChon?.[0]?.id : null);
  const con = cd && chon && (cd[chon] || []).find((c) => dich8.startsWith(c.id.slice(5)));
  if (con) {
    j.chonTiep = con.id; j.trichTiep = [tr(con.id)];
    j.doiChieuTiep = cd[chon].filter((c) => c.dieuKien?.length).map((c) => ({ dong: c.id, thoa: c.id === con.id ? 'co' : 'khong', bangChung: 'không cồn không ga' }));
  }
  return j;
};
{
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [{ dong: 'bieu:220210', thoa: 'khong', bangChung: 'không cồn không ga' }], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  kichBan = goc;
  const tach = await classifyDaHuong({ tenHang: STEVIA }, {});
  kichBan = gopHaiCap(goc, '22029950');
  const gop = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('gộp hai cấp: cùng kết quả 22029950 ĐỀ XUẤT', gop.results[0]?.hs === '22029950' && gop.dossier?.decision === 'DE_XUAT', JSON.stringify({ st: gop.status, hs: gop.results.map((r) => r.hs), vet: gop.engine.daHuong.vet }));
  kiem('gộp hai cấp: ít lượt LLM hơn đi từng cấp', gop.engine.daHuong.luotLLM < tach.engine.daHuong.luotLLM && gop.engine.daHuong.gopLuot >= 1, JSON.stringify({ gop: gop.engine.daHuong.luotLLM, tach: tach.engine.daHuong.luotLLM, gopLuot: gop.engine.daHuong.gopLuot }));
  kiem('gộp hai cấp: vết vẫn qua kiem_vet từng bước', !(gop.engine.daHuong.vet || []).some((v) => v.kiemDat === false) && gop.engine.daHuong.kiemVet?.dat !== false, JSON.stringify(gop.engine.daHuong.vet));
}
{
  // chonTiep có trích bịa (không nguyên văn) → máy không nhận, hỏi cấp đó riêng như cũ.
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [{ dong: 'bieu:220210', thoa: 'khong', bangChung: 'không cồn không ga' }], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  kichBan = (system, user, goi) => { const j = gopHaiCap(goc, '22029950')(system, user, goi); if (j.trichTiep) j.trichTiep = [{ id: j.chonTiep, cau: 'chữ bịa không có trong biểu' }]; return j; };
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('gộp hai cấp: trích bịa ở cấp kế → không nhận, vẫn ra 22029950 bằng lượt riêng', o.results[0]?.hs === '22029950' && !(o.engine.daHuong.vet || []).some((v) => v.kiemDat === false), JSON.stringify({ hs: o.results.map((r) => r.hs), gopLuot: o.engine.daHuong.gopLuot }));
}


// ── 2e. Bậc 4 hướng C: mỗi nhóm một lượt soát song song; 1 nhóm giữ → chốt không thêm lượt; ≥2 → một lượt so; 0 → dừng hỏi ──
{
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [{ dong: 'bieu:220210', thoa: 'khong', bangChung: 'không cồn không ga' }], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  kichBan = goc; loiNhan.length = 0; treMs = 20; bayMax = 0;
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  const uv = o.engine.daHuong.ungVien || [];
  const soat = loiNhan.filter((l) => laSoatNhom(l.system));
  kiem('bậc 4 tách nhóm: mỗi nhóm ứng viên một lượt soát riêng', uv.length >= 2 && soat.length === uv.length, JSON.stringify({ uv, soat: soat.length }));
  kiem('bậc 4 tách nhóm: một nhóm giữ → chốt nhóm, KHÔNG gọi lượt so', o.engine.daHuong.bac4Cach === 'MOT_NHOM_GIU' && !loiNhan.some((l) => laSoBac4(l.system)) && (o.engine.daHuong.vet || [])[0]?.chon === 'bieu:2202', JSON.stringify({ c: o.engine.daHuong.bac4Cach, vet: o.engine.daHuong.vet }));
  kiem('bậc 4 tách nhóm: các lượt soát chạy song song, ≤ 6 một hàng', bayMax >= 2 && bayMax <= 6, `bayMax=${bayMax}`);
  kiem('bậc 4 tách nhóm: nhóm loại có id câu luật căn cứ', (o.engine.daHuong.bac4Nhom || []).filter((x) => x.ket === 'loai').every((x) => /^bieu:\d{4}$/.test(x.canCu || '')), JSON.stringify(o.engine.daHuong.bac4Nhom));

  process.env.HS_DA_HUONG_LLM_SONG_SONG = '2'; bayMax = 0;
  await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('trần toàn cục: HS_DA_HUONG_LLM_SONG_SONG=2 → không quá 2 lượt bay cùng lúc', bayMax <= 2 && bayMax >= 1, `bayMax=${bayMax}`);
  delete process.env.HS_DA_HUONG_LLM_SONG_SONG; treMs = 0;

  // gộp hai cấp ngay từ lượt soát nhóm: nhóm giữ kèm chonTiep 6 số → bậc 6 không gọi LLM
  kichBan = gopHaiCap(goc, '22029950'); loiNhan.length = 0;
  const g2 = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('bậc 4 tách nhóm: chonTiep của nhóm giữ được soát bằng cổng máy, gopLuot ≥ 1', g2.results[0]?.hs === '22029950' && g2.engine.daHuong.gopLuot >= 1 && (g2.engine.daHuong.vet || []).some((v) => v.chon === "bieu:22029"), JSON.stringify({ hs: g2.results.map((r) => r.hs), gop: g2.engine.daHuong.gopLuot, vet: g2.engine.daHuong.vet }));

  // ≥ 2 nhóm giữ → đúng một lượt so, chỉ trên các nhóm giữ
  const nhom2 = uv.find((m) => m !== '2202');
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhom2}`) return { ket: 'giu', trich: [tr(`bieu:${nhom2}`), cauLoaiTru(goi.soatLoaiTru, `bieu:${nhom2}`)].filter(Boolean), lyDo: 'x' };
    return goc(system, user, goi);
  };
  loiNhan.length = 0;
  const o2 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const so = loiNhan.filter((l) => laSoBac4(l.system));
  const goiSo = so.length ? docGoi(so[0].user) : null;
  kiem('bậc 4 tách nhóm: ≥ 2 nhóm giữ → một lượt so trên đúng các nhóm giữ', o2.engine.daHuong.bac4Cach === 'SO_NHOM_GIU' && so.length >= 1 && JSON.stringify((goiSo?.luaChon || []).map((l) => l.id).sort()) === JSON.stringify(['bieu:2202', `bieu:${nhom2}`].sort()), JSON.stringify({ c: o2.engine.daHuong.bac4Cach, so: so.length, lc: (goiSo?.luaChon || []).map((l) => l.id) }));

  // 0 nhóm giữ, có nhóm chưa rõ → DỪNG HỎI ở bậc 4, không đoán
  kichBan = (system, user, goi) => (goi && laSoatNhom(system) ? (goi.luaChon[0].id === 'bieu:2202' ? { ket: 'chuaRo', trich: [], thieu: 'Chưa rõ hàng đã pha sẵn để uống hay là dạng cô đặc' } : { ket: 'loai', trich: [tr(goi.luaChon[0].id)], lyDo: 'x' }) : goc(system, user, goi));
  const o3 = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('bậc 4 tách nhóm: 0 nhóm giữ + có nhóm chưa rõ → dừng hỏi ở bậc 4, không mã', o3.engine.daHuong.dungBac === 4 && o3.engine.daHuong.bac4Cach === 'KHONG_NHOM_GIU_CHUA_RO' && !(o3.results || []).some((r) => String(r.hs || '').length >= 6), JSON.stringify({ st: o3.status, d: o3.engine.daHuong.dungBac, c: o3.engine.daHuong.bac4Cach, hs: (o3.results || []).map((r) => r.hs) }));

  // "loai" với câu căn cứ bịa → không được loại suông, hạ thành chưa rõ
  kichBan = (system, user, goi) => (goi && laSoatNhom(system) && goi.luaChon[0].id !== 'bieu:2202' ? { ket: 'loai', trich: [{ id: goi.luaChon[0].id, cau: 'câu loại trừ bịa không có trong biểu' }], lyDo: 'x' } : goc(system, user, goi));
  const o4 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const ha = (o4.engine.daHuong.bac4Nhom || []).filter((x) => x.haCap === 'CAN_CU_LOAI_KHONG_HOP_LE');
  kiem('bậc 4 tách nhóm: loại bằng câu bịa → hạ thành chưa rõ, KHÔNG chốt nhóm giữ (dừng hỏi ở bậc 4)', ha.length === uv.length - 1 && o4.engine.daHuong.bac4Cach === 'CON_CHUA_RO' && o4.engine.daHuong.bac4Duong === 'MOT_NHOM_GIU' && o4.engine.daHuong.dungBac === 4 && !(o4.engine.daHuong.giaDinh || []).some((g) => /chốt nhóm kèm giả định/.test(g)), JSON.stringify({ ha: ha.length, c: o4.engine.daHuong.bac4Cach, gd: o4.engine.daHuong.giaDinh }));

  // Dạng stt 4 (Haiku 06/12): một nhóm giữ, nhóm khác về chưa rõ vì mô tả thiếu dữ kiện → DỪNG HỎI ở bậc 4, nêu tên nhóm chưa
  // rõ và dữ kiện thiếu; không chốt nhóm giữ, không biến nhóm chưa rõ thành giả định.
  const nhomCR = uv.find((m) => m !== '2202');
  const THIEU = 'Hàng có đóng gói theo liều lượng như dược phẩm hay không';
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhomCR}`) return { ket: 'chuaRo', trich: [], thieu: THIEU, lyDo: 'x' };
    return goc(system, user, goi);
  };
  loiNhan.length = 0;
  const o5 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const d5 = o5.engine.daHuong;
  kiem('bậc 4 (dạng stt 4): 1 nhóm giữ + 1 nhóm chưa rõ → dừng hỏi ở bậc 4, không mã, nêu nhóm chưa rõ + dữ kiện thiếu',
    d5.bac4Cach === 'CON_CHUA_RO' && d5.bac4Duong === 'MOT_NHOM_GIU' && d5.dungBac === 4 && d5.chonNghieng === 'bieu:2202' && (d5.nhomChuaRo || []).some((c) => c.nhom === nhomCR && c.thieu === THIEU)
      && !(o5.results || []).some((r) => String(r.hs || '').length >= 6) && !loiNhan.some((l) => laSoBac4(l.system)) && !(d5.vet || []).length,
    JSON.stringify({ c: d5.bac4Cach, d: d5.dungBac, n: d5.chonNghieng, cr: d5.nhomChuaRo, hs: (o5.results || []).map((r) => r.hs), vet: d5.vet }));

  // Dạng stt 20: nhóm đúng trả "giu" nhưng trích không qua kiểm vết hai lần (KIEM_VET_SAI) → là CHƯA RÕ, không bao giờ là bị loại;
  // nhóm kia giữ → vẫn dừng hỏi ở bậc 4, không chốt nhóm kia.
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhomCR}`) return { ket: 'giu', trich: [{ id: 'bieu:0000', cau: 'id hỏng không có trong gói' }], lyDo: 'x' };
    return goc(system, user, goi);
  };
  loiNhan.length = 0;
  const o6 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const d6 = o6.engine.daHuong;
  const x6 = (d6.bac4Nhom || []).filter((x) => x.nhom === nhomCR);
  kiem('bậc 4 (dạng stt 20): nhóm kiểm vết sai 2 lần → chưa rõ (không bị loại); 1 nhóm giữ + nhóm đó → dừng hỏi ở bậc 4',
    x6.length === 1 && x6[0].ket === 'chuaRo' && x6[0].haCap === 'KIEM_VET_SAI' && !x6[0].canCu
      && d6.bac4Cach === 'CON_CHUA_RO' && d6.dungBac === 4 && (d6.nhomChuaRo || []).some((c) => c.nhom === nhomCR && c.haCap === 'KIEM_VET_SAI')
      && !(o6.results || []).some((r) => String(r.hs || '').length >= 6),
    JSON.stringify({ x6, c: d6.bac4Cach, d: d6.dungBac, cr: d6.nhomChuaRo, hs: (o6.results || []).map((r) => r.hs) }));

  // ≥ 2 nhóm giữ + 1 nhóm chưa rõ: lượt so chọn được một nhóm giữ, nhưng còn nhóm chưa rõ → DỪNG HỎI ở bậc 4 (cùng một luật chốt).
  const nhomG2 = uv.find((m) => m !== '2202' && m !== nhomCR);
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhomG2}`) return { ket: 'giu', trich: [tr(`bieu:${nhomG2}`), cauLoaiTru(goi.soatLoaiTru, `bieu:${nhomG2}`)].filter(Boolean), lyDo: 'x' };
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhomCR}`) return { ket: 'chuaRo', trich: [], thieu: THIEU, lyDo: 'x' };
    return goc(system, user, goi);
  };
  loiNhan.length = 0;
  const o7 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const d7 = o7.engine.daHuong;
  kiem('bậc 4: 2 nhóm giữ + 1 nhóm chưa rõ → lượt so chạy nhưng kết quả hạ thành dừng hỏi ở bậc 4, nêu nhóm chưa rõ',
    !!nhomG2 && loiNhan.some((l) => laSoBac4(l.system)) && d7.bac4Duong === 'SO_NHOM_GIU' && d7.bac4Cach === 'CON_CHUA_RO' && d7.dungBac === 4
      && /^bieu:\d{4}$/.test(d7.chonNghieng || '') && (d7.nhomChuaRo || []).some((c) => c.nhom === nhomCR && c.thieu === THIEU)
      && !(o7.results || []).some((r) => String(r.hs || '').length >= 6) && !(d7.vet || []).length,
    JSON.stringify({ g2: nhomG2, so: loiNhan.filter((l) => laSoBac4(l.system)).length, duong: d7.bac4Duong, c: d7.bac4Cach, d: d7.dungBac, n: d7.chonNghieng, cr: d7.nhomChuaRo, hs: (o7.results || []).map((r) => r.hs) }));

  // ── Lượt siết bậc 4 (dạng stt 14, đo 06/12): 1 nhóm giữ + 1 nhóm chưa rõ → đúng MỘT lượt siết, gói có cả hai nhóm ─────
  const laSiet = (system) => system.includes('LƯỢT SIẾT');
  const sietKB = (traSiet) => (system, user, goi) => {
    if (laSiet(system)) return traSiet(goi);
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === `bieu:${nhomCR}`) return { ket: 'chuaRo', trich: [], thieu: THIEU, lyDo: 'x' };
    return goc(system, user, goi);
  };
  // (i) lượt siết không loại được (giữ chưa rõ, dữ kiện thiếu về hàng) → một lượt, gói có cả 2 nhóm, vẫn dừng hỏi ở bậc 4
  const THIEU2 = 'Hàng có chứa hoạt chất dược hay không';
  kichBan = sietKB(() => ({ xetLai: [{ nhom: nhomCR, ket: 'chuaRo', trich: [], thieu: THIEU2, lyDo: 'x' }] }));
  loiNhan.length = 0;
  const s1 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const ds1 = s1.engine.daHuong;
  const lSiet = loiNhan.filter((l) => laSiet(l.system));
  const gSiet = lSiet.length ? docGoi(lSiet[0].user) : null;
  kiem('siết (i): 1 giữ + 1 chưa rõ → đúng một lượt siết, gói có cả nhóm giữ lẫn nhóm chưa rõ',
    lSiet.length === 1 && ['bieu:2202', `bieu:${nhomCR}`].every((id) => (gSiet?.luaChon || []).some((l) => l.id === id))
      && lSiet[0].user.includes('KẾT QUẢ SOÁT RIÊNG TRƯỚC') && lSiet[0].user.includes(THIEU),
    JSON.stringify({ n: lSiet.length, lc: (gSiet?.luaChon || []).map((l) => l.id) }));
  kiem('siết (i): còn chưa rõ → dừng hỏi ở bậc 4, dữ kiện thiếu lấy từ lượt siết, không mã',
    ds1.bac4Cach === 'CON_CHUA_RO' && ds1.dungBac === 4 && (ds1.nhomChuaRo || []).some((c) => c.nhom === nhomCR && c.thieu === THIEU2)
      && !(s1.results || []).some((r) => String(r.hs || '').length >= 6),
    JSON.stringify({ c: ds1.bac4Cach, cr: ds1.nhomChuaRo, siet: ds1.siet }));

  // (ii) lượt siết trả "loai" nhưng câu căn cứ không có trong gói / không nguyên văn → vẫn chưa rõ → dừng hỏi (đỏ nếu chốt)
  kichBan = sietKB(() => ({ xetLai: [{ nhom: nhomCR, ket: 'loai', trich: [{ id: `bieu:${nhomCR}`, cau: 'câu loại trừ bịa không có trong biểu' }, { id: 'chuong:99:cg:9', cau: 'id ngoài gói' }], lyDo: 'nhóm kia hợp hơn' }] }));
  const s2 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const ds2 = s2.engine.daHuong;
  kiem('siết (ii): "loai" không có câu luật nguyên văn trong gói → vẫn chưa rõ, dừng hỏi ở bậc 4, KHÔNG chốt',
    ds2.bac4Cach === 'CON_CHUA_RO' && ds2.dungBac === 4 && (ds2.siet?.ket || []).some((r) => r.nhom === nhomCR && r.ket === 'chuaRo' && r.haCap === 'CAN_CU_LOAI_KHONG_HOP_LE')
      && !(s2.results || []).some((r) => String(r.hs || '').length >= 6) && !(ds2.vet || []).length,
    JSON.stringify({ c: ds2.bac4Cach, d: ds2.dungBac, siet: ds2.siet, hs: (s2.results || []).map((r) => r.hs) }));

  // (iii) lượt siết lỗi / hết giờ → không chốt
  kichBan = sietKB(() => { throw new Error('timeout sau 85000ms'); });
  const s3 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const ds3 = s3.engine.daHuong;
  kiem('siết (iii): lượt siết lỗi/hết giờ → không chốt (không vết, không mã ≥ 6 số)',
    !(s3.results || []).some((r) => String(r.hs || '').length >= 6) && !(ds3.vet || []).length && ds3.ketCuc !== 'CHOT' && (ds3.dungBac === 4 || ds3.ketCuc === 'LOI') && !!ds3.siet?.loi,
    JSON.stringify({ k: ds3.ketCuc, d: ds3.dungBac, siet: ds3.siet, hs: (s3.results || []).map((r) => r.hs) }));

  // Lượt siết loại hợp lệ (câu nguyên văn có trong gói) → hết nhóm chưa rõ → nhóm giữ đi tiếp như MOT_NHOM_GIU
  kichBan = sietKB(() => ({ xetLai: [{ nhom: nhomCR, ket: 'loai', trich: [tr(`bieu:${nhomCR}`)], lyDo: 'Lời nhóm không bao nước uống pha sẵn.' }] }));
  const s4 = await classifyDaHuong({ tenHang: STEVIA }, {});
  const ds4 = s4.engine.daHuong;
  kiem('siết: "loai" qua cổng căn cứ → nhóm chưa rõ được loại, nhóm giữ đi tiếp xuống 6 số',
    ds4.bac4Cach === 'MOT_NHOM_GIU' && !(ds4.nhomChuaRo || []).length && (ds4.siet?.ket || []).some((r) => r.nhom === nhomCR && r.ket === 'loai' && r.canCu === `bieu:${nhomCR}`)
      && (ds4.vet || [])[0]?.chon === 'bieu:2202',
    JSON.stringify({ c: ds4.bac4Cach, cr: ds4.nhomChuaRo, siet: ds4.siet, vet: (ds4.vet || []).map((v) => v.chon) }));

  // Mỗi câu hỏi mang nguồn (bên dùng bỏ được cả lớp TEN_THI_TRUONG) và loại căn cứ.
  {
    const { cauHoiTuDuLieu } = require('../lib/engine-da-huong.js');
    const qTT = cauHoiTuDuLieu({ dong: [], hoiKhachA: { thucThe: 'Vòng bi', cauHoi: ['Ổ bi cầu hay ổ đũa côn?'], ungVien: ['bieu:8482'] }, bac4: true });
    const qLC = cauHoiTuDuLieu({ dong: ['bieu:8482'], bac4: true });
    kiem('câu hỏi: tên thị trường mang nguonLoai TEN_THI_TRUONG, căn cứ chỉ là dòng biểu ứng viên',
      qTT.length === 1 && qTT[0].nguonLoai === 'TEN_THI_TRUONG' && qTT[0].canCuLa === 'DONG_BIEU_UNG_VIEN', JSON.stringify(qTT));
    kiem('câu hỏi: mọi câu có nguonLoai + canCuLa', [...qLC, ...qTT].every((q) => q.nguonLoai && q.canCuLa), JSON.stringify(qLC));
  }

  // Câu hỏi khách của động cơ (đã khai ở data/luat/dau-noi.json › noiDungCauHoi.loi): câu nào cũng trỏ về ít nhất một id luật có chữ.
  const qAll = [o3, o5, o6, o7].flatMap((o) => o.nextAction?.questions || []);
  const khongCanCu = qAll.filter((q) => !(q.canCu || []).some((id) => chu(String(id)) != null));
  kiem('câu hỏi dừng bậc 4: mọi câu có canCu là id luật có chữ trong kho', qAll.length > 0 && khongCanCu.length === 0, JSON.stringify({ n: qAll.length, khong: khongCanCu.map((q) => [q.nguon, q.canCu]) }));
}

{
  // 0 nhóm giữ + một nhóm chưa đọc xong (lỗi/hết giờ) → KHÔNG dừng hỏi trên các nhóm còn lại; báo lỗi/quá giờ
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system) && goi.luaChon[0].id === 'bieu:2202') throw new Error('timeout sau 85000ms');
    if (goi && laSoatNhom(system)) return { ket: 'chuaRo', trich: [], thieu: 'x' };
    return goc(system, user, goi);
  };
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('bậc 4 tách nhóm: nhóm chưa đọc xong + 0 nhóm giữ → không giả làm dừng hỏi', o.engine.daHuong.ketCuc !== 'DUNG_4' && o.engine.daHuong.dungBac !== 4 && !(o.results || []).length, JSON.stringify({ st: o.status, k: o.engine.daHuong.ketCuc, d: o.engine.daHuong.dungBac }));
}

{
  // stt 2 / stt 6 (đo 06/12): nhóm đúng chưa đọc xong, một nhóm khác đã qua soát → QUÁ GIỜ, không đem so, không chọn nhóm giữ
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  let khac = null;
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system)) {
      const n = goi.luaChon[0].id;
      if (n !== 'bieu:2202' && !khac) khac = n;
      if (n === khac) throw new Error('timeout sau 90000ms');
    }
    return goc(system, user, goi);
  };
  loiNhan.length = 0;
  const o = await classifyDaHuong({ tenHang: STEVIA }, {});
  kiem('bậc 4: nhóm giữ + nhóm chưa đọc xong → quá giờ, không chọn nhóm giữ', o.engine.daHuong.ketCuc === 'LOI' && !(o.engine.daHuong.vet || []).length && !(o.results || []).length, JSON.stringify({ st: o.status, k: o.engine.daHuong.ketCuc, vet: o.engine.daHuong.vet }));
  kiem('bậc 4: nhóm chưa đọc xong không bị đem vào lượt so', !loiNhan.some((l) => laSoBac4(l.system)), String(loiNhan.filter((l) => laSoBac4(l.system)).length));
}
{
  // Chế độ nền: hạn chót dài, lượt da_huong không đếm vào ngắt mạch; đường API (không chế độ nền) giữ cách đếm cũ
  const goc = kichBanDoUong({ nhanh6: 'bieu:22029', doiChieu6: [], dich8: '22029950', doiChieu8: 'TU_LOAI' });
  const optsBat = [];
  const cu = llmTier.callLLMJson;
  llmTier.callLLMJson = async (system, user, op) => { optsBat.push(op || {}); return cu(system, user, op); };
  kichBan = goc;
  const truoc = process.env.CLASSIFY_BUDGET_MS;
  process.env.CLASSIFY_BUDGET_MS = '300000';
  await classifyDaHuong({ tenHang: STEVIA }, {});
  const apiDem = optsBat.filter((o) => !o.khongDemNgatMach).length;
  const apiTran = Math.max(...optsBat.map((o) => o.timeoutMs || 0));
  optsBat.length = 0;
  await classifyDaHuong({ tenHang: STEVIA }, { cheDoNen: true });
  const nenDem = optsBat.filter((o) => !o.khongDemNgatMach).length;
  const nenTran = Math.max(...optsBat.map((o) => o.timeoutMs || 0));
  optsBat.length = 0;
  process.env.HS_DA_HUONG_CHE_DO = 'nen';
  await classifyDaHuong({ tenHang: STEVIA }, {});
  const envDem = optsBat.filter((o) => !o.khongDemNgatMach).length;
  delete process.env.HS_DA_HUONG_CHE_DO;
  if (truoc === undefined) delete process.env.CLASSIFY_BUDGET_MS; else process.env.CLASSIFY_BUDGET_MS = truoc;
  llmTier.callLLMJson = cu;
  kiem('ngắt mạch chế độ nền: hạn 300 s, đường thường vẫn đếm lượt vào ngắt mạch', apiDem > 0, `apiDem=${apiDem}`);
  kiem('ngắt mạch chế độ nền: opts.cheDoNen → không lượt nào đếm vào ngắt mạch', nenDem === 0, `nenDem=${nenDem}`);
  kiem('ngắt mạch chế độ nền: HS_DA_HUONG_CHE_DO=nen → không lượt nào đếm', envDem === 0, `envDem=${envDem}`);
  kiem('trần một lượt: đường API ≤ 90 s; chế độ nền lấy ngân sách ca (> 90 s khi hạn 300 s)', apiTran > 0 && apiTran <= 90000 && nenTran > 90000, `api=${apiTran} nen=${nenTran}`);
}

// ── 2b'. G1 + G2 (đo 06/12, Haiku s25 stt 41): cổng căn cứ loại theo lớp câu; đích của câu loại trừ phải được soát ─────────
{
  const LT = require('../lib/tri-thuc/loai-tru');
  const truocDu = process.env.HS_GOI_BAC_DU;
  process.env.HS_GOI_BAC_DU = 'on';
  const D41 = 'Dây tết bện làm từ 3 tao dây filament nylon màu đen, mỗi tao gồm 274 sợi monofilament thẳng không xoắn có đường kính 0,2 mm';
  const idTrongGoi = (goi, ok) => {
    for (const b of goi?.soatLoaiTru || []) for (const id of Object.keys(b.cau || {})) if (chu(id) != null && ok(id)) return id;
    return null;
  };
  // Hình stt 41: 5609 giữ; 4601 bị loại bằng nhom:4601:ct:6 (gốc cạnh LOAI_SANG → 4602) kèm them 5607; nhóm khác loại bằng lời nhóm.
  // Trước G2: chốt ngay 5609 (MOT_NHOM_GIU) dù 5607 và 4602 chưa soát. Sau G2: 5607, 4602 vào soát; 5607 giữ → hai nhóm giữ, so riêng.
  const soatGoi = [];
  const kb41 = (giu5607 = true, chuoiThem = null) => (system, user, goi) => {
    if (!goi) return {};
    if (laSoatNhom(system)) {
      const n = goi.luaChon[0].id; const m = n.slice(5);
      soatGoi.push(m);
      if (m === '5609') return { ket: 'giu', trich: [tr('bieu:5609'), cauLoaiTru(goi.soatLoaiTru, 'bieu:5609')].filter(Boolean), lyDo: 'x' };
      if (m === '4601') return { ket: 'loai', trich: [tr('nhom:4601:ct:6')], them: ['5607'], lyDo: 'x' };
      if (m === '5607' && giu5607) return { ket: 'giu', trich: [tr('bieu:5607'), cauLoaiTru(goi.soatLoaiTru, 'bieu:5607')].filter(Boolean), lyDo: 'x' };
      if (chuoiThem && chuoiThem[m]) return { ket: 'loai', trich: [tr(n)], them: [chuoiThem[m]], lyDo: 'x' };
      return { ket: 'loai', trich: [tr(n)], lyDo: 'x' };
    }
    if (laSoBac4(system)) return { chon: null, dung: { dong: (goi.luaChon || []).map((l) => l.id), diemMoHo: [], thieu: 'x' } };
    return {};
  };
  kichBan = kb41();
  soatGoi.length = 0; loiNhan.length = 0;
  const g = await classifyDaHuong({ tenHang: D41 }, {});
  const dg = g.engine.daHuong;
  const uv41 = dg.ungVien || [];
  kiem('G2 (hình stt 41): đích của câu loại trừ (them 5607, đích dữ liệu 4602) được đưa vào soát dù đã có nhóm giữ',
    uv41.includes('5609') && uv41.includes('4601') && soatGoi.includes('5607') && soatGoi.includes('4602'),
    JSON.stringify({ uv: uv41, soat: soatGoi, b4: dg.bac4Nhom }));
  kiem('G2 (hình stt 41): không chốt 5609 khi 5607 chưa soát — 5607 giữ → so riêng hai nhóm giữ, không mã',
    dg.bac4Cach !== 'MOT_NHOM_GIU' && (dg.bac4Cach === 'SO_NHOM_GIU' || dg.dungBac === 4) && !(g.results || []).some((r) => String(r.hs || '').length >= 6),
    JSON.stringify({ c: dg.bac4Cach, d: dg.dungBac, hs: (g.results || []).map((r) => r.hs) }));
  kiem('G2: lượt loại 4601 ghi đích dữ liệu (4602) bên cạnh them', (dg.bac4Nhom || []).some((x) => x.nhom === '4601' && x.ket === 'loai' && (x.dich || []).includes('4602')), JSON.stringify(dg.bac4Nhom));

  // G2, hết trần vòng: đích nối đích (5607 → 5608 → 5810 → 5811) — đích cuối chưa soát → chưa rõ DICH_CHUA_SOAT → dừng hỏi, không chốt 5609
  kichBan = kb41(false, { 5607: '5608', 5608: '5810', 5810: '5811' });
  soatGoi.length = 0;
  const g2 = await classifyDaHuong({ tenHang: D41 }, {});
  const dg2 = g2.engine.daHuong;
  kiem('G2: hết trần vòng mà còn đích chưa soát → dừng hỏi ở bậc 4 (DICH_CHUA_SOAT), không chốt nhóm giữ',
    dg2.bac4Cach === 'CON_CHUA_RO' && dg2.dungBac === 4 && (dg2.nhomChuaRo || []).some((c) => c.haCap === 'DICH_CHUA_SOAT') && !(g2.results || []).some((r) => String(r.hs || '').length >= 6),
    JSON.stringify({ c: dg2.bac4Cach, d: dg2.dungBac, cr: dg2.nhomChuaRo, dcs: dg2.dichChuaSoat, soat: soatGoi }));

  // G1: căn cứ loại là câu dẫn "… không bao gồm:" (không phải gốc cạnh LOAI_SANG) → chưa rõ CAN_CU_KHONG_PHAI_LOAI_TRU;
  // căn cứ là câu thuộc lớp loại trừ của chính nhóm → loại đứng.
  let idDan = null; let idLoai = null;
  kichBan = (system, user, goi) => {
    if (goi && laSoatNhom(system)) {
      const m = goi.luaChon[0].id.slice(5);
      if (m === '5609') return { ket: 'giu', trich: [tr('bieu:5609'), cauLoaiTru(goi.soatLoaiTru, 'bieu:5609')].filter(Boolean), lyDo: 'x' };
      if (m === '5402') {
        idLoai = idTrongGoi(goi, (id) => LT.cauLoaiTruRa('5402').has(id) && !LT.dichLoaiTru(id).some((d) => /^bieu:\d{4}/.test(d)));
        return { ket: 'loai', trich: idLoai ? [tr(idLoai)] : [], lyDo: 'x' };
      }
      const lop = LT.cauLoaiTruRa(m);
      const id = idTrongGoi(goi, (x) => !lop.has(x) && x !== `bieu:${m}`);
      if (m === '4601') idDan = id;
      return id ? { ket: 'loai', trich: [tr(id)], lyDo: 'x' } : { ket: 'loai', trich: [tr(`bieu:${m}`)], lyDo: 'x' };
    }
    if (goi && laSoBac4(system)) return { chon: null, dung: { dong: [], diemMoHo: [], thieu: 'x' } };
    return {};
  };
  const g3 = await classifyDaHuong({ tenHang: D41 }, {});
  const b3 = g3.engine.daHuong.bac4Nhom || [];
  const x4601 = b3.find((x) => x.nhom === '4601');
  kiem('G1: loại bằng câu không thuộc lớp loại trừ của nhóm (câu dẫn / câu phạm vi) → chưa rõ CAN_CU_KHONG_PHAI_LOAI_TRU, không chốt',
    !!idDan && x4601?.ket === 'chuaRo' && x4601?.haCap === 'CAN_CU_KHONG_PHAI_LOAI_TRU' && g3.engine.daHuong.dungBac === 4 && !(g3.results || []).some((r) => String(r.hs || '').length >= 6),
    JSON.stringify({ idDan, x4601, c: g3.engine.daHuong.bac4Cach }));
  const x5402 = b3.find((x) => x.nhom === '5402');
  kiem('G1: loại bằng câu gốc cạnh LOAI_SANG của chính nhóm → loại đứng', !!idLoai && x5402?.ket === 'loai' && x5402?.canCu === idLoai, JSON.stringify({ idLoai, x5402 }));
  if (truocDu === undefined) delete process.env.HS_GOI_BAC_DU; else process.env.HS_GOI_BAC_DU = truocDu;
}

// ── 2c. Bậc 1 (ADR-0004): danh sách nhóm đem so xếp theo nguồn + hạng, không LLM tỉa ─────────────────────────────────────
{
  const { dsNhomUngVien, chonUngVien } = require('../lib/engine-da-huong.js');
  const A = new Map([['2106', { loai: 'CUM_CON', nguon: ['câu a'], dongBieu: true }], ['2804', { loai: 'CUM_CON', nguon: ['câu b'] }], ['1504', { loai: 'CUM_CON', nguon: ['câu c'], dongBieu: true }], ['4903', { loai: 'CUM_CON', nguon: ['câu d'], dongBieu: true }]]);
  const uv = chonUngVien(dsNhomUngVien(A, ['2106', '7007', '1701', '1806', '2202'], null));
  kiem('bậc 1: cả 5 nhóm tìm trước luôn được đem so', ['2106', '7007', '1701', '1806', '2202'].every((m) => uv.includes(m)), uv.join(' '));
  kiem('bậc 1: cụm con A nêu bằng lời dòng biểu xếp trước cụm con chỉ gặp ở hướng dẫn', uv.includes('1504') && !uv.includes('2804'), uv.join(' '));
  const A2 = new Map([['5808', { loai: 'CUM_CON', nguon: ['x'] }], ['8456', { loai: 'CUM_CON', nguon: ['y'] }], ['9506', { loai: 'CUM_CON', nguon: ['z'], dongBieu: true }]]);
  const uv2 = chonUngVien(dsNhomUngVien(A2, ['5407', '5911', '5903', '6005', '5514'], null));
  kiem('bậc 1: nhóm hạng 2 của tìm trước (5911) không bị tỉa mất', uv2.includes('5911') && uv2.length <= 6, uv2.join(' '));
  // Dạng stt 29 (đo 06/12): nhóm đúng 9102 đứng hạng 4 tìm trước; 3 câu / cụm con A nêu bằng lời dòng biểu không được chen trước
  // rồi đẩy nó khỏi trần (trước: 8517 8471 8524 8450 8523, mất 9102).
  const A4 = new Map([['8524', { loai: 'CUM_CON', nguon: ['a'], dongBieu: true }], ['8450', { loai: 'CUM_CON', nguon: ['b'], dongBieu: true }], ['8523', { loai: 'CUM_CON', nguon: ['c'], dongBieu: true }], ['8517', { loai: 'CUM_CON', nguon: ['d'], dongBieu: true }]]);
  const uv4 = chonUngVien(dsNhomUngVien(A4, ['8517', '8471', '8524', '9102', '8537'], null));
  kiem('bậc 1: nhóm hạng 4–5 tìm trước không bị nguồn A yếu hơn đẩy khỏi trần', uv4.includes('9102') && uv4.includes('8537') && uv4.length <= 6, uv4.join(' '));
  const A3 = new Map([['3926', { loai: 'THUC_THE', nguon: ['thực thể'] }]]);
  kiem('bậc 1: thực thể A đứng đầu', chonUngVien(dsNhomUngVien(A3, ['8471', '8473'], null))[0] === '3926');
}

// ── 2d. Ngắt mạch: bước da_huong có ngưỡng riêng (6), bước khác giữ 2; mạch theo (provider, bước) nên không chặn loop ───
{
  const lt = require('../lib/llm-tier.js');
  for (let i = 0; i < 5; i += 1) lt.ngatMachGhiTimeout('thu-ngat', 'da_huong');
  kiem('ngắt mạch: 5 timeout da_huong chưa mở mạch', !lt.ngatMachDangMo('thu-ngat', 'da_huong'));
  lt.ngatMachGhiTimeout('thu-ngat', 'da_huong');
  kiem('ngắt mạch: 6 timeout da_huong mới mở', !!lt.ngatMachDangMo('thu-ngat', 'da_huong'));
  kiem('ngắt mạch: mạch da_huong mở không chặn bước của loop', !lt.ngatMachDangMo('thu-ngat', 'classify'));
  lt.ngatMachGhiTimeout('thu-ngat', 'classify'); lt.ngatMachGhiTimeout('thu-ngat', 'classify');
  kiem('ngắt mạch: bước khác vẫn mở ở ngưỡng chung 2', !!lt.ngatMachDangMo('thu-ngat', 'classify'));
  lt.ngatMachGhiThanhCong('thu-ngat', 'da_huong'); lt.ngatMachGhiThanhCong('thu-ngat', 'classify');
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
