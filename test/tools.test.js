const test = require("node:test");
const assert = require("node:assert/strict");
const { XMLParser, XMLValidator } = require("fast-xml-parser");

const client = require("../dist/client.js");
const { toolHandlers, splitBusinessUnit } = require("../dist/registry.js");
const { buildFilterXml, allOf } = require("../dist/tools/soap-objects.js");
const { seg, idOrKey, query, need } = require("../dist/tools/schema.js");

const config = { businessUnitName: "Test BU", subdomain: "x", clientId: "id", clientSecret: "secret" };
const NASTY = `Tom & Jerry <b>"quoted"</b> 'single' ]]>`;

function stubRest(t, response = {}) {
  const original = client.restRequest;
  const calls = [];
  client.restRequest = async (_config, method, path, data, params) => {
    calls.push({ method, path, data, params });
    return response;
  };
  t.after(() => {
    client.restRequest = original;
  });
  return calls;
}

function stubSoap(t, response) {
  const original = client.soapRequest;
  const calls = [];
  client.soapRequest = async (_config, action, body) => {
    calls.push({ action, body });
    return response;
  };
  t.after(() => {
    client.soapRequest = original;
  });
  return calls;
}

function parseXml(body) {
  const valid = XMLValidator.validate(body);
  assert.equal(valid, true, `not well-formed XML: ${JSON.stringify(valid)}\n${body}`);
  return new XMLParser({ ignoreAttributes: false, parseTagValue: false, trimValues: false }).parse(body);
}

const retrieveResponse = (results, status = "OK", requestId = "req-1") => ({
  "soap:Envelope": { "soap:Body": { RetrieveResponseMsg: { OverallStatus: status, RequestID: requestId, Results: results } } },
});

const call = (name, args) => toolHandlers[name](args, config);

// ---------- shared helpers

test("seg keeps an argument from changing the endpoint", () => {
  assert.equal(seg("a/b?c=1#d"), "a%2Fb%3Fc%3D1%23d");
  assert.equal(seg(42), "42");
});

test("idOrKey prefers the ID, falls back to the key, and refuses neither", () => {
  assert.equal(idOrKey({ id: "1", key: "k" }, "id", "key"), "1");
  assert.equal(idOrKey({ key: "my key" }, "id", "key"), "key:my%20key");
  assert.throws(() => idOrKey({}, "id", "key"), /Provide either id or key/);
});

test("query renames set arguments and drops unset ones, keeping false and 0", () => {
  assert.deepEqual(query({ page: 2, filter: "", flag: false, zero: 0, none: undefined }, { page: "$page", filter: "$filter", flag: "flag", zero: "z", none: "n" }), {
    $page: 2,
    flag: false,
    z: 0,
  });
});

test("need names the missing argument", () => {
  assert.throws(() => need({}, "queryId"), /Missing required argument: queryId/);
  assert.equal(need({ isActive: false }, "isActive"), false);
});

test("business_unit is split off before a handler sees the arguments", () => {
  assert.deepEqual(splitBusinessUnit({ business_unit: "EU", name: "x" }), { businessUnit: "EU", toolArgs: { name: "x" } });
  assert.deepEqual(splitBusinessUnit({ name: "x" }), { businessUnit: undefined, toolArgs: { name: "x" } });
});

// ---------- automations

