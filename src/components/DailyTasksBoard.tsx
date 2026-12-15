import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { 
  Plus, X, Upload, Pencil, Trash2, Search, Download, 
  ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight, Check, FileSpreadsheet, RotateCcw,
  RotateCw, Filter, MoreHorizontal, Copy, Calendar as CalendarIcon, Eye,
  Sparkles, CheckCircle2, Clock, AlertTriangle, XCircle, Hash,
  Layers, PlusCircle, MoveHorizontal, CheckSquare, Square,
  SlidersHorizontal, ListPlus, Tag, Settings, ArrowLeft, ArrowRight,
  ChevronDown, Image as ImageIcon
} from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription 
} from '@/components/ui/dialog';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import { doc, setDoc, onSnapshot, collection, deleteDoc } from 'firebase/firestore';
import { db } from '@/firebase';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { matchesPhoneSearch } from '@/lib/utils';

// --- TYPES & INTERFACES ---
export interface ColumnDef {
  id: string;
  label: string;
  width?: number;
  type?: 'text' | 'number' | 'date' | 'select';
  options?: string[];
}

export interface SheetRow {
  id: string;
  [key: string]: any;
}

export interface SheetData {
  id: string;
  name: string;
  columns: ColumnDef[];
  rows: SheetRow[];
}

const DEFAULT_COLUMNS: ColumnDef[] = [
  { id: 'date', label: 'Date', width: 130, type: 'date' },
  { id: 'contactNumber', label: 'Contact Number', width: 170, type: 'text' },
  { id: 'count', label: 'Count', width: 100, type: 'text' },
  { id: 'birthday', label: 'Birthday', width: 140, type: 'date' },
  { id: 'dispatch', label: 'Dispatch', width: 130, type: 'date' },
  { id: 'comments', label: 'Comments', width: 220, type: 'text' },
  { 
    id: 'status', 
    label: 'Status', 
    width: 200, 
    type: 'select', 
    options: ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed'] 
  },
  { id: 'cancelReason', label: 'Cancel Reason', width: 200, type: 'text' },
];

// Generate empty rows up to 25 for full initial page
const createEmptyRow = (index: number, initialDate: string = ''): SheetRow => ({
  id: `row-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 6)}`,
  date: initialDate,
  contactNumber: '',
  count: '',
  birthday: '',
  dispatch: '',
  comments: '',
  status: '',
  cancelReason: ''
});

const generateInitialRows = (totalCount: number = 25): SheetRow[] => {
  const result: SheetRow[] = [];
  for (let i = 0; i < totalCount; i++) {
    result.push(createEmptyRow(i + 1));
  }
  return result;
};

const DEFAULT_SHEETS: SheetData[] = [
  {
    id: 'sheet-chocolate-price',
    name: 'Chocolate Price',
    columns: [...DEFAULT_COLUMNS],
    rows: generateInitialRows(25)
  },
  {
    id: 'sheet-aug',
    name: 'AUG',
    columns: [...DEFAULT_COLUMNS],
    rows: generateInitialRows(25)
  },
  {
    id: 'sheet-sep',
    name: 'SEP',
    columns: [...DEFAULT_COLUMNS],
    rows: generateInitialRows(25)
  },
  {
    id: 'sheet-oct',
    name: 'OCT',
    columns: [...DEFAULT_COLUMNS],
    rows: generateInitialRows(25)
  },
  {
    id: 'sheet-wholesale-price',
    name: 'Wholesale Price',
    columns: [...DEFAULT_COLUMNS],
    rows: generateInitialRows(25)
  }
];

const LOCAL_STORAGE_KEY = 'sabi_daily_tasks_excel_sheets_v3';
const PAGE_SIZE = 25;

