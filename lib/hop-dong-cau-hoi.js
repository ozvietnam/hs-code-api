// lib/hop-dong-cau-hoi.js — HỢP ĐỒNG CÂU HỎI cho ERP / Cổng OZ (#2700 H-2/H-5/H-8, ozvietnam/ozplugin#692 G-2/G-10).
//
// VÌ SAO: ERP lưu câu trả lời của khách theo NGUYÊN VĂN câu chữ ⇒ máy đổi chữ là khách bị hỏi lại; cùng một dữ kiện
// (vd công suất) mang tên khác nhau ở /api/classify, /api/so-tay-questions, /api/declaration-sheet. Hợp đồng này thêm
// (KHÔNG đổi / xoá trường cũ, KHÔNG đổi thứ tự câu) vào mỗi câu hỏi:
//   factKey        — khoá dữ kiện ỔN ĐỊNH: khoá tu-vung@2 khi có (anh-xa-cu tra khoá cũ → khoá mới); câu cấu trúc
//                    (phân biệt nhóm / phân nhóm / dòng) mang khoá dựng từ mã + nguồn trích, cùng dữ liệu ⇒ cùng khoá.
//   factKeyNguon   — 'tu-vung@2' | 'truong-khai' | 'cau-truc' | 'llm' (llm: khoá dò theo chữ câu LLM, có thể null)
//   ungVienPhanBiet— các mã mà câu trả lời phân định (nhóm 4 / phân nhóm 6 / dòng 8 số)
//   tacDongThue    — chênh thuế MFN giữa các mã đó {mfnMin, mfnMax, chenh, ...} khi tính được
//   uuTien         — hạng 1..n theo khả năng phân biệt ứng viên + tác động thuế (H-8); KHÔNG sắp lại mảng
//   batBuoc        — true cho tối đa 3 câu đứng đầu theo uuTien mà là câu PHÂN LOẠI (không phải trường khai TT39 / câu LLM)
// TẤT ĐỊNH: không gọi LLM, không đổi prompt hay số lượt, không đổi mã / trạng thái. Lỗi bất kỳ ⇒ trả nguyên đầu vào.

const crypto = require('crypto');
const { taxData } = require('./data');
const { loadSoTay, tacDongThueDong8 } = require('./so-tay-gates');
// Chỉ mượn hàm rút / khớp từ khoá THUẦN (không đọc kho cạnh) — cùng luật khớp mà câu phân biệt nhóm của /api/classify dùng.
const { tuKhoa, khopDieuKien, tapTuMoTa } = require('./do-thi/tu-khoa');
const T = () => require('./hs-tree.js');

const TRAN_BAT_BUOC = 3;
const TRAN_UNG_VIEN = 5;
const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const bam8 = (s) => crypto.createHash('sha256').update(String(s || '')).digest('hex').slice(0, 8);
const dot4 = (h) => `${h.slice(0, 2)}.${h.slice(2, 4)}`;

const { factKeyCua, factKeyTheoChu, laCauGopDaDuKien } = require('./fact-key');

// ───────────────────────── tác động thuế giữa các mã ─────────────────────────
const soThue = (raw) => { const m = String(raw ?? '').trim().match(/^(\d+(?:[.,]\d+)?)/); return m ? Number(m[1].replace(',', '.')) : null; };
let _dsMa = null;
const dsMa8 = () => (_dsMa ||= Object.keys(taxData).filter((k) => k.length === 8).sort());
/** MFN của từng mã (4/6/8 số: mọi dòng 8 số dưới nó) và chênh lệch chung. Thiếu dữ liệu ⇒ null. */
function tacDongThueGiua(maList) {
  const theoMa = [];
  for (const ma of [...new Set((maList || []).map(nz).filter((m) => m.length >= 4))]) {
    const v = dsMa8().filter((k) => k.startsWith(ma)).map((k) => soThue(taxData[k]?.mfn)).filter((x) => x != null);
    if (v.length) theoMa.push({ ma, mfnMin: Math.min(...v), mfnMax: Math.max(...v) });
  }
  if (theoMa.length < 2) return null;
  const mfnMin = Math.min(...theoMa.map((x) => x.mfnMin));
  const mfnMax = Math.max(...theoMa.map((x) => x.mfnMax));
  return { mfnMin, mfnMax, chenh: Number((mfnMax - mfnMin).toFixed(2)), theoMa };
}

// ───────────────────────── xếp hạng (H-8) ─────────────────────────
// Điểm cơ sở theo bậc của câu: câu phân định NHÓM quan trọng nhất (sai nhóm thì mọi thứ sau sai), rồi phân nhóm, rồi dòng.
const DIEM_LOAI = {
  PHAN_BIET_NHOM: 400, PHAN_BIET: 400, PHAN_NHOM_6: 300,
  DONG_8: 200, CHON_DONG_8: 200, DONG_BIEU: 200,
  CONG_SO_TAY: 100, CONG: 100,
  TRUONG_KHAI: 0, TT39: 0,
};
const LA_CAU_PHAN_LOAI = (loai) => (DIEM_LOAI[loai] ?? 50) >= 100;

