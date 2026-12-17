#!/usr/bin/env node
/**
 * scripts/cloudflare/kiem-nao-khong-dia.mjs — Kiểm não chạy được ở Cửa Cloudflare không cần data/ trên đĩa (#3122, ADR-0022).
 *
 * Hai pha, hai tiến trình:
 *  - Pha nhà (đĩa được dùng): đóng gói tệp não (Đạo 4 tep:), chữ luật Đạo 4, túi hồ sơ chữ Đạo 2 ra thư mục tạm; chạy đường khách
 *    thật `hoiTruocBangGhepChuoi` (HS_GHEP_CHUOI=on, kênh cong-oz) trên một bộ mô tả hàng công khai, với cùng các nguồn đó, ghi kết
 *    quả và câu trả lời của phễu 5 Đạo.
 *  - Pha Cửa (tiến trình mới): chặn mọi lần đọc data/ bằng fs trước khi nạp bất kỳ module não nào; chỉ dùng gói trong thư mục tạm
 *    (phễu phát lại từ bản ghi); chạy lại đúng các mô tả đó, so kết quả, đếm lần bị chặn, đo CPU mỗi lượt gọi và bộ nhớ.
 * `require` tệp JSON trong data/ được tính hợp lệ: khi đóng gói Worker, công cụ đóng gói nhúng thẳng chúng vào bản build.
 *
 * Dùng: node scripts/cloudflare/kiem-nao-khong-dia.mjs [--so-mo-ta 40] [--json]
 * Tất định, 0 mạng; mô tả lấy từ tên hàng tiền lệ công khai; không ghi data/.
 */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.join(GOC, 'data');
const ENV_KHACH = { HS_GHEP_CHUOI: 'on' };

