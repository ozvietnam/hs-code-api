#!/usr/bin/env node
/**
 * scripts/ban-chat/chay-lai-to-khai.mjs — chạy lại ngoại tuyến các chế độ của công tắc HS_THE_BAN_CHAT trên kho tờ khai thật
 * data/oz-gold-final.jsonl (lớp THUC_TE). Tất định, 0 LLM, không mạng, không ghi tệp. In số đo.
 *
 *   node scripts/ban-chat/chay-lai-to-khai.mjs            in bảng số đo
 *   node scripts/ban-chat/chay-lai-to-khai.mjs --json     in JSON
 *
 * Đây KHÔNG phải chạy bóng trên lưu lượng thật: nó lấy mô tả và mã của tờ khai đã thông quan làm "hàng của khách và mã đã chốt",
 * rồi so đầu ra của hai hàm đường khách khi tắt và khi bật từng chế độ. Nó trả lời: bật lên thì bao nhiêu ca đổi đầu ra, đổi gì.
 * Tờ khai là dữ liệu thực tế, không phải căn cứ luật: số đo này không nói mã tờ khai đúng hay sai. Không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GOC } from '../lib-luat.mjs';

const require = createRequire(import.meta.url);
const TL = require('../../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');
const { danhGiaDuBanChatB0 } = require('../../lib/tri-thuc/cong-ban-chat-b0.js');

const CO = 'HS_THE_BAN_CHAT';
const CO_LOC = 'HS_LOC_TB_THAY_THE';
const bam = (ds) => { const h = crypto.createHash('sha256'); for (const x of ds) h.update(JSON.stringify(x) + '\n'); return h.digest('hex').slice(0, 16); };
const datCo = (ten, v) => { if (v == null) delete process.env[ten]; else process.env[ten] = v; };

export function docToKhai(tep = path.join(GOC, 'data/oz-gold-final.jsonl')) {
  const ra = [];
  for (const l of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    let o; try { o = JSON.parse(l); } catch { continue; }
    const ma = String(o.hsCode || '').replace(/\D/g, '');
    const moTa = String(o.sampleDesc || o.tenHang || '').replace(/\s+/g, ' ').trim();
    if (ma.length === 8 && moTa.length >= 8) ra.push({ ma, moTa, tenHang: o.tenHang || '' });
  }
  return ra;
}

function chayMotCauHinh(toKhai, { cheDo, tatLoc }) {
  datCo(CO, cheDo); datCo(CO_LOC, tatLoc ? 'false' : null);
  TL.datBoLocKhoTienLe(null);
  const tienLe = toKhai.map((x) => TL.traDoiChieuTienLeCuoi(x.ma, { tenHang: x.moTa }));
  const b0 = toKhai.map((x) => danhGiaDuBanChatB0({ moTaKhach: x.moTa }));
  datCo(CO, null); datCo(CO_LOC, null); TL.datBoLocKhoTienLe(null);
  return { tienLe, b0 };
}

export function chayLai(toKhai) {
  const goc = chayMotCauHinh(toKhai, { cheDo: null, tatLoc: true });
  const loc = chayMotCauHinh(toKhai, { cheDo: null, tatLoc: false });
  const bat = chayMotCauHinh(toKhai, { cheDo: 'on', tatLoc: false });
  const khac = (a, b) => a.reduce((s, x, i) => s + (JSON.stringify(x) === JSON.stringify(b[i]) ? 0 : 1), 0);
  const demTienLe = (r) => ({
    // khop mặc định là true khi kho không có thông báo nào trùng mô tả, nên phải đếm theo danh sách, không theo cờ khop.
    coTienLeCungMa: r.tienLe.filter((k) => Array.isArray(k.tienLeKhop) && k.tienLeKhop.length > 0).length,
    lechTienLe: r.tienLe.filter((k) => k.khop === false).length,
    canNguoiSoat: r.tienLe.filter((k) => k.reviewNeeded === true).length,
  });
  const batSoat = []; const canhBao = [];
  bat.tienLe.forEach((k, i) => {
    if (!k.theoDoMoi || !Array.isArray(k.theoDoMoi.danhSach) || k.theoDoMoi.danhSach.length === 0) return;
    const muc = { ma: toKhai[i].ma, moTa: toKhai[i].moTa.slice(0, 110), thongBao: k.theoDoMoi.danhSach.map((t) => ({ soTb: t.soTb, ma: t.ma, ngay: t.ngay, muc: t.muc, lyDo: t.lyDo, thayBoi: t.thayBoi || null })) };
    if (k.theoDoMoi.mucCaoNhat === 'BAT_SOAT_TB_MOI') batSoat.push(muc); else canhBao.push(muc);
  });
  const coNetThuNam = bat.b0.filter((k) => k && k.netThuNam).length;
  const netCoChu = bat.b0.filter((k) => k && k.netThuNam && k.netThuNam.coChu === true).length;
  const netChanBuoc0 = bat.b0.filter((k) => k && k.netThuNam && k.netThuNam.chanBuoc0 === true).length;
  return {
    soToKhai: toKhai.length,
    tat: { ...demTienLe(goc), bamTienLe: bam(goc.tienLe), bamB0: bam(goc.b0) },
    locThayThe: { ...demTienLe(loc), bamTienLe: bam(loc.tienLe), bamB0: bam(loc.b0), soCaDoiTienLe: khac(goc.tienLe, loc.tienLe), soCaDoiB0: khac(goc.b0, loc.b0) },
    batDayDu: { ...demTienLe(bat), bamTienLe: bam(bat.tienLe), bamB0: bam(bat.b0), soCaDoiTienLe: khac(loc.tienLe, bat.tienLe), soCaDoiB0: khac(loc.b0, bat.b0), soBatSoat: batSoat.length, soCanhBaoTbMoi: canhBao.length, coNetThuNam, netCoChu, netChanBuoc0 },
    batSoat, canhBao,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const kq = chayLai(docToKhai());
  if (process.argv.includes('--json')) { console.log(JSON.stringify(kq, null, 1)); } else {
    const h = (ten, r) => `| ${ten} | ${r.coTienLeCungMa} | ${r.lechTienLe} | ${r.canNguoiSoat} | ${r.soCaDoiTienLe == null ? '(mốc)' : r.soCaDoiTienLe} | ${r.soCaDoiB0 == null ? '(mốc)' : r.soCaDoiB0} | \`${r.bamTienLe}\` / \`${r.bamB0}\` |`;
    console.log(`## Chạy lại trên ${kq.soToKhai} tờ khai thật (data/oz-gold-final.jsonl)`);
    console.log('');
    console.log('| Cấu hình | Có thông báo trùng mô tả, cùng mã | Có thông báo trùng mô tả, khác mã | Cần người soát | Ca đổi đầu ra đối chiếu so với dòng trên | Ca đổi đầu ra cổng bước 0 so với dòng trên | Mã băm đối chiếu / bước 0 |');
    console.log('|---|---|---|---|---|---|---|');
    console.log(h('Công tắc tắt, không lọc thông báo đã bị thay thế (như trước)', kq.tat));
    console.log(h('Công tắc tắt, lọc thông báo đã bị thay thế (mặc định mới)', kq.locThayThe));
    console.log(h('Bật đủ hai chế độ', kq.batDayDu));
    console.log('');
    console.log(`Khi bật: ${kq.batDayDu.soBatSoat} tờ khai lên mức bắt soát, ${kq.batDayDu.soCanhBaoTbMoi} tờ khai nhận cảnh báo thông báo mới lệch mã; ${kq.batDayDu.coNetThuNam} tờ khai có thêm trường nét thứ năm, trong đó ${kq.batDayDu.netCoChu} tờ khai có chữ về quy trình sản xuất hoặc mức độ chế biến và ${kq.batDayDu.netChanBuoc0} tờ khai bị nét này chặn ở bước 0.`);
    for (const [ten, ds] of [['Bắt soát', kq.batSoat], ['Cảnh báo', kq.canhBao]]) {
      console.log(''); console.log(`### ${ten} (${ds.length})`); console.log('');
      for (const m of ds.slice(0, 40)) console.log(`- ${m.ma} "${m.moTa}" ↔ ${m.thongBao.map((t) => `${t.soTb} (${t.ngay}) mã ${t.ma}, ${t.muc}${t.lyDo ? ', ' + t.lyDo : ''}${t.thayBoi ? ', đã bị thay bởi ' + t.thayBoi : ''}`).join('; ')}`);
      if (ds.length > 40) console.log(`- … còn ${ds.length - 40} mục`);
    }
  }
}
