#!/usr/bin/env node
// scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs — Sinh bộ dữ liệu huấn luyện tất định cho câu nhận dạng nhóm G10 (#3099).
// Chỉ dùng dữ liệu công khai trong repo (tiền lệ nửa DUC ngoài 1.815 ca bộ thử, biểu thuế 8 số mô tả rõ, sổ tay loại trừ đã duyệt).
// Tuyệt đối không ghi vào trong repo, không đụng data/oz-export hay WCO. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { khongDau, xayChiMucBoThu3099, kiemBanGhiLotBoThu } from './kiem-lot-bo-thu-3099.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const { nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

function napDauDocNhanDangNhom() {
  const p = path.join(GOC, 'lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js');
  if (fs.existsSync(p)) {
    return require(p);
  }
  const NGUON = 'NHAN_DANG_NHOM';
  const KHONG_MO_TA_NAO = 'KHONG_MO_TA_NAO';
  const CHU_CAU = 'Mô tả nào dưới đây đúng với hàng của anh/chị?';
  const NHAN_KHONG_MO_TA_NAO = 'Không mô tả nào ở trên đúng';
  const TIEN_TO_KHOA = 'nhanDangNhom:';
  const mang = (x) => (Array.isArray(x) ? x : []);
  const laNhom = (m) => typeof m === 'string' && m.length === 4 && [...m].every((ch) => ch >= '0' && ch <= '9');
  const khoaNhanDang = (cuaSo) => `${TIEN_TO_KHOA}${mang(cuaSo).join('|')}`;
  const giaTriNhom = (h4) => `NHOM_${h4}`;
  const chuNhom = (h4) => {
    try {
      const t = chu(`bieu:${h4}`);
      return typeof t === 'string' ? t.trim() : '';
    } catch {
      return '';
    }
  };
  const dauDocNhanDangNhom = ({ cuaSo = [], conLai = [] } = {}) => {
    const cs = [...new Set(mang(cuaSo).map(String).filter(laNhom))];
    const cl = [...new Set(mang(conLai).map(String).filter(laNhom))].filter((m) => !cs.includes(m));
    const khoa = khoaNhanDang(cs);
    if (!cs.length || cs.length + cl.length < 2) {
      return { cau: [], biLoc: [{ khoa, nguon: NGUON, lyDo: 'KHONG_DU_LUA_CHON' }] };
    }
    const coChu = cs.map((m) => ({ m, t: chuNhom(m) }));
    if (coChu.some((x) => !x.t)) {
      return { cau: [], biLoc: [{ khoa, nguon: NGUON, lyDo: 'KHONG_CO_CHU_NHOM' }] };
    }
    return {
      cau: [{
        khoa,
        nguon: NGUON,
        doTin: 'LUAT_SUY',
        loaiCau: 'DU_KIEN',
        noiDung: CHU_CAU,
        ungVienPhanBiet: [...cs, ...cl].sort(),
        luaChon: [
          ...coChu.map((x) => ({ value: giaTriNhom(x.m), labelVi: x.t, giu: [x.m] })),
          { value: KHONG_MO_TA_NAO, labelVi: NHAN_KHONG_MO_TA_NAO, giu: [...cl] },
        ],
        canCuCau: coChu.map((x) => ({ idCau: `bieu:${x.m}`, nguon: `bieu:${x.m}`, trich: x.t })),
        vaiTroNguoiTraLoi: 'KHACH_MUA',
        hinhThucThuThap: 'CHON_1_CHAM',
      }],
      biLoc: [],
    };
  };
  return {
    NGUON,
    KHONG_MO_TA_NAO,
    CHU_CAU,
    NHAN_KHONG_MO_TA_NAO,
    khoaNhanDang,
    giaTriNhom,
    chuNhom,
    dauDocNhanDangNhom,
  };
}

const G10 = napDauDocNhanDangNhom();

export { G10 };

const KHUON_CON_LAI = /chưa được chi tiết|chưa được ghi|chưa chi tiết|ở nơi khác|ở các nhóm khác/;
const KHUON_KHAC_DAU_TEN = /^(?:các )?(?:sản phẩm|mặt hàng|loại|chế phẩm|máy|thiết bị)[^;]{0,40}\bkhác\b/;

