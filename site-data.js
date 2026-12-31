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

  static formatUsd(amount) {
    return `$${Number(amount).toFixed(2)}`;
  }
}
