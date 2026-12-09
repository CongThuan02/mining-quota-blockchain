# Kịch bản test giao diện MiningQuota bằng MetaMask (Đề 7)

Mục tiêu: kiểm tra bằng tay, qua giao diện `frontend/index.html` và ví MetaMask, đủ 4 vai trò (Mỏ, 2 Cán bộ, Người ngoài) cùng các tình huống đúng và sai của hợp đồng `MiningQuota`. Dữ liệu đều là giả và chạy trên nút Hardhat cục bộ (chainId 31337).

Kết quả mong đợi dưới đây đã được chạy đối chiếu tự động trên chuỗi mô phỏng cùng trình tự. **Phải làm đúng thứ tự TC01 → TC24 trên một chuỗi mới**, vì mỗi bước dựa vào lũy kế của bước trước.

## 1. Chuẩn bị (làm lại mỗi khi bật lại nút)

Chạy trong thư mục `ma_nguon_mau/`:

| Bước | Lệnh / thao tác | Ghi chú |
|---|---|---|
| 1 | `npm run demo:reset` | Xóa bản ghi triển khai cũ |
| 2 | `npm run node` | **Giữ cửa sổ này chạy suốt buổi test** |
| 3 | `npm run deploy:local` (cửa sổ 2) | Hợp đồng ở `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| 4 | `MINE=<ví Mỏ> OFFICERS=<ví Cán bộ A>,<ví Cán bộ B> FUND=<ví Người ngoài> npx hardhat run scripts/grant-roles.ts --network localhost` | Nạp 100 ETH thử cho mỗi ví; tạo mỏ **MO-DA-02** (hạn mức 100.000 t); Cán bộ A → **Cán bộ 3**, Cán bộ B → **Cán bộ 2**; dùng hết đề xuất #0, #1 |
| 5 | `npm run ui` (cửa sổ 3), mở `http://127.0.0.1:5173/frontend/` | |
| 6 | MetaMask → Cài đặt → Nâng cao → **Xóa dữ liệu tab hoạt động** | Tránh lỗi *nonce* sau khi bật lại nút |
| 7 | MetaMask → trang đã kết nối → cho phép cả 4 ví | |
| 8 | (Tùy chọn) `npm run monitor` (cửa sổ 4) | Dùng cho TC24 |

Bảng vai trò:

| Ví MetaMask | Vai trò trong hợp đồng |
|---|---|
| Ví Mỏ (`0xB762…5Ad5`) | Mỏ **MO-DA-02** |
| Ví Cán bộ A | Cán bộ 3 |
| Ví Cán bộ B | Cán bộ 2 |
| Ví Người ngoài | Không có quyền |

Quy ước: "Đổi ví X" = chọn ví X trong MetaMask rồi bấm **Kết nối ví**. Mỗi giao dịch, MetaMask hiện cửa sổ xác nhận, bấm **Xác nhận**. Với các TC mong đợi *bị từ chối*, trang báo lỗi ngay khi ước lượng gas, thường không hiện cửa sổ MetaMask và không tốn phí.

## 2. Các trường hợp test

### A. Kết nối, mạng, chữ ký

| TC | Ví | Thao tác | Kết quả mong đợi | Đạt? |
|---|---|---|---|---|
| TC01 | Bất kỳ | Chuyển MetaMask sang mạng khác (vd. Ethereum Mainnet), bấm **Kết nối ví** | MetaMask hỏi chuyển sang **Hardhat Local**; đồng ý → `chainId: 31337` | |
| TC02 | Lần lượt 4 ví | Đổi ví, xem ô "0. Kết nối ví" | Mỏ: `Mỏ MO-DA-02 (địa chỉ vận hành)`; Cán bộ A: `Cán bộ 3`; Cán bộ B: `Cán bộ 2`; Người ngoài: `Không có quyền ghi (chỉ đọc)` | |
| TC03 | Mỏ | Mục 1, **Ký bằng MetaMask** → Ký | Hiện chữ ký; "Địa chỉ khôi phục từ chữ ký" = địa chỉ ví; `Khớp với tài khoản đang ký ✓` | |
| TC04 | Mỏ | Sửa 1 ký tự thông điệp, ký lại | Chữ ký khác hoàn toàn TC03, vẫn khớp địa chỉ | |
| TC05 | Mỏ | Ký, nhưng bấm **Từ chối** trong MetaMask | `Bạn đã bấm Từ chối trong MetaMask.` | |

### B. Mỏ ghi sản lượng ca (ví Mỏ)

