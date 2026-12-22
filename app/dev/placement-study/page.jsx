import { notFound } from "next/navigation";
import { PlacementStudy } from "../../_features/dev/placement-study/PlacementStudy";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function PlacementStudyPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <PlacementStudy />;
}
