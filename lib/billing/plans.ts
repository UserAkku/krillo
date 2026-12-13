export const PLANS = {
  report: {
    name: "Krillo Report",
    description: "Keep one report and compare it with later scans.",
    grants: ["report", "monitoring"],
    monitoringDays: 30,
  },
  monitoring: {
    name: "Krillo Monitoring",
    description: "Unlimited comparison history for one site and 100 scans a day.",
    grants: ["monitoring"],
  },
} as const;

export type Plan = keyof typeof PLANS;
