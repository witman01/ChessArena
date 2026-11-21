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

/// @dev Test USDT for X Layer testnet: 6 decimals, minted by the arena's faucet, and the arena escrow
/// may move it without a separate approve (so a deposit is one signature and no gas). Real USDT on
/// mainnet needs a normal approve instead; the escrow itself is the same.
contract TestUSDT is ERC20 {
    address public immutable minter;
    address public escrow;
    constructor(address minter_) ERC20("Test USDT", "tUSDT") { minter = minter_; }
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { require(msg.sender == minter, "minter only"); _mint(to, amount); }
    function setEscrow(address e) external { require(msg.sender == minter && escrow == address(0), "once"); escrow = e; }
    function allowance(address owner, address spender) public view override returns (uint256) {
        return spender == escrow && escrow != address(0) ? type(uint256).max : super.allowance(owner, spender);
    }
}
