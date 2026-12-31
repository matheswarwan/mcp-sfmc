import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { soapRequest } from "../client.js";
import { escapeXml } from "../xml.js";
import { childByLocalName, parseRetrieveResponse, retrieveXml, toArray } from "./de-search.js";
import { arr, bool, input, need, obj, str } from "./schema.js";

// SOAP objects that have no REST equivalent: tracking events, sends, sender
// profiles, send classifications, lists, folders and triggered send
// definitions, plus a generic Retrieve and Describe for everything else.

const PARTNER_NS = 'xmlns="http://exacttarget.com/wsdl/partnerAPI"';

const OPERATORS = [
  "equals",
  "notEquals",
  "greaterThan",
  "lessThan",
  "greaterThanOrEqual",
  "lessThanOrEqual",
  "isNull",
  "isNotNull",
  "between",
  "IN",
  "like",
];

const FILTER = obj(
  "Filter. Simple: { property, operator, value } where value may be an array for IN and between; use dateValue instead of value for date properties. Combined: { left: <filter>, logicalOperator: 'AND' | 'OR', right: <filter> }, nested as deep as needed. Operators: " +
    OPERATORS.join(", ")
);

const CONTINUE = str("requestId of a previous response whose moreDataAvailable was true, to fetch the next batch");

type Filter = Record<string, unknown>;

// Build a SimpleFilterPart or ComplexFilterPart. Complex filters nest, so the
// same function builds the operands under a different tag.
export function buildFilterXml(filter: Filter | undefined, tag = "Filter"): string {
  if (!filter || Object.keys(filter).length === 0) return "";

  if (filter.left && filter.right) {
    const operator = String(filter.logicalOperator ?? "AND").toUpperCase();
    if (operator !== "AND" && operator !== "OR") {
      throw new Error(`logicalOperator must be AND or OR, got ${filter.logicalOperator}`);
    }
    return `<${tag} xsi:type="ComplexFilterPart">${buildFilterXml(filter.left as Filter, "LeftOperand")}<LogicalOperator>${operator}</LogicalOperator>${buildFilterXml(filter.right as Filter, "RightOperand")}</${tag}>`;
  }

  if (!filter.property) {
    throw new Error("A filter needs either property, or left and right");
  }
  const operator = String(filter.operator ?? "equals");
  const isDate = filter.dateValue !== undefined;
  const raw = isDate ? filter.dateValue : filter.value;
  const valueTag = isDate ? "DateValue" : "Value";
  const values = raw === undefined || raw === null ? [] : toArray(raw as unknown);
  if (values.length === 0 && operator !== "isNull" && operator !== "isNotNull") {
    throw new Error(`Filter on ${filter.property} needs a value`);
  }
  return `<${tag} xsi:type="SimpleFilterPart"><Property>${escapeXml(filter.property)}</Property><SimpleOperator>${escapeXml(operator)}</SimpleOperator>${values
    .map((v) => `<${valueTag}>${escapeXml(v)}</${valueTag}>`)
    .join("")}</${tag}>`;
}

// AND together whichever filters are present.
export function allOf(filters: (Filter | undefined)[]): Filter | undefined {
  const present = filters.filter((f): f is Filter => f !== undefined);
  if (present.length === 0) return undefined;
  return present.reduce((left, right) => ({ left, logicalOperator: "AND", right }));
}

async function retrieve(
  config: SFMCConfig,
  objectType: string,
  properties: string[],
  filter: Filter | undefined,
  continueRequest?: unknown
): Promise<unknown> {
  const body = retrieveXml(objectType, properties, buildFilterXml(filter), continueRequest as string | undefined);
  const resp = parseRetrieveResponse(await soapRequest(config, "Retrieve", body));
  if (resp.overallStatus !== "OK" && resp.overallStatus !== "MoreDataAvailable") {
    throw new Error(`Retrieve of ${objectType} failed: ${resp.overallStatus || "no status returned"}`);
  }
  const moreDataAvailable = resp.overallStatus === "MoreDataAvailable";
  return {
    objectType,
    count: resp.results.length,
    moreDataAvailable,
    // Pass this back as continueRequest to get the next batch.
    requestId: moreDataAvailable ? resp.requestId : undefined,
    results: resp.results,
  };
}

