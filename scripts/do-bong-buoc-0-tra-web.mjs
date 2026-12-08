#!/usr/bin/env node
/**
 * scripts/do-bong-buoc-0-tra-web.mjs — Do bong Buoc 0 tra web SearXNG -> GLM (#1830).
 *
 * Hai che do minh bach theo Luat L7:
 *   --tai-hien (mac dinh): chay tren 24 ten hang co model (data/bench/buoc-0-tra-web-24.jsonl)
 *     qua dung duong ong that danhGiaDuBanChatB0KemTraWeb + xacMinhNhieu voi kho phan hoi HTML/JSON doi chung.
 *   --that: goi thang SearXNG nha (HS_TIM_KIEM_URL) + GLM (ZAI_SEARCH_KEY) tren .120 (che do shadow).
 *
 * Tuyet doi 0 ky tu phan tram ASCII trong bao cao.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const { danhGiaDuBanChatB0KemTraWeb } = require('../lib/tri-thuc/tra-web-buoc-0.js');

const coThat = process.argv.includes('--that');
const dsDong = fs
  .readFileSync(path.join(GOC, 'data/bench/buoc-0-tra-web-24.jsonl'), 'utf8')
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => JSON.parse(l));

const du2BanChat = (kq) =>
  Boolean((kq?.bonNetHinhDung?.chatLieu || kq?.bonNetHinhDung?.dangTonTaiKichThuoc) &&
    (kq?.bonNetHinhDung?.congDung || kq?.bonNetHinhDung?.cachLamViec));

const lookupCongKhai = (_h, _o, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }]);

let cuZaiKey;
if (!coThat) {
  cuZaiKey = process.env.ZAI_SEARCH_KEY;
  process.env.ZAI_SEARCH_KEY = 'bench-tai-hien-zai-key-0123456789';
}

const thongKe = {
  cheDoDo: coThat ? 'MAY_THAT_SEARXNG_GLM' : 'TAI_HIEN_24_MAU_CO_MODEL',
  tongSoCa: dsDong.length,
  daDu2BanChatTruocTraWeb: 0,
  tuDu2BanChatNhoTraWeb: 0,
  tuDuNhoSearxng: 0,
  tuDuNhoGlm: 0,
  soCaDungOSearxng: 0,
  soCaPhaiChoGlm: 0,
  vanPhaiHoiKhach: 0,
  webTraNetSaiBiChan: 0,
  webTraNetSaiLotQua: 0,
  thoiGianTungChangMs: {},
  chiTiet: [],
};

const dsThoiGian = [];
const phanVi = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.floor((p / 100) * (s.length - 1)));
  return s[idx];
};
const tomTatMs = (arr) => ({
  min: arr.length ? Math.min(...arr) : 0,
  trungVi: phanVi(arr, 50),
  p95: phanVi(arr, 95),
  max: arr.length ? Math.max(...arr) : 0,
});

try {
  for (const ca of dsDong) {
    const dauVao = {
      moTaKhach: ca.moTaKhach,
      thuongHieu: ca.thuongHieu || undefined,
      model: ca.model,
    };
    const kqTruoc = danhGiaDuBanChatB0(dauVao);
    const duTruoc = du2BanChat(kqTruoc);
    if (duTruoc) thongKe.daDu2BanChatTruocTraWeb += 1;

    let tuyChon;
    if (coThat) {
      tuyChon = { cheDo: 'on', hanMs: 2200 };
    } else {
      const bangTrang = {};
      if (ca.searxUrl && ca.pageHtml) bangTrang[ca.searxUrl] = ca.pageHtml;
      if (ca.glmUrl && ca.pageHtml) bangTrang[ca.glmUrl] = ca.pageHtml;
      tuyChon = {
        cheDo: 'on',
        deps: {
          timWeb: async () => (ca.searxUrl ? [{
            tieuDe: ca.searxTitle || ca.model,
            url: ca.searxUrl,
            doanTrich: ca.searxSnippet || '',
          }] : []),
          fetchImpl: async (u) => {
            const html = bangTrang[u];
            if (!html) return { ok: false, status: 404, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) };
            return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => Buffer.from(html, 'utf8') };
          },
          lookup: lookupCongKhai,
          goiZai: async () => ({
            content: [
              ...(ca.glmUrl ? [{ type: 'web_search_tool_result', content: [{ title: `${ca.thuongHieu} ${ca.model}`.trim(), url: ca.glmUrl }] }] : []),
              ...(ca.glmAnswer ? [{ type: 'text', text: ca.glmAnswer }] : []),
            ],
          }),
        },
      };
    }

    const kqSau = await danhGiaDuBanChatB0KemTraWeb(dauVao, tuyChon);
    const duSau = du2BanChat(kqSau);
    const netThem = Object.keys(kqSau.tinHieuWebB0?.netBoSungTuWeb || {});
    const kenhChot = netThem.map((k) => kqSau.tinHieuWebB0.netBoSungTuWeb[k].kenh);
    const tg = kqSau.tinHieuWebB0?.thoiGianTungChangMs || {
      searxngTimMs: 0,
      searxngXacMinhMs: 0,
      glmGoiMs: 0,
      glmXacMinhMs: 0,
      tongMs: 0,
      coVaoGlm: false,
    };
    dsThoiGian.push(tg);
    if (tg.coVaoGlm) thongKe.soCaPhaiChoGlm += 1;
    else if ((kqSau.tinHieuWebB0?.kenhDaDung || []).includes('searxng')) thongKe.soCaDungOSearxng += 1;

    if (!duTruoc && duSau) {
      thongKe.tuDu2BanChatNhoTraWeb += 1;
      if (kenhChot.includes('glm')) thongKe.tuDuNhoGlm += 1;
      else thongKe.tuDuNhoSearxng += 1;
    }
    if (kqSau.tranBacChoPhep < 8) {
      thongKe.vanPhaiHoiKhach += 1;
    }

    const laCaNetSai = String(ca.nhom || '').startsWith('web-tra-net-sai');
    const daBiChan = Boolean(kqSau.tinHieuWebB0?.netSaiBiChan || netThem.length === 0);
    if (laCaNetSai) {
      if (daBiChan && netThem.length === 0) thongKe.webTraNetSaiBiChan += 1;
      else thongKe.webTraNetSaiLotQua += 1;
    }

    thongKe.chiTiet.push({
      id: ca.id,
      nhom: ca.nhom,
      duTruoc,
      duSau,
      tranSau: kqSau.tranBacChoPhep,
      kenhDaDung: kqSau.tinHieuWebB0?.kenhDaDung || [],
      netThem,
      netSaiBiChan: Boolean(kqSau.tinHieuWebB0?.netSaiBiChan),
      thoiGianTungChangMs: tg,
    });
  }
  thongKe.thoiGianTungChangMs = {
    searxngTimMs: tomTatMs(dsThoiGian.map((x) => x.searxngTimMs)),
    searxngXacMinhMs: tomTatMs(dsThoiGian.map((x) => x.searxngXacMinhMs)),
    glmGoiMs: tomTatMs(dsThoiGian.filter((x) => x.coVaoGlm).map((x) => x.glmGoiMs)),
    glmXacMinhMs: tomTatMs(dsThoiGian.filter((x) => x.coVaoGlm).map((x) => x.glmXacMinhMs)),
    tongMs: tomTatMs(dsThoiGian.map((x) => x.tongMs)),
  };
} finally {
  if (!coThat) {
    if (cuZaiKey === undefined) delete process.env.ZAI_SEARCH_KEY;
    else process.env.ZAI_SEARCH_KEY = cuZaiKey;
  }
}

console.log(JSON.stringify(thongKe, null, 2));
if (thongKe.webTraNetSaiLotQua > 0) process.exit(1);
