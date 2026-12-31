/**
 * Public clean-room compute & inference catalog data for InferDesk.
 * Shared by both script.js and bridge/bridge-actions.js (no DOM access here).
 */
export class SiteData {
  static CATALOG = [
    {
      id: "gpu-h100-node",
      name: "H100 80GB Single-GPU Node",
      tier: "gpu-node",
      billingUnit: "node / month (730h)",
      monthlyUsd: 1642.50,
      vramGb: 80,
      maxTokensPerSec: 190,
      notes: "Dedicated PCIe/SXM H100 node for 32B-70B FP8 vLLM serving."
    },
    {
      id: "gpu-l40s-node",
      name: "L40S 48GB Inference Node",
      tier: "gpu-node",
      billingUnit: "node / month (730h)",
      monthlyUsd: 788.40,
      vramGb: 48,
      maxTokensPerSec: 115,
      notes: "Cost-efficient Ada Lovelace node for 8B-32B quantized models and embeddings."
    },
    {
      id: "gpu-mi300x-node",
      name: "MI300X 192GB High-VRAM Node",
      tier: "gpu-node",
      billingUnit: "node / month (730h)",
      monthlyUsd: 2117.00,
      vramGb: 192,
      maxTokensPerSec: 230,
      notes: "Single-node 192GB HBM3 capacity for 120B-253B models without multi-node sharding."
    },
    {
      id: "api-qwen3-32b",
      name: "Serverless Qwen3-32B Pack (50M tokens/mo)",
      tier: "serverless-api",
      billingUnit: "50M blended tokens / month",
      monthlyUsd: 18.00,
      vramGb: 0,
      maxTokensPerSec: 140,
      notes: "Managed OpenAI-compatible endpoint with JSON-schema tool-calling support."
    },
    {
      id: "api-nemotron-253b",
      name: "Serverless Nemotron-Ultra-253B Pack (50M tokens/mo)",
      tier: "serverless-api",
      billingUnit: "50M blended tokens / month",
      monthlyUsd: 65.00,
      vramGb: 0,
      maxTokensPerSec: 85,
      notes: "High-reasoning open-weight tier suited for verification and cascade escalation."
    },
    {
      id: "api-embed-bge-m3",
      name: "Serverless BGE-M3 Embeddings (200M tokens/mo)",
      tier: "serverless-api",
      billingUnit: "200M input tokens / month",
      monthlyUsd: 8.00,
      vramGb: 0,
      maxTokensPerSec: 950,
      notes: "Multilingual dense + sparse retrieval embeddings with 8,192-token context."
    }
  ];

  static REGIONS = [
    { id: "us-east", label: "US East (Virginia)" },
    { id: "eu-central", label: "EU Central (Frankfurt)" },
    { id: "ap-sg", label: "Asia Pacific (Singapore)" }
  ];

  static POLICIES = {
    sla: "SLA & Provisioning: Dedicated GPU nodes carry a 99.9% uptime SLA and provision within 24 business hours across US East, EU Central, and Singapore.",
    billing: "Billing Basis: All monthly estimates assume 730 hours/month for dedicated GPUs and non-rollover monthly token allowances; no payment is collected on this quote desk.",
    exclusions: "Not Supported Here: Live credit-card checkout, custom bare-metal quotes above 50 units per SKU, multi-region split reservations in one request, and editing or cancelling submitted quotes online."
  };

  static QUANTIZATION_BYTES = {
    fp8: { label: "FP8 (8-bit)", bytesPerParam: 1.0 },
    bf16: { label: "BF16 (16-bit)", bytesPerParam: 2.0 },
    int4: { label: "INT4 (4-bit)", bytesPerParam: 0.55 }
  };

  static BILLING_SECONDS_PER_MONTH = 730 * 3600;

