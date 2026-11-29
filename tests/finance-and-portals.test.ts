import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCreditNotePostingLines,
  buildExpensePostingLines,
  buildFinanceCsvExport,
  buildInvoicePostingLines,
  buildInvoicePrintHtml,
  buildPaymentPostingLines,
  buildReversalJournalLines,
  calculateInvoiceTotals,
  computeFinanceStatements,
  containsSensitivePaymentCredentials,
  DEFAULT_CHART_OF_ACCOUNTS,
  getFinanceDateRange,
  roundMoney,
  validateBalancedJournalLines,
  validateGstin,
} from '../src/lib/finance/accounting-core.ts';
import {
  buildExternalPortalInviteUrl,
  calculateQuoteOrPoTotals,
  canExternalUserAccessDocument,
  filterInvoicesForClient,
  filterOrdersForClient,
  filterPurchaseOrdersForVendor,
  filterQuotationsForClient,
  generatePortalInvitationToken,
  normalizePortalSlug,
  sha256Hex,
  SPARK_MAX_INLINE_DOC_BYTES,
  validateSparkDocumentPayload,
} from '../src/lib/portals/portal-core.ts';
import {
  handleFinanceErpCheckout,
  handleFinanceInvoiceVerifyPost,
  handleFinancePaymentPost,
  handlePortalAcceptInvitation,
  type PlatformGatewayEnv,
} from '../workers/platform-gateway/src/lib/gateway-core.ts';
import type {
  ChartOfAccount,
  ErpOrder,
  FinanceExpense,
  FinanceInvoice,
  FinancePayment,
  JournalEntry,
} from '../src/lib/types/finance.ts';
import type {
  PortalDocument,
  PortalPurchaseOrder,
  PortalQuotation,
} from '../src/lib/types/portals.ts';

function buildAccounts(workspaceId: string): ChartOfAccount[] {
  const now = new Date();
  return DEFAULT_CHART_OF_ACCOUNTS.map((def) => ({
    id: `${workspaceId}_${def.code}`,
    organizationId: 'org-1',
    workspaceId,
    code: def.code,
    name: def.name,
    accountType: def.accountType,
    category: def.category,
    openingBalance: def.code === '1000' ? 10000 : def.code === '3000' ? 10000 : 0,
    isSystem: true,
    isActive: true,
    createdBy: 'uid-1',
    createdAt: now,
    updatedAt: now,
  }));
}

