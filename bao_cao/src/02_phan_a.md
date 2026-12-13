# PHẦN A. NỀN TẢNG (CLO1)

Theo cách phân tích của bài giảng [1] và NIST [35], giải pháp dựa vào ba nhóm cơ chế:

- **Hàm băm và cây Merkle**: bảo đảm toàn vẹn chứng từ.
- **Chữ ký số ECDSA và địa chỉ tài khoản**: xác định ai ghi, ai phê duyệt.
- **Đồng thuận** của nền tảng được chọn: quyết định thứ tự và tính hoàn tất của bản ghi.

Với mỗi cơ chế, phần này nêu cách hoạt động, vai trò trong Đề 7, **giả định an toàn** (G1–G17) và **hậu quả trong đề tài** nếu giả định bị phá vỡ. Mọi ví dụ do script `scripts/part-a-demo.ts` sinh ra trên dữ liệu giả.

| Cơ chế | Vị trí sử dụng trong nguyên mẫu |
|------------------------------|----------------------------------------------------------------------|
| Keccak-256 | `docHash` biên bản ca, `licenseHash` giấy phép, `mineId`; liên kết khối; bộ chọn hàm và chủ đề sự kiện |
| Cây Merkle | Gốc trạng thái và gốc giao dịch của khối; phương án so sánh `WeeklyMerkleAnchor` (21 ca/tuần → 1 gốc) |
| ECDSA secp256k1 | Mọi giao dịch được ký; phân quyền theo `msg.sender`; đa chữ ký 2/3 là hai chữ ký độc lập |
| QBFT (đề xuất) | Chuỗi liên kết do các cơ quan cùng vận hành. Nguyên mẫu chạy trên nút Hardhat đơn lẻ, **không** có đồng thuận nhiều bên |

Table: Bảng A.1. Cơ chế nền tảng và vị trí sử dụng

## A.1. Hàm băm mật mã

**Cơ chế.** Hàm băm $H$ ánh xạ dữ liệu có độ dài tùy ý thành chuỗi có độ dài cố định; Ethereum dùng Keccak-256 với đầu ra 256 bit. Các tính chất an toàn cần dùng [1], [3]:

- **Kháng tiền ảnh**: biết $y$, không tìm được $x$ để $H(x)=y$.
- **Kháng tiền ảnh thứ hai**: biết $x$, không tìm được $x' \ne x$ có cùng giá trị băm.
- **Kháng va chạm**: không tìm được cặp bất kỳ có cùng giá trị băm. Với 256 bit, tấn công ngày sinh cần khoảng $2^{128}$ phép băm.

Keccak-256 **khác** SHA3-256 chuẩn FIPS 202 ở quy tắc đệm [6].

**Vai trò trong Đề 7.** Biên bản ca, phiếu cân và giấy phép nằm ngoài chuỗi; hợp đồng chỉ lưu `docHash = Keccak-256(biên bản)` của từng ca. Khi kiểm toán, đơn vị kiểm toán băm lại bản gốc và đối chiếu bằng `verifyShiftDocument`. Băm chứng minh tài liệu **không bị sửa sau khi ghi**, nhưng **không** chứng minh nội dung tài liệu là đúng.

| Giả định | Hậu quả trong Đề 7 nếu bị phá vỡ |
|-----------------------------------|-----------------------------------------------------------------|
| **G1.** Keccak-256 kháng tiền ảnh thứ hai, kháng va chạm | Mỏ tạo được một biên bản khác (ít tấn hơn) có cùng `docHash` rồi thay vào kho; kiểm toán đối chiếu vẫn "khớp", nên mất khả năng phát hiện sửa chứng từ |
| **G2.** Đầu vào **đủ entropy** | Băm không che giấu dữ liệu dễ đoán. Ví dụ dưới đây dò ra mã mỏ chỉ sau 106 lần thử. Nếu băm số CCCD hay họ tên cán bộ mà không có muối rồi ghi lên chuỗi, thì thực chất vẫn công bố **dữ liệu cá nhân** [22] |
| **G3.** Bản gốc được lưu giữ; quy tắc tuần tự hóa cố định | Mất bản gốc thì `docHash` vô dụng; đổi định dạng JSON thì băm lại không khớp, gây báo động giả |
| **G4.** Dữ liệu đưa vào là **đúng sự thật** (bài toán oracle) | Mỏ khai thiếu từ đầu thì chuỗi lưu trung thực con số sai; cần đối chiếu độc lập bằng cân điện tử, hóa đơn, thuế (Phần C3, D) |

Table: Bảng A.2. Giả định an toàn của hàm băm

