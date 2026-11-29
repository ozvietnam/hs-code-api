# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 15
- **Ngày:** 29/11/2026
- **Thợ:** `5060-agy`
- **Thẻ / PR:** `M-83` V1.3 (kiểm nội bộ `oz-pr-auditor` trước mở PR)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Khi dựng `dkCon` cho phần tử `phanTu` M-84b, phần tử thuần định tính bị kế thừa `kieu:"SO"`/`nguong` (bác oan 21 lần), `idKhac === dk.id` không chặn cụm cha tại cửa 4 số có `truc` (39/40 điều kiện), và nhánh `RE_NHANH`/`con0` ở nút con chưa gọi `taoCacMucCauHoi`.
- **Luật vi phạm:** `ADR-0012` (cổng bằng chứng & nguyên tử hoá `phanTu`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Chỉ giữ `kieu:"SO"`/`nguong` trên `dkCon` khi phần tử có chữ số, gắn `parentId` + `cumCha` để loại sạch cụm của chính điều kiện cha trong `kiemHopLeBangChung`, nối `taoCacMucCauHoi` vào cả nhánh `con0` và `RE_NHANH` trong `scripts/di-bang/di-bang.mjs`, đồng thời thêm 3 ca hồi quy tất định nâng `scripts/test-di-bang.mjs` lên `43/43` ca xanh trước khi mở Draft PR V1.3.
- **Lần thứ mấy:** 1
