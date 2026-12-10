import React, { useState, useEffect, useRef } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  serverTimestamp,
  OperationType,
  handleFirestoreError,
  stripUndefined,
} from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { CAFE_INFO } from '../data/menuData';
import { formatPrice } from '../utils/formatPrice';
import {
  SupportIssueType,
  SupportResolutionType,
  SupportTicket,
  SupportTicketStatus,
} from '../types/cafe';
import {
  LifeBuoy,
  RefreshCw,
  Wallet,
  PackageX,
  CheckCircle2,
  Clock,
  Send,
  Phone,
  MapPin,
  Lock,
  AlertTriangle,
  MessageSquareText,
  ArrowRight,
  ImagePlus,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';

interface SupportRefundSectionProps {
  onOpenAuth: () => void;
  onExploreMenu: () => void;
  onShowToast?: (msg: string) => void;
}

const ISSUE_OPTIONS: { id: SupportIssueType; label: string; hint: string }[] = [
  { id: 'wrong_item', label: 'Wrong Item / Mix-Up', hint: 'Received different drink or food' },
  { id: 'missing_item', label: 'Missing Item', hint: 'Item or add-on was left out' },
  { id: 'spilled_damaged', label: 'Spilled / Damaged', hint: 'Cup leaked or meal arrived damaged' },
  { id: 'quality_issue', label: 'Taste / Temperature', hint: 'Incorrect sweetness, ice, or quality' },
  { id: 'payment_issue', label: 'Payment / Change Issue', hint: 'Duplicate charge or wrong change' },
  { id: 'other', label: 'Other Order Concern', hint: 'Any other store or delivery issue' },
];

const RESOLUTION_OPTIONS: { id: SupportResolutionType; label: string; desc: string }[] = [
  { id: 'remake', label: 'Free Remake', desc: 'Freshly prepared replacement item' },
  { id: 'refund', label: 'Full / Partial Refund', desc: 'Refund to GCash, Maya, or cash' },
  { id: 'missing_delivery', label: 'Send Missing Item', desc: 'Deliver or prepare missing item ASAP' },
];

export const TICKET_STATUS_META: Record<
  SupportTicketStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  open: {
    label: 'Submitted',
    bg: 'bg-amber-50',
    text: 'text-amber-900',
    border: 'border-amber-300',
  },
  reviewing: {
    label: 'Under Review',
    bg: 'bg-sky-50',
    text: 'text-sky-900',
    border: 'border-sky-300',
  },
  approved_remake: {
    label: 'Remake Approved',
    bg: 'bg-indigo-50',
    text: 'text-indigo-900',
    border: 'border-indigo-300',
  },
  refunded: {
    label: 'Refunded',
    bg: 'bg-emerald-50',
    text: 'text-emerald-900',
    border: 'border-emerald-300',
  },
  resolved: {
    label: 'Resolved',
    bg: 'bg-[#EFE7DD]',
    text: 'text-[#3D2517]',
    border: 'border-[#D8C7B6]',
  },
  declined: {
    label: 'Closed / Declined',
    bg: 'bg-red-50',
    text: 'text-red-800',
    border: 'border-red-300',
  },
};

const MAX_PROOF_DATA_URL_LEN = 215000;

async function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 840;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not process image in this browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const qualities = [0.78, 0.62, 0.48, 0.35, 0.25];
        let result = '';
        for (const q of qualities) {
          const candidate = canvas.toDataURL('image/jpeg', q);
          if (candidate.length <= MAX_PROOF_DATA_URL_LEN) {
            result = candidate;
            break;
          }
        }

        URL.revokeObjectURL(objectUrl);
        if (!result || result.length > MAX_PROOF_DATA_URL_LEN) {
          reject(new Error('Image is still too large after compression. Please try a simpler photo.'));
          return;
        }
        resolve(result);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Failed to process image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

