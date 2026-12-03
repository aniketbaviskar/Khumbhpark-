import React, { useState } from 'react';
import { CloudOff, SearchX, ShieldAlert } from 'lucide-react';
import { AppRoute } from '../components/Layout';

interface ErrorPageProps {
  initialCode?: '403' | '404' | '503';
  detail?: string;
  onNavigate: (route: AppRoute) => void;
}

const ERROR_STATES = {
  '404': {
    code: 'HTTP 404',
    title: 'Page or listing not found',
    desc: 'This parking space may have been paused, removed by the owner, or is still awaiting admin approval.',
    Icon: SearchX,
  },
  '403': {
    code: 'HTTP 403',
    title: 'Access restricted',
    desc: 'You do not have permission to view this page or act on another user’s booking or listing. This access attempt has been logged.',
    Icon: ShieldAlert,
  },
  '503': {
    code: 'HTTP 503',
    title: 'Temporary service interruption',
    desc: 'Our database is temporarily unavailable. Your existing bookings are safe — please retry in a moment.',
    Icon: CloudOff,
  },
};

export const ErrorPage: React.FC<ErrorPageProps> = ({
  initialCode = '404',
  detail,
  onNavigate,
}) => {
  const [code, setCode] = useState<'403' | '404' | '503'>(initialCode);
  const info = ERROR_STATES[code];
  const Icon = info.Icon;

  return (
    <div className="max-w-lg mx-auto px-4 py-14 flex flex-col gap-6 items-center">
      <div className="bg-[#FFFFFF] w-full rounded-xl border border-[#DEC0B6] p-8 text-center flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-[#FFDAD6] text-[#410002] inline-flex items-center justify-center">
          <Icon className="w-8 h-8" aria-hidden="true" />
        </div>
        <span className="font-mono text-xs font-semibold text-[#943400]">{info.code}</span>
        <h1 className="font-display text-2xl font-bold text-[#1B1C1A]">{info.title}</h1>
        <p className="text-sm text-[#57423A] leading-relaxed">{detail || info.desc}</p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold"
          >
            Return home
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-5 py-2 rounded-lg border border-[#DEC0B6] bg-[#F5F3F0] text-sm font-semibold text-[#1B1C1A]"
          >
            Search parking
          </button>
        </div>
      </div>

      {/* Preview switcher if inspecting error states */}
      <div className="flex items-center gap-2 text-xs">
        {(['404', '403', '503'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setCode(k)}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              code === k
                ? 'bg-[#1B1C1A] text-[#FFFFFF]'
                : 'bg-[#F5F3F0] text-[#57423A] hover:text-[#1B1C1A]'
            }`}
          >
            HTTP {k}
          </button>
        ))}
      </div>
    </div>
  );
};
