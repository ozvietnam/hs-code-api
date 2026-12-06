// scripts/test-tri-thuc-kiem-vet.mjs — Móng v2 khâu 3 (M-87): máy kiểm vết của LLM. Có ca thuận và ca ngược (đầu vào sai phải đỏ).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { kiemVet, nutBiBoQua, TRAN } = require('../lib/tri-thuc/kiem-vet.js');

let dat = 0; let sai = 0;
const ca = (ten, fn) => { try { fn(); dat++; } catch (e) { sai++; console.log('SAI', ten, '—', e.message); } };
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

// 1. Ca móng tay giả: đường 3926 → 392690 → 3926909 → 39269099, trích nguyên văn (có cả gạch đầu dòng biểu) → đạt.
//    Bậc 4 trích cả câu loại trừ đã soát (33.04(c) loại móng tay nhân tạo bằng plastic sang 39.26) — M-87 khâu 2.
ca('vet-mong-tay-dat', () => {
  const r = kiemVet({ vet: [
    { bac: '4 số', chon: 'bieu:3926', trich: [{ id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' }, { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
      { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' }] },
    { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }] },
    { bac: '7 số', chon: 'bieu:3926909', trich: [] },
    { bac: '8 số', chon: 'bieu:39269099', trich: [{ id: 'bieu:39269099', cau: 'Loại khác' }, { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' }] },
  ] });
  can(r.dat === true && r.sai === 0 && r.tong === 6, JSON.stringify(r).slice(0, 300));
  can(r.vet.every((b) => b.duongDi.ok), 'duong di phai lien mach');
  can(r.vet[0].soatLoaiTru?.ok === true && !r.vet[1].soatLoaiTru, 'chi buoc 4 so moi kiem soat loai tru');
});
// 1b. Ngược (M-87 khâu 2): bậc 4 chọn 3926 mà không trích câu loại trừ nào → đỏ THIEU_TRICH_LOAI_TRU, có id gợi ý, không đổi lựa chọn.
ca('bac4-thieu-cau-loai-tru', () => {
  const r = kiemVet({ vet: [{ bac: '4 số', chon: 'bieu:3926', trich: [{ id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' }] }] });
  const s = r.vet[0].soatLoaiTru;
  can(!r.dat && r.sai === 1 && s && !s.ok && s.lyDo === 'THIEU_TRICH_LOAI_TRU' && s.vd.length > 0 && /Thêm trích/.test(r.goiY?.THIEU_TRICH_LOAI_TRU || ''), JSON.stringify(r).slice(0, 400));
});
// 1c. Chỉ trích câu dẫn "2. Chương này không bao gồm:" chưa phải là soát (phải trích một mục loại trừ cụ thể); trích 2(s) thì đạt.
ca('bac4-cau-dan-chua-du-muc-cu-the-dat', () => {
  const dan = kiemVet({ vet: [{ chon: 'bieu:3926', trich: [{ id: 'chuong:39:cg:2', cau: '2. Chương này không bao gồm:' }] }] });
  can(!dan.dat && dan.vet[0].soatLoaiTru?.lyDo === 'THIEU_TRICH_LOAI_TRU', JSON.stringify(dan.vet[0]));
  const s = kiemVet({ vet: [{ chon: 'bieu:3926', trich: [{ id: 'chuong:39:cg:2:s', cau: '(s) Các mặt hàng thuộc Phần XVI (máy và các thiết bị cơ khí hoặc điện);' }] }] });
  can(s.dat && s.vet[0].soatLoaiTru?.ok, JSON.stringify(s.vet[0]));
  // phía nhóm 84.79: câu loại trừ ngược của Phần XVI về Chương 39 cũng là câu đã soát
  const x = kiemVet({ vet: [{ chon: 'bieu:8479', trich: [{ id: 'phan:XVI:cg:1:g', cau: 'hoặc các hàng hóa tương tự bằng plastic (Chương 39)' }] }] });
  can(x.vet[0].soatLoaiTru?.ok === true, JSON.stringify(x.vet[0]));
});
// 2. Ngược: sai một chữ ("gắt" thay "gắn") → đỏ, trả chữ luật để LLM trích lại.
ca('trich-sai-mot-chu', () => {
  const r = kiemVet({ trich: [{ id: 'bieu:8539', cau: 'kể cả đèn pha gắt kín' }] });
  const t = r.trich[0];
  can(!r.dat && !t.ok && t.kieu === 'KHONG_NGUYEN_VAN' && /gắn kín/.test(r.chuLuat?.['bieu:8539'] || '') && r.goiY?.KHONG_NGUYEN_VAN, JSON.stringify(r).slice(0, 300));
});
// 3. Ngược: khác hoa/thường → đỏ, kèm đúng nguyên văn.
ca('trich-hoa-thuong', () => {
  const t = kiemVet({ trich: [{ id: 'nhom:3926:ct:16#1', cau: 'móng tay nhân tạo' }] }).trich[0];
  can(!t.ok && t.nguyenVan === 'Móng tay nhân tạo', JSON.stringify(t));
});
// 4. Ngược: một mục dính hai dòng (dòng biểu + dòng [en:]) — mẫu lỗi thật của MiniMax 30/11 → đỏ, gợi ý tách.
ca('trich-dinh-hai-dong', () => {
  const r = kiemVet({ trich: [{ id: 'bieu:848180', cau: '- Thiết bị khác:\n[en:848180] Taps, cocks, valves' }] });
  can(!r.trich[0].ok && r.trich[0].kieu === 'TACH_DONG' && /tách/.test(r.goiY?.TACH_DONG || ''), JSON.stringify(r).slice(0, 300));
});
// 5. Ngược: đường đi nhảy nhánh (3926 → 400110) → đỏ KHONG_LIEN_MACH.
ca('duong-di-nhay-nhanh', () => {
  const r = kiemVet({ vet: [{ chon: 'bieu:3926' }, { chon: 'bieu:400110' }] });
  can(!r.dat && r.vet[1].duongDi.lyDo === 'KHONG_LIEN_MACH' && r.vet[1].duongDi.nutTruoc === 'bieu:3926', JSON.stringify(r.vet));
});
// 6. Ngược: chọn nút không phải nút biểu / không tồn tại.
ca('chon-khong-hop-le', () => {
  const r = kiemVet({ vet: [{ chon: 'nhom:3926:ct:16' }, { chon: 'bieu:39269999' }] });
  can(r.vet[0].duongDi.lyDo === 'CHON_KHONG_PHAI_NUT_BIEU' && r.vet[1].duongDi.lyDo === 'KHONG_CO_NUT', JSON.stringify(r.vet));
});
// 7. Ngược: id không có trong kho.
ca('id-khong-co', () => {
  const t = kiemVet({ trich: [{ id: 'bieu:99999999', cau: 'x' }] }).trich[0];
  can(!t.ok && t.lyDo === 'KHONG_CO_NUT', JSON.stringify(t));
});
// 8. Đầu vào rỗng / quá 40 câu → lỗi đầu vào.
ca('dau-vao-sai', () => {
  can(kiemVet({}).loi, 'rong phai loi');
  can(kiemVet({ trich: Array.from({ length: 41 }, () => ({ id: 'bieu:3926', cau: 'x' })) }).loi, '41 cau phai loi');
});
// 9. Trần 8 KB: 40 câu sai đều nằm trong trần, số đếm giữ nguyên.
ca('tran-8kb', () => {
  const r = kiemVet({ trich: Array.from({ length: 40 }, (_, i) => ({ id: i % 2 ? 'bieu:3926' : 'bieu:8539', cau: 'đoạn không có trong luật ' + i })) });
  can(r.kichThuoc <= TRAN && r.sai === 40 && r.tong === 40, `kichThuoc=${r.kichThuoc} sai=${r.sai}`);
});

// 9b. ADR-0004: vết bắt đầu ở 8 số (nhảy thẳng, không qua bậc 4) thì không đạt — lỗi gặp khi đo trọn chuỗi 1/12 (núm hút → 14012021, vết 1 bước).
ca('vet-thieu-bac-4', () => {
  const r = kiemVet({ vet: [{ bac: '8 số', chon: 'bieu:39269099', trich: [{ id: 'bieu:39269099#1', cau: 'Loại khác' }] }] });
  can(r.dat === false && r.vet[0].duongDi.lyDo === 'THIEU_BAC_4' && r.goiY && r.goiY.THIEU_BAC_4, JSON.stringify(r.vet[0].duongDi));
});

// 10. Cửa API: POST /api/kiem-vet (dataset?resource=kiem_vet) — có khoá thì 200, không khoá thì 401 (cửa kín), GET thì 405.
ca('cua-api', () => {
  process.env.HS_API_TOKEN = 'khoa-thu';
  const handler = require('../api/dataset.js');
  const goi = (method, headers, body) => {
    const out = { code: 0, json: null, h: {} };
    const res = {
      setHeader: (k, v) => { out.h[k.toLowerCase()] = v; }, getHeader: (k) => out.h[k.toLowerCase()],
      status(c) { out.code = c; return this; }, json(o) { out.json = o; return this; }, end() { return this; },
    };
    handler({ method, query: { resource: 'kiem_vet' }, headers, body }, res);
    return out;
  };
  const tot = goi('POST', { authorization: 'Bearer khoa-thu' }, { trich: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }] });
  can(tot.code === 200 && tot.json?.dat === true, `200? ${tot.code} ${JSON.stringify(tot.json).slice(0, 200)}`);
  can(goi('POST', {}, { trich: [] }).code === 401, 'khong khoa phai 401');
  can(goi('GET', { authorization: 'Bearer khoa-thu' }).code === 405, 'GET phai 405');
  can(goi('POST', { authorization: 'Bearer khoa-thu' }, '{khong-json').code === 400, 'body hong phai 400');
});

// BO_QUA_BAC (Quy tắc 6): vết 3926 → 392690 → 39269059 bỏ nút tiêu đề 3926905 ("Các sản phẩm dùng cho công nghiệp").
ca('BO_QUA_BAC: bỏ nút 3926905 bị chặn', () => {
  const buoc = (chon) => ({ chon, trich: [] });
  const sai = kiemVet({ vet: [buoc('bieu:3926'), buoc('bieu:392690'), buoc('bieu:39269059')] });
  const b = sai.vet[2].duongDi;
  can(sai.dat === false && b.ok === false && b.lyDo === 'BO_QUA_BAC' && b.nutBoQua.includes('bieu:3926905'), JSON.stringify(b));
  can(sai.goiY && sai.goiY.BO_QUA_BAC, 'thiếu goiY BO_QUA_BAC');
});
ca('BO_QUA_BAC: vết đủ bậc 3926 → 392690 → 3926905 → 39269059 đạt đường đi', () => {
  const buoc = (chon) => ({ chon, trich: [] });
  const tot = kiemVet({ vet: [buoc('bieu:3926'), buoc('bieu:392690'), buoc('bieu:3926905'), buoc('bieu:39269059')] });
  can(tot.vet.every((b) => b.duongDi.ok === true || b.soatLoaiTru), JSON.stringify(tot.vet.map((b) => b.duongDi)));
  can(!tot.vet.some((b) => b.duongDi.lyDo === 'BO_QUA_BAC'), 'không được báo BO_QUA_BAC');
  can(nutBiBoQua('3926905', '39269059').length === 0, 'liền nhau không có nút giữa');
});

// (#2741) chuGiaiDich không kéo nhầm mảnh sang nhóm khác cùng Chương (6802 chỉ giữ f#2, bỏ f#1/f#3).
ca('chuGiaiDich: 6802 chỉ giữ chuong:25:cg:2:f#2, không kéo f#3 (6803)', () => {
  const { chuGiaiDich } = require('../lib/tri-thuc/loai-tru.js');
  const d = chuGiaiDich('chuong:25', '6802');
  can(d.nguoc.includes('chuong:25:cg:2:f#2') && !d.nguoc.includes('chuong:25:cg:2:f#1') && !d.nguoc.includes('chuong:25:cg:2:f#3'), JSON.stringify(d));
});

// (#2741) Hỗ trợ nút tiêu đề quốc gia :tdN trong kiemVet: chấp nhận vết qua :td6, chặn :td999 và chặn :td ở bước đầu.
ca('tdN: chấp nhận vết 8481 → 848180 → 848180:td6 → 84818099 (và qua :td6:td6)', () => {
  const v4 = { bac: '4 số', chon: 'bieu:8481', trich: [
    { id: 'bieu:8481', cau: 'Vòi, van và các thiết bị tương tự' },
    { id: 'phan:XVI:cg:1:a', cau: '(a) Băng truyền hoặc băng tải hoặc dây đai' },
  ] };
  const r1 = kiemVet({ vet: [
    v4,
    { bac: '6 số', chon: 'bieu:848180', trich: [{ id: 'bieu:848180', cau: '- Thiết bị khác:' }] },
    { bac: 'tiêu đề', chon: 'bieu:848180:td6', trich: [{ id: 'bieu:848180:td6', cau: '- - Loại khác:' }] },
    { bac: '8 số', chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: '- - - - Loại khác' }] },
  ] });
  can(r1.dat === true && r1.sai === 0 && r1.vet.every((b) => b.duongDi.ok), JSON.stringify(r1));
  const r2 = kiemVet({ vet: [
    v4,
    { bac: '6 số', chon: 'bieu:848180', trich: [] },
    { bac: 'tiêu đề', chon: 'bieu:848180:td6', trich: [] },
    { bac: 'tiêu đề', chon: 'bieu:848180:td6:td6', trich: [] },
    { bac: '8 số', chon: 'bieu:84818099', trich: [] },
  ] });
  can(r2.dat === true && r2.vet.every((b) => b.duongDi.ok), JSON.stringify(r2.vet.map((b) => b.duongDi)));
});
ca('tdN NGUOC: chặn :td999 (KHONG_CO_NUT), chặn bước đầu :td (THIEU_BAC_4), chặn nhảy nhánh :td', () => {
  const b = (chon) => ({ chon, trich: [] });
  const r999 = kiemVet({ vet: [b('bieu:8481'), b('bieu:848180'), b('bieu:848180:td999')] });
  can(!r999.dat && r999.vet[2].duongDi.lyDo === 'KHONG_CO_NUT', JSON.stringify(r999.vet));
  for (const dau of ['bieu:8481:td1', 'bieu:848180:td6']) {
    const rDau = kiemVet({ vet: [b(dau)] });
    can(!rDau.dat && rDau.vet[0].duongDi.lyDo === 'THIEU_BAC_4', `${dau}: ${JSON.stringify(rDau.vet)}`);
  }
  const rNhay = kiemVet({ vet: [b('bieu:8481'), b('bieu:848180'), b('bieu:848180:td6'), b('bieu:848180:td5')] });
  can(!rNhay.dat && rNhay.vet[3].duongDi.lyDo === 'KHONG_LIEN_MACH' && rNhay.vet[3].duongDi.nutTruoc === 'bieu:848180:td6', JSON.stringify(rNhay.vet));
});

console.log(`test-tri-thuc-kiem-vet: ${dat}/${dat + sai} ca dat`);
if (sai) process.exit(1);
