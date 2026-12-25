export type Role =
  | "SYSTEM_ADMIN"
  | "HR_MANAGER"
  | "FINANCE_MANAGER"
  | "DEPARTMENT_HEAD"
  | "EMPLOYEE"
  | "USER";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  roles: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "claims",
    label: "Expense claims",
    href: "/claims",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "leave-management",
    label: "Leave Management",
    href: "/leave-management",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "user-management",
    label: "User Management",
    href: "user-management",
    roles: ["SYSTEM_ADMIN", "DEPARTMENT_HEAD"],
  },
  {
    id: "settings",
    label: "Settings",
    href: "settings",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER"],
  },
  {
    id: "finance",
    label: "Finance",
    href: "finance",
    roles: ["FINANCE_MANAGER", "SYSTEM_ADMIN"],
  },
  {
    id: "hr",
    label: "HR",
    href: "hr",
    roles: ["HR_MANAGER", "SYSTEM_ADMIN"],
  },
  {
    id: "departments",
    label: "Departments",
    href: "departments",
    roles: ["DEPARTMENT_HEAD", "SYSTEM_ADMIN"],
  },
  {
    id: "designation-management",
    label: "Designations",
    href: "/designation-management",
    roles: ["SYSTEM_ADMIN", "DEPARTMENT_HEAD"],
  },
  {
    id: "project",
    label: "My Projects",
    href: "/project",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "project-management",
    label: "Project Management",
    href: "/project-management",
    roles: ["SYSTEM_ADMIN", "DEPARTMENT_HEAD"],
  },
  {
    id: "organization",
    label: "Organization",
    href: "/organization",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "events",
    label: "Events",
    href: "/events",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "vacancies",
    label: "Vacancies",
    href: "/vacancies",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "vacancy-management",
    label: "Vacancy Management",
    href: "/vacancy-management",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER"],
  },
  {
    id: "referrals",
    label: "My Referrals",
    href: "/referrals",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "referral-review",
    label: "Referral Review",
    href: "/referral-review",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER"],
  },
  {
    id: "documents",
    label: "My documents",
    href: "/documents",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "letters",
    label: "Letters",
    href: "/letters",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "letter-review",
    label: "Letter Review",
    href: "/letters/review",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER"],
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
  {
    id: "logout",
    label: "Logout",
    href: "/auth",
    roles: ["SYSTEM_ADMIN", "HR_MANAGER", "FINANCE_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE", "USER"],
  },
];

/**
 * Returns the navigation items that the user with the given roles should see.
 * Accepts an array of roles (strings) and returns unique NavItem entries.
 */
export function getNavItemsForRoles(userRoles: Role[] | string[]): NavItem[] {
  const roleSet = new Set((userRoles || []).map((r) => String(r)));
  return NAV_ITEMS.filter((item) => item.roles.some((r) => roleSet.has(r)));
}

export default NAV_ITEMS;

import { Home, User, Settings, DollarSign, Users, Layers, LogOut, BriefcaseBusiness, CalendarDays, Bell, FileText, Mail, MailCheck } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

export const ICONS_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  "claims": DollarSign,
  "leave-management": BriefcaseBusiness,
  dashboard: Home,
  organization: Users,
  "user-management": Users,
  profile: User,
  settings: Settings,
  finance: DollarSign,
  hr: Users,
  departments: Layers,
  "designation-management": BriefcaseBusiness,
  project: BriefcaseBusiness,
  "project-management": BriefcaseBusiness,
  events: CalendarDays,
  vacancies: BriefcaseBusiness,
  "vacancy-management": BriefcaseBusiness,
  referrals: Users,
  "referral-review": Users,
  documents: FileText,
  letters: Mail,
  "letter-review": MailCheck,
  notifications: Bell,
  logout: LogOut,
};
