import React, { useRef, useMemo, useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import {
  X,
  Download,
  Copy,
  CheckCircle2,
  ClipboardCheck,
  Pencil,
  Check,
  Upload,
  Trash2,
  RotateCcw,
  Eye,
  EyeOff,
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '@/firebase';
import { formatPhoneNumber } from '@/lib/utils';
import { uploadToCloudinary, validateImageFile } from '@/lib/cloudinary';
import {
  DEFAULT_INVOICE_LOGO,
  DEFAULT_INVOICE_SETTINGS,
  DEFAULT_INVOICE_SIGNATURE,
  InvoiceSettings,
  isInvoiceAssetExternalUrl,
  loadInvoiceSettings,
  parseMultilineLines,
  persistInvoiceSettingsLocal,
  sanitizeInvoiceSettings,
} from '@/lib/invoiceSettings';

export interface InvoiceOrderData {
  id?: number | string;
  orderId?: number | string;
  serialNo?: number | string;
  serialNumber?: number | string;
  name?: string;
  phone?: string | number;
  address?: string;
  discount?: number | string;
  calculatedDeliveryFee?: number | string;
  itemSubtotal?: number | string;
  totalOrderPrice?: number | string;
  totalPrice?: number | string;
  count?: number | string;
  advanceAmount?: number | string;
  chocolate?: string;
  dispatchDate?: string;
  deliveryDate?: string;
  paymentStatus?: string;
  [key: string]: unknown;
}

const MAX_INVOICE_IMAGE_BYTES = 350000;

interface InvoiceImageControlsProps {
  uploadTestId: string;
  removeTestId: string;
  resetTestId: string;
  isUploading: boolean;
  hasImage: boolean;
  isCustom: boolean;
  uploadLabel: string;
  removeTitle: string;
  resetTitle: string;
  onUpload: () => void;
  onRemove: () => void;
  onReset: () => void;
}

function InvoiceImageControls({
  uploadTestId,
  removeTestId,
  resetTestId,
  isUploading,
  hasImage,
  isCustom,
  uploadLabel,
  removeTitle,
  resetTitle,
  onUpload,
  onRemove,
  onReset,
}: InvoiceImageControlsProps) {
  return (
    <div
      data-html2canvas-ignore="true"
      className="mt-2 flex flex-wrap justify-end items-center gap-1.5 print:hidden"
    >
      <button
        type="button"
        data-testid={uploadTestId}
        disabled={isUploading}
        onClick={onUpload}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 cursor-pointer transition-colors disabled:opacity-60"
      >
        <Upload size={11} />
        {isUploading ? 'Uploading...' : uploadLabel}
      </button>
      {hasImage && (
        <button
          type="button"
          data-testid={removeTestId}
          onClick={onRemove}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer transition-colors"
          title={removeTitle}
        >
          <Trash2 size={10} /> Remove
        </button>
      )}
      {isCustom && (
        <button
          type="button"
          data-testid={resetTestId}
          onClick={onReset}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200 cursor-pointer transition-colors"
          title={resetTitle}
        >
          <RotateCcw size={10} /> Default
        </button>
      )}
    </div>
  );
}

export default function OrderInvoiceView({
  order,
  onClose,
}: {
  order: InvoiceOrderData | null | undefined;
  onClose: () => void;
}) {
  const invoiceRef = useRef<HTMLDivElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const [isCopied, setIsCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingSignature, setIsUploadingSignature] = useState(false);
  const [settings, setSettings] = useState<InvoiceSettings>(() => loadInvoiceSettings());

  const refreshKey = useMemo(() => Date.now(), []);
  const isEditingRef = useRef(isEditing);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const settingsDocRef = doc(db, 'app_settings', 'invoice_settings');
      unsubscribe = onSnapshot(
        settingsDocRef,
        (docSnap) => {
          if (docSnap.exists() && !isEditingRef.current) {
            const next = sanitizeInvoiceSettings(docSnap.data());
            setSettings(next);
            persistInvoiceSettingsLocal(next);
          }
        },
        (err) => {
          console.warn('Firestore invoice_settings onSnapshot error:', err);
        }
      );
    } catch (err) {
      console.warn('Firestore invoice_settings subscription skipped:', err);
    }

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  if (!order) return null;

  const persistSettings = (next: InvoiceSettings, syncCloud: boolean) => {
    persistInvoiceSettingsLocal(next);
    if (!syncCloud) return;
    try {
      const settingsDocRef = doc(db, 'app_settings', 'invoice_settings');
      setDoc(
        settingsDocRef,
        {
          ...next,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch((err) => {
        console.warn('Failed to sync invoice settings to cloud:', err);
      });
    } catch (err) {
      console.warn('Firestore invoice_settings save skipped:', err);
    }
  };

  const updateSettingsField = <K extends keyof InvoiceSettings>(
    field: K,
    value: InvoiceSettings[K],
    syncCloud = false
  ) => {
    setSettings((prev) => {
      const next: InvoiceSettings = { ...prev, [field]: value };
      if (field === 'companyName' && typeof value === 'string') {
        const expectedPrevPrefix = `For ${prev.companyName}`.trim().toLowerCase();
        if (!prev.signaturePrefix.trim() || prev.signaturePrefix.trim().toLowerCase() === expectedPrevPrefix) {
          next.signaturePrefix = value.trim() ? `For ${value.trim()}` : '';
        }
      }
      persistSettings(next, syncCloud);
      return next;
    });
  };

  const handleToggleEditMode = () => {
    if (isEditing) {
      persistSettings(settings, true);
      setIsEditing(false);
      toast.success('Invoice details saved!');
    } else {
      setIsEditing(true);
    }
  };

  const handleToggleTerms = () => {
    const nextShow = !settings.showTerms;
    updateSettingsField('showTerms', nextShow, true);
    toast.success(nextShow ? 'Terms & Conditions added to invoice' : 'Terms & Conditions removed from invoice');
  };

  const handleResetDefaults = () => {
    const restored: InvoiceSettings = { ...DEFAULT_INVOICE_SETTINGS };
    setSettings(restored);
    persistSettings(restored, true);
    toast.success('Invoice details reset to default');
  };

  const handleImageFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logoUrl' | 'signatureImageUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      toast.error(validation.error || 'Please select a valid image file.');
      return;
    }

    const setBusy = target === 'logoUrl' ? setIsUploadingLogo : setIsUploadingSignature;
    const label = target === 'logoUrl' ? 'logo' : 'signature';
    setBusy(true);
    try {
      const uploadedUrl = await uploadToCloudinary(file, MAX_INVOICE_IMAGE_BYTES);
      if (!uploadedUrl) {
        throw new Error(`Failed to process ${label} image.`);
      }
      updateSettingsField(target, uploadedUrl, true);
      toast.success(`${target === 'logoUrl' ? 'Invoice logo' : 'Signature image'} uploaded!`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to upload ${label} image`;
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  // Pricing Logic matching Dashboard
  const discountAmount = Number(order.discount) || 0;
  const deliveryCharge = Number(order.calculatedDeliveryFee) || 0;
  const itemSubtotal = Number(order.itemSubtotal) || 0;
  const finalTotal = Number(order.totalOrderPrice || order.totalPrice) || 0;
  const totalQty = Number(order.count) || 1;
  const advancePaid = Number(order.advanceAmount) || 0;
  const pendingBalance = finalTotal - advancePaid;

  // Reconstruct prices per item
  const items = String(order.chocolate || 'Gift Item')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const itemCount = items.length;

  // Calculate unit price from item subtotal
  const unitPrice = totalQty > 0 ? itemSubtotal / totalQty : 0;

  const numberToWords = (num: number) => {
    if (num === 0) return 'INR Zero Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const teens = [
      'Ten',
      'Eleven',
      'Twelve',
      'Thirteen',
      'Fourteen',
      'Fifteen',
      'Sixteen',
      'Seventeen',
      'Eighteen',
      'Nineteen',
    ];

    const convertLessThanThousand = (n: number): string => {
      if (n === 0) return '';
      let res = '';
      if (n >= 100) {
        res += ones[Math.floor(n / 100)] + ' Hundred ';
        n %= 100;
      }
      if (n >= 10 && n <= 19) {
        res += teens[n - 10];
      } else {
        if (n >= 20) {
          res += tens[Math.floor(n / 10)] + ' ';
          n %= 10;
        }
        if (n > 0) {
          res += ones[n];
        }
      }
      return res.trim();
    };

    let n = Math.floor(num);
    let res = '';
    if (n >= 10000000) {
      res += convertLessThanThousand(Math.floor(n / 10000000)) + ' Crore ';
      n %= 10000000;
    }
    if (n >= 100000) {
      res += convertLessThanThousand(Math.floor(n / 100000)) + ' Lakh ';
      n %= 100000;
    }
    if (n >= 1000) {
      res += convertLessThanThousand(Math.floor(n / 1000)) + ' Thousand ';
      n %= 1000;
    }
    res += convertLessThanThousand(n);
    return `INR ${res.trim()} Rupees Only.`;
  };

  const captureInvoiceCanvas = async () => {
    if (!invoiceRef.current) return null;
    if (isEditing) {
      persistSettings(settings, true);
    }
    flushSync(() => {
      setIsCapturing(true);
    });
    try {
      return await html2canvas(invoiceRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 800,
        scrollX: 0,
        scrollY: 0,
      });
    } finally {
      setIsCapturing(false);
    }
  };

  const handleDownload = async () => {
    const canvas = await captureInvoiceCanvas();
    if (!canvas) return;
    const imgData = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `Invoice_${order.name || 'Customer'}.png`;
    link.href = imgData;
    link.click();
  };

  const handleCopyAsImage = async () => {
    try {
      const canvas = await captureInvoiceCanvas();
      if (!canvas) return;
      canvas.toBlob(async (blob) => {
        if (blob) {
          let copied = false;
          try {
            if (navigator.clipboard && window.ClipboardItem) {
              const item = new ClipboardItem({ 'image/png': blob });
              await navigator.clipboard.write([item]);
              copied = true;
              setIsCopied(true);
              setTimeout(() => setIsCopied(false), 2000);
            }
          } catch (err) {
            console.warn('Clipboard blocked by browser, executing automatic download:', err);
          }

          if (!copied) {
            try {
              const link = document.createElement('a');
              link.download = `Invoice_${getInvoiceNumber()}.png`;
              link.href = canvas.toDataURL('image/png');
              link.click();
            } catch (dlErr) {
              console.error('Download fallback error:', dlErr);
            }
          }
        }
      }, 'image/png');
    } catch (err) {
      console.error(err);
    }
  };

  const getInvoiceNumber = () => {
    let numVal: number | null = null;

    if (typeof order.serialNo === 'number') numVal = order.serialNo;
    else if (typeof order.id === 'number') numVal = order.id;
    else if (typeof order.orderId === 'number') numVal = order.orderId;

    if (numVal === null) {
      const rawStr = String(order.serialNo || order.serialNumber || order.orderId || order.id || '');
      const digits = rawStr.replace(/\D/g, '');
      if (digits) {
        numVal = parseInt(digits, 10);
      }
    }

    if (numVal !== null && !isNaN(numVal) && numVal > 0) {
      return `SR${String(numVal).padStart(4, '0')}`;
    }

    const rawId = String(order.serialNo || order.serialNumber || order.orderId || order.id || '1').toUpperCase();
    const cleanId = rawId.replace(/^INV-|^SR-?/, '');
    return `SR${cleanId.padStart(4, '0')}`;
  };

  const invoiceNumber = getInvoiceNumber();
  const currentDate =
    order.dispatchDate ||
    order.deliveryDate ||
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

  const upiData = `upi://pay?pa=8220638753@upi&pn=SUBASH%20G&am=${finalTotal.toFixed(2)}&cu=INR`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiData)}`;

  const showEditControls = isEditing && !isCapturing;
  const addressLines = parseMultilineLines(settings.address);
  const termsLines = parseMultilineLines(settings.termsText);

  const resolvedLogoSrc =
    settings.logoUrl === DEFAULT_INVOICE_LOGO ? `${DEFAULT_INVOICE_LOGO}?v=${refreshKey}` : settings.logoUrl;
  const resolvedSignatureSrc =
    settings.signatureImageUrl === DEFAULT_INVOICE_SIGNATURE
      ? `${DEFAULT_INVOICE_SIGNATURE}?v=${refreshKey}`
      : settings.signatureImageUrl;

  const isCustomLogo = settings.logoUrl !== DEFAULT_INVOICE_LOGO;
  const isCustomSignature = settings.signatureImageUrl !== DEFAULT_INVOICE_SIGNATURE;
  const hasModifiedDefaults =
    settings.invoiceTitle !== DEFAULT_INVOICE_SETTINGS.invoiceTitle ||
    settings.companyName !== DEFAULT_INVOICE_SETTINGS.companyName ||
    settings.panNumber !== DEFAULT_INVOICE_SETTINGS.panNumber ||
    settings.address !== DEFAULT_INVOICE_SETTINGS.address ||
    settings.mobile !== DEFAULT_INVOICE_SETTINGS.mobile ||
    settings.email !== DEFAULT_INVOICE_SETTINGS.email ||
    settings.copyLabel !== DEFAULT_INVOICE_SETTINGS.copyLabel ||
    isCustomLogo ||
    settings.signaturePrefix !== DEFAULT_INVOICE_SETTINGS.signaturePrefix ||
    isCustomSignature ||
    settings.signatureLabel !== DEFAULT_INVOICE_SETTINGS.signatureLabel ||
    settings.showTerms !== DEFAULT_INVOICE_SETTINGS.showTerms ||
    settings.termsTitle !== DEFAULT_INVOICE_SETTINGS.termsTitle ||
    settings.termsText !== DEFAULT_INVOICE_SETTINGS.termsText;

  return (
    <div className="bg-white rounded-xl shadow-2xl overflow-hidden w-full max-w-[850px] mx-auto border border-gray-300 font-sans text-black">
      {/* Hidden File Inputs */}
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        data-testid="logo-upload-input"
        className="hidden"
        onChange={(e) => handleImageFileSelect(e, 'logoUrl')}
      />
      <input
        ref={signatureInputRef}
        type="file"
        accept="image/*"
        data-testid="signature-upload-input"
        className="hidden"
        onChange={(e) => handleImageFileSelect(e, 'signatureImageUrl')}
      />

      {/* Top Action Bar */}
      <div
        data-html2canvas-ignore="true"
        className="bg-gray-50 p-3 sm:p-4 border-b border-gray-200 flex flex-wrap justify-between items-center gap-2.5 print:hidden"
      >
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-2 bg-[#1a365d] text-white px-4 py-2 rounded-lg font-bold hover:bg-[#2c5282] transition-all text-xs sm:text-sm cursor-pointer shadow-sm"
          >
            <Download size={16} /> Download Invoice
          </button>
          <button
            type="button"
            onClick={handleCopyAsImage}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm cursor-pointer shadow-sm ${
              isCopied ? 'bg-green-600 text-white' : 'bg-gray-800 text-white hover:bg-black'
            }`}
          >
            {isCopied ? <ClipboardCheck size={16} /> : <Copy size={16} />}
            {isCopied ? 'Copied!' : 'Copy Image'}
          </button>
          <button
            type="button"
            data-testid="toggle-edit-invoice-btn"
            onClick={handleToggleEditMode}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm cursor-pointer border shadow-sm ${
              isEditing
                ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
            }`}
          >
            {isEditing ? <Check size={15} /> : <Pencil size={15} />}
            {isEditing ? 'Save & Done' : 'Edit Header & Sign'}
          </button>
          <button
            type="button"
            data-testid="toggle-terms-btn"
            onClick={handleToggleTerms}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm cursor-pointer border shadow-sm ${
              settings.showTerms
                ? 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100'
                : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
            }`}
            title={settings.showTerms ? 'Hide Terms and Conditions' : 'Show Terms and Conditions'}
          >
            {settings.showTerms ? <Eye size={15} /> : <EyeOff size={15} />}
            {settings.showTerms ? 'Terms: On' : 'Terms: Removed'}
          </button>
          {(isEditing || hasModifiedDefaults) && (
            <button
              type="button"
              data-testid="reset-invoice-defaults-btn"
              onClick={handleResetDefaults}
              className="flex items-center gap-1 px-3 py-2 rounded-lg font-bold transition-all text-xs cursor-pointer border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 shadow-sm"
              title="Reset header, logo, signature, and terms to default"
            >
              <RotateCcw size={14} /> Reset Default
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 hover:bg-gray-200 rounded-full transition-all text-gray-700 cursor-pointer"
          title="Close"
        >
          <X size={22} />
        </button>
      </div>

      {/* Invoice Main Content Wrapped for Mobile Responsiveness */}
      <div className="w-full overflow-x-auto custom-scrollbar responsive-table-container flex justify-start md:justify-center p-2 sm:p-4 bg-gray-100/50 print:p-0 print:bg-white print:overflow-visible min-w-0 max-w-full">
        <div
          ref={invoiceRef}
          className="pl-10 pt-10 pb-10 pr-4 bg-white text-black select-text text-[13px] leading-tight font-sans w-[800px] min-w-[800px] shadow-sm print:shadow-none"
        >
          {/* Header Section (Image 1) */}
          <div className="flex justify-between items-start mb-6 gap-4">
            <div className="flex-1 min-w-0">
              {showEditControls ? (
                <div className="space-y-2 p-3 rounded-xl bg-amber-50/60 border border-amber-300 max-w-[490px]">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label="Invoice Title"
                      data-testid="invoice-title-input"
                      value={settings.invoiceTitle}
                      onChange={(e) => updateSettingsField('invoiceTitle', e.target.value)}
                      placeholder="INVOICE"
                      className="text-[#3182ce] font-bold tracking-widest uppercase text-base bg-white border border-blue-200 rounded-md px-2 py-1 w-48 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                      Editing Header
                    </span>
                  </div>
                  <input
                    type="text"
                    aria-label="Business Name"
                    data-testid="company-name-input"
                    value={settings.companyName}
                    onChange={(e) => updateSettingsField('companyName', e.target.value)}
                    placeholder="Business Name"
                    className="w-full text-xl font-black text-black bg-white border border-gray-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-gray-700 shrink-0">PAN:</span>
                    <input
                      type="text"
                      aria-label="PAN Number"
                      data-testid="pan-number-input"
                      value={settings.panNumber}
                      onChange={(e) => updateSettingsField('panNumber', e.target.value)}
                      placeholder="PAN Number (leave blank to hide)"
                      className="w-full text-xs font-extrabold uppercase text-black bg-white border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-600 mb-0.5">
                      Address Lines
                    </label>
                    <textarea
                      aria-label="Business Address"
                      data-testid="company-address-input"
                      rows={3}
                      value={settings.address}
                      onChange={(e) => updateSettingsField('address', e.target.value)}
                      placeholder="Enter address lines..."
                      className="w-full text-xs font-bold text-black bg-white border border-gray-300 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-y"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-gray-600 mb-0.5">
                        Mobile
                      </label>
                      <input
                        type="text"
                        aria-label="Business Mobile"
                        data-testid="company-mobile-input"
                        value={settings.mobile}
                        onChange={(e) => updateSettingsField('mobile', e.target.value)}
                        placeholder="+91 ..."
                        className="w-full text-xs font-bold text-black bg-white border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-gray-600 mb-0.5">
                        Email
                      </label>
                      <input
                        type="text"
                        aria-label="Business Email"
                        data-testid="company-email-input"
                        value={settings.email}
                        onChange={(e) => updateSettingsField('email', e.target.value)}
                        placeholder="email@example.com"
                        className="w-full text-xs font-bold text-black bg-white border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="group relative pr-6">
                  <div className="flex items-center gap-2 mb-4">
                    <h2 className="text-[#3182ce] font-bold tracking-widest uppercase text-lg">
                      {settings.invoiceTitle || 'INVOICE'}
                    </h2>
                    <button
                      type="button"
                      data-html2canvas-ignore="true"
                      data-testid="inline-edit-header-btn"
                      onClick={() => setIsEditing(true)}
                      className="print:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer transition-colors"
                      title="Manually edit invoice header details"
                    >
                      <Pencil size={10} /> Edit
                    </button>
                  </div>
                  <h1 className="text-2xl font-black text-black mb-1">{settings.companyName}</h1>
                  <div className="text-[13px] font-bold space-y-0.5">
                    {settings.panNumber.trim() !== '' && (
                      <p>
                        PAN <span className="font-extrabold uppercase">{settings.panNumber}</span>
                      </p>
                    )}
                    {addressLines.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                    {(settings.mobile.trim() !== '' || settings.email.trim() !== '') && (
                      <p>
                        {settings.mobile.trim() !== '' && (
                          <>
                            Mobile <span className="font-extrabold">{settings.mobile}</span>
                          </>
                        )}
                        {settings.email.trim() !== '' && (
                          <span className={settings.mobile.trim() !== '' ? 'ml-2' : ''}>
                            Email {settings.email}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col items-end ml-auto shrink-0">
              {showEditControls ? (
                <input
                  type="text"
                  aria-label="Recipient Copy Label"
                  data-testid="copy-label-input"
                  value={settings.copyLabel}
                  onChange={(e) => updateSettingsField('copyLabel', e.target.value)}
                  placeholder="ORIGINAL FOR RECIPIENT"
                  className="text-gray-700 font-bold uppercase text-[10px] tracking-widest mb-2 text-right bg-white border border-gray-300 rounded px-2 py-1 w-44 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              ) : (
                settings.copyLabel.trim() !== '' && (
                  <p className="text-gray-500 font-bold uppercase text-[10px] tracking-widest mb-3 text-right">
                    {settings.copyLabel}
                  </p>
                )
              )}

              {resolvedLogoSrc ? (
                <div
                  data-testid="invoice-logo-container"
                  onClick={() => {
                    if (!isCapturing && !isUploadingLogo) {
                      logoInputRef.current?.click();
                    }
                  }}
                  title={!isCapturing ? 'Click to upload or change logo' : undefined}
                  className={`w-[160px] h-[160px] bg-white overflow-hidden flex items-center justify-center border shadow-sm relative ${
                    isCustomLogo ? 'rounded-xl p-1.5' : 'rounded-full p-1'
                  } ${
                    !isCapturing
                      ? 'border-gray-200 cursor-pointer hover:border-blue-300 transition-colors'
                      : 'border-gray-100'
                  }`}
                >
                  <img
                    src={resolvedLogoSrc}
                    alt="Logo"
                    data-testid="invoice-logo-img"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                    }}
                    className={isCustomLogo ? 'block rounded-lg' : 'block rounded-full'}
                    crossOrigin={isInvoiceAssetExternalUrl(resolvedLogoSrc) ? 'anonymous' : undefined}
                  />
                </div>
              ) : (
                !isCapturing && (
                  <div
                    data-testid="invoice-logo-empty"
                    onClick={() => {
                      if (!isUploadingLogo) {
                        logoInputRef.current?.click();
                      }
                    }}
                    title="Click to upload logo"
                    className="w-[160px] h-[120px] bg-white rounded-xl border border-dashed border-gray-300 hover:border-blue-300 flex items-center justify-center text-[11px] font-bold text-gray-400 cursor-pointer print:hidden transition-colors"
                  >
                    No logo image
                  </div>
                )
              )}

              {!isCapturing && (
                <InvoiceImageControls
                  uploadTestId="upload-logo-btn"
                  removeTestId="remove-logo-btn"
                  resetTestId="reset-logo-btn"
                  isUploading={isUploadingLogo}
                  hasImage={settings.logoUrl !== ''}
                  isCustom={isCustomLogo}
                  uploadLabel={settings.logoUrl ? 'Change Logo' : 'Upload Logo'}
                  removeTitle="Remove logo image"
                  resetTitle="Restore default logo"
                  onUpload={() => logoInputRef.current?.click()}
                  onRemove={() => updateSettingsField('logoUrl', '', true)}
                  onReset={() => updateSettingsField('logoUrl', DEFAULT_INVOICE_LOGO, true)}
                />
              )}
            </div>
          </div>

          {/* Meta Row */}
          <div className="flex justify-between items-center mb-8 border-y border-gray-100 py-3 font-bold text-[13px]">
            <div>
              Invoice No: <span className="font-black">{invoiceNumber}</span>
            </div>
            <div>
              Invoice Date: <span className="font-black">{currentDate}</span>
            </div>
            <div>
              Due Date: <span className="font-black">{currentDate}</span>
            </div>
          </div>

          {/* Customer Details */}
          <div className="mb-6">
            <p className="font-bold text-gray-500 mb-1">Customer Details:</p>
            <p className="font-black text-lg leading-snug mb-1 break-words max-w-[600px]">{order.name}</p>
            <p className="font-bold">Ph: {formatPhoneNumber(order.phone)}</p>
            {order.address && String(order.address).trim() !== '' && (
              <p className="font-semibold text-gray-800 break-words max-w-[600px] mt-0.5">
                Address: <span className="font-normal">{order.address}</span>
              </p>
            )}
          </div>

          {/* Items Table */}
          <table className="w-full border-collapse mb-1">
            <thead>
              <tr className="border-y-2 border-[#3182ce] text-left text-[11px] uppercase tracking-wider">
                <th className="py-2 px-1 font-black w-8">#</th>
                <th className="py-2 px-1 font-black">Item</th>
                <th className="py-2 px-1 font-black text-right w-48">Rate / Item</th>
                <th className="py-2 px-1 font-black text-center w-24">Qty</th>
                <th className="py-2 px-1 font-black text-right w-36">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => {
                const itemRate = unitPrice;
                const itemQty = index === 0 ? totalQty : 0;
                const itemAmount = itemRate * itemQty;

                if (index > 0 && !String(order.chocolate || '').includes(',')) return null;

                return (
                  <tr
                    key={index}
                    className={index === items.length - 1 ? 'border-b-2 border-black' : 'border-b border-gray-100'}
                  >
                    <td className="py-5 px-1 align-top font-bold">{index + 1}</td>
                    <td className="py-5 px-1 align-top">
                      <p className="font-black text-[14px]">{item}</p>
                    </td>
                    <td className="py-5 px-1 align-top text-right">
                      <p className="font-black text-[14px]">
                        {itemRate.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </p>
                    </td>
                    <td className="py-5 px-1 align-top text-center font-black text-[14px]">
                      {index === 0 ? totalQty : '-'}
                    </td>
                    <td className="py-5 px-1 align-top text-right font-black text-[14px]">
                      {itemAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Summary Area */}
          <div className="flex justify-between items-start mb-6 pt-2">
            <div className="text-gray-500 font-bold text-[12px]">
              Total Items / Qty : {itemCount} / {totalQty}
            </div>
            <div className="w-[55%] text-right">
              <div className="flex justify-between py-1 font-black text-[13px]">
                <span>Item Subtotal</span>
                <span>₹{itemSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              {deliveryCharge > 0 && (
                <div className="flex justify-between py-1 font-black text-[13px] text-gray-700">
                  <span>Delivery Charge</span>
                  <span>₹{deliveryCharge.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between py-1 font-black text-[13px] text-red-600">
                  <span>Discount</span>
                  <span>-₹{discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-t-2 border-black items-center mt-1">
                <span className="font-black text-[20px]">Total</span>
                <span className="font-black text-[24px]">
                  ₹{finalTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
              {advancePaid > 0 && (
                <div className="flex justify-between py-1 font-black text-[14px] text-green-700">
                  <span>Advance Paid</span>
                  <span>₹{advancePaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              {pendingBalance > 0 && (
                <div className="flex justify-between py-1 font-black text-[14px] text-red-600 border-t border-gray-200 mt-1">
                  <span>Pending Balance</span>
                  <span>₹{pendingBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              <div className="text-[11px] mt-2 text-gray-800 font-bold border-t border-gray-200 pt-2 tracking-tight">
                Total amount (in words): {numberToWords(finalTotal)}
              </div>
              <div
                className={`flex justify-end items-center gap-1.5 font-black text-[13px] mt-2 uppercase ${
                  order.paymentStatus === 'Full Paid' ? 'text-[#38a169]' : 'text-orange-600'
                }`}
              >
                <CheckCircle2 size={16} className="fill-current text-white" />
                {order.paymentStatus || 'Payment Pending'}
              </div>
            </div>
          </div>

          {/* UPI, Bank Details & Signature Row (Image 2) */}
          <div
            className={`grid grid-cols-[1fr_1.2fr_1fr] gap-8 border-t border-gray-300 pt-8 ${
              settings.showTerms ? 'mb-10' : 'mb-2'
            }`}
          >
            <div>
              <p className="font-black mb-3 uppercase text-[12px]">Pay using UPI:</p>
              <div className="w-32 h-32 bg-white border border-gray-100 p-1">
                <img src={qrCodeUrl} alt="QR" className="w-full h-full object-contain" crossOrigin="anonymous" />
              </div>
            </div>

            <div>
              <p className="font-black mb-3 uppercase text-[12px]">Bank Details:</p>
              <div className="grid grid-cols-[100px_1fr] gap-y-1 font-bold text-[11px] leading-tight">
                <span className="text-gray-500">Bank:</span>
                <span className="font-black uppercase">HDFC Bank</span>
                <span className="text-gray-500">Account Holder:</span>
                <span className="font-black uppercase">Sabi return gifts</span>
                <span className="text-gray-500">Account #:</span>
                <span className="font-black">50100712876632</span>
                <span className="text-gray-500">IFSC Code:</span>
                <span className="font-black uppercase">HDFC0000500</span>
                <span className="text-gray-500">Branch:</span>
                <span className="font-black uppercase">KOTTIVAKKAM</span>
                <span className="text-gray-500"></span>
                <span className="font-black text-[10px]">Subash G</span>
              </div>
            </div>

            {/* Signature Section */}
            <div className="text-right flex flex-col items-end">
              {showEditControls ? (
                <input
                  type="text"
                  aria-label="Signatory Prefix"
                  data-testid="signature-prefix-input"
                  value={settings.signaturePrefix}
                  onChange={(e) => updateSettingsField('signaturePrefix', e.target.value)}
                  placeholder="For Sabi return gifts"
                  className="mb-2 text-sm text-gray-700 font-bold italic text-right bg-white border border-gray-300 rounded px-2 py-1 w-64 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              ) : (
                settings.signaturePrefix.trim() !== '' && (
                  <p className="mb-4 text-sm text-gray-500 font-bold italic">{settings.signaturePrefix}</p>
                )
              )}

              {settings.signatureImageUrl ? (
                <img
                  src={resolvedSignatureSrc}
                  alt="Sign"
                  data-testid="invoice-signature-img"
                  className={`mb-1 w-64 h-32 object-contain ${
                    isCustomSignature ? '' : 'grayscale contrast-150'
                  }`}
                  crossOrigin={isInvoiceAssetExternalUrl(resolvedSignatureSrc) ? 'anonymous' : undefined}
                />
              ) : (
                <div
                  data-testid="invoice-signature-empty"
                  className={`mb-1 w-64 h-24 flex items-center justify-center ${
                    showEditControls ? 'border border-dashed border-gray-300 rounded-lg text-[11px] text-gray-400' : ''
                  }`}
                >
                  {showEditControls ? 'No signature image' : null}
                </div>
              )}

              {showEditControls ? (
                <input
                  type="text"
                  aria-label="Signatory Label"
                  data-testid="signature-label-input"
                  value={settings.signatureLabel}
                  onChange={(e) => updateSettingsField('signatureLabel', e.target.value)}
                  placeholder="Authorized Signatory"
                  className="text-[12px] text-black font-black pt-1 border-t-2 border-gray-300 w-64 text-center uppercase tracking-tighter bg-white border-x border-b rounded-b px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              ) : (
                settings.signatureLabel.trim() !== '' && (
                  <p className="text-[12px] text-black font-black pt-1 border-t-2 border-gray-200 w-64 text-center uppercase tracking-tighter">
                    {settings.signatureLabel}
                  </p>
                )
              )}

              {/* Direct Signature Upload & Controls right in the Signature block */}
              {!isCapturing && (
                <InvoiceImageControls
                  uploadTestId="upload-signature-btn"
                  removeTestId="remove-signature-btn"
                  resetTestId="reset-signature-btn"
                  isUploading={isUploadingSignature}
                  hasImage={settings.signatureImageUrl !== ''}
                  isCustom={isCustomSignature}
                  uploadLabel="Upload Signature"
                  removeTitle="Remove signature image"
                  resetTitle="Restore default signature"
                  onUpload={() => signatureInputRef.current?.click()}
                  onRemove={() => updateSettingsField('signatureImageUrl', '', true)}
                  onReset={() => updateSettingsField('signatureImageUrl', DEFAULT_INVOICE_SIGNATURE, true)}
                />
              )}
            </div>
          </div>

          {/* Terms and Conditions Section (Image 3) */}
          {settings.showTerms ? (
            <div
              data-testid="invoice-terms-section"
              className="text-[10px] leading-relaxed text-gray-600 border-t border-gray-100 pt-6 font-bold"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                {showEditControls ? (
                  <input
                    type="text"
                    aria-label="Terms Title"
                    data-testid="terms-title-input"
                    value={settings.termsTitle}
                    onChange={(e) => updateSettingsField('termsTitle', e.target.value)}
                    placeholder="Terms and Conditions:"
                    className="font-black text-[11px] text-black uppercase underline bg-white border border-gray-300 rounded px-2 py-1 w-64 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                ) : (
                  settings.termsTitle.trim() !== '' && (
                    <p className="font-black text-[11px] text-black uppercase underline">{settings.termsTitle}</p>
                  )
                )}

                {!isCapturing && (
                  <button
                    type="button"
                    data-html2canvas-ignore="true"
                    data-testid="inline-remove-terms-btn"
                    onClick={handleToggleTerms}
                    className="print:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer transition-colors ml-auto"
                    title="Remove Terms and Conditions from invoice"
                  >
                    <Trash2 size={10} /> Remove Terms
                  </button>
                )}
              </div>

              {showEditControls ? (
                <textarea
                  aria-label="Terms and Conditions Lines"
                  data-testid="terms-lines-input"
                  rows={6}
                  value={settings.termsText}
                  onChange={(e) => updateSettingsField('termsText', e.target.value)}
                  placeholder="Enter one condition per line..."
                  className="w-full text-[11px] leading-relaxed text-gray-700 font-bold bg-white border border-gray-300 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-y"
                />
              ) : (
                <ul className="list-none space-y-1">
                  {termsLines.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            showEditControls && (
              <div
                data-html2canvas-ignore="true"
                data-testid="terms-hidden-placeholder"
                className="border-t border-dashed border-gray-300 pt-4 flex items-center justify-between text-xs font-bold text-gray-500 print:hidden"
              >
                <span>Terms and Conditions are currently removed from this invoice.</span>
                <button
                  type="button"
                  data-testid="inline-restore-terms-btn"
                  onClick={handleToggleTerms}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                >
                  <Eye size={12} /> Show Terms
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
