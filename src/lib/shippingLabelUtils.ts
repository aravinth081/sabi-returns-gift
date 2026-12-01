import { SHIPPING_LOGO_DATA_URL } from '@/constants/shippingLogo';
import { formatPhoneNumber } from '@/lib/utils';

export const SHIPPING_PRINT_IFRAME_ID = 'sabi-shipping-print-frame';

export interface ShippingSenderDetails {
  senderName: string;
  senderPhone: string;
}

export interface ShippingLabelData {
  serial: string;
  recipientName: string;
  customerName: string;
  phone: string;
  address: string;
  item: string;
  qty: string | number;
  orderType?: string;
}

export interface BuildShippingLabelsHtmlOptions {
  documentTitle?: string;
  logoSrc?: string;
  fallbackLogoSrc?: string;
}

export interface PrintShippingLabelsOptions {
  documentTitle?: string;
  imageWaitTimeoutMs?: number;
}

/**
 * Escapes HTML special characters to prevent broken markup or injection.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds the Code128 barcode URL for an order serial number.
 */
export function buildBarcodeUrl(serial: string): string {
  return `https://bwipjs-api.metafloor.com/?bcid=code128&text=${encodeURIComponent(serial)}&scale=2&height=10`;
}

export interface ShippingOrderLike {
  id: number;
  name?: string | null;
  shippingName?: string | null;
  phone?: string | number | null;
  address?: string | null;
  chocolate?: string | null;
  productName?: string | null;
  count?: string | number | null;
  orderType?: string | null;
}

/**
 * Normalizes a dashboard order record into 4x6 shipping label fields.
 */
export function mapOrderToShippingLabelData(
  order: ShippingOrderLike,
  getSerial: (id: number) => string
): ShippingLabelData {
  const shippingName =
    order?.shippingName && String(order.shippingName).trim() !== ''
      ? String(order.shippingName).trim()
      : String(order?.name || '').trim();

  return {
    serial: getSerial(order?.id),
    recipientName: shippingName,
    customerName: String(order?.name || '').trim() || '-',
    phone: formatPhoneNumber(order?.phone),
    address:
      order?.address && String(order.address).trim() !== ''
        ? String(order.address).trim()
        : '',
    item: String(order?.chocolate || order?.productName || '').trim(),
    qty: order?.count ?? '',
    orderType: order?.orderType ?? undefined,
  };
}

/**
 * Resolves the sender name and phone numbers for the 4x6 shipping label
 * based on the order's selected order type.
 */
export function getShippingSenderDetails(orderType?: string): ShippingSenderDetails {
  const raw = String(orderType || '').trim();
  const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (clean === 'thaaru' || clean.includes('thaaru') || clean === 'subtaru') {
    return {
      senderName: 'Thaaru',
      senderPhone: '8220638753 / 8220342973',
    };
  }

  if (
    clean === 'chocowrapz' ||
    clean === 'chocwraps' ||
    clean.includes('chocowrap') ||
    clean.includes('chocwrap')
  ) {
    return {
      senderName: 'Choco Wrapz',
      senderPhone: '8220638753 / 9840943853',
    };
  }

  if (!clean || clean === 'sabi' || clean.includes('sabi')) {
    return {
      senderName: 'Sabi Return Gifts',
      senderPhone: '8220638753 / 9363438753',
    };
  }

  return {
    senderName: raw,
    senderPhone: '8220638753 / 9363438753',
  };
}

/**
 * Renders the HTML markup for a single 4x6 shipping label page.
 */
