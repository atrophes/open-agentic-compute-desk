import { SiteData } from "./site-data.js";

/**
 * InferDesk standalone page controller.
 * Both the manual UI controls and site-actions.js call App.page methods.
 */
class InferDeskPage {
  constructor() {
    this.filterTier = "all";
    this.cart = new Map();
    this.version = 0;
    this.latestReservation = null;
    this.reservationHistory = [];
    this.latestSizing = null;
    this.reservationCounter = 0;
    this.bindEvents();
    this.renderAll();
  }

  catalogIds() {
    return SiteData.CATALOG.map((item) => item.id);
  }

  regionIds() {
    return SiteData.REGIONS.map((r) => r.id);
  }

  findItem(id) {
    return SiteData.CATALOG.find((item) => item.id === id) || null;
  }

  findRegion(id) {
    return SiteData.REGIONS.find((r) => r.id === id) || null;
  }

  readPagePolicies() {
    const sla = document.querySelector("#policy-sla")?.textContent.trim() || SiteData.POLICIES.sla;
    const billing = document.querySelector("#policy-billing")?.textContent.trim() || SiteData.POLICIES.billing;
    const exclusions = document.querySelector("#policy-exclusions")?.textContent.trim() || SiteData.POLICIES.exclusions;
    return { sla, billing, exclusions };
  }

  computeTotals() {
    let monthlyTotalUsd = 0;
    let dedicatedMonthlyUsd = 0;
    let serverlessMonthlyUsd = 0;
    let totalVramGb = 0;
    let peakTokensPerSec = 0;
    const plan = [];
    for (const item of SiteData.CATALOG) {
      const qty = this.cart.get(item.id) || 0;
      if (qty > 0) {
        const lineUsd = Number((item.monthlyUsd * qty).toFixed(2));
        monthlyTotalUsd = Number((monthlyTotalUsd + lineUsd).toFixed(2));
        if (item.tier === "gpu-node") {
          dedicatedMonthlyUsd = Number((dedicatedMonthlyUsd + lineUsd).toFixed(2));
        } else {
          serverlessMonthlyUsd = Number((serverlessMonthlyUsd + lineUsd).toFixed(2));
        }
        totalVramGb += item.vramGb * qty;
        peakTokensPerSec += item.maxTokensPerSec * qty;
        plan.push({
          id: item.id,
          name: item.name,
          tier: item.tier,
          quantity: qty,
          unitMonthlyUsd: item.monthlyUsd,
          lineMonthlyUsd: lineUsd,
          lineMonthlyFormatted: SiteData.formatUsd(lineUsd)
        });
      }
    }
    const annualRunRateUsd = Number((monthlyTotalUsd * 12).toFixed(2));
    return {
      plan,
      monthlyTotalUsd,
      monthlyTotalFormatted: SiteData.formatUsd(monthlyTotalUsd),
      dedicatedMonthlyUsd,
      serverlessMonthlyUsd,
      annualRunRateUsd,
      annualRunRateFormatted: SiteData.formatUsd(annualRunRateUsd),
      totalVramGb,
      peakTokensPerSec
    };
  }

  getState() {
    const totals = this.computeTotals();
    return {
      version: this.version,
      catalog: SiteData.CATALOG.map((item) => ({
        ...item,
        monthlyFormatted: SiteData.formatUsd(item.monthlyUsd)
      })),
      regions: SiteData.REGIONS.map((r) => ({ ...r })),
      plan: totals.plan,
      monthlyTotalUsd: totals.monthlyTotalUsd,
      monthlyTotalFormatted: totals.monthlyTotalFormatted,
      dedicatedMonthlyUsd: totals.dedicatedMonthlyUsd,
      serverlessMonthlyUsd: totals.serverlessMonthlyUsd,
      annualRunRateUsd: totals.annualRunRateUsd,
      totalVramGb: totals.totalVramGb,
      peakTokensPerSec: totals.peakTokensPerSec,
      latestReservation: this.latestReservation ? { ...this.latestReservation } : null,
      policies: this.readPagePolicies()
    };
  }

  clearRefusal() {
    const err = document.querySelector("#reservation-error");
    if (err) {
      err.textContent = "";
      err.hidden = true;
    }
  }

  showRefusal(message, field) {
    const err = document.querySelector("#reservation-error");
    if (err) {
      err.textContent = message;
      err.hidden = false;
    }
    if (["workspaceName", "contactEmail", "region"].includes(field)) {
      const el = document.querySelector(`#field-${field}`);
      if (el && typeof el.setCustomValidity === "function") {
        el.setCustomValidity(message);
      }
    }
  }

  clearValidity() {
    for (const id of ["workspaceName", "contactEmail", "region"]) {
      const el = document.querySelector(`#field-${id}`);
      if (el && typeof el.setCustomValidity === "function") {
        el.setCustomValidity("");
      }
    }
  }

  addToPlan(id, quantity) {
    const item = this.findItem(id);
    if (!item) {
      return { ok: false, reason: `Unknown workload SKU "${id}".`, field: "id" };
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return { ok: false, reason: "Quantity must be an integer between 1 and 50.", field: "quantity" };
    }
    const next = (this.cart.get(id) || 0) + quantity;
    if (next > 50) {
      return { ok: false, reason: `Total quantity for ${item.name} cannot exceed 50.`, field: "quantity" };
    }
    this.cart.set(id, next);
    this.version += 1;
    this.clearRefusal();
    this.renderCart();
    return { ok: true, state: this.getState() };
  }