function xepHang(qs) {
  const diem = qs.map((q, i) => ({
    i,
    d: (DIEM_LOAI[q.loai] ?? 50)
      + Math.min(Number(q.tacDongThue?.chenh) || 0, 100)
      + ((q.ungVienPhanBiet || []).length > 1 ? 10 : 0),
    phanLoai: LA_CAU_PHAN_LOAI(q.loai),
  }));
  const thuTu = [...diem].sort((a, b) => b.d - a.d || a.i - b.i);
  const uuTien = new Map(thuTu.map((x, r) => [x.i, r + 1]));
  const batBuoc = new Set(thuTu.filter((x) => x.phanLoai).slice(0, TRAN_BAT_BUOC).map((x) => x.i));
  return qs.map((q, i) => ({ ...q, uuTien: uuTien.get(i), batBuoc: batBuoc.has(i) }));
}

const MA_TRONG = (s, re) => [...new Set([...String(s || '').matchAll(re)].map((m) => nz(m[0])))];

// ───────────────────────── /api/classify ─────────────────────────
/** Thêm hợp đồng vào một câu của nextAction.questions (đường sổ tay lib/hoi-theo-so-tay.js hoặc câu LLM). */
function cauClassify(q, { top4 } = {}) {
  const o = { ...q };
  const khoa = q.khoa || q.fact || q.attribute || null;
  const loai = q.loai || null;
  const pn6 = Array.isArray(q.phanNhom) && q.phanNhom[0] ? nz(q.phanNhom[0]) : null;
  if (loai === 'PHAN_BIET_NHOM') {
    const nhom = [...new Set([top4, ...(q.doiNhom || []).map(nz)].filter((h) => h && h.length === 4))].sort();
    o.factKey = `phanBietNhom:${nhom.join('|')}:${bam8(`${q.nguon}|${q.trich}`)}`; o.factKeyNguon = 'cau-truc';
    o.ungVienPhanBiet = nhom;
    const t = tacDongThueGiua(nhom); if (t) o.tacDongThue = t;
  } else if (loai === 'PHAN_NHOM_6') {
    const ds = MA_TRONG((q.options || []).join(' '), /\b\d{4}\.\d{2}\b/g).filter((m) => m.length === 6);
    o.factKey = `phanNhom6:${top4 || (ds[0] || '').slice(0, 4)}`; o.factKeyNguon = 'cau-truc';
    if (ds.length) o.ungVienPhanBiet = ds;
    const t = tacDongThueGiua(ds); if (t) o.tacDongThue = t;
  } else if (loai === 'CHON_DONG_8') {
    const ds = MA_TRONG((q.options || []).join(' '), /\b\d{4}\.\d{2}\.\d{2}\b/g);
    o.factKey = `chonDong8:${pn6 || (ds[0] || '').slice(0, 6)}`; o.factKeyNguon = 'cau-truc';
    if (ds.length) o.ungVienPhanBiet = ds;
    const t = tacDongThueGiua(ds); if (t) o.tacDongThue = t;
  } else if (loai === 'DONG_8' && /^la_\d{8}$/.test(String(khoa))) {
    o.factKey = `laDong:${String(khoa).slice(3)}`; o.factKeyNguon = 'cau-truc';
    if (pn6) { const t = tacDongThueGiua(dsMa8().filter((k) => k.startsWith(pn6))); if (t) { o.tacDongThue = t; o.ungVienPhanBiet = t.theoMa.map((x) => x.ma); } }
  } else if (loai === 'CONG_SO_TAY') {
    o.factKey = `congSoTay:${String(khoa).replace(/_\d{6}$/, '')}:${pn6 || ''}`; o.factKeyNguon = 'cau-truc';
  } else {
    const fk = factKeyCua(khoa) || (q.fact ? factKeyCua(q.fact) : null);
    if (fk) Object.assign(o, fk);
    else if (!loai) { o.factKey = factKeyTheoChu(q.fact || q.questionVi); o.factKeyNguon = 'llm'; }
    else { o.factKey = khoa || null; o.factKeyNguon = loai === 'TRUONG_KHAI' ? 'truong-khai' : 'cau-truc'; }
    if (loai === 'DONG_8' && pn6 && khoa) {
      const t = tacDongThueDong8({ hs: pn6, fact: q.fact || khoa });
      if (t) { o.tacDongThue = t; if (t.dong?.length) o.ungVienPhanBiet = t.dong; }
    }
  }
  if (o.factKey === undefined) o.factKey = null;
  return o;
}

