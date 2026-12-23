#!/usr/bin/env node
/**
 * In thẻ bản chất của một nhóm 4 số (ADR-0023 mục 5). Tất định, 0 LLM.
 *
 *   node scripts/ban-chat/xem-the.mjs 0303          mặt người đọc (Markdown)
 *   node scripts/ban-chat/xem-the.mjs 0303 --json   mặt máy đọc (JSON)
 */
import { dungTheChoNhom } from "./kho-the.mjs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { veTheNguoiDoc } = require("../../lib/ban-chat/the-ban-chat.js");

const nhom = (process.argv[2] || "").replace(/\D/g, "");
if (!/^\d{4}$/.test(nhom)) { console.error("Cách dùng: node scripts/ban-chat/xem-the.mjs <nhóm 4 số> [--json]"); process.exit(2); }
const the = dungTheChoNhom(nhom);
if (!the) { console.error(`Không có sổ tay cho nhóm ${nhom}`); process.exit(1); }
console.log(process.argv.includes("--json") ? JSON.stringify(the, null, 2) : veTheNguoiDoc(the));
