import './test-isolate-data.mjs';
// Cổng máy khế ước S8 — cửa hợp nhất câu hỏi phân biệt (docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md, ADR-0019).
//  - Chặng 1: luật sắt nội dung của các tệp S8; tệp mẫu đủ ca.
//  - Chặng 2: chạy cửa thật (lib/tri-thuc/cua-cau-hoi.js) trên từng ca mẫu, so với bản chụp kỳ vọng, và cho đầu ra thật qua BỘ KIỂM
//    BẤT BIẾN (`kiemCauHoi`, `kiemApDung`). Câu của nguồn SOI_TRUC phải ghim đúng chữ tên nhóm trong kho luật; câu của nguồn SO_TAY
//    phải tìm lại được bản ghi gốc trong sổ tay và nhánh có/không phải khớp bản ghi đó.
//  - Chặng 3: phản chứng — cố ý làm sai đầu ra, bộ kiểm phải bắt đúng mã vi phạm.
// Chỉ đọc, 0 lượt LLM, không mạng.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s8-cua-hop-nhat-cau-hoi');
const C = require('../lib/tri-thuc/cua-cau-hoi.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { loadSoTay } = require('../lib/so-tay-gates.js');
const { rangBuocCuaNhom } = require('../lib/tri-thuc/soi-truc.js');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TEP_KHE_UOC = 'docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md';
const TEP_MAU = 'docs/hop-dong/mau/s8-cua-hop-nhat-cau-hoi.json';
const TEP_PHIEU = 'docs/giao-viec/mui-s8-cua-hop-nhat-cau-hoi.md';
const TEP_ADR = 'docs/decisions/0019-cua-hop-nhat-cau-hoi.md';
const TEP_S8 = [TEP_KHE_UOC, TEP_MAU, TEP_PHIEU, TEP_ADR, 'scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs', 'scripts/do-phu-cau-hoi.mjs', 'lib/tri-thuc/cua-cau-hoi.js'];
const LY_DO_LOC = ['CAU_THAM_CHIEU', 'NGUON_CHUA_DUYET', 'THIEU_CAN_CU', 'THIEU_VAI_TRO', 'KHONG_TACH_UNG_VIEN', 'TRUNG_CAU', 'KHONG_RO_NHANH', 'CHUA_HO_TRO_DANG_CAU', 'TRUC_CHI_HOI', 'NGUONG_KHAC_QUY_UOC', 'THIEU_KHOA_HOAC_CHU', 'DAU_DOC_LOI'];
const LY_DO_DAU_DOC = ['KHONG_RO_NHANH', 'CHUA_HO_TRO_DANG_CAU', 'TRUC_CHI_HOI', 'NGUONG_KHAC_QUY_UOC', 'DAU_DOC_LOI'];
const VAI_TRO = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
const HINH_THUC = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];
const MA_VI_PHAM = ['GOI_Y_NHANH_TRONG_CAU', 'CAU_THAM_CHIEU_LOT', 'NGUON_CHUA_DUYET_LOT', 'KHONG_TACH_UNG_VIEN', 'THU_TU_SAI', 'THIEU_CAN_CU', 'THIEU_VAI_TRO', 'TRUNG_KHOA', 'CAN_CU_KHONG_GHIM', 'GIU_TRAI_CHU_LUAT', 'NHANH_KHONG_KHOP_SO_TAY', 'LY_DO_LOC_LA', 'MAT_UNG_VIEN', 'LOAI_NGOAI_PHAM_VI', 'LOAI_THIEU_CAN_CU', 'LOAI_SACH_UNG_VIEN', 'KHONG_RO_MA_VAN_LOAI'];
const sao = (o) => JSON.parse(JSON.stringify(o));
const nhomTrong = (v) => [...new Set(String(v || '').match(/\d{2}\.?\d{2}/g) || [])].map((x) => x.replace(/\D/g, '').slice(0, 4));

