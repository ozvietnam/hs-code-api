// POST /api/classify — áp mã HS theo phương pháp hs-code-vn (Pha 2).
// POST /api/declaration-check (rewrite → ?mode=check, #338): soát tờ khai — KÍN, xem lib/declaration-check.js.
// Body: { tenHang|name, chatLieu|material, congDung|purpose, chucNang?, nameZh?, specs?, facts?, supplierHs?{code,source,url},
//         dinhDanh?{frame,xacMinh} — kết quả /api/identify bên gọi ĐÃ có (chỉ nhận từ khoá dịch vụ; sai hình ⇒ bỏ qua) }
//   (đến từ OrderItem ERP: name, customerDescription→congDung, nameZh, ...)
// Trả: { results:[{hs, confidence, reason, tbTchq?}], girRulesApplied:[], missing:[], candidates, ms }

const { requireAuth, serviceCaller, laNoiBoOz } = require('../lib/auth');
const { withUsage } = require('../lib/usage-context');
const { withHangHoa } = require('../lib/llm-privacy');
const { withEvalHoldout, wantsEvalHoldout } = require('../lib/holdout');
const { requireAuthOrPublicLlm } = require('../lib/public-llm');
const { demLuotCongKhai } = require('../lib/public-llm-meter');
const { setCors, handleOptions } = require('../lib/cors');
const { classify } = require('../lib/classify');
const { extractSpecs } = require('../lib/extract-specs');
const { runDeclarationCheck, validateDeclarationCheckInput } = require('../lib/declaration-check');
const { acquireServiceSlot } = require('../lib/service-rate-limit');
const { ganHoSoClassify, chuanDinhDanh, cheDoHieuLuc: cheDoHoSoHieuLuc, ghiBoQua: ghiBoQuaHoSo } = require('../lib/ho-so/api');
// OZV-507 việc 1 — cache theo hash hồ sơ cho LƯỢT KHOÁ DỊCH VỤ (Postgres kín; lượt công khai không đụng).
const { cacheBat, khoaCache, docCache, ghiCache, donPhienBanCu, phienBanDuLieu } = require('../lib/classify-cache');
// OZV-1144 / OZV-1211 (G5 · OZV-760) — kho đáp án: HS_KHO_DAP_AN=off|shadow|on (mặc định off; on chỉ trả bản DUYET).
const { cheDoKhoDapAn, soiBong, traTuKho } = require('../lib/kho-dap-an');
// #2700 H-5/H-8, ozplugin#692 G-10: hợp đồng câu hỏi (factKey ổn định, ungVienPhanBiet, tacDongThue, uuTien/batBuoc) —
// chỉ THÊM trường vào nextAction.questions[], không đổi mã/trạng thái/thứ tự câu, không gọi LLM.
const { ganHopDongCauHoi } = require('../lib/hop-dong-cau-hoi');
const { ganHoiDapPhanVai } = require('../lib/tri-thuc/noi-s5-hoi-dap'); // S5 (#1830 P1b) — phân vai câu hỏi & bacDaChungMinh sau HS_HOI_DAP_PHAN_VAI (mặc định off)
const { hoiTruocBangGhepChuoi, trangThaiCau, boCauDaHoi, docTraLoiCoKhoa } = require('../lib/tri-thuc/noi-ghep-chuoi'); // S9 (ADR-0021) — hỏi dữ kiện trước động cơ sau HS_GHEP_CHUOI (mặc định off)
const { ganPhienBan } = require('../lib/phien-ban-dong-co'); // H-7 (#2700)
const { laKhach, locDauRaKhach } = require('../lib/dau-ra-khach');
const { xepBongTriThucEA, ghiBoQuaBongEA } = require('../lib/tri-thuc/bong-e-a'); // H3 (#2779) — chạy bóng E → A sau HS_BONG_TRI_THUC_E_A (mặc định off)
const { xepBongPheuH4, ghiBoQuaBongPheuH4 } = require('../lib/tri-thuc/bong-pheu-h4'); // OZV-2779 — chạy bóng Phễu 7 kênh + H4 sau HS_BONG_PHEU_7_KENH (mặc định off)
const { xepBongDieuTra, ghiBoQuaDieuTra, cheDoTraWebBuoc0, chuaTraDuoc } = require('../lib/tri-thuc/noi-dieu-tra'); // #3228 — Bước 0 tra web: chạy bóng sau khi trả lời, sau HS_BUOC_0_DIEU_TRA (mặc định off)
const { tachChuoiBoSung, taoKhoaLuot, tomTatPhanHoiLuot, ghiNhoLuotHoi, layNhoLuotHoi, matNhoLuotHoi, dauHoSo, hetLuotHoi, oKhachDap, luaChonCuaKhach, cauDaRo } = require('../lib/doc-tra-loi-bo-sung');
const { laThamSoGon, mapClassifyPayloadGon } = require('../lib/tax-mapper');

