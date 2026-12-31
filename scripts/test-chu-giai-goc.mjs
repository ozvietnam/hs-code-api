#!/usr/bin/env node
// scripts/test-chu-giai-goc.mjs — M-21 (#1908): Cổng kiểm /api/notes đọc kho luật gốc.
// Yêu cầu QT:
// - Không câu nào trong /api/notes nằm ngoài kho luật gốc (quét TOÀN BỘ 1.269 nhóm).
// - Trả kèm cha và câu dẫn (dan) từ data/luat-goc/cau; đủ id, lop, nguon, trang.
// - Giữ khuôn trả cũ của ERP, thêm trường mới nutLuat[].
// - Bỏ nhánh ghép khong_bao_gom/bao_gom/loai_tru; Phần không còn mượn chương khác; cấp gạch lấy từ bieu.jsonl (không hs-tree).
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { boKiem, tepSanPham } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const docDongKho = (tep) => fs.readFileSync(path.join(ROOT, 'data', 'luat-goc', tep), 'utf8').split('\n').filter(Boolean);

process.env.HS_API_TOKEN = process.env.HS_API_TOKEN || 'test-m21-token';

const { napKho, docNutTheoId, layPhan, layNhom, danhSachBaoGomNhom, datLai } = require('../lib/chu-giai-goc');
const { buildNoteChain, buildChapterNote, getNotesCoverage } = require('../lib/gir-notes');
const { notesCoverage, notesCoverageWarning } = require('../lib/notes-coverage');
const notesHandler = require('../api/notes');

const { kiem, xong } = boKiem('test-chu-giai-goc');

function goiNotes(query) {
  let status = 0;
  let body = null;
  const headers = {};
  const req = {
    method: 'GET',
    url: '/api/notes',
    query,
    headers: { authorization: `Bearer ${process.env.HS_API_TOKEN}` },
  };
  const res = {
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return headers[String(k).toLowerCase()]; },
    status(c) { status = c; return res; },
    json(p) { body = p; return res; },
    end() { return res; },
  };
  notesHandler(req, res);
  return { status, body };
}

const kho = napKho();
const chuanText = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Tập mọi nguyên văn hợp lệ trong 6+1 kho luật gốc để kiểm chứng không câu nào nằm ngoài kho luật gốc
const tapKhoGocHopLe = new Set();
const tapNutIdHopLe = new Set();
for (const [id, n] of kho.theoId) {
  tapNutIdHopLe.add(id);
  const t = chuanText(n.nguyenVan);
  if (t) tapKhoGocHopLe.add(t);
}
for (const text of kho.cauTextById.values()) {
  if (text) tapKhoGocHopLe.add(chuanText(text));
}

// ── 1. Quét TOÀN BỘ 1.269 nhóm: không câu/nút nào trong /api/notes nằm ngoài kho luật gốc ───────────────
const dsNhom = [];
for (const id of kho.bieuTheoId.keys()) {
  const m = /^bieu:(\d{4})$/.exec(id);
  if (m) dsNhom.push(m[1]);
}
dsNhom.sort();

let loiNgoaiKho = 0;
let mauLoi = null;
let tongNutLuatQuet = 0;
let tongCoCha = 0;
let tongCoDan = 0;
const dsThieuTruong = [];

for (const h4 of dsNhom) {
  const { status, body } = goiNotes({ hs: `${h4}0000` });
  if (status !== 200 || !body?.found || !Array.isArray(body.nutLuat) || body.nutLuat.length === 0) {
    loiNgoaiKho += 1;
    if (!mauLoi) mauLoi = { h4, status, lyDo: 'thieu nutLuat hoac !found' };
    continue;
  }
  for (const nl of body.nutLuat) {
    tongNutLuatQuet += 1;
    if (!tapNutIdHopLe.has(nl.id)) {
      loiNgoaiKho += 1;
      if (!mauLoi) mauLoi = { h4, nlId: nl.id, lyDo: 'nutId khong co trong kho luat goc' };
    }
    if (!nl.lop || nl.lop === 'TIEN_LE' || !('nguon' in nl) || !('trang' in nl) || !('cha' in nl) || !('dan' in nl)) {
      if (dsThieuTruong.length < 3) dsThieuTruong.push({ h4, nlId: nl.id });
    }
    if (nl.cha) tongCoCha += 1;
    if (nl.dan) tongCoDan += 1;
    if (typeof nl.nguyenVan === 'string') {
      if (nl.nguyenVan.length === 0) {
        loiNgoaiKho += 1;
        if (!mauLoi) mauLoi = { h4, nlId: nl.id, lyDo: 'nguyenVan rong' };
      } else {
        const goc = kho.theoId.get(nl.id);
        if (!goc || chuanText(goc.nguyenVan) !== chuanText(nl.nguyenVan)) {
          loiNgoaiKho += 1;
          if (!mauLoi) mauLoi = { h4, nlId: nl.id, lyDo: 'nguyenVan lech kho luat goc' };
        }
      }
    }
  }
  // Kiểm từng tầng trong chain: nếu không bị cắt cho vừa, mọi đoạn trong HEADING.noteVi đều phải nằm trong kho luật gốc
  const hd = (body.chain || []).find((e) => e.level === 'HEADING');
    if (hd && !hd.biCatChoVua && hd.noteVi) {
    if (hd.boTro) {
      loiNgoaiKho += 1;
      if (!mauLoi) mauLoi = { h4, lyDo: 'van con boTro AI ngoai kho goc' };
    }
    const cacDoan = String(hd.noteVi).split('\n\n').map(chuanText).filter(Boolean);
    for (const doan of cacDoan) {
      const khopKho = tapKhoGocHopLe.has(doan) || kho.theoId.get(`bieu:${h4}`)?.nguyenVan === doan;
      if (!khopKho) {
        const dsNhomH4 = kho.nhomNodes.get(h4) || [];
        if (!dsNhomH4.some((n) => chuanText(n.nguyenVan).includes(doan))) {
          loiNgoaiKho += 1;
          if (!mauLoi) mauLoi = { h4, lyDo: 'doan HEADING.noteVi nam ngoai kho luat goc', doan: doan.slice(0, 80) };
          break;
        }
      }
    }
  }
}

kiem(
  `quét TOÀN BỘ ${dsNhom.length} nhóm: 0 câu/nút trong /api/notes nằm ngoài kho luật gốc (${tongNutLuatQuet} lượt nút)`,
  dsNhom.length >= 1200 && loiNgoaiKho === 0,
  JSON.stringify(mauLoi),
);
kiem(
  `mọi nút trong nutLuat[] có đủ id, lop (khác TIEN_LE), nguon, trang, cha, dan`,
  dsThieuTruong.length === 0 && tongCoCha > 0 && tongCoDan > 0,
  { thieu: dsThieuTruong, tongCoCha, tongCoDan },
);

// ── 2. Kiểm tra `cha` & `dan` (câu dẫn "không bao gồm:" từ kho cau) ──────────────────────────────────────
const r7616 = goiNotes({ hs: '7616' });
const n7616Ct9 = (r7616.body?.nutLuat || []).find((x) => x.id === 'nhom:7616:ct:9');
kiem(
  '7616: nhom:7616:ct:9 có cha="nhom:7616:ct:8" và dan.cau="Nhóm này không bao gồm:"',
  Boolean(n7616Ct9 && n7616Ct9.cha === 'nhom:7616:ct:8' && n7616Ct9.dan?.id === 'nhom:7616:ct:8#1' && /không bao gồm/i.test(n7616Ct9.dan?.cau || '')),
  n7616Ct9,
);

