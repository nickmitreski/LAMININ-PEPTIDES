/**
 * Build-time SEO prerender (runs after `vite build`).
 *
 * For every public route it writes dist/<route>/index.html: the same app shell
 * as dist/index.html, with route-specific <title>, description, canonical,
 * Open Graph/Twitter tags, JSON-LD, and a visually hidden block of real page
 * text inside #root. React's createRoot clears #root on first render, so what
 * people see and use is unchanged; crawlers that don't run JS get real content.
 *
 * Live prices and availability come from the store's product_mappings table
 * when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set at build time (as on
 * Vercel). Without them, products are described without an offer.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { config } from 'dotenv';
import { peptides } from '../src/data/peptides';
import { getProductCopy, getProductHeadline, getProductSlug } from '../src/data/productContent';
import { PRODUCT_VARIANTS } from '../src/data/productPricing';
import { CFG_CODE_TO_PEPTIDE_ID } from '../src/data/productMappings';
import { faqItems } from '../src/data/faq';
import {
  HOME_SEO,
  ROUTE_SEO,
  SEO_SITE_NAME,
  productSeoDescription,
  productSeoTitle,
  type RouteSeo,
} from '../src/seo/routeMeta';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
config({ path: resolve(root, '.env.local') });
config({ path: resolve(root, '.env') });

const ORIGIN = 'https://lamininpeplab.com.au';
const LOGO = ORIGIN + '/images/brand/logo-colour.png';
const TODAY = new Date().toISOString().split('T')[0];

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ld = (o: unknown) =>
  '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';

interface Live {
  price: number;
  active: boolean;
  stock: number;
}

async function fetchLive(): Promise<Record<string, Live> | null> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(
      url.replace(/\/$/, '') + '/rest/v1/product_mappings?select=cfg_code,price,is_active,stock_quantity',
      { headers: { apikey: key, Authorization: 'Bearer ' + key } }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    const out: Record<string, Live> = {};
    for (const row of rows) {
      const id = CFG_CODE_TO_PEPTIDE_ID[String(row.cfg_code)];
      if (!id) continue;
      out[id] = {
        price: Number(row.price),
        active: Boolean(row.is_active),
        stock: Number(row.stock_quantity ?? 0),
      };
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

const NAV: Array<[string, string]> = [
  ['/', 'Home'],
  ['/library', 'Compound library'],
  ['/coa', 'Certificates of analysis'],
  ['/research', 'Research library'],
  ['/reconstitution-calculator', 'Reconstitution calculator'],
  ['/faq', 'FAQ'],
  ['/shipping', 'Shipping'],
  ['/guarantee', 'Purity guarantee'],
  ['/contact', 'Contact'],
  ['/disclaimer', 'Disclaimer'],
  ['/privacy', 'Privacy policy'],
];

const navHtml =
  '<nav aria-label="Site"><ul>' +
  NAV.map(([p, l]) => '<li><a href="' + p + '">' + esc(l) + '</a></li>').join('') +
  '</ul></nav>';

const productLinks = () =>
  '<ul>' +
  peptides
    .map((p) => '<li><a href="/products/' + getProductSlug(p.id) + '">' + esc(p.name) + '</a></li>')
    .join('') +
  '</ul>';

const HIDDEN =
  'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';

const organization = {
  '@type': 'Organization',
  '@id': ORIGIN + '/#organization',
  name: SEO_SITE_NAME,
  url: ORIGIN,
  logo: LOGO,
  email: 'info@lamininpeplab.com.au',
  areaServed: { '@type': 'Country', name: 'Australia' },
};
const website = {
  '@type': 'WebSite',
  '@id': ORIGIN + '/#website',
  name: SEO_SITE_NAME,
  url: ORIGIN,
  inLanguage: 'en-AU',
  publisher: { '@id': ORIGIN + '/#organization' },
};

function breadcrumbs(trail: Array<[string, string]>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [['Home', '/'] as [string, string], ...trail].map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: ORIGIN + path,
    })),
  };
}

function faqText(): Array<{ q: string; a: string }> {
  // Rendering in Node triggers harmless useLayoutEffect warnings; keep build logs clean.
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].includes('useLayoutEffect')) return;
    originalError(...args);
  };
  try {
    return faqTextInner();
  } finally {
    console.error = originalError;
  }
}

function faqTextInner(): Array<{ q: string; a: string }> {
  return faqItems.map((item) => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, item.answer));
    const text = html
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
    return { q: item.question, a: text };
  });
}

interface Page {
  path: string;
  title: string;
  description: string;
  body: string;
  /** JSON-LD inside the hidden block (removed when the app mounts and renders its own). */
  bodyLd?: unknown[];
  /** JSON-LD in <head> (kept after the app mounts; the app does not render these types). */
  headLd?: unknown[];
  ogType?: string;
  image?: string;
}

