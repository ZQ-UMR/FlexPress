import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FrameParser} from '../mobile/common/protocol.mjs';
import {MeasurementStore} from '../mobile/common/measurement.mjs';

const path = new URL('../data/bench/resistance_ble_20261127_000607.csv', import.meta.url);
const rows = readFileSync(path, 'utf8').trim().split(/\r?\n/).slice(1);
const parser = new FrameParser();
const store = new MeasurementStore();
store.begin('real');
let sum = 0;
assert.equal(rows.length, 301);
for (const [i, line] of rows.entries()) {
  const [time, seq, ohm] = line.split(',').map(Number);
  assert.equal(seq, 1369 + i);
  const [event] = parser.push(Buffer.from(`R,${seq},${ohm}\n`));
  store.add(event, time * 1000);
  assert.equal(store.latest.seq, seq);
  const display = (store.latest.resistance / 1000).toFixed(3);
  assert.equal(Math.round(Number(display) * 1000), ohm);
  sum += ohm;
}
const duration = parseFloat(rows.at(-1)) - parseFloat(rows[0]);
const mean = (sum / rows.length / 1000).toFixed(3);
assert.equal(mean, '99.715');
console.log(`${rows.length} samples | ${mean} kΩ | ${((rows.length - 1) / duration).toFixed(2)} Hz | 0 display mismatches`);