/** BỘ KIỂM BẤT BIẾN cho danh sách câu hỏi mà cửa trả ra. Trả mảng mã vi phạm (rỗng = hợp lệ). */
function kiemCauHoi(kq, ungVien) {
  const loi = [];
  const them = (ma) => { if (!loi.includes(ma)) loi.push(ma); };
  const ds = Array.isArray(kq.cauCoTheHoi) ? kq.cauCoTheHoi : [];
  if (new Set(ds.map((c) => c.khoa)).size !== ds.length) them('TRUNG_KHOA');
  ds.forEach((c, i) => {
    if (c.uuTien !== i + 1) them('THU_TU_SAI');
    if (/→/u.test(String(c.noiDung))) them('GOI_Y_NHANH_TRONG_CAU');
    if (c.loaiCau !== 'DU_KIEN' || C.phanLoaiCau(c.noiDung) !== 'DU_KIEN') them('CAU_THAM_CHIEU_LOT');
    if (!C.DO_TIN_DUOC_HOI.includes(c.doTin)) them('NGUON_CHUA_DUYET_LOT');
    if (!Array.isArray(c.canCuCau) || !c.canCuCau.length || c.canCuCau.some((x) => !String((x && x.trich) || '').trim())) them('THIEU_CAN_CU');
    if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) them('THIEU_VAI_TRO');
    if (!C.cauTachDuoc(c, ungVien)) them('KHONG_TACH_UNG_VIEN');
    if (c.nguon === 'SOI_TRUC') {
      // căn cứ phải là đúng chữ tên nhóm; lựa chọn về ngưỡng phải khớp ngưỡng đọc được từ chính chữ đó
      if ((c.canCuCau || []).some((x) => chu(x.idCau) !== x.trich)) them('CAN_CU_KHONG_GHIM');
      for (const o of c.luaChon || []) {
        const m = /^DUOI_(\d+(?:,\d+)?)$/.exec(String(o.value));
        if (!m) continue;
        const nguong = Number(m[1].replace(',', '.'));
        const tenTruc = String(c.khoa).replace(/^truc:/, '');
        for (const ma of o.giu || []) {
          const r = (rangBuocCuaNhom(chu(`bieu:${ma}`)).thongSo || {})[tenTruc];
          if (r && (r.khoang || []).every((k) => k.min != null && Number.isFinite(k.min) && k.min >= nguong)) them('GIU_TRAI_CHU_LUAT');
        }
      }
    }
    if (c.nguon === 'SO_TAY') {
      // tìm lại bản ghi gốc trong sổ tay theo khoá (băm của nguồn và lời trích); nhánh có/không phải khớp bản ghi đó
      const [a, b] = c.ungVienPhanBiet || [];
      const co2 = ((c.luaChon || []).find((o) => o.value === 'CO') || {}).giu || [];
      const khong2 = ((c.luaChon || []).find((o) => o.value === 'KHONG') || {}).giu || [];
      const khoaCua = (nguon, trich) => `phanBietNhom:${[a, b].sort().join('|')}:${createHash('sha256').update(`${nguon}|${trich}`).digest('hex').slice(0, 8)}`;
      let khop = false;
      for (const [chuSo, kia] of [[a, b], [b, a]]) {
        const s = loadSoTay(chuSo);
        if (!s) continue;
        for (const x of s.phanBiet || []) if (x && x.hoi && khoaCua(x.nguon || `so-tay.${chuSo}`, x.trich || x.hoi) === c.khoa && nhomTrong(x.neuCo).includes(co2[0]) && nhomTrong(x.neuKhong).includes(khong2[0])) khop = true;
        for (const x of s.loaiTru || []) {
          if (!x || !x.dieuKien || !nhomTrong(x.sangNhom).includes(kia)) continue;
          const cc = x.canCuLoaiTru && x.canCuLoaiTru.trich ? x.canCuLoaiTru : x;
          if (khoaCua(cc.nguon || `so-tay.${chuSo}`, cc.trich || x.dieuKien) === c.khoa && co2[0] === kia && khong2[0] === chuSo) khop = true;
        }
      }
      if (!khop) them('NHANH_KHONG_KHOP_SO_TAY');
    }
  });
  for (const b of (kq.biLoc || [])) if (!LY_DO_LOC.includes(b.lyDo)) them('LY_DO_LOC_LA');
  return loi;
}

/** BỘ KIỂM BẤT BIẾN cho phép áp câu trả lời. */
function kiemApDung(dauVao, kq) {
  const loi = [];
  const song = dauVao.conSong.map(String);
  const chon = (dauVao.cau.luaChon || []).find((o) => String(o.value) === String(dauVao.giaTri));
  const giu = chon ? chon.giu.map(String) : [];
  const bo = (dauVao.cau.ungVienPhanBiet || []).map(String).filter((m) => !giu.includes(m));
  const ra = [...(kq.conSong || []), ...(kq.biLoai || []).map((b) => b.ma)].map(String);
  if (ra.length !== song.length || !song.every((m) => ra.includes(m))) loi.push('MAT_UNG_VIEN');
  if ((kq.biLoai || []).some((b) => !bo.some((x) => String(b.ma).startsWith(x)))) loi.push('LOAI_NGOAI_PHAM_VI');
  if ((kq.biLoai || []).some((b) => !Array.isArray(b.canCuCau) || !b.canCuCau.length || !(b.duKien || []).includes(dauVao.cau.khoa))) loi.push('LOAI_THIEU_CAN_CU');
  if (!(kq.conSong || []).length) loi.push('LOAI_SACH_UNG_VIEN');
  if ((String(dauVao.giaTri) === 'KHONG_RO' || !chon) && (kq.biLoai || []).length) loi.push('KHONG_RO_MA_VAN_LOAI');
  return loi;
}

