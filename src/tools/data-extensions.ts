import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { restRequest } from "../client.js";
import { PAGING, arr, bodyWithout, bool, input, need, num, obj, query, seg, str } from "./schema.js";

// Data extension definitions and rows over REST. These address a data
// extension by its object ID (a GUID), which sfmc_de_list returns; the SOAP
// tools and the sfmc_de_upsert_* tools address it by external key.

const FIELD = {
  type: "object",
  properties: {
    name: str("Field name"),
    type: str("Data type", { enum: ["Text", "Number", "Date", "Boolean", "EmailAddress", "Phone", "Decimal", "Locale"] }),
    length: num("Maximum length for Text fields; precision for Decimal"),
    scale: num("Digits after the decimal point for Decimal fields"),
    isPrimaryKey: bool("Whether the field is part of the primary key"),
    isNullable: bool("Whether the field accepts null"),
    defaultValue: str("Default value"),
    description: str("Field description"),
  },
};

const DE_FIELDS = {
  name: str("Name of the data extension"),
  key: str("External key of the data extension"),
  description: str("Description"),
  categoryId: num("Folder ID, from sfmc_soap_folder_list with contentType dataextension"),
  isSendable: bool("Whether the data extension can be used to send messages"),
  sendableCustomObjectField: str("For a sendable data extension, the field that relates to subscribers"),
  sendableSubscriberField: str("For a sendable data extension, the subscriber field it relates to, for example _SubscriberKey"),
  isTestable: bool("Whether the data extension can be used for test sends"),
  dataRetentionProperties: obj(
    "Retention policy: { isDeleteAtEndOfRetentionPeriod, isRowBasedRetention, isResetRetentionPeriodOnImport, ... }"
  ),
};

const ROWS_QUERY = {
  page: "$page",
  pageSize: "$pagesize",
  fields: "$fields",
  filter: "$filter",
  orderBy: "$orderBy",
  top: "$top",
  offset: "$offset",
};

export const dataExtensionTools: Tool[] = [
  {
    name: "sfmc_de_list",
    description: "Search data extensions by name. Returns each match with its object ID, external key and folder.",
    inputSchema: input({ search: str("Text to search for in data extension names"), ...PAGING }, ["search"]),
  },
  {
    name: "sfmc_de_get",
    description: "Get a data extension definition by object ID",
    inputSchema: input({ dataExtensionId: str("Object ID of the data extension") }, ["dataExtensionId"]),
  },
  {
    name: "sfmc_de_get_fields",
    description: "List the fields of a data extension by object ID, with types, lengths and primary keys",
    inputSchema: input({ dataExtensionId: str("Object ID of the data extension") }, ["dataExtensionId"]),
  },
  {
    name: "sfmc_de_list_by_folder",
    description: "List the data extensions in a folder",
    inputSchema: input({ categoryId: num("Folder ID"), ...PAGING }, ["categoryId"]),
  },
  {
    name: "sfmc_de_create",
    description: "Create a data extension with its fields",
    inputSchema: input({ ...DE_FIELDS, fields: arr("Fields of the data extension", FIELD) }, ["name", "fields"]),
  },
  {
    name: "sfmc_de_update",
    description: "Update the properties of a data extension by object ID: name, description, folder, sendable settings, retention",
    inputSchema: input({ dataExtensionId: str("Object ID of the data extension"), ...DE_FIELDS }, ["dataExtensionId"]),
  },
  {
    name: "sfmc_de_delete",
    description: "Delete a data extension and all of its rows by object ID. This cannot be undone.",
    inputSchema: input({ dataExtensionId: str("Object ID of the data extension") }, ["dataExtensionId"]),
  },
  {
    name: "sfmc_de_clear",
    description: "Delete every row in a data extension by object ID, keeping the definition. This cannot be undone.",
    inputSchema: input({ dataExtensionId: str("Object ID of the data extension") }, ["dataExtensionId"]),
  },
  {
    name: "sfmc_de_add_fields",
    description: "Add fields to a data extension by object ID. Runs asynchronously.",
    inputSchema: input(
      { dataExtensionId: str("Object ID of the data extension"), fields: arr("Fields to add", FIELD) },
      ["dataExtensionId", "fields"]
    ),
  },
  {
    name: "sfmc_de_update_fields",
    description:
      "Change existing fields of a data extension by object ID. Runs asynchronously. Each field needs its id from sfmc_de_get_fields. Shortening a field or changing its type can lose data.",
    inputSchema: input(
      {
        dataExtensionId: str("Object ID of the data extension"),
        fields: arr("Fields to change, each with its id", { type: "object" }),
      },
      ["dataExtensionId", "fields"]
    ),
  },
  {
    name: "sfmc_de_get_rows",
    description:
      "Read rows from a data extension by external key or object ID, with filtering, field selection, sorting and paging",
    inputSchema: input({
      deExternalKey: str("External key of the data extension"),
      dataExtensionId: str("Object ID of the data extension, used when deExternalKey is not given"),
      filter: str("Row filter, for example: EmailAddress eq 'a@example.com' or Status ne 'Closed'. Use single quotes around values."),
      fields: str("Comma separated field names to return. Default: all fields."),
      orderBy: str("Sort field and direction, for example: CreatedDate DESC"),
      top: num("Return only the first N matching rows"),
      offset: num("Number of rows to skip"),
      ...PAGING,
    }),
  },
  {
    name: "sfmc_de_get_rows_page",
    description: "Read another page of a sfmc_de_get_rows result, using the requestToken that call returned",
    inputSchema: input(
      {
        requestToken: str("The requestToken from a previous sfmc_de_get_rows response"),
        page: num("Page of results to retrieve"),
        offset: num("Number of rows to skip"),
      },
      ["requestToken"]
    ),
  },
  {
    name: "sfmc_de_async_insert_rows",
    description:
      "Queue rows to be written to a data extension by external key. mode insert adds rows; mode upsert updates rows whose primary key exists and adds the rest. Returns a requestId for sfmc_de_async_status.",
    inputSchema: input(
      {
        deExternalKey: str("External key of the data extension"),
        items: arr("Rows to write, each an object of field name to value", { type: "object" }),
        mode: str("insert or upsert. Default: insert", { enum: ["insert", "upsert"] }),
      },
      ["deExternalKey", "items"]
    ),
  },
  {
    name: "sfmc_de_async_status",
    description: "Get the status of an asynchronous data extension row request by requestId",
    inputSchema: input({ requestId: str("The requestId an async row tool returned") }, ["requestId"]),
  },
  {
    name: "sfmc_de_async_results",
    description: "Get the per-row results of a finished asynchronous data extension row request, including rows that failed",
    inputSchema: input({ requestId: str("The requestId an async row tool returned") }, ["requestId"]),
  },
];

