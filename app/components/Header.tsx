'use client';

import Link from 'next/link';
import { Menu, UsersRound } from 'lucide-react';
import Navigation from './Navigation';
import ThemeToggle from './ThemeToggle';

interface HeaderProps {
  isMenuOpen?: boolean;
  onMenuToggle?: () => void;
}

export default function Header({ isMenuOpen, onMenuToggle }: HeaderProps) {
  return (
    <header className="club-head">
      <div className="club-wrap">
        <Link href="/" className="brand">
          <span aria-hidden="true" />
          <div>Billar 3 Bandas<small>Club Tennis Cúcuta</small></div>
        </Link>
        <Navigation />
        <Link href="/parejas" className="mobile-pair"><UsersRound size={17}/>Parejas</Link>
        <ThemeToggle />
        <button className="mobile-menu" onClick={onMenuToggle} aria-label="Abrir menú" aria-expanded={isMenuOpen}>
          <Menu size={22} />
        </button>
      </div>
    </header>
  );
}
