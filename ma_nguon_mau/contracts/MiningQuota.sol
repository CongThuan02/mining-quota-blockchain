// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {DayCalendar} from "./DayCalendar.sol";

/// @title MiningQuota – theo dõi sản lượng khai thác theo hạn mức năm của giấy phép (Đề 7)
/// @notice Dữ liệu giả. Trên chuỗi chỉ lưu mã định danh mỏ, số liệu sản lượng và mã băm chứng từ;
///         phiếu cân, biên bản ca, thông tin cán bộ/người lao động lưu ngoài chuỗi.
/// @dev Vai trò:
///      - Cán bộ quản lý (3 người, cố định khi triển khai): cấp hạn mức khi đăng ký mỏ;
///        điều chỉnh hạn mức, đổi địa chỉ vận hành của mỏ và thay cán bộ bằng đa chữ ký 2/3.
///      - Mỏ (mỗi mỏ một địa chỉ vận hành): ghi sản lượng theo ca.
///      - Kiểm toán: chỉ đọc (hàm view, sự kiện) – không cần quyền ghi.
///      Ngày được tính theo giờ Việt Nam (UTC+7): day = (timestamp + 7h) / 86400.
contract MiningQuota {
    // ------------------------------------------------------------------ hằng số
    uint8 public constant OFFICER_COUNT = 3;
    uint8 public constant THRESHOLD = 2;                 // 2 trên 3 cán bộ
    uint256 public constant WARNING_PERCENT = 90;        // cảnh báo khi lũy kế >= 90% hạn mức
    uint8 public constant SHIFTS_PER_DAY = 3;
    uint32 public constant MAX_LATE_DAYS = 1;            // cho phép ghi trễ tối đa 1 ngày (ca 3 kết thúc sau nửa đêm)
    uint64 public constant PROPOSAL_TTL = 3 days;

    // ------------------------------------------------------------------ dữ liệu
    struct Mine {
        address operator;      // địa chỉ vận hành của mỏ (ghi sản lượng)
        uint64 annualQuota;    // hạn mức năm, đơn vị: tấn
        bool exists;
        bytes32 licenseHash;   // keccak256 của bản giấy phép (lưu ngoài chuỗi)
    }

    struct YearStat {
        uint64 produced;       // sản lượng lũy kế trong năm, đơn vị: tấn
        bool warned;           // đã phát cảnh báo 90% trong năm này chưa
    }

    enum ProposalKind { ChangeQuota, ReplaceOfficer, ChangeOperator }

    struct Proposal {
        ProposalKind kind;
        uint8 approvals;
        bool executed;
        uint32 epoch;          // phiên bản danh sách cán bộ lúc tạo đề xuất
        uint64 deadline;
        bytes32 mineId;        // ChangeQuota, ChangeOperator
        uint64 newQuota;       // ChangeQuota
        address oldAccount;    // ReplaceOfficer: cán bộ cũ; ChangeOperator: địa chỉ vận hành cũ
        address newAccount;    // ReplaceOfficer: cán bộ mới; ChangeOperator: địa chỉ vận hành mới
    }

    address[3] private _officers;
    mapping(address => bool) public isOfficer;
    uint32 public officerEpoch;                          // tăng mỗi lần thay cán bộ -> vô hiệu đề xuất cũ

    mapping(bytes32 => Mine) private _mines;             // mineId => Mine
    mapping(address => bytes32) public mineOf;           // operator => mineId
    bytes32[] private _mineIds;
    mapping(bytes32 => mapping(uint16 => YearStat)) private _yearStats;     // mineId => năm => lũy kế
    mapping(bytes32 => mapping(uint256 => bytes32)) private _shiftDocs;     // mineId => (day*4+shift) => băm chứng từ

    Proposal[] private _proposals;
    mapping(uint256 => mapping(address => bool)) public hasApproved;

    // ------------------------------------------------------------------ sự kiện
    event MineRegistered(bytes32 indexed mineId, address indexed operator, uint64 annualQuota, bytes32 licenseHash, address indexed by);
    event MineOperatorChanged(bytes32 indexed mineId, address indexed oldOperator, address indexed newOperator, uint256 proposalId);
    event ShiftRecorded(bytes32 indexed mineId, uint16 indexed year, uint32 day, uint8 shift, uint64 amount, uint64 produced, bytes32 docHash);
    event QuotaWarning(bytes32 indexed mineId, uint16 indexed year, uint64 produced, uint64 annualQuota);
    event ProposalCreated(uint256 indexed id, ProposalKind kind, bytes32 indexed mineId, uint64 newQuota, address oldAccount, address newAccount, address indexed proposer);
    event ProposalApproved(uint256 indexed id, address indexed officer, uint8 approvals);
    event QuotaChanged(bytes32 indexed mineId, uint64 oldQuota, uint64 newQuota, uint256 indexed proposalId);
    event OfficerReplaced(address indexed oldOfficer, address indexed newOfficer, uint256 indexed proposalId);

    // ------------------------------------------------------------------ lỗi tùy biến
    error InvalidOfficers();
    error NotOfficer();
    error NotMineOperator();
    error InvalidAddress();
    error AddressInUse(address account);
    error MineExists(bytes32 mineId);
    error MineNotFound(bytes32 mineId);
    error InvalidMineId();
    error InvalidQuota();
    error ZeroAmount();
    error ZeroDocHash();
    error InvalidShift(uint8 shift);
    error InvalidShiftDay(uint32 day, uint32 today);
    error ShiftAlreadyRecorded(bytes32 mineId, uint32 day, uint8 shift);
    error QuotaExceeded(bytes32 mineId, uint16 year, uint64 produced, uint64 amount, uint64 annualQuota);
    error QuotaBelowProduced(uint64 newQuota, uint64 produced);
    error ProposalNotFound(uint256 id);
    error ProposalClosed(uint256 id);
    error ProposalExpired(uint256 id);
    error ProposalStale(uint256 id);
    error AlreadyApproved(uint256 id, address officer);

    modifier onlyOfficer() {
        if (!isOfficer[msg.sender]) revert NotOfficer();
        _;
    }

    constructor(address[3] memory officers_) {
        for (uint256 i = 0; i < OFFICER_COUNT; i++) {
            address o = officers_[i];
            if (o == address(0) || isOfficer[o]) revert InvalidOfficers();
            isOfficer[o] = true;
            _officers[i] = o;
        }
    }

    // ------------------------------------------------------------------ đăng ký mỏ (1 cán bộ)

    /// @notice Đăng ký mỏ và cấp hạn mức năm ban đầu theo giấy phép (giấy phép gốc lưu ngoài chuỗi).
    function registerMine(bytes32 mineId, address operator, uint64 annualQuota, bytes32 licenseHash)
        external
        onlyOfficer
    {
        if (mineId == bytes32(0)) revert InvalidMineId();     // 0 dùng làm giá trị "chưa gắn mỏ" trong mineOf
        if (_mines[mineId].exists) revert MineExists(mineId);
        if (annualQuota == 0) revert InvalidQuota();
        _requireFreeOperator(operator);
        _mines[mineId] = Mine(operator, annualQuota, true, licenseHash);
        mineOf[operator] = mineId;
        _mineIds.push(mineId);
        emit MineRegistered(mineId, operator, annualQuota, licenseHash, msg.sender);
    }

    // ------------------------------------------------------------------ ghi sản lượng (mỏ)

    /// @notice Mỏ ghi sản lượng một ca. Từ chối nếu lũy kế năm vượt hạn mức.
    /// @param day   số ngày kể từ 1970-01-01 theo giờ Việt Nam (xem currentDay())
    /// @param shift ca 1..3
    /// @param amount sản lượng ca, đơn vị: tấn
    /// @param docHash keccak256 của biên bản ca/phiếu cân (lưu ngoài chuỗi)
    function recordShift(uint32 day, uint8 shift, uint64 amount, bytes32 docHash) external {
        bytes32 mineId = mineOf[msg.sender];
        if (mineId == bytes32(0)) revert NotMineOperator();
        if (shift == 0 || shift > SHIFTS_PER_DAY) revert InvalidShift(shift);
        if (amount == 0) revert ZeroAmount();
        if (docHash == bytes32(0)) revert ZeroDocHash();
        uint32 today = currentDay();
        if (day > today || today - day > MAX_LATE_DAYS) revert InvalidShiftDay(day, today);

        uint256 key = _shiftKey(day, shift);
        if (_shiftDocs[mineId][key] != bytes32(0)) revert ShiftAlreadyRecorded(mineId, day, shift);

        Mine storage m = _mines[mineId];
        uint16 year = yearOfDay(day);                   // năm lấy theo ngày của ca -> sang năm mới lũy kế tự về 0
        YearStat storage ys = _yearStats[mineId][year];
        uint64 produced = ys.produced + amount;
        if (produced > m.annualQuota) revert QuotaExceeded(mineId, year, ys.produced, amount, m.annualQuota);

        ys.produced = produced;
        _shiftDocs[mineId][key] = docHash;
        emit ShiftRecorded(mineId, year, day, shift, amount, produced, docHash);

        if (!ys.warned && _reachedWarning(produced, m.annualQuota)) {
            ys.warned = true;
            emit QuotaWarning(mineId, year, produced, m.annualQuota);
        }
    }

    // ------------------------------------------------------------------ đa chữ ký 2/3

    /// @notice Cán bộ đề xuất điều chỉnh hạn mức năm; người đề xuất được tính là 1 phê duyệt.
    function proposeQuotaChange(bytes32 mineId, uint64 newQuota) external onlyOfficer returns (uint256 id) {
        _mineOrRevert(mineId);
        if (newQuota == 0) revert InvalidQuota();
        id = _createProposal(ProposalKind.ChangeQuota, mineId, newQuota, address(0), address(0));
    }

    /// @notice Cán bộ đề xuất thay một cán bộ (ví dụ khi lộ khóa).
    function proposeOfficerReplacement(address oldOfficer, address newOfficer) external onlyOfficer returns (uint256 id) {
        if (!isOfficer[oldOfficer]) revert NotOfficer();
        if (newOfficer == address(0)) revert InvalidAddress();
        if (isOfficer[newOfficer] || mineOf[newOfficer] != bytes32(0)) revert AddressInUse(newOfficer);
        id = _createProposal(ProposalKind.ReplaceOfficer, bytes32(0), 0, oldOfficer, newOfficer);
    }

    /// @notice Cán bộ đề xuất đổi địa chỉ vận hành của mỏ (ví dụ khi mỏ báo lộ khóa).
    ///         Cần 2/3 để một cán bộ bị lộ khóa không chiếm được quyền ghi sản lượng của mỏ.
    function proposeOperatorChange(bytes32 mineId, address newOperator) external onlyOfficer returns (uint256 id) {
        Mine storage m = _mineOrRevert(mineId);
        _requireFreeOperator(newOperator);
        id = _createProposal(ProposalKind.ChangeOperator, mineId, 0, m.operator, newOperator);
    }

    /// @notice Cán bộ phê duyệt đề xuất; đủ 2 phê duyệt thì thực thi ngay.
    function approve(uint256 id) external onlyOfficer {
        if (id >= _proposals.length) revert ProposalNotFound(id);
        Proposal storage p = _proposals[id];
        if (p.executed) revert ProposalClosed(id);
        if (block.timestamp > p.deadline) revert ProposalExpired(id);
        if (p.epoch != officerEpoch) revert ProposalStale(id);
        _approve(id, p);
    }

    // ------------------------------------------------------------------ đọc (kiểm toán, giao diện)

    function officers() external view returns (address[3] memory) { return _officers; }

    function getMine(bytes32 mineId) external view returns (Mine memory) { return _mineOrRevert(mineId); }

    function mineCount() external view returns (uint256) { return _mineIds.length; }

    function mineIdAt(uint256 index) external view returns (bytes32) { return _mineIds[index]; }

    function producedIn(bytes32 mineId, uint16 year) external view returns (uint64 produced, bool warned) {
        YearStat storage ys = _yearStats[mineId][year];
        return (ys.produced, ys.warned);
    }

    function shiftDocHash(bytes32 mineId, uint32 day, uint8 shift) external view returns (bytes32) {
        return _shiftDocs[mineId][_shiftKey(day, shift)];
    }

    /// @notice Kiểm toán đối chiếu biên bản ca ngoài chuỗi với mã băm đã ghi.
    function verifyShiftDocument(bytes32 mineId, uint32 day, uint8 shift, bytes calldata document)
        external
        view
        returns (bool)
    {
        bytes32 h = _shiftDocs[mineId][_shiftKey(day, shift)];
        return h != bytes32(0) && h == keccak256(document);
    }

    function getProposal(uint256 id) external view returns (Proposal memory) {
        if (id >= _proposals.length) revert ProposalNotFound(id);
        return _proposals[id];
    }

    function proposalCount() external view returns (uint256) { return _proposals.length; }

    /// @notice Ngày hiện tại theo giờ Việt Nam (số ngày kể từ 1970-01-01).
    function currentDay() public view returns (uint32) {
        return DayCalendar.dayOf(block.timestamp);
    }

    /// @notice Năm dương lịch của một ngày.
    function yearOfDay(uint32 day) public pure returns (uint16) {
        return DayCalendar.yearOf(day);
    }

    // ------------------------------------------------------------------ nội bộ

    function _createProposal(ProposalKind kind, bytes32 mineId, uint64 newQuota, address oldAccount, address newAccount)
        private
        returns (uint256 id)
    {
        id = _proposals.length;
        _proposals.push(Proposal({
            kind: kind,
            approvals: 0,
            executed: false,
            epoch: officerEpoch,
            deadline: uint64(block.timestamp) + PROPOSAL_TTL,
            mineId: mineId,
            newQuota: newQuota,
            oldAccount: oldAccount,
            newAccount: newAccount
        }));
        emit ProposalCreated(id, kind, mineId, newQuota, oldAccount, newAccount, msg.sender);
        _approve(id, _proposals[id]);
    }

    function _approve(uint256 id, Proposal storage p) private {
        if (hasApproved[id][msg.sender]) revert AlreadyApproved(id, msg.sender);
        hasApproved[id][msg.sender] = true;
        p.approvals += 1;
        emit ProposalApproved(id, msg.sender, p.approvals);
        if (p.approvals >= THRESHOLD) _execute(id, p);
    }

    function _execute(uint256 id, Proposal storage p) private {
        p.executed = true;
        if (p.kind == ProposalKind.ChangeQuota) {
            Mine storage m = _mines[p.mineId];
            uint16 year = yearOfDay(currentDay());
            YearStat storage ys = _yearStats[p.mineId][year];
            if (p.newQuota < ys.produced) revert QuotaBelowProduced(p.newQuota, ys.produced);
            uint64 old = m.annualQuota;
            m.annualQuota = p.newQuota;
            emit QuotaChanged(p.mineId, old, p.newQuota, id);
            // Hạn mức mới làm đổi tỷ lệ lũy kế: hạ hạn mức tới ngưỡng thì cảnh báo ngay;
            // nâng hạn mức làm lũy kế xuống dưới 90% thì cho phép cảnh báo lại khi chạm ngưỡng mới.
            bool reached = _reachedWarning(ys.produced, p.newQuota);
            if (reached && !ys.warned) {
                ys.warned = true;
                emit QuotaWarning(p.mineId, year, ys.produced, p.newQuota);
            } else if (!reached && ys.warned) {
                ys.warned = false;
            }
        } else if (p.kind == ProposalKind.ChangeOperator) {
            // Địa chỉ mới có thể đã được dùng cho mỏ/cán bộ khác trong lúc chờ phê duyệt.
            _requireFreeOperator(p.newAccount);
            Mine storage m = _mines[p.mineId];
            address old = m.operator;
            delete mineOf[old];
            m.operator = p.newAccount;
            mineOf[p.newAccount] = p.mineId;
            emit MineOperatorChanged(p.mineId, old, p.newAccount, id);
        } else {
            // Cán bộ mới có thể đã được gán làm địa chỉ vận hành của mỏ trong lúc chờ phê duyệt.
            if (isOfficer[p.newAccount] || mineOf[p.newAccount] != bytes32(0)) revert AddressInUse(p.newAccount);
            for (uint256 i = 0; i < OFFICER_COUNT; i++) {
                if (_officers[i] == p.oldAccount) {
                    _officers[i] = p.newAccount;
                    break;
                }
            }
            isOfficer[p.oldAccount] = false;
            isOfficer[p.newAccount] = true;
            officerEpoch += 1;                          // mọi đề xuất đang mở trở thành vô hiệu
            emit OfficerReplaced(p.oldAccount, p.newAccount, id);
        }
    }

    function _requireFreeOperator(address operator) private view {
        if (operator == address(0)) revert InvalidAddress();
        if (isOfficer[operator] || mineOf[operator] != bytes32(0)) revert AddressInUse(operator);
    }

    function _mineOrRevert(bytes32 mineId) private view returns (Mine storage m) {
        m = _mines[mineId];
        if (!m.exists) revert MineNotFound(mineId);
    }

    function _reachedWarning(uint64 produced, uint64 quota) private pure returns (bool) {
        return uint256(produced) * 100 >= uint256(quota) * WARNING_PERCENT;
    }

    function _shiftKey(uint32 day, uint8 shift) private pure returns (uint256) {
        return uint256(day) * 4 + shift;
    }
}
