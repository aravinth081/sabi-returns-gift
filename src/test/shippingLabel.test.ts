import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  SHIPPING_LABEL_FONT_FAMILY,
  SHIPPING_PRINT_IFRAME_ID,
  buildBarcodeUrl,
  buildShippingLabelsPrintHtml,
  cleanupShippingPrintFrame,
  escapeHtml,
  getShippingFooterBranding,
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

describe('getShippingFooterBranding', () => {
  it('returns Sabi Return Gifts thank-you text and @sabi_return_gifts for Sabi or empty/undefined order types', () => {
    const expected = {
      brandName: 'Sabi Return Gifts',
      thankYouText: 'Thank you for choosing Sabi Return Gifts!',
      instagramHandle: '@sabi_return_gifts',
    };

    expect(getShippingFooterBranding('Sabi')).toEqual(expected);
    expect(getShippingFooterBranding('sabi')).toEqual(expected);
    expect(getShippingFooterBranding('')).toEqual(expected);
    expect(getShippingFooterBranding(undefined)).toEqual(expected);
  });

  it('returns Choco Wrapz thank-you text and @choco.wrapz for Choco Wrapz and typo/alias variants', () => {
    const expected = {
      brandName: 'Choco Wrapz',
      thankYouText: 'Thank you for choosing Choco Wrapz!',
      instagramHandle: '@choco.wrapz',
    };

    expect(getShippingFooterBranding('Choco Wrapz')).toEqual(expected);
    expect(getShippingFooterBranding('Choco Wraoz')).toEqual(expected);
    expect(getShippingFooterBranding('chocowrapz')).toEqual(expected);
    expect(getShippingFooterBranding('Choc Wraps')).toEqual(expected);
  });

  it('returns Thaaru thank-you text and @gifts_by_thaaru for Thaaru and Subtaru', () => {
    const expected = {
      brandName: 'Thaaru',
      thankYouText: 'Thank you for choosing Thaaru!',
      instagramHandle: '@gifts_by_thaaru',
    };

    expect(getShippingFooterBranding('Thaaru')).toEqual(expected);
    expect(getShippingFooterBranding('Subtaru')).toEqual(expected);
  });

  it('returns Custom2snap thank-you text and @snap2custom_giftz for Custom2snap and Snap2Custom variants', () => {
    const expected = {
      brandName: 'Custom2snap',
      thankYouText: 'Thank you for choosing Custom2snap!',
      instagramHandle: '@snap2custom_giftz',
    };

    expect(getShippingFooterBranding('Custom2snap')).toEqual(expected);
    expect(getShippingFooterBranding('custom2snap')).toEqual(expected);
    expect(getShippingFooterBranding('Snap2Custom')).toEqual(expected);
  });

  it('falls back to the custom brand name and @sabi_return_gifts for other custom order types', () => {
    expect(getShippingFooterBranding('Corporate')).toEqual({
      brandName: 'Corporate',
      thankYouText: 'Thank you for choosing Corporate!',
      instagramHandle: '@sabi_return_gifts',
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

  it('applies bold black professional courier typography to Shipping To, Sender Details, and footer', () => {
    const html = buildShippingLabelsPrintHtml(
      [
        {
          serial: 'SR735',
          recipientName: 'Somu. T',
          customerName: 'Dhanu',
          phone: '6369661955',
          address: 'Seelanaicken patti Dharan hospital Salem 636201',
          item: '240rs Dairymilk',
          qty: 1,
          orderType: 'Sabi',
        },
      ],
      { logoSrc: 'data:image/png;base64,LOGO' }
    );

    expect(html).toContain(`font-family: ${SHIPPING_LABEL_FONT_FAMILY};`);
    expect(html).toMatch(/\.shipping-to-label\s*\{[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(/\.recipient-address\s*\{[^}]*font-weight:\s*700;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(/\.sender-heading\s*\{[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(/\.sender-address\s*\{[^}]*font-weight:\s*700;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(/\.sender-city\s*\{[^}]*font-weight:\s*700;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(/\.sender-phone\s*\{[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s);
    expect(html).toMatch(
      /\.thank-you-line\s*\{[^}]*font-size:\s*13px;[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s
    );
    expect(html).toMatch(
      /\.instagram-line\s*\{[^}]*font-size:\s*13\.5px;[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s
    );
    expect(html).toMatch(
      /\.label-footer\s*\{[^}]*border-top:\s*2px dashed #000000;[^}]*font-size:\s*11px;[^}]*font-weight:\s*900;[^}]*color:\s*#000000;/s
    );
  });

  it('renders bold thank-you + heart icon and Instagram handle + Instagram icon per brand', () => {
    const html = buildShippingLabelsPrintHtml(
      [
        {
          serial: 'SR801',
          recipientName: 'Sabi Client',
          customerName: 'Sabi Client',
          phone: '9876543210',
          address: 'Chennai',
          item: 'Gift A',
          qty: 10,
          orderType: 'Sabi',
        },
        {
          serial: 'SR802',
          recipientName: 'Choco Client',
          customerName: 'Choco Client',
          phone: '9876543211',
          address: 'Madurai',
          item: 'Gift B',
          qty: 20,
          orderType: 'Choco Wrapz',
        },
        {
          serial: 'SR803',
          recipientName: 'Thaaru Client',
          customerName: 'Thaaru Client',
          phone: '9876543212',
          address: 'Salem',
          item: 'Gift C',
          qty: 30,
          orderType: 'Thaaru',
        },
        {
          serial: 'SR804',
          recipientName: 'Custom Client',
          customerName: 'Custom Client',
          phone: '9876543213',
          address: 'Coimbatore',
          item: 'Gift D',
          qty: 40,
          orderType: 'Custom2snap',
        },
      ],
      { logoSrc: 'data:image/png;base64,LOGO' }
    );

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const pages = doc.querySelectorAll('.shipping-label-page');
    expect(pages).toHaveLength(4);

    const expected = [
      ['Thank you for choosing Sabi Return Gifts!', 'Instagram: @sabi_return_gifts'],
      ['Thank you for choosing Choco Wrapz!', 'Instagram: @choco.wrapz'],
      ['Thank you for choosing Thaaru!', 'Instagram: @gifts_by_thaaru'],
      ['Thank you for choosing Custom2snap!', 'Instagram: @snap2custom_giftz'],
    ];

    pages.forEach((page, idx) => {
      const thankYou = page.querySelector('.thank-you-line');
      const instagram = page.querySelector('.instagram-line');
      expect(thankYou?.querySelector('svg.heart-icon')).not.toBeNull();
      expect(thankYou?.textContent?.trim()).toBe(expected[idx][0]);
      expect(instagram?.querySelector('svg.instagram-icon')).not.toBeNull();
      expect(instagram?.textContent?.trim()).toBe(expected[idx][1]);
    });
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
