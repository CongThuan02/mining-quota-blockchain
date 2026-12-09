// hardhat.config.ts – Hardhat 3 (dự án tạo bằng: npx hardhat --init, chọn mẫu mocha + ethers)
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { defineConfig } from "hardhat/config";

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  solidity: { version: "0.8.28" },          // có thể nâng lên bản 0.8.x mới nhất đã kiểm thử
  networks: {
    // Mạng mô phỏng cục bộ – KHÔNG cần ETH thật, không cần khóa bí mật
    hardhatMainnet: { type: "edr-simulated", chainType: "l1" },
    // Nút cục bộ chạy bằng: npx hardhat node  (chainId 31337)
    localhost: { type: "http", chainType: "l1", url: "http://127.0.0.1:8545" },
  },
});
