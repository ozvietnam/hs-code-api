/**
 * Thuế suất ưu đãi đặc biệt theo từng FTA (#251) — từ data/bieu-thue/2026.04.05.
 *
 * VÌ SAO: cột `acfta` trong tax.json chỉ là 1/16 FTA; biểu gốc có đầy 27 mức
 * (ATIGA, RCEP A–F, CPTPP, EVFTA, AKFTA, VKFTA, AJCEP…). Câu khách hỏi thật:
 * "Hàng TQ nộp Form E hay C/O RCEP để thuế thấp nhất?" — trả sai là nộp thừa thuế.
 *
 * NGUỒN: `data/bieu-thue/2026.04.05/bieu-chinh.jsonl.gz` — 11.414 dòng 8 số
 * có đủ 16 FTA + RCEP 6 nhóm nước. Mỗi mức kèm `canCu {vanBan, hieuLuc}` —
 * nghị định biểu thuế ưu đãi của từng FTA (số hiệu + ngày hiệu lực), NGUYÊN VĂN.
 *
 * LUẬT (theo issue #251):
 *   - Không khẳng định hàng đạt quy tắc xuất xứ — ghi rõ điều kiện.
 *   - Giá trị '*' = không có ưu đãi. '(-CN)' = loại trừ nước. '/' nhiều mức = needsReview.
 *   - Chỉ trả mức tốt nhất khi chắc chắn (1 mức, không loại trừ nước xuất xứ).
 *   - Mọi mức kèm căn cứ nghị định (kiểm được qua sổ oz-wiki-plhq).
 *   - Qua ngày cuối của cột đang giữ (DEN_HET) thì đọc cột kế tiếp (cotSau); không có thì needsReview + noteVi nói rõ mức đó của thời gian nào.
 */
const fs = require('fs');
const path = require('path');
const { dataReadPath } = require('./data-paths');
const { mfnTemporaryOf, ngayVN } = require('./thue-tam-thoi');
// parseSegment cùng khuôn lib/acfta.js (không export từ đó — copy vào đây)
function parseSegment(text) {
  const m = String(text).trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:\(\s*-\s*([A-Z,\s]+)\))?$/);
  if (!m) return null;
  const rate = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(rate)) return null;
  return { rate, excludedCountries: m[2] ? m[2].split(',').map((c) => c.trim()).filter(Boolean) : [] };
}

