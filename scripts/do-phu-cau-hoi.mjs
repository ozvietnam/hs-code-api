#!/usr/bin/env node
// scripts/do-phu-cau-hoi.mjs — Đo ĐỘ PHỦ của kho câu hỏi phân biệt qua cửa hợp nhất (lib/tri-thuc/cua-cau-hoi.js, khế ước S8).
//
// Câu hỏi của CEO 13/12/2026: câu hỏi phân biệt đã đúc rất kỹ; vậy chỗ thiếu nằm ở đâu? Kịch bản đếm theo SỐ CA và SỐ CẶP:
//   Với mỗi ca của bộ thử sạch, lấy N nhóm đọc đầu theo thuTuDoc (mặc định 5). Chỉ xét ca có nhóm đúng nằm trong N nhóm đó.
//   - coCau            : cửa trả ít nhất một câu dữ kiện hỏi được;
//   - coCauDungNhomDung: có câu mà nhóm đúng nằm trong các mã câu đó phân biệt;
//   - capDoiThu        : số cặp (nhóm đúng, một đối thủ trong N nhóm); capCoCauTach: cặp có câu mà một lựa chọn giữ nhóm đúng và
//                        bỏ đối thủ đó;
//   - tachHet          : ca mà MỌI đối thủ trong N nhóm đều có câu tách (hỏi đủ thì còn đúng một nhóm);
//   - bị lọc theo lý do (câu tham chiếu, trục chỉ hỏi, không rõ nhánh…) và các cặp nhóm hay gặp nhất mà chưa có câu tách.
// Bộ đo: nửa THU của kho thông báo phân loại (bộ thử sạch); kênh tiền lệ của phễu tắt. Chỉ đọc, 0 lượt LLM.
// Dùng: node scripts/do-phu-cau-hoi.mjs [--buoc=4] [--n=5] [--nguon=SO_TAY,SOI_TRUC]
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const { hopNhatCauHoi } = require('../lib/tri-thuc/cua-cau-hoi');
const { phanLoaiKho } = require('../lib/tri-thuc/chia-doi-tb-tchq');

const thamSo = (ten, macDinh) => (process.argv.find((a) => a.startsWith(`--${ten}=`)) || `--${ten}=${macDinh}`).split('=')[1];

