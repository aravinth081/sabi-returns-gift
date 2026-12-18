import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OrderInvoiceView, { InvoiceOrderData } from '../components/OrderInvoiceView';
import {
  DEFAULT_INVOICE_LOGO,
  DEFAULT_INVOICE_SETTINGS,
  DEFAULT_INVOICE_SIGNATURE,
  INVOICE_SETTINGS_STORAGE_KEY,
  sanitizeInvoiceSettings,
} from '../lib/invoiceSettings';

const { mockSetDoc, mockOnSnapshot, mockHtml2Canvas, mockUploadToCloudinary } = vi.hoisted(() => ({
  mockSetDoc: vi.fn(() => Promise.resolve()),
  mockOnSnapshot: vi.fn(() => vi.fn()),
  mockHtml2Canvas: vi.fn(() =>
    Promise.resolve({
      toDataURL: () => 'data:image/png;base64,fakeinvoicepng',
      toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
    })
  ),
  mockUploadToCloudinary: vi.fn(),
}));

vi.mock('@/firebase', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ path: `${col}/${id}` })),
  onSnapshot: mockOnSnapshot,
  setDoc: mockSetDoc,
}));

vi.mock('html2canvas', () => ({
  default: mockHtml2Canvas,
}));

vi.mock('@/lib/cloudinary', async () => {
  const actual = await vi.importActual<typeof import('../lib/cloudinary')>('../lib/cloudinary');
  return {
    ...actual,
    uploadToCloudinary: mockUploadToCloudinary,
  };
});

const sampleOrder: InvoiceOrderData = {
  id: 735,
  serialNo: 735,
  name: 'Dhanu',
  phone: '6369661955',
  address: 'Salem 636201',
  chocolate: '240rs Dairymilk',
  count: 1,
  itemSubtotal: 240,
  calculatedDeliveryFee: 0,
  discount: 0,
  totalOrderPrice: 240,
  advanceAmount: 0,
  paymentStatus: 'Full Paid',
  dispatchDate: '15 Dec',
};

describe('invoiceSettings helper', () => {
  it('sanitizes partial or malformed stored settings while preserving intentional blank strings', () => {
    const sanitized = sanitizeInvoiceSettings({
      companyName: 'Thaaru Gifts',
      panNumber: '',
      showTerms: false,
    });
    expect(sanitized.companyName).toBe('Thaaru Gifts');
    expect(sanitized.panNumber).toBe('');
    expect(sanitized.showTerms).toBe(false);
    expect(sanitized.email).toBe(DEFAULT_INVOICE_SETTINGS.email);

    expect(sanitizeInvoiceSettings(null)).toEqual(DEFAULT_INVOICE_SETTINGS);
  });
});