// ───────────────────────── lọc câu trùng attrs & điền bù dossier.product (#2956, #2957) ─────────────────────────
const SIEU_DU_LIEU_BO_QUA = new Set([
  'tenHang', 'name', 'productName', 'nameZh', 'tenHangZh', 'specs', 'technicalSpec',
  'thongSoKhach', 'facts', 'supplierHs', 'tier', 'auto', 'debug', 'boQuaCache',
  'dinhDanh', 'imageTexts', 'loaiToKhai', 'duKien', 'evidence', 'bangChung',
]);
const TRUONG_BODY_THUOC_TINH = [
  'chatLieu', 'material', 'congDung', 'purpose', 'customerDescription', 'chucNang',
  'manufacturer', 'nhaSanXuat', 'brand', 'nhanHieu', 'thuongHieu', 'model', 'modelNumber',
  'dimensions', 'kichThuoc', 'size', 'duongKinhTrong', 'duongKinhNgoai', 'duongKinh',
  'ren', 'kieuRen', 'tieuChuanRen', 'apSuat', 'congSuat', 'dienAp', 'trongLuong', 'khoiLuong', 'dungTich',
];
const NHOM_KHOA_DONG_NGHIA = [
  ['duongKinhTrong', 'duong_kinh_trong', 'innerDiameter', 'internalDiameter', 'pipeDiameter', 'boreDiameter'],
  ['duongKinhNgoai', 'duong_kinh_ngoai', 'outerDiameter', 'externalDiameter'],
  ['duongKinh', 'duong_kinh', 'diameter'],
  ['kichThuoc', 'kich_thuoc', 'dimensions', 'size', 'quyCach', 'quy_cach'],
  ['congDung', 'cong_dung', 'dungCho', 'dung_cho', 'application', 'purpose', 'endUse', 'machineFunction', 'applianceFunction'],
  ['chatLieu', 'chat_lieu', 'vatLieu', 'vat_lieu', 'material', 'composition', 'polymerType'],
  ['nhanHieu', 'nhan_hieu', 'thuongHieu', 'thuong_hieu', 'brand', 'trademark'],
  ['nhaSanXuat', 'nha_san_xuat', 'manufacturer', 'nsx'],
  ['model', 'modelNumber', 'kyHieu', 'ky_hieu', 'maHieu', 'ma_hieu', 'kyMaHieu'],
  ['ren', 'kieuRen', 'kieu_ren', 'tieuChuanRen', 'tieu_chuan_ren', 'buocRen', 'threadType', 'thread', 'threadStandard'],
  ['apSuat', 'ap_suat', 'pressure', 'pressureRating'],
  ['congSuat', 'cong_suat', 'power', 'powerCapacity'],
  ['dienAp', 'dien_ap', 'voltage', 'outputVoltage'],
  ['trongLuong', 'trong_luong', 'khoiLuong', 'khoi_luong', 'weight', 'netWeight'],
  ['dungTich', 'dung_tich', 'theTich', 'the_tich', 'capacity', 'volume', 'volumeMl'],
];
const LOAI_CAU_TRUC = new Set(['PHAN_BIET_NHOM', 'PHAN_BIET', 'PHAN_NHOM_6', 'CHON_DONG_8', 'CONG_SO_TAY', 'CONG']);
const TIEN_TO_CAU_TRUC = ['phanBietNhom:', 'phanNhom6:', 'chonDong8:', 'laDong:', 'congSoTay:'];
// Trục định tính mở ở cấp DONG_8: hoSoChu đã đọc attrs.congDung/chatLieu trước chotDong8; nếu vẫn hỏi DONG_8
// nghĩa là mô tả chung chưa đủ tách dòng 8 số ⇒ chỉ lọc khi khách trả lời đích danh trong attrs.facts[].
const TRUC_DONG8_DINH_TINH_MO = new Set([
  'dungcho', 'congdung', 'application', 'purpose', 'enduse', 'machinefunction', 'appliancefunction',
  'chatlieu', 'vatlieu', 'material', 'composition', 'polymertype',
]);
const RE_CHU_HAN = /[\u4E00-\u9FFF]/;
const RE_DUONG_KINH_GOP = /(?:đường\s+kính|duong\s+kinh|(?<![\p{L}\d])diameter(?![\p{L}\d]))/iu;
const RE_REN_GOP = /(?:(?:tiêu\s+chuẩn|tieu\s+chuan|kiểu|kieu|loại|loai|bước|buoc|thông\s+số|thong\s+so|cỡ|co)\s+ren(?![\p{L}\d])|(?<![\p{L}\d])(?:ren\s+(?:trong|ngoài|ngoai|ống|ong|kết\s+nối|ket\s+noi|hệ|he)|thread(?:\s+(?:type|standard|size|pitch))?)(?![\p{L}\d])|(?:và|va|hoặc|hoac|[,/])\s*ren(?![\p{L}\d]))/iu;
const RE_NSX_GOP = /(?:nhà\s+sản\s+xuất|nha\s+san\s+xuat|hãng\s+sản\s+xuất|hang\s+san\s+xuat|(?<![\p{L}\d])(?:nsx|manufacturer)(?![\p{L}\d]))/iu;
const RE_NHAN_HIEU_GOP = /(?:nhãn\s+hiệu|nhan\s+hieu|thương\s+hiệu|thuong\s+hieu|(?<![\p{L}\d])(?:brand|trademark)(?![\p{L}\d]))/iu;
const RE_PHEP_TUYEN = /(?:hoặc|hoac|\/|(?<![\p{L}\d])or(?![\p{L}\d]))/iu;
const RE_PHEP_HOI = /(?:(?<![\p{L}\d])(?:và|va|and)(?![\p{L}\d])|&|,)/iu;

