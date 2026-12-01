import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  SHIPPING_PRINT_IFRAME_ID,
  buildBarcodeUrl,
  buildShippingLabelsPrintHtml,
  cleanupShippingPrintFrame,
  escapeHtml,
  getShippingSenderDetails,
  mapOrderToShippingLabelData,
  printShippingLabels,
} from '@/lib/shippingLabelUtils';

describe('getShippingSenderDetails', () => {
  it('returns Sabi Return Gifts and Sabi phone numbers for Sabi or empty/undefined order types', () => {
    const expected = {
      senderName: 'Sabi Return Gifts',
      senderPhone: '8220638753 / 9363438753',
    };

    expect(getShippingSenderDetails('Sabi')).toEqual(expected);
    expect(getShippingSenderDetails('sabi')).toEqual(expected);
    expect(getShippingSenderDetails('')).toEqual(expected);
    expect(getShippingSenderDetails(undefined)).toEqual(expected);
  });

  it('returns Thaaru and Thaaru phone numbers for Thaaru and alias order types', () => {
    const expected = {
      senderName: 'Thaaru',
      senderPhone: '8220638753 / 8220342973',
    };

    expect(getShippingSenderDetails('Thaaru')).toEqual(expected);
    expect(getShippingSenderDetails('thaaru')).toEqual(expected);
    expect(getShippingSenderDetails('Subtaru')).toEqual(expected);
  });

  it('returns Choco Wrapz and Choco Wrapz phone numbers for Choco Wrapz and variants', () => {
    const expected = {
      senderName: 'Choco Wrapz',
      senderPhone: '8220638753 / 9840943853',
    };

    expect(getShippingSenderDetails('Choco Wrapz')).toEqual(expected);
    expect(getShippingSenderDetails('Choco wrapz')).toEqual(expected);
    expect(getShippingSenderDetails('chocowrapz')).toEqual(expected);
    expect(getShippingSenderDetails('Choc Wraps')).toEqual(expected);
  });

  it('returns the custom order type name with default Sabi numbers for custom order types', () => {
    expect(getShippingSenderDetails('Corporate')).toEqual({
      senderName: 'Corporate',
      senderPhone: '8220638753 / 9363438753',
    });
  });
});

describe('mapOrderToShippingLabelData', () => {
  const getSerial = (id: number) => `SR${String(id).padStart(3, '0')}`;

  it('prefers trimmed shippingName over name and formats 10-digit phone numbers', () => {
    const label = mapOrderToShippingLabelData(
      {
        id: 7,
        name: 'Aravind Kumar',
        shippingName: '  Priya Events  ',
        phone: '+91 98765-43210',
        address: ' 12 Anna Salai, Chennai ',
        chocolate: 'KitKat Gold',
        count: 50,
        orderType: 'Thaaru',
      },
      getSerial
    );

    expect(label).toEqual({
      serial: 'SR007',
      recipientName: 'Priya Events',
      customerName: 'Aravind Kumar',
      phone: '9876543210',
      address: '12 Anna Salai, Chennai',
      item: 'KitKat Gold',
      qty: 50,
      orderType: 'Thaaru',
    });
  });

  it('falls back to customer name, productName, and "-" for missing fields', () => {
    const labelFromProduct = mapOrderToShippingLabelData(
      {
        id: 12,
        name: '  Meena  ',
        shippingName: '   ',
        phone: '9123456789',
        address: '   ',
        productName: 'Brass Diya Hamper',
        count: 25,
        orderType: 'Sabi',
      },
      getSerial
    );

    expect(labelFromProduct).toEqual({
      serial: 'SR012',
      recipientName: 'Meena',
      customerName: 'Meena',
      phone: '9123456789',
      address: '',
      item: 'Brass Diya Hamper',
      qty: 25,
      orderType: 'Sabi',
    });

    const unnamedLabel = mapOrderToShippingLabelData(
      { id: 13, name: '', count: 1 },
      getSerial
    );
    expect(unnamedLabel.customerName).toBe('-');
    expect(unnamedLabel.recipientName).toBe('');
  });
});