```text
Biên bản    : {"mo":"MO-THAN-01","ngay":"2026-12-09","ca":1,"san_luong_tan":"120.0",...}
Keccak-256  : 0x7cd590f48b2579b5ef9b7a693c5af42ce05838dcf5d6ff3342db32c84983f1bb
Bản sửa 120.1: 0x9343197906621ce47ec7859b716dd974d754124cebb5b0d7be895c871616ab56
Số bit khác : 137 / 256 (hiệu ứng tuyết lở)
Keccak('')  : 0xc5d24601...5d85a470 (vector kiểm thử Ethereum, khác SHA3-256(''))
mineId 0xa38bb8b9283547eb… bị dò ra "MO-THAN-07" sau 106 lần thử
Băm CCCD (giả) không muối -> vét cạn được; có muối 32 byte giữ ngoài chuỗi -> không dò được
```

Sửa 0,1 tấn làm 137/256 bit đổi, xấp xỉ 50% như kỳ vọng. Thí nghiệm dò mã mỏ minh họa giới hạn của G2: **băm không phải là ẩn danh hóa**.

## A.2. Cây Merkle

**Cơ chế.** Cây Merkle [7] băm các phần tử theo từng cặp cho đến khi còn một **gốc**. Muốn chứng minh một phần tử thuộc tập hợp, chỉ cần cung cấp $\lceil \log_2 n \rceil$ nút anh em trên đường lên gốc. Ethereum dùng Merkle Patricia Trie cho gốc trạng thái và gốc giao dịch [5], nên mọi lệnh `recordShift` đều được cam kết qua gốc của khối.

**Vai trò trong Đề 7.** Phương án so sánh `WeeklyMerkleAnchor` gom 21 bản ghi ca thành một gốc và neo một lần mỗi tuần. Thiết kế lá theo OpenZeppelin [8]:

- Lá được **băm hai lần**: $\text{leaf}=\text{Keccak}(\text{Keccak}(\text{abi.encode}(\text{ngày},\text{ca},\text{tấn},\text{docHash})))$.
- Cặp nút con được sắp xếp trước khi băm.

Băm hai lần có cùng mục đích với tiền tố 0x00/0x01 trong Bài thực hành 2 [1]: phân biệt lá với nút trong.

| Giả định | Hậu quả trong Đề 7 nếu bị phá vỡ |
|-----------------------------------|-----------------------------------------------------------------|
| **G5.** Hàm băm kháng va chạm (kế thừa G1) | Hai tập bản ghi tuần cho cùng một gốc: mỏ neo một gốc rồi xuất trình tập bản ghi khác khi kiểm toán |
| **G6.** Bộ kiểm tra **phân biệt lá và nút trong** | Một nút trong được đưa vào làm "lá" với bằng chứng ngắn hơn và vẫn qua kiểm tra, tức "chứng minh" được một ca không có thật |
| **G7.** Gốc được neo **kịp thời**; tổng tuần khớp với các lá | Gốc không cam kết tổng sản lượng. Vì neo sau khi tuần kết thúc, phương án này **không chặn được vượt hạn mức tức thời** |
| **G8.** Dữ liệu lá được lưu giữ | Không tạo được bằng chứng, gốc trên chuỗi không còn kiểm chứng được |

Table: Bảng A.3. Giả định an toàn của cây Merkle

```text
Gốc ngày 1 (3 ca) : 0x52bfbb3d0b774248e03456638861f71b9af0b9bbc4a6d8e615cff600345b2481
Gốc tuần (21 ca)  : 0xfe2a82e58a08ca4d4f8d94eaec94d3e470c6632435b87edff0b58c487e72dc9b
Số tầng: 6, bằng chứng cho ca #10: 5 giá trị băm (⌈log2 21⌉ = 5)
Hợp đồng xác minh ca #10 (123 tấn)           : true
Hợp đồng xác minh ca #10 bị sửa thành 173 tấn: false
Bộ kiểm tra ngây thơ chấp nhận NÚT TRONG như một lá : true
```

Cây được dựng bằng TypeScript, gốc được neo lên `WeeklyMerkleAnchor` trên mạng mô phỏng, và chính **hợp đồng** kiểm tra bằng chứng. Kết quả `true` cho thấy cài đặt ngoài chuỗi khớp với trên chuỗi. Dòng cuối minh họa hậu quả khi vi phạm G6. Hợp đồng tránh được lỗi này vì chỉ nhận (ngày, ca, tấn, docHash) rồi tự băm hai lần.

## A.3. Chữ ký số ECDSA và địa chỉ tài khoản

**Cơ chế.** Ethereum dùng ECDSA trên đường cong secp256k1 [9], [10]:

