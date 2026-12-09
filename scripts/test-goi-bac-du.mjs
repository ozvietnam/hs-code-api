// scripts/test-goi-bac-du.mjs — Cổng máy cho gói đủ bậc 4 (HS_GOI_BAC_DU, Quy tắc 1, ADR-0004): chạm một nút kéo ra hết câu phải đọc.
// Chạy goiBac({ ungVien: [m] }) cho MỌI nhóm 4 số trong Biểu, đỏ khi một gói phạm một trong ba lỗi:
//   (1) DẪN CHIẾU: chữ luật trong gói nhắc "Chú giải N …" (rút bằng rutDanChieuCau, như đồ thị dẫn chiếu) mà chú giải đó và các
//       mục con của nó không có nguyên văn trong gói; hoặc câu chỉ còn dạng "→ xx.xx" (mất chữ).
//   (2) CẮT: chữ luật trong gói không trùng nguyên văn kho (đuôi "…", dạng "→", mảnh câu đầu thay cho cả đoạn).
//   (3) CHÚ GIẢI RIÊNG: đoạn chú giải chi tiết của chính nhóm có cạnh LOAI_SANG (loại ra / chỉ sang nơi khác, vd nhom:1504:ct:2)
//       không có nguyên văn trong gói.
//   (4) SIÊU TẬP: mọi id luật mà gói hiện hành (công tắc TẮT) của nhóm đang mang thì gói đủ cũng mang, trọn nguyên văn
//       (id câu "X#n" tính là có khi nút X có trọn chữ và chứa câu đó). Gói đủ chỉ được thêm chữ, không bớt câu LLM đang đọc.
// Kèm ca ngược: phá tay một gói đúng, phép kiểm phải đỏ. `--truoc` đếm thêm lỗi khi công tắc TẮT (gói hiện hành) để so.
// Tất định, không LLM, không mạng.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chu, nap } = require('../lib/tri-thuc/ghim-toa-do');
const { rutDanChieuCau } = require('../lib/do-thi/dan-chieu');
const LT = require('../lib/tri-thuc/loai-tru');

let hong = 0;
const can = (dk, ten) => { if (dk) console.log(`  ✓ ${ten}`); else { hong += 1; console.log(`  ✗ ${ten}`); } };

const conChau = (() => {
  let con = null;
  return (id) => {
    if (!con) { con = new Map(); for (const k of nap().van.keys()) { if (!/:(cg|cgpn|ct|kq):/.test(k)) continue; const c = k.replace(/:[^:]+$/, ''); if (!con.has(c)) con.set(c, []); con.get(c).push(k); } }
    const ra = []; const di = (x) => { for (const c of con.get(x) || []) { ra.push(c); di(c); } }; di(id); return ra;
  };
})();

/** Mọi cặp (id, chữ) ở các trường mang chữ luật của gói. */
function chuLuat(r) {
  const cap = [];
  for (const l of r.luaChon || []) cap.push([l.id, l.chu]);
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) for (const [id, v] of Object.entries(b.cau || {})) cap.push([id, v]);
  for (const b of r.phaiDoc || []) for (const m of b.muc || []) { if (m.nguyenVan != null) cap.push([m.id, m.nguyenVan]); else if (m.cauDau) cap.push([m.id, m.cauDau]); }
  for (const [id, v] of Object.entries(r.nguonDieuKien || {})) cap.push([id, v]);
  for (const g of r.giaiChong || []) if (g.theo && chu(g.theo) != null) cap.push([g.theo, g.chu]);
  for (const m of r.diemMoHo || []) {
    if (m && m.luat && !Array.isArray(m.luat)) {
      for (const [id, v] of Object.entries(m.luat)) {
        if (typeof v === 'string' && v && v !== '(dòng trong luaChon)' && chu(id) != null) cap.push([id, v]);
      }
    }
  }
  return cap.filter(([, v]) => typeof v === 'string');
}

