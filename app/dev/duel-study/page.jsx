import { notFound } from "next/navigation";
import { DuelStudy } from "../../_features/dev/duel-study/DuelStudy";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function DuelStudyPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DuelStudy />;
}