const laObjThuan = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
const laRong = (v) => v == null || String(v).trim() === '';
const KHOA_KICH_THUOC_GOP = new Set(['kichthuoc', 'dimensions', 'size', 'quycach']);
const RE_KICH_THUOC_GOP_CHUOI = /^\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?)?\s*$/iu;
const RE_KICH_THUOC_RONG_GIA = /^(?:-|n\/a|none|null|undefined|chua\s*ro|khong\s*ro|\?+)$/i;

function tachKichThuocGop(chu) {
  const s = String(chu || '').trim().slice(0, 120);
  if (!s) return null;
  const m = RE_KICH_THUOC_GOP_CHUOI.exec(s);
  if (!m) return null;
  const [, a, u1, b, u2, c, u3] = m;
  const donVi = u3 || u2 || u1 || '';
  if (!donVi) return null;
  const num = (v) => Number(String(v).replace(',', '.'));
  if (!(num(a) > 0 && num(b) > 0) || (c !== undefined && !(num(c) > 0))) return null;
  const dvA = u1 || donVi;
  const dvB = u2 || donVi;
  const dvC = u3 || donVi;
  return {
    chieuDai: `${a} ${dvA}`,
    chieuRong: `${b} ${dvB}`,
    ...(c !== undefined ? { chieuCao: `${c} ${dvC}` } : {}),
    baChieu: c !== undefined,
  };
}
const chuanKhoa = (s) => String(s || '')
  .slice(0, 200)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '');

let _bangDongNghia = null;
function bangDongNghia() {
  if (_bangDongNghia) return _bangDongNghia;
  const map = new Map();
  for (const nhom of NHOM_KHOA_DONG_NGHIA) {
    const tap = new Set();
    for (const k of nhom) {
      const kc = chuanKhoa(k);
      if (kc) tap.add(kc);
      const fk = factKeyCua(k)?.factKey;
      if (fk) {
        const fc = chuanKhoa(fk);
        if (fc) tap.add(fc);
      }
    }
    for (const kc of tap) map.set(kc, tap);
  }
  _bangDongNghia = map;
  return map;
}

function chuoiGiaTri(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (Array.isArray(v)) return v.map(chuoiGiaTri).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const gt = v.valueVi ?? v.giaTri ?? v.value;
    const dv = v.donVi ?? v.unit;
    if (gt != null) return `${chuoiGiaTri(gt)}${dv ? ` ${String(dv).trim()}` : ''}`.trim();
  }
  return '';
}

