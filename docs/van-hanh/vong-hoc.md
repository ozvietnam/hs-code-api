# Vòng học tự động (#2988)

CEO yêu cầu 13/12/2026: sau mỗi vòng từ Bước 0, mỗi bước tìm kiếm, mỗi lần hỏi lại khách, hệ thống phải tự thu dữ liệu để đúc
từ điển và chỉ ra dữ liệu còn thiếu. Tài liệu này ghi cái đã chạy được, cách chạy, và cái chưa làm.

## Bốn nhịp

| Nhịp | Làm gì | Ở đâu | Trạng thái |
|---|---|---|---|
| 1. Ghi | Mỗi vòng trả lời ghi một dòng sổ vòng (cả đường tìm kiếm và đường hỏi-đáp S5 `HOI_DAP_S5`) | `lib/tri-thuc/so-vong.js`, gọi từ `api/search.js` (`che_do=truong_hop`) và `lib/tri-thuc/noi-s5-hoi-dap.js` (cửa ra `/api/classify`, `/api/suggest`) | Chạy được, sau cờ `HS_SO_VONG` (mặc định tắt) |
| 2. Gom | Gộp sổ vòng, phản hồi sửa mã (nối ưu tiên theo `maLuot` từ `api/feedback.js`), ca đã soát tay (`thuNhanCaDaSoat`) và sổ bóng 5 đạo Cloudflare thành đầu vào Ngủ đêm, bản ghi bổ trợ đã xác nhận và bảng lỗ hổng | `lib/tri-thuc/gom-so-vong.js`, `scripts/tri-thuc/gom-so-vong.mjs` | Chạy được, chạy tay |
| 3. Đúc và soát | Lò Ngủ đêm đúc tên bổ trợ có căn cứ, còn lại vào hàng chờ soát | `scripts/tri-thuc/ngu-dem.mjs` (có từ trước) | Chạy được, chạy tay; chưa tự mở PR |
| 3b. Đúc thẳng ca đã chốt | Ca đã qua cổng `thuNhanCaDaSoat` đi thẳng tới `ducMucTuDienChuan`, không đòi tên có sẵn trong từ điển; mục công khai gộp vào `data/thuc-the/`, mục của khách vào `kho_dap_an` | `scripts/tri-thuc/chay-dem-vong-hoc.mjs` (`--duc-tu-dien-chuan`, `--ghi-thuc-the`, `--nap-kho-rieng`) | Chạy được, chạy tay; mặc định chạy khô |
| 4. Đo lại | Đo trên bộ thử sạch sau mỗi lần gộp dữ liệu | `scripts/do-cac-truong-hop.mjs`, `scripts/do-tu-chung-minh.mjs` | Chạy được, chạy tay |

## Một dòng sổ vòng có gì

- **Dòng tìm kiếm (`/api/search?che_do=truong_hop`):** `ts`, `duong`, `ms`, `cachDoc` (các cách Bước 0 đọc mô tả và số nhóm mỗi cách tìm ra), `ungVien` (tối đa 20 nhóm 4 số, số cách đọc tìm ra, có bằng chứng tên trong kho hay không), `biBac`, `laBoPhan`, `trucHoi` (các trục máy đã hỏi lại), `tinHieu`.
- **Dòng hỏi-đáp S5 (`loaiVong: "HOI_DAP_S5"`, từ `/api/classify` và `/api/suggest` qua `lib/tri-thuc/noi-s5-hoi-dap.js`):** `ts`, `duong`, `status`, `bacDaChungMinh`, `maChot`, `ungVien` (tối đa 10 nhóm 4 số), `cauHoiHoiKhach` (tối đa 10 khóa chuẩn `{ factKey, vaiTro, hinhThuc, canCu }`, không chứa chữ tự do), `khoaDaTraLoi` (tối đa 20 tên khóa đã có giá trị), `maCuoi` và `nguonXacNhan: "KIEM_VET_DAT"` (chỉ khi `maChot` đúng với mã 8 số hợp lệ), `tinHieu`. Khi bật `HS_SO_VONG` mà `HS_HOI_DAP_PHAN_VAI` đang tắt, phản hồi trả cho khách vẫn giữ nguyên tham chiếu gốc (không đổi một byte).

Tín hiệu thiếu do máy tự gắn, không cần biết đáp án:

