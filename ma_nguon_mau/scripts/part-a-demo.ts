// scripts/part-a-demo.ts – ví dụ chạy được cho Phần A (băm, Merkle, ECDSA/địa chỉ, ngưỡng đồng thuận QBFT) trên dữ liệu giả của Đề 7.
// Chạy: npx hardhat run scripts/part-a-demo.ts
// Khóa riêng được sinh ngẫu nhiên mỗi lần chạy và không lưu ở đâu (không đưa khóa vào mã nguồn).
import { network } from "hardhat";
import {
  Transaction, Wallet, concat, getBytes, hexlify, keccak256, randomBytes, sha256, toUtf8Bytes, verifyMessage,
} from "ethers";
import { buildLayers, merkleProof, merkleRoot, shiftLeaf, type ShiftRecord } from "./merkle.js";

const { ethers, networkHelpers } = await network.create();
const DAY = 86_400;
const VN_OFFSET = 7 * 3_600;

const bitsDiff = (a: string, b: string) =>
  getBytes(a).reduce((n, x, i) => n + [...(x ^ getBytes(b)[i]).toString(2)].filter((c) => c === "1").length, 0);
const title = (s: string) => console.log(`\n=== ${s} ===`);

// ---------------------------------------------------------------- A.1 Hàm băm
title("A.1 Hàm băm biên bản ca (dữ liệu giả)");
const report = JSON.stringify({ mo: "MO-THAN-01", ngay: "2026-12-09", ca: 1, san_luong_tan: "120.0", phieu_can: ["PC-0001", "PC-0002"] });
const reportTampered = report.replace('"120.0"', '"120.1"');
const k1 = keccak256(toUtf8Bytes(report));
const k2 = keccak256(toUtf8Bytes(reportTampered));
console.log("Biên bản           :", report);
console.log("Keccak-256         :", k1, "(giá trị docHash ghi lên chuỗi)");
console.log("SHA-256            :", sha256(toUtf8Bytes(report)));
console.log("Keccak-256 (sửa 120.0 -> 120.1):", k2);
console.log("Số bit khác nhau   :", bitsDiff(k1, k2), "/ 256 (hiệu ứng tuyết lở)");
console.log("Keccak-256('')     :", keccak256("0x"), "(vector kiểm thử Ethereum, khác SHA3-256(''))");

title("A.1b Băm dữ liệu dễ đoán: dò ngược bằng từ điển");
const target = ethers.id("MO-THAN-07");                    // mineId công khai trên chuỗi
let tries = 0, found = "";
outer: for (const loai of ["DA", "THAN", "CAT", "QUANG"])
  for (let i = 1; i <= 99; i++) {
    tries++;
    const guess = `MO-${loai}-${String(i).padStart(2, "0")}`;
    if (ethers.id(guess) === target) { found = guess; break outer; }
  }
console.log(`mineId ${target.slice(0, 18)}… bị dò ra "${found}" sau ${tries} lần thử`);
const cccd = "001099012345";                                // số định danh GIẢ của một cán bộ
const salt = hexlify(randomBytes(32));
console.log("Băm CCCD không muối:", keccak256(toUtf8Bytes(cccd)), "-> vét cạn được (12 chữ số, phần đầu là mã tỉnh/năm sinh)");
console.log("Băm CCCD có muối    :", keccak256(concat([salt, toUtf8Bytes(cccd)])), "(muối 32 byte giữ ngoài chuỗi)");

// ---------------------------------------------------------------- A.2 Cây Merkle
title("A.2 Cây Merkle cho 1 ngày (3 ca) và 1 tuần (21 ca)");
const today = Math.floor(((await networkHelpers.time.latest()) + VN_OFFSET) / DAY);
const weekStart = today - 7;
const records: ShiftRecord[] = [];
for (let d = 0; d < 7; d++)
  for (let s = 1; s <= 3; s++)
    records.push({ day: weekStart + d, shift: s, amount: BigInt(100 + 10 * s + d), docHash: ethers.id(`BB-CA|${weekStart + d}|${s}|du lieu gia`) });
const leaves = records.map(shiftLeaf);
const dayRoot = merkleRoot(leaves.slice(0, 3));
const weekRoot = merkleRoot(leaves);
const idx = 10;                                             // ca 2 của ngày thứ 4
const proof = merkleProof(leaves, idx);
console.log("Gốc Merkle ngày 1 (3 ca) :", dayRoot);
console.log("Gốc Merkle tuần (21 ca)  :", weekRoot);
console.log(`Số tầng: ${buildLayers(leaves).length}, bằng chứng cho ca #${idx}: ${proof.length} giá trị băm (⌈log2 21⌉ = 5)`);

const anchor = await ethers.deployContract("WeeklyMerkleAnchor");
const [, mineOp] = await ethers.getSigners();
await anchor.registerMine(ethers.id("MO-THAN-01"), mineOp.address, 100_000n);
const weekTotal = records.reduce((s, r) => s + r.amount, 0n);
await anchor.connect(mineOp).anchorWeek(weekStart, weekRoot, weekTotal);
const r = records[idx];
const verify = (amount: bigint, p: string[]) =>
  anchor.verifyShift(ethers.id("MO-THAN-01"), weekStart, r.day, r.shift, amount, r.docHash, p);
