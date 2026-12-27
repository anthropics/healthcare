import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSource } from "./sources.js";

test("after-death findings cite the deceased-individual provision", () => {
  const source = resolveSource({
    detectorId: "D3",
    citation: { computed: "2026-02-01", threshold: "2026-01-01" },
    evidence: { signal: "after-death", dod: "2026-01-01" },
  });
  assert.match(source.authority, /1874\(f\)/);
  assert.equal(source.url, "https://www.ssa.gov/OP_Home/ssact/title18/1874.htm#:~:text=A%20deceased%20individual");
  assert.deepEqual(source.highlight, ["2026-02-01", "2026-01-01"]);
});

test("revoked-provider findings do not attribute every revocation to noncompliance", () => {
  const source = resolveSource({
    detectorId: "D10",
    citation: { computed: "2026-01-01", threshold: "2026-02-01" },
    evidence: { revocationReason: "Felony conviction" },
  });
  assert.equal(source.authority, "42 CFR § 424.535 — revocation of enrollment in the Medicare program");
  assert.equal(source.url, "https://www.ecfr.gov/current/title-42/chapter-IV/subchapter-B/part-424/subpart-D/section-424.535");
  assert.match(source.locator, /Felony conviction/);
});
