#!/usr/bin/env node
/**
 * Cổng máy kiểm hợp đồng S1b: Cổng Đủ Bản Chất Hàng Hóa ở Bước 0 (ADR-0016).
 *
 * Chặng 1 (luôn chạy):
 *   - Kiểm đủ 5 tệp ADR / hợp đồng / mẫu / phiếu việc / cổng test không chứa ký tự phần trăm và không nhắc cờ HS_* lạ.
 *   - Kiểm hợp đồng (docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md) khai báo đủ 4 trục bản chất, hàm thuần túy và đầu ra chuẩn.
 *   - Kiểm >= 8 ca mẫu trong docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json, mọi hsThamChieu có trong data/tax.json,
 *     và mọi idCau có thật trong data/luat-goc/.
 *
 * Chặng 2 (tự bật khi dev đã tạo lib/tri-thuc/cong-ban-chat-b0.js):
 *   - Gọi thật danhGiaDuBanChatB0(ca.dauVao) và kiểm đối chứng 8 ca mẫu, bao gồm khóa choPhepTimTuKhoa=false khi mơ hồ.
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
const bonTruc = ['DANH_TU_BAN_CHAT', 'CHAT_LIEU_CAU_THANH', 'TINH_NANG_MAY_CHU', 'THANH_PHAN_HOA_CHAT'];
const dauRaChuan = [
  'danhGiaDuBanChatB0',
  'trangThaiBanChat',
  'choPhepTimTuKhoa',
  'trucThieu',
  'lyDoChanVi',
  'cauTruyVanCuaA',
  'cauHoiLamRoBanChat',
  'DU_BAN_CHAT',
  'MO_HO_CHAN_TIM_TU_KHOA',
];
kiem(
  'Chặng 1: hợp đồng khai báo đủ 4 trục bản chất, hàm thuần túy và đầu ra chuẩn',
  [...bonTruc, ...dauRaChuan].every((x) => hopDongMd.includes(x))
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

const TRANG_THAI_HOP_LE = new Set(['DU_BAN_CHAT', 'MO_HO_CHAN_TIM_TU_KHOA']);
const TRUC_HOP_LE = new Set(bonTruc);
const hsThieu = [];
const idCauThieu = [];

for (const ca of dsMau) {
  kiem(
    `Chặng 1: ca ${ca.ten} có trangThaiBanChat hợp lệ và khongChotMaHsTaiB0=true`,
    TRANG_THAI_HOP_LE.has(ca.kyVong?.trangThaiBanChat) && ca.khongChotMaHsTaiB0 === true
  );
  const truc = ca.kyVong?.trucThieu || [];
  if (ca.kyVong?.trangThaiBanChat === 'MO_HO_CHAN_TIM_TU_KHOA') {
    kiem(
      `Chặng 1: ca mơ hồ ${ca.ten} khóa choPhepTimTuKhoa=false, cauTruyVanCuaA=null và ghi rõ trục thiếu`,
      ca.kyVong.choPhepTimTuKhoa === false &&
        ca.kyVong.cauTruyVanCuaA === null &&
        truc.length >= 1 &&
        truc.every((t) => TRUC_HOP_LE.has(t))
    );
  } else {
    kiem(
      `Chặng 1: ca đủ bản chất ${ca.ten} mở choPhepTimTuKhoa=true và trucThieu rỗng`,
      ca.kyVong.choPhepTimTuKhoa === true &&
        typeof ca.kyVong.cauTruyVanCuaA === 'string' &&
        ca.kyVong.cauTruyVanCuaA.trim().length > 0 &&
        truc.length === 0
    );
  }
  for (const hs of ca.hsThamChieu || []) {
    if (!/^\d{8}$/.test(hs) || !tax[hs]) hsThieu.push(`${ca.ten}:${hs}`);
  }
  for (const id of ca.idCau || []) {
    if (!tapIdLuatGoc.has(id)) idCauThieu.push(`${ca.ten}:${id}`);
  }
}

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
        `Chặng 2 [${ca.ten}]: trangThaiBanChat khớp ${ca.kyVong.trangThaiBanChat}`,
        kq?.trangThaiBanChat === ca.kyVong.trangThaiBanChat &&
          kq?.choPhepTimTuKhoa === ca.kyVong.choPhepTimTuKhoa
      );
      kiem(
        `Chặng 2 [${ca.ten}]: không chọn/chốt mã HS tại B0`,
        !kq?.hsCode && !kq?.maHsChot && !kq?.ketLuan
      );
      if (ca.kyVong.choPhepTimTuKhoa === false) {
        kiem(
          `Chặng 2 [${ca.ten}]: trả cauTruyVanCuaA=null và có ít nhất 1 câu hỏi làm rõ`,
          kq?.cauTruyVanCuaA === null &&
            Array.isArray(kq?.cauHoiLamRoBanChat) &&
            kq.cauHoiLamRoBanChat.length >= 1
        );
      } else {
        kiem(
          `Chặng 2 [${ca.ten}]: trả cauTruyVanCuaA sạch và trucThieu rỗng`,
          typeof kq?.cauTruyVanCuaA === 'string' &&
            kq.cauTruyVanCuaA.trim().length > 0 &&
            Array.isArray(kq?.trucThieu) &&
            kq.trucThieu.length === 0
        );
      }
    }
  }
}

xong();
