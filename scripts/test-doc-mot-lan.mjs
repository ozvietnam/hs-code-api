#!/usr/bin/env node
// scripts/test-doc-mot-lan.mjs — M-82 (#2483, ADR-0011): bộ kiểm tự động cho goi-chuong.mjs, goi-nhom.mjs (--soan-mu),
// và doc-mot-lan.mjs (kiểm khuôn chuẩn QT + kiểm trích nguyên văn tất định + dựng bảng/kết quả + cảnh báo cổng 6–14 không chặn).
// Tất định, không mạng, không gọi mô hình ngôn ngữ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { napLuatCong, vanTay } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import { dungGoiChuong, chuanChuong2 } from './ho-so-ma/goi-chuong.mjs';
import { dungGoiNhom, thuThapCayNhom } from './ho-so-ma/goi-nhom.mjs';
import {
  kiemTrichNguyenVan,
  kiemMoHinhDocMotLan,
  kiemMoHoDocMotLan,
  kiemNhomDocMotLan,
  kiemTepSoat5Luat,
  kiemThuMucSoat5Luat,
  kiemKhoDocMotLan,
  dungBangVaKetQuaDocMotLan,
  kiemDocMotLanChuong,
} from './ho-so-ma/doc-mot-lan.mjs';

const GOC = fileURLToPath(new URL('..', import.meta.url));
const LUAT_THAT = path.join(GOC, 'data', 'luat-goc');
const HO_SO_THAT = path.join(GOC, 'data', 'ho-so-ma');

let xanh = 0;
let do_ = 0;
function ca(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    const msg = typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet).slice(0, 500);
    console.log(`FAIL ${ten}${msg ? ` — ${msg}` : ''}`);
  }
}

const L = napLuatCong(LUAT_THAT);
const bieuMeta = napBieuMeta(LUAT_THAT);

// ── 1. Kiểm goi-chuong.mjs (bậc 2 Chương 94) & goi-nhom.mjs (--soan-mu) ────────────────────────────
const goiCh94 = dungGoiChuong('94', { luat: LUAT_THAT, L });
const goiCh94Lan2 = dungGoiChuong('chuong:94', { luat: LUAT_THAT, L });
ca(
  'goi-chuong(94): đúng khuôn goi-chuong@1, Phần XX, đủ 6 nhóm 9401..9406, vân tay lặp lại y hệt',
  goiCh94.khuon === 'goi-chuong@1'
    && goiCh94.phan === 'XX'
    && JSON.stringify(goiCh94.cacNhom.map((n) => n.nhom)) === JSON.stringify(['9401', '9402', '9403', '9404', '9405', '9406'])
    && goiCh94.vanTayGoi === goiCh94Lan2.vanTayGoi,
  { phan: goiCh94.phan, nhom: goiCh94.cacNhom.map((n) => n.nhom) },
);
ca(
  'goi-chuong(94): có đủ GIR, chú giải pháp lý (:cg:), khái quát (:kq:), cạnh loại trừ ra/vào và ứng viên timCgct; 0 tb:/wco:',
  goiCh94.gir.length >= 6
    && goiCh94.luatNen.chuongCg.length > 0
    && goiCh94.luatNen.chuongKq.length > 0
    && goiCh94.loaiTru.ra.length > 0
    && goiCh94.loaiTru.vao.length > 0
    && goiCh94.chuongCanhTranh.length > 0
    && goiCh94.canhTranhTimThay.length > 0
    && goiCh94.cauTrongGoi.every((c) => !/^(?:tb|wco):/.test(c.id)),
);

let batLoiChuongSai = false;
try { chuanChuong2('77'); } catch { batLoiChuongSai = true; }
ca('chuanChuong2 từ chối chương dự phòng 77', batLoiChuongSai);

