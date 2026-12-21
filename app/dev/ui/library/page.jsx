import { notFound } from "next/navigation";
import { ClarityLibrary } from "../../../_features/dev/ui/ClarityLibrary";

export default function ComponentLibraryPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ClarityLibrary />;
}
