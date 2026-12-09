/**
 * SEO metadata shared by the runtime (useDocumentTitle) and the build-time
 * prerender script (scripts/prerender-seo.ts). Changing these strings never
 * changes anything rendered on the page itself, only <head> tags.
 *
 * Keep this module free of import.meta.env and browser APIs: it also runs in Node.
 */

export const SEO_SITE_NAME = 'Laminin Peptide Lab';

export interface RouteSeo {
  path: string;
  /** Full document title (already includes the site name). */
  title: string;
  description: string;
  /** Visible page heading, used for the crawlable prerender block. */
  h1: string;
}

export const HOME_SEO: RouteSeo = {
  path: '/',
  title: 'Buy Research Peptides Australia | Laminin Peptide Lab',
  description:
    'Buy research peptides in Australia from Laminin Peptide Lab: ≥99% purity standard, HPLC-verified batches with certificates of analysis, and express tracked shipping to Melbourne, Sydney, Brisbane and Australia-wide.',
  h1: 'Laminin Peptide Lab: research peptides Australia',
};

export const ROUTE_SEO: Record<string, RouteSeo> = {
  '/library': {
    path: '/library',
    title: 'Research Peptides Catalogue Australia | Laminin Peptide Lab',
    description:
      'Browse the full Laminin Peptide Lab catalogue of research peptides in Australia, including BPC-157, TB-500, GHK-Cu, NAD+ and MOTS-c, with batch certificates of analysis. Laboratory research use only.',
    h1: 'Compound library',
  },
  '/research': {
    path: '/research',
    title: 'Peptide Research Library | Laminin Peptide Lab Australia',
    description:
      'Curated peptide research summaries with credible references, organised by research area, from Laminin Peptide Lab, an Australian research peptide supplier.',
    h1: 'Research library',
  },
  '/coa': {
    path: '/coa',
    title: 'Peptide COA & HPLC Purity Results | Laminin Peptide Lab',
    description:
      'Browse and download certificates of analysis (COA) for Laminin research peptides: independently verified HPLC purity, mass and identity data for each batch.',
    h1: 'Certificates of analysis',
  },
  '/faq': {
    path: '/faq',
    title: 'Research Peptides FAQ Australia | Laminin Peptide Lab',
    description:
      'Answers on buying research peptides in Australia from Laminin Peptide Lab: certificates of analysis, purity standards, storage, shipping and the purity assurance guarantee.',
    h1: 'Frequently asked questions',
  },
  '/guarantee': {
    path: '/guarantee',
    title: '≥99% Purity Assurance Guarantee | Laminin Peptide Lab',
    description:
      'The Laminin Peptide Lab purity assurance guarantee: a minimum ≥99% purity standard for research peptides, verified by HPLC, with certificates of analysis and a refund policy.',
    h1: 'Purity assurance guarantee',
  },
  '/reconstitution-calculator': {
    path: '/reconstitution-calculator',
    title: 'Peptide Reconstitution Calculator | Laminin Peptide Lab',
    description:
      'Peptide reconstitution calculator for laboratory research workflows: convert vial strength and bacteriostatic water volume into concentration and draw volume.',
    h1: 'Reconstitution calculator',
  },
  '/contact': {
    path: '/contact',
    title: 'Contact Laminin Peptide Lab | Research Peptides Australia',
    description:
      'Contact Laminin Peptide Lab, an Australian research peptide supplier, by email or contact form for technical support, supply enquiries or certificate questions.',
    h1: 'Contact',
  },
  '/shipping': {
    path: '/shipping',
    title: 'Express Peptide Shipping Australia-Wide | Laminin Peptide Lab',
    description:
      'Laminin Peptide Lab shipping: next business day dispatch, tracked express delivery across Australia including Melbourne, $11.90 flat rate and complimentary express on orders over $250.',
    h1: 'Shipping',
  },
  '/privacy': {
    path: '/privacy',
    title: 'Privacy Policy | Laminin Peptide Lab',
    description: 'How Laminin Peptide Lab collects, uses, and protects your personal information.',
    h1: 'Privacy policy',
  },
  '/disclaimer': {
    path: '/disclaimer',
    title: 'Research Use Disclaimer | Laminin Peptide Lab',
    description:
      'Research-use disclaimer: products supplied by Laminin Peptide Lab are strictly for laboratory research and not for human or veterinary use.',
    h1: 'Disclaimer',
  },
};

/** Compounds that get neutral metadata only (no "buy ... Australia" phrasing). */
const NEUTRAL_META_IDS = new Set([
  'retatrutide',
  'melanotan-1',
  'melanotan-2',
  'igf-1-lr3',
  'ipamorelin',
  'cjc-1295-no-dac',
  'cjc-1295-ipamorelin',
  'cerebrolysin',
]);

function stripSuffix(metaTitle: string): string {
  return metaTitle.replace(/\s*\|\s*Research Compound\s*\|\s*Laminin Peptide Lab\s*$/i, '').trim();
}

/** Product page title. Falls back to the existing copy title. */
export function productSeoTitle(peptideId: string, metaTitle: string | undefined, name: string): string {
  const base = metaTitle ? stripSuffix(metaTitle) : name;
  if (NEUTRAL_META_IDS.has(peptideId)) return base + ' | Research Compound | ' + SEO_SITE_NAME;
  return base + ' | Research Peptide Australia | ' + SEO_SITE_NAME;
}

/** Product page description. Falls back to the existing copy description. */
export function productSeoDescription(
  peptideId: string,
  metaDescription: string | undefined,
  name: string
): string {
  if (NEUTRAL_META_IDS.has(peptideId)) {
    return metaDescription ?? name + ' research compound supplied by Laminin Peptide Lab for laboratory use only.';
  }
  return (
    'Buy ' + name + ' research peptide in Australia from Laminin Peptide Lab. HPLC-verified purity, batch COA available, express tracked shipping Australia-wide. Laboratory research use only.'
  );
}
