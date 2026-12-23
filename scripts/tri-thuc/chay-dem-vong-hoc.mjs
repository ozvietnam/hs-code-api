#!/usr/bin/env node
// scripts/tri-thuc/chay-dem-vong-hoc.mjs — CLI chạy đêm tự động khép vòng học (#2988 Mục 4, #3008).
//
// Ngoại tuyến 100 phần trăm, không LLM, không mạng. Mặc định KHÔNG sửa data/thuc-the/ và không ghi cơ sở dữ liệu: chỉ in ra
// mục nào sẽ được ghi vào đâu. Hai cờ ghi (cần kèm --duc-tu-dien-chuan):
//   --ghi-thuc-the  : mục đúc từ nguồn CÔNG KHAI (ca có nguon "tb-tchq:<số>", thông báo thuộc nửa được đúc) vào nguồn
//                     data/thuc-the/nguon/ten-thi-truong-<chương>.json rồi dựng lại data/thuc-the/<chương>.jsonl;
//   --nap-kho-rieng : mục đúc từ ca của khách hoặc phản hồi nhân viên vào kho riêng kho_dap_an (napSeedDuyet, cần HS_DATABASE_URL).
// Ca của khách không bao giờ đi vào data/thuc-the/. Chạy lại không sinh trùng.
// Dùng:
//   node scripts/tri-thuc/chay-dem-vong-hoc.mjs [--thu-muc-so-vong <dir>] [--ra <dir-ngoai-repo>]
//     [--tu YYYY-MM-DD] [--ngay YYYY-MM-DD] [--gioi-han N] [--duc-tu-dien-chuan]
//     [--tep-ca-da-soat <jsonl>] [--tep-bong-cf <jsonl>]
//     [--bo-qua-do-sach] [--gia-lap-tut N] [--dry-run] [--ghi-thuc-the] [--nap-kho-rieng]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chayDemVongHoc, kiemThuMucRaAnToan } = require('../../lib/tri-thuc/chay-dem-vong-hoc.js');
const { nuaCuaSo, chuanSoThongBao, lyDoBanGhiHong } = require('../../lib/tri-thuc/chia-doi-tb-tchq.js');
const { chuan: chuanTen, namTron } = require('../../lib/tri-thuc/ten-tu-thong-bao.js');
const { loiKhachDaNoi, chuanKhoa, chuaCumAnToan } = require('../../lib/tri-thuc/tu-dien-chuan-dau-ra.js');
const { timThucThe, chuanKhop, datLai } = require('../../lib/tri-thuc/thuc-the.js');
const { napSeedDuyet } = require('../../lib/kho-dap-an.js');

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const THUC_THE = path.join(GOC, 'data', 'thuc-the');
const CACH_TB = 'TB_TCHQ_XAC_NHAN';
const DAU_PHAN_TRAM = String.fromCharCode(37);
// Chỉ cho lời mô tả hàng, không bao giờ cho câu luật trích: đổi một ký tự trong câu luật là hết ghim được.
const chuPhanTram = (s) => String(s).split(DAU_PHAN_TRAM).join(' phần trăm');

const CO_GIA_TRI = new Set([
  '--thu-muc-so-vong',
  '--tep-so-vong',
  '--tep-phan-hoi',
  '--tep-ca-da-soat',
  '--tep-bong-cf',
  '--ra',
  '--tu',
  '--ngay',
  '--gioi-han',
  '--thu-muc-thuc-the',
  '--thu-muc-nguon',
  '--thu-muc-luat',
  '--gia-lap-tut',
  '--so-ca-do',
]);
const CO_BAT_TAT = new Set(['--dry-run', '--duc-tu-dien-chuan', '--bo-qua-do-sach', '--ghi-thuc-the', '--nap-kho-rieng']);

function loiThamSo(msg) {
  const err = new Error(msg);
  err.exitCode = 2;
  return err;
}

