# The live solver 5.40

What the app asks at every decision. It is added to the unchanged source of solver 5.39 (`build.sh`), as `mwcli --live540`.

| File | Content |
|---|---|
| `game540.hpp` | cards, table rules (the same as `app/engine`), and how a situation is described |
| `policy540.hpp` | the file with the learned strategy, `live540.dat` |
| `live540.hpp` | the live mode: replays the hand, works out what the opponents can hold, plays the hand to its end, mixes the choices |
| `learn540.hpp`, `train540.cpp` | how the strategy was learned (only for making a release) |
| `look540.cpp`, `match540.cpp` | looking at the strategy, matches between solvers (only for measuring) |

Tests: `tests/solver`. All numbers are estimates.
