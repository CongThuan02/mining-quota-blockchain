// scripts/gas-compare.ts – đo gas và so sánh 3 phương án ghi sản lượng (Phần C3) trên mạng mô phỏng.
// Chạy: npx hardhat run scripts/gas-compare.ts
// Giả định quy đổi (đổi bằng biến môi trường): GAS_PRICE_GWEI (mặc định 1), ETH_VND (mặc định 90.000.000), MINES (mặc định 50).
//   A. Ghi theo ca : 3 giao dịch recordShift/ngày/mỏ (MiningQuota) – chặn vượt hạn mức ngay ở ca vượt.
//   B. Ghi theo ngày: 1 giao dịch recordShift/ngày/mỏ với tổng sản lượng ngày – chặn chậm tối đa 1 ngày.
//   C. Gốc Merkle theo tuần: 1 giao dịch anchorWeek/tuần/mỏ (WeeklyMerkleAnchor) – chỉ phát hiện sau khi vượt.
import { network } from "hardhat";
import type { ContractTransactionResponse } from "ethers";
import { merkleRoot, shiftLeaf, type ShiftRecord } from "./merkle.js";

const { ethers, networkHelpers } = await network.create();
const GAS_PRICE_GWEI = Number(process.env.GAS_PRICE_GWEI ?? 1);
const ETH_VND = Number(process.env.ETH_VND ?? 90_000_000);
const MINES = Number(process.env.MINES ?? 50);
const SHIFT_TONS = 120n;

const gasOf = async (tx: Promise<ContractTransactionResponse>) => (await (await tx).wait())!.gasUsed;
const vnd = (gas: bigint) => (Number(gas) * GAS_PRICE_GWEI * 1e-9 * ETH_VND).toLocaleString("vi-VN", { maximumFractionDigits: 0 });

const [o1, o2, o3, opShift, opDay, opWeek] = await ethers.getSigners();
const mineShift = ethers.id("MO-A-THEO-CA");
const mineDay = ethers.id("MO-B-THEO-NGAY");
const mineWeek = ethers.id("MO-C-MERKLE-TUAN");
const QUOTA = 1_000_000n;

const fn: [string, bigint][] = [];
const mqFactory = await ethers.getContractFactory("MiningQuota");
const mq = await mqFactory.deploy([o1.address, o2.address, o3.address]);
fn.push(["Triển khai MiningQuota", (await mq.deploymentTransaction()!.wait())!.gasUsed]);
const anchorFactory = await ethers.getContractFactory("WeeklyMerkleAnchor");
const anchor = await anchorFactory.deploy();
fn.push(["Triển khai WeeklyMerkleAnchor", (await anchor.deploymentTransaction()!.wait())!.gasUsed]);

fn.push(["registerMine", await gasOf(mq.registerMine(mineShift, opShift.address, QUOTA, ethers.id("GP-A")))]);
await mq.registerMine(mineDay, opDay.address, QUOTA, ethers.id("GP-B"));
await anchor.registerMine(mineWeek, opWeek.address, QUOTA);

// Mô phỏng 2 tuần (7 ngày x 3 ca), mỗi ca 120 tấn, bắt đầu 02/03/2027 để cả 2 tuần nằm trong cùng một năm.
// Tuần 1 chứa các lần ghi đầu tiên của năm (ô lũy kế, tổng tuần đi từ 0 lên khác 0), đắt hơn các tuần sau;
// vì vậy chi phí năm = tuần 1 + 51 x tuần 2, không lấy tuần 1 nhân 52.
await networkHelpers.time.increaseTo(Date.UTC(2027, 2, 2, 1) / 1000);
const startDay = Number(await mq.currentDay());
const gasShift = [0n, 0n], gasDay = [0n, 0n], gasWeek = [0n, 0n];
const shiftGas: bigint[] = [];
for (let w = 0; w < 2; w++) {
  const records: ShiftRecord[] = [];
  for (let d = 0; d < 7; d++) {
    const day = startDay + w * 7 + d;
    for (let s = 1; s <= 3; s++) {
      const docHash = ethers.id(`A-${day}-${s}`);
      const g = await gasOf(mq.connect(opShift).recordShift(day, s, SHIFT_TONS, docHash));
      shiftGas.push(g);
      gasShift[w] += g;
      records.push({ day, shift: s, amount: SHIFT_TONS, docHash });
    }
    gasDay[w] += await gasOf(mq.connect(opDay).recordShift(day, 1, SHIFT_TONS * 3n, ethers.id(`B-${day}`)));
    await networkHelpers.time.increase(86_400);
  }
  const weekStart = startDay + w * 7;
  gasWeek[w] = await gasOf(anchor.connect(opWeek).anchorWeek(weekStart, merkleRoot(records.map(shiftLeaf)), SHIFT_TONS * 21n));
}

fn.push(["recordShift – ca đầu tiên của năm (ghi mới lũy kế)", shiftGas[0]]);
fn.push(["recordShift – ca tiếp theo", shiftGas[1]]);
fn.push(["anchorWeek (1 gốc Merkle/tuần, tuần đầu năm)", gasWeek[0]]);
fn.push(["anchorWeek (các tuần sau)", gasWeek[1]]);
fn.push(["proposeQuotaChange (đề xuất + phê duyệt 1/3)", await gasOf(mq.connect(o1).proposeQuotaChange(mineShift, QUOTA + 1n))]);
fn.push(["approve (phê duyệt 2/3 + thực thi)", await gasOf(mq.connect(o2).approve(0))]);

console.log(`\nGiả định: giá gas ${GAS_PRICE_GWEI} gwei, 1 ETH = ${ETH_VND.toLocaleString("vi-VN")} VND, ${MINES} mỏ, 52 tuần/năm.\n`);
console.log("| Hàm | Gas | Chi phí 1 lần (VND) |\n|---|---:|---:|");
for (const [name, g] of fn) console.log(`| ${name} | ${g} | ${vnd(g)} |`);

const rows: [string, number, bigint[], string][] = [
  ["A. Ghi theo ca (3 ca/ngày)", 21, gasShift, "Có – từ chối ngay ca làm vượt"],
  ["B. Ghi theo ngày", 7, gasDay, "Chậm tới 1 ngày"],
  ["C. Gốc Merkle theo tuần", 1, gasWeek, "Không – chỉ phát hiện sau tới 7 ngày"],
];
console.log(`\nChi phí năm = tuần đầu năm + 51 x tuần thường (lần ghi đầu năm chỉ phát sinh 1 lần/năm).`);
console.log(`\n| Phương án | Giao dịch/tuần/mỏ | Gas tuần đầu năm | Gas tuần thường | Gas/năm (${MINES} mỏ) | Chi phí/năm (${MINES} mỏ, VND) | Chặn vượt hạn mức tức thời |`);
console.log("|---|---:|---:|---:|---:|---:|---|");
for (const [name, txs, [first, normal], block] of rows) {
  const yearly = (first + 51n * normal) * BigInt(MINES);
  console.log(`| ${name} | ${txs} | ${first} | ${normal} | ${yearly} | ${vnd(yearly)} | ${block} |`);
}
