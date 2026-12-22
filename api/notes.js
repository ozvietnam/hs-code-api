// api/notes.js — M-21 (#1908): Đọc chú giải từ kho luật gốc qua lib/chu-giai-goc.js + giữ khuôn ERP + thêm nutLuat[].
'use strict';

const { requireAuthUnlessPublic } = require('../lib/public-access');
const { setCors, handleOptions } = require('../lib/cors');
const { chuanMaNotes, buildNoteChain, buildChapterNote } = require('../lib/gir-notes');
const { notesCoverage } = require('../lib/notes-coverage');
const { senFor } = require('../lib/sen');
const { napKho, docNutTheoId, nutLuatCho } = require('../lib/chu-giai-goc');

const NUT_GON_CAP = 15000;
const SIZE_CAP = 29500;
const GON_SIZE_CAP = 5800;
const GIA_TRI_TAT_NUT_LUAT = new Set(['0', 'false', 'off', 'none', 'khong']);
const GIA_TRI_BAT_GON = new Set(['1', 'true', 'on', 'yes']);
const TANG_CU_THE = new Set(['HEADING', 'SUBHEADING', 'NATIONAL', 'SEN']);

const CAP_DO_HOP_LE = Object.freeze({
  nhom: ['HEADING'],
  phan_nhom: ['SUBHEADING'],
  phannhom: ['SUBHEADING'],
  nhom_va_phan_nhom: ['HEADING', 'SUBHEADING'],
  nhom_phannhom: ['HEADING', 'SUBHEADING'],
  chuong: ['CHAPTER'],
  phan: ['SECTION'],
  day_du: 'all',
  all: 'all',
});

function phanGiaiCapDo(rawCapDo) {
  if (rawCapDo == null || String(rawCapDo).trim() === '') return null;
  const khoa = String(rawCapDo).trim().toLowerCase().replace(/-/g, '_');
  if (!(khoa in CAP_DO_HOP_LE)) return { hopLe: false, khoa };
  return { hopLe: true, khoa, tang: CAP_DO_HOP_LE[khoa] };
}