function render(shell: string, page: Page): string {
  const url = ORIGIN + page.path;
  const image = page.image ?? LOGO;
  let html = shell;
  const swaps: Array<[RegExp, string]> = [
    [/<title>[\s\S]*?<\/title>/, '<title>' + esc(page.title) + '</title>'],
    [/<meta name="description"[^>]*>/, '<meta name="description" content="' + esc(page.description) + '" />'],
    [/<meta\s+property="og:type"[^>]*>/, '<meta property="og:type" content="' + (page.ogType ?? 'website') + '" />'],
    [/<meta\s+property="og:title"[^>]*>/, '<meta property="og:title" content="' + esc(page.title) + '" />'],
    [/<meta\s+property="og:description"[^>]*>/, '<meta property="og:description" content="' + esc(page.description) + '" />'],
    [/<meta\s+property="og:url"[^>]*>/, '<meta property="og:url" content="' + url + '" />'],
    [/<meta\s+property="og:image"[^>]*>/, '<meta property="og:image" content="' + esc(image) + '" />'],
    [/<meta\s+name="twitter:title"[^>]*>/, '<meta name="twitter:title" content="' + esc(page.title) + '" />'],
    [/<meta\s+name="twitter:description"[^>]*>/, '<meta name="twitter:description" content="' + esc(page.description) + '" />'],
    [/<meta\s+name="twitter:image"[^>]*>/, '<meta name="twitter:image" content="' + esc(image) + '" />'],
  ];
  for (const [re, rep] of swaps) {
    if (!re.test(html)) throw new Error('prerender: tag not found ' + re);
    html = html.replace(re, rep);
  }
  html = html.replace(/<link rel="canonical"[^>]*>\s*/g, '');
  const head =
    '<link rel="canonical" href="' + url + '" />' +
    (page.headLd ?? []).map(ld).join('');
  html = html.replace('</head>', head + '</head>');
  const block =
    '<div data-seo-prerender style="' + HIDDEN + '">' +
    page.body +
    navHtml +
    (page.bodyLd ?? []).map(ld).join('') +
    '</div>';
  if (!html.includes('<div id="root"></div>')) throw new Error('prerender: #root not found');
  html = html.replace('<div id="root"></div>', '<div id="root">' + block + '</div>');
  return html;
}

function write(path: string, html: string) {
  const target = path === '/' ? resolve(dist, 'index.html') : resolve(dist, '.' + path, 'index.html');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html, 'utf8');
}

