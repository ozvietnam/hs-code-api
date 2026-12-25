// lib/tri-thuc/cua-cau-hoi.js — Cửa hợp nhất câu hỏi phân biệt (khế ước S8, ADR-0019).
//
// Kho câu hỏi phân biệt đã có sẵn và rất dày (sổ tay nhóm, ranh giới phân nhóm, đọc một lần, lớp đi bảng, bản đồ 4 số…), nhưng mỗi
// nguồn một khuôn và chạy riêng. Cửa này KHÔNG đúc câu mới và KHÔNG dựng chữ câu hỏi mới: nó chỉ
//   1. gọi các ĐẦU ĐỌC, mỗi đầu đọc đổi câu của một nguồn sang MỘT khuôn chung (khuôn `cauCoTheHoi` của khế ước S7), trong đó
//      mỗi lựa chọn ghi rõ `giu[]` — các mã còn lại nếu khách chọn nó — lấy từ dữ liệu gốc, không đọc từ chữ gợi ý;
//   2. tách câu dữ kiện khỏi câu tham chiếu ("có thuộc nhóm 32.08 không"), lọc câu chưa duyệt, câu không tách được ứng viên;
//   3. gộp câu trùng, xếp thứ tự;
//   4. áp một câu trả lời lên tập ứng viên (`apDungTraLoi`): chỉ loại mã thuộc `ungVienPhanBiet` mà lựa chọn đó không giữ.
// Bản này có hai đầu đọc: SO_TAY (qua lõi câu hỏi sẵn có lib/hop-dong-cau-hoi.js) và SOI_TRUC (trục đọc từ chữ tên nhóm).
// Thuần tất định, 0 lượt LLM, không mạng, không ghi gì. Chưa nối vào đường khách nào.
'use strict';

const crypto = require('crypto');
const { cauPhanBietUngVien } = require('../hop-dong-cau-hoi');
const { loadSoTay } = require('../so-tay-gates');
const { chu } = require('./ghim-toa-do');
const { rangBuocCuaNhom, TRUC_TRANG_THAI, TRUC_THONG_SO } = require('./soi-truc');
const { dauDocLopDiBang } = require('./dau-doc-cau-hoi/lop-di-bang');
const { dauDocRanhGioiPn6 } = require('./dau-doc-cau-hoi/ranh-gioi-pn6');
const { dauDocSoTayBacSau } = require('./dau-doc-cau-hoi/so-tay-bac-sau');
const { dauDocBangQuyetDinh } = require('./dau-doc-cau-hoi/bang-quyet-dinh');
const { dauDocBanDo4So } = require('./dau-doc-cau-hoi/ban-do-4so');

const PHIEN_BAN = 's8-cau-hoi@1';
const DAI_CAU_TOI_DA = 600;
// Độ tin của câu, cao trước. Chỉ câu thuộc DO_TIN_DUOC_HOI mới vào danh sách hỏi: câu trả lời của nó sẽ được dùng để LOẠI mã.
const THU_TU_DO_TIN = ['NGUOI_DUYET', 'CLAUDE_DUYET', 'AI_DA_KIEM', 'LUAT_SUY', 'AI_NHAP'];
const DO_TIN_DUOC_HOI = ['NGUOI_DUYET', 'CLAUDE_DUYET', 'AI_DA_KIEM', 'LUAT_SUY'];
const VAI_TRO = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
const HINH_THUC = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const cungNhanh = (a, b) => Boolean(a) && Boolean(b) && (String(a).startsWith(String(b)) || String(b).startsWith(String(a)));
const chuanChu = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/[?.!…\s]+$/u, '').trim();
const hang = (doTin) => { const i = THU_TU_DO_TIN.indexOf(doTin); return i < 0 ? THU_TU_DO_TIN.length : i; };

