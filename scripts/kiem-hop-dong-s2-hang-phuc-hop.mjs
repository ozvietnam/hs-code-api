#!/usr/bin/env node
// Cổng máy giữ hợp đồng S2 (docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md):
//   Chặng 1 (luôn chạy): kiểm tra luật chữ viết (0 ký tự phần trăm, 0 tên cờ chữ hoa lạ),
//     kiểm bộ ca mẫu (>= 6 ca) ghim tọa độ nguyên văn qua lib/tri-thuc/ghim-toa-do.js,
//     đối chiếu toàn bộ mã 8 số với data/tax.json, và kiểm cấu trúc lib/gir.js.
//   Chặng 2 (tự bật khi có lib/tri-thuc/hang-phuc-hop.js và lib/tri-thuc/may-chu-bo-phan.js):
//     nạp hai mô-đun thật và chạy kiểm chứng đủ 6 ca mẫu theo đúng khế ước S2.
// Không LLM, không mạng, không ghi data/.

import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s2-hang-phuc-hop');

const TEP_HOP_DONG = 'docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md';
const TEP_MAU = 'docs/hop-dong/mau/s2-hang-phuc-hop.json';
const TEP_GIAO_VIEC = 'docs/giao-viec/mui-s2-hang-phuc-hop.md';
const TEP_TEST = 'scripts/kiem-hop-dong-s2-hang-phuc-hop.mjs';

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_CHU_HOA = new RegExp('\\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\\b', 'g');

const CAU_TRUC_HOP_LE = [
  'DON_LE',
  'BO_BAN_LE',
  'TO_HOP_LIEN_HOP',
  'DA_CHUC_NANG',
  'THAO_ROI_DONG_BO',
  'BO_PHAN_PHU_THUOC_MAY_CHU',
];

// ── Chặng 1: Hợp đồng chữ viết, cờ, ghim tọa độ luật gốc, tax.json, lib/gir.js ─────────
const bangCo = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

