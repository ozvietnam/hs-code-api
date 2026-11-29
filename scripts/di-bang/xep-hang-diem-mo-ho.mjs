#!/usr/bin/env node
// scripts/di-bang/xep-hang-diem-mo-ho.mjs — M-83 (#2514, lô 2 việc 3):
// Chỉ đọc và đếm toàn bộ DIEM_MO_HO của các chương đã gộp trên main (không sửa dữ liệu doc-mot-lan/),
// xếp hạng giảm dần theo số mã 8 số nằm dưới mỗi nút và tách riêng 3 nhóm kết luận:
//   - CHƯA ĐỦ DỮ KIỆN
//   - CHỐT KÈM GIẢ ĐỊNH
//   - CHỐT
//
// Cách dùng:
//   node scripts/di-bang/xep-hang-diem-mo-ho.mjs            # xuất docs/di-bang/diem-mo-ho-xep-hang.{json,md}
//   node scripts/di-bang/xep-hang-diem-mo-ho.mjs --kiem     # kiểm khớp tệp đã ghi & số đối chiếu 85.01 (8 điểm, 61 mã 8 số)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LUAT_GOC_MAC_DINH = path.join(ROOT, 'data/luat-goc');
const DOC_MOT_LAN_MAC_DINH = path.join(ROOT, 'data/ho-so-ma/doc-mot-lan');
const JSON_MAC_DINH = path.join(ROOT, 'docs/di-bang/diem-mo-ho-xep-hang.json');
const MD_MAC_DINH = path.join(ROOT, 'docs/di-bang/diem-mo-ho-xep-hang.md');

export const BA_NHOM_KET_LUAN = Object.freeze([
  'CHƯA ĐỦ DỮ KIỆN',
  'CHỐT KÈM GIẢ ĐỊNH',
  'CHỐT',
]);

const gon = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const sachMd = (s) => gon(s).replace(/\|/g, '\\|').replace(/%/g, ' phần trăm');

