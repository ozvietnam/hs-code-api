#!/usr/bin/env node
/** lib/notes-coverage.js: câu trả lời phải nói rõ khi chú giải còn thiếu hoặc bị cắt. */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { notesCoverage, notesCoverageWarning } = require('../lib/notes-coverage.js');

let passed = 0;
let failed = 0;
const assert = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${extra}`}`);
  if (ok) passed += 1; else failed += 1;
};
const ids = (hs) => notesCoverage(hs).gaps.map((g) => g.id);

const { vanBanNhom } = require('../lib/chu-giai-goc.js');
const T = require('../lib/hs-tree.js');
const C = require('../data/chu-giai-chuong.json');
const hs = [...T.tree().nodes.values()].filter((n) => n.cap === 4 && !n.id.startsWith('98')).map((n) => n.id);
assert('Mọi nhóm (trừ ch.98) có chú giải nguyên văn trong kho luật gốc', hs.length >= 1228 && hs.every((h) => vanBanNhom(h)), hs.filter((h) => !vanBanNhom(h)).join(' '));
assert('Mọi nhóm (trừ ch.98) đủ chú giải → không cảnh báo', hs.every((h) => notesCoverage(`${h}0000`).complete), hs.filter((h) => !notesCoverage(`${h}0000`).complete).join(' '));
assert('8471 toàn văn, có cả phần "không bao gồm"', vanBanNhom('8471').length > 10000 && /không bao gồm/.test(vanBanNhom('8471')));
assert('Nhóm mới HS 2022 có chú giải (8485 in 3D, 8524 màn hình dẹt, 3827)', ['8485', '8524', '3827'].every((h) => vanBanNhom(h).length > 400));
assert('71.06–71.18 (kim loại quý) có chú giải', ['7106', '7108', '7110', '7113', '7118'].every((h) => vanBanNhom(h).length > 300));
assert('8548 theo HS 2022: phế liệu pin đã chuyển sang 85.49', !/PHẾ LIỆU VÀ PHẾ THẢI CỦA CÁC LOẠI PIN/.test(vanBanNhom('8548')) && /pin/i.test(vanBanNhom('8549')));
assert('Chương 52, 81 có chú giải chương; 96 chương bản 2022', !ids('52051100').includes('chapter-note-missing') && Object.values(C).filter((c) => c.phien_ban === '2022').length >= 96);
assert('Không nhóm nào lẫn chú giải Phần/chương sau', !hs.some((h) => /(^|\n)(PHẦN|Phần)\s+[IVXL]+\s*:|(^|\n)Ch(ư|u)(ơ|o)ng\s+\d+\s*:/.test(vanBanNhom(h))));
assert('Chương 50 (HS không có chú giải chương) không bị báo thiếu chú giải chương', !ids('50040000').includes('chapter-note-missing'));
assert('Chương 98 (quốc gia) không đòi chú giải chi tiết WCO', !ids('98040000').some((x) => x.startsWith('heading-')));
assert('nhóm đủ chú giải → không cảnh báo', notesCoverageWarning('84713020') === null);
const w = notesCoverageWarning('00000000');
assert('mã không có chú giải → cảnh báo notes-incomplete có mô tả + cách xử lý', w && w.id === 'notes-incomplete' && w.description && w.fix);
assert('nhóm bản 2022 không còn lưu ý lệch HS 2017', !notesCoverage('84713020').caveats.some((c) => /HS 2017/.test(c)));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
