# Kế hoạch mở đồng loạt 6 mũi thi công hoàn thiện phân loại HS (`S1..S6`, 06/12/2026)

- **Căn cứ chiến lược:** [ADR-0014](../decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md) · [ADR-0013](../decisions/0013-mong-v2-da-huong.md) · [ADR-0005](../decisions/0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md) · [ADR-0004](../decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md).
- **Mục tiêu tổ chức:** Cho phép tối đa **6 dev / trạm ong nhận việc đồng thời** theo nguyên tắc **Khế ước trước (`Contract-First`)** với **giao tập sở hữu tệp bằng tập rỗng**, xanh sẵn cổng `qt-duyet` (khoá gộp đường khách) ở pha mở đường và tách bạch hoàn toàn pha thi công mã.

---

## 1. Bảng 6 mũi thi công song song & ma trận khóa tệp (`S1..S6`)

> **Quy tắc chung:** Hai mũi bất kỳ tuyệt đối không sở hữu chung một tệp trong `lib/`, `data/` hay `scripts/` để gộp PR (đề xuất gộp mã) theo bất kỳ thứ tự nào cũng `0` xung đột git. Đường dẫn công tắc mới viết bằng chữ thường cho tới khi PR thi công khai báo vào bảng cờ và kiểm qua cổng `L8`.

