import * as cheerio from "cheerio";
import { chromium } from "playwright";

// ======================================================
// HELPERS
// ======================================================

function clean(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text = String(value)
    .replace(/\s+/g, " ")
    .trim();

  return text || null;
}

function numberValue(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? value
      : null;
  }

  const text = String(value)
    .replace(/₹/g, "")
    .replace(/,/g, "")
    .replace(/[^\d.]/g, "");

  const number = Number(text);

  return Number.isFinite(number)
    ? number
    : null;
}

function firstValue(...values) {
  for (const value of values) {
    if (
      value !== null &&
      value !== undefined &&
      value !== ""
    ) {
      return value;
    }
  }

  return null;
}

// ======================================================
// URL VERIFY
// ======================================================

export function verifyUrl(value) {

  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return {
      valid: false,
      message: "URL is required."
    };
  }

  let url;

  try {
    url = new URL(
      value.trim()
    );
  } catch {
    return {
      valid: false,
      message: "Invalid URL."
    };
  }

  if (
    ![
      "http:",
      "https:"
    ].includes(url.protocol)
  ) {
    return {
      valid: false,
      message:
        "Only HTTP and HTTPS URLs are allowed."
    };
  }

  return {
    valid: true,
    url: url.href
  };
}

// ======================================================
// PLATFORM
// ======================================================

export function getPlatform(url) {

  try {

    const hostname =
      new URL(url)
        .hostname
        .toLowerCase();

    if (
      hostname.includes("amazon.") ||
      hostname === "amzn.in" ||
      hostname.endsWith(".amzn.in")
    ) {
      return "amazon";
    }

    if (
      hostname.includes("flipkart.")
    ) {
      return "flipkart";
    }

    return "generic";

  } catch {

    return "unknown";

  }
}

// ======================================================
// META
// ======================================================

function meta(
  $,
  selector
) {

  return clean(
    $(selector)
      .first()
      .attr("content")
  );

}

// ======================================================
// IMAGES
// ======================================================

function normalizeImages(images) {

  if (!images) {
    return [];
  }

  if (!Array.isArray(images)) {
    images = [images];
  }

  return [
    ...new Set(
      images
        .flat()
        .filter(Boolean)
        .map(String)
        .filter(
          url =>
            /^https?:\/\//i.test(url)
        )
    )
  ];

}

// ======================================================
// JSON-LD
// ======================================================

function parseJsonLd($) {

  const result = [];

  $(
    'script[type="application/ld+json"]'
  ).each(
    (_, element) => {

      try {

        const text =
          $(element).html();

        if (!text) {
          return;
        }

        result.push(
          JSON.parse(text)
        );

      } catch {
        // ignore invalid JSON-LD
      }

    }
  );

  return result;
}

function flattenJsonLd(
  value,
  output = []
) {

  if (!value) {
    return output;
  }

  if (Array.isArray(value)) {

    for (
      const item of value
    ) {

      flattenJsonLd(
        item,
        output
      );

    }

    return output;
  }

  if (
    typeof value === "object"
  ) {

    output.push(value);

    if (value["@graph"]) {

      flattenJsonLd(
        value["@graph"],
        output
      );

    }

  }

  return output;
}

function findProductJsonLd(
  jsonLd
) {

  const all =
    flattenJsonLd(
      jsonLd
    );

  return (
    all.find(item => {

      const type =
        item?.["@type"];

      if (
        Array.isArray(type)
      ) {

        return type.some(
          value =>
            String(value)
              .toLowerCase() ===
            "product"
        );

      }

      return (
        String(type || "")
          .toLowerCase() ===
        "product"
      );

    }) || null
  );

}

// ======================================================
// MRP
// ======================================================

