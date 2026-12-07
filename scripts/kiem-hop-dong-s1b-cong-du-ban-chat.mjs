#!/usr/bin/env node
/**
 * Cổng máy kiểm hợp đồng S1b: Thước "Nhắm Mắt Vẽ Hàng" & Trần Bậc Mở Dần ở Bước 0 (ADR-0016).
 *
 * Chặng 1 (luôn chạy):
 *   - Kiểm đủ 5 tệp ADR / hợp đồng / mẫu / phiếu việc / cổng test không chứa ký tự phần trăm và không nhắc cờ HS_* lạ.
 *   - Kiểm hợp đồng khai báo đủ 4 nét hình dung (chatLieu, dangTonTaiKichThuoc, congDung, cachLamViec),
 *     3 trạng thái trần bậc, choPhepTimUngVien và goiYBoSungMoTaHaiQuan.
 *   - Kiểm >= 8 ca mẫu trong docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json, mọi hsThamChieu có trong data/tax.json,
 *     mọi idCau có thật trong data/luat-goc/, và xác minh các ca đủ bản chất 2-4 số KHÔNG bị chặn cổ chai ở Bước 0.
 *
 * Chặng 2 (tự bật khi dev đã tạo lib/tri-thuc/cong-ban-chat-b0.js):
 *   - Gọi thật danhGiaDuBanChatB0(ca.dauVao) và kiểm đối chứng 8 ca mẫu.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { GOC, doc, docJson, co, boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s1b-cong-du-ban-chat');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const NAM_TEP_S1B = [
  'docs/decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md',
  'docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md',
  'docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json',
  'docs/giao-viec/mui-s1b-cong-du-ban-chat-b0.md',
  'scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs',
];

for (const tep of NAM_TEP_S1B) {
  kiem(`Chặng 1: tồn tại tệp ${tep}`, co(tep));
}

const bangCo = docJson('data/luat/bang-co.json');
const coHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

for (const tep of NAM_TEP_S1B) {
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`Chặng 1: ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)]
    .map((m) => m[0])
    .filter((ten) => !coHopLe.has(ten));
  kiem(
    `Chặng 1: ${tep} không nhắc cờ HS_* viết hoa ngoài bang-co.json`,
    coLa.length === 0,
    coLa.length ? `cờ lạ: ${[...new Set(coLa)].join(', ')}` : ''
  );
}

const hopDongMd = doc('docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md');
const bonNet = ['chatLieu', 'dangTonTaiKichThuoc', 'congDung', 'cachLamViec'];
const dauRaChuan = [
  'danhGiaDuBanChatB0',
  'trangThaiBanChat',
  'bonNetHinhDung',
  'veDuocSanPham',
  'tranBacChoPhep',
  'choPhepTimUngVien',
  'cauTruyVanCuaA',
  'cauHoiMoCua4So',
  'goiYBoSungMoTaHaiQuan',
  'RONG_CA_HAI_BAN_CHAT',
  'DU_DINH_HUONG_2_4_SO',
  'DU_MO_TA_CHUAN_HAI_QUAN',
];
kiem(
  'Chặng 1: hợp đồng khai báo đủ 4 nét hình dung, trần bậc mở dần và cấu trúc đầu ra chuẩn',
  [...bonNet, ...dauRaChuan].every((x) => hopDongMd.includes(x))
);

const phieuViecMd = doc('docs/giao-viec/mui-s1b-cong-du-ban-chat-b0.md');
kiem(
  'Chặng 1: phiếu việc đủ chuẩn ADR-0036, OZV-810, worktree add và danh-sach-test.txt',
  ['ADR-0036', 'OZV-810', 'git worktree add', 'scripts/danh-sach-test.txt', 'lib/tri-thuc/cong-ban-chat-b0.js']
    .every((x) => phieuViecMd.includes(x))
);

const mauJson = docJson('docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json');
const dsMau = mauJson.mau || [];
kiem('Chặng 1: mau/s1b-cong-du-ban-chat-buoc-0.json có ít nhất 8 ca mẫu', dsMau.length >= 8, `hiện có ${dsMau.length}`);
kiem(
  'Chặng 1: tên các ca mẫu không trùng lặp',
  new Set(dsMau.map((m) => m.ten)).size === dsMau.length
);

const tax = docJson('data/tax.json');
function napTapIdLuatGoc() {
  const ids = new Set();
  const thuMucGoc = path.join(GOC, 'data/luat-goc');
  const duyet = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        duyet(p);
      } else if (e.name.endsWith('.jsonl')) {
        for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line);
            if (obj.id) ids.add(obj.id);
          } catch {
            // bỏ qua dòng lỗi cú pháp
          }
        }
      }
    }
  };
  duyet(thuMucGoc);
  return ids;
}

const tapIdLuatGoc = napTapIdLuatGoc();
kiem('Chặng 1: nạp được danh mục idCau từ data/luat-goc/', tapIdLuatGoc.size > 10000);

const TRANG_THAI_HOP_LE = new Set([
  'RONG_CA_HAI_BAN_CHAT',
  'DU_DINH_HUONG_2_4_SO',
  'DU_MO_TA_CHUAN_HAI_QUAN',
]);
const BAC_HOP_LE = new Set([0, 2, 4, 8]);
const hsThieu = [];
const idCauThieu = [];

for (const ca of dsMau) {
  const kv = ca.kyVong || {};
  kiem(
    `Chặng 1: ca ${ca.ten} có trangThaiBanChat, tranBacChoPhep hợp lệ và khongChotMaHsTaiB0=true`,
    TRANG_THAI_HOP_LE.has(kv.trangThaiBanChat) &&
      BAC_HOP_LE.has(kv.tranBacChoPhep) &&
      ca.khongChotMaHsTaiB0 === true
  );
  if (kv.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT') {
    kiem(
      `Chặng 1: ca rỗng cả hai bản chất ${ca.ten} dừng ở trần 0 (choPhepTimUngVien=false, cauTruyVanCuaA=null)`,
      kv.tranBacChoPhep === 0 && kv.choPhepTimUngVien === false && kv.cauTruyVanCuaA === null
    );
  } else {
    kiem(
      `Chặng 1: ca ${ca.ten} không bị chặn cổ chai ở Bước 0 (choPhepTimUngVien=true, tranBacChoPhep>=2)`,
      kv.choPhepTimUngVien === true &&
        kv.tranBacChoPhep >= 2 &&
        typeof kv.cauTruyVanCuaA === 'string' &&
        kv.cauTruyVanCuaA.trim().length > 0
    );
  }
  for (const hs of ca.hsThamChieu || []) {
    if (!/^\d{8}$/.test(hs) || !tax[hs]) hsThieu.push(`${ca.ten}:${hs}`);
  }
  for (const id of ca.idCau || []) {
    if (!tapIdLuatGoc.has(id)) idCauThieu.push(`${ca.ten}:${id}`);
  }
}

const ca05 = dsMau.find((m) => m.ten === 's1b-05');
kiem(
  'Chặng 1: ca s1b-05 (động cơ thiếu công suất W) mở thông vào 85.01 với tranBacChoPhep=8',
  ca05?.kyVong?.choPhepTimUngVien === true && ca05?.kyVong?.tranBacChoPhep === 8
);

const ca07 = dsMau.find((m) => m.ten === 's1b-07');
kiem(
  'Chặng 1: ca s1b-07 (đủ 4 nét Nhắm mắt vẽ hàng) đạt veDuocSanPham=true',
  ca07?.kyVong?.veDuocSanPham === true && ca07?.kyVong?.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN'
);

kiem('Chặng 1: mọi mã HS 8 số trong hsThamChieu đều tồn tại trong data/tax.json', hsThieu.length === 0, hsThieu.join(', '));
kiem('Chặng 1: mọi idCau trích trong JSON mẫu đều tồn tại trong data/luat-goc/', idCauThieu.length === 0, idCauThieu.join(', '));

// Chặng 2: Tự bật khi dev đã tạo lib/tri-thuc/cong-ban-chat-b0.js
const TEP_THI_CONG = 'lib/tri-thuc/cong-ban-chat-b0.js';
if (co(TEP_THI_CONG)) {
  const mod = require('../lib/tri-thuc/cong-ban-chat-b0.js');
  const danhGiaDuBanChatB0 = mod.danhGiaDuBanChatB0 || mod.default;
  kiem('Chặng 2: lib/tri-thuc/cong-ban-chat-b0.js xuất hàm danhGiaDuBanChatB0', typeof danhGiaDuBanChatB0 === 'function');

  if (typeof danhGiaDuBanChatB0 === 'function') {
    for (const ca of dsMau) {
      const kq = danhGiaDuBanChatB0(ca.dauVao);
      kiem(
        `Chặng 2 [${ca.ten}]: trangThaiBanChat, tranBacChoPhep và choPhepTimUngVien khớp hợp đồng`,
        kq?.trangThaiBanChat === ca.kyVong.trangThaiBanChat &&
          kq?.tranBacChoPhep === ca.kyVong.tranBacChoPhep &&
          kq?.choPhepTimUngVien === ca.kyVong.choPhepTimUngVien
      );
      kiem(
        `Chặng 2 [${ca.ten}]: trả đủ bonNetHinhDung (4 nét) và không chốt mã HS tại B0`,
        bonNet.every((n) => typeof kq?.bonNetHinhDung?.[n] === 'boolean') &&
          typeof kq?.veDuocSanPham === 'boolean' &&
          !kq?.hsCode && !kq?.maHsChot && !kq?.ketLuan
      );
      if (ca.kyVong.choPhepTimUngVien === false) {
        kiem(
          `Chặng 2 [${ca.ten}]: rỗng cả 2 bản chất -> cauTruyVanCuaA=null và có câu hỏi mở cửa`,
          kq?.cauTruyVanCuaA === null &&
            Array.isArray(kq?.cauHoiMoCua4So) &&
            kq.cauHoiMoCua4So.length >= 1
        );
      } else {
        kiem(
          `Chặng 2 [${ca.ten}]: mở thông tìm ứng viên với cauTruyVanCuaA sạch`,
          typeof kq?.cauTruyVanCuaA === 'string' && kq.cauTruyVanCuaA.trim().length > 0
        );
      }
    }
  }
}

xong();
