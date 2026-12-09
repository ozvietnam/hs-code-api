#!/usr/bin/env node
/**
 * TẦNG KHÔNG MÃ trong cây HS (lib/hs-tree.js): tiêu đề không mã của biểu thuế ("- - - Loại khác:", "Bộ phận và phụ kiện:")
 * mà cây theo chữ số làm mất được dựng lại thành NÚT ẢO `<pn6>~r<dòng biểu>` — chỉ trong LỚP TẦNG (tangCua / chaTang /
 * conTang / nodeOf / renderTang). Cây theo chữ số (tree().nodes, parent/children, loaiKhacOf, stats) KHÔNG đổi — runtime giữ
 * nguyên. Chỉ đọc data/, không đọc data/bench, data/oz-export.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const T = require('../lib/hs-tree.js');
const TKM = require('../lib/ho-so/tang-khong-ma.js');

let pass = 0; let fail = 0;
const check = (name, cond, extra = '') => { if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`); } };

// ── 0. Cây theo chữ số không đổi (runtime) ─────────────────────────────────────────────────────────────────────
const statsTruoc = JSON.stringify(T.stats());
const lkTruoc = JSON.stringify(T.loaiKhacOf('84145949'));

// ── 1. Hình dạng nút tầng ─────────────────────────────────────────────────────────────────────────────────────
{
  check('1a chuanMa giữ id tầng, bỏ ký tự lạ của mã số', T.chuanMa(' 841459~r13180 ') === '841459~r13180' && T.chuanMa('8414.59.41') === '84145941' && T.chuanMa('8414594') === '8414594');
  check('1b laIdTang', T.laIdTang('841459~r13180') && !T.laIdTang('8414594') && !T.laIdTang('841459~13180'));
  const v = T.tangCua('841459');
  check('1c tangCua(841459) có hai nút tầng r13180, r13187', v && v.tang.map((n) => n.id).join() === '841459~r13180,841459~r13187', v && v.tang.map((n) => n.id));
  const n = T.nodeOf('841459~r13180');
  check('1d nodeOf(id tầng) trả nút tầng: cap TANG_KHONG_MA, tên nguyên văn (bỏ gạch, bỏ ":"), gach, r, nguồn biểu thuế',
    n && n.cap === 'TANG_KHONG_MA' && n.tenVi === 'Công suất không quá 125 kW' && n.gach === 3 && n.r === 13180 && n.pn6 === '841459'
      && n.suyRa === true && n.khongMa === true && /^bieu-thue@\d{4}\.\d{2}\.\d{2}$/.test(n.tenNguon || ''), n);
  check('1e nút tầng có con theo chữ số: .10, .20, .30, 8414594 (đúng thứ tự)', T.conTang('841459~r13180').join() === '84145910,84145920,84145930,8414594', T.conTang('841459~r13180'));
  check('1f con của 841459 (lớp tầng) = hai nút tầng', T.conTang('841459').join() === '841459~r13180,841459~r13187', T.conTang('841459'));
  check('1g chaTang: 8414594 → 841459~r13180 → 841459; 84145950 → 841459~r13187', T.chaTang('8414594') === '841459~r13180' && T.chaTang('841459~r13180') === '841459' && T.chaTang('84145950') === '841459~r13187', [T.chaTang('8414594'), T.chaTang('841459~r13180'), T.chaTang('84145950')]);
  check('1h chaTang/conTang ngoài tầng = cây theo chữ số', T.chaTang('84145941') === '8414594' && T.conTang('8414594').join() === '84145941,84145949' && T.chaTang('841459') === T.nodeOf('841459').parent);
  check('1i nút tầng mang parent/children của lớp tầng', n.parent === '841459' && n.children.join() === '84145910,84145920,84145930,8414594');
  check('1j id tầng lạ → null', T.nodeOf('841459~r1') === null && T.nodeOf('999999~r5') === null && T.chaTang('841459~r1') === null);
}

// ── 2. Tầng là TẬP CON anh em dưới một tiêu đề theo chữ số ─────────────────────────────────────────────────────
{
  check('2a 848310: tầng r14616 "Loại khác" nằm dưới 8483102, con .25/.26/.27; .24 ở ngoài',
    T.chaTang('848310~r14616') === '8483102' && T.conTang('848310~r14616').join() === '84831025,84831026,84831027'
      && T.conTang('8483102').join() === '84831024,848310~r14616' && T.chaTang('84831024') === '8483102' && T.nodeOf('848310~r14616').tenVi === 'Loại khác', T.conTang('8483102'));
  check('2b 854442: 8544423 "Cáp ắc qui" chia hết bởi hai tầng r16065 / r16068',
    T.conTang('8544423').join() === '854442~r16065,854442~r16068' && T.conTang('854442~r16065').join() === '85444232,85444233'
      && T.nodeOf('854442~r16065').tenVi === 'Cách điện bằng cao su hoặc plastic', T.conTang('8544423'));
  check('2c 950300: r18723 "Bộ phận và phụ kiện" dưới 9503002, con .22/.29; .21 ở ngoài',
    T.conTang('9503002').join() === '95030021,950300~r18723' && T.conTang('950300~r18723').join() === '95030022,95030029', T.conTang('9503002'));
  check('2d 853690: r15857 "Dòng điện dưới 16 A" dưới 8536909, .99 ở ngoài', T.conTang('8536909').join() === '853690~r15857,85369099', T.conTang('8536909'));
  check('2e 850110: hai tầng ngay dưới phân nhóm', T.conTang('850110').join() === '850110~r14830,850110~r14839' && T.conTang('850110~r14830').join() === '8501102,85011030,8501104', T.conTang('850110'));
  check('2f 840991: r12982 gom 8409915 + 8409916', T.conTang('840991~r12982').join() === '8409915,8409916' && T.chaTang('8409915') === '840991~r12982');
  check('2g 852351: r15544 "Loại khác" gom 8523512, .30, 8523519; 8523511 ở ngoài', T.conTang('852351').join() === '8523511,852351~r15544' && T.conTang('852351~r15544').join() === '8523512,85235130,8523519', T.conTang('852351'));
}

// ── 3. Tầng lồng nhau, trùng tập, không đặt được ─────────────────────────────────────────────────────────────
{
  // #606: 8481806/8481807/8481808/8481809 là nhóm chữ số KHÔNG có dòng biểu thuế ⇒ trong suốt (scripts/test-hs-tree-trong-suot.mjs).
  check('3a 848180: tầng lồng — r14552 nằm trong r14551 (con .61/.62), r14551 ngay dưới 848180 (8481806 trong suốt)',
    T.chaTang('848180~r14552') === '848180~r14551' && T.conTang('848180~r14552').join() === '84818061,84818062' && T.chaTang('848180~r14551') === '848180', [T.chaTang('848180~r14552'), T.chaTang('848180~r14551')]);
  check('3b 848180: r14562 "Loại khác" gom đủ mười mục gạch 3 (r14563 … r14584); r14563 "Van bi" ngay dưới r14562',
    T.conTang('848180~r14562').join() === '848180~r14563,848180~r14566,848180~r14570,848180~r14573,84818083,84818084,84818093,848180~r14579,84818097,848180~r14584' && T.chaTang('848180~r14563') === '848180~r14562', T.conTang('848180~r14562'));
  const v9503 = T.tangCua('950300');
  check('3c 950300: r18732 "Loại khác:" trùng đúng tập lá của 9503009 (đã có tên) → TRUNG, không dựng nút',
    v9503.trung.some((x) => x.r === 18732 && x.nut === '9503009') && T.nodeOf('950300~r18732') === null && T.chaTang('95030091') === '9503009', v9503.trung);
  // #606: 8703401/8703402 là nhóm chữ số không có dòng biểu thuế ⇒ trong suốt ⇒ r16670 đặt được. Tắt trong suốt (như khi thiếu
  // biểu thuế) thì tầng cắt ngang tiêu đề số vẫn KHONG_DAT, giữ chặn.
  T.datTrongSuot(false);
  const v8703 = T.tangCua('870340');
  check('3d 870340 (tắt trong suốt): r16670 "Ô tô kiểu Sedan" cắt ngang 8703401/8703402 → KHONG_DAT (giữ chặn), r16661 "Dạng CKD" vẫn dựng được',
    v8703.khongDat.some((x) => x.r === 16670 && x.lyDo === 'cat-ngang-nut-so') && T.nodeOf('870340~r16670') === null && T.nodeOf('870340~r16661')?.cap === 'TANG_KHONG_MA', v8703.khongDat.map((x) => `${x.r}:${x.lyDo}`));
  T.datTrongSuot(true);
  check('3d2 870340 (bật — mặc định): 8703401/8703402 trong suốt ⇒ r16670 đặt được, con 87034018/19/21', T.tangCua('870340').khongDat.length === 0 && T.conTang('870340~r16670').join() === '87034018,87034019,87034021', T.tangCua('870340').khongDat);
  const v9818 = T.tangCua('981820');
  // 07/11/2026 (#1109 lô 6): tiêu đề có tên ở GẠCH NGOÀI (r19155 gạch 1) cùng tập lá với nút có tên khác (9818203 gạch 2) là tầng
  // BỌC NGOÀI nút đó — trước đây KHONG_DAT trung-tap-khac-ten. Toàn biểu không còn tầng KHONG_DAT nào.
  check('3d3 981820: r19155 "Bơm ly tâm khác:" (gạch 1) bọc ngoài 9818203 (gạch 2) — không còn KHONG_DAT',
    v9818.khongDat.length === 0 && T.conTang('981820~r19155').join() === '9818203' && T.chaTang('9818203') === '981820~r19155', v9818.khongDat);
  const v1350 = T.tangCua('841350');
  check('3e phân nhóm không có tầng không mã → rỗng; lớp tầng = cây theo chữ số', v1350.tang.length === 0 && v1350.khongDat.length === 0 && T.conTang('841350').join() === T.nodeOf('841350').children.join());
  check('3f danh sách gốc (tangKhongMa) mang trạng thái từng dòng: CO_NUT / TRUNG / KHONG_DAT',
    T.tangCua('950300').ds.map((x) => `${x.r}:${x.trangThai}`).join() === '18723:CO_NUT,18732:TRUNG' && T.tangCua('950300').ds[0].id === '950300~r18723', T.tangCua('950300').ds);
}

// ── 4. In cây có tầng ───────────────────────────────────────────────────────────────────────────────────────
{
  const s = T.renderTang('848310');
  check('4a renderTang in nút tầng với id + "tầng không mã", lá lồng dưới nó', /\[848310~r14616\] Loại khác/.test(s) && /tầng không mã/.test(s) && /\n {6}84831025 /.test(s), s);
  check('4b render (cây theo chữ số) không đổi — không có id tầng', !/~r/.test(T.render('848310')));
}

// ── 5. Runtime không đổi ───────────────────────────────────────────────────────────────────────────────────────
{
  check('5a tree().nodes không chứa nút tầng', ![...T.tree().nodes.keys()].some((k) => k.includes('~')));
  check('5b parent/children theo chữ số không đổi (8414594 cha 841459; 841459 con theo chữ số)', T.nodeOf('8414594').parent === '841459' && T.nodeOf('841459').children.includes('8414594') && T.nodeOf('84831025').parent === '8483102');
  check('5c stats() không đổi sau khi dựng lớp tầng', JSON.stringify(T.stats()) === statsTruoc);
  check('5d loaiKhacOf không đổi', JSON.stringify(T.loaiKhacOf('84145949')) === lkTruoc);
  T.reset();
  check('5e reset() xoá cả lớp tầng, dựng lại được', T.conTang('841459').join() === '841459~r13180,841459~r13187');
}

// ── 6. Cô lập đột biến tham chiếu và đầu vào biên của tang-khong-ma ───────────────────────────────────────────
{
  const td1 = TKM.tieuDeTrongPhanNhom('841459');
  const tdGoc = JSON.stringify(td1);
  const tkGoc = JSON.stringify(TKM.tangKhongMa('841459'));
  td1[0].chu = 'DOT_BIEN_TD';
  td1[0].r = -1;
  td1[0].gach = 99;
  td1[0].khopTap = '999999';
  td1[0].dongDuoi.push('99999999');
  td1.push({ r: 0, gach: 0, chu: 'THEM', dongDuoi: [], khopTap: null });
  check('6a tieuDeTrongPhanNhom cô lập đột biến mảng ngoài, trường phần tử và dongDuoi',
    td1.length > 1 && JSON.stringify(TKM.tieuDeTrongPhanNhom('841459')) === tdGoc && JSON.stringify(TKM.tangKhongMa('841459')) === tkGoc);

  const tk1 = TKM.tangKhongMa('841459');
  tk1[0].chu = 'DOT_BIEN_TK';
  tk1[0].r = -2;
  tk1[0].gach = 88;
  tk1[0].dongDuoi.push('99999999');
  tk1.pop();
  check('6b tangKhongMa cô lập đột biến mảng ngoài, trường phần tử và dongDuoi',
    JSON.stringify(TKM.tangKhongMa('841459')) === tkGoc && JSON.stringify(TKM.tieuDeTrongPhanNhom('841459')) === tdGoc);

  const dm1 = TKM.dongCoMa('841459');
  const dmGoc = JSON.stringify({ la: dm1.la, ma: [...dm1.ma] });
  const maDau = dm1.la[0];
  dm1.la.push('99999999');
  dm1.ma.add('999999');
  dm1.ma.delete(maDau);
  const dm2 = TKM.dongCoMa('841459');
  check('6c dongCoMa cô lập đột biến mảng la và tập ma',
    dm1.la.length > 1 && dm2 && JSON.stringify({ la: dm2.la, ma: [...dm2.ma] }) === dmGoc);

  check('6d đầu vào không phải 6 số trả rỗng hoặc null',
    ['', null, '8414', '84145910'].every((v) => TKM.tieuDeTrongPhanNhom(v).length === 0 && TKM.tangKhongMa(v).length === 0 && TKM.dongCoMa(v) === null));

  const dmRong = TKM.dongCoMa('999999');
  const khop999 = TKM.tieuDeTrongPhanNhom('999999').length === 0 && TKM.tangKhongMa('999999').length === 0 && dmRong && dmRong.la.length === 0 && dmRong.ma.size === 0;
  dmRong.la.push('99999999');
  dmRong.ma.add('999999');
  const dmRong2 = TKM.dongCoMa('999999');
  check('6e mã 6 số không có trong biểu (999999) trả rỗng sạch và cô lập đột biến',
    khop999 && dmRong2 && dmRong2.la.length === 0 && dmRong2.ma.size === 0);

  const dmCham = TKM.dongCoMa('8414.59');
  check('6f mã 6 số có dấu chấm (8414.59) cho kết quả khớp đúng với 841459',
    JSON.stringify(TKM.tieuDeTrongPhanNhom('8414.59')) === tdGoc
      && JSON.stringify(TKM.tangKhongMa('8414.59')) === tkGoc
      && dmCham && JSON.stringify({ la: dmCham.la, ma: [...dmCham.ma] }) === dmGoc);
}

// ── 7. Hiệu năng dựng lớp tầng toàn biểu (an toàn CI) ────────────────────────────────────────────────────────
{
  const NGUONG_STATS_MS = process.env.CI ? 1500 : 800;
  T.reset();
  T.tree();
  const t0 = performance.now();
  const st = T.stats();
  const ms = performance.now() - t0;
  check(`7a T.stats() dựng lớp tầng toàn biểu dưới ${NGUONG_STATS_MS} ms`,
    JSON.stringify(st) === statsTruoc && ms < NGUONG_STATS_MS,
    `${ms.toFixed(1)} ms (ngưỡng ${NGUONG_STATS_MS} ms)`);
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