// ── Định nghĩa FTA: key trong thue{} → metadata ──
const FTA_DEFS = {
  acfta:  { tenVi: 'ACFTA (ASEAN–Trung Quốc)',         co: 'E',        thanhVien: ['BN','KH','ID','LA','MY','MM','PH','SG','TH','VN','CN'], nd: '118/2022/NĐ-CP' },
  atiga:  { tenVi: 'ATIGA (ASEAN)',                     co: 'D',        thanhVien: ['BN','KH','ID','LA','MY','MM','PH','SG','TH','VN'],     nd: '126/2022/NĐ-CP' },
  // Cột RCEP A - F là sáu phụ lục nêu ở Điều 3 khoản 1, 129/2022/NĐ-CP: A ASEAN, B Ôt-xtrây-lia, C Trung Quốc, D Nhật Bản, E Hàn Quốc, F Niu Di-lân.
  rcepA:  { tenVi: 'RCEP nhóm A (ASEAN)',               co: 'RCEP',     thanhVien: ['BN','KH','ID','LA','MM','MY','PH','SG','TH'],             nd: '129/2022/NĐ-CP' },
  rcepB:  { tenVi: 'RCEP nhóm B (Úc)',                  co: 'RCEP',     thanhVien: ['AU'],                                                     nd: '129/2022/NĐ-CP' },
  rcepC:  { tenVi: 'RCEP nhóm C (Trung Quốc)',          co: 'RCEP',     thanhVien: ['CN'],                                                     nd: '129/2022/NĐ-CP' },
  rcepD:  { tenVi: 'RCEP nhóm D (Nhật Bản)',            co: 'RCEP',     thanhVien: ['JP'],                                                     nd: '129/2022/NĐ-CP' },
  rcepE:  { tenVi: 'RCEP nhóm E (Hàn Quốc)',            co: 'RCEP',     thanhVien: ['KR'],                                                     nd: '129/2022/NĐ-CP' },
  rcepF:  { tenVi: 'RCEP nhóm F (Niu Di-lân)',          co: 'RCEP',     thanhVien: ['NZ'],                                                     nd: '129/2022/NĐ-CP' },
  akfta:  { tenVi: 'AKFTA (ASEAN–Hàn Quốc)',            co: 'AK',       thanhVien: ['BN','KH','ID','LA','MY','MM','PH','SG','TH','VN','KR'], nd: '119/2022/NĐ-CP' },
  vkfta:  { tenVi: 'VKFTA (Việt Nam–Hàn Quốc)',         co: 'VK/KV',    thanhVien: ['VN','KR'],                                                nd: '125/2022/NĐ-CP' },
  ajcep:  { tenVi: 'AJCEP (ASEAN–Nhật Bản)',            co: 'AJ',       thanhVien: ['BN','KH','ID','LA','MY','MM','PH','SG','TH','VN','JP'], nd: '120/2022/NĐ-CP' },
  // Anh vào CPTPP theo 13/2025/NĐ-CP (điểm b khoản 7 Điều 5). UKVFTA đứng trước để khi bằng mức thì hàng Anh vẫn lấy mẫu EUR.1 như trước.
  ukvfta: { tenVi: 'UKVFTA (Việt Nam–Anh)',             co: 'EUR.1',    thanhVien: ['VN','GB'],                                                nd: '117/2022/NĐ-CP' },
  cptpp:  { tenVi: 'CPTPP',                              co: 'CPTPP',    thanhVien: ['AU','BN','CA','CL','GB','JP','MY','MX','NZ','PE','SG','VN'], nd: '115/2022/NĐ-CP' },
  evfta:  { tenVi: 'EVFTA (Việt Nam–EU)',               co: 'EUR.1',    thanhVien: ['VN','DE','FR','IT','NL','BE','LU','IE','DK','PL','CZ','SK','HU','SI','HR','RO','BG','EE','LV','LT','MT','CY','AT','FI','SE','GR','PT','ES'], nd: '116/2022/NĐ-CP' },
  aanzfta:{ tenVi: 'AANZFTA (ASEAN–Úc–NZ)',            co: 'AANZ',     thanhVien: ['AU','NZ','BN','KH','ID','LA','MY','MM','PH','SG','TH','VN'], nd: '121/2022/NĐ-CP' },
  aifta:  { tenVi: 'AIFTA (ASEAN–Ấn Độ)',              co: 'AI',       thanhVien: ['BN','KH','ID','LA','MY','MM','PH','SG','TH','VN','IN'], nd: '122/2022/NĐ-CP' },
  vcfta:  { tenVi: 'VCFTA (Việt Nam–Chi Lê)',          co: 'VC',       thanhVien: ['VN','CL'],                                                nd: '112/2022/NĐ-CP' },
  vjepa:  { tenVi: 'VJEPA (Việt Nam–Nhật Bản)',        co: 'VJ/JV',    thanhVien: ['VN','JP'],                                                nd: '124/2022/NĐ-CP' },
  vn_eaeu:{ tenVi: 'VN–EAEU',                           co: 'EAV',      thanhVien: ['VN','AM','BY','KZ','KG','RU'],                            nd: '113/2022/NĐ-CP' },
};

/**
 * Biểu chính 2026.04.05 chỉ giữ MỘT cột mức cho mỗi hiệp định. Đây là ngày cuối cột đó còn áp, đọc theo tiêu đề cột của từng sheet trong cot.json:
 * nghị định định mức theo từng năm thì cột đang giữ là năm 2026 (mặc định); AJCEP, VJEPA đổi cột ngày 01/4; ACFTA, AKFTA, AANZFTA một mức
 * cho cả giai đoạn 2022 - 2027. Qua ngày đó thì đọc cột kế tiếp ở cotSau(). Nạp biểu có cột năm mới thì sửa ở đây.
 */
const DEN_HET = { acfta: '2027-12-31', akfta: '2027-12-31', aanzfta: '2027-12-31', ajcep: '2027-03-31', vjepa: '2027-03-31' };
const DEN_HET_MAC_DINH = '2026-12-31';

/**
 * Trứng, đường, thuốc lá, muối (04.07, 17.01, 24.01, 25.01): mức của hiệp định chỉ áp trong lượng hạn ngạch thuế quan, theo khoản dưới đây của nghị định từng
 * hiệp định. RCEP, AKFTA, AIFTA có khoản tương tự nhưng mọi ô đều "*"; ô "Q" của VN-EAEU chưa ra số. ATIGA không có khoản này nên không gắn câu.
 */
