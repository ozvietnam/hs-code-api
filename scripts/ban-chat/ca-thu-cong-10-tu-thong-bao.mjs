#!/usr/bin/env node
/**
 * scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs — biến thông báo kết quả phân loại (nửa đúc, còn hiệu lực) thành CA THỬ của
 * cổng 10 DÒ (ADR-0007 mục 4, ADR-0023 mục 6). Phần so và phần dò bảng tất định, 0 LLM.
 *
 *   --tao-vao=<vao.jsonl> [nhóm ...]
 *        Dựng đầu vào cho hai phiếu đọc: mỗi thông báo kèm câu hỏi (cauHoi) của mọi điều kiện nằm trong các bảng anh em trên
 *        đường từ nhóm 4 số tới mã thông báo kết luận. Chỉ nhóm đã có bảng anh em (data/ho-so-ma/bang-anh-em/).
 *        Chạy phiếu bằng scripts/ban-chat/doc-thong-bao-gpu.mjs --vao=... như phiếu đọc theo sổ tay.
 *   --ghi-vao-nen=<vao.json> [nhóm ...]
 *        Lưu đầu vào của lượt, dạng nén (không kèm chữ thông báo), để báo cáo của lượt tái lập được về sau.
 *   --vao-nen=<vao.json> --phieu-1=<a.jsonl> --phieu-2=<b.jsonl> [--ghi-ket-qua=<json>] [--ket-qua-da-luu=<json>]
 *        [--ra=<kq.json>] [--bao-cao=<md>] [--ra-vi-du=<thư mục>]
 *        So hai phiếu: câu trả lời chỉ được nhận khi hai phiếu cùng nhãn và cùng có câu trích nguyên văn. Câu được nhận thành
 *        ganDieuKien (có = true, không = false); câu còn lại để trống. Rồi cho từng ca chạy qua bảng bằng chính cổng 10
 *        (scripts/ho-so-ma/cong.mjs). Ca tới đúng mã thông báo kết luận là ca thử đạt; ca lệch đích là việc cho người soát bảng.
 *
 * Thông báo là văn bản cá biệt: ca thử chỉ để dò bảng, không bao giờ là điều kiện đóng. Thông báo nửa thử và thông báo đã bị
 * thay thế không vào đây. Không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GOC } from '../lib-luat.mjs';
import { thongBaoNuaDucConHieuLuc, CA_BAY, NHOM_THU } from './doc-thong-bao-gpu.mjs';
import { soMotDieuKien, nenVao, moVao } from './so-hai-phieu-thong-bao.mjs';

const THU_MUC = path.join(GOC, 'data/ho-so-ma');
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));
const chuSo = (id) => String(id || '').replace(/^bieu:/, '');
const gon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const TRAN_CAU_HOI = 60;
export const KET_QUA_DO = ['DUNG_DICH', 'THIEU_DU_KIEN', 'LECH_DICH', 'CHONG_LAP', 'NGOAI_PHAM_VI', 'KHAC', 'THIEU_PHIEU'];

/** Nhóm thử nào đã có bảng anh em. */
export function nhomCoBang(cacNhom = NHOM_THU) {
  return cacNhom.filter((n) => {
    const tep = path.join(THU_MUC, 'bang-anh-em', `${n.slice(0, 2)}.jsonl`);
    return fs.existsSync(tep) && docJsonl(tep).some((b) => b.cha === `bieu:${n}`);
  });
}

