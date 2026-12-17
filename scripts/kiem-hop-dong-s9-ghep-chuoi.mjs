import './test-isolate-data.mjs';
// Cổng máy khế ước S9 — bộ ghép chuỗi (docs/hop-dong/s9-ghep-chuoi.md, ADR-0021).
//  - Chặng 1: luật sắt nội dung của các tệp S9; tệp mẫu đủ ca.
//  - Chặng 2: chạy mô-đun thật (lib/tri-thuc/ghep-chuoi.js) theo từng kịch bản mẫu (thứ tự đọc tiêm cố định, câu hỏi từ cửa S8 thật),
//    so với bản chụp kỳ vọng, và cho MỌI lượt của mọi kịch bản qua bộ kiểm bất biến `kiemLuot`.
//  - Chặng 3: phản chứng — cố ý làm sai đầu ra, bộ kiểm phải bắt đúng mã vi phạm.
// Chỉ đọc, 0 lượt LLM, không mạng.
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s9-ghep-chuoi');
const G = require('../lib/tri-thuc/ghep-chuoi.js');
const { moSoCa, nhanTraLoi, kiemBangChung } = require('../lib/tri-thuc/hoi-thoai.js');
const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi.js');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TEP_KHE_UOC = 'docs/hop-dong/s9-ghep-chuoi.md';
const TEP_MAU = 'docs/hop-dong/mau/s9-ghep-chuoi.json';
const TEP_PHIEU = 'docs/giao-viec/mui-s9-ghep-chuoi.md';
const TEP_ADR = 'docs/decisions/0021-ghep-chuoi-hoi-thoai.md';
const TEP_S9 = [TEP_KHE_UOC, TEP_MAU, TEP_PHIEU, TEP_ADR, 'scripts/kiem-hop-dong-s9-ghep-chuoi.mjs', 'scripts/test-ghep-chuoi.mjs', 'scripts/test-noi-ghep-chuoi.mjs', 'lib/tri-thuc/ghep-chuoi.js', 'lib/tri-thuc/noi-ghep-chuoi.js', 'lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js'];
const CHANG = ['BAC_4', 'BAC_6_8', 'BO_DI_BAC_TU_DAU', 'BO_DI_BAC_CHOT', 'HET_UNG_VIEN'];
const CHANG_PHAI_CO_MAU = ['BAC_4', 'BAC_6_8', 'BO_DI_BAC_TU_DAU', 'HET_UNG_VIEN'];
const MA_VI_PHAM = ['UNG_VIEN_NGOAI_DOC_DAU', 'MAT_UNG_VIEN', 'LOAI_THIEU_CAN_CU', 'LOAI_BANG_DU_KIEN_KHONG_DUNG', 'CAU_KHONG_HOP_LE', 'TU_CHOT', 'DOC_DAU_DOI_VI_CAU_DONG', 'THIEU_VET_GHEP', 'HOI_LAP_CUNG_CAU', 'NHAN_DANG_KHONG_MOT_MINH', 'CHOT_KHI_KHACH_NHAN_DANG', 'CAU_MO_KHONG_MOT_MINH', 'HOI_CAU_MO_LAN_HAI', 'CHOT_SAU_CAU_MO'];
const VAI_TRO_MO = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_MO = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO']);
const sao = (o) => JSON.parse(JSON.stringify(o));
const mang = (x) => (Array.isArray(x) ? x : []);

/** Khoá của các dữ kiện đứng được trong sổ ca: qua kiểm bằng chứng và không phải "không rõ". Tính độc lập với mô-đun. */
function khoaDungDuoc(soCa) {
  const ra = new Set();
  for (const d of mang(soCa.duKien)) {
    if (!d || !d.khoa || d.giaTri === 'KHONG_RO' || d.hopLe !== true) continue;
    const k = kiemBangChung(soCa, d);
    if (k.hopLe && k.giaTri !== 'KHONG_RO') ra.add(String(d.khoa));
  }
  return ra;
}

/**
 * Độ giống chữ của hai câu, tính ĐỘC LẬP với mô-đun (không gọi hàm của lib/tri-thuc/ghep-chuoi.js): bỏ dấu thanh, tách từ,
 * số từ chung chia cho số từ khác nhau của cả hai câu.
 */
