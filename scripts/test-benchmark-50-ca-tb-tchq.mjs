#!/usr/bin/env node
// scripts/test-benchmark-50-ca-tb-tchq.mjs — Kiểm bộ đề 50 ca TB-TCHQ, scorer, cổng --gate và bài kiểm mutate làm đỏ cổng (OZV-550 / OZV-517).
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';

import {
  docBo50Ca,
  chamMotCa,
  tongHopKetQua,
  tongHopReplay1211,
  rutUngVienTuUserPack,
  chayClassifyLoopReplayMotCa,
  chayBoDo50Ca,
  kiemCong50Ca,
} from './benchmark-50-ca-tb-tchq.mjs';

const require = createRequire(import.meta.url);
const { taxData } = require('../lib/data.js');
const kiemTruocChotMod = require('../lib/kiem-truoc-chot.js');

let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. Kiểm bộ đề 50 ca trong tests/bo-50-ca-tb-tchq.json và đánh số stt 1..50 cố định
const boDe = docBo50Ca();
check(
  'bộ đề có đúng 50 ca và đánh số stt 1..50 cố định, không trùng',
  boDe.cases.length === 50 && boDe.cases.every((c, idx) => c.stt === idx + 1),
  `length=${boDe.cases.length}`,
);
check(
  'mọi ca có mã 8 số hợp lệ, cauKhach và nguồn TB-TCHQ',
  boDe.cases.every((c) => /^\d{8}$/.test(c.ma) && c.cauKhach.length >= 10 && c.nguon?.loai === 'TB-TCHQ' && c.nguon?.soHieu),
);
check(
  'ảnh chụp Cổng OZ 12/11 khớp đúng 42/50 top-1, 40/50 top-3, 7/50 không ra mã',
  boDe.cases.filter((c) => c.cong1211.top1).length === 33
    && boDe.cases.filter((c) => c.cong1211.top3).length === 40
    && boDe.cases.filter((c) => !c.cong1211.maBot).length === 7,
);

// 2. Kiểm scorer thật: outcome đổi ⇒ điểm đổi (top-1 → top-3 → sai cùng 6 số/mã dễ lẫn → không ra mã)
const caMau = boDe.cases[0]; // stt=1, ma='12081000', maLan=['21061000', '23040090']
const kqTop1 = chamMotCa(caMau, ['12081000', '12089000']);
check('chấm đúng top-1 (8 số)', kqTop1.top1 === true && kqTop1.top3 === true && kqTop1.khongRaMa === false);

const kqTop3 = chamMotCa(caMau, ['21061000', '12081000']);
check(
  'chấm đúng top-3 (ở vị trí 2) và nhận diện mã dễ lẫn',
  kqTop3.top1 === false && kqTop3.top3 === true && kqTop3.top3Nhom4 === true && kqTop3.roiVaoMaLan === '21061000',
);

const kqDung6 = chamMotCa({ stt: 39, ma: '85072094', maLan: ['85072099'] }, ['85072099']);
check(
  'chấm đúng cùng 6 số đầu nhưng lệch 2 số cuối',
  kqDung6.top1 === false && kqDung6.top3 === false && kqDung6.dung6So === true && kqDung6.roiVaoMaLan === '85072099',
);

const kqRong = chamMotCa(caMau, []);
check('chấm ca không ra mã', kqRong.top1 === false && kqRong.top3 === false && kqRong.khongRaMa === true);

