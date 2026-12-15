import { describe, it, expect } from 'vitest';
import {
  doesOrderMatchOrderType,
  matchesPhoneSearch,
  renameOrderTypeInEmployee,
  renameOrderTypeInOrders,
} from '../lib/utils';

describe('matchesPhoneSearch (WhatsApp / spaced phone number search)', () => {
  it('matches phone numbers when spaces, dashes, or +91 prefixes are present in the search query', () => {
    expect(matchesPhoneSearch('8220638753', '82206 38753')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '  82206   38753  ')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '82206-38753')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '+91 82206 38753')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '91 82206 38753')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '082206 38753')).toBe(true);
    expect(matchesPhoneSearch('8220638753', '82206 38')).toBe(true);
  });

  it('matches when stored phone contains formatting and query omits spaces or uses numeric values', () => {
    expect(matchesPhoneSearch('+91 82206 38753', '8220638753')).toBe(true);
    expect(matchesPhoneSearch('82206 38753', '8220638753')).toBe(true);
    expect(matchesPhoneSearch('82206 38753', '82206 38753')).toBe(true);
    expect(matchesPhoneSearch(8220638753, '82206 38753')).toBe(true);
  });

  it('does not match unrelated numbers or alphanumeric serial/product searches', () => {
    expect(matchesPhoneSearch('8220638753', '98765 43210')).toBe(false);
    expect(matchesPhoneSearch('9873512345', 'SR735')).toBe(false);
    expect(matchesPhoneSearch('9810023456', '10 rs dairy milk')).toBe(false);
    expect(matchesPhoneSearch('', '82206 38753')).toBe(false);
  });
});

describe('Order Type Rename Sync', () => {
  it('syncs all existing orders when renaming Sabi -> Sabi Subash without affecting other types', () => {
    const sabiOrders = Array.from({ length: 482 }, (_, idx) => ({
      fireId: `sabi-${idx + 1}`,
      id: idx + 1,
      name: `Customer ${idx + 1}`,
      orderType: idx % 20 === 0 ? 'sabi ' : 'Sabi',
      role: 'Others',
    }));
    const otherOrders = [
      ...Array.from({ length: 93 }, (_, idx) => ({
        fireId: `thaaru-${idx + 1}`,
        id: 1000 + idx,
        name: `Thaaru ${idx + 1}`,
        orderType: 'Thaaru',
        role: 'Others',
      })),
      ...Array.from({ length: 224 }, (_, idx) => ({
        fireId: `choco-${idx + 1}`,
        id: 2000 + idx,
        name: `Choco ${idx + 1}`,
        orderType: 'Choco Wrapz',
        role: 'Others',
      })),
    ];

    const allOrders = [...sabiOrders, ...otherOrders];
    const { updatedOrders, changedOrders } = renameOrderTypeInOrders(allOrders, 'Sabi', 'Sabi Subash');

    expect(changedOrders).toHaveLength(482);
    expect(updatedOrders.filter((o) => doesOrderMatchOrderType(o, 'Sabi Subash'))).toHaveLength(482);
    expect(updatedOrders.filter((o) => doesOrderMatchOrderType(o, 'Sabi'))).toHaveLength(0);
    expect(updatedOrders.filter((o) => doesOrderMatchOrderType(o, 'Thaaru'))).toHaveLength(93);
    expect(updatedOrders.filter((o) => doesOrderMatchOrderType(o, 'Choco Wrapz'))).toHaveLength(224);
  });

  it('syncs legacy orders without an explicit orderType according to fallback role rules', () => {
    const legacyOrders = [
      { fireId: 'leg-self', id: 1, role: 'Self' },
      { fireId: 'leg-other', id: 2, role: 'Others' },
    ];

    const { updatedOrders: afterSabiRename, changedOrders: sabiChanged } = renameOrderTypeInOrders(
      legacyOrders,
      'Sabi',
      'Sabi Subash'
    );
    expect(sabiChanged).toHaveLength(1);
    expect(afterSabiRename[0].orderType).toBe('Sabi Subash');
    expect(afterSabiRename[1].orderType).toBeUndefined();

    const { updatedOrders: afterThaaruRename, changedOrders: thaaruChanged } = renameOrderTypeInOrders(
      afterSabiRename,
      'Thaaru',
      'Thaaru Studio'
    );
    expect(thaaruChanged).toHaveLength(1);
    expect(afterThaaruRename[1].orderType).toBe('Thaaru Studio');
  });

  it('keeps employee allowedOrderTypes and defaultOrderType synchronized on rename', () => {
    const employee = {
      fireId: 'emp-1',
      name: 'Kavilaya',
      allowedOrderTypes: ['Sabi', 'Thaaru'],
      defaultOrderType: 'sabi',
    };

    const res = renameOrderTypeInEmployee(employee, 'Sabi', 'Sabi Subash');
    expect(res.changed).toBe(true);
    expect(res.updatedFields).toEqual({
      allowedOrderTypes: ['Sabi Subash', 'Thaaru'],
      defaultOrderType: 'Sabi Subash',
    });
    expect(res.updatedEmployee.allowedOrderTypes).toEqual(['Sabi Subash', 'Thaaru']);
    expect(res.updatedEmployee.defaultOrderType).toBe('Sabi Subash');

    const unchanged = renameOrderTypeInEmployee(
      { fireId: 'emp-2', allowedOrderTypes: ['Choco Wrapz'], defaultOrderType: 'Choco Wrapz' },
      'Sabi',
      'Sabi Subash'
    );
    expect(unchanged.changed).toBe(false);
    expect(unchanged.updatedFields).toEqual({});
  });
});
