// lib/tri-thuc/goi-bac.js — Móng v2 khâu 2 (M-87, ADR-0004, ADR-0013): gói luật cho MỘT bậc, ≤ 8 KB.
// Không viết luật mới, chỉ ghép những gì kho đã có:
//   - phaiDoc (M-34): trình tự phải đọc của một nút, theo đúng thứ tự luật;
//   - goiPhanBiet (lib/do-thi): câu phân biệt giữa các nhóm 4 số ứng viên (bậc 4);
//   - cuaVao (khâu 1): đánh dấu câu luật nhắc tới tên hàng để đưa nguyên văn trước;
//   - chu (M-31): nguyên văn theo toạ độ.
// Mỗi bậc chỉ đưa các dòng con TRỰC TIẾP của nút (Quy tắc 6: so từng cấp gạch). Máy không chọn hộ LLM.
// Bớt vì trần thì ghi rõ còn bao nhiêu mục và cách lấy đủ — không bớt im lặng.
'use strict';
const { phaiDoc } = require('../do-thi/phai-doc');
const { goiPhanBiet } = require('../do-thi/goi-phan-biet');
const { chu } = require('./ghim-toa-do');
const { cuaVao } = require('./thuc-the');

const TRAN = 8 * 1024;
// Thứ tự ưu tiên khi lấp gói (không phải thứ tự trình bày — trình bày giữ thứ tự luật của phaiDoc).
const UU_TIEN = ['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_PHAN_NHOM', 'SEN', 'CHU_GIAI_NHOM', 'WCO',
  'PHAN_BIET_NGHIA', 'NHAC_TOI', 'DUOC_NHAC', 'CHU_GIAI_PHAN', 'CHU_GIAI_PHAN_CHUONG', 'CHU_GIAI_CHUONG'];
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const coSo = (x) => (/^(?:bieu:)?(\d{4,10})$/.exec(String(x || '').replace(/[.\s]/g, '')) || [])[1] || null;
const co = (o) => Buffer.byteLength(JSON.stringify(o));
const nutGoc = (id) => String(id || '').split('#')[0];

function dong(ma) {
  const id = `bieu:${ma}`; const en = chu(`en:${ma}`);
  return { id, chu: chu(id), ...(en ? { en } : {}) };
}

/** Câu luật liên quan tới mô tả hàng (khâu 1): id câu và id nút, để đưa nguyên văn trước. */
function lienQuan(q) {
  const ids = new Set();
  if (!q) return ids;
  const r = cuaVao(String(q).normalize('NFC').trim(), { gioiHan: 10 });
  for (const e of r.thucThe || []) for (const t of e.thuoc || []) { ids.add(t.cau); ids.add(nutGoc(t.cau)); }
  for (const c of r.cau || []) { ids.add(c.id); ids.add(nutGoc(c.id)); }
  return ids;
}

/**
 * Gói luật cho một bậc.
 * - { nut, q? }: chọn giữa các dòng con trực tiếp của nut (4 → 6, 6 → 7/8, …).
 * - { ungVien: ['3926','3304'], q? } không có nut: bậc 4, chọn giữa các nhóm ứng viên (Quy tắc 1, soát loại trừ).
 */
function goiBac({ nut, q, ungVien } = {}) {
  const lq = lienQuan(q);
  if (!nut) {
    const ds = [...new Set((ungVien || []).map(coSo).filter(Boolean).map((m) => m.slice(0, 4)))].slice(0, 5);
    if (!ds.length) return { loi: ['Cần nut (mã hoặc bieu:<mã>) hoặc ungVien (danh sách nhóm 4 số).'] };
    if (ds.some((m) => chu(`bieu:${m}`) == null)) return { loi: ['Có nhóm ứng viên không tồn tại trong Biểu.'] };
    const pb = ds.length > 1 ? goiPhanBiet(ds, { tran: 3000 }) : { muc: [] };
    return dungGoi({
      bac: '4 số', nut: null, luaChon: ds.map(dong),
      phanBiet: pb.muc.map((m) => ({ id: m.id, cap: m.cap, noiDung: m.noiDung, trich: m.trich })),
      quyTac: 'Quy tắc 1: theo lời văn nhóm và chú giải Phần/Chương; soát loại trừ trước khi chọn. Phân biệt giữa các nhóm ứng viên ở phanBiet.',
    }, ds.map((m) => phaiDoc(m)).filter(Boolean), lq, ['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_NHOM']);
  }
  const ma = coSo(nut);
  if (!ma) return { loi: ['nut phải là mã HS 4–8 số hoặc bieu:<mã>.'] };
  if (chu(`bieu:${ma}`) == null) return { loi: [`Không có nút bieu:${ma} trong Biểu.`] };
  const pd = phaiDoc(ma);
  if (!pd) return { loi: [`phaiDoc không dựng được cho ${ma}.`] };
  const con = (pd.capDuoi || []).map((c) => dong(c.ma));
  return dungGoi({
    bac: `dưới ${ma}`, nut: `bieu:${ma}`, duongDan: (pd.duongDanBieu || []).map((d) => d.id || d),
    luaChon: con, quyTac: pd.quyTac,
    ...(con.length ? {} : { la: true }),
  }, [pd], lq, UU_TIEN);
}

