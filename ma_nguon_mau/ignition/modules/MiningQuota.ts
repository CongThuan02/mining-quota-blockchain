// ignition/modules/MiningQuota.ts – triển khai MiningQuota và đăng ký 1 mỏ mẫu (dữ liệu giả) bằng Hardhat Ignition
// Chạy: npx hardhat node   (cửa sổ 1)
//       npx hardhat ignition deploy ignition/modules/MiningQuota.ts --network localhost   (cửa sổ 2)
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { id } from "ethers";

export default buildModule("MiningQuotaModule", (m) => {
  // Tài khoản 0..2 của nút cục bộ đóng vai 3 cán bộ quản lý, tài khoản 3 là địa chỉ vận hành của mỏ mẫu.
  const officer1 = m.getAccount(0);
  const officer2 = m.getAccount(1);
  const officer3 = m.getAccount(2);
  const mineOperator = m.getParameter("mineOperator", m.getAccount(3));

  const mineId = m.getParameter("mineId", id("MO-THAN-01"));
  const annualQuota = m.getParameter("annualQuota", 100_000n);              // tấn/năm
  const licenseHash = m.getParameter("licenseHash", id("GP-001/2026|du lieu gia"));

  const quota = m.contract("MiningQuota", [[officer1, officer2, officer3]], { from: officer1 });
  m.call(quota, "registerMine", [mineId, mineOperator, annualQuota, licenseHash], { from: officer1 });

  return { quota };
});