test("sfmc_automation_run_once addresses the automation by ID or by key", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_run_once", { automationId: "abc-1" });
  await call("sfmc_automation_run_once", { automationKey: "Daily/Load" });
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.path}`),
    ["POST automation/v1/automations/abc-1/actions/runallonce", "POST automation/v1/automations/key:Daily%2FLoad/actions/runallonce"]
  );
  await assert.rejects(call("sfmc_automation_run_once", {}), /automationId or automationKey/);
});

test("sfmc_automation_list sends OData parameters with their $ names", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_list", { page: 2, pageSize: 50, filter: "name like 'Daily'", orderBy: "name ASC", view: "targetdes" });
  assert.deepEqual(calls[0].params, { $page: 2, $pagesize: 50, $filter: "name like 'Daily'", $orderBy: "name ASC", view: "targetdes" });
});

test("sfmc_automation_set_schedule_trigger can deactivate", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_set_schedule_trigger", { automationId: "a1", isActive: false });
  assert.deepEqual(calls[0], { method: "PATCH", path: "automation/v1/automations/trigger/a1", data: { isActive: false }, params: undefined });
});

test("query tools keep the ID out of the body and validate by SQL text", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_query_update", { queryId: "q1", queryText: "SELECT 1" });
  await call("sfmc_automation_query_validate", { queryText: "SELECT 1" });
  await call("sfmc_automation_query_run", { queryId: "q1" });
  assert.deepEqual(calls[0], { method: "PATCH", path: "automation/v1/queries/q1", data: { queryText: "SELECT 1" }, params: undefined });
  assert.deepEqual(calls[1].data, { Text: "SELECT 1" });
  assert.equal(`${calls[2].method} ${calls[2].path}`, "POST automation/v1/queries/q1/actions/start");
});

test("sfmc_automation_list_folders defaults to automation folders", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_list_folders", {});
  assert.deepEqual(calls[0].params, { $filter: "categorytype eq automations" });
});

test("sfmc_automation_filter_definition_list lists everything, or one folder with its XML", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_automation_filter_definition_list", {});
  await call("sfmc_automation_filter_definition_list", { categoryId: 30825, pageSize: 10 });
  assert.equal(calls[0].path, "automation/v1/filterdefinitions");
  assert.equal(calls[1].path, "email/v1/filters/filterdefinition/category/30825");
  assert.deepEqual(calls[1].params, { $pageSize: 10 });
});

// ---------- campaigns

test("campaign tools address the campaign and its assets", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_campaign_update", { campaignId: "12", name: "Spring" });
  await call("sfmc_campaign_add_assets", { campaignId: "12", ids: ["5"], type: "EMAIL" });
  await call("sfmc_campaign_remove_asset", { campaignId: "12", assetId: "99" });
  assert.deepEqual(calls[0], { method: "PATCH", path: "hub/v1/campaigns/12", data: { name: "Spring" }, params: undefined });
  assert.deepEqual(calls[1], { method: "POST", path: "hub/v1/campaigns/12/assets", data: { ids: ["5"], type: "EMAIL" }, params: undefined });
  assert.equal(`${calls[2].method} ${calls[2].path}`, "DELETE hub/v1/campaigns/12/assets/99");
});

// ---------- data extensions

test("sfmc_de_get_rows reads by key or by ID and requires one of them", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_de_get_rows", { deExternalKey: "Orders 2026", filter: "Status eq 'Open'", fields: "Id,Status", top: 5 });
  await call("sfmc_de_get_rows", { dataExtensionId: "guid-1", page: 2, pageSize: 100 });
  assert.equal(calls[0].path, "data/v1/customobjectdata/key/Orders%202026/rowset");
  assert.deepEqual(calls[0].params, { $filter: "Status eq 'Open'", $fields: "Id,Status", $top: 5 });
  assert.equal(calls[1].path, "data/v1/customobjectdata/guid-1/rowset");
  assert.deepEqual(calls[1].params, { $page: 2, $pagesize: 100 });
  await assert.rejects(call("sfmc_de_get_rows", {}), /deExternalKey or dataExtensionId/);
});

test("sfmc_de_async_insert_rows inserts by default and upserts on request", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_de_async_insert_rows", { deExternalKey: "K", items: [{ a: 1 }] });
  await call("sfmc_de_async_insert_rows", { deExternalKey: "K", items: [{ a: 1 }], mode: "upsert" });
  assert.deepEqual(calls.map((c) => c.method), ["POST", "PUT"]);
  assert.equal(calls[0].path, "data/v1/async/dataextensions/key:K/rows");
  assert.deepEqual(calls[0].data, { items: [{ a: 1 }] });
});

test("destructive data extension tools refuse to run without an ID", async (t) => {
  const calls = stubRest(t);
  await assert.rejects(call("sfmc_de_delete", {}), /dataExtensionId/);
  await assert.rejects(call("sfmc_de_clear", { dataExtensionId: "" }), /dataExtensionId/);
  assert.equal(calls.length, 0);
});

// ---------- journeys

test("journey pause and resume need a version or allVersions", async (t) => {
  const calls = stubRest(t);
  await assert.rejects(call("sfmc_journey_pause", { journeyId: "j1" }), /versionNumber/);
  await call("sfmc_journey_pause", { journeyId: "j1", versionNumber: 3, options: { ExtendWaitEndDates: true } });
  await call("sfmc_journey_resume", { journeyKey: "welcome", allVersions: true });
  assert.deepEqual(calls[0], {
    method: "POST",
    path: "interaction/v1/interactions/pause/j1",
    data: { ExtendWaitEndDates: true },
    params: { versionNumber: 3 },
  });
  assert.equal(calls[1].path, "interaction/v1/interactions/resume/key:welcome");
  assert.deepEqual(calls[1].params, { allVersions: true });
});

test("publish and stop pass the version number, and get asks for a version by its documented name", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_journey_publish", { journeyId: "j1", versionNumber: 2 });
  await call("sfmc_journey_stop", { journeyId: "j1", versionNumber: 2 });
  await call("sfmc_journey_get", { journeyId: "j1", version: 2 });
  await call("sfmc_journey_list", { page: 2, pageSize: 10 });
  assert.deepEqual(calls[0].params, { versionNumber: 2 });
  assert.deepEqual(calls[1].params, { versionNumber: 2 });
  assert.deepEqual(calls[2].params, { versionNumber: 2 });
  assert.deepEqual(calls[3].params, { $page: 2, $pageSize: 10 });
});

test("sfmc_journey_get_versions asks for every version of one journey", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_journey_get_versions", { journeyId: "j1" });
  assert.deepEqual(calls[0].params, { id: "j1", mostRecentVersionOnly: false });
});

test("sfmc_journey_insert_contacts_async enforces the 100 contact limit", async (t) => {
  const calls = stubRest(t);
  const members = Array.from({ length: 101 }, (_, i) => ({ contactKey: `c${i}` }));
  await assert.rejects(call("sfmc_journey_insert_contacts_async", { eventDefinitionKey: "e", members }), /between 1 and 100/);
  await call("sfmc_journey_insert_contacts_async", { eventDefinitionKey: "e", members: members.slice(0, 100) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "interaction/v1/async/events");
  assert.equal(calls[0].data.members.length, 100);
});

test("journey builders produce a chained definition", async () => {
  const email = await call("sfmc_journey_build_email_activity", { key: "EMAIL-1", name: "Welcome", emailId: 123, emailSubject: "Hi" });
  const wait = await call("sfmc_journey_build_wait_activity", { key: "WAIT-1", duration: 3, unit: "days" });
  const split = await call("sfmc_journey_build_random_split_activity", {
    key: "SPLIT-1",
    paths: [{ percentage: 60, next: "EMAIL-2" }, { percentage: 40 }],
  });
  const email2 = await call("sfmc_journey_build_email_activity", { key: "EMAIL-2", name: "Follow up", emailId: 124, emailSubject: "Again" });
  const trigger = await call("sfmc_journey_build_api_event_trigger", { eventDefinitionKey: "APIEvent-1", eventDefinitionId: "guid" });
  const journey = await call("sfmc_journey_build_definition", { name: "Welcome", trigger, activities: [email, wait, split, email2] });

  assert.equal(email.type, "EMAILV2");
  assert.equal(email.configurationArguments.triggeredSend.emailId, 123);
  assert.deepEqual(wait.configurationArguments, { waitDuration: 3, waitUnit: "DAYS" });
  assert.equal(trigger.type, "APIEvent");

  const next = (key) => journey.activities.find((a) => a.key === key).outcomes.map((o) => o.next);
  assert.deepEqual(next("EMAIL-1"), ["WAIT-1"]);
  assert.deepEqual(next("WAIT-1"), ["SPLIT-1"]);
  assert.deepEqual(next("SPLIT-1"), ["EMAIL-2", undefined], "split paths are left as given");
  assert.deepEqual(next("EMAIL-2"), [undefined], "the last activity ends the journey");
  assert.equal(journey.workflowApiVersion, 1);
  assert.equal(journey.entryMode, "SingleEntryAcrossAllVersions");
  assert.equal(journey.definitionType, "Multistep");
  await assert.rejects(
    call("sfmc_journey_build_definition", { name: "x", trigger, activities: [wait], entryMode: "OnceAndDone" }),
    /entryMode must be one of/
  );
  assert.equal(email.outcomes[0].next, undefined, "the builder must not modify its inputs");
});

test("journey builders reject splits that do not add up and paths that lead nowhere", async () => {
  await assert.rejects(call("sfmc_journey_build_random_split_activity", { paths: [{ percentage: 60 }, { percentage: 30 }] }), /add up to 100/);
  await assert.rejects(call("sfmc_journey_build_wait_activity", { duration: 1, unit: "fortnights" }), /unit must be one of/);
  const wait = await call("sfmc_journey_build_wait_activity", { key: "W", duration: 1, unit: "DAYS", next: "MISSING" });
  await assert.rejects(call("sfmc_journey_build_definition", { name: "x", trigger: {}, activities: [wait] }), /MISSING, which is not in activities/);
  await assert.rejects(call("sfmc_journey_build_definition", { name: "x", trigger: {}, activities: [wait, wait] }), /used more than once/);
});

// ---------- contacts, content, push, SMS

test("sfmc_contact_search builds the documented filter body", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_contact_search", { attributeName: "Channel", value: "EMAIL", pageSize: 10 });
  assert.deepEqual(calls[0], {
    method: "POST",
    path: "contacts/v1/addresses/search/Channel",
    data: { filterConditionOperator: "Is", filterConditionValue: "EMAIL" },
    params: { $pageSize: 10 },
  });
});

test("sfmc_asset_create_html_email builds the asset from plain arguments", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_asset_create_html_email", { name: "Welcome", html: "<p>Hi</p>", subject: "Hello", preheader: "Open me", categoryId: 7 });
  assert.deepEqual(calls[0].data, {
    name: "Welcome",
    assetType: { name: "htmlemail", id: 208 },
    views: { html: { content: "<p>Hi</p>" }, subjectline: { content: "Hello" }, preheader: { content: "Open me" } },
    category: { id: 7 },
  });
});

test("sfmc_push_send_to_contacts needs recipients and keeps the message ID out of the body", async (t) => {
  const calls = stubRest(t);
  await assert.rejects(call("sfmc_push_send_to_contacts", { messageId: "m1" }), /subscriberKeys or deviceTokens/);
  await call("sfmc_push_send_to_contacts", { messageId: "m1", subscriberKeys: ["a"] });
  assert.deepEqual(calls[0], { method: "POST", path: "push/v1/messageContact/m1/send", data: { subscriberKeys: ["a"] }, params: undefined });
});

test("sfmc_sms_get_subscription_status uses the API's singular field names", async (t) => {
  const calls = stubRest(t);
  await call("sfmc_sms_get_subscription_status", { mobileNumbers: ["15555550100"], subscriberKeys: ["k1"] });
  assert.deepEqual(calls[0].data, { mobileNumber: ["15555550100"], subscriberKey: ["k1"] });
  await assert.rejects(call("sfmc_sms_get_subscription_status", {}), /mobileNumbers or subscriberKeys/);
});

// ---------- SOAP objects

test("buildFilterXml escapes values and nests combined filters", () => {
  const xml = buildFilterXml({
    left: { property: "Name", operator: "like", value: NASTY },
    logicalOperator: "or",
    right: { left: { property: "ID", operator: "IN", value: [1, 2] }, right: { property: "CreatedDate", operator: "greaterThan", dateValue: "2026-01-01T00:00:00" } },
  });
  const filter = parseXml(`<r xmlns:xsi="x">${xml}</r>`).r.Filter;
  assert.equal(filter["@_xsi:type"], "ComplexFilterPart");
  assert.equal(filter.LogicalOperator, "OR");
  assert.equal(filter.LeftOperand.Value, NASTY);
  assert.equal(filter.RightOperand.LogicalOperator, "AND");
  assert.deepEqual(filter.RightOperand.LeftOperand.Value, ["1", "2"]);
  assert.equal(filter.RightOperand.RightOperand.DateValue, "2026-01-01T00:00:00");
});

test("buildFilterXml rejects filters it cannot express", () => {
  assert.equal(buildFilterXml(undefined), "");
  assert.throws(() => buildFilterXml({ operator: "equals", value: 1 }), /needs either property/);
  assert.throws(() => buildFilterXml({ property: "Name" }), /needs a value/);
  assert.throws(() => buildFilterXml({ left: { property: "a", value: 1 }, logicalOperator: "XOR", right: { property: "b", value: 2 } }), /AND or OR/);
  assert.match(buildFilterXml({ property: "Name", operator: "isNull" }), /<SimpleOperator>isNull<\/SimpleOperator><\/Filter>/);
});

test("allOf ANDs the filters that are present", () => {
  assert.equal(allOf([undefined, undefined]), undefined);
  const one = { property: "a", value: 1 };
  assert.equal(allOf([undefined, one]), one);
  assert.deepEqual(allOf([one, undefined, one]), { left: one, logicalOperator: "AND", right: one });
});

test("sfmc_soap_tracking_events filters by send and date, and refuses an unfiltered retrieve", async (t) => {
  const calls = stubSoap(t, retrieveResponse([{ SubscriberKey: "007" }], "MoreDataAvailable", "req-9"));
  await assert.rejects(call("sfmc_soap_tracking_events", { eventType: "Click" }), /at least one of/);
  await assert.rejects(call("sfmc_soap_tracking_events", { eventType: "Purchase", sendId: "1" }), /eventType must be one of/);
  assert.equal(calls.length, 0);

  const result = await call("sfmc_soap_tracking_events", { eventType: "Click", sendId: "123", startDate: "2026-01-01T00:00:00" });
  const request = parseXml(`<r xmlns:xsi="x">${calls[0].body}</r>`).r.RetrieveRequestMsg.RetrieveRequest;
  assert.equal(calls[0].action, "Retrieve");
  assert.equal(request.ObjectType, "ClickEvent");
  assert.ok(request.Properties.includes("URL"), "click events include the URL");
  assert.equal(request.Filter.LeftOperand.Property, "SendID");
  assert.equal(request.Filter.RightOperand.DateValue, "2026-01-01T00:00:00");
  assert.deepEqual(result, {
    objectType: "ClickEvent",
    count: 1,
    moreDataAvailable: true,
    requestId: "req-9",
    results: [{ SubscriberKey: "007" }],
  });
});

test("a failed SOAP retrieve is reported as an error, not as an empty result", async (t) => {
  stubSoap(t, retrieveResponse(undefined, "Error: The Request Property(s) Nope do not match with the fields of Send retrieve"));
  await assert.rejects(call("sfmc_soap_send_retrieve", { sendId: "1", properties: ["Nope"] }), /Retrieve of Send failed: Error: The Request Property/);
});

test("sfmc_soap_describe lists properties with their capabilities", async (t) => {
  stubSoap(t, {
    "soap:Envelope": {
      "soap:Body": {
        DefinitionResponseMsg: {
          ObjectDefinition: {
            ObjectType: "Send",
            Properties: [
              { Name: "ID", DataType: "Int32", IsRetrievable: "true", IsUpdatable: "false" },
              { Name: "Subject", DataType: "String", IsRetrievable: "true", IsUpdatable: "true" },
            ],
          },
        },
      },
    },
  });
  const result = await call("sfmc_soap_describe", { objectType: "Send" });
  assert.equal(result.propertyCount, 2);
  assert.deepEqual(result.properties[1], { name: "Subject", dataType: "String", isRetrievable: true, isCreatable: false, isUpdatable: true, isRequired: false });
});

test("triggered send create and update build well-formed, escaped requests and surface failures", async (t) => {
  const ok = (name) => ({ "soap:Envelope": { "soap:Body": { [name]: { OverallStatus: "OK", RequestID: "r", Results: { StatusCode: "OK" } } } } });
  let calls = stubSoap(t, ok("CreateResponse"));
  await call("sfmc_soap_triggered_send_create", { triggeredSendKey: "k&1", name: NASTY, emailId: "5", sendClassificationKey: "Default Commercial" });
  const created = parseXml(`<r xmlns:xsi="x">${calls[0].body}</r>`).r.CreateRequest.Objects;
  assert.equal(calls[0].action, "Create");
  assert.equal(created.CustomerKey, "k&1");
  assert.equal(created.Name, NASTY);
  assert.equal(created.Email.ID, "5");
  assert.equal(created.SendClassification.CustomerKey, "Default Commercial");
  assert.deepEqual(
    // Skip attributes and the whitespace between elements.
    Object.keys(created).filter((k) => !k.startsWith("@_") && k !== "#text"),
    ["CustomerKey", "Name", "AutoAddSubscribers", "AutoUpdateSubscribers", "Email", "SendClassification"],
    "elements follow the order Describe reports for the type"
  );

  calls = stubSoap(t, ok("UpdateResponse"));
  await call("sfmc_soap_triggered_send_update", { triggeredSendKey: "k1", status: "Inactive", refreshContent: true });
  const updated = parseXml(`<r xmlns:xsi="x">${calls[0].body}</r>`).r.UpdateRequest.Objects;
  assert.equal(updated.TriggeredSendStatus, "Inactive");
  assert.equal(updated.RefreshContent, "true");
  await assert.rejects(call("sfmc_soap_triggered_send_update", { triggeredSendKey: "k1" }), /status, refreshContent or both/);
  await assert.rejects(call("sfmc_soap_triggered_send_update", { triggeredSendKey: "k1", status: "Deleted" }), /Active or Inactive/);

  stubSoap(t, { "soap:Envelope": { "soap:Body": { UpdateResponse: { OverallStatus: "Error", Results: { StatusMessage: "TriggeredSendDefinition not found" } } } } });
  await assert.rejects(call("sfmc_soap_triggered_send_update", { triggeredSendKey: "nope", status: "Active" }), /failed: Error .*not found/);
});
