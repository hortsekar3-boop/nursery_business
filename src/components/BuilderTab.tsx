import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Minus,
  Plus,
  Save,
  Search,
  Trash2,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_INVOICE_NOTES,
  DEFAULT_QUOTE_NOTES,
} from '../data/initialData';
import { AiQuoteDraftResult } from '../services/aiService';
import { AiQuoteSheet } from './AiQuoteSheet';
import {
  CatalogItem,
  DocumentStatus,
  DocumentType,
  GSTRate,
  LineItem,
  NurseryDocument,
  PaymentMode,
  ProductCategory,
} from '../types';
import {
  addDaysISO,
  amountToIndianWords,
  calculateDocumentTotals,
  calculateLineItem,
  formatINR,
  getNextDocNumber,
  getTodayISO,
} from '../utils/formatters';

interface BuilderTabProps {
  catalog: CatalogItem[];
  allDocuments: NurseryDocument[];
  editingDocument: NurseryDocument | null;
  initialType: DocumentType;
  prefillItem: CatalogItem | null;
  initialAiDraft: AiQuoteDraftResult | null;
  onClearPrefillItem: () => void;
  onClearAiDraft: () => void;
  onSaveDocument: (doc: NurseryDocument, openPreview: boolean) => void;
  onCancelEdit: () => void;
}

const CATEGORIES: ('All' | Exclude<ProductCategory, 'Services'>)[] = [
  'All',
  'Plants',
  'Pots',
  'Fertilizers',
  'Tools',
];

const GST_RATES: GSTRate[] = [0, 5, 12, 18];

function buildLineItemsFromAiDraft(
  draft: AiQuoteDraftResult,
  catalog: CatalogItem[]
): LineItem[] {
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const result: LineItem[] = [];
  const now = Date.now();

  for (let i = 0; i < draft.matchedCatalogItems.length; i++) {
    const m = draft.matchedCatalogItems[i];
    const cat = byId.get(m.catalogItemId);
    if (!cat) continue;
    result.push({
      id: `li-ai-${now}-${i}`,
      catalogItemId: cat.id,
      name: cat.name,
      category: cat.category,
      hsn: cat.hsn,
      unit: cat.unit,
      quantity: Math.max(1, Math.round(Number(m.quantity) || 1)),
      rate: cat.rate,
      discountPercent: 0,
      gstRate: cat.gstRate,
    });
  }

  for (let j = 0; j < draft.customItems.length; j++) {
    const ci = draft.customItems[j];
    const validGst: GSTRate = [0, 5, 12, 18].includes(ci.gstRate) ? ci.gstRate : 18;
    result.push({
      id: `li-aic-${now}-${j}`,
      name: ci.name.trim() || 'Landscaping Charge',
      category: 'Services',
      hsn: '998599',
      unit: ci.unit.trim() || 'Job',
      quantity: Math.max(1, Math.round(Number(ci.quantity) || 1)),
      rate: Math.max(0, Number(ci.rate) || 0),
      discountPercent: 0,
      gstRate: validGst,
      isCustom: true,
    });
  }

  return result.slice(0, 50);
}