function xinFull(v) {
  const s = String(v || '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'all' || s === 'phan' || s === 'chuong';
}

function muonTatNutLuat(nutLuatParam, kemNutLuat) {
  for (const v of [nutLuatParam, kemNutLuat]) {
    if (v == null) continue;
    if (GIA_TRI_TAT_NUT_LUAT.has(String(v).trim().toLowerCase())) return true;
  }
  return false;
}

function tomTatNutLuat(n, rutDanId = false) {
  return {
    id: n.id,
    tang: n.tang,
    lop: n.lop,
    nguon: n.nguon,
    trang: n.trang,
    cha: n.cha,
    dan: n.dan ? (rutDanId ? n.dan.id : n.dan) : null,
  };
}

function chuanNutLuatTheoCheDo(dsNut, muonFull) {
  if (muonFull) return dsNut;
  return dsNut.map((n) => tomTatNutLuat(n, false));
}

function muonGonNotes({ gon, compact, nutLuatParam, kemNutLuat, muonFull }) {
  if (muonFull) return false;
  for (const v of [nutLuatParam, kemNutLuat]) {
    if (v != null && String(v).trim() !== '' && !GIA_TRI_TAT_NUT_LUAT.has(String(v).trim().toLowerCase())) {
      return false;
    }
  }
  for (const v of [gon, compact]) {
    if (v == null) continue;
    if (GIA_TRI_BAT_GON.has(String(v).trim().toLowerCase())) return true;
  }
  return false;
}

function senChoMaNotes(ma) {
  const d = String(ma || '').replace(/\D/g, '');
  if (d.length === 8) return senFor(d);
  if (d.length !== 6 && d.length !== 4) return null;
  const goc = senFor(d.padEnd(8, '0'));
  if (!goc || !Array.isArray(goc.muc)) return null;
  const capChoPhep = d.length === 6 ? new Set(['phanNhom6', 'nhom4']) : new Set(['nhom4']);
  const muc = goc.muc.filter((m) => capChoPhep.has(m.capDo));
  return muc.length ? { ...goc, muc } : null;
}

function urlFullTheoThamSo({ hsCode, heading, chapNum, level, capDo }) {
  const thamSo = hsCode
    ? `hs=${hsCode}`
    : heading
      ? `heading=${String(heading).trim()}`
      : chapNum && chapNum !== 'NaN'
        ? `chapter=${chapNum}`
        : 'hs=';
  const loc = capDo ? `&capDo=${capDo}` : level ? `&level=${level}` : '';
  return `/api/notes?${thamSo}${loc}&full=1`;
}

function chonNutUuTien(gocNut) {
  const nutCuThe = gocNut.filter((n) => TANG_CU_THE.has(n.tang));
  if (nutCuThe.length > 0) return nutCuThe;
  const nutChuong = gocNut.filter((n) => n.tang === 'CHAPTER');
  if (nutChuong.length > 0) return nutChuong;
  return gocNut;
}

// Giữ gọn nutLuat ở chế độ mặc định (!full) và giữ trần ~30.000 ký tự JSON cho ERP: không lặp nguyên văn đã có ở content/chain.
function gioiHanKichThuoc(payload, { hsCode, heading, chapNum, level } = {}) {
  const curLen = JSON.stringify(payload).length;
  if (curLen <= NUT_GON_CAP) return payload;
  const fullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level });
  const headingFullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level: 'HEADING' });
  const chapterFullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level: 'CHAPTER' });
  const gocNut = !payload.nutLuatAn && Array.isArray(payload.nutLuat) ? payload.nutLuat : null;
  if (curLen <= SIZE_CAP) {
    if (gocNut && gocNut.length > 0) {
      const nutGiu = chonNutUuTien(gocNut);
      if (nutGiu.length > 0 && nutGiu.length < gocNut.length) {
        payload.nutLuatDayDu = fullUrl;
        payload.nutLuatTongSo = gocNut.length;
        payload.nutLuat = nutGiu;
      }
    }
    return payload;
  }
  let fullShortNut = null;
  if (gocNut && gocNut.length > 0) {
    payload.nutLuatDayDu = fullUrl;
    payload.nutLuatTongSo = gocNut.length;
    const nutGiu = chonNutUuTien(gocNut);
    // Bậc 2: chỉ giữ siêu dữ liệu tầng đang hỏi (Phần & Chương đã đủ trong chain[0] và content)
    payload.nutLuat = nutGiu;
    if (JSON.stringify(payload).length <= SIZE_CAP) return payload;
    // Bậc 3: rút gọn chỉ giữ 6 trường cốt lõi (id, lop, nguon, trang, cha, dan) cho tầng đang hỏi
    payload.nutLuat = nutGiu.map((n) => ({
      id: n.id,
      lop: n.lop,
      nguon: n.nguon,
      trang: n.trang,
      cha: n.cha,
      dan: n.dan || null,
    }));
    if (JSON.stringify(payload).length <= SIZE_CAP) return payload;
    // Bậc 4: rút dan thành id câu dẫn
    payload.nutLuat = nutGiu.map((n) => ({
      id: n.id,
      lop: n.lop,
      nguon: n.nguon,
      trang: n.trang,
      cha: n.cha,
      dan: n.dan ? (typeof n.dan === 'string' ? n.dan : n.dan.id) : null,
    }));
    if (JSON.stringify(payload).length <= SIZE_CAP) return payload;
    // Bậc 5: thu gọn độ dài mảng nutLuat trước khi cắt HEADING.noteVi để giữ nguyên coverage.complete
    fullShortNut = payload.nutLuat;
    let lo = 1;
    let hi = fullShortNut.length;
    let best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      payload.nutLuat = fullShortNut.slice(0, mid);
      payload.nutLuatBiRut = true;
      if (JSON.stringify(payload).length <= SIZE_CAP) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best > 0) {
      payload.nutLuat = fullShortNut.slice(0, best);
      payload.nutLuatBiRut = true;
      return payload;
    }
    payload.nutLuat = fullShortNut.slice(0, 1);
    payload.nutLuatBiRut = true;
  }
  let daCatHeading = false;
  for (const lim of [6000, 3000, 1200, 0]) {
    const h = (payload.chain || []).find((e) => e.level === 'HEADING' && e.noteVi);
    if (!h) break;
    h.noteVi = lim
      ? `${String(h.noteVi).slice(0, lim).replace(/\s+\S*$/, '')}… [cắt cho vừa trần ~30.000 ký tự — toàn văn: ${headingFullUrl}]`
      : null;
    h.biCatChoVua = true;
    daCatHeading = true;
    if (JSON.stringify(payload).length <= SIZE_CAP) break;
  }
  let daCatChapter = false;
  if (JSON.stringify(payload).length > SIZE_CAP) {
    for (const lim of [18000, 12000, 6000, 3000]) {
      if (typeof payload.content === 'string' && payload.content.length > lim) {
        payload.content = `${String(payload.content).slice(0, lim).replace(/\s+\S*$/, '')}… [cắt cho vừa trần ~30.000 ký tự — toàn văn: ${fullUrl}]`;
        payload.contentBiCatChoVua = true;
        daCatChapter = true;
      }
      for (const ch of payload.chain || []) {
        if (ch.level === 'CHAPTER' && typeof ch.noteVi === 'string' && ch.noteVi.length > lim) {
          ch.noteVi = `${String(ch.noteVi).slice(0, lim).replace(/\s+\S*$/, '')}… [cắt cho vừa trần ~30.000 ký tự — toàn văn: ${chapterFullUrl}]`;
          ch.biCatChoVua = true;
          daCatChapter = true;
        }
      }
      const duPhongGap = daCatChapter && payload.coverage ? 240 : 0;
      if (JSON.stringify(payload).length + duPhongGap <= SIZE_CAP) {
        if (gocNut && gocNut.length > 0 && Array.isArray(fullShortNut) && fullShortNut.length > 1) {
          let lo = 1;
          let hi = fullShortNut.length;
          let best = 0;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            payload.nutLuat = fullShortNut.slice(0, mid);
            payload.nutLuatBiRut = mid < fullShortNut.length;
            if (JSON.stringify(payload).length + duPhongGap <= SIZE_CAP) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          if (best > 0) {
            payload.nutLuat = fullShortNut.slice(0, best);
            payload.nutLuatBiRut = best < fullShortNut.length;
          } else {
            payload.nutLuat = fullShortNut.slice(0, 1);
            payload.nutLuatBiRut = true;
          }
        }
        break;
      }
    }
  }
  if (!payload.nutLuatAn && JSON.stringify(payload).length > SIZE_CAP && Array.isArray(payload.nutLuat) && payload.nutLuat.length > 0) {
    payload.nutLuat = [];
    payload.nutLuatBiRut = true;
  }
  if (daCatHeading && payload.coverage) {
    payload.coverage.complete = false;
    payload.coverage.gaps = [...(payload.coverage.gaps || []), {
      id: 'heading-note-shortened-for-size',
      tang: 'NHOM',
      description: `Chú giải nhóm bị cắt ngắn cho vừa trần ~30.000 ký tự của phản hồi — toàn văn: ${headingFullUrl}.`,
    }];
  }
  if (daCatChapter && payload.coverage) {
    payload.coverage.complete = false;
    payload.coverage.gaps = [...(payload.coverage.gaps || []), {
      id: 'chapter-note-shortened-for-size',
      tang: 'CHUONG',
      description: `Chú giải chương bị cắt ngắn cho vừa trần ~30.000 ký tự của phản hồi — toàn văn: ${chapterFullUrl}.`,
    }];
  }
  return payload;
}