- **Cặp khóa**: khóa riêng là số ngẫu nhiên $d$; khóa công khai $Q=d\cdot G$.
- **Ký**: với $z=\text{Keccak}(\text{giao dịch})$ và số dùng một lần $k$, người ký tạo $(r,s,v)$.
- **Xác minh**: kiểm tra một đẳng thức trên đường cong. **Không có bước giải mã**, vì chữ ký số không phải là mã hóa [1].
- **Địa chỉ**: 20 byte cuối của $\text{Keccak}(Q)$ [4].

Nút mạng khôi phục $Q$ từ chữ ký, suy ra địa chỉ và đưa vào hợp đồng dưới dạng `msg.sender`.

**Vai trò trong Đề 7.** Toàn bộ phân quyền dựa trên địa chỉ: `recordShift` chỉ nhận địa chỉ vận hành của mỏ; `registerMine`, `proposeQuotaChange`, `approve` chỉ nhận ba cán bộ. **Đa chữ ký 2/3** là hai chữ ký ECDSA độc lập trên hai giao dịch. Chữ ký còn cho tính **chống chối bỏ**: sự kiện `ProposalApproved` ghi địa chỉ người đã phê duyệt.

| Giả định | Hậu quả trong Đề 7 nếu bị phá vỡ |
|-----------------------------------|-----------------------------------------------------------------|
| **G9.** Bài toán logarit rời rạc trên đường cong elliptic (ECDLP) là khó | Ai cũng suy được khóa riêng và giả danh cán bộ hoặc mỏ. Máy tính lượng tử chạy thuật toán Shor phá được giả định này; hướng dài hạn là chữ ký hậu lượng tử ML-DSA [13] |
| **G10.** Số $k$ không lặp lại, không đoán được | Hai chữ ký dùng chung $k$ làm lộ $d$. Tiền lệ: khóa ký PS3 (2010) [14] và các ví Bitcoin trên Android (2013) [41]. Thư viện ethers v6 dùng $k$ tất định theo RFC 6979 [11] |
| **G11.** Khóa riêng giữ bí mật, thiết bị ký không bị chiếm | **Lộ khóa mỏ**: kẻ gian ghi sản lượng giả, có thể ghi đầy hạn mức để mỏ thật bị chặn; xử lý bằng đề xuất đổi khóa `proposeOperatorChange` (2/3). **Lộ 1 khóa cán bộ**: chỉ tạo được đề xuất, không đủ 2/3 để đổi hạn mức hay chiếm quyền ghi của mỏ. **Lộ 2 khóa cán bộ**: giả định đa chữ ký bị phá, hạn mức và khóa mỏ đổi được tùy ý |
| **G12.** Chữ ký gắn với nonce và `chainId` (EIP-155/1559) [12] | Không có chống phát lại thì giao dịch phê duyệt bị gửi lặp hoặc gửi sang chuỗi khác; hợp đồng còn chặn thêm bằng `hasApproved` và `ShiftAlreadyRecorded` |
| **G13.** Người ký hiểu mình ký gì | Ký mù qua giao diện bị tráo, như vụ Bybit 2025 [15], dẫn tới phê duyệt nhầm đề xuất nâng hạn mức |

Table: Bảng A.4. Giả định an toàn của ECDSA và địa chỉ

```text
20 byte cuối Keccak-256(X||Y): 0x640fccfc51d88710f501036532369c7f1e1428a6
Địa chỉ EIP-55 (ethers)      : 0x640fcCFC51D88710F501036532369C7f1E1428A6 -> khớp: true
Khôi phục người ký từ chữ ký : 0x640f...28A6 -> đúng ví: true
Khôi phục với thông điệp sửa : 0x9F8ab7aBA2e8209D34Dc59C0Bfd85dA17680Bd68 -> KHÁC ví
Ký lại cùng thông điệp       : giống hệt (k tất định theo RFC 6979)
Giao dịch recordShift đã ký, from (=msg.sender) : 0x640f...28A6
Sửa 120 -> 12 tấn, giữ chữ ký cũ, from khôi phục: 0x4f7D...C7e7 -> NotMineOperator
```

Khóa được sinh ngẫu nhiên mỗi lần chạy, nên địa chỉ in ra sẽ khác nhau giữa các lần. Ví dụ cuối nối thẳng vào hợp đồng: sửa nội dung giao dịch khiến `msg.sender` thành một địa chỉ lạ, và hợp đồng từ chối giao dịch đó.

## A.4. Cơ chế đồng thuận của nền tảng được chọn

**Lựa chọn.** Các bên ghi dữ liệu biết danh tính nhau và không cần kiểm chứng công khai (Phần B), nên nền tảng đề xuất là **chuỗi EVM liên kết dùng QBFT**, ví dụ Hyperledger Besu [16]; Hyperledger Fabric [21] là lựa chọn liên kết khác nhưng hợp đồng (chaincode) phải viết lại bằng Go/Java/JavaScript. QBFT phù hợp vì:

