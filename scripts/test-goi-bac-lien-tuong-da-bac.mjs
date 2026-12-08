#!/usr/bin/env node
// scripts/test-goi-bac-lien-tuong-da-bac.mjs — Kiểm chứng nâng cấp HS_GOI_BAC_LIEN_TUONG (§5.1 H2 mở rộng):
//   1. Bất biến OFF == origin/main trên toàn bộ 1.228 nhóm Ch.01–97 (1.269 toàn biểu) + 13 lời gọi 4 ca H2 (0 byte lệch, không nạp lien-tuong.js).
//   2. Khi HS_GOI_BAC_LIEN_TUONG=on & HS_GOI_BAC_DU=off: gieo hạt từ Cửa A + đánh dấu đa bậc luaChon/phaiDoc trên cả 4 ca H2, mọi gói <= TRAN (8.192 B).
//   3. Khi HS_GOI_BAC_LIEN_TUONG=on & HS_GOI_BAC_DU=on: phối hợp sạch với luatKeoCungGoc (#2813) — đủ phan:XVI:cg:2(:a..:c) trên Ca 3, lienQuanTrongSoat trên Ca 4, 0 lỗi nguyên văn/dẫn chiếu.
//   4. Ca ngược (cờ TẮT không gắn lienQuan trên luaChon; q rỗng/vô nghĩa không lỗi và không gắn bừa) + kiểm scripts/danh-sach-test.txt (+1 dòng cuối).
// Tất định, không LLM, không mạng, không ghi data/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { goiBac, TRAN } = require('../lib/tri-thuc/goi-bac.js');
const { chu, nap } = require('../lib/tri-thuc/ghim-toa-do.js');
const { rutDanChieuCau } = require('../lib/do-thi/dan-chieu.js');
const LT = require('../lib/tri-thuc/loai-tru.js');
const lienTuongPath = require.resolve('../lib/tri-thuc/lien-tuong.js');

const sha256 = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
const tatCaCauSoat = (r) => Object.assign({}, ...(r.soatLoaiTru || []).map((b) => b.cau || {}));
const luaChonLq = (r) => (r.luaChon || []).filter((x) => x.lienQuan).map((x) => x.id);
const phaiDocLq = (r) => (r.phaiDoc || []).flatMap((b) => (b.muc || []).filter((m) => m.lienQuan).map((m) => m.id));
const tatCaIdPhaiDoc = (r) => (r.phaiDoc || []).flatMap((b) => (b.muc || []).map((m) => m.id));

let dat = 0;
let sai = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

function layBaseRef() {
  try {
    const mb = execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], {
      cwd: GOC,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (mb) return mb;
  } catch { /* clone nông không có origin/main */ }
  return null;
}