/** Kiểm một gói bậc 4 (có m) hoặc bậc 6–8 (m=null). Trả { g1: [...], g2: [...], g3: [...] } — mỗi mục một vi phạm. */
export function kiemGoi(r, m = null) {
  const cap = chuLuat(r);
  const du = new Set(cap.filter(([id, v]) => v === chu(id)).map(([id]) => id));
  const coNut = (id) => {
    if (du.has(id)) return true;
    const g = id.split('#')[0];
    return g !== id && du.has(g);
  };
  const g1 = []; const g2 = []; const g3 = [];
  for (const [id, v] of cap) {
    if (v !== chu(id)) g2.push(`${id}: ${v.length} ký tự, kho ${String(chu(id) ?? '').length}${v.endsWith('…') ? ' (đuôi …)' : ''}${v.startsWith('→') ? ' (dạng →)' : ''}`);
    if (/^→\s/.test(v)) g1.push(`${id}: chỉ còn "${v.slice(0, 40)}"`);
    for (const e of rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh) {
      if (e.dang !== 'chu_giai' || chu(e.den) == null) continue;
      const thieu = [e.den, ...conChau(e.den)].filter((x) => chu(x) != null && !coNut(x));
      if (thieu.length) g1.push(`${id} dẫn "${e.trich}" → thiếu ${thieu.slice(0, 3).join(', ')}${thieu.length > 3 ? ` (+${thieu.length - 3})` : ''}`);
    }
  }
  if (m) for (const nut of LT.loaiTruNhom(m)) if (!du.has(nut)) g3.push(nut);
  return { g1, g2, g3 };
}

/** Mọi id luật (có chữ trong kho) mà một gói mang, ở mọi trường chữ luật — kể cả mục phaiDoc chỉ có cauDau. */
function idLuat(r) {
  const o = new Set();
  for (const [id] of chuLuat(r)) if (chu(id) != null) o.add(id);
  for (const b of r.phaiDoc || []) for (const m of b.muc || []) if (chu(m.id) != null) o.add(m.id);
  return o;
}
/** id của gói cũ mà gói đủ KHÔNG mang trọn nguyên văn. Rỗng = gói đủ là siêu tập. */
export function kiemSieuTap(cu, du) {
  const tron = new Set(chuLuat(du).filter(([id, v]) => v === chu(id)).map(([id]) => id));
  const co = (id) => {
    if (tron.has(id)) return true;
    const g = id.split('#')[0];
    return g !== id && tron.has(g) && String(chu(g)).includes(String(chu(id)).trim());
  };
  return [...idLuat(cu)].filter((id) => !co(id));
}

const DS = [...nap().van.keys()].filter((k) => /^bieu:\d{4}$/.test(k)).map((k) => k.slice(5));
const chay = (bat) => {
  if (bat) process.env.HS_GOI_BAC_DU = 'on'; else delete process.env.HS_GOI_BAC_DU;
  const { goiBac } = require('../lib/tri-thuc/goi-bac');
  const dem = { g1: 0, g2: 0, g3: 0, nhom1: 0, nhom2: 0, nhom3: 0 }; const co = []; const vd = {};
  for (const m of DS) {
    const r = goiBac({ ungVien: [m] });
    if (r.loi) { dem.loi = (dem.loi || 0) + 1; continue; }
    co.push(r.kichThuoc);
    const k = kiemGoi(r, m);
    for (const g of ['g1', 'g2', 'g3']) if (k[g].length) { dem[g] += k[g].length; dem[`nhom${g[1]}`] += 1; (vd[g] ||= []).length < 3 && vd[g].push(`${m}: ${k[g][0]}`); }
  }
  co.sort((a, b) => a - b);
  const pv = (p) => co[Math.min(co.length - 1, Math.floor(p * co.length))];
  return { dem, co: { n: co.length, trungVi: pv(0.5), p90: pv(0.9), p99: pv(0.99), lonNhat: co[co.length - 1], tren8k: co.filter((x) => x > 8192).length, tong: co.reduce((a, b) => a + b, 0) }, vd };
};
const in1 = (ten, x) => {
  console.log(`${ten}: ${DS.length} nhóm 4 số`);
  console.log(`  (1) dẫn chiếu thiếu: ${x.dem.nhom1} nhóm, ${x.dem.g1} chỗ · (2) chữ cắt/không nguyên văn: ${x.dem.nhom2} nhóm, ${x.dem.g2} chỗ · (3) thiếu chú giải riêng loại trừ: ${x.dem.nhom3} nhóm, ${x.dem.g3} đoạn`);
  console.log(`  cỡ gói (byte): trung vị ${x.co.trungVi}, p90 ${x.co.p90}, p99 ${x.co.p99}, lớn nhất ${x.co.lonNhat}, trên 8 KB ${x.co.tren8k}/${x.co.n}, tổng ${x.co.tong}`);
  for (const [g, l] of Object.entries(x.vd)) for (const s of l) console.log(`    vd ${g}: ${s}`);
};

