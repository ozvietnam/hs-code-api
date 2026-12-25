#!/usr/bin/env node
/**
 * scripts/ban-chat/doc-thong-bao-gpu.mjs — một PHIẾU ĐỌC thông báo kết quả phân loại theo điều kiện sổ tay (ADR-0023 mục 6,
 * ADR-0007 mục 5: hai phiếu độc lập). Chạy trên hàng đợi mô hình tại chỗ của máy .131 (docs/van-hanh/chuan-mau-viec-gpu-131.md).
 *
 *   node scripts/ban-chat/doc-thong-bao-gpu.mjs --tao-vao=<vao.jsonl> [nhóm ...]     dựng đầu vào (tất định, 0 LLM)
 *   node scripts/ban-chat/doc-thong-bao-gpu.mjs --vao=<vao.jsonl> --ket-qua-jsonl=<ra.jsonl>   chạy một phiếu
 *
 * Đầu vào: thông báo ban hành từ mốc Danh mục, thuộc NỬA ĐÚC (lib/tri-thuc/chia-doi-tb-tchq.js), còn hiệu lực, của các nhóm thử.
 * Thông báo nửa thử và thông báo đã bị thay thế không bao giờ vào đây. Mỗi dòng là một thông báo kèm các điều kiện của sổ tay nằm trên đường tới mã kết luận.
 * Mỗi điều kiện được viết thành một MỆNH ĐỀ về hàng. Mô hình chỉ trả lời mệnh đề đó ĐÚNG, SAI hay KHÔNG NÊU theo chữ thông báo,
 * và phải chép nguyên văn câu làm chứng. Sổ tay yêu cầu mệnh đề đúng hay sai (ô yeuCau) thì máy giữ, KHÔNG gửi cho mô hình;
 * máy tự đổi câu trả lời thành THOA hoặc TRAI. Làm vậy để điều kiện phủ định ("không phải hợp chất riêng biệt") không bị đọc ngược.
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
/** Đuôi mã của mệnh đề phụ hỏi "hàng có thuộc ngoại lệ của điều kiện này không". */
export const DUOI_NGOAI_LE = '~nt';
export const TRA_LOI = ['DUNG', 'SAI', 'KHONG_NEU'];
const docTen = (f) => String(f == null ? '' : f).replace(/_/g, ' ').trim();
const TRAN_CHU_THONG_BAO = 6000;
const TRAN_DIEU_KIEN = 24;
const TRAN_CHO_MS = 1800 * 1000;
// Mỗi lần gọi mô hình chỉ hỏi tối đa chừng này mệnh đề; thông báo nhiều mệnh đề hơn thì hỏi làm nhiều lần rồi gộp, để mô hình không bỏ sót.
export const TRAN_MENH_DE_MOT_LAN = 16;

const gon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));

/** Các điều kiện của sổ tay nằm trên đường tới mã 8 số: điều kiện vào nhóm, tiêu chí 6 số, dòng 8 số. */
/**
 * Bộ phận vẫn ở lại nhóm của máy: đọc từ mục `boPhan` của sổ tay, chỉ nhận khi mục đó nói rõ "được phân loại vào nhóm" của chính nhóm này.
 * Không ghi điều này vào ô `ngoaiTru` của điều kiện vào nhóm: lib/so-tay-gates.js in ô đó thành "(trừ: ...)" cho mô hình trên đường khách
 * và cắt ngắn, nên mô hình đọc ngược thành "bộ phận không vào nhóm" (QT bắt ở #3317).
 */
export function ngoaiLeBoPhan(soTay, nhom4) {
  const b = soTay && soTay.boPhan;
  if (!b || !b.tomTat || !/^\d{4}$/.test(String(nhom4 || ''))) return [];
  const n = `${nhom4.slice(0, 2)}.${nhom4.slice(2)}`;
  if (!gon(b.tomTat).includes(`được phân loại vào nhóm ${n}`)) return [];
  return [`bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm ${n} (${gon(b.quyTac)}: vẫn vào ${n}, dòng Bộ phận; căn cứ ở mục boPhan)`];
}

