// ==========================================
// 5 STEPS INTEGRATION
// Step 1: Ensure dependencies are installed -> `npm install firebase lucide-react recharts xlsx html2canvas`
// Step 2: Verify Firebase config credentials match your Firebase Console.
// Step 3: Update Firestore database rules to allow read/write during development.
// Step 4: Ensure TailwindCSS is fully set up in your tailwind.config.js for styling.
// Step 5: Start the application using `npm start` or `npm run dev`.
// ==========================================

import React, { useState, useMemo, useRef, useEffect, useCallback, lazy, Suspense } from "react";
// --- FIREBASE SINGLETON & CONCURRENCY IMPORTS ---
import { db } from "@/firebase";
import {
  collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, setDoc, writeBatch
} from "firebase/firestore";
import { useDebounce } from "@/hooks/useDebounce";
import { getNextSequentialOrderId } from "@/lib/concurrency";
// -----------------------------------------------
import {
  calculateDateWiseInventory,
  calculateStockRequirementTimeline,
  prepareDispatchDeduction,
  prepareDispatchReversal,
  resolveDeliveryStatusTransition,
  validateDispatchStock,
  getDateWiseDispatchDetails,
  DateDispatchSummary,
  DateDispatchItem,
  getOrderDispatchDate,
  getOrderChocolateItems,
  getTodayKolkata,
  formatStandardDateForDisplay,
  parseDateToStandard,
  isDateFuture,
  isDateToday,
  isDatePast,
  isOrderCancelled,
  isOrderFuture,
  isOrderStockAlreadyDeducted,
  InventoryTransaction,
  OverallInventorySummary
} from "@/lib/inventoryManager";

import {
  Home, User, Plus, Download, Eye, EyeOff, Pencil, Trash2, Calendar, CalendarDays, CheckCircle, Clock, ShoppingBag, Search, TrendingUp, Package, MapPin, X, IndianRupee, Menu, Filter, Camera, Power, Lock, MessageSquare, MessageCircle, Share2, Upload, MoreVertical, Truck, ChevronDown, ChevronUp, GripVertical, Archive, Book, Receipt, ChevronLeft, ChevronRight, DollarSign, Settings, History, ClipboardList,
  Bell, Gift, Image as ImageIcon, CheckSquare, Square, RotateCcw, Target, Check, Tag, Loader2, Boxes, Layers, CheckCircle2, UserCheck, Copy, Printer
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, ComposedChart, Line } from 'recharts';
import { SHIPPING_LOGO_DATA_URL } from "@/constants/shippingLogo";
import {
  SHIPPING_LABEL_FONT_FAMILY,
  getShippingFooterBranding,
  getShippingSenderDetails,
  mapOrderToShippingLabelData,
  printShippingLabels,
  cleanupShippingPrintFrame,
} from "@/lib/shippingLabelUtils";
// --- CODE SPLIT: LAZY LOAD HEAVY SUB-VIEWS & MODALS ---
const OrderInvoiceView = lazy(() => import("@/components/OrderInvoiceView"));
const DailyTasksBoard = lazy(() => import("@/components/DailyTasksBoard"));
const MonthlyWinnerPicker = lazy(() => import("@/components/MonthlyWinnerPicker"));
const AttendanceLog = lazy(() => import("@/components/AttendanceLog"));
const ProductListingModal = lazy(() => import("@/components/products/ProductListingModal").then(m => ({ default: m.ProductListingModal })));
const CategoryManagementModal = lazy(() => import("@/components/products/CategoryManagementModal").then(m => ({ default: m.CategoryManagementModal })));
const AddCategoryModal = lazy(() => import("@/components/products/AddCategoryModal").then(m => ({ default: m.AddCategoryModal })));
const ProductViewModal = lazy(() => import("@/components/products/ProductViewModal").then(m => ({ default: m.ProductViewModal })));
const ParetoAnalysisModal = lazy(() => import("@/components/ParetoAnalysisModal"));
import Login from "./Login";
import { toast } from 'sonner';
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { format } from "date-fns";
import {
  formatPhoneNumber,
  matchesPhoneSearch,
  doesOrderMatchOrderType,
  renameOrderTypeInOrders,
  renameOrderTypeInEmployee
} from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { uploadToCloudinary, uploadMultipleToCloudinary, sanitizeAndCompressImages, compressImageToDataUrl } from "@/lib/cloudinary";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from "@/components/ui/dropdown-menu";
import {
  copyProductText,
  copyProductRawImage
} from "@/lib/productCardGenerator";

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#ffc658', '#ff7300'];

const PARETO_MONTHS_LIST = [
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

const CHOCOLATE_PRICES_MAP: Record<string, { retail: number; wholesale: number }> = {
  "10 rs 5 star": { retail: 22, wholesale: 9 },
  "10 rs kitkat": { retail: 20, wholesale: 20 },
  "10 rs dairy milk": { retail: 20, wholesale: 9 },
  "5 rs peanut candy": { retail: 17, wholesale: 17 },
  "5 rs 5 star": { retail: 15, wholesale: 15 },
  "5 rs dairy milk": { retail: 15, wholesale: 15 },
  "2 rs dairymilk shots": { retail: 10, wholesale: 10 },
  "5 rs milky bar": { retail: 10, wholesale: 10 },
  "1 rs chocolate": { retail: 8, wholesale: 8 },
  // Keep legacy options for safety and parsing existing orders:
  "kitkat": { retail: 20, wholesale: 18 },
  "dairy milk": { retail: 15, wholesale: 13 },
  "dairymilk": { retail: 15, wholesale: 13 },
  "peanut candy": { retail: 17, wholesale: 15 },
  "5 star": { retail: 15, wholesale: 13 },
  "dairymilk shots": { retail: 10, wholesale: 8 },
  "milky bar": { retail: 10, wholesale: 8 },
  "snickers": { retail: 20, wholesale: 18 },
  "bounty": { retail: 20, wholesale: 18 },
  "munch": { retail: 10, wholesale: 8 },
  "perk": { retail: 10, wholesale: 8 },
  "ferrero rocher": { retail: 50, wholesale: 45 },
  "toblerone": { retail: 50, wholesale: 45 },
  "kinder joy": { retail: 40, wholesale: 35 },
  "hershey's": { retail: 30, wholesale: 25 },
  "gems": { retail: 10, wholesale: 8 },
};

const normalizePhone = (phoneStr: any) => {
  if (!phoneStr) return "";
  const cleaned = String(phoneStr).replace(/\D/g, "");
  if (cleaned.length > 10 && cleaned.startsWith("91")) {
    return cleaned.slice(-10);
  }
  return cleaned;
};

const CHOCOLATE_PURCHASE_MAP: Record<string, number> = {
  "10 rs 5 star": 9.5,
  "10 rs kitkat": 9.5,
  "10 rs dairy milk": 9.5,
  "5 rs peanut candy": 4.5,
  "5 rs 5 star": 4.5,
  "5 rs dairy milk": 4.5,
  "2 rs dairymilk shots": 1.5,
  "5 rs milky bar": 4.5,
  "1 rs chocolate": 0.5,
  // Keep legacy mappings:
  "dairymilk": 4.5, "dairy milk": 4.5, "5 star": 4.5, "kitkat": 9.5,
  "dairymilk shots": 1.5, "peanut candy": 4.5,
  "milky bar": 4.5,
  "snickers": 10, "bounty": 10, "munch": 5, "perk": 5
};

const TRACKED_INVENTORY = [
  "10 rs 5 Star", "10 rs Kitkat", "10 rs Dairy Milk", "5 rs Peanut Candy",
  "5 rs 5 Star", "5 rs Dairy Milk", "2 rs Dairymilk Shots", "5 rs Milky Bar",
  "1 rs Chocolate"
];

// --- SHARED UTILS ---
const normalizeChocName = (name: string, dynamicInventory: string[] = []) => {
  const lower = name.trim().toLowerCase();
  if (lower === 'dairymilk') return 'Dairy Milk';
  if (lower === 'dairy milk') return 'Dairy Milk';
  if (lower === '10 rs dairymilk') return '10 rs Dairy Milk';
  if (lower === '10 rs dairy milk') return '10 rs Dairy Milk';

  const inventoryToSearch = dynamicInventory.length > 0 ? dynamicInventory : [
    "Kitkat", "Dairy Milk", "Peanut Candy", "5 Star",
    "10 rs Dairy Milk", "Dairymilk Shots", "10 rs 5 Star", "Milky Bar"
  ];

  const found = inventoryToSearch.find(t => t.toLowerCase() === lower);
  return found || name.trim();
};


const calculatePriceInfo = (chocolateString: string, count: number | string, discountValue: number | string = 0, isDeliveryFree: boolean = false, paymentStatus: string = "Full Paid", category: string = "chocolate", customPricesMap: Record<string, number> = {}, manualDeliveryFee: number | string = 0, orderStatus: string = "", managedChocPricesMap: Record<string, { retail: number; wholesale: number }> = {}, pricingType: 'retail' | 'wholesale' = 'retail', manualProductPrice: number | string = 0) => {

  const chocs = String(chocolateString || "").split(',').map(c => c.trim()).filter(Boolean);
  const countParts = String(count || "0").split(',').map(c => Number(c.trim()) || 0);
  const chocCounts = chocs.map((c, i) => countParts[i] !== undefined ? countParts[i] : (countParts[0] || 0));
  const totalQuantity = chocCounts.reduce((sum, val) => sum + val, 0);

  if (!chocolateString || totalQuantity === 0) return { unitPrice: 0, chocolatePrice: 0, deliveryCharge: 0, discount: 0, totalPrice: 0, revenue: 0, fullChocolatePrice: 0, fullDeliveryCharge: 0, fullTotalPrice: 0, fullRevenue: 0 };

  let baseChocolatePrice = 0;
  chocs.forEach((c, idx) => {
    const qty = chocCounts[idx] || 0;
    if (category === 'product') {
      const price = (customPricesMap[c.toLowerCase()] || 0);
      baseChocolatePrice += price * qty;
    } else {
      const priceObj = managedChocPricesMap[c.toLowerCase()] || CHOCOLATE_PRICES_MAP[c.toLowerCase()] || { retail: 0, wholesale: 0 };
      const price = priceObj[pricingType] || 0;
      baseChocolatePrice += price * qty;
    }
  });

  let unitPrice = 0;
  if (totalQuantity > 0) {
    unitPrice = baseChocolatePrice / totalQuantity;
  }

  // Use manualProductPrice as unitPrice if provided (for Dashboard 2)
  if (category === 'product' && Number(manualProductPrice) > 0) {
    unitPrice = Number(manualProductPrice);
    baseChocolatePrice = Number((unitPrice * totalQuantity).toFixed(2));
  }

  let baseDeliveryCharge = 0;
  if (isDeliveryFree) {
    baseDeliveryCharge = 0;
  } else if (Number(manualDeliveryFee) > 0) {
    baseDeliveryCharge = Number(manualDeliveryFee);
  } else if (category === 'product') {
    baseDeliveryCharge = 0;
  } else {
    baseDeliveryCharge = totalQuantity > 99 ? 200 : 150;
  }

  const baseDiscountAmt = Number(discountValue) || 0;

  const rawTotal = Math.max(0, baseChocolatePrice + baseDeliveryCharge - baseDiscountAmt);

  // Cancelled orders should show zero prices
  const isCancelled = orderStatus === 'cancelled';

  const chocolatePrice = isCancelled ? 0 : Math.round(baseChocolatePrice);
  const deliveryCharge = isCancelled ? 0 : Math.round(baseDeliveryCharge);
  const discount = isCancelled ? 0 : Math.round(baseDiscountAmt);
  const finalTotal = isCancelled ? 0 : Math.round(rawTotal);

  const rawRevenue = Math.max(0, baseChocolatePrice - baseDiscountAmt);
  const revenue = isCancelled ? 0 : Math.round(rawRevenue);
  const fullRevenue = Math.round(rawRevenue);

  return {
    unitPrice: Number(unitPrice.toFixed(2)),
    chocolatePrice,
    deliveryCharge,
    discount,
    totalPrice: finalTotal,
    revenue,
    fullChocolatePrice: Math.round(baseChocolatePrice),
    fullDeliveryCharge: Math.round(baseDeliveryCharge),
    fullTotalPrice: Math.round(rawTotal),
    fullRevenue
  };
};


const calculateOrderFinalCost = (
  order: any,
  managedChocPricesMap: Record<string, { retail: number; wholesale: number }>,
  managedChocStickersMap: Record<string, number>,
  customPricesMap: Record<string, number>,
  countOverride?: number
) => {
  const category = order.category || "chocolate";
  const chocolateName = order.chocolate || "N/A";

  const chocs = String(chocolateName).split(',').map(c => c.trim()).filter(Boolean);
  const countStr = String(order.count || "0");
  const countParts = countStr.split(',').map(c => Number(c.trim()) || 0);
  const chocCounts = chocs.map((c, i) => countParts[i] !== undefined ? countParts[i] : (countParts[0] || 0));
  const totalCount = countOverride !== undefined ? countOverride : chocCounts.reduce((sum, val) => sum + val, 0);

  let totalPurchase = 0;
  let stickerCost = 0;
  let labourCost = 0;

  if (category === 'product') {
    const qty = totalCount;
    const key = String(order.chocolate || "").toLowerCase();
    const baseProductPrice = Number(order.manualProductPrice) || customPricesMap[key] || 0;
    const purchasePricePerItem = baseProductPrice * 0.7;
    totalPurchase = purchasePricePerItem * qty;
    stickerCost = 0;
    labourCost = 0;
  } else {
    chocs.forEach((c, idx) => {
      const key = c.toLowerCase();
      const qty = chocCounts[idx] || 0;

      const purchasePricePerItem = managedChocPricesMap[key]?.wholesale || CHOCOLATE_PRICES_MAP[key]?.wholesale || 0;
      totalPurchase += purchasePricePerItem * qty;

      const stickerPricePerItem = managedChocStickersMap[key] !== undefined ? managedChocStickersMap[key] : 1.5;
      stickerCost += qty * stickerPricePerItem;

      labourCost += qty * 1;
    });
  }

  const finalCost = stickerCost + labourCost + totalPurchase;

  return {
    count: totalCount,
    purchasePricePerItem: totalCount > 0 ? totalPurchase / totalCount : 0,
    stickerPricePerItem: totalCount > 0 ? stickerCost / totalCount : 1.5,
    stickerCost,
    labourCost,
    totalPurchase,
    finalCost
  };
};



const parseDateToYYYYMMDD = (displayDate: string) => {
  if (!displayDate) return "";
  const std = parseDateToStandard(displayDate);
  if (std && /^\d{4}-\d{2}-\d{2}$/.test(std)) {
    return std;
  }
  const dmy = String(displayDate).trim().match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(displayDate).trim())) {
    return String(displayDate).trim();
  }
  return "";
};

const formatToDisplayDate = (dateStr: any) => {
  if (!dateStr) return "";
  if (typeof dateStr === 'number') {
    const date = new Date(Math.round((dateStr - 25569) * 86400 * 1000));
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  if (typeof dateStr === 'string') {
    const str = dateStr.trim();
    if (/^\d{1,2}\s+[a-zA-Z]{3}(\s+\d{4})?$/.test(str)) return str;
    const std = parseDateToStandard(str);
    if (std && /^\d{4}-\d{2}-\d{2}$/.test(std)) {
      const parts = std.split('-');
      const year = parts[0];
      const curYear = String(new Date().getFullYear());
      const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (!isNaN(date.getTime())) {
        if (year !== curYear) {
          return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        }
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      }
    }
    const date = new Date(str);
    if (!isNaN(date.getTime())) return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  return String(dateStr);
};

export const getOrderRawDispatchDate = (order: any): string =>
  order?.dispatchDate || order?.deliveryDate || order?.functionDate || order?.orderDate || "";

export const getOrderDisplayDispatchDate = (order: any): string =>
  formatToDisplayDate(getOrderRawDispatchDate(order)) || "-";

export const matchesOrderIdentity = (order: any, id: any, fireId?: string): boolean =>
  fireId && order?.fireId ? order.fireId === fireId : order?.id === id;

const renderScreenshotLocation = (order: any) => {
  const rawLoc = String(order.location || '').trim();
  const addrStr = String(order.address || '').trim();
  const remStr = String(order.remarks || order.comments || '').trim();
  const combined = `${rawLoc} ${addrStr} ${remStr}`.trim();
  const lower = combined.toLowerCase();

  if (order.isChennai === true || rawLoc.toLowerCase() === 'chennai' || lower.includes('chennai') || lower.includes('madras')) {
    return <span className="screenshot-location-text screenshot-location-chennai font-bold">Chennai</span>;
  }
  if (rawLoc.toLowerCase() === 'kerala' || lower.includes('kerala') || lower.includes('kochi') || lower.includes('trivandrum') || lower.includes('ernakulam') || lower.includes('calicut')) {
    return <span className="screenshot-location-text screenshot-location-kerala font-bold">Kerala</span>;
  }
  if (rawLoc.toLowerCase() === 'andhra' || lower.includes('andhra') || lower.includes('vijayawada') || lower.includes('visakhapatnam') || lower.includes('vizag') || lower.includes('tirupati') || lower.includes('guntur')) {
    return <span className="screenshot-location-text screenshot-location-andhra font-bold">Andhra</span>;
  }

  const knownCities = [
    'Madurai', 'Coimbatore', 'Trichy', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 
    'Erode', 'Vellore', 'Thanjavur', 'Tuticorin', 'Thoothukudi', 'Nagercoil', 
    'Kanyakumari', 'Dindigul', 'Karur', 'Cuddalore', 'Kanchipuram', 'Tiruppur', 
    'Hosur', 'Puducherry', 'Pondicherry', 'Karaikal', 'Ramanathapuram', 'Ramnad', 
    'Virudhunagar', 'Sivakasi', 'Tenkasi', 'Namakkal', 'Villupuram'
  ];

  for (const city of knownCities) {
    if (lower.includes(city.toLowerCase())) {``
      return <span className="screenshot-location-text screenshot-location-others font-bold">{city}</span>;
    }
  }

  if (rawLoc && rawLoc.toLowerCase() !== 'others') {
    return <span className="screenshot-location-text screenshot-location-others font-bold">{rawLoc}</span>;
  }

  return <span className="screenshot-location-text screenshot-location-empty font-bold">—</span>;
};

export interface StructuredAddress {
  doorNo: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
}

export const parseAddressToStructured = (rawText: string): StructuredAddress => {
  const result: StructuredAddress = {
    doorNo: "",
    street: "",
    city: "",
    district: "",
    state: "",
    pinCode: ""
  };
  if (!rawText || typeof rawText !== 'string') return result;

  let text = rawText.trim();

  // 1. Extract 6-digit Indian PIN code
  const pinMatch = text.match(/\b([1-9][0-9]{5})\b/);
  if (pinMatch) {
    result.pinCode = pinMatch[1];
    text = text.replace(pinMatch[0], '').trim();
  }

  // 2. Identify Indian State from known list
  const knownStates = [
    'Tamil Nadu', 'Tamilnadu', 'Kerala', 'Karnataka', 'Andhra Pradesh', 'Telangana',
    'Maharashtra', 'Puducherry', 'Pondicherry', 'Goa', 'Gujarat', 'Delhi',
    'Rajasthan', 'West Bengal', 'Uttar Pradesh', 'Madhya Pradesh', 'Bihar',
    'Punjab', 'Haryana', 'Odisha', 'Assam'
  ];
  for (const s of knownStates) {
    const regex = new RegExp(`\\b${s}\\b`, 'i');
    if (regex.test(text)) {
      result.state = s.toLowerCase() === 'tamilnadu' ? 'Tamil Nadu' : s;
      text = text.replace(regex, '').trim();
      break;
    }
  }

  // 3. Clean trailing/leading commas or hyphens
  text = text.replace(/^[,-\s]+|[,-\s]+$/g, '');

  // 4. Split by newlines or commas
  const rawParts = text
    .split(/[\n,]+/)
    .map(p => p.trim())
    .filter(Boolean);

  if (rawParts.length === 0) return result;

  // 5. Check if first part looks like Door/House/Flat/Plot No
  const doorRegex = /^(no\.?|door(\s*no\.?)?|flat(\s*no\.?)?|plot(\s*no\.?)?|house(\s*no\.?)?|#|\d+[\w\/-]*\b)/i;
  if (rawParts.length > 0 && doorRegex.test(rawParts[0])) {
    result.doorNo = rawParts[0];
    rawParts.shift();
  }

  // Known South Indian districts and major cities
  const knownDistrictsAndCities = [
    'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Trichy', 'Salem', 'Tirunelveli',
    'Tiruppur', 'Erode', 'Vellore', 'Thanjavur', 'Dindigul', 'Kanchipuram', 'Cuddalore',
    'Karur', 'Nagercoil', 'Kanyakumari', 'Hosur', 'Tuticorin', 'Thoothukudi', 'Sivakasi',
    'Virudhunagar', 'Namakkal', 'Villupuram', 'Tiruvannamalai', 'Pudukkottai', 'Theni',
    'Kallakurichi', 'Tenkasi', 'Ramanathapuram', 'Sivaganga', 'Krishnagiri', 'Dharmapuri',
    'Ariyalur', 'Perambalur', 'Nagapattinam', 'Tiruvarur', 'Mayiladuthurai', 'Nilgiris',
    'Kochi', 'Ernakulam', 'Trivandrum', 'Thiruvananthapuram', 'Kozhikode', 'Calicut',
    'Bengaluru', 'Bangalore', 'Hyderabad', 'Vijayawada', 'Visakhapatnam'
  ];

  // 6. Look from the end for City and District
  if (rawParts.length > 0) {
    const lastPart = rawParts[rawParts.length - 1];
    const matchedCity = knownDistrictsAndCities.find(c => c.toLowerCase() === lastPart.toLowerCase());
    if (matchedCity) {
      result.city = matchedCity;
      rawParts.pop();
    }
  }

  if (rawParts.length > 0 && !result.district) {
    const lastPart = rawParts[rawParts.length - 1];
    const matchedDist = knownDistrictsAndCities.find(c => c.toLowerCase() === lastPart.toLowerCase());
    if (matchedDist) {
      result.district = matchedDist;
      rawParts.pop();
    }
  }

  if (result.city && !result.district) {
    result.district = result.city;
  } else if (!result.city && rawParts.length > 0) {
    result.city = rawParts.pop() || "";
  }

  // 7. Remaining parts form the Street / Area
  if (rawParts.length > 0) {
    result.street = rawParts.join(', ');
  }

  // Default state to Tamil Nadu if missing but city in Tamil Nadu
  if (!result.state && (result.city || result.district)) {
    result.state = "Tamil Nadu";
  }

  return result;
};

export const formatStructuredAddress = (addr: StructuredAddress): string => {
  const parts: string[] = [];
  if (addr.doorNo?.trim()) parts.push(addr.doorNo.trim());
  if (addr.street?.trim()) parts.push(addr.street.trim());
  if (addr.city?.trim()) parts.push(addr.city.trim());
  if (addr.district?.trim() && addr.district.trim().toLowerCase() !== addr.city?.trim().toLowerCase()) {
    parts.push(addr.district.trim());
  }
  let line = parts.join(', ');
  if (addr.state?.trim()) {
    line = line ? `${line}, ${addr.state.trim()}` : addr.state.trim();
  }
  if (addr.pinCode?.trim()) {
    line = line ? `${line} - ${addr.pinCode.trim()}` : addr.pinCode.trim();
  }
  return line;
};

const PREDEFINED_CHOCOLATES = [
  "10 rs 5 Star", "10 rs Kitkat", "10 rs Dairy Milk", "5 rs Peanut Candy",
  "5 rs 5 Star", "5 rs Dairy Milk", "2 rs Dairymilk Shots", "5 rs Milky Bar",
  "1 rs Chocolate"
];
const ChocolateSingleSelect = ({
  value,
  onChange,
  suggestions,
  pricesMap,
  placeholderText = "Select chocolate..."
}: {
  value: string;
  onChange: (val: string) => void;
  suggestions: string[];
  pricesMap?: Record<string, { retail: number; wholesale: number } | number>;
  placeholderText?: string;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const filteredSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return suggestions;
    const q = searchQuery.trim().toLowerCase();
    return suggestions.filter(item => item.toLowerCase().includes(q));
  }, [suggestions, searchQuery]);

  const getPriceDisplay = (item: string) => {
    if (!pricesMap) return null;
    const normalized = item.toLowerCase().trim().replace(/\s+/g, ' ');
    const entry = (pricesMap as any)[normalized] || (pricesMap as any)[item];
    if (entry === undefined || entry === null) return null;
    if (typeof entry === 'number') return entry;
    if (typeof entry === 'object') {
      return entry.retail ?? entry.wholesale ?? null;
    }
    return null;
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        onClick={() => { setIsOpen(!isOpen); if (isOpen) setSearchQuery(""); }}
        style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.25)' }}
        className="w-full text-sm sm:text-base font-extrabold rounded-xl px-3.5 py-3 outline-none border focus:border-amber-400 text-white shadow-inner flex justify-between items-center text-left cursor-pointer transition-all hover:border-amber-400/60 hover:bg-[#1a2742] min-h-[46px]"
      >
        <span className={`truncate pr-2 ${value ? 'text-white font-black tracking-wide' : 'text-slate-400 font-medium'}`}>
          {value ? value : placeholderText}
        </span>
        <ChevronDown size={20} className="text-amber-400 shrink-0 transition-transform duration-200" style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
      </button>

      {isOpen && (
        <div className="absolute z-[300] left-0 w-full min-w-[280px] sm:min-w-[340px] md:min-w-[380px] max-w-[92vw] mt-1.5 bg-[#0e1628] border-2 border-amber-400/40 shadow-[0_25px_60px_rgba(0,0,0,0.95)] max-h-80 sm:max-h-96 overflow-hidden rounded-2xl text-left backdrop-blur-2xl custom-scrollbar animate-in fade-in zoom-in-95 duration-150 flex flex-col">
          {/* Search Input */}
          <div className="p-2.5 sm:p-3 border-b border-white/15 shrink-0 sticky top-0 bg-[#0e1628] z-10">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chocolate..."
                className="w-full pl-10 pr-3.5 py-2.5 bg-[#16223e] border border-white/20 rounded-xl text-sm font-bold text-white placeholder:text-slate-400 outline-none focus:border-amber-400 transition-colors shadow-inner"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>
          <div className="overflow-y-auto flex-1 py-1 custom-scrollbar">
            <div
              className="px-4 py-2.5 cursor-pointer hover:bg-amber-500/20 hover:text-amber-300 text-slate-400 text-xs sm:text-sm font-semibold select-none transition-colors border-b border-white/10 flex items-center justify-between"
              onClick={() => {
                onChange("");
                setIsOpen(false);
                setSearchQuery("");
              }}
            >
              <span>{placeholderText}</span>
              <span className="text-[10px] uppercase font-bold text-slate-500">Clear selection</span>
            </div>
            {filteredSuggestions.length === 0 && (
              <div className="px-4 py-6 text-sm text-slate-400 text-center font-bold">No results found</div>
            )}
            {filteredSuggestions.map((item, index) => {
              const isSelected = value === item;
              const price = getPriceDisplay(item);
              return (
                <div
                  key={index}
                  className={`px-4 py-3 sm:py-3.5 cursor-pointer text-sm sm:text-base font-bold select-none transition-all border-b border-white/5 last:border-0 flex items-center justify-between gap-3 ${isSelected
                      ? 'bg-amber-500/25 text-amber-300 font-black border-l-4 border-l-amber-400 pl-3.5'
                      : 'text-slate-100 hover:bg-amber-500/15 hover:text-amber-300 active:bg-amber-500/30'
                    }`}
                  onClick={() => {
                    onChange(item);
                    setIsOpen(false);
                    setSearchQuery("");
                  }}
                >
                  <span className="truncate flex-1 tracking-wide">{item}</span>
                  {price !== null && (
                    <span className="text-xs font-black text-amber-300 bg-amber-400/15 border border-amber-400/30 px-2.5 py-0.5 rounded-lg shrink-0">
                      ₹{price}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default function Dashboard({ initialTab }: { initialTab?: any } = {}) {
  const { profile, signOut: supabaseSignOut } = useAuth();
  const [isLoggedIn, setIsLoggedIn] = useState(() => localStorage.getItem('isLoggedIn') === 'true');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loggedInName, setLoggedInName] = useState(() => localStorage.getItem('loggedInName') || profile?.username || "");
  const [role, setRole] = useState<'Admin' | 'Employee'>(() => (localStorage.getItem('role') as any) || 'Admin');
  const [employeeId, setEmployeeId] = useState(() => localStorage.getItem('employeeId') || "");
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [selectedOrderForInvoice, setSelectedOrderForInvoice] = useState<any>(null);
  const [headerActionOpen, setHeaderActionOpen] = useState(false);
  const [showAmounts, setShowAmounts] = useState<boolean>(false);

  const maskAmount = (val: string | number) => {
    if (typeof val === 'number') return `₹${val.toLocaleString('en-IN')}`;
    return String(val).startsWith('₹') ? val : `₹${val}`;
  };

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [adminDateType, setAdminDateType] = useState<string>('Dispatch Date');
  const [adminDateRange, setAdminDateRange] = useState({ from: "", to: "" });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;


  const [adminReportDash, setAdminReportDash] = useState<'None' | 'Dashboard 1' | 'Dashboard 2' | 'All'>('None');
  const [adminReportMenuOpen, setAdminReportMenuOpen] = useState(false);

  // Separate states for Inventories Cost Analytics settings to prevent linkage
  const [invAdminDateType, setInvAdminDateType] = useState<string>('Dispatch Date');
  const [invAdminDateRange, setInvAdminDateRange] = useState({ from: "", to: "" });
  const [invAdminReportDash, setInvAdminReportDash] = useState<'None' | 'Dashboard 1' | 'Dashboard 2' | 'All'>('None');
  const [invAdminReportMenuOpen, setInvAdminReportMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // --- STALE-WHILE-REVALIDATE FAST LOCAL CACHE FOR INSTANT LOADING ---
  const [orders, setOrders] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('sabi_orders_cache');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [employees, setEmployees] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('sabi_employees_cache');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [inventoryLogs, setInventoryLogs] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('sabi_inventory_logs_cache');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [inventoryTransactions, setInventoryTransactions] = useState<InventoryTransaction[]>(() => {
    try {
      const cached = localStorage.getItem('sabi_inventory_transactions_cache');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [isDataLoading, setIsDataLoading] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem('sabi_orders_cache');
      return !cached || cached === '[]';
    } catch (e) {
      return true;
    }
  });
  const [showAuditLog, setShowAuditLog] = useState<boolean>(false);
  const [isProcessingDispatches, setIsProcessingDispatches] = useState<boolean>(false);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const jumpToActions = () => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTo({ left: tableContainerRef.current.scrollWidth, behavior: 'smooth' });
    }
  };

  const jumpToSerial = () => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  const [customProducts, setCustomProducts] = useState<any[]>([]);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [newProductForm, setNewProductForm] = useState({ name: "", wholesalePrice: "", price: "", productType: "Single product" });
  const [productTypeFilter, setProductTypeFilter] = useState<string>("all");
  const [newProductImages, setNewProductImages] = useState<File[]>([]);
  const [newProductExistingImages, setNewProductExistingImages] = useState<string[]>([]);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [continuousVisibleCount, setContinuousVisibleCount] = useState(10);

  // 🟢 Category & Products Management State
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>("all");
  const [productSortFilter, setProductSortFilter] = useState<'default' | 'az' | 'za'>("default");
  const [firestoreCategories, setFirestoreCategories] = useState<any[]>([]);
  const [isProductListingModalOpen, setIsProductListingModalOpen] = useState(false);
  const [selectedEditingProduct, setSelectedEditingProduct] = useState<any | null>(null);
  const [isCategoryManagementOpen, setIsCategoryManagementOpen] = useState(false);
  const [isQuickAddCategoryOpen, setIsQuickAddCategoryOpen] = useState(false);
  const [productViewModalProduct, setProductViewModalProduct] = useState<any | null>(null);

  // 🟢 Product Manual Reordering State
  const [editingOrderProductFireId, setEditingOrderProductFireId] = useState<string | null>(null);
  const [targetPositionInput, setTargetPositionInput] = useState<string>('');
  const [draggedProductIndex, setDraggedProductIndex] = useState<number | null>(null);
  const [dragOverProductIndex, setDragOverProductIndex] = useState<number | null>(null);

  const DEFAULT_CHOCOLATES = [
    { name: "10 rs 5 Star", retailPrice: 22, wholesalePrice: 9, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 1 },
    { name: "10 rs Kitkat", retailPrice: 20, wholesalePrice: 20, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 2 },
    { name: "10 rs Dairy Milk", retailPrice: 20, wholesalePrice: 9, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 3 },
    { name: "5 rs Peanut Candy", retailPrice: 17, wholesalePrice: 17, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 4 },
    { name: "5 rs 5 Star", retailPrice: 15, wholesalePrice: 15, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 5 },
    { name: "5 rs Dairy Milk", retailPrice: 15, wholesalePrice: 15, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 6 },
    { name: "2 rs Dairymilk Shots", retailPrice: 10, wholesalePrice: 10, costPrice: 1.5, stickerPrice: 1.5, displayOrder: 7 },
    { name: "5 rs Milky Bar", retailPrice: 10, wholesalePrice: 10, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 8 },
    { name: "1 rs Chocolate", retailPrice: 8, wholesalePrice: 8, costPrice: 0.5, stickerPrice: 1.5, displayOrder: 9 }
  ];

  const [managedChocolates, setManagedChocolates] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_managed_chocolates');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_CHOCOLATES.map((c, i) => ({ fireId: `init-${i + 1}`, ...c }));
  });
  const [isAnalyticsModalOpen, setIsAnalyticsModalOpen] = useState(false);
  const [analyticsActiveTab, setAnalyticsActiveTab] = useState<'chocolates' | 'order_types' | 'locations' | 'users'>('order_types');
  const [userDraftDefaults, setUserDraftDefaults] = useState<Record<string, { orderType?: string; role?: string; inventory?: string }>>({});

  const approvedEmployees = useMemo(() => {
    return employees.filter(e => String(e.status || '').toLowerCase() === 'approved');
  }, [employees]);

  const handleSaveUserDefault = async (fireId: string, field: 'orderType' | 'role' | 'inventory', value: string) => {
    try {
      const fieldKey = field === 'orderType' ? 'defaultOrderType' : field === 'role' ? 'defaultRole' : 'defaultInventory';
      await updateDoc(doc(db, "employees", fireId), {
        [fieldKey]: value
      });

      setEmployees(prev => prev.map(e => e.fireId === fireId ? { ...e, [fieldKey]: value } : e));

      setUserDraftDefaults(prev => ({
        ...prev,
        [fireId]: {
          ...prev[fireId],
          [field]: value
        }
      }));

      const currentEmployeeId = typeof window !== "undefined" ? localStorage.getItem('employeeId') : null;
      const targetUser = employees.find(e => e.fireId === fireId);
      if (currentEmployeeId === fireId || (targetUser && (targetUser.name === loggedInName || targetUser.username === loggedInName))) {
        localStorage.setItem(`user_default_${field}`, value);
      }

      toast.success(`Default ${field === 'orderType' ? 'Order Type' : field === 'role' ? 'Role' : 'Inventory'} set to "${value}" for ${targetUser?.name || 'user'}`);
      logActivity(`Updated Default ${field} to "${value}" for ${targetUser?.name || 'user'}`, 'Employees');
    } catch (err) {
      console.error("Failed to save user default:", err);
      toast.error("Failed to save default settings");
    }
  };

  const handleSaveAllUserDefaults = async (fireId: string, orderTypeVal: string, roleVal: string, inventoryVal: string) => {
    try {
      await updateDoc(doc(db, "employees", fireId), {
        defaultOrderType: orderTypeVal,
        defaultRole: roleVal,
        defaultInventory: inventoryVal
      });

      setEmployees(prev => prev.map(e => e.fireId === fireId ? {
        ...e,
        defaultOrderType: orderTypeVal,
        defaultRole: roleVal,
        defaultInventory: inventoryVal
      } : e));

      setUserDraftDefaults(prev => ({
        ...prev,
        [fireId]: {
          orderType: orderTypeVal,
          role: roleVal,
          inventory: inventoryVal
        }
      }));

      const currentEmployeeId = typeof window !== "undefined" ? localStorage.getItem('employeeId') : null;
      const targetUser = employees.find(e => e.fireId === fireId);
      if (currentEmployeeId === fireId || (targetUser && (targetUser.name === loggedInName || targetUser.username === loggedInName))) {
        localStorage.setItem(`user_default_orderType`, orderTypeVal);
        localStorage.setItem(`user_default_role`, roleVal);
        localStorage.setItem(`user_default_inventory`, inventoryVal);
      }

      toast.success(`Saved all default configurations for ${targetUser?.name || 'user'}`);
      logActivity(`Saved all defaults for ${targetUser?.name || 'user'}`, 'Employees');
    } catch (err) {
      console.error("Failed to save user defaults:", err);
      toast.error("Failed to save default settings");
    }
  };

  // Helper for checking Thaaru & Choco Wrapz orders
  const isThaaruOrder = (type?: string): boolean => String(type || '').trim().toLowerCase() === 'thaaru';
  const isChocoWrapzOrder = (type?: string): boolean => {
    const t = String(type || '').trim().toLowerCase();
    return t === 'choco wrapz' || t.replace(/\s+/g, '') === 'chocowrapz';
  };

  // Safe location helpers
  const getLocationName = (loc: any): string => {
    if (!loc) return '';
    if (typeof loc === 'string') return loc.trim();
    return String(loc.name || loc.location || loc.label || '').trim();
  };

  const getLocationId = (loc: any, index: number): string => {
    if (!loc) return `loc-${index}`;
    if (typeof loc === 'string') return `loc-${loc.trim().toLowerCase().replace(/\s+/g, '-')}-${index}`;
    return String(loc.fireId || loc.id || `loc-${index}`);
  };

  const [locations, setLocations] = useState<{ fireId: string; name: string }[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_locations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>();
          const unique: { fireId: string; name: string }[] = [];
          parsed.forEach((item: any, idx: number) => {
            const rawName = typeof item === 'string' ? item.trim() : String(item?.name || item?.location || `Location ${idx + 1}`).trim();
            const norm = rawName.toLowerCase();
            if (!seen.has(norm)) {
              seen.add(norm);
              unique.push({
                fireId: item?.fireId || item?.id || `default-${idx + 1}`,
                name: rawName
              });
            }
          });
          if (unique.length > 0) return unique;
        }
      }
    } catch (e) {}
    return [
      { fireId: 'default-1', name: 'Chennai' },
      { fireId: 'default-2', name: 'Kerala' },
      { fireId: 'default-3', name: 'Andhra' },
      { fireId: 'default-4', name: 'Others' }
    ];
  });
  const [newLocationName, setNewLocationName] = useState("");
  const [editLocationId, setEditLocationId] = useState<string | null>(null);
  const [isLocationManagerOpen, setIsLocationManagerOpen] = useState(false);

  // Safe role helpers
  const getOrderRoleName = (role: any): string => {
    if (!role) return '';
    if (typeof role === 'string') return role.trim();
    return String(role.name || role.role || role.label || '').trim();
  };

  const getOrderRoleId = (role: any, index: number): string => {
    if (!role) return `role-${index}`;
    if (typeof role === 'string') return `role-${role.trim().toLowerCase().replace(/\s+/g, '-')}-${index}`;
    return String(role.fireId || role.id || `role-${index}`);
  };

  const [orderRoles, setOrderRoles] = useState<{ fireId: string; name: string }[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_order_roles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>();
          const unique: { fireId: string; name: string }[] = [];
          parsed.forEach((item: any, idx: number) => {
            const rawName = typeof item === 'string' ? item.trim() : String(item?.name || item?.role || `Role ${idx + 1}`).trim();
            const norm = rawName.toLowerCase();
            if (!seen.has(norm)) {
              seen.add(norm);
              unique.push({
                fireId: item?.fireId || item?.id || `default-${idx + 1}`,
                name: rawName
              });
            }
          });
          if (unique.length > 0) return unique;
        }
      }
    } catch (e) {}
    return [
      { fireId: 'default-1', name: 'Self' },
      { fireId: 'default-2', name: 'Others' }
    ];
  });
  const [newOrderRoleName, setNewOrderRoleName] = useState("");
  const [editOrderRoleId, setEditOrderRoleId] = useState<string | null>(null);
  const [isRoleManagerOpen, setIsRoleManagerOpen] = useState(false);

  // Safe inventory helpers
  const getInventoryItemName = (inv: any): string => {
    if (!inv) return '';
    if (typeof inv === 'string') return inv.trim();
    return String(inv.name || inv.inventory || inv.label || '').trim();
  };

  const getInventoryItemId = (inv: any, index: number): string => {
    if (!inv) return `inv-${index}`;
    if (typeof inv === 'string') return `inv-${inv.trim().toLowerCase().replace(/\s+/g, '-')}-${index}`;
    return String(inv.fireId || inv.id || `inv-${index}`);
  };

  const [inventoriesList, setInventoriesList] = useState<{ fireId: string; name: string }[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_inventories_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>();
          const unique: { fireId: string; name: string }[] = [];
          parsed.forEach((item: any, idx: number) => {
            const rawName = typeof item === 'string' ? item.trim() : String(item?.name || item?.inventory || `Inventory ${idx + 1}`).trim();
            const norm = rawName.toLowerCase();
            if (!seen.has(norm)) {
              seen.add(norm);
              unique.push({
                fireId: item?.fireId || item?.id || `default-${idx + 1}`,
                name: rawName
              });
            }
          });
          if (unique.length > 0) return unique;
        }
      }
    } catch (e) {}
    return [
      { fireId: 'default-1', name: 'Inventory 1' },
      { fireId: 'default-2', name: 'Inventory 2' }
    ];
  });
  const [newInventoryName, setNewInventoryName] = useState("");
  const [editInventoryId, setEditInventoryId] = useState<string | null>(null);
  const [isInventoryManagerOpen, setIsInventoryManagerOpen] = useState(false);
  const [selectedInventoryTab, setSelectedInventoryTab] = useState<string>('Inventory 1');

  // Safe order type helpers (guarantees zero runtime crashes regardless of string or object shape)
  const getOrderTypeName = (ot: any): string => {
    if (!ot) return '';
    if (typeof ot === 'string') return ot.trim();
    return String(ot.name || ot.orderType || ot.label || ot.title || '').trim();
  };

  const getOrderTypeId = (ot: any, index: number): string => {
    if (!ot) return `ot-${index}`;
    if (typeof ot === 'string') return `ot-${ot.trim().toLowerCase().replace(/\s+/g, '-')}-${index}`;
    return String(ot.fireId || ot.id || `ot-${index}`);
  };

  const [orderTypes, setOrderTypes] = useState<{ fireId: string; name: string }[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_order_types');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((item: any, idx: number) => {
            if (typeof item === 'string') return { fireId: `default-${idx + 1}`, name: item.trim() };
            return {
              fireId: item?.fireId || item?.id || `default-${idx + 1}`,
              name: String(item?.name || item?.orderType || item?.label || `Type ${idx + 1}`).trim()
            };
          });
        }
      }
    } catch (e) {}
    return [
      { fireId: 'default-1', name: 'Sabi' },
      { fireId: 'default-2', name: 'Thaaru' },
      { fireId: 'default-3', name: 'Choco Wrapz' }
    ];
  });
  const [newOrderTypeName, setNewOrderTypeName] = useState("");
  const [editOrderTypeId, setEditOrderTypeId] = useState<string | null>(null);

  // --- APPROVED USERS ORDER TYPE PERMISSIONS (Tick ✓ / Wrong ✕) ---
  // Safe order type string comparison & alias matcher (e.g. 'Choco Wrapz' vs 'Choc Wraps', 'Thaaru' vs 'Subtaru')
  const isOrderTypeMatch = (orderType: string, targetType: string): boolean => {
    const o = String(orderType || '').trim().toLowerCase();
    const t = String(targetType || '').trim().toLowerCase();
    if (!o || !t) return false;
    if (o === t) return true;
    const cleanO = o.replace(/[^a-z0-9]/g, '');
    const cleanT = t.replace(/[^a-z0-9]/g, '');
    if (cleanO === cleanT) return true;
    if (cleanO.length >= 3 && cleanT.length >= 3) {
      if (cleanO.includes(cleanT) || cleanT.includes(cleanO)) return true;
    }
    return false;
  };

  const isOrderMatchingAllowedTypes = (orderType: string, allowedTypes: string[]): boolean => {
    if (!allowedTypes || allowedTypes.length === 0) return true;
    return allowedTypes.some(allowed => isOrderTypeMatch(orderType, allowed));
  };

  const getEmployeeAllowedOrderTypes = (emp: any): string[] => {
    if (!emp) return [];
    if (Array.isArray(emp.allowedOrderTypes)) {
      return emp.allowedOrderTypes;
    }
    try {
      const saved = localStorage.getItem(`sabi_allowed_orderTypes_${emp.fireId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    // If not explicitly configured yet, default to all available order types
    return orderTypes.map(ot => getOrderTypeName(ot));
  };

  // Get assigned order types specifically configured for a user (Order Type Access ✓/✕ or Default Order Type)
  const getEmployeeAssignedOrderTypes = (emp: any): string[] => {
    if (!emp) return [];

    let allowed: string[] = [];
    if (Array.isArray(emp.allowedOrderTypes)) {
      allowed = emp.allowedOrderTypes.map((t: any) => String(t || '').trim()).filter(Boolean);
    } else {
      try {
        const saved = localStorage.getItem(`sabi_allowed_orderTypes_${emp.fireId}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            allowed = parsed.map((t: any) => String(t || '').trim()).filter(Boolean);
          }
        }
      } catch (e) {}
    }

    // If allowedOrderTypes was explicitly configured and is restricted (e.g. only Choc Wraps):
    if (allowed.length > 0 && orderTypes.length > 0 && allowed.length < orderTypes.length) {
      return allowed;
    }

    // Check defaultOrderType
    const defType = emp.defaultOrderType || (emp.fireId ? localStorage.getItem(`sabi_default_orderType_${emp.fireId}`) : null);
    if (defType && String(defType).trim()) {
      return [String(defType).trim()];
    }

    if (allowed.length > 0) {
      return allowed;
    }

    // Default fallback to all order types
    return orderTypes.map(ot => getOrderTypeName(ot));
  };

  const handleToggleUserOrderTypePermission = async (employeeFireId: string, orderTypeName: string) => {
    const emp = employees.find(e => e.fireId === employeeFireId);
    if (!emp) return;

    const currentAllowed = getEmployeeAllowedOrderTypes(emp);
    const isCurrentlyAllowed = currentAllowed.some(t => t.toLowerCase() === orderTypeName.toLowerCase());

    let newAllowed: string[];
    if (isCurrentlyAllowed) {
      newAllowed = currentAllowed.filter(t => t.toLowerCase() !== orderTypeName.toLowerCase());
    } else {
      newAllowed = [...currentAllowed, orderTypeName];
    }

    try {
      await updateDoc(doc(db, "employees", employeeFireId), {
        allowedOrderTypes: newAllowed
      });

      setEmployees(prev => prev.map(e => e.fireId === employeeFireId ? { ...e, allowedOrderTypes: newAllowed } : e));
      localStorage.setItem(`sabi_allowed_orderTypes_${employeeFireId}`, JSON.stringify(newAllowed));

      const isCurrent = (employeeId === employeeFireId) || (loggedInName && (emp.name === loggedInName || emp.username === loggedInName));
      if (isCurrent) {
        localStorage.setItem('user_allowed_orderTypes', JSON.stringify(newAllowed));
      }

      if (isCurrentlyAllowed) {
        toast.error(`Blocked "${orderTypeName}" for ${emp.name} (✕ Wrong)`);
        logActivity(`Blocked Order Type "${orderTypeName}" for ${emp.name}`, 'Employees');
      } else {
        toast.success(`Allowed "${orderTypeName}" for ${emp.name} (✓ Tick)`);
        logActivity(`Allowed Order Type "${orderTypeName}" for ${emp.name}`, 'Employees');
      }
    } catch (err) {
      console.error("Failed to update order type permission:", err);
      toast.error("Failed to update order type permission");
    }
  };

  const handleSetAllUserOrderTypePermissions = async (employeeFireId: string, allowAll: boolean) => {
    const emp = employees.find(e => e.fireId === employeeFireId);
    if (!emp) return;

    const allTypes = orderTypes.map(ot => getOrderTypeName(ot));
    const newAllowed = allowAll ? allTypes : [];

    try {
      await updateDoc(doc(db, "employees", employeeFireId), {
        allowedOrderTypes: newAllowed
      });

      setEmployees(prev => prev.map(e => e.fireId === employeeFireId ? { ...e, allowedOrderTypes: newAllowed } : e));
      localStorage.setItem(`sabi_allowed_orderTypes_${employeeFireId}`, JSON.stringify(newAllowed));

      const isCurrent = (employeeId === employeeFireId) || (loggedInName && (emp.name === loggedInName || emp.username === loggedInName));
      if (isCurrent) {
        localStorage.setItem('user_allowed_orderTypes', JSON.stringify(newAllowed));
      }

      if (allowAll) {
        toast.success(`Allowed all order types for ${emp.name} (✓ All Ticked)`);
      } else {
        toast.error(`Blocked all order types for ${emp.name} (✕ All Wrong)`);
      }
      logActivity(`${allowAll ? 'Allowed' : 'Blocked'} all order types for ${emp.name}`, 'Employees');
    } catch (err) {
      console.error("Failed to set all order type permissions:", err);
      toast.error("Failed to update permissions");
    }
  };

  const currentLoggedInEmployee = useMemo(() => {
    if (role !== 'Employee') return null;
    return employees.find(e => 
      (employeeId && (e.fireId === employeeId || e.id === employeeId || e.employeeId === employeeId)) ||
      (loggedInName && (e.name === loggedInName || e.username === loggedInName))
    ) || null;
  }, [role, employeeId, loggedInName, employees]);

  const currentUserAllowedOrderTypes = useMemo(() => {
    if (role !== 'Employee' || !currentLoggedInEmployee) return null;

    if (Array.isArray(currentLoggedInEmployee.allowedOrderTypes)) {
      return currentLoggedInEmployee.allowedOrderTypes.map((t: string) => String(t).trim().toLowerCase());
    }

    try {
      const saved = localStorage.getItem(`sabi_allowed_orderTypes_${currentLoggedInEmployee.fireId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map((t: string) => String(t).trim().toLowerCase());
      }
    } catch (e) {}

    // Check defaultOrderType if allowedOrderTypes wasn't explicitly configured
    const defType = currentLoggedInEmployee.defaultOrderType || (currentLoggedInEmployee.fireId ? localStorage.getItem(`sabi_default_orderType_${currentLoggedInEmployee.fireId}`) : null);
    if (defType && String(defType).trim()) {
      return [String(defType).trim().toLowerCase()];
    }

    return null;
  }, [role, currentLoggedInEmployee]);


  const [newChocForm, setNewChocForm] = useState({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
  const [editChocId, setEditChocId] = useState<string | null>(null);
  const [chocolateRows, setChocolateRows] = useState<{ chocolate: string; count: string }[]>([{ chocolate: "", count: "" }]);
  const [d1SelectedChocolateBoxFilter, setD1SelectedChocolateBoxFilter] = useState<string>("All Chocolates");

  // --- MULTI-PRODUCT ORDER ROWS (Dashboard 2) ---
  const [productRows, setProductRows] = useState<{ productName: string; quantity: string; price: string }[]>([{ productName: "", quantity: "", price: "" }]);

  // --- PRODUCT IMAGE MANAGEMENT ---
  const [imageGalleryProduct, setImageGalleryProduct] = useState<any>(null);
  const [isImageGalleryOpen, setIsImageGalleryOpen] = useState(false);
  const [galleryActiveIndex, setGalleryActiveIndex] = useState(0);
  const [imageUploadingFor, setImageUploadingFor] = useState<string | null>(null);
  const [deleteImageConfirm, setDeleteImageConfirm] = useState<{ productFireId: string; imageIndex: number } | null>(null);

  // Keyboard Left / Right navigation for Image Gallery Modal
  useEffect(() => {
    if (!isImageGalleryOpen || !imageGalleryProduct) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't interfere if user is typing in an input or textarea
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const images = imageGalleryProduct.images || [];
      if (images.length <= 1) {
        if (e.key === 'Escape') {
          setIsImageGalleryOpen(false);
          setDeleteImageConfirm(null);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setGalleryActiveIndex(prev => (prev === 0 ? images.length - 1 : prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setGalleryActiveIndex(prev => (prev === images.length - 1 ? 0 : prev + 1));
      } else if (e.key === 'Escape') {
        setIsImageGalleryOpen(false);
        setDeleteImageConfirm(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isImageGalleryOpen, imageGalleryProduct]);

  // --- MONTHLY TARGET STATE & COMPUTATION ---
  const [targetMonthKey, setTargetMonthKey] = useState<string>(() => format(new Date(), "yyyy-MM"));
  const [monthlyTargetsDocData, setMonthlyTargetsDocData] = useState<any>({});
  const [monthlyTarget, setMonthlyTarget] = useState<number>(() => {
    try {
      const currentKey = format(new Date(), "yyyy-MM");
      const saved = localStorage.getItem(`sabi_monthly_target_${currentKey}`);
      return saved ? Number(saved) : 5000;
    } catch (e) {
      return 5000;
    }
  });
  const [isEditingTarget, setIsEditingTarget] = useState<boolean>(false);
  const [targetInput, setTargetInput] = useState<string>("");
  const [targetUserFilter, setTargetUserFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('sabi_target_user_filter') || 'All';
    } catch (e) {
      return 'All';
    }
  });

  // Active target user: If role is Employee, locked to currentLoggedInEmployee; if Admin, can be chosen via dropdown or 'All'
  const targetActiveUser = useMemo(() => {
    if (role === 'Employee') {
      return currentLoggedInEmployee;
    }
    if (targetUserFilter !== 'All') {
      return employees.find(e => e.fireId === targetUserFilter || e.name === targetUserFilter || e.username === targetUserFilter) || null;
    }
    return null;
  }, [role, currentLoggedInEmployee, targetUserFilter, employees]);

  // Active target assigned order types:
  const targetAssignedTypes = useMemo(() => {
    // 1. If targeting a specific employee (either logged in Employee or Admin selected employee):
    if (targetActiveUser) {
      const assigned = getEmployeeAssignedOrderTypes(targetActiveUser);
      if (assigned.length > 0) return assigned;
    }

    // 2. If logged in Employee and has allowed order types:
    if (role === 'Employee' && currentUserAllowedOrderTypes && currentUserAllowedOrderTypes.length > 0) {
      return currentUserAllowedOrderTypes;
    }

    // 3. If Admin selected an Order Type directly in the target filter:
    if (targetUserFilter !== 'All' && !targetActiveUser) {
      const matchedOt = orderTypes.find(ot => isOrderTypeMatch(getOrderTypeName(ot), targetUserFilter));
      if (matchedOt) {
        return [getOrderTypeName(matchedOt)];
      }
    }

    return [];
  }, [targetActiveUser, role, currentUserAllowedOrderTypes, targetUserFilter, orderTypes, employees]);

  // Real-time Firestore sync for monthly targets
  useEffect(() => {
    const unsubTarget = onSnapshot(doc(db, "monthly_targets", targetMonthKey), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setMonthlyTargetsDocData(data);
        if (data.targetGoal !== undefined) {
          setMonthlyTarget(Number(data.targetGoal));
          localStorage.setItem(`sabi_monthly_target_${targetMonthKey}`, String(data.targetGoal));
        }
      } else {
        setMonthlyTargetsDocData({});
        const saved = localStorage.getItem(`sabi_monthly_target_${targetMonthKey}`);
        setMonthlyTarget(saved ? Number(saved) : 5000);
      }
    });
    return () => unsubTarget();
  }, [targetMonthKey]);

  // Derive active target goal based on selected user or assigned type
  const effectiveMonthlyTarget = useMemo(() => {
    const userGoals = monthlyTargetsDocData?.userGoals || {};
    const typeGoals = monthlyTargetsDocData?.typeGoals || {};

    if (targetActiveUser) {
      if (userGoals[targetActiveUser.fireId] !== undefined) return Number(userGoals[targetActiveUser.fireId]);
      if (userGoals[targetActiveUser.name] !== undefined) return Number(userGoals[targetActiveUser.name]);
      const savedUser = localStorage.getItem(`sabi_target_goal_${targetMonthKey}_${targetActiveUser.fireId}`);
      if (savedUser) return Number(savedUser);
    }

    if (targetAssignedTypes.length === 1) {
      const typeKey = targetAssignedTypes[0];
      if (typeGoals[typeKey] !== undefined) return Number(typeGoals[typeKey]);
      const savedType = localStorage.getItem(`sabi_target_goal_${targetMonthKey}_${typeKey}`);
      if (savedType) return Number(savedType);
    }

    if (monthlyTargetsDocData?.targetGoal !== undefined) {
      return Number(monthlyTargetsDocData.targetGoal);
    }
    return monthlyTarget || 5000;
  }, [monthlyTargetsDocData, targetActiveUser, targetAssignedTypes, targetMonthKey, monthlyTarget]);

  const handleSaveTarget = async () => {
    const val = Number(targetInput);
    if (isNaN(val) || val <= 0) {
      toast.error("Please enter a valid target quantity number");
      return;
    }
    setIsEditingTarget(false);

    try {
      let updatePayload: any = { updatedAt: new Date().toISOString() };

      if (targetActiveUser) {
        const newUserGoals = { ...(monthlyTargetsDocData?.userGoals || {}), [targetActiveUser.fireId]: val, [targetActiveUser.name]: val };
        updatePayload.userGoals = newUserGoals;
        setMonthlyTargetsDocData((prev: any) => ({ ...prev, userGoals: newUserGoals }));
        localStorage.setItem(`sabi_target_goal_${targetMonthKey}_${targetActiveUser.fireId}`, String(val));
        toast.success(`Monthly target for ${targetActiveUser.name} set to ${val.toLocaleString()}`);
      } else if (targetAssignedTypes.length === 1) {
        const typeKey = targetAssignedTypes[0];
        const newTypeGoals = { ...(monthlyTargetsDocData?.typeGoals || {}), [typeKey]: val };
        updatePayload.typeGoals = newTypeGoals;
        setMonthlyTargetsDocData((prev: any) => ({ ...prev, typeGoals: newTypeGoals }));
        localStorage.setItem(`sabi_target_goal_${targetMonthKey}_${typeKey}`, String(val));
        toast.success(`Monthly target for "${typeKey}" set to ${val.toLocaleString()}`);
      } else {
        updatePayload.targetGoal = val;
        setMonthlyTarget(val);
        setMonthlyTargetsDocData((prev: any) => ({ ...prev, targetGoal: val }));
        localStorage.setItem(`sabi_monthly_target_${targetMonthKey}`, String(val));
        toast.success(`Overall monthly target set to ${val.toLocaleString()}`);
      }

      await setDoc(doc(db, "monthly_targets", targetMonthKey), updatePayload, { merge: true });
    } catch (e) {
      console.error("Error saving target:", e);
      toast.error("Saved locally. Could not sync target to cloud.");
    }
  };



  useEffect(() => {
    const unsubOrders = onSnapshot(collection(db, "orders"), (snapshot) => {
      const ordersList = snapshot.docs.map(doc => {
        const data = doc.data() as any;
        const fallbackRole = data.orderType === 'Self' ? 'Self' : 'Others';
        return {
          fireId: doc.id,
          ...data,
          role: data.role || fallbackRole,
          inventory: data.inventory || 'Inventory 1'
        };
      });
      ordersList.sort((a: any, b: any) => b.id - a.id);
      setOrders(ordersList);
      setIsDataLoading(false);
      try {
        localStorage.setItem('sabi_orders_cache', JSON.stringify(ordersList));
      } catch (e) {}
    }, (err) => {
      console.warn("Firestore orders onSnapshot error:", err);
      setIsDataLoading(false);
    });
    const unsubEmployees = onSnapshot(collection(db, "employees"), (snapshot) => {
      const empList = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      setEmployees(empList);
      try {
        localStorage.setItem('sabi_employees_cache', JSON.stringify(empList));
      } catch (e) {}
    }, (err) => console.warn("Firestore employees onSnapshot error:", err));
    const unsubInventory = onSnapshot(collection(db, "inventory"), (snapshot) => {
      const invList = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      invList.sort((a: any, b: any) => b.timestamp - a.timestamp);
      setInventoryLogs(invList);
      try {
        localStorage.setItem('sabi_inventory_logs_cache', JSON.stringify(invList));
      } catch (e) {}
    }, (err) => console.warn("Firestore inventory onSnapshot error:", err));
    const unsubTransactions = onSnapshot(collection(db, "inventory_transactions"), (snapshot) => {
      const txnList = snapshot.docs.map(doc => ({ fireId: doc.id, id: doc.id, ...doc.data() })) as InventoryTransaction[];
      setInventoryTransactions(txnList);
      try {
        localStorage.setItem('sabi_inventory_transactions_cache', JSON.stringify(txnList));
      } catch (e) {}
    }, (err) => console.warn("Firestore inventory_transactions onSnapshot error:", err));
    const unsubProducts = onSnapshot(collection(db, "products"), (snapshot) => {
      setCustomProducts(snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() })));
    }, (err) => console.warn("Firestore products onSnapshot error:", err));
    const unsubCategories = onSnapshot(collection(db, "categories"), (snapshot) => {
      setFirestoreCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.warn("Firestore categories onSnapshot error:", err));
    const unsubManagedChocs = onSnapshot(collection(db, "managed_chocolates"), (snapshot) => {
      let list: any[] = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));

      // Auto-detect and migrate old legacy defaults in DB:
      const hasOldDefaults = list.some(item =>
        item.name === "Kitkat" ||
        item.name === "Dairy Milk" ||
        item.name === "Peanut Candy" ||
        item.name === "5 Star" ||
        item.name === "Dairymilk Shots" ||
        item.name === "Milky Bar"
      );

      if (list.length === 0 || hasOldDefaults) {
        // Clear all existing managed_chocolates to reset with correct names/prices matching the user's requirements
        list.forEach(async (item) => {
          try {
            await deleteDoc(doc(db, "managed_chocolates", item.fireId));
          } catch (e) {
            console.error("Error clearing old chocolate item:", e);
          }
        });

        const defaults = [
          { name: "10 rs 5 Star", retailPrice: 22, wholesalePrice: 9, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 1 },
          { name: "10 rs Kitkat", retailPrice: 20, wholesalePrice: 20, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 2 },
          { name: "10 rs Dairy Milk", retailPrice: 20, wholesalePrice: 9, costPrice: 9.5, stickerPrice: 1.5, displayOrder: 3 },
          { name: "5 rs Peanut Candy", retailPrice: 17, wholesalePrice: 17, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 4 },
          { name: "5 rs 5 Star", retailPrice: 15, wholesalePrice: 15, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 5 },
          { name: "5 rs Dairy Milk", retailPrice: 15, wholesalePrice: 15, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 6 },
          { name: "2 rs Dairymilk Shots", retailPrice: 10, wholesalePrice: 10, costPrice: 1.5, stickerPrice: 1.5, displayOrder: 7 },
          { name: "5 rs Milky Bar", retailPrice: 10, wholesalePrice: 10, costPrice: 4.5, stickerPrice: 1.5, displayOrder: 8 },
          { name: "1 rs Chocolate", retailPrice: 8, wholesalePrice: 8, costPrice: 0.5, stickerPrice: 1.5, displayOrder: 9 }
        ];

        defaults.forEach(d => addDoc(collection(db, "managed_chocolates"), d).catch(() => {}));
        const initialList = defaults.map((d, i) => ({ fireId: `init-${i + 1}`, ...d }));
        setManagedChocolates(initialList);
        try {
          localStorage.setItem('sabi_managed_chocolates', JSON.stringify(initialList));
        } catch (e) {}
      } else {
        // Filter duplicates by name (case-insensitive)
        const seen = new Set();
        // Sort to prioritize items with price > 0 during deduplication
        list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        list = list.filter(item => {
          // Normalize name by removing all spaces and converting to lowercase for duplicate check
          const normalized = item.name.replace(/\s+/g, '').toLowerCase();
          if (seen.has(normalized)) return false;
          seen.add(normalized);
          return true;
        });

        // Sort by custom displayOrder first, then alphabetically
        list.sort((a: any, b: any) => {
          const orderA = a.displayOrder !== undefined && a.displayOrder !== null && a.displayOrder !== "" ? Number(a.displayOrder) : 9999;
          const orderB = b.displayOrder !== undefined && b.displayOrder !== null && b.displayOrder !== "" ? Number(b.displayOrder) : 9999;
          if (orderA !== orderB) {
            return orderA - orderB;
          }
          return a.name.localeCompare(b.name);
        });

        setManagedChocolates(list);
        try {
          localStorage.setItem('sabi_managed_chocolates', JSON.stringify(list));
        } catch (e) {}
      }
    }, (err) => console.warn("Firestore managed_chocolates onSnapshot error:", err));

    const unsubTrash = onSnapshot(collection(db, "trash_orders"), (snapshot) => {
      const trashList = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      trashList.sort((a: any, b: any) => (b.deletedAt || 0) - (a.deletedAt || 0));
      setTrashOrders(trashList);

      // Auto-cleanup items older than 30 days
      const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
      const cutoffTime = Date.now() - thirtyDaysInMs;
      trashList.forEach(async (item: any) => {
        if (item.deletedAt && item.deletedAt < cutoffTime) {
          try {
            await deleteDoc(doc(db, "trash_orders", item.fireId));
          } catch (e) {
            console.error("Failed to auto-cleanup old trash item:", e);
          }
        }
      });
    }, (err) => console.warn("Firestore trash_orders onSnapshot error:", err));

    const unsubActivityLogs = onSnapshot(
      query(collection(db, "activity_logs"), orderBy("timestamp", "desc")),
      (snapshot) => {
        setActivityLogs(snapshot.docs.map(d => ({ fireId: d.id, ...d.data() })));
      },
      (err) => console.warn("Firestore activity_logs onSnapshot error:", err)
    );

    const unsubPasscodes = onSnapshot(doc(db, 'daily_tasks_board', 'passcodes'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.reports) setReportsPasscode(data.reports);
        if (data.history) setHistoryPasscode(data.history);
      } else {
        setDoc(doc(db, 'daily_tasks_board', 'passcodes'), {
          reports: '963',
          history: '852'
        }).catch(err => console.error("Failed to init Firestore passcodes:", err));
      }
    }, (err) => console.warn("Firestore passcodes onSnapshot error:", err));

    const unsubIgnoredDups = onSnapshot(doc(db, 'app_settings', 'ignored_duplicates'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (Array.isArray(data.phoneNumbers)) {
          setIgnoredDuplicatePhones(data.phoneNumbers);
        }
      }
    }, (err) => console.warn("Firestore ignored_duplicates onSnapshot error:", err));

    const unsubOrderTypes = onSnapshot(collection(db, "order_types"), (snapshot) => {
      let list: any[] = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      if (list.length === 0) {
        const defaults = [
          { name: "Sabi", createdAt: new Date().toISOString() },
          { name: "Thaaru", createdAt: new Date().toISOString() },
          { name: "Choco Wrapz", createdAt: new Date().toISOString() }
        ];
        defaults.forEach(d => addDoc(collection(db, "order_types"), d).catch(() => {}));
        const initialList = defaults.map((d, i) => ({ fireId: `default-${i + 1}`, name: d.name }));
        setOrderTypes(initialList);
        try {
          localStorage.setItem('sabi_order_types', JSON.stringify(initialList));
        } catch (e) {}
      } else {
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        const seen = new Set<string>();
        const uniqueList: any[] = [];
        list.forEach((item, idx) => {
          const rawName = getOrderTypeName(item) || `Order Type ${idx + 1}`;
          const normalized = rawName.trim().toLowerCase();
          if (!seen.has(normalized)) {
            seen.add(normalized);
            uniqueList.push({
              fireId: item.fireId || `ot-${idx + 1}`,
              name: rawName,
              ...item
            });
          }
        });
        setOrderTypes(uniqueList);
        try {
          localStorage.setItem('sabi_order_types', JSON.stringify(uniqueList));
        } catch (e) {}
      }
    }, (err) => console.warn("Firestore order_types onSnapshot error:", err));

    const unsubLocations = onSnapshot(collection(db, "locations"), (snapshot) => {
      let list: any[] = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      if (list.length === 0) {
        const defaults = [
          { name: "Chennai", createdAt: new Date().toISOString() },
          { name: "Kerala", createdAt: new Date().toISOString() },
          { name: "Andhra", createdAt: new Date().toISOString() },
          { name: "Others", createdAt: new Date().toISOString() }
        ];
        defaults.forEach(d => addDoc(collection(db, "locations"), d).catch(() => {}));
        const initialList = defaults.map((d, i) => ({ fireId: `default-${i + 1}`, name: d.name }));
        setLocations(initialList);
        try {
          localStorage.setItem('sabi_locations', JSON.stringify(initialList));
        } catch (e) {}
      } else {
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        const seen = new Set<string>();
        const uniqueList: any[] = [];
        list.forEach((item, idx) => {
          const rawName = getLocationName(item) || `Location ${idx + 1}`;
          const normalized = rawName.trim().toLowerCase();
          if (!seen.has(normalized)) {
            seen.add(normalized);
            uniqueList.push({
              fireId: item.fireId || `loc-${idx + 1}`,
              name: rawName,
              ...item
            });
          }
        });
        setLocations(uniqueList);
        try {
          localStorage.setItem('sabi_locations', JSON.stringify(uniqueList));
        } catch (e) {}
      }
    }, (err) => console.warn("Firestore locations onSnapshot error:", err));

    const unsubOrderRoles = onSnapshot(collection(db, "order_roles"), (snapshot) => {
      let list: any[] = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      if (list.length === 0) {
        const defaults = [
          { name: "Self", createdAt: new Date().toISOString() },
          { name: "Others", createdAt: new Date().toISOString() }
        ];
        defaults.forEach(d => addDoc(collection(db, "order_roles"), d).catch(() => {}));
        const initialList = defaults.map((d, i) => ({ fireId: `default-${i + 1}`, name: d.name }));
        setOrderRoles(initialList);
        try {
          localStorage.setItem('sabi_order_roles', JSON.stringify(initialList));
        } catch (e) {}
      } else {
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        const seen = new Set<string>();
        const uniqueList: any[] = [];
        list.forEach((item, idx) => {
          const rawName = getOrderRoleName(item) || `Role ${idx + 1}`;
          const normalized = rawName.trim().toLowerCase();
          if (!seen.has(normalized)) {
            seen.add(normalized);
            uniqueList.push({
              fireId: item.fireId || `role-${idx + 1}`,
              name: rawName,
              ...item
            });
          }
        });
        setOrderRoles(uniqueList);
        try {
          localStorage.setItem('sabi_order_roles', JSON.stringify(uniqueList));
        } catch (e) {}
      }
    }, (err) => console.warn("Firestore order_roles onSnapshot error:", err));

    const unsubInventoriesList = onSnapshot(collection(db, "inventories_list"), (snapshot) => {
      let list: any[] = snapshot.docs.map(doc => ({ fireId: doc.id, ...doc.data() }));
      if (list.length === 0) {
        const defaults = [
          { name: "Inventory 1", createdAt: new Date().toISOString() },
          { name: "Inventory 2", createdAt: new Date().toISOString() }
        ];
        defaults.forEach(d => addDoc(collection(db, "inventories_list"), d).catch(() => {}));
        const initialList = defaults.map((d, i) => ({ fireId: `default-${i + 1}`, name: d.name }));
        setInventoriesList(initialList);
        try {
          localStorage.setItem('sabi_inventories_list', JSON.stringify(initialList));
        } catch (e) {}
      } else {
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        const seen = new Set<string>();
        const uniqueList: any[] = [];
        list.forEach((item, idx) => {
          const rawName = getInventoryItemName(item) || `Inventory ${idx + 1}`;
          const normalized = rawName.trim().toLowerCase();
          if (!seen.has(normalized)) {
            seen.add(normalized);
            uniqueList.push({
              fireId: item.fireId || `inv-${idx + 1}`,
              name: rawName,
              ...item
            });
          }
        });
        setInventoriesList(uniqueList);
        try {
          localStorage.setItem('sabi_inventories_list', JSON.stringify(uniqueList));
        } catch (e) {}
      }
    }, (err) => console.warn("Firestore inventories_list onSnapshot error:", err));

    return () => { unsubOrders(); unsubEmployees(); unsubInventory(); unsubTransactions(); unsubProducts(); unsubCategories(); unsubManagedChocs(); unsubTrash(); unsubActivityLogs(); unsubPasscodes(); unsubIgnoredDups(); unsubOrderTypes(); unsubLocations(); unsubOrderRoles(); unsubInventoriesList(); };
  }, []);

  const [isProfitModalOpen, setIsProfitModalOpen] = useState(false);



  const [regData, setRegData] = useState({ name: "", username: "", password: "" });
  const [showApprovalPanel, setShowApprovalPanel] = useState(false);
  const [openActionId, setOpenActionId] = useState<string | number | null>(null);

  // Global listener: Close 3-dot action menu when clicking ANYWHERE outside
  useEffect(() => {
    if (openActionId === null) return;
    const handleGlobalClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.action-menu-popup') && !target.closest('.action-menu-trigger')) {
        setOpenActionId(null);
      }
    };
    document.addEventListener('mousedown', handleGlobalClickOutside);
    document.addEventListener('touchstart', handleGlobalClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleGlobalClickOutside);
      document.removeEventListener('touchstart', handleGlobalClickOutside);
    };
  }, [openActionId]);

  const [activeTab, setActiveTab] = useState<'dashboard1' | 'dashboard2' | 'products' | 'tracking' | 'reports' | 'inventories' | 'daily_tasks' | 'random_picker' | 'attendance'>(
    initialTab || (localStorage.getItem('activeTab') as any) || 'dashboard1'
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [productSearchQuery, setProductSearchQuery] = useState("");
  const debouncedProductSearch = useDebounce(productSearchQuery, 300);

  useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const [isWinnerPickerModalOpen, setIsWinnerPickerModalOpen] = useState(false);
  const [historyDetailOrder, setHistoryDetailOrder] = useState<any>(null);
  const [d1Wallpaper, setD1Wallpaper] = useState(() => localStorage.getItem('sabi_wallpaper_dashboard1') || "");
  const [d2Wallpaper, setD2Wallpaper] = useState(() => localStorage.getItem('sabi_wallpaper_dashboard2') || "");
  const [invWallpaper, setInvWallpaper] = useState(() => localStorage.getItem('sabi_wallpaper_inventories') || "");
  const [reportsWallpaper, setReportsWallpaper] = useState(() => localStorage.getItem('sabi_wallpaper_reports') || "");
  const [dailyTasksWallpaper, setDailyTasksWallpaper] = useState(() => localStorage.getItem('sabi_daily_tasks_wallpaper') || "");
  const [attendanceWallpaper, setAttendanceWallpaper] = useState(() => {
    const activeUser = profile?.username || localStorage.getItem('loggedInName') || "";
    return (activeUser && localStorage.getItem(`sabi_wallpaper_attendance_${activeUser}`)) || localStorage.getItem('sabi_wallpaper_attendance') || "";
  });
  const [trackWallpaper, setTrackWallpaper] = useState(() => localStorage.getItem('sabi_wallpaper_tracking') || "");

  // Sync loggedInName and attendance wallpaper when authenticated profile changes
  // Only use Supabase profile.username as fallback if no loggedInName was set by the employee login flow
  useEffect(() => {
    if (profile?.username) {
      const existingName = localStorage.getItem('loggedInName');
      if (!existingName) {
        setLoggedInName(profile.username);
        localStorage.setItem('loggedInName', profile.username);
      }
      const activeUser = existingName || profile.username;
      const userWp = localStorage.getItem(`sabi_wallpaper_attendance_${activeUser}`) || localStorage.getItem('sabi_wallpaper_attendance') || "";
      setAttendanceWallpaper(userWp);
    }
  }, [profile?.username]);
  const [showWallpaperDropdown, setShowWallpaperDropdown] = useState(false);
  const isWallpaperActive =
    (activeTab === 'dashboard1' && !!d1Wallpaper) ||
    (activeTab === 'dashboard2' && !!d2Wallpaper) ||
    (activeTab === 'inventories' && !!invWallpaper) ||
    (activeTab === 'reports' && !!reportsWallpaper) ||
    (activeTab === 'attendance' && !!attendanceWallpaper) ||
    (activeTab === 'daily_tasks' && !!dailyTasksWallpaper) ||
    (activeTab === 'tracking' && !!trackWallpaper);

  const [boardLists, setBoardLists] = useState<any[]>([]);
  const [readCardIds, setReadCardIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sabi_read_card_ids');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('sabi_read_card_ids', JSON.stringify(readCardIds));
  }, [readCardIds]);

  useEffect(() => {
    const boardDocRef = doc(db, 'daily_tasks_board', 'board_data');
    const unsubscribe = onSnapshot(boardDocRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.lists) {
          setBoardLists(data.lists);
        }
      }
    }, (error) => {
      console.error('Firestore board listener error in Dashboard:', error);
    });
    return () => unsubscribe();
  }, []);

  const notifications = useMemo(() => {
    const printList = boardLists.find(l => l.title.trim().toLowerCase() === 'forward to print');
    if (!printList || !printList.cards) return [];

    return printList.cards.map((card: any) => ({
      id: card.id,
      cardTitle: card.title || card.phoneNumber,
      phoneNumber: card.phoneNumber,
      chocolateCount: card.chocolateCount || '',
      comments: card.comments || '',
      birthdayDate: card.birthdayDate || '',
      timestamp: card.timestamp || new Date().toISOString(),
      read: readCardIds.includes(card.id)
    })).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [boardLists, readCardIds]);

  const markAllNotificationsAsRead = () => {
    const cardIds = notifications.map(n => n.id);
    setReadCardIds(prev => Array.from(new Set([...prev, ...cardIds])));
    toast.success("All notifications marked as read");
  };

  const clearAllNotifications = async () => {
    try {
      const boardDocRef = doc(db, 'daily_tasks_board', 'board_data');
      const updatedLists = boardLists.map(l => ({ ...l, cards: [...l.cards] }));
      const printList = updatedLists.find(l => l.title.trim().toLowerCase() === 'forward to print');
      const completedList = updatedLists.find(l => l.title.trim().toLowerCase() === 'order completed');

      if (printList && printList.cards.length > 0) {
        const cardsToMove = printList.cards.map((c: any) => ({
          ...c,
          status: 'Order Completed'
        }));

        printList.cards = [];

        if (completedList) {
          completedList.cards.push(...cardsToMove);
        } else {
          updatedLists[0].cards.push(...cardsToMove);
        }

        await setDoc(boardDocRef, {
          lists: updatedLists,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        toast.success("All notifications cleared (moved to Order Completed)");
      }
    } catch (err) {
      console.error('Failed to clear notifications:', err);
      toast.error('Failed to clear notifications');
    }
  };

  const handleNotificationClick = (notification: any) => {
    const matchedOrder = orders.find(o => o.phone === notification.phoneNumber || o.name === notification.cardTitle);

    if (matchedOrder) {
      setHistoryDetailOrder(matchedOrder);
    } else {
      const matchedTrash = trashOrders.find(o => o.phone === notification.phoneNumber || o.name === notification.cardTitle);
      if (matchedTrash) {
        setHistoryDetailOrder({ ...matchedTrash, isFromTrash: true });
      } else {
        setHistoryDetailOrder({
          name: notification.cardTitle || 'Unknown Customer',
          phone: notification.phoneNumber || 'N/A',
          chocolate: 'N/A',
          count: '0',
          orderStatus: 'N/A',
          paymentStatus: 'N/A',
          totalOrderPrice: 0,
          isFallback: true
        });
      }
    }

    setReadCardIds(prev => Array.from(new Set([...prev, notification.id])));
  };

  const PRESET_WALLPAPERS = [
    { name: "Cream Soft Gradient", value: "linear-gradient(to right, #fdfbf7, #f5e6d3)" },
    { name: "Sabi Warm Glow", value: "linear-gradient(135deg, #fdf8f5 0%, #faefe8 100%)" },
    { name: "Golden Chocolate Mesh", value: "radial-gradient(circle at 80% 20%, #fdf5e6 0%, #f7ebd3 100%)" },
    { name: "Pastel Lavender Mist", value: "linear-gradient(135deg, #fbf7ff 0%, #f3e6ff 100%)" },
    { name: "Minimal Soft Slate", value: "linear-gradient(to bottom, #f8fafc, #f1f5f9)" }
  ];

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'd1' | 'd2' | 'inventories' | 'tracking' | 'reports') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const toastId = toast.loading("Uploading background to Cloudinary...");
    try {
      const cdnUrl = await uploadToCloudinary(file);
      if (target === 'd1') {
        setD1Wallpaper(cdnUrl);
        localStorage.setItem('sabi_wallpaper_dashboard1', cdnUrl);
        toast.success("Dashboard 1 background updated!", { id: toastId });
      } else if (target === 'd2') {
        setD2Wallpaper(cdnUrl);
        localStorage.setItem('sabi_wallpaper_dashboard2', cdnUrl);
        toast.success("Dashboard 2 background updated!", { id: toastId });
      } else if (target === 'inventories') {
        setInvWallpaper(cdnUrl);
        localStorage.setItem('sabi_wallpaper_inventories', cdnUrl);
        toast.success("Inventories background updated!", { id: toastId });
      } else if (target === 'tracking') {
        setTrackWallpaper(cdnUrl);
        localStorage.setItem('sabi_wallpaper_tracking', cdnUrl);
        toast.success("Orders Tracking background updated!", { id: toastId });
      } else if (target === 'reports') {
        setReportsWallpaper(cdnUrl);
        localStorage.setItem('sabi_wallpaper_reports', cdnUrl);
        toast.success("Reports background updated!", { id: toastId });
      }
    } catch (err: any) {
      console.error("Cloudinary wallpaper upload error:", err);
      toast.error(err?.message || "Failed to upload wallpaper.", { id: toastId });
    }
  };

  const handleClearWallpaper = (target: 'd1' | 'd2' | 'inventories' | 'tracking' | 'reports') => {
    if (target === 'd1') {
      setD1Wallpaper("");
      localStorage.removeItem('sabi_wallpaper_dashboard1');
      toast.success("Dashboard 1 background cleared.");
    } else if (target === 'd2') {
      setD2Wallpaper("");
      localStorage.removeItem('sabi_wallpaper_dashboard2');
      toast.success("Dashboard 2 background cleared.");
    } else if (target === 'inventories') {
      setInvWallpaper("");
      localStorage.removeItem('sabi_wallpaper_inventories');
      toast.success("Inventories background cleared.");
    } else if (target === 'tracking') {
      setTrackWallpaper("");
      localStorage.removeItem('sabi_wallpaper_tracking');
      toast.success("Orders Tracking background cleared.");
    } else if (target === 'reports') {
      setReportsWallpaper("");
      localStorage.removeItem('sabi_wallpaper_reports');
      toast.success("Reports background cleared.");
    }
  };

  useEffect(() => {
    if (role !== 'Employee' || !isLoggedIn || !employeeId) return;

    const sendHeartbeat = async () => {
      try {
        await updateDoc(doc(db, "employees", employeeId), {
          isLive: true,
          lastActive: new Date().toISOString()
        });
      } catch (err) {
        console.error("Error sending heartbeat:", err);
      }
    };

    sendHeartbeat();
    const intervalId = setInterval(sendHeartbeat, 30000);

    return () => {
      clearInterval(intervalId);
      updateDoc(doc(db, "employees", employeeId), {
        isLive: false
      }).catch(err => console.error("Error setting offline on logout:", err));
    };
  }, [role, isLoggedIn, employeeId]);

  useEffect(() => {
    if (role !== 'Employee' || !isLoggedIn || !employeeId) return;

    const unsubSelf = onSnapshot(doc(db, "employees", employeeId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.status === 'Declined') {
          alert("Your access has been revoked by the administrator.");
          handleLogout();
        }
      } else {
        alert("Your account no longer exists.");
        handleLogout();
      }
    });

    return () => unsubSelf();
  }, [role, isLoggedIn, employeeId]);

  const [showSidebarHighlight, setShowSidebarHighlight] = useState(true);

  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const sidebar = document.querySelector('aside');
      const toggleBtn = document.querySelector('[title="Toggle Menu"]');
      if (
        sidebar &&
        !sidebar.contains(e.target as Node) &&
        (!toggleBtn || !toggleBtn.contains(e.target as Node))
      ) {
        setShowSidebarHighlight(false);
      }

      // Close notification dropdown when clicking outside
      const target = e.target as HTMLElement;
      const isNotificationClick = target.closest('.notification-container-ref') || target.closest('[title="Notifications"]');
      if (!isNotificationClick) {
        setShowNotificationDropdown(false);
      }

      // Close Money and Delivery dropdowns when clicking outside
      const isMoneyDropdown = target.closest('.d1-money-dropdown-container');
      if (!isMoneyDropdown) {
        setD1MoneyDropdownOpen(false);
      }
      const isDeliveryDropdown = target.closest('.d1-delivery-dropdown-container');
      if (!isDeliveryDropdown) {
        setD1DeliveryDropdownOpen(false);
      }
    };
    document.addEventListener('click', handleDocumentClick);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, []);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 1024 : true));
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  // --- INDEPENDENT FILTER STATES PER TAB ---
  // Dashboard 1 filters
  const [d1PaymentFilter, setD1PaymentFilter] = useState<'All' | 'Full Paid' | 'Partially Paid' | 'Pending'>('All');
  const [d1DeliveryFilter, setD1DeliveryFilter] = useState<'All' | 'Delivered' | 'In Process'>('All');
  const [d1MoneyDropdownOpen, setD1MoneyDropdownOpen] = useState(false);
  const [d1DeliveryDropdownOpen, setD1DeliveryDropdownOpen] = useState(false);
  const [d1OrderStatusFilter, setD1OrderStatusFilter] = useState<string>('All');
  const [d1TableTypeFilter, setD1TableTypeFilter] = useState<string>('All');
  const [d1DuplicateFilter, setD1DuplicateFilter] = useState<'All' | 'Duplicates Only' | 'Non-Duplicates'>('All');
  const [d1RevenueDateType, setD1RevenueDateType] = useState<string>('Dispatch Date');
  const [d1RevenueMonthKey, setD1RevenueMonthKey] = useState<string>("");
  const [d1RevenueYearKey, setD1RevenueYearKey] = useState<string>("");
  const [d1DateFilter, setD1DateFilter] = useState({ from: "", to: "" });
  const [d1CountFilter, setD1CountFilter] = useState<string>('All');
  const [d1DashboardSearch, setD1DashboardSearch] = useState("");
  const [d1FunctionDates, setD1FunctionDates] = useState<string[]>([]);
  const [d1DeliveryDates, setD1DeliveryDates] = useState<string[]>([]);
  const [d1ChocFilter, setD1ChocFilter] = useState<string>('');
  const [d1LocationFilter, setD1LocationFilter] = useState<string>('All');
  const [d1RoleFilter, setD1RoleFilter] = useState<string>('All');
  const [d1InventoryFilter, setD1InventoryFilter] = useState<string>('All');

  // Dashboard 2 filters
  const [d2PaymentFilter, setD2PaymentFilter] = useState<'All' | 'Full Paid' | 'Partially Paid' | 'Pending'>('All');
  const [d2DeliveryFilter, setD2DeliveryFilter] = useState<'All' | 'Delivered' | 'In Process'>('All');
  const [d2OrderStatusFilter, setD2OrderStatusFilter] = useState<string>('All');
  const [d2TableTypeFilter, setD2TableTypeFilter] = useState<string>('All');
  const [d2DuplicateFilter, setD2DuplicateFilter] = useState<'All' | 'Duplicates Only' | 'Non-Duplicates'>('All');
  const [d2RevenueDateType, setD2RevenueDateType] = useState<string>('Dispatch Date');
  const [d2RevenueMonthKey, setD2RevenueMonthKey] = useState<string>("");
  const [d2RevenueYearKey, setD2RevenueYearKey] = useState<string>("");
  const [d2DateFilter, setD2DateFilter] = useState({ from: "", to: "" });
  const [d2CountFilter, setD2CountFilter] = useState<string>('All');
  const [d2DashboardSearch, setD2DashboardSearch] = useState("");
  const [d2FunctionDates, setD2FunctionDates] = useState<string[]>([]);
  const [d2DeliveryDates, setD2DeliveryDates] = useState<string[]>([]);
  const [d2ChocFilter, setD2ChocFilter] = useState<string>('');
  const [d2LocationFilter, setD2LocationFilter] = useState<string>('All');
  const [d2RoleFilter, setD2RoleFilter] = useState<string>('All');

  // Ignored duplicate contact numbers synced via Firestore database
  const [ignoredDuplicatePhones, setIgnoredDuplicatePhones] = useState<string[]>([]);

  const updateIgnoredDuplicatesInDB = async (newList: string[]) => {
    try {
      await setDoc(doc(db, 'app_settings', 'ignored_duplicates'), {
        phoneNumbers: newList,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error("Failed to sync ignored duplicate phone numbers to database:", err);
      toast.error("Failed to update database");
    }
  };

  // Compute duplicate contact numbers map for Dashboard 1 (chocolates)
  const duplicatePhoneCounts = useMemo(() => {
    const phoneMap: Record<string, { count: number; orders: any[] }> = {};
    const d1Orders = orders.filter(o => o.category !== 'product');

    for (const order of d1Orders) {
      const rawPhone = order.phone;
      const phoneKey = normalizePhone(rawPhone);
      if (!phoneKey || phoneKey.length < 5 || phoneKey === "0000000000") continue;

      if (!phoneMap[phoneKey]) {
        phoneMap[phoneKey] = { count: 0, orders: [] };
      }
      phoneMap[phoneKey].count += 1;
      phoneMap[phoneKey].orders.push(order);
    }

    return phoneMap;
  }, [orders]);

  // Active duplicate phone numbers (excluding ignored ones)
  const activeDuplicatePhonesMap = useMemo(() => {
    const duplicates: Record<string, { count: number; orders: any[]; rawPhone: string }> = {};

    Object.entries(duplicatePhoneCounts).forEach(([phoneKey, data]) => {
      if (data.count > 1 && !ignoredDuplicatePhones.includes(phoneKey)) {
        duplicates[phoneKey] = {
          count: data.count,
          orders: data.orders,
          rawPhone: data.orders[0]?.phone || phoneKey
        };
      }
    });

    return duplicates;
  }, [duplicatePhoneCounts, ignoredDuplicatePhones]);

  const handleIgnoreDuplicatePhone = (phoneKey: string) => {
    if (!ignoredDuplicatePhones.includes(phoneKey)) {
      const newList = [...ignoredDuplicatePhones, phoneKey];
      setIgnoredDuplicatePhones(newList);
      updateIgnoredDuplicatesInDB(newList);
      toast.success(`Ignored duplicate contact number (${formatPhoneNumber(phoneKey)})`);
    }
  };

  const handleToggleIgnoreDuplicatePhone = (phoneKey: string) => {
    let newList: string[];
    if (ignoredDuplicatePhones.includes(phoneKey)) {
      newList = ignoredDuplicatePhones.filter(p => p !== phoneKey);
      toast.info(`Restored duplicate warning for ${formatPhoneNumber(phoneKey)}`);
    } else {
      newList = [...ignoredDuplicatePhones, phoneKey];
      toast.success(`Ignored duplicate contact number (${formatPhoneNumber(phoneKey)})`);
    }
    setIgnoredDuplicatePhones(newList);
    updateIgnoredDuplicatesInDB(newList);
  };

  const handleIgnoreAllDuplicates = () => {
    const activeKeys = Object.keys(activeDuplicatePhonesMap);
    if (activeKeys.length === 0) return;
    const newList = Array.from(new Set([...ignoredDuplicatePhones, ...activeKeys]));
    setIgnoredDuplicatePhones(newList);
    updateIgnoredDuplicatesInDB(newList);
    toast.success(`Ignored ${activeKeys.length} duplicate contact number(s)`);
  };

  const handleResetIgnoredDuplicates = () => {
    setIgnoredDuplicatePhones([]);
    updateIgnoredDuplicatesInDB([]);
    toast.info("Reset all ignored duplicate contact numbers");
  };

  // Tracking filters
  const [trkSearch, setTrkSearch] = useState("");
  const debouncedTrkSearch = useDebounce(trkSearch, 300);
  const [trkPaymentFilter, setTrkPaymentFilter] = useState<'All' | 'Full Paid' | 'Partially Paid' | 'Pending'>('All');
  const [trkDeliveryFilter, setTrkDeliveryFilter] = useState<'All' | 'Delivered' | 'In Process'>('All');
  const [trkOrderStatusFilter, setTrkOrderStatusFilter] = useState<string>('All');

  // Reports filters
  const [reportOrderTypeFilter, setReportOrderTypeFilter] = useState<string>("All");

  // Computed active filters based on current tab
  const paymentFilter = activeTab === 'dashboard2' ? d2PaymentFilter : d1PaymentFilter;
  const setPaymentFilter = activeTab === 'dashboard2' ? setD2PaymentFilter : setD1PaymentFilter;
  const deliveryFilter = activeTab === 'dashboard2' ? d2DeliveryFilter : d1DeliveryFilter;
  const setDeliveryFilter = activeTab === 'dashboard2' ? setD2DeliveryFilter : setD1DeliveryFilter;
  const orderStatusFilter = activeTab === 'dashboard2' ? d2OrderStatusFilter : d1OrderStatusFilter;
  const setOrderStatusFilter = activeTab === 'dashboard2' ? setD2OrderStatusFilter : setD1OrderStatusFilter;
  const tableTypeFilter = activeTab === 'dashboard2' ? d2TableTypeFilter : d1TableTypeFilter;
  const setTableTypeFilter = activeTab === 'dashboard2' ? setD2TableTypeFilter : setD1TableTypeFilter;
  const duplicateFilter = activeTab === 'dashboard2' ? d2DuplicateFilter : d1DuplicateFilter;
  const setDuplicateFilter = activeTab === 'dashboard2' ? setD2DuplicateFilter : setD1DuplicateFilter;
  const revenueDateType = activeTab === 'dashboard2' ? d2RevenueDateType : d1RevenueDateType;
  const setRevenueDateType = activeTab === 'dashboard2' ? setD2RevenueDateType : setD1RevenueDateType;
  const revenueMonthKey = activeTab === 'dashboard2' ? d2RevenueMonthKey : d1RevenueMonthKey;
  const setRevenueMonthKey = activeTab === 'dashboard2' ? setD2RevenueMonthKey : setD1RevenueMonthKey;
  const revenueYearKey = activeTab === 'dashboard2' ? d2RevenueYearKey : d1RevenueYearKey;
  const setRevenueYearKey = activeTab === 'dashboard2' ? setD2RevenueYearKey : setD1RevenueYearKey;
  const dateFilter = activeTab === 'dashboard2' ? d2DateFilter : d1DateFilter;
  const setDateFilter = activeTab === 'dashboard2' ? setD2DateFilter : setD1DateFilter;

  // Popover state for Pareto Analyses card Month and Year pickers
  const [paretoMonthPickerOpen, setParetoMonthPickerOpen] = useState(false);
  const [paretoYearPickerOpen, setParetoYearPickerOpen] = useState(false);
  const [paretoMonthPickerYear, setParetoMonthPickerYear] = useState<number>(new Date().getFullYear());
  const paretoMonthPickerRef = useRef<HTMLDivElement>(null);
  const paretoYearPickerRef = useRef<HTMLDivElement>(null);

  // Helper to compute date range when month and/or year are selected
  const computeRevenueDateRange = (monthVal: string, yearVal: string) => {
    const cleanMonth = monthVal.includes('-') ? monthVal.split('-')[1] : monthVal;
    const cleanYear = yearVal || (monthVal.includes('-') ? monthVal.split('-')[0] : '');

    // Case 1: Both Month and Year are present
    if (cleanMonth && cleanYear) {
      const y = parseInt(cleanYear, 10);
      const m = parseInt(cleanMonth, 10);
      if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
        const startDate = new Date(y, m - 1, 1);
        const endDate = new Date(y, m, 0);
        return {
          from: format(startDate, "yyyy-MM-dd"),
          to: format(endDate, "yyyy-MM-dd"),
          year: String(y),
          month: cleanMonth.padStart(2, '0')
        };
      }
    }

    // Case 2: Only Year is present
    if (cleanYear) {
      const y = parseInt(cleanYear, 10);
      if (!isNaN(y)) {
        return {
          from: `${cleanYear}-01-01`,
          to: `${cleanYear}-12-31`,
          year: cleanYear,
          month: ""
        };
      }
    }

    // Case 3: Neither
    return { from: "", to: "", year: "", month: "" };
  };

  const handleRevenueMonthChange = (monthVal: string, yearOverride?: number | string) => {
    // If clearing month:
    if (!monthVal) {
      setRevenueMonthKey("");
      if (revenueYearKey) {
        // Keep year filter active across whole year
        setDateFilter({ from: `${revenueYearKey}-01-01`, to: `${revenueYearKey}-12-31` });
      } else {
        setDateFilter({ from: "", to: "" });
      }
      return;
    }

    const cleanMonth = monthVal.includes('-') ? monthVal.split('-')[1] : monthVal;
    const targetYear = String(
      yearOverride ||
      (monthVal.includes('-') ? monthVal.split('-')[0] : '') ||
      revenueYearKey ||
      paretoMonthPickerYear ||
      new Date().getFullYear()
    );

    // If clicking the already selected month in the same year, toggle off (clear month)
    if (cleanMonth === revenueMonthKey && targetYear === revenueYearKey) {
      setRevenueMonthKey("");
      setDateFilter({ from: `${targetYear}-01-01`, to: `${targetYear}-12-31` });
      return;
    }

    const range = computeRevenueDateRange(cleanMonth, targetYear);
    setRevenueMonthKey(cleanMonth);
    setRevenueYearKey(targetYear);
    setDateFilter({ from: range.from, to: range.to });
    setParetoMonthPickerYear(parseInt(targetYear, 10));
  };

  const handleRevenueYearChange = (yearVal: string) => {
    if (!yearVal) {
      // Clear year -> clears both year and month
      setRevenueYearKey("");
      setRevenueMonthKey("");
      setDateFilter({ from: "", to: "" });
      return;
    }

    // If toggling off active year when no month is selected
    if (yearVal === revenueYearKey && !revenueMonthKey) {
      setRevenueYearKey("");
      setDateFilter({ from: "", to: "" });
      return;
    }

    setRevenueYearKey(yearVal);
    setParetoMonthPickerYear(parseInt(yearVal, 10));

    // If a month was already selected, update date range to that month in the NEW year!
    if (revenueMonthKey) {
      const range = computeRevenueDateRange(revenueMonthKey, yearVal);
      setDateFilter({ from: range.from, to: range.to });
    } else {
      setDateFilter({ from: `${yearVal}-01-01`, to: `${yearVal}-12-31` });
    }
  };

  const availableRevenueYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const yearSet = new Set<string>();
    yearSet.add(String(currentYear));
    yearSet.add(String(currentYear - 1));
    yearSet.add(String(currentYear + 1));
    orders.forEach(o => {
      const dStr = parseDateToYYYYMMDD(getOrderRawDispatchDate(o));
      if (dStr && dStr.length >= 4) {
        const y = dStr.substring(0, 4);
        if (/^\d{4}$/.test(y)) yearSet.add(y);
      }
    });
    return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
  }, [orders]);

  const formattedRevenueMonthLabel = useMemo(() => {
    if (!revenueMonthKey) return "Month";
    const mStr = revenueMonthKey.includes('-') ? revenueMonthKey.split('-')[1] : revenueMonthKey;
    const monthItem = PARETO_MONTHS_LIST.find(m => m.value === mStr);
    return monthItem ? monthItem.label : mStr;
  }, [revenueMonthKey]);

  useEffect(() => {
    const currentTabYear = activeTab === 'dashboard2' ? d2RevenueYearKey : d1RevenueYearKey;
    if (currentTabYear && /^\d{4}$/.test(currentTabYear)) {
      setParetoMonthPickerYear(parseInt(currentTabYear, 10));
    }
  }, [activeTab, d1RevenueYearKey, d2RevenueYearKey]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (paretoMonthPickerRef.current && !paretoMonthPickerRef.current.contains(e.target as Node)) {
        setParetoMonthPickerOpen(false);
      }
      if (paretoYearPickerRef.current && !paretoYearPickerRef.current.contains(e.target as Node)) {
        setParetoYearPickerOpen(false);
      }
    };
    if (paretoMonthPickerOpen || paretoYearPickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [paretoMonthPickerOpen, paretoYearPickerOpen]);
  const countFilter = activeTab === 'dashboard2' ? d2CountFilter : d1CountFilter;
  const setCountFilter = activeTab === 'dashboard2' ? setD2CountFilter : setD1CountFilter;
  const dashboardSearch = activeTab === 'dashboard2' ? d2DashboardSearch : d1DashboardSearch;
  const setDashboardSearch = activeTab === 'dashboard2' ? setD2DashboardSearch : setD1DashboardSearch;
  const debouncedDashboardSearch = useDebounce(dashboardSearch, 300);
  const functionDates = activeTab === 'dashboard2' ? d2FunctionDates : d1FunctionDates;
  const setFunctionDates = activeTab === 'dashboard2' ? setD2FunctionDates : setD1FunctionDates;
  const deliveryDates = activeTab === 'dashboard2' ? d2DeliveryDates : d1DeliveryDates;
  const setDeliveryDates = activeTab === 'dashboard2' ? setD2DeliveryDates : setD1DeliveryDates;
  const chocFilter = activeTab === 'dashboard2'
    ? d2ChocFilter
    : (d1SelectedChocolateBoxFilter !== 'All Chocolates' && d1SelectedChocolateBoxFilter ? d1SelectedChocolateBoxFilter : d1ChocFilter);
  const setChocFilter = (val: string) => {
    if (activeTab === 'dashboard2') {
      setD2ChocFilter(val);
    } else {
      setD1ChocFilter(val);
      setD1SelectedChocolateBoxFilter(val && val !== 'All Chocolates' ? val : 'All Chocolates');
    }
  };
  const locationFilter = activeTab === 'dashboard2' ? d2LocationFilter : d1LocationFilter;
  const setLocationFilter = activeTab === 'dashboard2' ? setD2LocationFilter : setD1LocationFilter;
  const roleFilter = activeTab === 'dashboard2' ? d2RoleFilter : d1RoleFilter;
  const setRoleFilter = activeTab === 'dashboard2' ? setD2RoleFilter : setD1RoleFilter;

  const isAnyFilterActive = useMemo(() => {
    return (
      paymentFilter !== 'All' ||
      deliveryFilter !== 'All' ||
      orderStatusFilter !== 'All' ||
      tableTypeFilter !== 'All' ||
      duplicateFilter !== 'All' ||
      Boolean(dateFilter.from || dateFilter.to) ||
      countFilter !== 'All' ||
      chocFilter !== '' ||
      (activeTab !== 'dashboard2' && d1SelectedChocolateBoxFilter !== 'All Chocolates') ||
      locationFilter !== 'All' ||
      (activeTab === 'dashboard2' ? roleFilter !== 'All' : d1InventoryFilter !== 'All') ||
      deliveryDates.length > 0 ||
      functionDates.length > 0 ||
      Boolean(dashboardSearch) ||
      Boolean(revenueMonthKey) ||
      Boolean(revenueYearKey) ||
      Boolean(productSearchQuery) ||
      productCategoryFilter !== 'all' ||
      productSortFilter !== 'default' ||
      productTypeFilter !== 'all'
    );
  }, [
    paymentFilter,
    deliveryFilter,
    orderStatusFilter,
    tableTypeFilter,
    duplicateFilter,
    dateFilter,
    countFilter,
    chocFilter,
    d1SelectedChocolateBoxFilter,
    locationFilter,
    roleFilter,
    d1InventoryFilter,
    deliveryDates,
    functionDates,
    dashboardSearch,
    revenueMonthKey,
    revenueYearKey,
    productSearchQuery,
    productCategoryFilter,
    productSortFilter,
    productTypeFilter,
    activeTab,
  ]);

  const handleClearAllFilters = () => {
    setD1PaymentFilter('All');
    setD2PaymentFilter('All');
    setD1DeliveryFilter('All');
    setD2DeliveryFilter('All');
    setD1OrderStatusFilter('All');
    setD2OrderStatusFilter('All');
    setD1TableTypeFilter('All');
    setD2TableTypeFilter('All');
    setD1DuplicateFilter('All');
    setD2DuplicateFilter('All');
    setD1DateFilter({ from: '', to: '' });
    setD2DateFilter({ from: '', to: '' });
    setD1CountFilter('All');
    setD2CountFilter('All');
    setD1ChocFilter('');
    setD2ChocFilter('');
    setD1SelectedChocolateBoxFilter('All Chocolates');
    setD1LocationFilter('All');
    setD2LocationFilter('All');
    setD1RoleFilter('All');
    setD2RoleFilter('All');
    setD1InventoryFilter('All');
    setD1DeliveryDates([]);
    setD2DeliveryDates([]);
    setD1FunctionDates([]);
    setD2FunctionDates([]);
    setD1DashboardSearch('');
    setD2DashboardSearch('');

    // 🟢 REVENUE MONTH & YEAR FILTER RESET (Requirement 20!)
    setD1RevenueMonthKey('');
    setD2RevenueMonthKey('');
    setD1RevenueYearKey('');
    setD2RevenueYearKey('');

    // 🟢 PRODUCTS MANAGEMENT FILTERS RESET (Requirement 20!)
    setProductSearchQuery('');
    setProductCategoryFilter('all');
    setProductSortFilter('default');
    setProductTypeFilter('all');

    toast.success('All active filters reset to default');
  };

  const selectedMonthItems = useMemo(() => {
    const curTableTypeFilter = activeTab === 'dashboard2' ? d2TableTypeFilter : d1TableTypeFilter;
    const curRoleFilter = activeTab === 'dashboard2' ? d2RoleFilter : d1RoleFilter;

    return orders.reduce((sum, order) => {
      if (order.status === "Cancelled") return sum;

      const isProduct = order.category === 'product';
      const categoryMatch = activeTab === 'dashboard2' ? isProduct : !isProduct;
      if (!categoryMatch) return sum;

      const orderTypeVal = String(order.orderType || getOrderTypeName(orderTypes[0]) || "Thaaru").trim();

      // 🎯 TARGET SPECIFIC RESTRICTION:
      // If user/target filter has assigned order types (e.g. only "Choc Wraps" for Kavilaya),
      // ONLY orders matching those assigned order types are displayed under targets!
      if (targetAssignedTypes.length > 0) {
        const matchesAssigned = isOrderMatchingAllowedTypes(orderTypeVal, targetAssignedTypes);
        if (!matchesAssigned) return sum;
      }

      // Check active tab order type filter if set
      if (curTableTypeFilter !== 'All') {
        const matchesTableFilter = isOrderTypeMatch(orderTypeVal, curTableTypeFilter);
        if (!matchesTableFilter) return sum;
      }

      const roleMatch = activeTab === 'dashboard2'
        ? (curRoleFilter === 'All' || String(order.role || '').trim().toLowerCase() === String(curRoleFilter).trim().toLowerCase())
        : true;
      if (!roleMatch) return sum;

      const invMatch = activeTab === 'dashboard1'
        ? (d1InventoryFilter === 'All' || (order.inventory || 'Inventory 1').toLowerCase() === d1InventoryFilter.toLowerCase())
        : true;
      if (!invMatch) return sum;

      const targetDateStr = parseDateToYYYYMMDD(getOrderRawDispatchDate(order));
      if (!targetDateStr) return sum;
      if (targetDateStr.startsWith(targetMonthKey)) {
        const counts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);
        return sum + counts.reduce((s, val) => s + val, 0);
      }
      return sum;
    }, 0);
  }, [orders, targetMonthKey, activeTab, d1TableTypeFilter, d2TableTypeFilter, d1RoleFilter, d2RoleFilter, d1InventoryFilter, targetAssignedTypes, orderTypes]);

  const targetPercentage = effectiveMonthlyTarget > 0 ? Math.min(100, Math.round((selectedMonthItems / effectiveMonthlyTarget) * 100)) : 0;
  const currentMonthKey = format(new Date(), "yyyy-MM");
  const isMonthPast = targetMonthKey < currentMonthKey;
  const isMonthCurrent = targetMonthKey === currentMonthKey;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const isMonthEnd = isMonthPast || (isMonthCurrent && now.getDate() >= daysInMonth);
  const isTargetCompleted = selectedMonthItems >= effectiveMonthlyTarget && effectiveMonthlyTarget > 0;
  const isTargetFailed = isMonthEnd && selectedMonthItems < effectiveMonthlyTarget;

  // Wrapper helpers for cost analytics states depending on Reports vs Inventories settings
  const isInvAdmin = (activeTab as any) === 'inventories_admin_panel';
  const currentAdminDateType = isInvAdmin ? invAdminDateType : adminDateType;
  const currentAdminDateRange = isInvAdmin ? invAdminDateRange : adminDateRange;
  const currentAdminReportDash = isInvAdmin ? invAdminReportDash : adminReportDash;
  const currentAdminReportMenuOpen = isInvAdmin ? invAdminReportMenuOpen : adminReportMenuOpen;

  const handleSetAdminDateType = (val: string) => {
    if (isInvAdmin) setInvAdminDateType(val);
    else setAdminDateType(val);
  };
  const handleSetAdminDateRange = (val: { from: string; to: string }) => {
    if (isInvAdmin) setInvAdminDateRange(val);
    else setAdminDateRange(val);
  };
  const handleSetAdminReportDash = (val: 'None' | 'Dashboard 1' | 'Dashboard 2' | 'All') => {
    if (isInvAdmin) setInvAdminReportDash(val);
    else setAdminReportDash(val);
  };
  const handleSetAdminReportMenuOpen = (val: boolean) => {
    if (isInvAdmin) setInvAdminReportMenuOpen(val);
    else setAdminReportMenuOpen(val);
  };

  const [reportDateRange, setReportDateRange] = useState({ start: "", end: "" });
  const [reportDashboardFilter, setReportDashboardFilter] = useState("All");
  const [reportInventoryFilter, setReportInventoryFilter] = useState("All");
  const [reportFromMonth, setReportFromMonth] = useState("");
  const [reportToMonth, setReportToMonth] = useState("");
  const [reportYearFilter, setReportYearFilter] = useState("All");
  const [reportMonthFilter, setReportMonthFilter] = useState("All");
  const [reportRoleFilter, setReportRoleFilter] = useState("All");

  const reportsAvailableInventories = useMemo(() => {
    const set = new Set<string>();
    set.add('Inventory 1');
    set.add('Inventory 2');
    if (Array.isArray(inventoriesList) && inventoriesList.length > 0) {
      inventoriesList.forEach((item: any, idx: number) => {
        const name = getInventoryItemName(item);
        if (name) set.add(name);
      });
    }
    orders.forEach(o => {
      if (o.inventory && typeof o.inventory === 'string' && o.inventory.trim()) {
        set.add(o.inventory.trim());
      }
    });
    return Array.from(set);
  }, [inventoriesList, orders]);

  const reportAvailableYears = useMemo(() => {
    const set = new Set<string>();
    const curY = new Date().getFullYear();
    set.add(String(curY));
    set.add(String(curY - 1));
    set.add(String(curY + 1));
    set.add('2027');
    orders.forEach(o => {
      const dt = parseDateToYYYYMMDD(getOrderRawDispatchDate(o));
      if (dt) {
        const y = dt.split('-')[0];
        if (y && y.length === 4) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [orders]);

  const handleReportYearMonthChange = (newYear: string, newMonth: string) => {
    setReportYearFilter(newYear);
    setReportMonthFilter(newMonth);

    if (newYear === "All" && newMonth === "All") {
      setReportDateRange({ start: "", end: "" });
      return;
    }

    const y = newYear !== "All" ? newYear : String(new Date().getFullYear());
    if (newMonth === "All") {
      setReportDateRange({
        start: `${y}-01-01`,
        end: `${y}-12-31`
      });
    } else {
      const yearInt = parseInt(y, 10);
      const monthInt = parseInt(newMonth, 10);
      const lastDay = new Date(yearInt, monthInt, 0).getDate();
      setReportDateRange({
        start: `${y}-${newMonth}-01`,
        end: `${y}-${newMonth}-${String(lastDay).padStart(2, '0')}`
      });
    }
  };

  // Sequential serial number map: oldest order = SR001, next = SR002, etc.
  const orderSerialMap = useMemo(() => {
    const sorted = [...orders].sort((a, b) => a.id - b.id);
    const map: Record<number, number> = {};
    sorted.forEach((order, index) => { map[order.id] = index + 1; });
    return map;
  }, [orders]);
  const getSerial = (id: number) => `SR${String(orderSerialMap[id] || id).padStart(3, '0')}`;
  const managedChocPricesMap = useMemo(() => {
    const map: Record<string, { retail: number; wholesale: number }> = {};
    managedChocolates.forEach(c => map[c.name.toLowerCase()] = { retail: Number(c.retailPrice || c.price || 0), wholesale: Number(c.wholesalePrice || c.price || 0) });
    return map;
  }, [managedChocolates]);

  const managedChocCostsMap = useMemo(() => {
    const map: Record<string, number> = {};
    managedChocolates.forEach(c => {
      map[c.name.toLowerCase()] = Number(c.stickerPrice !== undefined ? c.stickerPrice : (c.costPrice !== undefined ? c.costPrice : 0));
    });
    return map;
  }, [managedChocolates]);

  const managedChocStickersMap = useMemo(() => {
    const map: Record<string, number> = {};
    managedChocolates.forEach(c => map[c.name.toLowerCase()] = Number(c.stickerPrice !== undefined ? c.stickerPrice : (c.costPrice !== undefined ? c.costPrice : 1.5)));
    return map;
  }, [managedChocolates]);

  const dynamicInventory = useMemo(() => {
    return managedChocolates.map(c => c.name);
  }, [managedChocolates]);

  const uniqueChocolates = useMemo(() => {
    const allChocs = new Set<string>(dynamicInventory);
    orders.forEach(o => {
      if (o.chocolate) { String(o.chocolate).split(',').forEach(c => allChocs.add(c.trim())); }
    });
    return Array.from(allChocs).filter(Boolean);
  }, [orders, dynamicInventory]);

  const customPricesMap = useMemo(() => {
    const map: Record<string, number> = {};
    customProducts.forEach(p => {
      if (p.name) {
        const val = Number(p.price !== undefined && p.price !== null ? p.price : p.sellingPrice) || 0;
        map[p.name.toLowerCase().trim()] = val;
      }
    });
    return map;
  }, [customProducts]);

  const orderedProducts = useMemo(() => {
    return [...customProducts].sort((a: any, b: any) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tA - tB;
    });
  }, [customProducts]);

  // 🟢 DEFAULT PRODUCT CATEGORIES (Persistent SaaS Catalog)
  const DEFAULT_PRODUCT_CATEGORIES = useMemo<any[]>(() => [], []);

  // Merged Categories: Default + Firestore dynamically added categories
  const productCategories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; description?: string }>();
    DEFAULT_PRODUCT_CATEGORIES.forEach(c => map.set(c.name.toLowerCase(), c));
    firestoreCategories.forEach(c => {
      if (c.name && typeof c.name === 'string') {
        map.set(c.name.toLowerCase(), {
          id: c.id || c.fireId,
          name: c.name,
          description: c.description || ''
        });
      }
    });
    return Array.from(map.values());
  }, [DEFAULT_PRODUCT_CATEGORIES, firestoreCategories]);

  // Real Sold Count Map from Orders Collection (Requirement 18: actual sales data, never hardcoded)
  const productSoldCountMap = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((order: any) => {
      if (order.status === 'Cancelled') return;

      // 1. If order contains multi-product array
      if (order.products && Array.isArray(order.products)) {
        order.products.forEach((p: any) => {
          const pName = (p.productName || p.name || '').trim().toLowerCase();
          if (pName) {
            counts[pName] = (counts[pName] || 0) + (Number(p.count || p.quantity) || 1);
          }
        });
      }

      // 2. Order main item (single or comma-separated list of items)
      const mainName = String(order.productName || order.chocolate || '').trim();
      if (mainName) {
        const parts = mainName.split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean);
        const orderQty = Number(order.count) || 1;
        parts.forEach((part: string) => {
          counts[part] = (counts[part] || 0) + orderQty;
        });
      }
    });
    return counts;
  }, [orders]);

  // All Single Products (for combo set product picker references)
  const allSingleProducts = useMemo(() => {
    return customProducts.filter(p => (p.productType || "Single product") === "Single product");
  }, [customProducts]);

  const singleProductsCount = useMemo(() => {
    return allSingleProducts.length;
  }, [allSingleProducts]);

  const comboSetsCount = useMemo(() => {
    return customProducts.filter(p => p.productType === "Combo set").length;
  }, [customProducts]);

  // Dynamically Filtered and Sorted Products List
  const filteredProducts = useMemo(() => {
    let result = [...customProducts];

    // 1. Type Filter
    if (productTypeFilter !== 'all') {
      result = result.filter(p => (p.productType || "Single product") === productTypeFilter);
    }

    // 2. Category Filter (Requirement 4)
    if (productCategoryFilter !== 'all') {
      result = result.filter(p => (p.category || '').toLowerCase() === productCategoryFilter.toLowerCase());
    }

    // 3. Search Filter across: Product Name, Combo Name, Category, Subcategory, SKU, Brand, Description (Requirement 2 & 3)
    if (debouncedProductSearch.trim()) {
      const q = debouncedProductSearch.toLowerCase().trim();
      result = result.filter(p => {
        const nameMatch = (p.name || '').toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        const subCatMatch = (p.subcategory || '').toLowerCase().includes(q);
        const skuMatch = (p.sku || '').toLowerCase().includes(q);
        const brandMatch = (p.brand || '').toLowerCase().includes(q);
        const descMatch = (p.description || '').toLowerCase().includes(q);
        const comboMatch = p.comboProducts && Array.isArray(p.comboProducts) && p.comboProducts.some((ci: any) => (ci.name || '').toLowerCase().includes(q));
        return nameMatch || catMatch || subCatMatch || skuMatch || brandMatch || descMatch || comboMatch;
      });
    }

    // 4. Sort Dropdown (Requirement 5: A -> Z, Z -> A; for Combo Sets based on Combo Set Name)
    if (productSortFilter === 'az') {
      result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else if (productSortFilter === 'za') {
      result.sort((a, b) => (b.name || '').localeCompare(a.name || ''));
    } else {
      // Default: manual orderIndex if available, fallback to createdAt
      result.sort((a, b) => {
        const orderA = typeof a.orderIndex === 'number' ? a.orderIndex : Infinity;
        const orderB = typeof b.orderIndex === 'number' ? b.orderIndex : Infinity;
        if (orderA !== orderB) return orderA - orderB;
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tA - tB;
      });
    }

    return result;
  }, [customProducts, productTypeFilter, productCategoryFilter, debouncedProductSearch, productSortFilter]);

  // Dynamic result count display (Requirement 19)
  const productCountDisplay = useMemo(() => {
    const total = customProducts.length;
    const count = filteredProducts.length;
    const hasSearch = Boolean(debouncedProductSearch.trim());
    const hasCategory = productCategoryFilter !== 'all';
    const hasType = productTypeFilter !== 'all';

    if (hasSearch && hasCategory) {
      return `Showing ${count} matching in ${productCategoryFilter}`;
    }
    if (hasSearch) {
      return `Showing ${count} matching ${count === 1 ? 'product' : 'products'}`;
    }
    if (hasCategory) {
      return `Showing ${count} ${productCategoryFilter}`;
    }
    if (hasType) {
      return `Showing ${count} ${productTypeFilter === 'Combo set' ? 'Combo Sets' : 'Single Products'}`;
    }
    return `Showing ${count} of ${total} ${total === 1 ? 'product' : 'products'}`;
  }, [customProducts.length, filteredProducts.length, debouncedProductSearch, productCategoryFilter, productTypeFilter]);

  const monthWiseReportData = useMemo(() => {
    const monthsMap: Record<string, { monthKey: string; monthName: string; totalRevenue: number; totalCost: number; netProfit: number }> = {};

    orders.forEach(order => {
      if (order.status === 'Cancelled') return;
      if (reportInventoryFilter && reportInventoryFilter !== 'All' && (order.inventory || 'Inventory 1').toLowerCase() !== reportInventoryFilter.toLowerCase()) return;
      const targetDateStr = parseDateToYYYYMMDD(getOrderRawDispatchDate(order));
      if (!targetDateStr) return;

      const dateObj = new Date(targetDateStr);
      if (isNaN(dateObj.getTime())) return;

      const mKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
      const mName = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

      if (!monthsMap[mKey]) {
        monthsMap[mKey] = { monthKey: mKey, monthName: mName, totalRevenue: 0, totalCost: 0, netProfit: 0 };
      }

      const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree || order.isChennai, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
      const costInfo = calculateOrderFinalCost(order, managedChocPricesMap, managedChocStickersMap, customPricesMap);

      monthsMap[mKey].totalRevenue += priceInfo.fullRevenue;
      monthsMap[mKey].totalCost += costInfo.finalCost;
      monthsMap[mKey].netProfit = monthsMap[mKey].totalRevenue - monthsMap[mKey].totalCost;
    });

    let sorted = Object.values(monthsMap).sort((a, b) => a.monthKey.localeCompare(b.monthKey));

    if (reportFromMonth) {
      sorted = sorted.filter(m => m.monthKey >= reportFromMonth);
    }
    if (reportToMonth) {
      sorted = sorted.filter(m => m.monthKey <= reportToMonth);
    }

    return sorted;
  }, [orders, customPricesMap, managedChocPricesMap, managedChocStickersMap, reportFromMonth, reportToMonth, reportInventoryFilter]);

  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState(false);
  const [adminCreds, setAdminCreds] = useState({ username: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const [isReportsAuthModalOpen, setIsReportsAuthModalOpen] = useState(false);
  const [reportsPassword, setReportsPassword] = useState("");
  const [reportsAuthError, setReportsAuthError] = useState("");

  const [reportsPasscode, setReportsPasscode] = useState('963');
  const [historyPasscode, setHistoryPasscode] = useState('852');
  const [isHistoryAuthModalOpen, setIsHistoryAuthModalOpen] = useState(false);
  const [historyPassword, setHistoryPassword] = useState("");
  const [historyAuthError, setHistoryAuthError] = useState("");
  const [isPasscodeSettingsOpen, setIsPasscodeSettingsOpen] = useState(false);
  const [tempReportsPasscode, setTempReportsPasscode] = useState('963');
  const [tempHistoryPasscode, setTempHistoryPasscode] = useState('852');

  const [isParetoModalOpen, setIsParetoModalOpen] = useState(false);
  const [isParetoAuthModalOpen, setIsParetoAuthModalOpen] = useState(false);
  const [paretoAuthPassword, setParetoAuthPassword] = useState("");
  const [paretoAuthError, setParetoAuthError] = useState("");

  const handleParetoAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paretoAuthPassword === reportsPasscode || paretoAuthPassword === "561997" || paretoAuthPassword === "8520") {
      setIsParetoAuthModalOpen(false);
      setParetoAuthPassword("");
      setParetoAuthError("");
      setIsParetoModalOpen(true);
    } else {
      setParetoAuthError("Wrong Password! Access Denied.");
    }
  };

  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [invForm, setInvForm] = useState({
    date: "",
    chocolate: "",
    boxCount: "",
    itemsPerBox: "",
    inventory: "Inventory 1",
    address: ""
  });
  const [editInvId, setEditInvId] = useState<string | null>(null);
  const [viewingInvLog, setViewingInvLog] = useState<any>(null);
  const [receiptChocolateFilter, setReceiptChocolateFilter] = useState("All");

  const [salesTrackerChoc, setSalesTrackerChoc] = useState("All");
  const [salesTrackerFrom, setSalesTrackerFrom] = useState("");
  const [salesTrackerTo, setSalesTrackerTo] = useState("");

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminCreds.password === "4567") {
      setIsAuthenticated(true);
      setIsAdminAuthModalOpen(false);
      setAuthError("");
      setAdminCreds({ username: "", password: "" });
      setActiveTab('admin_panel' as any);
    } else if (adminCreds.password === "8520") {
      setIsAdminAuthModalOpen(false);
      setAuthError("");
      setAdminCreds({ username: "", password: "" });
      setIsAnalyticsModalOpen(true);
    } else {
      setAuthError("Invalid Password!");
    }
  };

  const handleReportsAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reportsPassword === reportsPasscode || reportsPassword === "561997" || reportsPassword === "8520") {
      setActiveTab('reports');
      setShowSidebarHighlight(true);
      setIsReportsAuthModalOpen(false);
      setReportsPassword("");
      setReportsAuthError("");
    } else {
      setReportsAuthError("Wrong Password! Access Denied.");
    }
  };

  const handleHistoryAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (historyPassword === historyPasscode || historyPassword === "8520") {
      setIsHistoryOpen(true);
      setIsHistoryAuthModalOpen(false);
      setHistoryPassword("");
      setHistoryAuthError("");
    } else {
      setHistoryAuthError("Wrong Password! Access Denied.");
    }
  };


  const [selectedOrders, setSelectedOrders] = useState<number[]>([]);
  const [showCheckboxes, setShowCheckboxes] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [trashOrders, setTrashOrders] = useState<any[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [historyTab, setHistoryTab] = useState<'users' | 'activity'>('users');
  const [historyModuleFilter, setHistoryModuleFilter] = useState('All');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isExportPreviewOpen, setIsExportPreviewOpen] = useState(false);
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
  const [isShippingOpen, setIsShippingOpen] = useState(false);
  const [shippingOrder, setShippingOrder] = useState<any>(null);
  const [isBulkPrintingShipping, setIsBulkPrintingShipping] = useState(false);

  useEffect(() => () => cleanupShippingPrintFrame(), []);

  const [formData, setFormData] = useState({ id: null as any, fireId: null as any, name: "", shippingName: "", phone: "", orderDate: "", functionDate: "", deliveryDate: "", chocolate: "", count: "", address: "", status: "In Process", paymentStatus: "Pending", discount: 0, isDeliveryFree: false, isChennai: false, orderType: "Sabi", role: "Others", orderStatus: "image edited (not paid)", category: "chocolate", manualDeliveryFee: "", advanceAmount: "", manualProductPrice: "", pricingType: 'retail' as 'retail' | 'wholesale', inventory: "Inventory 1", location: "" });

  const [orderTypeOthersToggle, setOrderTypeOthersToggle] = useState(true);

  const [showStructuredAddress, setShowStructuredAddress] = useState(false);
  const [structuredAddr, setStructuredAddr] = useState<StructuredAddress>({
    doorNo: "",
    street: "",
    city: "",
    district: "",
    state: "",
    pinCode: ""
  });

  const handleParseCurrentAddress = () => {
    const raw = String(formData.address || '').trim();
    if (!raw) {
      toast.info("Please enter or paste an address into the field first.");
      return;
    }
    const parsed = parseAddressToStructured(raw);
    setStructuredAddr(parsed);
    setShowStructuredAddress(true);
    toast.success("Address fields populated for review. Click 'Format & Apply' when ready.");
  };

  const handleFormatAndApplyAddress = () => {
    const formatted = formatStructuredAddress(structuredAddr);
    if (!formatted) {
      toast.info("Please enter at least one address detail to format.");
      return;
    }
    setFormData(prev => ({ ...prev, address: formatted }));
    toast.success("Address formatted and applied!");
  };

  // Header Visibility State (tab-specific)
  const [showHeaderMap, setShowHeaderMap] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('showHeaderMap');
      if (saved) {
        return JSON.parse(saved);
      }
      const oldSaved = localStorage.getItem('showHeader');
      if (oldSaved !== null) {
        const oldVal = oldSaved === 'true';
        return {
          dashboard1: oldVal,
          dashboard2: oldVal,
          daily_tasks: oldVal,
          inventories: oldVal,
          tracking: oldVal,
          reports: oldVal,
          random_picker: oldVal,
        };
      }
    } catch (e) {
      console.error(e);
    }
    return {
      dashboard1: false,
      dashboard2: false,
      daily_tasks: false,
      inventories: false,
      tracking: false,
      reports: false,
      random_picker: false,
    };
  });

  useEffect(() => {
    localStorage.setItem('showHeaderMap', JSON.stringify(showHeaderMap));
  }, [showHeaderMap]);

  const showHeader = showHeaderMap[activeTab] ?? false;

  const setShowHeader = (val: boolean | ((prev: boolean) => boolean)) => {
    setShowHeaderMap(prev => {
      const currentVal = prev[activeTab] ?? false;
      const nextVal = typeof val === 'function' ? val(currentVal) : val;
      return {
        ...prev,
        [activeTab]: nextVal
      };
    });
  };

  // Local Undo and Redo Stacks
  const undoStackRef = useRef<{
    type: string;
    undo: () => Promise<void>;
    redo: () => Promise<void>;
  }[]>([]);

  const redoStackRef = useRef<{
    type: string;
    undo: () => Promise<void>;
    redo: () => Promise<void>;
  }[]>([]);

  useEffect(() => {
    if (isModalOpen) {
      if (formData.role === 'Self') {
        setOrderTypeOthersToggle(false);
      } else {
        setOrderTypeOthersToggle(true);
      }
    }
  }, [isModalOpen, formData.role]);

  const [previewData, setPreviewData] = useState<any>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [whatsAppMessage, setWhatsAppMessage] = useState("");
  const [whatsAppOrder, setWhatsAppOrder] = useState<any>(null);

  const uniqueCounts = useMemo(() => Array.from(new Set(orders.map(o => Number(o.count)))).sort((a, b) => a - b), [orders]);


  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);

  const [hiddenColsD1, setHiddenColsD1] = useState<Record<string, boolean>>({
    serialNo: true,
    role: true,
    orderDate: true,
    deliveryCharge: true,
    discount: true
  });
  const [hiddenColsD2, setHiddenColsD2] = useState<Record<string, boolean>>({
    serialNo: true,
    role: true,
    orderDate: true,
    deliveryCharge: true,
    discount: true
  });

  const hiddenCols = activeTab === 'dashboard2' ? hiddenColsD2 : hiddenColsD1;
  const setHiddenCols = activeTab === 'dashboard2' ? setHiddenColsD2 : setHiddenColsD1;

  const [isScreenshotMode, setIsScreenshotMode] = useState(false);
  const [screenshotChunkOrders, setScreenshotChunkOrders] = useState<any[]>([]);
  const [screenshotPageInfo, setScreenshotPageInfo] = useState({ page: 1, totalPages: 1, startNum: 1, endNum: 1, totalOrders: 0 });
  const [isDashMoreMenuOpen, setIsDashMoreMenuOpen] = useState(false);
  const screenshotTableRef = useRef<HTMLDivElement>(null);


  const toggleCol = (col: string) => {
    setHiddenCols(prev => ({ ...prev, [col]: !prev[col] }));
  };


  const uniqueNames = useMemo(() => Array.from(new Set(orders.map(o => o.name))), [orders]);
  const uniquePhones = useMemo(() => Array.from(new Set(orders.map(o => o.phone))), [orders]);

  const relatedLogs = useMemo(() => {
    if (!historyDetailOrder) return [];
    const nameQuery = historyDetailOrder.name.toLowerCase().trim();
    const phoneQuery = historyDetailOrder.phone ? historyDetailOrder.phone.trim() : '';

    return activityLogs.filter(log => {
      const actionLower = (log.action || '').toLowerCase();
      const nameMatch = nameQuery && actionLower.includes(nameQuery);
      const phoneMatch = phoneQuery && actionLower.includes(phoneQuery);
      return nameMatch || phoneMatch;
    });
  }, [historyDetailOrder, activityLogs]);



  const todayKolkataDate = useMemo(() => getTodayKolkata(), []);

  const dateWiseInventorySummary: OverallInventorySummary = useMemo(() => {
    return calculateDateWiseInventory(
      dynamicInventory,
      inventoryLogs,
      orders,
      inventoryTransactions,
      selectedInventoryTab,
      todayKolkataDate
    );
  }, [dynamicInventory, inventoryLogs, orders, inventoryTransactions, selectedInventoryTab, todayKolkataDate]);

  const inventoryBalances = useMemo(() => {
    const balances: Record<string, number> = {};
    dynamicInventory.forEach(c => {
      const norm = normalizeChocName(c, dynamicInventory);
      balances[c] = dateWiseInventorySummary.chocolates[norm]?.availableStock ?? 0;
    });
    return balances;
  }, [dynamicInventory, dateWiseInventorySummary]);

  // 🟢 Live Stock Balance Date-Wise Dispatch Filter State (Today & Calendar)
  const [dispatchDateFilter, setDispatchDateFilter] = useState<'today' | 'custom' | null>(null);
  const [selectedDispatchDate, setSelectedDispatchDate] = useState<string>(todayKolkataDate);
  const [isLiveStockCalendarOpen, setIsLiveStockCalendarOpen] = useState<boolean>(false);

  // Timezone-safe local date converters for the Live Stock date picker
  const parseStandardToLocalDate = useCallback((dateStr: string): Date | undefined => {
    if (!dateStr) return undefined;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d);
      }
    }
    const fallback = new Date(dateStr);
    return isNaN(fallback.getTime()) ? undefined : fallback;
  }, []);

  const formatLocalDateToStandard = useCallback((date: Date): string => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);


  const liveStockDispatchSummary: DateDispatchSummary = useMemo(() => {
    if (!dispatchDateFilter) {
      return {
        date: todayKolkataDate,
        displayDate: todayKolkataDate,
        isToday: true,
        totalDispatchedQuantity: 0,
        totalProductsCount: 0,
        totalTransactionsCount: 0,
        totalValue: 0,
        items: [],
      };
    }
    const target = dispatchDateFilter === 'today' ? todayKolkataDate : selectedDispatchDate;
    return getDateWiseDispatchDetails(
      target,
      dynamicInventory,
      inventoryTransactions,
      orders,
      managedChocPricesMap,
      selectedInventoryTab,
      todayKolkataDate
    );
  }, [dispatchDateFilter, selectedDispatchDate, dynamicInventory, inventoryTransactions, orders, managedChocPricesMap, selectedInventoryTab, todayKolkataDate]);

  const currentInventoryValueData = useMemo(() => {
    const CURRENT_INVENTORY_RETAIL_PRICES: Record<string, number> = {
      "1 rs chocolate": 8,
      "1rs chocolate": 8,
      "10 rs 5 star": 22,
      "10rs 5 star": 22,
      "10 rs dairy milk": 20,
      "10rs dairy milk": 20,
      "10 rs kitkat": 20,
      "10rs kitkat": 20,
      "2 rs dairy milk shots": 10,
      "2rs dairy milk shots": 10,
      "2 rs dairymilk shots": 10,
      "2rs dairymilk shots": 10,
      "5 rs 5 star": 15,
      "5rs 5 star": 15,
      "5 rs dairy milk": 15,
      "5rs dairy milk": 15,
      "5 rs milky bar": 17,
      "5rs milky bar": 17,
      "5 rs peanut candy": 17,
      "5rs peanut candy": 17,
      "5 rs dark fantasy": 17,
      "5rs dark fantasy": 17
    };

    const getRetailPrice = (chocName: string) => {
      const normalized = chocName.toLowerCase().trim().replace(/\s+/g, ' ');
      const dbPriceObj = managedChocPricesMap[normalized] || CHOCOLATE_PRICES_MAP[normalized];
      if (dbPriceObj && dbPriceObj.retail !== undefined) {
        return dbPriceObj.retail;
      }
      if (CURRENT_INVENTORY_RETAIL_PRICES[normalized] !== undefined) {
        return CURRENT_INVENTORY_RETAIL_PRICES[normalized];
      }
      return dbPriceObj ? (dbPriceObj.retail || 0) : 0;
    };

    let totalVal = 0;
    const items = dynamicInventory.map(choc => {
      const balance = inventoryBalances[choc] || 0;
      const price = getRetailPrice(choc);
      const value = balance * price;
      totalVal += value;
      return { name: choc, balance, price, value };
    });

    return { items, grandTotal: totalVal };
  }, [dynamicInventory, inventoryBalances, managedChocPricesMap]);

  const allTimeProfitData = useMemo(() => {
    let totalRev = 0;
    let totalCost = 0;
    const chocProfitMap: Record<string, number> = {};

    orders.forEach(order => {
      if (order.orderStatus === 'cancelled') return;
      if (order.status === "Delivered" || order.status === "In Process") {
        const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
        const costInfo = calculateOrderFinalCost(order, managedChocPricesMap, managedChocStickersMap, customPricesMap);

        const profit = priceInfo.fullRevenue - costInfo.finalCost;
        totalRev += priceInfo.fullRevenue;
        totalCost += costInfo.finalCost;

        if (order.chocolate) {
          const chocs = String(order.chocolate).split(',').map((c: string) => c.trim().toLowerCase()).filter(Boolean);
          const countParts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);
          const chocCounts = chocs.map((c, i) => countParts[i] !== undefined ? countParts[i] : (countParts[0] || 0));
          const totalQty = chocCounts.reduce((sum, val) => sum + val, 0);

          chocs.forEach((chocName, idx) => {
            const qty = chocCounts[idx] || 0;
            const share = totalQty > 0 ? (qty / totalQty) : (1 / chocs.length);
            chocProfitMap[chocName] = (chocProfitMap[chocName] || 0) + (profit * share);
          });
        }
      }
    });

    return {
      totalProfit: totalRev - totalCost,
      chocProfitMap
    };
  }, [orders, customPricesMap, managedChocPricesMap, managedChocStickersMap]);

  const approximateProfitData = useMemo(() => {
    let totalInvFinalCost = 0;
    const items = currentInventoryValueData.items.map(item => {
      const profit = allTimeProfitData.chocProfitMap[item.name.toLowerCase()] || 0;
      const key = item.name.toLowerCase();
      const count = inventoryBalances[item.name] || 0;
      const purchasePricePerItem = managedChocPricesMap[key]?.wholesale || CHOCOLATE_PRICES_MAP[key]?.wholesale || 0;
      const stickerPricePerItem = managedChocStickersMap[key] !== undefined ? managedChocStickersMap[key] : 1.5;
      const stickerCost = count * stickerPricePerItem;
      const labourCost = count * 1;
      const totalPurchase = purchasePricePerItem * count;
      const invFinalCost = stickerCost + labourCost + totalPurchase;

      totalInvFinalCost += invFinalCost;
      const value = invFinalCost;
      return {
        name: item.name,
        profit,
        invValue: item.value,
        stickerCost,
        labourCost,
        totalPurchase,
        invFinalCost,
        value
      };
    });

    const grandTotal = totalInvFinalCost;
    return { items, grandTotal };
  }, [currentInventoryValueData, allTimeProfitData, inventoryBalances, managedChocPricesMap, managedChocStickersMap]);

  const trackedSalesResult = useMemo(() => {
    if (!salesTrackerChoc) return { count: 0, revenue: 0 };
    let count = 0;
    let revenue = 0;

    orders.forEach(order => {
      if (order.orderStatus === 'cancelled') return;

      const orderDateStr = parseDateToYYYYMMDD(order.dispatchDate || order.deliveryDate || order.orderDate);
      if (salesTrackerFrom || salesTrackerTo) {
        if (!orderDateStr) return;
        const oTime = new Date(orderDateStr).getTime();
        const fTime = salesTrackerFrom ? new Date(salesTrackerFrom).getTime() : 0;
        const tTime = salesTrackerTo ? new Date(salesTrackerTo).getTime() : Infinity;
        if (oTime < fTime || oTime > tTime) return;
      }

      if (order.chocolate) {
        const chocs = String(order.chocolate).split(',').map(c => normalizeChocName(c.trim(), dynamicInventory));
        const countParts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);
        const chocCounts = chocs.map((c, i) => countParts[i] !== undefined ? countParts[i] : (countParts[0] || 0));

        if (salesTrackerChoc === 'All') {
          if (order.category !== 'product') {
            const orderQty = chocCounts.reduce((sum, val) => sum + val, 0);
            count += orderQty;
            const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
            revenue += priceInfo.chocolatePrice;
          }
        } else {
          const targetChoc = normalizeChocName(salesTrackerChoc, dynamicInventory);
          const targetIndex = chocs.indexOf(targetChoc);
          if (targetIndex !== -1 && order.category !== 'product') {
            const orderQty = chocCounts[targetIndex] || 0;
            count += orderQty;

            let multiplier = 1;
            if (order.paymentStatus === 'Partially Paid') multiplier = 0.5;
            else if (order.paymentStatus === 'Pending') multiplier = 0;

            const priceObj = managedChocPricesMap[targetChoc.toLowerCase()] || CHOCOLATE_PRICES_MAP[targetChoc.toLowerCase()] || { retail: 0, wholesale: 0 };
            const basePrice = priceObj[order.pricingType || 'retail'] || 0;
            revenue += (orderQty * basePrice * multiplier);
          }
        }
      }
    });
    return { count, revenue: Math.round(revenue) };
  }, [orders, salesTrackerChoc, salesTrackerFrom, salesTrackerTo, customPricesMap]);

  const baseDashboardOrders = useMemo(() => {
    // Use the correct per-tab filter values
    const curPaymentFilter = activeTab === 'dashboard2' ? d2PaymentFilter : d1PaymentFilter;
    const curDeliveryFilter = activeTab === 'dashboard2' ? d2DeliveryFilter : d1DeliveryFilter;
    const curOrderStatusFilter = activeTab === 'dashboard2' ? d2OrderStatusFilter : d1OrderStatusFilter;
    const curDateFilter = activeTab === 'dashboard2' ? d2DateFilter : d1DateFilter;
    const curRevenueDateType = activeTab === 'dashboard2' ? d2RevenueDateType : d1RevenueDateType;
    const curFunctionDates = activeTab === 'dashboard2' ? d2FunctionDates : d1FunctionDates;
    const curDeliveryDates = activeTab === 'dashboard2' ? d2DeliveryDates : d1DeliveryDates;
    const curDashboardSearch = debouncedDashboardSearch;
    const curCountFilter = activeTab === 'dashboard2' ? d2CountFilter : d1CountFilter;
    const curTableTypeFilter = activeTab === 'dashboard2' ? d2TableTypeFilter : d1TableTypeFilter;
    const curLocationFilter = activeTab === 'dashboard2' ? d2LocationFilter : d1LocationFilter;
    const curRoleFilter = activeTab === 'dashboard2' ? d2RoleFilter : d1RoleFilter;
    const curDuplicateFilter = activeTab === 'dashboard2' ? d2DuplicateFilter : d1DuplicateFilter;

    return orders.filter(order => {
      // 🔒 Filter by Approved Employee Order Type Permissions (Tick ✓ vs Wrong ✕)
      if (currentUserAllowedOrderTypes !== null) {
        const rawType = String(order.orderType || getOrderTypeName(orderTypes[0]) || "Thaaru").trim().toLowerCase();
        if (!currentUserAllowedOrderTypes.includes(rawType)) {
          return false;
        }
      }

      const pMatch = curPaymentFilter === 'All' || 
        order.paymentStatus === curPaymentFilter ||
        (curPaymentFilter === 'Full Paid' && (order.paymentStatus === 'Fully Paid' || String(order.paymentStatus || '').toLowerCase() === 'fully paid' || String(order.paymentStatus || '').toLowerCase() === 'full paid')) ||
        (curPaymentFilter === 'Partially Paid' && String(order.paymentStatus || '').toLowerCase() === 'partially paid') ||
        (curPaymentFilter === 'Pending' && String(order.paymentStatus || '').toLowerCase() === 'pending');

      const dMatch = curDeliveryFilter === 'All' || 
        order.status === curDeliveryFilter ||
        (curDeliveryFilter === 'In Process' && String(order.status || '').toLowerCase() === 'in process') ||
        (curDeliveryFilter === 'Delivered' && String(order.status || '').toLowerCase() === 'delivered');
      const osMatch = curOrderStatusFilter === 'All' || (order.orderStatus || "image edited (not paid)") === curOrderStatusFilter;

      let rangeMatch = true;
      if (curDateFilter.from || curDateFilter.to) {
        let targetDateStr = "";
        if (curRevenueDateType === 'Serial No') targetDateStr = parseDateToYYYYMMDD(order.orderDate);
        else if (curRevenueDateType === 'Order Date') targetDateStr = parseDateToYYYYMMDD(order.orderDate);
        else if (curRevenueDateType === 'Function Date') targetDateStr = parseDateToYYYYMMDD(order.functionDate);
        else targetDateStr = parseDateToYYYYMMDD(getOrderRawDispatchDate(order));

        if (targetDateStr) {
          const orderTime = new Date(targetDateStr).getTime();
          const fromTime = curDateFilter.from ? new Date(curDateFilter.from).getTime() : 0;
          const toTime = curDateFilter.to ? new Date(curDateFilter.to).getTime() : Infinity;
          rangeMatch = orderTime >= fromTime && orderTime <= toTime;
        } else {
          rangeMatch = false;
        }
      }

      let fDateMatch = true;
      if (curFunctionDates.length > 0) {
        const orderFDate = parseDateToYYYYMMDD(order.functionDate);
        fDateMatch = curFunctionDates.includes(orderFDate);
      }

      let tDelDateMatch = true;
      if (curDeliveryDates.length > 0) {
        const orderDDate = parseDateToYYYYMMDD(getOrderRawDispatchDate(order));
        tDelDateMatch = curDeliveryDates.includes(orderDDate);
      }

      let searchMatch = true;
      if (curDashboardSearch.trim()) {
        const query = curDashboardSearch.toLowerCase().trim();
        const serialNo = getSerial(order.id).toLowerCase();
        const chocName = String(order.chocolate || order.productName || "").toLowerCase();
        searchMatch =
          String(order.name || "").toLowerCase().includes(query) ||
          matchesPhoneSearch(order.phone, curDashboardSearch) ||
          serialNo.includes(query) ||
          chocName.includes(query) ||
          String(order.orderType || "").toLowerCase().includes(query);
      }

      const countMatch = curCountFilter === 'All' || order.count.toString() === curCountFilter;
      const typeMatch = curTableTypeFilter === 'All' || doesOrderMatchOrderType(order, curTableTypeFilter);
      const categoryMatch = activeTab === 'dashboard2' ? order.category === 'product' : order.category !== 'product';
      const curLocLower = String(curLocationFilter || '').trim().toLowerCase();
      const rawOrderLoc = String((order as any).location || '').trim().toLowerCase();
      const orderAddrLower = String((order as any).address || '').toLowerCase();
      const locationMatch = curLocationFilter === 'All' || 
        (curLocLower === 'chennai' && (order.isChennai || rawOrderLoc === 'chennai' || orderAddrLower.includes('chennai') || orderAddrLower.includes('madras'))) ||
        (curLocLower === 'kerala' && (!order.isChennai && (rawOrderLoc === 'kerala' || orderAddrLower.includes('kerala') || orderAddrLower.includes('kochi') || orderAddrLower.includes('calicut') || orderAddrLower.includes('trivandrum')))) ||
        (curLocLower === 'andhra' && (!order.isChennai && (rawOrderLoc === 'andhra' || orderAddrLower.includes('andhra') || orderAddrLower.includes('vijayawada') || orderAddrLower.includes('vizag') || orderAddrLower.includes('visakhapatnam')))) ||
        (curLocLower === 'others' && (!order.isChennai && (rawOrderLoc === 'others' || (!rawOrderLoc && !order.isChennai && !orderAddrLower.includes('kerala') && !orderAddrLower.includes('andhra') && !orderAddrLower.includes('chennai'))))) ||
        (rawOrderLoc === curLocLower || (curLocLower !== 'others' && orderAddrLower.includes(curLocLower)));
      const roleMatch = activeTab === 'dashboard2'
        ? (curRoleFilter === 'All' || String(order.role || '').trim().toLowerCase() === String(curRoleFilter).trim().toLowerCase())
        : true;
      const invMatch = activeTab === 'dashboard1'
        ? (d1InventoryFilter === 'All' || (order.inventory || 'Inventory 1').toLowerCase() === d1InventoryFilter.toLowerCase())
        : true;

      let duplicateMatch = true;
      if (curDuplicateFilter !== 'All') {
        const phoneKey = normalizePhone(order.phone);
        const isDup = phoneKey && duplicatePhoneCounts[phoneKey] && duplicatePhoneCounts[phoneKey].count > 1;
        if (curDuplicateFilter === 'Duplicates Only') {
          duplicateMatch = Boolean(isDup);
        } else if (curDuplicateFilter === 'Non-Duplicates') {
          duplicateMatch = !isDup;
        }
      }

      return pMatch && dMatch && osMatch && rangeMatch && fDateMatch && tDelDateMatch && searchMatch && countMatch && typeMatch && categoryMatch && locationMatch && roleMatch && invMatch && duplicateMatch;
    });
  }, [activeTab, orders, orderSerialMap, d1PaymentFilter, d1DeliveryFilter, d1OrderStatusFilter, d1DateFilter, d1FunctionDates, d1DeliveryDates, debouncedDashboardSearch, d1CountFilter, d1RevenueDateType, d1TableTypeFilter, d1LocationFilter, d1RoleFilter, d1InventoryFilter, d1DuplicateFilter, d2PaymentFilter, d2DeliveryFilter, d2OrderStatusFilter, d2DateFilter, d2FunctionDates, d2DeliveryDates, d2CountFilter, d2RevenueDateType, d2TableTypeFilter, d2LocationFilter, d2RoleFilter, d2DuplicateFilter, duplicatePhoneCounts, currentUserAllowedOrderTypes, orderTypes]);

  const availableChocolatesData = useMemo(() => {
    const chocolateCounts: Record<string, number> = {};
    let totalItemsCount = 0;

    baseDashboardOrders.forEach(o => {
      if (o.category !== 'product' && o.chocolate) {
        const orderChocs = String(o.chocolate).split(',').map((c: string) => c.trim()).filter(Boolean);
        const counts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
        orderChocs.forEach((key, idx) => {
          const qty = counts[idx] !== undefined ? counts[idx] : (counts[0] || 0);
          chocolateCounts[key] = (chocolateCounts[key] || 0) + qty;
          totalItemsCount += qty;
        });
      }
    });

    const top = Object.entries(chocolateCounts).sort((a, b) => b[1] - a[1]);
    return {
      topChocolates: top,
      preChocTotalItems: totalItemsCount,
      chocolateCountsMap: chocolateCounts
    };
  }, [baseDashboardOrders]);

  const filteredDashboardOrders = useMemo(() => {
    const activeChoc = activeTab === 'dashboard2'
      ? d2ChocFilter
      : (d1SelectedChocolateBoxFilter && d1SelectedChocolateBoxFilter !== 'All Chocolates'
          ? d1SelectedChocolateBoxFilter
          : d1ChocFilter);

    if (!activeChoc || activeChoc === 'All Chocolates' || !activeChoc.trim()) {
      return baseDashboardOrders;
    }

    const chocQuery = activeChoc.toLowerCase().trim();

    return baseDashboardOrders.filter(order => {
      const isProduct = order.category === 'product';
      if (activeTab === 'dashboard2' || isProduct) {
        const prodName = String(order.productName || order.chocolate || '').toLowerCase();
        return prodName.includes(chocQuery);
      }

      if (!order.chocolate) return false;
      const rawChocs = String(order.chocolate).split(',').map(c => c.trim().toLowerCase()).filter(Boolean);
      return rawChocs.some(c => c === chocQuery || c.includes(chocQuery) || chocQuery.includes(c));
    });
  }, [baseDashboardOrders, activeTab, d1SelectedChocolateBoxFilter, d1ChocFilter, d2ChocFilter]);

  const { totalOrders, deliveredCount, inProcessCount, totalItems, topChocolates, totalRevenue, totalDeliveryCharge, totalPendingAmount } = useMemo(() => {
    const total = filteredDashboardOrders.length;
    const delivered = filteredDashboardOrders.filter(o => o.status === "Delivered").length;
    const inProcess = filteredDashboardOrders.filter(o => o.status === "In Process").length;
    const items = filteredDashboardOrders.reduce((sum, o) => {
      const counts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
      return sum + counts.reduce((s, val) => s + val, 0);
    }, 0);

    let netRevenue = 0;
    let totalDelivery = 0;
    let pendingSum = 0;

    filteredDashboardOrders.forEach(o => {
      const priceInfo = calculatePriceInfo(o.chocolate, o.count, o.discount, o.isDeliveryFree || o.isChennai, o.paymentStatus, o.category, customPricesMap, o.manualDeliveryFee, o.orderStatus, managedChocPricesMap, o.pricingType, o.manualProductPrice);

      netRevenue += priceInfo.revenue;

      // Calculate pending from actual payment status and advance amount
      let orderPending = 0;
      if (o.paymentStatus === 'Full Paid') {
        orderPending = 0;
      } else if (o.paymentStatus === 'Partially Paid') {
        orderPending = Math.max(0, priceInfo.fullTotalPrice - Number(o.advanceAmount || 0));
      } else {
        // Pending = full amount
        orderPending = priceInfo.fullTotalPrice;
      }
      pendingSum += orderPending;

      if (o.paymentStatus !== 'Pending') {
        totalDelivery += priceInfo.deliveryCharge;
      }
    });

    return {
      totalOrders: total,
      deliveredCount: delivered,
      inProcessCount: inProcess,
      totalItems: items,
      topChocolates: availableChocolatesData.topChocolates,
      totalRevenue: netRevenue,
      totalDeliveryCharge: totalDelivery,
      totalPendingAmount: pendingSum
    };
  }, [filteredDashboardOrders, availableChocolatesData.topChocolates, customPricesMap, managedChocPricesMap]);

  const displayRevenue = totalRevenue;
  const displayPendingAmount = totalPendingAmount;

  const costAnalyticsData = useMemo(() => {
    if (isInvAdmin) {
      const rows = dynamicInventory.map(choc => {
        const key = choc.toLowerCase();
        const count = inventoryBalances[choc] || 0;
        const purchasePricePerItem = managedChocPricesMap[key]?.wholesale || CHOCOLATE_PRICES_MAP[key]?.wholesale || 0;
        const stickerPricePerItem = managedChocStickersMap[key] !== undefined ? managedChocStickersMap[key] : 1.5;

        const stickerCost = count * stickerPricePerItem;
        const labourCost = count * 1;
        const totalPurchase = purchasePricePerItem * count;
        const invFinalCost = stickerCost + labourCost + totalPurchase;

        return {
          serialNo: "",
          deliveryDate: "",
          chocolateName: choc,
          purchasePricePerItem,
          count,
          stickerCost,
          labourCost,
          totalPurchase,
          finalCost: invFinalCost
        };
      });

      rows.sort((a, b) => b.finalCost - a.finalCost);

      const grandTotals = rows.reduce((acc, row) => {
        acc.count += row.count;
        acc.stickerCost += row.stickerCost;
        acc.labourCost += row.labourCost;
        acc.totalPurchase += row.totalPurchase;
        acc.finalCost += row.finalCost;
        return acc;
      }, { count: 0, stickerCost: 0, labourCost: 0, totalPurchase: 0, finalCost: 0 });

      return { rows, grandTotals };
    }


    let baseOrders = orders.filter(order => order.status === "Delivered" || order.status === "In Process");

    if (currentAdminDateRange.from || currentAdminDateRange.to) {
      baseOrders = baseOrders.filter(order => {
        let targetDateStr = "";
        if (currentAdminDateType === 'Order Date') targetDateStr = parseDateToYYYYMMDD(order.orderDate);
        else if (currentAdminDateType === 'Function Date') targetDateStr = parseDateToYYYYMMDD(order.functionDate);
        else targetDateStr = parseDateToYYYYMMDD(order.dispatchDate || order.deliveryDate);

        if (!targetDateStr) return false;

        const orderTime = new Date(targetDateStr).getTime();
        const fromTime = currentAdminDateRange.from ? new Date(currentAdminDateRange.from).getTime() : 0;
        const toTime = currentAdminDateRange.to ? new Date(currentAdminDateRange.to).getTime() : Infinity;

        return orderTime >= fromTime && orderTime <= toTime;
      });

    }

    const rows = baseOrders.map(order => {
      const serialNo = getSerial(order.id);
      const deliveryDate = getOrderDisplayDispatchDate(order);
      const chocolateName = order.chocolate || "N/A";

      let overrideCount: number | undefined = undefined;

      const {
        count,
        purchasePricePerItem,
        stickerCost,
        labourCost,
        totalPurchase,
        finalCost
      } = calculateOrderFinalCost(order, managedChocPricesMap, managedChocStickersMap, customPricesMap, overrideCount);

      return { serialNo, deliveryDate, chocolateName, purchasePricePerItem, count, stickerCost, labourCost, totalPurchase, finalCost };
    });

    rows.sort((a, b) => b.finalCost - a.finalCost);

    const grandTotals = rows.reduce((acc, row) => {
      acc.count += row.count;
      acc.stickerCost += row.stickerCost;
      acc.labourCost += row.labourCost;
      acc.totalPurchase += row.totalPurchase;
      acc.finalCost += row.finalCost;
      return acc;
    }, { count: 0, stickerCost: 0, labourCost: 0, totalPurchase: 0, finalCost: 0 });

    return { rows, grandTotals };
  }, [orders, currentAdminDateRange, currentAdminDateType, managedChocPricesMap, managedChocStickersMap, customPricesMap, inventoryBalances, dynamicInventory, activeTab, isInvAdmin, approximateProfitData]);

  // 🟢 NEW: Calculated Report Data exclusively for the Admin Panel Dropdown
  const adminReportData = useMemo(() => {
    if (currentAdminReportDash === 'None') return null;

    let baseOrders = orders.filter(order => order.status === "Delivered" || order.status === "In Process");

    if (currentAdminDateRange.from || currentAdminDateRange.to) {
      baseOrders = baseOrders.filter(order => {
        let targetDateStr = "";
        if (currentAdminDateType === 'Order Date') targetDateStr = parseDateToYYYYMMDD(order.orderDate);
        else if (currentAdminDateType === 'Function Date') targetDateStr = parseDateToYYYYMMDD(order.functionDate);
        else targetDateStr = parseDateToYYYYMMDD(order.dispatchDate || order.deliveryDate);

        if (!targetDateStr) return false;

        const orderTime = new Date(targetDateStr).getTime();
        const fromTime = currentAdminDateRange.from ? new Date(currentAdminDateRange.from).getTime() : 0;
        const toTime = currentAdminDateRange.to ? new Date(currentAdminDateRange.to).getTime() : Infinity;

        return orderTime >= fromTime && orderTime <= toTime;
      });
    }

    if (currentAdminReportDash === 'Dashboard 1') {
      baseOrders = baseOrders.filter(o => o.category !== 'product');
    } else if (currentAdminReportDash === 'Dashboard 2') {
      baseOrders = baseOrders.filter(o => o.category === 'product');
    }

    const itemCounts: Record<string, number> = {};
    let totalRev = 0;
    let totalItems = 0;
    let totalDelivery = 0;

    baseOrders.forEach(order => {
      const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
      totalRev += priceInfo.fullRevenue;
      const counts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);
      const sumQty = counts.reduce((s, val) => s + val, 0);
      totalItems += sumQty;
      totalDelivery += priceInfo.deliveryCharge;


      if (order.chocolate) {
        const orderChocs = String(order.chocolate).split(',').map((c: string) => c.trim()).filter(Boolean);
        orderChocs.forEach((key, idx) => {
          const qty = counts[idx] !== undefined ? counts[idx] : (counts[0] || 0);
          itemCounts[key] = (itemCounts[key] || 0) + qty;
        });
      }
    });

    const topChocs = Object.entries(itemCounts).sort((a, b) => b[1] - a[1]);
    const chartData = topChocs.slice(0, 8).map(([name, count]) => ({ name, count }));

    return { filteredOrders: baseOrders, topChocs, chartData, totalRev, totalItems, totalDeliveryCharge: totalDelivery };
  }, [orders, currentAdminDateRange, currentAdminDateType, currentAdminReportDash, customPricesMap]);

  const trackingSearchResults = useMemo(() => {
    let result = orders;

    if (currentUserAllowedOrderTypes !== null) {
      result = result.filter(o => {
        const rawType = String(o.orderType || getOrderTypeName(orderTypes[0]) || "Thaaru").trim().toLowerCase();
        return currentUserAllowedOrderTypes.includes(rawType);
      });
    }

    if (trkPaymentFilter !== 'All') {
      result = result.filter(o => o.paymentStatus === trkPaymentFilter);
    }
    if (trkDeliveryFilter !== 'All') {
      result = result.filter(o => o.status === trkDeliveryFilter);
    }
    if (trkOrderStatusFilter !== 'All') {
      result = result.filter(o => (o.orderStatus || "image edited (not paid)") === trkOrderStatusFilter);
    }

    if (debouncedTrkSearch.trim()) {
      const lowerSearch = debouncedTrkSearch.toLowerCase().trim();
      result = result.filter(o => {
        const serialNo = getSerial(o.id).toLowerCase();
        const chocName = String(o.chocolate || o.productName || "").toLowerCase();
        return (
          String(o.name || "").toLowerCase().includes(lowerSearch) ||
          matchesPhoneSearch(o.phone, debouncedTrkSearch) ||
          serialNo.includes(lowerSearch) ||
          chocName.includes(lowerSearch)
        );
      });
    }

    return result;
  }, [orders, orderSerialMap, debouncedTrkSearch, trkPaymentFilter, trkDeliveryFilter, trkOrderStatusFilter, currentUserAllowedOrderTypes, orderTypes]);

  const sortedDashboardOrders = useMemo(() => {
    let sortable = [...filteredDashboardOrders];
    if (sortConfig !== null) {
      sortable.sort((a, b) => {
        if (sortConfig.key === 'id') {
          return sortConfig.direction === 'asc' ? a.id - b.id : b.id - a.id;
        }
        if (sortConfig.key === 'orderDate') {
          const dateA = new Date(parseDateToYYYYMMDD(a.orderDate) || 0).getTime();
          const dateB = new Date(parseDateToYYYYMMDD(b.orderDate) || 0).getTime();
          return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }
        if (sortConfig.key === 'deliveryDate') {
          const dateA = new Date(parseDateToYYYYMMDD(getOrderRawDispatchDate(a)) || 0).getTime();
          const dateB = new Date(parseDateToYYYYMMDD(getOrderRawDispatchDate(b)) || 0).getTime();
          return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }
        return 0;
      });
    }
    return sortable;
  }, [filteredDashboardOrders, sortConfig]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
    setContinuousVisibleCount(itemsPerPage);
  }, [filteredDashboardOrders, activeTab]);

  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return sortedDashboardOrders.slice(startIndex, startIndex + continuousVisibleCount);
  }, [sortedDashboardOrders, currentPage, itemsPerPage, continuousVisibleCount]);

  const reportData = useMemo(() => {
    let filtered = orders;

    if (currentUserAllowedOrderTypes !== null) {
      filtered = filtered.filter(o => {
        const rawType = String(o.orderType || getOrderTypeName(orderTypes[0]) || "Thaaru").trim().toLowerCase();
        return currentUserAllowedOrderTypes.includes(rawType);
      });
    }

    if (reportDateRange.start || reportDateRange.end) {
      filtered = filtered.filter(order => {
        const orderDateStr = parseDateToYYYYMMDD(order.dispatchDate || order.deliveryDate);
        const orderTime = orderDateStr ? new Date(orderDateStr).getTime() : 0;
        const startTime = reportDateRange.start ? new Date(reportDateRange.start).getTime() : 0;
        const endTime = reportDateRange.end ? new Date(reportDateRange.end).getTime() : Infinity;
        return orderTime >= startTime && orderTime <= endTime;
      });
    }

    if (reportDashboardFilter !== "All") {
      filtered = filtered.filter(order => {
        const isProduct = order.category === 'product';
        if (reportDashboardFilter === "Dashboard 1") return !isProduct;
        if (reportDashboardFilter === "Dashboard 2") return isProduct;
        return true;
      });
    }

    if (reportOrderTypeFilter !== "All") {
      filtered = filtered.filter(order => doesOrderMatchOrderType(order, reportOrderTypeFilter));
    }

    if (reportRoleFilter !== "All") {
      filtered = filtered.filter(order => {
        const fallbackRole = order.orderType === 'Self' ? 'Self' : 'Others';
        const orderRole = order.role || fallbackRole;
        return String(orderRole).trim().toLowerCase() === reportRoleFilter.trim().toLowerCase();
      });
    }

    if (reportInventoryFilter && reportInventoryFilter !== "All") {
      filtered = filtered.filter(order => (order.inventory || 'Inventory 1').toLowerCase() === reportInventoryFilter.toLowerCase());
    }

    const chocolateCounts: Record<string, number> = {};
    let totalRev = 0;
    let totalItems = 0;
    let totalDelivery = 0;
    let totalCost = 0;

    filtered.forEach(order => {
      if (order.status === "Delivered" || order.status === "In Process") {
        const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
        totalRev += priceInfo.fullRevenue;
        const counts = String(order.count || 0).split(',').map(c => Number(c.trim()) || 0);
        const sumQty = counts.reduce((s, val) => s + val, 0);
        totalItems += sumQty;
        totalDelivery += priceInfo.deliveryCharge;

        const costInfo = calculateOrderFinalCost(order, managedChocPricesMap, managedChocStickersMap, customPricesMap);
        totalCost += costInfo.finalCost;

        if (order.chocolate) {
          const orderChocs = String(order.chocolate).split(',').map((c: string) => c.trim()).filter(Boolean);
          orderChocs.forEach((key, idx) => {
            const qty = counts[idx] !== undefined ? counts[idx] : (counts[0] || 0);
            chocolateCounts[key] = (chocolateCounts[key] || 0) + qty;
          });
        }
      }
    });

    const topChocs = Object.entries(chocolateCounts).sort((a, b) => b[1] - a[1]);
    const chartData = topChocs.slice(0, 8).map(([name, count]) => ({ name, count }));

    return {
      filteredOrders: filtered,
      topChocs,
      chartData,
      totalRev,
      totalItems,
      totalDeliveryCharge: totalDelivery,
      totalCost,
      totalProfit: totalRev - totalCost
    };
  }, [orders, reportDateRange, customPricesMap, reportDashboardFilter, reportInventoryFilter, reportOrderTypeFilter, reportRoleFilter, managedChocPricesMap, managedChocStickersMap, currentUserAllowedOrderTypes, orderTypes]);




  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const visibleIds = filteredDashboardOrders.map(o => o.id);
      setSelectedOrders([...new Set([...selectedOrders, ...visibleIds])]);
    } else {
      const visibleIds = filteredDashboardOrders.map(o => o.id);
      setSelectedOrders(selectedOrders.filter(id => !visibleIds.includes(id)));
    }
  };

  const handleSelectOrder = (id: number) => {
    if (selectedOrders.includes(id)) {
      setSelectedOrders(selectedOrders.filter(orderId => orderId !== id));
    } else {
      setSelectedOrders([...selectedOrders, id]);
    }
  };

  const visibleIds = filteredDashboardOrders.map(o => o.id);
  const isAllSelected = visibleIds.length > 0 && visibleIds.every(id => selectedOrders.includes(id));

  const handleBulkAction = async (actionType: string) => {
    try {
      const selectedFireOrders = orders.filter(o => selectedOrders.includes(o.id));

      for (const order of selectedFireOrders) {
        const orderRef = doc(db, "orders", order.fireId);
        let updatedOrder = { ...order };

        if (actionType === "Delivered" || actionType === "In Process") {
          updatedOrder.status = actionType;
        } else {
          updatedOrder.paymentStatus = actionType;
        }

        const priceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);


        await updateDoc(orderRef, {
          status: updatedOrder.status,
          paymentStatus: updatedOrder.paymentStatus,
          totalOrderPrice: priceData.fullTotalPrice,
          itemSubtotal: priceData.fullChocolatePrice,
          calculatedDeliveryFee: priceData.fullDeliveryCharge
        });
      }
      setSelectedOrders([]);
    } catch (err) { console.error("Bulk action failed:", err); }
  };

  const handleBulkDelete = async () => {
    if (window.confirm(`Are you sure you want to delete ${selectedOrders.length} records?`)) {
      try {
        const selectedFireOrders = orders.filter(o => selectedOrders.includes(o.id));
        const deletedRecords: { originalFireId: string; originalOrderData: any; trashFireId: string }[] = [];

        for (const order of selectedFireOrders) {
          try {
            const trashOrder = {
              ...order,
              deletedAt: Date.now(),
              deletedBy: role ? `${role} (${loggedInName})` : loggedInName
            };
            const originalFireId = order.fireId;
            const originalOrderData = { ...order };
            delete (originalOrderData as any).fireId;

            delete (trashOrder as any).fireId;
            const trashRef = await addDoc(collection(db, "trash_orders"), trashOrder);
            const trashFireId = trashRef.id;

            await deleteDoc(doc(db, "orders", originalFireId));

            deletedRecords.push({
              originalFireId,
              originalOrderData,
              trashFireId
            });
          } catch (err) {
            console.error("Failed to copy bulk order to trash:", err);
          }
        }

        // Track bulk deletion in undo stack
        if (deletedRecords.length > 0) {
          undoStackRef.current.push({
            type: 'BULK_DELETE',
            undo: async () => {
              for (const rec of deletedRecords) {
                await setDoc(doc(db, "orders", rec.originalFireId), rec.originalOrderData);
                await deleteDoc(doc(db, "trash_orders", rec.trashFireId));
              }
              logActivity(`Restored ${deletedRecords.length} bulk deleted orders`, 'Trash Bin');
            },
            redo: async () => {
              for (const rec of deletedRecords) {
                const trashOrder = {
                  ...rec.originalOrderData,
                  deletedAt: Date.now(),
                  deletedBy: role ? `${role} (${loggedInName})` : loggedInName
                };
                delete (trashOrder as any).fireId;
                await setDoc(doc(db, "trash_orders", rec.trashFireId), trashOrder);
                await deleteDoc(doc(db, "orders", rec.originalFireId));
              }
              logActivity(`Deleted ${deletedRecords.length} bulk orders via Redo`, 'Bulk Action');
            }
          });
          redoStackRef.current = [];
          toast.success(`Moved ${deletedRecords.length} orders to trash. Press Ctrl+Z to undo.`);
        }

        setSelectedOrders([]);
      } catch (err) {
        console.error("Bulk delete failed:", err);
      }
    }
  };

  const handleDiscountUpdate = async (id: number, fireId: string, value: string) => {
    const numValue = Number(value) || 0;
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    const updatedOrder = { ...orderToUpdate, discount: numValue };
    const priceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, discount: numValue, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));
    if (targetFireId) {
      try { await updateDoc(doc(db, "orders", targetFireId), { discount: numValue, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge }); } catch (e) { }
    }
  };

  const handleAdvanceUpdate = async (id: number, fireId: string, value: string) => {
    const numValue = Number(value) || 0;
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    // Use current order data to calculate fullTotalPrice
    const priceData = calculatePriceInfo(orderToUpdate.chocolate, orderToUpdate.count, orderToUpdate.discount, orderToUpdate.isDeliveryFree, orderToUpdate.paymentStatus, orderToUpdate.category, customPricesMap, orderToUpdate.manualDeliveryFee, orderToUpdate.orderStatus, managedChocPricesMap, orderToUpdate.pricingType, orderToUpdate.manualProductPrice);

    let newPaymentStatus = 'Pending';
    if (numValue >= priceData.fullTotalPrice && priceData.fullTotalPrice > 0) {
      newPaymentStatus = 'Full Paid';
    } else if (numValue > 0) {
      newPaymentStatus = 'Partially Paid';
    }

    const updatedOrder = { ...orderToUpdate, advanceAmount: numValue, paymentStatus: newPaymentStatus };
    // Recalculate priceData with new payment status if it affects calculations (though fullTotalPrice usually doesn't)
    const finalPriceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, advanceAmount: numValue, paymentStatus: newPaymentStatus, totalOrderPrice: finalPriceData.fullTotalPrice, itemSubtotal: finalPriceData.fullChocolatePrice, calculatedDeliveryFee: finalPriceData.fullDeliveryCharge } : o));
    if (targetFireId) {
      try { await updateDoc(doc(db, "orders", targetFireId), { advanceAmount: numValue, paymentStatus: newPaymentStatus, totalOrderPrice: finalPriceData.fullTotalPrice, itemSubtotal: finalPriceData.fullChocolatePrice, calculatedDeliveryFee: finalPriceData.fullDeliveryCharge }); } catch (e) { }
    }
  };

  const handlePaymentStatusUpdate = async (id: any, fireId: string, newPaymentStatus: string) => {
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    const updatedOrder = { ...orderToUpdate, paymentStatus: newPaymentStatus };
    const priceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, paymentStatus: newPaymentStatus, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));
    if (targetFireId) {
      try { await updateDoc(doc(db, "orders", targetFireId), { paymentStatus: newPaymentStatus, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge }); } catch (e) { }
    }
  };

  const handleDeliveryStatusUpdate = async (id: any, fireId: string, newStatus: string) => {
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;

    const targetFireId = fireId || orderToUpdate.fireId;
    const transition = resolveDeliveryStatusTransition(
      orderToUpdate,
      newStatus,
      inventoryTransactions,
      todayKolkataDate
    );

    const buildPriceFields = (ord: any) =>
      calculatePriceInfo(
        ord.chocolate,
        ord.count,
        ord.discount,
        ord.isDeliveryFree,
        ord.paymentStatus,
        ord.category,
        customPricesMap,
        ord.manualDeliveryFee,
        ord.orderStatus,
        managedChocPricesMap,
        ord.pricingType,
        ord.manualProductPrice
      );

    if (transition.action === 'block_cancelled') {
      toast.error(`Cannot dispatch cancelled order #${orderToUpdate.id || orderToUpdate.fireId}.`);
      return;
    }

    // 1. Eligible today/past chocolate order -> validate & commit atomic stock deduction
    if (transition.action === 'deduct') {
      const prep = prepareDispatchDeduction(
        orderToUpdate,
        dateWiseInventorySummary,
        inventoryTransactions,
        dynamicInventory,
        todayKolkataDate
      );

      if (!prep.success) {
        toast.error(prep.message || "Failed to process stock deduction for this dispatch.");
        return;
      }

      const updatedOrder = { ...orderToUpdate, status: newStatus, stockDeductionStatus: 'Deducted' };
      const priceData = buildPriceFields(updatedOrder);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, stockDeductionStatus: 'Deducted', totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, "orders", targetFireId), {
            status: newStatus,
            stockDeductionStatus: 'Deducted',
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });

          if (prep.transactions && prep.transactions.length > 0) {
            prep.transactions.forEach(txn => {
              batch.set(doc(db, "inventory_transactions", txn.transactionId), txn);
            });
          }

          await batch.commit();
          toast.success(`Order #${orderToUpdate.id || ''} marked as ${newStatus} and stock deducted accurately!`);
        } catch (e: any) {
          console.error("Failed to update delivery status and record transaction:", e);
          toast.error("Failed to record inventory deduction: " + (e?.message || e));
        }
      }
      return;
    }

    // 2. Future dispatch chocolate order -> allow status update without premature stock deduction
    if (transition.action === 'status_only_future') {
      const updatedOrder = { ...orderToUpdate, status: newStatus, stockDeductionStatus: 'Pending' };
      const priceData = buildPriceFields(updatedOrder);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, stockDeductionStatus: 'Pending', totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          await updateDoc(doc(db, "orders", targetFireId), {
            status: newStatus,
            stockDeductionStatus: 'Pending',
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });
          const displayDispatch = formatStandardDateForDisplay(transition.dispatchDate, todayKolkataDate);
          toast.success(`Order #${orderToUpdate.id || ''} marked as ${newStatus}. Stock deduction remains scheduled for dispatch date (${displayDispatch}).`);
        } catch (e: any) {
          console.error("Failed to update delivery status for future dispatch:", e);
          toast.error("Failed to update delivery status: " + (e?.message || e));
        }
      }
      return;
    }

    // 3. Non-stock order (product / Self) -> update delivery status directly
    if (transition.action === 'status_only_non_stock') {
      const updatedOrder = { ...orderToUpdate, status: newStatus };
      const priceData = buildPriceFields(updatedOrder);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          await updateDoc(doc(db, "orders", targetFireId), {
            status: newStatus,
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });
          toast.success(`Order #${orderToUpdate.id || ''} marked as ${newStatus}.`);
        } catch (e: any) {
          console.error("Failed to update delivery status:", e);
          toast.error("Failed to update delivery status: " + (e?.message || e));
        }
      }
      return;
    }

    // 4. Reverting previously deducted dispatch back to In Process -> reverse stock deduction
    if (transition.action === 'reverse_deduction') {
      const revPrep = prepareDispatchReversal(
        orderToUpdate,
        dateWiseInventorySummary,
        inventoryTransactions,
        dynamicInventory
      );

      const updatedOrder = { ...orderToUpdate, status: newStatus, stockDeductionStatus: 'Pending' };
      const priceData = buildPriceFields(updatedOrder);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, stockDeductionStatus: 'Pending', totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, "orders", targetFireId), {
            status: newStatus,
            stockDeductionStatus: 'Pending',
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });

          if (revPrep.transactions && revPrep.transactions.length > 0) {
            revPrep.transactions.forEach(txn => {
              batch.set(doc(db, "inventory_transactions", txn.transactionId), txn);
            });
          }

          await batch.commit();
          toast.info(`Order #${orderToUpdate.id || ''} delivery status updated and stock deduction reversed.`);
        } catch (e: any) {
          console.error("Failed to reverse delivery status and stock:", e);
          toast.error("Failed to reverse stock deduction: " + (e?.message || e));
        }
      }
      return;
    }

    // 5. Reverting undeducted/future/non-stock Delivered order -> revert status cleanly without spurious reversal
    if (transition.action === 'revert_status_only') {
      const updatedOrder = { ...orderToUpdate, status: newStatus, stockDeductionStatus: 'Pending' };
      const priceData = buildPriceFields(updatedOrder);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, stockDeductionStatus: 'Pending', totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          await updateDoc(doc(db, "orders", targetFireId), {
            status: newStatus,
            stockDeductionStatus: 'Pending',
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });
          toast.info(`Order #${orderToUpdate.id || ''} delivery status updated to ${newStatus}.`);
        } catch (e: any) {
          console.error("Failed to update delivery status:", e);
          toast.error("Failed to update delivery status: " + (e?.message || e));
        }
      }
      return;
    }

    // Standard delivery update
    const updatedOrder = { ...orderToUpdate, status: newStatus };
    const priceData = buildPriceFields(updatedOrder);

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, status: newStatus, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));
    if (targetFireId) {
      try {
        await updateDoc(doc(db, "orders", targetFireId), {
          status: newStatus,
          totalOrderPrice: priceData.fullTotalPrice,
          itemSubtotal: priceData.fullChocolatePrice,
          calculatedDeliveryFee: priceData.fullDeliveryCharge
        });
      } catch (e: any) {
        console.error("Failed to update delivery status:", e);
        toast.error("Failed to update delivery status: " + (e?.message || e));
      }
    }
  };

  const handleOrderStatusUpdate = async (id: any, fireId: string, newOrderStatus: string) => {
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    // If order is cancelled and had stock deducted, reverse stock deduction
    if (newOrderStatus === 'cancelled' && isOrderStockAlreadyDeducted(orderToUpdate, inventoryTransactions, todayKolkataDate)) {
      const revPrep = prepareDispatchReversal(
        orderToUpdate,
        dateWiseInventorySummary,
        inventoryTransactions,
        dynamicInventory
      );

      const updatedOrder = { ...orderToUpdate, orderStatus: newOrderStatus, stockDeductionStatus: 'Cancelled' };
      const priceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);

      setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, orderStatus: newOrderStatus, stockDeductionStatus: 'Cancelled', totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));

      if (targetFireId) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, "orders", targetFireId), {
            orderStatus: newOrderStatus,
            stockDeductionStatus: 'Cancelled',
            totalOrderPrice: priceData.fullTotalPrice,
            itemSubtotal: priceData.fullChocolatePrice,
            calculatedDeliveryFee: priceData.fullDeliveryCharge
          });

          if (revPrep.transactions && revPrep.transactions.length > 0) {
            revPrep.transactions.forEach(txn => {
              batch.set(doc(db, "inventory_transactions", txn.transactionId), txn);
            });
          }

          await batch.commit();
          toast.info(`Order #${orderToUpdate.id || ''} cancelled and stock deduction safely reversed.`);
          return;
        } catch (e) {
          console.error("Failed to cancel order and reverse stock:", e);
        }
      }
    }

    const updatedOrder = { ...orderToUpdate, orderStatus: newOrderStatus };
    const priceData = calculatePriceInfo(updatedOrder.chocolate, updatedOrder.count, updatedOrder.discount, updatedOrder.isDeliveryFree, updatedOrder.paymentStatus, updatedOrder.category, customPricesMap, updatedOrder.manualDeliveryFee, updatedOrder.orderStatus, managedChocPricesMap, updatedOrder.pricingType, updatedOrder.manualProductPrice);

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, orderStatus: newOrderStatus, totalOrderPrice: priceData.fullTotalPrice, itemSubtotal: priceData.fullChocolatePrice, calculatedDeliveryFee: priceData.fullDeliveryCharge } : o));
    if (targetFireId) {
      try {
        await updateDoc(doc(db, "orders", targetFireId), {
          orderStatus: newOrderStatus,
          totalOrderPrice: priceData.fullTotalPrice,
          itemSubtotal: priceData.fullChocolatePrice,
          calculatedDeliveryFee: priceData.fullDeliveryCharge
        });
      } catch (e) {}
    }
  };

  const handleProcessTodaysDispatches = async () => {
    setIsProcessingDispatches(true);
    try {
      const eligibleOrders = orders.filter(o => {
        if (isOrderCancelled(o)) return false;
        if (o.role === 'Self') return false;
        if ((o.inventory || 'Inventory 1') !== selectedInventoryTab) return false;
        if (o.category === 'product') return false;
        if (o.status === 'Delivered' || o.stockDeductionStatus === 'Deducted') return false;
        
        const dDate = getOrderDispatchDate(o);
        return !isDateFuture(dDate, todayKolkataDate);
      });

      if (eligibleOrders.length === 0) {
        toast.info(`No pending dispatches scheduled for today (${todayKolkataDate}) in ${selectedInventoryTab}.`);
        return;
      }

      let processedCount = 0;
      const batch = writeBatch(db);
      const tempSummary = JSON.parse(JSON.stringify(dateWiseInventorySummary)) as OverallInventorySummary;
      const errors: string[] = [];

      for (const ord of eligibleOrders) {
        const validation = validateDispatchStock(ord, tempSummary, dynamicInventory);
        if (!validation.valid) {
          const details = validation.insufficientItems.map(i => `${i.chocolate} (Need ${i.required}, Available ${i.available})`).join(', ');
          errors.push(`Order #${ord.id || ord.fireId}: Insufficient ${details}`);
          continue;
        }

        const prep = prepareDispatchDeduction(ord, tempSummary, inventoryTransactions, dynamicInventory, todayKolkataDate);
        if (prep.success && prep.transactions && prep.transactions.length > 0) {
          if (ord.fireId) {
            batch.update(doc(db, "orders", ord.fireId), {
              status: 'Delivered',
              stockDeductionStatus: 'Deducted',
            });
          }
          prep.transactions.forEach(txn => {
            batch.set(doc(db, "inventory_transactions", txn.transactionId), txn);
            if (tempSummary.chocolates[txn.chocolate]) {
              tempSummary.chocolates[txn.chocolate].availableStock = tempSummary.chocolates[txn.chocolate].availableStock - txn.quantityDeducted;
            }
          });
          processedCount++;
        }
      }

      if (processedCount > 0) {
        await batch.commit();
        toast.success(`Successfully dispatched ${processedCount} orders and deducted chocolate stock!`);
      }

      if (errors.length > 0) {
        toast.error(`Could not dispatch ${errors.length} orders due to insufficient stock:\n` + errors.slice(0, 3).join('; ') + (errors.length > 3 ? ` (+${errors.length - 3} more)` : ''));
      }
    } catch (err: any) {
      console.error("Batch dispatch error:", err);
      toast.error("Failed to commit batch dispatches: " + (err?.message || err));
    } finally {
      setIsProcessingDispatches(false);
    }
  };

  const handleOrderTypeUpdate = async (id: any, fireId: string, newOrderType: string) => {
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, orderType: newOrderType } : o));
    if (targetFireId) {
      try {
        await updateDoc(doc(db, "orders", targetFireId), { orderType: newOrderType });
      } catch (e) {
        console.error("Failed to update orderType:", e);
      }
    }
  };

  const handleRoleUpdate = async (id: any, fireId: string, newRole: string) => {
    const orderToUpdate = orders.find(o => matchesOrderIdentity(o, id, fireId));
    if (!orderToUpdate) return;
    const targetFireId = fireId || orderToUpdate.fireId;

    setOrders(prev => prev.map(o => matchesOrderIdentity(o, id, fireId) ? { ...o, role: newRole } : o));
    if (targetFireId) {
      try {
        await updateDoc(doc(db, "orders", targetFireId), { role: newRole });
      } catch (e) {
        console.error("Failed to update role:", e);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    let newFormData = { ...formData, [name]: value };

    if (name === 'advanceAmount' || name === 'count' || name === 'discount' || name === 'chocolate' || name === 'manualDeliveryFee' || name === 'manualProductPrice') {

      const currentAdvance = name === 'advanceAmount' ? Number(value) : Number(formData.advanceAmount);
      const priceData = calculatePriceInfo(
        name === 'chocolate' ? value : formData.chocolate,
        name === 'count' ? value : formData.count,
        name === 'discount' ? value : formData.discount,
        formData.isDeliveryFree || formData.isChennai,
        formData.paymentStatus,
        formData.category,
        customPricesMap,
        name === 'manualDeliveryFee' ? value : formData.manualDeliveryFee,
        formData.orderStatus,
        managedChocPricesMap,
        formData.pricingType,
        name === 'manualProductPrice' ? value : formData.manualProductPrice
      );


      if (formData.fireId === null) {
        if (currentAdvance >= priceData.fullTotalPrice && priceData.fullTotalPrice > 0) {
          newFormData.paymentStatus = 'Full Paid';
        } else if (currentAdvance > 0) {
          newFormData.paymentStatus = 'Partially Paid';
        } else {
          newFormData.paymentStatus = 'Pending';
        }
      }
    }

    setFormData(newFormData);
  };

  const handleAddClick = (categoryOverride?: any) => {
    const category = (categoryOverride === 'chocolate' || categoryOverride === 'product')
      ? categoryOverride
      : (activeTab === 'dashboard2' ? 'product' : 'chocolate');

    const currentEmp = employees.find(e => 
      (employeeId && (e.fireId === employeeId || e.id === employeeId || e.employeeId === employeeId)) ||
      (loggedInName && (e.name === loggedInName || e.username === loggedInName))
    );
    const userDefaultOrderType = currentEmp?.defaultOrderType || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_orderType_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_orderType');
    const userDefaultRole = currentEmp?.defaultRole || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_role_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_role');
    const userDefaultInventory = currentEmp?.defaultInventory || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_inventory_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_inventory');

    const allowedList = getEmployeeAllowedOrderTypes(currentEmp);
    let initialOrderType = userDefaultOrderType || getOrderTypeName(orderTypes[0]) || "Sabi";
    if (role === 'Employee' && allowedList.length > 0 && !allowedList.some(t => t.toLowerCase() === initialOrderType.toLowerCase())) {
      initialOrderType = allowedList[0];
    }
    const initialRole = userDefaultRole || "Others";
    const initialInventory = (userDefaultInventory as 'Inventory 1' | 'Inventory 2') || "Inventory 1";

    setFormData({ id: null, fireId: null, name: "", shippingName: "", phone: "", orderDate: "", functionDate: "", deliveryDate: "", chocolate: "", count: "", address: "", status: "In Process", paymentStatus: "Pending", discount: 0, isDeliveryFree: false, isChennai: false, orderType: initialOrderType, role: initialRole, inventory: initialInventory, orderStatus: "image edited (not paid)", category, manualDeliveryFee: "", advanceAmount: "", manualProductPrice: "", pricingType: 'retail', location: "" });
    setStructuredAddr({ doorNo: "", street: "", city: "", district: "", state: "", pinCode: "" });
    setShowStructuredAddress(false);
    setChocolateRows([{ chocolate: "", count: "" }]);
    setProductRows([{ productName: "", quantity: "", price: "" }]);
    setOrderTypeOthersToggle(initialRole !== 'Self');
    setIsModalOpen(true);
  };

  const handleAddOrderFromNotification = async (n: any) => {
    const category = activeTab === 'dashboard2' ? 'product' : 'chocolate';
    const birthdayVal = n.birthdayDate ? parseDateToYYYYMMDD(n.birthdayDate) : "";

    try {
      const notifyDocRef = doc(db, 'daily_tasks_board', 'notifications');
      const updated = notifications.map(notif => notif.id === n.id ? { ...notif, read: true } : notif);
      await setDoc(notifyDocRef, { items: updated }, { merge: true });
    } catch (e) {
      console.error("Failed to mark notification as read:", e);
    }

    const currentEmp = employees.find(e => 
      (employeeId && (e.fireId === employeeId || e.id === employeeId || e.employeeId === employeeId)) ||
      (loggedInName && (e.name === loggedInName || e.username === loggedInName))
    );
    const userDefaultOrderType = currentEmp?.defaultOrderType || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_orderType_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_orderType');
    const userDefaultRole = currentEmp?.defaultRole || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_role_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_role');
    const userDefaultInventory = currentEmp?.defaultInventory || (currentEmp?.fireId ? localStorage.getItem(`sabi_default_inventory_${currentEmp.fireId}`) : null) || localStorage.getItem('user_default_inventory');

    const notifAllowedList = getEmployeeAllowedOrderTypes(currentEmp);
    let initialOrderType = userDefaultOrderType || getOrderTypeName(orderTypes[0]) || "Sabi";
    if (role === 'Employee' && notifAllowedList.length > 0 && !notifAllowedList.some(t => t.toLowerCase() === initialOrderType.toLowerCase())) {
      initialOrderType = notifAllowedList[0];
    }
    const initialRole = userDefaultRole || "Others";
    const initialInventory = (userDefaultInventory as 'Inventory 1' | 'Inventory 2') || "Inventory 1";

    setFormData({
      id: null,
      fireId: null,
      name: n.cardTitle || "",
      shippingName: "",
      phone: n.phoneNumber || "",
      orderDate: "",
      functionDate: birthdayVal || "",
      deliveryDate: birthdayVal || "",
      chocolate: "",
      count: n.chocolateCount || "",
      address: n.comments || "",
      status: "In Process",
      paymentStatus: "Pending",
      discount: 0,
      isDeliveryFree: false,
      isChennai: false,
      orderType: initialOrderType,
      role: initialRole,
      inventory: initialInventory,
      orderStatus: "image edited (not paid)",
      category,
      manualDeliveryFee: "",
      advanceAmount: "",
      manualProductPrice: "",
      pricingType: 'retail',
      location: ""
    });
    if (n.comments) {
      setStructuredAddr(parseAddressToStructured(n.comments));
    } else {
      setStructuredAddr({ doorNo: "", street: "", city: "", district: "", state: "", pinCode: "" });
    }
    setShowStructuredAddress(false);
    setChocolateRows([{ chocolate: "", count: String(n.chocolateCount || "") }]);
    setOrderTypeOthersToggle(initialRole !== 'Self');
    setIsModalOpen(true);
  };


  const handleEditClick = (order: any) => {
    const fallbackRole = order.orderType === 'Self' ? 'Self' : 'Others';
    const currentRole = order.role || fallbackRole;
    const orderCat = order.category || (activeTab === 'dashboard2' ? 'product' : 'chocolate');
    setFormData({
      ...order,
      shippingName: order.shippingName || "",
      fireId: order.fireId, // 🟢 IMPORTANT: Ithu thaan edit aaga use aagum
      id: order.id,
      orderDate: order.orderDate ? parseDateToYYYYMMDD(order.orderDate) : (order.functionDate ? parseDateToYYYYMMDD(order.functionDate) : ""),
      functionDate: order.functionDate ? parseDateToYYYYMMDD(order.functionDate) : "",
      deliveryDate: parseDateToYYYYMMDD(order.dispatchDate || order.deliveryDate || order.functionDate || order.orderDate || ""),
      address: order.address || "",
      discount: order.discount || 0,
      isDeliveryFree: order.isDeliveryFree || false,
      isChennai: order.isChennai || false,
      orderType: order.orderType || "Thaaru",
      role: currentRole,
      inventory: order.inventory || "Inventory 1",
      orderStatus: order.orderStatus || "image edited (not paid)",
      category: orderCat,
      manualDeliveryFee: order.manualDeliveryFee || "",
      advanceAmount: order.advanceAmount || "",
      manualProductPrice: order.manualProductPrice || "",
      pricingType: order.pricingType || 'retail'
    });

    if (order.addressDetails) {
      setStructuredAddr({
        doorNo: order.addressDetails.doorNo || "",
        street: order.addressDetails.street || "",
        city: order.addressDetails.city || "",
        district: order.addressDetails.district || "",
        state: order.addressDetails.state || "",
        pinCode: order.addressDetails.pinCode || ""
      });
    } else if (order.address) {
      setStructuredAddr(parseAddressToStructured(order.address));
    } else {
      setStructuredAddr({ doorNo: "", street: "", city: "", district: "", state: "", pinCode: "" });
    }
    setShowStructuredAddress(false);

    // Populate chocolateRows by splitting chocolate and count values
    const chocs = String(order.chocolate || "").split(',').map(c => c.trim()).filter(Boolean);
    const counts = String(order.count || "").split(',').map(c => c.trim()).filter(Boolean);
    const rows = chocs.map((choc, idx) => ({
      chocolate: choc,
      count: counts[idx] !== undefined ? counts[idx] : (counts[0] || "")
    }));
    setChocolateRows(rows.length > 0 ? rows : [{ chocolate: "", count: "" }]);

    // Populate productRows for product category orders
    if (orderCat === 'product') {
      if (order.products && Array.isArray(order.products) && order.products.length > 0) {
        const pRows = order.products.map((p: any) => ({
          productName: p.productName || p.name || "",
          quantity: String(p.quantity ?? "1"),
          price: String(p.price ?? "")
        }));
        setProductRows(pRows);
      } else {
        const pRows = chocs.map((c, idx) => ({
          productName: c,
          quantity: counts[idx] !== undefined ? counts[idx] : (counts[0] || "1"),
          price: String(order.manualProductPrice || "")
        }));
        setProductRows(pRows.length > 0 ? pRows : [{ productName: "", quantity: "", price: "" }]);
      }
    } else {
      setProductRows([{ productName: "", quantity: "", price: "" }]);
    }

    setOrderTypeOthersToggle(currentRole === 'Others');
    setIsModalOpen(true);
  };

  const handlePreviewClick = (order: any) => {
    setPreviewData({ ...order, orderDate: order.orderDate || order.functionDate });
    setIsPreviewOpen(true);
  };

  const logActivity = async (action: string, module: string = '') => {
    try {
      await addDoc(collection(db, "activity_logs"), {
        action,
        module,
        performedBy: loggedInName || 'Unknown',
        username: loggedInName || 'Unknown',
        role: role || 'Unknown',
        timestamp: Date.now()
      });
    } catch (e) { console.error("logActivity error:", e); }
  };

  const handleDeleteClick = async (id: any, fireId?: string) => {
    if (window.confirm("Are you sure you want to delete this record?")) {
      const order = orders.find(o => matchesOrderIdentity(o, id, fireId));
      if (order) {
        try {
          const trashOrder = {
            ...order,
            deletedAt: Date.now(),
            deletedBy: role ? `${role} (${loggedInName})` : loggedInName
          };
          const originalFireId = order.fireId;
          const originalOrderData = { ...order };
          delete (originalOrderData as any).fireId;

          delete (trashOrder as any).fireId;
          const trashRef = await addDoc(collection(db, "trash_orders"), trashOrder);
          const trashFireId = trashRef.id;

          // Revert inventory deductions if any existed for this order
          const existingTxns = inventoryTransactions.filter(t => String(t.orderId) === String(order.id) || t.orderFireId === originalFireId);
          for (const tx of existingTxns) {
            if (tx.stockDeductionStatus === 'Deducted') {
              try {
                await updateDoc(doc(db, "inventory_transactions", tx.transactionId), {
                  stockDeductionStatus: 'Cancelled',
                  cancelledAt: new Date().toISOString()
                });
              } catch (e) {}
            }
          }

          await deleteDoc(doc(db, "orders", originalFireId));
          setSelectedOrders(selectedOrders.filter(selectedId => selectedId !== id));
          logActivity(`Deleted Order: ${order.name} (${order.chocolate || 'Product'} x${order.count})`,
            order.category === 'product' ? 'Order Management (Products)' : 'Order Management (Chocolates)');

          // Track in local undo stack
          undoStackRef.current.push({
            type: 'DELETE_ORDER',
            undo: async () => {
              await setDoc(doc(db, "orders", originalFireId), originalOrderData);
              await deleteDoc(doc(db, "trash_orders", trashFireId));
              for (const tx of existingTxns) {
                if (tx.stockDeductionStatus === 'Deducted') {
                  try {
                    await updateDoc(doc(db, "inventory_transactions", tx.transactionId), {
                      stockDeductionStatus: 'Deducted'
                    });
                  } catch (e) {}
                }
              }
              logActivity(`Restored Order: ${order.name}`, 'Trash Bin');
            },
            redo: async () => {
              const trashOrder = {
                ...originalOrderData,
                deletedAt: Date.now(),
                deletedBy: role ? `${role} (${loggedInName})` : loggedInName
              };
              delete (trashOrder as any).fireId;
              await setDoc(doc(db, "trash_orders", trashFireId), trashOrder);
              await deleteDoc(doc(db, "orders", originalFireId));
              logActivity(`Deleted Order: ${order.name} via Redo`, order.category === 'product' ? 'Order Management (Products)' : 'Order Management (Chocolates)');
            }
          });
          redoStackRef.current = [];

          toast.success("Order moved to trash", {
            action: {
              label: "Undo",
              onClick: async () => {
                try {
                  await setDoc(doc(db, "orders", originalFireId), originalOrderData);
                  await deleteDoc(doc(db, "trash_orders", trashFireId));
                  toast.success("Order restored successfully!");
                  logActivity(`Restored Order: ${order.name}`, 'Trash Bin');
                } catch (err) {
                  console.error("Undo restore failed:", err);
                  toast.error("Failed to restore order.");
                }
              }
            }
          });
        } catch (err) {
          console.error("Failed to copy order to trash:", err);
        }
      }
    }
  };

  const handleRestoreTrashOrder = async (order: any) => {
    try {
      const restoredOrder = { ...order };
      const trashFireId = restoredOrder.fireId;
      delete restoredOrder.deletedAt;
      delete restoredOrder.deletedBy;
      delete restoredOrder.fireId;

      await addDoc(collection(db, "orders"), restoredOrder);
      await deleteDoc(doc(db, "trash_orders", trashFireId));
      logActivity(`Restored Order from Trash: ${order.name} (${order.chocolate || 'Product'})`,
        order.category === 'product' ? 'Order Management (Products)' : 'Order Management (Chocolates)');
    } catch (err) {
      console.error("Restore failed:", err);
    }
  };

  const handleUndoActivity = async (log: any) => {
    const action = (log.action || '').toLowerCase();
    const actionStr = log.action || '';

    try {
      // 1. UNDO DELETED ORDER
      if (action.startsWith('deleted order:')) {
        const parts = actionStr.replace(/Deleted Order:\s*/i, '').split(' (');
        const customerName = parts[0]?.trim();

        const matchingTrash = trashOrders.find(t => t.name?.trim() === customerName);
        if (matchingTrash) {
          await handleRestoreTrashOrder(matchingTrash);
          toast.success(`Restored deleted order for "${customerName}"`);
          logActivity(`Undid Action: Restored Deleted Order for ${customerName}`, 'Platform History');
        } else {
          toast.error("Could not find this order in the Trash Bin");
        }
        return;
      }

      // 2. UNDO ADDED NEW ORDER
      if (action.startsWith('added new order:')) {
        const parts = actionStr.replace(/Added New Order:\s*/i, '').split(' (');
        const customerName = parts[0]?.trim();

        const matchingOrder = orders.find(o => o.name?.trim() === customerName);
        if (matchingOrder) {
          const trashOrder = {
            ...matchingOrder,
            deletedAt: Date.now(),
            deletedBy: localStorage.getItem('loggedInName') || 'System'
          };
          const trashFireId = matchingOrder.fireId;
          delete (trashOrder as any).fireId;

          await addDoc(collection(db, "trash_orders"), trashOrder);
          await deleteDoc(doc(db, "orders", trashFireId));

          toast.success(`Removed added order for "${customerName}" (moved to Trash)`);
          logActivity(`Undid Action: Removed Added Order for ${customerName}`, 'Platform History');
        } else {
          toast.error("Could not find the added order (it may have already been deleted)");
        }
        return;
      }

      // 3. UNDO ADDED PRODUCT
      if (action.startsWith('added new product:')) {
        const parts = actionStr.replace(/Added New Product:\s*/i, '').split(' (');
        const productName = parts[0]?.trim();

        const matchingProd = customProducts.find(p => p.name?.trim() === productName);
        if (matchingProd) {
          await deleteDoc(doc(db, "products", matchingProd.fireId));
          toast.success(`Deleted added product "${productName}"`);
          logActivity(`Undid Action: Deleted Added Product "${productName}"`, 'Platform History');
        } else {
          toast.error("Product not found in database");
        }
        return;
      }

      // 4. UNDO DELETED PRODUCT
      if (action.startsWith('deleted product:')) {
        const productName = actionStr.replace(/Deleted Product:\s*/i, '').trim();

        const prevLog = activityLogs.find(l =>
          (l.action || '').toLowerCase().includes(productName.toLowerCase()) &&
          (l.action || '').toLowerCase().includes('₹')
        );

        let price = 0;
        if (prevLog) {
          const matchPrice = (prevLog.action || '').match(/₹([\d.]+)/);
          if (matchPrice) price = parseFloat(matchPrice[1]);
        }

        if (price > 0) {
          await addDoc(collection(db, "products"), {
            name: productName,
            price: price,
            createdAt: new Date().toISOString()
          });
          toast.success(`Restored deleted product "${productName}" with price ₹${price}`);
          logActivity(`Undid Action: Restored Deleted Product "${productName}"`, 'Platform History');
        } else {
          toast.error(`Could not retrieve price for "${productName}" to restore it.`);
        }
        return;
      }

      // 5. UNDO ADDED CHOCOLATE
      if (action.startsWith('added chocolate:')) {
        const parts = actionStr.replace(/Added Chocolate:\s*/i, '').split(' (');
        const chocName = parts[0]?.trim();

        const matchingChoc = managedChocolates.find(c => c.name?.trim() === chocName);
        if (matchingChoc) {
          await deleteDoc(doc(db, "managed_chocolates", matchingChoc.fireId));
          toast.success(`Deleted added chocolate "${chocName}"`);
          logActivity(`Undid Action: Deleted Added Chocolate "${chocName}"`, 'Platform History');
        } else {
          toast.error("Chocolate not found in database");
        }
        return;
      }

      // 6. UNDO DELETED CHOCOLATE
      if (action.startsWith('deleted chocolate:')) {
        const chocName = actionStr.replace(/Deleted Chocolate:\s*/i, '').trim();

        const prevLog = activityLogs.find(l =>
          (l.action || '').toLowerCase().includes(chocName.toLowerCase()) &&
          (l.action || '').toLowerCase().includes('r:₹')
        );

        let retail = 0;
        let wholesale = 0;
        if (prevLog) {
          const matchPrices = (prevLog.action || '').match(/R:₹([\d.]+)\s+W:₹([\d.]+)/);
          if (matchPrices) {
            retail = parseFloat(matchPrices[1]);
            wholesale = parseFloat(matchPrices[2]);
          }
        }

        if (retail > 0 && wholesale > 0) {
          await addDoc(collection(db, "managed_chocolates"), {
            name: chocName,
            retailPrice: retail,
            wholesalePrice: wholesale,
            createdAt: new Date().toISOString()
          });
          toast.success(`Restored deleted chocolate "${chocName}" (R:₹${retail} W:₹${wholesale})`);
          logActivity(`Undid Action: Restored Deleted Chocolate "${chocName}"`, 'Platform History');
        } else {
          toast.error(`Could not retrieve pricing details for "${chocName}" to restore it.`);
        }
        return;
      }

      toast.info("This action type cannot be automatically undone.");
    } catch (err) {
      console.error("Revert failed:", err);
      toast.error("Failed to undo this action");
    }
  };

  useEffect(() => {
    const handleGlobalKeyDown = async (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        // Allow native undo/redo to work in text boxes/inputs
        return;
      }

      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const isZ = e.key.toLowerCase() === 'z';
      const isY = e.key.toLowerCase() === 'y';

      // 1. Check REDO shortcut: Ctrl + Shift + Z OR Ctrl + Y
      if ((isCtrlOrCmd && e.shiftKey && isZ) || (isCtrlOrCmd && isY)) {
        e.preventDefault();

        // If Daily Tasks is active, dispatch redo event
        if (activeTab === 'daily_tasks') {
          const event = new CustomEvent('sabi-daily-tasks-redo');
          window.dispatchEvent(event);
          return;
        }

        if (redoStackRef.current.length > 0) {
          const lastAction = redoStackRef.current.pop();
          if (lastAction) {
            toast.loading("Redoing last action...", { id: "global-redo" });
            try {
              await lastAction.redo();
              undoStackRef.current.push(lastAction);
              if (undoStackRef.current.length > 20) {
                undoStackRef.current.shift();
              }
              toast.success("Action redone successfully!", { id: "global-redo" });
            } catch (err) {
              console.error("Redo failed:", err);
              toast.error("Failed to redo last action", { id: "global-redo" });
            }
          }
        } else {
          toast.info("No recent actions found to redo", { id: "global-redo" });
        }
        return;
      }

      // 2. Check UNDO shortcut: Ctrl + Z (without Shift)
      if (isCtrlOrCmd && !e.shiftKey && isZ) {
        e.preventDefault();

        // If Daily Tasks is active, dispatch undo event
        if (activeTab === 'daily_tasks') {
          const event = new CustomEvent('sabi-daily-tasks-undo');
          window.dispatchEvent(event);
          return;
        }

        if (undoStackRef.current.length > 0) {
          const lastAction = undoStackRef.current.pop();
          if (lastAction) {
            toast.loading("Undoing last action...", { id: "global-undo" });
            try {
              await lastAction.undo();
              redoStackRef.current.push(lastAction);
              if (redoStackRef.current.length > 20) {
                redoStackRef.current.shift();
              }
              toast.success("Action undone successfully!", { id: "global-undo" });
            } catch (err) {
              console.error("Undo failed:", err);
              toast.error("Failed to undo last action", { id: "global-undo" });
            }
          }
        } else {
          // Filter logs starting with 'deleted'
          const deleteLogs = activityLogs.filter(log =>
            (log.action || '').toLowerCase().startsWith('deleted ')
          );

          if (deleteLogs.length > 0) {
            // Sort by timestamp desc to find the most recent deletion log
            const sortedDeletes = [...deleteLogs].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            const lastDeleteLog = sortedDeletes[0];

            toast.loading("Undoing last deleted item...", { id: "global-undo" });
            try {
              await handleUndoActivity(lastDeleteLog);
              toast.success("Last deletion undone successfully!", { id: "global-undo" });
            } catch (err) {
              toast.error("Failed to undo last deletion", { id: "global-undo" });
            }
          } else {
            toast.info("No recent actions found to undo", { id: "global-undo" });
          }
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [activityLogs, trashOrders, orders, customProducts, managedChocolates, activeTab]);

  // Keep table scrolled to the leftmost (Serial Number) column by default in RTL container
  useEffect(() => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollLeft = -tableContainerRef.current.scrollWidth;
    }
  }, [sortedDashboardOrders, currentPage]);

  const handleDeleteTrashOrderPermanently = async (fireId: string) => {
    const orderToDelete = trashOrders.find(t => t.fireId === fireId);
    if (!orderToDelete) return;

    if (window.confirm(`Are you sure you want to permanently delete this record from Trash? This cannot be undone.`)) {
      try {
        const originalTrashData = { ...orderToDelete };
        delete (originalTrashData as any).fireId;

        await deleteDoc(doc(db, "trash_orders", fireId));
        logActivity(`Permanently Deleted Order from Trash: ${orderToDelete.name}`, 'Trash Bin');

        // Register action on local undo stack for Ctrl + Z / Cmd + Z support
        undoStackRef.current.push({
          type: 'PERMANENT_DELETE_TRASH_ORDER',
          undo: async () => {
            await setDoc(doc(db, "trash_orders", fireId), originalTrashData);
            logActivity(`Undid Action: Restored Permanent Deleted Order to Trash: ${orderToDelete.name}`, 'Trash Bin');
          },
          redo: async () => {
            await deleteDoc(doc(db, "trash_orders", fireId));
            logActivity(`Redid Action: Permanently Deleted Order from Trash: ${orderToDelete.name}`, 'Trash Bin');
          }
        });
        redoStackRef.current = [];

        toast.success(`Permanently deleted order for ${orderToDelete.name}. Press Ctrl+Z to undo.`);
      } catch (err) {
        console.error("Permanent deletion failed:", err);
        toast.error("Failed to delete order permanently");
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingOrder) return;
    setIsSavingOrder(true);

    const priceData = calculatePriceInfo(formData.chocolate, formData.count, formData.discount, formData.isDeliveryFree || formData.isChennai, formData.paymentStatus, formData.category, customPricesMap, formData.manualDeliveryFee, formData.orderStatus, managedChocPricesMap, formData.pricingType, formData.manualProductPrice);

    const rawAdvance = Number(formData.advanceAmount) || 0;
    const finalPaymentStatus = formData.paymentStatus || 'Pending';

    const rawDispatchDate = formData.deliveryDate !== undefined ? formData.deliveryDate : ((formData as any).dispatchDate || "");
    const stdDispatchDate = parseDateToStandard(rawDispatchDate) || "";
    const displayDispatchDate = formatToDisplayDate(rawDispatchDate);

    const formattedOrder: any = {
      ...formData,
      inventory: formData.inventory || "Inventory 1",
      phone: formatPhoneNumber(formData.phone),
      orderDate: formatToDisplayDate(formData.orderDate) || formatToDisplayDate(formData.functionDate) || displayDispatchDate || "",
      functionDate: formatToDisplayDate(formData.functionDate) || "",
      deliveryDate: displayDispatchDate || "",
      dispatchDate: displayDispatchDate || stdDispatchDate || "",
      address: formData.address ? String(formData.address).trim() : "",
      addressDetails: (structuredAddr && (structuredAddr.doorNo || structuredAddr.street || structuredAddr.city || structuredAddr.district || structuredAddr.state || structuredAddr.pinCode)) ? structuredAddr : ((formData as any).addressDetails || null),
      discount: Number(formData.discount) || 0,
      manualDeliveryFee: Number(formData.manualDeliveryFee) || 0,
      advanceAmount: rawAdvance,
      manualProductPrice: Number(formData.manualProductPrice) || 0,
      paymentStatus: finalPaymentStatus,

      isDeliveryFree: Boolean(formData.isDeliveryFree || formData.isChennai),
      isChennai: Boolean(formData.isChennai),
      totalOrderPrice: priceData.fullTotalPrice || 0,
      itemSubtotal: priceData.fullChocolatePrice || 0,
      calculatedDeliveryFee: priceData.fullDeliveryCharge || 0
    };

    // For product-category orders with multi-product rows, attach products array
    if (formData.category === 'product' && productRows.length > 0) {
      const validRows = productRows.filter(r => r.productName.trim());
      if (validRows.length > 0) {
        formattedOrder.products = validRows.map(r => ({
          productName: r.productName.trim(),
          quantity: Number(r.quantity) || 0,
          price: Number(r.price) || 0,
          productId: customProducts.find(p => p.name?.trim().toLowerCase() === r.productName.trim().toLowerCase())?.fireId || ''
        }));
      }
    }

    // Determine whether this order is for current date (<= today) or future (> today)
    const isFutureOrder = stdDispatchDate ? isDateFuture(stdDispatchDate, todayKolkataDate) : false;
    formattedOrder.stockDeductionStatus = isFutureOrder ? 'Pending' : 'Deducted';

    try {
      const moduleName = (formData.category === 'product') ? 'Order Management (Products)' : 'Order Management (Chocolates)';
      if (formData.fireId) {
        const previousOrder = orders.find(o => matchesOrderIdentity(o, formData.id, formData.fireId));
        const { fireId, ...dataToUpdate } = formattedOrder;

        // 🛠️ Automatic-a undefined error-a thadukkum code (deep clean)
        const cleanOrderData = (obj: any): any => {
          if (Array.isArray(obj)) {
            return obj.map(cleanOrderData).filter(item => item !== undefined);
          } else if (obj !== null && typeof obj === 'object') {
            const res: Record<string, any> = {};
            for (const [k, v] of Object.entries(obj)) {
              if (v !== undefined) {
                res[k] = cleanOrderData(v);
              }
            }
            return res;
          }
          return obj;
        };

        const sanitizedDataToUpdate = cleanOrderData(dataToUpdate);
        await setDoc(doc(db, "orders", formData.fireId), sanitizedDataToUpdate, { merge: true });

        // Synchronize inventory transaction audit trail for chocolate orders
        if (formattedOrder.category !== 'product' && formattedOrder.chocolate && formattedOrder.role !== 'Self') {
          if (isFutureOrder) {
            // Revert deduction if order was changed to a future date
            const existingTxns = inventoryTransactions.filter(t => String(t.orderId) === String(formData.id) || t.orderFireId === formData.fireId);
            for (const tx of existingTxns) {
              if (tx.stockDeductionStatus === 'Deducted') {
                try {
                  await updateDoc(doc(db, "inventory_transactions", tx.transactionId), {
                    stockDeductionStatus: 'Pending',
                    reversedAt: new Date().toISOString()
                  });
                } catch (e) {}
              }
            }
          } else {
            // Deduct for current date order
            const items = getOrderChocolateItems(formattedOrder, dynamicInventory);
            for (const item of items) {
              const txnId = `txn_${formData.id || formData.fireId}_${item.normalizedName.replace(/\s+/g, '_')}`;
              const txnDoc = {
                transactionId: txnId,
                orderId: formData.id || formData.fireId,
                orderFireId: formData.fireId,
                orderSerial: formData.id ? `SR${String(formData.id).padStart(4, '0')}` : undefined,
                productName: item.normalizedName,
                chocolate: item.normalizedName,
                orderQuantity: item.quantity,
                quantityDeducted: item.quantity,
                dispatchDate: stdDispatchDate,
                actualDispatchTimestamp: new Date().toISOString(),
                dispatchStatus: 'Delivered',
                stockDeductionStatus: 'Deducted',
                transactionType: 'Dispatch Deduction',
                inventory: formattedOrder.inventory || 'Inventory 1',
                createdAt: new Date().toISOString()
              };
              try {
                await setDoc(doc(db, "inventory_transactions", txnId), txnDoc);
              } catch (e) {}
            }
          }
        }

        // Fire-and-forget: logActivity is non-critical
        logActivity(`Edited Order: ${formData.name} (${formData.chocolate || 'Product'} x${formData.count})`, moduleName);
        toast.success("Order updated successfully!");

        // Track in local undo stack
        if (previousOrder) {
          undoStackRef.current.push({
            type: 'EDIT_ORDER',
            undo: async () => {
              const restored = { ...previousOrder };
              const fid = restored.fireId;
              delete restored.fireId;
              const sanitizedRestored = cleanOrderData(restored);
              await setDoc(doc(db, "orders", fid), sanitizedRestored);
              logActivity(`Restored Order: ${previousOrder.name} (${previousOrder.chocolate || 'Product'} x${previousOrder.count})`, moduleName);
            },
            redo: async () => {
              const updatedData = { ...formattedOrder };
              const fid = formData.fireId;
              delete (updatedData as any).fireId;
              const sanitizedRedo = cleanOrderData(updatedData);
              await setDoc(doc(db, "orders", fid), sanitizedRedo);
              logActivity(`Edited Order: ${formData.name} (${formData.chocolate || 'Product'} x${formData.count}) via Redo`, moduleName);
            }
          });
          redoStackRef.current = [];
        }
      } else {
        const nextId = await getNextSequentialOrderId(db, orders);
        formattedOrder.id = nextId;
        delete formattedOrder.fireId;

        const cleanOrderData = (obj: any): any => {
          if (Array.isArray(obj)) {
            return obj.map(cleanOrderData).filter(item => item !== undefined);
          } else if (obj !== null && typeof obj === 'object') {
            const res: Record<string, any> = {};
            for (const [k, v] of Object.entries(obj)) {
              if (v !== undefined) {
                res[k] = cleanOrderData(v);
              }
            }
            return res;
          }
          return obj;
        };
        const sanitizedFormattedOrder = cleanOrderData(formattedOrder);

        const newDocRef = await addDoc(collection(db, "orders"), sanitizedFormattedOrder);

        // Record immediate deduction in inventory transactions for current date chocolate orders
        if (!isFutureOrder && formattedOrder.category !== 'product' && formattedOrder.chocolate && formattedOrder.role !== 'Self') {
          const items = getOrderChocolateItems(formattedOrder, dynamicInventory);
          for (const item of items) {
            const txnId = `txn_${nextId}_${item.normalizedName.replace(/\s+/g, '_')}`;
            const txnDoc = {
              transactionId: txnId,
              orderId: nextId,
              orderFireId: newDocRef.id,
              orderSerial: `SR${String(nextId).padStart(4, '0')}`,
              productName: item.normalizedName,
              chocolate: item.normalizedName,
              orderQuantity: item.quantity,
              quantityDeducted: item.quantity,
              dispatchDate: stdDispatchDate,
              actualDispatchTimestamp: new Date().toISOString(),
              dispatchStatus: 'Delivered',
              stockDeductionStatus: 'Deducted',
              transactionType: 'Dispatch Deduction',
              inventory: formattedOrder.inventory || 'Inventory 1',
              createdAt: new Date().toISOString()
            };
            try {
              await setDoc(doc(db, "inventory_transactions", txnId), txnDoc);
            } catch (e) {}
          }
        }

        // Fire-and-forget: logActivity is non-critical
        logActivity(`Added New Order: ${formData.name} (${formData.chocolate || 'Product'} x${formData.count})`, moduleName);
        toast.success("Order added successfully!");

        // Track in local undo stack
        undoStackRef.current.push({
          type: 'ADD_ORDER',
          undo: async () => {
            await deleteDoc(doc(db, "orders", newDocRef.id));
            logActivity(`Undid Action: Removed Added Order: ${formData.name}`, moduleName);
          },
          redo: async () => {
            const addedOrder = { ...formattedOrder };
            delete (addedOrder as any).fireId;
            Object.keys(addedOrder).forEach(key => addedOrder[key] === undefined && delete addedOrder[key]);
            await setDoc(doc(db, "orders", newDocRef.id), addedOrder);
            logActivity(`Added New Order: ${formData.name} (${formData.chocolate || 'Product'} x${formData.count}) via Redo`, moduleName);
          }
        });
        redoStackRef.current = [];
      }

      // Close modal and reset form immediately after main DB write
      setIsModalOpen(false);
      setFormData({ id: null as any, fireId: null as any, name: "", shippingName: "", phone: "", orderDate: "", functionDate: "", deliveryDate: "", chocolate: "", count: "", address: "", status: "In Process", paymentStatus: "Pending", discount: 0, isDeliveryFree: false, isChennai: false, orderType: getOrderTypeName(orderTypes[0]) || "Sabi", role: "Others", orderStatus: "image edited (not paid)", category: activeTab === 'dashboard2' ? 'product' : 'chocolate', manualDeliveryFee: "", advanceAmount: "", manualProductPrice: "", pricingType: 'retail', inventory: "Inventory 1", location: "" });
      setStructuredAddr({ doorNo: "", street: "", city: "", district: "", state: "", pinCode: "" });
      setShowStructuredAddress(false);

      // Fire-and-forget: Board card auto-move is non-critical
      if (formData.phone) {
        const normalizePhoneStr = (p: string) => {
          if (!p) return "";
          const digits = p.replace(/\D/g, '');
          return digits.length >= 10 ? digits.slice(-10) : digits;
        };
        const normInput = normalizePhoneStr(formData.phone);

        if (normInput) {
          const updatedLists = boardLists.map(l => ({ ...l, cards: [...l.cards] }));
          const printList = updatedLists.find(l => l.title.trim().toLowerCase() === 'forward to print');

          if (printList && printList.cards && printList.cards.length > 0) {
            const matchingCards = printList.cards.filter((c: any) => normalizePhoneStr(c.phoneNumber) === normInput);
            if (matchingCards.length > 0) {
              printList.cards = printList.cards.filter((c: any) => normalizePhoneStr(c.phoneNumber) !== normInput);
              const completedList = updatedLists.find(l => l.title.trim().toLowerCase() === 'order completed');
              const cardsToMove = matchingCards.map((c: any) => ({ ...c, status: 'Order Completed' }));

              if (completedList) {
                if (!completedList.cards) completedList.cards = [];
                completedList.cards.push(...cardsToMove);
              } else {
                if (!updatedLists[0].cards) updatedLists[0].cards = [];
                updatedLists[0].cards.push(...cardsToMove);
              }

              const boardDocRef = doc(db, 'daily_tasks_board', 'board_data');
              // Don't await — fire-and-forget
              setDoc(boardDocRef, { lists: updatedLists, updatedAt: new Date().toISOString() }, { merge: true }).catch(e => console.error('Board update error:', e));
            }
          }
        }
      }

    } catch (err) {
      console.error("Error saving:", err);
      toast.error("Failed to save order. Please check console.");
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.boxCount || !invForm.itemsPerBox) return alert("Please fill all fields");

    const entryData = {
      date: invForm.date || "",
      chocolate: invForm.chocolate,
      boxCount: Number(invForm.boxCount),
      itemsPerBox: Number(invForm.itemsPerBox),
      totalChocolates: Number(invForm.boxCount) * Number(invForm.itemsPerBox),
      type: "Purchase",
      inventory: invForm.inventory || "Inventory 1",
      address: invForm.address ? String(invForm.address).trim() : ""
    };

    const currentUserName = loggedInName || username || localStorage.getItem('loggedInName') || 'Admin';
    const nowIso = new Date().toISOString();
    const nowDateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const nowTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    try {
      if (editInvId) {
        const existingLog = inventoryLogs.find(l => l.fireId === editInvId);
        const changeNotes: string[] = [];
        if (existingLog) {
          if (existingLog.date !== entryData.date) changeNotes.push(`Date: ${existingLog.date || 'None'} → ${entryData.date}`);
          if (existingLog.chocolate !== entryData.chocolate) changeNotes.push(`Chocolate: ${existingLog.chocolate} → ${entryData.chocolate}`);
          if (Number(existingLog.boxCount) !== entryData.boxCount) changeNotes.push(`Boxes: ${existingLog.boxCount} → ${entryData.boxCount}`);
          if (Number(existingLog.itemsPerBox) !== entryData.itemsPerBox) changeNotes.push(`Items/Box: ${existingLog.itemsPerBox} → ${entryData.itemsPerBox}`);
          if (Number(existingLog.totalChocolates) !== entryData.totalChocolates) changeNotes.push(`Total: ${existingLog.totalChocolates} → ${entryData.totalChocolates}`);
          if (existingLog.inventory !== entryData.inventory) changeNotes.push(`Inventory: ${existingLog.inventory} → ${entryData.inventory}`);
          if (existingLog.address !== entryData.address) changeNotes.push(`Address: ${existingLog.address || 'None'} → ${entryData.address || 'None'}`);
        }
        const historyItem = {
          action: "Edited Entry",
          userName: currentUserName,
          timestamp: nowIso,
          dateDisplay: nowDateStr,
          timeDisplay: nowTimeStr,
          details: changeNotes.length > 0 ? changeNotes.join('; ') : "Updated entry details"
        };
        const updatedHistory = [historyItem, ...(existingLog?.history || [])];
        const dataToSave = { ...entryData, history: updatedHistory };

        await updateDoc(doc(db, "inventory", editInvId), dataToSave);
        setInventoryLogs(prev => prev.map(log => log.fireId === editInvId ? { ...log, ...dataToSave } : log));
        setEditInvId(null);
        logActivity(`Edited Inventory: ${invForm.chocolate} (${invForm.boxCount} boxes x ${invForm.itemsPerBox}) by ${currentUserName}`, 'Inventories');
      } else {
        const historyItem = {
          action: "Created Entry",
          userName: currentUserName,
          timestamp: nowIso,
          dateDisplay: nowDateStr,
          timeDisplay: nowTimeStr,
          details: `Added ${entryData.boxCount} boxes x ${entryData.itemsPerBox} items = ${entryData.totalChocolates} pcs`
        };
        const dataToSave = {
          ...entryData,
          history: [historyItem],
          timestamp: Date.now()
        };
        const fireId = Date.now().toString();
        setInventoryLogs(prev => [{ fireId, ...dataToSave }, ...prev]);
        await addDoc(collection(db, "inventory"), dataToSave);
        logActivity(`Added Inventory: ${invForm.chocolate} (${invForm.boxCount} boxes x ${invForm.itemsPerBox} = ${entryData.totalChocolates} pcs) by ${currentUserName}`, 'Inventories');
      }
      setInvForm(prev => ({ ...prev, date: "", boxCount: "", itemsPerBox: "", address: "" }));
      setIsInvModalOpen(false);
    } catch (err) { console.error(err); }
  };

  const handleDeleteInventory = async (fireId: string) => {
    if (window.confirm("Delete this inventory entry?")) {
      const log = inventoryLogs.find(l => l.fireId === fireId);
      setInventoryLogs(prev => prev.filter(log => log.fireId !== fireId));
      try {
        await deleteDoc(doc(db, "inventory", fireId));
        logActivity(`Deleted Inventory Entry: ${log?.chocolate || 'Unknown'}`, 'Inventories');
      } catch (e) { }
    }
  };

  const handleAddCustomProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductForm.name || !newProductForm.price) return;
    try {
      setIsSavingProduct(true);
      let uploadedImageUrls: string[] = [];

      if (newProductImages.length > 0) {
        const toastId = toast.loading(`Uploading ${newProductImages.length} product image(s) to Cloudinary...`);
        try {
          uploadedImageUrls = await uploadMultipleToCloudinary(newProductImages);
          toast.success(`${uploadedImageUrls.length} image(s) uploaded to Cloudinary!`, { id: toastId });
        } catch (uploadErr: any) {
          toast.error(uploadErr?.message || "Cloudinary image upload failed", { id: toastId });
          setIsSavingProduct(false);
          return;
        }
      }

      const combinedImages = [...newProductExistingImages, ...uploadedImageUrls];
      const productType = newProductForm.productType || "Single product";

      const dataToSave = {
        name: newProductForm.name,
        price: Number(newProductForm.price),
        sellingPrice: Number(newProductForm.price),
        wholesalePrice: parseFloat(newProductForm.wholesalePrice) || 0,
        productType: productType,
        createdAt: new Date().toISOString(),
        images: combinedImages
      };

      if (editProductId) {
        await updateDoc(doc(db, "products", editProductId), {
          name: newProductForm.name,
          price: Number(newProductForm.price),
          sellingPrice: Number(newProductForm.price),
          wholesalePrice: parseFloat(newProductForm.wholesalePrice) || 0,
          productType: productType,
          images: combinedImages
        });
        toast.success("Listing updated successfully!");
        logActivity(`Edited Listing: ${newProductForm.name} [${productType}] (Selling: ₹${newProductForm.price}, Wholesale: ₹${newProductForm.wholesalePrice || 0})`, 'Products');
      } else {
        await addDoc(collection(db, "products"), dataToSave);
        toast.success("Product listing added successfully!");
        logActivity(`Added New Listing: ${newProductForm.name} [${productType}] (Selling: ₹${newProductForm.price}, Wholesale: ₹${newProductForm.wholesalePrice || 0})`, 'Products');
      }
      setIsAddProductModalOpen(false);
      setNewProductForm({ name: "", wholesalePrice: "", price: "", productType: "Single product" });
      setNewProductImages([]);
      setNewProductExistingImages([]);
      setEditProductId(null);
    } catch (err: any) {
      console.error("Error saving product:", err);
      toast.error(err?.message || "Error saving product.");
    } finally {
      setIsSavingProduct(false);
    }
  };

  // 🟢 CATEGORY MANAGEMENT HANDLERS (Requirement 6, 7, 8)
  const handleAddCategory = async (name: string, description?: string) => {
    try {
      const trimmed = name.trim();
      if (!trimmed) {
        toast.error("Category name is required.");
        return false;
      }
      const isDuplicate = productCategories.some(
        c => c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (isDuplicate) {
        toast.error(`Category "${trimmed}" already exists.`);
        return false;
      }

      await addDoc(collection(db, "categories"), {
        name: trimmed,
        description: description?.trim() || "",
        createdAt: new Date().toISOString()
      });
      logActivity(`Created Category: ${trimmed}`, 'Products');
      toast.success(`Category "${trimmed}" added successfully!`);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to add category");
      return false;
    }
  };

  const handleEditCategory = async (id: string, oldName: string, newName: string, description?: string) => {
    try {
      const trimmed = newName.trim();
      if (!trimmed) {
        toast.error("Category name cannot be empty.");
        return false;
      }
      const isDuplicate = productCategories.some(
        c => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (isDuplicate) {
        toast.error(`Category "${trimmed}" already exists.`);
        return false;
      }

      const foundInDb = firestoreCategories.find(
        c => c.id === id || c.name.toLowerCase() === oldName.toLowerCase()
      );
      if (foundInDb) {
        await updateDoc(doc(db, "categories", foundInDb.id), {
          name: trimmed,
          description: description?.trim() || "",
          updatedAt: new Date().toISOString()
        });
      } else {
        await addDoc(collection(db, "categories"), {
          name: trimmed,
          description: description?.trim() || "",
          createdAt: new Date().toISOString()
        });
      }

      // Update all products in customProducts that use oldName (Requirement 7)
      const productsToUpdate = customProducts.filter(
        p => p.category && p.category.toLowerCase() === oldName.toLowerCase()
      );
      for (const prod of productsToUpdate) {
        await updateDoc(doc(db, "products", prod.fireId), {
          category: trimmed
        });
      }

      logActivity(`Updated Category: ${oldName} -> ${trimmed}`, 'Products');
      toast.success(`Category "${trimmed}" updated successfully!`);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to update category");
      return false;
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    try {
      // Find all products assigned to this category and unassign them
      const usedProducts = customProducts.filter(
        p => p.category && p.category.toLowerCase() === name.toLowerCase()
      );
      if (usedProducts.length > 0) {
        for (const prod of usedProducts) {
          if (prod.fireId) {
            await updateDoc(doc(db, "products", prod.fireId), {
              category: ""
            });
          }
        }
      }

      const foundInDb = firestoreCategories.find(
        c => c.id === id || c.name.toLowerCase() === name.toLowerCase()
      );
      if (foundInDb) {
        await deleteDoc(doc(db, "categories", foundInDb.id));
      }
      logActivity(`Deleted Category: ${name}`, 'Products');
      toast.success(`Category "${name}" deleted successfully!`);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete category");
      return false;
    }
  };

  // 🟢 REUSABLE PRODUCT LISTING MODAL SAVE (Requirement 10, 12, 13, 22)
  const handleSaveListingModal = async (productData: any, isDraft = false) => {
    try {
      setIsSavingProduct(true);
      const finalStatus = isDraft ? 'Draft' : (productData.status || 'Active');
      const payload: Record<string, any> = {
        ...productData,
        status: finalStatus,
        updatedAt: new Date().toISOString(),
      };

      // Ensure fireId is not stored inside document fields
      delete payload.fireId;

      // 🛠️ Remove any undefined properties recursively to prevent Firestore errors
      const cleanData = (obj: any): any => {
        if (Array.isArray(obj)) {
          return obj.map(cleanData).filter(item => item !== undefined);
        } else if (obj !== null && typeof obj === 'object') {
          const res: Record<string, any> = {};
          for (const [k, v] of Object.entries(obj)) {
            if (v !== undefined) {
              res[k] = cleanData(v);
            }
          }
          return res;
        }
        return obj;
      };
      const sanitizedPayload = cleanData(payload);

      // 🛡️ GUARANTEED FIRESTORE SAFETY:
      // Ensure all images safely fit within Firestore 1MB document limit (<= 900KB total images budget).
      // Individual images <= 1MB remain completely uncompressed at 100% original quality.
      if (Array.isArray(sanitizedPayload.images) && sanitizedPayload.images.length > 0) {
        sanitizedPayload.images = await sanitizeAndCompressImages(sanitizedPayload.images, 900000);
      }

      // Avoid duplicating massive base64 strings inside comboProducts
      if (Array.isArray(sanitizedPayload.comboProducts)) {
        sanitizedPayload.comboProducts = sanitizedPayload.comboProducts.map((cp: any) => {
          if (typeof cp.image === 'string' && cp.image.startsWith('data:image/')) {
            return { ...cp, image: '' };
          }
          return cp;
        });
      }

      // Emergency double-check: verify total document byte size against Firestore 1,048,576 byte hard limit
      const docSizeBytes = new Blob([JSON.stringify(sanitizedPayload)]).size;
      if (docSizeBytes > 950000 && Array.isArray(sanitizedPayload.images)) {
        sanitizedPayload.images = await sanitizeAndCompressImages(sanitizedPayload.images, 800000);
      }

      if (selectedEditingProduct && selectedEditingProduct.fireId) {
        await setDoc(doc(db, "products", selectedEditingProduct.fireId), sanitizedPayload, { merge: true });
        toast.success("Listing updated successfully!");
        logActivity(`Edited Listing: ${sanitizedPayload.name} [${sanitizedPayload.productType}] (Selling: ₹${sanitizedPayload.price}, Wholesale: ₹${sanitizedPayload.wholesalePrice || 0})`, 'Products');
      } else {
        const maxOrder = customProducts.reduce((max, p) => Math.max(max, typeof p.orderIndex === 'number' ? p.orderIndex : 0), 0);
        await addDoc(collection(db, "products"), {
          ...sanitizedPayload,
          orderIndex: maxOrder + 1,
          createdAt: new Date().toISOString(),
        });
        toast.success(isDraft ? "Draft saved successfully!" : "Listing created successfully!");
        logActivity(`Added New Listing: ${sanitizedPayload.name} [${sanitizedPayload.productType}] (Selling: ₹${sanitizedPayload.price}, Wholesale: ₹${sanitizedPayload.wholesalePrice || 0})`, 'Products');
      }

      // Auto-clear active filters so the new/edited product is visible immediately
      if (productCategoryFilter !== 'all' && sanitizedPayload.category && productCategoryFilter.toLowerCase() !== sanitizedPayload.category.toLowerCase()) {
        setProductCategoryFilter('all');
      }
      if (productSearchQuery) {
        setProductSearchQuery('');
      }
      if (productTypeFilter !== 'all' && sanitizedPayload.productType && productTypeFilter !== sanitizedPayload.productType) {
        setProductTypeFilter('all');
      }

      setIsProductListingModalOpen(false);
      setSelectedEditingProduct(null);
    } catch (err: any) {
      console.error("Error saving listing:", err);
      toast.error(err?.message || "Failed to save listing");
      throw err;
    } finally {
      setIsSavingProduct(false);
    }
  };

  // 🟢 MANUAL PRODUCT REORDERING (Drag & Drop, Arrow Buttons, or Direct Rank Input)
  const handleMoveProduct = async (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    if (fromIndex >= filteredProducts.length || toIndex >= filteredProducts.length) return;

    if (productSortFilter !== 'default') {
      setProductSortFilter('default');
    }

    const newFiltered = [...filteredProducts];
    const [movedProduct] = newFiltered.splice(fromIndex, 1);
    newFiltered.splice(toIndex, 0, movedProduct);

    // 1. Instant 0ms optimistic UI update in React state
    const orderMap = new Map<string, number>();
    newFiltered.forEach((p, idx) => {
      if (p.fireId) orderMap.set(p.fireId, idx + 1);
    });

    setCustomProducts((prev) => {
      return prev.map((p) => {
        if (p.fireId && orderMap.has(p.fireId)) {
          return { ...p, orderIndex: orderMap.get(p.fireId)! };
        }
        return p;
      });
    });

    // 2. Persist orderIndex to Firestore in background with batch update
    try {
      const batch = writeBatch(db);
      newFiltered.forEach((p, idx) => {
        if (p.fireId) {
          batch.update(doc(db, "products", p.fireId), { orderIndex: idx + 1 });
        }
      });
      await batch.commit();
      toast.success(`Moved "${movedProduct.name}" to position #${toIndex + 1}`);
    } catch (err: any) {
      console.error("Failed to persist product order in Firestore:", err);
      toast.error("Failed to save product order to database.");
    }
  };

  const handleEditProductClick = (prod: any) => {
    setSelectedEditingProduct(prod);
    setIsProductListingModalOpen(true);
  };

  const convertImageUrlToPngBlob = async (imageUrl: string): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 400;
          canvas.height = img.naturalHeight || img.height || 400;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas context failed'));
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Canvas toBlob failed'));
          }, 'image/png');
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = imageUrl;
    });
  };


  const handleDeleteProductClick = async (fireId: string) => {
    if (window.confirm("Are you sure you want to delete this product?")) {
      const prod = customProducts.find(p => p.fireId === fireId);
      if (prod) {
        try {
          const originalProdData = { ...prod };
          delete (originalProdData as any).fireId;

          await deleteDoc(doc(db, "products", fireId));
          logActivity(`Deleted Product: ${prod?.name || 'Unknown'}`, 'Products');
          toast.success("Product deleted successfully!");

          // Track in local undo stack
          undoStackRef.current.push({
            type: 'DELETE_PRODUCT',
            undo: async () => {
              await setDoc(doc(db, "products", fireId), originalProdData);
              logActivity(`Restored Product: ${prod?.name || 'Unknown'}`, 'Products');
            },
            redo: async () => {
              await deleteDoc(doc(db, "products", fireId));
              logActivity(`Deleted Product: ${prod?.name || 'Unknown'} via Redo`, 'Products');
            }
          });
          redoStackRef.current = [];
        } catch (e) {
          console.error("Failed to delete product:", e);
        }
      }
    }
  };

  const handleDeleteChocClick = async (choc: any) => {
    if (window.confirm(`Are you sure you want to delete chocolate "${choc.name}"?`)) {
      try {
        const fireId = choc.fireId;
        const originalChocData = { ...choc };
        delete (originalChocData as any).fireId;

        await deleteDoc(doc(db, "managed_chocolates", fireId));
        logActivity(`Deleted Chocolate: ${choc.name}`, 'Chocolates');
        toast.success("Chocolate deleted successfully!");

        // Track in local undo stack
        undoStackRef.current.push({
          type: 'DELETE_CHOCOLATE',
          undo: async () => {
            await setDoc(doc(db, "managed_chocolates", fireId), originalChocData);
            logActivity(`Restored Chocolate: ${choc.name}`, 'Chocolates');
          },
          redo: async () => {
            await deleteDoc(doc(db, "managed_chocolates", fireId));
            logActivity(`Deleted Chocolate: ${choc.name} via Redo`, 'Chocolates');
          }
        });
        redoStackRef.current = [];
      } catch (err) {
        console.error("Failed to delete chocolate:", err);
      }
    }
  };

  // --- DYNAMIC ORDER TYPES HANDLERS ---
  const syncRenamedOrderTypeData = async (prevName: string, nextName: string): Promise<number> => {
    const prevTrimmed = String(prevName || '').trim();
    const nextTrimmed = String(nextName || '').trim();
    if (!prevTrimmed || !nextTrimmed || prevTrimmed === nextTrimmed) {
      return 0;
    }

    const prevLower = prevTrimmed.toLowerCase();

    // 1. Update active & trashed orders in React state immediately so counts stay accurate
    const { updatedOrders, changedOrders } = renameOrderTypeInOrders(orders, prevTrimmed, nextTrimmed);
    if (changedOrders.length > 0) {
      setOrders(updatedOrders);
      try {
        localStorage.setItem('sabi_orders_cache', JSON.stringify(updatedOrders));
      } catch (e) {}
    }

    const { updatedOrders: updatedTrash, changedOrders: changedTrash } = renameOrderTypeInOrders(trashOrders, prevTrimmed, nextTrimmed);
    if (changedTrash.length > 0) {
      setTrashOrders(updatedTrash);
    }

    // 2. Keep approved employees' allowedOrderTypes & defaultOrderType in sync
    const empCloudUpdates: Array<{ fireId: string; updatedFields: Record<string, any> }> = [];
    const updatedEmployees = employees.map((emp) => {
      const { updatedEmployee, changed, updatedFields } = renameOrderTypeInEmployee(emp, prevTrimmed, nextTrimmed);
      const empFireId = emp?.fireId;
      if (empFireId) {
        try {
          const savedAllowedRaw = localStorage.getItem(`sabi_allowed_orderTypes_${empFireId}`);
          if (savedAllowedRaw) {
            const parsed = JSON.parse(savedAllowedRaw);
            if (Array.isArray(parsed)) {
              const { updatedEmployee: lsUpdated, changed: lsChanged } = renameOrderTypeInEmployee(
                { allowedOrderTypes: parsed },
                prevTrimmed,
                nextTrimmed
              );
              if (lsChanged && Array.isArray(lsUpdated.allowedOrderTypes)) {
                localStorage.setItem(`sabi_allowed_orderTypes_${empFireId}`, JSON.stringify(lsUpdated.allowedOrderTypes));
              }
            }
          } else if (updatedFields.allowedOrderTypes) {
            localStorage.setItem(`sabi_allowed_orderTypes_${empFireId}`, JSON.stringify(updatedFields.allowedOrderTypes));
          }

          const savedDefault = localStorage.getItem(`sabi_default_orderType_${empFireId}`);
          if (savedDefault && savedDefault.trim().toLowerCase() === prevLower) {
            localStorage.setItem(`sabi_default_orderType_${empFireId}`, nextTrimmed);
          } else if (updatedFields.defaultOrderType) {
            localStorage.setItem(`sabi_default_orderType_${empFireId}`, updatedFields.defaultOrderType);
          }

          const isCurrent =
            (employeeId && empFireId === employeeId) ||
            (loggedInName && (emp.name === loggedInName || emp.username === loggedInName));
          if (isCurrent) {
            if (updatedFields.allowedOrderTypes) {
              localStorage.setItem('user_allowed_orderTypes', JSON.stringify(updatedFields.allowedOrderTypes));
            }
            if (updatedFields.defaultOrderType) {
              localStorage.setItem('user_default_orderType', updatedFields.defaultOrderType);
            }
          }
        } catch (e) {}
      }
      if (changed) {
        if (empFireId) {
          empCloudUpdates.push({ fireId: empFireId, updatedFields });
        }
        return updatedEmployee;
      }
      return emp;
    });
    if (empCloudUpdates.length > 0) {
      setEmployees(updatedEmployees);
    }

    setUserDraftDefaults(prevDrafts => {
      let anyDraftChanged = false;
      const nextDrafts = { ...prevDrafts };
      Object.entries(nextDrafts).forEach(([k, v]) => {
        if (v?.orderType && v.orderType.trim().toLowerCase() === prevLower) {
          nextDrafts[k] = { ...v, orderType: nextTrimmed };
          anyDraftChanged = true;
        }
      });
      return anyDraftChanged ? nextDrafts : prevDrafts;
    });

    // 3. Keep active UI filters & open order modal synchronized
    if (d1TableTypeFilter.trim().toLowerCase() === prevLower) setD1TableTypeFilter(nextTrimmed);
    if (d2TableTypeFilter.trim().toLowerCase() === prevLower) setD2TableTypeFilter(nextTrimmed);
    if (reportOrderTypeFilter.trim().toLowerCase() === prevLower) setReportOrderTypeFilter(nextTrimmed);
    if (targetUserFilter.trim().toLowerCase() === prevLower) {
      setTargetUserFilter(nextTrimmed);
      try {
        localStorage.setItem('sabi_target_user_filter', nextTrimmed);
      } catch (e) {}
    }
    if (formData.orderType && formData.orderType.trim().toLowerCase() === prevLower) {
      setFormData(prevForm => ({ ...prevForm, orderType: nextTrimmed }));
    }

    // 4. Persist to Firestore in chunks of 400 (safely below Firestore's 500-op writeBatch limit)
    const cloudWrites: Array<{ ref: ReturnType<typeof doc>; data: Record<string, any> }> = [];
    changedOrders.forEach(o => {
      if (o.fireId) {
        cloudWrites.push({ ref: doc(db, "orders", o.fireId), data: { orderType: nextTrimmed } });
      }
    });
    changedTrash.forEach(t => {
      if (t.fireId) {
        cloudWrites.push({ ref: doc(db, "trash_orders", t.fireId), data: { orderType: nextTrimmed } });
      }
    });
    empCloudUpdates.forEach(({ fireId, updatedFields }) => {
      cloudWrites.push({ ref: doc(db, "employees", fireId), data: updatedFields });
    });

    const BATCH_LIMIT = 400;
    for (let i = 0; i < cloudWrites.length; i += BATCH_LIMIT) {
      const chunk = cloudWrites.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach(({ ref, data }) => batch.update(ref, data));
      await batch.commit();
    }

    return changedOrders.length;
  };

  const handleAddOrderType = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOrderTypeName.trim();
    if (!trimmed) return;

    // Check duplicate name (case-insensitive)
    const isDup = orderTypes.some(
      (ot, idx) => {
        const otId = getOrderTypeId(ot, idx);
        const otName = getOrderTypeName(ot);
        return otId !== editOrderTypeId && otName.toLowerCase() === trimmed.toLowerCase();
      }
    );
    if (isDup) {
      toast.error(`Order type "${trimmed}" already exists!`);
      return;
    }

    try {
      if (editOrderTypeId) {
        const prev = orderTypes.find(
          (ot, idx) => getOrderTypeId(ot, idx) === editOrderTypeId || getOrderTypeName(ot) === editOrderTypeId
        );
        const prevName = getOrderTypeName(prev);
        if (editOrderTypeId.startsWith('default-') || editOrderTypeId.startsWith('ot-') || editOrderTypeId.startsWith('local-')) {
          const docRef = await addDoc(collection(db, "order_types"), {
            name: trimmed,
            createdAt: new Date().toISOString()
          });
          const updated = orderTypes.map((ot, idx) => getOrderTypeId(ot, idx) === editOrderTypeId ? { fireId: docRef.id, name: trimmed } : (typeof ot === 'string' ? { fireId: `default-${idx + 1}`, name: ot } : ot));
          setOrderTypes(updated);
          localStorage.setItem('sabi_order_types', JSON.stringify(updated));
        } else {
          await updateDoc(doc(db, "order_types", editOrderTypeId), { name: trimmed });
          const updated = orderTypes.map((ot, idx) => getOrderTypeId(ot, idx) === editOrderTypeId ? { ...ot, name: trimmed } : (typeof ot === 'string' ? { fireId: `default-${idx + 1}`, name: ot } : ot));
          setOrderTypes(updated);
          localStorage.setItem('sabi_order_types', JSON.stringify(updated));
        }

        let syncedOrdersCount = 0;
        if (prevName && prevName !== trimmed) {
          syncedOrdersCount = await syncRenamedOrderTypeData(prevName, trimmed);
        }

        const syncedNote = syncedOrdersCount > 0
          ? ` (${syncedOrdersCount} existing ${syncedOrdersCount === 1 ? 'order' : 'orders'} synced)`
          : '';
        toast.success(`Order type updated to "${trimmed}"${syncedNote}!`);
        logActivity(`Edited Order Type: "${prevName || 'Unknown'}" -> "${trimmed}"${syncedNote}`, 'Orders');
        setEditOrderTypeId(null);
      } else {
        const docRef = await addDoc(collection(db, "order_types"), {
          name: trimmed,
          createdAt: new Date().toISOString()
        });
        const cleanList = orderTypes.map((ot, idx) => typeof ot === 'string' ? { fireId: `default-${idx + 1}`, name: ot } : ot);
        const updated = [...cleanList, { fireId: docRef.id, name: trimmed }];
        setOrderTypes(updated);
        localStorage.setItem('sabi_order_types', JSON.stringify(updated));
        toast.success(`Added Order Type "${trimmed}"!`);
        logActivity(`Added Order Type: "${trimmed}"`, 'Orders');
      }
      setNewOrderTypeName("");
    } catch (err) {
      console.error("Failed to save order type:", err);
      // Fallback local update
      if (editOrderTypeId) {
        const prev = orderTypes.find(
          (ot, idx) => getOrderTypeId(ot, idx) === editOrderTypeId || getOrderTypeName(ot) === editOrderTypeId
        );
        const prevName = getOrderTypeName(prev);
        const updated = orderTypes.map((ot, idx) =>
          (getOrderTypeId(ot, idx) === editOrderTypeId || getOrderTypeName(ot) === editOrderTypeId)
            ? { ...(typeof ot === 'string' ? { fireId: `local-${Date.now()}` } : ot), name: trimmed }
            : (typeof ot === 'string' ? { fireId: `default-${idx + 1}`, name: ot } : ot)
        );
        setOrderTypes(updated);
        try {
          localStorage.setItem('sabi_order_types', JSON.stringify(updated));
        } catch (e) {}
        if (prevName && prevName !== trimmed) {
          const { updatedOrders, changedOrders } = renameOrderTypeInOrders(orders, prevName, trimmed);
          if (changedOrders.length > 0) {
            setOrders(updatedOrders);
          }
        }
        setEditOrderTypeId(null);
        toast.error(`Saved "${trimmed}" locally, but cloud sync failed.`);
      } else {
        const cleanList = orderTypes.map((ot, idx) => typeof ot === 'string' ? { fireId: `default-${idx + 1}`, name: ot } : ot);
        const updated = [...cleanList, { fireId: `local-${Date.now()}`, name: trimmed }];
        setOrderTypes(updated);
        localStorage.setItem('sabi_order_types', JSON.stringify(updated));
        toast.success(`Added Order Type "${trimmed}"!`);
      }
      setNewOrderTypeName("");
    }
  };

  const handleDeleteOrderType = async (otInput: any) => {
    if (orderTypes.length <= 1) {
      toast.error("At least one order type must remain in the system!");
      return;
    }
    const otName = getOrderTypeName(otInput);
    const otId = otInput?.fireId || getOrderTypeId(otInput, 0);

    if (window.confirm(`Are you sure you want to delete order type "${otName}"?`)) {
      // 1. Immediately update state and localStorage for instant feedback
      const updated = orderTypes.filter((item, idx) => {
        const iName = getOrderTypeName(item);
        const iId = getOrderTypeId(item, idx);
        return iName !== otName && iId !== otId;
      }).map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
      setOrderTypes(updated);
      try {
        localStorage.setItem('sabi_order_types', JSON.stringify(updated));
      } catch (e) {}

      if (editOrderTypeId === otId || editOrderTypeId === otName) {
        setEditOrderTypeId(null);
        setNewOrderTypeName("");
      }

      // 2. Delete from Firestore if it's a real Firestore doc
      if (otId && !otId.startsWith('default-') && !otId.startsWith('local-') && !otId.startsWith('ot-')) {
        try {
          await deleteDoc(doc(db, "order_types", otId));
        } catch (err) {
          console.warn("Firestore delete order type note:", err);
        }
      }
      toast.success(`Deleted order type "${otName}"!`);
      logActivity(`Deleted Order Type: "${otName}"`, 'Orders');
    }
  };

  // --- DYNAMIC LOCATIONS HANDLERS ---
  const handleAddLocation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newLocationName.trim();
    if (!trimmed) return;

    const isDup = locations.some(
      (loc, idx) => {
        const locId = getLocationId(loc, idx);
        const locName = getLocationName(loc);
        return locId !== editLocationId && locName.toLowerCase() === trimmed.toLowerCase();
      }
    );
    if (isDup) {
      toast.error(`Location "${trimmed}" already exists!`);
      return;
    }

    try {
      if (editLocationId) {
        const prev = locations.find((l, idx) => getLocationId(l, idx) === editLocationId);
        const prevName = getLocationName(prev);
        if (editLocationId.startsWith('default-') || editLocationId.startsWith('loc-')) {
          const docRef = await addDoc(collection(db, "locations"), {
            name: trimmed,
            createdAt: new Date().toISOString()
          });
          const updated = locations.map((l, idx) => getLocationId(l, idx) === editLocationId ? { fireId: docRef.id, name: trimmed } : (typeof l === 'string' ? { fireId: `default-${idx + 1}`, name: l } : l));
          setLocations(updated);
          localStorage.setItem('sabi_locations', JSON.stringify(updated));
        } else {
          await updateDoc(doc(db, "locations", editLocationId), { name: trimmed });
          const updated = locations.map((l, idx) => getLocationId(l, idx) === editLocationId ? { ...l, name: trimmed } : (typeof l === 'string' ? { fireId: `default-${idx + 1}`, name: l } : l));
          setLocations(updated);
          localStorage.setItem('sabi_locations', JSON.stringify(updated));
        }
        toast.success(`Location updated to "${trimmed}"!`);
        logActivity(`Edited Location: "${prevName || 'Unknown'}" -> "${trimmed}"`, 'Orders');
        setEditLocationId(null);
      } else {
        const docRef = await addDoc(collection(db, "locations"), {
          name: trimmed,
          createdAt: new Date().toISOString()
        });
        const cleanList = locations.map((l, idx) => typeof l === 'string' ? { fireId: `default-${idx + 1}`, name: l } : l);
        const updated = [...cleanList, { fireId: docRef.id, name: trimmed }];
        setLocations(updated);
        localStorage.setItem('sabi_locations', JSON.stringify(updated));
        toast.success(`Added Location "${trimmed}"!`);
        logActivity(`Added Location: "${trimmed}"`, 'Orders');
      }
      setNewLocationName("");
    } catch (err) {
      console.error("Failed to save location:", err);
      if (!editLocationId) {
        const cleanList = locations.map((l, idx) => typeof l === 'string' ? { fireId: `default-${idx + 1}`, name: l } : l);
        const updated = [...cleanList, { fireId: `local-${Date.now()}`, name: trimmed }];
        setLocations(updated);
        localStorage.setItem('sabi_locations', JSON.stringify(updated));
        toast.success(`Added Location "${trimmed}"!`);
      }
      setNewLocationName("");
    }
  };

  const handleDeleteLocation = async (locInput: any) => {
    if (locations.length <= 1) {
      toast.error("At least one location must remain in the system!");
      return;
    }
    const locName = getLocationName(locInput);
    const locId = locInput?.fireId || getLocationId(locInput, 0);

    if (window.confirm(`Are you sure you want to delete location "${locName}"?`)) {
      const updated = locations.filter((item, idx) => {
        const iName = getLocationName(item);
        const iId = getLocationId(item, idx);
        return iName !== locName && iId !== locId;
      }).map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
      setLocations(updated);
      try {
        localStorage.setItem('sabi_locations', JSON.stringify(updated));
      } catch (e) {}

      if (editLocationId === locId || editLocationId === locName) {
        setEditLocationId(null);
        setNewLocationName("");
      }

      if (locId && !locId.startsWith('default-') && !locId.startsWith('local-') && !locId.startsWith('loc-')) {
        try {
          await deleteDoc(doc(db, "locations", locId));
        } catch (err) {
          console.warn("Firestore delete location note:", err);
        }
      }
      toast.success(`Deleted location "${locName}"!`);
      logActivity(`Deleted Location: "${locName}"`, 'Orders');
    }
  };

  // --- DYNAMIC ROLES HANDLERS ---
  const handleAddOrderRole = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newOrderRoleName.trim();
    if (!trimmed) return;

    const isDup = orderRoles.some(
      (r, idx) => {
        const rId = getOrderRoleId(r, idx);
        const rName = getOrderRoleName(r);
        return rId !== editOrderRoleId && rName.toLowerCase() === trimmed.toLowerCase();
      }
    );
    if (isDup) {
      toast.error(`Role "${trimmed}" already exists!`);
      return;
    }

    try {
      if (editOrderRoleId) {
        const prev = orderRoles.find((r, idx) => getOrderRoleId(r, idx) === editOrderRoleId);
        const prevName = getOrderRoleName(prev);
        if (editOrderRoleId.startsWith('default-') || editOrderRoleId.startsWith('role-')) {
          const docRef = await addDoc(collection(db, "order_roles"), {
            name: trimmed,
            createdAt: new Date().toISOString()
          });
          const updated = orderRoles.map((r, idx) => getOrderRoleId(r, idx) === editOrderRoleId ? { fireId: docRef.id, name: trimmed } : (typeof r === 'string' ? { fireId: `default-${idx + 1}`, name: r } : r));
          setOrderRoles(updated);
          localStorage.setItem('sabi_order_roles', JSON.stringify(updated));
        } else {
          await updateDoc(doc(db, "order_roles", editOrderRoleId), { name: trimmed });
          const updated = orderRoles.map((r, idx) => getOrderRoleId(r, idx) === editOrderRoleId ? { ...r, name: trimmed } : (typeof r === 'string' ? { fireId: `default-${idx + 1}`, name: r } : r));
          setOrderRoles(updated);
          localStorage.setItem('sabi_order_roles', JSON.stringify(updated));
        }
        toast.success(`Role updated to "${trimmed}"!`);
        logActivity(`Edited Role: "${prevName || 'Unknown'}" -> "${trimmed}"`, 'Orders');
        setEditOrderRoleId(null);
      } else {
        const docRef = await addDoc(collection(db, "order_roles"), {
          name: trimmed,
          createdAt: new Date().toISOString()
        });
        const cleanList = orderRoles.map((r, idx) => typeof r === 'string' ? { fireId: `default-${idx + 1}`, name: r } : r);
        const updated = [...cleanList, { fireId: docRef.id, name: trimmed }];
        setOrderRoles(updated);
        localStorage.setItem('sabi_order_roles', JSON.stringify(updated));
        toast.success(`Added Role "${trimmed}"!`);
        logActivity(`Added Role: "${trimmed}"`, 'Orders');
      }
      setNewOrderRoleName("");
    } catch (err) {
      console.error("Failed to save role:", err);
      if (!editOrderRoleId) {
        const cleanList = orderRoles.map((r, idx) => typeof r === 'string' ? { fireId: `default-${idx + 1}`, name: r } : r);
        const updated = [...cleanList, { fireId: `local-${Date.now()}`, name: trimmed }];
        setOrderRoles(updated);
        localStorage.setItem('sabi_order_roles', JSON.stringify(updated));
        toast.success(`Added Role "${trimmed}"!`);
      }
      setNewOrderRoleName("");
    }
  };

  const handleDeleteOrderRole = async (roleInput: any) => {
    if (orderRoles.length <= 1) {
      toast.error("At least one role must remain in the system!");
      return;
    }
    const rName = getOrderRoleName(roleInput);
    const rId = roleInput?.fireId || getOrderRoleId(roleInput, 0);

    if (window.confirm(`Are you sure you want to delete role "${rName}"?`)) {
      const updated = orderRoles.filter((item, idx) => {
        const iName = getOrderRoleName(item);
        const iId = getOrderRoleId(item, idx);
        return iName !== rName && iId !== rId;
      }).map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
      setOrderRoles(updated);
      try {
        localStorage.setItem('sabi_order_roles', JSON.stringify(updated));
      } catch (e) {}

      if (editOrderRoleId === rId || editOrderRoleId === rName) {
        setEditOrderRoleId(null);
        setNewOrderRoleName("");
      }

      if (rId && !rId.startsWith('default-') && !rId.startsWith('local-') && !rId.startsWith('role-')) {
        try {
          await deleteDoc(doc(db, "order_roles", rId));
        } catch (err) {
          console.warn("Firestore delete role note:", err);
        }
      }
      toast.success(`Deleted role "${rName}"!`);
      logActivity(`Deleted Role: "${rName}"`, 'Orders');
    }
  };

  // --- DYNAMIC INVENTORIES HANDLERS ---
  const handleAddOrEditInventoryItem = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newInventoryName.trim();
    if (!trimmed) return;

    const isDup = inventoriesList.some(
      (item, idx) => {
        const iId = getInventoryItemId(item, idx);
        const iName = getInventoryItemName(item);
        return iId !== editInventoryId && iName.toLowerCase() === trimmed.toLowerCase();
      }
    );
    if (isDup) {
      toast.error(`Inventory "${trimmed}" already exists!`);
      return;
    }

    try {
      if (editInventoryId) {
        const prev = inventoriesList.find((item, idx) => getInventoryItemId(item, idx) === editInventoryId);
        const prevName = getInventoryItemName(prev);

        if (editInventoryId.startsWith('default-') || editInventoryId.startsWith('inv-')) {
          const docRef = await addDoc(collection(db, "inventories_list"), {
            name: trimmed,
            createdAt: new Date().toISOString()
          });
          const updated = inventoriesList.map((item, idx) => getInventoryItemId(item, idx) === editInventoryId ? { fireId: docRef.id, name: trimmed } : (typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item));
          setInventoriesList(updated);
          localStorage.setItem('sabi_inventories_list', JSON.stringify(updated));
        } else {
          await updateDoc(doc(db, "inventories_list", editInventoryId), { name: trimmed });
          const updated = inventoriesList.map((item, idx) => getInventoryItemId(item, idx) === editInventoryId ? { ...item, name: trimmed } : (typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item));
          setInventoriesList(updated);
          localStorage.setItem('sabi_inventories_list', JSON.stringify(updated));
        }

        // SYNC ALL PAST ORDERS WITH PREVIOUS INVENTORY NAME TO NEW NAME
        if (prevName && prevName !== trimmed) {
          const matchingOrders = orders.filter(o => (o.inventory || 'Inventory 1') === prevName);
          matchingOrders.forEach(o => {
            if (o.fireId) {
              updateDoc(doc(db, "orders", o.fireId), { inventory: trimmed }).catch(() => {});
            }
          });
          setOrders(prev => prev.map(o => (o.inventory || 'Inventory 1') === prevName ? { ...o, inventory: trimmed } : o));

          // SYNC ALL INVENTORY LOGS WITH PREVIOUS INVENTORY NAME TO NEW NAME
          const matchingLogs = inventoryLogs.filter(l => (l.inventory || 'Inventory 1') === prevName);
          matchingLogs.forEach(l => {
            if (l.fireId) {
              updateDoc(doc(db, "inventory", l.fireId), { inventory: trimmed }).catch(() => {});
            }
          });
          setInventoryLogs(prev => prev.map(l => (l.inventory || 'Inventory 1') === prevName ? { ...l, inventory: trimmed } : l));

          if (selectedInventoryTab === prevName) {
            setSelectedInventoryTab(trimmed);
          }
          if (formData.inventory === prevName) {
            setFormData(prev => ({ ...prev, inventory: trimmed }));
          }
          if (invForm.inventory === prevName) {
            setInvForm(prev => ({ ...prev, inventory: trimmed }));
          }
        }

        toast.success(`Inventory updated to "${trimmed}"!`);
        logActivity(`Edited Inventory: "${prevName || 'Unknown'}" -> "${trimmed}"`, 'Inventories');
        setEditInventoryId(null);
      } else {
        const docRef = await addDoc(collection(db, "inventories_list"), {
          name: trimmed,
          createdAt: new Date().toISOString()
        });
        const cleanList = inventoriesList.map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
        const updated = [...cleanList, { fireId: docRef.id, name: trimmed }];
        setInventoriesList(updated);
        localStorage.setItem('sabi_inventories_list', JSON.stringify(updated));
        toast.success(`Added Inventory "${trimmed}"!`);
        logActivity(`Added Inventory: "${trimmed}"`, 'Inventories');
      }
      setNewInventoryName("");
    } catch (err) {
      console.error("Failed to save inventory:", err);
      if (!editInventoryId) {
        const cleanList = inventoriesList.map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
        const updated = [...cleanList, { fireId: `local-${Date.now()}`, name: trimmed }];
        setInventoriesList(updated);
        localStorage.setItem('sabi_inventories_list', JSON.stringify(updated));
        toast.success(`Added Inventory "${trimmed}"!`);
      }
      setNewInventoryName("");
    }
  };

  const handleDeleteInventoryItem = async (invInput: any) => {
    if (inventoriesList.length <= 1) {
      toast.error("At least one inventory must remain in the system!");
      return;
    }
    const invName = getInventoryItemName(invInput);
    const invId = invInput?.fireId || getInventoryItemId(invInput, 0);

    const ordersCount = orders.filter(o => (o.inventory || 'Inventory 1').toLowerCase() === invName.toLowerCase()).length;
    const msg = ordersCount > 0
      ? `"${invName}" is used by ${ordersCount} order(s). Are you sure you want to delete this inventory?`
      : `Are you sure you want to delete inventory "${invName}"?`;

    if (window.confirm(msg)) {
      const updated = inventoriesList.filter((item, idx) => {
        const iName = getInventoryItemName(item);
        const iId = getInventoryItemId(item, idx);
        return iName !== invName && iId !== invId;
      }).map((item, idx) => typeof item === 'string' ? { fireId: `default-${idx + 1}`, name: item } : item);
      setInventoriesList(updated);
      try {
        localStorage.setItem('sabi_inventories_list', JSON.stringify(updated));
      } catch (e) {}

      if (editInventoryId === invId || editInventoryId === invName) {
        setEditInventoryId(null);
        setNewInventoryName("");
      }

      if (invId && !invId.startsWith('default-') && !invId.startsWith('local-') && !invId.startsWith('inv-')) {
        try {
          await deleteDoc(doc(db, "inventories_list", invId));
        } catch (err) {
          console.warn("Firestore delete inventory note:", err);
        }
      }

      if (selectedInventoryTab === invName && updated.length > 0) {
        setSelectedInventoryTab(getInventoryItemName(updated[0]));
      }

      toast.success(`Deleted inventory "${invName}"!`);
      logActivity(`Deleted Inventory: "${invName}"`, 'Inventories');
    }
  };

  // --- FAST CLIENT-SIDE IMAGE COMPRESSION (50ms) FOR SUB-SECOND UPLOADS ---
  const compressImageForUpload = async (file: File): Promise<File | Blob> => {
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
    if (file.size < 400 * 1024) return file; // Under 400KB doesn't need compression

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (blob && blob.size < file.size) {
              resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
            } else {
              resolve(file);
            }
          }, 'image/jpeg', 0.88);
        };
        img.onerror = () => resolve(file);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  // --- PRODUCT IMAGE HANDLERS (⚡ INSTANT 1-SECOND OPTIMISTIC UI) ---
  const handleImageUpload = async (productFireId: string, files: FileList | File[]) => {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const validFiles: File[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (validTypes.includes(file.type)) {
        validFiles.push(file);
      }
    }

    if (validFiles.length === 0) {
      toast.error("Please select a JPG, PNG, or WEBP image.");
      return;
    }

    // ⚡ 1. INSTANT OPTIMISTIC PREVIEW (0ms: displays immediately in gallery)
    const localPreviews = validFiles.map(f => URL.createObjectURL(f));
    const product = customProducts.find(p => p.fireId === productFireId);
    const existingImages = product?.images || [];
    const optimisticImages = [...existingImages, ...localPreviews];

    // Immediately update gallery modal view
    if (imageGalleryProduct?.fireId === productFireId) {
      setImageGalleryProduct({ ...imageGalleryProduct, images: optimisticImages });
      setGalleryActiveIndex(optimisticImages.length - 1);
    }

    // Immediately update custom products list for table thumbnail
    setCustomProducts(prev => prev.map(p => p.fireId === productFireId ? { ...p, images: optimisticImages } : p));
    toast.success(`${validFiles.length} image(s) added!`, { duration: 1500 });

    // ⚡ 2. FAST BACKGROUND COMPRESSION & CLOUDINARY UPLOAD (< 1 second)
    try {
      const compressedFiles = await Promise.all(validFiles.map(f => compressImageForUpload(f)));
      const cloudinaryUrls = await uploadMultipleToCloudinary(compressedFiles as any);

      // Replace temporary previews with permanent Cloudinary URLs
      const finalImages = [...existingImages, ...cloudinaryUrls];

      // Save to Firestore permanently so refresh NEVER removes the images!
      await updateDoc(doc(db, "products", productFireId), { images: finalImages });

      // Update state with permanent URLs
      if (imageGalleryProduct?.fireId === productFireId) {
        setImageGalleryProduct({ ...imageGalleryProduct, images: finalImages });
      }
      setCustomProducts(prev => prev.map(p => p.fireId === productFireId ? { ...p, images: finalImages } : p));
    } catch (err: any) {
      console.error("Cloudinary upload background error:", err);
      // Fallback: compress images safely so it NEVER exceeds Firestore 1MB limit (<300KB)
      try {
        const processedImages = await Promise.all(
          validFiles.map((f) => uploadToCloudinary(f))
        );
        const rawFinalImages = [...existingImages, ...processedImages];
        const finalImages = await sanitizeAndCompressImages(rawFinalImages, 900000);
        await updateDoc(doc(db, "products", productFireId), { images: finalImages });
        if (imageGalleryProduct?.fireId === productFireId) {
          setImageGalleryProduct({ ...imageGalleryProduct, images: finalImages });
        }
        setCustomProducts((prev) =>
          prev.map((p) => (p.fireId === productFireId ? { ...p, images: finalImages } : p))
        );
      } catch (firestoreErr) {
        console.error("Failed to save image to cloud database:", firestoreErr);
        toast.error("Failed to save image to cloud database.");
      }
    }
  };

  // ⚡ INSTANT 0ms OPTIMISTIC DELETE
  const handleDeleteImage = async (productFireId: string, imageIndex: number) => {
    const product = customProducts.find(p => p.fireId === productFireId);
    if (!product || !product.images) return;
    const oldImages = [...product.images];
    const updatedImages = product.images.filter((_: any, i: number) => i !== imageIndex);

    // 1. Instant optimistic state update (0ms delay!)
    if (imageGalleryProduct?.fireId === productFireId) {
      setImageGalleryProduct({ ...imageGalleryProduct, images: updatedImages });
      if (galleryActiveIndex >= updatedImages.length) {
        setGalleryActiveIndex(Math.max(0, updatedImages.length - 1));
      }
    }
    setCustomProducts(prev => prev.map(p => p.fireId === productFireId ? { ...p, images: updatedImages } : p));
    setDeleteImageConfirm(null);
    toast.success("Image deleted", { duration: 1500 });

    // 2. Async save to Firestore in background
    try {
      await updateDoc(doc(db, "products", productFireId), { images: updatedImages });
    } catch (err) {
      console.error("Delete image error:", err);
      // Revert if failed
      if (imageGalleryProduct?.fireId === productFireId) {
        setImageGalleryProduct({ ...imageGalleryProduct, images: oldImages });
      }
      setCustomProducts(prev => prev.map(p => p.fireId === productFireId ? { ...p, images: oldImages } : p));
      toast.error("Failed to delete image from database.");
    }
  };

  // ⚡ CRYSTAL-CLEAR FULL-RESOLUTION COPY IMAGE
  const handleCopyImage = async (imageUrl: string) => {
    try {
      const img = new Image();
      if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.src = imageUrl;
      if (typeof img.decode === 'function') {
        await img.decode();
      } else {
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });
      }

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No canvas context');
      ctx.drawImage(img, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to create blob');
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      toast.success('Image copied to clipboard!');
    } catch (err) {
      console.error('Copy image error:', err);
      try {
        await navigator.clipboard.writeText(imageUrl);
        toast.success('Image URL copied to clipboard!');
      } catch (clipboardErr) {
        toast.error('Failed to copy image.');
      }
    }
  };

  const handleExportExcel = async () => {
    try {
      const XLSX = await import("xlsx");
      const exportData = filteredDashboardOrders.map(order => {
        const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);

        return {
          "Order ID": getSerial(order.id),
          "Order Date": order.orderDate || order.functionDate,
          "Name": order.name,
          "Contact Number": formatPhoneNumber(order.phone),
          "Function Date": order.functionDate,
          "Dispatch Date": getOrderDisplayDispatchDate(order),
          "Chocolate Name": order.chocolate,
          "Count": order.count,
          "Chocolate Price": priceData.chocolatePrice,
          "Delivery Charge": order.isDeliveryFree ? 'Free' : priceData.deliveryCharge,
          "Discount": order.discount,
          "Total Price": priceData.totalPrice,
          "Payment": order.paymentStatus || "Pending",
          "Status": order.status
        };
      });

      if (exportData.length === 0) {
        toast.error("No Dashboard orders available to export.");
        return;
      }

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");
      XLSX.writeFile(workbook, `Dashboard_Orders_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success(`Successfully exported ${exportData.length} orders to Excel!`);
    } catch (err) {
      console.error("Dashboard Export Error:", err);
      toast.error("Failed to export Dashboard data to Excel.");
    }
  };

  const handleImportClick = () => { fileInputRef.current?.click(); };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      toast.error("Invalid file format. Please upload a valid Excel (.xlsx or .xls) file.");
      if (e.target) e.target.value = '';
      return;
    }

    try {
      const XLSX = await import("xlsx");
      const reader = new FileReader();

      reader.onload = async (event) => {
        try {
          const bstr = event.target?.result;
          const workbook = XLSX.read(bstr, { type: 'binary' });
          const worksheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[worksheetName];
          const data = XLSX.utils.sheet_to_json(worksheet);

          if (data && data.length > 0) {
            let importedCount = 0;
            for (const row of (data as any[])) {
              const rawName = row.Name || row.name || "";
              const rawPhone = row['Contact Number'] || row.Phone || row.phone || "";
              if (!rawName && !rawPhone) continue;

              const orderObj = {
                id: Date.now() + Math.random(),
                orderDate: formatToDisplayDate(row['Order Date'] || row.orderDate || row['Function Date'] || ""),
                name: String(rawName).trim(),
                phone: formatPhoneNumber(rawPhone),
                deliveryDate: formatToDisplayDate(row['Dispatch Date'] || row['Delivery Date'] || row.deliveryDate || row['Function Date'] || row.functionDate || row['Order Date'] || row.orderDate || ""),
                dispatchDate: formatToDisplayDate(row['Dispatch Date'] || row['Delivery Date'] || row.deliveryDate || row['Function Date'] || row.functionDate || row['Order Date'] || row.orderDate || ""),
                functionDate: formatToDisplayDate(row['Function Date'] || row.functionDate || row['Dispatch Date'] || row['Delivery Date'] || row.deliveryDate || ""),
                chocolate: String(row['Chocolate Name'] || row.Chocolate || row.chocolate || "").trim(),
                count: Number(row.Count || row.count) || 0,
                status: String(row.Status || row.status || "In Process").trim(),
                paymentStatus: String(row.Payment || row['Payment Status'] || row.paymentStatus || "Pending").trim(),
                address: String(row.Address || row.address || "").trim(),
                discount: Number(row.Discount || row.discount) || 0,
                isDeliveryFree: row['Delivery Charge'] === 'Free' || false,
                orderStatus: String(row['Order Status'] || row.orderStatus || "image edited (not paid)").trim(),
                category: String(row.Category || row.category || "chocolate").trim(),
                orderType: String(row['Order Type'] || row.orderType || "Thaaru").trim(),
                role: String(row.Role || row.role || (((row['Order Type'] || row.orderType) === 'Self') ? 'Self' : 'Others')).trim(),
                manualDeliveryFee: Number(row['Delivery Fee'] || row.manualDeliveryFee) || 0,
                advanceAmount: Number(row['Advance Amount'] || row.advanceAmount) || 0,
              };
              const priceData = calculatePriceInfo(orderObj.chocolate, orderObj.count, orderObj.discount, orderObj.isDeliveryFree, orderObj.paymentStatus, orderObj.category, customPricesMap, orderObj.manualDeliveryFee, orderObj.orderStatus, managedChocPricesMap, (orderObj as any).pricingType, (orderObj as any).manualProductPrice);
              const finalOrderObj = {
                ...orderObj,
                totalOrderPrice: priceData.fullTotalPrice || 0,
                itemSubtotal: priceData.fullChocolatePrice || 0,
                calculatedDeliveryFee: priceData.fullDeliveryCharge || 0
              };
              await addDoc(collection(db, "orders"), finalOrderObj);
              importedCount++;
            }
            if (importedCount > 0) {
              toast.success(`Successfully imported ${importedCount} orders to Dashboard!`);
            } else {
              toast.error("No valid order rows found in the uploaded file.");
            }
          } else {
            toast.error("The uploaded Excel file is empty or missing data.");
          }
        } catch (err) {
          console.error("Dashboard Import Error:", err);
          toast.error("Error parsing the Excel file contents. Ensure columns match the template.");
        }
      };

      reader.readAsBinaryString(file);
    } catch (err) {
      console.error("Dashboard Import Error:", err);
      toast.error("Error importing file.");
    }
    if (e.target) e.target.value = '';
  };


  const handleSendSMS = (order: any) => {
    const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);

    const qty = Number(order.count) || 0;
    const itemSubtotal = priceData.fullChocolatePrice;
    const deliveryAmt = priceData.fullDeliveryCharge;
    const totalAmt = priceData.fullTotalPrice;
    const unitPrice = priceData.unitPrice;

    const message = `Hello ${order.name},\nThank you for your order with SABI Return Gifts!\n\nOrder Details:\nItem: ${order.chocolate}\nQuantity: ${qty} (${qty} x ${unitPrice} = ${itemSubtotal}rs)\nDelivery Charge: ${deliveryAmt}rs\nTotal Amount: Rs.${totalAmt.toLocaleString()}\nDispatch Date: ${getOrderDisplayDispatchDate(order)}\nPayment Status: ${order.paymentStatus || 'Pending'}\n\nThank you!`;
    const smsUrl = `sms:+91${order.phone}?body=${encodeURIComponent(message)}`;
    window.open(smsUrl, '_self');
  };

  const generateWhatsAppMessage = (order: any) => {
    const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);

    const qty = Number(order.count) || 0;
    const itemSubtotal = priceData.fullChocolatePrice;
    const deliveryAmt = priceData.fullDeliveryCharge;
    const totalAmt = priceData.fullTotalPrice;
    const unitPrice = priceData.unitPrice;

    let msg = `Hello ${order.name},\n\nThank you for your order with SABI Return Gifts!\n\nOrder Details:\nItem: ${order.chocolate}\nQuantity: ${qty} (${qty} x ${unitPrice} = ${itemSubtotal}rs)`;
    msg += `\nDelivery Charge: ${deliveryAmt}rs`;
    if ((Number(order.discount) || 0) > 0) {
      msg += `\nDiscount: -${Number(order.discount)}rs`;
    }
    msg += `\nTotal Amount: Rs.${totalAmt.toLocaleString()}`;
    msg += `\nDispatch Date: ${getOrderDisplayDispatchDate(order)}`;
    msg += `\nPayment Status: ${order.paymentStatus || 'Pending'}`;
    msg += `\n\nThank you!`;
    return msg;
  };

  const handleWhatsAppClick = (order: any) => {
    setWhatsAppOrder(order);
    setWhatsAppMessage(generateWhatsAppMessage(order));
    setIsWhatsAppModalOpen(true);
  };


  const handleWhatsAppShare = () => {
    if (!whatsAppOrder) return;
    const phone = whatsAppOrder.phone.replace(/\D/g, '');
    const waUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(whatsAppMessage)}`;
    window.open(waUrl, '_blank');
    setIsWhatsAppModalOpen(false);
  };


  const handleCapturePreview = async () => {
    const element = document.getElementById("preview-modal-content");
    if (element) {
      try {
        let html2canvasObj;
        try {
          const module = await import("html2canvas");
          html2canvasObj = module.default;
        } catch (err) {
          alert("Error: 'html2canvas' package is missing!\nPlease run 'npm install html2canvas' in your terminal.");
          return;
        }

        const canvas = await html2canvasObj(element, {
          backgroundColor: "#fffcf9",
          scale: 3,
          useCORS: true,
          windowWidth: 480,
          logging: false,
          allowTaint: true
        });

        canvas.toBlob(async (blob) => {
          if (blob) {
            let copied = false;
            try {
              if (navigator.clipboard && window.ClipboardItem) {
                const item = new ClipboardItem({ "image/png": blob });
                await navigator.clipboard.write([item]);
                copied = true;
                toast.success("✅ Receipt Copied to Clipboard!");
              }
            } catch (clipboardErr) {
              console.warn("Clipboard copy failed, fallback to automatic download:", clipboardErr);
            }

            if (!copied) {
              try {
                const link = document.createElement("a");
                link.download = `Receipt_${Date.now()}.png`;
                link.href = canvas.toDataURL("image/png");
                link.click();
                toast.success("✅ Receipt downloaded as PNG image!");
              } catch (dlErr) {
                toast.error("Failed to copy or download receipt image.");
              }
            }
          }
        }, "image/png");

      } catch (error) {
        console.error("Error generating receipt image:", error);
      }
    }
  };
  const handleDownloadShipping = async () => {
    const element = document.getElementById("shipping-label-content");
    if (element) {
      try {
        const html2canvas = (await import("html2canvas")).default;
        // 4in x 6in standard at 300 DPI = 1200 x 1800 px
        // 384px CSS * 3.125 = 1200px, 576px CSS * 3.125 = 1800px
        const canvas = await html2canvas(element, {
          backgroundColor: "#ffffff",
          scale: 3.125,
          useCORS: true,
          logging: false
        });
        const dataUrl = canvas.toDataURL("image/jpeg", 1.0);
        const link = document.createElement("a");
        link.download = `Shipping_Label_4x6_${getSerial(shippingOrder.id)}.jpg`;
        link.href = dataUrl;
        link.click();
      } catch (err) {
        alert("Error downloading shipping label.");
      }
    }
  };

  const handlePrintShipping = async () => {
    if (!shippingOrder) return;
    try {
      const triggered = await printShippingLabels(
        [mapOrderToShippingLabelData(shippingOrder, getSerial)],
        { documentTitle: `Shipping Label 4x6 - ${getSerial(shippingOrder.id)}` }
      );
      if (!triggered) {
        toast.error("Unable to open print dialog. Please check your browser settings.");
      }
    } catch (err) {
      console.error("Shipping label print error:", err);
      toast.error("Failed to print shipping label.");
    }
  };

  const handleBulkPrintShipping = async () => {
    if (isBulkPrintingShipping) return;
    if (sortedDashboardOrders.length === 0) {
      toast.error("No filtered orders to print.");
      return;
    }

    setIsBulkPrintingShipping(true);
    const count = sortedDashboardOrders.length;
    toast.info(`Preparing ${count} shipping label${count === 1 ? "" : "s"} for printing...`);

    try {
      const labels = sortedDashboardOrders.map((order) =>
        mapOrderToShippingLabelData(order, getSerial)
      );
      const dateSuffix = deliveryDates.length > 0 ? ` - ${deliveryDates.join("_")}` : "";
      const triggered = await printShippingLabels(labels, {
        documentTitle: `Shipping Labels (${count})${dateSuffix}`,
      });
      if (!triggered) {
        toast.error("Unable to open print dialog. Please check your browser settings.");
      }
    } catch (err) {
      console.error("Bulk shipping print error:", err);
      toast.error("Failed to print shipping labels.");
    } finally {
      setIsBulkPrintingShipping(false);
    }
  };

  // 📸 SCREENSHOT MODE: Multi-page chunked export (Max 20 orders per image page)
  const handleScreenshotCapture = async () => {
    const allOrdersToExport = sortedDashboardOrders;
    if (allOrdersToExport.length === 0) {
      toast.error("No orders to capture!");
      return;
    }

    setIsScreenshotMode(true);

    const CHUNK_SIZE = 20; // Compact vertical height (~20 orders per page)
    const totalPages = Math.ceil(allOrdersToExport.length / CHUNK_SIZE);
    
    toast.info(`📸 Exporting ${totalPages} Screenshot Image(s)...`);

    // Store previous scroll positions
    const container = tableContainerRef.current;
    const prevContainerScrollTop = container ? container.scrollTop : 0;
    const prevContainerScrollLeft = container ? container.scrollLeft : 0;
    const prevWindowY = window.scrollY;
    const prevWindowX = window.scrollX;

    if (container) {
      container.scrollTop = 0;
      container.scrollLeft = 0;
    }
    if (screenshotTableRef.current) {
      screenshotTableRef.current.scrollTop = 0;
      screenshotTableRef.current.scrollLeft = 0;
    }
    window.scrollTo(0, 0);

    const capturedBlobs: { blob: Blob; fileName: string; dataUrl: string }[] = [];

    try {
      const html2canvas = (await import("html2canvas")).default;

      for (let p = 0; p < totalPages; p++) {
        const startIdx = p * CHUNK_SIZE;
        const endIdx = Math.min((p + 1) * CHUNK_SIZE, allOrdersToExport.length);
        const chunk = allOrdersToExport.slice(startIdx, endIdx);

        setScreenshotChunkOrders(chunk);
        setScreenshotPageInfo({
          page: p + 1,
          totalPages,
          startNum: startIdx + 1,
          endNum: endIdx,
          totalOrders: allOrdersToExport.length
        });

        // Fast delay for DOM update & layout reflow
        await new Promise(resolve => setTimeout(resolve, 400));

        if (container) {
          container.scrollTop = 0;
          container.scrollLeft = 0;
        }
        if (screenshotTableRef.current) {
          screenshotTableRef.current.scrollTop = 0;
          screenshotTableRef.current.scrollLeft = 0;
        }
        window.scrollTo(0, 0);

        const element = screenshotTableRef.current;
        if (element) {
          const canvas = await html2canvas(element, {
            backgroundColor: "#0d1527",
            scale: 2,
            useCORS: true,
            logging: false,
            allowTaint: true,
            scrollX: 0,
            scrollY: 0,
            windowWidth: Math.max(element.scrollWidth, 1200),
            windowHeight: element.scrollHeight,
          });

          const dateStr = new Date().toISOString().slice(0, 10);
          const fileName = totalPages > 1 
            ? `Sabi_Order_Records_${dateStr}_Part${p + 1}_of_${totalPages}.png`
            : `Sabi_Order_Records_${dateStr}.png`;

          const dataUrl = canvas.toDataURL("image/png");

          await new Promise<void>((res) => {
            canvas.toBlob((blob) => {
              if (blob) {
                capturedBlobs.push({ blob, fileName, dataUrl });
              }
              res();
            }, "image/png");
          });
        }
      }

      // Download / Copy all captured page images
      if (capturedBlobs.length > 0) {
        let clipboardCopied = false;
        try {
          if (navigator.clipboard && window.ClipboardItem) {
            const clipboardItems = capturedBlobs.map(b => new ClipboardItem({ "image/png": b.blob }));
            await navigator.clipboard.write(clipboardItems);
            clipboardCopied = true;
          }
        } catch (clipErr) {
          console.warn("Clipboard write fallback:", clipErr);
        }

        // Trigger automatic downloads for each captured page image with 350ms delay
        for (let bIdx = 0; bIdx < capturedBlobs.length; bIdx++) {
          const item = capturedBlobs[bIdx];
          const link = document.createElement("a");
          link.download = item.fileName;
          link.href = item.dataUrl;
          link.click();
          if (capturedBlobs.length > 1) {
            await new Promise(res => setTimeout(res, 350));
          }
        }

        if (capturedBlobs.length > 1) {
          toast.success(`✅ Downloaded ${capturedBlobs.length} Separate Screenshot Images (${allOrdersToExport.length} Orders total)!`);
        } else if (clipboardCopied) {
          toast.success("✅ Table Screenshot Copied to Clipboard & Downloaded!");
        } else {
          toast.success("✅ Table Screenshot downloaded as PNG image!");
        }
      }
    } catch (error) {
      console.error("Error capturing multi-page screenshot:", error);
      toast.error("Failed to generate screenshot.");
    } finally {
      setIsScreenshotMode(false);
      setScreenshotChunkOrders([]);
      if (container) {
        container.scrollTop = prevContainerScrollTop;
        container.scrollLeft = prevContainerScrollLeft;
      }
      window.scrollTo(prevWindowX, prevWindowY);
    }
  };

  const renderChocolateBadges = (chocString: string) => {
    if (!chocString) return null;
    const items = String(chocString).split(',').map(c => c.trim()).filter(Boolean);
    return (
      <div className="flex flex-wrap gap-x-1 gap-y-0.5 justify-center items-center text-center">
        {items.map((c, i) => (
          <span key={i} className="chocolate-badge text-amber-300 font-extrabold text-sm whitespace-nowrap drop-shadow-sm">
            {c}{i < items.length - 1 ? ',' : ''}
          </span>
        ))}
      </div>
    );
  };

  const liveFormPrice = calculatePriceInfo(formData.chocolate, formData.count, formData.discount, formData.isDeliveryFree || formData.isChennai, formData.paymentStatus, formData.category, customPricesMap, formData.manualDeliveryFee, formData.orderStatus, managedChocPricesMap, formData.pricingType, formData.manualProductPrice);


  const profilePicUrl = "/logo.jpeg";

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regData.name || !regData.username || !regData.password) return alert("Fill all fields");
    try {
      await addDoc(collection(db, "employees"), {
        ...regData,
        status: 'Pending',
        createdAt: new Date().toISOString()
      });
      logActivity(`Registered New Employee: ${regData.name} (@${regData.username})`, 'Employees');
      alert("Registration Request Sent! Account must be approved before login.");
      setShowRegisterModal(false);
      setRegData({ name: "", username: "", password: "" });
    } catch (err) { alert("Error connecting to Database!"); }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;

    const inputUser = username.trim().toLowerCase();
    const inputPass = password.trim();

    // 🛠️ FIX: "Subash G" ku bathila "subash g" nu mathunga
    if (inputUser === "subash g" && inputPass === "561997") {
      setIsLoggingIn(true);
      setTimeout(() => {
        setRole('Admin');
        setLoggedInName('Subash');
        setIsLoggedIn(true);
        setActiveTab('dashboard1');
        localStorage.setItem('isLoggedIn', 'true');
        localStorage.setItem('loggedInName', 'Subash');
        localStorage.setItem('role', 'Admin');
        localStorage.setItem('loginTimestamp', Date.now().toString());
        setLoginError("");
        setIsLoggingIn(false);
      }, 2000);
      return;
    }

    const emp = employees.find(
      (emp) => emp.username.toLowerCase() === inputUser && emp.password === inputPass
    );

    if (emp) {
      if (emp.status === 'Approved') {
        setIsLoggingIn(true);
        updateDoc(doc(db, "employees", emp.fireId), {
          isLive: true,
          lastLoginAt: new Date().toISOString()
        }).catch(err => console.error("Error setting live status:", err));

        setTimeout(() => {
          setRole('Employee');
          setLoggedInName(emp.name);
          setEmployeeId(emp.fireId);
          setIsLoggedIn(true);
          setActiveTab('dashboard1');
          localStorage.setItem('isLoggedIn', 'true');
          localStorage.setItem('loggedInName', emp.name);
          localStorage.setItem('role', 'Employee');
          localStorage.setItem('employeeId', emp.fireId);
          localStorage.setItem('loginTimestamp', Date.now().toString());
          setLoginError("");
          setIsLoggingIn(false);
        }, 2000);
      } else {
        setLoginError("Your account is still pending approval or declined.");
      }
    } else {
      setLoginError("Invalid Username or Password!");
    }
  };

  const handleLogout = () => {
    const storedEmpId = localStorage.getItem('employeeId');
    const storedRole = localStorage.getItem('role');
    if (storedRole === 'Employee' && storedEmpId) {
      updateDoc(doc(db, "employees", storedEmpId), {
        isLive: false
      }).catch(err => console.error("Error revoking live status:", err));
    }

    if (supabaseSignOut) {
      supabaseSignOut().catch(err => console.error("Supabase signOut error:", err));
    }

    setIsLoggedIn(false);
    setUsername("");
    setPassword("");
    setLoggedInName("");
    setEmployeeId("");
    setAttendanceWallpaper("");
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('loggedInName');
    localStorage.removeItem('role');
    localStorage.removeItem('employeeId');
    localStorage.removeItem('loginTimestamp');
  };

  // Auto-logout after 24 hours of login (both Admin and Employee)
  useEffect(() => {
    if (!isLoggedIn) return;

    const checkSession = () => {
      const loginTime = localStorage.getItem('loginTimestamp');
      if (!loginTime) {
        localStorage.setItem('loginTimestamp', Date.now().toString());
        return;
      }
      const diff = Date.now() - Number(loginTime);
      const limit = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
      if (diff >= limit) {
        handleLogout();
      }
    };

    checkSession();
    const interval = setInterval(checkSession, 10000); // Check session timeout every 10 seconds

    return () => clearInterval(interval);
  }, [isLoggedIn]);

  if (isLoggingIn) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#2d1b14] relative overflow-hidden">
        {/* Decorative background radial gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#5e3827] via-[#2d1b14] to-[#1a0f0b] opacity-80 animate-pulse" style={{ animationDuration: '6s' }}></div>

        {/* Animated ambient light spots */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#8b5a3e] rounded-full blur-[120px] opacity-20 animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#7c4d36] rounded-full blur-[120px] opacity-20 animate-pulse" style={{ animationDelay: '1s' }}></div>

        <div className="relative z-10 w-full max-w-sm flex flex-col items-center p-8 text-center">
          {/* Logo container with animated glow and pulse border */}
          <div className="relative w-32 h-32 mb-8 flex items-center justify-center">
            {/* Spinning/glowing gradient border */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#8b5a3e] via-[#e8dccb] to-[#4a2c1d] animate-spin" style={{ animationDuration: '3s' }}></div>
            {/* Outer pulse */}
            <div className="absolute -inset-2 rounded-full border border-amber-500/20 animate-ping" style={{ animationDuration: '2s' }}></div>
            {/* Inner mask to keep image circular */}
            <div className="absolute inset-[4px] rounded-full overflow-hidden bg-[#2d1b14] border-4 border-[#2d1b14]">
              <img
                src="/logo.jpeg"
                alt="Logo"
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover select-none"
                onError={(e) => {
                  // Fallback icon if logo fails to load
                  e.currentTarget.style.display = 'none';
                  const fb = e.currentTarget.parentElement?.querySelector('.fallback-icon');
                  if (fb) fb.classList.remove('hidden');
                }}
              />
              <div className="fallback-icon hidden w-full h-full flex items-center justify-center bg-[#4a2c1d] text-amber-100">
                <span className="text-3xl font-black">RC</span>
              </div>
            </div>
          </div>

          {/* SaaS-style loading text and dynamic progress */}
          <div className="space-y-4 w-full">
            <h3 className="text-xl font-bold text-amber-100 tracking-wider animate-pulse">
              Authenticating...
            </h3>

            {/* Continuous loading bar */}
            <div className="w-48 h-1.5 bg-[#4a2c1d]/50 rounded-full overflow-hidden mx-auto border border-[#8b5a3e]/20 relative">
              <div className="absolute top-0 bottom-0 left-0 w-1/2 bg-gradient-to-r from-[#8b5a3e] to-[#e8dccb] rounded-full animate-loading-bar"></div>
            </div>

            <p className="text-sm font-semibold text-[#a8826d] tracking-widest uppercase animate-pulse">
              loading
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <Login 
        onLoginSuccess={(userData) => {
          setIsLoggedIn(true);
          if (userData?.role) setRole(userData.role);
          if (userData?.name) setLoggedInName(userData.name);
          if (userData?.employeeId) setEmployeeId(userData.employeeId);
          setActiveTab('dashboard1');
        }} 
      />
    );
  }

  return (
    <div className={`flex h-[100dvh] min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden font-sans bg-[#0b1329] text-slate-100 relative ${isExportPreviewOpen || isReportPreviewOpen ? 'print:hidden' : ''} ${isWallpaperActive ? 'wallpaper-active' : ''}`}>

      <datalist id="discount-suggestions">
        <option value="0" />
        <option value="50" />
        <option value="100" />
        <option value="150" />
        <option value="200" />
        <option value="500" />
      </datalist>

      {isSidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-20 lg:hidden print:hidden backdrop-blur-xs" onClick={() => setIsSidebarOpen(false)} />
      )}

      <aside className={`bg-[#1c2230] border-r border-slate-800 transition-all duration-300 ease-in-out print:hidden flex-shrink-0 absolute lg:relative z-30 h-full overflow-hidden ${isSidebarOpen ? 'w-56' : 'w-0'}`}>
        <div className="w-56 h-full flex flex-col justify-between">
          <div className="overflow-y-auto flex-1 select-none">
            <div className={`p-6 flex flex-col items-center border-b border-slate-700/60 relative`}>
              <button onClick={() => setIsSidebarOpen(false)} className="absolute top-4 right-4 lg:hidden p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg">
                <X size={20} />
              </button>
              <div className="relative w-20 h-20 mb-3 rounded-full p-1 bg-gradient-to-br from-blue-400 via-blue-600 to-indigo-800 shadow-[0_0_15px_rgba(59,130,246,0.8)] flex items-center justify-center">
                <div className="w-full h-full rounded-full border-[3px] border-white overflow-hidden bg-slate-900 shadow-inner">
                  <img src={profilePicUrl} alt="Profile" className="w-full h-full object-cover" loading="lazy" decoding="async" onError={(e) => (e.currentTarget.style.display = "none")} />
                </div>
              </div>

              <h2 className={`font-extrabold text-2xl text-white tracking-wide`} style={{ textShadow: "0 2px 4px rgba(0,0,0,0.4)" }}>
                {loggedInName}
              </h2>

              {role === 'Admin' && (
                <span className={`text-xs text-white font-black px-4 py-1 rounded-full mt-2 border border-blue-400 bg-gradient-to-r from-blue-500 to-blue-700 shadow-sm`}>
                  Admin
                </span>
              )}
            </div>

            <nav className="p-4 space-y-2.5 mt-3">
              <button
                onClick={() => { setActiveTab('dashboard1'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'dashboard1' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <Home size={18} className={showSidebarHighlight && activeTab === 'dashboard1' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Dashboard 1</span>
              </button>

              <button
                onClick={() => { setActiveTab('daily_tasks'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'daily_tasks' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <ClipboardList size={18} className={showSidebarHighlight && activeTab === 'daily_tasks' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Daily Tasks</span>
              </button>

              <button
                onClick={() => { setActiveTab('dashboard2'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'dashboard2' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <Package size={18} className={showSidebarHighlight && activeTab === 'dashboard2' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Dashboard 2</span>
              </button>

              {/* Products Section directly under Dashboard 2 */}
              <button
                onClick={() => { setActiveTab('products'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'products' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <ShoppingBag size={18} className={showSidebarHighlight && activeTab === 'products' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Products</span>
              </button>

              <button
                onClick={() => { setActiveTab('inventories'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'inventories' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <Archive size={18} className={showSidebarHighlight && activeTab === 'inventories' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Inventories</span>
              </button>

              <button
                onClick={() => {
                  setIsReportsAuthModalOpen(true);
                  setReportsPassword("");
                  setReportsAuthError("");
                  if (window.innerWidth < 1024) setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'reports' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <TrendingUp size={18} className={showSidebarHighlight && activeTab === 'reports' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Reports</span>
              </button>

              <button
                onClick={() => { setActiveTab('attendance'); setShowSidebarHighlight(true); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${showSidebarHighlight && activeTab === 'attendance' ? 'bg-[#292e42] border border-blue-500/50 border-l-4 border-l-blue-500 text-white font-extrabold shadow-lg shadow-indigo-950/50 scale-[1.02]' : 'bg-[#2a303c] hover:bg-[#343c4b] text-slate-100 hover:text-white border border-slate-700/50 font-bold'}`}>
                <Calendar size={18} className={showSidebarHighlight && activeTab === 'attendance' ? 'text-blue-400 drop-shadow-md' : 'text-slate-300'} />
                <span>Attendance Log</span>
              </button>

            </nav>
          </div>

          <div className="p-4 border-t border-slate-700/60 space-y-2">
            <button
              onClick={() => {
                setIsHistoryAuthModalOpen(true);
                setHistoryPassword("");
                setHistoryAuthError("");
                if (window.innerWidth < 1024) setIsSidebarOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl text-purple-200 bg-[#2b274c] hover:bg-[#383363] hover:text-white border border-purple-500/40 hover:shadow-md active:scale-95 font-bold transition-all duration-300 shadow-sm cursor-pointer"
            >
              <History size={18} /> History
            </button>
            <button
              onClick={() => {
                setIsTrashOpen(true);
                if (window.innerWidth < 1024) setIsSidebarOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl text-amber-200 bg-[#3a3028] hover:bg-[#4a3e33] hover:text-white border border-amber-500/40 hover:shadow-md active:scale-95 font-bold transition-all duration-300 shadow-sm cursor-pointer"
            >
              <Trash2 size={18} /> Trash Bin
            </button>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl text-rose-200 bg-[#3d232a] hover:bg-[#522935] hover:text-white border border-rose-500/40 hover:shadow-md active:scale-95 font-black transition-all duration-300 shadow-sm cursor-pointer"
            >
              <Power size={18} /> Logout
            </button>
          </div>
        </div>
      </aside>

      <main
        className="flex-1 flex flex-col h-full w-full min-w-0 max-w-full overflow-hidden print:overflow-visible shadow-[inset_0_5px_20px_rgba(0,0,0,0.6)] transition-all duration-500 relative"
        style={{
          backgroundImage: activeTab === 'daily_tasks' && dailyTasksWallpaper
            ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${dailyTasksWallpaper.startsWith('data:image') || dailyTasksWallpaper.startsWith('http') ? `url(${dailyTasksWallpaper})` : dailyTasksWallpaper
            }`
            : activeTab === 'daily_tasks'
              ? 'linear-gradient(to bottom right, #0f172a, #1e3a5f, rgba(96, 165, 250, 0.3))'
              : activeTab === 'dashboard1' && d1Wallpaper
                ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${d1Wallpaper.startsWith('data:image') || d1Wallpaper.startsWith('http') ? `url(${d1Wallpaper})` : d1Wallpaper
                }`
                : activeTab === 'dashboard2' && d2Wallpaper
                  ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${d2Wallpaper.startsWith('data:image') || d2Wallpaper.startsWith('http') ? `url(${d2Wallpaper})` : d2Wallpaper
                  }`
                  : activeTab === 'inventories' && invWallpaper
                    ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${invWallpaper.startsWith('data:image') || invWallpaper.startsWith('http') ? `url(${invWallpaper})` : invWallpaper
                    }`
                    : activeTab === 'tracking' && trackWallpaper
                      ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${trackWallpaper.startsWith('data:image') || trackWallpaper.startsWith('http') ? `url(${trackWallpaper})` : trackWallpaper
                      }`
                      : activeTab === 'reports' && reportsWallpaper
                        ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${reportsWallpaper.startsWith('data:image') || reportsWallpaper.startsWith('http') ? `url(${reportsWallpaper})` : reportsWallpaper
                        }`
                        : activeTab === 'attendance' && attendanceWallpaper
                          ? `linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.45)), ${attendanceWallpaper.startsWith('data:image') || attendanceWallpaper.startsWith('http') ? `url(${attendanceWallpaper})` : attendanceWallpaper
                          }`
                          : 'linear-gradient(to bottom right, #080d19, #0d1527, #101c36)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundAttachment: 'scroll'
        }}
      >

        {!showHeader && (
          <div className="px-3 sm:px-4 md:px-6 pt-3 pb-1 flex items-center gap-2 print:hidden z-30 shrink-0">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 text-blue-200 bg-[#19233b] hover:bg-[#233152] rounded-xl shadow-md transition-colors border border-blue-800/60 cursor-pointer flex items-center justify-center"
              title="Toggle Menu"
            >
              <Menu size={18} />
            </button>
            <button
              onClick={() => setShowHeader(true)}
              className="px-3 py-2 text-xs font-bold text-blue-200 bg-[#19233b] hover:bg-[#233152] rounded-xl shadow-md transition-colors border border-blue-800/60 cursor-pointer flex items-center gap-1.5"
              title="Show Header"
            >
              <Eye size={14} className="text-blue-400" /> Show Header
            </button>
          </div>
        )}

        {showHeader && (
          <header className="bg-[#0e1628] border-b border-blue-900/50 px-3 sm:px-4 md:px-8 py-3 sm:py-4 flex justify-between items-center shadow-md relative z-50 print:hidden gap-3 flex-wrap md:flex-nowrap min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 md:gap-5 min-w-0">
              <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-blue-200 bg-[#19233b] hover:bg-[#233152] rounded-lg transition-colors border border-blue-800/60 shrink-0 cursor-pointer" title="Toggle Menu">
                <Menu size={22} />
              </button>
              <button onClick={() => setShowHeader(false)} className="p-2 text-blue-200 bg-[#19233b] hover:bg-[#233152] rounded-lg transition-colors border border-blue-800/60 shrink-0 cursor-pointer" title="Hide Header">
                <EyeOff size={22} />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl md:text-2xl lg:text-3xl font-black text-white truncate max-w-[200px] sm:max-w-md lg:max-w-none">
                  {activeTab === 'dashboard1' && 'Order Management (Chocolates)'}
                  {activeTab === 'dashboard2' && 'Order Management (Products)'}
                  {activeTab === 'products' && 'Products Management'}
                  {activeTab === 'tracking' && 'Orders Tracking Center'}
                  {activeTab === 'reports' && 'Analytics & Reports'}
                  {activeTab === 'inventories' && 'Inventory Management'}
                  {activeTab === 'daily_tasks' && 'Daily Task Management Board'}
                  {activeTab === 'random_picker' && 'Monthly Winner Picker'}
                </h1>
                <p className="hidden md:block text-xs sm:text-sm text-blue-300 font-medium truncate">
                  {(activeTab === 'dashboard1' || activeTab === 'dashboard2') && 'Track your deliveries and statuses securely.'}
                  {activeTab === 'products' && 'Manage all products, selling prices, wholesale costs, and profit margins.'}
                  {activeTab === 'tracking' && 'Search and trace live order statuses.'}
                  {activeTab === 'reports' && 'View your sales and item statistics.'}
                  {activeTab === 'inventories' && 'Track live chocolate stock & manual entries.'}
                  {activeTab === 'daily_tasks' && 'Track your daily operations, follow-ups, and customer pipeline.'}
                  {activeTab === 'random_picker' && 'Draw monthly random winners for cashback rewards (Instagram Reels ready).'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <div className="hidden sm:block text-right">
                <p className="text-xl sm:text-2xl font-black text-white tracking-wide uppercase leading-none">Sabi</p>
                <p className="text-xs font-bold text-blue-400 tracking-widest uppercase">return Gifts</p>
              </div>
              <div
                className="w-10 h-10 sm:w-14 sm:h-14 rounded-full p-0.5 sm:p-1 bg-gradient-to-br from-blue-400 via-blue-600 to-indigo-800 shadow-md flex items-center justify-center select-none shrink-0"
              >
                <div className="w-full h-full rounded-full border sm:border-2 border-white overflow-hidden bg-slate-900 shadow-inner">
                  <img src={profilePicUrl} alt="Profile" className="w-full h-full object-cover" loading="lazy" decoding="async" onError={(e) => (e.currentTarget.style.display = "none")} />
                </div>
              </div>
            </div>
          </header>
        )}

        <div className="flex-1 overflow-y-auto custom-scrollbar p-2 sm:p-3 md:p-4 print:p-0 print:overflow-visible flex flex-col min-h-0 min-w-0 max-w-full">

          {activeTab === 'daily_tasks' && (
            <div className="w-full min-h-full pb-16 lg:pb-0 lg:h-full animate-in fade-in duration-300">
              <Suspense fallback={<div className="p-12 text-center text-slate-400 font-bold animate-pulse">Loading Tasks Board...</div>}>
                <DailyTasksBoard
                  onWallpaperChange={() => {
                    setDailyTasksWallpaper(localStorage.getItem('sabi_daily_tasks_wallpaper') || "");
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* ================= PRODUCTS MANAGEMENT SECTION ================= */}
          {activeTab === 'products' && (
            <div className="space-y-6 print:hidden animate-in fade-in duration-300 pb-16">
              
              {/* 🟢 TOP SAAS PRODUCTS HEADER (Requirements 2, 3, 4, 5, 9, 25) */}
              <div className="bg-[#0d1527] p-4 sm:p-5 md:p-6 rounded-[2rem] shadow-2xl border border-white/15 flex flex-col gap-4">
                {/* ROW 1: Title & Result Count on Left; Categories & New Listing on Right */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* LEFT: Title & Dynamic Current Result Count (Requirement 2 & 19) */}
                  <div className="flex items-center gap-3.5 shrink-0">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 flex items-center justify-center text-white shadow-xl shadow-blue-950/60 shrink-0">
                      <ShoppingBag size={22} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                          Products
                        </h2>
                        {productTypeFilter !== 'all' && (
                          <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${productTypeFilter === 'Combo set' ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'}`}>
                            {productTypeFilter}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 font-semibold mt-0.5 flex items-center gap-1.5">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>{productCountDisplay}</span>
                      </p>
                    </div>
                  </div>

                  {/* RIGHT: Categories Manager & + New Listing Action Buttons */}
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    {/* Manage Categories Action Button */}
                    <button
                      type="button"
                      onClick={() => setIsCategoryManagementOpen(true)}
                      className="px-3.5 py-2.5 bg-[#15213b] hover:bg-[#1d2b4d] border border-white/20 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm active:scale-95"
                      title="Manage Product Categories"
                    >
                      <Tag size={15} className="text-emerald-400" />
                      <span>Categories</span>
                    </button>

                    {/* 🟢 + NEW LISTING BUTTON (Requirement 9 & 10) - Single + icon */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEditingProduct(null);
                        setIsProductListingModalOpen(true);
                      }}
                      className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black transition-all shadow-lg shadow-blue-600/30 hover:shadow-xl hover:shadow-blue-600/40 flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 shrink-0"
                    >
                      <Plus size={16} strokeWidth={3} />
                      <span>New Listing</span>
                    </button>
                  </div>
                </div>

                {/* ROW 2: Horizontally Stretched Search Bar on Left + Filter Dropdowns on Right */}
                <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-3 border-t border-white/10">
                  {/* Large Horizontally Stretched Search Bar (Requirement 2 & 3) */}
                  <div className="flex-1 min-w-[240px]">
                    <div className="relative group">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-400 transition-colors" size={17} />
                      <input
                        type="text"
                        placeholder="Search Products (name, combo, category, SKU)..."
                        value={productSearchQuery}
                        onChange={(e) => setProductSearchQuery(e.target.value)}
                        className="w-full pl-11 pr-10 py-2.5 bg-[#15213b] border border-white/20 hover:border-white/30 rounded-xl text-xs sm:text-sm font-semibold text-white placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 transition-all shadow-inner"
                      />
                      {productSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setProductSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Filter Dropdowns Group (Category, Sort, Type) */}
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
                    {/* Category Filter Dropdown (Requirement 4) */}
                    <div className="relative">
                      <select
                        aria-label="Filter products by category"
                        value={productCategoryFilter}
                        onChange={(e) => {
                          if (e.target.value === '__manage__') {
                            setIsCategoryManagementOpen(true);
                          } else if (e.target.value === '__add_new__') {
                            setIsQuickAddCategoryOpen(true);
                          } else {
                            setProductCategoryFilter(e.target.value);
                          }
                        }}
                        className="pl-3.5 pr-8 py-2.5 bg-[#15213b] border border-white/20 hover:border-white/30 rounded-xl text-xs font-bold text-white outline-none focus:border-blue-400 cursor-pointer appearance-none transition-colors shadow-sm"
                      >
                        <option value="all" className="bg-[#15213b] text-white">All Categories ({customProducts.length})</option>
                        {productCategories.map((cat) => {
                          const catCount = customProducts.filter(p => (p.category || '').toLowerCase() === cat.name.toLowerCase()).length;
                          return (
                            <option key={cat.id} value={cat.name} className="bg-[#15213b] text-white">
                              {cat.name} ({catCount})
                            </option>
                          );
                        })}
                        <option value="__add_new__" className="bg-emerald-950 text-emerald-300 font-extrabold">+ Add New Category</option>
                        <option value="__manage__" className="bg-slate-900 text-amber-300 font-extrabold">⚙️ Manage Categories</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                        <ChevronDown size={14} />
                      </div>
                    </div>

                    {/* Sort Dropdown (Requirement 5) */}
                    <div className="relative">
                      <select
                        aria-label="Sort products"
                        value={productSortFilter}
                        onChange={(e) => setProductSortFilter(e.target.value as any)}
                        className="pl-3.5 pr-8 py-2.5 bg-[#15213b] border border-white/20 hover:border-white/30 rounded-xl text-xs font-bold text-white outline-none focus:border-blue-400 cursor-pointer appearance-none transition-colors shadow-sm"
                      >
                        <option value="default" className="bg-[#15213b] text-white">Sort: Manual / Order Added</option>
                        <option value="az" className="bg-[#15213b] text-white">Sort: A → Z</option>
                        <option value="za" className="bg-[#15213b] text-white">Sort: Z → A</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                        <ChevronDown size={14} />
                      </div>
                    </div>

                    {/* Type Filter Pill Dropdown */}
                    <div className="relative">
                      <select
                        aria-label="Filter products by type"
                        value={productTypeFilter}
                        onChange={(e) => setProductTypeFilter(e.target.value)}
                        className="pl-3 pr-7 py-2.5 bg-[#15213b] border border-white/20 rounded-xl text-xs font-bold text-white outline-none cursor-pointer appearance-none focus:border-amber-400 transition-colors"
                      >
                        <option value="all" className="bg-[#15213b] text-white">All Types</option>
                        <option value="Single product" className="bg-[#15213b] text-cyan-300">Single Products ({singleProductsCount})</option>
                        <option value="Combo set" className="bg-[#15213b] text-purple-300">Combo Sets ({comboSetsCount})</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-400">
                        <ChevronDown size={13} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Filters Summary Bar (if any product filter is active) */}
                {(productCategoryFilter !== 'all' || productSearchQuery || productSortFilter !== 'default' || productTypeFilter !== 'all') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs animate-in fade-in">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-400 font-bold">Active Filters:</span>
                      {productCategoryFilter !== 'all' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/40 text-[11px] font-bold">
                          Category: {productCategoryFilter}
                          <X size={12} className="cursor-pointer hover:text-white" onClick={() => setProductCategoryFilter('all')} />
                        </span>
                      )}
                      {productSearchQuery && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-bold">
                          Search: "{productSearchQuery}"
                          <X size={12} className="cursor-pointer hover:text-white" onClick={() => setProductSearchQuery('')} />
                        </span>
                      )}
                      {productTypeFilter !== 'all' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[11px] font-bold">
                          Type: {productTypeFilter}
                          <X size={12} className="cursor-pointer hover:text-white" onClick={() => setProductTypeFilter('all')} />
                        </span>
                      )}
                      {productSortFilter !== 'default' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold">
                          Sort: {productSortFilter === 'az' ? 'A → Z' : 'Z → A'}
                          <X size={12} className="cursor-pointer hover:text-white" onClick={() => setProductSortFilter('default')} />
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductSearchQuery('');
                        setProductCategoryFilter('all');
                        setProductSortFilter('default');
                        setProductTypeFilter('all');
                      }}
                      className="text-[11px] text-amber-400 hover:text-amber-300 underline font-bold cursor-pointer"
                    >
                      Clear Product Filters
                    </button>
                  </div>
                )}
              </div>

              {/* 🟢 PRODUCTS TABLE & LISTING (Requirements 13, 14, 17, 18, 24) */}
              <div className="bg-[#0d1527] p-5 md:p-6 rounded-[2rem] shadow-2xl border border-white/15 text-white">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-5 pb-4 border-b border-white/10">
                  <div>
                    <h3 className="text-lg md:text-xl font-black text-white flex items-center gap-2">
                      <ShoppingBag className="text-blue-400" size={20} />
                      <span>Product Listings Catalog ({filteredProducts.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      SaaS catalog with real sold units, category tracking, and auto-calculated profit margins.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 font-semibold">
                      Total Listings: <strong className="text-white">{customProducts.length}</strong>
                    </span>
                  </div>
                </div>

                {/* Empty State when no products exist at all */}
                {customProducts.length === 0 ? (
                  <div className="py-20 text-center space-y-4">
                    <div className="w-16 h-16 rounded-3xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mx-auto text-blue-400 shadow-xl">
                      <Package size={36} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-white">No products in your catalog yet</h4>
                      <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                        Get started by adding your first single product listing or combo gift set.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEditingProduct(null);
                        setIsProductListingModalOpen(true);
                      }}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black shadow-lg shadow-blue-600/30 transition-all cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Plus size={15} />
                      <span>+ Create First Listing</span>
                    </button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  /* Empty State when filtered results = 0 (Requirement 24) */
                  <div className="py-20 text-center space-y-4">
                    <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto text-amber-400 shadow-xl">
                      <Package size={36} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-white">No products found</h4>
                      <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                        No product listings match your current search criteria or category filter.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductSearchQuery('');
                        setProductCategoryFilter('all');
                        setProductSortFilter('default');
                        setProductTypeFilter('all');
                      }}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black shadow-lg shadow-blue-600/30 transition-all cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RotateCcw size={14} />
                      <span>Clear Filters</span>
                    </button>
                  </div>
                ) : (
                  /* Products Table */
                  <div className="overflow-x-auto rounded-2xl border border-white/10 shadow-inner responsive-table-container custom-scrollbar min-w-0 max-w-full">
                    <table className="w-full text-left border-collapse text-xs md:text-sm">
                      <thead>
                        <tr className="bg-[#15213b] border-b border-white/10 text-slate-300 uppercase tracking-wider text-[11px] font-black">
                          <th className="py-3.5 px-3 text-center w-28 select-none">
                            <div className="flex items-center justify-center gap-1 text-[10px] text-amber-300/90 font-black" title="Drag rows, click number, or use arrows to reorder">
                              <GripVertical size={12} className="text-slate-400" />
                              <span># ORDER</span>
                            </div>
                          </th>
                          <th className="py-3.5 px-4 min-w-[220px]">Item / Combo Name</th>
                          <th className="py-3.5 px-3.5 text-center min-w-[120px]">Category</th>
                          <th className="py-3.5 px-3 text-center min-w-[110px]">Type</th>
                          <th className="py-3.5 px-3.5 text-center min-w-[90px]">Units Sold</th>
                          <th className="py-3.5 px-4 text-right">Wholesale (₹)</th>
                          <th className="py-3.5 px-4 text-right">Selling (₹)</th>
                          <th className="py-3.5 px-4 text-right min-w-[120px]">Profit (₹)</th>
                          <th className="py-3.5 px-3 text-center min-w-[210px] whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredProducts.map((prod, index) => {
                          const sellPrice = Number(prod.price ?? prod.sellingPrice) || 0;
                          const wholePrice = Number(prod.wholesalePrice ?? prod.discountPrice) || 0;
                          const profit = sellPrice - wholePrice;
                          const marginPct = wholePrice > 0 ? Math.round((profit / wholePrice) * 100) : 100;
                          const pType = prod.productType || "Single product";
                          const isComboItem = pType === "Combo set";
                          const sold = productSoldCountMap[(prod.name || '').trim().toLowerCase()] || 0;

                          return (
                            <tr
                              key={prod.fireId || index}
                              draggable={productSortFilter === 'default'}
                              onDragStart={(e) => {
                                setDraggedProductIndex(index);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverProductIndex !== index) {
                                  setDragOverProductIndex(index);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (draggedProductIndex !== null && draggedProductIndex !== index) {
                                  handleMoveProduct(draggedProductIndex, index);
                                }
                                setDraggedProductIndex(null);
                                setDragOverProductIndex(null);
                              }}
                              onDragEnd={() => {
                                setDraggedProductIndex(null);
                                setDragOverProductIndex(null);
                              }}
                              className={`hover:bg-[#15213b]/60 transition-all ${
                                dragOverProductIndex === index ? 'bg-blue-600/25 border-y-2 border-amber-400 shadow-md' : ''
                              } ${draggedProductIndex === index ? 'opacity-30' : ''}`}
                            >
                              {/* # / Index with Manual Reorder Controls */}
                              <td className="py-3.5 px-2.5 text-center">
                                {editingOrderProductFireId === prod.fireId ? (
                                  <div className="inline-flex items-center justify-center gap-1 bg-[#090e1a] p-1 rounded-xl border border-amber-400 shadow-xl animate-in zoom-in-95 duration-150">
                                    <input
                                      type="number"
                                      min={1}
                                      max={filteredProducts.length}
                                      value={targetPositionInput}
                                      onChange={(e) => setTargetPositionInput(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          const target = parseInt(targetPositionInput, 10);
                                          if (!isNaN(target) && target >= 1 && target <= filteredProducts.length) {
                                            handleMoveProduct(index, target - 1);
                                          }
                                          setEditingOrderProductFireId(null);
                                        } else if (e.key === 'Escape') {
                                          setEditingOrderProductFireId(null);
                                        }
                                      }}
                                      autoFocus
                                      className="w-10 px-1 py-1 text-center text-xs font-black bg-[#15213b] text-amber-300 rounded-lg border border-amber-500/50 outline-none focus:border-amber-400"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const target = parseInt(targetPositionInput, 10);
                                        if (!isNaN(target) && target >= 1 && target <= filteredProducts.length) {
                                          handleMoveProduct(index, target - 1);
                                        }
                                        setEditingOrderProductFireId(null);
                                      }}
                                      className="p-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 transition-colors cursor-pointer"
                                      title="Confirm order move"
                                    >
                                      <Check size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingOrderProductFireId(null)}
                                      className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 transition-colors cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center justify-center gap-1.5 select-none">
                                    {/* Drag Grip Handle */}
                                    <div
                                      className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-amber-400 p-0.5 rounded transition-colors"
                                      title="Drag to reorder row"
                                    >
                                      <GripVertical size={13} />
                                    </div>

                                    {/* Clickable Order Number Badge */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingOrderProductFireId(prod.fireId);
                                        setTargetPositionInput(String(index + 1));
                                      }}
                                      className="min-w-[28px] h-7 px-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 border border-amber-500/30 hover:border-amber-400 text-amber-400 hover:text-amber-300 font-black text-xs transition-all cursor-pointer flex items-center justify-center shadow-sm group"
                                      title={`Click to change position directly (Currently #${index + 1})`}
                                    >
                                      <span>{index + 1}</span>
                                    </button>

                                    {/* Up / Down Micro Arrows */}
                                    <div className="flex flex-col gap-0.5">
                                      <button
                                        type="button"
                                        disabled={index === 0}
                                        onClick={() => handleMoveProduct(index, index - 1)}
                                        className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300 disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                                        title="Move Up 1 position"
                                      >
                                        <ChevronUp size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={index === filteredProducts.length - 1}
                                        onClick={() => handleMoveProduct(index, index + 1)}
                                        className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300 disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                                        title="Move Down 1 position"
                                      >
                                        <ChevronDown size={11} />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </td>

                              {/* Item / Combo Name with Primary Image */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  {prod.images && prod.images.length > 0 ? (
                                    <img
                                      src={prod.images[0]}
                                      alt={prod.name}
                                      loading="lazy"
                                      decoding="async"
                                      width="40"
                                      height="40"
                                      onClick={() => setProductViewModalProduct(prod)}
                                      className="w-10 h-10 rounded-xl object-cover border border-white/20 shadow-sm cursor-pointer hover:scale-110 transition-transform shrink-0"
                                      title="Click to view product details and images"
                                    />
                                  ) : (
                                    <div
                                      onClick={() => setProductViewModalProduct(prod)}
                                      className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center font-black text-xs border border-blue-500/30 shrink-0 cursor-pointer"
                                    >
                                      {prod.name ? prod.name.charAt(0).toUpperCase() : 'P'}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => setProductViewModalProduct(prod)}
                                      className="font-extrabold text-white tracking-wide text-left truncate block hover:text-blue-300 transition-colors cursor-pointer"
                                    >
                                      {prod.name}
                                    </button>
                                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                                      {prod.sku && <span className="font-mono text-cyan-300">{prod.sku}</span>}
                                      {isComboItem && prod.comboProducts && (
                                        <span className="text-purple-300 font-semibold">
                                          ({prod.comboProducts.length} items bundled)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* Category Badge (Requirement 4 & 16) */}
                              <td className="py-3.5 px-3.5 text-center">
                                {prod.category ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1a2642] text-slate-200 border border-white/10 shadow-sm">
                                    <Tag size={11} className="text-amber-400" />
                                    {prod.category}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 text-[11px] italic">Unassigned</span>
                                )}
                              </td>

                              {/* Product Type (Requirement 11) */}
                              <td className="py-3.5 px-3 text-center">
                                {isComboItem ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-sm">
                                    <Boxes size={12} className="text-purple-400" />
                                    Combo set
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm">
                                    <Package size={12} className="text-cyan-400" />
                                    Single product
                                  </span>
                                )}
                              </td>

                              {/* Units Sold Count (Requirement 18: actual sales from orders, never hardcoded) */}
                              <td className="py-3.5 px-3.5 text-center">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  <ShoppingBag size={11} className="text-amber-400" />
                                  Sold: {sold}
                                </span>
                              </td>

                              {/* Wholesale Price */}
                              <td className="py-3.5 px-4 text-right font-black text-blue-400">
                                ₹{wholePrice.toLocaleString()}
                              </td>

                              {/* Selling Price */}
                              <td className="py-3.5 px-4 text-right font-black text-emerald-400">
                                ₹{sellPrice.toLocaleString()}
                              </td>

                              {/* Profit & Margin */}
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex flex-col items-end">
                                  <span className={`font-black text-sm ${profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    ₹{profit.toLocaleString()}
                                  </span>
                                  <span className={`text-[10px] font-bold ${profit >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>
                                    {marginPct}% margin
                                  </span>
                                </div>
                              </td>

                              {/* Actions: View (Eye), Copy (Copy), Edit (Pencil), Upload (Image), Delete (Trash) */}
                              <td className="py-3.5 px-3 text-center min-w-[210px] whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-2">
                                  {/* View Button (Requirement 17: Opens rich View Modal with Copy Description, Copy Image, Copy All) */}
                                  <button
                                    type="button"
                                    onClick={() => setProductViewModalProduct(prod)}
                                    className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95"
                                    title="View listing details, description & photos"
                                  >
                                    <Eye size={15} />
                                  </button>

                                  {/* Copy Product with Dropdown Options */}
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-purple-500/15 hover:bg-purple-500/30 text-purple-400 hover:text-purple-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95"
                                        title="Copy Options: Text or Raw Photo"
                                      >
                                        <Copy size={15} />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="center" className="w-72 bg-[#0c1427] border border-white/20 text-white shadow-2xl p-2 rounded-2xl z-50">
                                      <DropdownMenuItem
                                        onClick={() => copyProductText(prod)}
                                        className="flex items-center gap-3 p-2.5 rounded-xl transition-all cursor-pointer text-white focus:bg-blue-600/30 focus:text-white hover:bg-blue-600/30 hover:text-white border border-transparent hover:border-blue-500/30 focus:border-blue-500/30 outline-none"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                                          <ClipboardList size={16} />
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                          <span className="font-extrabold text-sm text-white">Copy Details as Text</span>
                                          <span className="text-[11px] text-slate-300 font-medium">Ready to paste in WhatsApp chat</span>
                                        </div>
                                      </DropdownMenuItem>

                                      <DropdownMenuItem
                                        onClick={() => {
                                          const mainImage = (prod.images && prod.images.length > 0) ? prod.images[0] : (prod.image || '');
                                          copyProductRawImage(mainImage);
                                        }}
                                        className="flex items-center gap-3 p-2.5 rounded-xl transition-all cursor-pointer text-white focus:bg-slate-700/50 focus:text-white hover:bg-slate-700/50 hover:text-white border border-transparent hover:border-white/20 focus:border-white/20 outline-none mt-1"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-slate-700/50 text-slate-300 flex items-center justify-center shrink-0">
                                          <Copy size={16} />
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                          <span className="font-extrabold text-sm text-white">Copy Raw Photo Only</span>
                                          <span className="text-[11px] text-slate-300 font-medium">Original photo without card frame</span>
                                        </div>
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>

                                  {/* Direct Share on WhatsApp */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const sellPrice = Number(prod.price ?? prod.sellingPrice) || 0;
                                      const text = [
                                        prod.name ? `*${prod.name}*` : '',
                                        sellPrice ? `💰 Price: ₹${sellPrice}` : '',
                                        prod.category && prod.category !== 'Unassigned' ? `📂 Category: ${prod.category}` : '',
                                        prod.sku ? `🏷️ SKU: ${prod.sku}` : '',
                                        prod.description ? `📝 Description:\n${prod.description}` : '',
                                        prod.image && (prod.image.startsWith('http://') || prod.image.startsWith('https://')) ? `🖼️ Image: ${prod.image}` : ''
                                      ].filter(Boolean).join('\n\n');
                                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                                    }}
                                    className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95"
                                    title="Share Product to WhatsApp"
                                  >
                                    <MessageCircle size={15} />
                                  </button>

                                  {/* Edit Button (Requirement 10 & 22: Opens reusable ProductListingModal) */}
                                  <button
                                    type="button"
                                    onClick={() => handleEditProductClick(prod)}
                                    className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-blue-500/15 hover:bg-blue-500/30 text-blue-400 hover:text-blue-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95"
                                    title="Edit Listing"
                                  >
                                    <Pencil size={15} />
                                  </button>

                                  {/* Upload Images Button */}
                                  <label
                                    className={`shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-400 hover:text-amber-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95 ${imageUploadingFor === prod.fireId ? 'animate-pulse' : ''}`}
                                    title="Upload Additional Photos"
                                  >
                                    <ImageIcon size={15} />
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/jpg,image/png,image/webp"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        if (e.target.files && e.target.files.length > 0) {
                                          handleImageUpload(prod.fireId, e.target.files);
                                        }
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>

                                  {/* Delete Button */}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProductClick(prod.fireId)}
                                    className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 hover:text-rose-300 transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95"
                                    title="Delete Listing"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>

                      {/* Summary Row */}
                      {filteredProducts.length > 0 && (() => {
                        const totalWholesale = filteredProducts.reduce((sum, p) => sum + (Number(p.wholesalePrice ?? p.discountPrice) || 0), 0);
                        const totalSelling = filteredProducts.reduce((sum, p) => sum + (Number(p.price ?? p.sellingPrice) || 0), 0);
                        const totalProfit = totalSelling - totalWholesale;
                        const avgMarginPct = totalWholesale > 0 ? Math.round((totalProfit / totalWholesale) * 100) : 0;
                        const totalSold = filteredProducts.reduce((sum, p) => sum + (productSoldCountMap[(p.name || '').trim().toLowerCase()] || 0), 0);
                        return (
                          <tfoot>
                            <tr className="bg-[#121a2d] border-t-2 border-white/15 font-black text-xs md:text-sm">
                              <td className="py-3.5 px-4 text-center text-amber-400">Total</td>
                              <td className="py-3.5 px-4 text-slate-300 font-bold">{filteredProducts.length} Listings</td>
                              <td className="py-3.5 px-3.5 text-center text-slate-400 text-xs font-semibold">
                                {productCategoryFilter === 'all' ? 'All Categories' : productCategoryFilter}
                              </td>
                              <td className="py-3.5 px-3 text-center text-slate-400 text-xs font-semibold">
                                {singleProductsCount} Single / {comboSetsCount} Combo
                              </td>
                              <td className="py-3.5 px-3.5 text-center text-amber-400 font-bold">
                                {totalSold} Sold
                              </td>
                              <td className="py-3.5 px-4 text-right text-blue-400">₹{totalWholesale.toLocaleString()}</td>
                              <td className="py-3.5 px-4 text-right text-emerald-400">₹{totalSelling.toLocaleString()}</td>
                              <td className="py-3.5 px-4 text-right">
                                <span className={`text-sm ${totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  ₹{totalProfit.toLocaleString()} ({avgMarginPct}%)
                                </span>
                              </td>
                              <td className="py-3.5 px-3 min-w-[210px]"></td>
                            </tr>
                          </tfoot>
                        );
                      })()}
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}



          {activeTab === 'inventories' && (
            <div className="space-y-6 print:hidden animate-in fade-in duration-300">

              <div className="bg-[#0d1527] p-4 rounded-2xl shadow-2xl border border-white/15 flex flex-wrap justify-between items-center gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <h2 className="text-xl font-black text-amber-400 flex items-center gap-2">
                    <Archive className="text-amber-400" /> Stock Control Center
                  </h2>
                  <div className="flex items-center gap-2 bg-[#131c2e] px-3 py-1.5 rounded-xl border border-amber-500/30 shadow-inner">
                    <label className="text-xs font-bold text-amber-400 uppercase tracking-wider">Inventory:</label>
                    <select
                      value={selectedInventoryTab}
                      onChange={(e) => setSelectedInventoryTab(e.target.value)}
                      className="bg-[#0b1329] text-white font-black text-sm px-3 py-1 rounded-lg border border-white/20 focus:outline-none focus:border-amber-400 cursor-pointer"
                    >
                      {inventoriesList.map((inv, idx) => {
                        const name = getInventoryItemName(inv);
                        return (
                          <option key={idx} value={name} className="bg-[#0d1527] text-white">
                            {name}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setEditInventoryId(null);
                        setNewInventoryName("");
                        setIsInventoryManagerOpen(true);
                      }}
                      className="p-1 hover:bg-white/10 text-amber-400 rounded-lg transition-colors cursor-pointer"
                      title="Manage Inventories"
                    >
                      <Pencil size={12} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleProcessTodaysDispatches}
                    disabled={isProcessingDispatches}
                    className="flex justify-center items-center px-4 h-10 font-black rounded-lg transition-all border bg-emerald-600/30 text-emerald-300 border-emerald-500/50 hover:bg-emerald-600/50 cursor-pointer shadow-md text-xs gap-2 disabled:opacity-50"
                    title="Process eligible dispatches for today and deduct stock"
                  >
                    <Truck size={15} className={isProcessingDispatches ? "animate-bounce" : ""} />
                    <span>Process Today's Dispatches</span>
                    {(Number(dateWiseInventorySummary?.todayScheduledQuantity || 0) + Number(dateWiseInventorySummary?.overduePending || 0)) > 0 && (
                      <span className="bg-emerald-500 text-black text-[10px] font-black px-1.5 py-0.5 rounded-full">
                        {Number(dateWiseInventorySummary?.todayScheduledQuantity || 0) + Number(dateWiseInventorySummary?.overduePending || 0)}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setEditInventoryId(null);
                      setNewInventoryName("");
                      setIsInventoryManagerOpen(true);
                    }}
                    className="flex justify-center items-center px-3 h-10 font-bold rounded-lg transition-colors border bg-[#131c2e] text-amber-400 border-white/15 hover:bg-[#18243b] cursor-pointer shadow-sm text-xs gap-1.5"
                    title="Manage Inventories"
                  >
                    <Pencil size={13} />
                    <span>Manage Inventories</span>
                  </button>
                  <button
                    onClick={() => document.getElementById('inventories-wallpaper-upload')?.click()}
                    className="flex justify-center items-center w-10 h-10 font-bold rounded-lg transition-colors border bg-[#131c2e] text-amber-400 border-white/15 hover:bg-[#18243b] cursor-pointer shadow-sm"
                    title="Set Background Wallpaper"
                  >
                    <ImageIcon size={18} className="text-amber-400" />
                  </button>
                  <input
                    type="file"
                    id="inventories-wallpaper-upload"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleWallpaperUpload(e, 'inventories')}
                  />
                  {invWallpaper && (
                    <button
                      onClick={() => handleClearWallpaper('inventories')}
                      className="w-10 h-10 flex justify-center items-center text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 border border-white/15 rounded-lg cursor-pointer bg-[#131c2e] shadow-sm"
                      title="Remove Background"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* 🟢 DATE-WISE INVENTORY SYNCHRONIZATION METRICS (Section 7) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-emerald-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-emerald-400 uppercase tracking-wider">Available Stock</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.4)]">
                      {(dateWiseInventorySummary?.totalAvailableStock ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold">Live physically ready</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-amber-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-amber-400 uppercase tracking-wider">Today's Scheduled</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-amber-300">
                      {(dateWiseInventorySummary?.todayScheduledQuantity ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold">{todayKolkataDate}</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-cyan-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-cyan-400 uppercase tracking-wider">Today's Dispatched</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-cyan-300">
                      {(dateWiseInventorySummary?.todayProcessedQuantity ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold">Processed today</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-purple-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-purple-400 uppercase tracking-wider">Future Scheduled</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-purple-300">
                      {(dateWiseInventorySummary?.futureScheduledQuantity ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-purple-300/80 font-semibold">Undeducted until date</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-rose-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-rose-400 uppercase tracking-wider">Overdue Pending</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-rose-300">
                      {(dateWiseInventorySummary?.overduePending ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-rose-300/80 font-semibold">Past dispatch dates</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-blue-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-blue-400 uppercase tracking-wider">Total Received</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-blue-300">
                      {(dateWiseInventorySummary?.totalStockReceived ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold">All receipt entries</span>
                </div>

                <div className="bg-[#0d1527] p-3.5 rounded-2xl border border-orange-500/30 shadow-lg flex flex-col justify-between">
                  <span className="text-[11px] font-extrabold text-orange-400 uppercase tracking-wider">Total Deducted</span>
                  <div className="my-1">
                    <span className="text-2xl font-black text-orange-300">
                      {(dateWiseInventorySummary?.totalStockDeducted ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold">Processed dispatches</span>
                </div>
              </div>

              <div
                className={`p-5 rounded-[2rem] transition-all duration-500 ${isWallpaperActive
                    ? 'bg-[#0d1527]/80 backdrop-blur-xl border border-white/20 shadow-2xl'
                    : 'bg-[#0d1527] border border-white/15 shadow-2xl'
                  }`}
              >
                {/* 🟢 Live Stock Balance Inventory Header & Date Filters (Today & Calendar) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-4 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2
                      id="live-stock-heading"
                      className="text-xl sm:text-2xl md:text-3xl font-black text-amber-400 tracking-wider sm:tracking-widest uppercase flex items-center gap-2"
                      style={{ textShadow: "0 0 12px rgba(245,158,11,0.3)" }}
                    >
                      Live Stock Balance Inventory ({selectedInventoryTab})
                    </h2>
                    <span className="text-white/20 hidden sm:inline text-xl font-light">|</span>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Today Button */}
                      <button
                        id="live-stock-today-btn"
                        onClick={() => {
                          if (dispatchDateFilter === 'today') {
                            setDispatchDateFilter(null);
                          } else {
                            setSelectedDispatchDate(todayKolkataDate);
                            setDispatchDateFilter('today');
                          }
                        }}
                        className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer border ${
                          dispatchDateFilter === 'today'
                            ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-black border-amber-300 ring-2 ring-amber-400/50 shadow-[0_0_15px_rgba(245,158,11,0.5)] scale-105'
                            : 'bg-[#131c2e] hover:bg-[#1c2942] text-amber-400 hover:text-amber-300 border-amber-500/30 hover:border-amber-400/60 hover:scale-105 active:scale-95'
                        }`}
                        title="Display only inventory dispatch details for the current date"
                      >
                        <Clock size={14} className={dispatchDateFilter === 'today' ? 'text-black' : 'text-amber-400'} />
                        <span>Today</span>
                        {dispatchDateFilter === 'today' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
                        )}
                      </button>

                      {/* Calendar Button with Interactive Popover DatePicker */}
                      <Popover open={isLiveStockCalendarOpen} onOpenChange={setIsLiveStockCalendarOpen}>
                        <PopoverTrigger asChild>
                          <button
                            id="live-stock-calendar-btn"
                            type="button"
                            className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer border ${
                              dispatchDateFilter === 'custom'
                                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-300 ring-2 ring-cyan-400/50 shadow-[0_0_15px_rgba(6,182,212,0.5)] scale-105'
                                : 'bg-[#131c2e] hover:bg-[#1c2942] text-cyan-400 hover:text-cyan-300 border-cyan-500/30 hover:border-cyan-400/60 hover:scale-105 active:scale-95'
                            }`}
                            title="Select a specific date to filter dispatch records"
                          >
                            <Calendar size={14} className={dispatchDateFilter === 'custom' ? 'text-white' : 'text-cyan-400'} />
                            <span>
                              {dispatchDateFilter === 'custom'
                                ? `📅 ${liveStockDispatchSummary.displayDate || selectedDispatchDate}`
                                : '📅 Calendar'}
                            </span>
                            {dispatchDateFilter === 'custom' && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            )}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={8}
                          className="sabi-calendar-popover p-3 border border-white/20 bg-[#090e1a]/95 text-white shadow-2xl rounded-2xl w-auto z-[150] backdrop-blur-xl animate-in fade-in-0 zoom-in-95"
                        >
                          <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10 px-1">
                            <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                              <Calendar size={14} /> Filter Dispatches
                            </span>
                            {selectedDispatchDate && (
                              <span className="text-[11px] font-mono text-cyan-300 font-bold bg-cyan-950/40 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                                {liveStockDispatchSummary.displayDate || selectedDispatchDate}
                              </span>
                            )}
                          </div>
                          <CalendarComponent
                            mode="single"
                            captionLayout="dropdown-buttons"
                            fromYear={2022}
                            toYear={2035}
                            defaultMonth={parseStandardToLocalDate(selectedDispatchDate) || new Date()}
                            selected={parseStandardToLocalDate(selectedDispatchDate)}
                            onSelect={(date) => {
                              if (date) {
                                const formatted = formatLocalDateToStandard(date);
                                setSelectedDispatchDate(formatted);
                                setDispatchDateFilter('custom');
                                setIsLiveStockCalendarOpen(false);
                              }
                            }}
                            className="rounded-xl border-none"
                          />
                          <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-white/10 px-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDispatchDate(todayKolkataDate);
                                setDispatchDateFilter('today');
                                setIsLiveStockCalendarOpen(false);
                              }}
                              className="text-xs font-black text-amber-400 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 rounded-lg border border-amber-500/30"
                            >
                              <Clock size={12} /> Today ({todayKolkataDate})
                            </button>
                            {dispatchDateFilter && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDispatchDateFilter(null);
                                  setIsLiveStockCalendarOpen(false);
                                }}
                                className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer transition-colors bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg border border-white/20"
                              >
                                Clear Filter
                              </button>
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>

                      {/* Return to Default / Clear Filter */}
                      {dispatchDateFilter && (
                        <button
                          id="live-stock-clear-filter-btn"
                          onClick={() => setDispatchDateFilter(null)}
                          className="px-3 py-1.5 rounded-xl font-bold text-xs bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white border border-white/20 transition-all flex items-center gap-1.5 shadow-sm hover:scale-105 active:scale-95 cursor-pointer"
                          title="Return to default unfiltered view"
                        >
                          <RotateCcw size={12} />
                          <span>Default View</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center">
                    <button
                      onClick={() => setActiveTab('inventories_admin_panel' as any)}
                      className="p-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-amber-400 hover:text-amber-300 rounded-xl shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center h-[34px] w-[34px] shrink-0"
                      title="Open Admin Cost Analytics"
                    >
                      <Settings size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>

                {/* 🟢 Date Dispatch Details Section (Displayed when Today or Calendar filter is active) */}
                {dispatchDateFilter && (
                  <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-[#131c2e] border border-amber-500/40 shadow-2xl transition-all duration-300">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                          <Truck size={18} />
                        </div>
                        <div>
                          <h3 className="text-base sm:text-lg font-black text-amber-400 uppercase tracking-wide flex items-center gap-2">
                            {dispatchDateFilter === 'today' ? "Today's Dispatch Details" : `Dispatch Details (${liveStockDispatchSummary.displayDate})`}
                          </h3>
                          <p className="text-xs text-slate-300 font-semibold">
                            {dispatchDateFilter === 'today'
                              ? `Active Filter: Current Date (${liveStockDispatchSummary.displayDate || todayKolkataDate})`
                              : `Active Filter: Calendar Date (${liveStockDispatchSummary.displayDate})`}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2.5 py-1 rounded-lg font-bold">
                          Dispatched: <strong className="text-white font-black">{liveStockDispatchSummary.totalDispatchedQuantity.toLocaleString()}</strong> units
                        </span>
                        <span className="text-xs bg-blue-500/15 text-blue-300 border border-blue-500/30 px-2.5 py-1 rounded-lg font-bold">
                          Products: <strong className="text-white font-black">{liveStockDispatchSummary.totalProductsCount}</strong>
                        </span>
                        <button
                          onClick={() => setDispatchDateFilter(null)}
                          className="p-1 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                          title="Close Filter"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>

                    {liveStockDispatchSummary.items.length === 0 ? (
                      <div className="p-8 text-center flex flex-col items-center justify-center gap-2.5 my-2">
                        <Package className="text-slate-500" size={38} />
                        <p className="text-sm sm:text-base font-black text-slate-300">
                          {dispatchDateFilter === 'today'
                            ? "No dispatch records found for today."
                            : `No dispatch records found for the selected date (${liveStockDispatchSummary.displayDate || selectedDispatchDate}).`}
                        </p>
                        <p className="text-xs text-slate-400">
                          No chocolate dispatch deduction transactions have been processed on this date for {selectedInventoryTab}.
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          {dispatchDateFilter !== 'today' && (
                            <button
                              onClick={() => {
                                setSelectedDispatchDate(todayKolkataDate);
                                setDispatchDateFilter('today');
                              }}
                              className="px-3 py-1.5 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 rounded-xl text-xs font-bold transition-all cursor-pointer"
                            >
                              Check Today's Dispatches
                            </button>
                          )}
                          <button
                            onClick={() => setDispatchDateFilter(null)}
                            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Return to Default View
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 custom-scrollbar">
                        <table className="w-full text-left border-collapse min-w-[500px]">
                          <thead className="bg-[#0b1329] border-b border-amber-500/30">
                            <tr className="text-xs uppercase tracking-wider text-amber-400">
                              <th className="p-3.5 font-black border-r border-white/10">Product Name</th>
                              <th className="p-3.5 font-black border-r border-white/10 text-center">Unit Price</th>
                              <th className="p-3.5 font-black text-center border-r border-white/10">
                                {dispatchDateFilter === 'today' ? "Today's Dispatched Quantity" : "Dispatched Quantity"}
                              </th>
                              <th className="p-3.5 font-black text-center border-r border-white/10">Transactions Breakdown</th>
                              <th className="p-3.5 font-black text-center">Total Value</th>
                            </tr>
                          </thead>
                          <tbody>
                            {liveStockDispatchSummary.items.map((item, idx) => (
                              <tr key={idx} className="border-b border-white/5 text-xs sm:text-sm hover:bg-white/5 transition-colors">
                                <td className="p-3.5 font-bold text-white border-r border-white/10">
                                  <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                                    <span>{item.productName}</span>
                                  </div>
                                </td>
                                <td className="p-3.5 text-center font-mono font-bold text-cyan-300 border-r border-white/10">
                                  {item.unitPriceDisplay}
                                </td>
                                <td className="p-3.5 text-center font-black text-orange-400 border-r border-white/10 text-sm sm:text-base">
                                  {item.dispatchedQuantity.toLocaleString()}
                                </td>
                                <td className="p-3.5 text-center border-r border-white/10">
                                  <span
                                    className="text-[11px] text-slate-300 bg-white/5 px-2 py-1 rounded-md font-mono"
                                    title={item.orderIds.join(', ')}
                                  >
                                    {item.transactionCount} dispatch{item.transactionCount > 1 ? 'es' : ''} ({item.orderIds.slice(0, 2).join(', ')}{item.orderIds.length > 2 ? ` +${item.orderIds.length - 2}` : ''})
                                  </span>
                                </td>
                                <td className="p-3.5 text-center font-mono font-black text-emerald-400">
                                  ₹{item.totalValue.toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-[#0b1329] border-t border-amber-500/30 font-black text-xs uppercase tracking-wider text-amber-400">
                            <tr>
                              <td className="p-3.5 border-r border-white/10">Grand Total</td>
                              <td className="p-3.5 text-center border-r border-white/10">—</td>
                              <td className="p-3.5 text-center font-black text-orange-300 text-sm sm:text-base border-r border-white/10">
                                {liveStockDispatchSummary.totalDispatchedQuantity.toLocaleString()}
                              </td>
                              <td className="p-3.5 text-center text-slate-300 border-r border-white/10 text-[11px]">
                                {liveStockDispatchSummary.totalTransactionsCount} dispatches across {liveStockDispatchSummary.totalProductsCount} products
                              </td>
                              <td className="p-3.5 text-center font-mono font-black text-emerald-300">
                                ₹{liveStockDispatchSummary.totalValue.toLocaleString()}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex overflow-x-auto gap-4 pb-3 custom-scrollbar flex-nowrap">
                  {(() => {
                    const sortedStockBalance = [...dynamicInventory].sort((a, b) => {
                      const normA = normalizeChocName(a, dynamicInventory);
                      const normB = normalizeChocName(b, dynamicInventory);
                      const rawBalA = dateWiseInventorySummary.chocolates[normA]?.availableStock ?? (inventoryBalances[a] || 0);
                      const rawBalB = dateWiseInventorySummary.chocolates[normB]?.availableStock ?? (inventoryBalances[b] || 0);
                      const balA = Number(rawBalA) || 0;
                      const balB = Number(rawBalB) || 0;

                      // Priority ranking:
                      // 1. Positive stock (> 0) sorted descending
                      // 2. Negative stock (< 0) placed before zero cards (highest deficit first)
                      // 3. Zero stock (=== 0) placed at the end
                      const getRank = (bal: number) => {
                        if (bal > 0) return 1;
                        if (bal < 0) return 2;
                        return 3;
                      };

                      const rankA = getRank(balA);
                      const rankB = getRank(balB);

                      if (rankA !== rankB) {
                        return rankA - rankB;
                      }

                      // If both are positive: highest available stock first
                      if (rankA === 1) {
                        return balB - balA;
                      }

                      // If both are negative: largest shortage / deficit first (e.g. -27 before -5)
                      if (rankA === 2) {
                        return balA - balB;
                      }

                      // If both are zero: preserve default order
                      return 0;
                    });
                    return sortedStockBalance.map((choc, i) => {
                      const norm = normalizeChocName(choc, dynamicInventory);
                      const metrics = dateWiseInventorySummary.chocolates[norm];
                      const bal = metrics?.availableStock ?? (inventoryBalances[choc] || 0);
                      return (
                        <div
                          key={i}
                          className="p-3.5 rounded-2xl text-center border border-white/10 transition-all duration-300 shrink-0 min-w-[140px] sm:min-w-[160px] flex-1 flex flex-col justify-between items-center transform hover:scale-105 transition-transform bg-[#131c2e] hover:bg-[#18243b] shadow-md"
                        >
                          <span className="text-xs font-extrabold text-white uppercase leading-tight mb-2 h-8 flex items-center justify-center text-center px-1">
                            {choc}
                          </span>
                          <div className="my-1">
                            <span className={`text-2xl font-black ${bal < 0
                                ? 'text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                                : bal === 0
                                  ? 'text-slate-400'
                                  : 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.4)]'
                              }`}>{bal}</span>
                            <span className="text-[10px] block text-slate-400 font-bold uppercase tracking-wider">Available</span>
                          </div>
                          <div className="w-full grid grid-cols-2 gap-1 pt-2 border-t border-white/10 text-[10px] font-bold">
                            <span className="text-blue-300 bg-blue-900/30 px-1 py-0.5 rounded truncate" title="Total Received">
                              Rec: {metrics?.totalReceived ?? 0}
                            </span>
                            <span className="text-orange-300 bg-orange-900/30 px-1 py-0.5 rounded truncate" title="Total Deducted">
                              Ded: {metrics?.totalDeducted ?? 0}
                            </span>
                            <span className="text-amber-300 bg-amber-900/30 px-1 py-0.5 rounded truncate" title="Today's Scheduled">
                              Today: {metrics?.todayScheduled ?? 0}
                            </span>
                            <span className="text-purple-300 bg-purple-900/30 px-1 py-0.5 rounded truncate" title="Future Scheduled (Undeducted)">
                              Fut: {metrics?.futureScheduled ?? 0}
                            </span>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* 🟢 NEW: UPCOMING STOCK REQUIREMENTS SECTION */}
              <div
                className={`p-5 rounded-[2rem] transition-all duration-500 ${isWallpaperActive
                    ? 'bg-[#0d1527]/80 backdrop-blur-xl border border-white/20 shadow-2xl'
                    : 'bg-[#0d1527] border border-white/15 shadow-2xl'
                  }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-3.5 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <h2
                      className="text-xl sm:text-2xl md:text-3xl font-black text-purple-400 tracking-wider sm:tracking-widest uppercase flex items-center gap-2"
                      style={{ textShadow: "0 0 12px rgba(168,85,247,0.3)" }}
                    >
                      Upcoming Stock Requirements ({selectedInventoryTab})
                    </h2>
                    <span className="text-white/20 hidden sm:inline text-xl font-light">|</span>
                    <span className="text-xs font-black text-purple-300 bg-purple-500/20 px-3 py-1 rounded-xl border border-purple-500/30">
                      Fut: Demand
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">
                      Sorted: <strong className="text-purple-300 font-extrabold">Highest to Lowest</strong>
                    </span>
                  </div>
                </div>

                <div className="flex overflow-x-auto gap-4 pb-3 custom-scrollbar flex-nowrap">
                  {(() => {
                    const sortedUpcoming = [...dynamicInventory].sort((a, b) => {
                      const normA = normalizeChocName(a, dynamicInventory);
                      const normB = normalizeChocName(b, dynamicInventory);
                      const futA = dateWiseInventorySummary.chocolates[normA]?.futureScheduled ?? 0;
                      const futB = dateWiseInventorySummary.chocolates[normB]?.futureScheduled ?? 0;
                      return futB - futA;
                    });
                    return sortedUpcoming.map((choc, i) => {
                      const norm = normalizeChocName(choc, dynamicInventory);
                      const metrics = dateWiseInventorySummary.chocolates[norm];
                      const totalCount = metrics?.futureScheduled ?? 0;
                      const available = metrics?.availableStock ?? (inventoryBalances[choc] || 0);
                      const need = Math.max(0, totalCount - available);
                      const timeline =
                        metrics?.requirementTimeline ||
                        calculateStockRequirementTimeline(
                          available,
                          metrics?.futureScheduleByDate || [],
                          todayKolkataDate
                        );
                      const timelineBadgeClasses = {
                        critical: 'bg-rose-950/60 border-rose-500/60 text-rose-300',
                        soon: 'bg-amber-950/60 border-amber-500/60 text-amber-300',
                        upcoming: 'bg-indigo-950/60 border-indigo-500/50 text-indigo-300',
                        sufficient: 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300',
                        none: 'bg-slate-900/60 border-slate-700/60 text-slate-400',
                      }[timeline.urgency];
                      return (
                        <div
                          key={i}
                          className="p-4 sm:p-5 rounded-3xl border border-blue-500/30 transition-all duration-300 shrink-0 min-w-[240px] sm:min-w-[260px] max-w-[280px] flex-1 flex flex-col justify-between bg-[#0b1224] hover:bg-[#0f1730] shadow-2xl hover:scale-[1.02] transform"
                          style={{
                            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.05)'
                          }}
                        >
                          {/* Chocolate Name Header */}
                          <div className="mb-4 text-center">
                            <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wider leading-snug min-h-[3rem] flex items-center justify-center px-1">
                              {choc}
                            </h3>
                          </div>

                          {/* Middle Row: NEED and TOTAL COUNT boxes */}
                          <div className="grid grid-cols-2 gap-3 mb-3.5">
                            {/* NEED Box */}
                            <div
                              className="py-3 px-2 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all"
                              style={{
                                backgroundColor: '#1c0f1d',
                                borderColor: '#e11d48',
                                boxShadow: need > 0 ? '0 0 16px rgba(225, 29, 72, 0.3)' : 'none'
                              }}
                            >
                              <span
                                className="text-2xl sm:text-3xl font-black tracking-tight"
                                style={{
                                  color: need > 0 ? '#fda4af' : '#94a3b8',
                                  textShadow: need > 0 ? '0 0 12px rgba(244, 63, 94, 0.4)' : 'none'
                                }}
                              >
                                {need}
                              </span>
                              <span className="text-[11px] sm:text-xs font-black uppercase tracking-widest text-white mt-1">
                                NEED
                              </span>
                            </div>

                            {/* TOTAL COUNT Box */}
                            <div
                              className="py-3 px-2 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all"
                              style={{
                                backgroundColor: '#190f2b',
                                borderColor: '#a855f7',
                                boxShadow: totalCount > 0 ? '0 0 16px rgba(168, 85, 247, 0.3)' : 'none'
                              }}
                            >
                              <span
                                className="text-2xl sm:text-3xl font-black tracking-tight"
                                style={{
                                  color: '#d8b4fe',
                                  textShadow: '0 0 12px rgba(168, 85, 247, 0.4)'
                                }}
                              >
                                {totalCount}
                              </span>
                              <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-white mt-1 whitespace-nowrap">
                                TOTAL COUNT
                              </span>
                            </div>
                          </div>

                          {/* Divider Line */}
                          <div className="border-t border-slate-700/70 my-1 mb-3.5"></div>

                          {/* Available Box */}
                          <div
                            className="py-2.5 px-4 rounded-2xl border-2 flex items-center justify-between transition-all"
                            style={{
                              backgroundColor: '#091b2c',
                              borderColor: '#06b6d4',
                              boxShadow: '0 0 14px rgba(6, 182, 212, 0.25)'
                            }}
                          >
                            <span className="text-base font-extrabold text-white tracking-wide">
                              Available:
                            </span>
                            <span
                              className={`text-xl font-black font-mono ${
                                available < 0 ? 'text-rose-400' : 'text-[#34d399]'
                              }`}
                              style={{
                                textShadow: available > 0 ? '0 0 10px rgba(52, 211, 153, 0.5)' : 'none'
                              }}
                            >
                              {available}
                            </span>
                          </div>

                          {/* Expected Requirement Date / Timeframe */}
                          <div
                            data-testid="stock-requirement-timeline"
                            className={`mt-3 py-2 px-3 rounded-2xl border flex flex-col items-center justify-center text-center gap-0.5 transition-all ${timelineBadgeClasses}`}
                          >
                            <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-wide leading-tight">
                              <Clock size={13} className="shrink-0" />
                              <span>{timeline.timeframeLabel}</span>
                            </div>
                            {timeline.dateSubtext && (
                              <div className="flex items-center justify-center gap-1 text-[11px] font-bold opacity-90">
                                <Calendar size={11} className="shrink-0 opacity-80" />
                                <span>{timeline.dateSubtext}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Inventory Log & Transaction Audit Log */}
              <div className="w-full bg-[#0d1527] p-4 rounded-[1.5rem] shadow-2xl border border-white/15 overflow-hidden flex flex-col min-h-[500px]">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div className="flex items-center gap-2 bg-[#131c2e] p-1 rounded-xl border border-white/10">
                    <button
                      onClick={() => setShowAuditLog(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                        !showAuditLog
                          ? 'bg-amber-500 text-black shadow-md'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      Stock Receipts Log ({inventoryLogs.filter(log => (log.inventory || 'Inventory 1') === selectedInventoryTab).length})
                    </button>
                    <button
                      onClick={() => setShowAuditLog(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                        showAuditLog
                          ? 'bg-emerald-500 text-black shadow-md'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      Dispatch Deductions & Audit ({inventoryTransactions.filter(t => (t.inventory || 'Inventory 1') === selectedInventoryTab).length})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!showAuditLog && (
                      <div className="relative">
                        <select
                          value={receiptChocolateFilter}
                          onChange={(e) => setReceiptChocolateFilter(e.target.value)}
                          style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="text-xs font-bold rounded-xl px-3 py-2 outline-none border focus:border-amber-400 text-amber-300 shadow-inner cursor-pointer"
                          title="Filter Stock Receipts by Chocolate"
                        >
                          <option value="All" className="bg-[#0f172a] text-white">All Chocolates</option>
                          {Array.from(new Set([
                            ...managedChocolates.map(c => c.name),
                            ...dynamicInventory,
                            ...inventoryLogs.map(l => l.chocolate)
                          ].filter(Boolean))).map((cName) => (
                            <option key={cName} value={cName} className="bg-[#0f172a] text-white">
                              {cName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {!showAuditLog ? (
                      <button onClick={() => {
                        setInvForm({
                          date: "",
                          chocolate: managedChocolates[0]?.name || "",
                          boxCount: "",
                          itemsPerBox: "",
                          inventory: selectedInventoryTab,
                          address: ""
                        });
                        setEditInvId(null);
                        setIsInvModalOpen(true);
                      }} className="bg-[#d35400] text-white px-4 py-2 rounded-xl font-black text-sm uppercase tracking-widest shadow-md hover:bg-[#a04000] hover:-translate-y-1 transition-all flex items-center gap-2">
                        <Plus size={16} /> Add Entry
                      </button>
                    ) : (
                    <div className="flex items-center gap-2">
                      {dispatchDateFilter && (
                        <span className="text-xs font-bold text-amber-400 bg-amber-500/15 border border-amber-500/30 px-3 py-1 rounded-lg flex items-center gap-1.5 shadow-sm">
                          Filtered: {dispatchDateFilter === 'today' ? 'Today (' + todayKolkataDate + ')' : selectedDispatchDate}
                          <button
                            onClick={() => setDispatchDateFilter(null)}
                            className="hover:text-white cursor-pointer ml-1 text-slate-300"
                            title="Show All Deductions"
                          >
                            ✕
                          </button>
                        </span>
                      )}
                      <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-lg">
                        Immutable Idempotent Audit Log
                      </span>
                    </div>
                  )}
                  </div>
                </div>

                {!showAuditLog ? (
                  <div className="overflow-x-auto overflow-y-auto max-h-[500px] flex-1 custom-scrollbar responsive-table-container min-w-0 max-w-full bg-[#131c2e] rounded-xl border border-white/10 shadow-inner">
                    <table className="w-full text-left border-collapse min-w-[600px]">
                      <thead className="sticky top-0 bg-[#0b1329] z-10 shadow-sm border-b border-amber-500/30">
                        <tr className="text-sm uppercase tracking-wider text-amber-400">
                          <th className="p-4 font-black border-r border-white/10">Date</th>
                          <th className="p-4 font-black border-r border-white/10">Chocolate Name</th>
                          <th className="p-4 font-black border-r border-white/10 text-center">Inventory</th>
                          <th className="p-4 font-black text-center border-r border-white/10">Boxes</th>
                          <th className="p-4 font-black text-center border-r border-white/10">Count</th>
                          <th className="p-4 font-black text-center border-r border-white/10">Total Added</th>
                          <th className="p-4 font-black text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const currentInventoryLogs = inventoryLogs
                            .filter(log => (log.inventory || 'Inventory 1') === selectedInventoryTab)
                            .filter(log => !receiptChocolateFilter || receiptChocolateFilter === 'All' || String(log.chocolate || '').trim().toLowerCase() === receiptChocolateFilter.trim().toLowerCase());
                          if (currentInventoryLogs.length === 0) {
                            return (
                              <tr><td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                                {receiptChocolateFilter !== 'All' ? `No inventory entries found for "${receiptChocolateFilter}" in ${selectedInventoryTab}.` : `No inventory entries found for ${selectedInventoryTab}.`}
                              </td></tr>
                            );
                          }
                          return currentInventoryLogs.map(log => (
                            <tr key={log.fireId} className="border-b border-white/5 text-sm hover:bg-white/5 transition-colors">
                              <td className="p-4 font-bold text-slate-300">{formatToDisplayDate(log.date)}</td>
                              <td className="p-4 font-bold text-white">{log.chocolate}</td>
                              <td className="p-4 text-center font-bold">
                                <span className="bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full text-xs font-black">
                                  {log.inventory || 'Inventory 1'}
                                </span>
                              </td>
                              <td className="p-4 text-center font-bold text-slate-300">{log.boxCount}</td>
                              <td className="p-4 text-center font-bold text-slate-300">{log.itemsPerBox}</td>
                              <td className="p-4 text-center font-black text-emerald-400">+{log.totalChocolates}</td>
                              <td className="p-4 text-center flex items-center justify-center gap-3">
                                <button onClick={() => setViewingInvLog(log)} className="text-sky-400 hover:text-sky-300 transition-colors" title="View Entry"><Eye size={18} /></button>
                                <button onClick={() => {
                                  setInvForm({
                                    date: log.date || "",
                                    chocolate: log.chocolate || (managedChocolates[0]?.name || ""),
                                    boxCount: String(log.boxCount || ""),
                                    itemsPerBox: String(log.itemsPerBox || ""),
                                    inventory: log.inventory || selectedInventoryTab || "Inventory 1",
                                    address: log.address || ""
                                  });
                                  setEditInvId(log.fireId);
                                  setIsInvModalOpen(true);
                                }} className="text-blue-400 hover:text-blue-300 transition-colors" title="Edit Entry"><Pencil size={18} /></button>
                                <button onClick={() => handleDeleteInventory(log.fireId)} className="text-rose-400 hover:text-rose-300 transition-colors" title="Delete Entry"><Trash2 size={18} /></button>
                              </td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto overflow-y-auto max-h-[500px] flex-1 custom-scrollbar responsive-table-container min-w-0 max-w-full bg-[#131c2e] rounded-xl border border-white/10 shadow-inner">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead className="sticky top-0 bg-[#0b1329] z-10 shadow-sm border-b border-emerald-500/30">
                        <tr className="text-xs uppercase tracking-wider text-emerald-400">
                          <th className="p-3.5 font-black border-r border-white/10">Order #</th>
                          <th className="p-3.5 font-black border-r border-white/10">Product / Chocolate</th>
                          <th className="p-3.5 font-black text-center border-r border-white/10">Dispatch Date</th>
                          <th className="p-3.5 font-black text-center border-r border-white/10">Qty Deducted</th>
                          <th className="p-3.5 font-black text-center border-r border-white/10">Type</th>
                          <th className="p-3.5 font-black text-center border-r border-white/10">Stock Balance</th>
                          <th className="p-3.5 font-black text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const tabTransactions = inventoryTransactions.filter(t => (t.inventory || 'Inventory 1') === selectedInventoryTab);
                          const currentTransactions = tabTransactions.filter(t => {
                            if (!dispatchDateFilter) return true;
                            const target = dispatchDateFilter === 'today' ? todayKolkataDate : selectedDispatchDate;
                            return parseDateToStandard(t.dispatchDate) === target;
                          });

                          if (currentTransactions.length === 0) {
                            return (
                              <tr>
                                <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                                  {dispatchDateFilter
                                    ? `No dispatch deduction transactions recorded for ${dispatchDateFilter === 'today' ? 'today (' + todayKolkataDate + ')' : selectedDispatchDate} in ${selectedInventoryTab}.`
                                    : `No dispatch deduction transactions recorded yet for ${selectedInventoryTab}.`}
                                </td>
                              </tr>
                            );
                          }
                          return currentTransactions.map(txn => (
                            <tr key={txn.id || txn.fireId || txn.transactionId} className="border-b border-white/5 text-xs hover:bg-white/5 transition-colors">
                              <td className="p-3.5 font-bold text-amber-400 font-mono">
                                {txn.orderSerial || `#${txn.orderId}`}
                              </td>
                              <td className="p-3.5 font-bold text-white">{txn.chocolate || txn.productName}</td>
                              <td className="p-3.5 text-center font-bold text-slate-300">
                                {formatToDisplayDate(txn.dispatchDate)}
                              </td>
                              <td className="p-3.5 text-center font-black text-orange-400">
                                -{txn.quantityDeducted || txn.orderQuantity}
                              </td>
                              <td className="p-3.5 text-center font-bold">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  txn.transactionType === 'Reversal'
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                }`}>
                                  {txn.transactionType || 'Dispatch Deduction'}
                                </span>
                              </td>
                              <td className="p-3.5 text-center font-mono text-[11px] text-slate-300">
                                {txn.previousStockBalance} → <span className={`font-bold ${txn.updatedStockBalance < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{txn.updatedStockBalance}</span>
                              </td>
                              <td className="p-3.5 text-center">
                                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full text-[10px] font-black">
                                  {txn.stockDeductionStatus || 'Deducted'}
                                </span>
                              </td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="text-[10px] font-bold text-slate-400 mt-3 text-center shrink-0">
                  * Live Available Stock reflects verified receipt batches minus successfully processed dispatch deductions. Future scheduled orders are tracked separately and not deducted in advance.
                </p>
              </div>


              {/* 🟢 HORIZONTAL LAYOUT: CURRENT INVENTORY VALUE & APPROX INVENTORY VALUE CARDS */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
                {/* Current Inventory Value Card */}
                <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="current-inventory-value-card bg-[#ebe6df] p-6 rounded-3xl shadow-2xl border border-amber-500/40 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 pb-4 border-b border-white/10">
                      <div>
                        <h3 className="text-xl font-black text-amber-400 uppercase tracking-wide flex items-center gap-2">Current Inventory Value</h3>
                        <p className="text-xs font-bold text-slate-300 mt-1">Live Stock Balance Breakdown Across All Inventories</p>
                      </div>
                      <div className="text-right mt-3 sm:mt-0">
                        <span className="text-[11px] font-extrabold text-slate-400 block uppercase tracking-wider">Grand Total Inventory Value</span>
                        <span className="text-3xl font-black text-amber-300 drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]">₹{(currentInventoryValueData?.grandTotal ?? 0).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(currentInventoryValueData?.items || []).map((item, idx) => (
                        <div key={idx} style={{ backgroundColor: '#131c2e' }} className="bg-[#131c2e] p-3.5 rounded-2xl border border-white/10 shadow-md transition-all flex flex-col justify-between hover:bg-[#18243b]">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-xs font-extrabold text-white truncate" title={item.name}>{item.name}</span>
                            <span className="text-xs font-black text-amber-300 shrink-0">₹{(item?.value ?? 0).toLocaleString()}</span>
                          </div>
                          <div className="mt-2.5 flex justify-between items-center text-[11px] font-extrabold border-t border-white/10 pt-2 text-slate-300">
                            <span className="font-bold text-slate-400">Calculation:</span>
                            <span className="font-mono font-black text-amber-200 tracking-tight">{item.balance} × ₹{item.price}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Approx Inventory Value Card */}
                <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="approximate-profit-card bg-[#ebe6df] p-6 rounded-3xl shadow-2xl border border-emerald-500/40 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 pb-4 border-b border-white/10">
                      <div>
                        <h3 className="text-xl font-black text-emerald-400 uppercase tracking-wide flex items-center gap-2">Approx Inventory Value</h3>
                        <p className="text-xs font-bold text-slate-300 mt-1">Calculated Net Profit Breakdown Across All Inventories</p>
                      </div>
                      <div className="text-right mt-3 sm:mt-0">
                        <span className="text-[11px] font-extrabold text-slate-400 block uppercase tracking-wider">Grand Total Approx Inventory Value</span>
                        <span className="text-3xl font-black text-emerald-300 drop-shadow-[0_0_10px_rgba(16,185,129,0.4)]">₹{Math.round(approximateProfitData?.grandTotal ?? 0).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(approximateProfitData?.items || []).map((item, idx) => (
                        <div key={idx} style={{ backgroundColor: '#131c2e' }} className="bg-[#131c2e] p-3.5 rounded-2xl border border-white/10 shadow-md transition-all flex flex-col justify-between hover:bg-[#18243b]">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-xs font-extrabold text-white truncate" title={item.name}>{item.name}</span>
                            <span className="text-xs font-black text-emerald-300 shrink-0">₹{Math.round(item?.value ?? 0).toLocaleString()}</span>
                          </div>
                          <div className="mt-2.5 flex justify-between items-center text-[11px] font-extrabold border-t border-white/10 pt-2 text-slate-300">
                            <span className="font-bold text-slate-400">Calculation:</span>
                            <span className="font-mono font-black text-emerald-200 tracking-tight">₹{Math.round(item.stickerCost || 0)} + ₹{Math.round(item.labourCost || 0)} + ₹{Math.round(item.totalPurchase || 0)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {(activeTab === 'dashboard1' || activeTab === 'dashboard2') && (
            <div
              className={`relative p-2 sm:p-3 md:p-4 lg:p-6 rounded-2xl sm:rounded-3xl lg:rounded-[2.5rem] transition-all duration-500 flex-1 min-h-0 flex flex-col ${isWallpaperActive ? 'wallpaper-active' : ''}`}
              style={{
                background: (activeTab === 'dashboard1' ? d1Wallpaper : d2Wallpaper) ? 'transparent' : 'transparent',
                border: 'none',
                boxShadow: 'none'
              }}
            >

              <div className="relative z-10 flex flex-col gap-3 sm:gap-4 lg:gap-6 flex-1 min-h-0">
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${showHeader
                    ? 'lg:grid-cols-2 xl:grid-cols-4'
                    : 'hidden'
                  } gap-3 md:gap-4 mb-6 print:hidden mt-1 items-stretch`}>

                  <div className="relative bg-[#0d1527] p-3.5 rounded-[1.5rem] shadow-[0_10px_25px_rgba(0,0,0,0.5)] border-2 border-white/20 flex flex-col justify-between hover:-translate-y-1 transition-all duration-300 h-full min-h-[135px]">
                    <div className="flex justify-between items-start mb-1 relative z-10">
                      <p className="text-sm font-black text-amber-400 tracking-wide uppercase">Filtered Orders</p>
                      <div className="w-8 h-8 rounded-full flex items-center justify-center bg-amber-500/20 text-amber-400 border border-amber-400/30 shadow-inner"><ShoppingBag size={16} /></div>
                    </div>
                    <div className="flex items-center justify-between gap-2 relative z-10 mt-auto">
                      <h3 className="text-3xl font-black text-white font-mono">{filteredDashboardOrders.length}</h3>
                      <select
                        value={tableTypeFilter}
                        onChange={(e) => setTableTypeFilter(e.target.value)}
                        className="p-2 border border-white/20 rounded-xl text-xs font-bold text-amber-300 outline-none focus:ring-2 focus:ring-amber-500 bg-[#162035] cursor-pointer shadow-inner max-w-[130px] truncate"
                        title="Filter by Order Type"
                      >
                        <option value="All" className="bg-[#0d1527] text-white">
                          {currentUserAllowedOrderTypes && currentUserAllowedOrderTypes.length > 0 ? "All Assigned Types" : "All Types"}
                        </option>
                        {orderTypes
                          .filter(ot => {
                            if (currentUserAllowedOrderTypes === null) return true;
                            return currentUserAllowedOrderTypes.some(allowed => isOrderTypeMatch(getOrderTypeName(ot), allowed));
                          })
                          .map((ot, idx) => {
                            const name = getOrderTypeName(ot);
                            const id = getOrderTypeId(ot, idx);
                            return (
                              <option key={id} value={name} className="bg-[#0d1527] text-white">
                                {name}
                              </option>
                            );
                          })}
                      </select>
                    </div>
                  </div>

                  {(() => {
                    if (activeTab === 'dashboard2') {
                      // Dashboard 2: Total Items Sold with Payment/Delivery/Product dropdowns
                      const d2TotalItemsSold = filteredDashboardOrders.reduce((sum, o) => {
                        const counts = String(o.count || 0).split(',').map(c => Number(c.trim()) || 0);
                        return sum + counts.reduce((s, val) => s + val, 0);
                      }, 0);

                      const uniqueProductNames = Array.from(new Set(
                        orders.filter(o => o.category === 'product')
                          .map(o => String(o.productName || o.chocolate || '').trim())
                          .filter(Boolean)
                      )).sort();

                      return (
                        <div className="relative bg-[#0d1527] p-3.5 rounded-[1.5rem] shadow-[0_10px_25px_rgba(0,0,0,0.5)] border-2 border-white/20 flex flex-col justify-between hover:-translate-y-1 transition-all duration-300 h-full min-h-[135px]">
                          <div className="flex justify-between items-start mb-1 relative z-10">
                            <div className="flex items-center gap-1 group relative flex-1 min-w-0">
                              <p className="text-[12px] font-black text-white tracking-wide uppercase leading-tight truncate max-w-[110px] sm:max-w-[140px]" title="Total Items Sold">
                                TOTAL<br/>ITEMS SOLD
                              </p>
                            </div>
                            <div className="w-8 h-8 rounded-full flex items-center justify-center bg-amber-500/20 text-amber-400 border border-amber-400/30 shadow-inner shrink-0 ml-1">
                              <Gift size={16} />
                            </div>
                          </div>

                          {/* Dropdown Filters: Payment, Delivery, Product Name */}
                          <div className="flex items-center gap-1.5 my-1.5 relative z-20 flex-wrap">
                            {/* Payment Dropdown */}
                            <select
                              value={d2PaymentFilter}
                              onChange={(e) => setD2PaymentFilter(e.target.value as any)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer shadow-sm ${
                                d2PaymentFilter === 'All'
                                  ? 'bg-slate-800/90 text-slate-300 border-white/10'
                                  : d2PaymentFilter === 'Full Paid'
                                  ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50'
                                  : d2PaymentFilter === 'Partially Paid'
                                  ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                                  : 'bg-rose-500/25 text-rose-300 border-rose-400/50'
                              }`}
                              title="Filter by Payment Status"
                            >
                              <option value="All" className="bg-[#0d1527] text-white">₹ Payment</option>
                              <option value="Full Paid" className="bg-[#0d1527] text-white">Full Paid</option>
                              <option value="Partially Paid" className="bg-[#0d1527] text-white">Partially Paid</option>
                              <option value="Pending" className="bg-[#0d1527] text-white">Pending</option>
                            </select>

                            {/* Delivery Dropdown */}
                            <select
                              value={d2DeliveryFilter}
                              onChange={(e) => setD2DeliveryFilter(e.target.value as any)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer shadow-sm ${
                                d2DeliveryFilter === 'All'
                                  ? 'bg-slate-800/90 text-slate-300 border-white/10'
                                  : d2DeliveryFilter === 'Delivered'
                                  ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50'
                                  : 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                              }`}
                              title="Filter by Delivery Status"
                            >
                              <option value="All" className="bg-[#0d1527] text-white">🚚 Delivery</option>
                              <option value="In Process" className="bg-[#0d1527] text-white">In Process</option>
                              <option value="Delivered" className="bg-[#0d1527] text-white">Delivered</option>
                            </select>

                            {/* Product Name Dropdown */}
                            <select
                              value={d2ChocFilter}
                              onChange={(e) => setD2ChocFilter(e.target.value)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer shadow-sm max-w-[100px] truncate ${
                                d2ChocFilter
                                  ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                                  : 'bg-slate-800/90 text-slate-300 border-white/10'
                              }`}
                              title="Filter by Product Name"
                            >
                              <option value="" className="bg-[#0d1527] text-white">All Products</option>
                              {uniqueProductNames.map((pName, idx) => (
                                <option key={idx} value={pName} className="bg-[#0d1527] text-white">{pName}</option>
                              ))}
                            </select>
                          </div>

                          {/* Total Quantity Count */}
                          <div className="flex items-end justify-between gap-1 relative z-10 mt-auto w-full">
                            <div className="flex items-baseline gap-1">
                              <h3 className="text-3xl font-black text-white font-mono">{d2TotalItemsSold.toLocaleString()}</h3>
                              <span className="text-[10px] font-black text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-400/30 shadow-sm leading-none mb-1">Pcs</span>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // Dashboard 1: Total Chocolates with existing chocolate filter
                    const isAll = !d1SelectedChocolateBoxFilter || d1SelectedChocolateBoxFilter === "All Chocolates";
                    const displayTotalItems = isAll
                      ? availableChocolatesData.preChocTotalItems
                      : (availableChocolatesData.chocolateCountsMap[d1SelectedChocolateBoxFilter]
                          ?? (availableChocolatesData.topChocolates.find(c => c[0].toLowerCase() === d1SelectedChocolateBoxFilter.toLowerCase())?.[1] || 0));

                    return (
                    <div className="relative bg-[#0d1527] p-3.5 rounded-[1.5rem] shadow-[0_10px_25px_rgba(0,0,0,0.5)] border-2 border-white/20 flex flex-col justify-between hover:-translate-y-1 transition-all duration-300 h-full min-h-[135px]">
                      {/* Top Row: Title + Dropdown + Gift Icon */}
                      <div className="flex justify-between items-start mb-1 relative z-10">
                        <div className="flex items-center gap-1 group relative flex-1 min-w-0">
                          <p 
                            className="text-[12px] font-black text-white tracking-wide uppercase leading-tight truncate max-w-[110px] sm:max-w-[140px]" 
                            title={isAll ? "Total Chocolates" : d1SelectedChocolateBoxFilter}
                          >
                            {isAll ? (
                              <>TOTAL<br/>CHOCOLATES</>
                            ) : (
                              d1SelectedChocolateBoxFilter
                            )}
                          </p>
                          <div className="relative inline-block shrink-0">
                            <ChevronDown size={14} className="text-white/70 hover:text-white cursor-pointer hover:scale-125 transition-transform" />
                            <select
                              value={d1SelectedChocolateBoxFilter}
                              onChange={(e) => {
                                const val = e.target.value;
                                setD1SelectedChocolateBoxFilter(val);
                                setD1ChocFilter(val === 'All Chocolates' ? '' : val);
                              }}
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                              title="Filter by Chocolate"
                            >
                              <option value="All Chocolates" className="bg-[#0d1527] text-white">All Chocolates</option>
                              {availableChocolatesData.topChocolates.map((c, idx) => (
                                <option key={idx} value={c[0]} className="bg-[#0d1527] text-white">{c[0]}</option>
                              ))}
                            </select>
                          </div>
                          {!isAll && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setD1SelectedChocolateBoxFilter("All Chocolates");
                                setD1ChocFilter("");
                              }}
                              className="text-rose-400 hover:text-rose-300 hover:scale-125 transition-all ml-0.5 p-0.5 z-20 cursor-pointer rounded-full"
                              title="Reset to All Chocolates"
                            >
                              <X size={13} strokeWidth={3} />
                            </button>
                          )}
                        </div>
                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-amber-500/20 text-amber-400 border border-amber-400/30 shadow-inner shrink-0 ml-1">
                          <Gift size={16} />
                        </div>
                      </div>

                      {/* Middle Row: Money Icon & Delivery Icon Dropdowns */}
                      <div className="flex items-center gap-1.5 my-1.5 relative z-20 flex-wrap">
                        {/* 💰 Money / Payment Status Dropdown */}
                        <div className="relative d1-money-dropdown-container">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setD1DeliveryDropdownOpen(false);
                              setD1MoneyDropdownOpen(prev => !prev);
                            }}
                            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer shadow-sm ${
                              d1PaymentFilter === 'All'
                                ? 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-300 border-white/10 hover:text-white'
                                : d1PaymentFilter === 'Full Paid'
                                ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/35'
                                : d1PaymentFilter === 'Partially Paid'
                                ? 'bg-amber-500/25 text-amber-300 border-amber-400/50 hover:bg-amber-500/35'
                                : 'bg-rose-500/25 text-rose-300 border-rose-400/50 hover:bg-rose-500/35'
                            }`}
                            title="Filter by Payment Status (Money Icon)"
                          >
                            <IndianRupee size={11} className={
                              d1PaymentFilter === 'Full Paid' ? 'text-emerald-400' :
                              d1PaymentFilter === 'Partially Paid' ? 'text-amber-400' :
                              d1PaymentFilter === 'Pending' ? 'text-rose-400' : 'text-amber-400'
                            } />
                            <span>
                              {d1PaymentFilter === 'All' ? 'Payment' : d1PaymentFilter === 'Full Paid' ? 'Fully Paid' : d1PaymentFilter}
                            </span>
                            {d1PaymentFilter !== 'All' ? (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setD1PaymentFilter('All');
                                }}
                                className="hover:scale-125 transition-transform text-rose-400 hover:text-rose-200 p-0.5"
                                title="Clear Payment Filter"
                              >
                                <X size={10} strokeWidth={3} />
                              </span>
                            ) : (
                              <ChevronDown size={10} className="text-slate-400 ml-0.5" />
                            )}
                          </button>

                          {d1MoneyDropdownOpen && (
                            <div 
                              className="absolute left-0 top-full mt-1.5 w-36 bg-[#0f172a] border border-white/20 rounded-xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setD1PaymentFilter('All');
                                  setD1MoneyDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1PaymentFilter === 'All' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <IndianRupee size={12} className="text-slate-400" />
                                  <span>All Payments</span>
                                </span>
                                {d1PaymentFilter === 'All' && <Check size={12} className="text-amber-400" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setD1PaymentFilter('Full Paid');
                                  setD1MoneyDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1PaymentFilter === 'Full Paid' ? 'bg-emerald-500/25 text-emerald-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                                  <span>Fully Paid</span>
                                </span>
                                {d1PaymentFilter === 'Full Paid' && <Check size={12} className="text-emerald-400" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setD1PaymentFilter('Partially Paid');
                                  setD1MoneyDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1PaymentFilter === 'Partially Paid' ? 'bg-amber-500/25 text-amber-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                                  <span>Partially Paid</span>
                                </span>
                                {d1PaymentFilter === 'Partially Paid' && <Check size={12} className="text-amber-400" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setD1PaymentFilter('Pending');
                                  setD1MoneyDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1PaymentFilter === 'Pending' ? 'bg-rose-500/25 text-rose-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-rose-400 inline-block shadow-[0_0_6px_rgba(244,63,94,0.8)]" />
                                  <span>Pending</span>
                                </span>
                                {d1PaymentFilter === 'Pending' && <Check size={12} className="text-rose-400" />}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 🚚 Delivery Status Dropdown */}
                        <div className="relative d1-delivery-dropdown-container">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setD1MoneyDropdownOpen(false);
                              setD1DeliveryDropdownOpen(prev => !prev);
                            }}
                            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer shadow-sm ${
                              d1DeliveryFilter === 'All'
                                ? 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-300 border-white/10 hover:text-white'
                                : d1DeliveryFilter === 'Delivered'
                                ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/35'
                                : 'bg-amber-500/25 text-amber-300 border-amber-400/50 hover:bg-amber-500/35'
                            }`}
                            title="Filter by Delivery Status (Delivery Icon)"
                          >
                            <Truck size={11} className={
                              d1DeliveryFilter === 'Delivered' ? 'text-emerald-400' :
                              d1DeliveryFilter === 'In Process' ? 'text-amber-400' : 'text-cyan-400'
                            } />
                            <span>{d1DeliveryFilter === 'All' ? 'Delivery' : d1DeliveryFilter}</span>
                            {d1DeliveryFilter !== 'All' ? (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setD1DeliveryFilter('All');
                                }}
                                className="hover:scale-125 transition-transform text-rose-400 hover:text-rose-200 p-0.5"
                                title="Clear Delivery Filter"
                              >
                                <X size={10} strokeWidth={3} />
                              </span>
                            ) : (
                              <ChevronDown size={10} className="text-slate-400 ml-0.5" />
                            )}
                          </button>

                          {d1DeliveryDropdownOpen && (
                            <div 
                              className="absolute left-0 top-full mt-1.5 w-36 bg-[#0f172a] border border-white/20 rounded-xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setD1DeliveryFilter('All');
                                  setD1DeliveryDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1DeliveryFilter === 'All' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <Truck size={12} className="text-slate-400" />
                                  <span>All Delivery</span>
                                </span>
                                {d1DeliveryFilter === 'All' && <Check size={12} className="text-amber-400" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setD1DeliveryFilter('In Process');
                                  setD1DeliveryDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1DeliveryFilter === 'In Process' ? 'bg-amber-500/25 text-amber-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                                  <span>In Process</span>
                                </span>
                                {d1DeliveryFilter === 'In Process' && <Check size={12} className="text-amber-400" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setD1DeliveryFilter('Delivered');
                                  setD1DeliveryDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-bold transition-colors cursor-pointer ${
                                  d1DeliveryFilter === 'Delivered' ? 'bg-emerald-500/25 text-emerald-300' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                                  <span>Delivered</span>
                                </span>
                                {d1DeliveryFilter === 'Delivered' && <Check size={12} className="text-emerald-400" />}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Row: Total Quantity Count */}
                      <div className="flex items-end justify-between gap-1 relative z-10 mt-auto w-full">
                        <div className="flex items-baseline gap-1">
                          <h3 className="text-3xl font-black text-white font-mono">{displayTotalItems.toLocaleString()}</h3>
                          <span className="text-[10px] font-black text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-400/30 shadow-sm leading-none mb-1">Pcs</span>
                        </div>
                      </div>
                    </div>
                    );
                  })()}


                  <div className="relative bg-[#0d1527] p-3.5 rounded-[1.5rem] shadow-[0_10px_25px_rgba(0,0,0,0.5)] border-2 border-white/20 flex flex-col justify-between hover:-translate-y-1 transition-all duration-300 h-full min-h-[135px] overflow-hidden group">
                    {/* Animated Liquid Wave Filling Background */}
                    <div 
                      className="absolute bottom-0 left-0 right-0 transition-all duration-700 ease-out z-0 pointer-events-none rounded-b-[1.3rem] overflow-hidden"
                      style={{ height: `${Math.max(12, targetPercentage)}%` }}
                    >
                      <div className="relative w-full h-full bg-gradient-to-t from-blue-700/80 via-cyan-600/60 to-blue-500/40 backdrop-blur-[2px]">
                        <svg className="absolute -top-4 left-0 w-[200%] h-6 fill-cyan-300/80 liquid-wave-layer-1" viewBox="0 0 1200 120" preserveAspectRatio="none">
                          <path d="M0,0 C150,90 350,-40 500,40 C650,120 900,-20 1200,40 L1200,120 L0,120 Z"></path>
                        </svg>
                        <svg className="absolute -top-3 left-0 w-[200%] h-6 fill-emerald-300/60 liquid-wave-layer-2" viewBox="0 0 1200 120" preserveAspectRatio="none">
                          <path d="M0,0 C200,70 400,-30 600,50 C800,110 1000,-10 1200,30 L1200,120 L0,120 Z"></path>
                        </svg>
                      </div>
                    </div>

                    {/* Card Header: Title + User/Type Filter + Month/Year Picker + Target Edit Trigger */}
                    <div className="flex justify-between items-center mb-1 relative z-10 gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <p className="text-xs font-black text-amber-400 tracking-wide uppercase drop-shadow-sm shrink-0">Targets</p>
                        
                        {/* If Admin: allow filtering Target metrics by specific user or order type or overall */}
                        {role === 'Admin' ? (
                          <select
                            value={targetUserFilter}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTargetUserFilter(val);
                              try { localStorage.setItem('sabi_target_user_filter', val); } catch (_) {}
                            }}
                            className="bg-[#162035] border border-amber-400/40 text-amber-300 text-[10px] font-black rounded-lg px-2 py-0.5 outline-none cursor-pointer hover:border-amber-300 transition-colors shadow-sm max-w-[130px] truncate"
                            title="Filter Target by Assigned User or Order Type"
                          >
                            <option value="All" className="bg-[#0f172a] text-white">Overall Metrics</option>
                            {approvedEmployees.length > 0 && (
                              <optgroup label="Approved Users" className="bg-[#0f172a] text-slate-300 font-bold">
                                {approvedEmployees.map(emp => {
                                  const assigned = getEmployeeAssignedOrderTypes(emp);
                                  const label = assigned.length > 0 ? `${emp.name} (${assigned.join(', ')})` : emp.name;
                                  return (
                                    <option key={emp.fireId} value={emp.fireId} className="bg-[#0f172a] text-white">
                                      👤 {label}
                                    </option>
                                  );
                                })}
                              </optgroup>
                            )}
                            <optgroup label="Order Types" className="bg-[#0f172a] text-slate-300 font-bold">
                              {orderTypes.map((ot, idx) => {
                                const name = getOrderTypeName(ot);
                                return (
                                  <option key={idx} value={name} className="bg-[#0f172a] text-white">
                                    🏷️ {name}
                                  </option>
                                );
                              })}
                            </optgroup>
                          </select>
                        ) : (
                          /* If Employee: display their assigned page/order type badge */
                          <span 
                            className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/30 truncate max-w-[130px]" 
                            title={`Assigned Page/Type: ${targetAssignedTypes.join(', ') || 'All Types'}`}
                          >
                            {targetAssignedTypes.length > 0 ? targetAssignedTypes.join(', ') : 'All Types'}
                          </span>
                        )}

                        {/* Month & Year Editable Picker Badge */}
                        <div className="relative shrink-0">
                          <input
                            type="month"
                            value={targetMonthKey}
                            onChange={(e) => {
                              if (e.target.value) setTargetMonthKey(e.target.value);
                            }}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                            title="Click to Change Month & Year"
                          />
                          <button
                            type="button"
                            className="flex items-center gap-1 text-[10px] font-black text-amber-300 bg-slate-900/90 hover:bg-slate-900 px-2 py-0.5 rounded-lg border border-amber-400/50 shadow-md cursor-pointer transition-all hover:scale-105 whitespace-nowrap shrink-0"
                          >
                            <span className="whitespace-nowrap">{format(new Date(targetMonthKey + "-01"), "MMM yyyy")}</span>
                            <Pencil size={9} className="text-amber-400 ml-0.5 shrink-0" />
                          </button>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-1">
                        {!isEditingTarget ? (
                          <button
                            onClick={() => {
                              setTargetInput(String(effectiveMonthlyTarget));
                              setIsEditingTarget(true);
                            }}
                            className="w-7 h-7 rounded-full bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 flex items-center justify-center transition-all cursor-pointer border border-amber-400/40 shadow-md"
                            title="Edit Target Goal Quantity"
                          >
                            <Pencil size={13} />
                          </button>
                        ) : (
                          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-amber-400 shadow-xl z-30">
                            <input
                              type="number"
                              value={targetInput}
                              onChange={(e) => setTargetInput(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSaveTarget()}
                              className="w-16 px-1.5 py-0.5 text-xs font-black text-amber-300 outline-none bg-slate-800 rounded-lg border border-white/20"
                              placeholder="Target..."
                              autoFocus
                            />
                            <button
                              onClick={handleSaveTarget}
                              className="bg-emerald-500 hover:bg-emerald-600 text-white p-1 rounded-md text-[10px] font-black cursor-pointer"
                              title="Save Target Goal"
                            >
                              <Check size={12} strokeWidth={3} />
                            </button>
                            <button
                              onClick={() => setIsEditingTarget(false)}
                              className="bg-slate-700 hover:bg-slate-600 text-slate-200 p-1 rounded-md text-[10px] cursor-pointer"
                              title="Cancel"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        )}
                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-blue-500 text-white shadow-lg border border-blue-300/40">
                          <Target size={16} />
                        </div>
                      </div>
                    </div>

                    {/* Sub-header: Active Page/Type Indicator when filtered */}
                    {targetAssignedTypes.length > 0 && (
                      <div className="relative z-10 flex items-center gap-1.5 text-[10px] font-black text-slate-300 bg-white/5 px-2 py-0.5 rounded-md border border-white/10 w-fit">
                        <span className="text-amber-400 uppercase tracking-wider text-[9px]">Active:</span>
                        <span className="text-white font-bold truncate max-w-[160px]">{targetAssignedTypes.join(', ')}</span>
                        {targetActiveUser && role === 'Admin' && (
                          <span className="text-amber-300/90 font-mono text-[9px]">({targetActiveUser.name})</span>
                        )}
                      </div>
                    )}

                    {/* Middle: Live Progress Count with High Contrast */}
                    <div className="relative z-10 my-1">
                      <div className="flex items-baseline justify-between">
                        <span className="text-3xl font-black text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] font-mono">
                          {selectedMonthItems.toLocaleString()}
                        </span>
                        <span className="text-sm font-black text-amber-300 tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                          / {effectiveMonthlyTarget.toLocaleString()} Pcs
                        </span>
                      </div>
                      
                      {/* Progress Fill Bar */}
                      <div className="w-full h-2 bg-slate-900/80 rounded-full overflow-hidden mt-1.5 p-0.5 border border-white/20 shadow-inner">
                        <div 
                          className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(59,130,246,0.8)]"
                          style={{ width: `${targetPercentage}%` }}
                        />
                      </div>
                    </div>

                    {/* Footer: Dynamic Status Badges (Success / Failed / In Progress) */}
                    <div className="relative z-10 mt-auto pt-1 flex items-center justify-between">
                      <span className="text-xs font-black text-cyan-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] font-mono">
                        {targetPercentage}% Achieved
                      </span>

                      {isTargetCompleted ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.8)] flex items-center gap-1 animate-pulse border border-emerald-300">
                          🎉 Target Completed Success
                        </span>
                      ) : isTargetFailed ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-600 text-white shadow-lg flex items-center gap-1 border border-rose-300">
                          ❌ Target Failed
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-md flex items-center gap-1 border border-amber-300">
                          🚀 In Progress
                        </span>
                      )}
                    </div>
                  </div>


                  <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className={`revenue-card-stat relative bg-[#0d1527] px-3.5 py-3 rounded-[1.3rem] shadow-[0_10px_25px_rgba(0,0,0,0.5)] border-2 border-amber-500/40 hover:border-amber-400 flex flex-col justify-between hover:-translate-y-1 transition-all duration-300 h-full min-h-[120px] overflow-visible ${paretoMonthPickerOpen || paretoYearPickerOpen ? 'z-50' : 'z-10'}`}>
                    {/* Header Row: Box Name "Pareto Analyses" (Eye icon) & Revenue Filter Dropdown Alone */}
                    <div className="flex justify-between items-center w-full mb-1 relative z-10 gap-1.5">
                      {/* Box Name: Pareto Analyses (Eye icon) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[12px] sm:text-[13px] font-black text-amber-300 tracking-wide uppercase">
                          Pareto Analyses
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setParetoAuthPassword("");
                            setParetoAuthError("");
                            setIsParetoAuthModalOpen(true);
                          }}
                          className="w-5 h-5 rounded-md bg-[#162035] hover:bg-amber-400 hover:text-slate-950 text-amber-400 transition-all cursor-pointer shadow-sm border border-amber-400/60 flex items-center justify-center shrink-0 hover:scale-110 active:scale-95"
                          title="Click Eye to open Pareto Analyses (Password Protected)"
                        >
                          <Eye size={12} strokeWidth={2.5} />
                        </button>
                      </div>

                      {/* Revenue Filter Dropdown Alone: Order date / Dispatch date / Function date */}
                      <div className="relative inline-flex items-center gap-1 bg-[#162035] hover:bg-[#1a2842] px-2 py-0.5 rounded-lg border border-amber-400/50 hover:border-amber-400 transition-colors shadow-sm cursor-pointer shrink-0">
                        <span className="text-[10px] font-black text-amber-400 tracking-wider uppercase">{revenueDateType}</span>
                        <ChevronDown size={11} className="text-amber-400 shrink-0" />
                        <select
                          value={revenueDateType}
                          onChange={(e) => setRevenueDateType(e.target.value)}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          title="Select Filter Basis"
                        >
                          <option value="Order Date">Order date</option>
                          <option value="Dispatch Date">Dispatch date</option>
                          <option value="Function Date">Function date</option>
                        </select>
                      </div>
                    </div>

                    {/* Middle Row: Pending amount permanently visible */}
                    <div className="relative z-10 my-1">
                      <span className="text-[10px] font-black text-rose-400 uppercase tracking-wider block">
                        Pending Amount
                      </span>
                      <h3 className="text-2xl font-black text-rose-400 leading-tight tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] mt-0.5 truncate">
                        ₹ {displayPendingAmount.toLocaleString('en-IN')}
                      </h3>
                    </div>

                    {/* Bottom Row: Based on Date Type Label & Month/Year Filter Pickers */}
                    <div className="relative z-10 mt-auto">
                      <div className="flex items-center justify-between mb-1 gap-1">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                          Based on: <span className="text-amber-400 font-extrabold">{revenueDateType}</span>
                        </p>
                        {(revenueMonthKey || revenueYearKey) && (
                          <span className="text-[9px] font-extrabold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 shrink-0 tracking-wide">
                            {revenueMonthKey && revenueYearKey
                              ? `${formattedRevenueMonthLabel} ${revenueYearKey}`
                              : revenueYearKey
                              ? `Full Year ${revenueYearKey}`
                              : formattedRevenueMonthLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 w-full">
                        {/* MONTH PICKER */}
                        <div className="relative flex-1" ref={paretoMonthPickerRef}>
                          <button
                            type="button"
                            onClick={() => {
                              if (!paretoMonthPickerOpen) {
                                if (revenueYearKey && /^\d{4}$/.test(revenueYearKey)) {
                                  setParetoMonthPickerYear(parseInt(revenueYearKey, 10));
                                }
                              }
                              setParetoMonthPickerOpen(!paretoMonthPickerOpen);
                              setParetoYearPickerOpen(false);
                            }}
                            className={`w-full flex items-center justify-center gap-1 px-1.5 py-1 border rounded-lg text-[10px] font-bold outline-none cursor-pointer shadow-inner tracking-tight transition-all ${
                              revenueMonthKey
                                ? 'border-cyan-400 text-cyan-300 bg-cyan-400/15 shadow-sm shadow-cyan-500/20 ring-1 ring-cyan-400/30'
                                : 'border-white/20 text-slate-400 bg-[#162035] hover:border-cyan-400/60'
                            }`}
                            title="Filter by Month"
                          >
                            <Calendar size={11} className="text-cyan-400 shrink-0" />
                            <span className="truncate">{revenueMonthKey ? formattedRevenueMonthLabel : 'Month'}</span>
                          </button>
                          {/* Month Picker Popover */}
                          {paretoMonthPickerOpen && (
                            <div className="absolute bottom-full left-0 mb-2 w-[230px] bg-[#0c1424] border-2 border-cyan-400/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-3 z-[999] animate-in fade-in zoom-in-95 duration-150 backdrop-blur-xl">
                              {/* Year Nav Row inside Month Picker */}
                              <div className="flex items-center justify-between mb-2.5 px-2 py-1 bg-[#162238] rounded-xl border border-cyan-400/30 shadow-inner">
                                <button
                                  type="button"
                                  onClick={() => setParetoMonthPickerYear(prev => prev - 1)}
                                  className="text-slate-300 hover:text-cyan-300 p-1 rounded-lg hover:bg-cyan-400/10 cursor-pointer transition-colors"
                                  title="Previous Year"
                                >
                                  <ChevronLeft size={15} />
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[12px] font-black text-cyan-300 tracking-wider">
                                    {paretoMonthPickerYear}
                                  </span>
                                  {revenueYearKey && String(paretoMonthPickerYear) === revenueYearKey && (
                                    <span className="text-[8px] bg-purple-500/30 text-purple-300 px-1.5 py-0.5 rounded font-bold uppercase">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setParetoMonthPickerYear(prev => prev + 1)}
                                  className="text-slate-300 hover:text-cyan-300 p-1 rounded-lg hover:bg-cyan-400/10 cursor-pointer transition-colors"
                                  title="Next Year"
                                >
                                  <ChevronRight size={15} />
                                </button>
                              </div>
                              {/* 4x3 Month Grid (Jan - Dec) */}
                              <div className="grid grid-cols-4 gap-1.5">
                                {PARETO_MONTHS_LIST.map(m => {
                                  const isMonthSelected = revenueMonthKey === m.value || (revenueMonthKey && revenueMonthKey.endsWith(`-${m.value}`));
                                  const isYearMatching = !revenueYearKey || revenueYearKey === String(paretoMonthPickerYear);
                                  const isActive = Boolean(isMonthSelected && isYearMatching);
                                  return (
                                    <button
                                      key={m.value}
                                      type="button"
                                      onClick={() => {
                                        handleRevenueMonthChange(m.value, paretoMonthPickerYear);
                                        setParetoMonthPickerOpen(false);
                                      }}
                                      className={`py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                                        isActive
                                          ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/40 scale-105 ring-2 ring-cyan-300'
                                          : 'text-slate-200 bg-[#141e33] hover:bg-cyan-400/20 hover:text-cyan-300 border border-white/5'
                                      }`}
                                    >
                                      {m.label}
                                    </button>
                                  );
                                })}
                              </div>
                              {/* Action buttons inside Month Picker */}
                              <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center gap-1.5">
                                {revenueMonthKey ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleRevenueMonthChange('');
                                      setParetoMonthPickerOpen(false);
                                    }}
                                    className="flex-1 py-1.5 text-[10px] font-black text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-500/30 rounded-lg cursor-pointer transition-colors border border-rose-500/40 uppercase tracking-wider text-center"
                                  >
                                    ✕ All Months ({revenueYearKey || paretoMonthPickerYear})
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleRevenueYearChange(String(paretoMonthPickerYear));
                                      setParetoMonthPickerOpen(false);
                                    }}
                                    className="flex-1 py-1.5 text-[10px] font-black text-cyan-300 hover:text-white bg-cyan-500/15 hover:bg-cyan-500/30 rounded-lg cursor-pointer transition-colors border border-cyan-500/40 uppercase tracking-wider text-center"
                                  >
                                    Full Year {paretoMonthPickerYear}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* YEAR PICKER */}
                        <div className="relative flex-1" ref={paretoYearPickerRef}>
                          <button
                            type="button"
                            onClick={() => {
                              setParetoYearPickerOpen(!paretoYearPickerOpen);
                              setParetoMonthPickerOpen(false);
                            }}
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
                          {/* Year Picker Popover */}
                          {paretoYearPickerOpen && (
                            <div className="absolute bottom-full right-0 mb-2 w-[150px] bg-[#0c1424] border-2 border-purple-400/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-2.5 z-[999] animate-in fade-in zoom-in-95 duration-150 max-h-[220px] overflow-y-auto custom-scrollbar backdrop-blur-xl">
                              <div className="text-[10px] font-black text-purple-300 uppercase tracking-wider mb-2 px-1 flex items-center justify-between">
                                <span>Select Year</span>
                                {revenueMonthKey && (
                                  <span className="text-[8px] text-cyan-300 bg-cyan-400/10 px-1 py-0.2 rounded font-black">
                                    {formattedRevenueMonthLabel}
                                  </span>
                                )}
                              </div>
                              <div className="space-y-1">
                                {availableRevenueYears.map(y => {
                                  const isActive = revenueYearKey === y;
                                  return (
                                    <button
                                      key={y}
                                      type="button"
                                      onClick={() => {
                                        handleRevenueYearChange(y);
                                        setParetoYearPickerOpen(false);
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
                              {/* Clear Year Filter */}
                              {revenueYearKey && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleRevenueYearChange('');
                                    setParetoYearPickerOpen(false);
                                  }}
                                  className="w-full mt-2 pt-1 text-[9px] font-bold text-rose-400 hover:text-white hover:bg-rose-500/30 rounded-lg cursor-pointer transition-colors border border-rose-500/30 uppercase tracking-wider text-center"
                                >
                                  ✕ Clear Year
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Clear All Button */}
                        {(revenueMonthKey || revenueYearKey || dateFilter.from || dateFilter.to) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDateFilter({ from: "", to: "" });
                              setRevenueMonthKey("");
                              setRevenueYearKey("");
                            }}
                            className="text-white hover:bg-red-600 bg-red-500 p-1 rounded-full shrink-0 shadow-sm transition-colors cursor-pointer flex items-center justify-center hover:scale-105 active:scale-95"
                            title="Clear All Filters"
                          >
                            <X size={12} strokeWidth={3} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                </div>

                <div ref={screenshotTableRef} className={`order-records-table-container bg-[#0d1527] text-white flex flex-col flex-1 min-h-0 min-w-0 max-w-full print:h-auto print:min-h-0 mb-2 lg:mb-0 ${isScreenshotMode ? 'screenshot-mode-active w-[1180px] min-w-[1180px] p-5 rounded-none shadow-none border-none overflow-visible' : 'rounded-2xl shadow-2xl border border-white/10 overflow-hidden'}`}>
                  <div className={`p-3 sm:p-4 md:p-6 border-b flex flex-col lg:flex-row justify-between items-center gap-3 sm:gap-4 border-white/10 shrink-0 print:hidden ${isScreenshotMode ? 'hidden' : 'bg-[#0d1527] backdrop-blur-sm shadow-sm'}`}>


                    <div className="flex items-center gap-3 sm:gap-4 w-full lg:w-auto flex-wrap">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2 className={`text-2xl font-bold text-amber-400 whitespace-nowrap hidden md:block`}>Order Records</h2>
                        <button
                          onClick={() => {
                            const isAnyVisible = !hiddenCols.serialNo || !hiddenCols.role || !hiddenCols.orderDate || !hiddenCols.deliveryCharge || !hiddenCols.discount;
                            setHiddenCols({
                              ...hiddenCols,
                              serialNo: isAnyVisible,
                              role: isAnyVisible,
                              orderDate: isAnyVisible,
                              deliveryCharge: isAnyVisible,
                              discount: isAnyVisible
                            });
                          }}
                          className={`p-1.5 rounded-xl transition-all duration-300 print:hidden shadow-sm border ${(hiddenCols.serialNo && hiddenCols.role && hiddenCols.orderDate && hiddenCols.deliveryCharge && hiddenCols.discount)
                            ? 'bg-amber-600 text-white border-amber-700'
                            : 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50'
                            }`}
                          title={(hiddenCols.serialNo && hiddenCols.role && hiddenCols.orderDate && hiddenCols.deliveryCharge && hiddenCols.discount) ? "Show all columns" : "Hide all columns"}
                        >
                          {(hiddenCols.serialNo && hiddenCols.role && hiddenCols.orderDate && hiddenCols.discount) ? <EyeOff size={18} strokeWidth={2.5} /> : <Eye size={18} strokeWidth={2.5} />}
                        </button>
                        <button
                          onClick={handleScreenshotCapture}
                          disabled={isScreenshotMode}
                          className={`p-1.5 rounded-xl transition-all duration-300 print:hidden shadow-sm border ${isScreenshotMode
                            ? 'bg-green-500 text-white border-green-600 animate-pulse'
                            : 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50 hover:border-amber-400'
                            }`}
                          title={isScreenshotMode ? "Capturing..." : "Screenshot Table (Name, Dispatch, Chocolate, Count, Total Price, Payment)"}
                        >
                          <Camera size={18} strokeWidth={2.5} />
                        </button>
                        <div className="relative inline-block print:hidden">
                          <select
                            value={locationFilter}
                            onChange={(e) => setLocationFilter(e.target.value)}
                            className="h-8 pl-7 pr-7 bg-white border border-amber-300 rounded-xl text-[10px] font-black text-amber-950 outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm appearance-none uppercase tracking-wider"
                            title="Filter by Location"
                          >
                            <option value="All">All Locations</option>
                            {locations.map((loc, idx) => {
                              const name = getLocationName(loc);
                              const id = getLocationId(loc, idx);
                              return (
                                <option key={id} value={name}>
                                  {name}
                                </option>
                              );
                            })}
                          </select>
                          <MapPin size={12} strokeWidth={3} className="absolute left-2.5 top-2.5 text-amber-700 pointer-events-none" />
                          <ChevronDown size={12} className="absolute right-2 top-2.5 text-amber-700 pointer-events-none" />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = !showCheckboxes;
                            setShowCheckboxes(nextVal);
                            if (!nextVal) {
                              setSelectedOrders([]);
                            }
                          }}
                          className={`h-8 w-8 rounded-xl transition-all duration-300 print:hidden shadow-sm border flex items-center justify-center shrink-0 ${showCheckboxes
                            ? 'bg-amber-600 text-white border-amber-700 shadow-md scale-105'
                            : 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50 hover:border-amber-400'
                            }`}
                          title={showCheckboxes ? "Hide checkboxes" : "Show checkboxes"}
                        >
                          {showCheckboxes ? <CheckSquare size={15} strokeWidth={2.5} /> : <Square size={15} strokeWidth={2.5} />}
                        </button>

                        <div className="relative w-full max-w-[240px] sm:max-w-[280px] md:max-w-[360px] lg:max-w-[400px]">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500" size={16} />
                          <input
                            type="text"
                            placeholder="Search orders..."
                            value={dashboardSearch}
                            onChange={(e) => setDashboardSearch(e.target.value)}
                            className="pl-9 pr-4 py-2 bg-white border-2 border-amber-100 focus:border-amber-500 rounded-xl text-amber-950 font-bold placeholder-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-sm w-full shadow-sm h-9 md:h-10 transition-all duration-300"
                          />
                        </div>

                        {/* 🟢 ROLE FILTER (Dashboard 2) / INVENTORIES FILTER (Dashboard 1) */}
                        {activeTab === 'dashboard1' ? (
                          <div className="relative shrink-0">
                            <select
                              value={d1InventoryFilter}
                              onChange={(e) => setD1InventoryFilter(e.target.value)}
                              className="h-9 md:h-10 pl-8 pr-7 bg-white border-2 border-amber-100 focus:border-amber-500 rounded-xl text-xs font-black text-amber-950 outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer shadow-sm appearance-none uppercase tracking-wider transition-all duration-300"
                              title="Filter by Inventory"
                            >
                              <option value="All">All Inventories</option>
                              {inventoriesList.map((inv, idx) => {
                                const name = getInventoryItemName(inv);
                                return (
                                  <option key={idx} value={name}>
                                    {name}
                                  </option>
                                );
                              })}
                            </select>
                            <Archive size={14} strokeWidth={2.5} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-amber-700 pointer-events-none" />
                            <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-amber-700 pointer-events-none" />
                          </div>
                        ) : (
                          <div className="relative shrink-0">
                            <select
                              value={roleFilter}
                              onChange={(e) => setRoleFilter(e.target.value)}
                              className="h-9 md:h-10 pl-8 pr-7 bg-white border-2 border-amber-100 focus:border-amber-500 rounded-xl text-xs font-black text-amber-950 outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer shadow-sm appearance-none uppercase tracking-wider transition-all duration-300"
                              title="Filter by Role"
                            >
                              <option value="All">All Roles</option>
                              {orderRoles.map((r, idx) => {
                                const name = getOrderRoleName(r);
                                const id = getOrderRoleId(r, idx);
                                return (
                                  <option key={id} value={name}>
                                    {name}
                                  </option>
                                );
                              })}
                            </select>
                            <User size={14} strokeWidth={2.5} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-amber-700 pointer-events-none" />
                            <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-amber-700 pointer-events-none" />
                          </div>
                        )}

                        {/* 🟢 DUPLICATE CONTACT FILTER DROPDOWN (Dashboard 1) */}
                        {activeTab === 'dashboard1' && (
                          <div className="relative shrink-0">
                            <select
                              value={d1DuplicateFilter}
                              onChange={(e) => setD1DuplicateFilter(e.target.value as any)}
                              className={`h-9 md:h-10 pl-8 pr-7 border-2 rounded-xl text-xs font-black outline-none focus:ring-2 cursor-pointer shadow-sm appearance-none uppercase tracking-wider transition-all duration-300 ${
                                d1DuplicateFilter === 'Duplicates Only'
                                  ? 'bg-amber-600 text-white border-amber-700 focus:ring-amber-500/40 shadow-amber-600/30'
                                  : 'bg-white border-amber-100 text-amber-950 focus:border-amber-500 focus:ring-amber-500/20'
                              }`}
                              title="Filter by Duplicate Contact Numbers"
                            >
                              <option value="All">All Contacts</option>
                              <option value="Duplicates Only">
                                ⚠️ Duplicates ({Object.keys(activeDuplicatePhonesMap).length})
                              </option>
                              <option value="Non-Duplicates">Non-Duplicates</option>
                            </select>
                            <Bell size={14} strokeWidth={2.5} className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${d1DuplicateFilter === 'Duplicates Only' ? 'text-white' : 'text-amber-700'}`} />
                            <ChevronDown size={12} className={`absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none ${d1DuplicateFilter === 'Duplicates Only' ? 'text-white' : 'text-amber-700'}`} />
                          </div>
                        )}

                        {/* 🟢 PROMINENT CLEAR ALL FILTERS BUTTON */}
                        {isAnyFilterActive && (
                          <button
                            type="button"
                            onClick={handleClearAllFilters}
                            className="h-9 md:h-10 px-3.5 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white rounded-xl font-extrabold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all cursor-pointer animate-in fade-in zoom-in duration-200 shrink-0 border border-rose-400/40 uppercase tracking-wider"
                            title="Reset all active filters to default state"
                          >
                            <RotateCcw size={14} strokeWidth={2.5} />
                            <span>Clear All Filters</span>
                          </button>
                        )}

                        {/* 🟢 BULK PRINT ALL FILTERED SHIPPING LABELS BUTTON */}
                        <button
                          type="button"
                          onClick={handleBulkPrintShipping}
                          disabled={sortedDashboardOrders.length === 0 || isBulkPrintingShipping}
                          data-testid="bulk-print-shipping-btn"
                          className="h-9 md:h-10 px-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:from-slate-700 disabled:to-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-extrabold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all cursor-pointer shrink-0 border border-purple-400/40 uppercase tracking-wider"
                          title={
                            sortedDashboardOrders.length > 0
                              ? `Print shipping labels for all ${sortedDashboardOrders.length} filtered order${sortedDashboardOrders.length === 1 ? "" : "s"} (4×6")`
                              : "No filtered orders to print"
                          }
                        >
                          {isBulkPrintingShipping ? (
                            <Loader2 size={15} strokeWidth={2.5} className="animate-spin" />
                          ) : (
                            <Truck size={15} strokeWidth={2.5} />
                          )}
                          <span>
                            {isBulkPrintingShipping
                              ? "Printing..."
                              : `Print All${sortedDashboardOrders.length > 0 ? ` (${sortedDashboardOrders.length})` : ""}`}
                          </span>
                        </button>
                      </div>
                    </div>

                    {selectedOrders.length > 0 && (
                      <div className="flex items-center gap-2 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 animate-in fade-in zoom-in duration-200 shadow-sm shrink-0">
                        <span className="text-sm font-bold text-amber-800 hidden sm:inline">{selectedOrders.length} Selected:</span>
                        <select onChange={(e) => { if (e.target.value) handleBulkAction(e.target.value); e.target.value = ''; }} className="text-sm font-bold p-1.5 rounded border border-amber-300 bg-white text-amber-900 outline-none cursor-pointer">
                          <option value="">Change Status...</option>
                          <optgroup label="Delivery"><option value="Delivered">Mark Delivered</option><option value="In Process">Mark In Process</option></optgroup>
                          <optgroup label="Payment"><option value="Full Paid">Mark Full Paid</option><option value="Partially Paid">Mark Partially Paid</option><option value="Pending">Mark Pending</option></optgroup>
                        </select>
                        <button onClick={handleBulkDelete} className="text-red-500 hover:bg-red-100 p-1.5 rounded transition-colors" title="Delete Selected"><Trash2 size={18} /></button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto print:hidden shrink-0 justify-center sm:justify-end">
                      {/* Gift Icon Button to open Winner Picker Modal */}
                      <button
                        type="button"
                        onClick={() => setIsWinnerPickerModalOpen(true)}
                        style={{
                          background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)',
                          border: '2px solid #fef08a',
                          boxShadow: '0 4px 15px rgba(245, 158, 11, 0.45)'
                        }}
                        className="flex justify-center items-center w-10 h-10 rounded-xl transition-all hover:scale-110 active:scale-95 cursor-pointer shrink-0 relative group z-20"
                        title="Monthly Winner Picker Draw"
                      >
                        <Gift size={20} className="text-slate-950 fill-slate-950/30 group-hover:scale-110 transition-transform animate-bounce" />
                      </button>

                      {/* Wallpaper Customize Button (opens file manager directly) */}
                      <div className="flex items-center gap-1.5 print:hidden">
                        <button
                          onClick={() => {
                            const fileInput = document.getElementById(activeTab === 'dashboard1' ? 'd1-wallpaper-upload' : 'd2-wallpaper-upload');
                            fileInput?.click();
                          }}
                          className="flex justify-center items-center w-10 h-10 font-bold rounded-lg transition-colors border bg-white text-amber-900 border-amber-200 hover:bg-amber-50 cursor-pointer"
                          title="Background"
                        >
                          <ImageIcon size={18} className="text-amber-700" />
                        </button>
                        <input
                          type="file"
                          id={activeTab === 'dashboard1' ? 'd1-wallpaper-upload' : 'd2-wallpaper-upload'}
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handleWallpaperUpload(e, activeTab === 'dashboard1' ? 'd1' : 'd2');
                          }}
                        />
                        {((activeTab === 'dashboard1' && d1Wallpaper) || (activeTab === 'dashboard2' && d2Wallpaper)) && (
                          <button
                            onClick={() => handleClearWallpaper(activeTab === 'dashboard1' ? 'd1' : 'd2')}
                            className="w-10 h-10 flex justify-center items-center text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer bg-white"
                            title="Remove Background"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>

                      {/* Notifications button/dropdown replacing Import/Export */}
                      <div className="relative">
                        <button
                          onClick={() => setShowNotificationDropdown(!showNotificationDropdown)}
                          className="flex justify-center items-center w-10 h-10 font-bold rounded-lg transition-colors border bg-white text-amber-900 border-amber-200 hover:bg-amber-50 cursor-pointer relative"
                          title="Notifications"
                        >
                          <Bell size={18} />
                          {(notifications.filter(n => !n.read).length + (activeTab === 'dashboard1' ? Object.keys(activeDuplicatePhonesMap).length : 0)) > 0 && (
                            <span className={`absolute -top-1.5 -right-1.5 w-5 h-5 text-white rounded-full flex items-center justify-center text-[10px] font-bold shadow-md ${Object.keys(activeDuplicatePhonesMap).length > 0 || orders.some(o => o.orderStatus === 'forward to print (paid)' || o.orderStatus?.toLowerCase() === 'forward to print')
                              ? 'bg-gradient-to-r from-amber-600 to-rose-600 border border-amber-300 animate-pulse'
                              : 'bg-rose-600'
                              }`}>
                              {notifications.filter(n => !n.read).length + (activeTab === 'dashboard1' ? Object.keys(activeDuplicatePhonesMap).length : 0)}
                            </span>
                          )}
                        </button>

                        {showNotificationDropdown && (
                          <div
                            className="absolute right-0 top-full mt-2 z-[100] w-84 sm:w-96 rounded-2xl shadow-2xl border border-white/15 overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200 notification-container-ref"
                            style={{
                              background: '#0d1527',
                              backdropFilter: 'blur(20px)',
                            }}
                          >
                            <div className="px-4 py-3 bg-white/5 border-b border-white/10 flex justify-between items-center shrink-0">
                              <span className="font-bold text-amber-400 text-sm flex items-center gap-1.5">
                                <Bell size={14} className="text-amber-400" /> Notifications
                                {(notifications.filter(n => !n.read).length + (activeTab === 'dashboard1' ? Object.keys(activeDuplicatePhonesMap).length : 0)) > 0 && (
                                  <span className={`px-2 py-0.5 text-[9px] rounded-full font-black text-white ${Object.keys(activeDuplicatePhonesMap).length > 0
                                    ? 'bg-amber-600 animate-pulse'
                                    : 'bg-rose-600'
                                    }`}>
                                    {notifications.filter(n => !n.read).length + (activeTab === 'dashboard1' ? Object.keys(activeDuplicatePhonesMap).length : 0)}
                                  </span>
                                )}
                              </span>
                              <button
                                onClick={() => {
                                  setShowNotificationDropdown(false);
                                  setActiveTab('dashboard1');
                                  handleAddClick('chocolate');
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer border border-amber-500/20"
                              >
                                <Plus size={11} /> Add Order
                              </button>
                            </div>

                            {/* ⚠️ DUPLICATE CONTACT NUMBERS NOTIFICATION SECTION */}
                            {activeTab === 'dashboard1' && Object.keys(activeDuplicatePhonesMap).length > 0 && (
                              <div className="p-3 bg-amber-950/70 border-b border-amber-500/30">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                                    ⚠️ {Object.keys(activeDuplicatePhonesMap).length} Duplicate Contact Number{Object.keys(activeDuplicatePhonesMap).length > 1 ? 's' : ''}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => {
                                        setD1DuplicateFilter('Duplicates Only');
                                        setShowNotificationDropdown(false);
                                      }}
                                      className="text-[10px] font-bold text-amber-100 hover:text-white bg-amber-600 hover:bg-amber-700 px-2 py-0.5 rounded transition-colors cursor-pointer"
                                    >
                                      Filter Table
                                    </button>
                                    <button
                                      onClick={handleIgnoreAllDuplicates}
                                      className="text-[10px] font-bold text-slate-200 hover:text-white bg-slate-700 hover:bg-slate-600 px-2 py-0.5 rounded transition-colors cursor-pointer"
                                      title="Ignore all duplicate numbers"
                                    >
                                      Ignore All
                                    </button>
                                  </div>
                                </div>
                                <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                                  {Object.entries(activeDuplicatePhonesMap).map(([phoneKey, data]) => (
                                    <div key={phoneKey} className="bg-slate-900/90 p-2 rounded-lg border border-amber-500/20 text-xs flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-slate-200 font-bold font-mono text-[11px] truncate">{formatPhoneNumber(data.rawPhone)}</p>
                                        <p className="text-[10px] text-amber-400 font-medium truncate">
                                          {data.count} Orders ({data.orders.map(o => o.name).filter(Boolean).join(', ')})
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleIgnoreDuplicatePhone(phoneKey);
                                          }}
                                          className="px-2 py-1 bg-slate-800 hover:bg-rose-900/60 text-slate-200 hover:text-rose-200 rounded text-[10px] font-bold border border-slate-700 transition-colors cursor-pointer"
                                          title="Ignore this duplicate number"
                                        >
                                          Ignore
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="max-h-64 overflow-y-auto divide-y divide-white/10">
                              {notifications.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-400 font-medium italic">
                                  No task notifications yet
                                </div>
                              ) : (
                                notifications.map((n) => (
                                  <div
                                    key={n.id}
                                    onClick={() => {
                                      setShowNotificationDropdown(false);
                                      handleNotificationClick(n);
                                    }}
                                    className={`p-3 text-xs transition-colors hover:bg-white/5 cursor-pointer ${!n.read ? 'bg-white/[0.03] font-bold' : 'text-slate-400'}`}
                                  >
                                    <div className="flex justify-between items-start gap-1">
                                      <p className="text-slate-200">{n.cardTitle} moved to Print</p>
                                      <span className="text-[9px] text-amber-400 shrink-0 font-bold">
                                        {new Date(n.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase()}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center mt-1">
                                      <p className="text-[10px] text-slate-400 font-medium">{formatPhoneNumber(n.phoneNumber)}</p>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShowNotificationDropdown(false);
                                            const phoneDigits = n.phoneNumber.replace(/\D/g, '');
                                            const waUrl = `https://wa.me/91${phoneDigits}`;
                                            window.open(waUrl, '_blank');
                                          }}
                                          className="p-1 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors flex items-center justify-center cursor-pointer border border-transparent"
                                          title="Chat on WhatsApp"
                                        >
                                          <MessageCircle size={14} className="stroke-[2.5]" />
                                        </button>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShowNotificationDropdown(false);
                                            handleAddOrderFromNotification(n);
                                          }}
                                          className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[9px] font-bold shadow-sm transition-all cursor-pointer border border-amber-500/20"
                                        >
                                          + Add Order
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                            {(notifications.length > 0 || ignoredDuplicatePhones.length > 0) && (
                              <div className="px-4 py-2 border-t border-white/10 bg-white/5 flex justify-between items-center shrink-0">
                                <div className="flex items-center gap-3">
                                  {notifications.length > 0 && (
                                    <>
                                      <button
                                        onClick={markAllNotificationsAsRead}
                                        className="text-[11px] font-bold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                                      >
                                        Mark all read
                                      </button>
                                      <button
                                        onClick={clearAllNotifications}
                                        className="text-[11px] font-bold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                                      >
                                        Clear all
                                      </button>
                                    </>
                                  )}
                                </div>
                                {ignoredDuplicatePhones.length > 0 && (
                                  <button
                                    onClick={handleResetIgnoredDuplicates}
                                    className="text-[11px] font-bold text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                                    title="Clear ignored duplicate phone list"
                                  >
                                    Reset {ignoredDuplicatePhones.length} Ignored
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>


                      {/* More Options Popover Menu (Dashboard) */}
                      <Popover open={isDashMoreMenuOpen} onOpenChange={setIsDashMoreMenuOpen}>
                        <PopoverTrigger asChild>
                          <button
                            className="flex justify-center items-center w-10 h-10 font-bold rounded-lg transition-colors border bg-white text-amber-900 border-amber-200 hover:bg-amber-50 cursor-pointer shadow-sm"
                            title="More Options"
                          >
                            <MoreVertical size={18} />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-52 p-1.5 bg-slate-900/95 border border-white/20 rounded-xl shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-xl">
                          <button
                            onClick={() => { setIsDashMoreMenuOpen(false); handleImportClick(); }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold text-slate-100 hover:bg-blue-500/20 hover:text-blue-300 rounded-lg transition-all text-left group cursor-pointer"
                          >
                            <Upload size={16} className="text-blue-400 group-hover:scale-110 transition-transform" />
                            <span>Import Excel</span>
                          </button>
                          <button
                            onClick={() => { setIsDashMoreMenuOpen(false); handleExportExcel(); }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold text-slate-100 hover:bg-emerald-500/20 hover:text-emerald-300 rounded-lg transition-all text-left border-t border-white/10 mt-1 pt-2.5 group cursor-pointer"
                          >
                            <Download size={16} className="text-emerald-400 group-hover:scale-110 transition-transform" />
                            <span>Export Excel</span>
                          </button>
                        </PopoverContent>
                      </Popover>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileImport}
                        accept=".xlsx,.xls"
                        className="hidden"
                      />



                      <button onClick={handleAddClick} className={`flex-1 sm:flex-none flex justify-center items-center gap-2 px-4 py-2 font-medium rounded-lg transition-colors shadow-sm bg-amber-600 text-white hover:bg-amber-700`}>
                        <Plus size={18} /> Add Order
                      </button>

                    </div>
                  </div>

                  <div 
                    ref={tableContainerRef} 
                    onScroll={(e) => {
                      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                      if (scrollHeight - scrollTop - clientHeight < 150) {
                        const startIndex = (currentPage - 1) * itemsPerPage;
                        const remaining = sortedDashboardOrders.length - startIndex;
                        if (continuousVisibleCount < remaining) {
                          setContinuousVisibleCount(prev => Math.min(prev + 10, remaining));
                        }
                      }
                    }}
                    className={`shadow-inner bg-white/50 custom-scrollbar responsive-table-container min-w-0 max-w-full relative ${isScreenshotMode ? 'h-auto flex-none w-[1180px] min-w-[1180px] overflow-visible' : 'w-full flex-1 min-h-[300px] max-h-[72vh] lg:max-h-none overflow-x-auto overflow-y-auto'}`}
                  >

                    {/* 📸 Screenshot Header - Only visible during screenshot capture */}
                    {isScreenshotMode && (
                      <div
                        style={{
                          background: 'linear-gradient(to right, #0b0f19, #0d1527)',
                          padding: '16px 24px',
                          borderBottom: '2px solid rgba(251, 191, 36, 0.4)',
                          display: 'block',
                          width: '100%',
                          marginBottom: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <h1 style={{ fontSize: '22px', fontWeight: 900, color: '#fbbf24', margin: 0, padding: 0, letterSpacing: '0.02em', fontFamily: "'Outfit', 'Inter', sans-serif" }}>
                              SABI RETURN GIFTS {screenshotPageInfo.totalPages > 1 ? `• Part ${screenshotPageInfo.page} of ${screenshotPageInfo.totalPages}` : ''}
                            </h1>
                            <p style={{ fontSize: '13px', fontWeight: 800, color: '#ffffff', margin: '3px 0 0 0' }}>
                              Order Records • {activeTab === 'dashboard2' ? 'Products' : 'Chocolates'} {screenshotPageInfo.totalPages > 1 ? `(Orders ${screenshotPageInfo.startNum}-${screenshotPageInfo.endNum} of ${screenshotPageInfo.totalOrders})` : ''}
                            </p>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <p style={{ fontSize: '13px', fontWeight: 800, color: '#fbbf24', margin: 0 }}>
                              {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </p>
                            <div style={{ display: 'flex', gap: '16px', marginTop: '4px', justifyContent: 'flex-end', alignItems: 'center' }}>
                              <span style={{ fontSize: '13px', fontWeight: 900, color: '#ffffff' }}>
                                Page Orders: {screenshotChunkOrders.length}
                              </span>
                              <span style={{ fontSize: '13px', fontWeight: 900, color: '#ffffff' }}>
                                Items: {screenshotChunkOrders.reduce((s, o) => {
                                  const cntStr = String(o.count || '0');
                                  const sum = cntStr.split(',').reduce((acc, c) => acc + (parseFloat(c.trim()) || 0), 0);
                                  return s + sum;
                                }, 0)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ⚠️ DUPLICATE CONTACT NUMBERS TOP BANNER */}
                    {activeTab === 'dashboard1' && Object.keys(activeDuplicatePhonesMap).length > 0 && d1DuplicateFilter === 'All' && !isScreenshotMode && (
                      <div className="mb-4 p-3 bg-gradient-to-r from-amber-950/30 via-orange-950/20 to-amber-950/30 border border-amber-500/40 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-md backdrop-blur-sm animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                            <Bell size={18} className="animate-bounce text-amber-400" />
                          </div>
                          <div>
                            <p className="text-xs font-black text-amber-200 flex items-center gap-2">
                              <span>⚠️ Duplicate Contact Numbers Found</span>
                              <span className="bg-amber-600 text-white text-[10px] px-2 py-0.5 rounded-full font-black shadow-sm">
                                {Object.keys(activeDuplicatePhonesMap).length} Duplicate{Object.keys(activeDuplicatePhonesMap).length > 1 ? 's' : ''}
                              </span>
                            </p>
                            <p className="text-[11px] font-medium text-amber-300/80">
                              Multiple orders have been placed using the same phone number. You can filter them or mark as ignored.
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setD1DuplicateFilter('Duplicates Only')}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer border border-amber-400/30"
                          >
                            <Filter size={13} />
                            <span>Filter Duplicates</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleIgnoreAllDuplicates}
                            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-amber-200 border border-amber-400/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Ignore All
                          </button>
                        </div>
                      </div>
                    )}

                    <table className={`w-full text-left border-separate border-spacing-0 print:min-w-0 print:w-full relative ${isScreenshotMode ? 'min-w-[1140px] w-[1140px]' : 'min-w-[1100px]'}`}>
                      <thead className={`${isScreenshotMode ? 'static bg-amber-400' : 'sticky top-0 z-20 shadow-md bg-amber-50/95 backdrop-blur-sm'} print:static`}>
                        {isScreenshotMode ? (
                          <tr className="text-xs border-b-2 uppercase tracking-wider bg-amber-400 text-black font-black border-amber-500">
                            <th className="py-3 pl-5 pr-2 font-black align-top w-[220px] min-w-[220px] text-left text-black">CUSTOMER NAME</th>
                            <th className="py-3 px-2 font-black align-top w-[120px] min-w-[120px] text-left text-black">DISPATCH DATE</th>
                            <th className="py-3 px-2 font-black align-top text-center w-[240px] min-w-[240px] text-black">{activeTab === 'dashboard2' ? 'PRODUCT NAME' : 'CHOCOLATE NAME'}</th>
                            <th className="py-3 px-2 font-black align-top text-center w-[80px] min-w-[80px] text-black">COUNT</th>
                            <th className="py-3 px-2 font-black align-top text-center w-[170px] min-w-[170px] text-black">PENDING AMOUNT</th>
                            <th className="py-3 px-2 font-black align-top text-center w-[150px] min-w-[150px] text-black">LOCATION</th>
                          </tr>
                        ) : (
                          <tr className={`text-xs border-b uppercase tracking-wider bg-amber-50 text-amber-800 border-amber-200 print:bg-gray-100 print:text-black`}>
                          {!isScreenshotMode && showCheckboxes && (
                            <th className="py-3 px-4 w-12 text-center print:hidden align-top">
                              <input type="checkbox" checked={isAllSelected} onChange={handleSelectAll} className="w-4 h-4 cursor-pointer accent-amber-600 rounded" />
                            </th>
                          )}
                          {!isScreenshotMode && !hiddenCols.serialNo && (
                            <th className="py-3 px-4 font-bold align-top transition-all duration-300 min-w-[90px]">
                              <div className="flex items-center gap-2 group">
                                <button onClick={jumpToActions} className="p-1 hover:bg-amber-100 rounded-full text-amber-600 transition-colors shadow-sm bg-white border border-amber-100 print:hidden" title="Jump to Actions">
                                  <ChevronRight size={14} strokeWidth={3} />
                                </button>
                                <div className="flex items-center gap-2 animate-in fade-in slide-in-from-left-2 duration-300">
                                  <span className="whitespace-nowrap">Serial No</span>
                                  <div className="relative inline-flex items-center justify-center w-5 h-5 rounded-md cursor-pointer transition-colors" title="Sort Serial No">
                                    <ChevronDown size={14} className="text-amber-800/30 group-hover:text-amber-800 transition-opacity" />
                                    <select
                                      value={sortConfig?.key === 'id' ? sortConfig.direction : ""}
                                      onChange={(e) => {
                                        if (!e.target.value) setSortConfig(null);
                                        else setSortConfig({ key: 'id', direction: e.target.value as 'asc' | 'desc' });
                                      }}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    >
                                      <option value="">Sort...</option>
                                      <option value="asc">new to old</option>
                                      <option value="desc">old to new</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            </th>
                          )}
                          {!isScreenshotMode && !hiddenCols.role && (
                            <th className="py-3 px-4 font-bold align-top transition-all duration-300 min-w-[90px]">
                              <div className="flex items-center gap-1 group">
                                <span className="whitespace-nowrap">Role</span>
                                {activeTab === 'dashboard2' && (
                                  <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Filter by Role">
                                    <ChevronDown size={14} className={roleFilter !== 'All' ? 'text-amber-800' : 'text-amber-400'} />
                                    <select
                                      value={roleFilter}
                                      onChange={(e) => setRoleFilter(e.target.value)}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    >
                                      <option value="All">All</option>
                                      {orderRoles.map((r, idx) => {
                                        const name = getOrderRoleName(r);
                                        const id = getOrderRoleId(r, idx);
                                        return (
                                          <option key={id} value={name}>
                                            {name}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </div>
                                )}
                              </div>
                            </th>
                          )}
                          {!isScreenshotMode && !hiddenCols.orderDate && (
                            <th className="py-3 px-4 font-bold align-top transition-all duration-300 min-w-[130px]">
                              <div className="flex items-center gap-1 group">
                                <div className="flex items-center gap-1 animate-in fade-in slide-in-from-left-2 duration-300">
                                  <span className="whitespace-nowrap">Order Date</span>
                                  <div className="relative inline-flex items-center justify-center w-5 h-5 rounded-md cursor-pointer transition-colors" title="Sort Order Date">
                                    <ChevronDown size={14} className="text-amber-800/30 group-hover:text-amber-800 transition-opacity" />
                                    <select
                                      value={sortConfig?.key === 'orderDate' ? sortConfig.direction : ""}
                                      onChange={(e) => {
                                        if (!e.target.value) setSortConfig(null);
                                        else setSortConfig({ key: 'orderDate', direction: e.target.value as 'asc' | 'desc' });
                                      }}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    >
                                      <option value="">Sort...</option>
                                      <option value="desc">new to old</option>
                                      <option value="asc">old to new</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            </th>
                          )}
                          <th className={`py-3 px-4 font-bold align-top ${isScreenshotMode ? 'min-w-[200px] text-amber-950 font-black' : ''}`}>
                            {isScreenshotMode ? 'Customer Name' : 'Name'}
                          </th>
                          {!isScreenshotMode && (
                            <th className="py-3 px-4 font-bold text-center align-top min-w-[120px]">
                              Location
                            </th>
                          )}
                          {!isScreenshotMode && (
                            <th className="py-3 px-4 font-bold align-top">
                              <div className="flex items-center gap-1 group">
                                <span>Contact Number</span>
                                {activeTab === 'dashboard1' && (
                                  <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Filter Duplicates">
                                    <ChevronDown size={14} className={d1DuplicateFilter !== 'All' ? 'text-amber-800 font-bold' : 'text-amber-400'} />
                                    <select
                                      value={d1DuplicateFilter}
                                      onChange={(e) => setD1DuplicateFilter(e.target.value as any)}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                    >
                                      <option value="All">All Contacts</option>
                                      <option value="Duplicates Only">Duplicates Only ({Object.keys(activeDuplicatePhonesMap).length})</option>
                                      <option value="Non-Duplicates">Non-Duplicates</option>
                                    </select>
                                  </div>
                                )}
                              </div>
                            </th>
                          )}

                          {!isScreenshotMode && (
                            <th className="py-3 px-4 font-bold align-top min-w-[140px]">
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-2">
                                  <span>Function Date</span>
                                  <div className="relative inline-flex items-center justify-center w-7 h-7 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Select Dates">
                                    <Calendar size={16} className="text-amber-700 pointer-events-none" />
                                    <input
                                      type="date"
                                      value=""
                                      onChange={(e) => {
                                        if (e.target.value && !functionDates.includes(e.target.value)) {
                                          setFunctionDates([...functionDates, e.target.value]);
                                        }
                                      }}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                  </div>
                                </div>
                                {functionDates.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {functionDates.map(d => (
                                      <span key={d} className="flex items-center gap-1 bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                        {formatToDisplayDate(d)}
                                        <X size={12} className="cursor-pointer hover:text-red-500" onClick={() => setFunctionDates(functionDates.filter(fd => fd !== d))} />
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </th>
                          )}

                          <th className="py-3 px-4 font-bold align-top min-w-[140px]">
                            <div className="flex flex-col gap-2">
                              <div className="flex items-center gap-2">
                                <span>Dispatch Date</span>
                                <div className="relative inline-flex items-center justify-center w-5 h-5 rounded-md cursor-pointer transition-colors" title="Sort Dispatch Date">
                                  <ChevronDown size={14} className="text-amber-800/30 group-hover:text-amber-800 transition-opacity" />
                                  <select
                                    value={sortConfig?.key === 'deliveryDate' ? sortConfig.direction : ""}
                                    onChange={(e) => {
                                      if (!e.target.value) setSortConfig(null);
                                      else setSortConfig({ key: 'deliveryDate', direction: e.target.value as 'asc' | 'desc' });
                                    }}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  >
                                    <option value="">Sort...</option>
                                    <option value="desc">new to old</option>
                                    <option value="asc">old to new</option>
                                  </select>
                                </div>
                                <div className="relative inline-flex items-center justify-center w-7 h-7 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Select Dates">
                                  <Calendar size={16} className="text-amber-700 pointer-events-none" />
                                  <input
                                    type="date"
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value && !deliveryDates.includes(e.target.value)) {
                                        setDeliveryDates([...deliveryDates, e.target.value]);
                                      }
                                    }}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  />
                                </div>
                              </div>
                              {deliveryDates.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {deliveryDates.map(d => (
                                    <span key={d} className="flex items-center gap-1 bg-white text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded text-[10px] font-bold shadow-sm">
                                      {formatToDisplayDate(d)}
                                      <X size={12} className="cursor-pointer hover:text-red-500" onClick={() => setDeliveryDates(deliveryDates.filter(dd => dd !== d))} />
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </th>

                          {/* ORDER STATUS removed from Dashboard 2 */}

                          <th className="py-3 px-4 font-bold align-top min-w-[150px] text-center">
                            <div className="flex items-center justify-center gap-1.5 group">
                              <span>{activeTab === 'dashboard2' ? 'Product Name' : 'Chocolate Name'}</span>

                              {/* Dropdown Filter for Chocolates or Products */}
                              <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title={activeTab === 'dashboard2' ? "Filter by Product Name" : "Filter by Chocolate Name"}>
                                <ChevronDown size={14} className={chocFilter ? 'text-amber-800' : 'text-amber-400'} />
                                <select
                                  value={chocFilter}
                                  onChange={(e) => setChocFilter(e.target.value)}
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                >
                                  {activeTab === 'dashboard2' ? (
                                    <>
                                      <option value="">All Products</option>
                                      {customProducts.map(p => (
                                        <option key={p.fireId || p.id} value={p.name}>{p.name}</option>
                                      ))}
                                    </>
                                  ) : (
                                    <>
                                      <option value="">All Chocolates</option>
                                      {availableChocolatesData.topChocolates.map((c, idx) => (
                                        <option key={idx} value={c[0]}>
                                          {c[0]}
                                        </option>
                                      ))}
                                    </>
                                  )}
                                </select>
                              </div>

                              {/* Clear indicator if active */}
                              {chocFilter && (
                                <button
                                  onClick={() => setChocFilter('')}
                                  className="text-red-500 hover:scale-110 transition-transform ml-0.5"
                                  title="Clear filter"
                                >
                                  <X size={12} strokeWidth={3} />
                                </button>
                              )}
                            </div>
                          </th>
                          <th className="py-3 px-4 font-bold text-center align-top min-w-[100px]">
                            <div className="flex items-center justify-center gap-1">
                              <span>Count</span>
                              <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Filter by Count">
                                <Filter size={14} className={countFilter !== 'All' ? 'text-amber-800' : 'text-amber-400'} />
                                <select
                                  value={countFilter}
                                  onChange={(e) => setCountFilter(e.target.value)}
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                >
                                  <option value="All">All</option>
                                  {uniqueCounts.map(c => (
                                    <option key={c} value={c.toString()}>{c}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </th>

                          {!isScreenshotMode && <th className="py-3 px-4 font-bold text-right align-top min-w-[110px]">{activeTab === 'dashboard2' ? 'Prod. Price' : 'Choc. Price'}</th>}
                          {!isScreenshotMode && !hiddenCols.deliveryCharge && (
                            <th className="py-3 px-4 font-bold text-right align-top transition-all duration-300 min-w-[120px]">
                              <div className="flex items-center justify-end gap-1 group">
                                <span className="whitespace-nowrap">Delivery Charge</span>
                              </div>
                            </th>
                          )}
                          {!isScreenshotMode && <th className="py-3 px-4 font-bold text-center align-top min-w-[100px]">Advance</th>}
                          {!isScreenshotMode && !hiddenCols.discount && (
                            <th className="py-3 px-4 font-bold text-center align-top print:hidden transition-all duration-300 min-w-[100px]">
                              <div className="flex items-center justify-center gap-1 group">
                                <span className="whitespace-nowrap">Discount</span>
                              </div>
                            </th>
                          )}

                          {/* 🟢 PENDING AMOUNT HEADER (Screenshot) / TOTAL AMOUNT HEADER (Normal) */}
                          <th className="py-3 px-4 font-bold text-center align-top min-w-[120px]">
                            <span className="whitespace-nowrap">{isScreenshotMode ? 'Pending Amount' : 'Total Amount'}</span>
                          </th>

                          {/* 🟢 LOCATION HEADER (Screenshot) / PAYMENT STATUS HEADER (Normal) */}
                          <th className="py-3 px-4 font-bold text-center align-top min-w-[140px]">
                            <div className="flex items-center justify-center gap-1 group">
                              <span>{isScreenshotMode ? 'Location' : 'Payment Status'}</span>
                              {!isScreenshotMode && (
                                <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Filter by Payment Status">
                                  <ChevronDown size={14} className={paymentFilter !== 'All' ? 'text-amber-800 font-bold' : 'text-amber-400'} />
                                  <select
                                    value={paymentFilter}
                                    onChange={(e) => setPaymentFilter(e.target.value as any)}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                  >
                                    <option value="All">All Payments</option>
                                    <option value="Full Paid">Paid (Full)</option>
                                    <option value="Partially Paid">Partial</option>
                                    <option value="Pending">Pending</option>
                                  </select>
                                </div>
                              )}
                            </div>
                          </th>
                          {!isScreenshotMode && (
                            <th className="py-3 px-4 font-bold text-center align-top min-w-[140px]">
                              <div className="flex items-center justify-center gap-1 group">
                                <span>Delivery Status</span>
                                <div className="relative inline-flex items-center justify-center w-5 h-5 hover:bg-amber-200 rounded-md cursor-pointer transition-colors" title="Filter by Delivery Status">
                                  <ChevronDown size={14} className={deliveryFilter !== 'All' ? 'text-amber-800 font-bold' : 'text-amber-400'} />
                                  <select
                                    value={deliveryFilter}
                                    onChange={(e) => setDeliveryFilter(e.target.value as any)}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                  >
                                    <option value="All">All Deliveries</option>
                                    <option value="Delivered">Delivered</option>
                                    <option value="In Process">In Process</option>
                                  </select>
                                </div>
                              </div>
                            </th>
                          )}

                          {!isScreenshotMode && (
                            <th className="py-3 px-4 font-bold text-center print:hidden align-top min-w-[110px] sticky-actions-col">
                              <div className="flex items-center justify-center gap-2">
                                <button onClick={jumpToSerial} className="p-1 hover:bg-amber-100 rounded-full text-amber-600 transition-colors shadow-sm bg-white border border-amber-100" title="Jump to Serial No">
                                  <ChevronLeft size={14} strokeWidth={3} />
                                </button>
                                <span>Actions</span>
                              </div>
                            </th>
                          )}
                        </tr>
                        )}
                      </thead>
                      <tbody>
                        {(isScreenshotMode ? screenshotChunkOrders : paginatedOrders).length === 0 ? (
                          isDataLoading && orders.length === 0 ? (
                            Array.from({ length: 6 }).map((_, sIdx) => (
                              <tr key={`skel-row-${sIdx}`} className={`border-b border-white/5 animate-pulse ${sIdx % 2 === 0 ? 'bg-[#0d1527]' : 'bg-[#121c33]'}`}>
                                <td className="py-4 px-4 text-center"><div className="h-4 w-12 bg-white/10 rounded mx-auto" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-28 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-24 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-20 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-16 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-20 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-16 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-16 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-20 bg-white/10 rounded" /></td>
                                <td className="py-4 px-4"><div className="h-4 w-16 bg-white/10 rounded" /></td>
                              </tr>
                            ))
                          ) : (
                            <tr><td colSpan={20} className="p-8 text-center text-amber-400 font-extrabold text-sm tracking-wide bg-[#0d1527]">No records found for the selected filters.</td></tr>
                          )
                        ) : (
                          (isScreenshotMode ? screenshotChunkOrders : paginatedOrders).map((order, idx) => {
                            const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
                            const isSelected = selectedOrders.includes(order.id);
                            const actionRowKey = order.fireId || order.id;

                            if (isScreenshotMode) {
                              const pendingAmt = order.paymentStatus === 'Full Paid'
                                ? 0
                                : order.paymentStatus === 'Partially Paid'
                                  ? Math.max(0, priceData.fullTotalPrice - Number(order.advanceAmount || 0))
                                  : priceData.fullTotalPrice;
                              return (
                                <tr key={order.fireId || order.id} className={`border-b border-white/10 ${idx % 2 === 0 ? 'bg-[#0d1527]' : 'bg-[#121c33]'}`}>
                                  <td className={`py-2.5 pl-5 pr-2 font-extrabold text-xs align-middle w-[220px] min-w-[220px] whitespace-nowrap ${isThaaruOrder(order.orderType) ? 'text-[#38bdf8] order-name-thaaru font-black' : isChocoWrapzOrder(order.orderType) ? 'text-[#f43f5e] order-name-chocowrapz font-black' : 'text-amber-300'}`}>{order.name}</td>
                                  <td className="py-2.5 px-2 font-bold text-white text-xs align-middle w-[120px] min-w-[120px] whitespace-nowrap">{getOrderDisplayDispatchDate(order)}</td>
                                  <td className="py-2.5 px-2 align-middle text-center w-[240px] min-w-[240px] text-xs">{renderChocolateBadges(order.chocolate)}</td>
                                  <td className="py-2.5 px-2 text-center font-bold text-amber-200 text-xs align-middle w-[80px] min-w-[80px]">{order.count}</td>
                                  <td className="py-2.5 px-2 text-center align-middle font-black text-xs screenshot-pending-amount w-[170px] min-w-[170px]">
                                    {pendingAmt > 0 ? <span className="text-rose-400 font-bold text-xs">₹{pendingAmt.toLocaleString()}</span> : <span className="text-emerald-400 font-bold text-xs">₹0</span>}
                                  </td>
                                  <td className="py-2.5 px-2 text-center align-middle font-bold text-slate-100 text-xs w-[150px] min-w-[150px]">
                                    <div className="flex flex-col items-center justify-center">
                                      {renderScreenshotLocation(order)}
                                    </div>
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <tr key={order.fireId || order.id} className={`border-b transition-colors border-amber-50 hover:bg-orange-50/50 print:border-gray-200 ${isSelected ? 'bg-amber-50/80 print:bg-transparent' : ''}`}>
                                {!isScreenshotMode && showCheckboxes && (
                                  <td className="py-2.5 px-4 text-center print:hidden align-middle">
                                    <input type="checkbox" checked={isSelected} onChange={() => { if (selectedOrders.includes(order.id)) setSelectedOrders(selectedOrders.filter(x => x !== order.id)); else setSelectedOrders([...selectedOrders, order.id]); }} className="w-4 h-4 cursor-pointer accent-amber-600 rounded" />
                                  </td>
                                )}
                                {!isScreenshotMode && !hiddenCols.serialNo && (
                                  <td className="py-2.5 px-4 font-extrabold text-amber-900 print:text-black align-middle whitespace-nowrap transition-all duration-300">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 shrink-0 print:hidden" />
                                      <span>{getSerial(order.id)}</span>
                                    </div>
                                  </td>
                                )}
                                {!isScreenshotMode && !hiddenCols.role && (
                                  <td className="py-2.5 px-4 align-middle transition-all duration-300">
                                    <div className="flex items-center justify-start gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const roleNames = orderRoles.map(r => getOrderRoleName(r));
                                          const currentIdx = roleNames.findIndex(n => n.toLowerCase() === String(order.role || '').toLowerCase());
                                          const nextRole = currentIdx !== -1 && roleNames.length > 0
                                            ? roleNames[(currentIdx + 1) % roleNames.length]
                                            : (order.role === 'Others' ? 'Self' : 'Others');
                                          handleRoleUpdate(order.id, order.fireId, nextRole);
                                        }}
                                        className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                          order.role === 'Others' ? 'bg-green-500' : order.role === 'Self' ? 'bg-rose-500' : 'bg-amber-500'
                                        }`}
                                        title={`Click to cycle role (current: ${order.role})`}
                                      >
                                        <span
                                          className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                            order.role === 'Others' ? 'translate-x-3' : 'translate-x-0'
                                          }`}
                                        />
                                      </button>
                                      <span className={`text-[10px] font-black uppercase tracking-wider ${
                                        order.role === 'Others' ? 'text-green-600' : order.role === 'Self' ? 'text-rose-600' : 'text-amber-500'
                                      }`}>
                                        {order.role}
                                      </span>
                                    </div>
                                  </td>
                                )}
                                {!isScreenshotMode && !hiddenCols.orderDate && (
                                  <td className="py-2.5 px-4 font-medium text-[#5d4037] align-middle transition-all duration-300">
                                    {order.orderDate}
                                  </td>
                                )}

                                <td className={`py-2.5 px-4 font-bold align-middle ${isScreenshotMode ? 'text-white font-extrabold text-sm min-w-[200px]' : (isThaaruOrder(order.orderType) || isChocoWrapzOrder(order.orderType)) ? 'font-extrabold print:text-black' : 'text-amber-950 print:text-black'}`}>
                                  <span className={isThaaruOrder(order.orderType) ? 'text-[#38bdf8] order-name-thaaru font-black' : isChocoWrapzOrder(order.orderType) ? 'text-[#f43f5e] order-name-chocowrapz font-black' : ''} title={isThaaruOrder(order.orderType) ? 'Thaaru Order' : isChocoWrapzOrder(order.orderType) ? 'Choco Wrapz Order' : ''}>{order.name}</span>
                                  {!isScreenshotMode && order.address && String(order.address).trim() !== "" && (
                                    <span className="text-[10px] text-slate-400 font-medium block truncate max-w-[200px] mt-0.5" title={order.address}>
                                      📍 {order.address}
                                    </span>
                                  )}
                                </td>

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-4 text-center align-middle">
                                    {(() => {
                                      const rawLoc = String((order as any).location || '').trim();
                                      const addrStr = String((order as any).address || '').trim();
                                      const remStr = String((order as any).remarks || (order as any).comments || '').trim();
                                      const combined = `${rawLoc} ${addrStr} ${remStr}`.trim();
                                      const lower = combined.toLowerCase();

                                      if ((order as any).isChennai === true || rawLoc.toLowerCase() === 'chennai' || lower.includes('chennai') || lower.includes('madras')) {
                                        return <span className="font-extrabold text-emerald-400">Chennai</span>;
                                      }

                                      if (rawLoc.toLowerCase() === 'kerala' || lower.includes('kerala') || lower.includes('kochi') || lower.includes('trivandrum') || lower.includes('ernakulam') || lower.includes('calicut')) {
                                        return <span className="font-extrabold text-purple-400">Kerala</span>;
                                      }

                                      if (rawLoc.toLowerCase() === 'andhra' || lower.includes('andhra') || lower.includes('vijayawada') || lower.includes('visakhapatnam') || lower.includes('vizag') || lower.includes('tirupati') || lower.includes('guntur')) {
                                        return <span className="font-extrabold text-amber-400">Andhra</span>;
                                      }

                                      const knownCities = [
                                        'Madurai', 'Coimbatore', 'Trichy', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 
                                        'Erode', 'Vellore', 'Thanjavur', 'Tuticorin', 'Thoothukudi', 'Nagercoil', 
                                        'Kanyakumari', 'Dindigul', 'Karur', 'Cuddalore', 'Kanchipuram', 'Tiruppur', 
                                        'Hosur', 'Puducherry', 'Pondicherry', 'Karaikal', 'Ramanathapuram', 'Ramnad', 
                                        'Virudhunagar', 'Sivakasi', 'Tenkasi', 'Namakkal', 'Villupuram'
                                      ];

                                      for (const city of knownCities) {
                                        if (lower.includes(city.toLowerCase())) {
                                          return <span className="font-extrabold text-sky-400">{city}</span>;
                                        }
                                      }

                                      if (rawLoc && rawLoc.toLowerCase() !== 'others') {
                                        return <span className="font-extrabold text-slate-200">{rawLoc}</span>;
                                      }

                                      return <span className="text-slate-400 font-bold text-sm">—</span>;
                                    })()}
                                  </td>
                                )}

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-4 font-medium text-amber-800 print:text-gray-800 align-middle">
                                    <div className="flex flex-col items-start gap-1">
                                      <span className="font-extrabold text-white text-sm tracking-wide">{formatPhoneNumber(order.phone)}</span>
                                      {activeTab === 'dashboard1' && (() => {
                                        const phoneKey = normalizePhone(order.phone);
                                        if (!phoneKey || !duplicatePhoneCounts[phoneKey] || duplicatePhoneCounts[phoneKey].count <= 1) return null;

                                        const isIgnored = ignoredDuplicatePhones.includes(phoneKey);
                                        const dupCount = duplicatePhoneCounts[phoneKey].count;

                                        return (
                                          <Popover>
                                            <PopoverTrigger asChild>
                                              <button
                                                type="button"
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black tracking-wide transition-all shadow-md border cursor-pointer ${
                                                  isIgnored
                                                    ? 'bg-slate-800 text-slate-100 border-slate-600 hover:bg-slate-700 hover:text-white'
                                                    : 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300 animate-pulse'
                                                }`}
                                                title={isIgnored ? "Duplicate ignored" : `${dupCount} orders found with this phone number`}
                                              >
                                                <span className={isIgnored ? "text-slate-100 font-black" : "text-slate-950 font-black"}>
                                                  {isIgnored ? '⚪ Ignored' : `⚠️ Duplicate (${dupCount})`}
                                                </span>
                                                <ChevronDown size={11} className={isIgnored ? "text-slate-300" : "text-slate-950"} />
                                              </button>
                                            </PopoverTrigger>
                                            <PopoverContent align="start" className="w-60 p-3 bg-slate-900 text-white border border-white/20 shadow-2xl rounded-xl text-xs z-[150]">
                                              <div className="pb-2 mb-2 border-b border-white/10">
                                                <div className="flex items-center justify-between">
                                                  <span className="font-extrabold text-amber-400 text-xs flex items-center gap-1">
                                                    {isIgnored ? '⚪ Ignored Duplicate' : '⚠️ Duplicate Contact'}
                                                  </span>
                                                  <span className="bg-amber-500/20 text-amber-300 text-[10px] px-1.5 py-0.5 rounded font-black">
                                                    {dupCount} Orders
                                                  </span>
                                                </div>
                                                <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                                                  {formatPhoneNumber(order.phone)}
                                                </p>
                                                <div className="text-[10px] text-slate-400 mt-1 max-h-16 overflow-y-auto custom-scrollbar">
                                                  Orders by: {duplicatePhoneCounts[phoneKey].orders.map(o => o.name).filter(Boolean).join(', ')}
                                                </div>
                                              </div>
                                              <div className="space-y-1">
                                                <button
                                                  type="button"
                                                  onClick={() => handleToggleIgnoreDuplicatePhone(phoneKey)}
                                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer text-white"
                                                >
                                                  <span>{isIgnored ? '✅ Restore Warning' : '🚫 Ignore Duplicate'}</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setD1DuplicateFilter('Duplicates Only');
                                                    setD1DashboardSearch(formatPhoneNumber(order.phone));
                                                  }}
                                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-bold flex items-center gap-2 transition-colors text-amber-300 cursor-pointer"
                                                >
                                                  <Search size={12} />
                                                  <span>View All {dupCount} Orders</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const cleanDigits = phoneKey.replace(/\D/g, '');
                                                    window.open(`https://wa.me/91${cleanDigits}`, '_blank');
                                                  }}
                                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-bold flex items-center gap-2 transition-colors text-emerald-400 cursor-pointer"
                                                >
                                                  <MessageCircle size={12} />
                                                  <span>WhatsApp Customer</span>
                                                </button>
                                              </div>
                                            </PopoverContent>
                                          </Popover>
                                        );
                                      })()}
                                    </div>
                                  </td>
                                )}
                                {!isScreenshotMode && <td className={`py-2.5 px-4 font-medium text-amber-800 print:text-gray-800 align-middle`}>{order.functionDate}</td>}
                                <td className={`py-2.5 px-4 font-bold text-orange-900 print:text-black align-middle`}>{getOrderDisplayDispatchDate(order)}</td>

                                {/* ORDER STATUS removed from Dashboard 2 */}

                                <td className={`py-2.5 px-4 print:text-gray-800 align-middle text-center`}>
                                  {renderChocolateBadges(order.chocolate)}
                                </td>

                                <td className={`py-2.5 px-4 text-center font-bold text-amber-950 print:text-black align-middle`}>
                                  {order.count}
                                </td>

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-3 text-right print:text-black align-middle">
                                    <div className="font-medium text-amber-900">₹{priceData.chocolatePrice.toLocaleString()}</div>
                                  </td>
                                )}

                                {!isScreenshotMode && !hiddenCols.deliveryCharge && (
                                  <td className="py-2.5 px-4 text-right font-medium text-amber-900 align-middle transition-all duration-300">
                                    {order.isDeliveryFree ? <span className="text-green-600 font-black">Free</span> : `₹${priceData.fullDeliveryCharge.toLocaleString()}`}
                                  </td>
                                )}

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-4 text-center align-middle">
                                    <input
                                      type="number"
                                      placeholder="0"
                                      value={order.advanceAmount || ''}
                                      onChange={(e) => handleAdvanceUpdate(order.id, order.fireId, e.target.value)}
                                      className="w-20 p-1.5 border border-emerald-300 rounded text-center text-sm font-bold text-emerald-950 bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </td>
                                )}

                                {!isScreenshotMode && !hiddenCols.discount && (
                                  <td className="py-2.5 px-4 text-center print:hidden align-middle transition-all duration-300">
                                    <input
                                      type="number"
                                      list="discount-suggestions"
                                      placeholder="0"
                                      value={order.discount || ''}
                                      onChange={(e) => handleDiscountUpdate(order.id, order.fireId, e.target.value)}
                                      className="w-20 p-1.5 border border-amber-300 rounded text-center text-sm font-bold text-amber-950 bg-white outline-none focus:ring-2 focus:ring-amber-500"
                                    />
                                  </td>
                                )}


                                {isScreenshotMode ? (
                                  /* 📸 Screenshot: Show PENDING AMOUNT only */
                                  <td className="py-2.5 px-4 text-center align-middle font-bold text-amber-950 text-lg screenshot-pending-amount">
                                    {(() => {
                                      const pendingAmt = order.paymentStatus === 'Full Paid'
                                        ? 0
                                        : order.paymentStatus === 'Partially Paid'
                                          ? Math.max(0, priceData.fullTotalPrice - Number(order.advanceAmount || 0))
                                          : priceData.fullTotalPrice;
                                      return pendingAmt > 0
                                        ? <span className="screenshot-pending-value">₹{pendingAmt.toLocaleString()}</span>
                                        : <span className="screenshot-pending-zero">₹0</span>;
                                    })()}
                                  </td>
                                ) : (
                                  <td className={`py-2.5 px-4 text-right align-middle`}>
                                    <div className="font-bold text-white text-base print:text-black">₹{priceData.fullTotalPrice.toLocaleString()}</div>
                                    {order.paymentStatus === 'Pending' && (
                                      <div className="text-[11px] font-extrabold text-rose-400 leading-tight mt-0.5">Pending: ₹{priceData.fullTotalPrice.toLocaleString()}</div>
                                    )}
                                    {order.paymentStatus === 'Partially Paid' && (
                                      <>
                                        <div className="text-[11px] font-extrabold text-emerald-400 leading-tight mt-0.5">Paid: ₹{Number(order.advanceAmount || 0).toLocaleString()}</div>
                                        <div className="text-[11px] font-extrabold text-amber-400 leading-tight">Pending: ₹{(priceData.fullTotalPrice - Number(order.advanceAmount || 0)).toLocaleString()}</div>
                                      </>
                                    )}
                                  </td>
                                )}

                                <td className="py-2.5 px-4 text-center align-middle">
                                    {isScreenshotMode ? (
                                       /* 📸 Screenshot: Show exact LOCATION specified in the order as plain text */
                                       <div className="flex flex-col items-center">
                                         {(() => {
                                           const rawLoc = String((order as any).location || '').trim();
                                           const addrStr = String((order as any).address || '').trim();
                                           const remStr = String((order as any).remarks || (order as any).comments || '').trim();
                                           const combined = `${rawLoc} ${addrStr} ${remStr}`.trim();
                                           const lower = combined.toLowerCase();

                                           if ((order as any).isChennai === true || lower.includes('chennai') || lower.includes('madras')) {
                                             return <span className="screenshot-location-text screenshot-location-chennai font-bold">Chennai</span>;
                                           }
                                           if (lower.includes('kerala') || lower.includes('kochi') || lower.includes('trivandrum') || lower.includes('ernakulam') || lower.includes('calicut')) {
                                             return <span className="screenshot-location-text screenshot-location-kerala font-bold">Kerala</span>;
                                           }
                                           if (lower.includes('andhra') || lower.includes('vijayawada') || lower.includes('visakhapatnam') || lower.includes('vizag') || lower.includes('tirupati') || lower.includes('guntur')) {
                                             return <span className="screenshot-location-text screenshot-location-andhra font-bold">Andhra</span>;
                                           }

                                           const knownCities = [
                                             'Madurai', 'Coimbatore', 'Trichy', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 
                                             'Erode', 'Vellore', 'Thanjavur', 'Tuticorin', 'Thoothukudi', 'Nagercoil', 
                                             'Kanyakumari', 'Dindigul', 'Karur', 'Cuddalore', 'Kanchipuram', 'Tiruppur', 
                                             'Hosur', 'Puducherry', 'Pondicherry', 'Karaikal', 'Ramanathapuram', 'Ramnad', 
                                             'Virudhunagar', 'Sivakasi', 'Tenkasi', 'Namakkal', 'Villupuram'
                                           ];

                                           for (const city of knownCities) {
                                             if (lower.includes(city.toLowerCase())) {
                                               return <span className="screenshot-location-text screenshot-location-others font-bold">{city}</span>;
                                             }
                                           }

                                           if (rawLoc) {
                                             return <span className="screenshot-location-text screenshot-location-others font-bold">{rawLoc}</span>;
                                           }
                                           if (addrStr) {
                                             const shortAddr = addrStr.length > 15 ? `${addrStr.substring(0, 15)}...` : addrStr;
                                             return <span className="screenshot-location-text screenshot-location-others font-bold">{shortAddr}</span>;
                                           }
                                           return <span className="screenshot-location-text screenshot-location-empty font-bold">—</span>;
                                         })()}
                                       </div>
                                    ) : (
                                    <div className="flex flex-col items-center gap-1">
                                      <div className="print:hidden">
                                        <select
                                          value={order.paymentStatus || "Pending"}
                                          onChange={(e) => handlePaymentStatusUpdate(order.id, order.fireId, e.target.value)}
                                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border-2 outline-none cursor-pointer transition-colors shadow-sm min-w-[125px] ${order.paymentStatus === 'Full Paid'
                                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30 focus:ring-2 focus:ring-emerald-400 payment-badge-full-paid'
                                            : order.paymentStatus === 'Partially Paid'
                                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 focus:ring-2 focus:ring-amber-400 payment-badge-partially-paid'
                                              : 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30 focus:ring-2 focus:ring-rose-400 payment-badge-pending'
                                            }`}
                                        >
                                          <option value="Full Paid" className="font-bold text-emerald-400 bg-[#0d1527]">Full Paid</option>
                                          <option value="Partially Paid" className="font-bold text-amber-400 bg-[#0d1527]">Partially Paid</option>
                                          <option value="Pending" className="font-bold text-rose-400 bg-[#0d1527]">Pending</option>
                                        </select>
                                      </div>
                                      <span className="hidden print:inline text-sm font-bold text-black">{order.paymentStatus || 'Pending'}</span>

                                      {order.paymentStatus === 'Partially Paid' && (
                                        <span className="text-[10px] font-extrabold text-amber-400 whitespace-nowrap mt-0.5">
                                          Pending: ₹{(priceData.fullTotalPrice - Number(order.advanceAmount || 0)).toLocaleString()}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-4 text-center align-middle">
                                    <div className="print:hidden">
                                      <select
                                        value={order.status}
                                        onChange={(e) => handleDeliveryStatusUpdate(order.id, order.fireId, e.target.value)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border outline-none cursor-pointer transition-colors shadow-sm min-w-[115px] ${order.status === 'Delivered'
                                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30 focus:ring-2 focus:ring-emerald-400 status-badge-delivered'
                                          : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 focus:ring-2 focus:ring-amber-400 status-badge-in-process'
                                          }`}
                                      >
                                        <option value="Delivered" className="font-bold text-emerald-400 bg-[#0d1527]">Delivered</option>
                                        <option value="In Process" className="font-bold text-amber-400 bg-[#0d1527]">In Process</option>
                                      </select>
                                    </div>
                                    <span className="hidden print:inline text-sm font-bold text-black">{order.status}</span>
                                  </td>
                                )}

                                {!isScreenshotMode && (
                                  <td className="py-2.5 px-4 print:hidden align-middle text-center relative sticky-actions-col">
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        onClick={() => setOpenActionId(openActionId === actionRowKey ? null : actionRowKey)}
                                        className="p-2 text-amber-400 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                                        title="Actions Menu"
                                      >
                                        <MoreVertical size={20} />
                                      </button>
                                    </div>

                                    {openActionId === actionRowKey && (
                                      <>
                                        <div className="fixed inset-0 z-[90]" onClick={() => setOpenActionId(null)}></div>

                                        <div
                                          style={{
                                            backgroundColor: '#0d1527',
                                            border: '2px solid rgba(245, 158, 11, 0.45)',
                                            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.85)'
                                          }}
                                          className="action-menu-popup absolute right-14 top-2 z-[100] rounded-[1.5rem] p-2.5 flex gap-2 animate-in slide-in-from-right-5 duration-200"
                                        >
                                          <button onClick={() => { setHistoryDetailOrder(order); setOpenActionId(null); }} className="text-sky-400 hover:text-sky-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-sky-500/20 cursor-pointer" title="View Detailed Record"><Eye size={20} /></button>
                                          <button
                                            onClick={() => {
                                              handleDeliveryStatusUpdate(order.id, order.fireId, order.status === 'Delivered' ? 'In Process' : 'Delivered');
                                              setOpenActionId(null);
                                            }}
                                            className={`${order.status === 'Delivered' ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-teal-400 hover:bg-teal-500/20'} hover:scale-125 p-2 rounded-xl transition-all cursor-pointer`}
                                            title={order.status === 'Delivered' ? "Dispatched & Deducted (Click to revert)" : "Dispatch & Deduct Stock"}
                                          >
                                            <CheckCircle2 size={20} />
                                          </button>
                                          <button onClick={() => { handleSendSMS(order); setOpenActionId(null); }} className="text-indigo-400 hover:text-indigo-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-indigo-500/20 cursor-pointer" title="Send SMS Bill"><MessageSquare size={20} /></button>
                                          <button onClick={() => { setShippingOrder(order); setIsShippingOpen(true); setOpenActionId(null); }} className="text-purple-400 hover:text-purple-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-purple-500/20 cursor-pointer" title="Shipping"><Truck size={20} /></button>
                                          <button onClick={() => { handleEditClick(order); setOpenActionId(null); }} className="text-emerald-400 hover:text-emerald-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-emerald-500/20 cursor-pointer" title="Edit Order"><Pencil size={20} /></button>
                                          <button onClick={() => { handleDeleteClick(order.id, order.fireId); setOpenActionId(null); }} className="text-rose-500 hover:text-rose-400 hover:scale-125 p-2 rounded-xl transition-all hover:bg-rose-500/20 cursor-pointer" title="Delete Order"><Trash2 size={20} /></button>
                                          <button onClick={() => { setSelectedOrderForInvoice(order); setIsInvoiceOpen(true); setOpenActionId(null); }} className="text-amber-400 hover:text-amber-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-amber-500/20 cursor-pointer" title="View Receipt"><Receipt size={20} /></button>
                                          <button onClick={() => { handleWhatsAppClick(order); setOpenActionId(null); }} className="text-green-400 hover:text-green-300 hover:scale-125 p-2 rounded-xl transition-all hover:bg-green-500/20 cursor-pointer" title="Share on WhatsApp"><MessageCircle size={20} /></button>
                                        </div>
                                      </>
                                    )}
                                  </td>
                                )}

                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* 🟢 STICKY PAGINATION FOOTER */}
                  <div className={`${isScreenshotMode ? 'hidden' : 'shrink-0 bg-[#0d1527] backdrop-blur-md border-t border-white/10 p-3 sm:p-4 flex flex-col sm:flex-row justify-between items-center gap-3 shadow-2xl'} print:hidden`}>
                    <div className="text-sm font-bold text-slate-300">
                      Showing <span className="font-black text-amber-400">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-black text-amber-400">{Math.min((currentPage - 1) * itemsPerPage + continuousVisibleCount, sortedDashboardOrders.length)}</span> of <span className="font-black text-amber-400">{sortedDashboardOrders.length}</span> orders
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        disabled={currentPage === 1}
                        onClick={() => {
                          setCurrentPage(prev => Math.max(1, prev - 1));
                          setContinuousVisibleCount(itemsPerPage);
                          tableContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`p-2 rounded-xl border transition-all ${currentPage === 1 ? 'bg-[#131c2e]/40 border-white/5 text-slate-600 cursor-not-allowed' : 'bg-[#131c2e] border-white/15 text-amber-400 hover:bg-[#18243b] active:scale-95 shadow-md cursor-pointer'}`}
                      >
                        <ChevronLeft size={20} />
                      </button>

                      {Math.ceil(sortedDashboardOrders.length / itemsPerPage) > 0 && (
                        <div className="flex items-center gap-1 bg-[#131c2e] p-1 rounded-xl border border-white/10">
                          {Array.from({ length: Math.ceil(sortedDashboardOrders.length / itemsPerPage) }).map((_, i) => {
                            const pageNum = i + 1;
                            // Logic to show limited page numbers
                            if (pageNum === 1 || pageNum === Math.ceil(sortedDashboardOrders.length / itemsPerPage) || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)) {
                              return (
                                <button
                                  key={pageNum}
                                  onClick={() => {
                                    setCurrentPage(pageNum);
                                    setContinuousVisibleCount(itemsPerPage);
                                    tableContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className={`w-10 h-10 rounded-lg font-black transition-all cursor-pointer ${currentPage === pageNum ? 'bg-amber-500 text-slate-950 shadow-md scale-105' : 'bg-[#0d1527] text-slate-300 hover:bg-[#18243b]'}`}
                                >
                                  {pageNum}
                                </button>
                              );
                            }
                            if (pageNum === currentPage - 2 || pageNum === currentPage + 2) return <span key={pageNum} className="px-1 text-amber-400 font-black">...</span>;
                            return null;
                          })}
                        </div>
                      )}

                      <button
                        disabled={currentPage >= Math.ceil(sortedDashboardOrders.length / itemsPerPage)}
                        onClick={() => {
                          setCurrentPage(prev => prev + 1);
                          setContinuousVisibleCount(itemsPerPage);
                          tableContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`p-2 rounded-xl border transition-all ${currentPage >= Math.ceil(sortedDashboardOrders.length / itemsPerPage) ? 'bg-[#131c2e]/40 border-white/5 text-slate-600 cursor-not-allowed' : 'bg-[#131c2e] border-white/15 text-amber-400 hover:bg-[#18243b] active:scale-95 shadow-md cursor-pointer'}`}
                      >
                        <ChevronRight size={20} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tracking' && (
            <div className="w-full px-2 print:hidden">
              <div className="bg-[#ebe6df] p-6 rounded-[2rem] shadow-[6px_6px_12px_rgba(0,0,0,0.1),-6px_-6px_12px_rgba(255,255,255,0.8)] border-2 border-white/40 mb-6">
                <div className="flex flex-col md:flex-row gap-4 items-center">
                  <div className="relative w-full md:w-2/5">
                    <Search className="absolute left-4 top-3.5 text-amber-500" size={20} />
                    <input
                      type="text"
                      placeholder="Search Customer..."
                      value={trkSearch}
                      onChange={(e) => setTrkSearch(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 bg-white/70 border-2 border-white rounded-xl text-amber-950 font-bold placeholder-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)] text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap flex-1 gap-3 w-full justify-end">
                    <select value={trkOrderStatusFilter} onChange={(e) => setTrkOrderStatusFilter(e.target.value)} className="flex-1 md:flex-none px-3 py-3 border-2 border-white rounded-xl text-xs font-bold text-amber-950 outline-none focus:ring-2 focus:ring-purple-400 bg-white/70 cursor-pointer shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)] uppercase tracking-wider">
                      <option value="All">All Statuses</option>
                      <option value="image edited (not paid)">I E (Not Paid)</option>
                      <option value="forward to print (paid)">F 2 P (Paid)</option>
                      <option value="order complete">Order Complete</option>
                      <option value="cancelled">Cancelled</option>
                    </select>


                    <select value={trkPaymentFilter} onChange={(e) => setTrkPaymentFilter(e.target.value as any)} className="flex-1 md:flex-none px-3 py-3 border-2 border-white rounded-xl text-sm font-bold text-amber-950 outline-none focus:ring-2 focus:ring-blue-400 bg-white/70 cursor-pointer shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)]">
                      <option value="All">All Payments</option>
                      <option value="Full Paid">Full Paid</option>
                      <option value="Partially Paid">Partially Paid</option>
                      <option value="Pending">Pending</option>
                    </select>

                    <select value={trkDeliveryFilter} onChange={(e) => setTrkDeliveryFilter(e.target.value as any)} className="flex-1 md:flex-none px-3 py-3 border-2 border-white rounded-xl text-sm font-bold text-amber-950 outline-none focus:ring-2 focus:ring-green-400 bg-white/70 cursor-pointer shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)]">
                      <option value="All">All Deliveries</option>
                      <option value="Delivered">Delivered</option>
                      <option value="In Process">In Process</option>
                    </select>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => document.getElementById('tracking-wallpaper-upload')?.click()}
                        className="flex justify-center items-center w-10 h-10 font-bold rounded-lg transition-colors border bg-white text-amber-900 border-amber-200 hover:bg-amber-50 cursor-pointer shadow-sm animate-in fade-in duration-300"
                        title="Set Background Wallpaper"
                      >
                        <ImageIcon size={18} className="text-amber-700" />
                      </button>
                      <input
                        type="file"
                        id="tracking-wallpaper-upload"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleWallpaperUpload(e, 'tracking')}
                      />
                      {trackWallpaper && (
                        <button
                          onClick={() => handleClearWallpaper('tracking')}
                          className="w-10 h-10 flex justify-center items-center text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer bg-white shadow-sm animate-in fade-in duration-300"
                          title="Remove Background"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 pb-10">
                {trackingSearchResults.length === 0 ? (
                  <div
                    className={`text-center py-10 rounded-2xl transition-all duration-300 ${isWallpaperActive
                        ? 'bg-black/45 backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)]'
                        : 'bg-white border border-amber-100 shadow-sm'
                      }`}
                  >
                    <p className={`font-bold tracking-wide ${isWallpaperActive ? 'text-white' : 'text-amber-700'}`}>
                      No tracking records found.
                    </p>
                  </div>
                ) : (
                  trackingSearchResults.map(order => {
                    const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
                    return (

                      <div key={order.fireId || order.id} className="bg-[#ebe6df] rounded-3xl p-6 shadow-[6px_6px_12px_rgba(0,0,0,0.1),-6px_-6px_12px_rgba(255,255,255,0.8)] border-2 border-white/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 hover:-translate-y-1 transition-all duration-300">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 bg-gradient-to-br from-amber-100 to-amber-200 text-amber-700 rounded-full flex items-center justify-center shrink-0 shadow-inner">
                            <Package size={28} />
                          </div>
                          <div>
                            <h3 className="text-lg font-bold text-amber-950">{order.name}</h3>
                            <p className="text-sm font-medium text-amber-700 mb-1">
                              {formatPhoneNumber(order.phone)} • {order.count} Items • <span className="font-bold text-amber-900">₹{priceData.totalPrice}</span>
                            </p>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-medium text-amber-600">Item:</span>
                              {renderChocolateBadges(order.chocolate)}
                            </div>
                            {order.address && String(order.address).trim() !== "" && (
                              <div className="flex items-start gap-1.5 mt-1.5">
                                <span className="text-sm font-medium text-amber-600 mt-0.5">Address:</span>
                                <span className="address-badge text-xs font-bold text-amber-900 bg-amber-50/80 px-2 py-1 rounded border border-amber-200/50 break-words max-w-[200px] md:max-w-[280px]">
                                  {order.address}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="w-full md:w-auto flex-1 max-w-md mx-auto md:mx-0">
                          <div className="relative pt-6 pb-2">
                            <div className="flex items-center justify-between relative z-10">
                              <div className="flex flex-col items-center">
                                <div className="tracker-circle w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs border-4 border-white shadow-sm"><CheckCircle size={12} /></div>
                                <span className="text-xs font-bold text-amber-900 mt-2">Placed</span>
                              </div>
                              <div className={`flex-1 h-1 mx-2 rounded ${order.status === 'Delivered' ? 'bg-amber-500' : 'bg-amber-100'}`}></div>
                              <div className="flex flex-col items-center">
                                <div className={`tracker-circle w-6 h-6 rounded-full flex items-center justify-center text-xs border-4 border-white shadow-sm ${order.status === 'Delivered' ? 'bg-amber-500 text-white' : 'bg-amber-200 text-amber-700'}`}>{order.status === 'Delivered' ? <CheckCircle size={12} /> : <Clock size={12} />}</div>
                                <span className={`text-xs font-bold mt-2 ${order.status === 'Delivered' ? 'text-amber-900' : 'text-amber-600'}`}>Delivery</span>
                              </div>
                            </div>
                            <div className="text-center mt-3 text-sm font-bold text-amber-800">
                              Function: <span className="text-amber-950">{order.functionDate}</span> • Est. Delivery: <span className="text-amber-950">{getOrderDisplayDispatchDate(order)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 w-full md:w-auto text-right md:text-left mt-2 md:mt-0 flex flex-col gap-2">
                          <span className={`px-4 py-2 rounded-full text-sm font-bold border inline-block text-center ${order.status === 'Delivered' ? 'bg-[#e6f7ec] text-[#047857] border-[#9fe2bf] status-badge-delivered' : 'bg-[#fff7ed] text-[#d35400] border-[#fdba74] status-badge-in-process'}`}>
                            {order.status}
                          </span>
                          <span className={`px-4 py-1.5 rounded-full text-xs font-bold border inline-block text-center ${order.paymentStatus === 'Full Paid' ? 'bg-[#e6f7ec] text-[#047857] border-[#9fe2bf] payment-badge-full-paid' :
                            order.paymentStatus === 'Partially Paid' ? 'bg-[#fff7ed] text-[#d35400] border-[#fdba74] payment-badge-partially-paid' :
                              'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5] payment-badge-pending'
                            }`}>
                            {order.paymentStatus || 'Pending'}
                          </span>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="space-y-6 print:hidden">
              <Suspense fallback={<div className="p-12 text-center text-slate-400 font-bold animate-pulse">Loading Attendance Log...</div>}>
                <AttendanceLog
                  isAdminOverride={role === 'Admin'}
                  onWallpaperChange={() => {
                    const activeUser = profile?.username || localStorage.getItem('loggedInName') || "";
                    const userWp = (activeUser && localStorage.getItem(`sabi_wallpaper_attendance_${activeUser}`)) || localStorage.getItem('sabi_wallpaper_attendance') || "";
                    setAttendanceWallpaper(userWp);
                  }}
                />
              </Suspense>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6 print:hidden">
              <div className="bg-[#ebe6df] p-4 rounded-2xl shadow-[6px_6px_12px_rgba(0,0,0,0.1),-6px_-6px_12px_rgba(255,255,255,0.8)] border-2 border-white/40 flex flex-wrap justify-between items-center gap-4">

                <div className="flex items-center gap-4">
                  <h2 className="text-xl font-black text-[#3e2723] flex items-center gap-2">
                    <Calendar className="text-amber-700" /> Report Analytics
                  </h2>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <select
                        value={reportDashboardFilter}
                        onChange={(e) => setReportDashboardFilter(e.target.value)}
                        className="pl-3 pr-8 py-1.5 bg-white border border-[#d7ccc8] rounded-xl text-sm font-bold text-[#5d4037] outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm appearance-none"
                      >
                        <option value="All">All Dashboards</option>
                        <option value="Dashboard 1">Dashboard 1 (Choc)</option>
                        <option value="Dashboard 2">Dashboard 2 (Prod)</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-2.5 text-[#a46c3b] pointer-events-none" />
                    </div>

                    {/* 🟢 INVENTORIES DROPDOWN (Requirement 1.A) */}
                    <div className="relative">
                      <select
                        value={reportInventoryFilter}
                        onChange={(e) => setReportInventoryFilter(e.target.value)}
                        className="pl-3 pr-8 py-1.5 bg-white border border-[#d7ccc8] rounded-xl text-sm font-bold text-[#5d4037] outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm appearance-none"
                        title="Filter Analytics & Reports by Inventory"
                      >
                        <option value="All">All Inventories</option>
                        {reportsAvailableInventories.map(inv => (
                          <option key={inv} value={inv}>{inv}</option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-2.5 text-[#a46c3b] pointer-events-none" />
                    </div>

                    <div className="relative">
                      <select
                        value={reportOrderTypeFilter}
                        onChange={(e) => setReportOrderTypeFilter(e.target.value)}
                        className="pl-3 pr-8 py-1.5 bg-white border border-[#d7ccc8] rounded-xl text-sm font-bold text-[#5d4037] outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm appearance-none"
                        title="Filter Analytics & Reports by Type"
                      >
                        <option value="All">All Types</option>
                        {orderTypes.map((ot, idx) => {
                          const name = getOrderTypeName(ot);
                          const id = getOrderTypeId(ot, idx);
                          return (
                            <option key={id} value={name}>
                              {name}
                            </option>
                          );
                        })}
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-2.5 text-[#a46c3b] pointer-events-none" />
                    </div>

                    {/* 🟢 ROLE DROPDOWN (Self / Others / All) */}
                    <div className="relative">
                      <select
                        value={reportRoleFilter}
                        onChange={(e) => setReportRoleFilter(e.target.value)}
                        className="pl-3 pr-8 py-1.5 bg-white border border-[#d7ccc8] rounded-xl text-sm font-bold text-[#5d4037] outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm appearance-none"
                        title="Filter Analytics & Reports by Role"
                      >
                        <option value="All">All Roles</option>
                        <option value="Self">Self</option>
                        <option value="Others">Others</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-2.5 text-[#a46c3b] pointer-events-none" />
                    </div>

                    <button
                      onClick={() => setActiveTab('admin_panel' as any)}
                      className="p-1.5 bg-white border border-[#d7ccc8] hover:border-amber-500 hover:text-amber-700 rounded-xl text-[#5d4037] shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center h-[34px] w-[34px]"
                      title="Open Admin Cost Analytics"
                    >
                      <Settings size={16} strokeWidth={2.5} />
                    </button>

                    <button
                      onClick={() => {
                        setAnalyticsActiveTab('order_types');
                        setIsAnalyticsModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5 h-[34px]"
                      title="Manage Order Types & Chocolates"
                    >
                      <Eye size={16} strokeWidth={2.5} />
                      <span className="font-black">Order Types & Chocs</span>
                    </button>

                    <button
                      onClick={() => {
                        setAnalyticsActiveTab('users');
                        setIsAnalyticsModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5 h-[34px]"
                      title="Manage Approved Users Default Settings"
                    >
                      <UserCheck size={16} strokeWidth={2.5} />
                      <span className="font-black">User Name</span>
                    </button>

                    <button
                      onClick={() => {
                        setTempReportsPasscode(reportsPasscode);
                        setTempHistoryPasscode(historyPasscode);
                        setIsPasscodeSettingsOpen(true);
                      }}
                      className="p-1.5 bg-white border border-[#d7ccc8] hover:border-amber-500 hover:text-amber-700 rounded-xl text-[#5d4037] shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center h-[34px] w-[34px]"
                      title="Passcode Settings"
                    >
                      <Lock size={16} strokeWidth={2.5} />
                    </button>
                    <button
                      onClick={() => document.getElementById('reports-wallpaper-upload')?.click()}
                      className="p-1.5 bg-white border border-[#d7ccc8] hover:border-amber-500 hover:text-amber-700 rounded-xl text-[#5d4037] shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center h-[34px] w-[34px]"
                      title="Set Background Wallpaper"
                    >
                      <ImageIcon size={16} strokeWidth={2.5} />
                    </button>
                    <input
                      type="file"
                      id="reports-wallpaper-upload"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleWallpaperUpload(e, 'reports')}
                    />
                    {reportsWallpaper && (
                      <button
                        onClick={() => handleClearWallpaper('reports')}
                        className="p-1.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center h-[34px] w-[34px] animate-in fade-in duration-300"
                        title="Remove Background"
                      >
                        <X size={16} strokeWidth={2.5} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-300">
                  {/* Year Dropdown */}
                  <div className="relative">
                    <select
                      value={reportYearFilter}
                      onChange={(e) => handleReportYearMonthChange(e.target.value, reportMonthFilter)}
                      className="pl-3 pr-7 py-2 bg-[#131c2e] hover:bg-[#18243b] border border-white/15 rounded-xl text-xs font-extrabold text-amber-300 outline-none focus:border-amber-400 cursor-pointer shadow-sm appearance-none"
                      title="Select Year for Reports"
                    >
                      <option value="All" className="bg-[#0f172a] text-white">All Years</option>
                      {reportAvailableYears.map(y => (
                        <option key={y} value={y} className="bg-[#0f172a] text-white">{y}</option>
                      ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-2.5 top-2.5 text-amber-400 pointer-events-none" />
                  </div>

                  {/* Month Dropdown */}
                  <div className="relative">
                    <select
                      value={reportMonthFilter}
                      onChange={(e) => handleReportYearMonthChange(reportYearFilter, e.target.value)}
                      className="pl-3 pr-7 py-2 bg-[#131c2e] hover:bg-[#18243b] border border-white/15 rounded-xl text-xs font-extrabold text-cyan-300 outline-none focus:border-cyan-400 cursor-pointer shadow-sm appearance-none"
                      title="Select Month for Reports"
                    >
                      <option value="All" className="bg-[#0f172a] text-white">All Months</option>
                      {PARETO_MONTHS_LIST.map(m => (
                        <option key={m.value} value={m.value} className="bg-[#0f172a] text-white">
                          {m.value} - {m.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-2.5 top-2.5 text-cyan-400 pointer-events-none" />
                  </div>

                  {/* From Date Popover */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="flex items-center gap-2 bg-[#131c2e] hover:bg-[#18243b] px-3.5 py-2 rounded-xl border border-white/15 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                        <Calendar size={14} className="text-amber-400 shrink-0" />
                        <span className="text-slate-400">From:</span>
                        <span className="text-amber-300 font-mono font-black">
                          {reportDateRange.start ? format(new Date(reportDateRange.start), "dd MMM yyyy") : "Select Date"}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={reportDateRange.start ? new Date(reportDateRange.start) : undefined}
                        onSelect={(date) => {
                          if (date) {
                            setReportDateRange({ ...reportDateRange, start: format(date, "yyyy-MM-dd") });
                          }
                        }}
                        className="rounded-xl border-none"
                      />
                    </PopoverContent>
                  </Popover>

                  {/* To Date Popover */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="flex items-center gap-2 bg-[#131c2e] hover:bg-[#18243b] px-3.5 py-2 rounded-xl border border-white/15 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                        <Calendar size={14} className="text-amber-400 shrink-0" />
                        <span className="text-slate-400">To:</span>
                        <span className="text-amber-300 font-mono font-black">
                          {reportDateRange.end ? format(new Date(reportDateRange.end), "dd MMM yyyy") : "Select Date"}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={reportDateRange.end ? new Date(reportDateRange.end) : undefined}
                        onSelect={(date) => {
                          if (date) {
                            setReportDateRange({ ...reportDateRange, end: format(date, "yyyy-MM-dd") });
                          }
                        }}
                        className="rounded-xl border-none"
                      />
                    </PopoverContent>
                  </Popover>

                  {(reportDateRange.start || reportDateRange.end || reportYearFilter !== "All" || reportMonthFilter !== "All") && (
                    <button
                      onClick={() => {
                        setReportDateRange({ start: "", end: "" });
                        setReportYearFilter("All");
                        setReportMonthFilter("All");
                      }}
                      className="text-red-400 hover:text-red-300 font-extrabold text-xs cursor-pointer bg-red-950/40 hover:bg-red-900/60 px-3 py-2 rounded-xl border border-red-500/30 transition-colors"
                    >
                      Clear
                    </button>
                  )}

                  <button onClick={() => setIsReportPreviewOpen(true)} className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black px-4 py-2 rounded-xl font-black text-xs shadow-md transition-transform hover:scale-105 cursor-pointer">
                    <Eye size={16} /> Preview Report
                  </button>
                  <button onClick={() => setIsProfitModalOpen(true)} className="flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white px-4 py-2 rounded-xl font-black text-xs shadow-md transition-transform hover:scale-105 cursor-pointer">
                    Profit Table
                  </button>
                  <button
                    onClick={() => {
                      setParetoAuthPassword("");
                      setParetoAuthError("");
                      setIsParetoAuthModalOpen(true);
                    }}
                    className="flex items-center gap-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white px-4 py-2 rounded-xl font-black text-xs shadow-md transition-transform hover:scale-105 cursor-pointer"
                    title="Open Pareto Analysis for Selected Inventory"
                  >
                    <TrendingUp size={16} /> Pareto Analysis
                  </button>
                </div>

              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                <div className="lg:col-span-2 space-y-6">

                  <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-amber-500/35">
                    <div className="flex justify-between items-center mb-6">
                      <h2 className="text-xl font-black text-amber-400 flex items-center gap-2 uppercase tracking-wide">
                        <TrendingUp className="text-amber-400" /> Top Selling {reportDashboardFilter === 'Dashboard 2' ? 'Products' : 'Chocolates'}
                      </h2>
                    </div>
                    <div className="space-y-3 max-h-[320px] overflow-y-auto pr-2 custom-scrollbar">
                      {reportData.topChocs.length === 0 ? (
                        <p className="text-amber-400 font-extrabold text-sm">No sales data in this date range.</p>
                      ) : (
                        reportData.topChocs.map(([name, count], index) => (
                          <div key={index} style={{ backgroundColor: '#131c2e' }} className="flex items-center justify-between p-3.5 bg-[#131c2e] hover:bg-[#18243b] rounded-2xl border border-white/10 shadow-md transition-all">
                            <div className="flex items-center gap-3.5">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-black font-black flex items-center justify-center text-xs shadow-md">
                                #{index + 1}
                              </div>
                              <span className="font-extrabold text-white text-base break-words max-w-[320px]" title={name}>{name}</span>
                            </div>
                            <span className="font-black text-amber-300 bg-amber-500/15 px-3.5 py-1.5 rounded-xl border border-amber-500/30 text-xs shadow-sm">
                              {count} Items Sold
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-white/10">
                    <h2 className="text-xl font-black text-white mb-6 flex items-center gap-2 uppercase tracking-wide">
                      <Package className="text-blue-400" /> Sales Visual Chart
                    </h2>
                    <div className="h-72 w-full">
                      {reportData.chartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={reportData.chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                            <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                            <YAxis tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: '#090e1a', borderRadius: '12px', borderColor: 'rgba(255,255,255,0.15)', color: '#ffffff', fontWeight: 'bold' }} />
                            <Bar
                              dataKey="count"
                              radius={[8, 8, 0, 0]}
                              isAnimationActive={true}
                              animationBegin={0}
                              animationDuration={1500}
                              animationEasing="ease-out"
                            >
                              {reportData.chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-gray-400 font-bold">No Data for Graph</div>
                      )}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-white/10 flex-1 flex flex-col relative overflow-hidden mt-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                      <h2 className="text-xl font-black text-white flex items-center gap-2 uppercase tracking-wide">
                        <TrendingUp className="text-emerald-400" /> Month Wise Report
                      </h2>

                      <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-300">
                        {/* From Month Popover Calendar */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="flex items-center gap-2 bg-[#131c2e] hover:bg-[#18243b] px-3.5 py-2 rounded-xl border border-white/15 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                              <Calendar size={14} className="text-amber-400 shrink-0" />
                              <span className="text-slate-400">From:</span>
                              <span className="text-amber-300 font-mono font-black">
                                {reportFromMonth ? format(new Date(reportFromMonth + "-02"), "MMM yyyy") : "Select Month"}
                              </span>
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="end">
                            <CalendarComponent
                              mode="single"
                              selected={reportFromMonth ? new Date(reportFromMonth + "-02") : undefined}
                              onSelect={(date) => {
                                if (date) {
                                  setReportFromMonth(format(date, "yyyy-MM"));
                                }
                              }}
                              className="rounded-xl border-none"
                            />
                          </PopoverContent>
                        </Popover>

                        {/* To Month Popover Calendar */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="flex items-center gap-2 bg-[#131c2e] hover:bg-[#18243b] px-3.5 py-2 rounded-xl border border-white/15 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                              <Calendar size={14} className="text-amber-400 shrink-0" />
                              <span className="text-slate-400">To:</span>
                              <span className="text-amber-300 font-mono font-black">
                                {reportToMonth ? format(new Date(reportToMonth + "-02"), "MMM yyyy") : "Select Month"}
                              </span>
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="end">
                            <CalendarComponent
                              mode="single"
                              selected={reportToMonth ? new Date(reportToMonth + "-02") : undefined}
                              onSelect={(date) => {
                                if (date) {
                                  setReportToMonth(format(date, "yyyy-MM"));
                                }
                              }}
                              className="rounded-xl border-none"
                            />
                          </PopoverContent>
                        </Popover>

                        {(reportFromMonth || reportToMonth) && (
                          <button
                            onClick={() => { setReportFromMonth(""); setReportToMonth(""); }}
                            className="text-red-400 hover:text-red-300 font-extrabold text-xs ml-1 cursor-pointer bg-red-950/40 hover:bg-red-900/60 px-3 py-2 rounded-xl border border-red-500/30 transition-colors"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="h-80 w-full">
                      {monthWiseReportData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={monthWiseReportData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                            <XAxis dataKey="monthName" tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                            <YAxis tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                            <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.08)' }} contentStyle={{ backgroundColor: '#090e1a', borderRadius: '12px', borderColor: 'rgba(255, 255, 255, 0.15)', color: '#ffffff', fontWeight: 'bold' }} />
                            <Legend wrapperStyle={{ paddingTop: '10px', fontWeight: 'bold', color: '#ffffff' }} />
                            <Bar dataKey="totalRevenue" name="Total Revenue" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="netProfit" name="Net Profit" fill="#10b981" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="totalCost" name="Total Cost" fill="#ef4444" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-400 font-extrabold text-sm">No Monthly Data Available for Selected Range</div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="h-full flex flex-col">
                  <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-white/10 flex-1 flex flex-col relative overflow-hidden">

                    <div className="flex items-center gap-4 mb-6 shrink-0 border-b border-white/10 pb-4 relative z-10">
                      <button
                        onClick={() => setIsAdminAuthModalOpen(true)}
                        className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#131c2e] border border-amber-500/30 text-amber-400 hover:scale-105 cursor-pointer shadow-md shrink-0 transition-transform"
                        title="Click to Login as Admin"
                      >
                        <User size={22} strokeWidth={2.5} />
                      </button>
                      <div>
                        <h2 className="text-xl font-black text-amber-400 leading-tight uppercase tracking-wide">Summary Stats Overview</h2>
                        <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest bg-amber-500/15 px-3 py-0.5 rounded-full border border-amber-500/30 inline-block mt-1">
                          PUBLIC VIEW
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col transition-all duration-500">
                      <ul className="space-y-4 shrink-0">
                        <li className="flex justify-between items-center pb-3 border-b border-white/10">
                          <span className="text-slate-300 font-extrabold text-sm">Total Orders</span>
                          <span className="font-black text-white text-2xl font-mono">{reportData.filteredOrders.length}</span>
                        </li>
                        <li className="flex justify-between items-center pb-3 border-b border-white/10">
                          <span className="text-slate-300 font-extrabold text-sm">Total Items Sold</span>
                          <span className="font-black text-white text-2xl font-mono">{reportData.totalItems}</span>
                        </li>
                        <li className="flex justify-between items-center pb-3 border-b border-white/10">
                          <span className="text-slate-300 font-extrabold text-sm">Total Delivery Charge</span>
                          <span className="font-black text-white text-2xl font-mono">₹{reportData.totalDeliveryCharge.toLocaleString()}</span>
                        </li>
                        <li className="flex justify-between items-center pb-3 border-b border-white/10">
                          <span className="text-slate-300 font-extrabold text-sm">Total Revenue</span>
                          <span className="font-black text-amber-400 text-2xl font-mono drop-shadow-[0_0_10px_rgba(245,158,11,0.5)]">₹{reportData.totalRev.toLocaleString()}</span>
                        </li>
                      </ul>

                      <div className="mt-6 flex-1 min-h-[220px] w-full relative flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={[
                                { name: 'Delivered', value: reportData.filteredOrders.filter(o => o.status === 'Delivered').length },
                                { name: 'In Process', value: reportData.filteredOrders.filter(o => o.status === 'In Process').length }
                              ]}
                              innerRadius="60%"
                              outerRadius="80%"
                              paddingAngle={5}
                              dataKey="value"
                              isAnimationActive={true}
                              animationBegin={200}
                              animationDuration={1500}
                              animationEasing="ease-out"
                            >
                              <Cell fill="#10b981" />
                              <Cell fill="#f59e0b" />
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: '#090e1a', borderRadius: '12px', borderColor: 'rgba(255,255,255,0.15)', color: '#ffffff', fontWeight: 'bold' }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
                          <span className="text-3xl font-black text-white">{reportData.filteredOrders.length}</span>
                          <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider">Total</span>
                        </div>
                      </div>

                      <div className="flex justify-center gap-5 mt-3 shrink-0">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-300"><div className="w-3 h-3 rounded-full bg-emerald-500"></div> Delivered</div>
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-300"><div className="w-3 h-3 rounded-full bg-amber-500"></div> Processing</div>
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 🟢 ADMIN DASHBOARD VIEW (Cost Calculation Concept) */}
          {((activeTab as any) === 'admin_panel' || (activeTab as any) === 'inventories_admin_panel') && (
            <div className="max-w-7xl mx-auto h-full animate-in fade-in duration-500 flex flex-col gap-6 w-full">

              {/* 🟢 MODIFIED HEADER: ADDED BOOK DROPDOWN AND SMALLER CLOSE BUTTON */}
              <div style={{ backgroundColor: '#0d1527', color: '#ffffff', borderColor: 'rgba(245, 158, 11, 0.35)' }} className="flex flex-col md:flex-row justify-between items-start md:items-center bg-[#0d1527] p-5 rounded-2xl shadow-xl border border-amber-500/35 shrink-0 z-40 relative gap-4">
                <div>
                  <h2 className="text-xl font-black text-amber-400 flex items-center gap-2.5 uppercase tracking-wide">
                    <TrendingUp className="text-amber-400" /> {currentAdminReportDash === 'None' ? 'Detailed Cost Analytics' : `Admin Analytics (${currentAdminReportDash})`}
                  </h2>
                  <p className="text-xs font-bold text-slate-300 mt-1">
                    {isInvAdmin
                      ? 'Sticker (Dynamic) | Labour (₹1) | Live stock balance mapped data.'
                      : 'Sticker (Dynamic) | Labour (₹1) | Order wise mapped data.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {!isInvAdmin && (
                    <div style={{ backgroundColor: '#131c2e' }} className="flex flex-wrap items-center gap-2 bg-[#131c2e] p-2 rounded-xl border border-amber-500/30 text-xs font-bold text-slate-300 shadow-md">
                      <select
                        value={currentAdminDateType}
                        onChange={(e) => handleSetAdminDateType(e.target.value)}
                        style={{ backgroundColor: '#162035', color: '#fbbf24' }}
                        className="font-extrabold text-amber-400 bg-[#162035] outline-none cursor-pointer text-xs px-2.5 py-1.5 rounded-lg border border-white/10"
                      >
                        <option value="Dispatch Date">Dispatch Date</option>
                        <option value="Order Date">Order Date</option>
                        <option value="Function Date">Function Date</option>
                      </select>

                      {/* From Admin Date Popover */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <button className="flex items-center gap-1.5 bg-[#162035] hover:bg-[#1f2b45] px-3 py-1.5 rounded-lg border border-white/10 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                            <Calendar size={13} className="text-amber-400 shrink-0" />
                            <span className="text-slate-400">From:</span>
                            <span className="text-amber-300 font-mono font-black">
                              {currentAdminDateRange.from ? format(new Date(currentAdminDateRange.from), "dd MMM yyyy") : "Select Date"}
                            </span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={currentAdminDateRange.from ? new Date(currentAdminDateRange.from) : undefined}
                            onSelect={(date) => {
                              if (date) {
                                handleSetAdminDateRange({ ...currentAdminDateRange, from: format(date, "yyyy-MM-dd") });
                              }
                            }}
                            className="rounded-xl border-none"
                          />
                        </PopoverContent>
                      </Popover>

                      {/* To Admin Date Popover */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <button className="flex items-center gap-1.5 bg-[#162035] hover:bg-[#1f2b45] px-3 py-1.5 rounded-lg border border-white/10 text-xs text-white font-extrabold shadow-sm transition-all cursor-pointer">
                            <Calendar size={13} className="text-amber-400 shrink-0" />
                            <span className="text-slate-400">To:</span>
                            <span className="text-amber-300 font-mono font-black">
                              {currentAdminDateRange.to ? format(new Date(currentAdminDateRange.to), "dd MMM yyyy") : "Select Date"}
                            </span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="sabi-calendar-popover p-3 border border-white/20 bg-[#0c1427] text-white shadow-2xl rounded-2xl w-auto" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={currentAdminDateRange.to ? new Date(currentAdminDateRange.to) : undefined}
                            onSelect={(date) => {
                              if (date) {
                                handleSetAdminDateRange({ ...currentAdminDateRange, to: format(date, "yyyy-MM-dd") });
                              }
                            }}
                            className="rounded-xl border-none"
                          />
                        </PopoverContent>
                      </Popover>

                      {(currentAdminDateRange.from || currentAdminDateRange.to) && (
                        <button onClick={() => handleSetAdminDateRange({ from: "", to: "" })} className="text-red-400 hover:bg-red-950/60 p-1 rounded-full transition-colors ml-1 cursor-pointer">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  )}

                  {/* 🟢 NEW BOOK DROPDOWN TO TOGGLE ADMIN REPORTS */}
                  {!isInvAdmin && (
                    <div className="relative">
                      <button
                        onClick={() => handleSetAdminReportMenuOpen(!currentAdminReportMenuOpen)}
                        style={{ backgroundColor: '#131c2e' }}
                        className="px-3.5 py-2 rounded-xl text-xs font-black border border-amber-500/30 text-amber-300 hover:bg-[#18243b] bg-[#131c2e] shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Book size={15} /> {currentAdminReportDash === 'None' ? 'Table View' : currentAdminReportDash} <ChevronDown size={14} />
                      </button>
                      {currentAdminReportMenuOpen && (
                        <div style={{ backgroundColor: '#0d1527' }} className="absolute right-0 mt-2 w-44 bg-[#0d1527] border border-amber-500/30 rounded-xl shadow-2xl z-50 overflow-hidden">
                          <button onClick={() => { handleSetAdminReportDash('None'); handleSetAdminReportMenuOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-amber-500/20 text-xs font-extrabold text-amber-300 border-b border-white/10 transition-colors">Table View</button>
                          <button onClick={() => { handleSetAdminReportDash('Dashboard 1'); handleSetAdminReportMenuOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-amber-500/20 text-xs font-extrabold text-white border-b border-white/10 transition-colors">Dashboard 1</button>
                          <button onClick={() => { handleSetAdminReportDash('Dashboard 2'); handleSetAdminReportMenuOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-amber-500/20 text-xs font-extrabold text-white border-b border-white/10 transition-colors">Dashboard 2</button>
                          <button onClick={() => { handleSetAdminReportDash('All'); handleSetAdminReportMenuOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-amber-500/20 text-xs font-extrabold text-amber-400 transition-colors">All Dashboards</button>
                        </div>
                      )}
                    </div>
                  )}

                  {!isInvAdmin && (
                    <button
                      onClick={() => setShowApprovalPanel(true)}
                      style={{ backgroundColor: '#131c2e' }}
                      className="px-3.5 py-2 rounded-xl text-xs font-black border border-amber-500/30 text-amber-400 hover:bg-[#18243b] bg-[#131c2e] shadow-sm transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock size={15} /> Approvals ({employees.filter(e => e.status === 'Pending').length})
                    </button>
                  )}

                  <button
                    onClick={() => setActiveTab((activeTab as any) === 'inventories_admin_panel' ? 'inventories' : 'reports')}
                    className="px-3.5 py-2 rounded-xl text-xs font-black border border-red-500/40 text-red-300 hover:bg-red-950/80 hover:text-red-200 bg-red-950/50 shadow-sm transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5 cursor-pointer"
                  >
                    <X size={15} /> Close Admin
                  </button>
                </div>
              </div>

              {/* 🟢 CONDITIONAL RENDER: TABLE VS REPORT VIEW */}
              {currentAdminReportDash === 'None' ? (
                <div style={{ backgroundColor: '#0d1527' }} className="bg-[#0d1527] rounded-3xl shadow-2xl border border-white/10 overflow-hidden flex-1 flex flex-col">
                  <div className="overflow-auto flex-1 px-4 py-0 custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[1100px]">
                      <thead style={{ backgroundColor: '#162035' }} className="sticky top-0 bg-[#162035] z-30 shadow-md border-b-2 border-amber-500/30">
                        <tr className="text-xs uppercase tracking-wider text-amber-400">
                          {!isInvAdmin && <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 shadow-sm">Serial No</th>}
                          {!isInvAdmin && <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 shadow-sm">Dispatch Date</th>}
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black shadow-sm">Chocolate Name</th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right border-l border-white/10 shadow-sm">Purch. Cost <br /><span className="text-[9px] font-extrabold text-slate-300">(Per Item)</span></th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-center border-l border-white/10 shadow-sm">Count</th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right border-l border-white/10 shadow-sm">Sticker Cost <br /><span className="text-[9px] font-extrabold text-slate-300">(Count × Sticker)</span></th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right border-l border-white/10 shadow-sm">Labour Cost <br /><span className="text-[9px] font-extrabold text-slate-300">(Count × 1)</span></th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right border-l border-white/10 shadow-sm">Total Purchase <br /><span className="text-[9px] font-extrabold text-slate-300">(Cost × Count)</span></th>
                          <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right border-l border-white/10 shadow-sm">Final Cost <br /><span className="text-[9px] font-extrabold text-slate-300">(Sticker+Lab+Purch)</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {costAnalyticsData.rows.length === 0 ? (
                          <tr><td colSpan={isInvAdmin ? 7 : 9} className="p-8 text-center text-amber-400 font-extrabold">No records found for the selected date range.</td></tr>
                        ) : (
                          costAnalyticsData.rows.map((row, idx) => (
                            <tr key={idx} className={`border-b border-white/5 text-sm transition-colors relative z-0 ${idx % 2 === 0 ? 'bg-[#0f172a]' : 'bg-[#131c2e]'} hover:bg-[#18243b]`}>
                              {!isInvAdmin && <td className="p-3.5 font-extrabold text-slate-300 border-r border-white/5">{row.serialNo}</td>}
                              {!isInvAdmin && <td className="p-3.5 font-extrabold text-amber-300 border-r border-white/5 whitespace-nowrap">{row.deliveryDate}</td>}
                              <td className="p-3.5 font-extrabold text-white border-r border-white/5 max-w-[200px] truncate" title={row.chocolateName}>{row.chocolateName}</td>
                              <td className="p-3.5 text-right font-mono font-bold text-amber-200 border-r border-white/5">₹{row.purchasePricePerItem.toFixed(2)}</td>
                              <td className="p-3.5 text-center font-black text-amber-300 border-r border-white/5">{row.count.toLocaleString()}</td>
                              <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/5">₹{row.stickerCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                              <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/5">₹{row.labourCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                              <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/5">₹{row.totalPurchase.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                              <td className="p-3.5 text-right font-mono font-black text-amber-300">₹{row.finalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {costAnalyticsData.rows.length > 0 && (
                        <tfoot style={{ backgroundColor: '#090e1a' }} className="sticky bottom-0 bg-[#090e1a] text-white z-30 shadow-[0_-5px_15px_rgba(0,0,0,0.5)] border-t-2 border-amber-500/40">
                          <tr className="text-sm">
                            {!isInvAdmin && <td className="p-3.5 border-r border-white/10"></td>}
                            {!isInvAdmin && <td className="p-3.5 border-r border-white/10"></td>}
                            <td className="p-3.5 border-r border-white/10"></td>
                            <td className="p-3.5 text-right font-black uppercase tracking-widest text-amber-400 border-r border-white/10">Grand Total:</td>
                            <td className="p-3.5 text-center font-black text-amber-300 border-r border-white/10">{costAnalyticsData.grandTotals.count.toLocaleString()}</td>
                            <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/10">₹{costAnalyticsData.grandTotals.stickerCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/10">₹{costAnalyticsData.grandTotals.labourCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="p-3.5 text-right font-mono font-extrabold text-slate-100 border-r border-white/10">₹{costAnalyticsData.grandTotals.totalPurchase.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="p-3.5 text-right font-mono font-black text-amber-400 text-lg drop-shadow-[0_0_10px_rgba(245,158,11,0.5)]">₹{costAnalyticsData.grandTotals.finalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              ) : adminReportData ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch flex-1 overflow-auto custom-scrollbar pr-2 pb-6">
                  <div className="lg:col-span-2 space-y-6">
                    <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-amber-500/35">
                      <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-black text-amber-400 flex items-center gap-2 uppercase tracking-wide">
                          <TrendingUp className="text-amber-400" /> Top Selling {currentAdminReportDash === 'Dashboard 2' ? 'Products' : 'Chocolates'}
                        </h2>
                      </div>
                      <div className="space-y-3 max-h-[320px] overflow-y-auto pr-2 custom-scrollbar">
                        {adminReportData.topChocs.length === 0 ? (
                          <p className="text-amber-400 font-extrabold text-sm">No sales data in this date range.</p>
                        ) : (
                          adminReportData.topChocs.map(([name, count], index) => (
                            <div key={index} style={{ backgroundColor: '#131c2e' }} className="flex items-center justify-between p-3.5 bg-[#131c2e] hover:bg-[#18243b] rounded-2xl border border-white/10 shadow-md transition-all">
                              <div className="flex items-center gap-3.5">
                                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-black font-black flex items-center justify-center text-xs shadow-md">
                                  #{index + 1}
                                </div>
                                <span className="font-extrabold text-white text-base break-words max-w-[320px]" title={name}>{name}</span>
                              </div>
                              <span className="font-black text-amber-300 bg-amber-500/15 px-3.5 py-1.5 rounded-xl border border-amber-500/30 text-xs shadow-sm">
                                {count} Items Sold
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-white/10">
                      <h2 className="text-xl font-black text-white mb-6 flex items-center gap-2 uppercase tracking-wide">
                        <Package className="text-blue-400" /> Sales Visual Chart
                      </h2>
                      <div className="h-72 w-full">
                        {adminReportData.chartData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={adminReportData.chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                              <YAxis tick={{ fontSize: 12, fill: '#94a3b8', fontWeight: 'bold' }} />
                              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: '#090e1a', borderRadius: '12px', borderColor: 'rgba(255,255,255,0.15)', color: '#ffffff', fontWeight: 'bold' }} />
                              <Bar
                                dataKey="count"
                                radius={[8, 8, 0, 0]}
                                isAnimationActive={true}
                                animationBegin={0}
                                animationDuration={1500}
                                animationEasing="ease-out"
                              >
                                {adminReportData.chartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="flex h-full items-center justify-center text-gray-400 font-bold">No Data for Graph</div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="h-full flex flex-col">
                    <div style={{ backgroundColor: '#0d1527', color: '#ffffff' }} className="bg-[#0d1527] p-6 rounded-3xl shadow-2xl border border-white/10 flex-1 flex flex-col relative overflow-hidden">

                      <div className="flex items-center gap-4 mb-6 shrink-0 border-b border-white/10 pb-4 relative z-10">
                        <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#131c2e] border border-amber-500/30 text-amber-400 shadow-md shrink-0">
                          <User size={22} strokeWidth={2.5} />
                        </div>
                        <div>
                          <h2 className="text-xl font-black text-amber-400 leading-tight uppercase tracking-wide">Summary Stats Overview</h2>
                          <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest bg-amber-500/15 px-3 py-0.5 rounded-full border border-amber-500/30 inline-block mt-1">
                            ADMIN VIEW
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col transition-all duration-500">
                        <ul className="space-y-4 shrink-0">
                          <li className="flex justify-between items-center pb-3 border-b border-white/10">
                            <span className="text-slate-300 font-extrabold text-sm">Total Orders</span>
                            <span className="font-black text-white text-2xl font-mono">{adminReportData.filteredOrders.length}</span>
                          </li>
                          <li className="flex justify-between items-center pb-3 border-b border-white/10">
                            <span className="text-slate-300 font-extrabold text-sm">Total Items Sold</span>
                            <span className="font-black text-white text-2xl font-mono">{adminReportData.totalItems}</span>
                          </li>
                          <li className="flex justify-between items-center pb-3 border-b border-white/10">
                            <span className="text-slate-300 font-extrabold text-sm">Total Delivery Charge</span>
                            <span className="font-black text-white text-2xl font-mono">₹{adminReportData.totalDeliveryCharge.toLocaleString()}</span>
                          </li>
                          <li className="flex justify-between items-center pb-3 border-b border-white/10">
                            <span className="text-slate-300 font-extrabold text-sm">Total Revenue</span>
                            <span className="font-black text-amber-400 text-2xl font-mono drop-shadow-[0_0_10px_rgba(245,158,11,0.5)]">₹{adminReportData.totalRev.toLocaleString()}</span>
                          </li>
                        </ul>

                        <div className="mt-6 flex-1 min-h-[220px] w-full relative flex items-center justify-center">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={[
                                  { name: 'Delivered', value: adminReportData.filteredOrders.filter(o => o.status === 'Delivered').length },
                                  { name: 'In Process', value: adminReportData.filteredOrders.filter(o => o.status === 'In Process').length }
                                ]}
                                innerRadius="60%"
                                outerRadius="80%"
                                paddingAngle={5}
                                dataKey="value"
                                isAnimationActive={true}
                                animationBegin={200}
                                animationDuration={1500}
                                animationEasing="ease-out"
                              >
                                <Cell fill="#10b981" />
                                <Cell fill="#f59e0b" />
                              </Pie>
                              <Tooltip contentStyle={{ backgroundColor: '#090e1a', borderRadius: '12px', borderColor: 'rgba(255,255,255,0.15)', color: '#ffffff', fontWeight: 'bold' }} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
                            <span className="text-3xl font-black text-white">{adminReportData.filteredOrders.length}</span>
                            <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider">Total</span>
                          </div>
                        </div>

                        <div className="flex justify-center gap-5 mt-3 shrink-0">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-300"><div className="w-3 h-3 rounded-full bg-emerald-500"></div> Delivered</div>
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-300"><div className="w-3 h-3 rounded-full bg-amber-500"></div> Processing</div>
                        </div>
                      </div>

                    </div>
                  </div>
                </div>
              ) : null}

            </div>
          )}

        </div>
      </main>

      {/* 🟢 REUSABLE PRODUCT LISTING MODAL (Requirement 10, 11, 12, 13, 14, 15, 16, 22, 23) */}
      {(isProductListingModalOpen || isAddProductModalOpen) && (
        <Suspense fallback={null}>
          <ProductListingModal
            isOpen={isProductListingModalOpen || isAddProductModalOpen}
            onClose={() => {
              setIsProductListingModalOpen(false);
              setIsAddProductModalOpen(false);
              setSelectedEditingProduct(null);
            }}
            editingProduct={selectedEditingProduct}
            categories={productCategories}
            onAddCategory={handleAddCategory}
            allSingleProducts={allSingleProducts}
            productSoldCountMap={productSoldCountMap}
            onSave={handleSaveListingModal}
            isSaving={isSavingProduct}
          />
        </Suspense>
      )}

      {/* 🟢 CATEGORY MANAGEMENT MODAL (Requirement 6, 7, 8) */}
      {isCategoryManagementOpen && (
        <Suspense fallback={null}>
          <CategoryManagementModal
            isOpen={isCategoryManagementOpen}
            onClose={() => setIsCategoryManagementOpen(false)}
            categories={productCategories}
            products={customProducts}
            onAddCategory={handleAddCategory}
            onEditCategory={handleEditCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        </Suspense>
      )}

      {/* 🟢 QUICK ADD CATEGORY MODAL */}
      {isQuickAddCategoryOpen && (
        <Suspense fallback={null}>
          <AddCategoryModal
            isOpen={isQuickAddCategoryOpen}
            onClose={() => setIsQuickAddCategoryOpen(false)}
            onSave={handleAddCategory}
            existingCategories={productCategories.map(c => c.name)}
          />
        </Suspense>
      )}

      {/* 🟢 PRODUCT VIEW DETAILS & GALLERY MODAL (Requirement 17: Copy Description, Copy Image, Copy All) */}
      {Boolean(productViewModalProduct) && (
        <Suspense fallback={null}>
          <ProductViewModal
            isOpen={Boolean(productViewModalProduct)}
            onClose={() => setProductViewModalProduct(null)}
            product={productViewModalProduct}
            soldCount={productViewModalProduct ? (productSoldCountMap[(productViewModalProduct.name || '').trim().toLowerCase()] || 0) : 0}
            onEdit={(prod) => {
              setProductViewModalProduct(null);
              setSelectedEditingProduct(prod);
              setIsProductListingModalOpen(true);
            }}
            onImageUpload={handleImageUpload}
            onDeleteImage={handleDeleteImage}
          />
        </Suspense>
      )}

      {/* 🟢 NEW: INVENTORY MODAL */}
      {isInvModalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 backdrop-blur-md" onClick={() => { setIsInvModalOpen(false); setEditInvId(null); }}>
          <div className="rounded-[2rem] shadow-2xl w-full max-w-md p-8 bg-[#0c1427] border border-white/20 text-white" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-2xl font-black mb-6 text-white text-center tracking-wide border-b border-white/15 pb-4 uppercase">
              {editInvId ? "Edit Inventory Entry" : "Add Inventory Entry"}
            </h2>
            <form onSubmit={handleAddInventory} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">Date</label>
                  <input
                    type="date"
                    value={invForm.date || ""}
                    onChange={(e) => setInvForm({ ...invForm, date: e.target.value })}
                    onClick={(e) => { try { (e.currentTarget as any).showPicker?.(); } catch(_) {} }}
                    style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                    className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">Inventory</label>
                  <select
                    required
                    value={invForm.inventory || selectedInventoryTab || getInventoryItemName(inventoriesList[0]) || "Inventory 1"}
                    onChange={(e) => setInvForm({ ...invForm, inventory: e.target.value as any })}
                    style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                    className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner cursor-pointer"
                  >
                    {inventoriesList.map((inv, idx) => {
                      const name = getInventoryItemName(inv);
                      return (
                        <option key={idx} value={name} className="bg-[#0f172a] text-white">
                          {name}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">Chocolate Name</label>
                <select
                  required
                  value={invForm.chocolate}
                  onChange={(e) => setInvForm({ ...invForm, chocolate: e.target.value })}
                  style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                  className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner cursor-pointer"
                >
                  <option value="" disabled className="bg-[#0f172a] text-slate-400">Select chocolate...</option>
                  {managedChocolates.map((choc) => (
                    <option key={choc.fireId || choc.id} value={choc.name} className="bg-[#0f172a] text-white">
                      {choc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">Boxes</label>
                  <input required type="number" min="1" value={invForm.boxCount} onChange={(e) => setInvForm({ ...invForm, boxCount: e.target.value })} style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }} className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner" placeholder="E.g. 10" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">Count per Box</label>
                  <input required type="number" min="1" value={invForm.itemsPerBox} onChange={(e) => setInvForm({ ...invForm, itemsPerBox: e.target.value })} style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }} className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner" placeholder="E.g. 50" />
                </div>
              </div>

              {/* Optional Address / Destination field for Inventory */}
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-200 uppercase tracking-wider">
                  Address / Destination <span className="text-slate-400 font-normal lowercase">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={invForm.address || ""}
                  onChange={(e) => setInvForm({ ...invForm, address: e.target.value })}
                  style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                  className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner text-xs resize-none transition-colors"
                  placeholder="Optional supplier, branch or delivery address..."
                />
              </div>

              <div className="bg-slate-900/80 p-3.5 rounded-xl border border-amber-500/30 mt-2 text-center shadow-md">
                <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">Total Items to Add</p>
                <p className="text-2xl font-black text-amber-300">
                  {(Number(invForm.boxCount) || 0) * (Number(invForm.itemsPerBox) || 0)}
                </p>
              </div>

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => { setIsInvModalOpen(false); setEditInvId(null); }} className="flex-1 px-4 py-3 rounded-xl font-bold border border-white/20 bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 hover:text-white transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-3 rounded-xl font-bold text-white bg-green-600 hover:bg-green-500 shadow-lg hover:shadow-xl transition-all">Save Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 NEW: MANUAL INVENTORY VIEW DETAILS MODAL */}
      {viewingInvLog && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 backdrop-blur-md" onClick={() => setViewingInvLog(null)}>
          <div className="rounded-[2rem] shadow-2xl w-full max-w-lg p-6 sm:p-8 bg-[#0c1427] border border-white/20 text-white max-h-[90vh] overflow-y-auto custom-scrollbar" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl sm:text-2xl font-black mb-5 text-white text-center tracking-wide border-b border-white/15 pb-4 uppercase">
              Manual Inventory Log Details
            </h2>
            <div className="space-y-4 text-sm font-bold text-slate-200">
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-slate-400">Date:</span>
                <span className="text-white font-extrabold">{formatToDisplayDate(viewingInvLog.date) || "—"}</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-slate-400">Chocolate Name:</span>
                <span className="text-amber-300 font-black">{viewingInvLog.chocolate}</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-slate-400">Inventory:</span>
                <span className="text-cyan-300 font-extrabold">{viewingInvLog.inventory || 'Inventory 1'}</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-slate-400">Boxes Added:</span>
                <span className="text-white font-extrabold">{viewingInvLog.boxCount} boxes</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-slate-400">Items per Box:</span>
                <span className="text-white font-extrabold">{viewingInvLog.itemsPerBox} items</span>
              </div>
              {viewingInvLog.address && (
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <span className="text-slate-400">Address / Location:</span>
                  <span className="text-white font-medium max-w-[240px] text-right break-words">{viewingInvLog.address}</span>
                </div>
              )}
              <div className="flex justify-between bg-slate-900/80 p-4 rounded-xl border border-amber-500/30 text-center flex-col items-center shadow-md">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">Total Chocolates Added</span>
                <span className="text-3xl font-black text-amber-300">+{viewingInvLog.totalChocolates}</span>
              </div>

              {/* 🟢 CHANGE HISTORY & AUDIT TRAIL */}
              <div className="pt-3 border-t border-white/10">
                <span className="text-xs font-black uppercase tracking-wider text-amber-400 block mb-2 flex items-center gap-1.5">
                  <Clock size={13} className="text-amber-400" /> Change History & Audit Log
                </span>
                <div className="space-y-2 max-h-[180px] overflow-y-auto custom-scrollbar pr-1">
                  {viewingInvLog.history && Array.isArray(viewingInvLog.history) && viewingInvLog.history.length > 0 ? (
                    viewingInvLog.history.map((h: any, hIdx: number) => (
                      <div key={hIdx} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            h.action === 'Created Entry' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          }`}>
                            {h.action || 'Updated'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {h.dateDisplay} {h.timeDisplay ? `• ${h.timeDisplay}` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-200">
                          By User: <span className="text-cyan-300 font-extrabold">{h.userName || 'Admin'}</span>
                        </div>
                        {h.details && (
                          <div className="text-[10px] text-slate-400 break-words leading-tight bg-black/20 p-1.5 rounded-lg border border-white/5">
                            {h.details}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-400 italic text-center">
                      Entry created on {formatToDisplayDate(viewingInvLog.date) || 'initial setup'}. No subsequent modifications recorded.
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 flex justify-center">
                <button onClick={() => setViewingInvLog(null)} className="w-full px-4 py-3 rounded-xl font-black text-sm uppercase tracking-widest text-white bg-blue-600 hover:bg-blue-500 shadow-md transition-all">Close Details</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 EXPORT PREVIEW MODAL */}
      {isExportPreviewOpen && (
        <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-4 print:p-0 print:bg-white print:block">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden print:w-full print:max-w-none print:h-auto print:max-h-none print:shadow-none print:border-none print:rounded-none print:overflow-visible">

            <div className="p-6 border-b border-amber-100 flex justify-between items-center bg-amber-50/50 print:bg-white print:border-b-2 print:border-black">
              <div>
                <h2 className="text-2xl font-extrabold text-amber-950 print:text-black">Order Records Report</h2>
                <p className="text-amber-700 text-sm font-medium mt-1 print:text-gray-700">
                  Filters Applied: Payment ({paymentFilter}) | Delivery ({deliveryFilter})
                </p>
              </div>
              <div className="print:hidden">
                <button onClick={() => setIsExportPreviewOpen(false)} className="p-2 text-amber-600 hover:bg-amber-100 hover:text-amber-900 rounded-lg transition-colors">
                  <X size={24} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-auto flex-1 print:overflow-visible print:p-4">
              <div className="flex flex-wrap gap-6 mb-6 print:mb-8">
                <div className="bg-white border border-amber-200 p-4 rounded-xl flex-1 min-w-[150px] print:border-gray-400">
                  <p className="text-xs font-bold text-amber-600 uppercase tracking-wider print:text-gray-500">Total Records</p>
                  <h4 className="text-2xl font-black text-amber-950 mt-1 print:text-black">{filteredDashboardOrders.length}</h4>
                </div>
                <div className="bg-white border border-amber-200 p-4 rounded-xl flex-1 min-w-[150px] print:border-gray-400">
                  <p className="text-xs font-bold text-amber-600 uppercase tracking-wider print:text-gray-500">Total Items</p>
                  <h4 className="text-2xl font-black text-amber-950 mt-1 print:text-black">
                    {filteredDashboardOrders.reduce((sum, o) => sum + Number(o.count || 0), 0)}
                  </h4>
                </div>
                <div className="bg-white border border-amber-200 p-4 rounded-xl flex-1 min-w-[150px] print:border-gray-400">
                  <p className="text-xs font-bold text-amber-600 uppercase tracking-wider print:text-gray-500">Filtered Revenue</p>
                  <h4 className="text-2xl font-black text-green-700 mt-1 print:text-black">₹{displayRevenue.toLocaleString()}</h4>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-amber-200 print:border-black">
                <thead>
                  <tr className="bg-amber-100 text-amber-900 text-sm border-b border-amber-200 print:bg-gray-200 print:text-black print:border-black">
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black">Name</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black">Phone</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black">Dispatch Date</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black">Chocolate</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-center">Count</th>

                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-right">Choc. Price</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-right">Del. Charge</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-right">Discount</th>

                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-right">Total Price</th>
                    <th className="p-3 font-bold border-r border-amber-200 print:border-black text-center">Payment</th>
                    <th className="p-3 font-bold text-center border-amber-200 print:border-black">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDashboardOrders.map((order, idx) => {
                    const priceData = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);
                    return (
                      <tr key={idx} className="border-b border-amber-100 text-sm print:border-gray-400">
                        <td className="p-3 font-bold text-amber-950 border-r border-amber-100 print:border-gray-400 print:text-black">{order.name}</td>
                        <td className="p-3 text-amber-800 border-r border-amber-100 print:border-gray-400 print:text-black">{formatPhoneNumber(order.phone)}</td>
                        <td className="p-3 font-medium text-amber-900 border-r border-amber-100 print:border-gray-400 print:text-black">{getOrderDisplayDispatchDate(order)}</td>
                        <td className="p-3 text-amber-800 border-r border-amber-100 print:border-gray-400 print:text-black max-w-[200px] truncate">{order.chocolate}</td>

                        <td className="p-3 text-center font-bold text-amber-950 border-r border-amber-100 print:border-gray-400 print:text-black">
                          {order.count}
                        </td>

                        <td className="p-3 text-right font-medium text-amber-900 border-r border-amber-100 print:border-gray-400 print:text-black">₹{priceData.chocolatePrice.toLocaleString()}</td>
                        <td className="p-3 text-right font-medium text-amber-900 border-r border-amber-100 print:border-gray-400 print:text-black">
                          {order.isDeliveryFree ? 'Free' : `₹${priceData.deliveryCharge.toLocaleString()}`}
                        </td>
                        <td className="p-3 text-right font-medium text-red-600 border-r border-amber-100 print:border-gray-400 print:text-black">-₹{order.discount || 0}</td>

                        <td className="p-3 text-right font-bold text-amber-950 border-r border-amber-100 print:border-gray-400 print:text-black">₹{priceData.totalPrice.toLocaleString()}</td>
                        <td className="p-3 text-center font-bold text-amber-800 border-r border-amber-100 print:border-gray-400 print:text-black">{order.paymentStatus || 'Pending'}</td>
                        <td className="p-3 text-center font-bold text-amber-800 border-amber-100 print:border-gray-400 print:text-black">{order.status}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-6 border-t border-amber-200 bg-white flex justify-end gap-4 print:hidden shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.05)] z-10">
              <button onClick={() => setIsExportPreviewOpen(false)} className="px-6 py-2.5 rounded-xl font-bold border-2 border-amber-200 text-amber-800 hover:bg-amber-50 hover:border-amber-300 transition-colors">
                Cancel
              </button>
              <button onClick={handleExportExcel} className="px-8 py-2.5 rounded-xl font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-md hover:shadow-lg transition-all flex items-center gap-2">
                <Download size={20} /> Download as Excel
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🟢 MODALS (ADD/EDIT) */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-3 sm:p-4 print:hidden backdrop-blur-sm"
          onClick={() => !isSavingOrder && setIsModalOpen(false)}
        >
          <div
            style={{ backgroundColor: '#0b1329', borderColor: 'rgba(255, 255, 255, 0.15)', color: '#ffffff' }}
            className="rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.85)] w-full max-w-[800px] p-4 sm:p-6 overflow-y-auto max-h-[90dvh] border custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative border-b border-white/10 pb-3 mb-4 flex items-center justify-between">
              {/* Invisible spacer to center the title */}
              <div className="w-[100px] hidden sm:block"></div>

              <h2 className="text-xl font-black text-white text-center tracking-wide flex-1 sm:text-center text-left uppercase">
                {formData.id ? "Edit Order Details" : "Add New Order"}
              </h2>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-[10px] font-black uppercase tracking-wider ${orderTypeOthersToggle ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {orderTypeOthersToggle ? 'Others' : 'Self'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !orderTypeOthersToggle;
                    setOrderTypeOthersToggle(nextVal);
                    setFormData(prev => ({ ...prev, role: nextVal ? 'Others' : 'Self' }));
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${orderTypeOthersToggle ? 'bg-emerald-500' : 'bg-rose-500'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${orderTypeOthersToggle ? 'translate-x-4' : 'translate-x-0'}`}
                  />
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {/* Column 1: Customer & Dates */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">Customer Name</label>
                    <input
                      required
                      autoComplete="off"
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner transition-colors"
                      placeholder="Enter Name"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">
                      Shipping Name <span className="text-slate-400 font-normal lowercase">(used on shipping label)</span>
                    </label>
                    <input
                      autoComplete="off"
                      type="text"
                      name="shippingName"
                      value={formData.shippingName || ""}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner transition-colors"
                      placeholder="Enter Shipping Name (defaults to Customer Name if empty)"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">Contact Number</label>
                    <input
                      required
                      autoComplete="off"
                      type="text"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner transition-colors"
                      placeholder="Phone Number"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200 mb-1">Function Date</label>
                      <input
                        type="date"
                        name="functionDate"
                        value={formData.functionDate || ""}
                        onChange={handleInputChange}
                        onClick={(e) => { try { (e.currentTarget as any).showPicker?.(); } catch(_) {} }}
                        style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                        className="w-full text-xs font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner transition-colors cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200 mb-1">Dispatch Date</label>
                      <input
                        type="date"
                        name="deliveryDate"
                        value={formData.deliveryDate || ""}
                        onChange={handleInputChange}
                        onClick={(e) => { try { (e.currentTarget as any).showPicker?.(); } catch(_) {} }}
                        style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                        className="w-full text-xs font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner transition-colors cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Inventories Dropdown (Replaces Role per user request) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-200">Inventories</label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditInventoryId(null);
                          setNewInventoryName("");
                          setIsInventoryManagerOpen(true);
                        }}
                        className="text-[10px] text-amber-400 hover:text-amber-300 font-black flex items-center gap-1 cursor-pointer transition-colors bg-amber-400/10 hover:bg-amber-400/20 px-2 py-0.5 rounded-lg border border-amber-400/30"
                        title="Add or Edit Inventories"
                      >
                        <Pencil size={10} />
                        <span>+ Add / Edit Inventories</span>
                      </button>
                    </div>
                    <select
                      name="inventory"
                      value={formData.inventory || getInventoryItemName(inventoriesList[0]) || "Inventory 1"}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-xs cursor-pointer uppercase tracking-wider"
                    >
                      {formData.inventory && !inventoriesList.some((inv, idx) => getInventoryItemName(inv) === formData.inventory) && (
                        <option value={formData.inventory} className="bg-[#0f172a] text-white">
                          {formData.inventory}
                        </option>
                      )}
                      {inventoriesList.map((inv, idx) => {
                        const name = getInventoryItemName(inv);
                        const id = getInventoryItemId(inv, idx);
                        return (
                          <option key={id} value={name} className="bg-[#0f172a] text-white">
                            {name}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Address Field & Structured Address Breakdown (Requirement 2 & 3) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-200">
                        Address <span className="text-slate-400 font-normal lowercase">(optional)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowStructuredAddress(!showStructuredAddress)}
                        className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer transition-colors bg-amber-400/10 hover:bg-amber-400/20 px-2 py-0.5 rounded-lg border border-amber-400/30"
                        title="Organize into structured fields: Door No, Street, City, District, State, PIN"
                      >
                        <MapPin size={10} />
                        <span>{showStructuredAddress ? 'Hide Structured' : 'Structured Fields'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      name="address"
                      value={formData.address || ""}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full text-xs font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner transition-colors resize-none custom-scrollbar"
                      placeholder="Enter or paste complete delivery address..."
                    />

                    {/* Structured Address Organizer (Optional) */}
                    {showStructuredAddress && (
                      <div className="mt-2 p-2.5 rounded-xl border border-amber-500/30 bg-[#0f172a] shadow-inner space-y-2 animate-in fade-in-50 duration-200">
                        <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                          <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
                            <MapPin size={11} /> Structured Address Breakdown
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleParseCurrentAddress}
                              className="text-[9px] font-bold text-cyan-300 hover:text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 px-2 py-0.5 rounded border border-cyan-500/30 transition-colors"
                              title="Extract Door, Street, City, District, State, PIN from address text"
                            >
                              Extract from Text
                            </button>
                            <button
                              type="button"
                              onClick={handleFormatAndApplyAddress}
                              className="text-[9px] font-bold text-amber-300 hover:text-amber-200 bg-amber-950/60 hover:bg-amber-900/60 px-2 py-0.5 rounded border border-amber-500/30 transition-colors"
                              title="Format into consistent standard address order and update main address"
                            >
                              Format & Apply
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-left">
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Door / House No</label>
                            <input
                              type="text"
                              value={structuredAddr.doorNo}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, doorNo: e.target.value })}
                              placeholder="Door / Flat / Plot No"
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Street / Area</label>
                            <input
                              type="text"
                              value={structuredAddr.street}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, street: e.target.value })}
                              placeholder="Street, Nagar, Area"
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">City / Town</label>
                            <input
                              type="text"
                              value={structuredAddr.city}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, city: e.target.value })}
                              placeholder="City / Town"
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">District</label>
                            <input
                              type="text"
                              value={structuredAddr.district}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, district: e.target.value })}
                              placeholder="District"
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">State</label>
                            <input
                              type="text"
                              value={structuredAddr.state}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, state: e.target.value })}
                              placeholder="State (e.g. Tamil Nadu)"
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">PIN Code</label>
                            <input
                              type="text"
                              value={structuredAddr.pinCode}
                              onChange={(e) => setStructuredAddr({ ...structuredAddr, pinCode: e.target.value })}
                              placeholder="6-digit PIN"
                              maxLength={6}
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                              className="w-full text-[11px] font-bold rounded-lg p-1.5 outline-none border focus:border-amber-400 text-white placeholder-slate-500 shadow-inner"
                            />
                          </div>
                        </div>

                        <p className="text-[9px] text-slate-400 italic">
                          * Consistent display order: Door No, Street, City, District, State - PIN. Formatting is only applied when you click "Format & Apply".
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 2: Order Details */}
                <div className="space-y-3">
                  {formData.category === 'product' && (
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="block text-[11px] font-black uppercase tracking-wider text-slate-200">Products</label>
                        <button
                          type="button"
                          onClick={() => {
                            setProductRows(prev => [...prev, { productName: "", quantity: "", price: "" }]);
                          }}
                          style={{ background: 'linear-gradient(135deg, #3b82f6, #2563eb)', color: '#ffffff' }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-all hover:brightness-110 shadow-sm cursor-pointer"
                        >
                          <Plus size={10} /> Add Product
                        </button>
                      </div>
                      {productRows.map((row, idx) => (
                        <div key={idx} style={{ backgroundColor: '#141d33', borderColor: 'rgba(255, 255, 255, 0.15)' }} className="p-2.5 rounded-xl border space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider">Product {idx + 1}</span>
                            {productRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const newRows = productRows.filter((_, i) => i !== idx);
                                  setProductRows(newRows);
                                  // Sync formData
                                  const names = newRows.map(r => r.productName.trim()).filter(Boolean).join(', ');
                                  const qtys = newRows.map(r => r.quantity.trim()).filter(Boolean).join(', ');
                                  const totalPrice = newRows.reduce((s, r) => s + (Number(r.price) || 0) * (Number(r.quantity) || 0), 0);
                                  const totalQty = newRows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
                                  setFormData(prev => ({ ...prev, chocolate: names, count: String(totalQty), manualProductPrice: totalQty > 0 ? String(Math.round(totalPrice / totalQty)) : '' }));
                                }}
                                className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 p-1 rounded-lg transition-colors shrink-0 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <ChocolateSingleSelect
                              value={row.productName}
                              onChange={(val) => {
                                const newRows = [...productRows];
                                newRows[idx].productName = val;
                                // Auto-populate selling price
                                const matched = customProducts.find(p => p.name?.trim().toLowerCase() === val.trim().toLowerCase());
                                if (matched) {
                                  newRows[idx].price = String(matched.price ?? matched.sellingPrice ?? '');
                                }
                                setProductRows(newRows);
                                // Sync formData for backward compat
                                const names = newRows.map(r => r.productName.trim()).filter(Boolean).join(', ');
                                const totalQty = newRows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
                                const totalPrice = newRows.reduce((s, r) => s + (Number(r.price) || 0) * (Number(r.quantity) || 0), 0);
                                setFormData(prev => ({ ...prev, chocolate: names, count: String(totalQty), manualProductPrice: totalQty > 0 ? String(Math.round(totalPrice / totalQty)) : matched ? String(matched.price ?? matched.sellingPrice ?? '') : prev.manualProductPrice }));
                              }}
                              suggestions={Array.from(new Set(orderedProducts.map(p => p.name).filter(Boolean)))}
                              pricesMap={customPricesMap}
                              placeholderText="Select product..."
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Quantity</label>
                              <input
                                type="number"
                                value={row.quantity}
                                onChange={(e) => {
                                  const newRows = [...productRows];
                                  newRows[idx].quantity = e.target.value;
                                  setProductRows(newRows);
                                  const totalQty = newRows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
                                  const totalPrice = newRows.reduce((s, r) => s + (Number(r.price) || 0) * (Number(r.quantity) || 0), 0);
                                  setFormData(prev => ({ ...prev, count: String(totalQty), manualProductPrice: totalQty > 0 ? String(Math.round(totalPrice / totalQty)) : prev.manualProductPrice }));
                                }}
                                style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                                className="w-full text-xs font-bold rounded-lg p-2 outline-none border focus:border-amber-400 text-white shadow-inner"
                                placeholder="Qty"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Price (₹)</label>
                              <input
                                type="number"
                                value={row.price}
                                onChange={(e) => {
                                  const newRows = [...productRows];
                                  newRows[idx].price = e.target.value;
                                  setProductRows(newRows);
                                  const totalQty = newRows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
                                  const totalPrice = newRows.reduce((s, r) => s + (Number(r.price) || 0) * (Number(r.quantity) || 0), 0);
                                  setFormData(prev => ({ ...prev, manualProductPrice: totalQty > 0 ? String(Math.round(totalPrice / totalQty)) : prev.manualProductPrice }));
                                }}
                                style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                                className="w-full text-xs font-bold rounded-lg p-2 outline-none border focus:border-amber-400 text-white shadow-inner"
                                placeholder="Selling Price"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {formData.category === 'product' ? (
                    <></>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="block text-[11px] font-black uppercase tracking-wider text-slate-200">Chocolates List</label>
                        <button
                          type="button"
                          onClick={() => {
                            const newRows = [...chocolateRows, { chocolate: "", count: "" }];
                            setChocolateRows(newRows);
                          }}
                          style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#000000' }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-all hover:brightness-110 shadow-sm cursor-pointer"
                        >
                          <Plus size={10} /> Add Chocolate
                        </button>
                      </div>
                      {chocolateRows.map((row, idx) => (
                        <div key={idx} style={{ backgroundColor: '#141d33', borderColor: 'rgba(255, 255, 255, 0.18)' }} className="p-3 rounded-2xl border shadow-sm space-y-2">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider">
                              Chocolate {idx + 1}
                            </span>
                            {chocolateRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const newRows = chocolateRows.filter((_, i) => i !== idx);
                                  setChocolateRows(newRows);
                                  const chocsStr = newRows.map(r => r.chocolate.trim()).filter(Boolean).join(', ');
                                  const countsStr = newRows.map(r => r.count.trim()).filter(Boolean).join(', ');
                                  setFormData(prev => ({
                                    ...prev,
                                    chocolate: chocsStr,
                                    count: countsStr
                                  }));
                                }}
                                className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 px-2 py-0.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                title="Remove chocolate"
                              >
                                <Trash2 size={13} />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          {/* Line 1: Select chocolate list box on its own line */}
                          <div className="w-full min-w-0">
                            <ChocolateSingleSelect
                              value={row.chocolate}
                              onChange={(val) => {
                                const newRows = [...chocolateRows];
                                newRows[idx].chocolate = val;
                                setChocolateRows(newRows);
                                const chocsStr = newRows.map(r => r.chocolate.trim()).filter(Boolean).join(', ');
                                const countsStr = newRows.map(r => r.count.trim()).filter(Boolean).join(', ');
                                setFormData(prev => ({
                                  ...prev,
                                  chocolate: chocsStr,
                                  count: countsStr
                                }));
                              }}
                              suggestions={uniqueChocolates}
                              pricesMap={managedChocPricesMap}
                              placeholderText="Select chocolate..."
                            />
                          </div>

                          {/* Line 2: Quantity box below chocolate list box */}
                          <div className="w-full">
                            <label className="block text-[10px] font-black text-slate-300 uppercase tracking-wider mb-1">
                              Quantity
                            </label>
                            <input
                              required
                              type="text"
                              value={row.count}
                              onChange={(e) => {
                                const newRows = [...chocolateRows];
                                newRows[idx].count = e.target.value;
                                setChocolateRows(newRows);
                                const chocsStr = newRows.map(r => r.chocolate.trim()).filter(Boolean).join(', ');
                                const countsStr = newRows.map(r => r.count.trim()).filter(Boolean).join(', ');
                                setFormData(prev => ({
                                  ...prev,
                                  chocolate: chocsStr,
                                  count: countsStr
                                }));
                              }}
                              style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.25)' }}
                              className="w-full text-sm font-black rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-left"
                              placeholder="Enter Quantity (e.g. 50)"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">Discount Amount</label>
                    <input
                      type="number"
                      list="discount-suggestions"
                      name="discount"
                      value={formData.discount || ''}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner"
                      placeholder="Eg. 50"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200">
                      Delivery Charge (₹)
                    </label>
                    <div className="flex items-center justify-between">
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200">
                        Location
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditLocationId(null);
                          setNewLocationName("");
                          setIsLocationManagerOpen(true);
                        }}
                        className="text-[10px] text-amber-400 hover:text-amber-300 font-black flex items-center gap-1 cursor-pointer transition-colors bg-amber-400/10 hover:bg-amber-400/20 px-2 py-0.5 rounded-lg border border-amber-400/30"
                        title="Add or Edit Locations"
                      >
                        <Pencil size={10} />
                        <span>+ Edit</span>
                      </button>
                    </div>
                    <div>
                      <input
                        type="number"
                        name="manualDeliveryFee"
                        value={formData.manualDeliveryFee}
                        onChange={handleInputChange}
                        style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                        className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-sm"
                        placeholder={formData.category === 'product' ? 'Eg. 100' : `${Number(formData.count) > 99 ? '200' : '150'}`}
                      />
                    </div>

                    <div>
                      <select
                        value={(formData as any).location || (formData.isChennai ? "Chennai" : "Others")}
                        onChange={(e) => {
                          const val = e.target.value;
                          const isC = val.toLowerCase() === "chennai";
                          const isK = val.toLowerCase() === "kerala";
                          const newFormData = { ...formData, isChennai: isC, location: val } as any;
                          const priceData = calculatePriceInfo(
                            newFormData.chocolate,
                            newFormData.count,
                            newFormData.discount,
                            newFormData.isDeliveryFree || isC || isK,
                            newFormData.paymentStatus,
                            newFormData.category,
                            customPricesMap,
                            newFormData.manualDeliveryFee,
                            newFormData.orderStatus,
                            managedChocPricesMap,
                            newFormData.pricingType,
                            newFormData.manualProductPrice
                          );
                          const currentAdvance = Number(newFormData.advanceAmount);
                          if (formData.fireId === null) {
                            if (currentAdvance >= priceData.fullTotalPrice && priceData.fullTotalPrice > 0) {
                              newFormData.paymentStatus = 'Full Paid';
                            } else if (currentAdvance > 0) {
                              newFormData.paymentStatus = 'Partially Paid';
                            } else {
                              newFormData.paymentStatus = 'Pending';
                            }
                          }
                          setFormData(newFormData);
                        }}
                        style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                        className="w-full h-[42px] font-bold rounded-xl px-3 text-white text-xs uppercase tracking-wider outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                      >
                        {formData.location && !locations.some((l, idx) => getLocationName(l) === formData.location) && (
                          <option value={formData.location} className="bg-[#0f172a] text-white">
                            {formData.location}
                          </option>
                        )}
                        {locations.map((loc, idx) => {
                          const name = getLocationName(loc);
                          const id = getLocationId(loc, idx);
                          return (
                            <option key={id} value={name} className="bg-[#0f172a] text-white">
                              {name}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Order Type dropdown */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 text-slate-200">Order Type</label>
                    <select
                      name="orderType"
                      value={formData.orderType}
                      onChange={handleInputChange}
                      style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                      className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-xs cursor-pointer"
                    >
                      {formData.orderType && !orderTypes.some((ot, idx) => getOrderTypeName(ot) === formData.orderType) && (
                        <option value={formData.orderType} className="bg-[#0f172a] text-white">
                          {formData.orderType}
                        </option>
                      )}
                      {orderTypes
                        .filter(ot => {
                          if (currentUserAllowedOrderTypes === null) return true;
                          return currentUserAllowedOrderTypes.includes(getOrderTypeName(ot).toLowerCase());
                        })
                        .map((ot, idx) => {
                          const name = getOrderTypeName(ot);
                          const id = getOrderTypeId(ot, idx);
                          return (
                            <option key={id} value={name} className="bg-[#0f172a] text-white">
                              {name}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                </div>

                {/* Column 3: Payment & Summary */}
                <div className="space-y-3">
                  {formData.category !== 'product' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-200">Payment Status</label>
                        <select
                          required
                          name="paymentStatus"
                          value={formData.paymentStatus}
                          onChange={handleInputChange}
                          style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-xs cursor-pointer"
                        >
                          <option value="Pending" className="bg-[#0f172a] text-white">Pending</option>
                          <option value="Partially Paid" className="bg-[#0f172a] text-white">Part. Paid</option>
                          <option value="Full Paid" className="bg-[#0f172a] text-white">Full Paid</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-200">Delivery Status</label>
                        <select
                          required
                          name="status"
                          value={formData.status}
                          onChange={handleInputChange}
                          style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="w-full font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white shadow-inner text-xs cursor-pointer"
                        >
                          <option value="In Process" className="bg-[#0f172a] text-white">In Process</option>
                          <option value="Delivered" className="bg-[#0f172a] text-white">Delivered</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    {formData.category !== 'product' ? (
                      <div className="col-span-2">
                        <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">Advance Paid (₹)</label>
                        <input
                          type="number"
                          name="advanceAmount"
                          value={formData.advanceAmount || ''}
                          onChange={handleInputChange}
                          style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner"
                          placeholder="Advance amount"
                        />
                      </div>
                    ) : (
                      <div className="col-span-2">
                        <label className="block text-[11px] font-black uppercase tracking-wider mb-1 text-slate-200">Advance Amount Paid (₹)</label>
                        <input
                          type="number"
                          name="advanceAmount"
                          value={formData.advanceAmount || ''}
                          onChange={handleInputChange}
                          style={{ backgroundColor: '#162035', color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="w-full text-sm font-bold rounded-xl p-2.5 outline-none border focus:border-amber-400 text-white placeholder-slate-400 shadow-inner"
                          placeholder="Enter advance amount paid"
                        />
                      </div>
                    )}
                  </div>

                  <div style={{ backgroundColor: '#141e36', borderColor: 'rgba(245, 158, 11, 0.35)', color: '#ffffff' }} className="border-2 rounded-2xl p-3 flex flex-col gap-1.5 shadow-md text-xs">
                    <div className="flex justify-between items-center font-bold text-slate-200">
                      <span>{formData.category === 'product' ? 'Products Price:' : 'Chocolates Price:'}</span>
                      <span className="text-amber-300 font-black">₹{(liveFormPrice.fullChocolatePrice || 0).toLocaleString()}</span>
                    </div>

                    <div className="flex justify-between items-center font-bold text-slate-200 border-b border-white/10 pb-1.5">
                      <span>Delivery Charge:</span>
                      <span>{(formData.isDeliveryFree || formData.isChennai) ? <span className="text-emerald-400 font-black">Free</span> : <span className="text-amber-300 font-black">₹{(liveFormPrice.fullDeliveryCharge || 0).toLocaleString()}</span>}</span>
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-200 pt-0.5">
                      <input
                        type="checkbox"
                        checked={formData.isDeliveryFree || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const newFormData = { ...formData, isDeliveryFree: checked };
                          const priceData = calculatePriceInfo(
                            newFormData.chocolate,
                            newFormData.count,
                            newFormData.discount,
                            checked || newFormData.isChennai,
                            newFormData.paymentStatus,
                            newFormData.category,
                            customPricesMap,
                            newFormData.manualDeliveryFee,
                            newFormData.orderStatus,
                            managedChocPricesMap,
                            newFormData.pricingType,
                            newFormData.manualProductPrice
                          );
                          const currentAdvance = Number(newFormData.advanceAmount);
                          if (formData.fireId === null) {
                            if (currentAdvance >= priceData.fullTotalPrice && priceData.fullTotalPrice > 0) {
                              newFormData.paymentStatus = 'Full Paid';
                            } else if (currentAdvance > 0) {
                              newFormData.paymentStatus = 'Partially Paid';
                            } else {
                              newFormData.paymentStatus = 'Pending';
                            }
                          }
                          setFormData(newFormData);
                        }}
                        className="accent-amber-400 w-4 h-4 cursor-pointer"
                      />
                      Delivery Free
                    </label>

                    {(Number(formData.discount) || 0) > 0 && (
                      <div className="flex justify-between items-center font-bold text-rose-400 border-b border-white/10 pb-1.5 mt-0.5">
                        <span>Discount Applied:</span>
                        <span>-₹{(Number(formData.discount) || 0).toLocaleString()}</span>
                      </div>
                    )}

                    <div className="flex justify-between items-center pt-1.5 mt-0.5 border-t border-white/10">
                      <span className="font-black text-white text-xs uppercase tracking-wider">Total Order Price:</span>
                      <span className="text-lg font-black text-emerald-400">₹{(liveFormPrice.fullTotalPrice || 0).toLocaleString()}</span>
                    </div>
                    {Number(formData.advanceAmount) > 0 && (
                      <div className="flex justify-between items-center font-black text-sky-300 border-t border-white/10 pt-1 mt-0.5">
                        <span>Advance Paid:</span>
                        <span>₹{Number(formData.advanceAmount).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={isSavingOrder}
                      onClick={() => setIsModalOpen(false)}
                      style={{ backgroundColor: '#1e293b', color: '#ffffff', border: '1px solid rgba(255, 255, 255, 0.2)', fontWeight: 800 }}
                      className={`flex-1 px-3 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer hover:bg-slate-700 transition-colors ${isSavingOrder ? 'opacity-50 cursor-not-allowed' : ''}`}
                      fire-id="cancel-btn"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingOrder}
                      style={{ background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)', color: '#000000', fontWeight: 900 }}
                      className={`flex-1 px-3 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 ${isSavingOrder ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                      {isSavingOrder ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        formData.id ? "Update Order" : "Save Order"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 PREVIEW MODAL WITH SCREENSHOT CAPTURE ICON */}
      {isPreviewOpen && previewData && (() => {
        const previewPrice = calculatePriceInfo(previewData.chocolate, previewData.count, previewData.discount, previewData.isDeliveryFree, previewData.paymentStatus, previewData.category, customPricesMap, previewData.manualDeliveryFee, previewData.orderStatus, managedChocPricesMap, previewData.pricingType, previewData.manualProductPrice);
        return (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4 print:hidden backdrop-blur-sm"
            onClick={() => setIsPreviewOpen(false)}
          >
            <div
              className="rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.5)] w-full max-w-[600px] p-4 sm:p-6 text-center bg-[#fffcf9] max-h-[90dvh] overflow-y-auto overflow-x-auto relative border border-amber-100 custom-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={handleCapturePreview}
                className="absolute top-4 right-4 p-2.5 bg-amber-100 text-amber-800 hover:bg-amber-200 rounded-full transition-transform hover:scale-110 z-20 shadow-sm cursor-pointer"
                title="Copy Receipt Screenshot to Clipboard"
              >
                <Camera size={18} />
              </button>

              {/* CAPTURE AREA */}
              <div id="preview-modal-content" className="bg-[#fffcf9] p-4 sm:p-5 rounded-xl mx-auto" style={{ minWidth: '300px', maxWidth: '550px', width: '100%', minHeight: '450px' }}>


                <div className="flex justify-between items-center mb-4 border-b-2 border-dashed border-[#d7ccc8] pb-4 pt-1">
                  <div className="text-left flex flex-col justify-center">
                    <div className="w-14 h-14 rounded-xl mb-2 flex items-center justify-center border-[3px] bg-amber-50 border-amber-200 text-amber-600 overflow-hidden shadow-inner relative">
                      <img src={profilePicUrl} alt="Profile" className="w-full h-full object-cover" loading="lazy" decoding="async" onError={(e) => (e.currentTarget.style.display = "none")} />
                      <User size={24} className="absolute -z-10" />
                    </div>
                    <h2 className="text-xl font-black text-[#3e2723]">{previewData.name}</h2>
                    <p className="font-bold text-amber-700 text-[12px] mb-1">{formatPhoneNumber(previewData.phone)}</p>
                    <span className="inline-block bg-amber-200 text-amber-950 px-2 py-0.5 rounded text-[10px] font-black tracking-widest border border-amber-300 w-max shadow-sm mb-0.5">
                      INV: {getSerial(previewData.id)}
                    </span>
                    <span className="text-[10px] font-bold text-amber-800/70 flex items-center gap-1">
                      <Calendar size={10} /> Order Date: {previewData.orderDate}
                    </span>
                  </div>

                  <div className="shrink-0 flex flex-col items-center bg-white p-2 rounded-xl border-2 border-dashed border-amber-200 shadow-sm">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=upi://pay?pa=8220638753@upi%26pn=SUBASH%20G%26am=${previewPrice.totalPrice}%26cu=INR&color=78350f&bgcolor=fffcf9`}
                      alt="Payment QR Code"
                      loading="lazy"
                      decoding="async"
                      width="64"
                      height="64"
                      className="w-16 h-16 rounded-lg"
                      crossOrigin="anonymous"
                    />
                    <span className="text-[9px] font-bold text-amber-600 mt-1 uppercase tracking-wider">Scan to Pay</span>
                    <span className="text-[9px] font-bold text-amber-800 tracking-wide mt-0.5">SUBASH G</span>
                  </div>
                </div>

                <div className="rounded-2xl p-5 text-left mb-3 bg-white border border-[#d7ccc8] shadow-[inset_0_2px_10px_rgba(0,0,0,0.02)] overflow-hidden">
                  <table className="w-full border-collapse" style={{ tableLayout: 'fixed' }}>


                    <tbody>
                      {/* Row 1: Chocolate & Quantity Labels */}
                      <tr>
                        <td style={{ width: '140px' }} className="align-bottom pb-1">
                          <p className="font-bold text-[#8d6e63] uppercase text-[10px] tracking-wider">{previewData.category === 'product' ? 'Product' : 'Chocolate'}</p>
                        </td>
                        <td style={{ width: '105px' }} className="border-r border-[#f0e6db] pb-1"></td>
                        <td style={{ width: '140px' }} className="pl-4 align-bottom pb-1">
                          <p className="font-bold text-[#8d6e63] uppercase text-[10px] tracking-wider">Quantity</p>
                        </td>
                        <td style={{ width: '105px' }} className="pb-1 pr-4"></td>


                      </tr>
                      {/* Row 2: Chocolate & Quantity Values */}
                      <tr>
                        <td colSpan={2} className="border-r border-[#f0e6db] align-top border-b border-[#f5f5f5] pb-3">
                          <div className="w-full min-h-[24px]">{renderChocolateBadges(previewData.chocolate)}</div>
                        </td>
                        <td colSpan={2} className="pl-4 align-top border-b border-[#f5f5f5] pb-3 text-right pr-4">
                          <p className="font-black text-[#3e2723] text-lg leading-none">{previewData.count} Items</p>

                          {previewPrice.unitPrice > 0 && Number(previewData.count) > 0 && (
                            <span className="inline-block text-[10px] text-[#8d6e63] font-black tracking-widest bg-[#f5f5f5] px-2 py-0.5 rounded-full border border-[#d7ccc8] mt-1">
                              ₹{previewPrice.unitPrice} x {previewData.count}
                            </span>
                          )}
                        </td>
                      </tr>
                      {/* Row 3: Subtotal & Delivery */}
                      <tr>
                        <td className="pt-3 pb-3">
                          <span className="text-[#8d6e63] font-bold text-[12px]">Subtotal</span>
                        </td>
                        <td className="border-r border-[#f0e6db] pt-3 pb-3 text-right">
                          <span className="text-[#3e2723] font-bold text-[12px]">₹{(previewPrice.fullChocolatePrice || 0).toLocaleString()}</span>
                        </td>
                        <td className="pl-4 pt-3 pb-3">
                          <span className="text-[#8d6e63] font-bold text-[12px]">Delivery</span>
                        </td>
                        <td className="pt-3 pb-3 text-right pr-4">
                          <span className="text-[#3e2723] font-bold text-[12px]">{previewData.isDeliveryFree ? <span className="text-green-600 font-black">Free</span> : `₹${previewPrice.fullDeliveryCharge || 0}`}</span>
                        </td>

                      </tr>
                      {/* Row 4: Dates & Status Labels */}
                      <tr>
                        <td className="pt-2 border-t border-[#f5f5f5]">
                          <p className="text-[#8d6e63] text-[10px] uppercase font-bold">Function</p>
                        </td>
                        <td className="border-r border-[#f0e6db] pt-2 border-t border-[#f5f5f5]"></td>
                        <td className="pl-4 pt-2 border-t border-[#f5f5f5]">
                          <p className="text-amber-800 text-[10px] uppercase font-bold text-right">Payment</p>
                        </td>
                        <td className="pt-2 border-t border-[#f5f5f5]"></td>
                      </tr>
                      {/* Row 5: Dates & Status Values */}
                      <tr>
                        <td colSpan={2} className="border-r border-[#f0e6db] pb-2">
                          <p className="text-[#3e2723] font-bold flex items-center gap-1 text-[11px]"><Calendar size={12} /> {previewData.functionDate}</p>
                        </td>
                        <td colSpan={2} className="pl-4 pb-2 text-right pr-4">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border mt-1 ${previewData.paymentStatus === 'Full Paid' ? 'bg-[#e6f7ec] text-[#047857] border-[#9fe2bf] payment-badge-full-paid' : previewData.paymentStatus === 'Partially Paid' ? 'bg-[#fff7ed] text-[#d35400] border-[#fdba74] payment-badge-partially-paid' : 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5] payment-badge-pending'}`}>{previewData.paymentStatus || 'Pending'}</span>
                        </td>

                      </tr>
                      {/* Row 6: Dispatch Date & Status Label */}
                      <tr>
                        <td className="">
                          <p className="text-[#8d6e63] text-[10px] uppercase font-bold">Delivery</p>
                        </td>
                        <td className="border-r border-[#f0e6db]"></td>
                        <td className="pl-4">
                          <p className="text-amber-800 text-[10px] uppercase font-bold text-right">Status</p>
                        </td>
                        <td className=""></td>
                      </tr>
                      {/* Row 7: Dispatch Date & Status Value */}
                      <tr>
                        <td colSpan={2} className="border-r border-[#f0e6db] pb-2">
                          <p className="text-[#3e2723] font-bold flex items-center gap-1 text-[11px]"><Calendar size={12} /> {getOrderDisplayDispatchDate(previewData)}</p>
                        </td>
                        <td colSpan={2} className="pl-4 pb-2 text-right pr-4">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border mt-1 ${previewData.status === 'Delivered' ? 'bg-green-100 text-green-700 border-green-300 status-badge-delivered' : 'bg-amber-100 text-amber-700 border-amber-300 status-badge-in-process'}`}>{previewData.status}</span>
                        </td>

                      </tr>
                    </tbody>
                  </table>

                  {previewData.discount > 0 && (
                    <table className="w-full border-t border-[#f5f5f5] pt-3 mt-3">
                      <tbody>
                        <tr>
                          <td className="text-left text-red-600 font-black text-xs">Applied Discount</td>
                          <td className="text-right text-red-600 font-black text-xs">-₹{previewData.discount}</td>
                        </tr>
                      </tbody>
                    </table>
                  )}

                  <table className="w-full border-b-2 border-t-2 border-dashed border-[#d7ccc8] mt-3 py-2">
                    <tbody>
                      <tr>
                        <td className="text-left">
                          <p className="font-black text-[#5d4037] uppercase text-[10px] tracking-widest">Grand Total</p>
                          <p className="text-[9px] font-bold text-gray-400 leading-none">Net Payable Amount</p>
                        </td>
                        <td className="text-right font-black text-3xl text-green-700 pr-4">₹{(previewPrice.fullTotalPrice || 0).toLocaleString()}</td>

                      </tr>
                    </tbody>
                  </table>

                  {previewData.address && (
                    <div className="pt-2">
                      <span className="font-bold text-[#8d6e63] text-[9px] uppercase tracking-widest mb-1 block">Delivery Address</span>
                      <span className="font-bold text-[10px] text-[#3e2723] bg-[#f5f5f5] p-2 rounded-lg border border-[#d7ccc8] block truncate">{previewData.address}</span>
                    </div>
                  )}
                </div>


                <div className="mb-2 p-2 bg-red-50 border border-red-100 rounded-xl text-center">
                  <span className="text-[9px] font-black text-red-600 uppercase leading-none block">Note: Order will be confirmed once the amount paid.</span>
                </div>
                <p className="text-[10px] font-black text-amber-600 uppercase tracking-tighter italic opacity-80 text-center">Thank you for your order! ❤️</p>
              </div>

              <button
                onClick={() => setIsPreviewOpen(false)}
                className="w-full py-3 mt-3 rounded-xl font-black text-white bg-gradient-to-r from-[#8d6e63] to-[#5d4037] shadow-lg transition-transform hover:-translate-y-1 active:scale-95 uppercase tracking-widest text-xs"
              >
                Close Preview
              </button>
            </div>
          </div>
        );
      })()}

      {/* 🟢 NEW: SHIPPING LABEL MODAL (4x6 INCH STANDARD) */}
      {isShippingOpen && shippingOrder && (
        <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-3 sm:p-4 print:hidden backdrop-blur-sm" onClick={() => setIsShippingOpen(false)}>
          <div className="rounded-3xl shadow-2xl w-full max-w-xl bg-gray-100 flex flex-col max-h-[92dvh]" onClick={(e) => e.stopPropagation()}>

            <div className="p-4 flex justify-between bg-white border-b border-gray-200 rounded-t-3xl items-center">
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg sm:text-xl font-extrabold text-black">Shipping Label Preview</h2>
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-700 bg-purple-100 border border-purple-300 px-2.5 py-0.5 rounded-full">
                  4 × 6 Inch Standard
                </span>
              </div>
              <button onClick={() => setIsShippingOpen(false)} className="text-gray-500 hover:text-red-600 transition-colors bg-gray-100 p-2 rounded-full cursor-pointer"><X size={20} /></button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto overflow-x-auto flex-1 flex flex-col items-center justify-start bg-slate-200/80 custom-scrollbar">

              {/* 4x6 INCH LABEL CONTAINER */}
              <div
                id="shipping-label-content"
                className="bg-white text-black shadow-2xl border-2 border-gray-300 flex flex-col justify-between shrink-0"
                style={{
                  width: '4in',
                  height: '6in',
                  maxWidth: '100%',
                  padding: '0.22in',
                  boxSizing: 'border-box',
                  position: 'relative',
                  backgroundColor: '#ffffff',
                  fontFamily: SHIPPING_LABEL_FONT_FAMILY
                }}
              >
                {/* TOP SECTION: Recipient & Brand Logo */}
                <div>
                  <div className="flex justify-between items-start pb-3 border-b-2 border-black">
                    <div className="flex-1 pr-2">
                      <div className="inline-block bg-black text-white text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded mb-1.5">
                        STANDARD SHIPPING
                      </div>
                      <p className="font-black text-[12px] uppercase text-black tracking-[0.08em]">Shipping To:</p>
                      <p className="text-[16px] font-black text-black tracking-wide break-words max-w-[210px] leading-tight mt-0.5">
                        {shippingOrder.shippingName && String(shippingOrder.shippingName).trim() !== "" ? shippingOrder.shippingName : shippingOrder.name}
                      </p>
                      <p className="text-[14px] font-black mt-1 text-black">
                        📞 {formatPhoneNumber(shippingOrder.phone)}
                      </p>
                      {shippingOrder.address && String(shippingOrder.address).trim() !== "" && (
                        <p className="text-[12px] font-bold mt-1 text-black break-words max-w-[210px] leading-snug">
                          {shippingOrder.address}
                        </p>
                      )}
                    </div>
                    <div className="flex-shrink-0">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-gray-200 bg-white flex items-center justify-center p-1.5 shadow-sm">
                        <img
                          src={SHIPPING_LOGO_DATA_URL}
                          alt="Sabi Return Gifts"
                          loading="eager"
                          decoding="sync"
                          fetchPriority="high"
                          width="112"
                          height="112"
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = '/sabi-shipping-logo.jpg';
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* MIDDLE SECTION: Order / Package Details & Barcode */}
                  <div className="flex justify-between items-center py-2.5 border-b-2 border-black">
                    <div className="text-[11px] leading-tight space-y-0.5">
                      <p className="font-black text-black">
                        INVOICE NO: <span className="font-mono font-extrabold text-[12px]">{getSerial(shippingOrder.id)}</span>
                      </p>
                      <p className="font-extrabold text-black truncate max-w-[190px]" title={shippingOrder.chocolate}>
                        ITEM: {shippingOrder.chocolate}
                      </p>
                      <p className="font-black text-black">
                        QTY: <span className="font-black text-[12px]">{shippingOrder.count}</span>
                      </p>
                      <p className="font-extrabold text-black break-words max-w-[190px]" title={shippingOrder.name}>
                        CUSTOMER NAME: <span className="font-black">{shippingOrder.name || '-'}</span>
                      </p>
                    </div>
                    <div className="flex flex-col items-center shrink-0">
                      <img
                        src={`https://bwipjs-api.metafloor.com/?bcid=code128&text=${getSerial(shippingOrder.id)}&scale=2&height=10`}
                        alt="Barcode"
                        loading="lazy"
                        decoding="async"
                        height="40"
                        className="h-10 w-auto mix-blend-multiply"
                        crossOrigin="anonymous"
                      />
                      <p className="text-[8px] font-black mt-0.5 tracking-wider font-mono">{getSerial(shippingOrder.id)}</p>
                    </div>
                  </div>

                  {/* SENDER DETAILS */}
                  {(() => {
                    const senderDetails = getShippingSenderDetails(shippingOrder.orderType);
                    return (
                      <div className="pt-2.5 text-[12px] leading-snug space-y-0.5">
                        <p className="font-black text-[12px] uppercase text-black tracking-[0.08em]">Sender Details (From):</p>
                        <p className="font-black text-black text-[14px] pt-0.5">{senderDetails.senderName}</p>
                        <p className="font-bold text-black text-[12px] leading-snug">
                          No.2/35 ayyavupuram, 57th st street, West k.k.nagar, near pondicherry guest house
                        </p>
                        <p className="font-bold text-black text-[12px]">Chennai City South, TAMIL NADU - 600078</p>
                        <p className="font-black text-black text-[12.5px] pt-0.5">Phone: {senderDetails.senderPhone}</p>
                      </div>
                    );
                  })()}
                </div>

                {/* BOTTOM THANK-YOU, INSTAGRAM & FOOTER OF LABEL */}
                {(() => {
                  const footerBranding = getShippingFooterBranding(shippingOrder.orderType);
                  return (
                    <div className="w-full">
                      <div className="text-center pb-2">
                        <p className="flex items-center justify-center gap-1.5 text-[13px] font-black text-black leading-tight tracking-[0.01em]">
                          <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="#000000" aria-hidden="true">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                          </svg>
                          <span>{footerBranding.thankYouText}</span>
                        </p>
                        <p className="flex items-center justify-center gap-1.5 text-[13.5px] font-black text-black leading-tight mt-1 tracking-[0.01em]">
                          <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#000000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="2.5" y="2.5" width="19" height="19" rx="5" ry="5" />
                            <circle cx="12" cy="12" r="4.2" />
                            <circle cx="17.5" cy="6.5" r="1.2" fill="#000000" stroke="none" />
                          </svg>
                          <span>Instagram: {footerBranding.instagramHandle}</span>
                        </p>
                      </div>
                      <div className="border-t-2 border-dashed border-black pt-2 flex justify-between items-center text-[11px] font-black text-black uppercase tracking-[0.08em]">
                        <span>FRAGILE • HANDLE WITH CARE</span>
                        <span>STANDARD 4×6"</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

            </div>

            <div className="p-4 bg-white border-t border-gray-200 rounded-b-3xl flex flex-wrap justify-between items-center gap-3 shadow-[0_-5px_15px_rgba(0,0,0,0.05)] z-10">
              <span className="text-xs font-bold text-gray-500 hidden sm:inline">
                Label Format: <strong className="text-black font-black">4 × 6 Inch (1200×1800 px @ 300 DPI)</strong>
              </span>
              <div className="flex items-center gap-2.5 ml-auto">
                <button onClick={() => setIsShippingOpen(false)} className="px-5 py-2.5 rounded-xl font-bold border-2 border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors text-sm">
                  Close
                </button>
                <button onClick={handlePrintShipping} className="px-5 py-2.5 rounded-xl font-extrabold text-slate-800 bg-gray-100 hover:bg-gray-200 border border-gray-300 shadow-sm transition-all flex items-center gap-1.5 text-sm tracking-wide">
                  <Printer size={16} /> Print (4×6")
                </button>
                <button onClick={handleDownloadShipping} className="px-6 py-2.5 rounded-xl font-extrabold text-white bg-purple-600 hover:bg-purple-700 shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm tracking-wide">
                  <Download size={16} /> Download (4×6")
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 🟢 TRASH BIN MODAL */}
      {isTrashOpen && (
        <div
          className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md cursor-pointer"
          onClick={() => setIsTrashOpen(false)}
        >
          <div
            style={{ backgroundColor: '#0c1427', color: '#ffffff' }}
            className="rounded-3xl shadow-2xl w-full max-w-4xl p-4 sm:p-7 bg-[#0c1427] border border-white/20 overflow-y-auto max-h-[90dvh] relative flex flex-col gap-4 text-white cursor-default custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsTrashOpen(false)}
              className="absolute top-5 right-5 p-1 text-slate-300 hover:text-white rounded-full transition-colors cursor-pointer"
            >
              <X size={22} />
            </button>

            <div style={{ backgroundColor: '#131c2e' }} className="flex items-center gap-2.5 p-4 rounded-2xl bg-[#131c2e] border border-white/15 shadow-md">
              <Trash2 size={24} className="text-rose-400" />
              <h2 className="text-xl font-black text-amber-400 uppercase tracking-widest">Trash Bin</h2>
            </div>

            {/* Banner/Info message */}
            <div style={{ backgroundColor: '#131c2e' }} className="bg-[#131c2e] border border-amber-500/30 rounded-2xl p-4 flex items-start gap-3 shadow-md text-white text-xs">
              <span className="shrink-0 text-amber-400 font-bold text-base">ℹ️</span>
              <div>
                <p className="font-black text-amber-400 uppercase tracking-wider text-xs">Auto-Cleanup Policy</p>
                <p className="font-bold text-slate-300 mt-1">
                  All deleted orders are temporarily moved here. Items in the trash are automatically deleted forever after <strong className="text-amber-300 font-mono font-black">30 days</strong>.
                </p>
              </div>
            </div>

            {/* Trash Orders Table */}
            <div style={{ backgroundColor: '#131c2e' }} className="overflow-x-auto rounded-2xl border border-white/15 bg-[#131c2e] shadow-xl custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr style={{ backgroundColor: '#162035' }} className="bg-[#162035] text-amber-400 uppercase tracking-wider font-black text-xs border-b border-amber-500/30">
                    <th className="p-3.5 border-r border-white/10">Customer</th>
                    <th className="p-3.5 border-r border-white/10">Order Details</th>
                    <th className="p-3.5 border-r border-white/10">Deleted By</th>
                    <th className="p-3.5 text-center border-r border-white/10">Time Left</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {trashOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-amber-400 font-extrabold italic">
                        Trash is empty
                      </td>
                    </tr>
                  ) : (
                    trashOrders.map((order, idx) => {
                      const daysLeft = 30 - Math.ceil((Date.now() - (order.deletedAt || Date.now())) / (24 * 60 * 60 * 1000));
                      const isUrgent = daysLeft <= 5;
                      const daysLabel = daysLeft <= 0 ? "Expired" : `${daysLeft} days remaining`;

                      return (
                        <tr key={idx} className={`border-b border-white/5 text-xs transition-colors ${idx % 2 === 0 ? 'bg-[#0f172a]' : 'bg-[#131c2e]'} hover:bg-[#18243b]`}>
                          <td className="p-3.5 border-r border-white/5">
                            <div className="font-extrabold text-white text-sm">{order.name}</div>
                            <div className="text-slate-400 font-mono text-xs">{formatPhoneNumber(order.phone)}</div>
                          </td>
                          <td className="p-3.5 border-r border-white/5">
                            <div className="font-extrabold text-slate-200 text-xs">{order.chocolate || order.productName || "Product"}</div>
                            <div className="text-slate-400 mt-0.5">
                              Qty: <strong className="text-amber-300 font-mono font-black">{order.count}</strong> | Total: <strong className="text-emerald-300 font-mono font-black">₹{(order.totalOrderPrice || 0).toLocaleString()}</strong>
                            </div>
                          </td>
                          <td className="p-3.5 border-r border-white/5">
                            <div className="flex flex-col gap-1 items-start">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${order.deletedBy && (order.deletedBy.includes("Admin") || order.deletedBy === "Subash")
                                ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                                : "bg-purple-500/20 text-purple-300 border-purple-500/30"
                                }`}>
                                <User size={10} />
                                {order.deletedBy || "Unknown"}
                              </span>
                              {order.deletedAt && (
                                <div className="text-[10px] text-slate-400 font-mono font-bold mt-0.5">
                                  {new Date(order.deletedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-center border-r border-white/5">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${isUrgent
                              ? "bg-rose-500/20 text-rose-300 border-rose-500/30 animate-pulse"
                              : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                              }`}>
                              {daysLabel}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="flex gap-2 justify-end">
                              <button
                                onClick={() => handleRestoreTrashOrder(order)}
                                className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500 hover:text-black font-black uppercase text-[10px] transition-all cursor-pointer shadow-sm"
                                title="Restore Order"
                              >
                                Restore
                              </button>
                              <button
                                onClick={() => handleDeleteTrashOrderPermanently(order.fireId)}
                                className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 bg-rose-500/10 hover:bg-rose-600 hover:text-white font-black uppercase text-[10px] transition-all cursor-pointer shadow-sm"
                                title="Delete Permanently"
                              >
                                Delete Forever
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ backgroundColor: '#131c2e' }} className="pt-3 flex justify-end border-t border-white/10">
              <button
                onClick={() => setIsTrashOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md"
              >
                Close Trash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🟣 HISTORY MODAL */}
      {isHistoryOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-3 sm:p-4 print:hidden backdrop-blur-sm"
          onClick={() => setIsHistoryOpen(false)}
        >
          <div
            className="rounded-2xl shadow-2xl w-full max-w-4xl bg-[#0f172a] overflow-hidden border border-indigo-900/60 relative flex flex-col max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 border-b border-indigo-700/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
                  <History size={18} className="text-indigo-300" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-white tracking-tight">Platform History</h2>
                  <p className="text-xs text-indigo-300 font-medium">Live users & all platform changes</p>
                </div>
              </div>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-2 text-indigo-300 hover:bg-indigo-800/60 rounded-xl transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="flex shrink-0 bg-slate-900/80 border-b border-slate-700/60">
              <button
                onClick={() => setHistoryTab('users')}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold transition-all ${historyTab === 'users'
                  ? 'bg-indigo-600/20 text-indigo-300 border-b-2 border-indigo-400'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <User size={15} />
                Logged In Users
                <span className="ml-1 px-2 py-0.5 bg-indigo-500/20 text-indigo-300 rounded-full text-[10px] font-black">
                  {1 + employees.filter(e => e.status === 'Approved' && e.isLive && e.lastActive && (Date.now() - new Date(e.lastActive).getTime() < 90000)).length}
                </span>
              </button>
              <button
                onClick={() => setHistoryTab('activity')}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold transition-all ${historyTab === 'activity'
                  ? 'bg-indigo-600/20 text-indigo-300 border-b-2 border-indigo-400'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Clock size={15} />
                Change History
                <span className="ml-1 px-2 py-0.5 bg-indigo-500/20 text-indigo-300 rounded-full text-[10px] font-black">
                  {activityLogs.length}
                </span>
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">

              {/* === TAB 1: LOGGED IN USERS === */}
              {historyTab === 'users' && (
                <div className="p-6 space-y-4">
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-widest">Currently active on this platform</p>

                  {/* Admin Card */}
                  <div className="flex items-center gap-4 bg-gradient-to-r from-amber-900/30 to-amber-800/10 border border-amber-700/30 rounded-2xl p-4">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30 shrink-0">
                      <User size={20} className="text-amber-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-amber-200 text-base">Subash</span>
                        <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-black uppercase">Admin</span>
                        {role === 'Admin' && isLoggedIn && (
                          <span className="inline-flex items-center gap-1 text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black px-2 py-0.5 rounded-full uppercase animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Live
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 font-medium mt-0.5">Username: <span className="text-amber-300 font-bold">subash g</span></p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] text-slate-500 font-semibold">Role</p>
                      <p className="text-xs text-amber-300 font-black">Administrator</p>
                    </div>
                  </div>

                  {/* Approved Employees */}
                  {employees
                    .filter(e => e.status === 'Approved')
                    .map(emp => {
                      const isLive = emp.isLive && emp.lastActive && (Date.now() - new Date(emp.lastActive).getTime() < 90000);
                      return (
                        <div
                          key={emp.fireId}
                          className={`flex items-center gap-4 rounded-2xl p-4 border transition-all ${isLive
                            ? 'bg-gradient-to-r from-emerald-900/30 to-emerald-800/10 border-emerald-700/30'
                            : 'bg-slate-800/40 border-slate-700/40'
                            }`}
                        >
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${isLive ? 'bg-emerald-500/20 border-emerald-500/30' : 'bg-slate-700/50 border-slate-600/40'
                            }`}>
                            <User size={20} className={isLive ? 'text-emerald-400' : 'text-slate-500'} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`font-black text-base ${isLive ? 'text-emerald-200' : 'text-slate-400'}`}>{emp.name}</span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase border ${isLive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-slate-700/50 text-slate-500 border-slate-600/40'
                                }`}>Employee</span>
                              {isLive ? (
                                <span className="inline-flex items-center gap-1 text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black px-2 py-0.5 rounded-full uppercase animate-pulse">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Live
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[9px] bg-slate-700/50 text-slate-500 border border-slate-600/40 font-black px-2 py-0.5 rounded-full uppercase">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span> Offline
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-400 font-medium mt-0.5">Username: <span className={`font-bold ${isLive ? 'text-emerald-300' : 'text-slate-400'}`}>{emp.username}</span></p>
                            {emp.lastLoginAt && (
                              <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                                Last login: {new Date(emp.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[10px] text-slate-500 font-semibold">Status</p>
                            <p className={`text-xs font-black ${isLive ? 'text-emerald-400' : 'text-slate-500'}`}>{isLive ? 'Online' : 'Offline'}</p>
                          </div>
                        </div>
                      );
                    })}

                  {employees.filter(e => e.status === 'Approved').length === 0 && (
                    <div className="text-center py-8 text-slate-500 font-bold text-sm">
                      No approved employees yet.
                    </div>
                  )}
                </div>
              )}

              {/* === TAB 2: ACTIVITY LOG === */}
              {historyTab === 'activity' && (
                <div className="flex flex-col h-full">
                  {/* Filter Bar */}
                  <div className="px-6 py-3 bg-slate-900/60 border-b border-slate-700/40 flex items-center gap-2 shrink-0 flex-wrap">
                    <Filter size={13} className="text-slate-400" />
                    <span className="text-xs text-slate-400 font-bold mr-1">Module:</span>
                    {['All', 'Order Management (Chocolates)', 'Order Management (Products)', 'Inventories', 'Products', 'Chocolates', 'Employees', 'Daily Tasks', 'Trash Bin'].map(mod => (
                      <button
                        key={mod}
                        onClick={() => setHistoryModuleFilter(mod)}
                        className={`text-[10px] px-2.5 py-1 rounded-full font-bold border transition-all ${historyModuleFilter === mod
                          ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500/50'
                          : 'bg-slate-800/60 text-slate-400 border-slate-700/40 hover:text-slate-200'
                          }`}
                      >
                        {mod === 'All' ? 'All'
                          : mod === 'Order Management (Chocolates)' ? 'Choc Orders'
                            : mod === 'Order Management (Products)' ? 'Prod Orders'
                              : mod}
                      </button>
                    ))}
                  </div>

                  {/* Log Table */}
                  <div className="overflow-x-auto flex-1">
                    {activityLogs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                        <History size={40} className="mb-3 opacity-30" />
                        <p className="font-bold text-sm">No activity recorded yet</p>
                        <p className="text-xs mt-1 opacity-60">Actions on this platform will appear here</p>
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0">
                          <tr className="bg-slate-800/90 text-slate-400 uppercase tracking-widest text-[10px] font-black border-b border-slate-700/60">
                            <th className="px-4 py-3">#</th>
                            <th className="px-4 py-3">Action</th>
                            <th className="px-4 py-3">Module</th>
                            <th className="px-4 py-3">By</th>
                            <th className="px-4 py-3 whitespace-nowrap">Date & Time</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {activityLogs
                            .filter(log => historyModuleFilter === 'All' || log.module === historyModuleFilter)
                            .map((log, idx) => {
                              const actionLower = (log.action || '').toLowerCase();
                              const isAdd = actionLower.startsWith('added') || actionLower.startsWith('registered');
                              const isEdit = actionLower.startsWith('edited');
                              const isDelete = actionLower.startsWith('deleted') || actionLower.startsWith('permanently');
                              const isRestore = actionLower.startsWith('restored');
                              const actionColor = isAdd ? 'text-emerald-400' : isEdit ? 'text-amber-400' : isDelete ? 'text-red-400' : isRestore ? 'text-blue-400' : 'text-slate-300';
                              const actionBg = isAdd ? 'bg-emerald-500/10 border-emerald-500/20' : isEdit ? 'bg-amber-500/10 border-amber-500/20' : isDelete ? 'bg-red-500/10 border-red-500/20' : isRestore ? 'bg-blue-500/10 border-blue-500/20' : 'bg-slate-700/20 border-slate-600/20';
                              const dot = isAdd ? 'bg-emerald-400' : isEdit ? 'bg-amber-400' : isDelete ? 'bg-red-400' : isRestore ? 'bg-blue-400' : 'bg-slate-400';
                              return (
                                <tr key={log.fireId || idx} className="hover:bg-slate-800/40 transition-colors">
                                  <td className="px-4 py-3 text-slate-600 text-xs font-bold">{idx + 1}</td>
                                  <td className="px-4 py-3">
                                    <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-bold ${actionBg}`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${dot} shrink-0`}></span>
                                      <span className={actionColor}>{log.action || '—'}</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-[10px] text-slate-400 font-semibold">{log.module || '—'}</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${log.role === 'Admin' ? 'bg-amber-500/20' : 'bg-indigo-500/20'
                                        }`}>
                                        <User size={10} className={log.role === 'Admin' ? 'text-amber-400' : 'text-indigo-400'} />
                                      </div>
                                      <div>
                                        <p className={`text-xs font-black ${log.role === 'Admin' ? 'text-amber-300' : 'text-indigo-300'}`}>{log.username || log.performedBy || '—'}</p>
                                        <p className="text-[10px] text-slate-500 font-semibold">{log.role || '—'}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <p className="text-xs text-slate-300 font-bold">
                                      {log.timestamp ? new Date(log.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-right flex items-center justify-end gap-2">
                                    {(actionLower.startsWith('deleted order:') ||
                                      actionLower.startsWith('added new order:') ||
                                      actionLower.startsWith('added new product:') ||
                                      actionLower.startsWith('deleted product:') ||
                                      actionLower.startsWith('added chocolate:') ||
                                      actionLower.startsWith('deleted chocolate:')) && (
                                        <button
                                          onClick={() => handleUndoActivity(log)}
                                          className="p-1 text-indigo-400 hover:text-indigo-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1 font-bold text-[9px] uppercase border border-indigo-500/20 px-2 py-1 shadow-sm"
                                          title="Undo/Revert Action"
                                        >
                                          <RotateCcw size={10} /> Undo
                                        </button>
                                      )}
                                    <button
                                      onClick={async () => {
                                        const logToDelete = { ...log };
                                        const logFireId = log.fireId;
                                        delete (logToDelete as any).fireId;
                                        try {
                                          await deleteDoc(doc(db, "activity_logs", logFireId));
                                          toast.success("History log deleted", {
                                            action: {
                                              label: "Undo",
                                              onClick: async () => {
                                                await setDoc(doc(db, "activity_logs", logFireId), logToDelete);
                                                toast.success("History log restored!");
                                              }
                                            }
                                          });
                                        } catch (e) {
                                          toast.error("Failed to delete log entry");
                                        }
                                      }}
                                      className="p-1.5 text-slate-450 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                      title="Delete Log"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-slate-900/80 border-t border-slate-700/40 flex justify-between items-center shrink-0">
              <p className="text-xs text-slate-500 font-semibold">
                {activityLogs.length} total actions logged
              </p>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="px-5 py-2 rounded-xl font-bold text-xs text-slate-300 bg-slate-800/60 hover:bg-slate-700/60 border border-slate-700/40 transition-all active:scale-95"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 NEW: REPORT PREVIEW & DOWNLOAD MODAL */}
      {isReportPreviewOpen && (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm" onClick={() => setIsReportPreviewOpen(false)}>
          <div style={{ backgroundColor: '#0c1427', color: '#ffffff' }} className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden border border-white/20 text-white" onClick={(e) => e.stopPropagation()}>
            <div style={{ backgroundColor: '#131c2e' }} className="p-4 sm:p-5 border-b border-white/15 flex justify-between items-center bg-[#131c2e] shadow-md">
              <h2 className="text-xl sm:text-2xl font-black text-amber-400 uppercase tracking-widest">Sales Report Preview</h2>
              <button onClick={() => setIsReportPreviewOpen(false)} className="text-slate-300 hover:bg-red-950/60 hover:text-red-400 p-2 rounded-full transition-colors cursor-pointer"><X size={22} /></button>
            </div>

            <div id="final-report-document" style={{ backgroundColor: '#090e1a', color: '#ffffff' }} className="p-4 sm:p-8 overflow-auto bg-[#090e1a] flex-1 relative custom-scrollbar responsive-table-container">
              <div className="text-center mb-8">
                <h1 className="text-3xl font-black text-amber-400 uppercase tracking-wider drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]">Sabi Return Gifts</h1>
                <h2 className="text-lg font-extrabold text-slate-200 mt-1">Official Sales & Analytics Report</h2>
                {reportDateRange.start && reportDateRange.end ? (
                  <p className="text-xs font-bold text-slate-400 mt-1">Period: {formatToDisplayDate(reportDateRange.start)} to {formatToDisplayDate(reportDateRange.end)}</p>
                ) : (
                  <p className="text-xs font-bold text-slate-400 mt-1">Period: All Time Overview</p>
                )}

                {/* Inventory Filter Subtitle inside Report */}
                {reportInventoryFilter && (
                  <p className="text-xs font-black text-amber-300 uppercase tracking-widest mt-2 bg-amber-500/15 px-3.5 py-1 rounded-full border border-amber-500/30 inline-block mr-2">
                    Inventory: {reportInventoryFilter}
                  </p>
                )}

                {/* Dashboard Type Subtitle inside Report */}
                {reportDashboardFilter !== 'All' && (
                  <p className="text-xs font-black text-amber-300 uppercase tracking-widest mt-2 bg-amber-500/15 px-3.5 py-1 rounded-full border border-amber-500/30 inline-block">
                    Filter: {reportDashboardFilter === 'Dashboard 1' ? 'Chocolates Only' : 'Products Only'}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                <div className="border border-white/15 p-4 rounded-2xl bg-[#131c2e] text-center shadow-md">
                  <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Total Orders</p>
                  <p className="text-2xl font-black text-white font-mono mt-1">{reportData.filteredOrders.length}</p>
                </div>
                <div className="border border-white/15 p-4 rounded-2xl bg-[#131c2e] text-center shadow-md">
                  <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Items Sold</p>
                  <p className="text-2xl font-black text-white font-mono mt-1">{reportData.totalItems}</p>
                </div>
                <div className="border border-amber-500/30 p-4 rounded-2xl bg-[#131c2e] text-center shadow-md">
                  <p className="text-xs font-extrabold text-amber-400 uppercase tracking-wider">Total Revenue Generated</p>
                  <p className="text-2xl font-black text-amber-300 font-mono mt-1 drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]">₹{reportData.totalRev.toLocaleString()}</p>
                </div>
                <div className="border border-emerald-500/30 p-4 rounded-2xl bg-[#131c2e] text-center shadow-md">
                  <p className="text-xs font-extrabold text-emerald-400 uppercase tracking-wider">Total Profit</p>
                  <p className="text-2xl font-black text-emerald-300 font-mono mt-1 drop-shadow-[0_0_10px_rgba(16,185,129,0.4)]">₹{Math.round(reportData.totalProfit || 0).toLocaleString()}</p>
                </div>
              </div>

              <div className="mb-8">
                <h3 className="text-xl font-black text-amber-400 border-b border-white/15 pb-3 mb-5 tracking-wide uppercase flex items-center gap-2">
                  Top Selling {reportDashboardFilter === 'Dashboard 2' ? 'Products' : 'Chocolates'} Leaderboard
                </h3>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: '#162035' }} className="bg-[#162035] text-amber-400 text-xs font-black uppercase tracking-wider">
                      <th className="p-3.5 border border-white/10 w-16 text-center">Rank</th>
                      <th className="p-3.5 border border-white/10">Item Name</th>
                      <th className="p-3.5 border border-white/10 text-center w-36">Units Sold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.topChocs.map(([name, count], idx) => (
                      <tr key={idx} className={`border-b border-white/5 text-sm transition-colors ${idx % 2 === 0 ? 'bg-[#0f172a]' : 'bg-[#131c2e]'} hover:bg-[#18243b]`}>
                        <td className="p-3.5 border border-white/5 text-center font-black text-amber-400">#{idx + 1}</td>
                        <td className="p-3.5 border border-white/5 font-extrabold text-white">{name}</td>
                        <td className="p-3.5 border border-white/5 text-center font-mono font-black text-amber-300">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ backgroundColor: '#131c2e' }} className="p-4 border-t border-white/15 bg-[#131c2e] flex justify-end gap-4 shadow-2xl">
              <button onClick={() => setIsReportPreviewOpen(false)} className="px-6 py-2.5 rounded-xl font-extrabold border border-white/20 text-slate-300 hover:bg-white/10 hover:text-white transition-all cursor-pointer">Cancel</button>
              <button
                onClick={async () => {
                  const element = document.getElementById("final-report-document");
                  if (element) {
                    const html2canvas = (await import("html2canvas")).default;
                    const canvas = await html2canvas(element, { scale: 2, useCORS: true });
                    const link = document.createElement("a");
                    link.download = `Sabi_Sales_Report_${new Date().getTime()}.png`;
                    link.href = canvas.toDataURL("image/png");
                    link.click();
                  }
                }}
                className="px-6 py-2.5 rounded-xl font-black text-black bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 flex items-center gap-2 shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                <Download size={18} /> Download Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 NEW: REPORTS AUTHENTICATION MODAL */}
      {isReportsAuthModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-[110] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsReportsAuthModalOpen(false)}>
          <div
            style={{ backgroundColor: '#0c1427', color: '#ffffff' }}
            className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-sm border border-white/20 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-[#131c2e] to-[#090e1a] p-6 text-center relative border-b border-amber-500/30">
              <button type="button" onClick={() => setIsReportsAuthModalOpen(false)} className="absolute top-4 right-4 text-slate-300 hover:text-white transition-colors cursor-pointer"><X size={20} /></button>
              <div className="w-16 h-16 bg-[#162035] rounded-2xl mx-auto flex items-center justify-center shadow-md border border-amber-500/30 mb-3">
                <Lock size={26} className="text-amber-400" strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide uppercase">Enter Password</h2>
              <p className="text-amber-400/90 text-xs font-bold mt-1 tracking-widest uppercase">Restricted Reports Area</p>
            </div>

            <form onSubmit={handleReportsAuthSubmit} className="p-7 space-y-5 bg-[#090e1a]">
              {reportsAuthError && (
                <div className="bg-red-950/60 border-l-4 border-red-500 text-red-300 p-3 text-xs font-bold rounded-lg shadow-sm text-center animate-in zoom-in duration-200">
                  {reportsAuthError}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-2">Reports Password</label>
                  <input
                    type="password"
                    value={reportsPassword}
                    onChange={(e) => setReportsPassword(e.target.value)}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="w-full font-mono font-black text-center text-xl rounded-xl p-3 border border-white/20 focus:border-amber-400 bg-[#162035] text-white outline-none shadow-inner"
                    placeholder="••••"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-widest rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Lock size={18} /> Unlock Reports
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 PARETO ANALYSES AUTHENTICATION MODAL */}
      {isParetoAuthModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-[125] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsParetoAuthModalOpen(false)}>
          <div
            style={{ backgroundColor: '#0c1427', color: '#ffffff' }}
            className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-sm border border-amber-500/30 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-[#131c2e] to-[#090e1a] p-6 text-center relative border-b border-amber-500/30">
              <button type="button" onClick={() => setIsParetoAuthModalOpen(false)} className="absolute top-4 right-4 text-slate-300 hover:text-white transition-colors cursor-pointer"><X size={20} /></button>
              <div className="w-16 h-16 bg-[#162035] rounded-2xl mx-auto flex items-center justify-center shadow-md border border-amber-500/30 mb-3">
                <Lock size={26} className="text-amber-400" strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide uppercase">Enter Password</h2>
              <p className="text-amber-400/90 text-xs font-bold mt-1 tracking-widest uppercase">
                {activeTab === 'dashboard2' ? 'Dashboard 2 (Products) Pareto Access' : 'Dashboard 1 (Chocolates) Pareto Access'}
              </p>
            </div>

            <form onSubmit={handleParetoAuthSubmit} className="p-7 space-y-5 bg-[#090e1a]">
              {paretoAuthError && (
                <div className="bg-red-950/60 border-l-4 border-red-500 text-red-300 p-3 text-xs font-bold rounded-lg shadow-sm text-center animate-in zoom-in duration-200">
                  {paretoAuthError}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-2">Reports Password</label>
                  <input
                    type="password"
                    value={paretoAuthPassword}
                    onChange={(e) => setParetoAuthPassword(e.target.value)}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="w-full font-mono font-black text-center text-xl rounded-xl p-3 border border-white/20 focus:border-amber-400 bg-[#162035] text-white outline-none shadow-inner"
                    placeholder="••••"
                    autoFocus
                    required
                  />
                  <p className="text-[10px] text-slate-400 text-center mt-1.5 font-medium">
                    (Password can be changed in Reports Password section)
                  </p>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black uppercase tracking-widest rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Lock size={18} /> Unlock Pareto Analyses
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 PARETO ANALYSES POPUP MODAL (LAZY LOADED ON DEMAND) */}
      {isParetoModalOpen && (
        <Suspense fallback={null}>
          <ParetoAnalysisModal
            isOpen={isParetoModalOpen}
            onClose={() => setIsParetoModalOpen(false)}
            orders={orders}
            initialDateType={revenueDateType}
            initialRole={roleFilter !== 'All' ? roleFilter : 'All'}
            initialType={tableTypeFilter !== 'All' ? tableTypeFilter : 'All'}
            initialDashboard={activeTab === 'dashboard2' ? 'Dashboard 2' : 'Dashboard 1'}
            initialInventory={activeTab === 'reports' ? reportInventoryFilter : (activeTab === 'dashboard1' && d1InventoryFilter !== 'All' ? d1InventoryFilter : 'Inventory 1')}
            inventoriesList={inventoriesList}
            customPricesMap={customPricesMap}
            managedChocPricesMap={managedChocPricesMap}
            orderTypes={orderTypes}
          />
        </Suspense>
      )}

      {/* 🟢 NEW: HISTORY AUTHENTICATION MODAL */}
      {isHistoryAuthModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-[110] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsHistoryAuthModalOpen(false)}>
          <div
            className="bg-[#fffcf9] rounded-[2rem] shadow-2xl w-full max-w-sm border-2 border-indigo-100 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-indigo-700 to-indigo-900 p-6 text-center relative border-b-4 border-indigo-950">
              <button type="button" onClick={() => setIsHistoryAuthModalOpen(false)} className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"><X size={20} /></button>
              <div className="w-16 h-16 bg-[#fffcf9] rounded-full mx-auto flex items-center justify-center shadow-inner mb-3">
                <Lock size={28} className="text-indigo-800" strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide">Enter Password</h2>
              <p className="text-indigo-200/80 text-xs font-bold mt-1 tracking-widest uppercase">Restricted History Area</p>
            </div>

            <form onSubmit={handleHistoryAuthSubmit} className="p-7 space-y-5">
              {historyAuthError && (
                <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 text-sm font-bold rounded shadow-sm text-center animate-in zoom-in duration-200">
                  {historyAuthError}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black text-indigo-900 uppercase tracking-wider mb-1.5">History Password</label>
                  <input
                    type="password"
                    value={historyPassword}
                    onChange={(e) => setHistoryPassword(e.target.value)}
                    className="w-full font-bold text-center text-lg rounded-xl p-3 border-2 border-indigo-200 focus:border-indigo-600 bg-white text-black outline-none shadow-inner"
                    placeholder="••••"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl border-b-4 border-indigo-900 active:border-b-0 hover:-translate-y-0.5 active:translate-y-1 transition-all shadow-md uppercase tracking-wider text-xs"
              >
                Access History
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 NEW: PASSCODE SETTINGS MODAL */}
      {isPasscodeSettingsOpen && (
        <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsPasscodeSettingsOpen(false)}>
          <div
            className="bg-[#fffcf9] rounded-[2rem] shadow-2xl w-full max-w-sm border-2 border-indigo-100 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-indigo-700 to-indigo-900 p-6 text-center relative border-b-4 border-indigo-950">
              <button type="button" onClick={() => setIsPasscodeSettingsOpen(false)} className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"><X size={20} /></button>
              <div className="w-16 h-16 bg-[#fffcf9] rounded-full mx-auto flex items-center justify-center shadow-inner mb-3">
                <Lock size={28} className="text-indigo-800" strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide">Passcode Settings</h2>
              <p className="text-indigo-200/80 text-xs font-bold mt-1 tracking-widest uppercase">Security Controls</p>
            </div>

            <div className="p-7 space-y-6">
              {/* Reports Passcode Input */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-indigo-900 uppercase tracking-wider mb-1">Reports Passcode</label>
                <input
                  type="text"
                  value={tempReportsPasscode}
                  onChange={(e) => setTempReportsPasscode(e.target.value.trim())}
                  className="w-full font-bold text-center text-lg rounded-xl p-2.5 border-2 border-indigo-100 focus:border-indigo-600 bg-white text-black outline-none shadow-inner"
                  placeholder="e.g. 963"
                  required
                />
                <p className="text-[10px] text-slate-500 font-semibold mt-1">Current Passcode: <span className="font-bold text-indigo-700">{reportsPasscode}</span></p>
              </div>

              {/* History Passcode Input */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-indigo-900 uppercase tracking-wider mb-1">History Passcode</label>
                <input
                  type="text"
                  value={tempHistoryPasscode}
                  onChange={(e) => setTempHistoryPasscode(e.target.value.trim())}
                  className="w-full font-bold text-center text-lg rounded-xl p-2.5 border-2 border-indigo-100 focus:border-indigo-600 bg-white text-black outline-none shadow-inner"
                  placeholder="e.g. 852"
                  required
                />
                <p className="text-[10px] text-slate-500 font-semibold mt-1">Current Passcode: <span className="font-bold text-indigo-700">{historyPasscode}</span></p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasscodeSettingsOpen(false)}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 active:scale-95 rounded-xl transition-all border border-slate-200 shadow-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!tempReportsPasscode || !tempHistoryPasscode) {
                      toast.error("Passcodes cannot be empty!");
                      return;
                    }
                    try {
                      const passcodeRef = doc(db, 'daily_tasks_board', 'passcodes');
                      await setDoc(passcodeRef, {
                        reports: tempReportsPasscode,
                        history: tempHistoryPasscode
                      });
                      toast.success("Passcodes updated successfully!");
                      setIsPasscodeSettingsOpen(false);
                    } catch (err) {
                      console.error("Failed to save passcodes:", err);
                      toast.error("Failed to update passcodes");
                    }
                  }}
                  className="flex-1 py-3 text-xs font-black text-black bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-xl transition-all shadow-lg"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 NEW: ADMIN AUTHENTICATION MODAL */}
      {isAdminAuthModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-[110] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsAdminAuthModalOpen(false)}>
          <div
            style={{ backgroundColor: '#0c1427', color: '#ffffff' }}
            className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-sm border border-white/20 overflow-hidden transform transition-all text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-[#131c2e] to-[#090e1a] p-6 text-center relative border-b border-amber-500/30">
              <button type="button" onClick={() => setIsAdminAuthModalOpen(false)} className="absolute top-4 right-4 text-slate-300 hover:text-white transition-colors cursor-pointer"><X size={20} /></button>
              <div className="w-16 h-16 bg-[#162035] rounded-2xl mx-auto flex items-center justify-center shadow-md border border-amber-500/30 mb-3">
                <User size={26} className="text-amber-400" strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide uppercase">Login</h2>
              <p className="text-amber-400/90 text-xs font-bold mt-1 tracking-widest uppercase">Restricted Analytics Area</p>
            </div>

            <form onSubmit={handleAdminLogin} className="p-7 space-y-5 bg-[#090e1a]">
              {authError && (
                <div className="bg-red-950/60 border-l-4 border-red-500 text-red-300 p-3 text-xs font-bold rounded-lg shadow-sm text-center animate-in zoom-in duration-200">
                  {authError}
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 text-amber-400" size={18} />
                  <input
                    type="password"
                    required
                    value={adminCreds.password}
                    onChange={(e) => setAdminCreds({ ...adminCreds, password: e.target.value })}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="w-full pl-10 pr-4 py-3 bg-[#162035] border border-white/20 rounded-xl outline-none focus:border-amber-400 font-bold text-white transition-colors placeholder-slate-400"
                    placeholder="Enter Password"
                  />
                </div>
              </div>

              <button type="submit" className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-widest rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 mt-4">
                <Lock size={18} /> Login securely
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🟢 NEW: EMPLOYEE APPROVAL MODAL */}
      {showApprovalPanel && (
        <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowApprovalPanel(false)}>
          <div style={{ backgroundColor: '#0c1427', color: '#ffffff' }} className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-2xl border border-white/20 overflow-hidden flex flex-col max-h-[80vh] text-white" onClick={(e) => e.stopPropagation()}>
            <div style={{ backgroundColor: '#131c2e' }} className="p-6 border-b border-white/15 flex justify-between items-center bg-[#131c2e] shadow-md">
              <h2 className="text-xl font-black text-amber-400 flex items-center gap-2 uppercase tracking-wide"><Lock className="text-amber-400" /> Approvals</h2>
              <button onClick={() => setShowApprovalPanel(false)} className="text-slate-300 hover:text-white p-1 rounded-full cursor-pointer transition-colors"><X size={22} /></button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-8 bg-[#090e1a] custom-scrollbar">
              {/* SECTION 1: PENDING REQUESTS */}
              <div>
                <h3 className="text-xs font-black text-amber-400 uppercase tracking-widest mb-3 pb-2 border-b border-white/10 flex items-center justify-between">
                  <span>Pending Requests ({employees.filter(e => e.status === 'Pending').length})</span>
                </h3>
                {employees.filter(e => e.status === 'Pending').length === 0 ? (
                  <div className="bg-[#131c2e] p-5 rounded-2xl border border-dashed border-amber-500/30 text-center text-amber-300 font-extrabold text-sm">
                    No pending requests.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {employees.filter(e => e.status === 'Pending').map(emp => (
                      <div key={emp.fireId} className="bg-[#131c2e] p-4 rounded-2xl border border-white/10 shadow-md flex justify-between items-center">
                        <div>
                          <p className="font-extrabold text-white text-base">{emp.name}</p>
                          <p className="text-xs font-bold text-slate-300 mt-0.5">Username: <span className="text-amber-300 font-mono">{emp.username}</span> | Password: <span className="text-amber-300 font-mono">{emp.password}</span></p>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={async () => { await updateDoc(doc(db, "employees", emp.fireId), { status: 'Approved' }); logActivity(`Approved Employee: ${emp.name} (@${emp.username})`, 'Employees'); }} className="px-3.5 py-1.5 text-xs bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-extrabold rounded-xl transition-colors border border-emerald-500/40 cursor-pointer">Accept</button>
                          <button onClick={async () => { await updateDoc(doc(db, "employees", emp.fireId), { status: 'Declined' }); logActivity(`Declined Employee: ${emp.name} (@${emp.username})`, 'Employees'); }} className="px-3.5 py-1.5 text-xs bg-red-950/40 hover:bg-red-900/60 text-red-400 font-extrabold rounded-xl transition-colors border border-red-500/30 cursor-pointer">Decline</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION 2: APPROVED EMPLOYEES */}
              <div>
                <h3 className="text-xs font-black text-emerald-400 uppercase tracking-widest mb-3 pb-2 border-b border-white/10 flex items-center justify-between">
                  <span>Approved Employees ({employees.filter(e => e.status === 'Approved').length})</span>
                </h3>
                {employees.filter(e => e.status === 'Approved').length === 0 ? (
                  <div className="bg-[#131c2e] p-5 rounded-2xl border border-dashed border-emerald-500/30 text-center text-emerald-300 font-extrabold text-sm">
                    No approved employees yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {employees.filter(e => e.status === 'Approved').map(emp => {
                      const isLive = emp.isLive && emp.lastActive && (Date.now() - new Date(emp.lastActive).getTime() < 90000);
                      return (
                        <div key={emp.fireId} className="bg-[#131c2e] p-4 rounded-2xl border border-white/10 shadow-md flex justify-between items-center">
                          <div>
                            <p className="font-extrabold text-white text-base">{emp.name}</p>
                            <p className="text-xs font-bold text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                              <span>Username: <span className="text-amber-300 font-mono">{emp.username}</span></span>
                              <span className="text-slate-500">|</span>
                              <span>Password: <span className="text-amber-300 font-mono">{emp.password}</span></span>
                              {isLive && (
                                <span className="inline-flex items-center gap-1 text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-black px-2 py-0.5 rounded-full uppercase tracking-wider animate-pulse">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Live
                                </span>
                              )}
                            </p>
                            {emp.lastLoginAt && (
                              <p className="text-[10px] font-extrabold text-slate-400 mt-1">
                                Last login: {new Date(emp.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <button onClick={async () => { await updateDoc(doc(db, "employees", emp.fireId), { status: 'Declined', isLive: false }); logActivity(`Revoked Access: ${emp.name} (@${emp.username})`, 'Employees'); }} className="px-3.5 py-1.5 text-xs bg-red-950/40 hover:bg-red-900/60 text-red-400 font-extrabold rounded-xl transition-colors border border-red-500/30 cursor-pointer">Revoke Access</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 MANAGED CHOCOLATES & ORDER TYPES MODAL (ANALYTICS AREA) */}
      {isAnalyticsModalOpen && (
        <div
          className="fixed inset-0 bg-black/80 z-[150] flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => {
            setIsAnalyticsModalOpen(false);
            setEditChocId(null);
            setNewChocForm({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
            setEditOrderTypeId(null);
            setNewOrderTypeName("");
          }}
        >
          <div
            style={{ backgroundColor: '#0c1427', color: '#ffffff' }}
            className="rounded-3xl shadow-2xl w-full max-w-4xl p-5 sm:p-6 md:p-7 bg-[#0c1427] border border-white/20 flex flex-col max-h-[88vh] my-auto text-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header with Tab Navigation */}
            <div
              style={{ backgroundColor: '#131c2e' }}
              className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-white/15 p-4 rounded-2xl bg-[#131c2e] shadow-md shrink-0"
            >
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-black text-amber-400 flex items-center gap-2.5 uppercase tracking-widest">
                  {analyticsActiveTab === 'chocolates' ? (
                    <>
                      <TrendingUp size={24} className="text-amber-400" />
                      <span>Chocolate Master Analytics</span>
                    </>
                  ) : analyticsActiveTab === 'locations' ? (
                    <>
                      <MapPin size={24} className="text-amber-400" />
                      <span>Locations Management</span>
                    </>
                  ) : analyticsActiveTab === 'users' ? (
                    <>
                      <UserCheck size={24} className="text-amber-400" />
                      <span>Approved Users Default Settings</span>
                    </>
                  ) : (
                    <>
                      <Tag size={24} className="text-amber-400" />
                      <span>Order Types Management</span>
                    </>
                  )}
                </h2>

                {/* Sub-Tabs Switcher */}
                <div className="flex flex-wrap bg-[#090e1a] p-1 rounded-xl border border-white/10 shadow-inner gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAnalyticsActiveTab('order_types');
                      setEditChocId(null);
                      setNewChocForm({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
                      setEditLocationId(null);
                      setNewLocationName("");
                      setEditOrderRoleId(null);
                      setNewOrderRoleName("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      analyticsActiveTab === 'order_types'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black shadow-md'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Tag size={14} />
                    <span>Order Types</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${analyticsActiveTab === 'order_types' ? 'bg-black/20 text-black' : 'bg-white/10 text-slate-300'}`}>
                      {orderTypes.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnalyticsActiveTab('chocolates');
                      setEditOrderTypeId(null);
                      setNewOrderTypeName("");
                      setEditLocationId(null);
                      setNewLocationName("");
                      setEditOrderRoleId(null);
                      setNewOrderRoleName("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      analyticsActiveTab === 'chocolates'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black shadow-md'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span>🍫 Chocolates</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${analyticsActiveTab === 'chocolates' ? 'bg-black/20 text-black' : 'bg-white/10 text-slate-300'}`}>
                      {managedChocolates.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnalyticsActiveTab('locations');
                      setEditOrderTypeId(null);
                      setNewOrderTypeName("");
                      setEditChocId(null);
                      setEditOrderRoleId(null);
                      setNewOrderRoleName("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      analyticsActiveTab === 'locations'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black shadow-md'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <MapPin size={14} />
                    <span>Locations</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${analyticsActiveTab === 'locations' ? 'bg-black/20 text-black' : 'bg-white/10 text-slate-300'}`}>
                      {locations.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnalyticsActiveTab('users');
                      setEditOrderTypeId(null);
                      setNewOrderTypeName("");
                      setEditChocId(null);
                      setEditLocationId(null);
                      setNewLocationName("");
                      setEditOrderRoleId(null);
                      setNewOrderRoleName("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      analyticsActiveTab === 'users'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black shadow-md'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <UserCheck size={14} />
                    <span>User Name</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${analyticsActiveTab === 'users' ? 'bg-black/20 text-black' : 'bg-white/10 text-slate-300'}`}>
                      {approvedEmployees.length}
                    </span>
                  </button>
                </div>
              </div>

              <button
                onClick={() => {
                  setIsAnalyticsModalOpen(false);
                  setEditChocId(null);
                  setNewChocForm({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
                  setEditOrderTypeId(null);
                  setNewOrderTypeName("");
                }}
                className="text-slate-300 hover:text-white p-1 rounded-full cursor-pointer transition-colors self-end sm:self-center"
              >
                <X size={24} />
              </button>
            </div>

            {/* TAB 1: CHOCOLATES MANAGEMENT */}
            {analyticsActiveTab === 'chocolates' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 overflow-hidden">
                {/* Form Section */}
                <div style={{ backgroundColor: '#131c2e' }} className="bg-[#131c2e] p-6 rounded-3xl border border-white/10 shadow-lg h-fit text-white">
                  <h3 className="text-lg font-black text-amber-400 mb-4 flex items-center gap-2 uppercase tracking-wider">
                    <Plus size={18} /> {editChocId ? 'Edit Chocolate' : 'Add New Chocolate'}
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const existingChoc = editChocId ? managedChocolates.find(c => c.fireId === editChocId) : null;
                      const data = {
                        name: newChocForm.name,
                        retailPrice: Number(newChocForm.retailPrice),
                        wholesalePrice: parseFloat(newChocForm.wholesalePrice) || 0,
                        costPrice: existingChoc ? (existingChoc.costPrice || 0) : 0,
                        stickerPrice: parseFloat(newChocForm.stickerPrice) !== undefined ? parseFloat(newChocForm.stickerPrice) : 1.5,
                        displayOrder: newChocForm.displayOrder !== "" ? Number(newChocForm.displayOrder) : ""
                      };
                      if (editChocId) {
                        await updateDoc(doc(db, "managed_chocolates", editChocId), data);
                        logActivity(`Edited Chocolate: ${newChocForm.name} (R:₹${newChocForm.retailPrice} W:₹${newChocForm.wholesalePrice})`, 'Chocolates');
                        setEditChocId(null);
                      } else {
                        await addDoc(collection(db, "managed_chocolates"), data);
                        logActivity(`Added Chocolate: ${newChocForm.name} (R:₹${newChocForm.retailPrice} W:₹${newChocForm.wholesalePrice})`, 'Chocolates');
                      }
                      setNewChocForm({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1">Chocolate Name</label>
                      <input
                        required
                        type="text"
                        value={newChocForm.name}
                        onChange={(e) => setNewChocForm({ ...newChocForm, name: e.target.value })}
                        style={{ backgroundColor: '#162035', color: '#ffffff' }}
                        className="w-full font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner"
                        placeholder="Eg. Munch"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1">Wholesale Price</label>
                        <input
                          required
                          type="number"
                          step="any"
                          value={newChocForm.wholesalePrice}
                          onChange={(e) => setNewChocForm({ ...newChocForm, wholesalePrice: e.target.value })}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner"
                          placeholder="Eg. 18.50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1">Retail Price</label>
                        <input
                          required
                          type="number"
                          value={newChocForm.retailPrice}
                          onChange={(e) => setNewChocForm({ ...newChocForm, retailPrice: e.target.value })}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner"
                          placeholder="Eg. 20"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1">Sticker Price</label>
                        <input
                          required
                          type="number"
                          step="any"
                          value={newChocForm.stickerPrice}
                          onChange={(e) => setNewChocForm({ ...newChocForm, stickerPrice: e.target.value })}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner"
                          placeholder="Eg. 1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1">Display Order</label>
                        <input
                          type="number"
                          min="1"
                          value={newChocForm.displayOrder}
                          onChange={(e) => setNewChocForm({ ...newChocForm, displayOrder: e.target.value })}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner"
                          placeholder="Eg. 1"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-widest rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      {editChocId ? 'Update Item' : 'Add to List'}
                    </button>

                    {editChocId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditChocId(null);
                          setNewChocForm({ name: "", retailPrice: "", wholesalePrice: "", stickerPrice: "1.5", displayOrder: "" });
                        }}
                        className="w-full py-2 text-slate-400 hover:text-white font-extrabold text-xs cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </form>
                </div>

                {/* List Section */}
                <div className="md:col-span-2 overflow-auto custom-scrollbar pr-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {managedChocolates.length === 0 ? (
                      <div className="col-span-full p-8 text-center bg-[#131c2e] rounded-2xl border border-white/10">
                        <TrendingUp size={36} className="text-amber-400 mx-auto mb-2 opacity-60" />
                        <p className="text-slate-200 font-extrabold text-sm">No managed chocolates found.</p>
                        <p className="text-slate-400 text-xs mt-1">Use the form on the left to add chocolates with retail and wholesale prices.</p>
                      </div>
                    ) : (
                      managedChocolates.map((choc) => (
                        <div
                          key={choc.fireId}
                          style={{ backgroundColor: '#131c2e' }}
                          className="bg-[#131c2e] p-4 rounded-2xl border border-white/10 shadow-md flex justify-between items-center group hover:border-amber-500/40 transition-all"
                        >
                          <div>
                            <p className="font-extrabold text-white text-base">{choc.name}</p>
                            <div className="flex flex-wrap gap-2 mt-1.5">
                              <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full font-extrabold">W: ₹{choc.wholesalePrice || choc.price}</span>
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-extrabold">R: ₹{choc.retailPrice || choc.price}</span>
                              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-0.5 rounded-full font-extrabold">S: ₹{choc.stickerPrice !== undefined ? choc.stickerPrice : (choc.costPrice !== undefined ? choc.costPrice : 1.5)}</span>
                              {choc.displayOrder !== undefined && choc.displayOrder !== null && choc.displayOrder !== "" && (
                                <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2.5 py-0.5 rounded-full font-extrabold">Order: {choc.displayOrder}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => {
                                setEditChocId(choc.fireId);
                                setNewChocForm({
                                  name: choc.name,
                                  retailPrice: (choc.retailPrice || choc.price || "").toString(),
                                  wholesalePrice: (choc.wholesalePrice || choc.price || "").toString(),
                                  stickerPrice: (choc.stickerPrice !== undefined ? choc.stickerPrice : (choc.costPrice !== undefined ? choc.costPrice : 1.5)).toString(),
                                  displayOrder: (choc.displayOrder !== undefined && choc.displayOrder !== null ? choc.displayOrder : "").toString()
                                });
                              }}
                              className="p-2 text-blue-400 hover:bg-blue-950/60 rounded-xl transition-colors cursor-pointer"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() => handleDeleteChocClick(choc)}
                              className="p-2 text-rose-400 hover:bg-red-950/60 rounded-xl transition-colors cursor-pointer"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ORDER TYPES MANAGEMENT */}
            {analyticsActiveTab === 'order_types' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 overflow-y-auto custom-scrollbar p-0.5">
                {/* Left Form Panel: Add / Edit Order Type */}
                <div style={{ backgroundColor: '#131c2e' }} className="lg:col-span-5 h-fit bg-[#131c2e] p-5 sm:p-6 rounded-3xl border border-white/10 shadow-xl text-white">
                  <div>
                    <div className="flex items-center gap-2.5 pb-3 border-b border-white/10 mb-4">
                      <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-black border border-amber-400/30">
                        {editOrderTypeId ? <Pencil size={16} /> : <Plus size={16} />}
                      </div>
                      <div>
                        <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                          {editOrderTypeId ? 'Edit Order Type' : 'Add New Order Type'}
                        </h3>
                        <p className="text-[11px] text-slate-400 font-medium">Create and customize order categories</p>
                      </div>
                    </div>

                    <form onSubmit={handleAddOrderType} className="space-y-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                          <span>Order Type Name</span>
                          {editOrderTypeId && <span className="text-amber-400 text-[10px] font-bold">Editing active item</span>}
                        </label>
                        <input
                          required
                          type="text"
                          value={newOrderTypeName}
                          onChange={(e) => setNewOrderTypeName(e.target.value)}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3.5 outline-none border border-white/20 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 bg-[#162035] text-white placeholder-slate-400 shadow-inner text-sm transition-all"
                          placeholder="e.g. Sabi, Thaaru, Corporate, Custom..."
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-wider rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 text-xs sm:text-sm"
                      >
                        {editOrderTypeId ? <CheckCircle2 size={18} /> : <Plus size={18} />}
                        <span>{editOrderTypeId ? 'Update Order Type' : 'Add Order Type'}</span>
                      </button>

                      {editOrderTypeId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditOrderTypeId(null);
                            setNewOrderTypeName("");
                          }}
                          className="w-full py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl font-bold text-xs cursor-pointer transition-colors"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </form>
                  </div>
                </div>

                {/* Right Panel: Active Order Types List */}
                <div style={{ backgroundColor: '#131c2e' }} className="lg:col-span-7 bg-[#131c2e] p-5 sm:p-6 rounded-3xl border border-white/10 shadow-xl flex flex-col justify-between text-white overflow-hidden">
                  <div className="flex-1 flex flex-col">
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/10 mb-4">
                      <div className="flex items-center gap-2">
                        <Tag size={18} className="text-amber-400" />
                        <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                          Active Order Types
                        </h3>
                        <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[11px] font-black px-2 py-0.5 rounded-full">
                          {orderTypes.length}
                        </span>
                      </div>
                      <span className="text-xs font-black text-slate-300 bg-[#090e1a] px-3 py-1 rounded-xl border border-white/10">
                        Total Orders: <strong className="text-amber-400 font-mono font-black">{orders.length}</strong>
                      </span>
                    </div>

                    {/* Order Types Cards List */}
                    <div className="space-y-2.5 overflow-y-auto custom-scrollbar max-h-[330px] pr-1 flex-1">
                      {orderTypes.length === 0 ? (
                        <div className="p-8 text-center bg-[#090e1a]/50 rounded-2xl border border-dashed border-white/10 my-auto">
                          <Tag size={36} className="text-amber-400 mx-auto mb-2 opacity-60" />
                          <p className="text-slate-200 font-extrabold text-sm">No custom order types found.</p>
                          <p className="text-slate-400 text-xs mt-1">Use the form on the left to add order types like Sabi, Thaaru, Corporate, etc.</p>
                        </div>
                      ) : (
                        orderTypes.map((ot, idx) => {
                          const otName = getOrderTypeName(ot) || `Order Type ${idx + 1}`;
                          const otId = getOrderTypeId(ot, idx);
                          const countForType = orders.filter((o: any) => doesOrderMatchOrderType(o, otName)).length;
                          const sharePct = orders.length > 0 ? Math.round((countForType / orders.length) * 100) : 0;
                          const isBeingEdited = editOrderTypeId === otId || editOrderTypeId === otName;

                          return (
                            <div
                              key={otId}
                              className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 group shadow-md ${
                                isBeingEdited
                                  ? 'bg-[#18233a] border-amber-400 ring-2 ring-amber-400/30'
                                  : 'bg-[#0f172a] hover:bg-[#162238] border-white/10 hover:border-amber-400/40'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${
                                  isBeingEdited ? 'bg-amber-400 text-black font-black' : 'bg-amber-500/15 border border-amber-500/30 text-amber-400'
                                }`}>
                                  <Tag size={18} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <p className="font-black text-white text-sm sm:text-base truncate">{otName}</p>
                                    {isBeingEdited && (
                                      <span className="text-[9px] bg-amber-400 text-black px-1.5 py-0.5 rounded font-black uppercase tracking-wider">
                                        Editing
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-black">
                                      {countForType} {countForType === 1 ? 'Order' : 'Orders'}
                                    </span>
                                    {orders.length > 0 && (
                                      <span className="text-[10px] text-slate-400 font-bold">
                                        • {sharePct}% share
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  title={`Edit "${otName}"`}
                                  onClick={() => {
                                    setEditOrderTypeId(otId);
                                    setNewOrderTypeName(otName);
                                  }}
                                  className="p-2 text-blue-400 hover:text-white hover:bg-blue-600/80 rounded-xl transition-colors cursor-pointer"
                                >
                                  <Pencil size={15} />
                                </button>

                                <button
                                  type="button"
                                  title={`Delete "${otName}"`}
                                  onClick={() => handleDeleteOrderType(ot)}
                                  className="p-2 text-rose-400 hover:text-white hover:bg-rose-600/80 rounded-xl transition-colors cursor-pointer"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right Panel Footer Status */}
                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-slate-400">
                    <span>Configured Types: <strong className="text-white">{orderTypes.length}</strong></span>
                    <span>Status: <strong className="text-emerald-400">Synced to Cloud</strong></span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LOCATIONS MANAGEMENT */}
            {analyticsActiveTab === 'locations' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 overflow-y-auto custom-scrollbar p-0.5">
                {/* Left Form Panel: Add / Edit Location */}
                <div style={{ backgroundColor: '#131c2e' }} className="lg:col-span-5 h-fit bg-[#131c2e] p-5 sm:p-6 rounded-3xl border border-white/10 shadow-xl text-white">
                  <div>
                    <div className="flex items-center gap-2.5 pb-3 border-b border-white/10 mb-4">
                      <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-black border border-amber-400/30">
                        {editLocationId ? <Pencil size={16} /> : <Plus size={16} />}
                      </div>
                      <div>
                        <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                          {editLocationId ? 'Edit Location' : 'Add New Location'}
                        </h3>
                        <p className="text-[11px] text-slate-400 font-medium">Create and customize delivery locations</p>
                      </div>
                    </div>

                    <form onSubmit={handleAddLocation} className="space-y-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                          <span>Location Name</span>
                          {editLocationId && <span className="text-amber-400 text-[10px] font-bold">Editing active item</span>}
                        </label>
                        <input
                          required
                          type="text"
                          value={newLocationName}
                          onChange={(e) => setNewLocationName(e.target.value)}
                          style={{ backgroundColor: '#162035', color: '#ffffff' }}
                          className="w-full font-bold rounded-xl p-3.5 outline-none border border-white/20 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 bg-[#162035] text-white placeholder-slate-400 shadow-inner text-sm transition-all"
                          placeholder="e.g. Andhra, Coimbatore, Bangalore, Madurai..."
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-wider rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 text-xs sm:text-sm"
                      >
                        {editLocationId ? <CheckCircle2 size={18} /> : <Plus size={18} />}
                        <span>{editLocationId ? 'Update Location' : 'Add Location'}</span>
                      </button>

                      {editLocationId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditLocationId(null);
                            setNewLocationName("");
                          }}
                          className="w-full py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl font-bold text-xs cursor-pointer transition-colors"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </form>
                  </div>
                </div>

                {/* Right Panel: Active Locations List */}
                <div style={{ backgroundColor: '#131c2e' }} className="lg:col-span-7 bg-[#131c2e] p-5 sm:p-6 rounded-3xl border border-white/10 shadow-xl flex flex-col justify-between text-white overflow-hidden">
                  <div className="flex-1 flex flex-col">
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/10 mb-4">
                      <div className="flex items-center gap-2">
                        <MapPin size={18} className="text-amber-400" />
                        <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                          Active Locations
                        </h3>
                        <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[11px] font-black px-2 py-0.5 rounded-full">
                          {locations.length}
                        </span>
                      </div>
                      <span className="text-xs font-black text-slate-300 bg-[#090e1a] px-3 py-1 rounded-xl border border-white/10">
                        Total Orders: <strong className="text-amber-400 font-mono font-black">{orders.length}</strong>
                      </span>
                    </div>

                    {/* Locations Cards List */}
                    <div className="space-y-2.5 overflow-y-auto custom-scrollbar max-h-[330px] pr-1 flex-1">
                      {locations.length === 0 ? (
                        <div className="p-8 text-center bg-[#090e1a]/50 rounded-2xl border border-dashed border-white/10 my-auto">
                          <MapPin size={36} className="text-amber-400 mx-auto mb-2 opacity-60" />
                          <p className="text-slate-200 font-extrabold text-sm">No custom locations found.</p>
                          <p className="text-slate-400 text-xs mt-1">Use the form on the left to add delivery locations like Chennai, Kerala, Andhra, etc.</p>
                        </div>
                      ) : (
                        locations.map((loc, idx) => {
                          const locName = getLocationName(loc) || `Location ${idx + 1}`;
                          const locId = getLocationId(loc, idx);
                          const countForLoc = orders.filter((o: any) => {
                            const val = String(o?.location || '').trim().toLowerCase();
                            return val === locName.toLowerCase();
                          }).length;
                          const sharePct = orders.length > 0 ? Math.round((countForLoc / orders.length) * 100) : 0;
                          const isBeingEdited = editLocationId === locId || editLocationId === locName;

                          return (
                            <div
                              key={locId}
                              className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 group shadow-md ${
                                isBeingEdited
                                  ? 'bg-[#18233a] border-amber-400 ring-2 ring-amber-400/30'
                                  : 'bg-[#0f172a] hover:bg-[#162238] border-white/10 hover:border-amber-400/40'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${
                                  isBeingEdited ? 'bg-amber-400 text-black font-black' : 'bg-amber-500/15 border border-amber-500/30 text-amber-400'
                                }`}>
                                  <MapPin size={18} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <p className="font-black text-white text-sm sm:text-base truncate">{locName}</p>
                                    {isBeingEdited && (
                                      <span className="text-[9px] bg-amber-400 text-black px-1.5 py-0.5 rounded font-black uppercase tracking-wider">
                                        Editing
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-black">
                                      {countForLoc} {countForLoc === 1 ? 'Order' : 'Orders'}
                                    </span>
                                    {orders.length > 0 && (
                                      <span className="text-[10px] text-slate-400 font-bold">
                                        • {sharePct}% share
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  title={`Edit "${locName}"`}
                                  onClick={() => {
                                    setEditLocationId(locId);
                                    setNewLocationName(locName);
                                  }}
                                  className="p-2 text-blue-400 hover:text-white hover:bg-blue-600/80 rounded-xl transition-colors cursor-pointer"
                                >
                                  <Pencil size={15} />
                                </button>

                                <button
                                  type="button"
                                  title={`Delete "${locName}"`}
                                  onClick={() => handleDeleteLocation(loc)}
                                  className="p-2 text-rose-400 hover:text-white hover:bg-rose-600/80 rounded-xl transition-colors cursor-pointer"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right Panel Footer Status */}
                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-slate-400">
                    <span>Configured Locations: <strong className="text-white">{locations.length}</strong></span>
                    <span>Status: <strong className="text-emerald-400">Synced to Cloud</strong></span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: USER NAME & DEFAULTS CONFIGURATION */}
            {analyticsActiveTab === 'users' && (
              <div className="flex flex-col flex-1 overflow-hidden bg-[#131c2e] p-5 sm:p-6 rounded-3xl border border-white/10 shadow-lg text-white">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5 pb-4 border-b border-white/10 shrink-0">
                  <div>
                    <h3 className="text-lg font-black text-amber-400 flex items-center gap-2 uppercase tracking-wider">
                      <UserCheck size={20} className="text-amber-400" />
                      <span>Approved Users Default Settings</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 font-semibold">
                      Configure allowed Order Types (✓ Tick = Show orders, ✕ Wrong = Hide orders), default Order Type, and Inventory for approved users.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-black text-slate-200 bg-[#090e1a] px-3.5 py-1.5 rounded-xl border border-white/15">
                      Approved Users: <strong className="text-emerald-400 font-mono text-sm">{approvedEmployees.length}</strong>
                    </span>
                  </div>
                </div>

                {/* Approved Users Configuration Table */}
                <div className="overflow-x-auto flex-1 custom-scrollbar rounded-2xl border border-white/10 bg-[#090e1a]/80 shadow-inner">
                  <table className="w-full text-left border-collapse min-w-[960px]">
                    <thead className="sticky top-0 bg-[#0c1427] z-10 shadow-sm border-b border-amber-500/30">
                      <tr className="text-xs uppercase tracking-wider text-amber-400">
                        <th className="px-5 py-3.5 font-black border-r border-white/10 w-[24%] min-w-[190px]">Approved User</th>
                        <th className="px-5 py-3.5 font-black border-r border-white/10 w-[52%] min-w-[360px]">Order Type Access (✓ Tick / ✕ Wrong)</th>
                        <th className="px-5 py-3.5 font-black w-[24%] min-w-[190px]">Default Inventory</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {approvedEmployees.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="p-10 text-center text-slate-400 font-bold">
                            <UserCheck size={36} className="text-emerald-400 mx-auto mb-2 opacity-60" />
                            <p className="text-slate-200 font-extrabold text-sm">No approved users found.</p>
                            <p className="text-slate-400 text-xs mt-1">Approve employees from the Attendance / Employees section to configure defaults.</p>
                          </td>
                        </tr>
                      ) : (
                        approvedEmployees.map(emp => {
                          const savedOrderType = emp.defaultOrderType || (emp.fireId ? localStorage.getItem(`sabi_default_orderType_${emp.fireId}`) : null) || getOrderTypeName(orderTypes[0]) || "Sabi";
                          const savedInventory = emp.defaultInventory || (emp.fireId ? localStorage.getItem(`sabi_default_inventory_${emp.fireId}`) : null) || getInventoryItemName(inventoriesList[0]) || "Inventory 1";

                          const selectedOrderType = userDraftDefaults[emp.fireId]?.orderType ?? savedOrderType;
                          const selectedInventory = userDraftDefaults[emp.fireId]?.inventory ?? savedInventory;

                          const isInventoryDefault = selectedInventory === savedInventory && Boolean(emp.defaultInventory || (emp.fireId && localStorage.getItem(`sabi_default_inventory_${emp.fireId}`)));

                          const allowed = getEmployeeAllowedOrderTypes(emp);
                          const totalCount = orderTypes.length;
                          const allowedCount = orderTypes.filter(ot => allowed.some(a => a.toLowerCase() === getOrderTypeName(ot).toLowerCase())).length;

                          return (
                            <tr key={emp.fireId} className="hover:bg-white/5 transition-colors">
                              {/* Approved User */}
                              <td className="px-5 py-4 border-r border-white/10 align-middle">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-white/20 text-amber-300 font-black flex items-center justify-center shrink-0 shadow-sm text-sm">
                                    {String(emp.name || 'U').charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-extrabold text-white text-sm truncate">{emp.name}</p>
                                    <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">@{emp.username || emp.name}</p>
                                  </div>
                                </div>
                              </td>

                              {/* Order Type Permissions (✓ / ✕) */}
                              <td className="px-5 py-4 border-r border-white/10 align-middle">
                                <div className="space-y-2.5">
                                  {/* Header bar: counter & quick allow/block all */}
                                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Order Access:</span>
                                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                        allowedCount === totalCount
                                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                          : allowedCount === 0
                                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                      }`}>
                                        {allowedCount} of {totalCount} Allowed
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleSetAllUserOrderTypePermissions(emp.fireId, true)}
                                        className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 hover:border-emerald-400 transition-all cursor-pointer flex items-center gap-0.5"
                                        title="Allow all order types for this user (Tick All ✓)"
                                      >
                                        <Check size={10} />
                                        <span>All ✓</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSetAllUserOrderTypePermissions(emp.fireId, false)}
                                        className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 hover:border-rose-400 transition-all cursor-pointer flex items-center gap-0.5"
                                        title="Block all order types for this user (Wrong All ✕)"
                                      >
                                        <X size={10} />
                                        <span>None ✕</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Dynamic list of Order Types with Tick (✓) / Wrong (✕) buttons */}
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {orderTypes.map((ot, idx) => {
                                      const otName = getOrderTypeName(ot);
                                      const isAllowed = allowed.some(a => a.toLowerCase() === otName.toLowerCase());

                                      return (
                                        <button
                                          key={idx}
                                          type="button"
                                          onClick={() => handleToggleUserOrderTypePermission(emp.fireId, otName)}
                                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-black transition-all cursor-pointer shadow-sm active:scale-95 ${
                                            isAllowed
                                              ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25 shadow-emerald-950/20'
                                              : 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25 shadow-rose-950/20'
                                          }`}
                                          title={
                                            isAllowed
                                              ? `✓ Tick (Allowed): Click to mark ✕ Wrong (Hide all "${otName}" orders from this user)`
                                              : `✕ Wrong (Blocked): Click to mark ✓ Tick (Show "${otName}" orders to this user)`
                                          }
                                        >
                                          <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                            isAllowed
                                              ? 'bg-emerald-500 text-black shadow-sm'
                                              : 'bg-rose-500 text-white shadow-sm'
                                          }`}>
                                            {isAllowed ? '✓' : '✕'}
                                          </span>
                                          <span className={isAllowed ? 'text-white' : 'line-through text-slate-400'}>
                                            {otName}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>

                                  {/* Compact Default Order Type selector for Add New Order */}
                                  <div className="flex items-center gap-2 pt-1 border-t border-white/5">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                                      Default Order Type:
                                    </label>
                                    <select
                                      value={selectedOrderType}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setUserDraftDefaults(prev => ({
                                          ...prev,
                                          [emp.fireId]: { ...(prev[emp.fireId] || {}), orderType: val }
                                        }));
                                        handleSaveUserDefault(emp.fireId, 'orderType', val);
                                      }}
                                      className="bg-[#162035] border border-white/20 text-white font-bold text-[11px] rounded-lg px-2 h-[28px] outline-none focus:border-amber-400 cursor-pointer flex-1 max-w-[160px]"
                                    >
                                      {orderTypes.map((ot, idx) => {
                                        const name = getOrderTypeName(ot);
                                        return (
                                          <option key={idx} value={name} className="bg-[#0f172a] text-white">
                                            {name}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </div>
                                </div>
                              </td>



                              {/* Inventory Dropdown + Action */}
                              <td className="px-5 py-4 align-middle">
                                <div className="flex items-center gap-2">
                                  <select
                                    value={selectedInventory}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setUserDraftDefaults(prev => ({
                                        ...prev,
                                        [emp.fireId]: { ...(prev[emp.fireId] || {}), inventory: val }
                                      }));
                                    }}
                                    className="bg-[#162035] border border-white/20 text-white font-bold text-xs rounded-xl px-2.5 h-[36px] outline-none focus:border-amber-400 cursor-pointer min-w-[95px] flex-1"
                                  >
                                    {inventoriesList.map((inv, idx) => {
                                      const name = getInventoryItemName(inv);
                                      return (
                                        <option key={idx} value={name} className="bg-[#0f172a] text-white">
                                          {name}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  {isInventoryDefault ? (
                                    <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 h-[36px] rounded-xl shrink-0 flex items-center justify-center gap-1 shadow-sm">
                                      ✓ Default
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleSaveUserDefault(emp.fireId, 'inventory', selectedInventory)}
                                      className="text-[10px] font-black text-amber-300 hover:text-black bg-amber-500/20 hover:bg-amber-400 border border-amber-500/40 hover:border-amber-400 px-2 h-[36px] rounded-xl shrink-0 transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap flex items-center justify-center"
                                    >
                                      Set Default
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer notes */}
                <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between text-xs font-bold text-slate-400 gap-2">
                  <span>* Order Type permissions (✓ Tick / ✕ Wrong) take effect immediately across all dashboard views.</span>
                  <span>Configured Approved Users: <strong className="text-emerald-400 font-mono">{approvedEmployees.length}</strong></span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 📍 QUICK LOCATION MANAGER MODAL */}
      {isLocationManagerOpen && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => {
            setIsLocationManagerOpen(false);
            setEditLocationId(null);
            setNewLocationName("");
          }}
        >
          <div
            className="relative w-full max-w-md bg-[#111a2e] border border-white/20 rounded-3xl shadow-2xl p-6 text-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-black border border-amber-400/30">
                  <MapPin size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                    {editLocationId ? 'Edit Location' : 'Manage Locations'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">Add, rename or remove delivery locations</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsLocationManagerOpen(false);
                  setEditLocationId(null);
                  setNewLocationName("");
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Add / Edit Form */}
            <form onSubmit={handleAddLocation} className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Location Name</span>
                  {editLocationId && <span className="text-amber-400 text-[10px] font-bold">Editing</span>}
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    value={newLocationName}
                    onChange={(e) => setNewLocationName(e.target.value)}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="flex-1 font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner text-sm transition-all"
                    placeholder="e.g. Andhra, Bangalore, Coimbatore..."
                  />
                  <button
                    type="submit"
                    className="px-4 py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-black uppercase tracking-wider rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 text-xs shrink-0"
                  >
                    {editLocationId ? <CheckCircle2 size={16} /> : <Plus size={16} />}
                    <span>{editLocationId ? 'Save' : 'Add'}</span>
                  </button>
                </div>
              </div>
              {editLocationId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditLocationId(null);
                    setNewLocationName("");
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </form>

            {/* Locations List */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                Active Locations ({locations.length})
              </label>
              {locations.map((loc, idx) => {
                const locName = getLocationName(loc);
                const locId = getLocationId(loc, idx);
                const isBeingEdited = editLocationId === locId;
                const count = orders.filter((o: any) => {
                  const l = String(o.location || '').toLowerCase();
                  return l === locName.toLowerCase();
                }).length;

                return (
                  <div
                    key={locId}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                      isBeingEdited
                        ? 'bg-amber-500/20 border-amber-400'
                        : 'bg-[#162035] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin size={14} className="text-amber-400 shrink-0" />
                      <span className="font-bold text-sm text-white truncate">{locName}</span>
                      <span className="text-[10px] bg-white/10 text-slate-300 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                        {count} {count === 1 ? 'order' : 'orders'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditLocationId(locId);
                          setNewLocationName(locName);
                        }}
                        className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Rename "${locName}"`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLocation(loc)}
                        className="p-1.5 text-rose-400 hover:text-white hover:bg-rose-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Delete "${locName}"`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 👥 QUICK ROLE MANAGER MODAL */}
      {isRoleManagerOpen && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => {
            setIsRoleManagerOpen(false);
            setEditOrderRoleId(null);
            setNewOrderRoleName("");
          }}
        >
          <div
            className="relative w-full max-w-md bg-[#111a2e] border border-white/20 rounded-3xl shadow-2xl p-6 text-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-rose-400/20 text-rose-400 flex items-center justify-center font-black border border-rose-400/30">
                  <User size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-rose-400 uppercase tracking-wider">
                    {editOrderRoleId ? 'Edit Role' : 'Manage Order Roles'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">Add, rename or remove order roles (Self, Others, etc.)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRoleManagerOpen(false);
                  setEditOrderRoleId(null);
                  setNewOrderRoleName("");
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Add / Edit Form */}
            <form onSubmit={handleAddOrderRole} className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Role Name</span>
                  {editOrderRoleId && <span className="text-rose-400 text-[10px] font-bold">Editing</span>}
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    value={newOrderRoleName}
                    onChange={(e) => setNewOrderRoleName(e.target.value)}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="flex-1 font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-rose-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner text-sm transition-all"
                    placeholder="e.g. Self, Others, Reseller, Wholesale..."
                  />
                  <button
                    type="submit"
                    className="px-4 py-3 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white font-black uppercase tracking-wider rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 text-xs shrink-0"
                  >
                    {editOrderRoleId ? <CheckCircle2 size={16} /> : <Plus size={16} />}
                    <span>{editOrderRoleId ? 'Save' : 'Add'}</span>
                  </button>
                </div>
              </div>
              {editOrderRoleId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditOrderRoleId(null);
                    setNewOrderRoleName("");
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </form>

            {/* Roles List */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                Active Roles ({orderRoles.length})
              </label>
              {orderRoles.map((r, idx) => {
                const rName = getOrderRoleName(r);
                const rId = getOrderRoleId(r, idx);
                const isBeingEdited = editOrderRoleId === rId;
                const count = orders.filter((o: any) => {
                  const roleVal = String(o.role || '').toLowerCase();
                  return roleVal === rName.toLowerCase();
                }).length;

                return (
                  <div
                    key={rId}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                      isBeingEdited
                        ? 'bg-rose-500/20 border-rose-400'
                        : 'bg-[#162035] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <User size={14} className="text-rose-400 shrink-0" />
                      <span className="font-bold text-sm text-white truncate">{rName}</span>
                      <span className="text-[10px] bg-white/10 text-slate-300 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                        {count} {count === 1 ? 'order' : 'orders'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditOrderRoleId(rId);
                          setNewOrderRoleName(rName);
                        }}
                        className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Rename "${rName}"`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOrderRole(r)}
                        className="p-1.5 text-rose-400 hover:text-white hover:bg-rose-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Delete "${rName}"`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 📦 QUICK INVENTORY MANAGER MODAL */}
      {isInventoryManagerOpen && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => {
            setIsInventoryManagerOpen(false);
            setEditInventoryId(null);
            setNewInventoryName("");
          }}
        >
          <div
            className="relative w-full max-w-md bg-[#111a2e] border border-white/20 rounded-3xl shadow-2xl p-6 text-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-black border border-amber-400/30">
                  <Archive size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-amber-400 uppercase tracking-wider">
                    {editInventoryId ? 'Edit Inventory' : 'Manage Inventories'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">Add, rename or remove inventories (Inventory 1, Godown, etc.)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsInventoryManagerOpen(false);
                  setEditInventoryId(null);
                  setNewInventoryName("");
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Add / Edit Form */}
            <form onSubmit={handleAddOrEditInventoryItem} className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Inventory Name</span>
                  {editInventoryId && <span className="text-amber-400 text-[10px] font-bold">Editing</span>}
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    value={newInventoryName}
                    onChange={(e) => setNewInventoryName(e.target.value)}
                    style={{ backgroundColor: '#162035', color: '#ffffff' }}
                    className="flex-1 font-bold rounded-xl p-3 outline-none border border-white/20 focus:border-amber-400 bg-[#162035] text-white placeholder-slate-400 shadow-inner text-sm transition-all"
                    placeholder="e.g. Inventory 1, Inventory 2, Godown, Shop..."
                  />
                  <button
                    type="submit"
                    className="px-4 py-3 bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-white font-black uppercase tracking-wider rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 text-xs shrink-0"
                  >
                    {editInventoryId ? <CheckCircle2 size={16} /> : <Plus size={16} />}
                    <span>{editInventoryId ? 'Save' : 'Add'}</span>
                  </button>
                </div>
              </div>
              {editInventoryId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditInventoryId(null);
                    setNewInventoryName("");
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </form>

            {/* Inventories List */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                Active Inventories ({inventoriesList.length})
              </label>
              {inventoriesList.map((inv, idx) => {
                const invName = getInventoryItemName(inv);
                const invId = getInventoryItemId(inv, idx);
                const isBeingEdited = editInventoryId === invId;
                const count = orders.filter((o: any) => {
                  const invVal = String(o.inventory || 'Inventory 1').toLowerCase();
                  return invVal === invName.toLowerCase();
                }).length;

                return (
                  <div
                    key={invId}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                      isBeingEdited
                        ? 'bg-amber-500/20 border-amber-400'
                        : 'bg-[#162035] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Archive size={14} className="text-amber-400 shrink-0" />
                      <span className="font-bold text-sm text-white truncate">{invName}</span>
                      <span className="text-[10px] bg-white/10 text-slate-300 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                        {count} {count === 1 ? 'order' : 'orders'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditInventoryId(invId);
                          setNewInventoryName(invName);
                        }}
                        className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Rename "${invName}"`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteInventoryItem(inv)}
                        className="p-1.5 text-rose-400 hover:text-white hover:bg-rose-600/60 rounded-lg transition-colors cursor-pointer"
                        title={`Delete "${invName}"`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CLUSTER - ENSURE UNIQUE BLOCKS */}
      {/* (Removed duplicate isInvoiceOpen blocks) */}
      {isInvoiceOpen && selectedOrderForInvoice && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-xl animate-in fade-in duration-300 overflow-y-auto"
          onClick={() => setIsInvoiceOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <Suspense fallback={<div className="p-12 text-center text-white bg-slate-900 rounded-3xl font-bold animate-pulse">Loading Invoice...</div>}>
              <OrderInvoiceView
                order={(() => {
                  const invoicePriceData = calculatePriceInfo(
                    selectedOrderForInvoice.chocolate,
                    selectedOrderForInvoice.count,
                    selectedOrderForInvoice.discount,
                    selectedOrderForInvoice.isDeliveryFree,
                    selectedOrderForInvoice.paymentStatus,
                    selectedOrderForInvoice.category,
                    customPricesMap,
                    selectedOrderForInvoice.manualDeliveryFee,
                    selectedOrderForInvoice.orderStatus,
                    managedChocPricesMap,
                    selectedOrderForInvoice.pricingType,
                    selectedOrderForInvoice.manualProductPrice
                  );
                  return {
                    ...selectedOrderForInvoice,
                    totalPrice: invoicePriceData.fullTotalPrice,
                    totalOrderPrice: invoicePriceData.fullTotalPrice,
                    itemSubtotal: invoicePriceData.fullChocolatePrice,
                    calculatedDeliveryFee: invoicePriceData.fullDeliveryCharge
                  };
                })()}
                onClose={() => setIsInvoiceOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* 🟢 PROFIT TABLE MODAL */}
      {isProfitModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md" onClick={() => setIsProfitModalOpen(false)}>
          <div style={{ backgroundColor: '#0c1427', color: '#ffffff' }} className="bg-[#0c1427] rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden border border-white/20 text-white" onClick={(e) => e.stopPropagation()}>
            <div style={{ backgroundColor: '#131c2e' }} className="p-4 sm:p-6 bg-[#131c2e] border-b border-white/15 flex justify-between items-center shadow-md">
              <div className="flex items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-black text-amber-400 uppercase tracking-widest flex items-center gap-2.5"><DollarSign className="text-amber-400" /> Profit Analytics Table</h2>
                <span className="text-xs font-black text-amber-300 bg-amber-500/20 px-3 py-1 rounded-full border border-amber-500/40 uppercase tracking-wider">
                  {reportInventoryFilter}
                </span>
              </div>
              <button onClick={() => setIsProfitModalOpen(false)} className="text-slate-300 hover:text-white p-1 rounded-full cursor-pointer transition-colors"><X size={24} /></button>
            </div>

            <div className="overflow-auto flex-1 px-2 sm:px-4 py-0 bg-[#090e1a] custom-scrollbar responsive-table-container">
              <table className="w-full text-left border-collapse">
                <thead style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] text-amber-400 shadow-md border-b-2 border-amber-500/30">
                  <tr className="text-xs uppercase tracking-wider text-amber-400">
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 shadow-sm">Date</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 shadow-sm">Inv #</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 shadow-sm">Name</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 text-center shadow-sm">Items</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 text-right shadow-sm">Revenue</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black border-r border-white/10 text-right shadow-sm">Cost</th>
                    <th style={{ backgroundColor: '#162035' }} className="sticky top-0 z-30 bg-[#162035] p-3.5 font-black text-right shadow-sm">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.filteredOrders.map((order: any, idx: number) => {
                    const priceInfo = calculatePriceInfo(order.chocolate, order.count, order.discount, order.isDeliveryFree, order.paymentStatus, order.category, customPricesMap, order.manualDeliveryFee, order.orderStatus, managedChocPricesMap, order.pricingType, order.manualProductPrice);

                    const costInfo = calculateOrderFinalCost(order, managedChocPricesMap, managedChocStickersMap, customPricesMap);
                    const profit = priceInfo.fullRevenue - costInfo.finalCost;

                    return (
                      <tr key={order.fireId} className={`border-b border-white/5 text-sm transition-colors ${idx % 2 === 0 ? 'bg-[#0f172a]' : 'bg-[#131c2e]'} hover:bg-[#18243b]`}>
                        <td className="p-3.5 text-xs font-extrabold text-slate-300 border-r border-white/5">{order.orderDate || order.functionDate}</td>
                        <td className="p-3.5 text-xs font-black text-amber-300 font-mono border-r border-white/5">{getSerial(order.id)}</td>
                        <td className="p-3.5 text-sm font-extrabold text-white border-r border-white/5 break-words min-w-[140px] max-w-[280px]" title={order.name}>{order.name}</td>
                        <td className="p-3.5 text-sm font-black text-center text-amber-300 font-mono border-r border-white/5">{order.count}</td>
                        <td className="p-3.5 text-sm font-mono font-black text-right text-emerald-300 border-r border-white/5">₹{priceInfo.fullRevenue.toLocaleString()}</td>
                        <td className="p-3.5 text-sm font-mono font-black text-right text-rose-400 border-r border-white/5">₹{Math.round(costInfo.finalCost).toLocaleString()}</td>
                        <td className={`p-3.5 text-sm font-mono font-black text-right ${profit >= 0 ? 'text-amber-300' : 'text-red-400'}`}>₹{Math.round(profit).toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ backgroundColor: '#131c2e' }} className="p-6 bg-[#131c2e] border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4 shadow-2xl">
              <div className="bg-[#090e1a] p-4 rounded-2xl border border-emerald-500/30 text-center shadow-md">
                <p className="text-xs font-extrabold text-emerald-400 uppercase tracking-wider">Total Revenue</p>
                <p className="text-2xl font-black text-emerald-300 font-mono mt-1 drop-shadow-[0_0_10px_rgba(16,185,129,0.4)]">₹{Math.round(reportData.totalRev).toLocaleString()}</p>
              </div>
              <div className="bg-[#090e1a] p-4 rounded-2xl border border-red-500/30 text-center shadow-md">
                <p className="text-xs font-extrabold text-red-400 uppercase tracking-wider">Total Cost</p>
                <p className="text-2xl font-black text-red-400 font-mono mt-1 drop-shadow-[0_0_10px_rgba(239,68,68,0.4)]">₹{Math.round(reportData.totalCost).toLocaleString()}</p>
              </div>
              <div className="bg-[#090e1a] p-4 rounded-2xl border border-amber-500/30 text-center shadow-md">
                <p className="text-xs font-extrabold text-amber-400 uppercase tracking-wider">Net Profit</p>
                <p className="text-2xl font-black text-amber-300 font-mono mt-1 drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]">₹{Math.round(reportData.totalProfit).toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 NEW: WHATSAPP MESSAGE EDITOR MODAL */}
      {isWhatsAppModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsWhatsAppModalOpen(false)}>
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-lg border-2 border-[#d7ccc8] overflow-hidden transform transition-all" onClick={(e) => e.stopPropagation()}>
            <div className="bg-gradient-to-br from-green-600 to-green-700 p-6 text-center relative border-b-4 border-green-800">
              <button type="button" onClick={() => setIsWhatsAppModalOpen(false)} className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"><X size={20} /></button>
              <div className="w-16 h-16 bg-white rounded-full mx-auto flex items-center justify-center shadow-inner mb-3 text-green-600">
                <MessageCircle size={32} strokeWidth={2.5} />
              </div>
              <h2 className="text-2xl font-black text-white tracking-wide">WhatsApp Share</h2>
              <p className="text-green-100/80 text-xs font-bold mt-1 tracking-widest uppercase">Edit message before sharing</p>
            </div>

            <div className="p-7 space-y-5">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-black text-gray-500 uppercase tracking-wider">Message Content</label>
                  <button
                    onClick={() => {
                      if (whatsAppOrder) {
                        setWhatsAppMessage(generateWhatsAppMessage(whatsAppOrder));
                      }
                    }}
                    className="text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded-lg border border-green-200 hover:bg-green-100 transition-colors uppercase tracking-widest"
                  >
                    Auto-Fill Details
                  </button>
                </div>

                <textarea
                  value={whatsAppMessage}
                  onChange={(e) => setWhatsAppMessage(e.target.value)}
                  className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl outline-none focus:border-green-500 font-medium text-gray-800 transition-colors shadow-inner resize-none h-48"
                  placeholder="Enter message..."
                />
              </div>

              <div className="flex gap-3">
                <button onClick={() => setIsWhatsAppModalOpen(false)} className="flex-1 py-3 bg-white border-2 border-gray-100 text-gray-500 rounded-xl font-black uppercase tracking-widest hover:bg-gray-50 transition-all">
                  Cancel
                </button>
                <button
                  onClick={handleWhatsAppShare}
                  className="flex-1 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl font-black uppercase tracking-widest shadow-lg hover:shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <Share2 size={18} /> Share
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Winner Picker Modal */}
      {isWinnerPickerModalOpen && (
        <div
          onClick={() => setIsWinnerPickerModalOpen(false)}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-transparent max-w-sm w-full animate-in fade-in zoom-in-95 slide-in-from-bottom-8 ease-out duration-300 cursor-default"
          >
            <Suspense fallback={null}>
              <MonthlyWinnerPicker orders={orders} onClose={() => setIsWinnerPickerModalOpen(false)} />
            </Suspense>
          </div>
        </div>
      )}

      {/* 🟣 ORDER DETAILS & ACTIVITY TIMELINE MODAL */}
      {historyDetailOrder && (
        <div
          className="fixed inset-0 bg-black/70 z-[210] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-300"
          onClick={() => setHistoryDetailOrder(null)}
        >
          <div
            className="bg-[#fffcf9] rounded-[2rem] shadow-2xl w-full max-w-4xl max-h-[90dvh] overflow-hidden border border-amber-100 flex flex-col transform transition-all animate-in zoom-in-95 ease-out duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-950 to-amber-900 p-4 sm:p-6 text-white flex justify-between items-center border-b-4 border-amber-800 shrink-0">
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-wide flex items-center gap-2">
                  <History size={20} className="text-amber-400" />
                  Order Detail & History
                </h2>
                <p className="text-amber-200/80 text-xs font-bold mt-1 tracking-widest uppercase">
                  {historyDetailOrder.isFallback ? 'Fallback Record' : `Invoice: ${getSerial(historyDetailOrder.id)}`}
                  {historyDetailOrder.isFromTrash && <span className="ml-2 text-red-300 bg-red-950/40 border border-red-500/35 px-2 py-0.5 rounded text-[10px]">In Trash Bin</span>}
                </p>
              </div>
              <button
                onClick={() => setHistoryDetailOrder(null)}
                className="text-amber-100 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 custom-scrollbar">

              {/* Left Column: Order details Card */}
              <div className="space-y-4">
                <h3 className="text-xs font-black text-amber-900 uppercase tracking-widest border-b border-amber-100 pb-2">Customer & Item Information</h3>

                <div className="bg-white border-2 border-amber-50 rounded-2xl p-5 space-y-3.5 shadow-sm">
                  <div>
                    <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Customer Name</span>
                    <span className="text-base font-black text-amber-950">{historyDetailOrder.name}</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Contact Number</span>
                    <span className="text-sm font-black text-amber-900">{formatPhoneNumber(historyDetailOrder.phone) || 'N/A'}</span>
                  </div>

                  {historyDetailOrder.address && (
                    <div>
                      <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Delivery Address</span>
                      <span className="text-xs font-bold text-slate-700">{historyDetailOrder.address}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-amber-50">
                    <div>
                      <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Category</span>
                      <span className="text-xs font-black uppercase text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/50 w-max block mt-0.5">
                        {historyDetailOrder.category || 'chocolate'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Order Type</span>
                      <span className="text-xs font-black uppercase text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/50 w-max block mt-0.5">
                        {historyDetailOrder.orderType || 'Sabi'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-amber-50">
                    <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">{historyDetailOrder.category === 'product' ? 'Product Name' : 'Chocolate Name'}</span>
                    <span className="text-sm font-black text-amber-950 block mt-0.5">{historyDetailOrder.chocolate || historyDetailOrder.productName || 'N/A'}</span>
                    <span className="text-xs text-slate-500 font-semibold mt-1 block">Quantity: <strong className="text-amber-950">{historyDetailOrder.count}</strong> units</span>
                  </div>
                </div>

                <div className="bg-white border-2 border-amber-50 rounded-2xl p-5 space-y-3 shadow-sm">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block">Subtotal</span>
                      <span className="text-xs font-extrabold text-slate-700">₹{(historyDetailOrder.itemSubtotal || 0).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block">Discount</span>
                      <span className="text-xs font-extrabold text-red-600">-₹{(historyDetailOrder.discount || 0).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block">Delivery Fee</span>
                      <span className="text-xs font-extrabold text-slate-700">
                        {historyDetailOrder.isDeliveryFree ? 'Free' : `₹${(historyDetailOrder.calculatedDeliveryFee || 0).toLocaleString()}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-3 border-t border-amber-50">
                    <div>
                      <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Total Price</span>
                      <span className="text-base font-black text-green-700">₹{(historyDetailOrder.totalOrderPrice || 0).toLocaleString()}</span>
                    </div>
                    {Number(historyDetailOrder.advanceAmount) > 0 && (
                      <div className="text-right">
                        <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Advance Paid</span>
                        <span className="text-xs font-black text-blue-600">₹{Number(historyDetailOrder.advanceAmount).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-amber-50">
                    <div>
                      <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block">Payment Status</span>
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase tracking-wider mt-1 ${historyDetailOrder.paymentStatus === 'Full Paid' ? 'bg-green-50 text-green-700 border-green-200' :
                        historyDetailOrder.paymentStatus === 'Partially Paid' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                          'bg-red-50 text-red-700 border-red-200'
                        }`}>
                        {historyDetailOrder.paymentStatus || 'Pending'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block">Dispatch Status</span>
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase tracking-wider mt-1 ${historyDetailOrder.status === 'Delivered' ? 'bg-green-50 text-green-700 border-green-200' :
                        'bg-yellow-50 text-yellow-700 border-yellow-200'
                        }`}>
                        {historyDetailOrder.status || 'In Process'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Timeline stepper */}
              <div className="space-y-4">
                <h3 className="text-xs font-black text-amber-900 uppercase tracking-widest border-b border-amber-100 pb-2">Activity History Timeline</h3>

                <div className="max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                  {relatedLogs.length === 0 ? (
                    <div className="text-center py-16 text-slate-400 font-bold text-xs bg-white rounded-2xl border-2 border-amber-50/50 p-6">
                      <History size={36} className="mx-auto mb-2 opacity-35 text-slate-400" />
                      No log history found for this order.
                    </div>
                  ) : (
                    <div className="relative pl-6 border-l border-amber-200/70 space-y-5 py-2">
                      {relatedLogs.map((log: any, idx: number) => {
                        const actionLower = (log.action || '').toLowerCase();
                        const isAdd = actionLower.startsWith('added') || actionLower.startsWith('registered');
                        const isEdit = actionLower.startsWith('edited');
                        const isDelete = actionLower.startsWith('deleted') || actionLower.startsWith('permanently');
                        const isRestore = actionLower.startsWith('restored');
                        const dotColor = isAdd ? 'bg-emerald-500 ring-emerald-100' : isEdit ? 'bg-amber-500 ring-amber-100' : isDelete ? 'bg-red-500 ring-red-100' : isRestore ? 'bg-blue-500 ring-blue-100' : 'bg-slate-400 ring-slate-100';

                        return (
                          <div key={log.fireId || idx} className="relative group/timeline">
                            {/* Dot */}
                            <span className={`absolute -left-[30px] top-1 w-3 h-3 rounded-full ring-4 ${dotColor} border border-white`} />

                            <div className="bg-white border border-amber-100/50 rounded-xl p-3 shadow-[0_2px_4px_rgba(0,0,0,0.02)] hover:shadow-md transition-shadow">
                              <p className="text-xs font-bold text-slate-800 leading-normal">{log.action}</p>
                              <div className="flex justify-between items-center text-[9px] text-slate-400 font-semibold mt-2 border-t border-slate-50 pt-1.5">
                                <span className="flex items-center gap-1">
                                  <User size={8} /> By: {log.performedBy || 'System'} ({log.role || 'Admin'})
                                </span>
                                <span>
                                  {new Date(log.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-amber-50/50 border-t border-amber-100 flex justify-end shrink-0">
              <button
                onClick={() => setHistoryDetailOrder(null)}
                className="px-6 py-2 rounded-xl font-bold text-xs text-amber-900 bg-white border-2 border-amber-200 hover:bg-amber-50 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                Close details
              </button>
            </div>
          </div>
        </div>
      )}


      {/* === IMAGE GALLERY MODAL === */}
      {isImageGalleryOpen && imageGalleryProduct && (() => {
        const images = imageGalleryProduct.images || [];
        const currentImage = images[galleryActiveIndex];
        return (
          <div
            className="fixed inset-0 bg-black/90 z-[200] flex items-center justify-center p-3 backdrop-blur-xl"
            onClick={() => { setIsImageGalleryOpen(false); setDeleteImageConfirm(null); }}
          >
            <div
              className="bg-[#0b1329] rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90dvh] overflow-hidden border border-white/15 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 shrink-0">
                <h3 className="text-sm font-black text-white uppercase tracking-wider">{imageGalleryProduct.name} — Images ({images.length})</h3>
                <button onClick={() => { setIsImageGalleryOpen(false); setDeleteImageConfirm(null); }} className="text-slate-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"><X size={18} /></button>
              </div>

              {images.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                  <ImageIcon size={48} className="text-slate-600 mb-3" />
                  <p className="text-slate-400 font-bold text-sm">No images added yet.</p>
                  <label className="mt-4 px-5 py-2.5 bg-amber-500 text-black font-black text-xs rounded-xl cursor-pointer hover:bg-amber-400 transition-colors">
                    + Add Images
                    <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files) handleImageUpload(imageGalleryProduct.fireId, e.target.files); e.target.value = ''; }} />
                  </label>
                </div>
              ) : (
                <>
                  {/* Main Image Display with Overlay Buttons */}
                  <div className="relative flex items-center justify-center bg-black/40 shrink-0" style={{ height: 'clamp(200px, 45vh, 420px)' }}>
                    {currentImage && (
                      <img
                        id="gallery-main-image"
                        crossOrigin="anonymous"
                        src={currentImage}
                        alt={`Product ${galleryActiveIndex + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="max-w-full max-h-full object-contain p-3"
                      />
                    )}

                    {/* Nav Arrows */}
                    {images.length > 1 && (
                      <>
                        <button
                          onClick={() => setGalleryActiveIndex(prev => prev === 0 ? images.length - 1 : prev - 1)}
                          className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white p-2.5 rounded-full transition-colors cursor-pointer shadow-lg"
                        >
                          <ChevronLeft size={20} />
                        </button>
                        <button
                          onClick={() => setGalleryActiveIndex(prev => prev === images.length - 1 ? 0 : prev + 1)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white p-2.5 rounded-full transition-colors cursor-pointer shadow-lg"
                        >
                          <ChevronRight size={20} />
                        </button>
                      </>
                    )}
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/70 text-white text-[10px] font-bold px-3 py-1 rounded-full">{galleryActiveIndex + 1} / {images.length}</span>
                  </div>

                  {/* Thumbnails */}
                  {images.length > 1 && (
                    <div className="px-4 py-2.5 border-t border-white/10 shrink-0">
                      <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                        {images.map((img: string, idx: number) => (
                          <button
                            key={idx}
                            onClick={() => setGalleryActiveIndex(idx)}
                            className={`shrink-0 w-12 h-12 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${idx === galleryActiveIndex ? 'border-amber-400 shadow-lg shadow-amber-400/30 scale-110' : 'border-white/10 hover:border-white/30 opacity-60 hover:opacity-100'}`}
                          >
                            <img src={img} alt={`Thumb ${idx + 1}`} loading="lazy" decoding="async" width="48" height="48" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bottom Action Bar - always visible */}
                  <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between shrink-0 gap-3 bg-[#0a1020]">
                    <label className="flex items-center gap-2 px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 font-black text-xs rounded-xl cursor-pointer transition-all hover:scale-105 active:scale-95 border border-amber-500/20">
                      <Upload size={14} /> Add More Images
                      <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files) handleImageUpload(imageGalleryProduct.fireId, e.target.files); e.target.value = ''; }} />
                    </label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => currentImage && handleCopyImage(currentImage)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-lg shadow-blue-900/40 transition-all cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <ClipboardList size={14} /> Copy Image
                      </button>
                      <button
                        onClick={() => handleDeleteImage(imageGalleryProduct.fireId, galleryActiveIndex)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl shadow-lg shadow-rose-900/40 transition-all cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}



    </div>
  );
}