const KHOAN_HAN_NGACH = { acfta: 'khoản 6 Điều 3', vkfta: 'khoản 6 Điều 3', ajcep: 'khoản 5 Điều 3', vjepa: 'khoản 5 Điều 3', vcfta: 'khoản 5 Điều 3', aanzfta: 'khoản 5 Điều 3', cptpp: 'khoản 4 Điều 5', evfta: 'khoản 2 Điều 5', ukvfta: 'khoản 2 Điều 5' };

// map key jsonl → key FTA_DEFS ('rcep@A' → 'rcepA')
const KEY_MAP = {};
for (const k of Object.keys(FTA_DEFS)) KEY_MAP[k.toLowerCase()] = k;
for (const x of 'ABCDEF') KEY_MAP['rcep@' + x] = 'rcep' + x;

let _bieu = null;
function bieuChinh() {
  if (_bieu) return _bieu;
  const zlib = require('zlib');
  const raw = zlib.gunzipSync(fs.readFileSync(dataReadPath('bieu-thue/2026.04.05/bieu-chinh.jsonl.gz')));
  const map = new Map();
  for (const line of raw.toString().trim().split('\n')) {
    try { const j = JSON.parse(line); if (j.ma && String(j.ma).length === 8) map.set(String(j.ma), j); } catch { /* bỏ */ }
  }
  _bieu = map;
  return _bieu;
}

/**
 * Cột kế tiếp của từng hiệp định, dựng từ cùng tệp biểu bằng scripts/bieu-thue/muc-2027.mjs: áp từ ngày nào tới ngày nào, mã nào chưa chắc (maLech),
 * và các ô khác cột đang giữ. Chưa có tệp, thiếu hiệp định hay mã chưa chắc thì mức vẫn mang cờ cần xem lại.
 */
let _sau = null;
function cotSau() {
  if (_sau) return _sau;
  _sau = { hiepDinh: {}, o: new Map() };
  try {
    const [dau, ...dong] = require('./bieu-thue').docJsonlGz(dataReadPath('bieu-thue/2026.04.05/fta-2027.jsonl.gz'));
    _sau = { hiepDinh: dau.hiepDinh, o: new Map(dong.map((d) => [d.ma, d.thue])) };
  } catch { /* chưa có tệp */ }
  return _sau;
}

/**
 * Mức thuế ưu đãi của MỘT FTA cho một nước xuất xứ.
 * @returns {null|{fta, tenVi, co, eligible:boolean|null, rate:number|null, noteVi, canCu}}
 */