function thuThapDuKienDaCo({ attrs, body } = {}) {
  const tapDaCo = new Set();
  const tapFactsRieng = new Set();
  const giaTri = new Map();
  const bn = bangDongNghia();
  const themTap = (dich, kc) => {
    if (!kc) return;
    dich.add(kc);
    const nhom = bn.get(kc);
    if (nhom) for (const m of nhom) dich.add(m);
  };
  const themKhoa = (k, valStr, laTuFacts = false) => {
    const raw = String(k || '').trim();
    if (!raw) return;
    const kc = chuanKhoa(raw);
    const fk = factKeyCua(raw)?.factKey;
    const fc = fk ? chuanKhoa(fk) : '';
    const laKhoaKichThuoc = KHOA_KICH_THUOC_GOP.has(kc) || KHOA_KICH_THUOC_GOP.has(fc);
    if (laKhoaKichThuoc && valStr) {
      const fVal = String(valStr).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ').trim();
      if (RE_KICH_THUOC_RONG_GIA.test(fVal)) return;
    }
    themTap(tapDaCo, kc);
    if (laTuFacts) themTap(tapFactsRieng, kc);
    if (fc) {
      themTap(tapDaCo, fc);
      if (laTuFacts) themTap(tapFactsRieng, fc);
    }
    if (/\s|[^\x00-\x7F]/.test(raw)) {
      const theoChu = factKeyTheoChu(raw);
      if (theoChu) {
        const tc = chuanKhoa(theoChu);
        themTap(tapDaCo, tc);
        if (laTuFacts) themTap(tapFactsRieng, tc);
      }
    }
    if (valStr) {
      if (kc && !giaTri.has(kc)) giaTri.set(kc, valStr);
      if (fc && !giaTri.has(fc)) giaTri.set(fc, valStr);
      if (laKhoaKichThuoc) {
        const kt = tachKichThuocGop(valStr);
        if (kt) {
          const ganChieu = (tenKhoa, gt) => {
            const c = chuanKhoa(tenKhoa);
            themTap(tapDaCo, c);
            if (laTuFacts) themTap(tapFactsRieng, c);
            if (gt && !giaTri.has(c)) giaTri.set(c, gt);
          };
          ganChieu('chieuDai', kt.chieuDai);
          ganChieu('chieuRong', kt.chieuRong);
          ganChieu('coDuKienKichThuoc', valStr);
          if (kt.baChieu) {
            ganChieu('chieuCao', kt.chieuCao);
            ganChieu('chieuDay', kt.chieuCao);
          }
        }
      }
    }
  };
  const quetObj = (obj) => {
    if (!laObjThuan(obj)) return;
    for (const [k, v] of Object.entries(obj)) {
      if (SIEU_DU_LIEU_BO_QUA.has(k)) continue;
      if (typeof v === 'boolean') { themKhoa(k, ''); continue; }
      const s = chuoiGiaTri(v);
      if (s) themKhoa(k, s);
    }
  };
  quetObj(attrs);
  quetObj(body?.attributes);
  quetObj(body?.thongSo);
  if (laObjThuan(body)) {
    for (const k of TRUONG_BODY_THUOC_TINH) {
      const s = chuoiGiaTri(body[k]);
      if (s) themKhoa(k, s);
    }
  }
  const dsFacts = Array.isArray(attrs?.facts) && attrs.facts.length ? attrs.facts : (Array.isArray(body?.facts) ? body.facts : []);
  for (const f of dsFacts) {
    if (!f || typeof f !== 'object') continue;
    const s = chuoiGiaTri(f.valueVi);
    if (!s) continue;
    if (f.key) themKhoa(f.key, s, true);
    if (f.labelVi) {
      const fkLbl = factKeyTheoChu(f.labelVi);
      if (fkLbl) themKhoa(fkLbl, s, true);
    }
  }
  const ungVienZh = [
    attrs?.nameZh, attrs?.tenHangZh, body?.nameZh, body?.tenHangZh,
    laObjThuan(body?.attributes) ? body.attributes.nameZh : null,
    laObjThuan(body?.attributes) ? body.attributes.tenHangZh : null,
    laObjThuan(body?.thongSo) ? body.thongSo.nameZh : null,
    laObjThuan(body?.thongSo) ? body.thongSo.tenHangZh : null,
  ];
  let tenHangZh = null;
  for (const z of ungVienZh) {
    const s = chuoiGiaTri(z);
    if (s && RE_CHU_HAN.test(s)) { tenHangZh = s; break; }
  }
  return { tapDaCo, tapFactsRieng, giaTri, tenHangZh };
}

function laCauCauTruc(q) {
  if (!q || typeof q !== 'object') return false;
  if (LOAI_CAU_TRUC.has(q.loai)) return true;
  const fk = String(q.factKey || '');
  return TIEN_TO_CAU_TRUC.some((p) => fk.startsWith(p));
}

function nenLocCau(q, duKien) {
  const tapDaCo = duKien?.tapDaCo;
  const tapFactsRieng = duKien?.tapFactsRieng;
  if (!q || typeof q !== 'object' || !tapDaCo || !tapDaCo.size) return false;
  if (laCauCauTruc(q)) return false;
  const laTuDo = !q.loai || q.factKeyNguon === 'llm';
  if (laTuDo) {
    const chuGop = String(q.questionVi || q.fact || '').slice(0, 600);
    if (RE_DUONG_KINH_GOP.test(chuGop) && RE_REN_GOP.test(chuGop)) {
      const coDk = tapDaCo.has('duongkinhtrong') || tapDaCo.has('duongkinhngoai') || tapDaCo.has('duongkinh');
      const coRen = tapDaCo.has('ren') || tapDaCo.has('kieuren') || tapDaCo.has('tieuchuanren');
      return coDk && coRen;
    }
    if (RE_NSX_GOP.test(chuGop) && RE_NHAN_HIEU_GOP.test(chuGop)) {
      const laPhepTuyen = RE_PHEP_TUYEN.test(chuGop);
      const laPhepHoi = !laPhepTuyen && RE_PHEP_HOI.test(chuGop);
      if (laPhepHoi) return tapDaCo.has('nhasanxuat') && tapDaCo.has('nhanhieu');
      return tapDaCo.has('nhasanxuat') || tapDaCo.has('nhanhieu');
    }
    // Câu hỏi tự do gộp >= 2 nhóm dữ kiện độc lập khác (vd "công suất và công dụng cụ thể") ⇒ không lọc bằng khoá đơn.
    if (laCauGopDaDuKien(chuGop)) return false;
  }
  const laDong8 = q.loai === 'DONG_8';
  const dsKhoa = [q.factKey, q.khoa, q.attribute];
  if (q.fact && (!laTuDo || !/\s/.test(String(q.fact).trim()))) dsKhoa.push(q.fact);
  for (const k of dsKhoa) {
    if (!k) continue;
    const cacMa = [];
    const kc = chuanKhoa(k);
    if (kc) cacMa.push(kc);
    const fk = factKeyCua(k)?.factKey;
    if (fk) {
      const fc = chuanKhoa(fk);
      if (fc && fc !== kc) cacMa.push(fc);
    }
    for (const ma of cacMa) {
      if (laDong8 && TRUC_DONG8_DINH_TINH_MO.has(ma)) {
        if (tapFactsRieng && tapFactsRieng.has(ma)) return true;
        continue;
      }
      if (tapDaCo.has(ma)) return true;
    }
  }
  return false;
}

