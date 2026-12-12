export const CHECKS = [
  {
    n: "01",
    h: "Can AI cite you?",
    p: "Whether assistants can reach your pages and quote them.",
    items: ["per-crawler robots rules", "GPTBot and ClaudeBot tested", "Organization schema"],
  },
  {
    n: "02",
    h: "Will Google rank you?",
    p: "A real crawl of ten pages, and what quietly removes them.",
    items: ["titles and duplicates", "canonicals and H1s", "broken internal links"],
  },
  {
    n: "03",
    h: "Will a phone stay?",
    p: "Every file weighed, nothing guessed.",
    items: ["page weight", "render blocking", "image size and format"],
  },
  {
    n: "04",
    h: "Does it look safe?",
    p: "The signals that decide whether a stranger pays.",
    items: ["HTTPS and HSTS", "exposed .env or .git", "contact and privacy"],
  },
];

export const STEPS = [
  { n: "01", h: "Paste your address", p: "One field, and the crawl starts." },
  { n: "02", h: "We crawl and measure", p: "Ten pages, every asset weighed, every AI crawler asked." },
  { n: "03", h: "Fix in order", p: "Each finding carries the evidence and the exact fix." },
];

export const FAQ = [
  {
    q: "What exactly does Krillo check?",
    a: "Thirty-eight checks across four areas: AI visibility, search, speed and trust. Each one carries its evidence.",
  },
  {
    q: "Does it crawl my whole site?",
    a: "Ten pages across different paths, plus robots.txt and sitemap for the whole domain.",
  },
  {
    q: "Do I need an account or a card?",
    a: "No. Paste a domain and it runs. Reports stay live for six hours.",
  },
  {
    q: "Can it see my real Core Web Vitals?",
    a: "Yes, from PageSpeed field data. Every speed number is also measured from your files, and the report says which.",
  },
  {
    q: "What do you store?",
    a: "The address, the findings and the time, for six hours. A waitlist email if you give one. Nothing else.",
  },
  {
    q: "Will it fix the site for me?",
    a: "No. It tells you what to change and in what order. The top three are usually under an hour.",
  },
];
