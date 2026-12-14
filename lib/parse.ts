export type Draft = {
  title?: string;
  imageUrl?: string;
  priceAmount?: number;
  priceCurrency?: string;
};

/** Ad-click params make some shops (H&M) refuse a proxy fetch; product params stay. */
const TRACKING_PARAM = /^(utm_|gclid$|gbraid$|gad_source$|gad_campaignid$|dclid$|fbclid$|msclkid$|igshid$|mc_cid$|mc_eid$)/i;

function cleanLink(link: string): string {
  try {
    const url = new URL(link);
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return link;
  }
}

/** Pulls the first URL out of pasted text, and accepts a bare domain. */
export function normalizeLink(raw: string): string | undefined {
  const text = raw.trim();
  if (!text) return undefined;

  const inline = /https?:\/\/[^\s"'<>]+/i.exec(text);
  if (inline) return cleanLink(inline[0].replace(/[.,;:)\]]+$/, ""));

  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) {
    return cleanLink(`https://${text}`.replace(/[.,;:)\]]+$/, ""));
  }
  return undefined;
}

/** Last-resort title so a failed parse still gives you something editable. */
export function titleFromUrl(link: string): string | undefined {
  try {
    const segments = new URL(link).pathname.split("/").filter(Boolean);
    let candidate: string | undefined;
    // Walk backwards so opaque trailing codes (ASINs, ids, "/p/850bex") don't
    // win over the real product slug one or two segments earlier.
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const raw = segments[i].replace(/\.(html?|aspx?|php)$/i, "");
      if (!raw || raw.length < 3) continue;
      const words = raw
        .replace(/\d{4,}/g, " ")
        .replace(/[-_+]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!words) continue;
      // Skip opaque codes like an Amazon ASIN: no spaces and digits in it.
      if (!words.includes(" ") && /\d/.test(words) && words.length >= 6) continue;
      candidate = words;
      break;
    }
    if (!candidate) return undefined;
    return candidate.slice(0, 80).replace(/\b\w/g, (char) => char.toUpperCase());
  } catch {
    return undefined;
  }
}

const decodeEntities = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

function attrMap(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-\w:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tag))) {
    attrs[match[1].toLowerCase()] = match[3] ?? match[4] ?? match[5] ?? "";
  }
  return attrs;
}

function metaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = attrMap(tag);
    const key = (attrs.property ?? attrs.name)?.toLowerCase();
    if (key && attrs.content) tags.set(key, decodeEntities(attrs.content));
  }
  return tags;
}

function hostname(pageUrl: string): string | undefined {
  try {
    return new URL(pageUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return undefined;
  }
}

// Shops that append their name to <title> without it matching the hostname.
const OTHER_SHOPS = ["amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho", "etsy", "ebay"];

/** Drops the shop wrapper around <title>: "Amazon.in: Buy X Online at Low Prices…", "X | Shop". */
function cleanTitle(title: string, pageUrl: string): string {
  let unwrapped = title
    .trim()
    // Flipkart/Myntra lead-in: "Buy <product> …"
    .replace(/^buy\s+/i, "")
    // Marketing tails: everything from the first "online" onward ("…Online at Best
    // Prices in India - Flipkart.com", "…Online at Low Prices in India | …").
    .replace(/\bonline\b[\s\S]*$/i, "")
    // Amazon.in: Buy <product> Online at Low Prices in India | <brand> Reviews & Ratings
    .replace(/^amazon\.[a-z.]+\s*:\s*buy\s+/i, "")
    .trim();

  const host = hostname(pageUrl);
  const shops = [host, host?.split(".")[0], ...OTHER_SHOPS]
    .filter((name): name is string => Boolean(name))
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const suffix = new RegExp(
    `\\s+[|:–—-]\\s+(?:${shops.join("|")})(?:\\.[a-z]{2,3})?(?=\\s*[|:–—-]\\s|\\s*$).*$`,
    "i",
  );
  unwrapped = unwrapped.replace(suffix, "").trim();

  // Unknown shops: peel a TLD-shaped tail ("X : Webstore.co.in") once.
  unwrapped = unwrapped.replace(/\s+[|:–—-]\s+[^\s|:–—.]*\.?[^\s|:–—]*\.(?:com|in|net|org|co)[^\s|:–—]*$/i, "").trim();

  return unwrapped || title.trim();
}

const priceCurrency = (text: string): string | undefined => {
  if (/₹|\brs\.?\b|\binr\b/i.test(text)) return "INR";
  if (/\$|\busd\b/i.test(text)) return "USD";
  if (/€|\beur\b/i.test(text)) return "EUR";
  if (/£|\bgbp\b/i.test(text)) return "GBP";
  return undefined;
};

/** Amazon ships no og:image; the gallery lives in these attributes or mobile tags instead. */
function embeddedImage(html: string, pageUrl: string): string | undefined {
  const dynamic = /data-a-dynamic-image="([^"]+)"/.exec(html)?.[1];
  if (dynamic) {
    try {
      const urls = JSON.parse(decodeEntities(dynamic)) as Record<string, unknown>;
      const first = Object.keys(urls)[0];
      if (first) return absolute(first, pageUrl);
    } catch {
      // Not JSON: fall through to the landing image.
    }
  }
  const tag =
    /<img\b[^>]*\bid="landingImage"[^>]*>/i.exec(html)?.[0] ??
    /<img\b[^>]*\bid="main-image"[^>]*>/i.exec(html)?.[0];
  if (tag) {
    const attrs = attrMap(tag);
    return absolute(attrs["data-a-hires"] ?? attrs.src, pageUrl);
  }
  const mobileJson = /"landingImageUrl"\s*:\s*"([^"]+)"/.exec(html)?.[1];
  return mobileJson ? absolute(mobileJson, pageUrl) : undefined;
}

