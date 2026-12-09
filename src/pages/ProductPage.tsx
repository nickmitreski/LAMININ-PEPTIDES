import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Section from '../components/layout/Section';
import Container from '../components/layout/Container';
import ProductHeroVisual from '../components/products/ProductHeroVisual';
import ProductQuantityStepper from '../components/products/ProductQuantityStepper';
import ProductPageAccordion, {
  ProductOverviewBody,
} from '../components/products/ProductPageAccordion';
import ProductStickyAddToCart from '../components/products/ProductStickyAddToCart';
import SuggestedPeptides from '../components/products/SuggestedPeptides';
import Button from '../components/ui/Button';
import { Heading, Label, Text } from '../components/ui/Typography';
import { isLiquidAncillaryPeptide } from '../data/peptides';
import {
  getPeptideIdFromSlug,
  getProductCopy,
  getProductHeadline,
} from '../data/productContent';
import {
  coaDownloadButtonLabel,
  getCoaDownload,
} from '../data/coaPdfs';
import {
  getDisplayPriceForPeptide,
  getDisplayPriceForVariant,
  getNumericPriceForVariantOrPeptide,
  getVariants,
} from '../data/productPricing';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { ProductStructuredData } from '../components/seo/StructuredData';
import { formatPrice } from '../lib/formatCurrency';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { productSeoDescription, productSeoTitle } from '../seo/routeMeta';
import { useShopImages } from '../context/ShopImagesContext';
import { CFG_CODE_TO_PEPTIDE_ID } from '../data/productMappings';