// Câu tham chiếu: chữ câu hỏi gọi tới một nhóm, phân nhóm, chương, phần hoặc mã. Khách không trả lời được loại câu này (ADR-0012).
const KHUON_THAM_CHIEU = [/\bnhóm\s+(?:từ\s+)?\d{2}\.\d{2}/iu, /\bphân nhóm\s+\d{4}/iu, /\bchương\s+\d{1,2}\b/iu, /\b[Pp]hần\s+[IVX]{1,5}\b/u, /\bmã\s+(?:hs\s+)?\d{4}/iu, /\bchú giải\b/iu];
/** DU_KIEN khi câu hỏi về đặc tính của hàng; THAM_CHIEU khi chữ câu gọi tới nhóm, phân nhóm, chương, phần, mã hay chú giải. */
function phanLoaiCau(noiDung) {
  const s = String(noiDung == null ? '' : noiDung).slice(0, DAI_CAU_TOI_DA * 4);
  return KHUON_THAM_CHIEU.some((k) => k.test(s)) ? 'THAM_CHIEU' : 'DU_KIEN';
}

// Câu HAI VẾ: "Hàng là A, hay là B?" mà lựa chọn lại là Có / Không. Khách không thể trả lời "có" hay "không" cho một câu hỏi chọn
// giữa hai vế; trả lời kiểu gì cũng có thể loại nhầm nhóm đúng (thử 13/12/2026: "máy khoan cầm tay", trả lời "không" loại 84.67).
const KHUON_HAI_VE = /,\s{0,2}hay\s|\shay là\s/iu;
// Dạng thứ hai, không có dấu phẩy: "Là bóng đèn (…) hay nguồn sáng LED?" (thử trên chatbot thật 14/12/2026: khách hỏi bóng đèn LED,
// trả lời "không" thì nhóm 85.39 bị loại). Câu có-không thật kết bằng "không?" hoặc "chưa?", hoặc mở bằng "có phải"; câu có chữ
// "hay" mà thiếu cả hai dấu hiệu đó là câu chọn giữa hai vế. Đo trên 3.265 câu phân biệt của sổ tay: khuôn cũ bắt 87, thêm dạng
// này bắt 197. Bắt thừa vài câu có-không viết thiếu chữ "không" thì chỉ mất câu hỏi, không loại nhầm nhóm.
const CO_CHU_HAY = /\shay\s/iu;
const KET_CO_KHONG = /(?:không|chưa)\s{0,2}\?\s{0,2}$/iu;
const MO_CO_PHAI = /có phải/iu;
/** Câu hai vế với lựa chọn Có / Không: không hỏi được. */
function laCauHaiVe(c) {
  const gt = mang(c && c.luaChon).map((o) => String(o.value)).sort().join();
  if (gt !== 'CO,KHONG') return false;
  const nd = String((c && c.noiDung) || '').slice(0, DAI_CAU_TOI_DA).trim();
  return KHUON_HAI_VE.test(nd) || (CO_CHU_HAY.test(nd) && !KET_CO_KHONG.test(nd) && !MO_CO_PHAI.test(nd));
}

// Ô LỐI RA. Câu chọn ô chỉ mô tả các nhóm của chính nó. Khi còn nhóm sống nằm ngoài câu, hàng của khách có thể không khớp ô nào (thử máy
// thật 24/12/2026: túi nhựa 39.23 bị hỏi "Nhựa đang ở dạng nào?" với hai ô hạt nhựa và tấm, màng). Mọi câu như vậy có thêm ô cuối này.
// Ô này KHÔNG loại nhóm nào, cùng lẽ với nhánh "Không" của câu một chiều: khách không thấy hàng mình trong các nhãn viết gọn chưa phải bằng
// chứng hàng nằm ngoài chữ luật (băng dính 39.19 với nhãn "tấm, màng, dải"; nho khô 08.06 "tươi hoặc khô" với nhãn "Tươi hoặc ướp lạnh").
// Câu đã có ô "Không" hoặc "Khác", và câu khoảng số (hàng nào cũng có một con số), không cần.
const GIA_TRI_LOI_RA = '__KHAC__';
const NHAN_LOI_RA = 'Không phải loại nào ở trên';
function themLoiRa(c, conSong) {
  const co = mang(c.luaChon);
  if (conSong.every((s) => c.ungVienPhanBiet.some((m) => cungNhanh(m, s)))) return co;
  if (co.some((o) => /(?:^|:)KHAC$|^__KHAC__$/.test(o.value) || chuanChu(o.labelVi) === 'không')) return co;
  if (co.every((o) => /^(?:DUOI|TU|TREN|KHONG_QUA)_-?\d/.test(o.value))) return co;
  return [...co, { value: GIA_TRI_LOI_RA, labelVi: NHAN_LOI_RA, giu: [...c.ungVienPhanBiet] }];
}

