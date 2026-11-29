import { CatalogItem, GSTRate, NurseryDocument } from '../types';
import { BUSINESS_PROFILE } from '../data/initialData';
import { calculateDocumentTotals, formatDisplayDate, formatINR } from '../utils/formatters';

export interface AiQuoteDraftResult {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  recommendationSummary: string;
  suggestedTransportCharges: number;
  matchedCatalogItems: {
    catalogItemId: string;
    quantity: number;
    reason?: string;
  }[];
  customItems: {
    name: string;
    unit: string;
    quantity: number;
    rate: number;
    gstRate: GSTRate;
  }[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : `AI request failed (${res.status}). Please try again.`
    );
  }
  return data as T;
}

export async function requestAiQuoteDraft(params: {
  message: string;
  imageBase64?: string;
  imageMimeType?: string;
  catalog: CatalogItem[];
}): Promise<AiQuoteDraftResult> {
  return postJson<AiQuoteDraftResult>('/api/ai/draft-quote', {
    message: params.message,
    imageBase64: params.imageBase64,
    imageMimeType: params.imageMimeType,
    catalog: params.catalog.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      unit: c.unit,
      rate: c.rate,
      gstRate: c.gstRate,
    })),
  });
}

export async function requestAiCareGuide(doc: NurseryDocument): Promise<string> {
  const data = await postJson<{ text: string }>('/api/ai/care-guide', {
    customerName: doc.customer.name,
    items: doc.items.map((i) => ({
      name: i.name,
      category: i.category,
      quantity: i.quantity,
      unit: i.unit,
    })),
  });
  return data.text;
}

export async function requestAiFollowUp(doc: NurseryDocument): Promise<string> {
  const totals = calculateDocumentTotals(
    doc.items,
    doc.overallDiscountPercent,
    doc.transportCharges
  );
  const data = await postJson<{ text: string }>('/api/ai/followup', {
    docNumber: doc.docNumber,
    docType: doc.type,
    status: doc.status,
    customerName: doc.customer.name,
    grandTotalFormatted: formatINR(totals.grandTotal),
    validUntilOrDueDate: formatDisplayDate(doc.validUntilOrDueDate),
    itemNames: doc.items.map((i) => i.name),
    upiId: BUSINESS_PROFILE.upiId,
    nurseryPhone: BUSINESS_PROFILE.phone,
  });
  return data.text;
}
