#!/usr/bin/env node
// scripts/test-do-cum-de-nham.mjs — Kiểm thử đơn vị và tích hợp nhanh cho Thẻ #3010 Phần B (scripts/do-cum-de-nham.mjs).
// Chỉ đọc, 0 lượt LLM, không mạng, không ghi vào data/.
import './test-isolate-data.mjs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { boKiem, doc } from './lib-luat.mjs';
import { thuThapCanhDo } from './do-phu-cau-hoi.mjs';
import {
  sachPhanTram,
  tongHopCanhDo,
  anhXaCanhNgangTheoCap,
  doiChieuBangCanh,
  doiChieuNguonPhanA,
  gomCumDeNham,
  doTranLoiIchCum,
  taoBaoCaoPhanB,
  dinhDangBaoCaoMarkdown,
} from './do-cum-de-nham.mjs';

const require = createRequire(import.meta.url);
const { dungCanhNgang, dungBangCanh } = require('../lib/do-thi/dung-bang-canh');
const { kiem, xong } = boKiem('test-do-cum-de-nham');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const sha256 = (s) => createHash('sha256').update(String(s), 'utf8').digest('hex');

// ── 1. Kiểm thử đơn vị: sachPhanTram ─────────────────────────────────────────────────────────────────
kiem(
  'sachPhanTram thay mọi ký tự phần trăm ASCII thành chữ tiếng Việt',
  sachPhanTram(`bông 85${KY_TU_PHAN_TRAM} và poly 15${KY_TU_PHAN_TRAM}`) === 'bông 85 phần trăm và poly 15 phần trăm'
    && !sachPhanTram(`a${KY_TU_PHAN_TRAM}b`).includes(KY_TU_PHAN_TRAM),
);

// ── 2. Kiểm thử đơn vị: doiChieuBangCanh ─────────────────────────────────────────────────────────────
{
  const capThieuGia = new Map([
    ['7101|7102', 10], // chỉ có cạnh LOAI_TRU đích chương 2 số '71', C9 từ Phần, C10 cùng nhóm -> phải vào 2b
    ['3901|3902', 8],  // nhiều cạnh: (C8,b4), (C16,b4), (C8,b2), (C5,b1), (C7,b1) -> chọn (b1, C7)
    ['8401|8402', 6],  // (C16,b1) thắng (C5,b4) vì bậc 1 < bậc 4
    ['8501|8502', 4],  // cạnh 8 số -> ánh xạ về nhóm 4 số, (C8, b2)
    ['9001|9002', 3],  // không có cạnh -> 2b
  ]);
  const canhGia = [
    { loai: 'LOAI_TRU', bac: 1, tu: '7101', toi: '71' },
    { loai: 'LOAI_TRU', bac: 1, tu: '7102', toi: '71' },
    { loai: 'C9', bac: 1, tu: 'P:XIV', toi: '7102' },
    { loai: 'C10', bac: 1, tu: '7101', toi: '710110' },
    { loai: 'C8', bac: 4, tu: '3901', toi: '3902' },
    { loai: 'C16', bac: 4, tu: '3901', toi: '3902' },
    { loai: 'C8', bac: 2, tu: '3902', toi: '3901' },
    { loai: 'C5', bac: 1, tu: '3901', toi: '3902' },
    { loai: 'C7', bac: 1, tu: '3901', toi: '3902' },
    { loai: 'C7', bac: 1, tu: '3902', toi: '3901' }, // trùng (C7,1) trên cùng cặp không được đếm đôi
    { loai: 'C5', bac: 4, tu: '8401', toi: '8402' },
    { loai: 'C16', bac: 1, tu: '8402', toi: '8401' },
    { loai: 'C8', bac: 2, tu: '85011010', toi: '85022090' },
  ];
  const r = doiChieuBangCanh(capThieuGia, canhGia);
  kiem(
    'doiChieuBangCanh: bảo toàn 2a + 2b = tổng cặp và tổng lượt ca',
    r.daCoCanh.soCanhDo === 3
      && r.chuaCoCanh.soCanhDo === 2
      && r.daCoCanh.soCanhDo + r.chuaCoCanh.soCanhDo === capThieuGia.size
      && r.daCoCanh.soCa === 18
      && r.chuaCoCanh.soCa === 13
      && r.daCoCanh.soCa + r.chuaCoCanh.soCa === 31,
    JSON.stringify({ daCo: r.daCoCanh.soCanhDo, chuaCo: r.chuaCoCanh.soCanhDo, caDaCo: r.daCoCanh.soCa, caChuaCo: r.chuaCoCanh.soCa }),
  );
  kiem(
    'doiChieuBangCanh: bỏ qua cạnh LOAI_TRU đích chương 2 số (71), đẩy 7101|7102 sang 2b',
    r.chuaCoCanh.topCap.some((x) => x.cap === '7101|7102') && !r.daCoCanh.topCap.some((x) => x.cap === '7101|7102'),
  );
  const cap39 = r.daCoCanh.topCap.find((x) => x.cap === '3901|3902');
  const cap84 = r.daCoCanh.topCap.find((x) => x.cap === '8401|8402');
  const cap85 = r.daCoCanh.topCap.find((x) => x.cap === '8501|8502');
  kiem(
    'doiChieuBangCanh: chọn đúng bậc tốt nhất (1 < 2 < 4) và loại ưu tiên (C7 > C5 > ... > C16 > ... > C8)',
    cap39?.bacTotNhat === 1 && cap39?.loaiUuTien === 'C7'
      && cap84?.bacTotNhat === 1 && cap84?.loaiUuTien === 'C16'
      && cap85?.bacTotNhat === 2 && cap85?.loaiUuTien === 'C8',
    JSON.stringify({ cap39, cap84, cap85 }),
  );
  const tongRoiNhauCap = r.daCoCanh.phanLoaiRoiNhau.reduce((s, x) => s + x.soCanhDo, 0);
  const tongRoiNhauCa = r.daCoCanh.phanLoaiRoiNhau.reduce((s, x) => s + x.soCa, 0);
  const mucC7 = r.daCoCanh.theoLoaiBac.find((x) => x.loai === 'C7' && x.bac === 1);
  kiem(
    'doiChieuBangCanh: phân loại rời nhau khớp trọn vẹn 2a và không đếm đôi cạnh trùng loại-bậc',
    tongRoiNhauCap === r.daCoCanh.soCanhDo && tongRoiNhauCa === r.daCoCanh.soCa && mucC7?.soCanhDo === 1 && mucC7?.soCa === 8,
  );
}