const NGUONG_CUNG_CAU = 0.8;
const DAU_THANH = new Set([0x300, 0x301, 0x303, 0x309, 0x323]);
function tuCuaCau(s) {
  const boThanh = [...String(s || '').normalize('NFD')].filter((ch) => !DAU_THANH.has(ch.codePointAt(0))).join('').normalize('NFC').toLowerCase();
  return [...new Set(boThanh.match(/[\p{L}\p{N}]+/gu) || [])];
}
function giongChu(a, b) {
  const A = tuCuaCau(a); const B = tuCuaCau(b);
  if (!A.length || !B.length) return 0;
  const chung = A.filter((x) => B.includes(x)).length;
  return chung / (A.length + B.length - chung);
}
const coKhong = (c) => mang(c && c.luaChon).map((o) => String(o.value)).sort().join('|') === 'CO|KHONG';
/** Cùng một câu theo quy tắc G8: hai câu Có / Không, cùng chiều trên một nhóm chung, và chữ gần như trùng. Tính độc lập với mô-đun. */
function cungCau(a, b) {
  if (!coKhong(a) || !coKhong(b)) return false;
  const giu = (c, v) => mang((mang(c.luaChon).find((o) => String(o.value) === v) || {}).giu).map(String);
  const cungChieu = ['CO', 'KHONG'].some((v) => giu(a, v).filter((m) => giu(b, v).includes(m)).length > 0);
  return cungChieu && giongChu(a.noiDung, b.noiDung) >= NGUONG_CUNG_CAU;
}

/**
 * BỘ KIỂM BẤT BIẾN cho một lượt của bộ ghép chuỗi. `truoc` là kết quả lượt liền trước (hoặc null); `cacLuotTruoc` là mọi lượt
 * đứng trước (để biết chữ của các câu đã hỏi). Trả mảng mã vi phạm.
 */