function extractMRP(
  $,
  visibleText,
  html
) {

  const selectors = [

    ".a-text-price .a-offscreen",

    "#priceBlockStrikePriceString",

    '[data-testid="mrp"]',

    '[class*="mrp"]',

    '[class*="MRP"]'

  ];

  for (
    const selector of selectors
  ) {

    const value =
      numberValue(
        clean(
          $(selector)
            .first()
            .text()
        )
      );

    if (value) {
      return value;
    }

  }

  const source =
    `${visibleText || ""} ${html || ""}`;

  const patterns = [

    /M\.?R\.?P\.?\s*:?\s*₹\s*([\d,]+(?:\.\d+)?)/i,

    /Maximum Retail Price\s*:?\s*₹\s*([\d,]+(?:\.\d+)?)/i,

    /"mrp"\s*:\s*"?([\d,.]+)"?/i,

    /"maximumRetailPrice"\s*:\s*"?([\d,.]+)"?/i

  ];

  for (
    const pattern of patterns
  ) {

    const match =
      source.match(pattern);

    if (match) {

      const value =
        numberValue(
          match[1]
        );

      if (value) {
        return value;
      }

    }

  }

  return null;

}

// ======================================================
// CUSTOMER REVIEWS
// ======================================================

function extractCustomerReviews(
  $,
  platform
) {

  const reviews = [];

  const seen =
    new Set();

  function addReview(
    review
  ) {

    if (!review) {
      return;
    }

    const text =
      clean(
        review.text ||
        review.reviewText ||
        review.content ||
        review.comment
      );

    const title =
      clean(
        review.title ||
        review.headline
      );

    const author =
      clean(
        review.author ||
        review.user ||
        review.userName ||
        review.name
      );

    const rating =
      numberValue(
        review.rating ||
        review.ratingValue ||
        review.stars
      );

    const date =
      clean(
        review.date ||
        review.datePublished ||
        review.reviewDate
      );

    if (
      !text &&
      !title
    ) {
      return;
    }

    const key =
      `${author || ""}|${title || ""}|${text || ""}`;

    if (
      seen.has(key)
    ) {
      return;
    }

    seen.add(key);

    reviews.push({

      rating,

      title,

      text,

      author,

      date,

      verified:
        review.verified ??
        review.isVerified ??
        null

    });

  }

  // ====================================================
  // JSON-LD REVIEWS
  // ====================================================

  $(
    'script[type="application/ld+json"]'
  ).each(
    (_, element) => {

      try {

        const raw =
          $(element).html();

        if (!raw) {
          return;
        }

        const data =
          JSON.parse(raw);

        function scan(
          value
        ) {

          if (!value) {
            return;
          }

          if (
            Array.isArray(value)
          ) {

            for (
              const item of value
            ) {

              scan(item);

            }

            return;
          }

          if (
            typeof value !==
            "object"
          ) {

            return;

          }

          if (
            Array.isArray(
              value.review
            )
          ) {

            for (
              const review
              of value.review
            ) {

              addReview({

                text:
                  review.reviewBody,

                title:
                  review.name,

                author:
                  typeof review.author ===
                  "object"
                    ? review.author?.name
                    : review.author,

                date:
                  review.datePublished,

                rating:
                  review.reviewRating
                    ?.ratingValue,

                verified:
                  review.verified

              });

            }

          }

          if (
            value.review &&
            !Array.isArray(
              value.review
            )
          ) {

            const review =
              value.review;

            addReview({

              text:
                review.reviewBody,

              title:
                review.name,

              author:
                typeof review.author ===
                "object"
                  ? review.author?.name
                  : review.author,

              date:
                review.datePublished,

              rating:
                review.reviewRating
                  ?.ratingValue,

              verified:
                review.verified

            });

          }

          if (
            value["@graph"]
          ) {

            scan(
              value["@graph"]
            );

          }

        }

        scan(data);

      } catch {
        // ignore
      }

    }
  );

  // ====================================================
  // AMAZON REVIEWS
  // ====================================================

  if (
    platform === "amazon"
  ) {

    $(
      '[data-hook="review"]'
    ).each(
      (_, element) => {

        if (
          reviews.length >= 20
        ) {

          return false;

        }

        const node =
          $(element);

        const text =
          clean(
            node.find(
              '[data-hook="review-body"]'
            )
              .first()
              .text()
          );

        const title =
          clean(
            node.find(
              '[data-hook="review-title"]'
            )
              .first()
              .text()
          );

        const author =
          clean(
            node.find(
              '[data-hook="review-author"]'
            )
              .first()
              .text()
          );

        const date =
          clean(
            node.find(
              '[data-hook="review-date"]'
            )
              .first()
              .text()
          );

        const ratingText =
          clean(
            node.find(
              '[data-hook="review-star-rating"]'
            )
              .first()
              .text()
          ) ||
          clean(
            node.find(
              '[data-hook="cmps-review-star-rating"]'
            )
              .first()
              .text()
          );

        const match =
          ratingText?.match(
            /([\d.]+)\s+out of\s+5/i
          );

        const rating =
          match
            ? numberValue(
                match[1]
              )
            : null;

        const verified =
          /verified purchase/i.test(
            node.text()
          )
            ? true
            : null;

        addReview({

          text,

          title,

          author,

          date,

          rating,

          verified

        });

      }
    );

  }

  // ====================================================
  // GENERIC / FLIPKART REVIEWS
  // ====================================================

  const selectors = [

    '[data-review-id]',

    '[data-testid*="review"]',

    '[class*="review"]',

    '[class*="Review"]'

  ];

  for (
    const selector of selectors
  ) {

    $(
      selector
    ).each(
      (_, element) => {

        if (
          reviews.length >= 20
        ) {

          return false;

        }

        const node =
          $(element);

        const text =
          clean(
            node.find(
              [
                '[class*="review-text"]',
                '[class*="reviewText"]',
                '[class*="ReviewText"]',
                '[class*="comment"]',
                '[class*="Comment"]',
                '[data-testid*="review-text"]'
              ].join(",")
            )
              .first()
              .text()
          );

        const title =
          clean(
            node.find(
              [
                '[class*="review-title"]',
                '[class*="reviewTitle"]',
                '[class*="ReviewTitle"]',
                "h3",
                "h4"
              ].join(",")
            )
              .first()
              .text()
          );

        const author =
          clean(
            node.find(
              [
                '[class*="user"]',
                '[class*="User"]',
                '[class*="author"]',
                '[class*="Author"]'
              ].join(",")
            )
              .first()
              .text()
          );

        const date =
          clean(
            node.find(
              [
                "time",
                '[class*="date"]',
                '[class*="Date"]'
              ].join(",")
            )
              .first()
              .text()
          );

        const ratingElement =
          node.find(
            [
              '[aria-label*="out of"]',
              '[aria-label*="star"]',
              '[class*="rating"]',
              '[class*="Rating"]'
            ].join(",")
          )
            .first();

        const ratingText =
          clean(
            ratingElement.attr(
              "aria-label"
            )
          ) ||
          clean(
            ratingElement.text()
          );

        const ratingMatch =
          ratingText?.match(
            /([\d.]+)\s*(?:out of\s*5|\/\s*5|stars?)/i
          );

        const rating =
          ratingMatch
            ? numberValue(
                ratingMatch[1]
              )
            : null;

        const fullText =
          clean(
            node.text()
          );

        const verified =
          /verified\s+(?:purchase|buyer)/i.test(
            fullText || ""
          )
            ? true
            : null;

        addReview({

          text,

          title,

          author,

          date,

          rating,

          verified

        });

      }
    );

    if (
      reviews.length >= 20
    ) {

      break;

    }

  }

  return {

    available:
      reviews.length > 0,

    sampleSize:
      reviews.length,

    totalFound:
      reviews.length,

    items:
      reviews.slice(0, 20)

  };

}