  setPlanQuantities(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, reason: "Provide at least one workload entry to update.", field: "items" };
    }
    const updates = new Map();
    for (const entry of items) {
      if (!entry || typeof entry.id !== "string" || !this.findItem(entry.id)) {
        return { ok: false, reason: `Unknown workload SKU "${entry?.id || ""}".`, field: "items" };
      }
      if (!Number.isInteger(entry.quantity) || entry.quantity < 0 || entry.quantity > 50) {
        return { ok: false, reason: "Each quantity must be an integer between 0 and 50.", field: "items" };
      }
      updates.set(entry.id, entry.quantity);
    }
    for (const [id, qty] of updates.entries()) {
      if (qty === 0) {
        this.cart.delete(id);
      } else {
        this.cart.set(id, qty);
      }
    }
    this.version += 1;
    this.clearRefusal();
    this.renderCart();
    return { ok: true, state: this.getState() };
  }

  replacePlanWith(id, quantity) {
    const updates = [...this.cart.keys()]
      .filter((existingId) => existingId !== id)
      .map((existingId) => ({ id: existingId, quantity: 0 }));
    updates.push({ id, quantity });
    return this.setPlanQuantities(updates);
  }

  static UNSAFE_TEXT_RE = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;

  checkReservation(rawArgs) {
    const args = rawArgs || {};
    const totals = this.computeTotals();
    if (totals.plan.length === 0) {
      return {
        ok: false,
        reason: "Your capacity plan is empty. Add at least one GPU node or serverless pack first.",
        field: "plan"
      };
    }
    const workspaceName = typeof args.workspaceName === "string" ? args.workspaceName.trim() : "";
    if (!workspaceName || workspaceName.length > 80 || InferDeskPage.UNSAFE_TEXT_RE.test(workspaceName)) {
      return {
        ok: false,
        reason: "Enter a workspace or project name (1 to 80 printable characters).",
        field: "workspaceName"
      };
    }
    const contactEmail = typeof args.contactEmail === "string" ? args.contactEmail.trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 120 || InferDeskPage.UNSAFE_TEXT_RE.test(contactEmail)) {
      return {
        ok: false,
        reason: "Enter a valid contact email address.",
        field: "contactEmail"
      };
    }
    const regionObj = this.findRegion(args.region);
    if (!regionObj) {
      return {
        ok: false,
        reason: `Choose a supported region: ${SiteData.REGIONS.map((r) => r.id).join(", ")}.`,
        field: "region"
      };
    }
    if (!Number.isInteger(args.expectedVersion) || args.expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `Your plan changed (version ${this.version}). Read the latest plan before submitting.`,
        field: "expectedVersion"
      };
    }
    const itemsSummary = totals.plan
      .map((line) => `${line.quantity}x ${line.name} (${line.lineMonthlyFormatted}/mo)`)
      .join("; ");
    return {
      ok: true,
      workspaceName,
      contactEmail,
      region: regionObj.id,
      regionLabel: regionObj.label,
      expectedVersion: this.version,
      itemsSummary,
      items: totals.plan,
      monthlyTotalUsd: totals.monthlyTotalUsd,
      monthlyTotalFormatted: totals.monthlyTotalFormatted,
      dedicatedMonthlyUsd: totals.dedicatedMonthlyUsd,
      serverlessMonthlyUsd: totals.serverlessMonthlyUsd,
      annualRunRateUsd: totals.annualRunRateUsd,
      totalVramGb: totals.totalVramGb,
      peakTokensPerSec: totals.peakTokensPerSec
    };
  }

  submitReservation(rawArgs) {
    const check = this.checkReservation(rawArgs);
    if (!check.ok) {
      this.showRefusal(check.reason, check.field);
      return check;
    }
    this.reservationCounter += 1;
    const requestId = `INF-${String(1000 + this.reservationCounter)}`;
    const reservationCode = `RSV-${String(this.reservationCounter).padStart(4, "0")}-${check.region.toUpperCase()}`;
    this.latestReservation = {
      requestId,
      workspaceName: check.workspaceName,
      contactEmail: check.contactEmail,
      region: check.region,
      regionLabel: check.regionLabel,
      monthlyTotalUsd: check.monthlyTotalUsd,
      monthlyTotalFormatted: check.monthlyTotalFormatted,
      dedicatedMonthlyUsd: check.dedicatedMonthlyUsd,
      serverlessMonthlyUsd: check.serverlessMonthlyUsd,
      annualRunRateUsd: check.annualRunRateUsd,
      totalVramGb: check.totalVramGb,
      peakTokensPerSec: check.peakTokensPerSec,
      items: check.items,
      versionSubmitted: this.version,
      sizingBasis: this.latestSizing
        ? {
            modelBillions: this.latestSizing.modelBillions,
            quantization: this.latestSizing.quantization,
            quantizationLabel: this.latestSizing.quantizationLabel,
            contextLengthK: this.latestSizing.contextLengthK,
            peakMultiplier: this.latestSizing.peakMultiplier,
            monthlyTokensMillions: this.latestSizing.monthlyTokensMillions,
            requiredVramGb: this.latestSizing.requiredVramGb,
            requiredSustainedTokPerSec: this.latestSizing.requiredSustainedTokPerSec,
            requiredPeakTokPerSec: this.latestSizing.requiredPeakTokPerSec
          }
        : null
    };
    this.reservationHistory = [{ ...this.latestReservation }, ...this.reservationHistory].slice(0, 5);
    this.clearRefusal();
    this.clearValidity();
    this.renderReservation();
    return {
      ok: true,
      receipt: { ...this.latestReservation },
      sly_data: {
        reservation_code: reservationCode
      }
    };
  }

  estimateWorkloadFit(rawArgs) {
    const sizing = SiteData.computeWorkloadFit(rawArgs);
    if (!sizing.ok) {
      return sizing;
    }
    this.latestSizing = sizing;
    this.renderSizing();
    this.renderCart();
    return this.latestSizing;
  }

  static sanitizeMdCell(value) {
    return String(value ?? "")
      .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\|/g, "\\|")
      .trim();
  }

  static sanitizeCsvCell(value, { numeric = false } = {}) {
    if (numeric && typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
    let text = String(value ?? "")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");
    if (/^[\s\t\r]*[=+\-@\t\r]/.test(text) || /^[=+\-@\t\r]/.test(text)) {
      text = `'${text}`;
    }
    if (/[",\r\n]/.test(text)) {
      return `"${text.replace(/"/g, "\"\"")}"`;
    }
    return text;
  }

  resolveSpendBreakdown(reservation) {
    if (
      Number.isFinite(Number(reservation.dedicatedMonthlyUsd))
      && Number.isFinite(Number(reservation.serverlessMonthlyUsd))
    ) {
      return {
        dedicatedMonthlyUsd: Number(Number(reservation.dedicatedMonthlyUsd).toFixed(2)),
        serverlessMonthlyUsd: Number(Number(reservation.serverlessMonthlyUsd).toFixed(2))
      };
    }
    let dedicatedMonthlyUsd = 0;
    let serverlessMonthlyUsd = 0;
    for (const row of reservation.items || []) {
      const sku = this.findItem(row.id);
      const tier = row.tier || sku?.tier;
      const lineUsd = Number.isFinite(Number(row.lineMonthlyUsd))
        ? Number(row.lineMonthlyUsd)
        : Number((Number(row.unitMonthlyUsd || sku?.monthlyUsd || 0) * Number(row.quantity || 0)).toFixed(2));
      if (tier === "gpu-node") {
        dedicatedMonthlyUsd = Number((dedicatedMonthlyUsd + lineUsd).toFixed(2));
      } else {
        serverlessMonthlyUsd = Number((serverlessMonthlyUsd + lineUsd).toFixed(2));
      }
    }
    return { dedicatedMonthlyUsd, serverlessMonthlyUsd };
  }

  buildQuoteMarkdown(reservation = this.latestReservation) {
    if (!reservation) {
      return "";
    }
    const policies = this.readPagePolicies();
    const annualRunRate = Number.isFinite(Number(reservation.monthlyTotalUsd))
      ? SiteData.formatUsd(Number(reservation.monthlyTotalUsd) * 12)
      : null;
    const spend = this.resolveSpendBreakdown(reservation);
    const sizing = reservation.sizingBasis !== undefined ? reservation.sizingBasis : this.latestSizing;
    const lines = [
      `# InferDesk Capacity Quote ${InferDeskPage.sanitizeMdCell(reservation.requestId)}`,
      "",
      `- **Workspace:** ${InferDeskPage.sanitizeMdCell(reservation.workspaceName)}`,
      `- **Contact:** ${InferDeskPage.sanitizeMdCell(reservation.contactEmail)}`,
      `- **Region:** ${InferDeskPage.sanitizeMdCell(reservation.regionLabel)} (\`${InferDeskPage.sanitizeMdCell(reservation.region)}\`)`,
      `- **Total VRAM:** ${reservation.totalVramGb} GB`,
      `- **Est. Peak Throughput:** ${reservation.peakTokensPerSec} tok/s`,
      `- **Estimated Monthly Total:** ${reservation.monthlyTotalFormatted}/mo`,
      `- **Spend Breakdown:** Dedicated GPUs ${SiteData.formatUsd(spend.dedicatedMonthlyUsd)}/mo · Serverless ${SiteData.formatUsd(spend.serverlessMonthlyUsd)}/mo`,
      ...(annualRunRate ? [`- **Estimated Annual Run Rate:** ${annualRunRate}/yr`] : []),
      ...(sizing ? [`- **Active Sizing Basis:** ${sizing.modelBillions}B ${sizing.quantizationLabel} @ ${sizing.contextLengthK}k (${sizing.requiredVramGb} GB VRAM, ${sizing.requiredPeakTokPerSec ?? sizing.requiredSustainedTokPerSec} tok/s target${Number(sizing.peakMultiplier || 1) > 1 ? ` @ ${sizing.peakMultiplier}x burst` : ""})`] : []),
      "",
      "## Selected Workloads",
      "| SKU | Qty | Unit Monthly | Line Monthly |",
      "| --- | ---: | ---: | ---: |",
      ...reservation.items.map(
        (row) => `| ${InferDeskPage.sanitizeMdCell(row.name)} (\`${InferDeskPage.sanitizeMdCell(row.id)}\`) | ${row.quantity} | ${SiteData.formatUsd(row.unitMonthlyUsd)} | ${row.lineMonthlyFormatted} |`
      ),
      "",
      "## Published Policies",
      `- ${policies.sla}`,
      `- ${policies.billing}`,
      `- ${policies.exclusions}`
    ];
    return `${lines.join("\n")}\n`;
  }

  buildQuoteJson(reservation = this.latestReservation) {
    if (!reservation) {
      return "";
    }
    const policies = this.readPagePolicies();
    const sizing = reservation.sizingBasis !== undefined ? reservation.sizingBasis : this.latestSizing;
    const spend = this.resolveSpendBreakdown(reservation);
    const payload = {
      schema: "inferdesk-quote/v1",
      requestId: reservation.requestId,
      workspaceName: reservation.workspaceName,
      contactEmail: reservation.contactEmail,
      region: reservation.region,
      regionLabel: reservation.regionLabel,
      totalVramGb: reservation.totalVramGb,
      peakTokensPerSec: reservation.peakTokensPerSec,
      monthlyTotalUsd: reservation.monthlyTotalUsd,
      dedicatedMonthlyUsd: spend.dedicatedMonthlyUsd,
      serverlessMonthlyUsd: spend.serverlessMonthlyUsd,
      annualRunRateUsd: Number((reservation.monthlyTotalUsd * 12).toFixed(2)),
      sizingBasis: sizing ? { ...sizing } : null,
      items: reservation.items.map((row) => ({ ...row })),
      policies
    };
    return `${JSON.stringify(payload, null, 2)}\n`;
  }

  buildQuoteCsv(reservation = this.latestReservation) {
    if (!reservation) {
      return "";
    }
    const spend = this.resolveSpendBreakdown(reservation);
    const sizing = reservation.sizingBasis !== undefined ? reservation.sizingBasis : this.latestSizing;
    const rows = [
      ["section", "key_or_sku", "value_or_qty", "unit_monthly_usd", "line_monthly_usd", "notes"],
      ["meta", "request_id", reservation.requestId, "", "", ""],
      ["meta", "workspace_name", reservation.workspaceName, "", "", ""],
      ["meta", "contact_email", reservation.contactEmail, "", "", ""],
      ["meta", "region", reservation.region, "", "", reservation.regionLabel || ""],
      ["summary", "dedicated_monthly_usd", "", "", spend.dedicatedMonthlyUsd.toFixed(2), ""],
      ["summary", "serverless_monthly_usd", "", "", spend.serverlessMonthlyUsd.toFixed(2), ""],
      ["summary", "monthly_total_usd", "", "", Number(reservation.monthlyTotalUsd).toFixed(2), `${reservation.totalVramGb} GB VRAM · ${reservation.peakTokensPerSec} tok/s`],
      ["summary", "annual_run_rate_usd", "", "", (Number(reservation.monthlyTotalUsd) * 12).toFixed(2), "12-month estimate"]
    ];
    if (sizing) {
      const burstNote = Number(sizing.peakMultiplier || 1) > 1
        ? ` · ${sizing.requiredPeakTokPerSec ?? sizing.requiredSustainedTokPerSec} tok/s peak (${sizing.peakMultiplier}x)`
        : "";
      rows.push([
        "sizing",
        `${sizing.modelBillions}B ${sizing.quantizationLabel}`,
        `${sizing.contextLengthK}k`,
        "",
        "",
        `${sizing.requiredVramGb} GB VRAM · ${sizing.requiredSustainedTokPerSec} tok/s sustained${burstNote} · ${sizing.monthlyTokensMillions}M tok/mo`
      ]);
    }
    for (const item of reservation.items || []) {
      rows.push([
        "workload",
        item.id,
        item.quantity,
        Number(item.unitMonthlyUsd).toFixed(2),
        Number(item.lineMonthlyUsd).toFixed(2),
        item.name
      ]);
    }
    return `${rows.map((cols) => cols.map((cell, idx) => InferDeskPage.sanitizeCsvCell(cell, { numeric: idx >= 2 && idx <= 4 })).join(",")).join("\n")}\n`;
  }

  reloadReservation(reservation) {
    if (!reservation || !Array.isArray(reservation.items)) {
      return { ok: false, reason: "Quote has no workload items to reload." };
    }
    const targetIds = new Set();
    const updates = [];
    for (const row of reservation.items) {
      if (row && this.findItem(row.id) && Number.isInteger(row.quantity) && row.quantity >= 1 && row.quantity <= 50) {
        targetIds.add(row.id);
        updates.push({ id: row.id, quantity: row.quantity });
      }
    }
    for (const existingId of this.cart.keys()) {
      if (!targetIds.has(existingId)) {
        updates.push({ id: existingId, quantity: 0 });
      }
    }
    if (updates.length === 0) {
      return { ok: false, reason: "No matching workloads found in quote." };
    }
    const res = this.setPlanQuantities(updates);
    if (!res.ok) {
      return res;
    }
    const wsEl = document.querySelector("#field-workspaceName");
    const emailEl = document.querySelector("#field-contactEmail");
    const regionEl = document.querySelector("#field-region");
    if (wsEl && typeof reservation.workspaceName === "string") wsEl.value = reservation.workspaceName;
    if (emailEl && typeof reservation.contactEmail === "string") emailEl.value = reservation.contactEmail;
    if (regionEl && this.findRegion(reservation.region)) regionEl.value = reservation.region;
    this.clearValidity();
    this.clearRefusal();
    this.clearSizingInvalid();
    if (reservation.sizingBasis && typeof reservation.sizingBasis.modelBillions === "number") {
      const sb = reservation.sizingBasis;
      const burst = Number(sb.peakMultiplier || 1);
      this.syncSizingInputs({
        modelBillions: sb.modelBillions,
        quantization: sb.quantization,
        contextLengthK: sb.contextLengthK,
        peakMultiplier: burst,
        monthlyTokensMillions: sb.monthlyTokensMillions
      });
      this.estimateWorkloadFit({
        modelBillions: sb.modelBillions,
        quantization: sb.quantization,
        contextLengthK: sb.contextLengthK,
        peakMultiplier: burst,
        monthlyTokensMillions: sb.monthlyTokensMillions
      });
    } else if (reservation.sizingBasis === null) {
      this.latestSizing = null;
      this.renderSizing();
      this.renderCart();
    }
    return res;
  }

  clearSizingInvalid() {
    for (const sel of ["#calc-model-b", "#calc-quant", "#calc-context-k", "#calc-burst", "#calc-tokens-m"]) {
      document.querySelector(sel)?.removeAttribute?.("aria-invalid");
    }
  }

  importQuoteJson(rawText) {
    if (typeof rawText !== "string" || rawText.trim().length === 0) {
      const res = { ok: false, reason: "Select a non-empty InferDesk quote JSON file." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    if (rawText.length > 65536) {
      const res = { ok: false, reason: "Quote JSON file exceeds the 64 KiB import limit." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const res = { ok: false, reason: "Invalid JSON syntax in quote file." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      const res = { ok: false, reason: "Quote file must contain a JSON object." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    if (parsed.schema !== undefined && parsed.schema !== "inferdesk-quote/v1") {
      const res = { ok: false, reason: `Unsupported quote schema "${String(parsed.schema)}"; expected inferdesk-quote/v1.` };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    if (!Array.isArray(parsed.items) || parsed.items.length === 0 || parsed.items.length > 10) {
      const res = { ok: false, reason: "Quote must include between 1 and 10 workload items." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    const seenIds = new Set();
    const cleanItems = [];
    for (const row of parsed.items) {
      if (!row || typeof row.id !== "string" || !this.findItem(row.id)) {
        const res = { ok: false, reason: `Unknown workload SKU "${String(row?.id || "")}" in quote.` };
        this.showRefusal(res.reason, "plan");
        return res;
      }
      if (seenIds.has(row.id)) {
        const res = { ok: false, reason: `Duplicate workload SKU "${row.id}" in quote.` };
        this.showRefusal(res.reason, "plan");
        return res;
      }
      if (!Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 50) {
        const res = { ok: false, reason: `Invalid quantity for "${row.id}"; must be an integer from 1 to 50.` };
        this.showRefusal(res.reason, "plan");
        return res;
      }
      seenIds.add(row.id);
      cleanItems.push({ id: row.id, quantity: row.quantity });
    }
    const workspaceName = parsed.workspaceName === undefined ? undefined : String(parsed.workspaceName).trim();
    if (workspaceName !== undefined && (!workspaceName || workspaceName.length > 80 || InferDeskPage.UNSAFE_TEXT_RE.test(workspaceName))) {
      const res = { ok: false, reason: "Quote workspaceName is invalid or contains unsafe control characters." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    const contactEmail = parsed.contactEmail === undefined ? undefined : String(parsed.contactEmail).trim();
    if (contactEmail !== undefined && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 120 || InferDeskPage.UNSAFE_TEXT_RE.test(contactEmail))) {
      const res = { ok: false, reason: "Quote contactEmail is invalid or contains unsafe control characters." };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    if (parsed.region !== undefined && !this.findRegion(parsed.region)) {
      const res = { ok: false, reason: `Unsupported region "${String(parsed.region)}" in quote.` };
      this.showRefusal(res.reason, "plan");
      return res;
    }
    let cleanSizingBasis = null;
    if (parsed.sizingBasis !== undefined && parsed.sizingBasis !== null) {
      if (typeof parsed.sizingBasis !== "object" || Array.isArray(parsed.sizingBasis)) {
        const res = { ok: false, reason: "Quote sizingBasis must be an object or null." };
        this.showRefusal(res.reason, "plan");
        return res;
      }
      const fitCheck = SiteData.computeWorkloadFit({
        modelBillions: parsed.sizingBasis.modelBillions,
        quantization: parsed.sizingBasis.quantization,
        contextLengthK: parsed.sizingBasis.contextLengthK,
        peakMultiplier: parsed.sizingBasis.peakMultiplier,
        monthlyTokensMillions: parsed.sizingBasis.monthlyTokensMillions
      });
      if (!fitCheck.ok) {
        const res = { ok: false, reason: `Invalid quote sizingBasis: ${fitCheck.reason}` };
        this.showRefusal(res.reason, "plan");
        return res;
      }
      cleanSizingBasis = {
        modelBillions: fitCheck.modelBillions,
        quantization: fitCheck.quantization,
        contextLengthK: fitCheck.contextLengthK,
        peakMultiplier: fitCheck.peakMultiplier,
        monthlyTokensMillions: fitCheck.monthlyTokensMillions
      };
    }
    const res = this.reloadReservation({
      requestId: typeof parsed.requestId === "string" && !InferDeskPage.UNSAFE_TEXT_RE.test(parsed.requestId) ? parsed.requestId.trim() : "Imported",
      workspaceName,
      contactEmail,
      region: parsed.region,
      items: cleanItems,
      sizingBasis: cleanSizingBasis
    });
    if (res.ok) {
      const statusEl = document.querySelector("#reservation-status");
      if (statusEl) {
        const label = typeof parsed.requestId === "string" && parsed.requestId.trim() && !InferDeskPage.UNSAFE_TEXT_RE.test(parsed.requestId)
          ? parsed.requestId.trim()
          : "quote";
        statusEl.textContent = `Imported ${label} into active plan (${res.state.monthlyTotalFormatted}/mo).`;
      }
    }
    return res;
  }

  syncSizingInputs({ modelBillions, quantization, contextLengthK, peakMultiplier = 1, monthlyTokensMillions }) {
    const modelInput = document.querySelector("#calc-model-b");
    const quantInput = document.querySelector("#calc-quant");
    const contextInput = document.querySelector("#calc-context-k");
    const burstInput = document.querySelector("#calc-burst");
    const tokensInput = document.querySelector("#calc-tokens-m");
    if (modelInput && modelBillions !== undefined) modelInput.value = String(modelBillions);
    if (quantInput && quantization !== undefined) quantInput.value = String(quantization);
    if (contextInput && contextLengthK !== undefined) contextInput.value = String(contextLengthK);
    if (burstInput && peakMultiplier !== undefined) burstInput.value = String(peakMultiplier);
    if (tokensInput && monthlyTokensMillions !== undefined) tokensInput.value = String(monthlyTokensMillions);
  }

  static triggerDownload(filename, content, mimeType) {
    if (!content || typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return false;
    }
    const blob = new Blob([content], { type: mimeType });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
    return true;
  }

  downloadLatestQuote(reservation = this.latestReservation) {
    const md = this.buildQuoteMarkdown(reservation);
    if (!md) return false;
    return InferDeskPage.triggerDownload(`${reservation.requestId.toLowerCase()}-quote.md`, md, "text/markdown;charset=utf-8");
  }

  downloadLatestQuoteJson(reservation = this.latestReservation) {
    const jsonText = this.buildQuoteJson(reservation);
    if (!jsonText) return false;
    return InferDeskPage.triggerDownload(`${reservation.requestId.toLowerCase()}-quote.json`, jsonText, "application/json;charset=utf-8");
  }

  downloadLatestQuoteCsv(reservation = this.latestReservation) {
    const csvText = this.buildQuoteCsv(reservation);
    if (!csvText) return false;
    return InferDeskPage.triggerDownload(`${reservation.requestId.toLowerCase()}-quote.csv`, csvText, "text/csv;charset=utf-8");
  }

  async copyLatestQuote() {
    const md = this.buildQuoteMarkdown();
    const copyBtn = document.querySelector("#copy-quote-btn");
    if (!md || typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      if (copyBtn) copyBtn.textContent = "Clipboard unavailable";
      return false;
    }
    try {
      await navigator.clipboard.writeText(md);
      if (copyBtn) {
        copyBtn.textContent = "Copied Quote (.md)";
      }
      return true;
    } catch {
      if (copyBtn) {
        copyBtn.textContent = "Clipboard blocked — download .md";
      }
      return false;
    }
  }

  bindEvents() {
    const filterEl = document.querySelector("#tier-filter");
    if (filterEl) {
      filterEl.addEventListener("change", () => {
        this.filterTier = filterEl.value;
        this.renderCatalog();
      });
    }

    const regionSelect = document.querySelector("#field-region");
    if (regionSelect) {
      regionSelect.replaceChildren();
      for (const region of SiteData.REGIONS) {
        regionSelect.append(new Option(region.label, region.id));
      }
    }

    const form = document.querySelector("#reservation-form");
    if (form) {
      for (const fieldSel of ["#field-workspaceName", "#field-contactEmail", "#field-region"]) {
        const fieldEl = document.querySelector(fieldSel);
        if (fieldEl) {
          const resetField = () => {
            this.clearValidity();
            this.clearRefusal();
          };
          fieldEl.addEventListener("input", resetField);
          fieldEl.addEventListener("change", resetField);
        }
      }
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        this.clearValidity();
        const workspaceName = document.querySelector("#field-workspaceName")?.value || "";
        const contactEmail = document.querySelector("#field-contactEmail")?.value || "";
        const region = document.querySelector("#field-region")?.value || "";
        const res = this.submitReservation({
          workspaceName,
          contactEmail,
          region,
          expectedVersion: this.version
        });
        if (!res.ok && res.field) {
          const target = document.querySelector(`#field-${res.field}`);
          target?.focus();
          target?.reportValidity?.();
        }
      });
    }

    const clearBtn = document.querySelector("#clear-plan-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        const items = [...this.cart.keys()].map((id) => ({ id, quantity: 0 }));
        if (items.length > 0) {
          this.setPlanQuantities(items);
        }
      });
    }

    const sizingForm = document.querySelector("#sizing-form");
    if (sizingForm) {
      for (const sel of ["#calc-model-b", "#calc-quant", "#calc-context-k", "#calc-burst", "#calc-tokens-m"]) {
        const inputEl = document.querySelector(sel);
        if (inputEl) {
          const clearInvalid = () => inputEl.removeAttribute?.("aria-invalid");
          inputEl.addEventListener("input", clearInvalid);
          inputEl.addEventListener("change", clearInvalid);
        }
      }
      sizingForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const sizingFieldMap = {
          modelBillions: document.querySelector("#calc-model-b"),
          quantization: document.querySelector("#calc-quant"),
          contextLengthK: document.querySelector("#calc-context-k"),
          peakMultiplier: document.querySelector("#calc-burst"),
          monthlyTokensMillions: document.querySelector("#calc-tokens-m")
        };
        this.clearSizingInvalid();
        const modelBillions = sizingFieldMap.modelBillions?.value;
        const quantization = sizingFieldMap.quantization?.value || "fp8";
        const contextLengthK = sizingFieldMap.contextLengthK?.value || "8";
        const peakMultiplier = sizingFieldMap.peakMultiplier?.value || "1";
        const monthlyTokensMillions = sizingFieldMap.monthlyTokensMillions?.value;
        const res = this.estimateWorkloadFit({ modelBillions, quantization, contextLengthK, peakMultiplier, monthlyTokensMillions });
        if (!res.ok) {
          if (res.field && sizingFieldMap[res.field]) {
            sizingFieldMap[res.field].setAttribute("aria-invalid", "true");
          }
          const out = document.querySelector("#calc-output");
          if (out) {
            out.className = "calc-output calc-error";
            out.textContent = res.reason;
          }
        }
      });
    }

    const presets = [
      ["#preset-32b", 32, "fp8", 8, 1, 100],
      ["#preset-70b", 70, "fp8", 8, 1, 150],
      ["#preset-128k", 70, "fp8", 128, 3, 200],
      ["#preset-253b", 253, "int4", 8, 1, 500]
    ];
    for (const [selector, modelB, quant, contextK, burst, tokensM] of presets) {
      const btn = document.querySelector(selector);
      if (btn) {
        btn.addEventListener("click", () => {
          this.clearSizingInvalid();
          this.syncSizingInputs({
            modelBillions: modelB,
            quantization: quant,
            contextLengthK: contextK,
            peakMultiplier: burst,
            monthlyTokensMillions: tokensM
          });
          this.estimateWorkloadFit({
            modelBillions: modelB,
            quantization: quant,
            contextLengthK: contextK,
            peakMultiplier: burst,
            monthlyTokensMillions: tokensM
          });
        });
      }
    }

    const exportBtn = document.querySelector("#export-quote-btn");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        this.downloadLatestQuote();
      });
    }

    const exportJsonBtn = document.querySelector("#export-json-btn");
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => {
        this.downloadLatestQuoteJson();
      });
    }

    const exportCsvBtn = document.querySelector("#export-csv-btn");
    if (exportCsvBtn) {
      exportCsvBtn.addEventListener("click", () => {
        this.downloadLatestQuoteCsv();
      });
    }

    const copyBtn = document.querySelector("#copy-quote-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        void this.copyLatestQuote();
      });
    }

    const importBtn = document.querySelector("#import-json-btn");
    const importInput = document.querySelector("#import-json-file");
    if (importBtn && importInput) {
      importBtn.addEventListener("click", () => {
        importInput.value = "";
        importInput.click();
      });
      importInput.addEventListener("change", async () => {
        const file = importInput.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          this.importQuoteJson(text);
        } catch {
          this.showRefusal("Could not read selected quote JSON file.", "plan");
        }
      });
    }
  }

  renderAll() {
    this.renderCatalog();
    this.renderCart();
    this.renderReservation();
    this.renderSizing();
  }

  renderCatalog() {
    const grid = document.querySelector("#catalog-grid");
    if (!grid) return;
    grid.replaceChildren();
    const visible = SiteData.CATALOG.filter(
      (item) => this.filterTier === "all" || item.tier === this.filterTier
    );
    for (const item of visible) {
      const card = document.createElement("article");
      card.className = "sku-card";
      card.dataset.skuId = item.id;

      const head = document.createElement("div");
      head.className = "sku-card-head";

      const title = document.createElement("h3");
      title.textContent = item.name;
      head.append(title);

      const inPlanQty = this.cart.get(item.id) || 0;
      if (inPlanQty > 0) {
        const pill = document.createElement("span");
        pill.className = "sku-in-plan";
        pill.textContent = `In plan: ${inPlanQty}`;
        head.append(pill);
      }

      const meta = document.createElement("p");
      meta.className = "sku-meta";
      meta.textContent = `${SiteData.formatUsd(item.monthlyUsd)} / ${item.billingUnit}`;

      const specs = document.createElement("p");
      specs.className = "sku-specs";
      specs.textContent = `VRAM: ${item.vramGb} GB | Throughput: ~${item.maxTokensPerSec} tok/s`;

      const nodes = [head, meta, specs];
      if (this.latestSizing) {
        const dedMatch = this.latestSizing.dedicatedOptions.find((opt) => opt.id === item.id);
        if (dedMatch) {
          const fitPill = document.createElement("p");
          const isBest = this.latestSizing.recommendedDedicated?.id === item.id;
          fitPill.className = `sku-fit-pill${isBest ? " is-best" : (!dedMatch.withinPolicyLimit ? " is-over-cap" : "")}`;
          fitPill.textContent = !dedMatch.withinPolicyLimit
            ? `Needs ${dedMatch.nodesNeeded}x (>50 cap)`
            : (isBest
                ? `Best dedicated fit (${dedMatch.nodesNeeded}x · ${dedMatch.bottleneck})`
                : `Fits workload (${dedMatch.nodesNeeded}x · ${dedMatch.bottleneck})`);
          nodes.push(fitPill);
        } else if (this.latestSizing.serverlessComparison.id === item.id) {
          const sv = this.latestSizing.serverlessComparison;
          const fitPill = document.createElement("p");
          const isLowest = this.latestSizing.lowerCostOption === item.id;
          fitPill.className = `sku-fit-pill${isLowest ? " is-best" : (!sv.withinPolicyLimit ? " is-over-cap" : "")}`;
          fitPill.textContent = !sv.withinPolicyLimit
            ? `Needs ${sv.packsNeeded} packs (>50 cap)`
            : (isLowest
                ? `Lowest-cost fit (${sv.packsNeeded} packs)`
                : `Serverless match (${sv.packsNeeded} packs)`);
          nodes.push(fitPill);
        }
      }

      const notes = document.createElement("p");
      notes.className = "sku-notes";
      notes.textContent = item.notes;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-add";
      btn.dataset.addId = item.id;
      btn.textContent = "Add to plan";
      btn.addEventListener("click", () => {
        this.addToPlan(item.id, 1);
      });

      nodes.push(notes, btn);
      card.append(...nodes);
      grid.append(card);
    }
  }

  renderCart() {
    this.renderCatalog();
    const list = document.querySelector("#plan-items");
    const totalEl = document.querySelector("#plan-total");
    const vramEl = document.querySelector("#plan-vram");
    const tpsEl = document.querySelector("#plan-tps");
    const verEl = document.querySelector("#plan-version");
    const countEl = document.querySelector("#plan-count");
    const totals = this.computeTotals();

    if (totalEl) totalEl.textContent = totals.monthlyTotalFormatted;
    if (vramEl) vramEl.textContent = `${totals.totalVramGb} GB`;
    if (tpsEl) tpsEl.textContent = `${totals.peakTokensPerSec} tok/s`;
    if (verEl) verEl.textContent = String(this.version);
    if (countEl) {
      const count = totals.plan.reduce((acc, row) => acc + row.quantity, 0);
      countEl.textContent = String(count);
    }
    const clearBtn = document.querySelector("#clear-plan-btn");
    if (clearBtn) {
      clearBtn.disabled = totals.plan.length === 0;
    }

    const fitBanner = document.querySelector("#plan-fit-banner");
    if (fitBanner) {
      if (this.latestSizing && totals.plan.length > 0) {
        const reqVram = this.latestSizing.requiredVramGb;
        const reqTps = this.latestSizing.requiredPeakTokPerSec ?? this.latestSizing.requiredSustainedTokPerSec;
        const hasGpu = totals.dedicatedMonthlyUsd > 0;
        const vramMet = totals.totalVramGb >= reqVram;
        const tpsMet = totals.peakTokensPerSec >= reqTps;
        fitBanner.hidden = false;
        if (!hasGpu) {
          fitBanner.className = "fit-banner fit-ok";
          fitBanner.textContent = `Serverless mode active (managed VRAM & throughput for ${reqVram} GB / ${reqTps} tok/s target).`;
        } else if (vramMet && tpsMet) {
          fitBanner.className = "fit-banner fit-ok";
          fitBanner.textContent = `VRAM Target Met: ${totals.totalVramGb} GB provisioned >= ${reqVram} GB required · Throughput OK: ${totals.peakTokensPerSec} >= ${reqTps} tok/s.`;
        } else if (!vramMet && tpsMet) {
          const gap = Number((reqVram - totals.totalVramGb).toFixed(1));
          fitBanner.className = "fit-banner fit-warn";
          fitBanner.textContent = `VRAM Shortfall: ${totals.totalVramGb} GB / ${reqVram} GB required (+${gap} GB needed).`;
        } else if (vramMet && !tpsMet) {
          const tpsGap = Number((reqTps - totals.peakTokensPerSec).toFixed(1));
          fitBanner.className = "fit-banner fit-warn";
          fitBanner.textContent = `Throughput Shortfall: ${totals.peakTokensPerSec} / ${reqTps} tok/s required (+${tpsGap} tok/s needed; VRAM OK).`;
        } else {
          const vramGap = Number((reqVram - totals.totalVramGb).toFixed(1));
          const tpsGap = Number((reqTps - totals.peakTokensPerSec).toFixed(1));
          fitBanner.className = "fit-banner fit-warn";
          fitBanner.textContent = `VRAM Shortfall: ${totals.totalVramGb} GB / ${reqVram} GB (+${vramGap} GB) & Throughput Shortfall: ${totals.peakTokensPerSec} / ${reqTps} tok/s (+${tpsGap} tok/s).`;
        }
      } else {
        fitBanner.hidden = true;
      }
    }

    const breakdownEl = document.querySelector("#plan-breakdown");
    const gpuBar = document.querySelector("#breakdown-gpu-bar");
    const apiBar = document.querySelector("#breakdown-api-bar");
    const breakdownSummary = document.querySelector("#breakdown-summary");
    if (breakdownEl && gpuBar && apiBar && breakdownSummary) {
      if (totals.monthlyTotalUsd > 0) {
        const gpuPct = Math.round((totals.dedicatedMonthlyUsd / totals.monthlyTotalUsd) * 100);
        const apiPct = 100 - gpuPct;
        gpuBar.style.width = `${gpuPct}%`;
        apiBar.style.width = `${apiPct}%`;
        breakdownSummary.textContent = `Dedicated GPUs: ${SiteData.formatUsd(totals.dedicatedMonthlyUsd)} (${gpuPct}%) · Serverless: ${SiteData.formatUsd(totals.serverlessMonthlyUsd)} (${apiPct}%) · Annualized: ${totals.annualRunRateFormatted}/yr`;
        breakdownEl.hidden = false;
      } else {
        breakdownEl.hidden = true;
      }
    }

    if (!list) return;
    list.replaceChildren();
    if (totals.plan.length === 0) {
      const empty = document.createElement("li");
      empty.className = "plan-empty";
      empty.textContent = "No workloads selected yet. Add a GPU node or serverless pack from the catalog.";
      list.append(empty);
      return;
    }

    for (const row of totals.plan) {
      const li = document.createElement("li");
      li.className = "plan-row";
      li.dataset.skuId = row.id;

      const label = document.createElement("span");
      label.className = "plan-row-name";
      label.textContent = `${row.name} x${row.quantity} (${row.lineMonthlyFormatted}/mo)`;

      const actions = document.createElement("div");
      actions.className = "plan-row-actions";

      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.textContent = "-";
      minusBtn.setAttribute("aria-label", `Decrease ${row.name}`);
      minusBtn.addEventListener("click", () => {
        this.setPlanQuantities([{ id: row.id, quantity: row.quantity - 1 }]);
      });

      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.textContent = "+";
      plusBtn.setAttribute("aria-label", `Increase ${row.name}`);
      plusBtn.addEventListener("click", () => {
        this.addToPlan(row.id, 1);
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-remove";
      removeBtn.textContent = "×";
      removeBtn.setAttribute("aria-label", `Remove ${row.name}`);
      removeBtn.addEventListener("click", () => {
        this.setPlanQuantities([{ id: row.id, quantity: 0 }]);
      });

      actions.append(minusBtn, plusBtn, removeBtn);
      li.append(label, actions);
      list.append(li);
    }
  }

  renderSizing() {
    const out = document.querySelector("#calc-output");
    if (!out) return;
    if (!this.latestSizing) {
      out.className = "calc-output";
      out.textContent = "Enter model size, quantization, context window, and monthly token volume to compare dedicated GPU nodes vs serverless packs.";
      return;
    }
    const s = this.latestSizing;
    out.className = "calc-output";
    out.replaceChildren();

    const p1 = document.createElement("p");
    const burstText = s.peakMultiplier > 1
      ? `${s.requiredSustainedTokPerSec} tok/s avg -> ${s.requiredPeakTokPerSec} tok/s peak (${s.peakMultiplier}x burst)`
      : `${s.requiredSustainedTokPerSec} tok/s sustained`;
    p1.textContent = `Estimated requirements: ${s.requiredVramGb} GB VRAM & ${burstText} (${s.modelBillions}B @ ${s.quantizationLabel}, ${s.contextLengthK}k context, +${s.kvHeadroomPct}% KV-cache headroom).`;

    const p2 = document.createElement("p");
    if (s.recommendedDedicated) {
      const r = s.recommendedDedicated;
      p2.textContent = `Best dedicated fit: ${r.nodesNeeded}x ${r.name} (${r.totalVramGb} GB VRAM, ~${r.peakTokensPerSec} tok/s, ${r.bottleneck}-sized) at ${r.monthlyFormatted}/mo (~${SiteData.formatUsd(r.effectiveUsdPer1MTokens)}/1M tok).`;
    } else {
      p2.textContent = "Dedicated GPU fit exceeds the 50-node single-SKU quote cap; contact engineering for custom bare-metal.";
    }

    const p3 = document.createElement("p");
    const sv = s.serverlessComparison;
    let p3Text = sv.withinPolicyLimit
      ? `Serverless baseline (${s.monthlyTokensMillions}M tokens/mo): ${sv.packsNeeded}x ${sv.name} at ${sv.monthlyFormatted}/mo (~${SiteData.formatUsd(sv.effectiveUsdPer1MTokens)}/1M tok).`
      : `Serverless ${sv.name} volume (${sv.packsNeeded} packs) exceeds the 50-pack single-SKU limit.`;
    if (s.monthlySavingsFormatted !== null) {
      if (s.breakEvenTokensMillions !== null) {
        p3Text += ` Estimated savings: ${s.monthlySavingsFormatted}/mo (dedicated beats serverless above ~${s.breakEvenTokensMillions}M tokens/mo).`;
      } else if (s.vramBreakEvenTokensMillions !== null) {
        p3Text += ` Estimated savings: ${s.monthlySavingsFormatted}/mo (serverless stays lower cost across 50M–2,500M tokens/mo at ${s.peakMultiplier}x burst scaling; fixed-cluster VRAM crossover without throughput scaling: ~${s.vramBreakEvenTokensMillions}M tokens/mo).`;
      }
    }
    p3.textContent = p3Text;

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";
    const table = document.createElement("table");
    table.className = "sizing-table";
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const col of ["Option", "Qty", "Capacity", "Est. Monthly", "$/1M tok", "Fit", "Action"]) {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.append(th);
    }
    thead.append(headRow);
    const tbody = document.createElement("tbody");

    const rows = [
      ...s.dedicatedOptions.map((opt) => ({
        id: opt.id,
        name: opt.name,
        count: opt.nodesNeeded,
        qty: `${opt.nodesNeeded} node(s)`,
        cap: `${opt.totalVramGb} GB (${opt.vramUtilPct}%) · ${opt.peakTokensPerSec} tok/s (${opt.throughputUtilPct}%)`,
        monthly: opt.monthlyFormatted,
        per1M: SiteData.formatUsd(opt.effectiveUsdPer1MTokens),
        withinLimit: opt.withinPolicyLimit,
        bottleneck: opt.bottleneck
      })),
      {
        id: sv.id,
        name: sv.name,
        count: sv.packsNeeded,
        qty: `${sv.packsNeeded} pack(s)`,
        cap: `${sv.packsNeeded * 50}M tok/mo`,
        monthly: sv.monthlyFormatted,
        per1M: SiteData.formatUsd(sv.effectiveUsdPer1MTokens),
        withinLimit: sv.withinPolicyLimit,
        bottleneck: "managed"
      }
    ];
    for (const row of rows) {
      const tr = document.createElement("tr");
      const isBest = row.id === s.lowerCostOption;
      if (isBest) tr.className = "is-best-row";
      const statusText = !row.withinLimit ? ">50 cap" : (isBest ? `Best cost (${row.bottleneck})` : `Eligible (${row.bottleneck})`);
      for (const val of [row.name, row.qty, row.cap, row.monthly, row.per1M, statusText]) {
        const td = document.createElement("td");
        td.textContent = val;
        tr.append(td);
      }
      const actionTd = document.createElement("td");
      if (row.withinLimit) {
        const useBtn = document.createElement("button");
        useBtn.type = "button";
        useBtn.className = "btn-secondary table-use-btn";
        useBtn.textContent = "Use";
        useBtn.setAttribute("aria-label", `Use ${row.count}x ${row.name}`);
        useBtn.addEventListener("click", () => {
          this.replacePlanWith(row.id, row.count);
        });
        actionTd.append(useBtn);
      } else {
        actionTd.textContent = "—";
      }
      tr.append(actionTd);
      tbody.append(tr);
    }
    table.append(thead, tbody);
    tableWrap.append(table);

    out.append(p1, p2, p3, tableWrap);

    if (s.recommendedPlanItem) {
      const item = s.recommendedPlanItem;
      const replaceBtn = document.createElement("button");
      replaceBtn.type = "button";
      replaceBtn.className = "btn-secondary calc-apply-btn";
      replaceBtn.textContent = `Replace Plan with ${item.quantity}x ${item.name}`;
      replaceBtn.addEventListener("click", () => {
        this.replacePlanWith(item.id, item.quantity);
      });

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "btn-add calc-apply-btn";
      applyBtn.textContent = `Add ${item.quantity}x ${item.name} to Plan`;
      applyBtn.addEventListener("click", () => {
        this.addToPlan(item.id, item.quantity);
      });
      out.append(replaceBtn, applyBtn);
    }
  }

  renderReservation() {
    const out = document.querySelector("#reservation-status");
    const exportBtn = document.querySelector("#export-quote-btn");
    const exportJsonBtn = document.querySelector("#export-json-btn");
    const exportCsvBtn = document.querySelector("#export-csv-btn");
    const copyBtn = document.querySelector("#copy-quote-btn");
    const historyEl = document.querySelector("#reservation-history");
    if (exportBtn) {
      exportBtn.hidden = !this.latestReservation;
    }
    if (exportJsonBtn) {
      exportJsonBtn.hidden = !this.latestReservation;
    }
    if (exportCsvBtn) {
      exportCsvBtn.hidden = !this.latestReservation;
    }
    if (copyBtn) {
      copyBtn.hidden = !this.latestReservation;
      copyBtn.textContent = "Copy Quote (.md)";
    }
    if (out) {
      if (!this.latestReservation) {
        out.textContent = "No capacity reservation submitted yet.";
      } else {
        const r = this.latestReservation;
        out.textContent = `Submitted ${r.requestId} for ${r.workspaceName} (${r.regionLabel}): ${r.monthlyTotalFormatted}/mo across ${r.items.length} workload SKU(s).`;
      }
    }
    if (historyEl) {
      historyEl.replaceChildren();
      for (const item of this.reservationHistory) {
        const li = document.createElement("li");
        li.className = "plan-row";
        const summary = document.createElement("span");
        summary.textContent = `${item.requestId} — ${item.workspaceName} (${item.region}): ${item.monthlyTotalFormatted}/mo`;
        const actions = document.createElement("div");
        actions.className = "history-actions";
        const reloadBtn = document.createElement("button");
        reloadBtn.type = "button";
        reloadBtn.className = "btn-secondary history-reload-btn";
        reloadBtn.textContent = "Reload";
        reloadBtn.setAttribute("aria-label", `Reload quote ${item.requestId}`);
        reloadBtn.addEventListener("click", () => {
          this.reloadReservation(item);
        });
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "btn-secondary history-export-btn";
        dlBtn.textContent = ".md";
        dlBtn.setAttribute("aria-label", `Download quote ${item.requestId}`);
        dlBtn.addEventListener("click", () => {
          this.downloadLatestQuote(item);
        });
        const dlJsonBtn = document.createElement("button");
        dlJsonBtn.type = "button";
        dlJsonBtn.className = "btn-secondary history-export-btn";
        dlJsonBtn.textContent = ".json";
        dlJsonBtn.setAttribute("aria-label", `Download JSON quote ${item.requestId}`);
        dlJsonBtn.addEventListener("click", () => {
          this.downloadLatestQuoteJson(item);
        });
        const dlCsvBtn = document.createElement("button");
        dlCsvBtn.type = "button";
        dlCsvBtn.className = "btn-secondary history-export-btn";
        dlCsvBtn.textContent = ".csv";
        dlCsvBtn.setAttribute("aria-label", `Download CSV quote ${item.requestId}`);
        dlCsvBtn.addEventListener("click", () => {
          this.downloadLatestQuoteCsv(item);
        });
        actions.append(reloadBtn, dlBtn, dlJsonBtn, dlCsvBtn);
        li.append(summary, actions);
        historyEl.append(li);
      }
    }
  }
}

export class App {
  static page = new InferDeskPage();
}