function dienBuDossierProduct(out, duKien) {
  const prod = out?.dossier?.product;
  if (!laObjThuan(prod) || !duKien) return out;
  const tim = (ds) => {
    for (const k of ds) {
      const v = duKien.giaTri.get(chuanKhoa(k));
      if (v) return v;
    }
    return '';
  };
  const boSung = {};
  if (laRong(prod.dimensions)) {
    const v = tim(['kichThuoc', 'dimensions', 'duongKinhTrong']);
    if (v) boSung.dimensions = v;
  }
  if (laRong(prod.brand)) {
    const v = tim(['nhanHieu', 'thuongHieu', 'brand']);
    if (v) boSung.brand = v;
  }
  if (laRong(prod.manufacturer)) {
    const v = tim(['nhaSanXuat', 'manufacturer', 'nsx']);
    if (v) boSung.manufacturer = v;
  }
  if (laRong(prod.model)) {
    const v = tim(['model', 'modelNumber']);
    if (v) boSung.model = v;
  }
  if (duKien.tenHangZh && (laRong(prod.nameZh) || !RE_CHU_HAN.test(String(prod.nameZh)))) {
    boSung.nameZh = duKien.tenHangZh;
  }
  if (!Object.keys(boSung).length) return out;
  return { ...out, dossier: { ...out.dossier, product: { ...prod, ...boSung } } };
}

/** Phản hồi /api/classify → bản có hợp đồng câu hỏi (và lọc trùng attrs / điền bù dossier.product khi truyền opts). Không lỗi ⇒ giữ nguyên `out`. */
function ganHopDongCauHoi(out, opts) {
  try {
    if (!out || typeof out !== 'object') return out;
    const coNguCanh = Boolean(opts && (opts.attrs || opts.body));
    const duKien = coNguCanh ? thuThapDuKienDaCo(opts) : null;
    const qs = out?.nextAction?.questions;
    let kq = out;
    if (Array.isArray(qs) && qs.length) {
      const top4 = nz(out.results?.[0]?.hs).slice(0, 4) || null;
      const gan = qs.map((q) => cauClassify(q, { top4 }));
      if (duKien && duKien.tapDaCo.size > 0) {
        const giu = [];
        const biLoc = [];
        for (const q of gan) {
          if (nenLocCau(q, duKien)) biLoc.push(q);
          else giu.push(q);
        }
        if (biLoc.length > 0) {
          const chuBiLoc = new Set(biLoc.map((q) => q.questionVi).filter(Boolean));
          const khoaBiLoc = new Set();
          const bn = bangDongNghia();
          const themKhoaBiLoc = (k) => {
            if (!k) return;
            const kc = chuanKhoa(k);
            if (kc) {
              khoaBiLoc.add(kc);
              const nhom = bn.get(kc);
              if (nhom) for (const m of nhom) khoaBiLoc.add(m);
            }
            const fk = factKeyCua(k)?.factKey;
            if (fk) {
              const fc = chuanKhoa(fk);
              if (fc) {
                khoaBiLoc.add(fc);
                const nhom = bn.get(fc);
                if (nhom) for (const m of nhom) khoaBiLoc.add(m);
              }
            }
          };
          for (const q of biLoc) {
            for (const k of [q.factKey, q.khoa, q.fact, q.attribute]) themKhoaBiLoc(k);
          }
          const giuMissing = (ds) => ds.filter((m) => {
            if (typeof m === 'string') return !chuBiLoc.has(m);
            if (!m || typeof m !== 'object') return true;
            if (m.questionVi && chuBiLoc.has(m.questionVi)) return false;
            return ![m.factKey, m.key, m.fact, m.khoa, m.attribute].some((k) => {
              if (!k) return false;
              const kc = chuanKhoa(k);
              if (kc && khoaBiLoc.has(kc)) return true;
              const fk = factKeyCua(k)?.factKey;
              return Boolean(fk && khoaBiLoc.has(chuanKhoa(fk)));
            });
          });
          // Bất biến an toàn NEED_FACTS: nếu đầu vào có câu mà lọc sạch hết ⇒ giữ danh sách với daTraLoi: true, batBuoc: false.
          const moi = giu.length > 0
            ? xepHang(giu)
            : xepHang(gan).map((q) => ({ ...q, daTraLoi: true, batBuoc: false }));
          kq = {
            ...kq,
            ...(Array.isArray(out.missing) ? { missing: giuMissing(out.missing) } : {}),
            ...(Array.isArray(out.missingFacts) ? { missingFacts: giuMissing(out.missingFacts) } : {}),
            nextAction: { ...out.nextAction, questions: moi },
          };
        } else {
          kq = { ...kq, nextAction: { ...out.nextAction, questions: xepHang(gan) } };
        }
      } else {
        kq = { ...kq, nextAction: { ...out.nextAction, questions: xepHang(gan) } };
      }
    }
    if (duKien) {
      if (Array.isArray(kq.missingStructured) && duKien.tapDaCo.has('dimensions')) {
        kq = { ...kq, missingStructured: kq.missingStructured.filter((m) => m?.key !== 'dimensions') };
      }
      kq = dienBuDossierProduct(kq, duKien);
    }
    return kq;
  } catch {
    return out;
  }
}

