'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from '../lib/theme';
import Header from './Header';
import MobileMenu from './MobileMenu';
import ScrollToTop from './ScrollToTop';
import AutoRefresh from './AutoRefresh';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <ThemeProvider>
      <div className="sticky top-0 z-40">
        <Header
          isMenuOpen={isMenuOpen}
          onMenuToggle={() => setIsMenuOpen((prev) => !prev)}
        />
      </div>
      <MobileMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        pathname={pathname}
      />
      {children}
      <ScrollToTop />
      {pathname !== '/parejas' && pathname !== '/gestion' && <AutoRefresh intervalMs={12000} />}
    </ThemeProvider>
  );
}
