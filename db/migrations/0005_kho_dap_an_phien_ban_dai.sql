-- 0005 — Nới cột kho_dap_an.phien_ban_bieu từ varchar(20) lên varchar(64) (việc T3, kho đáp án).
-- Lỗi gốc: 0003 khai varchar(20) nhưng tên phiên bản biểu thật (data/versions/index.json) dài tới 24 ký tự
-- (v3-2026-11-12-duong-1309 = 24, v6-2026-12-14-sua-co-so = 23). lib/kho-dap-an.js từng cắt còn 20 ký tự trước khi
-- ghi ⇒ dòng DUYET lưu "v6-2026-12-14-sua-co" và duocTraDapAn() so lệch phiên bản ⇒ không bao giờ được trả.
-- 64 ký tự: gấp hơn 2,5 lần tên dài nhất đang có; mã chặn cứng ở PHIEN_BAN_TOI_DA (lib/kho-dap-an.js), test khoá khớp.
-- Chỉ NỚI độ dài: không xoá cột, không đổi dữ liệu, không ghi lại bảng (Postgres nới varchar không viết lại bảng).
-- Idempotent: chạy lại khi cột đã là varchar(64) không đổi gì.

ALTER TABLE kho_dap_an ALTER COLUMN phien_ban_bieu TYPE varchar(64);
