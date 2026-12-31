import { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

// MCP tool annotations: hints a client uses to decide what it may run without
// asking and what deserves a warning. Every tool is classified here, in one
// place, so the whole safety picture can be reviewed at once. A tool missing
// from this table fails at startup and in the test suite.
//
// The spec defaults are pessimistic (not read-only, destructive, open world),
// so each kind states all four hints rather than leaning on a default.

export type ToolKind = "read" | "local" | "add" | "toggle" | "run" | "update" | "delete";

const KINDS: Record<ToolKind, ToolAnnotations> = {
  // Reads from Marketing Cloud and changes nothing.
  read: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  // Answers from local config or builds JSON in memory; no API call at all.
  local: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  // Creates something new or sends a message. Nothing existing is overwritten,
  // but repeating the call repeats the effect.
  add: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  // Switches a state that can be switched back: pause and resume, activate and deactivate.
  toggle: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  // Runs stored logic (an automation, a query, a script, an import) whose effect
  // depends on what it contains and can overwrite data. Each run counts.
  run: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  // Overwrites existing values. Repeating the same call changes nothing further.
  update: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  // Removes data or stops something for good.
  delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
};

const BY_KIND: Record<ToolKind, string[]> = {
  local: [
    "sfmc_list_business_units",
    "sfmc_asset_list_types",
    "sfmc_journey_build_email_activity",
    "sfmc_journey_build_wait_activity",
    "sfmc_journey_build_random_split_activity",
    "sfmc_journey_build_api_event_trigger",
    "sfmc_journey_build_data_extension_trigger",
    "sfmc_journey_build_definition",
  ],

  read: [
    // Auth and platform
    "sfmc_get_token",
    "sfmc_get_user_info",
    "sfmc_discovery",
    "sfmc_audit_get_events",
    "sfmc_audit_get_security_events",
    // Content Builder
    "sfmc_asset_get_categories",
    "sfmc_asset_get_category",
    "sfmc_asset_list",
    "sfmc_asset_get",
    "sfmc_asset_get_file",
    "sfmc_asset_query",
    // Contacts
    "sfmc_contact_get_schema",
    "sfmc_contact_get_attribute_groups",
    "sfmc_contact_get_attribute_set_definitions",
    "sfmc_contact_get_attribute_set_definition",
    "sfmc_contact_get_attribute_set_data",
    "sfmc_contact_search",
    "sfmc_contact_search_by_email",
    "sfmc_contact_get_preferences",
    "sfmc_contact_get_delete_analytics",
    "sfmc_contact_get_delete_summary",
    "sfmc_validate_email",
    "sfmc_validate_emails",
    // Data extensions and imports
    "sfmc_de_search",
    "sfmc_de_list",
    "sfmc_de_get",
    "sfmc_de_get_fields",
    "sfmc_de_list_by_folder",
    "sfmc_de_get_rows",
    "sfmc_de_get_rows_page",
    "sfmc_de_async_status",
    "sfmc_de_async_results",
    "sfmc_data_import_status",
    "sfmc_data_import_validation_summary",
    "sfmc_data_import_validation_result",
    // Event notifications
    "sfmc_ens_list_callbacks",
    "sfmc_ens_get_callback",
    "sfmc_ens_get_subscription",
    "sfmc_ens_list_subscriptions_by_callback",
    // Journeys
    "sfmc_journey_get_event_definitions",
    "sfmc_journey_get_event_definition",
    "sfmc_journey_list",
    "sfmc_journey_get",
    "sfmc_journey_get_versions",
    "sfmc_journey_publish_status",
    "sfmc_journey_get_audit",
    "sfmc_journey_contact_exit_status",
    "sfmc_journey_contact_membership",
    "sfmc_journey_insert_contacts_status",
    // Automation Studio
    "sfmc_automation_list",
    "sfmc_automation_get",
    "sfmc_automation_trigger_status",
    "sfmc_automation_list_folders",
    "sfmc_automation_query_list",
    "sfmc_automation_query_get",
    "sfmc_automation_query_validate",
    "sfmc_automation_file_transfer_list",
    "sfmc_automation_file_transfer_get",
    "sfmc_automation_list_ftp_locations",
    "sfmc_file_location_list",
    "sfmc_file_location_get",
    "sfmc_automation_script_list",
    "sfmc_automation_import_list",
    "sfmc_automation_filter_list",
    "sfmc_automation_filter_definition_list",
    "sfmc_automation_data_extract_list",
    // Campaigns
    "sfmc_campaign_list",
    "sfmc_campaign_get",
    "sfmc_campaign_list_assets",
    "sfmc_campaign_get_asset",
    // Push and SMS
    "sfmc_push_list_locations",
    "sfmc_push_get_location",
    "sfmc_push_list_messages",
    "sfmc_push_get_message",
    "sfmc_sms_get_message_history",
    "sfmc_sms_get_list_deliveries",
    "sfmc_sms_get_subscription_status",
    "sfmc_sms_create_subscription", // misnamed: the endpoint only reports status
    "sfmc_sms_list_codes",
    // Transactional messaging
    "sfmc_tx_email_list_definitions",
    "sfmc_tx_email_get_definition",
    "sfmc_tx_email_get_queue",
    "sfmc_tx_email_list_messages",
    "sfmc_tx_email_get_message_status",
    "sfmc_tx_sms_list_definitions",
    "sfmc_tx_sms_get_definition",
    "sfmc_tx_sms_get_queue",
    "sfmc_tx_sms_list_messages",
    "sfmc_tx_sms_get_message_status",
    "sfmc_triggered_send_get_delivery_record",
    // SOAP
    "sfmc_soap_de_retrieve",
    "sfmc_soap_de_list",
    "sfmc_soap_automation_retrieve",
    "sfmc_soap_subscriber_retrieve",
    "sfmc_soap_user_retrieve",
    "sfmc_soap_account_retrieve",
    "sfmc_soap_retrieve",
    "sfmc_soap_describe",
    "sfmc_soap_tracking_events",
    "sfmc_soap_send_retrieve",
    "sfmc_soap_sender_profile_list",
    "sfmc_soap_send_classification_list",
    "sfmc_soap_subscriber_list_retrieve",
    "sfmc_soap_list_subscriber_retrieve",
    "sfmc_soap_folder_list",
    "sfmc_soap_triggered_send_list",
    "sfmc_soap_triggered_send_summary",
  ],

  add: [
    "sfmc_asset_create_category",
    "sfmc_asset_create",
    "sfmc_asset_create_html_email",
    "sfmc_asset_create_template",
    "sfmc_contact_create",
    "sfmc_de_create",
    "sfmc_de_add_fields",
    "sfmc_soap_de_create_definition",
    "sfmc_ens_create_callback",
    "sfmc_ens_create_subscription",
    "sfmc_journey_create_event_definition",
    "sfmc_journey_create",
    "sfmc_journey_publish",
    "sfmc_journey_fire_entry_event",
    "sfmc_journey_insert_contacts_async",
    "sfmc_automation_create",
    "sfmc_automation_query_create",
    "sfmc_automation_file_transfer_create",
    "sfmc_campaign_create",
    "sfmc_campaign_add_assets",
    "sfmc_push_create_location",
    "sfmc_push_create_message",
    "sfmc_push_broadcast_message",
    "sfmc_push_send_to_list",
    "sfmc_push_send_to_contacts",
    "sfmc_sms_create_keyword",
    "sfmc_sms_send_message",
    "sfmc_sms_queue_mo",
    "sfmc_sms_optin",
    "sfmc_tx_email_create_definition",
    "sfmc_tx_email_send_single",
    "sfmc_tx_email_send_batch",
    "sfmc_tx_sms_create_definition",
    "sfmc_tx_sms_send_single",
    "sfmc_tx_sms_send_batch",
    "sfmc_triggered_send",
    "sfmc_soap_triggered_send_create",
  ],

  toggle: [
    "sfmc_ens_verify_callback",
    "sfmc_journey_pause",
    "sfmc_journey_resume",
    "sfmc_automation_set_schedule_trigger",
    "sfmc_automation_set_file_trigger",
    "sfmc_soap_automation_pause",
    "sfmc_soap_automation_stop",
    "sfmc_soap_triggered_send_update",
  ],

  run: [
    "sfmc_automation_run_once",
    "sfmc_automation_fire_trigger",
    "sfmc_automation_query_run",
    "sfmc_automation_file_transfer_start",
    "sfmc_automation_script_run",
    "sfmc_soap_automation_start",
    "sfmc_soap_automation_run_once",
    "sfmc_data_import_file",
    "sfmc_de_increment_column_by_key",
    "sfmc_de_increment_column_by_id",
  ],

  update: [
    "sfmc_asset_update_category",
    "sfmc_asset_update",
    "sfmc_contact_update",
    "sfmc_contact_update_attribute_set_data",
    "sfmc_de_update",
    "sfmc_de_update_fields",
    "sfmc_de_upsert_rows_by_key",
    "sfmc_de_upsert_rows_by_id",
    "sfmc_de_upsert_row_by_key",
    "sfmc_de_upsert_row_by_id",
    "sfmc_de_async_upsert_rows_by_key",
    "sfmc_de_async_upsert_rows_by_id",
    "sfmc_de_async_upsert_row_by_key",
    "sfmc_de_async_upsert_row_by_id",
    "sfmc_de_async_insert_rows",
    "sfmc_soap_de_upsert_rows",
    "sfmc_soap_subscriber_upsert",
    "sfmc_ens_update_callback",
    "sfmc_ens_update_subscription",
    "sfmc_journey_update",
    "sfmc_journey_update_event_definition_by_key",
    "sfmc_automation_update",
    "sfmc_automation_query_update",
    "sfmc_automation_file_transfer_update",
    "sfmc_campaign_update",
    "sfmc_push_update_location",
    "sfmc_tx_email_update_definition",
    "sfmc_tx_sms_update_definition",
  ],

  delete: [
    "sfmc_asset_delete_category",
    "sfmc_asset_delete",
    "sfmc_contact_delete",
    "sfmc_de_delete",
    "sfmc_de_clear",
    "sfmc_soap_de_delete_rows",
    "sfmc_soap_de_clear",
    "sfmc_soap_de_delete_definition",
    "sfmc_ens_delete_callback",
    "sfmc_ens_delete_subscription",
    "sfmc_journey_delete_event_definition_by_key",
    "sfmc_journey_delete_event_definition_by_id",
    "sfmc_journey_stop",
    "sfmc_journey_delete",
    "sfmc_journey_exit_contact",
    "sfmc_automation_file_transfer_delete",
    "sfmc_file_location_delete",
    "sfmc_campaign_delete",
    "sfmc_campaign_remove_asset",
    "sfmc_push_delete_location",
    "sfmc_sms_delete_keyword_by_id",
    "sfmc_sms_delete_keyword",
    "sfmc_tx_email_delete_definition",
    "sfmc_tx_sms_delete_definition",
    "sfmc_tx_sms_delete_queue",
  ],
};

export const TOOL_KINDS: Record<string, ToolKind> = {};
for (const [kind, names] of Object.entries(BY_KIND) as [ToolKind, string[]][]) {
  for (const name of names) {
    if (TOOL_KINDS[name]) {
      throw new Error(`Tool ${name} is classified as both ${TOOL_KINDS[name]} and ${kind}`);
    }
    TOOL_KINDS[name] = kind;
  }
}

export function annotationsFor(toolName: string): ToolAnnotations {
  const kind = TOOL_KINDS[toolName];
  if (!kind) {
    throw new Error(`Tool ${toolName} has no entry in src/annotations.ts. Classify it there before serving it.`);
  }
  return { ...KINDS[kind] };
}
