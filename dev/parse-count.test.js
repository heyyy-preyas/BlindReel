"use strict";

const assert = require("assert");
const { parseCount } = require("../content/capture.js");

const cases = [
  ["10.9K", 10900],
  ["10,9K", 10900],
  ["1.2M", 1200000],
  ["1,204", 1204],
  ["109", 109],
  ["6", 6],
  ["144", 144],
  ["and 10.9K others", 10900],
  ["12 likes", 12],
  ["1 like", 1],
  ["", null],
  ["   ", null],
  ["abc", null],
  ["9w", null],
  ["---", null],
  [null, null],
  [undefined, null]
];

let passed = 0;
for (const [input, expected] of cases) {
  const actual = parseCount(input);
  assert.strictEqual(actual, expected, `Expected parseCount(${JSON.stringify(input)}) === ${expected}, got ${actual}`);
  passed += 1;
}

console.log(`PASS: ${passed}/${cases.length} parseCount tests passed.`);
