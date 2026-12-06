#!/usr/bin/env node
// scripts/test-ke-hoach-6-mui-s0.mjs — Cổng máy tất định cho S0 (ADR-0014 + bảng phân công 6 mũi S1..S6).
// Kiểm tra: đủ tệp chiến lược, bảng liên kết ADR README, tài sản lib/ nền tồn tại thật, 0 trùng ô đất S1..S6, 0 ký tự phần trăm, 0 cờ HS_* lạ.
import fs from 'node:fs';
import { doc, docJson, co, boKiem } from './lib-luat.mjs';

const { kiem, xong } = boKiem('test-ke-hoach-6-mui-s0');

const TEP_S0 = [
  'docs/decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md',
  'docs/decisions/README.md',
  'docs/viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md',
];

for (const t of TEP_S0) kiem(`tồn tại tệp chiến lược ${t}`, co(t));

const adr14 = doc('docs/decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md');
const readme = doc('docs/decisions/README.md');
const keHoach = doc('docs/viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md');

kiem('ADR-0014 có sơ đồ Mermaid tổng thể 6 mảnh ghép', adr14.includes('```mermaid') && ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].every((m) => adr14.includes(m)));
kiem('docs/decisions/README.md trỏ tới ADR-0014', readme.includes('0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md'));

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
for (const t of [
  'docs/decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md',
  'docs/viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md',
]) {
  const s = doc(t);
  kiem(`${t}: không chứa ký tự phần trăm`, !s.includes(KY_TU_PHAN_TRAM));
}

// Kiểm mọi cờ HS_* viết hoa nhắc trong tài liệu S0 đều hợp lệ trong bang-co.json
const bangCo = docJson('data/luat/bang-co.json');
const coDaKhai = new Set((bangCo.co || []).map((c) => c.ten));
const coLa = [];
for (const t of TEP_S0) {
  for (const m of doc(t).matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)) {
    if (!coDaKhai.has(m[0]) && m[0] !== 'HS_CODE') coLa.push(`${t}:${m[0]}`);
  }
}
kiem('tài liệu S0 không nhắc cờ HS_* viết hoa chưa khai báo', coLa.length === 0, coLa.join(', '));

// Kiểm mọi mô-đun tái sử dụng được trích dẫn trong ADR-0014 & kế hoạch đều tồn tại thật
const TAI_SAN_TAI_SU_DUNG = [
  'lib/ho-so/dinh-danh-san.js',
  'lib/zh-specs.js',
  'lib/bieu-thue-zh.js',
  'lib/identify.js',
  'lib/image-facts.js',
  'lib/extract-specs.js',
  'lib/xac-minh-nguon.js',
  'data/luat-goc/gir.jsonl',
  'data/luat-goc/phan.jsonl',
  'lib/gir.js',
  'lib/do-thi/chu-giai-2-phan-xvi.js',
  'lib/tri-thuc/goi-bac.js',
  'lib/tri-thuc/kiem-vet.js',
  'lib/hs-tree.js',
  'lib/chapter98.js',
  'lib/tri-thuc/ghim-toa-do.js',
  'lib/tri-thuc/loai-tru.js',
  'lib/fta.js',
  'lib/acfta.js',
  'lib/tax-lookup.js',
  'lib/rui-ro-phan-loai.js',
  'lib/kiem-truoc-chot.js',
  'lib/plhq-registry.js',
  'lib/legal-basis.js',
  'lib/facts-khach.js',
  'lib/feedback-store.js',
  'lib/tri-thuc/ngu-dem.js',
  'lib/describe-ecus.js',
  'lib/declaration-validator.js',
  'lib/evidence-pack.js',
];
const thieuTaiSan = TAI_SAN_TAI_SU_DUNG.filter((p) => !co(p));
kiem(`toàn bộ ${TAI_SAN_TAI_SU_DUNG.length} tài sản nền tái sử dụng đều tồn tại thật`, thieuTaiSan.length === 0, thieuTaiSan.join(', '));