const thTruoc = tongHopReplay1211([kqTop1, kqTop3, kqDung6, kqRong]);
const thSauKhiDoiOutcome = tongHopReplay1211([
  chamMotCa(caMau, ['21061000', '12081000']), // hạ ca 1 từ top-1 xuống top-3
  chamMotCa(caMau, []), // hạ ca 2 từ top-3 xuống không ra mã
  chamMotCa({ stt: 39, ma: '85072094', maLan: ['85072099'] }, ['85072094']), // nâng ca 39 từ sai lên top-1
  kqRong,
]);
check(
  'scorer thật: khi outcome từng ca đổi thì top1SoSongSot / top3SoSongSot / khongRaMa / dung6So / roiVaoMaLan đổi tương ứng',
  thTruoc.tong === 4
    && thTruoc.top1SoSongSot === 1
    && thTruoc.top3SoSongSot === 2
    && thTruoc.khongRaMa === 1
    && thTruoc.dung6So === 1
    && thTruoc.roiVaoMaLan === 2
    && !('top1' in thTruoc)
    && thSauKhiDoiOutcome.top1SoSongSot === 1
    && thSauKhiDoiOutcome.top3SoSongSot === 2
    && thSauKhiDoiOutcome.khongRaMa === 2
    && thSauKhiDoiOutcome.dung6So === 0
    && thSauKhiDoiOutcome.roiVaoMaLan === 1,
  JSON.stringify({ thTruoc, thSauKhiDoiOutcome }),
);

// 3. Kiểm rút ứng viên từ gói _user (gather) không đọc ca.ma
const ungVienPack = rutUngVienTuUserPack(
  'CHÚ GIẢI & DÒNG BIỂU THUẾ:\n    39191092 Dòng A\n    39199099 Dòng B\n\nTIỀN LỆ TB-TCHQ:\n39199092 — Màng nhựa (123/TB-TCHQ)\n\nTIỀN LỆ OZ:',
  '39191092',
);
check(
  'rutUngVienTuUserPack ưu tiên mã từ TIỀN LỆ TB-TCHQ rồi tới dòng biểu thuế trong _user',
  ungVienPack[0] === '39199092' && ungVienPack[1] === '39199099' && !ungVienPack.includes('39191092'),
  JSON.stringify(ungVienPack),
);

// 4. Chạy tập 6 ca ĐA DẠNG kết cục qua đủ cả 3 đường (replay1211 + searchCandidates + searchPrecedents):
//    - #1 (12081000): top-1 sống sót + searchCandidates trúng top-1
//    - #9 (39073030, maBot=32082090): trượt top-1, được kiemTruocChot cứu vào top-3
//    - #10 (39199092, maBot=39191092): trượt top-1, được gather (_user) đưa vào top-3
//    - #14 (42029190, maBot=42023200): trượt top-1, được kiemTruocChot cứu vào top-3
//    - #24 (72082600, maBot=null): mã tiền lệ TB-TCHQ 6629 lên vị trí 1 -> chốt đúng 72082600
//    - #39 (85072094, maBot=85072099): OZV-654 — TRƯỚC: sai mã 8 số (cùng 6 số đầu, rơi vào mã dễ lẫn 85072099);
//      SAU: mã tiền lệ TB-TCHQ 918/TB-TCHQ (độ giống 1.0) đôn lên vị trí 1 => chốt đúng 85072094
const diverseRun = await chayBoDo50Ca({ sttList: [1, 9, 10, 14, 24, 39], skipSearch: false });
const byStt = Object.fromEntries(diverseRun.replay1211.chiTiet.map((r) => [r.stt, r]));
check(
  'chạy 6 ca đa dạng kết cục qua replay1211 + searchCandidates + searchPrecedents (không phải echo)',
  diverseRun.soCa === 6
    && byStt[1]?.top1 === true
    // OZV-517: mã tiền lệ TB-TCHQ CHẮC CHẮN lên VỊ TRÍ 1 (trước đây nằm ở dsMa[1] = vị trí 2).
    && byStt[9]?.top1 === true && byStt[9]?.top3 === true && byStt[9]?.dsMa[0] === '39073030'
    && byStt[10]?.top1 === true && byStt[10]?.top3 === true && byStt[10]?.dsMa[0] === '39199092'
    && byStt[14]?.top1 === true && byStt[14]?.top3 === true && byStt[14]?.dsMa[0] === '42029190'
    && byStt[24]?.top1 === true && byStt[24]?.dsMa[0] === '72082600' && byStt[24]?.khongRaMa === false
    // OZV-654: #39 chốt đúng 85072094 (tiền lệ 918/TB-TCHQ), mã cũ 85072099 rơi xuống vị trí 2.
    && byStt[39]?.top1 === true && byStt[39]?.top3 === true && byStt[39]?.dsMa[0] === '85072094'
    && byStt[39]?.dung6So === false && byStt[39]?.roiVaoMaLan === null
    && diverseRun.replay1211.tomTat.top1SoSongSot === 6
    && diverseRun.replay1211.tomTat.top3SoSongSot === 6
    && diverseRun.replay1211.tomTat.khongRaMa === 0
    && diverseRun.searchCandidates.tomTat.tong === 6
    // OZV-1316: synonym nhãn nhựa tự dính → search STT10 top-1 39199092 (top1Nhom4 1→2). #3340: tìm kiếm hỏi từ điển tên hàng, 2→4.
    && diverseRun.searchCandidates.tomTat.top1Nhom4 === 4
    && diverseRun.searchPrecedents.tomTat.top1 === 6,
  JSON.stringify({ replay: diverseRun.replay1211.tomTat, search: diverseRun.searchCandidates?.tomTat }),
);