function catChuoiGon(text, lim, fullUrl) {
  if (typeof text !== 'string' || text.length <= lim) return { daCat: false, giaTri: text };
  if (lim <= 0) return { daCat: true, giaTri: null };
  const doan = String(text).slice(0, lim).replace(/\s+\S*$/, '') || String(text).slice(0, lim);
  return { daCat: true, giaTri: `${doan}… [rút gọn gon=1 — toàn văn: ${fullUrl}]` };
}

function ghiNhanGapGon(payload, id, tang, description) {
  if (!payload.coverage || typeof payload.coverage !== 'object') return;
  payload.coverage.complete = false;
  const gaps = Array.isArray(payload.coverage.gaps) ? payload.coverage.gaps : [];
  if (!gaps.some((g) => g && g.id === id)) {
    payload.coverage.gaps = [...gaps, { id, tang, description }];
  }
}

const GAP_GON_META = Object.freeze({
  SECTION: ['section-note-shortened-for-size', 'PHAN', 'Chú giải Phần'],
  CHAPTER: ['chapter-note-shortened-for-size', 'CHUONG', 'Chú giải chương'],
  HEADING: ['heading-note-shortened-for-size', 'NHOM', 'Chú giải nhóm'],
  SUBHEADING: ['subheading-note-shortened-for-size', 'PHAN_NHOM', 'Chú giải phân nhóm'],
  NATIONAL: ['national-note-shortened-for-size', 'QUOC_GIA', 'Chú giải quốc gia'],
  SEN: ['sen-shortened-for-size', 'SEN', 'Chú giải chi tiết WCO (sen)'],
});