const nutDon = docNutTheoId('nhom:7616:ct:9');
kiem('docNutTheoId("nhom:7616:ct:9") trả đủ lớp/nguồn/trang/cha/dan', nutDon && nutDon.id === 'nhom:7616:ct:9' && nutDon.trang === 1616 && nutDon.cha === 'nhom:7616:ct:8' && nutDon.dan?.id === 'nhom:7616:ct:8#1');

const rById = goiNotes({ id: 'nhom:7616:ct:9' });
kiem('/api/notes?id=nhom:7616:ct:9 trả 200 + đúng nút gốc', rById.status === 200 && rById.body?.nut?.id === 'nhom:7616:ct:9');

// ── 3. Phần không còn mượn chương khác & cấp gạch lấy từ bieu.jsonl (không hs-tree) ──────────────────────
const r5401 = goiNotes({ hs: '5401' });
const phan5401 = (r5401.body?.chain || []).find((e) => e.level === 'SECTION');
kiem(
  '5401: Phần XI lấy trực tiếp từ phan.jsonl, KHÔNG còn muonChuongCungPhan',
  Boolean(phan5401 && phan5401.code === 'XI' && !('muonChuongCungPhan' in phan5401) && (phan5401.noteVi || '').length > 4000),
  { code: phan5401?.code, hasMuon: phan5401 && ('muonChuongCungPhan' in phan5401), len: phan5401?.noteVi?.length },
);

const pV = layPhan('25');
kiem('Phần V (Chương 25) không có chú giải trong phan.jsonl -> coChuGiai=false', pV && pV.section?.code === 'V' && pV.coChuGiai === false);

// Kiểm mã 85235111 từ bieu.jsonl có gach (lấy từ kho bieu, không hs-tree)
const chain8523 = buildNoteChain('85235111');
const nat8523 = chain8523.find((e) => e.level === 'NATIONAL');
kiem('85235111: cấp gạch lấy trực tiếp từ bieu.jsonl', Boolean(nat8523 && nat8523.gach === 4 && !nat8523.nguonLoai), JSON.stringify(nat8523));

// ── 4. Giữ khuôn trả cũ của ERP + SIZE_CAP + full=1 ───────────────────────────────────────────────────────
const r8481 = goiNotes({ hs: '8481' });
const size8481 = JSON.stringify(r8481.body).length;
kiem(
  '8481: giữ khuôn ERP (found, chapter, content, coverage, chain, sen) + nutLuat[] và vừa SIZE_CAP (<= 30.000)',
  r8481.status === 200
    && r8481.body?.found === true
    && r8481.body?.chapter === 84
    && typeof r8481.body?.content === 'string' && r8481.body.content.includes('Chú giải phân nhóm')
    && r8481.body?.coverage?.complete === true
    && Array.isArray(r8481.body?.nutLuat) && r8481.body.nutLuat.length > 0
    && size8481 <= 30000,
  JSON.stringify({ size8481, nutLuatCount: r8481.body?.nutLuat?.length, cov: r8481.body?.coverage }),
);

const r8481Full = goiNotes({ hs: '8481', level: 'all', full: '1' });
const phan8481Full = (r8481Full.body?.chain || []).find((e) => e.level === 'SECTION');
kiem(
  '8481 full=1: PHẦN có KHÁI QUÁT CHUNG và nutLuat giữ đủ nguyên văn',
  Boolean(phan8481Full && /KHÁI QUÁT CHUNG/.test(phan8481Full.noteVi || '') && r8481Full.body?.nutLuat?.every((n) => typeof n.nguyenVan === 'string' && n.nguyenVan.length > 0)),
);

const r81 = goiNotes({ chapter: '81' });
kiem('81: nói thẳng biểu gốc không có chú giải chương riêng', r81.status === 200 && /KHÔNG CÓ chú giải/i.test(r81.body?.content || ''));

const cov52 = notesCoverage('52051100');
kiem('52051100: notesCoverage complete=true từ kho luật gốc', cov52.complete === true && cov52.gaps.length === 0);
const warn0 = notesCoverageWarning('00000000');
kiem('CA NGƯỢC 00000000: notesCoverageWarning báo thiếu', Boolean(warn0 && warn0.id === 'notes-incomplete'));
const rNotFound = goiNotes({ hs: '00000000' });
kiem('CA NGƯỢC mã không tồn tại -> 404 found=false', rNotFound.status === 404 && rNotFound.body?.found === false);

// ── 5. CA NGƯỢC cô lập kho & kiểm tĩnh: không BO_TRO / TIEN_LE / hs-tree / LLM / scripts/ ─────────────────
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm21-co-lap-'));
try {
  fs.writeFileSync(path.join(tmpDir, 'thong-bao.jsonl'), `${JSON.stringify({ id: 'tb:999-2026:99999999', loai: 'THONG_BAO', lop: 'TIEN_LE', cha: null, so: null, nguyenVan: 'tien_le_khong_duoc_lot_m21', nguon: { vanBan: 'TB', ban: 'VN', trang: 1 }, hieuLuc: { tu: null, den: null } })}\n`);
  datLai();
  const nutTb = docNutTheoId('tb:999-2026:99999999', { thuMuc: tmpDir });
  kiem('CA NGƯỢC không đọc thong-bao / lop TIEN_LE', nutTb === null);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  datLai();
}

for (const rel of ['lib/chu-giai-goc.js', 'lib/gir-notes.js', 'lib/notes-coverage.js']) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n').filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l)).join('\n');
  const cam = ['chu-giai-heading', 'chu-giai-chuong', 'explanatory-notes', 'notes.json', 'hs-tree', 'oz-gold', 'precedents', 'synonyms', 'thong-bao', 'callLLM', 'callLlm', 'scripts/']
    .filter((k) => src.includes(k));
  kiem(`tĩnh: ${rel} sạch khỏi kho cũ/BO_TRO/TIEN_LE/hs-tree/LLM (${cam.join(', ') || 'sạch'})`, cam.length === 0, cam);
}

