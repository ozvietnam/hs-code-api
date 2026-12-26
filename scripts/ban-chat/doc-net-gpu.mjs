#!/usr/bin/env node
/**
 * scripts/ban-chat/doc-net-gpu.mjs — một PHIẾU ĐỌC chữ luật của nhóm để dò các nét bản chất máy CHƯA THẤY (ADR-0023, hợp đồng S10 mục 5).
 * Chạy trên hàng đợi mô hình tại chỗ của máy .131 (docs/van-hanh/chuan-mau-viec-gpu-131.md). Không gọi Claude, không gọi mạng ngoài.
 *
 *   node scripts/ban-chat/doc-net-gpu.mjs --tao-vao=<vao.jsonl> [--dau=50] [nhóm ...]   dựng đầu vào (tất định, 0 LLM)
 *   node scripts/ban-chat/doc-net-gpu.mjs --vao=<vao.jsonl> --ket-qua-jsonl=<ra.jsonl>  chạy một phiếu
 *
 * Mỗi dòng đầu vào là một nhóm kèm chữ luật (tên nhóm, tên phân nhóm 6 số, tên dòng 8 số) và danh sách nét cần đọc. Mô hình trả lời
 * từng nét, MỖI LẦN GỌI MỘT NÉT (lô 1 ngày 25/12/2026 hỏi cả năm nét một lượt thì gemma4:31b đáp KHONG hàng loạt, chỉ thấy lại 70/112
 * ô đối chứng): chữ luật CÓ dùng nét đó để phân biệt hàng hay KHÔNG, và khi CÓ phải chép nguyên văn cụm từ kèm mã dòng chứa nó.
 * Trộn thêm ô ĐÃ BIẾT ĐÁP ÁN (ô doiChung) để chấm mô hình: ô người soát đã ký, và ô mà bộ dò cụm từ
 * thấy ngay trong chữ gửi đi. Mô hình không
 * được báo ô nào là đối chứng. Phiếu là dữ liệu thô: so-hai-phieu-net.mjs mới kết luận, và không bao giờ tự ký thay người.
 * Tệp này không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GOC } from '../lib-luat.mjs';
import { xacDinhEndpointGpu } from '../chuan-viec-gpu-131.mjs';
import { cacNhom, dungTheChoNhom, tenDong } from './kho-the.mjs';
import { goiMoHinh } from './doc-thong-bao-gpu.mjs';

const require = createRequire(import.meta.url);
const { napBangTruc } = require('../../lib/ban-chat/bang-truc.js');
const { timNetTrongTenDong } = require('../../lib/ban-chat/net-trong-ten-dong.js');

const { bang } = napBangTruc();

// Mỗi lần gọi chỉ đưa chừng này ký tự chữ luật; nhóm dài hơn thì đọc làm nhiều phần, một phần thấy CÓ là đủ.
export const TRAN_CHU_MOT_LAN = 7000;
const gon = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
export const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));

/** Xếp nhóm theo số tờ khai thật trong kho, nhiều trước. Chỉ lấy số đếm theo nhóm, không lấy mô tả hàng. */
export function nhomTheoToKhai(tep = path.join(GOC, 'data/oz-gold-final.jsonl')) {
  const dem = new Map();
  for (const l of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    let o; try { o = JSON.parse(l); } catch { continue; }
    const ma = String(o.hsCode || '').replace(/\D/g, '');
    if (ma.length === 8) dem.set(ma.slice(0, 4), (dem.get(ma.slice(0, 4)) || 0) + 1);
  }
  return cacNhom().map((nhom) => ({ nhom, soToKhai: dem.get(nhom) || 0 })).sort((a, b) => b.soToKhai - a.soToKhai || a.nhom.localeCompare(b.nhom));
}