for (const tep of [TEP_HOP_DONG, TEP_MAU, TEP_GIAO_VIEC, TEP_TEST]) {
  const tonTai = co(tep);
  kiem(`Chặng 1: tồn tại tệp ${tep}`, tonTai);
  if (!tonTai) continue;
  const noiDung = doc(tep);
  kiem(`Chặng 1: ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(RE_CO_CHU_HOA)]
    .map((m) => m[0])
    .filter((ten) => !tapCoHopLe.has(ten));
  kiem(
    `Chặng 1: ${tep} không có cờ chữ hoa lạ chưa khai báo`,
    coLa.length === 0,
    coLa.join(', '),
  );
}

const hopDongMd = doc(TEP_HOP_DONG);
const giaoViecMd = doc(TEP_GIAO_VIEC);
kiem(
  'Chặng 1: tài liệu hợp đồng nêu đủ 2 mô-đun đích S2',
  hopDongMd.includes('lib/tri-thuc/hang-phuc-hop.js')
    && hopDongMd.includes('phanRaHangPhucHop')
    && hopDongMd.includes('lib/tri-thuc/may-chu-bo-phan.js')
    && hopDongMd.includes('xacDinhMayChuBoPhan'),
);
kiem(
  'Chặng 1: tài liệu hợp đồng liệt kê đủ 6 cấu trúc lô hàng',
  CAU_TRUC_HOP_LE.every((ct) => hopDongMd.includes(ct)),
);
kiem(
  'Chặng 1: tài liệu giao việc có đủ Phiếu việc 6 dòng ADR-0036 và Khuôn lệnh 6 mục OZV-810',
  giaoViecMd.includes('ADR-0036') && giaoViecMd.includes('OZV-810') && giaoViecMd.includes('git worktree add'),
);

// Kiểm lib/gir.js (Luật bất biến 6)
const gir = require('../lib/gir.js');
kiem(
  'Chặng 1: lib/gir.js đủ BASIS, GIR_RULES (1, 2a, 3b, 3c, 5, 6), determineGir, girTuDuongDi',
  Boolean(
    gir?.BASIS?.RULE_TABLE
      && gir?.BASIS?.DETERMINISTIC
      && typeof gir?.determineGir === 'function'
      && typeof gir?.girTuDuongDi === 'function'
      && ['1', '2a', '3b', '3c', '5', '6'].every((k) => Boolean(gir?.GIR_RULES?.[k])),
  ),
);

// Kiểm bộ ca mẫu và ghim tọa độ + tax.json
const { ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const tax = docJson('data/tax.json');
const tapMau = docJson(TEP_MAU);
const caMau = Array.isArray(tapMau.caMau) ? tapMau.caMau : [];

kiem('Chặng 1: bộ mẫu có >= 6 ca và mã id không trùng', caMau.length >= 6 && new Set(caMau.map((c) => c.id)).size === caMau.length);

const cauTrucCoTrongMau = new Set(caMau.map((c) => c.cauTruc));
for (const ct of ['BO_PHAN_PHU_THUOC_MAY_CHU', 'BO_BAN_LE', 'TO_HOP_LIEN_HOP', 'THAO_ROI_DONG_BO', 'DA_CHUC_NANG']) {
  kiem(`Chặng 1: bộ mẫu phủ cấu trúc ${ct}`, cauTrucCoTrongMau.has(ct));
}

const thuGomMa8 = (kyVong) => {
  const ds = new Set();
  const them = (m) => { if (typeof m === 'string' && /^\d{8}$/.test(m)) ds.add(m); };
  them(kyVong?.ma8);
  for (const m of kyVong?.ungVienMa8 || []) them(m);
  for (const m of kyVong?.mayChuMucX || []) them(m);
  for (const m of kyVong?.camMa8 || []) them(m);
  for (const bt of kyVong?.bienTheKhiDuDuKien || []) {
    them(bt.ma8);
    them(bt.maMayChu8);
  }
  for (const dk of kyVong?.bienTheKhongDatBoBanLe?.dongKhaiRieng || []) them(dk.ma8);
  return [...ds];
};

for (const ca of caMau) {
  kiem(`Chặng 1: ca ${ca.id} có cấu trúc hợp lệ (${ca.cauTruc})`, CAU_TRUC_HOP_LE.includes(ca.cauTruc));

  const trichDan = Array.isArray(ca.kyVong?.trichDan) ? ca.kyVong.trichDan : [];
  kiem(`Chặng 1: ca ${ca.id} có >= 2 trích dẫn luật`, trichDan.length >= 2);
  for (const td of trichDan) {
    const r = ghim(td.idCau, td.nguyenVan);
    kiem(
      `Chặng 1: ca ${ca.id} ghim nguyên văn [${td.idCau}]`,
      Boolean(r?.ok),
      r?.lyDo || '',
    );
  }

  const dsMa8 = thuGomMa8(ca.kyVong);
  kiem(`Chặng 1: ca ${ca.id} có ít nhất 1 mã HS 8 số kiểm chứng`, dsMa8.length >= 1);
  for (const ma8 of dsMa8) {
    kiem(`Chặng 1: ca ${ca.id} mã ${ma8} tồn tại trong data/tax.json`, Boolean(tax[ma8]));
  }
}

// ── Chặng 2: Tự bật khi có cả 2 mô-đun đích S2 ─────────────────────────────────────────
const TEP_HPH = 'lib/tri-thuc/hang-phuc-hop.js';
const TEP_MC = 'lib/tri-thuc/may-chu-bo-phan.js';

if (co(TEP_HPH) && co(TEP_MC)) {
  const { phanRaHangPhucHop } = require(`../${TEP_HPH}`);
  const { xacDinhMayChuBoPhan } = require(`../${TEP_MC}`);

  kiem('Chặng 2: xuất đủ hàm phanRaHangPhucHop và xacDinhMayChuBoPhan',
    typeof phanRaHangPhucHop === 'function' && typeof xacDinhMayChuBoPhan === 'function');

  for (const ca of caMau) {
    const kv = ca.kyVong || {};
    const kq = ca.cauTruc === 'BO_PHAN_PHU_THUOC_MAY_CHU'
      ? xacDinhMayChuBoPhan(ca.dauVao)
      : phanRaHangPhucHop(ca.dauVao);

    kiem(`Chặng 2: ca ${ca.id} đúng cauTruc=${kv.cauTruc}`, kq?.cauTruc === kv.cauTruc, `nhận ${kq?.cauTruc}`);
    kiem(`Chặng 2: ca ${ca.id} đúng trangThai=${kv.trangThai}`, kq?.trangThai === kv.trangThai, `nhận ${kq?.trangThai}`);
    if (kv.nhom4) kiem(`Chặng 2: ca ${ca.id} đúng nhom4=${kv.nhom4}`, kq?.nhom4 === kv.nhom4, `nhận ${kq?.nhom4}`);
    if (kv.phanNhom6) kiem(`Chặng 2: ca ${ca.id} đúng phanNhom6=${kv.phanNhom6}`, kq?.phanNhom6 === kv.phanNhom6, `nhận ${kq?.phanNhom6}`);
    if (kv.ma8) kiem(`Chặng 2: ca ${ca.id} đúng ma8=${kv.ma8}`, kq?.ma8 === kv.ma8, `nhận ${kq?.ma8}`);
    if (kv.trangThai === 'DUNG_HOI') {
      kiem(`Chặng 2: ca ${ca.id} có cauHoi khi DUNG_HOI`, Boolean(kq?.cauHoi?.khoa && kq?.cauHoi?.dieuKienLuat));
    }
    if (Array.isArray(kv.camMa8) && kv.camMa8.length) {
      kiem(`Chặng 2: ca ${ca.id} không rơi vào mã bị chặn`, !kv.camMa8.includes(kq?.ma8), `nhận ${kq?.ma8}`);
    }

    const dets = kq?.gir?.determinations || [];
    const ruleKeys = new Set(dets.map((d) => d.ruleKey));
    kiem(
      `Chặng 2: ca ${ca.id} phát GIR qua lib/gir.js kèm basis chắc và evidence`,
      dets.length > 0 && dets.every((d) => (d.basis === 'RULE_TABLE' || d.basis === 'DETERMINISTIC') && d.evidence != null),
    );
    for (const cam of kv.camVienDanGir || []) {
      kiem(`Chặng 2: ca ${ca.id} không vi phạm rào cấm viện dẫn GIR ${cam}`, !ruleKeys.has(cam));
    }

    // Kiểm tra biến thể đủ dữ kiện (ví dụ s2-01)
    for (const bt of kv.bienTheKhiDuDuKien || []) {
      const dauVaoBt = {
        ...ca.dauVao,
        mayChu: {
          ...(ca.dauVao.mayChu || {}),
          duKien: { ...(ca.dauVao.mayChu?.duKien || {}), ...(bt.duKienMayChu || {}) },
        },
      };
      const kqBt = xacDinhMayChuBoPhan(dauVaoBt);
      kiem(
        `Chặng 2: ca ${ca.id} biến thể máy chủ -> ${bt.ma8}`,
        kqBt?.trangThai === bt.trangThai && kqBt?.ma8 === bt.ma8,
        `nhận ${kqBt?.trangThai}:${kqBt?.ma8}`,
      );
    }

    // Kiểm tra biến thể không đạt bộ bán lẻ (ví dụ s2-03)
    if (kv.bienTheKhongDatBoBanLe) {
      const btLe = kv.bienTheKhongDatBoBanLe;
      const kqLe = phanRaHangPhucHop({ ...ca.dauVao, dongGoiBanLe: btLe.dongGoiBanLe });
      kiem(
        `Chặng 2: ca ${ca.id} không đạt bộ bán lẻ -> TACH_DONG`,
        kqLe?.trangThai === btLe.trangThai && Array.isArray(kqLe?.dongKhaiRieng) && kqLe.dongKhaiRieng.length >= btLe.dongKhaiRieng.length,
      );
    }
  }
} else {
  console.log('Chặng 2: BỎ QUA — chưa có lib/tri-thuc/hang-phuc-hop.js và lib/tri-thuc/may-chu-bo-phan.js (chỉ chạy Chặng 1 hợp đồng).');
}

xong();
