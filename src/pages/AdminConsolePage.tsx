import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck,
  IndianRupee,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { kumbhparkApi } from '../services/apiClient';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  CrowdLevel,
  EventCategory,
  FeedbackEntry,
  OwnerPayout,
  ParkingDocument,
  PlatformSettings,
  SupportMessage,
  VisitorRecord,
} from '../types';
import {
  formatDateIST,
  formatDateTimeIST,
  formatINR,
  formatTime12h,
} from '../utils/formatters';

interface AdminConsolePageProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab =
  | 'pending'
  | 'listings'
  | 'users'
  | 'bookings'
  | 'reports'
  | 'support'
  | 'events'
  | 'finance'
  | 'audit';

export const AdminConsolePage: React.FC<AdminConsolePageProps> = ({ onNavigate }) => {
  const {
    currentUser,
    listings,
    users,
    bookings,
    auditLogs,
    reports,
    areas,
    events,
    moderateListing,
    toggleSuspendListing,
    updateListingCapacity,
    toggleSuspendUser,
    promoteUserToAdmin,
    adminOverrideBooking,
    resolveReport,
    refreshAuditLogs,
    refreshEvents,
  } = useKumbhPark();

  const [activeTab, setActiveTab] = useState<AdminTab>('pending');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [capacityInputs, setCapacityInputs] = useState<Record<string, string>>({});
  const [docNotes, setDocNotes] = useState<Record<string, string>>({});
  const [supportNotes, setSupportNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Extended admin state from backend
  const [documents, setDocuments] = useState<ParkingDocument[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [visitorRecords, setVisitorRecords] = useState<VisitorRecord[]>([]);
  const [feedbackEntries, setFeedbackEntries] = useState<FeedbackEntry[]>([]);
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<EventCategory>('shahi_snan');
  const [eventDate, setEventDate] = useState('2027-08-29');
  const [eventStartTime, setEventStartTime] = useState('05:00');
  const [eventEndTime, setEventEndTime] = useState('17:00');
  const [eventArea, setEventArea] = useState('Panchavati');
  const [eventCrowd, setEventCrowd] = useState<CrowdLevel>('high');
  const [eventAdvisory, setEventAdvisory] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [payouts, setPayouts] = useState<OwnerPayout[]>([]);
  const [financials, setFinancials] = useState<{
    gmvInr: number;
    platformCommissionInr: number;
    paidBookingsCount: number;
    settledPayoutsInr: number;
  }>({ gmvInr: 0, platformCommissionInr: 0, paidBookingsCount: 0, settledPayoutsInr: 0 });
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [commissionPct, setCommissionPct] = useState('10');
  const [taxPct, setTaxPct] = useState('0');
  const [holdMinutes, setHoldMinutes] = useState('15');
  const [freeCancelHours, setFreeCancelHours] = useState('4');

  // Payout form state
  const [payoutOwnerId, setPayoutOwnerId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutRef, setPayoutRef] = useState('');

  // Filters (FR-ADM-05)
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadExtendedAdminData = useCallback(async () => {
    const [ovRes, docRes, supRes, setRes, payRes, visRes, fbRes] = await Promise.all([
      kumbhparkApi.adminOverview(),
      kumbhparkApi.adminListDocuments(),
      kumbhparkApi.adminListSupportMessages(),
      kumbhparkApi.adminGetSettings(),
      kumbhparkApi.adminListPayouts(),
      kumbhparkApi.adminListVisitors(),
      kumbhparkApi.adminListFeedback(),
    ]);
    if (ovRes.body.success && ovRes.body.data?.financials) {
      setFinancials(ovRes.body.data.financials);
    }
    if (docRes.body.success && docRes.body.data) {
      setDocuments(docRes.body.data.documents);
    }
    if (supRes.body.success && supRes.body.data) {
      setSupportMessages(supRes.body.data.supportMessages);
    }
    if (setRes.body.success && setRes.body.data?.settings) {
      const s = setRes.body.data.settings;
      setSettings(s);
      setCommissionPct(String(s.commissionBps / 100));
      setTaxPct(String(s.taxBps / 100));
      setHoldMinutes(String(s.bookingHoldMinutes));
      setFreeCancelHours(String(s.cancellationFreeHours));
    }
    if (payRes.body.success && payRes.body.data) {
      setPayouts(payRes.body.data.payouts);
    }
    if (visRes.body.success && visRes.body.data) {
      setVisitorRecords(visRes.body.data.visitors);
    }
    if (fbRes.body.success && fbRes.body.data) {
      setFeedbackEntries(fbRes.body.data.feedback);
    }
  }, []);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      loadExtendedAdminData();
    }
  }, [currentUser, loadExtendedAdminData]);

  const pendingListings = useMemo(
    () => listings.filter((s) => s.status === 'pending'),
    [listings]
  );

  const pendingDocuments = useMemo(
    () => documents.filter((d) => d.verificationStatus === 'pending'),
    [documents]
  );

  const approvedListings = useMemo(
    () => listings.filter((s) => s.status === 'approved' && !s.suspendedByAdmin),
    [listings]
  );

  const acceptedBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'accepted' || b.status === 'completed').length,
    [bookings]
  );

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const openSupportCount = useMemo(
    () => supportMessages.filter((m) => m.status !== 'resolved').length,
    [supportMessages]
  );

  const owners = useMemo(
    () => users.filter((u) => u.role === 'owner' && u.status !== 'deleted'),
    [users]
  );

  const areaCounts = useMemo(() => {
    return areas
      .map((a) => ({
        name: a.name,
        total: listings.filter((s) => s.area === a.name && s.status !== 'removed').length,
        approved: listings.filter(
          (s) => s.area === a.name && s.status === 'approved' && !s.suspendedByAdmin
        ).length,
      }))
      .filter((x) => x.total > 0);
  }, [areas, listings]);

  if (!currentUser || currentUser.role !== 'admin') {
    return null;
  }

  const handleModerate = async (listingId: string, decision: 'approved' | 'rejected') => {
    setBusyKey(listingId);
    const res = await moderateListing(listingId, decision, rejectReasons[listingId]);
    setBusyKey(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadExtendedAdminData();
  };

  const handleVerifyDoc = async (docId: string, status: 'verified' | 'rejected') => {
    setBusyKey(docId);
    const { body } = await kumbhparkApi.adminVerifyDocument(docId, status, docNotes[docId]);
    setBusyKey(null);
    setFeedback({ ok: body.success, text: body.message || `Document ${status}.` });
    if (body.success) {
      await loadExtendedAdminData();
      await refreshAuditLogs();
    }
  };

  const handleListingSuspend = async (listingId: string) => {
    const reason = actionReasons[listingId] || '';
    const res = await toggleSuspendListing(listingId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleCapacityUpdate = async (listingId: string, currentCapacity: number) => {
    const nextCap = Number(capacityInputs[listingId] ?? currentCapacity);
    const reason = actionReasons[listingId] || 'Admin capacity adjustment';
    const res = await updateListingCapacity(listingId, nextCap, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleUserSuspend = async (userId: string) => {
    const reason = actionReasons[userId] || '';
    const res = await toggleSuspendUser(userId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handlePromoteAdmin = async (userId: string) => {
    const reason = actionReasons[userId] || '';
    const res = await promoteUserToAdmin(userId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleBookingOverride = async (bookingId: string) => {
    const reason = actionReasons[bookingId] || '';
    const res = await adminOverrideBooking(bookingId, reason);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadExtendedAdminData();
  };

  const handleResolveSupport = async (id: string, status: 'in_progress' | 'resolved') => {
    const note = supportNotes[id] || '';
    const { body } = await kumbhparkApi.adminResolveSupportMessage(id, status, note);
    setFeedback({ ok: body.success, text: body.message || 'Support ticket updated.' });
    if (body.success) {
      await loadExtendedAdminData();
      await refreshAuditLogs();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const { body } = await kumbhparkApi.adminUpdateSettings({
      commissionBps: Math.round(Number(commissionPct) * 100),
      taxBps: Math.round(Number(taxPct) * 100),
      bookingHoldMinutes: Math.round(Number(holdMinutes)),
      cancellationFreeHours: Math.round(Number(freeCancelHours)),
    });
    setFeedback({ ok: body.success, text: body.message || 'Settings updated.' });
    if (body.success) {
      await loadExtendedAdminData();
      await refreshAuditLogs();
    }
  };

  const handleSettlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const { body } = await kumbhparkApi.adminCreatePayout({
      ownerId: payoutOwnerId,
      amountInr: Number(payoutAmount),
      referenceNote: payoutRef,
    });
    setFeedback({ ok: body.success, text: body.message || 'Payout recorded.' });
    if (body.success) {
      setPayoutAmount('');
      setPayoutRef('');
      await loadExtendedAdminData();
      await refreshAuditLogs();
    }
  };

  const exportCsv = async (scope: 'listings' | 'bookings') => {
    const res = await kumbhparkApi.adminExportCsv(scope);
    if (!res.ok || !res.csv) {
      setFeedback({ ok: false, text: 'Export failed.' });
      return;
    }
    const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kumbhpark_${scope}_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await refreshAuditLogs();
    setFeedback({ ok: true, text: `Exported ${scope} CSV and recorded entry in audit log.` });
  };

  const q = searchText.trim().toLowerCase();

  const filteredUsers = users.filter((u) => {
    if (u.status === 'deleted') return false;
    const matchText =
      !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || u.status === statusFilter || u.role === statusFilter;
    return matchText && matchStatus;
  });

  const filteredListings = listings.filter((s) => {
    if (s.status === 'removed') return false;
    const matchText =
      !q || s.title.toLowerCase().includes(q) || s.area.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'suspended' ? s.suspendedByAdmin : s.status === statusFilter);
    return matchText && matchStatus;
  });

  const filteredBookings = bookings.filter((b) => {
    const space = listings.find((s) => s.id === b.parkingId);
    const matchText =
      !q ||
      b.referenceCode.toLowerCase().includes(q) ||
      (space?.title || '').toLowerCase().includes(q) ||
      b.vehicleNumber.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'flagged' ? Boolean(b.flaggedForAdminReview) : b.status === statusFilter);
    return matchText && matchStatus;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#059669]">
            Operator · {currentUser.name} (Admin)
          </p>
          <h1 className="font-display text-3xl font-bold text-[#0F172A]">
            Moderation &amp; operations console
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="self-start sm:self-auto min-h-[40px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#059669]"
        >
          View public site
        </button>
      </div>

      {/* Overview Metric Cards (FR-ADM-01) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4" aria-label="Platform metrics">
        <article className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#64748B]">Pending review</span>
          <span className="font-display text-3xl font-bold text-[#EA580C] tabular-nums">
            {pendingListings.length}
          </span>
          <span className="text-[11px] text-[#64748B]">
            {pendingDocuments.length} pending doc(s)
          </span>
        </article>
        <article className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#64748B]">Approved listings</span>
          <span className="font-display text-3xl font-bold text-[#059669] tabular-nums">
            {approvedListings.length}
          </span>
          <span className="text-[11px] text-[#64748B] tabular-nums">
            Across {areaCounts.length} Nashik areas
          </span>
        </article>
        <article className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#64748B]">Registered users</span>
          <span className="font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {users.filter((u) => u.status !== 'deleted').length}
          </span>
          <span className="text-[11px] text-[#64748B] tabular-nums">
            {users.filter((u) => u.role === 'visitor').length} Visitors ·{' '}
            {owners.length} Owners
          </span>
        </article>
        <article className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#64748B]">Confirmed bookings</span>
          <span className="font-display text-3xl font-bold text-[#0F172A] tabular-nums">
            {acceptedBookingsCount}
          </span>
          <span className="text-[11px] text-[#059669] font-medium">
            {financials.paidBookingsCount} paid online
          </span>
        </article>
        <article className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#64748B]">Platform GMV</span>
          <span className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {formatINR(financials.gmvInr)}
          </span>
          <span className="text-[11px] text-[#64748B]">
            Comm: {formatINR(financials.platformCommissionInr)}
          </span>
        </article>
      </section>

      {/* Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
        role="tablist"
      >
        {(
          [
            { id: 'pending', label: `Pending (${pendingListings.length})` },
            { id: 'listings', label: 'Listings & Capacity' },
            { id: 'users', label: 'Users' },
            { id: 'bookings', label: 'Bookings' },
            { id: 'reports', label: `Abuse (${openReportsCount})` },
            { id: 'support', label: `Support (${openSupportCount})` },
            { id: 'events', label: `Events & Feedback (${events.length})` },
            { id: 'finance', label: 'Finance & Settings' },
            { id: 'audit', label: 'Reports & Audit' },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setSearchText('');
              setStatusFilter('all');
              setFeedback(null);
            }}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#059669] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
              : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search / Filter bar for Listings, Users, Bookings */}
      {(activeTab === 'listings' || activeTab === 'users' || activeTab === 'bookings') && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] p-3.5 rounded-2xl border border-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full sm:w-auto min-w-0 min-h-[38px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs"
            >
              <option value="all">All statuses</option>
              {activeTab === 'listings' && (
                <>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                  <option value="suspended">Suspended</option>
                </>
              )}
              {activeTab === 'users' && (
                <>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="visitor">Role: Visitor</option>
                  <option value="owner">Role: Owner</option>
                  <option value="admin">Role: Admin</option>
                </>
              )}
              {activeTab === 'bookings' && (
                <>
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                  <option value="flagged">Flagged for review</option>
                </>
              )}
            </select>
          </div>

          {(activeTab === 'listings' || activeTab === 'bookings') && (
            <button
              type="button"
              onClick={() => exportCsv(activeTab)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:border-[#059669]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          )}
        </div>
      )}

      {/* TAB 1: Pending Moderation Queue & Documents */}
      {activeTab === 'pending' && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {pendingListings.length === 0 ? (
              <div className="lg:col-span-2 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center">
                <p className="text-sm font-semibold text-[#0F172A]">Moderation queue is clear</p>
                <p className="text-xs text-[#475569] mt-1">
                  All submitted parking spaces have been reviewed.
                </p>
              </div>
            ) : (
              pendingListings.map((space) => {
                const owner = users.find((u) => u.id === space.ownerId);
                return (
                  <article
                    key={space.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-2.5">
                      <header className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="font-display text-lg font-bold text-[#0F172A]">
                            {space.title}
                          </h2>
                          <p className="text-xs text-[#475569]">
                            Owner: {owner?.name || space.ownerName || 'Unknown'} · Area: {space.area}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#059669] tabular-nums whitespace-nowrap">
                          {formatINR(space.pricePerHour)}/hr · Cap {space.capacity}
                        </span>
                      </header>
                      <p className="text-sm text-[#475569] leading-relaxed">{space.description}</p>
                      <div className="text-xs text-[#475569] bg-[#F8FAFC] rounded-xl p-3 border border-[#E2E8F0] flex flex-col gap-1">
                        <span>
                          <strong>Landmark:</strong> {space.landmarkNote}
                        </span>
                        {space.fullAddress && (
                          <span>
                            <strong>Full address:</strong> {space.fullAddress}
                          </span>
                        )}
                        <span>
                          <strong>Vehicle support:</strong> {space.vehicleType}
                          {space.otherCategories?.length
                            ? ` · Other: ${space.otherCategories.join(', ')}`
                            : ''}
                        </span>
                      </div>
                      {space.photos && space.photos.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {space.photos.map((photo) => {
                            const src = photo.url || photo.dataUrl;
                            if (!src) return null;
                            return (
                              <img
                                key={photo.id}
                                src={src}
                                alt={space.title}
                                className="w-full h-16 object-cover rounded-lg border border-[#E2E8F0]"
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2.5 pt-3 border-t border-[#E2E8F0]">
                      <input
                        type="text"
                        value={rejectReasons[space.id] || ''}
                        onChange={(e) =>
                          setRejectReasons((prev) => ({ ...prev, [space.id]: e.target.value }))
                        }
                        placeholder="Rejection reason (mandatory if rejecting)..."
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                      />
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={busyKey === space.id}
                          onClick={() => handleModerate(space.id, 'approved')}
                          className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-xs font-semibold disabled:opacity-50"
                        >
                          Approve listing
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === space.id}
                          onClick={() => handleModerate(space.id, 'rejected')}
                          className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA] hover:bg-[#DC2626] hover:text-white transition-colors text-xs font-semibold disabled:opacity-50"
                        >
                          Reject with reason
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Property Verification Documents */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Property Ownership &amp; Authority Documents ({documents.length})
              </h2>
            </div>
            {documents.length === 0 ? (
              <p className="text-xs text-[#64748B]">No verification documents submitted yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {documents.map((doc) => {
                  const space = listings.find((l) => l.id === doc.parkingId);
                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">{doc.docLabel}</p>
                          <p className="text-[11px] text-[#475569]">
                            {space?.title || doc.parkingId} · {doc.docType}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B] truncate max-w-xs">
                            Ref: {doc.fileRef}
                          </p>
                        </div>
                        <StatusTag
                          status={
                            doc.verificationStatus === 'verified'
                              ? 'approved'
                              : doc.verificationStatus
                          }
                        />
                      </div>
                      {doc.verificationStatus === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                          <input
                            type="text"
                            value={docNotes[doc.id] || ''}
                            onChange={(e) =>
                              setDocNotes((prev) => ({ ...prev, [doc.id]: e.target.value }))
                            }
                            placeholder="Verification note..."
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-white border border-[#CBD5E1] text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyKey === doc.id}
                            onClick={() => handleVerifyDoc(doc.id, 'verified')}
                            className="min-h-[34px] px-3 rounded-lg bg-[#059669] text-white text-xs font-semibold disabled:opacity-50"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === doc.id}
                            onClick={() => handleVerifyDoc(doc.id, 'rejected')}
                            className="min-h-[34px] px-3 rounded-lg bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA] text-xs font-semibold disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: All Listings & Capacity Management */}
      {activeTab === 'listings' && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Listing &amp; Area</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Rate / Capacity</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Reason &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredListings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#64748B]">
                    No listings match the current filter.
                  </td>
                </tr>
              ) : (
                filteredListings.map((space) => (
                <tr key={space.id}>
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-[#0F172A]">{space.title}</div>
                    <div className="text-xs text-[#64748B]">{space.area}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-[#059669]">
                      {formatINR(space.pricePerHour)}/hr
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Capacity for ${space.title}`}
                        value={capacityInputs[space.id] ?? String(space.capacity)}
                        onChange={(e) =>
                          setCapacityInputs((prev) => ({ ...prev, [space.id]: e.target.value }))
                        }
                        className="w-16 min-h-[30px] px-2 rounded-lg border border-[#CBD5E1] text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleCapacityUpdate(space.id, space.capacity)}
                        className="min-h-[30px] px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold text-[#0F172A] hover:border-[#059669]"
                      >
                        Set cap
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {space.suspendedByAdmin ? (
                      <StatusTag status="suspended" />
                    ) : (
                      <StatusTag status={space.status === 'removed' ? 'cancelled' : space.status} />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={actionReasons[space.id] || ''}
                        onChange={(e) =>
                          setActionReasons((prev) => ({ ...prev, [space.id]: e.target.value }))
                        }
                        placeholder="Audit reason..."
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] text-xs w-40"
                      />
                      <button
                        type="button"
                        onClick={() => handleListingSuspend(space.id)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                          space.suspendedByAdmin
                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#059669]/20'
                            : 'bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA]'
                        }`}
                      >
                        {space.suspendedByAdmin ? 'Reactivate' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 3: Users & Suspension */}
      {activeTab === 'users' && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">User</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Role</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Moderation Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#64748B]">
                    No users match the current filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                <tr key={user.id}>
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-[#0F172A]">{user.name}</div>
                    <div className="text-xs font-mono text-[#64748B]">{user.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize text-[#0F172A]">
                    {user.role}
                  </td>
                  <td className="px-4 py-3">
                    <StatusTag status={user.status === 'suspended' ? 'suspended' : 'active'} />
                  </td>
                  <td className="px-4 py-3">
                    {user.id === currentUser.id ? (
                      <span className="text-xs text-[#64748B]">Current operator</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={actionReasons[user.id] || ''}
                          onChange={(e) =>
                            setActionReasons((prev) => ({ ...prev, [user.id]: e.target.value }))
                          }
                          placeholder="Reason (required)..."
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] text-xs w-40"
                        />
                        <button
                          type="button"
                          onClick={() => handleUserSuspend(user.id)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                            user.status === 'suspended'
                              ? 'bg-[#ECFDF5] text-[#065F46] border border-[#059669]/20'
                              : 'bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA]'
                          }`}
                        >
                          {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                        {user.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handlePromoteAdmin(user.id)}
                            className="min-h-[34px] px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
                          >
                            Promote to Admin
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 4: Bookings Oversight */}
      {activeTab === 'bookings' && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Ref &amp; Space</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Date &amp; Time (IST)</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Amount / Payment</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#475569]">Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#64748B]">
                    No bookings match the current filter.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => {
                const space = listings.find((s) => s.id === b.parkingId);
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-[#059669]">
                        {b.referenceCode}
                      </div>
                      <div className="text-xs text-[#0F172A]">
                        {b.listingTitle || space?.title} · {b.vehicleNumber}
                      </div>
                      {b.flaggedForAdminReview && (
                        <span className="text-[11px] font-semibold text-[#DC2626]">
                          Flagged: account/listing suspended
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#475569]">
                      {formatDateIST(b.date)} · {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono">
                      <span className="font-bold text-[#0F172A]">
                        {formatINR(b.estimatedAmountInr)}
                      </span>{' '}
                      <span className="uppercase text-[10px] text-[#64748B]">
                        ({b.paymentStatus || 'pending'})
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status={b.status} />
                    </td>
                    <td className="px-4 py-3">
                      {b.status === 'pending' || b.status === 'accepted' ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={actionReasons[b.id] || ''}
                            onChange={(e) =>
                              setActionReasons((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            placeholder="Override reason..."
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] text-xs w-36"
                          />
                          <button
                            type="button"
                            onClick={() => handleBookingOverride(b.id)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA] text-xs font-semibold whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B]">Finalized</span>
                      )}
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 5: Abuse Reports Queue */}
      {activeTab === 'reports' && (
        <section className="flex flex-col gap-4">
          {reports.length === 0 ? (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">No abuse reports submitted</p>
            </div>
          ) : (
            reports.map((rep) => (
              <article
                key={rep.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3"
              >
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      {rep.targetLabel} ({rep.targetType})
                    </h2>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {rep.reportCount} report(s) · Updated {formatDateTimeIST(rep.updatedAt)}
                    </p>
                  </div>
                  <StatusTag status={rep.status} />
                </header>
                <ul className="list-disc pl-5 text-xs text-[#475569] space-y-1">
                  {rep.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
                {rep.status !== 'closed' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                    <input
                      type="text"
                      value={actionReasons[rep.id] || ''}
                      onChange={(e) =>
                        setActionReasons((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Resolution note..."
                      className="min-h-[36px] px-3 rounded-xl border border-[#CBD5E1] text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await resolveReport(
                          rep.id,
                          'reviewed',
                          actionReasons[rep.id] || 'Reviewed'
                        );
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#EFF6FF] text-[#1E3A8A] border border-[#1D4ED8]/20 text-xs font-semibold"
                    >
                      Mark reviewed
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await resolveReport(
                          rep.id,
                          'closed',
                          actionReasons[rep.id] || 'Closed'
                        );
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#059669] text-white text-xs font-semibold"
                    >
                      Close report
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 6: Support Messages & Complaints */}
      {activeTab === 'support' && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Contact &amp; Support Inbox ({supportMessages.length})
            </h2>
          </div>
          {supportMessages.length === 0 ? (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#475569]">
              No support messages yet.
            </div>
          ) : (
            supportMessages.map((msg) => (
              <article
                key={msg.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#059669]">
                      {msg.referenceCode}
                    </span>
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      {msg.name} ({msg.email}) · <span className="capitalize">{msg.topic}</span>
                    </h3>
                    <p className="text-[11px] text-[#64748B]">
                      Submitted {formatDateTimeIST(msg.createdAt)}
                    </p>
                  </div>
                  <StatusTag
                    status={msg.status === 'resolved' ? 'approved' : msg.status === 'in_progress' ? 'reviewed' : 'open'}
                    labelOverride={msg.status.replace('_', ' ')}
                  />
                </div>
                <p className="text-sm text-[#475569] leading-relaxed">{msg.message}</p>
                {msg.resolutionNote && (
                  <p className="text-xs text-[#065F46] bg-[#ECFDF5] rounded-xl p-2.5">
                    Resolution: {msg.resolutionNote}
                  </p>
                )}
                {msg.status !== 'resolved' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                    <input
                      type="text"
                      value={supportNotes[msg.id] || ''}
                      onChange={(e) =>
                        setSupportNotes((prev) => ({ ...prev, [msg.id]: e.target.value }))
                      }
                      placeholder="Resolution note (required)..."
                      className="flex-1 min-h-[36px] px-3 rounded-xl border border-[#CBD5E1] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolveSupport(msg.id, 'in_progress')}
                      className="min-h-[36px] px-3 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A]"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveSupport(msg.id, 'resolved')}
                      className="min-h-[36px] px-3 rounded-xl bg-[#059669] text-white text-xs font-semibold"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 6B: Events, Feedback & Visitors Directory */}
      {activeTab === 'events' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const { body } = await kumbhparkApi.createEvent({
                  title: eventTitle,
                  category: eventCategory,
                  date: eventDate,
                  startTime: eventStartTime,
                  endTime: eventEndTime,
                  locationArea: eventArea,
                  description: eventDesc,
                  expectedCrowdLevel: eventCrowd,
                  parkingAdvisory: eventAdvisory,
                });
                setFeedback({ ok: body.success, text: body.message || 'Event created.' });
                if (body.success) {
                  setEventTitle('');
                  setEventDesc('');
                  setEventAdvisory('');
                  await refreshEvents();
                  await refreshAuditLogs();
                }
              }}
              className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3"
            >
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Create Kumbh Mela Event
              </h2>
              <input
                type="text"
                required
                minLength={3}
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event title (e.g. Kartik Snan Advisory)"
                className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Event category"
                  value={eventCategory}
                  onChange={(e) => setEventCategory(e.target.value as EventCategory)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                >
                  <option value="shahi_snan">Shahi Snan</option>
                  <option value="parvani">Parvani</option>
                  <option value="procession">Procession</option>
                  <option value="advisory">Traffic Advisory</option>
                </select>
                <select
                  aria-label="Crowd level"
                  value={eventCrowd}
                  onChange={(e) => setEventCrowd(e.target.value as CrowdLevel)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                >
                  <option value="moderate">Moderate crowd</option>
                  <option value="high">High crowd</option>
                  <option value="extreme">Extreme crowd</option>
                </select>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  required
                  value={eventArea}
                  onChange={(e) => setEventArea(e.target.value)}
                  placeholder="Area (e.g. Panchavati)"
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                />
                <input
                  type="time"
                  required
                  value={eventStartTime}
                  onChange={(e) => setEventStartTime(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                />
                <input
                  type="time"
                  required
                  value={eventEndTime}
                  onChange={(e) => setEventEndTime(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                />
              </div>
              <input
                type="text"
                required
                minLength={5}
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                placeholder="Event summary"
                className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
              />
              <textarea
                rows={2}
                required
                minLength={5}
                value={eventAdvisory}
                onChange={(e) => setEventAdvisory(e.target.value)}
                placeholder="Parking & traffic advisory note..."
                className="px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
              />
              <button
                type="submit"
                className="self-start min-h-[40px] px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold"
              >
                Publish Event
              </button>
            </form>

            <div className="lg:col-span-7 flex flex-col gap-3">
              {events.map((ev) => (
                <article
                  key={ev.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#0F172A]">{ev.title}</h3>
                      <p className="text-xs text-[#475569]">
                        {ev.date} · {ev.startTime}–{ev.endTime} · {ev.locationArea} ({ev.expectedCrowdLevel})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0]">
                        {ev.status}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const { body } = await kumbhparkApi.deleteEvent(ev.id);
                          setFeedback({ ok: body.success, text: body.message || 'Event deleted.' });
                          if (body.success) await refreshEvents();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#7F1D1D] text-[11px] font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#475569]">{ev.parkingAdvisory}</p>
                </article>
              ))}
            </div>
          </div>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                User Feedback ({feedbackEntries.length})
              </h2>
              {feedbackEntries.length === 0 ? (
                <p className="text-xs text-[#64748B]">No feedback submitted yet.</p>
              ) : (
                feedbackEntries.map((fb) => (
                  <article key={fb.id} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A]">
                        {fb.subject} ({fb.rating}★)
                      </span>
                      <span className="text-[11px] font-semibold text-[#059669]">{fb.status}</span>
                    </div>
                    <p className="text-xs text-[#475569]">{fb.message}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {fb.authorName} ({fb.role}) · {fb.category}
                    </p>
                    {fb.status !== 'resolved' && (
                      <div className="flex gap-2 mt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const { body } = await kumbhparkApi.adminUpdateFeedback(fb.id, 'resolved');
                            setFeedback({ ok: body.success, text: body.message || 'Feedback resolved.' });
                            if (body.success) await loadExtendedAdminData();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#059669] text-white text-[11px] font-semibold"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Registered Visitors Collection ({visitorRecords.length})
              </h2>
              {visitorRecords.length === 0 ? (
                <p className="text-xs text-[#64748B]">No visitor records yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {visitorRecords.map((v) => (
                    <div key={v.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-[#0F172A]">{v.name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {v.email} · {v.defaultVehicleNumber || 'No default vehicle'}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#065F46]">
                        {v.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 7: Finance, Payouts & Platform Settings */}
      {activeTab === 'finance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-4"
          >
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Commission, Tax &amp; Booking Policies
              </h2>
            </div>
            {settings && (
              <p className="text-[11px] text-[#64748B]">
                Last updated: {formatDateTimeIST(settings.updatedAt)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0F172A]">Platform Commission (%)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0F172A]">GST / Tax (%)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  value={taxPct}
                  onChange={(e) => setTaxPct(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0F172A]">Hold Window (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={holdMinutes}
                  onChange={(e) => setHoldMinutes(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0F172A]">Free Cancel (hours)</span>
                <input
                  type="number"
                  min={0}
                  max={72}
                  value={freeCancelHours}
                  onChange={(e) => setFreeCancelHours(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
            <button
              type="submit"
              className="self-start min-h-[42px] px-5 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]"
            >
              Save Platform Settings
            </button>
          </form>

          <div className="lg:col-span-6 flex flex-col gap-4">
            <form
              onSubmit={handleSettlePayout}
              className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-4"
            >
              <div className="flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Settle Owner Payout
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">Parking Owner</span>
                  <select
                    required
                    value={payoutOwnerId}
                    onChange={(e) => setPayoutOwnerId(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                  >
                    <option value="">Select owner...</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.email})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">Amount (₹)</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="500"
                    className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0F172A]">UTR / Settlement Reference</span>
                <input
                  type="text"
                  required
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  placeholder="UTR-AXIS-2027-001"
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono"
                />
              </label>
              <button
                type="submit"
                className="self-start min-h-[40px] px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
              >
                Record Payout Settlement
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Recent Owner Payouts ({payouts.length})
              </h3>
              {payouts.length === 0 ? (
                <p className="text-xs text-[#64748B]">No payouts recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {payouts.slice(0, 6).map((p) => {
                    const owner = owners.find((o) => o.id === p.ownerId);
                    return (
                      <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-[#0F172A]">
                            {owner?.name || p.ownerId}
                          </span>
                          <span className="block text-[11px] font-mono text-[#64748B]">
                            {p.referenceNote}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#059669]">
                          {formatINR(p.amountInr)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: Area Reconciliation Report & Append-Only Audit Log */}
      {activeTab === 'audit' && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Listings by Nashik area
              </h2>
              <div className="divide-y divide-[#E2E8F0]">
                {areaCounts.map((row) => (
                  <div key={row.name} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0F172A]">{row.name}</span>
                    <span className="font-mono text-[#475569] tabular-nums">
                      {row.approved} approved / {row.total} total
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Bookings by status
              </h2>
              <div className="divide-y divide-[#E2E8F0]">
                {(['accepted', 'completed', 'pending', 'rejected', 'cancelled', 'expired'] as const).map(
                  (st) => {
                    const count = bookings.filter((b) => b.status === st).length;
                    return (
                      <div key={st} className="py-2 flex items-center justify-between text-xs">
                        <span className="capitalize font-medium text-[#0F172A]">{st}</span>
                        <span className="font-mono text-[#475569] tabular-nums">{count}</span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-x-auto">
            <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Append-only audit trail
              </h2>
              <span className="text-xs text-[#64748B]">Immutable · Cannot be edited</span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#475569]">Timestamp (IST)</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#475569]">Actor</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#475569]">Action</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#475569]">Target &amp; Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap text-[#64748B]">
                      {formatDateTimeIST(entry.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#0F172A]">
                      {entry.actorName} ({entry.actorRole})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#059669]">
                      {entry.action}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#475569]">
                      <span className="font-medium text-[#0F172A]">{entry.targetLabel}</span>
                      {entry.oldValue && entry.newValue && (
                        <span> · {entry.oldValue} → {entry.newValue}</span>
                      )}
                      {entry.reason && <span> — {entry.reason}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
};
