// test/MiningQuota.ts – kiểm thử MiningQuota và phương án so sánh WeeklyMerkleAnchor (Hardhat 3, Mocha + ethers)
import { expect } from "chai";
import { network } from "hardhat";
import { merkleProof, merkleRoot, shiftLeaf, type ShiftRecord } from "../scripts/merkle.js";

const { ethers, networkHelpers } = await network.create();
const { time } = networkHelpers;

const DAY = 86_400;
const VN_OFFSET = 7 * 3_600;
const MINE = ethers.id("MO-THAN-01");               // mã mỏ giả
const MINE2 = ethers.id("MO-DA-02");
const LICENSE = ethers.id("GP-001/2026|du lieu gia");
const QUOTA = 1_000n;                                // tấn/năm (nhỏ để dễ kiểm thử)
const doc = (s: string) => ethers.id(s);             // băm biên bản ca giả

/** Năm dương lịch của "day" (day đã cộng múi giờ +7). */
const yearOf = (day: number) => new Date(day * DAY * 1000).getUTCFullYear();
/** Thời điểm (giây UTC) ứng với giờ Việt Nam của ngày/tháng/năm cho trước. */
const vnTime = (y: number, m: number, d: number, h: number, min = 0) =>
  Date.UTC(y, m - 1, d, h, min) / 1000 - VN_OFFSET;

async function deploy() {
  const [o1, o2, o3, mineOp, mineOp2, outsider, newOfficer] = await ethers.getSigners();
  const mq = await ethers.deployContract("MiningQuota", [[o1.address, o2.address, o3.address]]);
  await mq.registerMine(MINE, mineOp.address, QUOTA, LICENSE);
  const today = Number(await mq.currentDay());
  return { mq, o1, o2, o3, mineOp, mineOp2, outsider, newOfficer, today };
}

describe("MiningQuota – triển khai và phân quyền", function () {
  it("lưu đủ 3 cán bộ; từ chối danh sách có địa chỉ 0 hoặc trùng", async function () {
    const { mq, o1, o2, o3 } = await deploy();
    expect(await mq.officers()).to.deep.equal([o1.address, o2.address, o3.address]);
    const factory = await ethers.getContractFactory("MiningQuota");
    await expect(ethers.deployContract("MiningQuota", [[o1.address, o1.address, o2.address]]))
      .to.be.revertedWithCustomError(factory, "InvalidOfficers");
    await expect(ethers.deployContract("MiningQuota", [[o1.address, ethers.ZeroAddress, o2.address]]))
      .to.be.revertedWithCustomError(factory, "InvalidOfficers");
  });

  it("chỉ cán bộ được đăng ký mỏ; chặn mỏ trùng, mã 0 và địa chỉ vận hành đã dùng", async function () {
    const { mq, o2, mineOp, mineOp2, outsider } = await deploy();
    await expect(mq.connect(outsider).registerMine(MINE2, mineOp2.address, QUOTA, LICENSE))
      .to.be.revertedWithCustomError(mq, "NotOfficer");
    await expect(mq.connect(o2).registerMine(MINE, mineOp2.address, QUOTA, LICENSE))
      .to.be.revertedWithCustomError(mq, "MineExists").withArgs(MINE);
    await expect(mq.connect(o2).registerMine(ethers.ZeroHash, mineOp2.address, QUOTA, LICENSE))
      .to.be.revertedWithCustomError(mq, "InvalidMineId");
    await expect(mq.connect(o2).registerMine(MINE2, mineOp.address, QUOTA, LICENSE))
      .to.be.revertedWithCustomError(mq, "AddressInUse").withArgs(mineOp.address);
    await expect(mq.connect(o2).registerMine(MINE2, o2.address, QUOTA, LICENSE))
      .to.be.revertedWithCustomError(mq, "AddressInUse").withArgs(o2.address);   // tách vai trò cán bộ / mỏ
    await expect(mq.connect(o2).registerMine(MINE2, mineOp2.address, QUOTA, LICENSE))
      .to.emit(mq, "MineRegistered").withArgs(MINE2, mineOp2.address, QUOTA, LICENSE, o2.address);
    expect(await mq.mineCount()).to.equal(2n);
  });
});

