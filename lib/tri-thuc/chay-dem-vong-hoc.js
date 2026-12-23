// lib/tri-thuc/chay-dem-vong-hoc.js — Vòng học tự động, nhịp 4 "CHẠY ĐÊM KHÉP VÒNG" (#2988 Mục 4, #3008).
//
// Chạy ngoại tuyến trên thư mục cấu hình hoặc thư mục ngoài git:
//   1. Đọc sổ vòng (so-vong.jsonl) + phản hồi (feedback.jsonl) qua lib/data-paths.js hoặc thuMucSoVong.
//   2. Gọi gomSoVong -> tạo hàng chờ ẩn danh và bang-lo-hong.json (xếp hạng chương & loại tín hiệu thiếu nhiều nhất).
//   3. Gọi chayNguDem (lib/tri-thuc/ngu-dem.js) tạo ứng viên bổ trợ lớp BO_TRO (0 đụng chot/ketLuan hay data/thuc-the/ thật).
//   4. Chạy đo trước/sau trên bộ thử sạch (chayDoSach) kèm thời điểm đo và commit; nếu có ca tụt (tut > 0) thì DỪNG,
//      tuyệt đối không xuất gói ứng viên PR nháp.
//   5. Khi tut === 0 và có ứng viên hợp lệ (không dryRun), xuất gói dữ liệu nháp (chỉ dữ liệu, 0 mã, không tự gộp)
//      kèm 1 dòng nhật ký số đo.
// Không LLM, không mạng, không chạm đường khách L1, không chứa ký tự phần trăm ASCII.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

let _mod = null;
function napPhuThuoc() {
  if (!_mod) {
    _mod = {
      ...require('../data-paths'),
      ...require('./so-vong'),
      ...require('./gom-so-vong'),
      ...require('./ngu-dem'),
      ...require('./thuc-the'),
      ...require('./chia-doi-tb-tchq'),
      ...require('./ghim-toa-do'),
    };
  }
  return _mod;
}

const GOC_REPO_MAC_DINH = path.resolve(__dirname, '..', '..');
const THU_MUC_BAO_VE = ['api', 'lib', 'data', '.git', 'scripts', 'docs', 'public', 'tests', 'node_modules'];
const KHOA_CAM_BO_SUNG = ['chot', 'ketLuan', 'docMotLan', 'dinhNghia', 'thuoc', 'chotBiLoai', 'lechCungMuc'];
const NGAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const KY_TU_CAM = String.fromCharCode(37);

const sachPhanTram = (s) => (typeof s === 'string' && s.includes(KY_TU_CAM) ? s.split(KY_TU_CAM).join(' phan tram') : s);

function sachSau(giaTri) {
  if (typeof giaTri === 'string') return sachPhanTram(giaTri);
  if (Array.isArray(giaTri)) return giaTri.map((x) => sachSau(x));
  if (giaTri && typeof giaTri === 'object') {
    const kq = {};
    for (const [k, v] of Object.entries(giaTri)) kq[k] = sachSau(v);
    return kq;
  }
  return giaTri;
}

const chuanHoaSoSanh = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);

function laNgayLichHopLe(chuoi) {
  if (!NGAY_RE.test(String(chuoi || ''))) return false;
  const [nam, thang, ngaySo] = String(chuoi).split('-').map(Number);
  if (thang < 1 || thang > 12 || ngaySo < 1 || ngaySo > 31) return false;
  const d = new Date(Date.UTC(nam, thang - 1, ngaySo));
  return d.getUTCFullYear() === nam && d.getUTCMonth() === thang - 1 && d.getUTCDate() === ngaySo;
}

