"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

type AuditRow = {
  id: string;
  url: string;
  hostname: string;
  faviconUrl: string | null;
  status: string;
  displayStatus: string;
  stalled: boolean;
  progress: number;
  overallScore: number;
  performanceScore: number;
  seoScore: number;
  securityScore: number;
  uxScore: number;
  accessibilityScore: number;
  technicalScore: number;
  targetTitle: string | null;
  techStack: Record<string, string> | null;
  isPublic: boolean;
  isGuest: boolean;
  createdAt: string;
  jobCompletedAt: string | null;
  issueCount: number;
};

type Props = {
  user: { name: string | null; email: string; plan: string; auditsToday: number; memberSince: string };
  audits: AuditRow[];
  stats: { total: number; avgScore: number; totalIssues: number; running: number };
};

function AuditCard({ audit, index }: { audit: AuditRow & { revision?: number }; index: number }) {
  const date = new Date(audit.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  const status = audit.displayStatus;

  return (
    <Link href={`/audit/${audit.id}`} className="dash-card">
      <div className="dash-card-main">
        <div className="dash-card-top">
          <h3 className="dash-host">{audit.hostname}</h3>
          {status === "complete" ? (
            <span className="dash-status done">Done</span>
          ) : status === "error" || status === "stalled" ? (
            <span className="dash-status bad">{status === "stalled" ? "Did not finish" : "Failed"}</span>
          ) : (
            <span className="dash-status live">Running {audit.progress}%</span>
          )}
        </div>
        <p className="dash-title">{audit.targetTitle || audit.url}</p>
        <div className="dash-meta">
          <span>{date}</span>
          {audit.issueCount > 0 && <span>{audit.issueCount} findings</span>}
          {(audit.revision ?? 0) > 0 && <span>{audit.revision === 1 ? "Revised" : `Revised ${audit.revision}`}</span>}
        </div>
      </div>
      {status === "complete" && (
        <div className="dash-score">
          <span className="dash-score-num">{audit.overallScore}</span>
          <span className="dash-score-lbl">score</span>
        </div>
      )}
    </Link>
  );
}

export function DashboardClient({ user, audits, stats }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "complete" | "running">("all");
  const [sortBy, setSortBy] = useState<"date" | "score">("date");

  const auditsWithRevisions = useMemo(() => {
    const urlGroups = new Map<string, AuditRow[]>();
    const chronologicalAudits = [...audits].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    chronologicalAudits.forEach((audit) => {
      const group = urlGroups.get(audit.url) || [];
      group.push(audit);
      urlGroups.set(audit.url, group);
    });

    return audits.map((audit) => {
      const group = urlGroups.get(audit.url) || [];
      const revisionIndex = group.findIndex((a) => a.id === audit.id);
      return { ...audit, revision: revisionIndex > 0 ? revisionIndex : 0 };
    });
  }, [audits]);

  const filtered = useMemo(() => {
    let list = auditsWithRevisions;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((a) => {
        const matchHost = a.hostname.toLowerCase().startsWith(q);
        const matchTitle = (a.targetTitle ?? "").toLowerCase().split(/\s+/).some((w) => w.startsWith(q));
        return matchHost || matchTitle;
      });
    }
    if (filter === "complete") list = list.filter((a) => a.displayStatus === "complete");
    if (filter === "running") list = list.filter((a) => ["running", "pending"].includes(a.displayStatus));
    if (sortBy === "score") list = [...list].sort((a, b) => b.overallScore - a.overallScore);
    return list;
  }, [auditsWithRevisions, search, filter, sortBy]);

  const initials = user.name
    ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : user.email[0].toUpperCase();

  return (
    <section className="band dash">
      <div className="wrap">
        <div className="dash-head">
          <div className="dash-id">
            <span className="dash-avatar">{initials}</span>
            <div>
              <h1 className="dash-name">{user.name ?? "Your audits"}</h1>
              <p className="dash-email">{user.email}</p>
            </div>
          </div>
          <Link className="btn" href="/#audit">New audit</Link>
        </div>

        <div className="grid3 four dash-stats">
          {[
            { label: "Audits", value: stats.total },
            { label: "Average score", value: stats.avgScore },
            { label: "Findings", value: stats.totalIssues },
            { label: "Today", value: `${user.auditsToday}/10` },
          ].map((stat, i) => (
            <div className="cell" key={stat.label}>
              <div className="n">0{i + 1}</div>
              <p className="dash-stat-num">{stat.value}</p>
              <p className="dash-stat-lbl">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="dash-tools">
          <div className="field dash-search">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your audits"
              aria-label="Search your audits"
            />
          </div>
          <select className="dash-select" value={filter} onChange={(e) => setFilter(e.target.value as any)} aria-label="Filter by status">
            <option value="all">All status</option>
            <option value="complete">Completed</option>
            <option value="running">Running</option>
          </select>
          <select className="dash-select" value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} aria-label="Sort audits">
            <option value="date">Newest</option>
            <option value="score">Top score</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="dash-empty">
            <h2>No audits yet.</h2>
            <p>Paste a site on the home page and the report lands here.</p>
            <Link className="btn" href="/#audit">Run an audit</Link>
          </div>
        ) : (
          <div className="dash-list">
            {filtered.map((audit, i) => (
              <AuditCard key={audit.id} audit={audit} index={i} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