// ======================================================
// AMAZON
// ======================================================

function extractAmazon(
  $,
  visibleText,
  html
) {

  const name =
    clean(
      $("#productTitle")
        .first()
        .text()
    );

  const brand =
    clean(
      $("#bylineInfo")
        .first()
        .text()
        .replace(
          /^Visit the\s+/i,
          ""
        )
        .replace(
          /\s+Store$/i,
          ""
        )
    );

  const price =
    numberValue(
      clean(
        $(".a-price .a-offscreen")
          .first()
          .text()
      )
    );

  const mrp =
    extractMRP(
      $,
      visibleText,
      html
    );

  const images = [];

  const mainImage =
    $("#landingImage")
      .attr("src") ||
    $("#imgBlkFront")
      .attr("src");

  if (
    mainImage
  ) {

    images.push(
      mainImage
    );

  }

  const dynamicImage =
    $("#landingImage")
      .attr(
        "data-a-dynamic-image"
      );

  if (
    dynamicImage
  ) {

    try {

      const parsed =
        JSON.parse(
          dynamicImage
        );

      images.push(
        ...Object.keys(
          parsed
        )
      );

    } catch {}

  }

  const description =
    clean(
      $("#productDescription")
        .text()
    ) ||
    clean(
      $("#feature-bullets")
        .text()
    );

  const seller =
    clean(
      $("#sellerProfileTriggerId")
        .first()
        .text()
    );

  const manufacturer =
    clean(
      $(
        'tr:contains("Manufacturer") td'
      )
        .last()
        .text()
    );

  const model =
    clean(
      $(
        'tr:contains("Item model number") td'
      )
        .last()
        .text()
    );

  const color =
    clean(
      $(
        'tr:contains("Colour") td'
      )
        .last()
        .text()
    ) ||
    clean(
      $(
        'tr:contains("Color") td'
      )
        .last()
        .text()
    );

  const availability =
    clean(
      $("#availability")
        .text()
    );

  const ratingText =
    clean(
      $("#acrPopover")
        .attr("title")
    ) ||
    clean(
      $(".a-icon-alt")
        .first()
        .text()
    );

  const ratingMatch =
    ratingText?.match(
      /([\d.]+)\s+out\s+of\s+5/i
    );

  const rating =
    ratingMatch
      ? numberValue(
          ratingMatch[1]
        )
      : null;

  const ratingCount =
    numberValue(
      clean(
        $("#acrCustomerReviewText")
          .first()
          .text()
      )
    );

  return {

    name,

    brand,

    model,

    color,

    price,

    mrp,

    currency: "INR",

    image:
      normalizeImages(
        images
      ),

    description,

    availability,

    seller,

    manufacturer,

    rating,

    ratingCount,

    platform:
      "amazon"

  };

}

