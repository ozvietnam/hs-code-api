'use strict';
/**
 * lib/loai-khac-products.js — tên hàng THẬT (từ tờ khai đã khai) cho các mã "Loại khác".
 * Trước 23/12/2026 kho này còn 10.354 câu máy bịa từ khuôn, sai cả loại hàng ("Bò thịt giống Brahman sống" cho mã thịt lợn 02031900); đã xoá.
 */
const fs = require('fs');
const path = require('path');
const { taxData } = require('./data');

const DATA_PATH = path.join(process.cwd(), 'data', 'loai-khac-products.jsonl');
let _db = null; // { [hs8]: tenHang[] }

function loadDb() {
  if (_db) return _db;
  _db = {};
  for (const line of fs.existsSync(DATA_PATH) ? fs.readFileSync(DATA_PATH, 'utf8').split('\n') : []) {
    if (!line.trim()) continue;
    const { hs, tenHang } = JSON.parse(line);
    (_db[hs] ||= []).push(tenHang);
  }
  return _db;
}

/** Tên hàng thật cho mã "Loại khác". Rỗng = chưa có tờ khai nào, không phải mã không có hàng. */
const getProducts = (hs, limit = 8) => (loadDb()[hs] || []).slice(0, limit);

/** Mã 8 số có tên dòng chứa "Loại khác" trong biểu thuế hiện hành. */
const isLoaiKhac = (hs) => /loại khác/i.test(taxData[hs]?.vn || '');

/** Quy mô kho: số mã "Loại khác", số mã đã có tên hàng thật, số tên. */
function getStatsSummary() {
  const ds = Object.values(loadDb());
  return { totals: { codes: Object.keys(taxData).filter((hs) => hs.length === 8 && isLoaiKhac(hs)).length, codesWithProducts: ds.length, products: ds.reduce((a, x) => a + x.length, 0) } };
}

module.exports = { getProducts, isLoaiKhac, getStatsSummary };
