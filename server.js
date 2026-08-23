// ======================================================
// AI E-COMMERCE SERVER
// FETCH + REVIEWS + 10-PROMPT AI ANALYSIS
// ======================================================

import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

import {
  verifyUrl,
  getPlatform,
  hybridFetch
} from "./fetch.js";

import {
  analyzeProduct
} from "./analyzer.js";

// ======================================================
// ENV
// ======================================================

dotenv.config();

// ======================================================
// APP
// ======================================================

const app = express();

const PORT =
  Number(process.env.PORT) || 4000;

const __filename =
  fileURLToPath(import.meta.url);

const __dirname =
  path.dirname(__filename);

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
    path.join(
      __dirname,
      "public"
    )
  )
);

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

      success: true,

      server:
        "fetch-server",

      status:
        "running",

      service:
        "URL Fetch + Product Extraction + Review Analysis + AI Analyzer",

      ai:
        process.env.GEMINI_API_KEY
          ? "configured"
          : "not-configured",

      model:
        process.env.GEMINI_MODEL ||
        "gemini-3.6-flash",

      supported: [
        "Amazon",
        "Flipkart",
        "Generic"
      ]

    });

  }
);

// ======================================================
// FETCH ONLY
// ======================================================

app.post(
  "/fetch",
  async (req, res) => {

    try {

      const {
        url
      } = req.body;

      const verification =
        verifyUrl(url);

      if (
        !verification.valid
      ) {

        return res
          .status(400)
          .json({

            success: false,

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
        "REAL FETCH REQUEST"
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

      if (
        !result.parsed?.product
      ) {

        return res
          .status(422)
          .json({

            success: false,

            message:
              "Product data could not be extracted.",

            requestedUrl:
              verifiedUrl,

            finalUrl:
              result.fetchResult.finalUrl,

            extractionMethod:
              result.extractionMethod,

            page:
              result.parsed.page

          });

      }

      return res.json({

        success: true,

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

        product:
          result.parsed.product,

        reviews:
          result.parsed.reviews || {
            available: false,
            status: "NOT_AVAILABLE",
            sampleSize: 0,
            items: []
          },

        htmlLength:
          result.fetchResult.html.length

      });

    } catch (error) {

      console.error(
        "FETCH ERROR:",
        error.message
      );

      return res
        .status(500)
        .json({

          success: false,

          message:
            "Fetch failed.",

          error:
            error.message

        });

    }

  }
);

// ======================================================
// AI ANALYZE ONLY
// ======================================================

app.post(
  "/analyze",
  async (req, res) => {

    try {

      const {
        product,
        reviews
      } = req.body;

      if (
        !product ||
        typeof product !== "object"
      ) {

        return res
          .status(400)
          .json({

            success: false,

            message:
              "Product data is required."

          });

      }

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "10-PROMPT AI ANALYZER"
      );
      console.log(
        "PRODUCT:",
        product.name ||
        "Unknown"
      );
      console.log(
        "=========================================="
      );

      const analysis =
        await analyzeProduct(
          product,
          reviews || null
        );

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "AI ANALYSIS COMPLETE"
      );
      console.log(
        "=========================================="
      );

      console.log(
        JSON.stringify(
          analysis,
          null,
          2
        )
      );

      return res.json({

        success: true,

        analyzer:
          "gemini",

        model:
          process.env.GEMINI_MODEL ||
          "gemini-3.6-flash",

        analysis

      });

    } catch (error) {

      console.error(
        "AI ANALYZER ERROR:",
        error.message
      );

      return res
        .status(500)
        .json({

          success: false,

          message:
            "AI analysis failed.",

          error:
            error.message

        });

    }

  }
);

// ======================================================
// REAL SCAN
// URL
// ↓
// FETCH
// ↓
// PRODUCT
// ↓
// REVIEWS
// ↓
// 10 AI PROMPTS
// ↓
// FINAL SCORE
// ======================================================

app.post(
  "/scan",
  async (req, res) => {

    try {

      const {
        url
      } = req.body;

      // ------------------------------------------------
      // VERIFY URL
      // ------------------------------------------------

      const verification =
        verifyUrl(url);

      if (
        !verification.valid
      ) {

        return res
          .status(400)
          .json({

            success: false,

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
        "          REAL PRODUCT SCAN"
      );
      console.log(
        "=========================================="
      );

      console.log(
        "URL:",
        verifiedUrl
      );

      console.log(
        "Platform:",
        getPlatform(
          verifiedUrl
        )
      );

      // ------------------------------------------------
      // REAL FETCH
      // ------------------------------------------------

      console.log("");
      console.log(
        "FETCHING REAL PRODUCT..."
      );

      const fetchResult =
        await hybridFetch(
          verifiedUrl
        );

      const product =
        fetchResult
          ?.parsed
          ?.product;

      const reviews =
        fetchResult
          ?.parsed
          ?.reviews || {
            available: false,
            status:
              "NOT_AVAILABLE",
            sampleSize: 0,
            totalFound: 0,
            items: []
          };

      if (!product) {

        return res
          .status(422)
          .json({

            success: false,

            message:
              "Product data could not be extracted.",

            requestedUrl:
              verifiedUrl,

            finalUrl:
              fetchResult
                ?.fetchResult
                ?.finalUrl || null,

            extractionMethod:
              fetchResult
                ?.extractionMethod || null

          });

      }

      // ------------------------------------------------
      // PRINT PRODUCT
      // ------------------------------------------------

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "       REAL FETCHED PRODUCT DATA"
      );
      console.log(
        "=========================================="
      );

      console.log(
        JSON.stringify(
          product,
          null,
          2
        )
      );

      // ------------------------------------------------
      // PRINT REVIEWS
      // ------------------------------------------------

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "       REAL CUSTOMER REVIEW DATA"
      );
      console.log(
        "=========================================="
      );

      console.log(
        JSON.stringify(
          reviews,
          null,
          2
        )
      );

      // ------------------------------------------------
      // SOURCE
      // ------------------------------------------------

      const sourceData = {

        requestedUrl:
          verifiedUrl,

        finalUrl:
          fetchResult
            .fetchResult
            .finalUrl,

        status:
          fetchResult
            .fetchResult
            .status,

        contentType:
          fetchResult
            .fetchResult
            .contentType,

        platform:
          fetchResult
            .parsed
            .platform,

        extractionMethod:
          fetchResult
            .extractionMethod,

        page:
          fetchResult
            .parsed
            .page,

        htmlLength:
          fetchResult
            .fetchResult
            .html
            .length

      };

      // ------------------------------------------------
      // AI
      // ------------------------------------------------

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "     SENDING REAL DATA TO GEMINI"
      );
      console.log(
        "=========================================="
      );

      const aiResult =
        await analyzeProduct(
          product,
          reviews
        );

      // ------------------------------------------------
      // PRINT FINAL AI
      // ------------------------------------------------

      console.log("");
      console.log(
        "=========================================="
      );
      console.log(
        "       10-PROMPT AI RESULT"
      );
      console.log(
        "=========================================="
      );

      console.log(
        JSON.stringify(
          aiResult,
          null,
          2
        )
      );

      console.log(
        "=========================================="
      );

      // ------------------------------------------------
      // FINAL RESPONSE
      // ------------------------------------------------

      return res.json({

        success: true,

        requestedUrl:
          verifiedUrl,

        finalUrl:
          fetchResult
            .fetchResult
            .finalUrl,

        platform:
          fetchResult
            .parsed
            .platform,

        extractionMethod:
          fetchResult
            .extractionMethod,

        product,

        reviews,

        source:
          sourceData,

        analysis:
          aiResult,

        model:
          process.env.GEMINI_MODEL ||
          "gemini-3.6-flash"

      });

    } catch (error) {

      console.error("");
      console.error(
        "=========================================="
      );

      console.error(
        "SCAN ERROR"
      );

      console.error(
        error.message
      );

      console.error(
        error.stack
      );

      console.error(
        "=========================================="
      );

      return res
        .status(500)
        .json({

          success: false,

          message:
            "Product scan failed.",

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

        success: false,

        message:
          "Endpoint not found.",

        availableEndpoints: [

          "GET /",

          "GET /health",

          "POST /fetch",

          "POST /analyze",

          "POST /scan"

        ]

      });

  }
);

// ======================================================
// START
// ======================================================


app.listen(PORT, "0.0.0.0", () => {

  console.log("");

  console.log(
    "=========================================="
  );

  console.log(
    "       AI E-COMMERCE SERVER RUNNING"
  );

  console.log(
    "=========================================="
  );

  console.log(
    `Server  : http://0.0.0.0:${PORT}`
  );

  console.log(
    `Health  : http://0.0.0.0:${PORT}/health`
  );

  console.log(
    `Fetch   : POST http://0.0.0.0:${PORT}/fetch`
  );

  console.log(
    `Analyze : POST http://0.0.0.0:${PORT}/analyze`
  );

  console.log(
    `Scan    : POST http://0.0.0.0:${PORT}/scan`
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
      "gemini-3.6-flash"
    }`
  );

  console.log(
    "=========================================="
  );

});