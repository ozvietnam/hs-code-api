/**
 * lib/dau-ra-khach.js — MỘT chỗ bỏ số đo và dấu vết nội bộ khỏi phản hồi của các cổng gọi AI (#3233, thẻ d2).
 *
 * Trước bản này mỗi cổng tự đính tên mô hình, mốc giờ từng pha, trần token, phiên bản câu lệnh vào thân trả về,
 * rồi Cổng OZ chuyển nguyên văn tới khách. Bên nhận không dùng trường nào trong số đó; người đo (khoá quản trị
 * HS_API_TOKEN, khoá nội bộ HS_INTERNAL_CALLERS) thì vẫn cần, nên lọc theo NGƯỜI GỌI, ngay trước khi gửi.
 *
 * Bộ đệm, kho đáp án, nhật ký và lượt chạy bóng vẫn giữ bản đủ: hàm này không sửa đối tượng gốc.
 * `usage` không thuộc phần bị bỏ: khoá dịch vụ dùng nó để tính phí và ghi mô hình (Cổng tự gỡ trước khi giao khách).
 */
const { serviceCaller, laNoiBoOz, getBearerToken, isApiTokenConfigured } = require('./auth');
const { suaLoiGoCs, catTu } = require('./policy-rules');

/** Khoá chỉ phục vụ đo đạc; không khoá nào nằm trong hợp đồng với bên nhận. */
const KHOA_NOI_BO = new Set([
  'phases', 'llmModel', 'enrichModel', 'promptVersion', 'promptVariant', 'decisionLlmGoc', 'timWeb',
  'embedPool', // không còn nơi sinh ra; giữ để lọc các dòng đệm classify_cache ghi trước khi gỡ
  'sourceFile', 'contributor', // tiền lệ: tệp trong kho và tên máy đã nhập; số thông báo, ngày, đường dẫn văn bản thì giữ
  'legacyHsReasoning', 'legacyHsNote', // lý do máy dẫn nối mã biểu cũ sang biểu mới; mã gốc, biểu gốc, độ tin thì giữ
  'evidenceTrace', // dấu vết xếp hạng của suggest: không bên nhận nào đọc
  'sourceVi', // từ điển tên thương mại: lời người soạn kèm nhật ký sửa lỗi, cũng là chữ AI đọc nên chưa sửa ở nguồn được
  'phieu', // hồ sơ mã: phiếu của từng mô hình đã đọc
  'reviewNoteVi', // cặp dễ nhầm: việc còn nợ của người soạn từ điển
  // KHÔNG thêm 'ozCount' (số tờ khai cùng mã): ERP và bot Zalo đi qua Cổng nên cũng nhận bản này, và đang đọc trường đó. Muốn giấu với khách ngoài thì lọc ở Cổng.
]);
/**
 * Phần chép lại của kết quả phân loại (thẻ d3): nội dung đã có ở `results[]`, `missing[]` hoặc `dossier.product`; bên nhận đã rà
 * (Cổng, ERP, bot Zalo) không đọc; hai trường ERP có đọc thì giữ (xem dưới). `explanatoryNote` là chữ AI chưa kiểm, không làm căn cứ được nên không gửi khách.
 */
const KHOA_CHEP_LAI = new Set(['queryUnderstanding', 'explanatoryNote']);
const KHOA_CHEP_LAI_TRONG = {
  dossier: new Set(['verify', 'unknowns', 'conditions']), // giữ `hypotheses`, `alternatives`: ERP dựng khung "Căn cứ từng bước 4, 6, 8 số" từ hai trường này
  soTay: new Set(['viTri']), // vị trí trong cây: đã có ở /api/tree
};
/** Chưa có mã thì chưa có gì để làm căn cứ: chỉ gửi trạng thái, văn bản, lưu ý; không chép lại các bước và điều khoản ở từng lượt hỏi. */
const CHUA_CO_MA = new Set(['NEED_FACTS', 'NO_CANDIDATES', 'NEEDS_EXPERT']);
/** Mốc giờ: ms, tranMs, totalMs, msTimWeb… — chỉ bỏ khi giá trị là SỐ. */
const RE_KHOA_MOC_GIO = /^(?:ms|ms[A-Z]\w*|\w+Ms)$/;
/** Tên nhà cung cấp chỉ bị soi trong chữ BÁO LỖI, không soi chữ mô tả hàng (Hermes, Gemini còn là nhãn hàng thật). */
const RE_TEN_MO_HINH = /minimax|gemini|deepseek|openrouter|hermes|qwen|gemma|claude|openai|gpt-|9router|ollama|(?:^|[^a-z0-9])(?:glm|z[._]?ai)(?![a-z])/i;
/** Chữ của một câu người viết: từ thuần chữ (có thể có gạch nối), hoặc số kèm đơn vị viết hoa ("3 MB", "512KB"). */
const RE_TU_CUA_CAU = /^(?:\p{L}+(?:-\p{L}+)*|\d[\d.,]*[A-Z]{0,3})$/u;
const RE_CHU_NOI_LUNG = /\p{Ll}\p{Lu}/u; // maxTokens, tenHang: tên trong mã