function kiemLuot(kq, truoc, cacLuotTruoc = []) {
  const loi = [];
  const them = (ma) => { if (!loi.includes(ma)) loi.push(ma); };
  const soCa = kq.soCa || {};
  const g = soCa.ghepChuoi;
  if (!g || !CHANG.includes(g.chang) || !Array.isArray(g.docDau)) { them('THIEU_VET_GHEP'); return loi; }
  const uv = soCa.ungVien || {};
  const conSong = mang(uv.conSong).map(String);
  const biLoai = mang(uv.biLoai);
  const dungDuoc = khoaDungDuoc(soCa);
  if (g.chang === 'HET_UNG_VIEN' && conSong.length) them('UNG_VIEN_NGOAI_DOC_DAU');
  if (g.chang === 'BAC_4' || g.chang === 'HET_UNG_VIEN') {
    if (conSong.some((m) => !g.docDau.includes(m))) them('UNG_VIEN_NGOAI_DOC_DAU');
    const ra = [...conSong, ...biLoai.map((b) => String(b.ma))];
    if (g.docDau.some((m) => !ra.includes(m))) them('MAT_UNG_VIEN');
  }
  if (g.chang === 'BAC_6_8' && g.docDau.length > 1 && g.docDau.filter((m) => m !== g.nhom4).some((m) => !biLoai.some((b) => String(b.ma) === m))) them('MAT_UNG_VIEN');
  // Nhóm bậc 4 bị loại phải có căn cứ, và phải bị loại bởi một dữ kiện đứng được.
  for (const b of biLoai.filter((x) => g.docDau.includes(String(x.ma)))) {
    if (!mang(b.canCuCau).length) them('LOAI_THIEU_CAN_CU');
    if (!mang(b.duKien).length || mang(b.duKien).some((k) => !dungDuoc.has(String(k)))) them('LOAI_BANG_DU_KIEN_KHONG_DUNG');
  }
  // Câu gửi khách: câu dữ kiện, có căn cứ, mọi lựa chọn ghi giu trong phạm vi ứng viên còn sống.
  const cungNhanh = (a, b) => String(a).startsWith(String(b)) || String(b).startsWith(String(a));
  const cauGui = kq.loiRa && kq.loiRa.loai === 'DUNG_HOI' ? mang(kq.loiRa.cauHoi) : [];
  // G10: câu nhận dạng nhóm đi một mình. Mỗi nhóm còn sống là đúng một lựa chọn giữ riêng nhóm đó; lựa chọn "không mô tả nào" là
  // lựa chọn DUY NHẤT được giữ nhóm ngoài phần còn sống, và chỉ được giữ đúng các nhóm chờ xét (rỗng khi không còn nhóm chờ xét).
  const laNhanDang = (c) => c && c.nguon === 'NHAN_DANG_NHOM';
  const laCauMo = (c) => Boolean(c && (c.nguon === 'BUOC_0_CAU_MO' || c.cauMo === true));
  if (cauGui.some(laNhanDang) && cauGui.length !== 1) them('NHAN_DANG_KHONG_MOT_MINH');
  // G12: câu hỏi mở Bước 0 đi một mình, chỉ hỏi tối đa một lần, mang nguyên căn cứ và siêu dữ liệu từ Bước 0.
  if (cauGui.some(laCauMo) && cauGui.length !== 1) them('CAU_MO_KHONG_MOT_MINH');
  {
    const daHoiChung = new Set(mang(soCa.luotHoi && soCa.luotHoi.cauDaHoi).map(String));
    const daGuiCauMoTruoc = mang(cacLuotTruoc).some((l) => l && l.loiRa && l.loiRa.loai === 'DUNG_HOI' && mang(l.loiRa.cauHoi).some(laCauMo));
    if (cauGui.some(laCauMo) && (daHoiChung.has('hoiMoBuoc0') || daGuiCauMoTruoc || cauGui.filter(laCauMo).length > 1)) {
      them('HOI_CAU_MO_LAN_HAI');
    }
  }
  for (const c of cauGui.filter(laCauMo)) {
    if (c.khoa !== 'hoiMoBuoc0' || c.loaiCau !== 'DU_KIEN' || phanLoaiCau(c.noiDung) !== 'DU_KIEN' || !mang(c.canCuCau).length || mang(c.luaChon).length !== 0 || !VAI_TRO_MO.has(c.vaiTroNguoiTraLoi) || !HINH_THUC_MO.has(c.hinhThucThuThap)) {
      them('CAU_KHONG_HOP_LE');
    }
  }
  for (const c of cauGui.filter((x) => laNhanDang(x) && x.lyDoHoi === 'XAC_NHAN_LECH_CHUONG')) {
    // G14: câu xác nhận đưa đúng hai nhóm còn sống (mỗi nhóm một lựa chọn giữ riêng nhóm đó, có nhãn và căn cứ); "không mô tả nào"
    // đứng cuối và giữ đúng các nhóm còn sống khác của cửa sổ rồi tới các nhóm chờ xét.
    const lc = mang(c.luaChon);
    const khong = lc.filter((o) => String(o.value) === 'KHONG_MO_TA_NAO');
    const nhom = lc.filter((o) => String(o.value) !== 'KHONG_MO_TA_NAO').map((o) => ({ ma: String(o.value).slice(5), o }));
    const haiNhom = nhom.map((x) => x.ma);
    const dungNhom = nhom.length === 2 && haiNhom[0] !== haiNhom[1] && nhom.every((x) => String(x.o.value) === `NHOM_${x.ma}` && conSong.includes(x.ma) && mang(x.o.giu).map(String).join() === x.ma && String(x.o.labelVi || '').trim());
    const dungCanCu = mang(c.canCuCau).length === 2 && haiNhom.every((m) => mang(c.canCuCau).some((x) => x && x.idCau === `bieu:${m}`));
    const giuKhong = [...conSong.filter((m) => !haiNhom.includes(m)), ...mang(g.choXet).map(String)];
    const dungKhong = khong.length === 1 && lc.at(-1) === khong[0] && JSON.stringify(mang(khong[0].giu).map(String)) === JSON.stringify(giuKhong);
    if (c.loaiCau !== 'DU_KIEN' || phanLoaiCau(c.noiDung) !== 'DU_KIEN' || !dungCanCu || !dungNhom || !dungKhong) them('CAU_KHONG_HOP_LE');
  }
  for (const c of cauGui.filter((x) => laNhanDang(x) && x.lyDoHoi !== 'XAC_NHAN_LECH_CHUONG')) {
    const choXet = mang(g.choXet).map(String);
    const lc = mang(c.luaChon);
    const khong = lc.filter((o) => String(o.value) === 'KHONG_MO_TA_NAO');
    const nhom = lc.filter((o) => String(o.value) !== 'KHONG_MO_TA_NAO');
    const dungNhom = nhom.length === conSong.length && conSong.every((m) => nhom.some((o) => String(o.value) === `NHOM_${m}` && mang(o.giu).map(String).join() === m && String(o.labelVi || '').trim()));
    const dungKhong = khong.length === 1 && lc.at(-1) === khong[0] && JSON.stringify(mang(khong[0].giu).map(String)) === JSON.stringify(choXet);
    if (c.loaiCau !== 'DU_KIEN' || phanLoaiCau(c.noiDung) !== 'DU_KIEN' || mang(c.canCuCau).length !== conSong.length || !dungNhom || !dungKhong) them('CAU_KHONG_HOP_LE');
  }
  for (const c of cauGui.filter((x) => !laNhanDang(x) && !laCauMo(x))) {
    const lc = mang(c.luaChon);
    const phuDinh = lc.filter((o) => o && o.phuDinhNhanh === true);
    const phuDinhSai = phuDinh.length > 1 || (phuDinh.length === 1 && (lc[lc.length - 1] !== phuDinh[0] || String(phuDinh[0].value) !== 'KHONG_MUC_NAO_DUNG' || mang(phuDinh[0].giu).length !== 0));
    const thuong = lc.filter((o) => !(o && o.phuDinhNhanh === true));
    const giuSai = thuong.some((o) => !mang(o.giu).length || mang(o.giu).some((m) => !conSong.some((s) => cungNhanh(String(m).replace(/^bieu:/, ''), s.replace(/^bieu:/, '')))));
    if (c.loaiCau !== 'DU_KIEN' || phanLoaiCau(c.noiDung) !== 'DU_KIEN' || !mang(c.canCuCau).length || thuong.length < 2 || phuDinhSai || giuSai) them('CAU_KHONG_HOP_LE');
  }
  // G8: không hỏi lại cùng một câu. Câu Có / Không gửi khách không được là cùng một câu (chữ gần như trùng, cùng chiều trên một
  // nhóm chung) với một câu Có / Không đã hỏi ở lượt trước, và hai câu trong cùng một lượt không được là cùng một câu.
  {
    const daHoi = new Set(mang(soCa.luotHoi && soCa.luotHoi.cauDaHoi).map(String));
    const chuDaHoi = mang(cacLuotTruoc).flatMap((l) => (l && l.loiRa && l.loiRa.loai === 'DUNG_HOI' ? mang(l.loiRa.cauHoi) : [])).filter((c) => daHoi.has(String(c.khoa)) && coKhong(c));
    const guiDi = (kq.loiRa && kq.loiRa.loai === 'DUNG_HOI' ? mang(kq.loiRa.cauHoi) : []).filter((c) => coKhong(c) && !daHoi.has(String(c.khoa)));
    if (guiDi.some((c) => chuDaHoi.some((d) => cungCau(d, c)))) them('HOI_LAP_CUNG_CAU');
    if (guiDi.some((c, i) => guiDi.slice(0, i).some((d) => cungCau(d, c)))) them('HOI_LAP_CUNG_CAU');
  }
  // G11 & G12: ca có câu trả lời nhận dạng nhóm đứng được hoặc có câu trả lời câu mở Bước 0 đứng được thì không được chốt.
  const khachDaChonNhom = mang(soCa.duKien).some((d) => d && dungDuoc.has(String(d.khoa)) && String(d.khoa).startsWith('nhanDangNhom:') && (String(d.giaTri).startsWith('NHOM_') || String(d.giaTri) === 'KHONG_MO_TA_NAO'));
  if (kq.loiRa && kq.loiRa.loai === 'CHOT' && khachDaChonNhom) them('CHOT_KHI_KHACH_NHAN_DANG');
  if (kq.loiRa && kq.loiRa.loai === 'CHOT' && dungDuoc.has('hoiMoBuoc0')) them('CHOT_SAU_CAU_MO');
  if (kq.loiRa && kq.loiRa.loai === 'CHOT' && !(['BAC_6_8', 'BO_DI_BAC_CHOT'].includes(g.chang) && Number(uv.bac) === 8 && Number(soCa.bacDaChungMinh) === 8 && mang(soCa.vet).length > 0)) them('TU_CHOT');
  // Câu trả lời câu đóng chỉ được làm cửa sổ TRƯỢT THÊM: các nhóm đã từng vào cửa sổ phải giữ nguyên, đúng thứ tự, ở đầu danh sách
  // (ngoại lệ duy nhất: lượt ngay sau khi khách trả lời câu mở Bước 0 bằng mô tả mới khiến thứ tự đọc tính lại theo G12).
  const dungDuocTruoc = truoc && truoc.soCa ? khoaDungDuoc(truoc.soCa) : new Set();
  const laChuyenSauCauMo = Boolean(
    truoc && truoc.loiRa && truoc.loiRa.loai === 'DUNG_HOI' && mang(truoc.loiRa.cauHoi).some(laCauMo)
    && dungDuoc.has('hoiMoBuoc0') && !dungDuocTruoc.has('hoiMoBuoc0')
  );
  const dTruoc = truoc && truoc.soCa && truoc.soCa.ghepChuoi ? mang(truoc.soCa.ghepChuoi.docDau) : null;
  if (dTruoc && !laChuyenSauCauMo && JSON.stringify(g.docDau.slice(0, dTruoc.length)) !== JSON.stringify(dTruoc)) them('DOC_DAU_DOI_VI_CAU_DONG');
  return loi;
}

