const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { requireAuth } = require('../lib/auth');
const { setCors, handleOptions } = require('../lib/cors');
const { taxData } = require('../lib/data');
const {
  listFeedback,
  reviewFeedback,
  bulkReviewFeedback,
  bulkApproveByPattern,
  detectRepeatedPatterns,
  exportCsv,
  FEEDBACK_PATH,
} = require('../lib/feedback-store');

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

// Căn cứ luật kèm phản hồi (canCuCau, vetKiemTra): cổng thuNhanCaDaSoat của vòng học đêm cần đủ hai khối này mới nhận ca.
// Trần khớp với kiemVet (60 câu trích). Vượt trần thì bỏ cả khối, không cắt: câu luật bị cắt là hết ghim được.
const TRAN_BUOC_VET = 16;
const TRAN_TRICH = 60;
const TRAN_CHU_TRICH = 4000;
const TRAN_CHU_KHOI = 60000;

const chuNgan = (v, tran) => { const s = v == null ? '' : String(v); return s.length <= tran ? s : null; };

function docTrich(ds, khoaId, khoaCau) {
  if (!Array.isArray(ds) || ds.length > TRAN_TRICH) return null;
  const ra = [];
  for (const t of ds) {
    const id = chuNgan(t?.[khoaId] ?? t?.id, 120);
    const cau = chuNgan(t?.[khoaCau] ?? t?.cau, TRAN_CHU_TRICH);
    if (!id || cau === null) return null;
    ra.push({ [khoaId]: id, [khoaCau]: cau });
  }
  return ra;
}

function docCanCuCau(v) {
  const ra = docTrich(v, 'idCau', 'trich');
  return ra && ra.length && JSON.stringify(ra).length <= TRAN_CHU_KHOI ? ra : null;
}

function docVetKiemTra(v) {
  const vet = v && typeof v === 'object' && Array.isArray(v.vet) ? v.vet : null;
  if (!vet || !vet.length || vet.length > TRAN_BUOC_VET) return null;
  const ra = [];
  for (const b of vet) {
    const chon = chuNgan(b?.chon, 120);
    const trich = docTrich(b?.trich || [], 'id', 'cau');
    if (!chon || !trich) return null;
    ra.push({ bac: chuNgan(b.bac, 20), chon, trich });
  }
  const kq = { vet: ra, ...(typeof v.laBoPhan === 'boolean' ? { laBoPhan: v.laBoPhan } : {}) };
  return JSON.stringify(kq).length <= TRAN_CHU_KHOI ? kq : null;
}