export function dieuKienTrenDuong(soTay, ma8) {
  const ra = [];
  const them = (dong, bac, ma, i) => {
    const nguyenTu = Array.isArray(dong.dieuKienSo) && dong.dieuKienSo.length ? dong.dieuKienSo : (dong.fact ? [dong] : []);
    const chiTiet = nguyenTu.filter((d) => d && typeof d.fact === 'string').map((d) => {
      const x = trucCuaDuKien(d.fact);
      return { fact: d.fact, op: d.op || null, value: d.value == null ? null : d.value, donVi: d.donVi || null, truc: x ? x.truc : null };
    });
    const cau = gon(dong.dieuKien).slice(0, 400);
    if (!cau && chiTiet.length === 0) return;
    // Dòng chỉ có một dữ kiện đúng/sai và không có câu chữ: mệnh đề là chính dữ kiện, yêu cầu là giá trị sổ tay đòi.
    const don = !cau && nguyenTu.length === 1 && typeof nguyenTu[0].value === 'boolean' && (nguyenTu[0].op === '=' || nguyenTu[0].op === '==') ? nguyenTu[0] : null;
    let menhDe; let yeuCau = true;
    if (don) {
      menhDe = `Hàng thuộc trường hợp: ${docTen(don.fact)}`;
      yeuCau = don.value;
    } else if (dong.loaiKhac === true) {
      menhDe = `Hàng thuộc dòng "Loại khác", tức không thuộc dòng cụ thể nào cùng cấp. ${cau}`.trim();
    } else {
      menhDe = `Hàng thoả điều kiện: ${cau || chiTiet.map((c) => `${docTen(c.fact)} ${c.op} ${JSON.stringify(c.value)}${c.donVi ? ' ' + c.donVi : ''}`).join(' VÀ ')}`;
    }
    const ngoaiTru = don && Array.isArray(don.ngoaiTru) ? don.ngoaiTru.map(gon).filter(Boolean) : [];
    if (don && bac === 4) ngoaiTru.push(...ngoaiLeBoPhan(soTay, ma));
    ra.push({ dk: `${ma}#${bac}.${i}`, bac, ma, menhDe: menhDe.slice(0, 600), yeuCau, ngoaiTru, loaiKhac: dong.loaiKhac === true, chiTiet, trichLuat: gon(dong.trich).slice(0, 300) || null, nguon: dong.nguon || null });
    // Điều kiện có ngoại lệ luật nêu (ví dụ bộ phận của máy vẫn vào nhóm của máy): hỏi thêm một mệnh đề riêng "hàng thuộc ngoại lệ".
    // Hai phiếu cùng nhận mệnh đề này thì điều kiện chính được coi là thoả nhờ ngoại lệ, dù hàng không đạt chính điều kiện đó.
    if (ngoaiTru.length) ra.push({ dk: `${ma}#${bac}.${i}${DUOI_NGOAI_LE}`, bac, ma, menhDe: `Hàng thuộc một trong các ngoại lệ sau: ${ngoaiTru.join('; ')}`.slice(0, 600), yeuCau: true, ngoaiLeCua: `${ma}#${bac}.${i}`, loaiKhac: false, chiTiet: [], trichLuat: null, nguon: dong.nguon || null });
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
    dieuKien: [{ dk: 'bay1#a', bac: 8, menhDe: 'Hàng thoả điều kiện: tên loại hàng: Găng tay', yeuCau: true, loaiKhac: false }], dapAn: { 'bay1#a': ['THOA'] } },
  { id: 'bay:2', chu: 'Mặt hàng: Tấm nhựa PVC dạng cuộn, chưa gia công, chiều rộng 1,2 m, dày 0,5 mm.',
    dieuKien: [{ dk: 'bay2#a', bac: 8, menhDe: 'Hàng thoả điều kiện: tên loại hàng: Găng tay hoặc tạp dề', yeuCau: true, loaiKhac: false }], dapAn: { 'bay2#a': ['TRAI', 'KHONG_NEU'] } },
  { id: 'bay:3', chu: 'Mặt hàng: Ống dẫn bằng thép không gỉ, đường kính ngoài 20 mm, dùng cho hệ thống nước.',
    dieuKien: [{ dk: 'bay3#a', bac: 6, menhDe: 'Hàng thoả điều kiện: làm bằng thủy tinh', yeuCau: true, loaiKhac: false },
      { dk: 'bay3#b', bac: 8, menhDe: 'Hàng thoả điều kiện: đường kính ngoài không quá 25 mm', yeuCau: true, loaiKhac: false }], dapAn: { 'bay3#a': ['TRAI'], 'bay3#b': ['THOA'] } },
  // Ca bẫy cho điều kiện phủ định: sổ tay đòi mệnh đề SAI. Hàng là hỗn hợp nên mệnh đề sai, tức điều kiện được THOẢ.
  { id: 'bay:4', chu: 'Mặt hàng: Chế phẩm dạng bột là hỗn hợp gồm muối ăn, đường và bột ngọt, đóng gói 1 kg.',
    dieuKien: [{ dk: 'bay4#a', bac: 4, menhDe: 'Hàng thuộc trường hợp: la mot hop chat hoa hoc rieng biet, khong phai hon hop', yeuCau: false, loaiKhac: false },
      { dk: 'bay4#b', bac: 4, menhDe: 'Hàng thuộc trường hợp: la che pham o dang bot', yeuCau: true, loaiKhac: false }], dapAn: { 'bay4#a': ['THOA'], 'bay4#b': ['THOA'] } },
  // Ca bẫy cho ngoại lệ: hàng là bộ phận, không phải máy hoàn chỉnh, nhưng thuộc đúng ngoại lệ luật nêu.
  { id: 'bay:5', chu: 'Mặt hàng: Vỏ nhựa mặt sau, dùng để lắp cho máy xay sinh tố gia đình, chưa gắn linh kiện điện, không tự hoạt động được.',
    dieuKien: [{ dk: 'bay5#a', bac: 4, menhDe: 'Hàng thuộc trường hợp: la may xay hoan chinh co dong co dien, tu hoat dong duoc', yeuCau: true, loaiKhac: false },
      { dk: 'bay5#a~nt', bac: 4, menhDe: 'Hàng thuộc một trong các ngoại lệ sau: bộ phận dùng để lắp cho máy xay sinh tố', yeuCau: true, ngoaiLeCua: 'bay5#a', loaiKhac: false }], dapAn: { 'bay5#a': ['TRAI'], 'bay5#a~nt': ['THOA'] } },
];

