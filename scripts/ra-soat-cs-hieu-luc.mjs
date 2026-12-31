// scripts/ra-soat-cs-hieu-luc.mjs — Bộ đo chính sách dẫn văn bản hết hiệu lực (P4, #3229).
// Quét tất định (0 LLM, 0 mạng, 0 dữ liệu riêng tư) cả 5 tầng:
//   1. Dữ liệu thô data/tax.json (cột cs)
//   2. Đầu ra khách hàng thật nhận từ classifyPolicy() theo đúng chữ ký lib/tax-mapper.js
//      (giuDongHetHan(hsListings), matchPolicyByName, kdtvSoatBang, { hs, choNguoiDoc: true })
//      dưới đồng hồ giả lập giờ VN (+07:00)
//   3. data/policy-procedures.json (tách trích dẫn hiện hành khỏi câu ghi lịch sử)
//   4. data/ktcn-regime-2026.json (chỉ kiểm trường code đang áp dụng, bỏ qua replaces/noteVi/superseded)
//   5. data/legal-docs.json (đối chiếu documents với sổ oz-wiki-plhq)
//
// Chạy:
//   node scripts/ra-soat-cs-hieu-luc.mjs [--ngay=YYYY-MM-DD] [--so-sanh=YYYY-MM-DD] [--top=20] [--json]
//   node scripts/ra-soat-cs-hieu-luc.mjs --kiem
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PREV_CWD = process.cwd();
const daDoiCwd = !process.env.HS_DATA_DIR && resolve(PREV_CWD).toLowerCase() !== resolve(ROOT).toLowerCase();
if (daDoiCwd) process.chdir(ROOT);

const require = createRequire(import.meta.url);
const { trichSoHieu, lookup, evaluateStatusAt, registryMeta, hsListings } = require(join(ROOT, 'lib', 'plhq-registry.js'));
const { splitPolicyText, classifyPolicy, giuDongHetHan, thayTheToanBoVanBan } = require(join(ROOT, 'lib', 'policy-levels.js'));
const { matchPolicyByName } = require(join(ROOT, 'lib', 'policy-name-match.js'));
const { kdtvSoatBang } = require(join(ROOT, 'lib', 'kdtv-010124.js'));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

