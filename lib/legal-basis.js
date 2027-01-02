// lib/legal-basis.js — Nguồn chân lý duy nhất cho việc trích dẫn TT 85/2026/TT-BTC (quy định về phân loại hàng hoá)
// và chỉ tiêu tờ khai của TT 121/2025/TT-BTC (mô tả hàng hóa 1.78 / 2.69, ghi chú 1.68 — xem citeChiTieu).
//
// VÌ SAO CÓ FILE NÀY
// CEO yêu cầu (10/10/2026): mọi cách gọi và cách trả lời của API phải có cơ sở pháp luật. Cũng như lib/gir.js với 6 quy tắc
// tổng quát, MỌI trích dẫn điều/khoản/điểm của TT 85/2026 phải đi qua đây: không nơi nào khác được tự gõ "Điều 6.1…".
// Trích sai điều luật tệ hơn không trích — người khai đưa phản hồi này cho Hải quan.
//
// Văn bản: TT 85/2026/TT-BTC ngày 30/06/2026, hiệu lực 15/09/2026, Công báo số 409 ngày 18-07-2026 (thay TT 14/2015 + TT 17/2021).
// Nguồn đã đọc: bản PDF Công báo trong kho oz-wiki-plhq (raw/download/congbaocdn.chinhphu.vn/2026/7/18/85-2026-tt-btc.pdf,
// sha256 dưới đây). `trich` là NGUYÊN VĂN; `scripts/check-legal-basis.mjs --text=<văn bản trích từ PDF>` kiểm từng câu.
//
// ĐIỀU KHÔNG ĐƯỢC NÓI. Điều 6.1 chỉ ghi "sử dụng các tài liệu sau: a) … b) … c) … d) …". Văn bản KHÔNG có cụm "theo thứ tự" hay
// "ưu tiên" — nên module chỉ nói "liệt kê a→d", không tự khẳng định thứ tự ưu tiên pháp lý. Nếu Quy trình của Cục Hải quan
// (Điều 17.1) quy định thứ tự thì bổ sung sau, kèm nguồn.

const TT85 = {
  soHieu: '85/2026/TT-BTC',
  ten: 'Quy định về phân loại hàng hoá, phân tích để phân loại hàng hoá xuất khẩu, nhập khẩu',
  coQuan: 'Bộ Tài chính',
  ngayBanHanh: '2026-06-30',
  hieuLucTu: '2026-09-15',
  congBao: 'Công báo số 409 ngày 18-07-2026',
  thay: ['14/2015/TT-BTC', '17/2021/TT-BTC'],
  sha256Pdf: '652932cd3e3dda1dd498a46cdddb9fe2be61daada3def3452c045eb400d4fdfe',
};

/**
 * Điều khoản được phép trích. Khoá = "điều.khoản[.điểm]". `trich` nguyên văn (các đoạn cách nhau bằng "…" là lược).
 * Thêm điều khoản mới = thêm vào đây + chạy check-legal-basis.
 */
const CLAUSES = {
  '3.1': {
    dieu: '3', khoan: '1', trang: 3,
    trich: 'Trường hợp cơ quan hải quan không đủ cơ sở để xác định tính chính xác việc phân loại hàng hóa của người khai hải quan thì thực hiện phân tích, giám định hàng hóa',
  },
  '3.3': {
    dieu: '3', khoan: '3', trang: 3,
    trich: 'người khai hải quan có thể sử dụng các dịch vụ giám định hàng hóa của các tổ chức giám định theo quy định của pháp luật … và chịu trách nhiệm về tính chính xác, hợp pháp của tài liệu cung cấp',
  },
  '4.1': { dieu: '4', khoan: '1', trang: 4, trich: 'Một mặt hàng có một mã số duy nhất theo Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam.' },
  '4.2.b': { dieu: '4', khoan: '2', diem: 'b', trang: 4, trich: 'Danh mục hàng hoá xuất khẩu, nhập khẩu Việt Nam' },
  '4.2.c': { dieu: '4', khoan: '2', diem: 'c', trang: 4, trich: 'Biểu thuế xuất khẩu, Biểu thuế nhập khẩu' },
  '4.2.d': {
    dieu: '4', khoan: '2', diem: 'd', trang: 4,
    trich: '6 (sáu) quy tắc tổng quát giải thích việc phân loại hàng hóa theo Hệ thống hài hoà mô tả và mã hoá hàng hóa',
  },
  '5.2': {
    dieu: '5', khoan: '2', trang: 4,
    trich: 'Kết quả phân loại hàng hóa được sử dụng để áp dụng mức thuế đối với một mặt hàng trên cơ sở thực hiện quy định tại các Biểu thuế áp dụng đối với hàng hóa xuất khẩu, nhập khẩu có hiệu lực tại thời điểm đăng ký tờ khai',
  },
  '6.1': {
    dieu: '6', khoan: '1', trang: 4,
    trich: 'nhưng chưa xác định được mã số duy nhất theo Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam thì sử dụng các tài liệu sau',
  },
  '6.1.a': { dieu: '6', khoan: '1', diem: 'a', trang: 4, trich: 'Chú giải chi tiết Danh mục HS' },
  '6.1.b': { dieu: '6', khoan: '1', diem: 'b', trang: 4, trich: 'Tuyển tập ý kiến phân loại của WCO' },
  '6.1.c': { dieu: '6', khoan: '1', diem: 'c', trang: 4, trich: 'Chú giải bổ sung Danh mục AHTN' },
  '6.1.d': { dieu: '6', khoan: '1', diem: 'd', trang: 5, trich: 'Cơ sở dữ liệu về Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam' },
  '6.2': {
    dieu: '6', khoan: '2', trang: 5,
    trich: 'áp dụng trực tiếp mô tả hàng hóa theo Danh mục HS, Danh mục AHTN để phân loại',
  },
  '6.3': {
    dieu: '6', khoan: '3', trang: 5,
    trich: 'chưa đủ cơ sở để xác định tên gọi, mô tả hàng hóa theo Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam thì được sử dụng các tiêu chí, tiêu chuẩn, quy chuẩn do cơ quan, tổ chức, đơn vị có thẩm quyền ban hành',
  },
  '6.4': {
    dieu: '6', khoan: '4', trang: 5,
    trich: 'thì thực hiện theo Danh mục hàng hoá xuất khẩu, nhập khẩu Việt Nam và pháp luật về hải quan',
  },
  '8': {
    dieu: '8', trang: 6,
    trich: 'Hàng hóa là máy móc, thiết bị ở dạng chưa lắp ráp hoặc tháo rời thường do yêu cầu đóng gói, bảo quản hoặc vận chuyển thực hiện phân loại theo quy tắc 2a của 6 (sáu) quy tắc tổng quát giải thích Hệ thống HS',
  },
  // 9.1, 9.2.b, 10.1.d thêm 17/10/2026 (#337, gói căn cứ /api/evidence-pack); kiểm bằng check-legal-basis với
  // tests/fixtures/legal/tt85-2026-cong-bao-409.txt (pdftotext từ đúng PDF có sha256 ở TT85.sha256Pdf).
  '9.1': {
    dieu: '9', khoan: '1', trang: 6,
    trich: 'Hồ sơ đăng ký Danh mục: … Danh mục máy móc, thiết bị; các chi tiết, linh kiện rời của máy móc, thiết bị … Phiếu theo dõi trừ lùi',
  },
  '9.2.b': {
    dieu: '9', khoan: '2', diem: 'b', trang: 6,
    trich: 'Người khai hải quan nộp hồ sơ đăng ký Danh mục quy định tại khoản 1 Điều này trước thời điểm đăng ký tờ khai hải quan nhập khẩu lô hàng đầu tiên tại cơ quan hải quan nơi thuận tiện nhất',
  },
  '10.1.d': {
    dieu: '10', khoan: '1', diem: 'd', trang: 8,
    trich: 'Tài liệu kỹ thuật của hàng hóa hoặc bản phân tích thành phần sản phẩm (đối với trường hợp không khai thác được trên hệ thống)',
  },
};

const refOf = (c) => `Điều ${c.dieu}${c.khoan ? ` khoản ${c.khoan}` : ''}${c.diem ? ` điểm ${c.diem}` : ''} ${TT85.soHieu}`;

/** Trích một điều khoản. Id lạ → ném lỗi (không có trích dẫn tự do). */
function cite(id) {
  const c = CLAUSES[id];
  if (!c) throw new Error(`legal-basis: điều khoản không có trong danh sách được phép: ${id}`);
  return { id, vanBan: TT85.soHieu, dieu: c.dieu, ...(c.khoan ? { khoan: c.khoan } : {}), ...(c.diem ? { diem: c.diem } : {}), tham_chieu: refOf(c), trang: c.trang, trich: c.trich };
}

