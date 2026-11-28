import test from "node:test";
import assert from "node:assert/strict";
import { readMarker, formatElapsed } from "../src/media.ts";

function row(sync, generation, sequence) {
  const code = (sync << 20) | (generation << 16) | sequence;
  const data = new Uint8ClampedArray(192 * 4);
  for (let cell = 0; cell < 24; cell++) {
    const bit = (code >>> (23 - cell)) & 1;
    for (let x = cell * 8; x < cell * 8 + 8; x++) {
      data.set([bit ? 201 : 38, bit ? 204 : 45, bit ? 200 : 40, 255], x * 4);
    }
  }
  return data;
}
test("an H.264-decoded marker carries generation and full 16-bit sequence", () => {
  for (const [generation, sequence] of [
    [0, 0],
    [1, 1],
    [15, 65535],
    [3, 4096],
    [7, 316],
  ]) {
    assert.deepEqual(readMarker(row(10, generation, sequence)), {
      generation,
      sequence,
    });
  }
});
test("a wrong sync prefix or truncated frame cannot report an input", () => {
  assert.equal(readMarker(row(9, 8, 2)), null);
  assert.equal(readMarker(new Uint8ClampedArray(128)), null);
});
test("labels keep milliseconds, seconds and long waits legible", () => {
  assert.equal(formatElapsed(319.6), "320 ms");
  assert.equal(formatElapsed(3027), "3.03 s");
  assert.equal(formatElapsed(313100), "5m 13s");
});
