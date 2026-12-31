#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  describeConfigSource,
  getAccount,
  loadAccounts,
  resolveConfigPath,
  shadowedConfigs,
} from "./config.js";
import { runCli, CliError } from "./cli.js";
import { packageVersion } from "./version.js";
import { allTools, splitBusinessUnit, toolHandlers } from "./registry.js";

async function main() {
  // Validate config at startup so misconfiguration fails fast
  let accounts;
  try {
    accounts = loadAccounts();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`SFMC MCP Server: ${message}`);
    console.error(`SFMC MCP Server: expected config at ${resolveConfigPath()}. Run "mcp-sfmc init" to create it.`);
    process.exit(1);
  }
  // Name the file as well as the business units. Without the path, a client
  // pointing at a different config than the CLI just writes to looks like a
  // business unit that silently vanished.
  console.error(`SFMC MCP Server: config ${describeConfigSource()}`);
  console.error(`SFMC MCP Server: loaded ${accounts.length} business unit(s): ${accounts.map((a) => a.businessUnitName).join(", ")}`);

  for (const other of shadowedConfigs()) {
    console.error(
      `SFMC MCP Server: warning: ${other.path} also holds ${other.count} business unit(s) but is not being used. Business units added there will not appear here.`
    );
  }

  const server = new Server(
    {
      name: "mcp-sfmc",
      version: packageVersion(),
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: allTools,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;

    const handler = toolHandlers[name];
    if (!handler) {
      return {
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
        isError: true,
      };
    }

    try {
      const { businessUnit, toolArgs } = splitBusinessUnit(args as Record<string, unknown>);
      const config = getAccount(businessUnit);
      const result = await handler(toolArgs, config);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("SFMC MCP Server running on stdio");
}

// With arguments this binary is a setup CLI; with none it is the MCP server an
// MCP client launches over stdio.
const cliArgs = process.argv.slice(2);

if (cliArgs.length > 0) {
  runCli(cliArgs)
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      if (error instanceof CliError) {
        console.error(error.message);
      } else {
        console.error(error instanceof Error ? error.message : String(error));
      }
      process.exit(1);
    });
} else {
  main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
  });
}