/** Tên tệp dữ liệu trong căn cứ → tên nguồn người khai đọc được. Thứ tự từ cụ thể tới chung. */
const TEN_NGUON = [
  ['luat-goc/nhom', 'Chú giải chi tiết nhóm HS 2022'],
  ['luat-goc/phan-nhom', 'Chú giải chi tiết phân nhóm HS 2022'],
  ['luat-goc/phan.', 'Chú giải Phần và Chương HS 2022'],
  ['luat-goc/chuong', 'Chú giải Phần và Chương HS 2022'],
  ['luat-goc/sen', 'Chú giải bổ sung AHTN (SEN)'],
  ['luat-goc/bieu', 'Biểu thuế xuất nhập khẩu'],
  ['chu-giai-chuong', 'Chú giải Phần và Chương HS 2022'],
  ['so-tay/', 'Sổ tay chú giải HS 2022'],
  ['precedents', 'Thông báo kết quả phân loại (TB-TCHQ)'],
  ['wco-op', 'Tuyển tập ý kiến phân loại WCO'],
  ['wco-hs-international', 'Danh mục HS của WCO'],
  ['trade-synonyms', 'Từ điển tên thương mại OZ'],
  ['confusion-pairs', 'Bảng cặp mã dễ nhầm OZ'],
  ['conflict', 'Bảng cặp mã dễ nhầm OZ'],
  ['thue-tam-thoi', 'Thuế suất MFN tạm thời đang áp dụng'],
  ['acfta', 'Biểu thuế ACFTA'],
  ['declaration-fields', 'Danh mục trường phải khai theo nhóm hàng'],
  ['tax.json', 'Biểu thuế xuất nhập khẩu'],
];
const RE_LA_TEP = /^(?:data|lib|scripts|api|legacy|tests)\/.*\.(?:jsonl?|m?js|py|csv)(?:#.*)?$/;
const RE_TEP_DU_LIEU = /^[\w-]+\.json(?:#.*)?$/; // tên trần, chỉ nhận khi có trong TEN_NGUON

/** `data/tax.json#64041190` → `Biểu thuế xuất nhập khẩu, mục 64041190`. Chữ không chứa tên tệp trả nguyên. */
function tenNguonDocDuoc(chu) {
  if (!/\.(?:json|m?js|py|csv)/.test(chu)) return chu;
  return chu.replace(/[^\s(),;"'`«»[\]]+/g, (ca) => {
    const cham = /\.$/.test(ca) ? '.' : ''; const tu = cham ? ca.slice(0, -1) : ca; // dấu chấm cuối câu không thuộc tên tệp
    const ten = TEN_NGUON.find(([khoa]) => tu.includes(khoa))?.[1];
    if (!RE_LA_TEP.test(tu) && !(ten && RE_TEP_DU_LIEU.test(tu))) return ca; // "Node.js", "file.csv" là chữ của khách
    const ma = /#(\d{2,8})\b/.exec(tu)?.[1];
    return `${ten || 'Dữ liệu OZ'}${ma ? `, mục ${ma}` : ''}${cham}`;
  });
}

/** Nhãn nguồn cho khách: bỏ phần trong ngoặc ghi tệp Excel hay cách nhận chữ, giữ tên văn bản và bản. */
const nhanNguonChoKhach = (nhan) => (typeof nhan === 'string' ? nhan.replace(/ \([^()]*(?:\.xlsx|OCR)[^()]*\)/g, '') : nhan);

const laObj = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x) && typeof x.toJSON !== 'function';

/** Mã lỗi máy đọc: chỉ giữ dạng CHU_HOA không mang tên nhà cung cấp; lời lỗi thô thành LLM_FAILED. */
const maLoi = (ma) => (/^[A-Z][A-Z0-9_]{2,60}$/.test(String(ma)) && !RE_TEN_MO_HINH.test(ma) ? ma : 'LLM_FAILED');
/** `retryable` giữ lại: Cổng dựa vào nó để báo khách "bản tạm, nên gọi lại". */
const gonLoi = (loi) => (laObj(loi) ? { code: maLoi(loi.code), ...(typeof loi.retryable === 'boolean' ? { retryable: loi.retryable } : {}) } : maLoi(loi));
const LOI_CHUNG = 'Dịch vụ đang lỗi, thử lại sau ít phút.';
/**
 * Câu do người viết cho người đọc: có chữ tiếng Việt và MỌI từ đều là từ thường. Đường dẫn, địa chỉ, khoá, tên biến, tên tham số, lời ngoại lệ
 * ghép vào câu tiếng Việt đều có ít nhất một từ không phải từ thường, nên không phải kể tên từng dạng rò.
 */
const laCauThuong = (chu) => /[À-ỹ]/.test(chu) && chu.length <= 300 && !RE_TEN_MO_HINH.test(chu)
  && chu.split(/\s+/).every((t) => { const tu = t.replace(/^[("'“«]+|[)"'”».,;:!?…]+$/g, ''); return !tu || /^[—–&+-]$/.test(tu) || (RE_TU_CUA_CAU.test(tu) && !RE_CHU_NOI_LUNG.test(tu)); });
/**
 * Lời báo lỗi khi máy hỏng (5xx, hoặc lỗi nằm trong thân 200): chỉ qua câu thường, hoặc nhãn ngắn ở `error` ("Classify failed", "NO_PRIVATE_LLM").
 * Thay chứ không bỏ trường, vì Cổng coi thân lỗi có `detail` là lỗi ứng dụng (không tự gọi lại).
 */
const chuLoi = (chu, nhanNgan = false) => (laCauThuong(chu) || (nhanNgan && /^[A-Za-z][\w ,'()-]{0,79}$/.test(chu) && !RE_TEN_MO_HINH.test(chu)) ? chu : LOI_CHUNG);

/** Bỏ phần chép lại ở mọi khối mang kết quả phân loại (thân chính, hoặc `ketQuaPhanLoai` trong soát tờ khai). */
function boChepLai(x) {
  if (!Array.isArray(x.results) || typeof x.status !== 'string') return x;
  const bo = (o, khoa) => Object.fromEntries(Object.entries(o).filter(([k]) => !khoa.has(k)));
  const ra = bo(x, KHOA_CHEP_LAI);
  for (const [k, khoa] of Object.entries(KHOA_CHEP_LAI_TRONG)) if (laObj(ra[k])) ra[k] = bo(ra[k], khoa);
  // Lý do của mã thay thế đã nằm ở `results[]` thì không chép lại trong hồ sơ.
  if (Array.isArray(ra.dossier?.alternatives)) ra.dossier.alternatives = ra.dossier.alternatives.map((a) => (x.results.some((r) => r.hs === a?.hs && r.lyDoThayThe) ? bo(a, new Set(['lyDoThayThe'])) : a));
  if (CHUA_CO_MA.has(ra.status) && laObj(ra.canCuPhapLy)) ra.canCuPhapLy = bo(ra.canCuPhapLy, new Set(['dieuKhoan', 'cacBuoc']));
  return ra;
}

/**
 * Bản sao đã bỏ dấu vết nội bộ. Hàm thuần, không chạm đối tượng vào.
 * `loiDauVao`: thân của mã 4xx, là lời của mình chỉ cho người gọi sửa đầu vào ("tenHang bắt buộc") nên giữ nguyên chữ.
 */
function boNoiBo(x, loiDauVao = false) {
  if (typeof x === 'string') return tenNguonDocDuoc(x);
  if (Array.isArray(x)) return x.map((v) => boNoiBo(v, loiDauVao));
  if (!laObj(x)) return x;
  const ra = {};
  for (const [k, v] of Object.entries(boChepLai(x))) {
    if (KHOA_NOI_BO.has(k) || k.startsWith('_') || (typeof v === 'number' && RE_KHOA_MOC_GIO.test(k))) continue;
    if (k === 'origin' && 'declaredHs' in x) continue; // cặp dễ nhầm: tên máy đã soạn cặp (ở khối thuế, `origin` là nước xuất xứ: giữ)
    if (k === 'url' && /\.csv$/.test(v)) continue; // tệp bảng thô trong kho; trang văn bản (`.yaml`) thì giữ
    if (k === 'file' && typeof x.url === 'string') continue; // tên tệp trong kho; `url` ngay bên cạnh là bản mở được
    if (k === 'technicalSpec' && x.hsCodeGoc) continue; // thông báo viết theo biểu cũ: ô này mang lời máy dẫn nối
    if (k === 'ghiChu' && (Array.isArray(x.yKien) || x.trangThai === 'CHUA_TRA_CUU_DAY_DU')) continue; // ý kiến WCO: `trangThai`, `doTinCay` đã nói đủ, lời ghi chú kể chuyện nhập kho
    if (k === 'usage') ra[k] = v;
    else if (k === 'section' && typeof v === 'string') ra[k] = suaLoiGoCs(v); // `warnings.legalDocs` chép chữ Biểu; lời nhắc AI của /api/describe đọc cùng ô nên sửa ở đây
    else if (k === 'engine' && laObj(v)) {
      // Khối số đo của động cơ: bên nhận chỉ cần biết động cơ có HỎNG không. ('llm' | 'deterministic' của suggest giữ nguyên.)
      if (v.error) ra[k] = { error: maLoi(v.error) };
    }
    else if (k === 'llmError') { if (v) ra[k] = gonLoi(v); } // không lỗi thì không có trường
    else if (k === 'dongCo' && laObj(v)) continue; // {provider, model} của bản nháp giải trình; phiên bản động cơ dạng chữ thì giữ
    else if (k === 'kiemCheo' && laObj(v)) ra[k] = { khop: v.khop === true }; // hai mô hình đã đọc độc lập: chỉ nói có khớp không
    else if (!loiDauVao && (k === 'error' || k === 'detail') && typeof v === 'string') ra[k] = chuLoi(v, k === 'error');
    else if (!loiDauVao && k === 'loi' && typeof v === 'string' && 'moDuoc' in x) ra[k] = laCauThuong(v) ? v : 'Không mở được trang.';
    else if (!loiDauVao && (k === 'anhBoVi' || ((k === 'chiTiet' || k === 'message') && typeof x.error === 'string'))) {
      const loc = (c) => (typeof c === 'string' ? chuLoi(c) : boNoiBo(c));
      ra[k] = Array.isArray(v) ? v.map(loc) : loc(v);
    }
    else ra[k] = boNoiBo(v, loiDauVao);
  }
  return ra;
}

// ── Bản gọn theo cổng (#3233): chỉ chọn trường và chọn mục, không sửa chữ. Đường nội bộ (ERP, khoá quản trị) vẫn nhận bản đủ. ──
const boRong = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
const chon = (o, khoa) => boRong(Object.fromEntries(khoa.map((k) => [k, o[k]])));
const boKhoa = (o, khoa) => Object.fromEntries(Object.entries(o).filter(([k]) => !khoa.includes(k)));

/** Mục nào còn lọt `tranDu` ký tự thì đủ chữ, mục không lọt chỉ còn phần nhận diện (đếm ở `soNgan`), hết `tranNgan` thì dừng. Không cắt giữa mục. */
function haiMuc(ds, du, ngan, tranDu = 4200, tranNgan = 2600) {
  const ra = []; let soNgan = 0;
  for (const x of ds) {
    const d = du(x); const dai = JSON.stringify(d).length;
    if (!ra.length || dai <= tranDu) { ra.push(d); tranDu -= dai; continue; }
    const n = ngan(x); tranNgan -= JSON.stringify(n).length;
    if (tranNgan < 0) break;
    ra.push(n); soNgan += 1;
  }
  return { ds: ra, soNgan };
}

/** Tên hàng dài (có thông báo chép cả hồ sơ vào ô tên): chép nguyên văn từ đầu, dừng ở khoảng trắng gần nhất trước 160 ký tự, còn nữa thì có dấu "…". */
const tenNgan = (ten) => catTu(ten, 160);
/** Hai dạng bản ghi tiền lệ trong kho: dạng thông báo (tbTchqNumber…) và dạng nguồn (hsCode, description, source…). */
const KHOA_TIEN_LE = ['tbTchqNumber', 'year', 'issuedDate', 'outcome', 'tuMa', 'hsCode', 'loaiTB', 'productName', 'description', 'technicalSpec', 'reasonVi', 'confusedWith', 'girRule',
  'sourceType', 'country', 'instrumentType', 'bieuThueGoc', 'hsCodeGoc', 'legacyHsConfidence', 'maDaBietGop', 'attributes', 'source', 'sourceUrl'];
const tienLeNgan = (x) => ({
  ...chon(x, ['tbTchqNumber', 'year', 'issuedDate', 'outcome', 'hsCode', 'loaiTB', 'bieuThueGoc', 'hsCodeGoc', 'maDaBietGop']),
  ...(x.productName ? { productName: tenNgan(x.productName) } : { description: tenNgan(x.description) }), ...(x.source ? { source: x.source } : {}),
});
const ngayCua = (x) => String(x.issuedDate || x.source?.issuedDate || x.year || '');
/** Mới trước. Thông báo không lọt phần tả vẫn có số hiệu và mã kết luận ở `soHieuConLai`; quá nhiều (38249999: hơn 300) thì chỉ ghi còn bao nhiêu. */
function gonDsTienLe(tat) {
  const ds = [...tat].sort((a, b) => ngayCua(b).localeCompare(ngayCua(a)));
  const { ds: items, soNgan } = haiMuc(ds, (x) => chon(boNoiBo(x), KHOA_TIEN_LE), tienLeNgan);
  const con = ds.slice(items.length).map((x) => `${x.tbTchqNumber || x.source?.reference} → ${x.outcome || x.hsCode}`);
  const loi = [
    soNgan && `${soNgan} thông báo trong danh sách chỉ ghi số hiệu, tên hàng, mã kết luận; lý do phân loại và đường dẫn văn bản đã rút.`,
    con.length && `Còn ${con.length} thông báo cũ hơn không tả ở đây.`,
  ].filter(Boolean);
  return {
    items, ...(con.length ? { conLai: con.length, ...(con.length <= 40 ? { soHieuConLai: con } : {}) } : {}),
    ...(loi.length ? { ghiChu: `${loi.join(' ')} Xem đủ một thông báo: gửi số hiệu của nó (ví dụ 22687/TB-CHQ) vào ô mô tả hàng, hoặc gửi mô tả hàng để ra đúng thông báo cần.` } : {}),
  };
}

/** Kết quả tìm theo mô tả: trường nào của `precedent` trùng hệt bản ngoài thì bỏ bản trong. */
function gonKhop(m) {
  const { precedent = {}, ...ngoai } = m;
  const trung = Object.keys(precedent).filter((k) => JSON.stringify(precedent[k]) === JSON.stringify(ngoai[k]));
  return { ...boRong(ngoai), precedent: boRong(boKhoa(precedent, ['snapshotHash', 'retrievedAt', ...trung])) };
}

/** `/api/precedents` cho khách. */
function gonTienLe(p) {
  const ra = { ...p };
  if (Array.isArray(p.items)) Object.assign(ra, p.items.some((x) => x?.precedent) ? { items: p.items.map(gonKhop) } : gonDsTienLe(p.items));
  if (Array.isArray(p.tienLeAnhEmCungTieuDe?.items)) ra.tienLeAnhEmCungTieuDe = { ...p.tienLeAnhEmCungTieuDe, ...gonDsTienLe(p.tienLeAnhEmCungTieuDe.items) };
  for (const k of ['matches', 'ganKetQua']) if (Array.isArray(p[k])) ra[k] = p[k].map(gonKhop);
  return ra;
}

const capDu = (e) => ({
  ...boRong(boKhoa(e, ['group', 'nameEn', 'chapters', 'relatedIds', 'alsoIds', 'matchedBy', 'candidateHs', 'candidateInDeclared', 'candidateInCorrect', 'needsReview'])),
  ...boRong({ sourceRefs: (e.sourceRefs || []).map(boRong), precedents: (e.precedents || []).map((x) => chon(x, ['tbTchqNumber', 'hsCode', 'year'])) }),
});
const MAU_THUAN = ['mauThuanVoi', 'canhBaoMauThuanVi']; // hai mục cùng món mà mã đúng ngược nhau: bản gọn nào đưa mã cũng phải kèm
const capNgan = (e) => chon(e, ['id', 'nameVi', 'correctHs', 'declaredHs', 'essenceTestVi', 'verified', ...MAU_THUAN]);

/**
 * `/api/confusion-pairs` cho khách. `alerts` là chính các cặp đó kèm mức cảnh báo nên gộp làm một. Hỏi mã 6–8 số mà cặp chỉ trùng bốn số đầu ở phía mã hay
 * khai thì là món khác hay bị khai vào cùng nhóm: đưa xuống danh sách gọn kèm lý do, không bỏ im lặng.
 */
function gonCapDeNham(p) {
  if (p.entry) return { ...p, entry: capDu(p.entry) };
  if (!Array.isArray(p.entries) || !(p.hsCode || p.query)) return p;
  const { alerts = [], ...ra } = p;
  const laMonKhac = (e) => String(p.hsCode || '').replace(/\D/g, '').length >= 6 && e.side === 'declared' && e.matchedPrefix.length < 6;
  const con = p.entries.filter((e) => !alerts.some((a) => a.id === e.id));
  const ds = [...alerts.map((a) => ({ ...a, ...chon(p.entries.find((e) => e.id === a.id) || {}, MAU_THUAN) })), ...con.filter((e) => !laMonKhac(e))];
  const khac = con.filter(laMonKhac).map((e) => chon(e, ['id', 'nameVi', 'correctHs', 'verified', ...MAU_THUAN]));
  const { ds: entries, soNgan } = haiMuc(ds, capDu, capNgan);
  const conLai = ds.length - entries.length;
  return {
    ...ra, found: ds.length + khac.length > 0, total: ds.length + khac.length, entries,
    ...(conLai ? { conLai } : {}),
    ...(soNgan || conLai ? { ghiChu: `${[soNgan && `${soNgan} cặp chỉ ghi tên, mã và câu tách hai mã.`, conLai && `Còn ${conLai} cặp không nêu ở đây.`].filter(Boolean).join(' ')} Gửi kèm mô tả hàng để ra đúng cặp cần, đủ lý do và căn cứ.` } : {}),
    ...(khac.length ? { cungNhomBonSo: khac, ghiChuCungNhom: 'Các món này hay bị khai vào cùng nhóm bốn số với mã đang hỏi. Hàng cần khai là một trong số đó thì đối chiếu mã đúng ghi kèm; không phải thì bỏ qua.' } : {}),
  };
}

/** `/api/goi-bac`: lời người đọc luật viết ở điểm mơ hồ. Câu nào nhắc tệp, mã nút, luật soát trong kho thì bỏ cả ô; câu nói về hàng thì giữ. */
const RE_VIEC_KHO = /OZV|daTri|#\d{3,}|CEO|NEED_FACTS|jsonl?(?![\p{L}])|phu: ?true|DIEU_KIEN|SỬA|Soát Luật|(?<![\p{L}\d])M-\d\d|agent|TRỌNG TÀI|(?<![\p{L}])(?:prod|thợ|audit)(?![\p{L}])|(?:nhom|bieu|chuong|phan|sen):\d/u;
const gonGoiBac = (p) => (Array.isArray(p.diemMoHo) ? { ...p, diemMoHo: p.diemMoHo.map((m) => boKhoa(m, ['van', 'cachChot'].filter((k) => !m[k] || RE_VIEC_KHO.test(m[k])))) } : p);
/** `/api/demand`: `note` là lời ghi quyết định công khai của người trong nhà. */
const gonNhuCau = (p) => boKhoa(p, ['note']);

/** `/api/dispute-draft`: gói căn cứ hơn 100.000 ký tự là đồ của bước soạn; căn cứ đã dẫn nằm ở `evidence` từng luận điểm. Mỗi tiền lệ còn đủ để người khai mở văn bản và biết nó khớp tới đâu. */
function gonGiaiTrinh(p) {
  if (!laObj(p.goiCanCu)) return p;
  const tienLe = (ds) => [...new Map((ds || []).map((x) => [`${x.soHieu}|${x.maKetLuan}`, x]).reverse()).values()].reverse()
    .map((x) => ({ ...chon(x, ['soHieu', 'ngay', 'maKetLuan', 'khop', 'nguon']), tenHang: tenNgan(x.tenHang) }));
  const gon = (g) => ({ maHs: g.maHs, tienLe: { ...chon(g.tienLe || {}, ['trangThai', 'conLai']), items: tienLe(g.tienLe?.items), tienLeMaKhac: tienLe(g.tienLe?.tienLeMaKhac) } });
  return { ...boKhoa(p, ['rutGonChoLlm']), goiCanCu: Object.fromEntries(Object.entries(p.goiCanCu).map(([k, g]) => [k, laObj(g) ? gon(g) : g])) };
}

const KHOA_KHOP_THU_TUC = ['matchPatterns', 'matchedRaw', 'riskTiers', 'basisReviewedAt']; // máy dùng để chọn thủ tục
/**
 * `/api/tax` bản đủ. Bảng `legalDocs` chép lại văn bản đã kể ở các khối khác, nên chỉ giữ văn bản mà khối khác chỉ nhắc số hiệu, chưa nói tình trạng hiệu lực;
 * bỏ đường dẫn, bộ ban hành, ngày bắt đầu của văn bản đang áp dụng.
 * Không dồn các dòng đó vào `legalBasisRegistry`: bên nhận gom khối ấy thành văn bản quản lý mặt hàng, nghị định thuế lọt vào là báo nhầm.
 */
function gonThue(p) {
  if (!p.found || p.gon) return p;
  const daNoi = new Set((p.legalBasisRegistry?.citations || []).map((c) => `${c.soHieu} ${c.tinhTrang}`));
  for (const c of p.warnings?.legalCitations || []) if (c.registryStatus !== 'HET_HIEU_LUC_MOT_PHAN') daNoi.add(`${c.code} ${c.registryStatus}`);
  for (const r of (p.policyBasisReview?.items || []).flatMap((i) => i.replacedBy || [])) if (r.tinhTrang === 'CON_HIEU_LUC') daNoi.add(`${r.code} ${r.tinhTrang}`);
  const boNguon = (ds) => ds.map((x) => boKhoa(x, ['source']));
  return {
    ...p,
    ...(p.legalDocs ? { legalDocs: p.legalDocs.filter((d) => d.status && !daNoi.has(`${d.code} ${d.status}`))
      .map((d) => chon(d, ['code', 'titleVi', 'status', ...(d.status === 'CHUA_CO_HIEU_LUC' ? ['effectiveFrom'] : []), 'expiredFrom', 'replacedBy', 'partialRepeals'])) } : {}),
    ...(p.policyLines ? { policyLines: boNguon(p.policyLines) } : {}),
    ...(p.policyBasisReview?.items ? { policyBasisReview: { ...p.policyBasisReview, items: boNguon(p.policyBasisReview.items) } } : {}),
    ...(p.policyProcedures ? { policyProcedures: p.policyProcedures.map((x) => boKhoa(x, KHOA_KHOP_THU_TUC)) } : {}),
  };
}

/**
 * Người gọi có phải khách không: Cổng OZ, khoá dịch vụ ngoài danh sách nội bộ, và lượt công khai không khoá.
 * Máy phát triển chưa đặt khoá nào thì không có khái niệm khách, trả bản đủ.
 */
function laKhach(req) {
  if (serviceCaller(req) !== null) return !laNoiBoOz(req);
  if (!isApiTokenConfigured()) return false;
  return !process.env.HS_API_TOKEN || getBearerToken(req) !== process.env.HS_API_TOKEN;
}

/** Gọi một lần ngay sau bước xác thực: mọi `res.json` về sau của lượt khách đi qua boNoiBo; `gon` là bản gọn riêng của cổng. */
function locDauRaKhach(req, res, gon = (than) => than) {
  if (!laKhach(req) || typeof res?.json !== 'function') return;
  const gui = res.json.bind(res);
  res.json = (than) => gui(boNoiBo(laObj(than) ? gon(than) : than, res.statusCode >= 400 && res.statusCode < 500));
}

module.exports = { nhanNguonChoKhach, gonTienLe, gonCapDeNham, gonGoiBac, gonNhuCau, gonGiaiTrinh, gonThue, boNoiBo, laKhach, locDauRaKhach, RE_TEN_MO_HINH };
