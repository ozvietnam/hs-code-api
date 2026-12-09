// cloudflare/5-dao/dao-worker.mjs — Worker ban sao cho tung Dao (tk1..tk10) doc truc tiep tu Cloudflare D1.
// Thuan Web Standard ES Module: 0 thu vien ngoai, 0 fs, 0 lo khoa bi mat.

const encoder = new TextEncoder();
const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const CO_LO_SQL_TOI_DA = 80; // Gioi han an toan duoi tran 100 bind params cua Cloudflare D1

const TU_DUNG_CHI_MUC = new Set([
  'bang', 'dung', 'cho', 'trong', 'de', 'cua', 'va', 'hoac', 'cac', 'loai',
  'nhung', 'co', 'khong', 'voi', 'tu', 'den', 'tren', 'duoi', 'lam', 'khi',
  'nhu', 'mot', 'cong', 'suat', 'kich', 'thuoc', 'nhom', 'chuong', 'phan',
  'khac', 'gan', 'for', 'and', 'with', 'the', 'other', 'of', 'in', 'to',
]);

function phanHoiJson(duLieu, { status = 200, headers = {} } = {}) {
  const h = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'private, no-store',
    vary: 'Authorization, Origin',
    ...headers,
  });
  return new Response(JSON.stringify(duLieu), { status, headers: h });
}

async function soSanhHangThoiGian(a, b) {
  const sA = String(a ?? '');
  const sB = String(b ?? '');
  if (!sA || !sB) return false;
  const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(sA)),
    crypto.subtle.sign('HMAC', key, encoder.encode(sB)),
  ]);
  const arrA = new Uint8Array(sigA);
  const arrB = new Uint8Array(sigB);
  let diff = arrA.length ^ arrB.length;
  for (let i = 0; i < arrA.length; i += 1) {
    diff |= arrA[i] ^ arrB[i];
  }
  return diff === 0;
}

async function xacThucDao(request, env) {
  const expected = String(env?.DAO_BEARER_TOKEN || '').trim();
  if (!expected) {
    return String(env?.DAO_CHO_PHEP_KHONG_KHOA || '') === '1';
  }
  const auth = String(request.headers.get('authorization') || '');
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!m) return false;
  return soSanhHangThoiGian(m[1].trim(), expected);
}

function boDauTiengViet(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'));
}

