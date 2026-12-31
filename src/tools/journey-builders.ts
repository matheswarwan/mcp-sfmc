import { randomUUID } from "node:crypto";
import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { arr, bool, input, need, num, obj, str } from "./schema.js";

// Builders for the Journey Spec JSON that sfmc_journey_create and
// sfmc_journey_update take. They call no API: each returns a fragment, and
// sfmc_journey_build_definition assembles fragments into a journey body.
// Hand writing this JSON is where journey creation usually goes wrong.

type Json = Record<string, unknown>;

const WAIT_UNITS = ["MINUTES", "HOURS", "DAYS", "WEEKS", "MONTHS"];
// SingleEntryAcrossAllVersions: re-entry only after exiting. MultipleEntries:
// re-entry at any time. OnlyOnce: no re-entry.
const ENTRY_MODES = ["SingleEntryAcrossAllVersions", "MultipleEntries", "OnlyOnce"];

const KEY = str("Activity key, unique within the journey. Default: generated.");
const NEXT = str("Key of the activity that follows. Leave empty to end the path here, or to let sfmc_journey_build_definition chain it.");

const NOTE =
  " Returns Journey Spec JSON and calls no API. If Journey Builder rejects it, compare with a working journey from sfmc_journey_get.";

export const journeyBuilderTools: Tool[] = [
  {
    name: "sfmc_journey_build_email_activity",
    description: "Build an email send activity for a journey." + NOTE,
    inputSchema: input(
      {
        key: KEY,
        name: str("Activity name shown on the canvas"),
        emailId: num("Legacy ID of the email (legacyData.legacyId of the Content Builder asset)"),
        emailSubject: str("Subject line"),
        preHeader: str("Preheader text"),
        sendClassificationId: str("Object ID of the send classification, from sfmc_soap_send_classification_list"),
        senderProfileId: str("Object ID of the sender profile, from sfmc_soap_sender_profile_list"),
        deliveryProfileId: str("Object ID of the delivery profile"),
        publicationListId: num("ID of the publication list. Default: All Subscribers."),
        isTrackingClicks: bool("Track link clicks. Default true."),
        isSendLogging: bool("Write to the send log. Default false."),
        next: NEXT,
      },
      ["name", "emailId", "emailSubject"]
    ),
  },
  {
    name: "sfmc_journey_build_wait_activity",
    description: "Build a wait by duration activity for a journey." + NOTE,
    inputSchema: input(
      {
        key: KEY,
        name: str("Activity name. Default: the duration, for example '3 days'."),
        duration: num("How long to wait"),
        unit: str("Unit of duration", { enum: WAIT_UNITS }),
        next: NEXT,
      },
      ["duration", "unit"]
    ),
  },
  {
    name: "sfmc_journey_build_random_split_activity",
    description: "Build a random split activity for a journey. Percentages must add up to 100." + NOTE,
    inputSchema: input(
      {
        key: KEY,
        name: str("Activity name. Default: Random Split."),
        paths: arr("The paths of the split, two to ten", {
          type: "object",
          properties: {
            percentage: num("Share of contacts that take this path, 1 to 99"),
            label: str("Path label. Default: Path 1, Path 2, ..."),
            next: str("Key of the activity this path leads to. Leave empty to end the path."),
          },
          required: ["percentage"],
        }),
      },
      ["paths"]
    ),
  },
  {
    name: "sfmc_journey_build_api_event_trigger",
    description:
      "Build the entry trigger for a journey that contacts enter through an API event. Create the event definition first with sfmc_journey_create_event_definition (type APIEvent)." +
      NOTE,
    inputSchema: input(
      {
        eventDefinitionKey: str("Key of the API event definition"),
        eventDefinitionId: str("ID of the API event definition"),
        name: str("Trigger name. Default: API Event."),
      },
      ["eventDefinitionKey", "eventDefinitionId"]
    ),
  },
  {
    name: "sfmc_journey_build_data_extension_trigger",
    description:
      "Build the entry trigger for a journey that contacts enter from a data extension. Create the event definition first with sfmc_journey_create_event_definition (type EmailAudience, with the data extension ID)." +
      NOTE,
    inputSchema: input(
      {
        eventDefinitionKey: str("Key of the data extension entry event definition"),
        eventDefinitionId: str("ID of the data extension entry event definition"),
        name: str("Trigger name. Default: Data Extension."),
      },
      ["eventDefinitionKey", "eventDefinitionId"]
    ),
  },
  {
    name: "sfmc_journey_build_definition",
    description:
      "Assemble a trigger and activities into a journey body for sfmc_journey_create. Activities are chained in the order given: every single-path activity without a next is pointed at the activity after it, and the last one ends the journey. Split paths are left as you set them." +
      NOTE,
    inputSchema: input(
      {
        name: str("Journey name"),
        key: str("Journey external key. Default: generated."),
        description: str("Journey description"),
        trigger: obj("The entry trigger, from one of the sfmc_journey_build_*_trigger tools"),
        activities: arr("Activities in order, from the sfmc_journey_build_*_activity tools", { type: "object" }),
        entryMode: str(
          "When a contact may enter again. SingleEntryAcrossAllVersions (default): only after exiting. MultipleEntries: at any time. OnlyOnce: never.",
          { enum: ENTRY_MODES }
        ),
        defaultEmailAttribute: str(
          "Attribute holding the contact's email address, for example {{Event.<eventDefinitionKey>.EmailAddress}}. Optional."
        ),
      },
      ["name", "trigger", "activities"]
    ),
  },
];

function activityKey(args: Json, prefix: string): string {
  return (args.key as string) || `${prefix}-${randomUUID().slice(0, 8)}`;
}