/**
 * Thu gọn phản hồi `/api/notes?gon=1|compact=1` dưới trần `GON_SIZE_CAP` (`5.800` ký tự JSON)
 * để Lễ tân/agent đọc trọn trong trần 8.000 ký tự (#3226). Giữ nguyên phản hồi đã <= 5.800
 * và không chạm đường mặc định (`!batGon`). Ưu tiên giữ `NATIONAL`/`SUBHEADING`/`HEADING`
 * trước khi cắt `SECTION` và `CHAPTER`; mọi tầng bị rút gọn đều đánh dấu `coverage.complete=false`.
 */
function gioiHanKichThuocGon(payload, { hsCode, heading, chapNum, level, capDo } = {}) {
  if (!payload || typeof payload !== 'object') return payload;
  if (JSON.stringify(payload).length <= GON_SIZE_CAP) return payload;
  const fullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level, capDo });
  const headingFullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level: 'HEADING' });
  const chapterFullUrl = urlFullTheoThamSo({ hsCode, heading, chapNum, level: 'CHAPTER' });
  const linkTheoTang = (tang) => (tang === 'HEADING' ? headingFullUrl : tang === 'CHAPTER' ? chapterFullUrl : fullUrl);
  payload.dayDu = fullUrl;
  const chain = Array.isArray(payload.chain) ? payload.chain : [];
  const coTangCuThe = chain.some((e) => e && (e.level === 'HEADING' || e.level === 'SUBHEADING' || e.level === 'NATIONAL'));

  const daCat = {};
  const ktraVua = () => {
    for (const [tang, daCatTang] of Object.entries(daCat)) {
      if (!daCatTang) continue;
      const meta = GAP_GON_META[tang];
      if (meta) {
        ghiNhanGapGon(payload, meta[0], meta[1], `${meta[2]} bị cắt ngắn cho bản gon=1 — toàn văn: ${linkTheoTang(tang)}.`);
      }
    }
    return JSON.stringify(payload).length <= GON_SIZE_CAP;
  };

  // 1. Cắt rộng nhất trước: Chú giải Phần (SECTION) nếu có trong chain.
  for (const lim of [600, 0]) {
    let doi = false;
    for (const e of chain) {
      if (e && e.level === 'SECTION' && typeof e.noteVi === 'string' && e.noteVi.length > lim) {
        const kq = catChuoiGon(e.noteVi, lim, fullUrl);
        e.noteVi = kq.giaTri;
        e.biCatChoVua = true;
        if (lim === 0) e.ghiChu = `Bản gon=1 đã ẩn Chú giải Phần — xem toàn văn: ${fullUrl}`;
        daCat.SECTION = true;
        doi = true;
      }
    }
    if (doi && ktraVua()) return payload;
  }

  // 2. Thu gọn Chú giải Chương (content + CHAPTER trong chain); giữ đoạn đầu nếu chỉ hỏi cấp Chương.
  const nguongContent = coTangCuThe ? [1400, 700, 280, 0] : [4000, 3200, 2400, 1600, 1000, 500];
  for (const lim of nguongContent) {
    let doi = false;
    if (typeof payload.content === 'string' && payload.content.length > lim) {
      const kq = catChuoiGon(payload.content, lim, chapterFullUrl);
      payload.content = kq.giaTri;
      payload.contentBiCatChoVua = true;
      if (lim === 0) payload.contentGhiChu = `Bản gon=1 đã ẩn toàn văn Chú giải Chương để giữ Nhóm/Phân nhóm — xem tại: ${chapterFullUrl}`;
      daCat.CHAPTER = true;
      doi = true;
    }
    for (const e of chain) {
      if (e && e.level === 'CHAPTER' && typeof e.noteVi === 'string' && e.noteVi.length > lim) {
        const kq = catChuoiGon(e.noteVi, lim, chapterFullUrl);
        e.noteVi = kq.giaTri;
        e.biCatChoVua = true;
        daCat.CHAPTER = true;
        doi = true;
      }
    }
    if (doi && ktraVua()) return payload;
  }

  // 3. Thu gọn HEADING nếu vẫn vượt trần 5.800.
  for (const lim of [2800, 2000, 1400, 900, 500, 250]) {
    let doi = false;
    for (const e of chain) {
      if (e && e.level === 'HEADING' && typeof e.noteVi === 'string' && e.noteVi.length > lim) {
        const kq = catChuoiGon(e.noteVi, lim, headingFullUrl);
        e.noteVi = kq.giaTri;
        e.biCatChoVua = true;
        daCat.HEADING = true;
        doi = true;
      }
    }
    if (doi && ktraVua()) return payload;
  }

  // 4. Lưới an toàn cuối: rút gọn sen và phần chuỗi noteVi dài nhất nếu SUBHEADING/SEN quá khổ.
  if (payload.sen && JSON.stringify(payload.sen).length > 1000) {
    payload.sen = { biRut: true, dayDu: fullUrl };
    daCat.SEN = true;
    if (ktraVua()) return payload;
  }
  for (let vong = 0; vong < 12 && !ktraVua(); vong += 1) {
    let mucMax = null;
    for (const e of chain) {
      if (e && typeof e.noteVi === 'string' && e.noteVi.length > 0) {
        if (!mucMax || e.noteVi.length > mucMax.noteVi.length) mucMax = e;
      }
    }
    if (mucMax) {
      const lim = mucMax.noteVi.length <= 200 ? 0 : Math.floor(mucMax.noteVi.length * 0.55);
      mucMax.noteVi = catChuoiGon(mucMax.noteVi, lim, linkTheoTang(mucMax.level)).giaTri;
      mucMax.biCatChoVua = true;
      if (mucMax.level) daCat[mucMax.level] = true;
    } else if (typeof payload.content === 'string' && payload.content.length > 0) {
      const lim = payload.content.length <= 200 ? 0 : Math.floor(payload.content.length * 0.55);
      payload.content = catChuoiGon(payload.content, lim, chapterFullUrl).giaTri;
      payload.contentBiCatChoVua = true;
      daCat.CHAPTER = true;
    } else if (payload.sen && !payload.sen.biRut) {
      payload.sen = { biRut: true, dayDu: fullUrl };
      daCat.SEN = true;
    } else {
      break;
    }
  }
  ktraVua();
  return payload;
}

