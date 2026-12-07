import React, { useState, useMemo } from 'react';
import {
  X,
  TrendingUp,
  Calendar,
  Filter,
  BarChart3,
  Award,
  Layers,
  ChevronDown,
  Download,
  Printer,
  Sparkles,
  PieChart as PieChartIcon,
  HelpCircle,
  FileSpreadsheet,
  Info,
  User,
  Tag,
  RotateCcw,
  Archive,
  Package
} from 'lucide-react';
import {
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  ReferenceLine,
  Cell
} from 'recharts';

export interface ParetoAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: any[];
  initialDateType?: string;
  initialRole?: string;
  initialType?: string;
  initialDashboard?: string;
  initialInventory?: string;
  inventoriesList?: any[];
  customPricesMap?: Record<string, number>;
  managedChocPricesMap?: Record<string, { retail: number; wholesale: number }>;
  orderTypes?: any[];
}

// Helper to normalize date strings to YYYY-MM-DD
const parseToYYYYMMDD = (dateStr: any): string => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (str.includes('-')) {
    const parts = str.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  const currentYear = new Date().getFullYear();
  const d = new Date(`${str} ${currentYear}`);
  if (!isNaN(d.getTime())) {
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
  }
  return '';
};

// Formatter for Currency
const formatINR = (val: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(val || 0);
};

