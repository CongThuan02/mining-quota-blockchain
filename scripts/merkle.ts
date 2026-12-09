// scripts/merkle.ts – dựng cây Merkle cho bản ghi ca (tương thích OpenZeppelin MerkleProof: ghép cặp có sắp xếp)
import { AbiCoder, concat, keccak256 } from "ethers";

export interface ShiftRecord {
  day: number;      // số ngày kể từ 1970-01-01 theo giờ Việt Nam
  shift: number;    // 1..3
  amount: bigint;   // tấn
  docHash: string;  // keccak256 của biên bản ca (ngoài chuỗi)
}

const coder = AbiCoder.defaultAbiCoder();

/** Lá = keccak256(keccak256(abi.encode(day, shift, amount, docHash))) – băm hai lần để chống tấn công tiền ảnh thứ hai. */
export function shiftLeaf(r: ShiftRecord): string {
  const inner = keccak256(coder.encode(["uint32", "uint8", "uint64", "bytes32"], [r.day, r.shift, r.amount, r.docHash]));
  return keccak256(inner);
}

function hashPair(a: string, b: string): string {
  return BigInt(a) < BigInt(b) ? keccak256(concat([a, b])) : keccak256(concat([b, a]));
}

/** Trả về các tầng của cây, tầng 0 là lá. Nút lẻ cuối tầng được đưa thẳng lên tầng trên. */
export function buildLayers(leaves: string[]): string[][] {
  if (leaves.length === 0) throw new Error("Cần ít nhất 1 lá");
  const layers = [leaves];
  while (layers[layers.length - 1].length > 1) {
    const cur = layers[layers.length - 1];
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? hashPair(cur[i], cur[i + 1]) : cur[i]);
    layers.push(next);
  }
  return layers;
}

export function merkleRoot(leaves: string[]): string {
  const layers = buildLayers(leaves);
  return layers[layers.length - 1][0];
}

export function merkleProof(leaves: string[], index: number): string[] {
  const layers = buildLayers(leaves);
  const proof: string[] = [];
  for (let level = 0; level < layers.length - 1; level++) {
    const sibling = index ^ 1;
    if (sibling < layers[level].length) proof.push(layers[level][sibling]);
    index = Math.floor(index / 2);
  }
  return proof;
}