function apDungGioiHan(payload, { muonFull, batGon, hsCode, heading, chapNum, level, capDo } = {}) {
  if (batGon) return gioiHanKichThuocGon(payload, { hsCode, heading, chapNum, level, capDo });
  if (!muonFull) return gioiHanKichThuoc(payload, { hsCode, heading, chapNum, level });
  return payload;
}

function danhSachChuongCoSan() {
  const kho = napKho();
  const s = new Set();
  for (const c2 of kho.chuongNodes.keys()) s.add(parseInt(c2, 10));
  for (const id of kho.bieuTheoId.keys()) {
    const m = /^bieu:(\d{2})$/.exec(id);
    if (m) s.add(parseInt(m[1], 10));
  }
  return [...s].filter(Number.isFinite).sort((a, b) => a - b);
}

module.exports = function handler(req, res) {
  setCors(res, req, { publicRead: true });
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (requireAuthUnlessPublic(req, res, { endpoint: 'notes' })) return;

  const { chapter, heading, hs, id, level, full, capDo, nutLuat: nutLuatParam, kemNutLuat, gon, compact } = req.query;
  const capDoParsed = phanGiaiCapDo(capDo);
  if (capDoParsed && !capDoParsed.hopLe) {
    return res.status(400).json({
      error: 'INVALID_CAP_DO',
      message: `Giá trị capDo "${capDoParsed.khoa}" không hợp lệ. Hỗ trợ: nhom, phan_nhom, nhom_va_phan_nhom, chuong, phan, day_du.`,
    });
  }
  const levelFilter = String(level || '').trim() || null;
  const muonFull = xinFull(full);
  const batGon = muonGonNotes({ gon, compact, nutLuatParam, kemNutLuat, muonFull });
  const tatNutLuat = muonTatNutLuat(nutLuatParam, kemNutLuat) || batGon;

  // Hỗ trợ tra trực tiếp 1 nút gốc theo ?id=<nutId>
  if (id && !chapter && !heading && !hs) {
    const nut = docNutTheoId(id);
    if (!nut) {
      return res.status(404).json({ found: false, id: String(id), message: `Không thấy nút luật "${id}" trong kho luật gốc.` });
    }
    return res.status(200).json({ found: true, id: nut.id, nut, nutLuat: [nut], source: 'Kho luật gốc HS 2022' });
  }

  if (!chapter && !heading && !hs) {
    return res.status(400).json({
      error: 'chapter, heading, hs, or id parameter required',
      examples: [
        '/api/notes?chapter=85',
        '/api/notes?heading=8509',
        '/api/notes?hs=85171300',
        '/api/notes?hs=85171300&level=all',
        '/api/notes?hs=85171300&full=1 (kèm cả phần KHÁI QUÁT CHUNG)',
        '/api/notes?id=nhom:7616:ct:9',
      ],
      availableChapters: danhSachChuongCoSan(),
    });
  }

  const hsCode = hs ? (chuanMaNotes(hs) || null) : null;
  const headingCode = heading ? (chuanMaNotes(String(heading).replace(/\D/g, '').slice(0, 4)) || null) : null;
  const maMucTieu = hsCode || headingCode;
  const chapterFromHs = maMucTieu ? String(parseInt(maMucTieu.slice(0, 2), 10)) : null;
  const parsedChap = chapter
    ? parseInt(chapter, 10)
    : heading
      ? parseInt(String(heading || '').replace(/\D/g, '').slice(0, 2), 10)
      : parseInt(chapterFromHs || '', 10);
  const chapNum = Number.isFinite(parsedChap) ? String(parsedChap) : null;

  // #2912: tham số ?capDo=nhom|phan_nhom|nhom_va_phan_nhom|chuong|phan|day_du giúp AI/MCP lấy đúng tầng chú giải, giảm mạnh token.
  if (capDoParsed && Array.isArray(capDoParsed.tang)) {
    const tangChoPhep = new Set(capDoParsed.tang);
    const canMaCuThe = tangChoPhep.has('HEADING') || tangChoPhep.has('SUBHEADING');
    if (canMaCuThe && !maMucTieu) {
      return res.status(400).json({
        error: 'MISSING_HS_OR_HEADING',
        capDo: capDoParsed.khoa,
        message: `capDo="${capDoParsed.khoa}" yêu cầu truyền kèm tham số hs hoặc heading.`,
      });
    }
    const maChoCapDo = maMucTieu || (chapNum ? String(chapNum).padStart(2, '0') : null);
    if (!maChoCapDo) {
      return res.status(400).json({
        error: 'MISSING_CHAPTER_OR_HS',
        capDo: capDoParsed.khoa,
        message: `capDo="${capDoParsed.khoa}" yêu cầu truyền kèm hs, heading hoặc chapter.`,
      });
    }
    const chain = buildNoteChain(maChoCapDo, { levelFilter: 'all', full: muonFull })
      .filter((n) => tangChoPhep.has(n.level));
    if (chain.length === 0) {
      return res.status(404).json({
        found: false,
        hsCode: maMucTieu || maChoCapDo,
        capDo: capDoParsed.khoa,
        message: `Không tìm thấy chú giải theo capDo="${capDoParsed.khoa}" cho ${maMucTieu || maChoCapDo}.`,
      });
    }
    const nutLuat = tatNutLuat
      ? []
      : chuanNutLuatTheoCheDo(
          nutLuatCho({
            hs: maMucTieu,
            chapter: maMucTieu ? null : chapNum,
            level: 'all',
            full: muonFull,
          }).filter((n) => tangChoPhep.has(n.tang)),
          muonFull,
        );
    const fullUrl = urlFullTheoThamSo({ hsCode, heading: headingCode || heading, chapNum });
    let payload = {
      found: true,
      hsCode: maMucTieu,
      ...(maMucTieu ? {} : { chapter: parsedChap }),
      capDo: capDoParsed.khoa,
      ...(batGon ? { gon: true } : {}),
      coverage: notesCoverage(maMucTieu || maChoCapDo),
      sen: maMucTieu && (tangChoPhep.has('NATIONAL') || tangChoPhep.has('SUBHEADING')) ? senChoMaNotes(maMucTieu) : null,
      chain,
      nutLuat,
      ...(tatNutLuat ? { nutLuatAn: true, nutLuatDayDu: fullUrl } : (!muonFull ? { nutLuatDayDu: fullUrl } : {})),
      source: 'GIR 5-level chain (kho luật gốc: phan, chuong, nhom, phan-nhom, sen, bieu)',
    };
    return res.status(200).json(apDungGioiHan(payload, { muonFull, batGon, hsCode: maMucTieu, heading: headingCode || heading, chapNum, capDo: capDoParsed.khoa }));
  }

  const maChoChain = (capDoParsed && capDoParsed.tang === 'all')
    ? (maMucTieu || (chapNum ? String(chapNum).padStart(2, '0') : null))
    : maMucTieu;
  if (maChoChain && (levelFilter === 'all' || levelFilter || (capDoParsed && capDoParsed.tang === 'all'))) {
    const chain = buildNoteChain(maChoChain, { levelFilter: levelFilter || 'all', full: muonFull });
    if (chain.length === 0) {
      return res.status(404).json({
        found: false,
        hsCode: maChoChain,
        message: `No GIR note chain for ${maChoChain}`,
      });
    }
    const fullUrl = urlFullTheoThamSo({
      hsCode,
      heading: headingCode || heading,
      chapNum,
      level: levelFilter && levelFilter !== 'all' ? levelFilter : undefined,
    });
    const nutLuat = tatNutLuat
      ? []
      : chuanNutLuatTheoCheDo(nutLuatCho({ hs: maChoChain, level: levelFilter, full: muonFull }), muonFull);
    let payload = {
      found: true,
      hsCode: maChoChain,
      level: levelFilter || 'all',
      ...(batGon ? { gon: true } : {}),
      coverage: notesCoverage(maChoChain),
      sen: senChoMaNotes(maChoChain),
      chain,
      nutLuat,
      ...(tatNutLuat ? { nutLuatAn: true, nutLuatDayDu: fullUrl } : (!muonFull ? { nutLuatDayDu: fullUrl } : {})),
      source: 'GIR 5-level chain (kho luật gốc: phan, chuong, nhom, phan-nhom, sen, bieu)',
    };
    return res.status(200).json(apDungGioiHan(payload, {
      muonFull,
      batGon,
      hsCode: maChoChain,
      heading: headingCode || heading,
      chapNum,
      level: levelFilter && levelFilter !== 'all' ? levelFilter : undefined,
    }));
  }

  const chapEntry = chapNum ? buildChapterNote(chapNum, { hsCode: maMucTieu, full: muonFull }) : null;
  const content = chapEntry ? chapEntry.noteVi : null;
  if (!chapEntry) {
    return res.status(404).json({
      found: false,
      chapter: Number.isFinite(parsedChap) ? parsedChap : null,
      message: `Dữ liệu kho luật gốc không có Chương ${chapNum || String(chapter || heading || hs || '').trim()}.`,
    });
  }

  const chain = maMucTieu ? buildNoteChain(maMucTieu, { full: muonFull }) : null;
  const chEnt = chain && chain.find((e) => e.level === 'CHAPTER');
  if (chEnt && content && chEnt.noteVi === content) {
    chEnt.noteVi = null;
    chEnt.ghiChu = 'Toàn văn Chú giải Chương nằm ở trường `content` — không lặp lại ở đây.';
  }

  const fullUrl = urlFullTheoThamSo({ hsCode, heading: headingCode || heading, chapNum });
  const nutLuat = tatNutLuat
    ? []
    : chuanNutLuatTheoCheDo(
        nutLuatCho({ chapter: chapNum, heading: headingCode || heading, hs: maMucTieu, full: muonFull }),
        muonFull,
      );
  let payload = {
    found: true,
    chapter: parsedChap,
    hsCode: maMucTieu,
    ...(batGon ? { gon: true } : {}),
    content,
    coverage: notesCoverage(maMucTieu || String(chapNum).padStart(2, '0')),
    sen: maMucTieu ? senChoMaNotes(maMucTieu) : null,
    chain,
    nutLuat,
    ...(tatNutLuat ? { nutLuatAn: true, nutLuatDayDu: fullUrl } : (!muonFull ? { nutLuatDayDu: fullUrl } : {})),
    source: chapEntry.sourceDocument || 'Kho luật gốc HS 2022 (chuong.jsonl)',
  };
  return res.status(200).json(apDungGioiHan(payload, { muonFull, batGon, hsCode: maMucTieu, heading: headingCode || heading, chapNum }));
};
