// ======================================================
// AI ANALYZER
// 10 EVIDENCE-BASED ANALYSES
// NO FABRICATED DATA
// ======================================================

function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY;
}
const GEMINI_MODEL =
  process.env.GEMINI_MODEL ||
  "gemini-3.6-flash";

const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// ======================================================
// HELPERS
// ======================================================

function safe(value) {
  return (
    value !== undefined &&
    value !== null &&
    value !== ""
  );
}

function clamp(value, min = 0, max = 100) {
  const n = Number(value);

  if (!Number.isFinite(n)) {
    return null;
  }

  return Math.max(
    min,
    Math.min(max, n)
  );
}

function jsonText(value) {
  return JSON.stringify(
    value,
    null,
    2
  );
}

function extractJson(text) {
  if (!text) {
    throw new Error(
      "Gemini returned empty response."
    );
  }

  let cleaned =
    String(text)
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

  try {
    return JSON.parse(cleaned);
  } catch {}

  const start =
    cleaned.indexOf("{");

  const end =
    cleaned.lastIndexOf("}");

  if (
    start !== -1 &&
    end !== -1 &&
    end > start
  ) {
    try {
      return JSON.parse(
        cleaned.slice(
          start,
          end + 1
        )
      );
    } catch {}
  }

  throw new Error(
    "Gemini returned invalid JSON."
  );
}

// ======================================================
// GEMINI CALL
// ======================================================

async function askGemini(
  systemInstruction,
  data
) {

  const GEMINI_API_KEY = getGeminiApiKey();

  if (!GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is not configured."
    );
  }

  const prompt = `
You are an evidence-based e-commerce compliance analyzer.

STRICT RULES:

1. Use ONLY the supplied product/review data.
2. NEVER invent product facts.
3. NEVER invent customer reviews.
4. NEVER assume a missing field has a value.
5. Missing information must be reported as MISSING or NOT_AVAILABLE.
6. Do not treat an AI assumption as factual evidence.
7. If a claim cannot be verified from the supplied data, explicitly say it is UNVERIFIED.
8. Return ONLY valid JSON.
9. Do not use markdown.
10. Evidence must point to supplied data.
11. Separate observed facts from recommendations.
12. Do not make legal conclusions beyond the supplied evidence.

TASK:

${systemInstruction}

SUPPLIED DATA:

${jsonText(data)}
`;

  const response =
    await fetch(
      GEMINI_URL,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",

          "x-goog-api-key":
            GEMINI_API_KEY
        },

        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ],

          generationConfig: {
            temperature: 0.1,

            responseMimeType:
              "application/json"
          }
        }),

        signal:
          AbortSignal.timeout(
            60000
          )
      }
    );

  const raw =
    await response.text();

  if (!response.ok) {

    let message =
      `Gemini HTTP ${response.status}`;

    try {

      const error =
        JSON.parse(raw);

      message =
        error?.error?.message ||
        message;

    } catch {}

    throw new Error(
      message
    );
  }

  let result;

  try {
    result =
      JSON.parse(raw);
  } catch {
    throw new Error(
      "Gemini returned invalid HTTP JSON."
    );
  }

  const text =
    result
      ?.candidates?.[0]
      ?.content?.parts
      ?.map(
        part => part.text || ""
      )
      .join("")
      .trim();

  return extractJson(text);
}

// ======================================================
// PROMPT 1
// PRODUCT VERIFICATION
// ======================================================

async function prompt1ProductVerification(
  product
) {

  return askGemini(
    `
Analyze product identity only.

Check available:
- name
- brand
- model
- SKU
- GTIN
- category
- color
- manufacturer
- seller

Do NOT use outside knowledge to decide whether the product actually exists.

Return:

{
  "verified": true/false,
  "confidence": 0-100,
  "checks": [
    {
      "field": "...",
      "status": "PASS|MISSING|UNVERIFIED",
      "evidence": "...",
      "recommendation": "..."
    }
  ],
  "notes": []
}
`,
    {
      product
    }
  );
}

// ======================================================
// PROMPT 2
// MISSING DATA
// ======================================================

