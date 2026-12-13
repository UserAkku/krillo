type Check = { checkId: string; status: string };
const failing = (status: string) => status === "fail" || status === "warn";
const missing = (status: string) => status === "not_measured" || status === "error";
export function compareChecks(before: Check[], after: Check[]) {
  const previous = new Map(before.map((c) => [c.checkId, c.status]));
  const counts = { Fixed: 0, "Still failing": 0, New: 0, "Still not measured": 0 };
  const flips: { checkId: string; from: string; to: string }[] = [];
  const current = new Map(after.map((c) => [c.checkId, c.status]));
  for (const checkId of new Set([...previous.keys(), ...current.keys()])) {
    const from = previous.get(checkId) ?? "not_measured";
    const to = current.get(checkId) ?? "not_measured";
    // The passing bucket includes unchanged passes, which never trigger mail.
    if (to === "pass") counts.Fixed++;
    else if (!failing(to)) counts["Still not measured"]++;
    else if (failing(from)) counts["Still failing"]++;
    else counts.New++;

    if ((to === "pass" && from !== "pass") ||
        (failing(to) && !failing(from)) ||
        (missing(to) && !missing(from))) {
      flips.push({ checkId, from, to });
    }
  }
  return { counts, flips };
}