const KET_THUC_TU = '(?:$|[\\s,.;:()\\-])';
const RE_LOAI_KHAC_BIEU = new RegExp(
  `^(?:loại khác|các loại khác|các sản phẩm khác|sản phẩm khác|mặt hàng khác|hàng hóa khác|hàng hoá khác|dạng khác|chất khác|thiết bị khác|máy khác|dụng cụ khác)${KET_THUC_TU}`,
  'iu',
);
const RE_PHU_THUOC_BIEU = new RegExp(
  `^(?:của|bằng|dùng|sử dụng|loại|có|không|đã|chưa|khác|trên|dưới|từ|với|theo|cho|trong|ngoài|hoặc|và|về|nếu|khi|trừ|phù hợp|thích hợp|tăng cường|dạng|để|chứa|hàm lượng|khối lượng|trọng lượng|tổng dung tích|dung tích|công suất|định lượng|chiều|độ|cỡ|kích thước|tỷ lệ|bộ phận|phụ tùng|linh kiện|nhưng|chỉ|được|bị|làm từ|sản xuất|thuộc|như|kể cả|lớn hơn|nhỏ hơn|vượt|gắn|lắp|mạ|phủ|tráng|tẩm|chạy|hoạt động|vận hành|đóng|làm bằng|chủ yếu|dưới dạng|tính theo|bề mặt|đường kính|tốc độ|áp suất|nhiệt độ|điện áp|tần số|nồng độ|dòng điện|mặt|phần|tính bằng|là|số|màu|vị|mùi|tươi|ướp|đông lạnh|sấy|phơi|xay|nghiền|cắt|bào|ép|uốn|rèn|đúc|kéo|hòa tan|pha chế|tinh chế|chế biến|bảo quản)${KET_THUC_TU}`,
  'iu',
);

const THU_MUC_CAM_TRONG_KHO = new Set(['data', 'lib', 'api', 'scripts', 'tests', 'public', 'docs', '.git', '.github', '.agents']);

export function kiemTraDuongDanRaAnToan(raRaw) {
  if (!raRaw || !String(raRaw).trim()) {
    return { ok: false, lyDo: 'Thiếu --ra <thu-muc-ngoai-repo>' };
  }
  const raw = String(raRaw).trim();
  const dauTien = raw.split(/[/\\]/).filter(Boolean)[0];
  if (!path.isAbsolute(raw) && dauTien && THU_MUC_CAM_TRONG_KHO.has(dauTien)) {
    return { ok: false, lyDo: `Đường dẫn --ra không được nằm trong thư mục repo (${raw})` };
  }
  const absOut = path.resolve(raw);
  const absGoc = path.resolve(GOC);
  let realGoc = absGoc;
  try { realGoc = fs.realpathSync(absGoc); } catch { /* giữ absGoc */ }

  let realOut = absOut;
  const parts = [];
  let probe = absOut;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    parts.unshift(path.basename(probe));
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    try { realOut = path.join(fs.realpathSync(probe), ...parts); } catch { /* giữ absOut */ }
  }

  for (const goc of [absGoc, realGoc]) {
    if (absOut === goc || absOut.startsWith(goc + path.sep)) {
      return { ok: false, lyDo: `Từ chối ghi vào bên trong repo: ${absOut}` };
    }
    if (realOut === goc || realOut.startsWith(goc + path.sep)) {
      return { ok: false, lyDo: `Từ chối ghi vào bên trong repo: ${realOut}` };
    }
  }
  return { ok: true, absOut };
}

export function sha256Hex(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function docPhienBanDuLieu() {
  let banTax = 'unknown';
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(GOC, 'data/versions/index.json'), 'utf8'));
    if (idx && idx.current) banTax = String(idx.current);
  } catch { /* giữ unknown */ }

  let banBieu = '2026.04.05';
  try {
    const raw = fs.readFileSync(path.join(GOC, 'data/luat-goc/bieu.jsonl'), 'utf8');
    const first = raw.split('\n').find((d) => d.trim());
    if (first) {
      const o = JSON.parse(first);
      if (o?.nguon?.ban) banBieu = String(o.nguon.ban);
    }
  } catch { /* giữ mặc định */ }

  return `bieu-${banBieu}|tax-${banTax}`;
}