function props(args: Record<string, unknown>, defaults: string[]): string[] {
  const given = args.properties as string[] | undefined;
  return given && given.length > 0 ? given : defaults;
}

const eq = (property: string, value: unknown): Filter | undefined =>
  value === undefined || value === null || value === "" ? undefined : { property, operator: "equals", value };

const EVENT_TYPES = ["Sent", "Open", "Click", "Bounce", "Unsub", "NotSent"];
const EVENT_COMMON = ["SendID", "SubscriberKey", "EventDate", "EventType", "TriggeredSendDefinitionObjectID", "BatchID"];
const EVENT_EXTRA: Record<string, string[]> = {
  Click: ["URL", "URLID"],
  Bounce: ["BounceCategory", "BounceType", "SMTPCode", "SMTPReason"],
  Unsub: ["IsMasterUnsubscribed"],
};

const DEFAULTS = {
  send: [
    "ID",
    "EmailName",
    "Subject",
    "FromName",
    "FromAddress",
    "SentDate",
    "Status",
    "NumberTargeted",
    "NumberSent",
    "NumberDelivered",
    "NumberErrored",
    "NumberExcluded",
    "HardBounces",
    "SoftBounces",
    "OtherBounces",
    "UniqueOpens",
    "UniqueClicks",
    "Unsubscribes",
  ],
  senderProfile: ["ObjectID", "CustomerKey", "Name", "Description", "FromName", "FromAddress"],
  sendClassification: ["ObjectID", "CustomerKey", "Name", "Description", "SenderProfile.CustomerKey", "DeliveryProfile.CustomerKey"],
  list: ["ID", "ListName", "CustomerKey", "Description", "Category", "Type", "ListClassification", "CreatedDate", "ModifiedDate"],
  listSubscriber: ["SubscriberKey", "ListID", "Status", "CreatedDate", "ModifiedDate", "UnsubscribedDate"],
  folder: ["ID", "Name", "CustomerKey", "ContentType", "ParentFolder.ID", "ParentFolder.Name", "Description", "IsActive", "IsEditable"],
  triggeredSend: [
    "ObjectID",
    "CustomerKey",
    "Name",
    "Description",
    "TriggeredSendStatus",
    "Email.ID",
    "List.ID",
    "CreatedDate",
    "ModifiedDate",
  ],
  triggeredSendSummary: [
    "CustomerKey",
    "Sent",
    "Queued",
    "InProcess",
    "Bounces",
    "Opens",
    "UniqueOpens",
    "Clicks",
    "UniqueClicks",
    "OptOuts",
    "NotSentDueToOptOut",
    "NotSentDueToUndeliverable",
    "NotSentDueToError",
  ],
};

const PROPERTIES = arr("Properties to return instead of the default set. One unknown name fails the whole request; check with sfmc_soap_describe.", {
  type: "string",
});