const goi9405Mu = dungGoiNhom('9405', { luat: LUAT_THAT, L, bieuMeta, soanMu: true });
const cli9405Tmp = JSON.parse(
  execFileSync(process.execPath, [path.join(GOC, 'scripts', 'ho-so-ma', 'goi-nhom.mjs'), '--nhom', '9405', '--tom-tat'], {
    cwd: os.tmpdir(),
    encoding: 'utf8',
  }),
);
const cli9405SoanMuTmp = JSON.parse(
  execFileSync(process.execPath, [path.join(GOC, 'scripts', 'ho-so-ma', 'goi-nhom.mjs'), '--nhom', '9405', '--soan-mu', '--tom-tat'], {
    cwd: os.tmpdir(),
    env: { ...process.env, HS_DATA_DIR: os.tmpdir() },
    encoding: 'utf8',
  }),
);
const cliChuong94Tmp = JSON.parse(
  execFileSync(process.execPath, [path.join(GOC, 'scripts', 'ho-so-ma', 'goi-chuong.mjs'), '--chuong', '94', '--tom-tat'], {
    cwd: os.tmpdir(),
    env: { ...process.env, HS_DATA_DIR: os.tmpdir() },
    encoding: 'utf8',
  }),
);
const cauIds9405Mu = new Set(goi9405Mu.cauTrongGoi.map((c) => c.id));
ca(
  'goi-nhom(9405) & goi-chuong(94): kèm GIR 1–6 + tenNhomDich (59.08, 85.16, 85.31, 70.09, 83.03), đồng nhất vanTayGoi kể cả khi cwd=tmpdir & HS_DATA_DIR=tmpdir',
  Array.isArray(goi9405Mu.gir)
    && goi9405Mu.gir.length >= 6
    && Array.isArray(goi9405Mu.tenNhomDich)
    && goi9405Mu.tenNhomDich.some((x) => x.nhom === '5908')
    && goi9405Mu.tenNhomDich.some((x) => x.nhom === '8516')
    && goi9405Mu.tenNhomDich.some((x) => x.nhom === '8531')
    && cauIds9405Mu.has('gir:1#1')
    && cauIds9405Mu.has('gir:3:a#1')
    && cauIds9405Mu.has('gir:3:c#1')
    && cauIds9405Mu.has('gir:6#1')
    && cauIds9405Mu.has('bieu:5908#1')
    && cauIds9405Mu.has('bieu:8516#1')
    && cauIds9405Mu.has('bieu:8531#1')
    && cauIds9405Mu.has('bieu:7009#1')
    && cauIds9405Mu.has('bieu:8303#1')
    && goi9405Mu.vanTayGoi === cli9405Tmp.vanTayGoi
    && goi9405Mu.vanTayGoi === cli9405SoanMuTmp.vanTayGoi
    && goiCh94.vanTayGoi === cliChuong94Tmp.vanTayGoi
    && goi9405Mu.hoSoSanCo.daCo.dieuKien.length === 0
    && goi9405Mu.hoSoSanCo.nguong.length === 0
    && goi9405Mu.canhTranh === null
    && goi9405Mu.canhTranhTimThay.length === 25,
  {
    vanTayMu: goi9405Mu.vanTayGoi,
    vanTayCliTmp: cli9405Tmp.vanTayGoi,
    vanTayCliSoanMuTmp: cli9405SoanMuTmp.vanTayGoi,
    vanTayChuong94: goiCh94.vanTayGoi,
    vanTayChuong94Tmp: cliChuong94Tmp.vanTayGoi,
  },
);

