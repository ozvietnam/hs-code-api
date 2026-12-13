#!/usr/bin/env node
// scripts/test-2748-chu-giai-chuong-98.mjs — Kiểm chứng số hóa nguyên văn Chú giải Chương 98 (#2748).
// Tất định, ngoại tuyến 100 phần trăm, không LLM, không mạng, không ghi data/ thật.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';
import {
  GOC,
  SO_NUT_CHUONG_97_TRUOC,
  SO_NUT_CHUONG_98,
  SHA256_CHUONG_98,
  kiemTraOffline,
  trichChuong98TuVanBan,
} from './luat-goc/chuong-98.mjs';

const require = createRequire(import.meta.url);
const { nap, chu, chaCua, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { layChuong, kiemDoPhuKhoGoc } = require('../lib/chu-giai-goc.js');
const { phaiDoc } = require('../lib/do-thi/phai-doc.js');
const { dinhTuyenDuong, kiemKhungChuong98 } = require('../lib/tri-thuc/dinh-tuyen-loai-khac.js');

const { kiem, xong } = boKiem('test-2748-chu-giai-chuong-98');

// 1. Kiểm chứng offline kho luật gốc & SHA-256
const kqOff = kiemTraOffline();
kiem('kiemTraOffline() đạt trên 42 nút chuong:98* và 3.571 nút Ch.01–97', kqOff.ok, JSON.stringify(kqOff.loi));
kiem('khối chuong:98* khớp đúng SHA-256 chuẩn', kqOff.sha256 === SHA256_CHUONG_98 && kqOff.soNut98 === SO_NUT_CHUONG_98);

// 2. Bất biến cha tiền tố & ghim tọa độ câu nguyên văn
nap();
const dongChuong = fs.readFileSync(path.join(GOC, 'data/luat-goc/chuong.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const nut98 = dongChuong.slice(SO_NUT_CHUONG_97_TRUOC);
kiem('bất biến cha tiền tố trên toàn bộ 42 nút chuong:98*',
  nut98.length === SO_NUT_CHUONG_98 &&
  nut98.every((n) => (n.id === 'chuong:98' ? n.cha === null : Boolean(n.cha) && n.id.startsWith(`${n.cha}:`) && chaCua(n.id) === n.cha)));

const mauGhim = [
  ['chuong:98', 'CHƯƠNG 98 - QUY ĐỊNH MÃ HÀNG'],
  ['chuong:98:cg:1', '1. Chú giải'],
  ['chuong:98:cg:1:1', 'Bộ linh kiện CKD của ô tô hoặc bộ linh kiện không đồng bộ'],
  ['chuong:98:cg:1:1:a', 'tổng trọng lượng có tải tối đa trên 20 tấn'],
  ['chuong:98:cg:1:1:b', 'Cục Đăng kiểm Việt Nam cấp'],
  ['chuong:98:cg:1:2', 'Bo và/hoặc Crôm và/hoặc Titan thuộc nhóm 98.11'],
  ['chuong:98:cg:1:3', 'Vải mành nylon 1680D/2  Vải mành nylon 1890D/2'],
  ['chuong:98:cg:1:4', 'dây đồng có kích thước mặt cắt ngang tối đa trên 6 mm nhưng không quá 8mm'],
  ['chuong:98:cg:1:5', 'chất làm đầy da, kem hỗ trợ chức năng bảo vệ da, gel làm giảm sẹo'],
  ['chuong:98:cg:1:6', 'TCVN 1766:1975 và TCVN 8996:2011'],
  ['chuong:98:cg:1:7', 'Hạt nhựa PolyPropylene dạng nguyên sinh  0,9  3,0 ±0,3'],
  ['chuong:98:cg:1:8', 'Set-top-boxes thuộc nhóm 98.46'],
  ['chuong:98:cg:1:9', 'TCVN 10544:2014 do Bộ Khoa học và Công nghệ công bố'],
  ['chuong:98:cg:2', '2. Cách thức phân loại, điều kiện, thủ tục'],
  ['chuong:98:cg:2:1', 'kê khai theo mã hàng 08 chữ số quy định tại 97 chương'],
  ['chuong:98:cg:2:2:a', 'không phân loại vào nhóm 87.05'],
  ['chuong:98:cg:2:2:b:1:1', 'do Bộ Tài chính quy định'],
  ['chuong:98:cg:2:2:b:4', 'giấy phép do Bộ Xây dựng cấp'],
  ['chuong:98:cg:2:2:b:5:4', 'Số thuế nhập khẩu được hoàn = Số thuế nhập khẩu đã nộp'],
  ['chuong:98:cg:2:2:b:8', 'Giấy xác nhận của Bộ Khoa học và Công nghệ'],
  ['chuong:98:cg:2:2:b:9:1', 'theo quy định của Bộ Tài chính'],
  ['chuong:98:cg:2:2:b:12', 'Trứng cá dùng làm giống thuộc nhóm 98.51'],
];
for (const [id, trich] of mauGhim) {
  const r = ghim(id, trich);
  kiem(`ghim nguyên văn ${id}`, r.ok === true && r.cau.length >= 1, r.lyDo);
}

kiem('cập nhật Điều 2 NĐ 201/2026/NĐ-CP: không còn tên 3 Bộ cũ trong chuong:98*',
  !nut98.some((n) => /Bộ Kế hoạch và Đầu tư|Bộ Giao thông vận tải|Bộ Thông tin và Truyền thông/i.test(n.nguyenVan)));
kiem('CA NGƯỢC ghim: từ bịa trong chuong:98:cg:1:1 bị chặn', ghim('chuong:98:cg:1:1', 'mã hàng bịa không có trong luật').lyDo === 'KHONG_NGUYEN_VAN');

// 3. Tích hợp chu-giai-goc, phai-doc và rào Chương 98
const cg98 = layChuong('98');
const phu98 = kiemDoPhuKhoGoc('98041500');
kiem('chu-giai-goc layChuong(98) có chú giải pháp lý & đủ 41 nút cg',
  Boolean(cg98 && cg98.coChuGiai && cg98.coPhapLy && cg98.legal.includes('1.1. Bộ linh kiện CKD') && phu98.complete));

const pd9804 = phaiDoc('9804', { dayDu: true });
const buocCg98 = pd9804?.trinhTu?.find((b) => b.buoc === 'CHU_GIAI_CHUONG');
kiem('phaiDoc(9804) nạp đủ 41 nút CHU_GIAI_CHUONG từ chuong:98*',
  Boolean(buocCg98 && buocCg98.muc.length === 41 && buocCg98.muc.some((m) => m.id === 'chuong:98:cg:1:1')));

const kqKhung = kiemKhungChuong98(['98041500', '03061500'], { query: 'Tôm hùm Na Uy' });
const kqTuyen = dinhTuyenDuong({ idNguon: 'bieu:98041500#1', moTa: 'Tôm hùm Na Uy', hoiChuong98: false });
kiem('rào Chương 98 vẫn chặn 98041500 khi không hỏi Chương 98 và daCoChuGiai98=true',
  kqKhung.khungChuong98?.daCoChuGiai98 === true &&
  kqKhung.items.length === 1 &&
  kqKhung.items[0].hs === '03061500' &&
  kqTuyen.maDich === '03061500');

// 4. CA NGƯỢC: đầu vào thiếu Mục II bị từ chối; đột biến cha phi tiền tố hoặc tên Bộ cũ bị phát hiện
let batLoiTxt = false;
try {
  trichChuong98TuVanBan('văn bản không hợp lệ');
} catch {
  batLoiTxt = true;
}
kiem('CA NGƯỢC trichChuong98TuVanBan từ chối văn bản thiếu Mục II trang 76', batLoiTxt);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-c98-'));
try {
  const tepCh = path.join(tmpDir, 'chuong.jsonl');
  const tepCau = path.join(tmpDir, 'cau-chuong.jsonl');
  fs.copyFileSync(path.join(GOC, 'data/luat-goc/cau/chuong.jsonl'), tepCau);
  const nutHong = dongChuong.map((n) => (n.id === 'chuong:98:cg:2:2:b:4' ? { ...n, nguyenVan: n.nguyenVan.replace('Bộ Xây dựng', 'Bộ Giao thông vận tải') } : n));
  fs.writeFileSync(tepCh, `${nutHong.map((x) => JSON.stringify(x)).join('\n')}\n`);
  const kqHong = kiemTraOffline({ tepChuong: tepCh, tepCau });
  kiem('CA NGƯỢC kiemTraOffline phát hiện khi b.4 còn tên Bộ cũ', !kqHong.ok && kqHong.loi.some((x) => x.includes('b:4')));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

xong();
