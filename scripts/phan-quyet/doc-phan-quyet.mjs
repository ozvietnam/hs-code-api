#!/usr/bin/env node
// Việc GPU (ADR-0043): AI đọc TỪNG phán quyết phân loại (CROSS / EBTI, đã làm sạch bởi lap-vao-doc.mjs) và tách thành bản ghi
// nhiều chiều: tên chung Anh/Việt, bản chất, chất liệu, cấu tạo, công dụng, cách dùng, nơi dùng, trạng thái; câu căn cứ và câu lý
// do NGUYÊN VĂN (cham-doc-phan-quyet.mjs kiểm từng câu có trong văn bản); phần SUY RA (đặc điểm quyết định, nhóm dễ nhầm, câu
// nên hỏi khách) gắn nhãn AI_CHUA_KIEM. Dữ liệu vào là văn bản công khai, không có dữ liệu khách.
// Môi trường: OZ_GPU_URL (gốc kiểu OpenAI, có /v1), OZ_GPU_MODEL, OZ_GPU_KEY (tuỳ), OZ_GPU_LUONG (mặc định 1), OZ_GPU_KET_QUA.
// Chạy lại được: bỏ qua id đã có trong tệp kết quả; ghi nối + fsync từng dòng; 429/503 chờ theo Retry-After (tối đa 30 phút/mục).
// Dùng: node scripts/phan-quyet/doc-phan-quyet.mjs --vao=<vao.jsonl> [--ket-qua-jsonl=<tệp>] [--gioi-han=n]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PHIEN_BAN_LOI_NHAC = 'doc-phan-quyet@1';
export const LOI_NHAC = `You read ONE customs tariff classification ruling (US CBP or EU BTI) and extract a structured record for a Vietnamese HS classification knowledge base.
Return ONLY one JSON object with exactly these keys:
{
 "tenChungEn": "generic English name of the goods (no brand, no model)",
 "tenChungVi": "the same generic name in Vietnamese, as a Vietnamese customs officer would write it",
 "banChat": "what the goods ARE, one Vietnamese sentence",
 "chatLieu": ["materials in Vietnamese, with share if stated"],
 "cauTao": "construction / components / form, Vietnamese",
 "kichThuoc": "dimensions, weight, capacity, power if stated, else empty string",
 "congDung": "function / purpose, Vietnamese",
 "cachDung": "how it is used, Vietnamese, empty string if not stated",
 "noiDung": "where/by whom it is used (household, industrial, medical...), Vietnamese",
 "trangThai": "one of: hoan-chinh | bo-phan | nguyen-lieu | bo-hang | chua-hoan-chinh | khac",
 "canCuNguyenVan": ["EXACT sentences copied from the ruling that quote legal texts: heading/subheading wording, GRI, section/chapter notes, explanatory notes"],
 "lyDoNguyenVan": ["EXACT sentences copied from the ruling that give the reasoning why this heading applies or why another heading is excluded"],
 "dacDiemQuyetDinh": ["Vietnamese: the characteristics that decided the classification"],
 "nhomDeNham": [{"ma4": "4-digit heading that could be confused", "viSao": "Vietnamese: why it is not that heading"}],
 "cauHoiNenHoi": ["Vietnamese questions a customs broker should ask the importer to confirm this classification"]
}
Rules: copy canCuNguyenVan and lyDoNguyenVan character-for-character from the ruling (they will be machine-checked); use [] when the ruling gives none. Never invent facts that are not in the ruling for the descriptive keys. Do not include person names, company names, addresses, model numbers or prices. Do not output the tariff code in any key.`;

export function thanYeuCau(model, dong) {
  return {
    model,
    temperature: 0.1,
    max_tokens: 1600,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: LOI_NHAC },
      { role: 'user', content: `SOURCE: ${dong.nguon}\nRULING TEXT:\n${String(dong.van).slice(0, 9000)}` },
    ],
  };
}

/** Bóc JSON từ trả lời (bỏ khối suy nghĩ <think>…</think> và rào ```json nếu có). */
export function bocJson(chu) {
  let s = String(chu || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const m = /```(?:json)?\s*([\s\S]*?)```/.exec(s); if (m) s = m[1];
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
async function goiMoHinh(dong, { url, model, key }) {
  let choMs = 0;
  for (let lan = 0; lan < 8; lan += 1) {
    let res;
    try {
      res = await fetch(`${url.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify(thanYeuCau(model, dong)),
        signal: AbortSignal.timeout(300000),
      });
    } catch (e) { await ngu(5000 * (lan + 1)); continue; }
    if ((res.status === 429 || res.status === 503) && choMs < 30 * 60000) {
      const sau = Number(res.headers.get('retry-after'));
      const ms = Number.isFinite(sau) && sau > 0 ? sau * 1000 : 30000;
      choMs += ms; await ngu(ms); lan -= 1; continue;
    }
    if (!res.ok) { if (lan >= 2) return { loi: `HTTP ${res.status}` }; await ngu(5000); continue; }
    const j = await res.json();
    const chu = j?.choices?.[0]?.message?.content || '';
    return { chu, dungLuong: j?.usage || null };
  }
  return { loi: 'het-lan-thu' };
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  const url = process.env.OZ_GPU_URL; const model = process.env.OZ_GPU_MODEL; const key = process.env.OZ_GPU_KEY || '';
  const tepRa = t['ket-qua-jsonl'] || process.env.OZ_GPU_KET_QUA;
  if (!t.vao || !url || !model || !tepRa) { console.error('Cần --vao, OZ_GPU_URL, OZ_GPU_MODEL và --ket-qua-jsonl hoặc OZ_GPU_KET_QUA'); process.exit(2); }
  const vao = fs.readFileSync(t.vao, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const daXong = new Set();
  if (fs.existsSync(tepRa)) for (const l of fs.readFileSync(tepRa, 'utf8').split('\n')) { try { const o = JSON.parse(l); if (o.id) daXong.add(o.id); } catch { /* dòng ghi dở */ } }
  const viec = vao.filter((d) => !daXong.has(d.id)).slice(0, Number(t['gioi-han'] || Infinity));
  const luong = Math.max(1, Number(process.env.OZ_GPU_LUONG || 1));
  const fd = fs.openSync(tepRa, 'a');
  let i = 0; let xong = 0;
  const tho = async () => {
    while (i < viec.length) {
      const d = viec[i]; i += 1;
      const bd = Date.now();
      const r = await goiMoHinh(d, { url, model, key });
      const banGhi = r.chu ? bocJson(r.chu) : null;
      const dong = { id: d.id, nguon: d.nguon, so: d.so, hs6: d.hs6, mo: model, loiNhac: PHIEN_BAN_LOI_NHAC, ms: Date.now() - bd, ...(banGhi ? { banGhi } : { loi: r.loi || 'khong-boc-duoc-json', tho: String(r.chu || '').slice(0, 400) }) };
      fs.writeSync(fd, JSON.stringify(dong) + '\n'); fs.fsyncSync(fd);
      xong += 1;
      if (xong - Math.floor(xong / 10) * 10 === 0) console.log(`${new Date().toISOString()} ${xong}/${viec.length}`);
    }
  };
  await Promise.all(Array.from({ length: luong }, tho));
  fs.closeSync(fd);
  console.log(`xong ${xong} mục (đã có trước ${daXong.size})`);
}
