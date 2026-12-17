# EightMax private test environment • protocol v1

## Boundary

The dashboard owns Start, Pause, Resume, Stop and Emergency Stop. DesktopHost owns the lease, solver subprocesses, single-use tickets and the child window. The local screen profile launches EightMaxScreenTable.exe, which starts the bundled Node process running m69/environment.cjs. That process owns the poker game. This last boundary is the integration point for your future environment.

Use a local child process for this version. The adapter may later call your private application internally. Never send the DesktopHost token to the child. No custom executable, public Internet endpoint or arbitrary HWND is accepted. A new adapter requires a reviewed source change and a rebuilt package. There is no third-party profile or live mouse routing. Historical route names and file names ending in 538 are preserved for the desktop shell. Only the hash-pinned native/live539/mwcli.exe --live539 supplies live answers.

## Transport and lifecycle

Exchange one UTF-8 JSON object per line over redirected stdin/stdout. Flush a single reply for each request. Use stderr for diagnostics. Inputs are limited to 8192 characters, replies to 32768. Messages are serial across all selected tables. State changes only in response to accepted actions. No outgoing action queue, unsolicited updates or automatic retries. Leave state stationary during inactivity. Terminate on EOF. A fresh child receives a fresh session on every Start after reset. No persistence of unconfirmed commands.

- Opening request has v=1, op="open", session (UUID), count (1–10) and stacks (eight integers in hundredths of a BB, 210–1000000 each). All seats are simulated and controlled. Blinds 50/100, individual antes 10. Return one initial decision frame per table, ordered by table ID.
- The success reply has v=1, session equal to the request and frames, an array of the signed 32-bit integer arrays below. Every new hand must use a fresh deal. The reference adapter resets stacks each hand, uses a moving button and the simulator's independent rule audit.
- An action request has v=1, op="apply", session, table, id (positive, increasing within table), seat (0–7), action ("check", "call", "fold" or "raise"), amount (raise TO in chips, otherwise 0), expires (UTC milliseconds) and observed (complete last frame). Check the whole state for exact equality and enforce the deadline immediately before mutation. Reject duplicate, stale, wrong-seat or illegal requests. A short all-in is legal only at the player's maximum. An all-in call uses "call". Never act on another seat.
- After a successful action, return exactly one new frame in frames. Generate the receipt from the target's applied action and independent ledger. Advance to the next decision, running out all-in boards and dealing a new hand when necessary. Retain the receipt across that boundary. The screen window renders this reply. DesktopHost confirms by recapturing the window and the controller checks the actor, amount, pot and transition. Simply returning the command as an acknowledgement is insufficient.
- On an ambiguous outcome, fence the affected table and issue no more input. A terminal protocol error can return {"v":1,"error":"reason","frames":[]} and exit. This closes the shared window. A missing or mismatched receipt isolates the table. A lost process requires a fresh Start. Do not accept new work from a previous session.
- Pause and Stop invalidate outstanding host tickets and cancel solver workers. The interface is request-driven. No separate Pause message is needed, and no child may act autonomously while idle. The host uses monotonic time plus a 1500 ms limit including scheduler waits. Already dispatched messages are never replayed. Keep the child on the same clock. Allow 450 ms maximum for receipt capture, with action execution still subject to its original deadline.

## Decision frame

Each frame contains exactly 64 integers. Table numbers start at 1 and seat indices at 0. Monetary quantities are integer chips. Cards use 4 × rank index plus suit index, in ascending rank order 2 through Ace and suit order clubs, diamonds, hearts, spades. Only the acting hand is exposed.

| Index | Meaning |
|---|---|
| 0–5 | 69001, table, hand starting at 1, table action count starting at 0, street 0–3 preflop through river, acting seat |
| 6–9 | Minimum full raise-to or 0 if raising is closed, current bet, pot including all contributions, dealer seat |
| 10–11 | Acting hole cards |
| 12–16 | Board, padded on the right with 52 to five cards |
| 17–23 | Prior request ID, applied action code (1 check, 2 call, 3 fold, 4 raise), amount, prior hand, prior action count, prior street, prior acting seat. Initially all zero |
| 24–55 | For each seat in order, remaining stack, street bet, cumulative contribution including ante, folded flag 0/1 |
| 56–59 | Actual additional chips paid by prior action, monotonic game revision, prior all-in flag, successful rules audit flag 1 |
| 60–63 | Reserved zeros |

The Windows renderer packs 256 little-endian bytes followed by their SHA-256. The screen reader verifies the checksum, window PID and table identity on every read. This checks consistency, not cryptographic authorization. The host separately pins the renderer, Node binary and adapter. Do not expose a new client until its identity, authorization, seat policy, state mapping and target receipts have been tested.

## Native decision contract

The host sends space-separated integers followed by EOF. Fields are ID, actor, board length, current bet, minimum full raise-to or 0, two actor cards, visible board cards, then 8 × (stack, bet, total, folded). The 41-option suffix contains a 0/1 fold-response switch, eight descending prizes padded with zeros and eight four-weight vectors in seat order. Each range group weights TT+ or AQ/AK, remaining pairs, remaining suited hands and remaining offsuit hands. The dashboard accepts one group or eight groups separated by /, for example 100,85,65,40. Weights and prize units range from 0 to 10000. At least one weight per seat must be positive.

The JSON result includes build, id, type, amount, samples, exact, extended, utility, choices, continueEV, se and ms. A sample is one accepted joint deal, or one eligible combination for a heads-up river enumeration. Values are incremental chip EV or absolute ICM prize equity. continueEV describes the best non-fold choice. The reported standard error estimates sampling noise only. The response model assumes calls to the current level and optionally models opponent folds to a new raise using visible made-hand strength, draws and price. It does not search an entire future game tree. ICM ranks current survivors only. Ties split fractionally for the estimate. The actual table settles integer chips.

## Bring-up

1. From an extracted package run runtime\\node\\node.exe m69\\contract.cjs for the reference protocol tests. The module currently exports Environment.receive for direct tests. Preserve this export or adapt the test harness to your implementation.
2. Implement the protocol behind m69/environment.cjs on the 6.9 branch. Keep the fixture as a known-good control. For a native child update ScreenTable.cs, its build and the host identity pins as well.
3. Run the package workflow, verify frame checks and compare your target's own action logs with controller receipts. Run one table before 2, 5 and 10. Test missing replies, deadline expiry, disconnect, seat changes, worker failure and emergency shutdown.
4. If your application has asynchronous opponent moves, a single controlled seat, a network transport or restart recovery, add an explicit protocol revision and test the new semantics before enabling it. Version 1 assumes all eight seats are controlled and state remains frozen pending the next command.
