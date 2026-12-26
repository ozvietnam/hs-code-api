# Hợp đồng Đơn vị S10: Bảng trục bản chất 5 nét và Thẻ bản chất hai mặt (`lib/ban-chat/`)

Tài liệu này chốt khế ước kỹ thuật cho phần thi công mục 1 đến 5 của [ADR-0023](../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md): một bảng trục dùng chung, lớp căn cứ của từng câu trích, và thẻ bản chất hai mặt cho mỗi sổ tay nhóm 4 số. Toàn bộ là mã tất định, 0 gọi LLM, 0 gọi mạng, **chưa nối vào đường khách** (không đổi câu trả lời nào của hệ thống).

- **Bộ mẫu đối chứng:** [`mau/s10-bang-truc-va-the-ban-chat.json`](mau/s10-bang-truc-va-the-ban-chat.json) (23 ca xếp trục, 6 ca lớp căn cứ, 6 thẻ).
- **Cổng máy kiểm hợp đồng:** [`scripts/kiem-hop-dong-s10-the-ban-chat.mjs`](../../scripts/kiem-hop-dong-s10-the-ban-chat.mjs).
- **Cờ:** đơn vị này không đọc cờ nào. Cờ `hs_the_ban_chat` (viết chữ thường vì chưa đăng ký vào `data/luat/bang-co.json`) chỉ khai khi có PR nối thẻ vào đường khách.

---

## 1. Tài sản hiện có PHẢI tái sử dụng (cấm viết lại song song)

1. `lib/do-thi/doi-ma-nguon.js` (`doiMaNguon`) và `data/luat-goc/doi-ma.json`: tìm nút luật mà một câu trích thật sự nằm trong đó.
2. Ô `lop` của nút luật gốc (`LUAT`, `HUONG_DAN`, `TIEN_LE`) theo [`docs/mong/khuon-nut-luat.md`](../mong/khuon-nut-luat.md): không đặt thang căn cứ mới.
3. `data/luat-goc/bieu.jsonl` (tên nhóm, lớp `LUAT`) và `data/luat-goc/thong-bao.jsonl` (kho tiền lệ).
4. `scripts/lib-luat.mjs` (`boKiem`, `docJson`, `coTrongDoan`) cho cổng máy.

**Đã tìm giải pháp sẵn có trước khi viết (24/12/2026):** ba hướng bên ngoài đã xem là bộ thuộc tính sản phẩm bán lẻ của Shopify, từ điển thuộc tính ECLASS (ISO 13584) và công cụ đối chiếu mã HS bằng LLM và đồ thị của govtechsg. Không hướng nào khớp: cả ba tả thuộc tính món hàng theo ngành hàng, còn ở đây trục phải bám đúng chữ của Danh mục Việt Nam và 3.497 tên dữ kiện đã có trong sổ tay. Quyết định: dựng trên tài sản trong repo liệt kê ở trên.

---

## 2. Bảng trục — `data/ban-chat/bang-truc.json`

| Nét | Câu hỏi | Trục (id) |
|---|---|---|
| 1. Chất liệu (`chatLieu`) | Làm bằng gì, gồm những gì, bao nhiêu | `chatLieu.vatLieu`, `chatLieu.thanhPhanHamLuong` |
| 2. Dạng tồn tại và kích thước (`dang`) | Dạng nào, cấu tạo, to nhỏ, hoàn chỉnh chưa | `dang.hinhThai`, `dang.kichThuoc`, `dang.tinhChatLyHoa`, `dang.cauTao`, `dang.hoanChinhBoPhan`, `dang.dongGoi` |
| 3. Công dụng (`congDung`) | Dùng để làm gì | `congDung.dungCho` |
| 4. Cách làm việc (`lamViec`) | Chạy bằng gì, theo nguyên lý nào, mạnh cỡ nào | `lamViec.nguonNangLuong`, `lamViec.nguyenLy`, `lamViec.thongSoVanHanh` |
| 5. Quy trình sản xuất, mức độ chế biến (`cheBien`) | Đã qua xử lý gì, làm ra bằng cách nào | `cheBien.baoQuan`, `cheBien.mucDoGiaCong`, `cheBien.phuongPhapCheTao`, `cheBien.nguyenSinhTaiSinh` |

