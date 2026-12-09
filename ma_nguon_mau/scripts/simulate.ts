// scripts/simulate.ts – tạo dữ liệu giả trên nút cục bộ để quan sát monitor.mjs (chạy SAU khi triển khai Ignition, trên nút mới).
// Chạy: npx hardhat run scripts/simulate.ts --network localhost
import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();
const deployed = JSON.parse(
  await readFile(new URL(`../ignition/deployments/chain-${chainId}/deployed_addresses.json`, import.meta.url), "utf8"),
);
const [officer1, officer2, , mineOp] = await ethers.getSigners();
const mq = await ethers.getContractAt("MiningQuota", deployed["MiningQuotaModule#MiningQuota"]);
const MINE = ethers.id("MO-THAN-01");

const today = Number(await mq.currentDay());
const yesterday = today - 1;
const { annualQuota } = await mq.getMine(MINE);
console.log(`Mỏ MO-THAN-01, hạn mức năm ${annualQuota} tấn, ngày ${today}`);

// 1) Ghi 3 ca hôm qua + 2 ca hôm nay: lũy kế vượt 90% -> hợp đồng phát QuotaWarning
const plan: [number, number, bigint][] = [
  [yesterday, 1, 30_000n], [yesterday, 2, 30_000n], [yesterday, 3, 25_000n], [today, 1, 6_000n], [today, 2, 5_000n],
];
for (const [day, shift, tons] of plan) {
  const tx = await mq.connect(mineOp).recordShift(day, shift, tons, ethers.id(`BB-CA|${day}|${shift}|${tons} tan|du lieu gia`));
  await tx.wait();
  console.log(`Ghi ngày ${day} ca ${shift}: ${tons} tấn – tx ${tx.hash}`);
}

// 2) Ca làm vượt hạn mức bị từ chối
try {
  await mq.connect(mineOp).recordShift(today, 3, 5_000n, ethers.id("BB-CA-vuot"));
} catch (e) {
  const data = e && typeof e === "object" && "data" in e ? String(e.data) : "0x";   // dữ liệu lỗi tùy biến trả về từ nút
  const err = mq.interface.parseError(data);
  console.log(`Ca 3 hôm nay (5000 tấn) bị từ chối: ${err?.name}(${err?.args.join(", ")})`);
}

// 3) Điều chỉnh hạn mức bằng 2/3 cán bộ rồi ghi lại ca 3
const newQuota = annualQuota + 10_000n;
await (await mq.connect(officer1).proposeQuotaChange(MINE, newQuota)).wait();
const id = (await mq.proposalCount()) - 1n;
console.log(`Cán bộ 1 đề xuất #${id} nâng hạn mức lên ${newQuota} tấn – hạn mức hiện tại: ${(await mq.getMine(MINE)).annualQuota}`);
await (await mq.connect(officer2).approve(id)).wait();
console.log(`Cán bộ 2 phê duyệt -> hạn mức mới: ${(await mq.getMine(MINE)).annualQuota}`);
await (await mq.connect(mineOp).recordShift(today, 3, 5_000n, ethers.id("BB-CA-3-sau-dieu-chinh"))).wait();
const [produced, warned] = await mq.producedIn(MINE, await mq.yearOfDay(today));
console.log(`Ghi lại ca 3 thành công. Lũy kế năm: ${produced} tấn, đã cảnh báo: ${warned}`);