function scanOffscreen(html: string): { amount: number; currency?: string } | undefined {
  const re = /<span\b[^>]*\bclass="[^"]*\ba-offscreen\b[^"]*"[^>]*>([^<]*)<\/span>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const text = decodeEntities(match[1]).trim();
    if (!/\d/.test(text) || !priceCurrency(text)) continue;
    const amount = toNumber(text);
    if (amount !== undefined) return { amount, currency: priceCurrency(text) };
  }
  return undefined;
}

function priceParts(html: string): { amount: number; currency?: string } | undefined {
  const symbol = /<span\b[^>]*\bclass="[^"]*\ba-price-symbol\b[^"]*"[^>]*>([^<]+)<\/span>/i.exec(html)?.[1];
  const whole = /<span\b[^>]*\bclass="[^"]*\ba-price-whole\b[^"]*"[^>]*>([\d.,]+)/i.exec(html)?.[1];
  if (!symbol || !whole) return undefined;
  const fraction = /<span\b[^>]*\bclass="[^"]*\ba-price-fraction\b[^"]*"[^>]*>(\d+)<\/span>/i.exec(html)?.[1];
  const currency = priceCurrency(decodeEntities(symbol));
  const amount = fraction
    ? toNumber(`${whole.replace(/[.,]/g, "")}.${fraction}`)
    : toNumber(whole);
  return amount !== undefined && currency ? { amount, currency } : undefined;
}

/** Amazon's price lives in priceToPay/corePriceDisplay (offscreen or symbol+whole spans),
 * not JSON-LD or meta tags. Spans elsewhere are often a struck-through list price. */
function offscreenPrice(html: string): { amount: number; currency?: string } | undefined {
  const fromPay = (scope: string) => {
    const pay = /\bclass="[^"]*\bpriceToPay\b[^"]*"[^>]*>([\s\S]{0,800})/i.exec(scope)?.[1];
    // The rendered symbol+whole is the priceToPay itself; an offscreen in the same
    // block is often a struck-through list price, so read the render first.
    return pay ? (priceParts(pay) ?? scanOffscreen(pay)) : undefined;
  };
  const coreBlock = /\bid="corePriceDisplay[^"]*"[^>]*>([\s\S]{0,8000})/i.exec(html)?.[1];
  if (coreBlock) {
    const hit = fromPay(coreBlock) ?? scanOffscreen(coreBlock) ?? priceParts(coreBlock);
    if (hit) return hit;
  }
  return fromPay(html) ?? scanOffscreen(html);
}

