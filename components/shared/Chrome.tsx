"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";
import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";
import { Brand } from "@/components/shared/Brand";

function OrangeNav({ session }: { session: Session | null }) {
  return (
    <header className="site-head">
      <div className="wrap nav">
        <Link className="brand" href="/" aria-label="Krillo home">
          <Brand size={26} />
        </Link>
        <nav className="nav-links" aria-label="Main">
          <a href="/#checks">What we check</a>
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

function OrangeFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap foot-grid">
        <div>
          <Link className="brand" href="/" aria-label="Krillo home">
            <Brand size={26} />
          </Link>
          <p>Website audits, with the evidence and the fix.</p>
        </div>
        <div>
          <h4>Product</h4>
          <a href="/#audit">Run an audit</a>
          <a href="/sample">Sample report</a>
          <a href="/#monitoring">Monitoring</a>
        </div>
        <div>
          <h4>Checks</h4>
          <a href="/#checks">AI visibility</a>
          <a href="/#checks">Search</a>
          <a href="/#checks">Speed</a>
          <a href="/#checks">Trust</a>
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

/** The landing page carries its own chrome; every other page keeps the app's. */
export function ChromeNav({ session }: { session: Session | null }) {
  const pathname = usePathname();
  if (pathname === "/") return <OrangeNav session={session} />;
  return <Navbar session={session} />;
}

export function ChromeFooter({ session }: { session: Session | null }) {
  const pathname = usePathname();
  if (pathname === "/") return <OrangeFooter />;
  return <Footer session={session} />;
}