function parseArgValue(name, fallback = null) {
  const prefix = `--${name}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  if (eq !== undefined) return eq.slice(prefix.length);
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < process.argv.length && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function assertValidDate(d, flagName) {
  if (typeof d !== 'string' || !DATE_RE.test(d)) {
    throw new Error(`Gia tri ${flagName} khong hop le (can YYYY-MM-DD): ${d}`);
  }
  const [y, m, day] = d.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, day));
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() + 1 !== m || utc.getUTCDate() !== day) {
    throw new Error(`Ngay lich khong ton tai cho ${flagName}: ${d}`);
  }
  return d;
}

function parseTopArg(raw) {
  if (raw === null || raw === undefined) return 20;
  if (raw === '' || !/^\d+$/.test(String(raw))) {
    throw new Error(`Gia tri --top khong hop le (can so nguyen >= 0, 0 de xem het): ${raw}`);
  }
  return Number(raw);
}

function withFakeVnDate(isoDate, fn) {
  const targetMs = new Date(`${isoDate}T00:00:01+07:00`).getTime();
  const OrigDate = Date;
  const realNow = Date.now;
  globalThis.Date = class extends OrigDate {
    constructor(...args) {
      super(...(args.length ? args : [targetMs]));
    }
    static now() {
      return targetMs;
    }
  };
  const savedCwd = process.cwd();
  const needChdir = !process.env.HS_DATA_DIR && resolve(savedCwd).toLowerCase() !== resolve(ROOT).toLowerCase();
  if (needChdir) process.chdir(ROOT);
  try {
    return fn();
  } finally {
    if (needChdir) process.chdir(savedCwd);
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

function loadJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

function coVanBanThay(doc) {
  const biThay = Array.isArray(doc.biThayTheBoi) ? doc.biThayTheBoi.filter(Boolean) : [];
  const baiBo = thayTheToanBoVanBan(doc);
  return [...new Set([...biThay, ...baiBo])];
}

// Tách ngữ cảnh câu nhắc văn bản trong policy-procedures.json:
// - Bám đúng vị trí từng lần xuất hiện (searchFrom) tránh trùng số hiệu.
// - Văn bản đi sau "theo ..." là căn cứ hiện hành ra quyết định (vd NQ 09/2026, TT 27/2026) -> active.
// - Văn bản đứng trong mệnh đề bị thay thế/bãi bỏ/hết hiệu lực/tạm ngưng -> historical.
export function phanTichTrichDanLichSu(text) {
  const s = String(text || '');
  const cites = trichSoHieu(s);
  const active = [];
  const historical = [];
  let searchFrom = 0;

  for (const c of cites) {
    let pos = s.indexOf(c.raw, searchFrom);
    if (pos < 0) pos = s.indexOf(c.raw);
    if (pos < 0) {
      active.push(c);
      continue;
    }
    searchFrom = pos + c.raw.length;

    const truocAll = s.slice(0, pos);
    const sauAll = s.slice(pos + c.raw.length);
    const catTruoc = Math.max(
      truocAll.lastIndexOf(';'),
      truocAll.lastIndexOf('.'),
      truocAll.lastIndexOf('('),
      truocAll.lastIndexOf('—'),
    );
    const menhDeTruoc = truocAll.slice(catTruoc + 1);
    const catSauCandidates = [sauAll.indexOf(';'), sauAll.indexOf('.'), sauAll.indexOf(')')].filter((x) => x >= 0);
    const catSau = catSauCandidates.length ? Math.min(...catSauCandidates) : sauAll.length;
    const menhDeSau = sauAll.slice(0, catSau);

    // Sau "theo ..." trong cùng mệnh đề thường là văn bản HIỆN HÀNH ban hành việc sửa/bãi bỏ/tạm ngưng
    // (vd: "... tạm ngưng hiệu lực theo NQ 09/2026/NQ-CP và NQ 15/2026/NQ-CP",
    //      "... bãi bỏ ... theo Điều 6 khoản 3 TT 27/2026/TT-BNNMT").
    const laCanCuTheo = /(?:^|[\s,])theo(?:\s|$)/iu.test(menhDeTruoc);
    if (laCanCuTheo) {
      active.push(c);
      continue;
    }

    const laThayTruoc = /(?:^|[\s,])(?:thay(?:\s+thế)?|đã\s+được\s+thay(?:\s+bằng)?|tạm\s+ngưng(?:\s+hiệu\s+lực)?|bãi\s+bỏ)(?:\s|$)/iu.test(menhDeTruoc);
    const laHetSau = /(?:đã\s+)?(?:hết\s+hiệu\s+lực|bị\s+bãi\s+bỏ|bị\s+thay\s+thế|đang\s+bị\s+tạm\s+ngưng)/iu.test(menhDeSau)
      && !/(?:còn\s+hiệu\s+lực|vẫn\s+áp\s+dụng)/iu.test(menhDeSau);

    if (laThayTruoc || laHetSau) {
      historical.push(c);
    } else {
      active.push(c);
    }
  }
  return { active, historical };
}

function addSample(map, key, payload, maHs) {
  if (!map.has(key)) map.set(key, { ...payload, maHs: [] });
  map.get(key).maHs.push(maHs);
}

function topRows(map, top) {
  const rows = [...map.entries()].map(([key, val]) => ({
    key,
    count: val.maHs.length,
    uniqueHs: new Set(val.maHs).size,
    sampleHs: [...new Set(val.maHs)].slice(0, 5),
    ...val,
  }));
  rows.forEach((r) => { delete r.maHs; });
  rows.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return top > 0 ? rows.slice(0, top) : rows;
}

export function doHieuLucChinhSach(asOf, { tax, pp, ktcn, legalDocs, top = 20 } = {}) {
  assertValidDate(asOf, '--ngay');
  const taxMap = tax || loadJson('data/tax.json');
  const ppMap = pp || loadJson('data/policy-procedures.json');
  const ktcnData = ktcn || loadJson('data/ktcn-regime-2026.json');
  const ldData = legalDocs || loadJson('data/legal-docs.json');
  const hsCodes = Object.keys(taxMap);

  const rawSets = {
    allExpired: new Set(),
    tamNgung: new Set(),
    mixedWithActive: new Set(),
    partialExpired: new Set(),
    unknownDoc: new Set(),
  };
  let rawAllExpiredPairs = 0;
  const rawAllExpiredLines = new Map();
  const rawAllExpiredDocs = new Map();
  const rawPartialDocs = new Map();

  const outSets = {
    downgradedInfo: new Set(),
    canCuDaThayNotice: new Set(),
    nonInfoExpiredWithRepl: new Set(),
    nonInfoExpiredNoRepl: new Set(),
    nonInfoTamNgung: new Set(),
    nonInfoPartialExpired: new Set(),
    anyNonInfoExpired: new Set(),
  };
  const outNonInfoExpiredDocs = new Map();
  const outNonInfoPartialDocs = new Map();
  const outDowngradedDocs = new Map();
  const outCanCuDaThayDocs = new Map();

  withFakeVnDate(asOf, () => {
    for (const maHs of hsCodes) {
      const r = taxMap[maHs];
      if (r.cs) {
        for (const text of splitPolicyText(r.cs)) {
          const cites = trichSoHieu(text);
          if (!cites.length) continue;
          const mapped = cites.map((c) => ({ cite: c, doc: lookup(c.khoa) }));
          if (mapped.some((m) => !m.doc)) rawSets.unknownDoc.add(maHs);
          const found = mapped.filter((m) => m.doc).map((m) => ({
            doc: m.doc,
            st: evaluateStatusAt(m.doc, { asOf }).tinhTrang,
          }));
          if (!found.length) continue;

          const allDead = found.every((x) => x.st === 'HET_HIEU_LUC');
          const allDeadOrSusp = found.every((x) => x.st === 'HET_HIEU_LUC' || x.st === 'TAM_NGUNG_HIEU_LUC');
          const hasDead = found.some((x) => x.st === 'HET_HIEU_LUC');
          const hasSusp = found.some((x) => x.st === 'TAM_NGUNG_HIEU_LUC');
          const hasPartial = found.some((x) => x.st === 'HET_HIEU_LUC_MOT_PHAN');

          if (allDead) {
            rawSets.allExpired.add(maHs);
            rawAllExpiredPairs += 1;
            const ghi = found.map(({ doc }) => {
              const repl = coVanBanThay(doc)[0];
              return `${doc.soHieu} het ${doc.hetHieuLucTu || '?'}${repl ? ` -> ${repl}` : ' (chua co VB thay)'}`;
            }).join('; ');
            addSample(rawAllExpiredLines, text, { text: text.slice(0, 120), ghi }, maHs);
            for (const { doc } of found) {
              addSample(rawAllExpiredDocs, doc.soHieu, {
                soHieu: doc.soHieu,
                hetHieuLucTu: doc.hetHieuLucTu || null,
                thayThe: coVanBanThay(doc),
              }, maHs);
            }
          } else if (allDeadOrSusp && hasSusp) {
            rawSets.tamNgung.add(maHs);
          } else if (hasDead) {
            rawSets.mixedWithActive.add(maHs);
          }
          if (hasPartial) {
            rawSets.partialExpired.add(maHs);
            for (const { doc, st } of found) {
              if (st === 'HET_HIEU_LUC_MOT_PHAN') {
                addSample(rawPartialDocs, doc.soHieu, { soHieu: doc.soHieu, tinhTrang: st }, maHs);
              }
            }
          }
        }
      }

      // Tang dau ra khach hang that: goi dung chu ky nhu lib/tax-mapper.js:382,409,553
      // (chi o muc ma HS trong bieu thue; chua truyen productNameVi/purposeVi cua tung luot khach).
      const listings = giuDongHetHan(hsListings(maHs, { asOf }), r.cs || '');
      const nameMatches = matchPolicyByName({ hs: maHs, tariffNameVi: r.vn || '' });
      const kdtv = kdtvSoatBang(maHs, r.cs || '');
      const res = classifyPolicy(r.cs || '', null, listings, nameMatches, {
        kdtv,
        hs: maHs,
        choNguoiDoc: true,
      });

      for (const pl of res.policyLines || []) {
        const text = String(pl.text || '');
        const cites = trichSoHieu(text);
        const found = cites.map((c) => lookup(c.khoa)).filter(Boolean);
        if (!found.length && pl.rule !== 'CS_CAN_CU_DA_THAY') continue;

        if (pl.rule === 'CS_VB_HET_HIEU_LUC') {
          outSets.downgradedInfo.add(maHs);
          for (const doc of found) {
            const st = evaluateStatusAt(doc, { asOf }).tinhTrang;
            if (st === 'HET_HIEU_LUC' || st === 'TAM_NGUNG_HIEU_LUC') {
              addSample(outDowngradedDocs, `${pl.rule}|${doc.soHieu}`, {
                rule: pl.rule,
                level: pl.level,
                soHieu: doc.soHieu,
                hetHieuLucTu: doc.hetHieuLucTu || null,
                thayThe: coVanBanThay(doc),
              }, maHs);
            }
          }
          continue;
        }

        if (pl.rule === 'CS_CAN_CU_DA_THAY') {
          outSets.canCuDaThayNotice.add(maHs);
          const boi = Array.isArray(pl.canCuDaThay?.boi) ? pl.canCuDaThay.boi : [];
          const key = `${pl.level}|${found.map((d) => d.soHieu).join('+') || '(khong ro)'}`;
          addSample(outCanCuDaThayDocs, key, {
            rule: pl.rule,
            level: pl.level,
            soHieu: found.map((d) => d.soHieu).join(', '),
            thayThe: boi,
          }, maHs);
          continue;
        }

        if (pl.level === 'INFO') continue;

        const statuses = found.map((doc) => ({ doc, st: evaluateStatusAt(doc, { asOf }).tinhTrang }));
        const hasDead = statuses.some((x) => x.st === 'HET_HIEU_LUC');
        const allDead = statuses.every((x) => x.st === 'HET_HIEU_LUC');
        const allSusp = statuses.some((x) => x.st === 'TAM_NGUNG_HIEU_LUC') && statuses.every((x) => x.st === 'HET_HIEU_LUC' || x.st === 'TAM_NGUNG_HIEU_LUC');
        const hasPartial = statuses.some((x) => x.st === 'HET_HIEU_LUC_MOT_PHAN');

        if (allDead) {
          outSets.anyNonInfoExpired.add(maHs);
          const hasAnyRepl = statuses.some(({ doc }) => coVanBanThay(doc).length > 0);
          if (hasAnyRepl) outSets.nonInfoExpiredWithRepl.add(maHs);
          else outSets.nonInfoExpiredNoRepl.add(maHs);
          for (const { doc } of statuses) {
            addSample(outNonInfoExpiredDocs, `${pl.level}|${doc.soHieu}`, {
              level: pl.level,
              rule: pl.rule,
              soHieu: doc.soHieu,
              hetHieuLucTu: doc.hetHieuLucTu || null,
              thayThe: coVanBanThay(doc),
            }, maHs);
          }
        } else if (allSusp) {
          outSets.nonInfoTamNgung.add(maHs);
        } else if (hasDead) {
          outSets.anyNonInfoExpired.add(maHs);
          const hasAnyRepl = statuses.filter((x) => x.st === 'HET_HIEU_LUC').some(({ doc }) => coVanBanThay(doc).length > 0);
          if (hasAnyRepl) outSets.nonInfoExpiredWithRepl.add(maHs);
          else outSets.nonInfoExpiredNoRepl.add(maHs);
          for (const { doc, st } of statuses) {
            if (st === 'HET_HIEU_LUC') {
              addSample(outNonInfoExpiredDocs, `${pl.level}|${doc.soHieu}`, {
                level: pl.level,
                rule: pl.rule,
                soHieu: doc.soHieu,
                hetHieuLucTu: doc.hetHieuLucTu || null,
                thayThe: coVanBanThay(doc),
                mixed: true,
              }, maHs);
            }
          }
        }
        if (hasPartial) {
          outSets.nonInfoPartialExpired.add(maHs);
          for (const { doc, st } of statuses) {
            if (st === 'HET_HIEU_LUC_MOT_PHAN') {
              addSample(outNonInfoPartialDocs, `${pl.level}|${doc.soHieu}`, {
                level: pl.level,
                soHieu: doc.soHieu,
              }, maHs);
            }
          }
        }
      }
    }
  });

  // Tang 3: data/policy-procedures.json (chi soi legalBasis, tach trich dan hien hanh vs lich su)
  const ppActiveExpired = [];
  const ppHistoricalExpired = [];
  for (const [key, val] of Object.entries(ppMap)) {
    const lb = val?.legalBasis || '';
    const { active, historical } = phanTichTrichDanLichSu(lb);
    const deadActive = [...new Set(active
      .map((c) => lookup(c.khoa))
      .filter(Boolean)
      .filter((d) => evaluateStatusAt(d, { asOf }).tinhTrang === 'HET_HIEU_LUC')
      .map((d) => d.soHieu))];
    const deadHist = [...new Set(historical
      .map((c) => lookup(c.khoa))
      .filter(Boolean)
      .filter((d) => evaluateStatusAt(d, { asOf }).tinhTrang === 'HET_HIEU_LUC')
      .map((d) => d.soHieu))];
    if (deadActive.length) ppActiveExpired.push({ key, deadActive });
    if (deadHist.length) ppHistoricalExpired.push({ key, deadHist });
  }

  // Tang 4: data/ktcn-regime-2026.json (chi soi item.code, bo qua replaces/noteVi/superseded)
  const ktcnLists = Array.isArray(ktcnData.lists) ? ktcnData.lists : Object.values(ktcnData.lists || {});
  const ktcnActiveExpired = [];
  const ktcnPartialExpired = [];
  for (const item of ktcnLists) {
    if (!item?.code) continue;
    const reg = lookup(item.code);
    if (!reg) continue;
    const st = evaluateStatusAt(reg, { asOf }).tinhTrang;
    if (st === 'HET_HIEU_LUC') ktcnActiveExpired.push({ code: item.code, ministry: item.ministry, hetHieuLucTu: reg.hetHieuLucTu || null });
    else if (st === 'HET_HIEU_LUC_MOT_PHAN') ktcnPartialExpired.push({ code: item.code, ministry: item.ministry });
  }

  // Tang 5: data/legal-docs.json
  const ldItems = Array.isArray(ldData.documents) ? ldData.documents : Object.values(ldData.documents || {});
  const ldExpired = [];
  const ldPartial = [];
  const ldStatusMismatch = [];
  for (const item of ldItems) {
    const code = item?.code || item?.soHieu;
    if (!code) continue;
    const reg = lookup(code);
    if (!reg) continue;
    const st = evaluateStatusAt(reg, { asOf }).tinhTrang;
    if (st === 'HET_HIEU_LUC') {
      ldExpired.push({ code, ldStatus: item.status || null, hetHieuLucTu: reg.hetHieuLucTu || null });
      if (item.status && !/EXPIRED|REPEALED|REPLACED|SUPERSEDED/i.test(String(item.status))) {
        ldStatusMismatch.push({ code, ldStatus: item.status, regStatus: st, hetHieuLucTu: reg.hetHieuLucTu || null });
      }
    } else if (st === 'HET_HIEU_LUC_MOT_PHAN') {
      ldPartial.push({ code, ldStatus: item.status || null });
    }
  }

  return {
    asOf,
    registry: registryMeta(),
    totalHsCodes: hsCodes.length,
    rawCs: {
      maAllExpired: rawSets.allExpired.size,
      capMaDongAllExpired: rawAllExpiredPairs,
      soDongRiengAllExpired: rawAllExpiredLines.size,
      maTamNgung: rawSets.tamNgung.size,
      maMixedWithActive: rawSets.mixedWithActive.size,
      maPartialExpired: rawSets.partialExpired.size,
      maCoSoHieuChuaCoTrongSo: rawSets.unknownDoc.size,
      topDocsAllExpired: topRows(rawAllExpiredDocs, top),
      topLinesAllExpired: topRows(rawAllExpiredLines, top),
      topDocsPartialExpired: topRows(rawPartialDocs, top),
    },
    customerOutput: {
      maDaHaInfo: outSets.downgradedInfo.size,
      maCanCuDaThayNotice: outSets.canCuDaThayNotice.size,
      maConNonInfoExpired: outSets.anyNonInfoExpired.size,
      maConNonInfoExpiredCoVbThay: outSets.nonInfoExpiredWithRepl.size,
      maConNonInfoExpiredChuaCoVbThay: outSets.nonInfoExpiredNoRepl.size,
      maConNonInfoTamNgung: outSets.nonInfoTamNgung.size,
      maConNonInfoPartialExpired: outSets.nonInfoPartialExpired.size,
      topDowngradedDocs: topRows(outDowngradedDocs, top),
      topCanCuDaThayDocs: topRows(outCanCuDaThayDocs, top),
      topNonInfoExpiredDocs: topRows(outNonInfoExpiredDocs, top),
      topNonInfoPartialDocs: topRows(outNonInfoPartialDocs, top),
    },
    policyProcedures: {
      totalKeys: Object.keys(ppMap).length,
      activeExpired: ppActiveExpired,
      historicalMentions: ppHistoricalExpired,
    },
    ktcnRegime: {
      totalActiveLists: ktcnLists.length,
      activeExpired: ktcnActiveExpired,
      partialExpired: ktcnPartialExpired,
    },
    legalDocs: {
      total: ldItems.length,
      expiredAtDate: ldExpired.length,
      partialAtDate: ldPartial.length,
      statusMismatch: ldStatusMismatch,
    },
  };
}

function dinhDangBaoCao(rep, top) {
  const lines = [];
  const t = rep.totalHsCodes;
  lines.push(`RA SOAT CHINH SACH x HIEU LUC SO TAY (oz-wiki-plhq) — ngay VN: ${rep.asOf}`);
  lines.push(`So tay plhq-registry: ban ${rep.registry.registryVersion} (dong bo ${rep.registry.syncedAt}, ${rep.registry.total} VB)`);
  lines.push('');
  lines.push(`1) Tang du lieu tho data/tax.json (cot cs):`);
  lines.push(`   - Ma dan dong TOAN BO VB het hieu luc: ${rep.rawCs.maAllExpired}/${t} (${rep.rawCs.capMaDongAllExpired} cap ma-dong, ${rep.rawCs.soDongRiengAllExpired} dong rieng)`);
  lines.push(`   - Ma dan dong tam ngung hieu luc: ${rep.rawCs.maTamNgung}/${t}`);
  lines.push(`   - Ma dan dong tron (co ca VB het va VB song): ${rep.rawCs.maMixedWithActive}/${t}`);
  lines.push(`   - Ma dan VB het hieu luc mot phan: ${rep.rawCs.maPartialExpired}/${t}`);
  lines.push(`   - Ma co so hieu chua co trong so tay: ${rep.rawCs.maCoSoHieuChuaCoTrongSo}/${t}`);
  lines.push('   Top dong cs co toan bo VB da het hieu luc:');
  for (const r of rep.rawCs.topLinesAllExpired) {
    lines.push(`     [${r.uniqueHs} ma / ${r.count} cap] ${r.text}`);
    lines.push(`        -> ${r.ghi} | vd: ${r.sampleHs.join(', ')}`);
  }
  if (top > 0 && rep.rawCs.soDongRiengAllExpired > top) {
    lines.push(`     ... con ${rep.rawCs.soDongRiengAllExpired - top} dong nua (dung --top=0 de xem het)`);
  }
  lines.push('');
  lines.push(`2) Tang dau ra khach hang (classifyPolicy dung chu ky tax-mapper, tai ${rep.asOf} 00:00:01+07:00):`);
  lines.push(`   - Da ha xuong INFO (CS_VB_HET_HIEU_LUC): ${rep.customerOutput.maDaHaInfo}/${t}`);
  lines.push(`   - Giu muc NOTICE nhac can cu da thay (CS_CAN_CU_DA_THAY): ${rep.customerOutput.maCanCuDaThayNotice}/${t}`);
  lines.push(`   - Con muc BLOCKING/NOTICE (ngoai CS_CAN_CU_DA_THAY) dan VB het hieu luc: ${rep.customerOutput.maConNonInfoExpired}/${t}`);
  lines.push(`     + Co VB thay the (can sua/doi chieu): ${rep.customerOutput.maConNonInfoExpiredCoVbThay}/${t}`);
  lines.push(`     + Chua co VB thay (co y giu theo #3325): ${rep.customerOutput.maConNonInfoExpiredChuaCoVbThay}/${t}`);
  lines.push(`   - Con muc non-INFO dan VB tam ngung: ${rep.customerOutput.maConNonInfoTamNgung}/${t}`);
  lines.push(`   - Con muc non-INFO dan VB het hieu luc mot phan: ${rep.customerOutput.maConNonInfoPartialExpired}/${t}`);
  if (rep.customerOutput.topNonInfoExpiredDocs.length) {
    lines.push('   Van ban het hieu luc con o muc non-INFO (ngoai CS_CAN_CU_DA_THAY):');
    for (const r of rep.customerOutput.topNonInfoExpiredDocs) {
      lines.push(`     [${r.uniqueHs} ma / ${r.count} cap] ${r.level} (${r.rule}) ${r.soHieu} (het ${r.hetHieuLucTu || '?'})${r.thayThe.length ? ` -> ${r.thayThe.join(', ')}` : ' [chua co VB thay]'}`);
    }
  }
  if (rep.customerOutput.topDowngradedDocs.length) {
    lines.push('   Top van ban da ha xuong INFO (CS_VB_HET_HIEU_LUC):');
    for (const r of rep.customerOutput.topDowngradedDocs) {
      lines.push(`     [${r.uniqueHs} ma / ${r.count} cap] ${r.rule} ${r.soHieu} (het ${r.hetHieuLucTu || '?'})${r.thayThe.length ? ` -> ${r.thayThe.join(', ')}` : ''}`);
    }
  }
  if (rep.customerOutput.topCanCuDaThayDocs.length) {
    lines.push('   Top dong NOTICE CS_CAN_CU_DA_THAY:');
    for (const r of rep.customerOutput.topCanCuDaThayDocs) {
      lines.push(`     [${r.uniqueHs} ma / ${r.count} cap] ${r.level} ${r.soHieu || '(khong ro)'}${r.thayThe.length ? ` -> ${r.thayThe.join(', ')}` : ''}`);
    }
  }
  lines.push('');
  lines.push(`3) data/policy-procedures.json (${rep.policyProcedures.totalKeys} muc):`);
  lines.push(`   - Trich dan hien hanh da het hieu luc: ${rep.policyProcedures.activeExpired.length}`);
  for (const x of rep.policyProcedures.activeExpired) lines.push(`     * ${x.key}: ${x.deadActive.join(', ')}`);
  lines.push(`   - Nhac lich su ("thay..." / "het hieu luc tu..."): ${rep.policyProcedures.historicalMentions.length}`);
  lines.push('');
  lines.push(`4) data/ktcn-regime-2026.json (${rep.ktcnRegime.totalActiveLists} danh muc, chi kiem truong code):`);
  lines.push(`   - Danh muc het hieu luc toan bo: ${rep.ktcnRegime.activeExpired.length}`);
  for (const x of rep.ktcnRegime.activeExpired) lines.push(`     * ${x.code} (${x.ministry}, het ${x.hetHieuLucTu || '?'})`);
  lines.push(`   - Danh muc het hieu luc mot phan: ${rep.ktcnRegime.partialExpired.length}`);
  lines.push('');
  lines.push(`5) data/legal-docs.json (${rep.legalDocs.total} van ban doi chieu so tay):`);
  lines.push(`   - Het hieu luc tai ${rep.asOf}: ${rep.legalDocs.expiredAtDate}/${rep.legalDocs.total}`);
  lines.push(`   - Het hieu luc mot phan: ${rep.legalDocs.partialAtDate}/${rep.legalDocs.total}`);
  lines.push(`   - Lech trang thai (so tay da het, legal-docs chua danh dau het/bi thay): ${rep.legalDocs.statusMismatch.length}`);
  for (const x of rep.legalDocs.statusMismatch) {
    lines.push(`     * ${x.code}: legal-docs=${x.ldStatus}, so tay=${x.regStatus} (het ${x.hetHieuLucTu || '?'})`);
  }
  return lines.join('\n');
}

