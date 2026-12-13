type Check = { checkId: string; status: string };
const failing = (status: string) => status === "fail" || status === "warn";
const missing = (status: string) => status === "not_measured" || status === "error";
export function compareChecks(before: Check[], after: Check[]) {
  const previous = new Map(before.map((c) => [c.checkId, c.status]));
  const counts = { Fixed: 0, "Still failing": 0, New: 0, "Still not measured": 0 };
  const flips: { checkId: string; from: string; to: string }[] = [];
  for (const { checkId, status } of after) {
    const from = previous.get(checkId);
    if (!from) continue;
    if (failing(from) && failing(status)) counts["Still failing"]++;
    else if (missing(from) && missing(status)) counts["Still not measured"]++;
    else if (failing(from) && status === "pass") {
      counts.Fixed++;
      flips.push({ checkId, from, to: status });
    } else if (from === "pass" && failing(status)) {
      counts.New++;
      flips.push({ checkId, from, to: status });
    }
  }
  return { counts, flips };
}