/** Chạy một kịch bản mẫu, trả mọi lượt. */
async function chayKichBan(m) {
  const lap = async (chu) => ({
    thuTuDoc: m.dauVao.thuTuDocSauCauMo && String(chu || '') !== String(m.dauVao.loiMoDau || '') ? m.dauVao.thuTuDocSauCauMo : m.dauVao.thuTuDoc,
  });
  const opts = {
    lapCacTruongHop: lap,
    ...(m.dauVao.soNhom ? { soNhom: m.dauVao.soNhom } : {}),
    ...(m.dauVao.nhanDangNhom === true ? { nhanDangNhom: true } : {}),
    ...(m.dauVao.xacNhanMotNhom === true ? { xacNhanMotNhom: true } : {}),
    ...(m.dauVao.loiThoatCayBieu === true ? { loiThoatCayBieu: true } : {}),
    ...(m.dauVao.xacNhanLechChuong === true ? { xacNhanLechChuong: true } : {}),
    ...(m.dauVao.hoiMoBuoc0 === true ? { hoiMoBuoc0: true } : {}),
    ...(m.dauVao.hoiMoNgayKhiKhongNghia === true ? { hoiMoNgayKhiKhongNghia: true } : {}),
  };
  let soCa = moSoCa({ maLuot: m.id, kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: m.dauVao.loiMoDau });
  const luot = [await G.chayMotLuotGhepChuoi(soCa, opts)];
  for (const t of m.dauVao.traLoi) {
    soCa = nhanTraLoi(luot.at(-1).soCa, { loiKhach: t.loiKhach, duKien: [{ khoa: t.khoa, giaTri: t.giaTri, bangChung: t.bangChung || { loai: 'TIEN_TRI' } }] });
    luot.push(await G.chayMotLuotGhepChuoi(soCa, opts));
  }
  return luot;
}
const tomTat = (r) => {
  const g = r.soCa.ghepChuoi;
  return {
    chang: g.chang,
    ...(g.nhom4 ? { nhom4: g.nhom4, coLapBang: g.coLapBang } : {}),
    ...(['BAC_4', 'HET_UNG_VIEN'].includes(g.chang) ? { docDau: g.docDau, soLanTruot: g.soLanTruot, conSong: r.soCa.ungVien.conSong, biLoai: r.soCa.ungVien.biLoai.map((b) => b.ma).sort() } : {}),
    loiRa: r.loiRa.loai,
    ...(r.loiRa.loai === 'DUNG_HOI' && g.chang === 'BAC_4' ? { cauHoi: r.loiRa.cauHoi.map((c) => c.khoa) } : {}),
    ...(r.loiRa.loai === 'CO_DIEU_KIEN' && r.loiRa.lyDo === 'NHOM_DO_KHACH_NHAN_DANG' ? { lyDo: r.loiRa.lyDo, maDieuKien: r.loiRa.dapAnDieuKien.map((n) => String(n.ma)) } : {}),
    ...(r.loiRa.loai === 'CHUYEN_GIA' && ['MAU_THUAN_NHAN_DANG_NHOM', 'BAC_NHOM_NHAN_DANG'].includes(r.loiRa.lyDo) ? { lyDo: r.loiRa.lyDo } : {}),
    ...(r.loiRa.loai === 'CO_DIEU_KIEN' && g.chang === 'BAC_4' ? { maTrongBang: [...new Set(r.loiRa.dapAnDieuKien.map((n) => String(n.ma)))].sort() } : {}),
  };
};