/** Lấp gói theo ưu tiên tới trần; trình bày theo thứ tự luật. */
function dungGoi(dau, dsPhaiDoc, lq, uuTien) {
  const ra = {
    cheDo: 'goi_bac', ...dau, phaiDoc: [],
    huongDan: dau.la
      ? 'Nút lá: đã tới dòng 8 số, không còn bậc dưới. Đối chiếu lại điều kiện của các bậc đã đi rồi chốt.'
      : 'Chọn MỘT dòng trong luaChon bằng câu luật nguyên văn (trích kèm id). Thiếu dữ kiện để phân biệt các dòng cùng cấp thì dừng và hỏi đúng dữ kiện đó. Mục có lienQuan=true là câu luật nhắc tới tên hàng.',
    layDu: 'Mục chỉ có cauDau hoặc phần conLai: lấy đủ bằng GET /api/dataset?resource=phai_doc&id=<id>&dayDu=1.',
  };
  // gom các bước cùng tên từ nhiều phaiDoc (bậc 4 có nhiều nhóm ứng viên), bỏ trùng id
  const theoBuoc = new Map(); const thuTu = [];
  for (const pd of dsPhaiDoc) for (const b of pd.trinhTu || []) {
    if (b.buoc === 'TEN') continue;
    if (!theoBuoc.has(b.buoc)) { theoBuoc.set(b.buoc, { buoc: b.buoc, muc: [], da: new Set() }); thuTu.push(b.buoc); }
    const g = theoBuoc.get(b.buoc);
    for (const m of b.muc || []) if (!g.da.has(m.id)) { g.da.add(m.id); g.muc.push(m); }
  }
  const buoc = new Map(thuTu.map((t) => [t, { buoc: t, tong: theoBuoc.get(t).muc.length, muc: [] }]));
  ra.phaiDoc = thuTu.map((t) => buoc.get(t));
  const conTrong = () => co(ra) <= TRAN;
  if (!conTrong()) { for (const l of ra.luaChon) l.chu = cat(l.chu, 160); }
  const daDua = new Set(); // một id chỉ đưa một lần trong cả gói
  const lap = (dsBuoc, chiLienQuan) => {
    for (const t of dsBuoc) {
      const g = theoBuoc.get(t); if (!g) continue;
      const dich = buoc.get(t);
      for (const m of g.muc) {
        const laLq = lq.has(m.id) || lq.has(nutGoc(m.id));
        if (chiLienQuan && !laLq) continue;
        if (daDua.has(m.id)) continue;
        const muc = laLq ? { id: m.id, lienQuan: true, nguyenVan: cat(chu(m.id) ?? m.cauDau, 600) } : { id: m.id, cauDau: cat(m.cauDau, 200) };
        dich.muc.push(muc); daDua.add(m.id);
        if (!conTrong()) { dich.muc.pop(); daDua.delete(m.id); return false; }
      }
    }
    return true;
  };
  lap(thuTu, true); // câu nhắc tên hàng trước, ở mọi bước
  lap(uuTien.filter((t) => theoBuoc.has(t)), false);
  const ghiConLai = () => { for (const b of ra.phaiDoc) { const con = b.tong - b.muc.length; if (con > 0) b.conLai = con; else delete b.conLai; } };
  ghiConLai();
  // conLai làm gói nở thêm: bớt mục không liên quan ở bước ưu tiên thấp nhất tới khi về trần
  for (const t of [...uuTien].reverse()) {
    const b = buoc.get(t); if (!b) continue;
    while (!conTrong() && b.muc.some((m) => !m.lienQuan)) { b.muc.splice(b.muc.map((m) => !m.lienQuan).lastIndexOf(true), 1); ghiConLai(); }
    if (conTrong()) break;
  }
  ra.phaiDoc = ra.phaiDoc.filter((b) => b.muc.length || b.conLai);
  ra.kichThuoc = co(ra);
  return ra;
}

module.exports = { goiBac, TRAN };