export const SupportRefundSection: React.FC<SupportRefundSectionProps> = ({
  onOpenAuth,
  onExploreMenu,
  onShowToast,
}) => {
  const { user, firebaseUser, isAuthReady, isAuthenticated } = useAuth();
  const { orders } = useCart();

  const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [contactNumber, setContactNumber] = useState(user?.phoneNumber || '');
  const [issueType, setIssueType] = useState<SupportIssueType>('wrong_item');
  const [resolutionType, setResolutionType] = useState<SupportResolutionType>('remake');
  const [affectedItems, setAffectedItems] = useState('');
  const [description, setDescription] = useState('');
  const [refundAccount, setRefundAccount] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState('');
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [previewImageModalUrl, setPreviewImageModalUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedTicketNumber, setSubmittedTicketNumber] = useState<string | null>(null);

  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState(false);

  useEffect(() => {
    if (user?.name && !customerName) {
      setCustomerName(user.name);
    }
    if (user?.phoneNumber && !contactNumber) {
      setContactNumber(user.phoneNumber);
    }
  }, [user, customerName, contactNumber]);

  // Subscribe to customer's own support tickets
  useEffect(() => {
    if (!isAuthReady || !firebaseUser?.emailVerified) {
      setMyTickets([]);
      return;
    }

    setIsLoadingTickets(true);
    const ticketsQuery = query(
      collection(db, 'supportTickets'),
      where('userId', '==', firebaseUser.uid),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      ticketsQuery,
      (snapshot) => {
        const fetched: SupportTicket[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdAtMs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
          return {
            id: String(d.id || docSnap.id),
            ticketNumber: String(d.ticketNumber || ''),
            userId: String(d.userId || ''),
            customerName: String(d.customerName || ''),
            customerEmail: String(d.customerEmail || ''),
            contactNumber: String(d.contactNumber || ''),
            orderNumber: String(d.orderNumber || ''),
            issueType: (d.issueType as SupportIssueType) || 'other',
            resolutionType: (d.resolutionType as SupportResolutionType) || 'remake',
            affectedItems: d.affectedItems ? String(d.affectedItems) : undefined,
            description: String(d.description || ''),
            refundAccount: d.refundAccount ? String(d.refundAccount) : undefined,
            proofImageUrl: d.proofImageUrl ? String(d.proofImageUrl) : undefined,
            status: (d.status as SupportTicketStatus) || 'open',
            adminResponse: d.adminResponse ? String(d.adminResponse) : undefined,
            createdAtDisplay: String(d.createdAtDisplay || ''),
            updatedAtDisplay: String(d.updatedAtDisplay || ''),
            createdAtMs,
          };
        });
        fetched.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setMyTickets(fetched);
        setIsLoadingTickets(false);
      },
      (error) => {
        setIsLoadingTickets(false);
        handleFirestoreError(error, OperationType.LIST, 'supportTickets');
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, firebaseUser]);

  const handleOrderSelect = (orderNum: string) => {
    setSelectedOrderNumber(orderNum);
    const matched = orders.find((o) => o.orderNumber === orderNum);
    if (matched) {
      const itemsSummary = matched.items
        .map((i) => `${i.quantity}x ${i.menuItem.name}`)
        .join(', ')
        .slice(0, 280);
      setAffectedItems(itemsSummary);
      if (matched.contactNumber) {
        setContactNumber(matched.contactNumber);
      }
      if (matched.customerName) {
        setCustomerName(matched.customerName);
      }
    }
  };

  const handleProofImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);

    if (!file.type.startsWith('image/')) {
      setFormError('Please upload a valid image file (JPG, PNG, or WEBP).');
      e.target.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFormError('Selected photo is too large (max 10MB).');
      e.target.value = '';
      return;
    }

    setIsProcessingImage(true);
    try {
      const compressed = await compressProofImage(file);
      setProofImageUrl(compressed);
      setProofFileName(file.name);
      if (onShowToast) {
        onShowToast('Photo evidence attached.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to load photo.');
    } finally {
      setIsProcessingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveProofImage = () => {
    setProofImageUrl(null);
    setProofFileName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedTicketNumber(null);

    if (!firebaseUser || !firebaseUser.emailVerified || !isAuthenticated) {
      onOpenAuth();
      return;
    }

    const cleanName = customerName.trim().slice(0, 120);
    const cleanContact = contactNumber.trim().slice(0, 60);
    const cleanOrderNum = (selectedOrderNumber.trim() || 'WALK-IN / COUNTER').slice(0, 40);
    const cleanDesc = description.trim().slice(0, 800);
    const cleanAffected = affectedItems.trim().slice(0, 300);
    const cleanRefundAcc = refundAccount.trim().slice(0, 160);
    const validProofImage =
      proofImageUrl &&
      proofImageUrl.length >= 30 &&
      proofImageUrl.length <= 220000 &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(proofImageUrl)
        ? proofImageUrl
        : undefined;

    if (!cleanName || !cleanContact) {
      setFormError('Please enter your name and active contact number so our team can reach you.');
      return;
    }

    if (cleanDesc.length < 5) {
      setFormError('Please briefly describe what happened with your order (at least 5 characters).');
      return;
    }

    setIsSubmitting(true);
    const ticketId = `tkt_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    const ticketNumber = `TKT-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowDisplay = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const payload = stripUndefined({
      id: ticketId,
      ticketNumber,
      userId: firebaseUser.uid,
      customerName: cleanName,
      customerEmail: (firebaseUser.email || user?.emailOrContact || 'customer@whitehaven.ph').slice(
        0,
        200
      ),
      contactNumber: cleanContact,
      orderNumber: cleanOrderNum,
      issueType,
      resolutionType,
      affectedItems: cleanAffected || undefined,
      description: cleanDesc,
      refundAccount: resolutionType === 'refund' && cleanRefundAcc ? cleanRefundAcc : undefined,
      proofImageUrl: validProofImage,
      status: 'open' as const,
      createdAtDisplay: nowDisplay.slice(0, 40),
      updatedAtDisplay: nowDisplay.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(doc(db, 'supportTickets', ticketId), payload);
      setSubmittedTicketNumber(ticketNumber);
      setSelectedOrderNumber('');
      setAffectedItems('');
      setDescription('');
      setRefundAccount('');
      handleRemoveProofImage();
      if (onShowToast) {
        onShowToast(`Support request ${ticketNumber} sent to our store team.`);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `supportTickets/${ticketId}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="support-section"
      className="py-8 sm:py-12 md:py-16 bg-[#ECE4D8]/60 border-t border-[#D8C7B6] flex-1"
    >
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 space-y-8">
        {/* Page Header */}
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8DCCF] border border-[#DECDBE] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#8C5332]">
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Order Care & Guarantee</span>
          </div>
          <h2 className="font-serif-cafe text-3xl sm:text-5xl font-bold tracking-tight text-[#2C1810]">
            HELP & REFUNDS
          </h2>
          <p className="text-sm sm:text-base text-[#6F4E37] leading-relaxed">
            Did an order arrive wrong, missing an item, or spilled in transit? Report it directly to our Novaliches baristas and store manager for a fast remake or refund.
          </p>
        </div>

        {/* 3 Guarantee Policy Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-6 space-y-2 shadow-sm">
            <div className="flex items-center gap-2 text-[#8C5332]">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-widest">01. Free Remake</span>
            </div>
            <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
              Wrong or Spilled Drink
            </h3>
            <p className="text-xs text-[#5D4037] leading-relaxed">
              If your drink mix-up, sweetness, or cup seal was off, we will freshly remake it at zero cost or redeliver within Quezon City.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-6 space-y-2 shadow-sm">
            <div className="flex items-center gap-2 text-[#8C5332]">
              <PackageX className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-widest">02. Missing Items</span>
            </div>
            <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
              Incomplete Receipt
            </h3>
            <p className="text-xs text-[#5D4037] leading-relaxed">
              Missing a pastry, rice meal, or drink add-on? Choose immediate item follow-up delivery or an instant refund for the missing item.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-6 space-y-2 shadow-sm">
            <div className="flex items-center gap-2 text-[#8C5332]">
              <Wallet className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-widest">03. Refund Window</span>
            </div>
            <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
              Same-Day Store Review
            </h3>
            <p className="text-xs text-[#5D4037] leading-relaxed">
              Approved GCash, Maya, and Cash refunds are processed same-day during store hours (3:00 PM – 1:00 AM). Card reversals take 1–3 banking days.
            </p>
          </div>
        </div>

        {/* Main Interactive Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Report Form */}
          <div className="lg:col-span-7 rounded-3xl border border-[#D8C7B6] bg-[#FAF7F2] p-5 sm:p-8 shadow-xl space-y-5">
            <div className="border-b border-[#DECDBE] pb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif-cafe text-xl sm:text-2xl font-bold text-[#2C1810]">
                  Report an Order Fault or Refund
                </h3>
                <p className="text-xs text-[#7C6656] mt-0.5">
                  Send your ticket straight to our White Haven store manager queue.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE7DD] border border-[#DECDBE] px-3 py-1 text-[11px] font-bold text-[#5D4037]">
                <Clock className="w-3.5 h-3.5 text-[#8C5332]" />
                <span>~15 min response</span>
              </span>
            </div>

            {!isAuthenticated || !firebaseUser?.emailVerified ? (
              <div className="rounded-2xl border border-[#DECDBE] bg-white p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#EFE7DD] border border-[#DECDBE] text-[#8C5332] flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h4 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                    Sign In to Submit a Refund or Issue Report
                  </h4>
                  <p className="text-xs text-[#6F4E37] leading-relaxed">
                    Logging in links your ticket securely to your account so you can track manager replies, remake approval, and refund payouts in real time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#3D2517] hover:bg-[#2C1810] text-[#FAF7F2] px-6 py-2.5 text-xs font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer active:scale-95"
                >
                  <span>Log In / Sign Up</span>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket} className="space-y-4">
                {submittedTicketNumber && (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-emerald-950 space-y-1">
                      <p className="font-bold">
                        Request {submittedTicketNumber} Submitted!
                      </p>
                      <p className="text-emerald-900 leading-relaxed">
                        Our barista & manager team can see your ticket now. Check the status panel on the right for live updates and manager notes.
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <div className="rounded-2xl border border-red-300 bg-red-50 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span className="font-medium">{formError}</span>
                  </div>
                )}

                {/* Order Selection / Order Number */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#3D2517]">
                    Which order had an issue?
                  </label>
                  {orders.length > 0 && (
                    <select
                      value={selectedOrderNumber}
                      onChange={(e) => handleOrderSelect(e.target.value)}
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    >
                      <option value="">Select from your recent orders (optional)...</option>
                      {orders.map((ord) => (
                        <option key={ord.id} value={ord.orderNumber}>
                          {ord.orderNumber} · ₱{formatPrice(ord.total)} ({ord.createdAt})
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={selectedOrderNumber}
                    onChange={(e) => setSelectedOrderNumber(e.target.value)}
                    placeholder="Enter Order # (e.g. WHC-4821) or Walk-In Receipt"
                    className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] placeholder-[#A8988B] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                  />
                </div>

                {/* Contact Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#3D2517] mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#3D2517] mb-1">
                      Mobile / Contact Number
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder="09XX XXX XXXX"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    />
                  </div>
                </div>

                {/* Issue Type Grid */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#3D2517]">
                    Type of Fault / Issue
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ISSUE_OPTIONS.map((opt) => {
                      const active = issueType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIssueType(opt.id)}
                          className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#3D2517] bg-[#3D2517] text-[#FAF7F2] shadow-sm'
                              : 'border-[#DECDBE] bg-white text-[#2C1810] hover:bg-[#EFE7DD]/70'
                          }`}
                        >
                          <span className="block text-xs font-bold">{opt.label}</span>
                          <span
                            className={`block text-[11px] mt-0.5 ${
                              active ? 'text-amber-200/90' : 'text-[#7C6656]'
                            }`}
                          >
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Resolution Type */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#3D2517]">
                    Preferred Resolution
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {RESOLUTION_OPTIONS.map((resOpt) => {
                      const active = resolutionType === resOpt.id;
                      return (
                        <button
                          key={resOpt.id}
                          type="button"
                          onClick={() => setResolutionType(resOpt.id)}
                          className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#8C5332] bg-[#EFE7DD] ring-1 ring-[#8C5332] text-[#2C1810]'
                              : 'border-[#DECDBE] bg-white text-[#5D4037] hover:bg-[#FAF7F2]'
                          }`}
                        >
                          <span className="block text-xs font-bold text-[#2C1810]">
                            {resOpt.label}
                          </span>
                          <span className="block text-[10px] text-[#7C6656] mt-0.5 leading-snug">
                            {resOpt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Conditional Refund Account Details */}
                {resolutionType === 'refund' && (
                  <div>
                    <label className="block text-xs font-bold text-[#3D2517] mb-1">
                      GCash / Maya Account for Refund (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={refundAccount}
                      onChange={(e) => setRefundAccount(e.target.value)}
                      placeholder="e.g. GCash 0917-XXX-XXXX (Juan Dela Cruz) or Cash at Counter"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    />
                  </div>
                )}

                {/* Affected Items */}
                <div>
                  <label className="block text-xs font-bold text-[#3D2517] mb-1">
                    Affected Drink / Food Items (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={affectedItems}
                    onChange={(e) => setAffectedItems(e.target.value)}
                    placeholder="e.g. 1x Large Iced Spanish Latte, 1x White House Sandwich"
                    className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                  />
                </div>

                {/* Description */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-[#3D2517]">
                      Describe What Happened
                    </label>
                    <span className="text-[10px] text-[#7C6656] tabular-nums">
                      {description.length}/800
                    </span>
                  </div>
                  <textarea
                    required
                    rows={3}
                    maxLength={800}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Please share details (e.g. ordered Large Oat Milk Latte, received regular milk or missing straw/lid cracked)..."
                    className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2.5 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332] resize-none"
                  />
                </div>

                {/* Upload Photo Evidence */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#3D2517]">
                      Upload Photo Proof (Optional)
                    </label>
                    <span className="text-[10px] text-[#7C6656]">
                      Wrong order, spill, or receipt
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/*"
                    onChange={handleProofImageSelect}
                    className="hidden"
                  />

                  {!proofImageUrl ? (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-2xl border-2 border-dashed border-[#D8C7B6] bg-white hover:bg-[#EFE7DD]/60 hover:border-[#8C5332] px-4 py-4 flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#EFE7DD] text-[#8C5332] flex items-center justify-center shrink-0">
                        <ImagePlus className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-[#2C1810]">
                          {isProcessingImage ? 'Compressing photo...' : 'Tap to Upload an Image'}
                        </span>
                        <span className="block text-[11px] text-[#7C6656]">
                          JPG, PNG, or WEBP · Automatically resized for fast upload
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-[#DECDBE] bg-white p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setPreviewImageModalUrl(proofImageUrl)}
                          className="relative group w-16 h-16 rounded-xl overflow-hidden border border-[#DECDBE] shrink-0 cursor-pointer"
                          title="Click to preview image"
                        >
                          <img
                            src={proofImageUrl}
                            alt="Uploaded refund proof"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <ZoomIn className="w-4 h-4 text-white" />
                          </div>
                        </button>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-[#2C1810] truncate">
                            {proofFileName || 'Attached Order Photo'}
                          </span>
                          <span className="block text-[11px] text-emerald-700 font-semibold mt-0.5">
                            Ready to attach with ticket
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-lg border border-[#DECDBE] bg-[#FAF7F2] hover:bg-[#EFE7DD] text-[11px] font-semibold text-[#3D2517] cursor-pointer"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveProofImage}
                          title="Remove photo"
                          className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || isProcessingImage}
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-[#3D2517] hover:bg-[#2C1810] disabled:opacity-60 text-[#FAF7F2] py-3 px-6 text-xs font-bold uppercase tracking-wider shadow-lg transition-all cursor-pointer active:scale-95"
                >
                  <Send className="w-3.5 h-3.5 text-amber-300" />
                  <span>{isSubmitting ? 'Submitting Request...' : 'Submit Help / Refund Request'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Right Column: My Requests & Store Direct Support */}
          <div className="lg:col-span-5 space-y-5">
            {/* Live Ticket Tracker */}
            <div className="rounded-3xl border border-[#D8C7B6] bg-[#FAF7F2] p-5 sm:p-6 shadow-lg space-y-4">
              <div className="flex items-center justify-between border-b border-[#DECDBE] pb-3">
                <div>
                  <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                    My Submitted Requests
                  </h3>
                  <p className="text-[11px] text-[#7C6656]">
                    Real-time updates from White Haven staff
                  </p>
                </div>
                {myTickets.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#3D2517] text-amber-300 text-[11px] font-bold tabular-nums">
                    {myTickets.length}
                  </span>
                )}
              </div>

              {!isAuthenticated || !firebaseUser?.emailVerified ? (
                <p className="text-xs text-[#7C6656] py-6 text-center">
                  Sign in to view your submitted issue reports and refund statuses.
                </p>
              ) : isLoadingTickets ? (
                <p className="text-xs text-[#7C6656] py-6 text-center">
                  Loading your support requests...
                </p>
              ) : myTickets.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <MessageSquareText className="w-7 h-7 text-[#C5B4A5] mx-auto" />
                  <p className="text-xs font-semibold text-[#5D4037]">
                    No issue or refund requests yet.
                  </p>
                  <p className="text-[11px] text-[#7C6656]">
                    Any report you submit on the left appears here immediately with live resolution status.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {myTickets.map((ticket) => {
                    const badge = TICKET_STATUS_META[ticket.status] || TICKET_STATUS_META.open;
                    const issueLabel =
                      ISSUE_OPTIONS.find((i) => i.id === ticket.issueType)?.label || ticket.issueType;
                    const resLabel =
                      RESOLUTION_OPTIONS.find((r) => r.id === ticket.resolutionType)?.label ||
                      ticket.resolutionType;

                    return (
                      <div
                        key={ticket.id}
                        className="rounded-2xl border border-[#DECDBE] bg-white p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#2C1810]">
                                {ticket.ticketNumber}
                              </span>
                              <span className="text-[11px] font-semibold text-[#8C5332]">
                                · {ticket.orderNumber}
                              </span>
                            </div>
                            <span className="text-[10px] text-[#7C6656] block mt-0.5">
                              {ticket.createdAtDisplay}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                          <span className="rounded-md bg-[#EFE7DD] px-2 py-0.5 text-[#4A2E1B]">
                            {issueLabel}
                          </span>
                          <span className="rounded-md bg-[#FAF7F2] border border-[#DECDBE] px-2 py-0.5 text-[#8C5332]">
                            Requested: {resLabel}
                          </span>
                        </div>

                        {ticket.affectedItems && (
                          <p className="text-[11px] font-semibold text-[#3D2517]">
                            Items: {ticket.affectedItems}
                          </p>
                        )}

                        <p className="text-xs text-[#5D4037] leading-relaxed">
                          {ticket.description}
                        </p>

                        {ticket.proofImageUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewImageModalUrl(ticket.proofImageUrl || null)}
                            className="group inline-flex items-center gap-2.5 rounded-xl border border-[#DECDBE] bg-[#FAF7F2] hover:bg-[#EFE7DD] p-2 transition-colors cursor-pointer"
                          >
                            <img
                              src={ticket.proofImageUrl}
                              alt={`Photo proof for ${ticket.ticketNumber}`}
                              className="w-12 h-12 rounded-lg object-cover border border-[#DECDBE]"
                            />
                            <span className="text-[11px] font-semibold text-[#5D4037] flex items-center gap-1">
                              <ZoomIn className="w-3.5 h-3.5 text-[#8C5332]" />
                              <span>View Uploaded Photo</span>
                            </span>
                          </button>
                        )}

                        {ticket.adminResponse && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 block">
                              White Haven Store Response
                            </span>
                            <p className="text-emerald-950 leading-relaxed">
                              {ticket.adminResponse}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Direct Store Counter Box */}
            <div className="rounded-3xl border border-[#D8C7B6] bg-[#3D2517] text-[#FAF7F2] p-5 sm:p-6 space-y-3 shadow-lg">
              <h4 className="font-serif-cafe text-lg font-bold text-amber-200">
                Need Urgent Barista Help?
              </h4>
              <p className="text-xs text-[#E8DCCF] leading-relaxed">
                For orders currently being prepared or just delivered in Novaliches / Quezon City, you can also call or visit our counter directly.
              </p>
              <div className="space-y-2 pt-1 text-xs">
                <div className="flex items-center gap-2 text-amber-200 font-semibold">
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{CAFE_INFO.phone}</span>
                </div>
                <div className="flex items-start gap-2 text-[#E8DCCF]">
                  <MapPin className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>{CAFE_INFO.address}</span>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onExploreMenu}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#8C5332] hover:bg-[#A0633F] text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Back to Cafe Menu</span>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-200" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Image Preview Modal */}
      {previewImageModalUrl && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setPreviewImageModalUrl(null)}
        >
          <div
            className="relative max-w-lg w-full rounded-2xl overflow-hidden bg-[#FAF7F2] border border-[#DECDBE] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#2C1810] text-white flex items-center justify-between">
              <span className="font-serif-cafe text-sm font-bold">Uploaded Order Proof</span>
              <button
                type="button"
                onClick={() => setPreviewImageModalUrl(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black/5 flex items-center justify-center">
              <img
                src={previewImageModalUrl}
                alt="Order fault evidence full preview"
                className="max-h-[75dvh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
