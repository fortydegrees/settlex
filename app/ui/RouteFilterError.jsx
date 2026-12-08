"use client";

import React, { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageFrame, PageSection } from "./PageFrame";
import { PageState } from "./PageState";
import { currentFilterHref, recoverFilterNavigation } from "./filterNavigation";

export function RouteFilterError({ title, currentPath, account }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // A filter push added this history entry. Back restores the cached rows
    // even when the data source that failed is still unavailable.
    if (recoverFilterNavigation(currentFilterHref())) router.back();
  }, [router]);

  return (
    <PageFrame currentPath={currentPath} account={account}>
      <PageSection>
        <PageState variant="error" title={title} headingLevel={1} retrying={pending}
          onRetry={() => startTransition(() => router.refresh())} />
      </PageSection>
    </PageFrame>
  );
}
