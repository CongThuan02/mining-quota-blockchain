# PHẦN B. LỰA CHỌN KIẾN TRÚC (CLO2)

## B.1. Các bên, luồng dữ liệu và quan hệ tin cậy

![Hình B.1. Các bên, luồng dữ liệu và ranh giới trên/ngoài chuỗi (nét đậm: giao dịch ghi)](hinh/b1_cac_ben.png){width=100%}

| Bên | Ghi gì | Đọc gì | Cần tin ai / về điều gì | Động cơ, xung đột lợi ích |
|-------------|------------------|-----------------|--------------------------|--------------------------|
| **Mỏ** (địa chỉ vận hành) | Sản lượng từng ca, `docHash` biên bản | Hạn mức, lũy kế của mình | Tin rằng hạn mức không bị cán bộ sửa tùy tiện, và lần ghi của mình không bị xóa | Có động cơ **khai thiếu** để không chạm hạn mức; có thể bị một cán bộ gây khó dễ |
| **Cơ quan quản lý** (3 cán bộ) | Đăng ký mỏ, cấp hạn mức ban đầu; đề xuất và phê duyệt điều chỉnh (2/3) | Toàn bộ; nhận cảnh báo 90% | Tin số liệu mỏ khai (cần đối chiếu); tin rằng không cán bộ nào tự nâng hạn mức | Một cán bộ có thể bị mua chuộc để nâng hạn mức cho một mỏ |
| **Kiểm toán** | Không ghi lên hợp đồng (chỉ chạy nút hoặc đọc) | Lũy kế, lịch sử đề xuất, `docHash`; bản gốc ở kho | **Không muốn phải tin** bên vận hành hệ thống | Cần bằng chứng sổ sách không bị sửa sau sự việc |
| **Validator** (4 tổ chức) | Ký khối | Toàn bộ | Tin rằng tối đa 1 validator gian lận (G14) | Có thể bị gây áp lực để kiểm duyệt giao dịch |

Table: Bảng B.1. Ai ghi, ai đọc, ai cần tin ai

Điểm then chốt là **mỏ và cơ quan quản lý cùng ghi vào một trạng thái chung** (hạn mức và lũy kế), và có xung đột lợi ích theo cả hai chiều. Kiểm toán cần kiểm chứng được mà không phải tin bên nào vận hành hệ thống.

## B.2. Đi qua sơ đồ quyết định "Có cần blockchain không?"

![Hình B.2. Sơ đồ quyết định của Wüst và Gervais [2] áp dụng cho Đề 7 (ô xanh: nhánh được chọn; ô vàng: nhánh thay thế)](hinh/b2_so_do_quyet_dinh.png){width=100%}

| Câu hỏi [2] | Trả lời cho Đề 7 | Hệ quả |
|----------------------|--------------------------------------------------|----------------------------|
| Cần lưu trạng thái? | Có: hạn mức năm, lũy kế theo năm, đề xuất | Đi tiếp |
| Nhiều bên cùng ghi? | Có: các mỏ (sản lượng) và cơ quan quản lý (hạn mức) | Đi tiếp |
| Có bên thứ ba tin cậy, luôn trực tuyến? | **Tùy giả định.** Cơ quan quản lý vận hành được một CSDL. Nhưng phiếu giao đề yêu cầu chống **chính một cán bộ** của cơ quan tự điều chỉnh, và kiểm toán cần độc lập với bên vận hành | Nếu "Có" thì dùng **CSDL (P1)**. Nếu "Không" thì đi tiếp |
| Các bên ghi biết trước? | Có: mỏ được cấp phép, cán bộ được bổ nhiệm | Dùng chuỗi **có cấp phép** |
| Cần kiểm chứng công khai? | Không bắt buộc: đây là dữ liệu quản lý ngành, sản lượng từng mỏ có thể là thông tin kinh doanh | Dùng **chuỗi liên kết (P2)**. Nếu sau này cần công khai thì neo băm lên chuỗi công khai (P3) |

Table: Bảng B.2. Kết quả đi qua sơ đồ quyết định

