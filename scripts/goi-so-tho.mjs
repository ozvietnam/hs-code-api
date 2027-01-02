/**
 * Dòng bảng mã của data/plhq-hs-index.json, đọc thẳng tệp chứ không qua lib/plhq-registry. Bài thử toàn biểu lấy kỳ vọng ở đây thay cho con số ghi cứng: gói sổ thêm văn bản thì kỳ vọng đổi theo,
 * còn mã làm rơi dòng, nhận nhầm dòng, chặn quá điều bảng ghi thì vẫn đỏ. Chỉ mượn lib một việc: hôm nay dòng ấy đã thôi áp dụng cho mã chưa, vì ngày hết hiệu lực, dòng hết hạn mà sổ chưa có văn bản thay (giuDongHetHan) có luật riêng.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { hsListings } = require('../lib/plhq-registry');
const { giuDongHetHan } = require('../lib/policy-levels');
const { taxData } = require('../lib/data');

const theoTienTo = new Map();
for (const d of JSON.parse(readFileSync(new URL('../data/plhq-hs-index.json', import.meta.url), 'utf8')).documents) {
  if (!['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(d.tinhTrang)) continue;
  for (const r of d.rows || []) if (r.hs) theoTienTo.set(r.hs, [...(theoTienTo.get(r.hs) || []), { soHieu: d.soHieu, ...r }]);
}

/** Dòng ghi đúng mã 8 số; `caNhom` thì cả dòng ghi theo nhóm 4, 6 số. */
export function dongGoi(hs, loaiTacDong, { caNhom = false } = {}) {
  const ds = (caNhom ? [8, 6, 4] : [8]).flatMap((n) => theoTienTo.get(hs.slice(0, n)) || []).filter((r) => r.loaiTacDong === loaiTacDong);
  if (!ds.length) return ds;
  const doc = hsListings(hs); const giu = giuDongHetHan(doc, taxData[hs]?.cs);
  const con = new Set(giu.filter((l) => l.active !== false || l.hetHanChuaThay).map((l) => l.soHieu)); const thoi = new Set(doc.map((l) => l.soHieu).filter((x) => !con.has(x)));
  return ds.filter((r) => !thoi.has(r.soHieu));
}

/** Dòng ghi đúng mã 8 số ở tệp, không hỏi lib điều gì: dùng cho các mã đã biết là phải chặn. */
export const dongTep = (hs, loaiTacDong) => (theoTienTo.get(hs) || []).filter((r) => r.loaiTacDong === loaiTacDong);

/** Bảng ghi lệnh cấm chỉ cho một phần hàng của mã: "Chỉ cấm khi…", hàng đã qua sử dụng, chỉ tạm nhập tái xuất, chỉ cấm xuất. */
export const chiCamMotPhan = (r) => /(?:^|[;.:]\s*)chỉ\s+(?:áp\s+dụng|cấm)|qua\s+sử\s+dụng|tạm\s+ngừng|tạm\s+nhập|(?:^|[;.]\s*)cấm\s+xuất(?!.*cấm\s+nhập)/iu.test(r.dieuKien || '');