// ── 2. Kiểm khuôn chuẩn QT & máy kiểm nguyên văn trên chương nhỏ 13 trong os.tmpdir() ──────────────
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'm82-test-'));
try {
  const dmhTrungModel = {
    khuon: 'doc-mot-lan-mo-ho@1',
    id: 'mh:9405:01',
    nut: 'bieu:9405',
    nhom: '9405',
    cauHoi: 'Câu hỏi pháp lý thử?',
    cachHieu: ['Cách hiểu 1', 'Cách hiểu 2'],
    canCuNguoiDoc: [{ idCau: 'bieu:9405#1', trich: L.chuCau('bieu:9405#1') }],
    nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
    nguoiPhanBien: 'gemini-4-hydrogen-tiered-xhigh',
    soVongPhanBien: 1,
    phanBien: {
      giaiThich: 'Giải thích thử',
      chungMinh: [{ idCau: 'gir:1#1', trich: L.chuCau('gir:1#1') }],
      phanBien: 'Phản biện thử',
      ketLuan: 'CHỐT',
    },
    chotNguoiDoc: {
      dongYPhanBien: true,
      doiKetLuanSauPhanBien: false,
      ketLuanCuoi: 'CHỐT',
      lyDo: 'Đồng ý',
      cauHoiKhach: null,
    },
  };
  ca(
    'ca ngược doc-mot-lan: DIEM_MO_HO có nguoiPhanBien trùng nguoiDoc bị từ chối',
    kiemMoHoDocMotLan(dmhTrungModel, '94').some((e) => e.includes('khác với nguoiDoc')),
    kiemMoHoDocMotLan(dmhTrungModel, '94'),
  );

  // Ca thử bắt buộc (#2521): nguoiPhanBien: "gpt-oss:120b" và mọi họ mô hình cấm (gemma, flash, lite, qwen, deepseek) phải đỏ ở DIEM_MO_HO, nhom.nguoiDoc và tệp soát 5 luật
  const dmhGptOss = {
    ...dmhTrungModel,
    nguoiPhanBien: 'gpt-oss:120b',
  };
  const loiGptOssDmh = kiemMoHoDocMotLan(dmhGptOss, '94');
  ca(
    'ca ngược doc-mot-lan (#2521): DIEM_MO_HO có nguoiPhanBien: "gpt-oss:120b" bị chặn đỏ',
    loiGptOssDmh.some((e) => e.includes('nguoiPhanBien') && e.includes('gpt-oss:120b')),
    loiGptOssDmh,
  );
  ca(
    'danh sách mô hình được phép / bị chặn (#2521): cho phép gemini-4-*-high, gemini-4-hydrogen-*, Claude Opus Antigravity; chặn gpt-oss, gemma, flash, lite, qwen, deepseek, Claude Code rời',
    kiemMoHinhDocMotLan('gemini-4-argon-high').length === 0
      && kiemMoHinhDocMotLan('gemini-4-neon-high').length === 0
      && kiemMoHinhDocMotLan('gemini-4-hydrogen-tiered-xhigh').length === 0
      && kiemMoHinhDocMotLan('claude-opus-4-6-thinking').length === 0
      && kiemMoHinhDocMotLan('gpt-oss:120b').length > 0
      && kiemMoHinhDocMotLan('gemma4:31b').length > 0
      && kiemMoHinhDocMotLan('gemini-2.5-flash').length > 0
      && kiemMoHinhDocMotLan('gemini-2.5-flash-lite').length > 0
      && kiemMoHinhDocMotLan('qwen3:32b').length > 0
      && kiemMoHinhDocMotLan('deepseek-r1').length > 0
      && kiemMoHinhDocMotLan('Claude Code Opus').length > 0
      && kiemMoHinhDocMotLan('claude-opus (claude-code)').length > 0,
  );
  const loiSoat5GptOss = kiemTepSoat5Luat({
    chuong: '94',
    nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
    nguoiPhanBien: 'gpt-oss:120b',
    soatBang5Luat: [{ nhom: '9405', luat: 3, quyetDinh: 'GIỮ', idCau: 'bieu:9405#1', trich: L.chuCau('bieu:9405#1') }],
  }, 'docs/nghien-cuu/soat-5-luat-c94-test.json');
  ca(
    'ca ngược doc-mot-lan (#2521): tệp soát 5 luật có nguoiPhanBien: "gpt-oss:120b" bị chặn đỏ',
    loiSoat5GptOss.some((e) => e.includes('nguoiPhanBien') && e.includes('gpt-oss:120b')),
    loiSoat5GptOss,
  );
  const rSoatKhoThat = kiemThuMucSoat5Luat(path.join(GOC, 'docs', 'nghien-cuu'));
  ca(
    `tất cả tệp docs/nghien-cuu/soat-5-luat-*.json hiện có (${rSoatKhoThat.soTep} tệp) dùng đúng mô hình được phép`,
    rSoatKhoThat.soTep > 0 && rSoatKhoThat.loi.length === 0,
    rSoatKhoThat.loi,
  );

  const dmhThieuCauHoiKhach = {
    ...dmhTrungModel,
    nguoiPhanBien: 'gemini-4-argon-high',
    chotNguoiDoc: {
      dongYPhanBien: true,
      doiKetLuanSauPhanBien: true,
      ketLuanCuoi: 'CHƯA ĐỦ DỮ KIỆN',
      lyDo: 'Thiếu dữ kiện',
      cauHoiKhach: null,
    },
  };
  ca(
    'ca ngược doc-mot-lan: DIEM_MO_HO kết luận CHƯA ĐỦ DỮ KIỆN mà thiếu cauHoiKhach bị từ chối',
    kiemMoHoDocMotLan(dmhThieuCauHoiKhach, '94').some((e) => e.includes('cauHoiKhach')),
    kiemMoHoDocMotLan(dmhThieuCauHoiKhach, '94'),
  );

  const hoSoSaiTm = path.join(tmpRoot, 'ho-so-sai-tm');
  fs.mkdirSync(path.join(hoSoSaiTm, 'doc-mot-lan', 'abc'), { recursive: true });
  fs.mkdirSync(path.join(hoSoSaiTm, 'doc-mot-lan', '94'), { recursive: true });
  const rSaiTm = kiemKhoDocMotLan(hoSoSaiTm);
  ca(
    'ca ngược doc-mot-lan: thư mục con không phải 2 chữ số hoặc rỗng trong doc-mot-lan bị báo lỗi rõ',
    rSaiTm.loi.some((e) => e.includes('doc-mot-lan/abc')) && rSaiTm.loi.some((e) => e.includes('doc-mot-lan/94: thư mục chương rỗng')),
    rSaiTm.loi,
  );

  // Dựng chương mẫu 13 (1301, 1302) để kiểm trọn vòng dungBangVaKetQuaDocMotLan + kiemDocMotLanChuong
  const hoSoTmp = path.join(tmpRoot, 'ho-so-13');
  const dml13 = path.join(hoSoTmp, 'doc-mot-lan', '13');
  fs.mkdirSync(dml13, { recursive: true });
  const goiCh13 = dungGoiChuong('13', { luat: LUAT_THAT, L });
  const cauTenCh13 = 'bieu:13#1';
  const recCh13 = {
    khuon: 'doc-mot-lan-chuong@1',
    ma: '13',
    nut: 'chuong:13',
    phan: goiCh13.phan,
    ten: L.cay.theoId.get('bieu:13').ten,
    nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
    vanTayGoi: goiCh13.vanTayGoi,
    canCu: [{ idCau: cauTenCh13, trich: L.chuCau(cauTenCh13) }],
    phamVi: [{ moTa: 'Nhựa cánh kiến đỏ, gôm, nhựa cây và chất chiết xuất thực vật', canCu: [{ idCau: cauTenCh13, trich: L.chuCau(cauTenCh13) }] }],
    loaiTru: [],
    dinhNghia: [],
    uuTien: [],
    trucChinh: [{ truc: 'bản chất tự nhiên vs chiết xuất', moTa: 'Chia nhựa tự nhiên 13.01 và chất chiết xuất 13.02', canCu: [{ idCau: 'bieu:1301#1', trich: L.chuCau('bieu:1301#1') }] }],
    canhTranh: [],
    diemMoHo: [],
  };
  fs.writeFileSync(path.join(dml13, 'chuong.json'), `${JSON.stringify(recCh13, null, 2)}\n`, 'utf8');

  const allDk13 = [];
  let seq = 8101;
  for (const ma4 of ['1301', '1302']) {
    const goiN = dungGoiNhom(ma4, { luat: LUAT_THAT, L, bieuMeta, soanMu: true });
    const { cayBieu } = thuThapCayNhom(ma4, L, bieuMeta);
    const dkNhom = [];
    for (const n of cayBieu) {
      if (n.loaiKhac || !n.cauIds.length) continue;
      const cid = n.cauIds[0];
      const chu = L.chuCau(cid);
      seq += 1;
      dkNhom.push({
        id: `hs:${n.id}:${seq}`,
        nut: n.id,
        loai: 'DIEU_KIEN',
        ve: 1,
        phu: false,
        kieu: 'CO_KHONG',
        mo: 'NGHIA_THUONG',
        cauHoi: `Hàng có đúng là "${chu.slice(0, 80)}" không?`,
        trich: chu,
        nguon: cid,
        vanTay: vanTay(chu),
      });
    }
    allDk13.push(...dkNhom);
    const nhomFileObj = {
      khuon: 'doc-mot-lan-nhom@1',
      nhom: {
        ma: ma4,
        nut: `bieu:${ma4}`,
        ten: L.cay.theoId.get(`bieu:${ma4}`).ten,
        nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
        vanTayGoi: goiN.vanTayGoi,
        canCu: [{ idCau: `bieu:${ma4}#1`, trich: L.chuCau(`bieu:${ma4}#1`) }],
        dieuKienCanDu: [{ moTa: L.chuCau(`bieu:${ma4}#1`), canCu: [{ idCau: `bieu:${ma4}#1`, trich: L.chuCau(`bieu:${ma4}#1`) }] }],
        loaiTru: [],
        canhTranh: [],
        khongCanhTranh: goiN.canhTranhTimThay.map((u) => ({
          nhom: `bieu:${u.nhom}`,
          lyDo: 'Khác bản chất hàng hoá theo tên nhóm nguyên văn',
          canCu: [{ idCau: `bieu:${ma4}#1`, trich: L.chuCau(`bieu:${ma4}#1`) }],
        })),
        trucPhanNhom: [],
      },
      dieuKien: dkNhom,
      ma6: [],
      ma8: [],
      diemMoHo: [],
    };
    fs.writeFileSync(path.join(dml13, `${ma4}.json`), `${JSON.stringify(nhomFileObj, null, 2)}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(dml13, 'dieu-kien.jsonl'), `${allDk13.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

  const dmh13 = {
    khuon: 'doc-mot-lan-mo-ho@1',
    id: 'mh:1302:01',
    nut: 'bieu:1302',
    nhom: '1302',
    loaiMoHo: 'RANH_GIOI_CHUONG_NHOM',
    cauHoi: 'Chiết xuất thực vật pha chế đồ uống thuộc 13.02 hay Chương 21?',
    cachHieu: ['Thuộc 13.02 nếu là chiết xuất đơn thuần', 'Thuộc Chương 21 nếu đã pha chế thành chế phẩm thực phẩm'],
    canCuNguoiDoc: [{ idCau: 'bieu:1302#1', trich: L.chuCau('bieu:1302#1') }],
    nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
    nguoiPhanBien: 'gemini-4-argon-high',
    soVongPhanBien: 1,
    phanBien: {
      giaiThich: 'Đối chiếu nguyên văn tên nhóm 13.02 và chú giải Chương 13.',
      chungMinh: [{ idCau: 'gir:1#1', trich: L.chuCau('gir:1#1') }],
      phanBien: 'Nếu đã phối trộn phụ gia thực phẩm vượt phạm vi chiết xuất nguyên liệu thì sang Chương 21.',
      ketLuan: 'CHƯA ĐỦ DỮ KIỆN',
    },
    chotNguoiDoc: {
      dongYPhanBien: true,
      doiKetLuanSauPhanBien: true,
      ketLuanCuoi: 'CHƯA ĐỦ DỮ KIỆN',
      lyDo: 'Cần biết thành phần phối trộn thực tế của sản phẩm.',
      cauHoiKhach: 'Sản phẩm là chất chiết xuất thực vật nguyên liệu hay chế phẩm đã phối trộn nhiều thành phần dùng làm đồ uống?',
    },
  };
  fs.writeFileSync(path.join(dml13, 'diem-mo-ho.jsonl'), `${JSON.stringify(dmh13)}\n`, 'utf8');

  dungBangVaKetQuaDocMotLan('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, ghi: true });
  const kq13 = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: true });
  ca(
    'ca ngược doc-mot-lan: chương mẫu 13 qua trọn khuôn chuẩn QT + trích nguyên văn + phủ đủ mã 6/8 số (cảnh báo cổng 6–14 không chặn)',
    kq13.ok === true && kq13.thongKe.ma8So.tong > 0 && kq13.canhBaoCong614 !== null,
    { loiKhuon: kq13.loiKhuon, loiTrich: kq13.loiTrich, loiPhu: kq13.loiPhu },
  );

  const obj1301GptOss = JSON.parse(fs.readFileSync(path.join(dml13, '1301.json'), 'utf8'));
  obj1301GptOss.nhom.nguoiDoc = 'gpt-oss:120b';
  const loiNhomGptOss = kiemNhomDocMotLan(obj1301GptOss, '13', '1301');
  ca(
    'ca ngược doc-mot-lan (#2521): nhom.nguoiDoc dùng "gpt-oss:120b" bị chặn đỏ',
    loiNhomGptOss.some((e) => e.includes('nhom.nguoiDoc') && e.includes('gpt-oss:120b')),
    loiNhomGptOss,
  );

  // Ca ngược: tệp soat-5-luat có câu trích bịa phải làm kiemDocMotLanChuong đỏ ở loiTrich (không bị nuốt lỗi)
  const tmpNghienCuu = path.join(tmpRoot, 'nghien-cuu-13');
  fs.mkdirSync(tmpNghienCuu, { recursive: true });
  fs.writeFileSync(
    path.join(tmpNghienCuu, 'soat-5-luat-c13-argon.json'),
    JSON.stringify({
      chuong: '13',
      nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
      nguoiPhanBien: 'gemini-4-argon-high',
      soatBang5Luat: [{ nhom: '1301', luat: 4, quyetDinh: 'GIỮ', idCau: 'bieu:1301#1', trich: 'CÂU TRÍCH BỊA KHÔNG TỒN TẠI TRONG LUẬT GỐC' }],
    }),
    'utf8',
  );
  const kq13SoatBia = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, nghienCuu: tmpNghienCuu, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan (#2521): soat-5-luat có câu trích bịa làm kiemDocMotLanChuong đỏ ở loiTrich',
    kq13SoatBia.ok === false && kq13SoatBia.loiTrich.some((e) => e.includes('soat-5-luat-c13-argon.json')),
    kq13SoatBia.loiTrich,
  );

  // Ca ngược: câu trích không nguyên văn trong chungMinh -> kiemDocMotLanChuong bắt đỏ ở loiTrich
  const dmhBia = {
    ...dmh13,
    phanBien: {
      ...dmh13.phanBien,
      chungMinh: [{ idCau: 'gir:1#1', trich: 'Chữ tự diễn giải không có nguyên văn trong GIR 1' }],
    },
  };
  fs.writeFileSync(path.join(dml13, 'diem-mo-ho.jsonl'), `${JSON.stringify(dmhBia)}\n`, 'utf8');
  const kq13Bia = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan: câu trích không nguyên văn trong chungMinh bị bắt đỏ tức thì',
    kq13Bia.ok === false && kq13Bia.loiTrich.length === 1,
    kq13Bia.loiTrich,
  );

  // Ca ngược: bỏ sót ứng viên timCgct trong <nhóm>.json -> kiemDocMotLanChuong bắt đỏ ở loiPhu
  fs.writeFileSync(path.join(dml13, 'diem-mo-ho.jsonl'), `${JSON.stringify(dmh13)}\n`, 'utf8');
  const obj1301 = JSON.parse(fs.readFileSync(path.join(dml13, '1301.json'), 'utf8'));
  obj1301.nhom.canhTranh = [];
  obj1301.nhom.khongCanhTranh = [];
  fs.writeFileSync(path.join(dml13, '1301.json'), `${JSON.stringify(obj1301, null, 2)}\n`, 'utf8');
  const kq13ThieuCt = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan: bỏ sót ứng viên timCgct trong <nhóm>.json bị bắt đỏ ở loiPhu',
    kq13ThieuCt.ok === false && kq13ThieuCt.loiPhu.some((e) => e.includes('ứng viên timCgct')),
    kq13ThieuCt.loiPhu,
  );

  // Ca ngược: vanTayGoi trong <nhóm>.json hoặc chuong.json lệch với gói dựng lại -> kiemDocMotLanChuong bắt đỏ ở loiTrich
  const obj1302 = JSON.parse(fs.readFileSync(path.join(dml13, '1302.json'), 'utf8'));
  const vanTayCu1302 = obj1302.nhom.vanTayGoi;
  obj1302.nhom.vanTayGoi = '0'.repeat(64);
  fs.writeFileSync(path.join(dml13, '1302.json'), `${JSON.stringify(obj1302, null, 2)}\n`, 'utf8');
  const kq13LechVanTay = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan: vanTayGoi ghi trong <nhóm>.json lệch gói dựng lại bị bắt đỏ ở loiTrich',
    kq13LechVanTay.ok === false && kq13LechVanTay.loiTrich.some((e) => e.includes('1302.json: nhom.vanTayGoi') && e.includes('không khớp gói nhóm dựng lại')),
    kq13LechVanTay.loiTrich,
  );
  obj1302.nhom.vanTayGoi = vanTayCu1302;
  obj1302.nhom.vanTayGoiLanDocDau = 'a'.repeat(64);
  obj1302.nhom.ghiChuVanTayGoi = '';
  fs.writeFileSync(path.join(dml13, '1302.json'), `${JSON.stringify(obj1302, null, 2)}\n`, 'utf8');
  const kq13ThieuGhiChuGoi = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan: gói đổi sau lần đọc đầu (vanTayGoiLanDocDau !== vanTayGoi) mà thiếu ghiChuVanTayGoi bị bắt đỏ',
    kq13ThieuGhiChuGoi.ok === false && kq13ThieuGhiChuGoi.loiTrich.some((e) => e.includes('thiếu nhom.ghiChuVanTayGoi')),
    kq13ThieuGhiChuGoi.loiTrich,
  );
  delete obj1302.nhom.vanTayGoiLanDocDau;
  delete obj1302.nhom.ghiChuVanTayGoi;
  fs.writeFileSync(path.join(dml13, '1302.json'), `${JSON.stringify(obj1302, null, 2)}\n`, 'utf8');

  const ch13Lech = JSON.parse(fs.readFileSync(path.join(dml13, 'chuong.json'), 'utf8'));
  ch13Lech.vanTayGoi = 'f'.repeat(64);
  fs.writeFileSync(path.join(dml13, 'chuong.json'), `${JSON.stringify(ch13Lech, null, 2)}\n`, 'utf8');
  const kqCh13Lech = kiemDocMotLanChuong('13', { luat: LUAT_THAT, hoSo: hoSoTmp, L, bieuMeta, canhBaoCong: false });
  ca(
    'ca ngược doc-mot-lan: vanTayGoi ghi trong chuong.json lệch gói chương dựng lại bị bắt đỏ ở loiTrich',
    kqCh13Lech.ok === false && kqCh13Lech.loiTrich.some((e) => e.includes('chuong.json: vanTayGoi') && e.includes('không khớp gói chương dựng lại')),
    kqCh13Lech.loiTrich,
  );
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

