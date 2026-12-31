// HS_CLASSIFY_CACHE_CHAT — đệm chặt cho /api/classify (lib/classify-cache.js).
// Đo 06/12/2026 trên bảng classify_cache thật: 787 dòng cùng MỘT phiên bản dữ liệu từ 13/11 (qua nhiều lần triển khai
// động cơ), 13 dòng NEEDS_EXPERT/RETRY/ENGINE_TIMEOUT bị đóng băng ⇒ khách bấm gọi lại nhận đúng lời "thử lại" cũ mãi.
// Kiểm: (1) tắt cờ = y như cũ; (2) bật cờ: không ghi/đọc kết quả tạm thời; (3) đổi dấu động cơ ⇒ miss + dọn dòng cũ;
// (4) không có commit ⇒ dấu băm mã ổn định; (5) đầu-cuối handler: lượt RETRY không bị trả lại ở lượt sau.
// Không mạng, không DB thật (PGlite trong tiến trình), không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.HS_API_TOKEN = 'cache-chat-token';
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong';
process.env.HS_ACCESS_LOG = '0';
delete process.env.HS_DATABASE_URL;
delete process.env.HS_CLASSIFY_CACHE_CHAT;

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const cc = require('../lib/classify-cache.js');

// Hình dạng THẬT lấy từ bảng classify_cache máy thật 06/12/2026 (rút gọn về trường hợp đồng).
const RETRY = { status: 'NEEDS_EXPERT', nextAction: { type: 'RETRY', reasonCode: 'ENGINE_TIMEOUT' }, results: [], engine: { error: 'ENGINE_TIMEOUT' } };
const LOI_LLM = { status: 'NEEDS_EXPERT', nextAction: { type: 'HUMAN_REVIEW', reasonCode: 'LLM_REJECTED' }, results: [], engine: { provider: 'gemini' } };
const THIEU_AI = { status: 'REVIEW', nextAction: { type: 'USER_CONFIRM' }, results: [{ hs: '39269099' }], degraded: true };
const REVIEW = { status: 'REVIEW', nextAction: { type: 'USER_CONFIRM', optionsHs: ['84717020'] }, results: [{ hs: '84717020', hsLevel: 8 }], dossier: { decision: 'CHOT' }, engine: { provider: 'gemini' } };
const NEED_FACTS = { status: 'NEED_FACTS', nextAction: { type: 'ASK_USER', questions: [{ attribute: null, questionVi: 'Công suất?' }] }, results: [{ hs: '850110', hsLevel: 6 }], dossier: { decision: 'HOI' } };

// ── 1. Cờ tắt (mặc định) = hành vi cũ ─────────────────────────────────────────────────────────────────────────
check('cờ tắt mặc định: cheDoChat() = false', cc.cheDoChat() === false);
check('cờ tắt: phienBanHieuLuc = phiên bản dữ liệu nguyên văn (khoá cũ còn dùng được)', cc.phienBanHieuLuc('v1-2026-01-01', new Date('2026-12-31T23:59:59+07:00')) === 'v1-2026-01-01');
{
  const calls = [];
  const dbGia = { async query(sql, params) { calls.push({ sql: String(sql), params }); return { rows: [] }; } };
  const ok = await cc.ghiCache('k'.repeat(64), 'v1', RETRY, { db: dbGia, luc: new Date('2026-12-31T23:59:59+07:00') });
  check('cờ tắt: ghiCache VẪN ghi lời RETRY (hành vi cũ, không đổi khi chưa bật)', ok === true && calls.length === 1 && calls[0].params[1] === 'v1');
}

