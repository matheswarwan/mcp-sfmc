import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { restRequest } from "../client.js";
import { PAGING, arr, bodyWithout, bool, input, need, query, seg, str } from "./schema.js";

const CAMPAIGN_FIELDS = {
  name: str("Name of the campaign"),
  description: str("Description of the campaign"),
  campaignCode: str("Campaign code to associate with the campaign"),
  color: str("HTML color code shown for the campaign in the Marketing Cloud UI, for example 0000ff"),
  favorite: bool("Whether to mark the campaign as a favorite"),
};

const ASSET_TYPES = [
  "EMAIL",
  "automation_definition",
  "calendar_event",
  "triggered",
  "list",
  "group",
  "data_extension",
  "sendable_custom_object",
  "landing_page",
  "facebook_tab",
  "ct_facebook_post",
  "ct_twitter_post",
  "sms_message",
  "push_message",
];

export const campaignTools: Tool[] = [
  {
    name: "sfmc_campaign_list",
    description: "List campaigns",
    inputSchema: input({
      ...PAGING,
      orderBy: str("Sort by modifiedDate, createdDate, name or id, with ASC or DESC. Example: modifiedDate DESC"),
    }),
  },
  {
    name: "sfmc_campaign_get",
    description: "Get one campaign by ID",
    inputSchema: input({ campaignId: str("The campaign ID") }, ["campaignId"]),
  },
  {
    name: "sfmc_campaign_create",
    description: "Create a campaign",
    inputSchema: input(CAMPAIGN_FIELDS, ["name"]),
  },
  {
    name: "sfmc_campaign_update",
    description: "Update a campaign by ID. Only the fields you pass are changed.",
    inputSchema: input({ campaignId: str("The campaign ID"), ...CAMPAIGN_FIELDS }, ["campaignId"]),
  },
  {
    name: "sfmc_campaign_delete",
    description: "Delete a campaign by ID. The associated assets are not deleted.",
    inputSchema: input({ campaignId: str("The campaign ID") }, ["campaignId"]),
  },
  {
    name: "sfmc_campaign_list_assets",
    description: "List the assets associated with a campaign",
    inputSchema: input({ campaignId: str("The campaign ID") }, ["campaignId"]),
  },
  {
    name: "sfmc_campaign_get_asset",
    description: "Get one asset association of a campaign",
    inputSchema: input(
      { campaignId: str("The campaign ID"), assetId: str("The ID of the campaign asset association") },
      ["campaignId", "assetId"]
    ),
  },
  {
    name: "sfmc_campaign_add_assets",
    description: "Associate assets of one type with a campaign",
    inputSchema: input(
      {
        campaignId: str("The campaign ID"),
        ids: arr("Legacy IDs of the assets to associate. For Content Builder assets this is legacyData.legacyId.", { type: "string" }),
        type: str("The type of the assets in ids", { enum: ASSET_TYPES }),
      },
      ["campaignId", "ids", "type"]
    ),
  },
  {
    name: "sfmc_campaign_remove_asset",
    description: "Remove one asset association from a campaign. The asset itself is not deleted.",
    inputSchema: input(
      { campaignId: str("The campaign ID"), assetId: str("The ID of the campaign asset association") },
      ["campaignId", "assetId"]
    ),
  },
];

export async function handleCampaignTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  const campaign = () => `hub/v1/campaigns/${seg(need(args, "campaignId"))}`;

  switch (name) {
    case "sfmc_campaign_list":
      return restRequest(
        config,
        "GET",
        "hub/v1/campaigns",
        undefined,
        query(args, { page: "$page", pageSize: "$pageSize", orderBy: "$orderBy" })
      );
    case "sfmc_campaign_get":
      return restRequest(config, "GET", campaign());
    case "sfmc_campaign_create":
      return restRequest(config, "POST", "hub/v1/campaigns", bodyWithout(args));
    case "sfmc_campaign_update":
      return restRequest(config, "PATCH", campaign(), bodyWithout(args, "campaignId"));
    case "sfmc_campaign_delete":
      return restRequest(config, "DELETE", campaign());
    case "sfmc_campaign_list_assets":
      return restRequest(config, "GET", `${campaign()}/assets`);
    case "sfmc_campaign_get_asset":
      return restRequest(config, "GET", `${campaign()}/assets/${seg(need(args, "assetId"))}`);
    case "sfmc_campaign_add_assets":
      return restRequest(config, "POST", `${campaign()}/assets`, { ids: need(args, "ids"), type: need(args, "type") });
    case "sfmc_campaign_remove_asset":
      return restRequest(config, "DELETE", `${campaign()}/assets/${seg(need(args, "assetId"))}`);
    default:
      throw new Error(`Unknown campaign tool: ${name}`);
  }
}
