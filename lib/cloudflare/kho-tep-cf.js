'use strict';
/**
 * lib/cloudflare/kho-tep-cf.js — Chính sách nạp trước dữ liệu não cho Cửa Cloudflare và bộ đếm của nó (#3122, ADR-0022).
 *
 * Trên Cửa, não đọc dữ liệu đồng bộ (qua lib/kho-tep.js) nhưng dữ liệu nằm ở D1 của các Đạo, đọc bất đồng bộ. Cách làm: ngay khi
 * phễu 5 Đạo trả nhóm ứng viên (một điểm chờ sẵn có trong lượt), nạp trước mọi tệp "theo khoá" thuộc CHƯƠNG của các ứng viên; tệp
 * "toàn cục" (đọc để quét cả kho, dựng chỉ mục một lần) đi thành bảng dựng sẵn, nạp một lần mỗi isolate.
 *
 * Module này chỉ là chính sách và phép đếm (chạy ở nhà, trong thước đo); không có logic phân loại. Tất định, 0 LLM, 0 mạng,
 * không ghi đĩa.
 */
const fs = require('node:fs');
const path = require('node:path');

// Tệp theo khoá → chương (2 số đầu của khoá). Chỉ đúng các tệp não đọc trong lượt; thư mục chương còn tệp khác (vd
// doc-mot-lan/<cc>/<n4>.json) không thuộc đơn vị nạp. Thứ tự không quan trọng: các mẫu rời nhau.
const MAU_TEP_THEO_CHUONG = Object.freeze([
  /^ho-so-ma\/doc-mot-lan\/(\d{2})\/(?:chuong\.json|dieu-kien\.jsonl|diem-mo-ho\.jsonl)$/,
  /^ho-so-ma\/lop-di-bang\/(\d{2})\/cau-khach\.jsonl$/,
  /^so-tay\/(\d{2})\d{2}\.json$/,
  /^do-thi\/ban-do-4so\/(\d{2})\d{2}\.json$/,
  /^ho-so\/ranh-gioi\/(\d{2})\d{4}\.json$/,
]);

// Lát theo nhóm của hồ sơ đọc một lần (chế độ theo nhóm của lib/tri-thuc/ho-so-doc.js): tệp ảo, chỉ có trong gói Cloudflare.
const RE_LAT_NHOM = /^ho-so-ma\/doc-mot-lan\/(\d{2})\/nhom\/(\d{4}|chuong)\.(dieu-kien|diem-mo-ho)\.jsonl$/;
const TEP_DOC_MOT_LAN_TACH = Object.freeze(['dieu-kien.jsonl', 'diem-mo-ho.jsonl']);

/**
 * Đơn vị nạp trước của một khoá tệp: 'nhom:<n4>' cho lát nhóm của hồ sơ đọc một lần (theo nhóm: cả sổ tay, bản đồ 4 số,
 * ranh giới), 'chuong:<cc>' cho tệp theo chương; null khi
 * bên đọc đánh dấu toàn cục (bảng dựng sẵn); 'tep:<rel>' khi tệp đọc theo khoá mà chính sách chưa phủ (không bao giờ được nạp
 * trước, nên hiện ra thành lần thiếu thay vì lẫn vào bảng toàn cục).
 */
// Tệp theo nhóm 4 số (chế độ theo nhóm): đơn vị là nhóm, không phải chương. Sổ tay và bản đồ 4 số (nhỏ) là đơn vị nhẹ riêng
// `nhe:<n4>` để nạp được của nhóm lân cận mà không kéo theo hồ sơ (lớn) của nhóm đó.
const MAU_TEP_NHE = Object.freeze([/^so-tay\/(\d{4})\.json$/, /^do-thi\/ban-do-4so\/(\d{4})\.json$/]);
const MAU_TEP_THEO_NHOM = Object.freeze([
  /^ho-so\/ranh-gioi\/(\d{4})\d{2}\.json$/,
]);

