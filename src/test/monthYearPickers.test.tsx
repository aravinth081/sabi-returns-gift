import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  TargetMonthYearPicker,
  ParetoMonthPickerPopover,
  ParetoYearPickerPopover,
} from '../components/MonthYearPickers';
import {
  parseMonthYearKey,
  formatMonthYearBadge,
  buildYearOptions,
  MONTH_OPTIONS,
} from '../lib/monthYearPickers';

describe('MonthYearPickers helpers', () => {
  it('parses valid and malformed yyyy-MM keys safely without timezone shifts', () => {
    expect(parseMonthYearKey('2026-01')).toEqual({ year: 2026, month: '01' });
    expect(parseMonthYearKey('2025-12')).toEqual({ year: 2025, month: '12' });
    expect(formatMonthYearBadge('2026-01')).toBe('Jan 2026');
    expect(formatMonthYearBadge('2025-09')).toBe('Sep 2025');

    const fallback = new Date(2026, 5, 15);
    expect(parseMonthYearKey('invalid', fallback)).toEqual({ year: 2026, month: '06' });
  });

  it('builds sorted year options including extra historical years', () => {
    const years = buildYearOptions(2026, ['2021', '2032']);
    expect(years[0]).toBe(2021);
    expect(years).toContain(2026);
    expect(years[years.length - 1]).toBe(2032);
  });
});

describe('TargetMonthYearPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders outside overflow-hidden card containers and allows changing year via arrows, dropdown, and month grid', () => {
    function Harness() {
      const [monthKey, setMonthKey] = useState('2026-01');
      return (
        <div data-testid="clipped-card" className="overflow-hidden">
          <TargetMonthYearPicker value={monthKey} onChange={setMonthKey} extraYears={['2024', '2025', '2026', '2027']} />
        </div>
      );
    }

    render(<Harness />);

    const trigger = screen.getByTestId('target-month-trigger');
    expect(trigger).toHaveTextContent('Jan 2026');

    fireEvent.click(trigger);

    // Portal renders popover into document.body (outside overflow-hidden card)
    const popover = screen.getByTestId('target-month-popover');
    expect(screen.getByTestId('clipped-card').contains(popover)).toBe(false);

    // All 12 months are rendered
    MONTH_OPTIONS.forEach((m) => {
      expect(within(popover).getByTestId(`target-month-${m.value}`)).toHaveTextContent(m.label);
    });

    // Previous year arrow immediately switches target year while preserving month
    fireEvent.click(screen.getByTestId('target-prev-year-btn'));
    expect(screen.getByTestId('target-month-trigger')).toHaveTextContent('Jan 2025');

    // Next year arrow steps forward
    fireEvent.click(screen.getByTestId('target-next-year-btn'));
    expect(screen.getByTestId('target-month-trigger')).toHaveTextContent('Jan 2026');

    // Direct year dropdown jump works cleanly
    fireEvent.change(screen.getByTestId('target-year-select'), { target: { value: '2027' } });
    expect(screen.getByTestId('target-month-trigger')).toHaveTextContent('Jan 2027');

    // Selecting a month applies YYYY-MM and closes popover
    fireEvent.click(screen.getByTestId('target-month-11'));
    expect(screen.getByTestId('target-month-trigger')).toHaveTextContent('Nov 2027');
    expect(screen.queryByTestId('target-month-popover')).not.toBeInTheDocument();
  });

  it('jumps back to the current real-world month when clicking This Month', () => {
    const onChange = vi.fn();
    render(<TargetMonthYearPicker value="2024-03" onChange={onChange} />);

    fireEvent.click(screen.getByTestId('target-month-trigger'));
    fireEvent.click(screen.getByTestId('target-this-month-btn'));

    const now = new Date();
    const expectedKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    expect(onChange).toHaveBeenCalledWith(expectedKey);
    expect(screen.queryByTestId('target-month-popover')).not.toBeInTheDocument();
  });
});