- Nét thứ năm mang `khongChanBuoc0: true`: thiếu nét này không chặn Bước 0 (ADR-0023 mục 2). Bốn nét đầu giữ nguyên thứ tự của ADR-0016.
- Hai trục ngoài thước: `ten.loaiHang` (điều kiện hỏi thẳng tên loại hàng) và `ngoai.viTriTrongDanhMuc` (mệnh đề "chưa chi tiết ở nơi khác", "loại khác"). Chúng không phải bản chất hàng nên không tính vào nét nào.
- `CHUA_XEP`: tên máy chưa xếp được. Chưa xếp khác với không có (Luật `L6`).
- Mỗi căn cứ luật trong `canCuLuat` ghi số hiệu văn bản, tệp trong kho `oz-wiki-plhq` và bậc nguồn. Không dẫn hai thông tư đã hết hiệu lực (14/2015/TT-BTC, 17/2021/TT-BTC).

## 3. Xếp tên dữ kiện về trục — `data/ban-chat/anh-xa-du-kien.json`

Mỗi tên dữ kiện về **đúng một** trục. Tệp do máy sinh: `node scripts/ban-chat/dung-anh-xa.mjs --ghi`. Thứ tự áp dụng:

1. Bảng ghi đè tay `data/ban-chat/ghi-de-tay.json` (118 dòng, nhãn `CLAUDE_DUYET`).
2. Bộ luật `lib/ban-chat/luat-xep-truc.js` (`deXuatTruc`): bỏ dấu, tách từ, thử lần lượt các luật `L00` đến `L17` trên năm từ đầu của tên (bảy từ khi tên mở đầu bằng phủ định). Máy gọi tên theo việc nó làm ("máy rèn khuôn kín") về tên loại hàng, không về nét thứ năm. Tên viết liền đã được đọc soát từng tên nên mang `CLAUDE_DUYET`; tên dài viết bằng gạch dưới mang `MAY_SUY`.

Số đo trên `main` `aefb4ed62`, cập nhật khi xếp thêm 4 tên của nhóm `2106`, `3824`, `8517` (1.269 sổ tay, 18.135 lượt điều kiện, 3.497 tên):

| Loại | Lượt | Tên |
|---|---|---|
| Trên trục của 5 nét | 9.284 | 1.547 |
| Hỏi tên loại hàng | 8.212 | 1.453 |
| Vị trí trong Danh mục | 74 | 65 |
| Chưa xếp | 565 | 432 |

**Độ đúng đã đo:** 376 tên viết liền (chiếm khoảng hai phần ba số lượt) đã soát tay toàn bộ. Với 2.682 tên dài do máy xếp, mẫu cố định 118 tên soát tay ngày 24/12/2026 cho 10 tên sai rõ và 4 tên còn bàn được, tức khoảng 9 trên 10 tên đúng; các lỗi tìm thấy trong mẫu đã sửa, phần ngoài mẫu chưa soát.

**Giới hạn đã biết:** tên gộp nhiều ý ("là rau đông lạnh") chỉ về một trục, thường là tên loại hàng, nên số điều kiện trên nét thứ năm bị đếm thiếu. Đây là nợ nguyên tử của ADR-0007, không sửa ở đơn vị này.

## 4. Lớp căn cứ của một câu trích — `lib/ban-chat/tang-can-cu.js`

```js
tangCanCu(nguon, trich) -> { lop, kho, idNut, suyTu, tangWiki }
```

- Đường chính: `doiMaNguon` tìm nút luật chứa câu trích, lấy ô `lop` của nút đó (`suyTu: 'BANG_DOI_MA'`).
- Câu trích không còn thấy trong bản 2022: `lop: 'LUAT_CU'`. Đây là cờ đỏ cho người soát, không phải căn cứ.
- Đường lùi theo tiền tố khi bảng đổi mã không định vị được (`suyTu: 'TIEN_TO'`): `tax.`, `tieuDe.`, `tuongUng.`, `wco.` về `LUAT`; `wco-op.`, `sen.`, `nhomNNNN.nhom` về `HUONG_DAN`; `nhomNNNN.phan_biet` và `nhomNNNN.tinh_chat` về `AI_GIAI_THICH` (lời AI viết, không phải căn cứ); `vb.` về `VAN_BAN_CHUYEN_NGANH`.
- `tangWiki` nối sang bốn tầng quan điểm của kho `oz-wiki-plhq`: `LUAT` là tầng 2 (biểu thuế), `HUONG_DAN` là tài liệu tra cứu dưới tầng 1, văn bản chuyên ngành là tầng 3, tiền lệ là tầng 4.