describe('buildShippingLabelsPrintHtml', () => {
  const getSerial = (id: number) => `SR${String(id).padStart(3, '0')}`;

  it('renders one 4x6 label page per filtered order with dynamic sender details and pagination CSS', () => {
    const orders = Array.from({ length: 10 }, (_, idx) => ({
      id: idx + 1,
      name: `Customer ${idx + 1}`,
      shippingName: idx % 2 === 0 ? `Recipient ${idx + 1}` : '',
      phone: `987654321${idx}`,
      address: idx === 9 ? '' : `${idx + 1} Gandhi Street, Chennai`,
      chocolate: `Gift Box ${idx + 1}`,
      count: (idx + 1) * 10,
      orderType: idx % 3 === 0 ? 'Sabi' : idx % 3 === 1 ? 'Thaaru' : 'Choco Wrapz',
    }));

    const labels = orders.map((o) => mapOrderToShippingLabelData(o, getSerial));
    const html = buildShippingLabelsPrintHtml(labels, {
      documentTitle: 'Shipping Labels (10)',
      logoSrc: 'data:image/png;base64,LOGO',
    });

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const pages = doc.querySelectorAll('.shipping-label-page');

    expect(doc.title).toBe('Shipping Labels (10)');
    expect(pages).toHaveLength(10);

    expect(html).toContain('@page {');
    expect(html).toContain('size: 4in 6in;');
    expect(html).toContain('page-break-after: always;');
    expect(html).toContain('break-after: page;');
    expect(html).toContain('.shipping-label-page:last-child');
    expect(html).toContain('page-break-after: auto;');
    expect(html).toContain('break-after: auto;');
    expect(html).not.toMatch(/html,\s*body\s*\{[^}]*display:\s*flex/);

    expect(pages[0].querySelector('.recipient-name')?.textContent).toBe('Recipient 1');
    expect(pages[0].querySelector('.sender-name')?.textContent).toBe('Sabi Return Gifts');
    expect(pages[1].querySelector('.recipient-name')?.textContent).toBe('Customer 2');
    expect(pages[1].querySelector('.sender-name')?.textContent).toBe('Thaaru');
    expect(pages[2].querySelector('.sender-name')?.textContent).toBe('Choco Wrapz');

    expect(pages[0].querySelector('.recipient-address')?.textContent).toBe('1 Gandhi Street, Chennai');
    expect(pages[9].querySelector('.recipient-address')).toBeNull();

    const barcodeImg = pages[0].querySelector('.barcode-img');
    expect(barcodeImg?.getAttribute('loading')).toBe('eager');
    expect(barcodeImg?.getAttribute('src')).toBe(buildBarcodeUrl('SR001'));
  });

  it('escapes HTML special characters in customer details and items', () => {
    expect(escapeHtml(`<script>"a" & 'b'</script>`)).toBe(
      '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;'
    );

    const html = buildShippingLabelsPrintHtml(
      [
        {
          serial: 'SR101',
          recipientName: 'A & B <Gifts>',
          customerName: 'O\'Brien "VIP"',
          phone: '9876543210',
          address: 'No. 5 <Main> & "Cross"',
          item: 'Dark & White <Choc>',
          qty: 5,
          orderType: 'Sabi',
        },
      ],
      { logoSrc: 'data:image/png;base64,LOGO' }
    );

    expect(html).not.toContain('<Gifts>');
    expect(html).not.toContain('<Choc>');
    expect(html).toContain('A &amp; B &lt;Gifts&gt;');
    expect(html).toContain('O&#39;Brien &quot;VIP&quot;');
    expect(html).toContain('No. 5 &lt;Main&gt; &amp; &quot;Cross&quot;');
    expect(html).toContain('Dark &amp; White &lt;Choc&gt;');
  });
});

describe('printShippingLabels and cleanupShippingPrintFrame', () => {
  afterEach(() => {
    cleanupShippingPrintFrame();
    vi.restoreAllMocks();
  });

  it('returns false without creating an iframe when labels array is empty', async () => {
    const result = await printShippingLabels([]);
    expect(result).toBe(false);
    expect(document.getElementById(SHIPPING_PRINT_IFRAME_ID)).toBeNull();
  });

  it('creates a single hidden iframe with all labels, prints it, and cleans up cleanly', async () => {
    const originalAppendChild = document.body.appendChild.bind(document.body);
    const focusSpy = vi.fn();
    const printSpy = vi.fn();

    vi.spyOn(document.body, 'appendChild').mockImplementation((node: Node) => {
      const appended = originalAppendChild(node);
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        Object.defineProperty(node.contentWindow, 'focus', {
          value: focusSpy,
          configurable: true,
          writable: true,
        });
        Object.defineProperty(node.contentWindow, 'print', {
          value: printSpy,
          configurable: true,
          writable: true,
        });
      }
      return appended;
    });

    const labels = [
      {
        serial: 'SR001',
        recipientName: 'First Recipient',
        customerName: 'First Customer',
        phone: '9876543210',
        address: 'Address 1',
        item: 'Choco 1',
        qty: 10,
        orderType: 'Sabi',
      },
      {
        serial: 'SR002',
        recipientName: 'Second Recipient',
        customerName: 'Second Customer',
        phone: '9876543211',
        address: 'Address 2',
        item: 'Choco 2',
        qty: 20,
        orderType: 'Thaaru',
      },
    ];

    const firstResult = await printShippingLabels(labels, {
      documentTitle: 'Shipping Labels (2)',
      imageWaitTimeoutMs: 20,
    });

    expect(firstResult).toBe(true);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(printSpy).toHaveBeenCalledTimes(1);

    const iframesAfterFirst = document.querySelectorAll(`#${SHIPPING_PRINT_IFRAME_ID}`);
    expect(iframesAfterFirst).toHaveLength(1);
    const iframeDoc = (iframesAfterFirst[0] as HTMLIFrameElement).contentDocument;
    expect(iframeDoc?.querySelectorAll('.shipping-label-page')).toHaveLength(2);
    expect(iframeDoc?.title).toBe('Shipping Labels (2)');

    const secondResult = await printShippingLabels([labels[0]], {
      imageWaitTimeoutMs: 20,
    });
    expect(secondResult).toBe(true);
    expect(document.querySelectorAll(`#${SHIPPING_PRINT_IFRAME_ID}`)).toHaveLength(1);
    expect(printSpy).toHaveBeenCalledTimes(2);

    cleanupShippingPrintFrame();
    expect(document.getElementById(SHIPPING_PRINT_IFRAME_ID)).toBeNull();
  });
});
