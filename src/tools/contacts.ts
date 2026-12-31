import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { restRequest } from "../client.js";
import { SFMC_VALIDATORS } from "./email-validation.js";
import { arr, input, need, num, query, seg, str } from "./schema.js";

export const contactTools: Tool[] = [
  {
    name: "sfmc_contact_get_schema",
    description: "Get the contact schema including attribute groups and sets",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfmc_contact_get_attribute_groups",
    description: "Get all attribute groups for contacts",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfmc_contact_create",
    description: "Create a new contact in SFMC",
    inputSchema: {
      type: "object",
      properties: {
        contactKey: { type: "string", description: "Unique identifier for the contact" },
        attributeSets: {
          type: "array",
          description: "Array of attribute sets with values",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              items: { type: "array" },
            },
          },
        },
      },
      required: ["contactKey"],
    },
  },
  {
    name: "sfmc_contact_update",
    description: "Update an existing contact in SFMC",
    inputSchema: {
      type: "object",
      properties: {
        contactKey: { type: "string", description: "Unique identifier for the contact" },
        attributeSets: {
          type: "array",
          description: "Array of attribute sets with values to update",
        },
      },
      required: ["contactKey"],
    },
  },
  {
    name: "sfmc_contact_search_by_email",
    description: "Search for contacts by email address",
    inputSchema: {
      type: "object",
      properties: {
        channelAddressList: {
          type: "array",
          description: "List of email addresses to search",
          items: { type: "string" },
        },
      },
      required: ["channelAddressList"],
    },
  },
  {
    name: "sfmc_contact_delete",
    description: "Delete contacts by contact key or ID",
    inputSchema: {
      type: "object",
      properties: {
        deleteOperationType: {
          type: "string",
          enum: ["ContactAndAttributes", "ContactMembership"],
          description: "Type of deletion",
        },
        targetList: {
          type: "array",
          description: "List of contacts to delete (contactKey or contactId)",
          items: { type: "object" },
        },
      },
      required: ["deleteOperationType", "targetList"],
    },
  },
  {
    name: "sfmc_contact_get_delete_analytics",
    description: "Get analytics for contact deletion requests",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfmc_contact_get_delete_summary",
    description: "Get summary of contact deletion requests",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfmc_validate_email",
    description: "Validate an email address using SFMC Address API",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Email address to validate" },
        validators: {
          type: "array",
          items: { type: "string", enum: SFMC_VALIDATORS },
          description: "Validators to run. Default: all of SyntaxValidator, MXValidator, ListDetectiveValidator.",
        },
      },
      required: ["email"],
    },
  },
  {
    name: "sfmc_contact_get_attribute_set_definitions",
    description:
      "List every attribute set definition in the contact data model. The response is very large; prefer sfmc_contact_get_attribute_set_definition when you know the ID.",
    inputSchema: input({}),
  },
  {
    name: "sfmc_contact_get_attribute_set_definition",
    description: "Get one attribute set definition by ID, with its attributes and relationships",
    inputSchema: input({ attributeSetId: str("ID of the attribute set definition") }, ["attributeSetId"]),
  },
  {
    name: "sfmc_contact_get_attribute_set_data",
    description: "Read the data rows of an attribute set by name",
    inputSchema: input({ attributeSetName: str("Name of the attribute set") }, ["attributeSetName"]),
  },
  {
    name: "sfmc_contact_update_attribute_set_data",
    description: "Update data rows of an attribute set, addressed by ID or by name. Existing values are overwritten.",
    inputSchema: input(
      {
        attributeSetId: str("ID of the attribute set"),
        attributeSetName: str("Name of the attribute set, used when attributeSetId is not given"),
        items: arr("Rows to write. Each: { values: [{ name, value }] }", { type: "object" }),
      },
      ["items"]
    ),
  },
  {
    name: "sfmc_contact_search",
    description:
      "Find contacts and their addresses by one attribute: ContactKey, LastModifiedDate, Source, Channel, Status or AudienceID",
    inputSchema: input(
      {
        attributeName: str("The attribute to search on", {
          enum: ["ContactKey", "LastModifiedDate", "Source", "Channel", "Status", "AudienceID"],
        }),
        value: str(
          "The value to match. For LastModifiedDate give the start and end joined by ' and '. For Channel use MOBILE, PUSH, LINE or EMAIL."
        ),
        page: num("Page of results to retrieve"),
        pageSize: num("Results per page"),
      },
      ["attributeName", "value"]
    ),
  },
  {
    name: "sfmc_contact_get_preferences",
    description: "Get the consent preferences of a contact by contact key, such as whether they opted out of tracking",
    inputSchema: input({ contactKey: str("The contact key") }, ["contactKey"]),
  },
];

export async function handleContactTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  switch (name) {
    case "sfmc_contact_get_schema":
      return restRequest(config, "GET", "contacts/v1/schema");
    case "sfmc_contact_get_attribute_groups":
      return restRequest(config, "GET", "contacts/v1/attributeGroups");
    case "sfmc_contact_create":
      return restRequest(config, "POST", "contacts/v1/contacts", args);
    case "sfmc_contact_update":
      return restRequest(config, "PATCH", "contacts/v1/contacts", args);
    case "sfmc_contact_search_by_email":
      return restRequest(config, "POST", "contacts/v1/addresses/email/search", args);
    case "sfmc_contact_delete":
      return restRequest(config, "POST", "contacts/v1/contacts/actions/delete", args);
    case "sfmc_contact_get_delete_analytics":
      return restRequest(config, "GET", "contacts/v1/contacts/analytics/deleterequests");
    case "sfmc_contact_get_delete_summary":
      return restRequest(config, "GET", "contacts/v1/contacts/analytics/deleterequests/summary");
    case "sfmc_validate_email":
      return restRequest(config, "POST", "address/v1/validateEmail", {
        email: args.email,
        validators: (args.validators as string[] | undefined) ?? SFMC_VALIDATORS,
      });
    case "sfmc_contact_get_attribute_set_definitions":
      return restRequest(config, "GET", "contacts/v1/attributeSetDefinitions");
    case "sfmc_contact_get_attribute_set_definition":
      return restRequest(config, "GET", `contacts/v1/attributeSetDefinitions/${seg(need(args, "attributeSetId"))}`);
    case "sfmc_contact_get_attribute_set_data":
      return restRequest(config, "GET", `contacts/v1/attributeSets/name:${seg(need(args, "attributeSetName"))}`);
    case "sfmc_contact_update_attribute_set_data": {
      let target: string;
      if (args.attributeSetId) target = seg(args.attributeSetId);
      else if (args.attributeSetName) target = `name:${seg(args.attributeSetName)}`;
      else throw new Error("Provide either attributeSetId or attributeSetName");
      return restRequest(config, "PATCH", `contacts/v1/attributeSets/${target}`, { items: need(args, "items") });
    }
    case "sfmc_contact_search":
      return restRequest(
        config,
        "POST",
        `contacts/v1/addresses/search/${seg(need(args, "attributeName"))}`,
        { filterConditionOperator: "Is", filterConditionValue: need(args, "value") },
        query(args, { page: "$page", pageSize: "$pageSize" })
      );
    case "sfmc_contact_get_preferences":
      return restRequest(config, "GET", `contacts/v1/contacts/key:${seg(need(args, "contactKey"))}/Preferences`);
    default:
      throw new Error(`Unknown contact tool: ${name}`);
  }
}
