// lib/describe-noi-mau.js — chèn điều khách đã khai vào câu khai máy vừa ghép, ngay trước đuôi "xuất xứ …; tình trạng" (#2956).
// Chỉ thêm: bỏ mẩu chèn ra thì còn đúng câu máy ghép từng chữ. Điểm và cảnh báo thiếu do declaration-validator chấm trên câu đã chèn, ở đây không cộng trừ. Chưa chắc câu đã có thì chèn: lặp thừa vô hại hơn mất chữ.
const { fieldCatalog: { fields }, getDeclarationFieldSpec } = require('./compliance-data');
const { SLOT, KHOA_VI, NHAN_RIENG, CJK } = require('./describe-attributes');
const { laThongSoRongNghia, buildTailParts } = require('./describe-compose');
const { fold, phatHienTruong, coThongSoTrongChu } = require('./truong-dac-thu');

// Khoá, chính nhãn tiếng Việt, hoặc nhãn viết liền không dấu (mauSac, dungTich) → nhãn trong danh mục khai báo sẵn có. Tên, chất liệu, hiệu, model, công dụng có ô riêng.
const lien = (khoa) => fold(khoa).replace(/[^a-z0-9]/g, '');
const NHAN = new Map([...Object.entries(fields).map(([k, f]) => [k, f.labelVi]), ...Object.entries(KHOA_VI).map(([k, goc]) => [k, fields[goc]?.labelVi]), ...Object.entries(NHAN_RIENG)]
  .filter(([k, nhan]) => nhan && !SLOT[k]).flatMap(([k, nhan]) => [[lien(nhan), nhan], [lien(k), nhan]]));
const CUOI = [NHAN.get('dimensions'), NHAN.get('manufacturer')]; // kích thước, nhà sản xuất đứng sau thông số
// Nhãn dùng cho mọi mã: kích thước, đại lượng đo chung, nhãn riêng nằm ngoài danh mục. Nhãn khác ("Chức năng IC", "Số cực") chỉ dùng khi danh mục ghi trường đó cho đúng mã hàng.
const NHAN_CHUNG = [...['dimensions', 'power', 'voltage', 'voltagePrimary', 'currentRating', 'frequency', 'volumeMl', 'flowRate', 'pressureRating', 'thickness', 'color'].map((k) => fields[k].labelVi),
  ...Object.values(NHAN_RIENG).filter((nhan) => !Object.values(fields).some((f) => f.labelVi === nhan))];
// Trường mà danh mục gợi ý trả lời "không" ("có/không SIM", "không dùng điện"): "không" là câu trả lời thật.
const CO_KHONG = Object.values(fields).filter((f) => /không/.test(f.ecusHint)).map((f) => f.labelVi);

const gon = (s) => s.toLowerCase().replace(/(\d) ?[x×*] ?(?=\d)/g, '$1x').replace(/(\d),(?=\d)/g, '$1.').replace(/(\d) (?=\p{L})/gu, '$1').replace(/, /g, '; ');
const tachTu = (s) => ` ${gon(s).replace(/[^\p{L}\p{N}.]+/gu, ' ').trim()} `;