// ── Một kho chú giải nhóm: mọi nơi trích và kiểm trích lấy chữ từ vanBanNhom; kho cũ data/chu-giai-heading.json chỉ còn máy tìm lib/tim-cgct.js ──
{
  const { vanBanNhom, chuGiaiNhom } = require('../lib/chu-giai-goc.js');
  const dong = (tep) => docDongKho(tep).map((l) => JSON.parse(l));
  const nhom = new Map(); const pn = new Map();
  for (const n of dong('nhom.jsonl')) nhom.set(n.id.slice(5, 9), [...(nhom.get(n.id.slice(5, 9)) || []), n.nguyenVan]);
  for (const n of dong('phan-nhom.jsonl')) for (const h of new Set((n.apChung || [n.id.slice(3, 9)]).map((x) => x.slice(0, 4)))) pn.set(h, new Set([...(pn.get(h) || []), n.nguyenVan]));
  /** Đọc lại chữ của một nhóm bằng phép riêng: phần đầu là đúng các đoạn của nhom.jsonl theo thứ tự, phần sau chỉ gồm đoạn của phan-nhom.jsonl, mỗi đoạn một lần. */
  const loiChu = (h, vb) => {
    const dau = nhom.get(h).join('\n\n');
    if (!vb.startsWith(dau)) return 'lệch chú giải nhóm';
    let con = vb.slice(dau.length);
    if (con && !con.startsWith('\n\nChú giải phân nhóm\n\n')) return 'thiếu dòng Chú giải phân nhóm';
    con = con.replace(/^\n\nChú giải phân nhóm/, '');
    for (const d of [...(pn.get(h) || [])].sort((a, b) => b.length - a.length)) con = con.replace(`\n\n${d}`, () => '');
    return con ? `thừa chữ: ${con.slice(0, 80)}` : null;
  };
  const hong = [...nhom.keys()].map((h) => [h, loiChu(h, vanBanNhom(h))]).filter(([, l]) => l);
  kiem(`vanBanNhom: ${nhom.size} nhóm đúng từng chữ của nhom.jsonl rồi phan-nhom.jsonl, không thừa`, nhom.size >= 1228 && hong.length === 0, JSON.stringify(hong.slice(0, 3)));
  const roi = [...pn].flatMap(([, ds]) => [...ds]).filter((d) => ![...pn].some(([h, ds]) => ds.has(d) && nhom.has(h) && vanBanNhom(h).includes(d)));
  kiem('vanBanNhom: không đoạn chú giải phân nhóm nào bị rơi', roi.length === 0, roi[0]);
  kiem('CA NGƯỢC: cụt đuôi, đảo hai đoạn hoặc dính chữ nhóm khác thì phép đọc lại báo lỗi', [vanBanNhom('8427').slice(0, -5), nhom.get('8427').slice().reverse().join('\n\n'), `${vanBanNhom('8427')}\n\n${nhom.get('8428')[0]}`].every((v) => loiChu('8427', v)));
  kiem('29.37 không còn bảng chất gây nghiện, 28.13 và 72.05 không còn phần tổng quát phân chương kế', !/CAS|Codeine/.test(vanBanNhom('2937')) && !/PHÂN CHƯƠNG/i.test(vanBanNhom('2813') + vanBanNhom('7205')));
  kiem('Chương 98 không có chú giải chi tiết: trả chuỗi rỗng', vanBanNhom('9811') === '' && chuGiaiNhom('9811') === '');
  // Tên kho cũ xuất hiện ở đâu cũng tính, có đuôi .json hay không, nằm trong chú thích hay không: đọc kho cũ thì phải gõ tên nó.
  const nhacKhoCu = (chu) => chu.includes('chu-giai-heading');
  const tepNhac = (ds) => ds.filter((t) => nhacKhoCu(fs.readFileSync(path.join(ROOT, t), 'utf8'))).sort();
  const maNhac = tepNhac([...tepSanPham()]);
  kiem('api/ và lib/: chỉ máy tìm lib/tim-cgct.js đọc kho cũ, lib/nguon-loai.js ghi nhãn của nó', maNhac.join() === 'lib/nguon-loai.js,lib/tim-cgct.js' && fs.readFileSync(path.join(ROOT, 'lib/nguon-loai.js'), 'utf8').split('\n').filter(nhacKhoCu).every((l) => l.startsWith("  'chu-giai-heading.json': { nhan:")), maNhac.join(', '));
  const scriptNhac = tepNhac(fs.readdirSync(path.join(ROOT, 'scripts'), { recursive: true }).map((f) => `scripts/${String(f).replace(/\\/g, '/')}`).filter((f) => /\.(?:m?js|cjs|py|sh)$/.test(f)));
  const SCRIPT_CON_NHAC = ['scripts/check-mo-ta-bo-de.mjs', 'scripts/luat-goc/nhom-kiem.py', 'scripts/luat-goc/phan-nhom-doi-chieu.py', 'scripts/tang-4so/do_thi_cap.py', 'scripts/tang-4so/so_nhom.py', 'scripts/tang-4so/sua_dieu_khoan_tang2.py', 'scripts/tang-4so/tim_tong_luc.py', 'scripts/test-bo-chuan.mjs', 'scripts/test-chu-giai-goc.mjs', 'scripts/test-lop-kho.mjs'];
  kiem(`scripts/: ${SCRIPT_CON_NHAC.length} script ngoại tuyến còn nhắc kho cũ, danh sách chỉ được bớt`, scriptNhac.every((f) => SCRIPT_CON_NHAC.includes(f)), scriptNhac.filter((f) => !SCRIPT_CON_NHAC.includes(f)).join(', '));
  kiem('CA NGƯỢC: nạp không đuôi và dòng mở đầu bằng /* */ đều bị bắt', ["const x = require('../data/chu-giai-heading');", "/* tạm */ const x = doc('chu-giai-heading.json');"].every(nhacKhoCu));
  const truong = [...new Set(Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'chu-giai-heading.json'), 'utf8'))).flatMap((v) => Object.keys(v)))].sort();
  kiem('kho cũ chỉ còn ba trường máy tìm cần, không còn mười trường chờ bỏ', truong.join() === 'nhom,phan_biet,ten_nhom', truong.join());

  // Ô "đủ hay chưa" tính từ kho: nhóm có chữ mà chữ đó nhắc tới một phụ lục kho chưa có thì báo chưa đủ.
  const { PHU_LUC_CHUA_CO, chuGiaiNhomDayDu, kiemDoPhuKhoGoc } = require('../lib/chu-giai-goc.js');
  const nut = ['nhom.jsonl', 'phan-nhom.jsonl', 'chuong.jsonl'].flatMap(dong);
  const chuNut = new Map(nut.map((n) => [n.id, n.nguyenVan]));
  const nhacPhuLuc = (chu) => /(?:cuối (?:của )?chương 29|phụ lục (?:của chương này|chú giải chi tiết của chương này|của chú giải chi tiết))/i.test(chu);
  const HINH = 'chuong:29:kq:118'; // dấu "*" sau công thức: xem hình cấu trúc hoá học ở phụ lục hình, không phải phụ lục chữ
  const khai = PHU_LUC_CHUA_CO.flatMap((p) => p.dan).sort(); const daKhai = new Set([...khai, HINH]);
  const thay = nut.filter((n) => nhacPhuLuc(n.nguyenVan)).map((n) => n.id);
  kiem(`mọi câu trong kho nhắc tới phụ lục in cuối chương đều đã khai (${khai.length} nút, ${PHU_LUC_CHUA_CO.length} phụ lục), nút khai nào cũng có thật`, thay.length >= 20 && thay.includes(HINH) && !khai.includes(HINH) && thay.every((id) => daKhai.has(id)) && khai.every((id) => chuNut.has(id)), JSON.stringify({ sot: thay.filter((id) => !daKhai.has(id)), khongCo: khai.filter((id) => !chuNut.has(id)) }));
  kiem('năm phụ lục đã khai đúng là chưa có trong kho: không nút nào nằm ở các trang giữa', PHU_LUC_CHUA_CO.every(({ trang: [a, b] }) => !nut.some((n) => /Chú giải chi tiết/.test(n.nguon?.vanBan || '') && n.nguon.trang > a && n.nguon.trang < b)));
  const tatCa = [...new Set(dong('bieu.jsonl').filter((n) => n.cap === 'NHOM').map((n) => n.id.slice(5)))];
  const dem = { du: 0, thieu: [], khongCo: [] };
  for (const h of tatCa) if (!vanBanNhom(h)) dem.khongCo.push(h); else if (chuGiaiNhomDayDu(h)) dem.du += 1; else dem.thieu.push(h);
  kiem(`${tatCa.length} nhóm: ${dem.du} đủ, ${dem.thieu.length} có chữ mà thiếu phụ lục, ${dem.khongCo.length} không có chú giải (đều Chương 98)`, tatCa.length === 1269 && dem.du === 1210 && dem.thieu.join() === '1211,1301,1302,2905,2914,2916,2921,2922,2924,2925,2926,2932,2933,2934,2937,2939,3301,7103' && dem.khongCo.length === 41 && dem.khongCo.every((h) => h.startsWith('98')), JSON.stringify(dem));
  const baNoi = (hs) => [require('../lib/evidence-pack.js').buildEvidencePack({ maHs: [hs], moTa: 'hàng mẫu' }).goiCanCu[0].chuGiai.items?.find((i) => i.cap === 'NHOM')?.dayDu, require('../lib/hs-tree-sources.js').sourcesOf(hs).nguon.chuGiaiNhom?.dayDu, require('../lib/legal-basis.js').canCuPhapLy({ status: 'REVIEW', topHs: hs }).cacBuoc[1].taiLieu[0].toanVan];
  const maCua = (h) => Object.keys(require('../lib/data.js').taxData).find((k) => k.startsWith(h));
  kiem('gói căn cứ, cây mã, căn cứ pháp lý cùng báo: 29.33 chưa đủ, 84.71 đủ, 98.11 không có', baNoi(maCua('2933')).join() === 'false,false,false' && baNoi(maCua('8471')).join() === 'true,true,true' && baNoi(maCua('9811')).join() === ',,');
  // Mỗi nút khai phải tự nói về đúng phụ lục của nó, không chỉ nhắc chung "phụ lục" hay "cuối Chương 29".
  const CHU_DE = { 'danh mục steroit dùng làm hormon': /steroit.*liệt kê dưới đây/i, 'danh mục chất gây nghiện, hướng thần, tiền chất': /gây nghiện|hướng thần|tiền chất|methadone/i, 'danh mục tinh dầu': /tinh dầu.*nhựa dầu/i, 'tên gọi gỗ nhiệt đới': /pilot name/i, 'danh mục đá quý, đá bán quý': /đá quý/i };
  kiem('nút khai nào cũng nói về đúng phụ lục của nó', PHU_LUC_CHUA_CO.every((p) => CHU_DE[p.ten] && p.dan.every((id) => CHU_DE[p.ten].test(chuNut.get(id)))));
  const coGayNghien = (h) => /gây nghiện/.test(kiemDoPhuKhoGoc(h).caveats.join());
  const ch29 = tatCa.filter((h) => h.startsWith('29'));
  kiem('#3370 C3: 29.02 không có lưu ý danh mục chất gây nghiện, 29.39 có; Chương 29 đúng 12 nhóm có', !coGayNghien('2902') && kiemDoPhuKhoGoc('2902').caveats.length === 0 && coGayNghien('2939') && ch29.filter(coGayNghien).join() === '2905,2914,2916,2921,2922,2924,2925,2926,2932,2933,2934,2939', ch29.filter(coGayNghien).join());
  kiem('lưu ý nêu tên phụ lục và trang in ở 29.33 và mọi nhóm Chương 44; 84.71 không có lưu ý', /tiền chất.*642–682/.test(kiemDoPhuKhoGoc('2933').caveats.join()) && /gỗ nhiệt đới.*1014–1049/.test(kiemDoPhuKhoGoc('4407').caveats.join()) && kiemDoPhuKhoGoc('8471').caveats.length === 0);

  // Đọc kho hỏng giữa chừng: lần sau phải đọc lại, không trả rỗng như thể nhóm không có chú giải.
  const p = require.resolve('../lib/chu-giai-goc.js'); const banDangDung = require.cache[p]; delete require.cache[p];
  const docGoc = fs.readFileSync; const G2 = require('../lib/chu-giai-goc.js');
  const thu = (ham) => { try { return ham('8427'); } catch (e) { return `LOI ${e.message}`; } };
  const fsGoc = require('node:fs'); let kieu = null;
  fsGoc.readFileSync = (t, ...x) => { const v = docGoc(t, ...x); return kieu && String(t).endsWith('nhom.jsonl') && !String(t).endsWith('phan-nhom.jsonl') ? kieu(v) : v; };
  let lan1; let rong;
  try {
    kieu = (v) => `${v.slice(0, v.indexOf('\n') + 1)}{hong`; lan1 = [thu(G2.chuGiaiNhom), thu(G2.vanBanNhom)];
    kieu = () => ''; rong = [thu(G2.chuGiaiNhom), thu(G2.vanBanNhom)];
  } finally { fsGoc.readFileSync = docGoc; require.cache[p] = banDangDung; }
  kiem('kho hỏng thì báo lỗi ở lần đầu, kho rỗng thì nói rõ thiếu nhom.jsonl, đọc lại được thì trả đủ chữ', lan1.every((v) => v.startsWith('LOI ')) && rong.every((v) => /LOI .*nhom\.jsonl/.test(v)) && G2.chuGiaiNhom('8427') === chuGiaiNhom('8427') && G2.vanBanNhom('8427') === vanBanNhom('8427'), JSON.stringify({ lan1, rong }).slice(0, 400));
}

