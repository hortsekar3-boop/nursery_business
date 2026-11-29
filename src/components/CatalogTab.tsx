import { useMemo, useState } from 'react';
import {
  Edit3,
  FilePlus2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CatalogItem, GSTRate, ProductCategory } from '../types';
import { formatINR } from '../utils/formatters';

interface CatalogTabProps {
  catalog: CatalogItem[];
  onSaveItem: (item: CatalogItem, isNew: boolean) => void;
  onDeleteItem: (id: string) => void;
  onQuickQuoteItem: (item: CatalogItem) => void;
}

type CatalogCategory = Exclude<ProductCategory, 'Services'>;

const CATEGORIES: ('All' | CatalogCategory)[] = [
  'All',
  'Plants',
  'Pots',
  'Fertilizers',
  'Tools',
];

const DEFAULT_GST_BY_CATEGORY: Record<CatalogCategory, GSTRate> = {
  Plants: 0,
  Pots: 12,
  Fertilizers: 5,
  Tools: 18,
};

const DEFAULT_HSN_BY_CATEGORY: Record<CatalogCategory, string> = {
  Plants: '060290',
  Pots: '691490',
  Fertilizers: '310100',
  Tools: '820150',
};

export function CatalogTab({
  catalog,
  onSaveItem,
  onDeleteItem,
  onQuickQuoteItem,
}: CatalogTabProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | CatalogCategory>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [itemCategory, setItemCategory] = useState<CatalogCategory>('Plants');
  const [unit, setUnit] = useState('Nos');
  const [rate, setRate] = useState<string>('');
  const [gstRate, setGstRate] = useState<GSTRate>(0);
  const [hsn, setHsn] = useState('060290');

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      const catMatch = category === 'All' || item.category === category;
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.hsn.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [catalog, search, category]);

  const openAddModal = () => {
    setEditingId(null);
    setName('');
    const initialCat: CatalogCategory = category === 'All' ? 'Plants' : category;
    setItemCategory(initialCat);
    setUnit('Nos');
    setRate('');
    setGstRate(DEFAULT_GST_BY_CATEGORY[initialCat]);
    setHsn(DEFAULT_HSN_BY_CATEGORY[initialCat]);
    setModalOpen(true);
  };

  const openEditModal = (item: CatalogItem) => {
    setEditingId(item.id);
    setName(item.name);
    setItemCategory(item.category);
    setUnit(item.unit);
    setRate(String(item.rate));
    setGstRate(item.gstRate);
    setHsn(item.hsn);
    setModalOpen(true);
  };

  const handleCategoryChange = (nextCat: CatalogCategory) => {
    setItemCategory(nextCat);
    if (!editingId) {
      setGstRate(DEFAULT_GST_BY_CATEGORY[nextCat]);
      setHsn(DEFAULT_HSN_BY_CATEGORY[nextCat]);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const numericRate = Number(rate);
    if (!trimmed || !Number.isFinite(numericRate) || numericRate < 0) return;

    const saved: CatalogItem = {
      id: editingId ?? `cat-${Date.now()}`,
      name: trimmed,
      category: itemCategory,
      unit: unit.trim() || 'Nos',
      rate: numericRate,
      gstRate,
      hsn: hsn.trim() || DEFAULT_HSN_BY_CATEGORY[itemCategory],
    };

    onSaveItem(saved, !editingId);
    setModalOpen(false);
  };

  return (
    <div className="px-4 pt-4 pb-8 space-y-4">
      {/* Header + Add Product CTA */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[#14231B]">
            Product Master
          </h2>
          <p className="text-xs text-[#6B7C72] tabular-nums">
            {catalog.length} horticultural items with Indian GST slabs
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-display font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Item</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#7D8E84] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Search plants, planters, fertilizers, tools..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#DCE5DF] bg-white text-sm text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:border-[#2D6A4F]"
        />
      </div>

      {/* Category Filter Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          const count =
            cat === 'All'
              ? catalog.length
              : catalog.filter((i) => i.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-white border border-[#E2EAE4] text-[#52635A] hover:bg-[#F2F7F3]'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Product List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E2EAE4] p-8 text-center">
          <p className="text-sm font-semibold text-[#14231B]">
            No products match your search
          </p>
          <p className="text-xs text-[#6B7C72] mt-1">
            Add a new plant, pot, fertilizer, or tool to your master catalog.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E2EAE4] divide-y divide-[#EEF3F0] overflow-hidden">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#14231B] leading-snug">
                  {item.name}
                </p>
                <p className="text-xs text-[#6B7C72] mt-1">
                  <span>{item.category}</span>
                  <span aria-hidden="true"> · </span>
                  <span>per {item.unit}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-medium text-[#2D6A4F]">
                    {item.gstRate === 0 ? 'GST 0% (Exempt)' : `GST ${item.gstRate}%`}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono text-[11px]">HSN {item.hsn}</span>
                </p>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <p className="font-display text-sm font-extrabold text-[#1B4332] tabular-nums">
                  {formatINR(item.rate)}
                </p>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onQuickQuoteItem(item)}
                    title="Add to new quote"
                    className="min-h-[34px] px-2 rounded-lg bg-[#E6F4EC] hover:bg-[#D8F3DC] text-[#1B4332] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Quote</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    aria-label={`Edit ${item.name}`}
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#52635A] hover:bg-[#F2F7F3] flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  {confirmDeleteId === item.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteItem(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[34px] px-2 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#8A9A91] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Catalog Item Sheet */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="catalog-modal-title"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-[430px] rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="w-10 h-1 bg-[#DCE5DF] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h3
                id="catalog-modal-title"
                className="font-display text-lg font-bold text-[#14231B]"
              >
                {editingId ? 'Edit Catalog Item' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#6B7C72] hover:bg-[#F2F7F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#52635A] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="e.g. Traveller's Palm (7 ft, Grow Bag)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-sm text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#52635A] mb-1">
                    Category
                  </label>
                  <select
                    value={itemCategory}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as CatalogCategory)
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
                  >
                    <option value="Plants">Plants</option>
                    <option value="Pots">Pots</option>
                    <option value="Fertilizers">Fertilizers</option>
                    <option value="Tools">Tools</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#52635A] mb-1">
                    Unit
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    placeholder="Nos / Sq.ft / Bag"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#52635A] mb-1">
                    Rate (₹) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    required
                    placeholder="450"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold tabular-nums text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#52635A] mb-1">
                    GST %
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(Number(e.target.value) as GSTRate)}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs font-semibold text-[#14231B] focus:outline-none focus:border-[#2D6A4F]"
                  >
                    <option value={0}>0% Exempt</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#52635A] mb-1">
                    HSN Code
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    placeholder="060290"
                    value={hsn}
                    onChange={(e) => setHsn(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] font-mono text-xs text-[#14231B] focus:outline-none focus:bg-white focus:border-[#2D6A4F]"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 min-h-[48px] rounded-xl border border-[#DCE5DF] text-sm font-semibold text-[#52635A] hover:bg-[#F8FAF8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-[1.5] min-h-[48px] rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-display font-bold cursor-pointer"
              >
                {editingId ? 'Save Changes' : 'Add to Catalog'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
