const GEMINI_MODEL =
  process.env.GEMINI_MODEL ||
  "gemini-3.6-flash";

function getApiKey() {
  return process.env.GEMINI_API_KEY;
}

function cleanJson(text) {
  if (!text) {
    throw new Error("Gemini returned empty response.");
  }

  let value = String(text)
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(value);
  } catch {}

  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");

  if (start !== -1 && end > start) {
    return JSON.parse(
      value.slice(start, end + 1)
    );
  }

  throw new Error(
    "Gemini returned invalid JSON."
  );
}

function normalizeReviews(reviews) {
  if (
    !reviews ||
    reviews.available !== true ||
    !Array.isArray(reviews.items) ||
    reviews.items.length === 0
  ) {
    return {
      available: false,
      status: "NOT_AVAILABLE",
      sampleSize: 0,
      totalFound: reviews?.totalFound || 0,
      items: []
    };
  }

  return {
    available: true,
    status: "AVAILABLE",
    sampleSize: reviews.items.length,
    totalFound:
      reviews.totalFound ||
      reviews.items.length,
    items: reviews.items.map((r) => ({
      rating: r.rating ?? null,
      title: r.title ?? null,
      text: r.text ?? null,
      author: r.author ?? null,
      date: r.date ?? null,
      verified: r.verified ?? null
    }))
  };
}

async function analyzeProduct(
  product,
  reviews = null
) {
  const apiKey = getApiKey();

  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured."
    );
  }

  const reviewData =
    normalizeReviews(reviews);

  const prompt = `
You are an evidence-based e-commerce compliance analyzer.

IMPORTANT RULES:

1. Use ONLY the supplied product and review data.
2. NEVER invent missing product fields.
3. NEVER invent customer reviews.
4. NEVER use assumptions as factual evidence.
5. Missing information must be marked MISSING.
6. If review text is unavailable, review analyses must say NOT_AVAILABLE.
7. Do not claim a product is fake, illegal, unsafe, or non-compliant unless the supplied evidence directly supports that conclusion.
8. External facts are NOT available to you for this task.
9. Separate evidence from recommendation.
10. Return ONLY valid JSON.
11. Produce all 10 analyses in ONE response.

Analyze these 10 areas separately:

1. Product Verification
2. Missing Data
3. Risk Analysis
4. Listing Quality
5. Review Sentiment
6. Review Complaints
7. Review Pattern Analysis
8. Strengths / Weaknesses
9. Customer Experience
10. Final Evidence Report

Return EXACTLY this structure:

{
  "prompt1_productVerification": {
    "verified": false,
    "confidence": 0,
    "checks": [],
    "notes": []
  },

  "prompt2_missingData": {
    "missingFields": [],
    "importantMissingFields": [],
    "completenessScore": 0,
    "evidence": [],
    "recommendations": []
  },

  "prompt3_riskAnalysis": {
    "overallRisk": "LOW",
    "risks": []
  },

  "prompt4_listingQuality": {
    "score": 0,
    "strengths": [],
    "weaknesses": [],
    "checks": [],
    "recommendations": []
  },

  "prompt5_reviewSentiment": {
    "available": false,
    "status": "NOT_AVAILABLE",
    "sampleSize": 0,
    "sentiment": {
      "positivePercent": 0,
      "neutralPercent": 0,
      "negativePercent": 0,
      "mixedPercent": 0
    },
    "evidence": [],
    "confidence": 0
  },

  "prompt6_reviewComplaints": {
    "available": false,
    "status": "NOT_AVAILABLE",
    "complaints": []
  },

  "prompt7_reviewPatterns": {
    "available": false,
    "status": "NOT_AVAILABLE",
    "patterns": [],
    "authenticityStatus": "NO_CONCLUSION",
    "confidence": 0
  },

  "prompt8_strengthsWeaknesses": {
    "strengths": [],
    "weaknesses": []
  },

  "prompt9_customerExperience": {
    "available": false,
    "status": "NOT_AVAILABLE",
    "score": null,
    "overall": "UNKNOWN",
    "strengths": [],
    "concerns": [],
    "evidence": [],
    "confidence": 0
  },

  "prompt10_finalEvidenceReport": {
    "summary": "",
    "verifiedObservations": [],
    "missingInformation": [],
    "keyRisks": [],
    "recommendations": [],
    "humanReviewRequired": true,
    "confidence": 0
  }
}

PRODUCT DATA:
${JSON.stringify(product, null, 2)}

CUSTOMER REVIEW DATA:
${JSON.stringify(reviewData, null, 2)}
`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",

      headers: {
        "Content-Type":
          "application/json",
        "x-goog-api-key":
          apiKey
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
        AbortSignal.timeout(120000)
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

    throw new Error(message);
  }

  const result =
    JSON.parse(raw);

  const text =
    result?.candidates?.[0]
      ?.content?.parts
      ?.map(
        (p) => p.text || ""
      )
      .join("")
      .trim();

  const analysis =
    cleanJson(text);

  const score =
    calculateFinalScore(
      analysis
    );

  return {
    ...analysis,

    scores: score,

    model: GEMINI_MODEL
  };
}

