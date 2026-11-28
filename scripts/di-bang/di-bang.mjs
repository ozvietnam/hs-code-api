#!/usr/bin/env node
// scripts/di-bang/di-bang.mjs — Máy đi bảng thử 4 -> 6 -> 8 theo dữ liệu doc-mot-lan (M-83, V1.0).
// Không chạm lib/, api/, data/. Mô hình người trả lời chỉ trả lời CO / KHONG / KHONG_RO (không chọn mã).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  napBieuMeta,
  chiaVeDieuKien,
  danhGiaCongThuc,
  doBangAnhEm,
  phanXuCapGiaiChong,
} from '../ho-so-ma/bang-anh-em.mjs';

const require = createRequire(import.meta.url);
const G = require('../../lib/ho-so-ma/ghep.js');
const { timCgct } = require('../../lib/tim-cgct.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const CHUONG_MAC_DINH = ['39', '40', '85', '94'];

const DEFAULT_BRAIN_ROOT = process.env.ANTIGRAVITY_BRAIN_ROOT
  || path.join(process.env.USERPROFILE || process.env.HOME || '', '.gemini', 'antigravity', 'brain');

function docJsonlAnToan(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    out.push(JSON.parse(t));
  }
  return out;
}

export function napDuLieuDiBang({ chuongs = CHUONG_MAC_DINH, gocRepo = REPO_ROOT } = {}) {
  const luatDir = path.join(gocRepo, 'data', 'luat-goc');
  const hoSoDir = path.join(gocRepo, 'data', 'ho-so-ma');
  const cay = G.napLuat(luatDir);
  const bieuMeta = napBieuMeta(luatDir);

  const bangTheoCha = new Map();
  const dkTheoId = new Map();
  const dkTheoNut = new Map();
  const giaiChongTheoNut = new Map();
  const nguongTheoId = new Map();
  const nhom4CoTrongKho = new Set();

  for (const ch of chuongs) {
    const chStr = String(ch).padStart(2, '0');
    const dmlDir = path.join(hoSoDir, 'doc-mot-lan', chStr);
    const dkRows = docJsonlAnToan(path.join(dmlDir, 'dieu-kien.jsonl'));
    for (const r of dkRows) {
      if (r.loai === 'DIEU_KIEN') {
        dkTheoId.set(r.id, r);
        if (!dkTheoNut.has(r.nut)) dkTheoNut.set(r.nut, []);
        dkTheoNut.get(r.nut).push(r);
        const m4 = /^bieu:(\d{4})$/.exec(r.nut || '');
        if (m4) nhom4CoTrongKho.add(m4[1]);
      } else if (r.loai === 'GIAI_CHONG') {
        if (!giaiChongTheoNut.has(r.nut)) giaiChongTheoNut.set(r.nut, []);
        giaiChongTheoNut.get(r.nut).push(r);
      }
    }

    const bangRows = docJsonlAnToan(path.join(dmlDir, 'bang-anh-em.jsonl'));
    for (const b of bangRows) {
      bangTheoCha.set(b.cha, b);
      const m4 = /^bieu:(\d{4})$/.exec(b.cha || '');
      if (m4) nhom4CoTrongKho.add(m4[1]);
    }

    const ngRows = docJsonlAnToan(path.join(hoSoDir, 'nguong', `${chStr}.jsonl`));
    for (const n of ngRows) {
      if (n?.id) nguongTheoId.set(n.id, n);
    }
  }

  function tenNut(nutId) {
    return bieuMeta.get(nutId)?.ten || cay.theoId.get(nutId)?.ten || nutId;
  }

  return {
    gocRepo,
    chuongs: chuongs.map((c) => String(c).padStart(2, '0')),
    bangTheoCha,
    dkTheoId,
    dkTheoNut,
    giaiChongTheoNut,
    nguongTheoId,
    nhom4CoTrongKho,
    cay,
    bieuMeta,
    tenNut,
  };
}

export function chonUngVien4So(moTa, duLieu, { topK = 20, maxUngVien = 6 } = {}) {
  // Chỉ đọc .nhom — KHÔNG stringify kết quả timCgct vì có .chiMuc ~8MB
  const res = timCgct(String(moTa || ''), '', { limit: topK });
  const rawList = Array.isArray(res?.nhom) ? res.nhom : [];
  const seen = new Set();
  const timCgctTop = [];
  const ungVienTrongKho = [];
  const ungVienNgoaiKho = [];

  for (const item of rawList) {
    const ma4 = String(typeof item === 'string' ? item : item?.nhom || '').replace(/\D/g, '').slice(0, 4);
    if (ma4.length !== 4 || seen.has(ma4)) continue;
    seen.add(ma4);
    timCgctTop.push(ma4);
    if (duLieu.nhom4CoTrongKho.has(ma4)) {
      if (ungVienTrongKho.length < maxUngVien) ungVienTrongKho.push(ma4);
    } else {
      ungVienNgoaiKho.push(ma4);
    }
  }

  return { ungVienTrongKho, ungVienNgoaiKho, timCgctTop };
}

