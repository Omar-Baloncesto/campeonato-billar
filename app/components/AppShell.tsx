'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from '../lib/theme';
import {categories,type Category} from '../lib/competencia';
import Header from './Header';
import MobileMenu from './MobileMenu';
import ScrollToTop from './ScrollToTop';
import AutoRefresh from './AutoRefresh';

export default function AppShell({ children,category,active }: { children: React.ReactNode;category?:Category;active?:Partial<Record<Category,string>> }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pathname = usePathname();

  const flash=pathname==='/relampago';
  const publicView=active&&pathname!=='/gestion'&&pathname!=='/parejas';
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
      {publicView&&<nav className="tournament-switch" aria-label="Campeonatos publicados">
        {(Object.keys(categories) as Category[]).map(c=><button key={c} disabled={!active[c]} aria-pressed={!flash&&category===c&&!!active[c]}
          onClick={()=>{document.cookie='categoria='+c+'; Path=/; SameSite=Lax; Max-Age=31536000';if(flash)location.assign('/');else location.reload();}}>{categories[c]}</button>)}
        <button aria-pressed={flash} onClick={()=>{if(!flash)location.assign('/relampago');}}>Torneo Relámpago</button>
      </nav>}
      {publicView&&!flash&&!Object.keys(active).length?<main className="text-center py-12">Aún no hay campeonatos publicados.</main>:children}
      <ScrollToTop />
      {!flash && pathname !== '/parejas' && pathname !== '/gestion' && <AutoRefresh intervalMs={12000} />}
    </ThemeProvider>
  );
}
