import './test-isolate-data.mjs';
// scripts/test-tri-thuc-goi-bac.mjs — Móng v2 khâu 2 (M-87): gói luật theo bậc ≤ 8 KB. Ca thuận (móng tay giả đi trọn 4 bậc) và ca ngược.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { goiBac, TRAN, datLaiGoiBac } = require('../lib/tri-thuc/goi-bac.js');
const { chu, nap, datNguonChu } = require('../lib/tri-thuc/ghim-toa-do.js');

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
    const conLai = r.phaiDoc.some((b) => b.conLai > 0) || Object.values(r.phaiDocConLai || {}).some((n) => n > 0);
    can(conLai && /dayDu=1/.test(r.layDu), `${nut}: phai ghi conLai va cach lay du`);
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
  // Bậc Chương có bộ chọn riêng ({ chuong }): nut 2 số vẫn là lỗi như trước, mã 3 số cũng lỗi.
  can(goiBac({ nut: '84' }).loi, 'ma 2 so phai loi');
  can(goiBac({ nut: '840' }).loi, 'ma 3 so phai loi');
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


// ---------- M-87 khâu 2: bậc 4 mang câu loại trừ, bậc 6/8 mang điểm mơ hồ đã đọc ----------
const tatCaCau = (r) => Object.assign({}, ...(r.soatLoaiTru || []).map((b) => b.cau));
const CAMERA = 'Nắp bảo vệ camera của máy gắn chip SMT, bằng plastic, 10x7cm';
// 10. Bậc 4 một ứng viên 3926: gói có Chú giải 2(s) Chương 39 (loại hàng Phần XVI) và câu dẫn "Chương này không bao gồm".
ca('bac4-loai-tru-chuong-39', () => {
  const r = goiBac({ ungVien: ['3926'], q: CAMERA });
  const c = tatCaCau(r);
  can('chuong:39:cg:2:s' in c && 'chuong:39:cg:2' in c && /không bao gồm/.test(c['chuong:39:cg:2']), Object.keys(c).join());
  can(r.soatLoaiTru.some((b) => b.goc === 'phan:VII'), 'thieu chu giai loai tru cua Phan VII');
  can(/soát loại trừ TRƯỚC/.test(r.huongDan) && /kiem_vet/.test(r.huongDan), 'huongDan phai doi trich cau loai tru');
  can(r.kichThuoc <= TRAN, `kichThuoc=${r.kichThuoc}`);
});
// 11. Câu loại trừ trỏ sang Phần có ứng viên khác (3926 ↔ 8479): đủ chữ câu (s), kèm chú giải đích Phần XVI (Chú giải 2 bộ phận máy)
//     và câu loại trừ ngược của Phần XVI về Chương 39 (1(g) hàng tương tự bằng plastic).
ca('bac4-chu-giai-dich-phan-xvi', () => {
  const r = goiBac({ ungVien: ['3926', '8479'], q: CAMERA });
  const c = tatCaCau(r);
  can(/Phần XVI \(máy/.test(c['chuong:39:cg:2:s'] || ''), `(s) phai du chu: ${c['chuong:39:cg:2:s']}`);
  can(/bằng plastic/.test(c['phan:XVI:cg:1:g'] || ''), `1(g) Phan XVI phai du chu: ${c['phan:XVI:cg:1:g']}`);
  const d = (r.chuGiaiDich || []).find((x) => x.den === 'phan:XVI');
  can(d && d.vi === 'CO_UNG_VIEN' && d.tu.includes('chuong:39:cg:2:s'), JSON.stringify(r.chuGiaiDich || null).slice(0, 300));
  can(Object.keys(d.cau).some((k) => k.startsWith('phan:XVI:cg:2:b')) && /bộ phận/.test(d.cau['phan:XVI:cg:2'] || ''), Object.keys(d.cau).join());
  can(r.kichThuoc <= TRAN, `kichThuoc=${r.kichThuoc}`);
});
// 12. Ngược — trần 8 KB không bao giờ bỏ câu loại trừ: 5 ứng viên ở 5 Phần, mọi câu loại trừ của mọi ứng viên vẫn có id trong gói.
ca('bac4-khong-bo-cau-loai-tru', () => {
  const { loaiTruRa } = require('../lib/tri-thuc/loai-tru.js');
  const ds = ['3926', '8479', '4016', '9403', '7326'];
  const r = goiBac({ ungVien: ds, q: CAMERA });
  const c = tatCaCau(r);
  const thieu = ds.flatMap((m) => loaiTruRa(m).map((x) => x.id)).filter((id) => !(id in c));
  can(!thieu.length, `bo mat: ${thieu.slice(0, 5).join()}`);
  can(r.kichThuoc <= TRAN, `kichThuoc=${r.kichThuoc}`);
});
// 13. Bậc 6/8: gói chọn con của 392690 có điểm mơ hồ "dùng cho công nghiệp" (3926.90.5 vs 3926.90.9), kết luận người đọc, câu hỏi khách.
ca('chon-con-diem-mo-ho-cong-nghiep', () => {
  const r = goiBac({ nut: '392690', q: 'Tủ đựng linh kiện, ốc vít bằng nhựa, 60 ngăn kéo' });
  const m = (r.diemMoHo || []).find((x) => /dùng cho công nghiệp/.test(x.van) && /3926\.90\.9/.test(x.van));
  can(m && m.ketLuan === 'CHƯA ĐỦ DỮ KIỆN' && m.hoiKhach && m.luat, JSON.stringify(r.diemMoHo || null).slice(0, 300));
  can(/hoiKhach/.test(r.huongDan) && /Loại khác/.test(r.huongDan), 'huongDan phai noi ro hoi khach / khong mac dinh Loai khac');
  can(r.luaChon.length === 8 && r.kichThuoc <= TRAN, `luaChon=${r.luaChon.length} kichThuoc=${r.kichThuoc}`);
});
// 14. Bậc 8: điều kiện của từng dòng con gắn vào luaChon (3926.90.53 băng truyền …), có nguồn câu luật mô tả.
ca('chon-con-dieu-kien', () => {
  const r = goiBac({ nut: '3926905' });
  const l = r.luaChon.find((x) => x.id === 'bieu:39269053');
  can(l && l.dieuKien && l.dieuKien.some((d) => /băng truyền/.test(d) && /nhom:3926:ct:9#1/.test(d)), JSON.stringify(l));
  can(r.kichThuoc <= TRAN, `kichThuoc=${r.kichThuoc}`);
  // dòng "Của hàng hóa thuộc phân nhóm 8479.89.10": điều kiện kèm nguyên văn dòng 8479.89.10 (máy gắn linh kiện lên mạch in)
  const b = goiBac({ nut: '847990' }).luaChon.find((x) => x.id === 'bieu:84799010');
  can(b && b.dieuKien && b.dieuKien.some((d) => /bieu:84798910#1 “- - - Thiết bị tự động sắp đặt/.test(d)), JSON.stringify(b));
});
// 15. Ngược: chương chưa có hồ sơ đọc một lần → không sinh diemMoHo, không thêm lời hướng dẫn hồ sơ; 4 → 6 vẫn đủ dòng con.
// Tự tìm nhóm 4 số có dòng con thuộc chương chưa có `data/ho-so-ma/doc-mot-lan/<ch>/chuong.json` để không gãy khi đọc thêm chương mới (#2625 Ch.62);
// khi cả 97 chương (01..98 trừ 77) đều đã có hồ sơ, tạm giả lập Chương 01 chưa đọc qua `ho-so-doc.datLai()` để giữ nguyên độ phủ kiểm chứng.
ca('chon-con-khong-ho-so', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { fileURLToPath } = require('node:url');
  const { datLai } = require('../lib/tri-thuc/ho-so-doc.js');
  const goc = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dong = fs.readFileSync(path.join(goc, 'data/luat-goc/bieu.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const coCon = new Set(dong.filter((o) => /^bieu:\d{5,8}$/.test(o.id)).map((o) => o.id.slice(5, 9)));
  const nutChuaDoc = [...coCon].sort().find((m4) => !fs.existsSync(path.join(goc, 'data/ho-so-ma/doc-mot-lan', m4.slice(0, 2), 'chuong.json')));
  const check = (m4) => {
    const r = goiBac({ nut: m4 });
    can(!r.diemMoHo && !r.giaiChong && !r.luaChon.some((l) => l.dieuKien) && !/diemMoHo/.test(r.huongDan), `${m4}: ${JSON.stringify(r).slice(0, 200)}`);
    can(r.luaChon.length > 0 && r.kichThuoc <= TRAN, `${m4}: luaChon=${r.luaChon.length}`);
  };
  if (nutChuaDoc) check(nutChuaDoc);
  const gocExists = fs.existsSync;
  const mau01 = path.join('doc-mot-lan', '01');
  datLai();
  fs.existsSync = (p) => (String(p).includes(mau01) ? false : gocExists.call(fs, p));
  try {
    check('0101');
  } finally {
    fs.existsSync = gocExists;
    datLai();
  }
  // Chiều thuận đối chứng: nhóm đã có hồ sơ đọc một lần (392690) phải sinh diemMoHo hoặc dieuKien.
  const co = goiBac({ nut: '392690' });
  can((co.diemMoHo && co.diemMoHo.length > 0) || co.luaChon.some((l) => l.dieuKien), '392690 da doc phai co diemMoHo/dieuKien');
});

// 16. Mở nút :tdN (TIEU_DE_QUOC_GIA) — ca khoan H2 "Van điện từ 6V": 8481 → 848180 → 848180:td6 → 848180:td6:td6 → 84818099.
ca('nut-tdN-van-dien-tu-6v', () => {
  const qH2 = 'Van điện từ 6V';
  const b848180 = goiBac({ nut: '848180', q: qH2 });
  can(ids(b848180).includes('bieu:848180:td6'), `thieu :td6 trong 848180: ${ids(b848180).join()}`);
  const bTd6 = goiBac({ nut: 'bieu:848180:td6', q: qH2 });
  can(!bTd6.loi && ids(bTd6).includes('bieu:848180:td6:td6') && bTd6.kichThuoc <= TRAN, JSON.stringify(bTd6).slice(0, 300));
  // chấp nhận không tiền tố "bieu:" và có dấu chấm phần số
  const bTd6KhongTienTo = goiBac({ nut: '848180:td6', q: qH2 });
  const bTd6Cham = goiBac({ nut: '8481.80:td6', q: qH2 });
  can(bTd6KhongTienTo.nut === 'bieu:848180:td6' && bTd6Cham.nut === 'bieu:848180:td6', 'chuan hoa ma :td6');
  const bTd6Td6 = goiBac({ nut: 'bieu:848180:td6:td6', q: qH2 });
  can(!bTd6Td6.loi && ids(bTd6Td6).includes('bieu:84818099') && ids(bTd6Td6).includes('bieu:84818098'), ids(bTd6Td6).join());
  const bLa = goiBac({ nut: '84818099', q: qH2 });
  can(bLa.la === true && ids(bLa).length === 0, '84818099 la nut la');
  // gói đủ bậc 6–8 (du=true) cứu sạch dieuKienConLai của 8481
  const b8481Tat = goiBac({ nut: '8481', q: qH2, du: false });
  const b8481Bat = goiBac({ nut: '8481', q: qH2, du: true });
  can(b8481Tat.dieuKienConLai > 0 && !b8481Bat.dieuKienConLai, `tat=${b8481Tat.dieuKienConLai} bat=${b8481Bat.dieuKienConLai}`);
});

// 17. API /api/goi-bac hỗ trợ ?nut=bieu:848180:td6, ?du=1/0 và từ chối giá trị ?du lạ (400).
ca('cua-api-tdN-va-du', () => {
  const tokenCu = process.env.HS_API_TOKEN;
  process.env.HS_API_TOKEN = 'khoa-thu';
  try {
    const handler = require('../api/dataset.js');
    const goi = (query) => {
      const out = { code: 0, json: null, h: {} };
      const res = {
        setHeader: (k, v) => { out.h[k.toLowerCase()] = v; }, getHeader: (k) => out.h[k.toLowerCase()],
        status(c) { out.code = c; return this; }, json(o) { out.json = o; return this; }, end() { return this; },
      };
      handler({ method: 'GET', query: { resource: 'goi_bac', ...query }, headers: { authorization: 'Bearer khoa-thu' } }, res);
      return out;
    };
    const rTd = goi({ nut: 'bieu:848180:td6', q: 'Van điện từ 6V' });
    can(rTd.code === 200 && (rTd.json?.luaChon || []).some((x) => x.id === 'bieu:848180:td6:td6'), `code=${rTd.code}`);
    const rDu = goi({ nut: '8481', q: 'Van điện từ 6V', du: '1' });
    can(rDu.code === 200 && !rDu.json?.dieuKienConLai, `code=${rDu.code} dkConLai=${rDu.json?.dieuKienConLai}`);
    const rDuTat = goi({ nut: '8481', q: 'Van điện từ 6V', du: '0' });
    can(rDuTat.code === 200 && rDuTat.json?.dieuKienConLai > 0, `du=0 dkConLai=${rDuTat.json?.dieuKienConLai}`);
    const rDuSai = goi({ nut: '8481', du: 'abc' });
    can(rDuSai.code === 400, `du=abc phai 400, nhan ${rDuSai.code}`);
  } finally {
    if (tokenCu === undefined) delete process.env.HS_API_TOKEN;
    else process.env.HS_API_TOKEN = tokenCu;
  }
});

// 18. Hồ sơ nút :tdN: bảo toàn nguyên vẹn mốc Ch.01–97 (#2765: 201 nút :tdN, 872 bản ghi gắn tại :tdN, 1.453 mở khoá dưới cha :tdN)
//     và bổ sung phần Chương 98 (#2727: 133 nút :tdN, +188 tại :tdN, +268 dưới cha :tdN) → toàn biểu 334 nút :tdN, 1.060 gắn tại :tdN và 1.721 mở khoá dưới cha :tdN.
ca('ho-so-nut-cuu-ban-ghi-tdN', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { fileURLToPath } = require('node:url');
  const { hoSoNut } = require('../lib/tri-thuc/ho-so-doc.js');
  const goc = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const bieu = fs.readFileSync(path.join(goc, 'data/luat-goc/bieu.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const conMap = new Map();
  for (const o of bieu) { if (o.cha) { if (!conMap.has(o.cha)) conMap.set(o.cha, []); conMap.get(o.cha).push(o.id); } }
  const tdNodes = bieu.filter((o) => /:td\d+/.test(o.id));
  const tdSet = new Set(tdNodes.map((o) => o.id));
  let td01_97 = 0; let moHo01_97 = 0; let gc01_97 = 0; let dkTd01_97 = 0; let dkCon01_97 = 0;
  let moHo = 0; let giaiChong = 0; let dieuKienTaiTd = 0; let dieuKienConDuoiTd = 0;
  for (const n of tdNodes) {
    const h = hoSoNut(n.id, conMap.get(n.id) || []);
    const laCh98 = n.id.startsWith('bieu:98');
    moHo += h.moHo.length;
    giaiChong += h.giaiChong.length;
    let dkCon = 0;
    for (const arr of h.dieuKien.values()) dkCon += arr.length;
    dieuKienConDuoiTd += dkCon;
    if (!laCh98) {
      td01_97 += 1;
      moHo01_97 += h.moHo.length;
      gc01_97 += h.giaiChong.length;
      dkCon01_97 += dkCon;
    }
  }
  for (const pId of new Set(tdNodes.map((n) => n.cha).filter(Boolean))) {
    const conTd = (conMap.get(pId) || []).filter((c) => tdSet.has(c));
    const h = hoSoNut(pId, conTd);
    for (const arr of h.dieuKien.values()) dieuKienTaiTd += arr.length;
    const conTd01_97 = conTd.filter((c) => !c.startsWith('bieu:98'));
    if (conTd01_97.length) {
      const h01_97 = hoSoNut(pId, conTd01_97);
      for (const arr of h01_97.dieuKien.values()) dkTd01_97 += arr.length;
    }
  }
  can(td01_97 === 201 && moHo01_97 === 6 && dkTd01_97 === 236 && gc01_97 === 630 && (moHo01_97 + dkTd01_97 + gc01_97) === 872,
    `ch01-97: td=${td01_97} moHo=${moHo01_97} dkTd=${dkTd01_97} gc=${gc01_97}`);
  can(dkCon01_97 === 817 && (moHo01_97 + gc01_97 + dkCon01_97) === 1453,
    `ch01-97 moKhoaChaTd=${moHo01_97 + gc01_97 + dkCon01_97} (dkCon=${dkCon01_97})`);
  can(tdNodes.length === 334 && moHo === 7 && dieuKienTaiTd === 346 && giaiChong === 707 && (moHo + dieuKienTaiTd + giaiChong) === 1060,
    `td=${tdNodes.length} moHo=${moHo} dkTd=${dieuKienTaiTd} gc=${giaiChong}`);
  can(dieuKienConDuoiTd === 1007 && (moHo + giaiChong + dieuKienConDuoiTd) === 1721,
    `moKhoaChaTd=${moHo + giaiChong + dieuKienConDuoiTd} (dkCon=${dieuKienConDuoiTd})`);
});

// 19. Cách ly đột biến bộ đệm của cả 5 hàm loai-tru.js và bộ đệm FIFO goiBac Bậc 4 (cả lượt lạnh lẫn lượt ấm).
ca('cach-ly-dot-bien-bo-dem-loai-tru-va-bac4', () => {
  const LT = require('../lib/tri-thuc/loai-tru.js');
  LT.datLai();
  datLaiGoiBac();

  const ra1 = LT.loaiTruRa('3926');
  const snapRa = JSON.stringify(ra1);
  can(ra1.length > 0 && ra1[0].den.length > 0, 'loaiTruRa(3926) phai co du lieu');
  ra1[0].den.push('GIA_MAO');
  ra1[0].id = 'GIA_MAO';
  ra1.pop();
  can(JSON.stringify(LT.loaiTruRa('3926')) === snapRa, 'loaiTruRa phai cach ly dot bien');

  const nhom1 = LT.loaiTruNhom('1504');
  const snapNhom = JSON.stringify(nhom1);
  can(nhom1.length > 0, 'loaiTruNhom(1504) phai co du lieu');
  nhom1.push('GIA_MAO');
  nhom1[0] = 'GIA_MAO';
  can(JSON.stringify(LT.loaiTruNhom('1504')) === snapNhom, 'loaiTruNhom phai cach ly dot bien');

  const keo1 = LT.luatKeoCungGoc('8483');
  const snapKeo = JSON.stringify(keo1);
  can(keo1.length > 0, 'luatKeoCungGoc(8483) phai co du lieu');
  keo1.push('GIA_MAO');
  keo1[0] = 'GIA_MAO';
  can(JSON.stringify(LT.luatKeoCungGoc('8483')) === snapKeo, 'luatKeoCungGoc mac dinh phai cach ly dot bien');
  const keoTuyChinh = LT.luatKeoCungGoc('8483', { loai: ['PHAN_VE'] });
  can(Array.isArray(keoTuyChinh) && JSON.stringify(LT.luatKeoCungGoc('8483')) === snapKeo, 'luatKeoCungGoc tuy chinh khong lam ban bo dem mac dinh');

  const dich1 = LT.chuGiaiDich('phan:XVI', '3926');
  const snapDich = JSON.stringify(dich1);
  can(dich1.nguoc.length > 0 && dich1.keo.length > 0, 'chuGiaiDich(phan:XVI, 3926) phai co nguoc va keo');
  dich1.nguoc.push('GIA_MAO');
  dich1.keo.pop();
  can(JSON.stringify(LT.chuGiaiDich('phan:XVI', '3926')) === snapDich, 'chuGiaiDich phai cach ly dot bien');

  const tap1 = LT.tapSoat('9102');
  const snapTap = JSON.stringify([...tap1]);
  can(tap1.has('chuong:91:cg:1:g#1'), 'tapSoat(9102) phai co chuong:91:cg:1:g#1');
  tap1.add('GIA_MAO');
  tap1.delete('chuong:91:cg:1:g#1');
  can(JSON.stringify([...LT.tapSoat('9102')]) === snapTap, 'tapSoat phai cach ly dot bien');

  for (const du of [false, true]) {
    datLaiGoiBac();
    const g1 = goiBac({ ungVien: ['3926', '8479'], q: CAMERA, du });
    const snapG = JSON.stringify(g1);
    const khoaDau = Object.keys(g1.soatLoaiTru?.[0]?.cau || {})[0];
    can(Boolean(khoaDau) && g1.luaChon.length === 2, `bac4 du=${du} thieu soatLoaiTru/luaChon`);
    delete g1.soatLoaiTru[0].cau[khoaDau];
    g1.luaChon.pop();
    if (g1.phanBiet?.length) g1.phanBiet.pop();

    const g2 = goiBac({ ungVien: ['3926', '8479'], q: CAMERA, du });
    can(JSON.stringify(g2) === snapG, `goiBac bac4 du=${du} bi ban sau dot bien luot lanh`);
    delete g2.soatLoaiTru[0].cau[khoaDau];
    g2.luaChon.pop();

    const g3 = goiBac({ ungVien: ['3926', '8479'], q: CAMERA, du });
    can(JSON.stringify(g3) === snapG, `goiBac bac4 du=${du} bi ban sau dot bien luot am`);
  }
});

// 20. Đồng nhất JSON trọn vẹn giữa lượt lạnh (sau datLaiGoiBac + LT.datLai) và lượt ấm (du=false/true, HS_GOI_BAC_LIEN_TUONG=0/1, nhóm 5 Phần)
//     và giữ nguyên hành vi ho-so-doc.datLai() không đệm nhánh nut ở Bậc 6/8.
ca('dong-nhat-json-lanh-am-va-khong-dem-nut', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const LT = require('../lib/tri-thuc/loai-tru.js');
  const hoSoDoc = require('../lib/tri-thuc/ho-so-doc.js');
  const ltCu = process.env.HS_GOI_BAC_LIEN_TUONG;
  const duCu = process.env.HS_GOI_BAC_DU;
  try {
    delete process.env.HS_GOI_BAC_DU;
    const ds5Phan = ['3926', '8479', '4016', '9403', '7326'];
    const mau = [
      { ten: '5phan-off', args: { ungVien: ds5Phan, q: CAMERA, du: false } },
      { ten: '5phan-on', args: { ungVien: ds5Phan, q: CAMERA, du: true } },
      { ten: 'doi-off', args: { ungVien: ['3926', '8479'], q: CAMERA, du: false } },
      { ten: 'doi-on', args: { ungVien: ['3926', '8479'], q: CAMERA, du: true } },
      { ten: 'nut-8481-off', args: { nut: '8481', q: 'Van điện từ 6V', du: false } },
      { ten: 'nut-8481-on', args: { nut: '8481', q: 'Van điện từ 6V', du: true } },
      { ten: 'nut-td6-off', args: { nut: 'bieu:848180:td6', q: 'Van điện từ 6V', du: false } },
    ];
    for (const lt of ['0', '1']) {
      process.env.HS_GOI_BAC_LIEN_TUONG = lt;
      datLaiGoiBac();
      LT.datLai();
      const lanh = mau.map((c) => JSON.stringify(goiBac(c.args)));
      const am = mau.map((c) => JSON.stringify(goiBac(c.args)));
      for (let i = 0; i < mau.length; i += 1) {
        can(lanh[i] === am[i], `lech lanh/am tai ${mau[i].ten} (HS_GOI_BAC_LIEN_TUONG=${lt})`);
      }
    }

    // Nhánh nut (Bậc 6/8) KHÔNG được đệm qua goiBac: sau khi làm ấm 0101, ho-so-doc.datLai() + giả lập thiếu chuong.json phải có hiệu lực ngay
    process.env.HS_GOI_BAC_LIEN_TUONG = '0';
    const rGoc = goiBac({ nut: '0101' });
    const snapGoc = JSON.stringify(rGoc);
    const gocExists = fs.existsSync;
    const mau01 = path.join('doc-mot-lan', '01');
    hoSoDoc.datLai();
    fs.existsSync = (p) => (String(p).includes(mau01) ? false : gocExists.call(fs, p));
    try {
      const rKhongHoSo = goiBac({ nut: '0101' });
      can(!rKhongHoSo.diemMoHo && !rKhongHoSo.giaiChong && !rKhongHoSo.luaChon.some((l) => l.dieuKien) && !/diemMoHo/.test(rKhongHoSo.huongDan),
        'nhanh nut khong duoc dem che lap ho-so-doc.datLai()');
    } finally {
      fs.existsSync = gocExists;
      hoSoDoc.datLai();
    }
    can(JSON.stringify(goiBac({ nut: '0101' })) === snapGoc, 'sau khoi phuc 0101 phai tro lai dung JSON goc');
  } finally {
    if (ltCu === undefined) delete process.env.HS_GOI_BAC_LIEN_TUONG; else process.env.HS_GOI_BAC_LIEN_TUONG = ltCu;
    if (duCu === undefined) delete process.env.HS_GOI_BAC_DU; else process.env.HS_GOI_BAC_DU = duCu;
  }
});

// 21. Ngưỡng tốc độ ấm an toàn CI cho bộ đệm loai-tru và goiBac Bậc 4.
ca('toc-do-am-bo-dem-an-toan-ci', () => {
  const { performance } = require('node:perf_hooks');
  const LT = require('../lib/tri-thuc/loai-tru.js');
  const dsNhom = ['3926', '8479', '4016', '9403', '7326', '8481', '8413', '1504', '5911', '9102'];
  const dsCaB4 = [
    { ungVien: ['3926', '8479', '4016', '9403', '7326'], q: CAMERA, du: false },
    { ungVien: ['3926', '8479', '4016', '9403', '7326'], q: CAMERA, du: true },
    { ungVien: ['3926', '3304'], q: Q, du: false },
    { ungVien: ['1504'], du: true },
    { ungVien: ['5911'], du: true },
  ];
  for (const m of dsNhom) { LT.loaiTruRa(m); LT.loaiTruNhom(m); LT.luatKeoCungGoc(m); LT.tapSoat(m); }
  for (const a of dsCaB4) goiBac(a);

  const tLt0 = performance.now();
  for (let vong = 0; vong < 20; vong += 1) {
    for (const m of dsNhom) { LT.loaiTruRa(m); LT.loaiTruNhom(m); LT.luatKeoCungGoc(m); LT.tapSoat(m); }
  }
  const msLt = performance.now() - tLt0;
  const tranLt = process.env.CI ? 250 : 80;
  can(msLt < tranLt, `loai-tru am 800 luot qua cham: ${msLt.toFixed(2)} ms (>= ${tranLt} ms)`);

  const tGb0 = performance.now();
  for (let vong = 0; vong < 4; vong += 1) {
    for (const a of dsCaB4) goiBac(a);
  }
  const msGb = performance.now() - tGb0;
  const tranGb = process.env.CI ? 250 : 60;
  can(msGb < tranGb, `goiBac bac4 am 20 luot qua cham: ${msGb.toFixed(2)} ms (>= ${tranGb} ms)`);
});

// ── Đi luật từ trên cùng: bậc gốc → bậc Chương (trọn chú giải Phần, Chương) → gói bậc 4 số → các bậc dưới. ──
// Ca thật 23/12/2026: găng lau tẩm dung dịch sát khuẩn. Phễu theo chữ trả 18 nhóm toàn găng tay, không có 38.08; đi từ gốc thì
// 38.08 luôn nằm trong lựa chọn, vì bậc gốc và bậc Chương liệt kê đủ theo Biểu, không lọc theo tên hàng.
// Đối chiếu bằng nguồn ĐỘC LẬP với lib: đọc thẳng tệp kho luật gốc, và bảng Phần của Danh mục HS chép tay dưới đây.
const docTepKho = (tep) => fs.readFileSync(fileURLToPath(new URL(`../data/luat-goc/${tep}`, import.meta.url)), 'utf8');
const docKho = (tep) => docTepKho(tep).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const KHO_BIEU = docKho('bieu.jsonl');
const KHO_PHAN = docKho('phan.jsonl');
const KHO_CHUONG = docKho('chuong.jsonl');
const KHO_GIR = docKho('gir.jsonl');
const BANG_PC = JSON.parse(docTepKho('phan-chuong-nhom.json')).muc;
const VAN = new Map([...KHO_BIEU, ...KHO_PHAN, ...KHO_CHUONG, ...KHO_GIR].map((x) => [x.id, String(x.nguyenVan).normalize('NFC')]));
const GHI_CHU_KHO = new Map([...KHO_PHAN, ...KHO_CHUONG, ...KHO_GIR].filter((x) => x.ghiChu != null).map((x) => [x.id, x.ghiChu]));
const CHUONG_BIEU = KHO_BIEU.filter((x) => /^bieu:\d{2}$/.test(x.id)).map((x) => x.id.slice(5));
const NHOM_BIEU = KHO_BIEU.filter((x) => /^bieu:\d{4}$/.test(x.id)).map((x) => x.id.slice(5));
const PHAN_HS = [['I', 1, 5], ['II', 6, 14], ['III', 15, 15], ['IV', 16, 24], ['V', 25, 27], ['VI', 28, 38], ['VII', 39, 40], ['VIII', 41, 43], ['IX', 44, 46], ['X', 47, 49], ['XI', 50, 63], ['XII', 64, 67], ['XIII', 68, 70], ['XIV', 71, 71], ['XV', 72, 83], ['XVI', 84, 85], ['XVII', 86, 89], ['XVIII', 90, 92], ['XIX', 93, 93], ['XX', 94, 96], ['XXI', 97, 97]];
const phanCua = (cc) => (PHAN_HS.find(([, tu, den]) => Number(cc) >= tu && Number(cc) <= den) || [])[0] || null;
const nutKho = (kho, goc, dk) => kho.filter((x) => String(x.id).startsWith(`${goc}:`) && dk(x)).map((x) => x.id);
const laLuat = (loai) => (x) => x.lop === 'LUAT' && x.loai === loai;
const khongLuat = (x) => x.lop !== 'LUAT';
const giong = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const dungChu = (ds) => ds.every((x) => x.chu && x.chu === VAN.get(x.idChu || x.id));
// Mục mang ghiChu khi và chỉ khi bản ghi kho có ghiChu, và đúng chữ đó.
const dungGhiChu = (ds) => ds.every((x) => (GHI_CHU_KHO.has(x.id) ? x.ghiChu === GHI_CHU_KHO.get(x.id) : !('ghiChu' in x)));
// Hai tên Chương coi là một khi chỉ khác tiền tố "Chương NN:" hoặc "CHƯƠNG NN -", hoa thường, khoảng trắng và dấu câu cuối (viết lại độc lập với lib).
const tenTran = (s) => s.replace(/^(?:Chương|CHƯƠNG)\s+\d+\s*(?::|-)\s*/, '').split(/\s+/).filter(Boolean).join(' ').replace(/[.,;:]+$/, '').toLocaleLowerCase('vi');
const haiTenKhac = (cc) => tenTran(VAN.get(`bieu:${cc}`)) !== tenTran(VAN.get(`chuong:${cc}`));
const dungMucChuong = (c) => c.id === `chuong:${c.ma}` && c.idChu === `bieu:${c.ma}` && c.chu && c.chu === VAN.get(`bieu:${c.ma}`)
  && (haiTenKhac(c.ma) ? c.tenTheoChuGiai === VAN.get(`chuong:${c.ma}`) : !('tenTheoChuGiai' in c));
const LUAT_GIR = KHO_GIR.filter((x) => x.lop === 'LUAT');
const nem = (fn) => { try { fn(); return null; } catch (e) { return e; } };
const khoTep = require('../lib/kho-tep.js');
const girLib = require('../lib/gir.js');
// Cắm nguồn tệp hỏng cho đúng một tệp của kho luật (mọi tệp khác vẫn đọc đĩa), chạy fn, rồi luôn gỡ ra. Mặc định đặt lại bộ đệm
// sau khi gỡ (nguồn đọc được nhưng sai chữ thì bản đọc còn nằm trong bộ đệm); datLaiSau = false để kiểm rằng lỗi đọc không bị lưu đệm.
const voiTepHong = (tep, doc, fn, { datLaiSau = true } = {}) => {
  datLaiGoiBac();
  khoTep.datNguonTep({ doc: (rel) => (rel === `luat-goc/${tep}` ? doc() : undefined) });
  try { return fn(); } finally { khoTep.datNguonTep(null); if (datLaiSau) datLaiGoiBac(); }
};
const voiNguonChu = (nguon, fn) => { const thuMuc = nap().thuMuc; datNguonChu((id) => nguon(id, () => chu(id, thuMuc))); try { return fn(); } finally { datNguonChu(null); } };
const voiGir = (thay, fn) => { const goc = girLib.traNguyenVanGir; girLib.traNguyenVanGir = (o) => thay(() => goc(o)); try { return fn(); } finally { girLib.traNguyenVanGir = goc; } };
// Cắm một nguồn tệp tuỳ ý cho kho-tep (kể cả hàm co), chạy fn, rồi luôn gỡ ra. datLaiGoiBac() đặt lại cả cây Biểu của bac-bieu.
const voiNguonTep = (nguon, fn, { datLaiSau = true } = {}) => {
  datLaiGoiBac();
  khoTep.datNguonTep(nguon);
  try { return fn(); } finally { khoTep.datNguonTep(null); if (datLaiSau) datLaiGoiBac(); }
};
// Thay nội dung nhiều tệp của kho luật cùng lúc: bang = { 'bieu.jsonl': chuỗi, ... }.
const voiNhieuTep = (bang, fn, tuyChon) => voiNguonTep({ doc: (rel) => (rel.startsWith('luat-goc/') && rel.slice(9) in bang ? bang[rel.slice(9)] : undefined) }, fn, tuyChon);
const laLoiKho = (r, mau) => Boolean(r && r.loi && r.loiKho === true && mau.test(r.loi[0]) && !r.luaChon);
const LOI_DAU_VAO_CHUONG = JSON.stringify({ loi: ['Chương không có trong Biểu.'] });
// Khoá thử của cổng đã đặt ở ca 'cua-api' phía trên.
const goiCong = (query, headers = { authorization: 'Bearer khoa-thu' }) => {
  const out = { code: 0, json: null };
  const res = { setHeader() {}, getHeader() {}, status(c) { out.code = c; return this; }, json(o) { out.json = o; return this; }, end() { return this; } };
  require('../api/dataset.js')({ method: 'GET', query: { resource: 'goi_bac', ...query }, headers }, res);
  return out;
};
const GOC_LANH = JSON.stringify(goiBac({ goc: true }));
const C38_LANH = JSON.stringify(goiBac({ chuong: '38', du: true }));
const C29_LANH = JSON.stringify(goiBac({ chuong: '29', du: true }));

ca('goc-du-moi-chuong-cua-bieu', () => {
  const g = goiBac({ goc: true });
  can(g.bac === 'gốc' && g.luaChon.length === 21, `${g.bac} ${g.luaChon.length}`);
  can(giong(g.luaChon.map((p) => p.id), PHAN_HS.map(([p]) => `phan:${p}`)) && dungChu(g.luaChon), 'thieu Phan hoac ten Phan khong nguyen van');
  for (const p of g.luaChon) for (const c of p.chuong) can(`phan:${phanCua(c.ma)}` === p.id, `Chuong ${c.ma} xep sai Phan ${p.id}`);
  const tatCa = [...g.luaChon.flatMap((p) => p.chuong), ...g.chuongNgoaiPhan];
  can(giong(tatCa.map((c) => c.ma).sort(), [...CHUONG_BIEU].sort()), `goc lech Bieu: ${tatCa.length} so voi ${CHUONG_BIEU.length}`);
  can(giong(g.chuongNgoaiPhan.map((c) => c.ma), CHUONG_BIEU.filter((cc) => !phanCua(cc))), 'Chuong ngoai 21 Phan phai nam o chuongNgoaiPhan');
  can(g.chuongNgoaiPhan.some((c) => c.ma === '98') && !tatCa.some((c) => c.ma === '77'), 'Chuong 98 phai co, Chuong 77 de danh thi khong');
  can(g.kichThuoc === Buffer.byteLength(JSON.stringify(g)), 'kichThuoc phai dung so byte');
  can(dungGhiChu([...g.luaChon, ...tatCa, ...g.quyTacTongQuat]), 'ghiChu cua ban ghi kho phai di theo muc');
});
// Tên Chương: chu là chữ Biểu; tên trong tệp chú giải khác chữ Biểu thì kèm tenTheoChuGiai nguyên văn, không khác thì không kèm.
ca('ten-chuong-la-chu-bieu-kem-ten-theo-chu-giai-khi-khac', () => {
  const g = goiBac({ goc: true });
  const tatCa = [...g.luaChon.flatMap((p) => p.chuong), ...g.chuongNgoaiPhan];
  can(CHUONG_BIEU.length === 97 && tatCa.every(dungMucChuong), `ten Chuong sai: ${tatCa.filter((c) => !dungMucChuong(c)).map((c) => c.ma).join()}`);
  const haiTen = tatCa.filter((c) => c.tenTheoChuGiai).map((c) => c.ma);
  can(['51', '63', '76', '98'].every((cc) => haiTen.includes(cc)), `thieu Chuong co hai ten: ${haiTen.join()}`);
  can(['29', '38', '84'].every((cc) => !haiTen.includes(cc)) && haiTen.length < 30, `Chuong mot ten khong duoc kem tenTheoChuGiai: ${haiTen.join()}`);
  const c76 = tatCa.find((c) => c.ma === '76');
  can(c76.chu === 'Nhôm và các sản phẩm bằng nhôm' && /Nhóm và các sản phẩm bằng nhôm/.test(c76.tenTheoChuGiai), JSON.stringify(c76));
  for (const cc of ['38', '51', '76', '98']) can(dungMucChuong(goiBac({ chuong: cc }).chuong), `bac Chuong ${cc}: ten sai`);
});
// Quy tắc tổng quát: 13 nút lớp LUẬT của gir.jsonl, nguyên văn, đúng thứ tự kho; quyTac là nguyên văn gir:1, không diễn lại.
ca('quy-tac-tong-quat-nguyen-van', () => {
  const g = goiBac({ goc: true });
  can(LUAT_GIR.length === 13 && giong(g.quyTacTongQuat.map((x) => x.id), LUAT_GIR.map((x) => x.id)) && dungChu(g.quyTacTongQuat), `quyTacTongQuat ${g.quyTacTongQuat.length}/${LUAT_GIR.length}`);
  can(g.quyTacTongQuat.every((x) => KHO_GIR.find((r) => r.id === x.id).lop === 'LUAT'), 'lop huong dan khong duoc vao quyTacTongQuat');
  can(g.quyTacId === 'gir:1' && g.quyTac === VAN.get('gir:1') && /nếu các nhóm hoặc các Chú giải đó không có yêu cầu nào khác/.test(g.quyTac), 'quyTac bac goc phai la nguyen van gir:1');
  const c = goiBac({ chuong: '38' });
  can(c.quyTacId === 'gir:1' && c.quyTac === VAN.get('gir:1') && !c.quyTacTongQuat, 'quyTac bac Chuong phai la nguyen van gir:1');
  // Nguồn Quy tắc hỏng: thiếu tệp, thiếu gir:1, thiếu chữ thì cả hai bậc báo lỗi; lỗi đọc khác thì nổi lên. Gỡ ra thì lành.
  const thieuTep = () => { throw new Error('Không tìm thấy tệp luật gốc GIR: gir.jsonl'); };
  const boGir1 = (goi) => { const k = goi(); return { ...k, items: k.items.filter((x) => x.id !== 'gir:1') }; };
  const rongChu = (goi) => { const k = goi(); return { ...k, items: k.items.map((x) => (x.id === 'gir:3:b' ? { ...x, nguyenVan: null } : x)) }; };
  for (const [ten, thay, mau] of [['thieu tep', thieuTep, /gir\.jsonl/], ['thieu gir:1', boGir1, /gir:1/], ['rong chu', rongChu, /gir:3:b/]]) {
    for (const dv of [{ goc: true }, { chuong: '38', du: true }]) {
      const r = voiGir(thay, () => goiBac(dv));
      can(r.loi && r.loiKho === true && mau.test(r.loi[0]), `${ten} ${JSON.stringify(dv)}: ${JSON.stringify(r).slice(0, 120)}`);
    }
  }
  const loiDoc = nem(() => voiGir(() => { const e = new Error('EMFILE: too many open files'); e.code = 'EMFILE'; throw e; }, () => goiBac({ goc: true })));
  can(loiDoc && loiDoc.code === 'EMFILE', 'loi doc Quy tac phai noi len, khong nuot');
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'go nguon hong ra thi goi phai lanh');
});
ca('goc-thieu-chu-thi-bao-loi-va-khong-luu-dem', () => {
  for (const [thieu, mau] of [[['chuong:38', 'bieu:38'], /bieu:38/], [['phan:VI'], /phan:VI/], [['bieu:98'], /bieu:98/]]) {
    const hong = voiNguonChu((id, that) => (thieu.includes(id) ? null : that()), () => goiBac({ goc: true }));
    can(hong.loi && hong.loiKho === true && mau.test(hong.loi[0]) && !hong.luaChon, `nguon thieu ${thieu.join()} phai bao loi: ${JSON.stringify(hong).slice(0, 120)}`);
    can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH, `nguon lanh lai sau ${thieu.join()} thi goc phai du`);
  }
  // Tên Chương trong tệp chú giải (bản ghi gốc chuong:<cc>) thiếu hay rỗng là lỗi kho ở bậc gốc và ở bậc Chương đó: không trả gói thiếu
  // tenTheoChuGiai (Chương 51 chỉ có trọn tên ở khoá này). Chương khác không dùng tên ấy thì không bị ảnh hưởng.
  for (const cc of ['76', '51', '98']) {
    for (const rong of [null, '', '  \n']) {
      const r = voiNguonChu((id, that) => (id === `chuong:${cc}` ? rong : that()), () => [goiBac({ goc: true }), goiBac({ chuong: cc, du: true }), goiBac({ chuong: cc }), JSON.stringify(goiBac({ chuong: '38', du: true }))]);
      can(r.slice(0, 3).every((x) => laLoiKho(x, new RegExp(`^Nguồn chữ thiếu nguyên văn của 1 nút: chuong:${cc}\\.$`))), `thieu ten goc chuong:${cc} (${JSON.stringify(rong)}): ${JSON.stringify(r[0]).slice(0, 140)} | ${JSON.stringify(r[1]).slice(0, 140)}`);
      can(r[3] === C38_LANH, `thieu ten goc chuong:${cc}: Chuong 38 khong duoc hong`);
    }
  }
  const thieuNhieuTen = voiNguonChu((id, that) => (/^chuong:\d{2}$/.test(id) ? null : that()), () => goiBac({ goc: true }));
  can(laLoiKho(thieuNhieuTen, /^Nguồn chữ thiếu nguyên văn của 97 nút: chuong:01, chuong:02, chuong:03, chuong:04, chuong:05, …\.$/), `thieu moi ten goc: ${JSON.stringify(thieuNhieuTen).slice(0, 160)}`);
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && goiBac({ goc: true }).luaChon.find((p) => p.id === 'phan:XI').chuong.find((c) => c.ma === '51').tenTheoChuGiai === VAN.get('chuong:51'), 'go nguon thieu ten goc ra thi goc phai lanh, Chuong 51 co tenTheoChuGiai');
  // Không lưu đệm: nguồn chữ khác đi thì gói khác đi, gỡ ra thì về chữ kho ngay ở lần gọi kế.
  const ngoai = voiNguonChu((id) => `NGUON NGOAI ${id}`, () => goiBac({ goc: true }));
  can(ngoai.luaChon[0].chu === 'NGUON NGOAI phan:I', 'cam nguon ngoai thi goc phai lay chu nguon ngoai');
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH, 'go nguon ngoai ra thi goc phai ve chu kho, khong giu ban cu');
  const g1 = goiBac({ goc: true }); g1.luaChon.length = 0; g1.quyTacTongQuat.length = 0;
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH, 'nguoi goi sua goi goc khong duoc lam hong lan goi sau');
});
// Bộ chọn: nut thắng ungVienChuong thắng ungVien thắng chuong thắng goc; mảng rỗng coi như không có; nut 2 số vẫn là lỗi như trước.
ca('thu-tu-bo-chon', () => {
  const LOI_NUT = 'nut phải là mã HS 4–8 số (kể cả nút :tdN) hoặc bieu:<mã>.';
  const LOI_RONG = 'Cần nut (mã hoặc bieu:<mã>) hoặc ungVien (danh sách nhóm 4 số).';
  for (const nut of ['38', '84', 'chuong:38', 'bieu:38', 38]) can(JSON.stringify(goiBac({ nut, du: true })) === JSON.stringify({ loi: [LOI_NUT] }), `nut ${nut} phai la loi nhu truoc: ${JSON.stringify(goiBac({ nut })).slice(0, 80)}`);
  can(JSON.stringify(goiBac({})) === JSON.stringify({ loi: [LOI_RONG] }) && JSON.stringify(goiBac({ goc: false })) === JSON.stringify({ loi: [LOI_RONG] }), 'rong va goc false phai la loi cu');
  for (const goc of ['true', 1, 'on', {}]) { const r = goiBac({ goc }); can(r.loi && /goc chỉ nhận true/.test(r.loi[0]) && /goc.*chuong.*ungVien.*nut/.test(r.loi[0]), `goc ${JSON.stringify(goc)}: ${JSON.stringify(r).slice(0, 100)}`); }
  can(goiBac({ goc: true, nut: '3926', q: Q }).bac === 'dưới 3926' && goiBac({ chuong: '38', nut: '3926', q: Q }).bac === 'dưới 3926', 'co nut thi nut thang');
  can(goiBac({ goc: true, ungVienChuong: ['38', '39'] }).bac === '2 số' && goiBac({ chuong: '38', ungVienChuong: ['38', '39'] }).bac === '2 số', 'ungVienChuong thang chuong va goc');
  can(goiBac({ goc: true, ungVien: ['3926', '3304'] }).bac === '4 số' && goiBac({ chuong: '38', ungVien: ['3926', '3304'] }).bac === '4 số', 'ungVien thang chuong va goc');
  can(goiBac({ chuong: '38', goc: true }).bac === 'nhóm trong chương', 'chuong thang goc');
  can(goiBac({ goc: true, ungVien: [], ungVienChuong: [] }).bac === 'gốc' && goiBac({ chuong: '38', ungVien: [], ungVienChuong: [] }).nut === 'chuong:38', 'mang rong coi nhu khong co');
  can(goiBac({ goc: true, nut: '', chuong: '' }).bac === 'gốc' && goiBac({ goc: true, chuong: null }).bac === 'gốc', 'bo chon de trong coi nhu khong co');
  can(goiBac({ ungVienChuong: [] }).loi && !/chuong phải|goc chỉ/.test(goiBac({ ungVienChuong: [] }).loi[0]), 'ungVienChuong rong mot minh van la loi cu');
});
// Phủ dữ liệu: MỌI Chương của Biểu. Gói bậc Chương phải đủ nhóm theo Biểu và đủ chú giải lớp LUẬT theo kho, đúng thứ tự, đúng chữ.
ca('bac-chuong-du-nhom-va-chu-giai-cua-moi-chuong', () => {
  const nhomDaThay = []; const luatDaThay = new Set(); const huongDanDaThay = new Set(); const coGhiChu = new Set();
  for (const cc of CHUONG_BIEU) {
    const p = phanCua(cc);
    const g = goiBac({ chuong: cc, du: true }); const gon = goiBac({ chuong: cc, du: false });
    can(!g.loi && g.bac === 'nhóm trong chương' && g.nut === `chuong:${cc}`, `${cc}: ${JSON.stringify(g).slice(0, 80)}`);
    can(giong(g.duongDan, p ? [`phan:${p}`, `chuong:${cc}`] : [`chuong:${cc}`]), `${cc}: duongDan ${g.duongDan.join()}`);
    can(p ? g.phan.id === `phan:${p}` && g.phan.chu === VAN.get(`phan:${p}`) : !g.phan, `${cc}: sai Phan`);
    can(dungMucChuong(g.chuong), `${cc}: ten Chuong ${JSON.stringify(g.chuong).slice(0, 120)}`);
    can(g.quyTacId === 'gir:1' && g.quyTac === VAN.get('gir:1'), `${cc}: quyTac`);
    can(giong(g.luaChon.map((x) => x.ma), NHOM_BIEU.filter((m) => m.startsWith(cc))), `${cc}: nhom lech Bieu`);
    can(g.luaChon.every((x) => x.id === `bieu:${x.ma}`) && dungChu(g.luaChon), `${cc}: ten nhom khong nguyen van`);
    const canPhan = p ? nutKho(KHO_PHAN, `phan:${p}`, laLuat('CHU_GIAI')) : [];
    const canChuong = nutKho(KHO_CHUONG, `chuong:${cc}`, laLuat('CHU_GIAI'));
    const canPn = [...(p ? nutKho(KHO_PHAN, `phan:${p}`, laLuat('CHU_GIAI_PHAN_NHOM')) : []), ...nutKho(KHO_CHUONG, `chuong:${cc}`, laLuat('CHU_GIAI_PHAN_NHOM'))];
    const canPc = nutKho(KHO_CHUONG, `chuong:${cc}`, laLuat('TEN'));
    can(giong(g.chuGiaiPhan.map((x) => x.id), canPhan) && dungChu(g.chuGiaiPhan), `${cc}: chu giai Phan ${g.chuGiaiPhan.length}/${canPhan.length}`);
    can(giong(g.chuGiaiChuong.map((x) => x.id), canChuong) && dungChu(g.chuGiaiChuong), `${cc}: chu giai Chuong ${g.chuGiaiChuong.length}/${canChuong.length}`);
    can(giong(g.chuGiaiPhanNhom.map((x) => x.id), canPn) && dungChu(g.chuGiaiPhanNhom), `${cc}: chu giai phan nhom ${g.chuGiaiPhanNhom.length}/${canPn.length}`);
    can(giong((g.phanChuong || []).map((x) => x.id), canPc) && dungChu(g.phanChuong || []), `${cc}: phan chuong ${(g.phanChuong || []).length}/${canPc.length}`);
    const canKqPhan = p ? nutKho(KHO_PHAN, `phan:${p}`, khongLuat) : [];
    const canKqChuong = nutKho(KHO_CHUONG, `chuong:${cc}`, khongLuat);
    can(g.khaiQuatConLai.phan === canKqPhan.length && g.khaiQuatConLai.chuong === canKqChuong.length && !g.khaiQuatPhan && !g.khaiQuatChuong, `${cc}: khaiQuatConLai ${JSON.stringify(g.khaiQuatConLai)}`);
    can(g.kichThuoc === Buffer.byteLength(JSON.stringify(g)) && !g.chuGiaiConLai && !g.layDu, `${cc}: goi du khong duoc con no`);
    // Bản không du: cùng danh sách nhóm, không kèm chú giải nhưng ghi đúng số còn nợ.
    can(giong(gon.luaChon.map((x) => x.ma), g.luaChon.map((x) => x.ma)) && !gon.chuGiaiPhan && !gon.chuGiaiChuong && !gon.chuGiaiPhanNhom && !gon.phanChuong && gon.layDu, `${cc}: ban gon`);
    can(JSON.stringify(gon.chuGiaiConLai) === JSON.stringify({ phan: canPhan.length, chuong: canChuong.length, phanNhom: canPn.length, phanChuong: canPc.length }), `${cc}: chuGiaiConLai ${JSON.stringify(gon.chuGiaiConLai)}`);
    // Lớp hướng dẫn chỉ kèm khi gọi rõ kemHuongDan: mọi nút không phải LUẬT dưới Phần và Chương, kể cả nút dưới phân chương.
    const hd = goiBac({ chuong: cc, kemHuongDan: true });
    can(giong(hd.khaiQuatPhan.map((x) => x.id), canKqPhan) && dungChu(hd.khaiQuatPhan), `${cc}: khaiQuatPhan ${hd.khaiQuatPhan.length}/${canKqPhan.length}`);
    can(giong(hd.khaiQuatChuong.map((x) => x.id), canKqChuong) && dungChu(hd.khaiQuatChuong), `${cc}: khaiQuatChuong ${hd.khaiQuatChuong.length}/${canKqChuong.length}`);
    can(!hd.khaiQuatConLai && hd.ghiChu !== g.ghiChu && hd.kichThuoc === Buffer.byteLength(JSON.stringify(hd)), `${cc}: goi kem huong dan`);
    const moiMuc = [...(g.phan ? [g.phan] : []), g.chuong, ...g.chuGiaiPhan, ...g.chuGiaiChuong, ...g.chuGiaiPhanNhom, ...(g.phanChuong || []), ...hd.khaiQuatPhan, ...hd.khaiQuatChuong];
    can(dungGhiChu(moiMuc), `${cc}: ghiChu cua ban ghi kho khong di theo muc`);
    for (const x of moiMuc) if ('ghiChu' in x) coGhiChu.add(x.id);
    nhomDaThay.push(...g.luaChon.map((x) => x.ma));
    for (const x of [...g.chuGiaiPhan, ...g.chuGiaiChuong, ...g.chuGiaiPhanNhom, ...(g.phanChuong || [])]) luatDaThay.add(x.id);
    for (const x of [...hd.khaiQuatPhan, ...hd.khaiQuatChuong]) huongDanDaThay.add(x.id);
  }
  can(giong(nhomDaThay, NHOM_BIEU) && NHOM_BIEU.length === 1269, `moi nhom cua Bieu phai toi duoc dung mot lan: ${nhomDaThay.length}/${NHOM_BIEU.length}`);
  const duoiPhanChuong = (x) => /^(phan:[IVX]+|chuong:\d{2}):/.test(x.id);
  const luatKho = [...KHO_PHAN, ...KHO_CHUONG].filter((x) => x.lop === 'LUAT' && duoiPhanChuong(x)).map((x) => x.id);
  const sot = luatKho.filter((id) => !luatDaThay.has(id));
  can(luatKho.length > 1500 && !sot.length, `nut LUAT cua kho khong vao goi nao: ${sot.length} (${sot.slice(0, 5).join()})`);
  const huongDanKho = [...KHO_PHAN, ...KHO_CHUONG].filter((x) => khongLuat(x) && duoiPhanChuong(x)).map((x) => x.id);
  const sotHd = huongDanKho.filter((id) => !huongDanDaThay.has(id));
  can(huongDanKho.length > 2500 && huongDanKho.some((id) => /:pc:[IVX]+:kq:/.test(id)) && !sotHd.length, `nut huong dan cua kho khong vao goi nao: ${sotHd.length} (${sotHd.slice(0, 5).join()})`);
  // ghiChu: mọi bản ghi Phần, Chương có ghiChu đều đã đi theo một mục; nhóm và Chương của Biểu hiện không có ghiChu nào (có thì phải nối thêm).
  const canGhiChu = [...KHO_PHAN, ...KHO_CHUONG].filter((x) => x.ghiChu != null).map((x) => x.id);
  can(canGhiChu.length >= 9 && canGhiChu.every((id) => coGhiChu.has(id)), `ghiChu khong vao goi: ${canGhiChu.filter((id) => !coGhiChu.has(id)).join()}`);
  can(!KHO_BIEU.some((x) => /^bieu:\d{2}(\d{2})?$/.test(x.id) && x.ghiChu != null), 'Bieu co ghiChu o Chuong hoac nhom: goi chua mang theo');
});
// Phân chương: mỗi mục mang dải nhóm (tu, den) theo bảng của kho; các dải phủ hết và không chồng lên các nhóm của Chương theo Biểu.
ca('phan-chuong-co-dai-nhom-phu-het-khong-chong', () => {
  const coPc = CHUONG_BIEU.filter((cc) => KHO_CHUONG.some((x) => x.id.startsWith(`chuong:${cc}:pc:`) && x.loai === 'TEN'));
  can(coPc.length === 7 && BANG_PC.length === 33, `so Chuong co phan chuong: ${coPc.join()} / ${BANG_PC.length} dai`);
  for (const cc of CHUONG_BIEU) {
    const g = goiBac({ chuong: cc, du: true });
    can(coPc.includes(cc) ? g.phanChuong.length > 0 : !('phanChuong' in g), `${cc}: phanChuong co mat sai`);
    if (!g.phanChuong) continue;
    for (const pc of g.phanChuong) {
      const dong = BANG_PC.find((r) => r.id === pc.id);
      can(dong && pc.tu === dong.tu && pc.den === dong.den && /^\d{4}$/.test(pc.tu) && pc.tu <= pc.den, `${pc.id}: dai ${pc.tu} den ${pc.den}`);
    }
    for (const m of g.luaChon.map((x) => x.ma)) {
      const chua = g.phanChuong.filter((pc) => pc.tu <= m && m <= pc.den);
      can(chua.length === 1, `${cc}: nhom ${m} nam trong ${chua.length} phan chuong`);
    }
    can(g.phanChuong.every((pc, i) => i === 0 || g.phanChuong[i - 1].den < pc.tu), `${cc}: cac dai phai tang dan, khong chong`);
  }
  // Ngược: bảng dải thiếu một phân chương, thiếu cả tệp, hay dải sai Chương thì báo lỗi, không trả gói thiếu dải; Chương không có phân chương không bị ảnh hưởng.
  const bang = JSON.parse(docTepKho('phan-chuong-nhom.json'));
  const boV = JSON.stringify({ ...bang, muc: bang.muc.filter((r) => r.id !== 'chuong:29:pc:V') });
  const saiDai = JSON.stringify({ ...bang, muc: bang.muc.map((r) => (r.id === 'chuong:29:pc:V' ? { ...r, tu: '3001' } : r)) });
  for (const [ten, doc, mau] of [['thieu mot dai', () => boV, /chuong:29:pc:V/], ['dai sai Chuong', () => saiDai, /chuong:29:pc:V/], ['thieu tep', () => null, /phan-chuong-nhom\.json/]]) {
    const [r29, r38, gon29] = voiTepHong('phan-chuong-nhom.json', doc, () => [goiBac({ chuong: '29', du: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '29' })]);
    can(r29.loi && r29.loiKho === true && mau.test(r29.loi[0]) && !r29.phanChuong, `${ten}: ${JSON.stringify(r29).slice(0, 120)}`);
    can(JSON.stringify(r38) === C38_LANH && !gon29.loi, `${ten}: Chuong khong can bang dai khong duoc hong`);
  }
  can(JSON.stringify(goiBac({ chuong: '29', du: true })) === C29_LANH, 'go bang hong ra thi goi phai lanh');
});
// Đọc kho lỗi thì báo lỗi: lỗi đọc và dòng hỏng nổi lên, thiếu tệp trả { loi } rõ ràng; không bao giờ trả gói thiếu chú giải, không lưu đệm bản hỏng.
ca('doc-kho-loi-thi-bao-loi-khong-luu-dem', () => {
  const emfile = () => { const e = new Error('EMFILE: too many open files'); e.code = 'EMFILE'; throw e; };
  for (const tep of ['phan.jsonl', 'chuong.jsonl']) {
    for (const dv of [{ chuong: '38', du: true }, { chuong: '38' }, { goc: true }]) {
      const loiDoc = nem(() => voiTepHong(tep, emfile, () => goiBac(dv)));
      can(loiDoc && loiDoc.code === 'EMFILE', `${tep} ${JSON.stringify(dv)}: loi doc phai noi len`);
      const thieu = voiTepHong(tep, () => null, () => goiBac(dv));
      can(thieu.loi && thieu.loiKho === true && thieu.loi[0].includes(tep) && !thieu.luaChon, `${tep} ${JSON.stringify(dv)}: thieu tep phai tra loi ro, khong nem: ${JSON.stringify(thieu).slice(0, 100)}`);
    }
    const hongDong = nem(() => voiTepHong(tep, () => `${docTepKho(tep)}\n{"id":"chuong:38:cg:99","lop":"LUAT"`, () => goiBac({ chuong: '38', du: true })));
    can(hongDong instanceof SyntaxError, `${tep}: dong hong phai la loi doc, khong bo qua`);
  }
  // Đọc được tệp đầu, hỏng tệp sau: không lưu đệm nửa chừng. Gỡ nguồn hỏng ra, KHÔNG đặt lại bộ đệm, gói phải lành ngay.
  const loiNua = nem(() => voiTepHong('chuong.jsonl', emfile, () => goiBac({ chuong: '38', du: true }), { datLaiSau: false }));
  can(loiNua && loiNua.code === 'EMFILE' && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ goc: true })) === GOC_LANH, 'sau loi doc, goi phai lanh ma khong can dat lai bo dem');
  // Tệp đọc được nhưng rỗng, hoặc cụt trước Chương đang gọi: không thành gói "không có chú giải", phải báo thiếu bản ghi gốc.
  const dongChuong = docTepKho('chuong.jsonl').split('\n');
  const cutTruoc38 = dongChuong.slice(0, dongChuong.findIndex((l) => l && JSON.parse(l).id === 'chuong:38')).join('\n');
  can(cutTruoc38.length > 1000 && /"chuong:37:cg:1"/.test(cutTruoc38) && !/"chuong:38"/.test(cutTruoc38), 'ban cut phai dung o truoc Chuong 38');
  for (const [ten, noiDung] of [['rong', ''], ['cut truoc Chuong 38', cutTruoc38]]) {
    const r = voiTepHong('chuong.jsonl', () => noiDung, () => [goiBac({ chuong: '38', du: true }), goiBac({ chuong: '38' })]);
    can(r.every((x) => x.loi && x.loiKho === true && /chuong:38/.test(x.loi[0]) && !x.luaChon), `tep ${ten}: ${JSON.stringify(r[0]).slice(0, 120)}`);
  }
  const con37 = voiTepHong('chuong.jsonl', () => cutTruoc38, () => goiBac({ chuong: '37', du: true }));
  can(!con37.loi && JSON.stringify(con37) === JSON.stringify(goiBac({ chuong: '37', du: true })), 'tep cut sau Chuong 37 thi Chuong 37 van du');
  const rongPhan = voiTepHong('phan.jsonl', () => '', () => [goiBac({ chuong: '38', du: true }), goiBac({ chuong: '98', du: true })]);
  can(rongPhan[0].loi && /phan:VI/.test(rongPhan[0].loi[0]) && !rongPhan[1].loi, 'phan.jsonl rong: Chuong thuoc Phan phai bao loi, Chuong 98 ngoai Phan thi khong');
  // Cổng: lỗi của kho là 503 GOI_BAC_LOI, không phải 400 lỗi đầu vào; gỡ ra thì 200.
  const c503 = voiTepHong('chuong.jsonl', () => null, () => goiCong({ chuong: '38', du: '1' }));
  can(c503.code === 503 && c503.json.error === 'GOI_BAC_LOI' && /chuong\.jsonl/.test(c503.json.message), `cong thieu tep: ${c503.code} ${JSON.stringify(c503.json)}`);
  const c503b = voiTepHong('chuong.jsonl', emfile, () => goiCong({ chuong: '38', du: '1' }));
  can(c503b.code === 503 && c503b.json.error === 'GOI_BAC_LOI', `cong loi doc: ${c503b.code}`);
  datLaiGoiBac();
  can(goiCong({ chuong: '38', du: '1' }).code === 200 && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'go nguon hong ra thi cong va goi phai lanh');
});
// Nguồn chữ ngoài thiếu chữ của bất kỳ mục nào thì cả gói là lỗi (nêu tối đa 5 id); không có gói mang chữ rỗng.
ca('bac-chuong-thieu-chu-thi-bao-loi', () => {
  for (const [id, dv] of [['chuong:38:cg:1:a:2', { chuong: '38', du: true }], ['phan:VI:cg:2', { chuong: '38', du: true }], ['bieu:3808', { chuong: '38' }], ['phan:VI', { chuong: '38' }], ['bieu:38', { chuong: '38' }], ['chuong:29:pc:V', { chuong: '29', du: true }], ['chuong:38:kq:3', { chuong: '38', kemHuongDan: true }]]) {
    const hong = voiNguonChu((x, that) => (x === id ? null : that()), () => goiBac(dv));
    can(hong.loi && hong.loiKho === true && hong.loi[0].includes(id) && !hong.luaChon, `thieu chu ${id}: ${JSON.stringify(hong).slice(0, 120)}`);
  }
  // Chữ của mục KHÔNG nằm trong gói đang gọi thì không phải lỗi của gói đó.
  can(!voiNguonChu((x, that) => (x === 'chuong:38:cg:1:a:2' || x === 'chuong:38:kq:3' ? null : that()), () => goiBac({ chuong: '38' })).loi, 'goi khong kem chu giai khong duoc loi vi chu giai thieu chu');
  const nhieu = voiNguonChu((x, that) => (/^chuong:38:cg:/.test(x) ? null : that()), () => goiBac({ chuong: '38', du: true }));
  can(nhieu.loi && /^Nguồn chữ thiếu nguyên văn của 34 nút: /.test(nhieu.loi[0]) && (nhieu.loi[0].match(/chuong:38:cg:/g) || []).length === 5, `neu toi da 5 id: ${nhieu.loi && nhieu.loi[0]}`);
  const rong = voiNguonChu((x, that) => (x === 'bieu:3808' ? '   ' : that()), () => goiBac({ chuong: '38' }));
  can(rong.loi && rong.loi[0].includes('bieu:3808'), 'chu toan khoang trang cung la thieu chu');
  can(JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ chuong: '29', du: true })) === C29_LANH, 'go nguon thieu chu ra thi goi phai lanh');
});
ca('bac-chuong-cach-ghi-va-ca-nguoc', () => {
  for (const chuong of ['chuong:38', 'bieu:38', ' 38 ', '38\n']) can(JSON.stringify(goiBac({ chuong, du: true })) === C38_LANH, `${JSON.stringify(chuong)} phai cho cung ket qua voi 38`);
  can(C38_LANH !== JSON.stringify(goiBac({ chuong: '39', du: true })), 'hai Chuong khac nhau phai cho hai goi khac nhau');
  for (const chuong of ['77', '00', '99', 'chuong:77']) can(JSON.stringify(goiBac({ chuong })) === JSON.stringify({ loi: ['Chương không có trong Biểu.'] }), `${chuong} phai bao Chuong khong co`);
  for (const chuong of ['38.', 'Chuong:38', '380', '3', 38, 7, 'chuong:3808', 'phan:VI', '3808', '38,39', ['38'], true, '  ']) {
    const r = goiBac({ chuong, du: true });
    can(r.loi && /^chuong phải là mã chương 2 số/.test(r.loi[0]) && /goc, chuong, ungVien, nut/.test(r.loi[0]), `chuong ${JSON.stringify(chuong)} sai dang: ${JSON.stringify(r).slice(0, 100)}`);
  }
  can(goiBac({ nut: '3808', q: Q }).bac !== 'nhóm trong chương', 'ma 4 so van la bac duoi nhom');
  // du chỉ bật khi đúng là true; để trống thì theo cờ như các bậc khác.
  for (const du of ['false', 'true', '0', 1, 'no', {}, [], null, false, 0]) can(!goiBac({ chuong: '38', du }).chuGiaiChuong && goiBac({ chuong: '38', du }).layDu, `du ${JSON.stringify(du)} khong duoc tinh la bat`);
  can(goiBac({ chuong: '38', du: true }).chuGiaiChuong.length === 34, 'du true thi kem chu giai');
  const coCu = process.env.HS_GOI_BAC_DU;
  try {
    delete process.env.HS_GOI_BAC_DU; can(!goiBac({ chuong: '38' }).chuGiaiChuong, 'de trong, co tat: khong kem');
    process.env.HS_GOI_BAC_DU = '1'; can(goiBac({ chuong: '38' }).chuGiaiChuong.length === 34 && !goiBac({ chuong: '38', du: false }).chuGiaiChuong, 'de trong, co bat: kem; du false thang co');
  } finally { if (coCu === undefined) delete process.env.HS_GOI_BAC_DU; else process.env.HS_GOI_BAC_DU = coCu; }
  for (const kemHuongDan of ['true', 1, 'on', {}, false, undefined]) can(!goiBac({ chuong: '38', kemHuongDan }).khaiQuatChuong && goiBac({ chuong: '38', kemHuongDan }).khaiQuatConLai.chuong === 11, `kemHuongDan ${JSON.stringify(kemHuongDan)} khong duoc kem lop huong dan`);
  can(/goiBac\(\{ chuong, kemHuongDan: true \}\)/.test(goiBac({ chuong: '38' }).ghiChu) && !/phaiDoc|phai_doc/.test(goiBac({ chuong: '38' }).ghiChu), 'ghiChu phai tro toi tuy chon kemHuongDan');
  const sua = goiBac({ chuong: '38', du: true }); sua.luaChon.length = 0; sua.chuGiaiChuong.length = 0; sua.chuong.chu = 'x';
  can(JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'nguoi goi sua goi khong duoc lam hong lan goi sau');
});
// Chương đứng ngoài 21 Phần dùng lời dẫn riêng, không diễn lại luật: cách áp dụng nằm trong chuGiaiChuong của chính nó.
ca('chuong-ngoai-phan-co-huong-dan-rieng', () => {
  const ngoai = CHUONG_BIEU.filter((cc) => !phanCua(cc));
  can(giong(ngoai, ['98']), `Chuong ngoai 21 Phan: ${ngoai.join()}`);
  const c98 = goiBac({ chuong: '98', du: true }); const c38 = goiBac({ chuong: '38', du: true });
  can(/ngoài 21 Phần/.test(c98.huongDan) && /chuGiaiChuong/.test(c98.huongDan) && /TRƯỚC khi dùng bất kỳ nhóm nào ở luaChon/.test(c98.huongDan), c98.huongDan);
  can(!/ungVien|Quy tắc|Chương 01/.test(c98.huongDan) && c98.huongDan === goiBac({ chuong: '98' }).huongDan, 'loi dan Chuong 98 khong dien lai luat, khong gom nhom sang buoc ungVien');
  can(c98.chuGiaiChuong.some((x) => x.id === 'chuong:98:cg:2:1' && /97 chương/.test(x.chu)) && c98.chuGiaiPhan.length === 0 && !c98.phan, 'cach ap dung Chuong 98 phai nam trong chuGiaiChuong');
  for (const cc of CHUONG_BIEU.filter((x) => phanCua(x))) can(goiBac({ chuong: cc }).huongDan === c38.huongDan && !/ngoài 21 Phần/.test(c38.huongDan), `${cc}: Chuong trong 21 Phan dung loi dan chung`);
  // ghiChu của bản ghi kho đi theo mục: bốn câu Chương 98 đã bị nghị định sau sửa chữ, và một câu không có ghiChu thì không mang khoá đó.
  const b4 = c98.chuGiaiChuong.find((x) => x.id === 'chuong:98:cg:2:2:b:4');
  can(b4.ghiChu === GHI_CHU_KHO.get('chuong:98:cg:2:2:b:4') && /Bộ Xây dựng/.test(b4.ghiChu), `ghiChu Chuong 98: ${JSON.stringify(b4.ghiChu)}`);
  can(c98.chuGiaiChuong.filter((x) => 'ghiChu' in x).length === 4 && !('ghiChu' in c98.chuGiaiChuong.find((x) => x.id === 'chuong:98:cg:2:1')), 'chi muc co ghiChu trong kho moi mang ghiChu');
});
// Gửi quá 5 nhóm: nhóm thừa ghi ở ungVienBiBo; từ 5 nhóm trở xuống gói không có khoá đó và không đổi.
ca('ung-vien-qua-5-nhom-ghi-nhom-bi-bo', () => {
  const sau = ['6116', '4015', '3926', '6216', '3005', '3307', '3401'];
  for (const du of [false, true]) {
    const nam = goiBac({ ungVien: sau.slice(0, 5), q: Q, du });
    can(!('ungVienBiBo' in nam), 'tu 5 nhom tro xuong khong co ungVienBiBo');
    for (let lan = 0; lan < 2; lan += 1) { // lần hai đi qua bộ đệm bậc 4
      const r = goiBac({ ungVien: sau, q: Q, du });
      can(giong(r.ungVienBiBo, ['3307', '3401']) && giong(ids(r), sau.slice(0, 5).map((m) => `bieu:${m}`)), `du=${du} lan ${lan}: ${JSON.stringify(r.ungVienBiBo)}`);
      const { ungVienBiBo, ...conLai } = r;
      can(JSON.stringify(conLai) === JSON.stringify(nam), `du=${du} lan ${lan}: bo ungVienBiBo di thi phai giong goi 5 nhom tung byte`);
    }
    can(!('ungVienBiBo' in goiBac({ ungVien: sau.slice(0, 5), q: Q, du })), 'goi 5 nhom sau do van khong co ungVienBiBo (bo dem khong dinh)');
  }
  can(giong(goiBac({ ungVien: ['3926', '39.26', 'bieu:3926', '3304', '3401', '3402', '3403', '3404'] }).ungVienBiBo, ['3404']), 'nhom lap khong tinh la nhom thua');
  const cong = goiCong({ ungVien: sau.join(',') });
  can(cong.code === 200 && giong(cong.json.ungVienBiBo, ['3307', '3401']) && !('ungVienBiBo' in goiCong({ ungVien: sau.slice(0, 5).join(',') }).json), `cong: ${cong.code}`);
});
// Cổng: bộ chọn riêng ?chuong=, ?goc=1; nut 2 số lại là lỗi như trước; gọi lẫn bộ chọn thì 400; lớp hướng dẫn qua ?huongDan=1.
ca('cua-api-goc-va-chuong', () => {
  const loi = (query) => { const r = goiCong(query); return r.code === 400 ? String(r.json?.chiTiet?.[0] || '') : `KHONG_400:${r.code}`; };
  const goc = goiCong({ goc: '1' });
  can(goc.code === 200 && goc.json.bac === 'gốc' && goc.json.luaChon.length === 21 && goc.json.chuongNgoaiPhan.length === 1 && goc.json.quyTacTongQuat.length === 13, `goc ${goc.code}`);
  const ch = goiCong({ chuong: '38' });
  can(ch.code === 200 && ch.json.bac === 'nhóm trong chương' && ch.json.luaChon.length === 27 && ch.json.chuGiaiConLai.chuong === 34 && !ch.json.chuGiaiChuong, `chuong ${ch.code}`);
  const chDu = goiCong({ chuong: 'bieu:38', du: '1' });
  can(chDu.code === 200 && JSON.stringify(chDu.json) === C38_LANH, `chuong du ${chDu.code}`);
  const hd = goiCong({ chuong: '38', huongDan: '1' });
  can(hd.code === 200 && hd.json.khaiQuatChuong.length === ch.json.khaiQuatConLai.chuong && hd.json.khaiQuatPhan.length === ch.json.khaiQuatConLai.phan && !hd.json.khaiQuatConLai, `huongDan ${hd.code}`);
  can(!goiCong({ chuong: '38', huongDan: '0' }).json.khaiQuatChuong && /huongDan chỉ nhận/.test(loi({ chuong: '38', huongDan: 'co' })), 'huongDan=0 khong kem, gia tri la thi 400');
  for (const nut of ['38', '84', 'chuong:38']) can(loi({ nut }) === 'nut phải là mã HS 4–8 số (kể cả nút :tdN) hoặc bieu:<mã>.', `nut ${nut} qua cong phai la loi nhu truoc: ${loi({ nut })}`);
  can(loi({ chuong: '77' }) === 'Chương không có trong Biểu.', loi({ chuong: '77' }));
  for (const chuong of ['38.', 'Chuong:38', '380']) can(/^chuong phải là mã chương 2 số/.test(loi({ chuong })), `chuong ${chuong}: ${loi({ chuong })}`);
  for (const rong of [{}, { goc: '0' }, { chuong: ' ' }, { ungVienChuong: '33,34,38' }]) can(/^Cần \?goc=1, \?chuong=.*\?ungVien=.*\?nut=/.test(loi(rong)), `${JSON.stringify(rong)}: ${loi(rong)}`);
  // goc là bộ chọn: giá trị lạ thì 400, không lặng lẽ bỏ qua rồi chạy bộ chọn gửi kèm; goc=0 là không chọn bậc gốc, lời gọi cũ chạy như cũ.
  for (const la of [{ goc: 'yes' }, { goc: '2', chuong: '38' }, { goc: 'yes', nut: '3808' }]) can(loi(la) === 'Tham số goc chỉ nhận 1/on/true hoặc 0/off/false.', `${JSON.stringify(la)}: ${loi(la)}`);
  can(goiCong({ goc: '0', nut: '392690' }).json?.nut === 'bieu:392690' && goiCong({ goc: 'off', chuong: '38' }).json?.bac === 'nhóm trong chương', 'goc=0 thi bo chon khac chay nhu khong co goc');
  // Gói bậc 2 số (bản rút từ hồ sơ đọc một lần) KHÔNG mở ra cổng.
  can(goiCong({ goc: '1', ungVienChuong: '33,34,38' }).json?.bac === 'gốc', 'ungVienChuong gui kem goc cung khong mo goi bac 2 so');
  for (const lan of [{ goc: '1', nut: '392690' }, { goc: '1', ungVien: '3926' }, { goc: '1', chuong: '38' }, { chuong: '38', nut: '392690' }, { chuong: '38', ungVien: '3926' }, { goc: '1', chuong: '38', nut: '3926', ungVien: '3304' }]) {
    can(loi(lan) === 'Mỗi lần gọi chỉ dùng MỘT bộ chọn: goc, chuong, ungVien hoặc nut.', `${JSON.stringify(lan)}: ${loi(lan)}`);
  }
  const cu = goiCong({ nut: '392690', ungVien: '3304', q: Q });
  can(cu.code === 200 && cu.json.nut === 'bieu:392690' && cu.json.luaChon.length === 8, 'nut + ungVien nhu cu (nut thang)');
  can(goiCong({ goc: '1' }, {}).code === 401 && goiCong({ chuong: '38', du: '1' }, {}).code === 401, 'bac goc va bac Chuong cung kin nhu cac bac khac');
});
// Biểu là đầu vào của cả hai bậc. Biểu cụt, có dòng hỏng, thiếu tệp hay đọc lỗi đều phải thành lỗi kho, không thành gói thiếu Chương,
// gói thiếu nhóm, cũng không thành lỗi đầu vào "Chương không có trong Biểu"; lần đọc hỏng không được lưu đệm.
ca('bieu-thieu-hay-hong-thi-bao-loi-kho-khong-luu-dem', () => {
  const dongBieu = docTepKho('bieu.jsonl').split('\n').filter(Boolean);
  can(dongBieu.length === KHO_BIEU.length, 'so dong cua Bieu phai khop ban da doc');
  const viTri = (id) => { const i = KHO_BIEU.findIndex((x) => x.id === id); can(i >= 0, `khong thay ${id} trong Bieu`); return i; };
  // Bản Biểu thiếu được dựng theo NÚT bị mất (không theo vị trí dòng), nên ca kiểm không phụ thuộc thứ tự ghi của tệp.
  const chiGiu = (dk) => dongBieu.filter((l, i) => dk(KHO_BIEU[i].id.slice(5))).join('\n');
  const hongDong = (id) => { const i = viTri(id); return dongBieu.map((l, k) => (k === i ? l.slice(0, 40) : l)).join('\n'); };
  // 1a. Biểu chỉ còn 50 dòng Chương đầu (tệp cụt ngay trong khối dòng Chương): gốc không được trả 50 Chương; Chương nào cũng mất hết nhóm nên là lỗi kho.
  const [g0, c38mat] = voiTepHong('bieu.jsonl', () => chiGiu((ma) => /^\d{2}$/.test(ma) && ma < '51'), () => [goiBac({ goc: true }), goiBac({ chuong: '38', du: true })]);
  can(laLoiKho(g0, /Biểu thiếu Chương 51, 52, 53, 54, 55, …/) && laLoiKho(c38mat, /Biểu không có nhóm nào của Chương 38/), `Bieu chi con 50 dong Chuong: ${JSON.stringify(g0).slice(0, 160)}`);
  // 1b. Biểu đủ 97 dòng Chương nhưng mất mọi nhóm và dòng dưới từ Chương 51 trở đi: gốc lỗi vì thiếu nhóm; Chương 84 là lỗi kho chứ không phải
  //     "không có trong Biểu"; Chương 38 còn nguyên thì vẫn đủ; Chương 77 không có bản ghi gốc nên vẫn là lỗi đầu vào.
  const matTu51 = chiGiu((ma) => /^\d{2}$/.test(ma) || ma.slice(0, 2) < '51');
  const [g1, c84, c84gon, c38, c77] = voiTepHong('bieu.jsonl', () => matTu51, () => [goiBac({ goc: true }), goiBac({ chuong: '84', du: true }), goiBac({ chuong: '84' }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '77' })]);
  can(laLoiKho(g1, /Biểu thiếu \d+ nhóm có chú giải trong kho: 5101, 5102, 5103, 5104, 5105, …/), `Bieu mat nhom tu Chuong 51, goc: ${JSON.stringify(g1).slice(0, 160)}`);
  can(laLoiKho(c84, /Biểu không có nhóm nào của Chương 84/) && laLoiKho(c84gon, /Chương 84/), `Bieu thieu, Chuong 84: ${JSON.stringify(c84).slice(0, 160)}`);
  can(JSON.stringify(c38) === C38_LANH && JSON.stringify(c77) === LOI_DAU_VAO_CHUONG, 'Bieu mat nhom tu Chuong 51: Chuong 38 van du, Chuong 77 van la loi dau vao');
  const cong84 = voiTepHong('bieu.jsonl', () => matTu51, () => goiCong({ chuong: '84', du: '1' }));
  can(cong84.code === 503 && cong84.json.error === 'GOI_BAC_LOI' && /Chương 84/.test(cong84.json.message), `cong, Bieu thieu: ${cong84.code} ${JSON.stringify(cong84.json)}`);
  // 1c. Biểu mất cả dòng Chương lẫn mọi dòng của các Chương từ 51 trở đi (tệp cụt ở ranh giới Chương): gốc lỗi vì lệch tập Chương.
  const g1c = voiTepHong('bieu.jsonl', () => chiGiu((ma) => ma.slice(0, 2) < '51'), () => goiBac({ goc: true }));
  can(laLoiKho(g1c, /Biểu thiếu Chương 51, 52, 53, 54, 55, …/), `Bieu mat tu Chuong 51: ${JSON.stringify(g1c).slice(0, 160)}`);
  // 2. Biểu mất mọi dòng từ nhóm 38.08 trở đi trong Chương 38 (tệp cụt giữa Chương): bậc Chương không được trả 7 nhóm (có du hay không); gốc cũng lỗi.
  const giua = voiTepHong('bieu.jsonl', () => chiGiu((ma) => /^\d{2}$/.test(ma) || ma.slice(0, 4) < '3808'), () => [goiBac({ chuong: '38', du: true }), goiBac({ chuong: '38' }), goiBac({ goc: true })]);
  can(laLoiKho(giua[0], /Biểu thiếu \d+ nhóm có chú giải trong kho: 3808, 3809, 3810, 3811, 3812, …/) && laLoiKho(giua[1], /3808/) && laLoiKho(giua[2], /Biểu thiếu \d+ nhóm có chú giải trong kho: 3808,/), `Bieu mat tu 38.08: ${JSON.stringify(giua[0]).slice(0, 160)}`);
  // 3. Đúng một dòng hỏng (nhóm 38.08), mọi dòng khác còn: Chương 38 không được trả 26 nhóm; gốc đủ 97 Chương vẫn phải lỗi vì thiếu nhóm;
  //    Chương 39 không mất dòng nào cũng báo lỗi kho, vì tệp có dòng hỏng thì không biết phần mất thuộc Chương nào.
  const motDong = voiTepHong('bieu.jsonl', () => hongDong('bieu:3808'), () => [goiBac({ chuong: '38', du: true }), goiBac({ goc: true }), goiBac({ chuong: '39', du: true })]);
  can(laLoiKho(motDong[0], /Biểu thiếu 1 nhóm có chú giải trong kho: 3808 /) && laLoiKho(motDong[1], /Biểu thiếu 1 nhóm có chú giải trong kho: 3808 /) && laLoiKho(motDong[2], /^bieu\.jsonl hỏng: 1 dòng không đọc được; \d+ nút có cha không còn trong tệp \(bieu:3808/), `mot dong hong 38.08: ${JSON.stringify(motDong[1]).slice(0, 160)}`);
  // 4. Đúng một dòng Chương hỏng (bieu:38): gốc không được trả 96 Chương.
  const dongChuong = voiTepHong('bieu.jsonl', () => hongDong('bieu:38'), () => goiBac({ goc: true }));
  can(laLoiKho(dongChuong, /Biểu thiếu Chương 38 \(/), `dong Chuong 38 hong: ${JSON.stringify(dongChuong).slice(0, 160)}`);
  // 5. Chiều ngược lại: chuong.jsonl mất riêng bản ghi gốc của Chương 38 (các chú giải còn nguyên) thì gốc và bậc Chương 38 đều lỗi.
  const boGoc38 = docTepKho('chuong.jsonl').split('\n').filter((l) => !l || JSON.parse(l).id !== 'chuong:38').join('\n');
  can(/"chuong:38:cg:1"/.test(boGoc38) && !/"id":\s*"chuong:38"/.test(boGoc38), 'ban thu phai con chu giai va mat ban ghi goc Chuong 38');
  const matGoc = voiTepHong('chuong.jsonl', () => boGoc38, () => [goiBac({ goc: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '37', du: true })]);
  can(laLoiKho(matGoc[0], /chuong\.jsonl thiếu bản ghi gốc của Chương 38\./) && laLoiKho(matGoc[1], /chuong:38/) && !matGoc[2].loi, `mat ban ghi goc Chuong 38: ${JSON.stringify(matGoc[0]).slice(0, 160)}`);
  // 6. Thiếu tệp (nguồn báo không có): lỗi kho ở cả hai bậc; gỡ nguồn ra, KHÔNG đặt lại bộ đệm, gói phải lành ngay (cây rỗng không được lưu).
  const khongCo = { doc: (rel) => (rel === 'luat-goc/bieu.jsonl' ? null : undefined), co: (rel) => (rel === 'luat-goc/bieu.jsonl' ? false : undefined) };
  const thieu = voiNguonTep(khongCo, () => [goiBac({ goc: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '77' })], { datLaiSau: false });
  can(laLoiKho(thieu[0], /không đọc được Biểu/) && laLoiKho(thieu[1], /Biểu không có nhóm nào của Chương 38/) && JSON.stringify(thieu[2]) === LOI_DAU_VAO_CHUONG, `thieu tep Bieu: ${JSON.stringify(thieu[1]).slice(0, 160)}`);
  can(JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ goc: true })) === GOC_LANH, 'Bieu co lai thi goi phai lanh ma khong can dat lai bo dem');
  const thieuNem = voiTepHong('bieu.jsonl', () => null, () => [goiBac({ goc: true }), goiBac({ chuong: '38' })], { datLaiSau: false });
  can(thieuNem.every((r) => laLoiKho(r, /thiếu tệp bieu\.jsonl\./) && !/[\\/]/.test(r.loi[0])), `doc Bieu nem ENOENT: ${JSON.stringify(thieuNem[0])}`);
  can(JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'sau ENOENT cua Bieu, goi phai lanh ma khong can dat lai bo dem');
  // 7. Lỗi đọc thoáng qua ở đúng lần đọc Biểu đầu tiên: lần gọi ấy ném lỗi; lần sau nguồn đã lành thì gói lành, không cần đặt lại bộ đệm.
  let lan = 0;
  const thoangQua = { doc: (rel) => { if (rel === 'luat-goc/bieu.jsonl' && lan++ === 0) { const e = new Error('EMFILE: too many open files'); e.code = 'EMFILE'; throw e; } return undefined; } };
  const tq = voiNguonTep(thoangQua, () => [nem(() => goiBac({ chuong: '38', du: true })), JSON.stringify(goiBac({ chuong: '38', du: true })), JSON.stringify(goiBac({ goc: true }))], { datLaiSau: false });
  can(tq[0] && tq[0].code === 'EMFILE' && tq[1] === C38_LANH && tq[2] === GOC_LANH, `loi doc Bieu thoang qua khong duoc de lai cay rong: ${String(tq[1]).slice(0, 120)}`);
  // 8. Biểu rỗng và chuong.jsonl rỗng cùng lúc (hai tập Chương bằng nhau vì cùng rỗng): gốc vẫn là lỗi kho, không phải 21 Phần không có Chương.
  const cungRong = voiNhieuTep({ 'bieu.jsonl': '', 'chuong.jsonl': '' }, () => goiBac({ goc: true }));
  can(laLoiKho(cungRong, /không đọc được Biểu: không có Chương nào/), `Bieu va chuong.jsonl cung rong: ${JSON.stringify(cungRong).slice(0, 160)}`);
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ chuong: '77' })) === LOI_DAU_VAO_CHUONG, 'go nguon hong ra thi goi phai lanh');
});
// Tệp Biểu có dấu hỏng (dòng không đọc được, dòng không có id, nút mất cha): không biết phần mất thuộc Chương nào, nên bậc gốc và MỌI
// gói bậc Chương báo lỗi kho, kể cả Chương 98 là Chương không có chú giải chi tiết để đối chiếu nhóm. Tệp lành thì không có dấu hỏng.
ca('bieu-co-dau-hong-thi-ca-hai-bac-bao-loi-kho', () => {
  const { dauHongBieu } = require('../lib/tri-thuc/bac-bieu.js');
  datLaiGoiBac();
  can(JSON.stringify(dauHongBieu()) === '{"dongHong":0,"chaLac":[]}', `tep lanh khong duoc co dau hong: ${JSON.stringify(dauHongBieu())}`);
  const van = docTepKho('bieu.jsonl');
  const dong = van.split('\n').filter(Boolean);
  can(van.endsWith('}\n') && dong.length === KHO_BIEU.length, 'Bieu lanh phai ket thuc bang mot dong tron');
  const bonGoi = () => [goiBac({ goc: true }), goiBac({ chuong: '98', du: true }), goiBac({ chuong: '98' }), goiBac({ chuong: '38', du: true })];
  const tom = (ds) => JSON.stringify(ds.map((r) => r.loi || r.bac)).slice(0, 300);
  // 1. Tệp cụt giữa dòng cuối cùng (một dòng 8 số của Chương 98): mọi Chương và mọi nhóm 4 số còn đủ, dấu hiệu duy nhất là dòng cụt.
  const cutDuoi = van.slice(0, van.length - 30);
  can(!cutDuoi.endsWith('\n') && cutDuoi.split('\n').filter(Boolean).length === dong.length && /^bieu:98\d{6}$/.test(KHO_BIEU[KHO_BIEU.length - 1].id), 'ban cut phai dung giua dong cuoi, dong cuoi la dong 8 so cua Chuong 98');
  const r1 = voiTepHong('bieu.jsonl', () => cutDuoi, bonGoi);
  can(r1.every((r) => laLoiKho(r, /^bieu\.jsonl hỏng: 1 dòng không đọc được\.$/)), `cut giua dong cuoi: ${tom(r1)}`);
  // 2. Một dòng nhóm 4 số của Chương 98 hỏng: Chương 98 mất một nhóm mà không nguồn nào khác đối chiếu được.
  const i98 = KHO_BIEU.findIndex((x) => /^bieu:98\d{2}$/.test(x.id) && KHO_BIEU.some((y) => y.cha === x.id));
  can(i98 > 0, 'phai co nhom cua Chuong 98 co dong con');
  const hong98 = `${dong.map((l, k) => (k === i98 ? l.slice(0, 40) : l)).join('\n')}\n`;
  const r2 = voiTepHong('bieu.jsonl', () => hong98, bonGoi);
  can(r2.every((r) => laLoiKho(r, new RegExp(`^bieu\\.jsonl hỏng: 1 dòng không đọc được; \\d+ nút có cha không còn trong tệp \\(${KHO_BIEU[i98].id}`))), `dong nhom Chuong 98 hong: ${tom(r2)}`);
  // 3. Dòng đọc được nhưng không có id, và dòng JSON không phải bản ghi: cũng là dòng hỏng. Dòng chỉ có khoảng trắng thì không.
  const r3 = voiTepHong('bieu.jsonl', () => `${van}{"cha":"bieu:98"}\nnull\n`, bonGoi);
  can(r3.every((r) => laLoiKho(r, /^bieu\.jsonl hỏng: 2 dòng không đọc được\.$/)), `dong khong id: ${tom(r3)}`);
  const r3b = voiTepHong('bieu.jsonl', () => `${van}  \n\t\n`, () => [JSON.stringify(goiBac({ goc: true })), JSON.stringify(goiBac({ chuong: '38', du: true }))]);
  can(r3b[0] === GOC_LANH && r3b[1] === C38_LANH, 'dong chi co khoang trang khong phai dau hong');
  // 4. Mất một nút trung gian (phân nhóm 6 số còn dòng con): Chương và nhóm 4 số vẫn đủ, dấu hiệu là các dòng con mất cha.
  const giua = KHO_BIEU.find((x) => /^bieu:\d{6}$/.test(x.id) && KHO_BIEU.some((y) => y.cha === x.id));
  const conGiua = KHO_BIEU.filter((y) => y.cha === giua.id).map((y) => y.id);
  const matGiua = `${dong.filter((l, k) => KHO_BIEU[k].id !== giua.id).join('\n')}\n`;
  const r4 = voiTepHong('bieu.jsonl', () => matGiua, bonGoi);
  can(conGiua.length > 0 && r4.every((r) => laLoiKho(r, /^bieu\.jsonl hỏng: \d+ nút có cha không còn trong tệp \(/) && r.loi[0].startsWith(`bieu.jsonl hỏng: ${conGiua.length} nút`) && r.loi[0].includes(conGiua[0])), `mat nut giua ${giua.id}: ${tom(r4)}`);
  // 5. Qua cổng: 503, không phải 200 hay 400.
  const cong = voiTepHong('bieu.jsonl', () => cutDuoi, () => [goiCong({ goc: '1' }), goiCong({ chuong: '98', du: '1' })]);
  can(cong.every((c) => c.code === 503 && c.json.error === 'GOI_BAC_LOI' && /bieu\.jsonl hỏng: 1 dòng/.test(c.json.message)), `cong, Bieu co dong hong: ${JSON.stringify(cong)}`);
  // 6. Bậc 4 số trở xuống không đổi trong PR này: dòng hỏng ở nơi khác vẫn bị bỏ qua như cũ.
  const duoi = JSON.stringify(goiBac({ nut: '392690' }));
  can(JSON.stringify(voiTepHong('bieu.jsonl', () => cutDuoi, () => goiBac({ nut: '392690' }))) === duoi, 'bac duoi van nhu cu khi Bieu co dong hong o Chuong khac');
  // 7. Gỡ nguồn hỏng ra: gói lành, dấu hỏng về không.
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && dauHongBieu().dongHong === 0 && dauHongBieu().chaLac.length === 0, 'go nguon hong ra thi goi phai lanh');
});
// Quy tắc tổng quát: đủ đúng 13 nút, đúng thứ tự luật. Thiếu, thừa, lặp hay lệch thứ tự là lỗi kho ở cả hai bậc; nút lớp hướng dẫn
// lẫn vào thì bị lọc; ghiChu của bản ghi đi theo nút; lib/gir.js không giữ mãi một bản đọc thiếu.
ca('quy-tac-tong-quat-du-13-nut-dung-thu-tu', () => {
  // Chép tay theo Phụ lục II: Quy tắc 1; 2, 2(a), 2(b); 3, 3(a), 3(b), 3(c); 4; 5, 5(a), 5(b); 6.
  const MUOI_BA = ['gir:1', 'gir:2', 'gir:2:a', 'gir:2:b', 'gir:3', 'gir:3:a', 'gir:3:b', 'gir:3:c', 'gir:4', 'gir:5', 'gir:5:a', 'gir:5:b', 'gir:6'];
  can(giong(goiBac({ goc: true }).quyTacTongQuat.map((x) => x.id), MUOI_BA) && giong(girLib.GIR_ID_QUY_TAC, MUOI_BA), 'goc phai mang dung 13 nut Quy tac theo thu tu luat');
  const sua = (f) => (goi) => { const k = goi(); return { ...k, items: f(k.items) }; };
  const doiCho = (ds) => { const a = [...ds]; const i = a.findIndex((x) => x.id === 'gir:3:a'); [a[i], a[i + 1]] = [a[i + 1], a[i]]; return a; };
  for (const [ten, thay, mau] of [
    ['thieu 3(b)', sua((ds) => ds.filter((x) => x.id !== 'gir:3:b')), /thiếu Quy tắc tổng quát \(gir:3:b\)\./],
    ['cut sau 3(a)', sua((ds) => ds.slice(0, 6)), /thiếu Quy tắc tổng quát \(gir:3:b, gir:3:c, gir:4, gir:5, gir:5:a, gir:5:b, gir:6\)\./],
    ['doi cho 3(a) va 3(b)', sua(doiCho), /lệch danh sách 13 nút/],
    ['thua mot nut', sua((ds) => [...ds, { ...ds[0], id: 'gir:7' }]), /lệch danh sách 13 nút/],
    ['lap mot nut', sua((ds) => [...ds, ds[0]]), /lệch danh sách 13 nút/],
  ]) {
    for (const dv of [{ goc: true }, { chuong: '38', du: true }, { chuong: '38' }]) {
      const r = voiGir(thay, () => goiBac(dv));
      can(laLoiKho(r, mau), `${ten} ${JSON.stringify(dv)}: ${JSON.stringify(r).slice(0, 160)}`);
    }
  }
  const lanHuongDan = voiGir(sua((ds) => [...ds, { id: 'gir:1:ct:1', loai: 'QUY_TAC', lop: 'HUONG_DAN', nguyenVan: 'chu giai quy tac' }]), () => goiBac({ goc: true }));
  can(JSON.stringify(lanHuongDan) === GOC_LANH, 'nut lop huong dan lan vao thi bi loc, goi khong doi');
  const coGhiChu = voiGir(sua((ds) => ds.map((x) => (x.id === 'gir:3:b' ? { ...x, ghiChu: 'ghi chu thu' } : x))), () => goiBac({ goc: true }));
  can(coGhiChu.quyTacTongQuat.find((x) => x.id === 'gir:3:b').ghiChu === 'ghi chu thu' && coGhiChu.quyTacTongQuat.filter((x) => 'ghiChu' in x).length === 1, 'ghiChu cua ban ghi Quy tac phai di theo nut');
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'go nguon Quy tac hong ra thi goi phai lanh');
  // lib/gir.js: tệp cụt ở lần đọc đầu thì lần sau đọc lại; bản đọc đủ mới được lưu đệm. Dựng một bản mô-đun mới để có bộ đệm trống.
  const duongGir = require.resolve('../lib/gir.js');
  const banDangDung = require.cache[duongGir];
  const docGoc = fs.readFileSync;
  const dongGir = docTepKho('gir.jsonl').split('\n').filter(Boolean);
  const girCut = dongGir.slice(0, dongGir.findIndex((l) => JSON.parse(l).id === 'gir:3:b')).join('\n');
  let dangCut = true;
  delete require.cache[duongGir];
  try {
    fs.readFileSync = function docThu(p, ...a) { return dangCut && /gir\.jsonl$/.test(String(p)) ? girCut : docGoc.call(this, p, ...a); };
    const girMoi = require('../lib/gir.js');
    const soNut = () => girMoi.traNguyenVanGir({ includeExplanatory: false }).items.length;
    const lanCut = soNut();
    dangCut = false;
    const lanLanh = soNut();
    dangCut = true;
    can(girMoi !== girLib && lanCut === 6 && lanLanh === 13 && soNut() === 13, `gir.js: tep cut ${lanCut} nut, tep lanh ${lanLanh} nut, sau do phai giu ban du`);
  } finally { fs.readFileSync = docGoc; require.cache[duongGir] = banDangDung; }
  can(require('../lib/gir.js') === girLib, 'tra lai ban mo-dun gir dang dung');
});
// Dải phân chương sai là lỗi kho: mỗi dải đúng dạng (nhóm 4 số của Chương, tu <= den), các dải tăng dần, mỗi nhóm của Chương theo Biểu
// nằm trong đúng một dải. Chương không có phân chương không bị ảnh hưởng.
ca('dai-phan-chuong-sai-thi-bao-loi-kho', () => {
  const bang = JSON.parse(docTepKho('phan-chuong-nhom.json'));
  const sua = (f) => JSON.stringify({ ...bang, muc: bang.muc.map(f) });
  const V = 'chuong:29:pc:V';
  const SAI_DANG = /^Kho luật thiếu dải nhóm của phân chương: chuong:29:pc:V\.$/;
  for (const [ten, noiDung, mau] of [
    ['dai V trum ca Chuong', sua((r) => (r.id === V ? { ...r, tu: '2901', den: '2942' } : r)), /không khớp Biểu ở Chương 29: dải không tăng dần tại chuong:29:pc:V, chuong:29:pc:VI; nhóm không nằm trong đúng một dải: 2901,/],
    ['dai V bo sot 29.13', sua((r) => (r.id === V ? { ...r, den: '2912' } : r)), /không khớp Biểu ở Chương 29: nhóm không nằm trong đúng một dải: 2913\.$/],
    ['dai V tro toi nhom khong co', sua((r) => (r.id === V ? { ...r, tu: '2999', den: '2999' } : r)), /không khớp Biểu ở Chương 29: dải không tăng dần tại chuong:29:pc:VI; nhóm không nằm trong đúng một dải: 2912, 2913\.$/],
    ['moi dai giong nhau', sua((r) => (r.chuong === '29' ? { ...r, tu: '2901', den: '2904' } : r)), /không khớp Biểu ở Chương 29: dải không tăng dần/],
    ['hai dai dau doi cho', sua((r) => (r.id === 'chuong:29:pc:I' ? { ...r, tu: '2905', den: '2906' } : r.id === 'chuong:29:pc:II' ? { ...r, tu: '2901', den: '2904' } : r)), /không khớp Biểu ở Chương 29: dải không tăng dần tại chuong:29:pc:II\.$/],
    ['den sai Chuong', sua((r) => (r.id === V ? { ...r, den: '3001' } : r)), SAI_DANG],
    ['tu khong du 4 so', sua((r) => (r.id === V ? { ...r, tu: '29' } : r)), SAI_DANG],
    ['den thua mot so', sua((r) => (r.id === V ? { ...r, den: '29130' } : r)), SAI_DANG],
    ['tu lon hon den', sua((r) => (r.id === V ? { ...r, tu: '2913', den: '2912' } : r)), SAI_DANG],
  ]) {
    const [r29, r38, gon29] = voiTepHong('phan-chuong-nhom.json', () => noiDung, () => [goiBac({ chuong: '29', du: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '29' })]);
    can(laLoiKho(r29, mau) && !r29.phanChuong, `${ten}: ${JSON.stringify(r29).slice(0, 200)}`);
    can(JSON.stringify(r38) === C38_LANH && !gon29.loi, `${ten}: goi khong can bang dai khong duoc hong`);
  }
  can(JSON.stringify(goiBac({ chuong: '29', du: true })) === C29_LANH, 'go bang hong ra thi goi phai lanh');
});
// Chữ thiếu ở lớp hướng dẫn của Phần và ở chú giải phân nhóm (của Chương, của Phần) cũng là lỗi kho như mọi mục khác trong gói.
ca('thieu-chu-o-huong-dan-cua-phan-va-chu-giai-phan-nhom', () => {
  const kqPhan = nutKho(KHO_PHAN, 'phan:VI', khongLuat)[0];
  const hongKq = voiNguonChu((x, that) => (x === kqPhan ? null : that()), () => goiBac({ chuong: '38', kemHuongDan: true }));
  can(/^phan:VI:/.test(kqPhan) && laLoiKho(hongKq, /Nguồn chữ thiếu nguyên văn của 1 nút/) && hongKq.loi[0].includes(kqPhan), `thieu chu ${kqPhan}: ${JSON.stringify(hongKq).slice(0, 160)}`);
  can(!voiNguonChu((x, that) => (x === kqPhan ? null : that()), () => goiBac({ chuong: '38', du: true })).loi, 'goi khong kem lop huong dan khong duoc loi vi lop huong dan thieu chu');
  const pnChuong = KHO_CHUONG.find(laLuat('CHU_GIAI_PHAN_NHOM')).id;
  const pnPhan = KHO_PHAN.find(laLuat('CHU_GIAI_PHAN_NHOM')).id;
  const chuongCuaPhan = String(PHAN_HS.find(([p]) => p === pnPhan.split(':')[1])[1]).padStart(2, '0');
  for (const [id, cc] of [[pnChuong, pnChuong.slice(7, 9)], [pnPhan, chuongCuaPhan]]) {
    const lanh = goiBac({ chuong: cc, du: true });
    can(!lanh.loi && lanh.chuGiaiPhanNhom.some((x) => x.id === id), `${id} phai nam trong chuGiaiPhanNhom cua Chuong ${cc}`);
    const hong = voiNguonChu((x, that) => (x === id ? '  ' : that()), () => goiBac({ chuong: cc, du: true }));
    can(laLoiKho(hong, /Nguồn chữ thiếu nguyên văn của 1 nút/) && hong.loi[0].includes(id), `thieu chu ${id}: ${JSON.stringify(hong).slice(0, 160)}`);
  }
});
// Lời dẫn phải trỏ đúng bộ chọn đang có; bậc gốc không diễn lại chú giải Chương 98 và không đổi theo du, q, kemHuongDan.
ca('loi-dan-tro-dung-bo-chon', () => {
  const g = goiBac({ goc: true });
  can(/goiBac\(\{ chuong: "<chương 2 số>", du: true \}\)/.test(g.huongDan) && !/goiBac\(\{ nut/.test(g.huongDan), `loi dan bac goc phai tro toi bo chon chuong: ${g.huongDan}`);
  can(/chuongNgoaiPhan là Chương đứng ngoài 21 Phần: cách áp dụng nằm trong chú giải của chính Chương đó, đọc bằng goiBac\(\{ chuong, du: true \}\)\./.test(g.huongDan), 'loi dan bac goc phai chi cach doc Chuong ngoai Phan');
  can(!/Chương 01|97|riêng Việt Nam|soát sau/.test(g.huongDan), 'loi dan bac goc khong dien lai chu giai Chuong 98');
  const gon = goiBac({ chuong: '38' });
  can(/goiBac\(\{ chuong, du: true \}\)/.test(gon.layDu) && !/nut/.test(gon.layDu), `layDu phai tro toi bo chon chuong: ${gon.layDu}`);
  for (const them of [{ du: false }, { du: true }, { q: Q }, { kemHuongDan: true }, { du: false, q: Q, kemHuongDan: true }]) can(JSON.stringify(goiBac({ goc: true, ...them })) === GOC_LANH, `bac goc khong doi theo ${JSON.stringify(them)}`);
});
// Tên Chương dài bất thường không làm chậm phép so tên (cắt dấu câu cuối bằng vòng lặp, không phải regex chạy bậc hai): 40.000 lần lặp dưới 2 giây.
ca('so-ten-chuong-khong-cham-va-cat-dung-dau-cau-cuoi', () => {
  const dai = `${'. '.repeat(40000)}x`;
  const t0 = performance.now();
  const r = voiNguonChu((id, that) => (id === 'chuong:38' ? dai : that()), () => goiBac({ chuong: '38' }));
  const ms = performance.now() - t0;
  can(!r.loi && r.chuong.tenTheoChuGiai === dai && ms < 2000, `ten Chuong 40.000 lan lap: ${ms.toFixed(0)} ms`);
  const tenBieu = VAN.get('bieu:38');
  for (const duoi of [' .', ';', ':', ',', ' ;:., . ']) can(!('tenTheoChuGiai' in voiNguonChu((id, that) => (id === 'chuong:38' ? `Chương 38: ${tenBieu}${duoi}` : that()), () => goiBac({ chuong: '38' })).chuong), `duoi ${JSON.stringify(duoi)} khong duoc tinh la ten khac`);
  for (const duoi of [' x', '.x', ' (a)']) can(voiNguonChu((id, that) => (id === 'chuong:38' ? `${tenBieu}${duoi}` : that()), () => goiBac({ chuong: '38' })).chuong.tenTheoChuGiai === `${tenBieu}${duoi}`, `duoi ${JSON.stringify(duoi)} la ten khac`);
});
// Cổng: huongDan chỉ được xét khi có chuong (lời gọi cũ kèm giá trị lạ cho kết quả y như không kèm); du không kéo theo lớp hướng dẫn;
// thông điệp 503 không mang đường dẫn tuyệt đối của máy chủ.
ca('cua-api-huong-dan-chi-voi-chuong-va-503-khong-lo-duong-dan', () => {
  for (const q of [{ nut: '3808', q: Q }, { ungVien: '3926,3304', q: Q }, { goc: '1' }]) {
    const kem = goiCong({ ...q, huongDan: 'co' }); const khong = goiCong(q);
    can(kem.code === 200 && khong.code === 200 && JSON.stringify(kem.json) === JSON.stringify(khong.json), `${JSON.stringify(q)} kem huongDan la: ${kem.code} ${JSON.stringify(kem.json).slice(0, 100)}`);
  }
  can(goiCong({ chuong: '38', huongDan: 'co' }).code === 400 && goiCong({ huongDan: 'co' }).code === 400, 'co chuong thi huongDan la van la 400; khong co bo chon van la 400');
  can(JSON.stringify(goiCong({ chuong: '38', du: '1', huongDan: '0' }).json) === C38_LANH && JSON.stringify(goiCong({ chuong: '38', du: '1' }).json) === C38_LANH, 'du=1 khong duoc keo theo lop huong dan');
  // Thông điệp 503 của lỗi bị ném chỉ ghép từ câu cố định, mã lỗi và tên tệp trần của e.path: không chép lời lỗi gốc, nên không có dấu
  // phân cách đường dẫn, không có tên thư mục của máy chủ, không có chữ của tệp. Thử đường dẫn có dấu cách, kiểu Windows, kiểu UNC.
  const DUONG_KIN = [
    '/srv/oz user/hs code api/data/luat-goc/chuong.jsonl',
    'C:\\Program Files\\oz hs\\data\\luat-goc\\chuong.jsonl',
    '\\\\may-chu-tep-01\\chia-se\\hs\\data\\luat-goc\\chuong.jsonl',
  ];
  const LO = /[\\/]|oz user|hs code api|Program Files|oz hs|may-chu-tep-01|chia-se|luat-goc|permission denied|MAT-KHAU/;
  const nemLoi = (code, duong, { coPath = true, ten = null } = {}) => () => { const e = new Error(`${code}: permission denied, open '${duong}' MAT-KHAU-BI-MAT`); e.code = code; if (coPath) e.path = duong; if (ten) e.name = ten; throw e; };
  // e.path trỏ vào một THƯ MỤC (ví dụ không liệt kê được thư mục kho) hoặc một tên không phải tệp dữ liệu: không nêu tên nào cả.
  for (const duong of ['/srv/oz user/hs code api/data/luat-goc', 'C:\\Program Files\\oz hs\\data\\luat-goc\\', '/srv/app/data/luat-goc/chuong.jsonl.bak', '/srv/app/.env']) {
    const thuMuc = voiTepHong('chuong.jsonl', nemLoi('EACCES', duong), () => goiCong({ chuong: '38', du: '1' }));
    can(thuMuc.code === 503 && thuMuc.json.message === 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi EACCES).' && !LO.test(thuMuc.json.message), `503 voi e.path khong phai tep du lieu ${duong}: ${JSON.stringify(thuMuc.json)}`);
  }
  for (const duong of DUONG_KIN) {
    const coDuong = voiTepHong('chuong.jsonl', nemLoi('EACCES', duong), () => goiCong({ chuong: '38', du: '1' }));
    can(coDuong.code === 503 && coDuong.json.error === 'GOI_BAC_LOI' && coDuong.json.message === 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi EACCES, tệp chuong.jsonl).', `503 voi e.path ${duong}: ${JSON.stringify(coDuong.json)}`);
    const khongPath = voiTepHong('chuong.jsonl', nemLoi('EACCES', duong, { coPath: false }), () => goiCong({ goc: '1' }));
    can(khongPath.code === 503 && khongPath.json.message === 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi EACCES).', `503 khong e.path ${duong}: ${JSON.stringify(khongPath.json)}`);
    // Thiếu tệp (ENOENT) đi đường lỗi kho: câu do lib soạn, cũng chỉ còn tên tệp trần, dù đường dẫn nằm ở e.path hay trong lời lỗi.
    for (const coPath of [true, false]) {
      const enoent = voiTepHong('chuong.jsonl', nemLoi('ENOENT', duong, { coPath }), () => [goiCong({ chuong: '38', du: '1' }), goiBac({ goc: true })]);
      can(enoent[0].code === 503 && enoent[0].json.message === 'Kho luật gốc thiếu tệp chuong.jsonl.' && laLoiKho(enoent[1], /^Kho luật gốc thiếu tệp chuong\.jsonl\.$/), `ENOENT ${duong} coPath=${coPath}: ${JSON.stringify(enoent[0].json)}`);
    }
    // Lỗi thiếu tệp chỉ mang e.path (lời lỗi không trích đường dẫn): tên tệp lấy từ e.path. Không có cả hai thì không nêu tên tệp.
    const chiPath = voiTepHong('chuong.jsonl', () => { const e = new Error('ENOENT: no such file or directory'); e.code = 'ENOENT'; e.path = duong; throw e; }, () => goiBac({ chuong: '38' }));
    can(laLoiKho(chiPath, /^Kho luật gốc thiếu tệp chuong\.jsonl\.$/), `ENOENT chi co e.path ${duong}: ${JSON.stringify(chiPath)}`);
    for (const r of [coDuong, khongPath]) can(!LO.test(r.json.message), `503 lo duong dan hoac loi goc: ${JSON.stringify(r.json)}`);
  }
  const khongTen = voiTepHong('chuong.jsonl', () => { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; }, () => goiBac({ chuong: '38' }));
  can(laLoiKho(khongTen, /^Kho luật gốc thiếu tệp\.$/), `ENOENT khong co duong dan: ${JSON.stringify(khongTen)}`);
  // Mã lỗi lạ (không phải chữ, số, gạch dưới) không được chép: lùi về e.name, e.name cũng lạ thì ghi "Error".
  const maLa = voiTepHong('chuong.jsonl', nemLoi('/srv/oz user/x', DUONG_KIN[0], { coPath: false }), () => goiCong({ chuong: '38' }));
  can(maLa.code === 503 && maLa.json.message === 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi Error).' && !LO.test(maLa.json.message), `ma loi la: ${JSON.stringify(maLa.json)}`);
  const tenLa = voiTepHong('chuong.jsonl', nemLoi('C:\\oz hs', DUONG_KIN[1], { coPath: false, ten: 'Lỗi ở /srv/oz user' }), () => goiCong({ chuong: '38' }));
  can(tenLa.code === 503 && tenLa.json.message === 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi Error).', `ten loi la: ${JSON.stringify(tenLa.json)}`);
  // Dòng sai cú pháp JSON: lời lỗi của JSON.parse có thể trích chữ của tệp (tuỳ bản Node); thông điệp 503 chỉ ghi tên loại lỗi.
  const LOI_CU_PHAP = 'Không dựng được gói bậc: lỗi khi đọc kho luật hoặc khi dựng gói (mã lỗi SyntaxError).';
  const dongSai = `${docTepKho('chuong.jsonl')}MAT-KHAU-BI-MAT{"id":"chuong:38:cg:99","lop":"LUAT"}\n`;
  can(nem(() => voiTepHong('chuong.jsonl', () => dongSai, () => goiBac({ chuong: '38' }))) instanceof SyntaxError, 'dong sai cu phap van la loi doc (nem SyntaxError)');
  const c503cp = voiTepHong('chuong.jsonl', () => dongSai, () => goiCong({ chuong: '38', du: '1' }));
  can(c503cp.code === 503 && c503cp.json.message === LOI_CU_PHAP, `503 loi cu phap: ${JSON.stringify(c503cp.json)}`);
  const trichChu = () => { throw new SyntaxError('Unexpected token \'M\', "MAT-KHAU-BI-MAT{"id""... is not valid JSON'); };
  const c503tc = voiTepHong('phan.jsonl', trichChu, () => goiCong({ goc: '1' }));
  can(c503tc.code === 503 && c503tc.json.message === LOI_CU_PHAP && !LO.test(c503tc.json.message), `503 loi goc trich chu cua tep: ${JSON.stringify(c503tc.json)}`);
  const thieuTep = voiTepHong('chuong.jsonl', () => null, () => goiBac({ chuong: '38' }));
  can(laLoiKho(thieuTep, /thiếu tệp chuong\.jsonl\./) && !/[\\/]/.test(thieuTep.loi[0]), `loi thieu tep chi neu ten tep: ${JSON.stringify(thieuTep)}`);
  can(goiCong({ chuong: '38', du: '1' }).code === 200, 'go nguon hong ra thi cong phai lanh');
});
// Bản ghi của phan.jsonl, chuong.jsonl phải hợp lệ: là đối tượng, id là chuỗi đúng dạng của kho, lop đúng là LUAT hoặc HUONG_DAN. Dòng đọc
// được mà không hợp lệ thì không biết nó là chú giải của Phần, Chương nào và thuộc lớp nào: bậc gốc và MỌI gói bậc Chương báo lỗi kho,
// nêu tên tệp và số bản ghi hỏng; không lặng lẽ bỏ bản ghi, không xếp nhầm một chú giải pháp lý sang lớp hướng dẫn.
ca('ban-ghi-phan-chuong-khong-hop-le-thi-bao-loi-kho', () => {
  const thayDong = (tep, id, f) => docTepKho(tep).split('\n').map((l) => (l && JSON.parse(l).id === id ? f(JSON.parse(l)) : l)).join('\n');
  const boKhoa = (khoa) => (o) => { const b = { ...o }; delete b[khoa]; return JSON.stringify(b); };
  const doi = (them) => (o) => JSON.stringify({ ...o, ...them });
  const NUT = 'chuong:38:cg:1:a:2';
  const bonGoi = () => [goiBac({ goc: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '38' }), goiBac({ chuong: '98', du: true })];
  const tom = (ds) => JSON.stringify(ds.map((r) => r.loi || r.bac)).slice(0, 260);
  const MAU_CHUONG = /^chuong\.jsonl hỏng: 1 bản ghi không hợp lệ \(không phải bản ghi, id không đúng dạng của kho, hoặc lop không phải LUAT, HUONG_DAN\)\.$/;
  can(KHO_CHUONG.some((x) => x.id === NUT && x.lop === 'LUAT') && goiBac({ chuong: '38', du: true }).chuGiaiChuong.some((x) => x.id === NUT), 'nut thu phai la chu giai lop LUAT co trong goi lanh');
  for (const [ten, f] of [
    ['doi tuong rong', () => '{}'], ['null', () => 'null'], ['mang', () => '[]'], ['chuoi', () => `"${NUT}"`], ['so', () => '38'], ['true', () => 'true'],
    ['khong co id', boKhoa('id')], ['id la so', doi({ id: 38 })], ['id rong', doi({ id: '' })], ['id sai dang', doi({ id: 'chuong:3B:cg:1:a:2' })],
    ['id thieu mot so', doi({ id: 'chuong:3:cg:1:a:2' })], ['id cua tep khac', doi({ id: 'nhom:3808:ct:1' })], ['id co khoang trang dau', doi({ id: ` ${NUT}` })],
    ['khong co lop', boKhoa('lop')], ['lop LUẬT', doi({ lop: 'LUẬT' })], ['lop luat', doi({ lop: 'luat' })], ['lop null', doi({ lop: null })], ['lop co khoang trang', doi({ lop: 'LUAT ' })], ['lop la mang', doi({ lop: ['LUAT'] })],
  ]) {
    const r = voiTepHong('chuong.jsonl', () => thayDong('chuong.jsonl', NUT, f), bonGoi);
    can(r.every((x) => laLoiKho(x, MAU_CHUONG)), `chuong.jsonl, ${ten}: ${tom(r)}`);
  }
  // Bản ghi gốc của Chương hỏng: câu lỗi là "bản ghi không hợp lệ", không phải "thiếu bản ghi gốc" (tệp không cụt, tệp có bản ghi hỏng).
  const gocHong = voiTepHong('chuong.jsonl', () => thayDong('chuong.jsonl', 'chuong:38', boKhoa('lop')), bonGoi);
  can(gocHong.every((x) => laLoiKho(x, MAU_CHUONG)), `ban ghi goc chuong:38 hong: ${tom(gocHong)}`);
  // phan.jsonl: một chú giải Phần VI bị mất lop thì mọi Chương của Phần VI (28 đến 38), Chương ngoài Phần và bậc gốc đều báo lỗi kho.
  const MAU_PHAN = /^phan\.jsonl hỏng: 1 bản ghi không hợp lệ \(/;
  const phanHong = voiTepHong('phan.jsonl', () => thayDong('phan.jsonl', 'phan:VI:cg:2', boKhoa('lop')), () => [goiBac({ goc: true }), goiBac({ chuong: '98', du: true }), ...CHUONG_BIEU.filter((cc) => phanCua(cc) === 'VI').flatMap((cc) => [goiBac({ chuong: cc, du: true }), goiBac({ chuong: cc })])]);
  can(phanHong.length === 24 && phanHong.every((x) => laLoiKho(x, MAU_PHAN)), `phan.jsonl mat lop: ${tom(phanHong)}`);
  // Hỏng ở cả hai tệp: nêu từng tệp với số đếm riêng, theo thứ tự đọc.
  const haiTep = voiNhieuTep({
    'phan.jsonl': `${thayDong('phan.jsonl', 'phan:VI:cg:2', () => '{}')}\nnull\n`,
    'chuong.jsonl': `${thayDong('chuong.jsonl', NUT, boKhoa('id'))}\n[]\n{"id":"chuong:38:cg:99"}\n`,
  }, bonGoi);
  can(haiTep.every((x) => laLoiKho(x, /^phan\.jsonl hỏng: 2 bản ghi không hợp lệ; chuong\.jsonl hỏng: 3 bản ghi không hợp lệ \(/)), `hong o ca hai tep: ${tom(haiTep)}`);
  // Chương mất hết nhóm trong Biểu mà bản ghi gốc của nó nằm trong số bản ghi hỏng: vẫn là lỗi kho, không thành "Chương không có trong Biểu".
  const dongBieu = docTepKho('bieu.jsonl').split('\n').filter(Boolean);
  const bieuMat38 = dongBieu.filter((l, i) => KHO_BIEU[i].id === 'bieu:38' || !KHO_BIEU[i].id.startsWith('bieu:38')).join('\n');
  const matCaHai = voiNhieuTep({ 'bieu.jsonl': bieuMat38, 'chuong.jsonl': thayDong('chuong.jsonl', 'chuong:38', doi({ id: 'chuong:3B' })) }, () => [goiBac({ chuong: '38', du: true }), goiBac({ chuong: '38' })]);
  can(matCaHai.every((x) => laLoiKho(x, MAU_CHUONG)), `Bieu mat nhom Chuong 38 va ban ghi goc hong: ${tom(matCaHai)}`);
  // Cổng: 503, không phải 200 hay 400.
  const cong = voiTepHong('chuong.jsonl', () => thayDong('chuong.jsonl', NUT, boKhoa('lop')), () => [goiCong({ goc: '1' }), goiCong({ chuong: '38', du: '1' }), goiCong({ chuong: '29' })]);
  can(cong.every((c) => c.code === 503 && c.json.error === 'GOI_BAC_LOI' && /^chuong\.jsonl hỏng: 1 bản ghi không hợp lệ/.test(c.json.message)), `cong, ban ghi hong: ${JSON.stringify(cong).slice(0, 240)}`);
  // Không báo oan: dòng trắng, dòng chỉ có khoảng trắng và cuối dòng kiểu Windows không phải bản ghi hỏng; bản ghi có thêm khoá lạ vẫn hợp lệ.
  for (const tep of ['phan.jsonl', 'chuong.jsonl']) {
    const van = docTepKho(tep);
    for (const [ten, noiDung] of [['dong trang', `\n  \n${van}\n\t\n   \n`], ['cuoi dong Windows', van.split('\n').join('\r\n')], ['them khoa la', van.split('\n').map((l) => (l ? JSON.stringify({ ...JSON.parse(l), khoaLa: 1 }) : l)).join('\n')]]) {
      const r = voiTepHong(tep, () => noiDung, () => [JSON.stringify(goiBac({ goc: true })), JSON.stringify(goiBac({ chuong: '38', du: true })), JSON.stringify(goiBac({ chuong: '29', du: true }))]);
      can(r[0] === GOC_LANH && r[1] === C38_LANH && r[2] === C29_LANH, `${tep}, ${ten}: khong duoc bao loi oan hay doi goi`);
    }
  }
  // Dòng sai cú pháp JSON vẫn là lỗi đọc như trước (ném SyntaxError), không phải bản ghi hỏng.
  can(nem(() => voiTepHong('chuong.jsonl', () => thayDong('chuong.jsonl', NUT, (o) => JSON.stringify(o).slice(0, 40)), () => goiBac({ goc: true }))) instanceof SyntaxError, 'dong sai cu phap phai nem SyntaxError');
  // Bậc 4 số trở xuống không đọc hai tệp này qua đường mới: không đổi.
  const duoi = JSON.stringify(goiBac({ nut: '392690' }));
  can(JSON.stringify(voiTepHong('chuong.jsonl', () => thayDong('chuong.jsonl', NUT, boKhoa('lop')), () => goiBac({ nut: '392690' }))) === duoi, 'bac duoi van nhu cu khi chuong.jsonl co ban ghi hong');
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ chuong: '77' })) === LOI_DAU_VAO_CHUONG, 'go nguon hong ra thi goi phai lanh, Chuong 77 van la loi dau vao');
});
// Chương 98 không có chú giải chi tiết để đối chiếu nhóm, nên các phép soát còn lại phải phủ cả Chương này: Biểu mất trọn Chương 98,
// Biểu còn dòng Chương 98 mà mất hết nhóm, hay chuong.jsonl mất bản ghi gốc của Chương 98 đều là lỗi kho, không phải gói thiếu Chương
// hay lỗi đầu vào "Chương không có trong Biểu".
ca('chuong-98-mat-trong-bieu-hay-trong-chuong-jsonl-thi-bao-loi-kho', () => {
  const dongBieu = docTepKho('bieu.jsonl').split('\n').filter(Boolean);
  const chiGiu = (dk) => dongBieu.filter((l, i) => dk(KHO_BIEU[i].id.slice(5))).join('\n');
  const tom = (ds) => JSON.stringify(ds.map((r) => r.loi || r.bac || r.code)).slice(0, 300);
  // 1. Biểu mất trọn Chương 98 (dòng Chương và mọi dòng dưới): gốc không được trả 96 Chương; bậc Chương 98 là lỗi kho.
  const matTron = chiGiu((ma) => !ma.startsWith('98'));
  can(!/"id":\s*"bieu:98/.test(matTron) && /"id":\s*"bieu:9706"/.test(matTron), 'ban thu phai mat tron Chuong 98 va con Chuong 97');
  const r1 = voiTepHong('bieu.jsonl', () => matTron, () => [goiBac({ goc: true }), goiBac({ chuong: '98', du: true }), goiBac({ chuong: '98' })]);
  can(laLoiKho(r1[0], /^Kho luật lệch danh sách Chương: Biểu thiếu Chương 98 \(/) && laLoiKho(r1[1], /^Biểu không có nhóm nào của Chương 98 /) && laLoiKho(r1[2], /^Biểu không có nhóm nào của Chương 98 /), `Bieu mat tron Chuong 98: ${tom(r1)}`);
  // 2. Biểu còn dòng Chương 98 nhưng mất mọi nhóm của Chương 98 (tệp cụt đúng ranh giới giữa Chương 97 và 98): bậc Chương 98 là lỗi kho.
  const matNhom = chiGiu((ma) => ma === '98' || !ma.startsWith('98'));
  can(/"id":\s*"bieu:98"/.test(matNhom) && !/"id":\s*"bieu:98\d/.test(matNhom), 'ban thu phai con dong Chuong 98 va mat moi nhom cua no');
  const r2 = voiTepHong('bieu.jsonl', () => matNhom, () => [goiBac({ chuong: '98', du: true }), goiBac({ chuong: '98' }), goiCong({ chuong: '98', du: '1' })]);
  can(laLoiKho(r2[0], /^Biểu không có nhóm nào của Chương 98 dù chuong\.jsonl có Chương này/) && laLoiKho(r2[1], /^Biểu không có nhóm nào của Chương 98 /) && r2[2].code === 503 && /Chương 98/.test(r2[2].json.message), `Bieu mat nhom Chuong 98: ${tom(r2)} ${JSON.stringify(r2[2].json)}`);
  // 3. chuong.jsonl mất riêng bản ghi gốc của Chương 98 (chú giải còn nguyên): gốc và bậc Chương 98 lỗi; Chương 97 không bị ảnh hưởng.
  const boGoc98 = docTepKho('chuong.jsonl').split('\n').filter((l) => !l || JSON.parse(l).id !== 'chuong:98').join('\n');
  can(/"chuong:98:cg:2:1"/.test(boGoc98) && !/"id":\s*"chuong:98"/.test(boGoc98), 'ban thu phai con chu giai va mat ban ghi goc Chuong 98');
  const r3 = voiTepHong('chuong.jsonl', () => boGoc98, () => [goiBac({ goc: true }), goiBac({ chuong: '98', du: true }), goiBac({ chuong: '98' }), goiBac({ chuong: '97', du: true })]);
  can(laLoiKho(r3[0], /chuong\.jsonl thiếu bản ghi gốc của Chương 98\.$/) && laLoiKho(r3[1], /^Kho luật thiếu bản ghi gốc chuong:98 /) && laLoiKho(r3[2], /chuong:98/) && !r3[3].loi, `chuong.jsonl mat ban ghi goc Chuong 98: ${tom(r3)}`);
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && !goiBac({ chuong: '98', du: true }).loi, 'go nguon hong ra thi goi phai lanh');
});
// Phép soát "Biểu đủ nhóm" dựa vào chú giải nhóm của nhom.jsonl. Kho có trên đĩa mà nhom.jsonl không có (hoặc không có chú giải nhóm nào)
// thì phép soát không chạy được: bậc gốc và mọi bậc Chương báo lỗi kho nêu tên tệp, không lặng lẽ bỏ soát. Chế độ không đĩa (cả thư mục
// kho không có trên đĩa, chữ lấy qua nguồn cắm) thì giữ như cũ: không soát chéo được, không báo lỗi oan.
ca('thieu-nhom-jsonl-thi-bao-loi-kho-con-khong-dia-thi-nhu-cu', () => {
  const ghim = require('../lib/tri-thuc/ghim-toa-do.js');
  const bonGoi = () => [goiBac({ goc: true }), goiBac({ chuong: '38', du: true }), goiBac({ chuong: '38' }), goiBac({ chuong: '98', du: true })];
  const tom = (ds) => JSON.stringify(ds.map((r) => r.loi || r.bac)).slice(0, 260);
  const MAU = /^Kho luật gốc thiếu tệp nhom\.jsonl hoặc tệp không có chú giải nhóm nào: không soát được Biểu có đủ nhóm 4 số hay không\.$/;
  // 1. Nguồn cắm báo nhom.jsonl không có (kho chữ đã nạp vẫn lành): lỗi kho ở cả hai bậc; gỡ nguồn ra, KHÔNG đặt lại bộ đệm, gói lành ngay.
  const khongCo = { doc: () => undefined, co: (rel) => (rel === 'luat-goc/nhom.jsonl' ? false : undefined) };
  const r1 = voiNguonTep(khongCo, bonGoi, { datLaiSau: false });
  can(r1.every((x) => laLoiKho(x, MAU)), `nguon bao khong co nhom.jsonl: ${tom(r1)}`);
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH, 'nhom.jsonl co lai thi goi phai lanh ma khong can dat lai bo dem');
  const cong = voiNguonTep(khongCo, () => [goiCong({ goc: '1' }), goiCong({ chuong: '38', du: '1' })]);
  can(cong.every((c) => c.code === 503 && c.json.error === 'GOI_BAC_LOI' && MAU.test(c.json.message)), `cong, thieu nhom.jsonl: ${JSON.stringify(cong).slice(0, 240)}`);
  const duoi = JSON.stringify(goiBac({ nut: '392690' }));
  can(JSON.stringify(voiNguonTep(khongCo, () => goiBac({ nut: '392690' }))) === duoi, 'bac duoi van nhu cu khi thieu nhom.jsonl');
  // 2. Ở mức đĩa. Kho chữ (ghim-toa-do) đọc thẳng đĩa, nên dựng tình huống bằng cách thay hàm đọc đĩa rồi nạp lại kho chữ.
  const docGoc = fs.readFileSync; const lietKeGoc = fs.readdirSync;
  const LA_NHOM = /[\\/]luat-goc[\\/]nhom\.jsonl$/; const LA_THU_MUC_KHO = /[\\/]luat-goc[\\/]?$/;
  try {
    // 2a. Không đĩa: thư mục kho không có trên đĩa (nạp kho chữ ném ENOENT), chữ lấy qua nguồn cắm. Không soát chéo được, gói như cũ từng byte.
    fs.readdirSync = function lietKeThu(p, ...a) { if (LA_THU_MUC_KHO.test(String(p))) { const e = new Error(`ENOENT: no such file or directory, scandir '${p}'`); e.code = 'ENOENT'; throw e; } return lietKeGoc.call(this, p, ...a); };
    ghim.datLai(); datLaiGoiBac();
    datNguonChu((id) => (VAN.has(id) ? VAN.get(id) : null));
    const loiNap = nem(() => nap());
    can(loiNap && loiNap.code === 'ENOENT', 'ca kiem phai dung duoc che do khong dia (nap kho chu nem ENOENT)');
    const khongDia = [JSON.stringify(goiBac({ goc: true })), JSON.stringify(goiBac({ chuong: '38', du: true })), JSON.stringify(goiBac({ chuong: '98', du: true }))];
    can(khongDia[0] === GOC_LANH && khongDia[1] === C38_LANH && !JSON.parse(khongDia[2]).loi, `khong dia, nguon lanh: khong duoc bao loi oan: ${khongDia[0].slice(0, 160)}`);
    datNguonChu(null); fs.readdirSync = lietKeGoc;
    // 2a-bis. Não không đĩa mà thư mục kho vẫn còn trên đĩa, chỉ giữ gir.jsonl (lib/gir.js đọc đĩa): kho chữ nạp được nhưng không mang
    //         chú giải nhóm nào, chữ lấy qua nguồn cắm. Vẫn là không đĩa: không soát chéo được, gói như cũ từng byte, không báo lỗi oan.
    fs.readdirSync = function lietKeChiGir(p, ...a) { return LA_THU_MUC_KHO.test(String(p)) ? ['gir.jsonl'] : lietKeGoc.call(this, p, ...a); };
    ghim.datLai(); datLaiGoiBac();
    datNguonChu((id) => (VAN.has(id) ? VAN.get(id) : null));
    can(![...nap().van.keys()].some((id) => id.startsWith('nhom:')), 'ca kiem phai dung duoc kho chu tren dia khong co chu giai nhom');
    const laiDia = [JSON.stringify(goiBac({ goc: true })), JSON.stringify(goiBac({ chuong: '38', du: true })), JSON.stringify(goiBac({ chuong: '98', du: true }))];
    can(laiDia[0] === GOC_LANH && laiDia[1] === C38_LANH && !JSON.parse(laiDia[2]).loi, `khong dia, thu muc kho chi con gir.jsonl: khong duoc bao loi oan: ${laiDia[0].slice(0, 160)}`);
    // Cùng tình huống đĩa đó nhưng KHÔNG cắm nguồn chữ: không phải não không đĩa, là kho thiếu tệp. Phải báo lỗi, không trả gói.
    datNguonChu(null); datLaiGoiBac();
    const thieuThat = [nem(() => goiBac({ goc: true })), nem(() => goiBac({ chuong: '38', du: true }))].map((e, i) => e || (i === 0 ? goiBac({ goc: true }) : goiBac({ chuong: '38', du: true })));
    can(thieuThat.every((x) => x instanceof Error || (x.loi && !x.luaChon)), `thu muc kho chi con gir.jsonl, khong cam nguon chu: phai la loi: ${JSON.stringify(thieuThat).slice(0, 200)}`);
    fs.readdirSync = lietKeGoc;
    // 2b. Kho có trên đĩa, nhom.jsonl có nhưng rỗng: kho chữ nạp được mà không mang chú giải nhóm nào. Cũng là lỗi kho.
    fs.readFileSync = function docThu(p, ...a) { return LA_NHOM.test(String(p)) ? '' : docGoc.call(this, p, ...a); };
    ghim.datLai(); datLaiGoiBac();
    const r2 = bonGoi();
    can(r2.every((x) => laLoiKho(x, MAU)), `nhom.jsonl rong tren dia: ${tom(r2)}`);
  } finally { fs.readFileSync = docGoc; fs.readdirSync = lietKeGoc; datNguonChu(null); ghim.datLai(); datLaiGoiBac(); }
  can(JSON.stringify(goiBac({ goc: true })) === GOC_LANH && JSON.stringify(goiBac({ chuong: '38', du: true })) === C38_LANH && JSON.stringify(goiBac({ chuong: '29', du: true })) === C29_LANH, 'tra dia ve nguyen trang va nap lai kho chu thi goi phai lanh');
});
ca('di-tu-goc-toi-dong-8-so', () => {
  const q = 'găng lau người tẩm sẵn dung dịch sát khuẩn';
  const goc = goiBac({ goc: true });
  const chon = ['33', '34', '38'];
  can(chon.every((c) => goc.luaChon.some((p) => p.chuong.some((x) => x.ma === c))), 'goc thieu chuong');
  can(goc.quyTacTongQuat.some((x) => x.id === 'gir:3:b'), 'goc phai mang Quy tac 3(b) nguyen van');
  const goiChuong = chon.map((c) => goiBac({ chuong: c, du: true }));
  // Luật quyết định ca này nằm ngay ở bậc Chương: Chú giải 2 Phần VI (hàng đóng gói bán lẻ) và Chú giải 1(a)(2) Chương 38.
  can(goiChuong.every((g) => g.chuGiaiPhan.some((x) => x.id === 'phan:VI:cg:2' && /38\.08/.test(x.chu))), 'ca ba Chuong phai mang Chu giai 2 Phan VI');
  can(goiChuong[2].chuGiaiChuong.some((x) => x.id === 'chuong:38:cg:1:a:2' && /38\.08/.test(x.chu)), 'Chuong 38 phai mang Chu giai 1(a)(2)');
  const nhom = goiChuong.flatMap((g) => g.luaChon.map((x) => x.ma));
  can(['3307', '3401', '3808'].every((m) => nhom.includes(m)), 'ba nhom tranh chap phai co trong lua chon');
  const b4 = goiBac({ ungVien: ['3401', '3307', '3808'], q, du: true });
  can(ids(b4).join() === 'bieu:3401,bieu:3307,bieu:3808', ids(b4).join());
  let nut = '3808';
  for (const dich of ['bieu:38089', 'bieu:380894', 'bieu:38089490']) {
    const r = goiBac({ nut, q });
    can(ids(r).includes(dich), `${nut}: thieu ${dich} trong ${ids(r).join()}`);
    nut = dich.slice(5);
  }
});

console.log(`test-tri-thuc-goi-bac: ${dat}/${dat + sai} ca dat`);
if (sai) process.exit(1);
