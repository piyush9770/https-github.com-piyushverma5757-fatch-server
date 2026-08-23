const STORE_KEY="aiCommerceLastScan";

const esc=(v)=>{
if(v===null||v===undefined)return "";
return String(v)
.replaceAll("&","&amp;")
.replaceAll("<","&lt;")
.replaceAll(">","&gt;")
.replaceAll('"',"&quot;")
.replaceAll("'","&#039;");
};

const arr=v=>Array.isArray(v)?v:[];

function getData(){
try{return JSON.parse(localStorage.getItem(STORE_KEY)||"null")}
catch{return null}
}

function saveData(data){
localStorage.setItem(STORE_KEY,JSON.stringify(data));
}

function emptyPage(){
return `
<div class="hero-empty">
<div class="hero-icon">📊</div>
<h2>No scan data yet</h2>
<p>Go to Dashboard, scan a product first, then open this page.</p>
<br>
<a class="back" href="index.html">← Start Product Scan</a>
</div>`;
}

async function scanProduct(){

const input=document.getElementById("urlInput");
const button=document.getElementById("scanBtn");
const loading=document.getElementById("loading");
const status=document.getElementById("status");
const content=document.getElementById("content");

const url=input.value.trim();

if(!url){
alert("Please enter a product URL.");
return;
}

button.disabled=true;
loading.classList.remove("hidden");
status.textContent="SCANNING";
content.innerHTML="";

try{

const response=await fetch("/fetch",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify({url})
});

const data=await response.json();

if(!response.ok||!data.success){
throw new Error(data.error||data.message||"Scan failed.");
}

saveData(data);

status.textContent="COMPLETE";

content.innerHTML=dashboardHTML(data);

}catch(error){

status.textContent="ERROR";

content.innerHTML=`
<div class="error">
<b>Scan failed</b>
<div style="margin-top:7px">${esc(error.message)}</div>
</div>`;

}finally{

loading.classList.add("hidden");
button.disabled=false;

}
}

function dashboardHTML(d){

const a=d.analysis||{};
const s=a.scores||{};
const p=d.product||{};
const r=d.reviews||{};

return `
<div class="grid3">

<div class="card">
<div class="metric">${s.final??"N/A"}</div>
<div class="metric-label">FINAL SCORE / 100</div>
</div>

<div class="card">
<div class="metric">${esc(a.prompt3_riskAnalysis?.overallRisk||"UNKNOWN")}</div>
<div class="metric-label">OVERALL RISK</div>
</div>

<div class="card">
<div class="metric">${esc(a.prompt2_missingData?.completenessScore??"N/A")}%</div>
<div class="metric-label">DATA COMPLETENESS</div>
</div>

</div>

<br>

<div class="grid">

<div class="card">
<h2>📦 Product</h2>
<div class="row"><span>Name</span><b>${esc(p.name)}</b></div>
<div class="row"><span>Brand</span><b>${esc(p.brand||"Missing")}</b></div>
<div class="row"><span>Price</span><b>₹${p.price?Number(p.price).toLocaleString("en-IN"):"N/A"}</b></div>
<div class="row"><span>Rating</span><b>⭐ ${esc(p.rating??"N/A")}</b></div>
</div>

<div class="card">
<h2>👥 Customer Intelligence</h2>
<div class="metric">${r.sampleSize??0}</div>
<div class="metric-label">ACTUAL REVIEWS ANALYZED</div>
<p class="muted">Listing review count: ${p.reviewCount??"N/A"}</p>
</div>

<div class="card">
<h2>⚠ Top Risks</h2>
${arr(a.prompt3_riskAnalysis?.risks).slice(0,3).map(x=>`
<div class="risk">
<b>${esc(x.severity||"RISK")}</b>
<div>${esc(x.issue||x.description||"")}</div>
</div>`).join("")||"<div class='muted'>No risk evidence.</div>"}
</div>

<div class="card">
<h2>📋 Missing Information</h2>
${arr(a.prompt2_missingData?.missingFields).map(x=>`
<span class="missing">${esc(x)}</span>`).join("")||"<div class='good'>No missing fields reported.</div>"}
</div>

<div class="card full">
<h2>🤖 Final Evidence Summary</h2>
<div class="summary">
${esc(a.prompt10_finalEvidenceReport?.summary||"No final report available.")}
</div>
<br>
<a class="back" href="evidence.html">Open Complete Evidence Report →</a>
</div>

</div>`;
}