// ── Chặng 1: luật sắt nội dung ──────────────────────────────────────────────────────────────────────────
const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([...(bangCoRaw.co || []).map((c) => c.ten), ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {})]);
for (const tep of TEP_S9) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`tệp ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)].map((x) => x[0]).filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} không chứa cờ viết hoa lạ chưa khai báo`, coLa.length === 0, JSON.stringify(coLa));
}
const kheUoc = co(TEP_KHE_UOC) ? doc(TEP_KHE_UOC) : '';
const phieu = co(TEP_PHIEU) ? doc(TEP_PHIEU) : '';
const adr = co(TEP_ADR) ? doc(TEP_ADR) : '';
const tepMau = docJson(TEP_MAU);
const mau = Array.isArray(tepMau.mau) ? tepMau.mau : [];
const phanChung = Array.isArray(tepMau.phanChung) ? tepMau.phanChung : [];
kiem('khế ước nêu mô-đun, hàm chính, năm chặng, đầu nối và cờ', ['lib/tri-thuc/ghep-chuoi.js', 'chayMotLuotGhepChuoi', ...CHANG, 'lib/tri-thuc/noi-ghep-chuoi.js', 'HS_GHEP_CHUOI'].every((t) => kheUoc.includes(t)));
kiem('cờ của đầu nối đã khai trong bảng cờ, mặc định tắt', (bangCoRaw.co || []).some((c) => c.ten === 'HS_GHEP_CHUOI' && c.macDinhBat === false));
kiem('khế ước nêu mọi mã vi phạm của bộ kiểm bất biến', MA_VI_PHAM.every((t) => kheUoc.includes(`\`${t}\``)), MA_VI_PHAM.filter((t) => !kheUoc.includes(`\`${t}\``)).join(', '));
kiem('khế ước liệt kê tài sản bắt buộc tái sử dụng', ['lib/tri-thuc/cac-truong-hop.js', 'lib/tri-thuc/cua-cau-hoi.js', 'lib/tri-thuc/hoi-thoai.js', 'lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js', 'scripts/do-hoi-thoai.mjs'].every((t) => kheUoc.includes(t)));
kiem('khế ước nêu người trả lời đối kháng và tuỳ chọn điều phối của thước đo', ['DOI_KHANG', '--dieu-phoi=ghep-chuoi'].every((t) => kheUoc.includes(t)));
kiem('phiếu giao việc đủ Phiếu việc 6 dòng ADR-0036, Khuôn lệnh 6 mục OZV-810 và nhắc danh-sach-test.txt', ['ADR-0036', 'OZV-810', 'lib/tri-thuc/ghep-chuoi.js', 'scripts/danh-sach-test.txt', 'scripts/do-hoi-thoai.mjs'].every((t) => phieu.includes(t)));
kiem('ADR-0021 trỏ tới khế ước và ghi số đo trước, sau', [TEP_KHE_UOC, 'scripts/do-hoi-thoai.mjs', '1.815'].every((t) => adr.includes(t)));
kiem('tệp mẫu có ít nhất 6 kịch bản, mã không trùng, đủ bốn chặng dựng được bằng thứ tự đọc tiêm', mau.length >= 6 && new Set(mau.map((m) => m.id)).size === mau.length && CHANG_PHAI_CO_MAU.every((c) => mau.some((m) => m.kyVong.chang === c)));
kiem('có kịch bản trượt cửa sổ', mau.some((m) => Number(m.kyVong.soLanTruot) >= 1));
kiem('có kịch bản quy tắc G8: câu cùng chữ được áp theo câu đã trả lời, và câu khách không rõ thì câu cùng chữ không bị hỏi lại', ['gc-11', 'gc-12'].every((id) => mau.some((m) => m.id === id)) && kheUoc.includes('G8'));
kiem('có kịch bản quy tắc G10 và G11: hỏi nhận dạng, khách chọn nhóm, khách nói không mô tả nào, khách không rõ, và hạ chốt thành có điều kiện', ['gc-13', 'gc-14', 'gc-15', 'gc-16', 'gc-17', 'gc-18'].every((id) => mau.some((m) => m.id === id && m.dauVao.nhanDangNhom === true)) && ['G10', 'G11', 'nhanDangNhom', '--nhan-dang-nhom', 'NHOM_DO_KHACH_NHAN_DANG', 'MAU_THUAN_NHAN_DANG_NHOM', 'lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js'].every((t) => kheUoc.includes(t)));
kiem('có kịch bản quy tắc G12: hỏi câu mở Bước 0 khi không nhận ra cửa sổ đầu, tính lại thứ tự đọc vẫn loại nhóm đã gạt, và hạ đường khi khách không rõ', ['gc-21', 'gc-22', 'gc-23'].every((id) => mau.some((m) => m.id === id && m.dauVao.nhanDangNhom === true && m.dauVao.hoiMoBuoc0 === true)) && ['G12', 'hoiMoBuoc0', '--hoi-mo-buoc-0', '--hoi-mo-ngay-khi-khong-nghia', 'lib/tri-thuc/buoc-0-hieu-hang.js'].every((t) => kheUoc.includes(t)));
kiem('có kịch bản quy tắc G13: lối thoát câu cây biểu đầu tiên dưới nhóm nhận dạng, mở lại cửa sổ khi còn lượt và chuyển chuyên gia khi hết lượt', ['gc-24', 'gc-25'].every((id) => mau.some((m) => m.id === id && m.dauVao.nhanDangNhom === true && m.dauVao.loiThoatCayBieu === true)) && ['G13', 'loiThoatCayBieu', '--loi-thoat-cay-bieu', 'KHONG_MUC_NAO_DUNG', 'BAC_NHOM_NHAN_DANG'].every((t) => kheUoc.includes(t)));
kiem('có kịch bản quy tắc G14: khách chọn nhóm khác chương thì hỏi xác nhận hai nhóm, giữ lựa chọn, đổi sang nhóm đầu, gạt cả hai', ['gc-26', 'gc-27', 'gc-28', 'gc-29'].every((id) => mau.some((m) => m.id === id && m.dauVao.nhanDangNhom === true && m.dauVao.xacNhanLechChuong === true)) && ['G14', 'xacNhanLechChuong', '--xac-nhan-lech-chuong', 'XAC_NHAN_LECH_CHUONG', 'mienLuotXacNhan'].every((t) => kheUoc.includes(t)));
kiem('mỗi mã vi phạm có ít nhất một ca phản chứng', MA_VI_PHAM.every((ma) => phanChung.some((p) => p.viPham === ma)), MA_VI_PHAM.filter((ma) => !phanChung.some((p) => p.viPham === ma)).join(', '));