// ── TT 121/2025/TT-BTC: chỉ tiêu thông tin tờ khai (job L0d, #548) ───────────────────────────────────────────────────────────
// TT 121 không trích theo điều/khoản mà theo CHỈ TIÊU của mẫu số 01 (tờ khai điện tử nhập khẩu) / mẫu số 02 (tờ khai điện tử
// đối với hàng hóa xuất khẩu) Phụ lục II ban hành kèm TT 38/2015/TT-BTC, đã được sửa đổi, bổ sung tại Phụ lục I TT 39/2018/TT-BTC;
// TT 121 sửa tiếp ở khoản 2 Phụ lục I của nó ("Sửa đổi một số chỉ tiêu thông tin tại mẫu số 01, mẫu số 02 … Phụ lục II ban hành
// kèm Thông tư 38/2015/TT-BTC đã được sửa đổi, bổ sung tại Phụ lục I Thông tư 39/2018/TT-BTC như sau", Công báo tr. 133).
// Nguồn đã đọc: PDF Công báo số 60 ngày 27-01-2026 (oz-wiki-plhq raw/download/congbaocdn.chinhphu.vn/2026/1/29/121-2025-tt-btc.pdf,
// sha256 dưới đây). Bản chữ: tests/fixtures/legal/tt121-2025-cong-bao-60-trich.txt (pdftotext -layout cùng PDF). Kiểm:
//   node scripts/check-legal-basis.mjs --van-ban=121/2025/TT-BTC --text=tests/fixtures/legal/tt121-2025-cong-bao-60-trich.txt
// ĐIỀU KHÔNG ĐƯỢC NÓI. Chỉ tiêu 1.78 KHÔNG nói giới hạn 200 ký tự — đó là giới hạn ô của hệ thống VNACCS/ECUS, không phải chữ
// TT 121; nơi nào cần nói "≤ 200 ký tự" ghi là "giới hạn ô của hệ thống", không gắn vào citeChiTieu. Giới hạn 100 ký tự chỉ có ở
// phần Lưu ý của chỉ tiêu 1.68 "Phần ghi chú".
const TT121 = {
  soHieu: '121/2025/TT-BTC',
  ten: 'Sửa đổi, bổ sung một số điều của các Thông tư quy định về thủ tục hải quan, kiểm tra, giám sát hải quan, thuế xuất khẩu, thuế nhập khẩu và quản lý thuế đối với hàng hoá xuất khẩu, nhập khẩu',
  coQuan: 'Bộ Tài chính',
  ngayBanHanh: '2025-12-18',
  hieuLucTu: '2026-02-01',
  congBao: 'Công báo số 60 ngày 27-01-2026',
  sua: ['38/2015/TT-BTC', '39/2018/TT-BTC'],
  sha256Pdf: 'a210244bdded36cc9d5ca7b7b7f00c0d53f3623c2dda75b3ee5fbf4462a92ead',
};
const MAU_TT121 = {
  '01': 'Tờ khai điện tử nhập khẩu',
  '02': 'Tờ khai điện tử đối với hàng hóa xuất khẩu',
};

/**
 * Chỉ tiêu được phép trích. Khoá = "<chỉ tiêu>.<điểm>" hoặc "<chỉ tiêu>.luuY.<tên>" (gạch đầu dòng trong phần "Lưu ý").
 * `trich` NGUYÊN VĂN từng chữ, từng dấu (kiểm ở chế độ NGUYEN_VAN: chỉ gộp khoảng trắng/ngắt dòng, bỏ dòng đầu trang Công báo).
 * "…" là lược; "..." trong 1.68.8 là dấu chấm lửng CÓ TRONG văn bản (chỗ người khai điền số). `trang` = số trang Công báo in ở
 * đầu trang chứa câu (câu vắt trang ghi trang bắt đầu); đã đối chiếu PDF.
 */
const CHI_TIEU_TT121 = {
  '1.68.8': {
    mau: '01', chiTieu: '1.68', tenChiTieu: 'Phần ghi chú', diem: '8', trang: 141,
    trich: 'khai “đề nghị giải phóng hàng, stt ... giống stt ... tại tk ... đang chờ KQPTPL” tại chỉ tiêu “Ghi chú” trên tờ khai hải quan',
  },
  '1.68.luuY.100kyTu': {
    mau: '01', chiTieu: '1.68', tenChiTieu: 'Phần ghi chú', luuY: '100kyTu', trang: 141,
    trich: 'Trường hợp vượt quá giới hạn cho phép (100 ký tự) thì các nội dung tiếp theo được ghi vào ô “Số hiệu, ký hiệu”, “Khai chi tiết trị giá”, “Mô tả hàng hóa”',
  },
  '1.68.luuY.hys': {
    mau: '01', chiTieu: '1.68', tenChiTieu: 'Phần ghi chú', luuY: 'hys', trang: 142,
    trich: 'Trường hợp vượt quá giới hạn ký tự tại các ô nêu trên thì sử dụng nghiệp vụ HYS để đính kèm các nội dung cần khai báo tiếp',
  },
  '1.68.luuY.ngan': {
    mau: '01', chiTieu: '1.68', tenChiTieu: 'Phần ghi chú', luuY: 'ngan', trang: 142,
    trich: 'Trường hợp có nhiều nội dung cần ghi chú tại ô này thì mỗi nội dung được ngăn cách bởi dấu “;”',
  },
  '1.78.1': {
    mau: '01', chiTieu: '1.78', tenChiTieu: 'Mô tả hàng hóa', diem: '1', trang: 143,
    trich: 'Ghi rõ tên hàng, nhãn hiệu, quy cách phẩm chất, thông số kĩ thuật, thành phần, hàm lượng, tính chất lý hóa, cấu tạo, model, kí/mã hiệu, đặc tính, công dụng quy cách đóng gói, nhà sản xuất và các tiêu chí khác được sử dụng làm căn cứ xác định mã số của hàng hóa theo hợp đồng thương mại và tài liệu khác liên quan đến lô hàng',
  },
  '1.78.luuY.tenHang': {
    mau: '01', chiTieu: '1.78', tenChiTieu: 'Mô tả hàng hóa', luuY: 'tenHang', trang: 144,
    trich: 'Tên hàng hóa được khai bằng tiếng Việt hoặc tiếng Anh',
  },
  '1.78.3': {
    mau: '01', chiTieu: '1.78', tenChiTieu: 'Mô tả hàng hóa', diem: '3', trang: 145,
    trich: 'Trường hợp áp dụng kết quả phân tích, phân loại của lô hàng cùng tên hàng, thành phần, tính chất lý hóa, tính năng, công dụng, nhập khẩu từ cùng một nhà sản xuất đã được thông quan trước đó thì ghi số/ngày văn bản thông báo',
  },
  '2.69.1': {
    mau: '02', chiTieu: '2.69', tenChiTieu: 'Mô tả hàng hóa', diem: '1', trang: 151,
    trich: 'Khai rõ tên hàng, quy cách phẩm chất, thông số kĩ thuật, thành phần, hàm lượng, tính chất lý hóa, cấu tạo, model, kí/mã hiệu, đặc tính, công dụng, quy cách đóng gói, nhà sản xuất của hàng hóa và các tiêu chí khác được sử dụng làm căn cứ xác định mã số theo hợp đồng thương mại và tài liệu khác liên quan đến lô hàng',
  },
  '2.69.2': {
    mau: '02', chiTieu: '2.69', tenChiTieu: 'Mô tả hàng hóa', diem: '2', trang: 151,
    trich: 'Khai mã nước xuất xứ của hàng hóa xuất khẩu theo quy tắc: mô tả hàng hóa#&mã nước xuất xứ',
  },
  '2.69.3': {
    mau: '02', chiTieu: '2.69', tenChiTieu: 'Mô tả hàng hóa', diem: '3', trang: 151,
    trich: 'Trường hợp áp dụng kết quả phân tích, phân loại của lô hàng cùng tên hàng, thành phần, tính chất lý hóa, tính năng, công dụng, xuất khẩu từ cùng một nhà sản xuất đã được thông quan trước đó thì ghi số/ngày văn bản thông báo',
  },
};

/**
 * Hoá chất nhập khẩu: khai báo áp theo chương 28, 29 của mã; hoá chất có điều kiện áp theo chất và mục đích nhập. Nguồn đã đọc: PDF Công báo dưới đây (sha256), bản chữ
 * tests/fixtures/legal/nd26-2026-cong-bao-78-trich.txt (pdftotext -layout). Kiểm:
 *   node scripts/check-legal-basis.mjs --van-ban=26/2026/NĐ-CP --text=tests/fixtures/legal/nd26-2026-cong-bao-78-trich.txt
 */
