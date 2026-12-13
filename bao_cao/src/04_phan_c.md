# PHẦN C. XÂY DỰNG VÀ VẬN HÀNH NGUYÊN MẪU (CLO3, CLO4)

Nguyên mẫu được sửa từ mã nguồn mẫu Hardhat 3 của bài giảng [1], [31] theo hướng dẫn của phiếu giao đề. Năm hợp đồng mẫu (`LotRegistry`, `Ballot`, `Bank`, `Message`, `MyToken`) cùng kiểm thử và mô-đun của chúng đã bị xóa. Logic cần thiết được đưa vào hợp đồng mới: phân quyền, sự kiện và lỗi tùy biến lấy từ `LotRegistry`; danh sách người có quyền và chống bỏ phiếu lặp lấy từ `Ballot`. Bảng các phần đã sửa so với mã mẫu nằm trong `README.md` của dự án.

| Tệp | Nội dung | Số dòng |
|--------------------------------------|----------------------------------------------------|----------:|
| `contracts/MiningQuota.sol` | Hợp đồng chính | 335 |
| `contracts/DayCalendar.sol` | Thư viện quy đổi thời gian → ngày/năm theo giờ Việt Nam | 23 |
| `contracts/WeeklyMerkleAnchor.sol` | Phương án so sánh: neo gốc Merkle theo tuần | 94 |
| `test/MiningQuota.ts` | 22 kiểm thử Mocha + ethers v6 | 324 |
| `ignition/modules/MiningQuota.ts` | Triển khai và đăng ký mỏ mẫu | 22 |
| `scripts/monitor.mjs`, `simulate.ts`, `gas-compare.ts`, `merkle.ts`, `part-a-demo.ts`, `decision-matrix.mjs` | Giám sát, tạo dữ liệu giả, đo gas, Merkle, ví dụ Phần A, ma trận Phần B | 495 |
| `.github/workflows/test.yml`, `frontend/index.html` | CI; giao diện tra cứu | – |

Table: Bảng C.1. Cấu trúc mã nguồn

## C1. Hợp đồng và kiểm thử (CLO3)

### C1.1. Thiết kế hợp đồng `MiningQuota`

Hợp đồng viết bằng Solidity `^0.8.24`, biên dịch bằng solc 0.8.28 [33]. Kích thước bytecode là 14.977 byte, dưới giới hạn 24.576 byte của EIP-170 [44].

**Vai trò (3 vai trò):**

- **Cán bộ quản lý**: 3 địa chỉ cố định khi triển khai.
- **Mỏ**: mỗi mỏ có một địa chỉ vận hành.
- **Kiểm toán**: chỉ đọc.

Một địa chỉ không thể vừa là cán bộ vừa là mỏ (lỗi `AddressInUse`), để tách biệt nhiệm vụ.

**Trạng thái lưu trên chuỗi:**

- `Mine {operator, annualQuota, exists, licenseHash}`: thông tin mỏ.
- `YearStat {produced, warned}` theo cặp `(mỏ, năm)`: lũy kế năm và cờ đã cảnh báo.
- `_shiftDocs[mỏ][ngày·4+ca]`: `docHash` của từng ca.
- `Proposal {kind, approvals, executed, epoch, deadline, …}`: đề xuất đa chữ ký.

Đơn vị sản lượng là tấn, kiểu `uint64`.

**Giao diện hợp đồng:**

- 6 hàm ghi: `registerMine`, `recordShift`, `proposeQuotaChange`, `proposeOperatorChange`, `proposeOfficerReplacement`, `approve`.
- 8 sự kiện, gồm `ShiftRecorded`, `QuotaWarning`, `ProposalCreated`, `ProposalApproved`, `QuotaChanged`, `MineOperatorChanged`, `OfficerReplaced`.
- 21 lỗi tùy biến, ví dụ `QuotaExceeded`, `ShiftAlreadyRecorded`, `AlreadyApproved`, `ProposalStale`.

