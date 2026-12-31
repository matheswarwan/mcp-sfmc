import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SFMCConfig } from "../types.js";
import { restRequest } from "../client.js";
import { PAGING, arr, bodyWithout, bool, idOrKey, input, need, num, obj, query, seg, str } from "./schema.js";

// Automation Studio over REST. The SOAP automation tools in soap.ts address an
// automation by external key; these use the REST IDs that the list calls return.

const LIST = {
  ...PAGING,
  filter: str("OData style filter, for example: name like 'Daily' or status eq 2. Use single quotes around values."),
  orderBy: str("Sort field and direction, for example: name ASC"),
};
const LIST_QUERY = { page: "$page", pageSize: "$pagesize", filter: "$filter", orderBy: "$orderBy" };

const FILE_TRANSFER_FIELDS = {
  name: str("Name of the file transfer activity"),
  customerKey: str("External key of the file transfer activity"),
  description: str("Description"),
  fileSpec: str("File naming pattern to transfer"),
  fileTransferLocationId: str("ID of the file location to transfer to or from"),
  isUpload: bool("true moves a file from the Safehouse to the location; false manages a file already at the location"),
  isCompressed: bool("Whether the file is compressed"),
  isEncrypted: bool("Whether the file is encrypted"),
  isPgp: bool("Whether the file uses PGP encryption"),
  isFileSpecLocalized: bool("Whether date tokens in fileSpec use the account time zone"),
  maxFileAge: num("Maximum file age"),
  maxFileAgeScheduleOffset: num("Maximum file age schedule offset"),
  maxImportFrequency: num("Maximum import frequency"),
  publicKeyManagementId: num("ID of the public key used for encryption"),
};

const QUERY_FIELDS = {
  name: str("Name of the query activity"),
  key: str("External key of the query activity"),
  description: str("Description"),
  queryText: str("The SQL statement"),
  targetName: str("Name of the target data extension"),
  targetKey: str("External key of the target data extension"),
  targetId: str("Object ID of the target data extension"),
  targetUpdateTypeName: str("How results are written to the target", { enum: ["Overwrite", "Update", "Append"] }),
  targetUpdateTypeId: num("Numeric form of the update type: 0 Overwrite, 1 Update, 2 Append"),
  categoryId: num("Folder ID for the query activity"),
};

