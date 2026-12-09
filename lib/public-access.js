// lib/public-access.js — Quyết định endpoint nào đọc được KHÔNG cần token.
//
// MỤC TIÊU: bất kỳ AI hay người nào chạm tới website đều tra cứu được kho tri
// thức HS, không phải xin token trước. Đó là điều kiện để dự án thực sự "mở".
//
// NGUYÊN TẮC PHÂN LOẠI — chỉ mở khi thoả CẢ BA:
//   1. Chỉ ĐỌC dữ liệu tĩnh trong data/ — không gọi LLM, không tốn tiền mỗi lượt.
//   2. Không chứa dữ liệu riêng tư của doanh nghiệp hay khách hàng.
//   3. Nội dung đã đủ tin cậy để công bố — không phải seed chưa xác minh.
//
// DANH SÁCH LÀ ALLOWLIST TƯỜNG MINH, KHÔNG PHẢI BLOCKLIST.
// Thêm resource mới vào api/dataset.js thì mặc định nó KÍN. Muốn mở phải khai
// vào đây một cách có ý thức. Quên khai thì mất tính năng — quên chặn thì lộ dữ
// liệu; chọn hướng sai an toàn hơn.

/** Endpoint (theo tên file trong api/) mở đọc công khai. */
const PUBLIC_ENDPOINTS = new Set([
  'tax', // tra thuế theo mã — lõi của kho tri thức
  'search', // tìm mã theo từ khoá
  'notes', // chú giải chương
  'kg_chapter', // liệt kê mã trong chương
  'customs-types', // mã loại hình XNK (QĐ 1357)
  'destination-facts', // thông tin nhập khẩu nước đích (#413) — MIEN_PHI, dữ liệu tĩnh tham chiếu
]);

/** Resource của /api/dataset mở đọc công khai. */
const PUBLIC_DATASET_RESOURCES = new Set([
  'kg_stats', // thống kê kho dữ liệu
  'chapters', // chỉ mục chương
  'conflicts', // cảnh báo mã dễ nhầm
  'precedents', // tiền lệ TB-TCHQ (văn bản công khai)
  'hieu_luc_sap_doi', // mốc VB lên/hết hiệu lực sắp tới (đọc sổ công đồng, công khai)
  'hs_tree', // cây quan hệ HS theo chữ số (#236): vị trí, cha/anh em/con, phạm vi "Loại khác", nguồn gắn vào nút — dữ liệu tĩnh
  'wco_opinions', // ý kiến phân loại WCO (Compendium 2022): CEO Oz tuyên bố đã trả bản quyền, công khai 11/10/2026; chỉ ý kiến đã qua cổng mã
  'materials', // phân loại vật liệu
  'material_taxonomy',
  'ministries', // 14 bộ ngành quản lý chuyên ngành
  'legal_docs', // thư viện văn bản pháp luật
  'legal_doc',
  'policy_procedures', // thủ tục kiểm tra chuyên ngành
  'products', // corpus sản phẩm mã "Loại khác"
  'accuracy', // benchmark độ chính xác — công khai để không tô hồng
  'data_quality', // báo cáo chất lượng dữ liệu — minh bạch cả điểm yếu
  'declaration_fields', // danh mục trường cần khai theo nhóm hàng (dữ liệu tĩnh)
  'chapter_declaration_fields', // khuôn khai chung theo chương 2 số (dữ liệu tĩnh, cùng nguồn declaration_fields)
  'attribute_synonyms', // từ điển nhãn thông số tiếng Trung → khóa chuẩn (dữ liệu mở)
  'ktcn_regime', // khung KTCN 2026 + văn bản danh mục cũ đã bị thay (dữ liệu pháp lý tĩnh)
  'legal_status', // hiệu lực văn bản theo sổ cộng đồng oz-wiki-plhq (bản chụp CC BY 4.0, tĩnh)
  // Ngoại lệ tiêu chí 1 (không tĩnh) — CEO chốt 05/10/2026 "công khai, không có số lượng": nhu cầu
  // bổ sung tri thức gom từ hàng thật; chỉ mã HS / nhãn hiệu / nhãn chữ Trung / khóa ô + mức ưu tiên,
  // không tên hàng, link, shop, khách, số lần gặp. oz-wiki-plhq kéo vào báo cáo điểm mù.
  'demand',
  // Danh mục rủi ro về phân loại kèm QĐ 2079/QĐ-TCHQ — văn bản nhà nước, CEO công khai 30/10/2026 (đảo quyết định
  // 29/10 "chỉ nội bộ"). Chỉ đọc: bảng tĩnh data/rui-ro-phan-loai/qd-2079.json + Postgres tuỳ chọn (chỉ SELECT, LIMIT 50).
  // Là TÍN HIỆU rủi ro, không phải căn cứ pháp lý: không bao giờ vào canCuPhapLy/GIR. Không chứa dữ liệu khách.
  'rui_ro_phan_loai',
  // Nguyên văn 6 Quy tắc tổng quát (Phụ lục II TT 31/2022/TT-BTC) đọc từ kho luật gốc data/luat-goc/gir.jsonl — dữ liệu pháp lý công khai tĩnh (#2776 V11).
  'gir',
]);

