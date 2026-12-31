import { App } from "./script.js";

/**
 * Registers InferDesk site actions for the Open Agentic Web browser runtime.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.estimateWorkloadFitAction());
    actions.register(SiteActions.addToPlanAction());
    actions.register(SiteActions.setPlanQuantitiesAction());
    actions.register(SiteActions.submitReservationAction());
  }

  static estimateWorkloadFitAction() {
    return {
      name: "estimate_workload_fit",
      description: "Read-only sizing calculator comparing dedicated GPU nodes vs serverless token packs for a model size, quantization, monthly token volume, and optional context length.",
      effect: "read",
      inputSchema: {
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
          }
        }
      },
      execute: (args) => App.page.estimateWorkloadFit(args)
    };
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read the compute catalog, regions, current plan items, version, latest reservation, and page policies. Call before answering pricing/policy questions or submitting.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: () => App.page.getState()
    };
  }

  static addToPlanAction() {
    return {
      name: "add_to_plan",
      description: "Call it only when the visitor asks, with a SKU id from website_get_site_state. Adds quantity of one compute or token pack to the visible capacity plan.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "quantity"],
        properties: {
          id: {
            type: "string",
            enum: App.page.catalogIds(),
            description: "Catalog SKU id from website_get_site_state."
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 50,
            description: "Units to add (1 to 50)."
          }
        }
      },
      execute: (args) => App.page.addToPlan(args.id, args.quantity)
    };
  }

  static setPlanQuantitiesAction() {
    return {
      name: "set_plan_quantities",
      description: "Call it only when the visitor asks to replace or remove quantities in the visible capacity plan (0 removes the SKU). Returns the updated state and new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: 10,
            description: "List of SKU quantity updates.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "quantity"],
              properties: {
                id: {
                  type: "string",
                  enum: App.page.catalogIds(),
                  description: "Catalog SKU id."
                },
                quantity: {
                  type: "integer",
                  minimum: 0,
                  maximum: 50,
                  description: "Exact new quantity (0 removes)."
                }
              }
            }
          }
        }
      },
      execute: (args) => App.page.setPlanQuantities(args.items)
    };
  }

  static submitReservationAction() {
    return {
      name: "submit_reservation",
      description: "Submit a capacity quote request for the current plan. First ask for workspaceName, contactEmail, and region. In the turn you call it, first call website_get_site_state and pass the latest expectedVersion. Browser asks visitor confirmation.",
      effect: "irreversible",
      slyData: {
        reads: [],
        writes: ["reservation_code"]
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["workspaceName", "contactEmail", "region", "expectedVersion"],
        properties: {
          workspaceName: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Workspace or project name from visitor."
          },
          contactEmail: {
            type: "string",
            minLength: 3,
            maxLength: 120,
            description: "Technical contact email from visitor."
          },
          region: {
            type: "string",
            enum: App.page.regionIds(),
            description: "Target region id from website_get_site_state."
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest plan version from website_get_site_state or plan change in this turn."
          }
        }
      },
      execute: (args) => App.page.submitReservation(args)
    };
  }
}

export const registerActions = SiteActions.registerActions;
