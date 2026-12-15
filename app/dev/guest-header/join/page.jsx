import { notFound } from "next/navigation";
import { savedIdentity } from "../../../_features/dev/storybook/accountFixtures";
import { createNameRoller } from "../names/suggestions";
import { GuestInvitePreview } from "./preview";

export const metadata = { title: "Guest invite", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function GuestInvitePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const nextName = createNameRoller({ exclude: [savedIdentity.name] });
  return <GuestInvitePreview initial={nextName()} />;
}
