import type { BusinessLayer } from "@/lib/engine/business";

/**
 * "What your site says about your business", rendered from the extracted layer.
 *
 * Every line is either a quoted fact with the page it came from, an inference
 * labelled as one with the signals that produced it, or part of the explicit
 * list of what we could not determine. Nothing here is scored, and none of it
 * feeds a verdict.
 */
export function BusinessSection({ business }: { business?: BusinessLayer }) {
  if (!business) return null;

  const hasProducts = business.products.length > 0;
  const hasPrices = business.prices.lines.length > 0;
  const priceRange =
    business.prices.min !== null && business.prices.max !== null
      ? business.prices.min === business.prices.max
        ? `${business.prices.min}${business.prices.currencies[0] ? " " + business.prices.currencies[0] : ""}`
        : `${business.prices.min} to ${business.prices.max}${business.prices.currencies[0] ? " " + business.prices.currencies[0] : ""}`
      : null;
  const missing = business.policies.filter((p) => !p.found);

  return (
    <section className="r-band" id="business">
      <div className="wrap">
        <div className="r-section-head">
          <h2>What your site says about your business</h2>
          <p>
            Read from the pages and feeds your site publishes. A quoted line is a fact with its page; anything
            labelled likely is an inference with the signals behind it. None of it becomes a number.
          </p>
        </div>

        <div className="r-biz">
          <div className="r-biz-row">
            <h3>What you sell</h3>
            {hasProducts ? (
              <>
                <p className="r-biz-lead">
                  {business.productCount} {business.productCount === 1 ? "product" : "products"} listed
                  {business.productSource === "feed" ? " in your published product feed" : " in your structured data"}.
                </p>
                <ul className="r-biz-list">
                  {business.products.map((p, i) => (
                    <li key={`${p.value}-${i}`}>
                      <span>{p.value}</span>
                      {p.evidence.url ? (
                        <code className="r-biz-path" title={p.evidence.url}>
                          {p.evidence.url}
                        </code>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {business.productCount > business.products.length ? (
                  <p className="r-biz-more">
                    Showing the first {business.products.length} of {business.productCount}.
                    {business.feedUrl ? (
                      <>
                        {" "}
                        The full list is in your published feed,{" "}
                        <a href={business.feedUrl}>{business.feedUrl.replace(/^https?:\/\//, "")}</a>.
                      </>
                    ) : null}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="r-biz-gap">No product list could be read. That is not a finding about your business.</p>
            )}
          </div>

          <div className="r-biz-row">
            <h3>What you charge</h3>
            {hasPrices ? (
              <>
                {priceRange ? (
                  <p className="r-biz-lead">
                    Published prices run {priceRange}
                    {business.prices.currencies.length ? "." : " (your feed does not state a currency)."}
                  </p>
                ) : null}
                <ul className="r-biz-list">
                  {business.prices.lines.map((l, i) => (
                    <li key={`${l.label}-${i}`}>
                      <span>{l.label}</span>
                      <code>{l.value}</code>
                    </li>
                  ))}
                </ul>
                {business.prices.total > business.prices.lines.length ? (
                  <p className="r-biz-more">
                    Showing the first {business.prices.lines.length} of {business.prices.total} published prices.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="r-biz-gap">
                No published price was found on the pages we read. Prices shown only inside images or behind a login
                cannot be read.
              </p>
            )}
          </div>

          <div className="r-biz-row">
            <h3>What kind of business this looks like</h3>
            {business.model ? (
              <>
                <p className="r-biz-lead">
                  <strong>Likely:</strong> {business.model.value}
                </p>
                <ul className="r-biz-signals">
                  {business.model.signals.map((s, i) => (
                    <li key={`${s.url}-${i}`}>
                      <strong>{s.signal}</strong> <q>{s.excerpt}</q>{" "}
                      <code className="r-biz-url" title={s.url}>
                        {s.url}
                      </code>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="r-biz-gap">Not enough signals on the pages we read to say. We do not guess this.</p>
            )}
          </div>

          <div className="r-biz-row">
            <h3>Policies and how to reach you</h3>
            <ul className="r-biz-list">
              {business.policies.map((p) => (
                <li key={p.key}>
                  <span>{p.label}</span>
                  <code className="r-biz-path" title={p.found ? p.url ?? "linked" : "not found"}>
                    {p.found ? p.url ?? "linked" : "not found"}
                  </code>
                </li>
              ))}
              <li>
                <span>Ways to get in touch</span>
                <code>{business.contact.routes.length ? business.contact.routes.join(", ") : "none found"}</code>
              </li>
            </ul>
            {missing.length ? (
              <p className="r-biz-gap">
                {missing.length === 1 ? "One policy is" : `${missing.length} policies are`} not linked from the pages
                we read: {missing.map((m) => m.label.toLowerCase()).join(", ")}.
              </p>
            ) : null}
          </div>

          {business.unknowns.length ? (
            <div className="r-biz-row r-biz-unknown">
              <h3>What we could not determine</h3>
              <ul>
                {business.unknowns.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
