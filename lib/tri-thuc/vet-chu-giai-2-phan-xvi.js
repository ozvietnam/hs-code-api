// lib/tri-thuc/vet-chu-giai-2-phan-xvi.js — Khối Chú giải 2 Phần XVI bắt buộc ghi vết cho bộ phận máy (#2586, ADR-0004, ADR-0005).
// Đọc nguyên văn từ data/luat-goc/phan.jsonl qua ghim-toa-do.js; KHÔNG đoán bộ phận bằng từ khóa.
'use strict';

const { chu, ghim, chaCua } = require('./ghim-toa-do');

const NHOM_TRU_2A = Object.freeze([
  '8409', '8431', '8448', '8466', '8473', '8487',
  '8503', '8522', '8529', '8538', '8548',
]);
const NHOM_2B = Object.freeze([
  '8409', '8431', '8448', '8466', '8473',
  '8503', '8517', '8522', '8529', '8538',
]);
const NHOM_2C = Object.freeze(['8487', '8548']);
const TAP_2B = new Set(NHOM_2B);
const TAP_2C = new Set(NHOM_2C);
const RE_BO_PHAN_BIEU = /^(?:-\s*)*(?:các\s+)?bộ phận\b/i;

/** Đọc công tắc HS_BAT_BUOC_VET_CG2_PXVI (mặc định TẮT, L1). */
function coBatBuocVetCg2Pxvi(env = process.env) {
  const gt = env === process.env
    ? process.env.HS_BAT_BUOC_VET_CG2_PXVI
    : env?.HS_BAT_BUOC_VET_CG2_PXVI;
  return /^(1|on|true)$/i.test(String(gt ?? '').trim());
}

/**
 * Kiểm tra tín hiệu cấu trúc xác nhận hàng là bộ phận máy (cấm đoán bằng từ khóa).
 * Chỉ trả true khi có laBoPhan=true, loaiThucThe='BO_PHAN', b0.laBoPhan=true, hoặc mayChu cấu trúc.
 */
function xacDinhLaBoPhan(dauVao = {}, b0 = null) {
  if (!dauVao || typeof dauVao !== 'object') return false;
  if (dauVao.laBoPhan === false || dauVao.duKien?.laBoPhan === false) return false;
  if (dauVao.laBoPhan === true || dauVao.duKien?.laBoPhan === true) return true;
  if (dauVao.loaiThucThe === 'BO_PHAN' || dauVao.duKien?.loaiThucThe === 'BO_PHAN') return true;
  if (b0 && typeof b0 === 'object') {
    if (b0.laBoPhan === true || b0.loaiThucThe === 'BO_PHAN') return true;
    const tt = b0.thuocTinhDaXacMinh;
    if (tt && (tt.laBoPhan === true || tt.loaiThucThe === 'BO_PHAN')) return true;
  }
  const mc = dauVao.mayChu || dauVao.duKien?.mayChu || null;
  if (mc && typeof mc === 'object' && !Array.isArray(mc)) {
    if (mc.ten || mc.tenHang || mc.nhom || mc.phanNhom || mc.ma8 || mc.maHs) return true;
  }
  return false;
}

function nhom4TrongPhanXVI(ma4) {
  return /^8[45]\d{2}$/.test(String(ma4 || '').trim());
}

/** Tạo khối hướng dẫn bắt buộc thứ tự 1(g) -> 2(a) -> 2(b) -> 2(c) với nguyên văn từ phan.jsonl. */
function goiBatBuocChuGiai2PhanXVI() {
  return {
    apDung: true,
    phan: 'XVI',
    batBuocGhiVet: true,
    thuTu: ['1(g)', '2(a)', '2(b)', '2(c)'],
    chuDanChung: {
      'phan:XVI:cg:1': chu('phan:XVI:cg:1'),
      'phan:XVI:cg:2': chu('phan:XVI:cg:2'),
    },
    cacBuoc: [
      {
        buoc: '1(g)',
        id: 'phan:XVI:cg:1:g',
        nguyenVan: chu('phan:XVI:cg:1:g'),
        batBuocKiem: false,
        quyTac: 'Loại trừ trước: nếu là bộ phận công dụng chung (Chú giải 2 Phần XV) bằng kim loại cơ bản hoặc tương tự bằng plastic thì rời Phần XVI sang Phần XV / Chương 39.',
      },
      {
        buoc: '2(a)',
        id: 'phan:XVI:cg:2:a',
        nguyenVan: chu('phan:XVI:cg:2:a'),
        batBuocKiem: true,
        nhomTru: [...NHOM_TRU_2A],
        quyTac: 'Bộ phận đã được chi tiết tại nhóm nào đó của Chương 84 hoặc 85 (trừ 11 nhóm ở nhomTru) thì phân loại vào nhóm đó trong mọi trường hợp.',
      },
      {
        buoc: '2(b)',
        id: 'phan:XVI:cg:2:b',
        nguyenVan: chu('phan:XVI:cg:2:b'),
        batBuocKiemKhi: 'CHON_NHOM_2B_HOAC_MAY_CHU',
        nhom2b: [...NHOM_2B],
        quyTac: 'Bộ phận chuyên dùng cho máy cụ thể phân loại theo nhóm máy chủ hoặc vào nhóm 2(b) thích hợp; nhóm 85.17 và 85.25-85.28 vào 85.17; nhóm 85.24 vào 85.29.',
      },
      {
        buoc: '2(c)',
        id: 'phan:XVI:cg:2:c',
        nguyenVan: chu('phan:XVI:cg:2:c'),
        batBuocKiemKhi: 'CHON_8487_HOAC_8548',
        nhom2c: [...NHOM_2C],
        quyTac: 'Tất cả bộ phận còn lại phân loại vào nhóm 2(b) thích hợp hoặc vào 84.87 / 85.48.',
      },
    ],
  };
}

