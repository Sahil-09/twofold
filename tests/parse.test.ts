import assert from "node:assert/strict";
import test from "node:test";
import { normalizeLink, parseProduct, titleFromUrl, toNumber } from "../lib/parse.ts";

test("reads a schema.org Product with offers", () => {
  const html = `
    <html><head>
      <script type="application/ld+json">
        {"@context":"https://schema.org","@graph":[
          {"@type":"BreadcrumbList"},
          {"@type":"Product","name":"Linen Robe","image":["https://cdn.shop/img.jpg"],
           "offers":{"@type":"Offer","price":"1299.00","priceCurrency":"INR"}}
        ]}
      </script>
    </head></html>`;

  const draft = parseProduct(html, "https://shop.example/p/robe");
  assert.equal(draft.title, "Linen Robe");
  assert.equal(draft.imageUrl, "https://cdn.shop/img.jpg");
  assert.equal(draft.priceAmount, 1299);
  assert.equal(draft.priceCurrency, "INR");
});

test("falls back to OpenGraph when there is no JSON-LD", () => {
  const html = `
    <html><head>
      <meta property="og:title" content="Wool Throw &amp; More">
      <meta property="og:image" content="/images/throw.jpg">
      <meta property="product:price:amount" content="89.5">
      <meta property="product:price:currency" content="eur">
    </head></html>`;

  const draft = parseProduct(html, "https://shop.example/p/throw");
  assert.equal(draft.title, "Wool Throw & More");
  assert.equal(draft.imageUrl, "https://shop.example/images/throw.jpg");
  assert.equal(draft.priceAmount, 89.5);
  assert.equal(draft.priceCurrency, "EUR");
});

test("keeps a Product that has no offer", () => {
  const html = `<script type="application/ld+json">
    {"@type":"Product","name":"Ghost Mug"}
  </script>`;

  const draft = parseProduct(html, "https://shop.example/ghost");
  assert.equal(draft.title, "Ghost Mug");
  assert.equal(draft.priceAmount, undefined);
});

test("survives a page with nothing useful", () => {
  const draft = parseProduct("<html><body>hello</body></html>", "https://shop.example/");
  assert.deepEqual(draft, {
    title: undefined,
    imageUrl: undefined,
    priceAmount: undefined,
    priceCurrency: undefined,
  });
});

test("survives broken JSON-LD", () => {
  const html = `<script type="application/ld+json">{ not json </script>
    <title>Plain Title</title>`;
  const draft = parseProduct(html, "https://shop.example/");
  assert.equal(draft.title, "Plain Title");
});

test("reads European and thousands-separated prices", () => {
  assert.equal(toNumber("1.299,00 €"), 1299);
  assert.equal(toNumber("$1,299.00"), 1299);
  assert.equal(toNumber("₹2,899"), 2899);
  assert.equal(toNumber("₹1,59,900"), 159900);
  assert.equal(toNumber("89,5"), 89.5);
  assert.equal(toNumber("free"), undefined);
  assert.equal(toNumber(12), 12);
});

test("falls back to Amazon's gallery image and offscreen price", () => {
  const html = `
    <html><head>
      <title>DROGO Feather Node Office Chair : Amazon.in: Home &amp; Kitchen</title>
    </head><body>
      <img id="landingImage" src="https://m.media-amazon.com/images/I/413zQfvop3L._SY300_.jpg">
      <span class="a-price"><span class="a-offscreen">₹12,499.00</span><span aria-hidden="true">₹12,499</span></span>
      <div data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/7125LCcVS-L._SY355_.jpg&quot;:[355,355]}"></div>
    </body></html>`;

  const draft = parseProduct(html, "https://www.amazon.in/dp/B0HC3PWD6X");
  assert.equal(draft.title, "DROGO Feather Node Office Chair");
  assert.equal(draft.imageUrl, "https://m.media-amazon.com/images/I/7125LCcVS-L.jpg");
  assert.equal(draft.priceAmount, 12499);
  assert.equal(draft.priceCurrency, "INR");
});

test("picks the Product that carries an offer, not the first Product", () => {
  const html = `<script type="application/ld+json">{"@graph":[
    {"@type":"Product","name":"Variant Shell"},
    {"@type":"Product","name":"Real Thing","image":"https://cdn.shop/real.jpg",
     "offers":{"@type":"Offer","price":"499","priceCurrency":"INR"}}
  ]}</script>`;
  const draft = parseProduct(html, "https://shop.example/p/x");
  assert.equal(draft.title, "Real Thing");
  assert.equal(draft.priceAmount, 499);
  assert.equal(draft.priceCurrency, "INR");
});

test("reads priceSpecification lists and nested offers", () => {
  const specs = parseProduct(
    `<script type="application/ld+json">{"@type":"Product","name":"Chair","offers":{
      "priceSpecification":[{"price":"799"},{"price":"699"}],"priceCurrency":"INR"}}</script>`,
    "https://shop.example/c",
  );
  assert.equal(specs.priceAmount, 699);
  const nested = parseProduct(
    `<script type="application/ld+json">{"@type":"Product","name":"Chair","offers":{"offers":[
      {"price":"999"},{"price":"599"}]}}</script>`,
    "https://shop.example/c",
  );
  assert.equal(nested.priceAmount, 599);
  assert.equal(nested.priceCurrency, undefined);
});

