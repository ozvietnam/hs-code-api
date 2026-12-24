# Yêu cầu: chạy 60 lượt so `main` với nhánh của PR #3340 trong container riêng trên `.120` — gửi: quản trị server — từ: DA-HS (hs-code-api)

**Mục đích:** PR #3340 đổi bộ tìm mã theo chữ, nên khối "ứng viên tìm được trong kho" mà AI đọc ở vòng 1 (`lib/tim-truoc.js`, máy thật đang bật `HS_TIM_TRUOC=on`) cũng đổi. Phép đo không gọi AI cho thấy nhóm đúng đứng cao hơn, nhưng chưa ai biết AI thật trả lời khác đi thế nào. Luật L1 đòi số đo bằng đúng chuỗi mô hình máy thật.

**Bộ ca:** `scripts/ca-do/tim-ten-doi-thuong-30.jsonl`, 30 tên hàng đời thường do người soát tự đặt, không có dữ liệu khách. Mọi ca đều có khối vòng 1 khác `main`. Cách chọn cố định, không chọn tay theo kết quả tốt: các tên người ký nêu, mười hai tên mà nhóm đúng tụt hạng trong khối, bảy tên lên hạng, còn lại không đổi hạng.

**Số lượt:** 30 ca, mỗi ca 1 lượt, 2 bên, tổng 60 lượt `/api/classify`. Dùng chung hạn mức mô hình với khách: chỉ chạy khi CEO đã đồng ý, chọn giờ ít khách.

**Phạm vi:** chỉ là lượt đo. Không sửa `hs.env`, không deploy, không đổi cờ của dịch vụ đang phục vụ khách.

## Cần làm

1. Dựng hai ảnh từ đúng hai bản mã. Ghi lại hai sha, báo cáo phải kèm chúng: người ký ký theo sha đầu nhánh, đẩy thêm commit là phải đo lại.

   ```
   git fetch origin main refs/pull/3340/head:refs/pr3340-head
   mkdir -p /opt/hs-do && chmod 777 /opt/hs-do
   for b in main nhanh; do
     ref=origin/main; [ $b = nhanh ] && ref=refs/pr3340-head
     git worktree add --detach /opt/hs-do/ma-$b $ref
     docker build -t hs-do:$b --build-arg SOURCE_COMMIT=$(git rev-parse $ref) /opt/hs-do/ma-$b
     echo "$b $(git rev-parse $ref)" >> /opt/hs-do/sha.txt
   done
   cp /opt/hs-do/ma-nhanh/scripts/ca-do/tim-ten-doi-thuong-30.jsonl /opt/hs-do/ca.jsonl
   ```

2. Chạy lần lượt từng bên, mỗi bên một container dùng một lần, cùng biến môi trường với dịch vụ, không mở cổng ra ngoài. `HS_HO_SO=off` để phần chạy bóng hồ sơ không tốn thêm lượt và không lẫn vào nhật ký của khách.

   ```
   for b in main nhanh; do
     docker run --rm --name hs-do-$b --memory 3g --env-file /opt/hs-code-api/hs.env -e PORT=3999 -e HS_HO_SO=off -v /opt/hs-do:/ra hs-do:$b \
       sh -c "node server.js >/ra/may-$b.log 2>&1 & until wget -qO- http://127.0.0.1:3999/api/health >/dev/null 2>&1; do sleep 2; done; node scripts/do-phan-loai-tom-tat.mjs /ra/ca.jsonl --cong=3999 --gian=3000 --ra=/ra/$b.jsonl"
   done
   ```

   Đứt giữa chừng thì chạy lại đúng bên đó, thêm `--tiep` ở cuối lệnh `node scripts/do-phan-loai-tom-tat.mjs`. Dịch vụ của khách có dấu hiệu chậm hoặc lỗi thì dừng ngay container đo.

3. In bảng so (không gọi AI):

   ```
   node -e '
   const fs=require("fs"),doc=(b)=>fs.readFileSync("/opt/hs-do/"+b+".jsonl","utf8").trim().split("\n").map(JSON.parse);
   const ca=fs.readFileSync("/opt/hs-do/ca.jsonl","utf8").trim().split("\n").map(JSON.parse);
   const o=(r)=>r.loi?"lỗi":!r.maRa?"dừng hỏi":r.nhom?"đúng":"sai";const dem={};
   const [a,b]=["main","nhanh"].map(doc);
   ca.forEach((c,i)=>{const x=a.find((r)=>r.stt===i+1),y=b.find((r)=>r.stt===i+1);if(!x||!y)return console.log(c.maCa,"THIẾU LƯỢT");
     dem["main "+o(x)]=(dem["main "+o(x)]||0)+1;dem["nhánh "+o(y)]=(dem["nhánh "+o(y)]||0)+1;
     console.log(c.maCa,c.loai,c.tenHang,"|",c.maDung,"|",o(x),x.maRa||"-","|",o(y),y.maRa||"-",o(x)===o(y)?"":"<- khác");});
   console.log(dem);'
   ```

4. Gửi vào PR #3340: `sha.txt`, `main.jsonl`, `nhanh.jsonl`, bảng ở bước 3. Các tệp chỉ có mã, trạng thái và số đo của 30 tên công khai, không có khoá. Xong thì `git worktree remove` hai thư mục mã và xoá hai ảnh `hs-do`.

## Đọc kết quả

- Báo theo bậc 4 số, ba ô: đúng, sai, dừng hỏi. Tên ngắn thường thiếu dữ kiện nên dừng hỏi là chấp nhận được.
- Đạt khi số sai của nhánh không cao hơn `main` và số đúng không thấp hơn. Ca nào từ đúng thành sai thì người soát đọc riêng.
- Mỗi ca chỉ một lượt nên 30 ca chỉ đủ thấy hỏng rõ, không đủ kết luận nhánh làm AI đúng hơn.
- `hộp nhựa đựng thực phẩm` có hai cách đọc hợp luật (39.23 bao bì, 39.24 đồ nhà bếp), `chỉ may` có ba (52.04, 54.01, 55.08): ra một trong các nhóm đó hoặc dừng hỏi đều không tính là sai.

**Đường lùi:** dừng và xoá container đo. Không có gì phải hoàn lại ở dịch vụ của khách. Nếu sau khi gộp mà số trên máy thật xấu đi: hoàn nguyên PR; cách tắt nhanh không cần deploy là `HS_TIM_TRUOC=off`, nhưng nó bỏ cả khối ứng viên vòng 1 đang dùng.
