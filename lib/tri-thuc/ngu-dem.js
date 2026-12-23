// lib/tri-thuc/ngu-dem.js — Móng v2 GĐ 4 (ADR-0013 §3–4): củng cố tri thức ban đêm ("Ngủ đêm").
// Chạy LÔ BAN ĐÊM (ngoại tuyến), KHÔNG nằm trên đường khách trực tuyến, KHÔNG đụng L1, KHÔNG gọi mạng/LLM.
// - Đầu vào: danh sách tên hàng ẩn danh khách hỏi trong ngày ({id, tenHang, goiYChuyenGia?}), lọc sạch PII.
// - Đưa từng tên qua từ điển & thực thể hiện có (cua-vao-cong.js, data/thuc-the/*.jsonl, nguồn A-B-trọng tài):
//   + Khớp rõ đồng thuận (A=B hoặc trọng tài trong nguồn chuẩn, mọi câu căn cứ ghim được toạ độ)
//     → xuất bản ghi bổ sung tên khác (lop: "BO_TRO", nguon: "ngu-dem:..."), TUYỆT ĐỐI KHÔNG ghi ketLuan hay chot đè người đọc.
//   + Lệch ứng viên / hỏi khách / khớp một phần / thiếu toạ độ / chưa khớp
//     → đưa vào hàng chờ soát của mô hình mạnh (hang-cho-ngu-dem.jsonl), định dạng sạch cho đọc một lần / trọng tài.
// - Bắt buộc chạy cổng bất biến máy (kiemBatBienNguDem): 0 bản ghi được phép sửa chot / ketLuan / căn cứ LUAT / HUONG_DAN.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { timTriThuc } = require('./cua-vao-cong');
const { napThucThe, chuanKhop, NAM_TRONG_CAU } = require('./thuc-the');
const { ghim, cheThongTin } = require('./ghim-toa-do');

const GOC_THUC_THE = path.join(__dirname, '..', '..', 'data', 'thuc-the');
const GOC_NGUON = path.join(GOC_THUC_THE, 'nguon');
const KHOA_CAM_BO_SUNG = new Set(['chot', 'ketLuan', 'docMotLan', 'dinhNghia', 'thuoc', 'chotBiLoai', 'lechCungMuc']);

function ngonCua(s) {
  if (/[\u3400-\u9fff]/u.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(s)) return 'vi';
  return 'en';
}

/** Rút mã HS gợi ý (4/6/8 chữ số) từ chuỗi goiYChuyenGia nếu có; chỉ dùng để phát hiện lệch ứng viên. */
function rutMaGoiY(goiY) {
  if (!goiY) return null;
  const sach = String(goiY).replace(/\./g, '');
  const m = /\b(\d{8}|\d{6}|\d{4})\b/.exec(sach);
  return m ? m[1] : null;
}

/**
 * Chuẩn hoá và ẩn danh hoá một mục đầu vào.
 * Chỉ giữ đúng {id, tenHang, goiYChuyenGia?}, loại bỏ mọi trường khác (khách hàng, MST, số tờ khai…) và che PII nội tuyến.
 */
function chuanHoaMucVao(o, idx = 0) {
  if (!o || typeof o !== 'object') return null;
  const idRaw = o.id !== undefined && o.id !== null ? String(o.id).trim() : `nd-${idx + 1}`;
  const tenRaw = String(o.tenHang ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!idRaw || tenRaw.length < 2) return null;
  const tenHang = cheThongTin(tenRaw);
  const goiYRaw = o.goiYChuyenGia !== undefined && o.goiYChuyenGia !== null
    ? String(o.goiYChuyenGia).normalize('NFC').replace(/\s+/g, ' ').trim()
    : '';
  const goiYChuyenGia = goiYRaw ? cheThongTin(goiYRaw) : null;
  return { id: idRaw, tenHang, ...(goiYChuyenGia ? { goiYChuyenGia } : {}) };
}

/** Đọc tệp JSONL đầu vào, trả mảng bản ghi đã ẩn danh hoá. */
function docDanhSachNguDem(tepVao, { gioiHan = Infinity } = {}) {
  const raw = fs.readFileSync(tepVao, 'utf8');
  const ds = [];
  for (const dong of raw.split(/\r?\n/)) {
    if (!dong.trim()) continue;
    let o;
    try { o = JSON.parse(dong); } catch { continue; }
    const muc = chuanHoaMucVao(o, ds.length);
    if (muc) ds.push(muc);
    if (ds.length >= gioiHan) break;
  }
  return ds;
}

