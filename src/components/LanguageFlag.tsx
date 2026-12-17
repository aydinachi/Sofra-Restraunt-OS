import React from 'react';
import { Language } from '../types/models';

interface LanguageFlagProps {
  code: Language;
  className?: string;
}

export const LanguageFlag: React.FC<LanguageFlagProps> = ({ code, className = 'h-4 w-6' }) => {
  if (code === 'bs') {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-hidden="true"
        className={`rounded-[3px] overflow-hidden ring-1 ring-slate-900/15 shrink-0 ${className}`}
      >
        <rect width="24" height="16" fill="#002395" />
        <polygon points="6.5,0 18.5,0 18.5,16" fill="#FECB00" />
        <g fill="#FFFFFF">
          <circle cx="5.2" cy="1.8" r="0.85" />
          <circle cx="7.4" cy="4.2" r="0.85" />
          <circle cx="9.6" cy="6.6" r="0.85" />
          <circle cx="11.8" cy="9.0" r="0.85" />
          <circle cx="14.0" cy="11.4" r="0.85" />
          <circle cx="16.2" cy="13.8" r="0.85" />
        </g>
      </svg>
    );
  }

  if (code === 'en') {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-hidden="true"
        className={`rounded-[3px] overflow-hidden ring-1 ring-slate-900/15 shrink-0 ${className}`}
      >
        <rect width="24" height="16" fill="#012169" />
        <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
        <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.6" />
        <path d="M12,0 V16 M0,8 H24" stroke="#FFFFFF" strokeWidth="5" />
        <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="2.8" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className={`rounded-[3px] overflow-hidden ring-1 ring-slate-900/15 shrink-0 ${className}`}
    >
      <rect width="24" height="5.34" y="0" fill="#000000" />
      <rect width="24" height="5.34" y="5.33" fill="#DD0000" />
      <rect width="24" height="5.34" y="10.66" fill="#FFCE00" />
    </svg>
  );
};
