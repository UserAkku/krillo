/**
 * The check pages: one page per problem people actually search for.
 *
 * Five pages, not fifty-three. Each one explains the checks behind a single
 * symptom, what a pass proves, what it does not, the fix, and how to verify it
 * by hand. The reads/proves/does-not-prove lines are pulled from the catalogue
 * at render time, so a page cannot describe a check the engine does not run.
 *
 * Everything here is written from the engine's own behaviour. No invented
 * benchmarks, no reviews, no numbers we cannot measure.
 */

export type CheckPageFix = {
  title: string;
  body: string;
  code?: string;
  codeLabel?: string;
};

export type CheckPage = {
  slug: string;
  kicker: string;
  h1: string;
  title: string;
  description: string;
  summary: string;
  intro: string[];
  checkIds: string[];
  fixIntro: string;
  fixes: CheckPageFix[];
  diyIntro: string;
  diy: string[];
  diyCode?: string;
  diyCodeLabel?: string;
  caveats: string[];
  related: { href: string; label: string }[];
};

export const CHECK_PAGES: CheckPage[] = [
  {
    slug: "duplicate-page-titles",
    kicker: "Check: titles are unique",
    h1: "Duplicate page titles",
    title: "Duplicate page titles: what they cost and how to fix them",
    description:
      "Two pages with one title compete for a single click. What Krillo reads, what a pass proves, the template fix for a CMS and a static site, and how to verify it.",
    summary:
      "A page title is the link in a search result. When five pages share one, four of them are competing under the same name, and the engine picks one. This is what the check reads, the fix at the template level, and how to confirm it landed.",
    intro: [
      "Duplicates usually arrive one of two ways. A global title in the layout that every page inherits, or a CMS field nobody filled in, so the template falls back to the site name. Both look fine in a browser, because a browser shows the title in a tab you are already looking at.",
      "The check crawls the site, reads the title element of every page it reaches, and reports the ones that repeat. That is a smaller claim than it sounds: it says nothing about pages the crawl never reached.",
    ],
    checkIds: ["search.duplicate-titles"],
    fixIntro:
      "Fix it in the template, not page by page. If a page needs a title written by hand every time, the next page will be wrong too.",
    fixes: [
      {
        title: "List every duplicate before you change anything",
        body: "The two you noticed are rarely the whole set. Sort the crawled pages by title, or run a site search for the site name and see how many results carry it.",
      },
      {
        title: "Give the layout a title pattern, not a title",
        body: "Most duplicates come from one hardcoded title in a shared layout. The pattern should be the page's own name, then the site name, and nothing else. A page that sets no name gets the site name, which is exactly the duplicate you are trying to remove.",
        code: `// app/layout.tsx\nexport const metadata = {\n  title: { default: "Krillo", template: "%s | Krillo" },\n};\n\n// app/pricing/page.tsx\nexport const metadata = { title: "Pricing" };`,
      },
      {
        title: "Write the title for the page's job",
        body: "A title is not a slogan. Say what the page answers, in the words someone would type to find it, and keep it inside about 60 characters so it is not truncated. Two pages can cover similar ground and still deserve different titles if they answer different questions.",
      },
      {
        title: "Decide what the duplicate pages are for",
        body: "Some pages should not be in the index at all: filtered and sorted URLs, staging hosts, thank-you pages. Canonicalise the variants to the one page you want ranked, and noindex the ones that exist only for a flow. That removes duplicates instead of renaming them.",
      },
      {
        title: "Re-crawl and compare",
        body: "After the deploy, scan the same URL and open the same check. A title that is still duplicated is usually a page that never got the new template, or a cache serving the old HTML.",
      },
    ],
    diyIntro:
      "You can read the titles yourself, without a crawler, if you already know which pages to compare.",
    diy: [
      "Fetch the HTML with a plain request, the way a crawler does, and read only the title element.",
      "Compare the pages that carry the same job: homepage, pricing, contact, one product or service page, one article.",
      "Check the pages a search engine can reach through the sitemap, not only the ones in your navigation.",
    ],
    diyCode: `curl -s https://example.com/pricing | grep -o "<title>[^<]*</title>"`,
    caveats: [
      "The check reads the pages it crawls. A page nothing links to can hold a duplicate no crawl will find, which is an argument for better internal linking, not for distrusting the crawl.",
      "A duplicated title is not a penalty. It is a page that has given up its own name in a list of results.",
    ],
    related: [
      { href: "/checks#search.duplicate-titles", label: "The check in the catalogue" },
      { href: "/website-audit-checklist", label: "The full checklist" },
      { href: "/check/missing-meta-description", label: "Missing meta descriptions" },
    ],
  },
  {
    slug: "security-headers",
    kicker: "Checks: four response headers",
    h1: "Security headers",
    title: "Security headers: what each one stops and how to send it",
    description:
      "HSTS, CSP, nosniff and frame protection, explained one header at a time: what it stops, the line to send, where to set it, and what a present header does not prove.",
    summary:
      "Four headers, four separate findings, one deploy. Each is a line in a response that costs nothing to send and is missing from most marketing sites. Here is what each one stops, the line to send, and what Krillo's checks do not prove.",
    intro: [
      "These headers are the cheapest security work on a site, and the least visible: nothing on the page looks different once they are sent. That is why they stay missing for years.",
      "Krillo reads the homepage response headers and reports each one separately, because they do different jobs and are fixed in different places. A site can have two of the four and still be unable to frame-protect its own login page.",
    ],
    checkIds: ["trust.no-hsts", "trust.no-csp", "trust.no-nosniff", "trust.no-frame-protection"],
    fixIntro:
      "Set them where the response is built. On a platform that supports headers in config, that is one file; on your own server, it is the same four lines in the vhost or the middleware.",
    fixes: [
      {
        title: "HSTS: stop the browser from ever using plain http again",
        body: "Strict-Transport-Security tells the browser that this host is https-only for a period, which closes the window where a first request travels over plain http. Start with a short max-age while you confirm nothing on the site still needs http, then raise it to a year and add subdomains once you are sure every subdomain has a certificate.",
        code: `Strict-Transport-Security: max-age=31536000; includeSubDomains`,
      },
      {
        title: "nosniff: stop the browser guessing at content types",
        body: "One line, no downside, and it closes the case where an uploaded file is treated as a script because the browser decided it looked like one.",
        code: `X-Content-Type-Options: nosniff`,
      },
      {
        title: "Frame protection: decide who may put your page in a frame",
        body: "Either header does the job. If you already send a CSP, the frame-ancestors directive is the better place for it, because it can name the sites you allow instead of a flat deny.",
        code: `X-Frame-Options: DENY\n# or, inside the CSP\nContent-Security-Policy: frame-ancestors 'none'`,
      },
      {
        title: "CSP: start in report-only, then tighten",
        body: "A Content-Security-Policy is the one header that can break a working page, because it decides which scripts may run. Ship it in report-only first, watch what it would have blocked, then move to enforcement with the sources you actually use. A strict policy is a project; a policy that blocks injected script on your checkout is worth more than no policy at all.",
        code: `Content-Security-Policy-Report-Only: default-src 'self'; report-uri /csp-report\n# then, once the reports are clean\nContent-Security-Policy: default-src 'self'; frame-ancestors 'none'; upgrade-insecure-requests`,
      },
      {
        title: "Set them once, in the right place",
        body: "Headers belong to the response, so they belong in the layer that builds it: the platform config, the reverse proxy, or the framework's header hook. Setting them in a page component means the 404, the API and the file downloads never get them.",
        code: `// next.config.mjs\nasync headers() {\n  return [{ source: "/(.*)", headers: [\n    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },\n    { key: "X-Content-Type-Options", value: "nosniff" },\n    { key: "X-Frame-Options", value: "DENY" },\n  ]}];\n}`,
      },
    ],
    diyIntro: "A single request shows all four, without any tooling.",
    diy: [
      "Request the headers only, then read the four names you care about.",
      "Do it for the homepage and for the page where someone pays or signs in, because the two are not always served by the same layer.",
      "After the deploy, run the same request again and compare the header block, not the page.",
    ],
    diyCode: `curl -sI https://example.com | grep -iE "strict-transport-security|content-security-policy|x-content-type-options|x-frame-options"`,
    caveats: [
      "A header being present is not a header being strict. HSTS with a max-age of five minutes and a CSP of default-src * both pass a presence check and stop very little. Read the value, not just the name.",
      "The checks read the homepage. Protection on the login or checkout page has to be confirmed on that page.",
    ],
    related: [
      { href: "/checks#trust.no-csp", label: "The four checks in the catalogue" },
      { href: "/how-to-audit-a-website", label: "How to audit a website" },
      { href: "/check/slow-lcp", label: "Slow LCP" },
    ],
  },
  {
    slug: "missing-meta-description",
    kicker: "Check: every page has a meta description",
    h1: "Missing meta descriptions",
    title: "Missing meta descriptions: when it matters, what to write",
    description:
      "Google writes its own snippet when a page has none. What the check reads, what it does not prove, and how to write a description that earns the click when Google does use it.",
    summary:
      "A description is not a ranking factor, and Google rewrites most of them anyway. It is still the only place you get to say what the page is before someone decides to click, and a page with none hands that sentence to an algorithm.",
    intro: [
      "This is the check most often argued about, so it is worth being exact. Krillo reads the meta description of every page it crawls and reports the pages with none. It does not claim a description improves your position, because it does not.",
      "What it does claim is narrower and still useful: a page with a description gives the search engine a summary to work with, and gives the person reading the result a reason to pick it over the four around it.",
    ],
    checkIds: ["search.missing-description"],
    fixIntro:
      "Write one per page, and template the ones that repeat. The mistake to avoid is a description that is only the title again.",
    fixes: [
      {
        title: "Start with the pages that carry the job",
        body: "Homepage, the page that sells, the page that explains the price, and the pages that answer the questions people arrive with. Those four cover most of the traffic; the rest can wait.",
      },
      {
        title: "Say what the page is and who it is for",
        body: "One sentence on what the page contains, one on why it is worth the click. Keep it inside about 155 characters, because that is roughly where a snippet is cut. Write it for a person choosing between results, not for a keyword list.",
      },
      {
        title: "Template the pages that come in sets",
        body: "Products, services, articles and locations can share a pattern with the specific part filled in. A template that says something is better than forty pages with nothing.",
        code: `// app/check/[slug]/page.tsx\nexport async function generateMetadata({ params }) {\n  const page = findPage(params.slug);\n  return { title: page.title, description: page.description };\n}`,
      },
      {
        title: "Do not duplicate them either",
        body: "Forty pages with one description is the same problem as forty pages with one title: the engine has no reason to prefer any of them, and it will usually write its own. The description is a place to be specific, and specificity does not template well.",
      },
      {
        title: "Re-read the source after the deploy",
        body: "Descriptions are easy to set in a component and forget in the export. Read the served HTML, not the file, because a page rendered on the client can have the description set in code and still ship without it.",
      },
    ],
    diyIntro: "The served HTML is the only version that counts.",
    diy: [
      "Fetch a page with a plain request and read the head.",
      "Check the four pages that carry the job first, then spot-check one page from each template.",
      "Compare what you wrote with what a search result shows for that URL. If Google wrote its own, the page is not lost, but you have handed over the sentence.",
    ],
    diyCode: `curl -s https://example.com/pricing | grep -o '<meta name="description" content="[^"]*"'`,
    caveats: [
      "Google often writes its own snippet, and it will pick a sentence from the page over your description when it thinks that answers the query better. That is not a failure of the description.",
      "The check reports pages with no description. It does not judge whether the ones you wrote are any good, and neither should a tool.",
    ],
    related: [
      { href: "/checks#search.missing-description", label: "The check in the catalogue" },
      { href: "/check/duplicate-page-titles", label: "Duplicate page titles" },
      { href: "/website-audit-checklist", label: "The full checklist" },
    ],
  },
  {
    slug: "llms-txt",
    kicker: "Check: llms.txt is published",
    h1: "llms.txt",
    title: "llms.txt: what it is, and what it does not do",
    description:
      "A markdown index at /llms.txt is a convention, not a standard, and no assistant is obliged to read it. What the check reads, why we publish one anyway, and how to write one.",
    summary:
      "llms.txt is a proposed file at the root of a site that lists your main pages in markdown, so a model reading it can find the parts worth quoting. It is a convention, not a standard, and nothing is obliged to read it. Krillo publishes one and says exactly that on its own page.",
    intro: [
      "The check is narrow: does /llms.txt answer 200 with a text or markdown body of more than forty characters. That is all it measures, and it is the only claim the report makes.",
      "The reason to publish one anyway is not that it guarantees citations. It is that a file which names your best pages, in plain text, costs an afternoon and removes one more reason for an assistant to quote a competitor instead of you.",
    ],
    checkIds: ["ai.no-llms-txt"],
    fixIntro:
      "A useful llms.txt is short and specific. It is not a sitemap, and a list of every URL is worse than a list of ten that matter.",
    fixes: [
      {
        title: "Put it at the root, as text",
        body: "The file has to answer at /llms.txt, served as text/plain or text/markdown. A file at /docs/llms.txt, or one served as a download, does not count and will not be found.",
      },
      {
        title: "Lead with what the site is",
        body: "One paragraph in plain markdown: what you do, who it is for, and what a reader should know before trusting the rest of the file. This is the part a model is most likely to quote.",
        code: `# Krillo\n\n> Krillo audits a website for AI visibility, search, speed and trust,\n> and shows the response behind every finding.\n\n- [The 53 checks](https://www.krillo.tech/checks): what each one reads and what it does not prove.\n- [A real report](https://www.krillo.tech/sample): an unedited audit of nodejs.org.`,
      },
      {
        title: "List the pages worth quoting",
        body: "Ten to twenty links, each with a line saying what is on the page. The pages that answer a question in full are the ones to include: a checklist, a guide, a sample report, the pricing page. Leave out the login, the cart and the legal pages.",
      },
      {
        title: "Keep it current, and say what it is",
        body: "A file that still lists last year's structure is worse than none. Treat it like a page: update it when the site changes, and keep the sentence that says it is a convention rather than a standard.",
      },
    ],
    diyIntro: "Two requests answer the only question the check asks.",
    diy: [
      "Ask for the file and read the status and the content type.",
      "Read the body. If it is a bare list of URLs with no description, it tells a reader nothing it could not get from the sitemap.",
      "Check it on the hostname you actually use, because a file added to a staging deploy will not be at your root.",
    ],
    diyCode: `curl -sI https://example.com/llms.txt\ncurl -s https://example.com/llms.txt | head -20`,
    caveats: [
      "Nothing obliges an AI system to read llms.txt, and most of them publish no statement either way. A present file proves the file exists.",
      "It does not replace robots.txt. robots.txt is about permission, llms.txt is a suggestion about content, and a crawler that ignores the second still obeys the first.",
    ],
    related: [
      { href: "/checks#ai.no-llms-txt", label: "The check in the catalogue" },
      { href: "/ai-visibility", label: "What an AI visibility audit can prove" },
      { href: "/llms.txt", label: "Krillo's own llms.txt" },
    ],
  },
  {
    slug: "slow-lcp",
    kicker: "Checks: main content time",
    h1: "Slow LCP",
    title: "Slow LCP: what the number means and where the time goes",
    description:
      "Largest Contentful Paint over 2.5 seconds is a warning, over 4 a failure. What Krillo measures, where the time usually goes, and the fix that moves the number most.",
    summary:
      "LCP is the moment the largest thing in the viewport has finished loading. Two thresholds, two findings: a warning between 2.5 and 4 seconds, a failure over 4. Here is what the number measures, where the time usually goes, and what to fix first.",
    intro: [
      "The check asks Google PageSpeed Insights for the homepage on a mobile profile, and uses real-user data when Google has any, because a phone on a train is the truth and a fast datacentre is not. It reports a warning between 2.5 and 4 seconds and a failure over 4.",
      "It is one page and one form factor. A homepage that passes says nothing about the pricing page, and a mobile pass says nothing about a laptop on office wifi. Say so before you celebrate.",
    ],
    checkIds: ["speed.lcp-slow", "speed.lcp-poor"],
    fixIntro:
      "Find the element first. Every other decision depends on what is actually being measured as the largest element, and it is often not the thing you assume.",
    fixes: [
      {
        title: "Name the element",
        body: "PageSpeed Insights reports the LCP element for the run. It is usually a hero image, sometimes a heading, occasionally a background image set in CSS. Until you know which, you are optimising a guess.",
      },
      {
        title: "Rule out the server before you touch the page",
        body: "If the first byte takes a second, no amount of image work will get the number under 2.5. Check the time to first byte on the same URL from the same region. A cold start, a missing cache header or a database call in the render path all show up here.",
      },
      {
        title: "Fix the image, if the image is the element",
        body: "Serve it at the size it is displayed, in a modern format, with a width and height set so it reserves space. An 1800px hero shown at 900px is twice the bytes for no visible gain, and it is the single most common cause of a slow LCP on a marketing site.",
        code: `<img src="/hero.avif" width="1200" height="600" fetchpriority="high" alt="" />`,
      },
      {
        title: "Stop lazy-loading the thing that is already in view",
        body: "Lazy loading below the fold is right. Lazy loading the hero is a self-inflicted delay: the browser waits for layout before it starts the request. Mark the hero eager and give it a high fetch priority, and leave loading=\"lazy\" for everything further down.",
      },
      {
        title: "Get the blocking files out of the way",
        body: "Render-blocking stylesheets and fonts delay everything behind them. Inline the small critical CSS, load the rest without blocking, and preload the one font weight the first screen uses instead of four.",
        code: `<link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin />`,
      },
      {
        title: "Measure again, on the same URL",
        body: "PageSpeed runs vary by a few hundred milliseconds between runs, so compare the field data when it exists and treat a single lab run as a hint. The question is whether the number moved in the right direction, not whether it hit an exact target on one attempt.",
      },
    ],
    diyIntro: "One URL, one tool, two numbers worth reading.",
    diy: [
      "Run PageSpeed Insights on the exact URL you care about, mobile tab, and read the LCP figure and the element it names.",
      "Read the field data section separately from the lab section. Field data is what your visitors got; the lab is one simulated load.",
      "Repeat after the fix, on the same URL, and compare the field data once it has caught up, which can take a day.",
    ],
    diyCode: `# the same data the check reads\nhttps://pagespeed.web.dev/analysis?url=https%3A%2F%2Fexample.com%2F&form_factor=mobile`,
    caveats: [
      "The checks read the homepage on mobile. Other pages and desktop are not measured, and a slow checkout is invisible to this number.",
      "A lab run is one simulated load on a defined connection. It is useful for finding a cause and useless as a promise about a visitor.",
      "No score here is a ranking signal on its own. Core Web Vitals are a tiebreaker at best, and the tie they break is a small one.",
    ],
    related: [
      { href: "/checks#speed.lcp-slow", label: "The speed checks in the catalogue" },
      { href: "/how-to-audit-a-website", label: "How to audit a website" },
      { href: "/check/security-headers", label: "Security headers" },
    ],
  },
];

export const CHECK_PAGE_SLUGS = CHECK_PAGES.map((p) => p.slug);

export function checkPageFor(slug: string): CheckPage | undefined {
  return CHECK_PAGES.find((p) => p.slug === slug);
}

/** Which check ids have a full page behind them, for linking from the catalogue. */
export const CHECK_PAGE_BY_CHECK_ID: Record<string, string> = CHECK_PAGES.reduce(
  (acc, page) => {
    for (const id of page.checkIds) acc[id] = page.slug;
    return acc;
  },
  {} as Record<string, string>,
);
