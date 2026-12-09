"use client";

import React, { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSection } from "./PageFrame";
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

  return (
    <PageSection title={title} description={description} flush actions={options?.length ? (
      <SegmentedControl label={label} options={options} value={selection} density={density} onValueChange={change} />
    ) : null}>
      {pending && <p role="status" className="flex items-center gap-ui-2 px-ui-2 py-ui-1 type-caption text-ink-secondary">
        <span aria-hidden="true" className="settlehex-ui-spinner" />Updating results…
      </p>}
      {restored && <p role="alert" className="px-ui-2 py-ui-1 type-caption text-ink-danger">
        Couldn’t load that filter. Showing your previous results.
      </p>}
      <div aria-busy={pending || undefined} inert={pending || undefined}>{children}</div>
    </PageSection>
  );
}
