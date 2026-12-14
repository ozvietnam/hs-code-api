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
      DET_THOI: { nhan: 'dệt thoi', luat: /dệt thoi/, hang: /dệt thoi|(?<!non[ -]?)\bwoven\b/ },
      DET_KIM: { nhan: 'dệt kim hoặc móc', luat: /dệt kim|\bmóc\b/, luatBo: /không dệt kim|trừ (?:loại |các loại )?(?:vải )?dệt kim/, hang: /dệt kim|knitted|đan dọc|đan ngang/ },
      KHONG_DET: { nhan: 'không dệt', luat: /không dệt(?! kim)/, hang: /không dệt(?! kim)|non[ -]?woven/ },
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
    // Cô đặc / pha thêm đường hoặc chất tạo ngọt cho cặp 04.01 (chưa cô đặc VÀ chưa pha đường/tạo ngọt) vs 04.02 (đã cô đặc HOẶC đã pha đường/tạo ngọt).
    // Không gán cho 04.03, 04.04 ("đã hoặc chưa cô đặc..."), 18.05, 22.01–22.02.
    // De Morgan pháp lý HS: 04.01 đòi cả hai vế phủ định (¬cô đặc ∧ ¬pha ngọt); 04.02 chỉ cần rõ một trong hai vế (cô đặc ∨ pha ngọt).
    ten: 'CO_DAC_PHA_NGOT', cauHoi: 'Sữa và kem đã cô đặc hoặc đã pha thêm đường hay chất tạo ngọt khác chưa?',
    trangThai: {
      CHUA_CO_DAC_NGOT: {
        nhan: 'chưa cô đặc và chưa pha thêm đường hoặc chất tạo ngọt khác',
        luat: /chưa cô đặc và chưa pha thêm đường hoặc chất tạo ngọt khác/,
        hang: /(?<!hoặc |hay |\/|\/ )(?:chưa|không) (?:được |bị )?cô đặc(?:\s{0,2},\s{0,2}và\s{1,2}|\s{0,2},\s{0,2}|\s{1,2}và\s{1,2}|\s{1,2})(?:chưa|không) (?:được |chứa |bổ sung )?(?:(?:pha |cho |bỏ )?thêm |pha )?(?:đường(?![\p{L}]| (?:kính|hàn|ống|dẫn|dây|vào|ra|đi|chạy|truyền|ray|trục|cong|thẳng|chéo|rãnh|gân|vân|viền|nét|may|chỉ|cắt|thoát|nước|khí|điện|biên|bao|cấp|hồi|hầm|bộ|sắt|bay|biển|bờ|lactose|hóa học|nhân tạo|ăn kiêng)(?![\p{L}]))|chất (?:tạo|làm) ngọt)|(?<!hoặc |hay |\/|\/ )(?:chưa|không) (?:được |chứa |bổ sung )?(?:(?:pha |cho |bỏ )?thêm |pha )?(?:đường(?![\p{L}]| (?:kính|hàn|ống|dẫn|dây|vào|ra|đi|chạy|truyền|ray|trục|cong|thẳng|chéo|rãnh|gân|vân|viền|nét|may|chỉ|cắt|thoát|nước|khí|điện|biên|bao|cấp|hồi|hầm|bộ|sắt|bay|biển|bờ|lactose|hóa học|nhân tạo|ăn kiêng)(?![\p{L}]))|chất (?:tạo|làm) ngọt)(?:\s{0,2},\s{0,2}và\s{1,2}|\s{0,2},\s{0,2}|\s{1,2}và\s{1,2}|\s{1,2})(?:chưa|không) (?:được |bị )?cô đặc|(?<!or |\/|\/ )(?<![-\p{L}])(?:not concentrated|(?:un|non)[- ]?concentrated)(?:\s{0,2},\s{0,2}|\s{1,2}(?:and|nor)\s{1,2}|\s{1,2})(?:not (?:containing |with )?(?:added )?(?:sugar|sweeten(?:er|ing))|(?:un|non)[- ]?sweetened|no added sugar|sugar[- ]?free)(?![\p{L}])|(?<!or |\/|\/ )(?<![-\p{L}])(?:(?:un|non)[- ]?sweetened|no added sugar|sugar[- ]?free)(?:\s{0,2},\s{0,2}|\s{1,2}and\s{1,2}|\s{1,2})(?:not concentrated|(?:un|non)[- ]?concentrated)(?![\p{L}])|(?<!bột |sữa bột |dạng bột |cô đặc |trừ |không phải )sữa tươi(?: (?:tiệt trùng|thanh trùng|nguyên chất|nguyên kem|ít béo|tách béo|tách kem|uht)){0,2} (?:không|chưa pha(?: thêm)?) đường(?![\p{L}]| (?:kính|hàn|ống|dẫn|dây|vào|ra|đi|chạy|truyền|ray|trục|cong|thẳng|chéo|rãnh|gân|vân|viền|nét|may|chỉ|cắt|thoát|nước|khí|điện|biên|bao|cấp|hồi|hầm|bộ|sắt|bay|biển|bờ|lactose|hóa học|nhân tạo|ăn kiêng)(?![\p{L}]))/u,
      },
      DA_CO_DAC_NGOT: {
        nhan: 'đã cô đặc hoặc đã pha thêm đường hoặc chất tạo ngọt khác',
        luat: /đã cô đặc hoặc đã pha thêm đường hoặc chất tạo ngọt khác/,
        luatBo: /chưa cô đặc/,
        hang: /(?<!đạm |protein |chất |nước |dịch |tinh |mực |rượu |dầu |xốt |sốt |tương |giấm |trà |chè |cà phê |hương |vị |mùi |không phải |chưa phải |trừ |loại trừ |không chứa )(?<![\p{L}])(?:sữa|kem) (?:đặc|cô đặc)(?![\p{L}])|(?<!chưa |không |hoặc |hay |\/|\/ )đã (?:được )?cô đặc(?![\p{L}])|(?<!not |non |un |without |no )(?<![-\p{L}])(?:condensed|evaporated) milk(?![\p{L}]| (?:flavou?r|essence|aroma|scent)(?![\p{L}]))|(?<!chưa |không |hoặc |hay |\/|\/ )(?:đã (?:được )?(?:pha thêm|thêm|pha)|có (?:pha thêm|thêm|pha|chứa thêm)) (?:đường(?![\p{L}]| (?:kính|hàn|ống|dẫn|dây|vào|ra|đi|chạy|truyền|ray|trục|cong|thẳng|chéo|rãnh|gân|vân|viền|nét|may|chỉ|cắt|thoát|nước|khí|điện|biên|bao|cấp|hồi|hầm|bộ|sắt|bay|biển|bờ|lactose|hóa học|nhân tạo|ăn kiêng)(?![\p{L}]))|chất (?:tạo|làm) ngọt(?![\p{L}]))|(?<!không |chưa |hoặc |hay |\/|\/ )(?<![\p{L}])có đường(?![\p{L}]| (?:kính|hàn|ống|dẫn|dây|vào|ra|đi|chạy|truyền|ray|trục|cong|thẳng|chéo|rãnh|gân|vân|viền|nét|may|chỉ|cắt|thoát|nước|khí|điện|biên|bao|cấp|hồi|hầm|bộ|sắt|bay|biển|bờ|lactose|hóa học|nhân tạo|ăn kiêng)(?![\p{L}]))|(?<!not |non |un |no |without |\/|\/ )(?<![-\p{L}])sweetened(?![\p{L}])/u,
      },
    },
    moHo: /(?:đã|chưa|không) ?(?:được )?(?:cô đặc ?)?(?:hoặc|hay|\/) ?(?:chưa|không|đã) ?(?:được )?cô đặc|(?:đã (?:được )?)?cô đặc ?(?:hoặc|hay|\/) ?(?:chưa|không)(?: (?:được )?cô đặc)?(?![\p{L}])|(?:có|không|chưa) ?(?:pha |thêm |pha thêm )?đường ?(?:hoặc|hay|\/) ?(?:không|chưa|có) ?(?:pha |thêm |pha thêm )?đường|có ?(?:hoặc|hay|\/) ?không (?:có )?(?:đường|pha thêm đường|chất (?:tạo|làm) ngọt)|(?:đã|chưa) ?(?:hoặc|hay|\/) ?(?:chưa|đã) (?:pha thêm|thêm|pha) (?:đường|chất (?:tạo|làm) ngọt)|(?:đã (?:được )?)?(?:pha thêm|thêm) đường ?(?:hoặc|hay|\/) ?(?:chưa|không)(?: (?:pha |thêm )?đường)?(?![\p{L}])|(?:không|chưa) (?:phải|thuộc)(?: (?:dạng|loại|các loại|hàng|sữa))? (?:sữa đặc|sữa cô đặc|kem đặc|sữa tươi|đã cô đặc|chưa cô đặc|không cô đặc|cô đặc|có đường|đã (?:pha )?thêm đường)|(?<![\p{L}])(?:trừ|ngoại trừ|loại trừ)(?: (?:dạng|loại|các loại|hàng|sữa))? (?:sữa đặc|sữa cô đặc|kem đặc|sữa tươi|đã cô đặc|chưa cô đặc|không cô đặc|cô đặc|có đường|đã (?:pha )?thêm đường)|(?<![-\p{L}])(?:(?:un|non)[- ]?(?:concentrated|sweetened) ?(?:or|\/) ?(?:concentrated|sweetened)|(?:concentrated|sweetened) ?(?:or|\/) ?(?:(?:un|non)[- ]?(?:concentrated|sweetened)|not (?:concentrated|sweetened))|whether (?:or not )?(?:concentrated|sweetened)|with or without added sugar|(?:except|other than|excluding) (?:condensed milk|evaporated milk|sweetened))(?![\p{L}])/u,
  },
];