/**
 * CỐ Ý GIỮ KÍN — ghi lý do để người sau không mở nhầm:
 *
 *   admin_overview, admin_audit, admin_suggestions, kpi, error_log,
 *   prompt_versions          → dữ liệu vận hành nội bộ
 *   oz_precedents            → lịch sử tờ khai của Oz. Đã ẩn danh nhưng vẫn là
 *                              tri thức kinh doanh riêng — CEO quyết có mở không.
 *   confusion_pairs          → từ điển mâu thuẫn HS (CEO + Grok, 220 mục) — seed
 *                              chưa duyệt (verified:false), mã một phần theo biểu cũ.
 *                              Mở sau khi CEO duyệt từng nhóm.
 *   trademark (GET + POST)   → 53 nhãn hiệu mà mới 1 nhãn được verify. Công bố
 *                              cảnh báo SHTT chưa xác minh có thể gây thiệt hại
 *                              cho chủ nhãn lẫn người tra. Mở sau khi verify đủ.
 *
 * Endpoint sinh nội dung bằng LLM (suggest, describe, classify, match) KHÔNG nằm trong allowlist đọc này
 * (đây là allowlist chỉ-đọc dữ liệu tĩnh, không tốn tiền). Từ 09/10/2026 CEO chốt mở chúng KHÔNG giới hạn
 * bằng cơ chế riêng ở lib/public-llm.js (công tắc đóng khẩn cấp: HS_PUBLIC_LLM=false). Mỗi lượt gọi tốn tiền thật.
 */

function publicReadEnabled() {
  // Mặc định BẬT. Đặt HS_PUBLIC_READ=false để đóng lại (vd khi bị lạm dụng).
  return String(process.env.HS_PUBLIC_READ ?? 'true').toLowerCase() !== 'false';
}

/**
 * @param {object} opts
 * @param {string} opts.endpoint  Tên endpoint, vd 'tax', 'dataset'
 * @param {string} [opts.resource] Với endpoint 'dataset': giá trị ?resource=
 * @param {string} [opts.method]  HTTP method — chỉ GET/HEAD mới được mở
 * @returns {boolean} true nếu request này được đọc mà không cần Bearer token
 */
function isPublicRead({ endpoint, resource, method } = {}) {
  if (!publicReadEnabled()) return false;

  const m = String(method || 'GET').toUpperCase();
  if (m !== 'GET' && m !== 'HEAD') return false;

  if (endpoint === 'dataset') {
    return PUBLIC_DATASET_RESOURCES.has(String(resource || '').trim());
  }
  return PUBLIC_ENDPOINTS.has(String(endpoint || '').trim());
}

const { publicCacheHeaderDenNuaDemVN } = require('./cache-ttl-vn');
const { hasAuthorizationHeader } = require('./auth');
const { setCors } = require('./cors');

function laTrangThaiLoi(res) {
  return Number(res?.statusCode) >= 400 || Number(res?._s) >= 400;
}

/**
 * Gắn lớp bảo vệ idempotent lên res của đường đọc công khai:
 * mọi phản hồi lỗi (>= 400) lập tức ép Cache-Control về no-store (hoặc private, no-store
 * khi có Authorization), đồng thời gỡ bỏ và chặn gắn Cache-Tag / ETag.
 */
