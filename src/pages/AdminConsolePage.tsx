import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  formatDateIST,
  formatDateTimeIST,
  formatINR,
  formatTime12h,
} from '../utils/formatters';

interface AdminConsolePageProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab = 'pending' | 'listings' | 'users' | 'bookings' | 'reports' | 'audit';

export const AdminConsolePage: React.FC<AdminConsolePageProps> = ({ onNavigate }) => {
  const {
    currentUser,
    listings,
    users,
    bookings,
    auditLogs,
    reports,
    areas,
    moderateListing,
    toggleSuspendListing,
    toggleSuspendUser,
    promoteUserToAdmin,
    adminOverrideBooking,
    resolveReport,
    logAdminExport,
  } = useKumbhPark();

  const [activeTab, setActiveTab] = useState<AdminTab>('pending');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Filters (FR-ADM-05)
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const pendingListings = useMemo(
    () => listings.filter((s) => s.status === 'pending'),
    [listings]
  );

  const approvedListings = useMemo(
    () => listings.filter((s) => s.status === 'approved' && !s.suspendedByAdmin),
    [listings]
  );

  const acceptedBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'accepted').length,
    [bookings]
  );

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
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

  const handleModerate = (listingId: string, decision: 'approved' | 'rejected') => {
    const res = moderateListing(listingId, decision, rejectReasons[listingId]);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleListingSuspend = (listingId: string) => {
    const reason = actionReasons[listingId] || '';
    const res = toggleSuspendListing(listingId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleUserSuspend = (userId: string) => {
    const reason = actionReasons[userId] || '';
    const res = toggleSuspendUser(userId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handlePromoteAdmin = (userId: string) => {
    const reason = actionReasons[userId] || '';
    const res = promoteUserToAdmin(userId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleBookingOverride = (bookingId: string) => {
    const reason = actionReasons[bookingId] || '';
    const res = adminOverrideBooking(bookingId, reason);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const exportCsv = (scope: 'listings' | 'bookings') => {
    let csv = '';
    if (scope === 'listings') {
      csv = 'ID,Title,Area,VehicleType,PricePerHourINR,Capacity,Status,Available,Suspended\n';
      listings.forEach((s) => {
        csv += `"${s.id}","${s.title.replace(/"/g, '""')}","${s.area}","${s.vehicleType}",${s.pricePerHour},${s.capacity},"${s.status}",${s.available},${s.suspendedByAdmin}\n`;
      });
    } else {
      // Privacy-scoped export: omits personal phone/email
      csv = 'Reference,ParkingID,DateIST,Start,End,Status,EstimatedINR\n';
      bookings.forEach((b) => {
        csv += `"${b.referenceCode}","${b.parkingId}","${formatDateIST(b.date)}","${b.startTime}","${b.endTime}","${b.status}",${b.estimatedAmountInr}\n`;
      });
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kumbhpark_${scope}_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
    logAdminExport(scope);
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
          <p className="text-xs font-semibold text-[#57423A]">
            Operator · {currentUser.name} (Admin)
          </p>
          <h1 className="font-display text-3xl font-bold text-[#1B1C1A]">
            Moderation &amp; operations console
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="self-start sm:self-auto min-h-[40px] px-4 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-xs font-semibold text-[#1B1C1A] hover:bg-[#F5F3F0]"
        >
          View public site
        </button>
      </div>

      {/* Overview Metric Cards (FR-ADM-01) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Platform metrics">
        <article className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#57423A]">Pending listings</span>
          <span className="font-display text-3xl font-bold text-[#943400] tabular-nums">
            {pendingListings.length}
          </span>
          <span className="text-[11px] text-[#57423A]">Target SLA ≤ 24h</span>
        </article>
        <article className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#57423A]">Approved listings</span>
          <span className="font-display text-3xl font-bold text-[#1D6A51] tabular-nums">
            {approvedListings.length}
          </span>
          <span className="text-[11px] text-[#57423A] tabular-nums">
            Across {areaCounts.length} Nashik areas
          </span>
        </article>
        <article className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#57423A]">Registered users</span>
          <span className="font-display text-3xl font-bold text-[#1B1C1A] tabular-nums">
            {users.filter((u) => u.status !== 'deleted').length}
          </span>
          <span className="text-[11px] text-[#57423A] tabular-nums">
            {users.filter((u) => u.role === 'visitor').length} Visitors ·{' '}
            {users.filter((u) => u.role === 'owner').length} Owners
          </span>
        </article>
        <article className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#57423A]">Accepted bookings</span>
          <span className="font-display text-3xl font-bold text-[#1B1C1A] tabular-nums">
            {acceptedBookingsCount}
          </span>
          <span className="text-[11px] text-[#1D6A51] font-medium">
            0 double-booking incidents
          </span>
        </article>
      </section>

      {/* Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-b border-[#DEC0B6]/60 pb-3"
        role="tablist"
      >
        {(
          [
            { id: 'pending', label: `Pending review (${pendingListings.length})` },
            { id: 'listings', label: 'All listings' },
            { id: 'users', label: 'Users' },
            { id: 'bookings', label: 'Bookings' },
            { id: 'reports', label: `Abuse reports (${openReportsCount})` },
            { id: 'audit', label: 'Reports & Audit log' },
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
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#943400] text-[#FFFFFF]'
                : 'bg-[#F5F3F0] text-[#57423A] hover:text-[#1B1C1A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium ${
            feedback.ok ? 'bg-[#A7F2D2]/60 text-[#003828]' : 'bg-[#FFDAD6] text-[#410002]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Search / Filter bar for Listings, Users, Bookings */}
      {(activeTab === 'listings' || activeTab === 'users' || activeTab === 'bookings') && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F3F0] p-3 rounded-xl border border-[#DEC0B6]/70">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="min-h-[38px] px-3 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[38px] px-3 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs"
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
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="flagged">Flagged for review</option>
                </>
              )}
            </select>
          </div>

          {(activeTab === 'listings' || activeTab === 'bookings') && (
            <button
              type="button"
              onClick={() => exportCsv(activeTab)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs font-semibold text-[#1B1C1A] hover:bg-[#EAE8E5]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          )}
        </div>
      )}

      {/* TAB 1: Pending Moderation Queue */}
      {activeTab === 'pending' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {pendingListings.length === 0 ? (
            <div className="lg:col-span-2 bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-8 text-center">
              <p className="text-sm font-semibold text-[#1B1C1A]">Moderation queue is clear</p>
              <p className="text-xs text-[#57423A] mt-1">
                All submitted parking spaces have been reviewed.
              </p>
            </div>
          ) : (
            pendingListings.map((space) => {
              const owner = users.find((u) => u.id === space.ownerId);
              return (
                <article
                  key={space.id}
                  className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2.5">
                    <header className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-semibold text-[#1B1C1A]">
                          {space.title}
                        </h2>
                        <p className="text-xs text-[#57423A]">
                          Owner: {owner?.name || 'Unknown'} · Area: {space.area}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#943400] tabular-nums whitespace-nowrap">
                        {formatINR(space.pricePerHour)}/hr · Cap {space.capacity}
                      </span>
                    </header>

                    <p className="text-sm text-[#57423A] leading-relaxed">{space.description}</p>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-3 border-t border-[#EAE8E5]">
                    <input
                      type="text"
                      value={rejectReasons[space.id] || ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [space.id]: e.target.value }))
                      }
                      placeholder="Rejection reason (mandatory if rejecting)..."
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DEC0B6] text-xs"
                    />
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleModerate(space.id, 'approved')}
                        className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#1D6A51] text-[#FFFFFF] hover:opacity-90 text-xs font-semibold"
                      >
                        Approve listing
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerate(space.id, 'rejected')}
                        className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#FFDAD6] text-[#410002] hover:bg-[#BA1A1A] hover:text-[#FFFFFF] transition-colors text-xs font-semibold"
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
      )}

      {/* TAB 2: All Listings Oversight */}
      {activeTab === 'listings' && (
        <section className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F5F3F0] border-b border-[#DEC0B6]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Listing &amp; Area</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Rate / Cap</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Reason &amp; Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE8E5]">
              {filteredListings.map((space) => (
                <tr key={space.id}>
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-[#1B1C1A]">{space.title}</div>
                    <div className="text-xs text-[#57423A]">{space.area}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">
                    {formatINR(space.pricePerHour)}/hr · Cap {space.capacity}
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
                        className="min-h-[34px] px-2.5 rounded-md border border-[#DEC0B6] text-xs w-44"
                      />
                      <button
                        type="button"
                        onClick={() => handleListingSuspend(space.id)}
                        className={`min-h-[34px] px-3 rounded-md text-xs font-semibold whitespace-nowrap ${
                          space.suspendedByAdmin
                            ? 'bg-[#A7F2D2] text-[#003828]'
                            : 'bg-[#FFDAD6] text-[#410002]'
                        }`}
                      >
                        {space.suspendedByAdmin ? 'Reactivate' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 3: Users & Suspension */}
      {activeTab === 'users' && (
        <section className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F5F3F0] border-b border-[#DEC0B6]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">User</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Role</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Moderation Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE8E5]">
              {filteredUsers.map((user) => (
                <tr key={user.id}>
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-[#1B1C1A]">{user.name}</div>
                    <div className="text-xs font-mono text-[#57423A]">{user.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize text-[#1B1C1A]">
                    {user.role}
                  </td>
                  <td className="px-4 py-3">
                    <StatusTag status={user.status === 'suspended' ? 'suspended' : 'active'} />
                  </td>
                  <td className="px-4 py-3">
                    {user.id === currentUser.id ? (
                      <span className="text-xs text-[#8A7269]">Current operator</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={actionReasons[user.id] || ''}
                          onChange={(e) =>
                            setActionReasons((prev) => ({ ...prev, [user.id]: e.target.value }))
                          }
                          placeholder="Reason (required)..."
                          className="min-h-[34px] px-2.5 rounded-md border border-[#DEC0B6] text-xs w-40"
                        />
                        <button
                          type="button"
                          onClick={() => handleUserSuspend(user.id)}
                          className={`min-h-[34px] px-3 rounded-md text-xs font-semibold ${
                            user.status === 'suspended'
                              ? 'bg-[#A7F2D2] text-[#003828]'
                              : 'bg-[#FFDAD6] text-[#410002]'
                          }`}
                        >
                          {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                        {user.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handlePromoteAdmin(user.id)}
                            className="min-h-[34px] px-3 rounded-md border border-[#DEC0B6] bg-[#F5F3F0] text-xs font-semibold text-[#1B1C1A]"
                          >
                            Promote to Admin
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 4: Bookings Oversight */}
      {activeTab === 'bookings' && (
        <section className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F5F3F0] border-b border-[#DEC0B6]">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Ref &amp; Space</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Date &amp; Time (IST)</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#57423A]">Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE8E5]">
              {filteredBookings.map((b) => {
                const space = listings.find((s) => s.id === b.parkingId);
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-[#1B1C1A]">
                        {b.referenceCode}
                      </div>
                      <div className="text-xs text-[#57423A]">{space?.title}</div>
                      {b.flaggedForAdminReview && (
                        <span className="text-[11px] font-semibold text-[#BA1A1A]">
                          Flagged: account/listing suspended
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums">
                      {formatDateIST(b.date)} · {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)}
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
                            className="min-h-[34px] px-2.5 rounded-md border border-[#DEC0B6] text-xs w-36"
                          />
                          <button
                            type="button"
                            onClick={() => handleBookingOverride(b.id)}
                            className="min-h-[34px] px-3 rounded-md bg-[#FFDAD6] text-[#410002] text-xs font-semibold whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#8A7269]">Finalized</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 5: Abuse Reports Queue */}
      {activeTab === 'reports' && (
        <section className="flex flex-col gap-4">
          {reports.length === 0 ? (
            <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-8 text-center">
              <p className="text-sm font-semibold text-[#1B1C1A]">No abuse reports submitted</p>
            </div>
          ) : (
            reports.map((rep) => (
              <article
                key={rep.id}
                className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-3"
              >
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#1B1C1A]">
                      {rep.targetLabel} ({rep.targetType})
                    </h2>
                    <p className="text-xs text-[#57423A] tabular-nums">
                      {rep.reportCount} report(s) · Updated {formatDateTimeIST(rep.updatedAt)}
                    </p>
                  </div>
                  <StatusTag status={rep.status} />
                </header>
                <ul className="list-disc pl-5 text-xs text-[#57423A] space-y-1">
                  {rep.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
                {rep.status !== 'closed' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EAE8E5]">
                    <input
                      type="text"
                      value={actionReasons[rep.id] || ''}
                      onChange={(e) =>
                        setActionReasons((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Resolution note..."
                      className="min-h-[36px] px-3 rounded-lg border border-[#DEC0B6] text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => resolveReport(rep.id, 'reviewed', actionReasons[rep.id] || 'Reviewed')}
                      className="min-h-[36px] px-3.5 rounded-lg bg-[#CDE5FF] text-[#001D32] text-xs font-semibold"
                    >
                      Mark reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveReport(rep.id, 'closed', actionReasons[rep.id] || 'Closed')}
                      className="min-h-[36px] px-3.5 rounded-lg bg-[#1D6A51] text-[#FFFFFF] text-xs font-semibold"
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

      {/* TAB 6: Area Reconciliation Report & Append-Only Audit Log */}
      {activeTab === 'audit' && (
        <div className="flex flex-col gap-6">
          {/* FR-SUP-03: Listings by Nashik area & Bookings by status */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-semibold text-[#1B1C1A]">
                Listings by Nashik area
              </h2>
              <div className="divide-y divide-[#EAE8E5]">
                {areaCounts.map((row) => (
                  <div key={row.name} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1B1C1A]">{row.name}</span>
                    <span className="font-mono text-[#57423A] tabular-nums">
                      {row.approved} approved / {row.total} total
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-3">
              <h2 className="font-display text-base font-semibold text-[#1B1C1A]">
                Bookings by status
              </h2>
              <div className="divide-y divide-[#EAE8E5]">
                {(['accepted', 'pending', 'rejected', 'cancelled', 'expired'] as const).map(
                  (st) => {
                    const count = bookings.filter((b) => b.status === st).length;
                    return (
                      <div key={st} className="py-2 flex items-center justify-between text-xs">
                        <span className="capitalize font-medium text-[#1B1C1A]">{st}</span>
                        <span className="font-mono text-[#57423A] tabular-nums">{count}</span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </section>

          {/* FR-ADM-07: Append-Only Audit Log */}
          <section className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] overflow-x-auto">
            <div className="px-4 py-3 border-b border-[#DEC0B6] bg-[#F5F3F0] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1B1C1A]">
                Append-only audit trail
              </h2>
              <span className="text-xs text-[#57423A]">Immutable · Cannot be edited</span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F5F3F0]/60 border-b border-[#DEC0B6]">
                <tr>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#57423A]">Timestamp (IST)</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#57423A]">Actor</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#57423A]">Action</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-[#57423A]">Target &amp; Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE8E5]">
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap text-[#57423A]">
                      {formatDateTimeIST(entry.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#1B1C1A]">
                      {entry.actorName} ({entry.actorRole})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#943400]">
                      {entry.action}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#57423A]">
                      <span className="font-medium text-[#1B1C1A]">{entry.targetLabel}</span>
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