export const ParetoAnalysisModal: React.FC<ParetoAnalysisModalProps> = ({
  isOpen,
  onClose,
  orders,
  initialDateType = 'Dispatch Date',
  initialRole = 'All',
  initialType = 'All',
  initialDashboard = 'Dashboard 1',
  initialInventory = 'Inventory 1',
  inventoriesList = [],
  customPricesMap = {},
  managedChocPricesMap = {},
  orderTypes = []
}) => {
  // Navigation / Tabs
  const [activeTab, setActiveTab] = useState<'pareto' | 'weekly' | 'monthly' | 'overview'>('pareto');

  // Filter 1: Date basis dropdown (Order Date, Dispatch Date, Function Date)
  const [dateType, setDateType] = useState<string>(
    ['Order Date', 'Dispatch Date', 'Function Date'].includes(initialDateType)
      ? initialDateType
      : 'Dispatch Date'
  );

  // Filter 2: Year dropdown (Extracted from orders or default to current year, explicitly supporting 2027)
  const currentSystemYear = new Date().getFullYear();
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    set.add(String(currentSystemYear));
    set.add(String(currentSystemYear - 1));
    set.add(String(currentSystemYear + 1));
    set.add('2027'); // Explicitly guaranteed year support for 2027
    orders.forEach(o => {
      const dt = parseToYYYYMMDD(o.dispatchDate || o.deliveryDate || o.orderDate || o.functionDate);
      if (dt) {
        const y = dt.split('-')[0];
        if (y && y.length === 4) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [orders, currentSystemYear]);

  const [selectedYear, setSelectedYear] = useState<string>(String(currentSystemYear));

  // Filter 3: Month dropdown (Both separately as requested)
  const currentMonthNum = String(new Date().getMonth() + 1).padStart(2, '0');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthNum);

  // Filter 4: Week-wise dropdown (week 1, week 2, week 3, week 4, all weeks)
  const [selectedWeek, setSelectedWeek] = useState<string>('all');

  // Filter 5: Date from and to selection
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({ from: '', to: '' });
  const [isCustomRange, setIsCustomRange] = useState<boolean>(false);

  // Filter 6: Role dropdown (All Roles, Self, Others, + custom)
  const [selectedRole, setSelectedRole] = useState<string>(initialRole || 'All');

  // Filter 7: Order Type dropdown (All Types, Sabi, Thaaru, Choco Wrapz, + custom)
  const [selectedType, setSelectedType] = useState<string>(initialType || 'All');

  // Filter 8: Inventory selection dropdown (Inventory 1, Inventory 2, + dynamic)
  const [selectedInventory, setSelectedInventory] = useState<string>(initialInventory || 'Inventory 1');

  // Sync initialRole, initialType, and initialInventory when modal opens
  React.useEffect(() => {
    if (isOpen) {
      if (initialRole) setSelectedRole(initialRole);
      if (initialType) setSelectedType(initialType);
      if (initialInventory) setSelectedInventory(initialInventory);
    }
  }, [isOpen, initialRole, initialType, initialInventory]);

  // Extract available inventories dynamically
  const availableInventories = useMemo(() => {
    const set = new Set<string>();
    set.add('Inventory 1');
    set.add('Inventory 2');
    if (Array.isArray(inventoriesList) && inventoriesList.length > 0) {
      inventoriesList.forEach((item: any, idx: number) => {
        const name = typeof item === 'string' ? item.trim() : String(item?.name || item?.inventory || `Inventory ${idx + 1}`).trim();
        if (name) set.add(name);
      });
    }
    orders.forEach(o => {
      const inv = String(o.inventory || '').trim();
      if (inv) set.add(inv);
    });
    return Array.from(set);
  }, [orders, inventoriesList]);

  // Extract available roles dynamically from orders and defaults
  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    set.add('Self');
    set.add('Others');

    orders.forEach(o => {
      if (o.role && typeof o.role === 'string') {
        const trimmed = o.role.trim();
        if (trimmed && trimmed.toLowerCase() !== 'all') {
          const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
          set.add(capitalized);
        }
      }
    });

    return Array.from(set);
  }, [orders]);

  // Extract available order types dynamically from props, localStorage, and orders
  const availableTypes = useMemo(() => {
    const set = new Set<string>();

    if (Array.isArray(orderTypes) && orderTypes.length > 0) {
      orderTypes.forEach((ot: any) => {
        const name = typeof ot === 'string' ? ot.trim() : String(ot?.name || ot?.orderType || '').trim();
        if (name && name.toLowerCase() !== 'all') set.add(name);
      });
    }

    try {
      const saved = localStorage.getItem('sabi_order_types');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: any) => {
            const name = typeof item === 'string' ? item.trim() : String(item?.name || item?.orderType || '').trim();
            if (name && name.toLowerCase() !== 'all') set.add(name);
          });
        }
      }
    } catch (e) {}

    orders.forEach(o => {
      if (o.orderType && typeof o.orderType === 'string') {
        const trimmed = o.orderType.trim();
        if (trimmed && trimmed.toLowerCase() !== 'all') set.add(trimmed);
      }
    });

    if (set.size === 0) {
      set.add('Sabi');
      set.add('Thaaru');
      set.add('Choco Wrapz');
    }

    return Array.from(set);
  }, [orderTypes, orders]);

  // Month names dictionary
  const monthsList = [
    { value: '01', name: 'January' },
    { value: '02', name: 'February' },
    { value: '03', name: 'March' },
    { value: '04', name: 'April' },
    { value: '05', name: 'May' },
    { value: '06', name: 'June' },
    { value: '07', name: 'July' },
    { value: '08', name: 'August' },
    { value: '09', name: 'September' },
    { value: '10', name: 'October' },
    { value: '11', name: 'November' },
    { value: '12', name: 'December' }
  ];

  // Helper to compute date range when Year/Month/Week changes
  const updateRangeFromDropdowns = (y: string, m: string, w: string) => {
    if (!y || !m || m === 'all') {
      if (y && m === 'all') {
        setDateRange({
          from: `${y}-01-01`,
          to: `${y}-12-31`
        });
      }
      return;
    }
    const yearInt = parseInt(y, 10);
    const monthInt = parseInt(m, 10);
    const lastDay = new Date(yearInt, monthInt, 0).getDate();

    if (w === 'week1') {
      setDateRange({
        from: `${y}-${m}-01`,
        to: `${y}-${m}-07`
      });
    } else if (w === 'week2') {
      setDateRange({
        from: `${y}-${m}-08`,
        to: `${y}-${m}-14`
      });
    } else if (w === 'week3') {
      setDateRange({
        from: `${y}-${m}-15`,
        to: `${y}-${m}-21`
      });
    } else if (w === 'week4') {
      setDateRange({
        from: `${y}-${m}-22`,
        to: `${y}-${m}-${String(lastDay).padStart(2, '0')}`
      });
    } else {
      // All weeks of the month
      setDateRange({
        from: `${y}-${m}-01`,
        to: `${y}-${m}-${String(lastDay).padStart(2, '0')}`
      });
    }
  };

  // Sync date range whenever Year, Month, or Week dropdown changes
  const handleYearChange = (year: string) => {
    setSelectedYear(year);
    setIsCustomRange(false);
    updateRangeFromDropdowns(year, selectedMonth, selectedWeek);
  };

  const handleMonthChange = (month: string) => {
    setSelectedMonth(month);
    setIsCustomRange(false);
    updateRangeFromDropdowns(selectedYear, month, selectedWeek);
  };

  const handleWeekChange = (week: string) => {
    setSelectedWeek(week);
    setIsCustomRange(false);
    updateRangeFromDropdowns(selectedYear, selectedMonth, week);
  };

  const handleFromDateChange = (val: string) => {
    setIsCustomRange(true);
    setDateRange(prev => ({ ...prev, from: val }));
  };

  const handleToDateChange = (val: string) => {
    setIsCustomRange(true);
    setDateRange(prev => ({ ...prev, to: val }));
  };

  // Initialize date range on mount or when opening
  React.useEffect(() => {
    if (isOpen && !dateRange.from && !dateRange.to) {
      updateRangeFromDropdowns(selectedYear, selectedMonth, selectedWeek);
    }
  }, [isOpen, selectedYear, selectedMonth, selectedWeek]);

  // Extract target date from order based on active dateType
  const getOrderTargetDate = (order: any): string => {
    if (dateType === 'Order Date') return parseToYYYYMMDD(order.orderDate);
    if (dateType === 'Function Date') return parseToYYYYMMDD(order.functionDate);
    // Dispatch Date
    return parseToYYYYMMDD(order.dispatchDate || order.deliveryDate || order.functionDate || order.orderDate);
  };

  // 1. FILTERED ORDERS for the active range, role, and order type
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      if (order.status === 'Cancelled' || order.orderStatus === 'cancelled') return false;
      const targetDate = getOrderTargetDate(order);
      if (!targetDate) return false;

      if (dateRange.from && targetDate < dateRange.from) return false;
      if (dateRange.to && targetDate > dateRange.to) return false;

      // Role filter check
      if (selectedRole !== 'All') {
        const fallbackRole = order.orderType === 'Self' ? 'Self' : 'Others';
        const orderRole = order.role || fallbackRole;
        if (String(orderRole).trim().toLowerCase() !== selectedRole.trim().toLowerCase()) {
          return false;
        }
      }

      // Order Type filter check
      if (selectedType !== 'All') {
        const orderTypeVal = order.orderType || 'Thaaru';
        if (String(orderTypeVal).trim().toLowerCase() !== selectedType.trim().toLowerCase()) {
          return false;
        }
      }

      // Inventory filter check (Selecting Inventory 1 / Inventory 2 isolates records strictly)
      if (selectedInventory && selectedInventory !== 'All') {
        const orderInv = order.inventory || 'Inventory 1';
        if (orderInv.trim().toLowerCase() !== selectedInventory.trim().toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [orders, dateType, dateRange, selectedRole, selectedType, selectedInventory]);

  // 2. PRODUCT-WISE PARETO ANALYSIS DATA
  const paretoData = useMemo(() => {
    const map: Record<string, { name: string; quantity: number; orderCount: number; totalRevenue: number }> = {};
    let totalQuantityAll = 0;

    filteredOrders.forEach(order => {
      const chocolateStr = String(order.chocolate || order.productName || '').trim();
      if (!chocolateStr) return;

      const chocs = chocolateStr.split(',').map(c => c.trim()).filter(Boolean);
      const countParts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);

      chocs.forEach((cName, idx) => {
        const qty = countParts[idx] !== undefined ? countParts[idx] : (countParts[0] || 0);
        if (qty <= 0) return;

        const normalizedName = cName.charAt(0).toUpperCase() + cName.slice(1);
        if (!map[normalizedName]) {
          map[normalizedName] = {
            name: normalizedName,
            quantity: 0,
            orderCount: 0,
            totalRevenue: 0
          };
        }
        map[normalizedName].quantity += qty;
        map[normalizedName].orderCount += 1;
        totalQuantityAll += qty;
      });
    });

    // Sort descending by quantity sold
    const sorted = Object.values(map).sort((a, b) => b.quantity - a.quantity);

    // Compute individual % and cumulative %
    let runningCumulativeQty = 0;
    const classified = sorted.map((item, index) => {
      runningCumulativeQty += item.quantity;
      const percentage = totalQuantityAll > 0 ? (item.quantity / totalQuantityAll) * 100 : 0;
      const cumulativePercentage = totalQuantityAll > 0 ? (runningCumulativeQty / totalQuantityAll) * 100 : 0;

      // Pareto ABC Grouping:
      // Group A: Cumulative % up to 80% (Core Top 80% Sellers)
      // Group B: Cumulative % between 80% and 95% (Moderate Sellers)
      // Group C: Cumulative % > 95% (Remaining 5% Tail)
      let group: 'A' | 'B' | 'C' = 'A';
      const prevCum = cumulativePercentage - percentage;
      if (prevCum >= 80) {
        if (prevCum >= 95) {
          group = 'C';
        } else {
          group = 'B';
        }
      } else {
        group = 'A';
      }

      return {
        ...item,
        rank: index + 1,
        percentage: Number(percentage.toFixed(2)),
        cumulativePercentage: Number(cumulativePercentage.toFixed(2)),
        cumulativeQuantity: runningCumulativeQty,
        group
      };
    });

    const groupA = classified.filter(i => i.group === 'A');
    const groupB = classified.filter(i => i.group === 'B');
    const groupC = classified.filter(i => i.group === 'C');

    const groupAQty = groupA.reduce((s, i) => s + i.quantity, 0);
    const groupBQty = groupB.reduce((s, i) => s + i.quantity, 0);
    const groupCQty = groupC.reduce((s, i) => s + i.quantity, 0);

    return {
      items: classified,
      totalQuantity: totalQuantityAll,
      totalVarieties: classified.length,
      topItem: classified[0] || null,
      groupA: {
        items: groupA,
        count: groupA.length,
        quantity: groupAQty,
        percent: totalQuantityAll > 0 ? Number(((groupAQty / totalQuantityAll) * 100).toFixed(1)) : 0
      },
      groupB: {
        items: groupB,
        count: groupB.length,
        quantity: groupBQty,
        percent: totalQuantityAll > 0 ? Number(((groupBQty / totalQuantityAll) * 100).toFixed(1)) : 0
      },
      groupC: {
        items: groupC,
        count: groupC.length,
        quantity: groupCQty,
        percent: totalQuantityAll > 0 ? Number(((groupCQty / totalQuantityAll) * 100).toFixed(1)) : 0
      }
    };
  }, [filteredOrders]);

  // 3. WEEK-WISE ANALYSIS DATA (Daily breakdown + 4-week comparison)
  const weekWiseData = useMemo(() => {
    const yearInt = parseInt(selectedYear, 10);
    const monthInt = selectedMonth === 'all' ? 1 : parseInt(selectedMonth, 10);
    const daysInMonth = new Date(yearInt, monthInt, 0).getDate();

    // Determine day range for the current view
    let startDay = 1;
    let endDay = 7;
    let weekLabel = 'Week 1 (Days 1 - 7)';

    if (selectedWeek === 'week1') {
      startDay = 1;
      endDay = 7;
      weekLabel = 'Week 1 (Days 1 - 7)';
    } else if (selectedWeek === 'week2') {
      startDay = 8;
      endDay = 14;
      weekLabel = 'Week 2 (Days 8 - 14)';
    } else if (selectedWeek === 'week3') {
      startDay = 15;
      endDay = 21;
      weekLabel = 'Week 3 (Days 15 - 21)';
    } else if (selectedWeek === 'week4') {
      startDay = 22;
      endDay = daysInMonth;
      weekLabel = `Week 4 (Days 22 - ${daysInMonth})`;
    } else {
      // All weeks: evaluate all days of month
      startDay = 1;
      endDay = daysInMonth;
      weekLabel = `Full Month (Days 1 - ${daysInMonth})`;
    }

    // A. Daily Breakdown Calculation
    const daysReport = [];
    let weekTotalCustomers = 0;
    let weekTotalChocolates = 0;
    let weekTotalSales = 0;

    for (let d = startDay; d <= endDay; d++) {
      const dayNumStr = String(d).padStart(2, '0');
      const dateStr = `${selectedYear}-${selectedMonth}-${dayNumStr}`;
      const dateObj = new Date(yearInt, monthInt - 1, d);
      const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
      const fullDateDisplay = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

      // Find all orders for this day
      const dayOrders = filteredOrders.filter(order => {
        return getOrderTargetDate(order) === dateStr;
      });

      // Calculate customer count: distinct customers (phone/name/id)
      const customerSet = new Set<string>();
      let dayChocolates = 0;
      let dayRevenue = 0;

      dayOrders.forEach(o => {
        const custKey = o.phone ? String(o.phone).trim() : (o.name ? String(o.name).trim().toLowerCase() : o.id);
        customerSet.add(custKey);

        // Sum chocolate count
        const countParts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
        const orderChocTotal = countParts.reduce((acc, val) => acc + val, 0);
        dayChocolates += orderChocTotal;

        // Sales estimate from advance + pending or totalPrice
        const total = Number(o.totalPrice || o.chocolatePrice || 0);
        dayRevenue += total;
      });

      const custCount = customerSet.size;
      weekTotalCustomers += custCount;
      weekTotalChocolates += dayChocolates;
      weekTotalSales += dayRevenue;

      daysReport.push({
        dayNumber: d,
        dayLabel: `Day ${d - startDay + 1}`,
        dateStr,
        dayOfWeek,
        fullDateDisplay,
        customersCount: custCount,
        chocolatesSold: dayChocolates,
        salesAmount: dayRevenue,
        avgChocPerCustomer: custCount > 0 ? Math.round(dayChocolates / custCount) : 0
      });
    }

    // Attach percentage share of the week's total chocolates
    const daysWithPercent = daysReport.map(item => ({
      ...item,
      percentageOfWeek: weekTotalChocolates > 0
        ? Number(((item.chocolatesSold / weekTotalChocolates) * 100).toFixed(1))
        : 0
    }));

    const numDays = endDay - startDay + 1;
    const dailyAvgCustomers = numDays > 0 ? (weekTotalCustomers / numDays).toFixed(1) : '0';
    const dailyAvgChocolates = numDays > 0 ? Math.round(weekTotalChocolates / numDays) : 0;
    const avgChocolatesPerCustomer = weekTotalCustomers > 0 ? Math.round(weekTotalChocolates / weekTotalCustomers) : 0;

    // Peak day
    const peakDay = [...daysWithPercent].sort((a, b) => b.chocolatesSold - a.chocolatesSold)[0] || null;

    // B. Monthly 4-Week Comparison Breakdown
    const getWeekSummary = (wNum: number, s: number, e: number, wName: string) => {
      let wCustSet = new Set<string>();
      let wChocs = 0;
      let wSales = 0;

      for (let day = s; day <= e; day++) {
        const dayStr = `${selectedYear}-${selectedMonth}-${String(day).padStart(2, '0')}`;
        const dayOrders = orders.filter(o => {
          if (o.status === 'Cancelled' || o.orderStatus === 'cancelled') return false;
          if (getOrderTargetDate(o) !== dayStr) return false;

          // Role filter check
          if (selectedRole !== 'All') {
            const fallbackRole = o.orderType === 'Self' ? 'Self' : 'Others';
            const orderRole = o.role || fallbackRole;
            if (String(orderRole).trim().toLowerCase() !== selectedRole.trim().toLowerCase()) {
              return false;
            }
          }

          // Order Type filter check
          if (selectedType !== 'All') {
            const orderTypeVal = o.orderType || 'Thaaru';
            if (String(orderTypeVal).trim().toLowerCase() !== selectedType.trim().toLowerCase()) {
              return false;
            }
          }

          return true;
        });

        dayOrders.forEach(o => {
          const custKey = o.phone ? String(o.phone).trim() : (o.name ? String(o.name).trim().toLowerCase() : o.id);
          wCustSet.add(custKey);
          const countParts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
          wChocs += countParts.reduce((acc, val) => acc + val, 0);
          wSales += Number(o.totalPrice || o.chocolatePrice || 0);
        });
      }

      const totalCust = wCustSet.size;
      const daysCount = e - s + 1;
      return {
        weekNum: wNum,
        weekName: wName,
        daysCount,
        customers: totalCust,
        chocolates: wChocs,
        sales: wSales,
        dailyAvgCust: daysCount > 0 ? (totalCust / daysCount).toFixed(1) : '0',
        dailyAvgChoc: daysCount > 0 ? Math.round(wChocs / daysCount) : 0
      };
    };

    const w1 = getWeekSummary(1, 1, 7, 'Week 1 (Days 1 - 7)');
    const w2 = getWeekSummary(2, 8, 14, 'Week 2 (Days 8 - 14)');
    const w3 = getWeekSummary(3, 15, 21, 'Week 3 (Days 15 - 21)');
    const w4 = getWeekSummary(4, 22, daysInMonth, `Week 4 (Days 22 - ${daysInMonth})`);

    const monthTotalChocolates = w1.chocolates + w2.chocolates + w3.chocolates + w4.chocolates;
    const monthTotalCustomers = w1.customers + w2.customers + w3.customers + w4.customers;
    const monthTotalSales = w1.sales + w2.sales + w3.sales + w4.sales;

    const weeklyComparison = [w1, w2, w3, w4].map(w => ({
      ...w,
      percentOfMonthChocolates: monthTotalChocolates > 0
        ? Number(((w.chocolates / monthTotalChocolates) * 100).toFixed(1))
        : 0,
      percentOfMonthCustomers: monthTotalCustomers > 0
        ? Number(((w.customers / monthTotalCustomers) * 100).toFixed(1))
        : 0
    }));

    return {
      weekLabel,
      days: daysWithPercent,
      weekTotalCustomers,
      weekTotalChocolates,
      weekTotalSales,
      dailyAvgCustomers,
      dailyAvgChocolates,
      avgChocolatesPerCustomer,
      peakDay,
      weeklyComparison,
      monthTotalChocolates,
      monthTotalCustomers,
      monthTotalSales
    };
  }, [filteredOrders, orders, selectedYear, selectedMonth, selectedWeek, dateType, selectedRole, selectedType]);

  // 4. MONTH-WISE ANALYSIS DATA (12-Month breakdown for the selected year)
  const monthWiseData = useMemo(() => {
    const monthsData = [];
    let yearTotalCustomers = 0;
    let yearTotalChocolates = 0;
    let yearTotalSales = 0;

    // Filter orders matching the selected year, role, type, inventory, dateType
    const yearOrders = orders.filter(order => {
      if (order.status === 'Cancelled' || order.orderStatus === 'cancelled') return false;
      const targetDate = getOrderTargetDate(order);
      if (!targetDate || !targetDate.startsWith(selectedYear)) return false;

      // Role filter check
      if (selectedRole !== 'All') {
        const fallbackRole = order.orderType === 'Self' ? 'Self' : 'Others';
        const orderRole = order.role || fallbackRole;
        if (String(orderRole).trim().toLowerCase() !== selectedRole.trim().toLowerCase()) {
          return false;
        }
      }

      // Order Type filter check
      if (selectedType !== 'All') {
        const orderTypeVal = order.orderType || 'Thaaru';
        if (String(orderTypeVal).trim().toLowerCase() !== selectedType.trim().toLowerCase()) {
          return false;
        }
      }

      // Inventory filter check
      if (selectedInventory && selectedInventory !== 'All') {
        const orderInv = order.inventory || 'Inventory 1';
        if (orderInv.trim().toLowerCase() !== selectedInventory.trim().toLowerCase()) {
          return false;
        }
      }

      return true;
    });

    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    const fullMonthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    for (let m = 1; m <= 12; m++) {
      const monthStr = String(m).padStart(2, '0');
      const prefix = `${selectedYear}-${monthStr}`;

      const mOrders = yearOrders.filter(o => {
        const d = getOrderTargetDate(o);
        return d && d.startsWith(prefix);
      });

      const customerSet = new Set<string>();
      let mChocolates = 0;
      let mRevenue = 0;

      mOrders.forEach(o => {
        const custKey = o.phone ? String(o.phone).trim() : (o.name ? String(o.name).trim().toLowerCase() : o.id);
        customerSet.add(custKey);

        const countParts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
        const orderChocTotal = countParts.reduce((acc, val) => acc + val, 0);
        mChocolates += orderChocTotal;

        const total = Number(o.totalPrice || o.chocolatePrice || 0);
        mRevenue += total;
      });

      const custCount = customerSet.size;
      yearTotalCustomers += custCount;
      yearTotalChocolates += mChocolates;
      yearTotalSales += mRevenue;

      monthsData.push({
        monthNumber: m,
        monthCode: monthStr,
        monthShort: monthNames[m - 1],
        monthFull: fullMonthNames[m - 1],
        monthLabel: `${monthNames[m - 1]} ${selectedYear}`,
        customersCount: custCount,
        chocolatesSold: mChocolates,
        salesAmount: mRevenue,
        avgChocPerCustomer: custCount > 0 ? Math.round(mChocolates / custCount) : 0,
        ordersCount: mOrders.length
      });
    }

    const monthsWithPercent = monthsData.map(item => ({
      ...item,
      percentageOfYear: yearTotalChocolates > 0
        ? Number(((item.chocolatesSold / yearTotalChocolates) * 100).toFixed(1))
        : 0
    }));

    const monthlyAvgCustomers = (yearTotalCustomers / 12).toFixed(1);
    const monthlyAvgChocolates = Math.round(yearTotalChocolates / 12);
    const avgChocolatesPerCustomer = yearTotalCustomers > 0 ? Math.round(yearTotalChocolates / yearTotalCustomers) : 0;
    const peakMonth = [...monthsWithPercent].sort((a, b) => b.chocolatesSold - a.chocolatesSold)[0] || null;

    return {
      months: monthsWithPercent,
      yearTotalCustomers,
      yearTotalChocolates,
      yearTotalSales,
      monthlyAvgCustomers,
      monthlyAvgChocolates,
      avgChocolatesPerCustomer,
      peakMonth
    };
  }, [orders, selectedYear, selectedRole, selectedType, selectedInventory, dateType]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/85 z-[120] flex items-center justify-center p-2 sm:p-4 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        style={{ backgroundColor: '#090e1a', color: '#ffffff' }}
        className="bg-[#090e1a] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] w-full max-w-6xl max-h-[92vh] flex flex-col border border-amber-500/30 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* ==================== MODAL HEADER ==================== */}
        <div className="bg-gradient-to-r from-[#0d1527] via-[#111c33] to-[#0d1527] px-5 py-4 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20 text-slate-950 font-black">
              <TrendingUp size={24} strokeWidth={2.5} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide uppercase">
                  Pareto Analysis
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  80 / 20 Intelligence
                </span>
              </div>
              <p className="text-xs text-slate-400 font-semibold mt-0.5">
                Product-wise Pareto Analysis & Week-wise Customer Sales Reporting
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-[#162035] hover:bg-[#1f2d4a] text-slate-300 hover:text-white border border-white/10 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="Print Analysis"
            >
              <Printer size={14} />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-[#162035] hover:bg-rose-500/30 text-slate-300 hover:text-rose-300 border border-white/10 flex items-center justify-center transition-all cursor-pointer shadow-sm"
              title="Close modal"
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* ==================== CONTROL BAR: ALL REQUIRED DROPDOWNS ==================== */}
        <div className="bg-[#0e162a] px-5 py-3.5 border-b border-white/10 shrink-0 space-y-3">
          {/* Row 1: Date & Period Intelligence (4 balanced columns) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            {/* 1. Date Basis Dropdown */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Filter size={11} className="text-amber-400" /> Date Basis
              </label>
              <div className="relative">
                <select
                  value={dateType}
                  onChange={e => setDateType(e.target.value)}
                  className="w-full bg-[#162035] text-amber-300 font-bold text-xs rounded-xl px-3 py-2 border border-amber-400/40 focus:border-amber-400 outline-none cursor-pointer appearance-none shadow-sm"
                >
                  <option value="Dispatch Date">Dispatch Date</option>
                  <option value="Order Date">Order Date</option>
                  <option value="Function Date">Function Date</option>
                </select>
                <ChevronDown size={14} className="text-amber-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 2. Month Dropdown (Separately) */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Calendar size={11} className="text-cyan-400" /> Month Selection
              </label>
              <div className="relative">
                <select
                  value={selectedMonth}
                  onChange={e => handleMonthChange(e.target.value)}
                  className="w-full bg-[#162035] text-cyan-300 font-bold text-xs rounded-xl px-3 py-2 border border-cyan-400/40 focus:border-cyan-400 outline-none cursor-pointer appearance-none shadow-sm"
                >
                  <option value="all">All Months ({selectedYear})</option>
                  {monthsList.map(m => (
                    <option key={m.value} value={m.value}>
                      {m.value} - {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="text-cyan-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 3. Year Dropdown (Separately) */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Calendar size={11} className="text-purple-400" /> Year Selection
              </label>
              <div className="relative">
                <select
                  value={selectedYear}
                  onChange={e => handleYearChange(e.target.value)}
                  className="w-full bg-[#162035] text-purple-300 font-bold text-xs rounded-xl px-3 py-2 border border-purple-400/40 focus:border-purple-400 outline-none cursor-pointer appearance-none shadow-sm"
                >
                  {availableYears.map(y => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="text-purple-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 4. Week-wise Dropdown */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Layers size={11} className="text-emerald-400" /> Week-wise Selection
              </label>
              <div className="relative">
                <select
                  value={selectedWeek}
                  onChange={e => handleWeekChange(e.target.value)}
                  className="w-full bg-[#162035] text-emerald-300 font-bold text-xs rounded-xl px-3 py-2 border border-emerald-400/40 focus:border-emerald-400 outline-none cursor-pointer appearance-none shadow-sm"
                >
                  <option value="all">All Weeks (Full Month)</option>
                  <option value="week1">Week 1 (Days 1 - 7)</option>
                  <option value="week2">Week 2 (Days 8 - 14)</option>
                  <option value="week3">Week 3 (Days 15 - 21)</option>
                  <option value="week4">Week 4 (Days 22 - End)</option>
                </select>
                <ChevronDown size={14} className="text-emerald-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Row 2: Inventories, Roles, Types & Date Range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end pt-2 border-t border-white/5">
            {/* 5. Inventory Selection Dropdown */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1 text-amber-300">
                  <Archive size={11} className="text-amber-400" /> Inventories Dropdown
                </span>
                {selectedInventory && selectedInventory !== 'All' && (
                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase">
                    Active
                  </span>
                )}
              </label>
              <div className="relative">
                <select
                  value={selectedInventory}
                  onChange={e => setSelectedInventory(e.target.value)}
                  className={`w-full bg-[#162035] font-bold text-xs rounded-xl px-3 py-2 border outline-none cursor-pointer appearance-none shadow-sm transition-all ${
                    selectedInventory && selectedInventory !== 'All'
                      ? 'border-amber-400 text-amber-300 ring-1 ring-amber-400/30'
                      : 'border-amber-400/40 text-amber-300 focus:border-amber-400'
                  }`}
                  title="Filter Pareto Analysis by Inventory"
                >
                  <option value="Inventory 1">Inventory 1</option>
                  <option value="Inventory 2">Inventory 2</option>
                  {availableInventories
                    .filter(inv => inv !== 'Inventory 1' && inv !== 'Inventory 2')
                    .map(inv => (
                      <option key={inv} value={inv}>
                        {inv}
                      </option>
                    ))}
                </select>
                <ChevronDown size={14} className="text-amber-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 6. Role Selection Dropdown */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1 text-rose-300">
                  <User size={11} className="text-rose-400" /> Roles Dropdown
                </span>
                {selectedRole !== 'All' && (
                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 uppercase">
                    Active
                  </span>
                )}
              </label>
              <div className="relative">
                <select
                  value={selectedRole}
                  onChange={e => setSelectedRole(e.target.value)}
                  className={`w-full bg-[#162035] font-bold text-xs rounded-xl px-3 py-2 border outline-none cursor-pointer appearance-none shadow-sm transition-all ${
                    selectedRole !== 'All'
                      ? 'border-rose-400 text-rose-300 ring-1 ring-rose-400/30'
                      : 'border-rose-400/40 text-rose-300 focus:border-rose-400'
                  }`}
                  title="Filter Pareto Analysis by Role (Self / Others / All)"
                >
                  <option value="All">All Roles</option>
                  {availableRoles.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="text-rose-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 7. Order Types Selection Dropdown */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1 text-sky-300">
                  <Tag size={11} className="text-sky-400" /> Types Dropdown
                </span>
                {selectedType !== 'All' && (
                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 uppercase">
                    Active
                  </span>
                )}
              </label>
              <div className="relative">
                <select
                  value={selectedType}
                  onChange={e => setSelectedType(e.target.value)}
                  className={`w-full bg-[#162035] font-bold text-xs rounded-xl px-3 py-2 border outline-none cursor-pointer appearance-none shadow-sm transition-all ${
                    selectedType !== 'All'
                      ? 'border-sky-400 text-sky-300 ring-1 ring-sky-400/30'
                      : 'border-sky-400/40 text-sky-300 focus:border-sky-400'
                  }`}
                  title="Filter Pareto Analysis by Order Type (Sabi / Thaaru / Choco Wrapz / All)"
                >
                  <option value="All">All Types</option>
                  {availableTypes.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="text-sky-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* 8. Date Range (From & To) */}
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span>Date Range (From & To)</span>
                {(isCustomRange || selectedRole !== 'All' || selectedType !== 'All' || (selectedInventory && selectedInventory !== (initialInventory || 'Inventory 1'))) && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomRange(false);
                      setSelectedRole('All');
                      setSelectedType('All');
                      setSelectedInventory(initialInventory || 'Inventory 1');
                      updateRangeFromDropdowns(selectedYear, selectedMonth, selectedWeek);
                    }}
                    className="text-[9px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Reset all filters to default"
                  >
                    <RotateCcw size={10} /> Reset Filters
                  </button>
                )}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateRange.from}
                  onChange={e => handleFromDateChange(e.target.value)}
                  className="w-1/2 bg-[#162035] text-white font-mono text-[11px] font-bold rounded-xl px-2.5 py-1.5 border border-white/20 focus:border-amber-400 outline-none shadow-inner"
                  title="From Date"
                />
                <span className="text-[10px] text-amber-400 font-black">To</span>
                <input
                  type="date"
                  value={dateRange.to}
                  onChange={e => handleToDateChange(e.target.value)}
                  className="w-1/2 bg-[#162035] text-white font-mono text-[11px] font-bold rounded-xl px-2.5 py-1.5 border border-white/20 focus:border-amber-400 outline-none shadow-inner"
                  title="To Date"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ==================== TABS NAVIGATION ==================== */}
        <div className="bg-[#090e1a] px-5 pt-3 pb-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('pareto')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'pareto'
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/20 scale-102'
                  : 'bg-[#162035] text-slate-300 hover:text-white hover:bg-[#1c2a47]'
              }`}
            >
              <Award size={15} />
              <span>Product-wise Pareto</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('weekly')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'weekly'
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 shadow-md shadow-emerald-500/20 scale-102'
                  : 'bg-[#162035] text-slate-300 hover:text-white hover:bg-[#1c2a47]'
              }`}
            >
              <BarChart3 size={15} />
              <span>Week-wise Analysis</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'monthly'
                  ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20 scale-102'
                  : 'bg-[#162035] text-slate-300 hover:text-white hover:bg-[#1c2a47]'
              }`}
            >
              <Calendar size={15} />
              <span>Month-wise Analysis</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 scale-102'
                  : 'bg-[#162035] text-slate-300 hover:text-white hover:bg-[#1c2a47]'
              }`}
            >
              <Layers size={15} />
              <span>Summary Overview</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedRole !== 'All' && (
              <span className="px-2.5 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[11px] font-black flex items-center gap-1.5 animate-in fade-in">
                <User size={11} className="text-rose-400" />
                <span>Role: {selectedRole}</span>
                <button
                  type="button"
                  onClick={() => setSelectedRole('All')}
                  className="hover:text-white cursor-pointer ml-0.5 text-xs font-black leading-none"
                  title="Clear Role Filter"
                >
                  &times;
                </button>
              </span>
            )}

            {selectedType !== 'All' && (
              <span className="px-2.5 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[11px] font-black flex items-center gap-1.5 animate-in fade-in">
                <Tag size={11} className="text-sky-400" />
                <span>Type: {selectedType}</span>
                <button
                  type="button"
                  onClick={() => setSelectedType('All')}
                  className="hover:text-white cursor-pointer ml-0.5 text-xs font-black leading-none"
                  title="Clear Type Filter"
                >
                  &times;
                </button>
              </span>
            )}

            <div className="text-right">
              <span className="text-[11px] font-bold text-slate-400">
                Range: <span className="text-amber-300 font-mono">{dateRange.from || 'Start'}</span> to{' '}
                <span className="text-amber-300 font-mono">{dateRange.to || 'End'}</span> (
                <span className="text-emerald-400 font-mono font-black">{filteredOrders.length}</span> Orders)
              </span>
            </div>
          </div>
        </div>

        {/* ==================== MODAL CONTENT BODY ==================== */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* TAB 1: PRODUCT-WISE PARETO ANALYSIS */}
          {activeTab === 'pareto' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Top KPI Cards for Pareto */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-[#111a2e] p-4 rounded-2xl border border-white/10 shadow-lg">
                  <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider block">
                    Total Chocolates Sold
                  </span>
                  <h3 className="text-2xl font-black text-white mt-1">
                    {paretoData.totalQuantity.toLocaleString()}{' '}
                    <span className="text-xs font-bold text-slate-400">Pcs</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Across {paretoData.totalVarieties} unique varieties
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-emerald-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider block">
                    #1 Top Seller Chocolate
                  </span>
                  <h3 className="text-xl font-black text-emerald-300 mt-1 truncate" title={paretoData.topItem?.name}>
                    {paretoData.topItem?.name || 'N/A'}
                  </h3>
                  <p className="text-[10px] text-emerald-400/90 font-bold mt-1">
                    {paretoData.topItem ? `${paretoData.topItem.quantity.toLocaleString()} pcs (${paretoData.topItem.percentage}%)` : '0 pcs (0%)'}
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-cyan-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider block">
                    Category A (Top 80%)
                  </span>
                  <h3 className="text-2xl font-black text-cyan-300 mt-1">
                    {paretoData.groupA.count}{' '}
                    <span className="text-xs font-bold text-slate-400">Varieties</span>
                  </h3>
                  <p className="text-[10px] text-cyan-400/90 font-bold mt-1">
                    Drives {paretoData.groupA.percent}% of total sales
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-purple-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-purple-400 uppercase tracking-wider block">
                    Pareto Efficiency Ratio
                  </span>
                  <h3 className="text-2xl font-black text-purple-300 mt-1">
                    {paretoData.totalVarieties > 0
                      ? Math.round((paretoData.groupA.count / paretoData.totalVarieties) * 100)
                      : 0}
                    %
                  </h3>
                  <p className="text-[10px] text-purple-400/90 font-semibold mt-1">
                    Products driving 80% volume
                  </p>
                </div>
              </div>

              {/* Group Reports Badges */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-[#111a2e]/90 p-4 rounded-2xl border border-emerald-500/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/50">
                      Category A (Core 80%)
                    </span>
                    <span className="text-xs font-black text-emerald-400 font-mono">
                      {paretoData.groupA.percent}% Vol
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-medium mb-2">
                    High volume drivers. Always maintain priority inventory.
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-1">
                    {paretoData.groupA.items.length > 0 ? (
                      paretoData.groupA.items.map(it => (
                        <span
                          key={it.name}
                          className="px-2 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[11px] font-bold text-emerald-200"
                        >
                          {it.name} ({it.quantity})
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">No items in this range</span>
                    )}
                  </div>
                </div>

                <div className="bg-[#111a2e]/90 p-4 rounded-2xl border border-cyan-500/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/50">
                      Category B (Next 15%)
                    </span>
                    <span className="text-xs font-black text-cyan-400 font-mono">
                      {paretoData.groupB.percent}% Vol
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-medium mb-2">
                    Steady moderate sellers. Regular inventory checks.
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-1">
                    {paretoData.groupB.items.length > 0 ? (
                      paretoData.groupB.items.map(it => (
                        <span
                          key={it.name}
                          className="px-2 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-[11px] font-bold text-cyan-200"
                        >
                          {it.name} ({it.quantity})
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">No items in this range</span>
                    )}
                  </div>
                </div>

                <div className="bg-[#111a2e]/90 p-4 rounded-2xl border border-purple-500/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-purple-500/20 text-purple-300 border border-purple-500/50">
                      Category C (Tail 5%)
                    </span>
                    <span className="text-xs font-black text-purple-400 font-mono">
                      {paretoData.groupC.percent}% Vol
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-medium mb-2">
                    Slow-moving or niche chocolates. On-demand stocking.
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-1">
                    {paretoData.groupC.items.length > 0 ? (
                      paretoData.groupC.items.map(it => (
                        <span
                          key={it.name}
                          className="px-2 py-0.5 rounded-lg bg-purple-950/60 border border-purple-500/40 text-[11px] font-bold text-purple-200"
                        >
                          {it.name} ({it.quantity})
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">No items in this range</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Pareto Dual-Axis Chart */}
              <div className="bg-[#0e162a] p-4 sm:p-6 rounded-2xl border border-white/10 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                      <Award size={18} className="text-amber-400" />
                      Pareto 80/20 Product Chart
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      Left axis: Chocolates Sold (Bar) | Right axis: Cumulative Share % (Line)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Cat A (80%)
                    </span>
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <span className="w-3 h-3 rounded bg-cyan-500 inline-block" /> Cat B (15%)
                    </span>
                    <span className="flex items-center gap-1.5 text-purple-400">
                      <span className="w-3 h-3 rounded bg-purple-500 inline-block" /> Cat C (5%)
                    </span>
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <span className="w-3 h-0.5 bg-amber-400 inline-block" /> Cum % Line
                    </span>
                  </div>
                </div>

                {paretoData.items.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center text-slate-500">
                    <p className="font-bold text-sm">No chocolate sales recorded matching this filter.</p>
                    <p className="text-xs mt-1">Try switching roles, types, weeks or adjusting the date range.</p>
                  </div>
                ) : (
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={paretoData.items}
                        margin={{ top: 20, right: 30, left: 10, bottom: 40 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2d4a" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 700 }}
                          interval={0}
                          angle={-35}
                          textAnchor="end"
                          height={55}
                        />
                        <YAxis
                          yAxisId="left"
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          label={{ value: 'Units Sold (Pcs)', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 11 }}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={[0, 100]}
                          tick={{ fill: '#f59e0b', fontSize: 11 }}
                          tickFormatter={val => `${val}%`}
                          label={{ value: 'Cumulative %', angle: 90, position: 'insideRight', fill: '#f59e0b', fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#090e1a',
                            borderColor: '#f59e0b',
                            borderRadius: '12px',
                            color: '#ffffff',
                            fontWeight: 'bold',
                            boxShadow: '0 10px 25px rgba(0,0,0,0.8)'
                          }}
                          formatter={(value: any, name: string) => {
                            if (name === 'quantity') return [`${value} Pcs`, 'Quantity Sold'];
                            if (name === 'cumulativePercentage') return [`${value}%`, 'Cumulative Share'];
                            return [value, name];
                          }}
                        />
                        <ReferenceLine
                          yAxisId="right"
                          y={80}
                          stroke="#ef4444"
                          strokeDasharray="4 4"
                          strokeWidth={2}
                          label={{ value: '80% Pareto Cutoff', position: 'top', fill: '#ef4444', fontSize: 10, fontWeight: 800 }}
                        />
                        <Bar yAxisId="left" dataKey="quantity" radius={[6, 6, 0, 0]}>
                          {paretoData.items.map((entry, index) => {
                            let color = '#10b981'; // Green Cat A
                            if (entry.group === 'B') color = '#06b6d4'; // Cyan Cat B
                            if (entry.group === 'C') color = '#a855f7'; // Purple Cat C
                            return <Cell key={`cell-${index}`} fill={color} />;
                          })}
                        </Bar>
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="cumulativePercentage"
                          stroke="#f59e0b"
                          strokeWidth={3}
                          dot={{ r: 4, fill: '#f59e0b' }}
                          activeDot={{ r: 6 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Detailed Breakdown Table */}
              <div className="bg-[#0e162a] rounded-2xl border border-white/10 overflow-hidden shadow-xl">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-amber-400" />
                    Chocolate Ranking & Percentage Report
                  </h3>
                  <span className="text-xs text-slate-400 font-bold">
                    {paretoData.items.length} Products Evaluated
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141f36] text-slate-300 uppercase font-black tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Chocolate Name</th>
                        <th className="px-4 py-3">Pareto Category</th>
                        <th className="px-4 py-3 text-right">Quantity Sold (Pcs)</th>
                        <th className="px-4 py-3 text-right">% of Total Sales</th>
                        <th className="px-4 py-3 text-right">Cumulative %</th>
                        <th className="px-4 py-3 text-center">Orders Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-semibold">
                      {paretoData.items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-12 text-center text-slate-400 font-bold">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Package size={28} className="text-slate-600 mb-1" />
                              <p className="text-sm font-extrabold text-slate-300">No Sales Records Found</p>
                              <p className="text-xs text-slate-500 font-medium">
                                No sales recorded for {selectedInventory} in {selectedYear}{selectedMonth !== 'all' ? ` (Month ${selectedMonth})` : ''}.
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        paretoData.items.map(item => {
                        let badgeColor = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                        let label = 'Category A (Top 80%)';
                        if (item.group === 'B') {
                          badgeColor = 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
                          label = 'Category B (Next 15%)';
                        } else if (item.group === 'C') {
                          badgeColor = 'bg-purple-500/20 text-purple-300 border-purple-500/40';
                          label = 'Category C (Tail 5%)';
                        }

                        return (
                          <tr key={item.name} className="hover:bg-white/5 transition-colors">
                            <td className="px-4 py-3 font-mono font-black text-amber-400">
                              #{item.rank}
                            </td>
                            <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                              {item.name}
                              {item.rank === 1 && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-400 text-slate-950 uppercase">
                                  Top 1
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase tracking-wider ${badgeColor}`}
                              >
                                {label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-black text-white text-sm">
                              {item.quantity.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              <div className="flex items-center justify-end gap-2">
                                <div className="w-16 bg-slate-800 rounded-full h-1.5 overflow-hidden hidden sm:block">
                                  <div
                                    className="bg-amber-400 h-full rounded-full"
                                    style={{ width: `${Math.min(100, item.percentage)}%` }}
                                  />
                                </div>
                                <span className="font-bold text-amber-300">{item.percentage}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-black text-slate-300">
                              {item.cumulativePercentage}%
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-slate-400">
                              {item.orderCount}
                            </td>
                          </tr>
                        );
                      }))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: WEEK-WISE CUSTOMERS & SALES ANALYSIS */}
          {activeTab === 'weekly' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Top Summary Cards for Weekly Analysis */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-[#111a2e] p-4 rounded-2xl border border-white/10 shadow-lg">
                  <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider block">
                    Week Total Customers
                  </span>
                  <h3 className="text-2xl font-black text-white mt-1">
                    {weekWiseData.weekTotalCustomers}{' '}
                    <span className="text-xs font-bold text-slate-400">Customers</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Daily Average: <span className="text-emerald-400 font-bold">{weekWiseData.dailyAvgCustomers}</span> cust/day
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-amber-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider block">
                    Week Chocolates Sold
                  </span>
                  <h3 className="text-2xl font-black text-amber-300 mt-1">
                    {weekWiseData.weekTotalChocolates.toLocaleString()}{' '}
                    <span className="text-xs font-bold text-slate-400">Pcs</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Daily Average: <span className="text-amber-400 font-bold">{weekWiseData.dailyAvgChocolates}</span> pcs/day
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-cyan-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider block">
                    Avg Chocs / Customer
                  </span>
                  <h3 className="text-2xl font-black text-cyan-300 mt-1">
                    {weekWiseData.avgChocolatesPerCustomer}{' '}
                    <span className="text-xs font-bold text-slate-400">Pcs / Cust</span>
                  </h3>
                  <p className="text-[10px] text-cyan-400/90 font-semibold mt-1">
                    Order volume per buyer
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-purple-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-purple-400 uppercase tracking-wider block">
                    Peak Performance Day
                  </span>
                  <h3 className="text-xl font-black text-purple-300 mt-1 truncate">
                    {weekWiseData.peakDay ? `${weekWiseData.peakDay.dayOfWeek} (${weekWiseData.peakDay.fullDateDisplay})` : 'N/A'}
                  </h3>
                  <p className="text-[10px] text-purple-400/90 font-bold mt-1">
                    {weekWiseData.peakDay?.chocolatesSold.toLocaleString() || 0} pcs &bull; {weekWiseData.peakDay?.customersCount || 0} cust
                  </p>
                </div>
              </div>

              {/* Chart: Day-wise Customer Count & Chocolates Sold */}
              <div className="bg-[#0e162a] p-4 sm:p-6 rounded-2xl border border-white/10 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                      <BarChart3 size={18} className="text-emerald-400" />
                      Daily Breakdown: Customers & Chocolates Sold ({weekWiseData.weekLabel})
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      Left axis: Chocolates Sold (Amber Bars) | Right axis: Customer Count (Cyan Line with Counts)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Chocolates Sold
                    </span>
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <span className="w-3 h-3 rounded bg-cyan-400 inline-block" /> Customer Count
                    </span>
                  </div>
                </div>

                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={weekWiseData.days}
                      margin={{ top: 20, right: 30, left: 10, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2d4a" />
                      <XAxis
                        dataKey="dayLabel"
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 700 }}
                        tickFormatter={(val, idx) => {
                          const item = weekWiseData.days[idx];
                          return item ? `${val} (${item.dayOfWeek})` : val;
                        }}
                      />
                      <YAxis
                        yAxisId="left"
                        tick={{ fill: '#f59e0b', fontSize: 11 }}
                        label={{ value: 'Chocolates Sold', angle: -90, position: 'insideLeft', fill: '#f59e0b', fontSize: 11 }}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fill: '#06b6d4', fontSize: 11 }}
                        label={{ value: 'Customers Count', angle: 90, position: 'insideRight', fill: '#06b6d4', fontSize: 11 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#090e1a',
                          borderColor: '#10b981',
                          borderRadius: '12px',
                          color: '#ffffff',
                          fontWeight: 'bold',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.8)'
                        }}
                        formatter={(value: any, name: string) => {
                          if (name === 'chocolatesSold') return [`${value} Pcs`, 'Chocolates Sold'];
                          if (name === 'customersCount') return [`${value} Customers`, 'Customers Count'];
                          return [value, name];
                        }}
                        labelFormatter={(label: any, payload: any) => {
                          const item = payload?.[0]?.payload;
                          if (item) return `${label} - ${item.fullDateDisplay} (${item.dayOfWeek})`;
                          return label;
                        }}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="chocolatesSold"
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                        name="chocolatesSold"
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="customersCount"
                        stroke="#06b6d4"
                        strokeWidth={3}
                        dot={{ r: 5, fill: '#06b6d4' }}
                        activeDot={{ r: 7 }}
                        name="customersCount"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Exact user requirement: Daily report table with customer count & chocolates count */}
              <div className="bg-[#0e162a] rounded-2xl border border-white/10 overflow-hidden shadow-xl">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                      <Calendar size={16} className="text-emerald-400" />
                      Daily Customer Footfall & Chocolate Sales ({weekWiseData.weekLabel})
                    </h3>
                    <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                      Breakdown showing each day's exact customer count and chocolates sold
                    </p>
                  </div>
                  <span className="text-xs text-amber-400 font-mono font-black">
                    {weekWiseData.days.length} Days Evaluated
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141f36] text-slate-300 uppercase font-black tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Day & Date</th>
                        <th className="px-4 py-3">Day of Week</th>
                        <th className="px-4 py-3 text-center">Customers Count</th>
                        <th className="px-4 py-3 text-right">Chocolates Sold (Pcs)</th>
                        <th className="px-4 py-3 text-right">Avg / Customer</th>
                        <th className="px-4 py-3 text-right">Total Sales Amount</th>
                        <th className="px-4 py-3 text-right">% of Week's Chocolates</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-semibold">
                      {weekWiseData.days.map((item, idx) => (
                        <tr key={item.dateStr} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-3 font-bold text-white">
                            <span className="font-mono text-amber-400 mr-2">{item.dayLabel}</span>
                            <span className="text-slate-300 font-mono">({item.fullDateDisplay})</span>
                          </td>
                          <td className="px-4 py-3 text-slate-300 font-semibold">
                            {item.dayOfWeek}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-mono">
                              {item.customersCount} Customers
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-black text-amber-300 text-sm">
                            {item.chocolatesSold.toLocaleString()} Pcs
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-300">
                            {item.avgChocPerCustomer} pcs/cust
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-400">
                            {formatINR(item.salesAmount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 bg-slate-800 rounded-full h-1.5 overflow-hidden hidden sm:block">
                                <div
                                  className="bg-emerald-400 h-full rounded-full"
                                  style={{ width: `${Math.min(100, item.percentageOfWeek)}%` }}
                                />
                              </div>
                              <span className="font-bold text-emerald-300">{item.percentageOfWeek}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#141f36]/80 border-t-2 border-white/20 font-black text-white">
                      <tr>
                        <td className="px-4 py-3 uppercase tracking-wider text-amber-400" colSpan={2}>
                          Week Total / Averages
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-cyan-300">
                          {weekWiseData.weekTotalCustomers} Customers (Avg: {weekWiseData.dailyAvgCustomers}/day)
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-amber-300 text-sm">
                          {weekWiseData.weekTotalChocolates.toLocaleString()} Pcs (Avg: {weekWiseData.dailyAvgChocolates}/day)
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-300">
                          {weekWiseData.avgChocolatesPerCustomer} pcs/cust
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-400">
                          {formatINR(weekWiseData.weekTotalSales)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-300">
                          100.0%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Monthly 4-Week Comparison Table */}
              <div className="bg-[#0e162a] rounded-2xl border border-white/10 overflow-hidden shadow-xl">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                      <Layers size={16} className="text-cyan-400" />
                      Monthly 4-Week Comparison ({monthsList.find(m => m.value === selectedMonth)?.name} {selectedYear})
                    </h3>
                    <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                      Weekly customer footfall and sales share against the full month
                    </p>
                  </div>
                  <span className="text-xs text-cyan-400 font-mono font-bold">
                    Month Total: {weekWiseData.monthTotalChocolates.toLocaleString()} Pcs
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141f36] text-slate-300 uppercase font-black tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Week Interval</th>
                        <th className="px-4 py-3 text-center">Customers Count</th>
                        <th className="px-4 py-3 text-center">Daily Avg Customers</th>
                        <th className="px-4 py-3 text-right">Chocolates Sold</th>
                        <th className="px-4 py-3 text-center">Daily Avg Chocolates</th>
                        <th className="px-4 py-3 text-right">% of Month Sales</th>
                        <th className="px-4 py-3 text-right">Total Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-semibold">
                      {weekWiseData.weeklyComparison.map(wk => {
                        const isCurrentWeek =
                          (selectedWeek === 'week1' && wk.weekNum === 1) ||
                          (selectedWeek === 'week2' && wk.weekNum === 2) ||
                          (selectedWeek === 'week3' && wk.weekNum === 3) ||
                          (selectedWeek === 'week4' && wk.weekNum === 4);

                        return (
                          <tr
                            key={wk.weekNum}
                            className={`transition-colors ${
                              isCurrentWeek ? 'bg-amber-400/10 border-l-4 border-amber-400' : 'hover:bg-white/5'
                            }`}
                          >
                            <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                              {wk.weekName}
                              {isCurrentWeek && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-black bg-amber-400 text-slate-950 uppercase">
                                  Selected
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center font-mono font-bold text-cyan-300">
                              {wk.customers} Cust
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-slate-300">
                              {wk.dailyAvgCust} / day
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-black text-amber-300 text-sm">
                              {wk.chocolates.toLocaleString()} Pcs
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-slate-300">
                              {wk.dailyAvgChoc} / day
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              <span className="font-bold text-emerald-400">{wk.percentOfMonthChocolates}%</span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-white">
                              {formatINR(wk.sales)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: MONTH-WISE CUSTOMERS & SALES ANALYSIS */}
          {activeTab === 'monthly' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Top Summary Cards for Monthly Analysis */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-[#111a2e] p-4 rounded-2xl border border-blue-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-blue-400 uppercase tracking-wider block">
                    Year Total Customers ({selectedYear})
                  </span>
                  <h3 className="text-2xl font-black text-white mt-1">
                    {monthWiseData.yearTotalCustomers}{' '}
                    <span className="text-xs font-bold text-slate-400">Customers</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Monthly Average: <span className="text-blue-400 font-bold">{monthWiseData.monthlyAvgCustomers}</span> cust/mo
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-amber-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider block">
                    Year Chocolates Sold
                  </span>
                  <h3 className="text-2xl font-black text-amber-300 mt-1">
                    {monthWiseData.yearTotalChocolates.toLocaleString()}{' '}
                    <span className="text-xs font-bold text-slate-400">Pcs</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Monthly Average: <span className="text-amber-400 font-bold">{monthWiseData.monthlyAvgChocolates.toLocaleString()}</span> pcs/mo
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-cyan-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider block">
                    Avg Chocs / Customer
                  </span>
                  <h3 className="text-2xl font-black text-cyan-300 mt-1">
                    {monthWiseData.avgChocolatesPerCustomer}{' '}
                    <span className="text-xs font-bold text-slate-400">Pcs / Cust</span>
                  </h3>
                  <p className="text-[10px] text-cyan-400/90 font-semibold mt-1">
                    Annual volume per buyer
                  </p>
                </div>

                <div className="bg-[#111a2e] p-4 rounded-2xl border border-purple-500/30 shadow-lg">
                  <span className="text-[10px] font-black text-purple-400 uppercase tracking-wider block">
                    Peak Performance Month
                  </span>
                  <h3 className="text-xl font-black text-purple-300 mt-1 truncate">
                    {monthWiseData.peakMonth ? `${monthWiseData.peakMonth.monthFull}` : 'N/A'}
                  </h3>
                  <p className="text-[10px] text-purple-400/90 font-bold mt-1">
                    {monthWiseData.peakMonth?.chocolatesSold.toLocaleString() || 0} pcs &bull; {monthWiseData.peakMonth?.customersCount || 0} cust
                  </p>
                </div>
              </div>

              {/* Chart: Month-wise Customer Count & Chocolates Sold */}
              <div className="bg-[#0e162a] p-4 sm:p-6 rounded-2xl border border-white/10 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                      <BarChart3 size={18} className="text-blue-400" />
                      Month-wise Breakdown: Customers & Chocolates Sold ({selectedYear})
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      Left axis: Chocolates Sold (Amber Bars) | Right axis: Customer Count (Cyan Line with Points)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Chocolates Sold
                    </span>
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <span className="w-3 h-3 rounded bg-cyan-400 inline-block" /> Customer Count
                    </span>
                  </div>
                </div>

                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={monthWiseData.months}
                      margin={{ top: 20, right: 30, left: 10, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis
                        dataKey="monthShort"
                        stroke="#94a3b8"
                        fontSize={11}
                        fontWeight={700}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        stroke="#f59e0b"
                        fontSize={10}
                        fontWeight={700}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        stroke="#06b6d4"
                        fontSize={10}
                        fontWeight={700}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0c1424',
                          borderColor: 'rgba(255,255,255,0.2)',
                          borderRadius: '1rem',
                          color: '#fff',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
                        }}
                        formatter={(val: any, name: any) => {
                          if (name === 'chocolatesSold') return [`${Number(val).toLocaleString()} pcs`, 'Chocolates Sold'];
                          if (name === 'customersCount') return [`${val} Customers`, 'Unique Customers'];
                          return [val, name];
                        }}
                        labelFormatter={(label) => `${label} ${selectedYear}`}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="chocolatesSold"
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="customersCount"
                        stroke="#06b6d4"
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#06b6d4', stroke: '#0891b2', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: '#22d3ee' }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Table: Full 12-Month Breakdown */}
              <div className="bg-[#0e162a] rounded-2xl border border-white/10 shadow-xl overflow-hidden">
                <div className="p-4 bg-[#111a2e] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <Calendar size={15} className="text-cyan-400" />
                    12-Month Performance Table ({selectedYear})
                  </h4>
                  <span className="text-xs text-slate-400 font-semibold">
                    Total Estimated Sales: <strong className="text-emerald-400 font-mono font-black">{formatINR(monthWiseData.yearTotalSales)}</strong>
                  </span>
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                    <thead className="bg-[#142038] text-amber-400 font-black uppercase tracking-wider border-b border-white/10">
                      <tr>
                        <th className="px-4 py-3">Month</th>
                        <th className="px-4 py-3 text-center">Orders</th>
                        <th className="px-4 py-3 text-center">Customers</th>
                        <th className="px-4 py-3 text-right">Chocolates Sold</th>
                        <th className="px-4 py-3 text-center">Avg Pcs / Cust</th>
                        <th className="px-4 py-3 text-right">% Share of Year</th>
                        <th className="px-4 py-3 text-right">Est. Sales</th>
                        <th className="px-4 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-semibold text-slate-200">
                      {monthWiseData.months.map((m) => {
                        const isCurrentMonth = selectedMonth === m.monthCode;
                        return (
                          <tr
                            key={m.monthNumber}
                            className={`hover:bg-white/5 transition-colors ${
                              isCurrentMonth ? 'bg-blue-500/10 border-l-4 border-l-blue-400' : ''
                            }`}
                          >
                            <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-blue-400 inline-block" />
                              <span>{m.monthFull}</span>
                              {isCurrentMonth && (
                                <span className="text-[9px] bg-blue-500/30 text-blue-300 font-black px-1.5 py-0.5 rounded uppercase">
                                  Current
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center font-mono">
                              {m.ordersCount}
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-cyan-300 font-bold">
                              {m.customersCount}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-black text-amber-300">
                              {m.chocolatesSold.toLocaleString()} pcs
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-slate-300">
                              {m.avgChocPerCustomer}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-400">
                              {m.percentageOfYear}%
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-white">
                              {formatINR(m.salesAmount)}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  handleMonthChange(m.monthCode);
                                  setActiveTab('weekly');
                                }}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 hover:text-white transition-all cursor-pointer"
                                title={`View detailed breakdown for ${m.monthFull}`}
                              >
                                View Month
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#142038] font-black text-xs uppercase tracking-wider text-amber-300 border-t-2 border-amber-500/30">
                      <tr>
                        <td className="px-4 py-3 text-white">Full Year Total</td>
                        <td className="px-4 py-3 text-center text-slate-200">
                          {monthWiseData.months.reduce((s, m) => s + m.ordersCount, 0)}
                        </td>
                        <td className="px-4 py-3 text-center text-cyan-300 font-bold">
                          {monthWiseData.yearTotalCustomers}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-amber-300">
                          {monthWiseData.yearTotalChocolates.toLocaleString()} pcs
                        </td>
                        <td className="px-4 py-3 text-center text-slate-300 font-mono">
                          {monthWiseData.avgChocolatesPerCustomer}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-300 font-mono font-bold">
                          100.0%
                        </td>
                        <td className="px-4 py-3 text-right text-white font-mono font-bold">
                          {formatINR(monthWiseData.yearTotalSales)}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-400">—</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: COMBINED EXECUTIVE OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-gradient-to-br from-[#111c33] via-[#0d1527] to-[#090e1a] p-6 rounded-3xl border border-amber-500/30 shadow-2xl relative overflow-hidden">
                <div className="relative z-10">
                  <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1.5 mb-3">
                    <Sparkles size={13} /> Executive Strategic Summary
                  </span>
                  <h2 className="text-2xl font-black text-white tracking-wide">
                    Pareto 80/20 & Weekly Demand Insights
                  </h2>
                  <p className="text-sm text-slate-300 mt-1 max-w-3xl leading-relaxed">
                    Based on your selected timeframe ({dateRange.from || 'Start'} to {dateRange.to || 'End'})
                    {selectedRole !== 'All' ? ` • Role: ${selectedRole}` : ''}
                    {selectedType !== 'All' ? ` • Type: ${selectedType}` : ''},
                    your top <strong>{paretoData.groupA.count} chocolate varieties</strong> account for{' '}
                    <strong className="text-amber-400">{paretoData.groupA.percent}% of total volume</strong>.
                    Maintaining optimal stock on these core varieties prevents stock-outs and accelerates order fulfillment.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                    <div className="bg-[#162035]/80 p-4 rounded-2xl border border-white/10">
                      <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider block">
                        Top Chocolate Driver
                      </span>
                      <h4 className="text-lg font-black text-white mt-1">
                        {paretoData.topItem?.name || 'N/A'}
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {paretoData.topItem ? `Generated ${paretoData.topItem.quantity.toLocaleString()} pcs (${paretoData.topItem.percentage}% of sales)` : 'No sales records for this filter'}
                      </p>
                    </div>

                    <div className="bg-[#162035]/80 p-4 rounded-2xl border border-white/10">
                      <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider block">
                        Average Daily Customer Footfall
                      </span>
                      <h4 className="text-lg font-black text-cyan-300 mt-1">
                        {weekWiseData.dailyAvgCustomers} Customers / Day
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Average {weekWiseData.dailyAvgChocolates} pcs packed & shipped daily
                      </p>
                    </div>

                    <div className="bg-[#162035]/80 p-4 rounded-2xl border border-white/10">
                      <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider block">
                        Inventory Action Rule
                      </span>
                      <h4 className="text-lg font-black text-emerald-300 mt-1">
                        Protect Category A Stock
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {paretoData.groupA.count} varieties generate 80% of total volume
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ==================== FOOTER ==================== */}
        <div className="bg-[#0e162a] px-5 py-3 border-t border-white/10 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 text-slate-400 font-semibold">
            <Info size={14} className="text-amber-400" />
            <span>
              Values automatically update according to Year, Month, Week, Roles, Types, Date Range & Date Basis dropdowns.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md cursor-pointer"
          >
            Done / Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ParetoAnalysisModal;
