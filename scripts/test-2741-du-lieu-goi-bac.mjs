#!/usr/bin/env node
// scripts/test-2741-du-lieu-goi-bac.mjs — Kiểm chứng trọn bộ 8/8 ca của #2741 (stt 24, 34, 46, 9, 29, 21, 1, 41):
//   1) Đối chiếu 8/8 ca từ tests/bo-50-ca-luat-2.json.
//   2) Kiểm toàn bộ data/luat-goc/vai-tro-cau.jsonl, ghim nguyên văn toạ độ và đánh giá qua dinh-tuyen-loai-khac.js.
//   3) So sánh goiBac({ ungVien: [nhom4] }) ở cả hai chế độ HS_GOI_BAC_DU=off và on, in bảng trước -> sau cho 8/8 nhóm.
//   4) Kiểm tra timTriThuc cho stt 29 (9102) và stt 1 (0210) kèm bảng kết quả.
// Tất định, không gọi LLM, không mạng, 0 ký tự phần trăm.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { nap, chu, ghim } = require(path.join(GOC, 'lib', 'tri-thuc', 'ghim-toa-do.js'));
const { goiBac, datLaiGoiBac } = require(path.join(GOC, 'lib', 'tri-thuc', 'goi-bac.js'));
const LT = require(path.join(GOC, 'lib', 'tri-thuc', 'loai-tru.js'));
const { timTriThuc } = require(path.join(GOC, 'lib', 'tri-thuc', 'cua-vao-cong.js'));
const { tachNhom4TuTriThuc } = require(path.join(GOC, 'lib', 'tri-thuc', 'bong-e-a.js'));
const modS3 = require(path.join(GOC, 'lib', 'tri-thuc', 'dinh-tuyen-loai-khac.js'));

