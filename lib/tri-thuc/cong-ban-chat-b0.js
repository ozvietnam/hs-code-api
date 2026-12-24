'use strict';
/**
 * lib/tri-thuc/cong-ban-chat-b0.js — Don vi S1b: Thuoc "Nham Mat Ve Hang" 4 net
 * & Dinh tuyen Tran Bac Mo Dan 0 -> 2 -> 4 -> 8 o Buoc 0 (ADR-0016).
 *
 * Ham thuan tuy: 0 LLM, 0 goi mang, khong dot bien tham so dau vao.
 * Tuyet doi khong chot hay goi ma HS 4/6/8 so tai Buoc 0.
 */

const { chuanHoaB0, TRANG_THAI_B0, trichChuoiEvidenceB0 } = require('./dinh-danh-b0');
const { extractZhSpecs } = require('../zh-specs');
const { frameFor, doanChuong } = require('../attribute-frames');
const { khopModel, tuNguCanh } = require('../xac-minh-nguon');
const { chu: docCauLuat } = require('./ghim-toa-do');

const TRANG_THAI_BAN_CHAT_B0 = Object.freeze({
  RONG_CA_HAI_BAN_CHAT: 'RONG_CA_HAI_BAN_CHAT',
  DU_DINH_HUONG_2_4_SO: 'DU_DINH_HUONG_2_4_SO',
  DU_MO_TA_CHUAN_HAI_QUAN: 'DU_MO_TA_CHUAN_HAI_QUAN',
});

const BON_NET_HINH_DUNG = Object.freeze([
  'chatLieu',
  'dangTonTaiKichThuoc',
  'congDung',
  'cachLamViec',
]);

const CJK_RE = /[㐀-鿿豈-﫿]/;

// Danh tu chung rong nghia (khong tao ra net vat chat hay cong dung cu the).
const TU_RONG_NGHIA = new Set([
  'phu', 'kien', 'hang', 'mau', 'linh', 'vat', 'tu', 'tung', 'san', 'pham',
  'thiet', 'bi', 'bo', 'phan', 'dung', 'cu', 'may', 'moc', 'loai', 'khac',
  'hoa', 'model', 'type', 'ma', 'sp', 'cai', 'chiec', 'accessories', 'accessory',
  'spare', 'part', 'parts', 'sample', 'item', 'goods', 'product',
]);

// Cum tu danh tu rong trong tieng Trung
const RE_ZH_RONG = /(?:配件|耗材|样品|零件|附件|散件|物料|货物|产品|设备)/gu;

