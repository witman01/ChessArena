// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev A 6-decimal stablecoin for tests (like USDT / USDC on X Layer).
contract MockStable is ERC20 {
    constructor(string memory name_, string memory symbol_) ERC20(name_, symbol_) {}
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

/// @dev Stands in for a TapeOut processor: returns preset outputs for eval.
contract MockProcessor {
    bytes public out;
    function setOut(bytes calldata o) external { out = o; }
    function eval(uint256, bytes calldata) external view returns (bytes memory) { return out; }
}
