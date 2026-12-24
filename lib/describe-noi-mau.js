// lib/describe-noi-mau.js — chèn điều khách đã khai vào câu khai đã dựng xong, ngay trước đuôi "xuất xứ …; tình trạng" (#2956).
// Chỉ thêm: bỏ mẩu chèn ra thì còn đúng câu cũ từng chữ; bản khai, lời nhắc AI giữ nguyên. Trường đã vào câu thì thôi báo thiếu trường đó. Chưa chắc câu đã có thì nối: lặp thừa vô hại hơn mất chữ.
const { fieldCatalog: { fields }, getDeclarationFieldSpec } = require('./compliance-data');
const { mucTheoDiem } = require('./declaration-validator');
const { SLOT, KHOA_VI, NHAN_RIENG, CJK } = require('./describe-attributes');
const { laThongSoRongNghia, buildTailParts, cauVuotDai } = require('./describe-compose');

// Khoá, hoặc chính nhãn tiếng Việt → nhãn. Chỉ nhận trường trong danh mục khai báo sẵn có; khoá lạ thì không nối. Tên, chất liệu, hiệu, model, công dụng có ô riêng.
const NHAN = new Map([...Object.entries(fields).map(([k, f]) => [k, f.labelVi]), ...Object.entries(KHOA_VI).map(([k, goc]) => [k, fields[goc]?.labelVi]), ...Object.entries(NHAN_RIENG)]
  .filter(([k, nhan]) => nhan && !SLOT[k]).flatMap(([k, nhan]) => [[nhan.toLowerCase(), nhan], [k, nhan]]));
const CUOI = [NHAN.get('dimensions'), NHAN.get('manufacturer')]; // kích thước, nhà sản xuất đứng sau thông số
// Nhãn dùng được cho mọi mã. Nhãn khác của danh mục chỉ dùng khi danh mục ghi trường đó cho đúng mã hàng ("Chức năng IC", "Số cực").
const NHAN_CHUNG = [CUOI[0], ...Object.values(NHAN_RIENG).filter((nhan) => !Object.values(fields).some((f) => f.labelVi === nhan))];

const gon = (s) => s.toLowerCase().replace(/(\d) ?[x×*] ?(?=\d)/g, '$1x').replace(/(\d),(?=\d)/g, '$1.').replace(/(\d) (?=\p{L})/gu, '$1').replace(/, /g, '; ');

/** Mẩu "Nhãn: giá trị nguyên văn" có nhãn hợp mã hàng, xếp theo thứ tự nối; `bo`: nhãn của giá trị quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc mẩu thứ 13 trở đi. */
function mauKhach({ attributes: at, dimensions, manufacturer }, hsCode) {
  const hopMa = [...NHAN_CHUNG, ...['required', 'recommended'].flatMap((loai) => (getDeclarationFieldSpec(hsCode)?.[loai] || []).map((f) => f.labelVi))];
  const o = Array.isArray(at) ? at.map((a) => [a?.key, a?.valueVi ?? a?.value, a?.unit]) : Object.entries(at && typeof at === 'object' ? at : {});
  const [mau, bo] = [new Map(), []];
  for (const [khoa, giaTri, donVi] of [['dimensions', dimensions], ['manufacturer', manufacturer], ...o]) {
    const nhan = String(khoa).length <= 60 && (NHAN.get(khoa) || NHAN.get(String(khoa).toLowerCase()));
    if (!hopMa.includes(nhan) || !['string', 'number'].includes(typeof giaTri)) continue;
    const chu = (typeof donVi === 'string' && !String(giaTri).includes(donVi) && !String(giaTri).toLowerCase().endsWith(donVi.toLowerCase()) ? `${giaTri} ${donVi}` : String(giaTri)).trim();
    const cau = chu.toLowerCase().startsWith(`${nhan.toLowerCase()}:`) ? chu : `${nhan}: ${chu}`;
    if (mau.size >= 12 || chu.length > 120 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(chu) || CJK.test(chu)) bo.push(nhan);
    else if (!laThongSoRongNghia(cau)) mau.set(cau, { nhan, cau, hang: CUOI.indexOf(nhan), n: nhan.toLowerCase(), g: gon(chu) });
  }
  return { ds: [...mau.values()].sort((a, b) => a.hang - b.hang), bo };
}

/**
 * Mẩu câu chưa có. Đã có là: giá trị đứng riêng giữa hai dấu ngăn, sau đúng nhãn đó hoặc trần (trần thì chỉ khi không có mẩu khác cùng giá trị);
 * kích thước thì cùng dãy số, không dính chữ số hai đầu.
 */
function chuaCo(cau, ds) {
  const doan = `; ${gon(cau).replace(/thông số: /g, '')}; `;
  const coDoan = ({ n, g }) => [`${n}: `, `${n} `, ...(ds.some((m) => m.n !== n && m.g === g) ? [] : [''])].some((dau) => doan.includes(`; ${dau}${g}; `));
  const coKichThuoc = ({ hang, g }) => hang === 0 && /^\d[\d.]*(?:x\d[\d.]*)+[a-z]*$/.test(g) && new RegExp(`${g.replace(/\./g, '\\.')}(?<![\\d.x].{${g.length}})(?!\\.?\\d|x\\d${/[a-z]$/.test(g) ? '|\\p{L}' : ''})`, 'u').test(doan);
  return ds.filter((m) => !coDoan(m) && !coKichThuoc(m));
}

