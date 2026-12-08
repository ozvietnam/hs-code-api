#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-85.mjs — Kiểm chứng nạp trọn lô soat-chot-85 (69 mục duy nhất:
// 46 GIU + 19 CAN_DIEU_KIEN non-null gồm 17 ten-thi-truong-85, t85:0091 và t85:1574 + 4 CAN_DIEU_KIEN null
// chuyển sang TEN_THI_TRUONG_CAN_HOI ở Ch.85, Ch.39 và Ch.84) và chuẩn hóa 5 cổng #2745 trên 3 chương.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayKiem } from './tri-thuc/kiem-cau-hoi-thi-truong.mjs';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NGUON_DIR = path.join(GOC, 'data', 'thuc-the', 'nguon');
const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { timTriThuc } = require('../lib/tri-thuc/cua-vao-cong.js');

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) {
    dat += 1;
    console.log(`  ✓ ${ten}`);
  } else {
    sai += 1;
    console.log(`  ✗ ${ten}`);
  }
};

// 1. Kiểm 5 cổng #2745 trên 3 chương bị chạm (39, 84, 85)
const kq2745 = chayKiem({ chuong: ['39', '84', '85'] });
can(
  kq2745.tongLoi === 0,
  `kiem-cau-hoi-thi-truong 3 chương (39,84,85) đạt 0 lỗi (thucThe=${kq2745.tong.thucTheCanHoi}, cau=${kq2745.tong.tongCauHoi})`,
);

const tt39 = napThucThe('39');
const tt84 = napThucThe('84');
const tt85 = napThucThe('85');
const byNguon39 = new Map(tt39.map((e) => [e.nguon, e]));
const byNguon84 = new Map(tt84.map((e) => [e.nguon, e]));
const byNguon85 = new Map(tt85.map((e) => [e.nguon, e]));

// 2. Kiểm 46/46 mục GIU giữ nguyên mã chốt trong 85.jsonl và không có GIA_DINH_MO_TA
const MUC_GIU = [
  ['t85:0005', '85044019'], ['t85:0008', '85044019'], ['t85:0035', '85044019'], ['t85:0052', '85044019'],
  ['t85:0256', '85044019'], ['t85:0416', '85044019'], ['t85:0417', '85044019'], ['t85:0558', '85044019'],
  ['t85:0986', '85044019'], ['t85:0988', '85044019'], ['t85:0999', '85044019'], ['t85:1021', '85044019'],
  ['t85:1023', '85044019'], ['t85:1054', '85044019'], ['t85:1277', '85044019'], ['t85:1279', '85044019'],
  ['t85:1291', '85044019'], ['t85:1323', '85044019'], ['t85:1336', '85044019'], ['t85:1339', '85044019'],
  ['t85:0984', '85044030'], ['t85:2644', '85044030'], ['t85:0807', '85052000'], ['t85:0247', '85059090'],
  ['t85:1708', '85121000'], ['t85:0284', '85129020'], ['t85:0552', '85129020'], ['t85:0920', '85129020'],
  ['t85:1169', '85131090'], ['t85:1193', '85131090'], ['t85:1617', '85131090'], ['t85:2601', '85158090'],
  ['t84:1422', '85176243'], ['t90:0166', '85176253'], ['t90:0163', '85261010'], ['t85:2594', '85369012'],
  ['t85:2589', '85395210'], ['t85:2591', '85395210'], ['t85:2600', '85395210'], ['t94:0206', '85395210'],
  ['t94:0207', '85395210'], ['t94:0208', '85395290'], ['t94:0212', '85395290'], ['t85:2640', '85014019'],
  ['t85:2642', '85014019'], ['t84:0674', '85423100'],
];
const giuHong = [];
for (const [id, ma] of MUC_GIU) {
  const e = byNguon85.get(`thi-truong:${id}`);
  const ok = Boolean(
    e
    && e.chot?.ma === ma
    && (e.quyTacTen === 'TEN_THI_TRUONG_DONG_THUAN' || e.quyTacTen === 'TEN_THI_TRUONG_TRONG_TAI')
    && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'),
  );
  if (!ok) giuHong.push(id);
}
can(
  MUC_GIU.length === 46 && giuHong.length === 0,
  `46/46 mục GIU giữ nguyên mã chốt không có GIA_DINH_MO_TA trong 85.jsonl (hỏng=${giuHong.length})`,
);