/** Các câu hỏi trên đường từ nhóm tới mã 8 số: mọi điều kiện của các bảng anh em có cha là tiền tố của mã. */
export function cauHoiTrenDuong(nhom, ma8, kho = null) {
  const ch = nhom.slice(0, 2);
  const bang = (kho && kho.bang) || docJsonl(path.join(THU_MUC, 'bang-anh-em', `${ch}.jsonl`));
  const dk = (kho && kho.dk) || new Map(docJsonl(path.join(THU_MUC, 'dieu-kien', `${ch}.jsonl`)).filter((x) => x.loai === 'DIEU_KIEN').map((x) => [x.id, x]));
  const ids = [];
  const them = (id) => { if (id && !ids.includes(id)) ids.push(id); };
  for (const b of bang) {
    const so = chuSo(b.cha);
    if (!/^\d+$/.test(so) || !so.startsWith(nhom) || !ma8.startsWith(so)) continue;
    for (const c of b.chuoiCha || []) for (const id of c.dieuKienIds || []) them(id);
    for (const ae of b.anhEm || []) for (const id of ae.dieuKienIds || []) them(id);
  }
  return ids.map((id) => dk.get(id)).filter((x) => x && gon(x.cauHoi)).map((x) => ({
    dk: x.id, bac: chuSo(x.nut).length, ma: chuSo(x.nut), menhDe: `Câu trả lời là CÓ cho câu hỏi sau về hàng: ${gon(x.cauHoi)}`.slice(0, 600), yeuCau: true, loaiKhac: false, phu: x.phu === true,
    trichLuat: gon(x.trich).slice(0, 300) || null, nguon: x.nguon || null,
  }));
}

export function taoVao(cacNhom = NHOM_THU) {
  const coBang = nhomCoBang(cacNhom);
  const dong = []; const boQua = { nhomChuaCoBang: cacNhom.filter((n) => !coBang.includes(n)), khongCoCauHoi: 0, quaNhieuCauHoi: 0 };
  for (const nhom of coBang) {
    const ch = nhom.slice(0, 2);
    const kho = { bang: docJsonl(path.join(THU_MUC, 'bang-anh-em', `${ch}.jsonl`)), dk: new Map(docJsonl(path.join(THU_MUC, 'dieu-kien', `${ch}.jsonl`)).filter((x) => x.loai === 'DIEU_KIEN').map((x) => [x.id, x])) };
    for (const t of thongBaoNuaDucConHieuLuc(nhom).ds) {
      const dieuKien = cauHoiTrenDuong(nhom, t.ma, kho);
      if (dieuKien.length === 0) { boQua.khongCoCauHoi += 1; continue; }
      if (dieuKien.length > TRAN_CAU_HOI) { boQua.quaNhieuCauHoi += 1; continue; }
      dong.push({ id: `${t.so}|${t.ma}`, soTb: t.so, ngay: t.ngay, nhom, ma: t.ma, chu: t.chu, dieuKien });
    }
  }
  for (const b of CA_BAY) dong.push({ id: b.id, soTb: null, ngay: null, nhom: null, ma: null, chu: b.chu, dieuKien: b.dieuKien });
  return { dong, boQua };
}

/** So hai phiếu rồi dựng ca thử cổng 10 cho từng thông báo. Tất định. */
export function dungCaThu(vao, phieu1, phieu2) {
  const a = new Map(phieu1.map((x) => [x.id, x])); const b = new Map(phieu2.map((x) => [x.id, x]));
  const theo = (p) => new Map(((p && !p.loi && Array.isArray(p.danhGia)) ? p.danhGia : []).map((g) => [g.dk, g]));
  return vao.filter((d) => d.soTb).map((d) => {
    const m1 = theo(a.get(d.id)); const m2 = theo(b.get(d.id));
    const so = d.dieuKien.map((dk) => soMotDieuKien(dk, d.chu, m1.get(dk.dk), m2.get(dk.dk)));
    const ganDieuKien = {};
    for (const x of so) { if (x.chot === 'THOA') ganDieuKien[x.dk] = true; else if (x.chot === 'TRAI') ganDieuKien[x.dk] = false; }
    return {
      id: d.id, soTb: d.soTb, ngay: d.ngay, nhom: d.nhom, ma: d.ma, thieuPhieu: m1.size === 0 || m2.size === 0,
      soCauHoi: so.length, soDaGan: Object.keys(ganDieuKien).length, soLechPhieu: so.filter((x) => x.chot === 'LECH_PHIEU').length,
      // Một phiếu trả lời KHÔNG, phiếu kia nói thông báo không nêu: thường là điều kiện phủ định mà thông báo không nói thẳng.
      soMotKhongMotKhongNeu: so.filter((x) => x.chot === 'LECH_PHIEU' && Array.isArray(x.phieu) && x.phieu.includes('TRAI') && x.phieu.includes('KHONG_NEU')).length,
      soKhongNeu: so.filter((x) => x.chot === 'KHONG_NEU').length,
      viDu: { ma: d.soTb, trich: `tb:${d.id}`, cha: `bieu:${d.nhom}`, ganDieuKien, dich: `bieu:${d.ma}` },
    };
  });
}

