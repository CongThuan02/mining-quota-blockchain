// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DayCalendar – quy đổi thời gian khối sang ngày/năm theo giờ Việt Nam (UTC+7)
/// @dev "day" = số ngày kể từ 1970-01-01 theo giờ Việt Nam.
library DayCalendar {
    uint256 internal constant TZ_OFFSET = 7 hours;

    function dayOf(uint256 timestamp) internal pure returns (uint32) {
        return uint32((timestamp + TZ_OFFSET) / 1 days);
    }

    /// @notice Năm dương lịch của một ngày (thuật toán civil_from_days của H. Hinnant).
    function yearOf(uint32 day) internal pure returns (uint16) {
        uint256 z = uint256(day) + 719468;
        uint256 era = z / 146097;
        uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;                // 0 = tháng 3 ... 11 = tháng 2
        return uint16(yoe + era * 400 + (mp >= 10 ? 1 : 0));
    }
}