const covGlobal = getNotesCoverage();
kiem('getNotesCoverage() đếm trực tiếp từ kho luật gốc', covGlobal.bySection === 9 && covGlobal.byHeading >= 1200 && covGlobal.byNational >= 10000, JSON.stringify(covGlobal));

// ── 6. Cổng chặn require/import mới tới chú giải thô (#3228 Việc 1 — danh sách chỉ giảm dần) ──────────────
// Nguyên tắc Một nguồn tri thức (#3228): mọi đường mới trong api/ và lib/ đọc chú giải qua sổ tay,
// không tự nạp chu-giai-goc / gir-notes / explanatory-notes-index ngoài danh sách cho phép trên origin/main.
// Kiểm theo quan hệ tập con (thucTe ⊆ choPhep): thêm tệp mới -> ĐỎ ngay; gỡ bớt tệp cũ -> vẫn XANH.
// 25/12/2026 (#3355): bốn tệp dưới đây trước đọc thẳng kho cũ chu-giai-heading.json (cổng này khi đó không thấy), nay đọc kho luật gốc.
// Tổng số tệp api/ + lib/ mở chú giải thô (hai kho) giảm từ 15 xuống 12; kho cũ khoá ở một tệp (ca "chỉ máy tìm lib/tim-cgct.js còn đọc kho cũ").
const CHO_PHEP_CHU_GIAI_GOC = new Set([
  'lib/so-tay.js', // máy kiểm trích sổ tay
  'lib/legal-basis.js', // nhóm có chú giải nguyên văn hay không (Điều 6.1.a)
  'lib/hs-tree-sources.js', // độ phủ nguồn của nút cây
  'lib/do-thi/ban-do-4so.js', // kiểm lại trích của bản đồ 4 số
  'api/notes.js',
  'lib/do-thi/hoi-truoc-4so.js',
  'lib/engine-loop.js',
  'lib/evidence-pack.js',
  'lib/gir-notes.js',
  'lib/notes-coverage.js',
  'lib/notes-gon.js',
]);
const CHO_PHEP_GIR_NOTES = new Set([
  'api/notes.js',
  'lib/admin-overview.js',
  'lib/kg-stats.js',
]);
const CHO_PHEP_EXPLANATORY_NOTES_INDEX = new Set([]);

