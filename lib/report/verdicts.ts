import { CATALOG } from "@/lib/engine/catalog";
import { MIN_MEASURED } from "@/lib/engine/pillar";

// Reuse the engine's evidence floor. One or two readings are too little
// evidence for a site-wide answer, even if one of them is a blocker.
export { MIN_MEASURED };

export const questions = {
  ai: "Can AI read my site?",
  google: "Can Google understand my site?",
  speed: "Is my site fast enough?",
  trust: "Will visitors trust it?",
} as const;
type Group = keyof typeof questions;
export type State = "yes" | "partly" | "no" | "not_measured";
export type VerdictCheck = { checkId: string; status: string; value?: unknown };
const unknownAnswers = {
  ai: "We could not tell - your site did not answer our crawler test, so we cannot say whether AI crawlers are blocked.",
  google: "We could not tell - no page could be read on this scan.",
  speed: "We could not tell - the speed measurements did not come back on this scan.",
  trust: "We could not tell - the homepage did not answer, so there were no headers to read.",
};
const yesAnswers = {
  ai: "Yes - AI crawlers are allowed in, they get the full page, and your text is in the HTML without needing JavaScript.",
  google:
    "Yes - every page we read has its own title, one main heading, a sitemap and structured data Google can parse.",
  trust: "Yes - served over HTTPS with the security headers set and every cookie flagged.",
};
// Catalog titles describe the passing condition. Explain the observed problem instead.
const partialReasons: Record<string, string> = {
  "ai.robots-blocks-all": "your robots.txt rules restrict crawler access",
  "ai.robots-blocks-ai-bots": "your robots.txt rules restrict some AI crawlers",
  "ai.firewall-blocks-ai": "AI crawlers do not all receive the same homepage as a browser",
  "ai.content-not-in-html": "some of your homepage text is missing from the HTML",
  "ai.no-llms-txt": "we could not read an llms.txt file on your site",
  "ai.no-organization-schema": "your structured data is missing information about your organization",
  "ai.schema-no-sameas": "your organization’s structured data does not link to your other profiles",
  "ai.no-content-schema": "some pages lack structured data about their content",
  "ai.thin-content": "some pages have very little text to quote",
  "ai.noindex-pages": "some pages tell Google not to index them",
  "search.title-too-long": "some titles are too long to fit in a search result",
  "search.missing-description": "some pages lack a meta description",
  "search.missing-canonical": "some pages do not declare a canonical URL",
  "search.h1-problem": "some pages have no main heading or more than one",
  "search.no-robots": "we could not read your robots.txt file",
  "search.no-sitemap": "we could not read your sitemap",
  "search.empty-sitemap": "your sitemap lists no pages",
  "search.few-internal-links": "your homepage links to very few other pages on your site",
  "search.broken-links": "some links on your homepage do not work",
  "search.weak-open-graph": "your page lacks some details for link previews",
  "search.redirect-chain": "your homepage takes more than one redirect to load",
  "search.http-served": "the HTTP address does not redirect to HTTPS",
  "search.no-lang": "your page does not declare its language",
  "search.no-viewport": "your page lacks a usable viewport setting for phones",
  "speed.lcp-poor": "the main content takes over four seconds to appear",
  "speed.lcp-slow": "the main content takes over 2.5 seconds to appear",
  "speed.inp-slow": "your page takes over 200 ms to respond to interactions",
  "speed.cls-shift": "content shifts while the page loads",
  "speed.heavy-images": "some images exceed 400 KB",
  "speed.legacy-image-format": "some large images use older formats",
  "speed.no-compression": "some scripts or stylesheets are sent without compression",
  "speed.weak-cache": "some static files have a cache lifetime of less than a day",
  "speed.render-blocking": "some files delay the first paint",
  "speed.third-party": "your page loads files from many third-party domains",
  "speed.images-no-dimensions": "some images lack dimensions to reserve their space",
  "speed.no-lazy-loading": "some images below the fold load immediately",
  "speed.large-html": "your page sends a large HTML document",
  "speed.no-field-data": "we could not read real-user speed data for your page",
  "trust.mixed-content": "some resources load over plain HTTP",
  "trust.exposed-files": "visitors can read files that should be private",
  "trust.no-contact": "we could not find a way to contact you on the homepage",
  "trust.no-privacy": "we could not find a link to your privacy policy",
  "trust.no-cta": "your homepage lacks a clear next step for visitors",
  "trust.email-auth": "your domain is not fully protected against forged email",
};
const headers = {
  "trust.no-hsts": "strict transport security",
  "trust.no-csp": "a content security policy",
  "trust.no-nosniff": "content type protection",
  "trust.no-frame-protection": "protection against framing",
};
const access = [
  "ai.robots-blocks-all",
  "ai.robots-blocks-ai-bots",
  "ai.firewall-blocks-ai",
  "ai.content-not-in-html",
];
// Organise by the question the evidence answers, independently of the engine's pillars.
export const groups: Record<Group, string[]> = {
  ai: [...access, "ai.no-llms-txt"],
  google: CATALOG.filter(
    (c) =>
      (c.pillar === "search" && c.id !== "search.http-served") ||
      (c.pillar === "ai" && !access.includes(c.id) && c.id !== "ai.no-llms-txt"),
  ).map((c) => c.id),
  speed: CATALOG.filter((c) => c.pillar === "speed").map((c) => c.id),
  trust: ["search.http-served", ...CATALOG.filter((c) => c.pillar === "trust").map((c) => c.id)],
};

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function answer(group: Group, measured: VerdictCheck[]): { state: State; sentence: string } {
  if (measured.length < MIN_MEASURED) return { state: "not_measured", sentence: unknownAnswers[group] };
  const byId = new Map(measured.map((c) => [c.checkId, c]));
  const value = (id: string) => object(byId.get(id)?.value);
  const passed = (id: string) => byId.get(id)?.status === "pass";
  const failed = (id: string) => byId.get(id)?.status === "fail";
  const issue = (id: string) => failed(id) || byId.get(id)?.status === "warn";
  const problems = measured.filter((c) => issue(c.checkId));
  const no = (sentence: string) => ({ state: "no" as const, sentence });
  const partly = (sentence: string) => ({ state: "partly" as const, sentence });
  const yes = (sentence: string) => ({ state: "yes" as const, sentence });
  // Do not attribute a warning to a missing title, a crawler or a file
  // when a different check actually triggered it.
  const fallback = () =>
    problems.length
      ? partly(`Partly - ${partialReasons[problems[0].checkId] ?? "one of the checks for this question did not pass"}.`)
      : yes("Yes - all measured checks for this question passed.");

  switch (group) {
    case "ai": {
      const firewall = value("ai.firewall-blocks-ai");
      const probes = list(firewall.probes).map(object);
      const refused = probes.filter((p) => number(p.status) && p.status !== 200);
      const browser = number(firewall.browserBytes);
      const small = probes.find((p) => p.status === 200 && browser && Number(p.bytes) <= browser * 0.25);
      const blocked = list(value("ai.robots-blocks-ai-bots").blocked);
      const agent = blocked[0] ?? refused[0]?.agent ?? small?.agent;
      if (
        failed("ai.robots-blocks-all") ||
        failed("ai.robots-blocks-ai-bots") ||
        (failed("ai.firewall-blocks-ai") && (!probes.length || refused.length))
      ) {
        if (
          !failed("ai.robots-blocks-all") &&
          typeof agent === "string" &&
          probes.some((p) => p.status === 200) &&
          refused.length < probes.length
        )
          return no(`No - access is refused for ${agent}. Other crawlers may still reach the page.`);
        return no(
          "No - AI crawlers are refused before they reach your content, so there is nothing on this page for them to quote.",
        );
      }
      if (problems.length && typeof agent === "string")
        return partly(
          `Partly - AI crawlers are allowed in, but ${agent} is blocked or gets a smaller page than a browser does.`,
        );
      if (!problems.length && access.every(passed) && !blocked.length) return yes(yesAnswers.ai);
      return fallback();
    }
    case "google": {
      const indexing = value("ai.noindex-pages");
      if (failed("ai.noindex-pages")) {
        const n = list(indexing.noindex).length;
        if (n && n < Number(indexing.pages))
          return no(`No - ${n} of the ${indexing.pages} pages we read tell Google not to index them.`);
        return no(
          "No - your pages are being told not to be indexed, so nothing here can rank however much else gets fixed.",
        );
      }
      if (issue("search.missing-title") || issue("search.duplicate-titles"))
        return partly(
          "Partly - Google can read your pages, but some titles repeat or are missing, so it has to guess which page is which.",
        );
      if (
        !problems.length &&
        [
          "search.missing-title",
          "search.duplicate-titles",
          "search.h1-problem",
          "search.no-sitemap",
          "ai.no-content-schema",
        ].every(passed)
      )
        return yes(yesAnswers.google);
      return fallback();
    }
    case "speed": {
      const ms = number(value("speed.slow-server").medianMs);
      const weight = value("speed.page-weight");
      const bytes = number(weight.htmlBytes) ?? number(value("speed.large-html").htmlBytes);
      const total = number(weight.totalBytes);
      const kb = bytes === undefined ? undefined : Math.round(bytes / 1024);
      const size = total === undefined ? undefined : Math.round(total / 1024);
      if (issue("speed.slow-server") || issue("speed.page-weight")) {
        if (ms !== undefined && kb !== undefined && issue("speed.slow-server"))
          return no(
            `No - the server takes ${ms / 1000} s to answer and the page ships ${kb} KB, so a first visit on a phone is slow before a single image arrives.`,
          );
        if (issue("speed.page-weight"))
          return no(
            `No - the page exceeds the weight limit${size === undefined ? "" : " at " + size + " KB"}.`,
          );
        return no("No - the server takes too long to answer.");
      }
      if (
        !problems.length &&
        ms !== undefined &&
        kb !== undefined &&
        passed("speed.weak-cache") &&
        passed("speed.no-compression")
      )
        return yes(
          `Yes - the page answers in ${ms} ms and ships ${kb} KB before images, and its files are cached and compressed.`,
        );
      const files = [
        ...list(value("speed.no-compression").uncompressed),
        ...list(value("speed.weak-cache").weak),
      ];
      const count = new Set(files.map((file) => object(file).url ?? file)).size;
      if (count && size !== undefined && passed("speed.slow-server"))
        return partly(
          `Partly - the page answers quickly but weighs ${size} KB, and ${count} of its files ${count === 1 ? "is" : "are"} served without compression or a cache lifetime.`,
        );
      if (issue("speed.render-blocking") && ms !== undefined && kb !== undefined)
        return partly(
          `Partly - the page answers in ${ms} ms but sends ${kb} KB of HTML, and some files delay the first paint.`,
        );
      return fallback();
    }
    case "trust": {
      const status = number(value("search.http-served").status);
      if (failed("search.http-served") && (status === 200 || status === undefined))
        return no(
          "No - the page is served without HTTPS, so browsers warn visitors and anything they type is exposed.",
        );
      const missing = Object.entries(headers)
        .filter(([id]) => issue(id))
        .map(([, name]) => name);
      if (missing.length === Object.keys(headers).length)
        return no("No - all four security headers we checked are missing.");
      if (issue("trust.cookie-flags")) missing.push("required cookie flags");
      if (missing.length) {
        const subject = passed("search.http-served") ? "your site uses HTTPS but lacks" : "your site lacks";
        return partly(`Partly - ${subject} ${new Intl.ListFormat("en").format(missing)}.`);
      }
      if (
        !problems.length &&
        ["search.http-served", "trust.cookie-flags", ...Object.keys(headers)].every(passed)
      )
        return yes(yesAnswers.trust);
      return fallback();
    }
  }
}

export function verdicts<T extends VerdictCheck>(rows: T[]) {
  const indexed = new Map(rows.map((c) => [c.checkId, c]));
  return (Object.keys(questions) as Group[]).map((group) => {
    const checks = groups[group].flatMap((id) => {
      const c = indexed.get(id);
      return c ? [c] : [];
    });
    const measured = checks.filter((c) => ["pass", "fail", "warn"].includes(c.status));
    return { group, question: questions[group], checks, ...answer(group, measured) };
  });
}

export function verdictChanges(before: VerdictCheck[], after: VerdictCheck[]) {
  const previous = verdicts(before);
  return verdicts(after).flatMap(({ question, state }, i) =>
    previous[i].state === state ? [] : [{ question, from: previous[i].state, to: state }],
  );
}
