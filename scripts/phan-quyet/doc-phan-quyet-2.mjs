#!/usr/bin/env node
// Việc GPU "đọc phán quyết" bản 2 (lời nhắc doc-phan-quyet@2) — quy trình rút từ mũi khoan kim cương 18/12
// (docs/mui-khoan/phan-quyet-my.md). Hai lượt AI cho mỗi phán quyết, xen một bước tất định:
//   A. Đọc dữ kiện NGUYÊN TỬ theo khung trường của kho: {truong, giaTri, nguyenVan}; thành phần + thành phần tạo đặc trưng cơ bản;
//      lý do / GRI nguyên văn. ĐI TỪ LUẬT VIỆT NAM: lượt A nhận sẵn câu điều kiện các dòng 8 số Việt Nam dưới HS6 của phán quyết.
//   cầu (tất định, cau-luat-vn.mjs): dòng 8 số Việt Nam dưới HS6 + câu điều kiện; câu luật Việt Nam theo tên Việt và theo chất liệu.
//   B. Trả lời từng câu điều kiện Việt Nam bằng dữ kiện (dẫn số thứ tự dữ kiện), ra mã 8 số Việt Nam hoặc "thiếu dữ kiện";
//      nhóm dễ nhầm CHỈ chọn trong các câu luật Việt Nam của bước cầu.
// Môi trường và cách chạy lại giống doc-phan-quyet.mjs (OZ_GPU_URL, OZ_GPU_MODEL, OZ_GPU_KEY, OZ_GPU_LUONG, OZ_GPU_KET_QUA,
// OZ_GPU_MAX_TOKENS, OZ_GPU_TAT_NGHI; SIGTERM thoát 143 ngay, không ghi mục dở; chạy lại chỉ bỏ id đã có bản ghi).
// Dùng: node scripts/phan-quyet/doc-phan-quyet-2.mjs --vao=<vao.jsonl(.gz)> [--ket-qua-jsonl=<tệp>] [--gioi-han=n]
import fs from 'node:fs';
import { docJsonl, laTepChinh, soDuong, ganDungNgay } from './chung-doc.mjs';
import { bocJson, diemCuoi, goiMoHinh } from './doc-phan-quyet.mjs';
import { cauSangLuatVN, cauLuatVietNam, dongVietNam } from './cau-luat-vn.mjs';
import { hauKiem } from './hau-kiem.mjs';
import { locDuKienLuotA } from './danh-gia-tai-san.mjs';

export const PHIEN_BAN_LOI_NHAC_2 = 'doc-phan-quyet@2';
// Khung trường: theo data/attribute-frames.json (truongBuoc12) + trường khai báo TT 39.
export const TRUONG = ['tenHang', 'banChat', 'chatLieu', 'thanhPhan', 'cauTao', 'nguyenLyHoatDong', 'chucNangChinh', 'cachDung', 'noiDung',
  'kichThuoc', 'congSuatDienAp', 'trangThai', 'dongGoi', 'khac'];

export const LOI_NHAC_A = `You read ONE customs classification ruling (US CBP or EU BTI). Extract ATOMIC FACTS about the goods, each with the exact supporting text.
Return ONLY one JSON object:
{
 "tenChungEn": "generic English name (no brand/model)",
 "tenChungVi": "generic Vietnamese name as a Vietnamese customs officer writes it",
 "chatLieuChinhVi": ["main materials in Vietnamese, e.g. \\"cao su lưu hoá\\", \\"plastic\\", \\"silicone\\""],
 "duKien": [{"truong": "one of ${TRUONG.join(' | ')}", "giaTri": "the fact in Vietnamese", "nguyenVan": "EXACT text copied from the ruling that states it"}],
 "thanhPhan": [{"ten": "component in Vietnamese", "vatLieu": "material in Vietnamese", "nguyenVan": "EXACT text"}],
 "thanhPhanDacTrung": "component giving the essential character if the ruling says so, else empty string",
 "lyDoNguyenVan": ["EXACT sentences of the ruling's reasoning (GRI, essential character, exclusions)"],
 "gir": ["GRI numbers the ruling cites, e.g. \\"1\\", \\"3(b)\\", \\"6\\""]
}
Rules: one fact per item (material, dimension, power, function, use, component...). nguyenVan must be copied character-for-character from the ruling (machine-checked). Do not invent facts. No person/company names, addresses, model numbers, prices. Do not output the tariff code.`;

