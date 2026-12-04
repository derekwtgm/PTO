"""EightMax Test Workbench 0.37.0 Milestone 5: INDEPENDENT ICM REFERENCE (developer utility; end users need nothing of this).

Computes Malmuth-Harville ICM equities with EXACT rational arithmetic (fractions.Fraction) by plain recursion over finishing orders,
written separately from src/icm.js (which uses floating point and a subset dynamic programme). Writes
examples/icm/icm-reference-0370m5.json: for each case the stacks, the prizes, every equity as an exact fraction "p/q" and as a decimal.
tests/icm-0370m5.test.cjs compares src/icm.js with it (absolute difference below 1e-9 of the prize pool).

    python tools/icm-reference-0370m5.py            (rewrites the JSON)
    python tools/icm-reference-0370m5.py --check    (exit 1 if the JSON differs from a fresh computation)
"""
import json, sys
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'examples' / 'icm' / 'icm-reference-0370m5.json'

def equities(stacks, prizes):
    live = [i for i, s in enumerate(stacks) if s > 0]
    eq = [Fraction(0)] * len(stacks)
    def walk(left, place, prob):
        if not left:
            return
        total = sum(stacks[i] for i in left)
        for i in left:
            p = prob * Fraction(stacks[i], total)
            if place < len(prizes):
                eq[i] += p * prizes[place]
            walk([j for j in left if j != i], place + 1, p)
    walk(live, 0, Fraction(1))
    return eq

CASES = [
    ('three players, 50/30/20', [5000, 3000, 2000], [50, 30, 20]),
    ('heads-up, winner takes all', [3, 1], [100]),
    ('heads-up, two prizes', [7000, 3000], [65, 35]),
    ('equal stacks, four players, three prizes', [2500, 2500, 2500, 2500], [50, 30, 20]),
    ('bubble: four players, three paid', [4000, 3000, 2000, 1000], [500, 300, 200]),
    ('final table: six players, three paid', [6200, 4100, 3300, 2500, 1500, 400], [500, 300, 200]),
    ('eight-max, four paid, one short stack', [9000, 5000, 4000, 3500, 3000, 2500, 2000, 1000], [400, 300, 200, 100]),
    ('short-handed with an eliminated seat', [0, 4000, 0, 3000, 3000], [60, 40]),
    ('winner takes all equals chip share', [1200, 800, 500, 300, 200], [1000]),
    ('custom 55.5 / 30 / 14.5 of 777', [3000, 3000, 2000, 1000, 1000, 500], [432, 233, 112]),
    ('tiny stack', [10000, 10000, 1], [70, 30]),
    ('all prizes equal (everybody gets the same)', [5000, 1000, 1000], [100, 100, 100]),
]

def build():
    cases = []
    for name, stacks, prizes in CASES:
        eq = equities(stacks, prizes)
        cases.append({'name': name, 'stacks': stacks, 'prizes': prizes, 'equities': [str(e.numerator) + '/' + str(e.denominator) for e in eq], 'decimal': [float(e) for e in eq], 'sum': str(sum(eq))})
    return {'format': 'eightmax-icm-reference', 'version': 1, 'model': 'Malmuth-Harville', 'arithmetic': 'exact rationals (Python fractions)', 'cases': cases}

if __name__ == '__main__':
    data = build(); text = json.dumps(data, indent=1) + '\n'
    if '--check' in sys.argv:
        ok = OUT.exists() and OUT.read_text(encoding='utf-8') == text
        print('ICM reference', 'matches' if ok else 'DIFFERS'); sys.exit(0 if ok else 1)
    OUT.write_text(text, encoding='utf-8', newline='\n') if sys.version_info >= (3, 10) else OUT.write_text(text, encoding='utf-8')
    print('Wrote', OUT.relative_to(ROOT), len(data['cases']), 'cases')