/** Many shops skip OG and JSON-LD and just ship schema.org microdata. */
function itempropPrice(html: string): { amount: number; currency?: string } | undefined {
  const tags = html.match(/<[a-z0-9]+[^>]*\bitemprop=["']price["'][^>]*>/gi) ?? [];
  for (const tag of tags) {
    const attrs = attrMap(tag);
    let text: string | undefined = attrs.content;
    if (!text && !/^<(meta|link)\b/i.test(tag)) {
      const rest = html.slice(html.indexOf(tag) + tag.length);
      text = /^[^<]*?([\d.,]+)\s*(?:<\/[^>]+>|$)/i.exec(rest.slice(0, 80))?.[0] ?? undefined;
    }
    if (!text) continue;
    const decoded = decodeEntities(text).trim();
    if (!/\d/.test(decoded)) continue;
    const amount = toNumber(decoded);
    if (amount !== undefined) return { amount, currency: priceCurrency(decoded) };
  }
  return undefined;
}

/** Some full-SPA pages (Savana/Meesho-style) expose price only in the rendered body. */
function visiblePrice(html: string): { amount: number; currency?: string } | undefined {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  // Shops that lead with an EMI ("₹1,083.25/mo or ₹13,999") want the full price,
  // not the instalment. Force the whole amount and skip instalment suffixes.
  const re = /₹\s?([\d,]+(?:\.\d+)?)(?![\d.,]|\s*\/\s*(?:mo|month|week|wk|day|hr|hour)\b)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const amount = toNumber(match[1]);
    if (amount !== undefined) return { amount, currency: "INR" };
  }
  return undefined;
}

function jsonLd(html: string): unknown[] {
  const nodes: unknown[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    try {
      nodes.push(JSON.parse(match[1].trim()));
    } catch {
      // Broken JSON-LD is common; the OG tags are the fallback.
    }
  }
  return nodes;
}

function collectProducts(node: unknown, out: Record<string, unknown>[], depth = 0): void {
  if (depth > 6 || node === null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) collectProducts(child, out, depth + 1);
    return;
  }
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === "string" && t.toLowerCase() === "product")) out.push(obj);
  for (const value of Object.values(obj)) collectProducts(value, out, depth + 1);
}

type Pricing = { amount: number; currency?: string };

/** Sale price intent: an explicit offer.price wins; otherwise the floor of the spec/list. */
function offerPricing(value: unknown): Pricing | undefined {
  if (Array.isArray(value)) {
    // A list of offers/variants: sale-price intent is the cheapest currently offered.
    let best: Pricing | undefined;
    for (const entry of value) {
      const found = offerPricing(entry);
      if (found && (best === undefined || found.amount < best.amount)) best = found;
    }
    return best;
  }
  if (!value || typeof value !== "object") return undefined;
  const offer = value as Record<string, unknown>;
  const amount = toNumber(offer.price);
  if (amount !== undefined) {
    return { amount, currency: typeof offer.priceCurrency === "string" ? offer.priceCurrency : undefined };
  }
  const spec = offer.priceSpecification;
  if (spec) {
    const list = Array.isArray(spec) ? spec : [spec];
    const prices = list
      .map((entry) => toNumber((entry as Record<string, unknown> | null)?.price))
      .filter((p): p is number => p !== undefined);
    if (prices.length) {
      const specCurrency = (list[0] as Record<string, unknown> | undefined)?.priceCurrency;
      return {
        amount: Math.min(...prices),
        currency: typeof specCurrency === "string" ? specCurrency : undefined,
      };
    }
  }
  if (offer.offers) return offerPricing(offer.offers);
  const low = toNumber(offer.lowPrice);
  if (low !== undefined) {
    return { amount: low, currency: typeof offer.priceCurrency === "string" ? offer.priceCurrency : undefined };
  }
  return undefined;
}

export function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/[^\d.,]/g, "");
  if (!cleaned) return undefined;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const commaIsDecimal =
    lastComma > lastDot &&
    (lastDot !== -1 || (cleaned.indexOf(",") === lastComma && !/,\d{3}$/.test(cleaned)));
  const amount = commaIsDecimal
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned.replace(/,/g, "");
  const parsed = Number(amount);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function firstImage(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(firstImage).find(Boolean);
  if (value && typeof value === "object") return firstImage((value as { url?: unknown }).url);
  return undefined;
}

