import React from 'react';
import Link from 'next/link';
import BrandLogo from '../music/BrandLogo';

const NAV_LINKS = [
  { href: '/privacy-policy', label: 'Privacy Policy' },
  { href: '/data-deletion', label: 'Data Deletion' },
  { href: '/terms', label: 'Terms' },
  { href: '/contact-us', label: 'Contact Us' },
];

export default function LegalShell({ activePath = '', title, subtitle, lastUpdated, children }) {
  return (
    <div className="min-h-screen bg-[#121212] text-neutral-200 flex flex-col">
      <header className="border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link href="/musics" className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition">
            <BrandLogo size={30} />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              GaneshSpace <span className="text-[#1ed760]">Music</span>
            </span>
          </Link>

          <nav aria-label="Legal and support navigation" className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            {NAV_LINKS.map((item) => {
              const isActive = activePath === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    isActive
                      ? 'text-[#1ed760] font-semibold underline underline-offset-4'
                      : 'text-neutral-400 hover:text-white transition'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
            <Link href="/login" className="text-neutral-300 hover:text-white font-medium transition">
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="pb-6 border-b border-white/10 mb-8">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && (
            <p className="text-sm sm:text-base text-neutral-400 mt-2 leading-relaxed">{subtitle}</p>
          )}
          {lastUpdated && (
            <p className="text-xs text-neutral-500 mt-3">Last updated: {lastUpdated}</p>
          )}
        </div>

        <article className="space-y-8 text-sm sm:text-[15px] leading-relaxed text-neutral-300">
          {children}
        </article>
      </main>

      <footer className="border-t border-white/10 mt-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-500">
          <p>GaneshSpace Music — Legal &amp; Privacy Center</p>
          <div className="flex flex-wrap items-center gap-4">
            {NAV_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-neutral-200 transition">
                {item.label}
              </Link>
            ))}
            <a
              href="https://github.com/ganeshkaity/GaneshSpace-Musics"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1ed760] hover:underline transition"
            >
              GitHub Repository
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
