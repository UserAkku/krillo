type Check = { checkId: string; status: string };
const failing = (status: string) => status === "fail" || status === "warn";
const missing = (status: string) => status === "not_measured" || status === "error";
export function compareChecks(before: Check[], after: Check[]) {
  const previous = new Map(before.map((c) => [c.checkId, c.status]));
  const counts = {
    Fixed: 0,
    "Still passing": 0,
    "Still failing": 0,
    New: 0,
    "Still not measured": 0,
    "Did not apply": 0,
  };
  const flips: { checkId: string; from: string; to: string }[] = [];
  const current = new Map(after.map((c) => [c.checkId, c.status]));
  for (const checkId of new Set([...previous.keys(), ...current.keys()])) {
    const from = previous.get(checkId) ?? "not_measured";
    const to = current.get(checkId) ?? "not_measured";
    if (to === "pass") counts[from === "pass" ? "Still passing" : "Fixed"]++;
    else if (failing(to)) counts[failing(from) ? "Still failing" : "New"]++;
    else if (to === "not_applicable") counts["Did not apply"]++;
    // As in pillar summaries, lab-only info has no field measurement.
    else counts["Still not measured"]++;

    if ((to === "pass" && from !== "pass") ||
        (failing(to) && !failing(from)) ||
        (missing(to) && !missing(from))) {
      flips.push({ checkId, from, to });
    }
  }
  return { counts, flips };
}