// ── 3. Kiểm thử đơn vị: gomCumDeNham ─────────────────────────────────────────────────────────────────
{
  // Chuỗi 12 nhóm vượt ngưỡng k=5, cộng 1 dây cung nội cụm dưới ngưỡng (soCa=2) và 1 cặp đã tách hết trong canhDo
  const dsMuc = [];
  for (let i = 1; i <= 11; i += 1) {
    const a = `01${String(i).padStart(2, '0')}`;
    const b = `01${String(i + 1).padStart(2, '0')}`;
    dsMuc.push([`${a}|${b}`, 5]);
  }
  dsMuc.push(['0101|0112', 2]); // dưới ngưỡng k=5 nhưng cả 2 đầu thuộc cụm -> vẫn cộng vào soCanhThieuTrongCum
  dsMuc.push(['0201|0202', 6]); // cụm nhỏ thứ hai
  dsMuc.push(['0301|0302', 4]); // dưới ngưỡng k=5 -> ngoài cụm ở k=5, thành cụm ở k=3

  const capThuan = new Map(dsMuc);
  const capDao = new Map([...dsMuc].reverse());
  const canhDoGia = new Map([
    ['0101|0103', { cap: '0101|0103', a: '0101', b: '0103', tongCa: 3, soCaDaTach: 3, soCaChuaTach: 0, daCoCauTach: true, tachMotPhan: false }],
    ['0101|0102', { cap: '0101|0102', a: '0101', b: '0102', tongCa: 5, soCaDaTach: 0, soCaChuaTach: 5, daCoCauTach: false, tachMotPhan: false }],
  ]);

  const gThuan = gomCumDeNham(capThuan, canhDoGia, [3, 5]);
  const gDao = gomCumDeNham(capDao, canhDoGia, [3, 5]);
  kiem(
    'gomCumDeNham: bất biến từng byte khi đảo thứ tự cạnh đầu vào',
    JSON.stringify(gThuan) === JSON.stringify(gDao),
  );
  const cLon = gThuan[5].cum[0];
  kiem(
    'gomCumDeNham: không tự cắt cụm lớn (12 nhóm giữ nguyên), cộng đúng cạnh dưới ngưỡng nội cụm và trừ cặp đã tách khỏi tổ hợp',
    gThuan[5].soCum === 2
      && cLon.soNhom === 12
      && cLon.soCanhVuotNguong === 11
      && cLon.soCaVuotNguong === 55
      && cLon.soCanhThieuTrongCum === 12
      && cLon.soCaThieuTrongCum === 57
      && cLon.soCapToHop === 66
      && cLon.soCapToHopChuaTach === 65
      && gThuan[3].soCum === 3,
    JSON.stringify(cLon),
  );
}

