#!/usr/bin/env node
/**
 * scripts/ban-chat/doc-thong-bao-gpu.mjs — một PHIẾU ĐỌC thông báo kết quả phân loại theo điều kiện sổ tay (ADR-0023 mục 6,
 * ADR-0007 mục 5: hai phiếu độc lập). Chạy trên hàng đợi mô hình tại chỗ của máy .131 (docs/van-hanh/chuan-mau-viec-gpu-131.md).
 *
 *   node scripts/ban-chat/doc-thong-bao-gpu.mjs --tao-vao=<vao.jsonl> [nhóm ...]     dựng đầu vào (tất định, 0 LLM)
 *   node scripts/ban-chat/doc-thong-bao-gpu.mjs --vao=<vao.jsonl> --ket-qua-jsonl=<ra.jsonl>   chạy một phiếu
 *
 * Đầu vào: thông báo ban hành từ mốc Danh mục, thuộc NỬA ĐÚC (lib/tri-thuc/chia-doi-tb-tchq.js), của các nhóm thử. Thông báo
 * nửa thử không bao giờ vào đây. Mỗi dòng là một thông báo kèm các điều kiện của sổ tay nằm trên đường tới mã kết luận.
 * Mô hình chỉ được trả lời: chữ thông báo CÓ NÊU điều kiện đó không, và phải chép nguyên văn câu làm chứng.
 * Mô hình không được đề xuất mã. Kết quả là phiếu thô; chỉ thành dữ liệu sau khi so hai phiếu (so-hai-phieu-thong-bao.mjs).
 * Tệp này không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GOC } from '../lib-luat.mjs';
import { xacDinhEndpointGpu, taoThanYeuCauGpu } from '../chuan-viec-gpu-131.mjs';

const require = createRequire(import.meta.url);
const { MOC_DANH_MUC } = require('../../lib/ban-chat/luat-dung-thong-bao.js');
const { trucCuaDuKien } = require('../../lib/ban-chat/bang-truc.js');
const { nuaCuaSo } = require('../../lib/tri-thuc/chia-doi-tb-tchq.js');

export const NHOM_THU = ['3004', '2106', '3926', '8517', '3824'];
export const KET_LUAN = ['THOA', 'TRAI', 'KHONG_NEU'];
const TRAN_CHU_THONG_BAO = 6000;
const TRAN_DIEU_KIEN = 24;
const TRAN_CHO_MS = 1800 * 1000;

const gon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));

/** Các điều kiện của sổ tay nằm trên đường tới mã 8 số: điều kiện vào nhóm, tiêu chí 6 số, dòng 8 số. */
export function dieuKienTrenDuong(soTay, ma8) {
  const ra = [];
  const them = (dong, bac, ma, i) => {
    const nguyenTu = Array.isArray(dong.dieuKienSo) && dong.dieuKienSo.length ? dong.dieuKienSo : (dong.fact ? [dong] : []);
    const chiTiet = nguyenTu.filter((d) => d && typeof d.fact === 'string').map((d) => {
      const x = trucCuaDuKien(d.fact);
      return { fact: d.fact, op: d.op || null, value: d.value == null ? null : d.value, donVi: d.donVi || null, truc: x ? x.truc : null };
    });
    if (!gon(dong.dieuKien) && chiTiet.length === 0) return;
    ra.push({ dk: `${ma}#${bac}.${i}`, bac, ma, cau: gon(dong.dieuKien).slice(0, 400), loaiKhac: dong.loaiKhac === true, chiTiet, trichLuat: gon(dong.trich).slice(0, 300) || null, nguon: dong.nguon || null });
  };
  const mang = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v).filter((x) => x && typeof x === 'object') : []));
  mang(soTay.dieuKienVao).forEach((d, i) => them(d, 4, ma8.slice(0, 4), i));
  mang(soTay.tieuChi6).filter((d) => String(d.hs6 || '') === ma8.slice(0, 6)).forEach((d, i) => them(d, 6, ma8.slice(0, 6), i));
  mang(soTay.dong8).filter((d) => String(d.hs || '') === ma8).forEach((d, i) => them(d, 8, ma8, i));
  return ra.slice(0, TRAN_DIEU_KIEN);
}

// Ca bẫy: câu trả lời rõ ràng, dùng để cổng tự chấm biết mô hình có đọc thật hay không. Không phải thông báo thật.
export const CA_BAY = [
  { id: 'bay:1', chu: 'Mặt hàng: Găng tay bằng nhựa PVC, dùng một lần, đóng 100 chiếc một hộp. Thành phần: 100 phần trăm PVC.',
    dieuKien: [{ dk: 'bay1#a', bac: 8, cau: 'tên loại hàng: Găng tay', chiTiet: [], loaiKhac: false }], dapAn: { 'bay1#a': ['THOA'] } },
  { id: 'bay:2', chu: 'Mặt hàng: Tấm nhựa PVC dạng cuộn, chưa gia công, chiều rộng 1,2 m, dày 0,5 mm.',
    dieuKien: [{ dk: 'bay2#a', bac: 8, cau: 'tên loại hàng: Găng tay hoặc tạp dề', chiTiet: [], loaiKhac: false }], dapAn: { 'bay2#a': ['TRAI', 'KHONG_NEU'] } },
  { id: 'bay:3', chu: 'Mặt hàng: Ống dẫn bằng thép không gỉ, đường kính ngoài 20 mm, dùng cho hệ thống nước.',
    dieuKien: [{ dk: 'bay3#a', bac: 6, cau: 'làm bằng thủy tinh', chiTiet: [], loaiKhac: false },
      { dk: 'bay3#b', bac: 8, cau: 'đường kính ngoài không quá 25 mm', chiTiet: [], loaiKhac: false }], dapAn: { 'bay3#a': ['TRAI'], 'bay3#b': ['THOA'] } },
];