const CHO_PHEP_CHU_GIAI_THO = Object.freeze({
  'chu-giai-goc': CHO_PHEP_CHU_GIAI_GOC,
  'gir-notes': CHO_PHEP_GIR_NOTES,
  'explanatory-notes-index': CHO_PHEP_EXPLANATORY_NOTES_INDEX,
});
const RE_TIEN_TO_NAP = /(?:^|[^A-Za-z0-9_$.]|\.\.\.)(?:(?:module\s*\.\s*)?require(?:\s*\.\s*resolve)?\s*\(|import\s*\(|from|import)$/;
const RE_MUC_TIEU_CHU_GIAI = /(?:^|\/)(chu-giai-goc|gir-notes|explanatory-notes-index)(?:\.(?:js|mjs|cjs))?$/;
const TU_KHOA_TRUOC_REGEX = new Set([
  'return', 'throw', 'case', 'in', 'instanceof', 'typeof', 'void',
  'delete', 'new', 'of', 'yield', 'await', 'else', 'do', 'default',
]);
const TU_KHOA_NGOAC_DIEU_KHIEN = new Set(['if', 'while', 'for', 'with']);
const DAU_CAU_TRUOC_REGEX = new Set([',', ';', ':', '=', '?', '!', '&', '|', '^', '~', '+', '-', '*', String.fromCharCode(37), '<', '>', '/']);

/** Liệt kê đệ quy mọi tệp mã .js/.mjs/.cjs dưới một thư mục (đường dẫn POSIX tương đối so với ROOT). */
function lietKeTepMa(thuMuc) {
  const ra = [];
  const goc = path.join(ROOT, thuMuc);
  if (!fs.existsSync(goc)) return ra;
  const duyet = (rel) => {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const p = path.posix.join(rel, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules') duyet(p);
      } else if (/\.(js|mjs|cjs)$/.test(e.name)) {
        ra.push(p);
      }
    }
  };
  duyet(thuMuc);
  return ra.sort();
}

/**
 * Tách các đường dẫn module thật trong lệnh require / require.resolve / import / from của mã JS/MJS/CJS.
 * Quét đầy đủ chú thích (//, /* ... *\/), regex literal (/.../ có lớp ký tự [...]), chuỗi đơn/kép và
 * template literal có biểu thức ${...} lồng nhau để không lệch pha và không báo giả.
 */
function trichDuongDanNap(maNguon) {
  const s = String(maNguon || '');
  const n = s.length;
  const ketQua = [];
  let maTruoc = '';
  let choPhepRegex = true;
  let truocLaDauCham = false;
  let tuKhoaVuaDoc = '';
  const nganNgoac = [];
  const ngoacTemplate = [];
  let i = 0;

  const giuDuoi = (doan) => {
    maTruoc += doan;
    if (maTruoc.length > 96) maTruoc = maTruoc.slice(-64);
  };

  /** Đọc phần chữ của template literal tới ` đóng hoặc ${ mở biểu thức. */
  const docPhanTemplate = () => {
    let val = '';
    while (i < n && s[i] !== '`') {
      if (s[i] === '\\' && i + 1 < n) {
        val += s[i + 1];
        i += 2;
        continue;
      }
      if (s[i] === '$' && s[i + 1] === '{') {
        ngoacTemplate.push(1);
        i += 2;
        choPhepRegex = true;
        truocLaDauCham = false;
        tuKhoaVuaDoc = '';
        maTruoc = '';
        return { dong: false, val };
      }
      val += s[i];
      i += 1;
    }
    if (i < n && s[i] === '`') i += 1;
    return { dong: true, val };
  };

  while (i < n) {
    const ch = s[i];
    const tiep = s[i + 1];

    // Khoảng trắng: giữ nguyên trạng thái choPhepRegex / truocLaDauCham / tuKhoaVuaDoc
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') {
      giuDuoi(' ');
      i += 1;
      continue;
    }
    // Chú thích dòng // ... hoặc dòng shebang #!... ở đầu tệp
    if ((ch === '/' && tiep === '/') || (i === 0 && ch === '#' && tiep === '!')) {
      i += 2;
      while (i < n && s[i] !== '\n') i += 1;
      giuDuoi(' ');
      continue;
    }
    // Chú thích khối /* ... */
    if (ch === '/' && tiep === '*') {
      i += 2;
      while (i < n && !(s[i] === '*' && s[i + 1] === '/')) i += 1;
      i += 2;
      giuDuoi(' ');
      continue;
    }
    // Regex literal /.../[flags] (chỉ khi vị trí ngữ pháp cho phép mở regex, không phải phép chia)
    if (ch === '/' && choPhepRegex) {
      i += 1;
      let trongLop = false;
      while (i < n) {
        const c = s[i];
        if (c === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (c === '[') {
          trongLop = true;
          i += 1;
          continue;
        }
        if (c === ']') {
          trongLop = false;
          i += 1;
          continue;
        }
        if (c === '/' && !trongLop) {
          i += 1;
          while (i < n && /[a-zA-Z]/.test(s[i])) i += 1;
          break;
        }
        if (c === '\n' || c === '\r') break;
        i += 1;
      }
      choPhepRegex = false;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      maTruoc = '';
      continue;
    }
    // Chuỗi đơn / kép
    if (ch === "'" || ch === '"') {
      const dau = ch;
      i += 1;
      let val = '';
      while (i < n && s[i] !== dau) {
        if (s[i] === '\\' && i + 1 < n) {
          val += s[i + 1];
          i += 2;
          continue;
        }
        val += s[i];
        i += 1;
      }
      if (i < n) i += 1;
      if (RE_TIEN_TO_NAP.test(maTruoc.trimEnd())) {
        ketQua.push(val);
      }
      choPhepRegex = false;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      maTruoc = '';
      continue;
    }
    // Template literal `...` (hỗ trợ biểu thức ${...} lồng regex/chuỗi/template)
    if (ch === '`') {
      const tienTo = maTruoc.trimEnd();
      i += 1;
      const phan = docPhanTemplate();
      if (phan.dong) {
        if (RE_TIEN_TO_NAP.test(tienTo)) {
          ketQua.push(phan.val);
        }
        choPhepRegex = false;
        truocLaDauCham = false;
        tuKhoaVuaDoc = '';
        maTruoc = '';
      }
      continue;
    }
    // Ngoặc nhọn { / } (phối hợp đóng biểu thức ${...} của template literal)
    if (ch === '{') {
      if (ngoacTemplate.length > 0) ngoacTemplate[ngoacTemplate.length - 1] += 1;
      choPhepRegex = true;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    if (ch === '}') {
      if (ngoacTemplate.length > 0) {
        ngoacTemplate[ngoacTemplate.length - 1] -= 1;
        if (ngoacTemplate[ngoacTemplate.length - 1] === 0) {
          ngoacTemplate.pop();
          i += 1;
          const phan = docPhanTemplate();
          if (phan.dong) {
            choPhepRegex = false;
            truocLaDauCham = false;
            tuKhoaVuaDoc = '';
            maTruoc = '';
          }
          continue;
        }
      }
      choPhepRegex = true;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    // Ngoặc tròn ( / ): phân biệt if (...)/while (...)/for (...)/with (...) với biểu thức (a + b) / 2
    if (ch === '(') {
      nganNgoac.push(TU_KHOA_NGOAC_DIEU_KHIEN.has(tuKhoaVuaDoc));
      choPhepRegex = true;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    if (ch === ')') {
      const laDieuKhien = nganNgoac.length > 0 ? nganNgoac.pop() : false;
      choPhepRegex = laDieuKhien;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    // Ngoặc vuông [ / ]
    if (ch === '[') {
      choPhepRegex = true;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    if (ch === ']') {
      choPhepRegex = false;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch);
      i += 1;
      continue;
    }
    // Toán tử ++ / -- (sau x++ hay x-- luôn là phép chia, không thể mở regex)
    if ((ch === '+' && tiep === '+') || (ch === '-' && tiep === '-')) {
      choPhepRegex = false;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(ch + tiep);
      i += 2;
      continue;
    }
    // Toán tử spread ... hoặc dấu chấm truy cập thuộc tính .
    if (ch === '.') {
      if (tiep === '.' && s[i + 2] === '.') {
        choPhepRegex = true;
        truocLaDauCham = false;
        tuKhoaVuaDoc = '';
        giuDuoi('...');
        i += 3;
        continue;
      }
      if (tiep && tiep >= '0' && tiep <= '9') {
        let j = i + 1;
        while (j < n && /[0-9eE_+-]/.test(s[j])) {
          if ((s[j] === '+' || s[j] === '-') && s[j - 1] !== 'e' && s[j - 1] !== 'E') break;
          j += 1;
        }
        choPhepRegex = false;
        truocLaDauCham = false;
        tuKhoaVuaDoc = '';
        giuDuoi(s.slice(i, j));
        i = j;
        continue;
      }
      choPhepRegex = false;
      truocLaDauCham = true;
      tuKhoaVuaDoc = '';
      giuDuoi('.');
      i += 1;
      continue;
    }
    // Số (thập phân, hex, nhị phân, bát phân, BigInt)
    if (ch >= '0' && ch <= '9') {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxXoObBn_eE+-]/.test(s[j])) {
        if ((s[j] === '+' || s[j] === '-') && s[j - 1] !== 'e' && s[j - 1] !== 'E') break;
        j += 1;
      }
      choPhepRegex = false;
      truocLaDauCham = false;
      tuKhoaVuaDoc = '';
      giuDuoi(s.slice(i, j));
      i = j;
      continue;
    }
    // Định danh / từ khóa (gồm ký tự Unicode tiếng Việt)
    if (/[A-Za-z_$]/.test(ch) || ch.charCodeAt(0) >= 0x80) {
      let j = i + 1;
      while (j < n && (/[A-Za-z0-9_$]/.test(s[j]) || s.charCodeAt(j) >= 0x80)) j += 1;
      const tu = s.slice(i, j);
      choPhepRegex = !truocLaDauCham && TU_KHOA_TRUOC_REGEX.has(tu);
      tuKhoaVuaDoc = truocLaDauCham ? '' : tu;
      truocLaDauCham = false;
      giuDuoi(tu);
      i = j;
      continue;
    }
    // Các dấu câu / toán tử còn lại (gồm phép chia / khi choPhepRegex === false)
    choPhepRegex = DAU_CAU_TRUOC_REGEX.has(ch);
    truocLaDauCham = false;
    tuKhoaVuaDoc = '';
    giuDuoi(ch);
    i += 1;
  }
  return ketQua;
}

/** Quét danh sách [{ tep, maNguon }] và kiểm quan hệ tập con (thucTe ⊆ choPhep) cho 3 mô-đun chú giải thô. */
function kiemCongChanChuGiaiTho(danhSachTep, choPhep = CHO_PHEP_CHU_GIAI_THO) {
  const thucTe = {
    'chu-giai-goc': [],
    'gir-notes': [],
    'explanatory-notes-index': [],
  };
  for (const { tep, maNguon } of danhSachTep) {
    const thayTrongTep = new Set();
    for (const spec of trichDuongDanNap(maNguon)) {
      const m = RE_MUC_TIEU_CHU_GIAI.exec(spec.trim());
      if (m) thayTrongTep.add(m[1]);
    }
    for (const muc of thayTrongTep) {
      thucTe[muc].push(tep);
    }
  }
  const viPham = {};
  for (const muc of Object.keys(thucTe)) {
    thucTe[muc].sort();
    const tapChoPhep = choPhep[muc] || new Set();
    viPham[muc] = thucTe[muc].filter((tep) => !tapChoPhep.has(tep));
  }
  const dat = Object.values(viPham).every((ds) => ds.length === 0);
  return { dat, thucTe, viPham };
}

const dsTepSanPham = [...lietKeTepMa('api'), ...lietKeTepMa('lib')].map((tep) => ({
  tep,
  maNguon: fs.readFileSync(path.join(ROOT, tep), 'utf8'),
}));
const kqCongChan = kiemCongChanChuGiaiTho(dsTepSanPham);

kiem(
  `#3228: 0 tệp trong api/ và lib/ nạp explanatory-notes-index (khoá cứng 0)`,
  kqCongChan.thucTe['explanatory-notes-index'].length === 0 && kqCongChan.viPham['explanatory-notes-index'].length === 0,
  kqCongChan.thucTe['explanatory-notes-index'].join(', '),
);
kiem(
  `#3228: chu-giai-goc chỉ nạp trong danh sách cho phép giảm dần (${kqCongChan.thucTe['chu-giai-goc'].length}/${CHO_PHEP_CHU_GIAI_GOC.size} tệp)`,
  kqCongChan.viPham['chu-giai-goc'].length === 0 && kqCongChan.thucTe['chu-giai-goc'].length <= CHO_PHEP_CHU_GIAI_GOC.size,
  `tệp mới ngoài danh sách: ${kqCongChan.viPham['chu-giai-goc'].join(', ')}`,
);
kiem(
  `#3228: gir-notes chỉ nạp trong danh sách cho phép giảm dần (${kqCongChan.thucTe['gir-notes'].length}/${CHO_PHEP_GIR_NOTES.size} tệp)`,
  kqCongChan.viPham['gir-notes'].length === 0 && kqCongChan.thucTe['gir-notes'].length <= CHO_PHEP_GIR_NOTES.size,
  `tệp mới ngoài danh sách: ${kqCongChan.viPham['gir-notes'].join(', ')}`,
);

// Ca kiểm ngược (unit test) trên hàm quét: bắt đỏ ngay khi có tệp mới, không báo giả comment/chuỗi, xanh khi giảm dần.
const kqGiaCgg = kiemCongChanChuGiaiTho([
  { tep: 'lib/foo-moi.js', maNguon: "const cg = require('./chu-giai-goc');\n" },
]);
kiem(
  'CA NGƯỢC #3228: tệp giả lib/foo-moi.js require("./chu-giai-goc") bị bắt ĐỎ ngay',
  !kqGiaCgg.dat && kqGiaCgg.viPham['chu-giai-goc'].includes('lib/foo-moi.js'),
  JSON.stringify(kqGiaCgg.viPham),
);

const kqGiaGir = kiemCongChanChuGiaiTho([
  { tep: 'lib/foo-moi.js', maNguon: "const gn = require('./gir-notes');\n" },
  { tep: 'lib/bar-moi.mjs', maNguon: "import { buildNoteChain } from './gir-notes.js';\n" },
]);
kiem(
  'CA NGƯỢC #3228: tệp giả require/import gir-notes bị bắt ĐỎ ngay',
  !kqGiaGir.dat
    && kqGiaGir.viPham['gir-notes'].includes('lib/foo-moi.js')
    && kqGiaGir.viPham['gir-notes'].includes('lib/bar-moi.mjs'),
  JSON.stringify(kqGiaGir.viPham),
);

const kqGiaEn = kiemCongChanChuGiaiTho([
  { tep: 'lib/foo-moi.js', maNguon: "const en = require('./explanatory-notes-index');\n" },
  { tep: 'api/moi.js', maNguon: "const p = import('../lib/explanatory-notes-index.js');\n" },
]);
kiem(
  'CA NGƯỢC #3228: tệp giả require/import explanatory-notes-index bị bắt ĐỎ ngay',
  !kqGiaEn.dat
    && kqGiaEn.viPham['explanatory-notes-index'].includes('lib/foo-moi.js')
    && kqGiaEn.viPham['explanatory-notes-index'].includes('api/moi.js'),
  JSON.stringify(kqGiaEn.viPham),
);

const kqComment = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-comment.js',
    maNguon: [
      "// không gọi require('./chu-giai-goc')",
      "/* không dùng require('./gir-notes') hay import x from './explanatory-notes-index' */",
      "const ghiChu = \"require('./chu-giai-goc') và import x from './gir-notes'\";",
      'module.exports = ghiChu;',
    ].join('\n'),
  },
]);
kiem(
  'CA NGƯỢC #3228: comment //, block /* */ và chuỗi mô tả nhắc require("./chu-giai-goc") KHÔNG báo giả',
  kqComment.dat
    && kqComment.thucTe['chu-giai-goc'].length === 0
    && kqComment.thucTe['gir-notes'].length === 0
    && kqComment.thucTe['explanatory-notes-index'].length === 0,
  JSON.stringify(kqComment.thucTe),
);