function namTrongHoacBang(dich, gocCam) {
  const rel = path.relative(chuanHoaSoSanh(gocCam), chuanHoaSoSanh(dich));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function giaiDuongDanThuc(duongDan) {
  const tuyetDoi = path.resolve(String(duongDan || ''));
  let cur = tuyetDoi;
  const duoi = [];
  while (!fs.existsSync(cur)) {
    const cha = path.dirname(cur);
    if (cha === cur) break;
    duoi.unshift(path.basename(cur));
    cur = cha;
  }
  const gocThuc = fs.existsSync(cur) ? fs.realpathSync(cur) : cur;
  return path.join(gocThuc, ...duoi);
}

/**
 * Bảo đảm thư mục xuất không bao giờ ghi đè vào mã nguồn hay thư mục data/ thật của repo.
 */
function kiemThuMucRaAnToan(thuMucRa, gocRepo = GOC_REPO_MAC_DINH) {
  if (!thuMucRa || typeof thuMucRa !== 'string') {
    throw new Error('THIEU_THU_MUC_RA');
  }
  const gocThuc = fs.existsSync(gocRepo) ? fs.realpathSync(gocRepo) : path.resolve(gocRepo);
  const dichThuc = giaiDuongDanThuc(thuMucRa);
  if (chuanHoaSoSanh(dichThuc) === chuanHoaSoSanh(gocThuc)) {
    throw new Error(`CAM_GHI_THU_MUC_BAO_VE: khong duoc ghi vao goc repo (${thuMucRa})`);
  }
  for (const ten of THU_MUC_BAO_VE) {
    const camLogic = path.join(gocThuc, ten);
    const dsCam = [camLogic];
    try {
      if (fs.existsSync(camLogic)) dsCam.push(fs.realpathSync(camLogic));
    } catch {
      // Giữ camLogic nếu không đọc được realpath.
    }
    if (dsCam.some((c) => namTrongHoacBang(dichThuc, c))) {
      throw new Error(`CAM_GHI_THU_MUC_BAO_VE: khong duoc ghi vao ${ten}/ (${thuMucRa})`);
    }
  }
  return dichThuc;
}

function docJsonlAnToan(tep) {
  if (!tep || !fs.existsSync(tep)) return [];
  const kq = [];
  for (const line of fs.readFileSync(tep, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      kq.push(JSON.parse(line));
    } catch {
      // Bỏ qua dòng JSON hỏng để không chặn cả mẻ chạy đêm.
    }
  }
  return kq;
}

const _commitCache = new Map();
function layCommitHienTai(gocRepo = GOC_REPO_MAC_DINH) {
  const key = path.resolve(gocRepo);
  if (_commitCache.has(key)) return _commitCache.get(key);
  let kq = 'chua-ro';
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: gocRepo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (sha) kq = sha;
  } catch {
    kq = 'chua-ro';
  }
  _commitCache.set(key, kq);
  return kq;
}

function tongTinHieuChuong(c) {
  let tong = 0;
  for (const [k, v] of Object.entries(c || {})) {
    if (k === 'chuong' || k === 'soVong' || k === 'soThieu') continue;
    tong += Number(v) || 0;
  }
  return tong;
}

/**
 * Xếp hạng bảng lỗ hổng theo loại tín hiệu thiếu và theo chương thiếu nhiều nhất.
 */
function xepHangBangLoHong(gom, { ngay, tu, commit }) {
  const blh = gom?.bangLoHong || {};
  const theoTinHieu = blh.theoTinHieu || {};
  const xepHangLoaiThieu = Object.entries(theoTinHieu)
    .map(([loai, soVong]) => ({ loai, soVong: Number(soVong) || 0 }))
    .sort((a, b) => (b.soVong - a.soVong) || (a.loai < b.loai ? -1 : 1));
  const xepHangChuong = Array.isArray(blh.theoChuong)
    ? [...blh.theoChuong].sort((a, b) =>
      ((b.soThieu || 0) - (a.soThieu || 0))
      || (tongTinHieuChuong(b) - tongTinHieuChuong(a))
      || ((b.soVong || 0) - (a.soVong || 0))
      || (a.chuong < b.chuong ? -1 : 1))
    : [];

  return sachSau({
    ngay,
    tu: tu || null,
    commit,
    thongKe: gom?.thongKe || {},
    theoTinHieu,
    theoChuong: xepHangChuong,
    thieuCauNoi: Array.isArray(blh.thieuCauNoi) ? blh.thieuCauNoi : [],
    ...(Array.isArray(blh.cauHoiThuongHoi) ? { cauHoiThuongHoi: blh.cauHoiThuongHoi } : {}),
    xepHangLoaiThieu,
    xepHangChuong,
    topLoaiThieuNhat: xepHangLoaiThieu[0] || null,
    topChuongThieuNhat: xepHangChuong[0] || null,
  });
}

