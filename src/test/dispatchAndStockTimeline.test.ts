import { describe, it, expect } from 'vitest';
import {
  calculateDateWiseInventory,
  calculateStockRequirementTimeline,
  formatStandardDateForDisplay,
  getOrderDispatchDate,
  InventoryLogItem,
  InventoryTransaction,
  prepareDispatchDeduction,
  resolveDeliveryStatusTransition,
} from '../lib/inventoryManager';
import {
  getOrderDisplayDispatchDate,
  getOrderRawDispatchDate,
  matchesOrderIdentity,
} from '../pages/Dashboard';

describe('Dispatch Date Resolution & Order Identity Matching', () => {
  it('prefers dispatchDate over stale deliveryDate in raw and display helpers', () => {
    const mismatchedOrder = {
      id: 42,
      fireId: 'order-leema-15dec',
      dispatchDate: '2026-12-15',
      deliveryDate: '4 Dec',
      functionDate: '11 Dec',
      orderDate: '2 Dec',
    };

    expect(getOrderRawDispatchDate(mismatchedOrder)).toBe('2026-12-15');
    expect(getOrderDispatchDate(mismatchedOrder)).toBe('2026-12-15');
    expect(getOrderDisplayDispatchDate(mismatchedOrder)).toBe('15 Dec');
    expect(formatStandardDateForDisplay('2026-12-15', '2026-12-07')).toBe('15 Dec');
  });

  it('falls back gracefully through deliveryDate -> functionDate -> orderDate -> hyphen', () => {
    expect(getOrderDisplayDispatchDate({ deliveryDate: '11 Dec' })).toBe('11 Dec');
    expect(getOrderDisplayDispatchDate({ functionDate: '18 Dec' })).toBe('18 Dec');
    expect(getOrderDisplayDispatchDate({ orderDate: '2026-12-07' })).toBe('7 Dec');
    expect(getOrderDisplayDispatchDate({})).toBe('-');
  });

  it('matches orders strictly by fireId when available even if numeric ids collide', () => {
    const orderA = { id: 100, fireId: 'fire-4dec', deliveryDate: '4 Dec' };
    const orderB = { id: 100, fireId: 'fire-15dec', dispatchDate: '2026-12-15' };

    expect(matchesOrderIdentity(orderA, 100, 'fire-4dec')).toBe(true);
    expect(matchesOrderIdentity(orderB, 100, 'fire-4dec')).toBe(false);
    expect(matchesOrderIdentity({ id: 100 }, 100, undefined)).toBe(true);
    expect(matchesOrderIdentity({ id: 101 }, 100, undefined)).toBe(false);
  });
});