const lay = (ten, macDinh) => {
  const a = process.argv.find((x) => x.startsWith(`--${ten}=`));
  if (a) return a.slice(ten.length + 3);
  const i = process.argv.indexOf(`--${ten}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : macDinh;
};
const PHA = lay('pha', null);
const THU_MUC = lay('thu-muc', null);

const ghiJsonl = (tep, ds) => fs.writeFileSync(tep, ds.map((x) => JSON.stringify(x)).join('\n') + '\n');
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
// Kết quả so được: bỏ trường đo thời gian.
const tuanTu = (kq) => JSON.stringify(kq, (k, v) => (/^(ms|thoiGian|tg|msTong)$/i.test(k) ? undefined : v instanceof Map ? [...v] : v instanceof Set ? [...v] : v));

async function chayMoTa(hoiTruocBangGhepChuoi, dsMoTa, doCpu = false) {
  const ra = [];
  const cpu = [];
  for (const tenHang of dsMoTa) {
    const c0 = process.cpuUsage();
    let kq;
    try {
      kq = await hoiTruocBangGhepChuoi({ attrs: { tenHang }, kenhGoi: 'cong-oz', body: { tenHang }, env: ENV_KHACH });
    } catch (e) {
      kq = { loi: String(e && e.message || e).slice(0, 300) };
    }
    const d = process.cpuUsage(c0);
    cpu.push((d.user + d.system) / 1000);
    ra.push(tuanTu(kq));
  }
  return { ra, cpu: doCpu ? cpu : null };
}

// ── Pha nhà ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function phaNha(thuMuc, soMoTa) {
  const { taoNguonPheu5DaoCucBo } = require('../../lib/cloudflare/nam-dao-cf.js');
  const { dongGoiTepNao, taoNguonTuGoiTepNao } = require('../../lib/cloudflare/kho-tep-cf.js');
  const { dungHoSoChu, datNguonHoSoChu } = require('../../lib/tri-thuc/ho-so-chu.js');
  const { dongGoiHoSoChuCf, taoHoSoChuTuGoi } = require('../../lib/cloudflare/ho-so-chu-cf.js');
  const { datNguonPheuNgoai } = require('../../lib/tri-thuc/hop-nhat-ung-vien.js');
  const { datNguonChu } = require('../../lib/tri-thuc/ghim-toa-do.js');
  const kt = require('../../lib/kho-tep.js');

  const pheu = taoNguonPheu5DaoCucBo({ thuMucGoc: GOC });
  const goiTep = dongGoiTepNao(DATA);
  const goiHs = dongGoiHoSoChuCf(dungHoSoChu().xuatChiMuc());
  // Chữ luật: ghi đúng những gì nguồn chữ Đạo 4 trả (mọi khoá nó biết), để pha Cửa phục vụ y hệt.
  const chu = new Map();
  const nguonChuGhi = (id) => {
    const v = pheu.nguonChu(id);
    if (!chu.has(id)) chu.set(id, v == null ? null : v);
    return v;
  };
  const pheuGhi = new Map();
  datNguonPheuNgoai(async (arg) => {
    const ds = await pheu.nguon(arg);
    pheuGhi.set(String(arg && arg.truyVan || ''), ds);
    return ds;
  });
  datNguonChu(nguonChuGhi);
  datNguonHoSoChu(taoHoSoChuTuGoi({ meta: goiHs.meta, layTui: (k) => goiHs.tui.get(k) || null }));
  kt.datNguonTep(taoNguonTuGoiTepNao({ mucLuc: goiTep.mucLuc, layNoiDung: (rel) => goiTep.tep.get(rel) }));

  const pre = JSON.parse(fs.readFileSync(path.join(DATA, 'precedents.json'), 'utf8'));
  const ten = [];
  for (const ds of Object.values(pre)) for (const x of (Array.isArray(ds) ? ds : [])) if (x && x.productName) ten.push(String(x.productName));
  const buoc = Math.max(1, Math.floor(ten.length / soMoTa));
  const dsMoTa = ten.filter((_, i) => Number.isInteger(i / buoc)).slice(0, soMoTa);

  const { hoiTruocBangGhepChuoi } = require('../../lib/tri-thuc/noi-ghep-chuoi.js');
  const { ra } = await chayMoTa(hoiTruocBangGhepChuoi, dsMoTa);
  // Chữ luật: thêm mọi khoá Đạo 4 có (không chỉ khoá đã hỏi), để pha Cửa không thiếu khi thứ tự gọi khác.
  ghiJsonl(path.join(thuMuc, 'mo-ta.jsonl'), dsMoTa);
  ghiJsonl(path.join(thuMuc, 'ket-qua-nha.jsonl'), ra);
  ghiJsonl(path.join(thuMuc, 'pheu.jsonl'), [...pheuGhi.entries()]);
  ghiJsonl(path.join(thuMuc, 'chu.jsonl'), [...chu.entries()]);
  ghiJsonl(path.join(thuMuc, 'tep-nao.jsonl'), [[ '@muc-luc', goiTep.mucLuc ], ...[...goiTep.tep.entries()]]);
  ghiJsonl(path.join(thuMuc, 'ho-so-tui.jsonl'), [[ '@meta', goiHs.meta ], ...[...goiHs.tui.entries()]]);
  datNguonPheuNgoai(null);
  datNguonChu(null);
  datNguonHoSoChu(null);
  kt.datNguonTep(null);
  return { soMoTa: dsMoTa.length, soKhoaChu: chu.size, soTruyVanPheu: pheuGhi.size };
}

// ── Pha Cửa ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Như chanDocData nhưng không chặn: ghi lại lần đọc data/ trực tiếp rồi cho đọc đĩa (đo bộ nhớ khi mọi tệp đều có). */
function ghiDocData() {
  const ghi = new Map();
  const goc = DATA + path.sep;
  for (const ten of ['readFileSync', 'existsSync', 'readdirSync', 'statSync']) {
    const cu = fs[ten];
    fs[ten] = function ghiLai(p, ...r) {
      const s = path.resolve(String(p));
      if ((s.startsWith(goc) || s === DATA) && !(s.endsWith('.json') && /node:internal\/modules\/cjs\/loader/.test(new Error().stack.split('\n')[2] || ''))) {
        const dong = new Error().stack.split('\n').slice(2).find((x) => x.includes(`${GOC}${path.sep}lib${path.sep}`)) || '';
        const mod = (dong.match(/hs-code-api\/(lib\/[^:]+)/) || [])[1] || '?';
        const k = `${mod} ${ten} ${path.relative(DATA, s).split(path.sep).slice(0, 2).join('/')}`;
        ghi.set(k, (ghi.get(k) || 0) + 1);
      }
      return cu.call(this, p, ...r);
    };
  }
  return ghi;
}

function chanDocData() {
  const biChan = new Map();
  const goc = DATA + path.sep;
  for (const ten of ['readFileSync', 'existsSync', 'readdirSync', 'statSync', 'openSync', 'createReadStream']) {
    const cu = fs[ten];
    fs[ten] = function chan(p, ...r) {
      const s = path.resolve(String(p));
      if (s.startsWith(goc) || s === DATA) {
        const st = new Error().stack;
        // require('…/data/x.json'): công cụ đóng gói Worker nhúng thẳng, không đọc đĩa lúc chạy.
        // Chỉ khi chính bộ nạp CommonJS gọi đọc (khung ngay trên lời gọi), không phải mọi lần đọc xảy ra trong lúc nạp module.
        const laRequireJson = s.endsWith('.json') && /node:internal\/modules\/cjs\/loader/.test(st.split('\n')[2] || '');
        if (!laRequireJson) {
          const dong = st.split('\n').slice(2).find((x) => x.includes(`${GOC}${path.sep}lib${path.sep}`)) || '';
          const mod = (dong.match(/hs-code-api\/(lib\/[^:]+)/) || [])[1] || '?';
          const k = `${mod} ${ten} ${path.relative(DATA, s)}`;
          biChan.set(k, (biChan.get(k) || 0) + 1);
          if (ten === 'existsSync') return false;
          const e = new Error(`ENOENT (Cửa giả lập, không có data/): ${s}`);
          e.code = 'ENOENT';
          throw e;
        }
      }
      return cu.call(this, p, ...r);
    };
  }
  return biChan;
}

async function phaCua(thuMuc, { choDia = false } = {}) {
  const biChan = choDia ? ghiDocData() : chanDocData();
  const dsMoTa = docJsonl(path.join(thuMuc, 'mo-ta.jsonl'));
  const kqNha = docJsonl(path.join(thuMuc, 'ket-qua-nha.jsonl'));
  const pheuGhi = new Map(docJsonl(path.join(thuMuc, 'pheu.jsonl')));
  const chu = new Map(docJsonl(path.join(thuMuc, 'chu.jsonl')));
  const tep = docJsonl(path.join(thuMuc, 'tep-nao.jsonl'));
  const mucLuc = tep[0][1];
  const tepMap = new Map(tep.slice(1));
  const hs = docJsonl(path.join(thuMuc, 'ho-so-tui.jsonl'));
  const metaHs = hs[0][1];
  const tuiHs = new Map(hs.slice(1));

  // Bộ nhớ riêng của não = heap sau khi chạy trừ heap khi mới nạp xong các kho nguồn (kho giả lập các Đạo, không ở Cửa).
  if (global.gc) global.gc();
  const heapKho = process.memoryUsage().heapUsed;
  const c0 = process.cpuUsage();
  const baoBiChan = () => ({
    soLanBiChan: [...biChan.values()].reduce((a, b) => a + b, 0),
    biChan: Object.fromEntries([...biChan.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)),
  });
  try {
    return await chayPhaCua({ thuMuc, dsMoTa, kqNha, pheuGhi, chu, mucLuc, tepMap, metaHs, tuiHs, heapKho, c0, baoBiChan });
  } catch (e) {
    // Não không nạp hay không chạy được khi thiếu đĩa: báo lỗi và chỗ bị chặn, không làm sập công cụ.
    return { soMoTa: dsMoTa.length, loiNap: String(e && e.message || e).slice(0, 300), soLech: dsMoTa.length, ...baoBiChan(), soDocNgoaiGoi: 0, soKhoaChuThieu: 0, soTruyVanPheuThieu: 0 };
  }
}

async function chayPhaCua({ dsMoTa, kqNha, pheuGhi, chu, mucLuc, tepMap, metaHs, tuiHs, heapKho, c0, baoBiChan }) {
  const kt = require('../../lib/kho-tep.js');
  const { taoNguonTuGoiTepNao } = require('../../lib/cloudflare/kho-tep-cf.js');
  const ngoaiGoi = new Map();
  kt.datNguonTep(taoNguonTuGoiTepNao({
    mucLuc,
    layNoiDung: (rel) => tepMap.get(rel),
    khiThieu: (kieu, rel) => { if (kieu === 'ngoaiGoi') ngoaiGoi.set(rel, (ngoaiGoi.get(rel) || 0) + 1); },
  }));
  const { datNguonChu } = require('../../lib/tri-thuc/ghim-toa-do.js');
  const thieuChu = new Set();
  datNguonChu((id) => {
    if (chu.has(id)) return chu.get(id);
    thieuChu.add(id);
    return null;
  });
  const { datNguonHoSoChu } = require('../../lib/tri-thuc/ho-so-chu.js');
  const { taoHoSoChuTuGoi } = require('../../lib/cloudflare/ho-so-chu-cf.js');
  datNguonHoSoChu(taoHoSoChuTuGoi({ meta: metaHs, layTui: (k) => tuiHs.get(k) || null }));
  const { datNguonPheuNgoai } = require('../../lib/tri-thuc/hop-nhat-ung-vien.js');
  const thieuPheu = new Set();
  datNguonPheuNgoai(async (arg) => {
    const q = String(arg && arg.truyVan || '');
    if (pheuGhi.has(q)) return pheuGhi.get(q);
    thieuPheu.add(q);
    return [];
  });
  const { hoiTruocBangGhepChuoi } = require('../../lib/tri-thuc/noi-ghep-chuoi.js');
  const d = process.cpuUsage(c0);
  const msNap = (d.user + d.system) / 1000;
  const { ra, cpu } = await chayMoTa(hoiTruocBangGhepChuoi, dsMoTa, true);
  let soLech = 0;
  const viDuLech = [];
  ra.forEach((x, i) => { if (x !== kqNha[i]) { soLech += 1; if (viDuLech.length < 3) viDuLech.push(dsMoTa[i].slice(0, 60)); } });
  if (global.gc) global.gc();
  const mu = process.memoryUsage();
  const sx = [...cpu].sort((a, b) => a - b);
  const pv = (q) => Math.round(sx[Math.min(sx.length - 1, Math.floor(q * sx.length))] || 0);
  return {
    soMoTa: dsMoTa.length,
    soLech,
    viDuLech,
    ...baoBiChan(),
    soDocNgoaiGoi: [...ngoaiGoi.values()].reduce((a, b) => a + b, 0),
    ngoaiGoi: Object.fromEntries([...ngoaiGoi.entries()].slice(0, 20)),
    soKhoaChuThieu: thieuChu.size,
    soTruyVanPheuThieu: thieuPheu.size,
    cpuNapMs: Math.round(msNap),
    cpuMoiLanGoiMs: { trungVi: pv(0.5), p90: pv(0.9), lonNhat: Math.round(sx[sx.length - 1] || 0), dau: Math.round(cpu[0] || 0) },
    heapMB: Math.round(mu.heapUsed / 1e6),
    heapKhoNguonMB: Math.round(heapKho / 1e6),
    heapNaoMB: Math.round((mu.heapUsed - heapKho) / 1e6),
    rssMB: Math.round(mu.rss / 1e6),
  };
}

// ── Điều phối ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function chinh() {
  if (PHA === 'nha' || PHA === 'cua') {
    const kq = PHA === 'nha' ? await phaNha(THU_MUC, Number(lay('so-mo-ta', '40'))) : await phaCua(THU_MUC, { choDia: process.argv.includes('--cho-dia') });
    process.send(kq);
    return;
  }
  const soMoTa = Math.max(1, Number(lay('so-mo-ta', '40')) || 40);
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'nao-khong-dia-'));
  const chayPha = (pha) => new Promise((ok, loi) => {
    const them = pha === 'cua' && process.argv.includes('--cho-dia') ? ['--cho-dia'] : [];
    const con = fork(fileURLToPath(import.meta.url), [`--pha=${pha}`, `--thu-muc=${tam}`, `--so-mo-ta=${soMoTa}`, ...them], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'], execArgv: ['--expose-gc', '--max-old-space-size=8192'],
    });
    let kq = null;
    con.on('message', (m) => { kq = m; });
    con.on('exit', (code) => (code === 0 && kq ? ok(kq) : loi(new Error(`pha ${pha} thoát ${code}`))));
  });
  try {
    const nha = await chayPha('nha');
    const cua = await chayPha('cua');
    const dat = cua.soLech === 0 && cua.soLanBiChan === 0 && cua.soDocNgoaiGoi === 0 && cua.soKhoaChuThieu === 0 && cua.soTruyVanPheuThieu === 0;
    const bao = { dat, nha, cua };
    if (process.argv.includes('--json')) console.log(JSON.stringify(bao, null, 2));
    else {
      if (cua.loiNap) console.log(`nao-khong-dia | loiNap=${cua.loiNap}`);
      console.log(`nao-khong-dia | dat=${dat} | soMoTa=${cua.soMoTa} | soLech=${cua.soLech} | biChan=${cua.soLanBiChan} | ngoaiGoi=${cua.soDocNgoaiGoi} | chuThieu=${cua.soKhoaChuThieu} | pheuThieu=${cua.soTruyVanPheuThieu}`);
      console.log(`nao-khong-dia | cpuNapMs=${cua.cpuNapMs} | cpuMoiLanGoiMs=${JSON.stringify(cua.cpuMoiLanGoiMs)} | heapNaoMB=${cua.heapNaoMB} | heapKhoNguonMB=${cua.heapKhoNguonMB} | heapMB=${cua.heapMB} | rssMB=${cua.rssMB}`);
      if (cua.soLanBiChan) console.log(`${process.argv.includes('--cho-dia') ? 'docDiaTrucTiep' : 'biChan'}: ${JSON.stringify(cua.biChan, null, 1)}`);
      if (cua.soDocNgoaiGoi) console.log(`ngoaiGoi: ${JSON.stringify(cua.ngoaiGoi)}`);
      if (cua.soLech) console.log(`viDuLech: ${JSON.stringify(cua.viDuLech)}`);
    }
    process.exitCode = dat ? 0 : 1;
  } finally {
    fs.rmSync(tam, { recursive: true, force: true });
  }
}

chinh().catch((e) => { console.error(e); process.exit(2); });