/** `supplierHs`: {code, source?, url?} hoặc chuỗi mã. Trả null khi không đủ 6 chữ số. */
function parseSupplierHs(v) {
  if (!v) return null;
  const o = typeof v === 'object' ? v : { code: v };
  const code = String(o.code || '').replace(/\D/g, '').slice(0, 10);
  if (code.length < 6) return null;
  const url = String(o.url || '').trim().slice(0, 300);
  return { code, source: String(o.source || '').trim().slice(0, 40) || null, url: /^https?:\/\//i.test(url) ? url : null };
}

// ── Cửa trả lời khi HẾT GIỜ (OZV-713) ────────────────────────────────────────────────────────────────────────────
// Cloudflare cắt lượt ~100 s và trả chuỗi `error code: 524` (KHÔNG phải JSON) ⇒ bên gọi parse JSON là ném lỗi và
// đếm thành "lỗi AI". Trần dưới đây ngắn hơn trần Cloudflare để handler TỰ trả lời bằng JSON thật.
// Ngân sách động cơ (CLASSIFY_BUDGET_MS, mặc định 85000 — OZV-1314) vẫn là trần MỀM khi bên gọi không nói gì.
// OZV-771: trần này được truyền xuống động cơ làm `hanChotMs` (xem `chay()` bên dưới) — động cơ lấy hạn NGẮN HƠN
// giữa hai bên, co hạn từng bước AI và dừng lặp sớm để trả cái nó đã có. Cửa dưới đây vẫn giữ làm lưới chốt cuối
// (lượt đã quá hạn không huỷ được giữa chừng), nhưng bình thường động cơ phải về trước khi cửa chạm trần.
const TRAN_MS_MAC_DINH = 85000;
// OZV-1260: trần CỨNG — env `HS_CLASSIFY_TRAN_MS` chỉ được HẠ (canary/local), không được NÂNG trên mức này.
// Cloudflare cắt ~100 s; nếu Coolify lỡ đặt 180000/300000 thì cửa cũ không kịp trả 503 QUA_GIO ⇒ client thấy 0-byte.
let TRAN_MS_TOI_DA = TRAN_MS_MAC_DINH;
function tranMs() {
  const v = Number(process.env.HS_CLASSIFY_TRAN_MS);
  if (!Number.isFinite(v) || v <= 0) return TRAN_MS_MAC_DINH;
  return Math.min(v, TRAN_MS_TOI_DA);
}

/**
 * OZV-1363 / A3: gắn `phases` ngoài engine để đo khe prod (wall − engine.ms).
 * `classifyMs` / `ganHoSoMs` là mốc bọc quanh bước sau classifyLoop; `afterEngineMs` = ms − engine.ms.
 * Không đổi mã/status — chỉ đo.
 */
function kemPhasesNgoaiEngine(phanHoi, started, moc = {}) {
  if (!phanHoi || typeof phanHoi !== 'object') return phanHoi;
  const ms = Date.now() - started;
  const engineMs = Number(phanHoi?.engine?.ms);
  const goc = (phanHoi.phases && typeof phanHoi.phases === 'object' && !Array.isArray(phanHoi.phases))
    ? { ...phanHoi.phases }
    : {};
  if (Number.isFinite(moc.classifyMs)) goc.classifyMs = Math.max(0, Math.round(moc.classifyMs));
  if (Number.isFinite(moc.ganHoSoMs)) goc.ganHoSoMs = Math.max(0, Math.round(moc.ganHoSoMs));
  if (Number.isFinite(engineMs)) goc.afterEngineMs = Math.max(0, Math.round(ms - engineMs));
  return { ...phanHoi, ms, phases: goc };
}
/**
 * Chạy `p` trong hạn `ms`: trả `{ quaGio: true }` khi hết giờ, ngược lại chuyển tiếp kết quả/lỗi y như cũ.
 *
 * GIỚI HẠN ĐÃ BIẾT (OZV-756, ghi lại để đừng ai vá nhầm lần nữa): `setTimeout` là macrotask, chỉ bắn khi event
 * loop rảnh. Nếu đường chạy chiếm CPU ĐỒNG BỘ vắt qua mốc trần thì cửa này KHÔNG cắt được — lượt vẫn trả muộn
 * đúng bằng lúc CPU nhả. Trong một tiến trình Node không có cách nào cắt việc đồng bộ của chính nó; muốn cắt
 * thật phải ở tầng ngoài (proxy / tiến trình khác). Cửa này chỉ bảo đảm MỘT điều, và đó là mục đích gốc của
 * OZV-713: khi quá hạn thì bên gọi nhận JSON thật (503 QUA_GIO) thay vì chuỗi `error code: 524` của Cloudflare.
 *
 * ĐÃ THỬ VÀ BỎ: chốt thêm bằng `Date.now()` sau khi race. Đồng hồ là giờ TƯỜNG, không phải giờ CPU của lượt này
 * ⇒ một lượt khác chặn CPU làm lượt đang chạy ngon bị gắn nhãn quá giờ và VỨT kết quả đã có (đo: lượt việc riêng
 * 100 ms, trần 1000 ms ⇒ main 200 có results, bản vá 503). Mà nó cũng không rút ngắn thời gian trả lời thật
 * (trần 1000 ms, chặn CPU 3000 ms ⇒ vẫn trả ở 3002 ms). Bắt oan mà không chữa được bệnh ⇒ gỡ.
 */
async function trongHan(p, ms) {
  // Hạn đã tiêu hết trước khi chạy: trả ngay, KHÔNG đặt hẹn giờ âm (Node cảnh báo TimeoutNegativeWarning rồi tự hạ
  // xuống 1 ms — dựa vào đó là may rủi). Vẫn để `p` chạy nền như mọi lượt quá hạn khác.
  if (ms <= 0) { Promise.resolve(p).catch(() => {}); return { quaGio: true }; }
  let hen;
  const het = new Promise((r) => { hen = setTimeout(() => r({ quaGio: true }), ms); if (hen.unref) hen.unref(); });
  try {
    const kq = await Promise.race([Promise.resolve(p).then((v) => ({ v }), (loi) => ({ loi })), het]);
    if (kq.quaGio) return kq;
    if (kq.loi) throw kq.loi; // Lỗi thật vẫn ném như cũ (C1/C2: cửa quá giờ không nuốt lỗi).
    return kq;
  } finally { clearTimeout(hen); }
}
/** Thân JSON thật cho lượt quá giờ — 503 + trangThai QUA_GIO. Không có `results`: chưa chốt được mã nào.
 * OZV-1520: khi debug=true, đính kèm `engine` = chụp số đo SỐNG của động cơ (phases r1/gather/llm/embed,
 * llm: timeoutMs từng bước + mạch đang mở, dangChay: mắt xích đang chạy kèm ms) — trước giờ số đo chỉ nằm
 * trong closure động cơ và bị vứt đúng lúc chậm nhất, mất đúng dữ liệu cần để định vị mắt xích >10 s của A3.
 * Không debug ⇒ không có khoá `engine`, thân JSON byte-for-byte như bản trước. */
function traLoiQuaGio(res, { ms, tranMs: tran, attrs, engine }) {
  return res.status(503).json({
    trangThai: 'QUA_GIO',
    thongDiep: 'Chưa chốt được mã trong thời gian cho phép, mời thử lại hoặc mô tả rõ hơn (thêm chất liệu, công dụng).',
    ms,
    tranMs: tran,
    attrs,
    ...(engine ? { engine } : {}),
  });
}

/** OZV-1520: lấy chụp số đo sống khi QUA_GIO — chỉ khi debug; động cơ (engine-loop) gắn doTienTrinh.chup.
 * Động cơ cũ/chưa kịp gắn/lượt không qua engine ⇒ undefined ⇒ phản hồi giữ shape như cũ. Lỗi chụp ⇒ undefined, không làm hỏng 503. */
function chupSoDo(debug, tienTrinh) {
  if (!debug || !tienTrinh || typeof tienTrinh.chup !== 'function') return undefined;
  try { return tienTrinh.chup(); } catch { return undefined; }
}

async function handler(req, res) {
  setCors(res, req, { publicRead: true }); // khuyết danh giữ CORS "*" như trước Pha 0; có Authorization thì theo danh sách nguồn
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed — dùng POST' });
  }
  locDauRaKhach(req, res); // d2 (#3233): khách không nhận số đo và tên mô hình; bọc TRƯỚC lớp gọn/phiên bản bên dưới
  // POST /api/declaration-check (rewrite → ?mode=check, #338): soát tờ khai. KÍN — chỉ khoá dịch vụ / HS_API_TOKEN,
  // KHÔNG theo chế độ mở công khai của classify (dữ liệu tờ khai của khách).
  if (String(req.query?.mode || '') === 'check') return declarationCheck(req, res);
  // Chế độ phụ ?mode=extract_specs (/api/extract-specs) KHÔNG nằm trong 4 endpoint mở công khai → vẫn Bearer-only.
  const extractMode = String(req.query?.mode || '') === 'extract_specs';
  if (extractMode ? requireAuth(req, res) : requireAuthOrPublicLlm(req, res)) return;
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body' }); }
  }

  // #3086: cờ gon/compact chỉ áp cho phản hồi HTTP 200 ở bước đóng gói cuối (sau ganPhienBan),
  // không làm nhiễm classify_cache, kho đáp án, chạy bóng hay lưu lượt hỏi.
  const chonThamSo = (a, b) => (typeof a === 'boolean' || (a != null && String(a).trim() !== '') ? a : b);
  const gon = !extractMode && laThamSoGon(
    chonThamSo(req.query?.compact, body?.compact),
    chonThamSo(req.query?.gon, body?.gon),
  );
  // Loại bỏ gon/compact khỏi bản sao body đưa vào hoiTruocBangGhepChuoi và ganHopDongCauHoi
  // để thuocKenhChuTuDo (danh sách trắng trong noi-ghep-chuoi.js) không bị chặn khi caller gửi { tenHang, gon: true }.
  const bodyKhongGon = (body && typeof body === 'object' && !Array.isArray(body) && ('gon' in body || 'compact' in body))
    ? Object.fromEntries(Object.entries(body).filter(([k]) => k !== 'gon' && k !== 'compact'))
    : body;

  // H-7 (#2700): mọi phản hồi classify có results[] mang thêm engineVersion + onDinh (lib/phien-ban-dong-co.js). Chỉ THÊM
  // trường; phản hồi lỗi / quá giờ / extract_specs giữ nguyên. Gắn ở MỘT chỗ để mọi nhánh trả (cache, kho, động cơ) đều có.
  if (!extractMode && typeof res.json === 'function') {
    let httpStatus = typeof res.statusCode === 'number' && res.statusCode > 0 ? res.statusCode : 200;
    if (typeof res.status === 'function') {
      const statusGoc = res.status.bind(res);
      res.status = (code) => {
        httpStatus = code;
        return statusGoc(code);
      };
    }
    const jsonGoc = res.json.bind(res);
    res.json = (p) => {
      const coPhienBan = ganPhienBan(p);
      if (
        gon
        && httpStatus === 200
        && coPhienBan
        && typeof coPhienBan === 'object'
        && !coPhienBan.error
        && coPhienBan.trangThai !== 'QUA_GIO'
      ) {
        return jsonGoc(mapClassifyPayloadGon(coPhienBan));
      }
      return jsonGoc(coPhienBan);
    };
  }

  // POST /api/extract-specs (rewrite → ?mode=extract_specs): rút thông số chuẩn từ chữ
  // tiếng Trung + chữ OCR ozsource gửi sang. Gộp vào function này theo pattern routes.json.
  // Chữ trang/ảnh sản phẩm = THÔNG TIN HÀNG, không còn riêng tư khi QT bật HS_KHACH_MO_CHUOI_AI (OZV-754, thay L0a #546).
  if (String(req.query?.mode || '') === 'extract_specs') {
    const hasText = body && (body.titleZh || (Array.isArray(body.specsZh) ? body.specsZh.length : body.specsZh) || (Array.isArray(body.imageTexts) && body.imageTexts.length));
    if (!hasText) {
      return res.status(400).json({ error: 'Cần ít nhất một trong: titleZh, specsZh, imageTexts[{url,text}]' });
    }
    try {
      const started = Date.now();
      const result = await withHangHoa(() => extractSpecs(body));
      return res.status(200).json({ ...result, ms: Date.now() - started });
    } catch (e) {
      return res.status(502).json({ error: 'Extract specs failed', detail: String(e.message).slice(0, 240) });
    }
  }

  const attrs = {
    // structured attrs tuỳ chọn từ ERP (vd { voltage:"220V", gsm:"80" }) — registry sẽ honor.
    // 6 field VN chuẩn dưới đây luôn thắng để giữ shape ổn định.
    ...(body?.attributes && typeof body.attributes === 'object' && !Array.isArray(body.attributes) ? body.attributes : {}),
    tenHang: (body?.tenHang || body?.name || body?.productName || '').trim(),
    chatLieu: body?.chatLieu || body?.material || null,
    congDung: body?.congDung || body?.purpose || body?.customerDescription || null,
    chucNang: body?.chucNang || null,
    nameZh: body?.nameZh || null,
    specs: body?.specs || body?.technicalSpec || null,
    // Dữ kiện có bằng chứng từ phiếu hồ sơ khai báo [{key,labelVi,valueVi,evidence}] — nguồn căn cứ.
    facts: Array.isArray(body?.facts) ? body.facts.slice(0, 30) : [],
    // Mã HS nhà cung cấp tự khai trên trang sản phẩm (made-in-china, 09/10/2026): mã TQ 8–10 số, chỉ 6 số đầu
    // theo HS quốc tế → MỘT nguồn kiểm chứng ở cấp nhóm, không phải đáp án. Phòng thủ: chỉ chữ số, ≥ 6.
    supplierHs: parseSupplierHs(body?.supplierHs),
  };

  // #2517: thông số bên gọi gửi dạng ĐỐI TƯỢNG (Cổng OZ: thongSo → attributes) thành chữ để động cơ đọc được.
  // L1 — MỘT chỗ chặn duy nhất, cờ HS_THONG_SO_VAO_HO_SO mặc định TẮT: chỉ khi bật mới gán attrs.thongSoKhach (cổng tất
  // chotDong8 / sổ tay / tiêu chí 6 số qua productText, lọc câu hỏi qua hoSoChu, groundingSourceOf đều đọc trường này),
  // nối vào `specs` (LLM hai động cơ thấy) và nối cụm kỹ thuật bị rơi vào searchTextVi (#2695). Tắt = như main.
  const { thongSoKhach: dungThongSoKhach, noiCumKyThuat } = require('../lib/thong-so-khach');
  const batThongSoKhach = /^(on|1|true|yes)$/i.test(String(process.env.HS_THONG_SO_VAO_HO_SO || '').trim());
  const laObjThuan = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
  const chuKhongRong = (v) => (typeof v === 'string' ? v.trim() : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));
  if (batThongSoKhach) {
    const attrObj = laObjThuan(body?.attributes) ? body.attributes : null;
    const tsObj = laObjThuan(body?.thongSo) ? body.thongSo : null;
    const BO_QUA_GOP = new Set(['__proto__', 'constructor', 'prototype', 'tenHang', 'name', 'productName', 'chatLieu', 'material', 'congDung', 'purpose', 'customerDescription', 'chucNang', 'nameZh', 'tenHangZh', 'specs', 'technicalSpec', 'facts', 'supplierHs', 'thongSoKhach', 'dinhDanh', 'boQuaCache', 'tier', 'auto', 'debug', 'duKien']);
    if (tsObj) {
      for (const [k, v] of Object.entries(tsObj)) {
        if (BO_QUA_GOP.has(k)) continue;
        if (attrs[k] != null && String(attrs[k]).trim() !== '') continue;
        if (v != null && (typeof v !== 'string' || v.trim() !== '')) attrs[k] = v;
      }
    }
    if (!chuKhongRong(attrs.nameZh)) {
      const zh = chuKhongRong(body?.tenHangZh) || chuKhongRong(attrObj?.tenHangZh) || chuKhongRong(attrObj?.nameZh) || chuKhongRong(tsObj?.tenHangZh) || chuKhongRong(tsObj?.nameZh);
      if (zh) attrs.nameZh = zh;
    }
    if (!chuKhongRong(attrs.chatLieu)) {
      const cl = chuKhongRong(attrObj?.chatLieu) || chuKhongRong(attrObj?.material) || chuKhongRong(tsObj?.chatLieu) || chuKhongRong(tsObj?.material);
      if (cl) attrs.chatLieu = cl;
    }
    if (!chuKhongRong(attrs.congDung)) {
      const cd = chuKhongRong(attrObj?.congDung) || chuKhongRong(attrObj?.purpose) || chuKhongRong(attrObj?.customerDescription) || chuKhongRong(tsObj?.congDung) || chuKhongRong(tsObj?.purpose) || chuKhongRong(tsObj?.customerDescription);
      if (cd) attrs.congDung = cd;
    }
    if (!chuKhongRong(attrs.chucNang)) {
      const cn = chuKhongRong(attrObj?.chucNang) || chuKhongRong(tsObj?.chucNang);
      if (cn) attrs.chucNang = cn;
    }
    if (!chuKhongRong(attrs.specs)) {
      const sp = chuKhongRong(attrObj?.specs) || chuKhongRong(attrObj?.technicalSpec) || chuKhongRong(tsObj?.specs) || chuKhongRong(tsObj?.technicalSpec);
      if (sp) attrs.specs = sp;
    }
  }
  const thongSoKhach = batThongSoKhach ? dungThongSoKhach(body) : null;
  if (thongSoKhach) {
    attrs.thongSoKhach = thongSoKhach;
    if (!String(attrs.specs || '').includes(thongSoKhach)) attrs.specs = [attrs.specs, thongSoKhach].filter(Boolean).join('\n');
  }

  // Resolver attrs: canonical + aliasVi từ attributes.json
  try {
    const REG = require('../data/attributes.json').attributes || {};
    for (const [canon, def] of Object.entries(REG)) {
      const v = body?.[canon] ?? (def.aliasVi ? body?.[def.aliasVi] : undefined);
      if (v != null && String(v).trim() !== '') attrs[canon] = String(v).trim();
    }
  } catch { /* registry optional at runtime */ }
  if (!attrs.tenHang || attrs.tenHang.length < 2) {
    return res.status(400).json({ error: 'tenHang (tên hàng) bắt buộc, tối thiểu 2 ký tự' });
  }

  // tier: "auto" của NV (body.auto=true hoặc tier="premium") → Gemini trả phí (nhanh+chính xác); mặc định MiniMax $0
  const tier = (body?.tier === 'premium' || body?.auto === true) ? 'premium' : 'standard';
  // #425: debug (body.debug=true hoặc ?debug=1) → engine.log + engine.llm (timeout theo bước, mạch đang mở).
  // OZV-826: debug.llm thêm boQua/loiChuoiChinh khi chuỗi chính lỗi/bỏ qua mà tầng dự phòng vẫn thắng. Không lộ khoá.
  const debug = body?.debug === true || String(req.query?.debug || '') === '1';

  try {
    const started = Date.now();
    const tran = tranMs(); // OZV-713: trần trả lời, ngắn hơn trần Cloudflare (~100 s) — xem trongHan/traLoiQuaGio.
    // Khoá dịch vụ có tên (Cổng ozplugin…) nhận thêm `usage` để tính phí; công khai / HS_API_TOKEN thì không.
    // Bench chống rò (R5): header X-OZ-Eval-Holdout: 1 → kho tiền lệ Oz bỏ tập giữ riêng trong lượt này. Chỉ bớt ngữ cảnh.
    const run = wantsEvalHoldout(req) ? (fn) => withEvalHoldout(fn) : (fn) => fn();
    // L1-5d (#648): cờ HS_HO_SO=on + mã top thuộc lát 1 ⇒ thêm `hoSo`, khối `ecus` sinh bằng vietMoTa; off/shadow ⇒ kết quả y cũ.
    // Trường mới của bên gọi (loaiToKhai, manufacturer…) chỉ đi vào động cơ hồ sơ, không vào `attrs` của phản hồi.
    const attrsHoSoGoc = { ...attrs, loaiToKhai: body?.loaiToKhai, manufacturer: body?.manufacturer, dimensions: body?.dimensions, condition: body?.condition, packaging: body?.packaging, brand: body?.brand, model: body?.model, duKien: body?.duKien };
    const attrsHoSo = batThongSoKhach ? {
      ...attrsHoSoGoc,
      manufacturer: body?.manufacturer || attrs.nhaSanXuat || attrs.manufacturer,
      dimensions: body?.dimensions || attrs.kichThuoc || attrs.dimensions,
      brand: body?.brand || attrs.nhanHieu || attrs.thuongHieu || attrs.brand,
      model: body?.model || attrs.model,
    } : attrsHoSoGoc;
    // #725-45: kenhGoi = tên khoá dịch vụ (null = công khai/HS_API_TOKEN) — chỉ ERP (có nút "Áp mã") nhận câu "bấm Áp mã lại".
    const kenhGoi = serviceCaller(req);
    const tenHangTruocGc = attrs.tenHang;
    const khoaLuotNay = taoKhoaLuot({ kenhGoi, tier, tenHang: tenHangTruocGc });
    const dauHoSoNay = dauHoSo(bodyKhongGon);
    const luotCungTen = layNhoLuotHoi(khoaLuotNay); // khách bấm ô (facts[]) thì tên hàng giữ nguyên: câu đã hỏi nằm ở lượt cùng tên
    const luuLuotNeuHoi = (phanHoi) => {
      ghiNhoLuotHoi(khoaLuotNay, phanHoi, attrs.facts, dauHoSoNay);
      return phanHoi;
    };
    // Định danh bên gọi đã có sẵn (Cổng OZ gọi /api/identify trước): dùng lại ở bước nghiên cứu của hồ sơ thay vì định danh
    // lại từ đầu. CHỈ nhận từ khoá dịch vụ — trường này chứa URL để máy mở lại, không nhận từ lượt công khai/HS_API_TOKEN.
    // Sai hình ⇒ null ⇒ hành vi cũ. Chỉ đi vào động cơ hồ sơ (attrsHoSo); KHÔNG vào `attrs`, KHÔNG vào động cơ phân loại.
    const dinhDanh = kenhGoi !== null ? chuanDinhDanh(body?.dinhDanh) : null;
    if (dinhDanh) attrsHoSo.dinhDanh = dinhDanh;
    const { goc: gocTenHang, boSungList, cauGhep } = tachChuoiBoSung(tenHangTruocGc);
    const lichSuLuot = []; let demSong = true; // đệm lỗi hay quá hạn một lần thì thôi hỏi đệm cả lượt này, khỏi chờ thêm mỗi lần bổ sung 2 giây
    if (boSungList.length) {
      let tichLuy = gocTenHang;
      for (let i = 0; i < boSungList.length; i += 1) {
        let snap = layNhoLuotHoi(taoKhoaLuot({ kenhGoi, tier, tenHang: tichLuy }));
        if (!snap && demSong && kenhGoi !== null && cacheBat() && !debug && !wantsEvalHoldout(req) && body?.boQuaCache !== true) {
          try {
            const dinhDanhVaoKhoaTam = dinhDanh && cheDoHoSoHieuLuc({ noiBo: laNoiBoOz(req), caller: kenhGoi }) === 'on' ? dinhDanh : undefined;
            const kCache = khoaCache({ ...attrs, tenHang: tichLuy }, { ...attrsHoSo, tenHang: tichLuy, dinhDanh: dinhDanhVaoKhoaTam }, { tier, kenhGoi, noiBo: laNoiBoOz(req), traWeb: cheDoTraWebBuoc0() === 'on' });
            const tramTruoc = await docCache(kCache, phienBanDuLieu(), { khiLoi: () => { demSong = false; } });
            if (tramTruoc) snap = tomTatPhanHoiLuot(ganHopDongCauHoi(tramTruoc, { attrs: { ...attrs, tenHang: tichLuy }, body: bodyKhongGon }));
          } catch { /* giữ null */ }
        }
        lichSuLuot.push(snap);
        tichLuy = `${tichLuy} | Bổ sung: ${boSungList[i]}`;
      }
    }
    const matNho = matNhoLuotHoi({ facts: attrs.facts, lichSuLuot, cauGhep, luotCungTen });
    // S9 (ADR-0021) — cờ HS_GHEP_CHUOI mặc định TẮT. Bật: lượt của kênh chữ tự do qua Cổng được bộ ghép chuỗi xét TRƯỚC động cơ
    // (0 lượt LLM). Còn câu dữ kiện đáng hỏi thì trả NEED_FACTS ngay; không thì động cơ chạy như cũ và phản hồi mang thêm khối
    // `ghepChuoi`. Tắt hoặc lượt ngoài kênh: `gc` là null, mọi dòng dưới đây cho đầu ra y như trước.
    const gc = await hoiTruocBangGhepChuoi({ attrs, kenhGoi, body: bodyKhongGon, debug, holdout: wantsEvalHoldout(req), lichSuLuot });
    // Câu nào còn được hỏi (trangThaiCau): mỗi lời đáp của khách đi cùng các câu đã gửi ngay trước nó; lượt không còn nhớ thì không tính.
    const luotHoi = [
      ...((gc && gc.cauDaHoi) || []).map((cau) => ({ cau: [{ cau }] })),
      ...boSungList.map((dap, i) => ({ dap, cau: cauGhep[i] ? [{ cau: cauGhep[i] }] : lichSuLuot[i]?.questions || [] })),
    ];
    const hoiNgay = gc && gc.hoiNgay && trangThaiCau(gc.than.nextAction.questions[0], luotHoi) === 'MOI';
    if (hoiNgay) ghiBoQuaDieuTra({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'ghep-chuoi');
    if (hoiNgay) return res.status(200).json(luuLuotNeuHoi({ ...gc.than, attrs, usage: [], ms: Date.now() - started }));
    const oDap = [...oKhachDap({ khoaLuot: khoaLuotNay, facts: attrs.facts, lichSuLuot, luotCungTen }), ...[...docTraLoiCoKhoa(bodyKhongGon?.traLoiGhepChuoi).keys()].map((key) => ({ key }))];
    const luaChon = luaChonCuaKhach({ khoaLuot: khoaLuotNay, facts: attrs.facts, boSungList, lichSuLuot, luotCungTen });
    const kemGhepChuoi = (than) => ({ ...boCauDaHoi(than, luotHoi, [...oDap, ...cauDaRo(than?.nextAction?.questions, luaChon)]), ...(gc && gc.khoi ? { ghepChuoi: gc.khoi } : {}) });
    // Động cơ đọc tên hàng kèm từng cặp câu hỏi và câu trả lời, thay cho chuỗi "| Bổ sung: có" không có ngữ cảnh.
    if (gc && gc.tenHangChoDongCo) {
      attrs.tenHang = gc.tenHangChoDongCo; attrsHoSo.tenHang = gc.tenHangChoDongCo;
      // Tên mới có thêm đoạn trả lời câu có khoá: xếp lại để mỗi đoạn đi cùng đúng câu nó trả lời.
      const cu = lichSuLuot.splice(0);
      lichSuLuot.push(...gc.nguonTraLoi.map((n) => (n.khoa ? { status: 'NEED_FACTS', hs: '', questions: [{ khoa: n.khoa, factKey: n.khoa, options: null }] } : cu[n.viTri] || null)));
    }
    // Bản sao attrs cho phản hồi HTTP (sau classify & khoaCache): điền nameZh từ tenHangZh/nameZh trong body nếu đang null (#2956 mục 2).
    const tenHangZhGui = chuKhongRong(body?.tenHangZh)
      || chuKhongRong(laObjThuan(body?.attributes) ? body.attributes.tenHangZh : null)
      || chuKhongRong(laObjThuan(body?.attributes) ? body.attributes.nameZh : null)
      || chuKhongRong(laObjThuan(body?.thongSo) ? body.thongSo.tenHangZh : null)
      || chuKhongRong(laObjThuan(body?.thongSo) ? body.thongSo.nameZh : null);
    const attrsTraVe = (!attrs.nameZh && tenHangZhGui) ? { ...attrs, nameZh: tenHangZhGui } : attrs;
    // OZV-771: nói cho động cơ biết hạn chót THẬT của lượt HTTP này (= trần trả lời). Động cơ tự co hạn từng bước
    // AI và dừng lặp sớm để trả cái nó đã có, thay vì tự cho mình 285 s rồi chạy tiếp sau khi cửa đã trả 503.
    // OZV-1363: bấm giờ classify vs ganHoSo — gắn vào phases khi trả JSON (đo khe ngoài engine).
    const mocPhases = { classifyMs: null, ganHoSoMs: null };
    // OZV-1520: hộp chứa cho động cơ gắn hàm chụp số đo sống (doTienTrinh.chup) — dùng khi QUA_GIO + debug.
    // Object rỗng vô hại với mọi động cơ không biết đến nó; không đổi opts nào khác, không đổi đáp án.
    const tienTrinh = {};
    const chay = async (quyen) => {
      const t0 = Date.now();
      const kq = await classify(attrs, { tier, debug, kenhGoi, choKhach: laKhach(req), hanChotMs: started + tran, doTienTrinh: tienTrinh, hetLuotHoi: hetLuotHoi(lichSuLuot, luotCungTen, dauHoSoNay), ...(lichSuLuot.length ? { lichSuLuot } : {}), ...(luotCungTen ? { luotCungTen } : {}) });
      // #2695: tên chuẩn của vòng 1 có thể bỏ cụm số + đơn vị kỹ thuật khách đã ghi ("2.2w") — nối lại vào chữ tìm kiếm
      // của phản hồi (chỉ phản hồi; không vào động cơ, không vào prompt). Sau cùng cờ HS_THONG_SO_VAO_HO_SO (tắt = như main).
      if (batThongSoKhach) noiCumKyThuat(kq, attrs);
      const t1 = Date.now();
      const out = await ganHoSoClassify(kq, attrsHoSo, quyen);
      const t2 = Date.now();
      mocPhases.classifyMs = t1 - t0;
      mocPhases.ganHoSoMs = t2 - t1;
      return out;
    };
    if (serviceCaller(req) !== null) {
      // OZV-754: classify chỉ mang THÔNG TIN HÀNG (tên, chất liệu, công dụng…) — withHangHoa: đủ chuỗi dự phòng
      // khi QT bật HS_KHACH_MO_CHUOI_AI, mặc định giữ #237 J1. (declaration-check ?mode=check vẫn withPrivateData — tờ khai.)
      // OZV-507 việc 1 — cache kết quả theo hash hồ sơ (đã đo bước 0: 13,6% lượt trùng ≥ 10%, OZV-511).
      // Chỉ khoá dịch vụ; debug/holdout đổi shape + ngữ cảnh ⇒ bỏ qua cache. Lượt cold giữ nguyên hành vi
      // (không đụng dòng nào phía trên); lượt trúng trả nguyên phản hồi + cached:true, KHÔNG gọi LLM.
      const dungCache = cacheBat() && !debug && !wantsEvalHoldout(req);
      // #2701 mục 1 — "Áp mã lại" (ERP qua Cổng OZ): `boQuaCache: true` CHỈ nhận từ khoá dịch vụ (nhánh này đã là
      // serviceCaller !== null; lượt công khai không vào đây ⇒ trường bị bỏ qua lặng lẽ). Chỉ bỏ ĐỌC classify-cache và
      // ĐỌC kho đáp án; vẫn GHI kết quả mới (dòng cache cũ bị đè). Không đổi hình dạng phản hồi (khác debug).
      const boQuaDoc = body?.boQuaCache === true;
      // OZV-1144 / OZV-1211 — kho đáp án: shadow|on ghi sau động cơ (fire-and-forget); on còn đọc TRƯỚC và trả DUYET.
      // Bỏ qua debug/holdout (điều 7 mục 3 thiết kế). Lọc riêng tư nằm trong lib/kho-dap-an.js.
      const cheDoKho = cheDoKhoDapAn();
      const ghiKho = (cheDoKho === 'shadow' || cheDoKho === 'on') && !debug && !wantsEvalHoldout(req);
      const dungKhoOn = cheDoKho === 'on' && !debug && !wantsEvalHoldout(req);
      const dauVaoKho = (ghiKho || dungKhoOn)
        ? { ...attrs, thuongHieu: body?.thuongHieu || body?.brand || null, model: body?.model || null, xuatXu: body?.xuatXu || body?.origin || null }
        : null;
      const chayBong = (ketQua, soLuotLlm) => {
        if (!ghiKho) return;
        soiBong(dauVaoKho, ketQua, { tier, quaGio: Date.now() - started >= tran, soLuotLlm }).catch(() => {});
      };
      const pb = phienBanDuLieu();
      if (dungKhoOn && dauVaoKho && !boQuaDoc) {
        const tra = await traTuKho(dauVaoKho, { tier, phienBan: pb, debug, holdout: wantsEvalHoldout(req) });
        if (tra.hit && tra.phanHoi) {
          // Chạy bóng hồ sơ: lượt trả từ kho đáp án không dựng hồ sơ ⇒ để lại một dòng `boQua` (chỉ số đo, không đổi phản hồi).
          ghiBoQuaHoSo('classify', tra.phanHoi.results?.[0]?.hs, { noiBo: laNoiBoOz(req), caller: kenhGoi }, 'kho-dap-an');
          ghiBoQuaBongEA({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'kho-dap-an', tra.phanHoi.results?.[0]?.hs);
          ghiBoQuaBongPheuH4({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'kho-dap-an', tra.phanHoi.results?.[0]?.hs);
          ghiBoQuaDieuTra({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'kho-dap-an');
          return res.status(200).json(kemGhepChuoi(ganHoiDapPhanVai({
            ...ganHopDongCauHoi(tra.phanHoi, { attrs, body: bodyKhongGon }), attrs: attrsTraVe, usage: [], ms: Date.now() - started,
            khoDapAn: true, phienBanDuLieu: pb,
          }, { kenh: 'classify' })));
        }
      }
      // dinhDanh chỉ đổi được phản hồi khi hồ sơ ở chế độ 'on' cho lượt này (khối hoSo/ecus). off/shadow: phản hồi y hệt
      // dù có hay không ⇒ dùng chung dòng cache (không làm rớt tỉ lệ trúng); 'on': vào khoá ⇒ hai kết quả không đè nhau.
      const dinhDanhVaoKhoa = dinhDanh && cheDoHoSoHieuLuc({ noiBo: laNoiBoOz(req), caller: kenhGoi }) === 'on' ? dinhDanh : undefined;
      const khoa = dungCache
        ? khoaCache(attrs, { ...attrsHoSo, dinhDanh: dinhDanhVaoKhoa }, { tier, kenhGoi, noiBo: laNoiBoOz(req), traWeb: cheDoTraWebBuoc0() === 'on' })
        : null;
      if (dungCache && !boQuaDoc && demSong) {
        const tram = await docCache(khoa, pb);
        if (tram) {
          chayBong(tram, 0);
          // Chạy bóng hồ sơ: lượt trúng cache không dựng hồ sơ ⇒ để lại một dòng `boQua` (chỉ số đo, không đổi phản hồi).
          ghiBoQuaHoSo('classify', tram.results?.[0]?.hs, { noiBo: laNoiBoOz(req), caller: kenhGoi }, 'cache');
          ghiBoQuaBongEA({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'cache', tram.results?.[0]?.hs);
          ghiBoQuaBongPheuH4({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'cache', tram.results?.[0]?.hs);
          ghiBoQuaDieuTra({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'cache');
          // Trúng cache: không có lượt LLM nào ⇒ usage rỗng (không tính phí token cho lượt này).
          return res.status(200).json(luuLuotNeuHoi(kemGhepChuoi(ganHoiDapPhanVai({ ...ganHopDongCauHoi(tram, { attrs, body: bodyKhongGon }), attrs: attrsTraVe, usage: [], ms: Date.now() - started, cached: true, phienBanDuLieu: pb }, { kenh: 'classify' }))));
        }
        donPhienBanCu(pb); // đổi phiên bản dữ liệu ⇒ dọn dòng cũ (một lần mỗi tiến trình, không ném)
      }
      // Lượt quá hạn vẫn chạy nền tới khi xong và vẫn TỐN tiền LLM như thường. Gắn ghi cache vào chính promise đó
      // để tiền đã tiêu không mất trắng: lượt sau cùng hồ sơ trúng cache, khỏi gọi LLM lại (OZV-507 việc 1).
      const chayCoCache = run(() => withHangHoa(() => withUsage(() => chay({ noiBo: laNoiBoOz(req), caller: serviceCaller(req) }))))
        .then((kq2) => {
          if (dungCache && !matNho && !chuaTraDuoc(kq2.result)) ghiCache(khoa, pb, kq2.result, { luc: started }); // lỗi DB nuốt trong lib
          chayBong(kq2.result, Array.isArray(kq2.usage) ? kq2.usage.length : null);
          return kq2;
        });
      const kq = await trongHan(chayCoCache, tran - (Date.now() - started));
      if (kq.quaGio) {
        ghiBoQuaBongEA({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'qua-gio', null);
        ghiBoQuaBongPheuH4({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'qua-gio', null);
        ghiBoQuaDieuTra({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'qua-gio');
        return traLoiQuaGio(res, { ms: Date.now() - started, tranMs: tran, attrs: attrsTraVe, engine: chupSoDo(debug, tienTrinh) });
      }
      const { result, usage } = kq.v;
      if (debug || wantsEvalHoldout(req)) {
        ghiBoQuaBongEA({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'debug-holdout', result?.results?.[0]?.hs);
        ghiBoQuaBongPheuH4({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'debug-holdout', result?.results?.[0]?.hs);
        ghiBoQuaDieuTra({ noiBo: laNoiBoOz(req), caller: kenhGoi }, 'debug-holdout');
      } else {
        xepBongTriThucEA(attrs, result, { noiBo: laNoiBoOz(req), caller: kenhGoi });
        xepBongPheuH4(attrs, result, { noiBo: laNoiBoOz(req), caller: kenhGoi });
        xepBongDieuTra(attrs, { quyen: { noiBo: laNoiBoOz(req), caller: kenhGoi }, tier, boc: withHangHoa });
      }
      return res.status(200).json(luuLuotNeuHoi(kemGhepChuoi(ganHoiDapPhanVai({ ...kemPhasesNgoaiEngine(ganHopDongCauHoi(result, { attrs, body: bodyKhongGon }), started, mocPhases), attrs: attrsTraVe, usage }, { kenh: 'classify' }))));
    }
    // Lượt công khai / HS_API_TOKEN: đếm chi phí LLM (L0j, #547 — chỉ đếm, không chặn). Shape phản hồi không đổi.
    // OZV-1363: thêm phases ngoài engine (classifyMs/ganHoSoMs/afterEngineMs) — không đổi mã/status.
    const kq = await trongHan(run(() => demLuotCongKhai('classify', () => chay({ noiBo: false }), { req })), tran - (Date.now() - started));
    if (kq.quaGio) {
      ghiBoQuaBongEA({ noiBo: false, caller: null }, 'qua-gio', null);
      ghiBoQuaBongPheuH4({ noiBo: false, caller: null }, 'qua-gio', null);
      ghiBoQuaDieuTra({ noiBo: false, caller: null }, 'qua-gio');
      return traLoiQuaGio(res, { ms: Date.now() - started, tranMs: tran, attrs: attrsTraVe, engine: chupSoDo(debug, tienTrinh) });
    }
    if (debug || wantsEvalHoldout(req)) {
      ghiBoQuaBongEA({ noiBo: false, caller: null }, 'debug-holdout', kq.v?.results?.[0]?.hs);
      ghiBoQuaBongPheuH4({ noiBo: false, caller: null }, 'debug-holdout', kq.v?.results?.[0]?.hs);
      ghiBoQuaDieuTra({ noiBo: false, caller: null }, 'debug-holdout');
    } else {
      xepBongTriThucEA(attrs, kq.v, { noiBo: false, caller: null });
      xepBongPheuH4(attrs, kq.v, { noiBo: false, caller: null });
      xepBongDieuTra(attrs, { quyen: { noiBo: false, caller: null }, tier });
    }
    return res.status(200).json(luuLuotNeuHoi(kemGhepChuoi(ganHoiDapPhanVai({ ...kemPhasesNgoaiEngine(ganHopDongCauHoi(kq.v, { attrs, body: bodyKhongGon }), started, mocPhases), attrs: attrsTraVe }, { kenh: 'classify' }))));
  } catch (e) {
    return res.status(502).json({ error: 'Classify failed', detail: String(e.message).slice(0, 240) });
  }
};

/** POST /api/declaration-check — KetQuaSoat (lib/declaration-check.js). Không kiemMa → không gọi LLM. */
async function declarationCheck(req, res) {
  if (requireAuth(req, res)) return;
  const caller = serviceCaller(req);
  // Trần theo khoá gọi (hướng #238): vượt → 429 + Retry-After; Cổng báo VUOT_HAN_MUC, không trừ điểm.
  const slot = acquireServiceSlot('declaration-check', caller || 'hs-api-token', { envPrefix: 'HS_DECL_CHECK', perMinute: 300, maxConcurrent: 8 });
  if (!slot.ok) {
    res.setHeader('Retry-After', String(slot.retryAfter));
    return res.status(429).json({ error: 'VUOT_HAN_MUC', chiTiet: [slot.lyDo], retryAfter: slot.retryAfter });
  }
  try {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: ['Body không phải JSON hợp lệ.'] }); }
    }
    const v = validateDeclarationCheckInput(body);
    if (!v.ok) return res.status(400).json({ error: 'DAU_VAO_SAI', chiTiet: v.loi });
    const started = Date.now();
    const kq = await runDeclarationCheck(v.data, { laKhoaDichVu: caller !== null, quyen: { noiBo: laNoiBoOz(req), caller, choKhach: laKhach(req) } });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ ...kq, ms: Date.now() - started });
  } catch (e) {
    return res.status(502).json({ error: 'Declaration check failed', detail: String(e.message).slice(0, 240) });
  } finally {
    slot.release();
  }
}

module.exports = handler;
// OZV-1260: móc test đọc/kẹp trần cứng (scripts/test-classify-qua-gio.mjs nhóm H). Không dùng ở runtime.
handler._tranMs = tranMs;
handler._tranMsToiDa = () => TRAN_MS_TOI_DA;
handler._setTranMsToiDa = (n) => {
  const x = Number(n);
  if (Number.isFinite(x) && x > 0) TRAN_MS_TOI_DA = x;
};
