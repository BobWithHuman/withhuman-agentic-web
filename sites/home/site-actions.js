// Registers this page's actions with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; the names in "actions.agentTools" become the model's
// website_<name> tools.
import { App } from "./home.js";
import { SCENARIOS, MENU } from "./playground.js";
import { checkActionDefinition, checkRequestDefinition } from "./check.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(checkActionDefinition());
    actions.register(checkRequestDefinition());
    actions.register({
      name: "get_playground",
      description: "Read the playground: the visitor's message, Quay Night Market's reply, the call the assistant is about to make (add_to_cart, or a send to another partner), the guard's verdict, where each value came from and why. Also lists the scenarios and menu ids it can be set to.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ...App.playground.getState(), scenarios: SCENARIOS.map(s => ({ key: s.key, label: s.label })), menu_ids: MENU.map(m => m.id) }),
    });
    actions.register({
      name: "set_playground",
      description: "Change the playground so the visitor can see what the guard does. Give a scenario key, or any of the visitor's message, the market's reply, the pizza id and quantity (add_to_cart), or the request (a send to another partner). Returns the new verdict. Use only what the visitor asked to try.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          scenario: { type: "string", enum: SCENARIOS.map(s => s.key), description: "Start from this scenario." },
          visitor: { type: "string", maxLength: 600, description: "The visitor's message." },
          partner: { type: "string", maxLength: 1200, description: "Quay Night Market's reply." },
          id: { type: "string", enum: MENU.map(m => m.id), description: "Pizza id in the add_to_cart call." },
          quantity: { type: "integer", minimum: 1, maximum: 99, description: "Quantity in the add_to_cart call." },
          request: { type: "string", maxLength: 600, description: "Switches to the send case: the request the assistant is about to send to Marrow Point Harbor Tours. The guard checks whether the visitor's name, phone or email is in it, and who asked for them." },
        },
      },
      execute: async (args) => {
        const result = await App.playground.set(args);
        document.querySelector("#playground")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return { ok: true, ...result };
      },
    });
  }
}

export function registerActions(actions) {
  SiteActions.registerActions(actions);
}
