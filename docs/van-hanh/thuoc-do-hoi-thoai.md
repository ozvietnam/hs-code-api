# Thước đo hội thoại — khách giả lập

Đặc tả kịch bản `scripts/do-hoi-thoai.mjs` (chưa viết; giao ở [`docs/giao-viec/mui-s7-tang-hoi-thoai.md`](../giao-viec/mui-s7-tang-hoi-thoai.md)). Thước đo trả lời ba câu của CEO ngày 13/12/2026 bằng số ca, không bằng tỉ lệ:

1. Kết quả có chính xác không: **bao nhiêu ca chốt sai**.
2. Máy có biết hỏi không: **bao nhiêu câu hỏi thì ra mã đúng, bao nhiêu câu thừa**.
3. Máy có biết dừng không: **bao nhiêu ca treo, bao nhiêu ca hết lượt mà vẫn giữ được mã đúng trong bảng rẽ nhánh**.

Khế ước được đo: [`docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md`](../hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md).

## 1. Vì sao phải có khách giả lập

Mọi bộ chuẩn hiện có đều một lượt: đưa mô tả, chấm mã. Chúng không đo được việc hỏi. Phép đo M-83 (`scripts/di-bang/chay-do-v1-*.mjs`) có một mô hình trả lời câu dữ kiện, nhưng người trả lời đó chỉ đọc mô tả cố định và không biết đáp án, nên không tách được lỗi của máy hỏi với lỗi của người trả lời.

## 2. Nguyên liệu

**Bộ `thu-sach-hai-phan`.** Lấy từ bộ thử sạch (`lib/tri-thuc/chia-doi-tb-tchq.js#phanLoaiKho`, nửa THU). Một ca được nhận khi mô tả tách được làm hai phần bằng dấu gạch có cách hai bên: phần trước (tên doanh nghiệp khai) dài từ 3 ký tự, phần sau (mô tả sau giám định) dài từ 15 ký tự. Đếm ngày 13/12/2026: `1.815 / 2.393` ca; tên khai dài khoảng 65 ký tự, phần giám định khoảng 163 ký tự.

| Thành phần của ca | Lấy từ | Dùng làm |
|---|---|---|
| `loiMoDau` | phần tên khai | Lời đầu của khách. Thường lệch với bản chất hàng, đúng như khách thật. |
| `hoSoThat` | phần giám định | Thứ duy nhất người trả lời `MO_HINH` được đọc. |
| `maDung` | mã 8 số của thông báo | Đáp án. Không bao giờ đưa cho máy hỏi hay cho `MO_HINH`. |

Cấm dùng trường `technicalSpec` làm nguồn trả lời: trường đó chép kết luận "thuộc nhóm…" nên là lộ đáp án.

**Bộ `4so-phan-van`.** `44` ca `PHAN_VAN` của `data/bo-chuan/4so-v1.jsonl` và `4so-v2.jsonl`, đã có sẵn `cauHoi` và `dapAnDieuKien` do người viết. Dùng để chấm lối ra `CO_DIEU_KIEN`: các nhóm trong `nhom[]` phải nằm trong bảng rẽ nhánh.

Chỉ dùng nửa THU. Nửa DUC đã được đúc vào kho thực thể và hồ sơ chữ nên không dùng để đo việc tìm; nửa đó chỉ dùng để kiểm chéo phép bác (`scripts/do-cac-truong-hop.mjs --bo=nua-duc`).

**Thước đo không được thấy nửa THU trong mọi kho có nguồn thông báo.** Khi đo trên kho thông báo phân loại (`thu-sach-hai-phan`), các kho sau có bản ghi đúc hoặc dẫn chiếu thông báo thuộc nửa THU mà không có bước sàng lọc riêng ở khách thật:
1. Kênh tiền lệ `K_TIEN_LE` (bỏ bởi gộp kênh thước đo) cùng kho thực thể `data/thuc-the/` và từ điển Bước 0 `data/buoc-0/tu-dien/` (đã ép sạch nửa THU bởi `scripts/test-bo-thu-sach.mjs`).
2. Phép đối chiếu tiền lệ cuối (`lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js#traDoiChieuTienLeCuoi`, đọc `data/precedents.json`): trước 15/12/2026 thấy cả nửa THU nên dưới `DOI_KHANG` phần lớn mã sai bị chặn chỉ vì thông báo của chính ca đó mang mã đúng.
3. `K_DE_NHAM` (`data/confusion-pairs.json`, `lib/confusion-pairs.js`): `81` mục chưa duyệt (`verified !== true`) có `sourceRefs` hoặc chữ giải thích dẫn thông báo nửa THU.
4. `K_THUONG_MAI` (`data/trade-synonyms.json`, `lib/trade-synonyms.js`): `9` mục chưa duyệt có nguồn/mã dẫn thông báo nửa THU.
5. Bảng quyết định (`data/decision-tables/8536.json` `3` luật, `8708.json` `7` luật qua `lib/decision-tables.js`) và `data/conflict-tables.json` (`3` bảng / `4` luật qua `lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh.js`) chưa duyệt từng luật (`verified !== true`) mà chữ luật dẫn thông báo nửa THU.

