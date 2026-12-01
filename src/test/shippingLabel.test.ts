import { describe, it, expect } from 'vitest';
import { getShippingSenderDetails } from '@/lib/shippingLabelUtils';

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