  static ESTIMATE_WORKLOAD_SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["modelBillions", "quantization", "monthlyTokensMillions"],
    properties: {
      modelBillions: {
        type: "number",
        minimum: 1,
        maximum: 1000,
        description: "Model parameter count in billions (e.g., 32, 70)."
      },
      quantization: {
        type: "string",
        enum: ["fp8", "bf16", "int4"],
        description: "Weight precision."
      },
      monthlyTokensMillions: {
        type: "number",
        minimum: 1,
        maximum: 10000,
        description: "Expected monthly token volume in millions."
      },
      contextLengthK: {
        type: "number",
        minimum: 1,
        maximum: 256,
        description: "Optional max context length in thousands of tokens (default 8; adds KV-cache VRAM headroom above 8k)."
      },
      peakMultiplier: {
        type: "number",
        minimum: 1,
        maximum: 10,
        description: "Optional daytime burst multiplier over 730h average throughput (1 to 10, default 1)."
      }
    }
  };

  static formatUsd(amount) {
    return `$${Number(amount).toFixed(2)}`;
  }

  /**
   * Shared deterministic workload sizing model used by both local page tools
   * and the cross-site read bridge so VRAM, throughput, and cost stay aligned.
   */
  static computeWorkloadFit(rawArgs) {
    const args = rawArgs || {};
    const modelBillions = Number(args.modelBillions);
    if (!Number.isFinite(modelBillions) || modelBillions < 1 || modelBillions > 1000) {
      return { ok: false, reason: "Model size must be between 1 and 1000 billion parameters.", field: "modelBillions" };
    }
    const quantSpec = SiteData.QUANTIZATION_BYTES[args.quantization];
    if (!quantSpec) {
      return { ok: false, reason: "Quantization must be one of: fp8, bf16, int4.", field: "quantization" };
    }
    const monthlyTokensMillions = Number(args.monthlyTokensMillions);
    if (!Number.isFinite(monthlyTokensMillions) || monthlyTokensMillions < 1 || monthlyTokensMillions > 10000) {
      return { ok: false, reason: "Monthly volume must be between 1 and 10000 million tokens.", field: "monthlyTokensMillions" };
    }
    const contextLengthK = args.contextLengthK === undefined ? 8 : Number(args.contextLengthK);
    if (!Number.isFinite(contextLengthK) || contextLengthK < 1 || contextLengthK > 256) {
      return { ok: false, reason: "Context length must be between 1 and 256 (in thousands of tokens).", field: "contextLengthK" };
    }
    const peakMultiplier = args.peakMultiplier === undefined ? 1 : Number(args.peakMultiplier);
    if (!Number.isFinite(peakMultiplier) || peakMultiplier < 1 || peakMultiplier > 10) {
      return { ok: false, reason: "Traffic burst multiplier must be between 1 and 10.", field: "peakMultiplier" };
    }

    const kvMultiplier = contextLengthK <= 8
      ? 1.2
      : Number((1.2 + ((contextLengthK - 8) / 120) * 0.35).toFixed(3));
    const kvHeadroomPct = Math.round((kvMultiplier - 1) * 100);
    const requiredVramGb = Number((modelBillions * quantSpec.bytesPerParam * kvMultiplier).toFixed(1));
    const requiredSustainedTokPerSec = Number(
      ((monthlyTokensMillions * 1_000_000) / SiteData.BILLING_SECONDS_PER_MONTH).toFixed(1)
    );
    const requiredPeakTokPerSec = Number((requiredSustainedTokPerSec * peakMultiplier).toFixed(1));

    const dedicatedOptions = [];
    for (const sku of SiteData.CATALOG.filter((item) => item.tier === "gpu-node")) {
      const vramNodesNeeded = Math.ceil(requiredVramGb / sku.vramGb);
      const throughputNodesNeeded = Math.ceil(requiredPeakTokPerSec / sku.maxTokensPerSec);
      const nodesNeeded = Math.max(vramNodesNeeded, throughputNodesNeeded);
      const bottleneck = throughputNodesNeeded > vramNodesNeeded
        ? "throughput"
        : (vramNodesNeeded > throughputNodesNeeded ? "vram" : "balanced");
      const withinLimit = nodesNeeded <= 50;
      const totalVramGb = sku.vramGb * nodesNeeded;
      const peakTokensPerSec = sku.maxTokensPerSec * nodesNeeded;
      const vramUtilPct = Number(((requiredVramGb / totalVramGb) * 100).toFixed(1));
      const throughputUtilPct = Number(((requiredPeakTokPerSec / peakTokensPerSec) * 100).toFixed(1));
      const monthlyUsd = Number((sku.monthlyUsd * nodesNeeded).toFixed(2));
      dedicatedOptions.push({
        id: sku.id,
        name: sku.name,
        nodesNeeded,
        vramNodesNeeded,
        throughputNodesNeeded,
        bottleneck,
        withinPolicyLimit: withinLimit,
        totalVramGb,
        peakTokensPerSec,
        vramUtilPct,
        throughputUtilPct,
        monthlyUsd,
        monthlyFormatted: SiteData.formatUsd(monthlyUsd)
      });
    }
    const validDedicated = dedicatedOptions.filter((opt) => opt.withinPolicyLimit);
    validDedicated.sort((a, b) => a.monthlyUsd - b.monthlyUsd || b.totalVramGb - a.totalVramGb || b.peakTokensPerSec - a.peakTokensPerSec);
    const recommendedDedicated = validDedicated[0] || null;

    for (const opt of dedicatedOptions) {
      opt.effectiveUsdPer1MTokens = Number((opt.monthlyUsd / monthlyTokensMillions).toFixed(2));
    }

    const packId = modelBillions <= 35 ? "api-qwen3-32b" : "api-nemotron-253b";
    const packSku = SiteData.CATALOG.find((item) => item.id === packId);
    const packsNeeded = Math.ceil(monthlyTokensMillions / 50);
    const serverlessMonthlyUsd = Number((packSku.monthlyUsd * packsNeeded).toFixed(2));
    const serverlessComparison = {
      id: packSku.id,
      name: packSku.name,
      packsNeeded,
      withinPolicyLimit: packsNeeded <= 50,
      monthlyUsd: serverlessMonthlyUsd,
      monthlyFormatted: SiteData.formatUsd(serverlessMonthlyUsd),
      effectiveUsdPer1MTokens: Number((serverlessMonthlyUsd / monthlyTokensMillions).toFixed(2))
    };

    let lowerCostOption = "custom-quote-required";
    let recommendedPlanItem = null;
    if (recommendedDedicated && serverlessComparison.withinPolicyLimit) {
      if (serverlessComparison.monthlyUsd <= recommendedDedicated.monthlyUsd) {
        lowerCostOption = serverlessComparison.id;
        recommendedPlanItem = {
          id: serverlessComparison.id,
          name: serverlessComparison.name,
          quantity: serverlessComparison.packsNeeded
        };
      } else {
        lowerCostOption = recommendedDedicated.id;
        recommendedPlanItem = {
          id: recommendedDedicated.id,
          name: recommendedDedicated.name,
          quantity: recommendedDedicated.nodesNeeded
        };
      }
    } else if (recommendedDedicated) {
      lowerCostOption = recommendedDedicated.id;
      recommendedPlanItem = {
        id: recommendedDedicated.id,
        name: recommendedDedicated.name,
        quantity: recommendedDedicated.nodesNeeded
      };
    } else if (serverlessComparison.withinPolicyLimit) {
      lowerCostOption = serverlessComparison.id;
      recommendedPlanItem = {
        id: serverlessComparison.id,
        name: serverlessComparison.name,
        quantity: serverlessComparison.packsNeeded
      };
    }

    const monthlySavingsUsd = (recommendedDedicated && serverlessComparison.withinPolicyLimit)
      ? Number(Math.abs(recommendedDedicated.monthlyUsd - serverlessComparison.monthlyUsd).toFixed(2))
      : null;
    const vramBreakEvenTokensMillions = recommendedDedicated
      ? Math.ceil(recommendedDedicated.monthlyUsd / packSku.monthlyUsd) * 50
      : null;
    const gpuSkus = SiteData.CATALOG.filter((item) => item.tier === "gpu-node");
    let breakEvenTokensMillions = null;
    for (let vol = 50; vol <= 2500; vol += 50) {
      const volTps = ((vol * 1_000_000) / SiteData.BILLING_SECONDS_PER_MONTH) * peakMultiplier;
      let cheapestDedUsd = Infinity;
      for (const sku of gpuSkus) {
        const nodes = Math.max(
          Math.ceil(requiredVramGb / sku.vramGb),
          Math.ceil(volTps / sku.maxTokensPerSec)
        );
        if (nodes <= 50) {
          cheapestDedUsd = Math.min(cheapestDedUsd, Number((sku.monthlyUsd * nodes).toFixed(2)));
        }
      }
      const servUsd = Number((packSku.monthlyUsd * Math.ceil(vol / 50)).toFixed(2));
      if (cheapestDedUsd < servUsd) {
        breakEvenTokensMillions = vol;
        break;
      }
    }

    return {
      ok: true,
      modelBillions,
      quantization: args.quantization,
      quantizationLabel: quantSpec.label,
      contextLengthK,
      peakMultiplier,
      kvMultiplier,
      kvHeadroomPct,
      monthlyTokensMillions,
      requiredVramGb,
      requiredSustainedTokPerSec,
      requiredPeakTokPerSec,
      dedicatedOptions,
      recommendedDedicated,
      serverlessComparison,
      lowerCostOption,
      recommendedPlanItem,
      monthlySavingsUsd,
      monthlySavingsFormatted: monthlySavingsUsd !== null ? SiteData.formatUsd(monthlySavingsUsd) : null,
      breakEvenTokensMillions,
      vramBreakEvenTokensMillions
    };
  }
}
