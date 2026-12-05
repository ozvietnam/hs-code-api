// scripts/test-goi-bac-du.mjs — Cổng máy cho gói đủ bậc 4 (HS_GOI_BAC_DU, Quy tắc 1, ADR-0004): chạm một nút kéo ra hết câu phải đọc.
// Chạy goiBac({ ungVien: [m] }) cho MỌI nhóm 4 số trong Biểu, đỏ khi một gói phạm một trong ba lỗi:
//   (1) DẪN CHIẾU: chữ luật trong gói nhắc "Chú giải N …" (rút bằng rutDanChieuCau, như đồ thị dẫn chiếu) mà chú giải đó và các
//       mục con của nó không có nguyên văn trong gói; hoặc câu chỉ còn dạng "→ xx.xx" (mất chữ).
//   (2) CẮT: chữ luật trong gói không trùng nguyên văn kho (đuôi "…", dạng "→", mảnh câu đầu thay cho cả đoạn).
//   (3) CHÚ GIẢI RIÊNG: đoạn chú giải chi tiết của chính nhóm có cạnh LOAI_SANG (loại ra / chỉ sang nơi khác, vd nhom:1504:ct:2)
//       không có nguyên văn trong gói.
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
  return cap.filter(([, v]) => typeof v === 'string');
}

/** Kiểm một gói bậc 4 của nhóm m. Trả { g1: [...], g2: [...], g3: [...] } — mỗi mục một vi phạm. */
export function kiemGoi(r, m) {
  const cap = chuLuat(r);
  const du = new Set(cap.filter(([id, v]) => v === chu(id)).map(([id]) => id));
  const g1 = []; const g2 = []; const g3 = [];
  for (const [id, v] of cap) {
    if (v !== chu(id)) g2.push(`${id}: ${v.length} ký tự, kho ${String(chu(id) ?? '').length}${v.endsWith('…') ? ' (đuôi …)' : ''}${v.startsWith('→') ? ' (dạng →)' : ''}`);
    if (/^→\s/.test(v)) g1.push(`${id}: chỉ còn "${v.slice(0, 40)}"`);
    for (const e of rutDanChieuCau(v, { id, nutId: LT.nutCua(id) }).canh) {
      if (e.dang !== 'chu_giai' || chu(e.den) == null) continue;
      const thieu = [e.den, ...conChau(e.den)].filter((x) => chu(x) != null && !du.has(x));
      if (thieu.length) g1.push(`${id} dẫn "${e.trich}" → thiếu ${thieu.slice(0, 3).join(', ')}${thieu.length > 3 ? ` (+${thieu.length - 3})` : ''}`);
    }
  }
  for (const nut of LT.loaiTruNhom(m)) if (!du.has(nut)) g3.push(nut);
  return { g1, g2, g3 };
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

if (process.argv.includes('--truoc')) {
  console.log('3. Để so: công tắc TẮT (gói hiện hành)');
  in1('TẮT', chay(false));
}
console.log(hong ? `\n✗ ${hong} phép kiểm đỏ` : '\n✓ gói đủ qua cổng');
process.exit(hong ? 1 : 0);