/** Câu có tách được tập ứng viên không: từ hai mã, mọi lựa chọn giữ ít nhất một mã trong ungVienPhanBiet, phủ đủ, và có hai tập khác nhau. */
function cauTachDuoc(c, conSong) {
  const pb = mang(c.ungVienPhanBiet).map(String);
  if (pb.length < 2 || !pb.every((m) => mang(conSong).some((s) => cungNhanh(m, s)))) return false;
  const giu = mang(c.luaChon).map((o) => mang(o.giu).map(String).sort());
  if (giu.length < 2 || giu.some((g) => !g.length || !g.every((m) => pb.includes(m)))) return false;
  if (!pb.every((m) => giu.some((g) => g.includes(m)))) return false;
  return new Set(giu.map((g) => g.join('|'))).size >= 2;
}

// ── Đầu đọc SO_TAY ───────────────────────────────────────────────────────────────────────────────────
// Chữ câu hỏi lấy từ lõi sẵn có (cauPhanBietUngVien). Nhánh "có → mã nào, không → mã nào" lấy từ bản ghi gốc của sổ tay
// (phanBiet.neuCo / neuKhong, hoặc loaiTru.sangNhom).
const bam8 = (x) => crypto.createHash('sha256').update(String(x || '')).digest('hex').slice(0, 8);
const nhomTrong = (v) => [...new Set(String(Array.isArray(v) ? v.join(' ') : v || '').match(/\d{2}\.?\d{2}/g) || [])].map((x) => so(x).slice(0, 4));
/**
 * Tìm lại bản ghi gốc của một câu sổ tay bằng chính khoá dữ kiện của nó (băm của nguồn và lời trích, cùng công thức với
 * lib/hop-dong-cau-hoi.js). Trả { co: [mã], khong: [mã], doTin, motChieu } hoặc null. `chu` là sổ tay của nhóm đang giữ bản ghi.
 *
 * CÂU MỘT CHIỀU. Bản ghi có gốc là một câu LOẠI TRỪ của chú giải ("nhóm này không bao gồm X (nhóm kia)") chỉ nói một điều: hàng là
 * X thì thuộc nhóm kia. Nó KHÔNG nói hàng không phải X thì thuộc nhóm chủ sổ tay, càng không nói hàng không phải X thì không thuộc
 * nhóm kia (kẹo mềm không phải "sôcôla trắng" nhưng vẫn thuộc 17.04). Vì vậy với các bản ghi đó nhánh "Không" không loại nhóm nào.
 * Bản ghi một chiều gồm: mọi bản ghi `loaiTru`, và bản ghi `phanBiet` chép lại một bản ghi `loaiTru` của cùng sổ tay (cùng nguồn
 * và cùng lời trích). Đo 14/12/2026 với mô hình thật đóng vai khách (thẻ #3057): 139 ca rơi nhóm đúng ngay trong cửa sổ vì nhánh
 * "Không" của các câu này.
 */
