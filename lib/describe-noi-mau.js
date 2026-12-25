// lib/describe-noi-mau.js — chèn điều khách đã khai vào câu khai máy vừa ghép, ngay trước đuôi "xuất xứ …; tình trạng" (#2956).
// Chỉ lấy thêm chỗ trống từ tên biểu thuế máy tự kèm và tiền tố thừa "Dùng để " khi còn trường BẮT BUỘC chưa vừa 200 ký tự,
// giữ nguyên 100% mọi điều khách khai đã có trên đường chuẩn (#3358). Điểm và cảnh báo thiếu do declaration-validator chấm trên câu đã chèn.
const { fieldCatalog: { fields }, getDeclarationFieldSpec } = require('./compliance-data');
const { SLOT, KHOA_VI, NHAN_RIENG, CJK } = require('./describe-attributes');
const { laThongSoRongNghia, buildTailParts, boTienToCongDung } = require('./describe-compose');
const { fold, phatHienTruong, coThongSoTrongChu } = require('./truong-dac-thu');

// Khoá, chính nhãn tiếng Việt, hoặc nhãn viết liền không dấu (mauSac, dungTich) → nhãn trong danh mục khai báo sẵn có. Tên, chất liệu, hiệu, model, công dụng có ô riêng.
const lien = (khoa) => fold(khoa).replace(/[^a-z0-9]/g, '');
const NHAN = new Map([...Object.entries(fields).map(([k, f]) => [k, f.labelVi]), ...Object.entries(KHOA_VI).map(([k, goc]) => [k, fields[goc]?.labelVi]), ...Object.entries(NHAN_RIENG)]
  .filter(([k, nhan]) => nhan && !SLOT[k]).flatMap(([k, nhan]) => [[lien(nhan), nhan], [lien(k), nhan]]));
const CUOI = [NHAN.get('dimensions'), NHAN.get('manufacturer')]; // kích thước, nhà sản xuất đứng sau thông số
const NHAN_MAU = fields.color.labelVi.toLowerCase();
// Danh từ bộ phận nhỏ đứng ngay trước "màu <X>" (vd "nắp màu đỏ"): không coi là màu toàn sản phẩm (#3358).
const BO_PHAN_MAU = 'nắp|nút|quai|tay cầm|cán|viền|đế|chân|dây|vành|khóa|khoá|lót|nhãn|tem|logo|vòng đệm|gioăng|miệng|đáy|đầu|đuôi|mũi|cổ|lưỡi|ống hút';
// Nhãn dùng cho mọi mã: kích thước, đại lượng đo chung, nhãn riêng nằm ngoài danh mục. Nhãn khác ("Chức năng IC", "Số cực") chỉ dùng khi danh mục ghi trường đó cho đúng mã hàng.
const NHAN_CHUNG = [...['dimensions', 'power', 'voltage', 'voltagePrimary', 'currentRating', 'frequency', 'volumeMl', 'flowRate', 'pressureRating', 'thickness', 'color'].map((k) => fields[k].labelVi),
  ...Object.values(NHAN_RIENG).filter((nhan) => !Object.values(fields).some((f) => f.labelVi === nhan))];
// Trường mà danh mục gợi ý trả lời "không" ("có/không SIM", "không dùng điện"): "không" là câu trả lời thật.
const CO_KHONG = Object.values(fields).filter((f) => /không/.test(f.ecusHint)).map((f) => f.labelVi);

const gon = (s) => s.toLowerCase().replace(/(\d) ?[x×*] ?(?=\d)/g, '$1x').replace(/(\d),(?=\d)/g, '$1.').replace(/(\d) (?=\p{L})/gu, '$1').replace(/, /g, '; ');
const tachTu = (s) => ` ${gon(s).replace(/[^\p{L}\p{N}.]+/gu, ' ').trim()} `;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normSpace = (s) => String(s || '').replace(/\s+/g, ' ').trim();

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
      mau.set(cau, { nhan, cau, hang: CUOI.indexOf(nhan), n: nhan.toLowerCase(), g: gon(chu), batBuoc: thieu.some((f) => f.labelVi === nhan), cham: /\d/.test(chu) || traLoiKhong ? cau : chu });
    } else if (chu.length > cauMay.length || !coSan.includes(tachTu(chu))) bo.add(nhan); // dài hơn câu thì chắc chắn chưa có, khỏi rã chữ
  }
  return { ds: [...mau.values()].sort((a, b) => Number(!a.batBuoc) - Number(!b.batBuoc) || a.hang - b.hang), bo: [...bo] };
}

