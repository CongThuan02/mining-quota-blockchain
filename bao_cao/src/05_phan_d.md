# PHẦN D. ĐÁNH GIÁ, ĐỀ XUẤT VÀ KẾT LUẬN (CLO5)

## D1. Đánh giá theo 6 tiêu chí (T1–T6)

Khung đánh giá theo Bảng 5.1 của bài giảng [1]. Mỗi tiêu chí phân biệt **bằng chứng** (có nguồn hoặc số đo) với **nhận định** của học viên.

| Tiêu chí | Đánh giá cho Đề 7 | Kết quả |
|-----------------|-----------------------------------------------------------------|------------------|
| **T1.** Bài toán tin cậy đa bên | Có nhiều bên cùng ghi (mỏ, cơ quan quản lý) với xung đột lợi ích hai chiều (B.1). Lý do chính để dùng blockchain là **không bên nào, kể cả một cán bộ của cơ quan vận hành, được tự thay đổi hạn mức**. Tuy vậy, Nhà nước vẫn là một trung gian có thẩm quyền pháp lý; theo [2], nếu cơ quan này được mọi bên tin thì không cần blockchain | **Đạt một phần**: phụ thuộc vào giả định tin cậy (B.4) |
| **T2.** Dữ liệu đầu vào | Mỏ tự khai sản lượng. Luật giao cho mỏ nghĩa vụ kiểm soát sản lượng thực tế, kết nối hệ thống với cơ quan cấp phép và chịu trách nhiệm về tính chính xác (Điều 59) [23]. Blockchain không làm số liệu đúng hơn; nó chỉ làm số liệu **không sửa được sau khi ghi**. Cần cân điện tử ký số tại nguồn và đối chiếu chéo | **Chưa đạt** nếu không có cân điện tử; là rủi ro lớn nhất |
| **T3.** Quyền riêng tư và pháp lý | Không có dữ liệu cá nhân trên chuỗi (B.5). Sản lượng từng mỏ chỉ thành viên liên minh đọc được. Chữ ký trên chuỗi chưa thay thế được chữ ký số theo luật (D2) | **Đạt**, có điều kiện về chữ ký số |
| **T4.** Quản trị và động lực | Cơ quan quản lý được lợi (chống thao túng, cảnh báo sớm); kiểm toán được lợi (kiểm chứng độc lập). Mỏ chịu thêm chi phí thiết bị và khóa, nhưng được bảo vệ trước việc bị một cán bộ gây khó. Cần điều lệ liên minh (D3). Bài học TradeLens: dự án dừng vì không đạt đủ sự tham gia của ngành [28] | **Đạt một phần**: chưa có cam kết thực tế của các bên |
| **T5.** Chi phí – lợi ích so với phương án không blockchain | Chi phí năm đầu của P2 gấp khoảng 2,2 lần P1 (D4). Phần lớn lợi ích "chống sửa sổ sách" của P2 đạt được với P3 (P1 + neo gốc Merkle) ở chi phí thấp hơn nhiều; P2 chỉ hơn P3 ở chỗ không bên nào bỏ qua được quy tắc trong khoảng thời gian chưa neo | **Chưa đạt** với hạ tầng tự dựng; có thể đạt nếu dùng hạ tầng chuỗi liên kết dùng chung (B.4) |
| **T6.** Bằng chứng triển khai | Chưa tìm thấy hệ thống quản lý hạn mức khai thác nào chạy trên blockchain có số liệu công bố độc lập. Các trường hợp gần nhất là: RSBN, truy xuất khoáng sản trên Hyperledger Fabric, nhưng ghi kết quả kiểm toán chứ không thay kiểm toán [29]; KSI của Estonia, nhật ký toàn vẹn dựa trên cây băm [38]; NDAChain, nền tảng cấp phép quốc gia [27] | **Chưa đạt**: cần thí điểm |

Table: Bảng D.1. Đánh giá theo 6 tiêu chí

