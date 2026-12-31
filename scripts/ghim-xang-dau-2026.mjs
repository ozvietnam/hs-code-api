/**
 * Ghim dữ liệu thuế xăng dầu ở trạng thái cuối năm 2026 cho các bài thử về mốc 31/12/2026: chúng kiểm CƠ CHẾ hết hạn, không kiểm văn bản nào đang gia hạn.
 * Bỏ trong bộ nhớ mọi khoảng bắt đầu sau ngày ấy; tệp dữ liệu không đổi. Dữ liệu thật từ 2027 do scripts/test-xang-dau-gia-han-2027.mjs kiểm.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cat = (ds) => ds.splice(0, ds.length, ...ds.filter((k) => k.from <= '2026-12-31'));
for (const n of Object.values(require('../lib/thue-tam-thoi.js').loadData().nhom)) cat(n.khoang);
for (const g of Object.values(require('../lib/thue-bvmt.js').loadBvmtData().groups)) if (g.periods) cat(g.periods);
