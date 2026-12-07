# EightMax Test Workbench 0.37.0 Milestone 6.1 local sustained and memory results

Both runs were recorded on December 6, 2026, on Windows x64 build 26300, Intel Core i7-13700F, 15.8 GiB RAM, and an RTX 4060 Ti. Windows reported 3840 × 2160 at 125% scaling. Both runs used Normal mouse speed (1,200 px/s). Results cover scripted decisions in bundled simulator windows.

## Option H, sustained at Normal speed

**FAIL, 2 of 4 passed.** The previous Milestone 6 local sustained run passed 0 of 4.

| Workload | Runner duration | Hands | Confirmed | Result |
| --- | ---: | ---: | ---: | --- |
| Eight-max tournament, one table | 611 s | 62 | 377 | Fail. Seating contradiction at hands 22 → 23 blocked recovery after focus loss and host outage. Gameplay-harness RSS slope 4.581 MB/min also failed. |
| Eight-max tournament, two tables | 604 s | 35 | 356 | Pass with one lost-click warning near the other table’s minimize/restore fault. Harness RSS slope 1.893 MB/min. |
| Six-max cash, one table | 604 s | 30 | 603 | Fail on memory alone. The cash hand target passed. Gameplay-harness RSS slope 4.777 MB/min by self-sampling and 4.256 MB/min by external sampling. |
| Six-max cash, two tables | 605 s | 16 | 353 | Pass. The previous fixture timeout did not recur. Harness RSS slope 1.916 MB/min. |

Across the four workloads, 1,689 actions were confirmed. The reports recorded zero incorrect actions, invalid wagers, misdirected presses, deadline misses, or host communication failures.

### Captured seating contradiction

The boundary trace `boundary-M1-1-t1-g5-h23-seating-contradiction.json` contains 48 trace entries, six frame records, and correlated simulator events. The generation-5 simulator event log and the tracker agree that seat 3 had 1,170 chips and seat 5 had 350 at hand 22 settlement. The simulator opened hand 23 at rendered revision 141 with seat 3 at 1,110 and seat 5 at 240, after blinds and antes. The first rejected observation identified hand 23 while carrying revision 140 and assigned zero chips to seat 3 and 1,110 to seat 5. The tracker refused it as a seating contradiction. This reproduces the earlier failure class on a different hand and seat. The evidence narrows investigation to the transition across rendering, capture, recognition, or seat mapping. It does not establish which layer introduced the mismatch.

## Option J, 20-minute memory test at Normal speed

**PASS with one gameplay warning.** The two-table eight-max tournament finished in 1,204 s with 87 completed hands and 703 confirmed actions. The harness RSS grew 16.8 MB against a 96.4 MB allowance, with a slope of 0.591 MB/min against the <2 MB/min limit. The independent process sampler measured 0.750 MB/min for the harness. All eight process records with enough samples passed. Six simulator window instances were too short-lived to judge.

One table 1 release around table 2’s minimize/restore fault produced no click. The simulator confirmed the action was not applied. The harness classified it as rejected and resumed the table without repeating the action. A separate unconfirmed operation was recorded. The run recorded zero incorrect actions, invalid wagers, misdirected presses, deadline misses, or host communication failures.

The longer two-table result confirms the local pass for that workload. The one-table memory failures and the captured seating contradiction remain open, as does the recurring fault-associated lost click.

## Diagnostic provenance

The source archives contain machine-local details and are retained locally. The table identifies the exact archives reviewed.

| Diagnostic | SHA-256 |
| --- | --- |
| `Milestone0.37.0-M6.1-20261206-185003-sustained.zip` | `4652a2340be34fcf8b03c9c5816ae2b76cdd30713cd72d9e6fa6e1c7179b61a9` |
| `Milestone0.37.0-M6.1-20261206-193903-memory.zip` | `891786a28bffcb765a792f4ec650b344f35c54e98cfb07c29a8f16e7768a9e8c` |

Related evidence: [Milestone 6 local acceptance](https://github.com/derekwtgm/PTO/blob/workbench-0370-milestone-6/EightMax-0.37.0-Milestone-6-Local-Acceptance.md) and [Milestone 6.1 exact-package CI](https://github.com/derekwtgm/PTO/actions/runs/47720783184).
