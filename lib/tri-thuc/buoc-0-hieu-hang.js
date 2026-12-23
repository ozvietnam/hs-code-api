'use strict';
/**
 * lib/tri-thuc/buoc-0-hieu-hang.js — Nhóm 0 (Bước 0): Hiểu Bản Chất Hàng Hóa trước Cửa A.
 *
 * Nguyên tắc kiến trúc:
 *   1. KHÔNG bóc tách lại Biểu thuế / Chú giải; chỉ làm sạch đầu vào khách & sàn TMĐT (1688/Taobao).
 *   2. Tải động các mảnh từ điển độc lập tại data/buoc-0/tu-dien/*.jsonl (nhiều chú ong mỗi ong 1 mảnh -> 0 xung đột).
 *   3. Gọi nối tiếp S1 (chuanHoaB0) + chấm 4 nét "Nhắm mắt vẽ hàng" & trần bậc mở dần 0 / 2 / 4 / 8 (ADR-0016).
 *   4. Hàm thuần tất định: 0 LLM, 0 mạng, 0 đọc biến môi trường, không đột biến tham số đầu vào, không chốt mã HS.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  chuanHoaB0, TRANG_THAI_B0, trichChuoiEvidenceB0, tachCacDoanEvidenceSach, reHetTu, RE_NHAN_MODEL, RE_DIEN_AP, RE_KICH_THUOC_DONG_GOI,
} = require('./dinh-danh-b0');
const { extractZhSpecs } = require('../zh-specs');
const { khopModel, tuNguCanh } = require('../xac-minh-nguon');
const { doanChuong } = require('../attribute-frames');
const { chu: docCauLuat } = require('./ghim-toa-do');
const { laMonKhac } = require('./don-chat-zh');

let _congBanChatModule = null;
try {
  // Tận dụng cong-ban-chat-b0 khi PR #2814 đã gộp vào nhánh hiện hành.
  _congBanChatModule = require('./cong-ban-chat-b0');
} catch {
  _congBanChatModule = null;
}

const THU_MUC_GOC = path.resolve(__dirname, '../..');
const TEP_NHIEU_TMDT = path.join(THU_MUC_GOC, 'data/buoc-0/nhieu-tmdt-zh.json');
const THU_MUC_TU_DIEN = path.join(THU_MUC_GOC, 'data/buoc-0/tu-dien');
const TEP_BO_PHAN_ZH = path.join(THU_MUC_GOC, 'data/parts-zh.json');
const TEP_TEN_NUT = path.join(THU_MUC_GOC, 'data/bieu-thue/2026.04.05/ten-nut.json');
const TEP_TAX_PVTM = path.join(THU_MUC_GOC, 'data/versions/tax-2026-11-21-pvtm.json');

const TRANG_THAI_BAN_CHAT_B0 = Object.freeze({
  RONG_CA_HAI_BAN_CHAT: 'RONG_CA_HAI_BAN_CHAT',
  DU_DINH_HUONG_2_4_SO: 'DU_DINH_HUONG_2_4_SO',
  DU_MO_TA_CHUAN_HAI_QUAN: 'DU_MO_TA_CHUAN_HAI_QUAN',
});

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;
const RE_RONG_KHACH = /(?:^|[\s,;])(?:phụ\s*kiện|linh\s*kiện|hàng\s*mẫu|hàng\s*hóa|vật\s*tư|tiêu\s*hao|phụ\s*tùng|sản\s*phẩm|thiết\s*bị|bộ\s*phận|dụng\s*cụ|máy\s*móc|loại\s*khác|mẫu\s*a\d+|spare\s*parts?|spares?|parts?|accessor(?:y|ies)|samples?|items?|goods|products?|(?:配件|耗材|样品|零件|附件|散件|物料|货物|产品|设备)+)(?=$|[\s,;])/giu;
const RE_PHI_HANG_HOA = /(?:优惠券|优惠卷|代金券|礼品卡|团购券|电子券|抵用券|代下单|到店堂食|打包自提|(?<![\p{L}\p{N}])(?:phiếu\s*ưu\s*đãi|e-?voucher|voucher|coupon|gift\s*card|mã\s*giảm\s*giá)(?![\p{L}\p{N}]))/iu;
const RE_HANG_HOA_THUC_CHUA_PHIEU = /(?:máy\s*in|giấy\s*in|mực\s*in|hộp\s*đựng|túi\s*đựng|bao\s*đựng|kệ\s*đựng|phôi\s*thẻ|thẻ\s*nhựa\s*trắng|打印机|印刷机|收纳盒|包装盒|卡套)/iu;
const RE_CHE_PHAM_LONG_B0 = /(?:(?<![\p{L}\p{N}])(?:dung\s*dịch|chế\s*phẩm|hóa\s*chất|chất\s*tẩy|dung\s*môi|keo|sơn|vecni|mực|dầu|mỡ|nhũ\s*tương|hỗn\s*hợp|xà\s*phòng|liquid|solution|cleaner|detergent|adhesive|glue|paint|solvent|lubricant)(?![\p{L}\p{N}])|(?:清洗剂|清洁剂|溶剂|润滑油))/iu;
const RE_HANG_DA_VAT_LIEU_B0 = /(?<![\p{L}\p{N}])(?:tấm(?:\s*lót)?|thảm|phiến|màng|lá|dải|cuộn|thanh|cây|ống|dây|cáp|hộp|túi|bao|khay|giá|kệ|khung|nắp|vòng\s*đệm|gioăng|phớt|găng\s*tay|bình|chai|cốc|ly|chén|bát|đũa|ốc|vít|bu\s*lông|lò\s*xo|lưới|mũi\s*khoan|lưỡi\s*cắt|dao\s*cắt|khuôn)(?![\p{L}\p{N}])/iu;

// Bộ lọc ngữ cảnh chống bắt nhầm chuỗi con trong từ điển Bước 0 (#1830 / Luật 9 #2852)
const RE_BO_NGU_DAY_CHUYEN_SAU = /^(?:的)?(?:生产线用?|专用|设备用|配件|维修|用(?![于來来]))/;
const RE_BO_NGU_LATIN_SAU = /^\s*(?:production\s*line|spare\s*parts?|accessories|repair|专用|生产线用?|设备用|配件|维修|用(?![于來来]))/iu;
// Danh từ chính (#3228). Cụm từ điển đứng ở vế bổ ngữ thì món hàng là thứ khác: "硫酸泵" là máy bơm, "Hộp đựng tai nghe" là cái hộp.
// Tiếng Trung để danh từ chính ở cuối nên xét chữ ngay SAU cụm; tiếng Việt để ở đầu nên xét chữ ngay TRƯỚC cụm trong cùng vế câu.
const RE_DANH_TU_CHINH_SAU_ZH = /^的?(?:外壳|壳(?!牌)|保护|防护|套(?!装|组)|包(?!装|邮|边|含)|袋(?!装)|收纳|盒(?!装)|箱(?!式|装)|桶(?!装)|瓶(?!装)|罐(?!装)|支架|挂架|架(?!式)|底座|座(?!式|椅)|盖(?!子)|塞(?!子)|刷(?!卡|新)|软管|管(?!状|理|道)|泵|阀|机(?!器|械|身|型|洗)|器(?!材|具)|仪(?!式)|模具|滤[网芯]|膜|垫|罩(?!杯)|挂钩|清[洗洁]|检测|测试|试纸|零件|部件|替换|贴纸|包装[盒袋箱机])/;
// Tên đơn chất (Chương 28, 29) hay được nhắc như thành phần hoặc bổ ngữ: "Bơm axit sunfuric", "Bia IPA", "Chất phủ bản mạch, thành phần: Toluene".
// Tiếng Việt để danh từ chính ở đầu, nên phần đứng TRƯỚC tên chất chỉ được là chữ dẫn; phần đứng sau ("đặc nóng", "đóng phuy", "Trung Quốc")
// chỉ tả chất đó. Tiếng Anh để danh từ chính ở cuối: "glycerin soap".
const CHU_TRUOC_DON_CHAT = 'hàng|lô|mới|chính\\s*hãng|cao\\s*cấp|nhập\\s*khẩu|bán|mua|cần|giá|tên\\s*hàng|mặt\\s*hàng|h(?:oá|óa|oa)\\s*chất|nguyên\\s*(?:liệu|chất)|phụ\\s*gia|dung\\s*môi(?:\\s*(?:pha|tẩy)\\s*sơn)?|dung\\s*dịch|nước\\s*tẩy|hữu\\s*cơ|vô\\s*cơ|chất|loại|dạng|bột|hạt|vảy|viên|tinh\\s*thể|khí|muối|cồn|rượu|a[xc][ií][td]|kiềm|xút|lỏng|rắn|khan|đậm\\s*đặc|tinh\\s*khiết|công\\s*nghiệp|kỹ\\s*thuật|thực\\s*phẩm|mỹ\\s*phẩm|dược\\s*dụng|xử\\s*lý\\s*nước|ngành|dùng|trong|đóng|can|thùng|phuy|bao|chai|lọ|solution|powder|liquid|refined|crude|anhydrous|industrial|technical|food|pharma|grade|pure|purity|chemical|solvent|raw|material|of|kg|g|ml|l|lít|tấn|[\\d.,]+\\s*(?:kg|g|ml|l|lít)?';
const RE_CHU_TRUOC_DON_CHAT = new RegExp(`(?<![\\p{L}\\p{N}])(?:${CHU_TRUOC_DON_CHAT})(?![\\p{L}\\p{N}])`, 'giu');
const RE_MON_SAU_DON_CHAT = new RegExp('^(?:-(?:\\p{L}|\\d{1,2}(?![\\d.,]*\\s*\\u0025))|\\s+(?:(?!(?:for|in|used)\\s)[a-z-]+\\s+){0,2}(?:pumps?|tanks?|valves?|bottles?|drums?|containers?|dispensers?|hoses?|sensors?|detectors?|meters?|analy[sz]ers?|test(?:er|s)?|kits?|strips?|gloves?|masks?|filters?|wipes?|pads?|soaps?|creams?|lotions?|toothpaste|shampoo|cleaners?|removers?|inks?|paints?|adhesives?|beers?|cakes?|cookies|batter(?:y|ies)(?!\\s+grade)|paper|films?|(?:co)?polymers?|rubber|latex|resins?|sol|bơm|bia|bánh|xà\\s*phòng)(?![\\p{L}\\p{N}]))', 'iu');
// Món đi kèm (#3228): "Máy hàn MIG, kèm 2 bép hàn", "torch with contact tip", "焊枪配导电嘴" thì món hàng là thứ đứng trước chữ "kèm".
// Tiếng Việt, tiếng Anh: trước chữ đó, bỏ hết lời dẫn ("hàng mới", "em hỏi mua") mà vẫn còn chữ thì chữ còn lại là tên hàng.
// Tiếng Trung: 配, 送 nằm trong rất nhiều từ ghép (配套, 自动送), nên chỉ tính khi đứng ngay sau chữ cuối của một tên hàng (机, 枪, 煲).
// Không xét 带: phần lớn là dây, đai (刹车带, 相机带, 工具带).
const RE_DI_KEM_VI = /(?<![\p{L}\p{N}]|(?:không|chưa)\s(?:(?:đi|có|bao\sgồm|cần|được)\s)?|mua\s\d{1,3}\s(?:\p{L}{1,6}\s?)?(?:,\s?)?|(?<!\p{L})tặng\s)(?:tặng\s+kèm|kèm|tặng|with|including)(?![\p{L}\p{N}])/iu;
const RE_LOI_DAN_VI = new RegExp(`(?<![\\p{L}\\p{N}])(?:${CHU_TRUOC_DON_CHAT}|em|anh|chị|mình|tôi|bên|shop|khách|công\\s*ty|hỏi|tư\\s*vấn|báo|xin|cho|muốn|nhập|đặt|gửi|giao|về|phần\\s*trăm|chi\\s*tiết|h(?:oá|óa|oa)|(?:chính|tiểu)\\s*ngạch|từ|tặng|mua|số\\s*lượng|cái|chiếc|mét|\\d+(?:[.,]\\d+)?\\p{L}{0,4}|mô\\s*tả|quy\\s*cách|ghi\\s*chú|thông\\s*(?:tin|số)|đặc\\s*điểm|sản\\s*phẩm|combo|bộ|trọn|đầy\\s*đủ|đủ|full|new|genuine|original|product|sẵn|có|là|và|quà|chào|ạ|giúp|giùm|tra|xem|kiểm|mã|hs|code|thuế|thủ\\s*tục|giấy\\s*tờ|của|các|này|khuyến\\s*mãi|free\\s*ship|sale|trung\\s*quốc|việt\\s*nam)(?![\\p{L}\\p{N}])`, 'giu');
// Bộ phận giày viết LIỀN sau tên giày ("运动鞋鞋底", "劳保鞋钢包头") là bộ phận rời; có dấu cách ("男鞋 鞋底防滑") thì chỉ tả đôi giày.
const RE_BO_PHAN_GIAY_LIEN_ZH = /^用?(?:鞋(?:底|垫|跟|面|盒|楦|撑|架|柜|刷|油|套)|钢?包头)/;
const RE_DI_KEM_ZH = /(?:[机器枪锅煲泵车壶炉柜箱仪椅桌床扇刀钳钻锯锤具脑宝套](?:标配|配|附带|附?赠?送|附?赠|附)|[灯表鞋](?:标配|配|附?赠?送|附?赠))(?:(?:\d{1,3}|[一两二三四五六七八九十])[个只条根件把支套]?)?(?:原装|全新|新款|同款|专用)?$/u;
function laMonDiKem(thuong, viTri) {
  const truoc = thuong.slice(Math.max(0, viTri - 3 * DAI_VE_XET), viTri).split(/[>\n]|[.!?]\s/).pop();
  const kem = RE_DI_KEM_VI.exec(truoc);
  const dung = kem === null ? '' : truoc.slice(0, kem.index);
  return /\p{L}{2}/u.test(dung.replace(RE_LOI_DAN_VI, ' '));
}
const laDonChat = (muc) => (muc?.nhom4DoiChieu || []).some((h) => /^(?:28|29)/.test(h));
// Danh từ chính của tên tiếng Việt đứng đầu, nên trước cụm chỉ được là lời dẫn, từ chỉ loại ("bộ", "đôi", "tấm"), tên hãng, hoặc chính danh từ
// chính của mục. Còn chữ Việt nào khác thì chữ đó mới là món hàng: "lót giày nam", "dây cột giày sneaker", "đầu bơm nước", "hộp đựng tai nghe".
// Dấu \u0001 đứng ngay trước cụm: "máy", "thiết bị" chỉ là từ chỉ loại khi liền cụm ("máy bơm nước"), còn "máy cuộn dây cáp" là một cái máy khác.
const RE_LOI_DAN_TEN = /(?<![\p{L}\p{N}])(?:hàng|lô|mới|chính\s*hãng|cao\s*cấp|nhập\s*khẩu|bán|mua|cần|giá(?!\s*đỡ)|tên\s*hàng|mặt\s*hàng|loại|dạng|công\s*nghiệp|kỹ\s*thuật|thực\s*phẩm|em|anh|chị|mình|tôi|bên|shop|cửa\s*hàng|siêu\s*thị|(?:tổng\s*)?kho|xưởng|đại\s*lý|(?:nhà\s*)?(?:phân\s*phối|cung\s*cấp)|chuyên|tìm(?:\s*nguồn)?|thanh\s*lý|xả|xuất\s*khẩu|nội\s*địa|sỉ|lẻ|buôn|xịn|rẻ|tốt|bền|đẹp|chất\s*lượng|(?:công\s*suất|hiệu\s*suất|năng\s*suất|áp\s*suất|áp\s*lực|tốc\s*độ|nhiệt\s*độ|điện\s*áp|độ\s*(?:bền|chính\s*xác|cứng|nhạy))\s*(?:cao|thấp|lớn)|thương\s*hiệu|hiệu|hãng|(?:nhật|hàn|thái|đức|mỹ|đài\s*loan|châu\s*âu)(?:\s*(?:bản|quốc|lan))?|hồng\s*kông|hong\s*kong|đã\s*qua\s*sử\s*dụng|cũ|đời|thế\s*hệ|khách|công\s*ty|hỏi|tư\s*vấn|nhờ|đang|sẽ|đã|vừa|dự\s*định|định|bao\s*gồm|gồm|ví\s*dụ|tồn(?:\s*kho)?|xách\s*tay|báo|bao\s+gia|xin|cho|muốn|nhập|đặt|gửi|giao|về|phần\s*trăm|h(?:oá|óa)|(?:chính|tiểu)\s*ngạch|từ|tặng|số\s*lượng|cái|chiếc|mét|\d+[\s-]*pins?|\d+(?:[.,]\d+)?\s*(?:tấn|tạ|yến|lạng|gam|lít|thùng|hộp|kiện|gói|chai|lọ|tá|vỉ|lốc|tờ)|(?:thùng|hộp|kiện|gói|chai|lọ|vỉ|lốc|bao|can|túi)(?=\s+\d+(?:[.,]\d+)?\s*(?:cái|chiếc|con|viên|bộ|đôi|cặp|tờ|tấm|cuộn|gói|hộp|chai|lọ|kg|g|gam|ml|l|lít|m|mét)(?![\p{L}\p{N}]))|\d+(?:[.,]\d+)?\p{L}{0,4}|mô\s*tả|quy\s*cách|ghi\s*chú|thông\s*(?:tin|số)|đặc\s*điểm|sản\s*phẩm|combo|bộ|trọn|đầy\s*đủ|đủ|sẵn|có|là|và|quà|chào|ạ|giúp|giùm|xem|(?:kiểm\s*)?tra(?=\s*(?:cứu|mã|hs|thuế|thủ|giúp|giùm|xem))|tra\s*cứu|mã|thuế|thủ\s*tục|giấy\s*tờ|của|các|này|khuyến\s*mãi|trung\s*quốc|việt\s*nam|kèm|(?:không|chưa)\s+(?:đi\s+)?kèm|(?:máy|thiết\s*bị|hệ\s*thống|cụm)(?=(?:\s*(?:máy|thiết\s*bị|cụm|bộ))?\s*\u0001)|đôi|cặp|tấm|cuộn|thanh|sợi|viên|cây|con|lớp|một|đồ|mẫu|siêu|đại|tiểu|kể\s*cả|(?:những|nhiều)\s*loại|miếng\s*dán(?=[\s\u0001]*kính)|đi[\s-]?ốt(?=[\s\u0001]*cầu)|dây(?=[\s\u0001]*(?:cáp|điện(?!\s*thoại)|đai|curoa|chuyền|thép|đồng(?!\s*hồ))))(?![\p{L}\p{N}])/giu;
// Số lượng đứng trước tên ("5 tấn …", "2 thùng …", "thùng 100 cái …") nằm trong mẫu trên: đơn vị tính chỉ được bỏ qua khi đứng cạnh con số; "100 vỏ …", "túi 15 inch …"
// thì chữ đó vẫn là món hàng.
// Tên riêng (hãng, địa danh) viết hoa từng chữ ở giữa vế câu trong khi tên hàng viết thường: "hàng Quảng Châu van điện từ", "hãng Rạng Đông đèn led âm trần".
// Chữ đầu vế viết hoa không nói lên điều gì; tên viết hoa đầu mọi chữ ("Bộ Lót Giày Thể Thao") cũng vậy, nên khi đó không xét.
const RE_TEN_RIENG = /(?<=[\p{L}\p{N}]\s)(?:\p{Lu}\p{Ll}+\s+){2,}/gu;
const RE_HOA_DAU_CHU = /^\p{Lu}\p{Ll}/u;
const coDauViet = (w) => /[\u0300\u0301\u0303\u0309\u0323\u0306\u0302\u031b]|đ/u.test(w.normalize('NFD')); // "Bürkert" có dấu mà không phải tiếng Việt
// Mác thép viết trước tên hàng ("inox 304 van điện từ", dịch từ tiếng Trung) chỉ tả vật liệu; đứng sau một từ chỉ loại ("tấm inox 304 …") thì đó là tấm thép.
const RE_MAC_THEP = /(?<![\p{L}\p{N}])(?:inox|(?:thép\s*không\s*gỉ|inox|sus|stainless\s*steel)\s*\d{3}l?)(?![\p{L}\p{N}])/giu;
const RE_TU_CHI_LOAI_THEP = /(?:tấm|cuộn|thanh|cây|dây|ống|lá|vòng|tam|cuon|day|ong)\s*\u0002/iu;
// Chữ nối đứng ngay trước cụm: "filter cho máy ảnh", "giá treo máy ảnh" thì cụm là thứ được phục vụ, không phải món bán.
const RE_NOI_TRUOC_VI = /(?<![\p{L}\p{N}])(?:đựng|chứa|cho|của|để|chống|khử|đo|thử|dò|lọc|treo|bảo\s*vệ|bọc|làm|sản\s*xuất|gắn|lắp|trong|trên|từ|bằng|tháo|rửa|vệ\s*sinh|làm\s*sạch|tẩy|gá|kẹp|đỡ|đóng\s*gói|gia\s*công|chế\s*biến|nồng\s*độ|mùi|vị)\s+(?:(?:các|cái|chiếc|bộ|loại)\s+)?$/iu;
// Món đứng đầu câu ("hộp …", "khung …", "pin …"): còn chữ đó sau khi bỏ lời dẫn thì nó mới là món bán. "Máy bơm nước" thì "máy" chỉ là từ chỉ loại.
const RE_DAU_LA_PHU_KIEN_VI = /^(?:(?:bộ|cái|chiếc|hàng|mới)\s+)*(?:vỏ|nắp|hộp|túi|bao|ốp|giá\s*đỡ|khung|chân\s*đế|đế|dây\s+(?:đeo|treo|nguồn|sạc|buộc|cáp|khoá|khóa)|khuôn|phụ\s*kiện|linh\s*kiện|phụ\s*tùng|bộ\s*phận|móc|kệ|thùng|máy|ốc|pin|ống|bơm|van|cảm\s*biến|đầu\s*(?:dò|nối|cắm)|lõi\s*lọc|mực\s*in|giấy\s*in|phích\s*cắm|jack\s*cắm|súng|công\s*tắc)(?:\s+\p{L}+){0,2}\s+$/iu;
// Tên món không mang dấu. Danh sách ĐÓNG, chỉ gồm chữ không trùng chữ Anh, tên hãng, lời dẫn; chữ ngoài danh sách thì nhận như tên lạ đứng trước.
const MON_KHONG_DAU = new Set(['vo', 'nap', 'khay', 'ong', 'mieng', 'ron', 'gioang', 'phot', 'khuon', 'luoi', 'moc', 'quai', 'xich', 'loa', 'balo',
  'linh kien', 'phu kien', 'phu tung', 'bo phan', 'cam bien', 'cao su', 'lo xo', 'gia do', 'gia treo', 'cu sac', 'bo mach', 'day dien', 'kim loai', 'mach dieu', 'mach dien', 'chan de',
  'dau bom', 'loi loc', 'vong dem', 'oc vit', 'canh quat', 'khop noi', 'mat bich', 'tan nhiet', 'cuon day', 'day sac', 'day deo', 'day nguon', 'bo sac', 'tu dung', 'hop dung', 'thung dung', 'tam nhua', 'can nhua', 'tay quay']);
// Trùng chữ Anh hay tên hãng ("tay", "day") thì chỉ tính khi là chữ DUY NHẤT còn lại trước một cụm tiếng Việt: "tay van". "Action cam máy ảnh" thì không.
const MON_MOT_CHU = new Set('hop de nut day tu tui tem tay vai dau loi nhan vong ren gai xe dao keo kem kinh chot binh'.split(' '));
/** Các chữ còn lại trước cụm, sau khi bỏ lời dẫn, có một món hàng viết bằng tiếng Việt. */
const coMonTiengViet = (con, cumTiengAnh) => con.some((w, i) => coDauViet(w) || MON_KHONG_DAU.has(w) || MON_KHONG_DAU.has(`${w} ${con[i + 1]}`))
  || (!cumTiengAnh && con.length === 1 && MON_MOT_CHU.has(con[0]));