// 3. Kiểm 18/18 mục CAN_DIEU_KIEN non-null đã gắn GIA_DINH_MO_TA nguyên văn trong 85.jsonl
const MUC_DK = [
  ['t85:0349', '85030090', 'xe máy điện'],
  ['t85:0480', '85030090', 'dùng cho động cơ điện'],
  ['t85:0299', '85041000', 'cho đèn xenon, neon'],
  ['t85:0086', '85044019', 'sạc điện thoại'],
  ['t85:0087', '85044019', 'sạc điện thoại'],
  ['t85:0144', '85044019', 'dùng cho điện thoại'],
  ['t85:0768', '85044019', 'cắm dây sạc điện thoại'],
  ['t85:1575', '85044030', 'biến đổi điện 220VAC thành 12VDC cho máy công nghiệp'],
  ['t85:0323', '85044090', 'Cấp nguồn cho đèn chiếu sáng'],
  ['t85:0283', '85111090', 'dùng cho máy cắt cỏ'],
  ['t85:0540', '85045020', 'Dùng cho bếp từ công nghiệp'],
  ['t85:0251', '85051100', 'chất liệu: kim loại'],
  ['t85:1636', '85051100', 'chất liệu: kim loại'],
  ['t85:1472', '85131090', 'Sử dụng với nguồn sáng LED, pin AAA'],
  ['t85:0675', '85151100', 'hàn mạch điện tử'],
  ['t85:0526', '85159090', 'phụ kiện máy hàn lắp ở đầu mỏ cắt'],
  ['t85:2631', '85444922', 'chưa gắn đầu nối , cách điện bằng plastic, đường kính lõi 0.2mm, điệp áp 24V'],
  ['t85:0091', '85176249', 'Chuyển đổi tín hiệu từ PLC đến máy tính thông qua giao thức RS485/RS232'],
];
const dkHong = [];
for (const [id, ma, dk] of MUC_DK) {
  const e = byNguon85.get(`thi-truong:${id}`);
  const ok = Boolean(
    e
    && e.chot?.ma === ma
    && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk),
  );
  if (!ok) dkHong.push(id);
}
can(
  MUC_DK.length === 18 && dkHong.length === 0,
  `18/18 mục CAN_DIEU_KIEN non-null (17 ten-thi-truong-85 + t85:0091) gắn đúng nguyên văn GIA_DINH_MO_TA trong 85.jsonl (hỏng=${dkHong.length})`,
);

// Mục t85:1574 giữ trạng thái an toàn TEN_THI_TRUONG_CAN_HOI bậc 8 từ #2768
const docNguon = (ten) => JSON.parse(fs.readFileSync(path.join(NGUON_DIR, ten), 'utf8'));
const e1574 = byNguon85.get('thi-truong:t85:1574');
const ok1574 = Boolean(
  e1574
  && e1574.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI'
  && e1574.chot === null
  && e1574.hoiKhach?.bac === 8
  && !docNguon('ten-thi-truong-85.json').some((x) => x.id === 't85:1574')
  && !docNguon('ten-thi-truong-trong-tai-85.json').some((x) => x.id === 't85:1574'),
);
can(ok1574, 't85:1574 giữ nguyên trạng thái an toàn TEN_THI_TRUONG_CAN_HOI bậc 8, không đưa ngược lại tệp chốt');

// 4. Kiểm 4/4 mục CAN_DIEU_KIEN null đã rút khỏi nguồn chốt, dựng TEN_THI_TRUONG_CAN_HOI và vượt timTriThuc <= 8192 B
const MUC_NULL = [
  {
    id: 't85:1325',
    ten: 'Máy nạp từ tính',
    bac: 6,
    map: byNguon85,
    tepChotCu: 'ten-thi-truong-85.json',
    tepCanHoi: 'ten-thi-truong-can-hoi-85.json',
    canCuBatBuoc: ['bieu:8543#1', 'bieu:854330#1', 'bieu:854370#1', 'bieu:854390#1'],
    camRoRi: ['linh kiện kim loại'],
  },
  {
    id: 't39:0494',
    ten: 'Lõi nhựa cuốn dây điện từ',
    bac: 4,
    map: byNguon39,
    tepChotCu: 'ten-thi-truong-trong-tai-39.json',
    tepCanHoi: 'ten-thi-truong-can-hoi-39.json',
    canCuBatBuoc: ['phan:XVI:cg:1:c#1', 'bieu:8547#1', 'bieu:854720#1', 'bieu:854790#1', 'bieu:3926#1'],
    camRoRi: ['van điện từ'],
  },
  {
    id: 't84:0865',
    ten: 'Mô đun giao tiếp chuyển đổi USB-CAN',
    bac: 8,
    map: byNguon84,
    tepChotCu: 'ten-thi-truong-trong-tai-84.json',
    tepCanHoi: 'ten-thi-truong-can-hoi-84.json',
    canCuBatBuoc: ['bieu:851762#1', 'bieu:85176243#1', 'bieu:85176249#1'],
    camRoRi: ['nhựa', 'kết nối máy tính'],
  },
  {
    id: 't84:1175',
    ten: 'Card truyền tín hiệu',
    bac: 8,
    map: byNguon84,
    tepChotCu: 'ten-thi-truong-trong-tai-84.json',
    tepCanHoi: 'ten-thi-truong-can-hoi-84.json',
    canCuBatBuoc: [
      'bieu:852990#1', 'bieu:85299020#1', 'bieu:85299040#1', 'bieu:85299051#1',
      'bieu:85299052#1', 'bieu:85299053#1', 'bieu:85299054#1', 'bieu:85299055#1', 'bieu:85299059#1',
    ],
    camRoRi: ['module led', 'màn hình led'],
  },
];

