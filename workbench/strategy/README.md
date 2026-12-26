# The learned strategies

What solver 5.41 and solver 5.40 have learned by playing against themselves. Each folder holds one file in compressed parts of at most 45 MB, because GitHub refuses files over 100 MB, and `parts.json` with its size and check sums.

To put a strategy together again you need only Node.js (from the folder `workbench` of the repository; in the ZIP with the strategy, from its top folder):

```
node tools/strategy.js unpack strategy/live541 live541.dat
```

Every part and the whole file are checked by SHA-256 on the way. The program `mwcli` looks for `live541.dat` and `live540.dat` in its own folder. The app takes only the files whose check sums stand in `tools/inputs.json`.

How `live541.dat` was learned, how long, and how good it was after every part of the learning stands in `solver/learned541.json`.