export const LOI_NHAC_B = `You classify goods into the VIETNAMESE 8-digit tariff line under a given 6-digit subheading, using ONLY numbered facts read from a foreign ruling.
Input: FACTS (numbered), VIETNAMESE LINES (code, text, condition questions), VIETNAMESE LEGAL SENTENCES (id, text, heading).
Return ONLY one JSON object:
{
 "traLoi": [{"ma": "8-digit line", "cauHoi": "the condition question", "traLoi": "co | khong | chua-ro", "duKien": [fact numbers used]}],
 "maVN": "chosen 8-digit Vietnamese line, or empty string if facts are insufficient",
 "thieuDuKien": ["Vietnamese: which fact is missing to decide, if any"],
 "nhomDeNham": [{"cauLuatId": "id of a VIETNAMESE LEGAL SENTENCE about ANOTHER heading", "viSao": "Vietnamese: why the goods do not fall there, citing fact numbers"}]
}
Rules: answer "co"/"khong" only when a fact supports it and list those fact numbers; otherwise "chua-ro". maVN must be one of the given lines. nhomDeNham may only use ids from the given legal sentences that belong to another heading.`;

const mang = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const chuoi = (x) => (typeof x === 'string' ? x : x == null ? '' : String(x));
// Lời nhắc ghi "Vietnamese: …" để chỉ ngôn ngữ; mô hình đôi khi chép luôn tiền tố vào câu trả lời (lô 1 GPU): bỏ tiền tố đó.
const boTienToNgonNgu = (x) => chuoi(x).replace(/^\s*(?:Vietnamese|Tiếng Việt|Vietnamese language)\s*[:：]\s*/i, '');
/** Ghép các dòng theo thứ tự tới ngân sách ký tự; đụng trần thì DỪNG (không nhảy cóc), ghi số dòng còn lại. */
export function catKhoi(dong, ngan) {
  const ra = []; let dai = 0; let i = 0;
  for (; i < dong.length; i += 1) { const d = dong[i]; if (dai + d.length + 1 > ngan) break; ra.push(d); dai += d.length + 1; }
  const bo = dong.length - i;
  return ra.join('\n') + (bo ? `\n(… ${bo} dòng nữa không đưa vào vì quá dài)` : '');
}
// Câu điều kiện có chú dẫn cuối "? [mô tả: …]" / "? [định nghĩa: …]": bỏ chú dẫn, giữ câu hỏi (cắt tại "? [" đầu tiên, tuyến tính).
const boChuDan = (c) => { const i = c.indexOf('? ['); return i >= 0 ? c.slice(0, i + 1) : c; };
/**
 * Khối dòng VN GIỮ NGUYÊN CÂY cha–con: thử theo 3 bậc — đủ câu điều kiện kèm chú dẫn → câu điều kiện bỏ chú dẫn → chỉ mã/tên.
 * Lấy bậc đầu tiên vừa trần; bậc cuối vẫn quá trần mới cắt (dừng hẳn, không nhảy cóc). Trả { chu, bac }.
 */
export function datDongVN(dongVN, ngan) {
  const ds = mang(dongVN);
  const dong = (bac) => ds.map((d) => {
    const dk = bac === 2 ? [] : mang(d.dieuKien).map((c) => (bac === 1 ? boChuDan(chuoi(c)) : chuoi(c)));
    return `${d.ma || `[${d.tieuDe}]`} ${d.chu}${dk.length ? `\n   ? ${dk.join('\n   ? ')}` : ''}`;
  });
  for (const bac of [0, 1, 2]) {
    const l = dong(bac); const dai = l.reduce((a, x) => a + x.length + 1, 0);
    if (dai <= ngan || bac === 2) return { chu: catKhoi(l, ngan), bac };
  }
  return { chu: '', bac: 2 };
}
/** Chuẩn hoá kết quả lượt A: mọi trường mảng phải là mảng, mọi trường chữ phải là chữ. */
export function chuanDocA(a) {
  if (!a || typeof a !== 'object') return null;
  return {
    tenChungEn: chuoi(a.tenChungEn), tenChungVi: chuoi(a.tenChungVi), chatLieuChinhVi: mang(a.chatLieuChinhVi).map(chuoi).filter(Boolean),
    duKien: mang(a.duKien).filter((d) => d && typeof d === 'object').map((d) => ({ truong: chuoi(d.truong), giaTri: chuoi(d.giaTri), nguyenVan: chuoi(d.nguyenVan) })),
    thanhPhan: mang(a.thanhPhan).filter((d) => d && typeof d === 'object').map((d) => ({ ten: chuoi(d.ten), vatLieu: chuoi(d.vatLieu), nguyenVan: chuoi(d.nguyenVan) })),
    thanhPhanDacTrung: chuoi(a.thanhPhanDacTrung), lyDoNguyenVan: mang(a.lyDoNguyenVan).map(chuoi).filter(Boolean), gir: mang(a.gir).map(chuoi).filter(Boolean),
  };
}

