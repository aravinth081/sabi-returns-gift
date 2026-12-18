export interface InvoiceSettings {
  invoiceTitle: string;
  companyName: string;
  panNumber: string;
  address: string;
  mobile: string;
  email: string;
  copyLabel: string;
  logoUrl: string;
  signaturePrefix: string;
  signatureImageUrl: string;
  signatureLabel: string;
  showTerms: boolean;
  termsTitle: string;
  termsText: string;
}

export const DEFAULT_INVOICE_LOGO = '/sabi-logo-red.png';
export const DEFAULT_INVOICE_SIGNATURE = '/signature.png';
export const INVOICE_SETTINGS_STORAGE_KEY = 'sabi_invoice_settings_v1';

export const DEFAULT_INVOICE_TERMS: string[] = [
  '* Order Confirmation: Orders will be confirmed only after the payment is received.',
  '* Customized products cannot be cancelled, returned, or refunded once production has started.',
  '* Customization Approval: Customers must verify and approve all customization details (name, photo, spelling, design, quantity) before production. Sabi Return Gifts will not be responsible for errors approved by the customer.',
  '* Delivery & Dispatch: Delivery timelines depend on order quantity and customization requirements. Sabi Return Gifts will not be responsible for delays caused by courier or third-party delivery services.',
  '* All India Delivery: Delivery is available across Chennai and all over India. Shipping charges may apply depending on location and order size.',
  '* Damage During Transit: Any issues must be reported within 24 hours of delivery with photo proof.',
  '* Sabi Return Gifts is not responsible for courier delays or transit damages.',
  '* For orders with advance payment, the balance amount must be paid before delivery or dispatch.',
];

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  invoiceTitle: 'INVOICE',
  companyName: 'Sabi return gifts',
  panNumber: 'FTZPS7678B',
  address: '2/35, 57th Street, 10th Sector\nAyyavupuram, west K.K.Nagar\nChennai City South, TAMIL NADU, 600078',
  mobile: '+91 9345260698, 8220638753',
  email: 'sabireturngifts@gmail.com',
  copyLabel: 'ORIGINAL FOR RECIPIENT',
  logoUrl: DEFAULT_INVOICE_LOGO,
  signaturePrefix: 'For Sabi return gifts',
  signatureImageUrl: DEFAULT_INVOICE_SIGNATURE,
  signatureLabel: 'Authorized Signatory',
  showTerms: true,
  termsTitle: 'Terms and Conditions:',
  termsText: DEFAULT_INVOICE_TERMS.join('\n'),
};

const pickStringField = (value: unknown, fallback: string): string => {
  return typeof value === 'string' ? value : fallback;
};

export function sanitizeInvoiceSettings(raw: unknown): InvoiceSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_INVOICE_SETTINGS };
  }

  const obj = raw as Record<string, unknown>;
  const termsTextFromArray = Array.isArray(obj.termsItems)
    ? obj.termsItems.map((item) => String(item ?? '')).join('\n')
    : undefined;

  return {
    invoiceTitle: pickStringField(obj.invoiceTitle, DEFAULT_INVOICE_SETTINGS.invoiceTitle),
    companyName: pickStringField(obj.companyName, DEFAULT_INVOICE_SETTINGS.companyName),
    panNumber: pickStringField(obj.panNumber, DEFAULT_INVOICE_SETTINGS.panNumber),
    address: pickStringField(obj.address, DEFAULT_INVOICE_SETTINGS.address),
    mobile: pickStringField(obj.mobile, DEFAULT_INVOICE_SETTINGS.mobile),
    email: pickStringField(obj.email, DEFAULT_INVOICE_SETTINGS.email),
    copyLabel: pickStringField(obj.copyLabel, DEFAULT_INVOICE_SETTINGS.copyLabel),
    logoUrl: pickStringField(obj.logoUrl, DEFAULT_INVOICE_SETTINGS.logoUrl),
    signaturePrefix: pickStringField(obj.signaturePrefix, DEFAULT_INVOICE_SETTINGS.signaturePrefix),
    signatureImageUrl: pickStringField(obj.signatureImageUrl, DEFAULT_INVOICE_SETTINGS.signatureImageUrl),
    signatureLabel: pickStringField(obj.signatureLabel, DEFAULT_INVOICE_SETTINGS.signatureLabel),
    showTerms: typeof obj.showTerms === 'boolean' ? obj.showTerms : DEFAULT_INVOICE_SETTINGS.showTerms,
    termsTitle: pickStringField(obj.termsTitle, DEFAULT_INVOICE_SETTINGS.termsTitle),
    termsText: pickStringField(
      obj.termsText !== undefined ? obj.termsText : termsTextFromArray,
      DEFAULT_INVOICE_SETTINGS.termsText
    ),
  };
}

export function loadInvoiceSettings(): InvoiceSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_INVOICE_SETTINGS };
  }
  try {
    const saved = window.localStorage.getItem(INVOICE_SETTINGS_STORAGE_KEY);
    if (!saved) return { ...DEFAULT_INVOICE_SETTINGS };
    const parsed: unknown = JSON.parse(saved);
    return sanitizeInvoiceSettings(parsed);
  } catch {
    return { ...DEFAULT_INVOICE_SETTINGS };
  }
}

export function persistInvoiceSettingsLocal(settings: InvoiceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INVOICE_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Failed to persist invoice settings locally:', err);
  }
}

export function parseMultilineLines(text: string): string[] {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function isInvoiceAssetExternalUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/');
}
