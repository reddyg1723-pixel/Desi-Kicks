import { Link } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead';
import { Icon } from '../components/ui/Icon';

export function NotFoundPage() {
  return (
    <div className="min-h-[65vh] bg-gradient-to-b from-[#FBF5F1] to-white flex flex-col items-center justify-center px-4 py-16 text-center">
      <SeoHead
        title="Page Not Found | CraftYourSole"
        description="The CraftYourSole page you requested could not be found. Browse our footwear collections and handcrafted styles."
        canonicalPath="/404"
        noindex
      />

      <div className="w-16 h-16 rounded-full bg-white text-primary shadow-sm ring-1 ring-primary/15 flex items-center justify-center mb-5">
        <Icon name="search" className="w-8 h-8" />
      </div>
      <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary mb-2">
        Error 404
      </span>
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight mb-3">
        Looks like you stepped off the path
      </h1>
      <p className="text-sm text-gray-600 max-w-md leading-relaxed mb-7">
        The footwear page or collection URL you tried to open does not exist or may have moved.
        Explore our active collections or reach out to our team if you need help.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="px-7 py-3 rounded-full bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-colors"
        >
          Back to Home
        </Link>
        <Link
          to="/collections"
          className="px-7 py-3 rounded-full border border-gray-300 bg-white hover:border-gray-900 text-gray-900 text-xs font-bold uppercase tracking-wider transition-colors"
        >
          Browse Collections
        </Link>
        <Link
          to="/contact"
          className="px-7 py-3 rounded-full text-gray-600 hover:text-gray-900 underline-offset-4 hover:underline text-xs font-bold uppercase tracking-wider transition-colors"
        >
          Contact Support
        </Link>
      </div>
    </div>
  );
}