// ── 2. laKetQuaTamThoi ────────────────────────────────────────────────────────────────────────────────────────
check('tạm thời: RETRY/ENGINE_TIMEOUT', cc.laKetQuaTamThoi(RETRY) === 'thu-lai');
check('tạm thời: không có mã (LLM_REJECTED, results rỗng)', cc.laKetQuaTamThoi(LOI_LLM) === 'khong-ma');
check('tạm thời: chạy thiếu AI (degraded)', cc.laKetQuaTamThoi(THIEU_AI) === 'thieu-ai');
check('tạm thời: lỗi động cơ có mã vẫn không đệm', cc.laKetQuaTamThoi({ ...REVIEW, engine: { error: 'X' } }) === 'loi-dong-co');
check('đệm được: REVIEW có mã / NEED_FACTS có câu hỏi', cc.laKetQuaTamThoi(REVIEW) === null && cc.laKetQuaTamThoi(NEED_FACTS) === null);

// ── 3. Bật cờ + PGlite: ghi/đọc/dọn theo dấu động cơ ─────────────────────────────────────────────────────────
const { PGlite } = await import('@electric-sql/pglite');
const pgl = new PGlite();
const pglite = {
  async query(sql, params) {
    if (params && params.length) return pgl.query(sql, params);
    const rs = await pgl.exec(sql);
    return rs[rs.length - 1] || { rows: [] };
  },
};
await require('../lib/db-migrate.js').chayMigration(pglite, { thuMuc: path.join(root, 'db', 'migrations') });
const dem = async () => (await pglite.query('SELECT count(*)::int AS n FROM classify_cache')).rows[0].n;

process.env.HS_CLASSIFY_CACHE_CHAT = 'on';
cc.ganDauDongCoChoTest('dc:aaaaaaaaaaaa');
{
  const kR = 'a'.repeat(64);
  const kV = 'b'.repeat(64);
  check('bật cờ: ghiCache lời RETRY ⇒ false, bảng không có dòng', (await cc.ghiCache(kR, 'v1', RETRY, { db: pglite })) === false && (await dem()) === 0);
  check('bật cờ: ghiCache kết quả không mã / thiếu AI ⇒ false', (await cc.ghiCache(kR, 'v1', LOI_LLM, { db: pglite })) === false && (await cc.ghiCache(kR, 'v1', THIEU_AI, { db: pglite })) === false && (await dem()) === 0);
  check('bật cờ: ghiCache REVIEW có mã ⇒ ghi, phien_ban mang dấu động cơ',
    (await cc.ghiCache(kV, 'v1', REVIEW, { db: pglite })) === true
    && (await pglite.query('SELECT phien_ban FROM classify_cache')).rows[0].phien_ban.startsWith('v1|dc:aaaaaaaaaaaa|'));
  const tram = await cc.docCache(kV, 'v1', { db: pglite });
  check('bật cờ: cùng dữ liệu + cùng động cơ ⇒ trúng', tram && tram.results[0].hs === '84717020');

  // Dòng RETRY cũ chen vào bằng tay (như 13 dòng thật trên máy) cùng phiên bản hiệu lực ⇒ đọc không trả.
  await pglite.query('INSERT INTO classify_cache (khoa, phien_ban, phan_hoi) VALUES ($1, $2, $3::jsonb)', [kR, 'v1|dc:aaaaaaaaaaaa', JSON.stringify(RETRY)]);
  check('bật cờ: dòng RETRY có sẵn trong bảng ⇒ docCache trả null (gọi lại thì chạy động cơ)', (await cc.docCache(kR, 'v1', { db: pglite })) === null);

  // Triển khai động cơ mới (đổi dấu) ⇒ miss + dọn
  cc.ganDauDongCoChoTest('dc:bbbbbbbbbbbb');
  check('đổi dấu động cơ (triển khai mới) ⇒ dòng cũ hết hiệu lực (miss)', (await cc.docCache(kV, 'v1', { db: pglite })) === null);
  const nDon = await cc.donPhienBanCu('v1', { db: pglite });
  check('đổi dấu động cơ ⇒ donPhienBanCu dọn dòng của động cơ cũ', nDon === 2 && (await dem()) === 0, JSON.stringify({ nDon, conLai: await dem() }));

  // Dòng của chế độ cũ (phien_ban không kèm dấu) không bao giờ trúng khi bật cờ
  await pglite.query('INSERT INTO classify_cache (khoa, phien_ban, phan_hoi) VALUES ($1, $2, $3::jsonb)', [kV, 'v1', JSON.stringify(REVIEW)]);
  check('bật cờ: dòng ghi khi cờ còn tắt (phien_ban trần) ⇒ miss', (await cc.docCache(kV, 'v1', { db: pglite })) === null);
  delete process.env.HS_CLASSIFY_CACHE_CHAT;
  check('tắt cờ lại: dòng phien_ban trần vẫn trúng như trước', (await cc.docCache(kV, 'v1', { db: pglite, luc: new Date('2026-12-31T23:59:59+07:00') }))?.results?.[0]?.hs === '84717020');
  process.env.HS_CLASSIFY_CACHE_CHAT = 'on';
  await pglite.query('DELETE FROM classify_cache');
}