function phanTichThamSo(argv) {
  const map = new Map();
  for (let i = 0; i < argv.length; i += 1) {
    const tok = String(argv[i] || '');
    if (!tok.startsWith('--')) throw loiThamSo(`Lỗi: đối số không hợp lệ (${tok})`);
    const eq = tok.indexOf('=');
    if (eq >= 0) {
      const k = tok.slice(0, eq);
      const v = tok.slice(eq + 1).trim();
      if (CO_BAT_TAT.has(k)) throw loiThamSo(`Lỗi: cờ ${k} không nhận giá trị gán`);
      if (!CO_GIA_TRI.has(k)) throw loiThamSo(`Lỗi: cờ không hỗ trợ (${k})`);
      if (!v) throw loiThamSo(`Lỗi: ${k} phải có giá trị`);
      map.set(k, v);
    } else if (CO_BAT_TAT.has(tok)) {
      map.set(tok, true);
    } else if (CO_GIA_TRI.has(tok)) {
      const ke = argv[i + 1];
      if (ke === undefined || ke.startsWith('--') || !ke.trim()) throw loiThamSo(`Lỗi: ${tok} thiếu giá trị`);
      map.set(tok, ke.trim());
      i += 1;
    } else {
      throw loiThamSo(`Lỗi: cờ không hỗ trợ (${tok})`);
    }
  }
  return map;
}

/** Số thông báo của một ca công khai được phép đúc; null khi ca là của khách, hoặc thông báo thuộc nửa chỉ dùng để đo. */
export function soThongBaoCongKhai(nguon) {
  const m = /^tb-tchq:(.{3,40})$/.exec(String(nguon || ''));
  const so = m ? chuanSoThongBao(m[1]) : '';
  return so && nuaCuaSo(so) === 'DUC' ? so : null;
}

/**
 * Giả định phải nói rõ khi kết luận bằng tên ngắn: mọi điều kiện của mục mà chính cái tên đó chưa nói. Ghi bằng lời của
 * thông báo; điều kiện không có lời trích thì ghi bằng chữ dòng luật. Căn cứ luật của từng điều kiện nằm ở vết.
 */
function giaDinhCuaTen(muc, tenNgan) {
  const ten = chuanKhoa(tenNgan);
  const ds = [...new Set(muc.dieuKienBatBuoc.filter((dk) => !loiKhachDaNoi(dk, muc, ten))
    .map((dk) => dk.trich || dk.loiTraLoi || dk.nhan || `${dk.khoa}: ${dk.giaTri}`))];
  return ds.filter((x) => !ds.some((o) => o !== x && chuaCumAnToan(chuanKhoa(o), chuanKhoa(x)))); // lời nằm trọn trong lời khác thì bỏ
}

/** Một mục đã đúc từ thông báo công khai -> một bản ghi nguồn tên thị trường (khuôn có sẵn của dung-thuc-the.mjs, mục 6c). */
export function banGhiNguonTuMucDuc(x) {
  const so = soThongBaoCongKhai(x?.nguon);
  const muc = x?.mucChuan;
  if (!so || !muc || !x.tenNgan) return null;
  const vet = muc.vetKiemTra.vet.map((b) => ({ bac: b.bac, chon: String(b.chon).replace(/^bieu:/, ''), trich: b.trich.map((t) => ({ id: t.id, cau: t.cau })) }));
  return {
    id: `tb${so.replace(/[^0-9A-Z]+/gi, '-')}:${muc.maHsChot}:${chuanKhoa(x.tenNgan).replace(/\s+/g, '-').slice(0, 40)}`,
    ten: x.tenNgan.charAt(0).toLocaleUpperCase('vi') + x.tenNgan.slice(1),
    moTa: chuPhanTram(muc.tenHangGoc),
    ma: muc.maHsChot,
    giaDinh: giaDinhCuaTen(muc, x.tenNgan).map(chuPhanTram),
    vetA: vet,
    moHinhA: 'chuoi-di-bac',
    // Thông báo chỉ kết luận mã: đường của nó là chính các nút trên cây biểu dẫn tới mã đó.
    vetB: vet.map((b) => ({ bac: b.bac, chon: b.chon, trich: b.trich.slice(0, 1) })),
    moHinhB: `tb-tchq:${so}`,
    cach: CACH_TB,
    miniMaxKhop: false,
    nguonTen: ['tb-tchq'],
  };
}

