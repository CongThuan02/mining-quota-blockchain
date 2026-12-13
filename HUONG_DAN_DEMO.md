# Hướng dẫn demo – Đề 7 MiningQuota

Thời lượng dự kiến: **8 phút trình bày + 7 phút vấn đáp**. Toàn bộ chạy offline trên máy, không cần Internet hay MetaMask.

## 0. Chuẩn bị (làm trước buổi demo)

```bash
cd ma_nguon_mau
npm ci                 # chỉ cần làm 1 lần
npx hardhat test       # kiểm tra lại: 22 passing
```

Mở sẵn trên máy:

- **VS Code** mở `contracts/MiningQuota.sol` và `test/MiningQuota.ts`.
- **Báo cáo PDF**, mở ở Bảng B.4 (ma trận) và Bảng C.5 (so sánh gas).
- **3 cửa sổ terminal**, cùng ở thư mục `ma_nguon_mau`, đặt cạnh nhau, chữ cỡ to (Cmd + để phóng to).

## 1. Kịch bản demo (8 phút)

| Phút | Làm gì | Lệnh / thao tác | Nói gì |
|---|---|---|---|
| 0–1 | Giới thiệu đề và kết luận | Mở báo cáo, Bảng B.4 | "Đề 7: theo dõi sản lượng theo hạn mức. Em so sánh 4 phương án. Sau khi tách tiêu chí cho không chấm trùng, hai phương án dựa trên CSDL dẫn đầu (4,05), chuỗi liên kết được 3,60 và không dẫn đầu ở kịch bản độ nhạy nào. Em khuyến nghị CSDL + ký số + neo gốc Merkle; chỉ chuyển sang chuỗi liên kết khi có hạ tầng dùng chung. Nguyên mẫu blockchain vẫn cần để chứng minh quy tắc và đo chi phí." |
| 1–2 | Kiểm thử | Terminal 1: `npx hardhat test` | "22 kiểm thử, 15 có kịch bản lỗi. Ví dụ: vượt hạn mức thì `QuotaExceeded`; một cán bộ không tự đổi hạn mức hay đổi khóa mỏ được; ca 3 ngày 31/12 ghi lúc 0h30 vẫn tính cho năm cũ." |
| 2–3 | Bật nút cục bộ | Terminal 1: `npm run demo:reset` rồi `npm run node` | "Nút Hardhat chainId 31337, tài khoản ảo, không dùng tiền thật." |
| 3–4 | Triển khai bằng Ignition | Terminal 2: `npm run deploy:local` | "Ignition triển khai hợp đồng với 3 cán bộ (tài khoản 0–2) và đăng ký mỏ MO-THAN-01 với hạn mức 100.000 tấn/năm (tài khoản 3)." |
| 4–5 | Bật giám sát | Terminal 3: `npm run monitor` | "Script ethers v6 đọc lịch sử rồi lắng nghe sự kiện mới." |
| 5–7 | **Phần chính**: tạo dữ liệu giả | Terminal 2: `npm run simulate:local`, rồi chỉ sang Terminal 3 | Chỉ lần lượt: ① lũy kế tăng theo từng ca; ② **⚠ CẢNH BÁO 90%** ở 91.000 tấn; ③ ca làm vượt hạn mức bị **từ chối** với `QuotaExceeded(…, 96000, 5000, 100000)` ở Terminal 2; ④ cán bộ 1 đề xuất, cán bộ 2 phê duyệt (**2/3**) nâng lên 110.000 tấn; ⑤ ghi lại thành công và cảnh báo lại ở 91,8% |
| 7–8 | Chi phí | Báo cáo, Bảng C.5 (hoặc `npm run gas:compare`) | "Tính theo năm, ghi theo ca tốn gấp 16,1 lần gom Merkle theo tuần, nhưng là phương án duy nhất chặn được vượt hạn mức ngay lập tức. Trên chuỗi liên kết phí có thể bằng 0." |