function renderProductPage(){

const d=getData();
const page=document.getElementById("page");

if(!d){page.innerHTML=emptyPage();return}

const p=d.product||{};
const img=arr(p.image)[0];

page.innerHTML=`
<div class="grid">

<div class="card">
${img?`<img class="product-image" src="${esc(img)}">`:"<div class='hero-empty'>No product image</div>"}
</div>

<div class="card">

<div class="product-title">${esc(p.name)}</div>
<div class="muted">${esc(p.brand||"Brand unavailable")}</div>
<div class="price">₹${p.price?Number(p.price).toLocaleString("en-IN"):"N/A"}</div>

<div style="margin-top:15px">
<span class="tag">⭐ ${esc(p.rating??"N/A")}</span>
<span class="tag">${esc(p.category||"Unknown")}</span>
<span class="tag">${esc(d.platform||"Unknown")}</span>
</div>

<br>

${field("SKU",p.sku)}
${field("Model",p.model)}
${field("GTIN",p.gtin)}
${field("MRP",p.mrp)}
${field("Seller",p.seller)}
${field("Manufacturer",p.manufacturer)}
${field("Color",p.color)}
${field("Material",p.material)}
${field("Availability",p.availability)}

</div>

<div class="card full">
<h2>Product Description</h2>
<div class="summary">${esc(p.description||"No description available.")}</div>
</div>

<div class="card full">
<h2>Source Information</h2>
${field("Platform",d.platform)}
${field("Extraction Method",d.extractionMethod)}
${field("HTTP Status",d.source?.status||d.status)}
${field("Content Type",d.source?.contentType||d.contentType)}
${field("HTML Length",d.source?.htmlLength||"N/A")}
</div>

</div>`;
}

function field(name,value){
return `<div class="row"><span>${esc(name)}</span><b>${esc(value??"MISSING")}</b></div>`;
}

function renderCompliancePage(){

const d=getData();
const page=document.getElementById("page");

if(!d){page.innerHTML=emptyPage();return}

const a=d.analysis||{};
const p1=a.prompt1_productVerification||{};
const p2=a.prompt2_missingData||{};
const p3=a.prompt3_riskAnalysis||{};
const p4=a.prompt4_listingQuality||{};

page.innerHTML=`

<div class="grid3">

<div class="card">
<div class="metric">${p1.confidence??"N/A"}%</div>
<div class="metric-label">IDENTITY CONFIDENCE</div>
</div>

<div class="card">
<div class="metric">${p2.completenessScore??"N/A"}%</div>
<div class="metric-label">DATA COMPLETENESS</div>
</div>

<div class="card">
<div class="metric">${p4.score??"N/A"}</div>
<div class="metric-label">LISTING QUALITY</div>
</div>

</div>

<br>

<div class="grid">

<div class="card">
<h2>1️⃣ Product Verification</h2>
<p>Status:
<b>${p1.verified?"VERIFIED":"UNVERIFIED"}</b>
</p>
${arr(p1.checks).map(x=>`
<div class="row">
<span>${esc(x.field)}</span>
<b>${esc(x.status)}</b>
</div>`).join("")}
</div>

<div class="card">
<h2>2️⃣ Missing Data</h2>
${arr(p2.missingFields).map(x=>`
<span class="missing">${esc(x)}</span>
`).join("")}
<h3>Recommendations</h3>
${listHTML(p2.recommendations)}
</div>

<div class="card">
<h2>3️⃣ Risk Analysis</h2>
<h3>Overall Risk</h3>
<div class="metric">${esc(p3.overallRisk||"UNKNOWN")}</div>
${arr(p3.risks).map(x=>`
<div class="risk">
<b>${esc(x.severity)}</b>
<p>${esc(x.issue||x.description)}</p>
<small>${esc(x.evidence||"")}</small>
</div>`).join("")}
</div>

<div class="card">
<h2>4️⃣ Listing Quality</h2>
<div class="metric">${p4.score??"N/A"} / 100</div>
<h3>Strengths</h3>${listHTML(p4.strengths)}
<h3>Weaknesses</h3>${listHTML(p4.weaknesses)}
<h3>Recommendations</h3>${listHTML(p4.recommendations)}
</div>

</div>`;
}