function mucFta(key, def, giaTri, canCuGoc, origin) {
  // Ô ngày của căn cứ không phải ngày có thật (nguồn gõ sai) thì không đưa ra: xem canCuDuaRa của lib/bieu-thue.js.
  const canCu = require('./bieu-thue').canCuDuaRa(canCuGoc);
  let text = String(giaTri ?? '').trim();
  if (!text) return null;
  const code = String(origin || '').toUpperCase();

  if (text === '*') {
    return { fta: key, tenVi: def.tenVi, co: def.co, eligible: false, rate: null, noteVi: 'Không có ưu đãi ("*") — áp MFN.', canCu: canCu || null };
  }
  if (!def.thanhVien.includes(code)) {
    return { fta: key, tenVi: def.tenVi, co: def.co, eligible: false, rate: null, noteVi: `${code} không phải thành viên ${def.tenVi}.`, canCu: canCu || null };
  }

  // Ô CPTPP "4,5; M: 6,8": sau "M:" là mức của Mê-hi-cô, đứng trước là mức của mọi nước còn lại. Theo Điều 5 của 115/2022/NĐ-CP, trong năm 2026
  // Mê-hi-cô áp cột (V) (khoản 5), các nước khác áp cột (VI) (khoản 6, và 6a - 6d do 68/2023, 13/2025/NĐ-CP thêm); hai số trong ô trùng hai cột đó.
  const hai = key === 'cptpp' ? text.split(';') : [];
  if (hai.length === 2 && /^\s*M:/.test(hai[1])) text = (code === 'MX' ? hai[1].replace(/^\s*M:/, '') : hai[0]).trim();

  // parseSegment xử lý "5", "0 (-CN)", "0 (-CN)/0" — tái dùng acfta.js
  const parts = text.split('/');
  const segments = parts.map(parseSegment);
  if (segments.some((s) => s === null)) {
    return { fta: key, tenVi: def.tenVi, co: def.co, eligible: null, rate: null, noteVi: `Định dạng lạ ("${text}") — tra NĐ ${def.nd} trước khi khai.`, canCu: canCu || null, needsReview: true };
  }

  const excludedCountries = [...new Set(segments.flatMap((s) => s.excludedCountries))];
  const sameRate = segments.every((s) => s.rate === segments[0].rate);
  const sameExcl = segments.every((s) => s.excludedCountries.join(',') === segments[0].excludedCountries.join(','));
  const single = segments.length === 1 || (sameRate && sameExcl);

  if (!single) {
    const allEx = segments.every((s) => s.excludedCountries.includes(code));
    const noneEx = segments.every((s) => !s.excludedCountries.includes(code));
    if (noneEx && sameRate) {
      return { fta: key, tenVi: def.tenVi, co: def.co, eligible: true, rate: segments[0].rate, noteVi: `${def.tenVi} ${segments[0].rate}% khi có C/O ${def.co} hợp lệ.`, canCu: canCu || null };
    }
    if (allEx) {
      return { fta: key, tenVi: def.tenVi, co: def.co, eligible: false, rate: null, noteVi: `${code} bị loại trừ khỏi ${def.tenVi} ở mọi dòng con — áp MFN.`, canCu: canCu || null };
    }
    return { fta: key, tenVi: def.tenVi, co: def.co, eligible: null, rate: null, noteVi: `Nhiều mức ("${text}") — tra dòng 10 số trong NĐ ${def.nd}.`, canCu: canCu || null, needsReview: true };
  }

  if (excludedCountries.includes(code)) {
    return { fta: key, tenVi: def.tenVi, co: def.co, eligible: false, rate: null, noteVi: `${code} bị loại trừ ("${text}") — áp MFN.`, canCu: canCu || null };
  }
  return { fta: key, tenVi: def.tenVi, co: def.co, eligible: true, rate: segments[0].rate, noteVi: `${def.tenVi} ${segments[0].rate}% khi có C/O ${def.co} hợp lệ.`, canCu: canCu || null };
}

/**
 * Danh sách FTA áp dụng cho mã HS + nước xuất xứ.
 * @param {string} hsCode 8 số
 * @param {string} origin ISO-2 (CN, TH, KR, JP…)
 * @param {{now?:Date|string|number}} [opts]
 * @returns {{origin, ftaList: object[], totNhat: object|null, mfn, ghiChu}}
 */