const ND26 = {
  soHieu: '26/2026/NĐ-CP',
  ten: 'Quy định chi tiết và hướng dẫn thi hành một số điều của Luật Hóa chất về quản lý hoạt động hóa chất và hóa chất nguy hiểm trong sản phẩm, hàng hóa',
  coQuan: 'Chính phủ',
  ngayBanHanh: '2026-01-17',
  hieuLucTu: '2026-01-17',
  congBao: 'Công báo số 78 ngày 02-02-2026',
  url: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-26-2026-nd-cp-468804.htm',
  sha256Pdf: 'e75a28f83e47aaf86858859afa42da0677deac34f82f926b996b095c0d7656d6',
};
const DIEU_KHOAN_ND26 = {
  '6.1': {
    dieu: '6', khoan: '1', trang: 8,
    trich: 'Tổ chức, cá nhân nhập khẩu hóa chất thuộc các chương 28 và chương 29 của Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam do Bộ trưởng Bộ Tài chính ban hành phải có trách nhiệm thực hiện khai báo hóa chất nhập khẩu trước khi thông quan qua Cổng thông tin một cửa quốc gia.',
  },
  '6.1-7': {
    dieu: '6', khoan: '1, 7', trang: 8,
    trich: 'phải có trách nhiệm thực hiện khai báo hóa chất nhập khẩu trước khi thông quan qua Cổng thông tin một cửa quốc gia. … a) Nhập khẩu hóa chất cần kiểm soát đặc biệt khi đã được cơ quan có thẩm quyền cấp Giấy phép nhập khẩu; … c) Nhập khẩu dưới 10 kg hoá chất thuộc khoản 1 Điều này;',
  },
  '10.2-4': {
    dieu: '10', khoan: '2, 3, 4', trang: 16,
    trich: '2. Tổ chức chỉ được nhập khẩu hóa chất có điều kiện với mục đích kinh doanh theo Giấy chứng nhận đủ điều kiện kinh doanh hóa chất có điều kiện do cơ quan có thẩm quyền cấp. 3. Tổ chức, cá nhân nhập khẩu hoá chất có điều kiện với mục đích sử dụng của tổ chức, cá nhân đó phải công bố mục đích sử dụng hoá chất trên Cơ sở dữ liệu chuyên ngành hoá chất và không cần Giấy chứng nhận đủ điều kiện sản xuất, kinh doanh hóa chất có điều kiện. 4. Ngoài hồ sơ theo pháp luật về hải quan, khi xuất khẩu, nhập khẩu hóa chất có điều kiện với mục đích kinh doanh, tổ chức phải có Giấy chứng nhận đủ điều kiện sản xuất hóa chất có điều kiện hoặc Giấy chứng nhận đủ điều kiện kinh doanh hóa chất có điều kiện do cơ quan có thẩm quyền cấp.',
  },
  '14.2': {
    dieu: '14', khoan: '2', trang: 20,
    trich: 'Tổ chức, cá nhân xuất khẩu, nhập khẩu hóa chất cần kiểm soát đặc biệt phải có Giấy phép do cơ quan có thẩm quyền cấp Giấy phép xuất khẩu, nhập khẩu hóa chất cần kiểm soát đặc biệt là điều kiện để thông quan khi xuất khẩu, nhập khẩu hóa chất cần kiểm soát đặc biệt.',
  },
  // Con số phần trăm của khoản 2 không chép vào kho (dấu phần trăm); người dùng đọc số ở câu dẫn.
  '21.2-6': {
    dieu: '21', khoan: '2, 6', trang: 33,
    trich: '2. Miễn trừ cấp Giấy phép xuất khẩu, nhập khẩu đối hóa chất cần kiểm … 6. Miễn trừ cấp Giấy chứng nhận sản xuất, kinh doanh đối với hóa chất có điều kiện và Giấy phép sản xuất, kinh doanh, xuất khẩu, nhập khẩu đối với hóa chất cần kiểm soát đặc biệt trong trường hợp hóa chất có điều kiện, hóa chất cần kiêm soát đặc biệt chứa trong các sản phẩm sau đây:',
  },
};
/** Luật Hoá chất: PDF bản ký và bản Công báo đều là ảnh chụp, nên bản chữ tests/fixtures/legal/luat69-2025-ban-chup-trich.txt chép tay từ ảnh trang 10. */
const LUAT69 = {
  soHieu: '69/2025/QH15',
  ten: 'Luật Hóa chất',
  coQuan: 'Quốc hội',
  ngayBanHanh: '2025-06-14',
  hieuLucTu: '2026-01-01',
  congBao: 'Công báo số 975 + 976 ngày 25-07-2025',
  url: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/7/69qh.signed.pdf',
  sha256Pdf: '181ecc84b5a0556cfc290177adf6d34a609d9c89fe9e6964485a109d38f79fe9',
};
const DIEU_KHOAN_LUAT69 = {
  'luat-12.3-4': {
    dieu: '12', khoan: '3, 4', trang: 10,
    trich: 'c) Tổ chức, cá nhân sử dụng hóa chất cần kiểm soát đặc biệt đã thực hiện công bố loại hóa chất và mục đích sử dụng hóa chất trên Cơ sở dữ liệu chuyên ngành hóa chất được nhập khẩu hóa chất cần kiểm soát đặc biệt theo Giấy phép nhập khẩu hóa chất cần kiểm soát đặc biệt để phục vụ mục đích sử dụng của tổ chức, cá nhân đó. … b) Giấy phép xuất khẩu hóa chất cần kiểm soát đặc biệt, Giấy phép nhập khẩu hóa chất cần kiểm soát đặc biệt được cấp cho từng hóa đơn xuất khẩu, hóa đơn nhập khẩu và có thời hạn 06 tháng kể từ ngày cấp;',
  },
};
/**
 * Khí lạnh và chất làm suy giảm tầng ô-dôn. NĐ 06/2022 đọc ở bản hợp nhất 112/2026/VBHN-NĐ-BNNMT (đã sửa bởi 119/2025, 83/2026, 112/2026, 396/2026/NĐ-CP); TT 01/2022 đọc ở bản hợp nhất
 * 11/VBHN-BNNMT ngày 20-6-2025 (đã sửa bởi 08/2025/TT-BNNMT). `trang` là trang của tệp PDF. Kiểm:
 *   node scripts/check-legal-basis.mjs --van-ban=06/2022/NĐ-CP --text=tests/fixtures/legal/nd06-2022-vbhn-112-2026-trich.txt
 *   node scripts/check-legal-basis.mjs --van-ban=01/2022/TT-BTNMT --text=tests/fixtures/legal/tt01-2022-vbhn-trich.txt
 */
const ND06 = {
  soHieu: '06/2022/NĐ-CP',
  ten: 'Quy định giảm nhẹ phát thải khí nhà kính và bảo vệ tầng ô-dôn',
  coQuan: 'Chính phủ',
  ngayBanHanh: '2022-01-07',
  hieuLucTu: '2022-01-07',
  congBao: 'Văn bản hợp nhất 112/2026/VBHN-NĐ-BNNMT ngày 03-11-2026',
  url: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/11/112-vbhn-bnnmt.signed.pdf',
  sha256Pdf: '6a8548ca178748e29db3f5c37df91806e47b3cdfdbe328842ff549a7fefadb7c',
};
const DIEU_KHOAN_ND06 = {
  'nd06-22.4': {
    dieu: '22', khoan: '4', trang: 34,
    trich: 'Chất Methyl bromide chỉ được nhập khẩu cho mục đích khử trùng và kiểm dịch hàng hóa.',
  },
  'nd06-22.5': {
    dieu: '22', khoan: '5', trang: 34,
    trich: 'Danh mục cấm sản xuất, nhập khẩu các chất được kiểm soát và thiết bị, sản phẩm có chứa hoặc sản xuất từ chất được kiểm soát theo cam kết thực hiện điều ước quốc tế về bảo vệ tầng ô-dôn mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên quy định tại Danh mục số 01 Phụ lục VI ban hành kèm theo Nghị định này; … c) Thủ tướng Chính phủ xem xét quyết định cho phép nhập khẩu các chất được kiểm soát',
  },
  // Chú thích 1 của Danh mục số 01 Phụ lục VI.
  'nd06-dm01': {
    dieu: '22', khoan: '5', trang: 166,
    trich: 'Trường hợp có sự khác biệt, không thống nhất trong việc phân loại và xác định mã số hàng hóa đối với các hàng hóa thuộc Danh mục này, việc xác định mã số hàng hóa thực hiện theo quy định của pháp luật về hải quan.',
  },
  'nd06-24.1': {
    dieu: '24', khoan: '1', trang: 36,
    trich: 'Đối tượng phải đăng ký sử dụng các chất được kiểm soát bao gồm: … b) Tổ chức có hoạt động xuất khẩu, nhập khẩu chất được kiểm soát; c) Tổ chức sản xuất, nhập khẩu thiết bị, sản phẩm có chứa hoặc sản xuất từ chất được kiểm soát;',
  },
  'nd06-25.1': {
    dieu: '25', khoan: '1', trang: 38,
    trich: 'Hạn ngạch sản xuất, nhập khẩu áp dụng cho các chất quy định tại điểm e khoản 1 Điều 22 không vượt quá tổng lượng tiêu thụ quốc gia quy định tại khoản 3 Điều 22; các chất quy định khoản 1 Điều 23 không vượt quá tổng lượng tiêu thụ quốc gia quy định tại điểm c khoản 3 Điều 23 Nghị định này.',
  },
  'nd06-26.5': {
    dieu: '26', khoan: '5', trang: 40,
    trich: 'Thông báo phân bổ, điều chỉnh, bổ sung hạn ngạch nhập khẩu là cơ sở để cơ quan hải quan kiểm soát, giải quyết thủ tục hải quan đối với các chất được kiểm soát nhập khẩu.',
  },
  'nd06-29.1': {
    dieu: '29', khoan: '1', trang: 44,
    trich: 'quản lý, cấp phép xuất khẩu, nhập khẩu chất Methyl bromide cho mục đích quy định tại khoản 4 Điều 22 Nghị định này;',
  },
};
const TT01 = {
  soHieu: '01/2022/TT-BTNMT',
  ten: 'Quy định chi tiết thi hành Luật Bảo vệ môi trường về ứng phó với biến đổi khí hậu',
  coQuan: 'Bộ Tài nguyên và Môi trường',
  ngayBanHanh: '2022-01-07',
  hieuLucTu: '2022-01-07',
  congBao: 'Văn bản hợp nhất 11/VBHN-BNNMT ngày 20-6-2025',
  url: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/7/11-vbhn-bnnmt.pdf',
  sha256Pdf: '51f5bf54294e46bcecf4376522b66e6d9200cccfc12f44f78ba22b4aceb26701',
};
const DIEU_KHOAN_TT01 = {
  'tt01-16.2': {
    dieu: '16', khoan: '2', trang: 14,
    trich: 'a) Tuân thủ biện pháp quản lý và thời hạn áp dụng đối với các chất được kiểm soát quy định tại Phụ lục III.2 và Phụ lục III.3 ban hành kèm theo Thông tư này; b) Ghi rõ thông tin mô tả từng chất khi thực hiện nhập khẩu đối với các chất được kiểm soát có cùng mã số hàng hóa (mã HS) trên tờ khai hải quan khi thực hiện thủ tục hải quan;',
  },
};
const VAN_BAN_HOA_CHAT = [[ND26, DIEU_KHOAN_ND26], [LUAT69, DIEU_KHOAN_LUAT69], [ND06, DIEU_KHOAN_ND06], [TT01, DIEU_KHOAN_TT01]];
/** Trích một điều khoản về hoá chất, chất được kiểm soát (khoá của các bảng trong VAN_BAN_HOA_CHAT). */
function trichDanHoaChat(id) {
  const [vb, dk] = VAN_BAN_HOA_CHAT.find(([, m]) => m[id]); const c = dk[id];
  return { id, vanBan: vb.soHieu, tenVanBan: vb.ten, ...c, tham_chieu: `Điều ${c.dieu} khoản ${c.khoan} ${vb.soHieu}`, congBao: vb.congBao, url: vb.url };
}