// 5. Kiểm cổng --gate chặt: ép tong === 50 và không bỏ qua searchCandidates
function taoKetQua50Chuan() {
  return {
    boDe,
    soCa: 50,
    replay1211: {
      tomTat: { tong: 50, top1SoSongSot: 42, top3SoSongSot: 42, khongRaMa: 7 },
    },
    searchPrecedents: {
      tomTat: { tong: 50, top1: 50, top3: 50, khongRaMa: 0 },
    },
    searchCandidates: {
      tomTat: { tong: 50, top1: 2, top3: 3, khongRaMa: 0, top1Nhom4: 10, top3Nhom4: 12 },
    },
  };
}

const gateChuan = kiemCong50Ca(taoKetQua50Chuan());
check(
  'kiemCong50Ca ĐẠT khi đủ 50 ca và đạt mọi ngưỡng chuẩn',
  gateChuan.length === 8 && gateChuan.every((c) => c.ok),
  JSON.stringify(gateChuan),
);

const gateThieuCa = kiemCong50Ca(diverseRun); // soCa = 6 !== 50
check(
  'kiemCong50Ca ĐỎ ngay khi tong !== 50 (vd chạy --limit hoặc thiếu ca)',
  gateThieuCa.some((c) => !c.ok && c.name.includes('tong === 50')),
  JSON.stringify(gateThieuCa),
);

const gateThuaCa = kiemCong50Ca({
  ...taoKetQua50Chuan(),
  soCa: 51,
  replay1211: { tomTat: { tong: 51, top1SoSongSot: 34, top3SoSongSot: 43, khongRaMa: 7 } },
});
check(
  'kiemCong50Ca ĐỎ ngay khi thừa ca (tong = 51 !== 50)',
  gateThuaCa.filter((c) => !c.ok).length >= 4,
  JSON.stringify(gateThuaCa),
);

const gateThieuSearch = kiemCong50Ca({ ...taoKetQua50Chuan(), searchCandidates: null });
check(
  'kiemCong50Ca ĐỎ ngay khi thiếu searchCandidates (không có nhánh if(s) im lặng)',
  gateThieuSearch.filter((c) => !c.ok).length === 4,
  JSON.stringify(gateThieuSearch),
);

