/**
 * lib/ho-so/doi-chieu.js — `doiChieu`: ĐỐI CHIẾU dữ kiện về hàng với đường đi pháp lý (plan L1-5b; spec hồ sơ §8.1
 * duongDiPhapLy[].ketQua / loaiTru[].ketQua / ketLuan / tinHieuRuiRo, §8.3 bước 3, §11).
 *
 * Tất định (không LLM). Đầu vào là hồ sơ do bộ não tự dựng (khungHoSo(dungDuongDi(...))) — không phải hồ sơ bên gọi gửi.
 *   - mỗi mục `duongDiPhapLy` có điều kiện ⇒ CO | THIEU | MAU_THUAN (lib/dieu-kien-so.js#danhGiaTrenMap); `CHUA_SO_HOA` giữ nguyên.
 *     PHAI_KHONG một anh em: ít nhất một điều kiện của anh em TRÁI ⇒ CO; mọi điều kiện THOẢ ⇒ MAU_THUAN; còn lại THIEU. Anh em
 *     TẦNG có `conTang` (#661, phần còn lại có tên): thoả tầng mà mọi phương án con TRÁI ⇒ CO; MAU_THUAN chỉ khi một con THOẢ trọn.
 *     Ranh giới dựa trên dữ kiện LLM đọc (`docBoi: 'LLM'`) ⇒ `tatDinh: false` (không làm căn cứ LOI).
 *   - bảng hiệu chỉnh tiền lệ (mục gắn từ dungDuongDi): xét `apKhi` trên dữ kiện. `LECH_CHUA_PHAN_XU` áp (apKhi thoả hoặc chưa
 *     biết) ⇒ ranh giới `CHUA_SO_HOA` (lyDo hieu-chinh-lech-chua-phan-xu), `ketLuan.trangThai = CAN_CHUYEN_GIA`, câu hỏi
 *     `PHAN_XU_TIEN_LE` nêu CẢ HAI dòng kèm CẢ HAI nguồn (TB-TCHQ ↔ chữ biểu) + dữ kiện quyết định (`factPhanBiet`) — KHÔNG BAO
 *     GIỜ chọn bên, không `maTroToi`. `TIEN_LE_THAY_CHU_BIEU` áp ⇒ tiền lệ thay chữ biểu trong phạm vi (tatDinh false).
 *   - chồng lấn TRỤC đã khai (#683, `h.chongLanTruc` từ dungDuongDi): dữ kiện thoả ≥ 2 nhánh khác trục ⇒ không chọn nhánh:
 *     chuaChot `chong-lan-truc:<nhánh kia>`, câu hỏi PHAN_BIET_CHONG_LAN_TRUC, CAN_CHUYEN_GIA, không GIR. Chỉ `phanXu` có nguồn
 *     kiểm được (cổng ranh giới) mới chọn. Không bao giờ tự suy "cụ thể nhất" (GIR 3(a)).
 *   - `ketLuan`: MAU_THUAN (kèm `maTroToi` = dòng anh em DUY NHẤT mà dữ kiện thoả trọn đường đi) > THIEU_DU_KIEN (mã 4/6 số)
 *     > CAN_CHUYEN_GIA (ranh giới chưa số hoá, lệch chưa phân xử, anh em chưa duyệt, chồng lấn văn bản) > THIEU_DU_KIEN
 *     > DU_CAN_CU (chỉ khi mọi ranh giới quyết định CO). `cauHoi[]` Vi + Zh từ tu-vung.cauHoiCho.
 *   - `tinHieuRuiRo` CÔNG KHAI: CHENH_THUE (biểu, ≥ 5 điểm MFN), TIEN_LE_MO_TA_TUONG_TU_MA_KHAC (TB-TCHQ, evidence-pack),
 *     DANH_MUC_RUI_RO (QĐ 2079 — lib/rui-ro-phan-loai.js, nhãn QD_2079_BAC_C, KHÔNG BAO GIỜ chép vào canCu). NỘI BỘ:
 *     MO_TA_GIONG_MA_KHAC (chỉ số đếm kho tờ khai Oz, không câu) — chỉ tính khi `opts.noiBo === true`; locTheoQuyen gỡ lần nữa.
 *   - Nguồn tín hiệu lỗi ⇒ bỏ tín hiệu đó, hồ sơ vẫn dựng. Hàm KHÔNG sửa hồ sơ đầu vào (trả bản sao).
 */
const T = require('../hs-tree');
const DK = require('../dieu-kien-so');
const TV = require('../tu-vung');
const D = require('./duong-di');
const { LY_DO_CHUA_CHOT: LY, taoChuaChot, tachChuaChot } = require('./ly-do');