async function prompt2MissingData(
  product
) {

  return askGemini(
    `
Identify missing or unusable product listing fields.

Do not call something missing if a valid value exists.

Return:

{
  "missingFields": [],
  "importantMissingFields": [],
  "completenessScore": 0-100,
  "evidence": [],
  "recommendations": []
}
`,
    {
      product
    }
  );
}

// ======================================================
// PROMPT 3
// RISK ANALYSIS
// ======================================================

async function prompt3RiskAnalysis(
  product
) {

  return askGemini(
    `
Identify risks visible from the supplied listing data.

Allowed risk categories:
- DATA_QUALITY
- MISSING_INFORMATION
- PRICE_INFORMATION
- IDENTITY
- SELLER_INFORMATION
- MANUFACTURER_INFORMATION
- DESCRIPTION
- AVAILABILITY

Do not invent external facts.

Return:

{
  "overallRisk": "LOW|MEDIUM|HIGH|UNKNOWN",
  "risks": [
    {
      "category": "...",
      "severity": "LOW|MEDIUM|HIGH",
      "issue": "...",
      "evidence": "...",
      "action": "..."
    }
  ]
}
`,
    {
      product
    }
  );
}

// ======================================================
// PROMPT 4
// LISTING QUALITY
// ======================================================

async function prompt4ListingQuality(
  product
) {

  return askGemini(
    `
Evaluate the quality and completeness of the product listing.

Check:
- title
- description
- images
- price
- MRP
- availability
- brand
- model
- seller
- manufacturer
- identifiers

Return:

{
  "score": 0-100,
  "strengths": [],
  "weaknesses": [],
  "checks": [],
  "recommendations": []
}
`,
    {
      product
    }
  );
}

// ======================================================
// REVIEW DATA NORMALIZATION
// ======================================================

function reviewDataForAI(
  reviews
) {

  if (
    !reviews ||
    reviews.available !== true ||
    !Array.isArray(
      reviews.items
    ) ||
    reviews.items.length === 0
  ) {

    return {
      available: false,
      status: "NOT_AVAILABLE",
      sampleSize: 0,
      totalFound:
        reviews?.totalFound ||
        0,
      items: []
    };
  }

  return {

    available: true,

    status: "AVAILABLE",

    sampleSize:
      reviews.items.length,

    totalFound:
      reviews.totalFound ||
      reviews.items.length,

    items:
      reviews.items.map(
        review => ({
          rating:
            safe(review.rating)
              ? review.rating
              : null,

          title:
            safe(review.title)
              ? review.title
              : null,

          text:
            safe(review.text)
              ? review.text
              : null,

          author:
            safe(review.author)
              ? review.author
              : null,

          date:
            safe(review.date)
              ? review.date
              : null,

          verified:
            safe(review.verified)
              ? review.verified
              : null
        })
      )
  };
}

// ======================================================
// PROMPT 5
// REVIEW SENTIMENT
// ======================================================

async function prompt5ReviewSentiment(
  reviews
) {

  const data =
    reviewDataForAI(
      reviews
    );

  if (!data.available) {

    return {
      available: false,
      status: "NOT_AVAILABLE",
      reason:
        "Actual review text was not available from the fetched page.",
      sampleSize: 0
    };
  }

  return askGemini(
    `
Analyze ONLY the supplied customer review texts.

Calculate:
- positive
- neutral
- negative
- mixed

Use percentages that total 100.

Do not infer sentiment from review count alone.

Return:

{
  "available": true,
  "sampleSize": 0,
  "sentiment": {
    "positivePercent": 0,
    "neutralPercent": 0,
    "negativePercent": 0,
    "mixedPercent": 0
  },
  "evidence": [],
  "confidence": 0-100
}
`,
    {
      reviews: data
    }
  );
}

// ======================================================
// PROMPT 6
// REVIEW COMPLAINTS
// ======================================================