export function taoVao(cacNhom = NHOM_THU) {
  const tb = docJsonl(path.join(GOC, 'data/luat-goc/thong-bao.jsonl')).filter((t) => t.ngay && t.ngay >= MOC_DANH_MUC);
  const dong = []; const boQua = { nuaThu: 0, khongCoDieuKien: 0, maKhong8So: 0 };
  for (const nhom of cacNhom) {
    const tep = path.join(GOC, 'data/so-tay', `${nhom}.json`);
    if (!fs.existsSync(tep)) continue;
    const soTay = JSON.parse(fs.readFileSync(tep, 'utf8'));
    for (const t of tb.filter((x) => String(x.maLucBanHanh || '').startsWith(nhom))) {
      if (nuaCuaSo(t.so) === 'THU') { boQua.nuaThu += 1; continue; }
      const ma = String(t.maLucBanHanh || '').replace(/\D/g, '');
      if (ma.length !== 8) { boQua.maKhong8So += 1; continue; }
      const dieuKien = dieuKienTrenDuong(soTay, ma);
      if (dieuKien.length === 0) { boQua.khongCoDieuKien += 1; continue; }
      dong.push({ id: `${t.so}|${ma}`, soTb: t.so, ngay: t.ngay, nhom, ma, chu: gon(t.nguyenVan).slice(0, TRAN_CHU_THONG_BAO), dieuKien });
    }
  }
  for (const b of CA_BAY) dong.push({ id: b.id, soTb: null, ngay: null, nhom: null, ma: null, chu: b.chu, dieuKien: b.dieuKien });
  return { dong, boQua };
}

const HUONG_DAN = [
  'Bạn là người đọc văn bản hải quan Việt Nam. Bạn nhận CHỮ của một thông báo kết quả phân loại (phần mô tả hàng) và một danh sách ĐIỀU KIỆN.',
  'Với TỪNG điều kiện, chỉ dựa vào chữ thông báo, trả lời một trong ba nhãn:',
  '- THOA: chữ thông báo nêu rõ hàng thoả điều kiện đó.',
  '- TRAI: chữ thông báo nêu rõ điều ngược lại với điều kiện đó.',
  '- KHONG_NEU: chữ thông báo không nói tới, hoặc không đủ rõ để kết luận.',
  'Với THOA và TRAI bắt buộc chép NGUYÊN VĂN một đoạn ngắn (tối đa 25 từ) lấy từ chữ thông báo làm chứng vào ô trich. Không sửa chữ, không tóm tắt. Với KHONG_NEU để trich rỗng.',
  'Điều kiện có loaiKhac là true nghĩa là dòng "Loại khác": hàng không thuộc các dòng cụ thể cùng cấp. Nếu chữ thông báo không cho biết điều đó thì trả KHONG_NEU.',
  'Không đề xuất mã số. Không suy đoán ngoài chữ thông báo. Không bỏ sót điều kiện nào.',
  'Trả về DUY NHẤT JSON hợp lệ dạng {"danhGia":[{"dk":"<mã điều kiện>","ketLuan":"THOA|TRAI|KHONG_NEU","trich":"..."}]}.',
].join('\n');

export function taoLoiNhac(dong) {
  const dk = dong.dieuKien.map((d) => ({ dk: d.dk, bac: d.bac, dieuKien: d.cau || null, chiTiet: (d.chiTiet || []).map((c) => ({ duKien: c.fact, phepSo: c.op, giaTri: c.value, donVi: c.donVi })), loaiKhac: d.loaiKhac === true }));
  return [
    { role: 'system', content: HUONG_DAN },
    { role: 'user', content: `CHỮ THÔNG BÁO:\n${dong.chu}\n\nĐIỀU KIỆN:\n${JSON.stringify(dk)}` },
  ];
}