// ───────────────────────── /api/so-tay-questions ─────────────────────────
/** Câu của lõi lib/so-tay-cau-hoi.js (DONG_BIEU / CONG / TT39 / PHAN_BIET) → thêm hợp đồng. */
function cauSoTay(q, { code } = {}) {
  const o = { ...q };
  if (q.loai === 'CONG') {
    o.factKey = `congSoTay:${q.key}:${String(code || '').slice(0, 6)}`; o.factKeyNguon = 'cau-truc';
  } else if (q.loai === 'PHAN_BIET') {
    // factKey đã dựng sẵn ở cauPhanBietUngVien
  } else {
    const fk = factKeyCua(q.key);
    Object.assign(o, fk || { factKey: q.key, factKeyNguon: q.loai === 'TT39' ? 'truong-khai' : 'cau-truc' });
    if (q.loai === 'DONG_BIEU' && q.tacDongThue?.dong?.length && !o.ungVienPhanBiet) o.ungVienPhanBiet = q.tacDongThue.dong;
  }
  return o;
}

function ganHopDongSoTay(kq, { code } = {}) {
  try {
    if (!kq || !Array.isArray(kq.questions) || !kq.questions.length) return kq;
    return { ...kq, questions: xepHang(kq.questions.map((q) => cauSoTay(q, { code }))) };
  } catch {
    return kq;
  }
}

// ───────────────────────── G-2: câu PHÂN BIỆT giữa các mã ứng viên ─────────────────────────
const nhomTrong = (v) => [...new Set(String(Array.isArray(v) ? v.join(' ') : v || '').match(/\d{2}\.?\d{2}/g) || [])].map((x) => nz(x).slice(0, 4));

/** Chuẩn hoá danh sách ứng viên: 4/6/8 chữ số, có thật trong cây biểu (tax.json), bỏ trùng, tối đa 5. */
function chuanUngVien(v) {
  const ds = (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\s]+/) : [])
    .map((x) => nz(x && typeof x === 'object' ? (x.hs ?? x.hsCode ?? x.code ?? '') : x))
    .filter((m) => [4, 6, 8].includes(m.length));
  const out = [];
  for (const m of ds) if (!out.includes(m) && dsMa8().some((k) => k.startsWith(m))) out.push(m);
  return out.slice(0, TRAN_UNG_VIEN);
}

/**
 * Câu phân biệt giữa các ứng viên KHÁC NHÓM 4 số — chỉ lấy từ sổ tay (loaiTru có `sangNhom`, phanBiet có neuCo/neuKhong)
 * của chính các nhóm ứng viên: mỗi câu có canCu 'so-tay' + nguon + trich nguyên văn (L2). Câu mà mô tả hàng chạm phần
 * phân biệt (khopPhanBiet — cùng luật với /api/classify) đứng trước; vẫn giữ câu không chạm (bên gọi đã nêu rõ ứng viên).
 * Ứng viên cùng nhóm khác phân nhóm ⇒ một câu chọn phân nhóm theo tên nguyên văn của biểu thuế (canCu 'bieu-thue').
 */