- tập validator biết trước;
- **hoàn tất tức thì** sau mỗi vòng, nên lệnh từ chối vượt hạn mức có hiệu lực ngay;
- tương thích EVM, chạy được nguyên hợp đồng đã kiểm thử.

Nguyên mẫu dùng `npx hardhat node` (một nút, tự tạo khối) nên chỉ kiểm chứng logic hợp đồng.

**Cách hoạt động.** Mỗi khối được ghi qua các bước sau [16], [17]:

1. Một validator luân phiên làm **người đề xuất** khối.
2. Các validator trao đổi thông điệp PREPARE rồi COMMIT.
3. Khối được ghi khi có **ít nhất 2/3 validator ký**.
4. Nếu người đề xuất im lặng hoặc gian lận, các validator chuyển sang vòng mới.

Giao thức chịu được $f$ nút Byzantine khi $n\ge 3f+1$ [18], [19]. Besu yêu cầu tối thiểu 4 validator để chịu được lỗi Byzantine; thêm hay bớt validator cần hơn 50% số validator biểu quyết [16]. Để so sánh: PoS của Ethereum hoàn tất sau tối thiểu 2 epoch, tức 2 × 32 slot × 12 giây = 12,8 phút, thực tế khoảng 15 phút [20], [42]; còn Clique (PoA) chỉ hoàn tất theo xác suất vì vẫn có thể xảy ra phân nhánh ngắn [43], và Besu đã ngừng hỗ trợ Clique [16].

| $n$ validator | $f$ chịu lỗi Byzantine | Quorum $\lceil 2n/3\rceil$ | Số nút dừng tối đa vẫn ra khối |
|--------------------:|-------------------------:|-------------------------:|------------------------------:|
| 3 | 0 | 2 | 1 |
| **4** | **1** | **3** | **1** |
| 5 | 1 | 4 | 1 |
| 7 | 2 | 5 | 2 |

Table: Bảng A.5. Ngưỡng QBFT (đầu ra `part-a-demo.ts`)

Cấu hình đề xuất gồm $n=4$ validator: cơ quan quản lý khoáng sản trung ương, cơ quan cấp tỉnh, đơn vị kiểm toán, đại diện các mỏ.

| Giả định | Hậu quả trong Đề 7 nếu bị phá vỡ |
|-----------------------------------|-----------------------------------------------------------------|
| **G14.** Tối đa $f=1$ validator gian lận | Với $n=4$, hai quorum 3 nút bất kỳ giao nhau đúng 2 nút [17]. Vì vậy **hai** validator thông đồng đã phá được **cả tính sống lẫn tính an toàn**: chặn mọi khối mới hoặc kiểm duyệt (ví dụ không cho ghi đề xuất hạ hạn mức), và nếu điều khiển được việc chuyển thông điệp tới hai nhóm nút trung thực, ký cho hai khối mâu thuẫn ở cùng độ cao để hai nhóm thấy hai lịch sử sản lượng khác nhau. **Ba** validator thông đồng tự tạo quorum, ghi được lịch sử tùy ý. Nếu một validator là đại diện các mỏ thì chỉ cần thêm một cơ quan thông đồng là đủ hai nút |
| **G15.** Validator thực sự độc lập (khác tổ chức, hạ tầng, người giữ khóa) | Nếu ba nút do một đơn vị quản trị, hệ thống thực chất quay về mô hình một bên được tin, và blockchain mất lợi thế so với CSDL |
| **G16.** Mạng đồng bộ một phần (điều kiện của tính sống) | Hai nút mất kết nối thì mạng dừng, mỏ không ghi được ca. Nguyên mẫu chỉ cho ghi trễ 1 ngày, nên mạng dừng quá 1 ngày sẽ làm **mất ca**. Cần quy trình ghi bù (Phần D) |
| **G17.** Khóa validator an toàn; kết nạp validator được quản trị đúng | Lợi dụng biểu quyết hơn 50% để đưa nút của mình vào sẽ dẫn về tình huống G14 |

Table: Bảng A.6. Giả định an toàn của đồng thuận QBFT

**Tổng hợp.** Hệ thống chỉ an toàn khi đồng thời giữ được các giả định G1–G17. Trong thực tế, các giả định **dễ vỡ nhất** là G4 (dữ liệu đầu vào), G11 (bảo vệ khóa) và G15 (tính độc lập của validator), chứ không phải các giả định mật mã. Phần C3 và Phần D xử lý trực tiếp ba giả định này.
