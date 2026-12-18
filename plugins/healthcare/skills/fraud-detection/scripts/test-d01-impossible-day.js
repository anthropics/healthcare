// Regression tests for D1 (impossible day). An MUE cap applies to a single
// beneficiary on a single date of service, so MAI 2/3 units must be summed
// per beneficiary — two patients each billed 1 unit under a cap of 1 is not
// a violation, while one patient billed 2 units is.
// Run: node --test scripts/test-d01-impossible-day.js
import assert from "node:assert/strict";
import test from "node:test";

import { detector } from "./d01-impossible-day.js";
import { gateFindings } from "./gate.js";

const ctx = {
  quarter: "2026q3",
  lob: "medicare",
  mue: { medicare: new Map([["99213", { mue: 1, mai: 3 }]]) },
};

const claim = (claimId, beneId, units, status = "paid") => ({
  claimId,
  renderingNpi: "1234567893",
  beneId,
  adjudication: { status },
  lines: [{ hcpcs: "99213", dosFrom: "2026-01-05", units, allowedAmount: 100 * units }],
});

test("units for different beneficiaries on the same day are not summed", () => {
  const findings = detector.run([claim("a", "bene-1", 1), claim("b", "bene-2", 1)], ctx);
  assert.equal(findings.length, 0);
});

test("units for the same beneficiary over the cap still flag, with beneId in evidence", () => {
  const claims = [claim("a", "bene-1", 1), claim("b", "bene-1", 1), claim("c", "bene-2", 1)];
  const findings = detector.run(claims, ctx);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].citation.computed, 2);
  assert.equal(findings[0].evidence.beneId, "bene-1");
  assert.deepEqual(findings[0].claimIds, ["a", "b"]);
  // The citation gate recomputes the same per-beneficiary sum and keeps it.
  const { kept, dropped } = gateFindings(findings, claims, ctx);
  assert.equal(kept.length, 1);
  assert.equal(dropped.length, 0);
});

test("a denied claim does not push the same beneficiary over the cap", () => {
  const findings = detector.run(
    [claim("a", "bene-1", 1), claim("b", "bene-1", 1, "denied")],
    ctx,
  );
  assert.equal(findings.length, 0);
});
