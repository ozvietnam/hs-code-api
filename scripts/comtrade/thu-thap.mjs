#!/usr/bin/env node
// scripts/comtrade/thu-thap.mjs — Thu thập số liệu UN Comtrade "Việt Nam nhập từ Trung Quốc" theo mã HS 6 số, dựng thư viện NỘI BỘ.
//
// Hai chiều (cùng một dòng hàng, hai nước báo cáo):
//   vn-nhap : Việt Nam (M49 704) báo cáo NHẬP từ Trung Quốc (156), giá CIF. Đầy đủ hơn nhưng công bố chậm (năm gần nhất thường trễ 1–2 năm).
//   tq-xuat : Trung Quốc báo cáo XUẤT sang Việt Nam, giá FOB. Công bố sớm hơn. Hai chiều lệch nhau là chuyện bình thường (định giá,
//             thời điểm, hàng quá cảnh) và chính độ lệch cũng là thông tin.
//
// GIẤY PHÉP: key miễn phí của UN Comtrade chỉ dùng NỘI BỘ. Đăng lại / phát số liệu gốc ra ngoài (kể cả qua chatbot cho khách) cần gói
// Premium Pro hoặc xin phép comtrade@un.org. Vì vậy thư mục ra mặc định nằm trong data/oz-export/ (đã chặn trong .gitignore);
// KHÔNG commit số liệu vào repo công khai.
//
// Khoá: biến môi trường COMTRADE_KEY, hoặc --khoa-tep=<tệp chứa COMTRADE_KEY=...>. Script không bao giờ in khoá.
//
// Dùng:
//   node scripts/comtrade/thu-thap.mjs --nam=2017-2025 [--thang=202201-202312] [--chieu=vn-nhap,tq-xuat] [--ra=data/oz-export/comtrade]
//   node scripts/comtrade/thu-thap.mjs --chi-dung-lai        # chỉ dựng lại thư viện từ tệp thô đã có, không gọi mạng
// Chạy lại được: kỳ nào đã có tệp thô thì bỏ qua (trừ --lam-lai). Không dùng ký tự phần trăm ASCII.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const API = 'https://comtradeapi.un.org/data/v1/get/C';
export const CHIEU = Object.freeze({
  'vn-nhap': { reporterCode: 704, partnerCode: 156, flowCode: 'M', gia: 'CIF' },
  'tq-xuat': { reporterCode: 156, partnerCode: 704, flowCode: 'X', gia: 'FOB' },
});
// Phương thức vận tải (motCode) của UN Comtrade; 0 là tổng mọi phương thức.
export const PHUONG_THUC = Object.freeze({ 0: 'tong', 1000: 'hang-khong', 2000: 'duong-thuy', 2100: 'duong-bien', 2200: 'duong-song', 3000: 'duong-bo', 3100: 'duong-sat', 3200: 'duong-bo-o-to', 9000: 'khac', 9900: 'khong-ro' });

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

