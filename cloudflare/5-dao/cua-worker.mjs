// cloudflare/5-dao/cua-worker.mjs — Worker Cua Tong oz-hs-cua (ES Module, khong thu vien ngoai).
// Dieu phoi 5 dao (10 tai khoan chia 5 cap du phong) sau lop bao ve Bearer + Cache-Control an toan.

const encoder = new TextEncoder();

export const SO_DO_5_DAO = Object.freeze({
  dao_1_buoc0: ['tk1', 'tk2'],
  dao_2_chi_muc: ['tk3', 'tk4'],
  dao_3_do_thi: ['tk5', 'tk6'],
  dao_4_goi_bac: ['tk7', 'tk8'],
  dao_5_thue_chinh_sach: ['tk9', 'tk10'],
});

function phanHoiJson(duLieu, { status = 200, cacheControl = 'private, no-store', headers = {} } = {}) {
  const chuanCache = status >= 400 ? 'private, no-store' : cacheControl;
  const h = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': chuanCache,
    vary: 'Authorization, Origin',
    ...headers,
  });
  if (status >= 400) {
    h.delete('cache-tag');
    h.delete('etag');
  }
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

async function xacThucBearer(request, env) {
  const expected = String(env?.CUA_BEARER_TOKEN || '').trim();
  if (!expected) return false;
  const auth = String(request.headers.get('authorization') || '');
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!m) return false;
  return soSanhHangThoiGian(m[1].trim(), expected);
}

async function bamHex(s) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(String(s ?? '')));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function chonBanSao(capTaiKhoan, khoa) {
  const hex = (await bamHex(khoa)).slice(0, 8);
  const n = Number.parseInt(hex, 16);
  const idx = n - Math.floor(n / capTaiKhoan.length) * capTaiKhoan.length;
  return capTaiKhoan[idx];
}

async function goiDaoVoiDuPhong({ daoId, capTaiKhoan, khoaBam, pathDuong, body, goiBanSao }) {
  const chinh = await chonBanSao(capTaiKhoan, khoaBam);
  const duPhong = capTaiKhoan.find((t) => t !== chinh) || null;
  const ds = duPhong ? [chinh, duPhong] : [chinh];
  let chuyenBan = 0;

  for (let i = 0; i < ds.length; i += 1) {
    const tk = ds[i];
    try {
      const kq = await goiBanSao(daoId, tk, pathDuong, body);
      return { ok: true, daoId, tk, chuyenBan, kq };
    } catch (err) {
      if (i + 1 < ds.length) {
        chuyenBan += 1;
      } else {
        return { ok: false, daoId, tk, chuyenBan, loi: err?.message || 'loi-ban-sao' };
      }
    }
  }
  return { ok: false, daoId, tk: null, chuyenBan, loi: 'khong-co-ban-sao' };
}