Sơ đồ chỉ là điểm khởi đầu. Nó không xét chi phí, năng lực vận hành và pháp lý [1]. Vì vậy cần thêm ma trận có trọng số và phân tích độ nhạy.

## B.3. Ma trận quyết định có trọng số

**Bốn phương án.**

- **P1 – CSDL + chữ ký số + nhật ký kiểm toán** (không dùng blockchain). Một CSDL do cơ quan quản lý vận hành. Mỏ ký số từng báo cáo ca. Nhật ký chỉ thêm, liên kết băm theo kiểu nhật ký chống sửa đổi [36], [39]. Quy tắc hạn mức và đa phê duyệt được cài trong phần mềm.
- **P2 – Chuỗi liên kết QBFT + hợp đồng `MiningQuota`** (nguyên mẫu): 4 validator thuộc 4 tổ chức; quy tắc nằm trong hợp đồng.
- **P3 – CSDL + neo gốc Merkle theo tuần lên chuỗi công khai**: giống P1, nhưng mỗi tuần công bố một gốc Merkle, tương tự nhật ký minh bạch [37] hay KSI của Estonia [38].
- **P4 – Chuỗi công khai (Layer 2) + `MiningQuota`**: triển khai cùng hợp đồng lên một rollup công khai.

**Tiêu chí, trọng số và căn cứ.**

| Mã | Tiêu chí | Trọng số | Căn cứ |
|------|------------------------------|---------:|-------------------------------------------------------|
| K1 | Chống sửa đổi / thao túng đơn phương, kể cả bởi bên vận hành | 25% | Phiếu giao đề: điều chỉnh hạn mức "cần nhiều cán bộ cùng phê duyệt"; kiểm toán độc lập. Đây là lý do duy nhất để cân nhắc blockchain [2] |
| K2 | Thực thi quy tắc tức thời (chặn vượt hạn mức, 2/3) | 20% | Yêu cầu riêng 1–2: "từ chối ghi khi vượt hạn mức"; "theo dõi gần thời gian thực" |
| K3 | Quyền riêng tư và tuân thủ pháp lý | 15% | Luật Bảo vệ dữ liệu cá nhân 2025 [22]; sản lượng từng mỏ là thông tin nhạy cảm; Nghị quyết 05/2025 về tài sản mã hóa [26] |
| K4 | Chi phí năm đầu | 20% | Ngân sách công; ví dụ ma trận ở Chương 3 của bài giảng cũng đặt chi phí 20% [1] |
| K5 | Độ phức tạp vận hành, năng lực triển khai | 10% | Năng lực CNTT của cơ quan cấp tỉnh và của mỏ; bài học TradeLens [28] |
| K6 | Kiểm chứng độc lập bởi kiểm toán | 10% | Có vai trò kiểm toán trong đề; một phần đã nằm trong K1 nên trọng số thấp |

Table: Bảng B.3. Tiêu chí và căn cứ trọng số

Điểm chấm theo thang 1–5, trong đó 5 là tốt nhất theo tiêu chí. Lập luận chính cho từng điểm:

- **K1.** P1 = 2: quản trị viên CSDL vẫn xóa hoặc viết lại được cả nhật ký nếu nhật ký không được neo ra ngoài. P3 = 3: sau khi neo thì chống sửa, nhưng trong tuần chưa neo thì vẫn sửa được. P2 = 4: cần 2/3 validator thông đồng. P4 = 5.
- **K2.** P1 và P3 = 2: quy tắc nằm trong phần mềm của bên vận hành, nên bên vận hành bỏ qua được. P2 = 5: hợp đồng tự thực thi, hoàn tất tức thì. P4 = 4: phụ thuộc bộ sắp xếp giao dịch (sequencer) của L2.
- **K3.** P4 = 1: hạn mức và sản lượng bị công khai toàn cầu; cơ quan nhà nước phải nắm giữ ETH để trả phí.
- **K4–K5.** Theo ước tính chi phí ở Phần D4.
- **K6.** P3 và P4 = 5: ai cũng kiểm chứng được. P2 = 4: kiểm toán chạy một nút của mình. P1 = 3: kiểm toán phải xin quyền truy cập từ bên vận hành.