/** Nhập khẩu thuốc lá điếu, xì gà: 292/2026/NĐ-CP (Công báo số 456 ngày 03-08-2026); 37/2013/TT-BCT (Công báo số 179 + 180 ngày 08-02-2014), sửa đổi bởi 07/2026/TT-BCT (Công báo số 147 ngày 12-03-2026, hiệu lực 10-4-2026); 67/2013/NĐ-CP. Chữ "…" sau số 100 ở Điều 1 khoản 1 07/2026/TT-BCT là ký hiệu phần trăm của bản gốc. */
const DIEU_KHOAN_THUOC_LA = [
  { vanBan: '37/2013/TT-BCT', dieu: '5', khoan: '2', trang: 16, url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-37-2013-tt-bct-4347.htm', trich: 'Phù hợp với cam kết của Việt Nam tại WTO về cơ chế thương mại nhà nước, chỉ thương nhân được Bộ Công Thương chỉ định theo quy định tại Điều 6 của Thông tư này mới được phép nhập khẩu thuốc lá điếu, xì gà.' },
  { vanBan: '07/2026/TT-BCT', dieu: '1', khoan: '1', trang: 3, url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-07-2026-tt-bct-469019.htm', trich: 'Bộ Công Thương chỉ định các thương nhân có Giấy phép sản xuất sản phẩm thuốc lá và do Nhà nước nắm giữ 100 … vốn điều lệ là thương nhân nhập khẩu thuốc lá điếu, xì gà theo cơ chế thương mại nhà nước.' },
  { vanBan: '07/2026/TT-BCT', dieu: '1', khoan: '2', trang: 3, url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-07-2026-tt-bct-469019.htm', trich: 'Thương nhân có Giấy phép sản xuất sản phẩm thuốc lá phải trực tiếp thực hiện nhập khẩu thuốc lá điếu, xì gà, không được ủy quyền, ủy thác cho thương nhân khác thực hiện' },
  { vanBan: '07/2026/TT-BCT', dieu: '3', khoan: '1', trang: 3, url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-07-2026-tt-bct-469019.htm', trich: 'Khi làm thủ tục nhập khẩu, ngoài hồ sơ nhập khẩu theo quy định của cơ quan Hải quan, thương nhân phải xuất trình cho cơ quan Hải quan 01 (một) bản chính Đơn đăng ký nhập khẩu tự động thuốc lá điếu, xì gà đã được Cơ quan cấp phép xác nhận hoặc nộp Đơn đăng ký nhập khẩu tự động thuốc lá điếu, xì gà đã được Cơ quan cấp phép xác nhận cho cơ quan Hải quan thông qua Hệ thống xử lý dữ liệu điện tử hải quan' },
  { vanBan: '292/2026/NĐ-CP', dieu: '7', khoan: '1', trang: 18, url: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-292-2026-nd-cp-470149.htm', trich: 'Danh mục hàng hóa xuất khẩu, nhập khẩu theo phương thức chỉ định thương nhân quy định tại Phụ lục II ban hành kèm theo Nghị định này.' },
  { vanBan: '67/2013/NĐ-CP', dieu: '31', khoan: '3', trang: 51, url: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-67-2013-nd-cp-1016.htm', trich: 'Doanh nghiệp có Giấy phép sản xuất sản phẩm thuốc lá nhập khẩu thuốc lá vào Việt Nam để nghiên cứu sản xuất thử phải được phép của Bộ Công Thương.' },
];

/**
 * Việc phải làm của các danh mục mà cột chính sách chỉ gọi tên ("Mỹ phẩm XK, NK", "Xăng dầu"). Bản trích và sha256 của từng nguồn: tests/fixtures/legal/nghia-vu-cot-chinh-sach-trich.txt. Kiểm:
 *   node scripts/check-legal-basis.mjs --van-ban=09/2024/TT-BYT --text=tests/fixtures/legal/nghia-vu-cot-chinh-sach-trich.txt
 */
const luatDuoc = { vanBan: 'Luật Dược (văn bản hợp nhất 208/VBHN-VPQH)', url: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/12/208-vbhn-vpqh.signed.pdf' };
const nd163 = { vanBan: '163/2025/NĐ-CP', dieu: '83', url: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-163-2025-nd-cp-45343.htm' };
const tt06 = { vanBan: '06/2011/TT-BYT', url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-06-2011-tt-byt-7816.htm' };
const nd83 = { vanBan: '83/2014/NĐ-CP (văn bản hợp nhất 17/VBHN-BCT)', url: 'https://congbao.chinhphu.vn/van-ban/van-ban-hop-nhat-so-17-vbhn-bct-36376.htm' };
const DIEU_KHOAN_NGHIA_VU = {
  daDangKy: { ...luatDuoc, dieu: '60', khoan: '1', trich: 'Thuốc, nguyên liệu làm thuốc là dược chất đã có giấy đăng ký lưu hành tại Việt Nam, nguyên liệu làm thuốc là dược chất để sản xuất thuốc theo hồ sơ đăng ký thuốc đã có giấy đăng ký lưu hành thuốc tại Việt Nam được nhập khẩu mà không phải thực hiện việc cấp phép nhập khẩu, trừ thuốc, nguyên liệu làm thuốc quy định tại khoản 4 Điều này.' },
  kiemSoatDacBiet: { ...luatDuoc, dieu: '60', khoan: '4', trich: 'Thuốc phải kiểm soát đặc biệt phải thực hiện việc cấp phép xuất khẩu, nhập khẩu và chỉ được xuất khẩu, nhập khẩu không quá số lượng được ghi trong giấy phép.' },
  thongQuanThuoc: { ...nd163, khoan: '2', trich: 'phải nộp các giấy tờ sau khi thông quan xuất khẩu, nhập khẩu thuốc, nguyên liệu làm thuốc: … Giấy chứng nhận đủ điều kiện kinh doanh dược của cơ sở nhập khẩu … c) Nộp bản chính hoặc bản sao Phiếu kiểm nghiệm cho từng lô thuốc, nguyên liệu làm thuốc nhập khẩu' },
  thongQuanDuocLieu: { ...nd163, khoan: '3', trich: 'Thông quan nhập khẩu dược liệu, bán thành phẩm dược liệu có giấy đăng ký lưu hành hoặc chưa có giấy đăng ký lưu hành tại Việt Nam … Giấy chứng nhận đủ điều kiện kinh doanh dược … giấy đăng ký lưu hành … giấy phép nhập khẩu dược liệu; … Phiếu kiểm nghiệm của cơ sở sản xuất cho từng lô dược liệu' },
  theoCongDung: { vanBan: '09/2024/TT-BYT', dieu: '3', khoan: '3', url: 'https://vcci.com.vn/legal-document/09-2024-tt-byt', trich: 'sử dụng làm thuốc, nguyên liệu làm thuốc thì phải áp dụng quy định theo pháp luật về dược; trường hợp sử dụng với mục đích khác thì áp dụng quy định pháp luật khác có liên quan.' },
  congBoMyPham: { ...tt06, dieu: '3', khoan: '1', trich: 'chỉ được phép đưa mỹ phẩm ra lưu thông khi đã được cơ quan quản lý nhà nước có thẩm quyền cấp số tiếp nhận Phiếu công bố sản phẩm mỹ phẩm' },
  noiCongBoMyPham: { ...tt06, dieu: '7', khoan: '1', diem: 'a', trich: 'Đối với mỹ phẩm nhập khẩu: Tổ chức, cá nhân chịu trách nhiệm đưa sản phẩm ra thị trường nộp hồ sơ công bố sản phẩm mỹ phẩm tại Cục Quản lý dược - Bộ Y tế' },
  hanCongBoMyPham: { ...tt06, dieu: '10', trich: 'Số tiếp nhận Phiếu công bố sản phẩm mỹ phẩm có giá trị 05 năm kể từ ngày cấp.' },
  boXuatTrinhPhieu: { vanBan: '155/2018/NĐ-CP', dieu: '12', khoan: '2', diem: 'c', url: 'https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-155-2018-nd-cp-27636.htm', trich: 'Bãi bỏ một số quy định của Thông tư số 06/2011/TT-BYT ngày 25 tháng 01 năm 2011 của Bộ Y tế quy định về quản lý mỹ phẩm: … c) Khoản 1 Điều 35.' },
  dauMoiXangDau: { ...nd83, dieu: '7', trich: 'Thương nhân có đủ các điều kiện quy định dưới đây được Bộ Công Thương cấp … Giấy xác nhận đủ điều kiện làm thương nhân đầu mối kinh doanh xăng dầu' },
  nopLanDau: { vanBan: '69/2016/TT-BTC', dieu: '7', khoan: '1', diem: 'g', url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-69-2016-tt-btc-19736.htm', trich: 'Trường hợp Thương nhân làm thủ tục lần đầu tại Chi cục Hải quan thì nộp thêm các giấy tờ sau … g.1) Giấy phép kinh doanh xuất khẩu, nhập khẩu xăng dầu: 01 bản chụp' },
  nhaMayXangDau: { ...nd83, dieu: '11', khoan: '1', trich: 'Việc nhập khẩu nguyên liệu và thành phẩm xăng dầu phải theo kế hoạch đã được Bộ Công Thương xác nhận' },
};

const refChiTieu = (m) => `Chỉ tiêu ${m.chiTieu}${m.diem ? ` điểm (${m.diem})` : m.luuY ? ' phần “Lưu ý”' : ''} mẫu số ${m.mau} Phụ lục II Thông tư 38/2015/TT-BTC (sửa đổi bởi TT 39/2018/TT-BTC, TT ${TT121.soHieu})`;

/** Trích một chỉ tiêu tờ khai (TT 121/2025). Id lạ → ném lỗi (không có trích dẫn tự do). */
function citeChiTieu(id) {
  const m = CHI_TIEU_TT121[id];
  if (!m) throw new Error(`legal-basis: chỉ tiêu không có trong danh sách được phép: ${id}`);
  return {
    id, vanBan: TT121.soHieu, vanBanGoc: '38/2015/TT-BTC', mau: m.mau, tenMau: MAU_TT121[m.mau], chiTieu: m.chiTieu, tenChiTieu: m.tenChiTieu,
    ...(m.diem ? { diem: m.diem } : {}), ...(m.luuY ? { luuY: m.luuY } : {}), tham_chieu: refChiTieu(m), trang: m.trang, trich: m.trich,
  };
}

// Dòng đầu trang của bản pdftotext Công báo ("CÔNG BÁO/Số 60/Ngày 27-01-2026   141") và dòng mốc của tệp trích trong kho.
const DONG_DAU_TRANG = /^\s*CÔNG BÁO\/Số \d+\/Ngày \d{2}-\d{2}-\d{4}\s+\d+\s*$/;
const DONG_MOC = /^(#|###) /;
const gopKhoang = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * Kiểm mỗi `trich` có trong văn bản. `cheDo`:
 *  - 'NGUYEN_VAN' (TT 121): từng chữ, từng dấu; chỉ gộp khoảng trắng/ngắt dòng; bỏ dòng đầu trang + dòng mốc; các đoạn giữa "…"
 *    phải xuất hiện ĐÚNG THỨ TỰ.
 *  - 'BO_DAU_CAU' (TT 85, như cũ): bỏ mọi ký tự không phải chữ/số, chữ thường; từng đoạn có mặt.
 * @returns {{id: string, ok: boolean, thieu: string[]}[]}
 */
function kiemNguyenVan(entries, text, { cheDo = 'BO_DAU_CAU' } = {}) {
  if (cheDo === 'NGUYEN_VAN') {
    const src = gopKhoang(String(text || '').split('\n').filter((l) => !DONG_DAU_TRANG.test(l) && !DONG_MOC.test(l)).join('\n'));
    return Object.entries(entries).map(([id, c]) => {
      const frags = String(c.trich).split(/…|\.{3,}/).map(gopKhoang).filter((f) => f.length >= 6);
      const thieu = [];
      let from = 0;
      for (const f of frags) {
        const at = src.indexOf(f, from);
        if (at < 0) thieu.push(f); else from = at + f.length;
      }
      return { id, ok: frags.length > 0 && thieu.length === 0, thieu };
    });
  }
  const { squash } = require('./wco-op');
  const src = squash(text);
  return Object.entries(entries).map(([id, c]) => {
    const thieu = String(c.trich).split(/…|\.{3,}/).map(squash).filter((f) => f.length >= 6).filter((f) => !src.includes(f));
    return { id, ok: thieu.length === 0, thieu };
  });
}

/** Sổ văn bản mà scripts/check-legal-basis.mjs kiểm được: số hiệu → { muc, cheDo }. */
const SO_VAN_BAN = {
  [TT85.soHieu]: { muc: CLAUSES, cheDo: 'BO_DAU_CAU', donVi: 'điều khoản' },
  [TT121.soHieu]: { muc: CHI_TIEU_TT121, cheDo: 'NGUYEN_VAN', donVi: 'chỉ tiêu' },
  [ND26.soHieu]: { muc: DIEU_KHOAN_ND26, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
  [LUAT69.soHieu]: { muc: DIEU_KHOAN_LUAT69, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
  [ND06.soHieu]: { muc: DIEU_KHOAN_ND06, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
  [TT01.soHieu]: { muc: DIEU_KHOAN_TT01, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
  '37/2013/TT-BCT': { muc: DIEU_KHOAN_THUOC_LA, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
  '09/2024/TT-BYT': { muc: DIEU_KHOAN_NGHIA_VU, cheDo: 'NGUYEN_VAN', donVi: 'điều khoản' },
};

// Trạng thái từ /api/suggest, /api/classify (cùng bảng — lib/suggest-status.js, lib/classify-guards.js) → ý nghĩa pháp lý.
const STATUS_MAP = {
  RESOLVED_BY_TABLE: 'XAC_DINH_THEO_DIEU_4', // bảng quyết định đã duyệt chốt được mã (người khai vẫn xác nhận)
  REVIEW: 'CHUA_CHOT_CAN_XAC_NHAN', // có gợi ý, người khai chọn/xác nhận
  NEED_FACTS: 'THIEU_DU_KIEN', // thiếu dữ kiện về hàng để áp quy tắc
  NEEDS_EXPERT: 'CHUA_XAC_DINH_DUOC',
  NO_CANDIDATES: 'CHUA_XAC_DINH_DUOC',
};

const KY_TU_PHAN_TRAM_LB = String.fromCharCode(37);

const VAN_BAN_THUE_GTGT = Object.freeze({
  luatGtgt: Object.freeze({
    soHieu: '48/2024/QH15',
    tenHienThi: 'Luật Thuế GTGT',
    tenDayDu: 'Luật Thuế giá trị gia tăng',
    coQuan: 'Quốc hội',
    hieuLucTu: '2025-07-01',
  }),
  nghiDinhGiamGtgt: Object.freeze({
    soHieu: '174/2025/NĐ-CP',
    nhanVietTat: 'NĐ 174/2025/NĐ-CP',
    tenDayDu: 'Quy định chính sách giảm thuế giá trị gia tăng theo Nghị quyết số 204/2025/QH15',
    coQuan: 'Chính phủ',
    hieuLucTu: '2025-07-01',
    mucGiam: '8',
  }),
});

function dinhDangNgayVnTuIso(isoYmd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoYmd || '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(isoYmd || '2026-12-31');
}

/**
 * Trả chuỗi văn bản căn cứ thuế GTGT cho khách và API:
 *  - Chỉ trỏ NĐ 174/2025/NĐ-CP khi chính sách giảm đang còn hiệu lực và dòng hàng áp dụng giảm.
 *    Nghị định hạ thuế suất từ 10 xuống còn 8 (giảm 2 điểm), nên câu là "giảm còn 8", không phải "giảm 8".
 *  - Dòng biểu ghi nhiều mức (`nhieuMuc`, vd "5/8/10"): chỉ riêng mức 8 là do nghị định, các mức khác theo Luật.
 *  - Ngoài hiệu lực hoặc dòng không thuộc diện giảm → trả Luật Thuế GTGT hiện hành.
 */
function trichDanCanCuVat({ dangApDungGiam = false, nhieuMuc = false, validUntil = null } = {}) {
  if (dangApDungGiam) {
    const nd = VAN_BAN_THUE_GTGT.nghiDinhGiamGtgt;
    const han = dinhDangNgayVnTuIso(validUntil || '2026-12-31');
    const muc = `${nd.mucGiam}${KY_TU_PHAN_TRAM_LB}`;
    if (nhieuMuc) return `${VAN_BAN_THUE_GTGT.luatGtgt.tenHienThi}; riêng mức ${muc} theo ${nd.nhanVietTat} cho đến ${han}`;
    return `${nd.nhanVietTat} (giảm còn ${muc} cho đến ${han})`;
  }
  return VAN_BAN_THUE_GTGT.luatGtgt.tenHienThi;
}

const VAN_BAN_THUE_BVMT = Object.freeze({
  luatBvmt: Object.freeze({
    soHieu: '57/2010/QH12',
    tenDayDu: 'Luật Thuế bảo vệ môi trường',
    hieuLucTu: '2012-01-01',
  }),
  bieuThueBvmt: Object.freeze({
    soHieu: '579/2018/UBTVQH14',
    tenDayDu: 'Nghị quyết về Biểu thuế bảo vệ môi trường',
    hieuLucTu: '2019-01-01',
  }),
  nghiQuyetGiamXangDau2026: Object.freeze({
    soHieu: '109/2025/UBTVQH15',
    tenDayDu: 'Thuế bảo vệ môi trường',
    hieuLucTu: '2026-01-01',
  }),
  nghiQuyet0dXangDau2026: Object.freeze({
    soHieu: '19/2026/QH16',
    tenDayDu: 'Về thuế bảo vệ môi trường, thuế giá trị gia tăng, thuế tiêu thụ đặc biệt đối với xăng, dầu và nhiên liệu bay',
    hieuLucTu: '2026-04-16',
  }),
  nghiQuyetKeoDai2026: Object.freeze({
    soHieu: '43/2026/NQ-CP',
    tenDayDu: 'Về việc kéo dài thời hạn áp dụng thuế nhập khẩu ưu đãi, thuế bảo vệ môi trường, thuế giá trị gia tăng đối với xăng, dầu, nguyên liệu sản xuất xăng, dầu và nhiên liệu bay',
    hieuLucTu: '2026-10-01',
    hetHieuLucTu: '2026-12-31',
  }),
  nghiDinhHuongDan: Object.freeze({
    soHieu: '67/2011/NĐ-CP',
    tenDayDu: 'Quy định chi tiết và hướng dẫn thi hành một số điều của Luật Thuế bảo vệ môi trường',
    hieuLucTu: '2012-01-01',
  }),
  nghiDinhSuaDoi69: Object.freeze({
    soHieu: '69/2012/NĐ-CP',
    tenDayDu: 'Sửa đổi, bổ sung Khoản 3 Điều 2 Nghị định số 67/2011/NĐ-CP ngày 08 tháng 8 năm 2011 của Chính phủ quy định chi tiết và hướng dẫn thi hành một số điều của Luật Thuế bảo vệ môi trường',
    hieuLucTu: '2012-11-15',
  }),
  thongTu152: Object.freeze({
    soHieu: '152/2011/TT-BTC',
    tenDayDu: 'Hướng dẫn thi hành Nghị định số 67/2011/NĐ-CP ngày 08 tháng 8 năm 2011 của Chính phủ quy định chi tiết và hướng dẫn thi hành một số điều của Luật Thuế bảo vệ môi trường',
    hieuLucTu: '2012-01-01',
  }),
  thongTu159: Object.freeze({
    soHieu: '159/2012/TT-BTC',
    tenDayDu: 'Sửa đổi, bổ sung Thông tư số 152/2011/TT-BTC ngày 11/11/2011 hướng dẫn thi hành Nghị định số 67/2011/NĐ-CP ngày 08/8/2011 của Chính phủ quy định chi tiết và hướng dẫn thi hành một số điều của Luật Thuế bảo vệ môi trường',
    hieuLucTu: '2012-11-15',
  }),
  thongTu106: Object.freeze({
    soHieu: '106/2018/TT-BTC',
    tenDayDu: 'Sửa đổi, bổ sung khoản 2 Điều 5 Thông tư số 152/2011/TT-BTC ngày 11 tháng 11 năm 2011 hướng dẫn thi hành Nghị định số 67/2011/NĐ-CP',
    hieuLucTu: '2019-01-01',
  }),
});

/**
 * Chuỗi căn cứ pháp lý BVMT theo trạng thái hiện hành của từng nhóm mặt hàng.
 */
function trichDanCanCuBvmt({ status = '', rateDisplay = null, validUntil = null, legalBasis = [] } = {}) {
  const ds = Array.isArray(legalBasis) && legalBasis.length
    ? legalBasis
    : [VAN_BAN_THUE_BVMT.bieuThueBvmt.soHieu, VAN_BAN_THUE_BVMT.luatBvmt.soHieu];
  if (status === 'TAM_GIAM_0' || status === 'TAM_GIAM') {
    const han = dinhDangNgayVnTuIso(validUntil || '2026-12-31');
    return `${ds.join(', ')} (${rateDisplay || 'mức tạm thời'} đến hết ${han})`;
  }
  return ds.join(', ');
}

const UNASSEMBLED = /th[aá]o\s*r[oờ]i|ch[uư]a\s*l[aắ]p\s*r[aá]p|\b(?:ckd|skd)\b|unassembled|disassembled|knocked[\s-]*down/i;

function safe(fn, dflt) {
  try { return fn(); } catch { return dflt; }
}

/**
 * Căn cứ pháp lý của một lượt phân loại.
 * @param {object} ctx
 * @param {string} ctx.status        trạng thái của endpoint (RESOLVED_BY_TABLE | REVIEW | NEED_FACTS | NEEDS_EXPERT | NO_CANDIDATES)
 * @param {string|null} ctx.topHs    mã đứng đầu (4–8 số) hoặc null
 * @param {string} [ctx.description] mô tả hàng (chỉ dùng để nhận dấu hiệu hàng tháo rời, Điều 8)
 * @param {number} [ctx.precedentCount] số TB-TCHQ khớp mà lượt này ĐÃ tra (0 = đã tra, không có; bỏ trống = lượt này không tra)
 * @param {number} [ctx.girDeterminations] số mục trong girRulesApplied[] (chi tiết quy tắc ở đó, qua lib/gir.js)
 */
function canCuPhapLy(ctx = {}) {
  const { status, topHs = null, description = '', precedentCount, girDeterminations = 0 } = ctx;
  const trangThai = STATUS_MAP[status] || 'CHUA_XAC_DINH_DUOC';
  const hs = String(topHs || '').replace(/\D/g, '');
  const hasTop = hs.length >= 4;

  // 6.1.a Chú giải chi tiết HS: nhóm 4 số của mã top có chú giải nguyên văn trong kho luật gốc (HS 2022, toàn văn) hay không.
  const note = hasTop && Boolean(safe(() => require('./chu-giai-goc').vanBanNhom(hs.slice(0, 4)), ''));
  // 6.1.b Tuyển tập ý kiến phân loại WCO (data/wco-op, công khai từ 11/10/2026): phản hồi chỉ trả CON TRỎ (nhẹ); toàn văn ở /api/wco-opinions
  const wcoOp = require('./wco-op');
  let wco;
  if (!wcoOp.available()) {
    // Máy chủ không có kho riêng (bị .gitignore/.dockerignore chặn): lấy CON TRỎ từ sổ tay công khai (data/so-tay, dựng từ kho khi có bản quyền).
    const st = hs.length >= 4 ? safe(() => require('./so-tay-runtime').yKienWco(hs), null) : null;
    wco = st && st.items.length
      ? {
        trangThai: 'CO_Y_KIEN',
        nguonTraCuu: 'SO_TAY',
        yKien: st.items.slice(0, 10).map((x) => ({ hs6: x.hs, thuTuTrongMa: x.thuTuTrongMa, ...(x.namThongQua ? { namThongQua: x.namThongQua } : {}), doTinCay: x.doTinCay, xemToanVan: `/api/wco-opinions?hs=${x.hs}&n=${x.thuTuTrongMa}` })),
        ...(st.items.length > 10 ? { conLai: st.items.length - 10 } : {}),
        ghiChu: 'Con trỏ lấy từ sổ tay (dựng từ Tuyển tập ý kiến WCO bản 2022 tại thời điểm dựng; máy chủ này không giữ kho gốc). Danh sách có thể chưa đủ: ý kiến chưa đối chiếu được mã/số in không có ở đây. Đối chiếu bản gốc trước khi dẫn.',
      }
      : { trangThai: 'CHUA_TRA_CUU', ghiChu: 'Kho Tuyển tập ý kiến phân loại WCO chưa nạp vào hệ thống và sổ tay chưa có ý kiến cho mã này nên chưa tra cứu được nguồn này.' };
  } else {
    const found = hs.length >= 6 ? wcoOp.byHs(hs.slice(0, 6)) : [];
    // Chỉ trả CON TRỎ tới ý kiến (mã HS + vị trí trong mã + năm thông qua), không trả nguyên văn. Vị trí khớp số thứ tự IN ở đầu ý kiến
    // trong Compendium 2022 (scripts/wco-op-ordcheck.mjs loại ý kiến không đối chiếu được; ngoại lệ: ý kiến đầu của mã mà số in không đọc được).
    wco = found.length
      ? {
        trangThai: 'CO_Y_KIEN',
        yKien: found.slice(0, 10).map((o) => ({
          hs6: o.hs, thuTuTrongMa: o.ord, ...(o.adoption ? { namThongQua: o.adoption } : {}),
          xemToanVan: `/api/wco-opinions?hs=${o.hs}&n=${o.ord}`,
          // CHAC = mã đọc từ tiêu đề trong bản OCR; SUY_LUAN = tiêu đề bị OCR làm rơi, mã khôi phục bằng luật máy hoặc suy luận có kiểm (lib/wco-op.js#doTinCay).
          doTinCay: wcoOp.doTinCay(o),
        })),
        ...(found.length > 10 ? { conLai: found.length - 10 } : {}),
        ghiChu: 'Con trỏ tới Tuyển tập ý kiến phân loại WCO (bản 2022): mã HS, vị trí trong mã (khớp số thứ tự in ở đầu ý kiến), năm thông qua. Danh sách có thể chưa đủ: ý kiến chưa đối chiếu được mã/số in bị loại. doTinCay = SUY_LUAN là mã khôi phục do OCR làm rơi tiêu đề. Đối chiếu bản gốc trước khi dẫn.',
      }
      : wcoOp.incomplete()
        ? { trangThai: 'CHUA_TRA_CUU_DAY_DU', ghiChu: 'Kho ý kiến phân loại WCO chưa gán đủ mã cho mọi ý kiến (đang khôi phục tiêu đề mã bị OCR làm rơi): không kết luận "mã này không có ý kiến".' }
        : { trangThai: 'KHONG_CO_Y_KIEN_CHO_MA_NAY' };
  }
  // 6.1.c SEN của AHTN
  const sen = hs.length === 8 ? safe(() => require('./sen').senFor(hs), null) : null;

  // Trạng thái nguồn: chỉ nói điều hệ thống THẬT SỰ biết. "CO_NOI_DUNG" = kệ sách có nội dung cho mã này (kèm trong phản hồi);
  // không đồng nghĩa với việc AI đã đối chiếu từng chữ.
  const taiLieu = [
    { id: '6.1.a', nguon: 'Chú giải chi tiết HS 2022 (nguyên văn chú giải nhóm trong kệ sách của hệ thống; xem /api/notes và sổ tay soTay)', trangThai: note ? 'CO_NOI_DUNG' : 'KHONG_CO_DU_LIEU_CHO_MA_NAY', ...(note ? { nhom: hs.slice(0, 4), toanVan: safe(() => require('./chu-giai-goc').chuGiaiNhomDayDu(hs.slice(0, 4)), false) } : {}) },
    { id: '6.1.b', nguon: 'Tuyển tập ý kiến phân loại WCO (Compendium 2022; toàn văn tại /api/wco-opinions)', ...wco },
    { id: '6.1.c', nguon: 'SEN AHTN 2022 (kệ sách của hệ thống)', trangThai: sen ? 'CO_NOI_DUNG' : hs.length === 8 ? 'KHONG_CO_DU_LIEU_CHO_MA_NAY' : 'CHUA_CO_MA_8_SO' },
    {
      id: '6.1.d', nguon: 'Cơ sở dữ liệu Danh mục VN: biểu thuế + TB-TCHQ của hệ thống',
      trangThai: !Number.isFinite(precedentCount) ? 'CHUA_TRA_CUU_TRONG_LUOT_NAY' : precedentCount > 0 ? 'CO_TIEN_LE_KHOP' : 'KHONG_CO_TIEN_LE_KHOP',
      ...(precedentCount > 0 ? { soTienLe: precedentCount } : {}),
    },
  ];

  const cacBuoc = [
    {
      buoc: 1,
      moTa: 'Áp dụng Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam, Biểu thuế và 6 quy tắc tổng quát.',
      canCu: ['4.1', '4.2.b', '4.2.c', '4.2.d'],
      trangThai: hasTop ? 'DA_AP_DUNG' : 'KHONG_CO_UNG_VIEN',
      ghiChu: girDeterminations
        ? 'Quy tắc đã trích và mức tin cậy từng trích dẫn: xem girRulesApplied[] (trường basis).'
        : 'Không có quy tắc nào được trích: xem girRulesApplied[] và girDisclaimer.',
    },
    {
      buoc: 2,
      moTa: 'Chỉ khi áp dụng bước 1 mà chưa xác định được mã số duy nhất thì sử dụng các tài liệu liệt kê tại Điều 6.1.',
      canCu: ['6.1'],
      canDung: trangThai !== 'XAC_DINH_THEO_DIEU_4',
      cachLietKe: 'Văn bản liệt kê a)→d); không ghi rõ "theo thứ tự" hay "ưu tiên".',
      taiLieu,
    },
  ];

  const huongTiep = [];
  if (trangThai === 'CHUA_XAC_DINH_DUOC' || trangThai === 'THIEU_DU_KIEN') {
    huongTiep.push({
      moTa: 'Vẫn chưa đủ cơ sở xác định tên gọi, mô tả hàng hóa theo Danh mục: có thể dùng tiêu chí, tiêu chuẩn, quy chuẩn do cơ quan có thẩm quyền ban hành.',
      canCu: ['6.3'],
    });
    huongTiep.push({
      moTa: 'Cần xác định tính chất, thành phần, công dụng của hàng: người khai có thể dùng dịch vụ giám định và chịu trách nhiệm về tài liệu cung cấp; cơ quan hải quan phân tích khi không đủ cơ sở.',
      canCu: ['3.3', '3.1'],
    });
  }

  const luuY = [
    {
      moTa: 'Mức thuế và chính sách quản lý áp dụng theo Biểu thuế có hiệu lực tại thời điểm đăng ký tờ khai.',
      canCu: ['5.2'],
      basis: 'RULE_TABLE',
    },
  ];
  if (UNASSEMBLED.test(String(description))) {
    luuY.push({
      moTa: 'Mô tả có dấu hiệu máy móc, thiết bị chưa lắp ráp hoặc tháo rời: Điều 8 hướng dẫn cách phân loại; nhập về nhiều chuyến thì làm theo Điều 9. Đây là nhận diện bằng từ khoá, người khai tự xác định.',
      canCu: ['8'],
      basis: 'HEURISTIC',
    });
  }

  // Mỗi điều khoản được dẫn xuất hiện MỘT lần ở đây (nguyên văn + trang); các bước chỉ nêu id.
  const used = [...new Set([...cacBuoc, ...huongTiep, ...luuY].flatMap((x) => x.canCu).concat(taiLieu.map((t) => t.id)))];
  const dieuKhoan = Object.fromEntries(used.map((id) => { const { id: _id, ...rest } = cite(id); return [id, rest]; }));

  return {
    vanBan: { soHieu: TT85.soHieu, ten: TT85.ten, coQuan: TT85.coQuan, ngayBanHanh: TT85.ngayBanHanh, hieuLucTu: TT85.hieuLucTu, congBao: TT85.congBao },
    trangThai,
    cacBuoc,
    ...(huongTiep.length ? { huongTiep } : {}),
    luuYPhapLy: luuY,
    dieuKhoan,
    disclaimer: 'Đây là điều luật hệ thống đối chiếu để tham khảo, không phải quyết định phân loại. Người khai hải quan chịu trách nhiệm về mã số khai; cơ quan hải quan có thẩm quyền xác định mã số.',
  };
}

/**
 * Căn cứ về HỒ SƠ kèm theo cho gói căn cứ soát/giải trình (/api/evidence-pack, #337). Chỉ nêu điều văn bản nói:
 *  - 10.1.d: hồ sơ yêu cầu phân tích, phân loại (do cơ quan hải quan lập) gồm tài liệu kỹ thuật hoặc bản phân tích thành phần.
 *  - 9.1 + 9.2.b: chỉ khi mô tả có dấu hiệu hàng chưa lắp ráp/tháo rời (Điều 8 → Điều 9): hồ sơ đăng ký Danh mục, nộp trước
 *    lô đầu tiên. Nhận diện bằng từ khoá nên ghi HEURISTIC; người khai tự xác định có thuộc trường hợp nhập nhiều chuyến không.
 * @param {{description?: string}} ctx
 */
function canCuHoSo(ctx = {}) {
  const muc = [{
    moTa: 'Khi cơ quan hải quan yêu cầu phân tích, phân loại: hồ sơ yêu cầu phân tích gồm tài liệu kỹ thuật của hàng hóa hoặc bản phân tích thành phần sản phẩm (trường hợp không khai thác được trên hệ thống). Tài liệu này nên có sẵn trong hồ sơ giải trình (gợi ý của hệ thống).',
    canCu: ['10.1.d'],
    basis: 'RULE_TABLE',
  }];
  if (UNASSEMBLED.test(String(ctx.description || ''))) {
    muc.push({
      moTa: 'Mô tả có dấu hiệu máy móc, thiết bị chưa lắp ráp hoặc tháo rời: nếu nhập về nhiều chuyến thì hồ sơ đăng ký Danh mục gồm Danh mục máy móc, thiết bị, linh kiện rời và Phiếu theo dõi trừ lùi, nộp trước khi đăng ký tờ khai lô hàng đầu tiên. Đây là nhận diện bằng từ khoá, người khai tự xác định.',
      canCu: ['8', '9.1', '9.2.b'],
      basis: 'HEURISTIC',
    });
  }
  const used = [...new Set(muc.flatMap((m) => m.canCu))];
  return {
    trangThai: 'CO_CAN_CU',
    muc,
    dieuKhoan: Object.fromEntries(used.map((id) => { const { id: _id, ...rest } = cite(id); return [id, rest]; })),
  };
}

/**
 * Thông tư ban hành Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam (văn bản nói tới ở Điều 4.2.b) còn hiệu lực tại `asOf`.
 * Số hiệu, tên, ngày và hiệu lực đều lấy từ sổ văn bản (lib/plhq-registry.js). Sổ không cho đúng một văn bản thì trả null: thà không dẫn còn hơn dẫn sai.
 * @param {{asOf?: string}} [opts] ngày YYYY-MM-DD, mặc định hôm nay
 */
function vanBanDanhMuc({ asOf } = {}) {
  const R = require('./plhq-registry');
  const con = R.allDocuments()
    .filter((d) => /^Ban hành Danh mục hàng (?:hoá|hóa) xuất khẩu, nhập khẩu Việt Nam$/.test(d.ten) && R.evaluateStatusAt(d, asOf ? { asOf } : {}).active);
  if (con.length !== 1) return null;
  const { soHieu, ten, ngayBanHanh, hieuLucTu } = con[0];
  return { soHieu, ten, ngayBanHanh, hieuLucTu };
}

const VAN_BAN_IN_DUC_TIEN_NHNN = Object.freeze({
  soHieu: '07/2023/TT-NHNN',
  suaDoi: '38/2018/TT-NHNN',
  coQuan: 'Ngân hàng Nhà nước Việt Nam',
  phamViVi: 'hàng hóa chuyên dùng phục vụ hoạt động in, đúc tiền do cơ sở in, đúc tiền nhập khẩu theo văn bản chỉ định của Ngân hàng Nhà nước',
});

/** Lệnh cấm nhập mà sổ chưa có bảng mã, trong khi chính tên các dòng Biểu này là hàng cấm. Sổ có dòng cấm nhập cho mã thì hằng tự nhường (#3229). */
const CAM_NHAP_THUOC_LA_MOI = Object.freeze({
  soHieu: '292/2026/NĐ-CP',
  viTri: 'Phụ lục I, Mục II, số 5',
  hangVi: 'thuốc lá điện tử, thuốc lá nung nóng',
  maHs6: Object.freeze(['240411', '240412', '240419', '854340']),
});

/**
 * Văn bản cột chính sách dẫn, sổ chưa có bảng mã, nhưng bản gốc đặt nghĩa vụ cho mọi hàng của dòng Biểu: dòng đó giữ mức chặn và nói đúng nghĩa vụ. Sổ có bảng mã thì hằng tự nhường (#3229).
 * 37/2013/TT-BCT: Phụ lục I (thay bởi 07/2026/TT-BCT, trang 6) ghi đủ sáu mã của nhóm 24.02. Nguồn đã đọc: PDF Công báo, bản chữ tests/fixtures/legal/thuoc-la-37-2013-07-2026-trich.txt. Kiểm:
 *   node scripts/check-legal-basis.mjs --van-ban=37/2013/TT-BCT --text=tests/fixtures/legal/thuoc-la-37-2013-07-2026-trich.txt
 */
const NGHIA_VU_THEO_VAN_BAN = Object.freeze([{
  soHieu: '37/2013/TT-BCT',
  cau: 'Thuốc lá điếu, xì gà: chỉ doanh nghiệp sản xuất thuốc lá do Nhà nước nắm toàn bộ vốn, được Bộ Công Thương chỉ định, mới được nhập khẩu và phải tự nhập, không được uỷ thác; hồ sơ hải quan phải có Đơn đăng ký nhập khẩu tự động đã được xác nhận',
  thamChieu: 'Điều 7 và Phụ lục II số 7 292/2026/NĐ-CP; Điều 5 khoản 2 37/2013/TT-BCT; Điều 1, Điều 3 07/2026/TT-BCT',
  ngoaiTru: 'hàng bán miễn thuế, tạm nhập tái xuất và thuốc lá cá nhân mang theo khi nhập cảnh trong mức tiêu chuẩn thì theo quy định riêng (Điều 1 khoản 2 37/2013/TT-BCT); hàng mẫu để nghiên cứu phải được Bộ Công Thương cho phép (Điều 31 khoản 3 67/2013/NĐ-CP)',
  dieuKhoan: DIEU_KHOAN_THUOC_LA,
}]);

/**
 * Dòng cột chính sách chỉ gọi tên danh mục: câu nói việc phải làm, đọc từ bản gốc (#3229). Chỉ thay chữ in ở cửa cho người đọc; mức, cờ, thủ tục của dòng giữ nguyên. Mục đứng trước thắng.
 *  dong: chữ của dòng; hs: chỉ các mã này; coThe: mã chưa chắc thuộc diện, in "Có thể: …".
 */
const DK = DIEU_KHOAN_NGHIA_VU; const THUOC_CHO_NGUOI = 'Nếu là thuốc cho người: phải có giấy đăng ký lưu hành hoặc giấy phép nhập khẩu của Bộ Y tế';
const VIEC_THEO_DANH_MUC = Object.freeze([
  { dong: /DM8\).*DM[1-6]\)/, cau: `${THUOC_CHO_NGUOI}; thuốc phải kiểm soát đặc biệt thì luôn phải có giấy phép`, dieuKhoan: [DK.daDangKy, DK.kiemSoatDacBiet] },
  { dong: /DM[1-6]\)/, cau: 'Nếu là thuốc hoặc nguyên liệu làm thuốc cho người: phải có giấy phép nhập khẩu của Bộ Y tế (thuốc phải kiểm soát đặc biệt), kể cả khi đã có giấy đăng ký lưu hành', dieuKhoan: [DK.kiemSoatDacBiet, DK.theoCongDung] },
  { dong: /DM7\)/, cau: 'Nếu là nguyên liệu làm thuốc cho người: phải có giấy phép nhập khẩu của Bộ Y tế, trừ khi đã có giấy đăng ký lưu hành hoặc thuộc hồ sơ thuốc đã được cấp giấy đăng ký lưu hành', dieuKhoan: [DK.daDangKy, DK.theoCongDung] },
  { dong: /DM(?:8|9|10|13)\)/, cau: `${THUOC_CHO_NGUOI}; thông quan phải nộp giấy đủ điều kiện kinh doanh dược, phiếu kiểm nghiệm từng lô`, dieuKhoan: [DK.daDangKy, DK.thongQuanThuoc] },
  { dong: /DM1[12]\)/, cau: 'Nếu là dược liệu làm thuốc: thông quan phải nộp giấy đăng ký lưu hành hoặc giấy phép nhập khẩu của Bộ Y tế, giấy đủ điều kiện kinh doanh dược, phiếu kiểm nghiệm từng lô', dieuKhoan: [DK.thongQuanDuocLieu, DK.theoCongDung] },
  { dong: /DM14\)/, coThe: /^(?:3401|330790)/, cau: 'Mỹ phẩm nhập về để bán: phải có số tiếp nhận Phiếu công bố sản phẩm mỹ phẩm do Cục Quản lý Dược, Bộ Y tế cấp (giá trị 5 năm) trước khi đưa ra lưu thông', dieuKhoan: [DK.congBoMyPham, DK.noiCongBoMyPham, DK.hanCongBoMyPham, DK.boXuatTrinhPhieu] },
  { dong: /^Xăng dầu/, hs: /^(?:2709|27101280|27101920)/, coThe: /^2710/, cau: 'Dầu thô, nguyên liệu để sản xuất, pha chế xăng dầu: chỉ thương nhân đầu mối xăng dầu được nhập khẩu; nhà máy sản xuất nhập theo kế hoạch đã được Bộ Công Thương xác nhận', dieuKhoan: [DK.dauMoiXangDau, DK.nhaMayXangDau] },
  { dong: /^Xăng dầu/, hs: /^2710/, coThe: /^(?:27101292|27102000)/, cau: 'Xăng, dầu làm nhiên liệu: chỉ thương nhân có Giấy xác nhận đủ điều kiện làm thương nhân đầu mối xăng dầu do Bộ Công Thương cấp mới được nhập khẩu; nộp khi làm thủ tục lần đầu', dieuKhoan: [DK.dauMoiXangDau, DK.nopLanDau] },
]);

/**
 * Nghĩa vụ nhập khẩu đực giống, tinh giống gia súc (Luật Chăn nuôi 32/2018/QH14 Điều 20 khoản 4 sửa bởi 146/2025/QH15 Điều 3 khoản 4; Thông tư 94/2025/TT-BNNMT Điều 8).
 * Sổ tay chưa có bảng mã cho 94/2025/TT-BNNMT; chỉ gắn ở cửa cho người đọc trên 7 mã đực giống/tinh giống gia súc, tự nhường khi sổ có bảng hoặc hết hiệu lực.
 */
const GIONG_GIA_SUC_94_2025 = Object.freeze([
  {
    maHs: Object.freeze(['01022100', '01023100', '01031000', '01041010', '01042010']),
    soHieu: '94/2025/TT-BNNMT',
    dieuKien: 'đực giống',
    text: 'Nộp hồ sơ Cục Chăn nuôi và Thú y (trả lời 10 ngày làm việc; từ lần 2 cùng giống, cơ sở sản xuất: chỉ cần thông báo) — 94/2025/TT-BNNMT Điều 8; chỉ khi là đực giống',
    reasonVi: 'Luật Chăn nuôi 32/2018/QH14 Điều 20 khoản 4 (sửa bởi 146/2025/QH15 Điều 3 khoản 4) và Thông tư 94/2025/TT-BNNMT Điều 8: nhập khẩu đực giống gia súc phải nộp 01 bộ hồ sơ (Mẫu 03a, Mẫu 03b Phụ lục I và xác nhận nguồn gốc, chất lượng) đến Cục Chăn nuôi và Thú y, trả lời bằng văn bản trong 10 ngày làm việc; từ lần thứ hai của cùng giống và cùng cơ sở sản xuất chỉ cần thông báo bằng văn bản (Mẫu 04 Phụ lục I). Chỉ áp dụng với đực giống, chưa xác định từ mã HS nên ghi chưa kiểm.',
  },
  {
    maHs: Object.freeze(['05111000', '05119910']),
    soHieu: '94/2025/TT-BNNMT',
    dieuKien: 'tinh giống gia súc',
    text: 'Nộp hồ sơ Cục Chăn nuôi và Thú y (trả lời 10 ngày làm việc; từ lần 2 cùng cá thể: chỉ cần thông báo) — 94/2025/TT-BNNMT Điều 8; chỉ khi là tinh giống gia súc',
    reasonVi: 'Luật Chăn nuôi 32/2018/QH14 Điều 20 khoản 4 (sửa bởi 146/2025/QH15 Điều 3 khoản 4) và Thông tư 94/2025/TT-BNNMT Điều 8: nhập khẩu tinh, phôi giống gia súc phải nộp 01 bộ hồ sơ (Mẫu 03a, Mẫu 03b Phụ lục I và xác nhận nguồn gốc, chất lượng) đến Cục Chăn nuôi và Thú y, trả lời bằng văn bản trong 10 ngày làm việc; từ lần thứ hai của cùng cá thể chỉ cần thông báo bằng văn bản (Mẫu 04 Phụ lục I). Chỉ áp dụng với tinh giống gia súc, chưa xác định từ mã HS nên ghi chưa kiểm.',
  },
]);

function trichDanHieuLucChinhSach() {
  return cite('5.2');
}

module.exports = {
  TT85,
  CLAUSES,
  cite,
  TT121,
  CHI_TIEU_TT121,
  citeChiTieu,
  trichDanHoaChat,
  kiemNguyenVan,
  SO_VAN_BAN,
  canCuPhapLy,
  canCuHoSo,
  vanBanDanhMuc,
  STATUS_MAP,
  VAN_BAN_THUE_GTGT,
  VAN_BAN_THUE_BVMT,
  VAN_BAN_IN_DUC_TIEN_NHNN,
  CAM_NHAP_THUOC_LA_MOI,
  NGHIA_VU_THEO_VAN_BAN,
  VIEC_THEO_DANH_MUC,
  GIONG_GIA_SUC_94_2025,
  trichDanCanCuVat,
  dinhDangNgayVnTuIso,
  trichDanCanCuBvmt,
  trichDanHieuLucChinhSach,
};
