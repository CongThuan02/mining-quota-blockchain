// scripts/monitor.mjs – giám sát sự kiện MiningQuota (ethers v6): đọc lịch sử + lắng nghe sự kiện mới, in CẢNH BÁO 90% hạn mức.
// Chạy: node scripts/monitor.mjs                    (tự lấy địa chỉ từ ignition/deployments/chain-<chainId>/)
//       CONTRACT=0x... RPC_URL=... node scripts/monitor.mjs
//       ONCE=1 node scripts/monitor.mjs             (chỉ in lịch sử rồi thoát)
// Biến môi trường tùy chọn: FROM_BLOCK (mặc định: 5000 khối gần nhất), MINE_NAMES="MO-THAN-01,MO-DA-02" (để in tên mỏ thay cho mã băm).
import { readFile } from "node:fs/promises";
import { Contract, JsonRpcProvider, id } from "ethers";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8545";  // nút cục bộ; với Infura/Alchemy: URL chứa API key lưu trong biến môi trường, không ghi vào mã
const provider = new JsonRpcProvider(RPC_URL);
const { chainId } = await provider.getNetwork();

let address = process.env.CONTRACT;
if (!address) {
  const file = new URL(`../ignition/deployments/chain-${chainId}/deployed_addresses.json`, import.meta.url);
  address = JSON.parse(await readFile(file, "utf8"))["MiningQuotaModule#MiningQuota"];
  if (!address) throw new Error(`Không tìm thấy MiningQuota trong ${file.pathname}; đặt biến CONTRACT`);
}

const abi = [
  "event MineRegistered(bytes32 indexed mineId, address indexed operator, uint64 annualQuota, bytes32 licenseHash, address indexed by)",
  "event MineOperatorChanged(bytes32 indexed mineId, address indexed oldOperator, address indexed newOperator, uint256 proposalId)",
  "event ShiftRecorded(bytes32 indexed mineId, uint16 indexed year, uint32 day, uint8 shift, uint64 amount, uint64 produced, bytes32 docHash)",
  "event QuotaWarning(bytes32 indexed mineId, uint16 indexed year, uint64 produced, uint64 annualQuota)",
  "event ProposalCreated(uint256 indexed id, uint8 kind, bytes32 indexed mineId, uint64 newQuota, address oldAccount, address newAccount, address indexed proposer)",
  "event ProposalApproved(uint256 indexed id, address indexed officer, uint8 approvals)",
  "event QuotaChanged(bytes32 indexed mineId, uint64 oldQuota, uint64 newQuota, uint256 indexed proposalId)",
  "event OfficerReplaced(address indexed oldOfficer, address indexed newOfficer, uint256 indexed proposalId)",
  "function getMine(bytes32) view returns (tuple(address operator, uint64 annualQuota, bool exists, bytes32 licenseHash))",
];
const mq = new Contract(address, abi, provider);

const names = new Map((process.env.MINE_NAMES ?? "MO-THAN-01").split(",").map((n) => [id(n.trim()), n.trim()]));
const mineName = (mineId) => names.get(mineId) ?? `${mineId.slice(0, 10)}…`;
const dateOf = (day) => new Date(Number(day) * 86_400_000).toISOString().slice(0, 10);
const percent = (produced, quota) => ((Number(produced) * 100) / Number(quota)).toFixed(1);
const quotas = new Map();   // mineId => hạn mức tại thời điểm của sự kiện (cập nhật theo MineRegistered/QuotaChanged)