const kqGiamDan = kiemCongChanChuGiaiTho(
  dsTepSanPham.filter((x) => x.tep !== 'lib/evidence-pack.js'),
);
kiem(
  'CA GIẢM DẦN #3228: gỡ bớt 1 tệp khỏi tập hiện hành (lib/evidence-pack.js) cổng vẫn XANH',
  kqGiamDan.dat
    && kqGiamDan.thucTe['chu-giai-goc'].length === kqCongChan.thucTe['chu-giai-goc'].length - 1,
  JSON.stringify(kqGiamDan.viPham),
);

// Ca kiểm ngược regex literal, phép chia và template lồng nhau (không bỏ lọt, không báo giả).
const kqRegexQuote = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-regex-quote.js',
    maNguon: "const strip = (s) => s.replace(/[\"'…]/g, '');\nconst cg = require('./chu-giai-goc');\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: require("./chu-giai-goc") sau regex chứa dấu nháy /["\'…]/g bị bắt ĐỎ ngay',
  !kqRegexQuote.dat && kqRegexQuote.viPham['chu-giai-goc'].includes('lib/foo-regex-quote.js'),
  JSON.stringify(kqRegexQuote.viPham),
);

const kqRegexSlashStar = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-regex-slash-star.js',
    maNguon: "const re = /[/*]/;\nconst cg = require('./chu-giai-goc');\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: require("./chu-giai-goc") sau regex /[/*]/ bị bắt ĐỎ ngay',
  !kqRegexSlashStar.dat && kqRegexSlashStar.viPham['chu-giai-goc'].includes('lib/foo-regex-slash-star.js'),
  JSON.stringify(kqRegexSlashStar.viPham),
);