function donViCuaTep(rel, { toanCuc = false, theoNhom = false } = {}) {
  if (toanCuc) return null;
  const s = String(rel || '');
  const lat = RE_LAT_NHOM.exec(s);
  if (lat) return lat[2] === 'chuong' ? `chuong:${lat[1]}` : `nhom:${lat[2]}`;
  if (theoNhom) {
    for (const re of MAU_TEP_NHE) {
      const m = re.exec(s);
      if (m) return `nhe:${m[1]}`;
    }
    for (const re of MAU_TEP_THEO_NHOM) {
      const m = re.exec(s);
      if (m) return `nhom:${m[1]}`;
    }
  }
  for (const re of MAU_TEP_THEO_CHUONG) {
    const m = re.exec(s);
    if (m) return `chuong:${m[1]}`;
  }
  return `tep:${s}`;
}

/**
 * Đơn vị cần nạp trước khi phễu trả danh sách nhóm 4 số. Theo nhóm: thêm đơn vị nhóm và đơn vị nhẹ của từng ứng viên, và (nếu có
 * `lanCan`) đơn vị nhẹ cùng phần chung chương của các nhóm mà sổ tay ứng viên nối tới qua loại trừ / phân biệt (bảng cạnh sổ tay,
 * bảng toàn cục nhỏ trên Cửa).
 */
function donViTuUngVien(dsMa4, { theoNhom = false, lanCan = null, top = 0 } = {}) {
  const ra = new Set();
  let thuTu = 0;
  for (const m of Array.isArray(dsMa4) ? dsMa4 : []) {
    const s = String(m || '');
    if (!/^\d{4}$/.test(s)) continue;
    thuTu += 1;
    ra.add(`chuong:${s.slice(0, 2)}`);
    if (!theoNhom) continue;
    // top > 0: chỉ `top` nhóm đầu (phễu đã xếp hạng) nạp hồ sơ lớn và mở rộng sang lân cận; nhóm sau chỉ nạp đơn vị nhẹ.
    const dau = !top || thuTu <= top;
    if (dau) ra.add(`nhom:${s}`);
    ra.add(`nhe:${s}`);
    if (!dau || typeof lanCan !== 'function') continue;
    for (const b of lanCan(s) || []) {
      if (!/^\d{4}$/.test(String(b))) continue;
      ra.add(`nhe:${b}`);
      ra.add(`chuong:${String(b).slice(0, 2)}`);
    }
  }
  return [...ra];
}

const BO_NHO_TACH = new Map();
/**
 * Tách dieu-kien.jsonl và diem-mo-ho.jsonl của một chương thành lát theo nhóm 4 số (Map khoá lát → nội dung). Dòng giữ nguyên
 * chữ và thứ tự; dòng của nút không thuộc nhóm nào (chuong:<cc>, bieu:<2–3 số>) hay dòng hỏng vào lát 'chuong'.
 */
function tachDocMotLanTheoNhom(thuMucData, cc) {
  const khoa = `${path.resolve(thuMucData)}|${cc}`;
  if (BO_NHO_TACH.has(khoa)) return BO_NHO_TACH.get(khoa);
  const ra = new Map();
  for (const ten of TEP_DOC_MOT_LAN_TACH) {
    let raw = '';
    try { raw = fs.readFileSync(path.join(thuMucData, 'ho-so-ma', 'doc-mot-lan', cc, ten), 'utf8'); } catch { continue; }
    const theoLat = new Map();
    for (const dong of raw.split('\n')) {
      if (!dong.trim()) continue;
      let lat = 'chuong';
      try {
        const m = /^bieu:(\d{4})/.exec(String(JSON.parse(dong)?.nut || ''));
        if (m) lat = m[1];
      } catch { /* dòng hỏng: giữ ở lát chương, bên đọc bỏ qua như cũ */ }
      if (!theoLat.has(lat)) theoLat.set(lat, []);
      theoLat.get(lat).push(dong);
    }
    for (const [lat, ds] of theoLat) ra.set(`ho-so-ma/doc-mot-lan/${cc}/nhom/${lat}.${ten}`, `${ds.join('\n')}\n`);
  }
  BO_NHO_TACH.set(khoa, ra);
  return ra;
}

/**
 * Nguồn cho lib/kho-tep.js phục vụ lát theo nhóm từ đĩa (giả lập gói Cloudflare, để đo và để chứng minh trùng nhà). Bật dấu
 * `@theo-nhom` của ho-so-doc; khoá khác trả undefined để rơi về đĩa.
 */