function chuanHoaKetQuaDo(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const tut = Math.max(0, Number(r.tut) || 0);
  const sai = Math.max(0, Number(r.sai) || 0);
  const biBacNham = Math.max(0, Number(r.biBacNham) || 0);
  const bacNhamChuong = Math.max(0, Number(r.bacNhamChuong) || 0);
  const tongTut = Math.max(tut, sai, biBacNham, bacNhamChuong);
  const okExplicit = r.ok === undefined ? true : Boolean(r.ok);
  return sachSau({
    ok: okExplicit && tongTut === 0,
    cheDo: r.cheDo || 'tuy-bien',
    soCa: Number.isFinite(Number(r.soCa)) ? Number(r.soCa) : null,
    truoc: r.truoc ?? null,
    sau: r.sau ?? null,
    tut: tongTut,
    ...(Number.isFinite(Number(r.caiThien)) ? { caiThien: Number(r.caiThien) } : {}),
    ...(Array.isArray(r.caTut) ? { caTut: r.caTut } : {}),
    chiTiet: r.chiTiet || null,
  });
}

async function doTrenThuMucThucThe(dsCa, thuMuc) {
  const { cuaVaoMoRong } = napPhuThuoc();
  let coNhomDung = 0;
  let dungDau = 0;
  const theoCa = new Map();
  for (const c of dsCa) {
    const r = await cuaVaoMoRong(c.ten, { thuMuc, batNghia: false, gioiHan: 20 });
    const ma4List = [];
    const them = (rawMa) => {
      const m = /^\d{4}/.exec(String(rawMa || '').replace(/^bieu:/, ''));
      if (m && !ma4List.includes(m[0])) ma4List.push(m[0]);
    };
    for (const e of Array.isArray(r?.thucThe) ? r.thucThe : []) {
      if (e?.chot?.ma) them(e.chot.ma);
      for (const t of Array.isArray(e?.thuoc) ? e.thuoc : []) them(t?.nut);
    }
    for (const cau of Array.isArray(r?.cau) ? r.cau : []) them(cau?.nut);
    const nhomDung = Array.isArray(c.nhomDung) ? c.nhomDung.map(String) : [];
    const co = nhomDung.some((m) => ma4List.includes(m));
    const dau = ma4List.length > 0 && nhomDung.includes(ma4List[0]);
    if (co) coNhomDung += 1;
    if (dau) dungDau += 1;
    theoCa.set(c.id, { co, dau, dauBang: ma4List[0] || null });
  }
  return { coNhomDung, dungDau, theoCa };
}