describe('ParetoMonthPickerPopover & ParetoYearPickerPopover', () => {
  it('portals Pareto month popover out of scroll containers so top months and year header are never clipped', () => {
    const onSelectMonth = vi.fn();
    const onClearMonth = vi.fn();
    const onSelectFullYear = vi.fn();

    function Harness() {
      const [open, setOpen] = useState(false);
      const [pickerYear, setPickerYear] = useState(2026);
      return (
        <div data-testid="scroll-clip-parent" className="overflow-y-auto">
          <ParetoMonthPickerPopover
            open={open}
            onOpenChange={setOpen}
            pickerYear={pickerYear}
            onPickerYearChange={setPickerYear}
            revenueMonthKey=""
            revenueYearKey="2026"
            formattedMonthLabel="Month"
            availableYears={['2027', '2026', '2025']}
            onSelectMonth={onSelectMonth}
            onClearMonth={onClearMonth}
            onSelectFullYear={onSelectFullYear}
          />
        </div>
      );
    }

    render(<Harness />);

    fireEvent.click(screen.getByTestId('pareto-month-trigger'));

    const popover = screen.getByTestId('pareto-month-popover');
    // Must render outside overflow-y-auto scroll container so top rows (Jan-Apr + Year nav) cannot be hidden
    expect(screen.getByTestId('scroll-clip-parent').contains(popover)).toBe(false);

    // Explicitly verify top row (Jan, Feb, Mar, Apr) + Year controls are all present
    expect(within(popover).getByTestId('pareto-month-prev-year-btn')).toBeInTheDocument();
    expect(within(popover).getByTestId('pareto-month-year-select')).toHaveValue('2026');
    expect(within(popover).getByTestId('pareto-month-01')).toHaveTextContent('Jan');
    expect(within(popover).getByTestId('pareto-month-02')).toHaveTextContent('Feb');
    expect(within(popover).getByTestId('pareto-month-03')).toHaveTextContent('Mar');
    expect(within(popover).getByTestId('pareto-month-04')).toHaveTextContent('Apr');
    expect(within(popover).getByTestId('pareto-month-12')).toHaveTextContent('Dec');

    // Step back a year and pick March
    fireEvent.click(screen.getByTestId('pareto-month-prev-year-btn'));
    expect(within(popover).getByTestId('pareto-month-year-select')).toHaveValue('2025');

    fireEvent.click(screen.getByTestId('pareto-month-03'));
    expect(onSelectMonth).toHaveBeenCalledWith('03', 2025);
    expect(screen.queryByTestId('pareto-month-popover')).not.toBeInTheDocument();
  });

  it('portals Pareto year popover out of scroll containers and supports selecting and clearing year', () => {
    const onSelectYear = vi.fn();
    const onClearYear = vi.fn();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div data-testid="scroll-clip-parent" className="overflow-y-auto">
          <ParetoYearPickerPopover
            open={open}
            onOpenChange={setOpen}
            revenueYearKey="2026"
            revenueMonthKey="01"
            formattedMonthLabel="Jan"
            availableYears={['2027', '2026', '2025']}
            onSelectYear={onSelectYear}
            onClearYear={onClearYear}
          />
        </div>
      );
    }

    render(<Harness />);

    fireEvent.click(screen.getByTestId('pareto-year-trigger'));
    const popover = screen.getByTestId('pareto-year-popover');
    expect(screen.getByTestId('scroll-clip-parent').contains(popover)).toBe(false);

    fireEvent.click(screen.getByTestId('pareto-year-option-2025'));
    expect(onSelectYear).toHaveBeenCalledWith('2025');
    expect(screen.queryByTestId('pareto-year-popover')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('pareto-year-trigger'));
    fireEvent.click(screen.getByTestId('pareto-clear-year-btn'));
    expect(onClearYear).toHaveBeenCalledTimes(1);
  });
});