const yeuCau = (model, he, nguoi, { maxTokens, tatNghi }) => ({
  model, temperature: 0.1, max_tokens: maxTokens, ...(tatNghi ? { reasoning_effort: 'none' } : {}),
  response_format: { type: 'json_object' },
  messages: [{ role: 'system', content: he }, { role: 'user', content: nguoi }],
});

/**
 * Lượt A ĐI TỪ LUẬT VIỆT NAM (CEO 18/12): HS6 của phán quyết đã biết trước khi đọc, nên đưa sẵn các dòng 8 số Việt Nam và câu
 * điều kiện của chúng; AI phải tìm trong phán quyết đúng những dữ kiện trả lời được các câu đó (và ghi rõ câu nào không có dữ kiện).
 */
export function thanA(model, dong, tc, dongVN = null) {
  const ds = datDongVN(dongVN, 6000).chu;
  const vn = ds ? `\nVIETNAMESE TARIFF CONDITIONS under this subheading (find facts in the ruling that answer them; quote them in duKien):\n${ds}` : '';
  return yeuCau(model, LOI_NHAC_A, `SOURCE: ${dong.nguon}${vn}\nRULING TEXT:\n${String(dong.van).slice(0, 9000)}`, tc);
}

/** Bước cầu tất định: dòng VN + câu luật theo tên Việt và theo từng chất liệu chính (gộp, bỏ trùng). */
export function lapCau(hs6, docA, dongTruoc = null) {
  // dongTruoc: các dòng VN đã lấy trước lượt A — dùng lại, không gọi dongVietNam lần hai cho cùng văn bản.
  const cau = dongTruoc
    ? { hs6: String(hs6), dongVN: dongTruoc, cauLuat: docA?.tenChungVi ? cauLuatVietNam(docA.tenChungVi, String(hs6).slice(0, 4)) : [] }
    : cauSangLuatVN({ hs6, ten: docA?.tenChungVi || '' });
  const daCo = new Set(cau.cauLuat.map((c) => c.id));
  for (const vl of mang(docA?.chatLieuChinhVi).slice(0, 3)) {
    for (const c of cauLuatVietNam(vl, String(hs6).slice(0, 4), { gioiHan: 6 })) if (!daCo.has(c.id)) { daCo.add(c.id); cau.cauLuat.push(c); }
  }
  return cau;
}

export function thanB(model, docA, cau, tc) {
  const duKien = catKhoi(mang(docA?.duKien).map((d, i) => `${i + 1}. [${d.truong}] ${d.giaTri}`), 3000);
  const thanhPhan = catKhoi(mang(docA?.thanhPhan).map((c) => `- ${c.ten}: ${c.vatLieu}`), 1000);
  const dong = datDongVN(cau.dongVN, 8000).chu;
  const luat = catKhoi(cau.cauLuat.map((c) => `${c.id} (nhóm ${c.nhom || '?'}${c.khac ? ', NHÓM KHÁC' : ''}): ${c.cau}`), 3000);
  return yeuCau(model, LOI_NHAC_B, `SUBHEADING: ${cau.hs6}\nFACTS:\n${duKien}\nCOMPONENTS:\n${thanhPhan}\nESSENTIAL CHARACTER: ${chuoi(docA?.thanhPhanDacTrung).slice(0, 300)}\nVIETNAMESE LINES:\n${dong}\nVIETNAMESE LEGAL SENTENCES:\n${luat}`, tc);
}

