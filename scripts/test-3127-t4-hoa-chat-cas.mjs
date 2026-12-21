#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-3127-t4-hoa-chat-cas.mjs — Kiểm chứng lô mẫu khảo sát EU ECICS + PubChem CAS (#3127 T4).
 *
 * Tất định, ngoại tuyến, 0 lượt LLM, 0 gọi mạng, 0 byte 0x25, tuân thủ ADR-0005 (chỉ tới HS 6 số tham chiếu).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const GOC = path.resolve(path.dirname(__filename), '..');
const { kiemCasMod10 } = require(path.join(GOC, 'lib/hoa-chat-nd24.js'));

const TEP_BAO_CAO = path.join(GOC, 'docs/nghien-cuu/3127-t4-ecics-pubchem-cas.md');
const TEP_MAU = path.join(GOC, 'data/buoc-0/tham-chieu-cas/ecics-pubchem-mau-28-29.jsonl');
const TAX_DATA = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
const HS6_TRONG_BIEU = new Set(Object.keys(TAX_DATA.items || TAX_DATA).map((k) => k.slice(0, 6)));

const RE_HS6 = /^\d{6}$/;
const RE_HS8_BAT_KY = /(?<![0-9])\d{8}(?![0-9])/;

export function kiemBanGhiHoaChat(r) {
  if (!r || typeof r !== 'object') return 'KHONG_PHAI_DOI_TUONG';
  if (!/^cas-2829-\d{3}$/.test(String(r.id || ''))) return 'ID_KHONG_HOP_LE';
  if (r.chuong !== '28' && r.chuong !== '29') return 'CHUONG_KHONG_HOP_LE';
  if (!kiemCasMod10(String(r.soCas || ''))) return 'CAS_SAI_MOD10';
  if (!Number.isInteger(r.pubchemCid) || r.pubchemCid <= 0) return 'PUBCHEM_CID_THIEU';
  if (!r.tenChuanEn || !r.tenChuanVi || !r.congThuc) return 'THIEU_TEN_CHUAN';
  if (!Array.isArray(r.tenDongNghia) || r.tenDongNghia.length < 3) return 'THIEU_DONG_NGHIA';
  if (!RE_HS6.test(String(r.hs6ThamChieu || '')) || !r.hs6ThamChieu.startsWith(r.chuong)) return 'HS6_KHONG_HOP_LE';
  if (!HS6_TRONG_BIEU.has(r.hs6ThamChieu)) return 'HS6_KHONG_CO_TRONG_BIEU_THUE';
  if (r.khongAnhXa8SoVn !== true) return 'THIEU_CO_CAM_ANH_XA_8_SO';
  if ('maHs8So' in r || 'hs8' in r || 'hs8So' in r || RE_HS8_BAT_KY.test(String(r.hs6ThamChieu))) return 'VI_PHAM_ADR_0005_MA_8_SO';
  if (!Array.isArray(r.nguonKiemChung) || r.nguonKiemChung.length < 2) return 'THIEU_NGUON_KIEM_CHUNG';
  if (!r.nguonKiemChung.some((u) => /^https:\/\/pubchem\.ncbi\.nlm\.nih\.gov\/compound\/\d+$/.test(u))) return 'URL_PUBCHEM_KHONG_HOP_LE';
  return null;
}

let xanh = 0;
let do_ = 0;
function check(ten, ok, chiTiet) {
  if (ok) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    console.log(`FAIL ${ten}${chiTiet !== undefined ? ` — ${JSON.stringify(chiTiet).slice(0, 280)}` : ''}`);
  }
}

check('tồn tại báo cáo khảo sát và tập mẫu JSONL', fs.existsSync(TEP_BAO_CAO) && fs.existsSync(TEP_MAU));

const dsTepKiem = [TEP_BAO_CAO, TEP_MAU, __filename];
const coByte0x25 = dsTepKiem.filter((t) => fs.readFileSync(t).includes(0x25));
check('0 byte phần trăm ASCII (0x25) trên cả 3 tệp PR #3127 T4', coByte0x25.length === 0, coByte0x25);

const dong = fs.readFileSync(TEP_MAU, 'utf8').trim().split(/\r?\n/).filter(Boolean).map((s) => JSON.parse(s));
check('số lượng mẫu hóa chất thuộc dải 30–50 (40 chất)', dong.length >= 30 && dong.length <= 50 && dong.length === 40, dong.length);

const c28 = dong.filter((r) => r.chuong === '28').length;
const c29 = dong.filter((r) => r.chuong === '29').length;
check('phân bổ đều Chương 28 và Chương 29 (20 chất + 20 chất)', c28 === 20 && c29 === 20, { c28, c29 });

const loiTungDong = dong.map((r) => ({ id: r.id, loi: kiemBanGhiHoaChat(r) })).filter((x) => x.loi !== null);
check('40/40 bản ghi đạt Mod-10 CAS, PubChem CID, HS6 trong tax.json và chuẩn ADR-0005', loiTungDong.length === 0, loiTungDong.slice(0, 5));

const tapId = new Set(dong.map((r) => r.id));
const tapCas = new Set(dong.map((r) => r.soCas));
check('id và soCas duy nhất 100 phần (40/40)', tapId.size === dong.length && tapCas.size === dong.length, { ids: tapId.size, cas: tapCas.size });

// Ca thử ngược chống giả (ADR-0005 & Mod-10)
const mauChuan = dong[0];
check('ca ngược 1: bắt đỏ CAS sai checksum Mod-10', kiemBanGhiHoaChat({ ...mauChuan, soCas: '7664-93-0' }) === 'CAS_SAI_MOD10');
check('ca ngược 2: bắt đỏ trường hoặc mã HS 8 số (ADR-0005)', kiemBanGhiHoaChat({ ...mauChuan, hs6ThamChieu: '28070000' }) === 'HS6_KHONG_HOP_LE'
  && kiemBanGhiHoaChat({ ...mauChuan, maHs8So: '28070000' }) === 'VI_PHAM_ADR_0005_MA_8_SO');
check('ca ngược 3: bắt đỏ HS 6 số không tồn tại trong data/tax.json', kiemBanGhiHoaChat({ ...mauChuan, hs6ThamChieu: '289999' }) === 'HS6_KHONG_CO_TRONG_BIEU_THUE');

console.log(`\n${xanh}/${xanh + do_} passed, ${do_} failed`);
process.exit(do_ > 0 ? 1 : 0);
