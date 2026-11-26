import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Calculator,
  Compass,
  Coffee,
  Heart,
  Home,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useBloom } from '../../context/BloomContext';
import { OfflineBanner } from '../ui/PWAInstallButton';

interface AppShellProps {
  children: React.ReactNode;
}

const PRIMARY_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/discover', label: 'Discover', icon: Compass, end: false },
  { to: '/brew', label: 'Brew', icon: Coffee, emphasized: true, end: false },
  { to: '/journal', label: 'Journal', icon: BookOpen, end: false },
  { to: '/favorites', label: 'Favourites', icon: Heart, end: false },
];

const TOOL_NAV = [
  { to: '/builder', label: 'Recipe Builder', icon: SlidersHorizontal },
  { to: '/calculator', label: 'Ratio Calculator', icon: Calculator },
  { to: '/coach', label: 'Brew Coach', icon: Sparkles },
];

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { preferences, toggleTheme } = useBloom();
  const location = useLocation();
  const isLiveBrew = location.pathname.startsWith('/brew/live');

  if (isLiveBrew) {
    return (
      <div className="min-h-dvh bg-[#F5F0E7] dark:bg-[#191411] text-[#30231D] dark:text-[#F5EFE6]">
        <OfflineBanner />
        <main>{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F5F0E7] dark:bg-[#191411] text-[#30231D] dark:text-[#F5EFE6] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-[#FFFBF5] dark:bg-[#241D19] border-r border-[#30231D]/10 dark:border-[#F5EFE6]/10 px-5 py-6 justify-between">
        <div>
          <NavLink
            to="/"
            className="flex items-center gap-3 px-2 py-1 rounded-xl focus-visible:outline-2 focus-visible:outline-[#C97852]"
          >
            <img
              src="/icon.svg"
              alt="BLOOM emblem"
              className="w-9 h-9 rounded-xl shrink-0"
            />
            <span className="font-display text-2xl font-bold tracking-tight text-[#30231D] dark:text-[#FFFBF5]">
              BLOOM
            </span>
          </NavLink>

          <nav aria-label="Main navigation" className="mt-8 space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#30231D] text-[#FFFBF5] dark:bg-[#C97852] dark:text-[#FFFBF5]'
                        : 'text-[#6D5D53] dark:text-[#C5B4A5] hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] hover:text-[#30231D] dark:hover:text-[#FFFBF5]'
                    }`
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-8 pt-6 border-t border-[#30231D]/10 dark:border-[#F5EFE6]/10">
            <p className="px-3.5 text-xs font-semibold text-[#8B7C70] dark:text-[#A39386] mb-2">
              Brewing tools
            </p>
            <nav aria-label="Brewing tools" className="space-y-1">
              {TOOL_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#C97852]/15 text-[#9F5534] dark:text-[#E9B96A]'
                          : 'text-[#6D5D53] dark:text-[#C5B4A5] hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] hover:text-[#30231D] dark:hover:text-[#FFFBF5]'
                      }`
                    }
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="pt-4 border-t border-[#30231D]/10 dark:border-[#F5EFE6]/10">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full min-h-[42px] flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium text-[#6D5D53] dark:text-[#C5B4A5] hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] transition-colors"
            aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            <span>{preferences.theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            {preferences.theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#E9B96A]" />
            ) : (
              <Moon className="w-4 h-4 text-[#30231D]" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Scrollable Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-24 lg:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFBF5]/95 dark:bg-[#241D19]/95 backdrop-blur-md border-t border-[#30231D]/10 dark:border-[#F5EFE6]/10 pb-safe"
      >
        <div className="grid grid-cols-5 items-end max-w-lg mx-auto px-2 h-16">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            if (item.emphasized) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-label="Brew"
                  className="flex flex-col items-center justify-center -mt-3 pb-1.5 group"
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-md transition-transform active:scale-95 ${
                          isActive
                            ? 'bg-[#30231D] dark:bg-[#E9B96A] text-[#FFFBF5] dark:text-[#191411]'
                            : 'bg-[#C97852] text-[#FFFBF5]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span
                        className={`text-[11px] font-semibold mt-0.5 leading-none ${
                          isActive
                            ? 'text-[#30231D] dark:text-[#E9B96A]'
                            : 'text-[#C97852]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[48px] flex flex-col items-center justify-center gap-1 pb-1 transition-colors ${
                    isActive
                      ? 'text-[#C97852] dark:text-[#E9B96A]'
                      : 'text-[#8B7C70] dark:text-[#A39386]'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