// ── 4. Kiểm thử đơn vị: doTranLoiIchCum (cụm thắng cặp lẻ & cặp lẻ thắng cụm) ────────────────────────
{
  // Trường hợp A: Cụm thắng cặp lẻ trên ca nhiều đối thủ
  // Cụm tam giác 1001-1002-1003: 6 ca, mỗi ca có 2 đối thủ trong cụm (mỗi cạnh cụm có 4 ca -> tổng cụm = 12 ca, chi phí = 3)
  // 3 cặp rời có tần suất cao hơn (5 ca mỗi cặp) nhưng mỗi ca đều còn vướng thêm 1 đối thủ hiếm -> chọn top 3 cặp lẻ mở 0 ca!
  const caA = [
    { dung: '1001', doiThu: ['1002', '1003'], capDoiThu: ['1001|1002', '1001|1003'], capChuaTach: ['1001|1002', '1001|1003'], daTachHet: false },
    { dung: '1001', doiThu: ['1002', '1003'], capDoiThu: ['1001|1002', '1001|1003'], capChuaTach: ['1001|1002', '1001|1003'], daTachHet: false },
    { dung: '1002', doiThu: ['1001', '1003'], capDoiThu: ['1001|1002', '1002|1003'], capChuaTach: ['1001|1002', '1002|1003'], daTachHet: false },
    { dung: '1002', doiThu: ['1001', '1003'], capDoiThu: ['1001|1002', '1002|1003'], capChuaTach: ['1001|1002', '1002|1003'], daTachHet: false },
    { dung: '1003', doiThu: ['1001', '1002'], capDoiThu: ['1001|1003', '1002|1003'], capChuaTach: ['1001|1003', '1002|1003'], daTachHet: false },
    { dung: '1003', doiThu: ['1001', '1002'], capDoiThu: ['1001|1003', '1002|1003'], capChuaTach: ['1001|1003', '1002|1003'], daTachHet: false },
    // 1 ca đã tách hết gốc + 1 ca 0 đối thủ (không tính)
    { dung: '0401', doiThu: ['0402'], capDoiThu: ['0401|0402'], capChuaTach: [], daTachHet: true },
    { dung: '0501', doiThu: [], capDoiThu: [], capChuaTach: [], daTachHet: false },
  ];
  const capA = new Map([['1001|1002', 4], ['1001|1003', 4], ['1002|1003', 4]]);
  for (const [p, base] of [['2001|2002', 91], ['2003|2004', 92], ['2005|2006', 93]]) {
    capA.set(p, 5);
    const [u, v] = p.split('|');
    for (let i = 0; i < 5; i += 1) {
      const hiem = `${base}0${i}`;
      const capHiem = u < hiem ? `${u}|${hiem}` : `${hiem}|${u}`;
      capA.set(capHiem, 1);
      caA.push({ dung: u, doiThu: [v, hiem], capDoiThu: [p, capHiem], capChuaTach: [p, capHiem], daTachHet: false });
    }
  }
  const cumA = gomCumDeNham(capA, null, [3]);
  const loiA = doTranLoiIchCum(caA, capA, cumA, [3], [1]);
  const dA = loiA.dong[0];
  kiem(
    'doTranLoiIchCum: trường hợp cụm thắng cặp lẻ trên ca nhiều đối thủ (mở +6 ca so với +0 ca)',
    dA.tachHetGoc === 1
      && dA.tachHetCum === 7
      && dA.themCum === 6
      && dA.chiPhiCapDo === 3
      && dA.tachHetCapLeTheoCapDo === 1
      && dA.chenhVsCapDo === 6
      && dA.tachHetCapLeTheoToHop === 1,
    JSON.stringify(dA),
  );

  // Trường hợp B: Cặp lẻ thắng cụm trên ca 1 đối thủ
  // Cụm dây chuyền 4 nhóm 3001-3002-3003-3004 (3 cạnh * 3 ca = 9 ca, chiPhiCapDo = 3) nhưng mỗi ca bị kẹt 1 đối thủ ngoài cụm -> cụm mở 0 ca
  // 3 cặp rời 4001|4002, 4003|4004, 4005|4006 mỗi cặp có 4 ca chỉ gồm đúng 1 đối thủ -> top 3 cặp lẻ mở +12 ca!
  const caB = [];
  const capB = new Map([['3001|3002', 3], ['3002|3003', 3], ['3003|3004', 3]]);
  for (const [idx, [u, v]] of [['3001', '3002'], ['3002', '3003'], ['3003', '3004']].entries()) {
    for (let i = 0; i < 3; i += 1) {
      const ngoai = `95${idx}${i}`;
      const capNgoai = `${u}|${ngoai}`;
      capB.set(capNgoai, 1);
      caB.push({ dung: u, doiThu: [v, ngoai], capDoiThu: [`${u}|${v}`, capNgoai], capChuaTach: [`${u}|${v}`, capNgoai], daTachHet: false });
    }
  }
  for (const p of ['4001|4002', '4003|4004', '4005|4006']) {
    capB.set(p, 4);
    const [u, v] = p.split('|');
    for (let i = 0; i < 4; i += 1) {
      caB.push({ dung: u, doiThu: [v], capDoiThu: [p], capChuaTach: [p], daTachHet: false });
    }
  }
  const cumB = gomCumDeNham(capB, null, [3]);
  const loiB = doTranLoiIchCum(caB, capB, cumB, [3], [1]);
  const dB = loiB.dong[0];
  kiem(
    'doTranLoiIchCum: trường hợp cặp lẻ thắng cụm trên ca 1 đối thủ (cặp lẻ mở +12 ca so với cụm +0 ca)',
    dB.tachHetCum === 0
      && dB.chiPhiCapDo === 3
      && dB.tachHetCapLeTheoCapDo === 12
      && dB.chenhVsCapDo === -12
      && dB.chiPhiToHopChuaTach === 6
      && dB.tachHetCapLeTheoToHop === 12,
    JSON.stringify(dB),
  );
}