**Nhận xét.** Giải pháp đạt rõ ràng ở T3, nhưng yếu ở T2, T5 và T6. Điều này phù hợp với nhận định chung của bài giảng: giá trị của các dự án blockchain thường đến từ số hóa và chuẩn hóa dữ liệu nhiều hơn từ bản thân blockchain [1]. Kết quả này thống nhất với Phần B: ở điều kiện hiện tại, phương án dựa trên CSDL có neo băm là lựa chọn hợp lý hơn chuỗi liên kết tự vận hành.

## D2. Pháp lý

**Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** (hiệu lực 01/01/2026) [22]. Điều 4 khoản 1 trao cho chủ thể dữ liệu quyền xem, chỉnh sửa hoặc yêu cầu chỉnh sửa (điểm c) và yêu cầu xóa, hạn chế xử lý dữ liệu (điểm d). Vì blockchain chống sửa đổi, thiết kế dùng các biện pháp sau để không mâu thuẫn với các quyền này:

1. **Không ghi dữ liệu cá nhân lên chuỗi**, kể cả dạng băm (G2). Họ tên trưởng ca, người lái xe và cán bộ chỉ có trong biên bản ở kho ngoài chuỗi. Khi có yêu cầu xóa hoặc sửa, đơn vị xóa hoặc sửa ở kho. `docHash` trên chuỗi khi đó không còn đối chiếu được, nhưng không làm lộ ai.
2. **Địa chỉ ví gắn với chức danh hoặc tổ chức, không gắn với cá nhân.** Ví dụ địa chỉ "Cán bộ phê duyệt 1 – Phòng Khoáng sản" hay địa chỉ vận hành của Công ty X. Bảng ánh xạ địa chỉ → người giữ khóa nằm ngoài chuỗi. Khi cán bộ nghỉ việc, khóa được thay (`proposeOfficerReplacement`) và bản ghi ánh xạ cũ có thể xóa. Địa chỉ ví là bút danh, không phải ẩn danh [1], nên ánh xạ này phải được bảo vệ như dữ liệu cá nhân.
3. **Chỉnh sửa số liệu sản lượng**, vốn không phải dữ liệu cá nhân, được thực hiện bằng **bản ghi điều chỉnh mới** có 2/3 phê duyệt, không ghi đè bản cũ. Nhờ vậy giữ được dấu vết kiểm toán. Nguyên mẫu chưa có hàm này (D5).

**Luật Địa chất và khoáng sản số 54/2024/QH15** (hiệu lực 01/07/2025, đã có văn bản hợp nhất năm 2026) [23]. Luật định nghĩa *công suất khai thác* là khối lượng khoáng sản tối đa được khai thác trong một khoảng thời gian, được quy định trong giấy phép. Nội dung giấy phép gồm công suất khai thác (Điều 56 khoản 2 điểm d). Như vậy `annualQuota` trên chuỗi tương ứng với công suất ghi trong giấy phép, và `licenseHash` gắn bản ghi với giấy phép gốc. Điều 59 yêu cầu tổ chức khai thác kiểm soát sản lượng thực tế trước khi vận chuyển, đầu tư hệ thống thông tin kết nối với cơ quan cấp phép, và chịu trách nhiệm về tính chính xác của số liệu báo cáo. Hệ thống đề xuất là **một cách hiện thực nghĩa vụ kết nối** này, không thay thế nghĩa vụ pháp lý của mỏ.

