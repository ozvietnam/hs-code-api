import './test-isolate-data.mjs';
// Test scripts/comtrade/thu-thap.mjs + tra.mjs trên số liệu GIẢ (không gọi mạng, không dùng số liệu Comtrade thật).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { boKiem } from './lib-luat.mjs';
import { phanTichThamSo, chuanHoaDong, dungThuVien, PHUONG_THUC } from './comtrade/thu-thap.mjs';
import { traMa, inMa } from './comtrade/tra.mjs';

const { kiem, xong } = boKiem('test-comtrade-thu-vien');

// Tham số
{
  const o = phanTichThamSo(['--nam=2021-2023', '--thang=202311-202402', '--chieu=vn-nhap']);
  kiem('khoảng năm và khoảng tháng nối qua năm mới', o.nam.join() === '2021,2022,2023' && o.thang.join() === '202311,202312,202401,202402' && o.chieu.join() === 'vn-nhap');
  kiem('mặc định lấy cả hai chiều, thư mục ra nằm trong data/oz-export (bị .gitignore chặn)', phanTichThamSo([]).chieu.join() === 'vn-nhap,tq-xuat' && phanTichThamSo([]).ra.endsWith(path.join('data', 'oz-export', 'comtrade')));
  let nem = false; try { phanTichThamSo(['--chieu=khac']); } catch { nem = true; }
  let nem2 = false; try { phanTichThamSo(['--nam=20x1']); } catch { nem2 = true; }
  kiem('chiều lạ hoặc kỳ sai dạng thì báo lỗi', nem && nem2);
}

// Chuẩn hoá một dòng
{
  const r = chuanHoaDong({ period: 2023, freqCode: 'A', cmdCode: '851713', cmdDesc: 'Phones', motCode: 1000, primaryValue: 10, cifvalue: 10, fobvalue: null, qty: 2, qtyUnitAbbr: 'u', isQtyEstimated: true, netWgt: 1.5, classificationCode: 'H6' }, 'vn-nhap');
  kiem('chuẩn hoá dòng: mã, kỳ, phương thức vận tải, số', r.hs6 === '851713' && r.ky === '2023' && r.phuongThuc === 'hang-khong' && r.giaTriUSD === 10 && r.fob === null && r.soLuong === 2 && r.donVi === 'u' && r.soLuongUocTinh === true);
  kiem('mã phương thức lạ vẫn giữ lại, không mất dòng', chuanHoaDong({ period: 2023, cmdCode: '1', motCode: 4242 }, 'vn-nhap').phuongThuc === 'mot-4242' && PHUONG_THUC[0] === 'tong');
}

// Dựng thư viện từ tệp thô giả rồi tra
{
  const ra = fs.mkdtempSync(path.join(os.tmpdir(), 'comtrade-'));
  fs.mkdirSync(path.join(ra, 'tho'), { recursive: true });
  const ghi = (ten, data) => fs.writeFileSync(path.join(ra, 'tho', ten), zlib.gzipSync(JSON.stringify({ data })));
  ghi('vn-nhap-A-2023.json.gz', [
    { period: 2023, freqCode: 'A', cmdCode: '851713', cmdDesc: 'Phones', motCode: 0, primaryValue: 1000, qty: 4, qtyUnitAbbr: 'u' },
    { period: 2023, freqCode: 'A', cmdCode: '851713', cmdDesc: 'Phones', motCode: 1000, primaryValue: 800 },
    { period: 2023, freqCode: 'A', cmdCode: '851713', cmdDesc: 'Phones', motCode: 3200, primaryValue: 200 },
    { period: 2023, freqCode: 'A', cmdCode: '851762', cmdDesc: 'Modems', motCode: 0, primaryValue: 50 },
  ]);
  ghi('tq-xuat-A-2023.json.gz', [{ period: 2023, freqCode: 'A', cmdCode: '851713', motCode: 0, primaryValue: 1300 }]);
  ghi('vn-nhap-M-202312.json.gz', [{ period: 202312, freqCode: 'M', cmdCode: '851713', motCode: 0, primaryValue: 90 }]);
  fs.writeFileSync(path.join(ra, 'tho', 'rac.txt'), 'x');
  const kq = dungThuVien(ra);
  const cm = JSON.parse(fs.readFileSync(path.join(ra, 'chi-muc-hs6.json'), 'utf8'));
  const p = cm.hs6['851713'].nam['2023'];
  kiem('thư viện: tổng theo kỳ chỉ cộng dòng tổng (không cộng trùng các dòng tách phương thức)', kq.thongKe['vn-nhap-A'].soDongTong === 2 && kq.thongKe['vn-nhap-A'].tongTheoKyTyUSD['2023'] === 0 && kq.soMaHs6 === 2);
  kiem('chỉ mục mã: giá trị, đơn giá, tách phương thức, và chiều đối ứng của Trung Quốc', p['vn-nhap'].giaTriUSD === 1000 && p['vn-nhap'].donGiaUSD === 250 && p['vn-nhap'].phuongThuc['hang-khong'] === 800 && p['tq-xuat'].giaTriUSD === 1300);
  kiem('số liệu tháng vào tệp riêng, không lẫn vào chỉ mục năm', fs.existsSync(path.join(ra, 'thu-vien', 'vn-nhap-M.jsonl')) && !cm.hs6['851713'].nam['202312']);
  kiem('tra theo nhóm 4 số và theo mã 6 số', traMa(cm, '8517').length === 2 && traMa(cm, '851713').length === 1);
  let nem = false; try { traMa(cm, '85'); } catch { nem = true; }
  kiem('tra mã không đủ 4 hoặc 6 số thì báo lỗi', nem);
  const chu = inMa(cm.hs6['851713']);
  kiem('bản in có giá trị, đơn giá, tỷ trọng vận tải, không có ký tự phần trăm ASCII', chu.includes('VN nhập') && chu.includes('TQ xuất') && chu.includes('hang-khong 80 phần trăm') && !chu.includes(String.fromCharCode(37)));
  fs.rmSync(ra, { recursive: true, force: true });
}

xong();