| TC | Ngày | Ca | Tấn | Kết quả mong đợi | Đạt? |
|---|---|---|---|---|---|
| TC06 | hôm nay | 1 | 60000 | `Lũy kế năm 2026: 60000 tấn`, không có cảnh báo | |
| TC07 | hôm nay | 2 | 30000 | `Lũy kế năm 2026: 90000 tấn` **và** `⚠ CẢNH BÁO 90%: 90000/100000 tấn` (đúng ngưỡng 90%) | |
| TC08 | hôm nay | 3 | 10001 | `Hợp đồng từ chối: QuotaExceeded(…, 2026, 90000, 10001, 100000)`; lũy kế giữ nguyên 90000 | |
| TC09 | hôm nay | 1 | 1000 | `ShiftAlreadyRecorded(…, <ngày>, 1)` – không ghi trùng ca | |
| TC10 | **hôm qua** | 3 | 10000 | Ghi được (cho phép trễ 1 ngày); `Lũy kế năm 2026: 100000 tấn`; **không** cảnh báo lần hai | |
| TC11 | hôm nay | 3 | 0 | `ZeroAmount()` | |
| TC12 | – | – | – | Mục 4, **Tra cứu** `MO-DA-02` → `Hạn mức: 100000`, `Lũy kế: 100000 tấn (100.0%)`, `⚠ Đã vượt ngưỡng cảnh báo 90%` | |

### C. Điều chỉnh hạn mức đa chữ ký 2/3 (mục 3)

| TC | Ví | Thao tác | Kết quả mong đợi | Đạt? |
|---|---|---|---|---|
| TC13 | Cán bộ A | Mã mỏ `MO-DA-02`, hạn mức mới `120000`, **Đề xuất** | `Đã tạo đề xuất #2 (1/2 phê duyệt)`; ô Số đề xuất tự thành 2 | |
| TC14 | Cán bộ A | **Phê duyệt** #2 | `AlreadyApproved(2, <ví Cán bộ A>)` – một người không tự đủ 2/3 | |
| TC15 | Cán bộ B | **Phê duyệt** #2 | `Đề xuất #2: 2/2 phê duyệt – ĐÃ THỰC THI, hạn mức mới 120000 tấn` | |
| TC16 | Cán bộ B | **Phê duyệt** #2 lần nữa | `ProposalClosed(2)` | |
| TC17 | Bất kỳ | **Tra cứu** `MO-DA-02` | `Hạn mức: 120000`, `Lũy kế: 100000 tấn (83.3%)`, `Chưa tới ngưỡng cảnh báo 90%` (cờ cảnh báo được đặt lại) | |
| TC18 | Cán bộ A | Hạn mức mới `50000` → **Đề xuất** | `Đã tạo đề xuất #3 (1/2 phê duyệt)` | |
| TC19 | Cán bộ B | **Phê duyệt** #3 | `QuotaBelowProduced(50000, 100000)` – không hạ hạn mức xuống dưới lượng đã khai thác | |
| TC20 | Cán bộ B | Số đề xuất `99` → **Phê duyệt** | `ProposalNotFound(99)` | |
| TC21 | Cán bộ A | Mã mỏ `MO-XYZ`, **Đề xuất** | `MineNotFound(0xf94dab0e…)` | |

### D. Phân quyền

| TC | Ví | Thao tác | Kết quả mong đợi | Đạt? |
|---|---|---|---|---|
| TC22a | Người ngoài | Ghi ca: hôm nay, ca 3, 1000 | `NotMineOperator()` | |
| TC22b | Người ngoài | Đề xuất `MO-DA-02` → 120000 | `NotOfficer()` | |
| TC22c | Mỏ | Đề xuất `MO-DA-02` → 200000 (mỏ tự nâng hạn mức) | `NotOfficer()` | |
| TC22d | Cán bộ A | Ghi ca: hôm nay, ca 3, 1000 (cán bộ ghi thay mỏ) | `NotMineOperator()` | |

### E. Sau khi nâng hạn mức

| TC | Ví | Thao tác | Kết quả mong đợi | Đạt? |
|---|---|---|---|---|
| TC23 | Mỏ | Ghi ca: hôm nay, ca 3, 10000 (ca bị từ chối ở TC08 giờ ghi được) | `Lũy kế năm 2026: 110000 tấn` và `⚠ CẢNH BÁO 90%: 110000/120000 tấn` | |
| TC24 | – | Xem cửa sổ `npm run monitor` | Có sự kiện ghi ca của TC06, TC07, TC10, TC23; cảnh báo của TC07, TC23; đổi hạn mức của TC15. Không có sự kiện nào của các TC bị từ chối | |

## 3. Ghi kết quả

| Tổng số TC | Đạt | Không đạt | Ghi chú |
|---|---|---|---|
| 27 | | | |

Ghi chú khi có lỗi lạ:

- `could not decode result data` hoặc "không có hợp đồng ở địa chỉ…": nút đã bị bật lại mà chưa triển khai lại. Làm lại mục 1.
- Lỗi *nonce*: làm lại bước 6 của mục 1.
- Trang vẫn hiện vai trò cũ sau khi đổi ví: ví mới chưa được cho phép kết nối với trang (bước 7), hoặc chưa bấm **Kết nối ví**.