describe('Delivery Status Transition Handling', () => {
  const todayStr = '2026-12-07';

  it('returns deduct for eligible today or past chocolate orders', () => {
    const todayOrder = {
      id: 201,
      fireId: 'ord-today',
      chocolate: '10 rs Dairy Milk',
      count: '20',
      dispatchDate: '2026-12-07',
      status: 'In Process',
      category: 'chocolate',
      role: 'Others',
    };
    const pastOrder = { ...todayOrder, id: 202, fireId: 'ord-past', dispatchDate: '2026-12-04' };

    expect(resolveDeliveryStatusTransition(todayOrder, 'Delivered', [], todayStr)).toEqual({
      action: 'deduct',
      dispatchDate: '2026-12-07',
    });
    expect(resolveDeliveryStatusTransition(pastOrder, 'Delivered', [], todayStr)).toEqual({
      action: 'deduct',
      dispatchDate: '2026-12-04',
    });
  });

  it('returns status_only_future for future chocolate orders without erroring or deducting early', () => {
    const futureOrder = {
      id: 203,
      fireId: 'ord-future',
      chocolate: '2rs Peanut Candy',
      count: '130',
      dispatchDate: '2026-12-15',
      deliveryDate: '15 Dec',
      status: 'In Process',
      category: 'chocolate',
      role: 'Others',
    };

    const transition = resolveDeliveryStatusTransition(futureOrder, 'Delivered', [], todayStr);
    expect(transition).toEqual({
      action: 'status_only_future',
      dispatchDate: '2026-12-15',
    });

    // Ensure direct call to prepareDispatchDeduction still protects future stock
    const emptySummary = calculateDateWiseInventory([], [], [futureOrder], [], 'Inventory 1', todayStr);
    const prep = prepareDispatchDeduction(futureOrder, emptySummary, [], [], todayStr);
    expect(prep.success).toBe(false);
    expect(prep.message).toContain('future');
  });

  it('returns status_only_non_stock for product or Self orders and block_cancelled for cancelled orders', () => {
    const productOrder = {
      id: 204,
      fireId: 'ord-prod',
      category: 'product',
      chocolate: 'Gift Box',
      dispatchDate: '2026-12-15',
      status: 'In Process',
    };
    const selfOrder = {
      id: 205,
      fireId: 'ord-self',
      category: 'chocolate',
      role: 'Self',
      chocolate: '10 rs Dairy Milk',
      dispatchDate: '2026-12-07',
      status: 'In Process',
    };
    const cancelledOrder = {
      id: 206,
      fireId: 'ord-cancel',
      category: 'chocolate',
      role: 'Others',
      chocolate: '10 rs Dairy Milk',
      dispatchDate: '2026-12-07',
      status: 'In Process',
      orderStatus: 'cancelled',
    };

    expect(resolveDeliveryStatusTransition(productOrder, 'Delivered', [], todayStr).action).toBe(
      'status_only_non_stock'
    );
    expect(resolveDeliveryStatusTransition(selfOrder, 'Delivered', [], todayStr).action).toBe(
      'status_only_non_stock'
    );
    expect(resolveDeliveryStatusTransition(cancelledOrder, 'Delivered', [], todayStr).action).toBe(
      'block_cancelled'
    );
  });

  it('distinguishes reverting a future/undeducted Delivered order vs a deducted Delivered order', () => {
    const futureDeliveredOrder = {
      id: 207,
      fireId: 'ord-future-delivered',
      category: 'chocolate',
      role: 'Others',
      chocolate: '10 rs Dairy Milk',
      dispatchDate: '2026-12-15',
      status: 'Delivered',
    };

    expect(resolveDeliveryStatusTransition(futureDeliveredOrder, 'In Process', [], todayStr)).toEqual({
      action: 'revert_status_only',
      dispatchDate: '2026-12-15',
    });

    const deductedDeliveredOrder = {
      id: 208,
      fireId: 'ord-deducted-a',
      category: 'chocolate',
      role: 'Others',
      chocolate: '10 rs Dairy Milk',
      dispatchDate: '2026-12-07',
      stockDeductionStatus: 'Deducted',
      status: 'Delivered',
    };

    expect(resolveDeliveryStatusTransition(deductedDeliveredOrder, 'In Process', [], todayStr)).toEqual({
      action: 'reverse_deduction',
      dispatchDate: '2026-12-07',
    });

    // Same numeric id with a different fireId must not falsely match deducted transaction
    const siblingTxn: InventoryTransaction = {
      transactionId: 'txn_209',
      orderId: 209,
      orderFireId: 'ord-sibling-a',
      productName: '10 rs dairy milk',
      chocolate: '10 rs dairy milk',
      orderQuantity: 10,
      quantityDeducted: 10,
      dispatchDate: '2026-12-07',
      actualDispatchTimestamp: '2026-12-07T09:00:00Z',
      dispatchStatus: 'Delivered',
      stockDeductionStatus: 'Deducted',
      transactionType: 'Dispatch Deduction',
      previousStockBalance: 100,
      updatedStockBalance: 90,
      inventory: 'Inventory 1',
      createdAt: '2026-12-07T09:00:00Z',
    };

    const siblingUndeducted = {
      id: 209,
      fireId: 'ord-sibling-b',
      category: 'chocolate',
      role: 'Others',
      chocolate: '10 rs Dairy Milk',
      dispatchDate: '2026-12-07',
      status: 'Delivered',
      stockDeductionStatus: 'Pending',
    };
    const siblingDeducted = { ...siblingUndeducted, fireId: 'ord-sibling-a' };

    expect(resolveDeliveryStatusTransition(siblingUndeducted, 'In Process', [siblingTxn], todayStr).action).toBe(
      'revert_status_only'
    );
    expect(resolveDeliveryStatusTransition(siblingDeducted, 'In Process', [siblingTxn], todayStr).action).toBe(
      'reverse_deduction'
    );
  });
});