// ── Chặng 1: luật sắt nội dung ──────────────────────────────────────────────────────────────────────────
const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([...(bangCoRaw.co || []).map((c) => c.ten), ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {})]);
for (const tep of TEP_S8) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`tệp ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)].map((m) => m[0]).filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} không chứa cờ viết hoa lạ chưa khai báo`, coLa.length === 0, JSON.stringify(coLa));
}
const kheUoc = co(TEP_KHE_UOC) ? doc(TEP_KHE_UOC) : '';
const phieu = co(TEP_PHIEU) ? doc(TEP_PHIEU) : '';
const adr = co(TEP_ADR) ? doc(TEP_ADR) : '';
const tepMau = docJson(TEP_MAU);
const mau = Array.isArray(tepMau.mau) ? tepMau.mau : [];
const phanChung = Array.isArray(tepMau.phanChung) ? tepMau.phanChung : [];
kiem('khế ước nêu mô-đun, bốn hàm chính và cờ dự kiến chữ thường', ['lib/tri-thuc/cua-cau-hoi.js', 'hopNhatCauHoi', 'gopCau', 'apDungTraLoi', 'phanLoaiCau', 'hs_cua_cau_hoi'].every((t) => kheUoc.includes(t)));
kiem('khế ước nêu mọi lý do lọc mà cửa dùng', LY_DO_LOC.every((t) => kheUoc.includes(t)), JSON.stringify(LY_DO_LOC.filter((t) => !kheUoc.includes(t))));
kiem('khế ước nêu mọi mã vi phạm dùng trong ca phản chứng', phanChung.every((p) => kheUoc.includes(p.viPham)), JSON.stringify(phanChung.filter((p) => !kheUoc.includes(p.viPham)).map((p) => p.viPham)));
kiem('khế ước liệt kê tài sản bắt buộc tái sử dụng', ['lib/hop-dong-cau-hoi.js', 'cauPhanBietUngVien', 'lib/so-tay-gates.js', 'lib/tri-thuc/soi-truc.js', 'lib/tri-thuc/hoi-thoai.js', 'lib/tri-thuc/phan-vai-cau-hoi.js'].every((t) => kheUoc.includes(t)));
kiem('phiếu giao việc đủ Phiếu việc 6 dòng ADR-0036, Khuôn lệnh 6 mục OZV-810 và nhắc danh-sach-test.txt', ['ADR-0036', 'OZV-810', 'lib/tri-thuc/cua-cau-hoi.js', 'scripts/danh-sach-test.txt', 'scripts/do-phu-cau-hoi.mjs'].every((t) => phieu.includes(t)));
kiem('ADR-0019 trỏ tới khế ước và ghi số đo độ phủ', [TEP_KHE_UOC, 'scripts/do-phu-cau-hoi.mjs', '8.144'].every((t) => adr.includes(t)));
kiem('tệp mẫu có ít nhất 6 ca, mã không trùng, đủ ba loại ca', mau.length >= 6 && new Set(mau.map((m) => m.id)).size === mau.length && ['HOP_NHAT', 'AP_DUNG', 'GOP'].every((l) => mau.some((m) => m.loai === l)));

