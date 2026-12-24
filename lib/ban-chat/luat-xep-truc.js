// lib/ban-chat/luat-xep-truc.js — ĐỀ XUẤT trục bản chất cho một tên dữ kiện (ADR-0023 mục 3). Tất định, 0 LLM, không đọc tệp.
//
// Vì sao: ô `fact` của sổ tay có hơn ba nghìn tên, phần lớn là câu mô tả không dấu viết bằng gạch dưới.
// Mô-đun này chỉ ĐỀ XUẤT; nguồn sự thật là bảng data/ban-chat/anh-xa-du-kien.json (đã có người hoặc máy ghi
// kèm cách xếp). Tên mới phải khai vào bảng đó rồi mới qua cổng scripts/ban-chat/kiem-bang-truc.mjs.
//
// Quy tắc an toàn: mọi khuôn chỉ so trên TÊN dữ kiện (chuỗi ngắn do người viết sổ tay đặt, trần 200 ký tự),
// không so trên chữ khách; khuôn là phép hoặc phẳng của các cụm cố định, không lượng từ lồng nhau.
'use strict';

const TRAN_DAI_TEN = 200;

/** Tên dữ kiện → chuỗi từ không dấu, viết thường, nối bằng gạch dưới, có gạch dưới bọc hai đầu. */
function tachTu(ten) {
  const s = String(ten == null ? '' : ten).slice(0, TRAN_DAI_TEN)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Za-z])([0-9])/g, '$1_$2')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `_${s}_`;
}

const cum = (...ds) => new RegExp(`_(?:${ds.join('|')})_`);
const dau = (...ds) => new RegExp(`^_(?:${ds.join('|')})_`);