function cauPhanBietUngVien({ ungVien, productText = '' } = {}) {
  const uv = chuanUngVien(ungVien);
  const nhom = [...new Set(uv.map((m) => m.slice(0, 4)))];
  const out = [];
  const daCoFactKey = new Set();
  const theoNhom = (h) => uv.filter((m) => m.startsWith(h));
  for (const a of nhom) {
    const s = loadSoTay(a);
    if (!s) continue;
    for (const b of nhom) {
      if (a === b) continue;
      const cap = [];
      const daCoCap = new Set();
      const themCap = (c) => {
        const sig = `${c.nguon}|${c.trich}`;
        if (!daCoCap.has(sig)) {
          daCoCap.add(sig);
          cap.push(c);
        }
      };
      for (const x of s.phanBiet || []) {
        const dich = [...nhomTrong(x.neuCo), ...nhomTrong(x.neuKhong)];
        if (!x.hoi || !dich.includes(b)) continue;
        themCap({ chu: x.hoi, questionVi: clip(`${x.hoi} (có → nhóm ${nhomTrong(x.neuCo).map(dot4).join(' / ')}; không → nhóm ${nhomTrong(x.neuKhong).map(dot4).join(' / ')})`, 420), nguon: x.nguon || `so-tay.${a}`, trich: x.trich || x.hoi });
      }
      for (const x of s.loaiTru || []) {
        if (!x.dieuKien || !nhomTrong(x.sangNhom).includes(b)) continue;
        const cc = x.canCuLoaiTru && x.canCuLoaiTru.trich ? x.canCuLoaiTru : null;
        themCap({ chu: x.dieuKien, questionVi: clip(`Hàng có phải là "${x.dieuKien}" không? (phải → nhóm ${dot4(b)}; không → xét nhóm ${dot4(a)})`, 420), nguon: (cc || x).nguon || `so-tay.${a}`, trich: (cc || x).trich || x.dieuKien });
      }
      const khop = (c) => (productText && khopDieuKien(tuKhoa(c.chu), tapTuMoTa(productText)) ? 0 : 1);
      const xep = cap.map((c, i) => ({ c, i })).sort((p, q) => khop(p.c) - khop(q.c) || p.i - q.i).slice(0, 2);
      for (const { c } of xep) {
        const fk = `phanBietNhom:${[a, b].sort().join('|')}:${bam8(`${c.nguon}|${c.trich}`)}`;
        if (daCoFactKey.has(fk)) continue;
        daCoFactKey.add(fk);
        const ungVienPhanBiet = [...theoNhom(a), ...theoNhom(b)];
        out.push({
          key: `phan_biet_${a}_${b}_${bam8(c.trich)}`, questionVi: c.questionVi, type: 'choice', options: ['Có', 'Không', 'Chưa rõ'],
          required: true, loai: 'PHAN_BIET', canCu: 'so-tay', nguon: c.nguon, trich: clip(c.trich, 240),
          factKey: fk, factKeyNguon: 'cau-truc',
          ungVienPhanBiet, ...(tacDongThueGiua(ungVienPhanBiet) ? { tacDongThue: tacDongThueGiua(ungVienPhanBiet) } : {}),
          khopMoTa: khop(c) === 0,
        });
      }
    }
  }
  // Cùng nhóm, khác phân nhóm 6 số
  for (const h of nhom) {
    const pn6 = [...new Set(theoNhom(h).filter((m) => m.length >= 6).map((m) => m.slice(0, 6)))];
    if (pn6.length < 2) continue;
    // Tên phân nhóm NGUYÊN VĂN của biểu thuế (cây) — căn cứ 'bieu-thue' như câu chọn dòng của lib/hoi-theo-so-tay.js.
    const ten = pn6.map((m) => ({ m, ten: String(T().nodeOf(m)?.tenVi || '').trim() })).filter((x) => x.ten);
    if (ten.length < 2) continue;
    const nhan = (x) => `${x.m.slice(0, 4)}.${x.m.slice(4, 6)} – ${clip(x.ten, 120)}`;
    const t = tacDongThueGiua(pn6);
    out.push({
      key: `phan_nhom_${h}`, questionVi: `Hàng thuộc phân nhóm nào của nhóm ${dot4(h)}? ${ten.map(nhan).join('; ')}; hoặc "Chưa rõ".`,
      type: 'choice', options: [...ten.map(nhan), 'Chưa rõ'], required: true, loai: 'PHAN_BIET',
      canCu: 'bieu-thue', nguon: ten.map((x) => `tieuDe.${x.m}`).join('|'), trich: clip(ten.map((x) => `${x.m} ${x.ten}`).join(' | '), 240),
      factKey: `phanNhom6:${h}`, factKeyNguon: 'cau-truc', ungVienPhanBiet: ten.map((x) => x.m), ...(t ? { tacDongThue: t } : {}),
    });
  }
  return { ungVien: uv, questions: out };
}

module.exports = { factKeyCua, factKeyTheoChu, tacDongThueGiua, xepHang, ganHopDongCauHoi, ganHopDongSoTay, cauPhanBietUngVien, chuanUngVien, TRAN_BAT_BUOC };