**Luật Giao dịch điện tử số 20/2023/QH15** (hiệu lực 01/07/2024) [24]. Điều 23 khoản 1 quy định chữ ký điện tử không bị phủ nhận giá trị pháp lý chỉ vì ở dạng điện tử; nhưng theo Điều 23 khoản 2, chỉ **chữ ký số** hoặc **chữ ký điện tử chuyên dùng bảo đảm an toàn** mới có giá trị tương đương chữ ký tay trên văn bản giấy. Điều 22 khoản 3 điểm đ yêu cầu chữ ký số phải được bảo đảm bởi chứng thư chữ ký số do tổ chức cung cấp dịch vụ chứng thực cấp. Chữ ký ECDSA của ví trên chuỗi do người dùng tự sinh khóa, **không** có chứng thư như vậy; nhiều nhất nó có thể được xem là chữ ký điện tử chuyên dùng của tổ chức (Điều 22 khoản 1 điểm a), và muốn có giá trị như chữ ký tay thì phải được chứng nhận bảo đảm an toàn. Vì vậy biên bản ca và quyết định điều chỉnh hạn mức vẫn phải được ký số theo luật ở ngoài chuỗi; trên chuỗi chỉ lưu băm của văn bản đã ký. Ở giai đoạn sau có thể gắn địa chỉ ví với chứng thư số của người ký.

**Nghị quyết 05/2025/NQ-CP** về thí điểm thị trường tài sản mã hóa [26]. Phương án P4 buộc cơ quan nhà nước và mỏ phải nắm giữ ETH để trả phí, vướng khuôn khổ thí điểm này. Đây là thêm một lý do loại P4. Chuỗi liên kết P2 cấu hình **phí bằng 0**, không dùng token. Phương án được khuyến nghị P3 cũng cần một lượng nhỏ tài sản mã hóa nếu neo lên chuỗi công khai; để tránh vướng mắc này, có thể neo gốc Merkle lên hạ tầng chuỗi dùng chung của Nhà nước, hoặc dùng dịch vụ cấp dấu thời gian trong hoạt động công vụ mà Luật Giao dịch điện tử giao cho tổ chức chứng thực chữ ký số chuyên dùng công vụ (Điều 24 khoản 3 điểm e) [24].

**Định hướng chính sách.** Quyết định 1236/QĐ-TTg đặt mục tiêu phát triển ứng dụng chuỗi khối đến năm 2030 [25]. NDAChain là nền tảng cấp phép quốc gia [27]. Có thể cân nhắc triển khai trên hạ tầng dùng chung nếu nền tảng này tương thích EVM; điều này cần kiểm chứng kỹ thuật.

*Giới hạn*: phân tích pháp lý dựa trên văn bản tra cứu đến 12/2026 và không phải tư vấn pháp lý. Khi triển khai thật cần tham vấn bộ phận pháp chế.

## D3. Quản trị