test("prefers the Amazon buy-box price over a struck-through list price", () => {
  const html = `
    <div class="a-section s-list-price">List: <span class="a-offscreen">₹14,999.00</span></div>
    <div id="corePriceDisplay_desktop_feature_div">
      <span class="a-price"><span class="a-offscreen">₹12,499.00</span></span>
    </div>`;
  const draft = parseProduct(html, "https://www.amazon.in/dp/X3");
  assert.equal(draft.priceAmount, 12499);
  assert.equal(draft.priceCurrency, "INR");
});

test("reads Amazon mobile main-image and priceToPay when a-offscreen is empty", () => {
  const html = `
    <html><head>
      <title>Spigen Parallax MagFit : Amazon.in: Electronics</title>
    </head><body>
      <img src="https://m.media-amazon.com/images/S/al-eu/store-logo._SS200_.jpg" id="amznStoresBylineLogoImage"/>
      <img src="https://m.media-amazon.com/images/I/61kIbjt84iL._AC_UF350,350_QL50_.jpg"
           id="main-image"
           data-a-hires="https://m.media-amazon.com/images/I/61kIbjt84iL._AC_UF1000,1000_QL80_.jpg"/>
      <div id="corePriceDisplay_mobile_feature_div">
        <div class="a-section"><div class="a-section">
          <span class="a-price priceToPay"><span class="a-offscreen"> </span><span aria-hidden="true"><span class="a-price-symbol">₹</span><span class="a-price-whole">1,599</span></span></span>
          <span class="a-price a-text-price"><span class="a-offscreen">₹2,899</span></span>
        </div></div>
      </div>
    </body></html>`;
  const draft = parseProduct(html, "https://www.amazon.in/dp/B0DL7WVXJW");
  assert.equal(draft.title, "Spigen Parallax MagFit");
  assert.equal(draft.imageUrl, "https://m.media-amazon.com/images/I/61kIbjt84iL.jpg");
  assert.equal(draft.priceAmount, 1599);
  assert.equal(draft.priceCurrency, "INR");
});

test("falls back to schema.org microdata itemprop price", () => {
  const withMeta = parseProduct(
    `<meta itemprop="price" content="1299"><meta itemprop="priceCurrency" content="INR">`,
    "https://nykaa.example/p/lip",
  );
  assert.equal(withMeta.priceAmount, 1299);
  const withSpan = parseProduct(
    `<span itemprop="price">899</span>`,
    "https://ajio.example/p/shoe",
  );
  assert.equal(withSpan.priceAmount, 899);
  assert.equal(withSpan.priceCurrency, undefined);
});

test("skips an EMI instalment and takes the full rendered price", () => {
  const html = `<html><body>
    <h1>Google Fitbit Air</h1>
    <div>₹1,083.25/mo with 12-mo no-cost EMI or ₹13,999</div>
    <div>MRP: ₹13,999 (Incl. of all taxes)</div>
  </body></html>`;
  const draft = parseProduct(html, "https://store.google.com/in/config/google_fitbit_air");
  assert.equal(draft.title, "Google Fitbit Air");
  assert.equal(draft.priceAmount, 13999);
  assert.equal(draft.priceCurrency, "INR");
});

test("reads a CSS background-image hero labelled with the product title", () => {
  const html = `<html><head><title>Google Fitbit Air</title></head><body>
    <div role="img" aria-label="Watches &amp; Trackers"
         style="background-image: url(https://lh3.googleusercontent.com/nav-thumbnail)"></div>
    <h1>Google Fitbit Air</h1>
    <div role="img" aria-label="Google Fitbit Air (Obsidian)"
         style="background-image: url(https://lh3.googleusercontent.com/hero-image)"></div>
  </body></html>`;
  const draft = parseProduct(html, "https://store.google.com/in/config/google_fitbit_air");
  assert.equal(draft.imageUrl, "https://lh3.googleusercontent.com/hero-image");
});

test("cleans Flipkart and Myntra title wrappers", () => {
  const flipkart = parseProduct(
    `<title>Buy Wildcraft Backpack Online at Best Prices in India - Flipkart.com</title>`,
    "https://www.flipkart.com/p/1",
  );
  assert.equal(flipkart.title, "Wildcraft Backpack");
  const myntra = parseProduct(
    `<title>Buy Hidesign Women Sling Bag - Handbags for Women 55680318 | Myntra</title>`,
    "https://www.myntra.com/h/b/1",
  );
  assert.equal(myntra.title, "Hidesign Women Sling Bag - Handbags for Women 55680318");
  const unknown = parseProduct(
    `<title>Face Serum : Webstore.co.in</title>`,
    "https://webstore.example/serum",
  );
  assert.equal(unknown.title, "Face Serum");
});

