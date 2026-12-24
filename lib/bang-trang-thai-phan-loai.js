// Bảng quy đổi TRẠNG THÁI + MỨC RỦI RO duy nhất (#3144 + #3151 S5).
// Mọi nơi đọc/xuất (`engine-loop`, `classify`, `declaration-options`) dùng chung một hàm quy đổi:
//   - `CHOT` tuyệt đối KHÔNG đi cùng `CAN_XAC_NHAN` / `REVIEW` / `USER_CONFIRM` / `NEED_FACTS` / `NEEDS_EXPERT`.
//   - `ruiRo: 'THAP'` CHỈ khi `RESOLVED_BY_TABLE` đủ điều kiện "mã chắc", mọi `conditions` đều `MET`,
//     có căn cứ GIR `RULE_TABLE` hoặc `DETERMINISTIC`, `0` `antiPatternWarnings`, `0` cảnh báo cặp mã HIGH,
//     và `0` ứng viên bị hạ thiếu đối chiếu tiền lệ TB-TCHQ.

const CAN_CU_CHAC = new Set(['RULE_TABLE', 'DETERMINISTIC']);

function laGirChiLlmThap(girRulesApplied) {
  if (!Array.isArray(girRulesApplied) || girRulesApplied.length === 0) return true;
  return !girRulesApplied.some((d) => d && CAN_CU_CHAC.has(String(d.basis || '').toUpperCase()));
}

/** Điều kiện CHƯA BIẾT. `UNMET` kèm câu trích là đã biết hàng không thoả (thường là điều kiện loại trừ khách đã trả lời "không"), không phải thiếu dữ kiện (L6). */
function coDieuKienChuaRo(top) {
  const conds = Array.isArray(top?.conditions) ? top.conditions : [];
  return conds.some((c) => !['MET', 'UNMET'].includes(String(c?.status || '').toUpperCase()));
}

function laMaChac({ status, top, review, degraded, engineError } = {}) {
  const hs = String(top?.hs || '').replace(/\D/g, '');
  return Boolean(
    status === 'RESOLVED_BY_TABLE'
    && hs.length === 8
    && top?.duKien !== true
    && review?.needed !== true
    && !degraded
    && !engineError,
  );
}

function lyDoKhongThap({
  status,
  review,
  girRulesApplied,
  top,
  antiPatternWarnings,
  confusionHighAlert,
  altPrecedentUncontrasted,
}) {
  if (review?.needed && Array.isArray(review.reasons) && review.reasons[0]) {
    return `Có cờ xem lại: ${String(review.reasons[0]).slice(0, 160)}`;
  }
  if (confusionHighAlert) {
    return `Có cảnh báo cặp mã dễ nhầm mức cao (${confusionHighAlert.id || 'HIGH'}${confusionHighAlert.verified ? '' : ', chưa duyệt, chỉ tham khảo'}) — cần chuyên viên đối chiếu.`;
  }
  if (altPrecedentUncontrasted) {
    return 'Có ứng viên mang tiền lệ TB-TCHQ bị loại bằng câu chung, chưa đối chiếu dữ kiện hàng — cần chuyên viên kiểm tra.';
  }
  if (coDieuKienChuaRo(top)) {
    return 'Còn điều kiện phân loại chưa có dữ kiện để xác định — chưa đủ căn cứ rủi ro thấp.';
  }
  if (Array.isArray(antiPatternWarnings) && antiPatternWarnings.length > 0) {
    return `Có ${antiPatternWarnings.length} cảnh báo cần kiểm tra trước khi chốt tờ khai.`;
  }
  if (laGirChiLlmThap(girRulesApplied)) {
    return 'Căn cứ GIR hiện mới ở mức mô hình tự khai hoặc ước lượng (chưa kiểm chứng) — cần chuyên viên xác nhận.';
  }
  if (status && status !== 'RESOLVED_BY_TABLE') {
    return 'Chưa chốt bằng bảng quyết định đã duyệt — mã đang ở mức đề xuất chờ người khai xác nhận.';
  }
  if ((top?.conditions || []).some((c) => String(c?.status || '').toUpperCase() === 'UNMET')) {
    return 'Có điều kiện hàng không thoả (xem conditions) — đối chiếu lại trước khi coi là rủi ro thấp.';
  }
  return null;
}