/** `ds`: mẩu "Nhãn: giá trị nguyên văn", trường bắt buộc đang thiếu đứng trước, rồi thông số, kích thước, nhà sản xuất. `bo`: nhãn của giá trị khách khai mà không thành mẩu, câu cũng chưa có. */
function mauKhach({ attributes: at, dimensions, manufacturer }, hsCode, cauMay, thieu) {
  const hopMa = [...NHAN_CHUNG, ...['required', 'recommended'].flatMap((loai) => (getDeclarationFieldSpec(hsCode)?.[loai] || []).map((f) => f.labelVi))];
  const o = Array.isArray(at) ? at.map((a) => [a?.key, a?.valueVi ?? a?.value, a?.unit]) : Object.entries(at && typeof at === 'object' ? at : {});
  const [mau, bo, coSan] = [new Map(), new Set(), tachTu(cauMay)];
  for (const [khoa, giaTri, donVi] of [['dimensions', dimensions], ['manufacturer', manufacturer], ...o]) {
    if (giaTri == null || SLOT[khoa]) continue;
    const nhan = (String(khoa).length <= 60 && NHAN.get(lien(khoa))) || 'trường ngoài danh mục';
    const chu = (typeof donVi === 'string' && !String(giaTri).includes(donVi) && !String(giaTri).toLowerCase().endsWith(donVi.toLowerCase()) ? `${giaTri} ${donVi}` : String(giaTri)).trim();
    const cau = chu.toLowerCase().startsWith(`${nhan.toLowerCase()}:`) ? chu : `${nhan}: ${chu}`;
    const traLoiKhong = CO_KHONG.includes(nhan) && /^không(?: có)?$/i.test(chu);
    if (chu.length <= 120 && laThongSoRongNghia(cau) && !traLoiKhong) continue; // quá 120 ký tự thì đằng nào cũng không vào câu, khỏi dò
    if (hopMa.includes(nhan) && ['string', 'number'].includes(typeof giaTri) && mau.size < 12 && chu.length <= 120 && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(chu) && !CJK.test(chu)) {
      // Bộ chấm nhận nhiều trường chỉ vì thấy nhãn ("Lưu lượng"), nên nhãn máy ghi chỉ đi kèm khi khách có cho số hoặc câu trả lời thật.
      mau.set(cau, { nhan, cau, hang: CUOI.indexOf(nhan), n: nhan.toLowerCase(), g: gon(chu), cham: /\d/.test(chu) || traLoiKhong ? cau : chu });
    } else if (chu.length > cauMay.length || !coSan.includes(tachTu(chu))) bo.add(nhan); // dài hơn câu thì chắc chắn chưa có, khỏi rã chữ
  }
  const truoc = (m) => (thieu.some((f) => f.labelVi === m.nhan) ? 0 : 1);
  return { ds: [...mau.values()].sort((a, b) => truoc(a) - truoc(b) || a.hang - b.hang), bo: [...bo] };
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

/** Câu máy ghép (kết quả composeWithMeta) → `composed` đã chèn mẩu khách khai trước đuôi, `chuCham`: chữ khách để bộ chấm đọc, `bao`: cảnh báo cho mẩu không vừa và giá trị chưa nhận. */
function chenDieuKhachKhai(cauMay, { declaration, body, hsCode, thieu }) {
  const duoi = buildTailParts(declaration).map((x) => `; ${x}`).join('').replace(/\s+/g, ' ').trimEnd();
  const chen = (cau, ds) => { const c = `; ${cau}`; const k = c.length - (c.endsWith(duoi) ? duoi.length : 0); return (c.slice(0, k) + ds.map((m) => `; ${m.cau}`).join('') + c.slice(k)).slice(2); };
  const [{ ds, bo }, vao, thua] = [mauKhach(body, hsCode, cauMay.text, thieu), [], []];
  for (const m of chuaCo(cauMay.text, ds)) (chen(cauMay.text, [...vao, m]).length <= cauMay.maxLength ? vao : thua).push(m);
  const [text, fullText] = [chen(cauMay.text, vao), chen(cauMay.fullText, chuaCo(cauMay.fullText, ds))];
  const bao = [thua.length && `Câu ${cauMay.maxLength} ký tự không đủ chỗ cho điều khách đã khai: ${thua.map((m) => m.cau).join('; ')}. Đối chiếu trước khi khai.`,
    bo.length && `Máy chưa đưa vào câu giá trị khách đã khai ở: ${bo.join(', ')} (trường không hợp mã hàng, quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc từ mục thứ 13). Kiểm lại trước khi khai.`]
    .filter(Boolean).map((message) => ({ code: 'KHACH_KHAI_CHUA_VAO_CAU', field: 'customsDescription', severity: 'info', message }));
  // Chỉ đưa bộ chấm mẩu mà bộ đọc nhận ra đúng trường của chính nó, hoặc mẩu có số đo thật ("Điện áp đầu ra (sạc): 5V 2A"): màu "theo hợp đồng" không phải vật liệu "đồng". Nhãn không có trong danh mục ("Đường kính") thì phải có số; "NSX: 3M" không phải kích thước.
  const duocCham = ({ nhan, cham }) => { const truong = Object.entries(fields).filter(([, f]) => f.labelVi === nhan); return truong.length ? truong.some(([key, f]) => phatHienTruong({ key, ...f }, {}, { customerDescription: cham }).co) || coThongSoTrongChu(cham) : nhan !== CUOI[1] && /\d/.test(cham); };
  return { composed: { ...cauMay, text, length: text.length, fullText, fullLength: fullText.length, truncated: text !== fullText }, chuCham: vao.filter(duocCham).map((m) => m.cham), bao };
}

module.exports = { chenDieuKhachKhai };
