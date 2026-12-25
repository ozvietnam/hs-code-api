// lib/describe-noi-mau.js — chèn điều khách đã khai vào câu khai máy vừa ghép, ngay trước đuôi "xuất xứ …; tình trạng" (#2956).
// Chỉ rút gọn/nhường chỗ phần không bắt buộc hoặc công dụng dài khi còn trường BẮT BUỘC khách khai chưa vừa 200 ký tự (#3358). Điểm và cảnh báo thiếu do declaration-validator chấm trên câu đã chèn, ở đây không cộng trừ. Chưa chắc câu đã có thì chèn: lặp thừa vô hại hơn mất chữ.
const { fieldCatalog: { fields }, getDeclarationFieldSpec } = require('./compliance-data');
const { SLOT, KHOA_VI, NHAN_RIENG, CJK } = require('./describe-attributes');
const { laThongSoRongNghia, buildTailParts, rutGonCongDung, tyLeLapY, NGUONG_LAP_Y, SPEC_CO_BAT_BUOC_RE } = require('./describe-compose');
const { fold, phatHienTruong, coThongSoTrongChu } = require('./truong-dac-thu');

// Khoá, chính nhãn tiếng Việt, hoặc nhãn viết liền không dấu (mauSac, dungTich) → nhãn trong danh mục khai báo sẵn có. Tên, chất liệu, hiệu, model, công dụng có ô riêng.
const lien = (khoa) => fold(khoa).replace(/[^a-z0-9]/g, '');
const NHAN = new Map([...Object.entries(fields).map(([k, f]) => [k, f.labelVi]), ...Object.entries(KHOA_VI).map(([k, goc]) => [k, fields[goc]?.labelVi]), ...Object.entries(NHAN_RIENG)]
  .filter(([k, nhan]) => nhan && !SLOT[k]).flatMap(([k, nhan]) => [[lien(nhan), nhan], [lien(k), nhan]]));
