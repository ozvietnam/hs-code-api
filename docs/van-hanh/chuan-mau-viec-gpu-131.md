# Chuẩn Mẫu Đăng Ký Việc GPU Nhà `.131` (`ADR-0039/0043`) & Kế Hoạch 5 Tầng Nguồn Lực

> **Quy định CEO (`17/12/2026`, hiệu lực từ việc `#68+`):** Giữ nguyên `#30` (`72g`) & `#67` (`16g`) đang xếp hàng đêm `17/12`; cấm gọi `gpu-viec huy` lên hàng đợi đó. Mọi script và phiếu đăng ký mới từ `#68+` bắt buộc qua cổng `node scripts/chuan-viec-gpu-131.mjs` để đạt đủ `10/10` điều kiện.

## 1. Khuôn Lệnh Chuẩn 10 Trường (`gpu-viec dang-ky`)

```bash
gpu-viec dang-ky \
  --ten "<ten-viec <= 120 ky tu, khong trung>" \
  --chu "hs-code-api" \
  --lenh "cd repo && node scripts/<viec>.mjs --vao=\"../vao.jsonl\" --ket-qua-jsonl=\"\$OZ_GPU_KET_QUA\" && node scripts/<tu-cham>.mjs \"\$OZ_GPU_KET_QUA\"" \
  --thu-muc "/home/oz/gpu-viec/hs-code-api/<slug-viec>" \
  --vao "/home/oz/gpu-viec/hs-code-api/<slug-viec>/vao.jsonl" \
  --ket-qua "ket-qua.jsonl" \
  --mo-hinh "gemma4:31b" \
  --luong 1 \
  --uoc-phut 120 \
  --chi-dem \
  --doc-ket-qua "<Ai doc + duong dan thu hoach + nguong dat mo PR>" \
  --bo-thi-mat "<Hau qua nghiep vu that cho khach hoac san pham neu bo viec>" \
  --mo-ta-ceo "<Mot cau tieng Viet doi thuong 20-220 ky tu: viec nay lam gi, duoc ich gi>"
```

## 2. Bảng Kiểm 10 Điều Kiện Sắt (Bắt Buộc Từ `#68+`)