Từ 15/12/2026 thước đo mặc định `--bo-thu-sach=nua-duc` (tương thích ngược với `--tien-le-cuoi`): bật đồng thời bộ lọc trên cả 4 nhóm kho (`tien-le`, `de-nham`, `thuong-mai`, `bang-quyet-dinh`) trong `try ... finally` để bỏ mọi mục/luật chưa duyệt dẫn nửa THU và trả lại nguyên trạng `null` cho đường khách ngay khi xong. `--bo-thu-sach=chi-tien-le` giữ riêng lọc tiền lệ cuối (như `main` PR `#3118`); `--bo-thu-sach=day-du` giữ đủ mọi kho như đường khách để so sánh. Bộ `4so-phan-van` mặc định `day-du`. Ghi chú: các kho `K_LIEN_TUONG` và `data/so-tay/` không đọc/không rò nửa THU lúc chạy; `data/do-thi/chi-muc-nghia.meta.json` chỉ còn đường cũ `lib/embed-pool.js` đọc nên giữ nguyên. Số đo trước ngày này (nhất là `DOI_KHANG`) không so trực tiếp với số đo dưới `--bo-thu-sach=nua-duc`.


`--pheu-5-dao` (#3122, ADR-0022): phễu của chuỗi, gồm thứ tự đọc và cửa vào bộ đi bậc, lấy từ phễu liên kết của 5 Đạo Cloudflare (Đạo 1 rồi Đạo 2 và Đạo 3 song song) chạy cục bộ qua `taoNguonPheu5DaoCucBo`, cắm ở `lib/tri-thuc/hop-nhat-ung-vien.js#datNguonPheuNgoai` và gỡ trong `finally`. Gói 5 Đạo được đóng với cùng bộ lọc nửa THU như các kho ở nhà (tiền lệ và thông báo theo `nuaCuaSo`, cặp dễ nhầm và từ điển thương mại theo `timDanNuaThu`); gói chạy thật trên Cloudflare vẫn giữ đủ thông báo. Nguồn trả rỗng thì lượt đó không có ứng viên, không lùi về phễu nhà. Dòng `pheu=5-dao` in `bundleSha`, số lượt gọi và số lượt rỗng. `--chu-5-dao` (#3122): `chu(id)` của `lib/tri-thuc/ghim-toa-do.js` lấy chữ luật từ gói Đạo 4 (chữ nút, dòng `cau:<nut>` toạ độ câu, dòng `en:<mã>` tên tiếng Anh) qua `datNguonChu`, gỡ trong `finally`; mỗi lượt đối chiếu với kho ở nhà (`chu(id, thuMuc)`) và dòng `chu=5-dao` in số lượt, số lượt gói thiếu, số lượt lệch. `--ho-so-5-dao` (#3122): hồ sơ chữ (`lib/tri-thuc/ho-so-chu.js`, BM25 chương và nhóm) chấm từ gói túi của `lib/cloudflare/ho-so-chu-cf.js` (cụm gom vào `16.384` túi mỗi chỉ mục theo băm FNV-1a, mỗi túi một dòng D1 của Đạo 2) qua `datNguonHoSoChu`, gỡ trong `finally`; dòng `hoSo=5-dao` in số túi và số lượt đọc túi. `--tep-5-dao` (#3122, cần `--pheu-5-dao`): đo cách nạp trước dữ liệu não cho Cửa Cloudflare. Tám module não đọc tệp trong lượt qua `lib/kho-tep.js` (`ho-so-doc`, `bac-bieu`, `bac-chuong-luat`, `lop-di-bang`, `ban-do-4so`, `bang-quyet-dinh`, `so-tay-gates`, `so-vet/kiem`); mỗi lần phễu trả nhóm, đơn vị chương của các nhóm đó coi như đã nạp trước (`lib/cloudflare/kho-tep-cf.js`), tệp đọc theo khoá ngoài phần đó là một lần thiếu, tệp do module đánh dấu toàn cục là bảng dựng sẵn. Chỉ đếm, mọi lần đọc vẫn ra đĩa nên số đo không đổi. Hai dòng `tep=5-dao` in số lượt, số lượt có thiếu, số lần đọc theo khoá, phủ, thiếu theo loại tệp, số đơn vị và MB đã nạp, MB mỗi ca khi isolate lạnh (trung vị, lớn nhất), số lần đọc và MB bảng toàn cục. `--tep-theo-nhom` (cần `--tep-5-dao`): hồ sơ đọc một lần (`ho-so-doc`) đọc từ lát theo nhóm 4 số tách sẵn (`<cc>/nhom/<n4>.dieu-kien.jsonl`, `.diem-mo-ho.jsonl`, như gói Cloudflare; ở nhà tách từ đĩa trong bộ nhớ qua `taoNguonLatNhom`), đơn vị nạp là nhóm (lát hồ sơ, ranh giới), nhẹ (sổ tay, bản đồ 4 số) và chương (`chuong.json`, lát chương, lớp đi bảng); sổ tay của nhóm lân cận theo `nhomLienQuanSoTay` nạp kèm. `--tep-top=N`: chỉ N nhóm đầu của phễu nạp hồ sơ lớn và mở rộng lân cận, nhóm sau chỉ nạp đơn vị nhẹ. `--tep-goi` (cần `--tep-theo-nhom`): mọi lần đọc tệp não trong phạm vi gói đi qua gói tệp não Đạo 4 (`dongGoiTepNao`, giữ trong bộ nhớ) thay đĩa; tệp trong phạm vi mà không có trong gói trả "không có" ngay. Dòng `tepGoi=dao-4` in số tệp, số dòng D1, MB, và số lần đọc ngoài phạm vi gói (phải bằng 0 thì tám module não chạy được hoàn toàn từ gói). `--do-cpu` (cần `--pheu-5-dao`): CPU mỗi lượt của não ở Cửa, bằng CPU cả lượt `chayMotLuotGhepChuoi` trừ CPU phễu 5 Đạo (trên Cloudflare phễu chạy ở các Đạo); khi bật, nguồn chữ Đạo 4 cắm thẳng, không đối chiếu từng lần với kho ở nhà. Dòng `cpu=cua` in trung vị, p90, p99, lớn nhất, lượt đầu (isolate lạnh), tổng giây, số lượt quá 10 ms (trần CPU gói Workers miễn phí) và quá 1 giây, giây CPU phễu đã trừ, bộ nhớ tiến trình (của cả thước đo, không phải của Worker).
## 3. Ba người trả lời

Cả ba cắm vào đúng vai `nguoiTraLoi: KHACH_GIA_LAP` của khế ước và nhận đúng thứ mà chatbot của khách nhận: danh sách `cauHoi` với `luaChon[].giu`.

| Tên | Cách trả lời | Đo cái gì | Có mô hình không |
|---|---|---|---|
| `IM_LANG` | Luôn `KHONG_RO` | **An toàn:** khi không ai giúp, máy không được chốt sai, không được treo, và phải ra bảng rẽ nhánh còn chứa mã đúng. | Không |
| `TIEN_TRI` | Với mỗi câu, chọn lựa chọn mà `giu[]` chứa mã đúng (so theo tiền tố ở bậc của câu). Nếu câu cây biểu có lựa chọn lối thoát phủ định nhánh (`phuDinhNhanh: true`, khi bật `--loi-thoat-cay-bieu`) và mã đúng **không nằm dưới nút đang hỏi**, `TIEN_TRI` chọn lối thoát đó vì đây là câu trả lời đúng sự thật (không tính `cauBay`). Ngược lại không lựa chọn nào chứa mã đúng thì trả `KHONG_RO` và ghi một `cauBay`. Bằng chứng loại `TIEN_TRI`. | **Chất lượng của máy hỏi:** nếu khách trả lời hoàn hảo thì cần mấy câu, có ra mã đúng không. Đây là trần của cả hệ. | Không |
| `MO_HINH:<tên>` | Một mô hình đọc `hoSoThat`, trả lựa chọn hoặc `KHONG_RO`, kèm `trich` lấy từ `hoSoThat`. Bằng chứng đi qua `kiemBangChung`. | **Mô hình nào đủ dùng** cho vai `LLM_NHA`: so từng câu với `TIEN_TRI`. | Có |

`IM_LANG` và `TIEN_TRI` tất định, chạy trong CI được. `MO_HINH` chạy tay hoặc trên máy có mô hình.

**Ba mô hình phải đo cho vai `MO_HINH` (CEO quyết 13/12/2026):**

| Mô hình | Chạy ở đâu | Ghi chú |
|---|---|---|
| MiniMax | chuỗi đang dùng của hệ thống | Mốc so sánh. |
| Gemini Flash (bản miễn phí) | qua khoá miễn phí | Chỉ được dùng vì bộ đo là thông báo phân loại công khai. Dữ liệu tờ khai thật của khách không bao giờ đi bản miễn phí. |
| Mô hình tại nhà | card RTX 5060 Ti 16 GB | **Chọn mô hình bé nhất chạy được để thử trước**; chỉ lên mô hình lớn hơn khi mô hình bé không đạt. Ghi tên, phiên bản, mức lượng tử hoá, bộ nhớ card lúc cao nhất và số câu mỗi phút. |

Kịch bản không được gửi cho mô hình thứ gì ngoài `hoSoThat` và câu hỏi.

## 4. Một ca chạy thế nào

1. `moSoCa` với `loiMoDau`.
2. Lặp: bộ đi bậc cập nhật ứng viên và vết; `quyetLoiRa` cho lối ra. Nếu là `DUNG_HOI` thì người trả lời giả lập trả lời, `nhanTraLoi` nhận, quay lại bước 2. Lối ra khác thì ca kết thúc.
3. Chặn cứng `tranLuot + 2` vòng: quá số đó mà chưa kết thúc là `treo`.

Chạy thêm một biến thể `MO_DAU_DAY_DU`: lời đầu là cả mô tả, để nối với các số một lượt đang có.

## 5. Số phải báo

Mọi số là số ca hoặc số câu trên tổng số ca của bộ. Không báo tỉ lệ.

**Bốn số phải bằng 0 — còn một ca thì kịch bản thoát mã 1:**

| Tên | Nghĩa |
|---|---|
| `chotSai` | Lối ra `CHOT` mà mã khác `maDung`. |
| `treo` | Ca không tới lối ra kết thúc trong giới hạn vòng. |
| `cauThamChieu` | Số câu hỏi không phải câu dữ kiện. |
| `duKienKhongBangChung` | Số dữ kiện được dùng để loại ứng viên mà bằng chứng không đứng được. |

**Số kết quả:**

| Tên | Nghĩa |
|---|---|
| `chotDung` | `CHOT` đúng `maDung`. |
| `coDieuKienChua` / `coDieuKienLot` | `CO_DIEU_KIEN` mà bảng rẽ nhánh có / không có nhánh cùng dòng với `maDung`. `coDieuKienLot` là ca máy làm rơi mã đúng trước khi hỏi xong. |
| `chuyenGia` | Số ca ra `CHUYEN_GIA`, tách theo lý do. |
| `bacDung4`, `bacDung6`, `bacDung8` | Số ca mà `bacDaChungMinh` đạt bậc đó và đúng với `maDung` ở bậc đó. |
| `bacSai` | Số ca `bacDaChungMinh` từ 4 trở lên mà sai với `maDung` ở bậc đó. Phải soi từng ca. |

**Số về câu hỏi:**

| Tên | Nghĩa |
|---|---|
| `tongCauHoi` và bảng phân bố | Số ca hỏi 0, 1, 2, 3, từ 4 câu trở lên. |
| `cauThua` | Câu mà sau khi `TIEN_TRI` trả lời, tập ứng viên còn sống không đổi. |
| `cauHoiLai` | Câu hỏi về điều đã có trong `loiMoDau` (đã có dữ kiện đứng được cho khoá đó). |
| `cauBay` | Câu mà không lựa chọn nào giữ mã đúng. |
| `cauKhongRo` | Số câu người trả lời trả `KHONG_RO`. |

**Riêng cho `MO_HINH`:**

| Tên | Nghĩa |
|---|---|
| `traLoiLech` | Câu mà mô hình chọn khác `TIEN_TRI`. |
| `bangChungBiBac` | Câu trả lời bị `kiemBangChung` đổi thành `KHONG_RO`. |
| `chotSai` khi dùng mô hình | Vẫn phải bằng 0: người trả lời sai không được kéo máy tới chốt sai mà không có bằng chứng. |

Mỗi lượt chạy in thêm `20` ca đầu của từng loại lỗi kèm mô tả, để soi tay.

## 6. Cách đọc ba người trả lời cùng nhau

- `TIEN_TRI` cho trần: nếu trần thấp thì lỗi ở máy hỏi hoặc ở dữ liệu luật, đổi mô hình không cứu được.
- Hiệu giữa `TIEN_TRI` và `MO_HINH` là phần mô hình làm mất. Mô hình nhỏ nhất có hiệu chấp nhận được và `chotSai` bằng 0 là mô hình đủ dùng.
- `IM_LANG` cho sàn: mọi thứ khách không làm gì mà máy vẫn làm đúng.

## 7. Dùng

```
node scripts/do-hoi-thoai.mjs --nguoi=IM_LANG --buoc=1
node scripts/do-hoi-thoai.mjs --nguoi=TIEN_TRI --buoc=1
node scripts/do-hoi-thoai.mjs --nguoi=MO_HINH:<tên> --buoc=10    (chạy ba lần: MiniMax, Gemini Flash bản miễn phí, mô hình tại nhà)
node scripts/do-hoi-thoai.mjs --nguoi=MO_HINH:<tên> --cong-khach-mo-hinh --buoc=10
node scripts/do-hoi-thoai.mjs --bo=4so-phan-van --nguoi=IM_LANG
```

Khi chạy `--nguoi=MO_HINH:<tên>` trực tiếp từ dòng lệnh (ngoài `--cho-nhom-dung --cau-s8` và `--tong-tu-jsonl`), kịch bản **bắt buộc** truyền `--cong-khach-mo-hinh` (`kiemTruocKhiChayMoHinh` chặn ngay trước khi gọi mô hình) để dùng cổng `chotSaiKhongLech === 0` thay cho `chotSai === 0`, tránh thất bại giả ở mã thoát `1` cuối lô khi mô hình khách trả lời lệch (vẫn đếm đủ `chotSai`, `traLoiLech`, `chotSaiCoTraLoiLech`; truyền `--cong-chuan` chỉ khi muốn giữ cổng `chotSai === 0` nghiêm ngặt).

Với `--dieu-phoi=ghep-chuoi`: thêm `--loi-thoat-cay-bieu` để bật lựa chọn lối thoát ở câu cây biểu đầu tiên dưới nhóm khách nhận dạng (quy tắc G13; mặc định tắt), và `--tran-luot-rieng=<dau>:<cay>` (ví dụ `2:3`) để đo ngân sách lượt tách riêng chặng đầu và cây biểu (chỉ dùng cho thước đo).

`--buoc=N` lấy cách N ca một. Mặc định chạy `thu-sach-hai-phan` với `--buoc=4`. Kịch bản bắt đầu bằng `import './test-isolate-data.mjs'`, chỉ đọc, không ghi vào `data/` thật.

## 8. Giới hạn của thước đo

- Tên khai và phần giám định đều là chữ của hồ sơ hải quan, không phải lời khách gõ trong chat. Câu hỏi thật của khách ngắn và lộn xộn hơn; số trên bộ này có thể đẹp hơn thực tế.
- `TIEN_TRI` trả lời theo `giu[]`, nên một câu hỏi ghi sai `giu[]` sẽ làm nó trả lời sai theo. Vì vậy `cauBay` và `chotSai` dưới `TIEN_TRI` phải được soi từng ca trước khi tin các số còn lại.
- `585` ca thử sạch không tách được hai phần nên không vào bộ này.
- Mã đúng lấy theo thông báo phân loại tại năm ban hành; ca mang mã đã đổi theo biểu thuế mới phải loại ra hoặc ánh xạ trước khi chấm bậc 8.