Vì sao không dò theo tiền tố như ADR-0023 mục 4 viết lúc đầu: cùng tiền tố `chNN.chuong` có 551 câu là chú giải pháp lý, 597 câu là khái quát của chú giải chi tiết và 138 câu không còn trong bản 2022. Chỉ tra nút luật mới phân biệt được.

Số đo: trong 17.566 điều kiện đã xếp, 14.272 có căn cứ lớp `LUAT`, 3.218 lớp `HUONG_DAN`, 73 `LUAT_CU`, 2 văn bản chuyên ngành, 1 chưa rõ.

## 5. Thẻ bản chất — `lib/ban-chat/the-ban-chat.js`

```js
dungThe(nhom, soTay, { thongBao, tenNhom, xacNhanKhongDung, xacNhanCoDung }) -> The   // mặt máy đọc, thuần
veTheNguoiDoc(the) -> string                            // mặt người đọc (Markdown), sinh từ mặt máy
```

Mặt máy ghi cho từng nét: `trangThai` (xem bảng dưới), `bacSomNhat` (4, 6 hoặc 8: bậc sớm nhất **máy nhận ra**, không phải bậc sớm nhất theo chữ luật), `trongLoiVanNhom` (cụm chữ trong tên nhóm tự nêu nét đó), `truc` (mỗi trục: số điều kiện, chia theo bậc, chia theo lớp căn cứ, tên dữ kiện, một ví dụ kèm mã và câu trích), `chungTu`.

Ba trạng thái của một nét (thẻ `the-ban-chat@2`). Bản `@1` chỉ có `dung: true/false` và in "Không dùng để phân biệt" cho mọi nét máy không nhận ra; như vậy gộp "chưa kiểm" với "không có", trái L6, và sai với chữ luật ở ít nhất hai nhóm mà người soát độc lập chỉ ra (25.23: tên nhóm có "đã hoặc chưa pha màu"; 44.07: biểu chia theo loại cây).

| `trangThai` | Nghĩa | Mặt người đọc in |
|---|---|---|
| `CO` | Máy thấy nhóm dùng nét này: sổ tay có điều kiện trên trục của nét, hoặc tên nhóm tự nêu, hoặc tên phân nhóm, dòng thuế tự nêu (trường `trongTenDong`), hoặc hai mô hình cùng thấy và đã đọc lại (trường `trongHaiPhieu`). Hoặc máy sót mà người soát chỉ ra đúng dòng và cụm từ (trường `nguoiSoatThay`) | Có; hoặc: Có (người soát … chỉ ra ngày …) |
| `CHUA_THAY` | Máy chưa thấy và chưa ai kiểm. **Không** có nghĩa là nhóm không dùng nét này | Máy chưa thấy, chưa kiểm |
| `KHONG_DUNG` | Người soát đã xác nhận nhóm không dùng nét này. Chỉ có khi `data/ban-chat/ghi-de-tay.json`, khoá `xacNhanKhongDung`, có tên người soát và ngày soát | Không dùng (người soát … xác nhận ngày …) |