export function buildSingleShippingLabelMarkup(
  label: ShippingLabelData,
  logoSrc: string = SHIPPING_LOGO_DATA_URL,
  fallbackLogoSrc?: string
): string {
  const senderDetails = getShippingSenderDetails(label.orderType);
  const barcodeUrl = buildBarcodeUrl(label.serial);
  const fallbackHandler = fallbackLogoSrc
    ? ` onerror="this.onerror=null;this.src='${escapeHtml(fallbackLogoSrc)}';"`
    : '';
  const addressMarkup = label.address
    ? `<p class="recipient-address">${escapeHtml(label.address)}</p>`
    : '';

  return `<div class="shipping-label-page">
  <div>
    <div class="label-header">
      <div class="recipient-col">
        <div class="shipping-badge">STANDARD SHIPPING</div>
        <p class="shipping-to-label">Shipping To:</p>
        <p class="recipient-name">${escapeHtml(label.recipientName)}</p>
        <p class="recipient-phone">📞 ${escapeHtml(label.phone)}</p>
        ${addressMarkup}
      </div>
      <div class="logo-box">
        <img
          class="logo-img"
          src="${escapeHtml(logoSrc)}"
          alt="Sabi Return Gifts"
          loading="eager"
          decoding="sync"
          width="104"
          height="104"${fallbackHandler}
        />
      </div>
    </div>

    <div class="details-row">
      <div class="details-col">
        <p class="detail-line detail-invoice">INVOICE NO: <span class="mono-bold">${escapeHtml(label.serial)}</span></p>
        <p class="detail-line detail-item" title="${escapeHtml(label.item)}">ITEM: ${escapeHtml(label.item || '-')}</p>
        <p class="detail-line detail-qty">QTY: <span class="qty-val">${escapeHtml(label.qty)}</span></p>
        <p class="detail-line detail-customer">CUSTOMER NAME: <span class="customer-val">${escapeHtml(label.customerName)}</span></p>
      </div>
      <div class="barcode-col">
        <img
          class="barcode-img"
          src="${escapeHtml(barcodeUrl)}"
          alt="Barcode"
          loading="eager"
          decoding="sync"
          height="40"
          crossorigin="anonymous"
        />
        <p class="barcode-text">${escapeHtml(label.serial)}</p>
      </div>
    </div>

    <div class="sender-section">
      <p class="sender-heading">Sender Details (From):</p>
      <p class="sender-name">${escapeHtml(senderDetails.senderName)}</p>
      <p class="sender-address">No.2/35 ayyavupuram, 57th st street, West k.k.nagar, near pondicherry guest house</p>
      <p class="sender-city">Chennai City South, TAMIL NADU - 600078</p>
      <p class="sender-phone">Phone: ${escapeHtml(senderDetails.senderPhone)}</p>
    </div>
  </div>

  <div class="label-footer">
    <span>FRAGILE • HANDLE WITH CARE</span>
    <span>STANDARD 4×6"</span>
  </div>
</div>`;
}

/**
 * Builds a complete, self-contained printable HTML document for one or more 4x6 shipping labels.
 */
