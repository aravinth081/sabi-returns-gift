import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CalendarDays, Check, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  MONTH_OPTIONS,
  buildYearOptions,
  formatCurrentMonthKey,
  formatMonthYearBadge,
  parseMonthYearKey,
} from '@/lib/monthYearPickers';

interface MonthGridProps {
  selectedMonth: string | null;
  onSelectMonth: (monthValue: string) => void;
  tone: 'amber' | 'cyan';
  testIdPrefix: string;
}

function MonthGrid({ selectedMonth, onSelectMonth, tone, testIdPrefix }: MonthGridProps) {
  const activeClasses =
    tone === 'amber'
      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-lg shadow-amber-500/35 scale-105 ring-2 ring-amber-300'
      : 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-black shadow-lg shadow-cyan-500/40 scale-105 ring-2 ring-cyan-300';
  const idleClasses =
    tone === 'amber'
      ? 'text-slate-200 bg-[#141e33] hover:bg-amber-400/20 hover:text-amber-300 border border-white/5'
      : 'text-slate-200 bg-[#141e33] hover:bg-cyan-400/20 hover:text-cyan-300 border border-white/5';

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {MONTH_OPTIONS.map((m) => {
        const isActive = selectedMonth === m.value;
        return (
          <button
            key={m.value}
            type="button"
            data-testid={`${testIdPrefix}-month-${m.value}`}
            aria-pressed={isActive}
            onClick={() => onSelectMonth(m.value)}
            className={`py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
              isActive ? activeClasses : idleClasses
            }`}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

interface TargetMonthYearPickerProps {
  value: string;
  onChange: (nextMonthKey: string) => void;
  extraYears?: string[];
}

/**
 * Portal-rendered Month & Year picker for the Targets card.
 * Replaces native `<input type="month">` so changing both year and month is explicit and never clipped.
 */
export function TargetMonthYearPicker({
  value,
  onChange,
  extraYears = [],
}: TargetMonthYearPickerProps) {
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseMonthYearKey(value), [value]);
  const [pickerYear, setPickerYear] = useState<number>(parsed.year);

  useEffect(() => {
    setPickerYear(parsed.year);
  }, [parsed.year]);

  const yearOptions = useMemo(
    () => buildYearOptions(pickerYear, extraYears),
    [pickerYear, extraYears]
  );

  const commitYear = (nextYear: number) => {
    setPickerYear(nextYear);
    onChange(`${nextYear}-${parsed.month}`);
  };

  const handleSelectMonth = (monthVal: string) => {
    onChange(`${pickerYear}-${monthVal}`);
    setOpen(false);
  };

  const handleResetToCurrentMonth = () => {
    const todayKey = formatCurrentMonthKey();
    onChange(todayKey);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setPickerYear(parsed.year);
        }
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="target-month-trigger"
          className="flex items-center gap-1 text-[10px] font-black text-amber-300 bg-slate-900/90 hover:bg-slate-900 px-2 py-0.5 rounded-lg border border-amber-400/50 shadow-md cursor-pointer transition-all hover:scale-105 whitespace-nowrap shrink-0"
          title="Click to Change Month & Year"
        >
          <span className="whitespace-nowrap">{formatMonthYearBadge(value)}</span>
          <Pencil size={9} className="text-amber-400 ml-0.5 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        data-testid="target-month-popover"
        className="w-[244px] bg-[#0c1424] border-2 border-amber-400/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-3 z-[999] backdrop-blur-xl text-white"
      >
        {/* Explicit Year Stepper + Dropdown */}
        <div className="flex items-center justify-between gap-1.5 mb-2.5 px-1.5 py-1 bg-[#162238] rounded-xl border border-amber-400/35 shadow-inner">
          <button
            type="button"
            data-testid="target-prev-year-btn"
            aria-label="Previous Year"
            onClick={() => commitYear(pickerYear - 1)}
            className="text-slate-300 hover:text-amber-300 p-1 rounded-lg hover:bg-amber-400/10 cursor-pointer transition-colors"
            title="Previous Year"
          >
            <ChevronLeft size={15} />
          </button>

          <select
            aria-label="Target Year"
            data-testid="target-year-select"
            value={pickerYear}
            onChange={(e) => commitYear(parseInt(e.target.value, 10))}
            className="bg-[#0e172a] text-amber-300 font-black text-xs px-2 py-1 rounded-lg border border-amber-400/40 outline-none cursor-pointer text-center"
            title="Select Target Year"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr} className="bg-[#0f172a] text-white">
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="target-next-year-btn"
            aria-label="Next Year"
            onClick={() => commitYear(pickerYear + 1)}
            className="text-slate-300 hover:text-amber-300 p-1 rounded-lg hover:bg-amber-400/10 cursor-pointer transition-colors"
            title="Next Year"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <MonthGrid
          selectedMonth={parsed.year === pickerYear ? parsed.month : null}
          onSelectMonth={handleSelectMonth}
          tone="amber"
          testIdPrefix="target"
        />

        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="target-this-month-btn"
            onClick={handleResetToCurrentMonth}
            className="flex-1 py-1.5 px-2 text-[10px] font-black text-amber-300 hover:text-slate-950 bg-amber-500/15 hover:bg-amber-400 rounded-lg cursor-pointer transition-colors border border-amber-400/40 uppercase tracking-wider text-center"
          >
            This Month
          </button>
          <button
            type="button"
            data-testid="target-done-btn"
            onClick={() => setOpen(false)}
            className="py-1.5 px-2.5 text-[10px] font-black text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer transition-colors border border-white/15 uppercase tracking-wider"
          >
            Done
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface ParetoMonthPickerPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pickerYear: number;
  onPickerYearChange: (year: number) => void;
  revenueMonthKey: string;
  revenueYearKey: string;
  formattedMonthLabel: string;
  availableYears: string[];
  onSelectMonth: (monthVal: string, yearVal: number) => void;
  onClearMonth: () => void;
  onSelectFullYear: (yearVal: string) => void;
}

/**
 * Portal-rendered Month picker for Pareto Analyses.
 * Opens outside scroll/header clipping containers so all 12 months and year controls stay visible.
 */
export function ParetoMonthPickerPopover({
  open,
  onOpenChange,
  pickerYear,
  onPickerYearChange,
  revenueMonthKey,
  revenueYearKey,
  formattedMonthLabel,
  availableYears,
  onSelectMonth,
  onClearMonth,
  onSelectFullYear,
}: ParetoMonthPickerPopoverProps) {
  const yearOptions = useMemo(
    () => buildYearOptions(pickerYear, availableYears),
    [pickerYear, availableYears]
  );

  const selectedMonthInView = useMemo(() => {
    if (!revenueMonthKey) return null;
    const isYearMatching = !revenueYearKey || revenueYearKey === String(pickerYear);
    if (!isYearMatching) return null;
    return revenueMonthKey.includes('-') ? revenueMonthKey.split('-')[1] : revenueMonthKey;
  }, [revenueMonthKey, revenueYearKey, pickerYear]);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen && revenueYearKey && /^\d{4}$/.test(revenueYearKey)) {
          onPickerYearChange(parseInt(revenueYearKey, 10));
        }
        onOpenChange(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="pareto-month-trigger"
          className={`w-full flex items-center justify-center gap-1 px-1.5 py-1 border rounded-lg text-[10px] font-bold outline-none cursor-pointer shadow-inner tracking-tight transition-all ${
            revenueMonthKey
              ? 'border-cyan-400 text-cyan-300 bg-cyan-400/15 shadow-sm shadow-cyan-500/20 ring-1 ring-cyan-400/30'
              : 'border-white/20 text-slate-400 bg-[#162035] hover:border-cyan-400/60'
          }`}
          title="Filter by Month"
        >
          <Calendar size={11} className="text-cyan-400 shrink-0" />
          <span className="truncate">{revenueMonthKey ? formattedMonthLabel : 'Month'}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        data-testid="pareto-month-popover"
        className="w-[242px] bg-[#0c1424] border-2 border-cyan-400/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-3 z-[999] backdrop-blur-xl text-white"
      >
        <div className="flex items-center justify-between gap-1 mb-2.5 px-1.5 py-1 bg-[#162238] rounded-xl border border-cyan-400/30 shadow-inner">
          <button
            type="button"
            data-testid="pareto-month-prev-year-btn"
            aria-label="Previous Year"
            onClick={() => onPickerYearChange(pickerYear - 1)}
            className="text-slate-300 hover:text-cyan-300 p-1 rounded-lg hover:bg-cyan-400/10 cursor-pointer transition-colors"
            title="Previous Year"
          >
            <ChevronLeft size={15} />
          </button>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Pareto Month Picker Year"
              data-testid="pareto-month-year-select"
              value={pickerYear}
              onChange={(e) => onPickerYearChange(parseInt(e.target.value, 10))}
              className="bg-[#0e172a] text-cyan-300 font-black text-xs px-2 py-0.5 rounded-lg border border-cyan-400/35 outline-none cursor-pointer"
              title="Select Year"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr} className="bg-[#0f172a] text-white">
                  {yr}
                </option>
              ))}
            </select>
            {revenueYearKey && String(pickerYear) === revenueYearKey && (
              <span className="text-[8px] bg-purple-500/30 text-purple-300 px-1.5 py-0.5 rounded font-bold uppercase">
                Active
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="pareto-month-next-year-btn"
            aria-label="Next Year"
            onClick={() => onPickerYearChange(pickerYear + 1)}
            className="text-slate-300 hover:text-cyan-300 p-1 rounded-lg hover:bg-cyan-400/10 cursor-pointer transition-colors"
            title="Next Year"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <MonthGrid
          selectedMonth={selectedMonthInView}
          onSelectMonth={(monthVal) => {
            onSelectMonth(monthVal, pickerYear);
            onOpenChange(false);
          }}
          tone="cyan"
          testIdPrefix="pareto"
        />

        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center gap-1.5">
          {revenueMonthKey ? (
            <button
              type="button"
              data-testid="pareto-clear-month-btn"
              onClick={() => {
                onClearMonth();
                onOpenChange(false);
              }}
              className="flex-1 py-1.5 text-[10px] font-black text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-500/30 rounded-lg cursor-pointer transition-colors border border-rose-500/40 uppercase tracking-wider text-center"
            >
              ✕ All Months ({revenueYearKey || pickerYear})
            </button>
          ) : (
            <button
              type="button"
              data-testid="pareto-full-year-btn"
              onClick={() => {
                onSelectFullYear(String(pickerYear));
                onOpenChange(false);
              }}
              className="flex-1 py-1.5 text-[10px] font-black text-cyan-300 hover:text-white bg-cyan-500/15 hover:bg-cyan-500/30 rounded-lg cursor-pointer transition-colors border border-cyan-500/40 uppercase tracking-wider text-center"
            >
              Full Year {pickerYear}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface ParetoYearPickerPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  revenueYearKey: string;
  revenueMonthKey: string;
  formattedMonthLabel: string;
  availableYears: string[];
  onSelectYear: (yearVal: string) => void;
  onClearYear: () => void;
}

/**
 * Portal-rendered Year picker for Pareto Analyses.
 * Prevents clipping under the top bar or inside the KPI card container.
 */
export function ParetoYearPickerPopover({
  open,
  onOpenChange,
  revenueYearKey,
  revenueMonthKey,
  formattedMonthLabel,
  availableYears,
  onSelectYear,
  onClearYear,
}: ParetoYearPickerPopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="pareto-year-trigger"
          className={`w-full flex items-center justify-center gap-1 px-1.5 py-1 border rounded-lg text-[10px] font-bold outline-none cursor-pointer shadow-inner tracking-tight transition-all ${
            revenueYearKey
              ? 'border-purple-400 text-purple-300 bg-purple-400/15 shadow-sm shadow-purple-500/20 ring-1 ring-purple-400/30'
              : 'border-white/20 text-slate-400 bg-[#162035] hover:border-purple-400/60'
          }`}
          title="Filter by Year"
        >
          <CalendarDays size={11} className="text-purple-400 shrink-0" />
          <span className="truncate">{revenueYearKey || 'Year'}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        data-testid="pareto-year-popover"
        className="w-[158px] bg-[#0c1424] border-2 border-purple-400/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-2.5 z-[999] max-h-[240px] overflow-y-auto custom-scrollbar backdrop-blur-xl text-white"
      >
        <div className="text-[10px] font-black text-purple-300 uppercase tracking-wider mb-2 px-1 flex items-center justify-between">
          <span>Select Year</span>
          {revenueMonthKey && (
            <span className="text-[8px] text-cyan-300 bg-cyan-400/10 px-1 py-0.5 rounded font-black">
              {formattedMonthLabel}
            </span>
          )}
        </div>
        <div className="space-y-1">
          {availableYears.map((y) => {
            const isActive = revenueYearKey === y;
            return (
              <button
                key={y}
                type="button"
                data-testid={`pareto-year-option-${y}`}
                onClick={() => {
                  onSelectYear(y);
                  onOpenChange(false);
                }}
                className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all flex items-center justify-between ${
                  isActive
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/30 font-black ring-1 ring-purple-300'
                    : 'text-slate-200 bg-[#141e33] hover:bg-purple-400/20 hover:text-purple-300 border border-white/5'
                }`}
              >
                <span>{y}</span>
                {isActive && <Check size={12} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
        {revenueYearKey && (
          <button
            type="button"
            data-testid="pareto-clear-year-btn"
            onClick={() => {
              onClearYear();
              onOpenChange(false);
            }}
            className="w-full mt-2 py-1 text-[9px] font-bold text-rose-400 hover:text-white hover:bg-rose-500/30 rounded-lg cursor-pointer transition-colors border border-rose-500/30 uppercase tracking-wider text-center"
          >
            ✕ Clear Year
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
