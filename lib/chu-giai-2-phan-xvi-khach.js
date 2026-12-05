// lib/chu-giai-2-phan-xvi-khach.js — Đường khách Chú giải 2 Phần XVI (#2586, ADR-0004 & ADR-0005).
//
// Chỉ đọc bảng tĩnh data/luat/chu-giai-2-phan-xvi.json qua dataReadPath() và nạp nguyên văn luật cho LLM
// khi cờ HS_CHU_GIAI_2_PHAN_XVI bật và vòng 1 xác định bản chất hàng là bộ phận.
// KHÔNG dùng regex hay từ khoá để máy đoán bộ phận hoặc tự chọn mã HS thay LLM.
'use strict';

const fs = require('fs');
const { dataReadPath } = require('./data-paths');
const { loadJson } = require('./data-cache');

let _cacheBang = null;

/**
 * Đọc công tắc L1 HS_CHU_GIAI_2_PHAN_XVI (mặc định TẮT).
 * Chỉ on / 1 / true / yes mới bật.
 * @returns {boolean}
 */
function bat() {
  return /^(on|1|true|yes)$/i.test(String(process.env.HS_CHU_GIAI_2_PHAN_XVI || '').trim());
}

/**
 * Đọc bảng nguyên văn Chú giải 2 Phần XVI từ data/luat/chu-giai-2-phan-xvi.json qua dataReadPath().
 * @returns {object}
 */
function taiBang() {
  if (_cacheBang) return _cacheBang;
  const raw = fs.readFileSync(dataReadPath('luat', 'chu-giai-2-phan-xvi.json'), 'utf8');
  _cacheBang = JSON.parse(raw);
  return _cacheBang;
}

/** Xoá cache bảng (phục vụ test cô lập dữ liệu). */
function datLaiCache() {
  _cacheBang = null;
}

/**
 * Đọc bản chất bộ phận từ kết quả vòng 1 do LLM tự phân tích (không đoán bằng từ khoá).
 * @param {object} r1
 * @returns {boolean}
 */
function laBoPhanTuVong1(r1) {
  const p = r1?.product;
  if (!p || typeof p !== 'object') return false;
  const banChat = String(p.banChatBoPhan || '').trim().toUpperCase();
  if (banChat === 'BO_PHAN') return true;
  if (banChat === 'MAY_HOAN_CHINH' || banChat === 'KHAC') return false;
  const form = String(p.form || '').normalize('NFC').trim().toLowerCase();
  return form === 'bộ phận';
}

const PHU_LUC_R1 = `BỔ SUNG BẢN CHẤT BỘ PHẬN (bắt buộc trong đối tượng "product"):
- Thêm trường "banChatBoPhan" vào "product" với đúng một trong ba giá trị:
  "BO_PHAN" (bộ phận, linh kiện, phụ tùng, chi tiết dùng để lắp vào máy hoặc thiết bị),
  "MAY_HOAN_CHINH" (máy móc, thiết bị hoàn chỉnh hoặc chưa hoàn chỉnh hoạt động độc lập),
  "KHAC" (không phải máy móc hay bộ phận của máy).`;