function dinhDangSoSanh(truoc, sau) {
  const delta = (a, b) => `${a} -> ${b} (${b - a >= 0 ? `+${b - a}` : b - a})`;
  return [
    '',
    `SO SANH BIEN DONG ${truoc.asOf} -> ${sau.asOf}:`,
    `  - rawCs.maAllExpired: ${delta(truoc.rawCs.maAllExpired, sau.rawCs.maAllExpired)}`,
    `  - rawCs.capMaDongAllExpired: ${delta(truoc.rawCs.capMaDongAllExpired, sau.rawCs.capMaDongAllExpired)}`,
    `  - customerOutput.maDaHaInfo: ${delta(truoc.customerOutput.maDaHaInfo, sau.customerOutput.maDaHaInfo)}`,
    `  - customerOutput.maCanCuDaThayNotice: ${delta(truoc.customerOutput.maCanCuDaThayNotice, sau.customerOutput.maCanCuDaThayNotice)}`,
    `  - customerOutput.maConNonInfoExpired: ${delta(truoc.customerOutput.maConNonInfoExpired, sau.customerOutput.maConNonInfoExpired)}`,
    `  - customerOutput.maConNonInfoExpiredChuaCoVbThay: ${delta(truoc.customerOutput.maConNonInfoExpiredChuaCoVbThay, sau.customerOutput.maConNonInfoExpiredChuaCoVbThay)}`,
    `  - customerOutput.maConNonInfoPartialExpired: ${delta(truoc.customerOutput.maConNonInfoPartialExpired, sau.customerOutput.maConNonInfoPartialExpired)}`,
    `  - policyProcedures.activeExpired: ${delta(truoc.policyProcedures.activeExpired.length, sau.policyProcedures.activeExpired.length)}`,
    `  - ktcnRegime.activeExpired: ${delta(truoc.ktcnRegime.activeExpired.length, sau.ktcnRegime.activeExpired.length)}`,
    `  - legalDocs.statusMismatch: ${delta(truoc.legalDocs.statusMismatch.length, sau.legalDocs.statusMismatch.length)}`,
  ].join('\n');
}

