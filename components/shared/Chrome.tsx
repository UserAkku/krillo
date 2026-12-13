"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";

function OrangeNav({ session }: { session: Session | null }) {
  return (
    <header className="site-head">
      <div className="wrap nav">
        <Link className="brand" href="/">
          <span className="mark">k</span>krillo
        </Link>
        <nav className="nav-links" aria-label="Main">
          <Link href="/checks">What we check</Link>
          <a href="/sample">Sample report</a>
          <a href="/#monitoring">Monitoring</a>
          <a href="/#faq">FAQ</a>
        </nav>
        <div className="nav-cta">
          {session?.user ? (
            <>
              <Link className="btn sm" href="/dashboard">
                Dashboard
              </Link>
              <button className="btn sm ghost" type="button" onClick={() => signOut({ callbackUrl: "/" })}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="btn sm ghost" href="/login">
                Sign in
              </Link>
              <Link className="btn sm" href="/login">
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function OrangeFooter({ session }: { session: Session | null }) {
  return (
    <footer className="site-foot">
      <div className="wrap foot-grid">
        <div>
          <Link className="brand" href="/">
            <span className="mark">k</span>krillo
          </Link>
          <p>Website audits, with the evidence and the fix.</p>
        </div>
        <div>
          <h4>Product</h4>
          <a href="/#audit">Run an audit</a>
          <a href="/sample">Sample report</a>
          <a href="/website-audit-checklist">Audit checklist</a>
          <a href="/#monitoring">Monitoring</a>
        </div>
        <div>
          <h4>Checks</h4>
          <a href="/ai-visibility">AI visibility</a>
          <a href="/checks#search">Search</a>
          <a href="/checks#speed">Speed</a>
          <a href="/checks#trust">Trust</a>
          <a href="/checks">All 52 checks</a>
        </div>
        <div>
          <h4>Company</h4>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/terms">Terms</a>
          <a href="/legal/refund">Refund</a>
          <a href="/#faq">FAQ</a>
          <a href="mailto:akhileshkumaroffical@gmail.com">Email</a>
        </div>
      </div>
      <div className="wrap foot">
        <span className="mono">&copy; 2026 Krillo</span>
        <span className="mono">Built in India</span>
      </div>
    </footer>
  );
}

/** One chrome for the whole product. */
export function ChromeNav({ session }: { session: Session | null }) {
  return <OrangeNav session={session} />;
}

export function ChromeFooter({ session }: { session: Session | null }) {
  return <OrangeFooter session={session} />;
}