// 6. BÀI KIỂM MUTATE CÓ KIỂM SOÁT (Quy tắc 5 OZV-290 / OZV-310):
//    (6a) Tắt `kiemTruocChot` -> ca #9 (39073030) và #14 (42029190) mất mã cứu hộ ở results[1]
//         -> replay1211.top3SoSongSot tụt từ 42/50 xuống 40/50 -> kiemCong50Ca ĐỎ!
const ca9 = boDe.cases.find((c) => c.stt === 9);
const ca14 = boDe.cases.find((c) => c.stt === 14);
const origKiemTruocChot = kiemTruocChotMod.kiemTruocChot;
let kqCa9Mutated;
let kqCa14Mutated;
try {
  kiemTruocChotMod.kiemTruocChot = () => ({ coCo: false, canhBao: [], deXuat: [] });
  kqCa9Mutated = chamMotCa(ca9, await chayClassifyLoopReplayMotCa(ca9));
  kqCa14Mutated = chamMotCa(ca14, await chayClassifyLoopReplayMotCa(ca14));
} finally {
  kiemTruocChotMod.kiemTruocChot = origKiemTruocChot;
}
const deltaTop3 = (byStt[9].top3 ? 1 : 0) + (byStt[14].top3 ? 1 : 0) - ((kqCa9Mutated.top3 ? 1 : 0) + (kqCa14Mutated.top3 ? 1 : 0));
const resSauKhiTatKiemTruocChot = taoKetQua50Chuan();
resSauKhiTatKiemTruocChot.replay1211.tomTat.top3SoSongSot -= deltaTop3; // 42 -> 40
const gateMutateKiemTruocChot = kiemCong50Ca(resSauKhiTatKiemTruocChot);
check(
  'MUTATE 1 (tắt kiemTruocChot): ca #9 và #14 rớt khỏi top-3 -> top3SoSongSot tụt 42/50 xuống 40/50 -> cổng --gate ĐỎ',
  byStt[9].top3 === true && kqCa9Mutated.top3 === false
    && byStt[14].top3 === true && kqCa14Mutated.top3 === false
    && resSauKhiTatKiemTruocChot.replay1211.tomTat.top3SoSongSot === 40
    && gateMutateKiemTruocChot.some((c) => !c.ok && c.name.includes('replay1211.top3SoSongSot') && c.actual === '40/50'),
  JSON.stringify({
    truoc: { ca9: byStt[9].dsMa, ca14: byStt[14].dsMa, top3SoSongSot: 42 },
    sau: { ca9: kqCa9Mutated.dsMa, ca14: kqCa14Mutated.dsMa, top3SoSongSot: resSauKhiTatKiemTruocChot.replay1211.tomTat.top3SoSongSot },
  }),
);

//    (6b) Chặn Gate G1 `MA_KHONG_TON_TAI` trên ca #1 (12081000)
//         -> ca #1 bị gate chặn không ra mã -> top1SoSongSot tụt 42/50 xuống 41/50, khongRaMa tăng 7/50 lên 8/50 -> cổng --gate ĐỎ!
const ca1 = boDe.cases.find((c) => c.stt === 1);
const origTax12081000 = taxData['12081000'];
let kqCa1Mutated;
try {
  delete taxData['12081000'];
  kqCa1Mutated = chamMotCa(ca1, await chayClassifyLoopReplayMotCa(ca1));
} finally {
  taxData['12081000'] = origTax12081000;
}
const resSauKhiChanGateG1 = taoKetQua50Chuan();
resSauKhiChanGateG1.replay1211.tomTat.top1SoSongSot -= (byStt[1].top1 ? 1 : 0) - (kqCa1Mutated.top1 ? 1 : 0); // 42 -> 41
resSauKhiChanGateG1.replay1211.tomTat.khongRaMa += (kqCa1Mutated.khongRaMa ? 1 : 0) - (byStt[1].khongRaMa ? 1 : 0); // 7 -> 8
const gateMutateG1 = kiemCong50Ca(resSauKhiChanGateG1);
check(
  'MUTATE 2 (chặn gate G1 trên ca #1 12081000): top1SoSongSot tụt 42/50 xuống 41/50, khongRaMa tăng 7/50 lên 8/50 -> cổng --gate ĐỎ',
  byStt[1].top1 === true && kqCa1Mutated.top1 === false && kqCa1Mutated.khongRaMa === true
    && resSauKhiChanGateG1.replay1211.tomTat.top1SoSongSot === 41
    && resSauKhiChanGateG1.replay1211.tomTat.khongRaMa === 8
    && gateMutateG1.filter((c) => !c.ok).length === 2,
  JSON.stringify({
    truoc: { ca1: byStt[1].dsMa, top1SoSongSot: 42, khongRaMa: 7 },
    sau: { ca1: kqCa1Mutated.dsMa, top1SoSongSot: resSauKhiChanGateG1.replay1211.tomTat.top1SoSongSot, khongRaMa: resSauKhiChanGateG1.replay1211.tomTat.khongRaMa },
  }),
);

