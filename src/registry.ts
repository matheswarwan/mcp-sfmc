import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "./types.js";
import { annotationsFor } from "./annotations.js";
import { authTools, handleAuthTool } from "./tools/auth.js";
import { assetTools, handleAssetTool } from "./tools/assets.js";
import { contactTools, handleContactTool } from "./tools/contacts.js";
import { dataEventTools, handleDataEventTool } from "./tools/data-events.js";
import { dataExtensionTools, handleDataExtensionTool } from "./tools/data-extensions.js";
import { journeyTools, handleJourneyTool } from "./tools/journeys.js";
import { journeyBuilderTools, handleJourneyBuilderTool } from "./tools/journey-builders.js";
import { transactionalTools, handleTransactionalTool } from "./tools/transactional.js";
import { pushSmsTools, handlePushSmsTool } from "./tools/push-sms.js";
import { ensTools, handleEnsTool } from "./tools/ens.js";
import { automationTools, handleAutomationTool } from "./tools/automations.js";
import { campaignTools, handleCampaignTool } from "./tools/campaigns.js";
import { soapTools, handleSoapTool } from "./tools/soap.js";
import { soapObjectTools, handleSoapObjectTool } from "./tools/soap-objects.js";
import { deSearchTools, handleDeSearchTool } from "./tools/de-search.js";
import { emailValidationTools, handleEmailValidationTool } from "./tools/email-validation.js";

export type ToolHandler = (args: Record<string, unknown>, config: SFMCConfig) => Promise<unknown>;
type ModuleHandler = (name: string, args: Record<string, unknown>, config: SFMCConfig) => Promise<unknown>;

// One entry per API area. Adding a module here is all it takes to serve its tools.
const modules: [Tool[], ModuleHandler][] = [
  [authTools, handleAuthTool],
  [assetTools, handleAssetTool],
  [contactTools, handleContactTool],
  [dataEventTools, handleDataEventTool],
  [dataExtensionTools, handleDataExtensionTool],
  [journeyTools, handleJourneyTool],
  [journeyBuilderTools, handleJourneyBuilderTool],
  [transactionalTools, handleTransactionalTool],
  [pushSmsTools, handlePushSmsTool],
  [ensTools, handleEnsTool],
  [automationTools, handleAutomationTool],
  [campaignTools, handleCampaignTool],
  [soapTools, handleSoapTool],
  [soapObjectTools, handleSoapObjectTool],
  [deSearchTools, handleDeSearchTool],
  [emailValidationTools, handleEmailValidationTool],
];

const BUSINESS_UNIT = {
  type: "string",
  description:
    "Name of the business unit to use. If the user mentions a specific business unit, call sfmc_list_business_units first to get the exact name, then pass it here. Defaults to the first account in the config file.",
};

export const toolHandlers: Record<string, ToolHandler> = {};

export const allTools: Tool[] = modules.flatMap(([tools, handle]) =>
  tools.map((tool) => {
    if (toolHandlers[tool.name]) {
      throw new Error(`Tool ${tool.name} is defined twice`);
    }
    toolHandlers[tool.name] = (args, config) => handle(tool.name, args, config);

    const served: Tool = { ...tool, annotations: annotationsFor(tool.name) };
    // Every tool but the listing one takes business_unit, so the model can pick a BU by name.
    if (tool.name !== "sfmc_list_business_units") {
      served.inputSchema = {
        ...tool.inputSchema,
        properties: { ...(tool.inputSchema.properties ?? {}), business_unit: BUSINESS_UNIT },
      };
    }
    return served;
  })
);

// business_unit selects the account; it is not part of any SFMC request. Left in,
// it reaches the API inside every handler that forwards its arguments as the body.
export function splitBusinessUnit(args: Record<string, unknown>): {
  businessUnit: string | undefined;
  toolArgs: Record<string, unknown>;
} {
  const { business_unit, ...toolArgs } = args;
  return { businessUnit: business_unit as string | undefined, toolArgs };
}
