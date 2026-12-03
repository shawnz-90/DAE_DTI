"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";

const routes = [
  { key: "/", label: "Accueil" },
  { key: "/orders", label: "Commandes" },
  { key: "/daes", label: "DAE" },
  { key: "/mappings", label: "Correspondance des données" },
  { key: "/exports", label: "Historique des exports" },
  { key: "/settings", label: "Paramètres" },
  { key: "/guide", label: "Guide des codes douaniers" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const selected = routes.find((route) => route.key !== "/" && pathname.startsWith(`${route.key}/`))?.key ?? pathname;

  return (
    <ConfigProvider locale={frFR} theme={{ token: { colorPrimary: "#2563eb", borderRadius: 6 } }}>
      <div className="app-shell">
        <aside className="sidebar">
          <Link href="/" className="brand" aria-label="GAMMA DTI+ — Accueil"><span className="brand-symbol" aria-hidden="true">G</span><span className="brand-wordmark">GAMMA<span>DTI+</span></span></Link>
          <div className="navigation-label">ESPACE DE TRAVAIL</div>
          <nav className="side-navigation" aria-label="Navigation principale">
            {routes.map(({ key, label }, index) => (
              <Link key={key} href={key} aria-label={label} title={label} className={`nav-item${selected === key ? " is-active" : ""}`} aria-current={selected === key ? "page" : undefined}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={[
                  "M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9",
                  "M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h6",
                  "M8 3H4v18h16V7h-8V3M8 13h8M8 17h5",
                  "M3 5h6v6H3zM15 13h6v6h-6zM9 8h6a3 3 0 0 1 3 3v2M6 11v5h9",
                  "M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6",
                  "M4 7h16M4 17h16M8 4v6M16 14v6",
                  "M4 3h12l4 4v14H4V3Zm12 0v5h4M8 12h8M8 16h6",
                ][index]} /></svg>
                <span className="nav-label">{label}</span>
                {selected === key && <span className="active-dot" aria-hidden="true" />}
              </Link>
            ))}
          </nav>
          <div className="sidebar-footer"><span aria-hidden="true">+</span> GAMMA DTI+</div>
        </aside>
        <div className="workspace">
          <header className="workspace-header"><div className="breadcrumb"><span>Espace de travail</span><span aria-hidden="true">/</span><span className="current-page">{routes.find((route) => route.key === selected)?.label ?? "Page introuvable"}</span></div><span className="header-badge">DTI+</span></header>
          <main className="workspace-main"><div className="page-heading"><span className="page-eyebrow">GAMMA / DTI+</span><h1>{routes.find((route) => route.key === selected)?.label ?? "Page introuvable"}</h1></div><div className="app-content">{children}</div></main>
        </div>
      </div>
    </ConfigProvider>
  );
}
