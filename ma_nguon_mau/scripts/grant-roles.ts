// scripts/grant-roles.ts – CHỈ DÙNG TRÊN NÚT CỤC BỘ: cấp ETH thử và vai trò cho tài khoản MetaMask của bạn,
// để test giao diện mà không phải nhập khóa riêng nào vào MetaMask.
// Chạy (sau npm run node + npm run deploy:local):
//   MINE=0x... OFFICERS=0x...,0x... FUND=0x... npx hardhat run scripts/grant-roles.ts --network localhost
// - MINE: đăng ký mỏ MO-DA-02 (hạn mức 100.000 tấn) do địa chỉ này vận hành.
// - OFFICERS: tối đa 2 địa chỉ, lần lượt thay cán bộ 3 rồi cán bộ 2 bằng chính cơ chế đa chữ ký 2/3 của hợp đồng
//   (tài khoản #0, #1 của nút ký đề xuất và phê duyệt). Cán bộ 1 vẫn là tài khoản #0 của nút.
// - FUND: các địa chỉ chỉ được nạp ETH thử, không có vai trò (dùng để test "người ngoài" bị chặn).
import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();
if (chainId !== 31337n) throw new Error("Chỉ chạy trên nút cục bộ 31337");

const deployed = JSON.parse(
  await readFile(new URL(`../ignition/deployments/chain-${chainId}/deployed_addresses.json`, import.meta.url), "utf8"),
);
const mq = await ethers.getContractAt("MiningQuota", deployed["MiningQuotaModule#MiningQuota"]);
const [node0, node1] = await ethers.getSigners();
const mine = process.env.MINE ? ethers.getAddress(process.env.MINE) : undefined;
const newOfficers = (process.env.OFFICERS ?? "").split(",").filter(Boolean).map((a) => ethers.getAddress(a));
const fundOnly = (process.env.FUND ?? "").split(",").filter(Boolean).map((a) => ethers.getAddress(a));
if (!mine && newOfficers.length === 0 && fundOnly.length === 0) throw new Error("Đặt MINE=0x..., OFFICERS=0x...,0x... và/hoặc FUND=0x...");
if (newOfficers.length > 2) throw new Error("Tối đa 2 cán bộ mới (cán bộ 1 giữ tài khoản #0 của nút)");

for (const addr of [mine, ...newOfficers, ...fundOnly].filter((a): a is string => !!a)) {
  await ethers.provider.send("hardhat_setBalance", [addr, "0x56BC75E2D63100000"]); // 100 ETH thử nghiệm
  console.log(`Nạp 100 ETH thử cho ${addr}`);
}

if (mine) {
  const mineId = ethers.id("MO-DA-02");
  if ((await mq.mineOf(mine)) !== ethers.ZeroHash) console.log(`${mine} đã là địa chỉ vận hành của một mỏ`);
  else {
    await (await mq.connect(node0).registerMine(mineId, mine, 100_000n, ethers.id("GP-002/2026|du lieu gia"))).wait();
    console.log(`Mỏ MO-DA-02 (100.000 tấn/năm) do ${mine} vận hành`);
  }
}

// Thay cán bộ 3 rồi cán bộ 2: #0 đề xuất, #1 phê duyệt (cán bộ bị thay vẫn được phê duyệt trước khi bị thay).
for (const [i, addr] of newOfficers.entries()) {
  const officers = await mq.officers();
  if (officers.includes(addr)) { console.log(`${addr} đã là cán bộ`); continue; }
  const slot = 2 - i;
  await (await mq.connect(node0).proposeOfficerReplacement(officers[slot], addr)).wait();
  const id = (await mq.proposalCount()) - 1n;
  await (await mq.connect(node1).approve(id)).wait();
  console.log(`Cán bộ ${slot + 1}: ${officers[slot]} -> ${addr} (đề xuất #${id}, đủ 2/3)`);
}
console.log("Danh sách cán bộ:", (await mq.officers()).join(", "));