let dat = 0;
let sai = 0;
const can = (dk, ten, chiTiet = '') => {
  if (dk) {
    dat += 1;
    console.log(`  ✓ ${ten}`);
  } else {
    sai += 1;
    console.log(`  ✗ ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

nap();

// ── 1. Nạp đủ 8/8 ca của #2741 từ tests/bo-50-ca-luat-2.json ────────────────────────────────────────────────────────
const STT_MUC_TIEU = [
  { stt: 24, nhom: '6802', ma: '68029900' },
  { stt: 34, nhom: '1404', ma: '14049099' },
  { stt: 46, nhom: '8108', ma: '81089000' },
  { stt: 9, nhom: '2309', ma: '23099020' },
  { stt: 29, nhom: '9102', ma: '91021200' },
  { stt: 21, nhom: '6001', ma: '60019290' },
  { stt: 1, nhom: '0210', ma: '02109990' },
  { stt: 41, nhom: '4601', ma: '46019920' },
];

const bo50 = JSON.parse(fs.readFileSync(path.join(GOC, 'tests', 'bo-50-ca-luat-2.json'), 'utf8'));
const dsBo50 = Array.isArray(bo50) ? bo50 : (bo50.cases || []);
const ca2741 = STT_MUC_TIEU.map((m) => {
  const dong = dsBo50.find((x) => Number(x.stt) === m.stt);
  return { ...m, cauKhach: dong?.cauKhach || '', maTrongBo: dong?.ma || '' };
});

can(
  ca2741.every((c) => c.cauKhach && c.maTrongBo === c.ma && c.ma.startsWith(c.nhom)),
  '1.1 Nạp đủ 8/8 ca #2741 (stt 24, 34, 46, 9, 29, 21, 1, 41) khớp mã chuẩn',
  JSON.stringify(ca2741.map((c) => ({ stt: c.stt, ma: c.maTrongBo }))),
);

// ── 2. Kiểm tra data/luat-goc/vai-tro-cau.jsonl, ghim và đánh giá vai trò câu ───────────────────────────────────────
const dsVaiTro = fs.readFileSync(path.join(GOC, 'data', 'luat-goc', 'vai-tro-cau.jsonl'), 'utf8')
  .split('\n')
  .map((d) => d.trim())
  .filter(Boolean)
  .map((d) => JSON.parse(d));
const theoIdCau = new Map(dsVaiTro.map((x) => [x.idCau, x]));

const VAI_TRO_2741_KY_VONG = [
  { idCau: 'chuong:25:cg:2:f#3', vaiTro: 'LOAI_TRU_HAN', dich: 'bieu:6803', tienQuyet: ['chuong:25:cg:2#1'] },
  { idCau: 'chuong:25:cg:2:f#2', vaiTro: 'LOAI_TRU_HAN', dich: 'bieu:6802', tienQuyet: ['chuong:25:cg:2#1'] },
  { idCau: 'nhom:1404:ct:1#1', vaiTro: 'DINH_NGHIA', dich: 'bieu:1404', tienQuyet: [] },
  { idCau: 'nhom:8108:ct:5#1', vaiTro: 'BAO_GOM_TRU_NGOAI_LE', dich: 'bieu:8108', tienQuyet: [] },
  { idCau: 'phan:XV:cg:2:ket#2', vaiTro: 'LOAI_TRU_HAN', dich: 'chuong:82', tienQuyet: ['chuong:82:cg:1#1'] },
  { idCau: 'nhom:2309:ct:47#1', vaiTro: 'LOAI_TRU_HAN', dich: 'chuong:29', tienQuyet: ['nhom:2309:ct:41#1'] },
  { idCau: 'chuong:91:cg:1:g#1', vaiTro: 'LOAI_TRU_HAN', dich: 'chuong:85', tienQuyet: [] },
  { idCau: 'chuong:59:cg:2:a:1#1', vaiTro: 'DINH_NGHIA', dich: 'chuong:60', tienQuyet: [] },
  { idCau: 'phan:XI:cg:1:h#1', vaiTro: 'LOAI_TRU_HAN', dich: 'chuong:39', tienQuyet: ['chuong:59:cg:2:a:1#1'] },
  { idCau: 'nhom:0210:ct:3#2', vaiTro: 'LOAI_TRU_HAN', dich: 'bieu:2301', tienQuyet: ['nhom:0210:ct:3#1'] },
  { idCau: 'chuong:46:cg:1#2', vaiTro: 'BAO_GOM_TRU_NGOAI_LE', dich: 'chuong:46', tienQuyet: ['chuong:46:cg:1#1', 'phan:XI:cg:1:g#1'] },
  { idCau: 'phan:XI:cg:1:g#1', vaiTro: 'DINH_LUONG_PHAM_VI_HEP', dich: 'chuong:46', tienQuyet: [] },
  { idCau: 'chuong:46:cg:2:b#1', vaiTro: 'LOAI_TRU_HAN', dich: 'bieu:5607', tienQuyet: ['chuong:46:cg:2#1', 'chuong:46:cg:1#1'] },
  { idCau: 'nhom:4601:ct:6#1', vaiTro: 'BAO_GOM_TRU_NGOAI_LE', dich: 'bieu:4601', tienQuyet: [] },
];

for (const kyVong of VAI_TRO_2741_KY_VONG) {
  const vt = theoIdCau.get(kyVong.idCau);
  const dsVe = [
    ...(vt?.phamViVe?.veChinh || []),
    ...(vt?.phamViVe?.veNgoaiLe || []),
    ...(vt?.phamViVe?.veBiRangBuoc || []),
  ];
  const ghimOk = Boolean(
    vt
    && chu(vt.idCau) !== null
    && dsVe.length >= 2
    && dsVe.every((v) => {
      const r = ghim(vt.idCau, v.trich);
      return r.ok && r.tu === v.tu && r.den === v.den;
    }),
  );
  const tqOk = Boolean(
    vt
    && JSON.stringify(vt.dieuKienTienQuyet || []) === JSON.stringify(kyVong.tienQuyet)
    && (vt.dieuKienTienQuyet || []).every((idTq) => chu(idTq) !== null),
  );
  can(
    Boolean(vt && vt.vaiTroCau === kyVong.vaiTro && vt.phamViVe?.veChinh?.[0]?.dich === kyVong.dich && ghimOk && tqOk),
    `2.x vaiTroCau + ghim chuẩn cho ${kyVong.idCau} (${kyVong.vaiTro} -> ${kyVong.dich})`,
    JSON.stringify({ co: Boolean(vt), vaiTro: vt?.vaiTroCau, ghimOk, tqOk }),
  );
}

// Kiểm đánh giá cụ thể qua dinh-tuyen-loai-khac.js và loai-tru.js
can(
  LT.chuGiaiDich('chuong:25', '6802').nguoc.includes('chuong:25:cg:2:f#2')
  && !LT.chuGiaiDich('chuong:25', '6802').nguoc.includes('chuong:25:cg:2:f#1')
  && !LT.chuGiaiDich('chuong:25', '6802').nguoc.includes('chuong:25:cg:2:f#3'),
  '2.y stt 24 (6802): chuGiaiDich(chuong:25, 6802) chỉ giữ f#2, không kéo f#1/f#3 (6803)',
);

can(
  !LT.loaiTruRa('1404').some((x) => x.id.startsWith('nhom:1404:ct:1'))
  && !LT.loaiTruNhom('1404').includes('nhom:1404:ct:1')
  && modS3.danhGiaVaiTroCau('nhom:1404:ct:1#1', {})[0]?.ketLuan === 'AP_DUNG_THEO_VE',
  '2.z stt 34 (1404): nhom:1404:ct:1#1 là DINH_NGHIA phạm vi, không phải loại trừ',
);

can(
  modS3.danhGiaVaiTroCau('nhom:8108:ct:5#1', { laNgoaiLe: false })[0]?.ketLuan === 'BAO_GOM_NHOM_GOC_CHAN_LOAI_TOAN_PHAN'
  && modS3.danhGiaVaiTroCau('nhom:8108:ct:5#1', { laNgoaiLe: true })[0]?.ketLuan === 'LOAI_RIENG_VE_NGOAI_LE'
  && modS3.danhGiaVaiTroCau('phan:XV:cg:2:ket#2', { thoaDieuKienHanDinh: false })[0]?.ketLuan === 'KHONG_LOAI_GIU_NHOM_GOC',
  '2.w stt 46 (8108): chặn loại toàn phần ở nhom:8108:ct:5#1 và giữ 81.08 khi không thỏa Chương 82/83',
);

can(
  LT.tapSoat('2309').has('nhom:2309:ct:47#1')
  && modS3.danhGiaVaiTroCau('nhom:2309:ct:47#1', {})[0]?.ketLuan === 'CAN_HOI_DIEU_KIEN_HAN_DINH'
  && modS3.danhGiaVaiTroCau('nhom:2309:ct:47#1', { thoaDieuKienHanDinh: false })[0]?.ketLuan === 'KHONG_LOAI_GIU_NHOM_GOC',
  '2.v stt 9 (2309): nhom:2309:ct:47#1 gắn tiên quyết nhom:2309:ct:41#1, chỉ loại khi là sản phẩm Chương 29',
);

can(
  modS3.danhGiaVaiTroCau('chuong:46:cg:1#2', { laNgoaiLe: false })[0]?.ketLuan === 'BAO_GOM_NHOM_GOC_CHAN_LOAI_TOAN_PHAN'
  && modS3.danhGiaVaiTroCau('phan:XI:cg:1:g#1', { laVeBiRangBuoc: false })[0]?.ketLuan === 'CHAN_TRAN_NGUONG_SANG_VE_CHINH'
  && modS3.danhGiaVaiTroCau('chuong:46:cg:2:b#1', { thoaDieuKienHanDinh: false })[0]?.ketLuan === 'KHONG_LOAI_GIU_NHOM_GOC',
  '2.u stt 41 (4601): phân rõ ngưỡng <= 1 mm Chương 54 và ngoại lệ dây xe/chão bện 56.07',
);

// Ca ngược: câu loại trừ 68.03 (f#3) chỉ loại khi thỏa điều kiện hạn định đá lợp mái/ốp mặt/kè đập
can(
  modS3.danhGiaVaiTroCau('chuong:25:cg:2:f#3', { thoaDieuKienHanDinh: false })[0]?.ketLuan === 'KHONG_LOAI_GIU_NHOM_GOC'
  && modS3.danhGiaVaiTroCau('chuong:25:cg:2:f#3', { thoaDieuKienHanDinh: true })[0]?.ketLuan === 'LOAI_SANG_DICH_DA_DU_DIEU_KIEN',
  '2.n ca ngược stt 24: chuong:25:cg:2:f#3 không loại đá xây dựng 68.02 khi thoaDieuKienHanDinh=false',
);

// ── 3. So sánh goiBac({ ungVien: [nhom] }) ở chế độ HS_GOI_BAC_DU=off và on cho 8/8 ca ──────────────────────────────
const layTatCaCauGoi = (r) => {
  const m = new Map();
  for (const b of [...(r.soatLoaiTru || []), ...(r.chuGiaiDich || []), ...(r.chuGiaiDanChieu || [])]) {
    for (const [id, v] of Object.entries(b.cau || {})) m.set(id, v);
  }
  return m;
};

const kiemNguyenVanKhoi = (r) => {
  for (const [id, v] of layTatCaCauGoi(r)) {
    if (v !== chu(id)) return `${id}: khác nguyên văn`;
  }
  return null;
};

const cuDu = process.env.HS_GOI_BAC_DU;
const bangGoiBac = [];
try {
  for (const c of ca2741) {
    delete process.env.HS_GOI_BAC_DU;
    datLaiGoiBac();
    const off = goiBac({ ungVien: [c.nhom], q: c.cauKhach });

    process.env.HS_GOI_BAC_DU = 'on';
    datLaiGoiBac();
    const on = goiBac({ ungVien: [c.nhom], q: c.cauKhach });

    const cauOff = layTatCaCauGoi(off);
    const cauOn = layTatCaCauGoi(on);
    const loiNguyenVan = kiemNguyenVanKhoi(on);
    const phaiDocOn = (on.phaiDoc || []).flatMap((b) => (b.muc || []).map((x) => [x.id, x]));
    const mapPhaiDocOn = new Map(phaiDocOn);

    can(
      !off.loi && !on.loi
      && (off.luaChon || []).some((l) => l.id === `bieu:${c.nhom}` && l.chu === chu(`bieu:${c.nhom}`))
      && (on.luaChon || []).some((l) => l.id === `bieu:${c.nhom}` && l.chu === chu(`bieu:${c.nhom}`))
      && loiNguyenVan === null,
      `3.x goiBac(${c.nhom}, stt ${c.stt}): off và on dựng sạch, gói đủ 100 phần trăm nguyên văn (${cauOff.size} -> ${cauOn.size} câu khối soát/đích)`,
      loiNguyenVan || JSON.stringify({ offLoi: off.loi, onLoi: on.loi }),
    );

    // Kiểm đặc thù từng ca ở chế độ bật HS_GOI_BAC_DU=on
    let ghiChu = '';
    if (c.stt === 24) {
      const dich25Off = (off.chuGiaiDich || []).find((x) => x.den === 'chuong:25')?.cau || {};
      const dich25On = (on.chuGiaiDich || []).find((x) => x.den === 'chuong:25')?.cau || {};
      can(
        Boolean(dich25Off['chuong:25:cg:2:f#2'])
        && !dich25Off['chuong:25:cg:2:f#3']
        && Boolean(dich25On['chuong:25:cg:2'])
        && Boolean(dich25On['chuong:25:cg:2:f']),
        '3.24 stt 24 (6802): off giữ đúng f#2 (không f#3), on đủ chuong:25:cg:2 + f',
      );
      ghiChu = 'chuong:25:cg:2:f#2 sạch f#3';
    } else if (c.stt === 34) {
      const ct1On = mapPhaiDocOn.get('nhom:1404:ct:1');
      can(
        !cauOn.has('nhom:1404:ct:1')
        && Boolean(ct1On && ct1On.nguyenVan === chu('nhom:1404:ct:1')),
        '3.34 stt 34 (1404): nhom:1404:ct:1 nằm ở CHU_GIAI_NHOM nguyên văn, không vào soatLoaiTru',
      );
      ghiChu = 'nhom:1404:ct:1 ở CHU_GIAI_NHOM';
    } else if (c.stt === 46) {
      const onKhongQ = goiBac({ ungVien: [c.nhom] });
      const mapPhaiDocKhongQ = new Map((onKhongQ.phaiDoc || []).flatMap((b) => (b.muc || []).map((x) => [x.id, x])));
      can(
        cauOn.has('phan:XV:cg:2:ket')
        && cauOn.has('nhom:8108:ct:1') && cauOn.has('nhom:8108:ct:3') && cauOn.has('nhom:8108:ct:5')
        && mapPhaiDocKhongQ.get('nhom:8108:ct:2')?.nguyenVan === chu('nhom:8108:ct:2')
        && mapPhaiDocKhongQ.get('nhom:8108:ct:4')?.nguyenVan === chu('nhom:8108:ct:4')
        && mapPhaiDocKhongQ.get('nhom:8108:ct:6')?.nguyenVan === chu('nhom:8108:ct:6'),
        '3.46 stt 46 (8108): on đủ phan:XV:cg:2:ket + ct:1,3,5 ở soatLoaiTru và ct:2,4,6 nguyên văn ở CHU_GIAI_NHOM',
      );
      ghiChu = 'phan:XV:cg:2:ket + ct:1..6 đủ';
    } else if (c.stt === 9) {
      can(
        cauOn.has('nhom:2309:ct:41') && cauOn.has('nhom:2309:ct:47')
        && cauOn.get('nhom:2309:ct:41') === 'Nhóm này không bao gồm:'
        && cauOn.get('nhom:2309:ct:47') === '(f) Các sản phẩm của Chương 29.',
        '3.9 stt 9 (2309): on kéo đủ câu dẫn nhom:2309:ct:41 và nhom:2309:ct:47 nguyên văn',
      );
      ghiChu = 'ct:41 + ct:47 trong soatLoaiTru';
    } else if (c.stt === 29) {
      can(
        cauOn.has('chuong:91:cg:1') && cauOn.has('chuong:91:cg:1:g')
        && (on.chuGiaiDich || []).some((x) => x.den === 'phan:XV'),
        '3.29 stt 29 (9102): on đủ chuong:91:cg:1 + 1(g) và chuGiaiDich',
      );
      ghiChu = 'cg:1 + 1(g) đủ nguyên văn';
    } else if (c.stt === 21) {
      const dich59On = (on.chuGiaiDich || []).find((x) => x.den === 'chuong:59')?.cau || {};
      can(
        cauOn.has('phan:XI:cg:1:h') && Boolean(dich59On['chuong:59:cg:2:a:1']),
        '3.21 stt 21 (6001): on đủ phan:XI:cg:1:h và kéo chuong:59:cg:2:a:1 vào chuGiaiDich',
      );
      ghiChu = 'kéo chuong:59:cg:2:a:1';
    } else if (c.stt === 1) {
      can(
        cauOn.has('nhom:0210:ct:1') && cauOn.has('nhom:0210:ct:2') && cauOn.has('nhom:0210:ct:3')
        && cauOn.has('chuong:02:cg:1:b'),
        '3.1 stt 1 (0210): on đủ nhom:0210:ct:1,2,3 và chuong:02:cg:1 nguyên văn',
      );
      ghiChu = 'nhom:0210:ct:3 trong soatLoaiTru';
    } else if (c.stt === 41) {
      can(
        cauOn.has('chuong:46:cg:1') && cauOn.has('chuong:46:cg:2') && cauOn.has('chuong:46:cg:2:b') && cauOn.has('nhom:4601:ct:6'),
        '3.41 stt 41 (4601): on đủ chuong:46:cg:1, cg:2:b (56.07) và nhom:4601:ct:6',
      );
      ghiChu = 'cg:1 + cg:2:b + ct:6 đủ';
    }

    bangGoiBac.push({
      stt: c.stt,
      nhom: c.nhom,
      offBytes: off.kichThuoc,
      offCau: cauOff.size,
      onBytes: on.kichThuoc,
      onCau: cauOn.size,
      ghiChu,
    });
  }
} finally {
  if (cuDu === undefined) delete process.env.HS_GOI_BAC_DU;
  else process.env.HS_GOI_BAC_DU = cuDu;
  datLaiGoiBac();
}

// ── 4. Kiểm tra timTriThuc cho stt 29 (9102) và stt 1 (0210) ───────────────────────────────────────────────────────────
const KIEM_CUA_VAO = [
  {
    stt: 29,
    nhom: '9102',
    qDayDu: ca2741.find((x) => x.stt === 29).cauKhach,
    qNgan: 'Vòng đeo tay thông minh',
    idKyVong: 'thi-truong:t91:0018#vòng đeo tay thông minh',
    hoiBac: 4,
  },
  {
    stt: 1,
    nhom: '0210',
    qDayDu: ca2741.find((x) => x.stt === 1).cauKhach,
    qNgan: 'Bột gan gà',
    idKyVong: 'thi-truong:t02:0016#bột gan gà',
    hoiBac: 4,
  },
];

const bangTimTriThuc = [];
for (const tc of KIEM_CUA_VAO) {
  const rDayDu = await timTriThuc(tc.qDayDu, { batNghia: false });
  const rNgan = await timTriThuc(tc.qNgan, { batNghia: false });
  const nhomDayDu = tachNhom4TuTriThuc(rDayDu).nhom4ThucThe;
  const nhomNgan = tachNhom4TuTriThuc(rNgan).nhom4ThucThe;
  const coIdDayDu = (rDayDu.thucThe || []).some((e) => e.id === tc.idKyVong);
  const coIdNgan = (rNgan.thucThe || []).some((e) => e.id === tc.idKyVong);
  const hoiOk = tc.hoiBac == null ? true : rNgan.hoiKhach?.bac === tc.hoiBac && (rNgan.hoiKhach?.ungVien || []).includes(`bieu:${tc.nhom}`);

  can(
    coIdDayDu
    && nhomDayDu.includes(tc.nhom)
    && !rDayDu.ketLuan
    && coIdNgan
    && nhomNgan.includes(tc.nhom)
    && !rNgan.ketLuan
    && hoiOk,
    `4.x timTriThuc stt ${tc.stt} (${tc.nhom}): vào đúng thực thể ${tc.idKyVong}, nhomA chứa ${tc.nhom}, không chốt cứng ketLuan`,
    JSON.stringify({ coIdDayDu, nhomDayDu, klDayDu: rDayDu.ketLuan?.ma, coIdNgan, nhomNgan, klNgan: rNgan.ketLuan?.ma, hoiBac: rNgan.hoiKhach?.bac }),
  );

  bangTimTriThuc.push({
    stt: tc.stt,
    nhom: tc.nhom,
    qDayDuThucThe: (rDayDu.thucThe || []).map((e) => e.id).slice(0, 2).join(', '),
    nhomADayDu: nhomDayDu.join(','),
    qNganHoi: rNgan.hoiKhach ? `HOI_B${rNgan.hoiKhach.bac}(${rNgan.hoiKhach.ungVien.join(',')})` : `CHUA_CHOT(${nhomNgan.join(',')})`,
    ketLuan: `${rDayDu.ketLuan?.ma || 'null'} / ${rNgan.ketLuan?.ma || 'null'}`,
  });
}

// ── 5. In bảng tổng hợp trước -> sau goiBac (8/8 ca) và timTriThuc ───────────────────────────────────────────────────
console.log('\nBảng trước -> sau goiBac (HS_GOI_BAC_DU=off -> on) cho 8/8 ca #2741:');
console.log('| stt | nhom | off (byte / cau) | on (byte / cau) | diem khoa #2741 |');
console.log('|---:|---:|---:|---:|---|');
for (const row of bangGoiBac) {
  console.log(`| ${row.stt} | ${row.nhom} | ${row.offBytes} / ${row.offCau} | ${row.onBytes} / ${row.onCau} | ${row.ghiChu} |`);
}

console.log('\nBảng kiểm chứng timTriThuc (stt 29, stt 1):');
console.log('| stt | nhom | thucThe (cauKhach) | nhomA | cau ngan | ketLuan |');
console.log('|---:|---:|---|---|---|---|');
for (const row of bangTimTriThuc) {
  console.log(`| ${row.stt} | ${row.nhom} | ${row.qDayDuThucThe} | ${row.nhomADayDu} | ${row.qNganHoi} | ${row.ketLuan} |`);
}

console.log(`test-2741-du-lieu-goi-bac: ${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai > 0 ? 1 : 0);
