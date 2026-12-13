# Vòng học tự động (#2988)

CEO yêu cầu 13/12/2026: sau mỗi vòng từ Bước 0, mỗi bước tìm kiếm, mỗi lần hỏi lại khách, hệ thống phải tự thu dữ liệu để đúc
từ điển và chỉ ra dữ liệu còn thiếu. Tài liệu này ghi cái đã chạy được, cách chạy, và cái chưa làm.

## Bốn nhịp

| Nhịp | Làm gì | Ở đâu | Trạng thái |
|---|---|---|---|
| 1. Ghi | Mỗi vòng trả lời ghi một dòng sổ vòng | `lib/tri-thuc/so-vong.js`, gọi từ `api/search.js` (chế độ `che_do=truong_hop`) | Chạy được, sau cờ `HS_SO_VONG` (mặc định tắt) |
| 2. Gom | Gộp sổ vòng và phản hồi sửa mã thành đầu vào Ngủ đêm và bảng lỗ hổng | `lib/tri-thuc/gom-so-vong.js`, `scripts/tri-thuc/gom-so-vong.mjs` | Chạy được, chạy tay |
| 3. Đúc và soát | Lò Ngủ đêm đúc tên bổ trợ có căn cứ, còn lại vào hàng chờ soát | `scripts/tri-thuc/ngu-dem.mjs` (có từ trước) | Chạy được, chạy tay; chưa tự mở PR |
| 4. Đo lại | Đo trên bộ thử sạch sau mỗi lần gộp dữ liệu | `scripts/do-cac-truong-hop.mjs`, `scripts/do-tu-chung-minh.mjs` | Chạy được, chạy tay |

## Một dòng sổ vòng có gì

`ts`, `duong`, `ms`, `cachDoc` (các cách Bước 0 đọc mô tả và số nhóm mỗi cách tìm ra), `ungVien` (tối đa 20 nhóm 4 số, số cách
đọc tìm ra, có bằng chứng tên trong kho hay không), `biBac`, `laBoPhan`, `trucHoi` (các trục máy đã hỏi lại), `tinHieu`.

Tín hiệu thiếu do máy tự gắn, không cần biết đáp án:

| Tín hiệu | Nghĩa |
|---|---|
| `KHONG_UNG_VIEN` | Không cách đọc nào ra nhóm |
| `KHONG_TEN_KHOP_KHO` | Không nhóm nào trong danh sách có bằng chứng tên trong kho thực thể: thiếu cầu nối tên sang luật |
| `DANH_SACH_BI_CAT` | Tìm thấy nhiều nhóm hơn số trả về: nhóm đúng có thể nằm ngoài danh sách |
| `CAC_CACH_DOC_LECH` | Từ 3 cách đọc trở lên mà nhóm đứng đầu chỉ một cách đọc tìm ra |
| `CO_NHOM_BI_BAC` | Có nhóm bị bác vì trái vật liệu hoặc trái trục khách nói rõ (để soát bác nhầm) |
| `THIEU_DU_KIEN_TRUC` | Các nhóm đứng đầu khác nhau ở một trục luật mà mô tả chưa nói; máy đã sinh câu hỏi (#2989), tên trục ghi ở `trucHoi` |

## Quyền riêng tư

- Chữ khách gõ (`moTa`) và mã lượt chỉ được ghi khi lượt đó mang `X-OZ-Chia-Se: 1` (#261). Không đồng ý thì dòng sổ chỉ có số
  đếm, nhóm ứng viên và tín hiệu.
- Trước khi ghi, chữ bị che: số điện thoại, thư điện tử, mã số thuế, IP nội bộ, số tờ khai, số hoá đơn / hợp đồng / lô, đơn
  giá, trị giá, số lượng; cắt còn 300 ký tự. Dữ kiện kỹ thuật của hàng (quy cách, điện áp, công suất) được giữ.
- Nhịp gom che lại một lần nữa và không đưa mô tả không đồng ý vào bất kỳ tệp nào.
- Hạn lưu 90 ngày, cắt bằng `npm run logs:prune` (`docs/retention-log.md`).
- Mã khách tự sửa (phản hồi) chỉ đi kèm làm gợi ý cho lò Ngủ đêm để phát hiện lệch; không tự thành từ điển.

## Cách chạy một đêm

```
# trên máy đang chạy dịch vụ, sau khi đã bật HS_SO_VONG=on
node scripts/tri-thuc/gom-so-vong.mjs --tu 2026-12-13
node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <thư mục ra>/vao-ngu-dem.jsonl --ra <thư mục ngoài repo>
```

Kết quả: `bang-lo-hong.json` (chương nào, tín hiệu nào đang thiếu nhiều nhất, mô tả nào lặp lại mà kho chưa có cầu nối),
`bo-sung-ngu-dem.jsonl` (tên bổ trợ lò tự nhận), `hang-cho-ngu-dem.jsonl` (chờ người hoặc mô hình mạnh soát).

## Đã đo (13/12/2026, chạy thử 8 vòng trên máy phát triển, không LLM)

8 vòng ra 8 dòng sổ, 7 mô tả khác nhau; tín hiệu `KHONG_TEN_KHOP_KHO` 5 vòng, `DANH_SACH_BI_CAT` 3 vòng. Đưa 7 tên vào lò Ngủ
đêm: **0 tên được lò tự nhận, 7 tên vào hàng chờ soát.** Tức là chuỗi đã thông từ đầu đến cuối, nhưng phần "tự đúc" của lò
hiện gần như không ra tên nào: lò chỉ nhận khi hai hướng đồng thuận có câu luật ghim được. Việc tăng số tên tự nhận là việc
của nhịp 3, chưa làm.

## Chưa làm

1. Ghi câu hỏi đã hỏi khách và câu trả lời (bước hỏi đáp S5, `lib/tri-thuc/noi-s5-hoi-dap.js`): chưa nối.
2. Ghi mã cuối cùng theo từng lượt: phản hồi sửa mã hiện không mang mã lượt, nên nhịp gom nối theo tên hàng chứ chưa nối
   theo lượt. Cổng thu nhận ca đã soát (`lib/tri-thuc/thu-nhan-ca-chot.js`) chưa nối.
3. Lịch chạy đêm tự động và PR nháp tự động: chưa có. Sổ vòng nằm trên máy chạy dịch vụ, nên lịch phải chạy ở đó.
4. Các đường khác (`/api/classify`, `/api/suggest`, đường Cloudflare) chưa ghi sổ vòng.
5. Cờ `HS_SO_VONG` chưa bật trên máy thật; chưa có số đo trên câu hỏi thật của khách.
