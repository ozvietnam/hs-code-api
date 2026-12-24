// @tech-radar adapter=lib/tri-thuc/tra-web-buoc-0.js; phuThuoc=SearXNG(lib/tim-web.js)+MiniMax(lib/tim-web-minimax.js)+GLM(lib/web-facts.js)+lib/xac-minh-nguon.js; chuKy=30d; xemLaiNgay=2027-01-07
'use strict';

/**
 * Dau noi tra web Buoc 0 (#1830): chay ngay truoc cong cham 4 net (lib/tri-thuc/cong-ban-chat-b0.js).
 *
 * Thu tu uu tien:
 *   1. Phat DONG LOAT SearXNG noi bo (0 token) + MiniMax Coding Plan Search tu t0 duoi 1 tran chung.
 *      Neu SearXNG da du 2 ban chat -> tra som ngay khong cho MiniMax cham.
 *      Neu SearXNG chua du -> dung ket qua MiniMax da phat tu t0 (loc URL chua xac minh) de lap net con thieu.
 *   2. GLM (lib/web-facts.js) ngung goi song; chi chay khi tiem deps.goiZai cho kiem thu don vi.
 *
 * Bat bien bat buoc:
 *   - Cong tac mac dinh TAT: HS_BUOC_0_TRA_WEB (off | shadow | on). Loi hoac qua gio -> fail-open y nhu chua co.
 *   - Giu nguyen ham thuan cong-ban-chat-b0.js va dinh-danh-b0.js (0 sua 2 tep nay).
 *   - Moi net lay tu web bat buoc xac minh nguon qua lib/xac-minh-nguon.js, ghi url + trich, nhan WEB_SIGNAL.
 *   - Chan nguon tien le Hai quan / TB-TCHQ (ADR-0004) va tay sach nhan ma HS Anh/Viet/Trung khoi van ban web.
 *   - Cau tim chi gom thuong hieu, model, ten hang da loc sach (0 mo ta tho, 0 du lieu rieng tu khach).
 */

const fs = require('node:fs');
const { chuanHoaB0 } = require('./dinh-danh-b0');
const { danhGiaDuBanChatB0 } = require('./cong-ban-chat-b0');
const { timBangChungWeb, locTenHang, boChungTu, nguonBiChan, lamSachChuWeb, dungCauTim } = require('../dinh-danh-tim-web');
const { timWebMiniMax } = require('../tim-web-minimax');
const { webFacts } = require('../web-facts');
const { xacMinhNhieu, urlAnToan, khopModel, tuNguCanh } = require('../xac-minh-nguon');
const {
  coCauHinhOzB0Tra,
  dungThanGoiOzB0Tra,
  goiOzB0Tra,
  locTinHieuOzB0Tra,
} = require('../cloudflare/phich-cam-oz-b0-tra');
const { dataPath } = require('../data-paths');

const HAN_TOI_DA_MAC_DINH_MS = 2500;
const HAN_SEARXNG_MAC_DINH_MS = 1100;
const HAN_CF_B0_TRA_MAC_DINH_MS = 1800;
const LE_AN_TOAN_MS = 150;
const HAN_TOI_THIEU_GLM_MS = 700;
const SO_LUONG_BONG_TOI_DA = 4;
const TE_BONG_TRA_WEB = 'bong-buoc-0-tra-web.jsonl';
let _dangChayBongNen = 0;

