import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_CATALOG, INITIAL_DOCUMENTS } from '../data/initialData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CatalogItem,
  DocumentStatus,
  GSTRate,
  InvoiceStatus,
  LineItem,
  NurseryDocument,
  PaymentMode,
  ProductCategory,
} from '../types';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_GST_RATES: readonly GSTRate[] = [0, 5, 12, 18];
const VALID_CATALOG_CATEGORIES = ['Plants', 'Pots', 'Fertilizers', 'Tools'] as const;
const VALID_LINE_CATEGORIES = ['Plants', 'Pots', 'Fertilizers', 'Tools', 'Services'] as const;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned.length >= 1 && VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function clampString(val: string | null | undefined, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNumber(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeGstRate(val: number): GSTRate {
  return VALID_GST_RATES.includes(val as GSTRate) ? (val as GSTRate) : 0;
}

function sanitizeDateString(val: string): string {
  if (VALID_DATE_REGEX.test(val)) return val;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function sanitizeCatalogPayload(item: CatalogItem, userId: string) {
  const id = sanitizeId(item.id, 'cat');
  const category = (VALID_CATALOG_CATEGORIES as readonly string[]).includes(
    item.category
  )
    ? item.category
    : 'Plants';

  return {
    id,
    ownerId: userId,
    name: clampString(item.name, 160) || 'Nursery Item',
    category,
    unit: clampString(item.unit, 30) || 'Nos',
    rate: clampNumber(item.rate, 0, 10000000),
    gstRate: sanitizeGstRate(item.gstRate),
    hsn: clampString(item.hsn, 20),
  };
}

function sanitizeLineItem(item: LineItem, index: number): Record<string, unknown> {
  const category: ProductCategory = (
    VALID_LINE_CATEGORIES as readonly string[]
  ).includes(item.category)
    ? item.category
    : 'Plants';

  const base: Record<string, unknown> = {
    id: sanitizeId(item.id || `li-${index}`, 'li'),
    name: clampString(item.name, 200) || 'Line Item',
    category,
    hsn: clampString(item.hsn, 20),
    unit: clampString(item.unit, 30) || 'Nos',
    quantity: clampNumber(item.quantity, 1, 100000),
    rate: clampNumber(item.rate, 0, 10000000),
    discountPercent: clampNumber(item.discountPercent, 0, 100),
    gstRate: sanitizeGstRate(item.gstRate),
  };

  if (item.catalogItemId) {
    base.catalogItemId = clampString(item.catalogItemId, 128);
  }
  if (typeof item.isCustom === 'boolean') {
    base.isCustom = item.isCustom;
  }
  return base;
}

function sanitizeDocNumber(docNumber: string, type: 'QUOTATION' | 'INVOICE'): string {
  const prefix = type === 'QUOTATION' ? 'QT' : 'INV';
  const expectedRegex =
    type === 'QUOTATION' ? /^QT-[0-9]{4}-[0-9]{3,6}$/ : /^INV-[0-9]{4}-[0-9]{3,6}$/;
  const trimmed = clampString(docNumber, 32).toUpperCase();
  if (expectedRegex.test(trimmed)) return trimmed;
  return `${prefix}-2026-001`;
}

function sanitizeDocumentPayload(docData: NurseryDocument, userId: string) {
  const id = sanitizeId(docData.id, 'doc');
  const type = docData.type === 'INVOICE' ? 'INVOICE' : 'QUOTATION';
  const docNumber = sanitizeDocNumber(docData.docNumber, type);

  let status: DocumentStatus = docData.status;
  let paymentMode: '' | PaymentMode = '';

  if (type === 'QUOTATION') {
    if (!['Draft', 'Sent', 'Accepted', 'Converted'].includes(status)) {
      status = 'Draft';
    }
    paymentMode = '';
  } else {
    if (status === 'Paid') {
      paymentMode =
        docData.paymentMode &&
        ['UPI', 'Cash', 'Bank Transfer'].includes(docData.paymentMode)
          ? docData.paymentMode
          : 'UPI';
    } else {
      status = 'Unpaid';
      paymentMode = '';
    }
  }

  const boundedItems = docData.items
    .slice(0, 50)
    .map((li, idx) => sanitizeLineItem(li, idx));

  return {
    id,
    ownerId: userId,
    docNumber,
    type,
    status,
    paymentMode,
    convertedInvoiceId: clampString(docData.convertedInvoiceId, 128),
    convertedInvoiceNumber: clampString(docData.convertedInvoiceNumber, 32),
    sourceQuoteNumber: clampString(docData.sourceQuoteNumber, 32),
    date: sanitizeDateString(docData.date),
    validUntilOrDueDate: sanitizeDateString(docData.validUntilOrDueDate),
    customer: {
      name: clampString(docData.customer.name, 160) || 'Valued Client',
      phone: clampString(docData.customer.phone, 30),
      address: clampString(docData.customer.address, 400),
      gstin: clampString(docData.customer.gstin, 20).toUpperCase(),
    },
    items: boundedItems,
    overallDiscountPercent: clampNumber(docData.overallDiscountPercent, 0, 100),
    transportCharges: clampNumber(docData.transportCharges, 0, 1000000),
    notes: clampString(docData.notes, 1000),
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserWorkspaceAndSeed(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const displayName = clampString(user.displayName, 120);
  const email = clampString(user.email, 254);
  const photoURL = clampString(user.photoURL, 500);

  if (!snap.exists()) {
    try {
      const batch = writeBatch(db);
      batch.set(userRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        seeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const item of INITIAL_CATALOG) {
        const sanitized = sanitizeCatalogPayload(item, user.uid);
        const itemRef = doc(db, 'users', user.uid, 'catalog', sanitized.id);
        batch.set(itemRef, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const sampleDoc of INITIAL_DOCUMENTS) {
        const sanitized = sanitizeDocumentPayload(sampleDoc, user.uid);
        const docRef = doc(db, 'users', user.uid, 'documents', sanitized.id);
        batch.set(docRef, {
          ...sanitized,
          convertedInvoiceId: '',
          convertedInvoiceNumber: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
    return;
  }

  const existing = snap.data();
  if (existing.seeded === false) {
    try {
      const batch = writeBatch(db);
      for (const item of INITIAL_CATALOG) {
        const sanitized = sanitizeCatalogPayload(item, user.uid);
        const itemRef = doc(db, 'users', user.uid, 'catalog', sanitized.id);
        batch.set(itemRef, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const sampleDoc of INITIAL_DOCUMENTS) {
        const sanitized = sanitizeDocumentPayload(sampleDoc, user.uid);
        const docRef = doc(db, 'users', user.uid, 'documents', sanitized.id);
        batch.set(docRef, {
          ...sanitized,
          convertedInvoiceId: '',
          convertedInvoiceNumber: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userRef, {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
    return;
  }

  if (
    existing.displayName !== displayName ||
    existing.email !== email ||
    existing.photoURL !== photoURL
  ) {
    try {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }
}

export function subscribeCatalog(
  userId: string,
  onData: (items: CatalogItem[]) => void,
  onFatalError: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/catalog`;
  const q = query(
    collection(db, 'users', userId, 'catalog'),
    where('ownerId', '==', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CatalogItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          category: data.category as CatalogItem['category'],
          unit: String(data.unit ?? 'Nos'),
          rate: Number(data.rate ?? 0),
          gstRate: sanitizeGstRate(Number(data.gstRate ?? 0)),
          hsn: String(data.hsn ?? ''),
        };
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeDocuments(
  userId: string,
  onData: (docs: NurseryDocument[]) => void,
  onFatalError: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/documents`;
  const q = query(
    collection(db, 'users', userId, 'documents'),
    where('ownerId', '==', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: NurseryDocument[] = snapshot.docs.map((d) => {
        const data = d.data();
        const paymentMode =
          data.paymentMode && data.paymentMode !== ''
            ? (data.paymentMode as PaymentMode)
            : undefined;
        return {
          id: d.id,
          docNumber: String(data.docNumber ?? ''),
          type: data.type === 'INVOICE' ? 'INVOICE' : 'QUOTATION',
          status: data.status as DocumentStatus,
          paymentMode,
          convertedInvoiceId: data.convertedInvoiceId || undefined,
          convertedInvoiceNumber: data.convertedInvoiceNumber || undefined,
          sourceQuoteNumber: data.sourceQuoteNumber || undefined,
          date: String(data.date ?? ''),
          validUntilOrDueDate: String(data.validUntilOrDueDate ?? ''),
          customer: {
            name: String(data.customer?.name ?? ''),
            phone: String(data.customer?.phone ?? ''),
            address: String(data.customer?.address ?? ''),
            gstin: String(data.customer?.gstin ?? ''),
          },
          items: Array.isArray(data.items) ? (data.items as LineItem[]) : [],
          overallDiscountPercent: Number(data.overallDiscountPercent ?? 0),
          transportCharges: Number(data.transportCharges ?? 0),
          notes: String(data.notes ?? ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCatalogItemToCloud(
  userId: string,
  item: CatalogItem,
  isNew: boolean
): Promise<void> {
  const sanitized = sanitizeCatalogPayload(item, userId);
  const path = `users/${userId}/catalog/${sanitized.id}`;
  const ref = doc(db, 'users', userId, 'catalog', sanitized.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: sanitized.name,
        category: sanitized.category,
        unit: sanitized.unit,
        rate: sanitized.rate,
        gstRate: sanitized.gstRate,
        hsn: sanitized.hsn,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteCatalogItemFromCloud(
  userId: string,
  itemId: string
): Promise<void> {
  const path = `users/${userId}/catalog/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'catalog', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDocumentToCloud(
  userId: string,
  docData: NurseryDocument,
  isNew: boolean
): Promise<string> {
  const sanitized = sanitizeDocumentPayload(docData, userId);
  const path = `users/${userId}/documents/${sanitized.id}`;
  const ref = doc(db, 'users', userId, 'documents', sanitized.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        ...sanitized,
        convertedInvoiceId: '',
        convertedInvoiceNumber: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        docNumber: sanitized.docNumber,
        type: sanitized.type,
        status: sanitized.status,
        paymentMode: sanitized.paymentMode,
        date: sanitized.date,
        validUntilOrDueDate: sanitized.validUntilOrDueDate,
        customer: sanitized.customer,
        items: sanitized.items,
        overallDiscountPercent: sanitized.overallDiscountPercent,
        transportCharges: sanitized.transportCharges,
        notes: sanitized.notes,
        updatedAt: serverTimestamp(),
      });
    }
    return sanitized.id;
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function convertQuoteToInvoiceInCloud(
  userId: string,
  quote: NurseryDocument,
  newInvoice: NurseryDocument
): Promise<string> {
  const sanitizedInvoice = sanitizeDocumentPayload(newInvoice, userId);
  const invoicePath = `users/${userId}/documents/${sanitizedInvoice.id}`;
  const quoteRef = doc(db, 'users', userId, 'documents', quote.id);
  const invoiceRef = doc(db, 'users', userId, 'documents', sanitizedInvoice.id);

  try {
    const batch = writeBatch(db);
    batch.set(invoiceRef, {
      ...sanitizedInvoice,
      convertedInvoiceId: '',
      convertedInvoiceNumber: '',
      sourceQuoteNumber: clampString(quote.docNumber, 32),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(quoteRef, {
      status: 'Converted',
      convertedInvoiceId: sanitizedInvoice.id,
      convertedInvoiceNumber: sanitizedInvoice.docNumber,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return sanitizedInvoice.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invoicePath);
  }
}

export async function updateInvoicePaymentInCloud(
  userId: string,
  invoiceId: string,
  status: InvoiceStatus,
  paymentMode?: PaymentMode
): Promise<void> {
  const path = `users/${userId}/documents/${invoiceId}`;
  const ref = doc(db, 'users', userId, 'documents', invoiceId);
  const safeMode: '' | PaymentMode =
    status === 'Paid' ? (paymentMode ?? 'UPI') : '';

  try {
    await updateDoc(ref, {
      status,
      paymentMode: safeMode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentFromCloud(
  userId: string,
  docId: string
): Promise<void> {
  const path = `users/${userId}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
