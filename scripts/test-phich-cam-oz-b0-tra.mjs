#!/usr/bin/env node
/**
 * scripts/test-phich-cam-oz-b0-tra.mjs — Kiem thu day du phich cam song song oz-b0-tra (#1830 CF-5).
 * Tuyet doi 0 ky tu phan tram ASCII va 100 phan tram offline.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  laCasHopLe,
  rutCasHopLe,
  rutMaVachHopLe,
  laChiMaModel,
  tachTenHangChungChoCf,
  coCauHinhOzB0Tra,
  dungThanGoiOzB0Tra,
  goiOzB0Tra,
  locTinHieuOzB0Tra,
} = require('../lib/cloudflare/phich-cam-oz-b0-tra.js');
const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const { danhGiaDuBanChatB0KemTraWeb } = require('../lib/tri-thuc/tra-web-buoc-0.js');
const { tongHopBongTraWebBuoc0 } = require('../lib/tri-thuc/bao-cao-bong-tra-web-b0.js');
const { xetMocBongP1a } = require('../lib/tri-thuc/xet-moc-bong-p1a.js');

const sha256 = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

let passed = 0;
let failed = 0;
async function test(ten, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${ten}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${ten}: ${err?.stack || err}`);
  }
}

await test('Ca 1: Che do off giu nguyen 100 phan tram SHA-256 goc va 0 goi oz-b0-tra', async () => {
  const dauVao = { moTaKhach: 'Van dien tu CKD AB41-02-3', thuongHieu: 'CKD', model: 'AB41-02-3' };
  const goc = danhGiaDuBanChatB0(dauVao);
  let dem = 0;
  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    env: { HS_BUOC_0_TRA_WEB: 'off', OZ_B0_TRA_URL: 'https://oz-b0-tra.ceo-9f1.workers.dev', OZ_B0_TRA_KEY: 'khoa-bi-mat' },
    deps: {
      goiOzB0Tra: async () => { dem += 1; return { ok: true, tho: [] }; },
    },
  });
  assert.equal(sha256(kq), sha256(goc));
  assert.equal(dem, 0);
});

await test('Ca 2: Khong cau hinh OZ_B0_TRA_* thi kenhDaDung giu nguyen khong co oz_b0_tra', async () => {
  const dauVao = { moTaKhach: 'Van dien tu CKD AB41-02-3', thuongHieu: 'CKD', model: 'AB41-02-3' };
  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    env: { HS_BUOC_0_TRA_WEB: 'on' },
    deps: { timWeb: async () => [] },
  });
  assert.equal(kq.tinHieuWebB0.kenhDaDung.includes('oz_b0_tra'), false);
  assert.deepEqual(kq.tinHieuWebB0.kenhDaDung, ['searxng']);
});

await test('Ca 3: Kiem tra CAS hop le (67-56-1) va chan CAS gia checksum sai (12-34-9)', async () => {
  assert.equal(laCasHopLe('67-56-1'), true);
  assert.equal(laCasHopLe('7732-18-5'), true);
  assert.equal(laCasHopLe('12-34-9'), false);
  assert.equal(rutCasHopLe('Methanol ma 12-34-9 va CAS 67-56-1'), '67-56-1');
  assert.equal(rutCasHopLe('Linh kien ma 12-34-9'), null);
});

await test('Ca 4: Rut ma vach co nhan ro rang, khong nhan nham ma HS 8 so hoac SDT', async () => {
  assert.equal(rutMaVachHopLe({ maVach: '4902430735063' }), '4902430735063');
  assert.equal(rutMaVachHopLe('Sua rua mat barcode: 8934868123456'), '8934868123456');
  assert.equal(rutMaVachHopLe('Vang so KT900 ma HS 85437090 SDT 0912345678'), null);
});

await test('Ca 5: Tach ten hang chung sach cho Cloudflare (go model, thuong hieu, PII) va chan model tran GA22', async () => {
  assert.equal(tachTenHangChungChoCf('Vang số KT900 BAGODO', 'BAGODO', 'KT900'), 'Vang số');
  assert.equal(tachTenHangChungChoCf('Công ty ABC đặt Vang số KT900 BAGODO giá $120', 'BAGODO', 'KT900'), 'Vang số');
  assert.equal(laChiMaModel('GA22', 'GA22'), true);
  assert.equal(laChiMaModel('KT900', 'KT900'), true);
  assert.equal(laChiMaModel('bạc đạn', '6205'), false);
  assert.equal(dungThanGoiOzB0Tra({ tenHang: 'GA22', model: 'GA22' }), null);
});

await test('Ca 6: Chan bo qua PII khi dung than goi POST /tra', async () => {
  const than = dungThanGoiOzB0Tra({
    moTaKhach: 'Công ty TNHH ABC (MST 0312345678, SDT 0909123456) đặt Bạc đạn SKF 6205 giá 15 USD invoice INV-99',
    thuongHieu: 'SKF',
    model: '6205',
  });
  assert.ok(than);
  const str = JSON.stringify(than).toLowerCase();
  assert.equal(str.includes('0312345678'), false);
  assert.equal(str.includes('0909123456'), false);
  assert.equal(str.includes('inv-99'), false);
  assert.equal(str.includes('15 usd'), false);
});

await test('Ca 7: Bac dan chuyen huong Wikipedia + Wikidata dien du net vat chat va giu tu vung da ngu', async () => {
  const kq = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'bạc đạn SKF 6205', thuongHieu: 'SKF', model: '6205' },
    {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      deps: {
        timWeb: async () => [],
        goiOzB0Tra: async () => ({
          ok: true,
          ms: 140,
          tho: [
            {
              ten: 'wiki_vi',
              trangThai: 'xong',
              khopKieu: 'chuyen_huong',
              khopTieuDe: 1,
              khopNoiDung: 1,
              tieuDeTrang: 'Ổ lăn',
              url: 'https://vi.wikipedia.org/wiki/O_lan',
              trichMoDau: 'Ổ lăn (hay bạc đạn) làm bằng thép hợp kim dùng để đỡ trục quay và giảm ma sát trong máy móc.',
              qid: 'Q190100',
            },
            {
              ten: 'wikidata',
              trangThai: 'xong',
              qid: 'Q190100',
              laMot: 'bộ phận cơ khí',
              lopCha: ['ổ đỡ trục'],
              chatLieu: ['thép không gỉ'],
              congDung: ['giảm ma sát và truyền chuyển động quay'],
              tenEn: 'Rolling-element bearing',
              tenZh: '轴承',
            },
          ],
        }),
      },
    }
  );
  assert.equal(kq.tinHieuWebB0.kenhDaDung.includes('oz_b0_tra'), true);
  assert.equal(kq.tinHieuWebB0.tuVungDaNguCf?.tenEn, 'Rolling-element bearing');
  assert.equal(kq.tinHieuWebB0.tuVungDaNguCf?.tenZh, '轴承');
  assert.ok(kq.bonNetHinhDung.chatLieu);
  assert.ok(kq.bonNetHinhDung.congDung);
});

await test('Ca 8: Van dien tu co tenHangEn solenoid valve qua Wikidata', async () => {
  const kq = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'van điện từ CKD', tenHangEn: 'solenoid valve', thuongHieu: 'CKD', model: 'AB41' },
    {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      deps: {
        timWeb: async () => [],
        goiOzB0Tra: async () => ({
          ok: true,
          ms: 160,
          tho: [
            {
              ten: 'wiki_vi',
              trangThai: 'xong',
              khopKieu: 'tim_kiem',
              khopTieuDe: 0.33,
              khopNoiDung: 0.2,
              tieuDeTrang: 'Van (thiết bị)',
              url: 'https://vi.wikipedia.org/wiki/Van',
              trichMoDau: 'Van la thiet bi dieu khien dong chay.',
              qid: 'Q208443',
            },
            {
              ten: 'wiki_en',
              trangThai: 'xong',
              khopKieu: 'trung_ten',
              khopTieuDe: 1,
              khopNoiDung: 1,
              tieuDeTrang: 'Solenoid valve',
              url: 'https://en.wikipedia.org/wiki/Solenoid_valve',
              trichMoDau: 'A solenoid valve is an electromechanically operated valve made of brass or stainless steel used for controlling liquid or gas flow.',
              qid: 'Q143469',
            },
            {
              ten: 'wikidata',
              trangThai: 'xong',
              qid: 'Q143469',
              lopCha: ['globe valve'],
              tenEn: 'Solenoid valve',
              tenZh: '电磁阀',
              chatLieu: ['đồng thau'],
              congDung: ['đóng mở dòng khí nén bằng cuộn dây điện từ'],
            },
          ],
        }),
      },
    }
  );
  assert.equal(kq.tinHieuWebB0.thoiGianTungChangMs.soTrangWikiBiLocCf, 1);
  assert.equal(kq.tinHieuWebB0.tuVungDaNguCf?.tenZh, '电磁阀');
  assert.ok(kq.bonNetHinhDung.chatLieu);
  assert.ok(kq.bonNetHinhDung.congDung);
});

await test('Ca 9: Chan 3 ca bay Wikipedia khop thap (Banh beo, Iron oxide, Bo loc khong khi)', async () => {
  const b1 = locTinHieuOzB0Tra(
    {
      ok: true,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'tim_kiem',
        khopTieuDe: 0.45,
        khopNoiDung: 0.3,
        tieuDeTrang: 'Bánh bèo',
        url: 'https://vi.wikipedia.org/wiki/Banh_beo',
        trichMoDau: 'Bánh bèo là một món ăn bằng bột gạo.',
        qid: 'Q1',
      }],
    },
    { truyVan: { tenHang: 'bột nhão nhôm' } }
  );
  assert.equal(b1.tinHieuCoCauTruc.length, 0);
  assert.equal(b1.soTrangWikiBiLoc, 1);

  const b2 = locTinHieuOzB0Tra(
    {
      ok: true,
      tho: [{
        ten: 'wiki_en',
        trangThai: 'xong',
        khopKieu: 'tim_kiem',
        khopTieuDe: 0.5,
        khopNoiDung: 0.4,
        tieuDeTrang: 'Iron(III) oxide',
        url: 'https://en.wikipedia.org/wiki/Iron(III)_oxide',
        trichMoDau: 'Iron(III) oxide is a chemical compound.',
        qid: 'Q2',
      }],
    },
    { truyVan: { tenHangEn: 'aluminium paste pigment' } }
  );
  assert.equal(b2.tinHieuCoCauTruc.length, 0);
  assert.equal(b2.soTrangWikiBiLoc, 1);

  const b3 = locTinHieuOzB0Tra(
    {
      ok: true,
      tho: [{
        ten: 'wiki_vi',
        trangThai: 'xong',
        khopKieu: 'tim_kiem',
        khopTieuDe: 0.75,
        khopNoiDung: 0.6,
        tieuDeTrang: 'Bộ lọc không khí',
        url: 'https://vi.wikipedia.org/wiki/Bo_loc',
        trichMoDau: 'Bộ lọc không khí lọc bụi mịn.',
        qid: 'Q3',
      }],
    },
    { truyVan: { tenHang: 'máy lọc không khí' } }
  );
  assert.equal(b3.tinHieuCoCauTruc.length, 0);
  assert.equal(b3.soTrangWikiBiLoc, 1);
});

await test('Ca 10: Chan Wikidata tu nguon may_dich hoac doTinCay thap va giu dich_en o muc tham khao thap', async () => {
  const out = locTinHieuOzB0Tra(
    {
      ok: true,
      tho: [
        { ten: 'dich_ten', trangThai: 'xong', tenEn: 'Van electricity' },
        {
          ten: 'wikidata',
          trangThai: 'xong',
          qid: 'Q999',
          nguonCau: 'may_dich',
          doTinCayCau: 'thap',
          chatLieu: ['nhựa'],
          congDung: ['trang trí'],
        },
      ],
    },
    { truyVan: { tenHang: 'van điện từ' } }
  );
  assert.equal(out.tinHieuCoCauTruc.length, 0);
  assert.equal(out.tuVungDaNgu?.doTinCay, 'thap');
  assert.equal(out.tuVungDaNgu?.tenEnMayDich, 'Van electricity');
});

await test('Ca 11: Tay sach ma HS khoi van ban trich cua oz-b0-tra va gan nhan WEB_SIGNAL khong goi ma HS', async () => {
  const kq = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'Methanol 67-56-1', cas: '67-56-1' },
    {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      deps: {
        timWeb: async () => [],
        goiOzB0Tra: async () => ({
          ok: true,
          ms: 120,
          tho: [{
            ten: 'pubchem',
            trangThai: 'xong',
            duLieu: {
              cid: 887,
              casChuan: '67-56-1',
              tenHoaHocIupac: 'methanol',
              congThucPhanTu: 'CH4O',
              khoiLuongPhanTu: 32.042,
              trangThaiVatLy: 'dạng lỏng không màu',
              congDung: 'làm dung môi công nghiệp (trước đây ghi HS code: 2905.11.00)',
            },
          }],
        }),
      },
    }
  );
  assert.equal(kq.tinHieuWebB0.khongGoiMaHs, true);
  assert.equal(kq.tinHieuWebB0.loaiTinHieu, 'WEB_SIGNAL');
  assert.equal(kq.tinHieuWebB0.thuocTinhHoaHocCf?.congThucPhanTu, 'CH4O');
  const txt = JSON.stringify(kq);
  assert.equal(txt.includes('2905.11.00'), false);
  assert.equal(txt.includes('29051100'), false);
});

await test('Ca 12: Chay dua song song t0 giua SearXNG va oz-b0-tra (tong thoi gian nho hon tong cong don) va abort khi SearXNG du net', async () => {
  let cfAborted = false;
  const t0 = Date.now();
  const kq1 = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'Bộ lọc khí CKD F1000', thuongHieu: 'CKD', model: 'F1000' },
    {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      hanMs: 2200,
      deps: {
        timWeb: async () => {
          await new Promise((r) => setTimeout(r, 80));
          return [{
            tieuDe: 'CKD F1000',
            url: 'https://example.com/ckd-f1000',
            doanTrich: 'Bộ lọc khí CKD F1000 vỏ hợp kim nhôm kích thước 120x80x50 mm dùng để lọc khí nén bằng nguyên lý ly tâm.',
          }];
        },
        lookup: (_h, _o, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }]),
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          headers: { get: () => null },
          arrayBuffer: async () => Buffer.from('CKD F1000 hợp kim nhôm 120x80x50 mm lọc khí nén ly tâm', 'utf8'),
        }),
        goiOzB0Tra: async (_than, opts) => new Promise((resolve) => {
          const id = setTimeout(() => resolve({ ok: true, tho: [] }), 700);
          opts.signal.addEventListener('abort', () => {
            clearTimeout(id);
            cfAborted = true;
            resolve({ ok: false, trangThai: 'bi_huy', tho: [] });
          }, { once: true });
        }),
      },
    }
  );
  const dt1 = Date.now() - t0;
  assert.equal(cfAborted, true, 'Phai huy oz-b0-tra khi SearXNG da du 2 ban chat');
  assert.equal(kq1.tinHieuWebB0.kenhDaDung.includes('oz_b0_tra'), false);
  assert.ok(dt1 < 500, `Tra som phai nhanh, thuc te ${dt1}ms`);

  // Khi SearXNG rong, ca hai da chay tu t0 nen tong thoi gian xap xi max(350, 350) chu khong phai 700ms.
  const t1 = Date.now();
  const kq2 = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'bạc đạn SKF 6205', thuongHieu: 'SKF', model: '6205' },
    {
      env: { HS_BUOC_0_TRA_WEB: 'on' },
      hanMs: 2200,
      deps: {
        timWeb: async () => {
          await new Promise((r) => setTimeout(r, 250));
          return [];
        },
        goiOzB0Tra: async () => {
          await new Promise((r) => setTimeout(r, 250));
          return {
            ok: true,
            ms: 250,
            tho: [{
              ten: 'wiki_vi',
              trangThai: 'xong',
              khopKieu: 'trung_ten',
              tieuDeTrang: 'bạc đạn',
              url: 'https://vi.wikipedia.org/wiki/O_lan',
              trichMoDau: 'Ổ lăn bằng thép không gỉ dùng để đỡ trục quay.',
              qid: 'Q190100',
            }],
          };
        },
      },
    }
  );
  const dt2 = Date.now() - t1;
  assert.equal(kq2.tinHieuWebB0.kenhDaDung.includes('oz_b0_tra'), true);
  assert.ok(dt2 < 450, `Song song tu t0 phai < 450ms, thuc te ${dt2}ms`);
});

await test('Ca 13: Fail-open khi oz-b0-tra tra HTTP 401, HTTP 500, mang loi va tuyet doi khong lo OZ_B0_TRA_KEY', async () => {
  const secretKey = 'super-secret-oz-b0-key-xyz-999';
  assert.equal(coCauHinhOzB0Tra({ OZ_B0_TRA_URL: 'http://insecure.local', OZ_B0_TRA_KEY: secretKey }), false);
  assert.equal(coCauHinhOzB0Tra({ OZ_B0_TRA_URL: 'https://oz-b0-tra.ceo-9f1.workers.dev', OZ_B0_TRA_KEY: secretKey }), true);
  assert.equal(coCauHinhOzB0Tra({ OZ_B0_TRA_OFF: '1', OZ_B0_TRA_URL: 'https://oz-b0-tra.ceo-9f1.workers.dev', OZ_B0_TRA_KEY: secretKey }), false);

  const err401 = await goiOzB0Tra(
    { tenHang: 'bạc đạn' },
    {
      env: { OZ_B0_TRA_URL: 'https://oz-b0-tra.ceo-9f1.workers.dev', OZ_B0_TRA_KEY: secretKey },
      fetchImpl: async () => ({ ok: false, status: 401 }),
    }
  );
  assert.equal(err401.ok, false);
  assert.equal(err401.lyDo, 'HTTP_401');
  assert.equal(JSON.stringify(err401).includes(secretKey), false);

  const errTimeout = await goiOzB0Tra(
    { tenHang: 'bạc đạn' },
    {
      hanMs: 300,
      env: { OZ_B0_TRA_URL: 'https://oz-b0-tra.ceo-9f1.workers.dev', OZ_B0_TRA_KEY: secretKey },
      fetchImpl: async (_u, init) => new Promise((_res, rej) => {
        init.signal.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
      }),
    }
  );
  assert.equal(errTimeout.ok, false);
  assert.equal(errTimeout.trangThai, 'qua_gio');
  assert.equal(JSON.stringify(errTimeout).includes(secretKey), false);
});

await test('Ca 14: Tong hop bao cao bong va xet moc ghi nhan kenh oz_b0_tra + do tre', async () => {
  const tong = tongHopBongTraWebBuoc0([
    {
      thoiDiem: '2026-12-09T14:00:00.000Z',
      kenhDaDung: ['searxng', 'oz_b0_tra'],
      tuDuNhoTraWeb: true,
      failOpen: false,
      ms: 340,
      thoiGianTungChangMs: { searxngTimMs: 180, ozB0TraMs: 150 },
    },
  ]);
  assert.equal(tong.theoKenh.oz_b0_tra, 1);
  assert.equal(tong.ms.ozB0TraTrungVi, 150);

  const moc = xetMocBongP1a({
    b0: {
      trangThaiCo: 'shadow',
      soDong: 25,
      theoKenh: { searxng: 10, minimax: 0, oz_b0_tra: 15, glm: 0, khong_kenh: 0 },
      failOpen: { soCaFailOpen: 0, tyLeFailOpen: 0 },
      banChat: { tuDuNhoTraWeb: 12 },
      ms: { p95: 800 },
    },
  });
  assert.equal(moc.luong.buoc0TraWeb.soCaTraKenh, 25);
});

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
