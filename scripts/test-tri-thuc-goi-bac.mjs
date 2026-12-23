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
  // Mã 2 số từ 23/12/2026 là nút Chương (bậc "nhóm trong chương"), không còn là lỗi; mã 3 số vẫn lỗi.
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
  // Lối vào từ trên cùng: bậc gốc và bậc Chương (trọn chú giải khi du=1).
  const k = { authorization: 'Bearer khoa-thu' };
  const goc = goi(k, { goc: '1' });
  can(goc.code === 200 && goc.json?.bac === 'gốc' && goc.json.luaChon.length === 21 && goc.json.chuongNgoaiPhan.length === 1, `goc ${goc.code}`);
  const ch = goi(k, { nut: '38' });
  can(ch.code === 200 && ch.json?.bac === 'nhóm trong chương' && ch.json.luaChon.length === 27 && ch.json.chuGiaiConLai.chuong > 0 && !ch.json.chuGiaiChuong, `chuong ${ch.code}`);
  const chDu = goi(k, { nut: 'bieu:38', du: '1' });
  can(chDu.code === 200 && chDu.json.chuGiaiChuong.length === ch.json.chuGiaiConLai.chuong && chDu.json.chuGiaiPhan.length === ch.json.chuGiaiConLai.phan, `chuong du ${chDu.code}`);
  const loi = (query) => { const r = goi(k, query); return r.code === 400 ? String(r.json?.chiTiet?.[0] || '') : `KHONG_400:${r.code}`; };
  can(goi(k, { nut: '77' }).code === 400 && /^Cần \?goc=1/.test(loi({ goc: '0' })), `chuong khong co va goc=0 phai 400: ${loi({ goc: '0' })}`);
  // Gói bậc 2 số (bản rút từ hồ sơ đọc một lần) KHÔNG mở ra cổng: gửi ungVienChuong một mình thì vẫn là thiếu bộ chọn.
  can(/^Cần \?goc=1/.test(loi({ ungVienChuong: '33,34,38' })), loi({ ungVienChuong: '33,34,38' }));
  can(goi(k, { goc: '1', ungVienChuong: '33,34,38' }).json?.bac === 'gốc', 'ungVienChuong gui kem goc cung khong mo goi bac 2 so');
  // Bậc gốc không đi chung với bộ chọn khác; lối gọi cũ nut + ungVien giữ nguyên (nut thắng).
  for (const lan of [{ goc: '1', nut: '392690' }, { goc: '1', ungVien: '3926' }, { goc: '1', nut: '38', du: '1' }]) can(/MỘT bộ chọn/.test(loi(lan)), `${JSON.stringify(lan)}: ${loi(lan)}`);
  const cu = goi(k, { nut: '392690', ungVien: '3304', q: Q });
  can(cu.code === 200 && cu.json.nut === tot.json.nut && cu.json.luaChon.length === 8, 'nut + ungVien nhu cu');
  can(goi({}, { goc: '1' }).code === 401 && goi({}, { nut: '38', du: '1' }).code === 401, 'bac goc va bac Chuong cung kin nhu cac bac khac');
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
const docKho = (tep) => fs.readFileSync(fileURLToPath(new URL(`../data/luat-goc/${tep}`, import.meta.url)), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const KHO_BIEU = docKho('bieu.jsonl');
const KHO_PHAN = docKho('phan.jsonl');
const KHO_CHUONG = docKho('chuong.jsonl');
const VAN = new Map([...KHO_BIEU, ...KHO_PHAN, ...KHO_CHUONG].map((x) => [x.id, String(x.nguyenVan).normalize('NFC')]));
const CHUONG_BIEU = KHO_BIEU.filter((x) => /^bieu:\d{2}$/.test(x.id)).map((x) => x.id.slice(5));
const NHOM_BIEU = KHO_BIEU.filter((x) => /^bieu:\d{4}$/.test(x.id)).map((x) => x.id.slice(5));
const PHAN_HS = [['I', 1, 5], ['II', 6, 14], ['III', 15, 15], ['IV', 16, 24], ['V', 25, 27], ['VI', 28, 38], ['VII', 39, 40], ['VIII', 41, 43], ['IX', 44, 46], ['X', 47, 49], ['XI', 50, 63], ['XII', 64, 67], ['XIII', 68, 70], ['XIV', 71, 71], ['XV', 72, 83], ['XVI', 84, 85], ['XVII', 86, 89], ['XVIII', 90, 92], ['XIX', 93, 93], ['XX', 94, 96], ['XXI', 97, 97]];
const phanCua = (cc) => (PHAN_HS.find(([, tu, den]) => Number(cc) >= tu && Number(cc) <= den) || [])[0] || null;
const nutKho = (kho, goc, dk) => kho.filter((x) => String(x.id).startsWith(`${goc}:`) && dk(x)).map((x) => x.id);
const laLuat = (loai) => (x) => x.lop === 'LUAT' && x.loai === loai;
const giong = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const dungChu = (ds) => ds.every((x) => x.chu && x.chu === VAN.get(x.id));

ca('goc-du-moi-chuong-cua-bieu', () => {
  const g = goiBac({ goc: true });
  can(g.bac === 'gốc' && g.luaChon.length === 21, `${g.bac} ${g.luaChon.length}`);
  can(giong(g.luaChon.map((p) => p.id), PHAN_HS.map(([p]) => `phan:${p}`)) && dungChu(g.luaChon), 'thieu Phan hoac ten Phan khong nguyen van');
  for (const p of g.luaChon) for (const c of p.chuong) can(`phan:${phanCua(c.ma)}` === p.id, `Chuong ${c.ma} xep sai Phan ${p.id}`);
  const tatCa = [...g.luaChon.flatMap((p) => p.chuong), ...g.chuongNgoaiPhan];
  can(giong(tatCa.map((c) => c.ma).sort(), [...CHUONG_BIEU].sort()), `goc lech Bieu: ${tatCa.length} so voi ${CHUONG_BIEU.length}`);
  can(CHUONG_BIEU.length === 97 && tatCa.every((c) => c.id === `chuong:${c.ma}` && c.chu && c.chu === (VAN.get(c.id) || VAN.get(`bieu:${c.ma}`))), 'ten Chuong khong nguyen van');
  can(giong(g.chuongNgoaiPhan.map((c) => c.ma), CHUONG_BIEU.filter((cc) => !phanCua(cc))), 'Chuong ngoai 21 Phan phai nam o chuongNgoaiPhan');
  can(g.chuongNgoaiPhan.some((c) => c.ma === '98') && !tatCa.some((c) => c.ma === '77'), 'Chuong 98 phai co, Chuong 77 de danh thi khong');
  can(g.kichThuoc === Buffer.byteLength(JSON.stringify(g)), 'kichThuoc phai dung so byte');
});
ca('goc-thieu-ten-thi-bao-loi-va-khong-luu-dem', () => {
  const thuMuc = nap().thuMuc;
  try {
    datLaiGoiBac();
    datNguonChu((id) => (id === 'chuong:38' || id === 'bieu:38' ? null : chu(id, thuMuc)));
    const hong = goiBac({ goc: true });
    can(hong.loi && /38/.test(hong.loi[0]), `nguon thieu ten Chuong 38 phai bao loi: ${JSON.stringify(hong).slice(0, 120)}`);
  } finally { datNguonChu(null); }
  const lanh = goiBac({ goc: true });
  can(!lanh.loi && lanh.luaChon.find((p) => p.id === 'phan:VI').chuong.some((c) => c.ma === '38'), 'nguon lanh lai thi goc phai du, khong giu ban hong');
});
ca('thu-tu-bo-chon', () => {
  can(goiBac({}).loi && goiBac({ goc: false }).loi && goiBac({ goc: 'true' }).loi, 'chi goc === true moi mo bac goc');
  can(goiBac({ goc: true, nut: '3926', q: Q }).bac !== 'gốc', 'co nut thi nut thang');
  can(goiBac({ goc: true, ungVien: ['3926', '3304'] }).bac !== 'gốc' && goiBac({ goc: true, ungVienChuong: ['38', '39'] }).bac === '2 số', 'co bo chon khac thi khong mo bac goc');
});
// Phủ dữ liệu: MỌI Chương của Biểu. Gói bậc Chương phải đủ nhóm theo Biểu và đủ chú giải lớp LUẬT theo kho, đúng thứ tự, đúng chữ.
ca('bac-chuong-du-nhom-va-chu-giai-cua-moi-chuong', () => {
  const nhomDaThay = []; const luatDaThay = new Set();
  for (const cc of CHUONG_BIEU) {
    const p = phanCua(cc);
    const g = goiBac({ nut: cc, du: true }); const gon = goiBac({ nut: cc, du: false });
    can(!g.loi && g.bac === 'nhóm trong chương' && g.nut === `chuong:${cc}`, `${cc}: ${JSON.stringify(g).slice(0, 80)}`);
    can(giong(g.duongDan, p ? [`phan:${p}`, `chuong:${cc}`] : [`chuong:${cc}`]), `${cc}: duongDan ${g.duongDan.join()}`);
    can(p ? g.phan.id === `phan:${p}` && g.phan.chu === VAN.get(`phan:${p}`) : !g.phan, `${cc}: sai Phan`);
    can(g.chuong.chu === (VAN.get(`chuong:${cc}`) || VAN.get(`bieu:${cc}`)), `${cc}: ten Chuong`);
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
    const kqPhan = p ? nutKho(KHO_PHAN, `phan:${p}`, (x) => x.lop !== 'LUAT').length : 0;
    const kqChuong = nutKho(KHO_CHUONG, `chuong:${cc}`, (x) => x.lop !== 'LUAT').length;
    can(g.khaiQuatConLai.phan === kqPhan && g.khaiQuatConLai.chuong === kqChuong, `${cc}: khaiQuatConLai ${JSON.stringify(g.khaiQuatConLai)}`);
    can(g.kichThuoc === Buffer.byteLength(JSON.stringify(g)) && !g.chuGiaiConLai && !g.layDu, `${cc}: goi du khong duoc con no`);
    // Bản không du: cùng danh sách nhóm, không kèm chú giải nhưng ghi đúng số còn nợ.
    can(giong(gon.luaChon.map((x) => x.ma), g.luaChon.map((x) => x.ma)) && !gon.chuGiaiPhan && !gon.chuGiaiChuong && !gon.chuGiaiPhanNhom && !gon.phanChuong && gon.layDu, `${cc}: ban gon`);
    can(JSON.stringify(gon.chuGiaiConLai) === JSON.stringify({ phan: canPhan.length, chuong: canChuong.length, phanNhom: canPn.length, phanChuong: canPc.length }), `${cc}: chuGiaiConLai ${JSON.stringify(gon.chuGiaiConLai)}`);
    nhomDaThay.push(...g.luaChon.map((x) => x.ma));
    for (const x of [...g.chuGiaiPhan, ...g.chuGiaiChuong, ...g.chuGiaiPhanNhom, ...(g.phanChuong || [])]) luatDaThay.add(x.id);
  }
  can(giong(nhomDaThay, NHOM_BIEU) && NHOM_BIEU.length === 1269, `moi nhom cua Bieu phai toi duoc dung mot lan: ${nhomDaThay.length}/${NHOM_BIEU.length}`);
  const luatKho = [...KHO_PHAN, ...KHO_CHUONG].filter((x) => x.lop === 'LUAT' && /^(phan:[IVX]+|chuong:\d{2}):/.test(x.id)).map((x) => x.id);
  const sot = luatKho.filter((id) => !luatDaThay.has(id));
  can(luatKho.length > 1500 && !sot.length, `nut LUAT cua kho khong vao goi nao: ${sot.length} (${sot.slice(0, 5).join()})`);
});
ca('bac-chuong-cach-ghi-va-ca-nguoc', () => {
  const a = JSON.stringify(goiBac({ nut: '38', du: true }));
  for (const nut of ['chuong:38', 'bieu:38', ' 38 ']) can(JSON.stringify(goiBac({ nut, du: true })) === a, `${nut} phai cho cung ket qua voi 38`);
  can(a !== JSON.stringify(goiBac({ nut: '39', du: true })), 'hai Chuong khac nhau phai cho hai goi khac nhau');
  for (const nut of ['77', '00', '99', 'chuong:77']) can(goiBac({ nut }).loi, `${nut} phai bao loi`);
  for (const nut of ['3', '380', 'chuong:3808', 'phan:VI']) can(goiBac({ nut }).loi, `${nut} khong phai chuong`);
  can(goiBac({ nut: '3808', q: Q }).bac !== 'nhóm trong chương', 'ma 4 so van la bac duoi nhom');
  const sua = goiBac({ nut: '38', du: true }); sua.luaChon.length = 0; sua.chuGiaiChuong.length = 0;
  can(JSON.stringify(goiBac({ nut: '38', du: true })) === a, 'nguoi goi sua goi khong duoc lam hong lan goi sau');
  datLaiGoiBac(); // lần dựng đầu cũng phải trả bản sao, không trả bản lưu
  const g1 = goiBac({ goc: true }); g1.luaChon.length = 0;
  can(goiBac({ goc: true }).luaChon.length === 21, 'nguoi goi sua goi goc khong duoc lam hong ban luu');
});
ca('di-tu-goc-toi-dong-8-so', () => {
  const q = 'găng lau người tẩm sẵn dung dịch sát khuẩn';
  const goc = goiBac({ goc: true });
  const chon = ['33', '34', '38'];
  can(chon.every((c) => goc.luaChon.some((p) => p.chuong.some((x) => x.ma === c))), 'goc thieu chuong');
  const goiChuong = chon.map((c) => goiBac({ nut: c, du: true }));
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