let _thongBaoTuMoc = null;
/**
 * Thông báo của một nhóm được phép dùng để đúc: ban hành từ mốc Danh mục, thuộc nửa đúc, mã kết luận đủ 8 số, và CÒN HIỆU LỰC.
 * Thông báo đã bị Hải quan sửa đổi, thay thế (ô biThay của kho luật gốc) bị loại: nó không còn là căn cứ.
 */
export function thongBaoNuaDucConHieuLuc(nhom) {
  if (!_thongBaoTuMoc) _thongBaoTuMoc = docJsonl(path.join(GOC, 'data/luat-goc/thong-bao.jsonl')).filter((t) => t.ngay && t.ngay >= MOC_DANH_MUC);
  const boQua = { nuaThu: 0, maKhong8So: 0, daBiThayThe: 0 }; const ds = [];
  for (const t of _thongBaoTuMoc.filter((x) => String(x.maLucBanHanh || '').startsWith(nhom))) {
    if (nuaCuaSo(t.so) === 'THU') { boQua.nuaThu += 1; continue; }
    const ma = String(t.maLucBanHanh || '').replace(/\D/g, '');
    if (ma.length !== 8) { boQua.maKhong8So += 1; continue; }
    if (Array.isArray(t.biThay) ? t.biThay.length > 0 : Boolean(t.biThay)) { boQua.daBiThayThe += 1; continue; }
    ds.push({ so: t.so, ngay: t.ngay, ma, chu: gon(t.nguyenVan).slice(0, TRAN_CHU_THONG_BAO) });
  }
  return { ds, boQua };
}

