#!/usr/bin/env node
/**
 * scripts/test-buoc-0-tra-web.mjs — Cong kiem thu cho tra web Buoc 0 (#1830):
 * SearXNG (0 token) -> GLM (du phong) ngay truoc cong cham 4 net S1b.
 *
 * 100 phan tram tat dinh offline (tiem timWeb, fetchImpl, lookup, goiZai).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chuanHoaB0 } = require('../lib/tri-thuc/dinh-danh-b0.js');
const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const {
  danhGiaDuBanChatB0KemTraWeb,
  cheDoTraWebBuoc0,
  rutTruyVanSachB0,
  tayMaHsKhoiChu,
} = require('../lib/tri-thuc/tra-web-buoc-0.js');
const { timTriThucKemCongVaPheu } = require('../lib/tri-thuc/cua-vao-pheu.js');

const sha256 = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

const lookupCongKhaiGia = (_host, _opts, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }]);

function taoFetchGia(bangTrang) {
  return async (url) => {
    const trang = bangTrang[url];
    if (!trang) {
      return {
        ok: false,
        status: 404,
        headers: { get: () => null },
        arrayBuffer: async () => Buffer.alloc(0),
      };
    }
    const body = typeof trang === 'string' ? trang : trang.body;
    const status = typeof trang === 'object' && trang.status ? trang.status : 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => null },
      arrayBuffer: async () => Buffer.from(body, 'utf8'),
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

// ── Ca 1: Cong tac mac dinh TAT (off) khop tung byte cong goc ──
await test('Ca 1: Mac dinh TAT (off) khop sha256 tung byte danhGiaDuBanChatB0, 0 goi mang/LLM', async () => {
  assert.equal(cheDoTraWebBuoc0({}), 'off');
  assert.equal(cheDoTraWebBuoc0({ hs_buoc_0_tra_web: 'on' }), 'off', 'Ten bien env phai phan biet hoa thuong');
  let soSearx = 0;
  let soGlm = 0;
  const dauVao = {
    moTaKhach: 'Máy nén khí trục vít Atlas Copco GA22VSD',
    thuongHieu: 'Atlas Copco',
    model: 'GA22VSD',
  };
  const goc = danhGiaDuBanChatB0(dauVao);
  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    env: {},
    deps: {
      timWeb: async () => { soSearx += 1; return []; },
      goiZai: async () => { soGlm += 1; return { content: [] }; },
    },
  });
  assert.equal(sha256(kq), sha256(goc));
  assert.equal(soSearx, 0);
  assert.equal(soGlm, 0);
});

// ── Ca 2: SearXNG du net -> KHONG goi GLM, ghi nguon + WEB_SIGNAL, KHONG goi ma HS ──
await test('Ca 2: SearXNG du net tu lam day 4 net (0 luot GLM), ghi nguon + WEB_SIGNAL, 0 ma HS', async () => {
  const urlHang = 'https://www.atlascopco.com/en-us/compressors/products/ga22vsd';
  const htmlHang = `
    <html><body>
      <h1>Atlas Copco GA22VSD Rotary Screw Air Compressor</h1>
      <p>Model GA22VSD oil-injected rotary screw compressor 22 kW 7.5 bar, stainless steel piping and steel housing, cabinet dimensions 1200x800x1600 mm, used for industrial compressed air supply. HS code 8414.80.49 tariff ref 84148049.</p>
    </body></html>
  `;
  const dauVao = {
    moTaKhach: 'Máy nén khí Atlas Copco GA22VSD',
    thuongHieu: 'Atlas Copco',
    model: 'GA22VSD',
  };
  const kqTruoc = danhGiaDuBanChatB0(dauVao);
  assert.equal(kqTruoc.bonNetHinhDung.chatLieu, false);
  assert.equal(kqTruoc.bonNetHinhDung.dangTonTaiKichThuoc, false);

  let goiSearx = 0;
  let goiGlm = 0;
  const kqSau = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    deps: {
      timWeb: async () => {
        goiSearx += 1;
        return [
          {
            tieuDe: 'Atlas Copco GA22VSD Rotary Screw Air Compressor',
            url: urlHang,
            doanTrich: 'Model GA22VSD oil-injected rotary screw compressor 22 kW 7.5 bar, stainless steel piping and steel housing, cabinet dimensions 1200x800x1600 mm, used for industrial compressed air supply. HS code 8414.80.49',
          },
        ];
      },
      fetchImpl: taoFetchGia({ [urlHang]: htmlHang }),
      lookup: lookupCongKhaiGia,
      goiZai: async () => {
        goiGlm += 1;
        return { content: [] };
      },
    },
  });

  assert.equal(goiSearx >= 1, true);
  assert.equal(goiGlm, 0, 'SearXNG da du 4 net thi khong duoc goi GLM');
  assert.equal(kqSau.veDuocSanPham, true);
  assert.equal(kqSau.tranBacChoPhep, 8);
  assert.equal(kqSau.hsCode, undefined);
  assert.equal(kqSau.maHsChot, undefined);
  assert.equal(kqSau.ketLuan, undefined);
  assert.equal(kqSau.tinHieuWebB0.loaiTinHieu, 'WEB_SIGNAL');
  assert.equal(kqSau.tinHieuWebB0.khongGoiMaHs, true);
  assert.equal(kqSau.tinHieuWebB0.nguonXacMinh.length, 1);
  assert.equal(kqSau.tinHieuWebB0.nguonXacMinh[0].url, urlHang);
  assert.equal(kqSau.tinHieuWebB0.nguonXacMinh[0].kenh, 'searxng');
  assert.ok(!/8414|\.49/.test(kqSau.tinHieuWebB0.nguonXacMinh[0].trich), 'Phai tay sach chuoi ma HS va duoi .49 khoi trich web');
});

// ── Ca 3: SearXNG khong du -> roi sang GLM kem URL xac minh ──
await test('Ca 3: SearXNG tra rong -> roi sang GLM kem URL xac minh duoc -> du ban chat, ghi nguon GLM', async () => {
  const cuKey = process.env.ZAI_SEARCH_KEY;
  process.env.ZAI_SEARCH_KEY = 'test-zai-search-key-0123456789';
  try {
    const urlGlm = 'https://www.meanwell.com/webapp/product/search.aspx?prod=LPV-60-12';
    const htmlGlm = `
      <html><head><title>LPV-60-12 Mean Well 60W 12V LED Driver</title></head>
      <body>Mean Well LPV-60-12 constant voltage LED power supply 60W 12V 5A, plastic epoxy enclosure, dimensions 162.5x42.5x32 mm, used for LED lighting.</body></html>
    `;
    let goiGlm = 0;
    let nhanMucTieu = '';
    const dauVao = {
      moTaKhach: 'Bộ nguồn LED Mean Well model LPV-60-12',
      thuongHieu: 'Mean Well',
      model: 'LPV-60-12',
    };

    const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      cheDo: 'on',
      deps: {
        timWeb: async () => null,
        fetchImpl: taoFetchGia({ [urlGlm]: htmlGlm }),
        lookup: lookupCongKhaiGia,
        goiZai: async (_key, than) => {
          goiGlm += 1;
          nhanMucTieu = than;
          return {
            usage: { input_tokens: 1800, output_tokens: 1200 },
            content: [
              {
                type: 'web_search_tool_result',
                content: [{ title: 'LPV-60-12 Mean Well 60W 12V LED Driver', url: urlGlm }],
              },
              {
                type: 'text',
                text: 'Model LPV-60-12 constant voltage LED driver 60W 12V, plastic epoxy housing, 162.5x42.5x32 mm, used for LED lighting.',
              },
            ],
          };
        },
      },
    });

    assert.equal(goiGlm, 1);
    assert.ok(nhanMucTieu.includes('Mean Well') && nhanMucTieu.includes('LPV-60-12'));
    assert.ok(kq.bonNetHinhDung.chatLieu && kq.bonNetHinhDung.dangTonTaiKichThuoc && kq.bonNetHinhDung.cachLamViec);
    assert.equal(kq.tranBacChoPhep, 8);
    assert.deepEqual(kq.tinHieuWebB0.kenhDaDung, ['searxng', 'glm']);
    assert.equal(kq.tinHieuWebB0.nguonXacMinh[0].kenh, 'glm');
    assert.equal(kq.tinHieuWebB0.nguonXacMinh[0].url, urlGlm);
  } finally {
    if (cuKey === undefined) delete process.env.ZAI_SEARCH_KEY;
    else process.env.ZAI_SEARCH_KEY = cuKey;
  }
});

// ── Ca 4 (CA NGUOC BAT BUOC 1): Hang co model nhung web khong ra gi -> van hoi khach, 0 bia net ──
await test('Ca 4 (NGUOC): Hang co model Z9999-KHONG-CO nhung web khong ra gi -> van phai hoi khach, 0 bia net', async () => {
  const cuKey = process.env.ZAI_SEARCH_KEY;
  process.env.ZAI_SEARCH_KEY = 'test-zai-search-key-0123456789';
  try {
    const dauVao = {
      moTaKhach: 'Cụm van model Z9999-UNKNOWN',
      model: 'Z9999-UNKNOWN',
    };
    const kqGoc = danhGiaDuBanChatB0(dauVao);
    const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      cheDo: 'on',
      deps: {
        timWeb: async () => [],
        fetchImpl: taoFetchGia({}),
        lookup: lookupCongKhaiGia,
        goiZai: async () => ({ content: [{ type: 'text', text: '' }] }),
      },
    });

    assert.equal(kq.tranBacChoPhep, kqGoc.tranBacChoPhep);
    assert.equal(kq.veDuocSanPham, false);
    assert.deepEqual(kq.bonNetHinhDung, kqGoc.bonNetHinhDung);
    assert.ok(kq.cauHoiMoCua4So.length > 0, 'Web khong ra gi thi van phai sinh cau hoi cho khach');
    assert.deepEqual(kq.cauHoiMoCua4So, kqGoc.cauHoiMoCua4So);
    assert.equal(kq.tinHieuWebB0.nguonXacMinh.length, 0);
    assert.equal(Object.keys(kq.tinHieuWebB0.netBoSungTuWeb).length, 0);
  } finally {
    if (cuKey === undefined) delete process.env.ZAI_SEARCH_KEY;
    else process.env.ZAI_SEARCH_KEY = cuKey;
  }
});

// ── Ca 5 (CA NGUOC BAT BUOC 2): GLM tra chu khong co URL xac minh / URL 404 / khong khop model -> chan het ──
await test('Ca 5 (NGUOC): GLM tra chu khong co URL xac minh hoac URL chet/khong khop model -> chan, van hoi khach', async () => {
  const cuKey = process.env.ZAI_SEARCH_KEY;
  process.env.ZAI_SEARCH_KEY = 'test-zai-search-key-0123456789';
  try {
    const urlKhongModel = 'https://example.com/unrelated-page';
    const htmlKhongModel = '<html><body>Trang quang cao san pham khac, khong he nhac toi ma hang nay.</body></html>';
    const dauVao = {
      moTaKhach: 'Thiết bị đo model Z8888-X',
      model: 'Z8888-X',
    };
    const kqGoc = danhGiaDuBanChatB0(dauVao);
    const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
      cheDo: 'on',
      deps: {
        timWeb: async () => [],
        fetchImpl: taoFetchGia({ [urlKhongModel]: htmlKhongModel }),
        lookup: lookupCongKhaiGia,
        goiZai: async () => ({
          content: [
            {
              type: 'web_search_tool_result',
              content: [
                { title: 'Trang khong lien quan', url: urlKhongModel },
                { title: 'Link chet 404', url: 'https://example.com/404' },
              ],
            },
            {
              type: 'text',
              text: 'Thân thép không gỉ, kích thước 100x50mm, hoạt động bằng cảm ứng điện từ 24VDC, dùng đo áp suất.',
            },
          ],
        }),
      },
    });

    assert.deepEqual(kq.bonNetHinhDung, kqGoc.bonNetHinhDung, 'Khong duoc lay net khi nguon khong xac minh duoc model');
    assert.equal(kq.tranBacChoPhep, kqGoc.tranBacChoPhep);
    assert.ok(kq.cauHoiMoCua4So.length > 0);
    assert.equal(Object.keys(kq.tinHieuWebB0.netBoSungTuWeb).length, 0);
  } finally {
    if (cuKey === undefined) delete process.env.ZAI_SEARCH_KEY;
    else process.env.ZAI_SEARCH_KEY = cuKey;
  }
});

// ── Ca 6 (CA NGUOC BAT BUOC 3): Web trung ma model nhung tra net SAI loai hang -> chan mau thuan, van hoi khach ──
await test('Ca 6 (NGUOC): Web trung model nhung tra sai loai hang (loc khi vs ampli) -> chan net sai, van hoi khach', async () => {
  const urlNhieu = 'https://audio-shop.example.com/ar2000-amp';
  const htmlNhieu = `
    <html><body>
      <h1>SMC AR2000 Stereo Amplifier</h1>
      <p>Model AR2000 stereo audio amplifier with aluminum brushed chassis, 220V 150W, dimensions 430x120x300 mm, designed for hi-fi music playback.</p>
    </body></html>
  `;
  const dauVao = {
    moTaKhach: 'Bộ lọc khí nén SMC model AR2000',
    thuongHieu: 'SMC',
    model: 'AR2000',
  };
  const kqGoc = danhGiaDuBanChatB0(dauVao);
  const kq = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    deps: {
      timWeb: async () => [
        {
          tieuDe: 'SMC AR2000 Stereo Amplifier',
          url: urlNhieu,
          doanTrich: 'Model AR2000 stereo audio amplifier with aluminum brushed chassis, 220V 150W, dimensions 430x120x300 mm',
        },
      ],
      fetchImpl: taoFetchGia({ [urlNhieu]: htmlNhieu }),
      lookup: lookupCongKhaiGia,
      goiZai: async () => ({ content: [] }),
    },
  });

  assert.equal(kq.tinHieuWebB0.netSaiBiChan, true);
  assert.ok(kq.tinHieuWebB0.canhBaoMauThuan.length >= 1);
  assert.ok(!/chưa xác định|van điều áp/i.test(kq.tinHieuWebB0.truyVanDaDung.tenHang), 'Khong dua nhan mau thuan noi bo cua chuanHoaB0 vao tenHang');
  assert.deepEqual(kq.bonNetHinhDung, kqGoc.bonNetHinhDung, 'Net sai khong duoc bom vao bonNetHinhDung');
  assert.equal(Object.keys(kq.tinHieuWebB0.netBoSungTuWeb).length, 0);
  assert.ok(kq.cauHoiMoCua4So.length > 0);
});

// ── Ca 7: Loi mang / qua gio / het hanChotMs -> fail-open giong nhu chua co ──
await test('Ca 7: Loi mang hoac qua ngan sach hanChotMs -> fail-open, tra ket qua goc an toan', async () => {
  const dauVao = {
    moTaKhach: 'Van model ABC-123',
    model: 'ABC-123',
  };
  const kqGoc = danhGiaDuBanChatB0(dauVao);

  const kqLoi = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    deps: {
      timWeb: async () => { throw new Error('ECONNREFUSED'); },
      goiZai: async () => { throw new Error('ZAI_TIMEOUT'); },
    },
  });
  assert.deepEqual(kqLoi.bonNetHinhDung, kqGoc.bonNetHinhDung);
  assert.equal(kqLoi.tranBacChoPhep, kqGoc.tranBacChoPhep);

  let daGoiKhiHetGio = false;
  const kqHetGio = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'on',
    hanChotMs: Date.now() + 50,
    deps: {
      timWeb: async () => { daGoiKhiHetGio = true; return []; },
    },
  });
  assert.equal(daGoiKhiHetGio, false);
  assert.equal(kqHetGio.tinHieuWebB0.lyDoBoQua, 'HET_NGAN_SAC_THOI_GIAN');
  assert.deepEqual(kqHetGio.bonNetHinhDung, kqGoc.bonNetHinhDung);
});

// ── Ca 8: Cau tim sach 0 PII, che do shadow giu nguyen dau ra, va dau noi qua cua-vao-pheu.js ──
await test('Ca 8: Loc sach PII khoi cau tim, shadow giu nguyen dau ra goc, va cua-vao-pheu goi duoc qua tuy chon', async () => {
  const cauNhap = 'Công ty TNHH Minh An, SĐT 0909123456, mail a@b.vn, hóa đơn INV-9981, giá 1200 USD — Bơm định lượng Grundfos model DDA-7.5';
  const tv = rutTruyVanSachB0({ moTaKhach: cauNhap, thuongHieu: 'Grundfos', model: 'DDA-7.5' }, null);
  assert.equal(tv.thuongHieu, 'Grundfos');
  assert.equal(tv.model, 'DDA-7.5');
  assert.ok(!/Minh An|0909|INV-9981|1200|a@b\.vn/i.test(tv.tenHang), `Ten hang phai sach PII: "${tv.tenHang}"`);

  const chuTay = tayMaHsKhoiChu('HS code 8414.80.49 tariff ref 84148049');
  assert.equal(chuTay, '');
  assert.equal(tayMaHsKhoiChu('HS code 84.14'), '');
  assert.equal(tayMaHsKhoiChu('nhóm 8414 và mã 8414.8049'), 'và');

  // Ca kiem hoi quy loc PII kem chuanHoaB0 that (khach hang, MST, dia chi, gach dai)
  const mauPii = [
    {
      moTaKhach: 'Khách hàng Nguyễn Văn A, SĐT 0912345678, MST 0312345678 - Máy nén khí Atlas Copco GA22VSD',
      thuongHieu: 'Atlas Copco',
      model: 'GA22VSD',
      mongDoiBatDau: /^máy nén khí/i,
      camChua: /nguyễn|khách|2345678|0912|mst/i,
    },
    {
      moTaKhach: 'Công ty TNHH Hưng Phát, địa chỉ 45 Nguyễn Huệ, email info@hungphat.vn, SĐT 0987654321, MST 0102030405 - Bộ nguồn LED Mean Well LPV-60-12',
      thuongHieu: 'Mean Well',
      model: 'LPV-60-12',
      mongDoiBatDau: /^bộ nguồn led/i,
      camChua: /hưng phát|nguyễn huệ|info@|0987|0102030405/i,
    },
    {
      moTaKhach: 'Công ty TNHH ABC — Bơm định lượng Grundfos DDA-7.5',
      thuongHieu: 'Grundfos',
      model: 'DDA-7.5',
      mongDoiBatDau: /^bơm định lượng/i,
      camChua: /công ty|abc/i,
    },
    {
      moTaKhach: 'Khách hàng Trần Bình đặt hàng Van điện từ SMC VX212',
      thuongHieu: 'SMC',
      model: 'VX212',
      mongDoiBatDau: /^van điện từ/i,
      camChua: /trần bình|khách hàng/i,
    },
  ];
  for (const m of mauPii) {
    const b0 = chuanHoaB0({ moTaKhach: m.moTaKhach, thuongHieu: m.thuongHieu, model: m.model });
    const s = rutTruyVanSachB0({ moTaKhach: m.moTaKhach, thuongHieu: m.thuongHieu, model: m.model }, b0);
    assert.ok(m.mongDoiBatDau.test(s.tenHang), `Ten hang bi cat hong: "${s.tenHang}"`);
    assert.ok(!m.camChua.test(s.tenHang), `Ro PII vao ten hang: "${s.tenHang}"`);
  }

  const urlGrundfos = 'https://www.grundfos.com/products/dda-7-5';
  const htmlGrundfos = '<html><body>Grundfos DDA-7.5 dosing pump, PTFE diaphragm, 24W DC motor, dimensions 280x190x200 mm, used for chemical dosing.</body></html>';
  let bongGhiDuoc = null;
  const dauVao = { moTaKhach: 'Bơm định lượng Grundfos DDA-7.5', thuongHieu: 'Grundfos', model: 'DDA-7.5' };
  const kqGoc = danhGiaDuBanChatB0(dauVao);
  const kqShadow = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'shadow',
    deps: {
      timWeb: async () => [{
        tieuDe: 'Grundfos DDA-7.5 Dosing Pump',
        url: urlGrundfos,
        doanTrich: 'Grundfos DDA-7.5 dosing pump, PTFE diaphragm, 24W DC motor, dimensions 280x190x200 mm, used for chemical dosing.',
      }],
      fetchImpl: taoFetchGia({ [urlGrundfos]: htmlGrundfos }),
      lookup: lookupCongKhaiGia,
      goiZai: async () => ({ content: [] }),
      ghiBong: (dong) => { bongGhiDuoc = dong; },
    },
  });
  assert.deepEqual(kqShadow.bonNetHinhDung, kqGoc.bonNetHinhDung, 'Che do shadow KHONG duoc doi quyet dinh goc');
  assert.equal(kqShadow.tranBacChoPhep, kqGoc.tranBacChoPhep);
  assert.equal(bongGhiDuoc.tuDuNhờTraWeb, true);
  assert.equal(typeof kqShadow.tinHieuWebB0.thoiGianTungChangMs.tongMs, 'number');

  // Kiem cua-vao-pheu voi tuyChonTraWebB0={} khi co OFF khong duoc kich hoat tra web
  const kqRongTuyChon = await timTriThucKemCongVaPheu('Máy nén khí Atlas Copco GA22VSD', {
    kiemCongB0: true,
    thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
    tuyChonTraWebB0: {},
  });
  assert.equal(kqRongTuyChon.congBanChatB0.tinHieuWebB0, undefined, 'tuyChon={} khi co OFF tuyet doi khong bat tra web');

  // Kiem shadow tren cua-vao-pheu KHONG chan duong khach (tra ve ngay < 100ms du web mat 350ms)
  let bongNenXong = null;
  const tShadow0 = Date.now();
  const kqShadowKhongChan = await timTriThucKemCongVaPheu('Máy nén khí Atlas Copco GA22VSD', {
    kiemCongB0: true,
    thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
    tuyChonTraWebB0: {
      cheDo: 'shadow',
      deps: {
        timWeb: async () => {
          await new Promise((r) => setTimeout(r, 350));
          return [{
            tieuDe: 'Atlas Copco GA22VSD',
            url: urlGrundfos,
            doanTrich: 'Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel piping 1200x800mm used for compressed air.',
          }];
        },
        fetchImpl: taoFetchGia({
          [urlGrundfos]: '<html><body>Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel piping 1200x800mm used for compressed air.</body></html>',
        }),
        lookup: lookupCongKhaiGia,
        goiZai: async () => ({ content: [] }),
        ghiBong: (d) => { bongNenXong = d; },
      },
    },
  });
  const matMsDuongKhach = Date.now() - tShadow0;
  assert.ok(matMsDuongKhach < 200, `Shadow khong duoc chan duong khach (mat ${matMsDuongKhach} ms)`);
  assert.equal(kqShadowKhongChan.congBanChatB0.tinHieuWebB0, undefined);
  await new Promise((r) => setTimeout(r, 450));
  assert.equal(bongNenXong?.tuDuNhờTraWeb, true);

  // Kiem dau noi qua timTriThucKemCongVaPheu o che do on va tuyChon songSong=true
  const kqCuaVao = await timTriThucKemCongVaPheu('Máy nén khí Atlas Copco GA22VSD', {
    kiemCongB0: true,
    thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
    tuyChonTraWebB0: {
      cheDo: 'on',
      songSong: true,
      deps: {
        timWeb: async () => [{
          tieuDe: 'Atlas Copco GA22VSD',
          url: urlGrundfos,
          doanTrich: 'Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel piping 1200x800mm used for compressed air.',
        }],
        fetchImpl: taoFetchGia({
          [urlGrundfos]: '<html><body>Atlas Copco GA22VSD rotary screw air compressor 22kW stainless steel piping 1200x800mm used for compressed air.</body></html>',
        }),
        lookup: lookupCongKhaiGia,
        goiZai: async () => ({ content: [] }),
      },
    },
  });
  assert.equal(kqCuaVao.congBanChatB0.tranBacChoPhep, 8);
  assert.equal(kqCuaVao.congBanChatB0.tinHieuWebB0.loaiTinHieu, 'WEB_SIGNAL');
  assert.equal(kqCuaVao.congBanChatB0.tinHieuWebB0.thoiGianTungChangMs.songSong, true);
});

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
