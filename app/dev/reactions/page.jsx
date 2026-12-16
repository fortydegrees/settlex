import { notFound } from "next/navigation";
import { ReactionStudy } from "../../_features/dev/reactions/ReactionStudy";

export const metadata = { title: "Avatar reactions", robots: { index: false, follow: false } };

export default async function ReactionsPage({ searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { design, count, players } = await searchParams;
  return <ReactionStudy initialDesign={design} initialCount={count} fourPlayers={players === "4"} />;
}