function absolute(value: string | undefined, pageUrl: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim(), pageUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Shops whose thumbnails come with a resolution you can rewrite away without another request. */
function upscaleImage(url: string | undefined): string | undefined {
  if (!url) return undefined;
  // Amazon: .../I/xyz._SY355_.jpg -> .../I/xyz.jpg (m.media-amazon.com serves the original)
  if (/\/\/m\.media-amazon\.com\//i.test(url)) {
    return url.replace(/\._[\w,-]+_(?=\.)/g, "");
  }
  // Flipkart: rukminim…/image/128/128/… -> /image/832/832/
  if (/rukmin\w*\.(?:flixcart|flipkart)\.com\/image\//i.test(url)) {
    return url.replace(/\/image\/\d+\/\d+\//, "/image/832/832/");
  }
  return url;
}

/** Pure: HTML in, best-effort product draft out. Never throws. */
export function parseProduct(html: string, pageUrl: string): Draft {
  const products: Record<string, unknown>[] = [];
  collectProducts(jsonLd(html), products);
  // H&M groups every colour as a Product with its own offer: the first one is not
  // necessarily the page being viewed, so match by id before taking any priced one.
  let pageId: string | undefined;
  try {
    pageId = /productpage[.\-/](\d+)/i.exec(new URL(pageUrl).pathname)?.[1];
  } catch {
    // An empty pageUrl is normal in tests.
  }
  const isForPage = (p: Record<string, unknown>) => {
    if (!pageId) return false;
    const offers = Array.isArray(p.offers) ? p.offers : [p.offers];
    return [p.url, ...offers.map((offer) => (offer as Record<string, unknown> | null)?.url)]
      .some((value) => typeof value === "string" && value.includes(pageId));
  };
  const product =
    products.find((p) => isForPage(p) && offerPricing(p.offers) !== undefined) ??
    products.find((p) => offerPricing(p.offers) !== undefined) ??
    products[0];
  const meta = metaTags(html);

  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];

  let rawTitle =
    (typeof product?.name === "string" ? product.name : undefined) ??
    meta.get("og:title") ??
    meta.get("twitter:title") ??
    (titleTag ? decodeEntities(titleTag).trim() : undefined);

  // Client-rendered marketplaces (Savana/Meesho-style SPAs) ship an empty <title>
  // and no meta/JSON-LD, but a real <h1> once Chromium renders. Use it as a last resort.
  if (!rawTitle) {
    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
    if (h1) rawTitle = decodeEntities(h1.replace(/<[^>]+>/g, " ").trim());
  }

  const title = rawTitle
    ? cleanTitle(decodeEntities(rawTitle).trim(), pageUrl).slice(0, 200)
    : undefined;

  let image =
    firstImage(product?.image) ??
    meta.get("og:image") ??
    meta.get("twitter:image") ??
    embeddedImage(html, pageUrl);

  if (!image) {
    // SPA fallback: the first non-icon, non-tracking image on the page.
    const imgRe = /<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi;
    let imgMatch: RegExpExecArray | null;
    while ((imgMatch = imgRe.exec(html))) {
      const candidate = imgMatch[1];
      if (!/\.(jpe?g|png|webp|avif)/i.test(candidate)) continue;
      if (/logo|favicon|icon|avatar|sprite|tracking|pixel|shield|badge/i.test(candidate)) continue;
      image = candidate;
      break;
    }
  }

  if (!image) {
    // Rendered shops (Google Store) put the hero in a CSS background-image on a
    // labelled role="img" div. Prefer the one labelled with the product title;
    // nav carousels carry many other labelled backgrounds, so never take those.
    const bgRe = /<[^>]*\bstyle="[^"]*background-image:\s*url\(([^)]+)\)[^"]*"[^>]*>/gi;
    let bgMatch: RegExpExecArray | null;
    while ((bgMatch = bgRe.exec(html))) {
      const tag = bgMatch[0];
      const label = /\b(?:aria-label|title|alt)="([^"]*)"/i.exec(tag)?.[1];
      if (!title || !label || !label.toLowerCase().includes(title.toLowerCase())) continue;
      const candidate = bgMatch[1].replace(/^["']|["']$/g, "");
      image = absolute(candidate, pageUrl);
      if (image) break;
    }
  }

  // Sale price intent: explicit offer price, then priceSpecification floor, then meta
  // (sale_price beats base price), then Amazon's buy-box, then microdata.
  const structured = product ? offerPricing(product.offers) : undefined;
  const metaPrice =
    toNumber(meta.get("product:sale_price:amount")) ??
    toNumber(meta.get("product:price:amount")) ??
    toNumber(meta.get("og:price:amount"));

  const buyBox = offscreenPrice(html);
  const scraped = structured === undefined && metaPrice === undefined
    ? (buyBox ?? itempropPrice(html) ?? visiblePrice(html))
    : undefined;

  const currency =
    structured?.currency ??
    meta.get("product:price:currency") ??
    meta.get("og:price:currency") ??
    scraped?.currency;

  return {
    title: title || undefined,
    imageUrl: upscaleImage(absolute(image, pageUrl)),
    priceAmount: structured?.amount ?? metaPrice ?? scraped?.amount,
    priceCurrency: currency?.slice(0, 3).toUpperCase(),
  };
}

