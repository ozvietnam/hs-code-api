// scripts/luat-goc/thong-bao-doc.mjs — đọc data/precedents.json thành từng dòng có vị trí, số, ký hiệu, năm, mã lúc ban hành. Tất định, không mạng, không AI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOC = fileURLToPath(new URL('../..', import.meta.url));
export const doc = (p) => JSON.parse(fs.readFileSync(path.join(GOC, p), 'utf8'));
export const chat = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const gon = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
/** Chỗ kho cũ nối "tên khai báo" với "tên theo cấu tạo": " — " (luatvietnam), " - " / " | " (tracuuhs), và nhãn "TM:" / "Tên gọi:". Chỉ dùng để so, không sửa chữ. */
export const tach = (s) => gon(s).split(/\s[—|]\s|\s-(?:\s|$)|^-\s/).map((x) => x.replace(/^(?:TM|Tên gọi)\s*:\s*/, '').replace(/^-\s*/, '')).filter((x) => chat(x).length > 3);
/** Câu không phải chữ thông báo mà kho cũ gắn thêm vào cuối phần kết luận (câu dẫn nối mã mới; câu "Đính chính tại Thông báo…"). */
export const boDanNoi = (s) => String(s || '').replace(/\s*Dẫn nối \d{8} → \d{8}[\s\S]*$/, '').replace(/\s*Đính chính tại Thông báo \d+\/TB[\s\S]*$/, '');

/** Câu thay thế không có trong toàn văn thu được: chép tay từ trang công bố (đọc qua công cụ đọc web, chưa đối chiếu bản PDF gốc). Cùng khuôn THAY_THE của thong-bao-du-lieu-bang-chung.mjs, thêm `url`. */
export const THAY_THE_TAY = [
  { moi: '2499/TB-TCHQ', namMoi: 2020, ngayMoi: '2020-04-20', cu: '6025/TB-TCHQ', ngayCu: '2018-10-15', trich: 'Thông báo này thay thế thông báo 6025/TB-TCHQ ngày 15/10/2018 của Tổng cục hải quan', url: 'https://luatvietnam.vn/xuat-nhap-khau/thong-bao-2499-tb-tchq-2020-ket-qua-phan-loai-hang-hoa-xknk-la-giay-loc-wtf195g-292781-d6.html' },
  { moi: '19758/TB-CHQ', namMoi: 2025, ngayMoi: '2025-08-15', cu: '18172/TB-CHQ', ngayCu: '2025-08-07', trich: 'Thông báo này thay thế Thông báo số 18172/TB-CHQ ngày 07/8/2025', url: 'https://luatvietnam.vn/xuat-nhap-khau/thong-bao-19758-tb-chq-cua-cuc-hai-quan-ve-sua-doi-thay-the-thong-bao-ket-qua-xac-dinh-truoc-ma-so-408890-d6.html' },
  { moi: '23956/TB-CHQ', namMoi: 2025, ngayMoi: '2025-09-12', cu: '4967/TB-TCHQ', ngayCu: '2024-10-14', trich: 'Điểm 3 Thông báo 23956/TB-CHQ ngày 12-09-2025 (thay thế Thông báo 4967/TB-TCHQ ngày 14-10-2024; xác định lại mã số hàng hóa)', url: 'https://www.customs.gov.vn/index.jsp?pageId=3&id=101318&cid=1294' },
];

/** @returns {Array} mọi bản ghi của precedents.json theo đúng thứ tự trong tệp */
export function docDong() {
  const kho = doc('data/precedents.json'); const ds = [];
  for (const [khoa, mang] of Object.entries(kho)) mang.forEach((r, i) => {
    const nuocNgoai = Boolean(r.country);
    const soDay = r.tbTchqNumber || r.source?.reference || null; const ngay = r.issuedDate || r.source?.issuedDate || null;
    const url = r.sourceUrl || r.source?.url || null;
    let nam = r.year || (ngay ? Number(ngay.slice(0, 4)) : null); let namTu = nam ? 'kho' : null;
    if (!nam && url) { const m = /-t?chq-(?:nam-)?(20\d\d)-/.exec(url.toLowerCase()); if (m) { nam = Number(m[1]); namTu = 'url'; } }
    const m = /^(\d+)\/(.+)$/.exec(soDay || '');
    // Mã lúc ban hành: hsCodeGoc (kho ghi mã gốc, khoá là mã dẫn nối) → outcome khi khác khoá → khoá.
    const ma = String(r.hsCodeGoc || r.outcome || r.hsCode || khoa).replace(/\D/g, '');
    ds.push({
      viTri: `${khoa}#${i}`, khoa, nuocNgoai, khongSo: !r.tbTchqNumber, soDay, so: m?.[1] || null, kyHieu: m?.[2] || null, ngay, nam, namTu, url, ma,
      maTu: r.hsCodeGoc ? 'hsCodeGoc' : ma !== khoa ? 'outcome' : 'khoa',
      moTa: r.productName ?? r.description ?? '', ketLuan: boDanNoi(r.technicalSpec ?? r.reasonVi ?? ''), danNoi: /Dẫn nối \d{8} → /.test(r.technicalSpec || ''),
      nguoi: r.contributor?.name || (r.sourceFile === 'tb_tchq_index.json' ? 'tb_tchq_index' : '(không ghi)'), tep: r.sourceFile || null,
      loaiTB: r.loaiTB || r.attributes?.loaiTB || null, bieu: r.bieuThueGoc || r.attributes?.bieuThue || null,
    });
  });
  return ds;
}
