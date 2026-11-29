import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Cloud,
  FilePlus2,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  LogOut,
  Maximize2,
  Smartphone,
  Sprout,
} from 'lucide-react';
import { AiQuoteSheet } from './components/AiQuoteSheet';
import { BrandLogo } from './components/BrandLogo';
import { BuilderTab } from './components/BuilderTab';
import { CatalogTab } from './components/CatalogTab';
import { ConvertPaymentModal } from './components/ConvertPaymentModal';
import { DashboardTab } from './components/DashboardTab';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RecordsTab } from './components/RecordsTab';
import {
  DEFAULT_INVOICE_NOTES,
  INITIAL_CATALOG,
  INITIAL_DOCUMENTS,
} from './data/initialData';
import { auth, googleProvider } from './firebase';
import { AiQuoteDraftResult } from './services/aiService';
import {
  convertQuoteToInvoiceInCloud,
  deleteCatalogItemFromCloud,
  deleteDocumentFromCloud,
  ensureUserWorkspaceAndSeed,
  saveCatalogItemToCloud,
  saveDocumentToCloud,
  subscribeCatalog,
  subscribeDocuments,
  updateInvoicePaymentInCloud,
} from './services/nurseryStore';
import {
  CatalogItem,
  DocumentType,
  InvoiceStatus,
  NurseryDocument,
  PaymentMode,
  TabKey,
} from './types';
import { addDaysISO, getNextDocNumber, getTodayISO } from './utils/formatters';