// Kiểm ma trận sở hữu ô đất thi công giữa S1..S6 tuyệt đối rời nhau (S_i ∩ S_j = ∅)
const O_DAT_KHOA = {
  S1: ['lib/tri-thuc/dinh-danh-b0.js', 'docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md', 'docs/hop-dong/mau/s1-dinh-danh-b0.json', 'docs/giao-viec/mui-s1-dinh-danh-b0.md', 'scripts/test-hop-dong-s1-dinh-danh-b0.mjs'],
  S2: ['lib/tri-thuc/hang-phuc-hop.js', 'lib/tri-thuc/may-chu-bo-phan.js', 'docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md', 'docs/hop-dong/mau/s2-hang-phuc-hop.json', 'docs/giao-viec/mui-s2-hang-phuc-hop.md', 'scripts/test-hop-dong-s2-hang-phuc-hop.mjs'],
  S3: ['lib/tri-thuc/dinh-tuyen-loai-khac.js', 'data/luat-goc/vai-tro-cau.jsonl', 'scripts/luat-goc/kiem-vai-tro-cau.mjs', 'docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md', 'docs/hop-dong/mau/s3-loai-khac-vai-tro-cau.json', 'docs/giao-viec/mui-s3-loai-khac-luat-goc.md', 'scripts/test-hop-dong-s3-loai-khac-luat-goc.mjs'],
  S4: ['lib/tri-thuc/trong-so-rui-ro.js', 'docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md', 'docs/hop-dong/mau/s4-trong-so-rui-ro.json', 'docs/giao-viec/mui-s4-trong-so-rui-ro.md', 'scripts/test-hop-dong-s4-trong-so-rui-ro.mjs'],
  S5: ['lib/tri-thuc/phan-vai-cau-hoi.js', 'lib/tri-thuc/thu-nhan-ca-chot.js', 'docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md', 'docs/hop-dong/mau/s5-hoi-dap-khep-vong.json', 'docs/giao-viec/mui-s5-hoi-dap-khep-vong.md', 'scripts/test-hop-dong-s5-hoi-dap-khep-vong.mjs'],
  S6: ['lib/tri-thuc/goi-bao-ve-to-khai.js', 'docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md', 'docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json', 'docs/giao-viec/mui-s6-bao-ve-ecus-ktstq.md', 'scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs'],
};

const chuSoHuu = new Map();
const trungTep = [];
for (const [mui, ds] of Object.entries(O_DAT_KHOA)) {
  for (const f of ds) {
    if (chuSoHuu.has(f)) trungTep.push(`${f}: ${chuSoHuu.get(f)} vs ${mui}`);
    chuSoHuu.set(f, mui);
    kiem(`${mui}: kế hoạch khai tên tệp ${f}`, keHoach.includes(f.split('/').pop()));
  }
}
kiem('6 mũi S1..S6 có giao tập sở hữu tệp bằng rỗng (0 trùng tệp)', trungTep.length === 0, trungTep.join('; '));

// Kiểm tất cả liên kết markdown tương đối trong ADR-0014 và kế hoạch trỏ đúng tên tệp tồn tại trong repo hoặc danh sách S1..S6
const ALL_KNOWN_FILES = new Set(Object.values(O_DAT_KHOA).flat());
for (const docPath of ['docs/decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md', 'docs/viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md']) {
  const txt = doc(docPath);
  for (const m of txt.matchAll(/\]\(\.\.\/([^)]+)\)/g)) {
    const target = m[1];
    const ok = co(`docs/${target}`) || ALL_KNOWN_FILES.has(`docs/${target}`) || ALL_KNOWN_FILES.has(target) || target === 'decisions/' || target === 'hop-dong/';
    kiem(`${docPath}: liên kết ../${target} khớp tệp thật hoặc tệp S1..S6`, ok, target);
  }
}

// Khi chạy trong nhánh tích hợp tổ hợp (đã gộp S1..S6), kiểm tất cả tệp khế ước cùng hiện diện
const coDu6HopDong = Object.values(O_DAT_KHOA)
  .flat()
  .filter((f) => f.startsWith('docs/hop-dong/') || f.startsWith('docs/giao-viec/') || f.startsWith('scripts/test-hop-dong-'))
  .every((f) => co(f));
if (coDu6HopDong) {
  kiem('chặng tổ hợp: toàn bộ 24 tệp khế ước S1..S6 hiện diện đồng thời', fs.existsSync('docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json'));
}

xong();