// ── 5. Kiểm thử đơn vị: doiChieuNguonPhanA với tập giả lập ───────────────────────────────────────────
{
  const capGia = new Map([['1101|1102', 5], ['1103|1104', 3], ['1105|1106', 2]]);
  const canhGia = [
    { loai: 'C16', bac: 1, tu: '1101', toi: '1102' },
    { loai: 'C16', bac: 4, tu: '1103', toi: '1104' },
  ];
  const r = doiChieuNguonPhanA(capGia, canhGia, {
    capLopDiBang: ['1101|1102'],
    capBangQuyetDinh: [],
    capSoTayThamChieu: ['1103|1104'],
  });
  kiem(
    'doiChieuNguonPhanA: đếm đúng từng nguồn, tách C16 bậc 1 và hợp 4 nguồn không cộng đôi',
    r.chiTiet.BAN_DO_4SO.soCanhDo === 2
      && r.chiTiet.BAN_DO_4SO.soCa === 8
      && r.chiTiet.BAN_DO_4SO_BAC1.soCanhDo === 1
      && r.chiTiet.BAN_DO_4SO_BAC1.soCa === 5
      && r.chiTiet.LOP_DI_BANG.soCanhDo === 1
      && r.chiTiet.SO_TAY_CAU_THAM_CHIEU.soCanhDo === 1
      && r.hopBonNguon.soCanhDo === 2
      && r.hopBonNguon.soCa === 8,
    JSON.stringify({ c16: r.chiTiet.BAN_DO_4SO, c16b1: r.chiTiet.BAN_DO_4SO_BAC1, hop: r.hopBonNguon }),
  );
}

