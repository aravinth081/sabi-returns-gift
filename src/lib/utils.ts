import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPhoneNumber(phone: unknown): string {
  if (!phone) return "";
  const str = String(phone).trim();
  const digits = str.replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Matches phone numbers against queries copied with spaces or formatting (e.g. "82206 38753", "+91 82206 38753").
 * Falls back to digit-only matching only when the query contains no letters so serial/product searches do not false-match.
 */
export function matchesPhoneSearch(phoneValue: unknown, rawQuery: string): boolean {
  const trimmedQuery = String(rawQuery || "").trim().toLowerCase();
  if (!trimmedQuery) return true;

  const rawPhoneLower = String(phoneValue || "").toLowerCase();
  if (rawPhoneLower.includes(trimmedQuery)) return true;

  if (/[a-zA-Z]/.test(trimmedQuery)) return false;

  const queryDigits = trimmedQuery.replace(/\D/g, "");
  if (!queryDigits) return false;

  const phoneDigits = String(phoneValue || "").replace(/\D/g, "");
  if (!phoneDigits) return false;

  if (phoneDigits.includes(queryDigits)) return true;

  const normPhone = formatPhoneNumber(phoneDigits);
  const normQuery = formatPhoneNumber(queryDigits);
  if (queryDigits.length > 10 && normQuery.length >= 10 && normPhone.includes(normQuery)) {
    return true;
  }

  if (queryDigits.startsWith("0") && queryDigits.length > 1) {
    const withoutLeadingZeros = queryDigits.replace(/^0+/, "");
    if (withoutLeadingZeros && phoneDigits.includes(withoutLeadingZeros)) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether an order belongs to the given order type name (case-insensitive, trimmed),
 * preserving the fallback order type resolution when order.orderType is empty.
 */
export function doesOrderMatchOrderType(
  order: { orderType?: unknown; role?: unknown } | null | undefined,
  targetTypeName: string
): boolean {
  const target = String(targetTypeName || "").trim().toLowerCase();
  if (!target) return false;
  const explicitType = String(order?.orderType || "").trim().toLowerCase();
  if (explicitType) {
    return explicitType === target;
  }
  const fallbackType = order?.role === "Self" ? "sabi" : "thaaru";
  return fallbackType === target;
}

/**
 * Renames matching orders from prevTypeName to nextTypeName and returns both the updated list and changed records.
 */
export function renameOrderTypeInOrders<T extends { orderType?: unknown; role?: unknown }>(
  orders: T[],
  prevTypeName: string,
  nextTypeName: string
): { updatedOrders: T[]; changedOrders: T[] } {
  const prevTrimmed = String(prevTypeName || "").trim();
  const nextTrimmed = String(nextTypeName || "").trim();
  if (!prevTrimmed || !nextTrimmed || prevTrimmed === nextTrimmed) {
    return { updatedOrders: orders, changedOrders: [] };
  }

  const changedOrders: T[] = [];
  const updatedOrders = orders.map((order) => {
    if (!doesOrderMatchOrderType(order, prevTrimmed)) {
      return order;
    }
    const updated = { ...order, orderType: nextTrimmed };
    changedOrders.push(updated);
    return updated;
  });

  return { updatedOrders, changedOrders };
}

/**
 * Updates allowedOrderTypes and defaultOrderType on an employee record when an order type is renamed.
 */
export function renameOrderTypeInEmployee<
  T extends { allowedOrderTypes?: unknown; defaultOrderType?: unknown }
>(
  employee: T,
  prevTypeName: string,
  nextTypeName: string
): {
  updatedEmployee: T;
  changed: boolean;
  updatedFields: { allowedOrderTypes?: string[]; defaultOrderType?: string };
} {
  const prevTrimmed = String(prevTypeName || "").trim();
  const prevLower = prevTrimmed.toLowerCase();
  const nextTrimmed = String(nextTypeName || "").trim();
  if (!prevLower || !nextTrimmed || prevTrimmed === nextTrimmed) {
    return { updatedEmployee: employee, changed: false, updatedFields: {} };
  }

  let changed = false;
  const updatedFields: { allowedOrderTypes?: string[]; defaultOrderType?: string } = {};

  if (Array.isArray(employee?.allowedOrderTypes)) {
    let listChanged = false;
    const nextAllowed = employee.allowedOrderTypes.map((item) => {
      const val = String(item || "").trim();
      if (val.toLowerCase() === prevLower) {
        listChanged = true;
        return nextTrimmed;
      }
      return String(item || "");
    });
    if (listChanged) {
      const seen = new Set<string>();
      const deduped = nextAllowed.filter((item) => {
        const key = String(item || "").trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      updatedFields.allowedOrderTypes = deduped;
      changed = true;
    }
  }

  if (typeof employee?.defaultOrderType === "string" && employee.defaultOrderType.trim().toLowerCase() === prevLower) {
    updatedFields.defaultOrderType = nextTrimmed;
    changed = true;
  }

  if (!changed) {
    return { updatedEmployee: employee, changed: false, updatedFields: {} };
  }

  return {
    updatedEmployee: { ...employee, ...updatedFields },
    changed: true,
    updatedFields,
  };
}