/** Rút phần JSON từ câu trả lời và chuẩn hoá: chỉ giữ điều kiện có trong đầu vào, nhãn lạ thành KHONG_HOP_LE. */
export function docTraLoi(noiDung, dong) {
  const s = String(noiDung || ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!j || !Array.isArray(j.danhGia)) return null;
  const hopLe = new Set(dong.dieuKien.map((d) => d.dk));
  const thay = new Map();
  for (const x of j.danhGia) {
    if (!x || !hopLe.has(x.dk) || thay.has(x.dk)) continue;
    const kl = KET_LUAN.includes(x.ketLuan) ? x.ketLuan : 'KHONG_HOP_LE';
    thay.set(x.dk, { dk: x.dk, ketLuan: kl, trich: gon(x.trich).slice(0, 400) });
  }
  return dong.dieuKien.map((d) => thay.get(d.dk) || { dk: d.dk, ketLuan: 'BO_SOT', trich: '' });
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

async function goiMoHinh({ url, mode, model, apiKey, messages }) {
  const than = taoThanYeuCauGpu({ model, messages, mode, temperature: 0, maxTokens: 4096, jsonMode: true, think: false });
  const batDau = Date.now();
  for (;;) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body: JSON.stringify(than) });
    } catch (e) {
      if (Date.now() - batDau > TRAN_CHO_MS) throw e;
      await ngu(15000); continue;
    }
    if (res.status === 429 || res.status === 503) {
      const cho = Math.min(Math.max(Number(res.headers.get('retry-after')) || 30, 5), 600) * 1000;
      if (Date.now() - batDau + cho > TRAN_CHO_MS) throw new Error(`cổng bận quá 30 phút (HTTP ${res.status})`);
      await ngu(cho); continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    return mode === 'ollama' ? (j.message && j.message.content) || '' : (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
  }
}

async function chayPhieu({ vao, ra }) {
  const { url, mode } = xacDinhEndpointGpu(process.env.OZ_GPU_URL);
  const model = gon(process.env.OZ_GPU_MODEL);
  if (!model) throw new Error('Thiếu biến OZ_GPU_MODEL');
  const apiKey = gon(process.env.OZ_GPU_KEY) || gon(process.env.OZ_GPU_API_KEY) || 'oz-gpu-local';
  const luong = Math.min(Math.max(Number(process.env.OZ_GPU_LUONG) || 1, 1), 4);
  const dong = docJsonl(vao);
  const daXong = new Set(fs.existsSync(ra) ? docJsonl(ra).filter((x) => x && x.id && !x.loi).map((x) => x.id) : []);
  const con = dong.filter((d) => !daXong.has(d.id));
  const fd = fs.openSync(ra, 'a');
  let dung = false;
  process.on('SIGTERM', () => { dung = true; });
  process.on('SIGINT', () => { dung = true; });
  let i = 0; let loi = 0;
  const tho = async () => {
    while (!dung && i < con.length) {
      const d = con[i]; i += 1;
      let dong1;
      try {
        let danhGia = null;
        for (let lan = 0; lan < 2 && !danhGia; lan += 1) danhGia = docTraLoi(await goiMoHinh({ url, mode, model, apiKey, messages: taoLoiNhac(d) }), d);
        dong1 = danhGia ? { id: d.id, soTb: d.soTb, ma: d.ma, moHinh: model, danhGia } : { id: d.id, soTb: d.soTb, ma: d.ma, moHinh: model, loi: 'KHONG_DOC_DUOC_JSON' };
      } catch (e) {
        dong1 = { id: d.id, soTb: d.soTb, ma: d.ma, moHinh: model, loi: String((e && e.message) || e).slice(0, 200) };
      }
      if (dong1.loi) loi += 1;
      fs.writeSync(fd, `${JSON.stringify(dong1)}\n`); fs.fsyncSync(fd);
    }
  };
  await Promise.all(Array.from({ length: luong }, tho));
  fs.closeSync(fd);
  console.log(`doc-thong-bao-gpu: mô hình ${model}, đầu vào ${dong.length}, đã có ${daXong.size}, vừa chạy ${i}, lỗi ${loi}${dung ? ', bị ngắt giữa chừng (chạy lại sẽ làm tiếp)' : ''}`);
  if (dung) process.exitCode = 143;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const lay = (ten) => { const a = process.argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const tepVao = lay('tao-vao');
  if (tepVao) {
    const nhom = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x));
    const { dong, boQua } = taoVao(nhom.length ? nhom : NHOM_THU);
    fs.writeFileSync(tepVao, dong.map((d) => JSON.stringify(d)).join('\n') + '\n');
    const that = dong.filter((d) => d.soTb);
    console.log(`đã ghi ${dong.length} dòng (${that.length} thông báo nửa đúc, ${dong.length - that.length} ca bẫy); điều kiện: ${that.reduce((s, d) => s + d.dieuKien.length, 0)}; bỏ qua: nửa thử ${boQua.nuaThu}, không có điều kiện trên đường ${boQua.khongCoDieuKien}, mã không đủ 8 số ${boQua.maKhong8So}`);
  } else {
    const vao = lay('vao'); const ra = lay('ket-qua-jsonl') || lay('ra') || process.env.OZ_GPU_KET_QUA;
    if (!vao || !ra) { console.error('Cần --vao=<tệp> và --ket-qua-jsonl=<tệp> (hoặc biến OZ_GPU_KET_QUA)'); process.exit(2); }
    chayPhieu({ vao, ra }).catch((e) => { console.error(String((e && e.message) || e)); process.exit(1); });
  }
}
