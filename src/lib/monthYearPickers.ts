export interface MonthOption {
  value: string;
  label: string;
  fullLabel: string;
}

export const MONTH_OPTIONS: MonthOption[] = [
  { value: '01', label: 'Jan', fullLabel: 'January' },
  { value: '02', label: 'Feb', fullLabel: 'February' },
  { value: '03', label: 'Mar', fullLabel: 'March' },
  { value: '04', label: 'Apr', fullLabel: 'April' },
  { value: '05', label: 'May', fullLabel: 'May' },
  { value: '06', label: 'Jun', fullLabel: 'June' },
  { value: '07', label: 'Jul', fullLabel: 'July' },
  { value: '08', label: 'Aug', fullLabel: 'August' },
  { value: '09', label: 'Sep', fullLabel: 'September' },
  { value: '10', label: 'Oct', fullLabel: 'October' },
  { value: '11', label: 'Nov', fullLabel: 'November' },
  { value: '12', label: 'Dec', fullLabel: 'December' },
];

/** Parses a `yyyy-MM` string without timezone drift, falling back cleanly if malformed. */
export function parseMonthYearKey(
  monthKey: string,
  fallbackDate: Date = new Date()
): { year: number; month: string } {
  const match = /^(\d{4})-(\d{1,2})/.exec(String(monthKey || '').trim());
  if (match) {
    const parsedYear = parseInt(match[1], 10);
    const parsedMonthNum = parseInt(match[2], 10);
    if (!Number.isNaN(parsedYear) && parsedMonthNum >= 1 && parsedMonthNum <= 12) {
      return {
        year: parsedYear,
        month: String(parsedMonthNum).padStart(2, '0'),
      };
    }
  }
  return {
    year: fallbackDate.getFullYear(),
    month: String(fallbackDate.getMonth() + 1).padStart(2, '0'),
  };
}

export function formatMonthYearBadge(monthKey: string): string {
  const { year, month } = parseMonthYearKey(monthKey);
  const found = MONTH_OPTIONS.find((m) => m.value === month);
  return `${found ? found.label : month} ${year}`;
}

export function formatCurrentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function buildYearOptions(centerYear: number, extraYears: string[] = []): number[] {
  const yearSet = new Set<number>();
  const currentYear = new Date().getFullYear();
  const minYear = Math.min(currentYear - 4, centerYear - 2);
  const maxYear = Math.max(currentYear + 4, centerYear + 2);
  for (let y = minYear; y <= maxYear; y += 1) {
    yearSet.add(y);
  }
  extraYears.forEach((raw) => {
    if (/^\d{4}$/.test(String(raw))) {
      yearSet.add(parseInt(raw, 10));
    }
  });
  return Array.from(yearSet).sort((a, b) => a - b);
}