function banGhiGocSoTay(chuSoTay, kia, factKey) {
  let s = null;
  try { s = loadSoTay(chuSoTay); } catch { s = null; }
  if (!s) return null;
  const khoaCua = (nguon, trich) => `phanBietNhom:${[chuSoTay, kia].sort().join('|')}:${bam8(`${nguon}|${trich}`)}`;
  // Khoá của mọi bản ghi loại trừ của sổ tay này trỏ sang nhóm `kia`: bản ghi phanBiet trùng khoá là bản chép của câu loại trừ đó.
  const khoaLoaiTru = new Set();
  for (const x of mang(s.loaiTru)) {
    if (!x || !x.dieuKien || !nhomTrong(x.sangNhom).includes(kia)) continue;
    const cc = x.canCuLoaiTru && x.canCuLoaiTru.trich ? x.canCuLoaiTru : null;
    khoaLoaiTru.add(khoaCua((cc || x).nguon || `so-tay.${chuSoTay}`, (cc || x).trich || x.dieuKien));
  }
  for (const x of mang(s.phanBiet)) {
    if (!x || !x.hoi) continue;
    if (khoaCua(x.nguon || `so-tay.${chuSoTay}`, x.trich || x.hoi) === factKey) {
      const trichKhong = String(x.trichKhong || '').trim();
      const nguonKhong = String(x.nguonKhong || '').trim();
      const haiChieu = x.haiChieu === true && Boolean(trichKhong) && Boolean(nguonKhong);
      // Thiếu trichKhong hoặc nguonKhong thì KHÔNG coi là hai chiều (thẻ #3109).
      const motChieu = haiChieu ? false : (khoaLoaiTru.has(factKey) || x.haiChieu === true);
      return { co: nhomTrong(x.neuCo), khong: nhomTrong(x.neuKhong), doTin: x.nguonLoai || 'AI_NHAP', motChieu, ...(haiChieu ? { haiChieu: true, nguonKhong, trichKhong } : {}) };
    }
  }
  for (const x of mang(s.loaiTru)) {
    if (!x || !x.dieuKien || !nhomTrong(x.sangNhom).includes(kia)) continue;
    const cc = x.canCuLoaiTru && x.canCuLoaiTru.trich ? x.canCuLoaiTru : null;
    if (khoaCua((cc || x).nguon || `so-tay.${chuSoTay}`, (cc || x).trich || x.dieuKien) === factKey) return { co: [kia], khong: [chuSoTay], doTin: x.nguonLoai || 'AI_NHAP', motChieu: true };
  }
  return null;
}
function dauDocSoTay({ ungVien, moTa }) {
  const cau = []; const biLoc = [];
  const uv = [...new Set(mang(ungVien).map(so).filter((m) => m.length >= 4))];
  let ds = [];
  try { ds = (cauPhanBietUngVien({ ungVien: uv.slice(0, 5), productText: String(moTa || '') }) || {}).questions || []; } catch { ds = []; }
  for (const q of ds) {
    const khoa = String(q.factKey || q.key || '');
    const pb = mang(q.ungVienPhanBiet).map(so);
    if (q.loai !== 'PHAN_BIET' || pb.length !== 2 || !pb.every((m) => m.length === 4)) { biLoc.push({ khoa, nguon: 'SO_TAY', lyDo: 'CHUA_HO_TRO_DANG_CAU', loai: q.loai || null }); continue; }
    const g0 = banGhiGocSoTay(pb[0], pb[1], khoa);
    const g1 = banGhiGocSoTay(pb[1], pb[0], khoa);
    const goc = (g0 && g0.haiChieu ? g0 : null) || (g1 && g1.haiChieu ? g1 : null) || g0 || g1;
    const giuCo = goc ? pb.filter((m) => goc.co.includes(m)) : [];
    const giuKhong = goc ? pb.filter((m) => goc.khong.includes(m)) : [];
    if (!goc || giuCo.length !== 1 || giuKhong.length !== 1 || giuCo[0] === giuKhong[0]) { biLoc.push({ khoa, nguon: 'SO_TAY', lyDo: 'KHONG_RO_NHANH' }); continue; }
    const canCuCau = goc.haiChieu
      ? [{ nguon: String(q.nguon || ''), trich: String(q.trich || '') }, { nguon: goc.nguonKhong, trich: goc.trichKhong }]
      : [{ nguon: String(q.nguon || ''), trich: String(q.trich || '') }];
    cau.push({
      khoa, nguon: 'SO_TAY', doTin: goc.doTin,
      noiDung: String(q.questionVi || '').trim().slice(0, DAI_CAU_TOI_DA),
      ungVienPhanBiet: [...pb].sort(),
      // Câu một chiều (gốc là câu loại trừ của chú giải): "Không" giữ cả hai nhóm, chỉ "Có" mới loại được nhóm.
      luaChon: [{ value: 'CO', labelVi: 'Có', giu: giuCo }, { value: 'KHONG', labelVi: 'Không', giu: goc.motChieu ? [...pb].sort() : giuKhong }],
      ...(goc.motChieu ? { motChieu: true } : {}),
      canCuCau,
      vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM',
      ...(q.tacDongThue ? { tacDongThue: q.tacDongThue } : {}),
    });
  }
  return { cau, biLoc };
}