function taoNguonLatNhom(thuMucData) {
  const { REL_DAU_THEO_NHOM } = require('../tri-thuc/ho-so-doc');
  return {
    co(rel) {
      if (rel === REL_DAU_THEO_NHOM) return true;
      const m = RE_LAT_NHOM.exec(String(rel || ''));
      return m ? tachDocMotLanTheoNhom(thuMucData, m[1]).has(rel) : undefined;
    },
    doc(rel) {
      const m = RE_LAT_NHOM.exec(String(rel || ''));
      if (!m) return undefined;
      const v = tachDocMotLanTheoNhom(thuMucData, m[1]).get(rel);
      return v === undefined ? null : v;
    },
  };
}

/**
 * Các tệp (khoá logic) thuộc một đơn vị, để đo byte và để đóng gói. Đơn vị chương liệt kê từ thư mục data/; theo nhóm thì chương
 * thay hai tệp hồ sơ cả chương bằng lát 'chuong' của nó, và đơn vị nhóm là các lát của nhóm đó.
 */
function tepCuaDonVi(thuMucData, donVi, { theoNhom = false } = {}) {
  const nhe = /^nhe:(\d{4})$/.exec(String(donVi || ''));
  if (nhe) {
    if (!theoNhom) return [];
    return [`so-tay/${nhe[1]}.json`, `do-thi/ban-do-4so/${nhe[1]}.json`].filter((rel) => fs.existsSync(path.join(thuMucData, rel)));
  }
  const n = /^nhom:(\d{4})$/.exec(String(donVi || ''));
  if (n) {
    if (!theoNhom) return [];
    const n4 = n[1];
    const ra = [...tachDocMotLanTheoNhom(thuMucData, n4.slice(0, 2)).keys()];
    let rg = [];
    try { rg = fs.readdirSync(path.join(thuMucData, 'ho-so', 'ranh-gioi')); } catch { rg = []; }
    for (const f of rg) if (f.startsWith(n4) && /^\d{6}\.json$/.test(f)) ra.push(`ho-so/ranh-gioi/${f}`);
    return ra.filter((rel) => donViCuaTep(rel, { theoNhom }) === donVi).sort();
  }
  const m = /^chuong:(\d{2})$/.exec(String(donVi || ''));
  if (!m) return [];
  const cc = m[1];
  const ra = [];
  const lietKe = (relDir, loc) => {
    let ds = [];
    try { ds = fs.readdirSync(path.join(thuMucData, relDir)); } catch { ds = []; }
    for (const f of ds.sort()) if (loc(f)) ra.push(`${relDir}/${f}`);
  };
  lietKe(`ho-so-ma/doc-mot-lan/${cc}`, () => true);
  lietKe(`ho-so-ma/lop-di-bang/${cc}`, () => true);
  lietKe('so-tay', (f) => new RegExp(`^${cc}\\d{2}\\.json$`).test(f));
  lietKe('do-thi/ban-do-4so', (f) => new RegExp(`^${cc}\\d{2}\\.json$`).test(f));
  lietKe('ho-so/ranh-gioi', (f) => new RegExp(`^${cc}\\d{4}\\.json$`).test(f));
  if (theoNhom) {
    const boCaChuong = new Set(TEP_DOC_MOT_LAN_TACH.map((t) => `ho-so-ma/doc-mot-lan/${cc}/${t}`));
    const latChuong = [...tachDocMotLanTheoNhom(thuMucData, cc).keys()].filter((rel) => donViCuaTep(rel) === donVi);
    return [...ra.filter((rel) => !boCaChuong.has(rel)), ...latChuong.sort()].filter((rel) => donViCuaTep(rel, { theoNhom }) === donVi);
  }
  return ra.filter((rel) => donViCuaTep(rel) === donVi);
}

/** Byte của một khoá tệp: lát theo nhóm đo trên nội dung tách, tệp khác đo trên đĩa. */
function byteCuaTep(thuMucData, rel) {
  const m = RE_LAT_NHOM.exec(rel);
  if (m) return Buffer.byteLength(tachDocMotLanTheoNhom(thuMucData, m[1]).get(rel) || '', 'utf8');
  try { return fs.statSync(path.join(thuMucData, rel)).size; } catch { return 0; }
}