/** Một dòng đầu vào: nét cần đọc = nét CHƯA THẤY (doiChung null) cộng nét đã biết đáp án (doiChung 'CO' | 'KHONG'). */
export function taoDong(nhom) {
  const the = dungTheChoNhom(nhom);
  if (!the) return null;
  const chuLuat = [];
  const tenNhom = gon(the.tenNhom && the.tenNhom.nguyenVan);
  if (tenNhom) chuLuat.push({ ma: nhom, trich: tenNhom });
  const dong = tenDong().get(nhom) || [];
  for (const d of dong) { const trich = gon(d.nguyenVan).replace(/^(?:-\s*)+/, ''); if (trich && !(chuLuat.length && chuLuat[chuLuat.length - 1].trich === trich)) chuLuat.push({ ma: d.ma, trich }); }
  if (!chuLuat.length) return null;
  const trongDong = timNetTrongTenDong(nhom, dong, (t) => (bang.truc.find((x) => x.id === t) || {}).net || null);
  const net = Object.entries(the.net).map(([id, t]) => {
    if (t.trangThai === 'CHUA_THAY') return { id, doiChung: null };
    // Ký theo cụm: danh sách cụm lập từ chính lời hai mô hình, nên không được làm đáp án mẫu để chấm chúng. Theo định nghĩa: mô hình chưa được hỏi như vậy.
    if ((t.xacNhan && t.xacNhan.theo) || (t.nguoiSoatThay && t.nguoiSoatThay.theo)) return null;
    if (t.trangThai === 'KHONG_DUNG') return { id, doiChung: 'KHONG' };
    if (t.nguoiSoatThay) return { id, doiChung: 'CO' };
    if (t.trongHaiPhieu) return null; // do chính mô hình đọc ra: không hỏi lại, cũng không lấy làm đáp án mẫu
    // Đối chứng CÓ: chỉ lấy ô mà chính chữ gửi đi cho thấy (tên nhóm hoặc tên dòng tự nêu).
    return t.trongLoiVanNhom.length || (trongDong[id] || []).length ? { id, doiChung: 'CO' } : null;
  }).filter(Boolean);
  return net.some((n) => n.doiChung === null) || net.some((n) => n.doiChung === 'KHONG') ? { id: `net:${nhom}`, nhom, chuLuat, net } : null;
}

// Ca bẫy: nhóm bịa, đáp án rõ, để cổng tự chấm biết mô hình có đọc thật và không suy từ tên hàng. Không phải chữ Biểu thuế.
const bay = (id, dong, net) => ({ id: `bay:${id}`, nhom: null, chuLuat: dong.map(([ma, trich]) => ({ ma, trich })), net: Object.entries(net).map(([k, v]) => ({ id: k, doiChung: v })) });
export const CA_BAY_NET = [
  bay('dao-keo', [['0001', 'Dao và kéo'], ['000110', 'Dao'], ['000120', 'Kéo'], ['000190', 'Loại khác']], { chatLieu: 'KHONG', lamViec: 'KHONG', cheBien: 'KHONG' }),
  bay('bom', [['0002', 'Bơm'], ['000210', 'Hoạt động bằng điện'], ['000220', 'Hoạt động bằng tay'], ['000290', 'Loại khác']], { chatLieu: 'KHONG', lamViec: 'CO' }),
  bay('qua', [['0003', 'Quả xoài'], ['000310', 'Tươi hoặc ướp lạnh'], ['000320', 'Đã sấy khô'], ['000390', 'Loại khác']], { lamViec: 'KHONG', cheBien: 'CO' }),
  bay('hop', [['0004', 'Hộp'], ['000410', 'Bằng nhôm'], ['000420', 'Bằng gỗ'], ['000490', 'Loại khác']], { chatLieu: 'CO', congDung: 'KHONG', lamViec: 'KHONG' }),
];

export function taoVao(nhom) {
  return [...nhom.map(taoDong).filter(Boolean), ...CA_BAY_NET];
}

const TRUC_THEO_NET = new Map(bang.net.map((n) => [n.id, bang.truc.filter((t) => t.net === n.id)]));
const HUONG_DAN = [
  'Bạn đọc chữ của Biểu thuế nhập khẩu Việt Nam cho MỘT nhóm hàng 4 số: tên nhóm, tên phân nhóm 6 số, tên dòng 8 số.',
  'Bạn nhận danh sách NÉT BẢN CHẤT. Với TỪNG nét, trả lời: chữ luật của nhóm này có dùng nét đó để nói hàng nào vào nhóm, vào phân nhóm hay vào dòng nào không?',
  'Làm theo thứ tự: đọc hết từng dòng, chép vào ô cum các cụm từ có thể thuộc nét đó (tối đa 3 cụm, kèm mã dòng); sau đó mới quyết định traLoi.',
  '- CO: có ít nhất một dòng nêu một đặc điểm của hàng thuộc nét đó. Bắt buộc chép NGUYÊN VĂN cụm từ ngắn nhất nêu đặc điểm đó (tối đa 15 từ) vào ô trich, mã của dòng chứa nó vào ô ma, và trục phù hợp nhất vào ô truc.',
  '- KHONG: không dòng nào nêu đặc điểm thuộc nét đó.',
  'Chỉ dựa vào chữ được đưa. Tên gọi của loại hàng (ví dụ "máy tiện", "cá hồi") KHÔNG tính là một nét, dù tên đó khiến bạn đoán được chất liệu, công dụng hay cách làm việc. Chỉ tính khi chữ nêu đặc điểm ra thành lời, ví dụ "bằng nhựa", "dạng bột", "dùng cho xe có động cơ", "hoạt động bằng điện", "đã sấy khô". Ngoại lệ duy nhất, chỉ cho nét chatLieu: tên nhóm chính là tên một chất hoặc một loài ("axit nitric", "thịt lợn") thì tên đó là chất liệu.',
  'Các chữ "loại khác", "bộ phận", mã số không tự chúng là một nét, trừ khi nét đó nói về hoàn chỉnh hay bộ phận.',
  'Không bỏ sót nét nào. Trả về DUY NHẤT JSON dạng {"net":[{"id":"<id nét>","cum":[{"ma":"...","trich":"..."}],"traLoi":"CO|KHONG","ma":"...","truc":"...","trich":"..."}]}. Khi KHONG thì để ma, truc, trich rỗng.',
].join('\n');

