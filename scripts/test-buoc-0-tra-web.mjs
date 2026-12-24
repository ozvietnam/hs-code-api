#!/usr/bin/env node
/**
 * scripts/test-buoc-0-tra-web.mjs — Cong kiem thu cho tra web Buoc 0 (#1830):
 * SearXNG (0 token) -> GLM (du phong) ngay truoc cong cham 4 net S1b.
 *
 * 100 phan tram tat dinh offline (tiem timWeb, fetchImpl, lookup, goiZai).
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

  // Tu khoa chung tu nam trong mot chu dai hon ("Polystyrene", "Billet") khong an mat ten hang; so chung tu, nguoi mua (ten, so tu dat) van bi chan nhu truoc
  for (const t of ['Polystyrene lumps', 'Máy hàn inverter 200A', 'Phôi billet thép', 'Hạt nhựa Polystyrene, trong suốt', 'Áo polo']) {
    assert.equal(rutTruyVanSachB0({ tenHang: t }).tenHang, t.replace(',', ''));
  }
  for (const c of ['PO-4500123', 'PO=88123', 'PO4512', 'PO - MINHPHATGIA', 'INV-2024-001', 'invoice-GD77', 'hoáđơn 12345', 'vậnđơn 12345', 'hợpđồng 12345', 'vận đơn THUGIA12345', 'bill THUGIA6780', 'đơn hàng - MINHPHATGIA']) {
    assert.equal(rutTruyVanSachB0({ tenHang: `Bép hàn ${c}` }).tenHang, 'Bép hàn', c);
  }
  assert.equal(rutTruyVanSachB0({ tenHang: 'Polystyrene khách Nguyễn Thử, 200 kg' }).tenHang, 'Polystyrene 200 kg');
  assert.equal(rutTruyVanSachB0({ tenHang: 'Khách hàng Trần Thử đặt hàng Polystyrene lumps' }).tenHang, 'Polystyrene lumps');
  for (const c of ['po ', 'polo ', 'hợp đồng số ']) {
    const t0 = Date.now();
    rutTruyVanSachB0({ tenHang: c.repeat(40000) });
    assert.ok(Date.now() - t0 < 2000, `40.000 tu lap "${c}" qua 2 giay`);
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

// ── Ca 11: Ban ghi bong ghi ro failOpen + lyDoFailOpen khi web loi / qua gio va khong doi quyet dinh goc ──
await test('Ca 11: Ban ghi bong ghi ro failOpen/lyDoFailOpen khi loi/qua gio va failOpen=false khi thanh cong', async () => {
  const dauVao = { moTaKhach: 'Bộ nguồn model MEANWELL-LRS-350-24', thuongHieu: 'MEANWELL', model: 'LRS-350-24' };
  const kqGoc = danhGiaDuBanChatB0(dauVao);
  const urlOk = 'https://www.meanwell.com/lrs-350-24';
  let dongOk = null;
  await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'shadow',
    deps: {
      timWeb: async () => [{
        tieuDe: 'MEANWELL LRS-350-24 Power Supply',
        url: urlOk,
        doanTrich: 'MEANWELL LRS-350-24 enclosed metal switching power supply 24VDC 350W dimensions 215x115x30mm used for industrial automation.',
      }],
      fetchImpl: taoFetchGia({
        [urlOk]: '<html><body>MEANWELL LRS-350-24 enclosed metal switching power supply 24VDC 350W dimensions 215x115x30mm used for industrial automation.</body></html>',
      }),
      lookup: lookupCongKhaiGia,
      goiZai: async () => ({ content: [] }),
      ghiBong: (d) => { dongOk = d; },
    },
  });
  assert.equal(dongOk?.failOpen, false);
  assert.equal(dongOk?.lyDoFailOpen, null);

  let dongLoi = null;
  const kqLoi = await danhGiaDuBanChatB0KemTraWeb(dauVao, {
    cheDo: 'shadow',
    hanMs: 600,
    songSong: false,
    deps: {
      timWeb: async () => {
        await new Promise((r) => setTimeout(r, 900));
        return [];
      },
      fetchImpl: taoFetchGia({}),
      lookup: lookupCongKhaiGia,
      goiZai: async () => ({ content: [] }),
      ghiBong: (d) => { dongLoi = d; },
    },
  });
  assert.deepEqual(kqLoi.bonNetHinhDung, kqGoc.bonNetHinhDung);
  assert.equal(kqLoi.tranBacChoPhep, kqGoc.tranBacChoPhep);
  assert.equal(dongLoi?.failOpen, true);
  assert.equal(dongLoi?.lyDoFailOpen, 'SEARXNG_QUA_GIO');
});

// ── Ca 12: Tong hop bao-cao-bong-tra-web-b0.js + phan biet hoa thuong co + loc ngay/kenh + L6 ──
await test('Ca 12: tongHopBongTraWebBuoc0 va cheDoCoTraWebBuoc0 tinh chuan kenh, failOpen, banChat va tu choi co chu thuong', async () => {
  const {
    cheDoCoTraWebBuoc0,
    tongHopBongTraWebBuoc0,
  } = require('../lib/tri-thuc/bao-cao-bong-tra-web-b0.js');

  assert.equal(cheDoCoTraWebBuoc0({}), 'off');
  assert.equal(cheDoCoTraWebBuoc0({ hs_buoc_0_tra_web: 'shadow' }), 'off');
  assert.equal(cheDoCoTraWebBuoc0({ HS_BUOC_0_TRA_WEB: 'shadow' }), 'shadow');
  assert.equal(cheDoCoTraWebBuoc0({ HS_BUOC_0_TRA_WEB: 'on' }), 'on');

  const mau = [
    {
      thoiDiem: '2026-12-08T10:00:00.000Z',
      coThuongHieu: true,
      coModel: true,
      truocDu2BanChat: false,
      sauDu2BanChat: true,
      tuDuNhờTraWeb: true,
      vanPhaiHoiKhach: false,
      tranBacTruoc: 4,
      tranBacSau: 8,
      kenhDaDung: ['searxng'],
      daGoiGlm: false,
      soNguonXacMinh: 2,
      netBoSung: ['chatLieu', 'congDung'],
      netSaiBiChan: false,
      soTienLeBiChan: 1,
      failOpen: false,
      lyDoFailOpen: null,
      ms: 420,
      thoiGianTungChangMs: { searxngTimMs: 180, minimaxTimMs: 0 },
    },
    {
      thoiDiem: '2026-12-09T02:00:00.000Z',
      coThuongHieu: false,
      coModel: true,
      truocDu2BanChat: false,
      sauDu2BanChat: false,
      tuDuNhờTraWeb: false,
      vanPhaiHoiKhach: true,
      tranBacTruoc: 2,
      tranBacSau: 2,
      kenhDaDung: ['minimax'],
      daGoiGlm: false,
      soNguonXacMinh: 0,
      netBoSung: [],
      netSaiBiChan: true,
      soTienLeBiChan: 0,
      failOpen: true,
      lyDoFailOpen: 'SEARXNG_QUA_GIO',
      ms: 1500,
      thoiGianTungChangMs: { searxngTimMs: 1100, minimaxTimMs: 320 },
    },
    {
      thoiDiem: '2026-12-09T02:10:00.000Z',
      coThuongHieu: false,
      coModel: false,
      truocDu2BanChat: false,
      sauDu2BanChat: false,
      tuDuNhờTraWeb: false,
      vanPhaiHoiKhach: true,
      tranBacTruoc: 0,
      tranBacSau: 0,
      kenhDaDung: [],
      daGoiGlm: false,
      soNguonXacMinh: 0,
      netBoSung: [],
      netSaiBiChan: false,
      soTienLeBiChan: 0,
      failOpen: true,
      lyDoFailOpen: 'TRA_WEB_LOI',
      ms: 85,
      thoiGianTungChangMs: { searxngTimMs: 0, minimaxTimMs: 0 },
    },
  ];

  const tong = tongHopBongTraWebBuoc0(mau);
  assert.equal(tong.soDong, 3);
  assert.equal(tong.theoKenh.searxng, 1);
  assert.equal(tong.theoKenh.minimax, 1);
  assert.equal(tong.theoKenh.khong_kenh, 1);
  assert.equal(tong.failOpen.soCaFailOpen, 2);
  assert.equal(tong.failOpen.tyLeFailOpen, 0.6667);
  assert.equal(tong.failOpen.theoLyDo.SEARXNG_QUA_GIO, 1);
  assert.equal(tong.failOpen.theoLyDo.TRA_WEB_LOI, 1);
  assert.equal(tong.banChat.tuDuNhoTraWeb, 1);
  assert.equal(tong.anToan.tongNguonXacMinh, 2);
  assert.equal(tong.anToan.netSaiBiChan, 1);
  assert.equal(tong.anToan.tongTienLeBiChan, 1);
  assert.equal(tong.ms.lonNhat, 1500);
  assert.equal(new RegExp('\\u0025').test(JSON.stringify(tong)), false);

  const locNgay = tongHopBongTraWebBuoc0(mau, { tu: '2026-12-09', den: '2026-12-09' });
  assert.equal(locNgay.soDong, 2);
  const locKenh = tongHopBongTraWebBuoc0(mau, { kenh: 'searxng' });
  assert.equal(locKenh.soDong, 1);
  assert.equal(locKenh.failOpen.soCaFailOpen, 0);
});

// ── Ca 13: Cua quan tri GET /api/dataset?resource=bong_buoc_0_tra_web + routes.json + CLI --json ──
await test('Ca 13: cua admin bong_buoc_0_tra_web (401/400/200 no-store), routes.json va CLI bao-cao-bong-buoc-0-tra-web.mjs', async () => {
  const { dataPath } = require('../lib/data-paths.js');
  const { TEP_SHADOW_TRA_WEB } = require('../lib/tri-thuc/bao-cao-bong-tra-web-b0.js');
  const routes = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'routes.json'), 'utf8'));
  const hasRewrite = (routes.rewrites || []).some(
    (r) => r.source === '/api/admin/bong-buoc-0-tra-web' && r.destination === '/api/dataset?resource=bong_buoc_0_tra_web',
  );
  assert.equal(hasRewrite, true, 'routes.json phai co rewrite /api/admin/bong-buoc-0-tra-web');

  const cuToken = process.env.HS_API_TOKEN;
  process.env.HS_API_TOKEN = 'test-tra-web-b0-token';
  const tepLog = dataPath(TEP_SHADOW_TRA_WEB);
  const datasetHandler = require('../api/dataset.js');
  const goiDataset = async (query = {}, headers = {}) => {
    let code = 200;
    let body = null;
    const h = {};
    const res = {
      setHeader(k, v) { h[String(k).toLowerCase()] = v; },
      status(c) { code = c; return this; },
      json(d) { body = d; return this; },
      end(d) { if (d) body = d; return this; },
    };
    await datasetHandler({ method: 'GET', url: '/api/dataset', query, headers }, res);
    return { code, h, json: body };
  };

  try {
    if (fs.existsSync(tepLog)) fs.unlinkSync(tepLog);
    const a401 = await goiDataset({ resource: 'bong_buoc_0_tra_web' });
    assert.equal(a401.code, 401);

    const auth = { authorization: 'Bearer test-tra-web-b0-token' };
    const a400Ngay = await goiDataset({ resource: 'bong_buoc_0_tra_web', tu: '09-12-2026' }, auth);
    const a400Kenh = await goiDataset({ resource: 'bong_buoc_0_tra_web', kenh: 'searxng;rm' }, auth);
    assert.equal(a400Ngay.code, 400);
    assert.equal(a400Kenh.code, 400);

    const aRong = await goiDataset({ resource: 'bong_buoc_0_tra_web' }, auth);
    assert.equal(aRong.code, 200);
    assert.equal(aRong.h['cache-control'], 'no-store');
    assert.equal(aRong.json.daCoDuLieu, false);
    assert.equal(aRong.json.soDong, 0);
    assert.equal(aRong.json.failOpen.tyLeFailOpen, null);

    const dongMau = [
      { thoiDiem: '2026-12-09T01:00:00.000Z', coThuongHieu: true, coModel: true, truocDu2BanChat: false, sauDu2BanChat: true, tuDuNhờTraWeb: true, vanPhaiHoiKhach: false, tranBacTruoc: 4, tranBacSau: 8, kenhDaDung: ['searxng'], daGoiGlm: false, soNguonXacMinh: 1, netBoSung: ['congDung'], netSaiBiChan: false, soTienLeBiChan: 0, failOpen: false, lyDoFailOpen: null, ms: 260, thoiGianTungChangMs: { searxngTimMs: 120, minimaxTimMs: 0 } },
      { thoiDiem: '2026-12-09T01:05:00.000Z', coThuongHieu: false, coModel: true, truocDu2BanChat: false, sauDu2BanChat: false, tuDuNhờTraWeb: false, vanPhaiHoiKhach: true, tranBacTruoc: 2, tranBacSau: 2, kenhDaDung: ['minimax'], daGoiGlm: false, soNguonXacMinh: 0, netBoSung: [], netSaiBiChan: false, soTienLeBiChan: 0, failOpen: true, lyDoFailOpen: 'MINIMAX_QUA_GIO', ms: 1200, thoiGianTungChangMs: { searxngTimMs: 900, minimaxTimMs: 250 } },
    ];
    fs.mkdirSync(path.dirname(tepLog), { recursive: true });
    fs.writeFileSync(tepLog, `${dongMau.map((d) => JSON.stringify(d)).join('\n')}\n`, 'utf8');

    const a200 = await goiDataset({ resource: 'bong_buoc_0_tra_web', tu: '2026-12-09', den: '2026-12-09' }, auth);
    assert.equal(a200.code, 200);
    assert.equal(a200.h['cache-control'], 'no-store');
    assert.equal(a200.json.daCoDuLieu, true);
    assert.equal(a200.json.soDong, 2);
    assert.equal(a200.json.theoKenh.searxng, 1);
    assert.equal(a200.json.theoKenh.minimax, 1);
    assert.equal(a200.json.failOpen.soCaFailOpen, 1);
    assert.equal(a200.json.failOpen.tyLeFailOpen, 0.5);

    const a200Kenh = await goiDataset({ resource: 'bong_buoc_0_tra_web', kenh: 'minimax' }, auth);
    assert.equal(a200Kenh.code, 200);
    assert.equal(a200Kenh.json.soDong, 1);
    assert.equal(a200Kenh.json.failOpen.soCaFailOpen, 1);

    const cli = spawnSync(process.execPath, ['scripts/bao-cao-bong-buoc-0-tra-web.mjs', '--tu=2026-12-09', '--json'], {
      cwd: process.cwd(),
      env: { ...process.env },
      input: '',
      encoding: 'utf8',
    });
    assert.equal(cli.status, 0, cli.stderr);
    const parsedCli = JSON.parse(cli.stdout);
    assert.equal(parsedCli.soDong, 2);
    assert.equal(parsedCli.failOpen.soCaFailOpen, 1);
  } finally {
    if (fs.existsSync(tepLog)) fs.unlinkSync(tepLog);
    if (cuToken === undefined) delete process.env.HS_API_TOKEN;
    else process.env.HS_API_TOKEN = cuToken;
  }
});

// ── Ca 14: 10 luot lien tiep timTriThucKemCongVaPheu che do shadow nhanh va khop SHA-256 che do off ──
await test('Ca 14: 10 luot shadow lien tiep tren timTriThucKemCongVaPheu < 1000ms va khop SHA-256 ban off', async () => {
  const kqOff = await timTriThucKemCongVaPheu('Máy nén khí Atlas Copco GA22VSD', {
    kiemCongB0: true,
    thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
    tuyChonTraWebB0: { cheDo: 'off' },
  });
  const shaOff = sha256(kqOff);
  const depsCham = {
    timWeb: async () => {
      await new Promise((r) => {
        const timer = setTimeout(r, 300);
        if (typeof timer.unref === 'function') timer.unref();
      });
      return [];
    },
    fetchImpl: taoFetchGia({}),
    lookup: lookupCongKhaiGia,
    goiZai: async () => ({ content: [] }),
    ghiBong: () => {},
  };

  const t0 = Date.now();
  for (let i = 0; i < 10; i++) {
    const kqShadow = await timTriThucKemCongVaPheu('Máy nén khí Atlas Copco GA22VSD', {
      kiemCongB0: true,
      thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
      tuyChonTraWebB0: { cheDo: 'shadow', deps: depsCham },
    });
    assert.equal(sha256(kqShadow), shaOff, `Luot shadow ${i + 1} khong duoc lech SHA-256 so voi ban off`);
  }
  const tongMs = Date.now() - t0;
  assert.ok(tongMs < 1000, `10 luot shadow timTriThucKemCongVaPheu qua cham (${tongMs} ms, nguong < 1000 ms)`);
});

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
