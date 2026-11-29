/**
 * Phase 0 Security Test Specification for SUPER GROWER NURSERY Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-user PII profile read',
    path: '/users/victim-uid',
    operation: 'get',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email user write',
    path: '/users/attacker-uid',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: false },
    payload: {
      uid: 'attacker-uid',
      displayName: 'Unverified',
      email: 'attacker@example.com',
      photoURL: '',
      seeded: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow field injection on user profile',
    path: '/users/attacker-uid',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker-uid',
      displayName: 'Attacker',
      email: 'attacker@example.com',
      photoURL: '',
      seeded: false,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Orphan catalog write without parent user workspace',
    path: '/users/no-parent-uid/catalog/cat-1',
    operation: 'create',
    auth: { uid: 'no-parent-uid', email: 'orphan@example.com', email_verified: true },
    payload: {
      id: 'cat-1',
      ownerId: 'no-parent-uid',
      name: 'Areca Palm',
      category: 'Plants',
      unit: 'Nos',
      rate: 450,
      gstRate: 0,
      hsn: '060290',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Document ID path poisoning',
    path: '/users/attacker-uid/catalog/bad$id!!',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'bad$id!!',
      ownerId: 'attacker-uid',
      name: 'Bad ID',
      category: 'Plants',
      unit: 'Nos',
      rate: 100,
      gstRate: 0,
      hsn: '060290',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Invalid GST slab and negative rate on catalog item',
    path: '/users/attacker-uid/catalog/cat-bad-gst',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'cat-bad-gst',
      ownerId: 'attacker-uid',
      name: 'Invalid Tax Item',
      category: 'Tools',
      unit: 'Nos',
      rate: -50,
      gstRate: 28,
      hsn: '820150',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Spoofed ownerId on catalog create',
    path: '/users/attacker-uid/catalog/cat-spoof',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'cat-spoof',
      ownerId: 'victim-uid',
      name: 'Spoofed Owner',
      category: 'Plants',
      unit: 'Nos',
      rate: 200,
      gstRate: 0,
      hsn: '060290',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Array element type poisoning on document items',
    path: '/users/attacker-uid/documents/doc-bad-arr',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'doc-bad-arr',
      ownerId: 'attacker-uid',
      docNumber: 'QT-2026-099',
      type: 'QUOTATION',
      status: 'Draft',
      paymentMode: '',
      convertedInvoiceId: '',
      convertedInvoiceNumber: '',
      sourceQuoteNumber: '',
      date: '2026-11-29',
      validUntilOrDueDate: '2026-12-14',
      customer: { name: 'Client', phone: '', address: '', gstin: '' },
      items: ['not-a-map'],
      overallDiscountPercent: 0,
      transportCharges: 0,
      notes: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Cross-user list query on victim documents',
    path: '/users/victim-uid/documents',
    operation: 'list',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-atomic quote conversion without invoice doc',
    path: '/users/attacker-uid/documents/doc-qt-001',
    operation: 'update',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      status: 'Converted',
      convertedInvoiceId: 'doc-inv-missing',
      convertedInvoiceNumber: 'INV-2026-999',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state bypass on already Converted quote',
    path: '/users/attacker-uid/documents/doc-qt-converted',
    operation: 'update',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      notes: 'Tampered after conversion',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value poisoning and ghost field on invoice payment update',
    path: '/users/attacker-uid/documents/doc-inv-001',
    operation: 'update',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      status: 'Paid',
      paymentMode: 'Crypto',
      ghostField: true,
    },
    expected: 'PERMISSION_DENIED',
  },
];