function docBanDoUrlTaiKhoan(env) {
  if (!env?.URL_10_TAI_KHOAN_JSON) return {};
  try {
    const parsed = JSON.parse(String(env.URL_10_TAI_KHOAN_JSON));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function macDinhGoiBanSao(env) {
  const banDoUrl = docBanDoUrlTaiKhoan(env);
  const tokenDao = String(env?.DAO_BEARER_TOKEN || '').trim();
  const taoHeaders = () => {
    const h = { 'content-type': 'application/json' };
    if (tokenDao) h.authorization = `Bearer ${tokenDao}`;
    return h;
  };
  const fetcher = typeof env?.__FETCH === 'function' ? env.__FETCH : fetch;

  return async (daoId, tk, pathDuong, body) => {
    const headers = taoHeaders();
    const bodyStr = JSON.stringify(body);

    const binding = env?.[tk] || env?.[`DAO_${tk.toUpperCase()}`];
    if (binding && typeof binding.fetch === 'function') {
      const res = await binding.fetch(new Request(`https://dao.internal${pathDuong}`, {
        method: 'POST',
        headers,
        body: bodyStr,
      }));
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      return res.json();
    }

    const rawUrl = env?.[`URL_${tk.toUpperCase()}`] || banDoUrl[tk];
    if (rawUrl) {
      const target = new URL(pathDuong, String(rawUrl));
      if (target.protocol !== 'https:') {
        throw new Error(`URL dao khong an toan (${tk}): bat buoc https`);
      }
      const res = await fetcher(target.toString(), {
        method: 'POST',
        headers,
        body: bodyStr,
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      return res.json();
    }

    throw new Error(`Thieu service binding hoac URL HTTPS cho ${daoId}:${tk}`);
  };
}

function taoDanhSachTruyVan5Dao(tenSach, cauTruyVanCuaA) {
  const ds = [];
  const them = (s) => {
    const clean = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !ds.includes(clean)) ds.push(clean);
  };
  them(tenSach);
  them(cauTruyVanCuaA);
  const manhDau = String(tenSach ?? '').split(/\s*[/|;\n]+\s*/)[0];
  if (manhDau) them(manhDau);
  return ds;
}

function hopNhatUngVien({ r1, r2, r3, gioiHan = 18 }) {
  const trongSo = {
    K_THUONG_MAI: 30,
    K_THUC_THE: 26,
    K_DE_NHAM: 24,
    K_BIEU_THUE: 22,
    K_TIEN_LE: 18,
    K_CAU_LUAT: 16,
    K_LOAI_TRU_DO_THI: 16,
    K_LIEN_TUONG: 14,
  };
  const map = new Map();
  const nap = (arr) => {
    for (let i = 0; i < (arr || []).length; i += 1) {
      const x = arr[i];
      if (!/^\d{4}$/.test(x?.ma4 || '') || x.ma4.startsWith('98')) continue;
      const hang = Number.isFinite(x?.hang) && x.hang >= 1 ? x.hang : (i + 1);
      if (!map.has(x.ma4)) {
        map.set(x.ma4, {
          ma4: x.ma4,
          kenh: [],
          hangTheoKenh: new Map(),
          hang,
          coHatGiongChinh: false,
        });
      }
      const m = map.get(x.ma4);
      if (x.kenh) {
        const cu = m.hangTheoKenh.get(x.kenh);
        if (cu == null || hang < cu) m.hangTheoKenh.set(x.kenh, hang);
        if (!m.kenh.includes(x.kenh)) m.kenh.push(x.kenh);
        if ((x.kenh === 'K_THUONG_MAI' || x.kenh === 'K_THUC_THE') && hang <= 3) m.coHatGiongChinh = true;
        if (x.kenh === 'K_DE_NHAM' && hang <= 2) m.coHatGiongChinh = true;
      }
      if (hang < m.hang) m.hang = hang;
    }
  };
  nap(r1?.ungVien);
  nap(r2?.ungVien);
  nap(r3?.ungVien);
  return [...map.values()]
    .map((m) => {
      let diemKenh = 0;
      for (const [kenh, hang] of m.hangTheoKenh.entries()) {
        diemKenh += (trongSo[kenh] || 12) / (hang + 0.5);
      }
      const chiLoaiTru = m.kenh.length === 1 && m.kenh[0] === 'K_LOAI_TRU_DO_THI';
      const daDang = chiLoaiTru ? 2 : m.kenh.length * 14;
      const thuHang = chiLoaiTru ? 2 : 18 / (m.hang + 0.5);
      const hatGiong = m.coHatGiongChinh ? 12 : 0;
      const diem = Math.round((diemKenh + daDang + thuHang + hatGiong) * 100) / 100;
      return { ma4: m.ma4, kenh: m.kenh, diem, hang: m.hang };
    })
    .sort((a, b) => (b.diem - a.diem) || (a.hang - b.hang) || a.ma4.localeCompare(b.ma4))
    .slice(0, gioiHan);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method === 'GET' && pathname === '/suc-khoe') {
      return phanHoiJson({
        ok: true,
        dichVu: 'oz-hs-cua',
        banDuLieu: String(env?.BAN_DU_LIEU || 'cf-5-dao@v1'),
        tamDungPheu: String(env?.TAM_DUNG_PHEU ?? '1') === '1',
        namDao: SO_DO_5_DAO,
      });
    }

    if (request.method !== 'POST') {
      return phanHoiJson({ ok: false, loi: 'Phuong thuc khong ho tro' }, { status: 405 });
    }

    const daXacThuc = await xacThucBearer(request, env);
    if (!daXacThuc) {
      return phanHoiJson({ ok: false, loi: 'Thieu hoac sai Bearer token' }, { status: 401 });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return phanHoiJson({ ok: false, loi: 'Than JSON khong hop le' }, { status: 400 });
    }

    const banDuLieu = String(env?.BAN_DU_LIEU || 'cf-5-dao@v1');
    const goiBanSao = typeof env?.__GOI_BAN_SAO === 'function' ? env.__GOI_BAN_SAO : macDinhGoiBanSao(env);

    if (pathname === '/pheu' && String(env?.TAM_DUNG_PHEU ?? '1') === '1') {
      return phanHoiJson({
        ok: false,
        loi: 'Duong /pheu tam dung theo BAN-GIAO 09/12; dung /tra 5 dao hoac bat TAM_DUNG_PHEU=0 sau khi nap chi muc moi.',
      }, { status: 410 });
    }

    if (pathname === '/goi-nhom') {
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_4_goi_bac',
        capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
        khoaBam: `${banDuLieu}:goi-nhom:${body?.n4 || ''}`,
        pathDuong: '/goi-nhom',
        body,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/goi') {
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_4_goi_bac',
        capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
        khoaBam: `${banDuLieu}:goi:${JSON.stringify(body?.khoa || [])}`,
        pathDuong: '/goi',
        body,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/thue') {
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_5_thue_chinh_sach',
        capTaiKhoan: SO_DO_5_DAO.dao_5_thue_chinh_sach,
        khoaBam: `${banDuLieu}:thue:${body?.maHs || ''}`,
        pathDuong: '/thue',
        body,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/tra' || pathname === '/pheu') {
      const ten = String(body?.ten || '').trim();
      if (ten.length < 2) {
        return phanHoiJson({ ok: false, loi: 'Thieu mo ta ten hang >= 2 ky tu' }, { status: 400 });
      }
      const k = Math.max(1, Math.min(5, Number(body?.k) || 3));
      const maHs = body?.maHs ? String(body.maHs).trim() : null;
      const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
      const thuocTinhVao = laObj(body?.thuocTinh) ? body.thuocTinh : null;
      const factsVao = laObj(body?.facts) ? body.facts : null;
      const xacMinhVao = laObj(body?.thuocTinhDaXacMinh) ? body.thuocTinhDaXacMinh : null;
      const dauVaoBuoc0 = {
        ten,
        ...(thuocTinhVao ? { thuocTinh: thuocTinhVao } : {}),
        ...(factsVao ? { facts: factsVao } : {}),
        ...(xacMinhVao ? { thuocTinhDaXacMinh: xacMinhVao } : {}),
      };
      const dauVetThuocTinh = (thuocTinhVao || factsVao || xacMinhVao)
        ? JSON.stringify({ t: thuocTinhVao, f: factsVao, x: xacMinhVao })
        : '';
      const khoaDem = await bamHex(`${banDuLieu}:${pathname}:${ten}:${maHs || ''}:${k}:${dauVetThuocTinh}`);
      const demStore = env?.__BO_DEM;
      if (!body?.khongDem && demStore && typeof demStore.get === 'function') {
        const hit = await demStore.get(khoaDem);
        if (hit) return phanHoiJson({ ...hit, tuDem: true, banDuLieu });
      }

      const vet = [];
      const r1 = await goiDaoVoiDuPhong({
        daoId: 'dao_1_buoc0',
        capTaiKhoan: SO_DO_5_DAO.dao_1_buoc0,
        khoaBam: `${banDuLieu}:d1:${ten}`,
        pathDuong: '/buoc0',
        body: dauVaoBuoc0,
        goiBanSao,
      });
      vet.push({ dao: 'dao_1_buoc0', tk: r1.tk, chuyenBan: r1.chuyenBan, ok: r1.ok });

      if (r1.ok && r1.kq?.cuaTatTrung && r1.kq?.maHs) {
        const out = {
          ok: true,
          banDuLieu,
          trangThai: 'TRUNG_CUA_TAT',
          maHs: r1.kq.maHs,
          ungVien4So: [{ ma4: String(r1.kq.maHs).slice(0, 4), kenh: ['CUA_TAT_TDC'] }],
          tuDem: false,
          vet,
        };
        if (demStore && typeof demStore.set === 'function') {
          const p = demStore.set(khoaDem, out);
          if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
          else await p;
        }
        return phanHoiJson(out);
      }

      const dsTruyVan = taoDanhSachTruyVan5Dao(ten, r1.ok ? r1.kq?.cauTruyVanCuaA : null);
      const [r2, r3] = await Promise.all([
        goiDaoVoiDuPhong({
          daoId: 'dao_2_chi_muc',
          capTaiKhoan: SO_DO_5_DAO.dao_2_chi_muc,
          khoaBam: `${banDuLieu}:d2:${ten}`,
          pathDuong: '/chi-muc',
          body: { dsTruyVan },
          goiBanSao,
        }),
        goiDaoVoiDuPhong({
          daoId: 'dao_3_do_thi',
          capTaiKhoan: SO_DO_5_DAO.dao_3_do_thi,
          khoaBam: `${banDuLieu}:d3:${ten}`,
          pathDuong: '/do-thi',
          body: { dsTruyVan },
          goiBanSao,
        }),
      ]);
      vet.push({ dao: 'dao_2_chi_muc', tk: r2.tk, chuyenBan: r2.chuyenBan, ok: r2.ok });
      vet.push({ dao: 'dao_3_do_thi', tk: r3.tk, chuyenBan: r3.chuyenBan, ok: r3.ok });

      const ungVien4So = hopNhatUngVien({ r1: r1.kq, r2: r2.kq, r3: r3.kq, gioiHan: 18 });
      const topNhom4 = ungVien4So.slice(0, k).map((x) => x.ma4);

      const sau = [
        goiDaoVoiDuPhong({
          daoId: 'dao_4_goi_bac',
          capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
          khoaBam: `${banDuLieu}:d4:${topNhom4.join(',')}`,
          pathDuong: '/goi',
          body: { dsNhom4: topNhom4 },
          goiBanSao,
        }),
      ];
      if (maHs) {
        sau.push(
          goiDaoVoiDuPhong({
            daoId: 'dao_5_thue_chinh_sach',
            capTaiKhoan: SO_DO_5_DAO.dao_5_thue_chinh_sach,
            khoaBam: `${banDuLieu}:d5:${maHs}`,
            pathDuong: '/thue',
            body: { maHs },
            goiBanSao,
          }),
        );
      }
      const [r4, r5] = await Promise.all(sau);
      vet.push({ dao: 'dao_4_goi_bac', tk: r4.tk, chuyenBan: r4.chuyenBan, ok: r4.ok });
      if (r5) vet.push({ dao: 'dao_5_thue_chinh_sach', tk: r5.tk, chuyenBan: r5.chuyenBan, ok: r5.ok });

      const coLoiDao = vet.some((v) => !v.ok);
      const hongTimKiem = (!r2.ok && !r3.ok) || (!r1.ok && !r2.ok && !r3.ok);
      if (hongTimKiem || !r4?.ok || (r5 && !r5.ok)) {
        return phanHoiJson({
          ok: false,
          banDuLieu,
          trangThai: 'LOI_DAO_UPSTREAM',
          loi: 'Khong du phan hoi tu cac dao Cloudflare',
          ungVien4So,
          vet,
        }, { status: 502 });
      }

      const out = {
        ok: true,
        banDuLieu,
        trangThai: 'DU_5_DAO',
        ungVien4So,
        goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
        thue: r5?.ok ? (r5.kq?.thue || null) : null,
        tuDem: false,
        vet,
      };
      if (!coLoiDao && demStore && typeof demStore.set === 'function') {
        const p = demStore.set(khoaDem, out);
        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
        else await p;
      }
      return phanHoiJson(out);
    }

    return phanHoiJson({ ok: false, loi: `Duong dan khong ton tai: ${pathname}` }, { status: 404 });
  },
};