function ganBaoVeLoiCache(res, coAuth) {
  if (!res || typeof res !== 'object' || res._publicCacheErrorGuard) return;
  Object.defineProperty(res, '_publicCacheErrorGuard', { value: true, configurable: true });
  const noStoreVal = coAuth ? 'private, no-store' : 'no-store';
  const origSetHeader = typeof res.setHeader === 'function' ? res.setHeader.bind(res) : null;
  const origRemoveHeader = typeof res.removeHeader === 'function' ? res.removeHeader.bind(res) : null;
  const origStatus = typeof res.status === 'function' ? res.status.bind(res) : null;
  const origJson = typeof res.json === 'function' ? res.json.bind(res) : null;
  const origSend = typeof res.send === 'function' ? res.send.bind(res) : null;

  const khoaCacheLoi = () => {
    if (res.headersSent) return;
    if (origRemoveHeader) {
      origRemoveHeader('Cache-Tag');
      origRemoveHeader('ETag');
    }
    if (origSetHeader) {
      origSetHeader('Cache-Control', noStoreVal);
    }
  };

  if (origSetHeader) {
    res.setHeader = function guardedSetHeader(key, val) {
      if (laTrangThaiLoi(res)) {
        const k = String(key || '').toLowerCase();
        if (k === 'cache-tag' || k === 'etag') return res;
        if (k === 'cache-control') {
          const v = String(val || '');
          if (/\bpublic\b/i.test(v) || !/\bno-store\b/i.test(v) || (coAuth && !/\bprivate\b/i.test(v))) {
            return origSetHeader(key, noStoreVal);
          }
        }
      }
      return origSetHeader(key, val);
    };
  }

  if (origStatus) {
    res.status = function guardedStatus(code) {
      const ret = origStatus(code);
      if (Number(code) >= 400) khoaCacheLoi();
      return ret;
    };
  }

  if (origJson) {
    res.json = function guardedJson(payload) {
      if (laTrangThaiLoi(res)) khoaCacheLoi();
      return origJson(payload);
    };
  }

  if (origSend) {
    res.send = function guardedSend(payload) {
      if (laTrangThaiLoi(res)) khoaCacheLoi();
      return origSend(payload);
    };
  }
}

/**
 * Thay cho requireAuth ở các endpoint có thể mở đọc.
 * Trả true nếu đã trả lời lỗi (caller phải return ngay) — cùng giao ước với
 * requireAuth để không phải sửa cấu trúc handler.
 */
function requireAuthUnlessPublic(req, res, opts = {}) {
  if (isPublicRead({ ...opts, method: req.method })) {
    const endpoint = String(opts.endpoint || '').trim();
    const resource = String(opts.resource || '').trim();
    if (hasAuthorizationHeader(req)) {
      // Lượt mang Authorization: cấm bộ đệm chung, giữ CORS theo danh sách nguồn được phép.
      setCors(res, req, { publicRead: false });
      res?.setHeader?.('Cache-Control', 'private, no-store');
      res?.setHeader?.('Vary', 'Authorization, Origin');
      res?.removeHeader?.('Cache-Tag');
      res?.removeHeader?.('ETag');
      res?.setHeader?.('X-Access-Mode', 'public-read');
      ganBaoVeLoiCache(res, true);
      return false;
    }
    // Lượt đọc công khai khuyết danh: cố định CORS '*', kẹp trần tới 00:00+07:00, gắn Cache-Tag.
    res?.setHeader?.('Access-Control-Allow-Origin', '*');
    res?.removeHeader?.('Vary');
    const khongDemBien = endpoint === 'search' || (endpoint === 'dataset' && resource === 'demand');
    if (khongDemBien) {
      res?.setHeader?.('Cache-Control', 'no-store');
    } else {
      if (!res?.getHeader?.('Cache-Control')) {
        res?.setHeader?.('Cache-Control', publicCacheHeaderDenNuaDemVN(3600, 600));
      }
      res?.setHeader?.('Cache-Tag', endpoint === 'tax' ? 'hs-public-data, hs-tax' : 'hs-public-data');
    }
    res?.setHeader?.('X-Access-Mode', 'public-read');
    ganBaoVeLoiCache(res, false);
    return false;
  }
  const { requireAuth } = require('./auth');
  return requireAuth(req, res, opts);
}

module.exports = {
  PUBLIC_ENDPOINTS,
  PUBLIC_DATASET_RESOURCES,
  isPublicRead,
  publicReadEnabled,
  requireAuthUnlessPublic,
};