const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const laCoTrongEnv = (env, ten) => Boolean(env && Object.prototype.hasOwnProperty.call(env, ten));
const reTu = (inner, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`, flags);

/**
 * Doc che do cong tac HS_BUOC_0_TRA_WEB: 'off' (mac dinh) | 'shadow' | 'on'.
 * @param {Record<string, string|undefined>} [env]
 * @returns {'off'|'shadow'|'on'}
 */
function cheDoTraWebBuoc0(env = process.env) {
  if (!laCoTrongEnv(env, 'HS_BUOC_0_TRA_WEB')) return 'off';
  const v = String(env.HS_BUOC_0_TRA_WEB || 'off').trim().toLowerCase();
  if (v === 'on' || v === '1' || v === 'true' || v === 'yes') return 'on';
  if (v === 'shadow' || v === 'bong') return 'shadow';
  return 'off';
}

function docHanMsTuTuyChon(tuyChon = {}, env = process.env) {
  const raw = tuyChon.hanMs !== undefined ? tuyChon.hanMs : env?.['HS_BUOC_0_TRA_WEB_MS'];
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) return HAN_TOI_DA_MAC_DINH_MS;
  return Math.max(500, Math.min(12000, Math.round(v)));
}

// Che cum doi tuong bi tac dong truoc khi bat chat lieu tu do (tranh nhan nham "cat kim loai" thanh vo may bang kim loai).
const RE_DOI_TUONG_TAC_DONG_WEB = new RegExp(
  '(?:(?:bề\\s*mặt|trên\\s*bề\\s*mặt|cho\\s*bề\\s*mặt|tẩy\\s*rửa|làm\\s*sạch|đánh\\s*bóng|cắt|khoan|mài|phay|tiện|hàn|đúc|bơm|lọc|hút|đo|gia\\s*công|chuyên\\s*dùng\\s*(?:cho|trên)|dùng\\s*(?:cho|trên|để\\s*(?:cắt|khoan|bơm|lọc|tẩy|rửa)))\\s+(?:bề\\s*mặt\\s+)?(?:[\\p{L}\\p{N}]+\\s+){0,2}(?:kim\\s*loại|nhựa|plastic|gỗ|đá|thép|sắt|inox|đồng|nhôm|thủy\\s*tinh|gốm|sứ|nước|khí|dầu|hóa\\s*chất)|(?:for|cleaning|cutting|drilling|welding|polishing|pumping|filtering|sealing)\\s+(?:[a-z0-9]+\\s+){0,2}(?:metal|steel|wood|plastic|glass|stone|aluminum|aluminium|copper|rubber|water|oil|air))',
  'giu'
);

const MAU_CHAT_LIEU_WEB = [
  [reTu('thép\\s*không\\s*gỉ|stainless\\s*steel|inox(?:\\s*\\d+)?|sus\\s*\\d+'), 'thép không gỉ'],
  [reTu('hợp\\s*kim\\s*nhôm|aluminum\\s*alloy|aluminium\\s*alloy'), 'hợp kim nhôm'],
  [reTu('nhôm|aluminum|aluminium'), 'nhôm'],
  [reTu('gang\\s*đúc|cast\\s*iron|gang'), 'gang đúc'],
  [reTu('thép\\s*cacbon|carbon\\s*steel|thép|steel'), 'thép'],
  [reTu('đồng\\s*thau|brass'), 'đồng thau'],
  [reTu('đồng|copper'), 'đồng'],
  [reTu('kim\\s*loại|hợp\\s*kim|alloy|metal'), 'kim loại'],
  [reTu('polypropylene|nhựa\\s*pp|pp\\s*(?:plate|sheet)'), 'nhựa polypropylene (PP)'],
  [reTu('pvc|abs|polycarbonate|hdpe|ldpe|nylon|ptfe|teflon|epoxy|acrylic|composite'), (m) => `nhựa ${m[0].toUpperCase()}`],
  [reTu('nhựa|plastic|nhựa\\s*kỹ\\s*thuật|engineering\\s*plastic'), 'nhựa'],
  [reTu('cao\\s*su|rubber|epdm|nbr|viton|silicone'), 'cao su / silicone'],
  [reTu('gốm\\s*sứ|ceramic|thủy\\s*tinh|glass|gỗ|wood|mesh\\s*fabric|vải\\s*lưới|fabric'), (m) => m[0].toLowerCase()],
];

const RE_KICH_THUOC_WEB = new RegExp(
  '(?:\\d+(?:[.,]\\d+)?\\s*(?:x|×|\\*)\\s*\\d+(?:[.,]\\d+)?(?:\\s*(?:x|×|\\*)\\s*\\d+(?:[.,]\\d+)?)?\\s*(?:mm|cm|m|inch)' +
    '|\\d+(?:[.,]\\d+)?\\s*(?:mm|cm|dm|micron|inch|kg|g|mg|ml|lít|lit|m2|m3|kW|kVA|VA|W|cc|L|U)' +
    '|\\b(?:DN\\s*\\d+|rack\\s*\\d+U|phi\\s*\\d+|IP\\d{2})\\b)',
  'iu'
);

const MAU_HINH_THAI_WEB = [
  [/\b(?:dạng\s*tấm|tấm\s*phẳng|sheet|plate)\b/iu, 'dạng tấm'],
  [/\b(?:dạng\s*cuộn|cuộn|roll)\b/iu, 'dạng cuộn'],
  [/\b(?:dạng\s*ống|ống|pipe|tube)\b/iu, 'dạng ống'],
  [/\b(?:dạng\s*lỏng|dung\s*dịch|liquid|solution)\b/iu, 'dạng lỏng'],
  [/\b(?:dạng\s*bột|hạt|powder|granule)\b/iu, 'dạng bột / hạt'],
  [/\b(?:tủ|hộp|buồng|buồng\s*đơn|buồng\s*kính|rack\s*\d+U|cabinet|chamber|benchtop|portable|modular|single\s*chamber|desktop|floor[- ]standing|horizontal)\b/iu, (m) => m[0].toLowerCase()],
];

const RE_CONG_DUNG_WEB = new RegExp(
  '(?:(?:dùng\\s*(?:để|cho)|chuyên\\s*dùng\\s*(?:cho|để)|sử\\s*dụng\\s*(?:trong|cho|để)|ứng\\s*dụng|phục\\s*vụ)\\s+[^.;|\\n]{4,90}' +
    '|(?:used\\s*for|designed\\s*for|application(?:s)?\\s*[:\\-]?|for\\s+(?:industrial|laboratory|cleaning|sealing|packaging|pumping|filtering|compressing|controlling|lighting|weighing|measuring|power\\s*backup))\\s+[^.;|\\n]{3,90}' +
    '|\\b(?:nén\\s*khí|lọc\\s*(?:khí|nước|bùn|dầu)|bơm\\s*(?:nước|hóa\\s*chất|định\\s*lượng)|hút\\s*chân\\s*không|đóng\\s*gói|tiện\\s*kim\\s*loại|gia\\s*công\\s*cơ\\s*khí|cấp\\s*nguồn\\s*liên\\s*tục|điều\\s*khiển\\s*(?:động\\s*cơ|tốc\\s*độ)|chiếu\\s*sáng|cân\\s*phân\\s*tích|đo\\s*độ\\s*pH|chuyển\\s*đổi\\s*điện\\s*áp|cách\\s*ly\\s*điện|cách\\s*khí\\s*trơ)\\b[^.;|\\n]{0,40})',
  'iu'
);

const RE_NGUYEN_LY_WEB = new RegExp(
  '(?:(?<![\\p{L}\\p{N}])(?:' +
    'rotary\\s*screw|oil[- ]injected|oil[- ]free|centrifugal|double[- ]conversion|online\\s*ups|vector\\s*control|VSD\\s*drive|PID|MODBUS|constant\\s*voltage|dry[- ]type|hydraulic\\s*closing|touch\\s*dimming|vacuum\\s*sealing|electromagnetic|electrochemical\\s*electrode|gas\\s*purification|pneumatic|solenoid|stepper|servo|inverter|brushless|ly\\s*tâm|trục\\s*vít|biến\\s*tần|điện\\s*từ|chân\\s*không|thủy\\s*lực|khí\\s*nén|quang\\s*học|cảm\\s*ứng|siêu\\s*âm' +
    '|\\d+(?:[.,]\\d+)?\\s*(?:V|VAC|VDC|kV|W|kW|kVA|VA|Hz|kHz|A|mA|bar|MPa|kPa|RPM|rpm|mg)' +
    '|3[- ]?phase|1[- ]?phase|AC|DC' +
    ')(?![\\p{L}\\p{N}]))',
  'iu'
);

// Nhom danh muc chuc nang phat hien mau thuan giua ten hang khach khai va trang web trung model.
// Luu y: dung (?<![\p{L}\p{N}]) / (?![\p{L}\p{N}]) thay cho \b de khop chinh xac chu co dau tieng Viet.
const NHOM_MAU_THUAN_WEB = [
  { ma: 'LOC_KHI', nhan: 'bộ lọc khí', re: reTu('bộ\\s*lọc\\s*khí|lọc\\s*khí\\s*nén|lọc\\s*tách\\s*nước|air\\s*filter|air\\s*purifier') },
  { ma: 'VAN_DIEU_AP', nhan: 'van điều áp', re: reTu('van\\s*điều\\s*áp|van\\s*giảm\\s*áp|pressure\\s*regulator|filter\\s*regulator') },
  { ma: 'VAN_DIEN_TU', nhan: 'van điện từ', re: reTu('van\\s*điện\\s*từ|solenoid\\s*valve') },
  { ma: 'MAY_BOM', nhan: 'máy bơm', re: reTu('máy\\s*bơm|bơm\\s*(?:nước|định\\s*lượng|ly\\s*tâm|chìm)|water\\s*pump|centrifugal\\s*pump|dosing\\s*pump') },
  { ma: 'MAY_NEN_KHI', nhan: 'máy nén khí', re: reTu('máy\\s*nén\\s*khí|air\\s*compressor|screw\\s*compressor|rotary\\s*screw\\s*compressor') },
  { ma: 'DONG_CO', nhan: 'động cơ điện', re: reTu('động\\s*cơ(?:\\s*điện|\\s*bước|\\s*servo)?|electric\\s*motor|stepper\\s*motor|servo\\s*motor') },
  { ma: 'XI_LANH', nhan: 'xi lanh khí nén / thủy lực', re: reTu('xi\\s*lanh(?:\\s*khí\\s*nén|\\s*thủy\\s*lực)?|pneumatic\\s*cylinder|hydraulic\\s*cylinder') },
  { ma: 'BIEN_TAN', nhan: 'biến tần', re: reTu('biến\\s*tần|frequency\\s*inverter|vfd') },
  { ma: 'UPS_NGUON', nhan: 'bộ nguồn / UPS', re: reTu('bộ\\s*nguồn\\s*ups|bộ\\s*nguồn|lưu\\s*điện|ups|led\\s*driver|power\\s*supply') },
  { ma: 'CAM_BIEN', nhan: 'cảm biến', re: reTu('cảm\\s*biến|proximity\\s*sensor|photoelectric\\s*sensor|inductive\\s*sensor') },
  { ma: 'BIEN_AP', nhan: 'máy biến áp', re: reTu('máy\\s*biến\\s*áp|biến\\s*áp\\s*cách\\s*ly|isolation\\s*transformer') },
  { ma: 'CAN_DIEN_TU', nhan: 'cân phân tích / cân điện tử', re: reTu('cân\\s*phân\\s*tích|cân\\s*điện\\s*tử|analytical\\s*balance') },
  { ma: 'DO_PH', nhan: 'máy đo pH', re: reTu('máy\\s*đo\\s*ph|ph\\s*meter') },
  { ma: 'DEN_LED', nhan: 'đèn LED', re: reTu('đèn\\s*(?:bàn|chiếu\\s*sáng)?\\s*led|led\\s*desk\\s*lamp|luminaires?') },
  { ma: 'AMPLI_AM_THANH', nhan: 'thiết bị khuếch đại âm thanh', re: reTu('ampli|amplifier|audio\\s*mixer|loa\\s*trầm|stereo\\s*receiver') },
  { ma: 'GHE_NOI_THAT', nhan: 'ghế văn phòng / nội thất', re: reTu('ghế\\s*(?:xoay|văn\\s*phòng|công\\s*thái\\s*học)|ergonomic\\s*chair|office\\s*chair') },
  { ma: 'MAY_TIEN', nhan: 'máy tiện CNC', re: reTu('máy\\s*tiện|cnc\\s*lathe') },
];

function coModelCoDauCham(model, chu, nguCanh) {
  if (!model || !chu) return false;
  if (khopModel(model, [chu], nguCanh, { toiThieu: 2 })) return true;
  if (!/[./]/.test(model)) return false;
  const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s\-_]+/g, '[\\s\\-_]{0,2}');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
  if (!re.test(chu)) return false;
  const cLower = chuoiSach(chu).toLowerCase();
  return (Array.isArray(nguCanh) ? nguCanh : []).some((w) => w && cLower.includes(String(w).toLowerCase()));
}

const RE_MA_HS_NHAN_ANH_VI = /(?<![\p{L}\p{N}])(?:hs\s*code|ma\s*hs|mã\s*hs|mã\s*số(?:\s*hs)?|mã(?=\s*[:#=-]?\s*\d{4})|nhóm|phân\s*nhóm|heading|subheading|tariff(?:\s*(?:code|no\.?|ref))?)\s*[:#=-]?\s*\d{2,10}(?:\.\d{2,4}){0,3}(?![\p{L}\p{N}])/giu;
const RE_MA_HS_NHAN_TRUNG = /(?:(?<![A-Za-z0-9])hs\s*编码|海关\s*编码|商品\s*编码|税则号(?:码|列)?|税号|归类)(?:\s*(?:为|至|到|[:：#=-]))?\s*\d{2,10}(?:\.\d{2,4}){0,3}(?![A-Za-z0-9.])/giu;

const MIEN_TIEN_LE_HAI_QUAN_B0 = [
  'customs.gov.vn',
  'haiquanonline.com.vn',
  'baohaiquanvietnam.vn',
  'thuvienphapluat.vn',
  'luatvietnam.vn',
  'caselaw.vn',
  'vbpl.vn',
  'congbao.chinhphu.vn',
  'vanban.chinhphu.vn',
  'cbp.gov',
  'ec.europa.eu',
];

const RE_TIEN_LE_HAI_QUAN_B0 = new RegExp(
  '(?:' +
    '(?<!\\d)\\d{1,6}\\s*\\/\\s*(?:TB-(?:TCHQ|CHQ|HQ\\w*)|QĐ-(?:TCHQ|BTC)|CV-(?:TCHQ|CHQ))(?![\\p{L}\\p{N}])' +
    '|thông\\s+báo\\s+kết\\s+quả\\s+phân\\s+loại' +
    '|áp\\s+mã\\s+hs' +
    '|customs\\s+ruling' +
    '|binding\\s+tariff\\s+information' +
  ')',
  'iu'
);

/**
 * Kiem tra nguon web co phai tien le Hai quan / TB-TCHQ / thu vien luat hay khong (ADR-0004).
 * Buoc 0 tuyet doi khong dung nguon tien le phan loai de giu doc lap ban chat hang hoa.
 * @param {string|{url?:string,link?:string,tieuDe?:string,title?:string,doanTrich?:string,snippet?:string,content?:string}} itemOrUrl
 * @returns {boolean}
 */
function laNguonTienLeHaiQuanB0(itemOrUrl) {
  if (!itemOrUrl) return false;
  const laChuoi = typeof itemOrUrl === 'string';
  const urlRaw = laChuoi ? itemOrUrl : (itemOrUrl.url || itemOrUrl.link || '');
  if (urlRaw) {
    try {
      const host = new URL(String(urlRaw).trim()).hostname.replace(/^www\./i, '').toLowerCase();
      if (MIEN_TIEN_LE_HAI_QUAN_B0.some((d) => host === d || host.endsWith(`.${d}`))) {
        return true;
      }
    } catch { /* chuoi khong phai URL -> kiem tiep bang mau van ban */ }
  }
  const vanBan = laChuoi
    ? chuoiSach(itemOrUrl)
    : chuoiSach([
        urlRaw,
        itemOrUrl.tieuDe,
        itemOrUrl.title,
        itemOrUrl.doanTrich,
        itemOrUrl.snippet,
        itemOrUrl.content,
      ].filter(Boolean).join(' '));
  if (!vanBan) return false;
  return RE_TIEN_LE_HAI_QUAN_B0.test(vanBan);
}

/** Loai bo moi chuoi co dang ma HS 2/4/6/8/10 so (Anh/Viet/Trung) de bao dam Buoc 0 tuyet doi khong goi ma HS. */
function tayMaHsKhoiChu(s) {
  return chuoiSach(s)
    .replace(RE_MA_HS_NHAN_ANH_VI, ' ')
    .replace(RE_MA_HS_NHAN_TRUNG, ' ')
    .replace(/(?<![\p{L}\p{N}\-./])\d{4}\.(?:\d{2}(?:\.\d{2}){0,2}|\d{4})(?![\p{L}\p{N}\-./])/g, ' ')
    .replace(/(?<![A-Za-z0-9\-./])\d{6,10}(?![A-Za-z0-9\-./])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RE_VE_PII_DAU = /^(?:(?:của|gửi|cho)\s+)?(?:công\s*ty(?:\s*tnhh|\s*cổ\s*phần|\s*cp|\s*tm|\s*xnk)?|cty|doanh\s*nghiệp|khách\s*hàng|khách|người\s*mua|người\s*nhận|người\s*gửi|nhà\s*nhập\s*khẩu|đơn\s*vị|địa\s*chỉ|add(?:ress)?|liên\s*hệ|contact|attn|email|mail|e-mail|fax|mst|mã\s*số\s*thuế|sđt|điện\s*thoại|tel|phone)(?![\p{L}\p{N}])/iu;
const RE_MO_DAU_KHACH_DAT = /^(?:(?:của|từ)\s+)?(?:công\s*ty|cty|khách\s*hàng|khách|anh|chị|người\s*mua)[^,;|\n\u2014\u2013]{0,60}?(?<![\p{L}\p{N}])(?:đặt|mua|nhập|hỏi|cần|order)(?:\s+hàng)?(?![\p{L}\p{N}])\s*/iu;

/** Rut thuong hieu, model, ten hang sach de dung cho cau tim (0 PII, 0 mo ta tho dai). */
function rutTruyVanSachB0(dauVao, b0Goc) {
  const input = typeof dauVao === 'string' ? { moTaKhach: dauVao } : (laObj(dauVao) ? dauVao : {});
  const tt = b0Goc?.thuocTinhDaXacMinh || {};
  const moTa = chuoiSach(input.moTaKhach || input.description || '');

  let thuongHieu = chuoiSach(input.thuongHieu || input.brand || tt.thuongHieu || tt.brand || '');
  if (!thuongHieu && moTa) {
    const mBrand = /(?:thương\s*hiệu|nhãn\s*hiệu|hãng(?:\s*sx|\s*sản\s*xuất)?|brand|maker)\s*[:=-]?\s*([A-Za-z0-9][A-Za-z0-9.& -]{1,28}?)(?=[,;|\n]|$|\b(?:model|mã|type|loại|sử|công|dùng|vật)\b)/iu.exec(moTa);
    if (mBrand) thuongHieu = chuoiSach(mBrand[1]);
  }

  let model = chuoiSach(input.model || input.modelNumber || tt.modelNumber || tt.model || '');
  if (!model && moTa) {
    const mModel = /\b(?:model|mã\s*hàng|mã\s*sp|ký\s*hiệu|part\s*no\.?|p\/n|sku|type)\s*[:#=-]?\s*([A-Za-z0-9][A-Za-z0-9._\-/]{1,28})/iu.exec(moTa);
    if (mModel) model = chuoiSach(mModel[1]);
  }

  const tenBanChatB0 = chuoiSach(b0Goc?.tenBanChatVi);
  const b0LaMauThuanHoacDinhPii = !tenBanChatB0
    || b0Goc?.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL'
    || /^chưa\s+xác\s+định\b/iu.test(tenBanChatB0)
    || /(?:công\s*ty|cty|khách\s*hàng|người\s*mua|người\s*nhận|địa\s*chỉ|mst|mã\s*số\s*thuế|sđt|điện\s*thoại)/iu.test(tenBanChatB0);

  const nguonTen = chuoiSach(input.tenHang)
    || (!b0LaMauThuanHoacDinhPii ? tenBanChatB0 : '')
    || moTa;

  // Pha A: Tay token PII co dinh dang co dinh (tuyet doi khong dung \s an xuyen sang ten hang).
  const giu = []; // chu co tu khoa dinh lien chu cai ("Polystyrene", "Billet"): boChungTu giu cho, locTenHang tra ve o cuoi
  const sauPhaA = boChungTu(chuoiSach(nguonTen).slice(0, 2000) // ten hang chi lay 60 ky tu; chan chuoi dai lam cham buoc tach ve
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi, ' ')
    .replace(/(?<![\p{L}\p{N}])(?:mst|mã\s*số\s*thuế|tax\s*id)\s*[:#=-]?\s*\d{8,14}(?:-\d{1,4})?(?![\p{L}\p{N}])/giu, ' ')
    .replace(/(?<![\p{L}\p{N}])(?:sđt|đt|điện\s*thoại|tel|phone|mobile|hotline|zalo|fax)\s*[:#=-]?\s*\+?\d[\d.\-]{6,15}\d(?![\p{L}\p{N}])/giu, ' ')
    .replace(/(?<!\d)(?:\+?84|0)\d{8,10}(?!\d)/g, ' '),
  /(?<![\p{L}\p{N}])(invoice|inv|hoá\s*đơn|hóa\s*đơn|tờ\s*khai|hợp\s*đồng|contract|p\/?o|đơn\s*hàng|vận\s*đơn|bill)\s*(?:số|no\.?|#)?\s*[:#=-]?\s*[A-Za-z0-9][\w\-/.]*/giu, giu);

  // Pha B: Tach ve theo dau phan cach (chi tach " - " co khoang trang 2 ben de giu nguyen model co gach noi).
  const cacVe = [];
  for (const veTho of sauPhaA.split(/[,;|\n\u2014\u2013]+|\s+-\s+/)) {
    let dau = '';
    let ve = veTho;
    const tachDau = () => { const t = ve.trimStart(); dau += ve.slice(0, ve.length - t.length); ve = t; }; // chu giu cho dung dau ve
    tachDau();
    if (RE_MO_DAU_KHACH_DAT.test(ve)) {
      ve = ve.replace(RE_MO_DAU_KHACH_DAT, (m) => m.slice(m.trimEnd().length));
      tachDau();
    }
    cacVe.push(RE_VE_PII_DAU.test(ve) ? dau : dau + ve);
  }

  const tenTho = cacVe
    .join(' ')
    .replace(/\b(?:thương\s*hiệu|nhãn\s*hiệu|hãng(?:\s*sx|\s*sản\s*xuất)?|brand|maker)\s*[:=-]?\s*[A-Za-z0-9][A-Za-z0-9.&\s-]{1,28}/giu, ' ')
    .replace(/\b(?:model|mã\s*hàng|mã\s*sp|ký\s*hiệu|part\s*no\.?|p\/n|sku|type)\s*[:#=-]?\s*[A-Za-z0-9][A-Za-z0-9._\-/]{1,28}/giu, ' ');

  // Dau cach quanh cho giu nhap vao chu duoc giu, de moi cho giu chi tinh mot ky tu nhu khi da xoa.
  const gonCho = tenTho.replace(/( *)([\u2000-\u200a])( *)/g, (_, a, c, b) => { const i = c.charCodeAt(0) - 0x2000; giu[i] = a + giu[i] + b; return c; });
  const tenHang = locTenHang(gonCho.replace(/ +/g, ' ').slice(0, 300), giu).slice(0, 60).trim();
  return {
    thuongHieu: thuongHieu.slice(0, 40),
    model: model.slice(0, 40),
    tenHang,
  };
}

/** Chon cum trich sach nhat (bo phan dau '...' neu bi cat) de xacMinhNhieu doi chieu duoc. */
function chonDoanTrichSach(doanTrich, tieuDe) {
  const ds = String(doanTrich || '')
    .split(/\.{2,}|…/)
    .map((x) => lamSachChuWeb(x, 120))
    .filter((x) => x.length >= 12);
  if (ds.length > 0) {
    ds.sort((a, b) => b.length - a.length);
    return ds[0];
  }
  const td = lamSachChuWeb(tieuDe, 120);
  return td.length >= 10 ? td : lamSachChuWeb(doanTrich, 120);
}

function kiemTraMauThuanWebVsKhach(tenHangKhach, vanBanWeb) {
  const khach = chuoiSach(tenHangKhach);
  const web = chuoiSach(vanBanWeb);
  if (!khach || !web) return null;
  let nhomKhach = null;
  for (const n of NHOM_MAU_THUAN_WEB) {
    if (n.re.test(khach)) { nhomKhach = n; break; }
  }
  if (!nhomKhach) return null;
  for (const n of NHOM_MAU_THUAN_WEB) {
    if (n.ma !== nhomKhach.ma && n.re.test(web) && !nhomKhach.re.test(web)) {
      return {
        nhomKhach: nhomKhach.nhan,
        nhomWeb: n.nhan,
        lyDo: `Khách khai "${khach}" (${nhomKhach.nhan}) nhưng nguồn web cùng mã lại mô tả "${n.nhan}"`,
      };
    }
  }
  return null;
}

/**
 * Rut cac net thieu mot cach tat dinh tu van ban web da duoc xac minh nguon.
 * Chi dien dung cac net con trong trong `bonNetHienTai`; tuyet doi khong tu suy dien hay ghi de.
 */
function rutNetTuVanBanWebSach(vanBanTho, bonNetHienTai) {
  const vanBanSach = tayMaHsKhoiChu(vanBanTho);
  if (!vanBanSach) return {};
  const kq = {};

  if (!bonNetHienTai.chatLieu) {
    const khongDoiTuong = vanBanSach.replace(RE_DOI_TUONG_TAC_DONG_WEB, ' ');
    for (const [re, label] of MAU_CHAT_LIEU_WEB) {
      const m = re.exec(khongDoiTuong);
      if (m) {
        kq.material = typeof label === 'function' ? label(m) : label;
        break;
      }
    }
  }

  if (!bonNetHienTai.dangTonTaiKichThuoc) {
    const mKt = RE_KICH_THUOC_WEB.exec(vanBanSach);
    if (mKt) {
      kq.dimensions = chuoiSach(mKt[0]);
    } else {
      for (const [re, label] of MAU_HINH_THAI_WEB) {
        const m = re.exec(vanBanSach);
        if (m) {
          kq.physicalForm = typeof label === 'function' ? label(m) : label;
          break;
        }
      }
    }
  }

  if (!bonNetHienTai.congDung) {
    const mCd = RE_CONG_DUNG_WEB.exec(vanBanSach);
    if (mCd) kq.intendedUse = chuoiSach(mCd[0]).slice(0, 110);
  }

  if (!bonNetHienTai.cachLamViec) {
    const mNl = RE_NGUYEN_LY_WEB.exec(vanBanSach);
    if (mNl) kq.operatingPrinciple = chuoiSach(mNl[0]).slice(0, 80);
  }

  return kq;
}

function dinhKhoanMucTieuGlm(bonNetHienTai) {
  const ds = [];
  if (!bonNetHienTai.chatLieu) ds.push('material');
  if (!bonNetHienTai.dangTonTaiKichThuoc) ds.push('physicalForm', 'dimensions');
  if (!bonNetHienTai.congDung) ds.push('intendedUse');
  if (!bonNetHienTai.cachLamViec) ds.push('operatingPrinciple');
  return ds.join(', ');
}

function daDuHaiBanChat(kq) {
  const n = kq?.bonNetHinhDung || {};
  return Boolean((n.chatLieu || n.dangTonTaiKichThuoc) && (n.congDung || n.cachLamViec));
}

function kiemTraVaGopKetQuaWeb({
  nguonList,
  vanBanMoiNguon,
  kenh,
  truyVan,
  b0HienTai,
  kqHienTai,
  objDauVao,
  netBoSungTuWeb,
  nguonXacMinhDaChapNhan,
}) {
  const mauThuanPhucTap = [];
  let b0Moi = {
    ...b0HienTai,
    thuocTinhDaXacMinh: { ...(b0HienTai.thuocTinhDaXacMinh || {}) },
    nguonChungCo: Array.isArray(b0HienTai.nguonChungCo) ? [...b0HienTai.nguonChungCo] : [],
  };
  let kqMoi = kqHienTai;
  let soNguonChapNhan = 0;

  for (let i = 0; i < nguonList.length; i += 1) {
    const xmInfo = nguonList[i];
    const vanBan = tayMaHsKhoiChu(vanBanMoiNguon[i] || '');
    if (!vanBan) continue;

    const mauThuan = kiemTraMauThuanWebVsKhach(truyVan.tenHang, vanBan);
    if (mauThuan) {
      mauThuanPhucTap.push({
        kenh,
        url: xmInfo.url,
        ...mauThuan,
      });
      continue;
    }

    const netMoi = rutNetTuVanBanWebSach(vanBan, kqMoi.bonNetHinhDung);
    const khoaHopLe = [];
    for (const [k, v] of Object.entries(netMoi)) {
      if (v && !b0Moi.thuocTinhDaXacMinh[k]) {
        b0Moi.thuocTinhDaXacMinh[k] = v;
        khoaHopLe.push(k);
        netBoSungTuWeb[k] = {
          giaTri: v,
          loaiTinHieu: 'WEB_SIGNAL',
          chiLaTinHieu: true,
          kenh,
          url: xmInfo.url,
          trich: vanBan.slice(0, 200),
        };
      }
    }

    b0Moi.nguonChungCo.push({
      nguon: `traWebBuoc0:${kenh}`,
      loaiTinHieu: 'WEB_SIGNAL',
      chiLaTinHieu: true,
      url: xmInfo.url,
      trich: `[model: ${truyVan.model || truyVan.thuongHieu}] ${vanBan.slice(0, 220)}`,
      retrievedAt: xmInfo.retrievedAt,
      snapshotHash: xmInfo.snapshotHash,
    });
    nguonXacMinhDaChapNhan.push({
      kenh,
      url: xmInfo.url,
      trich: vanBan.slice(0, 220),
      retrievedAt: xmInfo.retrievedAt,
      snapshotHash: xmInfo.snapshotHash,
      loaiTinHieu: 'WEB_SIGNAL',
      netRutDuoc: khoaHopLe,
    });
    soNguonChapNhan += 1;

    if (khoaHopLe.length > 0) {
      kqMoi = danhGiaDuBanChatB0({ ...objDauVao, ketQuaB0: b0Moi });
    }
  }

  return { b0Moi, kqMoi, mauThuanPhucTap, soNguonChapNhan };
}

function dungCauTimMiniMax(truyVan) {
  const ds = dungCauTim({
    tenHang: truyVan.tenHang,
    model: truyVan.model,
    thuongHieu: truyVan.thuongHieu,
  });
  if (ds.length > 0) return ds.slice(0, 2);
  const duPhong = [truyVan.thuongHieu, truyVan.model, truyVan.tenHang].filter(Boolean).join(' ').trim();
  return duPhong.length >= 3 ? [duPhong] : [];
}

async function chayTimMiniMax(dsCau, goiTimMiniMax, { hanMs, env, fetchImpl, signal }) {
  if (!dsCau.length || typeof goiTimMiniMax !== 'function') return [];
  const mangKetQua = await Promise.all(
    dsCau.map((c) =>
      Promise.resolve()
        .then(() => goiTimMiniMax(c, { soKetQua: 5, timeoutMs: hanMs, env, signal, deps: { fetchImpl } }))
        .catch(() => null)
    )
  );
  const gop = [];
  const maxHang = Math.max(0, ...mangKetQua.map((a) => (Array.isArray(a) ? a.length : 0)));
  for (let i = 0; i < maxHang; i += 1) {
    for (const ds of mangKetQua) {
      if (Array.isArray(ds) && ds[i]) gop.push(ds[i]);
    }
  }
  return gop;
}

function dungBaoCaoBong({
  truyVan,
  kqGoc,
  kqMoi,
  kenhDaDung,
  nguonXacMinh,
  netBoSung,
  mauThuan,
  ms,
  daGoiGlm,
  soTienLeBiChan,
  thoiGianTungChangMs,
  loiHoacQuaGio = null,
}) {
  const lyDoFailOpen = loiHoacQuaGio ? String(loiHoacQuaGio).slice(0, 80) : null;
  return {
    thoiDiem: new Date().toISOString(),
    coThuongHieu: Boolean(truyVan.thuongHieu),
    coModel: Boolean(truyVan.model),
    netTruoc: { ...kqGoc.bonNetHinhDung },
    netSau: { ...kqMoi.bonNetHinhDung },
    truocDu2BanChat: daDuHaiBanChat(kqGoc),
    sauDu2BanChat: daDuHaiBanChat(kqMoi),
    tuDuNhờTraWeb: !daDuHaiBanChat(kqGoc) && daDuHaiBanChat(kqMoi),
    vanPhaiHoiKhach: kqMoi.tranBacChoPhep < 8,
    tranBacTruoc: kqGoc.tranBacChoPhep,
    tranBacSau: kqMoi.tranBacChoPhep,
    kenhDaDung,
    daGoiGlm,
    soNguonXacMinh: nguonXacMinh.length,
    netBoSung: Object.keys(netBoSung),
    netSaiBiChan: mauThuan.length > 0,
    soTienLeBiChan,
    failOpen: Boolean(lyDoFailOpen),
    lyDoFailOpen,
    ms,
    thoiGianTungChangMs,
  };
}

function ghiBongAnDanh(dong) {
  try {
    const duongDan = dataPath(TE_BONG_TRA_WEB);
    setImmediate(() => {
      try {
        fs.appendFile(duongDan, `${JSON.stringify(dong)}\n`, () => {});
      } catch { /* khong lam hong luong khach */ }
    });
  } catch { /* bo qua loi ghi bong */ }
}

/**
 * Bao ngoai cong danh gia 4 net B0 kem tra web song song SearXNG + MiniMax -> GLM (neu bat).
 * @param {object|string} dauVao
 * @param {{
 *   env?: Record<string, string|undefined>,
 *   cheDo?: 'off'|'shadow'|'on',
 *   hanMs?: number,
 *   hanChotMs?: number,
 *   songSong?: boolean,
 *   ghiLogBong?: boolean,
 *   deps?: { timWeb?: Function, timMiniMax?: Function, fetchImpl?: Function, lookup?: Function, goiZai?: Function, ghiBong?: Function }
 * }} [tuyChon]
 */
async function danhGiaDuBanChatB0KemTraWeb(dauVao, tuyChon = {}) {
  const env = tuyChon.env || process.env;
  const cheDo = tuyChon.cheDo || cheDoTraWebBuoc0(env);
  if (cheDo === 'off') {
    return danhGiaDuBanChatB0(dauVao);
  }

  const objDauVao = typeof dauVao === 'string' ? { moTaKhach: dauVao } : (laObj(dauVao) ? dauVao : {});
  const b0Goc = laObj(objDauVao.ketQuaB0) ? objDauVao.ketQuaB0 : chuanHoaB0(objDauVao);
  const kqGoc = danhGiaDuBanChatB0({ ...objDauVao, ketQuaB0: b0Goc });
  const t0 = Date.now();
  const deps = tuyChon.deps || {};

  const truyVan = rutTruyVanSachB0(objDauVao, b0Goc);
  const coThuongHieuHoacModel = truyVan.thuongHieu.length >= 2 || truyVan.model.length >= 2;
  const conThieuNet = !kqGoc.veDuocSanPham;
  const coOzB0Tra = coCauHinhOzB0Tra(env, deps);
  const hanGoiCf = Math.min(HAN_CF_B0_TRA_MAC_DINH_MS, docHanMsTuTuyChon(tuyChon, env));
  const thanOzB0Tra = coOzB0Tra
    ? dungThanGoiOzB0Tra(
        {
          ...objDauVao,
          thuongHieu: truyVan.thuongHieu || objDauVao.thuongHieu,
          model: truyVan.model || objDauVao.model,
          tenHang: objDauVao.tenHang || truyVan.tenHang || b0Goc?.tenBanChatVi,
          tenHangEn: objDauVao.tenHangEn || b0Goc?.thuocTinhDaXacMinh?.tenHangEn,
          tenHangZh: objDauVao.tenHangZh || b0Goc?.thuocTinhDaXacMinh?.tenHangZh,
          cas: objDauVao.cas || objDauVao.casNo || objDauVao.casNumber || b0Goc?.thuocTinhDaXacMinh?.cas,
          maVach: objDauVao.maVach || objDauVao.barcode || objDauVao.ean || objDauVao.upc || b0Goc?.thuocTinhDaXacMinh?.maVach,
        },
        { hanMs: hanGoiCf }
      )
    : null;

  const ganSieuDuLieu = (kq, meta) => ({
    ...kq,
    tinHieuWebB0: meta,
  });

  if ((!coThuongHieuHoacModel && !thanOzB0Tra) || !conThieuNet) {
    return ganSieuDuLieu(kqGoc, {
      cheDo,
      daTraWeb: false,
      lyDoBoQua: !conThieuNet ? 'DA_DU_4_NET' : 'KHONG_CO_THUONG_HIEU_HOAC_MODEL',
      kenhDaDung: [],
      truyVanDaDung: truyVan,
      loaiTinHieu: 'WEB_SIGNAL',
      chiLaTinHieu: true,
      khongGoiMaHs: true,
      netBoSungTuWeb: {},
      nguonXacMinh: [],
      netSaiBiChan: false,
      soTienLeBiChan: 0,
      canhBaoMauThuan: [],
    });
  }

  const tranMs = docHanMsTuTuyChon(tuyChon, env);
  const hanChotMs = Number(tuyChon.hanChotMs) > 0 ? Number(tuyChon.hanChotMs) : (t0 + tranMs);
  const conBaoNhieuMs = () => Math.min(tranMs, hanChotMs - Date.now() - LE_AN_TOAN_MS);

  if (conBaoNhieuMs() <= 200) {
    return ganSieuDuLieu(kqGoc, {
      cheDo,
      daTraWeb: false,
      lyDoBoQua: 'HET_NGAN_SAC_THOI_GIAN',
      kenhDaDung: [],
      truyVanDaDung: truyVan,
      loaiTinHieu: 'WEB_SIGNAL',
      chiLaTinHieu: true,
      khongGoiMaHs: true,
      netBoSungTuWeb: {},
      nguonXacMinh: [],
      netSaiBiChan: false,
      soTienLeBiChan: 0,
      canhBaoMauThuan: [],
    });
  }

  let b0HienTai = b0Goc;
  let kqHienTai = kqGoc;
  const kenhDaDung = [];
  const netBoSungTuWeb = {};
  const nguonXacMinh = [];
  const canhBaoMauThuan = [];
  const daXacMinhUrl = new Set();
  let loiHoacQuaGio = null;
  let daGoiGlm = false;
  let soTienLeBiChan = 0;
  let tuVungDaNguCf = null;
  let thuocTinhHoaHocCf = null;
  const songSong = tuyChon.songSong !== false;
  const thoiGianTungChangMs = {
    searxngTimMs: 0,
    searxngXacMinhMs: 0,
    minimaxTimMs: 0,
    minimaxXacMinhMs: 0,
    ozB0TraMs: 0,
    soTrangWikiBiLocCf: 0,
    glmGoiMs: 0,
    glmXacMinhMs: 0,
    tongMs: 0,
    coVaoMiniMax: false,
    coVaoOzB0Tra: false,
    coVaoGlm: false,
    songSong,
  };

  let nguCanhCache = null;
  const layNguCanh = () => {
    if (!nguCanhCache) {
      nguCanhCache = tuNguCanh({
        thuongHieu: truyVan.thuongHieu,
        tenHang: truyVan.tenHang,
        model: truyVan.model,
      });
    }
    return nguCanhCache;
  };

  const dinhKhoanXm = async (dsNguon, labelQuaGio) => {
    let henXm;
    const HET_XM = Symbol('het_xm');
    const xmPromise = xacMinhNhieu(
      dsNguon,
      truyVan.model,
      deps.fetchImpl,
      { lookup: deps.lookup, nguCanh: layNguCanh() }
    ).catch(() => []);
    const dongHoXm = new Promise((r) => {
      henXm = setTimeout(() => r(HET_XM), Math.max(150, conBaoNhieuMs()));
      if (henXm.unref) henXm.unref();
    });
    const out = await Promise.race([xmPromise, dongHoXm]);
    clearTimeout(henXm);
    if (out === HET_XM) {
      loiHoacQuaGio = loiHoacQuaGio || labelQuaGio;
      return null;
    }
    return Array.isArray(out) ? out : [];
  };

  const xacMinhVaGopKenh = async (ketQuaTho, kenh, labelQuaGio) => {
    if (!Array.isArray(ketQuaTho) || ketQuaTho.length === 0 || conBaoNhieuMs() <= 120) {
      return 0;
    }
    const dsUngVien = [];
    for (const item of ketQuaTho) {
      if (!item || typeof item !== 'object') continue;
      const u = urlAnToan(item.url || item.link);
      if (!u || daXacMinhUrl.has(u)) continue;
      if (laNguonTienLeHaiQuanB0({ ...item, url: u })) {
        soTienLeBiChan += 1;
        daXacMinhUrl.add(u);
        continue;
      }
      if (nguonBiChan(u)) {
        daXacMinhUrl.add(u);
        continue;
      }
      daXacMinhUrl.add(u);
      const tieuDe = item.tieuDe || item.title || '';
      const doanTrichGoc = item.doanTrich || item.snippet || item.content || '';
      const trich = chonDoanTrichSach(doanTrichGoc, tieuDe);
      dsUngVien.push({ url: u, trich, tieuDe, doanTrichGoc });
    }
    if (dsUngVien.length === 0) return 0;

    const tXm0 = Date.now();
    const xmOut = await dinhKhoanXm(
      dsUngVien.map((d) => ({ url: d.url, trich: d.trich })),
      labelQuaGio
    );
    const xmMs = Date.now() - tXm0;

    if (Array.isArray(xmOut)) {
      const hopLeXm = [];
      const vanBanHopLe = [];
      for (let i = 0; i < xmOut.length; i += 1) {
        const xm = xmOut[i];
        const goc = dsUngVien[i];
        if (!xm || !xm.xacMinhOk || !goc) continue;
        const chuGoc = [goc.tieuDe, goc.doanTrichGoc].filter(Boolean).join('. ');
        if (truyVan.model.length >= 2) {
          const coModelTrongTrang = xm.modelCoMat === true || xm.modelChuanCoMat === true;
          const coModelTrongTrich = coModelCoDauCham(truyVan.model, chuGoc, layNguCanh())
            && (coModelTrongTrang || xm.trichCoMat === true);
          if (!coModelTrongTrang && !coModelTrongTrich) continue;
        } else if (xm.trichCoMat !== true) {
          continue;
        }
        hopLeXm.push(xm);
        vanBanHopLe.push(chuGoc);
      }

      if (hopLeXm.length > 0) {
        const gop = kiemTraVaGopKetQuaWeb({
          nguonList: hopLeXm,
          vanBanMoiNguon: vanBanHopLe,
          kenh,
          truyVan,
          b0HienTai,
          kqHienTai,
          objDauVao,
          netBoSungTuWeb,
          nguonXacMinhDaChapNhan: nguonXacMinh,
        });
        b0HienTai = gop.b0Moi;
        kqHienTai = gop.kqMoi;
        canhBaoMauThuan.push(...gop.mauThuanPhucTap);
      }
    }
    return xmMs;
  };

  try {
    const coKeyMiniMax = Boolean(String(env?.MINIMAX_API_KEY || '').trim());
    const coMiniMax = coThuongHieuHoacModel && (typeof deps.timMiniMax === 'function' || coKeyMiniMax);
    const choPhepGlm = Boolean(deps.goiZai);
    const goiTimMiniMax = typeof deps.timMiniMax === 'function' ? deps.timMiniMax : timWebMiniMax;
    const dsCauMiniMax = coMiniMax ? dungCauTimMiniMax(truyVan) : [];

    // Phat DONG LOAT SearXNG + MiniMax + Worker oz-b0-tra Cloudflare tu t0 duoi tran chung (neu songSong=true).
    let miniMaxPromise = null;
    let miniMaxController = null;
    let tMiniMax0 = 0;
    let minimaxXongLuc = 0;
    if (songSong && coMiniMax && dsCauMiniMax.length > 0 && conBaoNhieuMs() > 200) {
      tMiniMax0 = Date.now();
      miniMaxController = new AbortController();
      miniMaxPromise = chayTimMiniMax(dsCauMiniMax, goiTimMiniMax, {
        hanMs: Math.max(250, conBaoNhieuMs()),
        env,
        fetchImpl: deps.fetchImpl,
        signal: miniMaxController.signal,
      })
        .then((res) => { minimaxXongLuc = Date.now(); return res; })
        .catch(() => { minimaxXongLuc = Date.now(); return null; });
    }

    let ozB0TraPromise = null;
    let ozB0TraController = null;
    let tOzCf0 = 0;
    let ozCfXongLuc = 0;
    if (songSong && thanOzB0Tra && conBaoNhieuMs() > 200) {
      tOzCf0 = Date.now();
      ozB0TraController = new AbortController();
      ozB0TraPromise = goiOzB0Tra(thanOzB0Tra, {
        env,
        hanMs: Math.min(hanGoiCf, Math.max(300, conBaoNhieuMs())),
        fetchImpl: deps.fetchImpl,
        signal: ozB0TraController.signal,
        goiTrucTiep: deps.goiOzB0Tra,
      })
        .then((res) => { ozCfXongLuc = Date.now(); return res; })
        .catch(() => { ozCfXongLuc = Date.now(); return null; });
    }

    // ── Chang 1: SearXNG (0 token) ────────────────────────────────────────────────────────────────────────────
    if (coThuongHieuHoacModel) {
      const hanSearx = Math.min(HAN_SEARXNG_MAC_DINH_MS, Math.max(250, conBaoNhieuMs()));
      kenhDaDung.push('searxng');
      const tSearx0 = Date.now();
      const kqSearx = await timBangChungWeb(
        { tenHang: truyVan.tenHang, model: truyVan.model, thuongHieu: truyVan.thuongHieu },
        { timWeb: deps.timWeb, hanMs: hanSearx }
      );
      thoiGianTungChangMs.searxngTimMs = Date.now() - tSearx0;

      // timBangChungWeb tra null khi het han va 0 ket qua, nen kiem ca thoi gian cham tran hanSearx.
      if (kqSearx?.quaHan || (!kqSearx && thoiGianTungChangMs.searxngTimMs >= Math.max(200, hanSearx - 40))) {
        loiHoacQuaGio = 'SEARXNG_QUA_GIO';
      }

      if (Array.isArray(kqSearx?.ketQua) && kqSearx.ketQua.length > 0) {
        thoiGianTungChangMs.searxngXacMinhMs = await xacMinhVaGopKenh(
          kqSearx.ketQua,
          'searxng',
          'XAC_MINH_SEARXNG_QUA_GIO'
        );
      }
    }

    // ── Chang 2: MiniMax Search (chi doi/doc neu SearXNG chua du 2 ban chat) ──────────────────────────────────
    const canBoSungSauSearx = !kqHienTai.veDuocSanPham && canhBaoMauThuan.length === 0;
    if (!canBoSungSauSearx && miniMaxController) {
      try { miniMaxController.abort(); } catch { /* bo qua */ }
    }
    if (!canBoSungSauSearx && !thanOzB0Tra?.cas && !thanOzB0Tra?.maVach && ozB0TraController) {
      try { ozB0TraController.abort(); } catch { /* bo qua */ }
    }
    if (canBoSungSauSearx && coMiniMax && dsCauMiniMax.length > 0 && (miniMaxPromise || conBaoNhieuMs() > 200)) {
      thoiGianTungChangMs.coVaoMiniMax = true;
      kenhDaDung.push('minimax');
      if (!miniMaxPromise) {
        tMiniMax0 = Date.now();
        miniMaxController = new AbortController();
        miniMaxPromise = chayTimMiniMax(dsCauMiniMax, goiTimMiniMax, {
          hanMs: Math.max(250, conBaoNhieuMs()),
          env,
          fetchImpl: deps.fetchImpl,
          signal: miniMaxController.signal,
        })
          .then((res) => { minimaxXongLuc = Date.now(); return res; })
          .catch(() => { minimaxXongLuc = Date.now(); return null; });
      }

      let henMiniMax;
      const HET_MINIMAX = Symbol('het_minimax');
      const dongHoMiniMax = new Promise((r) => {
        henMiniMax = setTimeout(() => r(HET_MINIMAX), Math.max(120, conBaoNhieuMs()));
        if (henMiniMax.unref) henMiniMax.unref();
      });
      const kqMiniMax = await Promise.race([miniMaxPromise, dongHoMiniMax]);
      clearTimeout(henMiniMax);
      thoiGianTungChangMs.minimaxTimMs = Math.max(
        0,
        (kqMiniMax === HET_MINIMAX ? Date.now() : (minimaxXongLuc || Date.now())) - tMiniMax0
      );

      if (kqMiniMax === HET_MINIMAX) {
        try { miniMaxController?.abort(); } catch { /* bo qua */ }
        loiHoacQuaGio = loiHoacQuaGio || 'MINIMAX_QUA_GIO';
      } else if (Array.isArray(kqMiniMax) && kqMiniMax.length > 0) {
        thoiGianTungChangMs.minimaxXacMinhMs = await xacMinhVaGopKenh(
          kqMiniMax,
          'minimax',
          'XAC_MINH_MINIMAX_QUA_GIO'
        );
      }
    }

    // ── Chang 2b: Phich cam Worker Cloudflare oz-b0-tra (chay tu t0, loc nhieu Wiki + CAS/ma vach/Wikidata) ─────
    const canBoSungSauMiniMax = (!kqHienTai.veDuocSanPham || Boolean(thanOzB0Tra?.cas || thanOzB0Tra?.maVach))
      && canhBaoMauThuan.length === 0;
    if (!canBoSungSauMiniMax && ozB0TraController) {
      try { ozB0TraController.abort(); } catch { /* bo qua */ }
    }
    if (canBoSungSauMiniMax && thanOzB0Tra && (ozB0TraPromise || conBaoNhieuMs() > 200)) {
      thoiGianTungChangMs.coVaoOzB0Tra = true;
      kenhDaDung.push('oz_b0_tra');
      if (!ozB0TraPromise) {
        tOzCf0 = Date.now();
        ozB0TraController = new AbortController();
        ozB0TraPromise = goiOzB0Tra(thanOzB0Tra, {
          env,
          hanMs: Math.min(hanGoiCf, Math.max(300, conBaoNhieuMs())),
          fetchImpl: deps.fetchImpl,
          signal: ozB0TraController.signal,
          goiTrucTiep: deps.goiOzB0Tra,
        })
          .then((res) => { ozCfXongLuc = Date.now(); return res; })
          .catch(() => { ozCfXongLuc = Date.now(); return null; });
      }

      let henCf;
      const HET_CF = Symbol('het_oz_b0_tra');
      const dongHoCf = new Promise((r) => {
        henCf = setTimeout(() => r(HET_CF), Math.max(120, conBaoNhieuMs()));
        if (henCf.unref) henCf.unref();
      });
      const kqCf = await Promise.race([ozB0TraPromise, dongHoCf]);
      clearTimeout(henCf);
      thoiGianTungChangMs.ozB0TraMs = Math.max(
        0,
        (kqCf === HET_CF ? Date.now() : (ozCfXongLuc || Date.now())) - tOzCf0
      );

      if (kqCf === HET_CF) {
        try { ozB0TraController?.abort(); } catch { /* bo qua */ }
        loiHoacQuaGio = loiHoacQuaGio || 'OZ_B0_TRA_QUA_GIO';
      } else if (kqCf && kqCf.ok) {
        const daLoc = locTinHieuOzB0Tra(kqCf, {
          truyVan: thanOzB0Tra,
          tayMaHsFn: tayMaHsKhoiChu,
        });
        thoiGianTungChangMs.soTrangWikiBiLocCf = daLoc.soTrangWikiBiLoc;
        if (daLoc.tuVungDaNgu) tuVungDaNguCf = daLoc.tuVungDaNgu;
        if (daLoc.thuocTinhHoaHoc) thuocTinhHoaHocCf = daLoc.thuocTinhHoaHoc;

        const dsMoiCf = daLoc.tinHieuCoCauTruc.filter((item) => item.url && !daXacMinhUrl.has(item.url));
        for (const item of dsMoiCf) daXacMinhUrl.add(item.url);

        if (dsMoiCf.length > 0) {
          const gopCf = kiemTraVaGopKetQuaWeb({
            nguonList: dsMoiCf.map((d) => ({
              url: d.url,
              trich: d.vanBan.slice(0, 140),
              retrievedAt: kqCf.retrievedAt || null,
              snapshotHash: null,
            })),
            vanBanMoiNguon: dsMoiCf.map((d) => [d.tieuDe, d.vanBan].filter(Boolean).join('. ')),
            kenh: 'oz_b0_tra',
            truyVan,
            b0HienTai,
            kqHienTai,
            objDauVao,
            netBoSungTuWeb,
            nguonXacMinhDaChapNhan: nguonXacMinh,
          });
          b0HienTai = gopCf.b0Moi;
          kqHienTai = gopCf.kqMoi;
          canhBaoMauThuan.push(...gopCf.mauThuanPhucTap);
        }
      } else if (kqCf && kqCf.trangThai === 'qua_gio') {
        loiHoacQuaGio = loiHoacQuaGio || 'OZ_B0_TRA_QUA_GIO';
      }
    }

    // ── Chang 3: GLM (lib/web-facts.js) ngung goi song; chi chay khi tiem deps.goiZai ──────────────────────────
    const canFallbackGlm = !kqHienTai.veDuocSanPham && canhBaoMauThuan.length === 0;
    if (canFallbackGlm && choPhepGlm && conBaoNhieuMs() >= HAN_TOI_THIEU_GLM_MS) {
      const mucTieu = dinhKhoanMucTieuGlm(kqHienTai.bonNetHinhDung);
      if (mucTieu) {
        daGoiGlm = true;
        thoiGianTungChangMs.coVaoGlm = true;
        kenhDaDung.push('glm');
        const tGlm0 = Date.now();
        const rGlm = await webFacts(
          {
            brand: truyVan.thuongHieu,
            model: truyVan.model,
            mucTieu,
            timeoutMs: Math.max(400, conBaoNhieuMs()),
          },
          deps.goiZai ? { goi: deps.goiZai } : {}
        );
        thoiGianTungChangMs.glmGoiMs = Date.now() - tGlm0;

        const dsNguonGlm = [];
        if (Array.isArray(rGlm?.nguon)) {
          for (const n of rGlm.nguon) {
            const u = urlAnToan(n?.url);
            if (!u) continue;
            if (laNguonTienLeHaiQuanB0({ url: u, tieuDe: n?.title })) {
              soTienLeBiChan += 1;
              continue;
            }
            if (nguonBiChan(u)) continue;
            dsNguonGlm.push({ url: u, trich: lamSachChuWeb(n?.title || truyVan.model || truyVan.thuongHieu, 120) });
          }
        }

        if (rGlm?.cauTraLoi && dsNguonGlm.length > 0 && conBaoNhieuMs() > 120) {
          const tXmGlm0 = Date.now();
          const xmGlmOut = await dinhKhoanXm(dsNguonGlm, 'XAC_MINH_GLM_QUA_GIO');
          thoiGianTungChangMs.glmXacMinhMs = Date.now() - tXmGlm0;

          if (Array.isArray(xmGlmOut)) {
            const hopLeGlm = xmGlmOut.filter((xm) => {
              if (!xm || !xm.xacMinhOk) return false;
              if (truyVan.model.length >= 2) {
                return xm.modelCoMat === true || xm.modelChuanCoMat === true;
              }
              return xm.trichCoMat === true;
            });
            if (hopLeGlm.length > 0) {
              const dauTien = hopLeGlm[0];
              const gopGlm = kiemTraVaGopKetQuaWeb({
                nguonList: [dauTien],
                vanBanMoiNguon: [rGlm.cauTraLoi],
                kenh: 'glm',
                truyVan,
                b0HienTai,
                kqHienTai,
                objDauVao,
                netBoSungTuWeb,
                nguonXacMinhDaChapNhan: nguonXacMinh,
              });
              b0HienTai = gopGlm.b0Moi;
              kqHienTai = gopGlm.kqMoi;
              canhBaoMauThuan.push(...gopGlm.mauThuanPhucTap);
            }
          }
        }
      }
    }
  } catch (err) {
    // Fail-open tuyet doi: loi bat ngo khong bao gio lam hong Buoc 0 goc.
    loiHoacQuaGio = String(err?.message || 'TRA_WEB_LOI').slice(0, 80);
    kqHienTai = kqGoc;
  }

  const ms = Date.now() - t0;
  thoiGianTungChangMs.tongMs = ms;
  const baoCaoBong = dungBaoCaoBong({
    truyVan,
    kqGoc,
    kqMoi: kqHienTai,
    kenhDaDung,
    nguonXacMinh,
    netBoSung: netBoSungTuWeb,
    mauThuan: canhBaoMauThuan,
    ms,
    daGoiGlm,
    soTienLeBiChan,
    thoiGianTungChangMs,
    loiHoacQuaGio,
  });

  if (cheDo === 'shadow') {
    const ghiFn = deps.ghiBong || (tuyChon.ghiLogBong !== false ? ghiBongAnDanh : null);
    if (ghiFn) ghiFn(baoCaoBong);
    return ganSieuDuLieu(kqGoc, {
      cheDo: 'shadow',
      daTraWeb: true,
      kenhDaDung,
      truyVanDaDung: truyVan,
      loaiTinHieu: 'WEB_SIGNAL',
      chiLaTinHieu: true,
      khongGoiMaHs: true,
      netBoSungTuWeb,
      nguonXacMinh,
      netSaiBiChan: canhBaoMauThuan.length > 0,
      soTienLeBiChan,
      canhBaoMauThuan,
      loiHoacQuaGio,
      thoiGianTungChangMs,
      ...(tuVungDaNguCf ? { tuVungDaNguCf } : {}),
      ...(thuocTinhHoaHocCf ? { thuocTinhHoaHocCf } : {}),
      baoCaoBong,
    });
  }

  return ganSieuDuLieu(kqHienTai, {
    cheDo: 'on',
    daTraWeb: true,
    kenhDaDung,
    truyVanDaDung: truyVan,
    loaiTinHieu: 'WEB_SIGNAL',
    chiLaTinHieu: true,
    khongGoiMaHs: true,
    netBoSungTuWeb,
    nguonXacMinh,
    netSaiBiChan: canhBaoMauThuan.length > 0,
    soTienLeBiChan,
    canhBaoMauThuan,
    loiHoacQuaGio,
    thoiGianTungChangMs,
    ...(tuVungDaNguCf ? { tuVungDaNguCf } : {}),
    ...(thuocTinhHoaHocCf ? { thuocTinhHoaHocCf } : {}),
  });
}

/**
 * Chay bong khong chan tren duong khach: tra kqGoc ngay (0 ms tre them cho khach),
 * day luot tra web sang nen qua setImmediate kem tran hang doi <= 4 luot.
 */
function chayBongTraWebBuoc0Nen(dauVao, tuyChon = {}) {
  if (_dangChayBongNen >= SO_LUONG_BONG_TOI_DA) return false;
  _dangChayBongNen += 1;
  setImmediate(() => {
    Promise.resolve()
      .then(() => danhGiaDuBanChatB0KemTraWeb(dauVao, { ...tuyChon, cheDo: 'shadow' }))
      .catch(() => {})
      .finally(() => {
        _dangChayBongNen = Math.max(0, _dangChayBongNen - 1);
      });
  });
  return true;
}

module.exports = {
  danhGiaDuBanChatB0KemTraWeb,
  chayBongTraWebBuoc0Nen,
  cheDoTraWebBuoc0,
  rutTruyVanSachB0,
  rutNetTuVanBanWebSach,
  kiemTraMauThuanWebVsKhach,
  tayMaHsKhoiChu,
  chonDoanTrichSach,
  laNguonTienLeHaiQuanB0,
};
