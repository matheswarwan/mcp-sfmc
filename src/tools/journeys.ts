import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { restRequest } from "../client.js";
import { arr, bodyWithout, bool, idOrKey, input, need, num, obj, query, seg, str } from "./schema.js";

export const journeyTools: Tool[] = [
  // Event Definitions
  {
    name: "sfmc_journey_get_event_definitions",
    description: "Get all Journey Builder event definitions",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number" },
        pageSize: { type: "number" },
      },
    },
  },
  {
    name: "sfmc_journey_get_event_definition",
    description: "Get a specific Journey Builder event definition by key",
    inputSchema: {
      type: "object",
      properties: {
        eventDefinitionKey: { type: "string", description: "The event definition key" },
      },
      required: ["eventDefinitionKey"],
    },
  },
  {
    name: "sfmc_journey_create_event_definition",
    description: "Create a new Journey Builder event definition",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "Event type (e.g. 'APIEvent')" },
        name: { type: "string", description: "Event name" },
        description: { type: "string" },
        mode: { type: "string", enum: ["Production", "Test"] },
        eventDefinitionKey: { type: "string", description: "Unique key for this event" },
        dataExtensionId: { type: "string", description: "Associated Data Extension ID" },
        fields: { type: "array", description: "Event fields", items: { type: "object" } },
      },
      required: ["type", "name", "eventDefinitionKey"],
    },
  },
  {
    name: "sfmc_journey_update_event_definition_by_key",
    description: "Update a Journey Builder event definition by key",
    inputSchema: {
      type: "object",
      properties: {
        eventDefinitionKey: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        mode: { type: "string" },
        dataExtensionId: { type: "string" },
      },
      required: ["eventDefinitionKey"],
    },
  },
  {
    name: "sfmc_journey_delete_event_definition_by_key",
    description: "Delete a Journey Builder event definition by key",
    inputSchema: {
      type: "object",
      properties: {
        eventDefinitionKey: { type: "string" },
      },
      required: ["eventDefinitionKey"],
    },
  },
  {
    name: "sfmc_journey_delete_event_definition_by_id",
    description: "Delete a Journey Builder event definition by ID",
    inputSchema: {
      type: "object",
      properties: {
        eventDefinitionId: { type: "string" },
      },
      required: ["eventDefinitionId"],
    },
  },
  // Journeys
  {
    name: "sfmc_journey_list",
    description: "Get all journeys in Journey Builder",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number" },
        pageSize: { type: "number" },
        mostRecentVersionOnly: { type: "boolean", description: "Return only the most recent version" },
        nameOrDescription: { type: "string", description: "Filter by name or description" },
        status: {
          type: "string",
          description: "Filter by status: Draft, Published, Paused, Stopped, ScheduledToPublish, Unpublished or Deleted",
        },
        extras: { type: "string", description: "Extra detail to include: all, activities, outcome or stats" },
      },
    },
  },
  {
    name: "sfmc_journey_get",
    description: "Get a specific journey by ID",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string", description: "The journey ID" },
        version: { type: "number", description: "Version number. Default: the latest version." },
        extras: { type: "string", description: "Extra detail to include: all, activities, outcomes or stats" },
      },
      required: ["journeyId"],
    },
  },
  {
    name: "sfmc_journey_create",
    description: "Create a new journey in Journey Builder",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        workflowApiVersion: { type: "number", description: "API version (e.g. 1.0)" },
        triggers: { type: "array", description: "Journey entry triggers", items: { type: "object" } },
        goals: { type: "array", description: "Journey goals", items: { type: "object" } },
        activities: { type: "array", description: "Journey activities", items: { type: "object" } },
        defaults: { type: "object", description: "Journey defaults" },
      },
      required: ["name"],
    },
  },
  {
    name: "sfmc_journey_publish",
    description: "Publish/activate a journey asynchronously",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string", description: "The journey ID to publish" },
        versionNumber: { type: "number", description: "Version of the journey to publish" },
      },
      required: ["journeyId"],
    },
  },
  {
    name: "sfmc_journey_publish_status",
    description: "Get the publish status of a journey",
    inputSchema: {
      type: "object",
      properties: {
        statusId: { type: "string", description: "The publish status ID" },
      },
      required: ["statusId"],
    },
  },
  {
    name: "sfmc_journey_stop",
    description: "Stop an active journey",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string", description: "The journey ID to stop" },
        versionNumber: { type: "number", description: "Version of the journey to stop" },
      },
      required: ["journeyId"],
    },
  },
  {
    name: "sfmc_journey_delete",
    description: "Delete a journey",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string" },
      },
      required: ["journeyId"],
    },
  },
  {
    name: "sfmc_journey_get_audit",
    description: "Get the audit log for a journey",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string" },
      },
      required: ["journeyId"],
    },
  },
  {
    name: "sfmc_journey_fire_entry_event",
    description: "Fire a Journey Builder entry event to inject a contact into a journey",
    inputSchema: {
      type: "object",
      properties: {
        eventDefinitionKey: { type: "string", description: "The event definition key" },
        contactKey: { type: "string", description: "Contact key to inject" },
        data: { type: "object", description: "Additional event data" },
      },
      required: ["eventDefinitionKey", "contactKey"],
    },
  },
  {
    name: "sfmc_journey_exit_contact",
    description: "Exit a contact from a journey",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string" },
        contactKey: { type: "string" },
        reason: { type: "string" },
      },
      required: ["journeyId", "contactKey"],
    },
  },
  {
    name: "sfmc_journey_contact_exit_status",
    description: "Check the exit status of a contact in a journey",
    inputSchema: {
      type: "object",
      properties: {
        journeyId: { type: "string" },
        contactKey: { type: "string" },
      },
      required: ["journeyId", "contactKey"],
    },
  },
  {
    name: "sfmc_journey_contact_membership",
    description: "Check which journeys a contact is a member of",
    inputSchema: {
      type: "object",
      properties: {
        contactKey: { type: "string" },
        journeyIds: {
          type: "array",
          items: { type: "string" },
          description: "Optional: filter by specific journey IDs",
        },
      },
      required: ["contactKey"],
    },
  },
  {
    name: "sfmc_journey_update",
    description:
      "Update a journey version. Send the full journey as returned by sfmc_journey_get with your changes applied, including key, name, version, workflowApiVersion and the unchanged modifiedDate. Activities you leave out are removed.",
    inputSchema: input({ journey: obj("The journey definition to save") }, ["journey"]),
  },
  {
    name: "sfmc_journey_get_versions",
    description: "List every version of a journey, with status and version number",
    inputSchema: input(
      {
        journeyId: str("The journey ID (definition ID)"),
        extras: str("Extra detail to include", { enum: ["all", "activities", "outcome", "stats"] }),
      },
      ["journeyId"]
    ),
  },
  {
    name: "sfmc_journey_pause",
    description:
      "Pause a running journey by ID or key. Contacts stay where they are and no messages are sent until it is resumed. Applies to standard journeys, not transactional ones.",
    inputSchema: input({
      journeyId: str("The journey ID (definition ID)"),
      journeyKey: str("The journey key, used when journeyId is not given"),
      versionNumber: num("Version to pause. Required unless allVersions is true."),
      allVersions: bool("Pause every version of the journey"),
      options: obj(
        "Optional pause settings: { ExtendWaitEndDates, PausedDays, GuardrailAction, RetainContactInjectionWhileJourneyPaused }"
      ),
    }),
  },
  {
    name: "sfmc_journey_resume",
    description: "Resume a paused journey by ID or key",
    inputSchema: input({
      journeyId: str("The journey ID (definition ID)"),
      journeyKey: str("The journey key, used when journeyId is not given"),
      versionNumber: num("Version to resume. Required unless allVersions is true."),
      allVersions: bool("Resume every version of the journey"),
    }),
  },
  {
    name: "sfmc_journey_insert_contacts_async",
    description:
      "Enter up to 100 contacts into a journey in one asynchronous request, or release them from a Wait Until API Event. Returns a requestId for sfmc_journey_insert_contacts_status.",
    inputSchema: input(
      {
        eventDefinitionKey: str("Key of the API entry event or the Wait Until API Event"),
        members: arr("Contacts to enter, at most 100", {
          type: "object",
          properties: {
            contactKey: str("Contact key"),
            data: obj("Event data for this contact, such as personalization attributes"),
          },
          required: ["contactKey"],
        }),
      },
      ["eventDefinitionKey", "members"]
    ),
  },
  {
    name: "sfmc_journey_insert_contacts_status",
    description:
      "Check what happened to contacts entered with sfmc_journey_insert_contacts_async. Filter by requestId, contact, event definition or outcome.",
    inputSchema: input({
      requestId: str("The requestId the insert returned"),
      type: str("Only events with this outcome", { enum: ["errored", "queued", "processed"] }),
      contactKey: str("Only events of this contact"),
      eventDefinitionKey: str("Only events of this event definition"),
      eventInstanceId: str("Only this event instance"),
      startDate: str("Start of the date range. Default: 30 days ago."),
      endDate: str("End of the date range"),
      orderBy: str("Sort order, for example: modifiedDate DESC"),
      page: num("Page of results to retrieve"),
      pageSize: num("Results per page. Default 50."),
    }),
  },
];