/** Đọc một dòng lỗi của cổng 10 thành kết quả dò. */
export function docLoiCong10(dong) {
  const m = /bảng trả ([A-Z_]+) \(([^)]*)\)/.exec(String(dong));
  if (!m) return { ketQua: 'KHAC', chiTiet: String(dong).slice(0, 300) };
  const tt = m[1];
  if (tt === 'RE_NHANH') return { ketQua: 'THIEU_DU_KIEN', thieu: m[2].split(',').map((x) => x.trim()).filter(Boolean) };
  if (tt === 'DICH' || tt === 'DUNG_NUT') return { ketQua: 'LECH_DICH', bangTra: m[2].trim() };
  if (tt === 'CHONG_LAP') return { ketQua: 'CHONG_LAP', ungVien: m[2].split(',').map((x) => x.trim()).filter(Boolean) };
  if (tt === 'NGOAI_PHAM_VI') return { ketQua: 'NGOAI_PHAM_VI' };
  return { ketQua: 'KHAC', chiTiet: `${tt} (${m[2]})` };
}

/**
 * Cho các ca chạy qua bảng bằng chính cổng 10 DÒ, một lần gọi cho mọi nhóm. Cổng 10 chỉ in dòng lỗi cho ca không tới đích,
 * nên mỗi dòng lỗi phải khớp đúng một ca; dòng lỗi không khớp ca nào thì dừng hẳn, không đoán ca đó là đạt.
 */
export async function doQuaBang(caThu) {
  const { chayCong } = await import('../ho-so-ma/cong.mjs');
  const chay = caThu.filter((c) => !c.thieuPhieu);
  if (new Set(chay.map((c) => c.viDu.trich)).size !== chay.length) throw new Error('ca thử trùng trich, không ghép được với dòng lỗi của cổng 10');
  const nhom = [...new Set(chay.map((c) => c.nhom))].sort();
  const loi = chay.length ? (chayCong({ phamVi: nhom, cong: [10], viDu: chay.map((c) => c.viDu) }).cong[10].loi || []).map(String) : [];
  const daDung = new Set();
  const ra = caThu.map((c) => {
    if (c.thieuPhieu) return { ...c, ketQua: 'THIEU_PHIEU' };
    const k = loi.findIndex((l, j) => !daDung.has(j) && l.includes(`"${c.viDu.trich}"`));
    if (k < 0) return { ...c, ketQua: 'DUNG_DICH' };
    daDung.add(k);
    return { ...c, ...docLoiCong10(loi[k]) };
  });
  if (daDung.size !== loi.length) throw new Error(`cổng 10 in ${loi.length} dòng lỗi nhưng chỉ ghép được ${daDung.size} ca: ${loi.filter((_, j) => !daDung.has(j)).slice(0, 2).join(' / ')}`);
  return ra;
}

/** Dựng ca thử từ đầu vào đã lưu của lượt và hai tệp phiếu (tất định, chưa chạy qua bảng). */
export async function caThuTuLuot(tepVaoNen, tepPhieu1, tepPhieu2) {
  const nen = JSON.parse(fs.readFileSync(tepVaoNen, 'utf8'));
  const dong = await moVao(nen);
  const ph1 = docJsonl(tepPhieu1); const ph2 = docJsonl(tepPhieu2);
  const hoi = {};
  for (const x of Object.values(nen.dieuKien)) hoi[x.dk] = { cauHoi: x.menhDe.replace(/^Câu trả lời là CÓ cho câu hỏi sau về hàng: /, ''), ma: x.ma, phu: x.phu === true };
  return { caThu: dungCaThu(dong, ph1, ph2), boQua: nen.boQua || null, hoi, moHinh: [ph1[0] && ph1[0].moHinh, ph2[0] && ph2[0].moHinh] };
}

