import { notFound } from "next/navigation";
import { TradeStudy } from "../../_features/dev/trade-study/TradeStudy";

export default function TradeStudyPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <TradeStudy />;
}