| Mũi | Tên nhiệm vụ & nhịp ưu tiên | PR khế ước mở đường | Phiếu giao việc chi tiết | Khế ước & bộ mẫu chuẩn | Ô đất thi công khóa riêng (PR code sau này) | Cổng kiểm máy mục tiêu | Công tắc dự kiến (chưa khai `L8`) |
|---|---|---|---|---|---|---|---|
| **S1** | **Nhịp 1:** Định danh thực chứng `B0` đa phương thức trước Cửa A (tiếng Trung, tem máy, `CAS`/`MSDS`, bắt mâu thuẫn tên vs `model`) | [#2761](https://github.com/ozvietnam/hs-code-api/pull/2761) | [`mui-s1-dinh-danh-b0.md`](../giao-viec/mui-s1-dinh-danh-b0.md) | [`s1-dinh-danh-thuc-chung-b0.md`](../hop-dong/s1-dinh-danh-thuc-chung-b0.md) · [`s1-dinh-danh-b0.json`](../hop-dong/mau/s1-dinh-danh-b0.json) | `lib/tri-thuc/dinh-danh-b0.js` | `node scripts/kiem-hop-dong-s1-dinh-danh-b0.mjs` | `hs_dinh_danh_b0_cua_a` |
| **S2** | **Nhịp 3:** Hàng phức hợp (`GIR` 2a, 3b, 3c, 5), tổ hợp máy Phần XVI & đệ quy máy chủ bộ phận (`B6`) | [#2757](https://github.com/ozvietnam/hs-code-api/pull/2757) | [`mui-s2-hang-phuc-hop.md`](../giao-viec/mui-s2-hang-phuc-hop.md) | [`s2-hang-phuc-hop-va-may-chu.md`](../hop-dong/s2-hang-phuc-hop-va-may-chu.md) · [`s2-hang-phuc-hop.json`](../hop-dong/mau/s2-hang-phuc-hop.json) | `lib/tri-thuc/hang-phuc-hop.js`, `lib/tri-thuc/may-chu-bo-phan.js` | `node scripts/kiem-hop-dong-s2-hang-phuc-hop.mjs` | `hs_goi_bac_hang_phuc_hop` |
| **S3** | **Nhịp 2:** Định tuyến dương `3.357` dòng `"Loại khác"`, gán vai trò câu luật gốc (`phamViVe`) & khung Chương 98 (`#2748`) | [#2762](https://github.com/ozvietnam/hs-code-api/pull/2762) | [`mui-s3-loai-khac-luat-goc.md`](../giao-viec/mui-s3-loai-khac-luat-goc.md) | [`s3-loai-khac-va-vai-tro-cau.md`](../hop-dong/s3-loai-khac-va-vai-tro-cau.md) · [`s3-loai-khac-vai-tro-cau.json`](../hop-dong/mau/s3-loai-khac-vai-tro-cau.json) | `lib/tri-thuc/dinh-tuyen-loai-khac.js`, `data/luat-goc/vai-tro-cau.jsonl`, `scripts/luat-goc/kiem-vai-tro-cau.mjs` | `node scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs` | `hs_dinh_tuyen_loai_khac` |
| **S4** | **Nhịp 2:** Ma trận trọng số rủi ro Hải quan (16 `FTA`/`RCEP`, `CBPG`, chính sách `NĐ 37/2026`, `TB-TCHQ` ngược, `QĐ 2079`) | [#2758](https://github.com/ozvietnam/hs-code-api/pull/2758) | [`mui-s4-trong-so-rui-ro.md`](../giao-viec/mui-s4-trong-so-rui-ro.md) | [`s4-trong-so-rui-ro-hai-quan.md`](../hop-dong/s4-trong-so-rui-ro-hai-quan.md) · [`s4-trong-so-rui-ro.json`](../hop-dong/mau/s4-trong-so-rui-ro.json) | `lib/tri-thuc/trong-so-rui-ro.js` | `node scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs` | `hs_trong_so_rui_ro_thue` |
| **S5** | **Nhịp 1:** Vòng khép kín hỏi–đáp phân vai (`ERP`–Khách–NCC), tách `bacDaChungMinh`, thu nhận ca soát tay vào ngủ đêm | [#2759](https://github.com/ozvietnam/hs-code-api/pull/2759) | [`mui-s5-hoi-dap-khep-vong.md`](../giao-viec/mui-s5-hoi-dap-khep-vong.md) | [`s5-hoi-dap-phan-vai-va-tich-san.md`](../hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md) · [`s5-hoi-dap-khep-vong.json`](../hop-dong/mau/s5-hoi-dap-khep-vong.json) | `lib/tri-thuc/phan-vai-cau-hoi.js`, `lib/tri-thuc/thu-nhan-ca-chot.js` | `node scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs` | `hs_hoi_dap_phan_vai` |
| **S6** | **Nhịp 3:** Gói bảo vệ tờ khai `KTSTQ` (kiểm tra sau thông quan 5 năm) & khoá đồng nhất chữ điều kiện trên mô tả `ECUS` (`<= 200` ký tự) | [#2760](https://github.com/ozvietnam/hs-code-api/pull/2760) | [`mui-s6-bao-ve-ecus-ktstq.md`](../giao-viec/mui-s6-bao-ve-ecus-ktstq.md) | [`s6-bao-ve-ecus-va-ktstq.md`](../hop-dong/s6-bao-ve-ecus-va-ktstq.md) · [`s6-bao-ve-ecus-ktstq.json`](../hop-dong/mau/s6-bao-ve-ecus-ktstq.json) | `lib/tri-thuc/goi-bao-ve-to-khai.js` | `node scripts/kiem-hop-dong-s6-bao-ve-ecus-ktstq.mjs` | `hs_goi_bao_ve_ecus` |

---

## 2. Tài sản nền sẵn có (Cấm viết lại — bắt buộc gọi lại từ `lib/`)

1. **`S1`:** `lib/ho-so/dinh-danh-san.js` (`chuanDinhDanh`, `tuDinhDanhSan`), `lib/zh-specs.js` (`extractZhSpecs`, `pairsFromText`), `lib/bieu-thue-zh.js` (`tenZhOf`, `tenZhChaOf`), `lib/identify.js`, `lib/image-facts.js`, `lib/extract-specs.js`, `lib/xac-minh-nguon.js`.
2. **`S2`:** `data/luat-goc/gir.jsonl`, `data/luat-goc/phan.jsonl`, `lib/gir.js`, `lib/do-thi/chu-giai-2-phan-xvi.js`, `lib/tri-thuc/goi-bac.js`, `lib/tri-thuc/kiem-vet.js`.
3. **`S3`:** `lib/hs-tree.js`, `lib/chapter98.js` (`isChapter98`, `filterChapter98`, `chapter98Warning`), `lib/tri-thuc/ghim-toa-do.js` (`ghim`), `lib/tri-thuc/loai-tru.js`.
4. **`S4`:** `lib/fta.js` (`ftaChoXuatXu`, `FTA_DEFS` — đủ `16` FTA và `RCEP` A–F), `lib/acfta.js` (`acftaForOrigin`), `lib/tax-lookup.js`, `lib/rui-ro-phan-loai.js` (`tinHieuDanhMuc`), `lib/kiem-truoc-chot.js` (`tienLeNguoc`), `lib/plhq-registry.js`.
5. **`S5`:** `lib/legal-basis.js` (`STATUS_MAP`), `lib/facts-khach.js`, `lib/feedback-store.js`, `lib/tri-thuc/ngu-dem.js` (`chayNguDem`, `kiemBatBienNguDem`), `lib/tri-thuc/kiem-vet.js`.
6. **`S6`:** `lib/describe-ecus.js` (`buildEcus`, `attrsToDeclaration`), `lib/declaration-validator.js`, `lib/evidence-pack.js` (`buildEvidencePack`), `lib/legal-basis.js`, `lib/tri-thuc/kiem-vet.js`.

---

## 3. Quy trình vào nhận việc chuẩn cho mọi dev (`0` chồng tệp, `0` đụng PR đang mở)

1. **Giữ sạch khu vực đang mở PR khác:** Tuyệt đối không sửa `docs/roadmap.md`, `docs/activeContext.md`, `docs/van-hanh/` (PR `#2755`), `scripts/tri-thuc/dung-thuc-the.mjs` (PR `#2756`), `docs/hop-dong/ket-qua-phan-loai.md` hoặc `lib/hop-dong-cau-hoi.js` (PR `#2710`) trong PR khế ước hoặc PR bước 1 của từng mũi.
2. **Nhận mũi theo 4 bước:**
   - **Bước A:** Bình luận `NHẬN S<N>` trực tiếp trên PR khế ước tương ứng (ví dụ PR của `S1..S6`) để không hai dev nhận trùng mũi.
   - **Bước B:** Tách nhánh mới `agy/<ten-tho>-s<N>-thi-cong` hoặc `<ten-tho>/s<N>-thi-cong` trong worktree (thư mục làm việc độc lập) sạch từ `origin/main` đã gộp PR khế ước `S<N>` (hoặc `git merge` cục bộ PR khế ước để test), nối `node_modules` hoặc chạy `npm ci --include=dev`.
   - **Bước C:** Thi công đúng các tệp thuộc **"Ô đất thi công khóa riêng"** trong bảng mục 1, viết hàm xuất đúng hợp đồng JSON và bổ sung dòng kiểm vào `scripts/danh-sach-test.txt` ở PR code. Nếu có đấu nối vào đường khách (`api/`, `lib/engine-loop.js`, `lib/tri-thuc/cua-vao-cong.js`), bắt buộc tách PR riêng hoặc bọc sau công tắc mặc định TẮT khai báo trong `data/luat/bang-co.json` (`doiQuyetDinhLLM: true` nếu đổi prompt/quyết định LLM), đo `sha256` cờ tắt khớp `origin/main`, và trình `qt-duyet`.
   - **Bước D:** Chạy cổng máy `node scripts/test-hop-dong-s<N>-*.mjs`, ghi log xuất kèm `EXIT=$?`, kiểm đếm ca thật qua `node scripts/dem-ca-test.mjs <log>`, qua kiểm toán độc lập khác họ mô hình (`oz-pr-auditor` báo `ĐẠT`), rồi mới đẩy nhánh mở PR code (**tuyệt đối cấm tự chạy `gh pr merge`**).

---

## 4. Nghiệm thu toàn chặng (`6` mũi nối thông)

- Cổng máy tự động `node scripts/kiem-ke-hoach-6-mui-s0.mjs` xác nhận `0` tệp trùng sở hữu giữa `S1..S6`, `0` ký tự phần trăm, `0` tên công tắc viết hoa chưa khai báo, và toàn bộ mô-đun tái sử dụng tồn tại thật trong `lib/` / `data/`.
- Nghiệm thu bậc thang thực địa (`ADR-0004`): `T2` (4 → 6 số) và `T3` (6 → 8 số) sai `= 0`, kết luận chỉ tính bằng số đếm thực tế (`N` lần dùng, `M` lần sai), không dùng tỷ lệ phần trăm.