/** Trường có mẩu đã vào câu (`vao`) thì bỏ đúng dòng báo thiếu trường đó, trả lại đúng phần điểm dòng đó đã trừ; "thiếu thông số" chỉ bỏ khi mẩu là thông số thật. */
function boBaoThieu(c, vao) {
  const con = (ds) => ds.filter((truong) => !vao.some((m) => (truong === 'thongSoKyThuat' ? m.hang < 0 : m.nhan === fields[String(truong).split('.').pop()]?.labelVi)));
  const bo = c.warnings.filter((w) => /^(?:MISSING|RECOMMENDED)_/.test(w.code) && !con([w.field]).length).map((w) => w.code);
  if (!bo.length) return c;
  const [warnings, diemTru, missingRequired] = [c.warnings.filter((w) => !bo.includes(w.code)), c.diemTru.filter((d) => ![...bo, con(['thongSoKyThuat']).length || 'THIEU_THONG_SO_KY_THUAT'].includes(d.ma)), con(c.missingRequired)];
  const score = Math.max(0, diemTru.reduce((diem, d) => diem - d.diem, 100));
  // Đạt hay không: cùng luật với declaration-validator, vốn chấm trước khi có TRADEMARK_WATCH.
  const passesCustomsAudit = mucTheoDiem(score) !== 'REJECT' && !missingRequired.length && !warnings.some((w) => w.severity === 'error' && w.code !== 'TRADEMARK_WATCH');
  return { ...c, score, level: mucTheoDiem(score), missingRequired, missingRecommended: con(c.missingRecommended), chapterSpecificMissing: con(c.chapterSpecificMissing),
    chapterFields: c.chapterFields && { ...c.chapterFields, missing: con(c.chapterFields.missing) }, warnings, diemTru, passesCustomsAudit };
}

/** Kết quả của describeProductCu → cùng kết quả đó, câu và bản đầy đủ có thêm mẩu khách đưa trước đuôi (câu không còn đuôi thì ở cuối). Chỉ kiểm bản khai có sẵn (validateOnly) thì không nối. */
async function noiDieuKhachKhai(kq, body) {
  const { customsDescription: cauCu, descriptionMeta, compliance, declaration = {}, contextUsed } = kq.json || {};
  if (kq.status !== 200 || !cauCu || body.validateOnly) return kq;
  const { thieuTruong = [], banNhapCoGhiChu, fullText: duCu = cauCu, ...meta } = descriptionMeta;
  const duoi = `; ${buildTailParts(declaration).join('; ').replace(/\s+/g, ' ').trim()}`;
  const chen = (cau, ds) => { const c = `; ${cau}`; const k = c.length - (c.endsWith(duoi) ? duoi.length : 0); return (c.slice(0, k) + ds.map((m) => `; ${m.cau}`).join('') + c.slice(k)).slice(2); };
  const [{ ds, bo }, vao, thua] = [mauKhach(body, contextUsed?.hsCode), [], []];
  for (const m of chuaCo(cauCu, ds)) (chen(cauCu, [...vao, m]).length <= meta.maxLength ? vao : thua).push(m);
  const [cau, du] = [chen(cauCu, vao), chen(duCu, chuaCo(duCu, ds))];
  const thieu = thieuTruong.filter((t) => !vao.some((m) => m.nhan === t.labelVi));
  const ghiChu = vao.length && thieu.length ? (await import('./describe-missing-inline.mjs')).boTruongThieuVaoMoTa({ text: cau, missingRequired: thieu, gioiHan: 400 }).text : banNhapCoGhiChu;
  const metaMoi = { ...meta, length: cau.length, fullLength: du.length, truncated: cau !== du, ...(cau === du ? {} : { fullText: du }), ...(thieu.length ? { thieuTruong: thieu, banNhapCoGhiChu: ghiChu } : {}) };
  const bao = [thua.length && `Câu ${meta.maxLength} ký tự không đủ chỗ cho điều khách đã khai: ${thua.map((m) => m.cau).join('; ')}. Đối chiếu trước khi khai.`,
    bo.length && `Máy chưa nhận giá trị khách đã khai ở: ${[...new Set(bo)].join(', ')} (quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc từ mục thứ 13). Kiểm lại trước khi khai.`]
    .filter(Boolean).map((message) => ({ code: 'KHACH_KHAI_CHUA_VAO_CAU', field: 'customsDescription', severity: 'info', message }));
  const warnings = [...compliance.warnings.map((w) => (w.code === 'LENGTH_EXCEEDED' ? { ...w, message: cauVuotDai(metaMoi) } : w)), ...bao];
  return { ...kq, json: { ...kq.json, customsDescription: cau, compliance: boBaoThieu({ ...compliance, warnings }, vao), descriptionMeta: metaMoi } };
}

module.exports = { noiDieuKhachKhai };