Nếu muốn **chạy lại từ đầu**: Ctrl+C ở Terminal 1, rồi `npm run demo:reset`, `npm run node`, và làm lại từ bước triển khai. Nếu không reset, `simulate` sẽ báo `ShiftAlreadyRecorded` vì các ca hôm nay đã được ghi rồi.

## 1b. (Tùy chọn) Demo giao diện và ký bằng MetaMask – thêm khoảng 3 phút

Làm sẵn trước buổi demo, theo README mục *Giao diện và ký thử bằng MetaMask*:

- thêm mạng `Hardhat Local` (`http://127.0.0.1:8545`, chain 31337) vào MetaMask;
- nhập Account #0, #1 (cán bộ) và #3 (mỏ) bằng khóa thử nghiệm in ở cửa sổ `npx hardhat node`.

Khi demo:

1. Terminal 4: `npm run ui`, rồi mở `http://127.0.0.1:5173/frontend/` và bấm **Kết nối ví**. Trang hiện vai trò của tài khoản.
2. **Ký thông điệp**: MetaMask hiện cửa sổ ký; trang khôi phục ra đúng địa chỉ. Nói: "Chữ ký số ECDSA không phải mã hóa; hợp đồng biết `msg.sender` nhờ khôi phục địa chỉ từ chữ ký."
3. Chọn tài khoản **mỏ (#3)** → **Ghi ca** → xác nhận trong MetaMask. Ghi lại đúng ca đó: trang báo `ShiftAlreadyRecorded`.
4. Chọn **cán bộ 1 (#0)** → **Đề xuất**. Đổi sang **cán bộ 2 (#1)** → **Phê duyệt**: trang báo "ĐÃ THỰC THI".

Nếu đã khởi động lại nút mà MetaMask báo lỗi nonce: MetaMask → Cài đặt → Nâng cao → *Xóa dữ liệu tab hoạt động*.

## 2. Phương án dự phòng

| Sự cố | Xử lý |
|---|---|
| Cổng 8545 đang bận | Có một nút cũ chưa tắt: `lsof -i :8545` rồi `kill <PID>` |
| `deploy:local` báo đã có bản triển khai | `npm run demo:reset` rồi triển khai lại (nút cũng phải là nút mới bật) |
| Monitor báo không tìm thấy hợp đồng | Chưa triển khai, hoặc đã reset nhưng quên triển khai lại |
| Máy hỏng hoặc không chạy được | Mở `ket_qua_chay.txt`: đầu ra thật của toàn bộ các bước trên |

## 3. Giảng viên yêu cầu sửa mã tại chỗ – luyện trước

Quy trình chung: sửa hợp đồng → chạy `npx hardhat test` → xem kiểm thử nào đỏ → sửa kiểm thử theo yêu cầu mới → chạy lại cho xanh.

| Yêu cầu có thể gặp | Sửa ở đâu | Kiểm thử bị ảnh hưởng |
|---|---|---|
| Đổi ngưỡng cảnh báo từ 90% thành 80% | `WARNING_PERCENT = 80` trong `MiningQuota.sol` | Đã chạy thử: 2 kiểm thử đỏ – "phát QuotaWarning đúng một lần…" (ghi 899 tấn đã có cảnh báo) và "lũy kế về 0 khi sang năm…" (cảnh báo ở 850 tấn thay vì 950). Sửa số tấn hoặc số liệu mong đợi trong 2 kiểm thử này |
| Đổi đa chữ ký thành 3/3 | `THRESHOLD = 3` | Các kiểm thử đa chữ ký: cần thêm `approve` của cán bộ thứ 3 |
| Đổi hạn đề xuất từ 3 ngày thành 7 ngày | `PROPOSAL_TTL = 7 days` | "đề xuất quá 3 ngày…": đổi `3 * DAY` thành `7 * DAY` |
| Cho ghi trễ 2 ngày | `MAX_LATE_DAYS = 2` | "chỉ nhận ca của hôm nay hoặc hôm qua…": `today - 2` thành hợp lệ, `today - 3` bị từ chối |
| Thêm sự kiện hoặc lỗi mới | Khai báo `event` / `error`, rồi `emit` / `revert` trong hàm | Viết thêm một kiểm thử với `.to.emit(...)` hoặc `.revertedWithCustomError(...)` |

## 4. Câu hỏi vấn đáp thường gặp

| Câu hỏi | Trả lời ngắn |
|---|---|
| Vì sao không dùng blockchain mà vẫn làm nguyên mẫu? | Đề cho phép kết luận "không nên dùng" nhưng yêu cầu vẫn xây nguyên mẫu để so sánh. Ma trận (Bảng B.4) cho CSDL 4,05, chuỗi liên kết 3,60; chuỗi liên kết chỉ thắng (4,10) khi có hạ tầng dùng chung làm giảm chi phí và vận hành. Nguyên mẫu chứng minh quy tắc chạy đúng và cho số liệu chi phí thật. |
| Nếu chấm CSDL 2 điểm ở "áp dụng quy tắc tức thời" thì sao? | Đó là đếm trùng: điểm yếu "bên vận hành bỏ qua được quy tắc" đã nằm ở K1. Nếu đếm trùng thì chuỗi liên kết thắng 3,60 so với 3,45, nên kết luận rất nhạy với cách định nghĩa tiêu chí (B.3). |
| Blockchain có làm số liệu đúng hơn không? | Không. Nó chỉ làm số liệu **không sửa được sau khi ghi**. Mỏ khai thiếu thì chuỗi lưu trung thực con số sai (bài toán oracle). Cần cân điện tử ký số tại nguồn. |
| Sang năm mới lũy kế về 0 bằng cách nào? | Lũy kế lưu theo khóa `(mỏ, năm)`, với năm tính từ **ngày của ca** (`yearOfDay`), nên năm mới tự là một ô mới bằng 0 và không cần giao dịch reset. |
| Đa chữ ký 2/3 hoạt động thế nào? | Người đề xuất = phê duyệt 1. Cán bộ thứ 2 gọi `approve` thì hợp đồng thực thi ngay. `hasApproved` chặn phê duyệt lặp; đề xuất hết hạn sau 3 ngày. |
| Lộ khóa một cán bộ thì sao? | Một khóa không đủ 2/3 để đổi hạn mức (#17) hay đổi khóa mỏ (#19). Hai cán bộ còn lại thay khóa đó; `officerEpoch` tăng làm mọi đề xuất cũ vô hiệu (#18). |
| Có lỗi tái nhập không? | Không: hợp đồng không gọi ra hợp đồng ngoài, không giữ ETH, và theo thứ tự kiểm tra → cập nhật → sự kiện. |
| Lưu gì trên chuỗi? Có dữ liệu cá nhân không? | Chỉ mã mỏ, hạn mức, lũy kế, `docHash`. Biên bản và tên người nằm ngoài chuỗi, xóa được theo Luật Bảo vệ dữ liệu cá nhân 2025 (Bảng B.7). |
| Chữ ký số có phải là mã hóa không? | Không. ECDSA ký bằng khóa riêng, xác minh bằng cách khôi phục địa chỉ; dữ liệu giao dịch vẫn công khai với các thành viên. |
| Vì sao chọn QBFT? 2 nút gian lận thì sao? | Tập validator biết trước, hoàn tất tức thì. Với 4 validator, giao thức chịu được 1 nút gian lận ($n \ge 3f+1$). Hai nút gian lận đã phá được cả tính an toàn: hai quorum 3 nút giao nhau đúng 2 nút, nên 2 nút có thể ký cho hai khối mâu thuẫn (G14). |
| Giới hạn của bài? | Chỉ chạy trên 1 nút Hardhat; trọng số là chủ quan; chưa có hàm sửa bản ghi, tạm dừng mỏ, ghi bù khi mạng dừng quá 1 ngày. |