export function buildShippingLabelsPrintHtml(
  labels: ShippingLabelData[],
  options?: BuildShippingLabelsHtmlOptions
): string {
  const defaultTitle =
    labels.length === 1
      ? `Shipping Label 4x6 - ${labels[0].serial}`
      : `Shipping Labels (${labels.length}) - 4x6`;
  const documentTitle = options?.documentTitle || defaultTitle;
  const logoSrc = options?.logoSrc || SHIPPING_LOGO_DATA_URL;
  const fallbackLogoSrc = options?.fallbackLogoSrc;

  const pagesMarkup = labels
    .map((label) => buildSingleShippingLabelMarkup(label, logoSrc, fallbackLogoSrc))
    .join('\n');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(documentTitle)}</title>
    <style>
      @page {
        size: 4in 6in;
        margin: 0;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #000000;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .shipping-label-page {
        width: 4in;
        height: 5.98in;
        padding: 0.22in;
        background: #ffffff;
        color: #000000;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        position: relative;
        page-break-after: always;
        break-after: page;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .shipping-label-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .label-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding-bottom: 12px;
        border-bottom: 2px solid #000000;
      }
      .recipient-col {
        flex: 1;
        padding-right: 8px;
        min-width: 0;
      }
      .shipping-badge {
        display: inline-block;
        background: #000000;
        color: #ffffff;
        font-size: 9px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        padding: 2px 8px;
        border-radius: 4px;
        margin-bottom: 6px;
      }
      .shipping-to-label {
        font-weight: 800;
        font-size: 12px;
        text-transform: uppercase;
        color: #6b7280;
        letter-spacing: 0.05em;
      }
      .recipient-name {
        font-size: 15px;
        font-weight: 900;
        color: #000000;
        letter-spacing: 0.025em;
        overflow-wrap: break-word;
        word-break: break-word;
        max-width: 210px;
        line-height: 1.25;
        margin-top: 2px;
      }
      .recipient-phone {
        font-size: 13px;
        font-weight: 800;
        margin-top: 4px;
        color: #000000;
      }
      .recipient-address {
        font-size: 11px;
        font-weight: 600;
        margin-top: 4px;
        color: #1f2937;
        overflow-wrap: break-word;
        word-break: break-word;
        max-width: 210px;
        line-height: 1.375;
      }
      .logo-box {
        flex-shrink: 0;
        width: 104px;
        height: 104px;
        border-radius: 16px;
        overflow: hidden;
        border: 1px solid #e5e7eb;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 6px;
      }
      .logo-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }
      .details-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 0;
        border-bottom: 2px solid #000000;
        gap: 8px;
      }
      .details-col {
        font-size: 11px;
        line-height: 1.25;
        min-width: 0;
        flex: 1;
      }
      .detail-line {
        margin-bottom: 2px;
        color: #000000;
      }
      .detail-line:last-child {
        margin-bottom: 0;
      }
      .detail-invoice,
      .detail-qty {
        font-weight: 900;
      }
      .mono-bold {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        font-weight: 800;
        font-size: 12px;
      }
      .detail-item {
        font-weight: 800;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 190px;
      }
      .qty-val {
        font-weight: 900;
        font-size: 12px;
      }
      .detail-customer {
        font-weight: 800;
        overflow-wrap: break-word;
        word-break: break-word;
        max-width: 190px;
      }
      .customer-val {
        font-weight: 900;
      }
      .barcode-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        flex-shrink: 0;
      }
      .barcode-img {
        height: 40px;
        width: auto;
        display: block;
      }
      .barcode-text {
        font-size: 8px;
        font-weight: 900;
        margin-top: 2px;
        letter-spacing: 0.05em;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      }
      .sender-section {
        padding-top: 8px;
        font-size: 11px;
        line-height: 1.25;
      }
      .sender-heading {
        font-weight: 900;
        font-size: 10px;
        text-transform: uppercase;
        color: #6b7280;
        letter-spacing: 0.05em;
        margin-bottom: 2px;
      }
      .sender-name {
        font-weight: 900;
        color: #000000;
        font-size: 12px;
        margin-bottom: 2px;
      }
      .sender-address {
        font-weight: 600;
        color: #1f2937;
        line-height: 1.375;
        margin-bottom: 2px;
      }
      .sender-city {
        font-weight: 600;
        color: #1f2937;
        margin-bottom: 2px;
      }
      .sender-phone {
        font-weight: 700;
        color: #000000;
        margin-top: 2px;
      }
      .label-footer {
        border-top: 1px dashed #9ca3af;
        padding-top: 6px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 9px;
        font-weight: 900;
        color: #6b7280;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    </style>
  </head>
  <body>
    ${pagesMarkup}
  </body>
</html>`;
}

/**
 * Removes any active hidden shipping-label print iframe from the document.
 */
export function cleanupShippingPrintFrame(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(SHIPPING_PRINT_IFRAME_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function waitForImages(doc: Document, timeoutMs: number): Promise<void> {
  const images = Array.from(doc.images || []);
  const pending = images.filter((img) => !img.complete);
  if (pending.length === 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    let remaining = pending.length;

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };

    const onDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        finish();
      }
    };

    const timer = window.setTimeout(finish, Math.max(0, timeoutMs));
    pending.forEach((img) => {
      img.addEventListener('load', onDone, { once: true });
      img.addEventListener('error', onDone, { once: true });
    });
  });
}

function openPrintPopupFallback(html: string): boolean {
  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    return false;
  }

  const printWindow = window.open('', '_blank', 'width=600,height=800');
  if (!printWindow) {
    return false;
  }

  const popupHtml = html.replace(
    '</body>',
    `<script>
      window.onload = function() {
        window.focus();
        window.print();
      };
    </script>
  </body>`
  );

  printWindow.document.open();
  printWindow.document.write(popupHtml);
  printWindow.document.close();
  return true;
}

/**
 * Prints one or more 4x6 shipping labels via a hidden iframe (with popup fallback).
 */
export async function printShippingLabels(
  labels: ShippingLabelData[],
  options?: PrintShippingLabelsOptions
): Promise<boolean> {
  if (!labels.length || typeof document === 'undefined') {
    return false;
  }

  const fallbackLogoSrc =
    typeof window !== 'undefined' && window.location?.origin?.startsWith('http')
      ? `${window.location.origin}/sabi-shipping-logo.jpg`
      : undefined;

  const html = buildShippingLabelsPrintHtml(labels, {
    documentTitle: options?.documentTitle,
    logoSrc: SHIPPING_LOGO_DATA_URL,
    fallbackLogoSrc,
  });

  cleanupShippingPrintFrame();

  const iframe = document.createElement('iframe');
  iframe.id = SHIPPING_PRINT_IFRAME_ID;
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '4in';
  iframe.style.height = '6in';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  const iframeWindow = iframe.contentWindow;
  const iframeDoc = iframeWindow?.document || iframe.contentDocument;

  if (!iframeWindow || !iframeDoc) {
    cleanupShippingPrintFrame();
    return openPrintPopupFallback(html);
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  await waitForImages(iframeDoc, options?.imageWaitTimeoutMs ?? 4000);

  if (typeof iframeWindow.print === 'function') {
    const removeIfCurrent = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 500);
    };
    if (typeof iframeWindow.addEventListener === 'function') {
      iframeWindow.addEventListener('afterprint', removeIfCurrent, { once: true });
    }
    if (typeof iframeWindow.focus === 'function') {
      iframeWindow.focus();
    }
    iframeWindow.print();
    return true;
  }

  if (iframe.parentNode) {
    iframe.parentNode.removeChild(iframe);
  }
  return openPrintPopupFallback(html);
}
