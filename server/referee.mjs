// The referee's signature over a finished game, in the exact EIP-712 form that
// ChessArenaEscrow.settle() verifies. The game server signs; anyone can submit.
import { Wallet, keccak256, toUtf8Bytes, TypedDataEncoder } from 'ethers';

export const OUTCOME = { none: 0, white: 1, black: 2, draw: 3 };
export const RESULT_TYPES = { Result: [{ name: 'matchId', type: 'bytes32' }, { name: 'outcome', type: 'uint8' }, { name: 'gameHash', type: 'bytes32' }] };

/** On-chain match id for an arena match code such as "CA-7F3K9Q". */
export const matchKey = (code) => keccak256(toUtf8Bytes(code));
/** Commitment to the whole game: the moves in SAN, space separated. */
export const gameHash = (sanMoves) => keccak256(toUtf8Bytes(sanMoves.join(' ')));
export const domain = (chainId, verifyingContract) => ({ name: 'ChessArena', version: '1', chainId, verifyingContract });

/** winnerColor: 'w', 'b' or null for a draw */
export async function signResult(wallet, { chainId, contract }, code, winnerColor, sanMoves) {
  const outcome = winnerColor === 'w' ? OUTCOME.white : winnerColor === 'b' ? OUTCOME.black : OUTCOME.draw;
  const value = { matchId: matchKey(code), outcome, gameHash: gameHash(sanMoves) };
  const signature = await wallet.signTypedData(domain(chainId, contract), RESULT_TYPES, value);
  return { ...value, signature, digest: TypedDataEncoder.hash(domain(chainId, contract), RESULT_TYPES, value), referee: wallet.address };
}

export function refereeWallet(key) { return key ? new Wallet(key) : Wallet.createRandom(); }

/** The player's gasless "put my stake in" message, exactly as ChessArenaEscrow.depositFor() checks it. */
export const DEPOSIT_TYPES = {
  Deposit: [
    { name: 'matchId', type: 'bytes32' }, { name: 'player', type: 'address' }, { name: 'token', type: 'address' },
    { name: 'stake', type: 'uint96' }, { name: 'asWhite', type: 'bool' }, { name: 'deadline', type: 'uint256' },
  ],
};
/** Full EIP-712 typed data (eth_signTypedData_v4 form) for a deposit. Numbers are decimal strings. */
export function depositTypedData(chainId, contract, d) {
  return {
    domain: domain(chainId, contract),
    types: { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' }], ...DEPOSIT_TYPES },
    primaryType: 'Deposit',
    message: { matchId: d.matchId, player: d.player, token: d.token, stake: String(d.stake), asWhite: !!d.asWhite, deadline: String(d.deadline) },
  };
}