function renderReviewsPage(){

const d=getData();
const page=document.getElementById("page");

if(!d){page.innerHTML=emptyPage();return}

const a=d.analysis||{};
const r=d.reviews||{};
const p5=a.prompt5_reviewSentiment||{};
const p6=a.prompt6_reviewComplaints||{};
const p7=a.prompt7_reviewPatterns||{};
const p8=a.prompt8_strengthsWeaknesses||{};
const p9=a.prompt9_customerExperience||{};

page.innerHTML=`

<div class="grid3">

<div class="card">
<div class="metric">${r.sampleSize??0}</div>
<div class="metric-label">REVIEWS ACTUALLY ANALYZED</div>
</div>

<div class="card">
<div class="metric">${d.product?.reviewCount??"N/A"}</div>
<div class="metric-label">REVIEWS ON LISTING</div>
</div>

<div class="card">
<div class="metric">${p9.score??"N/A"}</div>
<div class="metric-label">CUSTOMER EXPERIENCE</div>
</div>

</div>

<br>

<div class="grid">

<div class="card">
<h2>📊 Sentiment</h2>
${p5.available?`
${bar("Positive",p5.sentiment?.positivePercent)}
${bar("Neutral",p5.sentiment?.neutralPercent)}
${bar("Negative",p5.sentiment?.negativePercent)}
${bar("Mixed",p5.sentiment?.mixedPercent)}
`:"<div class='muted'>Review sentiment unavailable.</div>"}
</div>

<div class="card">
<h2>⚠ Complaints</h2>
${arr(p6.complaints).map(x=>`
<div class="risk">
<b>${esc(x.issue||x.topic)}</b>
<div>${esc(x.evidence||"")}</div>
</div>`).join("")||"<div class='muted'>No complaint evidence available.</div>"}
</div>

<div class="card">
<h2>🔎 Review Patterns</h2>
<p>Status: <b>${esc(p7.status||"NOT_AVAILABLE")}</b></p>
<p>Authenticity: <b>${esc(p7.authenticityStatus||"NO_CONCLUSION")}</b></p>
${listHTML(p7.patterns)}
</div>

<div class="card">
<h2>💡 Strengths & Weaknesses</h2>
<h3>Strengths</h3>${listHTML(p8.strengths)}
<h3>Weaknesses</h3>${listHTML(p8.weaknesses)}
</div>

<div class="card full">
<h2>💬 Real Customer Reviews</h2>
${r.available?arr(r.items).map(x=>`
<div class="review">
<div class="review-title">
${x.rating!=null?"⭐ "+esc(x.rating)+"/5":"Rating N/A"}
${x.title?" — "+esc(x.title):""}
</div>
<div class="review-text">${esc(x.text||"No review text")}</div>
<div class="review-meta">
${esc(x.author||"Unknown")}
${x.date?" · "+esc(x.date):""}
</div>
</div>`).join(""):"<div class='muted'>Actual review text unavailable.</div>"}
</div>

</div>`;
}

function renderEvidencePage(){

const d=getData();
const page=document.getElementById("page");

if(!d){page.innerHTML=emptyPage();return}

const a=d.analysis||{};
const p10=a.prompt10_finalEvidenceReport||{};
const s=a.scores||{};

page.innerHTML=`

<div class="card">
<div class="score">
<div class="score-ring" style="--score:${s.final||0}%">
<span>${s.final??"N/A"}</span>
</div>
<div>
<h2>Final Evidence Score</h2>
<div class="metric-label">${esc(s.status||"UNKNOWN")}</div>
</div>
</div>
</div>

<br>

<div class="grid">

<div class="card full">
<h2>Executive Summary</h2>
<div class="summary">${esc(p10.summary||"No summary available.")}</div>
</div>

<div class="card">
<h2>✓ Verified Observations</h2>
${listHTML(p10.verifiedObservations)}
</div>

<div class="card">
<h2>⚠ Missing Information</h2>
${listHTML(p10.missingInformation)}
</div>

<div class="card">
<h2>🚨 Key Risks</h2>
${listHTML(p10.keyRisks)}
</div>

<div class="card">
<h2>💡 Recommendations</h2>
${listHTML(p10.recommendations)}
</div>

<div class="card full">
<h2>Review Decision</h2>
<div class="row">
<span>Human Review Required</span>
<b>${p10.humanReviewRequired?"YES":"NO"}</b>
</div>
<div class="row">
<span>Evidence Confidence</span>
<b>${p10.confidence??"N/A"}%</b>
</div>
</div>

</div>`;
}

function listHTML(items){
const data=arr(items);
if(!data.length)return "<div class='muted'>No evidence available.</div>";
return `<ul class="list">${data.map(x=>`
<li>${esc(typeof x==="string"?x:JSON.stringify(x))}</li>
`).join("")}</ul>`;
}

function bar(name,value){
return `
<div style="margin:14px 0">
<div class="row"><span>${esc(name)}</span><b>${value??0}%</b></div>
<div class="progress"><i style="width:${value??0}%"></i></div>
</div>`;
}