/**
 * REVIEW gồm hai ca khác hẳn nhau: máy đã đủ dữ kiện, chỉ chờ người khai xác nhận; hoặc còn điều chưa rõ. "Đủ" phải chặt: không câu
 * nào còn thiếu, mọi điều kiện của mã đứng đầu đã biết là có hay không, và không có cờ xem lại (sổ tay chưa giải trình được, tranh chấp dòng 8 số…).
 */
function laDuDuKien({ missing, top, review } = {}) {
  return !(Array.isArray(missing) && missing.length > 0) && !coDieuKienChuaRo(top) && review?.needed !== true;
}

/** Bật cờ xem lại SAU khi trạng thái đã đóng gói: đã phải có người xem lại thì `nextAction` không được còn báo đủ dữ kiện. */
function batCoXemLai(kq, lyDo) {
  const na = kq.nextAction;
  return {
    ...kq,
    review: { ...(kq.review || {}), needed: true, reasons: [...(kq.review?.reasons || []), ...lyDo] },
    ...(na?.duDuKien === true ? { nextAction: { ...na, duDuKien: false } } : {}),
  };
}

function quyDoiTrangThaiPhanLoai({
  status = 'REVIEW',
  nextAction = null,
  review = null,
  rawDecision = '',
  top = null,
  girRulesApplied = [],
  antiPatternWarnings = [],
  confusionHighAlert = null,
  altPrecedentUncontrasted = false,
  degraded = false,
  engineError = false,
  missing = [],
} = {}) {
  const rawDec = String(rawDecision || '').toUpperCase();
  const maChac = laMaChac({ status, top, review, degraded, engineError });
  // #3233 S6: chỉ có nghĩa khi mời người khai xác nhận mã.
  const duDuKien = nextAction?.type === 'HUMAN_REVIEW' || degraded || engineError ? undefined : laDuDuKien({ missing, top, review });

  if (status === 'NEED_FACTS') {
    return {
      trangThaiPhanLoai: 'CAN_DU_KIEN',
      status: 'NEED_FACTS',
      nextActionType: 'ASK_USER',
      reviewNeeded: Boolean(review?.needed),
      decision: 'HOI',
      decisionLlmGoc: rawDec && rawDec !== 'HOI' ? rawDec : undefined,
      ruiRoChon: 'CAO',
      lyDoKhongThapVi: 'Cần bổ sung dữ kiện về hàng trước khi chốt mã.',
    };
  }

  if (status === 'NO_CANDIDATES') {
    return {
      trangThaiPhanLoai: 'KHONG_RA_MA',
      status: 'NO_CANDIDATES',
      nextActionType: 'REPHRASE',
      reviewNeeded: false,
      decision: '',
      decisionLlmGoc: rawDec || undefined,
      ruiRoChon: 'CAO',
      lyDoKhongThapVi: 'Chưa tìm được nhóm ứng viên phù hợp — cần mô tả rõ hơn.',
    };
  }

  if (status === 'NEEDS_EXPERT') {
    const isRetry = nextAction?.type === 'RETRY';
    return {
      trangThaiPhanLoai: 'CAN_CHUYEN_GIA',
      status: 'NEEDS_EXPERT',
      nextActionType: isRetry ? 'RETRY' : 'HUMAN_REVIEW',
      reviewNeeded: isRetry ? false : true,
      decision: top ? 'DE_XUAT' : '',
      decisionLlmGoc: rawDec && rawDec !== (top ? 'DE_XUAT' : '') ? rawDec : undefined,
      ruiRoChon: 'CAO',
      lyDoKhongThapVi: isRetry ? 'Hệ thống AI tạm bận hoặc quá giờ — gọi lại sau.' : 'Chưa đủ độ chắc hoặc bị cổng chặn — cần chuyên gia xem.',
    };
  }

  if (status === 'RESOLVED_BY_TABLE' && maChac) {
    const lyDoChanThap = lyDoKhongThap({
      status,
      review,
      girRulesApplied,
      top,
      antiPatternWarnings,
      confusionHighAlert,
      altPrecedentUncontrasted,
    });
    return {
      trangThaiPhanLoai: 'DA_CHOT',
      status: 'RESOLVED_BY_TABLE',
      nextActionType: 'USER_CONFIRM',
      ...(duDuKien === undefined ? {} : { duDuKien }),
      reviewNeeded: false,
      decision: 'CHOT',
      decisionLlmGoc: rawDec && rawDec !== 'CHOT' ? rawDec : undefined,
      ruiRoChon: lyDoChanThap ? 'VUA' : 'THAP',
      lyDoKhongThapVi: lyDoChanThap,
    };
  }

  const lyDo = lyDoKhongThap({
    status: 'REVIEW',
    review,
    girRulesApplied,
    top,
    antiPatternWarnings,
    confusionHighAlert,
    altPrecedentUncontrasted,
  }) || 'Chờ người khai xác nhận mã đề xuất.';

  return {
    trangThaiPhanLoai: 'CAN_XAC_NHAN',
    status: 'REVIEW',
    nextActionType: nextAction?.type === 'HUMAN_REVIEW' ? 'HUMAN_REVIEW' : 'USER_CONFIRM',
    ...(duDuKien === undefined ? {} : { duDuKien }),
    reviewNeeded: Boolean(review?.needed),
    decision: 'DE_XUAT',
    decisionLlmGoc: rawDec && rawDec !== 'DE_XUAT' ? rawDec : undefined,
    ruiRoChon: 'VUA',
    lyDoKhongThapVi: lyDo,
  };
}

