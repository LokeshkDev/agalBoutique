import { notFound } from "next/navigation";
import Link from "next/link";
import ProductGallery from "@/components/ProductGallery";
import ProductActions from "@/components/ProductActions";
import Accordion from "@/components/Accordion";
import PinCodeCheck from "@/components/PinCodeCheck";
import ProductCard from "@/components/ProductCard";
import JsonLd from "@/components/JsonLd";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import { getProductBySlug, getProducts } from "@/lib/api";
import { products as fallbackProducts } from "@/lib/data/products";
import { formatPrice, discountPercent } from "@/lib/format";
import { Star, Tag } from "@phosphor-icons/react/dist/ssr";

async function fetchProduct(slug) {
  const res = await getProductBySlug(slug);
  if (res?.success && res.product) {
    return res.product;
  }
  return fallbackProducts.find((p) => p.slug === slug) || null;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await fetchProduct(slug);

  if (!product) {
    return {
      title: "Product Not Found | Agal Boutique",
    };
  }

  const title = `${product.name} | Agal Boutique`;
  const description = `${product.description?.slice(0, 145) || ""} ₹${product.price}. Free delivery above ₹999.`;
  const imageUrl = product.images?.[0]?.url || "/logo.png";

  return {
    title,
    description,
    alternates: {
      canonical: `/product/${product.slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `https://www.agalboutique.com/product/${product.slug}`,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 1600,
          alt: product.name,
        },
      ],
    },
  };
}

export default async function ProductPage({ params }) {
  const { slug } = await params;
  const product = await fetchProduct(slug);

  if (!product) {
    notFound();
  }

  const allProdsRes = await getProducts({ category: product.category, limit: 8 });
  let similarProducts = (allProdsRes?.products || [])
    .filter((p) => p.id !== product.id && p.slug !== product.slug)
    .slice(0, 4);

  if (similarProducts.length < 4) {
    const generalRes = await getProducts({ limit: 8 });
    const additional = (generalRes?.products || fallbackProducts)
      .filter((p) => p.id !== product.id && p.slug !== product.slug && !similarProducts.some((s) => s.id === p.id))
      .slice(0, 4 - similarProducts.length);
    similarProducts = [...similarProducts, ...additional];
  }

  const discount = discountPercent(product.price, product.mrp);

  const ratingAvg = product.rating?.avg || product.ratingAvg || 4.7;
  const ratingCount = product.rating?.count || product.ratingCount || 42;

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: String(product.id || product.slug),
    brand: { "@type": "Brand", name: "Agal Boutique" },
    image: product.images?.map((i) => (typeof i === "string" ? i : i.url)),
    material: product.fabric,
    category: product.category,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: product.price,
      availability: "https://schema.org/InStock",
      url: `https://www.agalboutique.com/product/${product.slug}`,
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: "Agal Boutique",
      },
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: String(ratingAvg),
      reviewCount: String(ratingCount),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://www.agalboutique.com",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: product.category || "Collections",
        item: `https://www.agalboutique.com/shop?category=${encodeURIComponent(product.category?.toLowerCase().replace(/\s+/g, "-") || "")}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `https://www.agalboutique.com/product/${product.slug}`,
      },
    ],
  };

  const firstProductImage =
    typeof product.images?.[0] === "string"
      ? product.images[0]
      : product.images?.[0]?.url;

  return (
    <>
      {/* Explicit LCP Image Preload for Instant PDP Image Delivery */}
      {firstProductImage && (
        <link
          rel="preload"
          as="image"
          href={firstProductImage}
          fetchPriority="high"
        />
      )}

      <JsonLd data={productLd} />
      <JsonLd data={breadcrumbLd} />

      <div className="max-w-[var(--container)] mx-auto px-4 lg:px-8 py-4 lg:py-8 pb-8 animate-section-reveal">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumbs" className="text-xs text-gray-500 mb-4 font-medium">
          <ol className="flex items-center gap-1.5 flex-wrap">
            <li>
              <Link href="/" className="hover:text-plum transition-colors">
                Home
              </Link>
            </li>
            <li>/</li>
            <li>
              <Link
                href={`/shop?category=${product.category?.toLowerCase().replace(/\s+/g, "-")}`}
                className="hover:text-plum transition-colors"
              >
                {product.category}
              </Link>
            </li>
            <li>/</li>
            <li className="text-gray-900 font-bold truncate max-w-[200px]">
              {product.name}
            </li>
          </ol>
        </nav>

        {/* PDP Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Gallery Column */}
          <div className="lg:col-span-7">
            <ProductGallery images={product.images} name={product.name} productId={product.id} />
          </div>

          {/* Details Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            {/* Title & Category */}
            <div>
              <span className="text-[11px] uppercase tracking-wider font-extrabold text-plum">
                {product.category} {product.fabric ? `· ${product.fabric}` : ""}
              </span>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 leading-snug mt-0.5">
                {product.name}
              </h1>
            </div>

            {/* Price Box */}
            <div className="p-3.5 rounded-[5px] bg-[#fcfafc] border border-[#f3e3ee] space-y-2">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-gray-900 font-sans">
                  {formatPrice(product.price)}
                </span>
                {product.mrp && product.mrp > product.price && (
                  <>
                    <span className="text-sm sm:text-base text-gray-400 line-through">
                      {formatPrice(product.mrp)}
                    </span>
                    <span className="text-sm sm:text-base font-extrabold text-[#038a41]">
                      {discount}% OFF
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-gray-500 font-medium">Inclusive of all taxes</p>
            </div>

            {/* Product Summary */}
            <p className="text-xs sm:text-sm text-gray-700 leading-relaxed font-sans">
              {product.description}
            </p>

            {/* Size Selector & Action Buttons */}
            <ProductActions product={product} />

            {/* PIN Code Delivery Checker */}
            <PinCodeCheck />

            {/* Accordion Tabs */}
            <div className="pt-2 border-t border-gray-200 space-y-1">
              <Accordion title="Product Specifications & Fabric Details" defaultOpen={true}>
                <ul className="list-disc list-inside space-y-1.5 text-xs text-gray-700">
                  {product.fabric && <li><strong>Fabric:</strong> {product.fabric}</li>}
                  {product.care && <li><strong>Care Instructions:</strong> {product.care}</li>}
                  {product.occasion && <li><strong>Occasion:</strong> {Array.isArray(product.occasion) ? product.occasion.join(", ") : product.occasion}</li>}
                </ul>
              </Accordion>

              <Accordion title="Delivery, Shipping & COD Information">
                <p className="text-xs text-gray-700 leading-relaxed">
                  We dispatch within 24–48 hours. Metro cities receive delivery in 2–4 days; all other PIN codes across India in 4–7 days. Cash on Delivery and all UPI apps supported.
                </p>
              </Accordion>

              <Accordion title="7-Day Hassle-Free Returns & Exchanges">
                <p className="text-xs text-gray-700 leading-relaxed">
                  Easy returns and size exchanges within 7 days of delivery with free reverse pickup across India.
                </p>
              </Accordion>
            </div>
          </div>
        </div>

        {/* Similar Items Section */}
        {similarProducts.length > 0 && (
          <section className="mt-14 pt-10 border-t border-gray-200">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-5">
              Similar Styles You May Like
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {similarProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      <Footer />
      <WhatsAppButton message={`Hello Agal Boutique! I am interested in ordering: ${product.name} (₹${product.price}).`} />
    </>
  );
}