async function main() {
  const shellPath = resolve(dist, 'index.html');
  if (!existsSync(shellPath)) throw new Error('Run vite build first');
  const shell = readFileSync(shellPath, 'utf8');
  if (shell.includes('data-seo-prerender')) throw new Error('dist/index.html is already prerendered');
  // Untouched app shell for client-only routes (cart, checkout, collections, 404).
  writeFileSync(resolve(dist, 'spa.html'), shell, 'utf8');
  const live = await fetchLive();
  console.log(live ? 'prerender: live catalogue prices loaded' : 'prerender: no live catalogue (offers omitted)');

  const pages: Page[] = [];
  const simple = (seo: RouteSeo, extra = '', more: Partial<Page> = {}): Page => ({
    path: seo.path,
    title: seo.title,
    description: seo.description,
    body: '<h1>' + esc(seo.h1) + '</h1><p>' + esc(seo.description) + '</p>' + extra,
    headLd: [breadcrumbs([[seo.h1, seo.path]])],
    bodyLd: [{ '@context': 'https://schema.org', '@graph': [organization, website] }],
    ...more,
  });

  pages.push({
    path: '/',
    title: HOME_SEO.title,
    description: HOME_SEO.description,
    body:
      '<h1>' + esc(HOME_SEO.h1) + '</h1><p>' + esc(HOME_SEO.description) + '</p><h2>Research compounds</h2>' + productLinks(),
    bodyLd: [{ '@context': 'https://schema.org', '@graph': [organization, website] }],
  });

  pages.push(simple(ROUTE_SEO['/library'], '<h2>Research compounds</h2>' + productLinks()));
  const faqs = faqText();
  pages.push(
    simple(
      ROUTE_SEO['/faq'],
      faqs.map((f) => '<h2>' + esc(f.q) + '</h2><p>' + esc(f.a) + '</p>').join(''),
      {
        headLd: [
          breadcrumbs([[ROUTE_SEO['/faq'].h1, '/faq']]),
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqs.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          },
        ],
      }
    )
  );
  for (const key of ['/research', '/coa', '/guarantee', '/reconstitution-calculator', '/contact', '/shipping', '/privacy', '/disclaimer']) {
    pages.push(simple(ROUTE_SEO[key], key === '/coa' ? '<h2>Compounds with certificates</h2>' + productLinks() : ''));
  }

  const productPaths: string[] = [];
  for (const p of peptides) {
    const info = live?.[p.id];
    if (info && !info.active) continue; // hidden on the store
    const slug = getProductSlug(p.id);
    const path = '/products/' + slug;
    const copy = getProductCopy(p.id);
    const title = productSeoTitle(p.id, copy?.metaTitle, p.name);
    const description = productSeoDescription(p.id, copy?.metaDescription, p.name);
    const variants = PRODUCT_VARIANTS[p.id];
    const image = ORIGIN + p.image;
    let offers: Record<string, unknown> | undefined;
    if (variants?.length) {
      const prices = variants.map((v) => v.price);
      offers = {
        '@type': 'AggregateOffer',
        priceCurrency: 'AUD',
        lowPrice: Math.min(...prices),
        highPrice: Math.max(...prices),
        offerCount: variants.length,
        availability: 'https://schema.org/InStock',
        url: ORIGIN + path,
      };
    } else if (info && Number.isFinite(info.price) && info.price > 0) {
      offers = {
        '@type': 'Offer',
        priceCurrency: 'AUD',
        price: info.price,
        availability: 'https://schema.org/InStock',
        url: ORIGIN + path,
        seller: { '@id': ORIGIN + '/#organization' },
      };
    }
    const product: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      description,
      image,
      sku: p.id,
      category: p.category,
      brand: { '@type': 'Brand', name: SEO_SITE_NAME },
      url: ORIGIN + path,
    };
    if (offers) product.offers = offers;
    const priceText = variants?.length
      ? variants.map((v) => v.label + ' $' + v.price.toFixed(2) + ' AUD').join(', ')
      : offers
        ? '$' + Number(offers.price).toFixed(2) + ' AUD'
        : '';
    const body =
      '<h1>' + esc(getProductHeadline(p.id, p.name)) + '</h1>' +
      '<p>' + esc(p.name) + ', purity ' + esc(p.purity) + (priceText ? '. Price: ' + esc(priceText) : '') + '. For laboratory research use only.</p>' +
      (copy?.paragraphs ?? []).map((t) => '<p>' + esc(t) + '</p>').join('') +
      '<p><a href="/coa">Certificates of analysis</a> · <a href="/shipping">Shipping</a> · <a href="/library">All research compounds</a></p>';
    pages.push({
      path,
      title,
      description,
      body,
      image,
      ogType: 'product',
      headLd: [breadcrumbs([['Compound library', '/library'], [p.name, path]])],
      bodyLd: [product],
    });
    productPaths.push(path);
  }

  for (const page of pages) write(page.path, render(shell, page));

  const sitemapPaths = ['/', '/library', ...productPaths, '/coa', '/research', '/reconstitution-calculator', '/faq', '/shipping', '/guarantee', '/contact', '/privacy', '/disclaimer'];
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    sitemapPaths.map((p) => '  <url><loc>' + ORIGIN + p + '</loc><lastmod>' + TODAY + '</lastmod></url>').join('\n') +
    '\n</urlset>\n';
  writeFileSync(resolve(dist, 'sitemap.xml'), sitemap, 'utf8');
  console.log('prerender: wrote ' + pages.length + ' routes and sitemap.xml (' + sitemapPaths.length + ' URLs)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
