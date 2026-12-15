import React from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "@heroicons/react/20/solid";
import { cn } from "./cn";
import { BrandWordmark } from "./DisplayText";
import { StatusSlot } from "./StatusSlot";
import { PAGE_WIDTHS, SITE_NAV_LINKS, isNavLinkCurrent } from "./pageKit";
import { SETTLEHEX_TABLE_BACKGROUND } from "../_features/theme/backgrounds";

export { SITE_NAV_LINKS } from "./pageKit";

function SiteNav({ links, currentPath, className, label }) {
  return (
    <nav aria-label={label} className={className}>
      {links.map((link) => {
        const current = isNavLinkCurrent(link.href, currentPath);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className="settlehex-ui-site-link settlehex-ui-link settlehex-ui-focus inline-flex min-h-[2.75rem] shrink-0 items-center rounded-pill px-ui-3 type-label"
          >
            <span>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

// The site header: wordmark home link, public section nav and the account
// control at the right. PageFrame pages and the homepage share it.
export function SiteHeader({ nav = SITE_NAV_LINKS, currentPath, account = null, className = "" }) {
  return (
    <header className={cn("relative z-30 px-ui-3 pt-ui-3 sm:px-ui-6 sm:pt-ui-6", className)}>
      <div className="flex min-h-[3rem] items-center gap-ui-3 sm:min-h-[3.25rem] sm:gap-ui-6">
        <Link
          href="/"
          aria-label="SettleHex home"
          className="settlehex-ui-site-brand settlehex-ui-focus inline-flex min-h-[2.75rem] shrink-0 items-center rounded-small"
        >
          <BrandWordmark />
        </Link>
        {nav.length > 0 ? (
          <SiteNav
            links={nav}
            currentPath={currentPath}
            label="Site"
            className="hidden items-center gap-ui-1 md:flex"
          />
        ) : null}
        <div className="ml-auto flex min-w-0 items-center gap-ui-3">{account}</div>
      </div>
      {nav.length > 0 ? (
        <SiteNav
          links={nav}
          currentPath={currentPath}
          label="Site"
          className="settlehex-ui-site-nav-scroll -mx-ui-3 mt-ui-2 flex items-center gap-ui-1 overflow-x-auto px-ui-2 md:hidden"
        />
      ) : null}
    </header>
  );
}

// The shared frame for standalone site pages (lobbies, profiles, history,
// leaderboards): the table background, a site header that keeps the homepage
// placement of the account control, and one centred content column.
// Pages own what goes inside; sections own their material. Pass the wired
// account control as `account` (SiteAccountControl); stories and tests can
// pass a stand-in.
export function PageFrame({
  children,
  currentPath,
  nav = SITE_NAV_LINKS,
  account = null,
  width = "default",
  className = "",
}) {
  const maxWidth = PAGE_WIDTHS[width] ?? PAGE_WIDTHS.default;
  return (
    <div
      className={cn("settlehex-ui-page flex min-h-screen flex-col text-ink-primary", className)}
      style={{ background: SETTLEHEX_TABLE_BACKGROUND }}
    >
      <a
        href="#page-content"
        className="settlehex-ui-button settlehex-ui-button-secondary settlehex-ui-focus sr-only px-ui-4 py-ui-2 type-action-small focus:not-sr-only focus:absolute focus:left-ui-3 focus:top-ui-3 focus:z-50"
      >
        Skip to content
      </a>
      <SiteHeader nav={nav} currentPath={currentPath} account={account} />
      {/* Overlay status banners (StatusBanner overlay, e.g. the global rejoin
          banner) portal here on kit pages: in the page flow under the header,
          never over the wordmark, nav or account control. */}
      <StatusSlot className={cn("mx-auto w-full min-w-0 px-ui-3 sm:px-ui-6", maxWidth)} />
      <main
        id="page-content"
        tabIndex={-1}
        className={cn(
          "mx-auto flex w-full min-w-0 flex-1 flex-col gap-ui-6 px-ui-3 pb-ui-12 pt-ui-6 outline-none sm:px-ui-6 sm:pt-ui-8",
          maxWidth
        )}
      >
        {children}
      </main>
    </div>
  );
}

// Leaving a seat needs a real button and the room's departure handler.
// Ordinary detail pages keep link semantics in the same place.
export function PageBack({ href, label, onClick, disabled }) {
  const className = "settlehex-ui-sky-ink settlehex-ui-link settlehex-ui-focus mb-ui-2 inline-flex min-h-[2.75rem] items-center gap-ui-1.5 rounded-small type-label disabled:opacity-60";
  const content = <><ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}</>;
  return href
    ? <Link href={href} className={className}>{content}</Link>
    : <button type="button" className={className} disabled={disabled} onClick={onClick}>{content}</button>;
}

// Page title on the table itself, in the homepage's sky ink. `back` is an
// optional { href, label } for detail pages.
export function PageHeader({ title, eyebrow = null, description = null, actions = null, back = null }) {
  return (
    <div className="flex flex-col gap-ui-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? <PageBack {...back} /> : null}
        {eyebrow ? <p className="settlehex-ui-sky-ink-muted type-label">{eyebrow}</p> : null}
        <h1 className={cn("settlehex-ui-sky-ink break-words type-page", eyebrow && "mt-ui-1")}>{title}</h1>
        {description ? (
          <p className="settlehex-ui-sky-ink-muted mt-ui-2 max-w-2xl type-body">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-ui-2 [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>
      ) : null}
    </div>
  );
}

// A light pane holding one block of page content. `flush` lets a DataList run
// to the pane's inner edge so row washes line up with the header text.
export function PageSection({ title = null, description = null, actions = null, flush = false, className = "", children }) {
  const headingId = React.useId();
  const hasHeader = Boolean(title || actions);
  return (
    <section
      aria-labelledby={title ? headingId : undefined}
      className={cn("settlehex-ui-pane settlehex-ui-page-section min-w-0", className)}
    >
      {hasHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-x-ui-4 gap-y-ui-2 px-ui-4 pt-ui-4 sm:px-ui-6 sm:pt-ui-5">
          <div className="min-w-0">
            {title ? (
              <h2 id={headingId} className="settlehex-ui-heading">
                {title}
              </h2>
            ) : null}
            {description ? <p className="mt-ui-0.5 type-body-small text-ink-secondary">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-ui-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={flush ? "p-ui-2 sm:p-ui-3" : "p-ui-4 sm:p-ui-6"}>{children}</div>
    </section>
  );
}