test("upscales Amazon and Flipkart thumbnail URLs", () => {
  const amazon = parseProduct(
    `<meta property="og:image" content="https://m.media-amazon.com/images/I/xyz._SX385_SY385_.jpg">`,
    "https://www.amazon.in/dp/X4",
  );
  assert.equal(amazon.imageUrl, "https://m.media-amazon.com/images/I/xyz.jpg");
  const flipkart = parseProduct(
    `<meta property="og:image" content="https://rukminim1.flixcart.com/image/128/128/xif0800/tshirt/p/g/n.jpg?q=70">`,
    "https://www.flipkart.com/p/2",
  );
  assert.equal(
    flipkart.imageUrl,
    "https://rukminim1.flixcart.com/image/832/832/xif0800/tshirt/p/g/n.jpg?q=70",
  );
  const untouched = parseProduct(
    `<meta property="og:image" content="https://cdn.shop/thing.jpg">`,
    "https://shop.example/thing",
  );
  assert.equal(untouched.imageUrl, "https://cdn.shop/thing.jpg");
});

test("falls back to the landing image when the gallery JSON is absent", () => {
  const html = `<title>Something : Amazon.in</title>
    <img id="landingImage" src="https://m.media-amazon.com/images/I/a.jpg">`;
  const draft = parseProduct(html, "https://www.amazon.in/dp/X1");
  assert.equal(draft.title, "Something");
  assert.equal(draft.imageUrl, "https://m.media-amazon.com/images/I/a.jpg");
});

test("strips Amazon's title wrapper instead of slicing it mid-sentence", () => {
  const html = `<title>Amazon.in: Buy Logitech Signature M850 L Wireless Mouse Online at Low Prices in India | Logitech Reviews &amp; Ratings</title>`;
  const draft = parseProduct(html, "https://www.amazon.in/dp/B0H4R8YMH4");
  assert.equal(draft.title, "Logitech Signature M850 L Wireless Mouse");
});

test("keeps a separator that is part of the product name", () => {
  const html = `<title>Salt &amp; Pepper Grinder | Home : Amazon.in</title>`;
  const draft = parseProduct(html, "https://www.amazon.in/dp/X2");
  assert.equal(draft.title, "Salt & Pepper Grinder | Home");
});

test("finds a link inside pasted share text", () => {
  assert.equal(
    normalizeLink("Look at this https://shop.example/p/robe?utm=1, love it"),
    "https://shop.example/p/robe?utm=1",
  );
  assert.equal(normalizeLink("www.amazon.in/dp/B0CHX1W1XY"), "https://www.amazon.in/dp/B0CHX1W1XY");
  assert.equal(normalizeLink("  https://x.com/a  "), "https://x.com/a");
  assert.equal(normalizeLink("just some words"), undefined);
  assert.equal(normalizeLink(""), undefined);
});

test("strips ad-click params but keeps product params", () => {
  const pasted =
    "https://www2.hm.com/en_in/productpage.1275784023.html?utm_source=google&utm_medium=cpc&utm_campaign=mkt_in|mpl_google|lng_eng&gad_source=1&gbraid=0AAAAADvrmzR&gclid=Cj0KCQiA";
  assert.equal(normalizeLink(pasted), "https://www2.hm.com/en_in/productpage.1275784023.html");
  assert.equal(
    normalizeLink("https://shop.example/p/robe?color=green&utm_source=ads"),
    "https://shop.example/p/robe?color=green",
  );
});

test("reads the variant on the page, not the first colour in the group", () => {
  const ld = JSON.stringify({
    "@type": "ProductGroup",
    hasVariant: [
      {
        "@type": "Product",
        name: "Skinny High Waist Jeans - Black",
        image: "https://img.test/black.jpg",
        offers: {
          url: "https://www2.hm.com/en_in/productpage.1207354001.html",
          price: 499,
          priceCurrency: "INR",
        },
      },
      {
        "@type": "Product",
        name: "Skinny High Waist Jeans - Denim blue",
        image: "https://img.test/blue.jpg",
        offers: {
          url: "https://www2.hm.com/en_in/productpage.1207354031.html",
          price: 1499,
          priceCurrency: "INR",
        },
      },
    ],
  });
  const draft = parseProduct(
    `<script type="application/ld+json">${ld}</script>`,
    "https://www2.hm.com/en_in/productpage.1207354031.html",
  );
  assert.equal(draft.title, "Skinny High Waist Jeans - Denim blue");
  assert.equal(draft.priceAmount, 1499);
  assert.equal(draft.priceCurrency, "INR");
});

test("builds a readable title from a product URL", () => {
  assert.equal(
    titleFromUrl("https://shop.example/products/linen-robe-natural"),
    "Linen Robe Natural",
  );
  assert.equal(titleFromUrl("https://shop.example/p/2360874"), undefined);
  assert.equal(titleFromUrl("https://shop.example/"), undefined);
});