// ── 6. Kiểm thử tích hợp nhanh trên dữ liệu thật (--buoc=40) ─────────────────────────────────────────
{
  const kq1 = await thuThapCanhDo({ buoc: 40, n: 5 });
  const kq2 = await thuThapCanhDo({ buoc: 40, n: 5 });
  const canhNgang = dungCanhNgang();
  const bc1 = taoBaoCaoPhanB(kq1, { canhNgang });
  const bc2 = taoBaoCaoPhanB(kq2, { canhNgang });
  const json1 = sachPhanTram(JSON.stringify(bc1, null, 2));
  const json2 = sachPhanTram(JSON.stringify(bc2, null, 2));
  const md1 = dinhDangBaoCaoMarkdown(bc1);
  const md2 = dinhDangBaoCaoMarkdown(bc2);

  kiem(
    'tích hợp --buoc=40: chạy 2 lần liên tiếp cho JSON trùng nhau từng byte (sha256 khớp)',
    sha256(json1) === sha256(json2),
    `${sha256(json1)} vs ${sha256(json2)}`,
  );
  kiem(
    'tích hợp --buoc=40: chạy 2 lần liên tiếp cho văn bản báo cáo trùng nhau từng byte (sha256 khớp)',
    sha256(md1) === sha256(md2),
    `${sha256(md1)} vs ${sha256(md2)}`,
  );
  kiem(
    'tích hợp --buoc=40: báo cáo Markdown và JSON có 0 ký tự phần trăm ASCII',
    !md1.includes(KY_TU_PHAN_TRAM) && !json1.includes(KY_TU_PHAN_TRAM),
  );
  const m1 = tongHopCanhDo(kq1);
  kiem(
    'tích hợp --buoc=40: số tổng khớp thuThapCanhDo và bất biến caTrongN.daTachHet === thongKe.tachHet',
    m1.ca === kq1.thongKe.ca
      && m1.dungTrongN === kq1.thongKe.dungTrongN
      && m1.capDoiThu === kq1.thongKe.capDoiThu
      && m1.capCoCauTach === kq1.thongKe.capCoCauTach
      && m1.tongCaChuaTach === kq1.thongKe.capDoiThu - kq1.thongKe.capCoCauTach
      && m1.soCapLuonTachDuoc + m1.soCapCoCaChuaTach === m1.soCapPhanBiet
      && kq1.caTrongN.length === kq1.thongKe.dungTrongN
      && kq1.caTrongN.filter((x) => x.daTachHet).length === kq1.thongKe.tachHet,
    JSON.stringify(m1),
  );
  const m2 = bc1.muc2;
  const rnCap = m2.daCoCanh.phanLoaiRoiNhau.reduce((s, x) => s + x.soCanhDo, 0);
  const rnCa = m2.daCoCanh.phanLoaiRoiNhau.reduce((s, x) => s + x.soCa, 0);
  kiem(
    'tích hợp --buoc=40: đối chiếu bảng cạnh bảo toàn 2a + 2b = tổng và phân loại rời nhau = 2a',
    m2.daCoCanh.soCanhDo + m2.chuaCoCanh.soCanhDo === kq1.capThieu.size
      && m2.daCoCanh.soCa + m2.chuaCoCanh.soCa === m1.tongCaChuaTach
      && rnCap === m2.daCoCanh.soCanhDo
      && rnCa === m2.daCoCanh.soCa,
  );

  // Kiểm chứng dungCanhNgang() cho CÙNG tập cạnh nối 2 nhóm 4 số khác nhau như dungBangCanh().canh
  const bangDayDu = dungBangCanh();
  const mapNgang = anhXaCanhNgangTheoCap(canhNgang);
  const mapDayDu = anhXaCanhNgangTheoCap(bangDayDu.canh);
  const khoaNgang = [...mapNgang.keys()].sort().join(',');
  const khoaDayDu = [...mapDayDu.keys()].sort().join(',');
  let khopSoCanh = mapNgang.size === mapDayDu.size && khoaNgang === khoaDayDu;
  if (khopSoCanh) {
    for (const [k, ds] of mapNgang.entries()) {
      if ((mapDayDu.get(k) || []).length !== ds.length) {
        khopSoCanh = false;
        break;
      }
    }
  }
  kiem(
    `tích hợp: dungCanhNgang() cho cùng tập cạnh nối 2 nhóm 4 số khác nhau như dungBangCanh().canh (${mapNgang.size} cặp)`,
    khopSoCanh,
    `ngang=${mapNgang.size}, dayDu=${mapDayDu.size}`,
  );
}

// ── 7. Kiểm vệ sinh 3 tệp script của thẻ #3010 Phần B: 0 ký tự phần trăm ASCII ───────────────────────
for (const tep of ['scripts/do-phu-cau-hoi.mjs', 'scripts/do-cum-de-nham.mjs', 'scripts/test-do-cum-de-nham.mjs']) {
  kiem(`vệ sinh: ${tep} có 0 ký tự phần trăm ASCII`, !doc(tep).includes(KY_TU_PHAN_TRAM));
}

xong();
