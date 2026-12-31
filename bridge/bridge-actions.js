import { SiteData } from "../site-data.js";
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Shares InferDesk's read-only public catalog and SLA/billing policies with other
 * Open Agentic Web sites through the hidden action bridge.
 */
class BridgeActions {
  static EVERY_SITE = ["*"];
  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.estimateWorkloadFitAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read InferDesk's public GPU/serverless catalog, supported regions, and SLA/billing policies. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: BridgeActions.readState
    };
  }

  static estimateWorkloadFitAction() {
    return {
      name: "estimate_workload_fit",
      description: "Read-only sizing calculator comparing dedicated GPU nodes vs serverless token packs for a model size, quantization, monthly volume, and optional context length.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: SiteData.ESTIMATE_WORKLOAD_SCHEMA,
      execute: (args) => SiteData.computeWorkloadFit(args)
    };
  }

  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    return {
      catalog: SiteData.CATALOG.map((item) => ({
        ...item,
        monthlyFormatted: SiteData.formatUsd(item.monthlyUsd)
      })),
      regions: SiteData.REGIONS.map((r) => ({ ...r })),
      policies: {
        sla: page.querySelector("#policy-sla")?.textContent.trim() || "",
        billing: page.querySelector("#policy-billing")?.textContent.trim() || "",
        exclusions: page.querySelector("#policy-exclusions")?.textContent.trim() || ""
      }
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