/**
 * Thông báo khác (cũng thuộc nửa được đúc) gọi hàng bằng đúng tên này mà kết luận mã khác: tên chưa nói đủ dữ kiện quyết định.
 * Ví dụ "dây hàn bằng thiếc có lõi là chất trợ dung": không bạc thì 83113091, có từ 2 phần trăm bạc thì 71069200.
 */
function thongBaoTraiMa(b, khoThongBao) {
  const ten = chuanTen(b.ten);
  for (const [ma, ds] of Object.entries(khoThongBao || {})) {
    if (!/^\d{8}$/.test(ma) || ma === b.ma) continue;
    const o = ds.find((x) => nuaCuaSo(x.tbTchqNumber) === 'DUC' && !lyDoBanGhiHong(x) && namTron(ten, chuanTen(x.productName)));
    if (o) return `THONG_BAO_KHAC_MA:${chuanSoThongBao(o.tbTchqNumber)}->${ma}`;
  }
  return null;
}

/**
 * Tên này đứng cạnh kho đang có thì sao: DA_CO (đã có mục cùng tên cùng mã), hoặc VA_MUC_KHAC (kho có mục khác mã mà tên nằm
 * trong tên này, hay tên này nằm trong tên nó: cửa vào thấy hai mã thì không kết luận, thêm vào chỉ làm câm cả hai), hoặc null.
 */
function soVoiKho(b, thuMucThucThe) {
  const co = timThucThe(b.ten, { thuMuc: thuMucThucThe }).filter((e) => e.chot?.ma);
  const trai = co.find((e) => e.chot.ma !== b.ma);
  if (trai) return `VA_MUC_KHAC:${trai.id}->${trai.chot.ma}`;
  return co.some((e) => chuanKhop(e.ten) === chuanKhop(b.ten)) ? 'DA_CO' : null;
}

/**
 * Gộp các mục đã đúc từ nguồn công khai về kho thực thể. ghi = false thì chỉ trả danh sách sẽ ghi.
 * Ghi vào tệp nguồn sẵn có rồi dựng lại tệp chương bằng chính dung-thuc-the.mjs (mọi cổng của nó áp dụng); dựng hỏng thì trả
 * tệp nguồn về như cũ. Trùng id, hoặc trùng tên và mã với bản ghi đã có: bỏ qua, nên chạy lại không sinh trùng.
 */