/** Field names Extract reports, most trustworthy first. Their tree differs by shop. */
const EXTRACT_PRICE_KEYS = ["selling_price", "current_price", "discounted_price", "sale_price", "price"];
const EXTRACT_TITLE_KEYS = ["name", "title", "product_name"];
const EXTRACT_IMAGE_KEYS = ["primary_image", "image_url", "image"];

function findKey(node: unknown, key: string): unknown {
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findKey(item, key);
      if (hit !== undefined) return hit;
    }
    return undefined;
  }
  if (!node || typeof node !== "object") return undefined;
  const record = node as Record<string, unknown>;
  if (record[key] !== undefined && record[key] !== null) return record[key];
  for (const value of Object.values(record)) {
    const hit = findKey(value, key);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function firstKey(node: unknown, keys: string[]): unknown {
  for (const key of keys) {
    const hit = findKey(node, key);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** A failed parse or a shop's block page is not a product. */
export function isGateTitle(title: string | undefined): boolean {
  return /site maintenance|bot check|captcha|access denied|page not found|^products$|^online shopping india/i.test(
    title ?? "",
  );
}

/** Reads ZenRows Extract's `parsed` tree. Names vary by shop, so keys are matched, not pathed. */
export function draftFromExtract(parsed: unknown): Draft {
  if (!parsed || typeof parsed !== "object") return {};

  const rawTitle = firstKey(parsed, EXTRACT_TITLE_KEYS);
  const title =
    typeof rawTitle === "string" ? rawTitle.replace(/(?:\s*\.\.\.)?\s*more$/i, "").trim() : undefined;
  const amount = toNumber(firstKey(parsed, EXTRACT_PRICE_KEYS));
  const rawImage = firstKey(parsed, EXTRACT_IMAGE_KEYS);
  // Flipkart reports the page title in `pricing.currency`, so only a real code passes.
  const rawCurrency = firstKey(parsed, ["currency"]);
  const currency = typeof rawCurrency === "string" && /^[A-Z]{3}$/.test(rawCurrency.trim().toUpperCase())
    ? rawCurrency.trim().toUpperCase()
    : undefined;
  const imageUrl =
    typeof rawImage === "string" && /^https?:\/\//i.test(rawImage.trim()) ? rawImage.trim() : undefined;

  return {
    title: title || undefined,
    imageUrl,
    priceAmount: amount !== undefined && amount > 0 ? amount : undefined,
    priceCurrency: currency,
  };
}

/**
 * Merges the two reads of one page: Extract's named price fields and our own HTML
 * parse. Extract's price wins (a field, not a regex guess); our full title wins
 * (Extract truncates long ones).
 */
export function draftFromPage(page: { ok: boolean; html?: string; finalUrl?: string; parsed?: unknown }): Draft | undefined {
  if (!page.ok) return undefined;
  const html = parseProduct(page.html ?? "", page.finalUrl ?? "");
  const extra = draftFromExtract(page.parsed);
  const title = (html.title && !isGateTitle(html.title) ? html.title : undefined) ?? extra.title;
  if (!title) return undefined;

  return {
    title,
    imageUrl: html.imageUrl ?? upscaleImage(extra.imageUrl),
    priceAmount: extra.priceAmount ?? html.priceAmount,
    priceCurrency: extra.priceCurrency ?? html.priceCurrency,
  };
}