export function laNhomConLai(h4) {
  const ten = G10.chuNhom(h4).normalize('NFC').toLowerCase();
  if (!ten) return false;
  return KHUON_CON_LAI.test(ten) || KHUON_KHAC_DAU_TEN.test(ten);
}

function chiaLayDu100(n) {
  return n - Math.floor(n / 100) * 100;
}

export function chonPhanTheoBam(canonicalKey) {
  const bam = crypto.createHash('sha256').update(String(canonicalKey)).digest();
  const bucket = chiaLayDu100(bam.readUInt32BE(0));
  if (bucket < 80) return 'train';
  if (bucket < 90) return 'val';
  return 'holdout';
}

function coSinhCuaSoTruot(canonicalKey) {
  const bam = crypto.createHash('sha256').update(`w1|${canonicalKey}`).digest();
  return chiaLayDu100(bam.readUInt32BE(0)) < 35;
}

function thuThapUngVienTienLe(chiMucBoThu) {
  const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const gop = new Map();

  for (const khoa of Object.keys(kho).sort()) {
    if (!/^\d{4,8}$/.test(khoa) || khoa.startsWith('98')) continue;
    const h4 = khoa.slice(0, 4);
    if (!G10.chuNhom(h4)) continue;
    for (const o of (Array.isArray(kho[khoa]) ? kho[khoa] : [])) {
      if (lyDoBanGhiHong(o)) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (nuaCuaSo(so) !== 'DUC') continue;
      const moTa = String(o.productName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (moTa.length < 8) continue;
      const k = `${so}|${khongDau(moTa)}`;
      if (!gop.has(k)) {
        gop.set(k, { so, moTa, nhomSet: new Set(), khoaDau: khoa });
      }
      gop.get(k).nhomSet.add(h4);
    }
  }

  const ds = [];
  for (const g of gop.values()) {
    if (g.nhomSet.size !== 1) continue;
    const nhomDung = [...g.nhomSet][0];
    const nguonId = `${g.khoaDau}:${g.so}`;
    if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: g.moTa }, chiMucBoThu)) continue;
    ds.push({
      nguon: 'tien_le',
      nguonId,
      moTa: g.moTa,
      nhomDung,
      canonicalKey: `tien_le|${g.so}|${khongDau(g.moTa)}`,
    });
  }
  return ds;
}

function thuThapUngVienBieuThue(chiMucBoThu) {
  const tax = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  const ds = [];

  for (const khoa of Object.keys(tax).sort()) {
    const x = tax[khoa];
    if (!x || !/^\d{8}$/.test(x.hs) || x.hs.startsWith('98')) continue;
    const h4 = x.hs.slice(0, 4);
    const chuNhomText = G10.chuNhom(h4);
    if (!chuNhomText) continue;

    const vn = String(x.vn || '')
      .normalize('NFC')
      .replace(/^[-\s]+/, '')
      .replace(/\s*\((?:SEN|\d+)\)\s*$/giu, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (vn.length < 18) continue;
    if (RE_LOAI_KHAC_BIEU.test(vn) || RE_PHU_THUOC_BIEU.test(vn)) continue;
    if (/^các\s+(?:loại|sản phẩm|mặt hàng|thiết bị|đồ)\b.*\bkhác$/iu.test(vn)) continue;
    if (/^\d/.test(vn) && !/^\d+[,.]?\d*\s*-\s*[A-Za-z]/.test(vn)) continue;
    if (vn.toLowerCase() === chuNhomText.toLowerCase()) continue;

    const nguonId = `tax:${x.hs}`;
    if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: vn }, chiMucBoThu)) continue;

    ds.push({
      nguon: 'bieu_thue',
      nguonId,
      moTa: vn,
      nhomDung: h4,
      canonicalKey: `bieu_thue|${x.hs}`,
    });
  }
  return ds;
}

