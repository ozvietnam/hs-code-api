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

console.log(`test-tri-thuc-goi-bac: ${dat}/${dat + sai} ca dat`);
if (sai) process.exit(1);