// ======================================================
// JSON-LD PRODUCT
// ======================================================

function extractJsonLdProduct(
  product,
  $
) {

  if (!product) {
    return null;
  }

  const offers =
    Array.isArray(
      product.offers
    )
      ? product.offers[0]
      : product.offers || {};

  const rating =
    product.aggregateRating ||
    {};

  return {

    name:
      clean(
        product.name
      ),

    brand:
      typeof product.brand ===
      "object"
        ? clean(
            product.brand.name
          )
        : clean(
            product.brand
          ),

    model:
      clean(
        firstValue(
          product.model,
          product.mpn
        )
      ),

    sku:
      clean(
        firstValue(
          product.sku,
          product.productID
        )
      ),

    gtin:
      clean(
        firstValue(
          product.gtin,
          product.gtin8,
          product.gtin12,
          product.gtin13,
          product.gtin14
        )
      ),

    category:
      clean(
        product.category
      ),

    color:
      clean(
        product.color
      ),

    material:
      clean(
        product.material
      ),

    description:
      clean(
        product.description
      ),

    image:
      normalizeImages(
        product.image
      ),

    price:
      numberValue(
        firstValue(
          offers.price,
          offers.lowPrice,
          product.price,
          meta(
            $,
            'meta[property="product:price:amount"]'
          )
        )
      ),

    currency:
      clean(
        firstValue(
          offers.priceCurrency,
          product.priceCurrency,
          meta(
            $,
            'meta[property="product:price:currency"]'
          ),
          "INR"
        )
      ),

    mrp: null,

    availability:
      clean(
        offers.availability
      ),

    condition:
      clean(
        offers.itemCondition
      ),

    seller:
      typeof offers.seller ===
      "object"
        ? clean(
            offers.seller.name
          )
        : clean(
            offers.seller
          ),

    manufacturer:
      typeof product.manufacturer ===
      "object"
        ? clean(
            product.manufacturer.name
          )
        : clean(
            product.manufacturer
          ),

    rating:
      numberValue(
        rating.ratingValue
      ),

    ratingCount:
      numberValue(
        firstValue(
          rating.ratingCount,
          rating.reviewCount
        )
      ),

    reviewCount:
      numberValue(
        rating.reviewCount
      )

  };

}