export const automationTools: Tool[] = [
  {
    name: "sfmc_automation_list",
    description: "List Automation Studio automations, with paging, filtering and sorting",
    inputSchema: input({
      ...LIST,
      view: str("Pass 'targetdes' to include the target data extensions of each automation", { enum: ["targetdes"] }),
    }),
  },
  {
    name: "sfmc_automation_get",
    description: "Get one automation by ID, including its steps, activities and start source",
    inputSchema: input({ automationId: str("The automation ID") }, ["automationId"]),
  },
  {
    name: "sfmc_automation_create",
    description:
      "Create an automation from existing Automation Studio activities. Steps reference activities by activityObjectId and objectTypeId.",
    inputSchema: input(
      {
        name: str("Name of the automation"),
        key: str("External key of the automation"),
        description: str("Description"),
        categoryId: num("Folder ID, from sfmc_automation_list_folders"),
        steps: arr("Steps in order. Each step: { stepNumber, annotation, activities: [{ name, activityObjectId, objectTypeId, displayOrder }] }", {
          type: "object",
        }),
        startSource: obj(
          "How the automation starts: { typeId, schedule } for scheduled (typeId 1), { typeId, fileDrop } for file drop, { typeId, automationTrigger } for triggered (typeId 2)"
        ),
      },
      ["name"]
    ),
  },
  {
    name: "sfmc_automation_update",
    description:
      "Update an automation by ID. Send the full automation as returned by sfmc_automation_get with your changes applied; steps you leave out are removed.",
    inputSchema: input(
      {
        automationId: str("The automation ID"),
        automation: obj("The automation definition to save"),
      },
      ["automationId", "automation"]
    ),
  },
  {
    name: "sfmc_automation_run_once",
    description: "Run every activity in an automation one time, now. Provide the automation ID or its external key.",
    inputSchema: input({
      automationId: str("The automation ID"),
      automationKey: str("The automation external key, used when automationId is not given"),
    }),
  },
  {
    name: "sfmc_automation_set_schedule_trigger",
    description: "Activate or deactivate the trigger of an automation, by automation ID",
    inputSchema: input(
      { automationId: str("The automation ID"), isActive: bool("true to activate, false to deactivate") },
      ["automationId", "isActive"]
    ),
  },
  {
    name: "sfmc_automation_set_file_trigger",
    description: "Activate or deactivate the file drop trigger of an automation, by automation ID or external key",
    inputSchema: input(
      {
        automationId: str("The file drop automation ID"),
        automationKey: str("The external key of the file trigger, used when automationId is not given"),
        isActive: bool("true to activate, false to deactivate"),
      },
      ["isActive"]
    ),
  },
  {
    name: "sfmc_automation_fire_trigger",
    description:
      "Start a triggered automation by announcing that a file arrived at a file location. Returns a requestId for sfmc_automation_trigger_status.",
    inputSchema: input(
      {
        fileTransferLocationKey: str("External key of the file location"),
        filename: str("Name of the file"),
        relativePath: str("Folder path inside the location, without the bucket or container name"),
        deduplicationKey: str("Optional key; repeats within 24 hours with the same key are ignored"),
      },
      ["fileTransferLocationKey", "filename"]
    ),
  },
  {
    name: "sfmc_automation_trigger_status",
    description: "Check the status of a trigger request made with sfmc_automation_fire_trigger",
    inputSchema: input({ requestId: str("The requestId returned when the trigger was fired") }, ["requestId"]),
  },
  {
    name: "sfmc_automation_list_folders",
    description: "List Automation Studio folders",
    inputSchema: input({
      filter: str("Folder filter. Default: categorytype eq automations"),
    }),
  },

  // SQL query activities
  {
    name: "sfmc_automation_query_list",
    description: "List SQL query activities",
    inputSchema: input(LIST),
  },
  {
    name: "sfmc_automation_query_get",
    description: "Get one SQL query activity by ID, including its SQL text and target data extension",
    inputSchema: input({ queryId: str("The query activity ID (queryDefinitionId)") }, ["queryId"]),
  },
  {
    name: "sfmc_automation_query_create",
    description: "Create a SQL query activity that writes its results to a target data extension",
    inputSchema: input(QUERY_FIELDS, ["name", "queryText", "targetKey", "targetUpdateTypeName"]),
  },
  {
    name: "sfmc_automation_query_update",
    description: "Update a SQL query activity by ID. Only the fields you pass are changed.",
    inputSchema: input({ queryId: str("The query activity ID (queryDefinitionId)"), ...QUERY_FIELDS }, ["queryId"]),
  },
  {
    name: "sfmc_automation_query_run",
    description:
      "Run a SQL query activity now. An Overwrite query replaces every row in its target data extension, so check the target and update type first.",
    inputSchema: input({ queryId: str("The query activity ID (queryDefinitionId)") }, ["queryId"]),
  },
  {
    name: "sfmc_automation_query_validate",
    description: "Check SQL text for syntax errors without saving or running it",
    inputSchema: input({ queryText: str("The SQL statement to validate") }, ["queryText"]),
  },

  // File transfer activities
  {
    name: "sfmc_automation_file_transfer_list",
    description: "List file transfer activities. Sorting supports only name and customerkey.",
    inputSchema: input(LIST),
  },
  {
    name: "sfmc_automation_file_transfer_get",
    description: "Get one file transfer activity by ID",
    inputSchema: input({ fileTransferId: str("The file transfer activity ID") }, ["fileTransferId"]),
  },
  {
    name: "sfmc_automation_file_transfer_create",
    description: "Create a file transfer activity",
    inputSchema: input(FILE_TRANSFER_FIELDS, ["name", "fileSpec", "fileTransferLocationId"]),
  },
  {
    name: "sfmc_automation_file_transfer_update",
    description: "Update a file transfer activity by ID",
    inputSchema: input({ fileTransferId: str("The file transfer activity ID"), ...FILE_TRANSFER_FIELDS }, ["fileTransferId"]),
  },
  {
    name: "sfmc_automation_file_transfer_delete",
    description: "Delete a file transfer activity by ID",
    inputSchema: input({ fileTransferId: str("The file transfer activity ID") }, ["fileTransferId"]),
  },
  {
    name: "sfmc_automation_file_transfer_start",
    description: "Queue a file transfer activity to run now",
    inputSchema: input({ fileTransferId: str("The file transfer activity ID") }, ["fileTransferId"]),
  },

  // File locations
  {
    name: "sfmc_automation_list_ftp_locations",
    description: "List the FTP locations Automation Studio can use, with the IDs that file transfer activities reference",
    inputSchema: input({}),
  },
  {
    name: "sfmc_file_location_list",
    description: "List file locations (external SFTP, Amazon S3, Azure Blob, Google Cloud Storage)",
    inputSchema: input({
      ...PAGING,
      locationType: str("Only locations of this type", {
        enum: ["ExternalSftp", "AmazonSimpleStorage", "AzureBlobStorage", "GcpBlobStorage"],
      }),
    }),
  },
  {
    name: "sfmc_file_location_get",
    description: "Get one file location by external key",
    inputSchema: input({ customerKey: str("External key of the file location") }, ["customerKey"]),
  },
  {
    name: "sfmc_file_location_delete",
    description: "Delete a file location by external key. Activities that use it stop working.",
    inputSchema: input({ customerKey: str("External key of the file location") }, ["customerKey"]),
  },

  // Other activity types
  {
    name: "sfmc_automation_script_list",
    description: "List SSJS script activities",
    inputSchema: input(LIST),
  },
  {
    name: "sfmc_automation_script_run",
    description: "Run an SSJS script activity one time, now. The script can read and change anything its code reaches.",
    inputSchema: input({ scriptId: str("The script activity ID (ssjsActivityId)") }, ["scriptId"]),
  },
  {
    name: "sfmc_automation_import_list",
    description: "List import file activities",
    inputSchema: input(LIST),
  },
  {
    name: "sfmc_automation_filter_list",
    description: "List filter activities",
    inputSchema: input(LIST),
  },
  {
    name: "sfmc_automation_filter_definition_list",
    description:
      "List the filter definitions that filter activities use. Pass categoryId to list one folder with each definition's filter XML; without it, every definition is listed in summary.",
    inputSchema: input({
      categoryId: num("Folder ID, from sfmc_soap_folder_list with contentType filterdefinition"),
      ...PAGING,
    }),
  },
  {
    name: "sfmc_automation_data_extract_list",
    description: "List data extract activities",
    inputSchema: input(LIST),
  },
];

