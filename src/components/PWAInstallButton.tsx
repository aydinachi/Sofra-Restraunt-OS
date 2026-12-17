import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  label: string;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ label, fullWidth = false }) => {
  const { language } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{label}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
            <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 pb-safe shadow-xl">
              <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-4 sm:hidden" />
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {t(language, 'iosInstallTitle')}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {t(language, 'iosInstallStep1Prefix')}{' '}
                <strong>{t(language, 'iosInstallShareWord')}</strong>{' '}
                {t(language, 'iosInstallStep1Suffix')}
                <br />
                {t(language, 'iosInstallStep2Prefix')}{' '}
                <strong>{t(language, 'iosInstallAddWord')}</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-medium text-white hover:bg-slate-800 transition-colors min-h-[44px] cursor-pointer"
              >
                {t(language, 'close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