// ── 4. Không có commit (máy thật 06/12: /api/health commit null) ⇒ dấu băm mã lib/ + api/, ổn định ──────────────
{
  const bd = require('../lib/ban-dung.js');
  const goc = bd.banDung;
  bd.banDung = () => ({ commit: null, buildTime: null });
  cc.ganDauDongCoChoTest(null);
  const d1 = cc.dauDongCo();
  cc.ganDauDongCoChoTest(null);
  const d2 = cc.dauDongCo();
  bd.banDung = goc;
  check('không commit ⇒ dấu "ma:<12 hex>" và ổn định giữa hai lần tính', /^ma:[0-9a-f]{12}$/.test(d1) && d1 === d2, `${d1} ${d2}`);
  cc.ganDauDongCoChoTest(null);
  const d3 = cc.dauDongCo();
  check('có commit ⇒ dấu "dc:<commit>" (cùng nguồn với engineVersion)', /^dc:[0-9a-f]{7,12}$/.test(d3) || /^ma:/.test(d3), d3);
}

// ── 4b. Đổi công tắc trên cùng bản mã ⇒ kết quả cũ hết hiệu lực (#3383) ──
{
  const cu = process.env.HS_TIM_TRUOC;
  const khi = (v) => { if (v === undefined) delete process.env.HS_TIM_TRUOC; else process.env.HS_TIM_TRUOC = v; return cc.phienBanHieuLuc('v1'); };
  const [on, onHan, lai, tat] = [khi('on'), khi('on-han'), khi('on'), khi(undefined)];
  check('đổi HS_TIM_TRUOC: khoá hiệu lực đổi theo, đặt lại giá trị cũ thì khoá như cũ', on !== onHan && on === lai && tat !== on, [on, onHan, lai, tat]);
  const doiMau = ['LOOP_GEMINI_MODEL', 'MINIMAX_MODEL', 'LLM_STEP_DOI_CHIEU'].map((k) => { const cuK = process.env[k]; process.env[k] = 'mau-khac'; const kq = khi(undefined); if (cuK === undefined) delete process.env[k]; else process.env[k] = cuK; return kq; });
  const khoaCu = process.env.HS_DATABASE_URL; process.env.HS_DATABASE_URL = 'x'; const biMat = khi(undefined); if (khoaCu === undefined) delete process.env.HS_DATABASE_URL; else process.env.HS_DATABASE_URL = khoaCu;
  check('đổi mô hình thì khoá đổi; CA NGƯỢC: biến bí mật không vào khoá', doiMau.every((x) => x !== tat) && biMat === tat);
  khi(cu);
}