function napGoiBacMain() {
  const mb = layBaseRef();
  const refs = [
    ...(mb ? [`${mb}:lib/tri-thuc/goi-bac.js`] : []),
    'origin/main:lib/tri-thuc/goi-bac.js',
    'HEAD~1:lib/tri-thuc/goi-bac.js',
  ];
  for (const ref of refs) {
    try {
      const src = execFileSync('git', ['show', ref], {
        cwd: GOC,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const fakePath = path.join(GOC, 'lib', 'tri-thuc', 'goi-bac.js');
      const m = new Module(fakePath);
      m.filename = fakePath;
      m.paths = Module._nodeModulePaths(path.dirname(fakePath));
      m._compile(src, fakePath);
      return { ref, goiBac: m.exports.goiBac };
    } catch { /* thử ref kế tiếp */ }
  }
  return null;
}

const conChau = (() => {
  let con = null;
  return (id) => {
    if (!con) {
      con = new Map();
      for (const k of nap().van.keys()) {
        if (!/:(cg|cgpn|ct|kq):/.test(k)) continue;
        const c = k.replace(/:[^:]+$/, '');
        if (!con.has(c)) con.set(c, []);
        con.get(c).push(k);
      }
    }
    const ra = [];
    const di = (x) => { for (const c of con.get(x) || []) { ra.push(c); di(c); } };
    di(id);
    return ra;
  };
})();

/** Kiểm nguyên văn + dẫn chiếu khép kín + chú giải riêng loại trừ cho gói đủ (tương đương kiemGoi của test-goi-bac-du). */
function kiemGoiDu(r, dsNhom = []) {
  const cap = [];
  for (const l of r.luaChon || []) cap.push([l.id, l.chu]);
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) {
    for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
  }
  for (const b of r.phaiDoc || []) {
    for (const m of b.muc || []) {
      if (m.nguyenVan != null) cap.push([m.id, m.nguyenVan]);
      else if (m.cauDau) cap.push([m.id, m.cauDau]);
    }
  }
  for (const [id, v] of Object.entries(r.nguonDieuKien || {})) cap.push([id, v]);
  for (const g of r.giaiChong || []) if (g.theo && chu(g.theo) != null) cap.push([g.theo, g.chu]);
  for (const m of r.diemMoHo || []) {
    if (m && m.luat && !Array.isArray(m.luat)) {
      for (const [id, v] of Object.entries(m.luat)) {
        if (typeof v === 'string' && v && v !== '(dòng trong luaChon)' && chu(id) != null) cap.push([id, v]);
      }
    }
  }
  const du = new Set(cap.filter(([id, v]) => typeof v === 'string' && v === chu(id)).map(([id]) => id));
  const coNut = (id) => {
    if (du.has(id)) return true;
    const g = id.split('#')[0];
    return g !== id && du.has(g);
  };
  const g1 = [];
  const g2 = [];
  const g3 = [];
  for (const [id, v] of cap) {
    if (typeof v !== 'string') continue;
    if (v !== chu(id)) g2.push(id);
    if (/^→\s/.test(v)) g1.push(id);
    for (const e of rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh) {
      if (e.dang !== 'chu_giai' || chu(e.den) == null) continue;
      const thieu = [e.den, ...conChau(e.den)].filter((x) => chu(x) != null && !coNut(x));
      if (thieu.length) g1.push(`${id}->${thieu[0]}`);
    }
  }
  for (const m of dsNhom) for (const nut of LT.loaiTruNhom(m)) if (!du.has(nut)) g3.push(nut);
  return { g1, g2, g3 };
}

const Q_CA1 = 'Máy hút bụi gia dụng có động cơ điện gắn liền công suất 1200W, dung tích chứa bụi 3 lít';
const Q_CA2 = 'Máy mài góc cầm tay có động cơ điện gắn liền, công suất 850 W, đường kính đá mài 125 mm';
const Q_CA3 = 'Trục khuỷu bằng thép dùng riêng cho động cơ đốt trong piston của tổ máy phát điện cố định';
const Q_CA4 = 'Máy biến áp';

const MAU_H2 = [
  { ten: 'ca1-b4', args: { ungVien: ['8508', '8509'], q: Q_CA1 } },
  { ten: 'ca1-b6', args: { nut: '8508', q: Q_CA1 } },
  { ten: 'ca1-b7', args: { nut: '85081', q: Q_CA1 } },
  { ten: 'ca2-b4', args: { ungVien: ['8467', '8460'], q: Q_CA2 } },
  { ten: 'ca2-b6', args: { nut: '8467', q: Q_CA2 } },
  { ten: 'ca2-b7', args: { nut: '84672', q: Q_CA2 } },
  { ten: 'ca3-b4', args: { ungVien: ['8483', '8409'], q: Q_CA3 } },
  { ten: 'ca3-b4-don', args: { ungVien: ['8483'], q: Q_CA3 } },
  { ten: 'ca3-b6', args: { nut: '8483', q: Q_CA3 } },
  { ten: 'ca3-b7', args: { nut: '848310', q: Q_CA3 } },
  { ten: 'ca4-b4', args: { ungVien: ['8504'], q: Q_CA4 } },
  { ten: 'ca4-b6', args: { nut: '8504', q: Q_CA4 } },
  { ten: 'ca4-b7', args: { nut: '85043', q: Q_CA4 } },
];

const DS_ALL = [...nap().van.keys()].filter((k) => /^bieu:\d{4}$/.test(k)).map((k) => k.slice(5)).sort();
const DS_1228 = DS_ALL.filter((m) => !m.startsWith('98'));

// ── 1. Bất biến OFF == origin/main (chạy TRƯỚC khi nạp lien-tuong.js) ───────────────────────────────
delete process.env.HS_GOI_BAC_DU;
delete process.env.HS_GOI_BAC_LIEN_TUONG;

const mainRef = napGoiBacMain();
const hashesDefault = MAU_H2.map((m) => ({ ten: m.ten, args: m.args, h: sha256(goiBac(m.args)) }));

ca('OFF: mặc định TẮT không nạp lib/tri-thuc/lien-tuong.js', !(lienTuongPath in require.cache));

process.env.HS_GOI_BAC_LIEN_TUONG = 'off';
const hashesExplicitOff = MAU_H2.map((m) => ({ ten: m.ten, h: sha256(goiBac(m.args)) }));
ca('OFF: HS_GOI_BAC_LIEN_TUONG=off không nạp lien-tuong.js và khớp trọn vẹn SHA-256 mặc định trên 13 lời gọi H2',
  !(lienTuongPath in require.cache) && hashesDefault.every((x, i) => x.h === hashesExplicitOff[i].h));

delete process.env.HS_GOI_BAC_LIEN_TUONG;

if (mainRef) {
  const lechH2 = [];
  for (const x of hashesDefault) {
    const hMain = sha256(mainRef.goiBac(x.args));
    if (x.h !== hMain) lechH2.push(`${x.ten}: cur=${x.h.slice(0, 12)} main=${hMain.slice(0, 12)}`);
  }
  ca(`OFF: SHA-256 khớp trọn vẹn ${mainRef.ref} trên 13 lời gọi 4 ca H2 (diffOff=${lechH2.length})`,
    lechH2.length === 0, lechH2.join('; '));

  let diff1228 = 0;
  let diffAll = 0;
  let loiOff = 0;
  const hCur1228 = crypto.createHash('sha256');
  const hMain1228 = crypto.createHash('sha256');
  const hCurAll = crypto.createHash('sha256');
  const hMainAll = crypto.createHash('sha256');
  for (const m of DS_ALL) {
    const cur = goiBac({ ungVien: [m] });
    const old = mainRef.goiBac({ ungVien: [m] });
    if (cur.loi || old.loi) loiOff += 1;
    const sc = JSON.stringify(cur);
    const so = JSON.stringify(old);
    hCurAll.update(m).update(':').update(sc).update('\n');
    hMainAll.update(m).update(':').update(so).update('\n');
    if (sc !== so) diffAll += 1;
    if (!m.startsWith('98')) {
      hCur1228.update(m).update(':').update(sc).update('\n');
      hMain1228.update(m).update(':').update(so).update('\n');
      if (sc !== so) diff1228 += 1;
    }
  }
  const shaCur1228 = hCur1228.digest('hex');
  const shaMain1228 = hMain1228.digest('hex');
  const shaCurAll = hCurAll.digest('hex');
  const shaMainAll = hMainAll.digest('hex');
  ca(`OFF: toàn bộ ${DS_1228.length} nhóm Ch.01–97 và ${DS_ALL.length} nhóm toàn biểu khớp SHA-256 origin/main`,
    loiOff === 0 && diff1228 === 0 && diffAll === 0 && shaCur1228 === shaMain1228 && shaCurAll === shaMainAll,
    `diff1228=${diff1228}, diffAll=${diffAll}, sha1228=${shaCur1228.slice(0, 16)}, shaAll=${shaCurAll.slice(0, 16)}`);

  // Đối chứng thêm: khi HS_GOI_BAC_DU=on nhưng HS_GOI_BAC_LIEN_TUONG=off, khớp trọn vẹn origin/main trên 4 ca H2
  process.env.HS_GOI_BAC_DU = 'on';
  const lechDuOffLt = [];
  for (const x of MAU_H2) {
    const hCur = sha256(goiBac(x.args));
    const hMain = sha256(mainRef.goiBac(x.args));
    if (hCur !== hMain) lechDuOffLt.push(x.ten);
  }
  delete process.env.HS_GOI_BAC_DU;
  ca('OFF (LT=off, DU=on): khớp trọn vẹn SHA-256 origin/main trên cả 13 lời gọi 4 ca H2',
    lechDuOffLt.length === 0, lechDuOffLt.join('; '));
} else {
  let loiOff = 0;
  let diffLap = 0;
  for (const m of DS_1228) {
    const a = goiBac({ ungVien: [m] });
    const b = goiBac({ ungVien: [m] });
    if (a.loi) loiOff += 1;
    if (sha256(a) !== sha256(b)) diffLap += 1;
  }
  ca(`OFF: ổn định tuyệt đối trên ${DS_1228.length} nhóm (fallback clone nông không có origin/main)`,
    loiOff === 0 && diffLap === 0, `loi=${loiOff}, diffLap=${diffLap}`);
}

// ── 2. HS_GOI_BAC_LIEN_TUONG=on & HS_GOI_BAC_DU=off trên 4 ca H2 (<= TRAN) ──────────────────────────
{
  const { lienTuongTuCum } = require('../lib/tri-thuc/lien-tuong.js');
  const cuCa1 = lienTuongTuCum(Q_CA1, { top: 10, chiBieu: true });
  const cuCa2 = lienTuongTuCum(Q_CA2, { top: 10, chiBieu: true });
  const cuCa3 = lienTuongTuCum(Q_CA3, { top: 10, chiBieu: true });
  const cuCa4 = lienTuongTuCum(Q_CA4, { top: 10, chiBieu: true });
  ca('Đối chứng nền cũ: lienTuongTuCum trả [] trên Ca 1..3 và trả nút 8504* trên Ca 4',
    cuCa1.length === 0 && cuCa2.length === 0 && cuCa3.length === 0
    && cuCa4.length > 0 && cuCa4.some((x) => x.id.startsWith('bieu:8504')),
    `cuCa1..4=${cuCa1.length}/${cuCa2.length}/${cuCa3.length}/${cuCa4.length}`);

  delete process.env.HS_GOI_BAC_DU;
  process.env.HS_GOI_BAC_LIEN_TUONG = 'on';

  const ca1b4 = goiBac({ ungVien: ['8508', '8509'], q: Q_CA1 });
  const ca1b6 = goiBac({ nut: '8508', q: Q_CA1 });
  const ca1b7 = goiBac({ nut: '85081', q: Q_CA1 });
  ca('Ca 1 (LT=on, DU=off): đánh dấu lienQuan đa bậc trên luaChon (8508/8509, 85081, 850819), mọi gói <= TRAN',
    luaChonLq(ca1b4).includes('bieu:8508')
    && luaChonLq(ca1b4).includes('bieu:8509')
    && luaChonLq(ca1b6).includes('bieu:85081')
    && luaChonLq(ca1b7).includes('bieu:850819')
    && ca1b4.kichThuoc <= TRAN && ca1b6.kichThuoc <= TRAN && ca1b7.kichThuoc <= TRAN
    && tatCaIdPhaiDoc(ca1b4).length === new Set(tatCaIdPhaiDoc(ca1b4)).size,
    `b4=${ca1b4.kichThuoc}B, b6=${ca1b6.kichThuoc}B, b7=${ca1b7.kichThuoc}B`);

  const ca2b4 = goiBac({ ungVien: ['8467', '8460'], q: Q_CA2 });
  const ca2b6 = goiBac({ nut: '8467', q: Q_CA2 });
  const ca2b7 = goiBac({ nut: '84672', q: Q_CA2 });
  ca('Ca 2 (LT=on, DU=off): đánh dấu luaChon bậc 4 (bieu:8460) và phaiDoc liên quan, mọi gói <= TRAN',
    luaChonLq(ca2b4).includes('bieu:8460')
    && phaiDocLq(ca2b4).length > 0
    && ca2b4.kichThuoc <= TRAN && ca2b6.kichThuoc <= TRAN && ca2b7.kichThuoc <= TRAN
    && tatCaIdPhaiDoc(ca2b4).length === new Set(tatCaIdPhaiDoc(ca2b4)).size,
    `b4=${ca2b4.kichThuoc}B lc=[${luaChonLq(ca2b4).join(',')}], pd=${phaiDocLq(ca2b4).length}`);

  const ca3b4 = goiBac({ ungVien: ['8483', '8409'], q: Q_CA3 });
  const ca3b4Don = goiBac({ ungVien: ['8483'], q: Q_CA3 });
  const ca3b6 = goiBac({ nut: '8483', q: Q_CA3 });
  ca('Ca 3 (LT=on, DU=off): đánh dấu luaChon bậc 4 (bieu:8483, bieu:8409) và đơn lẻ (bieu:8483), mọi gói <= TRAN',
    luaChonLq(ca3b4).includes('bieu:8483')
    && luaChonLq(ca3b4).includes('bieu:8409')
    && luaChonLq(ca3b4Don).includes('bieu:8483')
    && ca3b4.kichThuoc <= TRAN && ca3b4Don.kichThuoc <= TRAN && ca3b6.kichThuoc <= TRAN
    && tatCaIdPhaiDoc(ca3b4).length === new Set(tatCaIdPhaiDoc(ca3b4)).size,
    `b4=${ca3b4.kichThuoc}B, don=${ca3b4Don.kichThuoc}B, b6=${ca3b6.kichThuoc}B`);

  const ca4b4 = goiBac({ ungVien: ['8504'], q: Q_CA4 });
  const ca4b6 = goiBac({ nut: '8504', q: Q_CA4 });
  const ca4b7 = goiBac({ nut: '85043', q: Q_CA4 });
  ca('Ca 4 ("Máy biến áp", LT=on, DU=off): đánh dấu đa bậc luaChon (8504; 85042/85043; 850431/850432/850434), mọi gói <= TRAN',
    luaChonLq(ca4b4).includes('bieu:8504')
    && luaChonLq(ca4b6).includes('bieu:85042')
    && luaChonLq(ca4b6).includes('bieu:85043')
    && luaChonLq(ca4b7).includes('bieu:850431')
    && ca4b4.kichThuoc <= TRAN && ca4b6.kichThuoc <= TRAN && ca4b7.kichThuoc <= TRAN
    && tatCaIdPhaiDoc(ca4b6).length === new Set(tatCaIdPhaiDoc(ca4b6)).size,
    `b4=${ca4b4.kichThuoc}B, b6=${ca4b6.kichThuoc}B lc=[${luaChonLq(ca4b6).join(',')}], b7=${ca4b7.kichThuoc}B lc=[${luaChonLq(ca4b7).join(',')}]`);

  // Nhận đủ giá trị 1 | true | ON khớp với on
  const shaCa4On = sha256(ca4b6);
  for (const val of ['1', 'true', 'ON']) {
    process.env.HS_GOI_BAC_LIEN_TUONG = val;
    const r = goiBac({ nut: '8504', q: Q_CA4 });
    ca(`HS_GOI_BAC_LIEN_TUONG=${val} khớp trọn vẹn SHA-256 với on trên Ca 4 (nut=8504)`, sha256(r) === shaCa4On);
  }
}

// ── 3. Phối hợp sạch HS_GOI_BAC_LIEN_TUONG=on + HS_GOI_BAC_DU=on (cùng luatKeoCungGoc của #2813) ───
{
  process.env.HS_GOI_BAC_DU = 'on';
  process.env.HS_GOI_BAC_LIEN_TUONG = 'on';

  const ca1Both = goiBac({ ungVien: ['8508', '8509'], q: Q_CA1 });
  const k1 = kiemGoiDu(ca1Both, ['8508', '8509']);
  ca('Ca 1 (8508,8509, DU=on + LT=on): giữ lienQuan luaChon (8508,8509) và 0 lỗi kiemGoi (g1/g2/g3=0)',
    luaChonLq(ca1Both).includes('bieu:8508')
    && luaChonLq(ca1Both).includes('bieu:8509')
    && k1.g1.length === 0 && k1.g2.length === 0 && k1.g3.length === 0
    && (!ca1Both.chuGiaiDichConLai || ca1Both.chuGiaiDichConLai.length === 0),
    `${ca1Both.kichThuoc}B`);

  const ca2Both = goiBac({ ungVien: ['8467', '8460'], q: Q_CA2 });
  const k2 = kiemGoiDu(ca2Both, ['8467', '8460']);
  ca('Ca 2 (8467,8460, DU=on + LT=on): giữ lienQuan luaChon (8460) + phaiDoc và 0 lỗi kiemGoi (g1/g2/g3=0)',
    luaChonLq(ca2Both).includes('bieu:8460')
    && phaiDocLq(ca2Both).length > 0
    && k2.g1.length === 0 && k2.g2.length === 0 && k2.g3.length === 0
    && (!ca2Both.chuGiaiDichConLai || ca2Both.chuGiaiDichConLai.length === 0),
    `${ca2Both.kichThuoc}B`);

  const ca3Both = goiBac({ ungVien: ['8483', '8409'], q: Q_CA3 });
  const cCa3 = tatCaCauSoat(ca3Both);
  const k3 = kiemGoiDu(ca3Both, ['8483', '8409']);
  const duXvi = ['phan:XVI:cg:2', 'phan:XVI:cg:2:a', 'phan:XVI:cg:2:b', 'phan:XVI:cg:2:c'];
  ca('Ca 3 (8483,8409, DU=on + LT=on): đủ nguyên văn phan:XVI:cg:2(:a..:c) từ #2813, đánh dấu luaChon (8483,8409), 0 lỗi kiemGoi',
    duXvi.every((id) => cCa3[id] === chu(id))
    && luaChonLq(ca3Both).includes('bieu:8483')
    && luaChonLq(ca3Both).includes('bieu:8409')
    && k3.g1.length === 0 && k3.g2.length === 0 && k3.g3.length === 0
    && (!ca3Both.chuGiaiDichConLai || ca3Both.chuGiaiDichConLai.length === 0),
    `${ca3Both.kichThuoc}B`);

  const ca4Both = goiBac({ nut: '8504', q: Q_CA4 });
  const k4 = kiemGoiDu(ca4Both, []);
  ca('Ca 4 (nut=8504, DU=on + LT=on): đánh dấu luaChon (85042,85043…), phaiDoc và lienQuanTrongSoat, 0 lỗi kiemGoi',
    luaChonLq(ca4Both).includes('bieu:85042')
    && luaChonLq(ca4Both).includes('bieu:85043')
    && phaiDocLq(ca4Both).length > 0
    && (ca4Both.lienQuanTrongSoat || []).includes('nhom:8504:ct:41#1')
    && k4.g1.length === 0 && k4.g2.length === 0 && k4.g3.length === 0,
    `${ca4Both.kichThuoc}B, lqSoat=[${(ca4Both.lienQuanTrongSoat || []).join(',')}]`);

  const ca4B7Both = goiBac({ nut: '85043', q: Q_CA4 });
  const k4b7 = kiemGoiDu(ca4B7Both, []);
  ca('Ca 4 (nut=85043, DU=on + LT=on): đánh dấu luaChon (850431,850432,850434) và 0 lỗi kiemGoi',
    luaChonLq(ca4B7Both).includes('bieu:850431')
    && luaChonLq(ca4B7Both).includes('bieu:850432')
    && luaChonLq(ca4B7Both).includes('bieu:850434')
    && k4b7.g1.length === 0 && k4b7.g2.length === 0 && k4b7.g3.length === 0,
    `${ca4B7Both.kichThuoc}B`);
}

// ── 4. Ca ngược (L3) ───────────────────────────────────────────────────────────────────────────────
{
  delete process.env.HS_GOI_BAC_LIEN_TUONG;
  process.env.HS_GOI_BAC_DU = 'on';
  const mauTat = [
    goiBac({ ungVien: ['8508', '8509'], q: Q_CA1 }),
    goiBac({ nut: '8504', q: Q_CA4 }),
    goiBac({ ungVien: ['8483', '8409'], q: Q_CA3, du: false }),
    goiBac({ nut: '85043', q: Q_CA4, du: false }),
  ];
  ca('NGUOC: khi HS_GOI_BAC_LIEN_TUONG=off (cả DU=on và DU=off) không phần tử luaChon nào mang trường lienQuan',
    mauTat.every((r) => (r.luaChon || []).every((x) => !('lienQuan' in x))));

  delete process.env.HS_GOI_BAC_DU;
  process.env.HS_GOI_BAC_LIEN_TUONG = 'on';
  let okRong = true;
  try {
    for (const q of ['', '   ', undefined, 'xyzqw khong ton tai 99999']) {
      const r4 = goiBac({ ungVien: ['8483', '8409'], q });
      const r6 = goiBac({ nut: '8504', q });
      if (r4.loi || r6.loi || r4.kichThuoc > TRAN || r6.kichThuoc > TRAN
        || luaChonLq(r4).length > 0 || luaChonLq(r6).length > 0) okRong = false;
    }
  } catch {
    okRong = false;
  }
  ca('NGUOC: HS_GOI_BAC_LIEN_TUONG=on với q rỗng / khoảng trắng / undefined / vô nghĩa không lỗi, 0 lienQuan bừa, <= TRAN',
    okRong);

  delete process.env.HS_GOI_BAC_LIEN_TUONG;
  delete process.env.HS_GOI_BAC_DU;
}

// ── 5. Kiểm scripts/danh-sach-test.txt (+1 dòng cuối, giữ nguyên bản nhánh gốc) ───────────────────
{
  const DONG_MOI = 'node scripts/test-goi-bac-lien-tuong-da-bac.mjs';
  const rawCur = fs.readFileSync(path.join(GOC, 'scripts', 'danh-sach-test.txt'), 'utf8');
  const linesCur = rawCur.split('\n');
  const demDangKy = linesCur.filter((l) => l === DONG_MOI).length;
  let rawBase = null;
  const mb = layBaseRef();
  for (const ref of [...(mb ? [`${mb}:scripts/danh-sach-test.txt`] : []), 'origin/main:scripts/danh-sach-test.txt']) {
    try {
      rawBase = execFileSync('git', ['show', ref], {
        cwd: GOC,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      break;
    } catch { /* thử ref kế tiếp */ }
  }
  let giuNguyen = true;
  let ghiChu = 'không có gốc đối chiếu';
  if (rawBase !== null) {
    if (rawBase.includes(DONG_MOI)) {
      giuNguyen = demDangKy === 1;
      ghiChu = 'đã gộp trên nhánh gốc';
    } else {
      const kyVong = rawBase.endsWith('\n') ? `${rawBase}${DONG_MOI}\n` : `${rawBase}\n${DONG_MOI}\n`;
      giuNguyen = rawCur === kyVong;
      ghiChu = 'nối đúng +1 dòng cuối nguyên bản nhánh gốc';
    }
  }
  ca('scripts/danh-sach-test.txt nối đúng +1 dòng cuối, LF thuần và giữ nguyên bản nhánh gốc',
    demDangKy === 1 && !rawCur.includes('\r') && rawCur.endsWith('\n') && giuNguyen,
    ghiChu);
}

console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