const reCumTu = (inner, flags = 'iu') =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`, flags);

// Cum doi tuong tac dong / be mat can che truoc khi quet chatLieu trong van ban tu do,
// tranh nhan nham "be mat kim loai" hay "mui khoan go" thanh chat lieu cua chinh san pham.
const RE_DOI_TUONG_TAC_DONG = reCumTu(
  '(?:bề\\s*mặt|trên\\s*bề\\s*mặt|cho\\s*bề\\s*mặt|' +
    'tẩy\\s*rửa|làm\\s*sạch|đánh\\s*bóng|tẩy\\s*gỉ|chống\\s*gỉ|bôi\\s*trơn|phủ\\s*lên|' +
    'dán|cắt|khoan|mài|phay|tiện|hàn|đúc|ép|uốn|bơm|lọc|hút|đo|cảm\\s*biến|gia\\s*công|' +
    'chuyên\\s*dùng\\s*(?:cho|trên)|dùng\\s*(?:cho|trên|để\\s*(?:tẩy|rửa|làm\\s*sạch|cắt|khoan|bơm|lọc|dán|đúc)))' +
    '\\s+(?:bề\\s*mặt\\s+)?(?:[\\p{L}\\p{N}]+\\s+){0,2}' +
    '(?:kim\\s*loại|nhựa|plastic|gỗ|đá|bê\\s*tông|thép|sắt|inox|đồng|nhôm|kẽm|cao\\s*su|thủy\\s*tinh|gốm|sứ|vải|da|giấy|nước|khí|dầu|hóa\\s*chất)' +
    '|(?:for|cleaning|cutting|drilling|welding|polishing|pumping|filtering)\\s+(?:[a-z0-9]+\\s+){0,2}' +
    '(?:metal|steel|wood|plastic|glass|stone|concrete|aluminum|aluminium|copper|rubber|water|oil|air)' +
    '|(?:表面|清洗|清洁|切割|钻孔|用于|适用于)\\s*(?:金属|塑料|木材|木|玻璃|石材|铝|铜|铁|钢)',
  'giu'
);

// Tu khoa chat lieu ban than hang hoa (chi xet sau khi da che cum doi tuong tac dong).
const RE_CHAT_LIEU = new RegExp(
  '(?:' +
    '(?<![\\p{L}\\p{N}])(?:' +
    'nhựa|plastic|polyoxymethylene|pom|pp|pe|hdpe|ldpe|pvc|abs|pc|polycarbonate|pmma|pet|pa|nylon|ptfe|teflon|pu|tpu|eva|peek|fr4|silicone|acrylic|epoxy|composite|' +
    'cao\\s*su|rubber|nbr|epdm|viton|latex|' +
    'kim\\s*loại|hợp\\s*kim|thép(?:\\s*không\\s*gỉ|\\s*cacbon|\\s*hợp\\s*kim|\\s*đúc)?|inox(?:\\s*\\d+)?|sắt|gang(?:\\s*đúc)?|' +
    'đồng(?:\\s*thau|\\s*đỏ|\\s*hợp\\s*kim)?|nhôm(?:\\s*hợp\\s*kim)?|kẽm|chì|thiếc|niken|titan|vonfram|crom|bạc|vàng|' +
    'thủy\\s*tinh|pha\\s*lê|gốm(?:\\s*sứ)?|sứ|ceramic|thạch\\s*anh|granit|đá\\s*tự\\s*nhiên|' +
    'gỗ(?:\\s*tự\\s*nhiên|\\s*công\\s*nghiệp)?|tre|nứa|giấy|bìa\\s*cứng|carton|' +
    'vải(?:\\s*dệt|\\s*không\\s*dệt)?|cotton|bông|polyester|len|lụa|sợi\\s*thủy\\s*tinh|sợi\\s*carbon|' +
    'da\\s*thật|da\\s*nhân\\s*tạo|da\\s*tổng\\s*hợp|giả\\s*da|leather|' +
    'axit|acid|etanol|metanol|aceton|toluen|benzen|etyl\\s*axetat|ethyl\\s*acetate|hợp\\s*chất\\s*(?:hữu\\s*cơ|vô\\s*cơ)|' +
    'steel|stainless\\s*steel|sus\\d+|ss\\d+|aluminum|aluminium|brass|copper|cast\\s*iron|alloy|titanium|zinc|glass|wood|paper|fabric' +
    ')(?![\\p{L}\\p{N}])' +
    '|(?:不锈钢|黄铜|紫铜|红铜|铸铁|铸钢|碳钢|铝合金|锌合金|工程塑料|塑料|塑胶|尼龙|硅胶|橡胶|陶瓷|玻璃|聚氨酯|聚乙烯|聚丙烯|木材|铜|铝|铁|钢)' +
  ')',
  'iu'
);

// Dang ton tai vat ly, hinh thai va kich thuoc / quy cach dong goi.
const RE_HINH_THAI_VAT_LY = new RegExp(
  '(?:' +
    '(?<![\\p{L}\\p{N}])(?:' +
    'tấm(?:\\s*lót)?|phiến|màng|lá|dải|cuộn|thanh|cây|ống|trục(?:\\s*ngang|\\s*đứng)?|lõi|khối|hạt|bột|viên|miếng|sợi|dây|cáp|lưới|' +
    'hộp|khay|giá\\s*đỡ|khung|nắp|vòng\\s*đệm|gioăng|phớt|bánh\\s*răng|họng\\s*hút(?:\\s*xả)?|' +
    'bo\\s*mạch|bảng\\s*mạch|bản\\s*mạch|pcb|pcba|' +
    'dạng\\s*(?:lỏng|gel|sệt|keo|bột|hạt|viên|khí|xốp|tấm|cuộn|thanh|ống)|dung\\s*dịch|hỗn\\s*dịch|nhũ\\s*tương|chất\\s*lỏng|' +
    'chữ\\s*nhật|hình\\s*tròn|hình\\s*vuông|lục\\s*giác|đặc\\s*không\\s*xốp|nguyên\\s*khối|' +
    'can|phuy|thùng|chai|lọ|bình|bồn|bể|túi|bao|tuýp|' +
    'sheet|plate|film|strip|rod|bar|pipe|tube|roll|powder|granule|liquid|solid|paste|gel|board|drum|bottle|tank|canister' +
    ')(?![\\p{L}\\p{N}])' +
    '|(?:板|片|膜|棒|管|卷|桶|瓶|袋|盒|液体|粉末|颗粒|电路板|主板)' +
  ')',
  'iu'
);

const RE_KICH_THUOC_QUY_CACH = reCumTu(
  '\\d+(?:[.,]\\d+)?\\s*(?:x|×|\\*)\\s*\\d+(?:[.,]\\d+)?(?:\\s*(?:x|×|\\*)\\s*\\d+(?:[.,]\\d+)?)?\\s*(?:mm|cm|m|inch)?' +
    '|\\d+(?:[.,]\\d+)?\\s*(?:mm|cm|dm|micron|µm|mil|inch|in|ft|m2|m3|cm2|cm3|mm2|lít|lit|ml|cc|kg|tấn|tan|gam|mg|gal|gallon)' +
    '|(?:DN\\s*\\d+|phi\\s*\\d+|ren\\s*G?\\d+\\/\\d+|G\\d+\\/\\d+)' +
    '|Ø\\s*\\d+'
);

// Cong dung (muc dich su dung, doi tuong phuc vu, he thong lap dat).
const RE_CONG_DUNG = new RegExp(
  '(?:' +
    '(?<![\\p{L}\\p{N}])(?:' +
    'dùng\\s*(?:để|cho|gia\\s*công)|sử\\s*dụng\\s*(?:cho|để|trong)|ứng\\s*dụng|chuyên\\s*dùng|phục\\s*vụ|' +
    'lắp\\s*(?:cho|trên|trong)|cho\\s*(?:máy|hệ\\s*thống|dây\\s*chuyền|tòa\\s*nhà|sàn\\s*xưởng|tủ\\s*điện|đường\\s*ống|xe)|' +
    'tẩy\\s*rửa|làm\\s*sạch|lau\\s*chùi|đánh\\s*bóng|tẩy\\s*gỉ|chống\\s*trượt|chống\\s*ồn|chống\\s*rung|chống\\s*thấm|chống\\s*cháy|' +
    'cách\\s*nhiệt|cách\\s*điện|làm\\s*kín|bịt\\s*kín|làm\\s*mát|tản\\s*nhiệt|sưởi\\s*ấm|gia\\s*nhiệt|' +
    'cấp\\s*nước|thoát\\s*nước|tưới\\s*tiêu|phòng\\s*cháy|bơm\\s*nước|nén\\s*khí|lọc\\s*(?:khí|nước|dầu)|tách\\s*nước|' +
    'gia\\s*công\\s*cơ\\s*khí|(?:làm\\s*)?đồ\\s*gá|đóng\\s*gói|bôi\\s*trơn|kết\\s*dính|sơn\\s*phủ|chiếu\\s*sáng|đo\\s*lường|phân\\s*tích|' +
    'dung\\s*môi|chất\\s*xúc\\s*tác|phụ\\s*gia|nguyên\\s*liệu|' +
    'khoan\\s*(?:gỗ|kim\\s*loại|bê\\s*tông|tường|đá)|cắt\\s*(?:gỗ|kim\\s*loại|đá|nhựa|vải|giấy)|' +
    'cleaning|washing|degreasing|anti-slip|non-slip|sealing|insulating|cooling|heating|water\\s*supply|machining|fixture|lubricating|adhesive|coating|solvent' +
    ')(?![\\p{L}\\p{N}])' +
    '|(?:清洗|清洁|防滑|密封|绝缘|冷却|加热|供水|过滤|机械加工|工装|润滑|粘合|用于|适用于)' +
  ')',
  'iu'
);

// Cach lam viec: nguyen ly van hanh, thong so dong luc hoac cach xu ly / gia cong cot loi (ban thanh pham).
const RE_CACH_LAM_VIEC = new RegExp(
  '(?:' +
    '(?<![\\p{L}\\p{N}])(?:' +
    'ly\\s*tâm|hướng\\s*trục|trục\\s*vít|piston|bánh\\s*răng|cánh\\s*gạt|chân\\s*không|thủy\\s*lực|khí\\s*nén|' +
    'điện\\s*từ|điện\\s*cơ|một\\s*chiều|xoay\\s*chiều|không\\s*đồng\\s*bộ|đồng\\s*bộ|cảm\\s*ứng|không\\s*chổi\\s*than|brushless|' +
    'động\\s*cơ\\s*(?:điện|bước|servo)|biến\\s*tần|inverter|stepper|servo|điện\\s*tử|vi\\s*xử\\s*lý|plc|rơ\\s*le|bán\\s*dẫn|' +
    'quang\\s*học|laser|siêu\\s*âm|hồng\\s*ngoại|từ\\s*trường|nhiệt\\s*điện|nén\\s*hơi|trao\\s*đổi\\s*nhiệt|thẩm\\s*thấu|điện\\s*phân|' +
    'hoạt\\s*động\\s*bề\\s*mặt|bằng\\s*tay|thủ\\s*công|cơ\\s*học|tự\\s*động|bán\\s*tự\\s*động|điều\\s*khiển|thường\\s*đóng|thường\\s*mở|' +
    'chưa\\s*gia\\s*cố|đã\\s*gia\\s*cố|không\\s*gia\\s*cố|ép\\s*đùn|cán\\s*nóng|cán\\s*nguội|kéo\\s*nguội|đúc|rèn|dập|lưu\\s*hóa|không\\s*lưu\\s*hóa|' +
    'tráng\\s*phủ|dệt\\s*kim|dệt\\s*thoi|không\\s*dệt|' +
    'rotary\\s*screw|centrifugal|pneumatic|hydraulic|solenoid|extruded|unreinforced|reinforced|vulcanized|' +
    '\\d+(?:[.,]\\d+)?\\s*(?:V|VAC|VDC|kV|W|kW|kVA|Hz|kHz|A|mA|bar|MPa|kPa|RPM)|DC\\s*\\d+V|AC\\s*\\d+V|\\d+\\s*pha' +
    ')(?![\\p{L}\\p{N}])' +
    '|(?:直流|交流|离心|螺杆|气动|液压|电磁|伺服|步进|变频|常闭|常开|自动|手动|未增强|挤出|控制)' +
  ')',
  'iu'
);

// Che pham hoa chat / dang long (khong phai hang ran da vat lieu)
const RE_CHE_PHAM_LONG = new RegExp(
  '(?:(?<![\\p{L}\\p{N}])(?:dung\\s*dịch|chế\\s*phẩm|hóa\\s*chất|chất\\s*tẩy|dung\\s*môi|keo|sơn|vecni|mực|dầu|mỡ|nhũ\\s*tương|hỗn\\s*hợp|xà\\s*phòng|liquid|solution|cleaner|detergent|adhesive|glue|paint|solvent|lubricant)(?![\\p{L}\\p{N}])|(?:清洗剂|清洁剂|溶剂|润滑油))',
  'iu'
);

// Hang ran co hinh thai phan loai theo vat lieu cau thanh (nhua/cao su/thep/go/gom...)
const RE_HANG_DA_VAT_LIEU = reCumTu(
  'tấm(?:\\s*lót)?|thảm|phiến|màng|lá|dải|cuộn|thanh|cây|ống|dây|cáp|hộp|túi|bao|khay|giá|kệ|khung|nắp|vòng\\s*đệm|gioăng|phớt|găng\\s*tay|bình|chai|cốc|ly|chén|bát|đũa|ốc|vít|bu\\s*lông|lò\\s*xo|lưới|mũi\\s*khoan|lưỡi\\s*cắt|dao\\s*cắt|khuôn'
);

// Bo phan / linh kien thay the va dau hieu da neu may chu
const RE_BO_PHAN_THAY_THE = reCumTu(
  'bo\\s*mạch|bảng\\s*mạch|bản\\s*mạch|mạch\\s*điện\\s*tử|pcb|pcba|bộ\\s*phận|linh\\s*kiện|phụ\\s*tùng|thay\\s*thế|cánh\\s*quạt|rotor|stator|vỏ\\s*máy|trục\\s*truyền|bánh\\s*răng|đầu\\s*phun|vòi\\s*phun|kim\\s*phun|spare\\s*part|replacement'
);
const RE_CO_MAY_CHU = new RegExp(
  '(?:(?<![\\p{L}\\p{N}])(?:dùng\\s*(?:cho|trên)|lắp\\s*(?:cho|trên)|của|cho)\\s+(?:máy|thiết\\s*bị|động\\s*cơ|xe|ô\\s*tô|tủ\\s*điện|dây\\s*chuyền|hệ\\s*thống|bộ\\s*lập\\s*trình|plc|máy\\s*nén|máy\\s*bơm|máy\\s*in|máy\\s*cnc|máy\\s*giặt)(?![\\p{L}\\p{N}])|(?:用于|适用于)\\s*[^，。;；]{2,20}(?:机|设备|系统))',
  'iu'
);

// Dong co / may moc thiet bi hoan chinh (khong bi bo phan thieu may chu)
const RE_DONG_CO = new RegExp(
  '(?:(?<![\\p{L}\\p{N}])(?:động\\s*cơ(?:\\s*(?:điện|bước|servo|xoay\\s*chiều|một\\s*chiều|không\\s*đồng\\s*bộ))?|electric\\s*motor|stepper\\s*motor|servo\\s*motor)(?![\\p{L}\\p{N}])|(?:交流电机|直流电机|步进电机|伺服电机|电机))',
  'iu'
);

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const boDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** Loc danh sach idCau chi giu lai cac id co that trong data/luat-goc/. */
function locIdCauThat(dsId) {
  const hopLe = [];
  for (const id of dsId) {
    if (typeof id === 'string' && docCauLuat(id) !== null && !hopLe.includes(id)) {
      hopLe.push(id);
    }
  }
  if (hopLe.length > 0) return hopLe;
  return ['gir:1#1', 'gir:1#2'].filter((id) => docCauLuat(id) !== null);
}

/** Rut thong tin tu input (hoac goi chuanHoaB0 khi chua co ketQuaB0) ma khong dot bien dau vao. */
function chuanBiNguon(dauVao) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (laObj(dauVao) ? dauVao : {});

  const b0 = laObj(input.ketQuaB0) ? input.ketQuaB0 : chuanHoaB0(input);
  const thuocTinh = laObj(b0.thuocTinhDaXacMinh) ? { ...b0.thuocTinhDaXacMinh } : {};

  // Bo sung tu thongSoZh qua extractZhSpecs neu dau vao co san ketQuaB0 nhung chua gop het thongSoZh.
  let zhRowsChinh = [];
  if (input.thongSoZh) {
    const zhInput = (typeof input.thongSoZh === 'string' || Array.isArray(input.thongSoZh))
      ? { specs: input.thongSoZh }
      : (laObj(input.thongSoZh) ? { specs: input.thongSoZh.specs, texts: input.thongSoZh.texts } : {});
    zhRowsChinh = extractZhSpecs(zhInput);
    for (const r of zhRowsChinh) {
      if (r.key && r.value && !thuocTinh[r.key]) {
        thuocTinh[r.key] = String(r.value).trim();
      }
    }
  }

  // Bo sung tu tepAnhTemMay (khong dot bien dau vao).
  const anhList = Array.isArray(input.tepAnhTemMay)
    ? input.tepAnhTemMay
    : (laObj(input.tepAnhTemMay) ? [input.tepAnhTemMay] : []);
  const anhTexts = [];
  for (const img of anhList) {
    if (!laObj(img)) continue;
    if (laObj(img.thongSoDocDuoc)) {
      for (const [k, v] of Object.entries(img.thongSoDocDuoc)) {
        if (k && v != null && String(v).trim() && !thuocTinh[k]) {
          thuocTinh[k] = chuoiSach(v);
        }
      }
    }
    const chuDoc = chuoiSach(img.chuDocDuoc);
    if (chuDoc) anhTexts.push(chuDoc);
  }

  // Bo sung tu duLieuHoaChat va dinhDanhSan neu truyen kem ketQuaB0.
  if (laObj(input.duLieuHoaChat)) {
    const hc = input.duLieuHoaChat;
    if (hc.tenHoaHoc && !thuocTinh.tenHoaHoc) thuocTinh.tenHoaHoc = chuoiSach(hc.tenHoaHoc);
    if (hc.cas && !thuocTinh.cas) thuocTinh.cas = chuoiSach(hc.cas);
    if (hc.doTinhKhiet && !thuocTinh.doTinhKhiet) thuocTinh.doTinhKhiet = chuoiSach(hc.doTinhKhiet);
    if (hc.trangThaiVatLy && !thuocTinh.form) thuocTinh.form = chuoiSach(hc.trangThaiVatLy);
  }

  const sanFrame = laObj(input.dinhDanhSan?.frame) ? input.dinhDanhSan.frame : null;
  if (sanFrame) {
    if (sanFrame.model && !thuocTinh.model) thuocTinh.model = chuoiSach(sanFrame.model);
    if (sanFrame.thuongHieu && !thuocTinh.thuongHieu) thuocTinh.thuongHieu = chuoiSach(sanFrame.thuongHieu);
    if (laObj(sanFrame.truong)) {
      for (const [k, v] of Object.entries(sanFrame.truong)) {
        if (k && v != null && String(v).trim() && !thuocTinh[k]) {
          thuocTinh[k] = chuoiSach(v);
        }
      }
    }
  }

  const evidenceTexts = trichChuoiEvidenceB0(input);
  const evZhRows = [];
  if (evidenceTexts.length > 0 && evidenceTexts.some((s) => CJK_RE.test(s))) {
    for (const r of extractZhSpecs({ texts: evidenceTexts.map((text) => ({ text })) })) {
      evZhRows.push(r);
      if (r.key && r.value && !thuocTinh[r.key]) {
        thuocTinh[r.key] = String(r.value).trim();
      }
    }
  }
  const zhRows = evZhRows.length > 0 ? [...zhRowsChinh, ...evZhRows] : zhRowsChinh;

  return { input, b0, thuocTinh, zhRows, zhRowsChinh, anhTexts, evidenceTexts, sanFrame };
}

/** Xac minh xem model co duoc bang chung nguon/catalog/tem may ho tro qua khopModel + tuNguCanh. */
function kiemTraModelThucChung({ input, b0, thuocTinh, anhTexts, sanFrame }) {
  const model = chuoiSach(thuocTinh.modelNumber || thuocTinh.model || '');
  if (!model) return false;
  const thuongHieu = chuoiSach(thuocTinh.thuongHieu || thuocTinh.brand || '');
  const tenHang = chuoiSach(b0.tenBanChatVi || input.moTaKhach || '');
  const tenKhac = [
    thuocTinh.machineFunction,
    thuocTinh.nguyenLyHoatDong,
    thuocTinh.chucNangChinh,
  ].filter(Boolean);
  const nguCanh = tuNguCanh({ thuongHieu, tenHang, model, tenKhac });

  const bangChungNgoai = [
    ...(Array.isArray(input.dinhDanhSan?.xacMinh?.nguon) ? input.dinhDanhSan.xacMinh.nguon.map((n) => n?.trich) : []),
    ...anhTexts,
    ...(Array.isArray(b0.nguonChungCo)
      ? b0.nguonChungCo
          .filter((n) => n?.nguon !== 'moTaKhach' && n?.nguon !== 'attributes.evidence')
          .map((n) => n?.trich)
      : []),
    sanFrame?.truong?.nguyenLyHoatDong,
    sanFrame?.truong?.chucNangChinh,
  ].map(chuoiSach).filter(Boolean);

  if (bangChungNgoai.length === 0) return false;
  if (khopModel(model, bangChungNgoai, nguCanh)) return true;
  const xacMinhMuc = input.dinhDanhSan?.xacMinh?.muc;
  return Boolean(
    sanFrame &&
    xacMinhMuc &&
    xacMinhMuc !== 'KHONG_NGUON' &&
    bangChungNgoai.some((s) => s.toLowerCase().includes(model.toLowerCase()))
  );
}

// ADR-0023 muc 1, 2: net thu nam (quy trinh san xuat / muc do che bien) chi GHI NHAN, khong chan Buoc 0.
// Che do net-thu-nam cua cong tac HS_THE_BAN_CHAT, mac dinh TAT: tat thi dau ra giu nguyen tung truong nhu truoc.
const NET_THU_NAM = 'quyTrinhSanXuatMucDoCheBien';
const NAM_NET_BAN_CHAT = Object.freeze([...BON_NET_HINH_DUNG, NET_THU_NAM]);
const { batCheDo } = require('../ban-chat/che-do');
const batTheBanChat = () => batCheDo('net-thu-nam');

/** Tim cum chu ve net thu nam trong mo ta cua khach. Khong doi trang thai, khong doi tran bac. */
function ghiNhanNetThuNam(vanBan, chuong) {
  const rong = { ten: NET_THU_NAM, coChu: false, chanBuoc0: false, truc: [] };
  try {
    // eslint-disable-next-line global-require
    const { timNetTrongLoiVan } = require('../ban-chat/net-trong-loi-van');
    const truc = timNetTrongLoiVan(String(vanBan || ''), chuong ? { chuong: String(chuong) } : {})
      .filter((g) => g.truc.startsWith('cheBien.'))
      .map((g) => ({ truc: g.truc, cum: g.cum }));
    return { ...rong, coChu: truc.length > 0, truc };
  } catch {
    return rong;
  }
}

/** Cham 4 net nham mat ve hang (bonNetHinhDung) tu nguon da chuan hoa. */
function chamBonNet({ vanBanTongHop, vanBanChinh, vanBanKhach, thuocTinh, zhRows }) {
  const zhKeys = new Set(zhRows.map((r) => r.key));
  const vanBanKhongDoiTuong = vanBanTongHop.replace(RE_DOI_TUONG_TAC_DONG, ' ');

  // 1. Net chatLieu: uu tien truong co cau truc (material, tenHoaHoc, chatLieuCuThe),
  // sau do moi quet van ban da che be mat / doi tuong tac dong.
  const chatLieu = Boolean(
    thuocTinh.material ||
    thuocTinh.chatLieuCuThe ||
    thuocTinh.tenHoaHoc ||
    zhKeys.has('material') ||
    RE_CHAT_LIEU.test(vanBanKhongDoiTuong)
  );

  // 2. Net dangTonTaiKichThuoc: hinh thai vat ly, quy cach dong goi hoac kich thuoc / trong luong.
  const dangTonTaiKichThuoc = Boolean(
    thuocTinh.dimensions ||
    thuocTinh.thickness ||
    thuocTinh.boreDiameter ||
    thuocTinh.strokeLength ||
    thuocTinh.pipeDiameter ||
    thuocTinh.crossSection ||
    thuocTinh.cableLength ||
    thuocTinh.volumeMl ||
    thuocTinh.capacityAh ||
    thuocTinh.operatingWeight ||
    thuocTinh.weight ||
    thuocTinh.packaging ||
    thuocTinh.physicalForm ||
    thuocTinh.form ||
    zhKeys.has('dimensions') ||
    zhKeys.has('pipeDiameter') ||
    zhKeys.has('packaging') ||
    RE_HINH_THAI_VAT_LY.test(vanBanTongHop) ||
    RE_KICH_THUOC_QUY_CACH.test(vanBanTongHop)
  );

  // Luu y bo phan thay the chua ro may chu: "dieu khien thay the" la co che dien tu, chua du cong dung he thong.
  // Chi xet dau hieu bo phan tren vanBanChinh (khong de chuoi evidence noi "cot linh kien" kich hoat nham),
  // nhung van cho phep evidence bo sung may chu qua vanBanTongHop.
  const boPhanThieuMayChu = RE_BO_PHAN_THAY_THE.test(vanBanChinh || vanBanTongHop) && !RE_CO_MAY_CHU.test(vanBanTongHop);

  // 3. Net congDung: muc dich su dung / he thong lap dat hoac dong tu chi chuc nang tac dong.
  const coTruongCongDung = Boolean(thuocTinh.chucNangChinh || thuocTinh.intendedUse || thuocTinh.application);
  const coCumCongDung = RE_CONG_DUNG.test(vanBanTongHop);
  const coFunctionKemCongDung = Boolean(
    thuocTinh.machineFunction &&
    RE_CONG_DUNG.test(thuocTinh.machineFunction)
  );
  const congDung = !boPhanThieuMayChu && (coTruongCongDung || coCumCongDung || coFunctionKemCongDung);

  // 4. Net cachLamViec: nguyen ly hoat dong, thong so dong luc, hoac cach xu ly / gia cong cot loi.
  const cachLamViec = Boolean(
    thuocTinh.nguyenLyHoatDong ||
    thuocTinh.operatingPrinciple ||
    thuocTinh.mechanism ||
    thuocTinh.voltage ||
    thuocTinh.power ||
    thuocTinh.frequency ||
    thuocTinh.rpm ||
    thuocTinh.pressureRating ||
    thuocTinh.currentRating ||
    thuocTinh.coolingCapacity ||
    thuocTinh.flowRate ||
    thuocTinh.machineFunction ||
    thuocTinh.applianceFunction ||
    zhKeys.has('voltage') ||
    zhKeys.has('power') ||
    zhKeys.has('machineFunction') ||
    RE_CACH_LAM_VIEC.test(vanBanTongHop) ||
    RE_CACH_LAM_VIEC.test(vanBanKhach)
  );

  return {
    bonNetHinhDung: {
      chatLieu,
      dangTonTaiKichThuoc,
      congDung,
      cachLamViec,
    },
    boPhanThieuMayChu,
  };
}

/** Xay dung cau truy van sach cho Cua A khi mo thong tim ung vien (khong bao gio rong neu tran >= 2). */
function dungCauTruyVanCuaA({ b0, input, thuocTinh, sanFrame }) {
  const gocA = chuoiSach(b0.cauTruyVanCuaA);
  if (gocA && !CJK_RE.test(gocA) && !laChuoiRongBanChat(gocA)) {
    return gocA;
  }

  const tenVi = chuoiSach(b0.tenBanChatVi);
  if (tenVi && !CJK_RE.test(tenVi) && !laChuoiRongBanChat(tenVi)) {
    return tenVi;
  }

  const nguyenLy = chuoiSach(sanFrame?.truong?.nguyenLyHoatDong || thuocTinh.nguyenLyHoatDong || thuocTinh.machineFunction);
  if (nguyenLy && !CJK_RE.test(nguyenLy)) {
    return nguyenLy.toLowerCase();
  }

  const moTa = chuoiSach(input.moTaKhach)
    .replace(/\b(?:model|mã\s*hàng|type)\s*[:#]?\s*[A-Za-z0-9._\-]+/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (moTa && !laChuoiRongBanChat(moTa)) {
    return moTa.toLowerCase();
  }

  const tuKhoa = [thuocTinh.tenHoaHoc, thuocTinh.chucNangChinh, thuocTinh.material, thuocTinh.model]
    .map(chuoiSach)
    .filter(Boolean)
    .join(' ');
  return tuKhoa || 'hang hoa can phan loai';
}

/** Kiem tra chuoi chi gom danh tu rong nghia ("Phu kien hang mau", "配件 耗材", ...). */
function laChuoiRongBanChat(vanBan) {
  const s = chuoiSach(vanBan);
  if (!s) return true;
  if (CJK_RE.test(s)) {
    const conLai = s.replace(RE_ZH_RONG, '').replace(/[\s,;.|/\\-]+/g, '').trim();
    return conLai.length === 0;
  }
  const tokens = boDau(s)
    .replace(/\b(?:model|type)\s*[:#]?\s*[a-z0-9._\-]+/gi, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((t) => TU_RONG_NGHIA.has(t) || /^\d+$/.test(t));
}

/** Sinh toi da 2 cau hoi mo cua nhom 4 so khi tranBacChoPhep thuoc {0, 2, 4}. */
function sinhCauHoiMoCua4So({
  trangThaiBanChat,
  tranBacChoPhep,
  bonNet,
  boPhanThieuMayChu,
  thieuChatLieuHangDaVatLieu,
  coTiengTrung,
  chuongUngVien,
}) {
  if (tranBacChoPhep === 8) return [];

  if (trangThaiBanChat === TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT) {
    return [
      {
        mucTieuBac: 0,
        questionVi: 'Mặt hàng này là sản phẩm gì (chất liệu, hình thái hoặc nguyên lý làm việc) và dùng vào công dụng gì cụ thể?',
        vaiTroNguoiTraLoi: coTiengTrung ? 'NHA_CUNG_CAP' : 'KHACH_MUA',
        hinhThucThuThap: coTiengTrung ? 'CHUP_TEM_NHAN' : 'CHON_1_CHAM',
        canCuCau: locIdCauThat(['gir:1#1', 'gir:1#2', 'phan:XVI:cg:2:a#1']),
      },
    ];
  }

  const cauHoi = [];

  if (boPhanThieuMayChu) {
    cauHoi.push({
      mucTieuBac: 4,
      questionVi: 'Bộ phận/bo mạch thay thế này được thiết kế để dùng riêng hay chủ yếu cho máy móc/hệ thống nào thuộc Phần XVI (hay dùng chung nhiều máy)?',
      vaiTroNguoiTraLoi: 'CHUYEN_VIEN_XNK',
      hinhThucThuThap: 'CHON_1_CHAM',
      canCuCau: locIdCauThat(['phan:XVI:cg:2:b#1', 'phan:XVI:cg:2:c#1', 'bieu:8537#1', 'bieu:8538#1']),
    });
    return cauHoi;
  }

  if (thieuChatLieuHangDaVatLieu) {
    cauHoi.push({
      mucTieuBac: 4,
      questionVi: 'Sản phẩm được làm từ chất liệu chính nào (nhựa/plastic, cao su lưu hóa, sắt thép, hay vật liệu khác)?',
      vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
      hinhThucThuThap: 'CHON_1_CHAM',
      canCuCau: locIdCauThat(['chuong:39:cg:10#1', 'bieu:3920#1', 'bieu:4016#1', 'bieu:7326#1']),
    });
    return cauHoi;
  }

  const mucTieu = tranBacChoPhep === 2 ? 2 : 4;
  if (!bonNet.congDung && !bonNet.cachLamViec) {
    cauHoi.push({
      mucTieuBac: mucTieu,
      questionVi: 'Mặt hàng này dùng cho công dụng gì và có gia công hoặc nguyên lý làm việc cốt lõi nào?',
      vaiTroNguoiTraLoi: 'KHACH_MUA',
      hinhThucThuThap: 'CHON_1_CHAM',
      canCuCau: locIdCauThat([
        'gir:1#1',
        chuongUngVien === '39' ? 'chuong:39:cg:1#1' : 'phan:XV:cg:3#1',
      ]),
    });
  } else if (!bonNet.chatLieu && !bonNet.dangTonTaiKichThuoc) {
    cauHoi.push({
      mucTieuBac: mucTieu,
      questionVi: 'Sản phẩm cấu tạo từ chất liệu gì và tồn tại ở dạng hình thái/kích thước cơ bản nào?',
      vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
      hinhThucThuThap: 'CHUP_TEM_NHAN',
      canCuCau: locIdCauThat([
        'gir:1#1',
        chuongUngVien === '85' ? 'chuong:85:cg:1#1' : 'chuong:84:cg:1#1',
      ]),
    });
  } else if (!bonNet.chatLieu) {
    cauHoi.push({
      mucTieuBac: mucTieu,
      questionVi: 'Chất liệu cấu thành chính của sản phẩm là gì?',
      vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
      hinhThucThuThap: 'CHON_1_CHAM',
      canCuCau: locIdCauThat(['gir:1#1', 'chuong:39:cg:1#1', 'phan:XV:cg:3#1']),
    });
  } else {
    cauHoi.push({
      mucTieuBac: mucTieu,
      questionVi: 'Vui lòng nêu rõ mục đích sử dụng chính hoặc quy cách/kích thước cơ bản để chốt đúng nhóm 4 số.',
      vaiTroNguoiTraLoi: 'KHACH_MUA',
      hinhThucThuThap: 'NHAP_THONG_SO_SO',
      canCuCau: locIdCauThat(['gir:1#1', 'gir:1#2']),
    });
  }

  return cauHoi.slice(0, 2);
}

/** Sinh goi y bo sung mo ta to khai ECUS (S6) khi chua du 4 net ve hang ma khong chan tra ma. */
function sinhGoiYBoSungMoTaHaiQuan({
  veDuocSanPham,
  choPhepTimUngVien,
  bonNet,
  boPhanThieuMayChu,
  laDongCoThieuW,
  laChePhamLong,
  chuongUngVien,
}) {
  if (veDuocSanPham) return [];
  if (!choPhepTimUngVien) {
    return [
      'Cần bổ sung mô tả có đủ chất liệu, dạng tồn tại và kích thước, công dụng và cách làm việc để lập mô tả Hải quan ECUS.',
    ];
  }

  const goiY = [];
  if (!bonNet.chatLieu) {
    goiY.push(
      laChePhamLong
        ? 'Bổ sung thành phần hóa chất / hoạt chất chính (MSDS hoặc CAS nếu có) để hoàn thiện mô tả tờ khai ECUS.'
        : 'Bổ sung chất liệu cấu thành chính (nhựa, cao su, hợp kim, thép không gỉ...) cho mô tả hàng ECUS.'
    );
  }
  if (!bonNet.dangTonTaiKichThuoc) {
    goiY.push('Bổ sung dạng tồn tại, kích thước hoặc quy cách đóng gói cơ bản để đạt chuẩn mô tả ECUS.');
  }
  if (!bonNet.congDung) {
    goiY.push(
      boPhanThieuMayChu
        ? 'Ghi rõ máy chủ hoặc hệ thống lắp đặt riêng của bộ phận thay thế để hoàn chỉnh khai báo ECUS.'
        : 'Ghi rõ công dụng hoặc đối tượng/hệ thống sử dụng sản phẩm trên tờ khai Hải quan.'
    );
  }
  if (!bonNet.cachLamViec) {
    goiY.push('Bổ sung nguyên lý làm việc hoặc cách gia công xử lý cốt lõi (cơ/điện/ép đùn/chưa gia cố...) cho tờ khai ECUS.');
  }
  if (laDongCoThieuW) {
    goiY.push('Bổ sung công suất đầu ra (W hoặc kW) để phục vụ phân nhóm 6-8 số (85.01) và khai báo thông số kỹ thuật ECUS.');
  }

  const khung = chuongUngVien ? frameFor(chuongUngVien) : null;
  if (khung && goiY.length < 3) {
    const batBuoc = khung.truong.filter((t) => t.batBuoc && t.ecusHint).slice(0, 1);
    for (const t of batBuoc) {
      goiY.push(`Tham chiếu khung Chương ${khung.chuong}: lưu ý trường ${t.labelVi} (${t.ecusHint}) khi chốt mô tả ECUS.`);
    }
  }

  return goiY;
}

/**
 * Danh gia do du ban chat Buoc 0 theo thuoc "Nham mat ve hang" 4 net va dinh tuyen tran bac 0/2/4/8.
 *
 * Ham thuan tuy: 0 LLM, 0 goi mang, khong dot bien `dauVao`.
 * Tuyet doi khong tra `hsCode`, `maHsChot`, hay `ketLuan` tai B0.
 *
 * @param {object|string} dauVao
 * @returns {object} KetQuaCongBanChatB0
 */
function danhGiaDuBanChatB0(dauVao) {
  const { input, b0, thuocTinh, zhRows, zhRowsChinh, anhTexts, evidenceTexts, sanFrame } = chuanBiNguon(dauVao);

  const vanBanKhach = chuoiSach(input.moTaKhach);
  const KHOA_CONG_DUNG_EVIDENCE = new Set(['intendedUse', 'application', 'usage']);
  const thuocTinhChinh = evidenceTexts.length > 0
    ? Object.entries(thuocTinh)
        .filter(([k, v]) => {
          if (KHOA_CONG_DUNG_EVIDENCE.has(k)) return false;
          const valSach = chuoiSach(v);
          if (!valSach) return false;
          if (k !== 'modelNumber' && k !== 'model' && evidenceTexts.some((ev) => ev === valSach || ev.includes(valSach))) {
            return false;
          }
          return true;
        })
        .map(([, v]) => chuoiSach(v))
    : Object.values(thuocTinh).map(chuoiSach);
  const vanBanChinh = [
    vanBanKhach,
    chuoiSach(b0.tenBanChatVi),
    ...anhTexts,
    ...(evidenceTexts.length > 0 && laObj(sanFrame?.truong) ? Object.values(sanFrame.truong).map(chuoiSach) : []),
    ...thuocTinhChinh,
    ...zhRowsChinh.map((r) => `${r.rawLabel} ${r.value}`),
  ].filter(Boolean).join(' | ');
  const vanBanTongHop = evidenceTexts.length > 0
    ? [
        vanBanKhach,
        chuoiSach(b0.tenBanChatVi),
        ...anhTexts,
        ...evidenceTexts,
        ...Object.values(thuocTinh).map(chuoiSach),
        ...zhRows.map((r) => `${r.rawLabel} ${r.value}`),
      ].filter(Boolean).join(' | ')
    : vanBanChinh;

  const coTiengTrung = CJK_RE.test(vanBanKhach) || Boolean(input.thongSoZh);
  const coModelThucChung = kiemTraModelThucChung({ input, b0, thuocTinh, anhTexts, sanFrame });

  const { bonNetHinhDung, boPhanThieuMayChu } = chamBonNet({
    vanBanTongHop,
    vanBanChinh,
    vanBanKhach,
    thuocTinh,
    zhRows,
  });

  const coBanChatVatChat = bonNetHinhDung.chatLieu || bonNetHinhDung.dangTonTaiKichThuoc;
  const coBanChatChucNang = bonNetHinhDung.congDung || bonNetHinhDung.cachLamViec;
  const veDuocSanPham =
    bonNetHinhDung.chatLieu &&
    bonNetHinhDung.dangTonTaiKichThuoc &&
    bonNetHinhDung.congDung &&
    bonNetHinhDung.cachLamViec;

  const laChePhamLong = RE_CHE_PHAM_LONG.test(vanBanTongHop);
  const laHangDaVatLieu = !laChePhamLong && RE_HANG_DA_VAT_LIEU.test(vanBanTongHop);
  const thieuChatLieuHangDaVatLieu = laHangDaVatLieu && !bonNetHinhDung.chatLieu;
  const laDongCoThieuW = RE_DONG_CO.test(vanBanTongHop) && !thuocTinh.power;

  const chuongDoan = doanChuong(vanBanTongHop);
  const chuongUngVien = sanFrame?.chuong || chuongDoan[0]?.chuong || null;

  let trangThaiBanChat;
  let tranBacChoPhep;

  if (!coBanChatVatChat && !coBanChatChucNang && !coModelThucChung) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
    tranBacChoPhep = 0;
  } else if (boPhanThieuMayChu || thieuChatLieuHangDaVatLieu) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    tranBacChoPhep = 4;
  } else if (coBanChatVatChat && coBanChatChucNang) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_MO_TA_CHUAN_HAI_QUAN;
    tranBacChoPhep = 8;
  } else {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    const duDinhVi4So =
      coModelThucChung ||
      (bonNetHinhDung.chatLieu && bonNetHinhDung.dangTonTaiKichThuoc) ||
      (bonNetHinhDung.congDung && bonNetHinhDung.cachLamViec) ||
      RE_DONG_CO.test(vanBanTongHop);
    tranBacChoPhep = duDinhVi4So ? 4 : 2;
  }

  const choPhepTimUngVien = tranBacChoPhep > 0;
  const cauTruyVanCuaA = choPhepTimUngVien
    ? dungCauTruyVanCuaA({ b0, input, thuocTinh, sanFrame })
    : null;

  const cauHoiMoCua4So = sinhCauHoiMoCua4So({
    trangThaiBanChat,
    tranBacChoPhep,
    bonNet: bonNetHinhDung,
    boPhanThieuMayChu,
    thieuChatLieuHangDaVatLieu,
    coTiengTrung,
    chuongUngVien,
  });

  const goiYBoSungMoTaHaiQuan = sinhGoiYBoSungMoTaHaiQuan({
    veDuocSanPham,
    choPhepTimUngVien,
    bonNet: bonNetHinhDung,
    boPhanThieuMayChu,
    laDongCoThieuW,
    laChePhamLong,
    chuongUngVien,
  });

  return {
    trangThaiBanChat,
    bonNetHinhDung,
    veDuocSanPham,
    tranBacChoPhep,
    choPhepTimUngVien,
    cauTruyVanCuaA,
    cauHoiMoCua4So,
    goiYBoSungMoTaHaiQuan,
    ...(batTheBanChat() ? { netThuNam: ghiNhanNetThuNam(vanBanTongHop, chuongUngVien) } : {}),
  };
}

module.exports = {
  danhGiaDuBanChatB0,
  TRANG_THAI_BAN_CHAT_B0,
  BON_NET_HINH_DUNG,
  NET_THU_NAM,
  NAM_NET_BAN_CHAT,
  ghiNhanNetThuNam,
};