// ── Đầu đọc SOI_TRUC ─────────────────────────────────────────────────────────────────────────────────
// Trục trạng thái và trục thông số đọc từ chính chữ tên nhóm. Trục "chỉ hỏi" của soi-truc.js không vào đây: ràng buộc của nó
// không đủ chắc để loại nhóm (13/12/2026: loại theo dạng thép bác nhầm 857 và 858/TB-TCHQ).
const NHAN_TRANG_THAI = { CAN_NONG: 'Cán nóng', CAN_NGUOI: 'Cán nguội (ép nguội)', CHUA_PHU_MA: 'Chưa phủ, mạ hoặc tráng', DA_PHU_MA: 'Đã phủ, mạ hoặc tráng', DET_THOI: 'Dệt thoi', DET_KIM: 'Dệt kim hoặc móc', KHONG_DET: 'Không dệt', DONG_LANH: 'Đông lạnh', TUOI_UOP_LANH: 'Tươi hoặc ướp lạnh', CHUA_DONG_GOI_BAN_LE: 'Chưa đóng gói để bán lẻ', DA_DONG_GOI_BAN_LE: 'Đã đóng gói để bán lẻ', CHUA_CHAI: 'Chưa chải thô hoặc chải kỹ', DA_CHAI: 'Đã chải thô hoặc chải kỹ', KHONG_NOI: 'Không nối (liền mạch)', CO_MOI_NOI: 'Có mối hàn', SOI_FILAMENT: 'Sợi filament', XO_STAPLE: 'Xơ staple', XO_TONG_HOP: 'Xơ sợi tổng hợp', XO_TAI_TAO: 'Xơ sợi tái tạo', CHUA_CHIA_LIEU_BAN_LE: 'Chưa đóng gói theo liều lượng hoặc bán lẻ', DA_CHIA_LIEU_BAN_LE: 'Đã đóng gói theo liều lượng hoặc bán lẻ', KHONG_TRANG_GIAY: 'Giấy, bìa không tráng', DA_TRANG_VO_CO: 'Giấy, bìa đã tráng cao lanh hoặc chất vô cơ', CHUA_LUU_HOA: 'Cao su chưa lưu hóa', DA_LUU_HOA: 'Cao su đã lưu hóa (trừ cao su cứng)', DA_SONG_CHUA_THUOC: 'Da sống (chưa thuộc)', DA_DA_THUOC: 'Da đã thuộc hoặc da mộc', NGUYEN_SINH_NHUA: 'Dạng nguyên sinh (hạt, bột, lỏng)', PHE_LIEU_NHUA: 'Phế liệu, mẩu vụn plastic', THANH_ONG_TAM_MANG_NHUA: 'Thanh, ống, phụ kiện ống, tấm, màng, dải', CHUA_CACH_DIEN: 'Dây, cáp kim loại chưa cách điện', CO_CACH_DIEN: 'Dây, cáp điện đã cách điện' };
const soGon = (x) => String(x).replace('.', ',');
function dauDocSoiTruc({ ungVien }) {
  const cau = []; const biLoc = [];
  const uv = [...new Set(mang(ungVien).map(so).filter((m) => m.length === 4))];
  const rb = new Map();
  for (const m of uv) { const ten = chu(`bieu:${m}`); if (ten != null) rb.set(m, { ten, r: rangBuocCuaNhom(ten) }); }
  const canCuCua = (ds) => ds.map((m) => ({ idCau: `bieu:${m}`, nguon: `bieu:${m}`, trich: rb.get(m).ten }));

  for (const truc of TRUC_TRANG_THAI) {
    const co = [...rb.entries()].filter(([, v]) => v.r.trangThai[truc.ten]);
    if (co.length < 2) continue;
    if (truc.chiHoi) { biLoc.push({ khoa: `truc:${truc.ten}`, nguon: 'SOI_TRUC', lyDo: 'TRUC_CHI_HOI' }); continue; }
    const pb = co.map(([m]) => m).sort();
    const luaChon = Object.keys(truc.trangThai).map((tt) => ({ value: tt, labelVi: NHAN_TRANG_THAI[tt] || tt, giu: co.filter(([, v]) => [...v.r.trangThai[truc.ten].chapNhan].includes(tt)).map(([m]) => m).sort() })).filter((o) => o.giu.length);
    cau.push({ khoa: `truc:${truc.ten}`, nguon: 'SOI_TRUC', doTin: 'LUAT_SUY', noiDung: truc.cauHoi, ungVienPhanBiet: pb, luaChon, canCuCau: canCuCua(pb), vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM' });
  }

  for (const truc of TRUC_THONG_SO) {
    const co = [...rb.entries()].filter(([, v]) => v.r.thongSo[truc.ten] && mang(v.r.thongSo[truc.ten].khoang).length);
    if (co.length < 2) continue;
    const khoang = co.flatMap(([, v]) => v.r.thongSo[truc.ten].khoang);
    // Chỉ dựng lựa chọn khi mọi ngưỡng theo quy ước "từ X trở lên" / "dưới Y" (đầu dưới đóng, đầu trên mở); khác thì để nguồn khác lo.
    if (khoang.some((k) => (k.min != null && Number.isFinite(k.min) && k.minDong !== true) || (k.max != null && Number.isFinite(k.max) && k.maxDong === true))) { biLoc.push({ khoa: `truc:${truc.ten}`, nguon: 'SOI_TRUC', lyDo: 'NGUONG_KHAC_QUY_UOC' }); continue; }
    const moc = [...new Set(khoang.flatMap((k) => [k.min, k.max]).filter((x) => x != null && Number.isFinite(x)))].sort((a, b) => a - b);
    if (!moc.length) continue;
    const doan = [[-Infinity, moc[0]], ...moc.slice(0, -1).map((x, i) => [x, moc[i + 1]]), [moc[moc.length - 1], Infinity]];
    const trong = (k, [lo, hi]) => (k.min == null || !Number.isFinite(k.min) || k.min <= lo) && (k.max == null || !Number.isFinite(k.max) || k.max >= hi);
    const pb = co.map(([m]) => m).sort();
    const luaChon = doan.map(([lo, hi]) => ({
      value: lo === -Infinity ? `DUOI_${soGon(hi)}` : hi === Infinity ? `TU_${soGon(lo)}` : `TU_${soGon(lo)}_DEN_DUOI_${soGon(hi)}`,
      labelVi: lo === -Infinity ? `Dưới ${soGon(hi)} ${truc.donVi}` : hi === Infinity ? `Từ ${soGon(lo)} ${truc.donVi} trở lên` : `Từ ${soGon(lo)} đến dưới ${soGon(hi)} ${truc.donVi}`,
      giu: co.filter(([, v]) => v.r.thongSo[truc.ten].khoang.some((k) => trong(k, [lo, hi]))).map(([m]) => m).sort(),
    })).filter((o) => o.giu.length);
    cau.push({ khoa: `truc:${truc.ten}`, nguon: 'SOI_TRUC', doTin: 'LUAT_SUY', noiDung: truc.cauHoi, ungVienPhanBiet: pb, luaChon, canCuCau: canCuCua(pb), vaiTroNguoiTraLoi: 'NHA_CUNG_CAP', hinhThucThuThap: 'NHAP_THONG_SO_SO' });
  }
  return { cau, biLoc };
}

const DAU_DOC = {
  SO_TAY: dauDocSoTay,
  SOI_TRUC: dauDocSoiTruc,
  LOP_DI_BANG: dauDocLopDiBang,
  RANH_GIOI_PN6: dauDocRanhGioiPn6,
  SO_TAY_BAC_SAU: dauDocSoTayBacSau,
  BANG_QUYET_DINH: dauDocBangQuyetDinh,
  BAN_DO_4SO: dauDocBanDo4So,
};

/**
 * Gộp câu của mọi nguồn: phân loại, lọc, bỏ trùng, xếp thứ tự.
 *   ds        : câu ở khuôn chung (đầu ra của các đầu đọc)
 *   ungVien   : các mã đang còn sống, theo thứ tự đọc (mã đứng trước quan trọng hơn)
 * Trả { cauCoTheHoi, biLoc, thongKe }. Câu bị lọc luôn có lý do; không câu nào biến mất im lặng.
 */
function gopCau(ds, { ungVien = [] } = {}) {
  const conSong = mang(ungVien).map(so).filter(Boolean);
  const biLoc = []; const giuLai = [];
  for (const c of mang(ds)) {
    if (!c || !c.khoa || !String(c.noiDung || '').trim()) { biLoc.push({ khoa: (c && c.khoa) || null, nguon: (c && c.nguon) || null, lyDo: 'THIEU_KHOA_HOAC_CHU' }); continue; }
    const loaiCau = phanLoaiCau(c.noiDung);
    const loc = (lyDo) => biLoc.push({ khoa: c.khoa, nguon: c.nguon, lyDo, noiDung: String(c.noiDung).slice(0, 160) });
    if (loaiCau === 'THAM_CHIEU') { loc('CAU_THAM_CHIEU'); continue; }
    if (!DO_TIN_DUOC_HOI.includes(c.doTin)) { loc('NGUON_CHUA_DUYET'); continue; }
    if (!mang(c.canCuCau).length || mang(c.canCuCau).some((x) => !String((x && x.trich) || '').trim())) { loc('THIEU_CAN_CU'); continue; }
    if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) { loc('THIEU_VAI_TRO'); continue; }
    // Sau các phép lọc về nguồn, căn cứ và vai trò: câu chưa duyệt vẫn được đếm đúng lý do của nó.
    if (laCauHaiVe(c)) { loc('CAU_HAI_VE'); continue; }
    if (!cauTachDuoc(c, conSong)) { loc('KHONG_TACH_UNG_VIEN'); continue; }
    giuLai.push({ ...c, loaiCau });
  }
  // Bỏ trùng: cùng khoá, hoặc cùng tập mã và cùng chữ, là cùng một câu; giữ câu tin hơn, gộp căn cứ. Hai câu khác chữ trên cùng
  // một cặp mã là hai dữ kiện khác nhau (ví dụ "đã lên men chưa" và "có thay thành phần tự nhiên không"), KHÔNG phải câu trùng.
  const daCo = new Map();
  const ra = [];
  for (const c of [...giuLai].sort((a, b) => hang(a.doTin) - hang(b.doTin))) {
    const khoaTrung = [`chu:${c.ungVienPhanBiet.join(',')}#${chuanChu(c.noiDung)}`, `khoa:${c.khoa}`];
    const cu = khoaTrung.map((k) => daCo.get(k)).find(Boolean);
    if (cu) {
      for (const x of c.canCuCau) if (!cu.canCuCau.some((y) => y.nguon === x.nguon && y.trich === x.trich)) cu.canCuCau.push(x);
      cu.trungVoi = [...(cu.trungVoi || []), { khoa: c.khoa, nguon: c.nguon }];
      biLoc.push({ khoa: c.khoa, nguon: c.nguon, lyDo: 'TRUNG_CAU', gopVao: cu.khoa });
      continue;
    }
    const moi = { ...c, canCuCau: c.canCuCau.map((x) => ({ ...x })), luaChon: c.luaChon.map((o) => ({ ...o, giu: [...o.giu] })) };
    ra.push(moi);
    for (const k of khoaTrung) daCo.set(k, moi);
  }
  // Xếp: bậc thấp trước; câu đụng tới mã đứng đầu thứ tự đọc trước; câu tin hơn trước; chênh thuế lớn trước; rồi theo khoá cho ổn định.
  const viTri = (m) => { const i = conSong.findIndex((s) => cungNhanh(m, s)); return i < 0 ? 999 : i; };
  const bac = (c) => Math.min(...c.ungVienPhanBiet.map((m) => m.length));
  const gan = (c) => Math.min(...c.ungVienPhanBiet.map(viTri));
  const tongViTri = (c) => c.ungVienPhanBiet.map(viTri).sort((a, b) => a - b).slice(0, 2).reduce((a, b) => a + b, 0);
  ra.sort((a, b) => (bac(a) - bac(b)) || (gan(a) - gan(b)) || (tongViTri(a) - tongViTri(b)) || (hang(a.doTin) - hang(b.doTin))
    || (((b.tacDongThue || {}).chenh || 0) - ((a.tacDongThue || {}).chenh || 0)) || (a.khoa < b.khoa ? -1 : a.khoa > b.khoa ? 1 : 0));
  ra.forEach((c, i) => { c.uuTien = i + 1; c.luaChon = themLoiRa(c, conSong); });
  const dem = (ds2, f) => ds2.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {});
  return { cauCoTheHoi: ra, biLoc, thongKe: { soCauVao: mang(ds).length, soCauHoiDuoc: ra.length, theoNguon: dem(ra, (c) => c.nguon), biLocTheoLyDo: dem(biLoc, (x) => x.lyDo) } };
}

