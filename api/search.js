const { requireAuthOrPublicLlm } = require('../lib/public-llm');
const { serviceCaller } = require('../lib/auth');
const { demLuotCongKhai } = require('../lib/public-llm-meter');
const { requireAuthUnlessPublic } = require('../lib/public-access');
const { setCors, handleOptions } = require('../lib/cors');
const { taxData } = require('../lib/data');
const { mapSearchResult, laThamSoGon, mapSearchPayloadGon } = require('../lib/tax-mapper');
const { detectQueryMaterials } = require('../lib/search-utils');
const { filterLowConfidence, boDuoiLac } = require('../lib/search-low-confidence');
const { timTheoHoSo } = require('../lib/tim-theo-ho-so');
const { lookupAliases } = require('../lib/hs-aliases');
const { lookupTradeTerms } = require('../lib/trade-synonyms');
const { breadcrumbOf, nguCanhCoNhan } = require('../lib/hs-breadcrumb');
const { vatReductionOf } = require('../lib/vat-reduction');
const { matchProducts } = require('../lib/product-match');
const { appendAccess } = require('../lib/access-log');
const { filterChapter98 } = require('../lib/chapter98');
const { confusionAlertsFor } = require('../lib/confusion-pairs');
const { timLuat } = require('../lib/tim-luat');
const { locDauRaKhach } = require('../lib/dau-ra-khach');

const RE_ASK_MAT_GENERIC = /^Vật liệu chế tạo [^:\n]{1,160} là gì:/i;
const RE_Q_CAST_OR_PROC = /(?<![\p{L}\d])(?:đúc|gang|rèn|tiện|hàn|không đúc)(?![\p{L}\d])/u;
const ASK_7307_DUC_VS_KHONG_DUC =
  'Phụ kiện bằng sắt/thép thuộc loại đúc gang dẻo/thép đúc (7307.19) hay gia công không đúc như rèn, tiện, hàn (7307.99)?';

function buildSiblingCodes(crumb, taxMap = taxData) {
  if (!crumb || !Array.isArray(crumb.anhEmCoTen) || crumb.anhEmCoTen.length === 0) return [];
  const out = [];
  for (const raw of crumb.anhEmCoTen) {
    const sib = String(raw || '');
    if (!/^\d{8}$/.test(sib)) continue;
    const row = taxMap && taxMap[sib];
    if (!row) continue;
    const nameVi = String(row.vn || '').replace(/^[-\s]+/, '').trim();
    if (!nameVi) continue;
    out.push({ hsCode: sib, nameVi });
  }
  return out;
}

function filterTradeAskVi(query, tradeMatches) {
  if (!Array.isArray(tradeMatches) || !tradeMatches.length) return [];
  const qNorm = String(query || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const mat = detectQueryMaterials(qNorm);
  const hasCastOrProc = RE_Q_CAST_OR_PROC.test(qNorm);

  const out = [];
  for (const m of tradeMatches) {
    const cands = m?.candidates || [];
    const has730719 = cands.some((c) => String(c?.hsCode || c?.hs || '').startsWith('730719'));
    const has730799 = cands.some((c) => String(c?.hsCode || c?.hs || '').startsWith('730799'));
    for (const ask of m?.askVi || []) {
      if (mat.hasAny && RE_ASK_MAT_GENERIC.test(String(ask || ''))) {
        if (mat.satThep && !mat.inox && !hasCastOrProc && has730719 && has730799) {
          out.push(ASK_7307_DUC_VS_KHONG_DUC);
        }
        continue;
      }
      out.push(ask);
    }
  }
  return out;
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === 'object' ? body : null;
}

function handleMatch(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', hint: 'Use POST /api/match' });
  }
  if (requireAuthOrPublicLlm(req, res)) return;
  locDauRaKhach(req, res);
  // Lượt công khai / HS_API_TOKEN: đếm (L0j, #547 — chỉ đếm, không chặn). Khoá dịch vụ không đếm ở đây.
  if (serviceCaller(req) === null) return demLuotCongKhai('match', () => runMatch(req, res), { req });
  return runMatch(req, res);
}

