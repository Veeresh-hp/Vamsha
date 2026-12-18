import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  GitBranch,
  Image as ImageIcon,
  Languages,
  Lock,
  Network,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

function makeFallbackSvg(initials: string, bg: string, fg = '#193D32') {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="${bg}"/><text x="80" y="96" font-family="Georgia, serif" font-size="52" font-weight="bold" fill="${fg}" text-anchor="middle">${initials}</text></svg>`
  )}`;
}

function makeGalleryFallback(title: string, subtitle: string, bg1: string, bg2: string) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="480" viewBox="0 0 800 480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="800" height="480" fill="url(#g)"/><circle cx="400" cy="200" r="90" fill="rgba(196,164,106,0.22)" stroke="#C4A46A" stroke-width="2"/><path d="M280 350 Q400 250 520 350" stroke="#C4A46A" stroke-width="3" fill="none"/><text x="400" y="405" font-family="Georgia, serif" font-size="28" font-weight="bold" fill="#FFFFFF" text-anchor="middle">${title}</text><text x="400" y="438" font-family="monospace" font-size="16" fill="#FFEFD7" text-anchor="middle">${subtitle}</text></svg>`
  )}`;
}

const PortraitImg: React.FC<{
  src: string;
  alt: string;
  initials: string;
  bg?: string;
  className?: string;
}> = ({ src, alt, initials, bg = '#E2F6E1', className }) => {
  const [imgSrc, setImgSrc] = useState(src);
  return (
    <img
      src={imgSrc}
      alt={alt}
      onError={() => setImgSrc(makeFallbackSvg(initials, bg))}
      className={className}
    />
  );
};

export const LandingPage: React.FC = () => {
  const { lang, setLang } = useApp();
  const navigate = useNavigate();

  const isKn = lang === 'kn';

  return (
    <div className="font-commissioner min-h-screen bg-[#F8F7F2] text-[#252923] antialiased dark:bg-[#101613] dark:text-[#F5F4EF]">
      {/* Site Header */}
      <header className="sticky top-0 z-30 border-b border-[#C1C8C3]/45 bg-white/70 backdrop-blur-md transition-colors dark:border-[#2A352E] dark:bg-[#101613]/75">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#193D32] text-white">
              <Network className="h-4.5 w-4.5" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-2xl font-semibold tracking-tight text-[#252923] dark:text-white">
                Vamsha
              </span>
              <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-xs font-medium text-[#412D00]">
                ವಂಶ
              </span>
            </div>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#414845] dark:text-[#C1C8C3]">
            <a href="#how-it-works" className="hover:text-[#193D32] dark:hover:text-[#E2F6E1] transition-colors">
              {isKn ? 'ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ' : 'How It Works'}
            </a>
            <a href="#relationship-finder" className="hover:text-[#193D32] dark:hover:text-[#E2F6E1] transition-colors">
              {isKn ? 'ಸಂಬಂಧ ಶೋಧಕ' : 'Relationship Finder'}
            </a>
            <a href="#heritage-gallery" className="hover:text-[#193D32] dark:hover:text-[#E2F6E1] transition-colors">
              {isKn ? 'ಪರಂಪರೆ ಗ್ಯಾಲರಿ' : 'Heritage Gallery'}
            </a>
            <a href="#privacy" className="hover:text-[#193D32] dark:hover:text-[#E2F6E1] transition-colors">
              {isKn ? 'ಗೌಪ್ಯತೆ' : 'Privacy'}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(isKn ? 'en' : 'kn')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C1C8C3]/80 bg-[#F5F4EF] px-3 py-1.5 text-xs font-medium text-[#252923] hover:border-[#193D32] transition-colors cursor-pointer dark:border-[#2E3A33] dark:bg-[#19221D] dark:text-[#F5F4EF]"
            >
              <Languages className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
              <span>{isKn ? 'ಕನ್ನಡ / EN' : 'EN / ಕನ್ನಡ'}</span>
            </button>

            <Link
              to="/login"
              className="inline-flex items-center rounded-full px-3.5 py-2 text-sm font-medium text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] transition-colors dark:text-[#C1C8C3]"
            >
              {isKn ? 'ಸೈನ್ ಇನ್' : 'Sign In'}
            </Link>

            <Link
              to="/signup"
              className="hidden sm:inline-flex items-center rounded-full border border-[#C1C8C3] px-3.5 py-1.5 text-sm font-medium text-[#193D32] hover:border-[#193D32] transition-colors dark:border-[#2E3A33] dark:text-[#E2F6E1]"
            >
              {isKn ? 'ಖಾತೆ ರಚಿಸಿ' : 'Sign Up'}
            </Link>

            <Link
              to="/dashboard"
              className="inline-flex items-center rounded-full px-4 py-2 text-sm font-medium text-[#193D32] hover:bg-[#E2F6E1]/70 transition-colors dark:text-[#A5B9A5] dark:hover:bg-[#193D32]/40"
            >
              {isKn ? 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' : 'Open App'}
            </Link>

            <Link
              to="/tree"
              className="hidden sm:inline-flex items-center justify-center rounded-full bg-[#193D32] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#12362C] transition-colors"
            >
              {isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷ ರಚಿಸಿ' : 'Build Your Family Tree'}
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-8 md:pb-24 md:pt-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#FFEFD7] px-3.5 py-1 text-xs font-medium text-[#412D00]">
                <Sparkles className="h-3.5 w-3.5 text-[#9A7A3E]" />
                <span>
                  {isKn
                    ? 'ವಂಶ 2.0 • ನಿಮ್ಮ ಮೂಲಗಳನ್ನು ಅನ್ವೇಷಿಸಿ. ತಲೆಮಾರುಗಳನ್ನು ಜೋಡಿಸಿ.'
                    : 'Vamsha 2.0 • Discover Your Roots. Connect Your Generations.'}
                </span>
              </div>

              <h1 className="font-editorial text-4xl font-semibold leading-[1.1] tracking-tight text-[#252923] sm:text-[52px] sm:leading-[58px] dark:text-white">
                {isKn ? 'ಪ್ರತಿ ಕುಟುಂಬಕ್ಕೂ ಒಂದು ಕಥೆಯಿದೆ.' : 'Every Family Has a Story.'}
              </h1>

              <p className="max-w-prose text-base leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                {isKn
                  ? 'ನಿಮ್ಮ ವಂಶವೃಕ್ಷವನ್ನು ಅನ್ವೇಷಿಸಿ, ತಲೆಮಾರುಗಳನ್ನು ಬೆಸೆಯಿರಿ ಮತ್ತು ಕುಟುಂಬದ ಅಮೂಲ್ಯ ನೆನಪುಗಳನ್ನು ಸಂರಕ್ಷಿಸಿ. ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಕನ್ನಡದಲ್ಲಿ ಬಹು-ತಲೆಮಾರಿನ ಕುಟುಂಬಗಳಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ.'
                  : 'Discover your ancestry, connect generations, and preserve the memories that make your family unique. Built for multi-generational families in English and ಕನ್ನಡ.'}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/tree"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#193D32] px-7 py-3.5 text-sm font-medium text-white hover:bg-[#12362C] transition-colors"
                >
                  <Network className="h-4 w-4" />
                  <span>{isKn ? 'ನಿಮ್ಮ ಕುಟುಂಬ ವೃಕ್ಷವನ್ನು ರಚಿಸಿ' : 'Build Your Family Tree'}</span>
                </Link>

                <Link
                  to="/relationships"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#C1C8C3] bg-white px-7 py-3.5 text-sm font-medium text-[#193D32] hover:bg-[#F5F4EF] transition-colors dark:border-[#2E3A33] dark:bg-[#19221D] dark:text-[#E2F6E1]"
                >
                  <span>{isKn ? 'ಕುಟುಂಬ ಸಂಬಂಧಗಳನ್ನು ನೋಡಿ' : 'Explore Family Connections'}</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-8 border-t border-[#C1C8C3]/60 pt-5 dark:border-[#2A352E]">
                <div className="flex items-center gap-2.5">
                  <span className="font-editorial text-2xl font-semibold text-[#193D32] dark:text-[#A5B9A5]">4+</span>
                  <span className="text-sm text-[#414845] dark:text-[#C1C8C3]">
                    {isKn ? 'ತಲೆಮಾರುಗಳ ನಕ್ಷೆ' : 'Generations Mapped'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-editorial text-2xl font-semibold text-[#193D32] dark:text-[#A5B9A5]">EN / ಕನ್ನಡ</span>
                  <span className="text-sm text-[#414845] dark:text-[#C1C8C3]">
                    {isKn ? 'ಸಾಂಸ್ಕೃತಿಕ ಸಂಬಂಧ ಪದಗಳು' : 'Culturally Authentic Kinship'}
                  </span>
                </div>
              </div>
            </div>

            {/* Artistic Family Constellation Hero Preview */}
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-3xl border border-[#C1C8C3]/70 bg-white p-6 shadow-[0_20px_50px_-20px_rgba(25,61,50,0.14)] sm:p-8 dark:border-[#2A352E] dark:bg-[#171E1A]">
                <div className="mb-6 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#414845] dark:text-[#A5B9A5]">
                      {isKn ? 'ನೇರ ವಂಶಾವಳಿ ಮುನ್ನೋಟ' : 'Live Constellation Preview'}
                    </span>
                    <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                      Rao &amp; Deshpande Lineage
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D3E8D3] px-3 py-1 text-xs font-medium text-[#233426]">
                    <span className="h-2 w-2 rounded-full bg-[#193D32]" />
                    Gundlupet, KA
                  </span>
                </div>

                {/* SVG Curved Connectors + Portrait Constellation */}
                <div className="relative flex min-h-[350px] flex-col justify-between gap-6">
                  <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 520 360" fill="none" aria-hidden="true">
                    <path d="M 210 52 Q 260 40 310 52" stroke="#C4A46A" strokeWidth="2" strokeDasharray="5 4" />
                    <path d="M 260 52 C 260 115, 140 110, 140 165" stroke="#193D32" strokeWidth="2" strokeOpacity="0.65" />
                    <path d="M 260 52 C 260 115, 340 110, 340 165" stroke="#193D32" strokeWidth="2" strokeOpacity="0.65" />
                    <path d="M 340 175 Q 395 162 440 175" stroke="#C4A46A" strokeWidth="2" strokeDasharray="5 4" />
                    <path d="M 390 175 C 390 235, 220 230, 220 295" stroke="#193D32" strokeWidth="2.5" />
                    <path d="M 220 305 Q 290 292 355 305" stroke="#C4A46A" strokeWidth="2" strokeDasharray="5 4" />
                  </svg>

                  {/* Gen 1: Grandparents */}
                  <div className="relative z-10 flex items-center justify-center gap-8 sm:gap-12">
                    <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C1C8C3]/50 bg-white/95 px-3 py-2 shadow-xs dark:border-[#2E3A33] dark:bg-[#1E2722]">
                      <PortraitImg
                        src="https://lh3.googleusercontent.com/aida/ALJJyrBGbJLXMGgr3LRPeqgzJSXfgTKJGP8gVppHOcSlZlSDq60yByDXvMR1Io3Lm3vObR8y5DYGMLWSbsPTQQUAfViKXNKqxU8uk71jJBOS6xzYXWHj8T1hf3V0n9IAALYY8laLV6yZMJLOQppClX4d8aD8flulH9ZkX2MV56Y3hdGWYJlCYRkGTgr8GDtvZnC5C8AIpstBlPoJolutFVF4ZwV1bndfQKePP4dvONniai1AjN2aNLWrg0YomJYavA"
                        alt="Narasimha Rao"
                        initials="NR"
                        bg="#FFEFD7"
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-[#C4A46A]"
                      />
                      <span className="text-xs font-semibold">Narasimha Rao</span>
                      <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">ಅಜ್ಜ • 1942</span>
                    </div>

                    <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C1C8C3]/50 bg-white/95 px-3 py-2 shadow-xs dark:border-[#2E3A33] dark:bg-[#1E2722]">
                      <PortraitImg
                        src="https://lh3.googleusercontent.com/aida/ALJJyrDuIOLcJrI73zS_ayiS7ULXbt-8wrutW46w5trvpALmZLbUvkoAO5WogzFehFAWjLB3OGzKppeeZWAE5_ANKDnYUkp6ruB0yHvc4-tISBkHXqrcfOO6cfzG66CFcVnnWH92wrgrS_DR8rji7_WfGgU9yIOeRH2YVdXzRXuj4PUNk2u-rzhrEWLWSCEHXE7OysX5kTi6AKJWMzzc6QycfdjBleGoAShGvD7nvDnlybAcpnBOZivtfx4w"
                        alt="Shanta Devi"
                        initials="SD"
                        bg="#FFEFD7"
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-[#C4A46A]"
                      />
                      <span className="text-xs font-semibold">Shanta Devi</span>
                      <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">ಅಜ್ಜಿ • 1948</span>
                    </div>
                  </div>

                  {/* Gen 2: Parents & Elder Uncle */}
                  <div className="relative z-10 flex flex-wrap items-center justify-around gap-3">
                    <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C1C8C3]/50 bg-white/95 px-3 py-2 shadow-xs dark:border-[#2E3A33] dark:bg-[#1E2722]">
                      <PortraitImg
                        src="https://lh3.googleusercontent.com/aida/ALJJyrBNncd2p7e2gZcd5yYRlTN6sZajvTFWiw2YSCXsQgGQ5cAcMp3m5IVGrVVKWoVSx3ZExZwMKwjpjc4lwvrGhxIG3wKZ5WWLFHw2oRLVvCVlEuhDhg5ABlwtfIsoIVq6fCOlJntHTRa46NcJE3eqRV0sc3Rlwe6iMhMFIg6L-wNauq0Zh2jdUsfPzfEk5BlBWPsuNUVEkl1juKUvCqhw9ZV7nBYF-dCN4KOLl7keFrNJaBFJ-YvQtIlS-Q"
                        alt="Ramesh Rao"
                        initials="RR"
                        bg="#D3E8D3"
                        className="h-11 w-11 rounded-full object-cover ring-2 ring-[#A5B9A5]"
                      />
                      <span className="text-xs font-semibold">Ramesh Rao</span>
                      <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">ದೊಡ್ಡಪ್ಪ • 1966</span>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-5">
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C1C8C3]/50 bg-white/95 px-3 py-2 shadow-xs dark:border-[#2E3A33] dark:bg-[#1E2722]">
                        <PortraitImg
                          src="https://lh3.googleusercontent.com/aida/ALJJyrCJDIN_cVabztwDcNIx4Zx_ZaiQKBBAxogT0yHBYcKfe0fEBGUsh59YnePlapjo6et89s9GtuzfsZ8BL_ZP2TmIq-qGjNt0HtX5pn1XUmR3ugWywF9tgED4A28ypXOCbjw79UrfN72P5h5VjQCMYcozY2fWWQzaXPznRSmtZSVvsgEH29jndgySEK-KHwEcv1SFNq9R2D1uGMTudEVM6Re0mkl-ZazjGZzsSx9aVh4fi6QsQ0yvbYeNOQ"
                          alt="Raghav Rao"
                          initials="RG"
                          bg="#E2F6E1"
                          className="h-11 w-11 rounded-full object-cover ring-2 ring-[#193D32]"
                        />
                        <span className="text-xs font-semibold">Raghav Rao</span>
                        <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">ತಂದೆ • 1972</span>
                      </div>

                      <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C1C8C3]/50 bg-white/95 px-3 py-2 shadow-xs dark:border-[#2E3A33] dark:bg-[#1E2722]">
                        <PortraitImg
                          src="https://lh3.googleusercontent.com/aida/ALJJyrArq9pKW8IoRKZk3lowUGeI90XtTh6VbtLkvcSCberpT5xXg_4Qig53ABoVstV88Adbu5VXuW_UFJhq6tuYtHd97JxK-azBeFxWrD1WM1aK0kxJm9yMVl502xHKGrTuewCPrj3hHb0ZLOmJPeH_zOtEGHozixWUSIkWVikXmbfPCcaFetqoYRB0oN4KgpZiEaqULrv1cUwOvXBgHkljSZVmaJdfPxg_LA1ADo45OdZ2Hu3TjY3SO7rDUEE"
                          alt="Lakshmi Rao"
                          initials="LR"
                          bg="#E2F6E1"
                          className="h-11 w-11 rounded-full object-cover ring-2 ring-[#193D32]"
                        />
                        <span className="text-xs font-semibold">Lakshmi Rao</span>
                        <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">ತಾಯಿ • 1975</span>
                      </div>
                    </div>
                  </div>

                  {/* Gen 3: You & Spouse */}
                  <div className="relative z-10 flex flex-wrap items-center justify-center gap-5 sm:gap-8">
                    <div className="flex items-center gap-3 rounded-full bg-[#193D32] px-4 py-2 text-white shadow-sm">
                      <PortraitImg
                        src="https://lh3.googleusercontent.com/aida/ALJJyrB5mle_bhAO5oaynQDxS-gqx7h7GnfBNfKw_3mmlTtyBLfpUBmMhPwQrDuvbNoiT_Gokfw7FxF_KX3GQ3D6kEfAxjjetDScCRGL9ZsG8l3BWOZeQDrLUEDhW0ZAH1C4I0JOyMKn8s9rqw092CHjqqJxV6cMbWTIRCM_lATgBeK-pi880iEc_NGKquTqaEE27rILdkUQm1BqnctOFHpGIX87tMoskogkebbD__65flPzrqkT02jqc9qH"
                        alt="Ananya Rao"
                        initials="AR"
                        bg="#FFEFD7"
                        className="h-10 w-10 rounded-full object-cover ring-2 ring-white"
                      />
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold">Ananya Rao (You)</span>
                        <span className="font-mono-heritage text-[11px] opacity-90">ನೀವು • 1996</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-full border border-[#C1C8C3]/70 bg-[#F5F4EF] px-4 py-2 dark:border-[#2E3A33] dark:bg-[#1E2722]">
                      <PortraitImg
                        src="https://lh3.googleusercontent.com/aida/ALJJyrBhUHFCqHAp45vmaiEMDP-zOWNUOxrJ-6jRvBYctVitnBlAzVxyHMyhCh9zIGoEHK3v7qcKHay2yK4ileOEhsMU-TNdX5VTROC5OE0lW1GOiIBushcoARg5w-2h7qyFwwIzaL86YneBcL38yP65f_h91VDcEyp0BdqF7-mkNdR-h9V9c9tyOoEFuCtlJewTlUiHjPDjtc4lOABbhHeyd2S-YJMUW86E6E8bAKZ_FPcTHkRcvo25lBJjpA"
                        alt="Vikram Deshpande"
                        initials="VD"
                        bg="#D3E8D3"
                        className="h-9 w-9 rounded-full object-cover"
                      />
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-[#252923] dark:text-white">Vikram D.</span>
                        <span className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">Spouse • 1994</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How Vamsha Works */}
        <section id="how-it-works" className="border-y border-[#C1C8C3]/60 bg-[#F5F4EF] py-16 dark:border-[#2A352E] dark:bg-[#151C18]">
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="font-editorial text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
                {isKn ? 'ವಂಶ ನಿಮ್ಮ ಪರಂಪರೆಯನ್ನು ಹೇಗೆ ಸಂರಕ್ಷಿಸುತ್ತದೆ' : 'How Vamsha Preserves Your Heritage'}
              </h2>
              <p className="mt-2 text-base text-[#414845] dark:text-[#C1C8C3]">
                {isKn
                  ? 'ಹರಡಿದ ಕುಟುಂಬದ ಫೋಟೋಗಳು ಮತ್ತು ಹಿರಿಯರ ಕಥೆಗಳನ್ನು ಜೀವಂತ ವಂಶಾವಳಿಯನ್ನಾಗಿಸುವ ಮೂರು ಸರಳ ಹಂತಗಳು.'
                  : 'Three quiet steps to turn scattered family albums and oral stories into a living constellation.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <article className="flex flex-col gap-4 rounded-2xl border border-[#C1C8C3]/70 bg-white p-6 dark:border-[#2A352E] dark:bg-[#1B241F]">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E2F6E1] text-[#12362C]">
                  <GitBranch className="h-5 w-5" />
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                  {isKn ? 'ಪ್ರತಿ ತಲೆಮಾರನ್ನು ಜೋಡಿಸಿ' : 'Map Every Generation'}
                </h3>
                <p className="text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                  Arrange paternal and maternal branches across horizontal or vertical generation bands with clear relationship links.
                </p>
              </article>

              <article className="flex flex-col gap-4 rounded-2xl border border-[#C1C8C3]/70 bg-white p-6 dark:border-[#2A352E] dark:bg-[#1B241F]">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFEFD7] text-[#412D00]">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                  {isKn ? 'ನಿಖರ ಸಂಬಂಧವನ್ನು ತಿಳಿಯಿರಿ' : 'Discover Exact Kinship'}
                </h3>
                <p className="text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                  Type any relative’s name to trace the visual path and see culturally accurate English and ಕನ್ನಡ kinship terms instantly.
                </p>
              </article>

              <article className="flex flex-col gap-4 rounded-2xl border border-[#C1C8C3]/70 bg-white p-6 dark:border-[#2A352E] dark:bg-[#1B241F]">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D3E8D3] text-[#233426]">
                  <ImageIcon className="h-5 w-5" />
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                  {isKn ? 'ಕುಟುಂಬದ ನೆನಪುಗಳನ್ನು ಕಾಪಾಡಿ' : 'Archive Family Memories'}
                </h3>
                <p className="text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                  Curate wedding albums, ancestral home portraits, and milestone timelines tagged to the relatives who lived them.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Smart Relationship Finder Spotlight */}
        <section id="relationship-finder" className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
          <div className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#C1C8C3]/70 bg-white p-6 sm:p-10 lg:grid-cols-12 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#193D32] dark:text-[#A5B9A5]">
                Smart Relationship Finder
              </span>
              <h2 className="font-editorial text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
                {isKn ? 'ನಾವು ಹೇಗೆ ಸಂಬಂಧಿಗಳು?' : 'How Are We Connected?'}
              </h2>
              <p className="text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                No more guessing at family gatherings. Vamsha translates complex multi-hop connections into warm, plain-spoken English and authentic Kannada kinship terms.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/relationships')}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#193D32] hover:underline cursor-pointer dark:text-[#E2F6E1]"
                >
                  <span>{isKn ? 'ಸಂಬಂಧ ಶೋಧಕ ಪ್ರಯತ್ನಿಸಿ' : 'Try Relationship Finder'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-5 rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-6 dark:border-[#2A352E] dark:bg-[#1E2722]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <PortraitImg
                    src="https://lh3.googleusercontent.com/aida/ALJJyrBNncd2p7e2gZcd5yYRlTN6sZajvTFWiw2YSCXsQgGQ5cAcMp3m5IVGrVVKWoVSx3ZExZwMKwjpjc4lwvrGhxIG3wKZ5WWLFHw2oRLVvCVlEuhDhg5ABlwtfIsoIVq6fCOlJntHTRa46NcJE3eqRV0sc3Rlwe6iMhMFIg6L-wNauq0Zh2jdUsfPzfEk5BlBWPsuNUVEkl1juKUvCqhw9ZV7nBYF-dCN4KOLl7keFrNJaBFJ-YvQtIlS-Q"
                    alt="Ramesh Rao"
                    initials="RR"
                    bg="#FFEFD7"
                    className="h-14 w-14 rounded-full object-cover ring-2 ring-[#C4A46A]"
                  />
                  <div>
                    <h3 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">Ramesh Rao</h3>
                    <p className="text-sm font-medium text-[#193D32] dark:text-[#A5B9A5]">
                      Your Father’s Elder Brother • ನಿಮ್ಮ ತಂದೆಯ ಅಣ್ಣ (ದೊಡ್ಡಪ್ಪ)
                    </p>
                  </div>
                </div>
                <span className="font-mono-heritage rounded-full border border-[#C1C8C3] bg-white px-3 py-1 text-xs font-medium text-[#252923] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white">
                  +1 Generation
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#C1C8C3]/60 pt-4 text-xs font-medium dark:border-[#2E3A33]">
                <span className="rounded-full bg-[#E2F6E1] px-3 py-1.5 text-[#12362C]">You (Ananya)</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#414845]" />
                <span className="rounded-full border border-[#C1C8C3] bg-white px-3 py-1.5 text-[#252923] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white">
                  Raghav (Father)
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#414845]" />
                <span className="rounded-full bg-[#FFEFD7] px-3 py-1.5 text-[#412D00]">
                  Ramesh (Elder Brother)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Family Heritage Gallery Preview */}
        <section id="heritage-gallery" className="mx-auto max-w-7xl px-4 pb-16 sm:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-editorial text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
                {isKn ? 'ಕುಟುಂಬ ಪರಂಪರೆ ಗ್ಯಾಲರಿ' : 'Family Heritage Gallery'}
              </h2>
              <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
                Editorial preservation for wedding albums, ancestral homes, and festival portraits.
              </p>
            </div>
            <Link
              to="/gallery"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#193D32] hover:underline dark:text-[#A5B9A5]"
            >
              <span>{isKn ? 'ಪೂರ್ಣ ಆರ್ಕೈವ್ ತೆರೆಯಿರಿ' : 'Open Full Archive'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                title: 'Mysuru Veranda Portrait',
                meta: '1968 • Mysuru, Karnataka',
                src: 'https://lh3.googleusercontent.com/aida/ALJJyrBt_atIQ7O4YMd9LD3n2kAmqVdntcj430TgQDjy3vfYEj8mbW7YRWTho22NOdlUbOZENvudJwNZnuZTD_Vz0ak7oK_4Vl58UzSIuEnAMzsh6DuhQbyH852EK6p85k7kV968x3Pb-edq0Vkn_iTx7Jau_hBD1po9QaSZ62jj3r37VAhG6plt7-mkfNAgWdcLcRZ7RV6Be3x7L5-acaojEKX5pS336fTcbD3nT6I7uBbYnqCP-BYPrbNJGurZ',
                bg1: '#193D32',
                bg2: '#2A4D42',
              },
              {
                title: "Raghav & Lakshmi's Wedding",
                meta: '1994 • Bengaluru',
                src: 'https://lh3.googleusercontent.com/aida/ALJJyrAXLsgHjRKB7j3yiXTYywsdRfpwcTOpJId-H_AyFDmi-uMryQmg1ErHQfu0WqoENZ_tlQbxcFEx2cFke5-6T0fWRxJwrN3xZyf95kRy0y-3jm_x-dyyT4rz0zSzQqmYhWvq1c2dj058trzGHNzqoeUd7mfymMfmKhzjOaZ4IGWVCGsEs72V8NBOjG6SndJzZaz8XB9lVzc_aWYyYQlwOlsTZN8AIFnhsSY6YVmDnKCwukKB8izcdI7wx_k',
                bg1: '#412D00',
                bg2: '#193D32',
              },
              {
                title: 'Ugadi Morning at Gundlupet',
                meta: '2024 • Ancestral Courtyard',
                src: 'https://lh3.googleusercontent.com/aida/ALJJyrBwKKwL4F3n0MYAtch7E3stnJPwOOmirZmxb6HLYlKMeK0mbmC8P06DEaRfiDXnIo_uO2-Ly2N6g4ARePkRRhDoKtJRl7JuVjKKGLfpBe3c3wY5eB37_DyUE-GKANIidaYQpNQiBIq7kxpe77UnhvkMpYovBFNcA2lXqBemHxxjJjLI0zFt3UxessxQ8zjH8NZpUZduHOqyPWEpRWwsbzzuuHbQmY05Q27mSKijgqPP7hKfW_cTrZE',
                bg1: '#233426',
                bg2: '#12362C',
              },
            ].map((item) => (
              <figure key={item.title} className="overflow-hidden rounded-2xl border border-[#C1C8C3]/70 bg-white dark:border-[#2A352E] dark:bg-[#171E1A]">
                <img
                  src={item.src}
                  alt={item.title}
                  onError={(e) => {
                    e.currentTarget.src = makeGalleryFallback(item.title, item.meta, item.bg1, item.bg2);
                  }}
                  className="h-56 w-full object-cover"
                />
                <figcaption className="p-4">
                  <p className="text-sm font-semibold text-[#252923] dark:text-white">{item.title}</p>
                  <p className="font-mono-heritage mt-0.5 text-xs text-[#414845] dark:text-[#A5B9A5]">{item.meta}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Privacy, Testimonial Band */}
        <section id="privacy" className="bg-[#193D32] py-16 text-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-8 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <h2 className="font-editorial text-3xl font-semibold sm:text-4xl">
                {isKn ? 'ಗೌಪ್ಯತೆಗೆ ಮೊದಲ ಆದ್ಯತೆ. ತಲೆಮಾರುಗಳಿಗಾಗಿ ನಿರ್ಮಿತ.' : 'Private by Design. Built for Generations.'}
              </h2>
              <p className="max-w-prose text-base leading-relaxed text-white/90">
                Your family’s lineage, portraits, and native village records belong exclusively to your family circle. Role-based permissions let elders curate history while younger members contribute memories safely.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-medium">
                  <Lock className="h-3.5 w-3.5 text-[#C4A46A]" />
                  Invite-Only Family Vault
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-medium">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C4A46A]" />
                  Granular Member Permissions
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-white/20 bg-white/10 p-6">
              <p className="font-editorial mb-4 text-xl italic leading-relaxed">
                “For the first time, my children in Bengaluru and cousins in Mysuru can see exactly how everyone is connected—in both English and Kannada.”
              </p>
              <div className="flex items-center gap-3">
                <PortraitImg
                  src="https://lh3.googleusercontent.com/aida/ALJJyrBNncd2p7e2gZcd5yYRlTN6sZajvTFWiw2YSCXsQgGQ5cAcMp3m5IVGrVVKWoVSx3ZExZwMKwjpjc4lwvrGhxIG3wKZ5WWLFHw2oRLVvCVlEuhDhg5ABlwtfIsoIVq6fCOlJntHTRa46NcJE3eqRV0sc3Rlwe6iMhMFIg6L-wNauq0Zh2jdUsfPzfEk5BlBWPsuNUVEkl1juKUvCqhw9ZV7nBYF-dCN4KOLl7keFrNJaBFJ-YvQtIlS-Q"
                  alt="Ramesh Rao"
                  initials="RR"
                  bg="#FFEFD7"
                  className="h-10 w-10 rounded-full object-cover"
                />
                <div>
                  <p className="text-sm font-semibold">Ramesh Rao</p>
                  <p className="text-xs text-white/80">Family Historian • Mysuru</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-8">
          <h2 className="font-editorial mb-10 text-center text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ಪದೇ ಪದೇ ಕೇಳಲಾಗುವ ಪ್ರಶ್ನೆಗಳು' : 'Frequently Asked Questions'}
          </h2>
          <div className="flex flex-col gap-4">
            <details className="rounded-2xl border border-[#C1C8C3]/70 bg-white p-5 dark:border-[#2A352E] dark:bg-[#171E1A]" open>
              <summary className="cursor-pointer text-base font-semibold text-[#252923] dark:text-white">
                Does Vamsha support Kannada kinship terms accurately?
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                Yes. Vamsha distinguishes maternal and paternal relationships—such as ಚಿಕ್ಕಪ್ಪ, ದೊಡ್ಡಪ್ಪ, ಮಾವ, and ಅತ್ತೆ—using culturally authentic Kannada terminology rather than literal translations, and allows customizing terms per family.
              </p>
            </details>
            <details className="rounded-2xl border border-[#C1C8C3]/70 bg-white p-5 dark:border-[#2A352E] dark:bg-[#171E1A]">
              <summary className="cursor-pointer text-base font-semibold text-[#252923] dark:text-white">
                Can I control who edits our family tree?
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                Yes. Family Owners and Admins can assign Admin, Editor, or Viewer permissions per member, monitor audit logs, and control read-only share links.
              </p>
            </details>
          </div>
        </section>
      </main>

      {/* Premium Footer */}
      <footer className="border-t border-[#C1C8C3]/70 bg-[#F5F4EF] py-12 dark:border-[#2A352E] dark:bg-[#141A16]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-8 md:flex-row md:items-center">
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">Vamsha</span>
              <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-xs font-medium text-[#412D00]">ವಂಶ</span>
            </div>
            <p className="text-sm text-[#414845] dark:text-[#C1C8C3]">
              Discover Your Roots. Connect Your Generations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-[#414845] dark:text-[#C1C8C3]">
            <Link to="/dashboard" className="hover:text-[#193D32] dark:hover:text-white">
              Dashboard
            </Link>
            <Link to="/tree" className="hover:text-[#193D32] dark:hover:text-white">
              Constellation Explorer
            </Link>
            <Link to="/relationships" className="hover:text-[#193D32] dark:hover:text-white">
              Relationship Finder
            </Link>
            <Link to="/gallery" className="hover:text-[#193D32] dark:hover:text-white">
              Heritage Gallery
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
