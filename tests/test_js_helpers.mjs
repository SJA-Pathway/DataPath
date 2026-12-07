import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { rolling, slope } from "../site/public/js/datapath.js";

describe("slope()", () => {
  it("computes positive, flat, negative, and single-value slopes", () => {
    assert.equal(slope([1, 3, 5, 7]), 2);
    assert.equal(slope([4, 4, 4]), 0);
    assert.equal(slope([7, 5, 3, 1]), -2);
    assert.equal(slope([5]), 0);
  });
});

describe("rolling()", () => {
  it("computes trailing rolling averages including partial windows and single values", () => {
    assert.deepEqual(rolling([1, 2, 3, 4], 3), [1, 1.5, 2, 3]);
    assert.deepEqual(rolling([5], 3), [5]);
    assert.deepEqual(rolling([2, 4, 6], 1), [2, 4, 6]);
  });
});