export const soapObjectTools: Tool[] = [
  {
    name: "sfmc_soap_retrieve",
    description:
      "Retrieve any SOAP object type (for example Email, Send, List, Subscriber, DataFolder, BounceEvent, Account, Role). Use sfmc_soap_describe to find the retrievable properties of a type. Returns up to 2,500 objects per call; pass continueRequest for more.",
    inputSchema: input(
      {
        objectType: str("The SOAP object type to retrieve"),
        properties: arr("Properties to return", { type: "string" }),
        filter: FILTER,
        continueRequest: CONTINUE,
      },
      ["objectType", "properties"]
    ),
  },
  {
    name: "sfmc_soap_describe",
    description: "Describe a SOAP object type: its properties, and which of them can be retrieved, created and updated",
    inputSchema: input({ objectType: str("The SOAP object type to describe, for example Subscriber or Send") }, ["objectType"]),
  },
  {
    name: "sfmc_soap_tracking_events",
    description:
      "Retrieve email tracking events of one type (Sent, Open, Click, Bounce, Unsub, NotSent). Narrow by send, subscriber or date range; at least one of those is required. Returns up to 2,500 events per call.",
    inputSchema: input(
      {
        eventType: str("The kind of event", { enum: EVENT_TYPES }),
        sendId: str("Only events of this send (the Send ID, also called Job ID)"),
        subscriberKey: str("Only events of this subscriber"),
        startDate: str("Only events on or after this date and time, ISO 8601, for example 2026-01-31T00:00:00"),
        endDate: str("Only events on or before this date and time, ISO 8601"),
        properties: PROPERTIES,
        continueRequest: CONTINUE,
      },
      ["eventType"]
    ),
  },
  {
    name: "sfmc_soap_send_retrieve",
    description:
      "Retrieve email sends (jobs) with their totals: targeted, sent, delivered, bounces, unique opens, unique clicks and unsubscribes. Filter by send ID or sent date range.",
    inputSchema: input({
      sendId: str("Only this send (the Send ID, also called Job ID)"),
      startDate: str("Only sends on or after this date and time, ISO 8601"),
      endDate: str("Only sends on or before this date and time, ISO 8601"),
      properties: PROPERTIES,
      filter: obj("A custom filter, used instead of sendId, startDate and endDate"),
      continueRequest: CONTINUE,
    }),
  },
  {
    name: "sfmc_soap_sender_profile_list",
    description: "List sender profiles (from name and address), for use in send classifications and send definitions",
    inputSchema: input({ properties: PROPERTIES, filter: FILTER, continueRequest: CONTINUE }),
  },
  {
    name: "sfmc_soap_send_classification_list",
    description: "List send classifications with their sender profile and delivery profile keys",
    inputSchema: input({ properties: PROPERTIES, filter: FILTER, continueRequest: CONTINUE }),
  },
  {
    name: "sfmc_soap_subscriber_list_retrieve",
    description: "List subscriber lists and publication lists, with their IDs, types and folders",
    inputSchema: input({ properties: PROPERTIES, filter: FILTER, continueRequest: CONTINUE }),
  },
  {
    name: "sfmc_soap_list_subscriber_retrieve",
    description:
      "Retrieve list membership with subscription status. Pass listId for the members of a list, subscriberKey for every list a subscriber is on and their status on each, or both.",
    inputSchema: input({
      listId: str("Only members of this list"),
      subscriberKey: str("Only memberships of this subscriber"),
      status: str("Only memberships with this status", { enum: ["Active", "Bounced", "Held", "Unsubscribed", "Deleted"] }),
      properties: PROPERTIES,
      continueRequest: CONTINUE,
    }),
  },
  {
    name: "sfmc_soap_folder_list",
    description:
      "List folders of one content type with their parent folders. Common content types: dataextension, shared_dataextension, email, asset, queryactivity, automations, journey, triggered_send, list, publication.",
    inputSchema: input({
      contentType: str("Only folders of this content type, for example dataextension"),
      parentFolderId: str("Only folders directly under this folder ID"),
      properties: PROPERTIES,
      continueRequest: CONTINUE,
    }),
  },
  {
    name: "sfmc_soap_triggered_send_list",
    description: "List classic triggered send definitions with their status, email and list",
    inputSchema: input({
      status: str("Only definitions with this status", { enum: ["New", "Active", "Inactive", "Canceled", "Deleted"] }),
      properties: PROPERTIES,
      filter: obj("A custom filter, used instead of status"),
      continueRequest: CONTINUE,
    }),
  },
  {
    name: "sfmc_soap_triggered_send_summary",
    description: "Get the running totals of a classic triggered send definition: sent, queued, bounces, opens, clicks and opt-outs",
    inputSchema: input(
      { triggeredSendKey: str("External key of the triggered send definition"), properties: PROPERTIES },
      ["triggeredSendKey"]
    ),
  },
  {
    name: "sfmc_soap_triggered_send_create",
    description:
      "Create a classic triggered send definition. It is created with status New; start it with sfmc_soap_triggered_send_update before sending.",
    inputSchema: input(
      {
        triggeredSendKey: str("External key for the new definition"),
        name: str("Name of the definition"),
        description: str("Description"),
        emailId: str("Legacy ID of the email to send"),
        sendClassificationKey: str("External key of the send classification, from sfmc_soap_send_classification_list"),
        listId: str("ID of the list or publication list that tracks subscriptions for these sends"),
        emailSubject: str("Subject line that overrides the email's own"),
        autoAddSubscribers: bool("Whether to add recipients to the list. Default true."),
        autoUpdateSubscribers: bool("Whether to update subscriber attributes from the send. Default true."),
      },
      ["triggeredSendKey", "name", "emailId", "sendClassificationKey"]
    ),
  },
  {
    name: "sfmc_soap_triggered_send_update",
    description:
      "Start, pause or republish a classic triggered send definition. Active starts it, Inactive pauses it (queued messages wait), and refreshContent publishes the current version of its email.",
    inputSchema: input(
      {
        triggeredSendKey: str("External key of the triggered send definition"),
        status: str("New status", { enum: ["Active", "Inactive"] }),
        refreshContent: bool("true to republish the email content the definition sends"),
      },
      ["triggeredSendKey"]
    ),
  },
];

