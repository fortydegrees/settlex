import {
  ArrowRightOnRectangleIcon,
  ClockIcon,
  Cog6ToothIcon,
} from "@heroicons/react/24/outline";

// The signed-in player’s personal pages and session actions.
const SYSTEM_ACCOUNT_MENU_ITEMS = [
  {
    label: "Your games",
    icon: ClockIcon,
    action: "games",
  },
  {
    label: "Account",
    icon: Cog6ToothIcon,
    action: "account",
  },
  {
    label: "Sign out",
    icon: ArrowRightOnRectangleIcon,
    action: "signOut",
  },
];

export const getSystemAccountMenuItems = (accountStatus) =>
  accountStatus === "claimed" ? SYSTEM_ACCOUNT_MENU_ITEMS : [];