const trungVi = (ds) => {
  if (!ds.length) return 0;
  const x = [...ds].sort((a, b) => a - b);
  const g = Math.floor(x.length / 2);
  return (x.length & 1) ? x[g] : (x[g - 1] + x[g]) / 2;
};
const mb = (b) => Math.round((b / 1e6) * 10) / 10;

/**
 * Bộ đếm độ phủ nạp trước cho thước đo. Mô hình: một isolate ấm chạy lần lượt mọi ca (đơn vị đã nạp giữ lại giữa các lượt và các
 * ca, như bộ nhớ đệm module ở nhà). Mỗi lần đọc theo khoá mà đơn vị chưa nạp là một lần THIẾU: trên Cửa lượt đó cần thêm một vòng
 * nạp. Byte "mỗi ca" là tổng byte các đơn vị phễu của ca đó kéo về, tức chi phí của một isolate lạnh.
 */
function taoBoDemNapTruoc({ thuMucData, theoNhom = false, lanCan = null, top = 0 }) {
  const daNap = new Set();
  let daNapCa = new Set();
  const byteDonVi = new Map();
  const byteMoiCa = [];
  const toanCuc = new Map();
  const thieuTheoLoai = {};
  const luotCoThieu = new Set();
  let soLuot = 0;
  let soCa = 0;
  let soDocTheoKhoa = 0;
  let soPhu = 0;
  let soThieu = 0;
  let soDocToanCuc = 0;
  let byteDocTheoKhoa = 0;
  let dangMoRong = false; // đang dựng bảng lân cận (bảng toàn cục): không đếm lần đọc của chính nó

  const kichThuoc = (u) => {
    if (!byteDonVi.has(u)) {
      let n = 0;
      for (const rel of tepCuaDonVi(thuMucData, u, { theoNhom })) n += byteCuaTep(thuMucData, rel);
      byteDonVi.set(u, n);
    }
    return byteDonVi.get(u);
  };
  const chotCa = () => {
    if (!soCa) return;
    let n = 0;
    for (const u of daNapCa) n += kichThuoc(u);
    byteMoiCa.push(n);
  };

  return {
    batDauCa() {
      chotCa();
      soCa += 1;
      daNapCa = new Set();
    },
    batDauLuot() {
      soLuot += 1;
    },
    napTheoUngVien(dsMa4) {
      dangMoRong = true;
      let ds;
      try { ds = donViTuUngVien(dsMa4, { theoNhom, lanCan, top }); } finally { dangMoRong = false; }
      for (const u of ds) {
        daNap.add(u);
        daNapCa.add(u);
      }
    },
    theoDoi({ rel, kieu, byte, toanCuc: laToanCuc }) {
      if (dangMoRong || (kieu !== 'doc' && kieu !== 'thieu')) return;
      const u = donViCuaTep(rel, { toanCuc: laToanCuc, theoNhom });
      if (!u) {
        soDocToanCuc += 1;
        if (!toanCuc.has(rel)) toanCuc.set(rel, byte || 0);
        return;
      }
      soDocTheoKhoa += 1;
      byteDocTheoKhoa += byte || 0;
      if (daNap.has(u)) {
        soPhu += 1;
        return;
      }
      soThieu += 1;
      const loai = String(rel).split('/').slice(0, String(rel).startsWith('ho-so') ? 2 : 1).join('/');
      thieuTheoLoai[loai] = (thieuTheoLoai[loai] || 0) + 1;
      luotCoThieu.add(soLuot);
      daNap.add(u);
      daNapCa.add(u);
    },
    thongKe() {
      const moiCa = [...byteMoiCa];
      if (soCa) {
        let n = 0;
        for (const u of daNapCa) n += kichThuoc(u);
        moiCa.push(n);
      }
      let byteNap = 0;
      const mbNapTheoLoai = {};
      for (const u of daNap) {
        const b = kichThuoc(u);
        byteNap += b;
        const loai = u.split(':')[0];
        mbNapTheoLoai[loai] = (mbNapTheoLoai[loai] || 0) + b;
      }
      for (const k of Object.keys(mbNapTheoLoai)) mbNapTheoLoai[k] = mb(mbNapTheoLoai[k]);
      let byteToanCuc = 0;
      for (const b of toanCuc.values()) byteToanCuc += b;
      return {
        theoNhom,
        top,
        soCa,
        soLuot,
        soLuotThieu: luotCoThieu.size,
        soDocTheoKhoa,
        soPhu,
        soThieu,
        thieuTheoLoai,
        soDonViNap: daNap.size,
        mbDonViNap: mb(byteNap),
        mbNapTheoLoai,
        mbDocTheoKhoa: mb(byteDocTheoKhoa),
        mbMoiCaTrungVi: mb(trungVi(moiCa)),
        mbMoiCaLonNhat: mb(moiCa.length ? Math.max(...moiCa) : 0),
        soDocToanCuc,
        soTepToanCuc: toanCuc.size,
        mbToanCuc: mb(byteToanCuc),
      };
    },
  };
}