// ======================================================
// PARSE PRODUCT PAGE
// ======================================================

function parseProductPage(
  html,
  finalUrl
) {

  const $ =
    cheerio.load(
      html
    );

  const title =
    clean(
      $("title")
        .first()
        .text()
    );

  const description =
    meta(
      $,
      'meta[name="description"]'
    ) ||
    meta(
      $,
      'meta[property="og:description"]'
    );

  const jsonLd =
    parseJsonLd($);

  const productJsonLd =
    findProductJsonLd(
      jsonLd
    );

  const platform =
    getPlatform(
      finalUrl
    );

  // ====================================================
  // REVIEWS
  // ====================================================

  const reviews =
    extractCustomerReviews(
      $,
      platform
    );

  let product = null;

  if (
    productJsonLd
  ) {

    product =
      extractJsonLdProduct(
        productJsonLd,
        $
      );

  }

  // ====================================================
  // AMAZON
  // ====================================================

  if (
    platform === "amazon"
  ) {

    const amazon =
      extractAmazon(
        $,
        $("body").text(),
        html
      );

    if (product) {

      for (
        const key of
        Object.keys(amazon)
      ) {

        if (
          product[key] ===
            null ||
          product[key] ===
            undefined ||
          product[key] === ""
        ) {

          product[key] =
            amazon[key];

        }

      }

    } else {

      product =
        amazon;

    }

  }

  // ====================================================
  // GENERIC FALLBACK
  // ====================================================

  if (!product) {

    const ogTitle =
      meta(
        $,
        'meta[property="og:title"]'
      );

    const ogImage =
      meta(
        $,
        'meta[property="og:image"]'
      );

    const ogDescription =
      meta(
        $,
        'meta[property="og:description"]'
      );

    if (
      ogTitle ||
      ogImage
    ) {

      product = {

        name:
          ogTitle ||
          title,

        brand:
          null,

        model:
          null,

        sku:
          null,

        gtin:
          null,

        category:
          null,

        color:
          null,

        material:
          null,

        description:
          ogDescription ||
          description,

        image:
          ogImage
            ? [ogImage]
            : [],

        price:
          null,

        mrp:
          extractMRP(
            $,
            $("body").text(),
            html
          ),

        currency:
          "INR",

        availability:
          null,

        condition:
          null,

        seller:
          null,

        manufacturer:
          null,

        rating:
          null,

        ratingCount:
          null,

        reviewCount:
          null

      };

    }

  }

  return {

    page: {

      title,

      description

    },

    product,

    reviews,

    platform

  };

}

// ======================================================
// HTTP FETCH
// ======================================================

async function fetchWithHttp(
  url
) {

  console.log(
    "HTTP FETCH:",
    url
  );

  const response =
    await fetch(
      url,
      {

        redirect:
          "follow",

        headers: {

          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142 Safari/537.36",

          "Accept":
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",

          "Accept-Language":
            "en-IN,en-US;q=0.9,en;q=0.8"

        },

        signal:
          AbortSignal.timeout(
            20000
          )

      }
    );

  const html =
    await response.text();

  return {

    status:
      response.status,

    finalUrl:
      response.url,

    contentType:
      response.headers.get(
        "content-type"
      ),

    html

  };

}

