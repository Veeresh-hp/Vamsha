import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  Languages,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Network,
  Settings,
  ShieldCheck,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Avatar } from './ui';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, families, activeFamily, setActiveFamilyId, lang, setLang, theme, toggleTheme, logout } = useApp();
  const isKn = lang === 'kn';
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const primaryTabs = [
    { to: '/dashboard', label: isKn ? 'ಅವಲೋಕನ' : 'Overview' },
    { to: '/tree', label: isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷ' : 'Family Tree' },
    { to: '/relationships', label: isKn ? 'ಸಂಬಂಧಗಳು' : 'Relationships' },
    { to: '/gallery', label: isKn ? 'ನೆನಪುಗಳು' : 'Memories' },
    { to: '/events', label: isKn ? 'ಕಾರ್ಯಕ್ರಮಗಳು' : 'Family Events' },
  ];

  const toolLinks = [
    { to: '/settings', label: isKn ? 'ಕುಟುಂಬದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು' : 'Family Settings', icon: Settings },
    { to: '/report', label: isKn ? 'ಕುಟುಂಬ ಇತಿಹಾಸ ವರದಿ' : 'Heritage Report', icon: FileText },
    ...(activeFamily?.role === 'owner' || activeFamily?.role === 'admin'
      ? [{ to: '/admin', label: isKn ? 'ಆಡಳಿತ ಫಲಕ' : 'Admin Panel', icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="font-commissioner flex min-h-screen flex-col bg-[#F8F7F2] text-[#252923] dark:bg-[#101613] dark:text-[#F5F4EF]">
      {/* Stitch Top Horizontal Navigation Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#C1C8C3]/45 bg-white/70 backdrop-blur-md transition-colors dark:border-[#2A352E] dark:bg-[#141A16]/75">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          {/* Left: Brand Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="rounded-xl border border-[#C1C8C3]/70 p-2 text-[#414845] md:hidden dark:border-[#2E3A33] dark:text-[#C1C8C3]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#193D32] text-white shadow-xs">
                <Network className="h-4.5 w-4.5" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-editorial text-2xl font-semibold tracking-tight text-[#252923] dark:text-white">
                  Vamsha
                </span>
                <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-[11px] font-medium text-[#412D00]">
                  ವಂಶ
                </span>
              </div>
            </Link>
          </div>

          {/* Center: Clean 5 Horizontal Nav Pills */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
            {primaryTabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) => {
                  const active = isActive || (tab.to === '/gallery' && location.pathname === '/timeline');
                  return `rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#E2F6E1] text-[#12362C] dark:bg-[#193D32] dark:text-[#E2F6E1]'
                      : 'text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] dark:text-[#C1C8C3] dark:hover:bg-[#1E2722]'
                  }`;
                }}
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>

          {/* Right: Language Pill, Settings Gear Menu, User Profile Pill */}
          <div className="flex items-center gap-2">
            {/* EN / ಕನ್ನಡ Pill */}
            <button
              type="button"
              onClick={() => setLang(isKn ? 'en' : 'kn')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C1C8C3]/80 bg-[#F8F7F2] px-3 py-1.5 text-xs font-medium text-[#252923] hover:border-[#193D32] transition-colors cursor-pointer dark:border-[#2E3A33] dark:bg-[#19221D] dark:text-[#F5F4EF]"
            >
              <Languages className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
              <span>{isKn ? 'ಕನ್ನಡ / EN' : 'EN / ಕನ್ನಡ'}</span>
            </button>

            {/* Settings & More Tools Dropdown */}
            <div className="relative" ref={toolsRef}>
              <button
                type="button"
                onClick={() => setToolsMenuOpen((o) => !o)}
                title={isKn ? 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಇತರೆ' : 'Settings & More Tools'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#C1C8C3]/80 bg-[#F8F7F2] text-[#414845] hover:border-[#193D32] hover:text-[#193D32] transition-colors cursor-pointer dark:border-[#2E3A33] dark:bg-[#19221D] dark:text-[#C1C8C3]"
              >
                <Settings className="h-4 w-4" />
              </button>

              {toolsMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#C1C8C3]/80 bg-white p-2 shadow-xl dark:border-[#2A352E] dark:bg-[#171E1A]">
                  {families.length > 1 && (
                    <div className="mb-2 border-b border-[#C1C8C3]/50 pb-2 px-1 dark:border-[#2A352E]">
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#414845] dark:text-[#A5B9A5]">
                        Active Family Tree
                      </div>
                      <select
                        value={activeFamily?.id || ''}
                        onChange={(e) => setActiveFamilyId(e.target.value)}
                        className="w-full rounded-lg border border-[#C1C8C3]/80 bg-[#F8F7F2] px-2.5 py-1.5 text-xs font-semibold dark:border-[#2E3A33] dark:bg-[#1E2722]"
                      >
                        {families.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-0.5">
                    {toolLinks.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setToolsMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#252923] hover:bg-[#E2F6E1]/70 dark:text-[#F5F4EF] dark:hover:bg-[#193D32]/50"
                        >
                          <Icon className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>

                  <div className="mt-2 border-t border-[#C1C8C3]/50 pt-2 space-y-0.5 dark:border-[#2A352E]">
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#252923] hover:bg-[#F5F4EF] cursor-pointer dark:text-[#F5F4EF] dark:hover:bg-[#1E2722]"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Sun className="h-3.5 w-3.5 text-[#C4A46A]" /> Light Mode
                        </>
                      ) : (
                        <>
                          <Moon className="h-3.5 w-3.5 text-[#414845]" /> Dark Mode
                        </>
                      )}
                    </button>
                    <Link
                      to="/login"
                      onClick={() => setToolsMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#252923] hover:bg-[#E2F6E1]/70 dark:text-[#F5F4EF] dark:hover:bg-[#193D32]/50"
                    >
                      <LogIn className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
                      Switch Account / Sign In
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setToolsMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#252923] hover:bg-[#E2F6E1]/70 dark:text-[#F5F4EF] dark:hover:bg-[#193D32]/50"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
                      Create New Account
                    </Link>
                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          logout();
                          navigate('/login');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/30"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out ({user.email})
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill */}
            {(() => {
              const profileName = activeFamily?.linkedMemberName || user?.fullName || 'My Profile';
              const profilePhoto = activeFamily?.linkedMemberPhotoUrl || user?.avatarUrl;
              const profileGender = activeFamily?.linkedMemberGender;
              return (
                <Link
                  to={activeFamily?.linkedMemberId ? `/members/${activeFamily.linkedMemberId}` : '/members/new'}
                  className="hidden sm:flex items-center gap-2 rounded-full border border-[#C1C8C3]/80 bg-white/80 py-1 pl-1.5 pr-3.5 hover:border-[#193D32] transition-colors dark:border-[#2E3A33] dark:bg-[#19221D]"
                >
                  <Avatar name={profileName} src={profilePhoto} gender={profileGender} size="sm" />
                  <span className="max-w-[120px] truncate text-xs font-semibold text-[#252923] dark:text-white">
                    {profileName}
                  </span>
                </Link>
              );
            })()}
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="border-t border-[#C1C8C3]/60 bg-white px-4 py-3 md:hidden dark:border-[#2A352E] dark:bg-[#141A16]">
            <div className="flex flex-col gap-1">
              {primaryTabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-xl px-3.5 py-2 text-sm font-medium ${
                      isActive ? 'bg-[#E2F6E1] text-[#12362C]' : 'text-[#414845] dark:text-[#C1C8C3]'
                    }`
                  }
                >
                  {tab.label}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8">{children}</main>
    </div>
  );
};
