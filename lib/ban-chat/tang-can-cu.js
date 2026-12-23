// lib/ban-chat/tang-can-cu.js — suy LỚP CĂN CỨ của một câu trích trong sổ tay từ ô `nguon` (ADR-0023 mục 4). Tất định, 0 LLM.
//
// Không đặt thang mới: dùng đúng ba lớp của kho luật gốc (docs/mong/khuon-nut-luat.md) — LUAT, HUONG_DAN, TIEN_LE —
// và bảng đổi mã có sẵn (lib/do-thi/doi-ma-nguon.js) để tìm nút luật mà câu trích thật sự nằm trong đó.
// Vì sao không dò theo tiền tố: cùng tiền tố `chNN.chuong` có câu là chú giải pháp lý (LUAT), có câu là khái quát
// của chú giải chi tiết (HUONG_DAN), có câu không còn thấy trong bản 2022 (LUAT_CU). Tiền tố chỉ là đường lùi.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { doiMaNguon } = require('../do-thi/doi-ma-nguon.js');

const THU_MUC_LUAT_GOC = path.join(__dirname, '..', '..', 'data', 'luat-goc');
const KHO_CO_LOP = ['gir', 'chuong', 'bieu', 'phan', 'phan-nhom', 'sen', 'nhom'];

// Tầng quan điểm của kho oz-wiki-plhq (wiki/summary/dong-bo-quan-diem-phan-loai.md) ứng với từng lớp.
const TANG_WIKI = Object.freeze({ LUAT: 2, HUONG_DAN: 1, VAN_BAN_CHUYEN_NGANH: 3, TIEN_LE: 4 });

// Đường lùi theo tiền tố, chỉ dùng khi bảng đổi mã không định vị được câu trích.
const LUI_THEO_TIEN_TO = [
  [/^tax\.\d{6,8}$/, 'LUAT', 'bieu'],
  [/^tieuDe\.\d{4,8}(?:~r\d+)?$/, 'LUAT', 'bieu'],
  [/^tuongUng\.\d{8}$/, 'LUAT', 'bieu'],
  [/^wco\.\d{4,6}$/, 'LUAT', 'hs-wco-en'],
  [/^wco-op\.\d{6}\.\d{1,3}$/, 'HUONG_DAN', 'wco-op'],
  [/^sen\.\d{4,8}$/, 'HUONG_DAN', 'sen'],
  [/^nhom\d{4}\.nhom$/, 'HUONG_DAN', 'nhom'],
  [/^nhom\d{4}\.(?:phan_biet|tinh_chat)$/, 'AI_GIAI_THICH', null],
  [/^vb\.[a-z0-9-]{1,60}\.[a-z0-9]{1,12}$/, 'VAN_BAN_CHUYEN_NGANH', 'van-ban-chuyen-nganh'],
];

let _lop = null;
function napLopNut() {
  if (_lop) return _lop;
  _lop = new Map();
  for (const kho of KHO_CO_LOP) {
    const tep = path.join(THU_MUC_LUAT_GOC, `${kho}.jsonl`);
    if (!fs.existsSync(tep)) continue;
    for (const dong of fs.readFileSync(tep, 'utf8').split('\n')) {
      if (!dong.trim()) continue;
      const n = JSON.parse(dong);
      _lop.set(n.id, n.lop);
    }
  }
  return _lop;
}
function datLai() { _lop = null; }

/**
 * @param {string} nguon mã nguồn kiểu cũ của sổ tay (`tax.85171300`, `nhom8517.nhom`, `ch85.chuong`, …)
 * @param {string} [trich] câu trích đi kèm
 * @returns {{lop:'LUAT'|'HUONG_DAN'|'LUAT_CU'|'AI_GIAI_THICH'|'VAN_BAN_CHUYEN_NGANH'|'KHONG_RO', kho:string|null,
 *            idNut:string|null, suyTu:'BANG_DOI_MA'|'TIEN_TO'|null, tangWiki:number|null}}
 */
function tangCanCu(nguon, trich) {
  const rong = { lop: 'KHONG_RO', kho: null, idNut: null, suyTu: null, tangWiki: null };
  if (typeof nguon !== 'string' || !nguon) return rong;
  const r = doiMaNguon(nguon, trich);
  if (r.trangThai === 'DOI') {
    const lop = napLopNut().get(r.idMoi);
    if (lop) return { lop, kho: r.kho, idNut: r.idMoi, suyTu: 'BANG_DOI_MA', tangWiki: TANG_WIKI[lop] || null };
  }
  if (r.trangThai === 'LUAT_CU') return { lop: 'LUAT_CU', kho: null, idNut: null, suyTu: 'BANG_DOI_MA', tangWiki: null };
  for (const [re, lop, kho] of LUI_THEO_TIEN_TO) {
    if (re.test(nguon)) return { lop, kho, idNut: null, suyTu: 'TIEN_TO', tangWiki: TANG_WIKI[lop] || null };
  }
  return rong;
}

module.exports = { tangCanCu, datLai, TANG_WIKI };