Máy không tự ghi `KHONG_DUNG`. Lời xác nhận thiếu tên hoặc thiếu ngày không có giá trị. Nét máy đã thấy thì lời xác nhận ngược lại không thắng. Câu "Nét nhóm không dùng thì ghi rõ" ở ADR-0023 mục 5 hiểu là không dùng **đã được người kiểm**. Ngày 24/12/2026 CEO xác nhận 7 ô `KHONG_DUNG` và chỉ ra 1 ô máy sót; lúc đó còn 3.968 trên 6.345 ô nét là `CHUA_THAY`. Từ 25/12/2026 thẻ đọc thêm tên phân nhóm và dòng thuế: 213 ô có chữ biểu chỉ ra, còn **3.755** ô `CHUA_THAY` (1.251 trên 1.269 thẻ có ít nhất một ô như vậy; 228 thẻ trong đó còn điều kiện chưa xếp trục). Ngày 26/12/2026 thêm 707 ô từ lượt hai mô hình đọc cả kho: còn 3.048 ô `CHUA_THAY`. Cùng ngày, sau khi QT soát (bỏ 49 ô), CEO ký sáu cụm 1.607 ô "không dùng" và chốt định nghĩa chất liệu cho 164 nhóm: còn **1.325** ô `CHUA_THAY` ở 844 thẻ; 425 thẻ đủ năm nét, trong đó 341 thẻ cũng hết điều kiện chưa xếp trục (trước đó 24 và 17). Sau lượt đọc lại và sau khi tên dòng thuế cũng bỏ vế "đã hoặc chưa", "có hoặc không" (`lib/ban-chat/ve-ca-hai.js`, 9 ô trở về trống): còn **1.299** ô, 429 thẻ đủ, 343 thẻ hết điều kiện chưa xếp trục. Chưa sửa: 26 ô đọc từ **tên nhóm** cũng chỉ dựa vào chữ "có hoặc không"; chỗ này nằm trên đường khách (sau công tắc `HS_THE_BAN_CHAT`) nên cần đo riêng. Thẻ có thêm `netChuaThay` (danh sách nét ở trạng thái đó) bên cạnh `netDung`.

Lời "có dùng, máy sót" nằm ở khoá `xacNhanCoDung` của cùng tệp, chỉ người soát được ghi. Phải đủ: trục thuộc đúng nét, mã 6 hoặc 8 số của nhóm, cụm từ có nguyên văn trong ô `trich` của mã đó trong sổ tay, tên người soát, ngày. Sai một điều thì lời không có giá trị, nét giữ trạng thái cũ. Có chữ luật chỉ ra thì "có dùng" thắng "không dùng". Lời này không cộng vào số điều kiện, và nét chỉ được hỏi ở đúng bậc của mã đã chỉ. Ca đầu tiên: `3926`, nét cách làm việc, dòng 39269020 "kéo bằng tay". Từ 26/12/2026 nhận thêm mã nhóm 4 số, khi đó cụm từ phải có trong tên nhóm.

**Ký chung, trường `theo`.** Lời ký đến từ một quyết định chung chứ không phải người soát đọc riêng ô đó thì mang `theo`: `cum:A` đến `cum:F` (CEO đồng ý cả sáu cụm ngày 26/12/2026, phiếu `docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung.md`), `cum:G`, `H`, `I`, `K`, `L` (phiếu `cum-khong-dung-2.md`), `cum:Z` (phiếu `cum-khong-dung-5.md`), `cum:M` đến `S` (phiếu `cum-khong-dung-3.md`) và `cum:T` đến `Y` (phiếu `cum-khong-dung-4.md`), CEO ký cùng ngày, hoặc `dinh-nghia:ten-chat-ten-loai` (CEO chốt cùng ngày: khi tên hàng chính là tên một chất hoặc một loài thì tên đó là chất liệu; áp cho 164 nhóm), hoặc `dinh-nghia:ten-hang-noi-cong-dung` (CEO chốt cùng ngày: tên nhóm tự nói công dụng thì đó là nét công dụng; áp cho 80 nhóm). Ô có `theo` không được làm đáp án mẫu để chấm mô hình, vì danh sách cụm lập từ chính lời hai mô hình. Bộ thử chốt mã băm của toàn bộ lời ký.

Trường `trongTenDong` (`lib/ban-chat/net-trong-ten-dong.js`, từ 25/12/2026) là `[{truc, ma, bac, cum, trich}]`, `bac` là 6 hoặc 8. Chỉ lấp ô chưa có nguồn nào khác: không đổi bậc của nét đã có, không thay lời người soát. Chỉ có khi nơi gọi truyền `tenDong`; `scripts/ban-chat/kho-the.mjs` có truyền, đường khách (`lib/ban-chat/luat-dung-thong-bao.js`) thì không, nên không đổi. Bộ dò bỏ các lời nhắc tới vật khác ("dùng cho xe có động cơ", "đánh bóng đồ nội thất bằng gỗ"); danh sách bỏ lập từ lượt Claude đọc hết 266 ô khớp thô, sau đó QT đọc lại và bỏ thêm sáu ô; chưa có người soát hải quan.

