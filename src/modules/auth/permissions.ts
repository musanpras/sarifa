import type { Role } from "@/generated/prisma/enums";

/** Access matrix from the PRD ("Hak akses per peran"). Checked on the server for every action. */
export const PERMISSIONS = {
  "menu.manage": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "promo.manage": ["SUPER_ADMIN"],
  "outlet.settings": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "order.process": ["SUPER_ADMIN", "OUTLET_ADMIN", "STAFF"],
  "outlet.availability": ["SUPER_ADMIN", "OUTLET_ADMIN", "STAFF"],
  "order.assignCourier": ["SUPER_ADMIN", "OUTLET_ADMIN", "STAFF"],
  "delivery.update": ["SUPER_ADMIN", "COURIER"],
  "order.refund": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "order.adminCancel": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "report.view": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "settlement.manage": ["SUPER_ADMIN", "OUTLET_ADMIN"],
  "users.manage": ["SUPER_ADMIN"],
  "audit.view": ["SUPER_ADMIN", "OUTLET_ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const STAFF_ROLES: Role[] = ["STAFF", "COURIER", "OUTLET_ADMIN", "SUPER_ADMIN"];
export const ADMIN_ROLES: Role[] = ["OUTLET_ADMIN", "SUPER_ADMIN"];
export const OUTLET_PANEL_ROLES: Role[] = ["STAFF", "OUTLET_ADMIN", "SUPER_ADMIN"];

export const ROLE_LABEL: Record<Role, string> = {
  CUSTOMER: "Pelanggan",
  STAFF: "Staf outlet",
  COURIER: "Kurir",
  OUTLET_ADMIN: "Admin outlet",
  SUPER_ADMIN: "Super admin",
};

/** Where a signed-in staff member lands. */
export function homeFor(role: Role): string {
  switch (role) {
    case "COURIER":
      return "/kurir";
    case "STAFF":
      return "/outlet";
    case "OUTLET_ADMIN":
    case "SUPER_ADMIN":
      return "/admin";
    default:
      return "/akun";
  }
}

/**
 * Who may see a customer's phone and address on an order (PRD table):
 * admins always; staff only while the order is active; couriers only on their own orders.
 */
export function canSeeCustomerContact(role: Role, userId: string, order: { courierId: string | null; customerId: string | null; status: string }): boolean {
  if (role === "SUPER_ADMIN" || role === "OUTLET_ADMIN") return true;
  if (role === "STAFF") return !["COMPLETED", "CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"].includes(order.status);
  if (role === "COURIER") return order.courierId === userId;
  if (role === "CUSTOMER") return order.customerId === userId;
  return false;
}
