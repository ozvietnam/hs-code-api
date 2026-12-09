#!/usr/bin/env node
/**
 * scripts/test-buoc-0-minimax-song-song.mjs — Cong kiem thu #1830 nang cap:
 *   - Dau noi MiniMax Coding Plan Search (lib/tim-web-minimax.js) + fail-open
 *   - Phat DONG LOAT SearXNG + MiniMax tu t0 duoi tran chung 2500ms
 *   - SearXNG du net tra som khong cho MiniMax cham
 *   - MiniMax timeout bao toan nguyen ven net SearXNG
 *   - Chan nguon tien le Hai quan / TB-TCHQ (ADR-0004) + tay nhan ma HS tieng Trung giu CAS & kich thuoc
 *   - Ngung goi GLM mac dinh, ca nguoc hoi khach, va off giu nguyen 100 phan tram hanh vi goc
 *
 * Tuyet doi 0 ky tu phan tram ASCII va 100 phan tram offline.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { timWebMiniMax, ENDPOINT_MAC_DINH } = require('../lib/tim-web-minimax.js');
const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const {
  danhGiaDuBanChatB0KemTraWeb,
  tayMaHsKhoiChu,
  laNguonTienLeHaiQuanB0,
} = require('../lib/tri-thuc/tra-web-buoc-0.js');

const sha256 = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const lookupCongKhai = (_host, _opts, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }]);

function taoFetchTrang(bangTrang) {
  return async (url) => {
    const html = bangTrang[url];
    if (!html) {
      return {
        ok: false,
        status: 404,
        headers: { get: () => null },
        arrayBuffer: async () => Buffer.alloc(0),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      arrayBuffer: async () => Buffer.from(html, 'utf8'),
    };
  };
}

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

// ── Ca 1: Adapter MiniMax chuan hoa organic, ghi de endpoint, gioi han mien/soKetQua, chan URL rac & SSRF ──
await test('Ca 1: Adapter timWebMiniMax chuan hoa data.organic, chan URL rac/SSRF, gioi han 2 ket qua moi mien', async () => {
  let reqUrl = '';
  let reqInit = null;
  const kq = await timWebMiniMax('Atlas Copco GA22VSD', {
    env: {
      MINIMAX_API_KEY: 'minimax-test-key-0123456789',
      MINIMAX_SEARCH_URL: 'https://proxy.minimax.example.com/v1/search',
    },
    soKetQua: 5,
    deps: {
      fetchImpl: async (url, init) => {
        reqUrl = url;
        reqInit = init;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            organic: [
              { title: 'GA22VSD Spec 1', link: 'https://www.atlascopco.com/p/1', snippet: 'Rotary screw 22 kW steel enclosure' },
              { title: 'GA22VSD Spec 2', link: 'https://www.atlascopco.com/p/2', snippet: 'Dimensions 1200x800x1600 mm industrial air' },
              { title: 'GA22VSD Spec 3 (vuot tran mien)', link: 'https://www.atlascopco.com/p/3', snippet: 'Should be skipped by max 2 per domain' },
              { title: 'SSRF noi bo', link: 'http://127.0.0.1:8080/internal', snippet: 'Internal IP must be blocked' },
              { title: 'Nguon rac Wikipedia', link: 'https://en.wikipedia.org/wiki/GA22', snippet: 'Encyclopedia entry must be blocked' },
              { title: 'Thieu snippet', link: 'https://valid.example.com/no-snippet', snippet: '' },
              { title: 'Thieu URL', link: '', snippet: 'No URL must be skipped' },
              { title: '', link: 'https://valid.example.com/no-title', snippet: 'No title must be skipped' },
              { title: 'Manual GA22VSD', link: 'https://distributor.example.com/ga22vsd', snippet: '22kW oil-injected screw air compressor' },
            ],
          }),
        };
      },
    },
  });

  assert.equal(ENDPOINT_MAC_DINH, 'https://api.minimax.io/v1/coding_plan/search');
  assert.equal(reqUrl, 'https://proxy.minimax.example.com/v1/search');
  assert.equal(reqInit.method, 'POST');
  assert.equal(reqInit.headers.Authorization, 'Bearer minimax-test-key-0123456789');
  assert.equal(reqInit.headers['Content-Type'], 'application/json');
  assert.equal(reqInit.body, JSON.stringify({ q: 'Atlas Copco GA22VSD' }));

  assert.equal(kq.length, 3);
  assert.deepEqual(
    kq.map((x) => x.url),
    [
      'https://www.atlascopco.com/p/1',
      'https://www.atlascopco.com/p/2',
      'https://distributor.example.com/ga22vsd',
    ]
  );
  assert.ok(kq.every((x) => x.tieuDe && x.url && x.doanTrich));
});

// ── Ca 2: Adapter MiniMax fail-open khi thieu key, 429, loi mang, JSON loi, qua gio AbortController ──
await test('Ca 2: Adapter MiniMax fail-open tra null khi thieu key, HTTP 429, loi mang, JSON loi va timeout', async () => {
  let daGoiFetch = false;
  const rThieuKey = await timWebMiniMax('GA22VSD', {
    env: {},
    deps: { fetchImpl: async () => { daGoiFetch = true; return { ok: true, json: async () => ({}) }; } },
  });
  assert.equal(rThieuKey, null);
  assert.equal(daGoiFetch, false);

  const r429 = await timWebMiniMax('GA22VSD', {
    env: { MINIMAX_API_KEY: 'key-123456' },
    deps: { fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) },
  });
  assert.equal(r429, null);

  const rLoiMang = await timWebMiniMax('GA22VSD', {
    env: { MINIMAX_API_KEY: 'key-123456' },
    deps: { fetchImpl: async () => { throw new Error('ECONNRESET'); } },
  });
  assert.equal(rLoiMang, null);

  const rJsonLoi = await timWebMiniMax('GA22VSD', {
    env: { MINIMAX_API_KEY: 'key-123456' },
    deps: { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Bad JSON'); } }) },
  });
  assert.equal(rJsonLoi, null);

  let aborted = false;
  const t0 = Date.now();
  const rQuaGio = await timWebMiniMax('GA22VSD', {
    env: { MINIMAX_API_KEY: 'key-123456' },
    timeoutMs: 80,
    deps: {
      fetchImpl: (_u, init) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('Aborted'));
        });
      }),
    },
  });
  assert.equal(rQuaGio, null);
  assert.equal(aborted, true);
  assert.ok(Date.now() - t0 < 400);
});

// ── Ca 3: Phat DONG LOAT SearXNG + MiniMax < 1800ms thay vi tuan tu > 2300ms ──
await test('Ca 3: Phat dong loat SearXNG (950ms) + MiniMax (1450ms) hoan tat duoi 1800ms thay vi tuan tu tren 2300ms', async () => {
  const urlSearx = 'https://vendor-searx.example.com/p/zx-4000';
  const urlMini = 'https://vendor-minimax.example.com/p/zx-4000';
  const htmlSearx = '<html><body>Delta industrial device ZX-4000 stainless steel body only.</body></html>';
  const htmlMini = '<html><body>Delta device ZX-4000 dimensions 300x200x150 mm, 24VDC electric motor, used for packaging.</body></html>';

  const dauVao = {
    moTaKhach: 'Thiết bị công nghiệp Delta model ZX-4000',
    thuongHieu: 'Delta',
    model: 'ZX-4000',
  };

  // Lam nong chi muc ngu canh truoc khi bam gio hieu nang song song vs tuan tu
  await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    deps: {
      timWeb: async () => [{ tieuDe: 'Delta ZX-4000', url: urlSearx, doanTrich: 'Delta ZX-4000 stainless steel body' }],
      timMiniMax: async () => [],
      fetchImpl: taoFetchTrang({ [urlSearx]: htmlSearx }),
      lookup: lookupCongKhai,
    },
  });

  const chayVoiCheDoSongSong = (songSong, hanMs) => {
    const moc = {};
    return danhGiaDuBanChatB0KemTraWeb(dauVao, {
      cheDo: 'on',
      hanMs,
      songSong,
      deps: {
        timWeb: async () => {
          moc.searxBatDau = Date.now();
          await new Promise((r) => setTimeout(r, 950));
          return [{
            tieuDe: 'Delta ZX-4000 Body Spec',
            url: urlSearx,
            doanTrich: 'Delta industrial device ZX-4000 stainless steel body only.',
          }];
        },
        timMiniMax: async (q) => {
          moc.minimaxBatDau = moc.minimaxBatDau || Date.now();
          assert.ok(q.includes('ZX-4000'));
          await new Promise((r) => setTimeout(r, 1450));
          return [
            // URL trung SearXNG phai bi bo qua khong xac minh lai
            { tieuDe: 'Delta ZX-4000 Body Spec', url: urlSearx, doanTrich: 'Delta industrial device ZX-4000 stainless steel body only.' },
            { tieuDe: 'Delta ZX-4000 Full Spec', url: urlMini, doanTrich: 'Delta device ZX-4000 dimensions 300x200x150 mm, 24VDC electric motor, used for packaging.' },
          ];
        },
        fetchImpl: taoFetchTrang({ [urlSearx]: htmlSearx, [urlMini]: htmlMini }),
        lookup: lookupCongKhai,
      },
    }).then((kq) => ({ kq, moc }));
  };

  const tSs0 = Date.now();
  const { kq: kqSs, moc: mocSs } = await chayVoiCheDoSongSong(undefined, 2500);
  const tongSsMs = Date.now() - tSs0;

  assert.ok(tongSsMs < 1800, `Phat dong loat phai < 1800ms (thuc te ${tongSsMs}ms)`);
  assert.ok(Math.abs(mocSs.minimaxBatDau - mocSs.searxBatDau) < 120, 'SearXNG va MiniMax phai phat dong loat tu t0');
  assert.equal(kqSs.veDuocSanPham, true);
  assert.equal(kqSs.tranBacChoPhep, 8);
  assert.equal(kqSs.tinHieuWebB0.thoiGianTungChangMs.songSong, true);
  assert.equal(kqSs.tinHieuWebB0.thoiGianTungChangMs.coVaoMiniMax, true);
  assert.deepEqual(kqSs.tinHieuWebB0.kenhDaDung, ['searxng', 'minimax']);
  assert.equal(kqSs.tinHieuWebB0.nguonXacMinh.length, 2);
  assert.equal(kqSs.tinHieuWebB0.nguonXacMinh[0].kenh, 'searxng');
  assert.equal(kqSs.tinHieuWebB0.nguonXacMinh[1].kenh, 'minimax');

  const tTt0 = Date.now();
  const { kq: kqTt } = await chayVoiCheDoSongSong(false, 4000);
  const tongTtMs = Date.now() - tTt0;
  assert.ok(tongTtMs > 2300, `Che do tuan tu (songSong: false) mat > 2300ms (thuc te ${tongTtMs}ms)`);
  assert.equal(kqTt.tinHieuWebB0.thoiGianTungChangMs.songSong, false);
  assert.equal(kqTt.veDuocSanPham, true);
});

// ── Ca 4: SearXNG du net tra som ngay, KHONG cho MiniMax cham ──
await test('Ca 4: SearXNG du 2 ban chat tra som ngay, khong doi MiniMax cham', async () => {
  const urlSearx = 'https://www.atlascopco.com/ga22vsd';
  const htmlSearx = '<html><body>Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel housing 1200x800mm used for compressed air.</body></html>';
  const dauVao = {
    moTaKhach: 'Máy nén khí Atlas Copco GA22VSD',
    thuongHieu: 'Atlas Copco',
    model: 'GA22VSD',
  };

  let minimaxDaGoi = false;
  const t0 = Date.now();
  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    deps: {
      timWeb: async () => [{
        tieuDe: 'Atlas Copco GA22VSD',
        url: urlSearx,
        doanTrich: 'Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel housing 1200x800mm used for compressed air.',
      }],
      timMiniMax: async () => {
        minimaxDaGoi = true;
        await new Promise((r) => setTimeout(r, 1700));
        return [];
      },
      fetchImpl: taoFetchTrang({ [urlSearx]: htmlSearx }),
      lookup: lookupCongKhai,
    },
  });
  const tongMs = Date.now() - t0;

  assert.equal(minimaxDaGoi, true, 'Van phat dong loat tu t0');
  assert.ok(tongMs < 400, `Phai tra som khi SearXNG du net (mat ${tongMs}ms)`);
  assert.equal(kq.veDuocSanPham, true);
  assert.equal(kq.tinHieuWebB0.thoiGianTungChangMs.coVaoMiniMax, false);
  assert.deepEqual(kq.tinHieuWebB0.kenhDaDung, ['searxng']);
});

// ── Ca 5: MiniMax timeout van bao toan nguyen ven net SearXNG da rut duoc ──
await test('Ca 5: MiniMax qua gio van bao toan toan bo net SearXNG da rut duoc', async () => {
  const urlSearx = 'https://www.parker.com/en/pn-882';
  const htmlSearx = '<html><body>Parker PN-882 brass pipe fitting 1/2 inch NPT male adapter.</body></html>';
  const dauVao = {
    moTaKhach: 'Khớp nối Parker model PN-882',
    thuongHieu: 'Parker',
    model: 'PN-882',
  };

  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    hanMs: 650,
    deps: {
      timWeb: async () => [{
        tieuDe: 'Parker PN-882 Coupling',
        url: urlSearx,
        doanTrich: 'Parker PN-882 brass pipe fitting 1/2 inch NPT male adapter.',
      }],
      timMiniMax: async () => {
        await new Promise((r) => setTimeout(r, 2000));
        return [];
      },
      fetchImpl: taoFetchTrang({ [urlSearx]: htmlSearx }),
      lookup: lookupCongKhai,
    },
  });

  assert.equal(kq.bonNetHinhDung.chatLieu, true, 'Phai bao toan net chatLieu tu SearXNG');
  assert.equal(kq.tinHieuWebB0.netBoSungTuWeb.material.kenh, 'searxng');
  assert.equal(kq.tinHieuWebB0.loiHoacQuaGio, 'MINIMAX_QUA_GIO');
  assert.equal(kq.tinHieuWebB0.nguonXacMinh.length, 1);
});

// ── Ca 6: Chan nguon tien le Hai quan / TB 12606/TB-TCHQ vi tri 2 + customs.gov.vn ──
await test('Ca 6: Chan TB 12606/TB-TCHQ vi tri 2 (bot nhao nhom) + customs.gov.vn + cac mien luat', async () => {
  assert.equal(laNguonTienLeHaiQuanB0('https://www.customs.gov.vn/index.jsp?pageId=3'), true);
  assert.equal(laNguonTienLeHaiQuanB0('https://haiquanonline.com.vn/abc'), true);
  assert.equal(laNguonTienLeHaiQuanB0('https://thuvienphapluat.vn/van-ban/abc'), true);
  assert.equal(laNguonTienLeHaiQuanB0('https://rulings.cbp.gov/ruling/N123456'), true);
  assert.equal(laNguonTienLeHaiQuanB0('https://ec.europa.eu/taxation_customs/dds2/ebti'), true);
  assert.equal(laNguonTienLeHaiQuanB0({
    url: 'https://news.example.com/item',
    tieuDe: 'TB 12606/TB-TCHQ phân loại bột nhão nhôm',
    doanTrich: 'Thông báo kết quả phân loại bột nhão nhôm',
  }), true);
  assert.equal(laNguonTienLeHaiQuanB0({
    url: 'https://www.toyopowder.example.com/al-88',
    tieuDe: 'Toyo Aluminum Paste AL-88',
    doanTrich: 'Metallic aluminum paste pigment 25kg drum',
  }), false);

  const urlCustoms = 'https://www.customs.gov.vn/phan-loai/bot-nhao-nhom';
  const urlTbTchq = 'https://xnk-tin.example.com/bot-nhao-nhom-tb';
  const urlHang = 'https://www.toyopowder.example.com/products/al-88';
  const htmlHang = '<html><body>Bột nhão nhôm Toyo model AL-88 dạng bột hạt nhôm nguyên liệu 25kg phân tán siêu âm dùng để sơn phủ công nghiệp.</body></html>';

  const fetchedUrls = [];
  const kq = await danhGiaDuBanChatB0KemTraWeb(
    { moTaKhach: 'Bột nhão nhôm Toyo model AL-88', thuongHieu: 'Toyo', model: 'AL-88' },
    {
      cheDo: 'on',
      deps: {
        timWeb: async () => [
          {
            tieuDe: 'Trang Hai quan phan loai bot nhao nhom AL-88',
            url: urlCustoms,
            doanTrich: 'Bột nhão nhôm AL-88 thông báo kết quả phân loại mã HS.',
          },
          {
            tieuDe: 'TB 12606/TB-TCHQ về bột nhão nhôm AL-88',
            url: urlTbTchq,
            doanTrich: 'TB 12606/TB-TCHQ áp mã hs bột nhão nhôm.',
          },
        ],
        timMiniMax: async () => [{
          tieuDe: 'Bột nhão nhôm Toyo AL-88',
          url: urlHang,
          doanTrich: 'Bột nhão nhôm Toyo model AL-88 dạng bột hạt nhôm nguyên liệu 25kg phân tán siêu âm dùng để sơn phủ công nghiệp.',
        }],
        fetchImpl: async (u) => {
          fetchedUrls.push(u);
          return taoFetchTrang({ [urlHang]: htmlHang })(u);
        },
        lookup: lookupCongKhai,
      },
    }
  );

  assert.ok(!fetchedUrls.includes(urlCustoms), 'Khong duoc fetch URL customs.gov.vn');
  assert.ok(!fetchedUrls.includes(urlTbTchq), 'Khong duoc fetch URL chua TB 12606/TB-TCHQ');
  assert.equal(kq.tinHieuWebB0.soTienLeBiChan, 2);
  assert.equal(kq.veDuocSanPham, true);
  assert.equal(kq.tinHieuWebB0.nguonXacMinh.length, 1);
  assert.equal(kq.tinHieuWebB0.nguonXacMinh[0].url, urlHang);
});

// ── Ca 7: Tay sach nhan ma HS tieng Trung, giu nguyen CAS 7429-90-5 va kich thuoc 380x140mm ──
await test('Ca 7: Tay sach nhan ma HS tieng Trung (海关编码/税则号/HS编码/商品编码/税号/归类), giu CAS va kich thuoc', async () => {
  const mau = 'Bột nhão nhôm 海关编码: 76032000 税则号：7603.20.00 HS编码=76032000 商品编码 760320 税号:7603 归类: 76032000 CAS 7429-90-5 380x140mm';
  const sach = tayMaHsKhoiChu(mau);
  assert.ok(!/7603|海关编码|税则号|HS编码|商品编码|税号|归类/.test(sach), `Phai tay sach nhan HS Trung: "${sach}"`);
  assert.ok(sach.includes('CAS 7429-90-5'), `Phai giu nguyen CAS: "${sach}"`);
  assert.ok(sach.includes('380x140mm'), `Phai giu nguyen kich thuoc: "${sach}"`);
});

// ── Ca 8: Ngung GLM mac dinh, ca nguoc 2 kenh rong van hoi khach tran < 8, va OFF giu 100 phan tram goc ──
await test('Ca 8: Ngung GLM mac dinh, ca nguoc 2 kenh rong hoi khach tran < 8, va off giu nguyen goc', async () => {
  const cuZai = process.env.ZAI_SEARCH_KEY;
  process.env.ZAI_SEARCH_KEY = 'test-zai-key-should-not-run-by-default';
  try {
    const dauVao = {
      moTaKhach: 'Cụm van model Z9999-TRONG',
      model: 'Z9999-TRONG',
    };
    const goc = danhGiaDuBanChatB0(dauVao);

    const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      cheDo: 'on',
      deps: {
        timWeb: async () => [],
        timMiniMax: async () => [],
      },
    });
    assert.equal(kq.tinHieuWebB0.thoiGianTungChangMs.coVaoGlm, false, 'Mac dinh ngung GLM du co ZAI_SEARCH_KEY');
    assert.deepEqual(kq.tinHieuWebB0.kenhDaDung, ['searxng', 'minimax']);
    assert.ok(kq.tranBacChoPhep < 8, 'Ca nguoc 2 kenh rong phai co tran < 8');
    assert.equal(kq.tranBacChoPhep, goc.tranBacChoPhep);
    assert.ok(kq.cauHoiMoCua4So.length > 0);
    assert.deepEqual(kq.cauHoiMoCua4So, goc.cauHoiMoCua4So);

    // Kiem che do OFF khop 100 phan tram sha256 goc, 0 goi MiniMax/SearXNG
    let soGoi = 0;
    const kqOff = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      env: { HS_BUOC_0_TRA_WEB: 'off', MINIMAX_API_KEY: 'minimax-key-123' },
      deps: {
        timWeb: async () => { soGoi += 1; return []; },
        timMiniMax: async () => { soGoi += 1; return []; },
      },
    });
    assert.equal(sha256(kqOff), sha256(goc));
    assert.equal(soGoi, 0);
  } finally {
    if (cuZai === undefined) delete process.env.ZAI_SEARCH_KEY;
    else process.env.ZAI_SEARCH_KEY = cuZai;
  }
});

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
await import('./test-phich-cam-oz-b0-tra.mjs');