// 7. ẢNH CHỤP CỔNG OZ 05/12 (`cong1205`) — OZV-2531.
//    Ảnh mới phải nằm trong bộ đề VÀ đường đo phải ĐỌC ĐƯỢC nó (không phải dữ liệu chết).
//    Toàn bộ khối này là phần THÊM — các khối 1..6 (ảnh 12/11) giữ nguyên tuyệt đối.
const boDe1205 = docBo50Ca(undefined, 'cong1205');
check(
  'docBo50Ca đọc được ảnh 05/12 (cong1205) và vẫn thấy ảnh 12/11 (cong1211) bên cạnh',
  boDe1205.congKey === 'cong1205'
    && boDe1205.congKeys.includes('cong1211')
    && boDe1205.congKeys.includes('cong1205')
    && boDe1205.chuanCong?.tong === 50
    && boDe1205.chuanCong1211?.top1 === 33,
  JSON.stringify({ congKey: boDe1205.congKey, congKeys: boDe1205.congKeys }),
);
check(
  'ảnh chụp Cổng OZ 05/12 trong bộ đề khớp đúng 47/50 top-1, 47/50 top-3, 2/50 không ra mã',
  boDe.cases.filter((c) => c.cong1205.top1).length === 47
    && boDe.cases.filter((c) => c.cong1205.top3).length === 47
    && boDe.cases.filter((c) => !c.cong1205.maBot).length === 2,
  JSON.stringify({
    top1: boDe.cases.filter((c) => c.cong1205.top1).length,
    top3: boDe.cases.filter((c) => c.cong1205.top3).length,
    khongRaMa: boDe.cases.filter((c) => !c.cong1205.maBot).length,
  }),
);
check(
  'chuanCong1205 khớp số đo thật ngày 05/12 (47/47/2, đúng 6 số 48, rơi mã lẫn 0)',
  boDe1205.chuanCong?.tong === 50
    && boDe1205.chuanCong.top1 === 47 && boDe1205.chuanCong.top1Pct === 94
    && boDe1205.chuanCong.top3 === 47 && boDe1205.chuanCong.top3Pct === 94
    && boDe1205.chuanCong.khongRaMa === 2
    && boDe1205.chuanCong.dung6So === 48
    && boDe1205.chuanCong.roiVaoMaLan === 0,
  JSON.stringify(boDe1205.chuanCong),
);
check(
  'ảnh 12/11 giữ nguyên tuyệt đối sau khi thêm ảnh 05/12 (33/40/7, đúng 6 số 5, rơi mã lẫn 1)',
  boDe.chuanCong1211?.tong === 50
    && boDe.chuanCong1211.top1 === 33 && boDe.chuanCong1211.top1Pct === 66
    && boDe.chuanCong1211.top3 === 40 && boDe.chuanCong1211.top3Pct === 80
    && boDe.chuanCong1211.khongRaMa === 7
    && boDe.chuanCong1211.dung6So === 5
    && boDe.chuanCong1211.roiVaoMaLan === 1
    && boDe.cases.filter((c) => c.cong1211.top1).length === 33
    && boDe.cases.filter((c) => c.cong1211.top3).length === 40
    && boDe.cases.filter((c) => !c.cong1211.maBot).length === 7,
);
check(
  'ngưỡng hồi quy no-LLM của 12/11 KHÔNG bị nới (42/42/7) và không có ngưỡng riêng cho ảnh 05/12',
  boDe.chuanNoiBoNoLlm.replay1211.top1SoSongSot === 42
    && boDe.chuanNoiBoNoLlm.replay1211.top3SoSongSot === 42
    && boDe.chuanNoiBoNoLlm.replay1211.khongRaMa === 7
    && !('replay1205' in boDe.chuanNoiBoNoLlm),
  JSON.stringify(boDe.chuanNoiBoNoLlm.replay1211),
);