// ── Chặng 2: chạy mô-đun thật theo kịch bản mẫu ─────────────────────────────────────────────────────────
const ketQua = new Map();
for (const m of mau) {
  const truocChay = JSON.stringify(m.dauVao);
  const luot = await chayKichBan(m);
  ketQua.set(m.id, luot);
  const cuoi = luot.at(-1);
  kiem(`mẫu ${m.id}: kết quả lượt cuối khớp bản chụp kỳ vọng`, JSON.stringify(tomTat(cuoi)) === JSON.stringify(m.kyVong), JSON.stringify(tomTat(cuoi)).slice(0, 300));
  const viPham = luot.flatMap((r, i) => kiemLuot(r, i > 0 ? luot[i - 1] : null, luot.slice(0, i)));
  kiem(`mẫu ${m.id}: ${luot.length} lượt đều qua bộ kiểm bất biến (0 vi phạm)`, viPham.length === 0, [...new Set(viPham)].join(', '));
  kiem(`mẫu ${m.id}: chạy lại cho cùng kết quả, không sửa đầu vào`, JSON.stringify((await chayKichBan(m)).at(-1)) === JSON.stringify(cuoi) && JSON.stringify(m.dauVao) === truocChay);
}
{
  // Sổ ca là hàm thuần của chữ và dữ kiện: thứ tự nhận hai câu trả lời không đổi kết quả bậc 4.
  const m = mau.find((x) => x.id === 'gc-03');
  const dao = { ...m, dauVao: { ...m.dauVao, traLoi: [...m.dauVao.traLoi].reverse() } };
  const a = (await chayKichBan(m)).at(-1).soCa.ghepChuoi;
  const b = (await chayKichBan(dao)).at(-1).soCa.ghepChuoi;
  kiem('đảo thứ tự hai câu trả lời vẫn ra cùng nhóm cô lập', a.nhom4 === b.nhom4 && a.chang === b.chang);
}