**Hàm ghi sản lượng theo ca** là trung tâm của yêu cầu 1, 3 và 4:

```solidity
function recordShift(uint32 day, uint8 shift, uint64 amount, bytes32 docHash) external {
    bytes32 mineId = mineOf[msg.sender];
    if (mineId == bytes32(0)) revert NotMineOperator();
    if (shift == 0 || shift > SHIFTS_PER_DAY) revert InvalidShift(shift);
    if (amount == 0) revert ZeroAmount();
    if (docHash == bytes32(0)) revert ZeroDocHash();
    uint32 today = currentDay();
    if (day > today || today - day > MAX_LATE_DAYS) revert InvalidShiftDay(day, today);
    uint256 key = _shiftKey(day, shift);
    if (_shiftDocs[mineId][key] != bytes32(0))
        revert ShiftAlreadyRecorded(mineId, day, shift);
    Mine storage m = _mines[mineId];
    uint16 year = yearOfDay(day);    // năm theo ngày của ca -> năm mới lũy kế về 0
    YearStat storage ys = _yearStats[mineId][year];
    uint64 produced = ys.produced + amount;
    if (produced > m.annualQuota)
        revert QuotaExceeded(mineId, year, ys.produced, amount, m.annualQuota);
    ys.produced = produced;
    _shiftDocs[mineId][key] = docHash;
    emit ShiftRecorded(mineId, year, day, shift, amount, produced, docHash);
    if (!ys.warned && _reachedWarning(produced, m.annualQuota)) { // produced*100>=quota*90
        ys.warned = true;
        emit QuotaWarning(mineId, year, produced, m.annualQuota);
    }
}
```

Hàm được viết theo thứ tự **kiểm tra → cập nhật trạng thái → phát sự kiện**, và không gọi ra hợp đồng ngoài, nên không có bề mặt tấn công tái nhập. Ba quyết định thiết kế cần giải thích:

- **Ngày tính theo giờ Việt Nam**: `day = (timestamp + 7h)/86400`. Thư viện `DayCalendar` đổi ngày ra năm dương lịch bằng thuật toán *civil_from_days*, có kiểm thử ở các mốc năm nhuận và năm 2100.
- **Năm lấy theo ngày của ca**, không theo thời điểm gửi giao dịch. Nhờ vậy ca 3 ngày 31/12 kết thúc sau nửa đêm vẫn được tính cho năm cũ.
- **Lũy kế lưu theo khóa `(mỏ, năm)`**: năm mới tự bắt đầu từ 0 mà không cần giao dịch "đặt lại", đồng thời giữ nguyên lịch sử các năm trước cho kiểm toán.

![Hình C.1. Luồng ghi một ca: chữ ký ECDSA → msg.sender → kiểm tra → cập nhật → sự kiện](hinh/c2_ghi_ca.png){width=90%}

**Đa chữ ký 2/3 tự viết** (yêu cầu 2). Quy trình như sau:

1. Cán bộ gọi `proposeQuotaChange(mineId, newQuota)`; người đề xuất được tính là phê duyệt thứ nhất.
2. Cán bộ thứ hai gọi `approve(id)`. Khi `approvals >= THRESHOLD (2)`, hợp đồng thực thi ngay trong cùng giao dịch.
3. Mỗi cán bộ chỉ được phê duyệt một lần (`hasApproved[id][officer]`); phê duyệt lặp bị từ chối với `AlreadyApproved`.
4. Đề xuất hết hạn sau 3 ngày.
5. Không cho hạ hạn mức xuống dưới lũy kế đã ghi. Hạn mức mới được so với lũy kế để tính lại cảnh báo: hạ hạn mức làm lũy kế chạm 90% thì phát `QuotaWarning` ngay trong giao dịch phê duyệt; nâng hạn mức làm lũy kế xuống dưới 90% thì cờ cảnh báo được mở lại.