describe("MiningQuota – ghi sản lượng theo ca", function () {
  it("ghi ca hợp lệ: cập nhật lũy kế, phát ShiftRecorded, kiểm toán đối chiếu được biên bản", async function () {
    const { mq, mineOp, today } = await deploy();
    const report = ethers.toUtf8Bytes("BB-CA-1|120 tan|du lieu gia");
    const year = yearOf(today);
    await expect(mq.connect(mineOp).recordShift(today, 1, 120, ethers.keccak256(report)))
      .to.emit(mq, "ShiftRecorded").withArgs(MINE, year, today, 1, 120, 120, ethers.keccak256(report));
    await mq.connect(mineOp).recordShift(today, 2, 80, doc("ca-2"));
    expect(await mq.producedIn(MINE, year)).to.deep.equal([200n, false]);
    expect(await mq.verifyShiftDocument(MINE, today, 1, report)).to.equal(true);
    expect(await mq.verifyShiftDocument(MINE, today, 1, ethers.toUtf8Bytes("bien ban bi sua"))).to.equal(false);
    expect(await mq.verifyShiftDocument(MINE, today, 3, report)).to.equal(false);
  });

  it("sai quyền: người ngoài và cán bộ không ghi được sản lượng", async function () {
    const { mq, o1, outsider, today } = await deploy();
    await expect(mq.connect(outsider).recordShift(today, 1, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "NotMineOperator");
    await expect(mq.connect(o1).recordShift(today, 1, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "NotMineOperator");
  });

  it("dữ liệu đầu vào sai: ca ngoài 1..3, sản lượng 0, thiếu mã băm chứng từ", async function () {
    const { mq, mineOp, today } = await deploy();
    await expect(mq.connect(mineOp).recordShift(today, 0, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "InvalidShift").withArgs(0);
    await expect(mq.connect(mineOp).recordShift(today, 4, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "InvalidShift").withArgs(4);
    await expect(mq.connect(mineOp).recordShift(today, 1, 0, doc("x")))
      .to.be.revertedWithCustomError(mq, "ZeroAmount");
    await expect(mq.connect(mineOp).recordShift(today, 1, 10, ethers.ZeroHash))
      .to.be.revertedWithCustomError(mq, "ZeroDocHash");
  });

  it("trùng dữ liệu: không ghi một ca hai lần (chống khai lặp)", async function () {
    const { mq, mineOp, today } = await deploy();
    await mq.connect(mineOp).recordShift(today, 1, 10, doc("ca-1"));
    await expect(mq.connect(mineOp).recordShift(today, 1, 10, doc("ca-1-sua")))
      .to.be.revertedWithCustomError(mq, "ShiftAlreadyRecorded").withArgs(MINE, today, 1);
  });

  it("chỉ nhận ca của hôm nay hoặc hôm qua; từ chối ngày tương lai và ghi trễ quá 1 ngày", async function () {
    const { mq, mineOp, today } = await deploy();
    await expect(mq.connect(mineOp).recordShift(today + 1, 1, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "InvalidShiftDay").withArgs(today + 1, today);
    await expect(mq.connect(mineOp).recordShift(today - 2, 1, 10, doc("x")))
      .to.be.revertedWithCustomError(mq, "InvalidShiftDay").withArgs(today - 2, today);
    await expect(mq.connect(mineOp).recordShift(today - 1, 3, 10, doc("x"))).to.emit(mq, "ShiftRecorded");
  });

  it("vượt giới hạn: từ chối ca làm lũy kế vượt hạn mức năm, trạng thái giữ nguyên; ghi đúng bằng hạn mức thì được", async function () {
    const { mq, mineOp, today } = await deploy();
    const year = yearOf(today);
    await mq.connect(mineOp).recordShift(today, 1, 700, doc("ca-1"));
    await expect(mq.connect(mineOp).recordShift(today, 2, 301, doc("ca-2")))
      .to.be.revertedWithCustomError(mq, "QuotaExceeded").withArgs(MINE, year, 700, 301, QUOTA);
    expect((await mq.producedIn(MINE, year))[0]).to.equal(700n);
    expect(await mq.shiftDocHash(MINE, today, 2)).to.equal(ethers.ZeroHash);
    await mq.connect(mineOp).recordShift(today, 2, 300, doc("ca-2"));
    expect((await mq.producedIn(MINE, year))[0]).to.equal(QUOTA);
  });
});

describe("MiningQuota – cảnh báo 90%", function () {
  it("phát QuotaWarning đúng một lần khi lũy kế chạm 90% hạn mức", async function () {
    const { mq, mineOp, today } = await deploy();
    const year = yearOf(today);
    await expect(mq.connect(mineOp).recordShift(today, 1, 899, doc("ca-1"))).not.to.emit(mq, "QuotaWarning");
    await expect(mq.connect(mineOp).recordShift(today, 2, 1, doc("ca-2")))
      .to.emit(mq, "QuotaWarning").withArgs(MINE, year, 900, QUOTA);
    await expect(mq.connect(mineOp).recordShift(today, 3, 50, doc("ca-3"))).not.to.emit(mq, "QuotaWarning");
    expect(await mq.producedIn(MINE, year)).to.deep.equal([950n, true]);
  });
});

describe("MiningQuota – sang năm mới", function () {
  it("yearOfDay đúng tại các mốc biên (năm nhuận, 31/12, 1/1, năm 2100 không nhuận)", async function () {
    const { mq } = await deploy();
    const cases = ["1970-01-01", "2000-02-29", "2024-02-29", "2024-12-31", "2026-12-31", "2027-01-01", "2100-02-28", "2100-03-01"];
    for (const iso of cases) {
      const day = Date.parse(iso + "T00:00:00Z") / 1000 / DAY;
      expect(await mq.yearOfDay(day)).to.equal(BigInt(iso.slice(0, 4)), iso);
    }
  });

  it("lũy kế về 0 khi sang năm; ca 3 ngày 31/12 ghi lúc 0h30 ngày 1/1 vẫn tính cho năm cũ; cảnh báo phát lại ở năm mới", async function () {
    const { mq, mineOp, today } = await deploy();
    const y = yearOf(today);
    await time.increaseTo(vnTime(y, 12, 31, 22));
    const dec31 = Number(await mq.currentDay());
    await mq.connect(mineOp).recordShift(dec31, 1, 400, doc("31-12-ca1"));
    await mq.connect(mineOp).recordShift(dec31, 2, 450, doc("31-12-ca2"));

    await time.increaseTo(vnTime(y + 1, 1, 1, 0, 30));
    const jan1 = Number(await mq.currentDay());
    expect(jan1).to.equal(dec31 + 1);
    await expect(mq.connect(mineOp).recordShift(dec31, 3, 100, doc("31-12-ca3")))
      .to.emit(mq, "QuotaWarning").withArgs(MINE, y, 950, QUOTA);
    // Năm cũ đã 950/1000 tấn, nhưng năm mới bắt đầu từ 0 nên ghi 950 tấn vẫn hợp lệ.
    await expect(mq.connect(mineOp).recordShift(jan1, 1, 950, doc("01-01-ca1")))
      .to.emit(mq, "ShiftRecorded").withArgs(MINE, y + 1, jan1, 1, 950, 950, doc("01-01-ca1"))
      .and.to.emit(mq, "QuotaWarning").withArgs(MINE, y + 1, 950, QUOTA);
    expect(await mq.producedIn(MINE, y)).to.deep.equal([950n, true]);
    expect(await mq.producedIn(MINE, y + 1)).to.deep.equal([950n, true]);
  });
});

describe("MiningQuota – đa chữ ký 2/3 điều chỉnh hạn mức", function () {
  it("một cán bộ đề xuất chưa đổi hạn mức; cán bộ thứ hai phê duyệt thì thực thi", async function () {
    const { mq, o1, o2 } = await deploy();
    await expect(mq.connect(o1).proposeQuotaChange(MINE, 1_500))
      .to.emit(mq, "ProposalCreated").withArgs(0, 0, MINE, 1_500, ethers.ZeroAddress, ethers.ZeroAddress, o1.address)
      .and.to.emit(mq, "ProposalApproved").withArgs(0, o1.address, 1);
    expect((await mq.getMine(MINE)).annualQuota).to.equal(QUOTA);
    await expect(mq.connect(o2).approve(0))
      .to.emit(mq, "QuotaChanged").withArgs(MINE, QUOTA, 1_500, 0);
    expect((await mq.getMine(MINE)).annualQuota).to.equal(1_500n);
    expect((await mq.getProposal(0)).executed).to.equal(true);
  });

  it("sai quyền / sai trạng thái: phê duyệt hai lần, người ngoài, đề xuất đã thực thi, đề xuất không tồn tại", async function () {
    const { mq, o1, o2, o3, outsider } = await deploy();
    await mq.connect(o1).proposeQuotaChange(MINE, 1_200);
    await expect(mq.connect(o1).approve(0))
      .to.be.revertedWithCustomError(mq, "AlreadyApproved").withArgs(0, o1.address);
    await expect(mq.connect(outsider).approve(0)).to.be.revertedWithCustomError(mq, "NotOfficer");
    await expect(mq.connect(outsider).proposeQuotaChange(MINE, 9_999)).to.be.revertedWithCustomError(mq, "NotOfficer");
    await mq.connect(o2).approve(0);
    await expect(mq.connect(o3).approve(0)).to.be.revertedWithCustomError(mq, "ProposalClosed").withArgs(0);
    await expect(mq.connect(o3).approve(7)).to.be.revertedWithCustomError(mq, "ProposalNotFound").withArgs(7);
    await expect(mq.connect(o1).proposeQuotaChange(MINE2, 1_200))
      .to.be.revertedWithCustomError(mq, "MineNotFound").withArgs(MINE2);
    await expect(mq.connect(o1).proposeQuotaChange(MINE, 0)).to.be.revertedWithCustomError(mq, "InvalidQuota");
  });

  it("đề xuất quá 3 ngày chưa đủ phê duyệt thì hết hạn", async function () {
    const { mq, o1, o2 } = await deploy();
    await mq.connect(o1).proposeQuotaChange(MINE, 1_200);
    await time.increase(3 * DAY + 1);
    await expect(mq.connect(o2).approve(0)).to.be.revertedWithCustomError(mq, "ProposalExpired").withArgs(0);
    expect((await mq.getMine(MINE)).annualQuota).to.equal(QUOTA);
  });

  it("không hạ hạn mức dưới sản lượng đã ghi; nâng hạn mức sau cảnh báo thì ghi tiếp được và cảnh báo lại ở ngưỡng mới", async function () {
    const { mq, o1, o2, mineOp, today } = await deploy();
    const year = yearOf(today);
    await mq.connect(mineOp).recordShift(today, 1, 950, doc("ca-1"));          // đã cảnh báo (95%)
    await mq.connect(o1).proposeQuotaChange(MINE, 900);
    await expect(mq.connect(o2).approve(0))
      .to.be.revertedWithCustomError(mq, "QuotaBelowProduced").withArgs(900, 950);

    await mq.connect(o1).proposeQuotaChange(MINE, 2_000);
    await mq.connect(o2).approve(1);
    expect(await mq.producedIn(MINE, year)).to.deep.equal([950n, false]);    // 47,5% < 90% -> mở lại cảnh báo
    await expect(mq.connect(mineOp).recordShift(today, 2, 850, doc("ca-2")))
      .to.emit(mq, "QuotaWarning").withArgs(MINE, year, 1_800, 2_000);
  });

  it("hạ hạn mức làm lũy kế chạm 90% thì cảnh báo ngay trong giao dịch phê duyệt", async function () {
    const { mq, o1, o2, mineOp, today } = await deploy();
    const year = yearOf(today);
    await mq.connect(mineOp).recordShift(today, 1, 850, doc("ca-1"));          // 85%: chưa cảnh báo
    await mq.connect(o1).proposeQuotaChange(MINE, 900);
    await expect(mq.connect(o2).approve(0))
      .to.emit(mq, "QuotaChanged").withArgs(MINE, QUOTA, 900, 0)
      .and.to.emit(mq, "QuotaWarning").withArgs(MINE, year, 850, 900);        // 94,4% sau khi hạ
    expect(await mq.producedIn(MINE, year)).to.deep.equal([850n, true]);
  });
});

describe("MiningQuota – rủi ro khóa và người vận hành (biện pháp ở lớp hợp đồng)", function () {
  it("kẻ chiếm 1 khóa cán bộ không tự nâng hạn mức được; mỏ vẫn bị chặn khi vượt hạn mức", async function () {
    const { mq, o3, mineOp, today } = await deploy();
    await mq.connect(o3).proposeQuotaChange(MINE, 1_000_000);               // o3 bị lộ khóa
    await expect(mq.connect(mineOp).recordShift(today, 1, 1_001, doc("x")))
      .to.be.revertedWithCustomError(mq, "QuotaExceeded");
    expect((await mq.getMine(MINE)).annualQuota).to.equal(QUOTA);
  });

  it("thay cán bộ lộ khóa bằng 2/3: cán bộ cũ mất quyền, đề xuất đang mở bị vô hiệu", async function () {
    const { mq, o1, o2, o3, newOfficer } = await deploy();
    await mq.connect(o3).proposeQuotaChange(MINE, 1_000_000);               // phê duyệt của khóa bị lộ (id 0)
    await mq.connect(o1).proposeOfficerReplacement(o3.address, newOfficer.address);
    await expect(mq.connect(o2).approve(1))
      .to.emit(mq, "OfficerReplaced").withArgs(o3.address, newOfficer.address, 1);
    expect(await mq.isOfficer(o3.address)).to.equal(false);
    expect(await mq.officers()).to.deep.equal([o1.address, o2.address, newOfficer.address]);
    expect(await mq.officerEpoch()).to.equal(1n);

    await expect(mq.connect(o3).proposeQuotaChange(MINE, 1)).to.be.revertedWithCustomError(mq, "NotOfficer");
    await expect(mq.connect(o1).approve(0)).to.be.revertedWithCustomError(mq, "ProposalStale").withArgs(0);
    await expect(mq.connect(o1).proposeOfficerReplacement(o2.address, o1.address))
      .to.be.revertedWithCustomError(mq, "AddressInUse").withArgs(o1.address);
  });

  it("đổi khóa vận hành của mỏ cần 2/3: một cán bộ không chiếm được quyền ghi; đủ 2/3 thì khóa mới ghi tiếp lũy kế cũ", async function () {
    const { mq, o1, o2, mineOp, mineOp2, outsider, today } = await deploy();
    await mq.connect(mineOp).recordShift(today, 1, 100, doc("ca-1"));
    await expect(mq.connect(outsider).proposeOperatorChange(MINE, outsider.address))
      .to.be.revertedWithCustomError(mq, "NotOfficer");
    await expect(mq.connect(o1).proposeOperatorChange(MINE, o2.address))
      .to.be.revertedWithCustomError(mq, "AddressInUse").withArgs(o2.address);   // không gán cán bộ làm mỏ
    await expect(mq.connect(o1).proposeOperatorChange(MINE, mineOp2.address))
      .to.emit(mq, "ProposalCreated").withArgs(0, 2, MINE, 0, mineOp.address, mineOp2.address, o1.address);
    // Mới 1/3: khóa cũ vẫn là khóa hợp lệ, khóa mới chưa ghi được.
    expect((await mq.getMine(MINE)).operator).to.equal(mineOp.address);
    await expect(mq.connect(mineOp2).recordShift(today, 2, 100, doc("ca-2")))
      .to.be.revertedWithCustomError(mq, "NotMineOperator");
    await expect(mq.connect(o2).approve(0))
      .to.emit(mq, "MineOperatorChanged").withArgs(MINE, mineOp.address, mineOp2.address, 0);
    await expect(mq.connect(mineOp).recordShift(today, 2, 100, doc("ca-2")))
      .to.be.revertedWithCustomError(mq, "NotMineOperator");
    await expect(mq.connect(mineOp2).recordShift(today, 2, 100, doc("ca-2")))
      .to.emit(mq, "ShiftRecorded").withArgs(MINE, yearOf(today), today, 2, 100, 200, doc("ca-2"));
  });

  it("đề xuất đổi khóa bị từ chối nếu địa chỉ mới đã được dùng trong lúc chờ phê duyệt", async function () {
    const { mq, o1, o2, mineOp, mineOp2 } = await deploy();
    await mq.connect(o1).proposeOperatorChange(MINE, mineOp2.address);
    await mq.connect(o2).registerMine(MINE2, mineOp2.address, QUOTA, LICENSE);  // mineOp2 thành mỏ khác
    await expect(mq.connect(o2).approve(0))
      .to.be.revertedWithCustomError(mq, "AddressInUse").withArgs(mineOp2.address);
    expect((await mq.getMine(MINE)).operator).to.equal(mineOp.address);
  });
});

describe("WeeklyMerkleAnchor – phương án so sánh (gom gốc Merkle theo tuần)", function () {
  async function deployAnchor() {
    const [, mineOp, outsider] = await ethers.getSigners();
    const anchor = await ethers.deployContract("WeeklyMerkleAnchor");
    await anchor.registerMine(MINE, mineOp.address, QUOTA);
    const today = Math.floor(((await time.latest()) + VN_OFFSET) / DAY);
    const weekStart = today - 7;
    const records: ShiftRecord[] = [];
    for (let d = 0; d < 7; d++)
      for (let s = 1; s <= 3; s++)
        records.push({ day: weekStart + d, shift: s, amount: 50n, docHash: doc(`ca-${d}-${s}`) });
    return { anchor, mineOp, outsider, today, weekStart, records, leaves: records.map(shiftLeaf) };
  }

  it("neo gốc tuần và chứng minh một ca thuộc tuần bằng Merkle proof; proof sai thì bị từ chối", async function () {
    const { anchor, mineOp, outsider, today, weekStart, records, leaves } = await deployAnchor();
    const root = merkleRoot(leaves);
    await expect(anchor.connect(outsider).anchorWeek(weekStart, root, 1_050))
      .to.be.revertedWithCustomError(anchor, "NotMineOperator");
    await expect(anchor.connect(mineOp).anchorWeek(today - 6, root, 1_050))
      .to.be.revertedWithCustomError(anchor, "WeekNotFinished").withArgs(today - 6, today);
    await anchor.connect(mineOp).anchorWeek(weekStart, root, 1_050);
    await expect(anchor.connect(mineOp).anchorWeek(weekStart, root, 1_050))
      .to.be.revertedWithCustomError(anchor, "WeekAlreadyAnchored");

    const r = records[10];
    expect(await anchor.verifyShift(MINE, weekStart, r.day, r.shift, r.amount, r.docHash, merkleProof(leaves, 10))).to.equal(true);
    expect(await anchor.verifyShift(MINE, weekStart, r.day, r.shift, 49n, r.docHash, merkleProof(leaves, 10))).to.equal(false);
    expect(await anchor.verifyShift(MINE, weekStart, r.day, r.shift, r.amount, r.docHash, merkleProof(leaves, 11))).to.equal(false);
  });

  it("không chặn được vượt hạn mức tức thời: chỉ phát hiện QuotaBreachDetected sau khi tuần đã khai thác", async function () {
    const { anchor, mineOp, weekStart, leaves } = await deployAnchor();
    const year = yearOf(weekStart);
    await expect(anchor.connect(mineOp).anchorWeek(weekStart, merkleRoot(leaves), 1_050))
      .to.emit(anchor, "QuotaBreachDetected").withArgs(MINE, year, 1_050, QUOTA);
    expect(await anchor.producedIn(MINE, year)).to.equal(1_050n);                // vượt hạn mức nhưng đã được ghi
  });
});