const TRUONG_KET_QUA = ['ketQua', 'thieu', 'bangTra', 'ungVien', 'chiTiet'];
/** Kết quả dò bảng của lượt, dạng gọn để lưu vào kho: bảng sau này được sửa thì báo cáo của lượt vẫn dựng lại được. */
export function nenKetQua(kq) {
  return { khuon: 'ket-qua-do-bang@1', ketQua: kq.map((x) => Object.fromEntries([['id', x.id], ...TRUONG_KET_QUA.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])])) };
}
/** Ghép ca thử dựng lại với kết quả dò bảng đã lưu. Lệch danh sách thì dừng hẳn. */
export function ghepKetQua(caThu, nen) {
  const theo = new Map(nen.ketQua.map((x) => [x.id, x]));
  if (theo.size !== caThu.length || caThu.some((c) => !theo.has(c.id))) throw new Error('kết quả dò bảng đã lưu không khớp danh sách ca thử của lượt');
  return caThu.map((c) => ({ ...c, ...theo.get(c.id) }));
}

/** Các ca tới đúng đích, xếp theo nhóm, theo đúng khuôn tệp --vi-du của cổng 10. Nhóm chưa có ca đạt thì không có tệp. */
export function viDuDat(kq) {
  const ra = {};
  for (const n of [...new Set(kq.map((x) => x.nhom))].sort()) {
    const dat = kq.filter((x) => x.nhom === n && x.ketQua === 'DUNG_DICH').map((x) => JSON.stringify(x.viDu));
    if (dat.length) ra[n] = dat.join('\n') + '\n';
  }
  return ra;
}