Cùng cơ chế 2/3 được dùng cho hai thao tác nhạy cảm khác. **Đổi địa chỉ vận hành của mỏ** (`proposeOperatorChange`) cần 2/3, vì nếu một cán bộ tự đổi được thì cán bộ bị lộ khóa có thể chiếm quyền ghi sản lượng của mỏ; lúc thực thi, hợp đồng kiểm tra lại địa chỉ mới chưa bị dùng cho mỏ hay cán bộ khác (`AddressInUse`). **Thay cán bộ** khi lộ khóa (`proposeOfficerReplacement`) làm `officerEpoch` tăng lên, và mọi đề xuất đang mở trở thành vô hiệu (Hình C.2). Chỉ riêng việc đăng ký mỏ và cấp hạn mức ban đầu do một cán bộ thực hiện, vì nó sao chép giấy phép đã ban hành ngoài chuỗi (`licenseHash`); kiểm toán đối chiếu sự kiện `MineRegistered` với danh sách giấy phép.

![Hình C.2. Máy trạng thái của một đề xuất đa chữ ký](hinh/c1_de_xuat.png){width=100%}

| Yêu cầu riêng | Cài đặt | Kiểm thử chứng minh |
|----------------------------|----------------------------------------------------|--------------------|
| 1. Hạn mức năm; ghi theo ca; **từ chối** khi vượt | `recordShift`, `QuotaExceeded`; ca 1..3, mỗi ca một lần | #6, #8 |
| 2. Điều chỉnh hạn mức cần **2/3** cán bộ | `proposeQuotaChange` + `approve`, `THRESHOLD = 2`, `hasApproved` | #12–#15, #17 |
| 3. Cảnh báo khi lũy kế ≥ **90%** | Sự kiện `QuotaWarning`, phát một lần mỗi mỏ mỗi năm; tính lại khi đổi hạn mức | #9, #15, #16 |
| 4. Sang năm mới lũy kế về 0 | `YearStat` theo `(mỏ, năm)`, `yearOfDay` | #10, #11 |

Table: Bảng C.2. Ánh xạ yêu cầu riêng của Đề 7

### C1.2. Kiểm thử

Bộ kiểm thử `test/MiningQuota.ts` gồm **22 kiểm thử viết mới** (Mocha + ethers v6 [31], [32]), trong đó **15 kiểm thử có kịch bản lỗi**. Đề yêu cầu tối thiểu 10 kiểm thử và 4 kịch bản lỗi. Các kịch bản lỗi bao gồm sai quyền, sai trạng thái, trùng dữ liệu, vượt giới hạn, đầu vào sai, hết hạn, đề xuất vô hiệu và địa chỉ đã được dùng. Mỗi kiểm thử tự triển khai hợp đồng mới. Các kiểm thử về năm mới và hết hạn dùng `networkHelpers.time` để tua thời gian của mạng mô phỏng.