function chayTuKiem() {
  let pass = 0;
  let fail = 0;
  const check = (ten, cond, detail) => {
    if (cond) {
      pass += 1;
      console.log(`PASS ${ten}`);
    } else {
      fail += 1;
      console.error(`FAIL ${ten}`, detail === undefined ? '' : JSON.stringify(detail));
    }
  };

  // 1) Kiem assertValidDate va parseTopArg (P2 #3)
  let badDateThrew = false;
  try { assertValidDate('2026-02-30', '--ngay'); } catch { badDateThrew = true; }
  check('tu choi ngay lich khong ton tai 2026-02-30', badDateThrew);

  let badTopThrew = 0;
  for (const v of ['', '-1', 'abc']) {
    try { parseTopArg(v); } catch { badTopThrew += 1; }
  }
  check('tu choi --top rong / am / chu va nhan 0, 20', badTopThrew === 3 && parseTopArg('0') === 0 && parseTopArg('20') === 20);

  // 2) Kiem phanTichTrichDanLichSu (gom 2 ca P1 #3 that trong policy-procedures.json)
  const t1 = phanTichTrichDanLichSu('TT 28/2026/TT-BCT (hiệu lực 17/7/2026, thay TT 11/2022/TT-BCT)');
  check('tach "thay TT 11/2022/TT-BCT" vao historical', t1.active.some((c) => c.khoa === '28/2026/TT-BCT') && t1.historical.some((c) => c.khoa === '11/2022/TT-BCT'), t1);

  const t2 = phanTichTrichDanLichSu('TT 49/2026/TT-BXD (thay TT 12/2022/TT-BGTVT và TT 62/2024/TT-BGTVT)');
  check('tach cap thay "TT 12/2022 và TT 62/2024" vao historical', t2.active.length === 1 && t2.historical.length === 2, t2);

  const t3 = phanTichTrichDanLichSu('Nghị định 132/2008/NĐ-CP và 74/2018/NĐ-CP hết hiệu lực từ 01/7/2026.');
  check('tach chuoi "... va ... het hieu luc tu ..." vao historical', t3.active.length === 0 && t3.historical.length === 2, t3);

  const t4 = phanTichTrichDanLichSu('đối chiếu văn bản chuyên ngành (ví dụ: TT 173/2018/TT-BQP, NĐ 26/2026/NĐ-CP)');
  check('giu nguyen trich dan hien hanh TT 173/2018/TT-BQP', t4.active.some((c) => c.khoa === '173/2018/TT-BQP') && t4.historical.length === 0, t4);

  const t5 = phanTichTrichDanLichSu('TT 01/2026/TT-BCT và TT 02/2026/TT-BCT (thay TT 32/2017/TT-BCT); Luật 69/2025/QH15 (thay Luật Hóa chất 06/2007/QH12); NĐ 26/2026/NĐ-CP (thay NĐ 113/2017/NĐ-CP và 82/2022/NĐ-CP)');
  check('tach du chuoi hoa-chat (32/2017, 06/2007, 113/2017, 82/2022)',
    t5.active.length === 4 && t5.historical.length === 4 &&
    !t5.active.some((c) => ['32/2017/TT-BCT', '06/2007/QH12', '113/2017/NĐ-CP', '82/2022/NĐ-CP'].includes(c.khoa)),
    t5,
  );

  const tAttp = phanTichTrichDanLichSu('Nghị định 15/2018/NĐ-CP (vẫn áp dụng — Nghị định 46/2026/NĐ-CP thay thế đang bị tạm ngưng hiệu lực theo NQ 09/2026/NQ-CP và NQ 15/2026/NQ-CP)');
  check('attp: giu 15/2018 va NQ 09/2026, 15/2026 o active; chi day 46/2026 vao historical',
    tAttp.active.some((c) => c.raw === '15/2018/NĐ-CP') &&
    tAttp.active.some((c) => c.raw === '09/2026/NQ-CP') &&
    tAttp.active.some((c) => c.raw === '15/2026/NQ-CP') &&
    tAttp.historical.length === 1 && tAttp.historical[0].raw === '46/2026/NĐ-CP',
    tAttp,
  );

  const tKdtv = phanTichTrichDanLichSu('TT 01/2024/TT-BNNPTNT (sửa đổi bởi TT 18/2024/TT-BNNPTNT; bãi bỏ quy định kiểm tra chất lượng Phụ lục II, III từ 01/7/2026 theo Điều 6 khoản 3 TT 27/2026/TT-BNNMT)');
  check('kiem-dich-thuc-vat: giu TT 27/2026/TT-BNNMT o active',
    tKdtv.active.some((c) => c.raw === '27/2026/TT-BNNMT') &&
    tKdtv.historical.length === 0,
    tKdtv,
  );

  // 3) Kiem withFakeVnDate khoi phuc khi nem loi
  const OrigDate = Date;
  const origNow = Date.now;
  let threw = false;
  try { withFakeVnDate('2027-01-01', () => { throw new Error('BOOM'); }); } catch { threw = true; }
  check('withFakeVnDate khoi phuc Date va Date.now khi throw', threw && globalThis.Date === OrigDate && Date.now === origNow);

  // 4) Chuyen ngay 2026-12-31 -> 2027-01-01 -> 2026-12-31 trong cung 1 tien trinh
  const r31 = doHieuLucChinhSach('2026-12-31', { top: 20 });
  const r01 = doHieuLucChinhSach('2027-01-01', { top: 20 });
  const r31Again = doHieuLucChinhSach('2026-12-31', { top: 20 });

  check('dong ho gia lap doi dung va khoi phuc (2026-12-31 -> 2027-01-01 -> 2026-12-31)',
    r31.rawCs.maAllExpired === r31Again.rawCs.maAllExpired &&
    r31.customerOutput.maDaHaInfo === r31Again.customerOutput.maDaHaInfo &&
    r31.customerOutput.maCanCuDaThayNotice === r31Again.customerOutput.maCanCuDaThayNotice &&
    r01.rawCs.maAllExpired > r31.rawCs.maAllExpired,
    { r31: r31.rawCs.maAllExpired, r01: r01.rawCs.maAllExpired, r31Again: r31Again.rawCs.maAllExpired },
  );

  // 5) Kiem P1 #1 va #2: tach CS_VB_HET_HIEU_LUC (INFO) voi CS_CAN_CU_DA_THAY (NOTICE) va dung listings
  check('tach rieng maDaHaInfo va maCanCuDaThayNotice; CS_CAN_CU_DA_THAY deu la NOTICE',
    r31.customerOutput.topDowngradedDocs.every((d) => d.level === 'INFO') &&
    r31.customerOutput.topCanCuDaThayDocs.every((d) => d.level === 'NOTICE'),
    { down: r31.customerOutput.topDowngradedDocs.slice(0, 2), thay: r31.customerOutput.topCanCuDaThayDocs.slice(0, 2) },
  );

  check('84264100 duoc doi chieu qua listings (co 49/2026/TT-BXD BLOCKING, khong chi la INFO 12/2022)',
    withFakeVnDate('2026-12-31', () => {
      const r = loadJson('data/tax.json')['84264100'];
      const ls = giuDongHetHan(hsListings('84264100', { asOf: '2026-12-31' }), r.cs || '');
      const nm = matchPolicyByName({ hs: '84264100', tariffNameVi: r.vn || '' });
      const res = classifyPolicy(r.cs || '', null, ls, nm, { kdtv: kdtvSoatBang('84264100', r.cs || ''), hs: '84264100', choNguoiDoc: true });
      return res.policyLines.some((l) => l.level === 'BLOCKING' && /49\/2026\/TT-BXD/.test(l.text));
    }),
  );

  check('173/2018/TT-BQP giu BLOCKING tai 2027-01-01 voi listings day du',
    r31.customerOutput.maConNonInfoExpiredChuaCoVbThay === 0 &&
    r01.customerOutput.topNonInfoExpiredDocs.some((d) => d.soHieu === '173/2018/TT-BQP' && d.level === 'BLOCKING'),
    { r31: r31.customerOutput.maConNonInfoExpiredChuaCoVbThay, r01: r01.customerOutput.topNonInfoExpiredDocs },
  );

  check('ktcn-regime-2026 khong bao gia tu replaces/noteVi (41/2023/TT-BCT)',
    !r31.ktcnRegime.activeExpired.some((x) => x.code === '41/2023/TT-BCT'),
    r31.ktcnRegime.activeExpired,
  );

  check('policy-procedures khong bao gia attp (11/2022) hay giao-thong (12/2022)',
    !r31.policyProcedures.activeExpired.some((x) => x.key === 'attp' || x.key === 'giao-thong') &&
    r01.policyProcedures.activeExpired.some((x) => x.key === 'cam-nhap-khau' && x.deadActive.includes('173/2018/TT-BQP')),
    { r31: r31.policyProcedures.activeExpired, r01: r01.policyProcedures.activeExpired },
  );

  // 6) Khong chua byte % ASCII (0x25) trong bao cao van ban va so sanh
  const txt = `${dinhDangBaoCao(r01, 20)}\n${dinhDangSoSanh(r31, r01)}`;
  check('bao cao van ban khong chua ky tu % (0x25)', !txt.includes('%'));

  // 7) Phan tach du lieu tho: rawCs co it nhat 1730 ma tai 2026-12-31
  check('rawCs.maAllExpired >= 1730 va totalHsCodes === 11871',
    r31.totalHsCodes === 11871 && r31.rawCs.maAllExpired >= 1730,
    { total: r31.totalHsCodes, raw: r31.rawCs.maAllExpired },
  );

  console.log(`\nTONG KET TU KIEM: ${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)).toLowerCase() === resolve(process.argv[1]).toLowerCase();
if (isMain) {
  if (process.argv.includes('--kiem')) {
    chayTuKiem();
  } else {
    const asOf = assertValidDate(parseArgValue('ngay', todayVN()), '--ngay');
    const soSanh = parseArgValue('so-sanh', null);
    const top = parseTopArg(parseArgValue('top', '20'));
    const jsonOut = process.argv.includes('--json');
    const rep = doHieuLucChinhSach(asOf, { top });
    if (soSanh) {
      const repSau = doHieuLucChinhSach(assertValidDate(soSanh, '--so-sanh'), { top });
      if (jsonOut) {
        console.log(JSON.stringify({ truoc: rep, sau: repSau }, null, 2));
      } else {
        console.log(dinhDangBaoCao(repSau, top));
        console.log(dinhDangSoSanh(rep, repSau));
      }
    } else if (jsonOut) {
      console.log(JSON.stringify(rep, null, 2));
    } else {
      console.log(dinhDangBaoCao(rep, top));
    }
  }
}
