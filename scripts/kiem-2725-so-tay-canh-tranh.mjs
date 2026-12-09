#!/usr/bin/env node
/**
 * scripts/kiem-2725-so-tay-canh-tranh.mjs — Kiem chung doc lap Issue #2725 (M-61):
 * Bo sung canh tranh va phan biet hai chieu trong data/so-tay/ cho cac cum A1/A2 con thieu
 * (ngoai pham vi PR #2705 va PR #2697) theo nguyen tac lib/so-tay.js:8
 * ("Trich sai dieu luat te hon khong trich").
 *
 * Luu y phap ly minh bach:
 * - Cum 12.12 <-> 20.08: chi ghi chieu 2008 -> 1212 trong data/so-tay/2008.json (ch20.chuong + nhom1212.nhom),
 *   do thi tu sinh canh dao C6:1212>2008; khong muon cau loai tru oliu cua nhom 12.01-12.07 tren 1212.json.
 * - Cum 15.04 <-> 21.06: da chot can cu nguyen van trong data/ho-so-ma/doc-mot-lan/21/2106.json (#2724);
 *   van ban goc cua 15.04 va 21.06 khong co cau loai tru truc tiep sang nhau nen co y khong gan cau
 *   loai tru Chuong 30 (30.03/30.04) len data/so-tay/1504.json hay data/so-tay/2106.json.
 *
 * Tat dinh, khong LLM, khong mang.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

const S = require('../lib/so-tay.js');
const { soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
const { cauPhanBietUngVien } = require('../lib/hop-dong-cau-hoi.js');
const D = require('../lib/do-thi/index.js');
const PD = require('../lib/do-thi/phai-doc.js');

const CAP_HAI_CHIEU = [
  { cum: '1', a: '5407', b: '5911', moTa: 'vai det thoi soi filament tong hop' },
  { cum: '2a', a: '0207', b: '0208', moTa: 'thit gia cam tuoi dong lanh' },
  { cum: '2b', a: '0207', b: '0210', moTa: 'thit gia cam da muoi lam kho hun khoi' },
  { cum: '3a', a: '2202', b: '2106', moTa: 'xiro pha che do uong khong chua con' },
  { cum: '3b', a: '2202', b: '1702', moTa: 'xiro duong va do uong khong chua con' },
  { cum: '4b', a: '1212', b: '2101', moTa: 're rau diep xoan rang lam chat thay the ca phe' },
  { cum: '6', a: '8517', b: '9102', moTa: 'thiet bi deo tay thong minh dong ho deo tay' },
  { cum: '7', a: '4811', b: '4821', moTa: 'giay tu dinh dang cuon va nhan mac bang giay' },
  { cum: '8a', a: '3926', b: '5604', moTa: 'day cao su boc vat lieu det va day thun plastic TPU' },
  { cum: '8b', a: '3916', b: '5604', moTa: 'soi monofilament plastic tren 1 mm va soi det trang phu plastic' },
  { cum: '8c', a: '3304', b: '3926', moTa: 'mong tay nhan tao bang plastic va son bong mong tay' },
];

const CAP_MOT_CHIEU_C6 = [
  { cum: '4a', tu: '2008', toi: '1212', moTa: 'rong bien tao qua minh quyet hat qua tuoi kho' },
];

const CA_GATES = [
  {
    ten: '5911 -> 5407',
    hs: '59119090',
    target: '5407',
    text: 'Vải dệt thoi thông thường bằng sợi filament tổng hợp dùng may quần áo và vải rèm',
  },
  {
    ten: '0207 -> 0208',
    hs: '02071499',
    target: '0208',
    text: 'Thịt và phụ phẩm ăn được tươi đông lạnh của động vật khác thuộc nhóm 01.06 như thỏ và chim cút',
  },
  {
    ten: '0208 -> 0207',
    hs: '02089090',
    target: '0207',
    text: 'Thịt và phụ phẩm ăn được sau giết mổ tươi đông lạnh của gia cầm nuôi thuộc nhóm 01.05',
  },
  {
    ten: '0207 -> 0210',
    hs: '02071499',
    target: '0210',
    text: 'Thịt hun khói gia cầm làm khô đông lạnh ăn được',
  },
  {
    ten: '0210 -> 0207',
    hs: '02109910',
    target: '0207',
    text: 'Thịt và phụ phẩm ăn được sau giết mổ của gia cầm nuôi nhóm 01.05 ở dạng tươi đông lạnh',
  },
  {
    ten: '2106 -> 2202',
    hs: '21069099',
    target: '2202',
    text: 'Nước giải khát có ga pha đường hương liệu dùng uống trực tiếp',
  },
  {
    ten: '1702 -> 2202',
    hs: '17029099',
    target: '2202',
    text: 'Nước giải khát pha đường và hương liệu đồ uống không chứa cồn uống trực tiếp',
  },
  {
    ten: '2008 -> 1212',
    hs: '20089990',
    target: '1212',
    text: 'Rong biển tảo quả minh quyết hạt quả ở dạng tươi ướp lạnh đông lạnh hoặc khô đã nghiền',
  },
  {
    ten: '8517 -> 9102',
    hs: '85176299',
    target: '9102',
    text: 'Đồng hồ đeo tay đồng hồ bỏ túi và đồng hồ cá nhân khác chỉ giờ đo thời gian',
  },
  {
    ten: '9102 -> 8517',
    hs: '91021200',
    target: '8517',
    text: 'Đồng hồ thông minh có bộ thu phát vô tuyến truyền nhận dữ liệu không dây ghép nối điện thoại',
  },
  {
    ten: '4811 -> 4821',
    hs: '48114190',
    target: '4821',
    text: 'Nhãn mác các loại bằng giấy hoặc bìa tự dính đã cắt định hình thành nhãn đính vào hàng hóa',
  },
  {
    ten: '3926 -> 5604',
    hs: '39269099',
    target: '5604',
    text: 'Dây cao su bọc vật liệu dệt polyester dùng may mặc',
  },
  {
    ten: '5604 -> 3926',
    hs: '56041000',
    target: '3926',
    text: 'Dây thun TPU nhựa dùng cột sản phẩm trong sản xuất điện tử',
  },
  {
    ten: '3916 -> 5604',
    hs: '39169091',
    target: '5604',
    text: 'Sợi dệt polyeste tráng phủ plastic nhìn thấy bằng mắt thường',
  },
  {
    ten: '5604 -> 3916',
    hs: '56049090',
    target: '3916',
    text: 'Sợi monofilament plastic đường kính mặt cắt ngang 2 mm ép đùn',
  },
  {
    ten: '3926 -> 3304',
    hs: '39269099',
    target: '3304',
    text: 'Sơn bóng móng tay và nước đánh bóng móng chăm sóc móng tay',
  },
  {
    ten: '3304 -> 3926',
    hs: '33043000',
    target: '3926',
    text: 'Móng tay nhân tạo bằng plastic gắn trang trí',
  },
];

const TEP_CAM = [
  'data/so-tay/8501.json',
  'data/so-tay/1212.json',
  'data/so-tay/1504.json',
  'scripts/danh-sach-test.txt',
  'docs/roadmap.md',
  'docs/activeContext.md',
];
const TIEN_TO_CAM = ['lib/', 'api/', 'data/thuc-the/', 'data/luat/'];

let pass = 0;
let fail = 0;
const kiem = (ten, dk, chiTiet = '') => {
  if (dk) {
    pass += 1;
    console.log(`PASS ${ten}`);
  } else {
    fail += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

const maTrong = (v) => [...new Set(String(v || '').match(/\d{4}/g) || [])];
const coChu = (v) => typeof v === 'string' && v.trim().length > 0;

function timMucTroToi(st, dich) {
  const kq = [];
  for (const x of st.loaiTru || []) {
    if (maTrong(x.sangNhom).includes(dich)) kq.push({ loai: 'loaiTru', item: x });
  }
  for (const x of st.phanBiet || []) {
    const ds = [...maTrong(x.neuCo), ...maTrong(x.neuKhong)];
    if (ds.includes(dich)) kq.push({ loai: 'phanBiet', item: x });
  }
  return kq;
}

// 1. Kiem verifySoTay tren toan bo 16 nhom thuoc 7 cum
const tatCaNhom = [...new Set([
  ...CAP_HAI_CHIEU.flatMap((c) => [c.a, c.b]),
  ...CAP_MOT_CHIEU_C6.flatMap((c) => [c.tu, c.toi]),
  '1504',
])].sort();
const soTayMap = new Map();
for (const h of tatCaNhom) {
  const st = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'so-tay', `${h}.json`), 'utf8'));
  soTayMap.set(h, st);
  const vf = S.verifySoTay(st, h);
  kiem(
    `[verifySoTay] ${h}: dat toan bo (${vf.dat}/${vf.tong}, 0 muc bi loai)`,
    vf.loai.length === 0 && vf.dat === vf.tong && (h === '1212' || !st.kiemTra || (st.kiemTra.tong === vf.tong && st.kiemTra.dat === vf.dat)),
    JSON.stringify({ loai: vf.loai, kiemTra: st.kiemTra, vf: { tong: vf.tong, dat: vf.dat } }),
  );
}

const hopLeMuc = (ds, tu, toi) => ds.length > 0 && ds.some(({ item }) => {
  const okCoBan = coChu(item.nguon) && coChu(item.trich);
  const okCc = !item.canCuLoaiTru || (coChu(item.canCuLoaiTru.nguon) && coChu(item.canCuLoaiTru.trich));
  const okPd = Boolean(PD.khopCanhCuTrongPhamVi(item.trich, tu, toi));
  const khongMuon = !/30\.03|30\.04|Chương 30|ôliu/i.test(item.trich);
  return okCoBan && okCc && okPd && khongMuon;
});

// 2. Kiem 8 cap hai chieu tren so-tay, bangCanh va cauPhanBietUngVien
for (const cap of CAP_HAI_CHIEU) {
  const { cum, a, b, moTa } = cap;
  const mAB = timMucTroToi(soTayMap.get(a), b);
  const mBA = timMucTroToi(soTayMap.get(b), a);
  kiem(
    `[cum ${cum}] so-tay hai chieu ${a} <-> ${b} co du nguon + trich nguyen van khop luat-goc (khong muon dieu luat khac)`,
    hopLeMuc(mAB, a, b) && hopLeMuc(mBA, b, a),
    JSON.stringify({ ab: mAB.length, ba: mBA.length }),
  );

  const canhGiua = D.canhGiuaNhomConSong([a, b], { loai: ['C5', 'C6', 'C7'] });
  const coTuA = canhGiua.some((e) => (e.tu.slice(0, 4) === a && e.toi.slice(0, 4) === b) || (e.haiChieu && e.tu.slice(0, 4) === b && e.toi.slice(0, 4) === a));
  const coTuB = canhGiua.some((e) => (e.tu.slice(0, 4) === b && e.toi.slice(0, 4) === a) || (e.haiChieu && e.tu.slice(0, 4) === a && e.toi.slice(0, 4) === b));
  kiem(
    `[cum ${cum}] bangCanh() va nhomLienQuanSoTay noi hai chieu ${a} <-> ${b} (${canhGiua.length} canh C5/C6/C7)`,
    canhGiua.length >= 2 && coTuA && coTuB && nhomLienQuanSoTay(a).includes(b) && nhomLienQuanSoTay(b).includes(a),
    JSON.stringify({ loai: canhGiua.map((e) => `${e.loai}:${e.tu}>${e.toi}`) }),
  );

  const pb = cauPhanBietUngVien({ ungVien: [a, b], productText: moTa });
  const qAB = (pb.questions || []).filter((q) => q.loai === 'PHAN_BIET' && q.canCu === 'so-tay' && coChu(q.nguon) && coChu(q.trich));
  kiem(
    `[cum ${cum}] cauPhanBietUngVien([${a}, ${b}]) sinh cau phan biet canCu=so-tay (${qAB.length} cau)`,
    qAB.length >= 2,
    JSON.stringify(qAB.map((q) => ({ key: q.key, nguon: q.nguon }))),
  );
}

// 3. Kiem cum 4a (2008 -> 1212 sach tren so-tay + do thi tu sinh C6:1212>2008)
for (const cap of CAP_MOT_CHIEU_C6) {
  const { cum, tu, toi, moTa } = cap;
  const m = timMucTroToi(soTayMap.get(tu), toi);
  kiem(
    `[cum ${cum}] so-tay ${tu} -> ${toi} co nguon + trich ch20.chuong/nhom1212.nhom khop luat-goc (khong muon cau oliu tren 1212)`,
    hopLeMuc(m, tu, toi) && timMucTroToi(soTayMap.get(toi), tu).length === 0,
    JSON.stringify({ tuToi: m.length, toiTu: timMucTroToi(soTayMap.get(toi), tu).length }),
  );
  const canhGiua = D.canhGiuaNhomConSong([tu, toi], { loai: ['C5', 'C6'] });
  const coC5 = canhGiua.some((e) => e.loai === 'C5' && e.tu.slice(0, 4) === tu && e.toi.slice(0, 4) === toi);
  const coC6 = canhGiua.some((e) => e.loai === 'C6' && e.tu.slice(0, 4) === toi && e.toi.slice(0, 4) === tu);
  kiem(
    `[cum ${cum}] bangCanh() co C5:${tu}>${toi} va canh dao tu dong C6:${toi}>${tu}, nhomLienQuanSoTay hai chieu`,
    coC5 && coC6 && nhomLienQuanSoTay(tu).includes(toi) && nhomLienQuanSoTay(toi).includes(tu),
    JSON.stringify(canhGiua.map((e) => `${e.loai}:${e.tu}>${e.toi}`)),
  );
  const pb = cauPhanBietUngVien({ ungVien: [tu, toi], productText: moTa });
  const q = (pb.questions || []).filter((x) => x.loai === 'PHAN_BIET' && x.canCu === 'so-tay' && coChu(x.nguon) && coChu(x.trich));
  kiem(`[cum ${cum}] cauPhanBietUngVien([${tu}, ${toi}]) sinh cau phan biet canCu=so-tay (${q.length} cau)`, q.length >= 1);
}

// 4. Kiem cum 5 (1504 <-> 2106): trung thuc phap ly — khong gan cau loai tru Chuong 30 len so-tay, da chot can cu o doc-mot-lan (#2724)
const dml2106 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ho-so-ma', 'doc-mot-lan', '21', '2106.json'), 'utf8'));
const coDml1504 = (dml2106.nhom?.canhTranh || []).some((c) => String(c?.nhom || '').includes('1504'));
kiem(
  '[cum 5] 1504 <-> 2106 khong gan cau loai tru Chuong 30 len so-tay (can cu goc da chot o doc-mot-lan/21/2106.json #2724)',
  timMucTroToi(soTayMap.get('2106'), '1504').length === 0 && timMucTroToi(soTayMap.get('1504'), '2106').length === 0 && coDml1504,
  JSON.stringify({ st2106: timMucTroToi(soTayMap.get('2106'), '1504').length, st1504: timMucTroToi(soTayMap.get('1504'), '2106').length, coDml1504 }),
);

// 5. Kiem soTayGates thuc te tren cac muc loaiTru moi
for (const ca of CA_GATES) {
  const g = soTayGates({
    hs: ca.hs,
    productText: ca.text,
    productName: ca.text,
    pool: [{ h4: ca.target, from: 'test' }],
  });
  const hit = (g.challenges || []).find((x) => x.gate === 'SO_TAY_LOAI_TRU' && String(x.target || '').includes(ca.target));
  kiem(
    `[soTayGates] ${ca.ten}: kich hoat SO_TAY_LOAI_TRU dung nhom dich ${ca.target}`,
    Boolean(hit),
    JSON.stringify(g.challenges || []),
  );
}

// 5b. Doi chung khong bat oan cho 3 cap ranh gioi 3926/3916/5604/3304
const CA_DOI_CHUNG = [
  { ten: '3926 khong bat oan 3304 (mong tay nhan tao plastic)', hs: '39269099', target: '3304', text: 'Móng tay nhân tạo bằng plastic đúc khuôn' },
  { ten: '3926 khong bat oan 5604 (day thun TPU)', hs: '39269099', target: '5604', text: 'Dây thun TPU dùng cột sản phẩm điện tử' },
  { ten: '3916 khong bat oan 5604 (monofilament PP 2mm)', hs: '39169011', target: '5604', text: 'Sợi monofilament polypropylen đường kính 2 mm ép đùn' },
  { ten: '5604 khong bat oan 3916 (chi cao su boc det)', hs: '56041000', target: '3916', text: 'Chỉ cao su bọc vật liệu dệt polyester' },
  { ten: '5604 khong bat oan 3926 (day thun cao su boc vai)', hs: '56041000', target: '3926', text: 'Dây thun cao su bọc vải cotton dùng may mặc' },
  { ten: '5604 khong bat oan 3916 (soi det trang phu plastic)', hs: '56049030', target: '3916', text: 'Sợi dệt polyeste độ bền cao tráng phủ plastic' },
];
for (const ca of CA_DOI_CHUNG) {
  const g = soTayGates({
    hs: ca.hs,
    productText: ca.text,
    productName: ca.text,
    pool: [{ h4: ca.target, from: 'test' }],
  });
  const hit = (g.challenges || []).find((x) => x.gate === 'SO_TAY_LOAI_TRU' && String(x.target || '').includes(ca.target));
  kiem(
    `[soTayGates doi chung] ${ca.ten}`,
    !hit,
    JSON.stringify(hit || null),
  );
}

// 6. Kiem khong cham cac tep bi cam va cac tep da hoan nguyen (1212, 1504) so voi merge-base origin/main
const chayGit = (args) => {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const baseRef = chayGit(['merge-base', 'origin/main', 'HEAD']) || 'origin/main';

function dsTepThayDoi() {
  const tap = new Set();
  for (const out of [
    chayGit(['diff', '--name-only', baseRef]),
    chayGit(['ls-files', '--others', '--exclude-standard']),
  ]) {
    for (const ln of out.split(/\r?\n/)) {
      const f = ln.trim();
      if (f) tap.add(f);
    }
  }
  return [...tap].sort();
}

const thayDoi = dsTepThayDoi();
const viPhamCam = thayDoi.filter((f) => TEP_CAM.includes(f) || TIEN_TO_CAM.some((p) => f.startsWith(p)));
kiem(
  '[pham-vi] 0 sua doi tren tep cam va tep hoan nguyen (8501, 1212, 1504, lib/, api/, danh-sach-test.txt, thuc-the, luat, roadmap, activeContext)',
  viPhamCam.length === 0,
  viPhamCam.join(', '),
);

// 7. Kiem 0 ky tu ASCII 37 trong tep kiem nay va trong diff them moi so voi merge-base origin/main
const ma37 = String.fromCharCode(37);
const noiDungTu = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
const diffOrigin = chayGit(['diff', '-U0', baseRef]);
const dong37 = diffOrigin.split(/\r?\n/).filter((l) => l.startsWith('+') && !l.startsWith('+++') && l.includes(ma37));
kiem(
  '[sach-ascii-37] 0 ky tu ASCII 37 trong scripts/kiem-2725-so-tay-canh-tranh.mjs va toan bo dong them moi so voi origin/main',
  !noiDungTu.includes(ma37) && dong37.length === 0,
  JSON.stringify({ tu: noiDungTu.includes(ma37), diffLines: dong37.length }),
);

console.log(`\nkiem-2725-so-tay-canh-tranh: ${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
