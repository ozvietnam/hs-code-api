#!/usr/bin/env node
// scripts/do-cua-vao-buoc-0.mjs — Đo cửa vào Bước 0 và rổ ứng viên trên đường KHÔNG LLM của bộ đi bậc (bo-di-bac.js).
//
// Trả lời ba câu, mỗi lần chạy là số tươi của chính commit đang đứng:
//   (1) cổng Bước 0 chấm trần bậc nào cho từng ca (0 / 2 / 4 / 8);
//   (2) bộ đi bậc dừng ở đâu, vì lý do gì (đề bài trắng bản chất, bảng đấu bậc 4, trần bậc 4...);
//   (3) nhóm 4 số đúng có nằm trong rổ phễu và còn sống sau bảng đấu bậc 4 hay không.
//
// Hai bộ ca công khai: 50 ca thông báo phân loại (tests/bo-50-ca-tb-tchq.json) và 200 ca nhóm 4 số
// (data/bo-chuan/4so-v1.jsonl + 4so-v2.jsonl). Chỉ đọc, 0 lượt LLM, không ghi vào data/ thật.
//
// Dùng:  node scripts/do-cua-vao-buoc-0.mjs                    (in bảng tóm tắt)
//        node scripts/do-cua-vao-buoc-0.mjs --json             (in từng ca dạng JSON, để so trước / sau)
//        node scripts/do-cua-vao-buoc-0.mjs --tu-chung-minh    (bật opts.tuChungMinh của bộ đi bậc rồi đo)
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac');

function napBoCa() {
  const ca = [];
  const bo50 = JSON.parse(fs.readFileSync(path.join(GOC, 'tests/bo-50-ca-tb-tchq.json'), 'utf8'));
  for (const c of bo50.cases) ca.push({ id: `tb-${c.stt}`, bo: 'tb50', ten: c.cauKhach, nhomDung: [String(c.ma).slice(0, 4)] });
  for (const tep of ['4so-v1.jsonl', '4so-v2.jsonl']) {
    const dong = fs.readFileSync(path.join(GOC, 'data/bo-chuan', tep), 'utf8').split('\n').filter((l) => l.trim());
    for (const l of dong) {
      const o = JSON.parse(l);
      ca.push({ id: `${tep.slice(4, 6)}-${o.ca}`, bo: '4so200', ten: o.moTa, nhomDung: (o.nhom || []).map(String) });
    }
  }
  return ca;
}

export async function doCuaVaoBuoc0({ tuChungMinh = false } = {}) {
  const kq = [];
  for (const c of napBoCa()) {
    const r = await diBacPhanLoai(
      { tenHang: c.ten },
      { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false, ...(tuChungMinh ? { tuChungMinh: true } : {}) },
    );
    const ro = (r.ketQuaPheu?.ungVien4So || []).map((u) => String(typeof u === 'string' ? u : u?.ma4));
    const song = (r.ungVienConSong || []).map(String);
    kq.push({
      id: c.id,
      bo: c.bo,
      nhomDung: c.nhomDung,
      tranBuoc0: r.ketQuaCongB0?.tranBacChoPhep ?? null,
      trangThai: r.trangThai,
      lyDoDung: r.lyDoDung || null,
      maChot: r.maChot || null,
      bacDaChungMinh: r.bacDaChungMinh ?? null,
      soNhomTrongRo: ro.length,
      nhomDungTrongRo: c.nhomDung.some((n) => ro.includes(n)),
      nhomDungConSong: c.nhomDung.some((n) => song.includes(n)),
      // Bậc 4 đã quyết về một nhóm khi vết có bước bậc 4; so với nhóm đúng của bộ chuẩn.
      nhomDaQuyet: (r.vet || []).length ? String(r.vet[0].chon).replace(/^bieu:/, '').slice(0, 4) : null,
      soNhomConLai: song.length || ((r.ketQuaTuChungMinh?.apDung && !(r.vet || []).length) ? r.ketQuaTuChungMinh.conLai.length : ((r.vet || []).length ? 1 : ro.length)),
      nhomDungConLai: (r.vet || []).length
        ? c.nhomDung.includes(String(r.vet[0].chon).replace(/^bieu:/, '').slice(0, 4))
        : (r.ketQuaTuChungMinh?.apDung ? c.nhomDung.some((n) => r.ketQuaTuChungMinh.conLai.includes(n)) : c.nhomDung.some((n) => (song.length ? song : ro).includes(n))),
      tuChungMinh: r.ketQuaTuChungMinh ? { apDung: r.ketQuaTuChungMinh.apDung, conLai: r.ketQuaTuChungMinh.conLai, laBoPhan: r.ketQuaTuChungMinh.banChat?.laBoPhan || false } : null,
    });
  }
  return kq;
}

function dem(ds, khoa) {
  const m = {};
  for (const k of ds) m[String(k[khoa])] = (m[String(k[khoa])] || 0) + 1;
  return m;
}

const chayTrucTiep = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (chayTrucTiep) {
  const kq = await doCuaVaoBuoc0({ tuChungMinh: process.argv.includes('--tu-chung-minh') });
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(kq)}\n`);
  } else {
    for (const bo of ['tb50', '4so200']) {
      const ds = kq.filter((k) => k.bo === bo);
      const dungTruocBac4 = ds.filter((k) => /BUOC_0$/.test(k.lyDoDung || '') && k.lyDoDung !== 'DUNG_TRAN_4_SO_BUOC_0').length;
      console.log(`[${bo}] ${ds.length} ca`);
      console.log(`  trần Bước 0:            ${JSON.stringify(dem(ds, 'tranBuoc0'))}`);
      console.log(`  lý do dừng:             ${JSON.stringify(dem(ds, 'lyDoDung'))}`);
      console.log(`  dừng trước bậc 4:       ${dungTruocBac4}/${ds.length}`);
      console.log(`  nhóm đúng trong rổ:     ${ds.filter((k) => k.nhomDungTrongRo).length}/${ds.length}`);
      console.log(`  nhóm đúng còn sống:     ${ds.filter((k) => k.nhomDungConSong).length}/${ds.length}`);
      const quyet = ds.filter((k) => k.nhomDaQuyet);
      console.log(`  bậc 4 quyết về 1 nhóm:  ${quyet.length}/${ds.length} (đúng nhóm ${quyet.filter((k) => k.nhomDung.includes(k.nhomDaQuyet)).length}, sai nhóm ${quyet.filter((k) => !k.nhomDung.includes(k.nhomDaQuyet)).length})`);
      console.log(`  số nhóm còn lại/ca:     ${(ds.reduce((x, k) => x + k.soNhomConLai, 0) / ds.length).toFixed(1)} (nhóm đúng còn trong số đó ${ds.filter((k) => k.nhomDungConLai).length}/${ds.length})`);
      console.log(`  chốt mã không cần LLM:  ${ds.filter((k) => k.maChot).length}/${ds.length}`);
    }
  }
}