export function gopMucDucVaoThucThe(daDuc, { ghi = false, thuMucThucThe = THUC_THE, thuMucNguon = null, tepThongBao = path.join(GOC, 'data', 'precedents.json') } = {}) {
  const dirNguon = thuMucNguon || path.join(thuMucThucThe, 'nguon');
  const kq = { ghi, seGhi: [], daCo: [], boQua: [], chuongDungLai: [] };
  const theoChuong = new Map();
  let khoThongBao = null;
  for (const x of daDuc || []) {
    if (!soThongBaoCongKhai(x.nguon)) continue; // ca riêng: xem napMucDucVaoKhoRieng
    const b = banGhiNguonTuMucDuc(x);
    if (!b) { kq.boQua.push({ id: x.idCauHoi, lyDo: x.lyDoBoTenNgan || 'KHONG_CO_TEN_NGAN' }); continue; }
    const ch = b.ma.slice(0, 2);
    if (!theoChuong.has(ch)) {
      const tep = path.join(dirNguon, `ten-thi-truong-${ch}.json`);
      const cu = fs.existsSync(tep) ? fs.readFileSync(tep, 'utf8') : null;
      theoChuong.set(ch, { tep, cu, ds: cu ? JSON.parse(cu) : [], them: 0 });
    }
    const c = theoChuong.get(ch);
    const nhan = { id: b.id, ten: b.ten, ma: b.ma, giaDinh: b.giaDinh };
    const kho = soVoiKho(b, thuMucThucThe);
    if (kho === 'DA_CO' || c.ds.some((o) => o.id === b.id || (o.ma === b.ma && chuanKhoa(o.ten) === chuanKhoa(b.ten)))) { kq.daCo.push(nhan); continue; }
    khoThongBao ||= JSON.parse(fs.readFileSync(tepThongBao, 'utf8'));
    const trai = kho || thongBaoTraiMa(b, khoThongBao);
    if (trai) { kq.boQua.push({ id: x.idCauHoi, ten: b.ten, ma: b.ma, lyDo: trai }); continue; }
    c.ds.push(b);
    c.them += 1;
    kq.seGhi.push(nhan);
  }
  if (!ghi) return kq;
  for (const [ch, c] of [...theoChuong].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!c.them) continue;
    // Giữ lối viết của tệp đang có (thụt đầu dòng hay một dòng) để phần thay đổi chỉ là bản ghi mới.
    const thut = c.cu && /^\[\n( +)/.exec(c.cu);
    const chu = `${JSON.stringify(c.ds, null, thut ? thut[1].length : (c.cu ? 0 : 1))}${c.cu === null || c.cu.endsWith('\n') ? '\n' : ''}`;
    fs.writeFileSync(c.tep, chu, 'utf8');
    try {
      const coE5 = fs.existsSync(path.join(thuMucThucThe, `${ch}.e5.json`));
      execFileSync(process.execPath, [path.join(GOC, 'scripts', 'tri-thuc', 'dung-thuc-the.mjs'), '--chuong', ch,
        '--thu-muc-nguon', dirNguon, '--thu-muc-ra', thuMucThucThe, ...(coE5 ? [] : ['--khong-e5'])], { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
    } catch (err) {
      if (c.cu === null) fs.rmSync(c.tep, { force: true }); else fs.writeFileSync(c.tep, c.cu, 'utf8');
      throw new Error(`DUNG_LAI_THUC_THE_HONG:${ch}: ${String(err?.stderr || err?.message || err).slice(0, 600)}`);
    }
    kq.chuongDungLai.push(ch);
  }
  if (kq.chuongDungLai.length) datLai(); // kho trên đĩa vừa đổi: bộ nạp phải đọc lại
  return kq;
}

/** Mục đúc từ ca của khách hoặc phản hồi nhân viên: chỉ vào kho riêng đã có (kho_dap_an), không bao giờ ra data/thuc-the/. */
export async function napMucDucVaoKhoRieng(daDuc, { ghi = false, nap = napSeedDuyet, db = undefined } = {}) {
  const kq = { ghi, seNap: 0, daNap: 0, loi: {} };
  for (const x of daDuc || []) {
    if (/^tb-tchq:/.test(String(x.nguon || ''))) continue;
    kq.seNap += 1;
    if (!ghi) continue;
    const muc = x.mucChuan;
    const conHoi = muc.dieuKienBatBuoc.filter((dk) => dk.nguonDuKien === 'TRA_LOI');
    const r = await nap({
      tenHang: muc.tenHangGoc,
      // Dữ kiện chỉ có nhờ hỏi thêm vào khoá của đáp án: khách sau chưa trả lời thì không trúng.
      facts: conHoi.map((dk) => ({ key: dk.khoa.replace(/[^A-Za-z0-9_.]/g, '_'), value: String(dk.nhan || dk.giaTri) })),
    }, {
      status: 'REVIEW',
      results: [{ hs: muc.maHsChot, reason: 'Ca đã có người chốt, vết đạt kiemVet' }],
      missing: [], girRulesApplied: [], candidates: [],
    }, { moHinhCham: 'vong-hoc-dem' }, db === undefined ? {} : { db });
    if (r.ok) kq.daNap += 1; else kq.loi[r.lyDo] = (kq.loi[r.lyDo] || 0) + 1;
  }
  return kq;
}

export async function chayCli(argv = process.argv.slice(2), { inKetQua = true } = {}) {
  const args = phanTichThamSo(argv);
  if (args.has('--ra')) {
    try {
      kiemThuMucRaAnToan(path.resolve(args.get('--ra')));
    } catch (err) {
      throw loiThamSo(String(err?.message || err));
    }
  }
  const dryRun = args.has('--dry-run');
  const ducTuDienChuan = args.has('--duc-tu-dien-chuan');

  let gioiHan = Infinity;
  if (args.has('--gioi-han')) {
    const raw = args.get('--gioi-han');
    if (!/^[1-9]\d*$/.test(raw)) throw loiThamSo('Lỗi: --gioi-han phải là số nguyên dương');
    gioiHan = Number(raw);
  }

  let chayDoSach = null;
  if (args.has('--gia-lap-tut')) {
    const nTut = Number(args.get('--gia-lap-tut'));
    if (!Number.isInteger(nTut) || nTut < 0) throw loiThamSo('Lỗi: --gia-lap-tut phải là số nguyên không âm');
    chayDoSach = async () => ({
      ok: nTut === 0,
      cheDo: 'gia-lap-tut',
      soCa: 10,
      truoc: { coNhomDung: 10 },
      sau: { coNhomDung: Math.max(0, 10 - nTut) },
      tut: nTut,
    });
  } else if (args.has('--bo-qua-do-sach')) {
    chayDoSach = false;
  } else if (args.has('--so-ca-do')) {
    const soCa = Number(args.get('--so-ca-do'));
    if (!Number.isInteger(soCa) || soCa < 1) throw loiThamSo('Lỗi: --so-ca-do phải là số nguyên dương');
    chayDoSach = { soCa };
  } else {
    chayDoSach = { soCa: 5 };
  }

  const kq = await chayDemVongHoc({
    thuMucSoVong: args.get('--thu-muc-so-vong') || null,
    tepSoVong: args.get('--tep-so-vong') || null,
    tepPhanHoi: args.get('--tep-phan-hoi') || null,
    tepCaDaSoat: args.get('--tep-ca-da-soat') || null,
    tepBongCf: args.get('--tep-bong-cf') || null,
    thuMucRa: args.get('--ra') ? path.resolve(args.get('--ra')) : null,
    tu: args.get('--tu') || null,
    ngay: args.get('--ngay') || new Date().toISOString().slice(0, 10),
    gioiHan,
    ducTuDienChuan,
    dryRun,
    chayDoSach,
    thuMucThucThe: args.get('--thu-muc-thuc-the'),
    thuMucNguon: args.get('--thu-muc-nguon'),
    thuMucLuat: args.get('--thu-muc-luat'),
  });

  const daDuc = kq.tuDienChuan?.daDuc || [];
  // Có ca tụt trên bộ thử thì không ghi vào đâu cả.
  const choGhi = !dryRun && !kq.coCaTut;
  const gopThucThe = gopMucDucVaoThucThe(daDuc, {
    ghi: choGhi && args.has('--ghi-thuc-the'),
    ...(args.has('--thu-muc-thuc-the') ? { thuMucThucThe: path.resolve(args.get('--thu-muc-thuc-the')) } : {}),
    ...(args.has('--thu-muc-nguon') ? { thuMucNguon: path.resolve(args.get('--thu-muc-nguon')) } : {}),
  });
  const napKhoRieng = await napMucDucVaoKhoRieng(daDuc, { ghi: choGhi && args.has('--nap-kho-rieng') });

  const tomTatIn = {
    trangThai: kq.trangThai,
    daXuatGoiPrNhap: kq.daXuatGoiPrNhap,
    coCaTut: kq.coCaTut,
    dryRun: kq.dryRun,
    thongKeGom: kq.thongKeGom,
    tomTatNguDem: kq.tomTatNguDem,
    doSach: kq.doSach,
    topLoaiThieuNhat: kq.bangLoHong.topLoaiThieuNhat,
    topChuongThieuNhat: kq.bangLoHong.topChuongThieuNhat,
    tepDaGhi: kq.tepDaGhi,
    ...(kq.tuDienChuan ? { gopThucThe, napKhoRieng } : {}),
  };
  if (inKetQua) {
    console.log(JSON.stringify(tomTatIn, null, 2));
    console.log(kq.dongNhatKy);
  }
  return { kq, tomTatIn };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await chayCli(process.argv.slice(2));
  } catch (err) {
    const msg = String(err?.message || err);
    console.error(msg);
    const code = Number.isInteger(err?.exitCode)
      ? err.exitCode
      : (/^(CAM_GHI_THU_MUC_BAO_VE|NGAY_KHONG_HOP_LE|NGAY_TU_KHONG_HOP_LE|THIEU_THU_MUC_RA)/.test(msg) ? 2 : 1);
    process.exit(code);
  }
}