console.log(`Hợp đồng xác minh ca #${idx} (${r.amount} tấn)          :`, await verify(r.amount, proof));
console.log(`Hợp đồng xác minh ca #${idx} bị sửa thành ${r.amount + 50n} tấn:`, await verify(r.amount + 50n, proof));

// Vì sao lá phải băm hai lần: với bộ kiểm tra "ngây thơ" nhận thẳng giá trị lá, nút trong cũng lọt qua.
const layers = buildLayers(leaves);
const inner = layers[1][Math.floor(idx / 2)];
const naiveVerify = (leaf: string, p: string[]) =>
  p.reduce((h, s) => (BigInt(h) < BigInt(s) ? keccak256(concat([h, s])) : keccak256(concat([s, h]))), leaf) === weekRoot;
console.log("Bộ kiểm tra ngây thơ chấp nhận NÚT TRONG như một lá  :", naiveVerify(inner, proof.slice(1)));
console.log("Hợp đồng chỉ nhận (ngày, ca, sản lượng, băm) rồi tự băm 2 lần nên không thể đưa nút trong vào làm lá.");

// ---------------------------------------------------------------- A.3 ECDSA và địa chỉ
title("A.3 Chữ ký số ECDSA (secp256k1) và địa chỉ tài khoản");
const wallet = Wallet.createRandom();                        // khóa riêng ngẫu nhiên, chỉ tồn tại trong bộ nhớ
const pub = wallet.signingKey.publicKey;                     // 0x04 || X || Y (65 byte)
const manualAddr = "0x" + keccak256("0x" + pub.slice(4)).slice(-40);
console.log("Khóa công khai (rút gọn):", pub.slice(0, 20) + "…");
console.log("20 byte cuối Keccak-256(X||Y):", manualAddr);
console.log("Địa chỉ EIP-55 (ethers)      :", wallet.address, "-> khớp:", manualAddr === wallet.address.toLowerCase());

const msg = `Xac nhan bien ban ca: ${k1}`;
const sig = await wallet.signMessage(msg);
const sig2 = await wallet.signMessage(msg);
console.log("Chữ ký (r,s,v) 65 byte       :", sig.slice(0, 26) + "…");
console.log("Khôi phục người ký từ chữ ký :", verifyMessage(msg, sig), "-> đúng ví:", verifyMessage(msg, sig) === wallet.address);
console.log("Khôi phục với thông điệp sửa :", verifyMessage(msg.replace(k1, k2), sig), "-> KHÁC ví");
console.log("Ký lại cùng thông điệp       :", sig === sig2 ? "giống hệt (k tất định theo RFC 6979)" : "khác");

// Giao dịch recordShift: hợp đồng biết msg.sender nhờ khôi phục khóa công khai từ chữ ký giao dịch.
const mq = await ethers.getContractFactory("MiningQuota");
const data = mq.interface.encodeFunctionData("recordShift", [today, 1, 120, k1]);
const tx = Transaction.from(await wallet.signTransaction({
  type: 2, chainId: 31337, nonce: 0, to: "0x5FbDB2315678afecb367f032d93F642f64180aa3", data,
  maxFeePerGas: 2n * 10n ** 9n, maxPriorityFeePerGas: 10n ** 9n, gasLimit: 120_000n,
}));
console.log("Giao dịch recordShift đã ký, from (=msg.sender) :", tx.from);
const forged = tx.clone();                                   // giữ nguyên chữ ký, chỉ sửa dữ liệu
forged.data = mq.interface.encodeFunctionData("recordShift", [today, 1, 12, k1]);
console.log("Sửa 120 -> 12 tấn, giữ chữ ký cũ, from khôi phục:", forged.from, "-> không còn là mỏ, bị NotMineOperator");
console.log("chainId nằm trong dữ liệu được ký (EIP-155/1559): phát lại sang chuỗi khác sẽ sai chữ ký");

// ---------------------------------------------------------------- A.4 Đồng thuận QBFT
title("A.4 Ngưỡng đồng thuận BFT (QBFT) – n ≥ 3f + 1, quorum = ⌈2n/3⌉");
console.log("| n validator | f chịu lỗi Byzantine | quorum | số nút offline tối đa vẫn ra khối |");
console.log("|---:|---:|---:|---:|");
for (const n of [3, 4, 5, 6, 7]) {
  const f = Math.floor((n - 1) / 3);
  const q = Math.ceil((2 * n) / 3);
  console.log(`| ${n} | ${f} | ${q} | ${n - q} |`);
}
const orgs = ["Cục quản lý khoáng sản (TW)", "Sở quản lý khoáng sản (tỉnh)", "Kiểm toán", "Đại diện các mỏ"];
console.log("\nKịch bản n = 4 validator:", orgs.join(", "));
for (const down of [0, 1, 2]) {
  const ok = 4 - down >= Math.ceil(8 / 3);
  console.log(`  ${down} nút dừng -> ${ok ? "vẫn hoàn tất khối" : "MẠNG DỪNG (mất tính sống), mỏ không ghi được ca"}`);
}
