import {
  ArrowRightOnRectangleIcon,
  ChartBarIcon,
  ClockIcon,
  Cog6ToothIcon,
  PencilSquareIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";

// Personal pages live here rather than in the site nav. Only claimed accounts
// have a public profile and game history; guests do not.
const SYSTEM_ACCOUNT_MENU_ITEMS = [
  {
    label: "Your profile",
    icon: ChartBarIcon,
    action: "profile",
  },
  {
    label: "Your games",
    icon: ClockIcon,
    action: "games",
  },
  {
    label: "Account",
    icon: UserCircleIcon,
    action: "account",
  },
  {
    label: "Preferences",
    icon: Cog6ToothIcon,
    action: "identity",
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
          label: "Save profile",
          icon: UserCircleIcon,
          action: "saveProfile",
        },
        {
          label: "Edit profile",
          icon: PencilSquareIcon,
          action: "identity",
        },
        {
          label: "Sign out",
          icon: ArrowRightOnRectangleIcon,
          action: "signOut",
        },
      ]
    : SYSTEM_ACCOUNT_MENU_ITEMS;
