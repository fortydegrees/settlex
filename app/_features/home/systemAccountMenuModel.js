import {
  ArrowRightOnRectangleIcon,
  ClockIcon,
  Cog6ToothIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";

// Personal pages live here rather than in the site nav. Only claimed accounts
// have a public profile and game history; guests do not.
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
  accountStatus !== "claimed"
    ? [
        {
          label: "Sign up",
          icon: UserCircleIcon,
          action: "saveProfile",
        },
        {
          label: "Sign out",
          icon: ArrowRightOnRectangleIcon,
          action: "signOut",
        },
      ]
    : SYSTEM_ACCOUNT_MENU_ITEMS;