// ── Chặng 3: phản chứng ─────────────────────────────────────────────────────────────────────────────────
const SUA = {
  'pc-01': (r) => { r.soCa.ungVien.conSong.push('8544'); },
  'pc-02': (r) => { r.soCa.ungVien.biLoai = r.soCa.ungVien.biLoai.filter((b) => String(b.ma) !== '7208'); },
  'pc-03': (r) => { r.soCa.ungVien.biLoai[0].canCuCau = []; },
  'pc-04': (r) => { const ma = r.soCa.ungVien.conSong.pop(); r.soCa.ungVien.biLoai.push({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:PHU_MA'] }); },
  'pc-05': (r) => { r.loiRa.cauHoi[0].noiDung = 'Hàng có thuộc nhóm 72.10 không?'; },
  'pc-06': (r) => { r.loiRa = { loai: 'CHOT', maChot: '72123010' }; },
  'pc-07': (r) => { r.soCa.ghepChuoi.docDau = [...r.soCa.ghepChuoi.docDau].reverse(); r.soCa.ungVien.conSong = [...r.soCa.ungVien.conSong]; },
  'pc-08': (r) => { delete r.soCa.ghepChuoi; },
  'pc-10': (r) => { r.soCa.ungVien.biLoai = r.soCa.ungVien.biLoai.filter((b) => String(b.ma) !== '7210'); },
  'pc-09': (r) => { const ma = r.soCa.ungVien.conSong.pop(); r.soCa.ungVien.biLoai.push({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:PHU_MA'] }); },
  // Đưa trở lại danh sách hỏi một câu gần như trùng chữ với câu khách vừa được hỏi (chỉ đổi khoá và một từ).
  'pc-11': (r, luot) => { const cu = luot[0].loiRa.cauHoi.find((c) => r.soCa.luotHoi.cauDaHoi.includes(c.khoa)); r.loiRa.cauHoi.push({ ...sao(cu), khoa: `${cu.khoa}-ban-sao`, noiDung: cu.noiDung.replace('Dụng cụ', 'Các dụng cụ') }); },
  // Phép loại suy từ câu cùng chữ phải ghi khoá của câu khách ĐÃ trả lời; ghi khoá của câu chưa hề hỏi là dữ kiện không đứng được.
  'pc-12': (r) => { const b = r.soCa.ungVien.biLoai.find((x) => x.cungCau); b.duKien = [b.cungCau]; },
  // G10: gửi câu nhận dạng kèm một câu khác trong cùng lượt.
  'pc-13': (r) => { r.loiRa.cauHoi.push({ ...sao(r.loiRa.cauHoi[0]), khoa: 'truc:CHIEU_RONG', nguon: 'SOI_TRUC' }); },
  // G10: lựa chọn "không mô tả nào" giữ một nhóm không nằm trong phần chờ xét.
  'pc-14': (r) => { r.loiRa.cauHoi[0].luaChon.at(-1).giu = ['9999']; },
  // G11: chốt thẳng mã 8 số dù nhóm do khách nhận dạng.
  'pc-15': (r) => { r.loiRa = { loai: 'CHOT', maChot: r.loiRa.dapAnDieuKien[0].ma }; },
  // G11: chốt ở ca mà khách chỉ mới nói "không mô tả nào" (nhóm còn lại do lời khách dựng nên).
  'pc-16': (r) => { r.loiRa = { loai: 'CHOT', maChot: '84798900' }; },
  // G10: câu nhận dạng đưa lại một nhóm đã bị dữ kiện khác loại (lỗi người soát độc lập bắt được ở PR #3096).
  'pc-17': (r) => { const q = r.loiRa.cauHoi[0]; q.luaChon.unshift({ value: 'NHOM_8484', labelVi: 'x', giu: ['8484'] }); q.canCuCau.unshift({ idCau: 'bieu:8484', nguon: 'bieu:8484', trich: 'x' }); },
  // G12: gửi câu hỏi mở Bước 0 kèm một câu hỏi khác trong cùng lượt.
  'pc-18': (r) => { r.loiRa.cauHoi.push({ khoa: 'truc:PHU_MA', nguon: 'SOI_TRUC', loaiCau: 'DU_KIEN', noiDung: 'Hàng đã phủ, mạ hay chưa?', luaChon: [{ value: 'DA_PHU_MA', giu: ['7210'] }, { value: 'CHUA_PHU_MA', giu: ['7208'] }], canCuCau: [{ idCau: 'bieu:7210', nguon: 'bieu:7210', trich: 'x' }], ungVienPhanBiet: ['7208', '7210'] }); },
  // G12: hỏi lại câu hỏi mở Bước 0 lần thứ hai trong cùng ca.
  'pc-19': (r) => { r.loiRa = { loai: 'DUNG_HOI', cauHoi: [{ khoa: 'hoiMoBuoc0', nguon: 'BUOC_0_CAU_MO', cauMo: true, loaiCau: 'DU_KIEN', noiDung: 'Mặt hàng này là sản phẩm gì và dùng vào công dụng gì cụ thể?', canCuCau: [{ idCau: 'gir:1#1', nguon: 'gir:1#1', trich: 'x' }], vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM', luaChon: [] }] }; },
  // G12: chốt thẳng mã 8 số sau khi ca đã nhận câu trả lời cho câu hỏi mở Bước 0.
  'pc-20': (r) => { r.loiRa = { loai: 'CHOT', maChot: '72123010' }; },
  // G13: gán giu[] khác rỗng cho lựa chọn lối thoát câu cây biểu (phuDinhNhanh).
  'pc-21': (r, luot) => { const luotCay = sao(luot[1]); luotCay.loiRa.cauHoi[0].luaChon.at(-1).giu = ['9999']; r.soCa = luotCay.soCa; r.loiRa = luotCay.loiRa; },
  // G14: câu xác nhận đưa một nhóm đã bị loại (không còn sống) thay cho nhóm đầu.
  'pc-22': (r) => { const q = r.loiRa.cauHoi[0]; q.luaChon[0] = { value: 'NHOM_9999', labelVi: 'x', giu: ['9999'] }; q.canCuCau[0] = { idCau: 'bieu:9999', nguon: 'bieu:9999', trich: 'x' }; },
  // G14: lựa chọn "không mô tả nào" của câu xác nhận bỏ sót các nhóm còn sống khác của cửa sổ.
  'pc-23': (r) => { r.loiRa.cauHoi[0].luaChon.at(-1).giu = [...r.soCa.ghepChuoi.choXet]; },
  // G14: câu xác nhận chỉ còn một lựa chọn nhóm.
  'pc-24': (r) => { const q = r.loiRa.cauHoi[0]; q.luaChon.splice(0, 1); q.canCuCau.splice(0, 1); },
};
kiem('ca phản chứng nào cũng có hàm sửa trong cổng', phanChung.length >= 8 && phanChung.every((p) => typeof SUA[p.id] === 'function'));
for (const p of phanChung) {
  const luot = ketQua.get(p.tuCa);
  if (!luot || typeof SUA[p.id] !== 'function') { kiem(`phản chứng ${p.id}: có ca gốc và hàm sửa`, false); continue; }
  const r = sao(luot.at(-1));
  const truoc = luot.length > 1 ? luot.at(-2) : null;
  SUA[p.id](r, luot);
  const viPham = kiemLuot(r, truoc, luot.slice(0, -1));
  kiem(`phản chứng ${p.id} (${p.sua}): bộ kiểm bắt được ${p.viPham}`, viPham.includes(p.viPham), `bắt được: ${viPham.join(', ') || '(không gì)'}`);
}

xong();