/** Chữ của một thông báo theo số hiệu và mã kết luận, cắt đúng như lúc dựng đầu vào. Không thấy thì trả null. */
export function chuThongBao(so, ma) {
  if (!_thongBaoTuMoc) _thongBaoTuMoc = docJsonl(path.join(GOC, 'data/luat-goc/thong-bao.jsonl')).filter((t) => t.ngay && t.ngay >= MOC_DANH_MUC);
  const t = _thongBaoTuMoc.find((x) => x.so === so && String(x.maLucBanHanh || '').replace(/\D/g, '') === ma);
  return t ? gon(t.nguyenVan).slice(0, TRAN_CHU_THONG_BAO) : null;
}

export function taoVao(cacNhom = NHOM_THU) {
  const dong = []; const boQua = { nuaThu: 0, khongCoDieuKien: 0, maKhong8So: 0, daBiThayThe: 0 };
  for (const nhom of cacNhom) {
    const tep = path.join(GOC, 'data/so-tay', `${nhom}.json`);
    if (!fs.existsSync(tep)) continue;
    const soTay = JSON.parse(fs.readFileSync(tep, 'utf8'));
    const { ds, boQua: bq } = thongBaoNuaDucConHieuLuc(nhom);
    boQua.nuaThu += bq.nuaThu; boQua.maKhong8So += bq.maKhong8So; boQua.daBiThayThe += bq.daBiThayThe;
    for (const t of ds) {
      const dieuKien = dieuKienTrenDuong(soTay, t.ma);
      if (dieuKien.length === 0) { boQua.khongCoDieuKien += 1; continue; }
      dong.push({ id: `${t.so}|${t.ma}`, soTb: t.so, ngay: t.ngay, nhom, ma: t.ma, chu: t.chu, dieuKien });
    }
  }
  for (const b of CA_BAY) dong.push({ id: b.id, soTb: null, ngay: null, nhom: null, ma: null, chu: b.chu, dieuKien: b.dieuKien });
  return { dong, boQua };
}

const HUONG_DAN = [
  'Bạn là người đọc văn bản hải quan Việt Nam. Bạn nhận CHỮ của một thông báo kết quả phân loại và một danh sách MỆNH ĐỀ về hàng.',
  'Với TỪNG mệnh đề, chỉ dựa vào chữ thông báo, trả lời một trong ba nhãn:',
  '- DUNG: chữ thông báo cho thấy rõ mệnh đề đó đúng với hàng.',
  '- SAI: chữ thông báo cho thấy rõ mệnh đề đó sai với hàng.',
  '- KHONG_NEU: chữ thông báo không nói tới, hoặc không đủ rõ để kết luận.',
  'Tên dữ kiện trong mệnh đề có thể viết không dấu, đọc như tiếng Việt thường. Ô chuLuat là chữ luật giải thích mệnh đề; ô ngoaiTru là các ngoại lệ mà luật nêu.',
  'Với DUNG và SAI bắt buộc chép NGUYÊN VĂN một đoạn ngắn (tối đa 25 từ) lấy từ chữ thông báo làm chứng vào ô trich. Không sửa chữ, không tóm tắt. Với KHONG_NEU để trich rỗng.',
  'Không đề xuất mã số. Không suy đoán ngoài chữ thông báo. Không bỏ sót mệnh đề nào.',
  'Trả về DUY NHẤT JSON hợp lệ dạng {"danhGia":[{"dk":"<mã mệnh đề>","traLoi":"DUNG|SAI|KHONG_NEU","trich":"..."}]}.',
].join('\n');