// ── 3. Nếu kho thật đã có data/ho-so-ma/doc-mot-lan/94/ thì kiểm trực tiếp 100% ───────────────────
if (fs.existsSync(path.join(HO_SO_THAT, 'doc-mot-lan', '94'))) {
  const kq94 = kiemDocMotLanChuong('94', { luat: LUAT_THAT, hoSo: HO_SO_THAT, L, bieuMeta, canhBaoCong: true });
  const cliKiem94Tmp = execFileSync(
    process.execPath,
    [path.join(GOC, 'scripts', 'ho-so-ma', 'doc-mot-lan.mjs'), '--chuong', '94', '--kiem'],
    { cwd: os.tmpdir(), env: { ...process.env, HS_DATA_DIR: os.tmpdir() }, encoding: 'utf8' },
  );
  ca(
    `kho thật data/ho-so-ma/doc-mot-lan/94/ đạt chuẩn QT & 100% trích nguyên văn (${kq94.thongKe?.tongCauTrichDaKiem || 0} câu trích, kể cả CLI từ tmpdir + HS_DATA_DIR=tmpdir)`,
    kq94.ok === true
      && cliKiem94Tmp.includes('PASS doc-mot-lan Chương 94: khuôn=0 lỗi, trích=0 lỗi, phủ=0 lỗi')
      && kq94.thongKe?.soBanGhiChuong === 1
      && kq94.thongKe?.soBanGhiNhom === 6
      && kq94.thongKe?.ma8So?.tong === 127
      && kq94.thongKe?.soDiemMoHo >= 1,
    { loiKhuon: kq94.loiKhuon, loiTrich: kq94.loiTrich, loiPhu: kq94.loiPhu, thongKe: kq94.thongKe },
  );
}

