#!/usr/bin/env node
/**
 * scripts/test-doc-mot-lan-toan-kho.mjs — M-82 (#2483, tự nâng cấp sau #2512):
 * Kiểm máy bắt buộc chạy `kiemDocMotLanChuong` (`--kiem`) trên MỌI chương hiện có
 * trong `data/ho-so-ma/doc-mot-lan/`. Bất kỳ PR nào sửa bộ dựng gói (`goi-chuong.mjs`,
 * `goi-nhom.mjs`, `timCgct`, định nghĩa thuật ngữ cùng Phần...) làm lệch `vanTayGoi`,
 * câu trích nguyên văn hoặc khuôn chuẩn của chương đã gộp sẽ bị đánh đỏ ngay trong CI.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import { kiemDocMotLanChuong, kiemKhoDocMotLan, THU_MUC_DOC_MOT_LAN } from './ho-so-ma/doc-mot-lan.mjs';

const GOC = fileURLToPath(new URL('..', import.meta.url));
const LUAT_THAT = path.join(GOC, 'data', 'luat-goc');
const HO_SO_THAT = path.join(GOC, 'data', 'ho-so-ma');
const DML_ROOT = path.join(HO_SO_THAT, THU_MUC_DOC_MOT_LAN);

let xanh = 0;
let do_ = 0;
function ca(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    const msg = typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet).slice(0, 600);
    console.log(`FAIL ${ten}${msg ? ` — ${msg}` : ''}`);
  }
}

const L = napLuatCong(LUAT_THAT);
const bieuMeta = napBieuMeta(LUAT_THAT);

// 1. Kiểm cấu trúc kho chung doc-mot-lan
const rKho = kiemKhoDocMotLan(HO_SO_THAT);
ca(
  `kiemKhoDocMotLan trên toàn kho thật (${rKho.soTep} tệp, ${rKho.soBanGhiDocMotLan} bản ghi) có 0 lỗi khuôn`,
  rKho.soTep > 0 && rKho.loi.length === 0,
  rKho.loi.slice(0, 10),
);

// 2. Chạy kiemDocMotLanChuong (--kiem) cho MỌI chương hiện có trong data/ho-so-ma/doc-mot-lan/
const danhSachChuong = fs.existsSync(DML_ROOT)
  ? fs.readdirSync(DML_ROOT, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^\d{2}$/.test(e.name))
      .map((e) => e.name)
      .sort()
  : [];

ca('data/ho-so-ma/doc-mot-lan/ có ít nhất 7 chương đã gộp (39, 40, 73, 76, 84, 85, 94)', danhSachChuong.length >= 7, danhSachChuong);

function kiemDongBoDiemMoHoChuong(dmlChuongDir) {
  const tuJson = [];
  const tepJson = fs.readdirSync(dmlChuongDir)
    .filter((f) => f === 'chuong.json' || /^\d{4}\.json$/.test(f))
    .sort();
  for (const tenTep of tepJson) {
    const obj = JSON.parse(fs.readFileSync(path.join(dmlChuongDir, tenTep), 'utf8'));
    for (const m of Array.isArray(obj.diemMoHo) ? obj.diemMoHo : []) {
      tuJson.push({ tep: tenTep, id: String(m?.id ?? '').trim() });
    }
  }
  const jlPath = path.join(dmlChuongDir, 'diem-mo-ho.jsonl');
  const dongJsonl = fs.existsSync(jlPath)
    ? fs.readFileSync(jlPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0)
    : [];
  const tuJsonl = dongJsonl.map((l) => String(JSON.parse(l)?.id ?? '').trim());

  const tapJson = new Set(tuJson.map((x) => x.id).filter(Boolean));
  const tapJsonl = new Set(tuJsonl.filter(Boolean));
  const chiCoTrongJson = [...tapJson].filter((id) => !tapJsonl.has(id)).sort();
  const chiCoTrongJsonl = [...tapJsonl].filter((id) => !tapJson.has(id)).sort();
  const trungIdJson = tuJson.length !== tapJson.size;
  const trungIdJsonl = tuJsonl.length !== tapJsonl.size;

  const ok = tuJson.length === dongJsonl.length
    && !trungIdJson
    && !trungIdJsonl
    && chiCoTrongJson.length === 0
    && chiCoTrongJsonl.length === 0;

  return {
    ok,
    soDiemTrongJson: tuJson.length,
    soDongJsonl: dongJsonl.length,
    trungIdJson,
    trungIdJsonl,
    chiCoTrongJson,
    chiCoTrongJsonl,
  };
}

for (const ch of danhSachChuong) {
  const kq = kiemDocMotLanChuong(ch, {
    luat: LUAT_THAT,
    hoSo: HO_SO_THAT,
    L,
    bieuMeta,
    canhBaoCong: false,
  });
  ca(
    `doc-mot-lan --kiem Chương ${ch}: khớp vanTayGoi + 0 lỗi khuôn/trích/phủ (${kq.thongKe?.tongCauTrichDaKiem || 0} câu trích)`,
    kq.ok === true,
    { loiKhuon: kq.loiKhuon.slice(0, 5), loiTrich: kq.loiTrich.slice(0, 5), loiPhu: kq.loiPhu.slice(0, 5) },
  );

  const dbDmh = kiemDongBoDiemMoHoChuong(path.join(DML_ROOT, ch));
  ca(
    `doc-mot-lan đồng bộ điểm mơ hồ Chương ${ch}: tệp nhóm + chuong.json (${dbDmh.soDiemTrongJson}) = diem-mo-ho.jsonl (${dbDmh.soDongJsonl}) và tập id trùng nhau`,
    dbDmh.ok === true,
    dbDmh,
  );
}

// 3. Điểm mơ hồ là câu hỏi về luật. Lời soát dữ liệu của thợ ("[SOÁT 5 LUẬT ...] phải sửa ...") không được nằm ở các ô mà goi-bac.js
//    đưa cho AI và khách. Các ô nhật ký phản biện (giaiThich, phanBien, lyDo) không ra khỏi kho nên không xét.
const RE_GHI_CHU_THO = /\[\s*so[áa]t(?!\p{L})|(?<!\p{L}|kiểm\s)so[áa]t\s+(?:bảng\s+)?(?:\d+\s+)?luật|SOAT_\d|:soat:/iu;
function dsGhiChuTho(dmlChuongDir) {
  const ra = [];
  const xet = (tenTep, m) => {
    const o = typeof m === 'string' ? { cauHoi: m } : (m || {});
    const chu = [o.id, o.loaiMoHo, o.cauHoi, ...[].concat(o.cachHieu || []), o.phanBien?.cachChot, o.phanBien?.cauHoiKhach, o.chotNguoiDoc?.cauHoiKhach];
    if (chu.some((x) => typeof x === 'string' && RE_GHI_CHU_THO.test(x))) ra.push(`${tenTep}: ${o.id || o.cauHoi}`);
  };
  for (const tenTep of fs.readdirSync(dmlChuongDir).sort()) {
    const noiDung = () => fs.readFileSync(path.join(dmlChuongDir, tenTep), 'utf8');
    if (tenTep === 'diem-mo-ho.jsonl') noiDung().split(/\r?\n/).filter((l) => l.trim()).forEach((l) => xet(tenTep, JSON.parse(l)));
    else if (tenTep === 'chuong.json' || /^\d{4}\.json$/.test(tenTep)) [].concat(JSON.parse(noiDung()).diemMoHo || []).forEach((m) => xet(tenTep, m));
  }
  return ra;
}
const ghiChuTho = danhSachChuong.flatMap((ch) => dsGhiChuTho(path.join(DML_ROOT, ch)).map((x) => `${ch}/${x}`));
ca(`điểm mơ hồ toàn kho không mang lời soát dữ liệu của thợ (${ghiChuTho.length} chỗ)`, ghiChuTho.length === 0, ghiChuTho.slice(0, 10));

// 4. Ca ngược bắt buộc: mô phỏng sửa bộ dựng gói làm đổi vanTayGoi của một chương đã gộp (vd Chương 76) mà quên đóng dấu lại -> phải đỏ
if (danhSachChuong.includes('76')) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dml-all-neg-'));
  try {
    const src76 = path.join(DML_ROOT, '76');
    const dst76 = path.join(tmpDir, THU_MUC_DOC_MOT_LAN, '76');
    fs.mkdirSync(dst76, { recursive: true });
    for (const f of fs.readdirSync(src76)) {
      fs.copyFileSync(path.join(src76, f), path.join(dst76, f));
    }
    const p7614 = path.join(dst76, '7614.json');
    const obj7614 = JSON.parse(fs.readFileSync(p7614, 'utf8'));
    obj7614.nhom.vanTayGoi = '1'.repeat(64);
    fs.writeFileSync(p7614, `${JSON.stringify(obj7614, null, 2)}\n`, 'utf8');

    const kqNeg = kiemDocMotLanChuong('76', {
      luat: LUAT_THAT,
      hoSo: tmpDir,
      nghienCuu: null,
      L,
      bieuMeta,
      canhBaoCong: false,
    });
    ca(
      'ca ngược (#2483): bộ dựng gói đổi làm lệch nhom.vanTayGoi ở chương đã gộp (7614.json) bị chặn đỏ ngay',
      kqNeg.ok === false && kqNeg.loiTrich.some((e) => e.includes('7614.json: nhom.vanTayGoi') && e.includes('không khớp gói nhóm dựng lại')),
      kqNeg.loiTrich,
    );

    // Ca ngược (#1922): xoá một dòng trong diem-mo-ho.jsonl thì phép kiểm đồng bộ điểm mơ hồ phải báo đỏ ngay
    const jl76 = path.join(dst76, 'diem-mo-ho.jsonl');
    const lines76 = fs.readFileSync(jl76, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
    const idBiXoa = JSON.parse(lines76[lines76.length - 1]).id;
    fs.writeFileSync(jl76, `${lines76.slice(0, -1).join('\n')}\n`, 'utf8');
    const dbNeg = kiemDongBoDiemMoHoChuong(dst76);
    ca(
      'ca ngược (#1922): xoá một dòng trong diem-mo-ho.jsonl làm lệch số lượng và tập id bị chặn đỏ ngay',
      dbNeg.ok === false
        && dbNeg.soDiemTrongJson === lines76.length
        && dbNeg.soDongJsonl === lines76.length - 1
        && dbNeg.chiCoTrongJson.length === 1
        && dbNeg.chiCoTrongJson[0] === idBiXoa,
      dbNeg,
    );

    // Ca ngược: ghi chú thợ dạng object, dạng chuỗi, hoặc chỉ lộ ở nhãn loại đều phải bị bắt; chữ "kiểm soát" của luật thì không
    obj7614.diemMoHo = [
      '[SOÁT 5 LUẬT — LUẬT 3 — SỬA] Trong dieu-kien.jsonl có phải sửa không?',
      { id: 'dmh:7614:a', cauHoi: 'Soát Luật 2 trên nhóm 76.14: điều kiện loại trừ gắn sai nút?' },
      { id: 'dmh:7614:b', loaiMoHo: 'SOAT_5_LUAT_LUAT_2', cauHoi: 'Hàng nào thuộc nhóm này?' },
      { id: 'dmh:7614:c', cauHoi: 'Tiền chất thuộc diện kiểm soát luật định xếp vào dòng nào?' },
    ];
    fs.writeFileSync(p7614, `${JSON.stringify(obj7614, null, 2)}\n`, 'utf8');
    const gctNeg = dsGhiChuTho(dst76);
    ca('ca ngược: ghi chú thợ chen vào diemMoHo bị bắt đủ 3 kiểu, chữ "kiểm soát" của luật không bị bắt', gctNeg.length === 3, gctNeg);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

console.log(`\ntest-doc-mot-lan-toan-kho: ${xanh}/${xanh + do_} passed, ${do_} failed`);
process.exit(do_ ? 1 : 0);