describe('OrderInvoiceView manual editing, image uploads, and Terms toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    mockUploadToCloudinary.mockImplementation(
      async (file: File) => `data:${file.type || 'image/png'};base64,UPLOADED_${file.name}`
    );
  });

  it('renders default header, signature, and terms when no custom settings exist', () => {
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    expect(screen.getByText('INVOICE')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Sabi return gifts' })).toBeInTheDocument();
    expect(screen.getByText('FTZPS7678B')).toBeInTheDocument();
    expect(screen.getByText(/sabireturngifts@gmail\.com/i)).toBeInTheDocument();
    expect(screen.getByText('ORIGINAL FOR RECIPIENT')).toBeInTheDocument();
    expect(screen.getByText('For Sabi return gifts')).toBeInTheDocument();
    expect(screen.getByText('Authorized Signatory')).toBeInTheDocument();

    const sigImg = screen.getByTestId('invoice-signature-img') as HTMLImageElement;
    expect(sigImg.src).toContain(DEFAULT_INVOICE_SIGNATURE);

    const logoImg = screen.getByAltText('Logo') as HTMLImageElement;
    expect(logoImg.src).toContain(DEFAULT_INVOICE_LOGO);

    expect(screen.getByTestId('invoice-terms-section')).toBeInTheDocument();
  });

  it('allows manually editing header, logo, and signatory fields and persists edits across remounts', async () => {
    const { unmount } = render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('inline-edit-header-btn'));

    fireEvent.change(screen.getByTestId('invoice-title-input'), { target: { value: 'TAX INVOICE' } });
    fireEvent.change(screen.getByTestId('company-name-input'), { target: { value: 'Thaaru Return Gifts' } });
    fireEvent.change(screen.getByTestId('pan-number-input'), { target: { value: 'ABCDE1234F' } });
    fireEvent.change(screen.getByTestId('company-address-input'), {
      target: { value: 'No 10 Anna Nagar\nMadurai, TAMIL NADU - 625020' },
    });
    fireEvent.change(screen.getByTestId('company-mobile-input'), { target: { value: '+91 8220342973' } });
    fireEvent.change(screen.getByTestId('company-email-input'), { target: { value: 'thaaru@example.com' } });
    fireEvent.change(screen.getByTestId('copy-label-input'), { target: { value: 'CUSTOMER COPY' } });
    fireEvent.change(screen.getByTestId('signature-label-input'), { target: { value: 'Proprietor' } });

    const logoFile = new File(['logo-bytes'], 'thaaru-logo.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('logo-upload-input'), { target: { files: [logoFile] } });

    await waitFor(() => {
      expect((screen.getByAltText('Logo') as HTMLImageElement).src).toContain('UPLOADED_thaaru-logo.png');
    });

    fireEvent.click(screen.getByTestId('toggle-edit-invoice-btn'));

    expect(screen.getByText('TAX INVOICE')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Thaaru Return Gifts' })).toBeInTheDocument();
    expect(screen.getByText('ABCDE1234F')).toBeInTheDocument();
    expect(screen.getByText('No 10 Anna Nagar')).toBeInTheDocument();
    expect(screen.getByText(/8220342973/)).toBeInTheDocument();
    expect(screen.getByText(/thaaru@example\.com/)).toBeInTheDocument();
    expect(screen.getByText('CUSTOMER COPY')).toBeInTheDocument();
    expect(screen.getByText('For Thaaru Return Gifts')).toBeInTheDocument();
    expect(screen.getByText('Proprietor')).toBeInTheDocument();

    expect(mockSetDoc).toHaveBeenCalled();

    unmount();
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Thaaru Return Gifts' })).toBeInTheDocument();
    expect((screen.getByAltText('Logo') as HTMLImageElement).src).toContain('UPLOADED_thaaru-logo.png');
  });

  it('supports uploading, removing, and resetting the signature image right at the signature area', async () => {
    const { unmount } = render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    expect(screen.getByTestId('upload-signature-btn')).toBeInTheDocument();
    const sigFile = new File(['sig-bytes'], 'owner-sign.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('signature-upload-input'), { target: { files: [sigFile] } });

    await waitFor(() => {
      const uploadedImg = screen.getByTestId('invoice-signature-img') as HTMLImageElement;
      expect(uploadedImg.src).toContain('UPLOADED_owner-sign.png');
    });

    const saved = JSON.parse(window.localStorage.getItem(INVOICE_SETTINGS_STORAGE_KEY) || '{}');
    expect(saved.signatureImageUrl).toContain('UPLOADED_owner-sign.png');

    // Persists across remount
    unmount();
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);
    expect((screen.getByTestId('invoice-signature-img') as HTMLImageElement).src).toContain(
      'UPLOADED_owner-sign.png'
    );

    // Can remove signature image completely
    fireEvent.click(screen.getByTestId('remove-signature-btn'));
    expect(screen.queryByTestId('invoice-signature-img')).not.toBeInTheDocument();

    // Can restore default signature
    fireEvent.click(screen.getByTestId('reset-signature-btn'));
    expect((screen.getByTestId('invoice-signature-img') as HTMLImageElement).src).toContain(
      DEFAULT_INVOICE_SIGNATURE
    );
  });

  it('supports uploading, changing, removing, and resetting the logo directly without entering edit mode', async () => {
    const { unmount } = render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    // Logo upload controls are directly visible right below the logo without clicking Edit first
    expect(screen.getByTestId('upload-logo-btn')).toBeInTheDocument();
    expect(screen.getByTestId('upload-logo-btn')).toHaveTextContent('Change Logo');

    const logoInput = screen.getByTestId('logo-upload-input') as HTMLInputElement;
    const clickSpy = vi.spyOn(logoInput, 'click');
    fireEvent.click(screen.getByTestId('invoice-logo-container'));
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const customLogo = new File(['logo-bytes'], 'custom-brand-logo.png', { type: 'image/png' });
    fireEvent.change(logoInput, { target: { files: [customLogo] } });

    await waitFor(() => {
      const uploadedLogo = screen.getByTestId('invoice-logo-img') as HTMLImageElement;
      expect(uploadedLogo.src).toContain('UPLOADED_custom-brand-logo.png');
    });

    const saved = JSON.parse(window.localStorage.getItem(INVOICE_SETTINGS_STORAGE_KEY) || '{}');
    expect(saved.logoUrl).toContain('UPLOADED_custom-brand-logo.png');

    // Persists across remount
    unmount();
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);
    expect((screen.getByTestId('invoice-logo-img') as HTMLImageElement).src).toContain(
      'UPLOADED_custom-brand-logo.png'
    );

    // Can remove logo image completely
    fireEvent.click(screen.getByTestId('remove-logo-btn'));
    expect(screen.queryByTestId('invoice-logo-img')).not.toBeInTheDocument();
    expect(screen.getByTestId('invoice-logo-empty')).toBeInTheDocument();
    expect(screen.getByTestId('upload-logo-btn')).toHaveTextContent('Upload Logo');

    // Export capture excludes empty placeholder when logo is removed
    let hasEmptyPlaceholderDuringCapture = true;
    mockHtml2Canvas.mockImplementationOnce(async (el: HTMLElement) => {
      hasEmptyPlaceholderDuringCapture =
        el.querySelector('[data-testid="invoice-logo-empty"]') !== null;
      return {
        toDataURL: () => 'data:image/png;base64,captured',
        toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
      };
    });
    fireEvent.click(screen.getAllByRole('button', { name: /download invoice/i })[0]);
    await waitFor(() => {
      expect(mockHtml2Canvas).toHaveBeenCalledTimes(1);
    });
    expect(hasEmptyPlaceholderDuringCapture).toBe(false);

    // Can restore default logo
    fireEvent.click(screen.getByTestId('reset-logo-btn'));
    expect((screen.getByTestId('invoice-logo-img') as HTMLImageElement).src).toContain(
      DEFAULT_INVOICE_LOGO
    );
  });

  it('allows removing and restoring Terms and Conditions (both inline and via toolbar toggle)', () => {
    const { unmount } = render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    expect(screen.getByTestId('invoice-terms-section')).toBeInTheDocument();

    // Remove right from Terms section
    fireEvent.click(screen.getByTestId('inline-remove-terms-btn'));
    expect(screen.queryByTestId('invoice-terms-section')).not.toBeInTheDocument();

    // Persists removed state across remount
    unmount();
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);
    expect(screen.queryByTestId('invoice-terms-section')).not.toBeInTheDocument();

    // Bring Terms & Conditions back via toolbar toggle
    fireEvent.click(screen.getByTestId('toggle-terms-btn'));
    expect(screen.getByTestId('invoice-terms-section')).toBeInTheDocument();
  });

  it('switches edit controls off during html2canvas capture so exported PNG contains clean static text', async () => {
    render(<OrderInvoiceView order={sampleOrder} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('toggle-edit-invoice-btn'));
    fireEvent.change(screen.getByTestId('company-name-input'), { target: { value: 'Choco Wrapz' } });

    let hadInputsDuringCapture = true;
    mockHtml2Canvas.mockImplementationOnce(async (el: HTMLElement) => {
      hadInputsDuringCapture = el.querySelectorAll('input, textarea').length > 0;
      return {
        toDataURL: () => 'data:image/png;base64,captured',
        toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
      };
    });

    // Click Download while still in Edit Mode
    const downloadBtns = screen.getAllByRole('button', { name: /download invoice/i });
    fireEvent.click(downloadBtns[0]);

    await waitFor(() => {
      expect(mockHtml2Canvas).toHaveBeenCalledTimes(1);
    });

    expect(hadInputsDuringCapture).toBe(false);
    // Restores edit mode after capture finishes
    expect(screen.getByTestId('company-name-input')).toBeInTheDocument();
  });
});