Hai phiếu đọc nét bằng mô hình tại chỗ (`scripts/ban-chat/doc-net-gpu.mjs`, `so-hai-phieu-net.mjs`): trộn ô đã biết đáp án và 4 nhóm bẫy để chấm mô hình trước khi tin. Lô 1 ngày 25/12/2026 (56 dòng, `gemma4:31b`): bẫy đúng 10/10 nhưng chỉ thấy lại 70/112 ô đã biết là có, dưới ngưỡng 8 phần 10, nên **bỏ cả phiếu**; phiếu thứ hai chưa chạy. Đã đổi sang mỗi lần hỏi một nét và chỉ đưa tên dòng trong biểu; lô 2 (56 dòng, 259 lần gọi mỗi phiếu): `gemma4:31b` đạt cổng; `qwen4:35b-a3b` trượt (bẫy 7/10, thấy lại 99/147) vì ghi id trục vào ô id nét và nối nhiều cụm bằng chấm phẩy. Đã sửa bộ nhận câu trả lời, mỗi cụm vẫn phải khớp nguyên văn; không dùng số lô 2, chạy lại cùng các nhóm ở lô 3. Hai phiếu cùng nói "không" cũng chỉ là đề xuất cho người soát.

Lô 3 (52 nhóm hay gặp nhất trong tờ khai) cả hai mô hình đạt cổng, nên chạy cả kho ngày 26/12/2026: 1.256 nhóm, 3.755 ô chưa kiểm, trộn 2.201 ô đã biết là có, 7 ô người soát đã ký không và 10 câu bẫy.

| | `gemma4:31b` | `qwen4:35b-a3b` | Hai phiếu cùng nói |
|---|---|---|---|
| Thấy lại ô đã biết là có | 1.973/2.201 | 2.114/2.201 | cùng có 1.946; **cùng nói không 60**; lệch 195 |
| Ô người soát đã ký không | 7/7 | 7/7 | 7/7 |
| Câu bẫy | 10/10 | 10/10 | |

Trên 3.755 ô chưa kiểm: 779 ô hai phiếu cùng nói có, 2.452 ô cùng nói không, 524 ô lệch.