export function BuilderTab({
  catalog,
  allDocuments,
  editingDocument,
  initialType,
  prefillItem,
  initialAiDraft,
  onClearPrefillItem,
  onClearAiDraft,
  onSaveDocument,
  onCancelEdit,
}: BuilderTabProps) {
  const isEditing = Boolean(editingDocument);

  const [docType, setDocType] = useState<DocumentType>(
    editingDocument?.type ?? initialType
  );
  const [status, setStatus] = useState<DocumentStatus>(
    editingDocument?.status ?? (initialType === 'QUOTATION' ? 'Draft' : 'Unpaid')
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    editingDocument?.paymentMode ?? 'UPI'
  );

  const today = getTodayISO();
  const [date, setDate] = useState<string>(editingDocument?.date ?? today);
  const [validUntilOrDueDate, setValidUntilOrDueDate] = useState<string>(
    editingDocument?.validUntilOrDueDate ??
      addDaysISO(today, initialType === 'QUOTATION' ? 15 : 7)
  );

  const [customerName, setCustomerName] = useState<string>(
    editingDocument?.customer.name ?? initialAiDraft?.customerName ?? ''
  );
  const [customerPhone, setCustomerPhone] = useState<string>(
    editingDocument?.customer.phone ?? initialAiDraft?.customerPhone ?? ''
  );
  const [customerAddress, setCustomerAddress] = useState<string>(
    editingDocument?.customer.address ?? initialAiDraft?.customerAddress ?? ''
  );
  const [customerGstin, setCustomerGstin] = useState<string>(
    editingDocument?.customer.gstin ?? ''
  );

  const [items, setItems] = useState<LineItem[]>(() => {
    if (editingDocument) return editingDocument.items;
    if (initialAiDraft) {
      return buildLineItemsFromAiDraft(initialAiDraft, catalog);
    }
    if (prefillItem) {
      return [
        {
          id: `li-${Date.now()}`,
          catalogItemId: prefillItem.id,
          name: prefillItem.name,
          category: prefillItem.category,
          hsn: prefillItem.hsn,
          unit: prefillItem.unit,
          quantity: 1,
          rate: prefillItem.rate,
          discountPercent: 0,
          gstRate: prefillItem.gstRate,
        },
      ];
    }
    return [];
  });

  useEffect(() => {
    if (prefillItem) {
      onClearPrefillItem();
    }
  }, [prefillItem, onClearPrefillItem]);

  useEffect(() => {
    if (initialAiDraft) {
      onClearAiDraft();
    }
  }, [initialAiDraft, onClearAiDraft]);

  const [overallDiscountPercent, setOverallDiscountPercent] = useState<number>(
    editingDocument?.overallDiscountPercent ?? 0
  );
  const [transportCharges, setTransportCharges] = useState<number>(
    editingDocument?.transportCharges ??
      Math.max(0, Number(initialAiDraft?.suggestedTransportCharges) || 0)
  );
  const [notes, setNotes] = useState<string>(
    editingDocument?.notes ??
      (initialType === 'QUOTATION' ? DEFAULT_QUOTE_NOTES : DEFAULT_INVOICE_NOTES)
  );
  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const [aiAdviceBanner, setAiAdviceBanner] = useState<string | null>(
    initialAiDraft?.recommendationSummary || null
  );

  // Catalog picker state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'All' | Exclude<ProductCategory, 'Services'>
  >('All');
  const [pickerExpanded, setPickerExpanded] = useState(true);

  // Custom line item form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('Job');
  const [customQty, setCustomQty] = useState(1);
  const [customRate, setCustomRate] = useState<number | ''>('');
  const [customGst, setCustomGst] = useState<GSTRate>(18);
  const [customHsn, setCustomHsn] = useState('998599');

  const [validationError, setValidationError] = useState<string | null>(null);

  const docNumber = useMemo(() => {
    if (editingDocument && editingDocument.type === docType) {
      return editingDocument.docNumber;
    }
    return getNextDocNumber(allDocuments, docType);
  }, [allDocuments, docType, editingDocument]);

  const handleToggleType = (nextType: DocumentType) => {
    if (nextType === docType) return;
    setDocType(nextType);
    if (!isEditing) {
      setStatus(nextType === 'QUOTATION' ? 'Draft' : 'Unpaid');
      setValidUntilOrDueDate(addDaysISO(date, nextType === 'QUOTATION' ? 15 : 7));
      if (notes === DEFAULT_QUOTE_NOTES || notes === DEFAULT_INVOICE_NOTES || !notes.trim()) {
        setNotes(nextType === 'QUOTATION' ? DEFAULT_QUOTE_NOTES : DEFAULT_INVOICE_NOTES);
      }
    } else {
      setStatus(nextType === 'QUOTATION' ? 'Draft' : 'Unpaid');
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter((item) => {
      const catMatch =
        selectedCategory === 'All' || item.category === selectedCategory;
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.hsn.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [catalog, catalogSearch, selectedCategory]);

  const addCatalogItem = (catItem: CatalogItem) => {
    setValidationError(null);
    setItems((prev) => {
      const existingIdx = prev.findIndex((li) => li.catalogItemId === catItem.id);
      if (existingIdx !== -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + 1,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          catalogItemId: catItem.id,
          name: catItem.name,
          category: catItem.category,
          hsn: catItem.hsn,
          unit: catItem.unit,
          quantity: 1,
          rate: catItem.rate,
          discountPercent: 0,
          gstRate: catItem.gstRate,
        },
      ];
    });
  };

  const handleAddCustomItem = () => {
    const trimmed = customName.trim();
    const numericRate = Number(customRate);
    if (!trimmed || !Number.isFinite(numericRate) || numericRate < 0) return;

    setValidationError(null);
    setItems((prev) => [
      ...prev,
      {
        id: `li-custom-${Date.now()}`,
        name: trimmed,
        category: 'Services',
        hsn: customHsn.trim() || '998599',
        unit: customUnit.trim() || 'Job',
        quantity: Math.max(1, Number(customQty) || 1),
        rate: numericRate,
        discountPercent: 0,
        gstRate: customGst,
        isCustom: true,
      },
    ]);
    setCustomName('');
    setCustomRate('');
    setCustomQty(1);
    setShowCustomForm(false);
  };

  const updateLineItem = (id: string, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const removeLineItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const totals = useMemo(
    () =>
      calculateDocumentTotals(items, overallDiscountPercent, transportCharges),
    [items, overallDiscountPercent, transportCharges]
  );

  const handleSubmit = (openPreview: boolean) => {
    if (!customerName.trim()) {
      setValidationError('Please enter a customer or client name.');
      return;
    }
    if (items.length === 0) {
      setValidationError('Please add at least one product or custom line item.');
      return;
    }
    if (items.length > 50) {
      setValidationError('A document can contain at most 50 line items.');
      return;
    }
    setValidationError(null);

    const nowIso = new Date().toISOString();
    const savedDoc: NurseryDocument = {
      id: editingDocument?.id ?? `doc-${Date.now()}`,
      docNumber,
      type: docType,
      status,
      paymentMode: docType === 'INVOICE' && status === 'Paid' ? paymentMode : undefined,
      convertedInvoiceId: editingDocument?.convertedInvoiceId,
      convertedInvoiceNumber: editingDocument?.convertedInvoiceNumber,
      sourceQuoteNumber: editingDocument?.sourceQuoteNumber,
      date,
      validUntilOrDueDate,
      customer: {
        name: customerName.trim(),
        phone: customerPhone.trim(),
        address: customerAddress.trim(),
        gstin: customerGstin.trim().toUpperCase(),
      },
      items,
      overallDiscountPercent: Math.min(100, Math.max(0, overallDiscountPercent || 0)),
      transportCharges: Math.max(0, transportCharges || 0),
      notes: notes.trim(),
      createdAt: editingDocument?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onSaveDocument(savedDoc, openPreview);
  };

  const qtyByCatalogId = useMemo(() => {
    const map = new Map<string, number>();
    for (const li of items) {
      if (li.catalogItemId) {
        map.set(li.catalogItemId, (map.get(li.catalogItemId) || 0) + li.quantity);
      }
    }
    return map;
  }, [items]);

  const handleApplyAiDraft = (draft: AiQuoteDraftResult) => {
    if (draft.customerName.trim()) setCustomerName(draft.customerName.trim());
    if (draft.customerPhone.trim()) setCustomerPhone(draft.customerPhone.trim());
    if (draft.customerAddress.trim()) setCustomerAddress(draft.customerAddress.trim());

    const draftItems = buildLineItemsFromAiDraft(draft, catalog);
    if (draftItems.length > 0) {
      setItems((prev) => [...prev, ...draftItems].slice(0, 50));
    }
    if (draft.suggestedTransportCharges > 0 && transportCharges === 0) {
      setTransportCharges(Math.round(draft.suggestedTransportCharges));
    }
    if (draft.recommendationSummary) {
      setAiAdviceBanner(draft.recommendationSummary);
    }
    setValidationError(null);
    setAiSheetOpen(false);
  };

  return (
    <div className="px-4 pt-4 pb-8 space-y-5">
      {/* Editing Banner */}
      {isEditing && editingDocument && (
        <div className="rounded-xl bg-[#FEF3C7]/70 border border-[#F59E0B]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#92400E]">
            Editing <span className="font-mono">{editingDocument.docNumber}</span>
          </p>
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-xs font-semibold text-[#92400E] underline underline-offset-2 cursor-pointer"
          >
            Start Fresh
          </button>
        </div>
      )}

      {/* AI Quick Fill Trigger */}
      <button
        type="button"
        onClick={() => setAiSheetOpen(true)}
        className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#E6F4EC] hover:bg-[#D8F3DC] border border-[#B7DEC4] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#1B4332] text-[#D8F3DC] flex items-center justify-center shrink-0">
            <Wand2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-xs font-bold text-[#1B4332]">
              AI Quick Fill from Text or Site Photo
            </p>
            <p className="text-[11px] text-[#2D6A4F] truncate">
              Paste a WhatsApp inquiry or garden photo to match catalog items
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-[#1B4332] whitespace-nowrap shrink-0">
          Open
        </span>
      </button>

      {aiAdviceBanner && (
        <div className="rounded-xl bg-white border border-[#CFE3D6] px-3.5 py-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#1B4332]">
              AI Landscaping Note
            </p>
            <p className="text-xs text-[#4C5E54] mt-0.5 leading-relaxed">
              {aiAdviceBanner}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAiAdviceBanner(null)}
            aria-label="Dismiss AI note"
            className="p-1 text-[#7D8E84] hover:text-[#14231B] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {aiSheetOpen && (
        <AiQuoteSheet
          catalog={catalog}
          onApplyDraft={handleApplyAiDraft}
          onClose={() => setAiSheetOpen(false)}
        />
      )}

      {/* Document Type Toggle + Auto Number */}
      <section className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#52635A]">
            Document Type
          </span>
          <span className="font-mono text-xs font-bold text-[#1B4332] bg-[#E6F4EC] px-2.5 py-1 rounded-lg">
            {docNumber}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EEF3F0] rounded-xl">
          <button
            type="button"
            onClick={() => handleToggleType('QUOTATION')}
            className={`min-h-[44px] rounded-lg text-xs font-display font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
              docType === 'QUOTATION'
                ? 'bg-[#D97706] text-white shadow-sm'
                : 'text-[#52635A] hover:text-[#14231B]'
            }`}
          >
            QUOTATION
          </button>
          <button
            type="button"
            onClick={() => handleToggleType('INVOICE')}
            className={`min-h-[44px] rounded-lg text-xs font-display font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
              docType === 'INVOICE'
                ? 'bg-[#1B4332] text-white shadow-sm'
                : 'text-[#52635A] hover:text-[#14231B]'
            }`}
          >
            TAX INVOICE
          </button>
        </div>

        {/* Status selector */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DocumentStatus)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
            >
              {docType === 'QUOTATION' ? (
                <>
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Accepted">Accepted</option>
                  {status === 'Converted' && <option value="Converted">Converted</option>}
                </>
              ) : (
                <>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Paid">Paid</option>
                </>
              )}
            </select>
          </div>

          {docType === 'INVOICE' && status === 'Paid' ? (
            <div>
              <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
                {docType === 'QUOTATION' ? 'Valid Until' : 'Due Date'}
              </label>
              <input
                type="date"
                value={validUntilOrDueDate}
                onChange={(e) => setValidUntilOrDueDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-medium text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>
          )}
        </div>
      </section>

      {/* Customer Details Form */}
      <section className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-3">
        <h2 className="font-display text-sm font-bold text-[#14231B]">
          Customer &amp; Site Details
        </h2>

        <div>
          <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
            Customer / Client Name *
          </label>
          <input
            type="text"
            maxLength={160}
            placeholder="e.g. Karthik Narayanan / Green Oaks Villa"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              if (validationError) setValidationError(null);
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-sm text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              maxLength={30}
              placeholder="+91 98400 00000"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Document Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
            />
          </div>
        </div>

        {docType === 'INVOICE' && status === 'Paid' && (
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={validUntilOrDueDate}
              onChange={(e) => setValidUntilOrDueDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
            />
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
            Site / Delivery Address
          </label>
          <textarea
            rows={2}
            maxLength={400}
            placeholder="Plot / Street, Locality, Chennai"
            value={customerAddress}
            onChange={(e) => setCustomerAddress(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F] resize-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
            Customer GSTIN <span className="font-normal text-[#8A9A91]">(Optional)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. 33AABCU9603R1ZM"
            value={customerGstin}
            onChange={(e) => setCustomerGstin(e.target.value)}
            maxLength={15}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] font-mono text-xs uppercase text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
          />
        </div>
      </section>

      {/* Quick Item Selector from Catalog */}
      <section className="rounded-2xl bg-white border border-[#E2EAE4] overflow-hidden">
        <div className="px-4 py-3.5 flex items-center justify-between gap-2 border-b border-[#EEF3F0]">
          <div>
            <h2 className="font-display text-sm font-bold text-[#14231B]">
              Quick Item Selector
            </h2>
            <p className="text-[11px] text-[#6B7C72]">
              Tap items from catalog to add
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#E6F4EC] hover:bg-[#D8F3DC] text-[#1B4332] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Custom Item</span>
            </button>
            <button
              type="button"
              onClick={() => setPickerExpanded((v) => !v)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#E2EAE4] text-xs font-semibold text-[#52635A] hover:bg-[#F8FAF8] cursor-pointer whitespace-nowrap"
            >
              {pickerExpanded ? 'Hide' : 'Browse'}
            </button>
          </div>
        </div>

        {/* Custom Line Item Form */}
        {showCustomForm && (
          <div className="p-4 bg-[#F2F7F3] border-b border-[#DCE5DF] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#1B4332]">
                Add Custom Charge / Line Item
              </p>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                aria-label="Close custom item form"
                className="p-1 text-[#52635A] hover:text-[#14231B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              placeholder="e.g. Landscaping Labor & Soil Preparation Charges"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-white text-xs text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
            />

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[#52635A] mb-1">
                  Qty
                </label>
                <input
                  type="number"
                  min={1}
                  value={customQty}
                  onChange={(e) => setCustomQty(Number(e.target.value))}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DCE5DF] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#52635A] mb-1">
                  Unit
                </label>
                <input
                  type="text"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DCE5DF] bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#52635A] mb-1">
                  Rate (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="2500"
                  value={customRate}
                  onChange={(e) =>
                    setCustomRate(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DCE5DF] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#52635A] mb-1">
                  GST %
                </label>
                <select
                  value={customGst}
                  onChange={(e) => setCustomGst(Number(e.target.value) as GSTRate)}
                  className="w-full min-h-[40px] px-2 rounded-lg border border-[#DCE5DF] bg-white text-xs"
                >
                  {GST_RATES.map((g) => (
                    <option key={g} value={g}>
                      {g}%
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="HSN / SAC (optional)"
                value={customHsn}
                onChange={(e) => setCustomHsn(e.target.value)}
                className="w-32 min-h-[40px] px-2.5 rounded-lg border border-[#DCE5DF] bg-white font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomItem}
                disabled={!customName.trim() || customRate === ''}
                className="flex-1 min-h-[40px] rounded-xl bg-[#1B4332] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add to Document</span>
              </button>
            </div>
          </div>
        )}

        {pickerExpanded && (
          <div className="p-3.5 space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#7D8E84] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search palms, planters, compost, tools..."
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
              />
            </div>

            {/* Category Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-[#EEF3F0] text-[#52635A] hover:bg-[#E2EAE4]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Catalog Scrollable List */}
            <div className="max-h-56 overflow-y-auto app-scroll divide-y divide-[#EEF3F0] border border-[#EEF3F0] rounded-xl">
              {filteredCatalog.length === 0 ? (
                <p className="p-4 text-center text-xs text-[#6B7C72]">
                  No matching catalog items found.
                </p>
              ) : (
                filteredCatalog.map((item) => {
                  const addedQty = qtyByCatalogId.get(item.id) || 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addCatalogItem(item)}
                      className="w-full text-left px-3 py-2.5 hover:bg-[#F4F9F5] active:bg-[#E6F4EC] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#14231B] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#6B7C72] mt-0.5">
                          {item.category} · {item.unit} ·{' '}
                          {item.gstRate === 0 ? 'GST Exempt' : `GST ${item.gstRate}%`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-[#14231B] tabular-nums">
                          {formatINR(item.rate)}
                        </span>
                        <span
                          className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-bold flex items-center justify-center ${
                            addedQty > 0
                              ? 'bg-[#1B4332] text-white'
                              : 'bg-[#E6F4EC] text-[#1B4332]'
                          }`}
                        >
                          {addedQty > 0 ? addedQty : <Plus className="w-3.5 h-3.5" />}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>

      {/* Added Line Items */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-sm font-bold text-[#14231B]">
            Selected Items ({items.length})
          </h2>
          {items.length > 0 && (
            <span className="text-xs font-semibold text-[#2D6A4F] tabular-nums">
              Subtotal: {formatINR(totals.subtotalAfterItemDiscounts, true)}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl bg-white border border-dashed border-[#C7D6CC] p-6 text-center">
            <p className="text-xs font-semibold text-[#52635A]">
              No items added yet
            </p>
            <p className="text-[11px] text-[#7D8E84] mt-1">
              Tap products from the Quick Item Selector above or add a custom landscaping charge.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const calc = calculateLineItem(item);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#E2EAE4] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#14231B] leading-snug">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#6B7C72] mt-0.5">
                        {item.category} · {item.unit} · HSN {item.hsn || '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLineItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-[#8A9A91] hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Editable Qty, Rate, Discount, GST */}
                  <div className="grid grid-cols-12 gap-2 items-end">
                    {/* Qty stepper */}
                    <div className="col-span-4">
                      <label className="block text-[10px] font-semibold text-[#6B7C72] mb-1">
                        Qty ({item.unit})
                      </label>
                      <div className="flex items-center border border-[#DCE5DF] rounded-lg bg-[#F8FAF8] overflow-hidden h-9">
                        <button
                          type="button"
                          onClick={() =>
                            updateLineItem(item.id, {
                              quantity: Math.max(1, item.quantity - 1),
                            })
                          }
                          aria-label="Decrease quantity"
                          className="w-7 h-full flex items-center justify-center text-[#1B4332] hover:bg-[#E6F4EC] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(item.id, {
                              quantity: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full text-center text-xs font-bold text-[#14231B] bg-transparent tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateLineItem(item.id, {
                              quantity: item.quantity + 1,
                            })
                          }
                          aria-label="Increase quantity"
                          className="w-7 h-full flex items-center justify-center text-[#1B4332] hover:bg-[#E6F4EC] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Rate */}
                    <div className="col-span-3">
                      <label className="block text-[10px] font-semibold text-[#6B7C72] mb-1">
                        Rate (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={item.rate}
                        onChange={(e) =>
                          updateLineItem(item.id, {
                            rate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full h-9 px-2 rounded-lg border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] tabular-nums focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                      />
                    </div>

                    {/* Disc % */}
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold text-[#6B7C72] mb-1">
                        Disc %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={item.discountPercent}
                        onChange={(e) =>
                          updateLineItem(item.id, {
                            discountPercent: Math.min(
                              100,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-full h-9 px-1.5 rounded-lg border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] tabular-nums focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                      />
                    </div>

                    {/* GST % */}
                    <div className="col-span-3">
                      <label className="block text-[10px] font-semibold text-[#6B7C72] mb-1">
                        GST %
                      </label>
                      <select
                        value={item.gstRate}
                        onChange={(e) =>
                          updateLineItem(item.id, {
                            gstRate: Number(e.target.value) as GSTRate,
                          })
                        }
                        className="w-full h-9 px-1.5 rounded-lg border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
                      >
                        {GST_RATES.map((rate) => (
                          <option key={rate} value={rate}>
                            {rate === 0 ? '0%' : `${rate}%`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Line calculation summary */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#EEF3F0] text-[11px] tabular-nums">
                    <span className="text-[#6B7C72]">
                      Taxable: {formatINR(calc.taxable, true)}
                      {calc.gstAmount > 0 && ` + GST ${formatINR(calc.gstAmount, true)}`}
                    </span>
                    <span className="font-bold text-[#14231B] text-xs">
                      {formatINR(calc.lineTotal, true)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Automated Calculations & Charges */}
      <section className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-3.5">
        <h2 className="font-display text-sm font-bold text-[#14231B]">
          Charges &amp; GST Summary
        </h2>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Overall Discount (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={overallDiscountPercent}
              onChange={(e) =>
                setOverallDiscountPercent(
                  Math.min(100, Math.max(0, Number(e.target.value) || 0))
                )
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold tabular-nums focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52635A] mb-1">
              Delivery / Transport (₹)
            </label>
            <input
              type="number"
              min={0}
              value={transportCharges}
              onChange={(e) =>
                setTransportCharges(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold tabular-nums focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-[#EEF3F0] space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between text-[#52635A]">
            <span>Subtotal</span>
            <span>{formatINR(totals.grossSubtotal, true)}</span>
          </div>
          {totals.itemDiscountTotal > 0 && (
            <div className="flex justify-between text-[#2D6A4F]">
              <span>Item Discounts</span>
              <span>-{formatINR(totals.itemDiscountTotal, true)}</span>
            </div>
          )}
          {totals.overallDiscountAmount > 0 && (
            <div className="flex justify-between text-[#2D6A4F]">
              <span>Overall Discount ({overallDiscountPercent}%)</span>
              <span>-{formatINR(totals.overallDiscountAmount, true)}</span>
            </div>
          )}
          <div className="flex justify-between text-[#52635A]">
            <span>CGST</span>
            <span>{formatINR(totals.totalCgst, true)}</span>
          </div>
          <div className="flex justify-between text-[#52635A]">
            <span>SGST</span>
            <span>{formatINR(totals.totalSgst, true)}</span>
          </div>
          {totals.transportCharges > 0 && (
            <div className="flex justify-between text-[#52635A]">
              <span>Delivery / Transport</span>
              <span>{formatINR(totals.transportCharges, true)}</span>
            </div>
          )}
          <div className="flex justify-between items-baseline pt-2.5 border-t border-[#DCE5DF]">
            <span className="font-display font-bold text-sm text-[#14231B]">
              Grand Total
            </span>
            <span className="font-display font-extrabold text-xl text-[#1B4332]">
              {formatINR(totals.grandTotal)}
            </span>
          </div>
          <p className="text-[11px] text-[#6B7C72] text-right">
            {amountToIndianWords(totals.grandTotal)}
          </p>
        </div>
      </section>

      {/* Notes & Terms */}
      <section className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-2">
        <label
          htmlFor="doc-notes"
          className="block font-display text-sm font-bold text-[#14231B]"
        >
          Notes &amp; Terms
        </label>
        <textarea
          id="doc-notes"
          rows={3}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] leading-relaxed focus:outline-none focus:bg-white focus:border-[#2D6A4F] resize-none"
        />
      </section>

      {/* Validation Error */}
      {validationError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
        >
          {validationError}
        </div>
      )}

      {/* Save Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => handleSubmit(false)}
          className="min-h-[48px] px-4 rounded-xl border border-[#1B4332]/25 bg-white hover:bg-[#F2F7F3] text-[#1B4332] font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          {isEditing ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{isEditing ? 'Update' : 'Save Draft'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSubmit(true)}
          className="min-h-[48px] px-4 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] active:scale-[0.98] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
        >
          <Eye className="w-4 h-4" />
          <span>Save &amp; Preview</span>
        </button>
      </div>
    </div>
  );
}