function chuanLatin(s) {
  return boDauTiengViet(String(s ?? '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tachTuChiMuc(s) {
  const sach = boDauTiengViet(String(s ?? '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ')
    .trim();
  if (!sach) return [];
  const raw = sach.split(/\s+/).filter((t) => t.length >= 2 && !TU_DUNG_CHI_MUC.has(t));
  const out = [];
  const seen = new Set();
  const them = (t) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  for (let i = 0; i < raw.length; i += 1) {
    const tu = raw[i];
    if (RE_CJK.test(tu)) {
      them(tu);
      for (let j = 0; j < tu.length - 1; j += 1) them(tu.slice(j, j + 2));
      continue;
    }
    them(tu);
    if (i + 1 < raw.length && !RE_CJK.test(raw[i + 1])) {
      them(`${tu} ${raw[i + 1]}`);
    }
  }
  return out;
}

function rutTapKhoaNeoTuVanBan(vanBan) {
  const goc = String(vanBan ?? '').normalize('NFC').trim();
  const tap = new Set();
  if (!goc) return [];
  const latin = chuanLatin(goc);
  if (latin) {
    for (const tk of latin.split(/\s+/).filter(Boolean)) {
      tap.add(`la:${tk}`);
    }
  }
  if (RE_CJK.test(goc)) {
    const hanSach = goc.replace(/\s+/g, '');
    for (let i = 0; i < hanSach.length; i += 1) {
      if (!RE_CJK.test(hanSach[i])) continue;
      tap.add(`zh:${hanSach[i]}`);
      if (i + 1 < hanSach.length && RE_CJK.test(hanSach[i + 1])) {
        tap.add(`zh:${hanSach.slice(i, i + 2)}`);
      }
    }
  }
  return [...tap];
}

function khopCumTrongCau(vanBanBoKhoangTrang, vanBanLatinCoVien, cum) {
  const s = String(cum ?? '').normalize('NFC').trim();
  if (!s) return 0;
  if (RE_CJK.test(s)) {
    const sSach = s.replace(/\s+/g, '');
    return sSach && vanBanBoKhoangTrang.includes(sSach) ? sSach.length : 0;
  }
  const cumLa = chuanLatin(s);
  if (!cumLa) return 0;
  return vanBanLatinCoVien.includes(` ${cumLa} `) ? cumLa.length : 0;
}

function doDaiKhopTotNhat(vanBanBoKhoangTrang, vanBanLatinCoVien, dsCum) {
  let totNhat = 0;
  for (const cum of dsCum || []) {
    const d = khopCumTrongCau(vanBanBoKhoangTrang, vanBanLatinCoVien, cum);
    if (d > totNhat) totNhat = d;
  }
  return totNhat;
}

function biLoaiTru(vanBanBoKhoangTrang, vanBanLatinCoVien, cumLoaiTru) {
  for (const cum of cumLoaiTru || []) {
    if (khopCumTrongCau(vanBanBoKhoangTrang, vanBanLatinCoVien, cum) > 0) return true;
  }
  return false;
}

function lamSachTruyVanCuaACoBan(tenSach) {
  if (!tenSach || RE_CJK.test(tenSach)) return null;
  let s = tenSach.toLowerCase();
  s = s.replace(/\b(?:dc|ac)?\s*\d+(?:[.,]\d+)?\s*(?:v|vac|vdc|w|kw|mw|hz|khz|a|ma|bar|mpa|kpa|rpm|mm|cm|dm|m|kg|g|ml|l|ip\d+)\b/giu, ' ');
  s = s.replace(/\s+(?:làm\s+)?bằng\s+(?:nhựa|plastic|thép(?:\s+không\s+gỉ)?|inox|nhôm|đồng|sắt|hợp\s+kim|cao\s+su|silicone|thủy\s+tinh|gỗ|giấy|vải)\b.*$/iu, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.length >= 3 ? s : tenSach.toLowerCase();
}

function docJsonAnToan(s, macDinh) {
  try {
    return JSON.parse(String(s ?? ''));
  } catch {
    return macDinh;
  }
}

async function truyVanTheoDanhSachKhoa(db, truocIn, sauIn, dsKhoa, coLo = CO_LO_SQL_TOI_DA) {
  const duyNhat = [...new Set((dsKhoa || []).map((x) => String(x || '')).filter(Boolean))];
  if (!duyNhat.length) return [];
  const ketQua = [];
  for (let i = 0; i < duyNhat.length; i += coLo) {
    const khuc = duyNhat.slice(i, i + coLo);
    const hoiCham = khuc.map(() => '?').join(', ');
    const sql = `${truocIn} (${hoiCham}) ${sauIn}`;
    const res = await db.prepare(sql).bind(...khuc).all();
    if (Array.isArray(res?.results)) ketQua.push(...res.results);
  }
  return ketQua;
}

async function docMetaD1(db) {
  if (!db) return {};
  try {
    const res = await db.prepare('SELECT khoa, gia_tri FROM meta_pack').all();
    const out = {};
    for (const r of res?.results || []) {
      if (r?.khoa) out[r.khoa] = r.gia_tri;
    }
    return out;
  } catch {
    return {};
  }
}

async function xuLyBuoc0(db, body) {
  const tenSach = String(body?.ten ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (tenSach.length < 2) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu mo ta ten hang >= 2 ky tu' } };
  }
  const tapKhoaNeo = rutTapKhoaNeoTuVanBan(tenSach);
  const neoRows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, muc_ids_json FROM d1_neo_cum WHERE khoa IN', '', tapKhoaNeo);
  const mucIdSet = new Set();
  for (const r of neoRows) {
    for (const id of docJsonAnToan(r.muc_ids_json, [])) {
      if (id) mucIdSet.add(id);
    }
  }

  const mucRows = await truyVanTheoDanhSachKhoa(db, 'SELECT id, nguon, du_lieu_json FROM d1_muc_tra WHERE id IN', '', [...mucIdSet]);
  const vanBanBoKhoangTrang = tenSach.replace(/\s+/g, '');
  const vanBanLatin = chuanLatin(tenSach);
  const vanBanLatinCoVien = vanBanLatin ? ` ${vanBanLatin} ` : ' ';

  let cuaTatTotNhat = null;
  let buoc0TotNhat = null;
  let cumZhTotNhat = null;
  const ungVien = [];
  const daThemUv = new Set();

  for (const r of mucRows) {
    const dl = docJsonAnToan(r.du_lieu_json, {});
    const doDai = doDaiKhopTotNhat(vanBanBoKhoangTrang, vanBanLatinCoVien, dl.cumKhop);
    if (doDai <= 0) continue;
    if (biLoaiTru(vanBanBoKhoangTrang, vanBanLatinCoVien, dl.cumLoaiTru)) continue;

    if (r.nguon === 'cua_tat' && dl.maHs) {
      if (!cuaTatTotNhat || doDai > cuaTatTotNhat.doDai) {
        cuaTatTotNhat = { doDai, maHs: dl.maHs, id: r.id };
      }
    } else if (r.nguon === 'buoc0_tu_dien') {
      if (!buoc0TotNhat || doDai > buoc0TotNhat.doDai) {
        buoc0TotNhat = { doDai, dl };
      }
    } else if (r.nguon === 'cum_zh_s1') {
      if (!cumZhTotNhat || doDai > cumZhTotNhat.doDai) {
        cumZhTotNhat = { doDai, dl };
      }
    } else if (r.nguon === 'thuong_mai') {
      for (const ma4 of dl.dsMa4 || []) {
        const k = `${ma4}:K_THUONG_MAI`;
        if (!daThemUv.has(k)) {
          daThemUv.add(k);
          ungVien.push({ ma4, kenh: 'K_THUONG_MAI', diem: 5 });
        }
      }
    } else if (r.nguon === 'de_nham') {
      for (const ma4 of dl.dsMa4 || []) {
        const k = `${ma4}:K_DE_NHAM`;
        if (!daThemUv.has(k)) {
          daThemUv.add(k);
          ungVien.push({ ma4, kenh: 'K_DE_NHAM', diem: 4 });
        }
      }
    }
  }

  if (cuaTatTotNhat) {
    return {
      status: 200,
      duLieu: { ok: true, cuaTatTrung: true, maHs: cuaTatTotNhat.maHs, ungVien: [] },
    };
  }

  const cauTruyVanCuaA = buoc0TotNhat?.dl?.cauTruyVanCuaA
    || cumZhTotNhat?.dl?.cauTruyVanCuaA
    || lamSachTruyVanCuaACoBan(tenSach);

  return {
    status: 200,
    duLieu: {
      ok: true,
      cuaTatTrung: false,
      cauTruyVanCuaA,
      ungVien,
    },
  };
}

async function xuLyChiMuc(db, body) {
  const queries = Array.isArray(body?.dsTruyVan) ? body.dsTruyVan : [body?.dsTruyVan];
  const tanSuat = new Map();
  for (const rawQ of queries) {
    for (const tk of tachTuChiMuc(rawQ)) {
      tanSuat.set(tk, (tanSuat.get(tk) || 0) + 1);
    }
  }
  const rows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, muc_json FROM d2_chi_muc WHERE khoa IN', '', [...tanSuat.keys()]);
  const tongDiem = new Map();
  for (const r of rows) {
    const heSo = tanSuat.get(r.khoa) || 1;
    const dsMuc = docJsonAnToan(r.muc_json, []);
    for (const hit of dsMuc) {
      const ma4 = Array.isArray(hit) ? hit[0] : hit?.ma4;
      const kenh = Array.isArray(hit) ? hit[1] : hit?.kenh;
      const w = Number(Array.isArray(hit) ? hit[2] : hit?.w) || 0;
      if (!ma4 || !kenh) continue;
      const key = `${ma4}\u0000${kenh}`;
      tongDiem.set(key, (tongDiem.get(key) || 0) + w * heSo);
    }
  }
  const ungVien = [...tongDiem.entries()]
    .map(([k, diem]) => {
      const [ma4, kenh] = k.split('\u0000');
      return { ma4, kenh, diem };
    })
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));
  return { status: 200, duLieu: { ok: true, ungVien } };
}

async function xuLyDoThi(db, body) {
  const queries = Array.isArray(body?.dsTruyVan) ? body.dsTruyVan : [body?.dsTruyVan];
  const tanSuat = new Map();
  for (const q of queries) {
    for (const tk of tachTuChiMuc(q)) {
      tanSuat.set(tk, (tanSuat.get(tk) || 0) + 1);
    }
  }
  const rows = await truyVanTheoDanhSachKhoa(db, 'SELECT khoa, cau_json, loai_sang_json FROM d3_chi_muc WHERE khoa IN', '', [...tanSuat.keys()]);
  const diemCau = new Map();
  for (const r of rows) {
    const heSo = tanSuat.get(r.khoa) || 1;
    for (const c of docJsonAnToan(r.cau_json, [])) {
      const ma4 = Array.isArray(c) ? c[0] : c?.ma4;
      const w = Number(Array.isArray(c) ? c[1] : c?.w) || 0;
      if (!ma4) continue;
      diemCau.set(ma4, (diemCau.get(ma4) || 0) + w * heSo);
    }
  }
  const dsCau = [...diemCau.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_CAU_LUAT', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));

  const hatGiong = new Set(dsCau.slice(0, 8).map((x) => x.ma4));
  const loaiTruDiem = new Map();
  for (const r of rows) {
    for (const e of docJsonAnToan(r.loai_sang_json, [])) {
      const [gocMa4, dichMa4, w] = e || [];
      if (!dichMa4) continue;
      if (gocMa4 && !hatGiong.has(gocMa4)) continue;
      loaiTruDiem.set(dichMa4, (loaiTruDiem.get(dichMa4) || 0) + (Number(w) || 0));
    }
  }
  const dsLoaiTru = [...loaiTruDiem.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_LOAI_TRU_DO_THI', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));

  return { status: 200, duLieu: { ok: true, ungVien: [...dsCau, ...dsLoaiTru] } };
}

async function xuLyGoi(db, body) {
  const dsKhoa = [];
  if (Array.isArray(body?.khoa)) {
    for (const k of body.khoa) {
      if (typeof k === 'string' && k.trim()) dsKhoa.push(k.trim());
    }
  } else if (typeof body?.khoa === 'string' && body.khoa.trim()) {
    dsKhoa.push(body.khoa.trim());
  }
  for (const n4 of body?.dsNhom4 || []) {
    const s = String(n4 ?? '').trim();
    if (/^\d{4}$/.test(s)) dsKhoa.push(`bieu:${s}`);
  }
  const dsDuyNhat = [...new Set(dsKhoa)];
  if (!dsDuyNhat.length) {
    return { status: 200, duLieu: { ok: true, goiLuat: [] } };
  }
  const rows = await truyVanTheoDanhSachKhoa(
    db,
    'SELECT khoa, phan, noi_dung FROM d4_goi WHERE khoa IN',
    'ORDER BY khoa ASC, phan ASC',
    dsDuyNhat,
  );
  const ghep = new Map();
  for (const r of rows) {
    if (!ghep.has(r.khoa)) ghep.set(r.khoa, []);
    ghep.get(r.khoa).push(String(r.noi_dung || ''));
  }
  const goiLuat = [];
  for (const k of dsDuyNhat) {
    const manh = ghep.get(k);
    if (manh) goiLuat.push({ khoa: k, noiDung: manh.join('') });
  }
  return { status: 200, duLieu: { ok: true, goiLuat } };
}

async function xuLyGoiNhom(db, body) {
  const n4 = String(body?.n4 ?? '').replace(/\D/g, '').slice(0, 4);
  if (!/^\d{4}$/.test(n4)) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu ma nhom 4 so hop le (n4)' } };
  }
  const row = await db.prepare('SELECT n4, so_cau, lien_quan_json FROM d4_goi_nhom WHERE n4 = ?').bind(n4).first();
  if (!row) {
    return { status: 200, duLieu: { ok: true, n4, soCau: 0, lienQuan: [] } };
  }
  return {
    status: 200,
    duLieu: {
      ok: true,
      n4: row.n4,
      soCau: Number(row.so_cau) || 0,
      lienQuan: docJsonAnToan(row.lien_quan_json, []),
    },
  };
}

async function xuLyThue(db, body) {
  const maHs = String(body?.maHs ?? '').replace(/\D/g, '');
  if (!maHs) {
    return { status: 400, duLieu: { ok: false, loi: 'Thieu maHs' } };
  }
  const row = await db.prepare('SELECT hs_code, du_lieu_json FROM d5_thue WHERE hs_code = ?').bind(maHs).first();
  return {
    status: 200,
    duLieu: {
      ok: true,
      thue: row ? docJsonAnToan(row.du_lieu_json, null) : null,
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const db = env?.DB;

    if (request.method === 'GET' && pathname === '/suc-khoe') {
      const meta = await docMetaD1(db);
      return phanHoiJson({
        ok: Boolean(db),
        dichVu: 'oz-hs-dao',
        daoId: String(env?.DAO_ID || meta.daoId || 'chua-dat'),
        taiKhoan: String(env?.TAI_KHOAN || 'chua-dat'),
        banDuLieu: String(env?.BAN_DU_LIEU || meta.bundleSha || 'chua-nap'),
        bundleSha: meta.bundleSha || null,
        ngayVn: meta.ngayVn || null,
      });
    }

    if (request.method !== 'POST') {
      return phanHoiJson({ ok: false, loi: 'Phuong thuc khong ho tro' }, { status: 405 });
    }

    if (!(await xacThucDao(request, env))) {
      return phanHoiJson({ ok: false, loi: 'Thieu hoac sai DAO_BEARER_TOKEN' }, { status: 401 });
    }

    if (!db || typeof db.prepare !== 'function') {
      return phanHoiJson({ ok: false, loi: 'Thieu rang buoc D1 (env.DB)' }, { status: 503 });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return phanHoiJson({ ok: false, loi: 'Than JSON khong hop le' }, { status: 400 });
    }

    let ketQua;
    if (pathname === '/buoc0') ketQua = await xuLyBuoc0(db, body);
    else if (pathname === '/chi-muc') ketQua = await xuLyChiMuc(db, body);
    else if (pathname === '/do-thi') ketQua = await xuLyDoThi(db, body);
    else if (pathname === '/goi') ketQua = await xuLyGoi(db, body);
    else if (pathname === '/goi-nhom') ketQua = await xuLyGoiNhom(db, body);
    else if (pathname === '/thue') ketQua = await xuLyThue(db, body);
    else ketQua = { status: 404, duLieu: { ok: false, loi: `Duong dan khong ton tai: ${pathname}` } };

    return phanHoiJson(ketQua.duLieu, { status: ketQua.status });
  },
};