async function prompt6ReviewComplaints(
  reviews
) {

  const data =
    reviewDataForAI(
      reviews
    );

  if (!data.available) {

    return {
      available: false,
      status: "NOT_AVAILABLE",
      reason:
        "Actual review text was not available.",
      complaints: []
    };
  }

  return askGemini(
    `
Extract recurring customer complaints ONLY from supplied review text.

Do not create complaints that are not present.

Return:

{
  "available": true,
  "complaints": [
    {
      "issue": "...",
      "frequencyInSample": 0,
      "severity": "LOW|MEDIUM|HIGH",
      "evidence": []
    }
  ]
}
`,
    {
      reviews: data
    }
  );
}

// ======================================================
// PROMPT 7
// REVIEW PATTERNS
// ======================================================

async function prompt7ReviewPatterns(
  reviews
) {

  const data =
    reviewDataForAI(
      reviews
    );

  if (!data.available) {

    return {
      available: false,
      status: "NOT_AVAILABLE",
      reason:
        "Actual review text was not available.",
      patterns: []
    };
  }

  return askGemini(
    `
Find repeated patterns in the supplied customer reviews.

Look for:
- repeated positive themes
- repeated negative themes
- recurring product issues
- recurring service issues
- unusual repeated wording

Do NOT declare reviews fake merely because wording is similar.

Return:

{
  "available": true,
  "patterns": [
    {
      "type": "POSITIVE|NEGATIVE|SERVICE|PRODUCT|WORDING",
      "pattern": "...",
      "frequencyInSample": 0,
      "evidence": []
    }
  ],
  "authenticityStatus": "NO_CONCLUSION|POTENTIAL_PATTERN",
  "confidence": 0-100
}
`,
    {
      reviews: data
    }
  );
}

// ======================================================
// PROMPT 8
// STRENGTHS / WEAKNESSES
// ======================================================

async function prompt8StrengthsWeaknesses(
  product,
  reviews
) {

  const reviewData =
    reviewDataForAI(
      reviews
    );

  return askGemini(
    `
Identify product strengths and weaknesses.

Use product listing data as the primary source.

If reviews are available, use them only as supporting evidence.

If reviews are unavailable, explicitly state that review evidence is unavailable.

Return:

{
  "strengths": [
    {
      "point": "...",
      "evidence": "PRODUCT|REVIEW|BOTH"
    }
  ],
  "weaknesses": [
    {
      "point": "...",
      "evidence": "PRODUCT|REVIEW|BOTH"
    }
  ]
}
`,
    {
      product,
      reviews: reviewData
    }
  );
}

// ======================================================
// PROMPT 9
// CUSTOMER EXPERIENCE
// ======================================================

async function prompt9CustomerExperience(
  product,
  reviews
) {

  const reviewData =
    reviewDataForAI(
      reviews
    );

  if (!reviewData.available) {

    return {
      available: false,
      status: "NOT_AVAILABLE",
      score: null,
      reason:
        "Customer review text was not available."
    };
  }

  return askGemini(
    `
Evaluate customer experience ONLY from supplied review evidence.

Consider:
- sentiment
- recurring complaints
- recurring positive themes
- product issues
- service issues

Do not use the star rating alone as proof.

Return:

{
  "available": true,
  "score": 0-100,
  "overall": "POSITIVE|MIXED|NEGATIVE|UNKNOWN",
  "strengths": [],
  "concerns": [],
  "evidence": [],
  "confidence": 0-100
}
`,
    {
      product,
      reviews: reviewData
    }
  );
}

// ======================================================
// PROMPT 10
// FINAL EVIDENCE REPORT
// ======================================================

async function prompt10FinalEvidenceReport(
  data
) {

  return askGemini(
    `
Create the final evidence report using ONLY outputs from the previous analyses.

Do not introduce new facts.

Separate:
- verified observations
- missing information
- risks
- recommendations

Return:

{
  "summary": "...",
  "verifiedObservations": [],
  "missingInformation": [],
  "keyRisks": [],
  "recommendations": [],
  "humanReviewRequired": true/false,
  "confidence": 0-100
}
`,
    data
  );
}

// ======================================================
// DETERMINISTIC SCORE
// ======================================================