- **Cùng nói có:** Claude đọc lại từng ô, bỏ 127, nhận 652; QT soát #3384 chỉ ra 46 ô chỉ nằm trong vế "đã hoặc chưa", "có hoặc không" (luật nói cả hai trường hợp đều vào, tức không phân biệt), đã bỏ, còn 606. `docHaiPhieu` nay tự bỏ cụm từ kiểu này. Ô bị bỏ là chữ có thật nhưng sai nét: "in batik" bị xếp vào cách làm việc, "dung tích" là kích thước, tỷ lệ khối lượng là thành phần, vật liệu mà máy gia công không phải chất liệu của máy. Ghi ở `data/ban-chat/net-hai-phieu.json` kèm danh sách đã bỏ. Chưa có người soát hải quan.
- **Cùng nói không:** máy không ghi vào thẻ. 1.607 ô chắc nhất gom thành sáu cụm ở `docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung.md`, CEO đã ký ngày 26/12/2026. 779 ô ngoài sáu cụm và ngoài câu hỏi định nghĩa: lượt dò từ khóa đầu chỉ thấy một ô sót (74.15 "đã được ren") và bản trước của mục này ghi "chỉ sót rõ một ô". **Câu đó sai.** Đọc lại từng ô còn trống (1.325 ô, gồm cả ô hai mô hình lệch nhau) thấy thêm 35 ô luật có dùng, ví dụ 70.07 "kính tôi", 74.03 "thanh để kéo dây", 84.55 "máy cán nóng", 27.02 "chưa đóng bánh"; 20 ô trong đó là chất liệu theo định nghĩa CEO đã chốt. Đọc tiếp 752 ô có dính từ dò thì thêm 38 ô nữa có dùng (chín ô trong đó từng bị bỏ, nay nhận lại bằng chữ khác, ví dụ 87.13 bỏ vế "có hoặc không" ở tên nhóm nhưng dòng 8713.10 "không có cơ cấu đẩy cơ khí" phân biệt thật). Đọc nguyên câu luật 129 ô để riêng thì thêm 27 ô. Bảy ô nữa nhận bằng chữ khác sau khi bỏ vế "đã hoặc chưa" ở tên nhóm. Đọc lại nguyên câu các ô "dạng" chờ ký ở chương hàng chế tạo thì thêm 6 ô chia theo cấu tạo mà từ dò không có (`82.04`, `84.58`, `84.59`, `85.24`, `91.01`, `92.07`). QT soát #3400 chỉ thêm bốn ô có chữ "nhưng không", "mới chỉ" (`15.04`, `15.06`, `25.06`, `25.14`). Lúc ghi chữ ký lượt 2, ca ngược của người soát ở #3308 chặn thêm một ô: `25.23`, 2523.10 "Clanhke xi măng" (chú giải phân nhóm: xi măng poóc lăng thu được từ việc nghiền clinker). Đọc chú giải phân nhóm cho phiếu lượt 3 và lượt 4 thì thêm `54.02` (5402.3 "Sợi dún"). Cả 120 ô ghi ở khoá `doTuKhoa`, nguồn chỉ một người đọc (Claude). Đối chiếu chú giải Phần và Chương (tìm bằng bộ từ rồi đọc câu) thì thêm 72 ô, khoá `tuChuGiai`, làm hai lượt: 47 ô ở các phiếu lượt 2 đến 5, rồi 25 ô khi dò tiếp sáu cụm A đến F, ô để riêng, nét công dụng và nét chất liệu. 37 ô trong đó CEO đã ký theo cụm nên rút chữ ký (sáu cụm A đến F còn 1.593 ô); 35 ô chưa ký. **Phép dò đó còn sót.** QT soát #3411 chỉ ra tám ô sai và ba ô nên đọc, vì chỉ dò chú giải của chính Chương đó. Dò lại đủ bốn kiểu (mục "Cổng chú giải" dưới) thì thêm 208 ô, lúc đó `tuChuGiai` có 280 ô; rút thêm 100 chữ ký (sáu cụm A đến F còn 1.529 ô). QT soát tiếp thấy bộ từ thiếu "cắt", "làm thành": thêm hai chữ, đọc 231 chỗ trúng mới, thêm hai ô (`42.06`, `95.07`, chú giải 1(c) Chương 95), nay 282 ô. Chú giải loại trừ cũng tính: "Chương này không bao gồm" hàng thiếu điều kiện nào thì điều kiện đó quyết định hàng có vào nhóm hay không (ví dụ thịt "không thích hợp làm thức ăn cho người" ra khỏi `02.01` đến `02.05`). 454 ô chắc nhất trong phần còn lại gom thành phiếu lượt 2, `cum-khong-dung-2.md`; 470 ô căn cứ yếu hơn gom thành phiếu lượt 3, `cum-khong-dung-3.md`; 51 ô nữa ở phiếu bổ sung `cum-khong-dung-4.md`; 23 ô ở phiếu lượt 5 `cum-khong-dung-5.md`; CEO đã ký cả bốn phiếu ngày 26/12/2026. 30 ô để riêng (khoá `deRieng` của phiếu lượt 3) chưa đủ căn cứ nói có hay không. Thêm 2 ô để riêng ở phiếu lượt 5. Sau khi rút 61 ô, phiếu lượt 2 còn 396 và lượt 5 còn 20; lượt 3 và phiếu bổ sung giữ nguyên 470 và 51. CEO trả lời "có tính" cho các nhóm có tên hàng nói luôn công dụng: 79 nhóm, bỏ ba nhóm QT chỉ ra ở #3417 (`71.16`, `83.07`, `98.47`, chuyển sang để riêng), thêm bốn ô đã ký mà CEO trả lời "Đổi cả bốn" (`65.02`, `74.15`, `90.12`, `97.04`, rút chữ ký), nay 80 nhóm. Chữ ký theo cụm còn 1.528 + 396 + 469 + 50 + 19 = 2.462 ô. Cả kho chỉ còn 35 ô để riêng; cổng máy kiểm không ô trống nào nằm ngoài danh sách đó. 35 ô này có tờ đọc riêng `to-doc-nguoi-hai-quan.md`, mỗi ô kèm chữ luật và chỗ ghi câu trả lời. Nét cách làm việc là chỗ mô hình hay sót nhất (13/153 ô đã biết). Câu hỏi định nghĩa (tên chất, tên loài có phải chất liệu không, 164 nhóm) CEO trả lời là có.
- **Lệch:** Claude đọc câu luật của 426 ô (trừ các ô chờ câu hỏi định nghĩa), nhận 55 ô có chữ rõ và đúng nét, ghi thêm ở khoá `chiMotPhieu` vì nguồn yếu hơn; QT soát lại, bỏ 3 ô, còn 52. Còn lại giữ `CHUA_THAY`: tên hàng bị nhầm thành nét, "đã hoặc chưa" (luật không phân biệt), vật liệu mà máy gia công.

