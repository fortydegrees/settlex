import { notFound } from "next/navigation";
import { NameComparison } from "./preview";

export const metadata = { title: "Guest names", robots: { index: false, follow: false } };

export default function GuestNamesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <NameComparison />;
}