function chuanCauTraLoi(val) {
  if (val === true) return 'CO';
  if (val === false) return 'KHONG';
  const s = String(val || '').trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D');
  if (s === 'CO' || s === 'YES' || s === 'TRUE' || s === '1') return 'CO';
  if (s === 'KHONG' || s === 'NO' || s === 'FALSE' || s === '0') return 'KHONG';
  return 'KHONG_RO';
}

function lamSachCauHoiGuiMoHinh(dk) {
  const raw = String(dk?.cauHoi || dk?.trich || '').trim();
  // Đảm bảo không lọt id kỹ thuật kiểu hs:bieu:... hay bieu:xxxx vào câu hỏi gửi người trả lời
  return raw
    .replace(/\bhs:bieu:[0-9a-zA-Z:_.-]+/g, '')
    .replace(/\bbieu:\d{4,8}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function thuThapDkIdsTuCongThuc(congThuc, outSet) {
  if (!congThuc || !Array.isArray(congThuc.cacVe)) return;
  for (const v of congThuc.cacVe) {
    const items = Array.isArray(v?.cacDieuKien) ? v.cacDieuKien : (Array.isArray(v) ? v : []);
    for (const item of items) {
      if (item?.id) outSet.add(item.id);
    }
  }
}

function thuThapDkIdsCuaBang(bang) {
  const out = new Set();
  for (const cha of bang.chuoiCha || []) {
    thuThapDkIdsTuCongThuc(cha?.congThuc, out);
  }
  for (const ae of bang.anhEm || []) {
    thuThapDkIdsTuCongThuc(ae?.congThuc, out);
    for (const c of ae?.cauHoiToiThieu || []) {
      if (c?.id) out.add(c.id);
    }
  }
  return [...out];
}

function taoMucCauHoi(id, duLieu, cauHoiPhuMap = null) {
  const dk = duLieu.dkTheoId.get(id);
  const cauHoiPhu = cauHoiPhuMap?.get(id);
  return {
    id,
    cauHoi: dk?.cauHoi || cauHoiPhu || dk?.trich || id,
    nguon: dk?.nguon || '',
    trich: dk?.trich || '',
  };
}

function timChongChuaPhanDinh(bang, ganDieuKien) {
  const coTen = (bang.anhEm || []).filter((x) => !x.laLoaiKhac);
  const trung = [];
  for (const ae of coTen) {
    const r = danhGiaCongThuc(ae.congThuc, ganDieuKien, bang);
    if (r === true) trung.push(ae);
  }
  if (trung.length <= 1) return null;

  // 1. Loại nhánh bị truAnhEm của một nhánh khác trong trung
  const conLai = trung.filter((x) => !trung.some(
    (y) => y.nut !== x.nut && (x.congThuc?.truAnhEm || []).includes(y.nut),
  ));
  if (conLai.length === 0) {
    // Vòng tròn truAnhEm — tuyệt đối không để rơi về đoán bừa trung[0]
    return {
      ungVien: trung.map((x) => x.nut),
      capLienQuan: [],
    };
  }
  if (conLai.length === 1) return null;

  // 2. Xét phanXuCapGiaiChong từng cặp (tin đúng kết quả phanXuCapGiaiChong, KHÔNG ép gir:3:c hay đoán bừa thang[0])
  const thuTu = coTen.map((x) => x.nut);
  const giaiChong = bang.giaiChong || [];
  const biThua = new Set();
  const capChuaPhanDinh = [];

  for (let i = 0; i < conLai.length; i += 1) {
    for (let j = i + 1; j < conLai.length; j += 1) {
      const A = conLai[i].nut;
      const B = conLai[j].nut;
      const px = phanXuCapGiaiChong(A, B, giaiChong, thuTu);
      if (px.thua) {
        biThua.add(px.thua);
      } else {
        const gcCap = giaiChong.filter(
          (g) => g && Array.isArray(g.cap) && g.cap.includes(A) && g.cap.includes(B),
        );
        capChuaPhanDinh.push({ A, B, gcCap });
      }
    }
  }

  const thang = conLai.filter((x) => !biThua.has(x.nut));
  if (thang.length === 0) {
    // Vòng tròn thắng-thua trong GIAI_CHONG — dừng CHONG_CAN_PHAN_XU thay vì đoán conLai[0]
    return {
      ungVien: conLai.map((x) => x.nut),
      capLienQuan: capChuaPhanDinh,
    };
  }
  if (thang.length === 1) return null;

  // Chỉ dừng CHONG_CAN_PHAN_XU nếu giữa các ứng viên còn lại có cặp thực sự có GIAI_CHONG CHUA_PHAN_DINH
  // (hoặc chưa có giải chồng thì doBangAnhEm sẽ trả CHONG_LAP).
  const thangSet = new Set(thang.map((x) => x.nut));
  const capLienQuan = capChuaPhanDinh.filter((c) => thangSet.has(c.A) && thangSet.has(c.B));
  const coGiaiChongChuaPhanDinh = capLienQuan.some((c) => c.gcCap.length > 0);
  if (!coGiaiChongChuaPhanDinh) return null;

  return {
    ungVien: thang.map((x) => x.nut),
    capLienQuan,
  };
}

function capCuaNutBieu(nutId) {
  if (/^bieu:\d{8}$/.test(nutId || '')) return 8;
  if (/^bieu:\d{6}$/.test(nutId || '')) return 6;
  if (/^bieu:\d{4}$/.test(nutId || '')) return 4;
  return 0;
}

export async function diBangMotCa(moTa, {
  duLieu,
  traLoiFn,
  nhomChiDinh = null,
  topK = 20,
  maxUngVien = 6,
} = {}) {
  if (!duLieu) throw new Error('diBangMotCa: thiếu tham số duLieu');
  if (typeof traLoiFn !== 'function') throw new Error('diBangMotCa: thiếu hàm traLoiFn');

  const t0 = Date.now();
  const ganDieuKien = {};
  const chiTietTraLoi = {};
  const daHoi = new Set();
  const actualModels = new Set();
  const canCu = [];
  let soLuotGoi = 0;
  let soCauDaHoiNguoiTraLoi = 0;

  async function hoiNhieuDk(dkIds, cauHoiPhuMap = null) {
    const canHoi = [];
    for (const id of dkIds) {
      if (!id || daHoi.has(id)) continue;
      const dk = duLieu.dkTheoId.get(id);
      const cauHoi = dk
        ? lamSachCauHoiGuiMoHinh(dk)
        : lamSachCauHoiGuiMoHinh({ cauHoi: cauHoiPhuMap?.get(id) || '' });
      if (!cauHoi) continue;
      daHoi.add(id);
      canHoi.push({ id, dk, cauHoi });
    }
    if (canHoi.length === 0) return;

    const dsGui = canHoi.map((item, idx) => ({ ma: `Q${idx + 1}`, cauHoi: item.cauHoi }));
    soLuotGoi += 1;
    soCauDaHoiNguoiTraLoi += dsGui.length;

    const rawRes = await traLoiFn(String(moTa || ''), dsGui);
    const mapTraLoi = (rawRes && typeof rawRes === 'object' && rawRes.traLoi && typeof rawRes.traLoi === 'object')
      ? rawRes.traLoi
      : (rawRes || {});
    if (rawRes?.actualModel) actualModels.add(String(rawRes.actualModel));
    if (Array.isArray(rawRes?.actualModels)) {
      for (const m of rawRes.actualModels) if (m) actualModels.add(String(m));
    }

    for (let i = 0; i < canHoi.length; i += 1) {
      const { id, dk, cauHoi } = canHoi[i];
      const qKey = `Q${i + 1}`;
      const tl = chuanCauTraLoi(mapTraLoi[qKey]);
      chiTietTraLoi[id] = tl;
      if (tl === 'CO') ganDieuKien[id] = true;
      else if (tl === 'KHONG') ganDieuKien[id] = false;
      // KHONG_RO -> không gán key vào ganDieuKien để giữ undefined theo logic 3 giá trị
      if (tl === 'CO' || tl === 'KHONG') {
        canCu.push({
          id,
          nut: dk?.nut || '',
          nguon: dk?.nguon || '',
          trich: dk?.trich || '',
          cauHoi,
          traLoi: tl,
        });
      }
    }
  }

  function ketThuc({
    ketQua,
    lyDo,
    ma8So = null,
    capDaChot = 0,
    maDaChot = null,
    nhom4 = null,
    duongDi = [],
    ungVien4So = [],
    ungVienNgoaiKho = [],
    ungVienConLai = [],
    cauHoiCanHoi = [],
    nutLoai = null,
  }) {
    const out = {
      ketQua,
      lyDo,
      ma8So,
      capDaChot,
      maDaChot,
      nhom4,
      duongDi,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai,
      canCu,
      cauHoiCanHoi,
      chiTietTraLoi,
      soCauDaHoiNguoiTraLoi,
      soLuotGoi,
      actualModels: [...actualModels],
      thoiGianMs: Date.now() - t0,
    };
    if (nutLoai) out.nutLoai = nutLoai;
    return out;
  }

  // Bước 1: Chọn ứng viên 4 số
  let ungVien4So = [];
  let ungVienNgoaiKho = [];
  if (nhomChiDinh) {
    const m4 = String(nhomChiDinh).replace(/\D/g, '').slice(0, 4);
    if (m4.length === 4) ungVien4So = [m4];
  } else {
    const chon = chonUngVien4So(moTa, duLieu, { topK, maxUngVien });
    ungVien4So = chon.ungVienTrongKho;
    ungVienNgoaiKho = chon.ungVienNgoaiKho;
  }

  if (ungVien4So.length === 0) {
    return ketThuc({
      ketQua: 'NGOAI_PHAM_VI',
      lyDo: 'KHONG_CO_UNG_VIEN_TRONG_KHO',
      ungVien4So,
      ungVienNgoaiKho,
    });
  }

  // Bước 2: Cửa nhóm 4 số (2 pha không mất thông tin)
  const cuaMeta = new Map();
  const phaAIds = [];
  for (const ma4 of ungVien4So) {
    const nut4 = `bieu:${ma4}`;
    const dks = duLieu.dkTheoNut.get(nut4) || [];
    const ct = dks.length ? chiaVeDieuKien(dks) : null;
    cuaMeta.set(ma4, { nut4, dks, ct, ketQua: undefined });
    for (const d of dks) {
      if (d.phu !== true) phaAIds.push(d.id);
    }
  }
  await hoiNhieuDk(phaAIds);

  // Kiểm vế dương sau Pha A: nếu mọi vế đều có ít nhất 1 điều kiện dương là false -> loại ngay không hỏi phu:true!
  const phaBIds = [];
  const songSotSauPhaA = [];
  for (const ma4 of ungVien4So) {
    const info = cuaMeta.get(ma4);
    if (!info.ct) {
      songSotSauPhaA.push(ma4);
      continue;
    }
    const coVeDuongConSong = (info.ct.cacVe || []).some((v) => {
      const veItems = v?.cacDieuKien || [];
      const duongItems = veItems.filter((it) => !it.phu);
      if (duongItems.length === 0) return true;
      return duongItems.every((it) => ganDieuKien[it.id] !== false);
    });
    if (!coVeDuongConSong) {
      info.ketQua = false;
    } else {
      songSotSauPhaA.push(ma4);
      for (const d of info.dks) {
        if (d.phu === true) phaBIds.push(d.id);
      }
    }
  }
  await hoiNhieuDk(phaBIds);

  const nhomTrue = [];
  const nhomUndef = [];
  for (const ma4 of songSotSauPhaA) {
    const info = cuaMeta.get(ma4);
    const val = info.ct ? danhGiaCongThuc(info.ct, ganDieuKien) : true;
    info.ketQua = val;
    if (val === true) nhomTrue.push(ma4);
    else if (val === undefined) nhomUndef.push(ma4);
  }

  if (nhomTrue.length === 0 && nhomUndef.length === 0) {
    return ketThuc({
      ketQua: 'NGOAI_PHAM_VI',
      lyDo: 'LOAI_CUA_NHOM',
      ungVien4So,
      ungVienNgoaiKho,
    });
  }

  if (nhomUndef.length > 0) {
    const cauHoiCanHoi = [];
    const seenQ = new Set();
    for (const ma4 of nhomUndef) {
      const info = cuaMeta.get(ma4);
      for (const v of info.ct?.cacVe || []) {
        const veItems = v?.cacDieuKien || [];
        const veCoFalse = veItems.some((it) => {
          const valDk = ganDieuKien[it.id];
          if (valDk === undefined) return false;
          return it.phu ? valDk === true : valDk === false;
        });
        if (veCoFalse) continue;
        for (const it of veItems) {
          if (ganDieuKien[it.id] === undefined && !seenQ.has(it.id)) {
            seenQ.add(it.id);
            cauHoiCanHoi.push(taoMucCauHoi(it.id, duLieu));
          }
        }
      }
    }
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHUA_RO_CUA_NHOM',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: [...nhomTrue, ...nhomUndef].map((m) => `bieu:${m}`),
      cauHoiCanHoi,
    });
  }

  if (nhomTrue.length >= 2) {
    const cauHoiCanHoi = nhomTrue.map((ma4) => ({
      id: `chong:bieu:${ma4}`,
      cauHoi: `Hàng thuộc nhóm "${duLieu.tenNut(`bieu:${ma4}`)}" hay nhóm khác trong các ứng viên trùng?`,
      nguon: `bieu:${ma4}#1`,
      trich: duLieu.tenNut(`bieu:${ma4}`),
    }));
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHONG_NHOM_4_SO',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: nhomTrue.map((m) => `bieu:${m}`),
      cauHoiCanHoi,
    });
  }

  // Đúng 1 nhóm 4 số mở cửa -> bước 3 đi từng bậc 4 -> 6 -> 8
  const nhom4 = nhomTrue[0];
  let hienTai = `bieu:${nhom4}`;
  let capDaChot = 4;
  let maDaChot = nhom4;
  const duongDi = [hienTai];

  for (let buoc = 0; buoc < 12; buoc += 1) {
    if (!duLieu.bangTheoCha.has(hienTai)) {
      if (/^bieu:\d{8}$/.test(hienTai)) {
        return ketThuc({
          ketQua: 'DUNG',
          lyDo: 'VE_DONG_8_SO',
          ma8So: hienTai.slice(5),
          capDaChot: 8,
          maDaChot: hienTai.slice(5),
          nhom4,
          duongDi,
          ungVien4So,
          ungVienNgoaiKho,
        });
      }

      const cons = G.conCua(hienTai, duLieu.cay);
      if (cons.length === 1) {
        const con0 = cons[0];
        const dksCon = duLieu.dkTheoNut.get(con0) || [];
        if (dksCon.length > 0) {
          await hoiNhieuDk(dksCon.map((d) => d.id));
          const kqCon = danhGiaCongThuc(chiaVeDieuKien(dksCon), ganDieuKien);
          if (kqCon === false) {
            return ketThuc({
              ketQua: 'NGOAI_PHAM_VI',
              lyDo: 'LOAI_NUT_CON_DUY_NHAT',
              capDaChot,
              maDaChot,
              nhom4,
              duongDi,
              ungVien4So,
              ungVienNgoaiKho,
              nutLoai: con0,
            });
          }
          if (kqCon === undefined) {
            const thieu = dksCon.filter((d) => ganDieuKien[d.id] === undefined).map((d) => taoMucCauHoi(d.id, duLieu));
            return ketThuc({
              ketQua: 'CHUA_DU_DU_KIEN',
              lyDo: 'RE_NHANH',
              capDaChot,
              maDaChot,
              nhom4,
              duongDi,
              ungVien4So,
              ungVienNgoaiKho,
              ungVienConLai: [con0],
              cauHoiCanHoi: thieu,
            });
          }
        }
        hienTai = con0;
        duongDi.push(hienTai);
        const capMoi = capCuaNutBieu(hienTai);
        if (capMoi > capDaChot) {
          capDaChot = capMoi;
          maDaChot = hienTai.slice(5);
        }
        continue;
      }

      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'DUNG_NUT',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: cons,
      });
    }

    const bang = duLieu.bangTheoCha.get(hienTai);
    const cauHoiPhuMap = new Map();
    for (const ae of bang.anhEm || []) {
      for (const c of ae.cauHoiToiThieu || []) {
        if (c?.id && c.cauHoi && !cauHoiPhuMap.has(c.id)) cauHoiPhuMap.set(c.id, c.cauHoi);
      }
    }

    const dkIdsTang = thuThapDkIdsCuaBang(bang);
    await hoiNhieuDk(dkIdsTang, cauHoiPhuMap);

    // Bảo vệ chống tự đoán thang[0] khi có chồng GIAI_CHONG dạng CHUA_PHAN_DINH (vd QUY_TAC_3)
    const chongCanPhanXu = timChongChuaPhanDinh(bang, ganDieuKien);
    if (chongCanPhanXu) {
      const cauHoiCanHoi = [];
      for (const cap of chongCanPhanXu.capLienQuan) {
        for (const g of cap.gcCap) {
          cauHoiCanHoi.push({
            id: g.id || `gc:${cap.A}:${cap.B}`,
            cauHoi: `Cần xác định yếu tố phân xử (chức năng chính / đặc tính cơ bản theo ${g.cach || 'QUY_TAC_3'}) giữa "${duLieu.tenNut(cap.A)}" và "${duLieu.tenNut(cap.B)}".`,
            nguon: g.nguon || '',
            trich: g.trich || '',
          });
        }
      }
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'CHONG_CAN_PHAN_XU',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: chongCanPhanXu.ungVien,
        cauHoiCanHoi,
      });
    }

    const r = doBangAnhEm(hienTai, ganDieuKien, new Map([[hienTai, bang]]), {
      L: { cay: duLieu.cay },
      nguongById: duLieu.nguongTheoId,
    });

    if (r.trangThai === 'DICH') {
      hienTai = r.dich;
      duongDi.push(hienTai);
      const capMoi = capCuaNutBieu(hienTai);
      if (capMoi > capDaChot) {
        capDaChot = capMoi;
        maDaChot = hienTai.slice(5);
      }
      continue;
    }

    if (r.trangThai === 'RE_NHANH') {
      const thieuIds = Array.isArray(r.thieuIds) && r.thieuIds.length
        ? r.thieuIds
        : (r.cauHoiToiThieu || []).filter((c) => ganDieuKien[c.id] === undefined).map((c) => c.id);
      const seen = new Set();
      const cauHoiCanHoi = [];
      for (const id of thieuIds) {
        if (!id || seen.has(id)) continue;
        seen.add(id);
        cauHoiCanHoi.push(taoMucCauHoi(id, duLieu, cauHoiPhuMap));
      }
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'RE_NHANH',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: r.chuaRo || [],
        cauHoiCanHoi,
      });
    }

    if (r.trangThai === 'CHONG_LAP') {
      const cauHoiCanHoi = (r.ungVien || []).map((nutId) => ({
        id: `chong:${nutId}`,
        cauHoi: `Cần xác định rõ hàng thuộc nhánh "${duLieu.tenNut(nutId)}" hay nhánh còn lại (chồng chưa có luật phân xử).`,
        nguon: `${nutId}#1`,
        trich: duLieu.tenNut(nutId),
      }));
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'CHONG_LAP',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: r.ungVien || [],
        cauHoiCanHoi,
      });
    }

    if (r.trangThai === 'NGOAI_PHAM_VI') {
      return ketThuc({
        ketQua: 'NGOAI_PHAM_VI',
        lyDo: 'NGOAI_PHAM_VI',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        nutLoai: r.nutLoai,
      });
    }

    if (r.trangThai === 'HO_PHU') {
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'HO_PHU',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
      });
    }

    break;
  }

  return ketThuc({
    ketQua: 'CHUA_DU_DU_KIEN',
    lyDo: 'DUNG_NUT',
    capDaChot,
    maDaChot,
    nhom4,
    duongDi,
    ungVien4So,
    ungVienNgoaiKho,
  });
}