// ── Trục thông số: ngưỡng số ghi trong tên nhóm. ───────────────────────────────────────────────────────────────────────────────
const KY_PHAN_TRAM = '\u0025';
const SO = '(\\d{1,5}(?:[.,]\\d{1,2})?)';
const SO_LUAT = '(\\d{1,3}(?:\\.\\d{3}){1,3}|\\d{1,5}(?:[.,]\\d{1,2})?)';
const TOAN_TU = '(từ|trên|hơn|dưới|không quá|không dưới|vượt quá|không vượt quá)';
const TEN_STAPLE_TONG_HOP = '(?:xơ |sợi )?staple\\s{0,2}(?:tổng hợp|poly(?:ester|este)|nylon|acrylic|modacrylic|polyamid(?:e)?|polypropylen(?:e)?)';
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
    hang: new RegExp(`(?:(?:tỷ trọng|hàm lượng)\\s{0,2})?${TEN_STAPLE_TONG_HOP}\\s{0,2}(?:là|:|=|chiếm)?\\s{0,2}(trên|dưới|từ|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)( trở lên)?|(trên|dưới|lớn hơn|nhỏ hơn|không quá)?\\s{0,2}${SO}\\s{0,2}(\\u0025)\\s{0,2}${TEN_STAPLE_TONG_HOP}`, 'g'),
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
    moHo: /\d\s{0,2}(?:mm|cm|m)?\s{0,2}[x×*]\s{0,2}\(?\d|\d\s{0,2}(?:mm|cm)?\s{0,2}(?:-|–|—|\/|(?<![\p{L}])(?:đến|tới|to)(?![\p{L}])|~|÷)\s{0,2}\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:mm|cm|m)(?![\p{L}\d²³^])|(?:±|\+\/-|\+-)\s{0,2}\d|(?:đường kính ngoài|đk ngoài|outer diameter)[^,;\d]{0,25}\d{1,3}\.\d{3}(?!\d)\s{0,2}(?:mm|cm)(?![\p{L}\d²³^])/iu,
  },
  {
    ten: 'DIEN_AP', donVi: 'V', cauHoi: 'Điện áp sử dụng của thiết bị là bao nhiêu V?',
    luat: new RegExp(`điện áp ${TOAN_TU} ${SO_LUAT}\\s?(kv|v)(?![\\p{L}])( trở lên)?`, 'gu'),
    hang: new RegExp(`(?<![\\p{L}\\d_-])(?:điện áp|điện thế|(?:rated )?voltage)(?![\\p{L}\\d_-])(?:\\s{1,2}(?:định mức|làm việc|sử dụng|hoạt động))?\\s{0,2}(?:là|:|=|~|≈|khoảng)?\\s{0,2}(trên|hơn|dưới|từ|lớn hơn|nhỏ hơn|không quá|không vượt quá|<=|>=|≤|≥|<|>)?\\s{0,2}${SO}\\s{0,2}(kv|vac|vdc|v)(?![\\p{L}\\d\\/]|-[\\p{L}\\d])( trở lên)?`, 'gu'),
    doi: { v: 1, vdc: 1, vac: 1, kv: 1000 },
    moHo: /\d\s{0,2}(?:kv|vac|vdc|v)?\s{0,2}(?:-|–|—|\/|~|÷|(?<![\p{L}])(?:đến|tới|sang|thành|to)(?![\p{L}]))\s{0,2}\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])|\d\s{0,2}(?:kv|vac|vdc|v)\s{0,2}(?:,|;|(?<![\p{L}])(?:và|hoặc|hay|and|or)(?![\p{L}]))?\s{0,2}(?:(?:dưới|không quá|không vượt quá|nhỏ hơn|trên|lớn hơn|<=|<|>=|>)\s{0,2})?\d{1,5}(?:[.,]\d{1,4})?\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])|(?:±|\+\/-|\+-)\s{0,2}\d|(?:điện áp|điện thế|voltage)[^,;\d]{0,25}\d{1,3}\.\d{3}(?!\d)\s{0,2}(?:kv|vac|vdc|v)(?![\p{L}\d])/iu,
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
    for (const v of ve) {
      const co = laKhongRang(v) ? [] : Object.entries(truc.trangThai).filter(([, tt]) => tt.luat.test(v) && !(tt.luatBo && tt.luatBo.test(v))).map(([k]) => k);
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
function duKienCuaHang(moTa) {
  const q = chuan(String(moTa == null ? '' : moTa).slice(0, 4000));
  const ra = { trangThai: {}, thongSo: {} };
  for (const truc of TRUC_TRANG_THAI) {
    if (truc.moHo && truc.moHo.test(q)) continue;
    const co = Object.entries(truc.trangThai).filter(([, tt]) => tt.hang.test(q)).map(([k]) => k);
    if (co.length === 1) ra.trangThai[truc.ten] = co[0];
  }
  for (const truc of TRUC_THONG_SO) {
    if (truc.moHo && truc.moHo.test(q)) continue;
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
function soiTruc(ungVien, moTa) {
  const ds = (Array.isArray(ungVien) ? ungVien : []).filter((u) => u && /^\d{4}$/.test(String(u.ma4)));
  const duKien = duKienCuaHang(moTa);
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
