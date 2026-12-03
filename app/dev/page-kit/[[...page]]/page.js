import { notFound } from "next/navigation";
import { PageKitDemoClient } from "../../../_features/dev/page-kit/PageKitDemoClient";

export const metadata = { title: "Page kit", robots: { index: false, follow: false } };

// /dev/page-kit/{history|leaderboard|lobbies}?state={content|loading|empty|error|signedOut}
export default async function PageKitDemoPage({ params, searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { page = [] } = await params;
  const { state = "content" } = (await searchParams) ?? {};
  return <PageKitDemoClient page={page[0] ?? "history"} initialState={state} />;
}