// Thứ tự là luật: khuôn đứng trước thắng. Lý do thứ tự ghi ngay tại từng khối.
const LUAT = [
  // 0) Mệnh đề về VỊ TRÍ trong Danh mục ("chưa được chi tiết ở nơi khác", "thuộc nhóm 5402") — không phải một nét của hàng.
  ['ngoai.viTriTrongDanhMuc', 'L00', cum('khong_liet_ke', 'khong_duoc_liet_ke', 'khong_duoc_chi_dinh', 'loai_tru_boi_chu_giai', 'chua_duoc_chi_tiet', 'chua_chi_tiet', 'khong_duoc_chi_tiet', 'chi_tiet_o_noi_khac',
    'ghi_o_noi_khac', 'noi_khac', 'nhom_khac', 'chuong_khac', 'phan_nhom_con_lai', 'con_lai', 'ma_hs', '(?<!kim_)loai_khac', 'nec', 'n_e_c')],
  // 1) Hoàn chỉnh hay bộ phận, đã lắp hay tháo rời — nét dạng tồn tại (Quy tắc 2a), phải đứng trước khối "đã/chưa + động từ".
  ['dang.hoanChinhBoPhan', 'L01', cum('lap_rap', 'thao_roi', 'chua_lap', 'da_lap', 'dong_bo', 'hoan_chinh', 'chua_hoan_chinh', 'nguyen_chiec', 'ban_thanh_pham', 'lap_ghep', 'chua_rap', 'da_rap')],
  ['dang.hoanChinhBoPhan', 'L01B', dau('bo_phan', 'phu_kien', 'phu_tung', 'linh_kien', 'bo_phan_va_phu_kien', 'cac_bo_phan')],
  // 2) Đóng gói — cũng thuộc dạng tồn tại; đứng trước công dụng vì "đóng gói để bán lẻ" không phải công dụng của hàng.
  ['dang.dongGoi', 'L02', cum('dong_goi', 'de_ban_le', 'hoac_ban_le', 'cho_ban_le', 'bao_bi', 'dong_hop', 'dong_chai', 'dong_bao', 'dong_tui', 'dong_thung', 'binh_xit',
    'dong_san', 'dinh_luong_san', 'lieu_luong', 'dang_lieu', 'bao_goi')],
  // 3) Nguyên sinh hay tái sinh, phế liệu, đã qua sử dụng — nét 5.
  ['cheBien.nguyenSinhTaiSinh', 'L03', cum('tai_sinh', 'tai_che', 'phe_lieu', 'phe_thai', 'manh_vun', 'qua_su_dung', 'da_su_dung',
    'da_dung', 'hang_cu', 'thu_hoi', 'dap_lai', 'tan_trang')],
  // 4) Cách bảo quản — nét 5. Chỉ nhận cụm hai từ trở lên cho các từ không dấu dễ lẫn (kho, song, chin, muoi, say).
  ['cheBien.baoQuan', 'L04', cum('bao_quan', 'tuoi_hoac', 'uop_lanh', 'dong_lanh', 'lam_lanh', 'hun_khoi', 'say_kho', 'lam_kho', 'phoi_kho', 'da_say', 'chua_say', 'da_muoi', 'uop_muoi', 'ngam_muoi', 'nuoc_muoi', 'da_chin', 'nau_chin',
    'lam_chin', 'da_luoc', 'hap_chin', 'da_hap', 'chua_chin', 'thanh_trung', 'tiet_trung', 'len_men', 'dong_kho', 'tuoi_song', 'so_che_bao_quan', 'giam_chua', 'ngam_duong', 'ngam_giam', 'bao_quan_tam_thoi', 'da_che_bien', 'chua_che_bien', 'che_bien_cach_khac', 'chua_rang', 'da_rang', 'tuoi_uop_lanh', 'con_tuoi', 'dang_tuoi', 'o_dang_tuoi', 'da_chan', 'da_nung', 'chua_nung')],
  // 5) Phương pháp chế tạo — nét 5.
  ['cheBien.phuongPhapCheTao', 'L05', cum('phuong_phap', 'kieu_det', 'det_kim', 'det_thoi', 'khong_det', 'det_van', 'can_nong', 'can_nguoi',
    'keo_nguoi', 'gia_cong_nguoi', 'gia_cong_nong', 'tao_hinh_nguoi', 'ep_dun', 'dap_khuon', 'ren_khuon', 'thieu_ket', 'thu_cong', 'lam_thu_cong',
    'san_xuat_bang', 'che_tao_bang', 'thu_duoc_tu', 'thu_duoc_bang', 'da_duc', 'da_ren', 'duc_san', 'han_doc', 'khong_han', 'duoc_han', 'co_han',
    'khong_noi', 'duc_lien', 'tong_hop_hoa_hoc', 'chung_cat', 'ep_nguoi', 'cach_bien_doi')],
  // 6) Mức độ gia công — nét 5. Động từ chỉ được nhận khi đi sau "đã / chưa / chưa được / được" hoặc là cụm cố định.
  ['cheBien.mucDoGiaCong', 'L06', cum('muc_do', 'tinh_che', 'tinh_luyen', 'so_che', 'gia_cong', 'tay_trang', 'trang_men', 'trang_phu', 'ep_lop',
    'ma_phu', 'ma_hoac', 'phu_hoac', 'ma_kem', 'ma_thiec', 'ma_crom', 'phu_ma', 'trang_kem', 'trang_thiec', 'son_phu', 'phu_nhua', 'phu_plastic',
    'hoa_deo', 'luu_hoa', 'danh_bong', 'boc_vo', 'bo_vo', 'lot_vo', 'tach_hat', 'tach_beo', 'khu_beo', 'khu_caffeine', 'pha_them', 'them_duong',
    'them_huong', 'xay_xat', 'xat_vo', 'nghien_hoac', 'cat_lat', 'thai_lat', 'cat_khuc', 'loc_xuong', 'rut_xuong', 'bo_xuong', 'khong_xuong',
    'co_xuong', 'chai_tho', 'chai_ky', 'xe_soi', 'se_soi', 'thuy_phan', 'bien_tinh', 'hydro_hoa', 'este_hoa', 'oxy_hoa',
    'dang_tho', 'o_dang_tho', 'chua_gia_cong', 'da_xu_ly', 'chua_xu_ly', 'xu_ly_nhiet', 'xu_ly_be_mat', 'con_vo', 'chat_manh',
    '(?:da|chua|chua_duoc|duoc|khong)_(?:tay|trang|nhuom|in|ma|phu|son|can|keo|cat|xe|bao|chai|dan|ep|det|pha|loc|tach|khu|rang|xay|xat|nghien|ghi|boc|lot|mai|khac|them|tam|ngam_tam|gia_co|ket_hop|tao_hinh|dinh_hinh|dot_lo|khoan|uon|gap|xoan|ben|tet|nhoi|lam_giau|co_dac|pha_loang|tron|phoi_tron|axit_hoa)')],
  // 7) Thành phần, hàm lượng — nét chất liệu. Đứng sau nét 5 vì "đã pha thêm đường" là công đoạn, không phải chỉ tiêu hàm lượng.
  ['chatLieu.thanhPhanHamLuong', 'L07', cum('ham_luong', 'han_luong', 'nong_do', 'ty_le', 'ti_le', 'thanh_phan', 'co_chua', 'khong_chua',
    'tri_so', 'do_tinh_khiet', 'tinh_khiet', 'tinh_theo_trong_luong', 'theo_trong_luong', 'theo_khoi_luong', 'theo_the_tich', 'do_con', 'do_brix',
    'chi_so_octan', 'ty_trong', 'ti_trong', 'chi_hoac_chu_yeu', 'chu_yeu_la', 'chu_yeu_tu',
    'thanh_phan_chinh', 'ham_luong_chat_kho', 'chua_duoi', 'chua_tren', 'chua_tu', 'chua_khong_qua', 'chua_it_nhat', 'vi_ngot', 'tri_gi_brix', 'moi_truong_phan_tan', 'containing', 'content')],
  // 8) Làm bằng gì, nguồn gốc vật chất — nét chất liệu.
  ['chatLieu.vatLieu', 'L08', cum('chat_lieu', 'vat_lieu', 'lam_bang', 'lam_tu', 'bang_thep', 'bang_sat', 'bang_nhua', 'bang_plastic', 'bang_go',
    'bang_cao_su', 'bang_giay', 'bang_vai', 'bang_da', 'bang_thuy_tinh', 'bang_gom', 'bang_su', 'bang_kim_loai', 'bang_nhom', 'bang_dong',
    'bang_kem', 'bang_vat_lieu', 'bang_xi_mang', 'bang_be_tong', 'bang_da_tu_nhien', 'tu_soi', 'tu_bong', 'tu_xo', 'tu_len', 'tu_to', 'tu_lua',
    'tu_vat_lieu', 'tu_go', 'tu_nhua', 'tu_cao_su', 'tu_kim_loai', 'tu_thep', 'tu_sat', 'tu_polyme', 'tu_plastic', 'tu_sua', 'tu_thit',
    'tu_ca', 'tu_ngu_coc', 'tu_rau', 'tu_qua', 'tu_dong_vat', 'tu_thuc_vat', 'tu_khoang', 'loai_soi', 'loai_nhua', 'loai_xo', 'loai_vai',
    'loai_go', 'loai_thep', 'loai_kim_loai', 'loai_polyme', 'loai_vat_lieu', 'nguon_goc', 'goc_dong_vat', 'goc_thuc_vat', 'goc_khoang',
    'kim_loai_co_ban', 'kim_loai_quy', 'thep_khong_gi', 'thep_hop_kim', 'thep_khong_hop_kim', 'soi_tong_hop', 'soi_nhan_tao', 'soi_tu_nhien',
    'xo_tong_hop', 'xo_nhan_tao', 'nhan_tao', 'tong_hop', 'tu_nhien', 'mat_ngoai_bang', 'de_ngoai_bang', 'mu_bang', 'bang_da_thuoc', 'da_thuoc_tong_hop', 'tu_polyme')],
  // 9) Nguồn năng lượng — nét cách làm việc.
  ['lamViec.nguonNangLuong', 'L09', cum('hoat_dong_bang', 'chay_bang', 'bang_dien', 'dung_dien', 'nguon_nang_luong', 'nguon_dien', 'loai_dong_dien',
    'loai_pin', 'nguon_sang', 'dong_co_dien', 'dong_co_dot_trong', 'dong_co_diesel', 'dong_co_xang', 'chay_dien', 'chay_xang', 'chay_diesel',
    'co_dong_co', 'khong_co_dong_co', 'co_gan_dong_co', 'tu_hanh', 'khong_tu_hanh', 'van_hanh_bang_tay',
    'dien_xoay_chieu', 'dien_mot_chieu', 'dong_xoay_chieu', 'dong_mot_chieu', 'nguon_dong_luc', 'dung_dong_co', 'nang_luong_mat_troi', 'ac_quy', 'loai_nhien_lieu', 'dung_nhien_lieu', 'chay_bang_pin', 'dung_pin', 'so_pha')],
  // 10) Thông số vận hành — nét cách làm việc.
  ['lamViec.thongSoVanHanh', 'L10', cum('dung_tich_xi_lanh', 'cong_suat', 'dien_ap', 'dong_dien', 'luu_luong', 'ap_suat', 'ap_luc', 'tan_so',
    'toc_do', 'dien_dung', 'dien_tro', 'nhiet_do_lam_viec', 'buoc_song', 'do_phan_giai', 'nang_suat', 'suc_nang', 'luc_kep', 'luc_ep', 'mo_men',
    'so_vong', 'vong_quay', 'cong_suat_lam_lanh', 'cong_suat_dien', 'dung_luong', 'bo_nho', 'toc_do_in', 'tam_do', 'do_chinh_xac', 'hieu_suat',
    'dien_nang', 'thong_luong', 'cuong_do', 'quang_thong')],
  // 11) Nguyên lý, cơ chế, cách điều khiển — nét cách làm việc.
  ['lamViec.nguyenLy', 'L11', cum('nguyen_ly', 'co_che', 'dieu_khien', 'tu_dong', 'ban_tu_dong', 'phuong_thuc', 'kieu_bom',
    'van_hanh', 'truyen_dong', 'ky_thuat_so', 'dieu_khien_so', 'cam_ung', 'laser', 'sieu_am', 'tia_x',
    'bang_tia', 'bang_cam_ung', 'cach_do', 'cach_xu_ly', 'kieu_piston', 'dot_trong', 'dot_ngoai',
    'danh_lua', 'chay_do_nen', 'khong_day', 'hien_thi', 'mau_hien_thi', 'cach_hoat_dong', 'kieu_hoat_dong', 'kieu_dot', 'kieu_hut', 'kieu_truyen', 'cong_nghe', 'he_dien_hoa', 'loai_tu_dong', 'loai_hien_thi', 'phan_ung_dien_hoa')],
  // 12) Công dụng — nét công dụng. Đứng sau cách làm việc để "dùng điện" không lọt vào đây.
  ['congDung.dungCho', 'L12', cum('dung_cho', 'dung_de', 'dung_lam', 'dung_trong', 'dung_trong_nganh', 'cong_dung', 'chuc_nang', 'pham_vi_su_dung', 'thiet_ke_cho', 'thiet_ke_de', 'thiet_ke_dac_biet', 'tinh_nang', 'chuyen_dung', 'danh_cho', 'de_ban', 'de_lap', 'de_van_chuyen',
    'de_cho', 'de_dung', 'de_san_xuat', 'de_che_bien', 'muc_dich', 'phu_hop_dung', 'thich_hop_dung', 'dung_ngoai', 'dung_gia_dinh', 'dung_cong_nghiep', 'lam_giong', 'nhan_giong', 'cho_tre_em', 'lam_thuc_an', 'lam_thuc_pham',
    'an_duoc', 'khong_an_duoc', 'su_dung_cho', 'su_dung_trong', 'su_dung_de', 'su_dung_lam', 'dung_mot_lan', 'dung_ngay', 'dung_tren', 'dung_voi', 'cho_dien_thoai', 'dung_khac', 'cho_phep', 'pham_vi')],
  // 13) Tính chất lý, hoá — nét dạng tồn tại (chữ luật "tính chất lý, hóa").
  ['dang.tinhChatLyHoa', 'L13', cum('khoi_luong_rieng', 'do_nhot', 'diem_soi', 'diem_chay', 'diem_chop_chay', 'nhiet_do_nong_chay',
    'gioi_han_chay', 'gioi_han_ben', 'do_cung', 'mo_dun', 'do_gian', 'do_am', 'do_ph', 'tan_trong', 'khong_tan',
    'chiu_nhiet', 'chiu_lua', 'chiu_ap', 'chiu_ap_luc', 'chong_chay', 'de_chay', 'khong_tham', 'do_trong_suot', 'do_xop', 'dan_hoi', 'tu_tinh', 'cach_dien', 'cach_nhiet', 'do_ben_keo', 'do_ben_uot', 'do_ben_va_dap', 'do_chop_chay', 'loai_cung', 'loai_mem', 'nhiet_do_chiu', 'do_nhay', 'gioi_han_chat_boc', 'water_absorption_coefficient')],
  // 14) Kích thước, khối lượng, sức chứa — nét dạng tồn tại.
  ['dang.kichThuoc', 'L14', cum('chieu_rong', 'chieu_dai', 'chieu_cao', 'chieu_day', 'chieu_sau', 'chieu_kia', 'mot_chieu_to', 'mot_chieu_bat_ky', 'kho_rong', 'kho_hep', 'duong_kinh', 'duong_cheo', 'ban_kinh', 'do_day',
    'be_day', 'be_rong', 'be_dai', 'kho_rong', 'kich_thuoc', 'kich_co', 'khoi_luong', 'trong_luong', 'dinh_luong', 'dung_tich', 'suc_chua',
    'tai_trong', 'trong_tai', 'tiet_dien', 'do_min', 'do_manh', 'chi_so_soi', 'dien_tich', 'the_tich', 'luoi_loc', 'thickness', 'width', 'diameter', 'chu_vi', 'so_soi', 'tong_dung_tich', 'ty_le_lot_qua', 'kich_thuoc_mat_cat', 'so_nguoi_cho')],
  // 15) Hình thái — nét dạng tồn tại.
  ['dang.hinhThai', 'L15', cum('o_dang', 'hinh_dang', 'trang_thai', 'the_ran', 'the_long', 'the_khi', 'dang_bot',
    'dang_hat', 'dang_long', 'dang_ran', 'dang_cuon', 'dang_tam', 'dang_thanh', 'dang_que', 'dang_soi', 'dang_vien', 'dang_mieng', 'dang_khoi',
    'nguyen_con', 'nguyen_qua', 'nguyen_hat', 'nguyen_cu', 'phi_le', 'dang_la', 'dang_la_mong', 'dang_ong', 'dang_day',
    'dang_bang', 'dang_dai', 'dang_hinh', 'luon_song', 'hinh_chu_nhat', 'hinh_vuong', 'hinh_tron', 'hinh_ong', 'hinh_non', 'hinh_dang_mat_cat', 'dong_banh', 'bo_phan_thit')],
  ['dang.hinhThai', 'L15B', dau('dang')],
  // 16) Kết cấu, kiểu — nét dạng tồn tại (chữ luật "cấu tạo").
  ['dang.cauTao', 'L16', cum('kieu', 'cau_tao', 'ket_cau', 'nhieu_lop', 'mot_lop', 'hai_lop', 'so_lop', 'co_ren', 'co_gan', 'co_kem',
    'co_lap', 'gan_voi', 'gan_kem', 'kem_theo', 'so_banh', 'so_truc', 'so_cua', 'so_cho', 'banh_chu_dong', 'ba_banh', 'bon_banh',
    'co_cabin', 'lop_lot', 'co_tay_cam', 'co_de', 'co_nap', 'co_banh', 'co_dau_noi',
    'cach_ghep', 'lien_khoi', 'gap_duoc', 'xep_duoc', 'treo_tuong', 'de_ban_ket_cau', 'cam_tay', 'xach_tay',
    'bo_tui', 'trang_bi', 'tich_hop', 'lot_vai', 'mang_theo_nguoi', 'kieu_xe', 'nen_chi_la', 'nen_la', 'lop_phu')],
  // 17) "có / không có / gắn / kèm" + một bộ phận hay đặc điểm — cấu tạo. Đứng cuối để các khối trên thắng trước.
  ['dang.cauTao', 'L17', dau('co', 'khong_co', 'co_the', 'duoc_gan', 'duoc_trang_bi', 'chua_bo_phan')],
];

