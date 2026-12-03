# Security

Chess Arena is a hackathon project. It is **not audited**, and stakes run on
**X Layer testnet** with test USDT that has no cash value. Do not use it with
real funds.

## What you trust

| Part | Trust |
|---|---|
| Escrow contract | Holds both stakes. Settlement and refunds pay only the two players, minus a fee that is 0% now and capped at 3% |
| Referee key | **Trusted.** It signs who won. A stolen or dishonest referee could declare the wrong winner |
| Contract owner | Can change the referee, the allowed tokens, the fee (up to 3%), the refund timeout and the MoveCheck address |
| Game server | Runs the clocks, checks king safety and submits transactions |
| MoveCheck (TapeOut, X Layer mainnet) | Public and readable by anyone. It checks movement rules, not king safety |
| TapeRelay | Carries ciphertext for private messages |
| Privy | Holds the embedded wallets. Players can export their key |

If no result is settled, either player can return both stakes one day after the
match started by calling `refundExpired`.

## Private messages

Messages sent over TapeRelay are sealed in the browser. When the other player is
not on TapeRelay yet, messages go through the game server and the chat says so.
The Arena group chat is open and not encrypted.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Send a direct message
to [@ChessArenaHQ](https://x.com/ChessArenaHQ) with the steps to reproduce it.
