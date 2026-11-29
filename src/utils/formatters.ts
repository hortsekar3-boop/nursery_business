import {
  DocumentTotals,
  DocumentType,
  GSTRate,
  LineItem,
  NurseryBusinessProfile,
  NurseryDocument,
  TaxSlabSummary,
} from '../types';

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatINRNumber(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dateObj.getTime())) return isoDate;
  return dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  const base =
    parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateLineItem(item: LineItem) {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);
  const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
  const gstPct = Number(item.gstRate) || 0;

  const gross = qty * rate;
  const discountAmount = (gross * discPct) / 100;
  const taxable = gross - discountAmount;
  const gstAmount = (taxable * gstPct) / 100;
  const lineTotal = taxable + gstAmount;

  return {
    gross,
    discountAmount,
    taxable,
    gstAmount,
    cgst: gstAmount / 2,
    sgst: gstAmount / 2,
    lineTotal,
  };
}

export function calculateDocumentTotals(
  items: LineItem[],
  overallDiscountPercent = 0,
  transportCharges = 0
): DocumentTotals {
  const safeOverallDisc = Math.min(100, Math.max(0, Number(overallDiscountPercent) || 0));
  const safeTransport = Math.max(0, Number(transportCharges) || 0);

  let grossSubtotal = 0;
  let itemDiscountTotal = 0;
  let subtotalAfterItemDiscounts = 0;

  const slabMap = new Map<GSTRate, TaxSlabSummary>();

  for (const item of items) {
    const calc = calculateLineItem(item);
    grossSubtotal += calc.gross;
    itemDiscountTotal += calc.discountAmount;
    subtotalAfterItemDiscounts += calc.taxable;

    // Apply proportional overall discount before GST calculation
    const lineTaxableAfterOverall = calc.taxable * (1 - safeOverallDisc / 100);
    const lineGst = (lineTaxableAfterOverall * item.gstRate) / 100;
    const lineCgst = lineGst / 2;
    const lineSgst = lineGst / 2;

    const existing = slabMap.get(item.gstRate);
    if (existing) {
      existing.taxableValue += lineTaxableAfterOverall;
      existing.cgst += lineCgst;
      existing.sgst += lineSgst;
      existing.totalTax += lineGst;
    } else {
      slabMap.set(item.gstRate, {
        gstRate: item.gstRate,
        taxableValue: lineTaxableAfterOverall,
        cgst: lineCgst,
        sgst: lineSgst,
        totalTax: lineGst,
      });
    }
  }

  const overallDiscountAmount = (subtotalAfterItemDiscounts * safeOverallDisc) / 100;
  const taxableSubtotal = subtotalAfterItemDiscounts - overallDiscountAmount;

  const taxSlabs = Array.from(slabMap.values()).sort((a, b) => a.gstRate - b.gstRate);
  const totalCgst = taxSlabs.reduce((sum, s) => sum + s.cgst, 0);
  const totalSgst = taxSlabs.reduce((sum, s) => sum + s.sgst, 0);
  const totalGst = totalCgst + totalSgst;

  const grandTotalBeforeRound = taxableSubtotal + totalGst + safeTransport;
  const grandTotal = Math.round(grandTotalBeforeRound);
  const roundOff = grandTotal - grandTotalBeforeRound;

  return {
    grossSubtotal,
    itemDiscountTotal,
    subtotalAfterItemDiscounts,
    overallDiscountAmount,
    taxableSubtotal,
    totalCgst,
    totalSgst,
    totalGst,
    transportCharges: safeTransport,
    grandTotalBeforeRound,
    roundOff,
    grandTotal,
    taxSlabs,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitToWords(num: number): string {
  if (num === 0) return '';
  if (num < 20) return ONES[num];
  const t = Math.floor(num / 10);
  const o = num % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitToWords(num: number): string {
  const h = Math.floor(num / 100);
  const rem = num % 100;
  if (h && rem) return `${ONES[h]} Hundred ${twoDigitToWords(rem)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigitToWords(rem);
}

export function amountToIndianWords(amount: number): string {
  const rounded = Math.max(0, Math.round(amount));
  if (rounded === 0) return 'Rupees Zero Only';

  let n = rounded;
  const parts: string[] = [];

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore > 0) {
    parts.push(`${crore > 99 ? threeDigitToWords(crore) : twoDigitToWords(crore)} Crore`);
  }

  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh > 0) {
    parts.push(`${twoDigitToWords(lakh)} Lakh`);
  }

  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand > 0) {
    parts.push(`${twoDigitToWords(thousand)} Thousand`);
  }

  if (n > 0) {
    parts.push(threeDigitToWords(n));
  }

  return `Rupees ${parts.join(' ')} Only`;
}

export function getNextDocNumber(docs: NurseryDocument[], type: DocumentType): string {
  const prefix = type === 'QUOTATION' ? 'QT' : 'INV';
  const year = 2026;
  const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);

  let maxNum = 0;
  for (const doc of docs) {
    if (doc.type === type) {
      const match = doc.docNumber.match(regex);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (parsed > maxNum) maxNum = parsed;
      }
    }
  }

  return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateWhatsAppSummary(
  doc: NurseryDocument,
  profile: NurseryBusinessProfile
): string {
  const totals = calculateDocumentTotals(
    doc.items,
    doc.overallDiscountPercent,
    doc.transportCharges
  );
  const title = doc.type === 'QUOTATION' ? 'QUOTATION' : 'TAX INVOICE';
  const dateLabel = doc.type === 'QUOTATION' ? 'Valid Until' : 'Due Date';

  const lines: string[] = [
    `*${profile.name}*`,
    `${profile.addressLine1}, ${profile.addressLine2}`,
    `Phone: ${profile.phone} | GSTIN: ${profile.gstin}`,
    `────────────────────────`,
    `*${title}: ${doc.docNumber}*`,
    `Date: ${formatDisplayDate(doc.date)} | ${dateLabel}: ${formatDisplayDate(doc.validUntilOrDueDate)}`,
    `Status: ${doc.status}${doc.paymentMode ? ` (${doc.paymentMode})` : ''}`,
    ``,
    `*Customer:* ${doc.customer.name || 'Valued Client'}`,
  ];

  if (doc.customer.phone) lines.push(`Phone: ${doc.customer.phone}`);
  if (doc.customer.address) lines.push(`Site: ${doc.customer.address}`);
  if (doc.customer.gstin) lines.push(`GSTIN: ${doc.customer.gstin}`);

  lines.push(``, `*Items:*`);
  doc.items.forEach((item, idx) => {
    const calc = calculateLineItem(item);
    const gstText = item.gstRate > 0 ? ` (GST ${item.gstRate}%)` : ' (Exempt)';
    const discText = item.discountPercent > 0 ? ` [-${item.discountPercent}%]` : '';
    lines.push(
      `${idx + 1}. ${item.name} — ${item.quantity} ${item.unit} × ${formatINR(item.rate)}${discText}${gstText} = ${formatINR(calc.lineTotal, true)}`
    );
  });

  lines.push(`────────────────────────`);
  lines.push(`Taxable Subtotal: ${formatINR(totals.taxableSubtotal, true)}`);
  if (totals.overallDiscountAmount > 0) {
    lines.push(
      `Overall Discount (${doc.overallDiscountPercent}%): -${formatINR(totals.overallDiscountAmount, true)}`
    );
  }
  if (totals.totalGst > 0) {
    lines.push(`CGST: ${formatINR(totals.totalCgst, true)} | SGST: ${formatINR(totals.totalSgst, true)}`);
  }
  if (totals.transportCharges > 0) {
    lines.push(`Delivery / Transport: ${formatINR(totals.transportCharges, true)}`);
  }
  lines.push(`*Grand Total: ${formatINR(totals.grandTotal)}*`);
  lines.push(`_(${amountToIndianWords(totals.grandTotal)})_`);

  if (doc.type === 'INVOICE' && doc.status === 'Unpaid') {
    lines.push(``, `UPI Payment ID: ${profile.upiId}`);
  }
  if (doc.notes) {
    lines.push(``, `*Terms & Notes:* ${doc.notes}`);
  }

  return lines.join('\n');
}