// ============================================================================
// Người trả lời qua Antigravity Language Server nội bộ (không dùng gói ngoài)
// ============================================================================

export function tenMoHinhThucKyVong(model) {
  if (model === 'flash_lite') return 'gemini-3.5-flash-lite';
  return model;
}

function docPhanHoiTuTranscript(convId, brainRoot) {
  const base = path.join(brainRoot, convId, '.system_generated', 'logs');
  const tp = path.join(base, 'transcript.jsonl');
  const fp = path.join(base, 'transcript_full.jsonl');
  if (!fs.existsSync(tp)) return { done: false, error: null, actualModel: null, content: '' };

  const lines = fs.readFileSync(tp, 'utf8').split(/\r?\n/).filter(Boolean);
  const steps = [];
  for (const l of lines) {
    try { steps.push(JSON.parse(l)); } catch { /* ignore partial write */ }
  }
  const errStep = steps.find((s) => s.status === 'ERROR');
  if (errStep) {
    return {
      done: false,
      error: String(errStep.error || errStep.content || 'ERROR'),
      actualModel: errStep.model || null,
      content: '',
    };
  }
  const planners = steps.filter((s) => s.type === 'PLANNER_RESPONSE');
  const last = planners[planners.length - 1];
  const toolCalls = last?.tool_calls || [];
  const done = Boolean(last && last.status === 'DONE' && toolCalls.length === 0);
  if (!done) return { done: false, error: null, actualModel: last?.model || null, content: '' };

  let content = String(last.content || '');
  if (Array.isArray(last.truncated_fields) && last.truncated_fields.includes('content') && fs.existsSync(fp)) {
    for (const fl of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
      if (!fl.trim()) continue;
      try {
        const obj = JSON.parse(fl);
        if (obj.step_index === last.step_index && obj.type === 'PLANNER_RESPONSE') {
          content = String(obj.content || content);
          break;
        }
      } catch { /* ignore */ }
    }
  }
  return {
    done: true,
    error: null,
    actualModel: last.actual_model || last.model || null,
    content,
  };
}