function thuThapUngVienSoTay(chiMucBoThu) {
  const dir = path.join(GOC, 'data/so-tay');
  const files = fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).sort();
  const ds = [];
  const daThay = new Set();

  for (const f of files) {
    const tuNhom = f.slice(0, 4);
    const o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const loaiTru = Array.isArray(o?.loaiTru) ? o.loaiTru : [];
    for (let i = 0; i < loaiTru.length; i += 1) {
      const x = loaiTru[i];
      if (!x || (x.nguonLoai !== 'NGUOI_DUYET' && x.nguonLoai !== 'AI_DA_KIEM')) continue;
      const h4 = String(x.sangNhom || '').trim();
      if (!/^\d{4}$/.test(h4) || h4.startsWith('98') || !G10.chuNhom(h4)) continue;

      const d = String(x.dieuKien || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (d.length < 15) continue;
      if (/^(?:các )?(?:sản phẩm|mặt hàng|loại|hàng hóa|hàng hoá) khác\b/iu.test(d)) continue;
      if (/\b(?:thuộc nhóm|thuộc chương|xem chú giải|như định nghĩa|mặt hàng mà thoạt nhìn)\b/iu.test(d)) continue;
      if (/\b\d{2}\.\d{2}\b|\bnhóm\s+\d{4}\b|\bchương\s+\d{1,2}\b/iu.test(d)) continue;

      const nk = `${h4}|${khongDau(d)}`;
      if (daThay.has(nk)) continue;
      daThay.add(nk);

      const nguonId = `sotay:${tuNhom}:lt:${i}:${h4}`;
      if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: d }, chiMucBoThu)) continue;

      ds.push({
        nguon: 'so_tay',
        nguonId,
        moTa: d,
        nhomDung: h4,
        canonicalKey: `so_tay|${h4}|${khongDau(d)}`,
      });
    }
  }
  return ds;
}

function chonVaSapXepUngVien(dsTheoNguon, gioiHan) {
  // Phát hiện mô tả mơ hồ (cùng mô tả chuẩn hoá nhưng gắn với >1 nhóm khác nhau) và chống trùng liên nguồn.
  const nhomTheoMoTa = new Map();
  for (const ds of Object.values(dsTheoNguon)) {
    for (const item of ds) {
      const nk = khongDau(item.moTa);
      if (!nk) continue;
      let s = nhomTheoMoTa.get(nk);
      if (!s) { s = new Set(); nhomTheoMoTa.set(nk, s); }
      s.add(item.nhomDung);
    }
  }

  const moTaDaChon = new Set();
  const chonTheoNguon = {};
  const thuTuNguon = [
    ['tien_le', gioiHan.tienLe],
    ['so_tay', gioiHan.soTay],
    ['bieu_thue', gioiHan.bieu],
  ];

  for (const [nguon, cap] of thuTuNguon) {
    const sach = [];
    for (const item of dsTheoNguon[nguon]) {
      const nk = khongDau(item.moTa);
      if (!nk) continue;
      const nhomSet = nhomTheoMoTa.get(nk);
      if (!nhomSet || nhomSet.size !== 1) continue;
      if (moTaDaChon.has(nk)) continue;
      moTaDaChon.add(nk);
      sach.push({
        ...item,
        sortHash: sha256Hex(item.canonicalKey),
      });
    }
    sach.sort((a, b) => (a.sortHash < b.sortHash ? -1 : a.sortHash > b.sortHash ? 1 : a.nguonId.localeCompare(b.nguonId)));
    chonTheoNguon[nguon] = cap > 0 ? sach.slice(0, cap) : sach;
  }

  return [
    ...chonTheoNguon.tien_le,
    ...chonTheoNguon.bieu_thue,
    ...chonTheoNguon.so_tay,
  ];
}