function assertWriteOk(parsed: unknown, responseName: string, what: string): unknown {
  const body = childByLocalName(childByLocalName(parsed, "Envelope"), "Body");
  const fault = childByLocalName(body, "Fault");
  if (fault) throw new Error(`SOAP fault: ${JSON.stringify(fault)}`);
  const msg = childByLocalName(body, responseName) as Record<string, unknown> | undefined;
  const status = String(msg?.OverallStatus ?? "");
  if (status !== "OK") {
    throw new Error(`${what} failed: ${status || "no status returned"} ${JSON.stringify(msg?.Results ?? "")}`);
  }
  return { overallStatus: status, requestId: msg?.RequestID, results: toArray(msg?.Results as unknown) };
}

export async function handleSoapObjectTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  const filter = args.filter as Filter | undefined;
  const next = args.continueRequest;

  switch (name) {
    case "sfmc_soap_retrieve":
      return retrieve(config, String(need(args, "objectType")), need(args, "properties") as string[], filter, next);

    case "sfmc_soap_describe": {
      const body = `<DefinitionRequestMsg ${PARTNER_NS}>
        <DescribeRequests>
          <ObjectDefinitionRequest>
            <ObjectType>${escapeXml(need(args, "objectType"))}</ObjectType>
          </ObjectDefinitionRequest>
        </DescribeRequests>
      </DefinitionRequestMsg>`;
      const parsed = await soapRequest(config, "Describe", body);
      const envelopeBody = childByLocalName(childByLocalName(parsed, "Envelope"), "Body");
      const fault = childByLocalName(envelopeBody, "Fault");
      if (fault) throw new Error(`SOAP fault: ${JSON.stringify(fault)}`);
      const msg = childByLocalName(envelopeBody, "DefinitionResponseMsg") as Record<string, unknown> | undefined;
      const definition = (msg?.ObjectDefinition ?? {}) as Record<string, unknown>;
      const properties = toArray(definition.Properties as Record<string, unknown> | Record<string, unknown>[]);
      if (properties.length === 0) {
        throw new Error(`No definition returned for ${args.objectType}. Object type names are case sensitive.`);
      }
      const flag = (value: unknown) => String(value) === "true";
      return {
        objectType: definition.ObjectType ?? args.objectType,
        propertyCount: properties.length,
        properties: properties.map((p) => ({
          name: p.Name,
          dataType: p.DataType,
          isRetrievable: flag(p.IsRetrievable),
          isCreatable: flag(p.IsCreatable),
          isUpdatable: flag(p.IsUpdatable),
          isRequired: flag(p.IsRequired),
        })),
      };
    }

    case "sfmc_soap_tracking_events": {
      const eventType = String(need(args, "eventType"));
      if (!EVENT_TYPES.includes(eventType)) {
        throw new Error(`eventType must be one of ${EVENT_TYPES.join(", ")}`);
      }
      const where = allOf([
        eq("SendID", args.sendId),
        eq("SubscriberKey", args.subscriberKey),
        args.startDate ? { property: "EventDate", operator: "greaterThanOrEqual", dateValue: args.startDate } : undefined,
        args.endDate ? { property: "EventDate", operator: "lessThanOrEqual", dateValue: args.endDate } : undefined,
      ]);
      // An unfiltered retrieve walks every event the account has kept.
      if (!where && !next) {
        throw new Error("Provide at least one of sendId, subscriberKey, startDate or endDate");
      }
      return retrieve(config, `${eventType}Event`, props(args, [...EVENT_COMMON, ...(EVENT_EXTRA[eventType] ?? [])]), where, next);
    }

    case "sfmc_soap_send_retrieve": {
      const where =
        filter ??
        allOf([
          eq("ID", args.sendId),
          args.startDate ? { property: "SentDate", operator: "greaterThanOrEqual", dateValue: args.startDate } : undefined,
          args.endDate ? { property: "SentDate", operator: "lessThanOrEqual", dateValue: args.endDate } : undefined,
        ]);
      return retrieve(config, "Send", props(args, DEFAULTS.send), where, next);
    }

    case "sfmc_soap_sender_profile_list":
      return retrieve(config, "SenderProfile", props(args, DEFAULTS.senderProfile), filter, next);
    case "sfmc_soap_send_classification_list":
      return retrieve(config, "SendClassification", props(args, DEFAULTS.sendClassification), filter, next);
    case "sfmc_soap_subscriber_list_retrieve":
      return retrieve(config, "List", props(args, DEFAULTS.list), filter, next);

    case "sfmc_soap_list_subscriber_retrieve": {
      const where = allOf([eq("ListID", args.listId), eq("SubscriberKey", args.subscriberKey), eq("Status", args.status)]);
      if (!where && !next) throw new Error("Provide listId, subscriberKey or both");
      return retrieve(config, "ListSubscriber", props(args, DEFAULTS.listSubscriber), where, next);
    }

    case "sfmc_soap_folder_list": {
      const where = allOf([eq("ContentType", args.contentType), eq("ParentFolder.ID", args.parentFolderId)]);
      return retrieve(config, "DataFolder", props(args, DEFAULTS.folder), where, next);
    }

    case "sfmc_soap_triggered_send_list":
      return retrieve(
        config,
        "TriggeredSendDefinition",
        props(args, DEFAULTS.triggeredSend),
        filter ?? eq("TriggeredSendStatus", args.status),
        next
      );

    case "sfmc_soap_triggered_send_summary":
      return retrieve(
        config,
        "TriggeredSendSummary",
        props(args, DEFAULTS.triggeredSendSummary),
        eq("CustomerKey", need(args, "triggeredSendKey"))
      );

    case "sfmc_soap_triggered_send_create": {
      const optional = (tag: string, value: unknown) =>
        value === undefined || value === null || value === "" ? "" : `<${tag}>${escapeXml(value)}</${tag}>`;
      // Elements follow the order in which Describe lists the type's properties.
      const body = `<CreateRequest ${PARTNER_NS}>
        <Objects xsi:type="TriggeredSendDefinition">
          <CustomerKey>${escapeXml(need(args, "triggeredSendKey"))}</CustomerKey>
          <Name>${escapeXml(need(args, "name"))}</Name>
          ${optional("Description", args.description)}
          <AutoAddSubscribers>${args.autoAddSubscribers === false ? "false" : "true"}</AutoAddSubscribers>
          <AutoUpdateSubscribers>${args.autoUpdateSubscribers === false ? "false" : "true"}</AutoUpdateSubscribers>
          ${optional("EmailSubject", args.emailSubject)}
          <Email><ID>${escapeXml(need(args, "emailId"))}</ID></Email>
          ${args.listId ? `<List><ID>${escapeXml(args.listId)}</ID></List>` : ""}
          <SendClassification><CustomerKey>${escapeXml(need(args, "sendClassificationKey"))}</CustomerKey></SendClassification>
        </Objects>
      </CreateRequest>`;
      return assertWriteOk(await soapRequest(config, "Create", body), "CreateResponse", "Creating the triggered send definition");
    }

    case "sfmc_soap_triggered_send_update": {
      if (args.status === undefined && args.refreshContent === undefined) {
        throw new Error("Provide status, refreshContent or both");
      }
      if (args.status !== undefined && args.status !== "Active" && args.status !== "Inactive") {
        throw new Error("status must be Active or Inactive");
      }
      const body = `<UpdateRequest ${PARTNER_NS}>
        <Objects xsi:type="TriggeredSendDefinition">
          <CustomerKey>${escapeXml(need(args, "triggeredSendKey"))}</CustomerKey>
          ${args.status ? `<TriggeredSendStatus>${escapeXml(args.status)}</TriggeredSendStatus>` : ""}
          ${args.refreshContent === undefined ? "" : `<RefreshContent>${args.refreshContent ? "true" : "false"}</RefreshContent>`}
        </Objects>
      </UpdateRequest>`;
      return assertWriteOk(await soapRequest(config, "Update", body), "UpdateResponse", "Updating the triggered send definition");
    }

    default:
      throw new Error(`Unknown SOAP object tool: ${name}`);
  }
}
