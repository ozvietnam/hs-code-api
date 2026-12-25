// lib/tri-thuc/soi-truc.js — #2989: sau khi có danh sách nhóm, QUAY LẠI mô tả tìm đúng dữ kiện mà luật dùng để tách các nhóm
// còn sống, rồi (a) bác nhóm trái dữ kiện khách ghi rõ, kèm câu trích tên nhóm; (b) dữ kiện còn thiếu thì thành câu hỏi.
//
// Vì sao: nhiều nhóm cùng chương có tên hàng y hệt nhau ("thép cuộn không hợp kim", "vải dệt thoi từ bông"); luật tách chúng
// bằng TRẠNG THÁI và THÔNG SỐ (cán nóng hay cán nguội, đã mạ hay chưa, rộng từ 600 mm, bông từ 85 phần trăm, 200 g/m2). Tìm
// thêm theo tên không giải được; phải đọc đúng trục.
//
// Nguyên tắc (giống phản chứng vật liệu ở tu-chung-minh.js):
//   - Ràng buộc của nhóm chỉ lấy từ CHỮ TÊN NHÓM trong biểu thuế, từng vế ngăn bởi dấu ";". Nhóm bị bác trên một trục chỉ
//     khi MỌI vế của tên nhóm đều ràng trục đó và không vế nào chấp nhận dữ kiện của hàng.
//   - Dữ kiện của hàng chỉ lấy khi khách GHI RÕ. Mô tả nêu hai trạng thái của cùng một trục thì coi là mơ hồ, không dùng.
//   - Mơ hồ thì giữ nguyên, không bác. Không quyết mã, không chọn nhóm, 0 lượt LLM.
// Bảng trục dưới đây là từ vựng TRẠNG THÁI của chính biểu thuế, không phải bảng từ khoá sang nhóm (ADR-0005): nhóm nào ràng
// gì là do chữ tên nhóm nói, kèm trích.
// Mô-đun thuần: người gọi truyền chữ tên nhóm. Mọi khuôn có trần độ dài, không lượng từ lồng nhau (quy tắc 6b).
'use strict';

const chuan = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