module.exports = function handler(req, res) {
  setCors(res, req);
  if (handleOptions(req, res)) return;
  if (requireAuth(req, res)) return;

  if (req.method === 'GET') {
    const {
      status,
      feedbackType,
      hsPrefix,
      dateFrom,
      dateTo,
      sortBy,
      sortDir,
      limit,
      offset,
      export: exportCsvFlag,
      patterns,
    } =
      req.query;

    if (patterns === '1' || patterns === 'true') {
      return res.status(200).json({
        patterns: detectRepeatedPatterns(3),
      });
    }

    if (exportCsvFlag === '1' || exportCsvFlag === 'true') {
      const csv = exportCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="feedback-export.csv"');
      return res.status(200).send(csv);
    }

    const result = listFeedback({
      status: status || undefined,
      feedbackType: feedbackType || undefined,
      hsPrefix: hsPrefix || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      sortBy: sortBy || undefined,
      sortDir: sortDir || undefined,
      limit: Math.min(parseInt(limit, 10) || 50, 200),
      offset: parseInt(offset, 10) || 0,
    });
    return res.status(200).json({ ok: true, ...result });
  }

  if (req.method === 'PATCH') {
    const body = parseBody(req);
    if (body?.pattern && body.action === 'approve') {
      const bulk = bulkApproveByPattern({
        fromHs: body.pattern.fromHs,
        toHs: body.pattern.toHs,
        reviewedBy: body.reviewedBy,
      });
      return res.status(200).json({ ok: true, ...bulk });
    }
    if (Array.isArray(body?.feedbackIds) && body.feedbackIds.length) {
      const bulk = bulkReviewFeedback(body.feedbackIds, {
        action: body.action,
        reviewedBy: body.reviewedBy,
        rejectionReason: body.rejectionReason,
      });
      return res.status(200).json({ ok: true, ...bulk });
    }
    if (!body?.feedbackId) {
      return res.status(400).json({ error: 'feedbackId is required' });
    }
    try {
      const row = reviewFeedback(body.feedbackId, {
        action: body.action,
        reviewedBy: body.reviewedBy,
        rejectionReason: body.rejectionReason,
      });
      return res.status(200).json({ ok: true, feedback: row });
    } catch (error) {
      if (error.code === 'NOT_FOUND') {
        return res.status(404).json({ error: error.message });
      }
      if (error.code === 'VALIDATION') {
        return res.status(400).json({ error: error.message });
      }
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body = parseBody(req);
  if (!body) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const feedbackType = String(body?.feedbackType || '').trim();
  if (!feedbackType) {
    return res.status(400).json({ error: 'feedbackType is required' });
  }

  // Mã sửa lại phải có thật — feedback sai mã sẽ dạy hệ thống sai.
  const corrected = body?.correctedHsCode ? String(body.correctedHsCode).replace(/\D/g, '') : null;
  if (corrected && !taxData[corrected]) {
    return res.status(400).json({
      error: `correctedHsCode ${body.correctedHsCode} không có trong biểu thuế (cần mã 8 số hợp lệ)`,
      code: 'INVALID_HS_CODE',
    });
  }

  const maLuotRaw = body?.maLuot || body?.turnId || body?.classifyTurnId || null;
  const maLuot = maLuotRaw ? (String(maLuotRaw).trim().slice(0, 64) || null) : null;
  const feedbackId = `fb_${crypto.randomBytes(8).toString('hex')}`;
  const record = {
    feedbackId,
    feedbackType,
    maLuot,
    hsCodeAtTime: body?.hsCodeAtTime || null,
    correctedHsCode: corrected,
    productName: body?.productName || null,
    directorNote: body?.directorNote || null,
    orderCode: body?.orderCode || null,
    // Vòng phản hồi ERP → hs-code-api (07/10/2026, backlog 07 mục 4): nhân viên chốt mã → gửi kèm ĐẦU VÀO THẬT
    // (tiêu đề tiếng Trung, thông số, dữ kiện phiếu) + mã hệ thống đề xuất. Đây là nguồn duy nhất tạo bộ đo
    // đúng bài toán (Taobao → mã) và kho tiền lệ tiếng Trung. Chỉ lưu /data (riêng tư), không vào repo.
    source: body?.source ? String(body.source).slice(0, 40) : null,
    input: body?.input && typeof body.input === 'object' ? {
      titleZh: String(body.input.titleZh || '').slice(0, 400) || null,
      specsZh: String(body.input.specsZh || '').slice(0, 1500) || null,
      nameVi: String(body.input.nameVi || '').slice(0, 200) || null,
      facts: Array.isArray(body.input.facts) ? body.input.facts.slice(0, 20) : [],
    } : null,
    systemTop3: Array.isArray(body?.systemTop3) ? body.systemTop3.map((h) => String(h).replace(/\D/g, '')).filter(Boolean).slice(0, 3) : [],
    agrees: typeof body?.agrees === 'boolean' ? body.agrees : null,
    chosenBy: body?.chosenBy ? String(body.chosenBy).slice(0, 80) : null,
    canCuCau: docCanCuCau(body?.canCuCau),
    vetKiemTra: docVetKiemTra(body?.vetKiemTra),
    status: 'pending',
    createdAt: body?.createdAt || new Date().toISOString(),
    receivedAt: new Date().toISOString(),
  };

  let persisted = false;
  try {
    fs.mkdirSync(path.dirname(FEEDBACK_PATH), { recursive: true });
    fs.appendFileSync(FEEDBACK_PATH, `${JSON.stringify(record)}\n`, 'utf8');
    persisted = true;
  } catch (error) {
    console.warn('feedback persist failed:', error.message);
  }

  // Trước đây trả 200 {ok:true, persisted:false} → ERP tưởng đã lưu trong khi
  // trên môi trường FS chỉ đọc mọi feedback đều mất. Nay báo lỗi thật + trả lại
  // bản ghi để phía gọi tự giữ và gửi lại khi có kho lưu bền.
  if (!persisted) {
    return res.status(503).json({
      ok: false,
      code: 'FEEDBACK_NOT_PERSISTED',
      error: 'Máy chủ chưa có kho lưu bền cho feedback — bản ghi CHƯA được lưu.',
      retryable: false,
      record,
    });
  }

  // Phía gọi có gửi căn cứ luật thì nói rõ có nhận không: im lặng bỏ là ca không bao giờ vào được vòng học.
  const guiCanCu = body?.canCuCau != null || body?.vetKiemTra != null;
  return res.status(200).json({
    ok: true,
    feedbackId,
    persisted,
    ...(guiCanCu ? { canCuLuat: record.canCuCau && record.vetKiemTra ? 'DA_NHAN' : 'THIEU_HOAC_SAI_KHUON' } : {}),
  });
};