function trichJsonDoiTuong(text) {
  const s = String(text || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cand = fenced ? fenced[1].trim() : s;
  try {
    const o = JSON.parse(cand);
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch { /* fallback */ }
  const first = cand.indexOf('{');
  const last = cand.lastIndexOf('}');
  if (first >= 0 && last > first) {
    const o = JSON.parse(cand.slice(first, last + 1));
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  }
  throw new Error(`Không trích được JSON trả lời (đầu: ${s.slice(0, 140)})`);
}

function laLoiHanMuc(msg) {
  return /quota|resource_exhausted|rate.?limit|limit.?reached|capacity.?exhausted|HTTP 429/i.test(String(msg || ''));
}

export function taoNguoiTraLoiAntigravity({
  model,
  timeoutMs = 120_000,
  chunkSize = 50,
  lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS,
  csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN,
  projectId = process.env.ANTIGRAVITY_PROJECT_ID,
  brainRoot = DEFAULT_BRAIN_ROOT,
  cacheFile = null,
} = {}) {
  if (!model) throw new Error('taoNguoiTraLoiAntigravity: thiếu model');
  if (!lsAddress || !csrfToken) throw new Error('Thiếu ANTIGRAVITY_LS_ADDRESS hoặc ANTIGRAVITY_CSRF_TOKEN');

  const expectedActualModel = tenMoHinhThucKyVong(model);
  const headers = {
    'Content-Type': 'application/json',
    'Connect-Protocol-Version': '1',
    'x-antigravity-csrf-token': csrfToken,
  };

  // Nạp bộ nhớ đệm câu trả lời bền vững theo (expectedActualModel, moTa, cauHoi)
  const cacheMap = new Map();
  if (cacheFile && fs.existsSync(cacheFile)) {
    for (const line of fs.readFileSync(cacheFile, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line);
        if (rec?.k && rec?.v) cacheMap.set(rec.k, rec);
      } catch { /* ignore corrupted tail line */ }
    }
  }
  if (cacheFile) fs.mkdirSync(path.dirname(cacheFile), { recursive: true });

  function khoaCache(moTa, cauHoi) {
    return crypto.createHash('sha256')
      .update(`${expectedActualModel}\0${moTa}\0${cauHoi}`)
      .digest('hex')
      .slice(0, 24);
  }

  async function callRpc(method, payload) {
    const res = await fetch(`http://${lsAddress}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    return { ok: res.ok, status: res.status, json, text };
  }

  async function hoiMotLo(moTa, loCauHoi) {
    const lines = loCauHoi.map((q) => `- ${q.ma}: ${q.cauHoi}`).join('\n');
    const prompt = `KHÔNG lập kế hoạch, KHÔNG gọi bất kỳ công cụ nào, KHÔNG chọn mã HS. Suy nghĩ cực ngắn gọn, trả lời trực tiếp ngay.
Bạn là người kiểm tra dữ kiện mô tả hàng. Với mỗi câu hỏi, chỉ trả lời 1 trong 3 giá trị:
- "CO": mô tả hàng nêu rõ ràng hoặc suy ra trực tiếp không nghi ngờ rằng đúng như câu hỏi.
- "KHONG": mô tả hàng nêu rõ ràng hoặc suy ra trực tiếp không nghi ngờ rằng trái ngược / không phải điều câu hỏi nêu.
- "KHONG_RO": mô tả hàng không nhắc tới hoặc không đủ thông tin để khẳng định CO hay KHONG (tuyệt đối không tự đoán).

Trả về DUY NHẤT 1 đối tượng JSON dạng {"Q1":"CO"|"KHONG"|"KHONG_RO",...}.

Mô tả hàng: ${moTa}

Câu hỏi:
${lines}`;

    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 5000));
      let convId = null;
      try {
        const payload = {
          title: `[M-83 Q] ${model}`,
          model,
          prompt: [{ text: prompt }],
        };
        if (projectId) payload.projectId = projectId;

        const created = await callRpc('CreateConversation', payload);
        if (!created.ok || !created.json?.conversation?.id) {
          const msg = `CreateConversation HTTP ${created.status}: ${created.text.slice(0, 240)}`;
          if (laLoiHanMuc(msg)) {
            const err = new Error(msg);
            err.code = 'QUOTA_EXCEEDED';
            throw err;
          }
          throw new Error(msg);
        }
        convId = created.json.conversation.id;

        const startedAt = Date.now();
        const deadline = startedAt + timeoutMs;
        let info = { done: false, error: null, actualModel: null, content: '' };
        let pollTick = 0;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1000));
          pollTick += 1;
          info = docPhanHoiTuTranscript(convId, brainRoot);
          if (info.done || info.error) break;
          // Phát hiện sớm SILENT_IDLE (Antigravity chuyển RUN_STATE_IDLE không có PLANNER_RESPONSE khi chạm trần hạn mức)
          if (Date.now() - startedAt >= 6000 && pollTick % 3 === 0) {
            const g = await callRpc('GetConversation', { conversationId: convId }).catch(() => null);
            const runState = g?.json?.state?.runState || g?.json?.conversation?.state?.runState;
            if (runState === 'RUN_STATE_IDLE') {
              await new Promise((r) => setTimeout(r, 500));
              info = docPhanHoiTuTranscript(convId, brainRoot);
              if (info.done || info.error) break;
              const err = new Error(`Hội thoại ${convId} (${model}) dừng SILENT_IDLE không phản hồi (nghi chạm trần hạn mức)`);
              err.code = 'QUOTA_EXCEEDED';
              throw err;
            }
          }
        }

        if (info.error) {
          if (laLoiHanMuc(info.error)) {
            const err = new Error(`Lỗi hạn mức ${model}: ${info.error}`);
            err.code = 'QUOTA_EXCEEDED';
            throw err;
          }
          throw new Error(`Hội thoại ${convId} lỗi: ${info.error.slice(0, 240)}`);
        }
        if (!info.done) {
          throw new Error(`Hội thoại ${convId} (${model}) quá thời gian ${timeoutMs}ms`);
        }
        if (info.actualModel !== expectedActualModel) {
          throw new Error(`Lệch mô hình: yêu cầu "${expectedActualModel}" nhưng thực chạy "${info.actualModel}"`);
        }

        const parsed = trichJsonDoiTuong(info.content);
        const traLoi = {};
        for (const q of loCauHoi) {
          traLoi[q.ma] = chuanCauTraLoi(parsed[q.ma]);
        }
        return { traLoi, actualModel: info.actualModel };
      } catch (err) {
        lastErr = err;
        if (err?.code === 'QUOTA_EXCEEDED') throw err;
      } finally {
        if (convId) {
          await callRpc('DeleteConversation', { conversationId: convId }).catch(() => {});
        }
      }
    }
    throw lastErr;
  }

  return async function traLoiAntigravity(moTa, dsCauHoi) {
    const t0 = Date.now();
    const traLoi = {};
    const chuaCo = [];

    for (const q of dsCauHoi) {
      const k = khoaCache(moTa, q.cauHoi);
      const hit = cacheMap.get(k);
      if (hit) {
        traLoi[q.ma] = hit.v;
      } else {
        chuaCo.push({ ...q, _k: k });
      }
    }

    const usedModels = new Set();
    if (chuaCo.length === 0 && dsCauHoi.length > 0) {
      usedModels.add(expectedActualModel);
    }

    for (let i = 0; i < chuaCo.length; i += chunkSize) {
      const slice = chuaCo.slice(i, i + chunkSize);
      const reindexed = slice.map((item, idx) => ({ ma: `Q${idx + 1}`, cauHoi: item.cauHoi }));
      const res = await hoiMotLo(moTa, reindexed);
      usedModels.add(res.actualModel);
      const appendLines = [];
      for (let j = 0; j < slice.length; j += 1) {
        const orig = slice[j];
        const v = res.traLoi[`Q${j + 1}`] || 'KHONG_RO';
        traLoi[orig.ma] = v;
        const rec = { k: orig._k, v, m: res.actualModel };
        cacheMap.set(orig._k, rec);
        appendLines.push(JSON.stringify(rec));
      }
      if (cacheFile && appendLines.length > 0) {
        fs.appendFileSync(cacheFile, `${appendLines.join('\n')}\n`, 'utf8');
      }
    }

    return {
      traLoi,
      actualModel: [...usedModels][0] || expectedActualModel,
      actualModels: [...usedModels],
      thoiGianMs: Date.now() - t0,
    };
  };
}

// ============================================================================
// CLI
// ============================================================================

function inHuongDan() {
  console.log(`Cách dùng: node scripts/di-bang/di-bang.mjs --mo-ta "<mô tả hàng>" [tùy chọn]

Máy đi bảng thử 4 -> 6 -> 8 dựa trên dữ liệu data/ho-so-ma/doc-mot-lan/{39,40,85,94}.
Chỉ dùng cho đo thực nghiệm M-83 V1.0 — không chạm lib/, api/, data/.

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --mo-ta "<chuỗi>"        Mô tả hàng cần đi bảng (tên, chất liệu, công dụng, thông số)
  --nhom <4so>             Chỉ định thẳng nhóm 4 số (vd: 3926, 4016, 8516, 9405)
  --model <ten>            Mô hình người trả lời trong Antigravity (vd: claude-opus-5-5-high, flash_lite)
  --mock-tra-loi <json>    JSON trả lời giả lập {"Q1":"CO",...} hoặc đường dẫn tệp JSON (test offline)
  --chuong <ds>            Danh sách chương phân cách dấu phẩy (mặc định: 39,40,85,94)
  --json                   In toàn bộ kết quả ở định dạng JSON
`);
}

function phanTichThamSo(argv) {
  const args = { chuong: CHUONG_MAC_DINH, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--json') args.json = true;
    else if (a === '--mo-ta') args.moTa = argv[++i];
    else if (a === '--nhom') args.nhom = argv[++i];
    else if (a === '--model') args.model = argv[++i];
    else if (a === '--mock-tra-loi') args.mockTraLoi = argv[++i];
    else if (a === '--chuong') args.chuong = String(argv[++i] || '').split(',').filter(Boolean);
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = phanTichThamSo(process.argv.slice(2));
  if (args.help) {
    inHuongDan();
    process.exit(0);
  }
  if (!args.moTa) {
    console.error('Thiếu --mo-ta "<mô tả hàng>". Dùng --help để xem hướng dẫn.');
    process.exit(2);
  }

  const duLieu = napDuLieuDiBang({ chuongs: args.chuong });
  let traLoiFn;
  if (args.mockTraLoi) {
    const raw = fs.existsSync(args.mockTraLoi) ? fs.readFileSync(args.mockTraLoi, 'utf8') : args.mockTraLoi;
    const mockMap = JSON.parse(raw);
    traLoiFn = async (_moTa, dsCauHoi) => {
      const traLoi = {};
      for (const q of dsCauHoi) traLoi[q.ma] = mockMap[q.ma] || mockMap[q.cauHoi] || 'KHONG_RO';
      return { traLoi, actualModel: 'mock-offline' };
    };
  } else {
    traLoiFn = taoNguoiTraLoiAntigravity({ model: args.model || 'flash_lite' });
  }

  const kq = await diBangMotCa(args.moTa, { duLieu, traLoiFn, nhomChiDinh: args.nhom || null });
  if (args.json) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`Kết quả: ${kq.ketQua} (${kq.lyDo}) | Mã 8 số: ${kq.ma8So || '—'} | Mức đã chốt: ${kq.capDaChot} (${kq.maDaChot || '—'})`);
    console.log(`Đường đi: ${kq.duongDi.join(' -> ') || '—'} | Lượt hỏi: ${kq.soLuotGoi} (${kq.soCauDaHoiNguoiTraLoi} câu) | ${(kq.thoiGianMs / 1000).toFixed(2)}s`);
    if (kq.cauHoiCanHoi.length > 0) {
      console.log('Câu cần hỏi khách:');
      for (const c of kq.cauHoiCanHoi) console.log(`  - ${c.cauHoi}`);
    }
  }
}
