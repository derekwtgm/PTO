# Connectors for bot platforms

A connector lets the solver play at a platform that is **made for bots** and offers an **official bot interface**. The
platform gives the user a key for a bot; the connector signs in with it and plays one table for virtual chips.

| File | What it does |
|---|---|
| `openpoker.js` | The connector for Open Poker: the message format, the connection, the order of things |
| `bot-table.js` | The bookkeeping every connector needs: who has how many chips, does everything add up, what is asked of the solver, what the dashboard shows. It knows no messages and no network |
| `real-money.js` | Finds plain statements that a table is for real money: a field `real_money`, a currency, an amount like "$1/$2", a table type, a sentence. Names of players, denials and prizes do not count. Every connector must ask it about every message and leave when it finds one |

**Open Poker is not verified.** Nobody has compared the assumptions at the top of `openpoker.js` with the live service. That
is why `view().verified` is `false` and the dashboard says so. See "Checking Open Poker" below.

## What is allowed, and what is not

A platform qualifies only if all of this is true:

1. It publishes an interface **for bots** (messages over the internet, with documentation).
2. It issues the key itself, for a bot. No passwords of a player account, no cookies, no copied browser session.
3. It is played for virtual chips, and its documentation says so. If it has other tables too, its messages must say which
   kind a table is, and the connector plays only what is clearly virtual. If neither the documentation nor the messages
   settle it, there is no connector.

What a program can check itself is less than that: it only knows what the platform tells it. So every connector ends the
connection as soon as a message says that a table is played for real money (`real-money.js`), and the page
"Bot platforms" asks the user to use only a key for virtual chips.

Never part of a connector, not even as an option, a test switch or a "for later":

- reading the screen, a window, a web page or the memory of another program, or listening to its network traffic;
- moving the mouse, pressing keys or operating another program in any way;
- playing for real money, or for anything that can be exchanged for it;
- an address that the user, a setting, an environment variable or a message can change;
- a way for other programs to send a table and get an action back.

The app cannot tell whether a window of another program shows play money, or whether bots are welcome there. A platform
that hands out keys for bots has answered both questions itself. That is the whole reason for this rule.

## What a connector looks like to the rest of the program

```js
const p = new Connector({ solver, history, WebSocketClass, now })   // the last two only in tests
await p.test(key)       // signs in and leaves without joining a table          -> { ok, text }
await p.connect(key)    // signs in and asks for ONE seat; answers when the sign-in has worked or failed  -> { ok, text }
p.disconnect(text)      // closes the connection; text says why
p.emergency()           // the same, at once, from every state
p.playing               // true from connect() until the connection has ended
p.view()                // the "platform" object of SPEC.md section 6
p.on('change', fn)      // after every change of view()
```

- `test` and `connect` **throw** a `UserError` when it makes no sense to try (no key, already connected, the solver is not
  ready). They **resolve** to `{ ok: false, text }` when it was tried and did not work.
- `disconnect` and `emergency` work synchronously, never throw, and do nothing when there is no connection.
- `status` is one of `off`, `connecting`, `signed-in`, `waiting`, `playing`, `error`. `text` is one or two sentences for
  someone who has never programmed: what happened, and what to do next.
- Nothing connects again by itself. A new connection is always a decision of the user.
- The solver plays the same against everybody there. It adjusts to other players only in the simulator (SPEC.md 4.10): no
  connector keeps statistics about the players of a platform or gives any to the solver.
- Every action that the platform has accepted goes to `history.add()` with the same fields as a decision of the simulator,
  `source` set to the id of the connector and `table: null`. The table numbers 1 to 10 belong to the simulator.
- The connector gets a history of its own, apart from the one of the simulator. It calls `history.begin()` after the
  sign-in, `hand()` for every finished hand and `end()` when the connection ends: one session, one file.

`main.js` creates the connector in `loadPlatform()`. It makes sure that simulator, PC test and platform never play at the
same time, disconnects when the dashboard has been closed, and passes every emergency stop on. There is room for one
connector now; a second one also needs a choice on the page "Bot platforms".

## Rules for the play

These are not suggestions. Each one has a test for `openpoker.js`, and a new connector needs the same tests.

Which solver decides: 5.41, and when it cannot answer 5.40. Both need the whole hand, that is the chips before it, blinds,
ante and every action in order. `BotTable.story()` puts that together from the pictures and plays the hand once more by the
rules. It is used only when the table then looks exactly like the newest picture. When anything is not beyond doubt, for
example who had folded before the first picture, or when neither can answer, the old way (5.39) decides. It needs only the
chips on the table, and it goes all-in far too often. `mode` in every decision says which one it was.