export default function DailyTasksBoard({ onWallpaperChange }: { onWallpaperChange?: () => void } = {}) {
  // Sheets State
  const [sheets, setSheets] = useState<SheetData[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      const deletedIds: string[] = JSON.parse(localStorage.getItem('sabi_deleted_sheet_ids') || '[]');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const filtered = parsed.filter((s: SheetData) => s && s.id && !deletedIds.includes(s.id));
          if (filtered.length > 0) {
            return filtered;
          }
        }
      }
    } catch (e) {
      console.error('Failed to parse local sheets data:', e);
    }
    const deletedIds: string[] = JSON.parse(localStorage.getItem('sabi_deleted_sheet_ids') || '[]');
    const fallback = DEFAULT_SHEETS.filter(s => !deletedIds.includes(s.id));
    return fallback.length > 0 ? fallback : DEFAULT_SHEETS;
  });

  const [activeSheetId, setActiveSheetId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const aug = parsed.find(s => s.name === 'AUG');
          return aug ? aug.id : parsed[0].id;
        }
      }
    } catch (e) {}
    return 'sheet-aug';
  });

  // Wallpaper State for Daily Tasks section
  const [dailyTasksWallpaper, setDailyTasksWallpaper] = useState<string>(() => {
    return localStorage.getItem('sabi_daily_tasks_wallpaper') || '';
  });
  const wallpaperFileInputRef = useRef<HTMLInputElement>(null);

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const toastId = toast.loading("Uploading wallpaper to Cloudinary...");
    try {
      const cdnUrl = await uploadToCloudinary(file);
      setDailyTasksWallpaper(cdnUrl);
      localStorage.setItem('sabi_daily_tasks_wallpaper', cdnUrl);
      toast.success("Daily Tasks wallpaper updated!", { id: toastId });
      if (onWallpaperChange) onWallpaperChange();
    } catch (err: any) {
      console.error("Wallpaper upload error:", err);
      toast.error(err?.message || "Failed to upload wallpaper", { id: toastId });
    }
  };

  const handleClearWallpaper = () => {
    setDailyTasksWallpaper('');
    localStorage.removeItem('sabi_daily_tasks_wallpaper');
    toast.success("Daily Tasks wallpaper removed!");
    if (onWallpaperChange) onWallpaperChange();
  };

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Selected Row IDs for multi-action
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Cell Editing & Selection State
  const [selectedCell, setSelectedCell] = useState<{ rowId: string; colId: string } | null>(null);
  const [anchorCell, setAnchorCell] = useState<{ rowId: string; colId: string } | null>(null);
  const [selectedRange, setSelectedRange] = useState<{
    startRowIdx: number;
    endRowIdx: number;
    startColIdx: number;
    endColIdx: number;
  } | null>(null);
  const [isDraggingSelection, setIsDraggingSelection] = useState<boolean>(false);
  const [editingCell, setEditingCell] = useState<{ rowId: string; colId: string } | null>(null);
  const [cellEditValue, setCellEditValue] = useState<string>('');
  const shouldSelectOnFocusRef = useRef<boolean>(false);

  // Date Suggestion / Picker State
  const [datePickerCell, setDatePickerCell] = useState<{ rowId: string; colId: string } | null>(null);
  const [datePreferredFormat, setDatePreferredFormat] = useState<'dot' | 'dash' | 'text'>('dot');

  // Header & Dropdown Manager Modal State
  const [isHeaderManagerOpen, setIsHeaderManagerOpen] = useState<boolean>(false);
  const [headerManagerTab, setHeaderManagerTab] = useState<'add' | 'manage'>('add');

  // New Header Form State
  const [newColLabel, setNewColLabel] = useState<string>('');
  const [newColType, setNewColType] = useState<'text' | 'number' | 'date' | 'select'>('select');
  const [newColWidth, setNewColWidth] = useState<number>(160);
  const [newColOptions, setNewColOptions] = useState<string[]>(['Waiting for Image', 'Image Received', 'In Progress', 'Completed', 'Cancel']);
  const [newColOptionInput, setNewColOptionInput] = useState<string>('');

  // Quick Option Input for Existing Columns
  const [quickOptionInputs, setQuickOptionInputs] = useState<Record<string, string>>({});

  // Preset Templates for Quick Dropdown Setup
  const DROPDOWN_PRESETS = [
    {
      name: 'Order Status',
      options: ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed']
    },
    {
      name: 'Payment Status',
      options: ['Unpaid', 'Advance Paid', 'Full Paid', 'Pending', 'Refunded']
    },
    {
      name: 'Courier Partner',
      options: ['ST Courier', 'Professional Courier', 'DTDC', 'Speed Post', 'Hand Delivery']
    },
    {
      name: 'Priority / Urgency',
      options: ['Normal', 'High Priority', 'Urgent', 'VIP']
    },
    {
      name: 'Approval / Yes-No',
      options: ['Yes', 'No', 'Pending']
    }
  ];

  // Dynamic Dropdown Option Badge Style Helper (High-contrast, crystal clear text across themes)
  const getDropdownOptionBadgeStyle = (optionVal: string) => {
    const s = (optionVal || '').trim().toLowerCase();
    
    if (s === 'waiting for image' || s.includes('waiting') || s.includes('pending') || s.includes('advance') || s.includes('unpaid')) {
      return 'bg-amber-500/25 !text-amber-300 border border-amber-500/50 shadow-sm font-black tracking-wide';
    }
    if (s === 'image received' || s.includes('received') || s.includes('full paid') || s.includes('paid') || s.includes('yes') || s.includes('completed') || s.includes('delivered') || s.includes('success')) {
      return 'bg-emerald-500/25 !text-emerald-300 border border-emerald-500/50 shadow-sm font-black tracking-wide';
    }
    if (s === 'cancel' || s.includes('cancel') || s.includes('refund') || s.includes('no') || s.includes('rejected') || s.includes('urgent') || s.includes('vip')) {
      return 'bg-rose-500/25 !text-rose-300 border border-rose-500/50 shadow-sm font-black tracking-wide';
    }
    if (s === 'in progress' || s.includes('progress') || s.includes('courier') || s.includes('dtdc') || s.includes('st courier') || s.includes('speed post')) {
      return 'bg-sky-500/25 !text-sky-300 border border-sky-500/50 shadow-sm font-black tracking-wide';
    }
    if (s.includes('high') || s.includes('medium') || s.includes('priority')) {
      return 'bg-yellow-500/25 !text-yellow-300 border border-yellow-500/50 shadow-sm font-black tracking-wide';
    }
    return 'bg-purple-500/25 !text-purple-300 border border-purple-500/50 shadow-sm font-black tracking-wide';
  };

  // Add Option to New Column Form
  const handleAddNewColOption = (opt?: string) => {
    const val = (opt || newColOptionInput).trim();
    if (!val) return;
    if (newColOptions.includes(val)) {
      toast.info(`Option "${val}" is already in the list`);
      return;
    }
    setNewColOptions(prev => [...prev, val]);
    setNewColOptionInput('');
  };

  const handleRemoveNewColOption = (index: number) => {
    setNewColOptions(prev => prev.filter((_, i) => i !== index));
  };

  // Create New Header / Column
  const handleCreateHeader = () => {
    if (!newColLabel.trim()) {
      toast.error('Please enter a column title');
      return;
    }

    const colKey = `col_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newCol: ColumnDef = {
      id: colKey,
      label: newColLabel.trim(),
      width: newColWidth || 160,
      type: newColType,
      options: newColType === 'select' ? (newColOptions.length > 0 ? newColOptions : ['Option 1', 'Option 2']) : undefined
    };

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return {
        ...sheet,
        columns: [...sheet.columns, newCol]
      };
    });

    saveSheets(updatedSheets);
    setNewColLabel('');
    setNewColOptions(['Option 1', 'Option 2', 'Option 3']);
    setIsHeaderManagerOpen(false);
    toast.success(`Column "${newCol.label}" created successfully`);
  };

  // Add Option to an Existing Column
  const handleAddOptionToExistingColumn = (colId: string, customVal?: string) => {
    const val = (customVal || quickOptionInputs[colId] || '').trim();
    if (!val) return;

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedCols = sheet.columns.map(col => {
        if (col.id !== colId) return col;
        const currentOpts = col.options || ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed'];
        if (currentOpts.includes(val)) {
          toast.info(`Option "${val}" already exists in ${col.label}`);
          return col;
        }
        return {
          ...col,
          type: 'select' as const,
          options: [...currentOpts, val]
        };
      });
      return { ...sheet, columns: updatedCols };
    });

    saveSheets(updatedSheets);
    setQuickOptionInputs(prev => ({ ...prev, [colId]: '' }));
    toast.success(`Added "${val}" to column options`);
  };

  // Remove Option from Existing Column
  const handleRemoveOptionFromExistingColumn = (colId: string, optionIndex: number) => {
    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedCols = sheet.columns.map(col => {
        if (col.id !== colId) return col;
        const currentOpts = col.options || [];
        return {
          ...col,
          options: currentOpts.filter((_, idx) => idx !== optionIndex)
        };
      });
      return { ...sheet, columns: updatedCols };
    });

    saveSheets(updatedSheets);
    toast.success('Option removed');
  };

  // Reorder Column (Move Left / Right)
  const handleMoveColumn = (colId: string, direction: 'left' | 'right') => {
    const colIndex = currentSheet.columns.findIndex(c => c.id === colId);
    if (colIndex === -1) return;
    if (direction === 'left' && colIndex === 0) return;
    if (direction === 'right' && colIndex === currentSheet.columns.length - 1) return;

    const targetIndex = direction === 'left' ? colIndex - 1 : colIndex + 1;
    const newColumns = [...currentSheet.columns];
    const [movedCol] = newColumns.splice(colIndex, 1);
    newColumns.splice(targetIndex, 0, movedCol);

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return { ...sheet, columns: newColumns };
    });

    saveSheets(updatedSheets);
    toast.success(`Moved column "${movedCol.label}"`);
  };

  // Date Formatting Utilities
  const formatDateToString = (d: Date, formatType: 'dot' | 'dash' | 'text' = 'dot'): string => {
    if (!d || isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    if (formatType === 'dash') {
      return `${day}-${month}-${year}`;
    }
    if (formatType === 'text') {
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${day} ${monthNames[d.getMonth()]} ${year}`;
    }
    return `${day}.${month}.${year}`;
  };

  const getTodayFormatted = (formatType: 'dot' | 'dash' | 'text' = 'dot'): string => {
    return formatDateToString(new Date(), formatType);
  };

  const getOffsetDateFormatted = (days: number, formatType: 'dot' | 'dash' | 'text' = 'dot'): string => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return formatDateToString(d, formatType);
  };

  const parseCellDateToDate = (val: any): Date | undefined => {
    if (!val) return undefined;
    const str = String(val).trim();
    if (!str) return undefined;

    // Match DD.MM.YYYY
    if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(str)) {
      const [d, m, y] = str.split('.').map(Number);
      const date = new Date(y, m - 1, d);
      if (!isNaN(date.getTime())) return date;
    }
    // Match DD-MM-YYYY
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(str)) {
      const [d, m, y] = str.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      if (!isNaN(date.getTime())) return date;
    }
    // Match DD/MM/YYYY
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
      const [d, m, y] = str.split('/').map(Number);
      const date = new Date(y, m - 1, d);
      if (!isNaN(date.getTime())) return date;
    }
    // Match DD.MM.YY or DD-MM-YY or DD/MM/YY
    if (/^\d{1,2}[\.\-\/]\d{1,2}[\.\-\/]\d{2}$/.test(str)) {
      const parts = str.split(/[\.\-\/]/).map(Number);
      const fullYear = 2000 + parts[2];
      const date = new Date(fullYear, parts[1] - 1, parts[0]);
      if (!isNaN(date.getTime())) return date;
    }
    // Match YYYY-MM-DD
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(str)) {
      const [y, m, d] = str.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      if (!isNaN(date.getTime())) return date;
    }
    // Match DD.MM or DD-MM or DD/MM (assume current year)
    if (/^\d{1,2}[\.\-\/]\d{1,2}$/.test(str)) {
      const parts = str.split(/[\.\-\/]/).map(Number);
      const currentYear = new Date().getFullYear();
      const date = new Date(currentYear, parts[1] - 1, parts[0]);
      if (!isNaN(date.getTime())) return date;
    }

    // Standard parse (e.g. "28 Oct 2026", "October 28 2026", "2026-11-28T00:00:00")
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) return parsed;

    // Direct month names (e.g. "January", "Feb", "March", etc.)
    const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const lower = str.toLowerCase();
    const mIdx = MONTH_NAMES.findIndex(mn => lower.startsWith(mn));
    if (mIdx !== -1) {
      const currentYear = new Date().getFullYear();
      const date = new Date(currentYear, mIdx, 1);
      if (!isNaN(date.getTime())) return date;
    }

    return undefined;
  };

  // Column Header Editing
  const [editingHeaderColId, setEditingHeaderColId] = useState<string | null>(null);
  const [headerEditTitle, setHeaderEditTitle] = useState<string>('');

  // Dropdown Popover Cell State
  const [openDropdownCell, setOpenDropdownCell] = useState<{ rowId: string; colId: string } | null>(null);

  // Add Column Modal / Popover
  const [isAddColumnOpen, setIsAddColumnOpen] = useState<boolean>(false);
  const [newColumnName, setNewColumnName] = useState<string>('');
  const [newColumnType, setNewColumnType] = useState<'text' | 'number' | 'date' | 'select'>('text');

  // Sheet Tab Renaming
  const [editingSheetId, setEditingSheetId] = useState<string | null>(null);
  const [sheetRenameValue, setSheetRenameValue] = useState<string>('');

  // Undo / Redo History
  const historyRef = useRef<{ past: SheetData[][]; future: SheetData[][] }>({
    past: [],
    future: []
  });

  const isSyncingFromRemoteRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cellInputRef = useRef<HTMLInputElement>(null);
  const headerInputRef = useRef<HTMLInputElement>(null);

  // Active Sheet Object
  const currentSheet = useMemo(() => {
    return sheets.find(s => s.id === activeSheetId) || sheets[0] || DEFAULT_SHEETS[0];
  }, [sheets, activeSheetId]);

  // Push state to Undo History
  const pushHistory = useCallback((newSheets: SheetData[]) => {
    historyRef.current.past.push(JSON.parse(JSON.stringify(sheets)));
    if (historyRef.current.past.length > 30) {
      historyRef.current.past.shift();
    }
    historyRef.current.future = [];
  }, [sheets]);

  // Save to LocalStorage and Firestore
  const saveSheets = useCallback((updatedSheets: SheetData[], recordHistory: boolean = true) => {
    if (recordHistory) {
      pushHistory(sheets);
    }
    setSheets(updatedSheets);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedSheets));
    } catch (e) {
      console.error('Error saving to localStorage:', e);
    }

    // Sync to Firestore (Master doc and individual sheets for 100% data persistence)
    try {
      const sheetDocRef = doc(db, 'daily_tasks_board', 'sheet_data');
      setDoc(sheetDocRef, {
        sheets: updatedSheets,
        updatedAt: new Date().toISOString()
      }, { merge: false }).catch(err => {
        console.warn('Firestore master sheet sync note:', err);
      });

      // Also persist each non-deleted sheet into daily_tasks_sheets collection
      const deletedIds: string[] = JSON.parse(localStorage.getItem('sabi_deleted_sheet_ids') || '[]');
      updatedSheets.forEach(sheet => {
        if (!deletedIds.includes(sheet.id)) {
          const indDocRef = doc(db, 'daily_tasks_sheets', sheet.id);
          setDoc(indDocRef, {
            ...sheet,
            updatedAt: new Date().toISOString()
          }, { merge: true }).catch(() => {});
        }
      });
    } catch (err) {
      console.warn('Firestore sync failed:', err);
    }
  }, [sheets, pushHistory]);

  // Firestore Real-time Listener (both master doc and collection)
  useEffect(() => {
    let unsubscribeMaster: (() => void) | null = null;
    let unsubscribeCollection: (() => void) | null = null;

    const getDeletedIds = (): string[] => {
      try {
        return JSON.parse(localStorage.getItem('sabi_deleted_sheet_ids') || '[]');
      } catch (e) {
        return [];
      }
    };

    try {
      const sheetDocRef = doc(db, 'daily_tasks_board', 'sheet_data');
      unsubscribeMaster = onSnapshot(sheetDocRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data && Array.isArray(data.sheets) && data.sheets.length > 0) {
            const deletedIds = getDeletedIds();
            const validSheets = data.sheets.filter((s: SheetData) => s && s.id && !deletedIds.includes(s.id));
            if (validSheets.length > 0) {
              isSyncingFromRemoteRef.current = true;
              setSheets(validSheets);
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(validSheets));
              setTimeout(() => {
                isSyncingFromRemoteRef.current = false;
              }, 100);
            }
          }
        }
      }, (error) => {
        console.warn('Firestore real-time subscription error:', error);
      });
    } catch (e) {
      console.warn('Could not set up master Firestore listener:', e);
    }

    try {
      unsubscribeCollection = onSnapshot(collection(db, 'daily_tasks_sheets'), (snapshot) => {
        if (!snapshot.empty) {
          const deletedIds = getDeletedIds();
          const remoteSheets: SheetData[] = [];
          snapshot.forEach(docSnap => {
            if (deletedIds.includes(docSnap.id)) {
              // Delete zombie doc from Firestore daily_tasks_sheets so it never returns
              deleteDoc(doc(db, 'daily_tasks_sheets', docSnap.id)).catch(() => {});
              return;
            }
            const d = docSnap.data() as SheetData;
            if (d && d.id && d.name && !deletedIds.includes(d.id)) {
              remoteSheets.push(d);
            }
          });

          if (remoteSheets.length > 0) {
            setSheets(prev => {
              const currentDeletedIds = getDeletedIds();
              const validPrev = prev.filter(s => !currentDeletedIds.includes(s.id));
              const map = new Map<string, SheetData>();
              validPrev.forEach(s => map.set(s.id, s));
              remoteSheets.forEach(s => {
                if (!currentDeletedIds.includes(s.id)) {
                  map.set(s.id, s);
                }
              });
              const merged = Array.from(map.values()).filter(s => !currentDeletedIds.includes(s.id));
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
              return merged;
            });
          }
        }
      }, (error) => {
        console.warn('Firestore collection listener note:', error);
      });
    } catch (e) {}

    return () => {
      if (unsubscribeMaster) unsubscribeMaster();
      if (unsubscribeCollection) unsubscribeCollection();
    };
  }, []);

  // Keyboard Shortcuts for Undo/Redo & Custom Events from Dashboard
  const handleUndo = useCallback(() => {
    if (historyRef.current.past.length === 0) {
      toast.info('No more actions to undo');
      return;
    }
    const previous = historyRef.current.past.pop()!;
    historyRef.current.future.push(JSON.parse(JSON.stringify(sheets)));
    setSheets(previous);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(previous));
    toast.success('Undone last action');
  }, [sheets]);

  const handleRedo = useCallback(() => {
    if (historyRef.current.future.length === 0) {
      toast.info('No more actions to redo');
      return;
    }
    const next = historyRef.current.future.pop()!;
    historyRef.current.past.push(JSON.parse(JSON.stringify(sheets)));
    setSheets(next);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    toast.success('Redone action');
  }, [sheets]);

  useEffect(() => {
    const onUndoEvent = () => handleUndo();
    const onRedoEvent = () => handleRedo();

    window.addEventListener('sabi-daily-tasks-undo', onUndoEvent);
    window.addEventListener('sabi-daily-tasks-redo', onRedoEvent);

    return () => {
      window.removeEventListener('sabi-daily-tasks-undo', onUndoEvent);
      window.removeEventListener('sabi-daily-tasks-redo', onRedoEvent);
    };
  }, [handleUndo, handleRedo]);

  // Focus cell input when editing starts (only if not already focused, and only select text if programmatic navigation)
  useEffect(() => {
    if (editingCell) {
      const activeEl = document.activeElement;
      const targetInput = document.querySelector(`input[data-cell-id="${editingCell.rowId}-${editingCell.colId}"]`) as HTMLInputElement | null;
      if (targetInput && targetInput !== activeEl) {
        targetInput.focus();
        if (shouldSelectOnFocusRef.current) {
          targetInput.select();
          shouldSelectOnFocusRef.current = false;
        }
      }
    }
  }, [editingCell]);

  // Focus header input when header editing starts
  useEffect(() => {
    if (editingHeaderColId && headerInputRef.current) {
      headerInputRef.current.focus();
      headerInputRef.current.select();
    }
  }, [editingHeaderColId]);

  // Filtered and Searched Rows
  const filteredRows = useMemo(() => {
    if (!currentSheet || !currentSheet.rows) return [];
    let rows = currentSheet.rows;

    // Search query across all fields
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      const isDigitSearch = !/[a-zA-Z]/.test(q) && qDigits.length >= 3;
      rows = rows.filter(row => {
        return Object.entries(row).some(([key, val]) => {
          if (key === 'id') return false;
          const strVal = String(val || '');
          if (strVal.toLowerCase().includes(q)) return true;
          if (isDigitSearch && (key.toLowerCase().includes('phone') || strVal.replace(/\D/g, '').length >= 7)) {
            return matchesPhoneSearch(strVal, searchQuery);
          }
          return false;
        });
      });
    }

    // Status filter
    if (statusFilter !== 'All') {
      rows = rows.filter(row => row.status === statusFilter);
    }

    return rows;
  }, [currentSheet, searchQuery, statusFilter]);

  // Pagination calculation
  const totalRows = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  // Summary Metrics
  const summaryStats = useMemo(() => {
    const allRows = currentSheet?.rows || [];
    const filledRows = allRows.filter(r => 
      (r.contactNumber && r.contactNumber.trim()) || 
      (r.comments && r.comments.trim()) || 
      (r.count && r.count.trim()) || 
      (r.status && r.status.trim())
    );

    const waitingCount = allRows.filter(r => r.status === 'Waiting for Image').length;
    const receivedCount = allRows.filter(r => r.status === 'Image Received').length;
    const cancelCount = allRows.filter(r => r.status === 'Cancel').length;
    const completedCount = allRows.filter(r => r.status === 'Completed').length;

    let totalQuantity = 0;
    allRows.forEach(r => {
      const val = parseInt(String(r.count || '').replace(/\D/g, ''), 10);
      if (!isNaN(val)) totalQuantity += val;
    });

    return {
      totalRows: allRows.length,
      filledRows: filledRows.length,
      waitingCount,
      receivedCount,
      cancelCount,
      completedCount,
      totalQuantity
    };
  }, [currentSheet]);

  // --- ACTIONS & HANDLERS ---

  // Normalized bounds of the current selection (minRow, maxRow, minCol, maxCol)
  const normalizedRange = useMemo(() => {
    if (!selectedRange) {
      if (selectedCell) {
        const rIdx = paginatedRows.findIndex(r => r.id === selectedCell.rowId);
        const cIdx = currentSheet.columns.findIndex(c => c.id === selectedCell.colId);
        if (rIdx !== -1 && cIdx !== -1) {
          return {
            minRow: rIdx,
            maxRow: rIdx,
            minCol: cIdx,
            maxCol: cIdx
          };
        }
      }
      return null;
    }
    return {
      minRow: Math.max(0, Math.min(selectedRange.startRowIdx, selectedRange.endRowIdx)),
      maxRow: Math.min(paginatedRows.length - 1, Math.max(selectedRange.startRowIdx, selectedRange.endRowIdx)),
      minCol: Math.max(0, Math.min(selectedRange.startColIdx, selectedRange.endColIdx)),
      maxCol: Math.min(currentSheet.columns.length - 1, Math.max(selectedRange.startColIdx, selectedRange.endColIdx))
    };
  }, [selectedRange, selectedCell, paginatedRows, currentSheet.columns]);

  // Check if a cell is included in the selection range
  const isCellInRange = useCallback((rowIdx: number, colIdx: number) => {
    if (!normalizedRange) return false;
    return (
      rowIdx >= normalizedRange.minRow &&
      rowIdx <= normalizedRange.maxRow &&
      colIdx >= normalizedRange.minCol &&
      colIdx <= normalizedRange.maxCol
    );
  }, [normalizedRange]);

  // Mouse Drag & Click Selection Handlers
  const handleCellMouseDown = (rowId: string, colId: string, rowIdx: number, colIdx: number, e: React.MouseEvent) => {
    if (editingCell) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('button') || 
      target.closest('input') || 
      target.closest('select') || 
      target.closest('[data-radix-popper-content-wrapper]') ||
      target.closest('[role="dialog"]')
    ) {
      return;
    }

    setDatePickerCell(null);
    setOpenDropdownCell(null);

    if (e.shiftKey && anchorCell) {
      const anchorRowIdx = paginatedRows.findIndex(r => r.id === anchorCell.rowId);
      const anchorColIdx = currentSheet.columns.findIndex(c => c.id === anchorCell.colId);
      if (anchorRowIdx !== -1 && anchorColIdx !== -1) {
        setSelectedCell({ rowId, colId });
        setSelectedRange({
          startRowIdx: anchorRowIdx,
          endRowIdx: rowIdx,
          startColIdx: anchorColIdx,
          endColIdx: colIdx
        });
        return;
      }
    }

    // Normal single-cell click & start potential drag
    setSelectedCell({ rowId, colId });
    setAnchorCell({ rowId, colId });
    setSelectedRange({
      startRowIdx: rowIdx,
      endRowIdx: rowIdx,
      startColIdx: colIdx,
      endColIdx: colIdx
    });
    setIsDraggingSelection(true);
  };

  const handleCellMouseEnter = (rowId: string, colId: string, rowIdx: number, colIdx: number) => {
    if (!isDraggingSelection || !anchorCell) return;
    const anchorRowIdx = paginatedRows.findIndex(r => r.id === anchorCell.rowId);
    const anchorColIdx = currentSheet.columns.findIndex(c => c.id === anchorCell.colId);
    if (anchorRowIdx === -1 || anchorColIdx === -1) return;

    setSelectedCell({ rowId, colId });
    setSelectedRange({
      startRowIdx: anchorRowIdx,
      endRowIdx: rowIdx,
      startColIdx: anchorColIdx,
      endColIdx: colIdx
    });
  };

  useEffect(() => {
    const handleMouseUp = () => {
      setIsDraggingSelection(false);
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  // Cell Edit Handlers
  const startEditingCell = (rowId: string, colId: string, initialValue: any, selectAll: boolean = false) => {
    setSelectedCell({ rowId, colId });
    setAnchorCell({ rowId, colId });
    const rIdx = paginatedRows.findIndex(r => r.id === rowId);
    const cIdx = currentSheet.columns.findIndex(c => c.id === colId);
    if (rIdx !== -1 && cIdx !== -1) {
      setSelectedRange({
        startRowIdx: rIdx,
        endRowIdx: rIdx,
        startColIdx: cIdx,
        endColIdx: cIdx
      });
    }
    setEditingCell({ rowId, colId });
    setCellEditValue(initialValue !== undefined && initialValue !== null ? String(initialValue) : '');
    shouldSelectOnFocusRef.current = selectAll;

    setTimeout(() => {
      const targetInput = document.querySelector(`input[data-cell-id="${rowId}-${colId}"]`) as HTMLInputElement | null;
      if (targetInput && document.activeElement !== targetInput) {
        targetInput.focus();
        if (selectAll) {
          targetInput.select();
        }
      }
    }, 10);
  };

  const commitCellEdit = (targetRowId?: string, targetColId?: string, targetValue?: string) => {
    const rowId = targetRowId || editingCell?.rowId;
    const colId = targetColId || editingCell?.colId;
    if (!rowId || !colId) return;

    const valueToCommit = targetValue !== undefined ? targetValue : cellEditValue;

    // Avoid unnecessary writes and re-renders if value didn't change
    const targetSheet = sheets.find(s => s.id === currentSheet.id) || currentSheet;
    const targetRow = targetSheet?.rows?.find(r => r.id === rowId);
    if (targetRow && String(targetRow[colId] ?? '') === String(valueToCommit ?? '')) {
      if (editingCell?.rowId === rowId && editingCell?.colId === colId) {
        setEditingCell(null);
      }
      return;
    }

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(row => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          [colId]: valueToCommit
        };
      });
      return { ...sheet, rows: updatedRows };
    });

    saveSheets(updatedSheets);
    if (editingCell?.rowId === rowId && editingCell?.colId === colId) {
      setEditingCell(null);
    }
  };

  const cancelCellEdit = () => {
    setEditingCell(null);
  };

  const handleCellStatusChange = (rowId: string, colIdOrStatus: string, newStatusOptional?: string) => {
    const colId = newStatusOptional !== undefined ? colIdOrStatus : 'status';
    const newStatus = newStatusOptional !== undefined ? newStatusOptional : colIdOrStatus;

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(row => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          [colId]: newStatus
        };
      });
      return { ...sheet, rows: updatedRows };
    });
    saveSheets(updatedSheets);
    setOpenDropdownCell(null);
    if (newStatus) {
      toast.success(`Updated to "${newStatus}"`);
    } else {
      toast.info('Cleared');
    }
  };

  const handleApplyDate = (rowId: string, colId: string, dateStr: string) => {
    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(row => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          [colId]: dateStr
        };
      });
      return { ...sheet, rows: updatedRows };
    });

    saveSheets(updatedSheets);
    setDatePickerCell(null);
    if (dateStr) {
      toast.success(`Date set to "${dateStr}"`);
    } else {
      toast.info('Date cleared');
    }
  };

  // Keyboard navigation inside an inline active input
  const handleInlineInputKeyDown = (e: React.KeyboardEvent, rowId: string, colId: string) => {
    const liveVal = (e.currentTarget as HTMLInputElement)?.value ?? cellEditValue;

    if (e.key === 'Enter') {
      e.preventDefault();
      commitCellEdit(rowId, colId, liveVal);
      const currIdx = paginatedRows.findIndex(r => r.id === rowId);
      const currColIdx = currentSheet.columns.findIndex(c => c.id === colId);
      if (currIdx < paginatedRows.length - 1 && currColIdx !== -1) {
        const nextRow = paginatedRows[currIdx + 1];
        setSelectedCell({ rowId: nextRow.id, colId });
        setAnchorCell({ rowId: nextRow.id, colId });
        setSelectedRange({
          startRowIdx: currIdx + 1,
          endRowIdx: currIdx + 1,
          startColIdx: currColIdx,
          endColIdx: currColIdx
        });
        setTimeout(() => {
          const nextInput = document.querySelector(`input[data-cell-id="${nextRow.id}-${colId}"]`) as HTMLInputElement | null;
          if (nextInput) {
            shouldSelectOnFocusRef.current = true;
            nextInput.focus();
          }
        }, 10);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelCellEdit();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitCellEdit(rowId, colId, liveVal);
      const colIndex = currentSheet.columns.findIndex(c => c.id === colId);
      const currRowIdx = paginatedRows.findIndex(r => r.id === rowId);
      if (e.shiftKey) {
        if (colIndex > 0) {
          const prevCol = currentSheet.columns[colIndex - 1];
          setSelectedCell({ rowId, colId: prevCol.id });
          setAnchorCell({ rowId, colId: prevCol.id });
          setSelectedRange({
            startRowIdx: currRowIdx,
            endRowIdx: currRowIdx,
            startColIdx: colIndex - 1,
            endColIdx: colIndex - 1
          });
          setTimeout(() => {
            const prevInput = document.querySelector(`input[data-cell-id="${rowId}-${prevCol.id}"]`) as HTMLInputElement | null;
            if (prevInput) {
              shouldSelectOnFocusRef.current = true;
              prevInput.focus();
            }
          }, 10);
        }
      } else {
        if (colIndex < currentSheet.columns.length - 1) {
          const nextCol = currentSheet.columns[colIndex + 1];
          setSelectedCell({ rowId, colId: nextCol.id });
          setAnchorCell({ rowId, colId: nextCol.id });
          setSelectedRange({
            startRowIdx: currRowIdx,
            endRowIdx: currRowIdx,
            startColIdx: colIndex + 1,
            endColIdx: colIndex + 1
          });
          setTimeout(() => {
            const nextInput = document.querySelector(`input[data-cell-id="${rowId}-${nextCol.id}"]`) as HTMLInputElement | null;
            if (nextInput) {
              shouldSelectOnFocusRef.current = true;
              nextInput.focus();
            }
          }, 10);
        }
      }
    } else if (e.key === 'ArrowUp') {
      const currIdx = paginatedRows.findIndex(r => r.id === rowId);
      if (currIdx > 0) {
        e.preventDefault();
        commitCellEdit(rowId, colId, liveVal);
        const prevRow = paginatedRows[currIdx - 1];
        const cIdx = currentSheet.columns.findIndex(c => c.id === colId);
        setSelectedCell({ rowId: prevRow.id, colId });
        setAnchorCell({ rowId: prevRow.id, colId });
        setSelectedRange({
          startRowIdx: currIdx - 1,
          endRowIdx: currIdx - 1,
          startColIdx: cIdx,
          endColIdx: cIdx
        });
        setTimeout(() => {
          const prevInput = document.querySelector(`input[data-cell-id="${prevRow.id}-${colId}"]`) as HTMLInputElement | null;
          if (prevInput) {
            shouldSelectOnFocusRef.current = true;
            prevInput.focus();
          }
        }, 10);
      }
    } else if (e.key === 'ArrowDown') {
      const currIdx = paginatedRows.findIndex(r => r.id === rowId);
      if (currIdx < paginatedRows.length - 1) {
        e.preventDefault();
        commitCellEdit(rowId, colId, liveVal);
        const nextRow = paginatedRows[currIdx + 1];
        const cIdx = currentSheet.columns.findIndex(c => c.id === colId);
        setSelectedCell({ rowId: nextRow.id, colId });
        setAnchorCell({ rowId: nextRow.id, colId });
        setSelectedRange({
          startRowIdx: currIdx + 1,
          endRowIdx: currIdx + 1,
          startColIdx: cIdx,
          endColIdx: cIdx
        });
        setTimeout(() => {
          const nextInput = document.querySelector(`input[data-cell-id="${nextRow.id}-${colId}"]`) as HTMLInputElement | null;
          if (nextInput) {
            shouldSelectOnFocusRef.current = true;
            nextInput.focus();
          }
        }, 10);
      }
    }
  };

  // Clipboard: Copy selected range as Tab-Separated Values (TSV)
  const handleCopySelectedRange = useCallback(async () => {
    if (!normalizedRange) return;
    const { minRow, maxRow, minCol, maxCol } = normalizedRange;
    const lines: string[] = [];

    for (let r = minRow; r <= maxRow; r++) {
      const row = paginatedRows[r];
      if (!row) continue;
      const rowCells: string[] = [];
      for (let c = minCol; c <= maxCol; c++) {
        const colDef = currentSheet.columns[c];
        if (!colDef) continue;
        const val = row[colDef.id] !== undefined && row[colDef.id] !== null ? String(row[colDef.id]) : '';
        rowCells.push(val);
      }
      lines.push(rowCells.join('\t'));
    }

    const tsvData = lines.join('\n');
    try {
      await navigator.clipboard.writeText(tsvData);
      toast.success(`Copied ${maxRow - minRow + 1}×${maxCol - minCol + 1} cells to clipboard`);
    } catch (err) {
      console.error('Clipboard copy failed:', err);
    }
  }, [normalizedRange, paginatedRows, currentSheet.columns]);

  // Clipboard: Cut selected range
  const handleCutSelectedRange = useCallback(async () => {
    if (!normalizedRange) return;
    await handleCopySelectedRange();

    const { minRow, maxRow, minCol, maxCol } = normalizedRange;
    const affectedRowIds = new Set<string>();
    for (let r = minRow; r <= maxRow; r++) {
      if (paginatedRows[r]) affectedRowIds.add(paginatedRows[r].id);
    }

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(row => {
        if (!affectedRowIds.has(row.id)) return row;
        const newRow = { ...row };
        for (let c = minCol; c <= maxCol; c++) {
          const colDef = currentSheet.columns[c];
          if (colDef) {
            newRow[colDef.id] = '';
          }
        }
        return newRow;
      });
      return { ...sheet, rows: updatedRows };
    });

    saveSheets(updatedSheets);
    toast.success('Cut selected range');
  }, [normalizedRange, handleCopySelectedRange, paginatedRows, currentSheet, sheets, saveSheets]);

  // Clipboard: Paste tabular data into grid
  const handlePasteIntoGrid = useCallback(async () => {
    if (!selectedCell) return;
    let clipText = '';
    try {
      clipText = await navigator.clipboard.readText();
    } catch (err) {
      console.warn('Clipboard read error:', err);
      return;
    }

    if (!clipText) return;

    const rawLines = clipText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === '') {
      rawLines.pop();
    }
    const matrix = rawLines.map(line => line.split('\t'));
    if (matrix.length === 0 || matrix[0].length === 0) return;

    const startRowIdx = normalizedRange ? normalizedRange.minRow : paginatedRows.findIndex(r => r.id === selectedCell.rowId);
    const startColIdx = normalizedRange ? normalizedRange.minCol : currentSheet.columns.findIndex(c => c.id === selectedCell.colId);
    if (startRowIdx === -1 || startColIdx === -1) return;

    const rowIdMap = new Map<string, Record<string, string>>();

    for (let r = 0; r < matrix.length; r++) {
      const targetRowIdx = startRowIdx + r;
      if (targetRowIdx >= paginatedRows.length) break;
      const targetRow = paginatedRows[targetRowIdx];
      if (!targetRow) continue;

      if (!rowIdMap.has(targetRow.id)) {
        rowIdMap.set(targetRow.id, {});
      }
      const rowUpdates = rowIdMap.get(targetRow.id)!;

      for (let c = 0; c < matrix[r].length; c++) {
        const targetColIdx = startColIdx + c;
        if (targetColIdx >= currentSheet.columns.length) break;
        const colDef = currentSheet.columns[targetColIdx];
        if (colDef) {
          rowUpdates[colDef.id] = matrix[r][c];
        }
      }
    }

    if (rowIdMap.size === 0) return;

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(row => {
        if (!rowIdMap.has(row.id)) return row;
        return {
          ...row,
          ...rowIdMap.get(row.id)
        };
      });
      return { ...sheet, rows: updatedRows };
    });

    saveSheets(updatedSheets);

    const pastedEndRow = Math.min(paginatedRows.length - 1, startRowIdx + matrix.length - 1);
    const pastedEndCol = Math.min(currentSheet.columns.length - 1, startColIdx + (matrix[0]?.length || 1) - 1);
    setSelectedRange({
      startRowIdx,
      endRowIdx: pastedEndRow,
      startColIdx,
      endColIdx: pastedEndCol
    });
    setAnchorCell({ rowId: paginatedRows[startRowIdx].id, colId: currentSheet.columns[startColIdx].id });
    setSelectedCell({ rowId: paginatedRows[pastedEndRow].id, colId: currentSheet.columns[pastedEndCol].id });

    toast.success(`Pasted data into ${pastedEndRow - startRowIdx + 1}×${pastedEndCol - startColIdx + 1} cells`);
  }, [selectedCell, normalizedRange, paginatedRows, currentSheet, sheets, saveSheets]);

  // Select all cells in the current page
  const handleSelectAllGrid = useCallback(() => {
    if (paginatedRows.length === 0 || currentSheet.columns.length === 0) return;
    setSelectedRange({
      startRowIdx: 0,
      endRowIdx: paginatedRows.length - 1,
      startColIdx: 0,
      endColIdx: currentSheet.columns.length - 1
    });
    setAnchorCell({ rowId: paginatedRows[0].id, colId: currentSheet.columns[0].id });
    setSelectedCell({ rowId: paginatedRows[paginatedRows.length - 1].id, colId: currentSheet.columns[currentSheet.columns.length - 1].id });
  }, [paginatedRows, currentSheet.columns]);

  // Excel Fill Down (Ctrl + D): duplicate top value downwards across selected rows
  const handleFillDown = useCallback(() => {
    if (!normalizedRange) return;
    const { minRow, maxRow, minCol, maxCol } = normalizedRange;

    // Multi-row selection: Copy top row's cells downwards across all selected rows
    if (minRow < maxRow) {
      const topRow = paginatedRows[minRow];
      if (!topRow) return;

      const targetRowIds = new Set<string>();
      for (let r = minRow + 1; r <= maxRow; r++) {
        if (paginatedRows[r]) targetRowIds.add(paginatedRows[r].id);
      }

      const updatedSheets = sheets.map(sheet => {
        if (sheet.id !== currentSheet.id) return sheet;
        const updatedRows = sheet.rows.map(row => {
          if (!targetRowIds.has(row.id)) return row;
          const newRow = { ...row };
          for (let c = minCol; c <= maxCol; c++) {
            const colDef = currentSheet.columns[c];
            if (colDef) {
              newRow[colDef.id] = topRow[colDef.id] !== undefined ? topRow[colDef.id] : '';
            }
          }
          return newRow;
        });
        return { ...sheet, rows: updatedRows };
      });

      saveSheets(updatedSheets);
      const rowCount = maxRow - minRow + 1;
      toast.success(`Filled down (Ctrl+D) across ${rowCount} rows`);
    } else if (minRow === maxRow && minRow > 0) {
      // Single row / cell selection: copy from cell directly above
      const sourceRow = paginatedRows[minRow - 1];
      const targetRow = paginatedRows[minRow];
      if (!sourceRow || !targetRow) return;

      const updatedSheets = sheets.map(sheet => {
        if (sheet.id !== currentSheet.id) return sheet;
        const updatedRows = sheet.rows.map(row => {
          if (row.id !== targetRow.id) return row;
          const newRow = { ...row };
          for (let c = minCol; c <= maxCol; c++) {
            const colDef = currentSheet.columns[c];
            if (colDef) {
              newRow[colDef.id] = sourceRow[colDef.id] !== undefined ? sourceRow[colDef.id] : '';
            }
          }
          return newRow;
        });
        return { ...sheet, rows: updatedRows };
      });

      saveSheets(updatedSheets);
      toast.success('Filled down from cell above (Ctrl+D)');
    }
  }, [normalizedRange, paginatedRows, currentSheet, sheets, saveSheets]);

  // Excel Fill Right (Ctrl + R): duplicate leftmost value rightwards across selected columns
  const handleFillRight = useCallback(() => {
    if (!normalizedRange) return;
    const { minRow, maxRow, minCol, maxCol } = normalizedRange;

    // Multi-column selection: For each row in selection, copy leftmost cell value rightwards
    if (minCol < maxCol) {
      const targetRowIdMap = new Map<string, SheetRow>();
      for (let r = minRow; r <= maxRow; r++) {
        if (paginatedRows[r]) targetRowIdMap.set(paginatedRows[r].id, paginatedRows[r]);
      }

      const sourceColDef = currentSheet.columns[minCol];
      if (!sourceColDef) return;

      const updatedSheets = sheets.map(sheet => {
        if (sheet.id !== currentSheet.id) return sheet;
        const updatedRows = sheet.rows.map(row => {
          if (!targetRowIdMap.has(row.id)) return row;
          const newRow = { ...row };
          const leftVal = row[sourceColDef.id] !== undefined ? row[sourceColDef.id] : '';
          for (let c = minCol + 1; c <= maxCol; c++) {
            const colDef = currentSheet.columns[c];
            if (colDef) {
              newRow[colDef.id] = leftVal;
            }
          }
          return newRow;
        });
        return { ...sheet, rows: updatedRows };
      });

      saveSheets(updatedSheets);
      const colCount = maxCol - minCol + 1;
      toast.success(`Filled right (Ctrl+R) across ${colCount} columns`);
    } else if (minCol === maxCol && minCol > 0) {
      // Single column / cell selection: copy from cell directly to the left
      const targetRowIds = new Set<string>();
      for (let r = minRow; r <= maxRow; r++) {
        if (paginatedRows[r]) targetRowIds.add(paginatedRows[r].id);
      }

      const sourceColDef = currentSheet.columns[minCol - 1];
      const targetColDef = currentSheet.columns[minCol];
      if (!sourceColDef || !targetColDef) return;

      const updatedSheets = sheets.map(sheet => {
        if (sheet.id !== currentSheet.id) return sheet;
        const updatedRows = sheet.rows.map(row => {
          if (!targetRowIds.has(row.id)) return row;
          const newRow = { ...row };
          newRow[targetColDef.id] = row[sourceColDef.id] !== undefined ? row[sourceColDef.id] : '';
          return newRow;
        });
        return { ...sheet, rows: updatedRows };
      });

      saveSheets(updatedSheets);
      toast.success('Filled right from cell on left (Ctrl+R)');
    }
  }, [normalizedRange, paginatedRows, currentSheet, sheets, saveSheets]);

  // Unified Global Keyboard Listener for Grid Navigation & Actions
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // 1. If currently editing a cell, or modal is open, or focused in an input/textarea/select, DO NOT intercept
      if (editingCell || isHeaderManagerOpen || editingHeaderColId || editingSheetId) return;
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const activeEl = document.activeElement as HTMLElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable)) {
        return;
      }

      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      // Undo / Redo
      if (isCtrlOrCmd && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (isCtrlOrCmd && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Fill Down (Ctrl/Cmd + D) - duplicate column value downwards
      if (isCtrlOrCmd && e.key.toLowerCase() === 'd') {
        if (selectedCell || selectedRange) {
          e.preventDefault();
          handleFillDown();
        }
        return;
      }

      // Fill Right (Ctrl/Cmd + R) - duplicate row value rightwards
      if (isCtrlOrCmd && e.key.toLowerCase() === 'r') {
        if (selectedCell || selectedRange) {
          e.preventDefault();
          handleFillRight();
        }
        return;
      }

      // Copy: Ctrl/Cmd + C
      if (isCtrlOrCmd && e.key.toLowerCase() === 'c') {
        if (selectedCell || selectedRange) {
          e.preventDefault();
          handleCopySelectedRange();
        }
        return;
      }

      // Cut: Ctrl/Cmd + X
      if (isCtrlOrCmd && e.key.toLowerCase() === 'x') {
        if (selectedCell || selectedRange) {
          e.preventDefault();
          handleCutSelectedRange();
        }
        return;
      }

      // Paste: Ctrl/Cmd + V
      if (isCtrlOrCmd && e.key.toLowerCase() === 'v') {
        if (selectedCell || selectedRange) {
          e.preventDefault();
          handlePasteIntoGrid();
        }
        return;
      }

      // Select All: Ctrl/Cmd + A
      if (isCtrlOrCmd && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleSelectAllGrid();
        return;
      }

      // If no cell is selected, nothing more to do
      if (!selectedCell) return;

      const { rowId, colId } = selectedCell;
      const currRowIdx = paginatedRows.findIndex(r => r.id === rowId);
      const currColIdx = currentSheet.columns.findIndex(c => c.id === colId);
      if (currRowIdx === -1 || currColIdx === -1) return;

      const anchorRowIdx = anchorCell ? paginatedRows.findIndex(r => r.id === anchorCell.rowId) : currRowIdx;
      const anchorColIdx = anchorCell ? currentSheet.columns.findIndex(c => c.id === anchorCell.colId) : currColIdx;
      const effectiveAnchorRow = anchorRowIdx === -1 ? currRowIdx : anchorRowIdx;
      const effectiveAnchorCol = anchorColIdx === -1 ? currColIdx : anchorColIdx;

      // ARROW DOWN (A1 -> A2)
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        if (currRowIdx < paginatedRows.length - 1) {
          const nextRowIdx = currRowIdx + 1;
          const nextRowId = paginatedRows[nextRowIdx].id;
          setSelectedCell({ rowId: nextRowId, colId });
          if (e.shiftKey) {
            setSelectedRange({
              startRowIdx: effectiveAnchorRow,
              endRowIdx: nextRowIdx,
              startColIdx: selectedRange ? selectedRange.startColIdx : effectiveAnchorCol,
              endColIdx: selectedRange ? selectedRange.endColIdx : effectiveAnchorCol
            });
          } else {
            setAnchorCell({ rowId: nextRowId, colId });
            setSelectedRange({
              startRowIdx: nextRowIdx,
              endRowIdx: nextRowIdx,
              startColIdx: currColIdx,
              endColIdx: currColIdx
            });
          }
        }
        return;
      }

      // ARROW UP (A2 -> A1)
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        if (currRowIdx > 0) {
          const prevRowIdx = currRowIdx - 1;
          const prevRowId = paginatedRows[prevRowIdx].id;
          setSelectedCell({ rowId: prevRowId, colId });
          if (e.shiftKey) {
            setSelectedRange({
              startRowIdx: effectiveAnchorRow,
              endRowIdx: prevRowIdx,
              startColIdx: selectedRange ? selectedRange.startColIdx : effectiveAnchorCol,
              endColIdx: selectedRange ? selectedRange.endColIdx : effectiveAnchorCol
            });
          } else {
            setAnchorCell({ rowId: prevRowId, colId });
            setSelectedRange({
              startRowIdx: prevRowIdx,
              endRowIdx: prevRowIdx,
              startColIdx: currColIdx,
              endColIdx: currColIdx
            });
          }
        }
        return;
      }

      // ARROW RIGHT (A1 -> B1 -> C1)
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        if (currColIdx < currentSheet.columns.length - 1) {
          const nextColIdx = currColIdx + 1;
          const nextColId = currentSheet.columns[nextColIdx].id;
          setSelectedCell({ rowId, colId: nextColId });
          if (e.shiftKey) {
            setSelectedRange({
              startRowIdx: selectedRange ? selectedRange.startRowIdx : effectiveAnchorRow,
              endRowIdx: selectedRange ? selectedRange.endRowIdx : effectiveAnchorRow,
              startColIdx: effectiveAnchorCol,
              endColIdx: nextColIdx
            });
          } else {
            setAnchorCell({ rowId, colId: nextColId });
            setSelectedRange({
              startRowIdx: currRowIdx,
              endRowIdx: currRowIdx,
              startColIdx: nextColIdx,
              endColIdx: nextColIdx
            });
          }
        }
        return;
      }

      // ARROW LEFT (C1 -> B1 -> A1)
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        if (currColIdx > 0) {
          const prevColIdx = currColIdx - 1;
          const prevColId = currentSheet.columns[prevColIdx].id;
          setSelectedCell({ rowId, colId: prevColId });
          if (e.shiftKey) {
            setSelectedRange({
              startRowIdx: selectedRange ? selectedRange.startRowIdx : effectiveAnchorRow,
              endRowIdx: selectedRange ? selectedRange.endRowIdx : effectiveAnchorRow,
              startColIdx: effectiveAnchorCol,
              endColIdx: prevColIdx
            });
          } else {
            setAnchorCell({ rowId, colId: prevColId });
            setSelectedRange({
              startRowIdx: currRowIdx,
              endRowIdx: currRowIdx,
              startColIdx: prevColIdx,
              endColIdx: prevColIdx
            });
          }
        }
        return;
      }

      // TAB
      if (e.key === 'Tab') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        if (e.shiftKey) {
          if (currColIdx > 0) {
            const prevColId = currentSheet.columns[currColIdx - 1].id;
            setSelectedCell({ rowId, colId: prevColId });
            setAnchorCell({ rowId, colId: prevColId });
            setSelectedRange({
              startRowIdx: currRowIdx,
              endRowIdx: currRowIdx,
              startColIdx: currColIdx - 1,
              endColIdx: currColIdx - 1
            });
          } else if (currRowIdx > 0) {
            const prevRowId = paginatedRows[currRowIdx - 1].id;
            const lastColIdx = currentSheet.columns.length - 1;
            const lastColId = currentSheet.columns[lastColIdx].id;
            setSelectedCell({ rowId: prevRowId, colId: lastColId });
            setAnchorCell({ rowId: prevRowId, colId: lastColId });
            setSelectedRange({
              startRowIdx: currRowIdx - 1,
              endRowIdx: currRowIdx - 1,
              startColIdx: lastColIdx,
              endColIdx: lastColIdx
            });
          }
        } else {
          if (currColIdx < currentSheet.columns.length - 1) {
            const nextColId = currentSheet.columns[currColIdx + 1].id;
            setSelectedCell({ rowId, colId: nextColId });
            setAnchorCell({ rowId, colId: nextColId });
            setSelectedRange({
              startRowIdx: currRowIdx,
              endRowIdx: currRowIdx,
              startColIdx: currColIdx + 1,
              endColIdx: currColIdx + 1
            });
          } else if (currRowIdx < paginatedRows.length - 1) {
            const nextRowId = paginatedRows[currRowIdx + 1].id;
            const firstColId = currentSheet.columns[0].id;
            setSelectedCell({ rowId: nextRowId, colId: firstColId });
            setAnchorCell({ rowId: nextRowId, colId: firstColId });
            setSelectedRange({
              startRowIdx: currRowIdx + 1,
              endRowIdx: currRowIdx + 1,
              startColIdx: 0,
              endColIdx: 0
            });
          }
        }
        return;
      }

      // ENTER
      if (e.key === 'Enter') {
        e.preventDefault();
        const row = currentSheet.rows.find(r => r.id === rowId);
        const col = currentSheet.columns[currColIdx];
        if (row && col) {
          const isDateCol = col.id === 'date' || col.type === 'date' || col.id === 'birthday' || col.id === 'dispatch' || col.label.toLowerCase().includes('date');
          const isSelectCol = col.id === 'status' || col.type === 'select';
          if (isDateCol) {
            setDatePickerCell({ rowId, colId });
          } else if (isSelectCol) {
            setOpenDropdownCell({ rowId, colId });
          } else {
            startEditingCell(rowId, colId, row[colId]);
          }
        }
        return;
      }

      // ESCAPE
      if (e.key === 'Escape') {
        e.preventDefault();
        setDatePickerCell(null);
        setOpenDropdownCell(null);
        setSelectedRange({
          startRowIdx: currRowIdx,
          endRowIdx: currRowIdx,
          startColIdx: currColIdx,
          endColIdx: currColIdx
        });
        return;
      }

      // DELETE / BACKSPACE (Clears all cells in selectedRange)
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (!normalizedRange) return;
        const { minRow, maxRow, minCol, maxCol } = normalizedRange;
        const targetRowIds = new Set<string>();
        for (let r = minRow; r <= maxRow; r++) {
          if (paginatedRows[r]) targetRowIds.add(paginatedRows[r].id);
        }

        const updatedSheets = sheets.map(sheet => {
          if (sheet.id !== currentSheet.id) return sheet;
          const updatedRows = sheet.rows.map(row => {
            if (!targetRowIds.has(row.id)) return row;
            const newRow = { ...row };
            for (let c = minCol; c <= maxCol; c++) {
              const colDef = currentSheet.columns[c];
              if (colDef) newRow[colDef.id] = '';
            }
            return newRow;
          });
          return { ...sheet, rows: updatedRows };
        });

        saveSheets(updatedSheets);
        return;
      }

      // Single character input directly starts typing into editable cell
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const col = currentSheet.columns[currColIdx];
        if (col && col.id !== 'status' && col.type !== 'select') {
          const isDateCol = col.id === 'date' || col.type === 'date' || col.id === 'birthday' || col.id === 'dispatch' || col.label.toLowerCase().includes('date');
          if (!isDateCol) {
            e.preventDefault();
            setDatePickerCell(null);
            setOpenDropdownCell(null);
            startEditingCell(rowId, colId, e.key);
          }
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    selectedCell,
    anchorCell,
    selectedRange,
    normalizedRange,
    editingCell,
    paginatedRows,
    currentSheet,
    isHeaderManagerOpen,
    editingHeaderColId,
    editingSheetId,
    sheets,
    handleUndo,
    handleRedo,
    handleCopySelectedRange,
    handleCutSelectedRange,
    handlePasteIntoGrid,
    handleSelectAllGrid,
    handleFillDown,
    handleFillRight,
    saveSheets
  ]);

  // Auto-scroll and DOM focus on selected cell (do not steal focus if an input or textarea is active)
  useEffect(() => {
    if (selectedCell && !editingCell && !openDropdownCell && !datePickerCell) {
      const activeEl = document.activeElement;
      if (activeEl && (
        activeEl.tagName === 'INPUT' || 
        activeEl.tagName === 'TEXTAREA' || 
        activeEl.closest('[data-radix-popper-content-wrapper]') || 
        activeEl.closest('[role="dialog"]')
      )) {
        return;
      }
      const cellEl = document.querySelector(`[data-cell-id="${selectedCell.rowId}-${selectedCell.colId}"]`) as HTMLElement;
      if (cellEl && cellEl !== activeEl) {
        if (cellEl.tagName === 'INPUT' || cellEl.tabIndex >= 0) {
          cellEl.focus({ preventScroll: true });
        }
        cellEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }
  }, [selectedCell, editingCell, openDropdownCell, datePickerCell]);

  // Add Row Handler
  const handleAddRow = (insertAtIndex?: number) => {
    const today = new Date();
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();
    const formattedDate = `${day}.${month}.${year}`;

    const newRow = createEmptyRow(currentSheet.rows.length + 1, formattedDate);

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const newRows = [...sheet.rows];
      if (typeof insertAtIndex === 'number' && insertAtIndex >= 0 && insertAtIndex <= newRows.length) {
        newRows.splice(insertAtIndex, 0, newRow);
      } else {
        newRows.push(newRow);
      }
      return { ...sheet, rows: newRows };
    });

    saveSheets(updatedSheets);

    // If added at the end, navigate to that page
    if (typeof insertAtIndex !== 'number') {
      const newTotal = currentSheet.rows.length + 1;
      const targetPage = Math.ceil(newTotal / PAGE_SIZE);
      setCurrentPage(targetPage);
    }

    toast.success('New row added');
  };

  // Delete Row Handler
  const handleDeleteRow = (rowId: string) => {
    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return {
        ...sheet,
        rows: sheet.rows.filter(r => r.id !== rowId)
      };
    });

    saveSheets(updatedSheets);
    setSelectedRowIds(prev => prev.filter(id => id !== rowId));
    toast.success('Row deleted');
  };

  // Bulk Delete Selected Rows
  const handleBulkDelete = () => {
    if (selectedRowIds.length === 0) return;
    const count = selectedRowIds.length;

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return {
        ...sheet,
        rows: sheet.rows.filter(r => !selectedRowIds.includes(r.id))
      };
    });

    saveSheets(updatedSheets);
    setSelectedRowIds([]);
    toast.success(`Deleted ${count} selected rows`);
  };

  // Duplicate Row
  const handleDuplicateRow = (rowId: string) => {
    const targetRow = currentSheet.rows.find(r => r.id === rowId);
    if (!targetRow) return;

    const targetIdx = currentSheet.rows.findIndex(r => r.id === rowId);
    const duplicatedRow: SheetRow = {
      ...targetRow,
      id: `row-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`
    };

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const newRows = [...sheet.rows];
      newRows.splice(targetIdx + 1, 0, duplicatedRow);
      return { ...sheet, rows: newRows };
    });

    saveSheets(updatedSheets);
    toast.success('Row duplicated');
  };

  // Clear Row Contents
  const handleClearRow = (rowId: string) => {
    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedRows = sheet.rows.map(r => {
        if (r.id !== rowId) return r;
        const cleared: SheetRow = { id: r.id };
        currentSheet.columns.forEach(col => {
          cleared[col.id] = col.id === 'date' ? r.date || '' : '';
        });
        return cleared;
      });
      return { ...sheet, rows: updatedRows };
    });
    saveSheets(updatedSheets);
    toast.success('Row cleared');
  };

  // Header Renaming
  const startEditingHeader = (col: ColumnDef) => {
    setEditingHeaderColId(col.id);
    setHeaderEditTitle(col.label);
  };

  const commitHeaderEdit = () => {
    if (!editingHeaderColId || !headerEditTitle.trim()) {
      setEditingHeaderColId(null);
      return;
    }

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      const updatedCols = sheet.columns.map(col => {
        if (col.id !== editingHeaderColId) return col;
        return { ...col, label: headerEditTitle.trim() };
      });
      return { ...sheet, columns: updatedCols };
    });

    saveSheets(updatedSheets);
    setEditingHeaderColId(null);
    toast.success('Column header updated');
  };

  // Add New Column
  const handleAddColumn = () => {
    if (!newColumnName.trim()) {
      toast.error('Please enter a column title');
      return;
    }

    const colKey = `col_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newCol: ColumnDef = {
      id: colKey,
      label: newColumnName.trim(),
      width: 160,
      type: newColumnType
    };

    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return {
        ...sheet,
        columns: [...sheet.columns, newCol]
      };
    });

    saveSheets(updatedSheets);
    setNewColumnName('');
    setIsAddColumnOpen(false);
    toast.success(`Column "${newCol.label}" added successfully`);
  };

  // Delete Column
  const handleDeleteColumn = (colId: string) => {
    if (currentSheet.columns.length <= 1) {
      toast.error('A sheet must have at least one column');
      return;
    }

    const colToDelete = currentSheet.columns.find(c => c.id === colId);
    const updatedSheets = sheets.map(sheet => {
      if (sheet.id !== currentSheet.id) return sheet;
      return {
        ...sheet,
        columns: sheet.columns.filter(c => c.id !== colId)
      };
    });

    saveSheets(updatedSheets);
    toast.success(`Column "${colToDelete?.label || ''}" deleted`);
  };

  // Sort Column Handler (Handles Date/Month, Numeric, Text with empty rows always at bottom)
  const handleSortColumn = (col: ColumnDef, direction: 'asc' | 'desc') => {
    const isDateCol = 
      col.type === 'date' || 
      col.id === 'birthday' || 
      col.id === 'date' || 
      col.id === 'dispatch' ||
      /date|birthday|bday|dob|dispatch|month/i.test(col.id) ||
      /date|birthday|bday|dob|dispatch|month/i.test(col.label);

    const isNumberCol = 
      col.type === 'number' || 
      col.id === 'count' ||
      /count|qty|quantity|amount|price|total|rate/i.test(col.id) ||
      /count|qty|quantity|amount|price|total|rate/i.test(col.label);

    const updatedSheets = sheets.map(s => {
      if (s.id !== currentSheet.id) return s;

      const sortedRows = [...s.rows].sort((rowA, rowB) => {
        const rawA = rowA[col.id];
        const rawB = rowB[col.id];

        const strA = rawA !== undefined && rawA !== null ? String(rawA).trim() : '';
        const strB = rawB !== undefined && rawB !== null ? String(rawB).trim() : '';

        const isEmptyA = strA === '';
        const isEmptyB = strB === '';

        // 1. EMPTY CELLS ALWAYS GO TO BOTTOM REGARDLESS OF ASC OR DESC
        if (isEmptyA && isEmptyB) {
          const hasAnyA = s.columns.some(c => rowA[c.id] && String(rowA[c.id]).trim() !== '');
          const hasAnyB = s.columns.some(c => rowB[c.id] && String(rowB[c.id]).trim() !== '');
          if (hasAnyA && !hasAnyB) return -1;
          if (!hasAnyA && hasAnyB) return 1;
          return 0;
        }
        if (isEmptyA) return 1; // rowA goes to bottom
        if (isEmptyB) return -1; // rowB goes to bottom

        let comparison = 0;

        // 2. DATE / MONTH-WISE SORTING
        const dateA = parseCellDateToDate(strA);
        const dateB = parseCellDateToDate(strB);

        if (isDateCol || (dateA && dateB)) {
          if (dateA && dateB) {
            comparison = dateA.getTime() - dateB.getTime();
          } else if (dateA && !dateB) {
            comparison = -1;
          } else if (!dateA && dateB) {
            comparison = 1;
          } else {
            comparison = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
          }
        } 
        // 3. NUMERIC SORTING
        else if (isNumberCol || (!isNaN(Number(strA.replace(/,/g, ''))) && !isNaN(Number(strB.replace(/,/g, ''))))) {
          const numA = Number(strA.replace(/,/g, ''));
          const numB = Number(strB.replace(/,/g, ''));
          if (!isNaN(numA) && !isNaN(numB)) {
            comparison = numA - numB;
          } else {
            comparison = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
          }
        } 
        // 4. NATURAL TEXT SORTING
        else {
          comparison = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
        }

        return direction === 'asc' ? comparison : -comparison;
      });

      return { ...s, rows: sortedRows };
    });

    saveSheets(updatedSheets);
    setCurrentPage(1);

    if (direction === 'asc') {
      toast.success(`Sorted by "${col.label}" (A to Z - ${isDateCol ? 'Month Wise (Earliest First)' : 'Ascending'})`);
    } else {
      toast.success(`Sorted by "${col.label}" (Z to A - ${isDateCol ? 'Month Wise (Latest First)' : 'Descending'})`);
    }
  };

  // Sheet Tabs Actions
  const handleAddSheet = () => {
    const newSheetNumber = sheets.length + 1;
    const newSheet: SheetData = {
      id: `sheet-${Date.now()}`,
      name: `Sheet ${newSheetNumber}`,
      columns: [...DEFAULT_COLUMNS],
      rows: generateInitialRows(25)
    };

    const updated = [...sheets, newSheet];
    saveSheets(updated);
    setActiveSheetId(newSheet.id);
    setCurrentPage(1);
    toast.success(`Created "${newSheet.name}"`);
  };

  const handleClearEntireSheet = (sheetId: string) => {
    const targetSheet = sheets.find(s => s.id === sheetId);
    const updated = sheets.map(s => {
      if (s.id !== sheetId) return s;
      return {
        ...s,
        rows: generateInitialRows(25)
      };
    });
    saveSheets(updated);
    setSelectedRowIds([]);
    toast.success(`Cleared all data in "${targetSheet?.name || 'sheet'}"`);
  };

  const handleRenameSheet = (sheetId: string) => {
    if (!sheetRenameValue.trim()) {
      setEditingSheetId(null);
      return;
    }

    const updated = sheets.map(s => {
      if (s.id !== sheetId) return s;
      return { ...s, name: sheetRenameValue.trim() };
    });

    saveSheets(updated);
    setEditingSheetId(null);
    toast.success('Sheet renamed');
  };

  const handleDeleteSheet = (sheetId: string) => {
    if (sheets.length <= 1) {
      toast.error('You cannot delete the only sheet');
      return;
    }

    const sheetToDelete = sheets.find(s => s.id === sheetId);
    if (!window.confirm(`Are you sure you want to permanently delete sheet "${sheetToDelete?.name || ''}"?`)) {
      return;
    }

    // 1. Permanently track in deleted sheet IDs
    const deletedIds: string[] = JSON.parse(localStorage.getItem('sabi_deleted_sheet_ids') || '[]');
    if (!deletedIds.includes(sheetId)) {
      deletedIds.push(sheetId);
      localStorage.setItem('sabi_deleted_sheet_ids', JSON.stringify(deletedIds));
    }

    // 2. Remove from active state and local storage immediately
    const updated = sheets.filter(s => s.id !== sheetId && !deletedIds.includes(s.id));
    setSheets(updated);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));

    // 3. Switch active sheet if needed
    if (activeSheetId === sheetId) {
      const nextActive = updated[0]?.id || 'sheet-aug';
      setActiveSheetId(nextActive);
      setCurrentPage(1);
    }

    // 4. Overwrite master document in Firestore
    try {
      const sheetDocRef = doc(db, 'daily_tasks_board', 'sheet_data');
      setDoc(sheetDocRef, {
        sheets: updated,
        updatedAt: new Date().toISOString()
      }, { merge: false }).catch(err => {
        console.warn('Firestore master sheet sync note:', err);
      });
    } catch (e) {}

    // 5. Permanently delete from daily_tasks_sheets Firestore collection
    try {
      deleteDoc(doc(db, 'daily_tasks_sheets', sheetId)).catch(err => {
        console.warn('Firestore doc delete note:', err);
      });
    } catch (e) {}

    toast.success(`Deleted sheet "${sheetToDelete?.name || ''}" permanently`);
  };

  // Export to Excel (.xlsx)
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Export all sheets or active sheet
      sheets.forEach(sheet => {
        const headers = sheet.columns.map(c => c.label);
        const dataRows = sheet.rows.map(row => {
          return sheet.columns.map(c => row[c.id] || '');
        });

        const sheetData = [headers, ...dataRows];
        const ws = XLSX.utils.aoa_to_sheet(sheetData);

        // Auto width
        const colWidths = sheet.columns.map(c => ({ wch: Math.max(12, (c.label || '').length + 4) }));
        ws['!cols'] = colWidths;

        XLSX.utils.book_append_sheet(wb, ws, sheet.name.substring(0, 31));
      });

      const todayStr = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `Daily_Tasks_${todayStr}.xlsx`);
      toast.success('Excel workbook exported successfully!');
    } catch (e) {
      console.error('Export error:', e);
      toast.error('Failed to export Excel file');
    }
  };

  // Import from Excel (.xlsx/.csv)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rawJson: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (!rawJson || rawJson.length === 0) {
          toast.error('Uploaded file is empty');
          return;
        }

        const headerRow = rawJson[0] as string[];
        const dataRows = rawJson.slice(1);

        // Build columns
        const importedColumns: ColumnDef[] = headerRow.map((h, i) => {
          const colLabel = String(h || `Column ${i + 1}`).trim();
          const colId = colLabel.toLowerCase().replace(/[^a-zA-Z0-9]/g, '') || `col_${i}`;
          return {
            id: colId,
            label: colLabel,
            width: 160,
            type: colLabel.toLowerCase().includes('status') ? 'select' : 'text',
            options: colLabel.toLowerCase().includes('status') 
              ? ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed'] 
              : undefined
          };
        });

        // Build rows
        const importedRows: SheetRow[] = dataRows.map((rowArr, rowIdx) => {
          const rowObj: SheetRow = { id: `row-imported-${Date.now()}-${rowIdx}` };
          importedColumns.forEach((col, colIdx) => {
            rowObj[col.id] = rowArr[colIdx] !== undefined ? String(rowArr[colIdx]) : '';
          });
          return rowObj;
        });

        // Make sure at least 25 rows exist
        const finalRows = importedRows.length < 25
          ? [...importedRows, ...generateInitialRows(25 - importedRows.length)]
          : importedRows;

        const newSheetName = file.name.replace(/\.[^/.]+$/, '').substring(0, 31);
        const newSheet: SheetData = {
          id: `sheet-imp-${Date.now()}`,
          name: newSheetName || 'Imported Sheet',
          columns: importedColumns.length > 0 ? importedColumns : [...DEFAULT_COLUMNS],
          rows: finalRows
        };

        const updatedSheets = [...sheets, newSheet];
        saveSheets(updatedSheets);
        setActiveSheetId(newSheet.id);
        setCurrentPage(1);

        toast.success(`Imported ${importedRows.length} rows into new sheet "${newSheet.name}"`);
      } catch (err) {
        console.error('File import error:', err);
        toast.error('Failed to parse Excel file');
      }
    };
    reader.readAsBinaryString(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Select all rows on current page
  const handleSelectAllOnPage = (checked: boolean) => {
    if (checked) {
      const pageIds = paginatedRows.map(r => r.id);
      setSelectedRowIds(prev => Array.from(new Set([...prev, ...pageIds])));
    } else {
      const pageIds = new Set(paginatedRows.map(r => r.id));
      setSelectedRowIds(prev => prev.filter(id => !pageIds.has(id)));
    }
  };

  const isAllPageSelected = paginatedRows.length > 0 && paginatedRows.every(r => selectedRowIds.includes(r.id));
  const isSomePageSelected = paginatedRows.some(r => selectedRowIds.includes(r.id)) && !isAllPageSelected;

  // Status Badge Colors mapping to match 2nd image
  const getStatusBadgeStyle = (statusVal: string) => {
    return getDropdownOptionBadgeStyle(statusVal);
  };

  // Column Letters (A, B, C, D, E, ...)
  const getColumnLetter = (index: number) => {
    let letter = '';
    while (index >= 0) {
      letter = String.fromCharCode((index % 26) + 65) + letter;
      index = Math.floor(index / 26) - 1;
    }
    return letter;
  };

  return (
    <div 
      className={`w-full min-h-full lg:h-full flex flex-col min-w-0 max-w-full space-y-4 pb-8 lg:pb-6 font-sans relative rounded-2xl ${dailyTasksWallpaper ? 'wallpaper-active' : ''}`}
    >
      {/* Hidden File Input for Excel Import */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileUpload} 
        accept=".xlsx,.xls,.csv" 
        className="hidden" 
      />

      {/* TOP CONTROL PANEL / HERO BAR */}
      <div className={`backdrop-blur-xl border rounded-2xl p-4 sm:p-5 shadow-2xl relative overflow-hidden transition-all duration-300 daily-tasks-panel ${dailyTasksWallpaper ? 'bg-[#0b1329]/45 border-cyan-500/30' : 'bg-[#0b1329]/95 border-cyan-500/20'}`}>
        {/* Subtle glowing ambient lights */}
        <div className="absolute -top-24 -left-24 w-60 h-60 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-60 h-60 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          {/* Header Title & Tab Indicator */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 border border-white/20">
              <FileSpreadsheet className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                  Daily Tasks Spreadsheet
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {currentSheet.name}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 font-medium">
                Live interactive data grid &bull; 25 rows per page &bull; Editable headers & cells
              </p>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Wallpaper Selector Button immediately to left of Total Rows */}
            <div className="relative group">
              <input 
                type="file" 
                ref={wallpaperFileInputRef} 
                onChange={handleWallpaperUpload} 
                accept="image/*" 
                className="hidden" 
              />
              <div className={`daily-tasks-metric border border-cyan-500/40 hover:border-cyan-400 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm transition-all ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
                <button
                  type="button"
                  onClick={() => wallpaperFileInputRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-black text-cyan-300 hover:text-white transition-colors cursor-pointer"
                  title="Upload Wallpaper Image for Daily Tasks Section"
                >
                  <ImageIcon className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
                  <span className="uppercase tracking-wider text-[10px]">Wallpaper</span>
                </button>

                {dailyTasksWallpaper && (
                  <button
                    type="button"
                    onClick={handleClearWallpaper}
                    className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer ml-0.5"
                    title="Remove Wallpaper"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className={`daily-tasks-metric border border-slate-700/60 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
              <Layers className="w-4 h-4 text-cyan-400" />
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Rows</div>
                <div className="text-sm font-extrabold text-white">{summaryStats.totalRows}</div>
              </div>
            </div>

            <div className={`daily-tasks-metric border border-orange-500/30 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
              <Clock className="w-4 h-4 text-orange-400" />
              <div>
                <div className="text-[10px] text-orange-300 uppercase font-bold tracking-wider">Waiting Image</div>
                <div className="text-sm font-extrabold text-orange-400">{summaryStats.waitingCount}</div>
              </div>
            </div>

            <div className={`daily-tasks-metric border border-emerald-500/30 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <div>
                <div className="text-[10px] text-emerald-300 uppercase font-bold tracking-wider">Image Received</div>
                <div className="text-sm font-extrabold text-emerald-400">{summaryStats.receivedCount}</div>
              </div>
            </div>

            <div className={`daily-tasks-metric border border-rose-500/30 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
              <XCircle className="w-4 h-4 text-rose-400" />
              <div>
                <div className="text-[10px] text-rose-300 uppercase font-bold tracking-wider">Cancelled</div>
                <div className="text-sm font-extrabold text-rose-400">{summaryStats.cancelCount}</div>
              </div>
            </div>

            {summaryStats.totalQuantity > 0 && (
              <div className={`daily-tasks-metric border border-blue-500/30 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm ${dailyTasksWallpaper ? 'bg-[#131d38]/50 backdrop-blur-md' : 'bg-[#131d38]'}`}>
                <Hash className="w-4 h-4 text-blue-400" />
                <div>
                  <div className="text-[10px] text-blue-300 uppercase font-bold tracking-wider">Total Count</div>
                  <div className="text-sm font-extrabold text-blue-400">{summaryStats.totalQuantity}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* TOOLBAR & SEARCH SECTION */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Box & Status Filter */}
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input 
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search anything in sheet (phone, comments, count, date...)"
                className="w-full bg-[#131d38] text-slate-100 placeholder-slate-500 text-xs sm:text-sm pl-10 pr-9 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-cyan-400 transition-colors shadow-inner"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Status Filter Pill Dropdown */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-[#131d38] text-slate-200 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-cyan-400 cursor-pointer font-medium"
              >
                <option value="All">All Statuses</option>
                <option value="Waiting for Image">Waiting for Image</option>
                <option value="Image Received">Image Received</option>
                <option value="Cancel">Cancel</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Undo / Redo / Fill Down / Fill Right */}
            <div className="flex items-center bg-[#131d38] rounded-xl border border-slate-700 p-0.5 gap-0.5">
              <button 
                onClick={handleUndo}
                title="Undo (Ctrl+Z)"
                className="p-1.5 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button 
                onClick={handleRedo}
                title="Redo (Ctrl+Y)"
                className="p-1.5 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <div className="w-[1px] h-4 bg-slate-700 mx-0.5" />
              <button
                onClick={handleFillDown}
                title="Fill Down (Ctrl+D) - Duplicate text down selected column"
                className="flex items-center gap-1 px-2 py-1 text-slate-300 hover:text-cyan-300 hover:bg-slate-800 rounded-lg transition-colors text-xs font-semibold"
              >
                <ArrowDown className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden xl:inline">Fill Down</span>
                <span className="text-[10px] bg-slate-800 px-1 py-0.5 rounded text-slate-400 font-mono border border-slate-700">Ctrl+D</span>
              </button>
              <button
                onClick={handleFillRight}
                title="Fill Right (Ctrl+R) - Duplicate text right across row"
                className="flex items-center gap-1 px-2 py-1 text-slate-300 hover:text-cyan-300 hover:bg-slate-800 rounded-lg transition-colors text-xs font-semibold"
              >
                <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden xl:inline">Fill Right</span>
                <span className="text-[10px] bg-slate-800 px-1 py-0.5 rounded text-slate-400 font-mono border border-slate-700">Ctrl+R</span>
              </button>
            </div>

            {/* ✨ MANAGE HEADERS & DROPDOWNS BUTTON (Placed directly to the left of Add Row) */}
            <button 
              onClick={() => setIsHeaderManagerOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white text-xs sm:text-sm font-extrabold rounded-xl shadow-lg shadow-indigo-500/25 border border-indigo-400/30 transition-all active:scale-95 group"
              title="Manage Column Headers & Custom Dropdown Options"
            >
              <SlidersHorizontal className="w-4 h-4 text-indigo-200 group-hover:rotate-90 transition-transform duration-300" />
              <span>Manage Headers & Dropdowns</span>
            </button>

            {/* Add Row Button */}
            <button 
              onClick={() => handleAddRow()}
              className="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-cyan-500/20 transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Row</span>
            </button>

            {/* Add Column Popover */}
            <Popover open={isAddColumnOpen} onOpenChange={setIsAddColumnOpen}>
              <PopoverTrigger asChild>
                <button 
                  className="flex items-center gap-1.5 px-3 py-2 bg-[#131d38] hover:bg-[#1a274c] text-cyan-300 border border-cyan-500/30 text-xs sm:text-sm font-bold rounded-xl transition-colors shadow-sm"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Add Column</span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-80 bg-[#0d162d] border border-cyan-500/30 text-slate-100 p-4 rounded-xl shadow-2xl">
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-cyan-300 flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4" /> Add New Column
                  </h3>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Column Header Name</label>
                    <input 
                      type="text" 
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      placeholder="e.g. Courier Tracking No."
                      className="w-full bg-[#172344] border border-slate-700 text-white text-xs sm:text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-cyan-400"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddColumn();
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Column Type</label>
                    <select 
                      value={newColumnType}
                      onChange={(e) => setNewColumnType(e.target.value as any)}
                      className="w-full bg-[#172344] border border-slate-700 text-white text-xs sm:text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-cyan-400"
                    >
                      <option value="text">Text / General</option>
                      <option value="number">Number / Quantity</option>
                      <option value="date">Date</option>
                      <option value="select">Status Dropdown</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button 
                      onClick={() => setIsAddColumnOpen(false)}
                      className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={handleAddColumn}
                      className="px-4 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs rounded-lg transition-colors shadow-sm"
                    >
                      Create Column
                    </button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* Excel Export */}
            <button 
              onClick={handleExportExcel}
              title="Export all sheets to Excel (.xlsx)"
              className="flex items-center gap-1.5 px-3 py-2 bg-[#131d38] hover:bg-[#1a274c] text-emerald-400 border border-emerald-500/30 text-xs sm:text-sm font-bold rounded-xl transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span> Excel
            </button>

            {/* Excel Import */}
            <button 
              onClick={() => fileInputRef.current?.click()}
              title="Import Excel file (.xlsx, .csv)"
              className="flex items-center gap-1.5 px-3 py-2 bg-[#131d38] hover:bg-[#1a274c] text-indigo-300 border border-indigo-500/30 text-xs sm:text-sm font-bold rounded-xl transition-colors shadow-sm"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">Import</span> Excel
            </button>

            {/* Bulk Delete Button if items selected */}
            {selectedRowIds.length > 0 && (
              <button 
                onClick={handleBulkDelete}
                className="flex items-center gap-1.5 px-3 py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs sm:text-sm font-bold rounded-xl transition-all animate-pulse"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete ({selectedRowIds.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SEARCH / FILTER ACTIVE INDICATOR BANNER */}
      {(searchQuery.trim() || statusFilter !== 'All') && (
        <div className="bg-cyan-950/40 border border-cyan-500/30 px-4 py-2 rounded-xl flex items-center justify-between text-xs sm:text-sm text-cyan-300">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-cyan-400" />
            <span>
              Showing <strong>{filteredRows.length}</strong> matching records 
              {searchQuery && <> for query "<strong>{searchQuery}</strong>"</>}
              {statusFilter !== 'All' && <> with status "<strong>{statusFilter}</strong>"</>}
            </span>
          </div>
          <button 
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('All');
            }}
            className="text-xs font-bold text-cyan-400 hover:text-cyan-200 underline"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* EXCEL SPREADSHEET MAIN CONTAINER */}
      <div className={`daily-tasks-table-container min-w-0 max-w-full border rounded-2xl shadow-2xl flex flex-col overflow-hidden relative transition-all ${dailyTasksWallpaper ? 'bg-[#0b1329]/35 backdrop-blur-xl border-white/15' : 'bg-[#0b1329] border-slate-800'}`}>
        {/* SPREADSHEET TABLE GRID (Scrollable) */}
        <div 
          className="overflow-x-auto overflow-y-auto flex-1 custom-scrollbar responsive-table-container min-w-0 max-w-full border-b border-slate-800 min-h-[380px] h-[440px] sm:h-[500px] lg:h-[580px] max-h-[75vh]"
          style={{
            WebkitOverflowScrolling: 'touch',
            touchAction: 'auto',
            overscrollBehavior: 'contain'
          }}
        >
          <table 
            className="w-full border-collapse text-left text-xs sm:text-sm"
            style={{
              minWidth: `${Math.max(760, currentSheet.columns.reduce((sum, col) => sum + (col.width || 140), 110))}px`
            }}
          >
            {/* TABLE HEADER (Cyan Excel Style like 2nd image) */}
            <thead className="sticky top-0 z-20 shadow-md">
              {/* Top Row: Excel Column Letters (A, B, C, D...) */}
              <tr className={`text-slate-400 font-mono text-[10px] uppercase border-b ${dailyTasksWallpaper ? 'bg-slate-950/40 backdrop-blur-md border-white/10 text-cyan-200' : 'bg-[#070e1f] border-slate-800'}`}>
                <th className={`w-12 text-center py-1 border-r ${dailyTasksWallpaper ? 'border-white/10 bg-slate-950/30' : 'border-slate-800/80 bg-[#060b18]'}`}>
                  #
                </th>
                {currentSheet.columns.map((col, idx) => (
                  <th 
                    key={`letter-${col.id}`} 
                    className={`py-1 px-3 border-r text-center tracking-wider ${dailyTasksWallpaper ? 'border-white/10' : 'border-slate-800/80'}`}
                    style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : '120px' }}
                  >
                    {getColumnLetter(idx)}
                  </th>
                ))}
                <th className={`w-14 text-center py-1 ${dailyTasksWallpaper ? 'bg-slate-950/30' : 'bg-[#060b18]'}`}>Actions</th>
              </tr>

              {/* Main Header Row (Vibrant Cyan background as in reference image) */}
              <tr className={`font-black tracking-tight border-b-2 ${dailyTasksWallpaper ? 'bg-gradient-to-r from-cyan-600/80 via-blue-600/80 to-cyan-600/80 backdrop-blur-md text-white border-cyan-400/50 shadow-md' : 'bg-gradient-to-r from-cyan-400 via-cyan-300 to-cyan-400 text-slate-950 border-cyan-600'}`}>
                {/* Checkbox select all */}
                <th className={`w-12 py-3 px-2 text-center border-r ${dailyTasksWallpaper ? 'border-white/15 bg-cyan-600/60' : 'border-cyan-500/60 bg-cyan-400/95'}`}>
                  <div className="flex items-center justify-center">
                    <input 
                      type="checkbox"
                      checked={isAllPageSelected}
                      ref={el => {
                        if (el) el.indeterminate = isSomePageSelected;
                      }}
                      onChange={(e) => handleSelectAllOnPage(e.target.checked)}
                      className="w-4 h-4 rounded text-cyan-600 bg-white border-slate-600 focus:ring-0 cursor-pointer"
                    />
                  </div>
                </th>

                {/* Column Headers with Edit & Menu */}
                {currentSheet.columns.map((col, idx) => {
                  const isEditing = editingHeaderColId === col.id;

                  return (
                    <th 
                      key={col.id}
                      className={`py-2.5 px-3 border-r group relative ${dailyTasksWallpaper ? 'border-white/15 text-white' : 'border-cyan-500/60 text-slate-950 font-bold'}`}
                      style={{ width: col.width ? `${col.width}px` : 'auto' }}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input 
                            ref={headerInputRef}
                            type="text"
                            value={headerEditTitle}
                            onChange={(e) => setHeaderEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitHeaderEdit();
                              if (e.key === 'Escape') setEditingHeaderColId(null);
                            }}
                            onBlur={commitHeaderEdit}
                            className="w-full bg-white text-slate-900 px-2 py-1 rounded text-xs font-bold border border-cyan-700 focus:outline-none"
                          />
                          <button 
                            onClick={commitHeaderEdit}
                            className="p-1 bg-cyan-700 text-white rounded hover:bg-cyan-800"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1.5">
                          <span 
                            onDoubleClick={() => startEditingHeader(col)}
                            title="Double-click to rename header"
                            className="truncate cursor-pointer hover:underline flex-1"
                          >
                            {col.label}
                          </span>

                          {/* Column Header Dropdown Menu */}
                          <Popover>
                            <PopoverTrigger asChild>
                              <button 
                                className="opacity-60 group-hover:opacity-100 hover:bg-cyan-500/40 p-1 rounded transition-opacity"
                                title="Column options"
                              >
                                <MoreHorizontal className="w-3.5 h-3.5 text-slate-900" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-52 bg-[#0d162d] border border-cyan-500/40 text-slate-100 p-1.5 rounded-xl shadow-2xl z-50">
                              <div className="space-y-1 text-xs">
                                <button 
                                  onClick={() => startEditingHeader(col)}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-cyan-400" /> Rename Header
                                </button>

                                {(() => {
                                  const isDateCol = 
                                    col.type === 'date' || 
                                    col.id === 'birthday' || 
                                    col.id === 'date' || 
                                    col.id === 'dispatch' ||
                                    /date|birthday|bday|dob|dispatch|month/i.test(col.id) ||
                                    /date|birthday|bday|dob|dispatch|month/i.test(col.label);

                                  return (
                                    <>
                                      <button 
                                        onClick={() => handleSortColumn(col, 'asc')}
                                        className="w-full flex items-center justify-between px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200 transition-colors"
                                        title={`Sort ${col.label} in ascending order`}
                                      >
                                        <div className="flex items-center gap-2">
                                          <ArrowUp className="w-3.5 h-3.5 text-cyan-400" />
                                          <span>Sort (A to Z)</span>
                                        </div>
                                        {isDateCol && (
                                          <span className="text-[10px] text-cyan-300 bg-cyan-950/80 px-1.5 py-0.5 rounded border border-cyan-500/30 font-medium">
                                            Month Wise
                                          </span>
                                        )}
                                      </button>
                                      <button 
                                        onClick={() => handleSortColumn(col, 'desc')}
                                        className="w-full flex items-center justify-between px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200 transition-colors"
                                        title={`Sort ${col.label} in descending order`}
                                      >
                                        <div className="flex items-center gap-2">
                                          <ArrowDown className="w-3.5 h-3.5 text-cyan-400" />
                                          <span>Sort (Z to A)</span>
                                        </div>
                                        {isDateCol && (
                                          <span className="text-[10px] text-cyan-300 bg-cyan-950/80 px-1.5 py-0.5 rounded border border-cyan-500/30 font-medium">
                                            Reverse
                                          </span>
                                        )}
                                      </button>
                                    </>
                                  );
                                })()}

                                <div className="border-t border-slate-700/60 my-1" />
                                <button 
                                  onClick={() => handleDeleteColumn(col.id)}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-rose-500/20 text-rose-400 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Delete Column
                                </button>
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      )}
                    </th>
                  );
                })}

                {/* Header Action spacer */}
                <th className={`w-14 py-2.5 px-2 text-center font-bold ${dailyTasksWallpaper ? 'bg-cyan-600/60 text-white' : 'bg-cyan-400/95 text-slate-950'}`}>
                  Edit
                </th>
              </tr>
            </thead>

            {/* TABLE BODY (Rows & Cells) */}
            <tbody className={`daily-tasks-table-body divide-y divide-slate-800/60 ${dailyTasksWallpaper ? 'bg-transparent' : 'bg-[#091024]'}`}>
              {paginatedRows.length === 0 ? (
                <tr>
                  <td 
                    colSpan={currentSheet.columns.length + 2} 
                    className="text-center py-12 text-slate-400"
                  >
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <FileSpreadsheet className="w-8 h-8 text-slate-600" />
                      <p className="font-semibold text-sm">No records found matching your filters</p>
                      <button 
                        onClick={() => handleAddRow()}
                        className="mt-2 text-xs text-cyan-400 font-bold hover:underline"
                      >
                        + Add a new row to this sheet
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, rowIdx) => {
                  const globalRowIndex = (currentPage - 1) * PAGE_SIZE + rowIdx + 1;
                  const isRowSelected = selectedRowIds.includes(row.id);

                  return (
                    <tr 
                      key={row.id}
                      className={`group transition-colors ${
                        isRowSelected 
                          ? 'bg-cyan-950/50 border-l-4 border-l-cyan-400' 
                          : rowIdx % 2 === 0 
                            ? (dailyTasksWallpaper ? 'daily-tasks-row-even bg-[#0b132a]/35 hover:bg-[#111c3d]/60 backdrop-blur-xs' : 'bg-[#0b132a] hover:bg-[#111c3d]') 
                            : (dailyTasksWallpaper ? 'daily-tasks-row-odd bg-[#080e21]/20 hover:bg-[#111c3d]/60 backdrop-blur-xs' : 'bg-[#080e21] hover:bg-[#111c3d]')
                      }`}
                    >
                      {/* Row Index & Checkbox */}
                      <td className={`w-12 py-2 px-2 text-center border-r border-slate-800 text-slate-400 font-mono text-xs ${dailyTasksWallpaper ? 'bg-[#060b18]/25' : 'bg-[#060b18]/60'} group-hover:bg-[#080f26]`}>
                        <div className="flex items-center justify-center gap-1">
                          <input 
                            type="checkbox"
                            checked={isRowSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedRowIds(prev => [...prev, row.id]);
                              } else {
                                setSelectedRowIds(prev => prev.filter(id => id !== row.id));
                              }
                            }}
                            className="w-3.5 h-3.5 rounded text-cyan-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer"
                          />
                          <span className="text-[11px] font-bold text-slate-400">{globalRowIndex}</span>
                        </div>
                      </td>

                      {/* Dynamic Columns Data Cells */}
                      {currentSheet.columns.map((col, colIdx) => {
                        const cellValue = row[col.id] !== undefined ? row[col.id] : '';
                        const isCellActive = selectedCell?.rowId === row.id && selectedCell?.colId === col.id;
                        const isCellSelected = isCellInRange(rowIdx, colIdx);
                        const isCellEditing = editingCell?.rowId === row.id && editingCell?.colId === col.id;

                        const isTopEdge = normalizedRange && rowIdx === normalizedRange.minRow && isCellSelected;
                        const isBottomEdge = normalizedRange && rowIdx === normalizedRange.maxRow && isCellSelected;
                        const isLeftEdge = normalizedRange && colIdx === normalizedRange.minCol && isCellSelected;
                        const isRightEdge = normalizedRange && colIdx === normalizedRange.maxCol && isCellSelected;
                        const isBottomRightCorner = normalizedRange && rowIdx === normalizedRange.maxRow && colIdx === normalizedRange.maxCol;

                        const cellBaseClass = `py-2 px-3 border-r border-slate-800/80 text-slate-200 text-xs sm:text-sm font-medium relative focus:outline-none transition-colors cursor-pointer select-none ${
                          isCellActive && !isCellEditing
                            ? 'ring-2 ring-cyan-400 ring-inset bg-cyan-900/40 z-10' 
                            : isCellSelected 
                              ? 'bg-cyan-500/20 text-white' 
                              : 'hover:bg-[#142144]'
                        } ${isTopEdge ? 'border-t-2 !border-t-cyan-400' : ''} ${
                          isBottomEdge ? 'border-b-2 !border-b-cyan-400' : ''
                        } ${isLeftEdge ? 'border-l-2 !border-l-cyan-400' : ''} ${
                          isRightEdge ? 'border-r-2 !border-r-cyan-400' : ''
                        }`;

                        const isDateColumn = col.id === 'date' || col.type === 'date' || col.id === 'birthday' || col.id === 'dispatch' || col.label.toLowerCase().includes('date') || col.label.toLowerCase().includes('birthday') || col.label.toLowerCase().includes('dispatch');

                        // Check if this is a Dropdown / Select Column
                        if (col.id === 'status' || col.type === 'select') {
                          const optionsList = (col.options && col.options.length > 0)
                            ? col.options
                            : ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed'];

                          const isDropdownOpen = openDropdownCell?.rowId === row.id && openDropdownCell?.colId === col.id;

                          return (
                            <td 
                              key={`${row.id}-${col.id}`}
                              data-cell-id={`${row.id}-${col.id}`}
                              tabIndex={0}
                              onMouseDown={(e) => handleCellMouseDown(row.id, col.id, rowIdx, colIdx, e)}
                              onMouseEnter={() => handleCellMouseEnter(row.id, col.id, rowIdx, colIdx)}
                              className={cellBaseClass}
                              style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : '120px' }}
                            >
                              <Popover 
                                open={isDropdownOpen}
                                onOpenChange={(open) => {
                                  if (open) {
                                    setSelectedCell({ rowId: row.id, colId: col.id });
                                    setAnchorCell({ rowId: row.id, colId: col.id });
                                    setSelectedRange({
                                      startRowIdx: rowIdx,
                                      endRowIdx: rowIdx,
                                      startColIdx: colIdx,
                                      endColIdx: colIdx
                                    });
                                    setOpenDropdownCell({ rowId: row.id, colId: col.id });
                                  } else {
                                    setOpenDropdownCell(null);
                                  }
                                }}
                              >
                                <PopoverTrigger asChild>
                                  <div 
                                    className="cursor-pointer flex items-center justify-between w-full min-h-[22px]"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedCell({ rowId: row.id, colId: col.id });
                                      setAnchorCell({ rowId: row.id, colId: col.id });
                                      setSelectedRange({
                                        startRowIdx: rowIdx,
                                        endRowIdx: rowIdx,
                                        startColIdx: colIdx,
                                        endColIdx: colIdx
                                      });
                                      setOpenDropdownCell(prev => (prev?.rowId === row.id && prev?.colId === col.id ? null : { rowId: row.id, colId: col.id }));
                                    }}
                                  >
                                    {cellValue ? (
                                      <span className={`status-badge inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold transition-transform group-hover:scale-[1.02] ${getDropdownOptionBadgeStyle(cellValue)}`}>
                                        {cellValue}
                                      </span>
                                    ) : (
                                      <span className="text-slate-500/80 italic text-xs flex items-center gap-1 hover:text-slate-300">
                                        <Plus className="w-3 h-3" /> Select {col.label.toLowerCase()}
                                      </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition-opacity ml-1 shrink-0" />
                                  </div>
                                </PopoverTrigger>
                                <PopoverContent 
                                  className="w-64 bg-[#0d162d] border-2 border-indigo-500/40 text-slate-100 p-2.5 rounded-xl shadow-2xl z-50 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
                                  align="start"
                                  sideOffset={6}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="space-y-2 text-xs">
                                    <div className="flex items-center justify-between px-1 border-b border-slate-700/60 pb-1.5">
                                      <span className="text-[11px] text-cyan-300 font-bold uppercase tracking-wider flex items-center gap-1">
                                        <Tag className="w-3 h-3 text-cyan-400" /> {col.label}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button 
                                          onClick={() => setIsHeaderManagerOpen(true)}
                                          className="text-[10px] text-indigo-300 hover:text-white flex items-center gap-0.5 hover:underline mr-1"
                                          title="Configure options in Header Manager"
                                        >
                                          <Settings className="w-2.5 h-2.5" /> Setup
                                        </button>
                                        <button 
                                          onClick={() => setOpenDropdownCell(null)}
                                          className="p-0.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                                          title="Close (Esc)"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {/* Options list */}
                                    <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                                      {optionsList.map(statusOpt => (
                                        <button 
                                          key={statusOpt}
                                          onClick={() => handleCellStatusChange(row.id, col.id, statusOpt)}
                                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left font-medium hover:bg-[#1a274d] transition-colors ${
                                            cellValue === statusOpt ? 'bg-cyan-500/20 text-cyan-300 font-bold' : 'text-slate-200'
                                          }`}
                                        >
                                          <span className={`status-badge px-2 py-0.5 rounded-full text-[11px] ${getDropdownOptionBadgeStyle(statusOpt)}`}>
                                            {statusOpt}
                                          </span>
                                          {cellValue === statusOpt && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                                        </button>
                                      ))}
                                    </div>

                                    {/* Quick inline option adder */}
                                    <div className="pt-1.5 border-t border-slate-700/60">
                                      <div className="flex items-center gap-1">
                                        <input 
                                          type="text"
                                          placeholder="+ Add new choice..."
                                          value={quickOptionInputs[col.id] || ''}
                                          onChange={(e) => setQuickOptionInputs(prev => ({ ...prev, [col.id]: e.target.value }))}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleAddOptionToExistingColumn(col.id);
                                            }
                                          }}
                                          className="w-full bg-[#172344] text-white px-2 py-1 rounded text-[11px] border border-slate-700 focus:outline-none focus:border-indigo-400"
                                        />
                                        <button 
                                          onClick={() => handleAddOptionToExistingColumn(col.id)}
                                          className="p-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[10px] font-bold shrink-0 px-2"
                                        >
                                          Add
                                        </button>
                                      </div>
                                    </div>

                                    {/* Bottom controls: Clear & Cancel */}
                                    <div className="border-t border-slate-700/60 pt-1.5 flex items-center justify-between">
                                      <button 
                                        onClick={() => handleCellStatusChange(row.id, col.id, '')}
                                        className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 px-2 py-0.5 rounded flex items-center gap-1 text-[11px]"
                                      >
                                        <Trash2 className="w-3 h-3" /> Clear
                                      </button>
                                      <button 
                                        onClick={() => setOpenDropdownCell(null)}
                                        className="px-2.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-[11px] font-semibold border border-slate-700"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>

                              {/* Excel-style active cell corner marker */}
                              {(isBottomRightCorner || (isCellActive && !normalizedRange)) && !isCellEditing && (
                                <div className="absolute right-0 bottom-0 w-2 h-2 bg-cyan-400 pointer-events-none z-20" />
                              )}
                            </td>
                          );
                        }

                        // Check if this is a Date Column (Smart Recommendation Popover & Quick Apply)
                        if (isDateColumn) {
                          const isDateOpen = datePickerCell?.rowId === row.id && datePickerCell?.colId === col.id;

                          return (
                            <td 
                              key={`${row.id}-${col.id}`}
                              onMouseDown={(e) => handleCellMouseDown(row.id, col.id, rowIdx, colIdx, e)}
                              onMouseEnter={() => handleCellMouseEnter(row.id, col.id, rowIdx, colIdx)}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (target.closest('button') || target.closest('[data-radix-popper-content-wrapper]') || target.closest('[role="dialog"]')) {
                                  return;
                                }
                                const inputEl = e.currentTarget.querySelector('input');
                                inputEl?.focus();
                              }}
                              className={cellBaseClass}
                              style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : '120px' }}
                            >
                              <Popover 
                                open={isDateOpen} 
                                onOpenChange={(open) => {
                                  if (open) {
                                    setSelectedCell({ rowId: row.id, colId: col.id });
                                    setAnchorCell({ rowId: row.id, colId: col.id });
                                    setSelectedRange({
                                      startRowIdx: rowIdx,
                                      endRowIdx: rowIdx,
                                      startColIdx: colIdx,
                                      endColIdx: colIdx
                                    });
                                    setDatePickerCell({ rowId: row.id, colId: col.id });
                                  } else {
                                    setDatePickerCell(null);
                                  }
                                }}
                              >
                                <div 
                                  onClick={(e) => {
                                    const target = e.target as HTMLElement;
                                    if (target.closest('button') || target.closest('[data-radix-popper-content-wrapper]')) {
                                      return;
                                    }
                                    const inputEl = e.currentTarget.querySelector('input');
                                    inputEl?.focus();
                                  }}
                                  className="flex items-center justify-between w-full min-h-[32px] group/date relative cursor-text"
                                >
                                  <input 
                                    data-cell-id={`${row.id}-${col.id}`}
                                    type="text"
                                    value={isCellEditing ? cellEditValue : (cellValue !== undefined && cellValue !== null ? String(cellValue) : '')}
                                    onChange={(e) => {
                                      if (!isCellEditing) {
                                        setEditingCell({ rowId: row.id, colId: col.id });
                                      }
                                      setCellEditValue(e.target.value);
                                    }}
                                    onFocus={() => {
                                      setDatePickerCell(null);
                                      setOpenDropdownCell(null);
                                      setSelectedCell({ rowId: row.id, colId: col.id });
                                      setAnchorCell({ rowId: row.id, colId: col.id });
                                      setSelectedRange({
                                        startRowIdx: rowIdx,
                                        endRowIdx: rowIdx,
                                        startColIdx: colIdx,
                                        endColIdx: colIdx
                                      });
                                      setEditingCell({ rowId: row.id, colId: col.id });
                                      setCellEditValue(cellValue !== undefined && cellValue !== null ? String(cellValue) : '');
                                    }}
                                    onBlur={(e) => {
                                      commitCellEdit(row.id, col.id, e.target.value);
                                    }}
                                    onKeyDown={(e) => handleInlineInputKeyDown(e, row.id, col.id)}
                                    onMouseDown={(e) => {
                                      e.stopPropagation();
                                      setSelectedCell({ rowId: row.id, colId: col.id });
                                      setAnchorCell({ rowId: row.id, colId: col.id });
                                      setSelectedRange({
                                        startRowIdx: rowIdx,
                                        endRowIdx: rowIdx,
                                        startColIdx: colIdx,
                                        endColIdx: colIdx
                                      });
                                      if (!isCellEditing) {
                                        setEditingCell({ rowId: row.id, colId: col.id });
                                        setCellEditValue(cellValue !== undefined && cellValue !== null ? String(cellValue) : '');
                                      }
                                    }}
                                    onClick={(e) => {
                                      e.currentTarget.focus();
                                    }}
                                    onTouchStart={(e) => e.stopPropagation()}
                                    className={`w-full min-h-[32px] h-8 px-2.5 py-1 rounded-xl text-xs sm:text-sm font-semibold transition-colors focus:outline-none select-text touch-manipulation cursor-text ${
                                      isCellEditing 
                                        ? 'bg-[#18264e] text-white border border-cyan-400 shadow-inner' 
                                        : 'bg-transparent text-cyan-200 border border-transparent hover:bg-white/5'
                                    }`}
                                  />
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedCell({ rowId: row.id, colId: col.id });
                                        setAnchorCell({ rowId: row.id, colId: col.id });
                                        setSelectedRange({
                                          startRowIdx: rowIdx,
                                          endRowIdx: rowIdx,
                                          startColIdx: colIdx,
                                          endColIdx: colIdx
                                        });
                                        setDatePickerCell(prev => (prev?.rowId === row.id && prev?.colId === col.id ? null : { rowId: row.id, colId: col.id }));
                                      }}
                                      className="p-1 text-cyan-400/70 hover:text-cyan-300 opacity-60 group-hover/date:opacity-100 transition-opacity ml-1 shrink-0 rounded hover:bg-cyan-500/20"
                                      title="Open Date Recommendation"
                                    >
                                      <CalendarIcon className="w-3.5 h-3.5" />
                                    </button>
                                  </PopoverTrigger>
                                </div>

                                  <PopoverContent 
                                    className="w-80 sm:w-84 bg-[#0b1328] border-2 border-cyan-500/40 text-slate-100 p-3 rounded-2xl shadow-2xl z-50 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
                                    align="start"
                                    sideOffset={6}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="space-y-3">
                                      {/* Popover Header */}
                                      <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                                        <div className="flex items-center gap-1.5 text-cyan-300 font-bold text-xs">
                                          <CalendarIcon className="w-4 h-4 text-cyan-400" />
                                          <span>Date Recommendation</span>
                                        </div>
                                        <button 
                                          onClick={() => setDatePickerCell(null)}
                                          className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors"
                                          title="Decline / Close (Esc)"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      {/* Primary Auto Recommendation Box */}
                                      <div className="bg-gradient-to-br from-cyan-950/80 via-[#0e1f3d] to-blue-950/80 border border-cyan-500/50 rounded-xl p-2.5 shadow-lg relative overflow-hidden group">
                                        <div className="absolute top-0 right-0 bg-cyan-500/20 text-cyan-300 text-[10px] font-extrabold px-2 py-0.5 rounded-bl-lg border-b border-l border-cyan-500/30 flex items-center gap-1">
                                          <Sparkles className="w-3 h-3 text-cyan-400" /> Today
                                        </div>
                                        
                                        <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                                          <span>Automatic Date:</span>
                                          <span className="text-slate-200 font-medium">
                                            {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                                          </span>
                                        </div>
                                        
                                        <div className="text-base font-black text-cyan-300 tracking-wider mb-2.5 font-mono">
                                          {getTodayFormatted(datePreferredFormat)}
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <button
                                            onClick={() => handleApplyDate(row.id, col.id, getTodayFormatted(datePreferredFormat))}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs rounded-lg shadow-md shadow-cyan-500/20 active:scale-95 transition-all"
                                          >
                                            <Check className="w-4 h-4 stroke-[3]" />
                                            <span>Apply Today</span>
                                          </button>

                                          <button
                                            onClick={() => setDatePickerCell(null)}
                                            className="py-1.5 px-2.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs rounded-lg border border-slate-700 transition-colors"
                                            title="Decline suggestion"
                                          >
                                            Decline
                                          </button>
                                        </div>
                                      </div>

                                      {/* Quick Chips: Yesterday, Today, Tomorrow */}
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          onClick={() => handleApplyDate(row.id, col.id, getOffsetDateFormatted(-1, datePreferredFormat))}
                                          className="flex-1 py-1 px-1 bg-[#131e3d] hover:bg-[#1a2a54] text-slate-300 hover:text-cyan-300 border border-slate-700/80 hover:border-cyan-500/40 rounded-lg text-[10px] font-semibold text-center transition-all"
                                        >
                                          <span className="block text-[9px] text-slate-400">Yesterday</span>
                                          <span className="font-mono text-cyan-300 font-bold">{getOffsetDateFormatted(-1, datePreferredFormat)}</span>
                                        </button>

                                        <button
                                          onClick={() => handleApplyDate(row.id, col.id, getTodayFormatted(datePreferredFormat))}
                                          className="flex-1 py-1 px-1 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-300 border border-cyan-500/40 rounded-lg text-[10px] font-semibold text-center transition-all shadow-sm"
                                        >
                                          <span className="block text-[9px] text-cyan-400 font-bold">Today</span>
                                          <span className="font-mono font-black">{getTodayFormatted(datePreferredFormat)}</span>
                                        </button>

                                        <button
                                          onClick={() => handleApplyDate(row.id, col.id, getOffsetDateFormatted(1, datePreferredFormat))}
                                          className="flex-1 py-1 px-1 bg-[#131e3d] hover:bg-[#1a2a54] text-slate-300 hover:text-cyan-300 border border-slate-700/80 hover:border-cyan-500/40 rounded-lg text-[10px] font-semibold text-center transition-all"
                                        >
                                          <span className="block text-[9px] text-slate-400">Tomorrow</span>
                                          <span className="font-mono text-cyan-300 font-bold">{getOffsetDateFormatted(1, datePreferredFormat)}</span>
                                        </button>
                                      </div>

                                      {/* Mini Interactive Calendar Picker */}
                                      <div className="border border-slate-800 rounded-xl overflow-hidden bg-[#070d1e] p-1 flex justify-center">
                                        <CalendarUI
                                          mode="single"
                                          selected={parseCellDateToDate(cellValue)}
                                          onSelect={(selectedDate) => {
                                            if (selectedDate) {
                                              handleApplyDate(row.id, col.id, formatDateToString(selectedDate, datePreferredFormat));
                                            }
                                          }}
                                          className="rounded-lg border-0 p-1 scale-90 origin-center"
                                        />
                                      </div>

                                      {/* Bottom Controls: Format Switcher & Actions */}
                                      <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[11px]">
                                        <div className="flex items-center gap-1">
                                          <span className="text-slate-400 text-[10px]">Format:</span>
                                          <button
                                            onClick={() => setDatePreferredFormat('dot')}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                              datePreferredFormat === 'dot' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
                                            }`}
                                            title="DD.MM.YYYY"
                                          >
                                            .
                                          </button>
                                          <button
                                            onClick={() => setDatePreferredFormat('dash')}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                              datePreferredFormat === 'dash' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
                                            }`}
                                            title="DD-MM-YYYY"
                                          >
                                            -
                                          </button>
                                          <button
                                            onClick={() => setDatePreferredFormat('text')}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                              datePreferredFormat === 'text' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
                                            }`}
                                            title="DD Mon YYYY"
                                          >
                                            Abc
                                          </button>
                                        </div>

                                        <div className="flex items-center gap-1">
                                          {cellValue && (
                                            <button
                                              onClick={() => handleApplyDate(row.id, col.id, '')}
                                              className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-2 py-0.5 rounded flex items-center gap-1"
                                              title="Clear date"
                                            >
                                              <Trash2 className="w-3 h-3" /> Clear
                                            </button>
                                          )}
                                          <button
                                            onClick={() => {
                                              setDatePickerCell(null);
                                              const inputEl = document.querySelector(`input[data-cell-id="${row.id}-${col.id}"]`) as HTMLInputElement | null;
                                              inputEl?.focus();
                                            }}
                                            className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 px-2 py-0.5 rounded flex items-center gap-1"
                                            title="Type custom date manually"
                                          >
                                            <Pencil className="w-3 h-3" /> Type
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </PopoverContent>
                                </Popover>

                                {/* Excel-style active cell corner marker */}
                                {(isBottomRightCorner || (isCellActive && !normalizedRange)) && !isCellEditing && (
                                  <div className="absolute right-0 bottom-0 w-2 h-2 bg-cyan-400 pointer-events-none z-20" />
                                )}
                              </td>
                            );
                          }

                          // Regular Editable Cell
                          return (
                            <td 
                              key={`${row.id}-${col.id}`}
                              onMouseDown={(e) => handleCellMouseDown(row.id, col.id, rowIdx, colIdx, e)}
                              onMouseEnter={() => handleCellMouseEnter(row.id, col.id, rowIdx, colIdx)}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (target.closest('button') || target.closest('[data-radix-popper-content-wrapper]') || target.closest('[role="dialog"]')) {
                                  return;
                                }
                                const inputEl = e.currentTarget.querySelector('input');
                                inputEl?.focus();
                              }}
                              className={cellBaseClass}
                              style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : '120px' }}
                            >
                              <input 
                                data-cell-id={`${row.id}-${col.id}`}
                                type={col.type === 'number' ? 'number' : 'text'}
                                value={isCellEditing ? cellEditValue : (cellValue !== undefined && cellValue !== null ? String(cellValue) : '')}
                                onChange={(e) => {
                                  if (!isCellEditing) {
                                    setEditingCell({ rowId: row.id, colId: col.id });
                                  }
                                  setCellEditValue(e.target.value);
                                }}
                                onFocus={() => {
                                  setDatePickerCell(null);
                                  setOpenDropdownCell(null);
                                  setSelectedCell({ rowId: row.id, colId: col.id });
                                  setAnchorCell({ rowId: row.id, colId: col.id });
                                  setSelectedRange({
                                    startRowIdx: rowIdx,
                                    endRowIdx: rowIdx,
                                    startColIdx: colIdx,
                                    endColIdx: colIdx
                                  });
                                  setEditingCell({ rowId: row.id, colId: col.id });
                                  setCellEditValue(cellValue !== undefined && cellValue !== null ? String(cellValue) : '');
                                }}
                                onBlur={(e) => {
                                  commitCellEdit(row.id, col.id, e.target.value);
                                }}
                                onKeyDown={(e) => handleInlineInputKeyDown(e, row.id, col.id)}
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  setSelectedCell({ rowId: row.id, colId: col.id });
                                  setAnchorCell({ rowId: row.id, colId: col.id });
                                  setSelectedRange({
                                    startRowIdx: rowIdx,
                                    endRowIdx: rowIdx,
                                    startColIdx: colIdx,
                                    endColIdx: colIdx
                                  });
                                  if (!isCellEditing) {
                                    setEditingCell({ rowId: row.id, colId: col.id });
                                    setCellEditValue(cellValue !== undefined && cellValue !== null ? String(cellValue) : '');
                                  }
                                }}
                                onClick={(e) => {
                                  e.currentTarget.focus();
                                }}
                                onTouchStart={(e) => e.stopPropagation()}
                                className={`w-full min-h-[32px] h-8 px-2.5 py-1 rounded-xl text-xs sm:text-sm border border-transparent transition-colors focus:outline-none select-text touch-manipulation cursor-text ${
                                  isCellEditing 
                                    ? 'bg-[#18264e] text-white border-cyan-400 shadow-inner' 
                                    : 'bg-transparent text-slate-200 hover:bg-white/5'
                                } ${col.id === 'count' ? 'font-bold text-cyan-300' : ''}`}
                              />

                              {/* Excel-style active cell corner marker */}
                              {(isBottomRightCorner || (isCellActive && !normalizedRange)) && !isCellEditing && (
                                <div className="absolute right-0 bottom-0 w-2 h-2 bg-cyan-400 pointer-events-none z-20" />
                              )}
                            </td>
                          );
                      })}

                      {/* Row Action Menu */}
                      <td className="w-14 py-1.5 px-2 text-center">
                        <Popover>
                          <PopoverTrigger asChild>
                            <button 
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                              title="Row options"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-44 bg-[#0d162d] border border-cyan-500/40 text-slate-100 p-1 rounded-xl shadow-2xl z-50">
                            <div className="space-y-0.5 text-xs">
                              <button 
                                onClick={() => handleAddRow(globalRowIndex)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200"
                              >
                                <Plus className="w-3.5 h-3.5 text-cyan-400" /> Insert Row Below
                              </button>
                              <button 
                                onClick={() => handleDuplicateRow(row.id)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200"
                              >
                                <Copy className="w-3.5 h-3.5 text-blue-400" /> Duplicate Row
                              </button>
                              <button 
                                onClick={() => handleClearRow(row.id)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-amber-400" /> Clear Row Data
                              </button>
                              <div className="border-t border-slate-700/60 my-1" />
                              <button 
                                onClick={() => handleDeleteRow(row.id)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-rose-500/20 text-rose-400 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete Row
                              </button>
                            </div>
                          </PopoverContent>
                        </Popover>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* BOTTOM PAGINATION BAR (25 details per page requirement) */}
        <div className={`daily-tasks-footer-bar px-4 py-3 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-300 ${dailyTasksWallpaper ? 'bg-[#080f24]/50 backdrop-blur-md border-white/10' : 'bg-[#080f24]'}`}>
          {/* Row Counter info */}
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-medium">
              Showing <strong>{totalRows === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}</strong> to{' '}
              <strong>{Math.min(currentPage * PAGE_SIZE, totalRows)}</strong> of <strong>{totalRows}</strong> details (25 per page)
            </span>
          </div>

          {/* Page Navigation Buttons */}
          <div className="flex items-center gap-1.5">
            {/* First Page */}
            <button 
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg bg-[#131d38] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="First Page"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>

            {/* Previous Page */}
            <button 
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#131d38] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors font-semibold"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            {/* Page number indicators */}
            <div className="flex items-center gap-1 mx-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                .map((pageNum, idx, arr) => {
                  const showEllipsis = idx > 0 && pageNum - arr[idx - 1] > 1;
                  return (
                    <React.Fragment key={pageNum}>
                      {showEllipsis && <span className="text-slate-600 px-1 font-bold">...</span>}
                      <button 
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                          currentPage === pageNum 
                            ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/20' 
                            : 'bg-[#131d38] text-slate-300 hover:bg-slate-800 border border-slate-700'
                        }`}
                      >
                        {pageNum}
                      </button>
                    </React.Fragment>
                  );
                })}
            </div>

            {/* Next Page */}
            <button 
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#131d38] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors font-semibold"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Last Page */}
            <button 
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg bg-[#131d38] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Last Page"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BOTTOM MULTI-SHEET TABS BAR (as in Image 2: Chocolate Price, AUG, SEP, OCT, Wholesale Price...) */}
        <div className={`daily-tasks-tabs-bar px-4 py-2 border-t border-slate-800/90 flex items-center justify-between gap-2 overflow-x-auto custom-scrollbar ${dailyTasksWallpaper ? 'bg-[#050914]/50 backdrop-blur-md border-white/10' : 'bg-[#050914]'}`}>
          <div className="flex items-center gap-1.5">
            {/* Add New Sheet (+) Button */}
            <button 
              onClick={handleAddSheet}
              title="Add New Sheet"
              className="p-2 rounded-lg bg-[#101a35] hover:bg-cyan-500/20 text-cyan-400 border border-slate-800 hover:border-cyan-500/40 transition-all flex items-center justify-center active:scale-95"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Sheet Tabs List */}
            {sheets.map(sheet => {
              const isActive = sheet.id === activeSheetId;
              const isRenaming = editingSheetId === sheet.id;

              return (
                <div 
                  key={sheet.id}
                  className={`group relative flex items-center rounded-xl transition-all ${
                    isActive 
                      ? 'bg-gradient-to-r from-blue-600/30 to-cyan-500/30 border border-cyan-400 text-white font-extrabold shadow-lg shadow-cyan-950/50' 
                      : 'bg-[#0f172e] hover:bg-[#162244] border border-slate-800 text-slate-400 hover:text-slate-200 font-semibold'
                  }`}
                >
                  {isRenaming ? (
                    <div className="flex items-center px-2 py-1 gap-1">
                      <input 
                        type="text"
                        value={sheetRenameValue}
                        onChange={(e) => setSheetRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameSheet(sheet.id);
                          if (e.key === 'Escape') setEditingSheetId(null);
                        }}
                        onBlur={() => handleRenameSheet(sheet.id)}
                        autoFocus
                        className="bg-[#172344] text-white text-xs px-2 py-0.5 rounded border border-cyan-400 focus:outline-none w-28"
                      />
                      <button 
                        onClick={() => handleRenameSheet(sheet.id)}
                        className="p-1 text-cyan-400"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={() => {
                        setActiveSheetId(sheet.id);
                        setCurrentPage(1);
                      }}
                      onDoubleClick={() => {
                        setEditingSheetId(sheet.id);
                        setSheetRenameValue(sheet.name);
                      }}
                      className="px-3.5 py-1.5 text-xs sm:text-sm tracking-wide flex items-center gap-1.5"
                    >
                      <span>{sheet.name}</span>
                      <span className="text-[10px] opacity-60 font-mono">({sheet.rows.length})</span>
                    </button>
                  )}

                  {/* Sheet Tab Menu */}
                  {!isRenaming && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button 
                          className={`pr-2 py-1.5 opacity-0 group-hover:opacity-100 hover:text-cyan-300 transition-opacity ${
                            isActive ? 'opacity-100 text-cyan-300' : 'text-slate-400'
                          }`}
                          title="Sheet settings"
                        >
                          <MoreHorizontal className="w-3 h-3" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-40 bg-[#0d162d] border border-cyan-500/40 text-slate-100 p-1 rounded-xl shadow-2xl z-50">
                        <div className="space-y-0.5 text-xs">
                          <button 
                            onClick={() => {
                              setEditingSheetId(sheet.id);
                              setSheetRenameValue(sheet.name);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200"
                          >
                            <Pencil className="w-3 h-3 text-cyan-400" /> Rename Sheet
                          </button>
                          <button 
                            onClick={() => {
                              const dupSheet: SheetData = {
                                ...sheet,
                                id: `sheet-${Date.now()}`,
                                name: `${sheet.name} (Copy)`,
                                rows: JSON.parse(JSON.stringify(sheet.rows))
                              };
                              const updated = [...sheets, dupSheet];
                              saveSheets(updated);
                              setActiveSheetId(dupSheet.id);
                              toast.success('Sheet duplicated');
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-[#19274e] rounded-lg text-slate-200"
                          >
                            <Copy className="w-3 h-3 text-blue-400" /> Duplicate Sheet
                          </button>
                          <button 
                            onClick={() => handleClearEntireSheet(sheet.id)}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#19274e] rounded-lg text-amber-400"
                          >
                            <RotateCcw className="w-3 h-3 text-amber-400" /> Clear Sheet Data
                          </button>
                          {sheets.length > 1 && (
                            <>
                              <div className="border-t border-slate-700/60 my-1" />
                              <button 
                                onClick={() => handleDeleteSheet(sheet.id)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-rose-500/20 text-rose-400 rounded-lg"
                              >
                                <Trash2 className="w-3 h-3" /> Delete Sheet
                              </button>
                            </>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-[11px] text-slate-500 whitespace-nowrap hidden md:block">
            Double-click any cell or header to edit &bull; Press Enter / Tab to navigate
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 🎛️ COMPREHENSIVE HEADER & DROPDOWN MANAGER DIALOG MODAL */}
      {/* ========================================================================= */}
      <Dialog open={isHeaderManagerOpen} onOpenChange={setIsHeaderManagerOpen}>
        <DialogContent className="max-w-2xl bg-[#091024] border-2 border-indigo-500/40 text-slate-100 p-6 rounded-3xl shadow-2xl backdrop-blur-2xl max-h-[85vh] overflow-y-auto custom-scrollbar">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                <SlidersHorizontal className="w-4 h-4 text-white" />
              </div>
              <span>Header & Dropdown Manager</span>
            </DialogTitle>
            <DialogDescription className="text-slate-400 text-xs">
              Add custom column headers, build dropdown choices with color tags, reorder columns, or configure existing headers.
            </DialogDescription>
          </DialogHeader>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 p-1 bg-[#101a38] rounded-xl border border-slate-700/80 my-2">
            <button
              onClick={() => setHeaderManagerTab('add')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                headerManagerTab === 'add'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Plus className="w-4 h-4" /> Add New Header
            </button>

            <button
              onClick={() => setHeaderManagerTab('manage')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                headerManagerTab === 'manage'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Settings className="w-4 h-4" /> Manage Existing Headers ({currentSheet.columns.length})
            </button>
          </div>

          {/* TAB 1: ADD NEW HEADER */}
          {headerManagerTab === 'add' && (
            <div className="space-y-4 pt-1">
              {/* Header Title */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Header Title <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={newColLabel}
                  onChange={(e) => setNewColLabel(e.target.value)}
                  placeholder="e.g. Courier Partner, Payment Status, Priority..."
                  className="w-full bg-[#131d3b] border border-slate-700 text-white text-sm px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-indigo-400 transition-colors shadow-inner"
                />
              </div>

              {/* Column Type Selector */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Column Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { type: 'select', label: 'Dropdown / Select', icon: Tag, desc: 'Choice list with colored badges' },
                    { type: 'text', label: 'Text / General', icon: ListPlus, desc: 'Free text notes' },
                    { type: 'date', label: 'Date Picker', icon: CalendarIcon, desc: 'Auto-today & calendar' },
                    { type: 'number', label: 'Number / Qty', icon: Hash, desc: 'Numeric values' }
                  ].map(t => (
                    <button
                      key={t.type}
                      type="button"
                      onClick={() => setNewColType(t.type as any)}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 ${
                        newColType === t.type
                          ? 'bg-indigo-950/60 border-indigo-400 text-white shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-400'
                          : 'bg-[#131d3b] border-slate-700/80 text-slate-400 hover:text-slate-200 hover:bg-[#19274e]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <t.icon className={`w-4 h-4 ${newColType === t.type ? 'text-indigo-300' : 'text-slate-400'}`} />
                        <span>{t.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-500">{t.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dropdown Options Builder (If select type) */}
              {newColType === 'select' && (
                <div className="bg-[#101a38] border border-indigo-500/30 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-indigo-400" /> Configure Dropdown Choices
                    </span>
                    <span className="text-[10px] text-slate-400">{newColOptions.length} choices added</span>
                  </div>

                  {/* Quick 1-Click Templates */}
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-1">Quick Templates (1-Click Fill):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {DROPDOWN_PRESETS.map(preset => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setNewColOptions([...preset.options]);
                            if (!newColLabel) setNewColLabel(preset.name);
                            toast.success(`Loaded "${preset.name}" preset choices`);
                          }}
                          className="px-2.5 py-1 bg-[#18264e] hover:bg-indigo-600/30 text-indigo-200 hover:text-white text-[11px] font-semibold rounded-lg border border-indigo-500/30 transition-colors"
                        >
                          ⚡ {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Add Custom Option Input */}
                  <div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newColOptionInput}
                        onChange={(e) => setNewColOptionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddNewColOption();
                          }
                        }}
                        placeholder="Type a new dropdown choice and press Enter..."
                        className="flex-1 bg-[#172344] border border-slate-700 text-white text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddNewColOption()}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-sm"
                      >
                        + Add Choice
                      </button>
                    </div>
                  </div>

                  {/* Options Tag Badges List */}
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1">
                    {newColOptions.map((opt, idx) => (
                      <span
                        key={`${opt}-${idx}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${getDropdownOptionBadgeStyle(opt)}`}
                      >
                        <span>{opt}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveNewColOption(idx)}
                          className="text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Column Width Selector */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Column Width: <span className="text-indigo-300 font-mono">{newColWidth}px</span>
                </label>
                <div className="flex items-center gap-2">
                  {[120, 160, 200, 250].map(w => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setNewColWidth(w)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        newColWidth === w
                          ? 'bg-indigo-600 text-white border-indigo-400'
                          : 'bg-[#131d3b] text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {w === 120 ? 'Compact' : w === 160 ? 'Standard' : w === 200 ? 'Wide' : 'Extra Wide'} ({w}px)
                    </button>
                  ))}
                </div>
              </div>

              {/* Create Button */}
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsHeaderManagerOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateHeader}
                  className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-lg shadow-indigo-500/25 active:scale-95 transition-all"
                >
                  ✨ Create Header & Add to Table
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: MANAGE EXISTING HEADERS */}
          {headerManagerTab === 'manage' && (
            <div className="space-y-3 pt-1">
              <div className="text-xs text-slate-400 mb-2">
                All active columns in this sheet. You can reorder, delete, edit header names, and add/remove dropdown choices for any column:
              </div>

              <div className="space-y-2.5 max-h-[50vh] overflow-y-auto custom-scrollbar pr-1">
                {currentSheet.columns.map((col, idx) => {
                  const isDropdown = col.id === 'status' || col.type === 'select';
                  const options = col.options || (col.id === 'status' ? ['Waiting for Image', 'Image Received', 'Cancel', 'In Progress', 'Completed'] : []);

                  return (
                    <div
                      key={col.id}
                      className="bg-[#101a38] border border-slate-800 hover:border-indigo-500/40 rounded-xl p-3 space-y-2 transition-all shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1">
                          <span className="w-6 h-6 rounded-lg bg-[#18264e] text-indigo-300 font-mono text-xs font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={col.label}
                            onChange={(e) => {
                              const newLabel = e.target.value;
                              const updatedSheets = sheets.map(s => {
                                if (s.id !== currentSheet.id) return s;
                                return {
                                  ...s,
                                  columns: s.columns.map(c => c.id === col.id ? { ...c, label: newLabel } : c)
                                };
                              });
                              saveSheets(updatedSheets, false);
                            }}
                            className="bg-[#172344] text-white text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-700 focus:outline-none focus:border-indigo-400 flex-1 max-w-[200px]"
                          />
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isDropdown 
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                              : col.type === 'date' || col.id === 'date' || col.id === 'birthday' || col.id === 'dispatch'
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                : 'bg-slate-700/50 text-slate-300 border border-slate-700'
                          }`}>
                            {isDropdown ? 'Dropdown' : col.type === 'date' || col.id === 'date' || col.id === 'birthday' || col.id === 'dispatch' ? 'Date' : 'Text'}
                          </span>
                        </div>

                        {/* Actions: Move left, Move right, Delete */}
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleMoveColumn(col.id, 'left')}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 hover:text-white bg-[#172344] disabled:opacity-30 disabled:cursor-not-allowed rounded-lg"
                            title="Move Left"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMoveColumn(col.id, 'right')}
                            disabled={idx === currentSheet.columns.length - 1}
                            className="p-1 text-slate-400 hover:text-white bg-[#172344] disabled:opacity-30 disabled:cursor-not-allowed rounded-lg"
                            title="Move Right"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteColumn(col.id)}
                            className="p-1 text-rose-400 hover:bg-rose-500/20 rounded-lg ml-1"
                            title="Delete Column"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* If Dropdown column: Display and add/remove options */}
                      {isDropdown && (
                        <div className="bg-[#0b1227] p-2.5 rounded-lg border border-indigo-500/20 space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Dropdown choices ({options.length}):</span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {options.map((opt, optIdx) => (
                              <span
                                key={`${opt}-${optIdx}`}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${getDropdownOptionBadgeStyle(opt)}`}
                              >
                                <span>{opt}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOptionFromExistingColumn(col.id, optIdx)}
                                  className="text-slate-400 hover:text-rose-400 ml-0.5"
                                  title="Remove choice"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            ))}
                          </div>

                          {/* Add choice input */}
                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="text"
                              placeholder={`+ Add choice to ${col.label}...`}
                              value={quickOptionInputs[col.id] || ''}
                              onChange={(e) => setQuickOptionInputs(prev => ({ ...prev, [col.id]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddOptionToExistingColumn(col.id);
                                }
                              }}
                              className="flex-1 bg-[#131d3b] text-white text-xs px-2.5 py-1 rounded-lg border border-slate-700 focus:outline-none focus:border-indigo-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOptionToExistingColumn(col.id)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg shadow-sm"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                <button
                  onClick={() => setHeaderManagerTab('add')}
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add another new column
                </button>
                <button
                  onClick={() => setIsHeaderManagerOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