export function veBaoCao(kq, moHinh, boQua = null, hoi = {}) {
  const d = [];
  const TEN = { DUNG_DICH: 'Đi qua bảng tới đúng mã thông báo kết luận (ca thử đạt)', THIEU_DU_KIEN: 'Bảng dừng lại hỏi thêm: hai phiếu chưa thống nhất hoặc thông báo không nêu dữ kiện đó', LECH_DICH: 'Bảng đi tới mã khác mã thông báo kết luận (việc cho người soát bảng)', CHONG_LAP: 'Hai dòng anh em cùng nhận hàng', NGOAI_PHAM_VI: 'Bảng đẩy hàng ra ngoài nhóm mà thông báo đã xếp vào (việc cho người soát bảng)', KHAC: 'Kết quả khác', THIEU_PHIEU: 'Thiếu một trong hai phiếu' };
  const cauHoi = (dk) => String((hoi[dk] && hoi[dk].cauHoi) || '').replace(/\s+/g, ' ').replace(/\|/g, '/');
  d.push('# Thông báo nửa đúc làm ca thử cho cổng 10 DÒ');
  d.push('');
  d.push(`Hai phiếu độc lập trả lời câu hỏi của bảng anh em theo chữ thông báo: \`${moHinh[0]}\` và \`${moHinh[1]}\` (mô hình chạy tại chỗ, không tốn phí). Câu trả lời chỉ được nhận khi hai phiếu cùng nhãn và cùng có câu trích nguyên văn; câu chưa được nhận để trống, bảng sẽ dừng lại hỏi. Phần so và phần dò bảng tất định, 0 LLM.`);
  d.push('');
  d.push('Đầu vào: thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực. Thông báo nửa thử và thông báo đã bị thay thế không vào đây.');
  d.push('');
  if (boQua && boQua.nhomChuaCoBang && boQua.nhomChuaCoBang.length) { d.push(`Nhóm chưa có bảng anh em nên CHƯA làm được, không có nghĩa là không lệch: ${boQua.nhomChuaCoBang.join(', ')}.`); d.push(''); }
  d.push('| Nhóm | Thông báo | ' + KET_QUA_DO.map((k) => `\`${k}\``).join(' | ') + ' |');
  d.push('|---|---|' + KET_QUA_DO.map(() => '---').join('|') + '|');
  for (const n of [...new Set(kq.map((x) => x.nhom))].sort()) { const ds = kq.filter((x) => x.nhom === n); d.push(`| ${n} | ${ds.length} | ${KET_QUA_DO.map((k) => ds.filter((x) => x.ketQua === k).length).join(' | ')} |`); }
  d.push(`| **Cộng** | ${kq.length} | ${KET_QUA_DO.map((k) => kq.filter((x) => x.ketQua === k).length).join(' | ')} |`);
  d.push('');
  for (const k of KET_QUA_DO) d.push(`- \`${k}\`: ${TEN[k]}.`);
  d.push('');
  const tong = kq.reduce((t, x) => ({ hoi: t.hoi + x.soCauHoi, gan: t.gan + x.soDaGan, lech: t.lech + x.soLechPhieu, kn: t.kn + x.soKhongNeu, pd: t.pd + (x.soMotKhongMotKhongNeu || 0) }), { hoi: 0, gan: 0, lech: 0, kn: 0, pd: 0 });
  d.push(`Câu hỏi đã hỏi: ${tong.hoi}. Được nhận: ${tong.gan}. Hai phiếu lệch: ${tong.lech}, trong đó ${tong.pd} chỗ là một phiếu trả lời KHÔNG còn phiếu kia nói thông báo không nêu. Cả hai phiếu cùng nói thông báo không nêu: ${tong.kn}.`);
  d.push('');
  d.push('## Ca bảng không dẫn tới mã thông báo kết luận (việc cho người soát bảng)');
  d.push('');
  d.push('Theo ADR-0007 mục 4: lệch là điểm lõi phải sửa ở bảng (sửa điều kiện hoặc gắn cờ), không sửa ca thử. Máy không tự sửa bảng.');
  d.push('');
  const lech = kq.filter((x) => ['LECH_DICH', 'CHONG_LAP', 'NGOAI_PHAM_VI', 'KHAC'].includes(x.ketQua));
  if (lech.length === 0) d.push('Không có.');
  for (const x of lech) {
    d.push(`- **${x.soTb}** (${x.ngay}), thông báo kết luận ${x.ma}: \`${x.ketQua}\`${x.bangTra ? `, bảng trả ${x.bangTra}` : ''}${x.ungVien ? `, ứng viên ${x.ungVien.join(', ')}` : ''}${x.chiTiet ? `, ${x.chiTiet}` : ''}. Đã gán ${x.soDaGan} trên ${x.soCauHoi} câu hỏi.`);
    if (x.ketQua === 'NGOAI_PHAM_VI') {
      // Hàng bị đẩy ra ngoài khi mọi vế của chính nhóm đều sai, hoặc một điều kiện loại trừ đúng: nêu các câu cấp nhóm đã gán.
      for (const [dk, v] of Object.entries(x.viDu.ganDieuKien)) {
        const h = hoi[dk];
        if (!h || h.ma !== x.nhom) continue;
        if ((h.phu && v === true) || (!h.phu && v === false)) d.push(`  - \`${dk}\` hai phiếu cùng trả lời ${v ? 'CÓ' : 'KHÔNG'}${h.phu ? ' (điều kiện loại trừ)' : ''}: ${cauHoi(dk).slice(0, 260)}`);
      }
    }
  }
  d.push('');
  d.push('## Ca thử đạt (đã ghi vào thư mục vi-du, dùng được với --vi-du của cổng 10)');
  d.push('');
  for (const n of [...new Set(kq.map((x) => x.nhom))].sort()) {
    const ds = kq.filter((x) => x.nhom === n && x.ketQua === 'DUNG_DICH');
    d.push(`- Nhóm ${n} (${ds.length}): ${ds.map((x) => `${x.soTb} → ${x.ma}`).join('; ') || 'chưa có'}`);
  }
  d.push('');
  d.push('## Câu hỏi làm bảng dừng lại nhiều nhất');
  d.push('');
  d.push('Số ca mà bảng dừng lại vì câu này chưa có câu trả lời được nhận. Phần lớn là câu hỏi phủ định (hàng có chứa chất nào đó không) mà thông báo không nói thẳng là không: một phiếu suy từ bảng thành phần ra câu trả lời KHÔNG, phiếu kia nói thông báo không nêu, nên máy không nhận.');
  d.push('');
  d.push('| Số ca | Điều kiện | Câu hỏi của bảng |');
  d.push('|---|---|---|');
  const thieu = {};
  for (const x of kq.filter((y) => y.ketQua === 'THIEU_DU_KIEN')) for (const t of x.thieu || []) thieu[t] = (thieu[t] || 0) + 1;
  for (const [dk, n] of Object.entries(thieu).sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1)).slice(0, 20)) d.push(`| ${n} | \`${dk}\` | ${cauHoi(dk).slice(0, 220)} |`);
  return d.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const lay = (ten) => { const a = process.argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const nhom = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x));
  if (lay('tao-vao')) {
    const { dong, boQua } = taoVao(nhom.length ? nhom : NHOM_THU);
    fs.writeFileSync(lay('tao-vao'), dong.map((x) => JSON.stringify(x)).join('\n') + '\n');
    const that = dong.filter((x) => x.soTb); const so = that.map((x) => x.dieuKien.length).sort((x, y) => x - y);
    console.log(`đã ghi ${dong.length} dòng (${that.length} thông báo, ${dong.length - that.length} ca bẫy); câu hỏi: ${so.reduce((t, x) => t + x, 0)} (ít nhất ${so[0]}, giữa ${so[so.length >> 1]}, nhiều nhất ${so[so.length - 1]}); bỏ qua: ${JSON.stringify(boQua)}`);
  } else {
    if (lay('ghi-vao-nen')) {
      const { dong, boQua } = taoVao(nhom.length ? nhom : NHOM_THU);
      const nen = nenVao(dong, { boQua });
      fs.writeFileSync(lay('ghi-vao-nen'), JSON.stringify(nen, null, 1) + '\n');
      console.log(`đã ghi đầu vào nén: ${nen.thongBao.length} thông báo, ${Object.keys(nen.dieuKien).length} câu hỏi`);
      process.exit(0);
    }
    const p1 = lay('phieu-1'); const p2 = lay('phieu-2'); const vaoNen = lay('vao-nen');
    if (!p1 || !p2 || !vaoNen) { console.error('Cần --tao-vao=, --ghi-vao-nen=, hoặc --vao-nen= --phieu-1= --phieu-2='); process.exit(2); }
    const { caThu, boQua, hoi, moHinh } = await caThuTuLuot(vaoNen, p1, p2);
    // Có --ket-qua-da-luu thì dựng báo cáo từ kết quả dò bảng của lượt; không thì cho chạy qua bảng đang có trong kho.
    const kq = lay('ket-qua-da-luu') ? ghepKetQua(caThu, JSON.parse(fs.readFileSync(lay('ket-qua-da-luu'), 'utf8'))) : await doQuaBang(caThu);
    if (lay('ghi-ket-qua')) fs.writeFileSync(lay('ghi-ket-qua'), JSON.stringify(nenKetQua(kq), null, 1) + '\n');
    if (lay('ra')) fs.writeFileSync(lay('ra'), JSON.stringify({ moHinh, kq }, null, 1) + '\n');
    if (lay('bao-cao')) fs.writeFileSync(lay('bao-cao'), veBaoCao(kq, moHinh, boQua, hoi));
    if (lay('ra-vi-du')) {
      fs.mkdirSync(lay('ra-vi-du'), { recursive: true });
      for (const [n, chu] of Object.entries(viDuDat(kq))) fs.writeFileSync(path.join(lay('ra-vi-du'), `${n}.jsonl`), chu);
    }
    console.log(JSON.stringify(Object.fromEntries(KET_QUA_DO.map((k) => [k, kq.filter((x) => x.ketQua === k).length]))));
  }
}
