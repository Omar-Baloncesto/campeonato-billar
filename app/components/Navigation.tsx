'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, CalendarDays, UserRound, UsersRound, Network, ListChecks, Trophy, Settings, Group } from 'lucide-react';

export const NAV_ITEMS = [
  { label: 'Inicio', href: '/', icon: LayoutDashboard },
  { label: 'Organizar', href: '/gestion', icon: UsersRound },
  { label: 'Jugadores', href: '/jugadores', icon: UserRound },
  { label: 'Calendario', href: '/calendario', icon: CalendarDays },
  { label: 'Grupos', href: '/grupos', icon: Group },
  { label: 'Resultados', href: '/resultados', icon: ListChecks },
  { label: 'Eliminación', href: '/eliminacion', icon: Network },
  { label: 'Ranking', href: '/ranking', icon: Trophy },
  { label: 'Configuración', href: '/configuracion', icon: Settings },
];

export default function Navigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegación principal" className="club-nav">
      {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
        <Link key={href} href={href} title={label} aria-label={label}
          aria-current={pathname === href ? 'page' : undefined}>
          {(href === '/gestion' || href === '/configuracion') && <Icon size={17} />}
          {href !== '/configuracion' && label}
        </Link>
      ))}
    </nav>
  );
}