const CUOI = [NHAN.get('dimensions'), NHAN.get('manufacturer')]; // kích thước, nhà sản xuất đứng sau thông số
const NHAN_MAU = fields.color.labelVi.toLowerCase();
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
 * màu sắc thì đã có cụm "màu <giá trị>" đứng theo ranh giới từ (#3358); kích thước thì cùng dãy số, không dính chữ số hai đầu.
 */
function chuaCo(cau, ds) {
  const doan = `; ${gon(cau).replace(/thông số: /g, '')}; `;
  const doanMau = ds.some((m) => m.n === NHAN_MAU) ? doan.normalize('NFC').replace(/\s+/g, ' ') : '';
  const coDoan = ({ n, g }) => [`${n}: `, `${n} `, ...(ds.some((m) => m.n !== n && m.g === g) ? [] : [''])].some((dau) => doan.includes(`; ${dau}${g}; `));
  const coMauSac = ({ n, g }) => {
    if (n !== NHAN_MAU) return false;
    const mau = g.normalize('NFC').replace(/^màu(?:\s+sắc)?(?:\s*:\s*|\s+)/u, '').replace(/\s+/g, ' ').trim();
    return Boolean(mau) && new RegExp(`(?<![\\p{L}\\p{N}])màu(?:\\s+sắc)?(?:\\s*:\\s*|\\s+)${escRe(mau)}(?![\\p{L}\\p{N}])`, 'u').test(doanMau);
  };
  const coKichThuoc = ({ hang, g }) => hang === 0 && /^\d[\d.]*(?:x\d[\d.]*)+[a-z]*$/.test(g) && new RegExp(`${g.replace(/\./g, '\\.')}(?<![\\d.x].{${g.length}})(?!\\.?\\d|x\\d${/[a-z]$/.test(g) ? '|\\p{L}' : ''})`, 'u').test(doan);
  return ds.filter((m) => !coDoan(m) && !coMauSac(m) && !coKichThuoc(m));
}

/**
 * Nhường chỗ trong `nen` cho một trường BẮT BUỘC khách khai chưa vừa trần 200 ký tự (#3358).
 * Thứ tự hy sinh: tên biểu thuế kèm → quy cách phụ → rút gọn công dụng (bỏ "Dùng để ", rồi cắt ranh giới) →
 * bỏ công dụng (chỉ khi không bắt buộc hoặc đã lặp ý tên hàng) → bỏ thông số phụ không bắt buộc →
 * thử rút gọn lại công dụng bắt buộc (không xóa trắng công dụng bắt buộc).
 * Nếu rút gọn hết vẫn không đủ `canThem` ký tự → trả null (giữ nguyên câu cũ, không cắt nát câu).
 */
function nhuongChoChoBatBuoc(nen, { canThem, duoi, declaration, cauMay, hsCode, thieu }) {
  if (canThem <= 0) return { text: nen, rut: [] };
  const daCat = new Set(cauMay?.dropped || []);
  if (daCat.has('tenHang[trimmed]')) return null;
  const c = `; ${nen}`;
  const coDuoi = Boolean(duoi && c.endsWith(duoi));
  const than0 = coDuoi ? c.slice(2, c.length - duoi.length) : nen;
  if (!than0) return null;
  const ghep = (t) => (coDuoi ? `${t}${duoi}` : t);
  const spec = getDeclarationFieldSpec(hsCode);
  const reqFields = spec?.required || [];
  const reqKeys = new Set(reqFields.map((f) => f.key));
  const tenNorm = declaration?.tenHang ? normSpace(declaration.tenHang) : '';
  const minAfterTen = tenNorm && than0.startsWith(tenNorm) ? tenNorm.length : 1;
  const tenGoc = tenNorm || than0.split('; ')[0] || '';

  let than = than0;
  const rut = [];
  const duCho = () => (than0.length - than.length) >= canThem;
  const conCan = () => canThem - (than0.length - than.length);

  // 1. Tên biểu thuế kèm (vốn chỉ kèm khi còn chỗ).
  if (cauMay?.tenBieuThue) {
    const tbt = `; ${normSpace(cauMay.tenBieuThue)}`;
    const idx = than.indexOf(tbt, minAfterTen);
    if (idx >= minAfterTen && (idx === minAfterTen || !tenNorm)) {
      than = than.slice(0, idx) + than.slice(idx + tbt.length);
      rut.push('tenBieuThue');
      if (duCho()) return { text: ghep(than), rut };
    }
  }

  // 2. Quy cách phụ (không động nếu đã bị cắt ở composeWithMeta hoặc đang gánh trường dimensions bắt buộc của mã).
  const giuQuyCach = reqKeys.has('dimensions') && !thieu.some((f) => f.key === 'dimensions') && Boolean(declaration?.quyCach);
  if (!daCat.has('quyCach') && !giuQuyCach && (!tenNorm || declaration?.quyCach)) {
    const qIdx = than.lastIndexOf('; quy cách: ');
    if (qIdx >= minAfterTen) {
      than = than.slice(0, qIdx);
      rut.push('quyCach');
      if (duCho()) return { text: ghep(than), rut };
    }
  }

  const timCongDung = () => {
    if (daCat.has('congDung') || (tenNorm && !declaration?.congDung)) return null;
    const marker = '; công dụng: ';
    const idx = than.lastIndexOf(marker);
    if (idx < minAfterTen) return null;
    const qcSau = than.indexOf('; quy cách: ', idx + marker.length);
    const end = qcSau !== -1 ? qcSau : than.length;
    return { marker, idx, end, val: than.slice(idx + marker.length, end) };
  };
  const rutCongDung = () => {
    const cd = timCongDung();
    if (!cd) return false;
    const cdGon = rutGonCongDung(cd.val, cd.val.length - conCan());
    if (!cdGon || cdGon.length >= cd.val.length) return false;
    than = than.slice(0, cd.idx + cd.marker.length) + cdGon + than.slice(cd.end);
    rut.push('congDung[trimmed]');
    return duCho();
  };

  // 3. Rút gọn phần công dụng trước (bỏ "Dùng để ", hoặc cắt ranh giới cụm/từ còn đủ nghĩa).
  if (rutCongDung()) return { text: ghep(than), rut };

  // 4. Bỏ hẳn công dụng khi không bắt buộc hoặc đã lặp ý tên hàng (≥ 60%).
  const cdSau3 = timCongDung();
  if (cdSau3 && (!reqKeys.has('application') || tyLeLapY(tenGoc, cdSau3.val) >= NGUONG_LAP_Y)) {
    than = than.slice(0, cdSau3.idx) + than.slice(cdSau3.end);
    rut.push('congDung');
    if (duCho()) return { text: ghep(than), rut };
  }

  // 5. Bỏ từng thông số phụ không bắt buộc từ cuối lên (ưu tiên bỏ thông số mô tả không có số trước).
  const tsMarker = '; thông số: ';
  const tsIdx = daCat.has('thongSoKyThuat') ? -1 : than.indexOf(tsMarker, minAfterTen);
  if (tsIdx >= minAfterTen) {
    let tsEnd = than.length;
    for (const sau of ['; công dụng: ', '; quy cách: ']) {
      const pos = than.indexOf(sau, tsIdx + tsMarker.length);
      if (pos !== -1 && pos < tsEnd) tsEnd = pos;
    }
    const items = than.slice(tsIdx + tsMarker.length, tsEnd).split('; ').filter(Boolean);
    const batBuocSpec = (sp) => SPEC_CO_BAT_BUOC_RE.test(sp) || reqFields.some((f) => phatHienTruong(f, {}, { customerDescription: sp }).co);
    const xoaThongSo = (chiKhongSo) => {
      for (let i = items.length - 1; i >= 0 && !duCho(); i -= 1) {
        if (batBuocSpec(items[i]) || (chiKhongSo && /\d/.test(items[i]))) continue;
        items.splice(i, 1);
        const moi = items.length ? `${tsMarker}${items.join('; ')}` : '';
        than = than.slice(0, tsIdx) + moi + than.slice(tsEnd);
        tsEnd = tsIdx + moi.length;
        rut.push(items.length ? 'thongSoKyThuat[item]' : 'thongSoKyThuat');
      }
    };
    xoaThongSo(true);
    if (duCho()) return { text: ghep(than), rut };
    xoaThongSo(false);
    if (duCho()) return { text: ghep(than), rut };
  }

  // 6. Sau khi đã nhường thông số phụ, thử rút gọn lại công dụng bắt buộc (không xóa trắng công dụng bắt buộc).
  if (rutCongDung()) return { text: ghep(than), rut };

  return null;
}

/** Câu máy ghép (kết quả composeWithMeta) → `composed` đã chèn mẩu khách khai trước đuôi, `chuCham`: chữ khách để bộ chấm đọc, `bao`: cảnh báo cho mẩu không vừa và giá trị chưa nhận. */
function chenDieuKhachKhai(cauMay, { declaration, body, hsCode, thieu = [] }) {
  const duoi = buildTailParts(declaration).map((x) => `; ${x}`).join('').replace(/\s+/g, ' ').trimEnd();
  const chen = (cau, ds) => { const c = `; ${cau}`; const k = c.length - (c.endsWith(duoi) ? duoi.length : 0); return (c.slice(0, k) + ds.map((m) => `; ${m.cau}`).join('') + c.slice(k)).slice(2); };
  const [{ ds, bo }, vao, thua, daRut] = [mauKhach(body, hsCode, cauMay.text, thieu), [], [], []];
  let nen = cauMay.text;
  for (const m of chuaCo(cauMay.text, ds)) {
    const dai = chen(nen, [...vao, m]).length;
    if (dai <= cauMay.maxLength) {
      vao.push(m);
      continue;
    }
    if (m.batBuoc) {
      const kq = nhuongChoChoBatBuoc(nen, { canThem: dai - cauMay.maxLength, duoi, declaration, cauMay, hsCode, thieu });
      if (kq && chen(kq.text, [...vao, m]).length <= cauMay.maxLength) {
        nen = kq.text;
        daRut.push(...kq.rut);
        vao.push(m);
        continue;
      }
    }
    thua.push(m);
  }
  const [text, fullText] = [chen(nen, vao), chen(cauMay.fullText, chuaCo(cauMay.fullText, ds))];
  const bao = [thua.length && `Câu ${cauMay.maxLength} ký tự không đủ chỗ cho điều khách đã khai: ${thua.map((m) => m.cau).join('; ')}. Đối chiếu trước khi khai.`,
    bo.length && `Máy chưa đưa vào câu giá trị khách đã khai ở: ${bo.join(', ')} (trường không hợp mã hàng, quá 120 ký tự, nhiều dòng, còn chữ Hán, hoặc từ mục thứ 13). Kiểm lại trước khi khai.`]
    .filter(Boolean).map((message) => ({ code: 'KHACH_KHAI_CHUA_VAO_CAU', field: 'customsDescription', severity: 'info', message }));
  // Chỉ đưa bộ chấm mẩu mà bộ đọc nhận ra đúng trường của chính nó, hoặc mẩu có số đo thật ("Điện áp đầu ra (sạc): 5V 2A"): màu "theo hợp đồng" không phải vật liệu "đồng". Nhãn không có trong danh mục ("Đường kính") thì phải có số; "NSX: 3M" không phải kích thước.
  const duocCham = ({ nhan, cham }) => { const truong = Object.entries(fields).filter(([, f]) => f.labelVi === nhan); return truong.length ? truong.some(([key, f]) => phatHienTruong({ key, ...f }, {}, { customerDescription: cham }).co) || coThongSoTrongChu(cham) : nhan !== CUOI[1] && /\d/.test(cham); };
  const dropped = daRut.length ? [...(cauMay.dropped || []), ...daRut] : cauMay.dropped;
  const boTenBieuThue = daRut.includes('tenBieuThue');
  return { composed: { ...cauMay, ...(daRut.length ? { dropped } : {}), ...(boTenBieuThue ? { tenBieuThue: null } : {}), text, length: text.length, fullText, fullLength: fullText.length, truncated: text !== fullText }, chuCham: vao.filter(duocCham).map((m) => m.cham), bao };
}

module.exports = { chenDieuKhachKhai };