export function chiaChuLuat(chuLuat, tran = TRAN_CHU_MOT_LAN) {
  const phan = [[]]; let dai = 0;
  for (const d of chuLuat) {
    const n = d.trich.length + 12;
    if (dai + n > tran && phan[phan.length - 1].length) { phan.push([]); dai = 0; }
    phan[phan.length - 1].push(d); dai += n;
  }
  return phan;
}

export function taoLoiNhac(net, chuLuat) {
  const ds = net.map((n) => { const x = bang.net.find((b) => b.id === n.id); return { id: n.id, ten: x.ten, cauHoi: x.cauHoi, truc: TRUC_THEO_NET.get(n.id).map((t) => ({ id: t.id, nghia: t.dinhNghia ? `${t.moTa} ${t.dinhNghia}` : t.moTa })) }; });
  // Không gửi ô doiChung.
  return [
    { role: 'system', content: HUONG_DAN },
    { role: 'user', content: `CHỮ LUẬT:\n${chuLuat.map((d) => `[${d.ma}] ${d.trich}`).join('\n')}\n\nCÁC NÉT CẦN ĐỌC:\n${JSON.stringify(ds)}` },
  ];
}

/** Kiểm câu trả lời CÓ: cụm từ phải nằm nguyên văn ở dòng mang đúng mã. Trục lạ hoặc sai nét thì bỏ ô trục, không bỏ câu trả lời. */
export function docTraLoiNet(noiDung, net, chuLuat) {
  const s = String(noiDung || ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!j || !Array.isArray(j.net)) return null;
  const thay = new Map();
  // Câu trả lời tốt hơn thắng khi mô hình tách một nét thành nhiều mục: CÓ có chứng, rồi CÓ thiếu chứng, rồi KHÔNG.
  const hang = { CO: 3, CO_KHONG_CHUNG: 2, KHONG_HOP_LE: 1, KHONG: 0 };
  const ghi = (x) => { const cu = thay.get(x.id); if (!cu || hang[x.traLoi] > hang[cu.traLoi]) thay.set(x.id, x); };
  for (const x of j.net) {
    if (!x) continue;
    // qwen4:35b-a3b hay ghi id của TRỤC ("lamViec.nguonNangLuong") vào ô id của nét; trục thuộc đúng một nét nên nhận lại được.
    const idGoc = String(x.id || ''); const id = net.some((n) => n.id === idGoc) ? idGoc : idGoc.split('.')[0];
    if (!net.some((n) => n.id === id)) continue;
    if (x.traLoi === 'KHONG') { ghi({ id, traLoi: 'KHONG' }); continue; }
    if (x.traLoi !== 'CO') { ghi({ id, traLoi: 'KHONG_HOP_LE' }); continue; }
    const trich = gon(x.trich).replace(/^["“]|["”]$/g, ''); const ma = String(x.ma || '').replace(/\D/g, '');
    // Nhiều cụm nối bằng dấu chấm phẩy, hoặc cụm nằm ở ô cum: mỗi cụm vẫn phải khớp nguyên văn mới được nhận.
    const ungVien = [{ trich, ma }, ...trich.split(';').map((t) => ({ trich: gon(t), ma })), ...(Array.isArray(x.cum) ? x.cum : []).map((c) => ({ trich: gon(c && c.trich), ma: String((c && c.ma) || '').replace(/\D/g, '') }))];
    let thayDong = null; let trichDung = trich;
    for (const u of ungVien) {
      const khop = u.trich.length >= 3 ? chuLuat.filter((d) => d.trich.toLowerCase().includes(u.trich.toLowerCase())) : [];
      if (khop.length) { thayDong = khop.find((d) => d.ma.replace(/\D/g, '') === u.ma) || khop[0]; trichDung = u.trich; break; }
    }
    const truc = [x.truc, idGoc].find((t) => TRUC_THEO_NET.get(id).some((y) => y.id === t)) || null;
    ghi({ id, traLoi: thayDong ? 'CO' : 'CO_KHONG_CHUNG', ma: thayDong ? thayDong.ma : ma.slice(0, 8), truc, trich: trichDung.slice(0, 200) });
  }
  return net.map((n) => thay.get(n.id) || { id: n.id, traLoi: 'BO_SOT' });
}

