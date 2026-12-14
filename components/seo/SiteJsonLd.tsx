import { CONTACT_EMAIL, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * Site-wide structured data: who publishes this, what the site is, and what the
 * product does.
 *
 * Every value here is something the site itself states or shows. There is no
 * aggregateRating and no review markup: Krillo has no customers to rate it yet,
 * and inventing stars is the one thing structured data punishes hardest.
 */
const graph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${SITE_URL}/#operator`,
      name: "Akhilesh Kumar",
      url: `${SITE_URL}/`,
      email: CONTACT_EMAIL,
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/logo.svg`,
      description: SITE_DESCRIPTION,
      email: CONTACT_EMAIL,
      founder: { "@id": `${SITE_URL}/#operator` },
      sameAs: ["https://github.com/UserAkku/krillo"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#org` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      description: SITE_DESCRIPTION,
      isAccessibleForFree: true,
      publisher: { "@id": `${SITE_URL}/#org` },
    },
  ],
};

export function SiteJsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}