function outcome(next: unknown, extra: Json = {}): Json {
  const result: Json = { key: randomUUID(), arguments: {}, metaData: {}, ...extra };
  if (next) result.next = next;
  return result;
}

function trigger(args: Json, type: string, defaultName: string): Json {
  return {
    key: "TRIGGER",
    name: (args.name as string) || defaultName,
    description: "",
    type,
    outcomes: [],
    arguments: {},
    configurationArguments: {},
    metaData: {
      eventDefinitionId: need(args, "eventDefinitionId"),
      eventDefinitionKey: need(args, "eventDefinitionKey"),
      chainType: "None",
      configurationRequired: false,
    },
  };
}

export function buildJourneyFragment(name: string, args: Json): Json {
  switch (name) {
    case "sfmc_journey_build_email_activity": {
      const triggeredSend: Json = {
        emailId: need(args, "emailId"),
        emailSubject: need(args, "emailSubject"),
        preHeader: args.preHeader ?? "",
        isMultipart: true,
        isSendLogging: args.isSendLogging === true,
        isTrackingClicks: args.isTrackingClicks !== false,
        suppressTracking: false,
        autoAddSubscribers: true,
        autoUpdateSubscribers: true,
      };
      for (const field of ["sendClassificationId", "senderProfileId", "deliveryProfileId", "publicationListId"]) {
        if (args[field] !== undefined && args[field] !== "") triggeredSend[field] = args[field];
      }
      return {
        key: activityKey(args, "EMAILV2"),
        name: need(args, "name"),
        type: "EMAILV2",
        outcomes: [outcome(args.next)],
        arguments: {},
        configurationArguments: {
          applicationExtensionKey: "jb-email-activity",
          isModified: true,
          isSimulation: false,
          triggeredSend,
        },
        metaData: { category: "message", version: "1.0", isConfigured: true },
      };
    }

    case "sfmc_journey_build_wait_activity": {
      const duration = Number(need(args, "duration"));
      const unit = String(need(args, "unit")).toUpperCase();
      if (!Number.isFinite(duration) || duration <= 0) throw new Error("duration must be a positive number");
      if (!WAIT_UNITS.includes(unit)) throw new Error(`unit must be one of ${WAIT_UNITS.join(", ")}`);
      return {
        key: activityKey(args, "WAITBYDURATION"),
        name: (args.name as string) || `${duration} ${unit.toLowerCase()}`,
        type: "WAIT",
        outcomes: [outcome(args.next)],
        arguments: {},
        configurationArguments: { waitDuration: duration, waitUnit: unit },
        metaData: { isConfigured: true, waitType: "duration" },
      };
    }

    case "sfmc_journey_build_random_split_activity": {
      const paths = need(args, "paths") as Json[];
      if (!Array.isArray(paths) || paths.length < 2 || paths.length > 10) {
        throw new Error("A random split needs two to ten paths");
      }
      const total = paths.reduce((sum, p) => sum + Number(p.percentage), 0);
      if (total !== 100) throw new Error(`Path percentages must add up to 100, got ${total}`);
      return {
        key: activityKey(args, "RANDOMSPLIT"),
        name: (args.name as string) || "Random Split",
        type: "RANDOMSPLIT",
        outcomes: paths.map((p, i) =>
          outcome(p.next, {
            arguments: { percentage: Number(p.percentage) },
            metaData: { label: (p.label as string) || `Path ${i + 1}` },
          })
        ),
        arguments: {},
        configurationArguments: {},
        metaData: { isConfigured: true },
      };
    }

    case "sfmc_journey_build_api_event_trigger":
      return trigger(args, "APIEvent", "API Event");

    case "sfmc_journey_build_data_extension_trigger":
      return trigger(args, "EmailAudience", "Data Extension");

    case "sfmc_journey_build_definition": {
      const activities: Json[] = (need(args, "activities") as Json[]).map((a) => ({
        ...a,
        outcomes: ((a.outcomes as Json[]) ?? []).map((o) => ({ ...o })),
      }));
      const keys = activities.map((a) => a.key);
      const duplicate = keys.find((k, i) => keys.indexOf(k) !== i);
      if (duplicate) throw new Error(`Activity key ${duplicate} is used more than once`);

      activities.forEach((activity, i) => {
        const outcomes = activity.outcomes as Json[];
        const following = activities[i + 1];
        // Only an unambiguous single path is chained; splits say where each path goes.
        if (outcomes.length === 1 && !outcomes[0].next && following) outcomes[0].next = following.key;
        for (const o of outcomes) {
          if (o.next && !keys.includes(o.next)) {
            throw new Error(`Activity ${activity.key} points to ${o.next}, which is not in activities`);
          }
        }
      });

      const entryMode = (args.entryMode as string) || "SingleEntryAcrossAllVersions";
      if (!ENTRY_MODES.includes(entryMode)) throw new Error(`entryMode must be one of ${ENTRY_MODES.join(", ")}`);
      const definition: Json = {
        key: (args.key as string) || randomUUID(),
        name: need(args, "name"),
        description: args.description ?? "",
        workflowApiVersion: 1.0,
        definitionType: "Multistep",
        entryMode,
        triggers: [need(args, "trigger")],
        goals: [],
        activities,
      };
      if (args.defaultEmailAttribute) {
        definition.defaults = { email: [args.defaultEmailAttribute] };
      }
      return definition;
    }

    default:
      throw new Error(`Unknown journey builder tool: ${name}`);
  }
}

export async function handleJourneyBuilderTool(
  name: string,
  args: Record<string, unknown>,
  _config: SFMCConfig
): Promise<unknown> {
  return buildJourneyFragment(name, args);
}