/**
 * Mẩu câu chưa có. Đã có là: giá trị đứng riêng giữa hai dấu ngăn, sau đúng nhãn đó hoặc trần (trần thì chỉ khi không có mẩu khác cùng giá trị);
 * màu sắc thì đã có cụm "màu <giá trị>" đứng theo ranh giới từ và không đứng sau danh từ bộ phận con như "nắp màu đỏ" (#3358);
 * kích thước thì cùng dãy số, không dính chữ số hai đầu.
 */
function chuaCo(cau, ds) {
  const doan = `; ${gon(cau).replace(/thông số: /g, '')}; `;
  const doanMau = ds.some((m) => m.n === NHAN_MAU) ? doan.normalize('NFC').replace(/\s+/g, ' ') : '';
  const coDoan = ({ n, g }) => [`${n}: `, `${n} `, ...(ds.some((m) => m.n !== n && m.g === g) ? [] : [''])].some((dau) => doan.includes(`; ${dau}${g}; `));
  const coMauSac = ({ n, g }) => {
    if (n !== NHAN_MAU) return false;
    const mau = g.normalize('NFC').replace(/^màu(?:\s+sắc)?(?:\s*:\s*|\s+)/u, '').replace(/\s+/g, ' ').trim();
    return Boolean(mau) && new RegExp(`(?<!(?:^|[^\\p{L}\\p{N}])(?:${BO_PHAN_MAU}) )(?<![\\p{L}\\p{N}])màu(?:\\s+sắc)?(?:\\s*:\\s*|\\s+)${escRe(mau)}(?![\\p{L}\\p{N}])`, 'u').test(doanMau);
  };
  const coKichThuoc = ({ hang, g }) => hang === 0 && /^\d[\d.]*(?:x\d[\d.]*)+[a-z]*$/.test(g) && new RegExp(`${g.replace(/\./g, '\\.')}(?<![\\d.x].{${g.length}})(?!\\.?\\d|x\\d${/[a-z]$/.test(g) ? '|\\p{L}' : ''})`, 'u').test(doan);
  return ds.filter((m) => !coDoan(m) && !coMauSac(m) && !coKichThuoc(m));
}

/**
 * Nhường chỗ trong `nen` cho trường BẮT BUỘC chưa vừa 200 ký tự — KHÔNG cắt/xoá chữ khách khai (#3358):
 * chỉ lấy chỗ trống từ (1) tên biểu thuế máy tự kèm và (2) tiền tố thừa "Dùng để " sau "công dụng: ".
 */
function nhuongChoChoBatBuoc(nen, { canThem, duoi, declaration, cauMay }) {
  if (canThem <= 0) return { text: nen, rut: [] };
  const daCat = new Set(cauMay?.dropped || []);
  if (daCat.has('tenHang[trimmed]')) return null;
  const c = `; ${nen}`;
  const coDuoi = Boolean(duoi && c.endsWith(duoi));
  const than0 = coDuoi ? c.slice(2, c.length - duoi.length) : nen;
  if (!than0) return null;
  const tenNorm = declaration?.tenHang ? normSpace(declaration.tenHang) : '';
  const minAfterTen = tenNorm && than0.startsWith(tenNorm) ? tenNorm.length : 1;
  let than = than0;
  const rut = [];
  const xong = () => ((than0.length - than.length) >= canThem ? { text: coDuoi ? `${than}${duoi}` : than, rut } : null);

  if (cauMay?.tenBieuThue) {
    const tbt = `; ${normSpace(cauMay.tenBieuThue)}`;
    const idx = than.indexOf(tbt, minAfterTen);
    if (idx >= minAfterTen && (idx === minAfterTen || !tenNorm)) {
      than = than.slice(0, idx) + than.slice(idx + tbt.length);
      rut.push('tenBieuThue');
      const kq = xong(); if (kq) return kq;
    }
  }
  if (!daCat.has('congDung') && !(cauMay?.trungLap || []).includes('congDung') && (!tenNorm || declaration?.congDung)) {
    const marker = '; công dụng: ';
    const idx = than.lastIndexOf(marker);
    if (idx >= minAfterTen) {
      const qcSau = than.indexOf('; quy cách: ', idx + marker.length);
      const end = qcSau !== -1 ? qcSau : than.length;
      const val = than.slice(idx + marker.length, end);
      const bo = boTienToCongDung(val);
      if (bo && bo.length < val.normalize('NFC').length) {
        than = than.slice(0, idx + marker.length) + bo + than.slice(end);
        rut.push('congDung[trimmed]');
        const kq = xong(); if (kq) return kq;
      }
    }
  }
  return null;
}