function taoBanSaoOverlayThucThe(thuMucGoc, boSung = []) {
  const { cheThongTin } = napPhuThuoc();
  const tmpOverlay = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-do-sach-'));
  const theoId = new Map();
  for (const b of Array.isArray(boSung) ? boSung : []) {
    if (!b?.thucTheId || !b?.tenKhacBoSung) continue;
    if (!theoId.has(b.thucTheId)) theoId.set(b.thucTheId, []);
    theoId.get(b.thucTheId).push({
      ten: cheThongTin(b.tenKhacBoSung.ten || ''),
      ngon: b.tenKhacBoSung.ngon || 'vi',
      lop: 'BO_TRO',
      nguon: b.tenKhacBoSung.nguon || 'ngu-dem',
      ...(b.tenKhacBoSung.canCu ? { canCu: b.tenKhacBoSung.canCu } : {}),
    });
  }
  const files = fs.existsSync(thuMucGoc)
    ? fs.readdirSync(thuMucGoc).filter((f) => /^\d{2}\.jsonl$/.test(f)).sort()
    : [];
  for (const f of files) {
    const src = path.join(thuMucGoc, f);
    const dst = path.join(tmpOverlay, f);
    if (!theoId.size) {
      fs.copyFileSync(src, dst);
      continue;
    }
    const outLines = [];
    for (const line of fs.readFileSync(src, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      let o;
      try { o = JSON.parse(line); } catch { continue; }
      const them = theoId.get(o.id);
      if (them && them.length) {
        const curTenKhac = Array.isArray(o.tenKhac) ? o.tenKhac : [];
        o = { ...o, tenKhac: [...curTenKhac, ...them] };
      }
      outLines.push(JSON.stringify(o));
    }
    fs.writeFileSync(dst, outLines.join('\n') + (outLines.length ? '\n' : ''), 'utf8');
  }
  return tmpOverlay;
}

/**
 * Đo TRƯỚC vs SAU thực sự trên bộ thử sạch (phanLoaiKho nửa THU hoặc mauDoSach) bằng cuaVaoMoRong (0 LLM, 0 mạng).
 */
async function chayDoSachNoiBo({
  boSung = [],
  thuMucThucThe = undefined,
  mauDoSach = null,
  gioiHanCa = 25,
  gocRepo = GOC_REPO_MAC_DINH,
} = {}) {
  const { phanLoaiKho, datLai } = napPhuThuoc();
  const thuMucGoc = thuMucThucThe || path.join(gocRepo, 'data', 'thuc-the');
  let ds = Array.isArray(mauDoSach) ? mauDoSach : null;
  if (!ds) {
    const tepPre = path.join(gocRepo, 'data', 'precedents.json');
    if (fs.existsSync(tepPre)) {
      const r = phanLoaiKho(JSON.parse(fs.readFileSync(tepPre, 'utf8')));
      ds = (r.ca || []).slice(0, Math.max(1, gioiHanCa));
    } else {
      ds = [];
    }
  }

  const kqTruoc = await doTrenThuMucThucThe(ds, thuMucGoc);
  let kqSau = kqTruoc;
  let tmpOverlay = null;
  try {
    if (Array.isArray(boSung) && boSung.length > 0 && ds.length > 0) {
      tmpOverlay = taoBanSaoOverlayThucThe(thuMucGoc, boSung);
      kqSau = await doTrenThuMucThucThe(ds, tmpOverlay);
    }
  } finally {
    if (tmpOverlay) {
      fs.rmSync(tmpOverlay, { recursive: true, force: true });
      datLai();
    }
  }

  const caTut = [];
  let caiThien = 0;
  for (const c of ds) {
    const t = kqTruoc.theoCa.get(c.id) || { co: false, dau: false, dauBang: null };
    const s = kqSau.theoCa.get(c.id) || { co: false, dau: false, dauBang: null };
    if ((t.co && !s.co) || (t.dau && !s.dau)) {
      caTut.push({ id: c.id, truoc: t, sau: s });
    } else if ((!t.co && s.co) || (!t.dau && s.dau)) {
      caiThien += 1;
    }
  }

  return chuanHoaKetQuaDo({
    ok: caTut.length === 0,
    cheDo: 'bo-thu-sach-noi-bo',
    soCa: ds.length,
    truoc: { coNhomDung: kqTruoc.coNhomDung, dungDau: kqTruoc.dungDau },
    sau: { coNhomDung: kqSau.coNhomDung, dungDau: kqSau.dungDau },
    tut: caTut.length,
    caiThien,
    caTut,
  });
}

function chuanHoaBanBoTro(b, ngay, cheThongTin) {
  const muc = {
    idCauHoi: b?.idCauHoi || null,
    thucTheId: b?.thucTheId || null,
    ...(b?.tenGocThucThe ? { tenGocThucThe: b.tenGocThucThe } : {}),
    lop: 'BO_TRO',
    nguon: b?.tenKhacBoSung?.nguon || `ngu-dem:${ngay}`,
    maThamChieu: b?.maThamChieu || null,
    ...(b?.dongThuan ? { dongThuan: b.dongThuan } : {}),
    tenKhacBoSung: {
      ten: cheThongTin(b?.tenKhacBoSung?.ten || ''),
      ngon: b?.tenKhacBoSung?.ngon || 'vi',
      lop: 'BO_TRO',
      nguon: b?.tenKhacBoSung?.nguon || `ngu-dem:${ngay}`,
      ...(b?.tenKhacBoSung?.canCu ? { canCu: b.tenKhacBoSung.canCu } : {}),
    },
    toaDoGhim: Array.isArray(b?.toaDoGhim) ? b.toaDoGhim : [],
  };
  for (const khoaCam of KHOA_CAM_BO_SUNG) {
    if (Object.prototype.hasOwnProperty.call(muc, khoaCam) || Object.prototype.hasOwnProperty.call(muc.tenKhacBoSung, khoaCam)) {
      throw new Error(`BAT_BIEN_GOI_PR_NHAP: cam khoa ${khoaCam}`);
    }
  }
  return sachSau(muc);
}

/**
 * Tạo gói dữ liệu ứng viên PR nháp (chỉ dữ liệu lớp BO_TRO, 0 mã, không tự gộp).
 */
function taoGoiUngVienPrNhap({ ngay, commit, boSung, tuDienChuan = null, daXacNhanBoTro = [], doSach }) {
  const { cheThongTin } = napPhuThuoc();
  const daThay = new Set();
  const dsBoSung = [];
  for (const raw of [...(Array.isArray(boSung) ? boSung : []), ...(Array.isArray(daXacNhanBoTro) ? daXacNhanBoTro : [])]) {
    const muc = chuanHoaBanBoTro(raw, ngay, cheThongTin);
    const khoa = `${muc.thucTheId || ''}::${String(muc.tenKhacBoSung?.ten || '').toLowerCase()}`;
    if (daThay.has(khoa)) continue;
    daThay.add(khoa);
    dsBoSung.push(muc);
  }

  // Mục từ thông báo công khai giữ nguyên câu luật; mục từ ca của khách vẫn che như cũ vì gói nháp có thể đi vào PR.
  const congKhai = (x) => /^tb-tchq:/.test(String(x?.nguon || ''));
  const dsTuDienChuan = Array.isArray(tuDienChuan?.daDuc) ? tuDienChuan.daDuc.map((x) => (congKhai(x) ? x.mucChuan || x : sachSau(x.mucChuan || x))) : [];
  const dsXacNhan = Array.isArray(daXacNhanBoTro) ? daXacNhanBoTro.map((x) => chuanHoaBanBoTro(x, ngay, cheThongTin)) : [];
  const danhSachChuong = [...new Set(dsBoSung.map((x) => String(x.maThamChieu || '').slice(0, 2)).filter((c) => /^\d{2}$/.test(c)))].sort();

  const goi = sachSau({
    phienBan: 'vong-hoc-pr-nhap@1',
    ngay,
    commit,
    chiDuLieu: true,
    khongSuaMa: true,
    tuDongGop: false,
    nhanhDeXuat: `auto/vong-hoc-${ngay}`,
    tieuDeDeXuat: `chore(data): bo sung du lieu vong hoc ${ngay}`,
    soBanGhiBoSung: dsBoSung.length,
    soMucTuDienChuan: dsTuDienChuan.length,
    ...(dsXacNhan.length ? { soDaXacNhanBoTro: dsXacNhan.length } : {}),
    danhSachTepDuLieu: danhSachChuong.map((c) => `data/thuc-the/${c}.jsonl`),
    doSach: {
      thoiDiemDo: doSach.thoiDiemDo,
      commit,
      truoc: doSach.truoc,
      sau: doSach.sau,
      tut: doSach.tut,
    },
    boSungBoTro: dsBoSung,
    ...(dsXacNhan.length ? { daXacNhanBoTro: dsXacNhan } : {}),
  });
  // Gắn sau sachSau: đổi một ký tự trong câu luật là câu trích hết ghim được, mục chết ngay khi tra.
  if (dsTuDienChuan.length) goi.tuDienChuan = dsTuDienChuan;
  return goi;
}

function dinhDangDongNhatKy({ thoiDiem, ngay, commit, soVong, moTaKhacNhau, soBoSung, soHangCho, doSach, trangThai, daXuatGoiPrNhap, dryRun }) {
  const commitNgan = String(commit || 'chua-ro').slice(0, 9);
  return sachPhanTram(
    `[${thoiDiem}] ngay=${ngay} commit=${commitNgan} soVong=${soVong} moTa=${moTaKhacNhau} `
    + `boSung=${soBoSung} hangCho=${soHangCho} truoc=${JSON.stringify(doSach.truoc)} `
    + `sau=${JSON.stringify(doSach.sau)} tut=${doSach.tut} trangThai=${trangThai} `
    + `xuatGoiPr=${daXuatGoiPrNhap} dryRun=${Boolean(dryRun)}`,
  );
}

function chonTepSoVongPhu(tepChiDinh, thuMucSoVong, tenTep, dataPath) {
  if (tepChiDinh) return tepChiDinh;
  if (thuMucSoVong) {
    const trongTriThuc = path.join(thuMucSoVong, 'tri-thuc', tenTep);
    return fs.existsSync(trongTriThuc) ? trongTriThuc : path.join(thuMucSoVong, tenTep);
  }
  const macTriThuc = dataPath('tri-thuc', tenTep);
  return fs.existsSync(macTriThuc) ? macTriThuc : dataPath(tenTep);
}

/**
 * Chạy khép vòng học ban đêm: gom sổ vòng -> chạy Ngủ đêm -> đo bộ thử sạch -> xuất bảng lỗ hổng & gói PR nháp.
 */
async function chayDemVongHoc({
  thuMucSoVong = null,
  tepSoVong = null,
  tepPhanHoi = null,
  tepCaDaSoat = null,
  tepBong5Dao = null,
  tepBongCf = null,
  danhSachDongSoVong = null,
  danhSachPhanHoi = null,
  danhSachCaDaSoat = null,
  danhSachBong5Dao = null,
  thuMucRa = null,
  chayDoSach = null,
  mauDoSach = null,
  tu = null,
  ngay = new Date().toISOString().slice(0, 10),
  gioiHan = Infinity,
  ducTuDienChuan = false,
  dryRun = false,
  thuMucThucThe = undefined,
  thuMucNguon = undefined,
  thuMucLuat = undefined,
  tepTax = undefined,
  timTriThucFn = undefined,
  taxMap = undefined,
  gocRepo = GOC_REPO_MAC_DINH,
} = {}) {
  if (!laNgayLichHopLe(ngay)) {
    throw new Error(`NGAY_KHONG_HOP_LE: ${ngay}`);
  }
  if (tu && !laNgayLichHopLe(tu)) {
    throw new Error(`NGAY_TU_KHONG_HOP_LE: ${tu}`);
  }

  const { dataPath, TEN_TEP, docSoVong, gomSoVong, chayNguDem, kiemBatBienNguDem } = napPhuThuoc();
  const gocThuc = fs.existsSync(gocRepo) ? fs.realpathSync(gocRepo) : path.resolve(gocRepo);
  const thuMucRaMacDinh = path.join(os.tmpdir(), 'hs-vong-hoc', ngay);
  const thuMucRaAnToan = kiemThuMucRaAnToan(thuMucRa || thuMucRaMacDinh, gocThuc);

  const duongDanSoVong = tepSoVong || (thuMucSoVong ? path.join(thuMucSoVong, TEN_TEP) : dataPath(TEN_TEP));
  const duongDanPhanHoi = tepPhanHoi || (thuMucSoVong ? path.join(thuMucSoVong, 'feedback.jsonl') : dataPath('feedback.jsonl'));
  const duongDanCaDaSoat = chonTepSoVongPhu(tepCaDaSoat, thuMucSoVong, 'ca-da-soat.jsonl', dataPath);
  const duongDanBong5Dao = chonTepSoVongPhu(tepBong5Dao || tepBongCf, thuMucSoVong, 'hang-cho-bong-5-dao.jsonl', dataPath);

  let dongSoVong = Array.isArray(danhSachDongSoVong) ? danhSachDongSoVong : docSoVong(duongDanSoVong);
  if (tu) {
    dongSoVong = dongSoVong.filter((d) => String(d?.ts || '') >= tu);
  }
  const phanHoi = Array.isArray(danhSachPhanHoi) ? danhSachPhanHoi : docJsonlAnToan(duongDanPhanHoi);
  const caDaSoat = Array.isArray(danhSachCaDaSoat) ? danhSachCaDaSoat : docJsonlAnToan(duongDanCaDaSoat);
  const bong5Dao = Array.isArray(danhSachBong5Dao) ? danhSachBong5Dao : docJsonlAnToan(duongDanBong5Dao);

  const gom = gomSoVong(dongSoVong, {
    phanHoi,
    ...(caDaSoat.length ? { caDaSoat } : {}),
    ...(bong5Dao.length ? { bong5Dao } : {}),
    ...(thuMucLuat ? { thuMucLuat } : {}),
    ...(tepTax ? { tepTax } : {}),
    ngay,
  });

  const nguDemKq = gom.hangChoNguDem.length > 0 || gom.caChoDuc.length > 0
    ? await chayNguDem({
      danhSach: gom.hangChoNguDem,
      caDaSoat: gom.caChoDuc, // ca đã qua cổng thuNhanCaDaSoat: đúc thẳng, không đòi tên có sẵn trong từ điển
      ngay,
      gioiHan,
      thuMucThucThe,
      thuMucNguon,
      thuMucLuat,
      ...(timTriThucFn ? { timTriThucFn } : {}),
      ducTuDienChuan,
      taxMap,
    })
    : {
      tomTat: { ngay, tongVao: 0, soChotBoSung: 0, soVaoHangCho: 0, thongKeHangCho: {} },
      boSung: [],
      hangCho: [],
      batBien: { hopLe: true, soGhiDeKetLuan: 0, viPham: [] },
    };

  const daXacNhanBoTro = Array.isArray(gom.hangDaXacNhan) ? gom.hangDaXacNhan : [];
  const tatCaBoSung = [...nguDemKq.boSung, ...daXacNhanBoTro];
  const batBienTong = daXacNhanBoTro.length
    ? kiemBatBienNguDem({ boSung: tatCaBoSung, thuMucLuat })
    : nguDemKq.batBien;
  const batBienHopLe = nguDemKq.batBien.hopLe && batBienTong.hopLe && batBienTong.soGhiDeKetLuan === 0;

  const commit = layCommitHienTai(gocThuc);
  const thoiDiemDo = new Date().toISOString();
  let doSach;
  if (typeof chayDoSach === 'function') {
    const rawDo = await chayDoSach({
      ngay,
      commit,
      thoiDiemDo,
      boSung: tatCaBoSung,
      hangCho: nguDemKq.hangCho,
      gom,
      thuMucThucThe,
      dryRun,
    });
    doSach = { ...chuanHoaKetQuaDo(rawDo), thoiDiemDo };
  } else if (chayDoSach === false) {
    doSach = { ok: true, cheDo: 'bo-qua', soCa: 0, truoc: null, sau: null, tut: 0, thoiDiemDo };
  } else {
    const gioiHanCa = typeof chayDoSach === 'object' && chayDoSach?.soCa ? Number(chayDoSach.soCa) : 25;
    doSach = {
      ...(await chayDoSachNoiBo({
        boSung: tatCaBoSung,
        thuMucThucThe,
        mauDoSach,
        gioiHanCa,
        gocRepo: gocThuc,
      })),
      thoiDiemDo,
    };
  }

  const bangLoHong = xepHangBangLoHong(gom, { ngay, tu, commit });
  const coCaTut = !doSach.ok || doSach.tut > 0 || !batBienHopLe;
  const coUngVienXuat = tatCaBoSung.length > 0 || (nguDemKq.tuDienChuan?.daDuc?.length || 0) > 0;

  let trangThai = 'HOAN_TAT_CHI_BAO_CAO';
  let daXuatGoiPrNhap = false;
  let goiPrNhap = null;
  if (coCaTut) {
    trangThai = 'DUNG_VI_TUT';
  } else if (coUngVienXuat) {
    trangThai = 'SAN_SANG_PR_NHAP';
    daXuatGoiPrNhap = true;
    goiPrNhap = taoGoiUngVienPrNhap({
      ngay,
      commit,
      boSung: nguDemKq.boSung,
      tuDienChuan: nguDemKq.tuDienChuan || null,
      daXacNhanBoTro,
      doSach,
    });
  }

  const dongNhatKy = dinhDangDongNhatKy({
    thoiDiem: thoiDiemDo,
    ngay,
    commit,
    soVong: gom.thongKe.soVong,
    moTaKhacNhau: gom.thongKe.moTaKhacNhau,
    soBoSung: nguDemKq.tomTat.soChotBoSung,
    soHangCho: nguDemKq.tomTat.soVaoHangCho,
    doSach,
    trangThai,
    daXuatGoiPrNhap,
    dryRun,
  });

  let tepDaGhi = null;
  if (!dryRun) {
    fs.mkdirSync(thuMucRaAnToan, { recursive: true });
    const tepBangLoHong = path.join(thuMucRaAnToan, 'bang-lo-hong.json');
    const tepVaoNguDem = path.join(thuMucRaAnToan, 'vao-ngu-dem.jsonl');
    const tepHangCho = path.join(thuMucRaAnToan, 'hang-cho-ngu-dem.jsonl');
    const tepBoSung = path.join(thuMucRaAnToan, 'bo-sung-ngu-dem.jsonl');
    const tepTomTat = path.join(thuMucRaAnToan, 'tom-tat-ngu-dem.json');
    const tepNhatKy = path.join(thuMucRaAnToan, 'nhat-ky-vong-hoc.log');
    const dirGoiPr = path.join(thuMucRaAnToan, 'goi-pr-nhap');

    fs.writeFileSync(tepBangLoHong, `${JSON.stringify(bangLoHong, null, 2)}\n`, 'utf8');
    fs.writeFileSync(
      tepVaoNguDem,
      gom.hangChoNguDem.map((x) => sachPhanTram(JSON.stringify(sachSau(x)))).join('\n') + (gom.hangChoNguDem.length ? '\n' : ''),
      'utf8',
    );
    fs.writeFileSync(
      tepHangCho,
      nguDemKq.hangCho.map((x) => sachPhanTram(JSON.stringify(sachSau(x)))).join('\n') + (nguDemKq.hangCho.length ? '\n' : ''),
      'utf8',
    );
    fs.writeFileSync(
      tepBoSung,
      nguDemKq.boSung.map((x) => sachPhanTram(JSON.stringify(sachSau(x)))).join('\n') + (nguDemKq.boSung.length ? '\n' : ''),
      'utf8',
    );
    fs.writeFileSync(tepTomTat, `${JSON.stringify(sachSau(nguDemKq.tomTat), null, 2)}\n`, 'utf8');
    fs.appendFileSync(tepNhatKy, `${dongNhatKy}\n`, 'utf8');

    let tepGoiPrNhap = null;
    if (daXuatGoiPrNhap && goiPrNhap) {
      fs.mkdirSync(dirGoiPr, { recursive: true });
      tepGoiPrNhap = path.join(dirGoiPr, 'goi-du-lieu-nhap.json');
      const tepDuLieuBoTro = path.join(dirGoiPr, 'bo-sung-du-lieu.jsonl');
      fs.writeFileSync(tepGoiPrNhap, `${JSON.stringify(goiPrNhap, null, 2)}\n`, 'utf8');
      fs.writeFileSync(
        tepDuLieuBoTro,
        goiPrNhap.boSungBoTro.map((x) => sachPhanTram(JSON.stringify(x))).join('\n') + (goiPrNhap.boSungBoTro.length ? '\n' : ''),
        'utf8',
      );
    } else if (fs.existsSync(dirGoiPr)) {
      fs.rmSync(dirGoiPr, { recursive: true, force: true });
    }

    let tepDaXacNhanBoTro = null;
    if (daXacNhanBoTro.length > 0) {
      tepDaXacNhanBoTro = path.join(thuMucRaAnToan, 'da-xac-nhan-bo-tro.jsonl');
      fs.writeFileSync(
        tepDaXacNhanBoTro,
        `${daXacNhanBoTro.map((x) => sachPhanTram(JSON.stringify(sachSau(x)))).join('\n')}\n`,
        'utf8',
      );
    }

    tepDaGhi = {
      thuMucRa: thuMucRaAnToan,
      tepBangLoHong,
      tepVaoNguDem,
      tepHangCho,
      tepBoSung,
      tepTomTat,
      tepNhatKy,
      ...(tepDaXacNhanBoTro ? { tepDaXacNhanBoTro } : {}),
      ...(tepGoiPrNhap ? { tepGoiPrNhap } : {}),
    };
  }

  const ketQua = sachSau({
    ngay,
    commit,
    thoiDiemDo,
    dryRun: Boolean(dryRun),
    trangThai,
    daXuatGoiPrNhap,
    coCaTut,
    thongKeGom: gom.thongKe,
    tomTatNguDem: nguDemKq.tomTat,
    batBien: {
      ...nguDemKq.batBien,
      hopLe: batBienHopLe,
      soGhiDeKetLuan: Math.max(nguDemKq.batBien.soGhiDeKetLuan || 0, batBienTong.soGhiDeKetLuan || 0),
    },
    doSach,
    bangLoHong,
    dongNhatKy,
    tepDaGhi,
    nguonVao: {
      tepSoVong: duongDanSoVong,
      tepPhanHoi: duongDanPhanHoi,
      tepCaDaSoat: duongDanCaDaSoat,
      tepBong5Dao: duongDanBong5Dao,
    },
  });
  ketQua.goiPrNhap = goiPrNhap; // đã làm sạch trong taoGoiUngVienPrNhap
  ketQua.tuDienChuan = nguDemKq.tuDienChuan || null; // mục đã đúc và mục bị từ chối; nơi gọi quyết ghi vào kho nào theo nguồn của ca
  return ketQua;
}

module.exports = {
  chayDemVongHoc,
  chayDoSachNoiBo,
  kiemThuMucRaAnToan,
  xepHangBangLoHong,
  taoGoiUngVienPrNhap,
  dinhDangDongNhatKy,
  THU_MUC_BAO_VE,
};