const kqRegexKhongBaoGia = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-regex-sach.js',
    maNguon: "const re = /'/;\nconst msg = 'không được dùng require(\"./chu-giai-goc\") ở đây';\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: chuỗi nhắc require("./chu-giai-goc") sau regex /\'/ KHÔNG báo giả',
  kqRegexKhongBaoGia.dat && kqRegexKhongBaoGia.thucTe['chu-giai-goc'].length === 0,
  JSON.stringify(kqRegexKhongBaoGia.thucTe),
);

const kqPhepChia = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-phep-chia.js',
    maNguon: "const a = 10 / 2; const b = 'x' / 3; const c = a++ / 2; if (a > 0) /[\"']/.test('z');\nconst s = `${`inner ${/[\"']/.test('q')}`}`;\nconst cg = require('./chu-giai-goc');\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: require("./chu-giai-goc") sau phép chia, x++ / 2, if (...) /.../ và template lồng nhau bị bắt ĐỎ ngay',
  !kqPhepChia.dat && kqPhepChia.viPham['chu-giai-goc'].includes('lib/foo-phep-chia.js'),
  JSON.stringify(kqPhepChia.viPham),
);

const kqSpreadRequire = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-spread.js',
    maNguon: "module.exports = { ...require('./chu-giai-goc') };\n",
  },
]);
const kqObjRequire = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-obj-require.js',
    maNguon: "const x = obj.require('./chu-giai-goc');\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: spread ...require("./chu-giai-goc") bị bắt ĐỎ, còn obj.require("./chu-giai-goc") vẫn XANH',
  !kqSpreadRequire.dat
    && kqSpreadRequire.viPham['chu-giai-goc'].includes('lib/foo-spread.js')
    && kqObjRequire.dat
    && kqObjRequire.thucTe['chu-giai-goc'].length === 0,
  JSON.stringify({ spread: kqSpreadRequire.viPham, obj: kqObjRequire.thucTe }),
);

const kqExportDefaultRegex = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-default-regex.mjs',
    maNguon: "export default /'/;\nconst cg = require('./chu-giai-goc');\n",
  },
]);
const kqObjDefaultDiv = kiemCongChanChuGiaiTho([
  {
    tep: 'lib/foo-obj-default-div.js',
    maNguon: "const x = obj.default / 2;\nconst msg = \"không dùng require('./chu-giai-goc')\";\n",
  },
]);
kiem(
  'CA NGƯỢC #3228: export default /\'/ sau đó require("./chu-giai-goc") bị bắt ĐỎ, còn obj.default / 2 không lệch pha',
  !kqExportDefaultRegex.dat
    && kqExportDefaultRegex.viPham['chu-giai-goc'].includes('lib/foo-default-regex.mjs')
    && kqObjDefaultDiv.dat
    && kqObjDefaultDiv.thucTe['chu-giai-goc'].length === 0,
  JSON.stringify({ expDef: kqExportDefaultRegex.viPham, objDef: kqObjDefaultDiv.thucTe }),
);

const tepBoLotProbe = dsTepSanPham.filter(({ maNguon }) => {
  const ds = trichDuongDanNap(`${maNguon}\nconst __probe = require('./chu-giai-goc');\n`);
  return !ds.includes('./chu-giai-goc');
});
kiem(
  `CA NGƯỢC #3228: nối thử require("./chu-giai-goc") vào cuối toàn bộ ${dsTepSanPham.length}/${dsTepSanPham.length} tệp api/+lib/ bắt đủ ${dsTepSanPham.length}/${dsTepSanPham.length} (0 bỏ lọt)`,
  dsTepSanPham.length > 0 && tepBoLotProbe.length === 0,
  `bỏ lọt ${tepBoLotProbe.length} tệp: ${tepBoLotProbe.map((x) => x.tep).join(', ')}`,
);