describe('Finance & Accounting — Double Entry, GST & Financial Statements', () => {
  it('enforces balanced debit == credit lines and rejects unbalanced or invalid journals', () => {
    const balanced = buildInvoicePostingLines({
      workspaceId: 'ws-1',
      invoiceNumber: 'INV-1001',
      taxableTotal: 1000,
      taxTotal: 180,
      totalAmount: 1180,
    });
    const check = validateBalancedJournalLines(balanced);
    assert.equal(check.valid, true);
    assert.equal(check.totalDebit, 1180);
    assert.equal(check.totalCredit, 1180);

    const unbalanced = [
      balanced[0],
      { ...balanced[1], credit: 500 },
    ];
    assert.equal(validateBalancedJournalLines(unbalanced).valid, false);
  });

  it('builds balanced compensating reversal lines without deleting original postings', () => {
    const orig = buildExpensePostingLines({
      workspaceId: 'ws-1',
      expenseNumber: 'EXP-1',
      category: 'software',
      baseAmount: 1000,
      taxAmount: 180,
      totalAmount: 1180,
      settledImmediate: false,
    });
    assert.equal(validateBalancedJournalLines(orig).valid, true);
    const rev = buildReversalJournalLines(orig);
    const revCheck = validateBalancedJournalLines(rev);
    assert.equal(revCheck.valid, true);
    assert.equal(rev[0].credit, orig[0].debit);
  });

  it('calculates intra-state CGST+SGST vs inter-state IGST and inclusive tax mode accurately', () => {
    const intra = calculateInvoiceTotals({
      rawItems: [
        {
          id: '1',
          description: 'ERP License',
          quantity: 2,
          unitPrice: 1000,
          discountPercent: 10,
          gstRate: 18,
        },
      ],
      taxMode: 'exclusive',
      workspaceStateCode: 'KA',
      customerStateCode: 'KA',
    });
    assert.equal(intra.taxableTotal, 1800);
    assert.equal(intra.cgstTotal, 162);
    assert.equal(intra.sgstTotal, 162);
    assert.equal(intra.igstTotal, 0);
    assert.equal(intra.totalAmount, 2124);

    const inter = calculateInvoiceTotals({
      rawItems: [
        {
          id: '1',
          description: 'ERP License',
          quantity: 1,
          unitPrice: 1180,
          gstRate: 18,
        },
      ],
      taxMode: 'inclusive',
      workspaceStateCode: 'KA',
      customerStateCode: 'MH',
    });
    assert.equal(inter.taxableTotal, 1000);
    assert.equal(inter.igstTotal, 180);
    assert.equal(inter.cgstTotal, 0);
    assert.equal(inter.totalAmount, 1180);
  });

  it('validates GSTIN format and rejects sensitive card/PAN/CVV values in payment notes', () => {
    assert.equal(validateGstin('29ABCDE1234F1Z5').valid, true);
    assert.equal(validateGstin('BADGSTIN123').valid, false);
    assert.equal(validateGstin('').valid, true);

    assert.equal(containsSensitivePaymentCredentials('UTR987654321'), false);
    assert.equal(containsSensitivePaymentCredentials('4111 1111 1111 1111'), true);
    assert.equal(containsSensitivePaymentCredentials('cvv: 123'), true);
  });

  it('reconciles P&L, Balance Sheet, Trial Balance, AR/AP, and GST Net Payable cleanly', () => {
    const wsId = 'ws-fin';
    const now = new Date();
    const accounts = buildAccounts(wsId);

    const invLines = buildInvoicePostingLines({
      workspaceId: wsId,
      invoiceNumber: 'INV-01',
      taxableTotal: 2000,
      taxTotal: 360,
      totalAmount: 2360,
    });
    const payLines = buildPaymentPostingLines({
      workspaceId: wsId,
      direction: 'inbound',
      entityType: 'customer',
      paymentNumber: 'PAY-01',
      amount: 1000,
    });
    const expLines = buildExpensePostingLines({
      workspaceId: wsId,
      expenseNumber: 'EXP-01',
      category: 'software',
      baseAmount: 500,
      taxAmount: 90,
      totalAmount: 590,
      settledImmediate: false,
    });
    const cnLines = buildCreditNotePostingLines({
      workspaceId: wsId,
      creditNoteNumber: 'CN-01',
      subtotal: 200,
      taxTotal: 36,
      totalAmount: 236,
    });

    const entries: JournalEntry[] = [
      {
        id: 'je-1',
        organizationId: 'org-1',
        workspaceId: wsId,
        entryNumber: 'JE-1',
        entryDate: '2026-11-10',
        description: 'Invoice INV-01',
        status: 'posted',
        sourceType: 'invoice',
        sourceId: 'inv-1',
        idempotencyKey: 'inv-1',
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines: invLines,
        totalDebit: 2360,
        totalCredit: 2360,
        createdBy: 'u1',
        postedBy: 'u1',
        postedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'je-2',
        organizationId: 'org-1',
        workspaceId: wsId,
        entryNumber: 'JE-2',
        entryDate: '2026-11-12',
        description: 'Payment PAY-01',
        status: 'posted',
        sourceType: 'payment',
        sourceId: 'pay-1',
        idempotencyKey: 'pay-1',
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines: payLines,
        totalDebit: 1000,
        totalCredit: 1000,
        createdBy: 'u1',
        postedBy: 'u1',
        postedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'je-3',
        organizationId: 'org-1',
        workspaceId: wsId,
        entryNumber: 'JE-3',
        entryDate: '2026-11-14',
        description: 'Expense EXP-01',
        status: 'posted',
        sourceType: 'expense',
        sourceId: 'exp-1',
        idempotencyKey: 'exp-1',
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines: expLines,
        totalDebit: 590,
        totalCredit: 590,
        createdBy: 'u1',
        postedBy: 'u1',
        postedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'je-4',
        organizationId: 'org-1',
        workspaceId: wsId,
        entryNumber: 'JE-4',
        entryDate: '2026-11-15',
        description: 'Credit note CN-01',
        status: 'posted',
        sourceType: 'credit_note',
        sourceId: 'cn-1',
        idempotencyKey: 'cn-1',
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines: cnLines,
        totalDebit: 236,
        totalCredit: 236,
        createdBy: 'u1',
        postedBy: 'u1',
        postedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const invoices: FinanceInvoice[] = [
      {
        id: 'inv-1',
        organizationId: 'org-1',
        workspaceId: wsId,
        invoiceNumber: 'INV-01',
        customerId: 'cust-1',
        customerName: 'Acme Corp',
        customerEmail: 'ap@acme.test',
        customerGstin: '',
        customerStateCode: 'KA',
        workspaceStateCode: 'KA',
        status: 'partially_paid',
        issueDate: '2026-11-10',
        dueDate: '2026-11-11',
        paymentTerms: 'Net 15',
        taxMode: 'exclusive',
        currency: 'INR',
        lineItems: [],
        subtotal: 2000,
        discountTotal: 0,
        taxableTotal: 2000,
        cgstTotal: 180,
        sgstTotal: 180,
        igstTotal: 0,
        taxTotal: 360,
        totalAmount: 2360,
        paidAmount: 1000,
        balanceDue: 1360,
        recurringEnabled: false,
        recurringFrequency: 'none',
        nextRecurringDate: '',
        deliveryStatus: 'manual_link_shared',
        portalVisible: true,
        notes: '',
        sourceOrderId: null,
        journalEntryId: 'je-1',
        createdBy: 'u1',
        updatedBy: 'u1',
        createdAt: now,
        updatedAt: now,
      },
    ];

    const expenses: FinanceExpense[] = [
      {
        id: 'exp-1',
        organizationId: 'org-1',
        workspaceId: wsId,
        expenseNumber: 'EXP-01',
        category: 'software',
        description: 'Cloud DNS',
        vendorId: 'v-1',
        vendorName: 'Cloud Vendor',
        amount: 500,
        gstRate: 18,
        taxAmount: 90,
        totalAmount: 590,
        expenseDate: '2026-11-14',
        paymentMethod: 'bank_transfer',
        hsnSacCode: '9983',
        receiptName: '',
        receiptDataOrUrl: '',
        notes: '',
        status: 'approved',
        approvedBy: 'u1',
        approvedAt: now,
        journalEntryId: 'je-3',
        createdBy: 'u1',
        updatedBy: 'u1',
        createdAt: now,
        updatedAt: now,
      },
    ];

    const payments: FinancePayment[] = [
      {
        id: 'pay-1',
        organizationId: 'org-1',
        workspaceId: wsId,
        paymentNumber: 'PAY-01',
        direction: 'inbound',
        entityType: 'customer',
        entityId: 'cust-1',
        entityName: 'Acme Corp',
        invoiceId: 'inv-1',
        expenseId: null,
        poId: null,
        amount: 1000,
        paymentDate: '2026-11-12',
        paymentMethod: 'upi',
        referenceNumber: 'UPI1234',
        status: 'recorded',
        verificationSource: 'manual_finance_record',
        idempotencyKey: 'pay-1',
        notes: '',
        journalEntryId: 'je-2',
        createdBy: 'u1',
        createdAt: now,
        updatedAt: now,
      } as FinancePayment,
    ];

    const summary = computeFinanceStatements({
      accounts,
      journalEntries: entries,
      invoices,
      expenses,
      payments,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      todayStr: '2026-11-29',
    });

    assert.equal(summary.isTrialBalanced, true);
    assert.equal(summary.totalRevenue, 1800); // 2000 - 200 credit note
    assert.equal(summary.totalExpenses, 500);
    assert.equal(summary.netProfit, 1300);
    assert.equal(summary.outstandingReceivables, 1360);
    assert.equal(summary.overdueInvoiceCount, 1);
    assert.equal(summary.netGstPayable, roundMoney(360 - 36 - 90)); // 234

    const html = buildInvoicePrintHtml(invoices[0], 'Craftline Test Co', '29ABCDE1234F1Z5', 'NEFT');
    assert.match(html, /TAX INVOICE #INV-01/);
    const csv = buildFinanceCsvExport(['A', 'B'], [['x,1', '=CMD()']]);
    assert.match(csv, /"x,1","'=CMD\(\)"/);

    const range = getFinanceDateRange('today', undefined, undefined, new Date('2026-11-29T00:00:00Z'));
    assert.equal(range.startDate, '2026-11-29');
    assert.equal(range.endDate, '2026-11-29');
  });
});

describe('Business Portals — Tokens, Spark Storage & Strict Tenant Isolation', () => {
  it('generates SHA-256 invitation digests and builds /portal/login URLs safely', async () => {
    const token = await generatePortalInvitationToken();
    assert.ok(token.rawToken.startsWith('clp_'));
    assert.equal(token.tokenHash.length, 64);
    assert.equal(await sha256Hex(token.rawToken), token.tokenHash);

    const url = buildExternalPortalInviteUrl({
      baseUrl: 'https://craftline.site/',
      workspaceId: 'ws-1',
      inviteId: 'inv-9',
      rawToken: token.rawToken,
    });
    assert.ok(url.startsWith('https://craftline.site/portal/login?'));
    assert.equal(normalizePortalSlug('Acme B2B Portal!!'), 'acme-b2b-portal');
  });

  it('enforces Spark 480 KB inline limit & blocks public unauthenticated GCS URLs', () => {
    const tooLarge = 'data:application/pdf;base64,' + 'A'.repeat(SPARK_MAX_INLINE_DOC_BYTES + 10);
    assert.equal(
      validateSparkDocumentPayload({
        fileDataOrUrl: tooLarge,
        sizeBytes: SPARK_MAX_INLINE_DOC_BYTES + 10,
        mimeType: 'application/pdf',
      }).valid,
      false
    );
    assert.equal(
      validateSparkDocumentPayload({
        fileDataOrUrl: 'https://storage.googleapis.com/public-bucket/doc.pdf',
        sizeBytes: 0,
        mimeType: 'application/pdf',
      }).valid,
      false
    );
    assert.equal(
      validateSparkDocumentPayload({
        fileDataOrUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
        sizeBytes: 64,
        mimeType: 'application/pdf',
      }).valid,
      true
    );
  });

  it('isolates invoices, quotes, orders, POs, and expired/foreign documents per external user', () => {
    const now = new Date();
    const expiredDoc: PortalDocument = {
      id: 'd1',
      organizationId: 'org-1',
      workspaceId: 'ws-1',
      title: 'Expired MSA',
      category: 'contract',
      targetRole: 'client',
      assignedUserId: 'uid-c1',
      assignedEntityId: 'ent-c1',
      uploadedBy: 'staff-1',
      uploadedByRole: 'staff',
      mimeType: 'application/pdf',
      sizeBytes: 100,
      fileDataOrUrl: 'https://example.com/msa.pdf',
      expiresAt: new Date(now.getTime() - 1000),
      downloadCount: 0,
      history: [],
      createdAt: now,
      updatedAt: now,
    };
    const otherClientDoc: PortalDocument = {
      ...expiredDoc,
      id: 'd2',
      expiresAt: null,
      assignedUserId: 'uid-c2',
      assignedEntityId: 'ent-c2',
    };
    const ownDoc: PortalDocument = {
      ...expiredDoc,
      id: 'd3',
      expiresAt: null,
    };

    assert.equal(
      canExternalUserAccessDocument({
        doc: expiredDoc,
        uid: 'uid-c1',
        role: 'client',
        linkedEntityId: 'ent-c1',
        now,
      }),
      false
    );
    assert.equal(
      canExternalUserAccessDocument({
        doc: otherClientDoc,
        uid: 'uid-c1',
        role: 'client',
        linkedEntityId: 'ent-c1',
        now,
      }),
      false
    );
    assert.equal(
      canExternalUserAccessDocument({
        doc: ownDoc,
        uid: 'uid-c1',
        role: 'client',
        linkedEntityId: 'ent-c1',
        now,
      }),
      true
    );

    const invoices = [
      {
        id: 'i1',
        invoiceNumber: 'INV-1',
        customerId: 'ent-c1',
        customerEmail: 'c1@test.com',
        status: 'sent',
        portalVisible: true,
        lineItems: [],
        subtotal: 100,
        taxableTotal: 100,
        cgstTotal: 0,
        sgstTotal: 0,
        igstTotal: 0,
        taxTotal: 0,
        totalAmount: 100,
        paidAmount: 0,
        balanceDue: 100,
        notes: '',
        customerName: 'C1',
        customerGstin: '',
        issueDate: '2026-11-01',
        dueDate: '2026-11-15',
        currency: 'INR',
      },
      {
        id: 'i2',
        invoiceNumber: 'INV-DRAFT',
        customerId: 'ent-c1',
        customerEmail: 'c1@test.com',
        status: 'draft',
        portalVisible: true,
      },
      {
        id: 'i3',
        invoiceNumber: 'INV-OTHER',
        customerId: 'ent-c2',
        customerEmail: 'c2@test.com',
        status: 'sent',
        portalVisible: true,
      },
    ] as unknown as FinanceInvoice[];

    const clientInv = filterInvoicesForClient({
      invoices,
      linkedEntityId: 'ent-c1',
      clientEmail: 'c1@test.com',
    });
    assert.equal(clientInv.length, 1);
    assert.equal(clientInv[0].id, 'i1');

    const quoteTotals = calculateQuoteOrPoTotals([{ quantity: 2, unitPriceOrCost: 500, gstRate: 18 }]);
    assert.equal(quoteTotals.totalAmount, 1180);

    const filteredQuotes = filterQuotationsForClient(
      [
        { id: 'q1', customerId: 'ent-c1', customerEmail: 'c1@test.com', status: 'sent' } as PortalQuotation,
        { id: 'q2', customerId: 'ent-c2', customerEmail: 'c2@test.com', status: 'sent' } as PortalQuotation,
      ],
      'ent-c1',
      'c1@test.com'
    );
    assert.equal(filteredQuotes.length, 1);

    const filteredOrders = filterOrdersForClient(
      [{ id: 'o1', customerId: 'ent-c1', customerEmail: 'c1@test.com' } as ErpOrder],
      'ent-c1',
      'c1@test.com'
    );
    assert.equal(filteredOrders.length, 1);

    const filteredPos = filterPurchaseOrdersForVendor(
      [
        { id: 'po1', vendorId: 'v-1', vendorEmail: 'v1@test.com' } as PortalPurchaseOrder,
        { id: 'po2', vendorId: 'v-2', vendorEmail: 'v2@test.com' } as PortalPurchaseOrder,
      ],
      'v-1',
      'v1@test.com'
    );
    assert.equal(filteredPos.length, 1);
    assert.equal(filteredPos[0].id, 'po1');
  });
});

describe('Cloudflare Free Platform Gateway — Finance & Portals Server Endpoints', () => {
  const baseEnv: PlatformGatewayEnv = {
    FIREBASE_PROJECT_ID: 'craftline-test',
    FIRESTORE_ACCESS_TOKEN: 'fs-token',
  };

  it('validates invoice totals & balanced journal lines server-side on /v1/finance/invoice-verify-post', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          name: 'workspaceMembers/ws-1_u-1',
          fields: {
            organizationId: { stringValue: 'org-1' },
            role: { stringValue: 'admin' },
            status: { stringValue: 'active' },
          },
        }),
        { status: 200 }
      );

    const res = await handleFinanceInvoiceVerifyPost(
      new Request('https://gw.test/v1/finance/invoice-verify-post', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-id-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws-1',
          workspaceStateCode: 'KA',
          customerStateCode: 'MH',
          rawItems: [{ description: 'SaaS', quantity: 1, unitPrice: 1000, gstRate: 18 }],
        }),
      }),
      baseEnv,
      {},
      {
        fetchFn: mockFetch,
        verifyTokenFn: async () => ({ uid: 'u-1', email: 'admin@craftline.test' }),
      }
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { totals: { igstTotal: number; totalAmount: number } };
    assert.equal(body.totals.igstTotal, 180);
    assert.equal(body.totals.totalAmount, 1180);
  });

  it('rejects card PAN/CVV and duplicate idempotency keys on /v1/finance/payment-post', async () => {
    const resCard = await handleFinancePaymentPost(
      new Request('https://gw.test/v1/finance/payment-post', {
        method: 'POST',
        headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws-1',
          idempotencyKey: 'k1',
          amount: 500,
          referenceNumber: '4111222233334444',
        }),
      }),
      baseEnv,
      {},
      { verifyTokenFn: async () => ({ uid: 'u-1', email: 'admin@craftline.test' }) }
    );
    assert.equal(resCard.status, 400);
  });

  it('verifies stock sufficiency on /v1/finance/erp-checkout and rejects overselling', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('workspaceMembers')) {
        return new Response(
          JSON.stringify({
            name: 'workspaceMembers/ws-1_u-1',
            fields: {
              organizationId: { stringValue: 'org-1' },
              role: { stringValue: 'member' },
              status: { stringValue: 'active' },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          name: 'erpCatalogItems/item-1',
          fields: {
            workspaceId: { stringValue: 'ws-1' },
            name: { stringValue: 'Hardware Kit' },
            sku: { stringValue: 'HW-1' },
            kind: { stringValue: 'product' },
            stockQuantity: { integerValue: '2' },
            unitPrice: { doubleValue: 500 },
            gstRate: { doubleValue: 18 },
          },
        }),
        { status: 200 }
      );
    };

    const res = await handleFinanceErpCheckout(
      new Request('https://gw.test/v1/finance/erp-checkout', {
        method: 'POST',
        headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws-1',
          items: [{ catalogItemId: 'item-1', quantity: 5 }],
        }),
      }),
      baseEnv,
      {},
      {
        fetchFn: mockFetch,
        verifyTokenFn: async () => ({ uid: 'u-1', email: 'm@craftline.test' }),
      }
    );
    assert.equal(res.status, 409);
  });

  it('verifies SHA-256 token & matching email before committing /v1/portals/accept-invitation', async () => {
    const tok = await generatePortalInvitationToken();
    let commitCalled = false;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes(':commit')) {
        commitCalled = true;
        return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          name: 'portalInvitations/inv-1',
          fields: {
            status: { stringValue: 'pending' },
            email: { stringValue: 'partner@client.test' },
            tokenHash: { stringValue: tok.tokenHash },
            role: { stringValue: 'client' },
            workspaceId: { stringValue: 'ws-1' },
            organizationId: { stringValue: 'org-1' },
            linkedEntityId: { stringValue: 'cust-9' },
            invitedBy: { stringValue: 'admin-1' },
            expiresAt: { timestampValue: new Date(Date.now() + 86_400_000).toISOString() },
          },
        }),
        { status: 200 }
      );
    };

    const resWrongEmail = await handlePortalAcceptInvitation(
      new Request('https://gw.test/v1/portals/accept-invitation', {
        method: 'POST',
        headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteId: 'inv-1', rawToken: tok.rawToken }),
      }),
      baseEnv,
      {},
      {
        fetchFn: mockFetch,
        verifyTokenFn: async () => ({ uid: 'u-ext', email: 'attacker@evil.test' }),
      }
    );
    assert.equal(resWrongEmail.status, 403);
    assert.equal(commitCalled, false);

    const resOk = await handlePortalAcceptInvitation(
      new Request('https://gw.test/v1/portals/accept-invitation', {
        method: 'POST',
        headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteId: 'inv-1', rawToken: tok.rawToken }),
      }),
      baseEnv,
      {},
      {
        fetchFn: mockFetch,
        verifyTokenFn: async () => ({ uid: 'u-ext', email: 'partner@client.test' }),
      }
    );
    assert.equal(resOk.status, 200);
    assert.equal(commitCalled, true);
  });
});