function scoreFromResult(
  result,
  paths
) {

  for (
    const path of paths
  ) {

    let value =
      result;

    for (
      const key of path
    ) {

      value =
        value?.[key];

    }

    const score =
      clamp(value);

    if (
      score !== null
    ) {

      return score;

    }

  }

  return null;
}

function calculateFinalScore(
  sections
) {

  const candidates = [

    {
      key:
        "productIdentity",

      score:
        scoreFromResult(
          sections.productVerification,
          [
            ["confidence"],
            ["score"]
          ]
        ),

      weight: 15
    },

    {
      key:
        "dataCompleteness",

      score:
        scoreFromResult(
          sections.missingData,
          [
            ["completenessScore"],
            ["score"]
          ]
        ),

      weight: 15
    },

    {
      key:
        "listingQuality",

      score:
        scoreFromResult(
          sections.listingQuality,
          [
            ["score"]
          ]
        ),

      weight: 15
    },

    {
      key:
        "complianceRisk",

      score:
        riskScore(
          sections.riskAnalysis
        ),

      weight: 25
    },

    {
      key:
        "customerExperience",

      score:
        scoreFromResult(
          sections.customerExperience,
          [
            ["score"]
          ]
        ),

      weight: 15
    },

    {
      key:
        "dataConfidence",

      score:
        scoreFromResult(
          sections.finalReport,
          [
            ["confidence"]
          ]
        ),

      weight: 15
    }

  ];

  const available =
    candidates.filter(
      item =>
        item.score !== null
    );

  if (
    available.length === 0
  ) {

    return {
      final: null,
      status:
        "INSUFFICIENT_DATA",
      sections: Object.fromEntries(
        candidates.map(
          item => [
            item.key,
            null
          ]
        )
      )
    };
  }

  const totalWeight =
    available.reduce(
      (
        sum,
        item
      ) =>
        sum + item.weight,
      0
    );

  const weighted =
    available.reduce(
      (
        sum,
        item
      ) =>
        sum +
        (
          item.score *
          item.weight
        ),
      0
    );

  const final =
    Math.round(
      weighted /
      totalWeight
    );

  let status;

  if (final >= 90) {
    status = "EXCELLENT";
  } else if (final >= 80) {
    status = "GOOD";
  } else if (final >= 70) {
    status = "REVIEW";
  } else if (final >= 50) {
    status = "NEEDS_REVIEW";
  } else {
    status = "HIGH_REVIEW_PRIORITY";
  }

  return {

    final,

    status,

    sections:
      Object.fromEntries(
        candidates.map(
          item => [
            item.key,
            item.score
          ]
        )
      ),

    weightsUsed:
      Object.fromEntries(
        available.map(
          item => [
            item.key,
            item.weight
          ]
        )
      ),

    scoringNote:
      "Only sections with available evidence were included in the weighted score."

  };
}

function riskScore(
  result
) {

  const risk =
    result?.overallRisk;

  if (
    risk === "LOW"
  ) {
    return 100;
  }

  if (
    risk === "MEDIUM"
  ) {
    return 70;
  }

  if (
    risk === "HIGH"
  ) {
    return 40;
  }

  return null;
}

// ======================================================
// MAIN ANALYZER
// ======================================================

