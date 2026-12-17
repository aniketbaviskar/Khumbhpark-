import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { useKumbhPark } from '../services/kumbhparkStore';

export const ContactPage: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  const { areas, currentUser, submitSupportMessage } = useKumbhPark();
  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [topic, setTopic] = useState<'booking' | 'partner' | 'complaint' | 'other'>('booking');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<{
    ok: boolean;
    text: string;
    refCode?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !name.trim() || !email.trim() || !message.trim()) return;
    setSubmitting(true);
    setResultMsg(null);
    const res = await submitSupportMessage({ name, email, topic, message });
    if (res.ok && res.data) {
      setResultMsg({
        ok: true,
        text: res.message,
        refCode: res.data.referenceCode,
      });
      setMessage('');
    } else {
      setResultMsg({ ok: false, text: res.message });
    }
    setSubmitting(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      <section className="lg:col-span-6 flex flex-col gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            Support &amp; Safety
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A] mt-1">
            Contact &amp; Support
          </h1>
          <p className="text-base text-[#475569] mt-2 leading-relaxed">
            Questions about reservations, partner onboarding, or safety during Nashik Kumbh Mela 2027? Reach our operations team below.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Nashik Operations Desk
          </h2>
          <div className="flex flex-col gap-3 text-sm text-[#475569]">
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span className="font-mono text-[#0F172A]">support@kumbhpark.in</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span>Support hours: 07:00 – 22:00 IST daily</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-[#EA580C] shrink-0" aria-hidden="true" />
              <span>Nashik &amp; Trimbakeshwar Mela Corridors, Maharashtra</span>
            </div>
          </div>
        </div>

        <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#059669]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Active Nashik Areas Covered
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {areas
              .filter((a) => a.active)
              .map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'search', area: area.name })}
                  className="text-left p-3 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#059669] transition-colors"
                >
                  <span className="block text-xs font-semibold text-[#0F172A]">{area.name}</span>
                  <span className="block text-[11px] text-[#475569]">{area.zoneNote}</span>
                </button>
              ))}
          </div>
        </div>
      </section>

      <section className="lg:col-span-6 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 sm:p-8 flex flex-col gap-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            Send a message or complaint
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            To report a specific listing immediately, you can also use the Report button on that listing’s page.
          </p>
        </div>

        {resultMsg && (
          <div
            role="status"
            className={`rounded-xl p-4 text-sm flex items-start gap-2.5 border ${
              resultMsg.ok
                ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
            }`}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {resultMsg.ok ? `Ticket recorded · ${resultMsg.refCode}` : 'Unable to submit'}
              </p>
              <p className="text-xs mt-0.5">
                {resultMsg.ok
                  ? `Thank you for contacting KumbhPark Support. Our Nashik operations team will respond to ${email} shortly.`
                  : resultMsg.text}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-name" className="text-xs font-semibold text-[#0F172A]">
              Full name <span aria-hidden="true">*</span>
            </label>
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-email" className="text-xs font-semibold text-[#0F172A]">
              Email address <span aria-hidden="true">*</span>
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.in"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-topic" className="text-xs font-semibold text-[#0F172A]">
              Topic
            </label>
            <select
              id="contact-topic"
              name="topic"
              value={topic}
              onChange={(e) =>
                setTopic(e.target.value as 'booking' | 'partner' | 'complaint' | 'other')
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
            >
              <option value="booking">Booking or arrival assistance</option>
              <option value="partner">Parking partner onboarding</option>
              <option value="complaint">Complaint or safety concern</option>
              <option value="other">General inquiry</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-message" className="text-xs font-semibold text-[#0F172A]">
              Message <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="contact-message"
              name="message"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include your booking reference (KP-2027-...) or listing name if applicable..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 text-sm font-semibold transition-colors"
          >
            {submitting ? 'Submitting...' : 'Submit Support Request'}
          </button>
        </form>
      </section>
    </div>
  );
};