const NGUONG_CHENH_THUE = 5;
const nz = (v) => String(v == null ? '' : v).replace(/\D/g, '');
const mang = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const factCua = (c) => (!c ? [] : c.op === 'VA' ? (c.cacDieuKien || []).flatMap(factCua) : DK.factCuaDieuKien(c));
const khoaCo = (f) => { try { return TV.layKhoa(f); } catch { return null; } };
const fmtMa = (m) => { const s = nz(m); return s.length === 8 ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6)}` : s.length === 6 ? `${s.slice(0, 4)}.${s.slice(4)}` : s; };

// ── Chấm ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Kết quả gộp của các điều kiện (VÀ) theo chiều của mục: { ketQua, tatDinh, thieu }. */
function gopMuc(e, r, F) {
  const thieuCua = (xs) => xs.filter((x) => x.trangThai === 'CHUA_BIET').flatMap((x) => factCua(x.c));
  if (e.chieu === 'PHAI_KHONG') {
    const trai = r.filter((x) => x.trangThai === 'TRAI');
    if (trai.length) return { ketQua: 'CO', tatDinh: trai.some((x) => x.tatDinh), thieu: [] };
    const biLoai = DK.thuocAnhEmBiLoai(e, (c) => DK.danhGiaTrenMap(c, F));
    if (biLoai) return { ketQua: 'CO', tatDinh: biLoai.tatDinh, thieu: [] };
    // #661: anh em TẦNG có conTang — thoả tầng mà mọi phương án con TRÁI ⇒ không thuộc tầng (cùng nghĩa DK.doiChieuDong8).
    const ct = DK.chamConTang(e, (c) => DK.danhGiaTrenMap(c, F));
    if (ct && ct.trangThai === 'NGOAI') return { ketQua: 'CO', tatDinh: ct.tatDinh, thieu: [] };
    if (r.length && r.every((x) => x.trangThai === 'THOA') && (!ct || ct.trangThai === 'TRONG')) return { ketQua: 'MAU_THUAN', tatDinh: r.every((x) => x.tatDinh) && (!ct || ct.tatDinh), thieu: [] };
    return { ketQua: 'THIEU', tatDinh: true, thieu: [...thieuCua(r), ...(ct && ct.trangThai === 'CHUA_BIET' ? thieuCua(ct.chuaBiet) : [])] };
  }
  if (r.length && r.every((x) => x.trangThai === 'THOA')) return { ketQua: 'CO', tatDinh: r.every((x) => x.tatDinh), thieu: [] };
  if (r.some((x) => x.trangThai === 'TRAI')) return { ketQua: 'MAU_THUAN', tatDinh: r.filter((x) => x.trangThai === 'TRAI').some((x) => x.tatDinh), thieu: [] };
  return { ketQua: 'THIEU', tatDinh: true, thieu: thieuCua(r) };
}
/**
 * Chấm một mục đường đi có điều kiện. Trả { ketQua, tatDinh, thieu: fact[], giaTriDocDuoc?, tuongTu?, theoTraLoi? }.
 * Vế mở TUONG_TU (#577 vòng 7): tên không khớp hàng nêu ⇒ `tuongTu[]` {khoa, giaTriNeu} (câu hỏi riêng, không hỏi lại tên chung
 * khi đã có tên); kết quả đổi khi bỏ câu trả lời `tuongTu` của bên gọi ⇒ `theoTraLoi` (không tất định, lib/gir.js không trích).
 */
function chamMuc(e, F, llmFacts) {
  const conds = e.dieuKien.op === 'VA' ? e.dieuKien.cacDieuKien || [] : [e.dieuKien];
  const r = conds.map((c) => ({ c, ...DK.danhGiaTrenMap(c, F) }));
  let { ketQua, tatDinh, thieu } = gopMuc(e, r, F);
  if (conds.some((c) => factCua(c).some((f) => llmFacts.has(f)))) tatDinh = false;
  const out = { ketQua, tatDinh: Boolean(tatDinh) && e.tatDinh !== false, thieu };
  if (r.length === 1 && r[0].giaTriDocDuoc !== undefined) out.giaTriDocDuoc = r[0].giaTriDocDuoc;
  const tt = DK.traiPhang(conds).filter(DK.laTuongTu);
  if (tt.length) {
    if (ketQua === 'THIEU') {
      const cho = tt.map((c) => DK.danhGiaTrenMap(c, F)).filter((x) => x.lyDo === 'tuong-tu-chua-chot' && x.tuongTu);
      if (cho.length) {
        out.tuongTu = cho.map((x) => x.tuongTu);
        const ten = F.get('tenLoai');
        if (ten && !ten.xungDot) out.thieu = thieu.filter((f) => f !== 'tenLoai');
      }
    }
    const ten = F.get('tenLoai');
    if (ten && !ten.xungDot && ten.tuongTu && typeof ten.tuongTu === 'object') {
      const F0 = new Map(F); const { tuongTu: _bo, ...conLai } = ten; F0.set('tenLoai', conLai);
      const r0 = gopMuc(e, conds.map((c) => ({ c, ...DK.danhGiaTrenMap(c, F0) })), F0);
      if (r0.ketQua !== ketQua) { out.theoTraLoi = true; out.tatDinh = false; }
    }
  }
  return out;
}

/** Phạm vi `apKhi` của một mục hiệu chỉnh trên dữ kiện: true (thoả) | false (trái) | null (chưa biết). Không apKhi ⇒ true. */
function chamApKhi(hc, F) {
  const conds = mang(hc && hc.apKhi);
  if (!conds.length) return { apDung: true, thieu: [] };
  const r = conds.map((c) => ({ c, ...DK.danhGiaTrenMap(c, F) }));
  if (r.some((x) => x.trangThai === 'TRAI')) return { apDung: false, tatDinh: r.filter((x) => x.trangThai === 'TRAI').some((x) => x.tatDinh), thieu: [] };
  if (r.every((x) => x.trangThai === 'THOA')) return { apDung: true, thieu: [] };
  return { apDung: null, thieu: r.filter((x) => x.trangThai === 'CHUA_BIET').flatMap((x) => factCua(x.c)) };
}

/**
 * Chấm cả đường đi (bản sao, sửa tại chỗ): ranh giới + tác động của bảng hiệu chỉnh. Trả { thieu: Map<fact,Set<nut>>,
 * lechApDung: Map<id, {hc, apDung, thieu}>, maTienLe: string|null }.
 */
function chamDuongDi(ma, duongDi, hieuChinhTom, F, llmFacts) {
  const thieu = new Map();
  const tuongTu = new Map(); // khoa → { giaTriNeu, nut: Set }
  const ghiThieu = (f, nut) => { if (!thieu.has(f)) thieu.set(f, new Set()); thieu.get(f).add(nut); };
  const apKhi = new Map();
  for (const hc of hieuChinhTom || []) if (hc && hc.id && hc.loai !== 'KHONG_LECH') apKhi.set(hc.id, { hc, ...chamApKhi(hc, F) });
  let maTienLe = null;
  // Đích lồng (#693): cùng khoá viết bằng mã rời nhau ở hai tầng ⇒ mỗi tầng chấm trên phần dữ kiện của nó (DK.tachDichLong).
  const tangCua = new Map(duongDi.map((e) => [e, DK.tangTrenDuong(ma, e.nut)]));
  const Ftang = DK.tachDichLong(duongDi.map((e) => ({ tang: tangCua.get(e), dieuKien: e.dieuKien })), F);
  for (const e of duongDi) {
    if (e.ketQua === 'CHUA_SO_HOA' || !e.dieuKien) continue;
    const r = chamMuc(e, Ftang(tangCua.get(e)), llmFacts);
    e.ketQua = r.ketQua; e.tatDinh = r.tatDinh;
    if (r.giaTriDocDuoc !== undefined) e.giaTriDocDuoc = r.giaTriDocDuoc;
    if (r.theoTraLoi) e.tuongTuTheoTraLoi = true; else delete e.tuongTuTheoTraLoi;
    for (const f of r.thieu) ghiThieu(f, e.nut);
    for (const t of r.tuongTu || []) { if (!tuongTu.has(t.khoa)) tuongTu.set(t.khoa, { giaTriNeu: t.giaTriNeu, nut: new Set() }); tuongTu.get(t.khoa).nut.add(e.nut); }
  }
  for (const e of duongDi) {
    for (const h of e.hieuChinh || []) {
      const a = apKhi.get(h.id) || { hc: h, ...chamApKhi(h, F) };
      if (!apKhi.has(h.id)) apKhi.set(h.id, a);
      h.apDung = a.apDung;
      if (a.apDung === false) continue;
      if (h.loai === 'LECH_CHUA_PHAN_XU') {
        if (e.ketQua !== 'CHUA_SO_HOA') { e.ketQua = 'CHUA_SO_HOA'; e.lyDo = LY.HIEU_CHINH_LECH; }
        e.tatDinh = false;
      } else if (h.loai === 'TIEN_LE_THAY_CHU_BIEU' && e.ketQua !== 'CHUA_SO_HOA') {
        if (a.apDung === true) {
          if (nz(h.maHs) === ma) { e.ketQua = 'CO'; e.theoHieuChinh = h.id; } else if (nz(h.dongChuBieu) === ma && e.chieu === 'PHAI_CO' && e.nut === ma) { e.ketQua = 'MAU_THUAN'; e.theoHieuChinh = h.id; maTienLe = nz(h.maHs); }
          e.tatDinh = false;
        } else if (e.ketQua === 'MAU_THUAN' || (e.ketQua === 'CO' && nz(h.dongChuBieu) === ma)) {
          // phạm vi tiền lệ chưa biết: kết quả theo chữ biểu có thể bị tiền lệ lật ⇒ chưa đủ dữ kiện
          e.ketQua = 'THIEU'; e.tatDinh = false;
          for (const f of a.thieu) ghiThieu(f, e.nut);
        }
      }
    }
  }
  const lechApDung = new Map([...apKhi].filter(([, a]) => a.hc.loai === 'LECH_CHUA_PHAN_XU' && a.apDung !== false));
  for (const [, a] of lechApDung) for (const f of a.thieu) ghiThieu(f, `hieuChinh:${a.hc.id}`);
  return { thieu, lechApDung, maTienLe, tuongTu };
}

/** Một dòng 8 số khác có thoả TRỌN đường đi với dữ kiện này không (ứng viên maTroToi). */
function dongThoaTron(c, loaiToKhai, inj, F, llmFacts) {
  let dd;
  try { dd = D.dungDuongDi(c, loaiToKhai, inj); } catch { return false; }
  const ds = dd.duongDiPhapLy;
  if (!ds.length) return false;
  const r = chamDuongDi(c, ds, dd.hieuChinh, F, llmFacts);
  if (r.lechApDung.size) return false;
  const conLai = (dd.chuaChot || []).filter((x) => tachChuaChot(x).lyDo !== LY.HIEU_CHINH_LECH);
  return !conLai.length && ds.every((e) => e.ketQua === 'CO');
}

function timMaTroToi(h, F, llmFacts, inj) {
  const ma = nz(h.maHs);
  const mt = h.duongDiPhapLy.filter((e) => e.ketQua === 'MAU_THUAN');
  if (!mt.length) return { maTroToi: null, ungVien: [] };
  const nhom4 = mt.find((e) => e.cap === 4 && e.tuLoaiTru);
  if (nhom4 && mt.every((e) => e.cap === 4)) return { maTroToi: nz(nhom4.nut), ungVien: [nz(nhom4.nut)] };
  if (ma.length !== 8) return { maTroToi: null, ungVien: [] };
  const capThap = mt.some((e) => e.cap === 8) ? 6 : 4;
  const tienTo = ma.slice(0, capThap);
  const ungVien = T.tree().codes.filter((c) => c.startsWith(tienTo) && c !== ma && (capThap === 6 || !c.startsWith(ma.slice(0, 6))));
  const thoa = ungVien.filter((c) => dongThoaTron(c, h.loaiToKhai || 'NHAP', inj, F, llmFacts));
  return { maTroToi: thoa.length === 1 ? thoa[0] : null, ungVien: thoa };
}

// ── Chồng lấn trục tên ↔ công dụng (#683) ───────────────────────────────────────────────────────────────────────────
/** Kết quả điều kiện RIÊNG của một nhánh trên dữ kiện: THOA | TRAI | CHUA_BIET (+ khoá còn thiếu). */
function ketQuaNhanh(conds, F) {
  if (!Array.isArray(conds) || !conds.length) return { kq: 'CHUA_BIET', thieu: [] };
  const r = conds.map((c) => ({ c, ...DK.danhGiaTrenMap(c, F) }));
  if (r.some((x) => x.trangThai === 'TRAI')) return { kq: 'TRAI', thieu: [] };
  if (r.every((x) => x.trangThai === 'THOA')) return { kq: 'THOA', thieu: [] };
  return { kq: 'CHUA_BIET', thieu: r.filter((x) => x.trangThai === 'CHUA_BIET').flatMap((x) => factCua(x.c)) };
}
const duoiNut = (goc, id) => { for (let x = id; x; x = T.chaTang(x)) if (x === goc) return true; return false; };

/**
 * Cụm chồng lấn trục của hồ sơ (dungDuongDi mang `chongLanTruc[]`). Với mỗi cụm, khi dữ kiện thoả nhánh của mã:
 *  - thoả thêm ≥ 1 nhánh KHÁC TRỤC, chưa phân xử ⇒ KHÔNG chọn: ranh giới của nhánh mã (và mọi ranh giới dưới nó) thành
 *    CHUA_SO_HOA lyDo `chong-lan-truc` (kết quả theo dữ kiện giữ ở `ketQuaDuKien`), chuaChot `chong-lan-truc:<nhánh kia>`, câu
 *    hỏi PHAN_BIET_CHONG_LAN_TRUC (cauHoiPhanBiet + ứng viên hai phía). Không có lời GIR nào (lib/gir.js bỏ mục mang dấu cụm).
 *  - phanXu có nguồn (cổng đã kiểm) chọn nhánh của mã ⇒ giữ kết quả, ranh giới mang `phanXu` (ghi nguồn vào đường đi); chọn
 *    nhánh kia ⇒ ranh giới nhánh mã MAU_THUAN (tatDinh false — theo phân xử, không theo chữ biểu) để tìm mã trỏ tới.
 *  - nhánh khác trục CHƯA BIẾT (thiếu dữ kiện) và chưa phân xử cho nhánh mã ⇒ hỏi dữ kiện của nhánh kia, không DU_CAN_CU.
 * Sửa `h.duongDiPhapLy` tại chỗ; ghi vào `thieu`. Lỗi bất kỳ trong một cụm ⇒ bỏ cụm đó (hồ sơ vẫn dựng).
 */
function xetChongLanTruc(h, F, thieu, loaiToKhai, inj, llmFacts) {
  const out = { chuaChot: [], cauHoi: [], thieuDuKien: false, alt: [] };
  const ma = nz(h.maHs);
  const cum = Array.isArray(h.chongLanTruc) ? h.chongLanTruc : [];
  for (const c of cum) {
    try {
      const nhanh = Array.isArray(c.nhanh) ? c.nhanh : [];
      const cua = c.nhanhCuaMa;
      if (!nhanh.includes(cua) || !c.truc) continue;
      const kq = {}; const thieuNhanh = {};
      for (const x of nhanh) { const r = ketQuaNhanh((c.dieuKienNhanh || {})[x], F); kq[x] = r.kq; thieuNhanh[x] = r.thieu; }
      c.ketQuaNhanh = kq;
      if (kq[cua] !== 'THOA') continue; // hàng không (hoặc chưa biết có) thuộc nhánh của mã — đường thường xử lý
      const khac = nhanh.filter((x) => x !== cua && c.truc[x] !== c.truc[cua]);
      const thoa = khac.filter((x) => kq[x] === 'THOA');
      const px = c.phanXu && nhanh.includes(c.phanXu.chon) ? c.phanXu : null;
      const trongCum = (e) => e && e.cap === 8 && duoiNut(cua, e.nut);
      if (thoa.length && px && (px.chon === cua || thoa.includes(px.chon))) {
        c.daPhanXu = px;
        for (const e of h.duongDiPhapLy) {
          if (!trongCum(e)) continue;
          e.chongLanTruc = c.id;
          if (e.nut === cua && e.chieu === 'PHAI_CO') {
            e.phanXu = px;
            if (px.chon !== cua && e.ketQua !== 'CHUA_SO_HOA') { e.ketQuaDuKien = e.ketQua; e.ketQua = 'MAU_THUAN'; e.tatDinh = false; e.lyDo = 'chong-lan-truc-phan-xu'; }
          }
        }
        continue;
      }
      if (thoa.length) {
        c.chongLan = true;
        for (const e of h.duongDiPhapLy) {
          if (!trongCum(e)) continue;
          e.chongLanTruc = c.id;
          if (e.ketQua !== 'CHUA_SO_HOA') { e.ketQuaDuKien = e.ketQua; e.ketQua = 'CHUA_SO_HOA'; e.lyDo = LY.CHONG_LAN_TRUC; e.tatDinh = false; }
        }
        for (const x of thoa) out.chuaChot.push(taoChuaChot(LY.CHONG_LAN_TRUC, x));
        const ungVien = [cua, ...thoa].map((x) => {
          let maHs = [ma];
          if (x !== cua) {
            const la = T.tree().codes.filter((cd) => cd.startsWith(ma.slice(0, 6)) && duoiNut(x, cd));
            const thoaTron = la.filter((cd) => dongThoaTron(cd, loaiToKhai, inj, F, llmFacts));
            maHs = thoaTron.length ? thoaTron : la;
          }
          return { nhanh: x, truc: c.truc[x], trich: (c.trich || {})[x] || null, maHs };
        });
        const maUngVien = [...new Set(ungVien.flatMap((u) => u.maHs))];
        out.cauHoi.push({
          loai: 'PHAN_BIET_CHONG_LAN_TRUC',
          idCum: c.id,
          vi: c.cauHoiPhanBiet || `Hàng thoả cả nhánh ${[cua, ...thoa].join(' và ')} của biểu thuế (chia theo tên và theo công dụng); hệ thống không tự chọn — cần người khai hoặc chuyên gia phân biệt.`,
          zh: `该商品同时符合税则中按名称划分和按用途划分的分支（${[cua, ...thoa].join('、')}）；税则未规定优先顺序，系统不自行选择——请回答区分问题或交由专家裁定。`,
          nhanh: [cua, ...thoa],
          ungVien,
          maUngVien,
        });
        for (const cd of maUngVien) if (cd !== ma) out.alt.push([cd, 'CHONG_LAN_TRUC']);
        continue;
      }
      const chuaBiet = khac.filter((x) => kq[x] === 'CHUA_BIET');
      if (chuaBiet.length && !(px && px.chon === cua)) {
        out.thieuDuKien = true;
        for (const x of chuaBiet) {
          for (const f of thieuNhanh[x]) { if (!thieu.has(f)) thieu.set(f, new Set()); thieu.get(f).add(x); }
        }
      }
    } catch { /* cụm hỏng ⇒ bỏ, hồ sơ vẫn dựng */ }
  }
  return out;
}

// ── Câu hỏi ───────────────────────────────────────────────────────────────────────────────────────────────────────
function cauHoiFact(fact, extra = {}) {
  const k = khoaCo(fact);
  if (!k) return null;
  return { fact, nhanVi: k.nhanVi, vi: TV.cauHoiCho(fact, 'vi'), zh: TV.cauHoiCho(fact, 'zh'), ...extra };
}

/**
 * Câu hỏi vế mở TUONG_TU (#577 vòng 7): tên hàng không khớp hàng nêu tên của chữ biểu ("X, Y và các loại tương tự") — hệ thống
 * không tự coi là "tương tự" (không chọn) cũng không loại (không TRÁI vì khác tên). Bên gọi / chuyên gia trả lời bằng
 * `duKien {fact: 'tenLoai', giaTri: <tenDaDoc>, tuongTu: {<khoaTuongTu>: true|false}}`.
 */
function cauHoiTuongTu(khoa, t, F) {
  const ten = F.get('tenLoai');
  const tenDaDoc = ten && !ten.xungDot && typeof ten.giaTri === 'string' ? ten.giaTri : null;
  const ds = t.giaTriNeu.map((v) => `"${v}"`).join(', ');
  return {
    loai: 'TUONG_TU',
    fact: 'tenLoai',
    khoaTuongTu: khoa,
    giaTriNeu: t.giaTriNeu,
    tenDaDoc,
    vaoRanhGioi: [...t.nut],
    vi: `Hàng${tenDaDoc ? ` "${tenDaDoc}"` : ''} có thuộc loại tương tự ${ds} không? (Biểu thuế nêu tên các hàng này rồi ghi "và các loại tương tự"; hệ thống không tự kết luận hàng khác tên là tương tự hay không — cần người khai hoặc chuyên gia trả lời.)`,
    zh: `该商品${tenDaDoc ? `「${tenDaDoc}」` : ''}是否属于与 ${t.giaTriNeu.join('、')} 类似的商品？（税则列名后注明"及类似品"；系统不自行判断名称不同的商品是否类似——请申报人或专家回答。）`,
    cachTraLoi: { fact: 'tenLoai', ...(tenDaDoc ? { giaTri: tenDaDoc } : {}), tuongTu: { [khoa]: 'true | false' } },
  };
}

function cauHoiPhanXu(a, F) {
  const hc = a.hc;
  const soHieu = [...new Set(mang(hc.tbTchq).map((t) => t.soHieu).filter(Boolean))];
  const factPhanBiet = []; const daBiet = [];
  for (const f of mang(hc.factPhanBiet).filter((x) => khoaCo(x))) {
    const m = F.get(f);
    if (m && !m.xungDot) daBiet.push({ fact: f, giaTri: m.giaTri, ...(m.donVi ? { donVi: m.donVi } : {}), bangChung: m.bangChung == null ? null : m.bangChung, nguon: m.nguon });
    else factPhanBiet.push(cauHoiFact(f));
  }
  const hoiPhamVi = [...new Set(a.thieu)].map((f) => cauHoiFact(f)).filter(Boolean);
  const tb = soHieu.join(', ') || 'thông báo phân loại';
  return {
    loai: 'PHAN_XU_TIEN_LE',
    hieuChinhId: hc.id,
    vi: `Phân loại hàng này chưa thống nhất (mục hiệu chỉnh ${hc.id}): ${tb} xếp dòng ${fmtMa(hc.maHs)}; đọc theo chữ biểu thuế, hàng có thể thuộc dòng ${fmtMa(hc.dongChuBieu)}. Hệ thống không tự chọn bên — đề nghị người khai bổ sung dữ kiện để chuyên gia phân xử.`,
    zh: `该商品的归类尚未统一（调整条目 ${hc.id}）：${tb} 归入 ${fmtMa(hc.maHs)}；按税则文字，商品可能归入 ${fmtMa(hc.dongChuBieu)}。系统不自行选择——请申报人补充信息，以便专家裁定。`,
    haiPhuongAn: [
      { maHs: nz(hc.maHs), canCu: { loai: 'TB_TCHQ', tbTchq: mang(hc.tbTchq).map((t) => ({ soHieu: t.soHieu, viTri: t.viTri, trich: t.trich })) } },
      { maHs: nz(hc.dongChuBieu), canCu: { loai: 'CHU_BIEU', chuBieu: mang(hc.chuBieu).map((c) => ({ nguon: c.nguon, trich: c.trich })) } },
    ],
    factPhanBiet: factPhanBiet.filter(Boolean),
    daBiet,
    ...(hoiPhamVi.length ? { hoiPhamVi } : {}),
    ...(hc.lyDo ? { lyDoLech: hc.lyDo } : {}),
    ...(hc.ghiChu ? { ghiChuBang: hc.ghiChu } : {}),
  };
}

// ── Tín hiệu rủi ro ───────────────────────────────────────────────────────────────────────────────────────────────
function rate(v) {
  const s = String(v == null ? '' : v).replace(/%/g, '').replace(',', '.').trim();
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
function chenhThue(ma, khac, lyDo) {
  const { taxData } = require('../data');
  const a = rate(taxData[ma] && taxData[ma].mfn); const b = rate(taxData[khac] && taxData[khac].mfn);
  if (a === null || b === null || Math.abs(a - b) < NGUONG_CHENH_THUE) return null;
  return { loai: 'CHENH_THUE', maHs: ma, maKhac: khac, mfnMaHs: a, mfnMaKhac: b, chenh: Number((b - a).toFixed(2)), lyDo, nguon: 'data/tax.json (biểu thuế hiện hành, MFN)', nhan: 'BIEU_THUE' };
}
async function tienLeMacDinh(ma, moTa) {
  const { tienLeOf } = require('../evidence-pack');
  const s = tienLeOf(ma, moTa);
  return (s && s.section && s.section.tienLeMaKhac) || [];
}
async function khoOzMacDinh(ma, moTa) {
  const { searchOzByKeyword } = require('../oz-precedent-search');
  const { cungMonHang } = require('../giong-ten-hang');
  const r = await searchOzByKeyword(moTa, { limit: 30 });
  const dsTen = [moTa, ...String(moTa || '').split(':').slice(1, 2)]; // tờ khai hay ghi "Đồ dùng nhà bếp: Chảo"
  const dem = new Map();
  for (const it of (r && r.items) || []) {
    const hs = nz(it.hsCode);
    if (it.matchCoverage < 60 || hs.length !== 8 || hs === ma || !cungMonHang(dsTen, it.tenHang)) continue;
    dem.set(hs, (dem.get(hs) || 0) + (Number(it.ozCount) || 1));
  }
  const maKhac = [...dem].sort((x, y) => y[1] - x[1]).map(([maHs, d]) => ({ maHs, dem: d }));
  return { tong: maKhac.reduce((n, m) => n + m.dem, 0), maKhac };
}

async function ganTinHieu(h, alt, opts) {
  const ma = nz(h.maHs);
  const out = Array.isArray(h.tinHieuRuiRo) ? h.tinHieuRuiRo : [];
  // CHENH_THUE theo biểu
  if (ma.length === 8) {
    const thay = new Set();
    for (const [khac, lyDo] of alt) {
      if (!khac || khac.length !== 8 || khac === ma || thay.has(khac)) continue;
      thay.add(khac);
      try { const c = chenhThue(ma, khac, lyDo); if (c) out.push(c); } catch { /* biểu không đọc được ⇒ bỏ */ }
    }
  }
  // DANH_MUC_RUI_RO — QĐ 2079 (công khai, nhãn QD_2079_BAC_C)
  try {
    const RR = require('../rui-ro-phan-loai');
    const ds = await (typeof opts.tinHieuDanhMuc === 'function' ? opts.tinHieuDanhMuc : RR.tinHieuDanhMuc)(ma);
    for (const t of Array.isArray(ds) ? ds : []) {
      if (!t || t.loai !== 'DANH_MUC_RUI_RO') continue;
      out.push({ ...t, nhan: RR.NHAN, ghiChu: t.ghiChu || RR.GHI_CHU }); // nhãn cũ ..._NOI_BO quy về nhãn công khai
    }
  } catch { /* nguồn lỗi ⇒ bỏ */ }
  const moTa = String(opts.moTa || '').trim();
  // TIEN_LE_MO_TA_TUONG_TU_MA_KHAC — TB-TCHQ công khai
  if (moTa && ma.length === 8) {
    try {
      const ds = await (typeof opts.tienLeMaKhac === 'function' ? opts.tienLeMaKhac : tienLeMacDinh)(ma, moTa);
      const tl = (Array.isArray(ds) ? ds : []).filter((t) => t && t.maKetLuan).map((t) => ({ soHieu: t.soHieu || null, maKetLuan: String(t.maKetLuan), ...(t.doTuongTu != null ? { doTuongTu: t.doTuongTu } : {}), ...(t.nguon ? { nguon: t.nguon } : {}) }));
      if (tl.length) out.push({ loai: 'TIEN_LE_MO_TA_TUONG_TU_MA_KHAC', tienLe: tl, nhan: 'TB_TCHQ', ghiChu: 'Tiền lệ có mô tả tương tự nhưng kết luận mã khác — cần giải trình vì sao hàng không giống.' });
    } catch { /* bỏ */ }
  }
  // MO_TA_GIONG_MA_KHAC — NỘI BỘ Oz, chỉ số đếm
  if (opts.noiBo === true && moTa && ma.length === 8) {
    try {
      const r = await (typeof opts.demKhoOz === 'function' ? opts.demKhoOz : khoOzMacDinh)(ma, moTa);
      const tong = Number(r && r.tong) || 0;
      if (tong > 0) out.push({ loai: 'MO_TA_GIONG_MA_KHAC', demKhoOz: tong, maKhac: mang(r.maKhac).filter((m) => m && m.maHs).map((m) => ({ maHs: nz(m.maHs), demKhoOz: Number(m.dem) || 0 })), nguon: 'KHO_TO_KHAI_OZ', nhan: 'NOI_BO_OZ' });
    } catch { /* bỏ */ }
  }
  return out;
}

// ── Cửa vào ───────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * @param {import('./index').HoSoPhanLoai} hoSo hồ sơ bộ não tự dựng (khungHoSo)
 * @param {{soTay?: object|null, bangHieuChinh?: object, moTa?: string, noiBo?: boolean,
 *   tinHieuDanhMuc?: Function, tienLeMaKhac?: Function, demKhoOz?: Function}} [opts]
 *   `soTay`/`bangHieuChinh` — cùng tiêm như khi dựng đường đi (để dò dòng anh em); `moTa` — chữ đầu vào (chỉ dùng tra tiền lệ,
 *   không lưu vào hồ sơ); `noiBo` — khoá nội bộ Oz (ERP) mới tính MO_TA_GIONG_MA_KHAC; ba hàm cuối — tiêm cho test.
 * @returns {Promise<import('./index').HoSoPhanLoai>}
 */
async function doiChieu(hoSo, opts = {}) {
  const h = structuredClone(hoSo);
  const ma = nz(h.maHs);
  const inj = {};
  if (Object.prototype.hasOwnProperty.call(opts, 'soTay')) inj.soTay = opts.soTay;
  if (Object.prototype.hasOwnProperty.call(opts, 'bangHieuChinh')) inj.bangHieuChinh = opts.bangHieuChinh;
  const duKien = Array.isArray(h.duKien) ? h.duKien : [];
  const F = DK.chuanDuKien(duKien);
  const llmFacts = new Set(duKien.filter((d) => d && d.docBoi === 'LLM' && d.trangThai === 'DA_CO').map((d) => d.fact));
  h.duongDiPhapLy = Array.isArray(h.duongDiPhapLy) ? h.duongDiPhapLy : [];

  const { thieu, lechApDung, maTienLe, tuongTu } = chamDuongDi(ma, h.duongDiPhapLy, h.hieuChinh, F, llmFacts);
  const clt = xetChongLanTruc(h, F, thieu, h.loaiToKhai || 'NHAP', inj, llmFacts);
  for (const t of mang(h.hieuChinh)) if (t && t.loai !== 'KHONG_LECH') t.apDung = chamApKhi(t, F).apDung;

  // loaiTru
  for (const lt of h.loaiTru || []) {
    if (!lt.dieuKienKhongThoa) continue;
    const c = lt.dieuKienKhongThoa.length === 1 ? lt.dieuKienKhongThoa[0] : { op: 'VA', cacDieuKien: lt.dieuKienKhongThoa };
    const r = chamMuc({ chieu: 'PHAI_KHONG', dieuKien: c }, F, llmFacts);
    lt.ketQua = r.ketQua === 'CO' ? 'DA_LOAI' : 'CHUA_LOAI';
    if (r.ketQua === 'MAU_THUAN') lt.trungDieuKien = true;
  }

  // chuaChot sau đối chiếu
  const chuaChot = new Set(mang(h.chuaChot).filter((x) => {
    const { lyDo, ma: id } = tachChuaChot(x);
    return !(lyDo === LY.HIEU_CHINH_LECH && Array.isArray(h.hieuChinh) && h.hieuChinh.some((t) => t.id === id) && !lechApDung.has(id));
  }));
  for (const id of lechApDung.keys()) chuaChot.add(taoChuaChot(LY.HIEU_CHINH_LECH, id));
  for (const x of clt.chuaChot) chuaChot.add(x);
  if (ma.length === 8 && !h.duongDiPhapLy.length && !chuaChot.size) chuaChot.add(taoChuaChot(LY.CHUA_SO_HOA, ma.slice(0, 6))); // không ranh giới nào để đối chiếu ⇒ không tô hồng

  // maTroToi — chỉ khi MAU_THUAN và KHÔNG có lệch chưa phân xử (không bao giờ chọn bên)
  const ds = h.duongDiPhapLy;
  const coMauThuan = ds.some((e) => e.ketQua === 'MAU_THUAN');
  let maTroToi = null; let ungVien = [];
  if (coMauThuan && !lechApDung.size) {
    if (maTienLe) { maTroToi = maTienLe; ungVien = [maTienLe]; } else ({ maTroToi, ungVien } = timMaTroToi(h, F, llmFacts, inj));
  }

  let trangThai;
  if (coMauThuan) trangThai = 'MAU_THUAN';
  else if (ma.length < 8) trangThai = 'THIEU_DU_KIEN';
  else if (lechApDung.size || chuaChot.size || ds.some((e) => e.ketQua === 'CHUA_SO_HOA')) trangThai = 'CAN_CHUYEN_GIA';
  else if (ds.some((e) => e.ketQua === 'THIEU') || clt.thieuDuKien || tuongTu.size) trangThai = 'THIEU_DU_KIEN';
  else trangThai = 'DU_CAN_CU';

  // câu hỏi
  const goiYAi = new Map(duKien.filter((d) => d && d.nguon === 'AI_CHUA_KIEM' && d.giaTri != null).map((d) => [d.fact, d.giaTri]));
  const cauHoi = [];
  for (const [f, nut] of thieu) {
    const q = cauHoiFact(f, {
      vaoRanhGioi: [...nut].filter((x) => !String(x).startsWith('hieuChinh:')),
      ...([...nut].some((x) => String(x).startsWith('hieuChinh:')) ? { vaoHieuChinh: [...nut].filter((x) => String(x).startsWith('hieuChinh:')).map((x) => x.slice(10)) } : {}),
      ...(F.get(f) && F.get(f).xungDot ? { lyDo: 'du-kien-trai-nhau' } : {}),
      ...(goiYAi.has(f) ? { goiY: { giaTri: goiYAi.get(f), nguonLoai: 'AI_CHUA_KIEM' } } : {}),
    });
    if (q) cauHoi.push(q);
  }
  const phanXu = [...lechApDung.values()].map((a) => cauHoiPhanXu(a, F));
  for (const px of phanXu) {
    for (const q of px.factPhanBiet) if (!cauHoi.some((x) => x.fact === q.fact)) cauHoi.push({ ...q, vaoHieuChinh: [px.hieuChinhId] });
  }
  for (const [khoa, t] of tuongTu) cauHoi.push(cauHoiTuongTu(khoa, t, F));
  cauHoi.push(...phanXu);
  cauHoi.push(...clt.cauHoi);

  h.ketLuan = {
    trangThai,
    cauHoi,
    chuaChot: [...chuaChot],
    ...(trangThai === 'MAU_THUAN' && maTroToi ? { maTroToi } : {}),
    ...(trangThai === 'MAU_THUAN' && !maTroToi && ungVien.length > 1 ? { maCoTheTroToi: ungVien } : {}),
  };

  const alt = [];
  if (maTroToi) alt.push([nz(maTroToi), 'MAU_THUAN']);
  for (const c of ungVien) alt.push([nz(c), 'MAU_THUAN']);
  for (const px of phanXu) for (const p of px.haiPhuongAn) alt.push([p.maHs, 'HIEU_CHINH_LECH']);
  for (const c of mang(h.chongLanVanBan)) alt.push([nz(c.voi), 'CHONG_LAN_VAN_BAN']);
  alt.push(...clt.alt);
  h.tinHieuRuiRo = await ganTinHieu(h, alt, opts);
  // Căn cứ tính LẠI sau đối chiếu (L1-5c, quyết định người điều phối): girTuDuongDi chỉ trích ranh giới CO — ranh giới MAU_THUAN /
  // THIEU không bao giờ thành bằng chứng GIR. canCuPhapLy.trangThai theo ketLuan (L1-5d): MAU_THUAN/THIEU không đọc như gần chốt. Vẫn CHỈ qua lib/gir.js + lib/legal-basis.js (dungCanCu của duong-di).
  if (ma.length >= 4 && ['NHAP', 'XUAT'].includes(h.loaiToKhai)) {
    try { h.canCu = D.dungCanCu(ma, h.loaiToKhai, h.capDaChac, h.duongDiPhapLy, h.ketLuan.trangThai); } catch { h.canCu = { girRulesApplied: [], canCuPhapLy: null }; }
  }
  return h;
}

module.exports = { doiChieu, chamMuc, chamApKhi, NGUONG_CHENH_THUE };