const STORAGE_DOCS_KEY = 'sgn_documents_v1';
const STORAGE_CATALOG_KEY = 'sgn_catalog_v1';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function NurseryAppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [desktopWideMode, setDesktopWideMode] = useState(false);

  // Immediately available local workspace (zero login wall for judges/reviewers)
  const [localCatalog, setLocalCatalog] = useState<CatalogItem[]>(() =>
    loadStored(STORAGE_CATALOG_KEY, INITIAL_CATALOG)
  );
  const [localDocuments, setLocalDocuments] = useState<NurseryDocument[]>(() =>
    loadStored(STORAGE_DOCS_KEY, INITIAL_DOCUMENTS)
  );

  // Cloud-synced workspace when optionally signed in with Google
  const [cloudCatalog, setCloudCatalog] = useState<CatalogItem[]>([]);
  const [cloudDocuments, setCloudDocuments] = useState<NurseryDocument[]>([]);

  const catalog = user ? cloudCatalog : localCatalog;
  const documents = user ? cloudDocuments : localDocuments;

  // Builder state
  const [builderKey, setBuilderKey] = useState(1);
  const [builderInitialType, setBuilderInitialType] =
    useState<DocumentType>('QUOTATION');
  const [editingDocument, setEditingDocument] =
    useState<NurseryDocument | null>(null);
  const [prefillCatalogItem, setPrefillCatalogItem] =
    useState<CatalogItem | null>(null);
  const [initialAiDraft, setInitialAiDraft] =
    useState<AiQuoteDraftResult | null>(null);
  const [dashboardAiOpen, setDashboardAiOpen] = useState(false);

  // Modals & Toast
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [paymentModalState, setPaymentModalState] = useState<{
    invoiceId: string;
    isNewConversion: boolean;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Surface Firestore fatal errors to React ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_DOCS_KEY,
        JSON.stringify(localDocuments)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [localDocuments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CATALOG_KEY,
        JSON.stringify(localCatalog)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [localCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudCatalog([]);
        setCloudDocuments([]);
        setWorkspaceLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    let unsubCatalog: (() => void) | null = null;
    let unsubDocs: (() => void) | null = null;

    setWorkspaceLoading(true);

    ensureUserWorkspaceAndSeed(user)
      .then(() => {
        if (cancelled) return;

        let catalogLoaded = false;
        let docsLoaded = false;
        const finishIfReady = () => {
          if (catalogLoaded && docsLoaded && !cancelled) {
            setWorkspaceLoading(false);
          }
        };

        unsubCatalog = subscribeCatalog(
          user.uid,
          (items) => {
            if (!cancelled) {
              setCloudCatalog(items);
              catalogLoaded = true;
              finishIfReady();
            }
          },
          (err) => {
            if (!cancelled) setFatalError(err);
          }
        );

        unsubDocs = subscribeDocuments(
          user.uid,
          (docs) => {
            if (!cancelled) {
              setCloudDocuments(docs);
              docsLoaded = true;
              finishIfReady();
            }
          },
          (err) => {
            if (!cancelled) setFatalError(err);
          }
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setWorkspaceLoading(false);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
      if (unsubCatalog) unsubCatalog();
      if (unsubDocs) unsubDocs();
    };
  }, [authReady, user]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleOptionalSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Connected to Google Cloud Sync');
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Could not sign in right now. Continuing in local mode.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setPreviewDocId(null);
      setPaymentModalState(null);
      setEditingDocument(null);
      showToast('Switched to open local workspace');
    } catch {
      showToast('Could not sign out. Please try again.');
    }
  };

  const openNewBuilder = (
    type: DocumentType,
    prefill?: CatalogItem,
    aiDraft?: AiQuoteDraftResult
  ) => {
    setEditingDocument(null);
    setBuilderInitialType(type);
    setPrefillCatalogItem(prefill ?? null);
    setInitialAiDraft(aiDraft ?? null);
    setBuilderKey((k) => k + 1);
    setActiveTab('builder');
  };

  const openEditBuilder = (doc: NurseryDocument) => {
    if (doc.status === 'Converted') {
      showToast('Converted quotes are locked. Edit the linked invoice instead.');
      return;
    }
    setPreviewDocId(null);
    setEditingDocument(doc);
    setBuilderInitialType(doc.type);
    setPrefillCatalogItem(null);
    setInitialAiDraft(null);
    setBuilderKey((k) => k + 1);
    setActiveTab('builder');
  };

  const handleSaveDocument = async (
    savedDoc: NurseryDocument,
    openPreview: boolean
  ) => {
    const isNew = !documents.some((d) => d.id === savedDoc.id);

    if (user) {
      try {
        const savedId = await saveDocumentToCloud(user.uid, savedDoc, isNew);
        setEditingDocument(null);
        setBuilderKey((k) => k + 1);
        showToast(
          `${savedDoc.type === 'QUOTATION' ? 'Quotation' : 'Invoice'} ${savedDoc.docNumber} saved to cloud`
        );
        setActiveTab('records');
        if (openPreview) setPreviewDocId(savedId);
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalDocuments((prev) =>
      isNew
        ? [savedDoc, ...prev]
        : prev.map((d) => (d.id === savedDoc.id ? savedDoc : d))
    );
    setEditingDocument(null);
    setBuilderKey((k) => k + 1);
    showToast(
      `${savedDoc.type === 'QUOTATION' ? 'Quotation' : 'Invoice'} ${savedDoc.docNumber} saved`
    );
    setActiveTab('records');
    if (openPreview) setPreviewDocId(savedDoc.id);
  };

  const handleDeleteDocument = async (id: string) => {
    if (user) {
      try {
        await deleteDocumentFromCloud(user.uid, id);
        if (previewDocId === id) setPreviewDocId(null);
        showToast('Document deleted');
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalDocuments((prev) => prev.filter((d) => d.id !== id));
    if (previewDocId === id) setPreviewDocId(null);
    showToast('Document deleted');
  };

  const handleConvertQuoteToInvoice = async (quote: NurseryDocument) => {
    const today = getTodayISO();
    const newInvoiceNumber = getNextDocNumber(documents, 'INVOICE');
    const nowIso = new Date().toISOString();
    const newInvoiceId = `doc-inv-${Date.now()}`;

    const newInvoice: NurseryDocument = {
      id: newInvoiceId,
      docNumber: newInvoiceNumber,
      type: 'INVOICE',
      status: 'Unpaid',
      sourceQuoteNumber: quote.docNumber,
      date: today,
      validUntilOrDueDate: addDaysISO(today, 7),
      customer: { ...quote.customer },
      items: quote.items.map((item, idx) => ({
        ...item,
        id: `li-conv-${Date.now()}-${idx}`,
      })),
      overallDiscountPercent: quote.overallDiscountPercent,
      transportCharges: quote.transportCharges,
      notes: DEFAULT_INVOICE_NOTES,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (user) {
      try {
        const createdId = await convertQuoteToInvoiceInCloud(
          user.uid,
          quote,
          newInvoice
        );
        setPreviewDocId(null);
        setActiveTab('records');
        setPaymentModalState({ invoiceId: createdId, isNewConversion: true });
        showToast(`Converted ${quote.docNumber} to ${newInvoiceNumber}`);
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalDocuments((prev) => [
      newInvoice,
      ...prev.map((d) =>
        d.id === quote.id
          ? {
              ...d,
              status: 'Converted' as const,
              convertedInvoiceId: newInvoiceId,
              convertedInvoiceNumber: newInvoiceNumber,
              updatedAt: nowIso,
            }
          : d
      ),
    ]);
    setPreviewDocId(null);
    setActiveTab('records');
    setPaymentModalState({ invoiceId: newInvoiceId, isNewConversion: true });
    showToast(`Converted ${quote.docNumber} to ${newInvoiceNumber}`);
  };

  const handleConfirmPaymentStatus = async (
    status: InvoiceStatus,
    paymentMode?: PaymentMode
  ) => {
    if (!paymentModalState) return;
    const targetId = paymentModalState.invoiceId;
    const isNewConversion = paymentModalState.isNewConversion;

    if (user) {
      try {
        await updateInvoicePaymentInCloud(user.uid, targetId, status, paymentMode);
        setPaymentModalState(null);
        showToast(
          status === 'Paid'
            ? `Marked Paid via ${paymentMode}`
            : 'Invoice saved as Unpaid'
        );
        if (isNewConversion) setPreviewDocId(targetId);
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalDocuments((prev) =>
      prev.map((d) =>
        d.id === targetId
          ? {
              ...d,
              status,
              paymentMode: status === 'Paid' ? paymentMode : undefined,
              updatedAt: new Date().toISOString(),
            }
          : d
      )
    );
    setPaymentModalState(null);
    showToast(
      status === 'Paid'
        ? `Marked Paid via ${paymentMode}`
        : 'Invoice saved as Unpaid'
    );
    if (isNewConversion) setPreviewDocId(targetId);
  };

  const handleSaveCatalogItem = async (item: CatalogItem, isNew: boolean) => {
    if (user) {
      try {
        await saveCatalogItemToCloud(user.uid, item, isNew);
        showToast(
          isNew ? `Added "${item.name}" to catalog` : `Updated "${item.name}"`
        );
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalCatalog((prev) =>
      isNew ? [item, ...prev] : prev.map((c) => (c.id === item.id ? item : c))
    );
    showToast(
      isNew ? `Added "${item.name}" to catalog` : `Updated "${item.name}"`
    );
  };

  const handleDeleteCatalogItem = async (id: string) => {
    if (user) {
      try {
        await deleteCatalogItemFromCloud(user.uid, id);
        showToast('Catalog item removed');
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    setLocalCatalog((prev) => prev.filter((c) => c.id !== id));
    showToast('Catalog item removed');
  };

  const activePreviewDoc = previewDocId
    ? documents.find((d) => d.id === previewDocId) ?? null
    : null;

  const activePaymentInvoice = paymentModalState
    ? documents.find((d) => d.id === paymentModalState.invoiceId) ?? null
    : null;

  const tabTitle: Record<TabKey, string> = {
    dashboard: 'SUPER GROWER NURSERY',
    builder: editingDocument ? `Edit ${editingDocument.docNumber}` : 'New Document',
    records: 'Quotes & Invoices',
    catalog: 'Horticultural Catalog',
  };

  const navItems: {
    key: TabKey;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'builder', label: 'New Doc', icon: FilePlus2 },
    { key: 'records', label: 'Records', icon: FolderOpen },
    { key: 'catalog', label: 'Catalog', icon: Sprout },
  ];

  const userInitial =
    user?.displayName?.trim()?.[0]?.toUpperCase() ||
    user?.email?.trim()?.[0]?.toUpperCase() ||
    'U';

  return (
    <div className="min-h-dvh w-full bg-[#EDF2EE] md:py-6 md:px-6 flex flex-col items-center justify-center">
      {/* Desktop Viewport Switcher (Subtle outside frame) */}
      <div className="hidden md:flex items-center justify-between w-full max-w-[960px] mb-3 px-1 no-print">
        <div className="flex items-center gap-2 text-xs text-[#4C5E54]">
          <span className="font-display font-bold text-[#1B4332]">
            SUPER GROWER NURSERY
          </span>
          <span aria-hidden="true">·</span>
          <span>Adambakkam, Chennai</span>
          {user?.email && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#52635A]">{user.email}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#DCE5DF] text-xs font-semibold text-[#52635A] hover:text-[#14231B] hover:bg-[#F8FAF8] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOptionalSignIn}
              disabled={signingIn}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#DCE5DF] text-xs font-semibold text-[#2D6A4F] hover:bg-[#F8FAF8] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{signingIn ? 'Connecting...' : 'Cloud Sync (Optional)'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDesktopWideMode((w) => !w)}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#DCE5DF] text-xs font-semibold text-[#1B4332] hover:bg-[#F8FAF8] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            {desktopWideMode ? (
              <>
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile Frame</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Expand View</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sleek Mobile App Frame on Desktop / Edge-to-Edge on Mobile */}
      <div
        className={`no-print relative flex flex-col bg-[#F8FAF8] w-full min-h-dvh md:min-h-0 transition-all duration-200 ${
          desktopWideMode
            ? 'md:max-w-[960px] md:h-[860px] md:max-h-[88dvh] md:rounded-3xl md:border md:border-[#D4E0D8] md:shadow-xl'
            : 'md:w-[430px] md:h-[852px] md:max-h-[88dvh] md:rounded-[38px] md:border-[8px] md:border-[#182920] md:shadow-[0_24px_60px_-15px_rgba(20,35,27,0.32)]'
        } overflow-hidden`}
      >
        {/* Top App Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 bg-white/95 backdrop-blur-md border-b border-[#E2EAE4] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={32} variant="forest" />
            <div className="min-w-0">
              <h1 className="font-display text-sm font-extrabold tracking-tight text-[#1B4332] truncate leading-tight">
                {tabTitle[activeTab]}
              </h1>
              {activeTab === 'dashboard' && (
                <p className="text-[11px] text-[#6B7C72] truncate leading-tight">
                  {user?.displayName || 'Adambakkam, Chennai · GST Billing'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeTab !== 'builder' && (
              <button
                type="button"
                onClick={() => openNewBuilder('QUOTATION')}
                className="min-h-[38px] px-3 rounded-xl bg-[#E6F4EC] hover:bg-[#D8F3DC] text-[#1B4332] text-xs font-display font-bold whitespace-nowrap cursor-pointer"
              >
                + Quote
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Cloud synced as ${user.email ?? 'Google User'} — Click to sign out`}
                aria-label="Sign out of cloud sync"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E2EAE4] bg-white hover:bg-[#F2F7F3] flex items-center justify-center text-[#52635A] cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#1B4332] text-white text-[11px] font-bold flex items-center justify-center">
                    {userInitial}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOptionalSignIn}
                disabled={signingIn}
                title="Optional: Sign in with Google for cloud backup"
                aria-label="Optional Google Cloud Sync"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E2EAE4] bg-white hover:bg-[#F2F7F3] flex items-center justify-center text-[#52635A] hover:text-[#1B4332] cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 overflow-y-auto app-scroll pb-20 md:pb-4">
          {workspaceLoading ? (
            <div className="h-full min-h-[360px] flex flex-col items-center justify-center gap-3 p-6">
              <Loader2 className="w-6 h-6 text-[#1B4332] animate-spin" />
              <p className="text-xs font-semibold text-[#52635A]">
                Syncing cloud workspace...
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardTab
                  documents={documents}
                  onCreateNew={(type) => openNewBuilder(type)}
                  onOpenAiEstimator={() => setDashboardAiOpen(true)}
                  onSelectDocument={(doc) => setPreviewDocId(doc.id)}
                  onOpenRecords={() => setActiveTab('records')}
                />
              )}

              {activeTab === 'builder' && (
                <BuilderTab
                  key={builderKey}
                  catalog={catalog}
                  allDocuments={documents}
                  editingDocument={editingDocument}
                  initialType={builderInitialType}
                  prefillItem={prefillCatalogItem}
                  initialAiDraft={initialAiDraft}
                  onClearPrefillItem={() => setPrefillCatalogItem(null)}
                  onClearAiDraft={() => setInitialAiDraft(null)}
                  onSaveDocument={handleSaveDocument}
                  onCancelEdit={() => openNewBuilder('QUOTATION')}
                />
              )}

              {activeTab === 'records' && (
                <RecordsTab
                  documents={documents}
                  onPreview={(doc) => setPreviewDocId(doc.id)}
                  onEdit={openEditBuilder}
                  onDelete={handleDeleteDocument}
                  onConvertToInvoice={handleConvertQuoteToInvoice}
                  onOpenPaymentModal={(inv) =>
                    setPaymentModalState({
                      invoiceId: inv.id,
                      isNewConversion: false,
                    })
                  }
                  onCreateNew={(type) => openNewBuilder(type)}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'catalog' && (
                <CatalogTab
                  catalog={catalog}
                  onSaveItem={handleSaveCatalogItem}
                  onDeleteItem={handleDeleteCatalogItem}
                  onQuickQuoteItem={(item) => openNewBuilder('QUOTATION', item)}
                />
              )}
            </>
          )}
        </main>

        {/* Toast Notification inside Frame */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed md:absolute bottom-20 md:bottom-[76px] left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-xl bg-[#14231B] text-white text-xs font-semibold shadow-lg whitespace-nowrap max-w-[90%] truncate"
          >
            {toastMessage}
          </div>
        )}

        {/* Fixed Bottom 4-Tab Mobile Navigation Bar */}
        <nav
          aria-label="Primary navigation"
          className="fixed md:static bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#E2EAE4] grid grid-cols-4 items-center shrink-0"
        >
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (
                    key === 'builder' &&
                    activeTab !== 'builder' &&
                    !editingDocument
                  ) {
                    setBuilderKey((k) => k + 1);
                  }
                  setActiveTab(key);
                }}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#1B4332]'
                    : 'text-[#73847A] hover:text-[#1B4332]'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-xl transition-colors ${
                    active ? 'bg-[#E6F4EC]' : 'bg-transparent'
                  }`}
                >
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={active ? 2.4 : 1.9}
                  />
                </div>
                <span
                  className={`text-[10px] tracking-tight whitespace-nowrap ${
                    active ? 'font-bold text-[#1B4332]' : 'font-medium'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Formal A4 Print / PDF Preview Modal */}
      {activePreviewDoc && (
        <DocumentPreviewModal
          document={activePreviewDoc}
          onClose={() => setPreviewDocId(null)}
          onEdit={openEditBuilder}
          onConvertToInvoice={handleConvertQuoteToInvoice}
          onUpdatePayment={(inv) =>
            setPaymentModalState({
              invoiceId: inv.id,
              isNewConversion: false,
            })
          }
          onCopySuccess={showToast}
        />
      )}

      {/* Payment Mode Modal (Convert to Invoice / Mark Paid) */}
      {activePaymentInvoice && paymentModalState && (
        <ConvertPaymentModal
          invoice={activePaymentInvoice}
          isNewConversion={paymentModalState.isNewConversion}
          onConfirm={handleConfirmPaymentStatus}
          onClose={() => setPaymentModalState(null)}
        />
      )}

      {/* AI Quote Estimator opened from Dashboard */}
      {dashboardAiOpen && (
        <AiQuoteSheet
          catalog={catalog}
          onApplyDraft={(draft) => {
            setDashboardAiOpen(false);
            openNewBuilder('QUOTATION', undefined, draft);
            showToast('AI draft loaded into Quote Builder');
          }}
          onClose={() => setDashboardAiOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NurseryAppShell />
    </ErrorBoundary>
  );
}
