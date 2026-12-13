# Tiểu luận – Đề 7: Theo dõi sản lượng khai thác theo hạn mức của giấy phép

[![contracts-ci](https://github.com/CongThuan02/mining-quota-contracts/actions/workflows/test.yml/badge.svg)](https://github.com/CongThuan02/mining-quota-contracts/actions/workflows/test.yml)

Học phần Blockchain và ứng dụng (8080806) – Học viên: **Hoàng Công Thuận** (2528105014).
Dự án Hardhat 3 (Solidity 0.8.28, Mocha + ethers v6), sửa từ mã nguồn mẫu của bài giảng.
**Toàn bộ dữ liệu là dữ liệu giả**; chỉ chạy trên mạng mô phỏng và nút cục bộ của Hardhat.

## 1. Cấu trúc

| Tệp | Nội dung |
| --- | --- |
| `contracts/MiningQuota.sol` | Hợp đồng chính: hạn mức năm theo mỏ, ghi sản lượng theo ca, từ chối khi vượt hạn mức, cảnh báo 90%, lũy kế theo năm, đa chữ ký 2/3 |
| `contracts/DayCalendar.sol` | Thư viện quy đổi thời gian khối → ngày/năm theo giờ Việt Nam (UTC+7) |
| `contracts/WeeklyMerkleAnchor.sol` | Phương án so sánh (Phần C3): neo gốc Merkle theo tuần, không chặn được vượt hạn mức tức thời |
| `test/MiningQuota.ts` | 22 kiểm thử (Mocha + ethers) |
| `ignition/modules/MiningQuota.ts` | Mô-đun Ignition: triển khai + đăng ký 1 mỏ mẫu |
| `scripts/monitor.mjs` | Giám sát sự kiện (ethers v6): đọc lịch sử, lắng nghe sự kiện mới, in **cảnh báo 90%** |
| `scripts/simulate.ts` | Tạo dữ liệu giả trên nút cục bộ (ghi ca, vượt hạn mức, điều chỉnh 2/3) |
| `scripts/gas-compare.ts` | Đo gas, so sánh 3 phương án (theo ca / theo ngày / Merkle theo tuần), quy đổi VND |
| `scripts/merkle.ts` | Dựng cây Merkle cho bản ghi ca (dùng chung cho kiểm thử và so sánh gas) |
| `scripts/part-a-demo.ts` | Ví dụ chạy được cho Phần A: băm biên bản ca, gốc Merkle ngày/tuần (đối chiếu với hợp đồng), ECDSA và địa chỉ, ngưỡng QBFT – `npx hardhat run scripts/part-a-demo.ts` |
| `scripts/grant-roles.ts` | Chỉ cho nút cục bộ: cấp ETH thử và vai trò (mỏ, cán bộ) cho tài khoản MetaMask để test giao diện |
| `scripts/decision-matrix.mjs` | Ma trận quyết định có trọng số và phân tích độ nhạy cho Phần B – `node scripts/decision-matrix.mjs` |
| `frontend/index.html` | DApp tối giản (ethers v6 + MetaMask): ký thử thông điệp, ghi ca, đề xuất/phê duyệt 2/3, tra cứu hạn mức và lũy kế |
| `.github/workflows/test.yml` | CI: `npm ci`, `npx hardhat test --gas-stats`, so sánh gas |
| `ket_qua_chay.txt` | Đầu ra thực tế: kiểm thử, bảng gas, triển khai, mô phỏng, giám sát |

## 2. Thiết kế hợp đồng `MiningQuota`

**Vai trò**

| Vai trò | Ai | Quyền |
| --- | --- | --- |
| Cán bộ quản lý | 3 địa chỉ cố định khi triển khai | `registerMine` (cấp hạn mức ban đầu theo giấy phép); đề xuất/phê duyệt (2/3) để điều chỉnh hạn mức, đổi địa chỉ vận hành của mỏ, thay cán bộ |
| Mỏ | 1 địa chỉ vận hành/mỏ | `recordShift` – chỉ ghi cho mỏ của mình |
| Kiểm toán | bất kỳ ai | chỉ đọc: `getMine`, `producedIn`, `verifyShiftDocument`, `getProposal`, sự kiện |

Một địa chỉ không thể vừa là cán bộ vừa là mỏ (`AddressInUse`) – tách biệt nhiệm vụ.

**Dữ liệu trên chuỗi / ngoài chuỗi**

- Trên chuỗi: mã mỏ (`keccak256` của mã giả, ví dụ `MO-THAN-01`), địa chỉ vận hành, hạn mức năm, lũy kế theo năm, mã băm giấy phép và mã băm biên bản từng ca, đề xuất/phê duyệt.
- Ngoài chuỗi: giấy phép gốc, phiếu cân, biên bản ca, họ tên cán bộ/người lao động. Hợp đồng **không lưu dữ liệu cá nhân**.

**Yêu cầu riêng của đề → cách đáp ứng → kiểm thử**

| Yêu cầu | Cài đặt | Kiểm thử |
| --- | --- | --- |
| Hạn mức năm; ghi theo ca; từ chối khi vượt | `recordShift(day, shift, amount, docHash)`: ca 1..3, mỗi ca ghi 1 lần; `QuotaExceeded` nếu lũy kế + ca > hạn mức | "vượt giới hạn…", "trùng dữ liệu…", "dữ liệu đầu vào sai…" |
| Điều chỉnh hạn mức cần 2/3 cán bộ (tự viết) | `proposeQuotaChange` (người đề xuất = phê duyệt 1) → `approve` của cán bộ thứ 2 thực thi ngay; mỗi cán bộ duyệt 1 lần; đề xuất hết hạn sau 3 ngày | "một cán bộ đề xuất chưa đổi…", "sai quyền / sai trạng thái…", "đề xuất quá 3 ngày…" |
| Cảnh báo khi lũy kế ≥ 90% | Sự kiện `QuotaWarning`, phát 1 lần/mỏ/năm; hạ hạn mức làm lũy kế ≥ 90% thì cảnh báo ngay khi thực thi; nâng hạn mức làm lũy kế < 90% thì mở lại cảnh báo | "phát QuotaWarning đúng một lần…", "hạ hạn mức làm lũy kế chạm 90%…", "không hạ hạn mức dưới…" |
| Sang năm mới lũy kế về 0 | Lũy kế lưu theo `(mỏ, năm)`; năm lấy theo **ngày của ca** (giờ VN), nên ca 3 ngày 31/12 ghi lúc 0h30 ngày 1/1 vẫn tính cho năm cũ | "lũy kế về 0 khi sang năm…", "yearOfDay đúng tại các mốc biên…" |

**Quy tắc phụ**: chỉ nhận ca của hôm nay hoặc hôm qua (`MAX_LATE_DAYS = 1`) để mỏ không khai lùi ngày; không hạ hạn mức dưới lũy kế đã ghi (`QuotaBelowProduced`); đổi địa chỉ vận hành của mỏ cũng cần 2/3 (`proposeOperatorChange`), để một cán bộ bị lộ khóa không chiếm được quyền ghi của mỏ; lúc thực thi kiểm tra lại địa chỉ mới chưa bị dùng (`AddressInUse`); thay cán bộ làm vô hiệu mọi đề xuất đang mở (`officerEpoch` → `ProposalStale`), để phê duyệt của khóa đã lộ không còn được tính.

**Lỗi tùy biến**: `NotOfficer`, `NotMineOperator`, `InvalidOfficers`, `InvalidAddress`, `AddressInUse`, `InvalidMineId`, `MineExists`, `MineNotFound`, `InvalidQuota`, `ZeroAmount`, `ZeroDocHash`, `InvalidShift`, `InvalidShiftDay`, `ShiftAlreadyRecorded`, `QuotaExceeded`, `QuotaBelowProduced`, `ProposalNotFound`, `ProposalClosed`, `ProposalExpired`, `ProposalStale`, `AlreadyApproved`.

## 3. Cách chạy

Yêu cầu Node.js ≥ 22.13.

```bash
npm ci                                   # cài đúng phiên bản trong package-lock.json
npx hardhat test                         # 22 kiểm thử
npx hardhat test --gas-stats             # kiểm thử + bảng gas từng hàm
npx hardhat run scripts/gas-compare.ts   # so sánh 3 phương án; đổi giả định: GAS_PRICE_GWEI=2 ETH_VND=95000000 MINES=50
```

Triển khai lên nút cục bộ và giám sát (mỗi lệnh một cửa sổ dòng lệnh, chạy theo thứ tự):

```bash
npx hardhat node                                                                    # cửa sổ 1: nút cục bộ chainId 31337
npx hardhat ignition deploy ignition/modules/MiningQuota.ts --network localhost      # cửa sổ 2: triển khai + đăng ký mỏ MO-THAN-01 (100.000 tấn/năm)
node scripts/monitor.mjs                                                            # cửa sổ 3: giám sát (tự đọc địa chỉ từ ignition/deployments)
npx hardhat run scripts/simulate.ts --network localhost                             # cửa sổ 2: tạo dữ liệu giả -> cửa sổ 3 in cảnh báo 90%
ONCE=1 node scripts/monitor.mjs                                                     # chỉ đọc lịch sử rồi thoát
```

`simulate.ts` dùng cho nút mới khởi động (chạy lại lần 2 sẽ báo `ShiftAlreadyRecorded`). Khi khởi động lại `npx hardhat node`, chạy `npm run demo:reset` (xóa `ignition/deployments/chain-31337/`) trước khi triển khai lại.

### Giao diện và ký thử bằng MetaMask

1. Bật nút và triển khai như trên (`npm run node`, `npm run deploy:local`), rồi chạy `npm run ui` và mở `http://127.0.0.1:5173/frontend/`. Trang tải ethers v6 từ CDN nên cần Internet.
2. Trong MetaMask → *Thêm mạng thủ công*: tên `Hardhat Local`, RPC `http://127.0.0.1:8545`, Chain ID `31337`, ký hiệu `ETH`.
3. *Nhập tài khoản* bằng khóa riêng **thử nghiệm** in ra ở cửa sổ `npx hardhat node`: Account #0 và #1 (cán bộ 1, 2), Account #3 (mỏ MO-THAN-01). Các khóa này công khai cho mọi người dùng Hardhat, **chỉ dùng trên mạng cục bộ**; tuyệt đối không nạp tài sản thật.
4. Bấm **Kết nối ví**. Trang hiện vai trò của tài khoản đang chọn trong MetaMask.
5. Thử theo thứ tự:
   - **Ký thông điệp** (không tốn phí): MetaMask hỏi ký, trang khôi phục địa chỉ từ chữ ký và báo khớp.
   - **Ghi ca** bằng tài khoản mỏ: MetaMask hỏi xác nhận giao dịch. Ghi vượt hạn mức sẽ thấy `QuotaExceeded`; ghi lại cùng ca sẽ thấy `ShiftAlreadyRecorded`.
   - **Đề xuất** bằng cán bộ 1, sau đó đổi tài khoản trong MetaMask sang cán bộ 2 rồi **Phê duyệt**: hạn mức đổi khi đủ 2/3.
   - **Không muốn nhập khóa?** Dùng tài khoản MetaMask sẵn có: `MINE=0x<tài khoản mỏ> OFFICERS=0x<cán bộ A>,0x<cán bộ B> npx hardhat run scripts/grant-roles.ts --network localhost` – script nạp 100 ETH thử, đăng ký mỏ MO-DA-02 cho tài khoản mỏ và thay cán bộ 3, 2 bằng hai tài khoản kia qua chính cơ chế 2/3 (chỉ trên nút cục bộ; sau đó `simulate.ts` không còn dùng được cán bộ 2 của nút).
6. Nếu khởi động lại nút mà MetaMask báo lỗi *nonce*: vào MetaMask → Cài đặt → Nâng cao → **Xóa dữ liệu tab hoạt động** (Clear activity tab data).

Trang không chứa khóa riêng: mọi chữ ký do MetaMask tạo sau khi người dùng bấm xác nhận.

Các tài khoản của `npx hardhat node` là **khóa công khai đã biết, chỉ dùng cho mạng cục bộ**. Dự án không chứa khóa riêng, cụm từ khôi phục hay API key.

## 4. Kết quả chạy

Đầu ra đầy đủ trong `ket_qua_chay.txt`. Tóm tắt:

- `npx hardhat test`: **22 passing**. Trong đó có 15 kiểm thử chứa kịch bản lỗi: sai quyền, sai trạng thái, trùng dữ liệu, vượt giới hạn, đầu vào sai, hết hạn, đề xuất vô hiệu, địa chỉ đã dùng.
- CI trên GitHub Actions chạy đúng các lệnh trên ở mỗi lần push: [mining-quota-contracts/actions](https://github.com/CongThuan02/mining-quota-contracts/actions/workflows/test.yml).
- Triển khai Ignition lên `localhost`: `MiningQuotaModule#MiningQuota` tại `0x5FbDB2315678afecb367f032d93F642f64180aa3`.
- Giám sát: in `⚠ CẢNH BÁO 90%` khi lũy kế đạt 91.000/100.000 tấn, và một lần nữa ở 101.000/110.000 tấn sau khi hạn mức được 2/3 cán bộ nâng lên.

Gas từng hàm (`scripts/gas-compare.ts`, giả định 1 gwei, 1 ETH = 90.000.000 VND):

| Hàm | Gas |
| --- | ---: |
| Triển khai `MiningQuota` | 3.431.265 |
| `registerMine` | 143.083 |
| `recordShift` – ca đầu tiên của năm | 83.154 |
| `recordShift` – ca tiếp theo | 66.054 |
| `proposeQuotaChange` (đề xuất + phê duyệt 1/3) | 152.109 |
| `approve` (phê duyệt 2/3 + thực thi) | 81.230 |
| `anchorWeek` (phương án Merkle tuần) | 102.748 |

So sánh 3 phương án (2 tuần mô phỏng trong cùng một năm, 120 tấn/ca; quy mô 50 mỏ; chi phí năm = tuần đầu năm + 51 × tuần thường, vì lần ghi đầu năm chỉ phát sinh một lần):

| Phương án | Giao dịch/tuần/mỏ | Gas tuần đầu năm | Gas tuần thường | Chi phí/năm, 50 mỏ (VND) | Chặn vượt hạn mức tức thời |
| --- | ---: | ---: | ---: | ---: | --- |
| A. Ghi theo ca (3 ca/ngày) | 21 | 1.404.234 | 1.387.122 | 324.663.552 | Có – từ chối ngay ca làm vượt |
| B. Ghi theo ngày | 7 | 479.562 | 462.450 | 108.290.304 | Chậm tới 1 ngày |
| C. Gốc Merkle theo tuần | 1 | 102.748 | 85.648 | 20.118.582 | Không – chỉ phát hiện sau, tới 7 ngày |

Giá gas và tỷ giá là **giả định**. Trên chuỗi liên kết (PoA/QBFT) do các cơ quan tự vận hành thì phí giao dịch thực tế có thể bằng 0; khi đó chi phí chính là hạ tầng nút. Con số trên dùng để so sánh tương đối giữa các phương án.

## 5. Bảng các phần đã sửa so với mã mẫu

| Tệp | Nội dung sửa | Lý do |
| --- | --- | --- |
| `contracts/MiningQuota.sol` | **Mới**. Phát triển từ `LotRegistry.sol` (phân quyền, sự kiện, lỗi tùy biến, chỉ lưu mã băm) và `Ballot.sol` (danh sách người có quyền, chống bỏ phiếu 2 lần → mỗi cán bộ phê duyệt 1 lần) | Đáp ứng 4 yêu cầu riêng của Đề 7 |
| `contracts/DayCalendar.sol` | **Mới**. Quy đổi timestamp → ngày/năm theo UTC+7 | Lũy kế theo năm, xác định đúng năm của ca |
| `contracts/WeeklyMerkleAnchor.sol` | **Mới**. Neo gốc Merkle theo tuần, dùng OpenZeppelin `MerkleProof` | Phương án so sánh chi phí của Phần C3 |
| `contracts/LotRegistry.sol`, `Ballot.sol`, `Bank.sol`, `Message.sol`, `MyToken.sol` | **Xóa** | Không dùng trong đề; logic cần thiết đã đưa vào `MiningQuota` |
| `test/MiningQuota.ts` | **Mới**: 22 kiểm thử | Yêu cầu ≥ 10 kiểm thử, ≥ 4 kịch bản lỗi; có kiểm thử chứng minh biện pháp ở lớp hợp đồng (đa chữ ký, thay khóa cán bộ, đổi khóa mỏ bằng 2/3) |
| `test/LotRegistry.ts`, `Ballot.ts`, `Bank.ts`, `MyToken.ts` | **Xóa** | Kiểm thử của hợp đồng đã xóa; không được tính điểm |
| `ignition/modules/MiningQuota.ts` | **Mới**: triển khai với 3 cán bộ (tài khoản 0–2) và đăng ký mỏ mẫu (tài khoản 3) | Triển khai bằng Ignition lên nút cục bộ |
| `ignition/modules/LotRegistry.ts`, `MyToken.ts` | **Xóa** | Hợp đồng không còn |
| `scripts/monitor.mjs` | **Viết lại**: theo dõi mọi sự kiện của `MiningQuota`, in `⚠ CẢNH BÁO 90%`, in đề xuất/phê duyệt; tự đọc địa chỉ từ Ignition; chế độ `ONCE=1` | Yêu cầu "sửa monitor.mjs để in cảnh báo 90%" |
| `scripts/simulate.ts`, `scripts/gas-compare.ts`, `scripts/merkle.ts`, `scripts/part-a-demo.ts`, `scripts/decision-matrix.mjs`, `scripts/grant-roles.ts` | **Mới** | Tạo dữ liệu giả để giám sát; đo và so sánh gas (C3); dựng cây Merkle; ví dụ chạy được cho Phần A; ma trận và độ nhạy cho Phần B |
| `.github/workflows/test.yml` | Thêm `--gas-stats`, chạy `gas-compare.ts`, cache npm; dùng `actions/checkout@v7`, `actions/setup-node@v7` (Node 24 cho runner) | CI cho hợp đồng mới |
| `package.json` | Thay script `deploy:lot`/`deploy:token` bằng `test:gas`, `gas:compare`, `node`, `deploy:local`, `simulate:local`, `monitor`, `ui`, `demo:reset` | Phù hợp các tệp mới; giữ nguyên phụ thuộc (OpenZeppelin vẫn dùng cho `MerkleProof`) |
| `frontend/index.html` | Viết lại: kết nối MetaMask, ký thử thông điệp, ghi ca, đề xuất/phê duyệt 2/3, tra cứu hạn mức và lũy kế; giải mã lỗi tùy biến | Giao diện cho hợp đồng mới; minh họa ký giao dịch bằng ví |
| `README.md` | Viết lại | Hướng dẫn chạy, kết quả, bảng sửa đổi |
| `ket_qua_chay.txt` | **Mới** | Sản phẩm nộp theo đề |

## 6. Giới hạn của nguyên mẫu

- **Dữ liệu đầu vào (oracle)**: sản lượng do mỏ tự khai. Hợp đồng chặn được khai vượt hạn mức nhưng không phát hiện được khai thiếu. Cần đối chiếu ngoài chuỗi: cân điện tử có ký số, hóa đơn, thuế tài nguyên.
- Đăng ký mỏ và cấp hạn mức ban đầu do 1 cán bộ thực hiện, vì gắn với giấy phép đã ban hành ngoài chuỗi (`licenseHash`). Điều chỉnh hạn mức, đổi khóa mỏ và thay cán bộ mới cần 2/3. Một cán bộ bị lộ khóa vẫn đăng ký được một "mỏ giả" với hạn mức tùy ý; mỏ giả không ảnh hưởng mỏ thật nhưng cần kiểm toán đối chiếu `MineRegistered` với danh sách giấy phép.
- Danh sách cán bộ cố định 3 người; chỉ thay được từng người bằng 2/3. Đổi khóa mỏ cần 2 cán bộ nên chậm hơn khi mỏ báo lộ khóa (tối đa thời gian chờ phê duyệt).
- `WeeklyMerkleAnchor` chỉ dùng để so sánh: tổng tuần do mỏ khai, hợp đồng không chứng minh được tổng này khớp với các lá Merkle.
