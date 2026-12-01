import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBusinessMetricSeries,
  getAvailableBusinessMetrics,
  resolvePresetDateRange,
  type DashboardMetricsDataset,
} from '../src/lib/dashboard/business-metrics-core.ts';

const EMPTY_DATA: DashboardMetricsDataset = {
  invoices: [],
  expenses: [],
  orders: [],
  contacts: [],
  deals: [],
  crmActivities: [],
};

describe('Dashboard Dynamic Business Metrics', () => {
  it('filters available metrics strictly by active workspace modules', () => {
    assert.deepEqual(getAvailableBusinessMetrics([]), []);
    assert.deepEqual(
      getAvailableBusinessMetrics(['crm']).map((m) => m.id),
      ['customers', 'sales_activity']
    );
    assert.deepEqual(
      getAvailableBusinessMetrics(['erp']).map((m) => m.id),
      ['revenue', 'expenses', 'orders']
    );
    assert.equal(getAvailableBusinessMetrics(['crm', 'erp']).length, 5);
  });

  it('aggregates revenue excluding draft/void invoices and omits comparison without prior records', () => {
    const dataset: DashboardMetricsDataset = {
      ...EMPTY_DATA,
      invoices: [
        {
          id: 'inv-1',
          status: 'paid',
          issueDate: '2026-11-10',
          totalAmount: 1500,
          paidAmount: 1500,
          createdAt: new Date('2026-11-10T10:00:00Z'),
        },
        {
          id: 'inv-2',
          status: 'draft',
          issueDate: '2026-11-10',
          totalAmount: 9000,
          paidAmount: 0,
          createdAt: new Date('2026-11-10T11:00:00Z'),
        },
        {
          id: 'inv-3',
          status: 'cancelled',
          issueDate: '2026-11-11',
          totalAmount: 5000,
          paidAmount: 0,
          createdAt: new Date('2026-11-11T09:00:00Z'),
        },
        {
          id: 'inv-4',
          status: 'sent',
          issueDate: '2026-11-12',
          totalAmount: 500,
          paidAmount: 0,
          createdAt: new Date('2026-11-12T12:00:00Z'),
        },
      ],
    };

    const result = buildBusinessMetricSeries({
      metric: 'revenue',
      granularity: 'daily',
      dateRange: { preset: 'custom', startDate: '2026-11-08', endDate: '2026-11-14' },
      dataset,
      timezone: 'UTC',
    });

    assert.equal(result.hasData, true);
    assert.equal(result.totalValue, 2000);
    assert.equal(result.totalCount, 2);
    assert.equal(result.previousTotalValue, null);
    assert.equal(result.deltaPercent, null);
    assert.equal(result.points.length, 7);
    assert.equal(result.points.find((p) => p.key === '2026-11-10')?.value, 1500);
    assert.equal(result.points.find((p) => p.key === '2026-11-12')?.value, 500);
    assert.ok(result.points.every((p) => p.previousValue === null));
  });

  it('computes real previous-period comparison when prior records exist', () => {
    const dataset: DashboardMetricsDataset = {
      ...EMPTY_DATA,
      expenses: [
        // Prior 7d: Nov 1 - Nov 7
        {
          id: 'exp-prev',
          status: 'approved',
          expenseDate: '2026-11-03',
          totalAmount: 400,
          createdAt: new Date('2026-11-03T10:00:00Z'),
        },
        // Rejected should be ignored
        {
          id: 'exp-rej',
          status: 'rejected',
          expenseDate: '2026-11-09',
          totalAmount: 999,
          createdAt: new Date('2026-11-09T10:00:00Z'),
        },
        // Current 7d: Nov 8 - Nov 14
        {
          id: 'exp-cur',
          status: 'paid',
          expenseDate: '2026-11-10',
          totalAmount: 500,
          createdAt: new Date('2026-11-10T10:00:00Z'),
        },
      ],
    };

    const result = buildBusinessMetricSeries({
      metric: 'expenses',
      granularity: 'daily',
      dateRange: { preset: '7d', startDate: '2026-11-08', endDate: '2026-11-14' },
      dataset,
      timezone: 'UTC',
    });

    assert.equal(result.totalValue, 500);
    assert.equal(result.previousTotalValue, 400);
    assert.equal(result.deltaPercent, 25);
    // Nov 3 is index 2 of Nov 1..7, aligned with Nov 10 (index 2 of Nov 8..14)
    assert.equal(result.points[2].value, 500);
    assert.equal(result.points[2].previousValue, 400);
  });

  it('handles timezone conversion and hourly sufficiency accurately for intra-day orders', () => {
    const dataset: DashboardMetricsDataset = {
      ...EMPTY_DATA,
      orders: [
        {
          id: 'ord-1',
          status: 'confirmed',
          totalAmount: 100,
          // 2026-11-14T20:00:00Z => 2026-11-15 01:30 in Asia/Kolkata (+05:30)
          createdAt: new Date('2026-11-14T20:00:00Z'),
        },
        {
          id: 'ord-2',
          status: 'fulfilled',
          totalAmount: 250,
          // 2026-11-15T05:15:00Z => 2026-11-15 10:45 in Asia/Kolkata (+05:30)
          createdAt: new Date('2026-11-15T05:15:00Z'),
        },
        {
          id: 'ord-cancelled',
          status: 'cancelled',
          totalAmount: 500,
          createdAt: new Date('2026-11-15T06:00:00Z'),
        },
      ],
    };

    const result = buildBusinessMetricSeries({
      metric: 'orders',
      granularity: 'hourly',
      dateRange: { preset: 'today', startDate: '2026-11-15', endDate: '2026-11-15' },
      dataset,
      timezone: 'Asia/Kolkata',
    });

    assert.equal(result.hourlySufficient, true);
    assert.equal(result.totalValue, 2);
    assert.equal(result.points.length, 24);
    assert.equal(result.points.find((p) => p.key === '2026-11-15T01')?.value, 1);
    assert.equal(result.points.find((p) => p.key === '2026-11-15T10')?.value, 1);
  });

  it('aggregates weekly and monthly customers & sales_activity cleanly', () => {
    const dataset: DashboardMetricsDataset = {
      ...EMPTY_DATA,
      contacts: [
        { id: 'c1', status: 'active', createdAt: new Date('2026-10-05T09:00:00Z') },
        { id: 'c2', status: 'active', createdAt: new Date('2026-11-12T09:00:00Z') },
      ],
      deals: [
        { id: 'd1', status: 'open', value: 1200, createdAt: new Date('2026-11-10T10:00:00Z') },
      ],
      crmActivities: [
        {
          id: 'a1',
          activityType: 'call',
          occurredAt: new Date('2026-11-11T15:00:00Z'),
          createdAt: new Date('2026-11-11T15:00:00Z'),
        },
      ],
    };

    const monthlyCustomers = buildBusinessMetricSeries({
      metric: 'customers',
      granularity: 'monthly',
      dateRange: resolvePresetDateRange(
        'custom',
        new Date('2026-11-20T00:00:00Z'),
        'UTC',
        { startDate: '2026-10-01', endDate: '2026-11-30' }
      ),
      dataset,
      timezone: 'UTC',
    });

    assert.equal(monthlyCustomers.points.length, 2);
    assert.equal(monthlyCustomers.points[0].key, '2026-10');
    assert.equal(monthlyCustomers.points[0].value, 1);
    assert.equal(monthlyCustomers.points[1].key, '2026-11');
    assert.equal(monthlyCustomers.points[1].value, 1);

    const weeklySales = buildBusinessMetricSeries({
      metric: 'sales_activity',
      granularity: 'weekly',
      dateRange: { preset: 'custom', startDate: '2026-11-09', endDate: '2026-11-15' },
      dataset,
      timezone: 'UTC',
    });

    assert.equal(weeklySales.totalValue, 2);
    assert.equal(weeklySales.points.length, 1);
    assert.equal(weeklySales.points[0].meta, '1 deal · 1 activity');
  });
});