| Câu hỏi | Đề xuất |
|----------------------|------------------------------------------------------------------------------|
| **Ai chạy nút?** | 4 validator QBFT: (1) cơ quan quản lý khoáng sản trung ương, (2) cơ quan quản lý cấp tỉnh, (3) đơn vị kiểm toán, (4) đại diện các mỏ (hiệp hội). Mỗi tổ chức đặt nút ở hạ tầng riêng (G15). Mỏ không chạy validator mà gửi giao dịch qua nút RPC của tỉnh, nhưng có quyền chạy một nút đọc để tự kiểm chứng |
| **Ai giữ khóa quản trị?** | Hợp đồng **không có khóa chủ sở hữu** và không nâng cấp được. Quyền cao nhất là 3 khóa cán bộ (2/3), gắn với chức danh, lưu trong thiết bị ký phần cứng. Khóa validator do từng tổ chức giữ. Nâng cấp hợp đồng là triển khai bản mới theo quyết định của liên minh, sau đó chuyển dữ liệu |
| **Lộ khóa mỏ** | Mỏ báo cáo → một cán bộ tạo đề xuất `proposeOperatorChange`, cán bộ thứ hai phê duyệt để đổi sang khóa mới (kiểm thử #19). Hai bước này làm chậm việc thu hồi khóa, nhưng ngăn một cán bộ bị lộ khóa chiếm quyền ghi của mỏ. Kiểm toán rà soát các ca ghi từ lúc nghi lộ khóa |
| **Lộ khóa một cán bộ** | Hai cán bộ còn lại gọi `proposeOfficerReplacement` và phê duyệt. Mọi đề xuất đang mở bị vô hiệu (#18). Trong thời gian chờ thay, khóa bị lộ không đủ để đổi hạn mức (#17) hay đổi khóa mỏ (#19) |
| **Lộ hai khóa cán bộ** | Ngoài khả năng tự xử lý của hợp đồng. Liên minh quyết định triển khai hợp đồng mới với bộ khóa mới và chuyển trạng thái từ dữ liệu đã kiểm toán. Đây là lý do đề xuất đổi khóa định kỳ và giám sát `ProposalCreated` theo thời gian thực |
| **Lộ khóa validator / loại validator** | Các validator còn lại biểu quyết loại nút đó (cần hơn 50% số validator, `qbft_proposeValidatorVote`) [16], sau đó kết nạp khóa mới |
| **Kết nạp / loại mỏ** | Kết nạp: `registerMine` khi giấy phép được cấp. Loại: nguyên mẫu chưa có hàm tạm dừng mỏ khi giấy phép bị thu hồi; đề xuất thêm `suspendMine` có 2/3 phê duyệt |
| **Kết nạp / loại tổ chức liên minh** | Theo điều lệ liên minh: điều kiện kỹ thuật, nghĩa vụ chạy nút, cách chia chi phí, quyền truy cập dữ liệu, thủ tục rút khỏi liên minh, cơ chế giải quyết tranh chấp, quy trình nâng cấp phần mềm. Đây là những điều khoản mà TradeLens thiếu sự đồng thuận của ngành [28] |

Table: Bảng D.2. Mô hình quản trị đề xuất

**Quy trình ký** (rút kinh nghiệm từ vụ Bybit [15]): mỗi giao dịch phê duyệt phải được đối chiếu trên **màn hình thiết bị ký** với văn bản đề xuất có số hiệu. Hai cán bộ phê duyệt không dùng chung một máy tính hay giao diện web. Script giám sát gửi thông báo cho cả ba cán bộ ngay khi có `ProposalCreated`.

## D4. Chi phí – lợi ích ở quy mô thực

**Giả định quy mô**: thí điểm tại 1 tỉnh, 50 mỏ, 3 ca/ngày, khoảng 54.600 giao dịch ghi ca mỗi năm (≈ 0,002 giao dịch/giây). Đây là tải rất nhỏ, nên hiệu năng không phải vấn đề. Đơn giá dưới đây là **ước tính của học viên** để so sánh tương đối, chưa phải báo giá.

| Hạng mục năm đầu (triệu VND) | P1: CSDL + ký số + nhật ký | P2: Chuỗi liên kết QBFT |
|--------------------------------------------------------------|-------------------:|-------------------:|
| Phát triển phần mềm (nhập liệu, API, giao diện, giám sát) | 600 | 700 |
| Phát triển và **kiểm toán hợp đồng thông minh** độc lập | – | 450 |
| Hạ tầng: P1 gồm 2 máy chủ và sao lưu; P2 gồm 4 nút validator (4 × 60) và kho chứng từ (60) | 120 | 300 |
| Chứng thư số cho 50 mỏ và 3 cán bộ (53 × 2) | 106 | 106 |
| Thiết bị ký phần cứng cho khóa trên chuỗi (53 × 3) | – | 159 |
| Vận hành: P1 cần 0,5 nhân sự; P2 cần 4 tổ chức × 0,5 nhân sự (240 triệu/nhân sự/năm) | 120 | 480 |
| Đánh giá an toàn thông tin; đào tạo và xây dựng điều lệ liên minh | 80 | 100 |
| Phí giao dịch | 0 | 0 (cấu hình phí bằng 0)* |
| **Tổng năm đầu** | **≈ 1.026** | **≈ 2.295** |

Table: Bảng D.3. Ước tính chi phí năm đầu

*Nếu dùng phí theo thị trường ở mức giả định 1 gwei thì cộng thêm khoảng 329 triệu VND/năm (Bảng C.5). Đây là lý do không dùng phương án P4.

**Lợi ích và điểm hòa vốn.** Chênh lệch năm đầu khoảng **1,27 tỷ VND**; từ năm thứ hai, chỉ tính chi phí lặp lại (hạ tầng, chứng thư, vận hành: 346 so với 886 triệu), chênh lệch còn khoảng 0,54 tỷ VND/năm, chủ yếu do chi phí vận hành nút. Lợi ích riêng của P2 so với P1 là **ngăn thao túng hạn mức và sổ sách bởi chính bên vận hành hoặc một cán bộ**. Để quy đổi lợi ích này ra tiền, giả định mỗi tấn khai thác vượt hoặc không được ghi nhận làm thất thu khoảng 200.000 VND (thuế tài nguyên và tiền cấp quyền; con số **minh họa**, cần thay bằng số liệu của tỉnh). Khi đó P2 hòa vốn trong năm đầu nếu ngăn được khoảng **6.350 tấn** thao túng, tức khoảng 0,13% tổng hạn mức thí điểm (50 mỏ × 100.000 tấn).

Lợi ích này **có điều kiện**. P2 không ngăn được khai thiếu tại nguồn (T2), nên lợi ích chỉ đạt được khi kết hợp cân điện tử ký số. Nếu P1 được bổ sung kiểm toán độc lập và neo băm định kỳ (P3), phần lớn lợi ích "chống sửa sổ sách" cũng đạt được với chi phí thấp hơn: neo một gốc chung cho cả tỉnh mỗi tuần tốn 102.748 gas × 52 tuần, tức khoảng 0,5 triệu VND/năm theo giả định giá ở Bảng C.5. Khi đó P2 chỉ còn hơn ở khả năng **không bên nào bỏ qua được quy tắc** trong khoảng thời gian chưa neo (K1). Phân tích ở Phần B cho thấy ưu thế này không bù được chênh lệch chi phí và vận hành, trừ khi các cơ quan không phải tự dựng và vận hành nút.

## D5. Kết luận

**Trả lời câu hỏi nghiên cứu.** Ở điều kiện hiện tại, **không nên triển khai một chuỗi liên kết tự vận hành** cho bài toán này. Phương án được khuyến nghị là **P3: CSDL + chữ ký số + nhật ký kiểm toán, cài đặt các quy tắc đã kiểm chứng trong nguyên mẫu, và neo gốc Merkle của nhật ký lên chuỗi định kỳ**. Lý do:

- Sau khi tách tiêu chí cho không đếm trùng, P3 và P1 cùng dẫn đầu ma trận (4,05 điểm), P2 đạt 3,60 (B.3).
- Ở cả 12 kịch bản độ nhạy ±15%, và khi quét từng trọng số từ 0% đến 60%, P2 không bao giờ dẫn đầu (B.4).
- Chi phí năm đầu của P2 gấp khoảng 2,2 lần P1 (D4), trong khi P3 đạt phần lớn lợi ích chống sửa sổ sách với chi phí thêm rất nhỏ.

Giữa P3 và P1, báo cáo chọn P3 vì đề bài nhấn mạnh việc không để một cán bộ tự thay đổi số liệu và vai trò của kiểm toán độc lập. Neo gốc Merkle giúp kiểm toán tự kiểm chứng sổ sách mà không phải tin bên vận hành CSDL.

**Vai trò của nguyên mẫu.** Đề bài cho phép kết luận "không nên dùng blockchain" nhưng yêu cầu vẫn xây nguyên mẫu để so sánh. Nguyên mẫu `MiningQuota` đã:

- chứng minh 4 yêu cầu riêng chạy đúng (22/22 kiểm thử);
- cung cấp số liệu chi phí thật của P2 (Phần C3);
- định nghĩa chính xác các quy tắc mà phần mềm CSDL của P3 phải cài đặt (từ chối khi vượt, cảnh báo 90%, 2/3 cho điều chỉnh hạn mức và đổi khóa, lũy kế theo năm).

**Khi nào nên chuyển sang P2.** Chuyển sang chuỗi liên kết QBFT với hợp đồng `MiningQuota` khi đồng thời có:

1. **Hạ tầng chuỗi liên kết dùng chung** do Nhà nước vận hành (ví dụ một nền tảng cấp phép quốc gia tương thích EVM), để các cơ quan không phải tự dựng 4 nút. Khi đó điểm chi phí và vận hành của P2 tăng, và P2 đạt 4,10 điểm, cao hơn P1 và P3 (B.4).
2. **Ít nhất 3–4 tổ chức thực sự độc lập** giữ validator, vì hai validator thông đồng đã phá được tính an toàn (G14, G15, T4).
3. Dữ liệu sản lượng đi từ **cân điện tử ký số tại nguồn**, hoặc được đối chiếu định kỳ với số liệu vận chuyển và thuế (T2, G4). Điều kiện này cũng cần cho P3.
4. Có quy trình quản lý khóa (thiết bị ký phần cứng, đối chiếu khi ký) và quy trình ghi bù khi mạng dừng.

**Lộ trình đề xuất.** Năm thứ nhất triển khai P3 tại 1 tỉnh. Đánh giá sau 1 năm theo các chỉ số: số lần phần mềm chặn vượt hạn mức, độ lệch giữa số liệu khai báo và số liệu cân điện tử hoặc thuế, số lần đối chiếu gốc Merkle phát hiện sai lệch, chi phí thực tế. Nếu điều kiện 1–2 ở trên được đáp ứng, chuyển quy tắc từ phần mềm CSDL sang hợp đồng `MiningQuota` trên hạ tầng dùng chung.

**Giới hạn của nghiên cứu.**

- Nguyên mẫu chạy trên **một nút Hardhat**, chưa đo trên mạng QBFT nhiều nút thật. Các nhận định về đồng thuận dựa trên tài liệu [16], [17].
- Điểm và trọng số của ma trận là **đánh giá chủ quan có căn cứ** của một học viên, chưa qua khảo sát các bên liên quan. Phần B cho thấy kết luận nhạy với cách định nghĩa tiêu chí: nếu đếm trùng điểm yếu "bên vận hành bỏ qua được quy tắc", P2 sẽ dẫn đầu.
- Chi phí ở D4 là ước tính để so sánh; lợi ích quy đổi dùng đơn giá minh họa. Chưa đo chi phí trên rollup thật và chưa đo với optimizer của trình biên dịch.
- Chưa xây phần mềm CSDL của P3; khuyến nghị P3 dựa trên phân tích, chưa có nguyên mẫu riêng.
- Hợp đồng còn thiếu: hàm **điều chỉnh bản ghi** sai (có 2/3 phê duyệt), hàm **tạm dừng mỏ**, quy trình **ghi bù** khi mạng dừng quá 1 ngày. Hợp đồng cũng chưa kiểm tra chữ ký của cân điện tử bằng `ecrecover`.
- Chưa chạy công cụ phân tích tĩnh (ví dụ Slither) và chưa có kiểm toán độc lập.
- Phân tích pháp lý không thay thế tư vấn pháp lý chuyên môn.

**Hướng phát triển.** Xây nguyên mẫu P3 (CSDL + neo gốc Merkle) để so sánh trực tiếp với P2. Bổ sung các hàm còn thiếu kể trên. Để hợp đồng xác minh chữ ký của thiết bị cân điện tử ngay khi ghi ca, nhằm giảm rủi ro T2. Thử nghiệm trên mạng Besu QBFT 4 nút. Khảo sát các bên để hiệu chỉnh tiêu chí và trọng số của ma trận.