for (const m of MUC_NULL) {
  const rutSach = !docNguon(m.tepChotCu).some((x) => x.id === m.id);
  const coTrongCanHoi = docNguon(m.tepCanHoi).some((x) => x.id === m.id);
  const e = m.map.get(`thi-truong:${m.id}`);
  const cc = e?.hoiKhach?.canCuCau || [];
  const tapIdCanCu = new Set(cc.flat().map((c) => c.id));
  const duCanCu = m.canCuBatBuoc.every((id) => tapIdCanCu.has(id));
  const okGhim = cc.length > 0 && cc.every((nhom) => Array.isArray(nhom) && nhom.length > 0 && nhom.every((c) => Boolean(chu(c.id)) && ghim(c.id, c.trich).ok));
  const vanCauHoi = [...(e?.hoiKhach?.cauHoi || []), ...(e?.hoiKhach?.thieu || [])].join(' ').toLowerCase();
  const sachBoiCanh = m.camRoRi.every((cum) => !vanCauHoi.includes(cum.toLowerCase()));
  const okEnt = Boolean(
    rutSach
    && coTrongCanHoi
    && e
    && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI'
    && e.chot === null
    && e.hoiKhach?.bac === m.bac
    && e.hoiKhach?.cach === 'SOAT_TRUC_TIEP_NGUON'
    && Array.isArray(e.hoiKhach?.cauHoi) && e.hoiKhach.cauHoi.length > 0
    && duCanCu
    && okGhim
    && sachBoiCanh,
  );
  can(
    okEnt,
    `${m.id} (${m.ten}): đã rút khỏi ${m.tepChotCu}, dựng TEN_THI_TRUONG_CAN_HOI bậc ${m.bac}, đủ canCuCau nguyên văn và sạch bối cảnh ngoài tên`,
  );

  const r = await timTriThuc(m.ten);
  const bytes = JSON.stringify(r).length;
  const okTim = Boolean(
    r.thucThe.some((x) => x.id.startsWith(`thi-truong:${m.id}#`))
    && r.ketLuan == null
    && Boolean(r.hoiKhach)
    && Array.isArray(r.hoiKhach.cauHoi) && r.hoiKhach.cauHoi.length > 0
    && bytes <= 8192,
  );
  can(
    okTim,
    `timTriThuc("${m.ten}"): ketLuan=null, có hoiKhach bậc ${r.hoiKhach?.bac}, dung lượng ${bytes} B <= 8192 B`,
  );
}

// 5. Toàn bộ canCuCau trong 39/84/85.jsonl ghim nguyên văn được
let hongGhim = 0;
for (const e of [...tt39, ...tt84, ...tt85]) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trong 39/84/85.jsonl ghim nguyên văn được (lỗi=${hongGhim})`);

// 6. Không sinh tệp chỉ mục vector 84.e5.json hay 85.e5.json
const co84E5 = fs.existsSync(path.join(GOC, 'data', 'thuc-the', '84.e5.json'));
const co85E5 = fs.existsSync(path.join(GOC, 'data', 'thuc-the', '85.e5.json'));
can(!co84E5 && !co85E5, `Không sinh tệp 84.e5.json hay 85.e5.json (84=${co84E5}, 85=${co85E5})`);

console.log(`kiem-soat-chot-dot2-85: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