// ── Chặng 2: chạy cửa thật trên ca mẫu ──────────────────────────────────────────────────────────────────
const chay = (m) => (m.loai === 'HOP_NHAT' ? C.hopNhatCauHoi(sao(m.dauVao)) : m.loai === 'GOP' ? C.gopCau(sao(m.dauVao.cau), { ungVien: m.dauVao.ungVien }) : C.apDungTraLoi(sao(m.dauVao.conSong), sao(m.dauVao.cau), m.dauVao.giaTri));
for (const m of mau) {
  const truoc = JSON.stringify(m.dauVao);
  const kq = chay(m);
  kiem(`mẫu ${m.id}: cửa không sửa đầu vào và cho kết quả như nhau khi chạy lại`, JSON.stringify(m.dauVao) === truoc && JSON.stringify(chay(m)) === JSON.stringify(kq));
  if (m.loai === 'HOP_NHAT') {
    const tom = { cau: kq.cauCoTheHoi.map((c) => ({ khoa: c.khoa, nguon: c.nguon, doTin: c.doTin, noiDung: c.noiDung, giu: Object.fromEntries(c.luaChon.map((o) => [o.value, o.giu])) })), biLocTheoLyDo: kq.thongKe.biLocTheoLyDo };
    kiem(`mẫu ${m.id}: ${kq.cauCoTheHoi.length} câu hỏi được và phần bị lọc khớp bản chụp kỳ vọng`, JSON.stringify(tom) === JSON.stringify(m.kyVong), JSON.stringify(tom).slice(0, 300));
    const viPham = kiemCauHoi(kq, m.dauVao.ungVien);
    kiem(`mẫu ${m.id}: đầu ra thật qua bộ kiểm bất biến (0 vi phạm)`, viPham.length === 0, viPham.join(', '));
    kiem(`mẫu ${m.id}: mọi câu bị lọc đều mang một lý do có trong bảng`, kq.biLoc.every((b) => LY_DO_LOC.includes(b.lyDo)));
    kiem(`mẫu ${m.id}: không câu nào biến mất (số câu vào khâu gộp = số câu hỏi được + số câu bị lọc ở khâu gộp)`, kq.thongKe.soCauVao === kq.cauCoTheHoi.length + kq.biLoc.filter((b) => !LY_DO_DAU_DOC.includes(b.lyDo)).length, `vào ${kq.thongKe.soCauVao}, hỏi được ${kq.cauCoTheHoi.length}`);
  } else if (m.loai === 'GOP') {
    const tom = { khoa: kq.cauCoTheHoi.map((c) => c.khoa), doTin: kq.cauCoTheHoi.map((c) => c.doTin), soCanCu: kq.cauCoTheHoi.map((c) => c.canCuCau.length), biLoc: kq.biLoc.map((b) => ({ khoa: b.khoa, lyDo: b.lyDo })) };
    kiem(`mẫu ${m.id}: kết quả gộp khớp kỳ vọng`, JSON.stringify(tom) === JSON.stringify(m.kyVong), JSON.stringify(tom).slice(0, 300));
    kiem(`mẫu ${m.id}: số câu vào bằng số câu hỏi được cộng số câu bị lọc`, m.dauVao.cau.length === kq.cauCoTheHoi.length + kq.biLoc.length);
  } else {
    kiem(`mẫu ${m.id}: kết quả áp câu trả lời khớp kỳ vọng`, JSON.stringify(kq) === JSON.stringify(m.kyVong), JSON.stringify(kq).slice(0, 300));
    const viPham = kiemApDung(m.dauVao, kq);
    kiem(`mẫu ${m.id}: qua bộ kiểm bất biến của phép áp (0 vi phạm)`, viPham.length === 0, viPham.join(', '));
  }
}
kiem('s8-01 và s8-03: có câu tham chiếu bị lọc, đúng lý do', ['s8-01', 's8-03'].every((id) => (mau.find((m) => m.id === id).kyVong.biLocTheoLyDo.CAU_THAM_CHIEU || 0) >= 1));
kiem('s8-02: ba trục thành ba câu, hai trục chỉ hỏi bị lọc', mau.find((m) => m.id === 's8-02').kyVong.cau.filter((c) => c.nguon === 'SOI_TRUC').length === 3 && mau.find((m) => m.id === 's8-02').kyVong.biLocTheoLyDo.TRUC_CHI_HOI === 2);
kiem('phân loại câu: câu gọi nhóm, chương, phần, mã, chú giải là tham chiếu; câu về đặc tính là dữ kiện',
  ['Hàng hoá có phải là sơn thuộc nhóm 32.08?', 'Hàng có thuộc các nhóm từ 04.01 đến 04.04 không?', 'Có phải vải thuộc Chương 59?', 'Hàng thuộc Phần XVI?', 'Có thoả Chú giải 2 không?', 'Hàng mang mã 8501 phải không?'].every((t) => C.phanLoaiCau(t) === 'THAM_CHIEU')
  && ['Vải dệt kim sợi dọc có tạo vòng lông?', 'Chiều rộng của hàng là bao nhiêu mm?', 'Thành phần vi sinh vật có lợi là gì?', 'Hàng là dải cách điện?'].every((t) => C.phanLoaiCau(t) === 'DU_KIEN'));
{
  const dai = 'nhóm 3 '.repeat(40000);
  const t0 = Date.now();
  C.phanLoaiCau(dai); C.gopCau([{ khoa: 'k', nguon: 'SO_TAY', doTin: 'AI_DA_KIEM', noiDung: dai, ungVienPhanBiet: ['7210', '7212'], luaChon: [{ value: 'CO', labelVi: 'Có', giu: ['7210'] }, { value: 'KHONG', labelVi: 'Không', giu: ['7212'] }], canCuCau: [{ nguon: 'x', trich: 'y' }], vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM' }], { ungVien: ['7210', '7212'] });
  C.hopNhatCauHoi({ ungVien: ['7210', '7212'], moTa: 'thép '.repeat(40000) });
  kiem('chịu tải: chữ 40.000 từ lặp xử lý dưới 2 giây (luật 9 quy tắc 6b)', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

// ── Chặng 3: phản chứng ─────────────────────────────────────────────────────────────────────────────────
const SUA = {
  'pc-01': (kq) => { kq.cauCoTheHoi[0].noiDung += ' (có → nhóm 40.16; không → nhóm 39.26)'; },
  'pc-02': (kq) => { kq.cauCoTheHoi[0].noiDung = 'Hàng hoá có phải là sơn thuộc nhóm 32.08?'; },
  'pc-03': (kq) => { kq.cauCoTheHoi[0].doTin = 'AI_NHAP'; },
  'pc-04': (kq) => { for (const o of kq.cauCoTheHoi[0].luaChon) o.giu = [...kq.cauCoTheHoi[0].ungVienPhanBiet]; },
  'pc-05': (kq) => { [kq.cauCoTheHoi[0], kq.cauCoTheHoi[1]] = [kq.cauCoTheHoi[1], kq.cauCoTheHoi[0]]; },
  'pc-06': (kq) => { kq.cauCoTheHoi[0].canCuCau = []; },
  'pc-07': (kq) => { kq.conSong = kq.conSong.filter((m) => m !== '8544'); kq.biLoai.push({ ma: '8544', canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }); },
  'pc-08': (kq) => { kq.biLoai = kq.biLoai.filter((b) => b.ma !== '7208'); },
  'pc-09': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.khoa === 'truc:CHIEU_RONG'); c.luaChon.find((o) => o.value === 'DUOI_600').giu.push('7210'); c.luaChon.find((o) => o.value === 'TU_600').giu = c.luaChon.find((o) => o.value === 'TU_600').giu.filter((m) => m !== '7210'); },
  'pc-10': (kq) => { delete kq.cauCoTheHoi[0].vaiTroNguoiTraLoi; },
  'pc-11': (kq) => { kq.cauCoTheHoi[1].khoa = kq.cauCoTheHoi[0].khoa; },
  'pc-12': (kq) => { kq.cauCoTheHoi.find((x) => x.nguon === 'SOI_TRUC').canCuCau[0].trich += ' x'; },
  'pc-13': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.nguon === 'SO_TAY'); const [a, b] = c.luaChon; [a.giu, b.giu] = [b.giu, a.giu]; },
  'pc-14': (kq) => { kq.biLoc[0].lyDo = 'TU_DAT'; },
  'pc-15': (kq) => { kq.biLoai[0].canCuCau = []; },
  'pc-16': (kq) => { kq.biLoai.push(...kq.conSong.map((ma) => ({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }))); kq.conSong = []; },
  'pc-17': (kq) => { const ma = kq.conSong.pop(); kq.biLoai.push({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }); },
};
kiem('có ít nhất 8 ca phản chứng, ca nào cũng có hàm sửa trong cổng', phanChung.length >= 8 && phanChung.every((p) => typeof SUA[p.id] === 'function'));
kiem('mỗi mã vi phạm của hai bộ kiểm bất biến có ít nhất một ca phản chứng', MA_VI_PHAM.every((ma) => phanChung.some((p) => p.viPham === ma)), MA_VI_PHAM.filter((ma) => !phanChung.some((p) => p.viPham === ma)).join(', '));
kiem('khế ước mục 8 liệt kê đúng các mã vi phạm đó', MA_VI_PHAM.every((ma) => kheUoc.includes(`\`${ma}\``)));
for (const p of phanChung) {
  const goc = mau.find((m) => m.id === p.tuCa);
  if (!goc || typeof SUA[p.id] !== 'function') { kiem(`phản chứng ${p.id}: có ca gốc và hàm sửa`, false); continue; }
  const kq = sao(chay(goc));
  SUA[p.id](kq);
  const viPham = goc.loai === 'AP_DUNG' ? kiemApDung(goc.dauVao, kq) : kiemCauHoi(kq, goc.dauVao.ungVien);
  kiem(`phản chứng ${p.id} (${p.sua}): bộ kiểm bắt được ${p.viPham}`, viPham.includes(p.viPham), `bắt được: ${viPham.join(', ') || '(không gì)'}`);
}

xong();