ca('kiemTrichNguyenVan chặn nguồn tb: và wco:', !kiemTrichNguyenVan('tb:123#1', 'abc', L).ok && !kiemTrichNguyenVan('wco:9405:1#1', 'abc', L).ok);

// ── 4. Kiểm tự động kéo câu định nghĩa thuật ngữ cùng Phần (vd "thép không gỉ" ở chuong:72:cg:1:e cho 73.26 / Ch.73, không kéo định nghĩa riêng của chương khác) ──
const goi7326Mu = dungGoiNhom('7326', { luat: LUAT_THAT, L, bieuMeta, soanMu: true });
const goiCh73 = dungGoiChuong('73', { luat: LUAT_THAT, L });
const goi7616Mu = dungGoiNhom('7616', { luat: LUAT_THAT, L, bieuMeta, soanMu: true });
const cauIds7326 = new Set(goi7326Mu.cauTrongGoi.map((c) => c.id));
const cauIdsCh73 = new Set(goiCh73.cauTrongGoi.map((c) => c.id));
const cauIds7616 = new Set(goi7616Mu.cauTrongGoi.map((c) => c.id));
ca(
  'goi-nhom(7326) & goi-chuong(73): kèm câu định nghĩa "thép không gỉ" (chuong:72:cg:1:e#1) từ chương 72 cùng Phần XV, chỉ nạp vào luật tham khảo (0 điều kiện tự sinh) và không kéo định nghĩa nội bộ "dây" của Chương 73 sang 7616',
  Array.isArray(goi7326Mu.dinhNghiaCungPhan)
    && goi7326Mu.dinhNghiaCungPhan.some((x) => x.nut === 'chuong:72:cg:1:e' && x.thuatNguKhop.includes('thép không gỉ'))
    && cauIds7326.has('chuong:72:cg:1:e#1')
    && cauIds7326.has('chuong:72:cg:1#1')
    && cauIdsCh73.has('chuong:72:cg:1:e#1')
    && goi7326Mu.hoSoSanCo.daCo.dieuKien.length === 0
    && !cauIds7616.has('chuong:73:cg:2#1'),
  {
    dinhNghia7326: goi7326Mu.dinhNghiaCungPhan?.map((x) => x.nut),
    co72cg1e: cauIds7326.has('chuong:72:cg:1:e#1'),
    co73cg2Trong7616: cauIds7616.has('chuong:73:cg:2#1'),
  },
);