// Tiếng Anh để danh từ chính ở cuối và trước "for", "of": "rubber sole for sneakers", "sneaker laces", "bag made of nylon". Trước "for" phải có một món; "for automotive
// solenoid valve", "suitable for home use water pump" thì không có món nào khác.
// Lời hỏi, lời chào hàng đứng đầu vế ("hs code for …", "price of …", "looking for …") không phải món hàng: bỏ đi rồi mới xét "for", "of". Chỉ gồm từ chức năng,
// từ hỏi mua, hỏi thuế; chữ lạ đứng trước "for" vẫn tính là một món ("gasket price for …").
const LOI_HOI_EN = 'a|an|the|what\\s+(?:is|are)|which|how\\s+(?:much|many)|i|we|you|my|our|me|us|can|could|please|pls|some|any|need(?:s|ed)?|want(?:s|ed)?|looking|searching|asking|find|buy(?:ing)?|purchas(?:e|ing)|import(?:s|ing|ed)?|export(?:s|ing|ed)?|order(?:s|ing)?|hs|codes?|dut(?:y|ies)|tax(?:es)?|tariffs?|rates?|customs|clearance|procedures?|classification|prices?|pricing|costs?|quot(?:e|es|ation|ations)|inquir(?:y|ies)|enquir(?:y|ies)|rfq|offers?|suppliers?|manufacturers?|factory|wholesale|retail|shipping|delivery|stock|ready|free|new|arrival|best|good|cheap|bulk|information|info|details|advice';
const RE_KHUNG_HOI_EN = new RegExp(`^\\s*(?:(?:${LOI_HOI_EN})\\s+)+(?:(?:for|of|about|on)\\s+)?`, 'i');
const RE_TRUOC_EN = /(?<![a-z0-9])(?!(?:suitable|designed|ideal|perfect|great|best|intended|specially)\s)[a-z][a-z0-9)]*[\s,]+(?:for|of|(?:woven|knitted|sewn|produced|crafted)\s+(?:from|with|by)|made\s+from|to\s+fit|used\s+(?:in|on|with)|compatible\s+with|fits?)\s+(?:[a-z0-9'&-]+\s+){0,8}$/iu;
// "100 kg of steel ball valve", "set of 3 solenoid valve": số lượng của chính món đó, miễn sau "of" không còn món khác ("2 sets of filter for …").
// Đọc từng chữ, không dùng mẫu tìm: số và đơn vị đan nhau ("111a 111a …") làm mẫu tìm chạy lâu gấp đôi sau mỗi chữ.
const DON_VI_EN = /^(?:sets?|packs?|box|boxes|cartons?|pairs?|pieces?|pcs|units?|lots?|kinds?|types?|tons?|kgs?|rolls?|bags?|containers?|pallets?|batch(?:es)?|shipments?|consignments?|samples?|dozens?)$/;
const CHU_NOI_EN = new Set(['for', 'of', 'to', 'with', 'used', 'made', 'in', 'on', 'from', 'by']);
function laSoLuongEn(truoc) {
  const chu = truoc.toLowerCase().match(/[a-z0-9'&.-]+/g) || [];
  const of = chu.lastIndexOf('of');
  if (of < 1 || chu.length - of > 9 || chu.slice(of + 1).some((w) => CHU_NOI_EN.has(w))) return false;
  const sauSo = (i) => /^\d[\d.]*$/.test(chu[i - 1] || ''); // "2 cartons", "100 mét": chữ liền sau con số là đơn vị
  const laLuong = (w, i) => DON_VI_EN.test(w) || /^\d[\d.]*[a-z]+$/.test(w) || (/^[a-z]+$/.test(w) && sauSo(i));
  return laLuong(chu[of - 1], of - 1) && chu.slice(0, of).every((w, i) => laLuong(w, i) || /^[\d.&'-]+$/.test(w) || /^(?:a|an|one|two|three|full|new)$/.test(w));
}
const RE_SAU_EN = /^(?:'s)?\s+(?:(?!(?:with|and|or|in|of|from|by|for|on|to|without|plus|incl\w*)\s)[a-z-]+\s+)?(?:laces?|soles?|insoles?|outsoles?|midsoles?|uppers?|heels?|tongues?|toe\s*caps?|box(?:es)?|cases?|covers?|bags?|straps?|parts?|spares?|accessor(?:y|ies)|cleaners?|polish|racks?|stands?|holders?|brackets?|mounts?|adapters?|chargers?|cables?|filters?|seals?|gaskets?|housings?|shells?|knobs?|handles?|lids?|caps?|protectors?|stickers?|labels?|repair\s*kits?|films?|wraps?|pulleys?|connectors?|fittings?|mou?lds?|tools?|components?|production\s*lines?)(?![a-z])/iu;
// "Steel coil slitting line", "solenoid valve testing machine": máy làm ra hoặc xử lý món đó.
const RE_MAY_LAM_RA_EN = /^\s+(?:(?!(?:with|and|or|in|of|from|by|for|on|to|without|plus|incl\w*)\s)[a-z-]+\s+){0,2}(?!for\s)[a-z]+ing\s+(?:machines?|lines?|equipments?)(?![a-z])/iu;
// "Van an toàn - phụ tùng", "bơm chân không (linh kiện thay thế)", "Linh kiện (bơm chân không)": người bán tách loại hàng và tên máy bằng dấu câu.
const LA_PHU_TUNG = 'phụ\\s*(?:tùng|kiện)|accessor(?:y|ies)|bộ\\s*phận|linh\\s*kiện|chi\\s*tiết|spare\\s*parts?|parts?\\s*only';
const RE_SAU_CUM = new RegExp(`^\\s*[-–—,(]\\s*(?:${LA_PHU_TUNG})(?!\\s*(?:chính|(?:bao\\s*)?gồm|đầy\\s*đủ|đủ|đi\\s*(?:kèm|cùng)|kèm|theo|tiêu\\s*chuẩn|included))(?![\\p{L}])`, 'iu');
const RE_TRUOC_CUM = new RegExp(`(?<![\\p{L}])(?:${LA_PHU_TUNG})(?:\\s+(?:thay\\s*thế|cho|của|for))?\\s*[-–—:(]\\s*(?:[\\p{L}\\d-]+\\s+){0,3}$`, 'iu');
const RE_CHU = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu; // "Cu-Ni", "hi-tech" là một chữ
/** Cụm chữ Latinh không đứng ở vị trí danh từ chính của tên hàng. */
function laBoNguLatin(muc, thuong, viTri, doDai, nguon) {
  const caCau = thuong.slice(Math.max(0, viTri - DAI_VE_XET), viTri);
  const truoc = caCau.split(/[,;:()（）【】[\]|/+>]|\s[-–—]\s/).pop();
  const cum = thuong.slice(viTri, viTri + doDai);
  const sau = thuong.slice(viTri + doDai, viTri + doDai + DAI_VE_XET);
  const nhom = muc?.nhom4DoiChieu || [];
  // "Linh kiện: tụ điện", "Phụ kiện: cáp sạc": chữ đầu là tên ngăn hàng, món bán là thứ đứng sau. Với máy, van của Chương 84 thì hai cách hiểu ngang nhau nên không
  // nhận. "Bộ phận: …", "Spare parts: …" luôn nói món rời.
  const nganHang = /(?<![\p{L}])(?:linh|phụ)\s*kiện\s*:\s*(?:[\p{L}\d-]+\s+){0,3}$/u.test(caCau) && !nhom.some((h) => h.startsWith('84'));
  if (!muc?.laBoPhan && (RE_SAU_CUM.test(sau) || (!nganHang && RE_TRUOC_CUM.test(caCau)))) return true;
  const cumTiengAnh = /^[\u0000-\u007f]+$/.test(cum);
  const truocEn = caCau.replace(/\s*[,(]\s*(?=(?:for|used|made|to fit|suitable)\s)/giu, ' ').split(/[,;:()（）【】[\]|/+>]|\s[-–—]\s/).pop().replace(RE_KHUNG_HOI_EN, ' '); // "Filter, for …", "Filter (for …)"
  if (cumTiengAnh && ((RE_TRUOC_EN.test(truocEn) && !laSoLuongEn(truocEn)) || RE_SAU_EN.test(sau) || RE_MAY_LAM_RA_EN.test(sau))) return true;
  if (cumTiengAnh && /^\s+machines?(?![a-z])/i.test(sau) && !nhom.some((h) => /^(?:8[45]|90)/.test(h))) return true;
  const mac = truoc.replace(RE_MAC_THEP, '\u0002');
  if (RE_TU_CHI_LOAI_THEP.test(mac)) return true;
  // Tên đơn chất hay đi sau "hoá chất", "dung dịch", "thùng": những chữ đó chỉ là lời dẫn với đơn chất.
  const conLai = (ve) => `${(laDonChat(muc) ? ve.replace(RE_LOI_DAN_VI, ' ') : ve).replace(/\u0002/g, ' ')}\u0001${cum}`.replace(RE_LOI_DAN_TEN, ' ').split('\u0001')[0].toLowerCase().match(RE_CHU) || [];
  const con = conLai(mac);
  if (!laDonChat(muc) && (RE_NOI_TRUOC_VI.test(truoc) || (con.length && RE_DAU_LA_PHU_KIEN_VI.test(truoc.trimStart())))) return true;
  // "Máy bơm nước", "máy biến áp": "máy" chỉ là từ chỉ loại khi chính mục đó là máy (Chương 84, 85, 90), như nhánh tiếng Anh "… machine".
  // "Máy túi zip", "máy nắp chai nhựa" là cái máy làm ra món đó.
  if (/(?<![\p{L}\p{N}])máy(?:\s+(?:máy|thiết\s*bị|cụm|bộ))?\s+$/u.test(truoc) && !nhom.some((h) => /^(?:8[45]|90)/.test(h))) return true;
  // "Lô hàng gồm X": X là hàng. "Bộ vải bao gồm vải dệt thoi và chỉ": trước chữ "gồm" đã có một món, cụm đứng sau chỉ là thành phần của món đó.
  const truocGom = truoc.replace(/(?<![\p{L}\p{N}])(?:bao\s*)?gồm(?![\p{L}\p{N}]).*$/su, '');
  if (truocGom !== truoc && conLai(truocGom.replace(RE_MAC_THEP, '\u0002')).length) return true;
  const danhTuChinh = cumTiengAnh ? [] : chuoiSach(muc?.tenBanChatVi || '').toLowerCase().split(/[\s,;(]+/).slice(0, 2);
  const veGoc = nguon && nguon.length === thuong.length && !RE_HOA_DAU_CHU.test(nguon.slice(viTri, viTri + doDai)) ? nguon.slice(viTri - truoc.length, viTri) : '';
  const veBoTenRieng = veGoc.replace(RE_TEN_RIENG, (m) => ' '.repeat(m.length)).toLowerCase();
  const conXet = veGoc && veBoTenRieng !== truoc ? conLai(veBoTenRieng.replace(RE_MAC_THEP, '\u0002')) : con;
  return coMonTiengViet(conXet.filter((w) => !danhTuChinh.includes(w)), cumTiengAnh);
}
const DAI_VE_XET = 80;
/** Tên hàng kèm thông số không dài tới mức này; phần sau không quét, để chuỗi dài bất thường không làm chậm máy. */
const DAI_CHU_TRA_TU_DIEN = 12000;

/** Cụm khớp ở vị trí này là bổ ngữ của một món hàng khác (không phải danh từ chính của câu) hay không. */
function laBoNguCuaMonKhac(item, { nguon, viTriNguon, khongKhoang, thuong, viTri, doDai }) {
  if (item.laTiengTrung) {
    if (/鞋$/.test(khongKhoang.slice(viTri, viTri + doDai)) && RE_BO_PHAN_GIAY_LIEN_ZH.test(nguon.slice(viTriNguon[viTri + doDai - 1] + 1, viTriNguon[viTri + doDai - 1] + 6))) return true;
    if (RE_DANH_TU_CHINH_SAU_ZH.test(khongKhoang.slice(viTri + doDai, viTri + doDai + 8)) || RE_DI_KEM_ZH.test(khongKhoang.slice(Math.max(0, viTri - 12), viTri))) return true;
    if (!laDonChat(item.muc)) return false;
    return laMonKhac(item.muc, nguon, viTriNguon[viTri], viTriNguon[viTri + doDai - 1] + 1);
  }
  const dau = Math.max(0, viTri - DAI_VE_XET);
  if (laBoNguLatin(item.muc, thuong, viTri, doDai, nguon)) return true;
  if (laMonDiKem(thuong, viTri)) return true;
  if (!laDonChat(item.muc)) return false;
  if (RE_MON_SAU_DON_CHAT.test(thuong.slice(viTri + doDai, viTri + doDai + DAI_VE_XET))) return true;
  let dan = thuong.slice(dau, viTri).split('>').pop();
  for (const c of item.muc.cumGoc) dan = dan.replaceAll(c.toLowerCase(), ' '); // hai tên của cùng một chất đứng cạnh nhau
  return /[\p{L}\p{N}]/u.test(dan.replace(RE_CHU_TRUOC_DON_CHAT, ' '));
}

const RE_HOA_CHAT_BE_MAT = /(?:抛光|修复|去污|清洁|清洗|除锈|划痕|研磨|打磨|上光|镀晶|kem\s*đánh\s*bóng|chất\s*đánh\s*bóng|tẩy\s*rửa|đánh\s*bóng|tẩy\s*gỉ|xóa\s*xước)/iu;
const RE_VAT_LIEU_BE_MAT = /(?:玻璃|钢化玻璃|瓷砖|陶瓷|金属)/;
const RE_LOP_DAN_BAO_VE = /(?:保护膜|贴膜|钢化膜|手机膜|镜头膜|miếng\s*dán|tấm\s*dán\s*màn\s*hình)/iu;
const RE_VAI_BOC_DA = /(?:面料|皮革|人造革|PU皮|皮套|沙发套|座套|vải\s*[\p{L}\s]{0,15}bọc|giả\s*da\s*[\p{L}\s]{0,15}bọc|bọc\s*sofa|bọc\s*ghế)/iu;
const RE_NOI_DUNG_TRONG_BAO_BI = /(?:可口可乐|可乐|汽水|啤酒|红酒|白酒|饮料|矿泉水|果汁|酱油|醋|试剂|氯化钠|(?<![\p{L}\p{N}])(?:coca(?:-?cola)?|pepsi|nước\s*ngọt|nước\s*suối|nước\s*ép|bia|rượu(?:\s*vang)?|nước\s*tương|giấm|thuốc\s*thử|dung\s*dịch\s*muối)(?![\p{L}\p{N}]))/iu;
const RE_BAO_BI_RONG_RO = /(?:空瓶|空罐|空盒|空桶|(?<![\p{L}\p{N}])(?:chai\s*rỗng|vỏ\s*chai|lọ\s*rỗng|hũ\s*rỗng|lon\s*rỗng|thùng\s*rỗng|empty\s*bottle)(?![\p{L}\p{N}]))/iu;
const NHOM_BAO_BI_RONG = new Set(['7010', '3923', '7310', '7612', '4819']);
const RE_DOI_TUONG_TAC_DONG_ZH = /(?:[^\s,;，；]{0,8})(?:玻璃|瓷砖|陶瓷|金属|不锈钢|木材|塑料)(?=[^\s,;，；]{0,12}(?:抛光|修复|去污|清洁|清洗|除锈|划痕|研磨|打磨))/g;
const KHOA_CAU_HOI_CU = 'question' + 'Vi';

// Chất liệu kỹ thuật & công nghiệp phổ biến (mở rộng trên 1688/Taobao, ưu tiên cụm dài trước).
const CHAT_LIEU_MO_RONG_ZH_VI = [
  ['316L不锈钢', 'thép không gỉ 316L'],
  ['316不锈钢', 'thép không gỉ 316'],
  ['304不锈钢', 'thép không gỉ 304'],
  ['聚四氟乙烯', 'nhựa PTFE'],
  ['铁氟龙', 'nhựa PTFE'],
  ['热塑性聚氨酯', 'nhựa TPU'],
  ['丁腈橡胶', 'cao su NBR'],
  ['硅氟橡胶', 'cao su fluorosilicone'],
  ['有机玻璃', 'nhựa acrylic PMMA'],
  ['聚甲醛', 'nhựa POM'],
  ['工程塑料', 'nhựa kỹ thuật'],
  ['铝合金', 'hợp kim nhôm'],
  ['锌合金', 'hợp kim kẽm'],
  ['不锈钢', 'thép không gỉ'],
  ['氟橡胶', 'cao su FKM'],
  ['三元乙丙', 'cao su EPDM'],
  ['聚氨酯', 'nhựa PU'],
  ['亚克力', 'nhựa acrylic PMMA'],
  ['聚丙烯', 'nhựa PP'],
  ['聚乙烯', 'nhựa PE'],
  ['聚氯乙烯', 'nhựa PVC'],
  ['聚碳酸酯', 'nhựa PC'],
  ['铸铁', 'gang đúc'],
  ['球墨铸铁', 'gang cầu'],
  ['铸钢', 'thép đúc'],
  ['碳钢', 'thép cacbon'],
  ['黄铜', 'đồng thau'],
  ['紫铜', 'đồng đỏ'],
  ['赛钢', 'nhựa POM'],
  ['硅胶', 'cao su silicone'],
  ['橡胶', 'cao su'],
  ['丁腈', 'cao su NBR'],
  ['尼龙', 'nhựa nylon PA'],
  ['塑料', 'nhựa'],
  ['塑胶', 'nhựa'],
  ['陶瓷', 'gốm sứ'],
  ['玻璃', 'thủy tinh'],
  ['木材', 'gỗ'],
  ['铜', 'đồng'],
  ['铝', 'nhôm'],
  ['铁', 'sắt'],
  ['钢', 'thép'],
];

const CHAT_LIEU_KY_THUAT_LATIN = [
  { re: /\b(?:PTFE|TEFLON)\b/iu, vi: 'nhựa PTFE' },
  { re: /\b(?:POM|ACETAL|DELRIN)\b/iu, vi: 'nhựa POM' },
  { re: /\b(?:PMMA|ACRYLIC)\b/iu, vi: 'nhựa acrylic PMMA' },
  { re: /\bTPU\b/iu, vi: 'nhựa TPU' },
  { re: /\b(?:NBR|BUNA-N)\b/iu, vi: 'cao su NBR' },
  { re: /\b(?:FKM|VITON)\b/iu, vi: 'cao su FKM' },
  { re: /\bEPDM\b/iu, vi: 'cao su EPDM' },
  { re: /\b(?:HDPE|LDPE|PE)\b/iu, vi: 'nhựa PE' },
  { re: /\b(?:UPVC|CPVC|PVC)\b/iu, vi: 'nhựa PVC' },
  { re: /\b(?:PA66|PA6|NYLON)\b/iu, vi: 'nhựa nylon PA' },
  { re: /\b(?:PP|POLYPROPYLENE)\b/iu, vi: 'nhựa PP' },
  { re: /\b(?:ABS)\b/iu, vi: 'nhựa ABS' },
  { re: /\b(?:INOX\s*316L?|SUS\s*316L?|316L?)\b/iu, vi: 'thép không gỉ 316' },
  { re: /\b(?:INOX\s*304|SUS\s*304|304)\b/iu, vi: 'thép không gỉ 304' },
  { re: /\bPU\b/iu, vi: 'nhựa PU' },
];

const BO_NGU_VO_THAN_ZH = new Set(['外壳', '壳体', '阀体', '机身', '主体', '泵体', '箱体']);

const RE_CHAT_LIEU_VI = /(?:nhựa|cao\s*su|thép(?:\s*không\s*gỉ)?|inox|gang(?:\s*đúc|\s*cầu)?|đồng(?:\s*thau|\s*đỏ)?|nhôm|hợp\s*kim|kẽm|kim\s*loại|gỗ|thủy\s*tinh|gốm|sứ|giấy|vải|da|silicone|nylon|ptfe|pom|tpu|nbr|fkm|epdm|pvc|pp|pe|abs|pmma|hóa\s*chất|dung\s*dịch)/iu;
const RE_DANG_KICH_THUOC_VI = /(?:\b\d+(?:[.,]\d+)?\s*(?:x|\*)\s*\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s*(?:mm|cm|dm|m|lít|l|ml|kg|g|dn\s*\d+|pn\s*\d+|g\s*\d+\/\d+|φ\s*\d+|đường\s*kính|dài|rộng|dày|kích\s*thước|cỡ|tấm|ống|cuộn|can|thùng|bình|chai|hộp|túi|bộ|vòng|trục|dạng\s*lỏng|dạng\s*bột|dạng\s*hạt|dạng\s*thanh|dạng\s*tấm))/iu;
const RE_CONG_DUNG_VI = /(?:dùng\s+(?:để|cho|trong)|phục\s*vụ|chống\s*trượt|giảm\s*chấn|bịt\s*kín|làm\s*kín|tẩy\s*rửa|cấp\s*nước|bơm\s*nước|đo\s*nhiệt|điều\s*khiển|đóng\s*cắt|bảo\s*vệ|cách\s*điện|cách\s*nhiệt|truyền\s*động|lọc|kết\s*nối|chứa|đựng|đóng\s*gói|bôi\s*trơn|gạt\s*mực|chiếu\s*sáng|cảm\s*biến|biến\s*đổi|chỉnh\s*lưu|chặt|rửa|nướng|thanh\s*trùng|tiệt\s*trùng)/iu;
const RE_NGUYEN_LY_VI = /(?:ly\s*tâm|trục\s*vít|trục\s*ngang|một\s*chiều|xoay\s*chiều|khí\s*nén|thủy\s*lực|điện\s*từ|quang\s*điện|cảm\s*ứng|siêu\s*âm|nhiệt\s*điện|kỹ\s*thuật\s*số|tương\s*tự|đóng\s*ngắt|chống\s*quá\s*tải|giảm\s*áp|điều\s*áp|màng|bánh\s*răng|piston|bước|servo|tự\s*động|bằng\s*tay|ép\s*đùn|chưa\s*gia\s*cố|nguồn\s*xung|pid|rs485|ac\s*\d+v|dc\s*\d+v|\b\d+\s*(?:v|w|kw|a|hz)\b)/iu;
const RE_BO_PHAN_ROI = /(?:bo\s*mạch|bảng\s*mạch|màng\s*bơm|màng\s*cao\s*su|vòng\s*đệm|gioăng|phớt|thanh\s*gạt|lưỡi\s*gạt|cuộn\s*hút|cuộn\s*dây|bánh\s*răng|khớp\s*nối|con\s*trượt|ổ\s*bi|vòng\s*bi|đầu\s*dò|mô-đun|module|linh\s*kiện|bộ\s*phận|thay\s*thế)/iu;

let _cache = null;
let _cacheTenEnNhom4 = null;
let _cacheIdCauHopLe = new Map();

function docJsonAnToan(tep, macDinh) {
  try {
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } catch {
    return macDinh;
  }
}

/**
 * Nạp bảng tenEn chuẩn biểu thuế cho tất cả nhóm 4 số (01..97):
 * ưu tiên data/bieu-thue/2026.04.05/ten-nut.json (tenMa rồi ten),
 * bổ sung fallback từ data/versions/tax-2026-11-21-pvtm.json cho nhóm đơn dòng (<ma4>0000).
 */
function napTenEnNhom4BieuThue() {
  if (_cacheTenEnNhom4) return _cacheTenEnNhom4;
  const bang = new Map();
  const tenNut = docJsonAnToan(TEP_TEN_NUT, {});
  for (const nguon of [tenNut.ten, tenNut.tenMa]) {
    if (!nguon || typeof nguon !== 'object') continue;
    for (const [ma, info] of Object.entries(nguon)) {
      if (!/^\d{4}$/.test(ma)) continue;
      const tenEn = String(info?.tenEn || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (tenEn) bang.set(ma, tenEn);
    }
  }
  const pvtm = docJsonAnToan(TEP_TAX_PVTM, {});
  for (const [ma8, info] of Object.entries(pvtm || {})) {
    if (!/^\d{4}0000$/.test(ma8)) continue;
    const ma4 = ma8.slice(0, 4);
    if (bang.has(ma4)) continue;
    const tenEn = String(info?.en || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (tenEn) bang.set(ma4, tenEn);
  }
  _cacheTenEnNhom4 = bang;
  return _cacheTenEnNhom4;
}

function layTenEnNhom4BieuThue(ma4) {
  const chuan = String(ma4 || '').trim();
  if (!/^\d{4}$/.test(chuan)) return null;
  return napTenEnNhom4BieuThue().get(chuan) || null;
}

function datLaiBoNhoDemBuoc0() {
  _cache = null;
  _cacheIdCauHopLe = new Map();
}

/**
 * Nạp toàn bộ từ điển Bước 0 từ data/buoc-0/tu-dien/*.jsonl và danh sách nhiễu TMĐT.
 * Không ghi tệp, không gọi LLM, sắp theo độ dài cụm gốc giảm dần để khớp chuẩn nhất.
 */
function napTuDienBuoc0() {
  if (_cache) return _cache;

  const nhieu = docJsonAnToan(TEP_NHIEU_TMDT, { cumNhieu: [], kyTuTrangTri: [] });
  const cumNhieu = [...new Set((nhieu.cumNhieu || []).map((x) => String(x || '').normalize('NFC').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  const kyTuTrangTri = [...new Set((nhieu.kyTuTrangTri || []).map((x) => String(x || '').trim()).filter(Boolean))];

  const boPhanRaw = docJsonAnToan(TEP_BO_PHAN_ZH, { parts: {} });
  const boPhanZh = new Map();
  for (const [k, v] of Object.entries(boPhanRaw.parts || {})) {
    if (k && v?.vi) boPhanZh.set(k.normalize('NFC'), String(v.vi).trim());
  }

  const muc = [];
  const cumKhopIndex = [];

  if (fs.existsSync(THU_MUC_TU_DIEN)) {
    const teps = fs.readdirSync(THU_MUC_TU_DIEN).filter((f) => f.endsWith('.jsonl')).sort();
    for (const f of teps) {
      const lines = fs.readFileSync(path.join(THU_MUC_TU_DIEN, f), 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const obj = JSON.parse(line);
        const tenEnBieuThue = {};
        for (const ma4 of obj.nhom4DoiChieu || []) {
          const tenEn = layTenEnNhom4BieuThue(ma4);
          if (tenEn) tenEnBieuThue[ma4] = tenEn;
        }
        obj.tenEnBieuThue = tenEnBieuThue;
        muc.push(obj);
        for (const cum of obj.cumGoc || []) {
          const chuan = String(cum || '').normalize('NFC').trim();
          if (!chuan) continue;
          const laTiengTrung = CJK_RE.test(chuan);
          cumKhopIndex.push({
            cum: chuan,
            cumBoKhoangTrang: chuan.replace(/\s+/g, ''),
            laTiengTrung,
            cumThuong: laTiengTrung ? '' : chuan.toLowerCase(),
            reLatin: null,
            muc: obj,
          });
        }
      }
    }
  }

  cumKhopIndex.sort((a, b) => b.cumBoKhoangTrang.length - a.cumBoKhoangTrang.length || a.cum.localeCompare(b.cum));

  _cache = {
    cumNhieu,
    kyTuTrangTri,
    boPhanZh,
    muc,
    cumKhopIndex,
  };
  return _cache;
}

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Rửa cụm rao bán / tiếp thị 1688, Taobao, Pinduoduo nhưng bảo toàn toàn bộ chất liệu, thông số, model.
 */
function ruaNhieuTmdt(chuoi) {
  const goc = chuoiSach(chuoi);
  if (!goc) return { chuoiSach: '', nhieuDaCat: [] };

  const { cumNhieu, kyTuTrangTri } = napTuDienBuoc0();
  let hienTai = goc;
  const nhieuDaCat = [];

  for (const kt of kyTuTrangTri) {
    if (hienTai.includes(kt)) {
      nhieuDaCat.push(kt);
      hienTai = hienTai.split(kt).join(' ');
    }
  }

  for (const cum of cumNhieu) {
    if (!hienTai.includes(cum)) continue;
    hienTai = hienTai.split(cum).join(' ');
    nhieuDaCat.push(cum);
  }

  hienTai = hienTai
    .replace(/[\[\]|/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    chuoiSach: hienTai,
    nhieuDaCat: [...new Set(nhieuDaCat)],
  };
}

function coIdCauHopLe(id) {
  if (typeof id !== 'string') return false;
  let hopLe = _cacheIdCauHopLe.get(id);
  if (hopLe === undefined) {
    hopLe = docCauLuat(id) !== null;
    _cacheIdCauHopLe.set(id, hopLe);
  }
  return hopLe;
}

function locIdCauThat(dsId) {
  const hopLe = [];
  for (const id of dsId || []) {
    if (coIdCauHopLe(id) && !hopLe.includes(id)) {
      hopLe.push(id);
    }
  }
  if (hopLe.length > 0) return hopLe;
  return ['gir:1#1', 'gir:1#2'].filter((id) => coIdCauHopLe(id));
}

function chuanHoaCauHoiCua4So(ds) {
  if (!Array.isArray(ds)) return [];
  return ds
    .map((q) => {
      if (!q || typeof q !== 'object') return null;
      const noiDung = chuoiSach(q.noiDung || q[KHOA_CAU_HOI_CU] || '');
      if (!noiDung) return null;
      const out = { ...q, noiDung };
      delete out[KHOA_CAU_HOI_CU];
      return out;
    })
    .filter(Boolean);
}

function coBiLoaiTruNguCanhBuoc0(item, { nguon, khongKhoang, thuong, viTri, doDai }) {
  if (Array.isArray(item.muc?.cumLoaiTru)) {
    for (const lt of item.muc.cumLoaiTru) {
      const ltSach = chuoiSach(lt);
      if (!ltSach) continue;
      if (CJK_RE.test(ltSach)) {
        if (khongKhoang.includes(ltSach.replace(/\s+/g, ''))) return true;
      } else if (thuong.includes(ltSach.toLowerCase())) {
        return true;
      }
    }
  }

  if (viTri >= 0) {
    if (item.laTiengTrung) {
      const phanSau = khongKhoang.slice(viTri + doDai);
      if (RE_BO_NGU_DAY_CHUYEN_SAU.test(phanSau)) return true;
    } else {
      const phanSau = thuong.slice(viTri + doDai);
      if (RE_BO_NGU_LATIN_SAU.test(phanSau)) return true;
    }
  }

  const laMienHoaChat = item.muc?.mien === 'hoa-chat-28-38'
    || /^(?:HOA_CHAT|CHAT_|TAY_RUA|DUNG_MOI|KEO_|SON_|MA_TIT)/.test(String(item.muc?.nhomChucNang || ''));
  if (!laMienHoaChat && RE_HOA_CHAT_BE_MAT.test(nguon) && RE_VAT_LIEU_BE_MAT.test(item.cumBoKhoangTrang)) {
    return true;
  }

  if (RE_LOP_DAN_BAO_VE.test(nguon)) {
    const moTaMuc = `${item.cum} ${item.muc?.tenBanChatVi || ''}`;
    if (!/(?:保护膜|贴膜|钢化膜|薄膜|màng|miếng\s*dán|tấm\s*dán)/iu.test(moTaMuc)) {
      return true;
    }
  }

  if (RE_VAI_BOC_DA.test(nguon)) {
    const nhom4 = item.muc?.nhom4DoiChieu || [];
    const ncn = String(item.muc?.nhomChucNang || '');
    if (nhom4.some((h) => /^940[1-4]$/.test(String(h))) || /^(?:GHE_|NOI_THAT)/.test(ncn)) {
      return true;
    }
  }

  if (RE_NOI_DUNG_TRONG_BAO_BI.test(nguon) && !RE_BAO_BI_RONG_RO.test(nguon)) {
    const nhom4 = item.muc?.nhom4DoiChieu || [];
    if (nhom4.some((h) => NHOM_BAO_BI_RONG.has(String(h)))) {
      return true;
    }
  }

  return false;
}

function timMucTuDienBuoc0(chuoiDaRua, dinhDanhSan) {
  const { cumKhopIndex } = napTuDienBuoc0();
  const nguon = chuoiSach([
    chuoiDaRua,
    dinhDanhSan?.xacMinh?.tenChinh,
    dinhDanhSan?.frame?.truong?.nguyenLyHoatDong,
  ].filter(Boolean).join(' ').slice(0, DAI_CHU_TRA_TU_DIEN));
  if (!nguon) return null;

  const khongKhoang = nguon.replace(/\s+/g, '');
  const thuong = nguon.toLowerCase();
  const viTriNguon = []; // vị trí trong `nguon` của từng ký tự của `khongKhoang`
  for (let i = 0; i < nguon.length; i++) if (!/\s/.test(nguon[i])) viTriNguon.push(i);

  // Cụm dài ("原木浆板外壳") đã bị xét là bổ ngữ thì cụm ngắn nằm lọt bên trong nó ("木浆") cũng là bổ ngữ: đánh dấu từng ký tự.
  const boNguHan = new Uint8Array(khongKhoang.length);
  const boNguLatin = new Uint8Array(thuong.length);
  const biLoai = (item, dauBoNgu, viTri, doDai) => {
    const vt = { nguon, viTriNguon, khongKhoang, thuong, viTri, doDai };
    if (dauBoNgu.subarray(viTri, viTri + doDai).every(Boolean)) return true;
    if (laBoNguCuaMonKhac(item, vt)) { dauBoNgu.fill(1, viTri, viTri + doDai); return true; }
    return coBiLoaiTruNguCanhBuoc0(item, vt);
  };

  for (const item of cumKhopIndex) {
    if (item.laTiengTrung) {
      let pos = 0;
      while (pos <= khongKhoang.length) {
        const idx = khongKhoang.indexOf(item.cumBoKhoangTrang, pos);
        if (idx === -1) break;
        if (!biLoai(item, boNguHan, idx, item.cumBoKhoangTrang.length)) return item;
        pos = idx + item.cumBoKhoangTrang.length;
      }
    } else {
      if (!thuong.includes(item.cumThuong)) continue;
      const re = item.reLatin || (
        item.reLatin = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(item.cumThuong)}(?![\\p{L}\\p{N}])`, 'u')
      );
      const m = re.exec(thuong);
      if (m && !biLoai(item, boNguLatin, m.index, m[0].length)) return item;
    }
  }
  return null;
}

function rutChatLieuMoRong(chuoi, thuocTinhS1 = {}) {
  const danhSach = [];
  const them = (v) => {
    const s = String(v || '').trim();
    if (s && !danhSach.some((x) => x.toLowerCase() === s.toLowerCase())) danhSach.push(s);
  };

  if (thuocTinhS1.material) {
    const matSach = String(thuocTinhS1.material).replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (matSach) them(matSach);
  }

  const nguonKhongKhoang = String(chuoi || '')
    .normalize('NFC')
    .replace(/\s+/g, '')
    .replace(RE_DOI_TUONG_TAC_DONG_ZH, '')
    .replace(/钢化(?=(?:膜|玻璃|面板|$))/g, '');
  for (const [zh, vi] of CHAT_LIEU_MO_RONG_ZH_VI) {
    if (nguonKhongKhoang.includes(zh)) {
      const daCoBaoHam = danhSach.some((x) => x.includes(vi));
      if (!daCoBaoHam) them(vi);
    }
  }

  for (const { re, vi } of CHAT_LIEU_KY_THUAT_LATIN) {
    if (re.test(chuoi || '')) {
      const daCoBaoHam = danhSach.some((x) => x.includes(vi));
      if (!daCoBaoHam) them(vi);
    }
  }

  return danhSach;
}

function kiemTraVoThanHayBoPhanRoi(chuoiDaRua, mucKhop) {
  if (mucKhop?.muc?.laBoPhan === true) return { laBoPhanRoi: true, boNguVoThanVi: null };

  const khongKhoang = String(chuoiDaRua || '').replace(/\s+/g, '');
  for (const bn of BO_NGU_VO_THAN_ZH) {
    if (!khongKhoang.includes(bn)) continue;
    // Nếu có tên sản phẩm chính (vd 直流电机 ... 铝合金外壳 hoặc 电磁阀 黄铜阀体), đó là chất liệu vỏ/thân.
    for (const [zh, vi] of CHAT_LIEU_MO_RONG_ZH_VI) {
      if (khongKhoang.includes(`${zh}${bn}`)) {
        const tienTo = bn === '外壳' || bn === '壳体' ? 'vỏ' : 'thân';
        return { laBoPhanRoi: false, boNguVoThanVi: `${tienTo} ${vi}` };
      }
    }
  }

  if (mucKhop && RE_BO_PHAN_ROI.test(mucKhop.muc.tenBanChatVi)) {
    return { laBoPhanRoi: true, boNguVoThanVi: null };
  }
  return { laBoPhanRoi: false, boNguVoThanVi: null };
}

const RE_THONG_SO_GIU_LAI = [
  reHetTu(/\b(?:AC|DC)?\s*\d+(?:[.,]\d+)?\s*(?:V|kV|W|kW|A|mA|Hz|kHz)/giu),
  /\b(?:DN|PN)\s*\d+\b/giu,
  reHetTu(/\b\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?){1,2}\s*(?:mm|cm|dm|m)/giu),
  reHetTu(/\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m|L|ml|kg|g|bar|MPa|psi|°C|(?:℃|度|点)\b)/giu),
  /\b[A-Z]{2,}[A-Z0-9-]*\d+[A-Z0-9-]*\b/g,
];

function rutThongSoKyThuatGiuLai(chuoiDaRua) {
  const s = chuoiSach(chuoiDaRua);
  if (!s) return [];
  const kq = [];
  for (const re of RE_THONG_SO_GIU_LAI) {
    for (const m of s.matchAll(re)) {
      const token = m[0].replace(/度$/, ' độ').replace(/点$/, ' điểm').trim();
      if (token && !kq.includes(token)) kq.push(token);
    }
  }
  return kq.slice(0, 6);
}

function kiemTraChiLaChuRong(chuoiDaRua, thongSo, thuocTinh, mucKhop, coModel) {
  if (mucKhop) return false;
  if (coModel) return false;
  if ((thuocTinh.cas || '').trim() && (thuocTinh.tenHoaHoc || '').trim()) return false;
  const thongSoPhiModel = (thongSo || []).filter((t) => !/^[A-Z]{2,}[A-Z0-9-]*\d+[A-Z0-9-]*$/.test(t));
  if (thongSoPhiModel.length > 0) return false;

  const conLai = chuoiSach(chuoiDaRua)
    .replace(RE_NHAN_MODEL, ' ')
    .replace(RE_RONG_KHACH, ' ')
    .replace(/(?:^|[\s,;])hàng(?=$|[\s,;])/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !conLai || conLai.length <= 2;
}

function khoiPhucCauTruyVanDongCoBiKhoa(tenBanChatVi) {
  const s = String(tenBanChatVi || '');
  if (!/động\s*cơ/iu.test(s)) return null;
  if (/động\s*cơ\s*bước/iu.test(s)) return 'động cơ bước';
  if (/động\s*cơ\s*servo/iu.test(s)) return 'động cơ servo';
  if (/động\s*cơ\s*điện\s*một\s*chiều|động\s*cơ\s*một\s*chiều/iu.test(s)) return 'động cơ điện một chiều';
  if (/động\s*cơ\s*điện\s*xoay\s*chiều|động\s*cơ\s*xoay\s*chiều/iu.test(s)) return 'động cơ điện xoay chiều';
  if (/động\s*cơ\s*điện/iu.test(s)) return 'động cơ điện';
  return null;
}

function danhGiaBonNet({
  tenBanChatVi,
  moTaSach,
  thuocTinh,
  chatLieuList,
  thongSo,
  mucKhop,
  rongHoanToan,
}) {
  if (rongHoanToan) {
    return {
      chatLieu: false,
      dangTonTaiKichThuoc: false,
      congDung: false,
      cachLamViec: false,
    };
  }
  const tongHop = [
    tenBanChatVi,
    moTaSach,
    thuocTinh.material,
    thuocTinh.chatLieuCuThe,
    thuocTinh.tenHoaHoc,
    thuocTinh.dimensions,
    thuocTinh.physicalForm,
    thuocTinh.packaging,
    thuocTinh.intendedUse,
    thuocTinh.application,
    thuocTinh.chucNangChinh,
    thuocTinh.machineFunction,
    thuocTinh.operatingPrinciple,
    thuocTinh.nguyenLyHoatDong,
  ].filter(Boolean).join(' ');
  const goiY = mucKhop?.muc?.goiY4Net || {};

  const chatLieu =
    chatLieuList.length > 0 ||
    Boolean(thuocTinh.material || thuocTinh.chatLieuCuThe || thuocTinh.tenHoaHoc) ||
    RE_CHAT_LIEU_VI.test(tongHop);

  const dangTonTaiKichThuoc =
    Boolean(
      thuocTinh.dimensions ||
      thuocTinh.physicalForm ||
      thuocTinh.packaging ||
      thuocTinh.form ||
      thuocTinh.thickness ||
      thuocTinh.pipeDiameter ||
      thuocTinh.volumeMl ||
      thuocTinh.weight
    ) ||
    thongSo.some((t) => /(?:\d\s*(?:mm|cm|dm|m|L|ml|kg|g)\b|\b(?:DN|PN)\s*\d+\b|\d\s*[x×*]\s*\d)/i.test(t)) ||
    RE_DANG_KICH_THUOC_VI.test(tongHop);

  const congDung =
    Boolean(goiY.congDung) ||
    Boolean(thuocTinh.usage || thuocTinh.application || thuocTinh.intendedUse || thuocTinh.chucNangChinh) ||
    RE_CONG_DUNG_VI.test(tongHop) ||
    Boolean(mucKhop?.muc?.tenBanChatVi);

  const cachLamViec =
    Boolean(goiY.cachLamViec) ||
    Boolean(
      thuocTinh.machineFunction ||
      thuocTinh.applianceFunction ||
      thuocTinh.voltage ||
      thuocTinh.power ||
      thuocTinh.operatingPrinciple ||
      thuocTinh.nguyenLyHoatDong ||
      thuocTinh.mechanism ||
      thuocTinh.frequency ||
      thuocTinh.rpm ||
      thuocTinh.pressureRating
    ) ||
    RE_NGUYEN_LY_VI.test(tongHop);

  return {
    chatLieu,
    dangTonTaiKichThuoc,
    congDung,
    cachLamViec,
  };
}

function laVeSongNguCoNghia(veSach) {
  if (!veSach || CJK_RE.test(veSach)) return false;
  const boModelVaRong = chuoiSach(veSach)
    .replace(RE_NHAN_MODEL, ' ')
    .replace(RE_RONG_KHACH, ' ')
    .replace(/\b(?=[A-Za-z0-9._-]*\d)[A-Za-z0-9._-]+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /\p{L}{2,}/u.test(boModelVaRong);
}

function tachVeSongNguSach(moTaGoc) {
  const goc = chuoiSach(moTaGoc);
  if (!goc || !/(?<!\d)\/(?!\d)|[|;\n]/.test(goc)) return null;
  const cacVe = goc
    .split(/(?<!\d)\/(?!\d)|[|;\n]+/)
    .map((v) => ruaNhieuTmdt(v).chuoiSach)
    .filter(Boolean);
  if (cacVe.length < 2) return null;
  const uuTien = [...cacVe.slice(1), cacVe[0]];
  for (const ve of uuTien) {
    if (laVeSongNguCoNghia(ve)) return ve;
  }
  return null;
}

/**
 * Điều phối Bước 0 toàn diện: Rửa nhiễu TMĐT -> Đối chiếu từ điển miền -> Nối S1 -> Chấm 4 nét (ADR-0016).
 *
 * @param {object|string} dauVao
 * @returns {object}
 */
function hieuHangBuoc0(dauVao) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (dauVao && typeof dauVao === 'object' ? { ...dauVao } : {});

  const moTaTuTruong = [input.tenHang, input.moTa]
    .map(chuoiSach)
    .filter((x, i, arr) => x && (i === 0 || !arr[0].includes(x)))
    .join(' ');
  const moTaGoc = chuoiSach(input.moTaKhach || input.tenSanTmdt || moTaTuTruong || '');
  const { chuoiSach: chuoiDaRua, nhieuDaCat } = ruaNhieuTmdt(moTaGoc);

  // Tận dụng S1 (chuanHoaB0) trên chuỗi đã rửa nhiễu TMĐT
  const dauVaoChoS1 = {
    ...input,
    moTaKhach: chuoiDaRua,
  };
  const kqS1 = chuanHoaB0(dauVaoChoS1);

  // Chặn phi hàng hóa (ca 004 KFC, voucher, coupon, dịch vụ)
  if (RE_PHI_HANG_HOA.test(moTaGoc) && !RE_HANG_HOA_THUC_CHUA_PHIEU.test(moTaGoc)) {
    const coTrung = CJK_RE.test(moTaGoc);
    return {
      moTaGoc,
      chuoiDaRua,
      nhieuDaCat,
      tenBanChatVi: '',
      trangThaiB0: TRANG_THAI_B0.THIEU_DU_KIEN_B0,
      trangThaiBanChat: TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT,
      bonNetHinhDung: {
        chatLieu: false,
        dangTonTaiKichThuoc: false,
        congDung: false,
        cachLamViec: false,
      },
      veDuocSanPham: false,
      tranBacChoPhep: 0,
      choPhepTimUngVien: false,
      cauTruyVanCuaA: null,
      laPhiHangHoa: true,
      mauThuan: [],
      thieuDuKienB0: ['Mô tả có dấu hiệu phiếu ưu đãi, voucher hoặc dịch vụ (phi hàng hóa hữu hình).'],
      cauHoiMoCua4So: [
        {
          mucTieuBac: 0,
          noiDung: 'Mô tả có dấu hiệu phiếu ưu đãi, voucher hoặc dịch vụ (phi hàng hóa hữu hình). Vui lòng xác nhận có hàng hóa vật chất nhập khẩu thực tế hay không và nêu rõ tên hàng, chất liệu, hình thái, công dụng cụ thể.',
          vaiTroNguoiTraLoi: coTrung ? 'NHA_CUNG_CAP' : 'KHACH_MUA',
          hinhThucThuThap: coTrung ? 'CHUP_TEM_NHAN' : 'CHON_1_CHAM',
          canCuCau: locIdCauThat(['gir:1#1', 'gir:1#2']),
        },
      ],
      goiYBoSungMoTaHaiQuan: [
        'Cần xác nhận hàng hóa vật chất thực tế (tên hàng, chất liệu, hình thái, công dụng) nếu đây không phải voucher/dịch vụ.',
      ],
      thuocTinhDaXacMinh: { ...kqS1.thuocTinhDaXacMinh },
      khopTuDienBuoc0: null,
      laBoPhanRoi: false,
      chuongDuDoan: [],
      khongChotMaHsTaiB0: true,
    };
  }

  // Phanh cứng nếu S1 phát hiện mâu thuẫn giữa tên khách và bằng chứng model
  if (kqS1.trangThaiB0 === TRANG_THAI_B0.MAU_THUAN_TEN_VA_MODEL) {
    return {
      moTaGoc,
      chuoiDaRua,
      nhieuDaCat,
      tenBanChatVi: kqS1.tenBanChatVi,
      trangThaiB0: kqS1.trangThaiB0,
      trangThaiBanChat: TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT,
      bonNetHinhDung: {
        chatLieu: false,
        dangTonTaiKichThuoc: false,
        congDung: false,
        cachLamViec: false,
      },
      veDuocSanPham: false,
      tranBacChoPhep: 0,
      choPhepTimUngVien: false,
      cauTruyVanCuaA: null,
      laPhiHangHoa: false,
      mauThuan: kqS1.mauThuan,
      thieuDuKienB0: kqS1.thieuDuKienB0,
      cauHoiMoCua4So: [
        {
          mucTieuBac: 0,
          noiDung: (kqS1.thieuDuKienB0 && kqS1.thieuDuKienB0[0]) || 'Tên hàng và mã model đang mâu thuẫn bản chất: vui lòng xác nhận mặt hàng thực tế nhập khẩu là sản phẩm nào?',
          vaiTroNguoiTraLoi: 'KHACH_MUA',
          hinhThucThuThap: 'CHON_1_CHAM',
          canCuCau: locIdCauThat(['gir:1#1', 'gir:1#2']),
        },
      ],
      goiYBoSungMoTaHaiQuan: kqS1.thieuDuKienB0,
      thuocTinhDaXacMinh: kqS1.thuocTinhDaXacMinh,
      khopTuDienBuoc0: null,
      laBoPhanRoi: false,
      chuongDuDoan: doanChuong(chuoiDaRua).map((x) => x.chuong).slice(0, 3),
      khongChotMaHsTaiB0: true,
    };
  }

  // Đọc thêm bằng chứng khách hàng từ evidence / attributes.evidence (rỗng -> bất biến hoàn toàn)
  const evidenceTexts = trichChuoiEvidenceB0(input);
  const doanEvGoc = tachCacDoanEvidenceSach(evidenceTexts);
  const chuoiEvidenceGoc = doanEvGoc.join('; ');
  const chuoiEvidenceSach = doanEvGoc.length > 0
    ? doanEvGoc.map((s) => ruaNhieuTmdt(s).chuoiSach).filter(Boolean).join('; ')
    : '';

  // Bổ sung extractZhSpecs trên chuỗi đã rửa để giữ đủ V/W/mm/chất liệu từ 1688
  const thongSoZhThem = CJK_RE.test(chuoiDaRua) ? extractZhSpecs(chuoiDaRua) : {};
  const thuocTinh = { ...kqS1.thuocTinhDaXacMinh };
  const thuocTinhNgoai = (input.ketQuaB0 && typeof input.ketQuaB0 === 'object' && input.ketQuaB0.thuocTinhDaXacMinh && typeof input.ketQuaB0.thuocTinhDaXacMinh === 'object')
    ? input.ketQuaB0.thuocTinhDaXacMinh
    : {};
  for (const [k, v] of Object.entries(thuocTinhNgoai)) {
    if (v != null && String(v).trim() && !thuocTinh[k]) {
      thuocTinh[k] = chuoiSach(v);
    }
  }
  if (input.thuocTinhXacMinh && typeof input.thuocTinhXacMinh === 'object') {
    for (const [k, v] of Object.entries(input.thuocTinhXacMinh)) {
      if (v != null && String(v).trim() && !thuocTinh[k]) {
        thuocTinh[k] = chuoiSach(v);
      }
    }
  }
  if (input.chatLieu && !thuocTinh.material) thuocTinh.material = chuoiSach(input.chatLieu);
  if (input.congDung && !thuocTinh.intendedUse) thuocTinh.intendedUse = chuoiSach(input.congDung);
  if (thongSoZhThem.material && !thuocTinh.material) thuocTinh.material = thongSoZhThem.material;
  if (thongSoZhThem.voltage && !thuocTinh.voltage) thuocTinh.voltage = thongSoZhThem.voltage;
  if (thongSoZhThem.power && !thuocTinh.power) thuocTinh.power = thongSoZhThem.power;
  if (thongSoZhThem.dimensions && !thuocTinh.dimensions) thuocTinh.dimensions = thongSoZhThem.dimensions;

  if (chuoiEvidenceSach && CJK_RE.test(chuoiEvidenceSach)) {
    const evZhRows = extractZhSpecs({ texts: evidenceTexts.map((text) => ({ text })) });
    for (const r of evZhRows) {
      if (r.key && r.value && !thuocTinh[r.key]) {
        thuocTinh[r.key] = chuoiSach(r.value);
      }
    }
  }

  let mucKhop = timMucTuDienBuoc0(chuoiDaRua, input.dinhDanhSan);
  let { laBoPhanRoi, boNguVoThanVi } = kiemTraVoThanHayBoPhanRoi(chuoiDaRua, mucKhop);
  const chatLieuList = rutChatLieuMoRong(
    chuoiEvidenceSach ? `${chuoiDaRua} ${chuoiEvidenceSach}` : chuoiDaRua,
    thuocTinh
  );
  if (!thuocTinh.material && chatLieuList.length > 0) {
    thuocTinh.material = chatLieuList.join(', ');
  }

  const thongSoTuMoTa = rutThongSoKyThuatGiuLai(chuoiDaRua);
  const thongSoKyThuat = [...thongSoTuMoTa];
  let thongSoEv = [];
  if (chuoiEvidenceSach) {
    thongSoEv = rutThongSoKyThuatGiuLai(chuoiEvidenceSach)
      .filter((t) => !/^[A-Z]{2,}[A-Z0-9-]*\d+[A-Z0-9-]*$/.test(t));
    for (const ts of thongSoEv) {
      if (!thongSoKyThuat.includes(ts) && thongSoKyThuat.length < 8) {
        thongSoKyThuat.push(ts);
      }
    }
    const mVoltEv = chuoiEvidenceSach.match(RE_DIEN_AP);
    if (mVoltEv && !thuocTinh.voltage) thuocTinh.voltage = mVoltEv[1].replace(/\s+/g, '');
    const mPowEv = chuoiEvidenceSach.match(/\b(\d+(?:[.,]\d+)?\s*(?:kW|W|kVA))\b/i);
    if (mPowEv && !thuocTinh.power) thuocTinh.power = mPowEv[1].replace(/\s+/g, '');
    const mDimEv = chuoiEvidenceGoc.match(RE_KICH_THUOC_DONG_GOI);
    if (mDimEv && !thuocTinh.dimensions) thuocTinh.dimensions = chuoiSach(mDimEv[1]);
  }

  const bangChungNgoai = [
    ...(Array.isArray(input.dinhDanhSan?.xacMinh?.nguon) ? input.dinhDanhSan.xacMinh.nguon.map((n) => n?.trich) : []),
    ...(Array.isArray(kqS1.nguonChungCo)
      ? kqS1.nguonChungCo
          .filter((n) => n?.nguon !== 'moTaKhach' && n?.nguon !== 'attributes.evidence')
          .map((n) => n?.trich)
      : []),
    input.dinhDanhSan?.frame?.truong?.nguyenLyHoatDong,
    input.dinhDanhSan?.frame?.truong?.chucNangChinh,
  ].map(chuoiSach).filter(Boolean);
  const modelThucChung = chuoiSach(thuocTinh.modelNumber || thuocTinh.model || '');
  const coModel = Boolean(modelThucChung && bangChungNgoai.length > 0)
    && (
      Boolean(khopModel(modelThucChung, bangChungNgoai, tuNguCanh({ tenHang: chuoiDaRua, model: modelThucChung })))
      || Boolean(
        input.dinhDanhSan?.frame &&
        input.dinhDanhSan?.xacMinh?.muc &&
        input.dinhDanhSan.xacMinh.muc !== 'KHONG_NGUON' &&
        bangChungNgoai.some((s) => s.toLowerCase().includes(modelThucChung.toLowerCase()))
      )
    );
  const chiLaChuRongGoc = kiemTraChiLaChuRong(chuoiDaRua, thongSoTuMoTa, thuocTinh, mucKhop, coModel);
  let chiLaChuRong = chiLaChuRongGoc;
  let cuuTuEvidence = false;
  let ketQuaEvHopLe = null;
  if (chuoiEvidenceSach && chiLaChuRongGoc) {
    const mucKhopEv = timMucTuDienBuoc0(chuoiEvidenceSach, input.dinhDanhSan);
    if (!mucKhopEv) {
      for (const doan of doanEvGoc) {
        let veEv = chuoiSach(doan);
        if (!veEv) continue;
        if (veEv.length > 60 && veEv.includes(',')) {
          const vePhay = veEv.split(',')[0].trim();
          if (vePhay.length >= 4 && !kiemTraChiLaChuRong(vePhay, [], {}, null, false)) {
            veEv = vePhay;
          }
        }
        const kqEv = chuanHoaB0({ moTaKhach: veEv });
        if (
          kqEv.tenBanChatVi &&
          !CJK_RE.test(kqEv.tenBanChatVi) &&
          /\p{L}{2,}/u.test(kqEv.tenBanChatVi) &&
          !kiemTraChiLaChuRong(kqEv.tenBanChatVi, [], {}, null, false)
        ) {
          ketQuaEvHopLe = {
            tenBanChatVi: kqEv.tenBanChatVi,
            cauTruyVanCuaA: kqEv.cauTruyVanCuaA || kqEv.tenBanChatVi,
          };
          break;
        }
      }
    }
    if (mucKhopEv || ketQuaEvHopLe) {
      chiLaChuRong = false;
      cuuTuEvidence = true;
      if (mucKhopEv) {
        mucKhop = mucKhopEv;
        ({ laBoPhanRoi, boNguVoThanVi } = kiemTraVoThanHayBoPhanRoi(chuoiEvidenceSach, mucKhopEv));
      }
    }
  }

  // Hợp nhất tenBanChatVi và cauTruyVanCuaA
  let tenBanChatVi = kqS1.tenBanChatVi || '';
  let cauTruyVanCuaA = kqS1.cauTruyVanCuaA || null;

  // 1. Nếu S1 khóa cauTruyVanCuaA chỉ vì thiếu W của động cơ (nút thắt cổ chai ADR-0016), mở khóa ngay
  if (!cauTruyVanCuaA && tenBanChatVi && !CJK_RE.test(tenBanChatVi)) {
    const cuaADongCo = khoiPhucCauTruyVanDongCoBiKhoa(tenBanChatVi);
    if (cuaADongCo) {
      cauTruyVanCuaA = cuaADongCo;
    }
  }

  // 2. Nếu có mục từ điển Bước 0 chuẩn hơn hoặc S1 bị câm do chữ Hán ngoài 28 từ cứng
  const s1BiCamHoacChuaDich =
    cuuTuEvidence ||
    !tenBanChatVi ||
    CJK_RE.test(tenBanChatVi) ||
    !cauTruyVanCuaA ||
    (mucKhop && (!tenBanChatVi.includes(mucKhop.muc.tenBanChatVi) || mucKhop.muc.tenBanChatVi.length > tenBanChatVi.length));

  if (mucKhop && s1BiCamHoacChuaDich) {
    const boNgu = [
      boNguVoThanVi || (chatLieuList[0] && !mucKhop.muc.tenBanChatVi.includes(chatLieuList[0]) ? chatLieuList[0] : ''),
      ...thongSoKyThuat.slice(0, 2),
    ].filter(Boolean);
    tenBanChatVi = [mucKhop.muc.tenBanChatVi, ...boNgu].join(' ').replace(/\s+/g, ' ').trim();
    cauTruyVanCuaA = mucKhop.muc.cauTruyVanCuaA;
  } else if (cuuTuEvidence && ketQuaEvHopLe) {
    tenBanChatVi = ketQuaEvHopLe.tenBanChatVi;
    cauTruyVanCuaA = ketQuaEvHopLe.cauTruyVanCuaA;
  }

  // 2b. Xử lý đề song ngữ Trung | Việt hoặc Trung / Anh (không chặn oan khi có vế tiếng Việt/Anh sạch)
  if ((!tenBanChatVi || CJK_RE.test(tenBanChatVi) || !cauTruyVanCuaA) && !mucKhop && CJK_RE.test(moTaGoc)) {
    const veSach = tachVeSongNguSach(moTaGoc);
    if (veSach) {
      const kqVe = chuanHoaB0({ ...input, moTaKhach: veSach });
      if (kqVe.tenBanChatVi && !CJK_RE.test(kqVe.tenBanChatVi)) {
        tenBanChatVi = kqVe.tenBanChatVi;
        cauTruyVanCuaA = kqVe.cauTruyVanCuaA || kqVe.tenBanChatVi;
      } else {
        tenBanChatVi = veSach.toLowerCase();
        cauTruyVanCuaA = veSach.toLowerCase();
      }
      for (const [k, v] of Object.entries(kqVe.thuocTinhDaXacMinh || {})) {
        if (v && !thuocTinh[k]) thuocTinh[k] = v;
      }
    }
  }

  // 2c. Tôn trọng input.tenHang sạch tiếng Việt nếu tenBanChatVi vẫn trống/còn chữ Hán
  if ((!tenBanChatVi || CJK_RE.test(tenBanChatVi)) && input.tenHang) {
    const tenHangSach = chuoiSach(input.tenHang);
    if (tenHangSach && !CJK_RE.test(tenHangSach) && laVeSongNguCoNghia(tenHangSach)) {
      tenBanChatVi = tenHangSach.toLowerCase();
      if (!cauTruyVanCuaA) cauTruyVanCuaA = tenHangSach.toLowerCase();
    }
  }

  // 3. Trường hợp đề bài tiếng Việt hợp lệ nhưng chưa có trong từ điển mảnh và S1 đã nhận dạng tên sạch
  if (!chiLaChuRong && !cauTruyVanCuaA && tenBanChatVi && !CJK_RE.test(tenBanChatVi)) {
    cauTruyVanCuaA = tenBanChatVi;
  }

  // Nếu thực chất chỉ là chuỗi rỗng nghĩa ("phụ kiện", "linh kiện", "配件 耗材"...) -> chặn trắng ở Bước 0
  if (chiLaChuRong) {
    cauTruyVanCuaA = null;
  }

  // Cho phép sử dụng S1b nếu cong-ban-chat-b0.js đã được gộp sẵn trên nhánh
  let kqS1b = null;
  if (_congBanChatModule && typeof _congBanChatModule.danhGiaDuBanChatB0 === 'function') {
    kqS1b = _congBanChatModule.danhGiaDuBanChatB0({
      ...input,
      moTaKhach: tenBanChatVi || chuoiDaRua,
      dinhDanhSan: input.dinhDanhSan,
      ketQuaB0: {
        ...(input.ketQuaB0 && typeof input.ketQuaB0 === 'object' ? input.ketQuaB0 : {}),
        tenBanChatVi,
        trangThaiB0: cauTruyVanCuaA ? TRANG_THAI_B0.DU_DINH_DANH : kqS1.trangThaiB0,
        thuocTinhDaXacMinh: thuocTinh,
        cauTruyVanCuaA,
      },
    });
  }

  const bonNetHinhDung = danhGiaBonNet({
    tenBanChatVi,
    moTaSach: [chuoiDaRua, input.tenHang, chuoiEvidenceSach].filter(Boolean).join(' '),
    thuocTinh,
    chatLieuList,
    thongSo: thongSoKyThuat,
    mucKhop,
    rongHoanToan: chiLaChuRong,
  });

  const coVatChat = bonNetHinhDung.chatLieu || bonNetHinhDung.dangTonTaiKichThuoc;
  const coChucNang = bonNetHinhDung.congDung || bonNetHinhDung.cachLamViec;

  const vanBanKiemVatLieu = `${tenBanChatVi} ${chuoiDaRua}${chuoiEvidenceSach ? ` ${chuoiEvidenceSach}` : ''}`;
  const laChePhamLong = RE_CHE_PHAM_LONG_B0.test(vanBanKiemVatLieu);
  const thieuChatLieuHangDaVatLieu = !laChePhamLong
    && RE_HANG_DA_VAT_LIEU_B0.test(vanBanKiemVatLieu)
    && !bonNetHinhDung.chatLieu;
  const s1bBiChanBoPhan = Boolean(
    kqS1b &&
    kqS1b.tranBacChoPhep === 4 &&
    kqS1b.cauHoiMoCua4So?.[0]?.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK'
  );

  let trangThaiBanChat;
  let tranTuBonNet = 0;

  if (chiLaChuRong || (!coVatChat && !coChucNang && !cauTruyVanCuaA)) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
    tranTuBonNet = 0;
  } else if (laBoPhanRoi || s1bBiChanBoPhan || thieuChatLieuHangDaVatLieu) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    tranTuBonNet = 4;
  } else if (coVatChat && coChucNang) {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_MO_TA_CHUAN_HAI_QUAN;
    tranTuBonNet = 8;
  } else {
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
    const du4 = coModel
      || (bonNetHinhDung.chatLieu && bonNetHinhDung.dangTonTaiKichThuoc)
      || (bonNetHinhDung.congDung && bonNetHinhDung.cachLamViec)
      || Boolean(mucKhop);
    tranTuBonNet = du4 ? 4 : 2;
  }

  let tranBacChoPhep = tranTuBonNet;
  if (kqS1b) {
    if (chiLaChuRong) {
      trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
      tranBacChoPhep = 0;
    } else if (laBoPhanRoi || s1bBiChanBoPhan || thieuChatLieuHangDaVatLieu) {
      trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO;
      tranBacChoPhep = Math.min(4, Math.max(kqS1b.tranBacChoPhep || 0, tranTuBonNet));
    } else {
      tranBacChoPhep = Math.max(kqS1b.tranBacChoPhep || 0, tranTuBonNet);
      trangThaiBanChat = tranBacChoPhep >= 8
        ? TRANG_THAI_BAN_CHAT_B0.DU_MO_TA_CHUAN_HAI_QUAN
        : (tranBacChoPhep > 0 ? TRANG_THAI_BAN_CHAT_B0.DU_DINH_HUONG_2_4_SO : TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT);
    }
  }

  const choPhepTimUngVien = tranBacChoPhep > 0 && Boolean(cauTruyVanCuaA);
  if (!choPhepTimUngVien) {
    cauTruyVanCuaA = null;
    tranBacChoPhep = 0;
    trangThaiBanChat = TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT;
  }

  const veDuocSanPham = Boolean(
    bonNetHinhDung.chatLieu &&
    bonNetHinhDung.dangTonTaiKichThuoc &&
    bonNetHinhDung.congDung &&
    bonNetHinhDung.cachLamViec
  );

  let cauHoiMoCua4So = [];
  if (tranBacChoPhep < 8) {
    const cauHoiTuS1b = chuanHoaCauHoiCua4So(kqS1b?.cauHoiMoCua4So);
    if (cauHoiTuS1b.length > 0 && !(tranBacChoPhep === 0 && kqS1b.tranBacChoPhep > 0) && kqS1b.tranBacChoPhep < 8) {
      cauHoiMoCua4So = cauHoiTuS1b;
    } else if (tranBacChoPhep === 0) {
      cauHoiMoCua4So = [
        {
          mucTieuBac: 0,
          noiDung: 'Mặt hàng này là sản phẩm gì (chất liệu, hình thái hoặc nguyên lý làm việc) và dùng vào công dụng gì cụ thể?',
          vaiTroNguoiTraLoi: CJK_RE.test(moTaGoc) ? 'NHA_CUNG_CAP' : 'KHACH_MUA',
          hinhThucThuThap: CJK_RE.test(moTaGoc) ? 'CHUP_TEM_NHAN' : 'CHON_1_CHAM',
          canCuCau: locIdCauThat(['gir:1#1', 'gir:1#2', 'phan:XVI:cg:2:a#1']),
        },
      ];
    } else {
      cauHoiMoCua4So = [
        {
          mucTieuBac: tranBacChoPhep === 2 ? 2 : 4,
          noiDung: laBoPhanRoi
            ? 'Bộ phận/linh kiện rời: sản phẩm này được thiết kế để lắp riêng hay chủ yếu cho máy móc/hệ thống nào (hay dùng chung nhiều máy)?'
            : (!bonNetHinhDung.chatLieu
                ? 'Chất liệu cấu thành chính của sản phẩm là gì?'
                : 'Vui lòng nêu rõ mục đích sử dụng chính hoặc quy cách/kích thước cơ bản để chốt đúng nhóm 4 số.'),
          vaiTroNguoiTraLoi: laBoPhanRoi ? 'CHUYEN_VIEN_XNK' : 'NHA_CUNG_CAP',
          hinhThucThuThap: 'CHON_1_CHAM',
          canCuCau: locIdCauThat(
            laBoPhanRoi
              ? ['phan:XVI:cg:2:b#1', 'phan:XVI:cg:2:c#1', 'bieu:8537#1', 'bieu:8538#1']
              : ['gir:1#1', 'gir:1#2']
          ),
        },
      ];
    }
  }

  const goiYBoSungMoTaHaiQuan = [];
  if (!bonNetHinhDung.chatLieu) goiYBoSungMoTaHaiQuan.push('Nên bổ sung chất liệu cấu thành chính của hàng hóa cho tờ khai hải quan.');
  if (!bonNetHinhDung.dangTonTaiKichThuoc) goiYBoSungMoTaHaiQuan.push('Nên bổ sung dạng tồn tại và kích thước / dung tích cơ bản.');
  if (laBoPhanRoi) goiYBoSungMoTaHaiQuan.push('Bộ phận/linh kiện rời: cần xác nhận máy chủ mà bộ phận này lắp riêng hoặc đa dụng.');
  if (/động\s*cơ/iu.test(tenBanChatVi) && !thuocTinh.power) {
    goiYBoSungMoTaHaiQuan.push('Công suất W/kW sẽ hỏi tiếp khi phân tầng 6-8 số, không chặn tra nhóm 85.01.');
  }

  return {
    moTaGoc,
    chuoiDaRua,
    nhieuDaCat,
    tenBanChatVi,
    trangThaiB0: choPhepTimUngVien ? TRANG_THAI_B0.DU_DINH_DANH : TRANG_THAI_B0.THIEU_DU_KIEN_B0,
    trangThaiBanChat,
    bonNetHinhDung,
    veDuocSanPham,
    tranBacChoPhep,
    choPhepTimUngVien,
    cauTruyVanCuaA,
    laPhiHangHoa: false,
    mauThuan: kqS1.mauThuan || [],
    thieuDuKienB0: choPhepTimUngVien ? [] : kqS1.thieuDuKienB0,
    cauHoiMoCua4So,
    goiYBoSungMoTaHaiQuan,
    thuocTinhDaXacMinh: thuocTinh,
    khopTuDienBuoc0: mucKhop
      ? {
          id: mucKhop.muc.id,
          mien: mucKhop.muc.mien,
          cumKhop: mucKhop.cum,
          nhomChucNang: mucKhop.muc.nhomChucNang,
          nhom4DoiChieu: mucKhop.muc.nhom4DoiChieu,
          tenEnBieuThue: mucKhop.muc.tenEnBieuThue || {},
        }
      : null,
    laBoPhanRoi,
    chuongDuDoan: doanChuong(
      chuoiEvidenceSach ? `${tenBanChatVi} ${chuoiDaRua} ${chuoiEvidenceSach}` : `${tenBanChatVi} ${chuoiDaRua}`
    ).map((x) => x.chuong).slice(0, 3),
    khongChotMaHsTaiB0: true,
  };
}

module.exports = {
  timMucTuDienBuoc0,
  hieuHangBuoc0,
  ruaNhieuTmdt,
  napTuDienBuoc0,
  datLaiBoNhoDemBuoc0,
  napTenEnNhom4BieuThue,
  layTenEnNhom4BieuThue,
  TRANG_THAI_BAN_CHAT_B0,
};
