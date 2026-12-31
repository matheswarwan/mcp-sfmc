const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");

const client = require("../dist/client.js");
const { allTools, toolHandlers } = require("../dist/registry.js");
const { TOOL_KINDS } = require("../dist/annotations.js");

const config = { businessUnitName: "Test BU", subdomain: "x", clientId: "id", clientSecret: "secret" };

// These three call the auth endpoints through axios directly rather than
// through restRequest, so the recorder below cannot see what they do.
const NOT_RECORDED = new Set(["sfmc_get_token", "sfmc_get_user_info", "sfmc_discovery"]);

// Read-only tools that POST, because the API takes their query in a request body.
const READS_BY_POST = new Set([
  "sfmc_asset_query",
  "sfmc_contact_search",
  "sfmc_contact_search_by_email",
  "sfmc_validate_email",
  "sfmc_validate_emails",
  "sfmc_journey_contact_exit_status",
  "sfmc_journey_contact_membership",
  "sfmc_automation_query_validate",
  "sfmc_sms_get_subscription_status",
  "sfmc_sms_create_subscription",
]);

// A value of the right type for every property a tool declares.
function sample(schema) {
  if (schema.enum) return schema.enum[0];
  switch (schema.type) {
    case "number":
      return 1;
    case "boolean":
      return true;
    case "array":
      return [schema.items && schema.items.type ? sample(schema.items) : "x"];
    case "object":
      return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([k, v]) => [k, sample(v)]));
    default:
      return "x";
  }
}

// Run a tool with every argument set, recording the requests it would send.
async function record(t, tool) {
  const original = { rest: client.restRequest, soap: client.soapRequest, adapter: axios.defaults.adapter };
  const calls = [];
  client.restRequest = async (_config, method, path) => {
    calls.push({ kind: "rest", method, path });
    return {};
  };
  client.soapRequest = async (_config, action) => {
    calls.push({ kind: "soap", action });
    return {};
  };
  // Nothing in this suite may reach the network.
  axios.defaults.adapter = async () => {
    throw new Error("network disabled in tests");
  };
  t.after(() => {
    client.restRequest = original.rest;
    client.soapRequest = original.soap;
    axios.defaults.adapter = original.adapter;
  });

  const { business_unit, ...args } = sample(tool.inputSchema);
  try {
    await toolHandlers[tool.name](args, config);
  } catch {
    // The stubs return empty responses, which some tools reject. The requests
    // made up to that point are what this test is about.
  }
  return calls;
}

test("every tool carries all four annotation hints", () => {
  assert.ok(allTools.length > 200, `expected the full catalogue, got ${allTools.length} tools`);
  for (const tool of allTools) {
    const a = tool.annotations;
    assert.ok(a, `${tool.name} has no annotations`);
    for (const hint of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
      assert.equal(typeof a[hint], "boolean", `${tool.name} is missing ${hint}`);
    }
    assert.ok(!(a.readOnlyHint && a.destructiveHint), `${tool.name} is both read-only and destructive`);
  }
});

test("the annotation table names no tool that does not exist", () => {
  const served = new Set(allTools.map((t) => t.name));
  const stale = Object.keys(TOOL_KINDS).filter((name) => !served.has(name));
  assert.deepEqual(stale, []);
});

test("tool names are unique and every tool has a handler", () => {
  const names = allTools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.equal(typeof toolHandlers[name], "function", `${name} has no handler`);
});

test("every tool but the listing one accepts business_unit", () => {
  for (const tool of allTools) {
    const has = Boolean(tool.inputSchema.properties && tool.inputSchema.properties.business_unit);
    assert.equal(has, tool.name !== "sfmc_list_business_units", tool.name);
  }
});

for (const tool of allTools) {
  if (NOT_RECORDED.has(tool.name)) continue;
  const kind = TOOL_KINDS[tool.name];

  test(`${tool.name} sends only what a ${kind} tool may send`, async (t) => {
    const calls = await record(t, tool);

    if (kind === "local") {
      assert.deepEqual(calls, [], "a local tool must not call the API");
      return;
    }
    assert.ok(calls.length > 0, "the tool made no request, so its classification is unchecked");

    for (const call of calls) {
      if (kind === "read") {
        if (call.kind === "soap") {
          assert.ok(["Retrieve", "Describe"].includes(call.action), `read-only tool sent SOAP ${call.action}`);
        } else if (call.method !== "GET") {
          assert.ok(READS_BY_POST.has(tool.name), `read-only tool sent ${call.method} ${call.path}`);
          assert.equal(call.method, "POST");
        }
      } else {
        // The reverse mistake: a tool that only reads, marked as writing.
        const reads = call.kind === "soap" ? ["Retrieve", "Describe"].includes(call.action) : call.method === "GET";
        assert.ok(!reads, `${kind} tool only sent ${call.method ?? call.action} ${call.path ?? ""}`);
      }
      if (call.method === "DELETE" || call.action === "Delete") {
        assert.equal(kind, "delete", `sends ${call.method ?? call.action} but is classified ${kind}`);
      }
    }
  });
}