function ftaChoXuatXu(hsCode, origin = 'CN', { now } = {}) {
  const hs = String(hsCode || '').replace(/\D/g, '').slice(0, 8);
  const code = String(origin || 'CN').toUpperCase();
  const row = bieuChinh().get(hs);
  if (!row) return null;

  const mfnRaw = String(row.thue?.mfn ?? '').trim();
  // MFN tạm thời có thời hạn đang áp hôm nay (xăng dầu 0% — lib/thue-tam-thoi.js) thay mức nền khi so FTA.
  let tam = null;
  try {
    tam = mfnTemporaryOf(hs, {
      baseRate: mfnRaw || null,
      ...(now !== undefined ? { now } : {}),
    })?.mfnTemporary || null;
  } catch { tam = null; }
  const mfnMatch = /^(\d+(?:[.,]\d+)?)(?:\s*$|\s*\()/.exec(mfnRaw);
  const mfnNen = mfnMatch ? Number(mfnMatch[1].replace(',', '.')) : null;
  const mfn = tam && Number.isFinite(Number(tam.rate)) ? Number(tam.rate) : mfnNen;
  const homNay = ngayVN(now);
  // Mã có hạn ngạch thuế quan là mã mà ô MFN ghi kèm mức ngoài hạn ngạch: "25 (NHN: 80)". 31 mã, trùng khít các dòng TRQ1, TRQ2 của Phụ lục II 115/2022/NĐ-CP.
  const coHanNgach = /\(\s*NHN\s*:/i.test(mfnRaw);
  const ftaList = [];
  for (const [jsonKey, defKey] of Object.entries(KEY_MAP)) {
    const def = FTA_DEFS[defKey];
    if (!def) continue;
    let giaTri = row.thue?.[jsonKey];
    let den = DEN_HET[defKey] || DEN_HET_MAC_DINH;
    const sau = homNay > den ? cotSau().hiepDinh[jsonKey] : null;
    if (sau && homNay >= sau.tu && !sau.maLech.includes(hs)) {
      giaTri = cotSau().o.get(hs)?.[jsonKey] ?? giaTri;
      den = sau.den;
    }
    if (giaTri == null || giaTri === '') continue;
    // canCu: RCEP 6 nhóm dùng chung key 'rcep' (không có rcep@A..F riêng) — map về đúng key gốc
    const canCuKey = jsonKey.startsWith('rcep@') ? 'rcep' : jsonKey;
    const canCu = row.canCu?.[canCuKey] || row.canCu?.[jsonKey] || null;
    const muc = mucFta(defKey, def, giaTri, canCu, code);
    if (muc?.eligible && homNay > den) {
      // Mức đang giữ là của cột đã qua: vẫn đưa ra, nhưng nói rõ, không để khách đọc thành mức của năm nay.
      muc.needsReview = true;
      muc.noteVi = `Mức ${muc.rate}\u0025 chỉ áp đến hết ${den.split('-').reverse().join('/')}. ${den >= '2027-12-31'
        ? 'Biểu đang giữ chưa có mức của thời gian sau đó: tra văn bản mới trước khi khai.'
        : `Từ sau ngày đó ${muc.canCu?.vanBan || def.nd} có cột mức riêng, biểu đang giữ chưa có: tra cột đó trước khi khai.`}`;
    }
    // Lộ trình cắt giảm mà mức năm sau lại cao hơn năm trước (7 mã mô tô của EVFTA, UKVFTA: 9,3 lên 20,4): đưa đúng chữ nghị định, kèm lời dặn đối chiếu.
    // Ô cũ nhiều mức ("27,2/9,3") thì so với mức thấp nhất: phần hàng đang hưởng mức đó là phần bị tăng.
    const truoc = giaTri === row.thue?.[jsonKey] ? [] : String(row.thue?.[jsonKey] ?? '').split('/').map((o) => mucFta(defKey, def, o, canCu, code)).filter((m) => m?.eligible).map((m) => m.rate);
    if (muc?.eligible && truoc.length && muc.rate > Math.min(...truoc)) {
      muc.needsReview = true;
      muc.noteVi += ` Mức này cao hơn mức của thời gian trước (${Math.min(...truoc)}\u0025), trái chiều lộ trình cắt giảm: đối chiếu với hải quan trước khi khai.`;
    }
    if (muc?.eligible && coHanNgach && KHOAN_HAN_NGACH[defKey]) {
      muc.needsReview = true;
      muc.noteVi += ` Mức này chỉ áp trong lượng hạn ngạch thuế quan${defKey === 'cptpp' ? ' CPTPP' : ''}; ngoài hạn ngạch áp mức ngoài hạn ngạch của biểu (${KHOAN_HAN_NGACH[defKey]}, ${def.nd}).`;
    }
    if (muc) ftaList.push(muc);
  }

  // Mức tốt nhất: chỉ khi eligible=true và rate != null; cùng mức thì lấy hiệp định có cột còn áp; cảnh báo khi cao hơn MFN
  const eligible = ftaList.filter((f) => f.eligible && f.rate != null);
  eligible.sort((a, b) => a.rate - b.rate || Boolean(a.needsReview) - Boolean(b.needsReview));
  const totNhat = eligible[0] || null;
  if (totNhat && mfn != null && totNhat.rate > mfn) {
    totNhat.higherThanMfn = true;
    totNhat.noteVi += ` ⚠️ Mức ${totNhat.rate}% CAO HƠN MFN ${mfn}% — nên khai MFN, không dùng C/O.`;
  }

  return {
    origin: code,
    hsCode: hs,
    mfn,
    ftaList,
    totNhat,
    ghiChu: 'Mức ưu đãi chỉ áp dụng khi hàng đáp ứng quy tắc xuất xứ và có C/O hợp lệ. Không khẳng định hàng đạt ROO — đó là điều kiện riêng của từng lô.',
    ...(tam ? { mfnTemporary: tam } : {}),
  };
}

module.exports = { ftaChoXuatXu, FTA_DEFS, mucFta };