// ── Gói tệp não cho D1 Đạo 4 (bảng d4_goi, khoá 'tep:<rel>', không đổi lược đồ) ───────────────────────────────────────────────
// Phạm vi gói: mọi tệp tám module não đọc trong lượt (lib/kho-tep.js), ở chế độ theo nhóm. Với khoá thuộc phạm vi, gói là nguồn
// duy nhất: tệp không có trong gói nghĩa là không có (trả lời ngay, không cần hỏi D1). Khoá ngoài phạm vi thì nguồn không trả lời.
const TIEN_TO_GOI_TEP = 'tep:';
const KHOA_MUC_LUC_TEP = 'tep:@muc-luc';
const TRAN_MANH_TEP = 6500;
const THU_MUC_LIET_KE_NAO = Object.freeze(['ho-so-ma/doc-mot-lan', 'luat-goc/nghia-canh', 'so-tay']);
const TEP_TOAN_CUC_NAO = Object.freeze(['luat-goc/bieu.jsonl', 'attributes.json', 'conflict-tables.json', 'wco-hs-international.csv']);
const MAU_PHAM_VI_GOI = Object.freeze([
  RE_LAT_NHOM,
  /^ho-so-ma\/doc-mot-lan\/\d{2}\/chuong\.json$/,
  /^ho-so-ma\/lop-di-bang\/\d{2}\/cau-khach\.jsonl$/,
  /^so-tay\/\d{4}\.json$/,
  /^do-thi\/ban-do-4so\/\d{4}\.json$/,
  /^ho-so\/ranh-gioi\/\d{6}\.json$/,
  /^luat-goc\/nghia-canh\/[^/]+\.jsonl$/,
]);
const trongPhamViGoi = (rel) => TEP_TOAN_CUC_NAO.includes(rel) || MAU_PHAM_VI_GOI.some((re) => re.test(String(rel || '')));

/** Chia chuỗi thành mảnh <= `tran` byte UTF-8, không cắt giữa một ký tự. */
function chiaManhUtf8(text, tran = TRAN_MANH_TEP) {
  const buf = Buffer.from(String(text), 'utf8');
  if (!buf.length) return [''];
  const ra = [];
  let dau = 0;
  while (dau < buf.length) {
    let cuoi = Math.min(dau + tran, buf.length);
    while (cuoi < buf.length && cuoi > dau && (buf[cuoi] & 0xc0) === 0x80) cuoi -= 1;
    ra.push(buf.subarray(dau, cuoi).toString('utf8'));
    dau = cuoi;
  }
  return ra;
}

/**
 * Đóng gói tệp não từ data/: lát theo nhóm của hồ sơ đọc một lần (mọi chương), chuong.json, lớp đi bảng, sổ tay, bản đồ 4 số,
 * ranh giới, nghĩa cạnh và bảng toàn cục; kèm mục lục (danh sách khoá và danh sách các thư mục não liệt kê). Trả
 * { tep: Map(rel → nội dung), mucLuc, dong: [{ khoa, phan, soPhan, noiDung }] (dòng d4_goi), thongKe }.
 */