function getScore(value) {
  const n = Number(value);

  if (
    !Number.isFinite(n)
  ) {
    return null;
  }

  return Math.max(
    0,
    Math.min(100, n)
  );
}

function calculateFinalScore(
  analysis
) {
  const sections = [];

  const identity =
    getScore(
      analysis
        ?.prompt1_productVerification
        ?.confidence
    );

  if (identity !== null) {
    sections.push({
      name: "Product Identity",
      score: identity,
      weight: 15
    });
  }

  const completeness =
    getScore(
      analysis
        ?.prompt2_missingData
        ?.completenessScore
    );

  if (completeness !== null) {
    sections.push({
      name: "Data Completeness",
      score: completeness,
      weight: 15
    });
  }

  const listing =
    getScore(
      analysis
        ?.prompt4_listingQuality
        ?.score
    );

  if (listing !== null) {
    sections.push({
      name: "Listing Quality",
      score: listing,
      weight: 20
    });
  }

  const risk =
    analysis
      ?.prompt3_riskAnalysis
      ?.overallRisk;

  if (risk === "LOW") {
    sections.push({
      name: "Risk",
      score: 100,
      weight: 20
    });
  } else if (risk === "MEDIUM") {
    sections.push({
      name: "Risk",
      score: 70,
      weight: 20
    });
  } else if (risk === "HIGH") {
    sections.push({
      name: "Risk",
      score: 40,
      weight: 20
    });
  }

  const experience =
    getScore(
      analysis
        ?.prompt9_customerExperience
        ?.score
    );

  if (experience !== null) {
    sections.push({
      name: "Customer Experience",
      score: experience,
      weight: 15
    });
  }

  const confidence =
    getScore(
      analysis
        ?.prompt10_finalEvidenceReport
        ?.confidence
    );

  if (confidence !== null) {
    sections.push({
      name: "Evidence Confidence",
      score: confidence,
      weight: 15
    });
  }

  if (
    sections.length === 0
  ) {
    return {
      final: null,
      status:
        "INSUFFICIENT_DATA",
      sections: []
    };
  }

  const totalWeight =
    sections.reduce(
      (sum, item) =>
        sum + item.weight,
      0
    );

  const total =
    sections.reduce(
      (sum, item) =>
        sum +
        item.score *
        item.weight,
      0
    );

  const final =
    Math.round(
      total / totalWeight
    );

  let status =
    "HIGH_REVIEW_PRIORITY";

  if (final >= 90) {
    status = "EXCELLENT";
  } else if (final >= 80) {
    status = "GOOD";
  } else if (final >= 70) {
    status = "REVIEW";
  } else if (final >= 50) {
    status = "NEEDS_REVIEW";
  }

  return {
    final,
    status,
    sections,
    note:
      "Only evidence-supported sections are included in the final score."
  };
}

export {
  analyzeProduct
};