| Tiêu chí | Trọng số | P1 | P2 | P3 | P4 |
|----------------------------------------|------------:|------------:|------------:|------------:|------------:|
| K1. Chống sửa đổi/thao túng đơn phương | 25% | 2 | 4 | 3 | 5 |
| K2. Thực thi quy tắc tức thời | 20% | 2 | 5 | 2 | 4 |
| K3. Quyền riêng tư và pháp lý | 15% | 5 | 4 | 4 | 1 |
| K4. Chi phí năm đầu | 20% | 5 | 2 | 4 | 3 |
| K5. Độ phức tạp vận hành | 10% | 5 | 2 | 4 | 1 |
| K6. Kiểm chứng độc lập | 10% | 3 | 4 | 5 | 5 |
| **Điểm có trọng số** | 100% | **3,45** | **3,60** | **3,45** | **3,40** |

Table: Bảng B.4. Ma trận quyết định (đầu ra `scripts/decision-matrix.mjs`)

Ví dụ cách tính cho P2: $0{,}25\cdot4+0{,}20\cdot5+0{,}15\cdot4+0{,}20\cdot2+0{,}10\cdot2+0{,}10\cdot4=3{,}60$.

P2 dẫn đầu nhưng **chỉ hơn 0,15 điểm**. Khoảng cách nhỏ này buộc phải kiểm tra độ nhạy trước khi kết luận.

## B.4. Phân tích độ nhạy

**Cách làm.** Mỗi lần thay đổi một trọng số, các trọng số còn lại co giãn theo tỷ lệ để tổng vẫn bằng 100%. Toàn bộ được tính lại bằng `scripts/decision-matrix.mjs`.

| Trọng số thay đổi ±15% (tương đối) | Giá trị mới | P1 | P2 | P3 | P4 | Dẫn đầu |
|--------------------|---------------:|-------------:|-------------:|-------------:|-------------:|-------------|
| K1 −15% / +15% | 21,3% / 28,7% | 3,52 / 3,38 | **3,58 / 3,62** | 3,47 / 3,43 | 3,32 / 3,48 | P2 / P2 |
| K2 −15% / +15% | 17,0% / 23,0% | 3,50 / 3,40 | **3,55 / 3,65** | 3,50 / 3,40 | 3,38 / 3,42 | P2 / P2 |
| K3 −15% / +15% | 12,8% / 17,3% | 3,41 / 3,49 | **3,59 / 3,61** | 3,44 / 3,46 | 3,46 / 3,34 | P2 / P2 |
| K4 −15% / +15% | 17,0% / 23,0% | 3,39 / 3,51 | **3,66 / 3,54** | 3,43 / 3,47 | 3,41 / 3,39 | P2 / P2 |
| K5 −15% / +15% | 8,5% / 11,5% | 3,42 / 3,48 | **3,63 / 3,57** | 3,44 / 3,46 | 3,44 / 3,36 | P2 / P2 |
| K6 −15% / +15% | 8,5% / 11,5% | 3,46 / 3,44 | **3,59 / 3,61** | 3,42 / 3,48 | 3,37 / 3,43 | P2 / P2 |

Table: Bảng B.5. Độ nhạy khi mỗi trọng số thay đổi ±15%

Với biên độ ±15% tương đối, **kết luận không đổi** ở cả 12 kịch bản. Để thấy rõ giới hạn của kết luận, báo cáo thử thêm ±15 **điểm phần trăm** cho hai trọng số chính và quét tìm ngưỡng đổi chiều:

| Kịch bản | P1 | P2 | P3 | P4 | Dẫn đầu |
|----------------------------------------|------------:|------------:|------------:|------------:|------------|
| K1 = 10% (đã có bên vận hành được mọi bên tin) | **3,74** | 3,52 | 3,54 | 3,08 | P1 |
| K1 = 40% (ưu tiên tuyệt đối chống thao túng) | 3,16 | 3,68 | 3,36 | **3,72** | P4 |
| K4 = 5% (chi phí gần như không quan trọng) | 3,16 | **3,90** | 3,35 | 3,47 | P2 |
| K4 = 35% (ngân sách eo hẹp) | **3,74** | 3,30 | 3,55 | 3,32 | P1 |

