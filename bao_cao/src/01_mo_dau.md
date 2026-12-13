```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# MỞ ĐẦU

**Bối cảnh (giả định theo phiếu giao đề).** Mỗi mỏ có một hạn mức khai thác năm ghi trong giấy phép. Sản lượng thực tế được ghi theo từng ca. Cơ quan quản lý muốn theo dõi gần thời gian thực và phát hiện mỏ vượt hạn mức. Việc điều chỉnh hạn mức phải có nhiều cán bộ cùng phê duyệt, để không cán bộ nào tự quyết một mình. Ba bên tham gia là: **mỏ** (ghi sản lượng), **cơ quan quản lý** (cấp và điều chỉnh hạn mức) và **kiểm toán** (đối chiếu). Bối cảnh này khớp với quy định hiện hành: giấy phép khai thác phải ghi công suất khai thác (Điều 56); tổ chức khai thác có nghĩa vụ kiểm soát sản lượng thực tế, kết nối hệ thống thông tin với cơ quan cấp phép và chịu trách nhiệm về tính chính xác của số liệu báo cáo (Điều 59) [23].

**Câu hỏi nghiên cứu.** *Có nên dùng blockchain cho bài toán này không?* Nếu có thì dùng loại nào, ghi gì lên chuỗi, rủi ro và chi phí ra sao so với phương án không dùng blockchain?

**Mục tiêu và phạm vi.**

1. Giải thích các cơ chế nền tảng mà giải pháp dựa vào, cùng giả định an toàn của từng cơ chế (Phần A).
2. Phân tích các bên, đi qua sơ đồ quyết định, lập ma trận quyết định có trọng số cho bốn phương án và phân tích độ nhạy (Phần B).
3. Xây dựng nguyên mẫu `MiningQuota` trên Hardhat 3, gồm kiểm thử, triển khai bằng Ignition, giám sát sự kiện, CI, đo gas và phân tích rủi ro theo lớp (Phần C).
4. Đánh giá theo 6 tiêu chí T1–T6, đối chiếu pháp lý, đề xuất quản trị, ước tính chi phí năm đầu và đưa ra khuyến nghị có điều kiện (Phần D).

Toàn bộ dữ liệu là **dữ liệu giả**. Nguyên mẫu chỉ chạy trên mạng mô phỏng và nút cục bộ của Hardhat (chainId 31337). Không dùng testnet, mainnet hay tài sản số thật.

**Phương pháp.** Báo cáo dùng khung quyết định của Wüst và Gervais [2] và khung đánh giá 6 tiêu chí của bài giảng [1]. Phần thực nghiệm gồm 22 kiểm thử tự động và đo gas trên mạng mô phỏng. Các script đều chạy lại được: `part-a-demo.ts` (ví dụ Phần A), `decision-matrix.mjs` (ma trận và độ nhạy), `gas-compare.ts` (chi phí ba phương án). Số liệu trong báo cáo lấy từ đầu ra thực tế của các script này, lưu trong tệp `ket_qua_chay.txt`.

**Kết quả chính (tóm tắt).**

- Với trọng số cơ sở, hai phương án **dựa trên CSDL** dẫn đầu: CSDL + chữ ký số + nhật ký kiểm toán (P1) và phương án đó kèm neo gốc Merkle lên chuỗi (P3), cùng 4,05/5 điểm. Chuỗi liên kết QBFT với hợp đồng `MiningQuota` (P2) đạt 3,60. Ở mọi kịch bản độ nhạy ±15% và khi quét từng trọng số từ 0% đến 60%, P2 không dẫn đầu.
- Khuyến nghị **P3**; chỉ chuyển sang P2 khi có hạ tầng chuỗi liên kết dùng chung giúp giảm chi phí và gánh nặng vận hành (khi đó P2 đạt 4,10 điểm), cùng ít nhất 3–4 tổ chức độc lập giữ validator.
- Nguyên mẫu đáp ứng đủ 4 yêu cầu riêng của đề và đạt 22/22 kiểm thử, trong đó 15 kiểm thử có kịch bản lỗi. Mọi thao tác nhạy cảm (điều chỉnh hạn mức, đổi khóa mỏ, thay cán bộ) đều cần 2/3 cán bộ.
- Tính theo năm, ghi theo ca tốn gấp 16,1 lần gom gốc Merkle theo tuần, nhưng là cách ghi lên chuỗi duy nhất chặn được vượt hạn mức ngay khi xảy ra.

**Cấu trúc báo cáo.** Phần A – Nền tảng; Phần B – Lựa chọn kiến trúc; Phần C – Xây dựng và vận hành nguyên mẫu; Phần D – Đánh giá, đề xuất và kết luận. Cuối báo cáo là tài liệu tham khảo, phụ lục hướng dẫn chạy lại và bảng khai báo sử dụng AI.