| # | Kịch bản | Loại | Lỗi được kiểm tra |
|----:|----------------------------------------------------|----------------|----------------------------|
| 1 | Lưu đủ 3 cán bộ; từ chối danh sách có địa chỉ 0 hoặc trùng | Lỗi | `InvalidOfficers` |
| 2 | Chỉ cán bộ đăng ký mỏ; chặn mỏ trùng, mã 0, địa chỉ đã dùng (kể cả cán bộ) | Lỗi | `NotOfficer`, `MineExists`, `InvalidMineId`, `AddressInUse` |
| 3 | Ghi ca hợp lệ; kiểm toán đối chiếu biên bản đúng/sai | Thành công | – |
| 4 | Người ngoài và cán bộ không ghi được sản lượng | Lỗi – sai quyền | `NotMineOperator` |
| 5 | Ca ngoài 1..3, sản lượng 0, thiếu `docHash` | Lỗi – đầu vào | `InvalidShift`, `ZeroAmount`, `ZeroDocHash` |
| 6 | Không ghi một ca hai lần | Lỗi – trùng | `ShiftAlreadyRecorded` |
| 7 | Chỉ nhận ca hôm nay/hôm qua | Lỗi – sai thời điểm | `InvalidShiftDay` |
| 8 | Từ chối ca làm vượt hạn mức, trạng thái giữ nguyên; ghi đúng bằng hạn mức thì được | Lỗi – vượt giới hạn | `QuotaExceeded` |
| 9 | `QuotaWarning` phát đúng một lần tại 900/1000 tấn | Thành công | – |
| 10 | `yearOfDay` đúng ở 1970-01-01, 29/02, 31/12, 01/01, năm 2100 | Thành công | – |
| 11 | Sang năm lũy kế về 0; ca 3 ngày 31/12 ghi lúc 0h30 ngày 1/1 tính cho năm cũ | Thành công | – |
| 12 | Một cán bộ đề xuất chưa đổi hạn mức; cán bộ thứ hai duyệt thì thực thi | Thành công | – |
| 13 | Phê duyệt hai lần, người ngoài, đề xuất đã thực thi, không tồn tại | Lỗi – sai trạng thái | `AlreadyApproved`, `NotOfficer`, `ProposalClosed`, `ProposalNotFound`, `MineNotFound`, `InvalidQuota` |
| 14 | Đề xuất quá 3 ngày | Lỗi – hết hạn | `ProposalExpired` |
| 15 | Không hạ dưới lũy kế; nâng hạn mức thì ghi tiếp được và cảnh báo lại | Lỗi + thành công | `QuotaBelowProduced` |
| 16 | Hạ hạn mức làm lũy kế chạm 90% thì cảnh báo ngay khi phê duyệt | Thành công | – |
| 17 | Kẻ chiếm 1 khóa cán bộ không tự nâng hạn mức được | Lỗi – rủi ro khóa | `QuotaExceeded` |
| 18 | Thay cán bộ lộ khóa; đề xuất đang mở bị vô hiệu | Lỗi – rủi ro khóa | `NotOfficer`, `ProposalStale`, `AddressInUse` |
| 19 | Đổi khóa vận hành của mỏ cần 2/3; một cán bộ không chiếm được quyền ghi | Lỗi – rủi ro khóa | `NotOfficer`, `AddressInUse`, `NotMineOperator` |
| 20 | Đề xuất đổi khóa bị từ chối khi địa chỉ mới đã được dùng lúc thực thi | Lỗi – tranh chấp thứ tự | `AddressInUse` |
| 21 | `WeeklyMerkleAnchor`: neo gốc, chứng minh ca bằng Merkle proof, proof sai bị từ chối | Lỗi + thành công | `NotMineOperator`, `WeekNotFinished`, `WeekAlreadyAnchored` |
| 22 | `WeeklyMerkleAnchor` không chặn được vượt hạn mức, chỉ phát hiện sau | Thành công (minh họa giới hạn) | – |

Table: Bảng C.3. Danh sách kiểm thử

Kết quả: `npx hardhat test` cho **22 passing** (chi tiết ở `ket_qua_chay.txt`).

## C2. Tích hợp công cụ (CLO4)

**Triển khai bằng Hardhat Ignition** [31]. Mô-đun `ignition/modules/MiningQuota.ts` triển khai hợp đồng với 3 cán bộ (tài khoản 0–2 của nút cục bộ), rồi gọi `registerMine` để đăng ký mỏ mẫu `MO-THAN-01` với hạn mức 100.000 tấn/năm (tài khoản 3). Mã mỏ, hạn mức và `licenseHash` là tham số, ghi đè được bằng `--parameters`.

```text
$ npx hardhat node                                   # cửa sổ 1
$ npx hardhat ignition deploy ignition/modules/MiningQuota.ts --network localhost
Batch #1  Executed MiningQuotaModule#MiningQuota
Batch #2  Executed MiningQuotaModule#MiningQuota.registerMine
[ MiningQuotaModule ] successfully deployed 🚀
MiningQuotaModule#MiningQuota - 0x5FbDB2315678afecb367f032d93F642f64180aa3
```