/** Chuẩn hoá kết quả lượt B; mâu thuẫn L6 (đã chọn mã mà vẫn ghi thiếu dữ kiện) được gắn canSoat. */
export function chuanDocB(b) {
  if (!b || typeof b !== 'object') return null;
  const ra = {
    traLoi: mang(b.traLoi).filter((t) => t && typeof t === 'object').map((t) => ({ ma: chuoi(t.ma), cauHoi: chuoi(t.cauHoi), traLoi: chuoi(t.traLoi), duKien: mang(t.duKien).map(Number).filter(Number.isInteger) })),
    maVN: chuoi(b.maVN).replace(/\D/g, ''),
    thieuDuKien: mang(b.thieuDuKien).map(boTienToNgonNgu).filter(Boolean),
    nhomDeNham: mang(b.nhomDeNham).filter((n) => n && typeof n === 'object').map((n) => ({ cauLuatId: chuoi(n.cauLuatId), viSao: boTienToNgonNgu(n.viSao) })),
  };
  if (ra.maVN && ra.thieuDuKien.length) ra.canSoat = 'maVN-va-thieuDuKien';
  return ra;
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  const url = process.env.OZ_GPU_URL; const model = process.env.OZ_GPU_MODEL; const key = process.env.OZ_GPU_KEY || '';
  const tepRa = t['ket-qua-jsonl'] || process.env.OZ_GPU_KET_QUA;
  if (!t.vao || !url || !model || !tepRa) { console.error('Cần --vao, OZ_GPU_URL, OZ_GPU_MODEL và --ket-qua-jsonl hoặc OZ_GPU_KET_QUA'); process.exit(2); }
  let gioiHan; let luong; let maxTokens;
  try {
    gioiHan = soDuong(t['gioi-han'], '--gioi-han', Infinity);
    luong = soDuong(process.env.OZ_GPU_LUONG ?? process.env.OZ_GPU_CONCURRENCY, 'OZ_GPU_LUONG', 1);
    maxTokens = soDuong(t['max-tokens'] ?? process.env.OZ_GPU_MAX_TOKENS, '--max-tokens', 4096);
  } catch (e) { console.error(e.message); process.exit(2); }
  const tc = { maxTokens, tatNghi: !/^(0|off|false|no)$/i.test(String(process.env.OZ_GPU_TAT_NGHI ?? '1')) };
  void diemCuoi;
  const vao = docJsonl(t.vao);
  const daXong = new Set(fs.existsSync(tepRa) ? docJsonl(tepRa).filter((o) => o.id && o.banGhi).map((o) => o.id) : []);
  const viec = vao.filter((d) => !daXong.has(d.id)).slice(0, gioiHan);
  const fd = fs.openSync(tepRa, 'a');
  let i = 0; let xong = 0;
  ganDungNgay(fd, () => i - xong);
  const tho = async () => {
    while (i < viec.length) {
      const d = viec[i]; i += 1;
      const bd = Date.now();
      const dongTruoc = dongVietNam(d.hs6); // tất định, trước khi đọc: đi từ luật Việt Nam
      const rA = await goiMoHinh(d, { url, model, key, than: thanA(model, d, tc, dongTruoc) });
      const docA = chuanDocA(rA.chu ? bocJson(rA.chu) : null);
      let dongRa;
      if (!docA) dongRa = { loi: rA.loi || 'A:khong-boc-duoc-json', tho: String(rA.chu || '').slice(0, 300) };
      else {
        const loA = locDuKienLuotA(docA, d.van, { minDuKien: 1 });
        const docASach = loA.docA;
        const cau = lapCau(d.hs6, docASach, dongTruoc);
        const coDong8 = cau.dongVN.some((x) => x.ma);
        // Không có dòng 8 số VN hoặc Lượt A không còn dữ kiện nguyên văn sạch → bỏ Lượt B để không đốt GPU cho dữ kiện ảo.
        const duDieuKienB = coDong8 && loA.dat;
        const lyDoBo = !coDong8 ? 'HS6 không có dòng 8 số trong biểu Việt Nam' : 'Lượt A không trích được dữ kiện nguyên văn sạch để vào lượt B';
        const goiB = () => goiMoHinh(d, { url, model, key, than: thanB(model, docASach, cau, tc) });
        let rB = duDieuKienB ? await goiB() : { chu: JSON.stringify({ traLoi: [], maVN: '', thieuDuKien: [lyDoBo], nhomDeNham: [] }) };
        let docB = chuanDocB(rB.chu ? bocJson(rB.chu) : null);
        if (!docB && duDieuKienB) { rB = await goiB(); docB = chuanDocB(rB.chu ? bocJson(rB.chu) : null); } // JSON hỏng: gọi lại lượt B đúng một lần
        dongRa = docB
          ? { banGhi: hauKiem({ ...docASach, ...docB, cau: { dongVN: cau.dongVN.filter((x) => x.ma).map((x) => x.ma), cauLuat: cau.cauLuat.map((c) => ({ id: c.id, nhom: c.nhom, khac: c.khac })) } }) }
          : { loi: rB.loi || 'B:khong-boc-duoc-json', docA: docASach, tho: String(rB.chu || '').slice(0, 300) };
      }
      fs.writeSync(fd, JSON.stringify({ id: d.id, nguon: d.nguon, so: d.so, hs6: d.hs6, mo: model, loiNhac: PHIEN_BAN_LOI_NHAC_2, ms: Date.now() - bd, ...dongRa }) + '\n');
      fs.fsyncSync(fd);
      xong += 1;
      if (xong - Math.floor(xong / 10) * 10 === 0) console.log(`${new Date().toISOString()} ${xong}/${viec.length}`);
    }
  };
  await Promise.all(Array.from({ length: luong }, tho));
  fs.closeSync(fd);
  console.log(`xong ${xong} mục (đã có trước ${daXong.size})`);
  process.exit(0);
}