// 7b. BẰNG CHỨNG ẢNH 05/12 KHÔNG PHẢI DỮ LIỆU CHẾT: cùng 1 ca, 2 ảnh -> 2 kết quả KHÁC NHAU.
const ca15 = boDe.cases.find((c) => c.stt === 15);
const replay15Cong1211 = await chayClassifyLoopReplayMotCa(ca15, 'cong1211');
const replay15Cong1205 = await chayClassifyLoopReplayMotCa(ca15, 'cong1205');
check(
  'phát lại ca #15 với ảnh 12/11 ra mã, với ảnh 05/12 thì không ra mã => đường đo ĐỌC ảnh được truyền vào',
  replay15Cong1211.includes('48114190')
    && replay15Cong1205.length === 0
    && ca15.cong1211.maBot === '48114190'
    && ca15.cong1205.maBot === null,
  JSON.stringify({ cong1211: replay15Cong1211, cong1205: replay15Cong1205 }),
);

const diverse1205 = await chayBoDo50Ca({ sttList: [15, 32], congKey: 'cong1205', skipSearch: true });
const diverse1211 = await chayBoDo50Ca({ sttList: [15, 32], congKey: 'cong1211', skipSearch: true });
check(
  'chayBoDo50Ca(congKey) đo ĐÚNG ảnh: cùng 2 ca nhưng ảnh 05/12 cho 1/2 sống sót + 1 không ra mã, ảnh 12/11 cho 2/2',
  diverse1205.congKey === 'cong1205'
    && diverse1205.replay1205?.tomTat?.tong === 2
    && diverse1205.replay1205.tomTat.khongRaMa === 1
    && diverse1205.replay1205.tomTat.top1SoSongSot === 1
    && diverse1205.replay1211 === undefined
    && diverse1211.replay1211?.tomTat?.khongRaMa === 0,
  JSON.stringify({ cong1205: diverse1205.replay1205?.tomTat, cong1211: diverse1211.replay1211?.tomTat }),
);

// 7c. Cổng --gate đọc đúng ảnh: tiêu chí đổi nhãn theo ảnh và vẫn dùng ngưỡng 12/11.
const ketQuaAnh1205 = {
  boDe,
  soCa: 50,
  replay1205: { tomTat: { tong: 50, top1SoSongSot: 48, top3SoSongSot: 48, khongRaMa: 1 } },
  searchPrecedents: { tomTat: { tong: 50, top1: 50, top3: 50, khongRaMa: 0 } },
  searchCandidates: { tomTat: { tong: 50, top1: 10, top3: 10, khongRaMa: 0, top1Nhom4: 16, top3Nhom4: 17 } },
};
const gate1205 = kiemCong50Ca(ketQuaAnh1205, 'cong1205');
check(
  'kiemCong50Ca(res, "cong1205") đọc đường replay1205, 8/8 tiêu chí đạt và vẫn giữ ngưỡng 42/42/7 của 12/11',
  gate1205.length === 8
    && gate1205.every((c) => c.ok)
    && gate1205.some((c) => c.name.includes('replay1205.top1SoSongSot ≥ 42/50'))
    && gate1205.some((c) => c.name.includes('replay1205.khongRaMa ≤ 7/50')),
  JSON.stringify(gate1205.map((c) => [c.ok, c.name, c.actual])),
);
check(
  'cổng KHÔNG đọc nhầm ảnh: kết quả chỉ có replay1205 thì --cong=cong1211 (mặc định) phải ĐỎ',
  kiemCong50Ca(ketQuaAnh1205).filter((c) => !c.ok).length === 4,
  JSON.stringify(kiemCong50Ca(ketQuaAnh1205).map((c) => [c.ok, c.name])),
);

//    (7d) MUTATE 3: hạ số đo của ảnh 05/12 xuống dưới ngưỡng 12/11 -> cổng --cong=cong1205 phải ĐỎ
const gate1205Mutate = kiemCong50Ca({
  ...ketQuaAnh1205,
  replay1205: { tomTat: { tong: 50, top1SoSongSot: 41, top3SoSongSot: 41, khongRaMa: 8 } },
}, 'cong1205');
check(
  'MUTATE 3 (ảnh 05/12 tụt dưới ngưỡng 42/42/7): cổng --gate --cong=cong1205 phải ĐỎ đúng 3 tiêu chí',
  gate1205Mutate.filter((c) => !c.ok).length === 3,
  JSON.stringify(gate1205Mutate.map((c) => [c.ok, c.name, c.actual])),
);

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
