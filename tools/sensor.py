"""Summarize the supplied CSV files using only the Python standard library."""
import csv
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1] / "data" / "sensor"


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        next(stream)  # START TIME
        return list(csv.DictReader(stream))


def resistance(path):
    rows = read(path)
    voltage = [float(row["VOLTAGE(V)"]) for row in rows]
    current = [float(row["CURRENT(A)"]) for row in rows]
    assert len(rows) == 21 and min(voltage) == -1 and max(voltage) == 1
    # Least-squares fit I = kV + b, reporting 1/k in kΩ.
    x0, y0 = mean(voltage), mean(current)
    cov = sum((x-x0)*(y-y0) for x, y in zip(voltage, current))
    return sum((x-x0)**2 for x in voltage) / cov / 1000


print("R–t | samples | rate (Hz) | min / max (MΩ)")
for n in range(1, 6):
    rows = read(ROOT / "R-t" / f"group_4_{n}.csv")
    t = [float(row["TIME(sec)"]) for row in rows]
    assert all(a < b for a, b in zip(t, t[1:]))
    r = [float(row["VALUE"])/1e6 for row in rows]
    print(n, len(t), round((len(t)-1)/(t[-1]-t[0]), 2), round(min(r), 3), round(max(r), 3))

print("I–V | unloaded / loaded (kΩ) | drop (%)")
drops = []
for n in range(1, 6):
    a, b = (resistance(ROOT / "I-V" / f"4-{n}-{state}.csv") for state in (1, 2))
    drops.append(100*(a-b)/a)
    print(n, round(a, 3), round(b, 3), round(drops[-1], 2))
print(f"Mean paired drop: {mean(drops):.2f}%")
assert round(mean(drops), 2) == 64.20