async function print(tag, ev) {
  const a = ev.args;
  switch (ev.fragment.name) {
    case "MineRegistered":
      quotas.set(a.mineId, a.annualQuota);
      console.log(`${tag} #${ev.blockNumber} Đăng ký mỏ ${mineName(a.mineId)}: vận hành ${a.operator}, hạn mức ${a.annualQuota} tấn/năm, cấp bởi ${a.by}`);
      break;
    case "MineOperatorChanged":
      console.log(`${tag} #${ev.blockNumber} Mỏ ${mineName(a.mineId)} đổi địa chỉ vận hành ${a.oldOperator} -> ${a.newOperator} (đề xuất #${a.proposalId})`);
      break;
    case "ShiftRecorded": {
      const [mineId, year, day, shift, amount, produced] = a;   // lấy theo vị trí: a.shift trùng tên Array.prototype.shift
      if (!quotas.has(mineId)) quotas.set(mineId, (await mq.getMine(mineId)).annualQuota);
      console.log(`${tag} #${ev.blockNumber} ${mineName(mineId)} ngày ${dateOf(day)} ca ${shift}: +${amount} tấn, lũy kế ${year} = ${produced} tấn (${percent(produced, quotas.get(mineId))}% hạn mức)`);
      break;
    }
    case "QuotaWarning":
      // Quy tắc cảnh báo: lũy kế năm >= 90% hạn mức (hợp đồng phát QuotaWarning một lần mỗi mỏ mỗi năm)
      console.log(`${tag} #${ev.blockNumber} ⚠ CẢNH BÁO 90%: mỏ ${mineName(a.mineId)} năm ${a.year} đã khai thác ${a.produced}/${a.annualQuota} tấn (${percent(a.produced, a.annualQuota)}%)`);
      break;
    case "ProposalCreated": {
      const what = [
        `đổi hạn mức mỏ ${mineName(a.mineId)} thành ${a.newQuota} tấn`,
        `thay cán bộ ${a.oldAccount} bằng ${a.newAccount}`,
        `đổi địa chỉ vận hành mỏ ${mineName(a.mineId)} từ ${a.oldAccount} sang ${a.newAccount}`,
      ][Number(a.kind)];
      console.log(`${tag} #${ev.blockNumber} Đề xuất #${a.id}: ${what}, người đề xuất ${a.proposer} (chờ 2/3 phê duyệt)`);
      break;
    }
    case "ProposalApproved":
      console.log(`${tag} #${ev.blockNumber} Đề xuất #${a.id}: ${a.officer} phê duyệt (${a.approvals}/2)`);
      break;
    case "QuotaChanged":
      quotas.set(a.mineId, a.newQuota);
      console.log(`${tag} #${ev.blockNumber} Hạn mức mỏ ${mineName(a.mineId)}: ${a.oldQuota} -> ${a.newQuota} tấn (đề xuất #${a.proposalId})`);
      break;
    case "OfficerReplaced":
      console.log(`${tag} #${ev.blockNumber} Thay cán bộ ${a.oldOfficer} -> ${a.newOfficer} (đề xuất #${a.proposalId}); các đề xuất đang mở bị vô hiệu`);
      break;
  }
}

const latest = await provider.getBlockNumber();
const fromBlock = process.env.FROM_BLOCK ? Number(process.env.FROM_BLOCK) : Math.max(0, latest - 5000);
console.log(`Giám sát MiningQuota ${address} (chainId ${chainId}), lịch sử từ khối ${fromBlock} đến ${latest}`);

// 1) Lịch sử: mọi sự kiện của hợp đồng trong khoảng khối (giới hạn khoảng để không vượt hạn mức của nhà cung cấp RPC)
const past = await mq.queryFilter("*", fromBlock, latest);
for (const ev of past) await print("[lịch sử]", ev);

if (process.env.ONCE) {
  provider.destroy();
} else {
  // 2) Sự kiện mới (ethers dùng polling với HTTP; dùng WebSocketProvider nếu cần đẩy thời gian thực).
  //    Một bộ lắng nghe "*" + hàng đợi để in đúng thứ tự log; bỏ qua khối đã in ở phần lịch sử.
  let queue = Promise.resolve();
  await mq.on("*", (payload) => {
    const ev = payload.log;
    if (ev.blockNumber > latest) queue = queue.then(() => print("[mới]", ev));
  });
  console.log("Đang lắng nghe sự kiện mới... (Ctrl+C để dừng)");
}