/**
 * Cửa hợp nhất: gọi mọi đầu đọc cho tập ứng viên rồi gộp. `nguon` để chọn đầu đọc khi đo; mặc định là tất cả.
 * Trả { phienBan, cauCoTheHoi, biLoc, thongKe } — `cauCoTheHoi` đặt thẳng vào sổ ca của khế ước S7.
 */
function hopNhatCauHoi({ ungVien = [], moTa = '', nguon = Object.keys(DAU_DOC) } = {}) {
  const tat = []; const biLocDauDoc = [];
  for (const ten of mang(nguon)) {
    const doc = DAU_DOC[ten];
    if (!doc) continue;
    try { const r = doc({ ungVien, moTa }); tat.push(...r.cau); biLocDauDoc.push(...r.biLoc); } catch (e) { biLocDauDoc.push({ khoa: null, nguon: ten, lyDo: 'DAU_DOC_LOI', chiTiet: String((e && e.message) || e).slice(0, 120) }); }
  }
  const g = gopCau(tat, { ungVien });
  const biLoc = [...biLocDauDoc, ...g.biLoc];
  const dem = biLoc.reduce((o, x) => { o[x.lyDo] = (o[x.lyDo] || 0) + 1; return o; }, {});
  return { phienBan: PHIEN_BAN, cauCoTheHoi: g.cauCoTheHoi, biLoc, thongKe: { ...g.thongKe, soCauVao: tat.length, biLocTheoLyDo: dem } };
}

