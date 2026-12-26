#!/usr/bin/env node
// scripts/test-ban-chat-do-chu-giai.mjs — chú giải pháp lý có nói tới một nét thì ô "không dùng" phải có người đọc (soát #3411). 0 LLM.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { TEP_DA_DOC, chuaDoc, doChuGiai } from "./ban-chat/do-chu-giai.mjs";
import { cacNhom, dungTheChoNhom } from "./ban-chat/kho-the.mjs";

const require = createRequire(import.meta.url);
const { chuGiaiApCho, goiTenNhom } = require("../lib/ban-chat/chu-giai-goi-nhom.js");
const { dungThe } = require("../lib/ban-chat/the-ban-chat.js");
let dat = 0; let hong = 0;
const ca = (ten, f) => { try { f(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { hong += 1; console.log(`FAIL ${ten}: ${e.message}`); } };
const daDoc = JSON.parse(fs.readFileSync(TEP_DA_DOC, "utf8")); const trung = doChuGiai();

ca("toàn kho: mọi chỗ luật nhắc tới nét của ô chưa ghi có dùng đều đã được đọc", () => {
  assert.ok(trung.length > 5000, String(trung.length));
  const sot = chuaDoc(trung, daDoc);
  assert.equal(sot.length, 0, `${sot.length} chỗ chưa đọc, ví dụ ${sot.slice(0, 5).map((x) => `${x.nhom}.${x.net} ở ${x.id}`).join("; ")}. Đọc câu luật: là điều kiện thì ghi vào net-hai-phieu.json, không phải thì ghi vào chu-giai-da-doc.json`);
});
ca("người soát nêu mười hai ô ở #3411: bộ dò bắt được cả mười hai nếu chúng còn ghi không dùng, và thẻ nay ghi có dùng", () => {
  const o = [["7202", "dang", "dinhNghia"], ["3101", "dang", "tenNhomKhac"], ["5910", "dang", "goiTen"], ["7009", "cheBien", "goiTen"], ["6105", "dang", "goiTen"], ["6106", "dang", "goiTen"], ["3303", "dang", "goiTen"], ["3307", "dang", "goiTen"], ["4004", "congDung", "goiTen"], ["0410", "cheBien", "goiTen"], ["4206", "cheBien", "goiTen"], ["9507", "cheBien", "chungChuong"]];
  const r = doChuGiai(new Map(o.map(([n]) => [n, new Set(o.filter((x) => x[0] === n).map((x) => x[1]))])));
  for (const [n, net, kieu] of o) { assert.ok(r.some((x) => x.nhom === n && x.net === net && x.kieu === kieu), `${n}.${net} ${kieu}`); assert.equal(dungTheChoNhom(n).net[net].trangThai, "CO", `${n}.${net}`); }
  assert.ok(chuaDoc(r, daDoc).length >= o.length - 1);
});
ca("điều kiện nằm sâu ba tầng dưới câu có số nhóm vẫn bắt được", () => {
  const r = doChuGiai(new Map([["8542", new Set(["congDung"])], ["6309", new Set(["congDung"])]]));
  for (const [id, nhom] of [["chuong:85:cg:12:b:iv:3:a", "8542"], ["chuong:63:cg:3:a:iv", "6309"]]) assert.ok(r.some((x) => x.kieu === "goiTen" && x.id === id && x.nhom === nhom), id);
});
ca("bỏ một dòng đã đọc thì cổng báo đúng chỗ đó", () => {
  const b = structuredClone(daDoc); const [id, x] = Object.entries(b.daDoc.goiTen)[0]; const net = Object.keys(x)[0]; const nhom = x[net].split(" ");
  delete x[net]; assert.deepEqual(chuaDoc(trung, b).map((y) => [y.id, y.net, y.nhom]), nhom.map((n) => [id, net, n]));
  const c = structuredClone(daDoc); const id2 = Object.keys(c.daDoc.chungChuong)[0]; delete c.daDoc.chungChuong[id2]; assert.ok(chuaDoc(trung, c).every((y) => y.id === id2) && chuaDoc(trung, c).length > 0);
});
ca("danh sách đã đọc có lý do cho cả bốn kiểu; ô có lý do riêng đều chưa ghi có dùng", () => {
  assert.deepEqual(Object.keys(daDoc.lyDo).sort(), Object.keys(daDoc.daDoc).sort()); assert.ok(Object.values(daDoc.lyDo).every((x) => x.length > 40));
  const nhom = new Set(cacNhom()); for (const [k, x] of Object.entries(daDoc.rieng)) { const [n, net] = k.split("."); assert.ok(nhom.has(n) && x.length > 40, k); assert.notEqual(dungTheChoNhom(n).net[net].trangThai, "CO", k); }
});
ca("câu luật áp cho nhóm nào: cùng Chương, cùng Phần, toàn bộ Danh mục, hoặc gọi đích danh; ngoài ra thì không", () => {
  assert.ok(goiTenNhom("thuộc các nhóm từ 84.56 đến 84.65", "8460")); assert.ok(!goiTenNhom("thuộc các nhóm từ 84.56 đến 84.65", "8466")); assert.ok(!goiTenNhom("phân nhóm 8456.11.10", "8456"));
  for (const [id, chu, nhom, dung] of [["chuong:72:cg:1:c", "x", "7202", true], ["phan:XV:cg:8:a", "x", "7404", true], ["phan:XV:cg:8:a", "x", "8404", false], ["chuong:90:cg:1:d", "thuộc nhóm 70.09", "7009", true], ["chuong:90:cg:1:d", "thuộc nhóm 70.09", "7010", false], ["chuong:43:cg:5", "Trong toàn bộ Danh mục", "5801", true],
    ["bieu:3105", "hàng của Chương này", "3101", true], ["bieu:3105", "hàng của Chương này", "3105", false], ["bieu:3105", "hàng của Chương này", "2801", false], ["bieu:8516", "trừ loại thuộc nhóm 85.45", "8545", true], ["nhom:7202:ct:1", "nhóm 72.02", "7202", false]]) assert.equal(chuGiaiApCho(id, chu, nhom), dung, `${id} ${nhom}`);
});
ca("định nghĩa áp ở dòng: chữ được định nghĩa phải có thật trong tên dòng và trong chú giải", () => {
  const cg = { "phan:XV:cg:8:a": "(a) Phế liệu và mảnh vụn", "phan:XV:cg:8:a:ii": "(ii) sản phẩm không thể sử dụng được" };
  const x = { truc: "congDung.dungCho", ma: "810197", chu: "Phế liệu và mảnh vụn", chuGiai: "phan:XV:cg:8:a:ii", trich: "không thể sử dụng được" };
  const the = (y, ten = "- - Phế liệu và mảnh vụn") => dungThe("8101", {}, { tenNhom: { idNut: "x", nguyenVan: "Vonfram" }, tenDong: [{ ma: "810197", nguyenVan: ten }], haiPhieu: { congDung: { ...x, ...y } }, chuGiai: cg }).net.congDung;
  assert.deepEqual(the({}).trongHaiPhieu, { truc: "congDung.dungCho", ma: "810197", bac: 6, chuGiai: "phan:XV:cg:8:a:ii", trich: "không thể sử dụng được" });
  assert.equal(the({}, "- - Loại khác").trangThai, "CHUA_THAY"); for (const y of [{ chu: undefined }, { chu: "Dây" }, { ma: "810199" }]) assert.equal(the(y).trangThai, "CHUA_THAY", JSON.stringify(y));
});

console.log(`test-ban-chat-do-chu-giai: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
