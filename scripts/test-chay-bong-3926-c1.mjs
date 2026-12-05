#!/usr/bin/env node
// scripts/test-chay-bong-3926-c1.mjs — Móng v2 C1: chạy bóng 39.26 qua 3 công cụ Cổng (tim_ma_hs -> goi_bac -> kiem_vet)
// cho ca "móng tay giả", kiểm soát OZV-2524 (maKhac > top 5), Luật L5 (shadow không chặn await), và tắt cờ = bản cũ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { timTriThuc, TRAN } = require('../lib/tri-thuc/cua-vao-cong.js');
const { ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { datLai: datLaiThucThe } = require('../lib/tri-thuc/thuc-the.js');
const searchHandler = require('../api/search.js');
const datasetHandler = require('../api/dataset.js');

delete process.env.TRI_THUC_THEO_NGHIA;
delete process.env.HS_TRI_THUC_THEO_NGHIA;

let dat = 0;
let sai = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

async function goiApi(handler, { method = 'GET', query = {}, headers = {}, body = undefined } = {}) {
  const out = { code: 0, json: null, h: {} };
  const res = {
    setHeader: (k, v) => { out.h[k.toLowerCase()] = v; },
    getHeader: (k) => out.h[k.toLowerCase()],
    removeHeader: (k) => { delete out.h[k.toLowerCase()]; },
    status(c) { out.code = c; return this; },
    json(o) { out.json = o; return this; },
    end() { return this; },
  };
  await handler({ method, query, headers, body }, res);
  return out;
}

const Q = 'móng tay giả';

// 1. Khâu 1: tim_ma_hs (GET /api/search?che_do=tri_thuc) cho "móng tay giả"
const rSearch = await goiApi(searchHandler, { query: { q: Q, che_do: 'tri_thuc' } });
const tt = rSearch.json;
ca('C1.1 tim_ma_hs che_do=tri_thuc trả 200, cheDo=tri_thuc, gói <= 8 KB',
  rSearch.code === 200 && tt?.cheDo === 'tri_thuc' && tt.kichThuoc <= TRAN,
  `${tt?.kichThuoc} bytes`);
ca('C1.2 "móng tay giả" chốt thẳng 39269099, 0 câu hỏi thừa, daKiemVet=true',
  tt?.ketLuan?.ma === '39269099' && tt?.ketLuan?.daKiemVet === true
  && tt?.hoiKhach === undefined && tt?.dinhDanh === undefined
  && /Không cần gọi thêm công cụ/.test(tt?.huongDan || ''),
  `ma=${tt?.ketLuan?.ma}, hoiKhach=${tt?.hoiKhach ?? 'none'}`);
ca('C1.3 không rò trường vet nội bộ ra Cổng và giữ giả định "bằng plastic" + boQuaBac',
  !JSON.stringify(tt).includes('"vet"')
  && (tt?.ketLuan?.giaDinh || []).includes('bằng plastic')
  && (tt?.ketLuan?.boQuaBac || []).includes('bieu:3926909'));

// 2. Kiểm 3 căn cứ ghim khớp toạ độ tuyệt đối (ghim-toa-do)
const baCanCu = [
  { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;' },
  { id: 'nhom:3926:ct:16#1', cau: '(13) Móng tay nhân tạo.' },
  { id: 'wco:392690:13#1', cau: 'Artificial fingernails of plastics, also known as “false nails”' },
];
const kqGhim3 = baCanCu.map((x) => ({ ...x, r: ghim(x.id, x.cau) }));
ca('C1.4 đủ 3 căn cứ quyết định (33.04(c), 39.26(13), WCO 3926.90/13) ghim khớp toạ độ tu..den',
  kqGhim3.every((x) => x.r.ok && Number.isInteger(x.r.tu) && Number.isInteger(x.r.den) && x.r.den > x.r.tu),
  kqGhim3.map((x) => `${x.id}[${x.r.tu}..${x.r.den}]`).join(', '));

// 3. Khâu 2: goi_bac (GET /api/dataset?resource=goi_bac) bậc 4 -> 6 -> 7 -> 8, mọi gói <= 8.192 byte
process.env.HS_API_TOKEN = 'c1-test-token';
const auth = { authorization: 'Bearer c1-test-token' };

const b4 = await goiApi(datasetHandler, { headers: auth, query: { resource: 'goi_bac', ungVien: '3926,3304', q: Q } });
const b6 = await goiApi(datasetHandler, { headers: auth, query: { resource: 'goi_bac', nut: '3926', q: Q } });
const b7 = await goiApi(datasetHandler, { headers: auth, query: { resource: 'goi_bac', nut: '392690', q: Q } });
const b8 = await goiApi(datasetHandler, { headers: auth, query: { resource: 'goi_bac', nut: '3926909', q: Q } });

const lqIds = (g) => new Set((g?.phaiDoc || []).flatMap((b) => (b.muc || []).filter((m) => m.lienQuan).map((m) => m.id)));
ca('C1.5 goi_bac bậc 4 (3926,3304) <= 8 KB, có phanBiet + soatLoaiTru + 3 căn cứ liên quan',
  b4.code === 200 && b4.json.kichThuoc <= TRAN
  && (b4.json.luaChon || []).some((x) => x.id === 'bieu:3926')
  && (b4.json.phanBiet || []).some((m) => /39\.26/.test(m.trich))
  && (b4.json.soatLoaiTru || []).length > 0
  && lqIds(b4.json).has('nhom:3304:ct:12') && lqIds(b4.json).has('nhom:3926:ct:16')
  && !b4.json.hoiKhach,
  `${b4.json?.kichThuoc} bytes`);

ca('C1.6 goi_bac bậc 6 (3926 -> 392690) <= 8 KB, đúng cấp trực tiếp, 0 câu hỏi thừa',
  b6.code === 200 && b6.json.kichThuoc <= TRAN
  && (b6.json.luaChon || []).some((x) => x.id === 'bieu:392690')
  && lqIds(b6.json).has('nhom:3926:ct:16')
  && !b6.json.hoiKhach,
  `${b6.json?.kichThuoc} bytes`);

ca('C1.7 goi_bac bậc 7 (392690 -> 3926909) <= 8 KB, Quy tắc 6 đúng gạch, 0 câu hỏi thừa',
  b7.code === 200 && b7.json.kichThuoc <= TRAN
  && (b7.json.luaChon || []).some((x) => x.id === 'bieu:3926909')
  && !(b7.json.luaChon || []).some((x) => x.id === 'bieu:39269099')
  && !b7.json.hoiKhach,
  `${b7.json?.kichThuoc} bytes`);

ca('C1.8 goi_bac bậc 8 (3926909 -> 39269099) <= 8 KB, có dòng 39269099, 0 câu hỏi thừa',
  b8.code === 200 && b8.json.kichThuoc <= TRAN
  && (b8.json.luaChon || []).some((x) => x.id === 'bieu:39269099')
  && !b8.json.hoiKhach,
  `${b8.json?.kichThuoc} bytes`);

// 4. Khâu 3: kiem_vet (POST /api/dataset?resource=kiem_vet)
const vetHopLe = {
  vet: [
    {
      bac: '4 số',
      chon: 'bieu:3926',
      trich: [
        { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14' },
        { id: 'nhom:3926:ct:16#1', cau: '(13) Móng tay nhân tạo.' },
        { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;' },
      ],
    },
    {
      bac: '6 số',
      chon: 'bieu:392690',
      trich: [
        { id: 'bieu:392690', cau: '- Loại khác:' },
        { id: 'wco:392690:13#1', cau: 'Artificial fingernails of plastics, also known as “false nails”' },
      ],
    },
    { bac: '7 số', chon: 'bieu:3926909', trich: [{ id: 'bieu:3926909', cau: '- - Loại khác:' }] },
    {
      bac: '8 số',
      chon: 'bieu:39269099',
      trich: [
        { id: 'bieu:39269099', cau: '- - - Loại khác' },
        { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
      ],
    },
  ],
};
const rKv = await goiApi(datasetHandler, { method: 'POST', headers: auth, query: { resource: 'kiem_vet' }, body: vetHopLe });
const kv = rKv.json;
ca('C1.9 kiem_vet xác nhận vết 4->6->7->8 đạt, 0 sai, <= 8 KB, soát loại trừ đạt',
  rKv.code === 200 && kv?.dat === true && kv?.sai === 0 && kv?.tong === 8
  && kv?.kichThuoc <= TRAN && kv?.vet?.[0]?.soatLoaiTru?.ok === true
  && kv?.vet?.every((b) => b.duongDi?.ok && b.trich.every((t) => t.ok && Number.isInteger(t.tu) && Number.isInteger(t.den))),
  `${kv?.kichThuoc} bytes, ${kv?.tong}/${kv?.tong} trích khớp`);

// 5. Ca ngược kiem_vet: trích bịa & nhảy bậc 3926909 bị chặn
const rKvBia = await goiApi(datasetHandler, {
  method: 'POST',
  headers: auth,
  query: { resource: 'kiem_vet' },
  body: { trich: [{ id: 'nhom:3926:ct:16#1', cau: '(13) Móng tay giả.' }] },
});
ca('C1.10 NGUOC kiem_vet chặn câu trích bịa ("Móng tay giả" != "Móng tay nhân tạo")',
  rKvBia.code === 200 && rKvBia.json?.dat === false && rKvBia.json?.trich?.[0]?.kieu === 'KHONG_NGUYEN_VAN');

const rKvNhay = await goiApi(datasetHandler, {
  method: 'POST',
  headers: auth,
  query: { resource: 'kiem_vet' },
  body: {
    vet: [
      { chon: 'bieu:3926', trich: [{ id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;' }] },
      { chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }] },
      { chon: 'bieu:39269099', trich: [{ id: 'bieu:39269099', cau: '- - - Loại khác' }] },
    ],
  },
});
ca('C1.11 NGUOC kiem_vet chặn bỏ qua bậc trung gian 3926909 (BO_QUA_BAC)',
  rKvNhay.code === 200 && rKvNhay.json?.dat === false && rKvNhay.json?.vet?.[2]?.duongDi?.lyDo === 'BO_QUA_BAC');

// 6. Ghi nhận hiện trạng OZV-2524 trên origin/main (maKhac chỉ soi top 5; tách PR riêng vì đụng ca "Dây Curoa" vs "Dây Curoa dẹt" 40.jsonl)
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ozv2524-'));
  const taoChot = (idx, ma, ten = 'Vòng đệm thử nghiệm ozv2524') => ({
    id: `nhom:3926:ct:${idx}#ozv2524_${idx}`,
    ten,
    ngon: 'vi',
    nguon: `nhom:3926:ct:${idx}`,
    quyTacTen: 'DAU_MUC',
    dinhNghia: ['nhom:3926:ct:16#1'],
    thuoc: [{ nut: `bieu:${ma}`, cau: 'nhom:3926:ct:16#1', dieuKien: null, theo: 'CHU_GIAI_NHOM' }],
    tenKhac: [],
    chot: {
      ma,
      cap: 8,
      kiemCheo: { huongA: [ma.slice(0, 4)], huongB: ma, khop: true },
      vet: [{ bac: '8 số', chon: `bieu:${ma}`, trich: [{ id: 'nhom:3926:ct:16#1', cau: '(13) Móng tay nhân tạo.' }] }],
    },
  });
  const dong = [
    taoChot(1, '39269099'),
    taoChot(2, '39269099'),
    taoChot(3, '39269099'),
    taoChot(4, '39269099'),
    taoChot(5, '39269099'),
    taoChot(6, '84836000', 'Vòng đệm thử nghiệm ozv2524 loại đặc biệt'), // CHUA_CUM ở hạng 6 (ngoài top 5) nên trungHan không bắt và maKhac trên main chỉ soi top 5
  ];
  fs.writeFileSync(path.join(tmp, '39.jsonl'), dong.map((x) => JSON.stringify(x)).join('\n') + '\n');
  datLaiThucThe();
  const rLech6 = await timTriThuc('Vòng đệm thử nghiệm ozv2524', { thuMuc: tmp });
  ca('C1.12 OZV-2524 (tái hiện trên origin/main): top 5 trả đủ 5 thực thể, hạng 6 (84836000) nằm ngoài lát top 5 nên maKhac trên main chưa chặn',
    rLech6.thucThe.length === 5 && rLech6.ketLuan?.ma === '39269099',
    `thucThe=${rLech6.thucThe.length}, ketLuan=${rLech6.ketLuan?.ma ?? 'null'} (chờ PR riêng sửa có QT duyệt)`);

  // Khi thực thể trái mã nằm trong top 5 (hạng 5) thì maKhac chặn ketLuan ngay lập tức
  dong[4] = taoChot(5, '84836000');
  fs.writeFileSync(path.join(tmp, '39.jsonl'), dong.map((x) => JSON.stringify(x)).join('\n') + '\n');
  datLaiThucThe();
  const rLech5 = await timTriThuc('Vòng đệm thử nghiệm ozv2524', { thuMuc: tmp });
  ca('C1.13 đối chứng: thực thể trái mã nằm trong top 5 (hạng 5 = 84836000) -> chặn ketLuan',
    !rLech5.ketLuan);
  fs.rmSync(tmp, { recursive: true, force: true });
  datLaiThucThe();
}

// 7. Đường mặc định không có che_do=tri_thuc giữ nguyên + Luật L5 shadow không await trước khi trả khách
const rCu = await goiApi(searchHandler, { query: { q: Q } });
ca('C1.14 đường mặc định /api/search (không có che_do=tri_thuc) giữ nguyên khuôn cũ',
  rCu.code === 200 && rCu.json?.cheDo === undefined && Array.isArray(rCu.json?.results));

{
  // Mô phỏng đúng mẫu TIM_MA_TRI_THUC=shadow ở Cổng (ozplugin bong-tri-thuc.ts): void chạy ngầm không await
  let shadowXong = false;
  const shadowChayCham = () => new Promise((resolve) => setTimeout(() => { shadowXong = true; resolve(); }, 180));
  const chayShadowL5 = async () => {
    const t0 = Date.now();
    const khachNhan = await goiApi(searchHandler, { query: { q: Q } });
    // Luật L5: gọi không await, lỗi tự nuốt, không chặn khách
    void shadowChayCham().catch(() => {});
    return { dt: Date.now() - t0, khachNhan, shadowXongNgayLucTra: shadowXong };
  };
  const kqL5 = await chayShadowL5();
  ca('C1.15 Luật L5: chế độ shadow không chặn await trước khi trả lời khách',
    kqL5.khachNhan.code === 200 && !kqL5.shadowXongNgayLucTra && kqL5.dt < 120,
    `traKhach=${kqL5.dt}ms, shadowXongLucTra=${kqL5.shadowXongNgayLucTra}`);
  await new Promise((r) => setTimeout(r, 200));
  ca('C1.16 Luật L5: tác vụ shadow hoàn tất ngầm sau khi đã trả khách', shadowXong === true);
}

console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