export async function handleDataExtensionTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  const de = () => `data/v1/customobjects/${seg(need(args, "dataExtensionId"))}`;

  switch (name) {
    case "sfmc_de_list":
      return restRequest(
        config,
        "GET",
        "data/v1/customobjects",
        undefined,
        query(args, { search: "$search", page: "$page", pageSize: "$pagesize" })
      );
    case "sfmc_de_get":
      return restRequest(config, "GET", de());
    case "sfmc_de_get_fields":
      return restRequest(config, "GET", `${de()}/fields`);
    case "sfmc_de_list_by_folder":
      return restRequest(
        config,
        "GET",
        `data/v1/customobjects/category/${seg(need(args, "categoryId"))}`,
        undefined,
        query(args, { page: "$page", pageSize: "$pagesize" })
      );
    case "sfmc_de_create":
      return restRequest(config, "POST", "data/v1/customobjects", bodyWithout(args));
    case "sfmc_de_update":
      return restRequest(config, "PATCH", de(), bodyWithout(args, "dataExtensionId"));
    case "sfmc_de_delete":
      return restRequest(config, "DELETE", de());
    case "sfmc_de_clear":
      return restRequest(config, "POST", `${de()}/cleardata`);
    case "sfmc_de_add_fields":
      return restRequest(config, "POST", `data/v1/customobjectsasync/${seg(need(args, "dataExtensionId"))}/fields`, {
        fields: need(args, "fields"),
      });
    case "sfmc_de_update_fields":
      return restRequest(config, "PATCH", `data/v1/customobjectsasync/${seg(need(args, "dataExtensionId"))}/fields`, {
        fields: need(args, "fields"),
      });
    case "sfmc_de_get_rows": {
      let target: string;
      if (args.deExternalKey) target = `key/${seg(args.deExternalKey)}`;
      else if (args.dataExtensionId) target = seg(args.dataExtensionId);
      else throw new Error("Provide either deExternalKey or dataExtensionId");
      return restRequest(config, "GET", `data/v1/customobjectdata/${target}/rowset`, undefined, query(args, ROWS_QUERY));
    }
    case "sfmc_de_get_rows_page":
      return restRequest(
        config,
        "GET",
        `data/v1/customobjectdata/token/${seg(need(args, "requestToken"))}/rowset`,
        undefined,
        query(args, { page: "$page", offset: "$offset" })
      );
    case "sfmc_de_async_insert_rows":
      return restRequest(
        config,
        args.mode === "upsert" ? "PUT" : "POST",
        `data/v1/async/dataextensions/key:${seg(need(args, "deExternalKey"))}/rows`,
        { items: need(args, "items") }
      );
    case "sfmc_de_async_status":
      return restRequest(config, "GET", `data/v1/async/${seg(need(args, "requestId"))}/status`);
    case "sfmc_de_async_results":
      return restRequest(config, "GET", `data/v1/async/${seg(need(args, "requestId"))}/results`);
    default:
      throw new Error(`Unknown data extension tool: ${name}`);
  }
}