// Phiên bản mã đang đo. Ngày 13/12/2026 một lượt đo đã chạy đúng lúc mô-đun bị cố ý làm hỏng để thử cổng, số ra sai mà chỉ phát hiện bằng mắt.
// Từ đó mọi lượt đo in commit và nói rõ khi tệp mã hoặc dữ liệu đang sửa dở; số của một lượt "SỬA DỞ" không được đem báo cáo.
function phienBanMa() {
  try {
    const g = (...a) => execFileSync('git', a, { cwd: GOC, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const dangSua = g('status', '--porcelain', '--', 'lib', 'data', 'scripts/do-phu-cau-hoi.mjs').split('\n').filter(Boolean).map((x) => x.slice(3));
    return { commit: g('rev-parse', '--short=9', 'HEAD').trim(), dangSua, docDuoc: true };
  } catch { return { commit: 'không rõ', dangSua: [], docDuoc: false }; }
}

export function docCaThuSach(buoc = 4) {
  const b = Number(buoc) || 4;
  return phanLoaiKho(JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'))).ca.filter((_, i) => Number.isInteger(i / b));
}

export async function thuThapCanhDo({ buoc = 4, n = 5, nguon = ['SO_TAY', 'SOI_TRUC'], danhSachCa = null } = {}) {
  const b = Number(buoc) || 4;
  const N = Number(n) || 5;
  const dsNguon = Array.isArray(nguon) ? nguon.map((x) => String(x).trim()).filter(Boolean) : ['SO_TAY', 'SOI_TRUC'];
  const ca = Array.isArray(danhSachCa) ? danhSachCa : docCaThuSach(b);
  const thongKe = { ca: 0, dungTrongN: 0, coCau: 0, coCauDungNhomDung: 0, capDoiThu: 0, capCoCauTach: 0, tachHet: 0, tongCauHoiDuoc: 0 };
  const biLoc = {};
  const theoNguon = {};
  const capThieu = new Map();
  const canhDo = new Map();
  const caTrongN = [];
  for (const c of ca) {
    thongKe.ca += 1;
    const r = await lapCacTruongHop(c.ten, { boKenh: ['K_TIEN_LE'] });
    const top = (r.thuTuDoc || []).slice(0, N);
    const dung = c.nhomDung.find((m) => top.includes(m));
    if (!dung) continue;
    thongKe.dungTrongN += 1;
    const h = hopNhatCauHoi({ ungVien: top, moTa: c.ten, nguon: dsNguon });
    thongKe.tongCauHoiDuoc += h.cauCoTheHoi.length;
    for (const [k, v] of Object.entries(h.thongKe.biLocTheoLyDo)) biLoc[k] = (biLoc[k] || 0) + v;
    for (const [k, v] of Object.entries(h.thongKe.theoNguon)) theoNguon[k] = (theoNguon[k] || 0) + v;
    const cham = h.cauCoTheHoi.filter((q) => q.ungVienPhanBiet.includes(dung));
    if (h.cauCoTheHoi.length) thongKe.coCau += 1;
    if (cham.length) thongKe.coCauDungNhomDung += 1;
    const tach = (m) => cham.some((q) => q.ungVienPhanBiet.includes(m) && q.luaChon.some((o) => o.giu.includes(dung) && !o.giu.includes(m)));
    const doiThu = top.filter((m) => m !== dung);
    const capDoiThuCa = [];
    const capChuaTachCa = [];
    let du = doiThu.length > 0;
    for (const m of doiThu) {
      thongKe.capDoiThu += 1;
      const [maA, maB] = [dung, m].sort();
      const k = `${maA}|${maB}`;
      capDoiThuCa.push(k);
      let muc = canhDo.get(k);
      if (!muc) {
        muc = { cap: k, a: maA, b: maB, tongCa: 0, soCaDaTach: 0, soCaChuaTach: 0, daCoCauTach: true, tachMotPhan: false };
        canhDo.set(k, muc);
      }
      muc.tongCa += 1;
      if (tach(m)) {
        thongKe.capCoCauTach += 1;
        muc.soCaDaTach += 1;
      } else {
        du = false;
        muc.soCaChuaTach += 1;
        capChuaTachCa.push(k);
        capThieu.set(k, (capThieu.get(k) || 0) + 1);
      }
      muc.daCoCauTach = muc.soCaChuaTach === 0;
      muc.tachMotPhan = muc.soCaDaTach > 0 && muc.soCaChuaTach > 0;
    }
    if (du) thongKe.tachHet += 1;
    caTrongN.push({ dung, doiThu, capDoiThu: capDoiThuCa, capChuaTach: capChuaTachCa, daTachHet: du });
  }
  return { buoc: b, n: N, nguon: dsNguon, thongKe, biLoc, theoNguon, capThieu, canhDo, caTrongN };
}

const chuanDuongDan = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const laChayTrucTiep = Boolean(process.argv[1]) && chuanDuongDan(process.argv[1]) === chuanDuongDan(fileURLToPath(import.meta.url));
if (laChayTrucTiep) {
  const PB = phienBanMa();
  console.log(`[phien-ban] commit ${PB.commit} | ${!PB.docDuoc ? 'KHÔNG ĐỌC ĐƯỢC GIT: không biết cây làm việc sạch hay sửa dở' : PB.dangSua.length ? `SỬA DỞ ${PB.dangSua.length} tệp (${PB.dangSua.slice(0, 3).join(', ')}): số của lượt này KHÔNG dùng để báo cáo` : 'cây làm việc sạch'}`);
  const buoc = Number(thamSo('buoc', 4)) || 4;
  const N = Number(thamSo('n', 5)) || 5;
  const nguon = String(thamSo('nguon', 'SO_TAY,SOI_TRUC')).split(',').map((x) => x.trim()).filter(Boolean);
  const { thongKe: d, biLoc, theoNguon, capThieu } = await thuThapCanhDo({ buoc, n: N, nguon });
  console.log(`[thu-sach] đo ${d.ca} ca (cách ${buoc} ca lấy một) | ${N} nhóm đọc đầu | nguồn: ${nguon.join(', ')}`);
  console.log(`    nhóm đúng trong ${N} nhóm đọc đầu: ${d.dungTrongN} ca`);
  console.log(`    có câu dữ kiện hỏi được: ${d.coCau} ca | có câu đụng tới nhóm đúng: ${d.coCauDungNhomDung} ca | tổng ${d.tongCauHoiDuoc} câu, theo nguồn ${JSON.stringify(theoNguon)}`);
  console.log(`    cặp (nhóm đúng, đối thủ): ${d.capDoiThu} | cặp có câu tách: ${d.capCoCauTach} | ca tách được nhóm đúng khỏi MỌI đối thủ: ${d.tachHet}`);
  console.log(`    câu bị lọc theo lý do: ${JSON.stringify(biLoc)}`);
  console.log(`    cặp nhóm chưa có câu tách: ${capThieu.size} cặp khác nhau | 15 cặp hay gặp nhất: ${[...capThieu.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${k} (${v} ca)`).join(', ')}`);
}