const PHU_LUC_R2 = `VẾT BẮT BUỘC CHO BỘ PHẬN PHẦN XVI ("vetChuGiai2PhanXVI" — phải xét ĐÚNG THỨ TỰ, KHÔNG được bỏ bước):
Thêm trường "vetChuGiai2PhanXVI" vào JSON đầu ra gồm các bước tuần tự sau:
- "buoc1LoaiTru": {"daXet":true,"apDung":true|false,"diem":"1(a)..1(q) hoặc mở đầu CG2 nếu bị loại, không thì null","nhomDich":"nhóm chuyển sang hoặc null","nguon":"84.phan (hoặc 84.chuong/85.chuong/73.phan)","trich":"câu trích NGUYÊN VĂN từ văn bản luật trong hồ sơ"}
- "buoc2a": (BẮT BUỘC khi buoc1LoaiTru.apDung=false; KHÔNG được nhảy sang 2b/2c khi chưa xét 2a) {"daXet":true,"apDung":true|false,"nhomDich":"nhóm 4 số định danh riêng nếu apDung=true, không thì null","nguon":"84.phan hoặc <nhom>.ten_nhom","trich":"câu trích NGUYÊN VĂN Chú giải 2(a) hoặc lời nhóm định danh riêng"}
- "buoc2b": (BẮT BUỘC khi buoc2a.apDung=false) {"daXet":true,"apDung":true|false,"nhomDich":"nhóm bộ phận 2(b) hoặc nhóm máy chủ nếu apDung=true, không thì null","nguon":"84.phan hoặc <nhom>.ten_nhom","trich":"câu trích NGUYÊN VĂN Chú giải 2(b) hoặc lời nhóm bộ phận"}
- "buoc2c": (BẮT BUỘC khi buoc2b.apDung=false) {"daXet":true,"apDung":true|false,"nhomDich":"8487 hoặc 8548 nếu apDung=true, không thì null","nguon":"84.phan hoặc 8487.ten_nhom/8548.ten_nhom","trich":"câu trích NGUYÊN VĂN Chú giải 2(c) hoặc nhóm 84.87/85.48"}
Mọi trường "trich" phải chép NGUYÊN VĂN từ văn bản luật đã cung cấp (tối thiểu 6 ký tự).
Khi decision là "HOI" do thiếu dữ kiện ở bước buoc2a/buoc2b thì đặt "vetChuGiai2PhanXVI": null; còn khi decision là "CHOT" thì bắt buộc ghi đầy đủ tuần tự buoc1LoaiTru -> buoc2a -> buoc2b -> buoc2c.`;

const sachMotDong = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * Dựng khối ngữ cảnh Chú giải 2 Phần XVI + loại trừ Chú giải 1 Phần XVI (nguyên văn) cho gói vòng 2.
 * Chỉ gọi khi HS_CHU_GIAI_2_PHAN_XVI bật và vòng 1 xác định hàng là bộ phận.
 * @param {object} r1
 * @returns {string}
 */
function khoiVong2(r1) {
  if (!laBoPhanTuVong1(r1)) return '';
  const bang = taiBang();
  const lines = [];
  lines.push('CHÚ GIẢI 2 PHẦN XVI — QUY TẮC BẮT BUỘC CHO BỘ PHẬN MÁY (data/luat/chu-giai-2-phan-xvi.json, xét đúng thứ tự 1 → 2a → 2b → 2c):');
  lines.push(`1) Nguyên văn Chú giải 2 Phần XVI [nguon: ${bang.nguonGoc?.khoa || '84.phan'}]:`);
  lines.push(String(bang.nguonGoc?.nguyenVan || '').trim());

  const loaiTru = Array.isArray(bang.loaiTruTruocKhiXet) ? bang.loaiTruTruocKhiXet : [];
  const cg1Pxvi = loaiTru.filter((m) => m.nhomLoaiTru === 'CHU_GIAI_1_PHAN_XVI');
  if (cg1Pxvi.length) {
    lines.push('\n2) Bảng loại trừ Chú giải 1 Phần XVI (soát trước khi vào 2a → 2b → 2c):');
    for (const m of cg1Pxvi) {
      const dich = Array.isArray(m.chuyenSang) && m.chuyenSang.length ? m.chuyenSang.join(', ') : '';
      lines.push(`- ${m.diem} [nguon: ${m.trich?.khoa || '84.phan'}] (→ ${dich}): ${sachMotDong(m.trich?.nguyenVan)}`);
      if (m.trichBoSung?.nguyenVan) {
        lines.push(`  Bổ sung [nguon: ${m.trichBoSung.khoa}]: ${sachMotDong(m.trichBoSung.nguyenVan)}`);
      }
    }
  }

  const dau5 = loaiTru.filter((m) => m.nhomLoaiTru === 'CHU_GIAI_2_DAU_5_NHOM');
  if (dau5.length) {
    const dauTrich = dau5[0]?.trichBoSung;
    lines.push(`\n3) Ngoại trừ mở đầu Chú giải 2 (5 nhóm 84.84, 85.44, 85.45, 85.46, 85.47 — phân loại theo chất liệu cấu thành) [nguon: ${dauTrich?.khoa || '84.phan'}]:`);
    if (dauTrich?.nguyenVan) lines.push(sachMotDong(dauTrich.nguyenVan));
  }

  const m2b84 = bang.nhom2bBoPhanTheoChuong?.['84'] || [];
  const m2b85 = bang.nhom2bBoPhanTheoChuong?.['85'] || [];
  const m2bTatCa = [...m2b84, ...m2b85];
  if (m2bTatCa.length) {
    lines.push('\n4) Các nhóm bộ phận chuyên dùng 2(b) và phần còn lại 2(c) (nguyên văn tên nhóm):');
    for (const m of m2bTatCa) {
      lines.push(`- [${m.vaiTro} | nguon: ${m.nhom}.ten_nhom]: ${sachMotDong(m.tenNhom)}`);
    }
  }

  return lines.join('\n');
}

