// ======================================================
// AI E-COMMERCE FETCH + AI ANALYZER SERVER
// ======================================================

const express = require("express");
const cors = require("cors");
const cheerio = require("cheerio");
const path = require("path");
const { chromium } = require("playwright");
require("dotenv").config();


// ======================================================
// APP
// ======================================================

const app = express();

const PORT =
  Number(process.env.PORT) || 4000;


// ======================================================
// MIDDLEWARE
// ======================================================

app.use(cors());

app.use(
  express.json({
    limit: "2mb"
  })
);

app.use(
  express.static(
    path.join(__dirname, "public")
  )
);


// ======================================================
// BASIC HELPERS
// ======================================================

function clean(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(value)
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

  if (
    typeof value === "number"
  ) {

    return Number.isFinite(value)
      ? value
      : null;

  }

  const text =
    String(value)
      .replace(/₹/g, "")
      .replace(/,/g, "")
      .replace(/[^\d.]/g, "");

  const number =
    Number(text);

  return Number.isFinite(number)
    ? number
    : null;
}


function firstValue(...values) {

  for (
    const value of values
  ) {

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
// URL VALIDATION
// ======================================================

function verifyUrl(value) {

  if (
    typeof value !== "string" ||
    !value.trim()
  ) {

    return {
      valid: false,
      message:
        "URL is required."
    };

  }


  let url;

  try {

    url =
      new URL(
        value.trim()
      );

  } catch {

    return {
      valid: false,
      message:
        "Invalid URL."
    };

  }


  if (
    ![
      "http:",
      "https:"
    ].includes(
      url.protocol
    )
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
// PLATFORM DETECTION
// ======================================================

function getPlatform(url) {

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
// IMAGE NORMALIZER
// ======================================================

function normalizeImages(
  images
) {

  if (!images) {
    return [];
  }


  if (
    !Array.isArray(images)
  ) {

    images = [
      images
    ];

  }


  return [
    ...new Set(
      images
        .flat()
        .filter(Boolean)
        .map(String)
        .filter(
          url =>
            /^https?:\/\//i.test(
              url
            )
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

        // Ignore invalid JSON-LD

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


  if (
    Array.isArray(value)
  ) {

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


    if (
      value["@graph"]
    ) {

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
    all.find(
      item => {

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

      }
    ) || null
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
      source.match(
        pattern
      );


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
// AMAZON EXTRACTION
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


  if (mainImage) {

    images.push(
      mainImage
    );

  }


  const dynamicImage =
    $("#landingImage")
      .attr(
        "data-a-dynamic-image"
      );


  if (dynamicImage) {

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
      /([\d.]+)\s+out of\s+5/i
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

    currency:
      "INR",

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
// JSON-LD PRODUCT EXTRACTION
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

    mrp:
      null,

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
// PRODUCT PAGE PARSER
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
    parseJsonLd(
      $
    );


  const productJsonLd =
    findProductJsonLd(
      jsonLd
    );


  const platform =
    getPlatform(
      finalUrl
    );


  let product =
    null;


  if (
    productJsonLd
  ) {

    product =
      extractJsonLdProduct(
        productJsonLd,
        $
      );

  }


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
        const key of Object.keys(
          amazon
        )
      ) {

        if (
          product[key] === null ||
          product[key] === undefined ||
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
// PLAYWRIGHT FETCH
// ======================================================

async function fetchWithBrowser(
  url
) {

  console.log(
    "PLAYWRIGHT FALLBACK:",
    url
  );


  let browser =
    null;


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
          ].includes(
            type
          )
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
// BROWSER DECISION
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
      product.image || []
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

  let httpResult =
    null;

  let httpParsed =
    null;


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

  } catch(error) {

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
// GEMINI AI ANALYZER
// ======================================================

async function analyzeProductWithAI(
  product,
  sourceData = {}
) {

  const apiKey =
    process.env.GEMINI_API_KEY;


  const model =
    process.env.GEMINI_MODEL ||
    "gemini-2.5-flash";


  if (!apiKey) {

    throw new Error(
      "GEMINI_API_KEY is missing in .env"
    );

  }


  const prompt = `

You are an AI E-Commerce Product Compliance Analyzer.

Analyze ONLY the product data provided below.

IMPORTANT RULES:

1. Do not invent product facts.
2. Do not invent missing values.
3. If information is unavailable, mark it as missing.
4. Separate verified data, possible issues and recommendations.
5. Do not claim legal compliance with certainty.
6. This is a preliminary compliance-readiness analysis.
7. Use only the supplied product data as evidence.
8. Be conservative when information is missing.
9. Return ONLY valid JSON matching the schema.

PRODUCT DATA:

${JSON.stringify(
  product,
  null,
  2
)}

SOURCE DATA:

${JSON.stringify(
  sourceData,
  null,
  2
)}

Analyze:

- Product identity
- Brand
- Manufacturer
- Seller
- Price
- MRP
- Description
- Quantity/unit
- Category
- Availability
- Product identifiers
- Rating/reviews
- Missing information
- Potential compliance risks
- Data quality
- Recommended actions

Calculate a compliance-readiness score from 0 to 100.

Score guidance:

90-100 = Strongly complete extracted information
75-89 = Mostly complete, minor review needed
50-74 = Important information missing
25-49 = Major information missing
0-24 = Very incomplete

Do NOT treat the score as legal certification.

`;


  const schema = {

    type:
      "object",

    properties: {

      score: {

        type:
          "integer",

        minimum:
          0,

        maximum:
          100

      },


      status: {

        type:
          "string",

        enum: [

          "GOOD",

          "NEEDS_REVIEW",

          "HIGH_RISK",

          "INCOMPLETE"

        ]

      },


      summary: {

        type:
          "string"

      },


      productIdentity: {

        type:
          "object",

        properties: {

          verified: {

            type:
              "boolean"

          },

          confidence: {

            type:
              "integer",

            minimum:
              0,

            maximum:
              100

          },

          notes: {

            type:
              "string"

          }

        },

        required: [

          "verified",

          "confidence",

          "notes"

        ]

      },


      checks: {

        type:
          "array",

        items: {

          type:
            "object",

          properties: {

            field: {

              type:
                "string"

            },

            status: {

              type:
                "string",

              enum: [

                "PASS",

                "MISSING",

                "REVIEW"

              ]

            },

            evidence: {

              type:
                "string"

            },

            recommendation: {

              type:
                "string"

            }

          },

          required: [

            "field",

            "status",

            "evidence",

            "recommendation"

          ]

        }

      },


      missingFields: {

        type:
          "array",

        items: {

          type:
            "string"

        }

      },


      risks: {

        type:
          "array",

        items: {

          type:
            "object",

          properties: {

            severity: {

              type:
                "string",

              enum: [

                "LOW",

                "MEDIUM",

                "HIGH"

              ]

            },

            issue: {

              type:
                "string"

            },

            evidence: {

              type:
                "string"

            },

            action: {

              type:
                "string"

            }

          },

          required: [

            "severity",

            "issue",

            "evidence",

            "action"

          ]

        }

      },


      recommendations: {

        type:
          "array",

        items: {

          type:
            "string"

        }

      }

    },


    required: [

      "score",

      "status",

      "summary",

      "productIdentity",

      "checks",

      "missingFields",

      "risks",

      "recommendations"

    ]

  };


  const response =
    await fetch(

      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,

      {

        method:
          "POST",

        headers: {

          "Content-Type":
            "application/json",

          "x-goog-api-key":
            apiKey

        },

        body:
          JSON.stringify({

            contents: [

              {

                parts: [

                  {

                    text:
                      prompt

                  }

                ]

              }

            ],

            generationConfig: {

              temperature:
                0.1,

              responseMimeType:
                "application/json",

              responseSchema:
                schema

            }

          }),

        signal:
          AbortSignal.timeout(
            60000
          )

      }

    );


  const result =
    await response.json();


  if (!response.ok) {

    console.error(
      "GEMINI ERROR:",
      JSON.stringify(
        result,
        null,
        2
      )
    );


    throw new Error(
      result?.error?.message ||
      `Gemini API failed with HTTP ${response.status}`
    );

  }


  const text =
    result
      ?.candidates?.[0]
      ?.content?.parts?.[0]
      ?.text;


  if (!text) {

    throw new Error(
      "Gemini returned empty analysis."
    );

  }


  let analysis;


  try {

    analysis =
      JSON.parse(
        text
      );

  } catch {

    throw new Error(
      "Gemini returned invalid JSON."
    );

  }


  return {

    model,

    analysis

  };

}


// ======================================================
// HOME
// ======================================================

app.get(
  "/",
  (req, res) => {

    res.sendFile(
      path.join(
        __dirname,
        "public",
        "index.html"
      )
    );

  }
);


// ======================================================
// HEALTH
// ======================================================

app.get(
  "/health",
  (req, res) => {

    res.json({

      success:
        true,

      server:
        "fetch-server",

      status:
        "running",

      service:
        "URL Fetch + Product Extraction + AI Analyzer",

      ai:
        process.env.GEMINI_API_KEY
          ? "configured"
          : "not-configured",

      model:
        process.env.GEMINI_MODEL ||
        "gemini-2.5-flash",

      supported: [

        "Amazon",

        "Flipkart",

        "Generic"

      ]

    });

  }
);


// ======================================================
// FETCH PRODUCT
// ======================================================

app.post(
  "/fetch",
  async (req, res) => {

    try {

      let {
        url
      } = req.body;


      if (
        typeof url === "string"
      ) {

        url =
          url
            .trim()
            .replace(
              /^["']|["']$/g,
              ""
            );

      }


      const verification =
        verifyUrl(
          url
        );


      if (
        !verification.valid
      ) {

        return res
          .status(400)
          .json({

            success:
              false,

            message:
              verification.message

          });

      }


      const verifiedUrl =
        verification.url;


      console.log("");

      console.log(
        "=========================================="
      );

      console.log(
        "NEW FETCH REQUEST"
      );

      console.log(
        "URL:",
        verifiedUrl
      );

      console.log(
        "PLATFORM:",
        getPlatform(
          verifiedUrl
        )
      );

      console.log(
        "=========================================="
      );


      const result =
        await hybridFetch(
          verifiedUrl
        );


      const {

        fetchResult,

        parsed,

        extractionMethod

      } = result;


      if (
        !parsed?.product
      ) {

        return res
          .status(422)
          .json({

            success:
              false,

            message:
              "Page fetched successfully, but product information could not be extracted.",

            requestedUrl:
              verifiedUrl,

            finalUrl:
              fetchResult.finalUrl,

            status:
              fetchResult.status,

            extractionMethod,

            page:
              parsed.page

          });

      }


      return res.json({

        success:
          true,

        requestedUrl:
          verifiedUrl,

        finalUrl:
          fetchResult.finalUrl,

        status:
          fetchResult.status,

        contentType:
          fetchResult.contentType,

        platform:
          parsed.platform,

        extractionMethod,

        page:
          parsed.page,

        product:
          parsed.product,

        htmlLength:
          fetchResult.html.length

      });


    } catch(error) {

      console.error(
        "FETCH SERVER ERROR:",
        error
      );


      return res
        .status(500)
        .json({

          success:
            false,

          message:
            "Fetch server failed.",

          error:
            error.message

        });

    }

  }
);


// ======================================================
// AI ANALYZE
// ======================================================

app.post(
  "/analyze",
  async (req, res) => {

    try {

      const {

        product,

        source

      } = req.body;


      if (
        !product ||
        typeof product !== "object"
      ) {

        return res
          .status(400)
          .json({

            success:
              false,

            message:
              "Product data is required."

          });

      }


      console.log("");

      console.log(
        "=========================================="
      );

      console.log(
        "AI ANALYZER REQUEST"
      );

      console.log(
        "PRODUCT:",
        product.name ||
        "Unknown"
      );

      console.log(
        "=========================================="
      );


      const result =
        await analyzeProductWithAI(
          product,
          source || {}
        );


      return res.json({

        success:
          true,

        analyzer:
          "gemini",

        model:
          result.model,

        analysis:
          result.analysis

      });


    } catch(error) {

      console.error(
        "AI ANALYZER ERROR:",
        error.message
      );


      return res
        .status(500)
        .json({

          success:
            false,

          message:
            "AI analysis failed.",

          error:
            error.message

        });

    }

  }
);


// ======================================================
// 404
// ======================================================

app.use(
  (req, res) => {

    res
      .status(404)
      .json({

        success:
          false,

        message:
          "Endpoint not found.",

        availableEndpoints: [

          "GET /",

          "GET /health",

          "POST /fetch",

          "POST /analyze"

        ]

      });

  }
);

// ======================================================
// REAL PRODUCT SCAN
// FETCH -> PRINT DATA -> AI ANALYZE -> PRINT RESULT
// ======================================================

app.post("/scan", async (req, res) => {

  try {

    let { url } = req.body;

    if (typeof url === "string") {
      url = url
        .trim()
        .replace(/^["']|["']$/g, "");
    }

    // --------------------------------------------------
    // 1. VERIFY URL
    // --------------------------------------------------

    const verification = verifyUrl(url);

    if (!verification.valid) {

      return res.status(400).json({
        success: false,
        message: verification.message
      });

    }

    const verifiedUrl = verification.url;

    console.log("");
    console.log("==========================================");
    console.log("          REAL PRODUCT SCAN");
    console.log("==========================================");
    console.log("URL:", verifiedUrl);
    console.log("Platform:", getPlatform(verifiedUrl));
    console.log("==========================================");


    // --------------------------------------------------
    // 2. REAL FETCH
    // --------------------------------------------------

    console.log("");
    console.log("FETCHING REAL PRODUCT...");

    const fetchResult =
      await hybridFetch(verifiedUrl);


    const product =
      fetchResult.parsed?.product;


    if (!product) {

      console.log("");
      console.log("❌ PRODUCT DATA NOT FOUND");

      return res.status(422).json({

        success: false,

        message:
          "Product data could not be extracted.",

        requestedUrl:
          verifiedUrl,

        finalUrl:
          fetchResult.fetchResult.finalUrl,

        extractionMethod:
          fetchResult.extractionMethod

      });

    }


    // --------------------------------------------------
    // 3. PRINT REAL FETCHED DATA
    // --------------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("       REAL FETCHED PRODUCT DATA");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        product,
        null,
        2
      )
    );

    console.log("==========================================");


    // --------------------------------------------------
    // 4. PREPARE ALL SOURCE DATA
    // --------------------------------------------------

    const sourceData = {

      requestedUrl:
        verifiedUrl,

      finalUrl:
        fetchResult.fetchResult.finalUrl,

      status:
        fetchResult.fetchResult.status,

      contentType:
        fetchResult.fetchResult.contentType,

      platform:
        fetchResult.parsed.platform,

      extractionMethod:
        fetchResult.extractionMethod,

      page:
        fetchResult.parsed.page,

      htmlLength:
        fetchResult.fetchResult.html.length

    };


    // --------------------------------------------------
    // 5. SEND SAME REAL DATA TO GEMINI
    // --------------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("       SENDING DATA TO GEMINI");
    console.log("==========================================");


    const aiResult =
      await analyzeProductWithAI(
        product,
        sourceData
      );


    // --------------------------------------------------
    // 6. PRINT AI RESULT
    // --------------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("          AI ANALYSIS RESULT");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        aiResult.analysis,
        null,
        2
      )
    );

    console.log("==========================================");


    // --------------------------------------------------
    // 7. FINAL RESPONSE
    // --------------------------------------------------

    return res.json({

      success: true,

      requestedUrl:
        verifiedUrl,

      finalUrl:
        fetchResult.fetchResult.finalUrl,

      platform:
        fetchResult.parsed.platform,

      extractionMethod:
        fetchResult.extractionMethod,

      product:
        product,

      source:
        sourceData,

      analysis:
        aiResult.analysis,

      model:
        aiResult.model

    });


  } catch (error) {

    console.error("");
    console.error(
      "❌ SCAN ERROR:",
      error.message
    );

    return res.status(500).json({

      success: false,

      message:
        "Product scan failed.",

      error:
        error.message

    });

  }

});

// ======================================================
// REAL PRODUCT SCAN
// FETCH -> PRINT -> AI ANALYZE
// ======================================================

app.post("/scan", async (req, res) => {

  try {

    let { url } = req.body;

    if (typeof url === "string") {
      url = url
        .trim()
        .replace(/^["']|["']$/g, "");
    }

    const verification = verifyUrl(url);

    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: verification.message
      });
    }

    const verifiedUrl = verification.url;

    console.log("");
    console.log("==========================================");
    console.log("          REAL PRODUCT SCAN");
    console.log("==========================================");
    console.log("URL:", verifiedUrl);
    console.log("Platform:", getPlatform(verifiedUrl));
    console.log("==========================================");


    // 1. REAL FETCH
    console.log("");
    console.log("FETCHING REAL PRODUCT...");

    const fetchResult =
      await hybridFetch(verifiedUrl);

    const product =
      fetchResult.parsed?.product;


    if (!product) {

      console.log("❌ PRODUCT DATA NOT FOUND");

      return res.status(422).json({
        success: false,
        message:
          "Product data could not be extracted.",
        requestedUrl:
          verifiedUrl,
        finalUrl:
          fetchResult.fetchResult.finalUrl,
        extractionMethod:
          fetchResult.extractionMethod
      });

    }


    // 2. PRINT REAL DATA
    console.log("");
    console.log("==========================================");
    console.log("       REAL FETCHED PRODUCT DATA");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        product,
        null,
        2
      )
    );

    console.log("==========================================");


    // 3. SOURCE DATA
    const sourceData = {

      requestedUrl:
        verifiedUrl,

      finalUrl:
        fetchResult.fetchResult.finalUrl,

      status:
        fetchResult.fetchResult.status,

      contentType:
        fetchResult.fetchResult.contentType,

      platform:
        fetchResult.parsed.platform,

      extractionMethod:
        fetchResult.extractionMethod,

      page:
        fetchResult.parsed.page,

      htmlLength:
        fetchResult.fetchResult.html.length

    };


    // 4. SEND SAME DATA TO GEMINI
    console.log("");
    console.log("==========================================");
    console.log("       SENDING REAL DATA TO GEMINI");
    console.log("==========================================");

    const aiResult =
      await analyzeProductWithAI(
        product,
        sourceData
      );


    // 5. PRINT AI RESULT
    console.log("");
    console.log("==========================================");
    console.log("          AI ANALYSIS RESULT");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        aiResult.analysis,
        null,
        2
      )
    );

    console.log("==========================================");


    // 6. FINAL RESPONSE
    return res.json({

      success: true,

      requestedUrl:
        verifiedUrl,

      finalUrl:
        fetchResult.fetchResult.finalUrl,

      platform:
        fetchResult.parsed.platform,

      extractionMethod:
        fetchResult.extractionMethod,

      product:
        product,

      source:
        sourceData,

      analysis:
        aiResult.analysis,

      model:
        aiResult.model

    });


  } catch (error) {

    console.error("");
    console.error(
      "❌ SCAN ERROR:",
      error.message
    );

    return res.status(500).json({

      success: false,

      message:
        "Product scan failed.",

      error:
        error.message

    });

  }

});

// ======================================================
// REAL PRODUCT SCAN
// FETCH -> PRINT REAL DATA -> GEMINI ANALYZE
// ======================================================

app.post("/scan", async (req, res) => {

  try {

    let { url } = req.body;

    // -----------------------------------------------
    // VERIFY URL
    // -----------------------------------------------

    if (typeof url === "string") {
      url = url.trim();
    }

    const verification = verifyUrl(url);

    if (!verification.valid) {

      return res.status(400).json({
        success: false,
        message: verification.message
      });

    }

    const verifiedUrl = verification.url;


    console.log("");
    console.log("==========================================");
    console.log("          REAL PRODUCT SCAN");
    console.log("==========================================");
    console.log("URL:", verifiedUrl);
    console.log("Platform:", getPlatform(verifiedUrl));
    console.log("==========================================");


    // -----------------------------------------------
    // FETCH REAL PRODUCT
    // -----------------------------------------------

    console.log("");
    console.log("FETCHING REAL PRODUCT...");

    const result =
      await hybridFetch(verifiedUrl);


    const product =
      result?.parsed?.product;


    if (!product) {

      console.log("");
      console.log("❌ PRODUCT DATA NOT FOUND");

      return res.status(422).json({

        success: false,

        message:
          "Product information could not be extracted.",

        requestedUrl:
          verifiedUrl,

        finalUrl:
          result?.fetchResult?.finalUrl || null,

        extractionMethod:
          result?.extractionMethod || null

      });

    }


    // -----------------------------------------------
    // PRINT REAL FETCHED DATA
    // -----------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("       REAL FETCHED PRODUCT DATA");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        product,
        null,
        2
      )
    );

    console.log("==========================================");


    // -----------------------------------------------
    // SOURCE INFORMATION
    // -----------------------------------------------

    const sourceData = {

      requestedUrl:
        verifiedUrl,

      finalUrl:
        result.fetchResult.finalUrl,

      status:
        result.fetchResult.status,

      contentType:
        result.fetchResult.contentType,

      platform:
        result.parsed.platform,

      extractionMethod:
        result.extractionMethod,

      page:
        result.parsed.page,

      htmlLength:
        result.fetchResult.html.length

    };


    // -----------------------------------------------
    // SEND SAME REAL DATA TO GEMINI
    // -----------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("       SENDING REAL DATA TO GEMINI");
    console.log("==========================================");

    const aiResult =
      await analyzeProductWithAI(
        product,
        sourceData
      );


    // -----------------------------------------------
    // PRINT AI RESULT
    // -----------------------------------------------

    console.log("");
    console.log("==========================================");
    console.log("          AI ANALYSIS RESULT");
    console.log("==========================================");

    console.log(
      JSON.stringify(
        aiResult.analysis,
        null,
        2
      )
    );

    console.log("==========================================");


    // -----------------------------------------------
    // FINAL RESPONSE
    // -----------------------------------------------

    return res.json({

      success: true,

      requestedUrl:
        verifiedUrl,

      finalUrl:
        result.fetchResult.finalUrl,

      platform:
        result.parsed.platform,

      extractionMethod:
        result.extractionMethod,

      product:
        product,

      source:
        sourceData,

      analysis:
        aiResult.analysis,

      model:
        aiResult.model

    });


  } catch (error) {

    console.error("");
    console.error(
      "=========================================="
    );

    console.error(
      "❌ SCAN ERROR"
    );

    console.error(
      error.message
    );

    console.error(
      "=========================================="
    );


    return res.status(500).json({

      success: false,

      message:
        "Product scan failed.",

      error:
        error.message

    });

  }

});

// ======================================================
// START SERVER
// ======================================================

app.listen(
  PORT,
  () => {

    console.log("");

    console.log(
      "=========================================="
    );

    console.log(
      "     AI E-COMMERCE SERVER RUNNING"
    );

    console.log(
      "=========================================="
    );

    console.log(
      `Server  : http://localhost:${PORT}`
    );

    console.log(
      `Health  : http://localhost:${PORT}/health`
    );

    console.log(
      `Fetch   : POST http://localhost:${PORT}/fetch`
    );

    console.log(
      `Analyze : POST http://localhost:${PORT}/analyze`
    );

    console.log(
      `AI      : ${
        process.env.GEMINI_API_KEY
          ? "CONFIGURED"
          : "NOT CONFIGURED"
      }`
    );

    console.log(
      `Model   : ${
        process.env.GEMINI_MODEL ||
        "gemini-2.5-flash"
      }`
    );

    console.log(
      "=========================================="
    );

  }
);