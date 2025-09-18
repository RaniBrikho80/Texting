# Reporting System Plan

## Objective
Create a comprehensive reporting system that tracks all important components of the software and provides an API endpoint for the frontend to obtain this data.

---

## 1. Key Metrics to Track

### A. Transfers
- Number of transfers (total, successful, failed)
- Transfer queue length
- Average transfer time
- Recent transfer activity

### B. Potential Deals
- Number of deals added (daily, weekly, total)
- Status breakdown (new, in progress, closed, etc.)
- Source of deals (if tracked)

### C. Total Talk Time
- Aggregate talk time (per day, per agent, per campaign)
- Average call duration
- Longest/shortest calls

### D. Document Collection
- Number of document collection requests
- Completion rate
- Average time to collect documents
- Outstanding/pending requests

### E. Inbound AI Voice Agents
- Number of active agents
- Agent status (online, offline, busy)
- Calls handled per agent
- Success/failure rate of AI agent calls

### F. DID Coverage (NEW)
- Flag area codes that are present in the lead list but not covered by currently provisioned DIDs (no counts, just a list of missing area codes).

---

## 2. Additional Metrics (from codebase scan)

- **Autodialer**
  - Number of calls placed
  - Call success/failure rates
  - Call queue length
  - Call abandonment rate

- **Leads**
  - Leads processed/imported
  - Lead conversion rates

- **Call Tracker**
  - Active calls
  - Call status breakdown (active, completed, failed)
  - Voicemail detection stats

- **DIDs (Phone Numbers)**
  - Active DIDs
  - DID provisioning status

- **Error/Warning Logs**
  - System errors (from log/console)
  - API error rates

---

## 3. System Architecture Overview

```mermaid
flowchart TD
    subgraph Backend
        A[Data Sources: DB, In-Memory, APIs]
        B[Metrics Aggregator]
        C[Reporting API Endpoint]
    end
    subgraph Frontend
        D[Dashboard/UI]
    end
    A --> B
    B --> C
    C --> D
```

- **Metrics Aggregator**: Gathers data from various modules (transfers, autodialer, agents, etc.), either in real-time or via scheduled jobs.
- **Reporting API Endpoint**: Serves aggregated metrics as JSON for the frontend.
- **Frontend**: Consumes the API and displays metrics in dashboards.

---

## 4. Implementation Plan

### Step 1: Define Metrics
- List all metrics to be tracked (see above).
- For each metric, determine the data source (database, in-memory, external API).

### Step 2: Data Collection
- For real-time metrics: Use in-memory structures or hooks in existing classes (e.g., TransferQueue, CallTracker).
- For historical/aggregate metrics: Query the database (Supabase, as seen in code).

### Step 3: Metrics Aggregator Module
- Create a new module (e.g., `reporting.js`) that:
  - Collects and aggregates data from all relevant sources.
  - Exposes functions to get each metric.

### Step 4: API Endpoint
- Add a new route (e.g., `/ai5/reporting/summary`) in your main server file (likely `index.js`).
- This route calls the metrics aggregator and returns a JSON summary.

### Step 5: Frontend Integration
- Document the API contract (fields, types, example response).
- Frontend fetches and displays the data.

---

## 5. Example API Response

```json
{
  "transfers": { ... },
  "potential_deals": { ... },
  "talk_time": { ... },
  "document_collection": { ... },
  "ai_agents": { ... },
  "autodialer": { ... },
  "leads": { ... },
  "errors": { ... },
  "missing_area_codes": ["212", "305", "415"]
}
```
- `missing_area_codes`: List of area codes present in the lead list but not covered by provisioned DIDs.

---

## 6. Next Steps

1. Implement the metrics aggregator module.
2. Add the reporting API endpoint.
3. Integrate with the frontend as needed.