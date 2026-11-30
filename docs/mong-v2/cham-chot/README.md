# Soát 768 ứng viên mã chốt (CHOT_8) trước khi nạp từ điển — Móng v2

**Nguồn:** MiniMax 3.1 Flash đi bảng 4→6→8 cho 1.641 thực thể của 16 chương (đêm 29→30/11). 768 ca ra `CHOT_8`: câu trích đã ghim nguyên văn và hai hướng tra khớp nhau. Máy đã kiểm phần nguyên văn. Phần còn thiếu là **một mô hình mạnh khác dòng** đọc lại ca đó theo luật.

**Tệp vào:** `ung-vien.jsonl`. Mỗi dòng gồm `stt`, `id`, `ten` (tên hàng chú giải gọi đích danh), `nhom`, `nguon` (id mục chú giải), `maChon` (mã MiniMax chọn), `vet` (từng bậc: nút chọn và tối đa 3 câu trích).

**Tệp ra:** `ket-qua.jsonl`, mỗi dòng `{stt, id, maChon, ketLuan, maDung, lyDo, moHinh}`:
- `ketLuan` là một trong ba giá trị:
  - `DUNG`: mã đúng theo luật cho chính mặt hàng đó;
  - `SAI`: mã sai; ghi `maDung` nếu chắc, không chắc thì để trống;
  - `KHONG_DU`: tên hàng không đủ dữ kiện để chọn giữa các dòng cùng cấp.
- `lyDo`: một câu, nêu câu luật quyết định.
- `moHinh`: tên mô hình thật đã chấm (`actualModel`).

**Luật chấm:**
- Quy tắc 1 rồi Quy tắc 6, chỉ so các dòng cùng cấp gạch. Không đoán.
- Người chấm phải là mô hình mạnh khác dòng MiniMax: Gemini argon hoặc neon qua agy.
- **Cấm** MiniMax, Gemma, qwen, flash, lite làm người chấm.

**Nghiệm thu bằng máy:**
- Đủ 768 dòng, `stt` không trùng, `ketLuan` thuộc ba giá trị trên.
- Mọi `maDung` có 8 chữ số.
- Báo số đếm theo `ketLuan` và theo chương.