/** Gộp các phần của một nhóm dài: CÓ có chứng thắng; KHÔNG chỉ khi mọi phần đều KHÔNG. */
export function gopPhan(net, cacPhan) {
  return net.map((n) => {
    const ds = cacPhan.map((p) => p.find((x) => x.id === n.id));
    return ds.find((x) => x.traLoi === 'CO') || (ds.every((x) => x.traLoi === 'KHONG') ? { id: n.id, traLoi: 'KHONG' } : ds.find((x) => x.traLoi !== 'KHONG'));
  });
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
  process.on('SIGTERM', () => { dung = true; }); process.on('SIGINT', () => { dung = true; });
  let i = 0; let loi = 0;
  const tho = async () => {
    while (!dung && i < con.length) {
      const d = con[i]; i += 1; let kq;
      try {
        const cacPhan = [];
        for (const phan of chiaChuLuat(d.chuLuat)) {
          const p = [];
          for (const n of d.net) {
            let mot = null;
            for (let lan = 0; lan < 2 && !mot; lan += 1) mot = docTraLoiNet(await goiMoHinh({ url, mode, model, apiKey, messages: taoLoiNhac([n], phan) }), [n], phan);
            if (!mot) throw new Error('KHONG_DOC_DUOC_JSON');
            p.push(...mot);
          }
          cacPhan.push(p);
        }
        kq = { id: d.id, nhom: d.nhom, moHinh: model, net: gopPhan(d.net, cacPhan) };
      } catch (e) { kq = { id: d.id, nhom: d.nhom, moHinh: model, loi: String((e && e.message) || e).slice(0, 200) }; loi += 1; }
      fs.writeSync(fd, `${JSON.stringify(kq)}\n`); fs.fsyncSync(fd);
    }
  };
  await Promise.all(Array.from({ length: luong }, tho));
  fs.closeSync(fd);
  console.log(`doc-net-gpu: mô hình ${model}, đầu vào ${dong.length}, đã có ${daXong.size}, vừa chạy ${i}, lỗi ${loi}${dung ? ', bị ngắt giữa chừng (chạy lại sẽ làm tiếp)' : ''}`);
  if (dung) process.exitCode = 143;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const lay = (ten) => { const a = process.argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const tepVao = lay('tao-vao');
  if (tepVao) {
    const chiDinh = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x)); const dau = Number(lay('dau')) || 0;
    const xep = nhomTheoToKhai();
    const chon = [...new Set([...chiDinh, ...(dau || !chiDinh.length ? (dau ? xep.slice(0, dau) : xep).map((x) => x.nhom) : [])])];
    const dong = taoVao(chon);
    fs.writeFileSync(tepVao, dong.map((d) => JSON.stringify(d)).join('\n') + '\n');
    const o = dong.filter((d) => d.nhom).flatMap((d) => d.net); const tong = xep.reduce((s, x) => s + x.soToKhai, 0);
    const phu = xep.filter((x) => chon.includes(x.nhom)).reduce((s, x) => s + x.soToKhai, 0);
    console.log(`đã ghi ${dong.filter((d) => d.nhom).length}/${chon.length} nhóm và ${CA_BAY_NET.length} ca bẫy; ô cần đọc ${o.filter((n) => n.doiChung === null).length}; đối chứng CÓ ${o.filter((n) => n.doiChung === 'CO').length}, KHÔNG ${o.filter((n) => n.doiChung === 'KHONG').length}; số lần gọi mỗi phiếu ${dong.reduce((s, d) => s + chiaChuLuat(d.chuLuat).length * d.net.length, 0)}; các nhóm này chiếm ${phu}/${tong} tờ khai trong kho`);
  } else {
    const vao = lay('vao'); const ra = lay('ket-qua-jsonl') || process.env.OZ_GPU_KET_QUA;
    if (!vao || !ra) { console.error('Cần --vao=<tệp> và --ket-qua-jsonl=<tệp> (hoặc biến OZ_GPU_KET_QUA)'); process.exit(2); }
    chayPhieu({ vao, ra }).catch((e) => { console.error(String((e && e.message) || e)); process.exit(1); });
  }
}
