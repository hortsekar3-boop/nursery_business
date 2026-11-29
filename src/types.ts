export type ProductCategory = 'Plants' | 'Pots' | 'Fertilizers' | 'Tools' | 'Services';

export type GSTRate = 0 | 5 | 12 | 18;

export type DocumentType = 'QUOTATION' | 'INVOICE';

export type QuoteStatus = 'Draft' | 'Sent' | 'Accepted' | 'Converted';
export type InvoiceStatus = 'Unpaid' | 'Paid';
export type DocumentStatus = QuoteStatus | InvoiceStatus;

export type PaymentMode = 'UPI' | 'Cash' | 'Bank Transfer';

export type TabKey = 'dashboard' | 'builder' | 'records' | 'catalog';

export interface CatalogItem {
  id: string;
  name: string;
  category: Exclude<ProductCategory, 'Services'>;
  unit: string;
  rate: number;
  gstRate: GSTRate;
  hsn: string;
}

export interface LineItem {
  id: string;
  catalogItemId?: string;
  name: string;
  category: ProductCategory;
  hsn: string;
  unit: string;
  quantity: number;
  rate: number;
  discountPercent: number;
  gstRate: GSTRate;
  isCustom?: boolean;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  address: string;
  gstin: string;
}

export interface NurseryDocument {
  id: string;
  docNumber: string;
  type: DocumentType;
  status: DocumentStatus;
  paymentMode?: PaymentMode;
  convertedInvoiceId?: string;
  convertedInvoiceNumber?: string;
  sourceQuoteNumber?: string;
  date: string; // YYYY-MM-DD
  validUntilOrDueDate: string; // YYYY-MM-DD
  customer: CustomerDetails;
  items: LineItem[];
  overallDiscountPercent: number;
  transportCharges: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaxSlabSummary {
  gstRate: GSTRate;
  taxableValue: number;
  cgst: number;
  sgst: number;
  totalTax: number;
}

export interface DocumentTotals {
  grossSubtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscounts: number;
  overallDiscountAmount: number;
  taxableSubtotal: number;
  totalCgst: number;
  totalSgst: number;
  totalGst: number;
  transportCharges: number;
  grandTotalBeforeRound: number;
  roundOff: number;
  grandTotal: number;
  taxSlabs: TaxSlabSummary[];
}

export interface NurseryBusinessProfile {
  name: string;
  tagline: string;
  addressLine1: string;
  addressLine2: string;
  phone: string;
  email: string;
  gstin: string;
  upiId: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
}
