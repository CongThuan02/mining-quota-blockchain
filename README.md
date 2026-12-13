# Theo dõi sản lượng khai thác theo hạn mức của giấy phép

Tiểu luận học phần **Blockchain và ứng dụng (8080806)**, Đề 7, Hoàng Công Thuận (MHV 2528105014). Mọi dữ liệu là giả; mã nguồn chỉ chạy trên mạng mô phỏng hoặc nút Hardhat cục bộ.

| Đường dẫn | Nội dung |
|---|---|
| `8080806_TieuLuan_De7_Hoang_Cong_Thuan.docx` | Đề bài |
| `bao_cao/8080806_TieuLuan_De7_Hoang_Cong_Thuan.pdf`, `.docx` | Báo cáo hoàn chỉnh (Phần A–D) |
| `bao_cao/src/`, `bao_cao/hinh/`, `bao_cao/tools/`, `bao_cao/build.sh` | Nguồn Markdown, hình và công cụ dựng báo cáo |
| `ma_nguon_mau/` | Bản sao mã nguồn theo cấu trúc nộp bài (hợp đồng Solidity, kiểm thử, Ignition, script giám sát/đo gas, giao diện MetaMask) – xem [`ma_nguon_mau/README.md`](ma_nguon_mau/README.md). Mã nguồn được phát triển tiếp ở repo riêng [mining-quota-contracts](https://github.com/CongThuan02/mining-quota-contracts); khi sửa code, sửa ở đó rồi chép lại vào đây. |
| `HUONG_DAN_DEMO.md` | Kịch bản trình bày và demo |
| `KICH_BAN_TEST.md` | Kịch bản test giao diện bằng MetaMask cho đủ 4 vai trò |
| `.github/workflows/ci.yml` | CI: `npm ci`, `npx hardhat test --gas-stats`, so sánh gas trong `ma_nguon_mau/` |

Chạy nhanh:

```bash
cd ma_nguon_mau
npm ci
npm test
```