/**
 * Áp một câu trả lời lên tập ứng viên. Chỉ loại mã nằm dưới một mã của `ungVienPhanBiet` mà lựa chọn đã chọn KHÔNG giữ; mã ngoài
 * phạm vi của câu không đổi. Trả lời "không rõ" hoặc lựa chọn lạ thì không loại gì. Không sửa đầu vào.
 * Trả { conSong, biLoai: [{ ma, canCuCau, duKien: [khoa] }] } — `biLoai` đặt thẳng vào ungVien.biLoai của sổ ca S7.
 */
function apDungTraLoi(conSong, cau, giaTri) {
  const song = mang(conSong).map(String);
  const chon = mang(cau && cau.luaChon).find((o) => String(o.value) === String(giaTri));
  if (!cau || !chon || String(giaTri) === 'KHONG_RO') return { conSong: song, biLoai: [] };
  const giu = mang(chon.giu).map(String);
  const bo = mang(cau.ungVienPhanBiet).map(String).filter((m) => !giu.includes(m));
  const biLoai = []; const con = [];
  for (const m of song) {
    const duoiMaBo = bo.some((x) => m.startsWith(x));
    const duoiMaGiu = giu.some((x) => m.startsWith(x) || x.startsWith(m));
    if (duoiMaBo && !duoiMaGiu) biLoai.push({ ma: m, canCuCau: mang(cau.canCuCau).map((x) => ({ ...x })), duKien: [cau.khoa] }); else con.push(m);
  }
  if (!con.length) return { conSong: song, biLoai: [] }; // không bao giờ loại sạch ứng viên bằng một câu trả lời
  return { conSong: con, biLoai };
}

module.exports = { PHIEN_BAN, THU_TU_DO_TIN, DO_TIN_DUOC_HOI, GIA_TRI_LOI_RA, NHAN_LOI_RA, phanLoaiCau, laCauHaiVe, cauTachDuoc, dauDocSoTay, dauDocSoiTruc, dauDocLopDiBang, dauDocRanhGioiPn6, dauDocSoTayBacSau, dauDocBangQuyetDinh, dauDocBanDo4So, gopCau, hopNhatCauHoi, apDungTraLoi };