console.log('1. Toàn biểu, công tắc BẬT (gói đủ): mọi gói qua ba phép kiểm');
const sau = chay(true);
in1('BẬT', sau);
can(sau.dem.g1 === 0, '(1) không gói nào thiếu chú giải được dẫn chiếu, không còn dạng "→"');
can(sau.dem.g2 === 0, '(2) không chữ luật nào bị cắt / khác nguyên văn');
can(sau.dem.g3 === 0, '(3) không gói nào thiếu đoạn chú giải riêng loại trừ của nhóm');
can(!sau.dem.loi, 'không nhóm nào lỗi dựng gói');

console.log('2. Ca ngược: phá tay gói đúng, phép kiểm phải đỏ');
{
  process.env.HS_GOI_BAC_DU = 'on';
  const { goiBac } = require('../lib/tri-thuc/goi-bac');
  const sao = (r) => JSON.parse(JSON.stringify(r));
  const g1504 = goiBac({ ungVien: ['1504'] }); const g5911 = goiBac({ ungVien: ['5911'] });
  can(Object.values(kiemGoi(g1504, '1504')).every((l) => !l.length) && Object.values(kiemGoi(g5911, '5911')).every((l) => !l.length), 'gói gốc 1504, 5911 sạch');
  let r = sao(g1504); for (const b of r.soatLoaiTru) delete b.cau['nhom:1504:ct:2'];
  can(kiemGoi(r, '1504').g3.includes('nhom:1504:ct:2'), '(3) bỏ nhom:1504:ct:2 (dầu gan cá → Chương 30) → đỏ');
  r = sao(g1504); for (const b of r.soatLoaiTru) if (b.cau['chuong:15:cg:1:c']) b.cau['chuong:15:cg:1:c'] = b.cau['chuong:15:cg:1:c'].slice(0, 60) + '…';
  can(kiemGoi(r, '1504').g2.some((s) => s.startsWith('chuong:15:cg:1:c')), '(2) cắt chuong:15:cg:1:c còn 60 ký tự + "…" → đỏ');
  r = sao(g5911); for (const b of r.chuGiaiDanChieu || []) delete b.cau['chuong:59:cg:8:a:iii'];
  can(kiemGoi(r, '5911').g1.some((s) => s.includes('chuong:59:cg:8:a:iii')), '(1) bỏ chuong:59:cg:8:a:iii khỏi Chú giải 8 mà lời nhóm 59.11 dẫn → đỏ');
  r = sao(g5911); r.chuGiaiDanChieu = [];
  can(kiemGoi(r, '5911').g1.some((s) => s.startsWith('bieu:5911')), '(1) bỏ cả Chú giải 8 Chương 59 → đỏ ở chính lời nhóm');
  r = sao(g5911); for (const b of r.soatLoaiTru) if (b.cau['phan:XI:cg:1:b']) b.cau['phan:XI:cg:1:b'] = '→ 05.01, 67.03, 67.04';
  const k = kiemGoi(r, '5911');
  can(k.g1.some((s) => s.startsWith('phan:XI:cg:1:b')) && k.g2.some((s) => s.startsWith('phan:XI:cg:1:b')), '(1)+(2) câu loại trừ chỉ còn "→ 05.01, 67.03, 67.04" → đỏ');
}