/** Khối trạng thái gửi ra: `status` của động cơ + nhãn của bảng + `nextAction.duDuKien` (chỉ có ở ca đã ra mã 8 số chờ xác nhận). */
function dongGoiTrangThai(st, qd) {
  return {
    ...st,
    ...(qd.duDuKien === undefined ? {} : { nextAction: { ...st.nextAction, duDuKien: qd.duDuKien } }),
    trangThaiPhanLoai: qd.trangThaiPhanLoai,
  };
}

function kiemBatBienTrangThai(phanHoi = {}) {
  const loi = [];
  const st = phanHoi.status;
  const tt = phanHoi.trangThaiPhanLoai;
  const dec = String(phanHoi.dossier?.decision || '').toUpperCase();
  const ruiRo0 = phanHoi.dossier?.declarationOptions?.[0]?.ruiRo;

  if (dec === 'CHOT' && (tt === 'CAN_XAC_NHAN' || st !== 'RESOLVED_BY_TABLE')) {
    loi.push(`decision=CHOT mau thuan voi trangThai=${tt || st}`);
  }
  if (ruiRo0 === 'THAP') {
    if (st !== 'RESOLVED_BY_TABLE') loi.push(`ruiRo=THAP khi status=${st}`);
    if (phanHoi.review?.needed === true) loi.push('ruiRo=THAP khi review.needed=true');
    if (laGirChiLlmThap(phanHoi.girRulesApplied)) loi.push('ruiRo=THAP khi chi co GIR LLM_ASSERTED/HEURISTIC');
    if (Array.isArray(phanHoi.antiPatternWarnings) && phanHoi.antiPatternWarnings.some((w) => /HIGH|CHOT/i.test(String(w?.id || '') + String(w?.description || '')))) {
      loi.push('ruiRo=THAP khi co canh bao cap ma/tien le');
    }
  }
  return { dat: loi.length === 0, loi };
}

module.exports = {
  CAN_CU_CHAC,
  laGirChiLlmThap,
  coDieuKienChuaRo,
  laMaChac,
  quyDoiTrangThaiPhanLoai,
  dongGoiTrangThai,
  laDuDuKien,
  batCoXemLai,
  kiemBatBienTrangThai,
};