export async function sinhDuLieuNhanDangNhom({
  ra,
  gioiHanTienLe = 0,
  gioiHanBieu = 0,
  gioiHanSoTay = 0,
} = {}) {
  const ktraRa = kiemTraDuongDanRaAnToan(ra);
  if (!ktraRa.ok) {
    const err = new Error(ktraRa.lyDo);
    err.exitCode = 2;
    throw err;
  }
  const outDir = ktraRa.absOut;
  const chiMucBoThu = xayChiMucBoThu3099();
  const phienBanDuLieu = docPhienBanDuLieu();

  const dsTheoNguon = {
    tien_le: thuThapUngVienTienLe(chiMucBoThu),
    bieu_thue: thuThapUngVienBieuThue(chiMucBoThu),
    so_tay: thuThapUngVienSoTay(chiMucBoThu),
  };

  const ungVien = chonVaSapXepUngVien(dsTheoNguon, {
    tienLe: Math.max(0, Number(gioiHanTienLe) || 0),
    bieu: Math.max(0, Number(gioiHanBieu) || 0),
    soTay: Math.max(0, Number(gioiHanSoTay) || 0),
  });

  const cacBanGhi = [];
  let boQuaThuTuDoc = 0;
  let boQuaCauHoi = 0;

  for (const uv of ungVien) {
    const kq = await lapCacTruongHop(uv.moTa);
    const thuTuDoc = Array.isArray(kq?.thuTuDoc) ? kq.thuTuDoc : [];
    if (thuTuDoc.length < 2) {
      boQuaThuTuDoc += 1;
      continue;
    }

    const cuaSo0 = thuTuDoc.slice(0, 5);
    const conLai0 = thuTuDoc.slice(5);
    const goi0 = G10.dauDocNhanDangNhom({ cuaSo: cuaSo0, conLai: conLai0 });
    const q0 = goi0?.cau?.[0];
    if (!q0) {
      boQuaCauHoi += 1;
      continue;
    }

    const phan = chonPhanTheoBam(uv.canonicalKey);
    const conLaiCo = laNhomConLai(uv.nhomDung);
    const dapAn0 = cuaSo0.includes(uv.nhomDung) ? G10.giaTriNhom(uv.nhomDung) : G10.KHONG_MO_TA_NAO;
    const maBamNgan = sha256Hex(uv.canonicalKey).slice(0, 16);

    cacBanGhi.push({
      id: `${uv.nguon}:${maBamNgan}:w0`,
      nguon: uv.nguon,
      nguonId: uv.nguonId,
      phienBanDuLieu,
      moTa: uv.moTa,
      nhomDung: uv.nhomDung,
      cuaSo: cuaSo0,
      noiDung: q0.noiDung,
      luaChon: q0.luaChon,
      dapAn: dapAn0,
      laNhomConLai: conLaiCo,
      phan,
    });

    // Cửa sổ trượt thứ hai (thuTuDoc[5..10]) tạo thêm ca thật dạy mô hình nói KHONG_MO_TA_NAO cùng split (không rò giữa các phần).
    if (cuaSo0.includes(uv.nhomDung) && thuTuDoc.length >= 7 && coSinhCuaSoTruot(uv.canonicalKey)) {
      const cuaSo1 = thuTuDoc.slice(5, 10);
      const conLai1 = thuTuDoc.slice(10);
      if (cuaSo1.length >= 2 && !cuaSo1.includes(uv.nhomDung)) {
        const goi1 = G10.dauDocNhanDangNhom({ cuaSo: cuaSo1, conLai: conLai1 });
        const q1 = goi1?.cau?.[0];
        if (q1) {
          cacBanGhi.push({
            id: `${uv.nguon}:${maBamNgan}:w1`,
            nguon: uv.nguon,
            nguonId: uv.nguonId,
            phienBanDuLieu,
            moTa: uv.moTa,
            nhomDung: uv.nhomDung,
            cuaSo: cuaSo1,
            noiDung: q1.noiDung,
            luaChon: q1.luaChon,
            dapAn: G10.KHONG_MO_TA_NAO,
            laNhomConLai: conLaiCo,
            phan,
          });
        }
      }
    }
  }

  cacBanGhi.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const theoPhan = { train: [], val: [], holdout: [] };
  const demNguon = { tien_le: 0, bieu_thue: 0, so_tay: 0 };
  const demDapAn = { NHOM: 0, KHONG_MO_TA_NAO: 0 };
  const demConLai = { true: 0, false: 0 };
  const tapNhomDung = new Set();

  for (const r of cacBanGhi) {
    theoPhan[r.phan].push(r);
    demNguon[r.nguon] = (demNguon[r.nguon] || 0) + 1;
    if (r.dapAn === G10.KHONG_MO_TA_NAO) demDapAn.KHONG_MO_TA_NAO += 1;
    else demDapAn.NHOM += 1;
    demConLai[r.laNhomConLai ? 'true' : 'false'] += 1;
    tapNhomDung.add(r.nhomDung);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const ghiJsonl = (ten, ds) => {
    const body = ds.length ? `${ds.map((x) => JSON.stringify(x)).join('\n')}\n` : '';
    fs.writeFileSync(path.join(outDir, ten), body, 'utf8');
    return sha256Hex(body);
  };

  const shaAll = ghiJsonl('all.jsonl', cacBanGhi);
  const shaTrain = ghiJsonl('train.jsonl', theoPhan.train);
  const shaVal = ghiJsonl('val.jsonl', theoPhan.val);
  const shaHoldout = ghiJsonl('holdout.jsonl', theoPhan.holdout);

  const manifest = {
    phienBanKichBan: 'sinh-du-lieu-day-nhan-dang-nhom@1',
    phienBanDuLieu,
    gioiHan: {
      tienLe: Math.max(0, Number(gioiHanTienLe) || 0),
      bieu: Math.max(0, Number(gioiHanBieu) || 0),
      soTay: Math.max(0, Number(gioiHanSoTay) || 0),
    },
    ungVienTruocLoc: {
      tien_le: dsTheoNguon.tien_le.length,
      bieu_thue: dsTheoNguon.bieu_thue.length,
      so_tay: dsTheoNguon.so_tay.length,
    },
    ungVienDaChon: ungVien.length,
    boQuaThuTuDoc,
    boQuaCauHoi,
    tongViDu: cacBanGhi.length,
    soNhomDungKhacNhau: tapNhomDung.size,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNguon: demNguon,
    theoDapAn: demDapAn,
    laNhomConLai: demConLai,
    sha256: {
      all: shaAll,
      train: shaTrain,
      val: shaVal,
      holdout: shaHoldout,
    },
  };

  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { outDir, manifest };
}

function phanTichThamSo(argv) {
  const laySo = (ten) => {
    const eq = argv.find((a) => a.startsWith(`--${ten}=`));
    if (eq) return Number(eq.slice(ten.length + 3)) || 0;
    const idx = argv.indexOf(`--${ten}`);
    if (idx >= 0 && idx + 1 < argv.length) return Number(argv[idx + 1]) || 0;
    return 0;
  };
  let ra = null;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--ra=')) ra = a.slice('--ra='.length);
    else if (a === '--ra' && i + 1 < argv.length) {
      ra = argv[i + 1];
      i += 1;
    }
  }
  return {
    ra,
    gioiHanTienLe: laySo('gioi-han-tien-le'),
    gioiHanBieu: laySo('gioi-han-bieu'),
    gioiHanSoTay: laySo('gioi-han-so-tay'),
    json: argv.includes('--json'),
  };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const opts = phanTichThamSo(process.argv.slice(2));
  const t0 = Date.now();
  try {
    const kq = await sinhDuLieuNhanDangNhom(opts);
    const elapsedMs = Date.now() - t0;
    if (opts.json) {
      console.log(JSON.stringify({ outDir: kq.outDir, elapsedMs, manifest: kq.manifest }, null, 2));
    } else {
      console.log(
        `sinh-du-lieu-day-nhan-dang-nhom: out=${kq.outDir} tongViDu=${kq.manifest.tongViDu} ` +
        `train=${kq.manifest.theoPhan.train} val=${kq.manifest.theoPhan.val} holdout=${kq.manifest.theoPhan.holdout} ` +
        `NHOM=${kq.manifest.theoDapAn.NHOM} KHONG_MO_TA_NAO=${kq.manifest.theoDapAn.KHONG_MO_TA_NAO} elapsedMs=${elapsedMs}`,
      );
    }
  } catch (err) {
    console.error(err.message || String(err));
    process.exit(err.exitCode || 1);
  }
}
