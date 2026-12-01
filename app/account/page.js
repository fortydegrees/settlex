import { AccountPageClient } from "../_features/account/AccountPageClient";

export const metadata = { title: "Account", robots: { index: false, follow: false } };

export default function AccountPage({ searchParams }) {
  void searchParams;
  return <AccountPageClient />;
}