| Tín hiệu | Nghĩa |
|---|---|
| `KHONG_UNG_VIEN` | Không cách đọc nào ra nhóm |
| `KHONG_TEN_KHOP_KHO` | Không nhóm nào trong danh sách có bằng chứng tên trong kho thực thể: thiếu cầu nối tên sang luật |
| `DANH_SACH_BI_CAT` | Tìm thấy nhiều nhóm hơn số trả về: nhóm đúng có thể nằm ngoài danh sách |
| `CAC_CACH_DOC_LECH` | Từ 3 cách đọc trở lên mà nhóm đứng đầu chỉ một cách đọc tìm ra |
| `CO_NHOM_BI_BAC` | Có nhóm bị bác vì trái vật liệu hoặc trái trục khách nói rõ (để soát bác nhầm) |
| `THIEU_DU_KIEN_TRUC` | Các nhóm đứng đầu khác nhau ở một trục luật mà mô tả chưa nói; máy đã sinh câu hỏi (#2989), tên trục ghi ở `trucHoi` |
| `PHAI_HOI_LAI_KHACH` | Lượt hỏi-đáp S5 cần hỏi thêm khách (`cauHoiHoiKhach` khác rỗng hoặc `status` là `NEED_FACTS`) |
| `DUNG_TRUOC_8_SO` | Lượt hỏi-đáp S5 có `bacDaChungMinh` nhưng chưa đạt bậc 8 số |
| `CF_<LY_DO>` | Bản ghi từ sổ bóng 5 đạo Cloudflare rơi vào hàng chờ (ví dụ `CF_SAI_LECH_RO`, `CF_THIEU_CHUNG_CU_KIEM_VET`, `CF_THIEU_HOAC_SAI_CHUNG_CU`) |

## Quyền riêng tư

- Chữ khách gõ (`moTa`), mã lượt (`maLuot`) và nội dung hỏi-đáp (`hoiDap`) chỉ được ghi khi lượt đó mang `X-OZ-Chia-Se: 1` (#261). Không đồng ý thì dòng sổ chỉ có số đếm, nhóm ứng viên, khóa câu hỏi/trả lời và tín hiệu (`coChu: false`).
- Trước khi ghi, chữ bị che: số điện thoại, thư điện tử, mã số thuế, IP nội bộ, số tờ khai, số hoá đơn / hợp đồng / lô, đơn giá, trị giá, số lượng; cắt còn 300 ký tự cho `moTa` và 160 ký tự cho mỗi câu hỏi / câu trả lời trong `hoiDap`. Dữ kiện kỹ thuật của hàng (quy cách, điện áp, công suất) được giữ.
- Nhịp gom che lại một lần nữa (kể cả phản hồi, ca đã soát và sổ bóng 5 đạo Cloudflare) và không đưa mô tả không đồng ý vào bất kỳ tệp nào.
- Hạn lưu 90 ngày, cắt bằng `npm run logs:prune` (`docs/retention-log.md`).
- Phản hồi sửa mã (kể cả khi nối theo `maLuot` từ `api/feedback.js`) không có vết kiểm chứng luật chỉ đi kèm làm `goiYChuyenGia` cho lò Ngủ đêm, không vào `da-xac-nhan-bo-tro.jsonl`. Chỉ ca vượt qua cổng `thuNhanCaDaSoat` (`lib/tri-thuc/thu-nhan-ca-chot.js`) mới thành bản ghi bổ trợ lớp `BO_TRO` (0 ghi đè kết luận M-82).
- Ca của khách và phản hồi nhân viên không bao giờ ra `data/thuc-the/`: đường ghi chỉ nhận ca có `nguon` dạng `tb-tchq:<số>` mà số đó thuộc nửa được đúc (`lib/tri-thuc/chia-doi-tb-tchq.js`). Phần còn lại chỉ vào `kho_dap_an` qua `napSeedDuyet` khi có cờ `--nap-kho-rieng`.

## Cách chạy một đêm

```
# trên máy đang chạy dịch vụ, sau khi đã bật HS_SO_VONG=on
node scripts/tri-thuc/gom-so-vong.mjs --tu 2026-12-13 \
  --ca-da-soat <đường dẫn ca-da-soat.jsonl> \
  --bong-cf <đường dẫn hang-cho-bong-5-dao.jsonl>
node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <thư mục ra>/vao-ngu-dem.jsonl --ra <thư mục ngoài repo>
```

Mặc định nếu bỏ qua hai cờ tùy chọn, lệnh tự đọc `tri-thuc/ca-da-soat.jsonl` và `tri-thuc/hang-cho-bong-5-dao.jsonl` trong thư mục dữ liệu (bỏ qua êm nếu chưa có tệp).

Kết quả đầu ra:
- `bang-lo-hong.json`: chương nào, tín hiệu nào đang thiếu nhiều nhất (gồm cả `CF_*`), câu hỏi nào bị hỏi lại nhiều nhất (`cauHoiThuongHoi`), mô tả nào lặp lại mà kho chưa có cầu nối.
- `vao-ngu-dem.jsonl`: đầu vào chuẩn cho lò Ngủ đêm gồm mục từ sổ vòng (`sv-`), phản hồi (`ph-`), ca đã soát (`cds-`) và sổ bóng 5 đạo Cloudflare (`cf-`).
- `da-xac-nhan-bo-tro.jsonl` (chỉ tạo khi có ca đạt): các bản ghi lớp `BO_TRO` (0 ghi đè M-82) đã qua `thuNhanCaDaSoat`, vẫn nằm ngoài `data/thuc-the/`.
- Chạy tiếp lò Ngủ đêm ra `bo-sung-ngu-dem.jsonl` và `hang-cho-ngu-dem.jsonl`.

## Đúc ca đã chốt vào từ điển

```
node --no-warnings scripts/tri-thuc/chay-dem-vong-hoc.mjs --tep-ca-da-soat <ca-da-soat.jsonl> \
  --duc-tu-dien-chuan --ra <thư mục ngoài repo>            # chạy khô: in gopThucThe.seGhi, daCo, boQua
  ... --ghi-thuc-the                                       # ghi mục công khai rồi mở PR như mọi thay đổi dữ liệu
  ... --nap-kho-rieng                                      # nạp mục của khách vào kho_dap_an
```

- **Đầu vào của ca:** `dungCaTuSoCa` dựng ca từ sổ ca hội thoại đã đi tới mã 8 số, kèm người chốt. `/api/feedback` cũng thành ca khi gửi đủ `canCuCau`, `vetKiemTra` và có người chốt (`chosenBy`, hoặc phản hồi đã được duyệt); `agrees: true` lấy mã máy đã đưa (`hsCodeAtTime`) làm mã được xác nhận. Thiếu căn cứ thì vẫn chỉ là gợi ý cho hàng chờ.
- **Điều kiện của mục:** mỗi bước rẽ trên cây biểu là một điều kiện. `nguonDuKien: MO_TA` là lời mô tả gốc đã nói; `TRA_LOI` là chỉ có nhờ hỏi thêm, nên lần sau khách chưa nói thì vẫn hỏi. Khi gộp vào `data/thuc-the/`, điều kiện mà tên ngắn chưa nói thành giả định phải nói rõ với khách.
- **Tên ngắn:** danh từ hàng do Bước 0 rút ra, phải nằm nguyên văn trong lời mô tả gốc. Trùng món khác mã trong kho hoặc trong cùng mẻ thì không gắn.
- **Cổng trước khi ghi:** đã có cùng tên cùng mã thì bỏ qua (`DA_CO`); kho có món khác mã mà tên lồng nhau thì bỏ (`VA_MUC_KHAC`); thông báo khác gọi cùng tên mà ra mã khác thì bỏ (`THONG_BAO_KHAC_MA`); ca tụt trên bộ thử thì không ghi gì.
- **Đo 22/12/2026, 46 ca từ thông báo công khai thuộc nửa được đúc:** trước khi sửa vào 46, đúc 0. Sau khi sửa đúc 46, gộp vào kho 39, đã có sẵn 1, cổng chặn 5, người soát bỏ 1 (robot AGV: mã 84287000 chỉ đúng khi xe gắn băng tải). Tra lại bằng tên ngắn: 1 lên 41, đều đúng mã. Nửa để đo không đổi: 2.129 câu, 6 câu có kết luận, 5 đúng, 1 sai. 3.149 mục cũ không đổi kết luận nào.

## Đã đo (13/12/2026, chạy thử ngoại tuyến không LLM)

- **Đợt 1 (8 vòng `/api/search?che_do=truong_hop`):** 8 dòng sổ, 7 mô tả khác nhau; tín hiệu `KHONG_TEN_KHOP_KHO` 5 vòng, `DANH_SACH_BI_CAT` 3 vòng. Đưa 7 tên vào lò Ngủ đêm: 0 tên tự nhận, 7 tên vào hàng chờ soát (tăng tỷ lệ tự đúc thuộc nhịp 3).
- **Đợt 2 (nối đủ Mục 2 + 3 + 5 qua `gom-so-vong.mjs`):** 4 vòng `HOI_DAP_S5` (2 đồng ý chia sẻ có chữ, 2 không đồng ý chia sẻ không lọt chữ khách; 1 ca chốt 8 số đạt kiểm vết), 1 phản hồi sửa mã chỉ gửi `maLuot`, 2 ca đã soát (`s5-05` đủ vết và `s5-06` thiếu vết), 1 bản ghi sổ bóng 5 đạo Cloudflare `SAI_LECH_RO` có số điện thoại / MST / số tờ khai. Kết quả gom (`EXIT=0`): `noiTheoMaLuot: 1`, `caDaSoatDat: 1`, `caDaSoatTuChoi: 1`, `tuBong5Dao: 1`, `daXacNhanBoTro: 1` (vượt `kiemBatBienNguDem` với `soGhiDeKetLuan: 0`), `vaoNguDem: 4`, `cauHoiThuongHoi` đứng đầu là `cong_suat_dinh_muc_watts` (2 lần), tín hiệu `PHAI_HOI_LAI_KHACH: 3`, `DUNG_TRUOC_8_SO: 2`, `CF_SAI_LECH_RO: 1`; 0 PII lọt ra đầu ra. Bộ kiểm `scripts/test-so-vong.mjs` tăng từ 24 lên 42 ca xanh (0 ca đỏ).

## Chưa làm

1. Lịch chạy đêm tự động và PR nháp tự động: chưa có. Sổ vòng nằm trên máy chạy dịch vụ, nên lịch phải chạy ở đó.
2. Cờ `HS_SO_VONG` chưa bật trên máy thật; chưa có số đo trên câu hỏi thật của khách và chưa tăng tỷ lệ tự đúc ở nhịp 3 lò Ngủ đêm.