/** Câu máy ghép (kết quả composeWithMeta) → `composed` đã chèn mẩu khách khai trước đuôi, `chuCham`: chữ khách để bộ chấm đọc, `bao`: cảnh báo cho mẩu không vừa và giá trị chưa nhận. */
function chenDieuKhachKhai(cauMay, { declaration, body, hsCode, thieu = [] }) {
  const duoi = buildTailParts(declaration).map((x) => `; ${x}`).join('').replace(/\s+/g, ' ').trimEnd();
  const chen = (cau, ds) => { const c = `; ${cau}`; const k = c.length - (c.endsWith(duoi) ? duoi.length : 0); return (c.slice(0, k) + ds.map((m) => `; ${m.cau}`).join('') + c.slice(k)).slice(2); };
  const { ds, bo } = mauKhach(body, hsCode, cauMay.text, thieu);
  const dsChen = chuaCo(cauMay.text, ds);
  const [vaoGoc, thuaGoc] = [[], []];
  for (const m of dsChen) (chen(cauMay.text, [...vaoGoc, m]).length <= cauMay.maxLength ? vaoGoc : thuaGoc).push(m);

  let [nen, vao, thua, daRut] = [cauMay.text, vaoGoc, thuaGoc, []];
  if (thuaGoc.some((m) => m.batBuoc)) {
    const reqFields = getDeclarationFieldSpec(hsCode)?.required || [];
    const demBatBuoc = (t, v) => reqFields.filter((f) => phatHienTruong(f, {}, { customerDescription: [t, ...v.map((x) => x.cham)].join('; ') }).co).length;
    let nenThu = cauMay.text;
    const chon = new Set(vaoGoc);
    const rutThu = [];
    const thuDs = (them) => dsChen.filter((x) => chon.has(x) || x === them);
    for (const m of thuaGoc) {
      const dai = chen(nenThu, thuDs(m)).length;
      if (dai <= cauMay.maxLength) { chon.add(m); continue; }
      if (!m.batBuoc) continue;
      const kq = nhuongChoChoBatBuoc(nenThu, { canThem: dai - cauMay.maxLength, duoi, declaration, cauMay });
      if (kq && chen(kq.text, thuDs(m)).length <= cauMay.maxLength) { nenThu = kq.text; rutThu.push(...kq.rut); chon.add(m); }
    }
    const vaoThu = dsChen.filter((m) => chon.has(m));
    if (rutThu.length && vaoGoc.every((m) => chon.has(m)) && demBatBuoc(nenThu, vaoThu) > demBatBuoc(cauMay.text, vaoGoc)) {
      [nen, vao, thua, daRut] = [nenThu, vaoThu, dsChen.filter((m) => !chon.has(m)), rutThu];
    }
  }
  const [text, fullText] = [chen(nen, vao), chen(cauMay.fullText, chuaCo(cauMay.fullText, ds))];
  const bao = [thua.length && `Câu ${cauMay.maxLength} ký tự không đủ chỗ cho điều khách đã khai: ${thua.map((m) => m.cau).join('; ')}. Đối chiếu trước khi khai.`,
    bo.length && `Máy chưa đưa vào câu giá trị khách đã khai ở: ${bo.join(', ')} (trường không hợp mã hàng, quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc từ mục thứ 13). Kiểm lại trước khi khai.`]
    .filter(Boolean).map((message) => ({ code: 'KHACH_KHAI_CHUA_VAO_CAU', field: 'customsDescription', severity: 'info', message }));
  // Chỉ đưa bộ chấm mẩu mà bộ đọc nhận ra đúng trường của chính nó, hoặc mẩu có số đo thật ("Điện áp đầu ra (sạc): 5V 2A"): màu "theo hợp đồng" không phải vật liệu "đồng". Nhãn không có trong danh mục ("Đường kính") thì phải có số; "NSX: 3M" không phải kích thước.
  const duocCham = ({ nhan, cham }) => { const truong = Object.entries(fields).filter(([, f]) => f.labelVi === nhan); return truong.length ? truong.some(([key, f]) => phatHienTruong({ key, ...f }, {}, { customerDescription: cham }).co) || coThongSoTrongChu(cham) : nhan !== CUOI[1] && /\d/.test(cham); };
  const dropped = daRut.length ? [...(cauMay.dropped || []), ...daRut] : cauMay.dropped;
  return { composed: { ...cauMay, ...(daRut.length ? { dropped } : {}), ...(daRut.includes('tenBieuThue') ? { tenBieuThue: null } : {}), text, length: text.length, fullText, fullLength: fullText.length, truncated: text !== fullText }, chuCham: vao.filter(duocCham).map((m) => m.cham), bao };
}

module.exports = { chenDieuKhachKhai };