function dongGoiTepNao(thuMucData) {
  const goc = path.resolve(thuMucData);
  const tep = new Map();
  const doc = (rel) => {
    try { tep.set(rel, fs.readFileSync(path.join(goc, rel), 'utf8')); } catch { /* không có thì thôi: mục lục ghi đúng điều đó */ }
  };
  const ls = (rel) => { try { return fs.readdirSync(path.join(goc, rel)); } catch { return []; } };
  for (const cc of ls('ho-so-ma/doc-mot-lan').filter((f) => /^\d{2}$/.test(f)).sort()) {
    for (const [rel, noiDung] of tachDocMotLanTheoNhom(goc, cc)) tep.set(rel, noiDung);
    doc(`ho-so-ma/doc-mot-lan/${cc}/chuong.json`);
  }
  for (const cc of ls('ho-so-ma/lop-di-bang').filter((f) => /^\d{2}$/.test(f)).sort()) doc(`ho-so-ma/lop-di-bang/${cc}/cau-khach.jsonl`);
  for (const f of ls('so-tay').filter((x) => /^\d{4}\.json$/.test(x)).sort()) doc(`so-tay/${f}`);
  for (const f of ls('do-thi/ban-do-4so').filter((x) => /^\d{4}\.json$/.test(x)).sort()) doc(`do-thi/ban-do-4so/${f}`);
  for (const f of ls('ho-so/ranh-gioi').filter((x) => /^\d{6}\.json$/.test(x)).sort()) doc(`ho-so/ranh-gioi/${f}`);
  for (const f of ls('luat-goc/nghia-canh').filter((x) => x.endsWith('.jsonl')).sort()) doc(`luat-goc/nghia-canh/${f}`);
  for (const rel of TEP_TOAN_CUC_NAO) doc(rel);
  const lietKe = {};
  for (const rel of THU_MUC_LIET_KE_NAO) {
    try { lietKe[rel] = fs.readdirSync(path.join(goc, rel)); } catch { /* thư mục không có: không ghi, nguồn trả "không có" */ }
  }
  const dsRel = [...tep.keys()].sort();
  const mucLuc = { khuon: 'tep-nao@1', theoNhom: true, tep: dsRel, lietKe };
  const dong = [];
  const themDong = (khoa, noiDung) => {
    const manh = chiaManhUtf8(noiDung);
    manh.forEach((m, i) => dong.push({ khoa, phan: i, soPhan: manh.length, noiDung: m }));
  };
  themDong(KHOA_MUC_LUC_TEP, JSON.stringify(mucLuc));
  let byte = 0;
  for (const rel of dsRel) {
    const noiDung = tep.get(rel);
    byte += Buffer.byteLength(noiDung, 'utf8');
    themDong(`${TIEN_TO_GOI_TEP}${rel}`, noiDung);
  }
  return { tep, mucLuc, dong, thongKe: { soTep: dsRel.length, soDong: dong.length, mb: mb(byte) } };
}

/**
 * Nguồn cho lib/kho-tep.js đọc từ gói tệp não. `layNoiDung(rel)` trả nội dung đã có trong tay (đồng bộ) hoặc undefined khi chưa
 * nạp. Khoá thuộc phạm vi gói: có trong mục lục thì trả nội dung (chưa nạp thì báo `khiThieu('chuaNap')` và để rơi về đĩa nếu
 * có), không có thì "không có". Khoá ngoài phạm vi: báo `khiThieu('ngoaiGoi')` và để rơi về đĩa. Bật luôn chế độ theo nhóm.
 */
function taoNguonTuGoiTepNao({ mucLuc, layNoiDung, khiThieu = null }) {
  const { REL_DAU_THEO_NHOM } = require('../tri-thuc/ho-so-doc');
  const coTrongGoi = new Set(mucLuc.tep || []);
  const lietKeGoi = mucLuc.lietKe || {};
  const bao = (kieu, rel) => { if (typeof khiThieu === 'function') khiThieu(kieu, rel); };
  const laThuMucGoi = (rel) => Object.prototype.hasOwnProperty.call(lietKeGoi, rel);
  return {
    co(rel) {
      if (rel === REL_DAU_THEO_NHOM || coTrongGoi.has(rel) || laThuMucGoi(rel)) return true;
      if (trongPhamViGoi(rel) || THU_MUC_LIET_KE_NAO.includes(rel)) return false;
      bao('ngoaiGoi', rel);
      return undefined;
    },
    doc(rel) {
      if (coTrongGoi.has(rel)) {
        const v = layNoiDung(rel);
        if (v === undefined) bao('chuaNap', rel);
        return v;
      }
      if (trongPhamViGoi(rel)) return null;
      bao('ngoaiGoi', rel);
      return undefined;
    },
    lietKe(rel) {
      if (laThuMucGoi(rel)) return [...lietKeGoi[rel]];
      if (THU_MUC_LIET_KE_NAO.includes(rel)) return null;
      bao('ngoaiGoi', rel);
      return undefined;
    },
  };
}