1. **`--ten` & `--chu`:** Tên ngắn (`3–120` ký tự), `--chu` là `hs-code-api`.
2. **`--mo-ta-ceo` (`20–220` ký tự tiếng Việt đời thường):** Viết cho CEO đọc trên màn hình `/tong-quan#hom-nay`. **Cấm** đưa tên mô hình, tên tệp, lệnh, cờ kỹ thuật, card, dung lượng VRAM hay ký tự phần trăm ASCII (`0x25`).
3. **`--vao` (bắt buộc):** Tệp JSONL đầu vào (mỗi dòng có `id` duy nhất) để bảng tính tiến độ và giờ còn lại.
4. **`--ket-qua`:** Tệp JSONL đầu ra (`ket-qua.jsonl`), mỗi dòng có `id`, ghi nối và `flush()` ngay khi xong từng mục.
5. **`--thu-muc`:** Đặt dưới `/home/oz/gpu-viec/hs-code-api/<slug>` ngoài kho git; xong việc thu hoạch kết quả sạch về kho.
6. **`--lenh` (6 yêu cầu vận hành):**
   - Đọc `OZ_GPU_URL`, `OZ_GPU_MODEL`, `OZ_GPU_LUONG`, `OZ_GPU_KET_QUA` qua cổng `.131:11439` (`72g`) hoặc `.131:11437` (`16g`); cấm hardcode cổng thô `11434/11436/1234`.
   - Vượt **Cổng Thử Ngắt `180s` (`GIAY_THU_NGAT`)**: ngắt `SIGTERM` sau `3` phút, chạy lại bỏ qua `id` đã xong, `0` trùng lặp.
   - Gặp HTTP `429`/`503`: chờ theo `Retry-After` (tối đa `30` phút/mục).
   - Tham số chống lỗi đo thật: script GPU mới gọi qua **`/api/chat`** (`mode: 'ollama'` của `xacDinhEndpointGpu` + `taoThanYeuCauGpu`) để dùng `options.num_predict >= 4096` (`gemma4:31b`) và `options.repeat_penalty: 1.1` (`qwen3.5:9b`) cho tác vụ sinh câu chữ dài. Riêng tác vụ trích chọn JSON ngắn (`chonJsonNgan: true` trong `thamSoMoHinhGpuChuan`) giữ `repeat_penalty: 1.0` cho `qwen3.5:9b` vì `repeat_penalty: 1.1` phạt cả token trong prompt làm `do-hoi-thoai` (#122 trên `.131`) tụt `dung8So` từ `59/424` (#67) xuống `16/424` (đã đối chứng 1-đối-1 trên `.131:11437`: `1.0` trả đúng `{"traLoi":[{"khoa":"k","giaTri":"a"}]}`, còn `1.1` bẻ thành `{"traLoi":[{"khoa":"b","giaTri":"pho mai tuoi"}]}`). Không gửi `repeat_penalty` ở cấp gốc `/v1/chat/completions` vì lớp tương thích OpenAI của Ollama bỏ qua trường này (đã đo trên `.131:11437`, `qwen3.5:9b`, `seed=7`: `/v1/chat/completions` ra chuỗi giống nhau hoàn toàn khi `repeat_penalty=2.0`, trong khi `/api/chat` thay đổi đầu ra ngay lập tức).
   - Riêng `scripts/do-hoi-thoai.mjs` mặc định giữ nguyên `max_tokens=400` trên `/v1/chat/completions` để không làm gãy mốc so sánh cũ (`235/531` của lô 1) và luôn ghi `thamSoGui` vào `ket-qua.jsonl` lẫn `--tong-tu-jsonl`; nếu đổi qua `/api/chat` bằng `--cong-gpu-api-chat` thì bắt buộc truyền `--chong-lap=1.0` (cổng `kiemPhieuDangKyGpu` bắt buộc có `--chong-lap` và chặn `--chong-lap > 1.0`), và lô đầy đủ (`1692` hoặc `lo-[123]` không có `--cho-nhom-dung`) bắt buộc truyền `--buoc=1`. Bước tự chấm `buoc_tu_cham` chỉ nhận bước tự chấm thực sự (`tu-cham*`, `cham-diem*`, `cham-doc-phan-quyet*`, `cham-bo-de-bay*`, `cham-kho-dap-an*`, `kiem-*`, `--tong-tu-jsonl`, `--min-pass-rate`, `--kiem`; không nhận `cham-cheo-*`).
   - Kèm **cổng tự chấm cuối lệnh** (có bước kiểm ca bẫy / bộ chuẩn, trượt trả mã `1`).
   - Tuân thủ **Tường lửa `Luật 91` (`0` PII)**: dữ liệu công cộng sạch hoặc nội mạng không chứa SĐT/CCCD/MST/tờ khai khách thật.
7. **`--doc-ket-qua`:** Ghi rõ người đọc, tệp đọc và điều kiện đạt để mở PR.
8. **`--bo-thi-mat`:** Nêu đúng **hậu quả nghiệp vụ**, không viết câu né kỹ thuật kiểu `"Không dữ liệu khách hàng"`.
9. **Phân làn & `--chi-dem`:** `72g` (`gemma4:31b`, `qwen4:35b-a3b`) gắn `--chi-dem` cho lô nặng (hoặc chạy tự động khi `RANH`); `16g` (`qwen3.5:9b`, `bge-m3`, `nomic-embed-text-v2-moe`, `qwen3-embedding`) mở suốt ngày đêm.
10. **Kiểm tự động trước khi nộp:** Chạy `node scripts/chuan-viec-gpu-131.mjs --kiem-json=<phieu.json>` hoặc gọi `kiemPhieuDangKyGpu()` + `taoThanYeuCauGpu()` dùng chung.

## 3. Phân Bổ Việc Theo 5 Tầng Nguồn Lực

Xem phân bổ việc theo `5` tầng nguồn lực (GPU `72g`, GPU `16g` / `5060`, `9Router`, Đội Thợ `0-Ultra-Token`, `Antigravity Ultra` tỉ lệ `10 - 80 - 10`) trong bản cập nhật [`../roadmap.md`](../roadmap.md) (`#3173`) và sổ điều hành `oz-infra-codex` (`dieu-hanh/chuan-mau-viec-gpu-dem-va-phan-bo-nguon-luc.md`).