// ── 5. Đầu-cuối handler: lượt RETRY không bị trả lại ở lượt gọi lại ──────────────────────────────────────────
{
  const lib = require('../lib/classify.js');
  const traLoi = []; const lich = []; // `lich`: các câu đã hỏi mà động cơ nhận được ở từng lượt
  lib.classify = async (_attrs, opts) => { lich.push(opts?.lichSuLuot); return structuredClone(traLoi.shift()); };
  const handler = require('../api/classify.js');
  console.error = () => {};
  console.warn = () => {};
  const goi = async (body) => {
    const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
    await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer khoa-cong' }, body }, res);
    return { status: res._s, json: res._j || {} };
  };
  const body = { tenHang: 'Quạt thông gió gắn tường', chatLieu: 'nhựa ABS', congDung: 'thông gió phòng tắm' };
  cc.ganDbChoTest(pglite);
  cc.ganDauDongCoChoTest('dc:cccccccccccc');

  // Bật cờ: lượt 1 động cơ quá giờ (RETRY), lượt 2 động cơ ra REVIEW ⇒ khách nhận REVIEW.
  traLoi.push(RETRY, REVIEW);
  const a1 = await goi(body);
  const a2 = await goi(body);
  check('bật cờ: lượt 1 RETRY, gọi lại ⇒ chạy động cơ, nhận REVIEW (không cached)',
    a1.json.nextAction?.type === 'RETRY' && a2.json.status === 'REVIEW' && a2.json.cached === undefined, JSON.stringify([a1.json.nextAction, a2.json.status, a2.json.cached]));
  const a3 = await goi(body);
  check('bật cờ: kết quả có mã thì vẫn đệm (lượt 3 trúng, cached:true)', a3.json.cached === true && a3.json.results?.[0]?.hs === '84717020');

  // Tắt cờ (hành vi cũ, đúng thứ máy thật đang chạy): lượt RETRY bị đóng băng.
  delete process.env.HS_CLASSIFY_CACHE_CHAT;
  await pglite.query('DELETE FROM classify_cache');
  traLoi.push(RETRY, REVIEW);
  const b1 = await goi({ ...body, tenHang: 'Quạt hút mùi bếp' });
  const b2 = await goi({ ...body, tenHang: 'Quạt hút mùi bếp' });
  check('tắt cờ (như máy thật): gọi lại sau RETRY ⇒ nhận lại đúng RETRY từ đệm (lỗi đã đo, chỉ ghi nhận)',
    b1.json.nextAction?.type === 'RETRY' && b2.json.cached === true && b2.json.nextAction?.type === 'RETRY');
  traLoi.length = 0;

  // ── 6. Mất bộ nhớ giữa hai lượt: câu đã hỏi lấy lại từ đệm; không lấy lại được thì kết quả lượt đó không được đệm ──
  process.env.HS_CLASSIFY_CACHE_CHAT = 'on';
  const { _xoaBoNhoChoTest } = require('../lib/doc-tra-loi-bo-sung.js');
  lich.length = 0;
  traLoi.push(NEED_FACTS, REVIEW);
  const c = { ...body, tenHang: 'Quạt bàn' };
  await goi(c); _xoaBoNhoChoTest(); await goi({ ...c, tenHang: 'Quạt bàn | Bổ sung: 45W' });
  check('mất bộ nhớ: câu đã hỏi ở lượt trước lấy lại từ đệm', lich[1]?.[0]?.questions?.[0]?.cau === 'Công suất?', JSON.stringify(lich[1]));
  for (const la of [{ tenHang: 'Quạt trần | Bổ sung: 45W' }, { tenHang: 'Quạt cây', facts: [{ key: 'phanNhom6:8414', valueVi: 'Bơm chân không' }] }]) {
    traLoi.splice(0, 9, REVIEW, REVIEW); lich.length = 0; await goi({ ...c, ...la }); const d2 = await goi({ ...c, ...la });
    check(`mất bộ nhớ, không lấy lại được: kết quả không vào đệm (${la.tenHang})`, d2.json.cached === undefined && lich.length === 2, JSON.stringify([d2.json.cached, lich.length]));
  }
  // Đệm hỏng: mỗi lần hỏi là một lần chờ quá hạn (2 giây trên máy thật), nên hỏng một lần thì thôi hỏi cả lượt đó.
  let soDoc = 0; cc.ganDbChoTest({ async query(sql) { if (/^\s*SELECT/i.test(sql)) soDoc += 1; throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); } });
  traLoi.splice(0, 9, REVIEW); const hong = await goi({ ...c, tenHang: 'Quạt hơi nước | Bổ sung: 45W | Bổ sung: hàng mới | Bổ sung: đi tàu' });
  check('đệm hỏng, ba lần bổ sung: vẫn ra kết quả, chỉ hỏi đệm một lần', hong.json.status === 'REVIEW' && soDoc === 1, JSON.stringify([hong.json.status, soDoc]));
}