// ── Trục trạng thái: các trạng thái loại trừ nhau. `luat` soi chữ tên nhóm, `hang` soi mô tả. ─────────────────────────────────
// `luatBo`: nếu vế tên nhóm khớp khuôn này thì trạng thái KHÔNG được tính cho vế đó (câu phủ định / loại trừ).
const RE_CO_FILAMENT = /(?<![\p{L}])(?:(?:mono|multi)?filament)(?![\p{L}])/u;
const RE_CO_STAPLE = /(?<![\p{L}])(?:staple|xơ ngắn)(?![\p{L}])/u;
const CUM_VI_FIL_STP = '(?:sợi (?:đơn |xe |đàn hồi )?(?:từ )?filament|(?:xơ|sợi) (?:ngắn )?staple|filament|staple)';
const TU_VAT_LIEU_EN = '(?:synthetic|artificial|man-made|polyester|polyeste|polyamide|polyamid|nylon|viscose|rayon|acetate|acrylic|modacrylic|polypropylene|polyethylene|elastane|spandex|polyurethane|spun|continuous|high-tenacity)';
const RE_MO_HO_FILAMENT_STAPLE = new RegExp(
  `(?:không|chưa) (?:phải|thuộc)(?: (?:dạng|loại|các loại|hàng|từ|làm từ))? ${CUM_VI_FIL_STP}`
  + `|(?<![\\p{L}])không (?:(?:làm |dệt |kéo )?từ|chứa|có) ${CUM_VI_FIL_STP}`
  + `|(?<![\\p{L}])trừ(?: (?:dạng|loại|các loại|hàng|từ|làm từ))? ${CUM_VI_FIL_STP}`
  + `|(?<![\\p{L}])(?:có hoặc không|đã hoặc chưa) (?:có |pha |từ |làm từ )?${CUM_VI_FIL_STP}`
  + `|(?<![\\p{L}])(?:filament|staple) ?(?:hoặc|hay|\\/) ?(?:không|chưa)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:(?:not|without|except|excluding|other than|whether(?: or not)?)(?: (?:from|made of))? (?:${TU_VAT_LIEU_EN} ){0,2}|non[- ]?)(?:filament|staple)(?![\\p{L}])`,
  'u',
);
function moHoFilamentStaple(q) {
  if (RE_CO_FILAMENT.test(q) && RE_CO_STAPLE.test(q)) return true;
  return RE_MO_HO_FILAMENT_STAPLE.test(q);
}
const RE_MO_HO_ONG_HAI_CHIEU_VI = /(?<![\p{L}])(?:(?:(?:đã |được |đã được )?hàn(?: (?:thẳng|dọc|xoắn|điện trở|kháng điện|hồ quang|chìm))?|(?:có mối|nối) hàn) ?(?:hoặc|hay|\/) ?(?:không (?:có )?(?:mối )?nối|liền mạch|(?:không|chưa)(?: được)? hàn|không có mối hàn|đúc)|(?:không (?:có )?(?:mối )?nối|liền mạch|(?:không|chưa)(?: được)? hàn|không có mối hàn|đúc) ?(?:hoặc|hay|\/) ?(?:(?:đã |được |đã được )?hàn(?: (?:thẳng|dọc|xoắn|điện trở|kháng điện|hồ quang|chìm))?|(?:có mối|nối) hàn)|(?:đã|chưa) ?(?:hoặc|hay|\/) ?(?:chưa|đã) (?:được )?hàn|có hoặc không (?:có )?(?:mối )?(?:hàn|nối))(?![\p{L}])/u;
const RE_MO_HO_ONG_HAI_CHIEU_EN = /(?<![-\p{L}])(?:(?:seamless|(?:un-?|non[- ]?|not )welded)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)? ?(?:or|\/) ?(?:welded|erw|lsaw|ssaw)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)?|(?:welded|erw|lsaw|ssaw)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)? ?(?:or|\/) ?(?:seamless|(?:un-?|non[- ]?|not )welded|not)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)?|whether (?:or not )?(?:welded|seamless))(?![\p{L}])/u;
const RE_MO_HO_ONG_PHU_DINH = /(?<![\p{L}])(?:(?:không|chưa) (?:phải|thuộc)(?: (?:dạng|loại|các loại|hàng))? |trừ(?: (?:dạng|loại|các loại|hàng))? )(?:(?:ống|thép ống)(?: (?:bằng )?(?:sắt|thép)(?: (?:không gỉ|hợp kim|không hợp kim|cacbon|carbon))?)? (?:(?:đã |được |đã được )?hàn|có mối hàn|nối hàn|không (?:có )?(?:mối )?nối|liền mạch)|(?:đã |được |đã được )?hàn(?: (?:thẳng|dọc|xoắn|điện trở|kháng điện|hồ quang|chìm))?|không (?:có )?(?:mối )?nối|liền mạch|có mối hàn|(?:welded|seamless|erw)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)?|lsaw|ssaw)(?![\p{L}])|(?<![\p{L}])(?:(?:except|excluding|other than)(?: (?:for|the))? (?:(?:welded|seamless|erw)(?: (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?)?|lsaw|ssaw)|(?:not |non[- ]?)seamless)(?![\p{L}])/u;
function moHoMoiNoiOng(q) {
  return RE_MO_HO_ONG_HAI_CHIEU_VI.test(q) || RE_MO_HO_ONG_HAI_CHIEU_EN.test(q) || RE_MO_HO_ONG_PHU_DINH.test(q);
}
const CUM_LUAT_XO_NHAN_TAO = '(?:(?:sợi |tô )?(?:mono)?filament|xơ staple|vật liệu dệt)';
const CUM_VI_XO_NHAN_TAO = '(?:(?:mono|multi)?filament|staple|xơ(?: (?:sợi|ngắn|dệt))?|sợi(?: (?:đơn|xe|ngắn|dệt|đàn hồi))?|tô \\(tow\\)|vải(?: (?:dệt thoi|dệt kim|không dệt))?|vật liệu dệt)';
const CUM_VI_PHU_DINH_XO = '(?:vải (?:dệt thoi |dệt kim |không dệt )?(?:(?:làm |dệt )?từ |bằng )?)?(?:(?:sợi |xơ )?(?:đơn |xe |đàn hồi |ngắn )?(?:(?:mono|multi)?filament|staple)|(?:xơ|sợi)(?: (?:đơn|xe|ngắn|dệt|đàn hồi|sợi))?|tô(?: \\(tow\\))? (?:mono|multi)?filament|tô \\(tow\\)|vật liệu dệt)|vải(?: (?:dệt thoi|dệt kim|không dệt))?';
const TU_DANH_TU_XO_EN = '(?:(?:(?:mono|multi)?filament|staple) )?(?:fib(?:er|re)s?|yarns?|tow|(?:woven |knitted )?fabrics?)';
const CHONG_BO_PHAN_XO_VI = '(?<!(?:bọc|lõi|lông|gia cường)(?: (?:bằng|từ))?(?: (?:sợi|xơ))? )';
const CHONG_BO_PHAN_XO_EN = '(?![\\p{L}]|(?: (?:fib(?:er|re)s?|yarns?|tow))? (?:brush(?:es)?|core|sheath|jacket|braid(?:ing)?)(?![\\p{L}]))';
const RE_HANG_TONG_HOP_TUONG_MINH = new RegExp(`${CHONG_BO_PHAN_XO_VI}(?<![\\p{L}])${CUM_VI_XO_NHAN_TAO} tổng hợp(?![\\p{L}])|(?<![\\p{L}])synthetic (?:(?:mono|multi)?filament|staple|tow|fib(?:er|re)s?|yarns?|(?:woven |knitted )?fabrics?|textile materials?)${CHONG_BO_PHAN_XO_EN}`, 'u');
const RE_HANG_TAI_TAO_TUONG_MINH = new RegExp(`${CHONG_BO_PHAN_XO_VI}(?<![\\p{L}])${CUM_VI_XO_NHAN_TAO} tái tạo(?![\\p{L}])|(?<![\\p{L}])artificial (?:(?:mono|multi)?filament|staple|tow|fib(?:er|re)s?|yarns?|(?:woven |knitted )?fabrics?|textile materials?)${CHONG_BO_PHAN_XO_EN}`, 'u');
const RE_HANG_TONG_HOP_TUONG_MINH_G = new RegExp(RE_HANG_TONG_HOP_TUONG_MINH.source, 'gu');
const RE_HANG_TAI_TAO_TUONG_MINH_G = new RegExp(RE_HANG_TAI_TAO_TUONG_MINH.source, 'gu');
const RE_TU_TONG_HOP_TRONG_MO_HO = /(?<![\p{L}])(?:tổng hợp|synthetic)(?![\p{L}])/u;
const RE_TU_TAI_TAO_TRONG_MO_HO = /(?<![\p{L}])(?:tái tạo|artificial)(?![\p{L}])/u;
const RE_TU_TONG_HOP_TRONG_MO_HO_G = /(?<![\p{L}])(?:tổng hợp|synthetic)(?![\p{L}])/gu;
const RE_TU_TAI_TAO_TRONG_MO_HO_G = /(?<![\p{L}])(?:tái tạo|artificial)(?![\p{L}])/gu;
const RE_NGU_CANH_XO_DET = /(?<![\p{L}])(?:vải(?!(?: giả da| dả da| nhám| ráp)(?![\p{L}]))|sợi(?!(?: thủy tinh| quang| cáp| cacbon| carbon| thép| đồng| nhôm| kim loại| dây điện| đốt| mì| bún| phở)(?![\p{L}]))|xơ(?!(?: mướp| dừa| gỗ| thực phẩm| tiêu hóa)(?![\p{L}]))|chỉ (?:khâu|thêu|may)|tô \(tow\)|(?:mono|multi)?filament|staple|vật liệu dệt|nguyên liệu dệt|sản phẩm dệt|dệt thoi|dệt kim(?: (?:hoặc|hay) móc)?|bằng vải móc|không dệt|lưới in lụa|fabrics?|yarns?|fib(?:er|re)s?|textiles?|geotextiles?|threads?|tow|woven|knitted|crocheted|non[- ]?woven)(?![\p{L}])/u;
const RE_CHAN_PHI_DET_XO = /^(?:da tổng hợp|da nhân tạo|da tái tạo|da giả|giả da|simili|cao su|nhựa|hạt nhựa|bột nhựa|tấm nhựa|màng nhựa|ống nhựa|túi nhựa|bao nhựa|chai nhựa|hộp nhựa|thùng nhựa|dầu nhờn|đá quý|hợp chất|chế phẩm|chất (?:hoàn tất|trợ|làm mềm|phủ|xử lý|tạo|ổn định)|hạt phụ gia|keo|sơn|mực|sáp|dung dịch|máy|thiết bị|dây cáp|cáp điện|cáp thép|ống cao su|bàn chải|giấy|bìa|tấm bìa|bê tông|thuốc|viên nén|thức ăn)(?![\p{L}])|(?<![\p{L}])(?:vải (?:giả da|dả da|phủ cao su|tráng nhựa|phủ nhựa)|(?:simili|giả da|da giả) (?:p\.?u|pvc|polyureth?ane?)|(?:synthetic|artificial) (?:rubber|leather|flowers?)|nhựa in 3d|dây tóc bóng đèn|bóng đèn dây tóc)(?![\p{L}])/u;
const RE_POLYME_TONG_HOP_G = /(?<![\p{L}\p{N}])(?:polyami[dt](?:es?)?(?![\p{L}])|nylon(?![\p{L}])|(?:arami[dt]s?|kevlar|nomex|poly-?este(?:rs?)?|polyolefins?|polyprop[yi]len(?:es?)?|polyeth?[yi]len(?:es?)?(?! glycol(?![\p{L}]))|polyureth?an(?:es?)?|spandex|elastan(?:es?)?|lycra|(?:mod)?acrylics?|(?:poly)?acrylonitril(?:es?)?|poly ?\(?vinyl alcohol\)?|vinylal|chlorofib(?:re|er)s?|fluorofib(?:re|er)s?|uhmwpe|lldpe|hdpe|ldpe|pa(?: ?(?:6(?:[.,]?6)?|11|12))?|pes|pan|pet|pbt|pp|pe|pu)(?![\p{L}\p{N}]))/gu;
const RE_POLYME_TAI_TAO_G = /(?<![\p{L}\p{N}])(?:cupram(?:monium)? rayon|cupram|cupro|viscose rayon|visco(?:se)?|vít-cô|rayon|lyocell|tencel|modal|xenlul[oô](?:zơ)? tái sinh|cellulose tái sinh|regenerated cellulose|bamboo(?! (?:shoot|stick|pole|wood|flooring|charcoal|pulp|board|mat|chopstick|skewer|furniture|basket|blind|curtain|paper)s?(?![\p{L}]))|(?:xơ|sợi) tre|cv|ax[eê]tat xenlul[oô](?:zơ)?|xenlul[oô](?:zơ)? ax[eê]tat|cellulose acetat(?:es?)?|diacetat(?:es?)?|triacetat(?:es?)?|triax[eê]tat|(?<!(?:natri|sodium|kali|potassium) )alginat(?:es?)?(?! (?:natri|sodium|kali|potassium)(?![\p{L}])))(?![\p{L}\p{N}])|(?<!(?:vinyl|ethyl|etyl|methyl|metyl|butyl|propyl|isoamyl|benzyl|sodium|natri|potassium|kali|calcium|canxi|ammonium|amoni|zinc|kẽm|copper|đồng|lead|chì|aluminum|nhôm|magnesium|magie|iron|sắt|poly|dexamethasone|hydrocortisone|prednisolone|tocopheryl|tocopherol|retinyl) |poly ?\()(?<![\p{L}\p{N}])(?:acetat(?:es?)?|ax[eê]tat)(?![\p{L}\p{N}]| (?:vinyl|natri|kali|canxi|amoni|chì|đồng|kẽm|nhôm|etyl|metyl|butyl|propyl)(?![\p{L}\p{N}]))/gu;
const RE_POLY_VIET_TAT_G = /(?<![\p{L}\p{N}])poly(?![\p{L}\p{N}]| ?\()/gu;
const RE_XO_TU_NHIEN_G = /(?<![\p{L}\p{N}])(?:(?:xơ |sợi )?(?:bông(?!(?: thủy tinh| khoáng| đá| gốm| gòn tổng hợp| nhân tạo| tổng hợp| tái tạo)(?![\p{L}]))|(?<!(?:artificial|synthetic|man[- ]?made) )cotton|len(?!(?: thủy tinh| đá| khoáng| gốm| nhân tạo| tổng hợp| tái tạo)(?![\p{L}]))|lông (?:cừu|dê|thú|lạc đà|động vật)|(?<!(?:artificial|synthetic|man[- ]?made|mineral|glass|rock|slag|steel) )wool|cashmere|mohair|alpaca|angora|tơ tằm|(?<!lưới in )lụa(?!(?: nhân tạo| tổng hợp| tái tạo)(?![\p{L}]))|(?<!(?:artificial|synthetic|man[- ]?made) )(?:mulberry |raw |spun |tussah )?silk|lanh|flax|linen|gai(?: dầu)?|ramie|hemp|đay|jute|sisal|abaca|coir|xơ dừa|kapok|bông gạo))(?![\p{L}\p{N}])/gu;
const RE_MA_NGAN_POLYME = /^(?:pp|pe|pa|pu|pet|pbt|pes|pan|cv)$/;
const RE_MA_HANG_SAU_GACH = /^-(?:\d|[a-z]{1,3}(?:[\d/]|(?![\p{L}\p{N}]))|[a-z]{1,6}\d)/u;
const RE_MA_NGAN_POLYME_SAU_GACH = /^-(?:pp|pe|pa|pu|pet|pbt|pes|pan|cv)(?![\p{L}\p{N}/-])/u;
const RE_NHAN_MA_SAN_PHAM = /(?<![\p{L}])(?:mã|mã hàng|mã hiệu|model|code|type|hiệu|ký hiệu|grade|series|serial|no\.?)[: ]{1,3}$/u;
const RE_AP_SUAT_PA = /\d\s*$|(?<![\p{L}])(?:áp suất|áp lực|chênh áp)(?![\p{L}])/u;
const RE_THU_CUNG_PET_TRUOC = /(?<![\p{L}])(?:cho|của|dành cho) $/u;
const RE_THU_CUNG_PET_SAU = /^ ?(?:food|toy|bed|mat|care|grooming|collar|leash|carrier|clothes|clothing|apparel|wear|dog|cat|animal)s?(?![\p{L}])/u;
const RE_PHI_XO_PAN_TRUOC = /(?<![\p{L}])(?:frying|sauce|baking|drip|oil|drain|dust|bed|warming|peter|cp|steel|gold|cake|pie|grill|sheet|roasting)\s*$/u;
const RE_PHI_XO_PAN_SAU = /^\s*(?:\/?\s*tilt|head|flute|kan|asian|european|american|african|fried|fry)(?![\p{L}])/u;
const RE_PHI_XO_CV_TRUOC = /(?<![\p{L}])(?:theo|căn cứ|kèm|tại|xem|tham khảo|nhập khẩu theo|nk theo|miễn kiểm tra theo|công văn|cáp|dây cáp|khớp|van|độ không đều|hệ số)\s*$/u;
const RE_PHI_XO_CV_SAU = /^\s*(?:số|so(?![\p{L}])|cam kết|cam ke|joint|boot|valve|cable|của|ngày|về|\d+\s*\/\s*\d{4}|\d+\s*\/\s*[a-z]|[:#]?\s*\d{3,})/u;
const RE_NGU_CANH_KY_HIEU_XO_TRUOC = /(?:(?:\u0025|phần trăm|percent)\s{0,2}(?:(?:xơ|sợi|filament|staple)(?: (?:ngắn|đơn|xe|tổng hợp|tái tạo|nhân tạo))?\s{1,2})?$|(?<![\p{L}])(?:(?:xơ|sợi)(?: (?:ngắn|đơn|xe|dệt|tổng hợp|tái tạo|staple|filament))?|filament|staple|vải(?: (?:dệt thoi|dệt kim|không dệt))?)\s+$|(?<![\p{L}])(?:cotton|bông|wool|len|lông cừu|silk|tơ tằm|linen|lanh|visco(?:se)?|rayon|modal|lyocell|tencel|acetat(?:es?)?|ax[eê]tat|cv|polyester|polyeste|pes|nylon|polyami[dt](?:es?)?|pa|spandex|elastan(?:es?)?|pp|pe|pu|bamboo|tre)\s*\/\s*$|(?<![\p{L}\p{N}])\d{1,2}(?:[.,]\d{1,2})?\s+$)/u;
const RE_NGU_CANH_KY_HIEU_XO_SAU = /^(?:\s+(?:fib(?:er|re)s?|yarns?|fabrics?|staple|filament|tow)(?![\p{L}])|\s+\d{1,3}(?:[.,]\d{1,2})?\s{0,2}(?:\u0025|phần trăm|percent(?![\p{L}]))|\s+\d{1,2}(?:[.,]\d{1,2})?(?:\s*\/\s*\d{1,2}(?:[.,]\d{1,2})?)?(?![\p{L}\p{N}])(?!\s*(?:mm|cm|m(?![\p{L}])|inch|dtex|den|tex|g\/m|gsm|kg|v(?![\p{L}])|kv|pa(?![\p{L}])|l(?![\p{L}])|lít|\/[a-z\d]))|\s*\/\s*(?:cotton|bông|wool|len|lông cừu|silk|tơ tằm|linen|lanh|visco(?:se)?|rayon|modal|lyocell|tencel|acetat(?:es?)?|ax[eê]tat|cv|polyester|polyeste|pes|nylon|polyami[dt](?:es?)?|pa|spandex|elastan(?:es?)?|pp|pe|pu|bamboo|tre)(?![\p{L}]))/u;
const RE_TIEN_TO_PHU_BAO_BI_XO = /(?<![\p{L}])(?:tráng|phủ|bọc|(?<!vải )lót|ép(?: lớp| dính| (?:một|hai|1|2) mặt)?|cán|dán|đóng gói|đóng bao|đựng|quấn|túi|bao(?! gồm)|hộp|thùng|màng|lớp(?! vải)|hạt|bột|tấm(?! bạt)|ống(?! địa kỹ thuật)|keo|sơn|sáp|giả da|dả da|(?<!không )da(?! cam)|lõi|lông|gia cường)(?: (?:phủ|lớp|màng|dính|bằng|từ|với|nhựa|plastic|solvent|dung môi|vải|sợi|xơ|(?:một|hai|1|2) mặt|trong|ngoài|đóng gói|cho)){0,3} $/u;
const RE_TIEN_TO_PHU_BAO_BI_EN = /(?<![\p{L}])(?:coated|laminated|backed|covered|packed|wrapped)(?: (?:with|in))?(?: (?:a|an|the|plastic|resin))? $/u;
const RE_HAU_TO_PHI_XO_EN = /^ ?(?:(?:fib(?:er|re)s?|yarns?|tow) )?(?:brush(?:es)?|core|sheath|jacket|braid(?:ing)?|film|sheet|bag|pouch|foam|leather|coating|resin|paint|glue|adhesive|wax|glycol|pellet|granule|pipe|tube|bottle|container|box|tray)s?(?![\p{L}])/u;
const RE_PHU_DINH_POLYME_TRUOC_VI = /(?<![\p{L}])(?:(?:không|chưa) (?:phải|thuộc)(?: là)?|không (?:(?:được (?:làm |dệt |kéo )?|(?:làm |kéo )?)(?:từ|bằng)|(?:được )?(?:dùng|sử dụng)|(?:chứa|có)(?: thành phần)?)|trừ|có hoặc không|đã hoặc chưa)(?: (?:dạng|loại|các loại|hàng|vải|sợi|xơ|dệt thoi|dệt kim|không dệt|filament|staple|monofilament|multifilament|dải|đơn|xe|ngắn|đàn hồi|từ|bằng|làm|dệt|có|pha|dùng|sử dụng|thành phần)){0,4} $/u;
const RE_PHU_DINH_POLYME_TRUOC_EN = /(?<![\p{L}])(?:(?:not|without|except|excluding|other than|whether(?: or not)?|no|free (?:of|from))(?: (?:containing|using|for|the|a|an|any|of|from|made|spun|woven|knitted|textured|filament|staple|fib(?:er|re)s?|yarns?|fabrics?)){0,4} |non[- ]?)$/u;
const RE_HOAC_POLYME_TRUOC = /(?<![\p{L}])(?:hoặc|hay|or|nor)(?: (?:(?:làm |dệt )?(?:từ|bằng)|of|from|vải|sợi|xơ|dệt thoi|dệt kim|filament|staple|dải|đơn|xe)){0,3} $/u;
const RE_HOAC_POLYME_SAU = /^ ?(?:(?:sợi|xơ|vải|filament|staple|fib(?:er|re)s?|yarns?|fabrics?) )?(?:hoặc|hay|or|nor)(?![\p{L}])/u;
const RE_PHIA_TAI_TAO = /(?<![\p{L}\p{N}])(?:tái tạo|artificial|visco(?:se)?|vít-cô|rayon|acetat(?:es?)?|ax[eê]tat|triacetat(?:es?)?|triax[eê]tat|alginat(?:es?)?|lyocell|modal|cupro|cupram|tencel)(?![\p{L}\p{N}])/u;
const RE_PHA_TRON_XO = /(?<![\p{L}])(?:(?<!\d |ba |một |hai |đèn )pha|trộn|hỗn hợp|kết hợp với|blend(?:ed)?|mix(?:ed)?|combined with)(?![\p{L}])/u;
const RE_MO_HO_NGUON_XO = new RegExp(
  `(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng))?(?: (?:(?:làm |dệt )?(?:từ|bằng)))? (?:(?:${CUM_VI_PHU_DINH_XO}) )?(?:tổng hợp|tái tạo)(?![\\p{L}])`
  + `|(?<![\\p{L}])không (?:(?:được )?(?:làm |dệt |kéo )?(?:từ|bằng)|(?:(?:được )?(?:dùng|sử dụng)|(?:chứa|có)(?: thành phần)?)(?: (?:dạng|loại|các loại|hàng))?) (?:(?:${CUM_VI_PHU_DINH_XO}) )?(?:tổng hợp|tái tạo)(?![\\p{L}])`
  + `|(?<![\\p{L}])trừ(?: (?:dạng|loại|các loại|hàng))?(?: (?:(?:làm |dệt )?(?:từ|bằng)))? (?:(?:${CUM_VI_PHU_DINH_XO}) )?(?:tổng hợp|tái tạo)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:có hoặc không|đã hoặc chưa) (?:có |pha |dùng |sử dụng |(?:(?:được )?(?:làm |dệt )?(?:từ|bằng) ))?(?:(?:${CUM_VI_PHU_DINH_XO}) )?(?:tổng hợp|tái tạo)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:tổng hợp|tái tạo) ?(?:hoặc|hay|\\/) ?(?:(?:(?:làm |dệt )?(?:từ|bằng) )?(?:(?:xơ|sợi|vải(?: dệt thoi| dệt kim| không dệt)?) )?)?(?:không|chưa|tự nhiên|bông|len|tơ|lanh|nhân tạo|tái tạo|tổng hợp)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:tự nhiên|bông|len|tơ|lanh) ?(?:hoặc|hay|\\/) ?(?:(?:(?:làm |dệt )?(?:từ|bằng) )?(?:(?:${CUM_VI_PHU_DINH_XO}) )?)?(?:tổng hợp|tái tạo)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:(?:not|without|except|excluding|other than|whether(?: or not)?)(?: (?:containing|using|for|the|a|an|any|of|from|made of|made from)){0,2}|no|free (?:of|from)) (?:(?:spun|woven|knitted|textured|high-tenacity|continuous) ){0,2}(?:synthetic|artificial)(?![\\p{L}])`
  + `|(?<![\\p{L}])non[- ]?(?:synthetic|artificial)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:synthetic|artificial)(?: ${TU_DANH_TU_XO_EN})? ?(?:or|nor|\\/) ?(?:(?:${TU_DANH_TU_XO_EN} )?(?:of|from) )?(?:not|natural|cotton|wool|silk|artificial|synthetic)(?![\\p{L}])`
  + `|(?<![\\p{L}])(?:natural|cotton|wool|silk)(?: ${TU_DANH_TU_XO_EN})? ?(?:or|nor|\\/) ?(?:(?:${TU_DANH_TU_XO_EN} )?(?:of|from) )?(?:synthetic|artificial)(?![\\p{L}])`,
  'u',
);
const RE_CAT_VE_TRUOC = /[^,;.:()—–]*$/;
const RE_CAT_VE_SAU = /[,;.:()—–]/;
const RE_TACH_KHOI_MO_TA = /\s+—\s+|\s+\|\s+|\.\s+-\s+/g;
const RE_PHAN_TRAM_XO_G = /(?<![\p{L}\p{N}])(\d{1,3}(?:[.,]\d{1,2})?)\s{0,2}(?:\u0025|phần trăm|percent(?![\p{L}]))(?![\p{L}\p{N}])/gu;
const RE_NGUONG_PT_TRUOC = /(?:trên|hơn|lớn hơn|vượt quá|không dưới|ít nhất|tối thiểu|>=|≥|>)\s{0,2}$/u;
const RE_NGUONG_PT_SAU = /^\s{0,2}(?:trở lên|hoặc hơn|or more)(?![\p{L}])/u;
const RE_CHI_SO_NGOAI_XO_PT = /(?<![\p{L}])(?:độ ẩm|hàm lượng ẩm|độ co|độ giãn|độ tinh khiết|tinh khiết|hiệu suất|thuế suất|vat|chiết khấu|sai số)\s{0,2}[:=~≈]?\s{0,2}$/u;
const RE_SAI_SO_PT = /(?:±|\+\/-|\+-)\s{0,2}$/;
const RE_NGAN_THANH_PHAN_G = /[,;.:|+\/]|\s+(?:và|and|với|[-–])\s+/gu;
const RE_THUOC_TINH_NGOAI_XO = /^(?:đã|chưa|không|dạng|khổ|màu|trọng lượng|định lượng|bề mặt|kiểu dệt|mật độ|nhà sản xuất|hãng|mã|hiệu|công dụng|dùng|sử dụng|độ bền|độ mảnh|chiều)(?![\p{L}])/u;
const RE_MO_DAU_THANH_PHAN = /^(?:vải(?: dệt thoi| dệt kim| không dệt)?|sợi(?: đơn| xe| dệt)?|xơ(?: ngắn| dệt)?|thành phần(?: gồm| tính theo trọng lượng| của)?|tỷ trọng|hàm lượng|từ|bằng|gồm|chiếm|khoảng|[≈~:]|\s)*$/u;
const RE_DANG_FILAMENT_THUAN = /^(?:(?:xơ|sợi) )?(?:(?:mono|multi)?filament|staple)(?: (?:không dún|chưa tạo dún|dún|tạo dún|đơn|xe|ngắn|dài))?$/u;
const RE_TI_LE_PHA_G = /(?<![\p{L}\p{N}./-])(\d{1,2}(?:[.,]\d{1,2})?)\s*\/\s*(\d{1,2}(?:[.,]\d{1,2})?)(?:\s*\/\s*(\d{1,2}(?:[.,]\d{1,2})?))?(?![\p{L}\p{N}./-])/gu;
const RE_SO_TRAN_G = /(?<![\p{L}\p{N}.-])(\d{1,2}(?:[.,]\d{1,2})?)(?![\p{L}\p{N}.-])/gu;
const RE_DON_VI_TI_LE = /^\s{0,2}(?:["”'’]|mm|cm|dm|m(?![\p{L}])|met|mét|inch(?:es)?|yard|yd|g\/m|gsm|gr?\/m|g(?![\p{L}])|gr|kg|mg|dtex|den(?:ier)?|tex|cn\/tex|n(?![\p{L}])|pa(?![\p{L}])|kpa|mpa|bar|psi|v(?![\p{L}])|kv|w(?![\p{L}])|kw|hz|mhz|a(?![\p{L}])|ma|l(?![\p{L}])|lít|lit|ml|m3|m³|°|độ|f(?![\p{L}]))(?![\p{L}])/u;
const RE_DON_VI_SO_TRAN = /^\s{0,2}(?:["”'’]|mm|cm|dm|m(?![\p{L}])|met|mét|inch(?:es)?|yard|yd|g\/m|gsm|gr?\/m|g(?![\p{L}])|gr|kg|mg|dtex|den(?:ier)?|tex|cn\/tex|n(?![\p{L}])|pa(?![\p{L}])|kpa|mpa|bar|psi|v(?![\p{L}])|kv|w(?![\p{L}])|kw|hz|mhz|a(?![\p{L}])|ma|l(?![\p{L}])|lít|lit|ml|m3|m³|°|độ|lớp|mặt|màu|mắt|cuộn|tấm|cái|chiếc|bộ|thùng|bao|túi|hộp|gói|kiện|cây|viên|ống|chai|lọ|lỗ|phút|giờ|ngày|tháng|năm|tuổi|tuần|lần|kiểu|loại|nhóm|chương|phần|phân nhóm|điều|khoản|mục|điểm|bước)(?![\p{L}])/u;
const RE_NHAN_SO_PHI_TI_TRONG_TRUOC = /(?<![\p{L}])(?:khổ(?: rộng| vải)?|chiều rộng|bề rộng|rộng|dài|chiều dài|dày|chiều dày|độ dày|trọng lượng|định lượng|khối lượng|cân nặng|kích thước|size|cỡ|mật độ|chỉ số|chi số|độ mảnh|độ bền|độ giãn|độ ẩm|nhiệt độ|áp suất|điện áp|công suất|tần số|dung tích|mã(?: hàng| hiệu| số| màu)?|model|type|code|grade|series|no\.?|số|hiệu|màu|lớp|mặt|chéo|vân chéo|nhóm|chương|phân nhóm|phần|điều|khoản|mục|bản|ngày|tháng|năm|ne|nm|trên|dưới|hơn|quá|nhỏ hơn|lớn hơn|ít nhất|tối đa|tối thiểu|độ|phi|ø|±|\+\/-|<|>|≤|≥)\s{0,2}[:=~≈]?\s{0,2}$/u;
function quetPolymeXo(q, reG) {
  let coHopLe = false;
  let coMoHo = false;
  const viTri = [];
  reG.lastIndex = 0;
  let m;
  while ((m = reG.exec(q)) !== null) {
    const tok = m[0];
    const pre = q.slice(Math.max(0, m.index - 48), m.index);
    const post = q.slice(m.index + tok.length, m.index + tok.length + 32);
    const iTruoc = pre.search(RE_CAT_VE_TRUOC);
    const preClause = iTruoc >= 0 ? pre.slice(iTruoc) : pre;
    const iSau = post.search(RE_CAT_VE_SAU);
    const postClause = iSau >= 0 ? post.slice(0, iSau) : post;
    if (tok === 'pa' && (RE_AP_SUAT_PA.test(preClause) || /^\s*\/\s*p(?![\p{L}])/u.test(post))) continue;
    if (tok === 'pet' && (RE_THU_CUNG_PET_TRUOC.test(preClause) || RE_THU_CUNG_PET_SAU.test(postClause))) continue;
    if (tok === 'pan') {
      if (RE_PHI_XO_PAN_TRUOC.test(preClause) || RE_PHI_XO_PAN_SAU.test(postClause)) continue;
      if (!RE_NGU_CANH_KY_HIEU_XO_TRUOC.test(preClause) && !RE_NGU_CANH_KY_HIEU_XO_SAU.test(postClause)) continue;
    }
    if (tok === 'cv') {
      if (RE_PHI_XO_CV_TRUOC.test(preClause) || RE_PHI_XO_CV_SAU.test(postClause)) continue;
      if (!RE_NGU_CANH_KY_HIEU_XO_TRUOC.test(preClause) && !RE_NGU_CANH_KY_HIEU_XO_SAU.test(postClause)) continue;
    }
    if (RE_MA_NGAN_POLYME.test(tok)) {
      if (RE_NHAN_MA_SAN_PHAM.test(preClause) || /\d-$/.test(pre)) continue;
      if (RE_MA_HANG_SAU_GACH.test(post) && !RE_MA_NGAN_POLYME_SAU_GACH.test(post)
        && !(tok === 'pa' && /^-(?:6(?:[.,]?6)?|11|12)(?![\p{L}\p{N}])/u.test(post))) continue;
    }
    if (RE_TIEN_TO_PHU_BAO_BI_XO.test(preClause) || RE_TIEN_TO_PHU_BAO_BI_EN.test(preClause) || RE_HAU_TO_PHI_XO_EN.test(postClause)) continue;
    if (RE_PHU_DINH_POLYME_TRUOC_VI.test(preClause) || RE_PHU_DINH_POLYME_TRUOC_EN.test(preClause)
      || RE_HOAC_POLYME_TRUOC.test(preClause) || RE_HOAC_POLYME_SAU.test(postClause)) {
      coMoHo = true;
      break;
    }
    coHopLe = true;
    viTri.push({ start: m.index, end: m.index + tok.length, tok });
  }
  return { coHopLe, coMoHo, viTri };
}
function thuViTriKhongTrung(q, reG, dich, boChong = null) {
  reG.lastIndex = 0;
  let idx = 0;
  let m;
  while ((m = reG.exec(q)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (boChong && boChong.length) {
      while (idx < boChong.length && boChong[idx].end <= start) idx += 1;
      if (idx < boChong.length && boChong[idx].start <= start && boChong[idx].end >= end) continue;
    }
    dich.push({ start, end, tok: m[0] });
  }
}
function coNhanRaTrongKhoang(spans, a, b, daDung = null) {
  let lo = 0;
  let hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid].end <= a) lo = mid + 1;
    else hi = mid - 1;
  }
  let timThay = false;
  for (let k = lo; k < spans.length && spans[k].start < b; k += 1) {
    if (spans[k].end <= a) continue;
    if (daDung && daDung.has(k)) continue;
    timThay = true;
    if (!daDung) return true;
    daDung.add(k);
  }
  return timThay;
}
const LOAI_XO_TONG_HOP_CU_THE = new Set(['PES', 'PA', 'PP', 'PE', 'PU', 'PAN']);
const LOAI_XO_TAI_TAO_CU_THE = new Set(['CV', 'CUP', 'LYO', 'MOD', 'ACE', 'ALG', 'BAM']);
function gocLoaiXo(tok) {
  if (/^(?:poly-?este|pet|pes)/.test(tok)) return 'PES';
  if (/^(?:nylon|polyami|pa)/.test(tok)) return 'PA';
  if (/^(?:polyprop|pp$)/.test(tok)) return 'PP';
  if (/^(?:polyeth|polyetyl|uhmwpe|lldpe|hdpe|ldpe|pe$)/.test(tok)) return 'PE';
  if (/^(?:polyureth|spandex|elastan|lycra|pu$)/.test(tok)) return 'PU';
  if (/^(?:mod)?acrylic|acrylonitril|^pan$/.test(tok)) return 'PAN';
  if (/^(?:visco|vít-cô|rayon|cv$|xenlul.*tái sinh|cellulose tái sinh|regenerated cellulose)/.test(tok)) return 'CV';
  if (/^cupr/.test(tok)) return 'CUP';
  if (/^(?:lyocell|tencel)/.test(tok)) return 'LYO';
  if (/^modal/.test(tok)) return 'MOD';
  if (/acetat|ax[eê]tat/.test(tok)) return 'ACE';
  if (/alginat/.test(tok)) return 'ALG';
  if (/bamboo|tre$/.test(tok)) return 'BAM';
  if (/tổng hợp|synthetic/.test(tok)) return 'SYN';
  if (/tái tạo|artificial/.test(tok)) return 'ART';
  if (/bông|cotton/.test(tok)) return 'COT';
  if (/len$|lông |wool|cashmere|mohair|alpaca|angora/.test(tok)) return 'WOO';
  if (/tơ tằm|lụa|silk/.test(tok)) return 'SIL';
  if (/lanh|flax|linen/.test(tok)) return 'LIN';
  if (/gai|ramie|hemp/.test(tok)) return 'HEM';
  if (/đay|jute/.test(tok)) return 'JUT';
  return tok;
}
function catKhoangSau(q, tu, den) {
  const doan = q.slice(tu, Math.min(den, tu + 56));
  RE_NGAN_THANH_PHAN_G.lastIndex = 0;
  const m = RE_NGAN_THANH_PHAN_G.exec(doan);
  let a = tu;
  let b = m ? tu + m.index : tu + doan.length;
  while (a < b && q[a] === ' ') a += 1;
  while (b > a && q[b - 1] === ' ') b -= 1;
  return [a, b];
}
function catKhoangTruoc(q, tu, den) {
  const batDau = Math.max(tu, den - 56);
  const doan = q.slice(batDau, den);
  RE_NGAN_THANH_PHAN_G.lastIndex = 0;
  let cuoi = 0;
  let m;
  while ((m = RE_NGAN_THANH_PHAN_G.exec(doan)) !== null) cuoi = m.index + m[0].length;
  let a = batDau + cuoi;
  let b = den;
  while (a < b && q[a] === ' ') a += 1;
  while (b > a && q[b - 1] === ' ') b -= 1;
  return [a, b];
}
function tachCacKhoiMoTa(q) {
  const khoi = [];
  RE_TACH_KHOI_MO_TA.lastIndex = 0;
  let tu = 0;
  let m;
  while ((m = RE_TACH_KHOI_MO_TA.exec(q)) !== null) {
    if (m.index > tu) khoi.push([tu, m.index]);
    tu = m.index + m[0].length;
  }
  if (tu < q.length) khoi.push([tu, q.length]);
  return khoi;
}
function coThanhPhanChuaNhanRa(q, spans) {
  if (!/\d/.test(q)) return false;
  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  const cacKhoi = tachCacKhoiMoTa(q);
  for (const [kStart, kEnd] of cacKhoi) {
    const sub = q.slice(kStart, kEnd);
    // 1. Phần trăm tường minh (ký hiệu phần trăm / "phần trăm" / "percent")
    const ptAll = [];
    RE_PHAN_TRAM_XO_G.lastIndex = 0;
    let m;
    while ((m = RE_PHAN_TRAM_XO_G.exec(sub)) !== null) {
      const val = Number(m[1].replace(',', '.'));
      if (!(val > 0 && val <= 100)) continue;
      const start = kStart + m.index;
      const end = start + m[0].length;
      const pre = q.slice(Math.max(kStart, start - 36), start);
      const post = q.slice(end, Math.min(kEnd, end + 28));
      if (RE_SAI_SO_PT.test(pre) || RE_CHI_SO_NGOAI_XO_PT.test(pre)) continue;
      if (val >= 85 && (RE_NGUONG_PT_TRUOC.test(pre) || RE_NGUONG_PT_SAU.test(post))) continue;
      ptAll.push({ start, end, val });
    }
    const ptNho = ptAll.filter((x) => x.val < 100);
    if (ptNho.length > 0) {
      const mucNho = [];
      for (let i = 0; i < ptAll.length; i += 1) {
        const cur = ptAll[i];
        if (cur.val >= 100) continue;
        const prevEnd = i > 0 ? ptAll[i - 1].end : kStart;
        const nextStart = i + 1 < ptAll.length ? ptAll[i + 1].start : kEnd;
        let [sA, sB] = catKhoangSau(q, cur.end, nextStart);
        const [tA, tB] = catKhoangTruoc(q, prevEnd, cur.start);
        const truocTxt = q.slice(tA, tB);
        // Trường hợp dấu phẩy lạc ngay sau ký hiệu phần trăm (ví dụ "32,2 phần trăm, filament polyeste dún, 64,2 phần trăm...")
        if (sA === sB && q[cur.end] === ',' && RE_MO_DAU_THANH_PHAN.test(truocTxt)) {
          const [sA2, sB2] = catKhoangSau(q, cur.end + 1, nextStart);
          if (sB2 > sA2 && sB2 < nextStart && q[sB2] === ',') { sA = sA2; sB = sB2; }
        }
        const sauChot = q.slice(sA, sB);
        const coSau = sauChot.length > 0 && !RE_THUOC_TINH_NGOAI_XO.test(sauChot);
        const coTruoc = truocTxt.length > 0 && !RE_MO_DAU_THANH_PHAN.test(truocTxt);
        mucNho.push({ val: cur.val, sA, sB, tA, tB, coSau, coTruoc });
      }
      const cuoiNho = mucNho[mucNho.length - 1];
      const epHuongSau = mucNho.every((x) => x.coSau);
      const epHuongTruoc = !epHuongSau && !cuoiNho.coSau && mucNho.every((x) => x.coTruoc);
      const daDungPt = new Set();
      let tong = 0;
      let tatCaDangThuan = true;
      let coChuaNhanRa = false;
      for (const item of mucNho) {
        tong += item.val;
        let slotA;
        let slotB;
        if (epHuongSau) {
          slotA = item.sA; slotB = item.sB;
        } else if (epHuongTruoc) {
          slotA = item.tA; slotB = item.tB;
        } else if (item.coSau) {
          slotA = item.sA; slotB = item.sB;
        } else if (item.coTruoc) {
          slotA = item.tA; slotB = item.tB;
        } else {
          slotA = item.sA; slotB = item.sB;
        }
        const slotTxt = q.slice(slotA, slotB);
        const nhanRa = slotB > slotA && coNhanRaTrongKhoang(spans, slotA, slotB, daDungPt);
        if (nhanRa || !RE_DANG_FILAMENT_THUAN.test(slotTxt)) tatCaDangThuan = false;
        if (!nhanRa) coChuaNhanRa = true;
      }
      if (!(mucNho.length >= 2 && tatCaDangThuan && tong >= 99.5)) {
        if (coChuaNhanRa || tong < 99.5) return true;
      }
    }

    // 2. Tỉ lệ dạng a/b hoặc a/b/c có tổng xấp xỉ 100 (ví dụ 65/35, 70/30, 50/30/20)
    RE_TI_LE_PHA_G.lastIndex = 0;
    while ((m = RE_TI_LE_PHA_G.exec(sub)) !== null) {
      const nums = [m[1], m[2], m[3]].filter(Boolean).map((x) => Number(x.replace(',', '.')));
      if (!nums.every((v) => v > 0 && v < 100)) continue;
      const tong = nums.reduce((a, b) => a + b, 0);
      if (tong < 99.5 || tong > 100.5) continue;
      const start = kStart + m.index;
      const end = start + m[0].length;
      const pre = q.slice(Math.max(kStart, start - 32), start);
      const post = q.slice(end, Math.min(kEnd, end + 20));
      if (RE_NHAN_SO_PHI_TI_TRONG_TRUOC.test(pre) || RE_DON_VI_TI_LE.test(post)) continue;
      const loaiTrongKhoi = new Set();
      for (const sp of spans) {
        if (sp.end > kStart && sp.start < kEnd) loaiTrongKhoi.add(gocLoaiXo(sp.tok));
      }
      if (loaiTrongKhoi.has('SYN') && [...loaiTrongKhoi].some((x) => LOAI_XO_TONG_HOP_CU_THE.has(x))) loaiTrongKhoi.delete('SYN');
      if (loaiTrongKhoi.has('ART') && [...loaiTrongKhoi].some((x) => LOAI_XO_TAI_TAO_CU_THE.has(x))) loaiTrongKhoi.delete('ART');
      if (loaiTrongKhoi.size < nums.length) return true;
    }

    // 3. Cặp/bộ số trần <thành phần A> <số 1..99>, <thành phần B> <số 1..99> (tổng xấp xỉ 100)
    const soTran = [];
    RE_SO_TRAN_G.lastIndex = 0;
    while ((m = RE_SO_TRAN_G.exec(sub)) !== null) {
      const val = Number(m[1].replace(',', '.'));
      if (!(val > 0 && val < 100)) continue;
      const start = kStart + m.index;
      const end = start + m[0].length;
      const pre = q.slice(Math.max(kStart, start - 32), start);
      const post = q.slice(end, Math.min(kEnd, end + 24));
      if (/^\s{0,2}(?:\u0025|phần trăm|percent(?![\p{L}]))/u.test(post)) continue;
      if (/^\s*\/\s*\d/.test(post) || /\d\s*\/\s*$/.test(pre)) continue;
      if (/^\s*[x×*]\s*\d/u.test(post) || /\d\s*[x×*]\s*$/u.test(pre)) continue;
      if (/^\s*(?:đến|tới|to|–|—)\s*\d/u.test(post) || /\d\s*(?:đến|tới|to|–|—)\s*$/u.test(pre)) continue;
      if (RE_DON_VI_SO_TRAN.test(post) || RE_NHAN_SO_PHI_TI_TRONG_TRUOC.test(pre)) continue;
      soTran.push({ start, end, val });
    }
    for (let i = 0; i < soTran.length; i += 1) {
      let tong = soTran[i].val;
      for (let j = i + 1; j < soTran.length && j - i < 4; j += 1) {
        if (soTran[j].start - soTran[j - 1].end > 55) break;
        if (/\.\s/.test(q.slice(soTran[j - 1].end, soTran[j].start))) break;
        tong += soTran[j].val;
        if (tong > 100.5) break;
        if (tong < 99.5) continue;
        const win = soTran.slice(i, j + 1);
        const soTruocThanhPhan = win.every((item, idx) => {
          const nextS = idx + 1 < win.length ? win[idx + 1].start : kEnd;
          const [sa, sb] = catKhoangSau(q, item.end, nextS);
          const sTxt = q.slice(sa, sb);
          return sTxt.length > 0 && !RE_THUOC_TINH_NGOAI_XO.test(sTxt);
        });
        const daDungWin = new Set();
        for (let w = 0; w < win.length; w += 1) {
          const item = win[w];
          let slotA;
          let slotB;
          if (soTruocThanhPhan) {
            const nextS = w + 1 < win.length ? win[w + 1].start : kEnd;
            [slotA, slotB] = catKhoangSau(q, item.end, nextS);
          } else {
            const prevE = w > 0 ? win[w - 1].end : kStart;
            [slotA, slotB] = catKhoangTruoc(q, prevE, item.start);
          }
          if (!(slotB > slotA && coNhanRaTrongKhoang(spans, slotA, slotB, daDungWin))) return true;
        }
        i = j;
        break;
      }
    }
  }
  return false;
}
let cacheNguonXoQ = null;
let cacheNguonXoK = null;
function phanTichNguonXo(q) {
  if (q === cacheNguonXoQ) return cacheNguonXoK;
  const luu = (res) => { cacheNguonXoQ = q; cacheNguonXoK = res; return res; };
  if (RE_PHA_TRON_XO.test(q) || RE_MO_HO_NGUON_XO.test(q)) return luu({ moHo: true, tongHop: false, taiTao: false });
  const tmTh = RE_HANG_TONG_HOP_TUONG_MINH.test(q);
  const tmTt = RE_HANG_TAI_TAO_TUONG_MINH.test(q);
  const coTuTh = RE_TU_TONG_HOP_TRONG_MO_HO.test(q);
  const coTuTt = RE_TU_TAI_TAO_TRONG_MO_HO.test(q);
  const nguCanhDet = !RE_CHAN_PHI_DET_XO.test(q) && RE_NGU_CANH_XO_DET.test(q);
  const pTh = quetPolymeXo(q, RE_POLYME_TONG_HOP_G);
  const pTt = quetPolymeXo(q, RE_POLYME_TAI_TAO_G);
  const pPoly = quetPolymeXo(q, RE_POLY_VIET_TAT_G);
  const phiaTh = coTuTh || pTh.coHopLe || pPoly.coHopLe;
  const phiaTt = coTuTt || pTt.coHopLe;
  if (phiaTh && phiaTt) return luu({ moHo: true, tongHop: false, taiTao: false });
  if (nguCanhDet && (pTh.coMoHo || pTt.coMoHo)) return luu({ moHo: true, tongHop: false, taiTao: false });
  const tongHop = tmTh || (nguCanhDet && pTh.coHopLe);
  const taiTao = tmTt || (nguCanhDet && pTt.coHopLe);
  if (tongHop && taiTao) return luu({ moHo: true, tongHop: false, taiTao: false });
  if ((tongHop || taiTao) && /\d/.test(q)) {
    const spans = [...pTh.viTri, ...pTt.viTri, ...pPoly.viTri];
    thuViTriKhongTrung(q, RE_XO_TU_NHIEN_G, spans);
    const tmThSpans = [];
    const tmTtSpans = [];
    if (tmTh) thuViTriKhongTrung(q, RE_HANG_TONG_HOP_TUONG_MINH_G, tmThSpans);
    if (tmTt) thuViTriKhongTrung(q, RE_HANG_TAI_TAO_TUONG_MINH_G, tmTtSpans);
    spans.push(...tmThSpans, ...tmTtSpans);
    if (nguCanhDet && coTuTh) thuViTriKhongTrung(q, RE_TU_TONG_HOP_TRONG_MO_HO_G, spans, tmThSpans);
    if (nguCanhDet && coTuTt) thuViTriKhongTrung(q, RE_TU_TAI_TAO_TRONG_MO_HO_G, spans, tmTtSpans);
    if (coThanhPhanChuaNhanRa(q, spans)) return luu({ moHo: true, tongHop: false, taiTao: false });
  }
  return luu({ moHo: false, tongHop, taiTao });
}
function moHoNguonXoNhanTao(q) {
  return phanTichNguonXo(q).moHo;
}
const HANG_XO_TONG_HOP = { test(q) { const r = phanTichNguonXo(q); return !r.moHo && r.tongHop; } };
const HANG_XO_TAI_TAO = { test(q) { const r = phanTichNguonXo(q); return !r.moHo && r.taiTao; } };
const RE_NGU_CANH_THUOC = /(?<!không kèm |không chứa |không có |chưa kèm |trừ )(?<![\p{L}])(?:thuốc(?!(?: lá| trừ| diệt| bảo vệ| nổ| pháo| phóng| súng| nhuộm| màu| tẩy| đánh răng| đắp| gắn màu| chống nẩy| điều hòa sinh trưởng| kích thích sinh trưởng| thử| xịt muỗi| sát trùng| khử trùng| hàn)(?![\p{L}]))|tân dược|dược phẩm|medicaments?|medicines?|pharmaceuticals?)(?![\p{L}])/u;
const RE_CHUA_CHIA_LIEU_THUOC = /(?<![\p{L}])(?:chưa|không) (?:được )?(?:đóng gói theo liều lượng|đóng theo liều lượng|chia liều|phân liều|đóng liều)(?![\p{L}])|(?<![-\p{L}])(?:not (?:put up )?in measured doses|not in dosage forms?|unmeasured doses?)(?![\p{L}])/u;
const RE_DA_LIEU_DOC_LAP = /(?<!chưa |không |chưa được |không được |hoặc |hay |\/|\/ )(?<![\p{L}])đã (?:được )?(?:đóng gói theo liều lượng|đóng theo liều lượng|chia liều|phân liều)(?![\p{L}])|(?<![\p{L}])(?:mỗi viên(?: nén| nang)(?: bao phim| cứng| mềm)?(?: [^,;.]{0,40})? (?:có )?chứa|dạng viên nén bao phim|viên nén bao phim|viên nang (?:cứng|mềm)|huyễn dịch tiêm|hỗn dịch tiêm|dung dịch tiêm|(?:ống|bơm) tiêm đóng sẵn|ống tiêm (?:chứa )?thuốc|viên đặt âm đạo|dạng viên đạn|mỗi liều hít chứa|chia liều xịt|đơn vị chia liều|miếng dán (?:hấp thụ|thấm) qua da|transdermal patch(?:es)?)(?![\p{L}])|(?<!not |not been |not yet |whether |whether or not |without |except |excluding |other than |or )(?<![-\p{L}])put up in measured doses(?![\p{L}])/u;
const RE_BAN_LE_VA_VIEN_THUOC = /(?<!chưa |không |chưa được |không được |hoặc |hay |máy |dây chuyền |thiết bị |\/|\/ )(?<![\p{L}])(?:đã (?:được )?)?đóng gói (?:để )?bán lẻ(?![\p{L}])|(?<!chưa |không |phải |trừ |máy |khuôn )(?<![\p{L}])(?:viên nén|ống tiêm)(?![\p{L}])|(?<!not |not been |not yet |whether |whether or not |without |except |excluding |other than |or )(?<![-\p{L}])(?:put up |packed )for retail sale(?![\p{L}])/u;
const RE_DA_CHIA_LIEU_THUOC = new RegExp(`${RE_DA_LIEU_DOC_LAP.source}|${RE_BAN_LE_VA_VIEN_THUOC.source}`, 'u');
const RE_NGUYEN_LIEU_THUOC = /(?<![\p{L}])(?:nguyên liệu (?:để |dùng )?(?:sản xuất|làm|bào chế|pha chế|chế biến|dập)|(?:dùng |để )?(?:sản xuất|làm|bào chế|pha chế|dập) (?:thuốc )?(?:ở các |các )?(?:dạng )?(?:viên nén|viên nang)|(?:dùng làm |làm |^)tá dược(?![\p{L}])|tá dược (?:để |dùng )?(?:sản xuất|làm|bào chế|pha chế|dập|tạo)|ở các dạng (?:viên nang|viên nén))(?![\p{L}])/u;
const CUM_PHU_DINH_THUOC = '(?:đóng gói (?:theo liều lượng|(?:để )?bán lẻ)|chia liều|phân liều|viên nén(?: bao phim)?|viên nang(?: cứng| mềm)?|ống tiêm|huyễn dịch tiêm|hỗn dịch tiêm|dung dịch tiêm|miếng dán (?:hấp thụ|thấm) qua da)';
const RE_MO_HO_THUOC = new RegExp(
  '(?<![\\p{L}])(?:(?:đã|chưa|có) ?(?:hoặc|hay|\\/) ?(?:chưa|đã|không) (?:được )?(?:đóng gói (?:theo liều lượng|(?:để )?bán lẻ)|chia liều|phân liều)'
  + '|(?:đã (?:được )?)?(?:đóng gói (?:theo liều lượng|(?:để )?bán lẻ)|chia liều|phân liều) ?(?:hoặc|hay|\\/) ?(?:chưa|không)(?![\\p{L}])'
  + '|(?:chưa|không) (?:được )?(?:đóng gói (?:theo liều lượng|(?:để )?bán lẻ)|chia liều|phân liều) ?(?:hoặc|hay|\\/) ?đã(?![\\p{L}])'
  + `|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng|thuốc)){0,2} (?:đã |chưa |không )?(?:được )?${CUM_PHU_DINH_THUOC}`
  + `|trừ(?: (?:dạng|loại|các loại|hàng|thuốc)){0,2} (?:đã |chưa |không )?(?:được )?${CUM_PHU_DINH_THUOC}`
  + `|không (?:(?:ở |dùng )(?:dạng |loại )?|dạng |loại )${CUM_PHU_DINH_THUOC}`
  + '|(?:máy|thiết bị|khuôn|dây chuyền) (?:ép |dập |đóng |sản xuất |chia |đóng gói )?(?:viên nén|viên nang|thuốc|ống tiêm)'
  + '|(?:measured doses?|for retail sale) ?(?:or|\\/) ?(?:not(?![\\p{L}])|unmeasured)'
  + '|(?:not (?:put up )?in measured doses?|unmeasured doses?) ?(?:or|\\/) ?(?:put up )?in measured doses?'
  + '|(?:except|excluding|other than|whether(?: or not)?)(?: (?:for|the|medicaments?|medicines?|pharmaceuticals?)){0,2} (?:(?:put up |packed )?(?:in measured doses?|for retail sale)|dosage forms?|transdermal patch(?:es)?)'
  + '|not (?:put up |packed )(?:in forms or packings )?for retail sale)(?![\\p{L}])',
  'u',
);
function moHoDongGoiThuoc(q) {
  const coChua = RE_CHUA_CHIA_LIEU_THUOC.test(q);
  const laNguyenLieu = RE_NGUYEN_LIEU_THUOC.test(q);
  const coDa = !laNguyenLieu && (RE_DA_LIEU_DOC_LAP.test(q) || (RE_NGU_CANH_THUOC.test(q) && RE_BAN_LE_VA_VIEN_THUOC.test(q)));
  if (!coChua && !coDa) return true;
  if (coChua && coDa) return true;
  return RE_MO_HO_THUOC.test(q);
}
const RE_NGU_CANH_GIAY = /(?<![\p{L}])(?:(?<!bột |bánh |hộp |thùng |túi |bao |gói |lớp |màng |tờ |nền |lưng |bọc )giấy(?!(?: ảnh| để tạo ảnh| tạo ảnh| phép| chứng nhận| tờ| hướng dẫn| chống dính| dán tường| nhám| ráp)(?![\p{L}]))|(?<!hộp |thùng |mép )bìa(?!(?: nhựa| da| sách| hồ sơ| còng| kẹp)(?![\p{L}]))|(?<!hộp |thùng |túi |bao |đóng gói )(?:các tông|cát tông|carton)|(?<!hộp giấy |thùng giấy |túi giấy |bọc giấy |nền giấy |lưng giấy |bao giấy |hộp |thùng |túi |bọc |bao )(?:kraft|krafit)|paper(?:board)?|cardboard|(?:duplex|ivory|art|core|folding box) board)(?![\p{L}])/u;
const RE_CO_KHONG_TRANG_GIAY = /(?<![-\p{L}])(?:(?<!hoặc |hay |\/|\/ )(?:không|chưa) (?:được )?(?:(?:thấm|ngâm) tẩm(?:,| hoặc| hay) )?tráng(?! (?:phủ )?(?:lớp )?(?:nhựa|pe|pp|pet|pvc|sáp|silicon|keo|nhôm|kim loại|kẽm|bóng|màng|dầu|nhũ|men|nhiệt)(?![\p{L}]))|(?:un-?coated|non[- ]?coated|not (?:been )?coated)(?! with (?:plastic|pe|pp|pet|pvc|wax|silicon(?:e)?|alumini?um|resin|adhesive|polymer|lacquer|varnish|film)(?![\p{L}])))(?![\p{L}])/u;
const RE_CO_DA_TRANG_GIAY = /(?<!(?:không|chưa) (?:được |có |qua |dùng |bị )?|(?:không|chưa) (?:có |dùng )?lớp |(?:không|chưa) (?:được )?(?:thấm|ngâm) tẩm(?:,| hoặc| hay) |chống |máy |dây chuyền |bánh )(?<![\p{L}])tráng(?![\p{L}])|(?<!(?:không|chưa) (?:được |có |qua |dùng |bị )?)(?<![\p{L}])phủ (?:lớp )?(?:cao lanh|china clay|(?:hợp chất |chất )?vô cơ|canxi cac?bonat)(?![\p{L}])|(?<!(?:un|non)-?|(?:un|non) |not |not been )(?<![\p{L}])coated(?![\p{L}])/u;
const RE_KHONG_TRANG_GIAY_HANG = RE_CO_KHONG_TRANG_GIAY;
const RE_DA_TRANG_VO_CO_HANG = /(?<!(?:không|chưa) (?:được |có |qua |dùng |bị )?|(?:không|chưa) (?:có |dùng )?lớp |(?:không|chưa) (?:được )?(?:thấm|ngâm) tẩm(?:,| hoặc| hay) |chống |máy |dây chuyền |bánh )(?<![\p{L}])tráng(?: phủ)? (?:(?:một|hai|1|2|cả hai|một hoặc cả hai|một hoặc hai) mặt )?(?:(?:bằng lớp|bằng|với|lớp) )?(?:cao lanh|china clay|(?:hợp chất |chất )?vô cơ|canxi cac?bonat|calcium carbonate|caco3)(?![\p{L}])|(?<!not |non-|non |without |except |excluding |un-|un)(?<![-\p{L}])(?:kaolin|china clay|clay|inorganic)[- ]?coated(?![\p{L}])|(?<!(?:un|non)-?|(?:un|non) |not |not been |without |except |excluding )(?<![\p{L}])coated (?:on (?:one|both|one or both) sides? )?with (?:kaolin|china clay|inorganic|calcium carbonate)(?![\p{L}])/u;
const RE_MO_HO_TRANG_GIAY = /(?<![\p{L}])(?:(?:đã|chưa|có) ?(?:hoặc|hay|\/) ?(?:chưa|đã|không) (?:được )?tráng|tráng(?: phủ)? ?(?:hoặc|hay|\/) ?(?:chưa|không)(?: (?:được )?tráng)?(?![\p{L}])|(?:chưa|không) (?:được )?tráng(?: phủ)? ?(?:hoặc|hay|\/) ?(?:đã )?tráng|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng))?(?: (?:giấy và bìa|giấy|bìa)(?: kraft| bồi)?)? (?:đã |chưa |không )?(?:được )?tráng|trừ(?: (?:dạng|loại|các loại|hàng))?(?: (?:giấy và bìa|giấy|bìa)(?: kraft| bồi)?)? (?:đã |chưa |không )?(?:được )?tráng|(?:không|chưa) (?:có|qua|dùng|bị) (?:lớp )?(?:tráng|phủ (?:cao lanh|china clay|(?:hợp chất |chất )?vô cơ|canxi cac?bonat))|(?:máy|thiết bị|dây chuyền) tráng|đã phơi sáng|để tạo ảnh|(?:coated|un-?coated|non[- ]?coated) ?(?:or|\/) ?(?:un-?coated|non[- ]?coated|coated|not(?![\p{L}]))|(?:whether(?: or not)?|except|excluding|other than)(?: (?:for|the|paper(?:board)?|board|kraft)){0,2} (?:(?:kaolin|china clay|clay|inorganic)[- ]?)?(?:coated|un-?coated)|(?:not|without)(?: (?:for|the|a|an))? (?:(?:kaolin|china clay|clay|inorganic)[- ]?coated|un-?coated|non[- ]?coated)|without coated)(?![\p{L}])/u;
function moHoTrangGiay(q) {
  const coKhong = RE_CO_KHONG_TRANG_GIAY.test(q);
  const coDa = RE_CO_DA_TRANG_GIAY.test(q);
  if (!coKhong && !coDa) return true;
  if (coKhong && coDa) return true;
  if (!RE_NGU_CANH_GIAY.test(q)) return true;
  return RE_MO_HO_TRANG_GIAY.test(q);
}
const BO_NGU_CAO_SU = '(?:hỗn hợp|tổng hợp|tự nhiên|thiên nhiên|tái sinh|không xốp|xốp|mềm|đặc|nguyên sinh|đàn hồi|tấm|dải|tờ|thanh|ống|sợi|dạng (?:tấm|tờ|dải|thanh|ống|hạt|cuộn|khối|sợi|bột)|epdm|sbr|nbr|cr|nr|ir|br|silicone?|viton|fkm|hnbr|tpr|tpe)';
const BO_NGU_RUBBER_EN = '(?:compounded|natural|synthetic|cellular|non[- ]?cellular|soft|silicone?|epdm|nbr|sbr|nitrile|neoprene|butyl)';
const RE_CHUA_LUU_HOA_HANG = new RegExp(
  `(?<![\\p{L}])cao su(?:[, ]{1,2}${BO_NGU_CAO_SU}){0,3}[, ]{1,2}(?<!hoặc |hay |\\/|\\/ )(?:chưa|không) (?:được |qua (?:quá trình |công đoạn )?|bị )?lưu h[óo][áa](?![\\p{L}])`
  + `|(?<!or |\\/|\\/ )(?<![-\\p{L}])(?:un-?vulcani[sz]ed|non[- ]?vulcani[sz]ed) (?:${BO_NGU_RUBBER_EN} ){0,3}rubber(?![\\p{L}])`
  + `|(?<![-\\p{L}])rubber(?:, | )(?:un-?vulcani[sz]ed|non[- ]?vulcani[sz]ed)(?![\\p{L}])`,
  'u',
);
const RE_DA_LUU_HOA_HANG = new RegExp(
  `(?<![\\p{L}])cao su(?:[, ]{1,2}${BO_NGU_CAO_SU}){0,3}[, ]{1,2}(?<!chưa |không |chưa được |không được |chưa qua |không qua |chưa qua quá trình |không qua quá trình |chưa qua công đoạn |không qua công đoạn |chưa bị |không bị |hoặc |hay |\\/|\\/ )(?:đã |được |đã được |đã qua (?:quá trình |công đoạn )?)?lưu h[óo][áa](?![\\p{L}])`
  + `|(?<!not |not been |not yet |un-|un|non-|non |without |except |excluding |other than |or |\\/|\\/ )(?<![-\\p{L}])vulcani[sz]ed (?:${BO_NGU_RUBBER_EN} ){0,3}rubber(?![\\p{L}])`
  + `|(?<![-\\p{L}])rubber(?:, | )(?<!not |not been |not yet |un-|un|non-|non )vulcani[sz]ed(?![\\p{L}])`,
  'u',
);
const CUM_CAO_SU_PHU_DINH = `cao su(?:[, ]{1,2}${BO_NGU_CAO_SU}){0,3}[, ]{1,2}(?:đã |chưa |không )?(?:được |qua (?:quá trình |công đoạn )?|bị )?lưu h[óo][áa]`;
const CUM_LUU_HOA_PHU_DINH = `(?:${CUM_CAO_SU_PHU_DINH}|(?:đã |chưa |không )?(?:được |qua (?:quá trình |công đoạn )?|bị )?lưu h[óo][áa])`;
const RE_MO_HO_LUU_HOA = new RegExp(
  '(?<!trừ |không phải |không bao gồm |trừ loại |other than |excluding |except )(?<![\\p{L}])(?:cao su(?: lưu h[óo][áa])? cứng|ebonit(?:e)?|hard (?:vulcani[sz]ed )?rubber)(?![\\p{L}])'
  + '|(?<![\\p{L}])sợi (?:xenlulo(?:zơ)? |xenlulô(?:zơ)? |cellulose )?lưu h[óo][áa](?![\\p{L}])'
  + '|(?<![-\\p{L}])vulcani[sz]ed fib(?:re|er)s?(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:chất|tác nhân|chế phẩm|phụ gia|(?<!dẫn |chịu |chống |phớt |phốt )dầu|hỗ trợ|xúc tiến|xúc tác|gia tốc|ức chế|keo|nhãn(?! hiệu(?![\\p{L}]))|miếng dán|băng dán|trước khi|sau khi|trong quá trình|(?<!(?:chưa|đã) qua )(?:quá trình|công đoạn)|công nghiệp|dùng trong|sử dụng trong|phục vụ|máy|khuôn|thiết bị|lò)(?: [^,;.:]{0,60})? lưu h[óo][áa](?![\\p{L}])'
  + '|(?<![-\\p{L}])(?:rubber )?(?:accelerator|inhibitor|curing agent|vulcani[sz](?:ing|ation) (?:agent|oil|machine|press|mould|mold|process)|before vulcani[sz]ation)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:đã|chưa|có) ?(?:hoặc|hay|\\/) ?(?:chưa|đã|không) (?:được |qua (?:quá trình |công đoạn )?)?lưu h[óo][áa]'
  + '|(?:đã |chưa |không )?(?:được |qua (?:quá trình |công đoạn )?)?lưu h[óo][áa] ?(?:hoặc|hay|\\/) ?(?:chưa|không|đã)(?: (?:được |qua (?:quá trình |công đoạn )?)?lưu h[óo][áa])?(?![\\p{L}])'
  + `|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng|tấm|dải|ống|sản phẩm|bằng|từ)){0,2} ${CUM_LUU_HOA_PHU_DINH}(?![\\p{L}])`
  + `|trừ(?: (?:dạng|loại|các loại|hàng|tấm|dải|ống|sản phẩm|bằng|từ)){0,2} ${CUM_LUU_HOA_PHU_DINH}(?![\\p{L}])`
  + `|không (?:(?:làm |sản xuất )?(?:bằng|từ)|dùng|chứa) ${CUM_CAO_SU_PHU_DINH}(?![\\p{L}]))`
  + `|(?<![-\\p{L}])(?:whether(?: or not)? (?:un-?|non[- ]?)?vulcani[sz]ed|(?:not|without|except|excluding|other than|no|free (?:of|from))(?: (?:for|the|of|from|made of))? (?:${BO_NGU_RUBBER_EN} ){0,2}(?:(?:un-?|non[- ]?)?vulcani[sz]ed|rubber(?:, | )(?:un-?|non[- ]?)?vulcani[sz]ed)|(?:un-?|non[- ]?)?vulcani[sz]ed ?(?:or|\\/) ?(?:(?:un-?|non[- ]?)?vulcani[sz]ed|not(?![\\p{L}])))(?![\\p{L}])`,
  'u',
);
const RE_CO_CHUA_LUU_HOA = /(?<![\p{L}])(?:chưa|không) (?:được |qua (?:quá trình |công đoạn )?|bị )?lưu h[óo][áa](?![\p{L}])|(?<![-\p{L}])(?:un-?vulcani[sz]ed|non[- ]?vulcani[sz]ed|not (?:been |yet )?vulcani[sz]ed)(?![\p{L}])/u;
const RE_CO_DA_LUU_HOA = /(?<!chưa |không |chưa được |không được |chưa qua |không qua |chưa qua quá trình |không qua quá trình |chưa qua công đoạn |không qua công đoạn |chưa bị |không bị |hoặc |hay |\/|\/ )(?<![\p{L}])(?:đã |được |đã được |đã qua (?:quá trình |công đoạn )?)?lưu h[óo][áa](?![\p{L}])|(?<!not |not been |not yet |un-|un|non-|non |without |except |excluding |other than |or |\/|\/ )(?<![-\p{L}])vulcani[sz]ed(?![\p{L}])/u;
function moHoLuuHoaCaoSu(q) {
  const coChua = RE_CHUA_LUU_HOA_HANG.test(q);
  const coDa = RE_DA_LUU_HOA_HANG.test(q);
  if (!coChua && !coDa) return true;
  if (coChua && coDa) return true;
  if (RE_CO_CHUA_LUU_HOA.test(q) && RE_CO_DA_LUU_HOA.test(q)) return true;
  return RE_MO_HO_LUU_HOA.test(q);
}
const LOAI_DONG_VAT_DA = '(?:(?:của )?động vật(?: họ (?:trâu bò|bò|ngựa))?|trâu bò|bò|trâu|bê|ngựa|cừu(?: non)?|dê(?: con)?|heo|lợn|cá sấu|rắn|trăn|kỳ đà|đà điểu|hươu|nai|thỏ|cá|nguyên liệu|nguyên con|tấm)';
const BO_NGU_DA_VI = `(?:${LOAI_DONG_VAT_DA}|tươi|muối|khô|ngâm vôi|axit h[óo][áa])`;
const TRO_TU_THUOC_VI = '(?:đã |được |đã được |đã qua (?:quá trình |công đoạn )?|chưa |chưa được |chưa qua (?:quá trình |công đoạn )?)?';
const KHONG_PHAI_DONG_TU_THUOC = '(?!(?: tổng hợp| nhân tạo|(?: các)?(?: nhóm| chương| phân nhóm| phần| diện| loại| danh mục| đối tượng| phạm vi| mã| quyền| sở hữu| họ| loài| bộ| chi| phụ lục| danh sách| mục| lô| tờ khai| về| dòng| biểu thuế| phân loại| quy chuẩn| tiêu chuẩn))(?![\\p{L}]))';
const TRANG_THAI_BAO_QUAN_DA_EN = '(?:fresh|wet[- ]?salted|dry[- ]?salted|salted|dried|limed|pickled)';
const DONG_VAT_DA_EN_SONG = '(?:bovine|cattle|cow|buffalo|equine|horse|sheep|lamb|goat|kid|pig|calf|animal|reptile|crocodile)';
const DONG_VAT_DA_EN = `(?:${DONG_VAT_DA_EN_SONG}|split|full[- ]?grain)`;
const DANH_TU_DA_EN = '(?:sheepskins?|goatskins?|calfskins?|hides?|skins?|leather)';
const TINH_TU_DA_EN = '(?:tanned|raw|un-?tanned|crust|patent|chamois|metalli[sz]ed)';
const RE_DA_SONG_HANG = new RegExp(
  `(?<!bột |bụi |vụn |tế bào |mô |ghép |cấy ghép |hoặc |hay |\\/|\\/ )(?<![\\p{L}])da (?:${LOAI_DONG_VAT_DA} )?sống(?![\\p{L}])`
  + `|(?<![\\p{L}])da(?: ${BO_NGU_DA_VI}){0,3}[, ]{1,2}(?<!hoặc |hay |\\/|\\/ )chưa (?:được |qua (?:quá trình |công đoạn )?)?thuộc(?: da)?${KHONG_PHAI_DONG_TU_THUOC}(?![\\p{L}])`
  + `|(?<!or |\\/|\\/ )(?<![-\\p{L}])raw (?:${TRANG_THAI_BAO_QUAN_DA_EN} ){0,2}(?:${DONG_VAT_DA_EN_SONG} )?(?:sheepskins?|goatskins?|calfskins?|hides?|skins?)(?![\\p{L}])`
  + `|(?<!or |\\/|\\/ )(?<![-\\p{L}])un-?tanned (?:${DONG_VAT_DA_EN_SONG} )?${DANH_TU_DA_EN}(?![\\p{L}])`,
  'u',
);
const RE_DA_THUOC_HANG = new RegExp(
  `(?<!chưa |không |chưa được |không được |hoặc |hay |\\/|\\/ )(?<![\\p{L}])da(?: ${LOAI_DONG_VAT_DA}){0,2} (?:(?:đã |được |đã được |đã qua (?:quá trình |công đoạn )?)?thuộc${KHONG_PHAI_DONG_TU_THUOC}|mộc|láng|nhũ kim loại)(?![\\p{L}])`
  + `|(?<!un-?|non[- ]?|not |not been |not yet |without |except |excluding |other than |or |\\/|\\/ )(?<![-\\p{L}])(?:tanned|crust|patent|chamois|metalli[sz]ed) (?:${DONG_VAT_DA_EN} ){0,2}leather(?![\\p{L}])`
  + '|(?<![-\\p{L}])leather(?:, | )(?<!un-?|non[- ]?|not |not been |not yet )(?:tanned|crust)(?![\\p{L}])',
  'u',
);
const CUM_DA_VI_PHU_DINH = `da(?: ${BO_NGU_DA_VI}){0,3}[, ]{1,2}(?:sống|mộc|láng|nhũ kim loại|${TRO_TU_THUOC_VI}thuộc(?: da)?${KHONG_PHAI_DONG_TU_THUOC})`;
const CUM_PHU_DINH_DA = `(?:${CUM_DA_VI_PHU_DINH}|${TRO_TU_THUOC_VI}thuộc(?: da)?${KHONG_PHAI_DONG_TU_THUOC})`;
const RE_CO_CHUA_THUOC = new RegExp(
  `(?<!bột |bụi |vụn |tế bào |mô |ghép |cấy ghép )(?<![\\p{L}])da (?:${LOAI_DONG_VAT_DA} )?sống(?![\\p{L}])`
  + `|(?<![\\p{L}])chưa (?:được |qua (?:quá trình |công đoạn )?)?thuộc(?: da)?${KHONG_PHAI_DONG_TU_THUOC}(?![\\p{L}])`
  + '|(?<![-\\p{L}])un-?tanned(?![\\p{L}])',
  'u',
);
const RE_CO_DA_THUOC = new RegExp(
  `(?<!chưa |không |chưa được |không được |hoặc |hay |\\/|\\/ )(?<![\\p{L}])(?:da(?: ${LOAI_DONG_VAT_DA}){0,2} (?:(?:đã |được |đã được |đã qua (?:quá trình |công đoạn )?)?thuộc${KHONG_PHAI_DONG_TU_THUOC}|mộc|láng|nhũ kim loại)|đã (?:được |qua (?:quá trình |công đoạn )?)?thuộc${KHONG_PHAI_DONG_TU_THUOC})(?![\\p{L}])`
  + `|(?<!un-?|non[- ]?|not |not been |not yet )(?<![-\\p{L}])(?:tanned|crust|patent|chamois|metalli[sz]ed) (?:${DONG_VAT_DA_EN} ){0,2}leather(?![\\p{L}])`,
  'u',
);
const RE_MO_HO_THUOC_DA = new RegExp(
  '(?<![\\p{L}])(?:da thuộc tổng hợp|da tổng hợp|da nhân tạo|giả da|da pu|da pvc|simili|microfiber|da lông|da vụn|vụn da|bột da|bụi da|phế liệu da)(?![\\p{L}])'
  + '|(?<![-\\p{L}])(?:composition|reconstituted|artificial|synthetic|faux|imitation) leather(?![\\p{L}])'
  + '|(?<![-\\p{L}])(?:leather (?:dust|powder|waste)|parings|furskins?)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:túi(?: xách)?|ví(?! dụ(?![\\p{L}]))|ba ?lô|balo|cặp|vali|ốp(?: lưng)?|vỏ(?! cây(?![\\p{L}]))(?: bọc| điện thoại| đựng| nắp)?|(?<!đóng )bao(?!(?: gồm| bì| nhiêu)(?![\\p{L}]))(?: da| kính| súng| điện thoại| tay| đựng| bọc)?|dây đeo|dây lưng|thắt lưng|giày|dép|ủng(?! hộ(?![\\p{L}]))|áo(?: khoác)?|quần|găng(?: tay)?|ghế|bọc ghế|sofa|yên xe|(?<!thuộc )dầu|mỡ|chế phẩm|chất(?!(?: lượng| liệu)(?![\\p{L}]))(?: màu| thuộc da| chiết xuất)?|thuốc nhuộm|thuốc màu|keo|sơn|hóa chất|phụ gia|máy|thiết bị|collagen|gelatin|pepton)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:dùng (?:cho|để|trong)|sản xuất|bôi trơn|xử lý|nhuộm|để thuộc|chiết xuất để thuộc|(?:trong |dùng trong |sử dụng trong )(?:công nghiệp|quá trình|công đoạn) thuộc) da|trước khi thuộc)(?![\\p{L}])'
  + '|(?<![-\\p{L}])(?:(?:hand)?bags?|wallets?|purses?|backpacks?|briefcases?|suitcases?|luggage|pouches?|belts?|straps?|shoes?|boots?|sandals?|footwear|jackets?|coats?|garments?|gloves?|seats?|sofas?|saddles?|furniture|oils?|greases?|fatliquors?|tanning (?:agent|extract|oil|chemical|machine|drum)s?|dyes?|pigments?|paints?|glues?|adhesives?|chemicals?|machin(?:e|ery)s?)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:đã|chưa|có) ?(?:hoặc|hay|\\/) ?(?:chưa|đã|không) (?:được |qua (?:quá trình |công đoạn )?)?thuộc(?![\\p{L}])'
  + '|(?:đã |chưa |không )?(?:được |qua (?:quá trình |công đoạn )?)?thuộc ?(?:hoặc|hay|\\/) ?(?:chưa|không|đã)(?: (?:được |qua (?:quá trình |công đoạn )?)?thuộc)?(?![\\p{L}])'
  + '|(?:da sống|chưa thuộc) ?(?:hoặc|hay|\\/) ?(?:da (?:đã )?thuộc|da mộc|đã thuộc)(?![\\p{L}])'
  + '|(?:da (?:đã )?thuộc|da mộc|đã thuộc) ?(?:hoặc|hay|\\/) ?(?:da sống|chưa thuộc|không thuộc)(?![\\p{L}])'
  + `|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng|tấm|bằng|từ)){0,2} ${CUM_PHU_DINH_DA}(?![\\p{L}])`
  + `|trừ(?: (?:dạng|loại|các loại|hàng|tấm|bằng|từ)){0,2} ${CUM_PHU_DINH_DA}(?![\\p{L}])`
  + `|không (?:(?:làm |sản xuất )?(?:bằng|từ)|dùng|chứa) ${CUM_DA_VI_PHU_DINH}(?![\\p{L}]))`
  + `|(?<![-\\p{L}])(?:whether(?: or not)? ${TINH_TU_DA_EN}|non[- ]?tanned|(?:not|without|except|excluding|other than|no|free (?:of|from))(?: (?:been|yet|for|the|of|from|made of))? (?:(?:${TINH_TU_DA_EN} )?(?:${TRANG_THAI_BAO_QUAN_DA_EN} ){0,2}(?:${DONG_VAT_DA_EN} ){0,2}${DANH_TU_DA_EN}|${TINH_TU_DA_EN}|${DANH_TU_DA_EN}(?:, | )${TINH_TU_DA_EN})|(?:raw|un-?tanned) ?(?:or|\\/) ?(?:tanned|crust)|(?:tanned|crust) ?(?:or|\\/) ?(?:raw|un-?tanned|not(?![\\p{L}])))(?![\\p{L}])`,
  'u',
);
function moHoThuocDa(q) {
  const coSong = RE_DA_SONG_HANG.test(q);
  const coThuoc = RE_DA_THUOC_HANG.test(q);
  if (!coSong && !coThuoc) return true;
  if (coSong && coThuoc) return true;
  if (RE_CO_CHUA_THUOC.test(q) && RE_CO_DA_THUOC.test(q)) return true;
  return RE_MO_HO_THUOC_DA.test(q);
}
const MA_NHUA_CH39 = '(?:polyethylen(?:es?)?|polyetylen|polypropylen(?:es?)?|polystyren(?:es?)?|polyvinyl(?: clorua| axetat)?|polycarbonat(?:es?)?|polyeste(?:rs?)?|polyamid(?:es?)?|polyurethan(?:es?)?|polyaxetal|polyacetals?|acrylat(?:es?)?|acrylics?|epoxit|epox(?:y|ies)|lldpe|hdpe|ldpe|bopp|upvc|cpvc|pvc-u|pvc|gpps|hips|pmma|ptfe|pvdf|peek|pa66|pa6|pbt|pet|ppr|pps|pom|san|asa|abs|eps|cpp|tpu|eva|pe|pp|ps|pc|pa|pu)';
const RE_MA_NHUA_TOKEN = new RegExp(`(?<![\\p{L}\\d-])${MA_NHUA_CH39}(?![\\p{L}\\d-])`, 'gu');
const chuanMaNhua = (q) => q.replace(RE_MA_NHUA_TOKEN, 'nhuama');
const RE_NHUA_NGOAI_CH39 = /(?<![\p{L}])(?:cao su|rubber|silicone? rubber|nhựa (?:thông|đường|cây|tự nhiên|cánh kiến|hổ phách|bitum|than đá)|rosin|asphalt|bitumen)(?![\p{L}])/u;
const RE_TIEN_TO_CHAN_NGUYEN_SINH = /(?:(?<![\p{L}])(?:(?:đi |làm |sản xuất |chế tạo |gia công |ép |ép phun |đúc |đùn |thổi |cán )?từ(?: (?:hạt|bột|nhựa|hạt nhựa))?|bằng(?: nhựa)?|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng))?|trừ(?: (?:dạng|loại|các loại|hàng))?|không dùng|khai báo)|(?<![a-z-])(?:(?:made )?(?:from|of)|(?:not )?for|not|other than|except|excluding|without|whether or not|or)) $/u;
const RE_NGUYEN_SINH_NHUA_G = /(?<![\p{L}])(?:(?:hạt|bột|nhựa|plastic|polyme(?:r)?|resin|nhuama)(?: [^\s,;.:()]{1,20}){0,3}[, ]{1,2}(?:ở )?dạng nguyên sinh|(?:hạt|bột) nhựa(?: [^\s,;.:()]{1,18}){0,3} nguyên sinh|polyme(?:r)? (?:[^\s,;.:()]{1,18} ){0,2}nguyên sinh|nhuama nguyên sinh)(?![\p{L}])|(?<![a-z-])(?:(?:plastic|polymer|resin|nhuama)s?(?:, | )in primary forms?|primary[- ]form (?:plastic|polymer|resin|nhuama)s?)(?![a-z])/gu;
const RE_DAU_CAU_BTP_HOAC_TP_NHUA = /^(?:các loại |loại |bộ )?(?:ống|phụ kiện|tấm|phiến|màng|cuộn(?: màng)?|lá|băng|dải|miếng|nhãn|thanh|que|dây|lưới|túi|bao(?! \d)|chai|lọ|bình|can|hộp|thùng(?! \d)|khay|bồn|chậu|xô|rổ|giỏ|ghế|bàn|kệ|tủ|vỏ|nắp|cốc|ly|bát|đĩa|mũ|khóa|pallet|đồ chơi|dụng cụ|vật dụng|phụ tùng|van|gioăng|vòng đệm|bánh răng|con lăn|chi tiết|bộ phận|sản phẩm|linh kiện|thiết bị|máy)(?![\p{L}])/u;
const RE_CO_DANH_TU_BTP_HOAC_TP_TRUOC = /(?<![\p{L}])(?:ống|phụ kiện|tấm|phiến|màng|cuộn màng|lá|băng|dải|miếng|nhãn|thanh|que|túi|bao(?! \d)|chai|lọ|bình|hộp|thùng(?! \d)|khay|bồn|chậu|ghế|bàn|vỏ|nắp|pallet)(?: [^\s,;.:()]{1,18}){0,12} nguyên sinh(?![\p{L}])/u;
const RE_TIEN_TO_NHUA_THUONG_MAI = /(?<!(?<![\p{L}])(?:hạt|bột) )(?<![\p{L}])(?:nhựa|plastic|(?:chất|vật) liệu:?) $/u;
const RE_DANG_HAT_BOT_NGUYEN_SINH = /(?<!từ |đi từ |làm từ |sản xuất từ |chế tạo từ |gia công từ |ép từ |ép phun từ |đúc từ |đùn từ |thổi từ |cán từ |máy ép |máy tạo |máy đùn |máy nghiền |khuôn )(?<![\p{L}])(?:(?:hạt|bột) (?:nhựa|màu|phụ gia|masterbatch|compound|polyme(?:r)?)|dạng (?:nguyên sinh|hạt|bột|bột nhão|nhũ tương|huyền phù|phân tán)|ép hạt|tạo hạt|chuyển h[óo][áa] thành dạng nguyên sinh|in primary forms?|(?:resin|polymer|plastic|nhuama) (?:pellets?|granules?|powders?|flakes?))(?![\p{L}])/u;
const RE_NHUA_TAI_SINH_HAT = /(?<![\p{L}])(?:hạt nhựa[^,;.:]{0,30}tái sinh|nhựa tái sinh[^,;.:]{0,20}dạng hạt|tái chế thành hạt|ép hạt)(?![\p{L}])/u;
const RE_PHE_LIEU_NHUA_CORE = /(?<!từ |tái chế từ |thu được từ |sản xuất từ |chế tạo từ |làm từ |là |nguyên liệu là |máy nghiền |máy băm |máy ép |máy tái chế |không phải |chưa phải |trừ |hoặc |hay )(?<![\p{L}])(?:phế liệu (?:(?:khay|màng|ống|chai|lọ|tấm|hạt|lưới|bao bì|vỏ) )?(?:nhựa|plastic)|phế liệu (?:lưới đánh cá )?(?:nylon|nhuama)|(?:phế thải|mẩu vụn) (?:của )?(?:nhựa|plastic))(?![\p{L}])|(?<!từ |tái chế từ |thu được từ |sản xuất từ |là |from |recycled from |made from |not |other than |except |excluding |without |or )(?<![a-z-])(?:plastic|polymer|nylon|nhuama) (?:waste|scrap|parings)(?![a-z])/u;
const RE_TIEN_TO_CHAN_BTP = /(?:(?<![\p{L}])(?:sản xuất|chế tạo|làm|tạo|tạo màng|đùn|thổi|ép|đúc|cán|tráng|phủ|dán|dán lên|bọc|lót|ghép|in trên|in lên|cho|dùng cho|phụ gia cho|nguyên liệu cho|của|với|ép(?: (?:một mặt|hai mặt|lớp))? với|ghép với|cán với|(?:có |phủ |tráng |bọc |ép |cán |ghép )?lớp|vỏ|túi|thổi túi,|bao|chai|lọ|hộp|thùng|khay|máy|khuôn(?: đúc)?|dây chuyền|(?:làm )?từ|bằng|(?:không|chưa) (?:phải|thuộc)(?: là)?(?: (?:dạng|loại|các loại|hàng))?|trừ(?: (?:dạng|loại|các loại|hàng))?|hoặc|hay) |(?<![a-z-])(?:(?:not|non|without|except|excluding|other than|(?:made )?(?:from|of)|(?:machine )?for(?: making)?|or) |non-))$/u;
const DANH_TU_BTP_VI = '(?:tấm(?: trải sàn| phủ tường| phủ trần| ốp tường| ốp trần| lợp(?: lấy sáng)?| phẳng)?|phiến|màng(?: film| mỏng| bọc(?: thực phẩm)?| chống thấm| co| ghép| bảo vệ)?|cuộn màng|lá|băng(?: keo| dính)(?: điện)?|dải|miếng|nhãn|ống(?: cấp nước| thoát nước| dẫn(?: nước| khí)?| vòi| xoắn(?: ruột gà)?| ruột gà| mềm| cứng)?|phụ kiện (?:đường |ghép |ghép nối |nối )?ống|thanh(?: định hình)?)';
const RE_THANH_ONG_TAM_MANG_NHUA_G = new RegExp(
  `(?<![\\p{L}])(?:${DANH_TU_BTP_VI} (?:(?:ép phun|đúc|ép|đùn|làm) từ (?:hạt )?|(?:tự dính|phẳng tự dính|cứng|mềm|trong suốt|đặc|rỗng) )?(?:bằng )?(?:(?:nhựa|plastic)(?: nguyên sinh)?(?: nhuama)?(?: nguyên sinh)?|nhuama(?: nguyên sinh)?)|(?:nhựa|plastic)(?: nhuama)?(?: tự dính| nguyên sinh)? dạng (?:tấm|phiến|màng|lá|dải|ống|thanh|que))(?![\\p{L}])`
  + '|(?<![a-z-])(?:self[- ]adhesive (?:printed )?plastic (?:plates?|sheets?|films?|foils?|strips?|tapes?|labels?)|plastic (?:plates?|sheets?|films?|foils?|strips?|tapes?|tubes?|pipes?|hoses?|profiles?))(?![a-z])',
  'gu',
);
const RE_MUC_DICH_SAU_HAT_NHUA = /(?:(?:chuyên )?dùng(?: để| cho| trong)?|sử dụng(?: để| cho| trong)?|nguyên liệu(?: cho| để| sản xuất| làm)?|phụ gia(?: [^\s,;.:()]{1,15}){0,3} cho) [^.;:()]{1,90}/gu;
const RE_NEN_NGOAI_CH39_G = /(?<![\p{L}])(?:giấy|bìa|các tông|carton|vải(?: bạt| dệt| không dệt)?|sản phẩm (?:không )?dệt|bạt|gỗ|ván|bột gỗ|nhôm|thép|sắt|đồng|kim loại|cáp|dây điện|dây cáp|sợi thủy tinh|bê tông)(?![\p{L}])[^,;.:()]{0,65}/gu;
const RE_DONG_TU_PHU_NHUA = /(?<![\p{L}])(?:tráng|phủ|bọc|ép|cán|ghép|lót|có)(?: (?:một mặt|hai mặt|phủ|lớp|với|màng|tấm)){0,4} (?:nhựa|plastic|màng|tấm|nhuama)(?![\p{L}])/u;
const RE_MO_HO_DANG_NHUA_CO_BAN = new RegExp(
  RE_NHUA_NGOAI_CH39.source
  + '|(?<![\\p{L}])(?:dung môi hữu cơ|organic solvents?|giấy phức hợp|sản phẩm phức hợp)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:máy|thiết bị|khuôn|dây chuyền) (?:ép|đúc|đùn|thổi|cán|cắt|tạo|nghiền|băm|tái chế|sản xuất) (?:hạt |tấm |màng |ống |phế liệu )?(?:nhựa|plastic|nhuama)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:ở )?dạng nguyên sinh|nguyên sinh|(?:phế liệu|phế thải|mẩu vụn)(?: của)?(?: nhựa| plastic)?|(?:tấm|phiến|màng|lá|dải|ống|thanh)(?: (?:nhựa|plastic))?(?: nhuama)?) ?(?:hoặc|hay|\\/) ?(?:dạng )?(?:tấm|phiến|màng|lá|dải|ống|thanh|phế liệu|phế thải|mẩu vụn|(?:ở )?dạng nguyên sinh|nguyên sinh)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:có hoặc không|đã hoặc chưa) (?:ở )?dạng nguyên sinh(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:không|chưa) (?:phải|thuộc)(?: là)?|trừ)(?: (?:loại hàng|các loại|dạng|loại|hàng))? (?:(?:(?:hạt|bột) )?(?:(?:nhựa|plastic|nhuama) ){0,2}(?:(?:ở )?dạng nguyên sinh|nguyên sinh)|(?:tấm|phiến|màng|cuộn màng|băng(?: keo| dính)?|ống|thanh|(?:phế liệu|phế thải|mẩu vụn)(?: của)?)(?: (?:bằng )?(?:(?:nhựa|plastic)(?: nhuama)?|nhuama))?)(?![\\p{L}])'
  + '|(?<![a-z-])(?:whether(?: or not)? in primary forms?|(?:(?:in )?primary forms?|primary[- ]form (?:plastic|polymer|resin|nhuama)s?) ?(?:or|\\/) ?(?:(?:plastic )?(?:plates?|sheets?|films?|foils?|strips?|tapes?|tubes?|pipes?|hoses?|profiles?|waste|scrap|parings)|not(?![a-z]))|(?:plastic )?(?:plates?|sheets?|films?|foils?|strips?|tapes?|tubes?|pipes?|hoses?|profiles?|waste|scrap|parings) ?(?:or|\\/) ?(?:(?:in )?primary forms?|primary[- ]form (?:plastic|polymer|resin|nhuama)s?|(?:plastic )?(?:waste|scrap|parings|plates?|sheets?|films?|foils?|strips?|tapes?|tubes?|pipes?|hoses?|profiles?))|(?:not|without|except|excluding|other than)(?: [a-z]+){0,2} (?:[a-z-]{2,20} )?(?:primary[- ]form (?:plastic|polymer|resin|nhuama)s?|in primary forms?|plastic (?:waste|scrap|parings|plates?|sheets?|films?|foils?|strips?|tapes?|tubes?|pipes?|hoses?|profiles?)))(?![a-z])',
  'u',
);
const RE_KHAI_BAO_TRANH_CHAP_NHUA = /(?<![\p{L}])khai báo[^;]{0,80}(?:nguyên sinh|phế liệu|tấm nhựa|màng nhựa|ống nhựa)[^;]{0,120}(?:kết quả (?:phân tích|giám định)|thực tế)/u;
const RE_NHANH_NHUA_39 = /nguyên sinh|primary|phế liệu|phế thải|mẩu vụn|waste|scrap|paring|nhựa|plastic|poly|pvc|bopp|hdpe|ldpe|lldpe|upvc|cpvc|pmma|ptfe|pvdf|peek|acrylic|acrylat|epoxy|epoxit|\b(?:pe|pp|ps|abs|pet|pc|pa|pu|ppr|eva)\b/;
const RE_NHANH_CACH_DIEN = /cách điện|tráng men|insulat|enamel/;
function khopBtpNhuaMa(qm) {
  const qSach = qm.replace(RE_MUC_DICH_SAU_HAT_NHUA, ' ');
  for (const m of qSach.matchAll(RE_THANH_ONG_TAM_MANG_NHUA_G)) {
    const pre = qSach.slice(Math.max(0, m.index - 32), m.index);
    if (!RE_TIEN_TO_CHAN_BTP.test(pre)) return true;
  }
  return false;
}
function khopNguyenSinhMa(qm) {
  if (RE_DAU_CAU_BTP_HOAC_TP_NHUA.test(qm) || RE_CO_DANH_TU_BTP_HOAC_TP_TRUOC.test(qm)) return false;
  let coMoRong = false;
  for (const m of qm.matchAll(RE_NGUYEN_SINH_NHUA_G)) {
    const pre = qm.slice(Math.max(0, m.index - 32), m.index);
    if (RE_TIEN_TO_CHAN_NGUYEN_SINH.test(pre)) continue;
    if (m[0] !== 'nhuama nguyên sinh') return true;
    if (RE_TIEN_TO_NHUA_THUONG_MAI.test(pre)) continue;
    coMoRong = true;
  }
  return coMoRong && !khopBtpNhuaMa(qm);
}
function khopPheLieuMa(qm) {
  if (RE_DANG_HAT_BOT_NGUYEN_SINH.test(qm) || RE_NHUA_TAI_SINH_HAT.test(qm)) return false;
  return RE_PHE_LIEU_NHUA_CORE.test(qm);
}
function khopThanhOngTamMangMa(qm) {
  if (RE_DANG_HAT_BOT_NGUYEN_SINH.test(qm) || RE_NHUA_TAI_SINH_HAT.test(qm)) return false;
  return khopBtpNhuaMa(qm);
}
const HANG_NGUYEN_SINH_NHUA = { test(q) { return RE_NHANH_NHUA_39.test(q) && khopNguyenSinhMa(chuanMaNhua(q)); } };
const HANG_PHE_LIEU_NHUA = { test(q) { return RE_NHANH_NHUA_39.test(q) && khopPheLieuMa(chuanMaNhua(q)); } };
const HANG_THANH_ONG_TAM_MANG_NHUA = { test(q) { return RE_NHANH_NHUA_39.test(q) && khopThanhOngTamMangMa(chuanMaNhua(q)); } };
function laNenNgoaiPhuNhua(qm) {
  for (const m of qm.matchAll(RE_NEN_NGOAI_CH39_G)) {
    if (RE_DONG_TU_PHU_NHUA.test(m[0])) return true;
  }
  return false;
}
function moHoDangNhuaCh39(q) {
  if (!RE_NHANH_NHUA_39.test(q)) return true;
  const qm = chuanMaNhua(q);
  const n1 = khopNguyenSinhMa(qm);
  const n2 = khopPheLieuMa(qm);
  const n3 = khopThanhOngTamMangMa(qm);
  const dem = (n1 ? 1 : 0) + (n2 ? 1 : 0) + (n3 ? 1 : 0);
  if (dem !== 1) return true;
  if (RE_KHAI_BAO_TRANH_CHAP_NHUA.test(qm) || laNenNgoaiPhuNhua(qm)) return true;
  return RE_MO_HO_DANG_NHUA_CO_BAN.test(qm);
}
const LOOKBEHIND_PHU_KIEN_CAP = '(?<!kẹp |kẹp giữ |đầu nối |đầu nối cho |giá đỡ |máng |khay |ống |ống luồn |vỏ |hộp |tủ |máy |thiết bị |khuôn |sản xuất |dùng cho |lắp cho |của |trừ |không phải |chưa phải |hoặc |hay )';
const RE_CUM_CHUA_CACH_DIEN_G = new RegExp(
  LOOKBEHIND_PHU_KIEN_CAP
  + '(?<![\\p{L}])(?:dây (?:bện(?: tao)?|cáp|tết|đồng|nhôm|thép|sắt|kim loại)|cáp (?:bện|đồng|nhôm|thép|sắt|kim loại)|thừng cáp)([^,;.:()]{0,55}?)(?<!hoặc |hay |\\/|\\/ )(?:chưa|không)(?: (?:hề|được|có|bọc|phủ|tráng|lớp|vỏ)){0,4} cách điện(?![\\p{L}])',
  'gu',
);
const RE_CUM_CHUA_CACH_DIEN_EN = /(?<!or |\/|\/ |not |without |except |excluding |other than )(?<![a-z-])(?:un-?insulated|non[- ]?insulated) (?:stranded )?(?:(?:copper|alumini?um|steel|iron|metal) ){0,2}(?:wires?|cables?|conductors?|ropes?)(?![a-z])/;
const RE_TU_CHAN_GIUA_CAP = /(?<![\p{L}])(?:không|chưa|trừ|trần|cho|trên|vào|qua|tủ|cột|cọc|thanh cái|đầu cốt|máy|thiết bị)(?![\p{L}])/u;
const RE_TU_CHAN_MUC_DICH_CAP = /(?<![\p{L}])(?:cho|trên|vào|qua|tủ|cột|cọc|thanh cái|đầu cốt|máy|thiết bị)(?![\p{L}])/u;
const RE_CUM_CO_CACH_DIEN_G = new RegExp(
  LOOKBEHIND_PHU_KIEN_CAP
  + '(?<![\\p{L}])(?:dây (?:điện(?: từ)?|cáp(?: điện)?|dẫn(?: điện)?|đồng|nhôm)|cáp (?:điện(?: lực)?|đồng trục|dẫn điện|tín hiệu|mạng|sạc))([^,;.:()]{0,80}?)(?<!chưa |không |hoặc |hay |\\/|\\/ )(?:có (?:lớp (?:điện môi )?)?cách điện|(?:đã |được |đã được )(?:(?:bọc|tráng men|mạ)(?: (?:lớp|vỏ|nhựa|plastic))? )?cách điện|(?:bọc|tráng men|mạ)(?: (?:lớp|vỏ|nhựa|plastic)(?: [^\\s,;.:()]{1,12})?)? cách điện|cách điện bằng (?:nhựa|plastic|cao su|xlpe|pvc|pe))(?![\\p{L}])',
  'gu',
);
const RE_TRANG_MEN_DAY = new RegExp(`${LOOKBEHIND_PHU_KIEN_CAP}(?<![\\p{L}])dây (?:đồng|nhôm)(?: tròn| dẹt)? tráng men(?: cách điện| chịu nhiệt)?(?![\\p{L}])`, 'u');
const RE_CUM_CO_CACH_DIEN_EN = /(?<!un-?|non[- ]?|not |not a |not an |no |free of |free from |without |except |excluding |other than |or |\/|\/ )(?<![a-z-])(?:insulated|enamel(?:led|ed)) (?:(?:electric(?:al)?|copper|alumini?um|winding|coaxial|power|signal) ){0,2}(?:wires?|cables?|conductors?)(?![a-z])/;
const HANG_CHUA_CACH_DIEN = {
  test(q) {
    if (!RE_NHANH_CACH_DIEN.test(q)) return false;
    if (RE_CUM_CHUA_CACH_DIEN_EN.test(q)) return true;
    for (const m of q.matchAll(RE_CUM_CHUA_CACH_DIEN_G)) {
      if (!RE_TU_CHAN_MUC_DICH_CAP.test(m[1])) return true;
    }
    return false;
  },
};
const HANG_CO_CACH_DIEN = {
  test(q) {
    if (!RE_NHANH_CACH_DIEN.test(q)) return false;
    if (RE_TRANG_MEN_DAY.test(q) || RE_CUM_CO_CACH_DIEN_EN.test(q)) return true;
    for (const m of q.matchAll(RE_CUM_CO_CACH_DIEN_G)) {
      if (!RE_TU_CHAN_GIUA_CAP.test(m[1])) return true;
    }
    return false;
  },
};
const RE_VAT_CACH_DIEN_NGOAI_DAY_G = /(?<![\p{L}])(?:vecni|sơn|dầu|mỡ|keo|giấy|bìa|vải|băng keo|băng dính|ống luồn|ống dẫn dây|ống gen|ống co nhiệt|găng tay|ủng(?! hộ(?![\p{L}]))|giày|thảm|sào|sứ|thủy tinh|vật cách điện|phụ kiện cách điện|cầu dao|máy biến áp|máy|thiết bị|khuôn|dây chuyền|kẹp(?: giữ)?|đầu nối|giá đỡ|máng|khay)(?![\p{L}])[^,;.:()]{0,36}/gu;
const RE_DUOI_CACH_DIEN = /(?<![\p{L}])(?:cách điện|tráng men)(?![\p{L}])/u;
const RE_MO_HO_CACH_DIEN_DAY_CAP = new RegExp(
  '(?<!bằng |bọc |lớp |vỏ )(?<![\\p{L}])(?:vecni|sơn|keo|hợp chất) cách điện(?![\\p{L}])'
  + '|^(?:nhựa|plastic) cách điện(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:dùng (?:để )?sản xuất|nguyên liệu sản xuất) dây(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:điện áp|điện trở|thử nghiệm) cách điện(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:(?:đã|chưa|có) ?(?:hoặc|hay|\\/) ?(?:chưa|đã|không)(?: (?:hề|được|có|bọc|phủ|tráng|lớp|vỏ)){0,3} cách điện|(?:đã |có |bọc |vỏ bọc |lớp |tráng men ){0,2}cách điện ?(?:hoặc|hay|\\/) ?(?:chưa|không)(?:(?: (?:hề|được|có|bọc|lớp|vỏ)){0,3} cách điện)?(?![\\p{L}])|(?:chưa|không)(?: (?:hề|được|có|bọc|phủ|tráng|lớp|vỏ)){0,3} cách điện ?(?:hoặc|hay|\\/) ?(?:đã |có |bọc |vỏ bọc |lớp |tráng men ){0,2}(?:cách điện)?(?![\\p{L}]))'
  + '|(?<![\\p{L}])(?:(?:không|chưa) (?:phải|thuộc)(?: là)?|trừ)(?: (?:loại hàng|các loại|dạng|loại|hàng))?(?: (?:dây|cáp)(?: [^,;.:()]{0,25})?)? (?:đã |chưa |không |có )?(?:được |bọc |vỏ bọc |lớp |tráng men )?(?:cách điện|tráng men)(?![\\p{L}])'
  + '|(?<![a-z-])(?:whether(?: or not)? (?:un-?|non[- ]?)?insulated|(?:insulated|un-?insulated|non[- ]?insulated|enamel(?:led|ed)|bare)(?: [a-z-]+){0,3} ?(?:or|\\/) ?(?:un-?insulated|non[- ]?insulated|insulated|enamel(?:led|ed)|bare|not(?![a-z]))|(?:not|no|free (?:of|from)|without|except|excluding|other than)(?: [a-z]+){0,2} (?:(?:un-?|non[- ]?)?insulated|enamel(?:led|ed)) (?:[a-z-]+ ){0,2}(?:wires?|cables?|conductors?|ropes?))(?![a-z])',
  'u',
);
function laVatCachDienNgoaiDay(q) {
  for (const m of q.matchAll(RE_VAT_CACH_DIEN_NGOAI_DAY_G)) {
    if (RE_DUOI_CACH_DIEN.test(m[0])) return true;
  }
  return false;
}
function moHoCachDienDayCap(q) {
  if (!RE_NHANH_CACH_DIEN.test(q)) return true;
  const coChua = HANG_CHUA_CACH_DIEN.test(q);
  const coDa = HANG_CO_CACH_DIEN.test(q);
  if (!coChua && !coDa) return true;
  if (coChua && coDa) return true;
  if (laVatCachDienNgoaiDay(q)) return true;
  return RE_MO_HO_CACH_DIEN_DAY_CAP.test(q);
}
const TRUC_TRANG_THAI = [
  {
    ten: 'CACH_CAN', cauHoi: 'Hàng được cán nóng hay cán nguội (ép nguội)?',
    trangThai: {
      CAN_NONG: { nhan: 'cán nóng', luat: /cán nóng/, hang: /cán nóng|hot[ -]?rolled/ },
      CAN_NGUOI: { nhan: 'cán nguội', luat: /cán nguội|ép nguội/, hang: /cán nguội|ép nguội|cold[ -]?rolled/ },
    },
  },
  {
    ten: 'PHU_MA', cauHoi: 'Hàng đã được dát phủ, mạ hoặc tráng chưa?',
    trangThai: {
      // Chỉ nhận công thức của sản phẩm kim loại cán phẳng: "chưa dát phủ, mạ hoặc tráng" / "đã dát phủ (clad), phủ, mạ hoặc tráng".
      // Giấy, kính, vải dùng chữ "tráng", "phủ" trong danh sách nhiều cách gia công thay thế nhau nên không phải ràng buộc.
      CHUA_PHU_MA: { nhan: 'chưa phủ, mạ hoặc tráng', luat: /chưa (?:được )?dát phủ/, hang: /chưa (?:được )?(?:dát |sơn )?(?:phủ|mạ|tráng)|không (?:phủ|mạ|tráng)\b/ },
      DA_PHU_MA: { nhan: 'đã phủ, mạ hoặc tráng', luat: /đã (?:được )?dát phủ/, hang: /(?:mạ|tráng) (?:kẽm|thiếc|crom|crôm|nhôm|hợp kim|điện|niken|đồng)|phủ (?:sơn|màu|plastic|nhựa)|đã (?:được )?(?:phủ|mạ|tráng)|galvani[sz]ed/ },
    },
  },
  {
    // Thép: không hợp kim, hợp kim, không gỉ. "mạ hợp kim nhôm kẽm" là lớp mạ chứ không phải thép hợp kim nên không khớp.
    // CHỈ HỎI, KHÔNG BÁC: hợp kim hay không là kết quả phân tích thành phần, người khai hay ghi sai (đo 13/12: thông báo
    // 5642/TB-TCHQ khai "thép hợp kim" SS400, Hải quan xếp 72.16 thép không hợp kim). Lời khai ở trục này không đủ để loại nhóm.
    ten: 'LOAI_THEP', chiHoi: true, cauHoi: 'Thép là thép không hợp kim, thép hợp kim hay thép không gỉ (theo kết quả phân tích thành phần)?',
    trangThai: {
      KHONG_HOP_KIM: { nhan: 'thép không hợp kim', luat: /thép không hợp kim|hoặc không hợp kim/, hang: /không hợp kim|non[ -]?alloy/ },
      HOP_KIM: { nhan: 'thép hợp kim', luat: /thép hợp kim/, hang: /thép (?:cuộn |tấm |lá )?hợp kim|(?<!non[ -]?)alloy steel/ },
      KHONG_GI: { nhan: 'thép không gỉ', luat: /thép không gỉ/, hang: /thép không gỉ|\binox\b|stainless steel/ },
    },
  },
  {
    // Dạng sản phẩm thép mà Chương 72 dùng để chia nhóm.
    // CHỈ HỎI, KHÔNG BÁC: "cán phẳng", "thanh và que" là định nghĩa pháp lý theo kích thước ở Chú giải 1 Chương 72, không phải
    // lời tả. Đo 13/12: thông báo 857 và 858/TB-TCHQ khai "thép hợp kim cán phẳng", Hải quan xếp 72.28 (thanh và que khác).
    ten: 'DANG_THEP', chiHoi: true, cauHoi: 'Thép ở dạng cán phẳng, thanh và que, dây, dạng góc khuôn hình, bán thành phẩm, hay phế liệu?',
    trangThai: {
      CAN_PHANG: { nhan: 'cán phẳng', luat: /cán phẳng/, hang: /cán phẳng|flat[ -]?rolled/ },
      THANH_QUE: { nhan: 'thanh và que', luat: /thanh và que/, hang: /dạng thanh|thanh và que|thép thanh|\bsteel bars?\b/ },
      DAY: { nhan: 'dây', luat: /^dây (?:của |thép )|dây thép hợp kim/, hang: /dây thép|steel wire\b/ },
      GOC_KHUON_HINH: { nhan: 'dạng góc, khuôn, hình', luat: /dạng góc|góc, khuôn/, hang: /thép góc|thép hình|dạng góc|dạng hình chữ/ },
      BAN_THANH_PHAM: { nhan: 'bán thành phẩm hoặc dạng thô', luat: /bán thành phẩm|thỏi đúc|dạng thô/, hang: /phôi thép|bán thành phẩm|\bbillets?\b|\bslabs?\b/ },
      PHE_LIEU: { nhan: 'phế liệu', luat: /phế liệu|mảnh vụn/, hang: /phế liệu|\bscrap\b/ },
    },
  },
  {
    ten: 'KIEU_DET', cauHoi: 'Vải là dệt thoi, dệt kim (hoặc móc), hay không dệt?',
    trangThai: {
      DET_THOI: {
        nhan: 'dệt thoi',
        luat: /dệt thoi/,
        luatBo: /không bao gồm [^;]{0,30}dệt thoi|trừ (?:loại |các loại )?(?:vải )?dệt thoi/u,
        hang: /dệt thoi|(?<!non[ -]?)\bwoven\b/,
      },
      DET_KIM: {
        nhan: 'dệt kim hoặc móc',
        luat: /(?<!máy )(?:dệt kim|dệt móc)|bằng vải móc/u,
        luatBo: /không (?:được )?(?:làm từ )?dệt kim|trừ (?:loại |các loại )?(?:vải )?dệt kim|không bao gồm [^;]{0,30}dệt kim|^máy dệt kim/u,
        hang: /(?<!không |máy )dệt kim(?: (?:hoặc|hay) móc)?|(?<!không )bằng vải móc|(?<!non[- ]?)(?:knitted|crocheted)|đan dọc|đan ngang/u,
      },
      KHONG_DET: {
        nhan: 'không dệt',
        luat: /không dệt(?! (?:kim|móc))/,
        luatBo: /^máy /u,
        hang: /không dệt(?! (?:kim|móc))|non[ -]?woven/,
      },
    },
  },
  {
    ten: 'BAO_QUAN', cauHoi: 'Hàng ở dạng tươi hoặc ướp lạnh, đông lạnh, hay đã làm khô?',
    trangThai: {
      DONG_LANH: { nhan: 'đông lạnh', luat: /đông lạnh/, hang: /đông lạnh|frozen/ },
      TUOI_UOP_LANH: { nhan: 'tươi hoặc ướp lạnh', luat: /\btươi\b|ướp lạnh/, hang: /ướp lạnh|chilled/ },
    },
  },
  {
    // Đóng gói bán lẻ cho đúng 15 nhóm sợi (50.04–50.05, 51.06–51.09, 52.05–52.07, 54.02–54.03, 54.06, 55.09–55.11).
    // Không gán cho 50.06 (vế sau là "ruột con tằm"), 51.10/52.04/54.01/55.08 ("đã hoặc chưa"), hay Chương 30–38.
    ten: 'DONG_GOI_BAN_LE', cauHoi: 'Sợi đã được đóng gói để bán lẻ hay chưa đóng gói để bán lẻ?',
    trangThai: {
      CHUA_DONG_GOI_BAN_LE: { nhan: 'chưa đóng gói để bán lẻ', luat: /^sợi [^;]{0,120}?chưa đóng gói để bán lẻ/, hang: /(?<!hoặc |hay |\/|\/ )chưa (?:được )?đóng gói (?:để )?bán lẻ|(?<!hoặc |hay |\/|\/ )không (?:được )?đóng gói (?:để )?bán lẻ/ },
      DA_DONG_GOI_BAN_LE: { nhan: 'đã đóng gói để bán lẻ', luat: /^sợi [^;]{0,120}?đã đóng gói để bán lẻ/, luatBo: /chưa đóng gói/, hang: /(?<!chưa |không |hoặc |hay |\/|\/ )đã (?:được )?đóng gói (?:để )?bán lẻ/ },
    },
    moHo: /(?:đã|chưa) ?(?:được )?(?:đóng gói ?)?(?:hoặc|hay|\/) ?(?:chưa|đã) ?(?:được )?đóng gói (?:để )?bán lẻ|(?:đã|chưa) (?:được )?đóng gói (?:để )?bán lẻ ?(?:hoặc|hay|\/) ?(?:chưa|đã)(?: (?:được )?(?:đóng gói(?: (?:để )?bán lẻ)?|bán lẻ))?(?![\p{L}])|(?:không|chưa) (?:phải|thuộc)(?: (?:dạng|loại|các loại|hàng))? đã (?:được )?đóng gói (?:để )?bán lẻ|(?<![\p{L}])trừ(?: (?:dạng|loại|các loại|hàng))? đã (?:được )?đóng gói (?:để )?bán lẻ/u,
  },
  {
    // Trạng thái chải xơ cho đúng 9 nhóm xơ Chương 51, 52, 55 (51.01–51.02, 51.05, 52.01, 52.03, 55.03–55.04, 55.06–55.07).
    // Không gán cho nhóm sợi (51.06–51.08) hay vải (51.11–51.12); chấp nhận lỗi chính tả "hoăc" của 55.06 trong biểu thuế gốc.
    // Chú ý pháp lý HS (Chú giải 52.03, 2450/230/TB-TCHQ): "chưa/không chải kỹ" hay "uncombed" đứng một mình là hàng đã chải thô
    // (chỉ chưa chải kỹ -> 52.03/51.05), nên CHUA_CHAI chỉ khớp khi phủ định chải thô / carded.
    ten: 'CHAI_XO', cauHoi: 'Xơ hoặc lông đã chải thô, chải kỹ hay chưa chải thô, chưa chải kỹ?',
    trangThai: {
      CHUA_CHAI: {
        nhan: 'chưa chải thô hoặc chải kỹ',
        luat: /chưa chải thô(?:,| hoặc) (?:chưa )?chải k[ỹĩ]/,
        hang: /(?<!hoặc |hay |\/|\/ )(?:chưa|không) (?:được |qua |hề |từng |bị |qua công đoạn )?chải thô|(?<!or |\/|\/ )(?<![-\p{L}(])(?:(?:not|neither) (?:been |yet )?\(?carded|(?:un|non)[- ]?carded)(?![\p{L}])/u,
      },
      DA_CHAI: {
        nhan: 'đã chải thô hoặc chải kỹ',
        luat: /(?:đã )?chải thô(?: hoặc chải k[ỹĩ]|, chải k[ỹĩ] ho[ặă]c)/,
        luatBo: /chưa chải/,
        hang: /(?<!chưa |không |hoặc |hay |\/|\/ )đã (?:được |qua |qua công đoạn )?chải (?:thô|k[ỹĩ])|(?<!đã |đã được |đã qua |chưa |không |chưa qua |không qua |chưa được |không được |chưa hề |không hề |chưa từng |không từng |chưa bị |không bị |chưa chải thô, |không chải thô, |hoặc |hay |\/|\/ |máy |lược |kim |trục |răng |công đoạn |thiết bị )chải (?:thô|k[ỹĩ])|(?<!not |not been |not yet |neither |nor |or |un |non |semi |not carded, |non-carded, |uncarded, |\/|\/ )(?<![-\p{L}(])(?:carded|combed)(?![\p{L}])/u,
      },
    },
    moHo: /(?:đã ?(?:được |qua )?(?:chải (?:thô|k[ỹĩ]) ?)?(?:hoặc|hay|\/) ?(?:chưa|không)|(?:chưa|không) ?(?:được |qua )?(?:chải (?:thô|k[ỹĩ]) ?)?(?:hoặc|hay|\/) ?đã) ?(?:được |qua )?chải (?:thô|k[ỹĩ])|(?<!chưa |không |chưa qua |không qua |chưa được |không được |chưa hề |không hề |chưa từng |không từng |chưa bị |không bị |công đoạn )(?:đã (?:được |qua )?)?chải (?:thô|k[ỹĩ]) ?(?:hoặc|hay|\/) ?(?:chưa|không)(?: (?:được |qua )?chải(?: (?:thô|k[ỹĩ]))?)?(?![\p{L}])|(?:chưa|không) (?:được |qua |hề |từng |bị |qua công đoạn )?chải (?:thô|k[ỹĩ]) ?(?:hoặc|hay|\/) ?đã(?: (?:được |qua )?chải(?: (?:thô|k[ỹĩ]))?)?(?![\p{L}])|(?:chưa|không) (?:được |qua |hề |từng |bị |qua công đoạn )?chải thô ?(?:hoặc|hay|\/) ?(?:đã (?:được |qua )?)?chải thô|(?:chưa|không) (?:được |qua |hề |từng |bị |qua công đoạn )?chải k[ỹĩ] ?(?:hoặc|hay|\/) ?(?:đã (?:được |qua )?)?chải k[ỹĩ]|(?:không|chưa) (?:phải|thuộc)(?: (?:dạng|loại|các loại|hàng|xơ))? (?:đã |chưa |không )?(?:được |qua |qua công đoạn )?chải (?:thô|k[ỹĩ])|(?<![\p{L}])trừ(?: (?:dạng|loại|các loại|hàng|xơ))? (?:đã |chưa |không )?(?:được |qua |qua công đoạn )?chải (?:thô|k[ỹĩ])|(?<!not |non |un )(?<![-\p{L}])(?:carded|combed) ?(?:or|\/) ?(?:(?:not|non)[- ]?(?:carded|combed)|not(?![\p{L}])|un-?(?:carded|combed))(?![\p{L}])|(?<![\p{L}])(?:(?:un|non)[- ]?(?:carded|combed) ?(?:or|\/) ?(?:carded|combed)|not (?:been |yet )?carded ?(?:or|\/) ?carded|not (?:been |yet )?combed ?(?:or|\/) ?combed)(?![\p{L}])|(?<![\p{L}])(?:semi[- ]?(?:carded|combed)|whether (?:or not )?(?:carded|combed)|(?:except|other than) (?:carded|combed))(?![\p{L}])/u,
  },
  {
    // Ống không nối (73.04) vs ống có mối hàn (73.05/73.06). Chỉ 73.04 mang chữ luật "không nối"; 73.05/73.06 chỉ nêu "hàn"
    // trong ngoặc ví dụ nên giữ không ràng. Không gán "ống đúc" trần (tránh gang đúc 73.03); chặn phụ kiện hàn 73.07 và máy/que/dây hàn.
    ten: 'MOI_NOI_ONG', cauHoi: 'Ống hoặc thanh hình rỗng bằng sắt hoặc thép là loại không nối hay có mối hàn?',
    trangThai: {
      KHONG_NOI: {
        nhan: 'không nối',
        luat: /không nối/,
        hang: /(?<![\p{L}])(?:ống(?: (?:bằng )?(?:sắt|thép)(?: (?:không gỉ|hợp kim|không hợp kim|cacbon|carbon))?)?|thép ống(?: (?:không gỉ|hợp kim|không hợp kim|cacbon|carbon))?) (?:không (?:có )?(?:mối )?nối|không hàn ?- ?nối|liền mạch)(?![\p{L}])|(?<![-\p{L}])seamless (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?(?![\p{L}])/u,
      },
      CO_MOI_NOI: {
        nhan: 'có mối hàn',
        luat: /(?!)/,
        hang: /(?<!phụ kiện |phụ kiện cho |phụ kiện hàn |đầu nối |khớp nối |mặt bích |mặt bích cho |máy |máy hàn |que |que hàn |dây |dây hàn )(?<![\p{L}])(?:ống (?:bằng )?(?:sắt|thép)(?: (?:không gỉ|hợp kim|không hợp kim|cacbon|carbon))? (?:(?:đã |được |đã được )?hàn(?!(?: đối đầu| phụ kiện| mặt bích| đầu nối| quốc| kín| bịt| bít)(?![\p{L}]))|(?:có mối|nối) hàn)|ống (?:(?:đã |được |đã được )?hàn (?:thẳng|dọc|xoắn|điện trở|kháng điện|hồ quang|chìm|theo chiều dọc)|(?:có mối|nối) hàn))(?![\p{L}])|(?<!không |chưa )(?<![\p{L}])(?:đã |được |đã được )hàn (?:dọc theo chiều dài|(?:chìm |kháng điện )?theo chiều dọc)(?![\p{L}])|(?<!un-?|non[- ]?|not )(?<![-\p{L}])welded (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?(?![\p{L}]| (?:fitting|elbow|flange|tee|reducer|cap|coupling)s?(?![\p{L}]))|(?<!un-?|non[- ]?|not )(?<![\p{L}\d-])(?:erw (?:(?:stainless |alloy |carbon )?steel )?(?:pipe|tube)s?(?![\p{L}])|(?:lsaw|ssaw)(?![\p{L}\d]))/u,
      },
    },
    moHo: moHoMoiNoiOng,
  },
  {
    // Sợi filament Chương 54 (54.01–54.03, 54.06–54.08) vs xơ staple Chương 55 (55.03–55.04, 55.06–55.16).
    // Loại trừ 54.04/54.05 (monofilament/dải), 55.01/55.02 (tô filament), 55.05 (phế liệu). Vế "pha ... sợi filament" bị loại bởi luatBo.
    // Mô tả nhắc cả filament lẫn staple/xơ ngắn (vải pha, kết quả giám định lệch khai báo) là mơ hồ, không bác.
    ten: 'FILAMENT_HAY_STAPLE', cauHoi: 'Sản phẩm được làm từ sợi filament (sợi liên tục) hay xơ staple (xơ ngắn)?',
    khongRang: /(?:có hoặc không|đã hoặc chưa)[^,;]{0,30}(?:filament|staple)/,
    trangThai: {
      SOI_FILAMENT: {
        nhan: 'sợi filament',
        luat: /sợi filament/,
        luatBo: /pha [^;]{0,60}sợi filament|trừ [^;]{0,40}sợi filament|không (?:phải|từ|làm từ) [^;]{0,30}sợi filament/,
        hang: /(?<![\p{L}])(?:sợi (?:đơn |xe |đàn hồi )?(?:từ )?filament|filament (?:polyester |polyeste |polyamide |polyamid |nylon |visco(?:se)? |rayon |acetate |axetat |nhân tạo |tổng hợp |tái tạo )?yarns?)(?![\p{L}])/u,
      },
      XO_STAPLE: {
        nhan: 'xơ staple',
        luat: /xơ staple/,
        luatBo: /pha [^;]{0,60}xơ staple|trừ [^;]{0,40}xơ staple|không (?:phải|từ|làm từ) [^;]{0,30}xơ staple/,
        hang: /(?<![\p{L}])(?:(?:xơ|sợi) (?:ngắn )?staple|staple (?:fib(?:er|re)s?|yarns?))(?![\p{L}])/u,
      },
    },
    moHo: moHoFilamentStaple,
  },
  {
    // Nguồn gốc xơ sợi nhân tạo Chương 54–55: 11 nhóm tổng hợp (54.02, 54.04, 54.07, 55.01, 55.03, 55.06, 55.09, 55.12–55.15)
    // vs 8 nhóm tái tạo (54.03, 54.05, 54.08, 55.02, 55.04, 55.07, 55.10, 55.16). Giữ không ràng cho 5 nhóm "nhân tạo"
    // (54.01, 54.06, 55.05, 55.08, 55.11) và mọi nhóm ngoài Ch.54–55. Nối danh sách polyme theo Chú giải 1 Chương 54 (#3346).
    //
    // Căn cứ pháp lý nguyên văn — Chú giải 1 Chương 54 (data/chu-giai-chuong.json, data/luat-goc/chuong.jsonl#chuong:54:cg:1):
    //   1. Trong toàn bộ Danh mục, thuật ngữ “sợi nhân tạo” có nghĩa là những loại sợi staple và sợi filament bằng polyme hữu cơ
    //      được sản xuất từ một trong hai quá trình sản xuất sau:
    //   (a) Bằng quá trình polyme hoá các monome hữu cơ để sản xuất polyme như polyamit, polyeste, polyolefin hoặc polyurethan,
    //       hoặc quá trình biến đổi hoá học để sản xuất polyme (ví dụ, poly (vinyl alcohol) được điều chế bởi quá trình thủy phân
    //       poly (axetat vinyl)); hoặc
    //   (b) Bằng quá trình xử lý hoá học hoặc phân hủy các polyme hữu cơ tự nhiên (như, xenlulo) để sản xuất polyme như cupram
    //       rayon (cupro) hoặc viscose rayon, hoặc quá trình biến đổi hoá học các polyme hữu cơ tự nhiên (ví dụ, xenlulo, casein
    //       và các protein khác, hoặc axit alginic), để sản xuất polyme như axetat xenlulo hoặc alginat.
    //   Các thuật ngữ “tổng hợp” và “tái tạo”, liên quan đến các loại sợi, có nghĩa: tổng hợp: các loại xơ, sợi như định nghĩa ở (a);
    //   tái tạo: các loại xơ, sợi như định nghĩa ở (b). Dải và các dạng tương tự thuộc nhóm 54.04 hoặc 54.05 không được coi là xơ nhân tạo.
    //   Các khái niệm “nhân tạo (man-made)”, “tổng hợp (synthetic)” và “tái tạo (artificial)” sẽ có cùng nghĩa như nhau khi sử dụng
    //   trong lĩnh vực “nguyên liệu dệt”.
    ten: 'NGUON_XO_NHAN_TAO', cauHoi: 'Xơ sợi nhân tạo của sản phẩm thuộc loại nào (tổng hợp, tái tạo)?',
    khongRang: /(?:có hoặc không|đã hoặc chưa)[^,;]{0,30}(?:tổng hợp|tái tạo)|tổng hợp hoặc tái tạo|tái tạo hoặc tổng hợp/,
    trangThai: {
      XO_TONG_HOP: {
        nhan: 'xơ sợi tổng hợp',
        luat: new RegExp(`${CUM_LUAT_XO_NHAN_TAO} tổng hợp`, 'u'),
        luatBo: new RegExp(`(?:pha [^;]{0,60}|trừ [^;]{0,40}|không (?:phải|từ|làm từ) [^;]{0,30})${CUM_LUAT_XO_NHAN_TAO} tổng hợp`, 'u'),
        hang: HANG_XO_TONG_HOP,
      },
      XO_TAI_TAO: {
        nhan: 'xơ sợi tái tạo',
        luat: new RegExp(`${CUM_LUAT_XO_NHAN_TAO} tái tạo`, 'u'),
        luatBo: new RegExp(`(?:pha [^;]{0,60}|trừ [^;]{0,40}|không (?:phải|từ|làm từ) [^;]{0,30})${CUM_LUAT_XO_NHAN_TAO} tái tạo`, 'u'),
        hang: HANG_XO_TAI_TAO,
      },
    },
    moHo: moHoNguonXoNhanTao,
  },
  {
    // Đóng gói theo liều lượng / bán lẻ cho đúng 2 nhóm thuốc Chương 30 (30.03 vs 30.04).
    // Không gán cho 30.05 (bông băng gạc), 30.06, 32.12, 38.08 hay các nhóm sợi (DONG_GOI_BAN_LE).
    // Luật De Morgan: CHUA_CHIA_LIEU_BAN_LE chỉ khớp khi ghi rõ chưa đóng gói theo liều lượng / chưa chia liều,
    // KHÔNG khớp riêng cụm "chưa đóng gói bán lẻ" (thuốc viên nén đóng thùng xá vẫn là đã chia liều -> 30.04).
    ten: 'DONG_GOI_THUOC',
    cauHoi: 'Thuốc đã được đóng gói theo liều lượng, làm thành dạng nhất định hoặc đóng gói để bán lẻ chưa?',
    khongRang: /(?:đã hoặc chưa|có hoặc không)[^,;]{0,30}(?:đóng gói theo liều lượng|chia liều|đóng gói (?:để )?bán lẻ)|(?:đã |được )?(?:đóng gói theo liều lượng|chia liều) ?(?:hoặc|hay) ?(?:chưa|không)/u,
    trangThai: {
      CHUA_CHIA_LIEU_BAN_LE: {
        nhan: 'chưa đóng gói theo liều lượng hoặc bán lẻ',
        luat: /^thuốc(?![\p{L}])[^;]{0,160}?chưa được đóng gói theo liều lượng/u,
        hang: RE_CHUA_CHIA_LIEU_THUOC,
      },
      DA_CHIA_LIEU_BAN_LE: {
        nhan: 'đã đóng gói theo liều lượng hoặc bán lẻ',
        luat: /^thuốc(?![\p{L}])[^;]{0,160}?đã được đóng gói theo liều lượng/u,
        luatBo: /chưa (?:được )?đóng gói theo liều lượng/u,
        hang: RE_DA_CHIA_LIEU_THUOC,
      },
    },
    moHo: moHoDongGoiThuoc,
  },
  {
    // Trạng thái tráng cao lanh / chất vô cơ của giấy và bìa Chương 48: đúng 3 nhóm không tráng (48.04, 48.05, 48.07)
    // vs đúng 1 nhóm đã tráng cao lanh / chất vô cơ (48.10). 48.02 (có vế 2 thủ công), 48.09, 48.11 và 37.04 giữ không ràng.
    // Hồ sơ tranh chấp khai "không tráng" nhưng giám định "đã tráng" (hoặc ngược lại) là mơ hồ, không bác.
    ten: 'TRANG_GIAY_VO_CO',
    cauHoi: 'Bề mặt giấy hoặc bìa ở trạng thái nào (không tráng, đã tráng cao lanh hoặc chất vô cơ)?',
    khongRang: /(?:đã hoặc chưa|có hoặc không)[^,;]{0,30}tráng|(?:đã|chưa|không) tráng[^,;]{0,20}hoặc (?:chưa|không|đã) tráng/u,
    trangThai: {
      KHONG_TRANG_GIAY: {
        nhan: 'giấy không tráng',
        luat: /^giấy và bìa(?: kraft| bồi)?(?: ?,)? (?:không|chưa) tráng(?![\p{L}])/u,
        hang: RE_KHONG_TRANG_GIAY_HANG,
      },
      DA_TRANG_VO_CO: {
        nhan: 'giấy đã tráng cao lanh hoặc chất vô cơ',
        luat: /^giấy và bìa, đã tráng một hoặc cả hai mặt bằng cao lanh/u,
        hang: RE_DA_TRANG_VO_CO_HANG,
      },
    },
    moHo: moHoTrangGiay,
  },
  {
    // Trạng thái lưu hóa cao su Chương 40: đúng 2 nhóm chưa lưu hóa (40.05–40.06) vs đúng 7 nhóm đã lưu hóa trừ cao su cứng
    // (40.07–40.10, 40.14–40.16). Giữ 40.01–40.04, 40.11–40.13, 40.17 (cao su cứng) và mọi nhóm ngoài Ch.40 không ràng.
    // Chặn cao su cứng/ebonit, sợi lưu hóa (4033/TB-TCHQ), hóa chất/phụ gia/keo/nhãn/máy lưu hóa và câu mơ hồ hai chiều.
    ten: 'LUU_HOA_CAO_SU',
    cauHoi: 'Cao su của sản phẩm ở trạng thái chưa lưu hóa hay đã lưu hóa (trừ cao su cứng)?',
    khongRang: /(?:đã hoặc chưa|có hoặc không)[^,;]{0,30}lưu h[óo][áa]|(?:đã |chưa )?lưu h[óo][áa] ?(?:hoặc|hay|\/) ?(?:chưa|không|đã)/u,
    trangThai: {
      CHUA_LUU_HOA: {
        nhan: 'cao su chưa lưu hóa',
        luat: /(?:^cao su hỗn hợp, |bằng cao su )chưa lưu h[óo][áa](?![\p{L}])/u,
        hang: RE_CHUA_LUU_HOA_HANG,
      },
      DA_LUU_HOA: {
        nhan: 'cao su đã lưu hóa (trừ cao su cứng)',
        luat: /bằng cao su lưu h[óo][áa](?![\p{L}])/u,
        luatBo: /chưa lưu h[óo][áa]/u,
        hang: RE_DA_LUU_HOA_HANG,
      },
    },
    moHo: moHoLuuHoaCaoSu,
  },
  {
    // Trạng thái thuộc da Chương 41: đúng 3 nhóm da sống chưa thuộc (41.01–41.03) vs đúng 7 nhóm da thuộc hoặc da mộc
    // (41.04–41.07, 41.12–41.14). Giữ 41.15 (da thuộc tổng hợp / vụn / bột da) và mọi nhóm ngoài Ch.41 không ràng.
    // Chặn động từ tiếng Việt "thuộc" (nhóm/chương/diện/loại...), da tổng hợp, thành phẩm da và hóa chất/máy xử lý thuộc da.
    ten: 'THUOC_DA',
    cauHoi: 'Da động vật ở trạng thái da sống (chưa thuộc) hay da đã thuộc (da thuộc, da mộc)?',
    khongRang: /(?:đã hoặc chưa|có hoặc không)[^,;]{0,30}thuộc|(?:đã |chưa )?thuộc ?(?:hoặc|hay|\/) ?(?:chưa|không|đã)/u,
    trangThai: {
      DA_SONG_CHUA_THUOC: {
        nhan: 'da sống chưa thuộc',
        luat: /^da sống của (?:động vật|cừu|loài động vật)/u,
        hang: RE_DA_SONG_HANG,
      },
      DA_DA_THUOC: {
        nhan: 'da thuộc hoặc da mộc',
        luat: /^(?:da thuộc(?: hoặc da mộc| đã được gia công thêm| dầu)|da láng|da nhũ kim loại)(?![\p{L}])/u,
        luatBo: /da thuộc tổng hợp|da vụn|phế liệu|bụi da|bột da/u,
        hang: RE_DA_THUOC_HANG,
      },
    },
    moHo: moHoThuocDa,
  },
  {
    // Dạng vật lý nhựa Chương 39: 14 nhóm nguyên sinh (39.01–39.14), 1 nhóm phế liệu (39.15), 6 nhóm bán thành phẩm
    // thanh/ống/tấm/phiến/màng/lá/dải (39.16–39.21). Giữ 39.22–39.26 (thành phẩm nhựa), Ch.40 (40.01–40.05) và 98.37 không ràng.
    ten: 'DANG_NHUA_CH39',
    cauHoi: 'Nhựa (plastic) của hàng đang ở dạng nào?',
    khongRang: /(?:ở )?dạng nguyên sinh hoặc dạng (?:tấm|lá|phiến|màng|tờ|dải|ống|thanh)|(?:có hoặc không|đã hoặc chưa)[^,;]{0,30}(?:ở )?dạng nguyên sinh/u,
    trangThai: {
      NGUYEN_SINH_NHUA: {
        nhan: 'nhựa ở dạng nguyên sinh',
        luat: /^(?:các )?(?:polyme|polyaxetal|polycarbonat|polyamide|nhựa amino|silicon|nhựa từ dầu mỏ|xenlulo và các dẫn xuất|chất trao đổi ion)[^;]{0,240}dạng nguyên sinh\.?$/u,
        luatBo: /hoặc dạng (?:tấm|lá|tờ)/u,
        hang: HANG_NGUYEN_SINH_NHUA,
      },
      PHE_LIEU_NHUA: {
        nhan: 'phế liệu, phế thải hoặc mẩu vụn của plastic',
        luat: /^phế liệu, phế thải và mẩu vụn,? của plastic\.?$/u,
        hang: HANG_PHE_LIEU_NHUA,
      },
      THANH_ONG_TAM_MANG_NHUA: {
        nhan: 'dạng thanh, ống, phụ kiện nối ống, tấm, phiến, màng, lá, dải bằng plastic',
        luat: /^(?:plastic dạng sợi monofilament[^;]{0,140}dạng thanh, que và các dạng hình|(?:các loại )?ống, ống dẫn và ống vòi[^;]{0,140}bằng plastic|tấm trải sàn bằng plastic|tấm phủ tường hoặc phủ trần bằng plastic|tấm, phiến, màng, lá(?:, băng)?(?:,| và) dải[^;]{0,80}bằng plastic)/u,
        hang: HANG_THANH_ONG_TAM_MANG_NHUA,
      },
    },
    moHo: moHoDangNhuaCh39,
  },
  {
    // Dây bện tao, cáp kim loại chưa cách điện (73.12, 74.13, 76.14) vs dây điện, cáp điện đã cách điện (85.44).
    // Giống MOI_NOI_ONG: chỉ 3 nhóm 73.12/74.13/76.14 ràng CHUA_CACH_DIEN; 85.44 có vế 2 là cáp sợi quang nên giữ không ràng.
    ten: 'CACH_DIEN_DAY_CAP',
    cauHoi: 'Dây, cáp kim loại đã có lớp cách điện chưa?',
    khongRang: /(?:đã hoặc chưa|có hoặc không)[^,;]{0,30}cách điện|(?:đã |có )?cách điện ?(?:hoặc|hay|\/) ?(?:chưa|không)/u,
    trangThai: {
      CHUA_CACH_DIEN: {
        nhan: 'dây, cáp kim loại chưa cách điện',
        luat: /^dây bện tao, (?:thừng, )?cáp, (?:băng|dây) tết[^;]{0,120}chưa (?:được )?cách điện\.?$/u,
        hang: HANG_CHUA_CACH_DIEN,
      },
      CO_CACH_DIEN: {
        nhan: 'dây, cáp điện đã cách điện',
        luat: /(?!)/,
        hang: HANG_CO_CACH_DIEN,
      },
    },
    moHo: moHoCachDienDayCap,
  },
];

// ── Trục thông số: ngưỡng số ghi trong tên nhóm. ───────────────────────────────────────────────────────────────────────────────
const KY_PHAN_TRAM = '\u0025';
const SO = '(\\d{1,5}(?:[.,]\\d{1,2})?)';
const SO_LUAT = '(\\d{1,3}(?:\\.\\d{3}){1,3}|\\d{1,5}(?:[.,]\\d{1,2})?)';
const TOAN_TU = '(từ|trên|hơn|dưới|không quá|không dưới|vượt quá|không vượt quá)';
const TEN_STAPLE_TONG_HOP = '(?:xơ |sợi )?staple\\s{0,2}(?:tổng hợp|synthetic|poly-?este(?:rs?)?|polyami[dt](?:es?)?|nylon|arami[dt]s?|kevlar|nomex|acrylics?|modacrylics?|polyolefins?|polyprop[yi]len(?:es?)?|polyeth?[yi]len(?:es?)?|polyureth?an(?:es?)?|spandex|elastan(?:es?)?|lycra|(?:uhmwpe|lldpe|hdpe|ldpe|pa(?: ?(?:6(?:[.,]?6)?|11|12))?|pes|pan|pet|pbt|pp|pe|pu)(?![\\p{L}\\p{N}]))';
const RE_MO_HO_DIEN_AP = /\d\s{0,2}(?:kv|vac|vdc|v)?\s{0,2}(?:-|–|—|\/|~|÷|(?<![\p{L}])(?:đến|tới|sang|thành|to)(?![\p{L}]))\s{0,2}\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])|(?:±|\+\/-|\+-)\s{0,2}\d|(?<!\d)\d{1,3}[.,]\d{3}(?!\d)\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])/iu;
const RE_CUM_DIEN_AP = /(?<!\d)\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])/giu;
function moHoDienAp(q) {
  if (RE_MO_HO_DIEN_AP.test(q)) return true;
  RE_CUM_DIEN_AP.lastIndex = 0;
  let dem = 0;
  while (RE_CUM_DIEN_AP.exec(q)) { dem += 1; if (dem >= 2) return true; }
  return false;
}
const TEN_TRUC_THONG_SO = {
  CHIEU_RONG: 'chiều rộng',
  CHIEU_DAY: 'chiều dày',
  DINH_LUONG: 'trọng lượng',
  TY_TRONG_BONG: 'tỷ trọng bông',
  TY_TRONG_XO_STAPLE_TONG_HOP: 'tỷ trọng xơ staple tổng hợp',
  DUNG_TICH_CHUA: 'dung tích',
  KICH_THUOC_MAT_CAT: 'kích thước mặt cắt ngang',
  DUONG_KINH_NGOAI: 'đường kính ngoài',
  DIEN_AP: 'điện áp',
};
const TRUC_THONG_SO = [
  {
    ten: 'CHIEU_RONG', donVi: 'mm', cauHoi: 'Chiều rộng của hàng là bao nhiêu mm?',
    luat: new RegExp(`(?:chiều rộng|khổ rộng) ${TOAN_TU} ${SO} ?(mm|cm)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:chiều rộng|khổ rộng|bề rộng)\\s{0,2}(?:là|:|=|~|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(mm|cm)\\b( trở lên)?`, 'g'),
    doi: { mm: 1, cm: 10 },
    // Bộ kích thước dạng "0,33x68 mm", "1500 mm x 30 m": trong bộ đó có thể có một chiều rộng KHÁC với số ghi sau chữ "chiều rộng"
    // (thông báo 2151/TB-TCHQ: tên khai ghi rộng 1000 mm, kết quả giám định ghi (dày x rộng) 0,33x68 mm, nhóm đúng 72.12). Có bộ
    // kích thước thì chiều rộng là mơ hồ: không lấy làm dữ kiện, không bác nhóm nào theo trục này.
    moHo: /\d\s{0,2}(?:mm|cm|m)?\s{0,2}[x×*]\s{0,2}\(?\d/u,
  },
  {
    ten: 'CHIEU_DAY', donVi: 'mm', cauHoi: 'Chiều dày (độ dày) của hàng là bao nhiêu mm?',
    luat: new RegExp(`(?:chiều dày|độ dày) (?:\\(?trừ phần bồi\\)? )?${TOAN_TU} ${SO} ?(mm|cm)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:chiều dày|độ dày|bề dày)\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(mm|cm)\\b( trở lên)?`, 'g'),
    doi: { mm: 1, cm: 10 },
    // Bộ kích thước dạng "0,15x100 mm", "0,28mm x 600mm x 720mm" thường chứa kích thước tổng cả phần bồi hoặc sai lệch
    // giữa khai báo và giám định; gặp bộ kích thước thì coi là mơ hồ, không lấy làm dữ kiện, không bác.
    moHo: /\d\s{0,2}(?:mm|cm|m)?\s{0,2}[x×*]\s{0,2}\(?\d/u,
  },
  {
    ten: 'DINH_LUONG', donVi: 'g/m2', cauHoi: 'Trọng lượng (định lượng) của vải hoặc giấy là bao nhiêu g/m2?',
    luat: new RegExp(`(?:trọng lượng|định lượng) ${TOAN_TU} ${SO} ?(g\\/m2|g\\/m²)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:trọng lượng|định lượng)\\s{0,2}(?:là|:|=|~|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(g\\/m2|g\\/m²|gsm)(?![\\p{L}])( trở lên)?`, 'gu'),
    doi: { 'g/m2': 1, 'g/m²': 1, gsm: 1 },
  },
  {
    ten: 'TY_TRONG_BONG', donVi: 'phần trăm', cauHoi: 'Hàm lượng (tỷ trọng) bông tính theo khối lượng là bao nhiêu phần trăm?',
    luat: new RegExp(`(?:tỷ trọng|hàm lượng) bông(?: chiếm)? ${TOAN_TU} ${SO} ?(\\u0025)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:(?:tỷ trọng|hàm lượng)\\s{0,2}(?:xơ |sợi )?(?:bông|cotton)|(?:xơ |sợi )?(?:bông|cotton))\\s{0,2}(?:là|:|=|chiếm)?\\s{0,2}(trên|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)( trở lên)?|(trên|dưới|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)\\s{0,2}(?:xơ |sợi )?(?:staple )?(?:bông|cotton)`, 'g'),
    doi: { [KY_PHAN_TRAM]: 1 },
  },
  {
    ten: 'TY_TRONG_XO_STAPLE_TONG_HOP', donVi: 'phần trăm', cauHoi: 'Hàm lượng xơ staple tổng hợp tính theo khối lượng là bao nhiêu phần trăm?',
    luat: new RegExp(`xơ staple tổng hợp[^;]{0,40}?hàm lượng loại xơ này chiếm ${TOAN_TU} ${SO} ?(\\u0025)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:(?:tỷ trọng|hàm lượng)\\s{0,2})?${TEN_STAPLE_TONG_HOP}\\s{0,2}(?:là|:|=|chiếm)?\\s{0,2}(trên|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)( trở lên)?|(trên|dưới|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)\\s{0,2}${TEN_STAPLE_TONG_HOP}`, 'gu'),
    doi: { [KY_PHAN_TRAM]: 1 },
  },
  {
    ten: 'DUNG_TICH_CHUA', donVi: 'lít', cauHoi: 'Dung tích chứa của bể, thùng hoặc đồ chứa là bao nhiêu lít?',
    luat: new RegExp(`dung tích ${TOAN_TU} ${SO} ?(lít)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:dung tích|sức chứa|thể tích chứa)\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(lít|lit|l|m3|m³)(?![\\p{L}\\/])( trở lên)?`, 'gu'),
    doi: { 'lít': 1, lit: 1, l: 1, m3: 1000, 'm³': 1000 },
    moHo: /\d\s{0,2}(?:lít|lit|l|m3|m³)\s{0,2}(?:-|–|\/|đến|tới|~)\s{0,2}\d/iu,
  },
  {
    ten: 'KICH_THUOC_MAT_CAT', donVi: 'mm', cauHoi: 'Kích thước mặt cắt ngang của hàng là bao nhiêu mm?',
    luat: new RegExp(`kích thước mặt cắt ngang(?: bất kỳ)? ${TOAN_TU} ${SO} ?(mm|cm)( trở lên)?`, 'g'),
    hang: new RegExp(`(?:(?<!diện tích |diện tích của |tiết diện |tiết diện của )kích thước mặt cắt ngang|(?<!kích thước |diện tích |diện tích của |tiết diện |tiết diện của )mặt cắt ngang)(?: bất kỳ)?\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|<=|>=|≤|≥|<|>)?\\s{0,2}${SO}\\s{0,2}(mm|cm)(?![\\p{L}\\/\\d²³^]| vuông(?![\\p{L}]))( trở lên)?`, 'gu'),
    doi: { mm: 1, cm: 10 },
    moHo: /\d\s{0,2}(?:mm|cm|m)?\s{0,2}[x×*]\s{0,2}\(?\d|\d\s{0,2}(?:mm|cm)?\s{0,2}(?:-|–|—|\/|(?<![\p{L}])(?:đến|tới|to)(?![\p{L}])|~|÷)\s{0,2}\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:mm|cm|m)(?![\p{L}\d²³^])|(?:±|\+\/-|\+-)\s{0,2}\d/iu,
  },
  {
    ten: 'DUONG_KINH_NGOAI', donVi: 'mm', cauHoi: 'Đường kính ngoài của ống là bao nhiêu mm?',
    luat: new RegExp(`đường kính ngoài ${TOAN_TU} ${SO} ?(mm|cm)( trở lên)?`, 'g'),
    hang: new RegExp(`(?<![\\p{L}])(?:đường kính ngoài|đk ngoài|outer diameter)(?:\\s{0,2}\\(?od\\)?)?\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|<=|>=|≤|≥|<|>)?\\s{0,2}${SO}\\s{0,2}(mm|cm)(?![\\p{L}\\/\\d²³^]| vuông(?![\\p{L}]))( trở lên)?`, 'gu'),
    doi: { mm: 1, cm: 10 },
    moHo: /\d\s{0,2}(?:mm|cm|m)?\s{0,2}[x×*]\s{0,2}\(?\d|\d\s{0,2}(?:mm|cm)?\s{0,2}(?:-|–|—|\/|(?<![\p{L}])(?:đến|tới|to|và|hoặc|hay|and|or)(?![\p{L}])|~|÷)\s{0,2}(?:(?:dưới|trên|hơn|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|không dưới|vượt quá|<=|>=|≤|≥|<|>)\s{0,2})?\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:mm|cm|m)(?![\p{L}\d²³^])|\d\s{0,2}(?:mm|cm)\s{0,2}[,;]\s{0,2}(?:(?:dưới|trên|hơn|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|không dưới|vượt quá|<=|>=|≤|≥|<|>)\s{0,2})?\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:mm|cm|m)(?![\p{L}\d²³^])|(?:±|\+\/-|\+-)\s{0,2}\d|(?:đường kính ngoài|đk ngoài|outer diameter)[^,;\d]{0,25}\d{1,3}[.,]\d{3}(?!\d)\s{0,2}(?:mm|cm)(?![\p{L}\d²³^])/iu,
  },
  {
    ten: 'DIEN_AP', donVi: 'V', cauHoi: 'Điện áp sử dụng của thiết bị là bao nhiêu V?',
    luat: new RegExp(`điện áp ${TOAN_TU} ${SO_LUAT}\\s?(kv|v)(?![\\p{L}])( trở lên)?`, 'gu'),
    hang: new RegExp(`(?:(?<!(?:mạch điều khiển|cuộn đóng|cuộn cắt|cuộn hút|cuộn dây|nguồn điều khiển|nguồn nuôi|mạch phụ|phụ trợ|đầu vào|đầu ra|thứ cấp|cách điện|chịu xung|thử nghiệm|đánh thủng)(?:[,:]| có| dùng| với| ở)? )(?<![\\p{L}\\d_-])(?:điện áp|điện thế)(?![\\p{L}\\d_-])(?:\\s{1,2}(?:định mức|làm việc|sử dụng|hoạt động))?|(?<![\\p{L}\\d_-])(?:rated|operating|working)\\s{1,2}voltage(?![\\p{L}\\d_-]))\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|<=|>=|≤|≥|<|>)?\\s{0,2}${SO}\\s{0,2}(kv|vac|vdc|v)(?![\\p{L}\\d\\/]|-[\\p{L}\\d])( trở lên)?`, 'gu'),
    doi: { v: 1, vdc: 1, vac: 1, kv: 1000 },
    moHo: moHoDienAp,
  },
];

const so = (s) => Number(String(s).replace(',', '.'));
// Chỉ dùng cho chữ luật của biểu thuế gốc (ví dụ "1.000 V" = 1000 V); đầu vào khách hàng vẫn dùng `so` và chặn dấu chấm hàng nghìn mơ hồ.
const soLuat = (s) => (/^\d{1,3}(?:\.\d{3}){1,3}$/.test(String(s)) ? Number(String(s).replace(/\./g, '')) : so(s));

/** Khoảng [min, max] kèm cờ hở/đóng từ toán tử và giá trị. Trả null nếu không hiểu. */
function khoang(toanTu, giaTri, troLen) {
  const v = Number(giaTri);
  if (!Number.isFinite(v)) return null;
  const t = String(toanTu || '').trim();
  if (t === 'từ' || t === 'không dưới' || t === '>=' || t === '≥') return troLen || t !== 'từ' ? { min: v, minDong: true, max: Infinity, maxDong: false } : null; // "từ N" không có "trở lên" có thể là "từ N đến M": bỏ
  if (t === 'trên' || t === 'hơn' || t === 'vượt quá' || t === 'lớn hơn' || t === '>') return { min: v, minDong: false, max: Infinity, maxDong: false };
  if (t === 'dưới' || t === 'nhỏ hơn' || t === '<') return { min: -Infinity, minDong: false, max: v, maxDong: false };
  if (t === 'không quá' || t === 'không vượt quá' || t === '<=' || t === '≤') return { min: -Infinity, minDong: false, max: v, maxDong: true };
  if (!t) return { min: v, minDong: true, max: v, maxDong: true };
  return null;
}
const roiNhau = (a, b) => a.max < b.min || b.max < a.min || (a.max === b.min && !(a.maxDong && b.minDong)) || (b.max === a.min && !(b.maxDong && a.minDong));

// Phần trong ngoặc của tên nhóm là ví dụ hoặc chú thích ("(ví dụ, sợi xe, sợi thô, vải dệt thoi)"), không phải ràng buộc: bỏ trước
// khi soi. Vế có "đã hoặc chưa", "có hoặc không" nói rõ là KHÔNG ràng trạng thái đó.
const boNgoac = (s) => { let t = s; for (let i = 0; i < 4; i += 1) { const u = t.replace(/\([^()]{0,200}\)/g, ' '); if (u === t) break; t = u; } return t.replace(/\s+/g, ' ').trim(); };
const KHONG_RANG = /đã hoặc chưa|có hoặc không/;
const laKhongRang = (v) => KHONG_RANG.test(v) || (/hoặc chưa/.test(v) && !/chưa[^,;]{0,40}hoặc chưa/.test(v));
const cacVe = (tenNhom) => boNgoac(chuan(tenNhom)).split(';').map((x) => x.trim()).filter(Boolean);

/** Ràng buộc của một nhóm rút từ chữ tên nhóm: { trangThai: {trục: {chapNhan:Set, trich}}, thongSo: {trục: {khoang:[…], trich}} }. */
function rangBuocCuaNhom(tenNhom) {
  const ve = cacVe(tenNhom);
  const ra = { trangThai: {}, thongSo: {} };
  if (!ve.length) return ra;
  for (const truc of TRUC_TRANG_THAI) {
    const chapNhan = new Set();
    let moiVeDeuRang = true;
    const boKhongRang = (v) => (truc.khongRang ? truc.khongRang.test(v) : laKhongRang(v));
    for (const v of ve) {
      const co = boKhongRang(v) ? [] : Object.entries(truc.trangThai).filter(([, tt]) => tt.luat.test(v) && !(tt.luatBo && tt.luatBo.test(v))).map(([k]) => k);
      if (!co.length) { moiVeDeuRang = false; break; }
      for (const k of co) chapNhan.add(k);
    }
    if (moiVeDeuRang && chapNhan.size) ra.trangThai[truc.ten] = { chapNhan };
  }
  for (const truc of TRUC_THONG_SO) {
    const ds = [];
    let moiVeDeuRang = true;
    for (const v of ve) {
      const m = [...v.matchAll(truc.luat)];
      const kh = m.map((x) => khoang(x[1], soLuat(x[2]) * (truc.doi[x[3]] || 1), Boolean(x[4]))).filter(Boolean);
      if (m.length !== 1 || kh.length !== 1) { moiVeDeuRang = false; break; } // vế có hai ngưỡng ("từ 600 nhưng không quá 1250") hoặc không ngưỡng: không dùng
      ds.push(kh[0]);
    }
    if (moiVeDeuRang && ds.length) ra.thongSo[truc.ten] = { khoang: ds };
  }
  return ra;
}

/** Dữ kiện khách ghi rõ trong mô tả: { trangThai: {trục: mã trạng thái}, thongSo: {trục: khoảng} }. Mơ hồ thì không có khoá. */
const RE_BO_QUY_TRINH_VA_MAY_CHU = /(?<![\p{L}])(?:(?:dùng|sử dụng|ứng dụng|chạy|vận hành|lắp)?\s*(?:trong|vào)\s+(?:quá trình|công đoạn|quy trình|dây chuyền|công nghiệp)\s+[^.;,\n]{1,60}|(?:quá trình|công đoạn|quy trình)\s+(?:sản xuất|gia công|dệt|cán|mạ|tráng|phủ|lưu hóa|thuộc|đóng gói)(?![\p{L}])[^.;,\n]{0,60}|(?:(?:của|dùng cho|lắp cho|lắp trên|lắp vào|trên|cho)\s+)?(?:máy|lò|thiết bị|khuôn|dây chuyền|kim dệt|khung dệt|trục cán)\s+(?:dệt|cán|mạ|tráng|lưu hóa|thuộc da|sấy|đóng gói)(?![\p{L}])[^.;,\n]{0,50})/gu;
const RE_SOI_DAN_HOI = /(?<![\p{L}])sợi đàn hồi(?![\p{L}])/u;
const MO_HO_TRUC_MO_RONG = {
  CACH_CAN: /(?<![\p{L}])(?:(?:không|chưa)\s+(?:phải|thuộc|được)?\s*(?:cán nóng|cán nguội|ép nguội)|trừ(?:\s+(?:loại|các loại))?\s*(?:cán nóng|cán nguội)|(?:cán nóng|hot[- ]?rolled)\s*(?:hoặc|hay|\/)\s*(?:cán nguội|cold[- ]?rolled|không)|(?:cán nguội|cold[- ]?rolled)\s*(?:hoặc|hay|\/)\s*(?:cán nóng|hot[- ]?rolled|không))(?![\p{L}])/iu,
  PHU_MA: /(?<![\p{L}])(?:đã\s*(?:hoặc|hay|\/)\s*chưa|chưa\s*(?:hoặc|hay|\/)\s*đã|(?:không|chưa)\s+(?:phải|thuộc)\s+(?:loại\s+)?(?:đã\s+)?(?:phủ|mạ|tráng)|trừ\s+(?:loại\s+)?(?:đã\s+)?(?:phủ|mạ|tráng)|(?:coated|galvani[sz]ed)\s*(?:or|\/)\s*(?:uncoated|not(?![\p{L}])))(?![\p{L}])/iu,
  KIEU_DET: /(?<![\p{L}])(?:(?:không|chưa)\s+(?:phải|thuộc|làm từ|dệt)\s*(?:vải\s+)?(?:dệt thoi|dệt kim(?: (?:hoặc|hay) móc)?|bằng vải móc|không dệt|woven|knitted|crocheted|non[- ]?woven)|trừ(?:\s+(?:loại|các loại))?\s*(?:vải\s+)?(?:dệt thoi|dệt kim(?: (?:hoặc|hay) móc)?|bằng vải móc|không dệt)|(?:dệt thoi|dệt kim(?: (?:hoặc|hay) móc)?|bằng vải móc|không dệt)\s*(?:hoặc|hay|\/)\s*(?:dệt kim(?: (?:hoặc|hay) móc)?|bằng vải móc|dệt thoi|không dệt|không phải)|(?:woven|knitted|crocheted|non[- ]?woven)\s*(?:or|\/)\s*(?:woven|knitted|crocheted|non[- ]?woven))(?![\p{L}])/iu,
  BAO_QUAN: /(?<![\p{L}])(?:(?:không|chưa)\s+(?:phải|được)?\s*(?:đông lạnh|ướp lạnh|tươi)|trừ\s+(?:loại\s+)?(?:đông lạnh|ướp lạnh)|(?:tươi|ướp lạnh)\s*(?:hoặc|hay|\/)\s*đông lạnh|đông lạnh\s*(?:hoặc|hay|\/)\s*(?:tươi|ướp lạnh|không|chưa)|fresh\s*(?:or|\/)\s*frozen|frozen\s*(?:or|\/)\s*fresh)(?![\p{L}])/iu,
};

function boNguCanhQuyTrinhVaMayChu(q) {
  return String(q || '').replace(RE_BO_QUY_TRINH_VA_MAY_CHU, ' ').replace(/\s+/g, ' ').trim();
}

function kiemMoHoMoRong(truc, qSach) {
  if (truc.ten === 'NGUON_XO_NHAN_TAO' && RE_SOI_DAN_HOI.test(qSach) && (RE_PHIA_TAI_TAO.test(qSach) || phanTichNguonXo(qSach).taiTao)) {
    return true;
  }
  const re = MO_HO_TRUC_MO_RONG[truc.ten];
  return re ? re.test(qSach) : false;
}

function duKienCuaHang(moTa, opts = {}) {
  const qGoc = chuan(String(moTa == null ? '' : moTa).slice(0, 4000));
  const khongBacDaGiaTri = Boolean(opts && opts.khongBacDaGiaTri);
  const q = khongBacDaGiaTri ? boNguCanhQuyTrinhVaMayChu(qGoc) : qGoc;
  const ra = { trangThai: {}, thongSo: {} };
  for (const truc of TRUC_TRANG_THAI) {
    if (typeof truc.moHo === 'function' ? truc.moHo(q) : (truc.moHo && truc.moHo.test(q))) continue;
    if (khongBacDaGiaTri && kiemMoHoMoRong(truc, q)) continue;
    const co = Object.entries(truc.trangThai).filter(([, tt]) => tt.hang.test(q)).map(([k]) => k);
    if (co.length === 1) ra.trangThai[truc.ten] = co[0];
  }
  for (const truc of TRUC_THONG_SO) {
    if (typeof truc.moHo === 'function' ? truc.moHo(q) : (truc.moHo && truc.moHo.test(q))) continue;
    const m = [...q.matchAll(truc.hang)];
    const kh = [];
    for (const x of m) {
      const [toanTu, giaTri, donVi, troLen] = x[2] !== undefined ? [x[1], x[2], x[3], x[4]] : [x[5], x[6], x[7], null];
      if (/[.,]\d{3}\b/.test(String(giaTri)) || !(donVi in truc.doi)) continue; // "1.219" không rõ nghìn hay thập phân: bỏ
      const k = khoang(toanTu, so(giaTri) * truc.doi[donVi], Boolean(troLen) || toanTu === 'từ');
      if (k) kh.push(k);
    }
    if (kh.length === 1) ra.thongSo[truc.ten] = kh[0]; // nhiều số cho cùng một trục (nhiều mặt hàng, nhiều lớp): mơ hồ
  }
  return ra;
}

/**
 * Soi danh sách nhóm theo các trục.
 *   ungVien : [{ ma4, ten }]  — ten là chữ tên nhóm nguyên văn của biểu thuế
 *   moTa    : mô tả hàng của khách
 * Trả { duKien, biBac:[{ ma4, truc, lyDo, trich }], cauHoi:[{ truc, cauHoi, nhom:[{ ma4, yeuCau }] }] }.
 */
function soiTruc(ungVien, moTa, opts = {}) {
  const ds = (Array.isArray(ungVien) ? ungVien : []).filter((u) => u && /^\d{4}$/.test(String(u.ma4)));
  const duKien = duKienCuaHang(moTa, opts);
  const rb = new Map(ds.map((u) => [String(u.ma4), rangBuocCuaNhom(u.ten)]));
  const biBac = [];
  const daBac = new Set();
  for (const u of ds) {
    const r = rb.get(String(u.ma4));
    let ly = null;
    for (const truc of TRUC_TRANG_THAI) {
      if (truc.chiHoi) continue;
      const yc = r.trangThai[truc.ten];
      const co = duKien.trangThai[truc.ten];
      if (yc && co && !yc.chapNhan.has(co)) { ly = { truc: truc.ten, lyDo: `tên nhóm chỉ nhận hàng ${[...yc.chapNhan].map((k) => truc.trangThai[k].nhan).join(' hoặc ')}; mô tả ghi ${truc.trangThai[co].nhan}` }; break; }
    }
    if (!ly) {
      for (const truc of TRUC_THONG_SO) {
        if (truc.chiHoi) continue;
        const yc = r.thongSo[truc.ten];
        const co = duKien.thongSo[truc.ten];
        if (yc && co && yc.khoang.every((k) => roiNhau(k, co))) { ly = { truc: truc.ten, lyDo: `tên nhóm đặt ngưỡng ${TEN_TRUC_THONG_SO[truc.ten] || truc.ten} mà số khách ghi nằm ngoài (${truc.donVi})` }; break; }
      }
    }
    if (ly) { biBac.push({ ma4: String(u.ma4), ...ly, trich: String(u.ten).slice(0, 240) }); daBac.add(String(u.ma4)); }
  }
  // Trục còn thiếu: các nhóm CÒN SỐNG ràng khác nhau trên một trục mà mô tả chưa nói.
  const cauHoi = [];
  const conSong = ds.filter((u) => !daBac.has(String(u.ma4)));
  for (const truc of TRUC_TRANG_THAI) {
    if (duKien.trangThai[truc.ten]) continue;
    const co = conSong.map((u) => ({ ma4: String(u.ma4), yc: rb.get(String(u.ma4)).trangThai[truc.ten] })).filter((x) => x.yc);
    const khac = new Set(co.map((x) => [...x.yc.chapNhan].sort().join('|')));
    if (co.length >= 2 && khac.size >= 2) cauHoi.push({ truc: truc.ten, cauHoi: truc.cauHoi, nhom: co.map((x) => ({ ma4: x.ma4, yeuCau: [...x.yc.chapNhan].map((k) => truc.trangThai[k].nhan).join(' hoặc ') })) });
  }
  for (const truc of TRUC_THONG_SO) {
    if (duKien.thongSo[truc.ten]) continue;
    const co = conSong.map((u) => ({ ma4: String(u.ma4), yc: rb.get(String(u.ma4)).thongSo[truc.ten] })).filter((x) => x.yc);
    const khac = new Set(co.map((x) => JSON.stringify(x.yc.khoang)));
    if (co.length >= 2 && khac.size >= 2) cauHoi.push({ truc: truc.ten, cauHoi: truc.cauHoi, nhom: co.map((x) => ({ ma4: x.ma4, yeuCau: 'có ngưỡng trong tên nhóm' })) });
  }
  return { duKien, biBac, cauHoi };
}

module.exports = { TRUC_TRANG_THAI, TRUC_THONG_SO, rangBuocCuaNhom, duKienCuaHang, soiTruc, khoang, roiNhau };