Trường `trongHaiPhieu` là `{truc, ma, bac, trich}`, nguồn yếu nhất: chỉ xét khi không còn nguồn nào khác, cụm từ được kiểm lại nguyên văn với biểu mỗi lần dựng thẻ, và ô này không được dùng làm đáp án mẫu để chấm mô hình. Chỉ có khi nơi gọi truyền `haiPhieu`; đường khách không truyền. Ô lấy từ chú giải Chương có thêm trường `chuGiai` (id nút trong `data/luat-goc/chuong.jsonl`): `ma` là mã nhóm 4 số, cụm từ được kiểm nguyên văn với đúng nút đó, và câu luật phải áp cho nhóm (`lib/ban-chat/chu-giai-goi-nhom.js`): nút của chính Chương, của Phần chứa Chương, nút tự ghi áp dụng cho toàn bộ Danh mục, hoặc nút Chương khác, Phần khác, tên nhóm khác có gọi đích danh nhóm. Khi định nghĩa áp ở một dòng (ví dụ "Phế liệu và mảnh vụn") thì `ma` dài hơn 4 số và phải kèm `chu`, là chữ được định nghĩa, có thật cả trong chú giải lẫn trong tên dòng đó.

**Cổng chú giải.** `scripts/ban-chat/do-chu-giai.mjs` lấy mọi ô chưa ghi "có dùng" và dò bốn kiểu câu luật có chữ của nét đó: chú giải gọi đích danh nhóm, tính cả câu cha ở mọi tầng trên (`goiTen`), chú giải định nghĩa một chữ trong tên nhóm (`dinhNghia`), tên nhóm khác nhắc tới nhóm (`tenNhomKhac`), chú giải chung của Chương hoặc Phần (`chungChuong`). Chỗ trúng nào cũng phải có người đọc: là điều kiện thì ghi vào `net-hai-phieu.json`, không phải thì ghi vào `data/ban-chat/chu-giai-da-doc.json`. Còn chỗ chưa đọc thì `scripts/test-ban-chat-do-chu-giai.mjs` đỏ. Giới hạn: dò bằng bộ từ, nên câu luật dùng chữ ngoài bộ từ vẫn lọt; lý do trong danh sách đã đọc ghi theo kiểu, chỉ chỗ dễ tranh cãi mới có lý do riêng; một người đọc (Claude), chưa có người hải quan soát.

Bất biến mà cổng máy kiểm trên cả 1.269 thẻ:

1. Số điều kiện bằng tổng theo trục cộng ngoài thước cộng chưa xếp.
2. Mọi nét mang đúng một trong ba trạng thái, không bỏ trống. Lời xác nhận có tên người soát trông như tên máy, mô hình hay trợ lý tự động thì không được nhận (nét giữ `CHUA_THAY`); phiếu để người soát ký do `scripts/ban-chat/phieu-xac-nhan-net.mjs` soạn, đặt ở `docs/giao-viec/so-tay/xac-nhan-net/`. Nét `KHONG_DUNG` phải có tên người soát và ngày; số nét `KHONG_DUNG` không vượt số lời xác nhận trong tệp ghi đè tay.
3. Ô `chungTu` luôn là `CHUA_KIEM` với danh sách rỗng cho tới khi có nguồn dẫn. Máy không tự nghĩ ra chứng từ.
4. Phần tiền lệ chỉ đếm thông báo và chia theo mốc 01/12/2022; không tóm tắt nội dung thông báo.

