import './test-isolate-data.mjs';
/**
 * scripts/test-pheu-5-dao-noi-chuoi.mjs — #3122 (ADR-0022): chỗ cắm phễu ngoài ở hopNhatUngVien4So, bộ lọc bản ghi khi đóng gói
 * 5 Đạo, và nguồn phễu 5 Đạo chạy cục bộ. Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { hopNhatUngVien4So, datNguonPheuNgoai } = require('../lib/tri-thuc/hop-nhat-ung-vien.js');
const cf = require('../lib/cloudflare/nam-dao-cf.js');

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) { passed += 1; console.log(`PASS ${ten}`); } else { failed += 1; console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`); }
}

// 1. Cắm nguồn giả: giữ thứ tự, bỏ trùng và mã không phải 4 số, cắt theo gioiHanNhom, gắn kênh PHEU_NGOAI và tên nhóm từ biểu.
let soLanGoi = 0;
datNguonPheuNgoai(async ({ truyVan, gioiHanNhom }) => {
  soLanGoi += 1;
  return truyVan.includes('rỗng') ? [] : ['8471', '8473', '8471', 'abc', '847', '8517', '6404'].slice(0, gioiHanNhom + 3);
});
try {
  const kq = await hopNhatUngVien4So({ truyVan: 'máy tính xách tay', gioiHanNhom: 3 });
  const ma = kq.ungVien4So.map((x) => x.ma4);
  check('1a. thứ tự, bỏ trùng, bỏ mã hỏng, cắt theo gioiHanNhom', JSON.stringify(ma) === JSON.stringify(['8471', '8473', '8517']), JSON.stringify(ma));
  check('1b. kênh PHEU_NGOAI, có tên nhóm từ biểu', kq.kenhDaChay.join() === 'PHEU_NGOAI' && typeof kq.ungVien4So[0].tenNhom === 'string' && kq.ungVien4So[0].tenNhom.length > 0, JSON.stringify(kq.ungVien4So[0]));
  check('1c. hạng giảm dần theo thứ tự nguồn', kq.ungVien4So[0].diemUuTien > kq.ungVien4So[1].diemUuTien && kq.ungVien4So[0].hangTotNhat === 1);
  const rong = await hopNhatUngVien4So({ truyVan: 'hàng rỗng', gioiHanNhom: 18 });
  check('1d. nguồn trả rỗng thì không ứng viên (không lùi về phễu nhà)', rong.ungVien4So.length === 0 && rong.kenhDaChay.join() === 'PHEU_NGOAI');
  const truoc = soLanGoi;
  const dung = await hopNhatUngVien4So({ truyVan: 'máy tính', ketQuaCongB0: { tranBacChoPhep: 0 } });
  check('1e. Bước 0 cấm tìm ứng viên thì dừng trước, không gọi nguồn', dung.dungTaiBuoc0 === true && soLanGoi === truoc);
} finally {
  datNguonPheuNgoai(null);
}

// 2. Gỡ nguồn: về lại 7 kênh ở nhà.
const nha = await hopNhatUngVien4So({ truyVan: 'giày thể thao đế cao su mũ vải', gioiHanNhom: 5 });
check('2. gỡ nguồn thì chạy phễu nhà như cũ', !nha.kenhDaChay.includes('PHEU_NGOAI') && nha.ungVien4So.length > 0, JSON.stringify(nha.kenhDaChay));

// 3. Bộ lọc bản ghi khi đóng gói: không lọc = như cũ; lọc thì bỏ đúng loại bản ghi.
const dsChuong = ['02', '64'];
const d2Du = cf.xayChiMucNguocDao2({ dsChuong });
const d2Loc = cf.xayChiMucNguocDao2({ dsChuong, locBanGhi: ({ loai }) => loai !== 'tien-le' && loai !== 'thong-bao' });
check('3a. Đạo 2 lọc tiền lệ và thông báo thì ít bản ghi hơn', d2Loc.soBanGhi < d2Du.soBanGhi, `${d2Loc.soBanGhi} / ${d2Du.soBanGhi}`);
const d2KhongLoc = cf.xayChiMucNguocDao2({ dsChuong, locBanGhi: () => true });
check('3b. Đạo 2 bộ lọc giữ hết thì bằng không lọc', d2KhongLoc.soBanGhi === d2Du.soBanGhi && d2KhongLoc.soKhoa === d2Du.soKhoa);
const d1Du = cf.xayDuLieuDao1({});
const d1Loc = cf.xayDuLieuDao1({ locBanGhi: ({ loai }) => loai !== 'de-nham' });
const demNguon = (d, n) => d.mucTra.filter((m) => m.nguon === n).length;
check('3c. Đạo 1 lọc cặp dễ nhầm thì hết mục de_nham, giữ mục thuong_mai', demNguon(d1Du, 'de_nham') > 0 && demNguon(d1Loc, 'de_nham') === 0 && demNguon(d1Loc, 'thuong_mai') === demNguon(d1Du, 'thuong_mai'),
  `${demNguon(d1Du, 'de_nham')} ${demNguon(d1Loc, 'de_nham')} ${demNguon(d1Du, 'thuong_mai')} ${demNguon(d1Loc, 'thuong_mai')}`);

// 4. Nguồn phễu 5 Đạo cục bộ: trả mã 4 số, đếm lượt và lượt rỗng, nhớ theo câu.
const src = cf.taoNguonPheu5DaoCucBo({ dsChuong: ['64'] });
const ds = await src.nguon({ truyVan: 'giày thể thao đế cao su mũ vải' });
check('4a. câu có nghĩa trả mã 4 số chương 64', ds.length > 0 && ds.every((m) => /^\d{4}$/.test(m)) && ds.includes('6404'), JSON.stringify(ds));
await src.nguon({ truyVan: 'giày thể thao đế cao su mũ vải' });
const rong4 = await src.nguon({ truyVan: '25kg' });
check('4b. câu vô nghĩa trả rỗng; đếm lượt và lượt rỗng', rong4.length === 0 && src.thongKe.soLuot === 3 && src.thongKe.soLuotRong === 1, JSON.stringify(src.thongKe));
check('4c. có bundleSha', typeof src.bundleSha === 'string' && src.bundleSha.length >= 12);

// 5. Nguồn chữ luật từ gói Đạo 4 (#3122): khớp chu() ở nhà cho mọi nút, mọi câu và mọi tên tiếng Anh của chương 64.
const gt = require('../lib/tri-thuc/ghim-toa-do.js');
const path = require('node:path');
const thuMucLuat = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'luat-goc');
const goi64 = cf.dongGoi5DaoCloudflare({ dsChuong: ['64'], ngayThamChieu: '2026-12-09' });
const nguonChu = cf.taoNguonChuTuGoiDao4(goi64.boNho.dao4);
const dsId = [
  ...[...goi64.boNho.dao3.van.keys()].filter((k) => /^bieu:64/.test(k)),
  ...goi64.boNho.dao3.cauLuat.filter((c) => /^bieu:64/.test(c.nut)).map((c) => c.id),
  ...[...goi64.boNho.dao3.van.keys()].filter((k) => /^bieu:64\d{2,6}$/.test(k)).map((k) => `en:${k.slice(5)}`),
];
let soLech = 0; let soThieu = 0; const mau = [];
for (const id of dsId) {
  const nha = gt.chu(id, thuMucLuat);
  const v = nguonChu(id);
  if (nha != null && v == null) { soThieu += 1; if (mau.length < 3) mau.push(id); } else if (v !== nha) { soLech += 1; if (mau.length < 3) mau.push(id); }
}
check('5a. gói Đạo 4 trả đúng chu() cho nút, câu và tên tiếng Anh chương 64', dsId.length > 100 && soLech === 0 && soThieu === 0,
  JSON.stringify({ n: dsId.length, soLech, soThieu, mau }));
check('5b. có đủ ba loại id trong mẫu', dsId.some((x) => x.includes('#')) && dsId.some((x) => x.startsWith('en:')) && dsId.some((x) => /^bieu:\d+$/.test(x)));
check('5c. id không có trong gói trả null', nguonChu('bieu:0101') === null && nguonChu('bieu:6404#9999') === null);

// 6. Chỗ cắm chu(): nguồn cắm thắng khi không truyền thuMuc; truyền thuMuc thì vẫn đọc kho; gỡ thì về như cũ.
const truocCam = gt.chu('bieu:6404');
gt.datNguonChu((id) => (id === 'bieu:6404' ? 'CHU_GIA' : null));
try {
  check('6a. nguồn cắm trả lời chu(id)', gt.chu('bieu:6404') === 'CHU_GIA' && gt.chu('bieu:6403') === null);
  check('6b. chu(id, thuMuc) bỏ qua nguồn cắm', gt.chu('bieu:6404', thuMucLuat) === truocCam);
} finally {
  gt.datNguonChu(null);
}
check('6c. gỡ nguồn thì về như cũ', gt.chu('bieu:6404') === truocCam && typeof truocCam === 'string');

console.log(`test-pheu-5-dao-noi-chuoi: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