function runMatch(req, res) {
  const body = parseBody(req);
  if (!body) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const started = Date.now();
  try {
    const payload = matchProducts(body);
    appendAccess({
      route: '/api/match',
      ms: Date.now() - started,
      querySnippet: String(body.titleVi || body.titleZh || '').slice(0, 80),
      hsCode: payload.matches?.[0]?.hsCode || null,
    });
    // Ngừng dùng (kế hoạch OZSource H6): khớp từ khóa, độ tin cậy cố định ~0,94 dù sai
    // (máy chạy bộ → 8501.40, giấy nhám → 6404.19). Giữ để không gãy bên đang gọi.
    res.setHeader('Deprecation', 'true');
    res.setHeader('Link', '</api/classify>; rel="successor-version"');
    return res.status(200).json({
      ...payload,
      deprecated: true,
      deprecationVi: 'Ngừng dùng /api/match: kết quả chỉ khớp từ khóa, không dùng để chọn mã. Dùng POST /api/classify (hoặc /api/suggest).',
    });
  } catch (error) {
    if (error.code === 'VALIDATION') {
      return res.status(400).json({ ok: false, error: error.message });
    }
    return res.status(500).json({ ok: false, error: error.message });
  }
}

// M-88: nhánh che_do=tri_thuc gọi timTriThuc() BẤT ĐỒNG BỘ (có thể nạp mô hình e5 khi cờ TRI_THUC_THEO_NGHIA bật).
// Các nhánh khác của handler giữ nguyên hành vi.
module.exports = async function handler(req, res) {
  setCors(res, req);
  if (handleOptions(req, res)) return;

  const mode = String(req.query.mode || '').trim();
  if (mode === 'match') {
    return handleMatch(req, res);
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  // /api/match (mode=match) vẫn cần token — xử lý ở nhánh riêng phía trên.
  if (requireAuthUnlessPublic(req, res, { endpoint: 'search' })) return;
  locDauRaKhach(req, res);

  const { q, cs_only, limit = '20' } = req.query;
  if (!q || q.trim().length < 2) {
    return res.status(400).json({
      error: 'Query q must be at least 2 characters',
      examples: ['/api/search?q=bàn+chải', '/api/search?q=8509', '/api/search?q=nhựa&cs_only=1'],
    });
  }

  const limitNum = Math.min(parseInt(limit, 10) || 20, 50);
  const cheDo = String(req.query.che_do || '').trim();
  if (cheDo === 'luat') {
    const startedLuat = Date.now();
    const kq = timLuat(q, { limit: limitNum });
    appendAccess({
      route: '/api/search',
      ms: Date.now() - startedLuat,
      querySnippet: String(q).slice(0, 80),
      hsCode: null,
      cheDo: 'luat',
    });
    return res.status(200).json(kq);
  }
  if (String(req.query.che_do || '').trim() === 'tri_thuc') {
    // Móng v2 khâu 1 (M-87, ADR-0013): cửa vào bằng thực thể + câu luật nhắc tên. Chỉ chạy khi gọi đúng che_do=tri_thuc;
    // các cách gọi cũ không đổi. Không kết luận thay LLM: mã chỉ trả khi thực thể đã chốt (hai hướng khớp, trích đã ghim).
    const startedTt = Date.now();
    let kq;
    try { kq = await require('../lib/tri-thuc/cua-vao-cong').timTriThuc(q); }
    catch (e) { return res.status(503).json({ error: 'TRI_THUC_LOI', message: String(e && e.message || e).slice(0, 200) }); }
    appendAccess({ route: '/api/search', ms: Date.now() - startedTt, querySnippet: String(q).slice(0, 80), hsCode: null, cheDo: 'tri_thuc' });
    return res.status(200).json(kq);
  }
  if (String(req.query.che_do || '').trim() === 'truong_hop') {
    // Vòng quay lại Bước 0 + bảng "các trường hợp có thể" (lib/tri-thuc/cac-truong-hop.js). Tất định, 0 lượt LLM, không quyết mã.
    // Chỉ chạy khi gọi đúng che_do=truong_hop; các cách gọi cũ không đổi. Cửa MCP đọc kết quả ở đây.
    const startedTh = Date.now();
    const trang = req.query.trang != null ? Math.max(1, parseInt(String(req.query.trang), 10) || 1) : 1;
    let kq;
    try {
      kq = await require('../lib/tri-thuc/cac-truong-hop').lapCacTruongHop(
        String(q).slice(0, 2000),
        { soTraVe: Math.min(limitNum, 20), ...(trang > 1 ? { trang } : {}) },
      );
    }
    catch (e) { return res.status(503).json({ error: 'TRUONG_HOP_LOI', message: String(e && e.message || e).slice(0, 200) }); }
    appendAccess({ route: '/api/search', ms: Date.now() - startedTh, querySnippet: String(q).slice(0, 80), hsCode: null, cheDo: 'truong_hop' });
    // Vòng học (#2988): ghi một dòng sổ vòng khi bật HS_SO_VONG (mặc định tắt). Việc phụ, không đổi câu trả lời, lỗi ghi bị nuốt.
    // Chỉ ghi ở trang 1 để tránh nhân đôi dòng sổ vòng khi khách lật sang trang sau (#2990).
    if (trang === 1) {
      require('../lib/tri-thuc/so-vong').ghiSoVong({ duong: '/api/search?che_do=truong_hop', moTa: q, ketQua: kq, ms: Date.now() - startedTh });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(kq);
  }
  const onlyCS = cs_only === '1' || cs_only === 'true';
  const gon = laThamSoGon(req.query.compact, req.query.gon);
  // Dữ kiện tường minh cho bảng quyết định: ?facts={"thicknessMm":2,"form":"coil"}.
  // Câu hỏi ở clarifyingQuestionsVi nói cần thuộc tính nào; ERP trả lời bằng đúng tên đó.
  let facts = null;
  if (req.query.facts) {
    try {
      const parsedFacts = JSON.parse(String(req.query.facts));
      if (parsedFacts && typeof parsedFacts === 'object' && !Array.isArray(parsedFacts)) facts = parsedFacts;
    } catch {
      return res.status(400).json({ error: 'facts phải là JSON object, vd facts={"thicknessMm":2}' });
    }
  }
  const started = Date.now();
  const giuChuong98 = req.query.includeChapter98 === '1' || req.query.includeChapter98 === 'true';
  const rawCandidates = timTheoHoSo(q, { gioiHan: limitNum, csOnly: onlyCS, facts, giuChuong98 });
  // #326: điểm khớp quá thấp → sai miền (vd "trạm sạc" → chất tẩy rửa). Lọc sớm
  // trước mọi nhánh phụ (chapter98, alias, trade) — các lớp đó cũng có thể bơm
  // vào kết quả dù top đã thấp, gây nhiễu cờ lowConfidence.
  const lowConf = filterLowConfidence(rawCandidates, q);
  if (lowConf.lowConfidence) {
    appendAccess({
      route: '/api/search',
      ms: Date.now() - started,
      querySnippet: String(q).slice(0, 80),
      hsCode: null,
      lowConfidence: true,
    });
    const lowPayload = {
      keyword: q,
      total: 0,
      results: [],
      lowConfidence: true,
      suggestionVi: lowConf.suggestionVi,
    };
    return res.status(200).json(gon ? mapSearchPayloadGon(lowPayload) : lowPayload);
  }
  const tatLocDuoiNhieu = req.query.tatLocDuoiNhieu === '1' || req.query.tatLocDuoiNhieu === 'true';
  // Bỏ Chương 98 trước, kẻo điểm của dòng sắp bị bỏ lại quyết định dòng nào là đuôi.
  const ch98 = filterChapter98(lowConf.results, { query: q, include: giuChuong98 });
  const tailFiltered = tatLocDuoiNhieu
    ? { results: ch98.items, removed: 0 }
    : boDuoiLac(ch98.items, { tradeMatches: rawCandidates.tradeTermMatches || [] });
  const candidates = tailFiltered.results;
  appendAccess({
    route: '/api/search',
    ms: Date.now() - started,
    querySnippet: String(q).slice(0, 80),
    hsCode: candidates[0]?.hsCode || null,
  });
  const results = candidates.map((item) => {
    const full = taxData[item.hsCode] || {};
    const mapped = mapSearchResult(
      {
        hs: item.hsCode,
        vn: item.nameVi,
        cs: item.hasPolicyWarning ? '1' : '0',
        zh: item.nameZh || null,
      },
      full
    );
    // Mã đến từ tiền lệ tờ khai: nói rõ đã khai bao nhiêu lần để người tra tự
    // cân nhắc. Tên chính thức thường là "Loại khác" nên bản thân nó không đủ
    // căn cứ — tần suất thực tế mới là thứ thuyết phục.
    if (item.aliasMatch) {
      mapped.precedent = {
        matchedPhrase: item.aliasMatch.phrase,
        declarationCount: item.aliasMatch.declarationCount,
        confidence: item.aliasMatch.confidence,
        share: item.aliasMatch.share,
        source: 'tờ khai đã thông quan (ẩn danh)',
      };
    }

    // Mã đến từ từ điển tên thương mại: kèm ĐIỀU KIỆN áp dụng và nguồn dẫn.
    // Không có `whenVi` thì người tra không biết mình thuộc ứng viên nào —
    // riêng nhóm thép làm khuôn, mã đúng phụ thuộc khổ rộng 600 mm.
    if (item.tradeMatch) {
      mapped.tradeTerm = {
        entryId: item.tradeMatch.entryId,
        titleVi: item.tradeMatch.titleVi,
        matchedTerms: item.tradeMatch.matchedTerms,
        appliesWhenVi: item.tradeMatch.whenVi,
        confidence: item.tradeMatch.confidence,
        basis: item.tradeMatch.basis,
        sourceVi: item.tradeMatch.sourceVi,
      };
    }
    // Lá do bảng quyết định chốt bằng thuộc tính (xem `decisions` ở cấp phản hồi).
    if (item.decision) mapped.decision = item.decision;

    // Chuỗi phân cấp: với 25,7% mã tên đúng bằng "Loại khác", dòng kết quả tự
    // nó vô nghĩa. Breadcrumb cho người tra thấy mã nằm ở đâu trong biểu thuế.
    const crumb = breadcrumbOf(item.hsCode);
    if (crumb) {
      const siblingCodes = buildSiblingCodes(crumb, taxData);
      mapped.breadcrumb = {
        trail: crumb.trail,
        levels: crumb.levels,
        isResidual: crumb.isResidual,
        ...(siblingCodes.length > 0 ? { siblingCodes } : {}),
        // scopeVi/excludesVi là chữ AI (hs-context, AI_CHUA_KIEM) → luôn kèm nguonLoaiTruong + ghiChuNguonLoai (#560).
        ...nguCanhCoNhan(crumb),
      };
    }

    // VAT: 1.561 mã KHÔNG được giảm theo NĐ 174/2025. /api/tax có sẵn ghi chú
    // này từ lâu, nhưng /api/search — nơi người ta thực sự CHỌN mã — thì chưa
    // trả gì. Chọn xong mới biết mình không được giảm thì đã khai mất rồi.
    const vatInfo = vatReductionOf(full);
    if (vatInfo) mapped.vatReduction = vatInfo;

    return mapped;
  });

  // Lệch hình thái nguyên liệu/thành phẩm: phải nói ra, không im lặng bỏ qua.
  // Người hỏi "tấm thép làm khuôn nhựa" mà không thấy gợi ý nào sẽ tưởng kho
  // thiếu dữ liệu, trong khi thực chất ta đang cố tình không đoán bừa.
  const { formWarning: rawFormWarning } = lookupAliases(q);

  // Từ điển tên thương mại có thể đã LOẠI HẲN vài mã khỏi kết quả (vd 8480 khi
  // hỏi thép tấm làm khuôn). Loại mà không nói là giấu; nói ra kèm lý do thì
  // người tra tự phản biện được.
  // Câu hỏi đã được bóc thành thực thể (lib/query-parse.js): danh từ lõi đem đi
  // tìm, cơ cấu + thông số + mác vật liệu tách riêng. Trả ra để ERP/AI biết hệ
  // thống đã HIỂU câu thế nào — và để người tra thấy ngay nếu bóc sai.
  const parsedQuery = rawCandidates.parsedQuery || null;
  const avoided = rawCandidates.avoidedByTradeRules || [];
  const tradeMatches = rawCandidates.tradeTermMatches || [];
  const tradeExcluded = rawCandidates.tradeTermExcluded || [];
  const decisions = rawCandidates.decisions || [];

  // #2912: khi bảng quyết định đã chốt nhóm 4 số (RESOLVED), ẩn kết quả lạc sang
  // nhóm/chương khác (trừ khi caller truyền &tatLocQuyetDinh=1) và bỏ formWarning oan.
  const resolvedHeadings = new Set(
    decisions
      .filter((d) => d && d.status === 'RESOLVED' && /^\d{4}$/.test(String(d.heading || '')))
      .map((d) => String(d.heading)),
  );
  const tatLocQuyetDinh = req.query.tatLocQuyetDinh === '1' || req.query.tatLocQuyetDinh === 'true';
  let finalResults = results;
  let daLocTheoQuyetDinh = null;
  if (resolvedHeadings.size > 0 && !tatLocQuyetDinh) {
    const khopNhomChot = results.filter((r) => resolvedHeadings.has(String(r.hsCode || '').slice(0, 4)));
    if (khopNhomChot.length > 0 && khopNhomChot.length < results.length) {
      daLocTheoQuyetDinh = {
        nhomDaChot: [...resolvedHeadings],
        daAnNgoaiNhom: results.length - khopNhomChot.length,
        goiY: 'Thêm &tatLocQuyetDinh=1 để xem cả kết quả ngoài nhóm đã chốt.',
      };
      finalResults = khopNhomChot;
    }
  }
  const formWarning = (resolvedHeadings.size > 0 && rawFormWarning?.code === 'FORM_MISMATCH')
    ? null
    : rawFormWarning;

  // Câu hỏi gạn: từ từ điển (askVi) + từ bảng quyết định (dữ kiện còn thiếu). Bảng
  // hỏi đúng thuộc tính đang chặn việc chốt lá, kèm tên thuộc tính để ERP trả lời.
  const askVi = [
    ...new Set([
      ...decisions.flatMap((d) => (d.missingFacts || []).map((m) => m.questionVi)),
      ...filterTradeAskVi(q, tradeMatches),
    ]),
  ];

  // Từ điển mâu thuẫn: tên hàng khớp mặt hàng hay bị ấn định lại → tiêu chí phân biệt.
  const confusionAlerts = confusionAlertsFor(q, finalResults.slice(0, 5).map((r) => r.hsCode));

  const payload = {
    keyword: q,
    total: finalResults.length,
    results: finalResults,
    ...(daLocTheoQuyetDinh ? { daLocTheoQuyetDinh } : {}),
    ...(confusionAlerts.length ? { confusionAlerts } : {}),
    ...(formWarning ? { formWarning } : {}),
    ...(parsedQuery
      ? {
          parsedQuery: {
            coreVi: parsedQuery.coreVi,
            specs: parsedQuery.specs,
            mechanisms: parsedQuery.mechanisms,
            materialGrades: parsedQuery.materialGrades,
          },
        }
      : {}),
    ...(avoided.length
      ? {
          avoidedCodes: avoided.slice(0, 12).map((a) => ({
            hsCode: a.hsCode,
            nameVi: a.nameVi,
            whyVi: a.whyVi,
          })),
          avoidedTotal: avoided.length,
        }
      : {}),
    ...(askVi.length ? { clarifyingQuestionsVi: askVi } : {}),
    ...(decisions.length
      ? {
          decisions: decisions.map((d) => ({
            heading: d.heading,
            titleVi: d.titleVi,
            status: d.status,
            ...(d.hs ? { hsCode: d.hs, ruleId: d.ruleId, reasonVi: d.reasonVi, source: d.source } : {}),
            tableVerified: d.tableVerified,
            basis: d.tableVerified ? 'RULE_TABLE' : 'HEURISTIC',
            narrowed: d.narrowed,
            missingFacts: d.missingFacts,
            factsUsed: d.factsUsed,
          })),
        }
      : {}),
    ...(tradeExcluded.length
      ? {
          tradeTermNotApplied: tradeExcluded.map((x) => ({
            titleVi: x.titleVi,
            matchedTerms: x.matchedTerms,
            reasonVi: x.reasonVi,
          })),
        }
      : {}),
    ...(tailFiltered.removed
      ? {
          lowScoreTailFiltered: {
            removed: tailFiltered.removed,
            hint: 'Thêm &tatLocDuoiNhieu=1 để xem cả các dòng điểm thấp khác chương.',
          },
        }
      : {}),
    ...(ch98.removed
      ? {
          chapter98Filtered: {
            removed: ch98.removed,
            reason: ch98.reason,
            hint: 'Thêm &includeChapter98=1 nếu bạn thực sự cần mã thuế ưu đãi riêng.',
          },
        }
      : {}),
  };
  return res.status(200).json(gon ? mapSearchPayloadGon(payload) : payload);
};

module.exports.buildSiblingCodes = buildSiblingCodes;