**Đọc nét ngay trong tên nhóm** (`lib/ban-chat/net-trong-loi-van.js`): nhiều sổ tay không có điều kiện vào nhóm (nhóm 03.03 chỉ hỏi tên loài cá) trong khi tên nhóm đã nêu bản chất ("Cá, đông lạnh…"). Mô-đun so các cụm cố định có dấu trên nguyên văn tên nhóm lớp `LUAT` và trả lại đúng cụm đã khớp để người đọc tự kiểm. Ở các chương máy và dụng cụ (82, 84 đến 93) mô-đun bỏ các trục dễ nhầm vì chữ ở đó tả việc máy làm, không tả món hàng. Cả 230 cụm đã soát tay một lượt. Trước khi so, `boVeCaHai` bỏ vế "đã hoặc chưa…", "có hoặc không…" vì luật nhận cả hai trường hợp: 95 nhóm có cụm bị bỏ, đã đọc lại từng chỗ; vế dừng ở dấu ngắt, chữ "nhưng" hoặc "dùng cho/để/làm/trong" (`30.04` "đã hoặc chưa pha trộn dùng cho phòng bệnh" vẫn giữ công dụng).

Số đo toàn kho:

| Nét | Nhóm có dùng (máy thấy hoặc người soát chỉ ra) | Máy chưa thấy, chưa kiểm | Người soát xác nhận không dùng | Có điều kiện trong sổ tay | Tên nhóm tự nêu | Chỉ có trong tên nhóm |
|---|---|---|---|---|---|---|
| 1. Chất liệu | 974 | 133 | 162 | 385 | 337 | 163 |
| 2. Dạng tồn tại và kích thước | 864 | 354 | 51 | 425 | 359 | 188 |
| 3. Công dụng | 687 | 223 | 359 | 415 | 238 | 118 |
| 4. Cách làm việc | 220 | 220 | 829 | 125 | 62 | 35 |
| 5. Quy trình sản xuất, mức độ chế biến | 661 | 395 | 213 | 290 | 416 | 225 |

Phát hiện đáng làm tiếp: ở 225 nhóm, tên nhóm nêu nét thứ năm nhưng sổ tay chưa có điều kiện nào trên nét đó. Danh sách: `node scripts/ban-chat/bao-cao.mjs --thieu`. Có 12 nhóm máy chưa thấy dùng nét nào (sổ tay chỉ hỏi tên loại hàng). Bộ cụm nhận nét trong tên nhóm còn sót (ví dụ "pha màu", "cưa hoặc xẻ"); mở rộng bộ cụm là việc làm dần, ba trạng thái là chỗ giữ cho thẻ không nói sai khi cụm còn sót.

## 6. Lệnh

| Việc | Lệnh |
|---|---|
| Xem thẻ một nhóm, mặt người đọc | `node scripts/ban-chat/xem-the.mjs 7208` |
| Xem thẻ một nhóm, mặt máy đọc | `node scripts/ban-chat/xem-the.mjs 7208 --json` |
| Báo cáo toàn kho | `node scripts/ban-chat/bao-cao.mjs` |
| Dựng lại bảng ánh xạ sau khi sổ tay thêm tên dữ kiện | `node scripts/ban-chat/dung-anh-xa.mjs --ghi` |
| Chạy cổng máy | `node scripts/kiem-hop-dong-s10-the-ban-chat.mjs` |

Thẻ được dựng tại chỗ từ sổ tay, không lưu thành tệp, nên không thể cũ so với sổ tay.

## 7. Ngoài phạm vi đơn vị này

- Tách mô tả thông báo theo trục cho 5 nhóm thử và luật "thông báo mới thì bắt soát" (ADR-0023 mục 6, 7): đơn vị riêng.
- Sửa thước của cổng Bước 0 (`lib/tri-thuc/cong-ban-chat-b0.js`) sang 5 nét: đơn vị riêng, sau công tắc.
- Điền cột chứng từ: cần nguồn dẫn từ kho `oz-wiki-plhq`, chưa làm.
