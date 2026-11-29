// scripts/test-tri-thuc-goi-bac.mjs — Móng v2 khâu 2 (M-87): gói luật theo bậc ≤ 8 KB. Ca thuận (móng tay giả đi trọn 4 bậc) và ca ngược.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { goiBac, TRAN } = require('../lib/tri-thuc/goi-bac.js');

let dat = 0; let sai = 0;
const ca = (ten, fn) => { try { fn(); dat++; } catch (e) { sai++; console.log('SAI', ten, '—', e.message); } };
const can = (dk, msg) => { if (!dk) throw new Error(msg); };
const lienQuan = (r) => new Set((r.phaiDoc || []).flatMap((b) => b.muc.filter((m) => m.lienQuan).map((m) => m.id)));
const ids = (r) => (r.luaChon || []).map((x) => x.id);
const Q = 'móng tay giả';

// 1. Bậc 4: hai nhóm ứng viên từ khâu 1 → có câu phân biệt 33.04/39.26 nguyên văn và câu chú giải gọi đích danh.
ca('bac4-ung-vien', () => {
  const r = goiBac({ ungVien: ['3926', '3304'], q: Q });
  can(ids(r).join() === 'bieu:3926,bieu:3304', ids(r).join());
  can(r.phanBiet?.some((m) => /bằng plastic, nhóm 39\.26/.test(m.trich)), JSON.stringify(r.phanBiet));
  const lq = lienQuan(r);
  can(lq.has('nhom:3926:ct:16') && lq.has('nhom:3304:ct:12'), [...lq].join());
  can(r.kichThuoc <= TRAN, `kichThuoc=${r.kichThuoc}`);
});
// 2–4. Các bậc dưới: dòng con TRỰC TIẾP (Quy tắc 6), đường tới 39269099 luôn nằm trong luaChon, căn cứ liên quan vẫn có.
for (const [nut, can1] of [['3926', 'bieu:392690'], ['392690', 'bieu:3926909'], ['3926909', 'bieu:39269099']]) {
  ca(`bac-duoi-${nut}`, () => {
    const r = goiBac({ nut, q: Q });
    can(ids(r).includes(can1), `${nut}: ${ids(r).join()}`);
    can(r.luaChon.every((x) => x.id.startsWith(`bieu:${nut}`) && x.chu), 'dong con phai nam duoi nut va co chu');
    can(lienQuan(r).has('nhom:3926:ct:16'), `${nut}: thieu cau (13) Mong tay nhan tao`);
    can(r.kichThuoc <= TRAN, `${nut}: kichThuoc=${r.kichThuoc}`);
  });
}
// 3'. Quy tắc 6: dưới 392690 chỉ là dòng gạch 2 (không kéo luôn dòng 8 số của nhóm gạch 3).
ca('chi-cap-ke-tiep', () => {
  const r = goiBac({ nut: '392690' });
  can(!ids(r).includes('bieu:39269099') && ids(r).includes('bieu:3926909'), ids(r).join());
});
// 5. Nút lá: không còn bậc dưới.
ca('nut-la', () => {
  const r = goiBac({ nut: '39269099' });
  can(r.la === true && ids(r).length === 0 && /lá/.test(r.huongDan), JSON.stringify(r).slice(0, 200));
});
// 6. Trần 8 KB trên nhóm nặng, và phần bớt phải ghi conLai (không bớt im lặng).
ca('tran-nhom-nang', () => {
  for (const nut of ['8471', '847130', '8517', '6204']) {
    const r = goiBac({ nut });
    can(r.kichThuoc <= TRAN, `${nut}: ${r.kichThuoc}`);
    can(r.phaiDoc.some((b) => b.conLai > 0) && /dayDu=1/.test(r.layDu), `${nut}: phai ghi conLai va cach lay du`);
  }
});
// 7. Một id chỉ đưa một lần trong gói.
ca('khong-lap-id', () => {
  const r = goiBac({ ungVien: ['3926', '3304'], q: Q });
  const tat = r.phaiDoc.flatMap((b) => b.muc.map((m) => m.id));
  can(tat.length === new Set(tat).size, 'co id lap');
});
// 8. Ngược: nút sai khuôn, nút không có, ứng viên không có, đầu vào rỗng.
ca('dau-vao-sai', () => {
  can(goiBac({ nut: '84' }).loi, 'ma 2 so phai loi');
  can(goiBac({ nut: 'bieu:99999999' }).loi, 'nut khong ton tai phai loi');
  can(goiBac({ ungVien: ['9999'] }).loi, 'ung vien khong ton tai phai loi');
  can(goiBac({}).loi, 'rong phai loi');
});
// 9. Cửa API: GET /api/goi-bac (dataset?resource=goi_bac) — có khoá 200, không khoá 401, thiếu tham số 400.
ca('cua-api', () => {
  process.env.HS_API_TOKEN = 'khoa-thu';
  const handler = require('../api/dataset.js');
  const goi = (headers, query) => {
    const out = { code: 0, json: null, h: {} };
    const res = {
      setHeader: (k, v) => { out.h[k.toLowerCase()] = v; }, getHeader: (k) => out.h[k.toLowerCase()],
      status(c) { out.code = c; return this; }, json(o) { out.json = o; return this; }, end() { return this; },
    };
    handler({ method: 'GET', query: { resource: 'goi_bac', ...query }, headers }, res);
    return out;
  };
  const tot = goi({ authorization: 'Bearer khoa-thu' }, { nut: '392690', q: Q });
  can(tot.code === 200 && tot.json?.luaChon?.length === 8, `${tot.code} ${JSON.stringify(tot.json).slice(0, 200)}`);
  const bac4 = goi({ authorization: 'Bearer khoa-thu' }, { ungVien: '3926,3304', q: Q });
  can(bac4.code === 200 && bac4.json?.phanBiet?.length >= 1, `${bac4.code}`);
  can(goi({}, { nut: '392690' }).code === 401, 'khong khoa phai 401');
  can(goi({ authorization: 'Bearer khoa-thu' }, {}).code === 400, 'thieu tham so phai 400');
});

console.log(`test-tri-thuc-goi-bac: ${dat}/${dat + sai} ca dat`);
if (sai) process.exit(1);
