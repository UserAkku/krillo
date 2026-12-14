import Link from "next/link";
import type { Session } from "next-auth";

export function ChromeNav({ session }: { session: Session | null }) {
  return (
    <header className="product-head">
      <nav className="wrap" aria-label="Main">
        <Link className="wordmark" href="/">
          Krillo
        </Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/sample">Sample report</Link>
        <Link href="/docs">Docs</Link>
        {session?.user ? <Link href="/dashboard">My audits</Link> : <Link href="/login">Sign in</Link>}
      </nav>
    </header>
  );
}

export function ChromeFooter() {
  return (
    <footer className="product-foot">
      <div className="wrap">
        <Link href="/">Product</Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/checks">Checks</Link>
        <Link href="/sample">Sample report</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/how-to-audit-a-website">How to audit</Link>
        <Link href="/krillo-vs-screaming-frog">Compare</Link>
        <Link href="/website-audit-for-small-business">Small business</Link>
        <Link href="/website-audit-for-freelancers-and-agencies">Freelancers</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/legal/privacy">Privacy</Link>
        <Link href="/legal/terms">Terms</Link>
        <Link href="/legal/refund">Refunds</Link>
      </div>
    </footer>
  );
}
