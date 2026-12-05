import { Link } from 'react-router-dom';
import craftYourSoleLogo from '../assets/craftyoursole_logo.svg';
import { SUPPORT_EMAIL } from '../constants/site';

export function MaintenanceScreen() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FBF5F1] to-white text-gray-900 flex flex-col justify-between px-4 py-8 font-sans">
      {/* Top Header */}
      <div className="flex justify-center pt-4">
        <img src={craftYourSoleLogo} alt="CraftYourSole" className="h-8 md:h-10 w-auto" />
      </div>

      {/* Main Announcement Card */}
      <div className="relative max-w-xl w-full mx-auto my-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative rounded-2xl sm:rounded-3xl border border-neutral-200/80 bg-white px-6 py-10 sm:px-10 sm:py-12 text-center shadow-xs space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Scheduled upgrades in progress
          </span>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-gray-900 leading-tight">
            Crafting something extraordinary
          </h1>

          <p className="mx-auto max-w-md text-sm text-gray-600 leading-relaxed">
            CraftYourSole is undergoing scheduled platform upgrades and inventory restocking. We’re
            polishing every detail and will be back shortly.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => window.location.reload()}
              className="w-full sm:w-auto px-7 py-3 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-colors cursor-pointer"
            >
              Check again
            </button>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="w-full sm:w-auto px-7 py-3 rounded-full border border-gray-300 bg-white hover:border-gray-900 text-gray-900 text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Contact customer care
            </a>
          </div>

          <p className="pt-5 border-t border-neutral-200/80 text-xs text-gray-500">
            Have an order in transit? You’ll keep getting email updates, or write to{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-primary hover:underline">
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>
      </div>

      {/* Footer & Admin Bypass */}
      <footer className="text-center text-xs text-gray-400 space-y-2 pb-4">
        <p>&copy; {new Date().getFullYear()} CraftYourSole. All rights reserved.</p>
        <p>
          <Link to="/admin" className="text-gray-500 hover:text-gray-900 underline underline-offset-4 transition-colors">
            Store operations &amp; admin access
          </Link>
        </p>
      </footer>
    </div>
  );
}
