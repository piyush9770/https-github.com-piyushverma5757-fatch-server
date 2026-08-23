const app =
  document.getElementById("app");

const input =
  document.getElementById("urlInput");

const button =
  document.getElementById("scanBtn");

const status =
  document.getElementById("status");

const loading =
  document.getElementById("loading");

function esc(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function arr(value) {

  return Array.isArray(value)
    ? value
    : [];
}

function list(items) {

  const data = arr(items);

  if (!data.length) {
    return "<div class='muted'>No evidence available.</div>";
  }

  return `
    <ul class="list">
      ${data.map(
        x => `<li>${esc(
          typeof x === "string"
            ? x
            : JSON.stringify(x)
        )}</li>`
      ).join("")}
    </ul>
  `;
}

function scoreBar(
  name,
  score
) {

  if (
    score === null ||
    score === undefined
  ) {
    return `
      <div class="score-row">
        <span>${esc(name)}</span>
        <div class="progress">
          <div style="width:0%"></div>
        </div>
        <strong>N/A</strong>
      </div>
    `;
  }

  return `
    <div class="score-row">
      <span>${esc(name)}</span>
      <div class="progress">
        <div style="width:${Math.max(
          0,
          Math.min(100, Number(score))
        )}%"></div>
      </div>
      <strong>${esc(score)}</strong>
    </div>
  `;
}

function renderProduct(
  product
) {

  const image =
    arr(product.image)[0];

  return `
    <section class="product-header">

      ${
        image
          ? `<img
              class="product-image"
              src="${esc(image)}"
              alt="Product"
              onerror="this.style.display='none'"
            >`
          : ""
      }

      <div class="product-info">

        <h1>${esc(
          product.name ||
          "Unknown Product"
        )}</h1>

        <div class="muted">
          ${esc(
            product.brand ||
            "Brand unavailable"
          )}
        </div>

        <div class="price">
          ${
            product.price !== null &&
            product.price !== undefined
              ? `₹${Number(
                  product.price
                ).toLocaleString("en-IN")}`
              : "Price unavailable"
          }
        </div>

        <div class="meta">

          ${
            product.rating != null
              ? `<span class="tag">
                  ⭐ ${esc(product.rating)}
                  ${
                    product.ratingCount
                      ? ` (${Number(
                          product.ratingCount
                        ).toLocaleString("en-IN")})`
                      : ""
                  }
                </span>`
              : ""
          }

          ${
            product.sku
              ? `<span class="tag">
                  SKU: ${esc(product.sku)}
                </span>`
              : ""
          }

          ${
            product.color
              ? `<span class="tag">
                  ${esc(product.color)}
                </span>`
              : ""
          }

          ${
            product.availability
              ? `<span class="tag">
                  In Stock
                </span>`
              : ""
          }

        </div>

      </div>

    </section>
  `;
}

function renderReviews(
  reviews
) {

  if (
    !reviews ||
    reviews.available !== true ||
    !arr(reviews.items).length
  ) {

    return `
      <div class="muted">
        Actual review text was not available.
        No review analysis is fabricated.
      </div>
    `;
  }

  return arr(
    reviews.items
  ).map(
    review => `
      <div class="review">

        <div class="review-rating">
          ${
            review.rating != null
              ? `⭐ ${esc(
                  review.rating
                )}/5`
              : "Rating unavailable"
          }

          ${
            review.title
              ? ` — ${esc(
                  review.title
                )}`
              : ""
          }
        </div>

        <div class="review-text">
          ${esc(
            review.text ||
            "No review text"
          )}
        </div>

        <div class="review-author">
          ${esc(
            review.author ||
            "Anonymous"
          )}
          ${
            review.date
              ? ` · ${esc(
                  review.date
                )}`
              : ""
          }
        </div>

      </div>
    `
  ).join("");
}

function renderAnalysis(
  data
) {

  const a =
    data.analysis || {};

  const p1 =
    a.prompt1_productVerification ||
    {};

  const p2 =
    a.prompt2_missingData ||
    {};

  const p3 =
    a.prompt3_riskAnalysis ||
    {};

  const p4 =
    a.prompt4_listingQuality ||
    {};

  const p5 =
    a.prompt5_reviewSentiment ||
    {};

  const p6 =
    a.prompt6_reviewComplaints ||
    {};

  const p7 =
    a.prompt7_reviewPatterns ||
    {};

  const p8 =
    a.prompt8_strengthsWeaknesses ||
    {};

  const p9 =
    a.prompt9_customerExperience ||
    {};

  const p10 =
    a.prompt10_finalEvidenceReport ||
    {};

  const scores =
    a.scores || {};

  return `

    <section class="grid">

      <div class="card full">

        <h2>📊 Final Compliance Score</h2>

        <div class="number">
          ${
            scores.final ??
            "N/A"
          } / 100
        </div>

        <div class="score-status">
          ${esc(
            scores.status ||
            "INSUFFICIENT_DATA"
          )}
        </div>

        <div style="margin-top:20px">

          ${arr(
            scores.sections
          ).map(
            x =>
              scoreBar(
                x.name,
                x.score
              )
          ).join("")}

        </div>

      </div>

      <div class="card">

        <h2>1️⃣ Product Verification</h2>

        <div>
          Confidence:
          <strong>
            ${esc(
              p1.confidence ??
              "N/A"
            )}%
          </strong>
        </div>

        <p>
          Verified:
          <strong>
            ${p1.verified === true
              ? "YES"
              : "NO / UNVERIFIED"}
          </strong>
        </p>

        ${arr(
          p1.checks
        ).map(
          check => `
            <div class="check">
              <strong>
                ${esc(
                  check.field
                )}
              </strong>
              <br>
              ${esc(
                check.status ||
                ""
              )}
              ${
                check.value !== undefined
                  ? ` — ${esc(
                      check.value
                    )}`
                  : ""
              }
            </div>
          `
        ).join("")}

      </div>

      <div class="card">

        <h2>2️⃣ Missing Data</h2>

        <div class="number">
          ${esc(
            p2.completenessScore ??
            "N/A"
          )}%
        </div>

        <h3>Missing Fields</h3>

        ${
          arr(
            p2.missingFields
          ).map(
            field =>
              `<span class="missing">
                ${esc(field)}
              </span>`
          ).join("")
          ||
          "<div class='muted'>None reported.</div>"
        }

      </div>

      <div class="card">

        <h2>3️⃣ Risk Analysis</h2>

        <div class="number">
          ${esc(
            p3.overallRisk ||
            "UNKNOWN"
          )}
        </div>

        ${arr(
          p3.risks
        ).map(
          risk => `
            <div class="risk">

              <strong>
                ${esc(
                  risk.severity ||
                  "UNKNOWN"
                )}
              </strong>

              <div>
                ${esc(
                  risk.description ||
                  risk.issue ||
                  ""
                )}
              </div>

            </div>
          `
        ).join("")}

      </div>

      <div class="card">

        <h2>4️⃣ Listing Quality</h2>

        <div class="number">
          ${esc(
            p4.score ??
            "N/A"
          )} / 100
        </div>

        <h3>Strengths</h3>
        ${list(
          p4.strengths
        )}

        <h3>Weaknesses</h3>
        ${list(
          p4.weaknesses
        )}

      </div>

      <div class="card">

        <h2>5️⃣ Review Sentiment</h2>

        ${
          p5.available
            ? `
              <div class="number">
                ${esc(
                  p5.sampleSize
                )} reviews
              </div>

              <p>
                👍 Positive:
                ${esc(
                  p5.sentiment?.positivePercent ??
                  0
                )}%
              </p>

              <p>
                😐 Neutral:
                ${esc(
                  p5.sentiment?.neutralPercent ??
                  0
                )}%
              </p>

              <p>
                👎 Negative:
                ${esc(
                  p5.sentiment?.negativePercent ??
                  0
                )}%
              </p>
            `
            : `
              <div class="muted">
                Review analysis unavailable.
              </div>
            `
        }

      </div>

      <div class="card">

        <h2>6️⃣ Review Complaints</h2>

        ${
          arr(
            p6.complaints
          ).length
            ? arr(
                p6.complaints
              ).map(
                c => `
                  <div class="risk">

                    <strong>
                      ${esc(
                        c.topic ||
                        c.issue ||
                        ""
                      )}
                    </strong>

                    <div>
                      ${esc(
                        c.evidence ||
                        ""
                      )}
                    </div>

                  </div>
                `
              ).join("")
            : `
              <div class="muted">
                No complaint evidence available.
              </div>
            `
        }

      </div>

      <div class="card">

        <h2>7️⃣ Review Patterns</h2>

        <div>
          Status:
          <strong>
            ${esc(
              p7.status ||
              "NOT_AVAILABLE"
            )}
          </strong>
        </div>

        <div style="margin-top:10px">
          Authenticity:
          <strong>
            ${esc(
              p7.authenticityStatus ||
              "NO_CONCLUSION"
            )}
          </strong>
        </div>

        ${list(
          p7.patterns
        )}

      </div>

      <div class="card">

        <h2>8️⃣ Strengths / Weaknesses</h2>

        <h3>Strengths</h3>
        ${list(
          p8.strengths
        )}

        <h3>Weaknesses</h3>
        ${list(
          p8.weaknesses
        )}

      </div>

      <div class="card">

        <h2>9️⃣ Customer Experience</h2>

        ${
          p9.available
            ? `
              <div class="number">
                ${esc(
                  p9.score ??
                  "N/A"
                )} / 100
              </div>

              <p>
                Overall:
                <strong>
                  ${esc(
                    p9.overall ||
                    "UNKNOWN"
                  )}
                </strong>
              </p>

              <h3>Strengths</h3>
              ${list(
                p9.strengths
              )}

              <h3>Concerns</h3>
              ${list(
                p9.concerns
              )}
            `
            : `
              <div class="muted">
                Customer experience
                analysis unavailable.
              </div>
            `
        }

      </div>

      <div class="card full">

        <h2>🔟 Final Evidence Report</h2>

        <div class="summary">
          ${esc(
            p10.summary ||
            "No final summary available."
          )}
        </div>

        <h3>Verified Observations</h3>
        ${list(
          p10.verifiedObservations
        )}

        <h3>Missing Information</h3>
        ${list(
          p10.missingInformation
        )}

        <h3>Key Risks</h3>
        ${list(
          p10.keyRisks
        )}

        <h3>Recommendations</h3>

        ${arr(
          p10.recommendations
        ).map(
          recommendation =>
            `<div class="recommendation">
              ${esc(
                recommendation
              )}
            </div>`
        ).join("")}

        <div class="meta">
          <span class="tag">
            Human Review:
            ${
              p10.humanReviewRequired
                ? "Required"
                : "Not Required"
            }
          </span>

          <span class="tag">
            Confidence:
            ${esc(
              p10.confidence ??
              "N/A"
            )}%
          </span>
        </div>

      </div>

      <div class="card full">

        <h2>⭐ Real Customer Reviews</h2>

        <div class="muted">
          Fetched:
          ${
            data.reviews?.sampleSize ??
            0
          }
          actual review texts
        </div>

        <div style="margin-top:15px">
          ${renderReviews(
            data.reviews
          )}
        </div>

      </div>

      <div class="card full">

        <h2>📦 Product Data</h2>

        <div class="grid">

          <div>
            <strong>Brand</strong>
            <div class="muted">
              ${esc(
                data.product?.brand ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>SKU</strong>
            <div class="muted">
              ${esc(
                data.product?.sku ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>Model</strong>
            <div class="muted">
              ${esc(
                data.product?.model ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>GTIN</strong>
            <div class="muted">
              ${esc(
                data.product?.gtin ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>MRP</strong>
            <div class="muted">
              ${
                data.product?.mrp != null
                  ? `₹${Number(
                      data.product.mrp
                    ).toLocaleString("en-IN")}`
                  : "Missing"
              }
            </div>
          </div>

          <div>
            <strong>Seller</strong>
            <div class="muted">
              ${esc(
                data.product?.seller ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>Manufacturer</strong>
            <div class="muted">
              ${esc(
                data.product?.manufacturer ||
                "Missing"
              )}
            </div>
          </div>

          <div>
            <strong>Category</strong>
            <div class="muted">
              ${esc(
                data.product?.category ||
                "Missing"
              )}
            </div>
          </div>

        </div>

      </div>

    </section>
  `;
}

async function scanProduct() {

  const url =
    input.value.trim();

  if (!url) {

    alert(
      "Please paste a product URL."
    );

    input.focus();

    return;
  }

  button.disabled = true;

  status.textContent =
    "SCANNING";

  status.className =
    "status busy";

  loading.classList.remove(
    "hidden"
  );

  app.innerHTML = "";

  try {

    const response =
      await fetch(
        "/scan",
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json"
          },

          body: JSON.stringify({
            url
          })
        }
      );

    const data =
      await response.json();

    if (
      !response.ok ||
      !data.success
    ) {

      throw new Error(
        data.error ||
        data.message ||
        "Scan failed."
      );
    }

    app.innerHTML = `
      <div class="dashboard">

        ${renderProduct(
          data.product
        )}

        ${renderAnalysis(
          data
        )}

      </div>
    `;

    status.textContent =
      "SCAN COMPLETE";

    status.className =
      "status ready";

  } catch (error) {

    console.error(
      error
    );

    app.innerHTML = `
      <div class="error-box">
        <strong>Scan failed</strong>
        <div style="margin-top:7px">
          ${esc(
            error.message
          )}
        </div>
      </div>
    `;

    status.textContent =
      "ERROR";

    status.className =
      "status error";

  } finally {

    loading.classList.add(
      "hidden"
    );

    button.disabled = false;

  }
}

input.addEventListener(
  "keydown",
  event => {

    if (
      event.key === "Enter"
    ) {
      scanProduct();
    }

  }
);