function rutNhomMayChu4(mayChu) {
  if (!mayChu || typeof mayChu !== 'object') return null;
  const raw = String(mayChu.nhom || mayChu.phanNhom || mayChu.ma8 || mayChu.maHs || '').replace(/\D/g, '');
  return raw.length >= 4 ? raw.slice(0, 4) : null;
}

function buocConLaBoPhanMayChu(nutId, ma4) {
  let cur = String(nutId || '').trim();
  const gocId = `bieu:${ma4}`;
  for (let i = 0; i < 8 && cur && cur !== gocId; i += 1) {
    const txt = chu(cur);
    if (txt && RE_BO_PHAN_BIEU.test(txt)) return true;
    cur = chaCua(cur);
  }
  return false;
}

function laChonMayChu(ma4, vet = [], mayChu = null, chonTheoMayChu = false) {
  if (chonTheoMayChu === true || vet?.[0]?.vaiTro === 'MAY_CHU') return true;
  const mc4 = rutNhomMayChu4(mayChu);
  if (mc4 && mc4 === ma4) return true;
  for (let i = 1; i < (vet || []).length; i += 1) {
    if (buocConLaBoPhanMayChu(vet[i]?.chon, ma4)) return true;
  }
  return false;
}

/** Xác định danh sách id Chú giải 2 Phần XVI bắt buộc phải có trong vết bước bậc 4. */
function yeuCauVetCg2Pxvi(ma4, { vet = [], mayChu = null, chonTheoMayChu = false } = {}) {
  const nhom = String(ma4 || '').trim();
  if (!nhom4TrongPhanXVI(nhom)) return [];
  const yeuCau = ['phan:XVI:cg:2:a'];
  if (TAP_2C.has(nhom)) {
    yeuCau.push('phan:XVI:cg:2:b', 'phan:XVI:cg:2:c');
  } else if (TAP_2B.has(nhom) || laChonMayChu(nhom, vet, mayChu, chonTheoMayChu)) {
    yeuCau.push('phan:XVI:cg:2:b');
  }
  return yeuCau;
}

/** Kiểm tất định vết bước bậc 4 Phần XVI đã ghim nguyên văn đủ phan:XVI:cg:2:a (/2:b/2:c) chưa. */
function kiemSoatCg2Pxvi(ma4, trichVao = [], tuyChon = {}) {
  const yeuCau = yeuCauVetCg2Pxvi(ma4, tuyChon);
  if (!yeuCau.length) return null;
  const daGhim = new Set();
  for (const t of trichVao || []) {
    const id = String(t?.id || '').trim();
    if (!id) continue;
    const r = ghim(id, String(t?.cau ?? ''));
    if (r.ok && r.nut) daGhim.add(r.nut);
  }
  const thieu = yeuCau.filter((id) => !daGhim.has(id));
  return thieu.length
    ? { ok: false, lyDo: 'THIEU_VET_CG2_PXVI', yeuCau, thieu }
    : { ok: true, yeuCau, daTrich: yeuCau };
}

module.exports = {
  NHOM_TRU_2A,
  NHOM_2B,
  NHOM_2C,
  coBatBuocVetCg2Pxvi,
  xacDinhLaBoPhan,
  nhom4TrongPhanXVI,
  goiBatBuocChuGiai2PhanXVI,
  yeuCauVetCg2Pxvi,
  kiemSoatCg2Pxvi,
};
