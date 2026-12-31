# Devpost Submission Kit — Open Agentic Web Challenge ($10,000)

- **Event:** Open Agentic Web Challenge (`https://cognizant-agenticweb.devpost.com/`)
- **Deadline:** January 11, 2027 (`16:00 UTC` / `08:00 PST`)
- **Prize Pool:** $10,000 cash ($5,000 1st / $3,000 2nd / $2,000 3rd) + Mozilla Otari credits

## 1-Minute Static Hosting Checklist (Required for Public URL)
Deploy `projects/cash-contests/open-agentic-compute-desk/` directly to any static HTTPS host with CORS (`_headers` is already included for Cloudflare Pages / Netlify):
```bash
cd <workspace>/projects/cash-contests/open-agentic-compute-desk
npx wrangler pages deploy . --project-name=inferdesk-agentic
```
Then run the live judge conformance check against your public HTTPS URL:
```bash
node <workspace>/repos/cognizant-agentic-web/conformance/check_site.mjs \
  https://<your-pages-domain>/ --scripted-only
```

## Copy-Paste Devpost Project Description
**Project Title:** InferDesk — Open Agentic AI Compute & Inference Quote Desk  
**Tagline:** An Open Agentic Web (MVP Profile 0.3) site for comparing GPU nodes and serverless token packs, sizing inference budgets, and submitting confirmed capacity quotes in the browser.

### Inspiration
AI teams choosing between self-hosted GPUs (`H100`, `L40S`, `MI300X`) and serverless token APIs (`Qwen3`, `Nemotron`, `BGE-M3`) need transparent monthly cost/VRAM estimates without handing their inference budgets or API keys to a proprietary server-side chatbot.

### What It Does
- **Zero-Backend Open Agentic Website:** Publishes `agent-manifest.json`, `infer_desk.network.json`, `links.json`, `.well-known/nsdeploy*.json`, and `bridge/action-bridge.html` with standard CORS headers.
- **Visitor-Controlled BYOK Runtime:** Runs the `infer_desk_assistant` agent graph in the browser using the visitor's own Otari / OpenRouter / OpenAI-compatible key.
- **Grounded `website_*` Tools & Safety Boundaries:**
  - `website_get_site_state` (`read`): fetches live catalog SKUs, plan state, `version`, and DOM SLA/billing policies.
  - `website_estimate_workload_fit` (`read`): computes VRAM with dynamic context-window KV-cache headroom (`8k`–`256k`), sustained average + daytime burst peak throughput requirements (`peakMultiplier` `1x`–`10x` over 730h/mo, flagging `vram` vs `throughput` vs `balanced` bottlenecks and node VRAM/throughput utilization %), and effective `$/1M tokens` unit economics; compares dedicated GPU node counts vs serverless token packs with monthly savings, throughput-aware & fixed-cluster VRAM crossover thresholds, live catalog-card fit pills, and per-row 1-click **Use**; and drives an interactive cost-comparison table, live joint VRAM + peak-throughput fit banner, dedicated/serverless spend breakdown bar, and one-click Add/Replace plan application.
  - `website_add_to_plan` / `website_set_plan_quantities` (`write`): updates the visible capacity plan without stealing form focus.
  - `website_submit_reservation` (`irreversible`): validates `expectedVersion` and control/bidi-char-free inputs via read-only pre-check, shows a human-readable confirmation modal, supports one-click download/copy of sanitized Markdown (with Dedicated vs Serverless spend breakdown, annualized run-rate & active sizing basis), JSON (`inferdesk-quote/v1` export + fail-closed **Import Quote (.json)** reload), and formula-injection-safe CSV quotes (including 1-click **Reload** restoring plan + form + sizing basis, plus `.md`, `.json`, and `.csv` session history re-exports), and writes a private `reservation_code` into `sly_data` (`allow.to_upstream`) stripped from model outputs.
- **Cross-Site Read Bridge:** Shares public GPU/token pricing, SLAs, and `estimate_workload_fit` sizing with any partner Open Agentic Web site (`callerOrigins: ["*"]`) via `bridge/bridge-actions.js`.