export async function handleJourneyTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  switch (name) {
    case "sfmc_journey_get_event_definitions": {
      const params: Record<string, string | number | boolean> = {};
      if (args.page) params.page = args.page as number;
      if (args.pageSize) params.pageSize = args.pageSize as number;
      return restRequest(config, "GET", "interaction/v1/eventDefinitions", undefined, params);
    }
    case "sfmc_journey_get_event_definition":
      return restRequest(config, "GET", `interaction/v1/eventDefinitions/key:${args.eventDefinitionKey}`);
    case "sfmc_journey_create_event_definition":
      return restRequest(config, "POST", "interaction/v1/eventDefinitions", args);
    case "sfmc_journey_update_event_definition_by_key": {
      const { eventDefinitionKey, ...body } = args;
      return restRequest(config, "PUT", `interaction/v1/eventDefinitions/key:${eventDefinitionKey}`, body);
    }
    case "sfmc_journey_delete_event_definition_by_key":
      return restRequest(config, "DELETE", `interaction/v1/eventDefinitions/key:${args.eventDefinitionKey}`);
    case "sfmc_journey_delete_event_definition_by_id":
      return restRequest(config, "DELETE", `interaction/v1/eventDefinitions/${args.eventDefinitionId}`);
    case "sfmc_journey_list": {
      const params: Record<string, string | number | boolean> = {};
      if (args.page) params.$page = args.page as number;
      if (args.pageSize) params.$pageSize = args.pageSize as number;
      if (args.extras) params.extras = args.extras as string;
      if (args.mostRecentVersionOnly !== undefined) params.mostRecentVersionOnly = args.mostRecentVersionOnly as boolean;
      if (args.nameOrDescription) params.nameOrDescription = args.nameOrDescription as string;
      if (args.status) params.status = args.status as string;
      return restRequest(config, "GET", "interaction/v1/interactions", undefined, params);
    }
    case "sfmc_journey_get": {
      const params: Record<string, string | number | boolean> = {};
      if (args.version) params.versionNumber = args.version as number;
      if (args.extras) params.extras = args.extras as string;
      return restRequest(config, "GET", `interaction/v1/interactions/${args.journeyId}`, undefined, params);
    }
    case "sfmc_journey_create":
      return restRequest(config, "POST", "interaction/v1/interactions", args);
    case "sfmc_journey_publish":
      return restRequest(
        config,
        "POST",
        `interaction/v1/interactions/publishAsync/${args.journeyId}`,
        undefined,
        query(args, { versionNumber: "versionNumber" })
      );
    case "sfmc_journey_publish_status":
      return restRequest(config, "GET", `interaction/v1/interactions/publishStatus/${args.statusId}`);
    case "sfmc_journey_stop":
      return restRequest(
        config,
        "POST",
        `interaction/v1/interactions/stop/${args.journeyId}`,
        undefined,
        query(args, { versionNumber: "versionNumber" })
      );
    case "sfmc_journey_delete":
      return restRequest(config, "DELETE", `interaction/v1/interactions/${args.journeyId}`);
    case "sfmc_journey_get_audit":
      return restRequest(config, "GET", `interaction/v1/interactions/${args.journeyId}/audit/all`);
    case "sfmc_journey_fire_entry_event":
      return restRequest(config, "POST", "interaction/v1/events", {
        ContactKey: args.contactKey,
        EventDefinitionKey: args.eventDefinitionKey,
        Data: args.data || {},
      });
    case "sfmc_journey_exit_contact":
      return restRequest(config, "POST", "interaction/v1/interactions/contactexit", args);
    case "sfmc_journey_contact_exit_status":
      return restRequest(config, "POST", "interaction/v1/interactions/contactexit/status", args);
    case "sfmc_journey_contact_membership":
      return restRequest(config, "POST", "interaction/v1/interactions/contactMembership", args);
    case "sfmc_journey_update":
      return restRequest(config, "PUT", "interaction/v1/interactions", need(args, "journey"));
    case "sfmc_journey_get_versions":
      return restRequest(config, "GET", "interaction/v1/interactions", undefined, {
        id: String(need(args, "journeyId")),
        mostRecentVersionOnly: false,
        ...query(args, { extras: "extras" }),
      });
    case "sfmc_journey_pause":
    case "sfmc_journey_resume": {
      if (args.versionNumber === undefined && args.allVersions !== true) {
        throw new Error("Provide versionNumber, or set allVersions to true");
      }
      const action = name === "sfmc_journey_pause" ? "pause" : "resume";
      return restRequest(
        config,
        "POST",
        `interaction/v1/interactions/${action}/${idOrKey(args, "journeyId", "journeyKey")}`,
        action === "pause" ? ((args.options as Record<string, unknown>) ?? {}) : undefined,
        query(args, { versionNumber: "versionNumber", allVersions: "allVersions" })
      );
    }
    case "sfmc_journey_insert_contacts_async": {
      const members = need(args, "members") as unknown[];
      if (!Array.isArray(members) || members.length === 0 || members.length > 100) {
        throw new Error("members must hold between 1 and 100 contacts");
      }
      return restRequest(config, "POST", "interaction/v1/async/events", bodyWithout(args));
    }
    case "sfmc_journey_insert_contacts_status":
      return restRequest(
        config,
        "GET",
        "interaction/v1/async/events/status",
        undefined,
        query(args, {
          requestId: "requestId",
          type: "type",
          contactKey: "contactKey",
          eventDefinitionKey: "eventDefinitionKey",
          eventInstanceId: "eventInstanceId",
          startDate: "startDate",
          endDate: "endDate",
          orderBy: "$orderBy",
          page: "$page",
          pageSize: "$pageSize",
        })
      );
    default:
      throw new Error(`Unknown journey tool: ${name}`);
  }
}