// ── 5. Kiểm hỗ trợ Chương 98 (ưu đãi quốc gia: 41 nhóm, 457 dòng DONG, bỏ qua 4 nút DONG_THIEU_MA khongMa: true) ──
const goiCh98 = dungGoiChuong('98', { luat: LUAT_THAT, L });
let batLoiChuong99 = false;
try { chuanChuong2('99'); } catch { batLoiChuong99 = true; }
ca(
  'goi-chuong(98): hỗ trợ Chương 98 (41 nhóm, phan=null, 0 tb:/wco:) và từ chối chương >= 99',
  chuanChuong2('98') === '98'
    && batLoiChuong99
    && goiCh98.phan === null
    && goiCh98.cacNhom.length === 41
    && goiCh98.cauTrongGoi.every((c) => !/^(?:tb|wco):/.test(c.id)),
  { soNhom: goiCh98.cacNhom.length, phan: goiCh98.phan },
);
if (fs.existsSync(path.join(HO_SO_THAT, 'doc-mot-lan', '98'))) {
  const kq98 = kiemDocMotLanChuong('98', { luat: LUAT_THAT, hoSo: HO_SO_THAT, L, bieuMeta, canhBaoCong: false });
  ca(
    `kho thật data/ho-so-ma/doc-mot-lan/98/ đạt chuẩn QT & 100% trích nguyên văn (41 nhóm, 457 dòng DONG, ${kq98.thongKe?.tongCauTrichDaKiem || 0} câu trích)`,
    kq98.ok === true
      && kq98.thongKe?.soBanGhiChuong === 1
      && kq98.thongKe?.soBanGhiNhom === 41
      && kq98.thongKe?.ma8So?.tong === 457,
    { loiKhuon: kq98.loiKhuon, loiTrich: kq98.loiTrich, loiPhu: kq98.loiPhu, thongKe: kq98.thongKe },
  );
}

console.log(`\n${xanh}/${xanh + do_} passed, ${do_} failed`);
process.exit(do_ ? 1 : 0);