// ======================================================
// PLAYWRIGHT
// ======================================================

async function fetchWithBrowser(
  url
) {

  console.log(
    "PLAYWRIGHT FALLBACK:",
    url
  );

  let browser = null;

  try {

    browser =
      await chromium.launch({
        headless: true
      });

    const context =
      await browser.newContext({

        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142 Safari/537.36",

        viewport: {

          width:
            1366,

          height:
            900

        },

        locale:
          "en-IN",

        timezoneId:
          "Asia/Kolkata"

      });

    const page =
      await context.newPage();

    await page.route(
      "**/*",
      async route => {

        const type =
          route.request()
            .resourceType();

        if (
          [
            "font",
            "media"
          ].includes(type)
        ) {

          await route.abort();

        } else {

          await route.continue();

        }

      }
    );

    const response =
      await page.goto(
        url,
        {

          waitUntil:
            "domcontentloaded",

          timeout:
            45000

        }
      );

    await page.waitForTimeout(
      2500
    );

    const html =
      await page.content();

    return {

      status:
        response
          ? response.status()
          : 200,

      finalUrl:
        page.url(),

      contentType:
        response
          ? (
              await response.allHeaders()
            )["content-type"] ||
            "text/html"
          : "text/html",

      html

    };

  } finally {

    if (browser) {

      await browser.close();

    }

  }

}

// ======================================================
// BROWSER CHECK
// ======================================================

function needsBrowser(
  result,
  parsed
) {

  if (!result) {
    return true;
  }

  if (
    [
      401,
      403,
      429
    ].includes(
      result.status
    )
  ) {

    return true;

  }

  if (
    result.status >= 500
  ) {

    return true;

  }

  if (
    !result.html ||
    result.html.length < 1000
  ) {

    return true;

  }

  if (
    !parsed?.product
  ) {

    return true;

  }

  const product =
    parsed.product;

  if (
    !product.name &&
    !product.price &&
    !(
      product.image ||
      []
    ).length
  ) {

    return true;

  }

  return false;

}

// ======================================================
// HYBRID FETCH
// ======================================================

async function hybridFetch(
  url
) {

  let httpResult = null;

  let httpParsed = null;

  try {

    httpResult =
      await fetchWithHttp(
        url
      );

    httpParsed =
      parseProductPage(
        httpResult.html,
        httpResult.finalUrl
      );

    if (
      !needsBrowser(
        httpResult,
        httpParsed
      )
    ) {

      console.log(
        "HTTP extraction successful"
      );

      return {

        fetchResult:
          httpResult,

        parsed:
          httpParsed,

        extractionMethod:
          `${getPlatform(
            httpResult.finalUrl
          )}-http`

      };

    }

    console.log(
      "HTTP extraction insufficient. Trying browser..."
    );

  } catch (
    error
  ) {

    console.log(
      "HTTP fetch failed:",
      error.message
    );

  }

  const browserResult =
    await fetchWithBrowser(
      url
    );

  const browserParsed =
    parseProductPage(
      browserResult.html,
      browserResult.finalUrl
    );

  if (
    browserParsed.product
  ) {

    console.log(
      "Browser extraction successful"
    );

    return {

      fetchResult:
        browserResult,

      parsed:
        browserParsed,

      extractionMethod:
        `${getPlatform(
          browserResult.finalUrl
        )}-browser`

    };

  }

  if (
    httpParsed?.product
  ) {

    return {

      fetchResult:
        httpResult,

      parsed:
        httpParsed,

      extractionMethod:
        "http-fallback"

    };

  }

  return {

    fetchResult:
      browserResult,

    parsed:
      browserParsed,

    extractionMethod:
      "browser-no-product"

  };

}

// ======================================================
// EXPORT
// ======================================================

export {
  hybridFetch
};