// Tên loại hàng — không thuộc thước 5 nét: trả lời câu "hàng là gì" bằng tên, không bằng một nét.
const TEN_LOAI = dau('ten_loai', 'loai_hang', 'loai', 'la', 'thuoc', 'gom', 'san_pham', 'hang', 'khong_phai', 'khong_la', 'cua', 'thiet_bi',
  'may', 'xe', 'phuong_tien', 'giong', 'ho', 'chi', 'nhom', 'phan_nhom', 'ma', 'ten');

// "từ X", "bằng X": làm từ X — chất liệu. Chỉ so khi tên MỞ ĐẦU như vậy và các khối trên (tự động, tự hành) đã không nhận.
const TU_VAT_LIEU = dau('tu', 'bang', 'lam_tu', 'lam_bang');
// Tiền tố định danh ("là …", "không phải …"): bỏ đi rồi mới xét phần đầu tên.
const TIEN_TO_DINH_DANH = new Set(['la', 'khong', 'phai', 'chi', 'gom', 'thuoc', 'cac', 'loai', 'hang']);
const SAU_KHONG_LA_DINH_DANH = new Set(['phai', 'la', 'thuoc', 'gom']);
const SO_TU_DAU = 5;
// "may_san", "may_mac" là hàng may (khâu), không phải máy.
const DAU_LA_MAY = /^_(?:may_(?!san_|mac_)|thiet_bi_|dung_cu_|lo_|day_chuyen_)/;