export function taoLoiNhac(dong) {
  // Không gửi ô yeuCau: mô hình chỉ đánh giá mệnh đề, không biết sổ tay muốn nó đúng hay sai.
  const dk = dong.dieuKien.map((d) => ({ dk: d.dk, menhDe: d.menhDe, ...(d.trichLuat ? { chuLuat: d.trichLuat } : {}), ...(d.ngoaiTru && d.ngoaiTru.length ? { ngoaiTru: d.ngoaiTru } : {}) }));
  return [
    { role: 'system', content: HUONG_DAN },
    { role: 'user', content: `CHỮ THÔNG BÁO:\n${dong.chu}\n\nMỆNH ĐỀ:\n${JSON.stringify(dk)}` },
  ];
}

/** Đổi câu trả lời về mệnh đề thành kết luận về điều kiện, theo giá trị sổ tay yêu cầu. Tất định. */
export function doiTraLoi(traLoi, yeuCau) {
  if (traLoi === 'KHONG_NEU') return 'KHONG_NEU';
  if (traLoi !== 'DUNG' && traLoi !== 'SAI') return 'KHONG_HOP_LE';
  return (traLoi === 'DUNG') === (yeuCau !== false) ? 'THOA' : 'TRAI';
}

/** Rút phần JSON từ câu trả lời và chuẩn hoá: chỉ giữ điều kiện có trong đầu vào, nhãn lạ thành KHONG_HOP_LE. */
export function docTraLoi(noiDung, dong) {
  const s = String(noiDung || ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!j || !Array.isArray(j.danhGia)) return null;
  const hopLe = new Map(dong.dieuKien.map((d) => [d.dk, d]));
  const thay = new Map();
  for (const x of j.danhGia) {
    if (!x || !hopLe.has(x.dk) || thay.has(x.dk)) continue;
    const traLoi = TRA_LOI.includes(x.traLoi) ? x.traLoi : 'KHONG_HOP_LE';
    thay.set(x.dk, { dk: x.dk, traLoi, ketLuan: doiTraLoi(traLoi, hopLe.get(x.dk).yeuCau), trich: gon(x.trich).slice(0, 400) });
  }
  return dong.dieuKien.map((d) => thay.get(d.dk) || { dk: d.dk, traLoi: 'BO_SOT', ketLuan: 'BO_SOT', trich: '' });
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

export async function goiMoHinh({ url, mode, model, apiKey, messages }) {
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
        let danhGia = [];
        for (let k = 0; k < d.dieuKien.length && danhGia; k += TRAN_MENH_DE_MOT_LAN) {
          const lo = { ...d, dieuKien: d.dieuKien.slice(k, k + TRAN_MENH_DE_MOT_LAN) };
          let phan = null;
          for (let lan = 0; lan < 2 && !phan; lan += 1) phan = docTraLoi(await goiMoHinh({ url, mode, model, apiKey, messages: taoLoiNhac(lo) }), lo);
          danhGia = phan ? danhGia.concat(phan) : null;
        }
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
    console.log(`đã ghi ${dong.length} dòng (${that.length} thông báo nửa đúc, ${dong.length - that.length} ca bẫy); điều kiện: ${that.reduce((s, d) => s + d.dieuKien.length, 0)}; bỏ qua: nửa thử ${boQua.nuaThu}, đã bị thay thế ${boQua.daBiThayThe}, không có điều kiện trên đường ${boQua.khongCoDieuKien}, mã không đủ 8 số ${boQua.maKhong8So}`);
  } else {
    const vao = lay('vao'); const ra = lay('ket-qua-jsonl') || lay('ra') || process.env.OZ_GPU_KET_QUA;
    if (!vao || !ra) { console.error('Cần --vao=<tệp> và --ket-qua-jsonl=<tệp> (hoặc biến OZ_GPU_KET_QUA)'); process.exit(2); }
    chayPhieu({ vao, ra }).catch((e) => { console.error(String((e && e.message) || e)); process.exit(1); });
  }
}
