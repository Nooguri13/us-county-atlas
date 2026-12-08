import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import AreaSearch from './AreaSearch';
import AskAtlas from './AskAtlas';
import { LocateButton } from './Spotlight';
import Palette from './Palette';
import { toggleTheme, useDark } from '../lib/theme';

const NAV = [
  { to: '/ask', label: '✦ Ask AI' },
  { to: '/', label: 'Home', end: true },
  { to: '/match', label: 'Find your place' },
  { to: '/story', label: 'Data story' },
  { to: '/explore', label: 'Explore' },
  { to: '/trends', label: 'Trends' },
  { to: '/3d', label: '3D view' },
  { to: '/leaderboard', label: 'Rankings' },
  { to: '/states', label: 'States' },
  { to: '/report-card', label: 'State grades' },
  { to: '/compare', label: 'Compare' },
  { to: '/ai', label: 'AI insights' },
  { to: '/case-study', label: 'How I built it', more: true },
  { to: '/disasters', label: 'Disaster explorer', more: true },
  { to: '/present', label: '▶ Presentation mode', more: true },
  { to: '/jacksonville', label: 'Jacksonville property', more: true },
  { to: '/my', label: '★ My places', more: true },
  { to: '/moving', label: 'Moving calculator', more: true },
  { to: '/play', label: 'Higher or Lower game', more: true },
  { to: '/data', label: 'Download data', more: true },
  { to: '/gallery', label: 'Map gallery', more: true },
  { to: '/safety', label: 'Safety', more: true },
  { to: '/environment', label: 'Fire & environment', more: true },
  { to: '/jobs', label: 'Jobs', more: true },
  { to: '/finder', label: 'County finder', more: true },
  { to: '/about', label: 'About & sources', more: true },
] as { to: string; label: string; end?: boolean; more?: boolean }[];

export const SESSION_URL = 'https://app.devin.ai/sessions/2adc9477816b4d95a5c33a92d4c2158d';

export function Logo() {
  return (
    <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="#ffffff" />
      <path d="M14 22l8-6 10 3 9-4 9 6-2 9 4 7-7 9-9 2-6 4-6-5-8-2-4-10z" fill="#112e51" />
      <circle cx="33" cy="32" r="5" fill="#ffbe2e" />
    </svg>
  );
}

export default function Layout() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const dark = useDark();
  useEffect(() => { window.scrollTo(0, 0); setOpen(false); }, [loc.pathname]);
  return (
    <>
      <a className="skip" href="#main">Skip to main content</a>
      <div className="banner">
        <div className="container">
          <span>An independent public-data project by <b>Sai Rithwik Nooguri</b></span>
          <span className="banner-src">Sources: Census · CDC · FEMA · BLS · BEA · NHTSA <button className="theme-btn" onClick={toggleTheme} aria-label="Toggle dark mode">{dark ? '☀ Light' : '☾ Dark'}</button></span>
        </div>
      </div>
      <header className="masthead">
        <div className="container masthead-inner">
          <Link to="/" className="brand">
            <Logo />
            <div>
              <div className="brand-name">US County Atlas</div>
              <div className="brand-tag">Every county. Every factor. One map.</div>
            </div>
          </Link>
          <div className="masthead-search"><AreaSearch compact /><LocateButton /><button className="locate-btn kbd-btn" title="Command palette (Ctrl+K)" onClick={() => window.dispatchEvent(new Event('open-palette'))}>Ctrl K</button></div>
          <button className="menu-btn" onClick={() => setOpen(!open)} aria-expanded={open}>Menu</button>
        </div>
        <nav className={`mainnav ${open ? 'open' : ''}`} aria-label="Primary">
          <div className="container">
            {NAV.filter((n) => !n.more).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                {n.label}
              </NavLink>
            ))}
            <div className={`nav-more ${NAV.some((n) => n.more && loc.pathname.startsWith(n.to)) ? 'active' : ''}`} tabIndex={0}>
              <span>More ▾</span>
              <div className="nav-menu">
                {NAV.filter((n) => n.more).map((n) => <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'active' : '')}>{n.label}</NavLink>)}
              </div>
            </div>
          </div>
        </nav>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <AskAtlas />
      <Palette pages={NAV} />
      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <div className="footer-brand"><Logo /> <span>US County Atlas</span></div>
            <p>Interactive data on 3,144 U.S. counties and county-equivalents across 88 indicators, from population and traffic deaths to wildfire risk, air quality and jobs.</p>
            <p className="small">Created and authored by <b>Sai Rithwik Nooguri</b>. Independent project; not affiliated with any government agency.</p>
          </div>
          <div>
            <h4>Explore</h4>
            {NAV.slice(1, 11).map((n) => <Link key={n.to} to={n.to}>{n.label}</Link>)}
          </div>
          <div>
            <h4>Topics</h4>
            {NAV.slice(11).map((n) => <Link key={n.to} to={n.to}>{n.label}</Link>)}
          </div>
          <div>
            <h4>Sources</h4>
            <a href="https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation" target="_blank" rel="noreferrer">County Health Rankings 2025</a>
            <a href="https://hazards.fema.gov/nri/" target="_blank" rel="noreferrer">FEMA National Risk Index</a>
            <a href="https://www.bls.gov/cew/" target="_blank" rel="noreferrer">BLS QCEW 2023</a>
            <a href="https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html" target="_blank" rel="noreferrer">Census Gazetteer 2023</a>
            <a href="https://www.census.gov/programs-surveys/popest.html" target="_blank" rel="noreferrer">Census population estimates 1970–2025</a>
            <a href="https://apps.bea.gov/regional/downloadzip.htm" target="_blank" rel="noreferrer">BEA regional income &amp; jobs 1969+</a>
            <a href="https://www.bls.gov/lau/" target="_blank" rel="noreferrer">BLS LAUS 1990–2025</a>
            <a href="https://www.nhtsa.gov/research-data/fatality-analysis-reporting-system-fars" target="_blank" rel="noreferrer">NHTSA FARS 1975–2024</a>
            <a href={SESSION_URL} target="_blank" rel="noreferrer" className="muted">Request changes</a>
          </div>
        </div>
        <div className="container footer-bottom">© {new Date().getFullYear()} Sai Rithwik Nooguri · US County Atlas · Built with open public data</div>
      </footer>
    </>
  );
}