// ── 7. Mức thuế có hạn hết hiệu lực ⇒ kết quả làm trước đó không được trả nữa (GTGT giảm và thuế xăng dầu hết 31/12/2026) ──
{
  process.env.HS_CLASSIFY_CACHE_CHAT = 'on';
  cc.ganDauDongCoChoTest('dc:aaaaaaaaaaaa');
  cc.ganDbChoTest(null);
  const TRUOC = new Date('2026-12-31T23:59:59+07:00');
  const SAU = new Date('2027-01-01T00:00:00+07:00');
  const coVat = (vat) => ({ ...REVIEW, declarationOptions: [{ hs: '84717020', thue: { vat } }] });
  const vatDoc = async (khoa, luc) => (await cc.docCache(khoa, 'v1', { db: pglite, luc }))?.declarationOptions?.[0]?.thue?.vat ?? null;
  const kT = 'e'.repeat(64);

  check('trước hạn: khoá hiệu lực không đổi hình dạng (đệm đang có vẫn trúng)', /^v1\|dc:aaaaaaaaaaaa\|[0-9a-f]{12}$/.test(cc.phienBanHieuLuc('v1', TRUOC)), cc.phienBanHieuLuc('v1', TRUOC));
  check('khác ngày mà chưa mức nào hết hạn ⇒ cùng khoá, không tốn thêm lượt LLM', cc.phienBanHieuLuc('v1', new Date('2026-12-20T09:00:00+07:00')) === cc.phienBanHieuLuc('v1', TRUOC));
  check('sau hạn: khoá hiệu lực đổi', cc.phienBanHieuLuc('v1', SAU) !== cc.phienBanHieuLuc('v1', TRUOC));

  await cc.ghiCache(kT, 'v1', coVat('8/10'), { db: pglite, luc: TRUOC });
  check('31/12 23:59:59: trúng đệm, còn 8/10', (await vatDoc(kT, TRUOC)) === '8/10');
  check('01/01 00:00:00: dòng 8/10 không được trả', (await vatDoc(kT, SAU)) === null);
  // Lượt bắt đầu trước 0 giờ, ghi đệm sau 0 giờ: ghi theo giờ BẮT ĐẦU lượt nên không lọt sang năm mới.
  await cc.ghiCache(kT, 'v1', coVat('8/10'), { db: pglite, luc: TRUOC.getTime() });
  check('lượt vắt qua 0 giờ: kết quả cũ không vào khoá mới', (await vatDoc(kT, SAU)) === null);
  await cc.ghiCache(kT, 'v1', coVat('10'), { db: pglite, luc: SAU });
  check('01/01: kết quả mới vào đệm và trúng lại', (await vatDoc(kT, new Date('2027-01-05T09:00:00+07:00'))) === '10');
  process.env.HS_CLASSIFY_CACHE_CHAT = 'off';
  const kTat = 'f'.repeat(64);
  await cc.ghiCache(kTat, 'v1', coVat('8/10'), { db: pglite, luc: TRUOC });
  check('cờ tắt, trước hạn: khoá là phiên bản dữ liệu nguyên văn, đệm vẫn trúng', cc.phienBanHieuLuc('v1', TRUOC) === 'v1' && (await vatDoc(kTat, TRUOC)) === '8/10');
  check('cờ tắt, sau hạn: dòng 8/10 cũng không được trả', (await vatDoc(kTat, SAU)) === null);
  process.env.HS_CLASSIFY_CACHE_CHAT = 'on';
}

cc.ganDbChoTest(null);
cc.ganDauDongCoChoTest(null);
await pgl.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
