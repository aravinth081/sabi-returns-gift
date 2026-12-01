export interface ShippingSenderDetails {
  senderName: string;
  senderPhone: string;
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
