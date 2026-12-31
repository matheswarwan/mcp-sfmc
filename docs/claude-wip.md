# Work in progress

## Just done

### Tool annotations and parity with Salesforce's first party server (unreleased, branch `feat/annotations-and-mce-parity`)

Compared this server with the 142 tools in the [MCE MCP tool reference](https://developer.salesforce.com/docs/marketing/mce-mcp/references) and closed most of the gap: 128 tools became 223.

- Annotations: all four MCP hints on every tool, from one table in `src/annotations.ts`. `test/annotations.test.js` checks each tool against the requests it sends.
- New modules: `automations.ts` (Automation Studio REST), `campaigns.ts`, `data-extensions.ts` (definitions, schema, rows, async status), `soap-objects.ts` (generic Retrieve and Describe, tracking events, sends, sender profiles, send classifications, lists, folders, triggered sends), `journey-builders.ts`.
- Extended: journeys (update, versions, pause, resume, async contact insert), contacts (search, preferences, attribute sets), assets (typed creators, type table), push and SMS (send to contacts, message list, subscription status, codes).
- `src/registry.ts` replaced the eleven hand written loops in `index.ts`.

Fixes to existing tools found on the way:

- `business_unit` was forwarded to SFMC inside the body of every tool that passes its arguments through. It is now stripped before dispatch.
- `sfmc_journey_get` sent `version`, which the API ignores; it now sends `versionNumber`. `sfmc_journey_list` sent `page` and `pageSize` instead of `$page` and `$pageSize`.
- `sfmc_journey_publish` and `sfmc_journey_stop` could not pass `versionNumber`, which the API documents as required.
- `sfmc_sms_create_subscription` was described as creating a subscription; the endpoint only reports status. Description corrected, name kept.

Sourcing: paths and bodies come from the OpenAPI files behind the REST reference (`/static/marketingcloud/marketing-cloud/<section>/<name>.yml`, linked from each reference page) and the markdown reference pages. A plain `curl` fetches both; the 403 noted below applies to the web fetch tool, not to the site.

Read-only verification, run once against a sandbox business unit (shapes and counts only, no row values):

- Confirmed working: automations list and get, automation folders, query list, get and validate, file transfer list and get, script, import, filter and data extract lists, data extension list, get, fields, by folder and rows, attribute set definitions, SOAP list and folder retrieves, SOAP Describe.
- Found and fixed: filter definitions returned 404 at `email/v1/filters/filterdefinition`. The list is at `automation/v1/filterdefinitions`; the `email/v1` route works only per folder (`.../category/{id}`) and is the one that returns the filter XML. The tool now does both.
- Every default property in `soap-objects.ts` is retrievable according to Describe, for all event types, Send, SenderProfile, SendClassification, ListSubscriber, TriggeredSendSummary and TriggeredSendDefinition.
- `sfmc_soap_triggered_send_create` now orders its elements the way Describe lists them.

A second read-only run, against a business unit whose package has the wider scopes, confirmed the rest of the read tools: journeys (list, get, versions, async insert status), campaigns, push messages, MobileConnect codes, FTP and file locations, filter definitions, and SOAP retrieves of Send, SenderProfile, SendClassification, TriggeredSendDefinition and BusinessUnit.

Comparing existing journeys with the builders:

- Confirmed: `EMAILV2` (`applicationExtensionKey`, `isModified`, and the `triggeredSend` fields the builder sets), `WAIT` (`waitDuration`, `waitUnit`, `waitType: duration`), trigger types `APIEvent` and `EmailAudience` with `eventDefinitionId`, `eventDefinitionKey`, `chainType` and `configurationRequired`, and `definitionType: Multistep`.
- Found and fixed: `entryMode`. The builder offered `OnceAndDone` and `NotInJourney`, which are not values the API uses. Real journeys carry `SingleEntryAcrossAllVersions` and `MultipleEntries`; the enum is now those plus `OnlyOnce`, which was not seen in the account and comes from the Journey Spec.

Still unverified:

1. Every tool that writes, including `PATCH automation/v1/automations/{id}` and the query create, update and start routes.
2. `RANDOMSPLIT` builder output and the shape of activity outcomes: no journey in either account had a split to compare with.
3. A journey built end to end by the builders has not been submitted to `sfmc_journey_create`.

Left out, with reasons:

- Creating and updating file locations: the body carries SFTP passwords and cloud keys, which must not be tool arguments.
- No documented endpoint found: UI deep links for data extensions and journeys, time zone list, push opt-in status by subscriber key, contact status, republish journey content, refresh transactional email, automation run instance, run selected automation activities.
- Decision split, engagement split and Einstein activity builders: the criteria and outcome shapes could not be confirmed.
- Version is still 1.4.0. This adds tools and changes tool output, so it wants a minor bump at release.

### README tool catalogue without em dashes

The 70 catalogue entries used `` `tool` — description``; they now use `` `tool` - description``, matching the lists in `docs/claude-context.md` and the project style.

### Declared the xsi namespace on the SOAP envelope

Request bodies use `xsi:type` on filters, objects and definitions, but the shared envelope in `client.ts` never declared `xmlns:xsi`, so every SOAP request was not namespace-well-formed.
The envelope now declares it once; `de-search.ts` dropped its own per-request copy.
A test in `test/client.test.js` sends every SOAP tool through the real envelope and fails on any prefix that is used but not declared.

### SOAP values stay strings

`soapRequest` parsed responses with fast-xml-parser's default `parseTagValue: true`, which turns numeric and boolean looking text into numbers and booleans.
That corrupted data in every SOAP tool: subscriber key `007` became `7`, ZIP `02134` became `2134`, phone `+14155550100` lost its `+`, promo code `1e5` became `100000`, and `12.50` became `12.5`.
The default is now `false`; `{ parseValues: true }` opts back in. The DE search no longer needs to pass the option.
Behaviour change for tool output: numbers and booleans in SOAP results now arrive as strings. That is the right call for data, but it warrants a minor version bump at release.
`test/client.test.js` drives the real `soapRequest` through a stubbed `axios.post`, so the parse path is covered rather than stubbed out.

### XML escaping in the SOAP tools

`soap.ts` interpolated tool arguments straight into the request XML, so any value containing `&`, `<` or `>` produced a malformed envelope: an upsert of `Tom & Jerry`, a filter on `AT&T`, a DE named `R&D`.
Every leaf value (keys, row names and values, filter property, operator and values, field definitions, subscriber fields, list and attribute entries) now goes through `escapeXml` from the new `src/xml.ts`, which `de-search.ts` shares.
Fragments the code builds itself (`buildFilter`, `rowXml`, `fieldXml` and so on) are not escaped again.
`test/soap.test.js` runs every SOAP tool against hostile input and checks the body is well-formed and that values survive a parse round trip; against the old code 7 of its 8 tests fail.

### Data Extension search and bulk email validation

Two tools ported from standalone projects.

- `sfmc_de_search` (from `sfmc-search-in-all-de`, a CloudPage SSJS tool): lists every DE over SOAP with paging, skips `_` system DEs and a default name exclusion list (IGO_*, PI_*, QueryStudioResults and so on), reads each DE's fields, then runs one Retrieve per DE with a balanced OR tree of `like` filters over Text, EmailAddress and Phone fields. Number fields are left out because `like` on them fails the whole retrieve. DEs are searched in parallel (default 5), capped by `maxDataExtensions` (default 200), and one DE failing is reported in `errors` rather than failing the search.
- `sfmc_validate_emails` (from `EmailValidator`): batches up to 500 addresses through `address/v1/validateEmail`, returns only problems by default, and adds an offline `didYouMean` for domains within two edits of a common provider, since SFMC accepts `gmial.com` (it has MX records). The original's SMTP mailbox probing was dropped: port 25 is usually blocked, it is slow, and probing gets the caller's IP blocklisted.
- `sfmc_validate_email` now sends all three validators by default; it previously sent none.
- `soapRequest` takes an optional `{ parseValues: false }` so values stay strings. The new search uses it so a key such as `007` is not returned as `7`. Existing tools keep the old parsing, which does have that problem, for example `sfmc_soap_de_retrieve`.

### Comparison with Salesforce's first party server (v1.3.2)

Added a README section comparing this project with the [MCP Server for Marketing Cloud Engagement](https://developer.salesforce.com/docs/marketing/mce-mcp/guide/mce-mcp.html), GA since June 2026.
Salesforce's is hosted and reached over HTTP, authenticates the user through an installed package, and enforces the intersection of package scopes and that user's permissions.
This one runs locally over stdio, uses `client_credentials` with no user identity, holds several business units in one config, and covers SOAP as well as REST.
The section says plainly when Salesforce's is the better choice, rather than only listing this project's strengths.

Sourcing note: developer.salesforce.com returns 403 to automated fetches, so the facts came from search indexed documentation plus first hand evidence in the environment, where MCE MCP endpoints are registered as remote HTTP servers with per tenant URLs requiring OAuth.
Worth re-checking against the live docs, especially anything about editions or cost, which was not established.

Also corrected the Features line from "90+ tools" to 126, verified against `tools/list` from the built server. It is now 128 after the two tools above.

### README walkthrough (v1.3.1)

Replaced the two line "Installation" and "Quick start" sections with a numbered six step walkthrough: install, check what is configured, `init`, add the rest, register with the client, verify from chat.
Step 5 spells out the wiring that was previously implicit, including registering by absolute path when PATH is unreliable, and why adding `--env SFMC_CONFIG_PATH=...` invites the config mismatch.
Note there is only one README: `files` in `package.json` is `["dist", "README.md"]`, so the same file renders on GitHub and on npmjs.com, and the npm page only refreshes on publish.

### Config mismatch diagnostics (v1.3.0)

A business unit added with the CLI could silently fail to appear in the MCP client.
The cause was not different resolution logic, which is shared, but different environments: Claude Code injects `SFMC_CONFIG_PATH` into the server process, while an interactive shell has no such variable, so `add` wrote to `~/.config/sfmc/accounts.json` while the server read a pinned path.

- The server now logs its config source at startup, and warns when another candidate config holds business units.
- `sfmc_list_business_units` returns `config_source` and the same warning, so the mismatch is visible from chat instead of inferred.
- `mcp-sfmc add` and `list` print the same warning.
- Candidate paths are only the ones the resolver could actually choose under the current environment. An earlier version also counted `~/.config` while `XDG_CONFIG_HOME` pointed elsewhere, which produced a warning about a file that could never load; a test caught it.

### Fixed a race in the secret prompt

`askSecret` wrote the prompt before attaching the stdin listener, leaving a window where input arriving immediately was read by nobody.
It showed up as the pty test failing roughly one run in eight, and would lose characters for a fast typist or a paste.
The listener is now attached first. 15 consecutive clean runs after the fix.

### Earlier

- v1.2.0: setup CLI (`init`, `add`, `list`, `test`, `remove`, `path`), optional `SFMC_CONFIG_PATH`, mtime reload, published to npm with provenance via trusted publishing.
- Release automation in `.github/workflows/npm-publish.yml`, CI on pull requests in `ci.yml`.

## Next candidates

- 79 Dependabot alerts on the default branch.
- Verify the client snippets by registering the server in Cursor, Windsurf, VS Code and Codex; only Claude Code is confirmed.
- Consider an HTTP transport so browser clients can connect.
- Consider reading secrets from the macOS keychain so the accounts file holds references rather than secrets.