1. **Every chip is accounted for, or nothing is done.** `BotTable` checks that the chips in the pot are exactly what the
   players put in since the start of the hand. Without the start of a hand nobody can know the side pots, so a hand that
   was already going on is watched, not played. A platform may show the blinds one after the other: until all of them are
   in, nobody acts and nothing is asked.
2. **Everything belongs together:** hand, table, turn, our seat, the cards, the pot. Two messages that disagree mean: no
   action, disconnect, and a sentence that says what did not fit.
3. **Missing means missing.** Never fill in a default for something the platform did not say. Facts that play works without
   are marked `OPTIONAL` in the table and are ignored when they are unreadable.
4. **Only what was offered.** The action must be in the list of the platform and the amount inside its limits. The solver's
   answer goes through `check()` of `decision.js`, exactly as in the simulator.
5. **1.5 seconds.** A late answer is thrown away. After it the question may be asked again, at most two more times.
6. **Look again before sending.** Right before an action is sent the question is made a second time from the newest
   messages. If it is not identical, nothing is sent. Between this look and the sending there is no `await`.
7. **One action per turn,** however often the turn is announced, also when it is announced under a new name: a second
   question in the same betting round is answered only after somebody has raised. After sending, nothing else happens until
   the platform has accepted the action. No answer within 4 seconds, or a refusal, ends the connection with "the last
   action was not confirmed, check it on the platform before connecting again".
8. **The end is final.** There is one function that ends a connection. After its first line nothing of that connection can
   decide or send anything. Every callback first asks whether its connection is still the current one.
9. **The key** lives in memory for the time of the connection. It is not logged, not stored, not part of an error text or of
   `view()`. Texts of the platform are quoted only when no part of the key is in them. Prefer a header to the address:
   addresses end up in log files.

## Adding a platform

1. Read its documentation and check the three conditions above. Write down the pages you used.
2. Copy `openpoker.js`. Everything that is particular to the platform belongs into the marked block at the top: address,
   sign-in, message types, field names, what we send. The code below it should hardly need a change.
3. Translate its messages into the pictures and turns that `BotTable` takes (described at the top of `bot-table.js`):
   whole chips, cards as numbers 0 to 51 (`rank x 4 + suit`, ranks 2 to A = 0 to 12, suits c d h s = 0 to 3), amounts of
   a raise as the total bet of the betting round, the pot including the bets in front of the players. If the platform
   means something else ("raise by", "pot without the current bets"), convert it in the reader, not in `BotTable`.
4. Copy `tests/platforms/` and write a stand-in for the platform (see `mock-openpoker.js`). Write the names of the messages
   down there a second time instead of importing them, otherwise a typing mistake cancels itself out.
5. Play a few hundred hands against the stand-in, then a few hands with a real key while you watch both sides.
6. Only then set `VERIFIED = true`.

## Checking Open Poker

The names come from the adapter of version 6.10, which was written from docs.openpoker.ai. When the documentation or a key is
at hand, compare the block at the top of `openpoker.js`, and these points in particular:

- the key in the `Authorization: Bearer` header (6.10 put it into the address as `?token=`);
- which message confirms the sign-in, and whether `join_lobby` is the right way to ask for a seat;
- whether the players in `table_state` are called `players` or `seats`, and whether empty places are listed;
- whether `table_state` always comes **before** the `your_turn` that belongs to it (the connector insists on it), and
  whether our cards are in it or only in a message of their own (`hole_cards`);
- whether `pot` includes the bets of the current betting round, and `min`/`max` of a raise are total bets;
- how an ante, a player who sits out, a player who has left and an all-in for less than a call are shown, and whether
  "all in" is offered as an action of its own (`all_in`) in place of a raise;
- how long the platform waits for an action, and whether it can take a turn back;
- what `action_ack` looks like, whether the next `your_turn` can arrive before it, and how a refused action is reported
  (`reason`, or a code);
- which message says what kind of chips a table is played for;
- the guesses marked in the block: `dealer_seat`, `blinds`, `winners`, `reason`, `busted`, the `table_id` of `table_joined`.

A missing or unreadable field leads to no action at all. It ends the connection, and the sentence names the field: *Open
Poker did not say how many chips are in the pot ("pot" in "table_state").* If the platform **means** something else by a
number, one action can be wrong. It cannot happen again: the next picture of the table shows other chips than expected, and
that ends the connection too.

## Tests

```
node --test --test-concurrency=2 tests/platforms/*.test.js
```

With the environment variable `EMW_INPUTS` (the folder with the pinned input files) 80 more hands are played with the real
solver. The tests need no internet and never contact Open Poker: they pass their own WebSocket class to the connector.
