// lib/describe-noi-mau.js — chèn điều khách đã khai vào câu khai đã dựng xong, ngay trước đuôi "xuất xứ …; tình trạng" (#2956).
// Chỉ thêm: bỏ mẩu chèn ra thì còn đúng câu cũ từng chữ; điểm, bản khai, lời nhắc AI giữ nguyên. Chưa chắc câu đã có thì nối: lặp thừa vô hại hơn mất chữ.
const { fieldCatalog: { fields } } = require('./compliance-data');
const { SLOT, KHOA_VI, NHAN_RIENG, CJK } = require('./describe-attributes');
const { laThongSoRongNghia, buildTailParts, cauVuotDai } = require('./describe-compose');

// Khoá, hoặc chính nhãn tiếng Việt → nhãn. Chỉ nhận trường trong danh mục khai báo sẵn có; khoá lạ thì không nối. Tên, chất liệu, hiệu, model, công dụng có ô riêng.
const NHAN = new Map([...Object.entries(fields).map(([k, f]) => [k, f.labelVi]), ...Object.entries(KHOA_VI).map(([k, goc]) => [k, fields[goc]?.labelVi]), ...Object.entries(NHAN_RIENG)]
  .filter(([k, nhan]) => nhan && !SLOT[k]).flatMap(([k, nhan]) => [[nhan.toLowerCase(), nhan], [k, nhan]]));
const CUOI = [NHAN.get('dimensions'), NHAN.get('manufacturer')]; // kích thước, nhà sản xuất đứng sau thông số

const gon = (s) => s.toLowerCase().replace(/(\d) ?[x×*] ?(?=\d)/g, '$1x').replace(/(\d),(?=\d)/g, '$1.').replace(/(\d) (?=\p{L})/gu, '$1').replace(/, /g, '; ');

/** Mẩu "Nhãn: giá trị nguyên văn", xếp theo thứ tự nối; `bo`: nhãn của giá trị quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc mẩu thứ 13 trở đi. */
function mauKhach({ attributes: at, dimensions, manufacturer }) {
  const o = Array.isArray(at) ? at.map((a) => [a?.key, a?.valueVi ?? a?.value, a?.unit]) : Object.entries(at && typeof at === 'object' ? at : {});
  const [mau, bo] = [new Map(), []];
  for (const [khoa, giaTri, donVi] of [['dimensions', dimensions], ['manufacturer', manufacturer], ...o]) {
    const nhan = String(khoa).length <= 60 && (NHAN.get(khoa) || NHAN.get(String(khoa).toLowerCase()));
    if (!nhan || !['string', 'number'].includes(typeof giaTri)) continue;
    const chu = (typeof donVi === 'string' && !String(giaTri).includes(donVi) ? `${giaTri} ${donVi}` : String(giaTri)).trim();
    const cau = chu.toLowerCase().startsWith(`${nhan.toLowerCase()}:`) ? chu : `${nhan}: ${chu}`;
    if (mau.size >= 12 || chu.length > 120 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(chu) || CJK.test(chu)) bo.push(nhan);
    else if (!laThongSoRongNghia(chu)) mau.set(cau, { nhan, cau, hang: CUOI.indexOf(nhan), n: nhan.toLowerCase(), g: gon(chu) });
  }
  return { ds: [...mau.values()].sort((a, b) => a.hang - b.hang), bo };
}

/**
 * Câu đã có mẩu: giá trị đứng riêng giữa hai dấu ngăn, sau đúng nhãn đó hoặc trần (trần thì chỉ khi không có mẩu khác cùng giá trị);
 * kích thước thì cùng dãy số, không dính chữ số hai đầu.
 */
function daCo(cau, ds) {
  const doan = `; ${gon(cau).replace(/thông số: /g, '')}; `;
  const coDoan = ({ n, g }) => [`${n}: `, `${n} `, ...(ds.some((m) => m.n !== n && m.g === g) ? [] : [''])].some((dau) => doan.includes(`; ${dau}${g}; `));
  const coKichThuoc = ({ hang, g }) => hang === 0 && /^\d[\d.]*(?:x\d[\d.]*)+[a-z]*$/.test(g) && new RegExp(`${g.replace(/\./g, '\\.')}(?<![\\d.x].{${g.length}})(?!\\.?\\d|x\\d${/[a-z]$/.test(g) ? '|\\p{L}' : ''})`, 'u').test(doan);
  return new Set(ds.filter((m) => coDoan(m) || coKichThuoc(m)));
}

/** Kết quả của describeProductCu → cùng kết quả đó, câu và bản đầy đủ có thêm mẩu khách đưa trước đuôi (câu không còn đuôi thì ở cuối). Chỉ kiểm bản khai có sẵn (validateOnly) thì không nối. */
function noiDieuKhachKhai(kq, body) {
  const { customsDescription: cauCu, descriptionMeta: meta, compliance, declaration = {} } = kq.json || {};
  if (kq.status !== 200 || !cauCu || body.validateOnly) return kq;
  const duoi = `; ${buildTailParts(declaration).join('; ').replace(/\s+/g, ' ').trim()}`;
  const chen = (cau, them) => { const c = `; ${cau}`; const k = c.length - (c.endsWith(duoi) ? duoi.length : 0); return (c.slice(0, k) + them + c.slice(k)).slice(2); };
  const { ds, bo } = mauKhach(body);
  const duCu = meta.fullText || cauCu;
  const [coCau, coDu] = [daCo(cauCu, ds), daCo(duCu, ds)];
  const du = chen(duCu, ds.filter((m) => !coDu.has(m)).map((m) => `; ${m.cau}`).join(''));
  let them = '';
  for (const m of ds.filter((x) => !coCau.has(x))) {
    if (cauCu.length + them.length + 2 + m.cau.length <= meta.maxLength) them += `; ${m.cau}`;
    else bo.push(m.nhan);
  }
  const cau = chen(cauCu, them);
  const metaMoi = { ...meta, length: cau.length, fullLength: du.length, truncated: cau !== du, ...(cau === du ? {} : { fullText: du }) };
  const canhBao = bo.length ? [{ code: 'KHACH_KHAI_CHUA_VAO_CAU', field: 'customsDescription', severity: 'info',
    message: `Khách có khai nhưng câu ${meta.maxLength} ký tự chưa có đủ: ${[...new Set(bo)].join(', ')}. Đối chiếu bản đầy đủ trước khi khai.` }] : [];
  const baoCu = compliance.warnings.map((w) => (w.code === 'LENGTH_EXCEEDED' ? { ...w, message: cauVuotDai(metaMoi) } : w));
  return { ...kq, json: { ...kq.json, customsDescription: cau, compliance: { ...compliance, warnings: [...baoCu, ...canhBao] }, descriptionMeta: metaMoi } };
}

module.exports = { noiDieuKhachKhai };
