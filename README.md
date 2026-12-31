# InferDesk — Open Agentic AI Compute & Inference Quote Desk

An **Open Agentic Web (MVP Profile 0.3)** static web application (**v0.9.0**) built for the **Open Agentic Web Challenge** ($10,000, Devpost deadline Jan 11, 2027).

InferDesk lets engineering teams compare dedicated GPU nodes (`H100 80GB`, `L40S 48GB`, `MI300X 192GB`) and serverless open-weight token packs (`Qwen3-32B`, `Nemotron-Ultra-253B`, `BGE-M3`), estimate VRAM & dedicated-vs-serverless monthly costs from model size/quantization/token volume, size monthly inference capacity plans, export sanitized Markdown, JSON, and formula-safe CSV quotes, and submit confirmed capacity quote requests—either directly through the UI or via the browser-executed BYOK assistant (`infer_desk`).

## Open Agentic Web Compliance Highlights
- **Zero Server-Side Agent Runtime:** Pure static HTML/CSS/ES modules + `agent-manifest.json`, `infer_desk.network.json`, `links.json`, `agent-mcp.json`, and `.well-known/nsdeploy*.json`.
- **Shared Page Controller (`App.page` in `script.js`):** Manual buttons/forms and `website_*` agent tools execute the exact same validation and state transitions.
- **Safety & Consent Boundaries (`site-actions.js`, `site.js`):**
  - `get_site_state` (`read`): reads live catalog, plan, `version`, and DOM SLA/billing/exclusion policies (`#policy-*`).
  - `estimate_workload_fit` (`read`): computes required VRAM (with dynamic context-window KV-cache headroom `8k`–`256k`, `1.20x`–`1.92x`) AND both sustained average and daytime burst peak throughput (`peakMultiplier` `1x`–`10x` over the 730h billing month, surfacing `vram` vs `throughput` vs `balanced` bottleneck plus `vramUtilPct` / `throughputUtilPct` headroom) and effective `$/1M tokens` unit economics, compares all dedicated GPU options vs serverless token packs in a side-by-side table with 1-click **Use** per eligible row and live catalog-card fit pills, calculates monthly cost savings and both throughput-aware (`breakEvenTokensMillions`) and fixed-cluster VRAM (`vramBreakEvenTokensMillions`) crossover thresholds, drives the live joint VRAM + peak-throughput fit banner & dedicated/serverless spend breakdown bar, and enables 1-click **Add** or **Replace Plan** UI application without mutating state during read calls.
  - `add_to_plan` / `set_plan_quantities` (`write`): reversible plan updates without stealing focus.
  - `submit_reservation` (`irreversible`): optimistic `expectedVersion` concurrency check, read-only pre-validation before opening the custom `.assistant-review` modal, `dedicatedMonthlyUsd`/`serverlessMonthlyUsd` + `sizingBasis` (incl. `peakMultiplier` & `requiredPeakTokPerSec`) snapshotting across `.md`/`.json` (`inferdesk-quote/v1` export + client-side **Import Quote (.json)** round-trip)/formula-safe `.csv` exports and 1-click **Reload** (restoring plan, form fields, and sizing basis) / `.md` / `.json` / `.csv` history rows, and private `sly_data.reservation_code` (`allow.to_upstream`) stripped from model-visible outputs and exported quotes.
- **Cross-Site Interoperability (`bridge/bridge-actions.js`):** Shares read-only `get_site_state` and `estimate_workload_fit` (`callerOrigins: ["*"]`) via `bridge/action-bridge.html` so any partner Open Agentic Website can inspect live GPU/token pricing, SLAs, and workload sizing in the visitor's browser.

## Verify Locally (Node 22+ & Chrome)

```bash
# 1. Validate network & generated discovery files
node ../../../repos/cognizant-agentic-web/skills/agentify-website/scripts/build_network.mjs \
  infer_desk.hocon --manifest agent-manifest.json --check

# 2. Run integration tests (21 tests)
node --test "tests/*.test.mjs"

# 3. Serve with CORS headers and run official Open Agentic Web conformance check
node ../../../repos/cognizant-agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 18089 &
node ../../../repos/cognizant-agentic-web/conformance/check_site.mjs \
  http://127.0.0.1:18089/ --local-site --scripted-only
```
