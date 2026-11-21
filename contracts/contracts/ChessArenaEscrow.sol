// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @notice A TapeOut processor contract (TAP-02 §6). eval runs a combinational circuit for one beat.
interface ITapeOutProcessor {
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
}

/// @title Chess Arena escrow
/// @notice Two players lock the same stake in USDT, USD₮0 or USDC. The game is played off-chain
/// under a referee that checks every move (with the TapeOut MoveCheck circuit). The prize moves
/// only with the referee's EIP-712 signature over the result and the hash of the full game.
/// Safety exits: the creator can cancel before anyone joins, and if a live match is never
/// settled, either player can take their stake back after `settleTimeout`.
contract ChessArenaEscrow is EIP712, ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;

    enum Status { None, Open, Live, Settled, Cancelled, Refunded }
    enum Outcome { None, WhiteWins, BlackWins, Draw }

    struct Match {
        address token;
        uint96 stake;
        address white;
        address black;
        Status status;
        uint64 startedAt;
    }

    bytes32 public constant RESULT_TYPEHASH = keccak256("Result(bytes32 matchId,uint8 outcome,bytes32 gameHash)");
    /// @notice A player's signed "put my stake into this match". It lets the arena submit the deposit
    /// and pay the gas, while the money can only ever go into exactly the match, colour and amount signed.
    bytes32 public constant DEPOSIT_TYPEHASH =
        keccak256("Deposit(bytes32 matchId,address player,address token,uint96 stake,bool asWhite,uint256 deadline)");
    uint16 public constant MAX_FEE_BPS = 300; // 3%, a hard cap the owner can never exceed

    mapping(bytes32 => Match) public matches;
    mapping(address => bool) public allowedToken;
    address public referee;
    address public treasury;
    uint16 public feeBps = 0; // no fee at launch; winners only if one is ever set (draws are always refunded in full)
    uint64 public settleTimeout = 1 days;

    /// @notice The TapeOut MoveCheck circuit: a processor contract and circuit id on X Layer.
    address public moveCheckCpu;
    uint256 public moveCheckId;

    event MatchCreated(bytes32 indexed id, address indexed creator, address token, uint256 stake, bool creatorWhite);
    event MatchJoined(bytes32 indexed id, address indexed joiner, address white, address black);
    event MatchCancelled(bytes32 indexed id);
    event MatchSettled(bytes32 indexed id, Outcome outcome, bytes32 gameHash, address winner, uint256 payout, uint256 fee);
    event MatchRefunded(bytes32 indexed id);
    event RefereeChanged(address referee);
    event TokenAllowed(address token, bool allowed);
    event FeeChanged(uint16 feeBps, address treasury);
    event SettleTimeoutChanged(uint64 settleTimeout);
    event MoveCheckChanged(address cpu, uint256 id);

    error TokenNotAllowed();
    error BadStake();
    error MatchExists();
    error NotOpen();
    error NotLive();
    error OwnMatch();
    error NotCreator();
    error NotPlayer();
    error BadOutcome();
    error BadSignature();
    error TooEarly();
    error BadConfig();
    error Expired();
    error WrongSide();

    constructor(address owner_, address referee_, address treasury_, address[] memory tokens)
        EIP712("ChessArena", "1")
        Ownable(owner_)
    {
        if (referee_ == address(0) || treasury_ == address(0)) revert BadConfig();
        referee = referee_;
        treasury = treasury_;
        for (uint256 i = 0; i < tokens.length; i++) {
            allowedToken[tokens[i]] = true;
            emit TokenAllowed(tokens[i], true);
        }
    }

    // ---------------- players ----------------

    /// @param id the match id (keccak256 of the arena's match code, e.g. "CA-7F3K9Q")
    function createMatch(bytes32 id, address token, uint96 stake, bool asWhite) external nonReentrant {
        _create(id, msg.sender, token, stake, asWhite);
    }

    function joinMatch(bytes32 id) external nonReentrant {
        _join(id, msg.sender);
    }

    /// @notice Gasless deposit: anyone (in practice the arena) submits a player's signed Deposit.
    /// The first deposit for an id opens the match; the second, for the other colour, starts it.
    function depositFor(bytes32 id, address player, address token, uint96 stake, bool asWhite, uint256 deadline, bytes calldata signature)
        external
        nonReentrant
    {
        if (block.timestamp > deadline) revert Expired();
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(DEPOSIT_TYPEHASH, id, player, token, stake, asWhite, deadline)));
        if (ECDSA.recover(digest, signature) != player) revert BadSignature();
        Match storage m = matches[id];
        if (m.status == Status.None) return _create(id, player, token, stake, asWhite);
        if (m.token != token || m.stake != stake) revert BadStake();
        if (asWhite != (m.white == address(0))) revert WrongSide();
        _join(id, player);
    }

    function _create(bytes32 id, address player, address token, uint96 stake, bool asWhite) internal {
        if (!allowedToken[token]) revert TokenNotAllowed();
        if (stake == 0) revert BadStake();
        Match storage m = matches[id];
        if (m.status != Status.None) revert MatchExists();
        m.token = token;
        m.stake = stake;
        m.status = Status.Open;
        if (asWhite) m.white = player;
        else m.black = player;
        IERC20(token).safeTransferFrom(player, address(this), stake);
        emit MatchCreated(id, player, token, stake, asWhite);
    }

    function _join(bytes32 id, address player) internal {
        Match storage m = matches[id];
        if (m.status != Status.Open) revert NotOpen();
        if (player == m.white || player == m.black) revert OwnMatch();
        if (m.white == address(0)) m.white = player;
        else m.black = player;
        m.status = Status.Live;
        m.startedAt = uint64(block.timestamp);
        IERC20(m.token).safeTransferFrom(player, address(this), m.stake);
        emit MatchJoined(id, player, m.white, m.black);
    }

    /// @notice Returns the creator's stake if nobody joined. The creator can do it, and so can the
    /// referee (when the creator leaves the room), but the money only ever goes back to the creator.
    function cancelMatch(bytes32 id) external nonReentrant {
        Match storage m = matches[id];
        if (m.status != Status.Open) revert NotOpen();
        address creator = m.white == address(0) ? m.black : m.white;
        if (msg.sender != creator && msg.sender != referee) revert NotCreator();
        m.status = Status.Cancelled;
        IERC20(m.token).safeTransfer(creator, m.stake);
        emit MatchCancelled(id);
    }

    /// @notice Pays out a finished match. Anyone may submit the referee's signature
    /// (the arena server does it right after the game; a player can do it too).
    function settle(bytes32 id, Outcome outcome, bytes32 gameHash, bytes calldata signature) external nonReentrant {
        Match storage m = matches[id];
        if (m.status != Status.Live) revert NotLive();
        if (outcome == Outcome.None || uint8(outcome) > uint8(Outcome.Draw)) revert BadOutcome();
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(RESULT_TYPEHASH, id, uint8(outcome), gameHash)));
        if (ECDSA.recover(digest, signature) != referee) revert BadSignature();

        m.status = Status.Settled;
        IERC20 token = IERC20(m.token);
        uint256 stake = m.stake;
        if (outcome == Outcome.Draw) {
            token.safeTransfer(m.white, stake);
            token.safeTransfer(m.black, stake);
            emit MatchSettled(id, outcome, gameHash, address(0), stake, 0);
            return;
        }
        address winner = outcome == Outcome.WhiteWins ? m.white : m.black;
        uint256 pot = stake * 2;
        uint256 fee = (pot * feeBps) / 10_000;
        token.safeTransfer(winner, pot - fee);
        if (fee > 0) token.safeTransfer(treasury, fee);
        emit MatchSettled(id, outcome, gameHash, winner, pot - fee, fee);
    }

    /// @notice If a live match is never settled (for example the referee is down),
    /// either player can return both stakes after the timeout.
    function refundExpired(bytes32 id) external nonReentrant {
        Match storage m = matches[id];
        if (m.status != Status.Live) revert NotLive();
        if (msg.sender != m.white && msg.sender != m.black) revert NotPlayer();
        if (block.timestamp < m.startedAt + settleTimeout) revert TooEarly();
        m.status = Status.Refunded;
        IERC20(m.token).safeTransfer(m.white, m.stake);
        IERC20(m.token).safeTransfer(m.black, m.stake);
        emit MatchRefunded(id);
    }

    // ---------------- TapeOut ----------------

    /// @notice Checks a move with the TapeOut MoveCheck circuit on chain.
    /// @param inputs the 277 packed input bits (board, side, from, to, castling, en passant), TAP-02 LSB-first
    /// @return ok whether the move follows the movement rules; outputs the raw circuit outputs
    function checkMove(bytes calldata inputs) external view returns (bool ok, bytes memory outputs) {
        if (moveCheckCpu == address(0)) revert BadConfig();
        outputs = ITapeOutProcessor(moveCheckCpu).eval(moveCheckId, inputs);
        ok = outputs.length > 0 && (uint8(outputs[0]) & 1) == 1;
    }

    // ---------------- views ----------------

    function depositDigest(bytes32 id, address player, address token, uint96 stake, bool asWhite, uint256 deadline) external view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(DEPOSIT_TYPEHASH, id, player, token, stake, asWhite, deadline)));
    }

    function resultDigest(bytes32 id, Outcome outcome, bytes32 gameHash) external view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(RESULT_TYPEHASH, id, uint8(outcome), gameHash)));
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // ---------------- owner ----------------

    function setReferee(address r) external onlyOwner {
        if (r == address(0)) revert BadConfig();
        referee = r;
        emit RefereeChanged(r);
    }

    function setToken(address token, bool allowed) external onlyOwner {
        allowedToken[token] = allowed;
        emit TokenAllowed(token, allowed);
    }

    function setFee(uint16 bps, address treasury_) external onlyOwner {
        if (bps > MAX_FEE_BPS || treasury_ == address(0)) revert BadConfig();
        feeBps = bps;
        treasury = treasury_;
        emit FeeChanged(bps, treasury_);
    }

    function setSettleTimeout(uint64 t) external onlyOwner {
        if (t < 1 hours || t > 30 days) revert BadConfig();
        settleTimeout = t;
        emit SettleTimeoutChanged(t);
    }

    function setMoveCheck(address cpu, uint256 id) external onlyOwner {
        moveCheckCpu = cpu;
        moveCheckId = id;
        emit MoveCheckChanged(cpu, id);
    }
}