const PHEP_SO = new Set(['<', '<=', '>', '>=']);

/**
 * Đề xuất trục cho một tên dữ kiện.
 * @param {string} ten tên dữ kiện (`fact`)
 * @param {string[]} [cacPhep] các phép so (`op`) đã thấy đi với tên này trong sổ tay
 * @returns {{truc:string, cach:string}} `cach` là mã luật đã khớp (L01…L16, TEN, PHEP_*) hoặc CHUA_XEP
 */
function deXuatTruc(ten, cacPhep = []) {
  const s = tachTu(ten);
  if (s === '__') return { truc: 'CHUA_XEP', cach: 'TEN_RONG' };
  if (LUAT[0][2].test(s)) return { truc: LUAT[0][0], cach: LUAT[0][1] };
  const tu = s.slice(1, -1).split('_');
  let k = 0;
  let phuDinh = false;
  while (k < tu.length - 1 && k < 3 && TIEN_TO_DINH_DANH.has(tu[k])) {
    // "khong_co_vong_xo": "khong" đứng trước một từ thường là phủ định một đặc điểm, không phải định danh.
    if (tu[k] === 'khong' && !SAU_KHONG_LA_DINH_DANH.has(tu[k + 1])) { phuDinh = true; break; }
    k += 1;
  }
  const laDinhDanh = k > 0;
  // Tên mở đầu bằng "khong" phủ định thường có hai vế ("khong_co_dac_va_khong_pha_them"): nới cửa sổ thêm hai từ.
  const dauTen = `_${tu.slice(k, k + SO_TU_DAU + (phuDinh ? 2 : 0)).join('_')}_`;
  for (let i = 1; i < LUAT.length; i += 1) {
    const [truc, ma, re] = LUAT[i];
    if (ma === 'L17' && laDinhDanh) continue; // "là gan béo": sau tiền tố định danh, "có/gắn" không còn là dấu hiệu cấu tạo
    if (!re.test(dauTen)) continue;
    // "la_may_ren_khuon_kin": máy gọi tên theo việc nó làm — đó là tên loại hàng, không phải hàng đã qua chế biến.
    if (truc.startsWith('cheBien.') && DAU_LA_MAY.test(dauTen)) return { truc: 'ten.loaiHang', cach: 'TEN_MAY' };
    return { truc, cach: ma };
  }
  if (!laDinhDanh && TU_VAT_LIEU.test(dauTen)) return { truc: 'chatLieu.vatLieu', cach: 'L08B' };
  if (cacPhep.includes('CONG_DUNG')) return { truc: 'congDung.dungCho', cach: 'PHEP_CONG_DUNG' };
  if (laDinhDanh || TEN_LOAI.test(s) || cacPhep.includes('TEN_LOAI')) return { truc: 'ten.loaiHang', cach: 'TEN' };
  if (cacPhep.length && cacPhep.every((p) => PHEP_SO.has(p))) return { truc: 'CHUA_XEP', cach: 'PHEP_SO_CHUA_RO_TRUC' };
  return { truc: 'CHUA_XEP', cach: 'KHONG_KHOP' };
}

module.exports = { tachTu, deXuatTruc, LUAT_XEP: LUAT.map(([truc, ma]) => ({ truc, ma })) };