/** Nạp các nguồn chuẩn A=B, trọng tài, cần hỏi từ data/thuc-the/nguon/. */
function napNguonChuan(thuMucNguon = GOC_NGUON) {
  const dongThuan = new Map(); // chuanKhop(ten) -> [...]
  const canHoi = new Map(); // chuanKhop(ten) -> [...]
  if (!thuMucNguon || !fs.existsSync(thuMucNguon)) return { dongThuan, canHoi };

  const them = (map, ten, muc) => {
    const k = chuanKhop(ten);
    if (!k) return;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(muc);
  };

  for (const tep of fs.readdirSync(thuMucNguon).sort()) {
    const p = path.join(thuMucNguon, tep);
    if (/^ten-thi-truong-(\d{2})\.json$/.test(tep)) {
      let ds; try { ds = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
      for (const o of Array.isArray(ds) ? ds : []) {
        if (!o || !o.ten || !/^\d{8}$/.test(String(o.ma || ''))) continue;
        them(dongThuan, o.ten, {
          id: o.id, ten: o.ten, ma: String(o.ma), loai: 'A=B',
          moHinhA: o.moHinhA || null, moHinhB: o.moHinhB || null, cach: o.cach || null,
          vetA: o.vetA || [], vetB: o.vetB || [],
        });
      }
    } else if (/^ten-thi-truong-trong-tai-(\d{2})\.json$/.test(tep)) {
      let ds; try { ds = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
      for (const o of Array.isArray(ds) ? ds : []) {
        if (!o || !o.ten || !/^\d{8}$/.test(String(o.ma || ''))) continue;
        them(dongThuan, o.ten, {
          id: o.id, ten: o.ten, ma: String(o.ma), loai: 'TRONG_TAI',
          moHinhA: o.moHinhA || null, moHinhB: o.moHinhB || null, cach: o.cach || 'TRONG_TAI',
          vetA: o.vetA || [], vetB: o.vetB || [],
        });
      }
    } else if (/^ten-thi-truong-can-hoi-(\d{2})\.json$/.test(tep)) {
      let ds; try { ds = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
      for (const o of Array.isArray(ds) ? ds : []) {
        if (!o || !o.ten) continue;
        them(canHoi, o.ten, { id: o.id, ten: o.ten, ketQua: o.ketQua, cauHoi: o.cauHoi || [] });
      }
    }
  }
  return { dongThuan, canHoi };
}

/** Nạp bản đồ thực thể gốc từ data/thuc-the/*.jsonl để tra cứu bất biến và dấu vân tay chống ghi đè. */
function napBanDoThucThe(thuMucThucThe = GOC_THUC_THE) {
  const theoId = new Map();
  if (!thuMucThucThe || !fs.existsSync(thuMucThucThe)) return theoId;
  const files = fs.readdirSync(thuMucThucThe).filter((f) => /^\d{2}\.jsonl$/.test(f)).sort();
  for (const f of files) {
    const ch = f.slice(0, 2);
    for (const tt of napThucThe(ch, { thuMuc: thuMucThucThe })) {
      theoId.set(tt.id, tt);
    }
  }
  return theoId;
}

/** Chụp ảnh chữ ký bất biến của thực thể gốc (chỉ những trường không bao giờ được phép sửa). */
function chupBatBienGoc(banDoThucThe) {
  const snap = new Map();
  for (const [id, tt] of banDoThucThe.entries()) {
    snap.set(id, JSON.stringify({
      chot: tt.chot ?? null,
      docMotLan: tt.docMotLan ?? null,
      dinhNghia: tt.dinhNghia ?? [],
      thuoc: tt.thuoc ?? [],
      tenLuatHuongDan: (tt.tenKhac || []).filter((x) => x.lop === 'LUAT' || x.lop === 'HUONG_DAN'),
    }));
  }
  return snap;
}

/** Xác minh mọi căn cứ của ketLuan ghim được toạ độ qua ghim-toa-do. */
function ghimToanBoCanCu(canCu, { thuMucLuat } = {}) {
  const ds = Array.isArray(canCu) ? canCu : [];
  if (!ds.length) return { ok: false, toaDo: [] };
  const toaDo = [];
  for (const c of ds) {
    const id = String(c?.id || '').trim();
    const cau = String(c?.cau ?? '');
    if (!id || !cau) return { ok: false, toaDo: [] };
    const r = ghim(id, cau, { thuMuc: thuMucLuat });
    if (!r.ok) return { ok: false, toaDo: [] };
    toaDo.push({ id, nut: r.nut, tu: r.tu, den: r.den, cau: r.nguyenVan });
  }
  return { ok: true, toaDo };
}

/** Kiểm tra thực thể gốc có chứng cứ đồng thuận (A=B, trọng tài, hoặc hai hướng luật khop=true). */
function coDongThuanChuan(ttGoc, dsNguonDt, ma) {
  const kc = ttGoc?.chot?.kiemCheo;
  if (kc && kc.khop === true) {
    if (kc.cach === 'TRONG_TAI') return 'TRONG_TAI';
    if (kc.A && kc.B) return 'A=B';
    if (kc.huongA && kc.huongB) return 'HAI_HUONG_LUAT';
  }
  const trungNguon = (dsNguonDt || []).find((n) => n.ma === ma && n.moHinhA && n.moHinhB);
  if (trungNguon) return trungNguon.loai === 'TRONG_TAI' ? 'TRONG_TAI' : 'A=B';
  return null;
}

function taoHangCho(item, lyDo, { ungVien = [], cauLuatGoiY = [], ngay, chiTiet = null }) {
  return {
    id: item.id,
    tenHang: item.tenHang,
    ...(item.goiYChuyenGia ? { goiYChuyenGia: item.goiYChuyenGia } : {}),
    lyDo,
    huongXuLy: lyDo === 'LECH_UNG_VIEN' ? 'TRONG_TAI' : 'DOC_MOT_LAN',
    ungVien,
    cauLuatGoiY,
    ...(chiTiet ? { chiTiet } : {}),
    ngay,
  };
}

/**
 * Xử lý MỘT tên hàng ẩn danh qua cửa vào + từ điển + nguồn A-B-trọng tài.
 * Không LLM, không mạng, không sửa thực thể gốc.
 */
async function xuLyMotTen(item, ctx) {
  const { thuMucThucThe, thuMucLuat, nguonChuan, banDoThucThe, ngay, timTriThucFn } = ctx;
  const k = chuanKhop(item.tenHang);
  const dsNguonDt = nguonChuan.dongThuan.get(k) || [];
  const dsNguonHoi = nguonChuan.canHoi.get(k) || [];
  const maGoiY = rutMaGoiY(item.goiYChuyenGia);

  const r = await timTriThucFn(item.tenHang, { thuMuc: thuMucThucThe, batNghia: false });
  const ungVien = (r.thucThe || []).map((e) => ({
    thucTheId: e.id,
    ten: e.ten,
    lopKhop: e.lopKhop,
    ...(e.kieuKhop ? { kieuKhop: e.kieuKhop } : {}),
    ...(e.chot?.ma ? { ma: e.chot.ma } : {}),
  }));
  const cauLuatGoiY = (r.cau || []).slice(0, 5).map((c) => ({
    id: c.id,
    nut: c.nut,
    lop: c.lop,
    kieuKhop: c.kieuKhop,
    nguyenVan: c.nguyenVan,
  }));

  // 1. Có yêu cầu hỏi khách từ cửa vào hoặc từ nguồn chuẩn cần hỏi -> hàng chờ
  if (r.hoiKhach || dsNguonHoi.length) {
    return {
      loai: 'HANG_CHO',
      banGhi: taoHangCho(item, 'CAN_HOI_KHACH', {
        ungVien: r.hoiKhach?.ungVien?.length ? r.hoiKhach.ungVien.map((n) => ({ nut: n })) : ungVien,
        cauLuatGoiY,
        ngay,
        chiTiet: { cauHoi: r.hoiKhach?.cauHoi || dsNguonHoi[0]?.cauHoi || [] },
      }),
    };
  }

  // 2. Cửa vào ra ketLuan -> kiểm thêm nguồn A-B-trọng tài, goiYChuyenGia, và ghim toạ độ
  if (r.ketLuan && /^\d{8}$/.test(String(r.ketLuan.ma || ''))) {
    const ma = String(r.ketLuan.ma);
    const maNguonKhac = [...new Set(dsNguonDt.map((x) => x.ma))].filter((m) => m !== ma);
    const lechGoiY = maGoiY && !(maGoiY.length === 8 ? ma === maGoiY : ma.startsWith(maGoiY));
    if (maNguonKhac.length || lechGoiY) {
      return {
        loai: 'HANG_CHO',
        banGhi: taoHangCho(item, 'LECH_UNG_VIEN', {
          ungVien,
          cauLuatGoiY,
          ngay,
          chiTiet: { maKetLuan: ma, ...(maGoiY ? { maGoiY } : {}), ...(maNguonKhac.length ? { maNguonKhac } : {}) },
        }),
      };
    }
    const ttGoc = (r.thucThe || []).map((e) => banDoThucThe.get(e.id)).find((x) => x && x.chot?.ma === ma && x.ten === r.ketLuan.thucThe)
      || (r.thucThe || []).map((e) => banDoThucThe.get(e.id)).find((x) => x && x.chot?.ma === ma);
    const dongThuan = coDongThuanChuan(ttGoc, dsNguonDt, ma);
    const trichGoc = (ttGoc?.chot?.vet || []).flatMap((v) => v.trich || []);
    const canCuGhim = trichGoc.length ? trichGoc : r.ketLuan.canCu;
    const kqGhim = ghimToanBoCanCu(canCuGhim, { thuMucLuat });
    if (!ttGoc || !dongThuan) {
      return {
        loai: 'HANG_CHO',
        banGhi: taoHangCho(item, 'KHOP_MOT_PHAN', { ungVien, cauLuatGoiY, ngay, chiTiet: { lyDoPhu: 'CHUA_DU_DONG_THUAN_CHUAN' } }),
      };
    }
    if (!kqGhim.ok) {
      return {
        loai: 'HANG_CHO',
        banGhi: taoHangCho(item, 'THIEU_TOA_DO', { ungVien, cauLuatGoiY, ngay }),
      };
    }
    return {
      loai: 'BO_SUNG',
      banGhi: {
        idCauHoi: item.id,
        thucTheId: ttGoc.id,
        tenGocThucThe: ttGoc.ten,
        tenKhacBoSung: {
          ten: item.tenHang,
          ngon: ngonCua(item.tenHang),
          lop: 'BO_TRO',
          nguon: `ngu-dem:${ngay}`,
          canCu: kqGhim.toaDo[0].id,
        },
        maThamChieu: ma,
        dongThuan,
        toaDoGhim: kqGhim.toaDo,
        ...(item.goiYChuyenGia ? { goiYChuyenGia: item.goiYChuyenGia } : {}),
      },
    };
  }

  // 3. Không có ketLuan -> phân loại lý do đưa vào hàng chờ cho mô hình mạnh soát
  const maChotTrongTt = new Set((r.thucThe || []).filter((e) => e.chot?.ma).map((e) => e.chot.ma));
  const maNguon = new Set(dsNguonDt.map((x) => x.ma));
  const coNhieuMa = maChotTrongTt.size > 1 || maNguon.size > 1
    || (maGoiY && maChotTrongTt.size === 1 && !([...maChotTrongTt][0].startsWith(maGoiY)));
  let lyDo = 'CHUA_KHOP';
  if (coNhieuMa) lyDo = 'LECH_UNG_VIEN';
  else if ((r.thucThe || []).length > 0 || (r.cau || []).length > 0 || (r.thucThe || []).some((e) => e.kieuKhop === NAM_TRONG_CAU)) {
    lyDo = 'KHOP_MOT_PHAN';
  }
  return {
    loai: 'HANG_CHO',
    banGhi: taoHangCho(item, lyDo, { ungVien, cauLuatGoiY, ngay }),
  };
}

/**
 * Cổng kiểm bất biến máy bắt buộc sau mỗi mẻ ngủ đêm:
 *  - Mọi bản ghi bổ sung đều mang lop: "BO_TRO", nguon: "ngu-dem:...", KHÔNG chứa chot/ketLuan/dinhNghia/thuoc.
 *  - Mọi toạ độ ghim trong bản ghi bổ sung đều ghim hợp lệ qua ghim-toa-do.
 *  - 0 thực thể gốc bị sửa chot / ketLuan / docMotLan / dinhNghia / thuoc / tên LUAT / HUONG_DAN.
 */
function kiemBatBienNguDem({ boSung = [], snapTruoc = new Map(), banDoThucTheSau = new Map(), thuMucLuat } = {}) {
  const viPham = [];
  let soGhiDeKetLuan = 0;

  for (const b of boSung) {
    if (!b || !b.tenKhacBoSung) { viPham.push('THIEU_TEN_KHAC_BO_SUNG'); continue; }
    for (const k of KHOA_CAM_BO_SUNG) {
      if (Object.prototype.hasOwnProperty.call(b, k)) {
        viPham.push(`${b.idCauHoi}: cam khoa "${k}" o ban ghi bo sung`);
        if (k === 'chot' || k === 'ketLuan') soGhiDeKetLuan += 1;
      }
      if (Object.prototype.hasOwnProperty.call(b.tenKhacBoSung, k)) {
        viPham.push(`${b.idCauHoi}: cam khoa "${k}" trong tenKhacBoSung`);
        if (k === 'chot' || k === 'ketLuan') soGhiDeKetLuan += 1;
      }
    }
    if (b.tenKhacBoSung.lop !== 'BO_TRO') viPham.push(`${b.idCauHoi}: lop phai la BO_TRO (${b.tenKhacBoSung.lop})`);
    if (!String(b.tenKhacBoSung.nguon || '').startsWith('ngu-dem:')) viPham.push(`${b.idCauHoi}: nguon phai bat dau bang ngu-dem:`);
    if (!Array.isArray(b.toaDoGhim) || !b.toaDoGhim.length) {
      viPham.push(`${b.idCauHoi}: thieu toaDoGhim`);
    } else {
      for (const td of b.toaDoGhim) {
        if (!ghim(td.id, td.cau, { thuMuc: thuMucLuat }).ok) viPham.push(`${b.idCauHoi}: toaDoGhim khong ghim duoc ${td.id}`);
      }
    }
  }

  for (const [id, truocJson] of snapTruoc.entries()) {
    const sau = banDoThucTheSau.get(id);
    if (!sau) { soGhiDeKetLuan += 1; viPham.push(`thuc the goc bi xoa: ${id}`); continue; }
    const sauJson = JSON.stringify({
      chot: sau.chot ?? null,
      docMotLan: sau.docMotLan ?? null,
      dinhNghia: sau.dinhNghia ?? [],
      thuoc: sau.thuoc ?? [],
      tenLuatHuongDan: (sau.tenKhac || []).filter((x) => x.lop === 'LUAT' || x.lop === 'HUONG_DAN'),
    });
    if (sauJson !== truocJson) {
      soGhiDeKetLuan += 1;
      viPham.push(`thuc the goc bi sua truong bat bien: ${id}`);
    }
  }

  return { hopLe: viPham.length === 0 && soGhiDeKetLuan === 0, soGhiDeKetLuan, viPham };
}

const DONG_THUAN_HOP_LE = new Set(['A=B', 'TRONG_TAI', 'HAI_HUONG_LUAT']);

let _tuDienChuanCache = null;
function napTuDienChuan() {
  if (!_tuDienChuanCache) {
    // Nạp trễ sau khi module.exports của ngu-dem đã khởi tạo để tránh vòng lặp require hai chiều.
    _tuDienChuanCache = require('./tu-dien-chuan-dau-ra');
  }
  return _tuDienChuanCache;
}

/** Bảng tên (chính và khác) của kho thực thể: chuanKhop(tên) -> các thực thể mang đúng tên đó. */
function dungBangTen(banDoThucThe) {
  const bang = new Map();
  for (const tt of banDoThucThe instanceof Map ? banDoThucThe.values() : []) {
    for (const ten of new Set([tt.ten, ...(tt.tenKhac || []).map((x) => x.ten)].map(chuanKhop))) {
      if (!ten) continue;
      if (!bang.has(ten)) bang.set(ten, []);
      bang.get(ten).push(tt);
    }
  }
  return bang;
}

/** Thực thể đã có mang đúng tên này mà chỉ sang chỗ khác: mã chốt khác, tên phải hỏi khách, hoặc nút luật không chứa mã này. */
function thucTheTraiMa(bangTen, ten, ma) {
  return (bangTen.get(chuanKhop(ten)) || []).find((tt) => {
    if (tt.chot?.ma) return String(tt.chot.ma) !== ma;
    if (tt.hoiKhach) return true;
    const nut = (tt.thuoc || []).map((t) => String(t.nut || '').replace(/^bieu:/, '').replace(/:td\d+/g, '')).filter(Boolean);
    return nut.length > 0 && !nut.some((n) => ma.startsWith(n));
  }) || null;
}

/**
 * Đúc thẳng các ca đã qua cổng thuNhanCaDaSoat (trường mucDuc). Ca đã có người hoặc văn bản chính thức chốt mã và có vết đạt
 * kiemVet, nên KHÔNG đòi tên hàng phải có sẵn trong từ điển: đòi vậy thì tên mới không bao giờ vào được. Đổi lại:
 *   - phải có người chốt; mã phải không trái với tên trùng hẳn đã có trong kho (không ghi đè M-82);
 *   - mọi bước rẽ của vết thành điều kiện của mục (dungDieuKienTuVet); dữ kiện đến từ câu trả lời thì lần sau vẫn phải hỏi;
 *   - tên ngắn chỉ vào cumDinhDanh khi không trùng thực thể trái mã và tra lại bằng tên đó ra đúng mục này.
 */
function ducThangCaDaSoat({ caDaSoat, banDoThucThe, ngay, thuMucLuat, taxMap }) {
  const { TRANG_THAI_DUC, TRANG_THAI_TRA, ducMucTuDienChuan, traCuaTatTuDienChuan, dungDieuKienTuVet, rutTenNgan, chuaCumAnToan, chuanKhoa } = napTuDienChuan();
  const daDuc = [];
  const tuChoi = [];
  const bangTen = dungBangTen(banDoThucThe);
  const ds = caDaSoat.map((ca) => {
    const tenHang = cheThongTin(String(ca?.tenHang || '').trim());
    const tenGui = ca?.tenNgan ? cheThongTin(String(ca.tenNgan)).normalize('NFC').replace(/\s+/g, ' ').trim() : null;
    // Tên ngắn người gửi kê cũng phải nằm nguyên văn trong lời mô tả gốc như tên máy rút.
    const tenNgan = tenGui && chuaCumAnToan(chuanKhoa(tenHang), chuanKhoa(tenGui)) ? tenGui : (tenHang ? rutTenNgan(tenHang) : null);
    return { ca, tenHang, tenNgan };
  });
  const maTheoTenNgan = new Map();
  for (const { ca, tenNgan } of ds) {
    if (!tenNgan) continue;
    const k = chuanKhop(tenNgan);
    if (!maTheoTenNgan.has(k)) maTheoTenNgan.set(k, new Set());
    maTheoTenNgan.get(k).add(String(ca.maHsChot));
  }
  for (const { ca, tenHang, tenNgan } of ds) {
    const idCauHoi = String(ca?.id || '').trim() || `cds-${daDuc.length + tuChoi.length + 1}`;
    const ma = String(ca?.maHsChot || '');
    const bo = (lyDoTuChoi) => tuChoi.push({ idCauHoi, tenHang, lyDoTuChoi });
    if (!ca?.vaiTroNguoiChot) { bo(['THIEU_NGUOI_CHOT']); continue; }
    const trai = thucTheTraiMa(bangTen, tenHang, ma);
    if (trai) { bo([`TRAI_THUC_THE_DA_CO:${trai.id}`]); continue; }
    const dauVao = {
      id: `tdc-${idCauHoi}`,
      tenHang,
      laBoPhan: ca.laBoPhan === true,
      dieuKienBatBuoc: dungDieuKienTuVet({ vet: ca.vetKiemTra?.vet, duKien: ca.duKien, duKienDayDu: ca.duKienDayDu, moTa: tenHang }),
      soNhomUngVien: ca.soNhomUngVien || Math.max(1, (ca.vetKiemTra?.vet || []).length),
      daDoiChieuDoiThu: true,
      cauHoiConThieu: [],
      maHsChot: ma,
      canCuCau: ca.canCuCau,
      vetKiemTra: ca.vetKiemTra,
    };
    const duc = (cumDinhDanh) => ducMucTuDienChuan({ ...dauVao, cumDinhDanh }, { taxMap, thuMucLuat, ngay });
    const tra = (moTaKhach, muc) => traCuaTatTuDienChuan({ moTaKhach }, [muc], { taxMap, thuMucLuat });
    const dat = (kq) => kq.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN || kq.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN;
    let rDuc = duc([]);
    if (rDuc.trangThai !== TRANG_THAI_DUC.DA_DUC_CHUAN || !rDuc.mucChuan) { bo(rDuc.lyDoTuChoi); continue; }
    const kqTra = tra(tenHang, rDuc.mucChuan);
    if (!dat(kqTra)) { bo([`ROUND_TRIP_CUA_TAT_THAT_BAI:${kqTra.trangThai}`]); continue; }

    let lyDoBoTenNgan = null;
    let kqTen = null;
    if (!tenNgan) lyDoBoTenNgan = 'KHONG_RUT_DUOC_TEN';
    else if (thucTheTraiMa(bangTen, tenNgan, ma)) lyDoBoTenNgan = `TRUNG_THUC_THE_KHAC:${thucTheTraiMa(bangTen, tenNgan, ma).id}`;
    else if (maTheoTenNgan.get(chuanKhop(tenNgan)).size > 1) lyDoBoTenNgan = 'TRUNG_TEN_KHAC_MA_TRONG_ME';
    else {
      const rTen = duc([tenNgan]);
      kqTen = rTen.mucChuan ? tra(tenNgan, rTen.mucChuan) : null;
      if (kqTen && dat(kqTen)) rDuc = rTen;
      else lyDoBoTenNgan = `TRA_LAI_BANG_TEN_NGAN_HONG:${kqTen ? kqTen.trangThai : 'TU_CHOI_DUC'}`;
    }
    daDuc.push({
      idCauHoi,
      thucTheId: null,
      mucChuan: rDuc.mucChuan,
      ketQuaCuaTat: kqTra.trangThai,
      nguon: ca.nguon || null,
      vaiTroNguoiChot: ca.vaiTroNguoiChot,
      ...(lyDoBoTenNgan ? { lyDoBoTenNgan } : { tenNgan, ketQuaTenNgan: kqTen.trangThai }),
    });
  }
  return { daDuc, tuChoi };
}

/**
 * Đúc ứng viên Từ điển chuẩn cuối chuỗi từ kết quả BO_SUNG của Ngủ đêm,
 * bắt buộc kiểm vết sống (kiemVet), ghim tọa độ, vân tay luật và đối chiếu vòng khép cửa tắt.
 * `caDaSoat` là các mục `mucDuc` của ca đã qua cổng thuNhanCaDaSoat: đúc thẳng, xem ducThangCaDaSoat.
 * Không gọi LLM, không mạng, không đọc biến môi trường, không ghi tệp hay sửa thực thể gốc.
 */
function ducUngVienTuDienChuanTuNguDem({
  boSung = [],
  caDaSoat = [],
  banDoThucThe = new Map(),
  ngay = new Date().toISOString().slice(0, 10),
  thuMucLuat = undefined,
  taxMap = undefined,
} = {}) {
  const {
    TRANG_THAI_DUC,
    TRANG_THAI_TRA,
    ducMucTuDienChuan,
    traCuaTatTuDienChuan,
  } = napTuDienChuan();

  const thang = Array.isArray(caDaSoat) && caDaSoat.length
    ? ducThangCaDaSoat({ caDaSoat: caDaSoat.filter(Boolean), banDoThucThe, ngay, thuMucLuat, taxMap })
    : { daDuc: [], tuChoi: [] };
  const daDuc = [...thang.daDuc];
  const tuChoi = [...thang.tuChoi];
  const tenDaDucThang = new Set(thang.daDuc.map((x) => chuanKhop(x.mucChuan.tenHangGoc)));

  for (const b of Array.isArray(boSung) ? boSung : []) {
    const idCauHoi = String(b?.idCauHoi || b?.id || '').trim() || `tdc-${daDuc.length + tuChoi.length + 1}`;
    const tenHang = cheThongTin(String(b?.tenKhacBoSung?.ten || '').trim());
    if (tenDaDucThang.has(chuanKhop(tenHang))) continue; // cùng một ca, đã đúc thẳng ở trên

    if (!DONG_THUAN_HOP_LE.has(b?.dongThuan)) {
      tuChoi.push({ idCauHoi, tenHang, lyDoTuChoi: ['CHUA_DU_DONG_THUAN_CHUAN'] });
      continue;
    }

    const ttGoc = banDoThucThe instanceof Map ? banDoThucThe.get(b?.thucTheId) : null;
    if (!ttGoc || !/^\d{8}$/.test(String(ttGoc?.chot?.ma || '')) || String(ttGoc.chot.ma) !== String(b?.maThamChieu || '')) {
      tuChoi.push({ idCauHoi, tenHang, lyDoTuChoi: ['KHONG_KHOP_THUC_THE_GOC'] });
      continue;
    }

    const vetKiemTra = b?.vetKiemTra && Array.isArray(b.vetKiemTra.vet)
      ? b.vetKiemTra
      : { vet: Array.isArray(ttGoc?.chot?.vet) ? ttGoc.chot.vet : [] };

    const canCuGhimMap = new Map();
    for (const td of Array.isArray(b?.toaDoGhim) ? b.toaDoGhim : []) {
      const idCau = String(td?.id || '').trim();
      if (idCau && !canCuGhimMap.has(idCau)) canCuGhimMap.set(idCau, String(td?.cau ?? ''));
    }
    for (const buoc of Array.isArray(vetKiemTra.vet) ? vetKiemTra.vet : []) {
      for (const t of Array.isArray(buoc?.trich) ? buoc.trich : []) {
        const idCau = String(t?.id || '').trim();
        if (idCau && !canCuGhimMap.has(idCau)) canCuGhimMap.set(idCau, String(t?.cau ?? ''));
      }
    }
    const canCuCau = [...canCuGhimMap.entries()].map(([idCau, trich]) => ({ idCau, trich }));

    const tenGocSach = cheThongTin(String(b?.tenGocThucThe || ttGoc.ten || '').trim());
    const cumDinhDanh = [...new Set([
      tenHang,
      tenGocSach,
      ...(Array.isArray(b?.cumDinhDanh) ? b.cumDinhDanh.map((s) => cheThongTin(String(s || '').trim())) : []),
    ].filter((s) => s.length >= 2))];

    const rDuc = ducMucTuDienChuan({
      id: `tdc-${idCauHoi}`,
      tenHang,
      tenBanChatVi: cheThongTin(ttGoc.ten || tenGocSach || tenHang),
      cumDinhDanh,
      laBoPhan: Boolean(b?.laBoPhan ?? ttGoc?.laBoPhan),
      ...(Array.isArray(b?.cumLoaiTru) ? { cumLoaiTru: b.cumLoaiTru } : {}),
      ...(Array.isArray(b?.dieuKienBatBuoc) ? { dieuKienBatBuoc: b.dieuKienBatBuoc } : {}),
      soNhomUngVien: Math.max(1, (vetKiemTra.vet || []).length),
      daDoiChieuDoiThu: b?.daDoiChieuDoiThu ?? true,
      conTranhChapChuaGiai: Boolean(b?.conTranhChapChuaGiai),
      cauHoiConThieu: Array.isArray(b?.cauHoiConThieu) ? b.cauHoiConThieu : [],
      maHsChot: String(ttGoc.chot.ma),
      canCuCau,
      vetKiemTra,
    }, { taxMap, thuMucLuat, ngay });

    if (rDuc.trangThai !== TRANG_THAI_DUC.DA_DUC_CHUAN || !rDuc.mucChuan) {
      tuChoi.push({ idCauHoi, tenHang, lyDoTuChoi: rDuc.lyDoTuChoi });
      continue;
    }

    const kqTra = traCuaTatTuDienChuan(
      {
        moTaKhach: tenHang,
        ...(b?.thuocTinhDaXacMinh ? { thuocTinh: b.thuocTinhDaXacMinh } : {}),
      },
      [rDuc.mucChuan],
      { taxMap, thuMucLuat },
    );

    const chapNhanTra = kqTra.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
      || (kqTra.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN
        && Array.isArray(rDuc.mucChuan.dieuKienBatBuoc)
        && rDuc.mucChuan.dieuKienBatBuoc.length > 0);

    if (!chapNhanTra) {
      tuChoi.push({
        idCauHoi,
        tenHang,
        lyDoTuChoi: [`ROUND_TRIP_CUA_TAT_THAT_BAI:${kqTra.trangThai}`],
      });
      continue;
    }

    daDuc.push({
      idCauHoi,
      thucTheId: ttGoc.id,
      mucChuan: rDuc.mucChuan,
      ketQuaCuaTat: kqTra.trangThai,
    });
  }

  return {
    daDuc,
    tuChoi,
    tomTat: {
      tongUngVien: (Array.isArray(boSung) ? boSung.length : 0) + (Array.isArray(caDaSoat) ? caDaSoat.length : 0),
      soDaDuc: daDuc.length,
      soTuChoi: tuChoi.length,
    },
  };
}

/**
 * Chạy một mẻ Ngủ đêm hoàn chỉnh trên danh sách tên hàng ẩn danh.
 * @returns {Promise<{tomTat, boSung, hangCho, batBien, tuDienChuan?}>}
 */
async function chayNguDem({
  danhSach,
  tepVao = null,
  thuMucThucThe = GOC_THUC_THE,
  thuMucNguon = GOC_NGUON,
  thuMucLuat = undefined,
  ngay = new Date().toISOString().slice(0, 10),
  gioiHan = Infinity,
  timTriThucFn = timTriThuc,
  ducTuDienChuan = false,
  caDaSoat = [],
  taxMap = undefined,
} = {}) {
  const dauVao = Array.isArray(danhSach)
    ? danhSach.map((o, i) => chuanHoaMucVao(o, i)).filter(Boolean).slice(0, gioiHan)
    : (tepVao ? docDanhSachNguDem(tepVao, { gioiHan }) : []);

  const nguonChuan = napNguonChuan(thuMucNguon);
  const banDoThucThe = napBanDoThucThe(thuMucThucThe);
  const snapTruoc = chupBatBienGoc(banDoThucThe);

  const boSung = [];
  let hangCho = [];

  for (const item of dauVao) {
    const kq = await xuLyMotTen(item, { thuMucThucThe, thuMucLuat, nguonChuan, banDoThucThe, ngay, timTriThucFn });
    if (kq.loai === 'BO_SUNG') {
      boSung.push(kq.banGhi);
    } else {
      hangCho.push(kq.banGhi);
    }
  }

  let tuDienChuan = null;
  if (ducTuDienChuan) {
    tuDienChuan = ducUngVienTuDienChuanTuNguDem({
      boSung,
      caDaSoat,
      banDoThucThe,
      ngay,
      thuMucLuat,
      taxMap,
    });
    // Ca đã đúc xong thì không nằm lại hàng chờ đọc một lần: đã có người chốt và có vết.
    const tenDaDuc = new Set(tuDienChuan.daDuc.map((x) => chuanKhop(x.mucChuan.tenHangGoc)));
    hangCho = hangCho.filter((x) => !tenDaDuc.has(chuanKhop(x.tenHang)));
  }
  const theoLyDo = {};
  for (const x of hangCho) theoLyDo[x.lyDo] = (theoLyDo[x.lyDo] || 0) + 1;

  const banDoThucTheSau = napBanDoThucThe(thuMucThucThe);
  const batBien = kiemBatBienNguDem({ boSung, snapTruoc, banDoThucTheSau, thuMucLuat });
  if (!batBien.hopLe) {
    throw new Error(`BAT_BIEN_NGU_DEM_THAT_BAI: soGhiDeKetLuan=${batBien.soGhiDeKetLuan}; ${batBien.viPham.join('; ')}`);
  }

  const tomTat = {
    ngay,
    tongTen: dauVao.length,
    soChotBoSung: boSung.length,
    soVaoHangCho: hangCho.length,
    soGhiDeKetLuan: batBien.soGhiDeKetLuan,
    theoLyDoHangCho: theoLyDo,
    ...(tuDienChuan ? {
      soDucTuDienChuan: tuDienChuan.daDuc.length,
      soTuChoiTuDienChuan: tuDienChuan.tuChoi.length,
    } : {}),
  };
  return {
    tomTat,
    boSung,
    hangCho,
    batBien,
    ...(tuDienChuan ? { tuDienChuan } : {}),
  };
}

module.exports = {
  chayNguDem,
  ducUngVienTuDienChuanTuNguDem,
  docDanhSachNguDem,
  chuanHoaMucVao,
  napNguonChuan,
  napBanDoThucThe,
  kiemBatBienNguDem,
  rutMaGoiY,
};