console.log('4. Siêu tập: gói đủ mang mọi id luật của gói hiện hành, trọn nguyên văn');
{
  const { goiBac } = require('../lib/tri-thuc/goi-bac');
  let nhom = 0; let id = 0; const vd = []; const loai = {};
  for (const m of DS) {
    delete process.env.HS_GOI_BAC_DU; const cu = goiBac({ ungVien: [m] });
    process.env.HS_GOI_BAC_DU = 'on'; const du = goiBac({ ungVien: [m] });
    if (cu.loi || du.loi) continue;
    const mat = kiemSieuTap(cu, du);
    if (!mat.length) continue;
    nhom += 1; id += mat.length;
    for (const x of mat) { const k = x.split(':').slice(0, 1)[0] + (x.includes(':ct:') ? ':ct' : x.includes(':cg') ? ':cg' : ''); loai[k] = (loai[k] || 0) + 1; }
    if (vd.length < 5) vd.push(`${m}: ${mat.slice(0, 4).join(', ')}${mat.length > 4 ? ` (+${mat.length - 4})` : ''}`);
  }
  console.log(`  rơi khỏi gói đủ: ${nhom}/${DS.length} nhóm, ${id} id ${JSON.stringify(loai)}`);
  for (const s of vd) console.log(`    vd: ${s}`);
  can(id === 0, '(4) gói đủ của mọi nhóm là siêu tập (theo id, trọn nguyên văn) của gói hiện hành');
  // ca ngược: bỏ một mục chú giải riêng của nhóm, và bỏ nút cha của một câu "#n" → phải đỏ
  const sao = (r) => JSON.parse(JSON.stringify(r));
  delete process.env.HS_GOI_BAC_DU; const cu1212 = goiBac({ ungVien: ['1212'] });
  process.env.HS_GOI_BAC_DU = 'on'; const du1212 = goiBac({ ungVien: ['1212'] });
  let r = sao(du1212);
  for (const b of r.phaiDoc || []) b.muc = (b.muc || []).filter((x) => x.id !== 'nhom:1212:ct:14');
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) delete b.cau['nhom:1212:ct:14'];
  can(idLuat(cu1212).has('nhom:1212:ct:14') && kiemSieuTap(cu1212, r).includes('nhom:1212:ct:14'), '(4) bỏ nhom:1212:ct:14 (bột mầm minh quyết) khỏi gói đủ → đỏ');
  const cau = [...idLuat(cu1212)].find((x) => x.includes('#'));
  r = sao(du1212); const g = cau && cau.split('#')[0];
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) delete b.cau[g];
  can(!!cau && kiemSieuTap(cu1212, r).includes(cau), `(4) bỏ nút ${g} chứa câu ${cau} → đỏ`);
  r = sao(du1212); let cat = 0; const ID = 'nhom:1212:ct:14';
  for (const b of r.phaiDoc || []) for (const x of b.muc || []) if (x.id === ID && x.nguyenVan) { x.nguyenVan = x.nguyenVan.slice(0, 50) + '…'; cat += 1; }
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) if (b.cau[ID]) { b.cau[ID] = b.cau[ID].slice(0, 50) + '…'; cat += 1; }
  can(cat > 0 && kiemSieuTap(cu1212, r).includes(ID), `(4) cắt chữ ${ID} còn 50 ký tự (${cat} chỗ) → đỏ`);
}