export async function handleAutomationTool(
  name: string,
  args: Record<string, unknown>,
  config: SFMCConfig
): Promise<unknown> {
  const list = (path: string) => restRequest(config, "GET", path, undefined, query(args, LIST_QUERY));

  switch (name) {
    case "sfmc_automation_list":
      return restRequest(config, "GET", "automation/v1/automations", undefined, query(args, { ...LIST_QUERY, view: "view" }));
    case "sfmc_automation_get":
      return restRequest(config, "GET", `automation/v1/automations/${seg(need(args, "automationId"))}`);
    case "sfmc_automation_create":
      return restRequest(config, "POST", "automation/v1/automations", bodyWithout(args));
    case "sfmc_automation_update":
      return restRequest(config, "PATCH", `automation/v1/automations/${seg(need(args, "automationId"))}`, need(args, "automation"));
    case "sfmc_automation_run_once":
      return restRequest(config, "POST", `automation/v1/automations/${idOrKey(args, "automationId", "automationKey")}/actions/runallonce`);
    case "sfmc_automation_set_schedule_trigger":
      return restRequest(config, "PATCH", `automation/v1/automations/trigger/${seg(need(args, "automationId"))}`, {
        isActive: need(args, "isActive"),
      });
    case "sfmc_automation_set_file_trigger":
      return restRequest(config, "PATCH", `automation/v1/automations/filetrigger/${idOrKey(args, "automationId", "automationKey")}`, {
        isActive: need(args, "isActive"),
      });
    case "sfmc_automation_fire_trigger":
      return restRequest(config, "POST", "automation/v1/automations/trigger", bodyWithout(args));
    case "sfmc_automation_trigger_status":
      return restRequest(config, "GET", `automation/v1/automations/trigger/status/${seg(need(args, "requestId"))}`);
    case "sfmc_automation_list_folders":
      return restRequest(config, "GET", "automation/v1/folders", undefined, {
        $filter: (args.filter as string) || "categorytype eq automations",
      });

    case "sfmc_automation_query_list":
      return list("automation/v1/queries");
    case "sfmc_automation_query_get":
      return restRequest(config, "GET", `automation/v1/queries/${seg(need(args, "queryId"))}`);
    case "sfmc_automation_query_create":
      return restRequest(config, "POST", "automation/v1/queries", bodyWithout(args));
    case "sfmc_automation_query_update":
      return restRequest(config, "PATCH", `automation/v1/queries/${seg(need(args, "queryId"))}`, bodyWithout(args, "queryId"));
    case "sfmc_automation_query_run":
      return restRequest(config, "POST", `automation/v1/queries/${seg(need(args, "queryId"))}/actions/start`);
    case "sfmc_automation_query_validate":
      return restRequest(config, "POST", "automation/v1/queries/actions/validate", { Text: need(args, "queryText") });

    case "sfmc_automation_file_transfer_list":
      return list("automation/v1/fileTransfers");
    case "sfmc_automation_file_transfer_get":
      return restRequest(config, "GET", `automation/v1/fileTransfers/${seg(need(args, "fileTransferId"))}`);
    case "sfmc_automation_file_transfer_create":
      return restRequest(config, "POST", "automation/v1/fileTransfers", bodyWithout(args));
    case "sfmc_automation_file_transfer_update":
      return restRequest(
        config,
        "PATCH",
        `automation/v1/fileTransfers/${seg(need(args, "fileTransferId"))}`,
        bodyWithout(args, "fileTransferId")
      );
    case "sfmc_automation_file_transfer_delete":
      return restRequest(config, "DELETE", `automation/v1/fileTransfers/${seg(need(args, "fileTransferId"))}`);
    case "sfmc_automation_file_transfer_start":
      return restRequest(config, "POST", `automation/v1/fileTransfers/${seg(need(args, "fileTransferId"))}/start`);

    case "sfmc_automation_list_ftp_locations":
      return restRequest(config, "GET", "automation/v1/ftpLocations");
    case "sfmc_file_location_list":
      return restRequest(
        config,
        "GET",
        "data/v1/filetransferlocations",
        undefined,
        query(args, { page: "$page", pageSize: "$pagesize", locationType: "$locationType" })
      );
    case "sfmc_file_location_get":
      return restRequest(config, "GET", `data/v1/filetransferlocation/${seg(need(args, "customerKey"))}`);
    case "sfmc_file_location_delete":
      return restRequest(config, "DELETE", `data/v1/filetransferlocation/${seg(need(args, "customerKey"))}`);

    case "sfmc_automation_script_list":
      return list("automation/v1/scripts");
    case "sfmc_automation_script_run":
      return restRequest(config, "POST", `automation/v1/scripts/${seg(need(args, "scriptId"))}/start`);
    case "sfmc_automation_import_list":
      return list("automation/v1/imports");
    case "sfmc_automation_filter_list":
      return list("automation/v1/filters");
    case "sfmc_automation_filter_definition_list":
      if (args.categoryId !== undefined && args.categoryId !== "") {
        return restRequest(
          config,
          "GET",
          `email/v1/filters/filterdefinition/category/${seg(args.categoryId)}`,
          undefined,
          query(args, { page: "$page", pageSize: "$pageSize" })
        );
      }
      return list("automation/v1/filterdefinitions");
    case "sfmc_automation_data_extract_list":
      return list("automation/v1/dataextracts");
    default:
      throw new Error(`Unknown automation tool: ${name}`);
  }
}