export function phanTichThamSo(argv) {
  const lay = (ten) => { const a = argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const khoang = (s, dai) => {
    if (!s) return [];
    const [a, b] = s.split('-').map((x) => x.trim());
    if (!new RegExp(`^\\d{${dai}}$`).test(a) || (b && !new RegExp(`^\\d{${dai}}$`).test(b))) throw new Error(`khoảng kỳ không hợp lệ: ${s}`);
    if (dai === 4) { const ds = []; for (let y = Number(a); y <= Number(b || a); y += 1) ds.push(String(y)); return ds; }
    const ds = [];
    let y = Number(a.slice(0, 4)); let m = Number(a.slice(4));
    const yb = Number((b || a).slice(0, 4)); const mb = Number((b || a).slice(4));
    while (y < yb || (y === yb && m <= mb)) { ds.push(`${y}${String(m).padStart(2, '0')}`); m += 1; if (m > 12) { m = 1; y += 1; } }
    return ds;
  };
  const chieu = (lay('chieu') || 'vn-nhap,tq-xuat').split(',').map((x) => x.trim()).filter(Boolean);
  for (const c of chieu) if (!CHIEU[c]) throw new Error(`chiều không hỗ trợ: ${c}`);
  return {
    nam: khoang(lay('nam'), 4),
    thang: khoang(lay('thang'), 6),
    chieu,
    ra: path.resolve(GOC, lay('ra') || 'data/oz-export/comtrade'),
    khoaTep: lay('khoa-tep'),
    lamLai: argv.includes('--lam-lai'),
    chiDungLai: argv.includes('--chi-dung-lai'),
    nghiMs: Number(lay('nghi-ms') || 2500),
  };
}

function docKhoa(khoaTep) {
  if (process.env.COMTRADE_KEY) return process.env.COMTRADE_KEY.trim();
  if (khoaTep && fs.existsSync(khoaTep)) {
    const dong = fs.readFileSync(khoaTep, 'utf8').split(/\r?\n/).find((l) => l.startsWith('COMTRADE_KEY='));
    if (dong) return dong.slice('COMTRADE_KEY='.length).trim();
  }
  return '';
}

/** Gọi một kỳ; chờ và thử lại khi 429 / 5xx (tối đa 6 lần). Không in khoá. */
async function goiKy(khoa, tanSuat, chieu, ky, nghiMs) {
  const c = CHIEU[chieu];
  const url = `${API}/${tanSuat}/HS?reporterCode=${c.reporterCode}&partnerCode=${c.partnerCode}&flowCode=${c.flowCode}&cmdCode=AG6&period=${ky}&includeDesc=true`;
  for (let lan = 1; lan <= 6; lan += 1) {
    const res = await fetch(url, { headers: { 'Ocp-Apim-Subscription-Key': khoa }, signal: AbortSignal.timeout(180000) });
    if (res.status === 429 || res.status >= 500) {
      const sau = Number(res.headers.get('retry-after')) || lan * 10;
      console.log(`  ${chieu} ${ky}: HTTP ${res.status}, chờ ${sau}s rồi thử lại`);
      await res.text().catch(() => '');
      await ngu(sau * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`${chieu} ${ky}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    const d = await res.json();
    if (d.error) throw new Error(`${chieu} ${ky}: ${String(d.error).slice(0, 200)}`);
    await ngu(nghiMs);
    return d;
  }
  throw new Error(`${chieu} ${ky}: thử lại quá số lần`);
}

const tepTho = (ra, chieu, tanSuat, ky) => path.join(ra, 'tho', `${chieu}-${tanSuat}-${ky}.json.gz`);

/** Một dòng Comtrade → một dòng thư viện gọn. */
export function chuanHoaDong(x, chieu) {
  const so = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    chieu,
    ky: String(x.period),
    tanSuat: x.freqCode,
    hs6: String(x.cmdCode),
    moTaEn: x.cmdDesc || null,
    phuongThuc: PHUONG_THUC[x.motCode] || `mot-${x.motCode}`,
    giaTriUSD: so(x.primaryValue),
    cif: so(x.cifvalue),
    fob: so(x.fobvalue),
    soLuong: so(x.qty),
    donVi: x.qtyUnitAbbr || (x.qtyUnitCode != null ? `ma-${x.qtyUnitCode}` : null),
    soLuongUocTinh: Boolean(x.isQtyEstimated),
    khoiLuongTinhKg: so(x.netWgt),
    phanLoai: x.classificationCode || null,
  };
}

/** Dựng thư viện từ các tệp thô: thu-vien/<chieu>-<A|M>.jsonl và chi-muc-hs6.json (tóm tắt theo mã). */
export function dungThuVien(ra) {
  const thuMucTho = path.join(ra, 'tho');
  const tepThoDs = fs.existsSync(thuMucTho) ? fs.readdirSync(thuMucTho).filter((f) => f.endsWith('.json.gz')).sort() : [];
  const nhom = new Map();
  const chiMuc = new Map();
  for (const f of tepThoDs) {
    const m = f.match(/^(vn-nhap|tq-xuat)-([AM])-(\d{4,6})\.json\.gz$/);
    if (!m) continue;
    const [, chieu, tanSuat] = m;
    const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(thuMucTho, f))).toString('utf8'));
    const khoa = `${chieu}-${tanSuat}`;
    if (!nhom.has(khoa)) nhom.set(khoa, []);
    for (const x of d.data || []) {
      const r = chuanHoaDong(x, chieu);
      nhom.get(khoa).push(r);
      if (tanSuat !== 'A') continue;
      if (!chiMuc.has(r.hs6)) chiMuc.set(r.hs6, { hs6: r.hs6, moTaEn: r.moTaEn, nam: {} });
      const cm = chiMuc.get(r.hs6);
      if (!cm.moTaEn && r.moTaEn) cm.moTaEn = r.moTaEn;
      cm.nam[r.ky] = cm.nam[r.ky] || {};
      const o = (cm.nam[r.ky][chieu] = cm.nam[r.ky][chieu] || { phuongThuc: {} });
      if (r.phuongThuc === 'tong') Object.assign(o, { giaTriUSD: r.giaTriUSD, soLuong: r.soLuong, donVi: r.donVi, khoiLuongTinhKg: r.khoiLuongTinhKg, donGiaUSD: r.giaTriUSD && r.soLuong ? r.giaTriUSD / r.soLuong : null });
      else o.phuongThuc[r.phuongThuc] = r.giaTriUSD;
    }
  }
  fs.mkdirSync(path.join(ra, 'thu-vien'), { recursive: true });
  const thongKe = {};
  for (const [khoa, rows] of nhom) {
    fs.writeFileSync(path.join(ra, 'thu-vien', `${khoa}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    const tong = rows.filter((r) => r.phuongThuc === 'tong');
    const theoKy = {};
    for (const r of tong) theoKy[r.ky] = (theoKy[r.ky] || 0) + (r.giaTriUSD || 0);
    thongKe[khoa] = { soDong: rows.length, soDongTong: tong.length, tongTheoKyTyUSD: Object.fromEntries(Object.entries(theoKy).sort().map(([k, v]) => [k, Math.round(v / 1e7) / 100])) };
  }
  const chiMucObj = Object.fromEntries([...chiMuc.entries()].sort());
  fs.writeFileSync(path.join(ra, 'chi-muc-hs6.json'), JSON.stringify({
    nguon: 'UN Comtrade (comtradeapi.un.org), dùng nội bộ theo điều khoản key miễn phí',
    dungLuc: new Date().toISOString(),
    ghiChu: 'vn-nhap: Việt Nam báo cáo nhập từ Trung Quốc (CIF); tq-xuat: Trung Quốc báo cáo xuất sang Việt Nam (FOB). donGiaUSD = giaTriUSD / soLuong theo donVi.',
    thongKe,
    hs6: chiMucObj,
  }));
  return { thongKe, soMaHs6: chiMuc.size };
}

async function main() {
  const o = phanTichThamSo(process.argv.slice(2));
  fs.mkdirSync(path.join(o.ra, 'tho'), { recursive: true });
  if (!o.chiDungLai) {
    const khoa = docKhoa(o.khoaTep);
    if (!khoa) throw new Error('Thiếu khoá: đặt COMTRADE_KEY hoặc --khoa-tep=<tệp>');
    const viec = [];
    for (const chieu of o.chieu) {
      for (const ky of o.nam) viec.push({ chieu, tanSuat: 'A', ky });
      for (const ky of o.thang) viec.push({ chieu, tanSuat: 'M', ky });
    }
    let goi = 0; let rong = 0; let boQua = 0;
    for (const v of viec) {
      const tep = tepTho(o.ra, v.chieu, v.tanSuat, v.ky);
      if (!o.lamLai && fs.existsSync(tep) && fs.statSync(tep).size > 0) { boQua += 1; continue; }
      const d = await goiKy(khoa, v.tanSuat, v.chieu, v.ky, o.nghiMs);
      goi += 1;
      const n = (d.data || []).length;
      if (!n) { rong += 1; console.log(`  ${v.chieu} ${v.tanSuat} ${v.ky}: chưa có số liệu`); continue; }
      fs.writeFileSync(tep, zlib.gzipSync(JSON.stringify(d)));
      console.log(`  ${v.chieu} ${v.tanSuat} ${v.ky}: ${n} dòng`);
    }
    console.log(`goi=${goi} | chuaCoSoLieu=${rong} | boQuaDaCo=${boQua}`);
  }
  const kq = dungThuVien(o.ra);
  console.log(`thuVien | soMaHs6=${kq.soMaHs6}`);
  for (const [k, v] of Object.entries(kq.thongKe)) console.log(`  ${k}: ${v.soDong} dòng (${v.soDongTong} dòng tổng) | tỷ USD theo kỳ ${JSON.stringify(v.tongTheoKyTyUSD)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`LOI: ${e.message}`); process.exit(1); });
}