// ── #3355 Phần A: Rút danh sách "Nhóm này bao gồm" nguyên văn kèm nguon từ data/luat-goc/nhom.jsonl ────
{
  const bg8310 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('8310') : null;
  kiem(
    '#3355 danhSachBaoGomNhom("8310") trả đủ 5 mục danh sách nguyên văn (có nhom:8310:ct:4 biển cấm tới ct:8, không lẫn ct:11..14 loại trừ)',
    Array.isArray(bg8310)
      && bg8310.length === 5
      && bg8310.some((x) => x.nguon === 'nhom:8310:ct:4' && /biển cấm/.test(x.trich))
      && bg8310.every((x) => !/^nhom:8310:ct:1[1-4]$/.test(x.nguon)),
    JSON.stringify(bg8310?.map((x) => x.nguon)),
  );
  const bg3301 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('3301') : null;
  kiem(
    '#3355 ca ngược danhSachBaoGomNhom("3301") không nhận nhầm câu thành phần hoá học ("Chúng chủ yếu bao gồm các thành phần...")',
    Array.isArray(bg3301) && bg3301.length === 0,
    JSON.stringify(bg3301?.map((x) => x.nguon)),
  );
  const bg6701 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('6701') : [];
  const bg8466 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('8466') : [];
  const bg0306 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('0306') : [];
  kiem(
    '#3355 danhSachBaoGomNhom giữ vế bao gồm chính: 6701 (Do đó, nhóm bao gồm), 8466 (Loại trừ ..., nhóm này bao gồm), 0306 (Nhóm này gồm:)',
    Array.isArray(bg6701) && bg6701.length > 0 && bg6701.every((x) => tapNutIdHopLe.has(x.nguon))
      && bg8466.some((x) => x.nguon === 'nhom:8466:ct:2')
      && bg0306.some((x) => x.nguon === 'nhom:0306:ct:2'),
    JSON.stringify({ n6701: bg6701.length, n8466: bg8466.length, n0306: bg0306.length }),
  );
  const bg98 = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom('9801') : null;
  kiem('#3355 ca ngược danhSachBaoGomNhom("9801") trả mảng rỗng', Array.isArray(bg98) && bg98.length === 0, JSON.stringify(bg98));

  const bg4301 = danhSachBaoGomNhom('4301');
  const bg8487 = danhSachBaoGomNhom('8487');
  const bg8548 = danhSachBaoGomNhom('8548');
  const bg9033 = danhSachBaoGomNhom('9033');
  const bg9114 = danhSachBaoGomNhom('9114');
  const bg8421 = danhSachBaoGomNhom('8421');
  const bg8424 = danhSachBaoGomNhom('8424');
  kiem(
    '#3355 ca ngược chuỗi ", trừ: / ngoại trừ:" không lọt danh sách loại trừ thành baoGom (4301, 8487, 8548, 9033 rỗng; 9114 bỏ ct:2..6; 8421 bỏ tiêu đề con ct:59; 8424 bỏ ct:28..30)',
    bg4301.length === 0 && bg8487.length === 0 && bg8548.length === 0 && bg9033.length === 0
      && bg9114.length > 0 && bg9114.every((x) => !/^nhom:9114:ct:[2-6]$/.test(x.nguon))
      && bg8421.every((x) => x.nguon !== 'nhom:8421:ct:59')
      && bg8424.every((x) => !/^nhom:8424:ct:(28|29|30)$/.test(x.nguon)),
    JSON.stringify({ n4301: bg4301.length, n8487: bg8487.length, n8548: bg8548.length, n9033: bg9033.length, n9114First: bg9114[0]?.nguon }),
  );

  const nutCamLot = new Set([
    'nhom:9505:ct:8', 'nhom:2901:ct:35', 'nhom:2830:ct:24', 'nhom:2842:ct:39',
    'nhom:3811:ct:18', 'nhom:8536:ct:29', 'nhom:3210:ct:15', 'nhom:8474:ct:18',
    'nhom:8716:ct:66', 'nhom:8805:ct:19',
  ]);
  const nutDuocGiu = new Set(['nhom:0510:ct:7', 'nhom:1302:ct:22', 'nhom:3824:ct:53']);
  let soNhomCoBg = 0;
  let saiNguonBg = 0;
  let saiTrichBg = 0;
  let loaiTruLotBg = 0;
  const lotCam = [];
  const thayGiu = new Set();
  const reLotNoSo = /(?:(?:nhóm|phần)\s+này(?:\s+(?:tuy\s+nhiên|nhưng|cũng|còn))*\s*(?:loại\s+trừ|không\s+(?:bao\s+)?gồm)|(?:được|bị)\s+loại\s+trừ|không\s+(?:thuộc|nằm\s+trong)\s+nhóm\s+này)(?=$|[\s.,;:!?()[\]"'…\-–—\/])/iu;
  for (const h4 of dsNhom) {
    const items = typeof danhSachBaoGomNhom === 'function' ? danhSachBaoGomNhom(h4) : [];
    if (items.length > 0) soNhomCoBg += 1;
    for (const it of items) {
      if (!tapNutIdHopLe.has(it.nguon)) saiNguonBg += 1;
      if (!tapKhoGocHopLe.has(chuanText(it.trich))) saiTrichBg += 1;
      if (nutCamLot.has(it.nguon)) lotCam.push(it.nguon);
      if (nutDuocGiu.has(it.nguon)) thayGiu.add(it.nguon);
      if ((!it.so && reLotNoSo.test(it.trich || ''))
        || /^(?:\([a-z0-9]+\)\s*)?(?:không\s+(?:bao\s+)?gồm|loại\s+trừ|ngoại\s+trừ|trừ\s+những|nhưng\s+không)/iu.test(it.trich || '')) {
        loaiTruLotBg += 1;
      }
    }
  }
  kiem(
    `#3355 quét toàn bộ ${dsNhom.length} nhóm: ${soNhomCoBg} nhóm có baoGom, 0 sai nguon, 0 trich ngoài kho gốc, 0 lọt loại trừ (${lotCam.length} ca cấm), giữ đủ 3 mục có ngoặc/vế sau`,
    soNhomCoBg >= 500 && saiNguonBg === 0 && saiTrichBg === 0 && loaiTruLotBg === 0 && lotCam.length === 0 && thayGiu.size === nutDuocGiu.size,
    JSON.stringify({ soNhomCoBg, saiNguonBg, saiTrichBg, loaiTruLotBg, lotCam, giuSize: thayGiu.size }),
  );
}

if (process.argv.includes('--thong-ke')) {
  console.log('\n=== THỐNG KÊ M-21 ===');
  console.log(JSON.stringify({
    soNhomQuet: dsNhom.length,
    tongLuotNutLuat: tongNutLuatQuet,
    nutCoCha: tongCoCha,
    nutCoDan: tongCoDan,
    loiNgoaiKho,
    size8481Bytes: size8481,
    getNotesCoverage: covGlobal,
    congChanChuGiaiTho: kqCongChan.thucTe,
  }, null, 2));
}

xong();