async function analyzeProduct(
  product,
  reviews = null
) {

  if (!product) {

    throw new Error(
      "Product data is required for AI analysis."
    );

  }

  console.log("");
  console.log(
    "=========================================="
  );
  console.log(
    "AI ANALYZER - 10 PROMPTS"
  );
  console.log(
    "=========================================="
  );

  const output = {

    prompt1_productVerification:
      null,

    prompt2_missingData:
      null,

    prompt3_riskAnalysis:
      null,

    prompt4_listingQuality:
      null,

    prompt5_reviewSentiment:
      null,

    prompt6_reviewComplaints:
      null,

    prompt7_reviewPatterns:
      null,

    prompt8_strengthsWeaknesses:
      null,

    prompt9_customerExperience:
      null,

    prompt10_finalEvidenceReport:
      null,

    scores:
      null

  };

  // ----------------------------------------------------
  // PROMPT 1
  // ----------------------------------------------------

  console.log(
    "Running Prompt 1..."
  );

  output
    .prompt1_productVerification =
      await prompt1ProductVerification(
        product
      );

  // ----------------------------------------------------
  // PROMPT 2
  // ----------------------------------------------------

  console.log(
    "Running Prompt 2..."
  );

  output
    .prompt2_missingData =
      await prompt2MissingData(
        product
      );

  // ----------------------------------------------------
  // PROMPT 3
  // ----------------------------------------------------

  console.log(
    "Running Prompt 3..."
  );

  output
    .prompt3_riskAnalysis =
      await prompt3RiskAnalysis(
        product
      );

  // ----------------------------------------------------
  // PROMPT 4
  // ----------------------------------------------------

  console.log(
    "Running Prompt 4..."
  );

  output
    .prompt4_listingQuality =
      await prompt4ListingQuality(
        product
      );

  // ----------------------------------------------------
  // PROMPT 5
  // ----------------------------------------------------

  console.log(
    "Running Prompt 5..."
  );

  output
    .prompt5_reviewSentiment =
      await prompt5ReviewSentiment(
        reviews
      );

  // ----------------------------------------------------
  // PROMPT 6
  // ----------------------------------------------------

  console.log(
    "Running Prompt 6..."
  );

  output
    .prompt6_reviewComplaints =
      await prompt6ReviewComplaints(
        reviews
      );

  // ----------------------------------------------------
  // PROMPT 7
  // ----------------------------------------------------

  console.log(
    "Running Prompt 7..."
  );

  output
    .prompt7_reviewPatterns =
      await prompt7ReviewPatterns(
        reviews
      );

  // ----------------------------------------------------
  // PROMPT 8
  // ----------------------------------------------------

  console.log(
    "Running Prompt 8..."
  );

  output
    .prompt8_strengthsWeaknesses =
      await prompt8StrengthsWeaknesses(
        product,
        reviews
      );

  // ----------------------------------------------------
  // PROMPT 9
  // ----------------------------------------------------

  console.log(
    "Running Prompt 9..."
  );

  output
    .prompt9_customerExperience =
      await prompt9CustomerExperience(
        product,
        reviews
      );

  // ----------------------------------------------------
  // PROMPT 10
  // ----------------------------------------------------

  console.log(
    "Running Prompt 10..."
  );

  output
    .prompt10_finalEvidenceReport =
      await prompt10FinalEvidenceReport(
        {
          product,

          reviews:
            reviewDataForAI(
              reviews
            ),

          prompt1:
            output
              .prompt1_productVerification,

          prompt2:
            output
              .prompt2_missingData,

          prompt3:
            output
              .prompt3_riskAnalysis,

          prompt4:
            output
              .prompt4_listingQuality,

          prompt5:
            output
              .prompt5_reviewSentiment,

          prompt6:
            output
              .prompt6_reviewComplaints,

          prompt7:
            output
              .prompt7_reviewPatterns,

          prompt8:
            output
              .prompt8_strengthsWeaknesses,

          prompt9:
            output
              .prompt9_customerExperience
        }
      );

  // ----------------------------------------------------
  // FINAL SCORE
  // ----------------------------------------------------

  output.scores =
    calculateFinalScore({

      productVerification:
        output
          .prompt1_productVerification,

      missingData:
        output
          .prompt2_missingData,

      riskAnalysis:
        output
          .prompt3_riskAnalysis,

      listingQuality:
        output
          .prompt4_listingQuality,

      customerExperience:
        output
          .prompt9_customerExperience,

      finalReport:
        output
          .prompt10_finalEvidenceReport

    });

  console.log("");
  console.log(
    "=========================================="
  );
  console.log(
    "10-PROMPT ANALYSIS COMPLETE"
  );
  console.log(
    "=========================================="
  );

  console.log(
    "FINAL SCORE:",
    output.scores.final
  );

  console.log(
    "STATUS:",
    output.scores.status
  );

  return output;
}

// ======================================================
// EXPORT
// ======================================================

export {
  analyzeProduct
};
