import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/barlow-condensed/latin-800.css";
import "./globals.css";
import "./club.css";
import "./phases.css";
import {connected,current} from './lib/torneo-db';
import AppShell from "./components/AppShell";

export const metadata: Metadata = {
  title: "Billar 3 Bandas - Club Tennis Cúcuta",
  description: "Campeonato de Billar a Tres Bandas - Club Tennis Cúcuta. Torneo individual y por parejas. Calendario, resultados y clasificación.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const panel=connected?await current().catch(()=>null):null;
  return (
    <html
      lang="es"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('theme')==='light'){document.documentElement.setAttribute('data-theme','light')}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <AppShell category={panel?.category} active={panel?.active}>
          <main className="flex-1">
            {children}
          </main>
        </AppShell>
        <footer className="py-6 text-center border-t border-emerald-500/10">
          {process.env.TORNEO_SUPABASE_URL && <a href="/gestion" className="inline-block text-sm font-semibold mb-3 underline">Administrar campeonato</a>}
          <nav className="flex justify-center gap-3 mb-3" aria-label="Enlaces rápidos">
            <Link href="/parejas" className="text-xs text-text-muted hover:text-emerald-400 transition">Parejas</Link>
            <span className="text-text-muted/70 text-xs">·</span>
            <Link href="/resultados" className="text-xs text-text-muted hover:text-emerald-400 transition">Resultados</Link>
            <span className="text-text-muted/70 text-xs">·</span>
            <Link href="/eliminacion" className="text-xs text-text-muted hover:text-emerald-400 transition">Eliminación</Link>
            <span className="text-text-muted/70 text-xs">·</span>
            <Link href="/ranking" className="text-xs text-text-muted hover:text-emerald-400 transition">Ranking</Link>
          </nav>
          <div className="text-[11px] text-text-muted tracking-[0.25em] uppercase">
            Billar 3 Bandas · Club Tennis · Cúcuta
          </div>
        </footer>
      </body>
    </html>
  );
}