describe('Upcoming Stock Requirement Timeline Calculation', () => {
  const todayStr = '2026-12-07';

  it('computes user example: 10 rs Dairy Milk (Available 41, Demand 50 on Dec 12) -> Needed within the next 5 days', () => {
    const timeline = calculateStockRequirementTimeline(
      41,
      [{ date: '2026-12-12', quantity: 50 }],
      todayStr
    );

    expect(timeline.requiredStock).toBe(9);
    expect(timeline.shortageDate).toBe('2026-12-12');
    expect(timeline.daysUntilNeeded).toBe(5);
    expect(timeline.timeframeLabel).toBe('Needed within the next 5 days');
    expect(timeline.dateSubtext).toBe('By 12 Dec');
    expect(timeline.urgency).toBe('soon');

    // End-to-end verification through calculateDateWiseInventory
    const dynamicInventory = ['10 rs dairy milk'];
    const logs: InventoryLogItem[] = [
      {
        date: '2026-12-01',
        chocolate: '10 rs Dairy Milk',
        boxCount: 1,
        itemsPerBox: 41,
        totalChocolates: 41,
        inventory: 'Inventory 1',
      },
    ];
    const futureOrder = {
      id: 501,
      fireId: 'future-dm-12dec',
      chocolate: '10 rs Dairy Milk',
      count: '50',
      dispatchDate: '2026-12-12',
      status: 'In Process',
      inventory: 'Inventory 1',
    };

    const summary = calculateDateWiseInventory(
      dynamicInventory,
      logs,
      [futureOrder],
      [],
      'Inventory 1',
      todayStr
    );
    const metrics = summary.chocolates['10 rs dairy milk'];
    expect(metrics.availableStock).toBe(41);
    expect(metrics.futureScheduled).toBe(50);
    expect(metrics.requirementTimeline?.requiredStock).toBe(9);
    expect(metrics.requirementTimeline?.timeframeLabel).toBe('Needed within the next 5 days');
    expect(metrics.requirementTimeline?.dateSubtext).toBe('By 12 Dec');
  });

  it('identifies the exact first shortage date across staggered future dispatches', () => {
    // Available: 41; Dec 9 uses 20 (remaining 21), Dec 12 uses 30 (cumulative 50 > 41 => shortage on Dec 12)
    const timeline = calculateStockRequirementTimeline(
      41,
      [
        { date: '2026-12-12', quantity: 30 },
        { date: '2026-12-09', quantity: 20 },
      ],
      todayStr
    );

    expect(timeline.requiredStock).toBe(9);
    expect(timeline.shortageDate).toBe('2026-12-12');
    expect(timeline.daysUntilNeeded).toBe(5);
    expect(timeline.timeframeLabel).toBe('Needed within the next 5 days');
    expect(timeline.dateSubtext).toBe('By 12 Dec');
  });

  it('handles critical multi-date shortage range and 1-day phrasing accurately', () => {
    const multiDate = calculateStockRequirementTimeline(
      10,
      [
        { date: '2026-12-09', quantity: 20 },
        { date: '2026-12-15', quantity: 30 },
      ],
      todayStr
    );
    expect(multiDate.daysUntilNeeded).toBe(2);
    expect(multiDate.urgency).toBe('critical');
    expect(multiDate.timeframeLabel).toBe('Needed within the next 2 days');
    expect(multiDate.dateSubtext).toBe('By 9 Dec • Till 15 Dec');

    const oneDay = calculateStockRequirementTimeline(
      0,
      [{ date: '2026-12-08', quantity: 25 }],
      todayStr
    );
    expect(oneDay.daysUntilNeeded).toBe(1);
    expect(oneDay.timeframeLabel).toBe('Needed within 1 day');
    expect(oneDay.dateSubtext).toBe('By 8 Dec');
  });

  it('handles sufficient stock, zero future demand, negative stock deficit, and cross-year dates', () => {
    const sufficient = calculateStockRequirementTimeline(
      100,
      [{ date: '2026-12-12', quantity: 40 }],
      todayStr
    );
    expect(sufficient.requiredStock).toBe(0);
    expect(sufficient.urgency).toBe('sufficient');
    expect(sufficient.timeframeLabel).toBe('Stock sufficient');
    expect(sufficient.dateSubtext).toBe('Next dispatch: 12 Dec');

    const noDemand = calculateStockRequirementTimeline(20, [], todayStr);
    expect(noDemand.requiredStock).toBe(0);
    expect(noDemand.urgency).toBe('none');
    expect(noDemand.timeframeLabel).toBe('No upcoming demand');
    expect(noDemand.dateSubtext).toBe('');

    const negativeImmediate = calculateStockRequirementTimeline(-5, [], todayStr);
    expect(negativeImmediate.requiredStock).toBe(5);
    expect(negativeImmediate.daysUntilNeeded).toBe(0);
    expect(negativeImmediate.urgency).toBe('critical');
    expect(negativeImmediate.timeframeLabel).toBe('Needed immediately');
    expect(negativeImmediate.dateSubtext).toBe('Current stock deficit');

    const crossYear = calculateStockRequirementTimeline(
      0,
      [{ date: '2027-01-10', quantity: 15 }],
      todayStr
    );
    expect(crossYear.daysUntilNeeded).toBe(34);
    expect(crossYear.timeframeLabel).toBe('Needed within the next 34 days');
    expect(crossYear.dateSubtext).toBe('By 10 Jan 2027');
    expect(crossYear.urgency).toBe('upcoming');
  });
});
