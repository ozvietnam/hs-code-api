#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Khoá hồi quy #3080 PR 1 — ten-khac-8516.json (8516.60.10 Nồi nấu cơm / nồi cơm điện)
 * và ten-khac-6404.json (6404.19.10 mũi giày được gắn bảo vệ / mũi bảo vệ).
 * Thuần tất định, 0 LLM, không mạng.
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { kiemCongAnhEm } from './cong-anh-em.mjs';

const require = createRequire(import.meta.url);
const st = require('../lib/so-tay-gates.js');
const hts = require('../lib/hoi-theo-so-tay.js');
const DK = require('../lib/dieu-kien-so.js');

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${name}: ${e?.message || e}`);
  }
}

check('1a. kiemCongAnhEm("8516") dat 0 vi pham', () => {
  const r = kiemCongAnhEm('8516');
  assert.equal(r.viPham.length, 0, JSON.stringify(r.viPham));
});

check('1b. kiemCongAnhEm("6404") dat 0 vi pham', () => {
  const r = kiemCongAnhEm('6404');
  assert.equal(r.viPham.length, 0, JSON.stringify(r.viPham));
});

check('2a. Ca 2 duong tinh: noi com dien 700W 220V chotDong8 ra 85166010', () => {
  const r = st.chotDong8({ hs: '851660', productText: 'nồi cơm điện dùng cho gia đình, 700W, 220V' });
  assert.equal(r.checked, true);
  assert.equal(r.ketQua, 'CHOT');
  assert.equal(r.hs, '85166010');
});

check('2b. Ca 2 hoiTheoSoTay khong con sinh cau hoi la_85166010 hay truong khai congSuat/dienAp', () => {
  const prev = process.env.HS_HOI_THEO_SO_TAY;
  process.env.HS_HOI_THEO_SO_TAY = 'on';
  try {
    const out = hts.apDung(
      {
        status: 'NEED_FACTS',
        results: [{ hs: '851660', confidence: 60 }],
        missingStructured: [{ key: 'power', labelVi: 'Công suất', questionVi: 'Công suất?' }],
        nextAction: { type: 'ASK_USER', questions: [{ fact: 'tenLoai', questionVi: 'Có phải nồi nấu cơm?' }] },
      },
      { rawAttrs: { tenHang: 'nồi cơm điện dùng cho gia đình, 700W, 220V' } },
    );
    const qs = out.nextAction?.questions || [];
    assert.equal(qs.some((q) => q.khoa === 'la_85166010'), false, JSON.stringify(qs));
    assert.equal(out.hoiTheoSoTay?.lyDo, 'may-chot-duoc-dong');
  } finally {
    if (prev == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = prev;
  }
});

check('2c. Ca nguoc bat buoc: "noi dien da nang" van phai hoi la_85166010 ("Noi nau com")', () => {
  for (const moTa of ['nồi điện đa năng', 'nồi điện đa năng dùng cho gia đình, 700W, 220V']) {
    const cd = st.chotDong8({ hs: '851660', productText: moTa });
    assert.equal(cd.ketQua, 'KHONG_THE_CHOT', moTa);
    const prev = process.env.HS_HOI_THEO_SO_TAY;
    process.env.HS_HOI_THEO_SO_TAY = 'on';
    try {
      const out = hts.apDung(
        {
          status: 'NEED_FACTS',
          results: [{ hs: '851660', confidence: 60 }],
          missingStructured: [],
          nextAction: { type: 'ASK_USER', questions: [{ fact: 'loai', questionVi: 'Loại nồi?' }] },
        },
        { rawAttrs: { tenHang: moTa } },
      );
      const qs = out.nextAction?.questions || [];
      assert.equal(qs.some((q) => q.khoa === 'la_85166010'), true, JSON.stringify(qs));
    } finally {
      if (prev == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = prev;
    }
  }
});

check('2d. Ca nguoc 8516.60 khac & phu dinh: "noi nau cham" / "lo nuong dien" khong THOA; "khong phai noi com dien" chot 85166090', () => {
  for (const moTa of ['nồi nấu chậm dùng điện cho gia đình', 'lò nướng điện để bàn 30L', 'bếp hồng ngoại gia dụng']) {
    const dg = DK.danhGiaTuChu({ fact: 'tenLoai', op: 'TEN_LOAI', value: 'Nồi nấu cơm' }, moTa, '85166010');
    assert.notEqual(dg.trangThai, 'THOA', `${moTa} => ${JSON.stringify(dg)}`);
  }
  const cdPhuDinh = st.chotDong8({ hs: '851660', productText: 'nồi hấp điện, không phải nồi cơm điện' });
  assert.equal(cdPhuDinh.ketQua, 'LOAI_KHAC');
  assert.equal(cdPhuDinh.hs, '85166090');
});

check('3a. 640419 phu dinh: "khong co mui bao ve" chot LOAI_KHAC 64041990', () => {
  const r = st.chotDong8({ hs: '640419', productText: 'giày đế cao su mũ vải | Bổ sung: không có mũi bảo vệ' });
  assert.equal(r.ketQua, 'LOAI_KHAC');
  assert.equal(r.hs, '64041990');
});

check('3b. 640419 khang dinh: "co mui bao ve" chot CHOT 64041910', () => {
  const r = st.chotDong8({ hs: '640419', productText: 'giày vải đế cao su có mũi bảo vệ chống va đập' });
  assert.equal(r.ketQua, 'CHOT');
  assert.equal(r.hs, '64041910');
});

check('3c. Ca nguoc 640419: chua neu mui bao ve thi van hoi la_64041910', () => {
  const qs = hts.cauDong8({ h4: '6404', maXet: '640419', text: 'giày đế cao su mũ vải' });
  assert.equal(qs.some((q) => q.key === 'la_64041910'), true, JSON.stringify(qs));
});

console.log(`test-3080-ten-khac-8516-6404: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
