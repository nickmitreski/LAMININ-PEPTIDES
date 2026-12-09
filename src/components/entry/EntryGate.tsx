import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import EntryScreen from './EntryScreen';

export const ENTRY_STORAGE_KEY = 'laminin-entry-verified';

const LEGAL_PATHS = [
  '/privacy',
  '/disclaimer',
  '/terms-and-conditions',
  '/guarantee',
  '/shipping',
] as const;

function isLegalPath(pathname: string): boolean {
  return LEGAL_PATHS.includes(pathname as (typeof LEGAL_PATHS)[number]);
}

function isAdminPath(pathname: string): boolean {
  return pathname.startsWith('/admin');
}

function readEntryVerified(): boolean {
  try {
    return localStorage.getItem(ENTRY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** True when the visitor can use the store (gate passed, or a legal/admin path). */
const EntryOpenContext = createContext(true);

/**
 * Renders its children only once the entry gate is open. Used for side-effect
 * components (analytics, chat) that previously did not mount behind the gate.
 */
export function WhenEntryOpen({ children }: { children: ReactNode }) {
  return useContext(EntryOpenContext) ? <>{children}</> : null;
}

// React 18 has no typed `inert` prop; it passes the lowercase attribute through.
const INERT_PROPS = { inert: '', 'aria-hidden': true } as unknown as Record<string, never>;

export default function EntryGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  // Sync-read so returning visitors never flash a blank carbon screen.
  const [verified, setVerified] = useState(readEntryVerified);

  const handleComplete = () => {
    try {
      localStorage.setItem(ENTRY_STORAGE_KEY, '1');
    } catch {
      /* ignore */
    }
    setVerified(true);
  };

  const gated =
    !isAdminPath(location.pathname) && !verified && !isLegalPath(location.pathname);

  // While the gate is shown, the page underneath must not scroll (the gate
  // covers the viewport exactly as it did when it replaced the page).
  useEffect(() => {
    if (!gated) return undefined;
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = previous;
    };
  }, [gated]);

  // The page stays in the DOM (inert and hidden from assistive tech) under the
  // full-screen gate, so its content is readable by search engines. People see
  // and use the same gate as before.
  return (
    <EntryOpenContext.Provider value={!gated}>
      <div style={{ display: 'contents' }} {...(gated ? INERT_PROPS : {})}>
        {children}
      </div>
      {gated && (
        <div className="fixed inset-0 z-[10000] overflow-y-auto overscroll-contain">
          <EntryScreen onComplete={handleComplete} />
        </div>
      )}
    </EntryOpenContext.Provider>
  );
}