/**
 * Dựng từ điển nguonVanBan phục vụ kiemVetChuGiai2PhanXVI() kiểm trích nguyên văn.
 * @param {{headings?: string[], taxData?: Record<string, object>}} [thamSo]
 * @returns {Record<string, string>}
 */
function taoNguonVanBan({ headings = [], taxData = null } = {}) {
  const bang = taiBang();
  const map = {};
  const them = (khoa, text) => {
    const k = String(khoa || '').trim();
    const t = String(text || '').trim();
    if (!k || !t) return;
    map[k] = map[k] ? `${map[k]}\n${t}` : t;
  };

  them(bang.nguonGoc?.khoa || '84.phan', bang.nguonGoc?.nguyenVan);
  for (const m of bang.loaiTruTruocKhiXet || []) {
    them(m.trich?.khoa, m.trich?.nguyenVan);
    them(m.trichBoSung?.khoa, m.trichBoSung?.nguyenVan);
  }
  for (const m of bang.nhom2aDinhDanhRieng || []) {
    them(`${m.nhom}.ten_nhom`, m.tenNhom);
    them(m.trich?.khoa || `${m.nhom}.nhom`, m.trich?.nguyenVan);
    for (const lr of m.loaiTruRieng || []) them(lr.trich?.khoa || `${m.nhom}.nhom`, lr.trich?.nguyenVan);
  }
  for (const ch of ['84', '85']) {
    for (const m of bang.nhom2bBoPhanTheoChuong?.[ch] || []) {
      them(`${m.nhom}.ten_nhom`, m.tenNhom);
      them(m.trich?.khoa || `${m.nhom}.nhom`, m.trich?.nguyenVan);
      them(m.trichBoSung?.khoa, m.trichBoSung?.nguyenVan);
      for (const lr of m.loaiTruRieng || []) them(lr.trich?.khoa || `${m.nhom}.nhom`, lr.trich?.nguyenVan);
    }
  }

  let cgh = null;
  try { cgh = loadJson(dataReadPath('chu-giai-heading.json'), {}); } catch { cgh = {}; }
  const tapNhom = new Set((headings || []).map((h) => String(h || '').replace(/\D/g, '').slice(0, 4)).filter((h) => h.length === 4));
  for (const h4 of tapNhom) {
    const h = cgh?.[h4];
    if (h) {
      them(`${h4}.ten_nhom`, h.ten_nhom);
      them(`${h4}.nhom`, [h.ten_nhom, h.nhom, h.bao_gom, h.khong_bao_gom, h.loai_tru].filter(Boolean).join('\n'));
    }
    if (taxData) {
      const dong = Object.keys(taxData)
        .filter((k) => k.startsWith(h4))
        .map((k) => `${k} ${taxData[k]?.vn || ''}`.trim())
        .join('\n');
      if (dong) them(`tax.${h4}`, dong);
    }
  }

  return map;
}

module.exports = {
  bat,
  taiBang,
  datLaiCache,
  laBoPhanTuVong1,
  PHU_LUC_R1,
  PHU_LUC_R2,
  khoiVong2,
  taoNguonVanBan,
};
