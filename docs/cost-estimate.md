# Monthly cloud cost estimate — 3,000 users (S-09)

> **Status (18 Dec 2026):** no cloud account could be created, so the submission runs locally with Docker (exception E-01). This estimate is what the **intended cloud deployment** would cost for 3,000 users (S-09 still applies); local running costs nothing.


> **Proof rule:** every unit price below comes from an official source fetched on **17 Dec 2026**, with the URL. Monthly figures are **our arithmetic** on those prices using the usage assumptions in §1. Final proof for submission: a screenshot of the chosen provider's pricing calculator with these inputs, plus the real bill/cost view after a few days live (Checklist 3.13).
> Items marked **UNVERIFIED** had no figure on the official page we could read — they must be checked in the calculator before they are quoted.

## 1. Usage assumptions (from D-16)

| Input | Value | Why |
|---|---|---|
| Users / daily active / peak concurrent | 3,000 / 300 / ~30 | D-16 |
| Web container | 0.25 vCPU, 0.5 GiB, **active ~10 h/day** (working hours), idle/scaled down otherwise | Read-mostly, server-rendered pages |
| Requests | 300 users × ~50 requests/day × 30 = **~450,000 / month** | |
| Daily job | 0.5 vCPU, 1 GiB, **~1 h/day** (1,500 repos) | §2.12 |
| Database | Smallest burstable PostgreSQL, **32 GB** storage (Azure), 10 GiB (GCP) | Raw de-dup keeps data small |
| Logs | < 5 GB / month | JSON lines, no bodies |
| Month | 730 hours | Standard billing month |

Derived: web vCPU-seconds = 0.25 × 36,000 s × 30 = **270,000**; web GiB-seconds = 0.5 × 36,000 × 30 = **540,000**; job vCPU-s = 0.5 × 3,600 × 30 = **54,000**; job GiB-s = 1 × 3,600 × 30 = **108,000**.

## 2. Unit prices (official sources)

| Provider | Item | Unit price (USD) | Source |
|---|---|---|---|
| Azure (East US) | PostgreSQL Flexible Server **B1MS** compute | $0.017 / hour | Azure Retail Prices API¹ |
| Azure (Central India) | PostgreSQL Flexible Server **B1MS** compute | $0.0245 / hour | Azure Retail Prices API¹ |
| Azure | PostgreSQL Flexible storage | $0.115 / GB-month | Azure Retail Prices API¹ |
| Azure | Container Apps vCPU active | $0.000024 / vCPU-second | Azure Retail Prices API¹ |
| Azure | Container Apps memory active | $0.000003 / GiB-second | Azure Retail Prices API¹ |
| Azure | Container Apps requests | $0.40 / million | Azure Retail Prices API¹ |
| Azure | Container Apps monthly free grant | **UNVERIFIED** (not in the API) | check azure.microsoft.com/pricing/details/container-apps |
| GCP | Cloud SQL PostgreSQL **db-f1-micro** | $0.0105 / hour | https://cloud.google.com/sql/pricing |
| GCP | Cloud SQL SSD storage | $0.000232877 / GiB-hour (= $0.17 / GiB-month) | https://cloud.google.com/sql/pricing |
| GCP | Cloud Run vCPU (request-based, Tier 1) | $0.000024 / vCPU-second; **free 180,000 vCPU-s / month** | https://cloud.google.com/run/pricing |
| GCP | Cloud Run memory | $0.0000025 / GiB-second; **free 360,000 GiB-s / month** | https://cloud.google.com/run/pricing |
| GCP | Cloud Run requests | $0.40 / million; **free 2 million / month** | https://cloud.google.com/run/pricing |
| GCP | Cloud Logging | **free 50 GiB / project / month**, then $0.50 / GiB | https://cloud.google.com/stackdriver/pricing |
| AWS (US East) | App Runner vCPU (active) | $0.064 / vCPU-hour | https://aws.amazon.com/apprunner/pricing/ |
| AWS (US East) | App Runner memory (active and provisioned) | $0.007 / GB-hour | https://aws.amazon.com/apprunner/pricing/ |
| AWS | RDS PostgreSQL db.t4g.micro hourly, storage | **UNVERIFIED** (table not readable on page) | https://aws.amazon.com/rds/postgresql/pricing/ |
| AWS | RDS free tier (new accounts) | 750 instance-hours/month on selected Single-AZ instances + 20 GB storage, 12 months | https://aws.amazon.com/rds/postgresql/pricing/ |

¹ `https://prices.azure.com/api/retail/prices?currencyCode=USD&$filter=serviceName eq 'Azure Database for PostgreSQL' and armRegionName eq 'eastus'` (and `'Azure Container Apps'`) — Microsoft's public, machine-readable price list. Re-run the query to reproduce.

## 3. Monthly calculation

### Azure (East US) — no free grant applied

| Item | Calculation | $/month |
|---|---|---|
| PostgreSQL B1MS | 0.017 × 730 | 12.41 |
| Storage 32 GB | 0.115 × 32 | 3.68 |
| Container vCPU (web + job) | (270,000 + 54,000) × 0.000024 | 7.78 |
| Container memory | (540,000 + 108,000) × 0.000003 | 1.94 |
| Requests | 0.45 M × 0.40 | 0.18 |
| **Total (upper bound, before any free grant)** | | **≈ 25.99** |

(Central India: DB 0.0245 × 730 = 17.89 → total ≈ 31.47.)

### GCP (us-central1) — free tier applied

| Item | Calculation | $/month |
|---|---|---|
| Cloud SQL db-f1-micro | 0.0105 × 730 | 7.67 |
| Storage 10 GiB | 0.000232877 × 730 × 10 | 1.70 |
| Cloud Run vCPU | (324,000 − 180,000 free) × 0.000024 | 3.46 |
| Cloud Run memory | (648,000 − 360,000 free) × 0.0000025 | 0.72 |
| Requests | 0.45 M < 2 M free | 0.00 |
| Logging | < 50 GiB free | 0.00 |
| **Total** | | **≈ 13.55** |

### AWS (US East) — incomplete

| Item | Calculation | $/month |
|---|---|---|
| App Runner vCPU (active 300 h) | 0.25 × 300 × 0.064 | 4.80 |
| App Runner memory (730 h provisioned) | 0.5 × 730 × 0.007 | 2.56 |
| RDS db.t4g.micro + storage | **UNVERIFIED** | ? |
| Daily job | App Runner has no scheduled jobs → needs another service | ? |
| **Total** | | **≥ 7.36 + RDS + job** |

## 4. Summary

| Cloud | Estimate | Confidence |
|---|---|---|
| GCP | **≈ $14 / month** | All prices from official pages |
| Azure | **≈ $26 / month** (upper bound, East US) | All prices from official API; free grant not applied |
| AWS | not complete | RDS price unverified; job needs a second service |

Cost per user ≈ **$0.005–0.009 / month**. The database is 55–65% of the cost. Free credits/trials (e.g. GCP's $300 for new customers, AWS RDS free tier) would cover the 14-day live period at no cost.

**Improvement idea (B-02 link):** the web container is the only part that scales with users; the database is fixed. Scaling the web container to zero outside working hours already assumed; next lever is caching OSV details (fewer job seconds).