/** Dựng cây cha -> con từ data/luat-goc/bieu.jsonl để tính chính xác tập mã 8 số nằm dưới mọi nút. */
export function napCayMa8(luatDir = LUAT_GOC_MAC_DINH) {
  const bieuPath = path.join(luatDir, 'bieu.jsonl');
  const conTheoCha = new Map();
  const ma8TheoChuong = new Map();
  const tenTheoNut = new Map();
  const tatCaMa8 = new Set();

  for (const line of fs.readFileSync(bieuPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const o = JSON.parse(line);
    if (!o.id) continue;
    if (o.ten) tenTheoNut.set(o.id, gon(o.ten));
    if (o.cha) {
      if (!conTheoCha.has(o.cha)) conTheoCha.set(o.cha, []);
      conTheoCha.get(o.cha).push(o.id);
    }
    if (/^bieu:\d{8}$/.test(o.id)) {
      tatCaMa8.add(o.id);
      const ch = o.id.slice(5, 7);
      if (!ma8TheoChuong.has(ch)) ma8TheoChuong.set(ch, new Set());
      ma8TheoChuong.get(ch).add(o.id);
    }
  }

  const cache = new Map();
  function layTapMa8DuoiNut(nut) {
    if (cache.has(nut)) return cache.get(nut);
    const out = new Set();
    if (tatCaMa8.has(nut)) {
      out.add(nut);
    } else if (/^chuong:\d{2}$/.test(nut)) {
      const ch = nut.slice(7, 9);
      for (const m of ma8TheoChuong.get(ch) || []) out.add(m);
    } else if (conTheoCha.has(nut)) {
      const stack = [...conTheoCha.get(nut)];
      while (stack.length) {
        const cur = stack.pop();
        if (tatCaMa8.has(cur)) out.add(cur);
        const children = conTheoCha.get(cur);
        if (children) for (const c of children) stack.push(c);
      }
    } else if (/^bieu:\d{4,7}$/.test(nut)) {
      // Dự phòng theo tiền tố nếu nút trung gian không có cạnh con trực tiếp
      const prefix = nut;
      const ch = nut.slice(5, 7);
      for (const m of ma8TheoChuong.get(ch) || []) {
        if (m.startsWith(prefix)) out.add(m);
      }
    }
    cache.set(nut, out);
    return out;
  }

  return { layTapMa8DuoiNut, ma8TheoChuong, tenTheoNut };
}

function suyNhom4(nut, nhomField) {
  if (nhomField && /^bieu:\d{4}$/.test(nhomField)) return nhomField;
  const m = /^bieu:(\d{4})/.exec(String(nut || ''));
  return m ? `bieu:${m[1]}` : null;
}

/** Đọc chỉ-đọc toàn bộ DIEM_MO_HO của các chương có trong doc-mot-lan/ và xếp hạng theo số mã 8 số bị ảnh hưởng. */
export function xepHangDiemMoHo({
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
} = {}) {
  const { layTapMa8DuoiNut, ma8TheoChuong } = napCayMa8(luatDir);
  const chuongs = fs.readdirSync(docMotLanDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{2}$/.test(e.name))
    .map((e) => e.name)
    .sort();

  const tatCa = [];
  const theoChuong = [];
  const theoNhomMap = new Map();

  for (const ch of chuongs) {
    const dmhPath = path.join(docMotLanDir, ch, 'diem-mo-ho.jsonl');
    const tongMa8Chuong = (ma8TheoChuong.get(ch) || new Set()).size;
    const tkCh = {
      chuong: ch,
      tongMa8: tongMa8Chuong,
      tongDiemMoHo: 0,
      soChuaDuDuKien: 0,
      soChotKemGiaDinh: 0,
      soChot: 0,
      coCauHoiKhach: 0,
      khongCauHoiKhach: 0,
      soMa8BiChanBoiChuaDuDuKien: 0,
    };
    const ma8BiChanSet = new Set();

    if (fs.existsSync(dmhPath)) {
      const lines = fs.readFileSync(dmhPath, 'utf8').split(/\r?\n/).filter((l) => l.trim());
      for (const line of lines) {
        const o = JSON.parse(line);
        const ketLuan = gon(o.chotNguoiDoc?.ketLuanCuoi || o.ketLuan || '');
        const q = o.chotNguoiDoc?.cauHoiKhach ?? o.cauHoiKhach;
        const coCauHoiKhach = typeof q === 'string' && gon(q).length > 0;
        const tapMa8 = layTapMa8DuoiNut(o.nut);
        const soMa8AnhHuong = tapMa8.size;
        const nhom4 = suyNhom4(o.nut, o.nhom);

        const rec = {
          id: o.id,
          chuong: ch,
          nhom: nhom4,
          nut: o.nut,
          ketLuan,
          soMa8AnhHuong,
          coCauHoiKhach,
          loaiMoHo: o.loaiMoHo || null,
          cauHoi: gon(o.cauHoi || '').slice(0, 220),
        };
        tatCa.push(rec);

        tkCh.tongDiemMoHo += 1;
        if (ketLuan === 'CHƯA ĐỦ DỮ KIỆN') {
          tkCh.soChuaDuDuKien += 1;
          for (const m of tapMa8) ma8BiChanSet.add(m);
        } else if (ketLuan === 'CHỐT KÈM GIẢ ĐỊNH') {
          tkCh.soChotKemGiaDinh += 1;
        } else if (ketLuan === 'CHỐT') {
          tkCh.soChot += 1;
        }
        if (coCauHoiKhach) tkCh.coCauHoiKhach += 1;
        else tkCh.khongCauHoiKhach += 1;

        if (nhom4) {
          if (!theoNhomMap.has(nhom4)) {
            theoNhomMap.set(nhom4, {
              nhom: nhom4,
              chuong: ch,
              soMa8: layTapMa8DuoiNut(nhom4).size,
              soDiemMoHo: 0,
              soChuaDuDuKien: 0,
              soChotKemGiaDinh: 0,
              soChot: 0,
              coCauHoiKhach: 0,
              ma8BiChanSet: new Set(),
            });
          }
          const nh = theoNhomMap.get(nhom4);
          nh.soDiemMoHo += 1;
          if (ketLuan === 'CHƯA ĐỦ DỮ KIỆN') {
            nh.soChuaDuDuKien += 1;
            for (const m of tapMa8) nh.ma8BiChanSet.add(m);
          } else if (ketLuan === 'CHỐT KÈM GIẢ ĐỊNH') {
            nh.soChotKemGiaDinh += 1;
          } else if (ketLuan === 'CHỐT') {
            nh.soChot += 1;
          }
          if (coCauHoiKhach) nh.coCauHoiKhach += 1;
        }
      }
    }

    tkCh.soMa8BiChanBoiChuaDuDuKien = ma8BiChanSet.size;
    theoChuong.push(tkCh);
  }

  const cmpGiam = (a, b) =>
    (b.soMa8AnhHuong - a.soMa8AnhHuong)
    || a.chuong.localeCompare(b.chuong)
    || a.nut.localeCompare(b.nut)
    || a.id.localeCompare(b.id);

  const theoKetLuan = {
    'CHƯA ĐỦ DỮ KIỆN': tatCa.filter((x) => x.ketLuan === 'CHƯA ĐỦ DỮ KIỆN').sort(cmpGiam),
    'CHỐT KÈM GIẢ ĐỊNH': tatCa.filter((x) => x.ketLuan === 'CHỐT KÈM GIẢ ĐỊNH').sort(cmpGiam),
    'CHỐT': tatCa.filter((x) => x.ketLuan === 'CHỐT').sort(cmpGiam),
  };

  const khac = tatCa.filter((x) => !BA_NHOM_KET_LUAN.includes(x.ketLuan));

  const theoNhom = [...theoNhomMap.values()]
    .map((x) => ({
      nhom: x.nhom,
      chuong: x.chuong,
      soMa8: x.soMa8,
      soDiemMoHo: x.soDiemMoHo,
      soChuaDuDuKien: x.soChuaDuDuKien,
      soChotKemGiaDinh: x.soChotKemGiaDinh,
      soChot: x.soChot,
      coCauHoiKhach: x.coCauHoiKhach,
      soMa8BiChanBoiChuaDuDuKien: x.ma8BiChanSet.size,
    }))
    .sort((a, b) =>
      (b.soMa8BiChanBoiChuaDuDuKien - a.soMa8BiChanBoiChuaDuDuKien)
      || (b.soDiemMoHo - a.soDiemMoHo)
      || a.nhom.localeCompare(b.nhom));

  const doiChieu8501 = theoNhom.find((x) => x.nhom === 'bieu:8501') || null;

  return {
    tongQuan: {
      soChuong: chuongs.length,
      chuongs,
      tongMa8: theoChuong.reduce((s, c) => s + c.tongMa8, 0),
      tongDiemMoHo: tatCa.length,
      soChuaDuDuKien: theoKetLuan['CHƯA ĐỦ DỮ KIỆN'].length,
      soChotKemGiaDinh: theoKetLuan['CHỐT KÈM GIẢ ĐỊNH'].length,
      soChot: theoKetLuan['CHỐT'].length,
      soKetLuanLa: khac.length,
      coCauHoiKhach: tatCa.filter((x) => x.coCauHoiKhach).length,
      khongCauHoiKhach: tatCa.filter((x) => !x.coCauHoiKhach).length,
      doiChieu8501: doiChieu8501
        ? { nhom: doiChieu8501.nhom, soDiemMoHo: doiChieu8501.soDiemMoHo, soMa8: doiChieu8501.soMa8 }
        : null,
    },
    theoChuong,
    theoNhom,
    theoKetLuan,
  };
}

/** Sinh nội dung Markdown sạch (0 ký hiệu phần trăm) từ dữ liệu xếp hạng. */
export function taoBaoCaoMarkdown(kq) {
  const { tongQuan: tq, theoChuong, theoNhom, theoKetLuan } = kq;
  const lines = [];
  lines.push(`# Bảng Xếp Hạng Điểm Mơ Hồ — ${tq.soChuong} Chương M-82 Trên \`main\``);
  lines.push('');
  lines.push('> Tự động sinh chỉ-đọc bởi `node scripts/di-bang/xep-hang-diem-mo-ho.mjs` (không sửa dữ liệu trong `data/ho-so-ma/doc-mot-lan/`).');
  lines.push(`> Toàn bộ dữ liệu chi tiết \`${tq.tongDiemMoHo}\` bản ghi nằm tại [\`docs/di-bang/diem-mo-ho-xep-hang.json\`](./diem-mo-ho-xep-hang.json).`);
  lines.push('');
  lines.push(`## 1. Tổng quan toàn kho (${tq.soChuong} chương)`);
  lines.push('');
  lines.push(`- **Số chương đã đọc:** \`${tq.soChuong}\` (${tq.chuongs.join(', ')})`);
  lines.push(`- **Tổng số mã 8 số thuộc 16 chương:** \`${tq.tongMa8}\``);
  lines.push(`- **Tổng số điểm mơ hồ (\`DIEM_MO_HO\`):** \`${tq.tongDiemMoHo}\``);
  lines.push(`  - \`CHƯA ĐỦ DỮ KIỆN\`: **\`${tq.soChuaDuDuKien}\`**`);
  lines.push(`  - \`CHỐT KÈM GIẢ ĐỊNH\`: **\`${tq.soChotKemGiaDinh}\`**`);
  lines.push(`  - \`CHỐT\`: **\`${tq.soChot}\`**`);
  lines.push(`- **Trạng thái \`cauHoiKhach\`:** có câu hỏi = \`${tq.coCauHoiKhach}\` · không có câu hỏi = \`${tq.khongCauHoiKhach}\``);
  if (tq.doiChieu8501) {
    lines.push(`- **Ca đối chiếu QT (\`bieu:8501\`):** \`${tq.doiChieu8501.soDiemMoHo}\` điểm mơ hồ · \`${tq.doiChieu8501.soMa8}\` mã 8 số (khớp tay \`8\` điểm và \`61\` mã 8 số).`);
  }
  lines.push('');
  lines.push('## 2. Thống kê theo từng chương');
  lines.push('');
  lines.push('| Chương | Tổng mã 8 số | Tổng `DIEM_MO_HO` | `CHƯA ĐỦ DỮ KIỆN` | `CHỐT KÈM GIẢ ĐỊNH` | `CHỐT` | Có `cauHoiKhach` | Không `cauHoiKhach` | Mã 8 số dưới `CHƯA ĐỦ DỮ KIỆN` |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const c of theoChuong) {
    lines.push(`| **${c.chuong}** | ${c.tongMa8} | ${c.tongDiemMoHo} | ${c.soChuaDuDuKien} | ${c.soChotKemGiaDinh} | ${c.soChot} | ${c.coCauHoiKhach} | ${c.khongCauHoiKhach} | ${c.soMa8BiChanBoiChuaDuDuKien} |`);
  }
  lines.push('');
  lines.push('## 3. Top 30 nhóm 4 số có nhiều mã 8 số nằm dưới `CHƯA ĐỦ DỮ KIỆN` nhất');
  lines.push('');
  lines.push('| Hạng | Nhóm | Chương | Mã 8 số của nhóm | Mã 8 số dưới `CHƯA ĐỦ DỮ KIỆN` | Tổng `DIEM_MO_HO` | `CHƯA ĐỦ DỮ KIỆN` | `CHỐT KÈM GIẢ ĐỊNH` | `CHỐT` |');
  lines.push('|---:|---|---|---:|---:|---:|---:|---:|---:|');
  theoNhom.slice(0, 30).forEach((n, idx) => {
    lines.push(`| ${idx + 1} | \`${n.nhom}\` | ${n.chuong} | ${n.soMa8} | **${n.soMa8BiChanBoiChuaDuDuKien}** | ${n.soDiemMoHo} | ${n.soChuaDuDuKien} | ${n.soChotKemGiaDinh} | ${n.soChot} |`);
  });

  const renderBangDiem = (tieuDe, arr, gioiHan = 0) => {
    lines.push('');
    lines.push(tieuDe);
    lines.push('');
    const slice = gioiHan > 0 ? arr.slice(0, gioiHan) : arr;
    lines.push('| Hạng | Chương | Nút | Mã 8 số dưới nút | `cauHoiKhach` | Mã điểm (`id`) | Tóm tắt câu hỏi mơ hồ |');
    lines.push('|---:|---|---|---:|---|---|---|');
    slice.forEach((x, idx) => {
      lines.push(`| ${idx + 1} | ${x.chuong} | \`${x.nut}\` | **${x.soMa8AnhHuong}** | ${x.coCauHoiKhach ? 'CÓ' : 'KHÔNG'} | \`${x.id}\` | ${sachMd(x.cauHoi).slice(0, 140)} |`);
    });
    if (gioiHan > 0 && arr.length > gioiHan) {
      lines.push('');
      lines.push(`*(Hiển thị ${gioiHan}/${arr.length} điểm có số mã 8 số bị ảnh hưởng lớn nhất; toàn bộ ${arr.length} điểm được lưu đầy đủ trong \`docs/di-bang/diem-mo-ho-xep-hang.json\`.)*`);
    }
  };

  renderBangDiem(`## 4. Nhóm kết luận \`CHƯA ĐỦ DỮ KIỆN\` (${theoKetLuan['CHƯA ĐỦ DỮ KIỆN'].length} điểm — Top 50 theo số mã 8 số)`, theoKetLuan['CHƯA ĐỦ DỮ KIỆN'], 50);
  renderBangDiem(`## 5. Nhóm kết luận \`CHỐT KÈM GIẢ ĐỊNH\` (đủ ${theoKetLuan['CHỐT KÈM GIẢ ĐỊNH'].length} điểm)`, theoKetLuan['CHỐT KÈM GIẢ ĐỊNH'], 0);
  renderBangDiem(`## 6. Nhóm kết luận \`CHỐT\` (đủ ${theoKetLuan['CHỐT'].length} điểm)`, theoKetLuan['CHỐT'], 0);

  return lines.join('\n') + '\n';
}

/** Kiểm tất định kết quả xếp hạng và tính khớp với tệp đã ghi trên đĩa. */
export function kiemXepHangDiemMoHo({
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
  jsonPath = JSON_MAC_DINH,
  mdPath = MD_MAC_DINH,
} = {}) {
  const loi = [];
  const kq = xepHangDiemMoHo({ luatDir, docMotLanDir });
  const tq = kq.tongQuan;

  if (tq.soKetLuanLa > 0) loi.push(`Có ${tq.soKetLuanLa} điểm mơ hồ mang kết luận ngoài 3 nhóm chuẩn`);
  if (tq.soChuaDuDuKien + tq.soChotKemGiaDinh + tq.soChot !== tq.tongDiemMoHo) {
    loi.push('Tổng 3 nhóm kết luận không khớp tongDiemMoHo');
  }
  if (!tq.doiChieu8501 || tq.doiChieu8501.soDiemMoHo !== 8 || tq.doiChieu8501.soMa8 !== 61) {
    loi.push(`Lệch ca đối chiếu QT bieu:8501 (cần 8 điểm và 61 mã 8 số, nhận ${JSON.stringify(tq.doiChieu8501)})`);
  }
  for (const nhomKl of BA_NHOM_KET_LUAN) {
    const arr = kq.theoKetLuan[nhomKl];
    for (let i = 0; i < arr.length; i += 1) {
      if (arr[i].soMa8AnhHuong < 1) loi.push(`${arr[i].id} (${arr[i].nut}): soMa8AnhHuong = ${arr[i].soMa8AnhHuong} < 1`);
      if (i > 0 && arr[i].soMa8AnhHuong > arr[i - 1].soMa8AnhHuong) {
        loi.push(`${nhomKl}: thứ tự xếp giảm dần bị gãy tại vị trí ${i}`);
      }
    }
  }

  const expectedJson = JSON.stringify(kq, null, 2) + '\n';
  const expectedMd = taoBaoCaoMarkdown(kq);
  if (/%/.test(expectedMd)) loi.push('Báo cáo Markdown chứa ký hiệu phần trăm');

  if (!fs.existsSync(jsonPath)) loi.push(`Thiếu tệp ${jsonPath}`);
  else if (fs.readFileSync(jsonPath, 'utf8') !== expectedJson) loi.push(`${jsonPath} lệch so với dữ liệu doc-mot-lan hiện hành`);

  if (!fs.existsSync(mdPath)) loi.push(`Thiếu tệp ${mdPath}`);
  else if (fs.readFileSync(mdPath, 'utf8') !== expectedMd) loi.push(`${mdPath} lệch so với dữ liệu doc-mot-lan hiện hành`);

  return { ok: loi.length === 0, loi, tongQuan: tq };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--kiem')) {
    const r = kiemXepHangDiemMoHo();
    const tq = r.tongQuan;
    console.log(`${r.ok ? 'PASS' : 'FAIL'} xep-hang-diem-mo-ho (${tq.soChuong} chương, ${tq.tongDiemMoHo} điểm mơ hồ: CHƯA ĐỦ DỮ KIỆN=${tq.soChuaDuDuKien}, CHỐT KÈM GIẢ ĐỊNH=${tq.soChotKemGiaDinh}, CHỐT=${tq.soChot} | 85.01=${tq.doiChieu8501?.soDiemMoHo}/${tq.doiChieu8501?.soMa8}): ${r.loi.length} lỗi`);
    for (const e of r.loi) console.log(`  ✗ ${e}`);
    process.exit(r.ok ? 0 : 1);
  }

  const kq = xepHangDiemMoHo();
  fs.mkdirSync(path.dirname(JSON_MAC_DINH), { recursive: true });
  fs.writeFileSync(JSON_MAC_DINH, JSON.stringify(kq, null, 2) + '\n', 'utf8');
  fs.writeFileSync(MD_MAC_DINH, taoBaoCaoMarkdown(kq), 'utf8');
  const r = kiemXepHangDiemMoHo();
  const tq = r.tongQuan;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} xuất & kiểm xep-hang-diem-mo-ho: ${tq.soChuong} chương · ${tq.tongDiemMoHo} điểm mơ hồ (CHƯA ĐỦ DỮ KIỆN=${tq.soChuaDuDuKien} · CHỐT KÈM GIẢ ĐỊNH=${tq.soChotKemGiaDinh} · CHỐT=${tq.soChot}) | 85.01: ${tq.doiChieu8501?.soDiemMoHo} điểm / ${tq.doiChieu8501?.soMa8} mã 8 số`);
  for (const e of r.loi) console.log(`  ✗ ${e}`);
  process.exit(r.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
