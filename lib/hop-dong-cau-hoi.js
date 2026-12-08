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

const { factKeyCua, factKeyTheoChu } = require('./fact-key');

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

/** Phản hồi /api/classify → bản có hợp đồng câu hỏi. Không có câu hỏi / lỗi ⇒ trả nguyên `out`. */
function ganHopDongCauHoi(out) {
  try {
    const qs = out?.nextAction?.questions;
    if (!Array.isArray(qs) || !qs.length) return out;
    const top4 = nz(out.results?.[0]?.hs).slice(0, 4) || null;
    const moi = xepHang(qs.map((q) => cauClassify(q, { top4 })));
    return { ...out, nextAction: { ...out.nextAction, questions: moi } };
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
