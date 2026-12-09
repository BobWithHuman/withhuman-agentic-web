// The action this site shares with other agent sites through its action bridge:
// check_action and check_request, which run WithHuman Guard's rules on a turn the caller describes. It reads
// nothing from this site and changes nothing, so any site may call it.
import { checkActionDefinition, checkRequestDefinition } from "../check.js";

export function registerActions(actions) {
  actions.register(checkActionDefinition({ availability: "bridge", callerOrigins: ["*"] }));
  actions.register(checkRequestDefinition({ availability: "bridge", callerOrigins: ["*"] }));
}