Table: Bảng B.6. Độ nhạy mạnh (±15 điểm phần trăm)

**Ngưỡng đổi chiều** (quét trọng số từ 0% đến 60%, bước 0,5%):

- K1 dưới 19% thì P1 dẫn đầu; trên 38% thì P4 dẫn đầu.
- K2 dưới 16% thì P1 dẫn đầu.
- K3 trên 26,5% thì P1 dẫn đầu.
- K4 trên 24% thì P1 dẫn đầu.
- K5 trên 14,5% thì P1 dẫn đầu.
- K6 trên 22% thì P3 dẫn đầu.

**Diễn giải.**

1. P2 là lựa chọn bền vững trong vùng trọng số hợp lý, nhưng **không phải lựa chọn áp đảo**. Ngưỡng gần nhất là chi phí 24%, chỉ cách trọng số cơ sở 4 điểm phần trăm.
2. Kết luận phụ thuộc chủ yếu vào K1, tức **có hay không một bên vận hành được mọi bên tin**. Đây đúng là câu hỏi thứ ba của sơ đồ quyết định (B.2). Vì vậy khuyến nghị cuối cùng ở Phần D phải là khuyến nghị **có điều kiện**.
3. P4 chỉ thắng khi gần như bỏ qua quyền riêng tư và năng lực vận hành, trái với bối cảnh của một cơ quan nhà nước. P4 bị loại.

## B.5. Dữ liệu trên chuỗi và ngoài chuỗi

| Dữ liệu | Vị trí | Lý do |
|--------------------------------|----------------------|----------------------------------------------|
| Mã mỏ (`mineId` = băm mã giả), địa chỉ vận hành | Trên chuỗi | Cần cho phân quyền và tra cứu; mã mỏ là thông tin công khai của giấy phép |
| Hạn mức năm, lũy kế theo năm, cờ đã cảnh báo | Trên chuỗi | Hợp đồng cần chúng để **tự thực thi** quy tắc từ chối và cảnh báo 90% |
| Sản lượng từng ca (tấn), ngày, ca | Trên chuỗi (trong sự kiện và lũy kế) | Cần để chặn vượt hạn mức tức thời và để kiểm toán dựng lại lịch sử |
| `docHash` của biên bản ca, `licenseHash` của giấy phép | Trên chuỗi | Cam kết toàn vẹn, kích thước cố định 32 byte (G1–G3) |
| Đề xuất, phê duyệt, địa chỉ cán bộ | Trên chuỗi | Bằng chứng không chối bỏ được của quy trình 2/3 |
| Biên bản ca, phiếu cân, ảnh, dữ liệu cân điện tử | **Ngoài chuỗi** (kho có phân quyền) | Dung lượng lớn; có thể chứa dữ liệu cá nhân (tên trưởng ca, người lái xe); phải xóa hoặc sửa được [22] |
| Họ tên, CCCD của cán bộ và người lao động; ánh xạ địa chỉ → người | **Ngoài chuỗi** | Dữ liệu cá nhân; không băm lên chuỗi kể cả khi có muối (G2) |
| Giấy phép gốc, quyết định điều chỉnh hạn mức (văn bản giấy hoặc điện tử) | **Ngoài chuỗi** | Văn bản pháp lý có chữ ký số theo Luật Giao dịch điện tử [24]; trên chuỗi chỉ giữ băm |

Table: Bảng B.7. Phân loại dữ liệu trên/ngoài chuỗi

**Nguyên tắc chung**: chỉ đưa lên chuỗi những gì hợp đồng **cần để thực thi quy tắc** hoặc **cần để chứng minh toàn vẹn**. Mọi dữ liệu có thể là dữ liệu cá nhân đều nằm ngoài chuỗi.