**Giám sát sự kiện bằng ethers v6** [32]. Script `scripts/monitor.mjs` hoạt động như sau:

1. Tự đọc địa chỉ hợp đồng từ `ignition/deployments/chain-31337/`.
2. **Đọc lịch sử** bằng `queryFilter("*")` trong 5.000 khối gần nhất.
3. **Lắng nghe sự kiện mới** bằng một bộ lắng nghe `"*"` kèm hàng đợi để in đúng thứ tự.
4. Áp dụng **quy tắc cảnh báo**: khi gặp `QuotaWarning` thì in `⚠ CẢNH BÁO 90%`. Ngoài ra script in phần trăm hạn mức sau mỗi ca (theo hạn mức tại thời điểm đó), cùng các đề xuất và phê duyệt 2/3.

Script `scripts/simulate.ts` tạo dữ liệu giả: ghi 5 ca, thử ghi một ca vượt hạn mức, rồi để hai cán bộ nâng hạn mức. Dưới đây là **trích đoạn nguyên văn** đầu ra của monitor khi đang lắng nghe (bỏ các khối #3, #4 và #7 cho gọn; đầy đủ ở mục 5 của `ket_qua_chay.txt`):

```text
[mới] #5 MO-THAN-01 ngày 2026-12-12 ca 3: +25000 tấn, lũy kế 2026 = 85000 tấn (85.0% hạn mức)
[mới] #6 MO-THAN-01 ngày 2026-12-13 ca 1: +6000 tấn, lũy kế 2026 = 91000 tấn (91.0% hạn mức)
[mới] #6 ⚠ CẢNH BÁO 90%: mỏ MO-THAN-01 năm 2026 đã khai thác 91000/100000 tấn (91.0%)
[mới] #8 Đề xuất #0: đổi hạn mức mỏ MO-THAN-01 thành 110000 tấn, người đề xuất
       0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 (chờ 2/3 phê duyệt)
[mới] #8 Đề xuất #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 phê duyệt (1/2)
[mới] #9 Đề xuất #0: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 phê duyệt (2/2)
[mới] #9 Hạn mức mỏ MO-THAN-01: 100000 -> 110000 tấn (đề xuất #0)
[mới] #10 MO-THAN-01 ngày 2026-12-13 ca 3: +5000 tấn, lũy kế 2026 = 101000 tấn (91.8% hạn mức)
[mới] #10 ⚠ CẢNH BÁO 90%: mỏ MO-THAN-01 năm 2026 đã khai thác 101000/110000 tấn (91.8%)
```

Giữa khối 7 và khối 8, ca 3 hôm nay (5.000 tấn) bị từ chối với `QuotaExceeded(…, 2026, 96000, 5000, 100000)`. Vì giao dịch bị hủy nên không có khối và không có sự kiện nào cho lần ghi này. Đây chính là hành vi "từ chối khi vượt hạn mức".

**CI (GitHub Actions).** Tệp `.github/workflows/test.yml` chạy `npm ci`, `npx hardhat test --gas-stats` và `npx hardhat run scripts/gas-compare.ts` trên mỗi lần push hoặc pull request, dùng Node 22 và các action `actions/checkout@v7`, `actions/setup-node@v7`. CI không dùng khóa bí mật hay API key. Mã nguồn được đẩy lên kho công khai `github.com/CongThuan02/mining-quota-contracts`. Các lần chạy CI trên GitHub đều thành công, cùng kết quả 22 passing như khi chạy trên máy; lịch sử chạy xem ở mục *Actions* của kho.

**Giao diện và ký giao dịch bằng ví.** `frontend/index.html` kết nối MetaMask qua ethers v6 `BrowserProvider` tới mạng 31337. Trang có 4 chức năng:

- ký thử một thông điệp rồi khôi phục địa chỉ từ chữ ký (minh họa ECDSA ở Phần A.3);
- ghi ca bằng tài khoản mỏ;
- đề xuất rồi phê duyệt 2/3 bằng hai tài khoản cán bộ;
- tra cứu hạn mức và lũy kế.

Mọi chữ ký do MetaMask tạo sau khi người dùng xác nhận, nên trang và mã nguồn **không chứa khóa riêng**. Khi hợp đồng từ chối, trang giải mã lỗi tùy biến, ví dụ `QuotaExceeded`, `ShiftAlreadyRecorded`, `AlreadyApproved`. Hình C.3 là ảnh chụp sau khi chạy thử cả 4 chức năng.

![Hình C.3. Giao diện DApp: ký thông điệp, ghi ca (lỗi ShiftAlreadyRecorded), đa chữ ký 2/3 đã thực thi, tra cứu](hinh/c3_giao_dien.png){width=80%}

**Tái lập.** Toàn bộ các bước trên được hướng dẫn trong `README.md` và Phụ lục 1. Đầu ra thực tế của từng bước lưu trong `ket_qua_chay.txt`.

## C3. Bảo mật và chi phí (CLO4)

### C3.1. Đo gas các hàm chính

Số liệu đo bằng `npx hardhat test --gas-stats` và `scripts/gas-compare.ts` trên mạng mô phỏng (EVM Cancun, solc 0.8.28, **không bật optimizer**). Bật optimizer của solc thường giảm kích thước bytecode và gas triển khai, và giảm một phần gas thực thi; báo cáo chưa đo cấu hình này, nên các con số dưới đây là cận trên cho cùng mã nguồn.

| Hàm | Gas | Ghi chú |
|--------------------------------------|--------------:|------------------------------------------------|
| Triển khai `MiningQuota` | 3.431.265 | Một lần |
| `registerMine` | 143.083 | Mỗi mỏ một lần |
| `recordShift`: ca đầu tiên của năm | 83.154 | Ghi mới ô lũy kế (0 → khác 0) |
| `recordShift`: ca tiếp theo | 66.054 | Khoảng 21.000 gas cơ bản + khoảng 22.100 gas ghi `docHash` mới + cập nhật lũy kế + sự kiện |
| `proposeQuotaChange` (đề xuất + duyệt 1/3) | 152.109 | Tạo bản ghi đề xuất |
| `proposeOperatorChange` (đề xuất đổi khóa mỏ) | 176.948 | Lưu thêm hai địa chỉ trong đề xuất |
| `approve` (duyệt 2/3 + thực thi) | 81.230 | Tối đa 123.424 trong bộ kiểm thử, tùy loại đề xuất được thực thi |
| `anchorWeek` (phương án Merkle tuần) | 102.748 | Tuần đầu năm; các tuần sau 85.648 |

Table: Bảng C.4. Gas các hàm chính

### C3.2. So sánh ba phương án ghi sản lượng

Kịch bản mô phỏng: 2 tuần liên tiếp trong cùng một năm, 3 ca/ngày, 120 tấn/ca. Tuần đầu năm đắt hơn các tuần sau vì phải ghi mới các ô lũy kế (từ 0 lên khác 0); chi phí này chỉ phát sinh một lần mỗi năm, nên **chi phí năm = tuần đầu năm + 51 × tuần thường**. Quy đổi theo giả định **giá gas 1 gwei, 1 ETH = 90.000.000 VND, quy mô 50 mỏ**. Đây là giả định để so sánh tương đối và đổi được bằng biến môi trường; trên chuỗi công khai, giá gas biến động theo cơ chế EIP-1559 [34]. Trên chuỗi liên kết có thể cấu hình phí bằng 0; khi đó chi phí thật là hạ tầng nút (Phần D4).

| Phương án (số giao dịch/tuần/mỏ) | Gas tuần đầu năm | Gas tuần thường | Chi phí/năm, 50 mỏ (VND) | Chặn vượt hạn mức tức thời |
|-----------------------|----------------:|----------------:|-----------------:|----------------------|
| A. Ghi theo ca, 3 ca/ngày (21) – **nguyên mẫu** | 1.404.234 | 1.387.122 | 324.663.552 | **Có**: từ chối ngay ca làm vượt |
| B. Ghi theo ngày (7) | 479.562 | 462.450 | 108.290.304 | Chậm tới 1 ngày |
| C. Gốc Merkle theo tuần (1) | 102.748 | 85.648 | 20.118.582 | **Không**: chỉ phát hiện sau, tới 7 ngày |

Table: Bảng C.5. So sánh chi phí ba phương án (đầu ra `gas-compare.ts`)

**Phân tích.**

- Tính theo năm, A tốn gấp **3,0 lần** B và **16,1 lần** C.
- B dùng cùng hàm `recordShift`, gọi một lần mỗi ngày với tổng sản lượng của 3 ca (script ghi vào ô "ca 1" của ngày), nên không cần hợp đồng riêng. Mỏ vẫn có thể khai thác vượt trong ngày, và chỉ bị chặn khi ghi tổng cuối ngày.
- C rẻ nhất nhưng vi phạm yêu cầu riêng 1 của đề. Kiểm thử #22 cho thấy hợp đồng chỉ phát `QuotaBreachDetected` sau khi sản lượng đã vượt. Tổng tuần trong C là số **mỏ tự khai** khi neo; hợp đồng không chứng minh được tổng này khớp với tổng các lá Merkle (G7). Muốn ràng buộc, kiểm toán phải lấy toàn bộ lá ngoài chuỗi để cộng lại.

Nếu **ghi trực tiếp lên chuỗi**, thì với yêu cầu "từ chối khi vượt hạn mức", **A là phương án duy nhất đáp ứng đúng**. Chênh lệch chi phí chỉ đáng kể nếu chạy trên chuỗi có phí thị trường; trên chuỗi liên kết phí bằng 0, khoản chênh này gần như biến mất. Lưu ý phương án P3 ở Phần B khác phương án C ở đây: trong P3, quy tắc hạn mức do phần mềm CSDL thực thi ngay khi ghi, còn gốc Merkle tuần chỉ dùng làm bằng chứng chống sửa.

Giá 1 gwei là giả định chung cho cả chuỗi công khai lớp 1 và lớp 2. Trên rollup (P4), giá thực thi thường thấp hơn lớp 1, nhưng có thêm phí gửi dữ liệu về lớp 1; từ EIP-4844 [40], phí này tính theo thị trường blob riêng. Báo cáo không đo chi phí trên một rollup cụ thể, nên điểm chi phí của P4 trong ma trận là ước lượng định tính.

Có thể tối ưu thêm cho A theo cách sau: chống ghi trùng bằng một bitmap 1 bit/ca, tức 256 ca trên một ô storage, thay cho việc lưu `docHash` 32 byte; `docHash` khi đó chỉ phát trong sự kiện. Mỗi ca sẽ tiết kiệm phần lớn chi phí ghi ô storage mới (khoảng 22.100 gas). Đổi lại, kiểm toán phải đối chiếu qua log thay vì gọi `verifyShiftDocument`.

### C3.3. Phân tích rủi ro theo lớp

| Lớp | Rủi ro | Biện pháp | Bằng chứng |
|-------------|------------------------------|-----------------------------------|----------------------|
| **Giao thức / đồng thuận** | Từ 2/4 validator thông đồng: dừng mạng, kiểm duyệt, hoặc ký hai khối mâu thuẫn (mất tính an toàn); từ 3/4: tự viết lại lịch sử; mạng dừng quá 1 ngày làm mất ca (G14, G16) | 4 validator ở 4 tổ chức độc lập; giám sát số validator trực tuyến và cảnh báo khi hai nút cùng ký hai khối ở một độ cao; mỗi tổ chức lưu bản sao để đối chiếu | Phân tích Phần A.4; ghi bù là việc cần bổ sung |
| **Hợp đồng** | Sai phân quyền | Modifier `onlyOfficer`, kiểm tra `mineOf`; tách vai trò | Kiểm thử #2, #4, #13 |
|  | Một cán bộ tự nâng hạn mức | Đa chữ ký 2/3, mỗi người một phiếu, hết hạn 3 ngày | **Kiểm thử #17**, #13, #14 |
|  | Khai lặp, khai lùi ngày | `ShiftAlreadyRecorded`, `MAX_LATE_DAYS` | Kiểm thử #6, #7 |
|  | Tràn số; tái nhập | Solidity 0.8 tự kiểm tra tràn số; hợp đồng không gọi ra ngoài và không giữ ETH | Thiết kế; không cần `nonReentrant` |
|  | Từ chối dịch vụ do vòng lặp không giới hạn | Không có vòng lặp theo dữ liệu người dùng (chỉ lặp 3 cán bộ) | Thiết kế |
|  | Lệch `block.timestamp` | Validator chỉ lệch được vài giây; chỉ ảnh hưởng ca sát nửa đêm, nằm trong cửa sổ 1 ngày | Thiết kế |
|  | Quyền nâng cấp bị lạm dụng | Hợp đồng **không nâng cấp được**, không có khóa quản trị toàn quyền | Thiết kế; nâng cấp = triển khai mới theo quyết định liên minh |
| **Dữ liệu đầu vào / oracle** | Mỏ khai thiếu sản lượng; biên bản giả (G4) | Cân điện tử ký số tại nguồn; kiểm toán chọn mẫu và đối chiếu `verifyShiftDocument`; đối chiếu với thuế tài nguyên và vận chuyển | Kiểm thử #3 (đối chiếu băm); **chưa** chặn được khai thiếu |
|  | Ghi nhầm số liệu, không sửa được | Đề xuất bổ sung hàm điều chỉnh có 2/3 phê duyệt, ghi thành bản ghi mới (giữ lịch sử) | Giới hạn của nguyên mẫu |
| **Khóa và người vận hành** | Lộ khóa mỏ | Đổi khóa bằng đề xuất `proposeOperatorChange` (2/3); kiểm tra lại địa chỉ mới khi thực thi | **Kiểm thử #19**, #20 |
|  | Lộ khóa một cán bộ | Không đủ 2/3 để đổi hạn mức hay chiếm quyền ghi của mỏ; thay cán bộ bằng 2/3; vô hiệu đề xuất cũ | **Kiểm thử #17, #18, #19** |
|  | Ký mù / giao diện bị tráo (vụ Bybit [15]) | Ví phần cứng hiển thị rõ `proposalId`, mã mỏ, hạn mức mới; đối chiếu với văn bản trước khi ký | Quy trình (Phần D3) |
|  | Lộ khóa trong mã nguồn/CI | Không có khóa hay API key trong mã; tài khoản cục bộ chỉ dùng trên 31337 | Kiểm tra `README`, CI |

Table: Bảng C.6. Rủi ro theo lớp, biện pháp và bằng chứng

Bốn kiểm thử #17–#20 là **bằng chứng ở lớp hợp đồng** theo yêu cầu C3: chúng mô phỏng trực tiếp tình huống lộ khóa và tranh chấp thứ tự phê duyệt, và xác nhận biện pháp phòng tránh có hiệu lực. Rủi ro còn lại lớn nhất là **dữ liệu đầu vào**. Hợp đồng chỉ bảo đảm số liệu không bị sửa sau khi ghi, không bảo đảm số liệu đúng. Điều này phù hợp với nhận định của bài giảng rằng nhiều sự cố thực tế nằm ngoài hợp đồng [1], [30].