export default function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addItem, isInCart } = useCart();
  const { showToast } = useToast();
  const { resolveDisplayImage, resolveSaleInfo, isProductActive, allProducts, getDbPrice, getLiveCatalogEntry } = useShopImages();
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>();
  const [accordionOpenId, setAccordionOpenId] = useState<string | null>(null);
  const inPageCtaRef = useRef<HTMLDivElement | null>(null);

  // Look up peptide by slug: first try static content slugs, then try as a peptide ID
  // (DB-only products use their cfg code lowercase as the ID, e.g. "cfg-036")
  const peptideId = slug
    ? (getPeptideIdFromSlug(slug) ?? allProducts.find((p) => p.id === slug)?.id)
    : undefined;
  const peptide = peptideId
    ? allProducts.find((p) => p.id === peptideId)
    : undefined;
  const copy = peptideId ? getProductCopy(peptideId) : undefined;

  const live = useMemo(
    () => (peptideId ? getLiveCatalogEntry(peptideId) : null),
    [peptideId, getLiveCatalogEntry]
  );

  const overviewParagraphs = useMemo(() => {
    const fromDb = live?.overviewText?.trim();
    if (fromDb) {
      return fromDb.split(/\n+/).map((p) => p.trim()).filter(Boolean);
    }
    return copy?.paragraphs ?? [];
  }, [live?.overviewText, copy?.paragraphs]);

  const bundleLines = useMemo(() => {
    if (live?.productType !== 'bundle' || !live.bundleItems?.length) return [];
    return live.bundleItems.map((item) => {
      const pid = CFG_CODE_TO_PEPTIDE_ID[item.cfg_code] ?? item.cfg_code.toLowerCase();
      const name = allProducts.find((p) => p.id === pid)?.name ?? item.cfg_code;
      return { label: `${item.qty}× ${name}` };
    });
  }, [live?.productType, live?.bundleItems, allProducts]);

  useEffect(() => {
    if (!peptideId) {
      setSelectedVariantId(undefined);
      return;
    }
    const v = getVariants(peptideId);
    setSelectedVariantId(v?.[0]?.id);
  }, [peptideId]);

  useDocumentTitle(
    peptide
      ? productSeoTitle(peptide.id, copy?.metaTitle, peptide.name)
      : copy?.metaTitle ?? 'Research Compound',
    peptide
      ? productSeoDescription(peptide.id, copy?.metaDescription, peptide.name)
      : copy?.metaDescription
  );

  const productActive = peptide ? isProductActive(peptide.id) : true;

  if (!slug || !peptide || !productActive) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 py-24">
        <Heading level={4} className="mb-4">
          {!productActive ? 'Product unavailable' : 'Product not found'}
        </Heading>
        <Text variant="small" muted className="mb-6 text-center max-w-md">
          {!productActive
            ? 'This product is currently unavailable. Please browse our catalogue for alternatives.'
            : 'This compound page does not exist or the link may be incorrect.'}
        </Text>
        <Link to="/library">
          <Button variant="primary" size="md">
            Browse library
          </Button>
        </Link>
      </div>
    );
  }

  const saleInfo = resolveSaleInfo(peptide.id);
  const variants = getVariants(peptide.id);
  const effectiveVariantId = variants?.length
    ? (selectedVariantId ?? variants[0].id)
    : undefined;
  const selectedVariant = variants?.find((v) => v.id === effectiveVariantId);

  const staticPriceLine = variants?.length && effectiveVariantId
    ? getDisplayPriceForVariant(peptide.id, effectiveVariantId)
    : getDisplayPriceForPeptide(peptide.id);
  // The current DB catalog owns base-SKU prices. Multi-strength products have
  // a separate server-side variant price table, mirrored by PRODUCT_VARIANTS.
  const dbPrice = getDbPrice(peptide.id);
  const priceLine = variants?.length
    ? staticPriceLine ?? null
    : dbPrice != null
      ? formatPrice(dbPrice)
      : staticPriceLine ?? null;

  const coaDownload = getCoaDownload(
    peptide.id,
    variants?.length ? effectiveVariantId : undefined
  );
  const headline = getProductHeadline(peptide.id, peptide.name);
  const liquidAncillary = isLiquidAncillaryPeptide(peptide.id);
  const price = variants?.length
    ? getNumericPriceForVariantOrPeptide(peptide.id, effectiveVariantId)
    : dbPrice ?? getNumericPriceForVariantOrPeptide(peptide.id);
  const displayImage = resolveDisplayImage(
    peptide.id,
    variants?.length ? effectiveVariantId : undefined,
    peptide.image
  );
  const heroAltName = selectedVariant
    ? `${peptide.name} ${selectedVariant.label}`
    : peptide.name;
  const productPath = `/products/${slug}`;

  const goBack = () => {
    navigate(-1);
  };

  const handleAddToCart = () => {
    if (!peptide) return;
    const price = getNumericPriceForVariantOrPeptide(
      peptide.id,
      variants?.length ? effectiveVariantId : undefined
    ) ?? dbPrice;
    if (price === null) return;

    const cartName = selectedVariant
      ? `${peptide.name} (${selectedVariant.label})`
      : peptide.name;

    addItem(
      {
        peptideId: peptide.id,
        variantId: selectedVariant ? effectiveVariantId : undefined,
        name: cartName,
        price,
        image: displayImage,
        purity: peptide.purity,
      },
      quantity
    );

    // Show success notification
    showToast(`${cartName} added to cart`, 'success', 3000);

    // Reset quantity
    setQuantity(1);
  };

  return (
    <div className="min-h-screen bg-platinum pb-32 md:pb-20">
      <ProductStructuredData
        name={headline}
        description={overviewParagraphs[0] || copy?.paragraphs?.[0] || ''}
        image={displayImage}
        price={price !== null ? price : undefined}
        purity={peptide.purity}
        category={peptide.category}
        sku={peptide.id}
        url={productPath}
      />
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+5.25rem)] z-40 border-b border-carbon-900/10 bg-white/95 backdrop-blur-sm md:top-24">
        <Container>
          <div className="flex min-h-12 items-center py-1 md:h-16 md:py-0">
            <button
              type="button"
              onClick={goBack}
              className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-sm px-3 py-2 text-sm font-bold uppercase tracking-[0.2em] text-carbon-900 transition-colors hover:bg-grey touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
              Back
            </button>
          </div>
        </Container>
      </div>

      <main id="main-product">
        <Section background="white" spacing="lg" className="!pt-6 md:!pt-10">
          <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-10 lg:grid-cols-2 lg:items-start lg:gap-x-14 lg:gap-y-0 xl:gap-x-20">
            <ProductHeroVisual
              imageSrc={displayImage}
              productName={heroAltName}
            />

            <div className="flex min-w-0 w-full max-w-xl flex-col lg:justify-self-start">
              <Label tone="muted" className="mb-3 block tracking-[0.2em]">
                {peptide.category}
              </Label>
              <Heading level={1} className="!font-bold !leading-[1.15] !tracking-[0.06em] sm:!text-3xl md:!text-4xl md:!tracking-[0.07em]">
                {headline}
              </Heading>

              {variants && variants.length > 0 && (
                <div className="mt-4 max-w-xs">
                  <Label
                    tone="muted"
                    className="mb-2 block text-[0.65rem] tracking-[0.18em] sm:text-xs"
                  >
                    STRENGTH
                  </Label>
                  <select
                    id="product-variant"
                    className="min-h-11 w-full rounded-sm border border-carbon-900/20 bg-white px-3 py-2.5 text-base font-medium text-carbon-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900 focus-visible:ring-offset-2 md:min-h-0 md:text-sm"
                    value={effectiveVariantId}
                    onChange={(e) => setSelectedVariantId(e.target.value)}
                    aria-label="Select product strength"
                  >
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {formatPrice(v.price)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-3 sm:mt-6">
                {priceLine ? (
                  saleInfo ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-lg text-carbon-400 line-through">
                        ${saleInfo.compareAtPrice.toFixed(2)}
                      </span>
                      <Text
                        as="span"
                        variant="lead"
                        weight="medium"
                        className="text-2xl font-bold text-carbon-900"
                      >
                        {priceLine}
                      </Text>
                      <span className="rounded border border-carbon-900/15 bg-platinum px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-carbon-900">
                        {saleInfo.saleLabel?.trim() &&
                        !/^sale$/i.test(saleInfo.saleLabel.trim())
                          ? saleInfo.saleLabel
                          : 'Reduced'}
                      </span>
                    </div>
                  ) : (
                    <Text
                      as="span"
                      variant="lead"
                      weight="medium"
                      className="text-carbon-900"
                    >
                      {priceLine}
                    </Text>
                  )
                ) : (
                  <Text variant="small" muted>
                    Contact for current pricing
                  </Text>
                )}

                {overviewParagraphs[0] ? (
                  <Text variant="small" className="max-w-prose leading-relaxed text-carbon-900/80">
                    {overviewParagraphs[0]}
                  </Text>
                ) : null}
              </div>

              <div className="mt-8 flex flex-col gap-5" ref={inPageCtaRef}>
                <ProductQuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                />

                <Button
                  variant="primary"
                  size="lg"
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full py-3.5 uppercase tracking-button md:py-4"
                >
                  {isInCart(
                    peptide.id,
                    variants?.length ? effectiveVariantId : undefined
                  )
                    ? 'Add more to cart'
                    : 'Add to cart'}
                </Button>

                <Text variant="small" className="leading-relaxed text-carbon-900">
                  Each batch is analytically verified for purity and identity.
                  Certificates of Analysis available.
                </Text>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-12 w-full max-w-6xl border-t border-carbon-900/10 pt-8 md:mt-16 md:pt-10">
            {bundleLines.length > 0 && (
              <div className="mb-6 rounded-xl border border-carbon-900/10 bg-white p-4 shadow-sm ring-1 ring-carbon-900/[0.03] md:p-5">
                <Text
                  variant="caption"
                  className="mb-3 block uppercase tracking-[0.16em] text-carbon-900/70"
                >
                  This bundle includes
                </Text>
                <ul className="list-disc space-y-1.5 pl-5">
                  {bundleLines.map((b) => (
                    <li key={b.label}>
                      <Text variant="body" className="text-carbon-900">
                        {b.label}
                      </Text>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ProductPageAccordion
              openId={accordionOpenId}
              onOpenIdChange={setAccordionOpenId}
              sections={[
                {
                  id: 'overview',
                  title: 'OVERVIEW',
                  content:
                    overviewParagraphs.length > 0 ? (
                      <ProductOverviewBody paragraphs={overviewParagraphs} />
                    ) : (
                      <Text variant="body" className="text-carbon-900">
                        Product description coming soon.
                      </Text>
                    ),
                },
                {
                  id: 'specifications',
                  title: 'SPECIFICATIONS',
                  content: (
                    <div className="space-y-3">
                      {live?.specificationsText?.trim() ? (
                        <Text
                          as="div"
                          variant="body"
                          className="text-carbon-900 whitespace-pre-wrap leading-relaxed"
                        >
                          {live.specificationsText.trim()}
                        </Text>
                      ) : null}
                      <Text variant="body" className="text-carbon-900">
                        <strong className="text-carbon-900">Compound:</strong>{' '}
                        {peptide.name}
                      </Text>
                      {selectedVariant && (
                        <Text variant="body" className="text-carbon-900">
                          <strong className="text-carbon-900">Strength:</strong>{' '}
                          {selectedVariant.label}
                        </Text>
                      )}
                      <Text variant="body" className="text-carbon-900">
                        <strong className="text-carbon-900">Appearance:</strong>{' '}
                        {liquidAncillary
                          ? 'Liquid'
                          : 'Lyophilised powder (research grade), unless otherwise stated for ancillary products.'}
                      </Text>
                      <Text variant="body" className="text-carbon-900">
                        <strong className="text-carbon-900">Purity (stated):</strong>{' '}
                        {liquidAncillary ? 'N/A' : peptide.purity}
                      </Text>
                      <Text variant="body" muted className="text-sm italic">
                        Extended specification tables and lot-specific data may
                        be added here as they become available.
                      </Text>
                    </div>
                  ),
                },
                {
                  id: 'analytical',
                  title: 'ANALYTICAL VERIFICATION',
                  content: (
                    <div className="space-y-4">
                      <Text variant="body" className="text-carbon-900">
                        {live?.analyticalText?.trim() ||
                          'We provide batch-oriented Certificates of Analysis where available to support identity and purity claims.'}
                      </Text>
                      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                        <Link to="/coa">
                          <Button variant="outline" size="md">
                            View all COAs
                          </Button>
                        </Link>
                        {live?.coaLinkUrl ? (
                          <Button
                            variant="accent"
                            size="md"
                            href={live.coaLinkUrl}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            Product COA (link)
                          </Button>
                        ) : null}
                        {coaDownload && (
                          <Button
                            variant="accent"
                            size="md"
                            href={coaDownload.url}
                            download={coaDownload.filename}
                          >
                            {coaDownloadButtonLabel(coaDownload.kind)}
                          </Button>
                        )}
                      </div>
                      {!coaDownload && !live?.coaLinkUrl && (
                        <Text variant="small" muted>
                          A downloadable certificate for this line is not yet linked;
                          check the COA directory or contact us for the batch you
                          hold.
                        </Text>
                      )}
                    </div>
                  ),
                },
                {
                  id: 'storage',
                  title: 'STORAGE & HANDLING',
                  content: (
                    <div className="space-y-3">
                      {liquidAncillary ? (
                        <Text variant="body" className="text-carbon-900">
                          Store sealed liquid ancillaries in line with the label
                          and standard laboratory practice: cool, dry, and
                          protected from light unless otherwise directed.
                        </Text>
                      ) : (
                        <>
                          <Text variant="body" className="text-carbon-900">
                            Store in line with standard laboratory practice: cool,
                            dry, and protected from light where applicable. Many
                            lyophilised peptides are held refrigerated prior to
                            reconstitution.
                          </Text>
                          <Text variant="body" className="text-carbon-900">
                            After reconstitution, follow your institution’s SOPs
                            and relevant literature for stability and handling.
                          </Text>
                        </>
                      )}
                    </div>
                  ),
                },
                {
                  id: 'research-notice',
                  title: 'RESEARCH USE NOTICE',
                  content: (
                    <Text variant="body" className="text-carbon-900 leading-relaxed">
                      All materials are supplied strictly for{' '}
                      <strong className="font-medium text-carbon-900">
                        laboratory research use only
                      </strong>
                      . They are not intended for human consumption, medical
                      use, or therapeutic application. Purchasers acknowledge use
                      exclusively within a qualified research environment.
                    </Text>
                  ),
                },
              ]}
            />

            <div className="mt-10 border-t border-carbon-900/10 pt-8 md:mt-12 md:pt-10">
              <Text variant="caption" className="mb-2 block uppercase tracking-[0.16em] text-carbon-900/70">
                Suggested compounds
              </Text>
              <SuggestedPeptides currentPeptide={peptide} />
            </div>
          </div>
        </Section>
      </main>

      <ProductStickyAddToCart
        watchRef={inPageCtaRef}
        priceLabel={priceLine}
        secondaryLabel={selectedVariant ? selectedVariant.label : peptide.category}
        onAddToCart={handleAddToCart}
        ctaLabel={
          isInCart(
            peptide.id,
            variants?.length ? effectiveVariantId : undefined
          )
            ? 'Add more'
            : 'Add to cart'
        }
        disabled={price === null}
      />
    </div>
  );
}
