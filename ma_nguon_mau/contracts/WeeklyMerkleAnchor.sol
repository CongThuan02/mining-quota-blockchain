// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {DayCalendar} from "./DayCalendar.sol";

/// @title WeeklyMerkleAnchor – PHƯƠNG ÁN SO SÁNH (Phần C3), không phải hợp đồng chính
/// @notice Mỏ gom các bản ghi ca trong tuần thành một gốc Merkle và neo 1 lần/tuần.
///         Rẻ hơn nhiều nhưng KHÔNG chặn được vượt hạn mức tức thời: sản lượng đã khai thác
///         xong mới được neo, nên hợp đồng chỉ có thể phát hiện vượt hạn mức sau khi xảy ra.
/// @dev Lá Merkle = keccak256(bytes.concat(keccak256(abi.encode(day, shift, amount, docHash)))),
///      ghép cặp có sắp xếp (tương thích OpenZeppelin MerkleProof).
///      Tổng tuần do mỏ khai, kiểm toán phải tự cộng các lá ngoài chuỗi để đối chiếu.
contract WeeklyMerkleAnchor {
    struct Mine {
        address operator;
        uint64 annualQuota;
        bool exists;
    }

    struct Week {
        bytes32 root;
        uint64 total;
    }

    address public immutable regulator;
    mapping(bytes32 => Mine) private _mines;
    mapping(address => bytes32) public mineOf;
    mapping(bytes32 => mapping(uint32 => Week)) private _weeks;          // mineId => ngày đầu tuần => gốc
    mapping(bytes32 => mapping(uint16 => uint64)) public producedIn;     // mineId => năm => lũy kế

    event MineRegistered(bytes32 indexed mineId, address indexed operator, uint64 annualQuota);
    event WeekAnchored(bytes32 indexed mineId, uint32 indexed weekStartDay, bytes32 root, uint64 weekTotal, uint64 produced);
    event QuotaBreachDetected(bytes32 indexed mineId, uint16 indexed year, uint64 produced, uint64 annualQuota);

    error NotRegulator();
    error NotMineOperator();
    error InvalidInput();
    error WeekAlreadyAnchored(bytes32 mineId, uint32 weekStartDay);
    error WeekNotFinished(uint32 weekStartDay, uint32 today);

    constructor() {
        regulator = msg.sender;
    }

    function registerMine(bytes32 mineId, address operator, uint64 annualQuota) external {
        if (msg.sender != regulator) revert NotRegulator();
        if (mineId == bytes32(0) || operator == address(0) || annualQuota == 0) revert InvalidInput();
        if (_mines[mineId].exists || mineOf[operator] != bytes32(0)) revert InvalidInput();
        _mines[mineId] = Mine(operator, annualQuota, true);
        mineOf[operator] = mineId;
        emit MineRegistered(mineId, operator, annualQuota);
    }

    /// @notice Neo gốc Merkle của 7 ngày bắt đầu từ weekStartDay (chỉ sau khi tuần kết thúc).
    function anchorWeek(uint32 weekStartDay, bytes32 root, uint64 weekTotal) external {
        bytes32 mineId = mineOf[msg.sender];
        if (mineId == bytes32(0)) revert NotMineOperator();
        if (root == bytes32(0) || weekTotal == 0) revert InvalidInput();
        uint32 today = DayCalendar.dayOf(block.timestamp);
        if (uint256(weekStartDay) + 7 > today) revert WeekNotFinished(weekStartDay, today);
        if (_weeks[mineId][weekStartDay].root != bytes32(0)) revert WeekAlreadyAnchored(mineId, weekStartDay);

        uint16 year = DayCalendar.yearOf(weekStartDay);
        uint64 produced = producedIn[mineId][year] + weekTotal;
        producedIn[mineId][year] = produced;
        _weeks[mineId][weekStartDay] = Week(root, weekTotal);
        emit WeekAnchored(mineId, weekStartDay, root, weekTotal, produced);

        // Không thể từ chối: sản lượng đã khai thác. Chỉ phát hiện sau sự việc.
        uint64 quota = _mines[mineId].annualQuota;
        if (produced > quota) emit QuotaBreachDetected(mineId, year, produced, quota);
    }

    function getWeek(bytes32 mineId, uint32 weekStartDay) external view returns (Week memory) {
        return _weeks[mineId][weekStartDay];
    }

    /// @notice Kiểm toán chứng minh một bản ghi ca nằm trong gốc tuần đã neo.
    function verifyShift(
        bytes32 mineId,
        uint32 weekStartDay,
        uint32 day,
        uint8 shift,
        uint64 amount,
        bytes32 docHash,
        bytes32[] calldata proof
    ) external view returns (bool) {
        bytes32 root = _weeks[mineId][weekStartDay].root;
        if (root == bytes32(0)) return false;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(day, shift, amount, docHash))));
        return MerkleProof.verifyCalldata(proof, root, leaf);
    }
}