/**
 * Kho tệp não phía Cửa: đọc mục lục và nạp trước tệp từ Đạo 4 (`docKhoa(dsKhoa)` async trả [{ khoa, noiDung }], vd gọi Worker
 * /goi), giữ trong bộ nhớ isolate; `nguon` cắm vào lib/kho-tep.js. `napTruoc(dsRel)` chỉ hỏi những tệp có trong mục lục mà chưa
 * nạp. Thống kê đếm lần gọi, số tệp, byte và lần đọc tệp chưa nạp.
 */
function taoKhoTepTuDao4({ docKhoa, khiThieu = null }) {
  const daNap = new Map();
  const thongKe = { soLanGoi: 0, soTepNap: 0, byteNap: 0, soChuaNap: 0, soNgoaiGoi: 0 };
  let mucLuc = null;
  let nguon = null;
  const ghiThieu = (kieu, rel) => {
    if (kieu === 'chuaNap') thongKe.soChuaNap += 1;
    if (kieu === 'ngoaiGoi') thongKe.soNgoaiGoi += 1;
    if (typeof khiThieu === 'function') khiThieu(kieu, rel);
  };
  async function napMucLuc() {
    if (mucLuc) return mucLuc;
    thongKe.soLanGoi += 1;
    const ds = (await docKhoa([KHOA_MUC_LUC_TEP])) || [];
    const dong = ds.find((x) => x && x.khoa === KHOA_MUC_LUC_TEP);
    if (!dong) throw new Error('Đạo 4 thiếu mục lục tệp não (tep:@muc-luc)');
    mucLuc = JSON.parse(dong.noiDung);
    nguon = taoNguonTuGoiTepNao({ mucLuc, layNoiDung: (rel) => daNap.get(rel), khiThieu: ghiThieu });
    return mucLuc;
  }
  async function napTruoc(dsRel = []) {
    await napMucLuc();
    const coTrongGoi = new Set(mucLuc.tep);
    const can = [...new Set(dsRel)].filter((rel) => coTrongGoi.has(rel) && !daNap.has(rel));
    if (!can.length) return 0;
    thongKe.soLanGoi += 1;
    const ds = (await docKhoa(can.map((rel) => `${TIEN_TO_GOI_TEP}${rel}`))) || [];
    for (const x of ds) {
      if (!x || typeof x.khoa !== 'string' || !x.khoa.startsWith(TIEN_TO_GOI_TEP)) continue;
      const rel = x.khoa.slice(TIEN_TO_GOI_TEP.length);
      if (daNap.has(rel)) continue;
      daNap.set(rel, String(x.noiDung));
      thongKe.soTepNap += 1;
      thongKe.byteNap += Buffer.byteLength(String(x.noiDung), 'utf8');
    }
    return can.length;
  }
  return { napMucLuc, napTruoc, layNguon: () => nguon, layMucLuc: () => mucLuc, thongKe };
}

/** Các khoá tệp trong mục lục thuộc một đơn vị nạp (theo nhóm), để Cửa nạp trước theo đơn vị của ứng viên phễu. */
function relCuaDonViTrongMucLuc(mucLuc, donVi) {
  return (mucLuc.tep || []).filter((rel) => donViCuaTep(rel, { theoNhom: true }) === donVi);
}

module.exports = {
  TIEN_TO_GOI_TEP, KHOA_MUC_LUC_TEP, THU_MUC_LIET_KE_NAO, TEP_TOAN_CUC_NAO, trongPhamViGoi, chiaManhUtf8, dongGoiTepNao,
  taoNguonTuGoiTepNao, taoKhoTepTuDao4, relCuaDonViTrongMucLuc,
  MAU_TEP_THEO_CHUONG, RE_LAT_NHOM, donViCuaTep, donViTuUngVien, tachDocMotLanTheoNhom, taoNguonLatNhom, tepCuaDonVi, byteCuaTep,
  taoBoDemNapTruoc,
};
