"use client";

import React, { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSection } from "./PageFrame";
import { InlineNotice } from "./InlineNotice";
import { PendingLabel } from "./PendingLabel";
import { SegmentedControl } from "./SegmentedControl";
import { beginFilterNavigation, currentFilterHref, discardUnrelatedFilterNavigation, finishFilterNavigation, takeFilterRecoveryNotice } from "./filterNavigation";

export function RouteFilterSection({ title, description, label, value, options, density, children }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selection, select] = useOptimistic(value);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    if (pending) return;
    const href = currentFilterHref();
    finishFilterNavigation(href);
    if (takeFilterRecoveryNotice(href)) setRestored(true);
  }, [value, pending]);

  useEffect(() => {
    const onBack = () => {
      finishFilterNavigation();
      setRestored(false);
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      discardUnrelatedFilterNavigation(currentFilterHref());
    };
  }, []);

  const change = (next) => {
    if (next === selection) return;
    const { href } = options.find(option => option.value === next);
    setRestored(false);
    beginFilterNavigation(currentFilterHref(), href);
    startTransition(() => {
      select(next);
      router.push(href, { scroll: false });
    });
  };

  // Navigation can remount this entire section. Keep the wait in the heading
  // so returning to cached results never tears an extra row out of the list.
  const heading = options?.length ? (
    <PendingLabel pending={pending} pendingLabel="Updating results…" announce>{title}</PendingLabel>
  ) : title;

  return (
    <PageSection title={heading} description={description} flush actions={options?.length ? (
      <SegmentedControl label={label} options={options} value={selection} density={density} onValueChange={change} />
    ) : null}>
      <InlineNotice className="px-ui-2 py-ui-1 type-caption text-ink-danger">
        {restored && "Couldn’t load that filter. Showing your previous results."}
      </InlineNotice>
      <div aria-busy={pending || undefined} inert={pending || undefined}>{children}</div>
    </PageSection>
  );
}
