// D20 — HCBS / personal-care overlap. Home- and community-based service hours billed for a
// beneficiary on a date that falls INSIDE a recorded inpatient/SNF stay for that beneficiary. The
// bene cannot be at home receiving aide services and admitted to a facility on the same day, so the
// HCBS line is improper on its face. Medicaid-specific (HCBS waivers are Medicaid-only).
// The admission and discharge dates themselves are not flagged: the beneficiary may have been at home
// for part of those days (HHS OIG, OEI-07-06-00620). A transfer day, when one stay ends and the next
// begins, is flagged, as in that report.
// HCBS/personal-care HCPCS: T1019/T1020 (personal care per 15-min/per-diem), S5125 (attendant care),
// S5130/S5135 (homemaker), G0156 (HHA aide). The inpatient-stay feed comes from the payer's own
// institutional claims / ADT, surfaced as ctx.inpatientStays: beneId → every recorded stay
// (overlay-merged in buildContext).

const HCBS = new Set(["T1019", "T1020", "S5125", "S5130", "S5135", "G0156"]);

// The stay that makes home care on `dos` implausible, or undefined. No discharge date = still admitted.
function stayCovering(stays, dos) {
  const endsAfter = (s) => !s.dischargeDate || s.dischargeDate > dos;
  return (
    stays.find((s) => s.admitDate < dos && endsAfter(s)) ||
    (stays.some((s) => s.admitDate === dos && endsAfter(s))
      ? stays.find((s) => s.admitDate < dos && s.dischargeDate === dos)
      : undefined)
  );
}

export const detector = {
  id: "D20",
  tier: 1,
  scheme: "hcbs-overlap",
  label: "HCBS / inpatient overlap",
  cat: "edit",
  needsJudgment: false,
  run(claims, ctx) {
    const stays = ctx.inpatientStays;
    if (!stays || !stays.size) return [];
    const findings = [];
    for (const c of claims) {
      const status = c.adjudication && c.adjudication.status;
      if (status === "denied" || status === "reversed") continue;
      const beneStays = stays.get(c.beneId);
      if (!beneStays) continue;
      for (const l of c.lines || []) {
        if (!HCBS.has(l.hcpcs)) continue;
        const stay = stayCovering(beneStays, l.dosFrom);
        if (!stay) continue;
        findings.push({
          detectorId: "D20",
          npi: c.billingNpi,
          scheme: "hcbs-overlap",
          claimIds: [c.claimId],
          citation: {
            rule: `HCBS service ${l.hcpcs} billed during inpatient stay ${stay.admitDate}–${stay.dischargeDate}${l.dosFrom === stay.dischargeDate ? " (transferred to another stay that day)" : ""}`,
            ruleVersion: ctx.quarter,
            hcpcs: l.hcpcs,
            dos: l.dosFrom,
            computed: l.dosFrom,
            threshold: stay.dischargeDate,
          },
          exposureUsd: l.allowedAmount || 0,
          evidence: {
            beneId: c.beneId,
            admitDate: stay.admitDate,
            dischargeDate: stay.dischargeDate,
            facilityNpi: stay.facilityNpi,
            note: "Beneficiary was inpatient on the HCBS date of service — home-based aide hours cannot have been rendered.",
          },
        });
      }
    }
    return findings;
  },
};