console.log('5. Bậc 6–8 (goiBac nut, gồm cả nút :tdN): cứu trọn điều kiện anh em và điểm mơ hồ, nguyên văn khép kín, siêu tập');
{
  const fs = require('node:fs');
  const path = require('node:path');
  const { goiBac } = require('../lib/tri-thuc/goi-bac');
  const { hoSoNut } = require('../lib/tri-thuc/ho-so-doc');
  const bieu = fs.readFileSync(path.join(process.cwd(), 'data/luat-goc/bieu.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const conMap = new Map();
  for (const o of bieu) {
    if (!o.cha) continue;
    if (!conMap.has(o.cha)) conMap.set(o.cha, []);
    conMap.get(o.cha).push(o.id);
  }
  const tatCaCha = bieu.filter((o) => conMap.has(o.id) && !/^bieu:\d{2}$/.test(o.id));
  const quetHet = process.argv.includes('--toan-bieu-nut');
  const dsNut = quetHet
    ? tatCaCha
    : tatCaCha.filter((p) => {
      if (/:td\d+/.test(p.id)) return true;
      const hs = hoSoNut(p.id, conMap.get(p.id) || []);
      let dkCnt = 0;
      for (const arr of hs.dieuKien.values()) dkCnt += arr.length;
      return dkCnt >= 7 || hs.moHo.length >= 3;
    });

  let offDkSo01_97 = 0; let offNutSo01_97 = 0;
  let offDkSo = 0; let offNutSo = 0; let offDkTong = 0; let offNutTong = 0; let offMh = 0;
  let onDk = 0; let onMh = 0; let onLoi = 0; let onG1 = 0; let onG2 = 0; let onSt = 0;
  const vd = [];
  for (const p of dsNut) {
    delete process.env.HS_GOI_BAC_DU;
    const cu = goiBac({ nut: p.id });
    if (cu.dieuKienConLai) {
      offDkTong += cu.dieuKienConLai; offNutTong += 1;
      if (!/:td\d+/.test(p.id)) {
        offDkSo += cu.dieuKienConLai; offNutSo += 1;
        if (!p.id.startsWith('bieu:98')) { offDkSo01_97 += cu.dieuKienConLai; offNutSo01_97 += 1; }
      }
    }
    if (cu.diemMoHoConLai) offMh += cu.diemMoHoConLai.length;

    process.env.HS_GOI_BAC_DU = 'on';
    const du = goiBac({ nut: p.id });
    if (du.loi) { onLoi += 1; continue; }
    if (du.dieuKienConLai) onDk += du.dieuKienConLai;
    if (du.diemMoHoConLai) onMh += du.diemMoHoConLai.length;
    const k = kiemGoi(du, null);
    if (k.g1.length) { onG1 += k.g1.length; if (vd.length < 3) vd.push(`g1 ${p.id}: ${k.g1[0]}`); }
    if (k.g2.length) { onG2 += k.g2.length; if (vd.length < 3) vd.push(`g2 ${p.id}: ${k.g2[0]}`); }
    const mat = kiemSieuTap(cu, du);
    if (mat.length) { onSt += mat.length; if (vd.length < 3) vd.push(`st ${p.id}: ${mat[0]}`); }
  }
  delete process.env.HS_GOI_BAC_DU;
  console.log(`  bậc 6–8 (${dsNut.length}/${tatCaCha.length} nút cha): tắt rơi ${offDkSo} điều kiện trên ${offNutSo} nút số (${offDkTong} trên ${offNutTong} nút gồm :tdN) + ${offMh} điểm mơ hồ → bật còn ${onDk} điều kiện, ${onMh} điểm mơ hồ, g1=${onG1}, g2=${onG2}, st=${onSt}`);
  for (const s of vd) console.log(`    vd: ${s}`);
  can(offDkSo01_97 === 499 && offNutSo01_97 === 51 && offDkSo === 535 && offNutSo === 53 && offMh === 3,
    `đối chứng tắt bậc 6–8: toàn biểu 535/53/3 (Ch.01–97: 499/51, Chương 98 #2727: +36 trên bieu:9818, bieu:9834) (${offDkSo}/${offNutSo}/${offMh}, Ch.01–97: ${offDkSo01_97}/${offNutSo01_97})`);
  can(onLoi === 0 && onDk === 0 && onMh === 0, `bậc 6–8 gói đủ: 0 lỗi dựng gói, 0 điều kiện anh em bị cắt (535 → 0, trong đó Ch.01–97 499 → 0, gồm :tdN ${offDkTong} → 0), 0 điểm mơ hồ bị cắt`);
  can(onG1 === 0 && onG2 === 0 && onSt === 0, 'bậc 6–8 gói đủ: 0 dẫn chiếu thiếu (gồm giaiChong và diemMoHo), 0 chữ cắt, 0 id rơi so với gói tắt');

  // Ca ngược bậc 6–8: cắt nguonDieuKien, xoá chuGiaiDanChieu từ giaiChong & diemMoHo, xoá hồ sơ → phải đỏ
  const sao = (r) => JSON.parse(JSON.stringify(r));
  const du8413 = goiBac({ nut: '8413', du: true });
  const cu8413 = goiBac({ nut: '8413', du: false });
  let r = sao(du8413);
  const idNg = Object.keys(r.nguonDieuKien || {})[0];
  if (idNg) r.nguonDieuKien[idNg] = r.nguonDieuKien[idNg].slice(0, 20) + '…';
  can(!!idNg && kiemGoi(r, null).g2.some((s) => s.startsWith(idNg)), `(5 ngược) cắt nguonDieuKien ${idNg} bậc 6–8 → đỏ g2`);
  r = sao(du8413);
  r.chuGiaiDanChieu = [];
  can(kiemGoi(r, null).g1.some((s) => s.includes('phan:XVI:cg:3')), '(5 ngược) bỏ chuGiaiDanChieu phan:XVI:cg:3 dẫn từ giaiChong 8413 → đỏ g1');
  const du2008 = goiBac({ nut: '2008', du: true });
  r = sao(du2008);
  r.chuGiaiDanChieu = [];
  can(kiemGoi(du2008, null).g1.length === 0 && kiemGoi(r, null).g1.some((s) => s.includes('chuong:20:cg:1:a')), '(5 ngược) bỏ chuGiaiDanChieu chuong:20:cg:1:a dẫn từ diemMoHo 2008 → đỏ g1');
  r = sao(du8413);
  delete r.nguonDieuKien;
  r.giaiChong = [];
  for (const b of r.phaiDoc || []) b.muc = [];
  can(kiemSieuTap(cu8413, r).length > 0, '(5 ngược) xoá giaiChong/nguonDieuKien/phaiDoc của gói đủ 8413 → đỏ siêu tập');
}

console.log('6. Tối ưu bộ đệm goiBac: bất biến SHA-256 lạnh vs ấm đa bậc, không đột biến luaChon/phanBiet và tốc độ ấm');
{
  const crypto = require('node:crypto');
  const { performance } = require('node:perf_hooks');
  const { goiBac, datLaiGoiBac } = require('../lib/tri-thuc/goi-bac');
  const sha256 = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');

  can(typeof datLaiGoiBac === 'function', '(6) goi-bac xuất hàm datLaiGoiBac()');

  const Q_CAM = 'Nắp bảo vệ camera của máy gắn chip SMT, bằng plastic, 10x7cm';
  const Q_MONG = 'móng tay nhân tạo';
  const Q_VAN = 'Van điện từ 6V';
  const Q_MBA = 'Máy biến áp';
  const CA_DA_BAC = [
    { ten: 'b4-don-3926-off', args: { ungVien: ['3926'], q: Q_CAM, du: false } },
    { ten: 'b4-don-3926-on', args: { ungVien: ['3926'], q: Q_CAM, du: true } },
    { ten: 'b4-don-1504-on', args: { ungVien: ['1504'], du: true } },
    { ten: 'b4-don-5911-on', args: { ungVien: ['5911'], du: true } },
    { ten: 'b4-5phan-off', args: { ungVien: ['3926', '8479', '4016', '9403', '7326'], q: Q_CAM, du: false } },
    { ten: 'b4-5phan-on', args: { ungVien: ['3926', '8479', '4016', '9403', '7326'], q: Q_CAM, du: true } },
    { ten: 'b4-5nhom-pb-off', args: { ungVien: ['4202', '3403', '8419', '8479', '3926'], q: Q_CAM, du: false } },
    { ten: 'b4-5nhom-pb-on', args: { ungVien: ['4202', '3403', '8419', '8479', '3926'], q: Q_CAM, du: true } },
    { ten: 'b4-doi-3926-3304-off', args: { ungVien: ['3926', '3304'], q: Q_MONG, du: false } },
    { ten: 'b4-doi-3926-3304-on', args: { ungVien: ['3926', '3304'], q: Q_MONG, du: true } },
    { ten: 'b6-8413-off', args: { nut: '8413', q: 'bơm nước ly tâm', du: false } },
    { ten: 'b6-8413-on', args: { nut: '8413', q: 'bơm nước ly tâm', du: true } },
    { ten: 'b6-8504-off', args: { nut: '8504', q: Q_MBA, du: false } },
    { ten: 'b6-8504-on', args: { nut: '8504', q: Q_MBA, du: true } },
    { ten: 'td-848180td6-off', args: { nut: '848180:td6', q: Q_VAN, du: false } },
    { ten: 'td-848180td6-on', args: { nut: '848180:td6', q: Q_VAN, du: true } },
    { ten: 'td-848180td6td6-on', args: { nut: '848180:td6:td6', q: Q_VAN, du: true } },
    { ten: 'b8-3926909-off', args: { nut: '3926909', q: Q_MONG, du: false } },
    { ten: 'b8-3926909-on', args: { nut: '3926909', q: Q_MONG, du: true } },
    { ten: 'la-39269099-on', args: { nut: '39269099', q: Q_MONG, du: true } },
  ];

  const ltCu = process.env.HS_GOI_BAC_LIEN_TUONG;
  const duCu = process.env.HS_GOI_BAC_DU;
  try {
    delete process.env.HS_GOI_BAC_DU;
    for (const lt of ['0', '1']) {
      process.env.HS_GOI_BAC_LIEN_TUONG = lt;
      datLaiGoiBac();
      const lanh = CA_DA_BAC.map((c) => sha256(goiBac(c.args)));
      const am = CA_DA_BAC.map((c) => sha256(goiBac(c.args)));
      const lech = CA_DA_BAC.filter((_, i) => lanh[i] !== am[i]).map((c) => c.ten);
      can(lech.length === 0, `(6) SHA-256 lạnh vs ấm khớp tuyệt đối trên ${CA_DA_BAC.length} ca đa bậc (HS_GOI_BAC_LIEN_TUONG=${lt})${lech.length ? `: lệch ${lech.join(', ')}` : ''}`);
    }

    // Không đột biến luaChon / phanBiet giữa goiCu và du:true trên cụm 5 nhóm đa Phần vượt trần
    process.env.HS_GOI_BAC_LIEN_TUONG = '0';
    for (const dsNhom of [['4202', '3403', '8419', '8479', '3926'], ['3926', '8479', '4016', '9403', '7326']]) {
      const rOff = goiBac({ ungVien: dsNhom, q: Q_CAM, du: false });
      const rOn = goiBac({ ungVien: dsNhom, q: Q_CAM, du: true });
      const pbOff = (rOff.phanBiet || []).length;
      const pbOn = (rOn.phanBiet || []).length;
      const duNguyenVan = (rOn.luaChon || []).length === dsNhom.length
        && rOn.luaChon.every((l) => l.chu === chu(l.id));
      can(rOff.phanBietConLai > 0 && pbOn > pbOff && !rOn.phanBietConLai && duNguyenVan,
        `(6) không đột biến luaChon/phanBiet giữa goiCu và du:true (${dsNhom.join(',')}: pb off=${pbOff} conLai=${rOff.phanBietConLai}, on=${pbOn})`);
    }

    // Kiểm trần FIFO 64 của bộ đệm lienQuan không làm sai lệch sau khi xả khóa cũ
    datLaiGoiBac();
    const hGoc0 = sha256(goiBac({ ungVien: ['3926', '3304'], q: Q_MONG, du: false }));
    for (let i = 1; i <= 70; i += 1) goiBac({ ungVien: ['3926'], q: `fifo${i}`, du: false });
    const hSauFifo = sha256(goiBac({ ungVien: ['3926', '3304'], q: Q_MONG, du: false }));
    can(hGoc0 === hSauFifo, '(6) bộ đệm lienQuan xoay vòng quá trần FIFO 64 vẫn giữ nguyên SHA-256');

    // Tốc độ ấm: 16 lượt goiBac({ ungVien: [m], q, du: true }) sau làm ấm < 150 ms
    const DS_TOC_DO = ['3926', '3304', '8413', '8471', '8479', '8481', '8517', '6204', '1504', '5911', '1212', '2008', '3825', '9018', '7326', '9403'];
    for (const m of DS_TOC_DO) goiBac({ ungVien: [m], q: Q_CAM, du: true });
    const t0 = performance.now();
    for (const m of DS_TOC_DO) goiBac({ ungVien: [m], q: Q_CAM, du: true });
    const msAm = performance.now() - t0;
    can(msAm < 150, `(6) tốc độ ấm 16 lượt goiBac({ ungVien: [m], q, du: true }) = ${msAm.toFixed(1)} ms (< 150 ms)`);
  } finally {
    if (ltCu === undefined) delete process.env.HS_GOI_BAC_LIEN_TUONG; else process.env.HS_GOI_BAC_LIEN_TUONG = ltCu;
    if (duCu === undefined) delete process.env.HS_GOI_BAC_DU; else process.env.HS_GOI_BAC_DU = duCu;
  }
}

if (process.argv.includes('--truoc')) {
  console.log('3. Để so: công tắc TẮT (gói hiện hành)');
  in1('TẮT', chay(false));
}
console.log(hong ? `\n✗ ${hong} phép kiểm đỏ` : '\n✓ gói đủ qua cổng');
process.exit(hong ? 1 : 0);
