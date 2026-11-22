import { StrictMode, useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const isOsmPocRoute = window.location.pathname.replace(/\/$/, '').endsWith('/osm-poc')
  || new URLSearchParams(window.location.search).get('view') === 'osm-poc';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    {isOsmPocRoute ? <OsmPocEntry /> : <App />}
  </StrictMode>,
);

function OsmPocEntry() {
  const [Page, setPage] = useState<ComponentType | null>(null);

  useEffect(() => {
    void import('./poc/OsmPocPage').then((module) => setPage(() => module.OsmPocPage));
  }, []);

  return Page ? <Page /> : <div className="osm-poc-loading">Loading OSM map PoC…</div>;
}
