export const PLANS = {
  report: {
    name: "Krillo Report",
    description: "Unlock one audit and monitor its host for 30 days.",
    grants: ["report", "monitoring"],
    monitoringDays: 30,
  },
  monitoring: {
    name: "Krillo Monitoring",
    description: "Access every audit for one monitored host.",
    grants: ["monitoring"],
  },
} as const;

export type Plan = keyof typeof PLANS;
